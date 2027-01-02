/**
 * POST /api/ai-chat — StayEg AI assistant (agentic, server-side tool loop).
 *
 * context 'owner': an OWNER/ADMIN assistant that can call internal API tools
 * (summary, tenants, rent, expenses, inventory, complaints, menu, wifi,
 * announcements, navigation) through a JSON-protocol loop — the SDK has no
 * native function-calling, so the model answers either
 * {"tool":"<name>","args":{...}} or {"answer":"<final reply>"}.
 *
 * context 'tenant': single-call helper, no tools.
 *
 * Request:  { messages: {role:'user'|'assistant';content:string}[], language?: 'en'|'kn'|'te'|'hi', context?: 'owner'|'tenant' }
 * Response: { success:true, reply, actions?: [{type:'navigate',view,label?}] }
 *           or (HTTP 200, soft failure) { success:false, reply, fallback:true }
 */

import { NextRequest, NextResponse } from 'next/server';
import type { ChatMessage } from 'z-ai-web-dev-sdk';
import { requireSession } from '@/lib/api-auth';
import { agentModuleGate } from '@/lib/admin-access';
import { llmChatComplete } from '@/lib/ai/llm';
import { withFirebaseRequestContext } from '@/lib/firebase/request-context';

// Allow the tool loop enough time on serverless hosts like Vercel.
export const maxDuration = 60;

const DEFAULT_BASE = process.env.INTERNAL_API_BASE || 'http://127.0.0.1:3000';
const MAX_ITERATIONS = 5;
const MAX_TOOL_CHARS = 4000;
const HISTORY_CAP = 16;

const LANG_NAMES: Record<string, string> = { en: 'English', kn: 'Kannada', te: 'Telugu', hi: 'Hindi' };

const NAV_VIEWS = [
  'OWNER_DASHBOARD', 'OWNER_PGS', 'OWNER_ROOMS', 'OWNER_TENANTS', 'OWNER_RENT',
  'OWNER_COMPLAINTS', 'OWNER_MENU', 'OWNER_INVENTORY', 'OWNER_EXPENSES',
  'OWNER_ANNOUNCEMENTS', 'OWNER_QR', 'OWNER_PG_SETTINGS', 'OWNER_WORKERS', 'OWNER_VENDORS',
];

const EXPENSE_CATEGORIES = ['GROCERIES', 'REPAIRS', 'BILLS', 'STAFF', 'SUPPLIES', 'RENT', 'OTHER'];
const COMPLAINT_STATUSES = ['IN_PROGRESS', 'RESOLVED', 'CLOSED'];

const FALLBACK_TEXT: Record<string, string> = {
  en: 'Sorry, I could not complete that right now. Please try again in a moment.',
  kn: 'ಕ್ಷಮಿಸಿ, ಈಗ ಇದನ್ನು ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.',
  te: 'క్షమించండి, ఇప్పుడు ఇది పూర్తి చేయడం సాధ్యం కాలేదు. కాసేపు ఆలోచించి మళ్లీ ప్రయత్నించండి.',
  hi: 'क्षमा कीजिए, अभी यह पूरा नहीं हो सका। कृपया थोड़ी देर बाद फिर कोशिश करें।',
};

function languageRule(lang: string): string {
  const name = LANG_NAMES[lang] || 'English';
  const scriptHint = lang === 'hi'
    ? ' Write Hindi in Devanagari script.'
    : lang === 'kn'
      ? ' Write Kannada in Kannada script.'
      : lang === 'te'
        ? ' Write Telugu in Telugu script.'
        : '';
  return `Always reply in ${name}.${scriptHint} Use VERY simple everyday words (the owner may not be highly educated). Short spoken sentences, numbers as digits, no markdown, no bullet symbols — the reply will be spoken aloud.`;
}

function todayIST(): { date: string; time: string } {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const date = ist.toISOString().slice(0, 10);
  const time = ist.toISOString().slice(11, 16);
  return { date, time };
}

function daysOverdue(dueDateIso: unknown): number {
  const d = new Date(String(dueDateIso || ''));
  if (isNaN(d.getTime())) return 0;
  const diff = Math.floor((Date.now() - d.getTime()) / 86400000);
  return diff > 0 ? diff : 0;
}

// ────────────────────────────────────────────────────────────
// Internal HTTP helper (forwards the caller's Authorization)
// ────────────────────────────────────────────────────────────

interface ApiResult { ok: boolean; status: number; data: unknown }

interface ApiAuthCtx {
  baseUrl: string;
  authorization: string;
  firebaseToken: string;
}

async function api(auth: ApiAuthCtx, path: string, init?: { method?: string; body?: unknown }): Promise<ApiResult> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth.authorization) headers.Authorization = auth.authorization;
    if (auth.firebaseToken) headers['X-Firebase-Id-Token'] = auth.firebaseToken;
    const res = await fetch(`${auth.baseUrl}${path}`, {
      method: init?.method || 'GET',
      headers,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
    let data: unknown = null;
    try { data = await res.json(); } catch { data = null; }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function errText(result: ApiResult, what: string): Record<string, unknown> {
  const msg = (result.data && typeof result.data === 'object' && 'error' in (result.data as Record<string, unknown>))
    ? String((result.data as Record<string, unknown>).error)
    : `HTTP ${result.status}`;
  return { ok: false, error: `${what} failed: ${msg}` };
}

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const asArray = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
const str = (v: unknown): string => (v == null ? '' : String(v));
const num = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);

// ────────────────────────────────────────────────────────────
// Model JSON protocol parsing
// ────────────────────────────────────────────────────────────

interface ModelTurn { tool?: string; args?: Record<string, unknown>; answer?: string }

function extractJson(raw: string): ModelTurn | null {
  if (!raw) return null;
  let s = raw.trim().replace(/```[a-zA-Z]*\n?/g, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  let parsed: unknown = null;
  try { parsed = JSON.parse(s.slice(start, end + 1)); } catch {
    try { parsed = JSON.parse(s); } catch { return null; }
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.answer === 'string') return { answer: obj.answer };
  if (typeof obj.tool === 'string') {
    return { tool: obj.tool, args: asRecord(obj.args) };
  }
  return null;
}

// ────────────────────────────────────────────────────────────
// Tools
// ────────────────────────────────────────────────────────────

interface ToolCtx {
  userId: string;
  auth: ApiAuthCtx;
  pgs: { id: string; name: string }[];
  lastUserMessage: string;
}

function resolvePg(ctx: ToolCtx, args: Record<string, unknown>): { pgId?: string; error?: string } {
  const given = str(args.pgId).trim();
  if (given) {
    // Accept an exact PG id OR a PG name (the model knows names from LIVE CONTEXT)
    const hit = ctx.pgs.find((p) => p.id === given) ||
      ctx.pgs.find((p) => p.name.toLowerCase() === given.toLowerCase()) ||
      ctx.pgs.find((p) => p.name.toLowerCase().includes(given.toLowerCase()) || given.toLowerCase().includes(p.name.toLowerCase()));
    if (hit) return { pgId: hit.id };
    return { error: `PG "${given}" is not one of this owner's PGs (${ctx.pgs.map((p) => p.name).join(', ')})` };
  }
  if (ctx.pgs.length === 1) return { pgId: ctx.pgs[0].id };
  if (ctx.pgs.length === 0) return { error: 'The owner has no PGs yet' };
  // Multiple PGs: try to find a PG name mentioned in the owner's own words
  const msg = ctx.lastUserMessage.toLowerCase();
  const mentioned = ctx.pgs.find((p) => p.name.length >= 4 && msg.includes(p.name.toLowerCase()))
    || ctx.pgs.find((p) => p.name.length >= 4 && p.name.toLowerCase().split(/\s+/).some((w) => w.length >= 5 && msg.includes(w)));
  if (mentioned) return { pgId: mentioned.id };
  return { error: `Owner has ${ctx.pgs.length} PGs (${ctx.pgs.map((p) => p.name).join(', ')}). Ask which PG, or use the PG name in the answer.` };
}

async function fetchOwnerPgs(auth: ApiAuthCtx, userId: string): Promise<{ id: string; name: string }[]> {
  const res = await api(auth, `/api/pgs?ownerId=${encodeURIComponent(userId)}`);
  if (!res.ok) return [];
  return asArray(res.data)
    .map((p) => ({ id: str(p.id), name: str(p.name) }))
    .filter((p) => p.id);
}

function compactTenant(t: Record<string, unknown>): Record<string, unknown> {
  return {
    bookingId: str(t.bookingId || t.booking_id),
    name: str(t.name),
    phone: str(t.phone),
    pgName: str(t.pgName),
    roomCode: str(t.roomCode),
    roomType: str(t.roomType),
    floor: str(t.floor),
    bedNumber: t.bedNumber,
    rentAmount: t.rentAmount,
    rentDueDay: t.rentDueDay,
    status: str(t.status),
    kycStatus: str(t.kycStatus),
    checkInDate: str(t.checkInDate),
  };
}

async function toolGetTenants(ctx: ToolCtx, args: Record<string, unknown>, topN: number, statusOverride?: string): Promise<Record<string, unknown>> {
  const status = statusOverride || (['ACTIVE', 'PENDING', 'ALL'].includes(str(args.status)) ? str(args.status) : 'ACTIVE');
  const res = await api(ctx.auth, `/api/tenants?ownerId=${encodeURIComponent(ctx.userId)}&status=${status}`);
  if (!res.ok) return errText(res, 'get_tenants');
  let rows = asArray(res.data);
  const name = str(args.name).trim().toLowerCase();
  if (name) rows = rows.filter((t) => str(t.name).toLowerCase().includes(name));
  return { status, count: rows.length, tenants: rows.slice(0, topN).map(compactTenant) };
}

async function executeTool(tool: string, args: Record<string, unknown>, ctx: ToolCtx): Promise<Record<string, unknown>> {
  switch (tool) {
    case 'get_summary': {
      const res = await api(ctx.auth, `/api/analytics?ownerId=${encodeURIComponent(ctx.userId)}`);
      if (!res.ok) return errText(res, 'get_summary');
      const d = asRecord(res.data);
      const rentDue = asArray(d.rentDue).slice(0, 10).map((r) => ({
        name: str(r.tenantName), pgName: str(r.pgName), roomLabel: str(r.roomLabel),
        amount: r.amount, dueDate: str(r.dueDate).slice(0, 10), daysOverdue: daysOverdue(r.dueDate), status: str(r.status),
      }));
      return {
        totalPGs: d.totalPGs, totalBeds: d.totalBeds, occupiedBeds: d.occupiedBeds, occupancyRate: d.occupancyRate,
        monthlyRevenue: d.monthlyRevenue, pendingPayments: d.pendingPayments, pendingAmount: d.pendingAmount,
        activeTenants: d.activeTenants, openComplaints: d.openComplaints, rentDue,
      };
    }

    case 'get_tenants':
      return toolGetTenants(ctx, args, 25);

    case 'get_tenant':
      if (!str(args.name).trim()) return { ok: false, error: 'name is required' };
      return toolGetTenants(ctx, args, 5, 'ALL');

    case 'approve_tenant':
    case 'decline_tenant': {
      const bookingId = str(args.bookingId);
      if (!bookingId) return { ok: false, error: 'bookingId is required' };
      const status = tool === 'approve_tenant' ? 'ACTIVE' : 'CANCELLED';
      const res = await api(ctx.auth, '/api/tenants', { method: 'PUT', body: { bookingId, status } });
      if (!res.ok) return errText(res, tool);
      return { ok: true, message: `Booking ${bookingId} is now ${status}` };
    }

    case 'mark_rent_paid': {
      const recordId = str(args.recordId || args.id);
      if (!recordId) return { ok: false, error: 'recordId is required' };
      const body: Record<string, unknown> = { id: recordId, status: 'COMPLETED' };
      if (str(args.method)) body.method = str(args.method);
      const res = await api(ctx.auth, '/api/rent-records', { method: 'PUT', body });
      if (!res.ok) return errText(res, 'mark_rent_paid');
      return { ok: true, recordId };
    }

    case 'send_rent_reminders': {
      const body: Record<string, unknown> = {};
      if (ctx.pgs.length === 1) body.pgId = ctx.pgs[0].id;
      const res = await api(ctx.auth, '/api/owner/rent-reminders', { method: 'POST', body });
      if (!res.ok) return errText(res, 'send_rent_reminders');
      const d = asRecord(res.data);
      return {
        sent: d.sent, skipped: d.skipped,
        results: asArray(d.results).slice(0, 10).map((r) => ({
          name: str(r.name), amount: r.amount, whatsappUrl: str(r.whatsappUrl).slice(0, 80),
        })),
      };
    }

    case 'add_expense': {
      const amount = num(args.amount);
      if (amount <= 0) return { ok: false, error: 'amount must be a positive number — ask the owner if missing' };
      const pg = resolvePg(ctx, args);
      if (pg.error) return { ok: false, error: pg.error };
      const category = EXPENSE_CATEGORIES.includes(str(args.category)) ? str(args.category) : 'OTHER';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(str(args.date)) ? str(args.date) : todayIST().date;
      const res = await api(ctx.auth, '/api/owner/expenses', {
        method: 'POST',
        body: { pgId: pg.pgId, date, category, amount, description: str(args.description).slice(0, 300), method: 'CASH' },
      });
      if (!res.ok) return errText(res, 'add_expense');
      return { ok: true, id: str(asRecord(res.data).id), amount, category, date };
    }

    case 'get_expenses': {
      const pg = resolvePg(ctx, args);
      if (pg.error) return { ok: false, error: pg.error };
      const month = /^\d{4}-\d{2}$/.test(str(args.month)) ? str(args.month) : todayIST().date.slice(0, 7);
      const res = await api(ctx.auth, `/api/owner/expenses?ownerId=${encodeURIComponent(ctx.userId)}&pgId=${pg.pgId}&month=${month}`);
      if (!res.ok) return errText(res, 'get_expenses');
      const d = asRecord(res.data);
      const s = asRecord(d.summary);
      return {
        month,
        summary: { total: s.total, count: s.count, byCategory: s.byCategory },
        entries: asArray(d.entries).slice(0, 15).map((e) => ({
          date: str(e.date), category: str(e.category), amount: e.amount, description: str(e.description).slice(0, 80),
        })),
      };
    }

    case 'add_inventory_item': {
      const name = str(args.name).trim();
      if (!name) return { ok: false, error: 'name is required — ask the owner if missing' };
      const quantity = num(args.quantity);
      if (num(args.quantity) <= 0 && args.quantity !== 0) return { ok: false, error: 'quantity must be a number — ask the owner if missing' };
      const pg = resolvePg(ctx, args);
      if (pg.error) return { ok: false, error: pg.error };
      const res = await api(ctx.auth, '/api/owner/inventory', {
        method: 'POST',
        body: {
          pgId: pg.pgId, name,
          category: ['GROCERIES', 'SUPPLIES', 'BILLS', 'OTHER'].includes(str(args.category)) ? str(args.category) : 'SUPPLIES',
          quantity, unit: str(args.unit) || 'pcs', minQuantity: quantity > 2 ? 2 : 1,
        },
      });
      if (!res.ok) return errText(res, 'add_inventory_item');
      return { ok: true, id: str(asRecord(res.data).id), name, quantity };
    }

    case 'get_complaints': {
      const all: Record<string, unknown>[] = [];
      const status = str(args.status);
      for (const pg of ctx.pgs) {
        const res = await api(ctx.auth, `/api/complaints?pgId=${pg.id}${status ? `&status=${encodeURIComponent(status)}` : ''}`);
        if (res.ok) all.push(...asArray(res.data));
      }
      return {
        count: all.length,
        complaints: all.slice(0, 20).map((c) => ({
          id: str(c.id), tenantName: str(asRecord(c.user).name), title: str(c.title).slice(0, 80),
          category: str(c.category), priority: str(c.priority), status: str(c.status), createdAt: str(c.created_at).slice(0, 10),
        })),
      };
    }

    case 'update_complaint': {
      const id = str(args.id);
      if (!id) return { ok: false, error: 'id is required' };
      if (!COMPLAINT_STATUSES.includes(str(args.status))) return { ok: false, error: `status must be one of ${COMPLAINT_STATUSES.join('/')}` };
      const body: Record<string, unknown> = { id, status: str(args.status) };
      if (str(args.resolution)) body.resolution = str(args.resolution);
      const res = await api(ctx.auth, '/api/complaints', { method: 'PUT', body });
      if (!res.ok) return errText(res, 'update_complaint');
      return { ok: true, id, status: str(args.status) };
    }

    case 'get_menu': {
      const pg = resolvePg(ctx, args);
      if (pg.error) return { ok: false, error: pg.error };
      const res = await api(ctx.auth, `/api/owner/menu?pgId=${pg.pgId}`);
      if (!res.ok) return errText(res, 'get_menu');
      let entries = asArray(asRecord(res.data).entries);
      if (args.dayOfWeek !== undefined && args.dayOfWeek !== null && str(args.dayOfWeek) !== '') {
        entries = entries.filter((e) => num(e.dayOfWeek) === num(args.dayOfWeek));
      }
      return { entries: entries.slice(0, 28).map((e) => ({ dayOfWeek: e.dayOfWeek, mealType: str(e.mealType), items: str(e.items).slice(0, 120) })) };
    }

    case 'get_wifi': {
      const pg = resolvePg(ctx, args);
      if (pg.error) return { ok: false, error: pg.error };
      const res = await api(ctx.auth, `/api/owner/ops-settings?pgId=${pg.pgId}`);
      if (!res.ok) return errText(res, 'get_wifi');
      const s = asRecord(asRecord(res.data).settings);
      return {
        pgName: ctx.pgs.find((p) => p.id === pg.pgId)?.name || '',
        wifiName: str(s.wifiName), wifiPassword: str(s.wifiPassword), wifiNotes: str(s.wifiNotes),
        checkInTime: str(s.checkInTime), checkOutTime: str(s.checkOutTime),
        autoApprove: s.autoApprove, rentDueDay: s.rentDueDay, reminderDaysBefore: s.reminderDaysBefore,
      };
    }

    case 'set_wifi': {
      const pg = resolvePg(ctx, args);
      if (pg.error) return { ok: false, error: pg.error };
      const cur = await api(ctx.auth, `/api/owner/ops-settings?pgId=${pg.pgId}`);
      const s = cur.ok ? asRecord(asRecord(cur.data).settings) : {};
      const body: Record<string, unknown> = {
        pgId: pg.pgId,
        autoApprove: s.autoApprove !== false,
        rentDueDay: num(s.rentDueDay) || 5,
        reminderDaysBefore: Number.isFinite(Number(s.reminderDaysBefore)) ? Number(s.reminderDaysBefore) : 3,
        wifiName: str(s.wifiName), wifiPassword: str(s.wifiPassword), wifiNotes: str(s.wifiNotes),
        houseRules: str(s.houseRules), noticePeriodDays: num(s.noticePeriodDays) || 15,
        checkInTime: str(s.checkInTime), checkOutTime: str(s.checkOutTime),
      };
      if (typeof args.wifiName === 'string') body.wifiName = args.wifiName.slice(0, 120);
      if (typeof args.wifiPassword === 'string') body.wifiPassword = args.wifiPassword.slice(0, 120);
      const res = await api(ctx.auth, '/api/owner/ops-settings', { method: 'PUT', body });
      if (!res.ok) return errText(res, 'set_wifi');
      return { ok: true, wifiName: str(body.wifiName), wifiPasswordSet: str(body.wifiPassword).length > 0 };
    }

    case 'broadcast': {
      const title = str(args.title).trim();
      const message = str(args.message).trim();
      if (!title || !message) return { ok: false, error: 'title and message are required — ask the owner for them' };
      const pg = resolvePg(ctx, args);
      if (pg.error) return { ok: false, error: pg.error };
      const names = Array.isArray(args.tenantNames) ? args.tenantNames.map(str).filter(Boolean) : [];
      if (names.length > 0) {
        const tRes = await api(ctx.auth, `/api/tenants?ownerId=${encodeURIComponent(ctx.userId)}&status=ACTIVE`);
        const rows = tRes.ok ? asArray(tRes.data) : [];
        const tenantIds: string[] = [];
        const matched: string[] = [];
        for (const q of names) {
          const lq = q.toLowerCase();
          const hit = rows.find((t) => str(t.name).toLowerCase().includes(lq) && !tenantIds.includes(str(t.id)));
          if (hit) { tenantIds.push(str(hit.id)); matched.push(str(hit.name)); }
        }
        if (tenantIds.length === 0) return { ok: false, error: `No active tenant matched: ${names.join(', ')}` };
        const res = await api(ctx.auth, '/api/owner/announcements', {
          method: 'POST', body: { pgId: pg.pgId, title, message, audience: 'SELECTED', tenantIds },
        });
        if (!res.ok) return errText(res, 'broadcast');
        const d = asRecord(res.data);
        return { ok: true, audience: 'SELECTED', matched: names.length, deliveredCount: d.deliveredCount };
      }
      const res = await api(ctx.auth, '/api/owner/announcements', {
        method: 'POST', body: { pgId: pg.pgId, title, message, audience: 'ALL' },
      });
      if (!res.ok) return errText(res, 'broadcast');
      const d = asRecord(res.data);
      return { ok: true, audience: 'ALL', recipientCount: d.recipientCount, deliveredCount: d.deliveredCount };
    }

    case 'navigate': {
      const view = str(args.view);
      if (!NAV_VIEWS.includes(view)) return { ok: false, error: `view must be one of: ${NAV_VIEWS.join(', ')}` };
      return { ok: true, noted: `Navigation to ${view} was recorded. The screen will open. Now reply with your final answer JSON.`, view };
    }

    default:
      return { ok: false, error: `Unknown tool "${tool}". Available tools are listed in your instructions.` };
  }
}

// ────────────────────────────────────────────────────────────
// Prompts
// ────────────────────────────────────────────────────────────

function ownerSystemPrompt(lang: string, ownerName: string, pgs: { id: string; name: string }[]): string {
  const { date, time } = todayIST();
  const pgList = pgs.length > 0 ? pgs.map((p) => `${p.id} = "${p.name}"`).join('; ') : 'none';
  return [
    `You are StayEg's PG Owner Assistant, a voice-style helper for owners of paying-guest properties on the StayEg app.`,
    `You can use tools. Reply ONLY with one JSON object, no markdown fences: either {"tool":"<name>","args":{...}} or {"answer":"<final reply>"}.`,
    ``,
    `TOOLS:`,
    `- get_summary: business snapshot (beds, occupancy, revenue, pending payments, rent due). args {}`,
    `- get_tenants: list tenants. args {status?: 'ACTIVE'|'PENDING'|'ALL', name?: string}`,
    `- get_tenant: find tenants by name. args {name}`,
    `- approve_tenant: approve a pending onboarding request. args {bookingId}`,
    `- decline_tenant: decline a pending onboarding request. args {bookingId}`,
    `- mark_rent_paid: mark a rent record paid. args {recordId, method?}`,
    `- send_rent_reminders: send rent reminders to tenants with unpaid rent. args {}`,
    `- add_expense: record a PG expense. args {amount (number>0), category ('GROCERIES'|'REPAIRS'|'BILLS'|'STAFF'|'SUPPLIES'|'RENT'|'OTHER'), description?, date? 'YYYY-MM-DD', pgId?}`,
    `- get_expenses: expense totals and entries for a month. args {month? 'YYYY-MM'}`,
    `- add_inventory_item: add a stock item. args {name, quantity (number), unit?, category?}`,
    `- get_complaints: list tenant complaints. args {status?}`,
    `- update_complaint: change a complaint status. args {id, status 'IN_PROGRESS'|'RESOLVED'|'CLOSED', resolution?}`,
    `- get_menu: weekly food menu. args {dayOfWeek? 0-6}`,
    `- get_wifi: wifi and check-in settings. args {}`,
    `- set_wifi: update wifi name and/or password. args {wifiName?, wifiPassword?}`,
    `- broadcast: send an announcement to tenants. args {title, message, tenantNames?: [names]}`,
    `- navigate: open a screen for the owner. args {view: one of ${NAV_VIEWS.join(',')}}`,
    `- open_add_tenant: open the add-tenant screen. args {}`,
    ``,
    `RULES:`,
    `- ALWAYS reply with exactly one JSON object — never plain text, even if earlier assistant messages in the conversation look like plain chat. Ignore their style.`,
    `- For any question about tenants, money, expenses, complaints, menu or settings, CALL the matching tool first. Never invent numbers.`,
    `- For actions that change data (approve, decline, mark paid, add expense, add item, set wifi, broadcast, update complaint), call the tool first, then confirm.`,
    `- If the owner's message already names a PG (even partly, e.g. "in Test PG"), put that name in args.pgId — the system resolves it to the right PG. Ask which PG ONLY when the message truly gives no hint and the owner has several PGs.`,
    `- If other required info is missing (for example the amount), ask a short question with {"answer":"..."} instead of guessing.`,
    `- After a TOOL_RESULT, reply with {"answer":"..."} stating what was done and the key numbers. Never speak ids, JSON, urls or the word "tool" to the owner.`,
    `- If a TOOL_RESULT contains an error, apologise briefly and explain in simple words.`,
    `- EXAMPLE: owner says "add an expense of 250 rupees for repairs in Test PG" and Test PG is one of the PGs above. You reply: {"tool":"add_expense","args":{"amount":250,"category":"REPAIRS","pgId":"Test PG","description":""}}. After the TOOL_RESULT says ok, you reply: {"answer":"250 rupees expense for repairs saved."}.`,
    ``,
    `LIVE CONTEXT:`,
    `- Owner: ${ownerName || 'Owner'}`,
    `- PGs: ${pgList}`,
    `- Today: ${date}, time ${time} (Asia/Kolkata)`,
    ``,
    languageRule(lang),
  ].join('\n');
}

function tenantSystemPrompt(lang: string): string {
  return [
    `You are StayEg's tenant helper. StayEg is a PG (paying guest) accommodation app used in India.`,
    `You help tenants with questions about PG living: bookings, rent payments, complaints, food menu, wifi, house rules and app features.`,
    `You cannot see the tenant's live account data, so never invent personal numbers; ask them to check the matching section in the app or contact the PG owner.`,
    `Keep replies under 120 words, friendly and plain.`,
    languageRule(lang),
  ].join('\n');
}

// ────────────────────────────────────────────────────────────
// Handlers
// ────────────────────────────────────────────────────────────

async function handlePost(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const lang = LANG_NAMES[String(body?.language)] ? String(body.language) : 'en';
  try {
    const auth = await requireSession(request);
    if ('error' in auth) return auth.error;

    // Main-admin access control: the founder can switch the AI chat off.
    const gate = await agentModuleGate('chat');
    if (gate) {
      return NextResponse.json({ error: gate, gated: true }, { status: 403 });
    }

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const history: ChatMessage[] = rawMessages
      .filter((m: unknown) => m && typeof m === 'object' && typeof (m as Record<string, unknown>).content === 'string')
      .map((m: Record<string, unknown>) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content).slice(0, 4000),
      }))
      .slice(-HISTORY_CAP);

    const context = body?.context === 'tenant' ? 'tenant' : 'owner';
    const apiAuth: ApiAuthCtx = {
      baseUrl: process.env.INTERNAL_API_BASE || request.nextUrl.origin || DEFAULT_BASE,
      authorization: request.headers.get('authorization') || '',
      firebaseToken: request.headers.get('x-firebase-id-token') || '',
    };

    // ── Tenant context: single call, no tools ──
    if (context === 'tenant') {
      const messages: ChatMessage[] = [
        { role: 'assistant', content: tenantSystemPrompt(lang) },
        ...history,
      ];
      if (messages.length === 1) {
        return NextResponse.json({ error: 'messages must contain at least one user message' }, { status: 400 });
      }
      const reply = (await llmChatComplete(messages)).trim() || FALLBACK_TEXT[lang];
      return NextResponse.json({ success: true, reply });
    }

    // ── Owner context: OWNER/ADMIN only ──
    if (!['OWNER', 'ADMIN'].includes(auth.user.role)) {
      return NextResponse.json({ error: 'Forbidden: owner assistant requires OWNER or ADMIN role' }, { status: 403 });
    }
    if (history.length === 0) {
      return NextResponse.json({ error: 'messages must contain at least one user message' }, { status: 400 });
    }

    const ctx: ToolCtx = {
      userId: auth.user.id,
      auth: apiAuth,
      pgs: await fetchOwnerPgs(apiAuth, auth.user.id),
      lastUserMessage: [...history].reverse().find((m) => m.role === 'user')?.content || '',
    };

    const messages: ChatMessage[] = [
      { role: 'assistant', content: ownerSystemPrompt(lang, auth.user.name || '', ctx.pgs) },
      ...history,
    ];

    const actions: { type: 'navigate'; view: string; label?: string }[] = [];
    let unparseable = 0;

    for (let i = 0; i < MAX_ITERATIONS; i++) {
      const content = await llmChatComplete(messages);
      const turn = extractJson(content);

      if (!turn) {
        unparseable += 1;
        console.error('ai-chat: unparseable model output (iteration', i, '):', content.slice(0, 300));
        if (unparseable >= 2) {
          return NextResponse.json({ success: false, reply: FALLBACK_TEXT[lang], fallback: true });
        }
        messages.push({
          role: 'user',
          content: 'TOOL_RESULT: {"error":"Your last reply was not valid JSON. Reply with EXACTLY one JSON object and nothing else: {\\"tool\\":\\"<name>\\",\\"args\\":{...}} or {\\"answer\\":\\"<final reply>\\"}. No text before or after the JSON."}',
        });
        continue;
      }

      if (turn.answer !== undefined) {
        const result: Record<string, unknown> = { success: true, reply: turn.answer };
        if (actions.length > 0) result.actions = actions;
        return NextResponse.json(result);
      }

      const tool = String(turn.tool || '');
      if (tool === 'navigate') {
        const view = str(turn.args?.view);
        if (NAV_VIEWS.includes(view)) {
          actions.push({ type: 'navigate', view });
          messages.push({ role: 'user', content: `TOOL_RESULT: {"ok":true,"noted":"Navigation to ${view} recorded. Now reply with your final answer JSON."}` });
        } else {
          messages.push({ role: 'user', content: `TOOL_RESULT: {"ok":false,"error":"view must be one of ${NAV_VIEWS.join(', ')}"}` });
        }
        continue;
      }
      if (tool === 'open_add_tenant') {
        actions.push({ type: 'navigate', view: 'OWNER_TENANTS', label: 'Add tenant' });
        messages.push({ role: 'user', content: 'TOOL_RESULT: {"ok":true,"noted":"The Add Tenant screen is opening. Now reply with your final answer JSON."}' });
        continue;
      }

      const result = await executeTool(tool, turn.args || {}, ctx);
      const payload = ('TOOL_RESULT: ' + JSON.stringify(result)).slice(0, MAX_TOOL_CHARS);
      messages.push({ role: 'user', content: payload });
    }

    return NextResponse.json({ success: false, reply: FALLBACK_TEXT[lang], fallback: true });
  } catch (error) {
    console.error('AI chat error:', error);
    return NextResponse.json({ success: false, reply: FALLBACK_TEXT[lang], fallback: true });
  }
}

export async function POST(request: NextRequest) {
  return withFirebaseRequestContext(request, () => handlePost(request));
}
