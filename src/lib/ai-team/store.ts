/**
 * StayEg AI Team store — SERVER ONLY.
 *
 * HYBRID BACKEND ARCHITECTURE:
 *   - Main StayEg application data lives in Supabase Postgres.
 *   - AI Agent Team data (task board, SOPs, projects, project tasks,
 *     automations, automation runs) lives in **FIREBASE FIRESTORE**
 *     (`ai-studio-stayeg-c7433d04-8e7c-418a-bc3c-18fb76b87788`), accessed
 *     via Firestore REST API v1 using the verified caller's Firebase ID token
 *     (enforced by `firestore.rules`, zero IAM needed).
 *   - Drop-in Prisma-compatible interface: all existing API routes and
 *     background workers keep the exact same method signatures.
 *   - Safe standby fallback: if a background/cron call arrives without a
 *     Firebase ID token, transparently falls back to Supabase (if configured)
 *     or local Prisma/SQLite so nothing crashes.
 */

import { prisma as sqlite } from '@/lib/prisma';
import { isSupabaseReady } from '@/lib/supabase';
import { supabaseAdmin } from '@/lib/supabase-admin';
import {
  hasActiveFirebaseSession,
  currentFirebaseUid,
  fsListDocs,
  fsGetDoc,
  fsCreateDoc,
  fsUpdateDoc,
  fsDeleteDoc,
  fsRunQuery,
} from '@/lib/firebase/firestore-rest';

/* ────────────────────────────────────────────────────────────
 * Collection / table definitions
 * ──────────────────────────────────────────────────────────── */

interface ModelDef {
  collection: string; // Firestore collection
  table: string;      // Supabase fallback table
  model: string;      // Prisma model accessor (SQLite fallback)
  cols: Record<string, string>;
  dates: string[];
}

const AI_TEAM_TASKS: ModelDef = {
  collection: 'ai_team_tasks',
  table: 'ai_team_tasks',
  model: 'aiTeamTask',
  cols: {
    id: 'id', title: 'title', details: 'details', assignee: 'assignee',
    priority: 'priority', status: 'status', workLog: 'work_log',
    dueDate: 'due_date', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt'],
};

const AGENT_SOPS: ModelDef = {
  collection: 'agent_sops',
  table: 'agent_sops',
  model: 'agentSop',
  cols: {
    id: 'id', title: 'title', content: 'content', dept: 'dept',
    agentId: 'agent_id', priority: 'priority', status: 'status',
    version: 'version', sourceType: 'source_type', fileName: 'file_name',
    tags: 'tags', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt'],
};

const AI_PROJECTS: ModelDef = {
  collection: 'ai_projects',
  table: 'ai_projects',
  model: 'aiProject',
  cols: {
    id: 'id', name: 'name', description: 'description', status: 'status',
    priority: 'priority', progress: 'progress', parentId: 'parent_id',
    leadAgent: 'lead_agent', dueDate: 'due_date', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt'],
};

const AI_PROJECT_TASKS: ModelDef = {
  collection: 'ai_project_tasks',
  table: 'ai_project_tasks',
  model: 'aiProjectTask',
  cols: {
    id: 'id', projectId: 'project_id', title: 'title', details: 'details',
    assignee: 'assignee', status: 'status', priority: 'priority',
    workLog: 'work_log', dueDate: 'due_date', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt'],
};

const AUTOMATIONS: ModelDef = {
  collection: 'automations',
  table: 'automations',
  model: 'automation',
  cols: {
    id: 'id', name: 'name', description: 'description', prompt: 'prompt',
    steps: 'steps', schedule: 'schedule', status: 'status',
    lastRunAt: 'last_run_at', nextRunAt: 'next_run_at',
    lastResult: 'last_result', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt', 'lastRunAt', 'nextRunAt'],
};

const AUTOMATION_RUNS: ModelDef = {
  collection: 'runs', // subcollection under automations/{automationId}/runs
  table: 'automation_runs',
  model: 'automationRun',
  cols: {
    id: 'id', automationId: 'automation_id', status: 'status', output: 'output',
    error: 'error', stepsDone: 'steps_done', stepsTotal: 'steps_total',
    trigger: 'trigger_type', startedAt: 'started_at', finishedAt: 'finished_at',
  },
  dates: ['startedAt', 'finishedAt'],
};

/* ────────────────────────────────────────────────────────────
 * Row types — identical to the Prisma model scalars
 * ──────────────────────────────────────────────────────────── */

export interface AiTeamTaskRow {
  id: string; title: string; details: string; assignee: string;
  priority: string; status: string; workLog: string;
  dueDate: string | null; createdBy: string;
  createdAt: Date; updatedAt: Date;
}

export interface AgentSopRow {
  id: string; title: string; content: string; dept: string;
  agentId: string | null; priority: string; status: string;
  version: number; sourceType: string; fileName: string | null;
  tags: string; createdBy: string; createdAt: Date; updatedAt: Date;
}

export interface AiProjectRow {
  id: string; name: string; description: string; status: string;
  priority: string; progress: number; parentId: string | null;
  leadAgent: string | null; dueDate: string | null; createdBy: string;
  createdAt: Date; updatedAt: Date;
}

export interface AiProjectTaskRow {
  id: string; projectId: string | null; title: string; details: string;
  assignee: string | null; status: string; priority: string;
  workLog: string; dueDate: string | null; createdBy: string;
  createdAt: Date; updatedAt: Date;
  project?: { name: string };
}

export interface AutomationRunRow {
  id: string; automationId: string; status: string; output: string;
  error: string | null; stepsDone: number; stepsTotal: number;
  trigger: string; startedAt: Date; finishedAt: Date | null;
}

export interface AutomationRow {
  id: string; name: string; description: string; prompt: string;
  steps: string; schedule: string; status: string;
  lastRunAt: Date | null; nextRunAt: Date | null;
  lastResult: string; createdBy: string;
  createdAt: Date; updatedAt: Date;
}

export type AutomationRowWithRuns = AutomationRow & { runs: AutomationRunRow[] };

/* ────────────────────────────────────────────────────────────
 * Query argument shapes
 * ──────────────────────────────────────────────────────────── */

type Scalar = string | number | boolean | null | Date;
type FieldCond = Scalar | {
  in?: unknown[]; not?: Scalar; lt?: Scalar; lte?: Scalar;
  gt?: Scalar; gte?: Scalar; contains?: string; startsWith?: string;
};
type WhereClause = { OR?: Array<Record<string, FieldCond>> } & Record<string, FieldCond>;
type Order = string | Array<Record<string, 'asc' | 'desc'>>;

interface FindArgs {
  where?: WhereClause;
  orderBy?: Order;
  take?: number;
  select?: Record<string, unknown>;
}

type SbQuery = any;

/* ────────────────────────────────────────────────────────────
 * Backend mode selection — Firebase Firestore FIRST
 * ──────────────────────────────────────────────────────────── */

type Mode = 'firebase' | 'supabase' | 'sqlite';
const probeCache = new Map<string, { mode: Mode; at: number }>();
const PROBE_TTL = 60_000;

async function modeOf(def: ModelDef): Promise<Mode> {
  if (hasActiveFirebaseSession()) return 'firebase';
  if (!isSupabaseReady()) return 'sqlite';

  const cached = probeCache.get(def.table);
  if (cached && Date.now() - cached.at < PROBE_TTL) return cached.mode;

  let mode: Mode = 'sqlite';
  try {
    const { error } = await supabaseAdmin.from(def.table).select('id').limit(1);
    if (!error) mode = 'supabase';
  } catch {
    mode = 'sqlite';
  }
  probeCache.set(def.table, { mode, at: Date.now() });
  return mode;
}

/* ────────────────────────────────────────────────────────────
 * Generic filtering / sorting helpers (shared across backends)
 * ──────────────────────────────────────────────────────────── */

function matchCond(rowVal: unknown, cond: FieldCond): boolean {
  if (cond === null) return rowVal === null || rowVal === undefined;
  if (cond instanceof Date) {
    const t = rowVal instanceof Date ? rowVal.getTime() : new Date(String(rowVal)).getTime();
    return t === cond.getTime();
  }
  if (typeof cond !== 'object') {
    if (rowVal === null || rowVal === undefined) return false;
    return rowVal === cond || String(rowVal) === String(cond);
  }
  for (const [op, v] of Object.entries(cond as Record<string, unknown>)) {
    const rv = rowVal instanceof Date ? rowVal.getTime()
      : typeof rowVal === 'string' && v instanceof Date ? new Date(rowVal).getTime() : rowVal;
    const sv = v instanceof Date ? v.getTime() : v;
    if (op === 'in') {
      if (!Array.isArray(v) || !v.some((x) => String(x) === String(rowVal))) return false;
    } else if (op === 'not') {
      if (matchCond(rowVal, v as FieldCond)) return false;
    } else if (op === 'lt') {
      if (!(Number(rv) < Number(sv))) return false;
    } else if (op === 'lte') {
      if (!(Number(rv) <= Number(sv))) return false;
    } else if (op === 'gt') {
      if (!(Number(rv) > Number(sv))) return false;
    } else if (op === 'gte') {
      if (!(Number(rv) >= Number(sv))) return false;
    } else if (op === 'contains') {
      if (!String(rowVal ?? '').toLowerCase().includes(String(v).toLowerCase())) return false;
    } else if (op === 'startsWith') {
      if (!String(rowVal ?? '').toLowerCase().startsWith(String(v).toLowerCase())) return false;
    }
  }
  return true;
}

function matchRow(row: Record<string, unknown>, where: WhereClause): boolean {
  const { OR, ...and } = where;
  for (const [field, cond] of Object.entries(and)) {
    if (cond === undefined) continue;
    if (!matchCond(row[field], cond as FieldCond)) return false;
  }
  if (OR && OR.length > 0) {
    return OR.some((sub) => Object.entries(sub).every(([f, c]) => matchCond(row[f], c as FieldCond)));
  }
  return true;
}

function normalizeOrder(order?: Order): Array<[string, 'asc' | 'desc']> {
  if (!order) return [];
  if (typeof order === 'string') return [[order, 'asc']];
  return (order as Array<Record<string, 'asc' | 'desc'>>).map((o) => {
    const [f, d] = Object.entries(o)[0];
    return [f, d] as [string, 'asc' | 'desc'];
  });
}

function jsSort<T extends Record<string, unknown>>(rows: T[], order: Array<[string, 'asc' | 'desc']>): T[] {
  const sorted = [...rows];
  for (const [field, dir] of [...order].reverse()) {
    const mul = dir === 'desc' ? -1 : 1;
    sorted.sort((a, b) => {
      const av = a[field], bv = b[field];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const an = av instanceof Date ? av.getTime() : typeof av === 'number' ? av : NaN;
      const bn = bv instanceof Date ? bv.getTime() : typeof bv === 'number' ? bv : NaN;
      if (!Number.isNaN(an) && !Number.isNaN(bn)) return (an - bn) * mul;
      return String(av).localeCompare(String(bv)) * mul;
    });
  }
  return sorted;
}

/* ────────────────────────────────────────────────────────────
 * Firebase Firestore Payload Normalizers (strict blueprint sync)
 * ──────────────────────────────────────────────────────────── */

const str = (v: unknown, max: number, fallback = ''): string =>
  (typeof v === 'string' ? v : v == null ? fallback : String(v)).slice(0, max);
const optStr = (v: unknown, max: number): string | null =>
  v === null || v === undefined || v === '' ? null : String(v).slice(0, max);
const safeId = (): string => crypto.randomUUID();
const ownerIdOrThrow = (): string => {
  const uid = currentFirebaseUid();
  if (!uid) throw new Error('Missing Firebase user UID for Firestore write');
  return uid;
};

function normalizeFsCreate(def: ModelDef, raw: Record<string, unknown>): Record<string, unknown> {
  const ownerId = ownerIdOrThrow();
  switch (def.table) {
    case 'ai_team_tasks':
      return {
        title: str(raw.title, 300, 'Untitled task'),
        details: str(raw.details, 4000, ''),
        assignee: str(raw.assignee, 80, 'captain'),
        priority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(raw.priority)) ? String(raw.priority) : 'MEDIUM',
        status: ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'].includes(String(raw.status)) ? String(raw.status) : 'TODO',
        workLog: str(raw.workLog, 8000, ''),
        dueDate: optStr(raw.dueDate, 40),
        ownerId,
        createdBy: str(raw.createdBy, 80, 'founder'),
      };
    case 'agent_sops':
      return {
        title: str(raw.title, 300, 'Untitled SOP'),
        content: str(raw.content, 20000, ''),
        dept: str(raw.dept, 80, 'general'),
        agentId: optStr(raw.agentId, 80),
        priority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(raw.priority)) ? String(raw.priority) : 'MEDIUM',
        status: ['DRAFT', 'ACTIVE', 'ARCHIVED'].includes(String(raw.status)) ? String(raw.status) : 'ACTIVE',
        version: typeof raw.version === 'number' && Number.isFinite(raw.version) ? Math.max(1, Math.min(10000, Math.floor(raw.version))) : 1,
        sourceType: str(raw.sourceType, 40, 'manual'),
        fileName: optStr(raw.fileName, 200),
        tags: str(raw.tags, 500, ''),
        ownerId,
        createdBy: str(raw.createdBy, 80, 'founder'),
      };
    case 'ai_projects':
      return {
        name: str(raw.name, 200, 'Untitled Project'),
        description: str(raw.description, 4000, ''),
        status: ['PLANNED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'].includes(String(raw.status)) ? String(raw.status) : 'ACTIVE',
        priority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(raw.priority)) ? String(raw.priority) : 'MEDIUM',
        progress: typeof raw.progress === 'number' && Number.isFinite(raw.progress) ? Math.max(0, Math.min(100, raw.progress)) : 0,
        parentId: optStr(raw.parentId, 128),
        leadAgent: optStr(raw.leadAgent, 80),
        dueDate: optStr(raw.dueDate, 40),
        ownerId,
        createdBy: str(raw.createdBy, 80, 'founder'),
      };
    case 'ai_project_tasks':
      return {
        projectId: optStr(raw.projectId, 128),
        title: str(raw.title, 300, 'Untitled task'),
        details: str(raw.details, 4000, ''),
        assignee: optStr(raw.assignee, 80),
        status: ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'].includes(String(raw.status)) ? String(raw.status) : 'TODO',
        priority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(raw.priority)) ? String(raw.priority) : 'MEDIUM',
        workLog: str(raw.workLog, 8000, ''),
        dueDate: optStr(raw.dueDate, 40),
        ownerId,
        createdBy: str(raw.createdBy, 80, 'founder'),
      };
    case 'automations':
      return {
        name: str(raw.name, 200, 'Untitled automation'),
        description: str(raw.description, 2000, ''),
        prompt: str(raw.prompt, 8000, ''),
        steps: typeof raw.steps === 'string' ? raw.steps.slice(0, 10000) : JSON.stringify(raw.steps ?? []).slice(0, 10000),
        schedule: str(raw.schedule, 120, 'manual'),
        status: ['ACTIVE', 'PAUSED', 'DISABLED'].includes(String(raw.status)) ? String(raw.status) : 'ACTIVE',
        lastRunAt: raw.lastRunAt instanceof Date ? raw.lastRunAt : null,
        nextRunAt: raw.nextRunAt instanceof Date ? raw.nextRunAt : null,
        lastResult: str(raw.lastResult, 8000, ''),
        ownerId,
        createdBy: str(raw.createdBy, 80, 'founder'),
      };
    case 'automation_runs':
      return {
        automationId: str(raw.automationId, 128, ''),
        status: ['RUNNING', 'SUCCESS', 'FAILED'].includes(String(raw.status)) ? String(raw.status) : 'RUNNING',
        output: str(raw.output, 12000, ''),
        error: optStr(raw.error, 2000),
        stepsDone: typeof raw.stepsDone === 'number' ? Math.max(0, Math.min(1000, raw.stepsDone)) : 0,
        stepsTotal: typeof raw.stepsTotal === 'number' ? Math.max(0, Math.min(1000, raw.stepsTotal)) : 0,
        trigger: str(raw.trigger, 40, 'manual'),
        ownerId,
        finishedAt: raw.finishedAt instanceof Date ? raw.finishedAt : null,
      };
    default:
      return { ...raw, ownerId };
  }
}

const MUTABLE_KEYS: Record<string, string[]> = {
  ai_team_tasks: ['title', 'details', 'assignee', 'priority', 'status', 'workLog', 'dueDate'],
  agent_sops: ['title', 'content', 'dept', 'agentId', 'priority', 'status', 'version', 'sourceType', 'fileName', 'tags'],
  ai_projects: ['name', 'description', 'status', 'priority', 'progress', 'parentId', 'leadAgent', 'dueDate'],
  ai_project_tasks: ['projectId', 'title', 'details', 'assignee', 'status', 'priority', 'workLog', 'dueDate'],
  automations: ['name', 'description', 'prompt', 'steps', 'schedule', 'status', 'lastRunAt', 'nextRunAt', 'lastResult'],
  automation_runs: ['status', 'output', 'error', 'stepsDone', 'stepsTotal', 'finishedAt'],
};

function normalizeFsPatch(def: ModelDef, raw: Record<string, unknown>): Record<string, unknown> {
  const allowed = MUTABLE_KEYS[def.table] || [];
  const out: Record<string, unknown> = {};
  for (const key of allowed) {
    if (raw[key] !== undefined) out[key] = raw[key];
  }
  return out;
}

const runParentCache = new Map<string, string>();

function fsDocToRow<T>(doc: { id: string; data: Record<string, unknown> }): T {
  return { id: doc.id, ...doc.data } as T;
}

/* ────────────────────────────────────────────────────────────
 * Core CRUD (Firebase Firestore path)
 * ──────────────────────────────────────────────────────────── */

async function fsFindMany<T>(def: ModelDef, args: FindArgs = {}): Promise<T[]> {
  let rows: Array<Record<string, unknown>>;
  if (def.table === 'automation_runs') {
    const autoId = typeof args.where?.automationId === 'string' ? args.where.automationId : null;
    if (autoId) {
      const docs = await fsListDocs(`automations/${autoId}/runs`, { pageSize: args.take ?? 100 });
      rows = docs.map((d) => {
        runParentCache.set(d.id, autoId);
        return fsDocToRow<Record<string, unknown>>(d);
      });
    } else {
      const automations = await fsListDocs('automations', { pageSize: 100 });
      const nested = await Promise.all(
        automations.map((a) =>
          fsListDocs(`automations/${a.id}/runs`, { pageSize: 20 }).then((ds) =>
            ds.map((d) => {
              runParentCache.set(d.id, a.id);
              return fsDocToRow<Record<string, unknown>>(d);
            })
          )
        )
      );
      rows = nested.flat();
    }
  } else {
    const docs = await fsListDocs(def.collection, { pageSize: 300 });
    rows = docs.map((d) => fsDocToRow<Record<string, unknown>>(d));
  }

  if (args.where) rows = rows.filter((r) => matchRow(r, args.where!));
  const order = normalizeOrder(args.orderBy);
  if (order.length > 0) rows = jsSort(rows, order);
  if (args.take) rows = rows.slice(0, args.take);

  const selectArg = args.select && typeof args.select === 'object' ? args.select : null;
  if (selectArg?.project && def.table === 'ai_project_tasks') {
    const projectDocs = await fsListDocs('ai_projects', { pageSize: 200 }).catch(() => []);
    const names = new Map(projectDocs.map((p) => [p.id, String(p.data.name || '')]));
    for (const r of rows) {
      const pid = typeof r.projectId === 'string' ? r.projectId : '';
      r.project = pid ? { name: names.get(pid) || '' } : undefined;
    }
  }

  return rows as T[];
}

async function fsFindUnique<T>(def: ModelDef, id: string): Promise<T | null> {
  if (def.table === 'automation_runs') {
    const parentId = runParentCache.get(id);
    if (!parentId) return null;
    const doc = await fsGetDoc(`automations/${parentId}/runs/${id}`);
    return doc ? fsDocToRow<T>(doc) : null;
  }
  const doc = await fsGetDoc(`${def.collection}/${id}`);
  return doc ? fsDocToRow<T>(doc) : null;
}

async function fsCreate<T>(def: ModelDef, data: Record<string, unknown>): Promise<T> {
  const id = typeof data.id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(data.id) ? data.id : safeId();
  const payload = normalizeFsCreate(def, data);
  if (def.table === 'automation_runs') {
    const autoId = String(payload.automationId || '');
    if (!autoId) throw new Error('automationId is required to create an automation run');
    const created = await fsCreateDoc(`automations/${autoId}/runs`, id, payload, ['startedAt']);
    runParentCache.set(created.id, autoId);
    return fsDocToRow<T>(created);
  }
  const created = await fsCreateDoc(def.collection, id, payload, ['createdAt', 'updatedAt']);
  return fsDocToRow<T>(created);
}

async function fsUpdate<T>(def: ModelDef, id: string, data: Record<string, unknown>): Promise<T> {
  const patch = normalizeFsPatch(def, data);
  if (def.table === 'automation_runs') {
    const autoId = typeof data.automationId === 'string' ? data.automationId : runParentCache.get(id);
    if (!autoId) throw new Error('Record not found');
    const updated = await fsUpdateDoc(`automations/${autoId}/runs/${id}`, patch, []);
    return fsDocToRow<T>(updated);
  }
  const updated = await fsUpdateDoc(`${def.collection}/${id}`, patch, ['updatedAt']);
  return fsDocToRow<T>(updated);
}

async function fsUpdateMany(def: ModelDef, where: WhereClause, data: Record<string, unknown>): Promise<{ count: number }> {
  const matches = await fsFindMany<{ id: string }>(def, { where });
  let count = 0;
  for (const row of matches) {
    await fsUpdate(def, row.id, data);
    count++;
  }
  return { count };
}

async function fsDelete<T>(def: ModelDef, id: string): Promise<T | null> {
  const existing = await fsFindUnique<T>(def, id);
  if (!existing) throw new Error('Record not found');
  if (def.table === 'automation_runs') {
    const autoId = runParentCache.get(id);
    if (!autoId) throw new Error('Record not found');
    await fsDeleteDoc(`automations/${autoId}/runs/${id}`);
    runParentCache.delete(id);
    return existing;
  }
  await fsDeleteDoc(`${def.collection}/${id}`);
  return existing;
}

async function fsAttachRuns(rows: AutomationRow[]): Promise<AutomationRowWithRuns[]> {
  const enriched = await Promise.all(
    rows.map(async (r) => {
      const runs = await fsListDocs(`automations/${r.id}/runs`, { pageSize: 20 })
        .then((ds) =>
          jsSort(
            ds.map((d) => {
              runParentCache.set(d.id, r.id);
              return fsDocToRow<Record<string, unknown>>(d);
            }),
            [['startedAt', 'desc']]
          ).slice(0, 5) as unknown as AutomationRunRow[]
        )
        .catch(() => [] as AutomationRunRow[]);
      return { ...r, runs };
    })
  );
  return enriched;
}

/* ────────────────────────────────────────────────────────────
 * Legacy Supabase mapping helpers (standby fallback only)
 * ──────────────────────────────────────────────────────────── */

const ser = (v: unknown): unknown => (v instanceof Date ? v.toISOString() : v);

function mapOut<T>(def: ModelDef, row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [field, col] of Object.entries(def.cols)) {
    const v = row[col];
    if (v === undefined) continue;
    if (def.dates.includes(field) && typeof v === 'string') {
      const d = new Date(v);
      out[field] = Number.isNaN(d.getTime()) ? v : d;
    } else {
      out[field] = v;
    }
  }
  return out as T;
}

const mapIn = (def: ModelDef, data: Record<string, unknown>): Record<string, unknown> => {
  const row: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    const col = def.cols[k];
    if (!col || v === undefined) continue;
    row[col] = ser(v);
  }
  return row;
};

function applyCond(q: SbQuery, col: string, cond: FieldCond): SbQuery {
  if (cond === null) return q.is(col, null);
  if (cond instanceof Date || typeof cond !== 'object') return q.eq(col, ser(cond));
  for (const [op, v] of Object.entries(cond as Record<string, unknown>)) {
    if (op === 'in') {
      const arr = Array.isArray(v) ? v : [];
      if (arr.length === 0) return q.eq('id', '__no_match__');
      q = q.in(col, arr.map(ser));
    } else if (op === 'not') {
      q = v === null || v === undefined
        ? q.not(col, 'is', null)
        : (v instanceof Date || typeof v !== 'object' ? q.neq(col, ser(v)) : q);
    } else if (op === 'lt') q = q.lt(col, ser(v));
    else if (op === 'lte') q = q.lte(col, ser(v));
    else if (op === 'gt') q = q.gt(col, ser(v));
    else if (op === 'gte') q = q.gte(col, ser(v));
    else if (op === 'contains') q = q.ilike(col, `%${String(v)}%`);
    else if (op === 'startsWith') q = q.ilike(col, `${String(v)}%`);
  }
  return q;
}

async function sbFindMany<T>(def: ModelDef, args: FindArgs = {}): Promise<T[]> {
  let q: SbQuery = supabaseAdmin.from(def.table).select('*');
  const where = args.where || {};
  const { OR, ...and } = where;
  for (const [field, cond] of Object.entries(and)) {
    if (cond === undefined) continue;
    q = applyCond(q, def.cols[field], cond as FieldCond);
  }
  const { data, error } = await q.limit(1000);
  if (error) throw new Error(`ai-store ${def.table} findMany: ${error.message}`);
  let rows = ((data || []) as Record<string, unknown>[]).map((r) => mapOut<Record<string, unknown>>(def, r));
  if (OR && OR.length > 0) rows = rows.filter((r) => matchRow(r, where));
  const order = normalizeOrder(args.orderBy);
  if (order.length > 0) rows = jsSort(rows, order);
  if (args.take) rows = rows.slice(0, args.take);
  return rows as T[];
}

async function sbCreate<T>(def: ModelDef, data: Record<string, unknown>): Promise<T> {
  const payload = mapIn(def, data);
  payload.id = typeof data.id === 'string' && data.id ? data.id : safeId();
  const { data: rows, error } = await supabaseAdmin.from(def.table).insert(payload).select();
  if (error) throw new Error(`ai-store ${def.table} create: ${error.message}`);
  if (!rows?.[0]) throw new Error(`ai-store ${def.table} create: no row returned`);
  return mapOut<T>(def, rows[0]);
}

async function sbUpdate<T>(def: ModelDef, id: string, data: Record<string, unknown>): Promise<T> {
  const payload = mapIn(def, data);
  payload.updated_at = new Date().toISOString();
  const { data: rows, error } = await supabaseAdmin.from(def.table).update(payload).eq('id', id).select();
  if (error) throw new Error(`ai-store ${def.table} update: ${error.message}`);
  if (!rows?.[0]) throw new Error('Record not found');
  return mapOut<T>(def, rows[0]);
}

async function sbDelete<T>(def: ModelDef, id: string): Promise<T | null> {
  const { data: rows, error } = await supabaseAdmin.from(def.table).delete().eq('id', id).select();
  if (error) throw new Error(`ai-store ${def.table} delete: ${error.message}`);
  if (!rows?.[0]) throw new Error('Record not found');
  return mapOut<T>(def, rows[0]);
}

/* ────────────────────────────────────────────────────────────
 * Model factory
 * ──────────────────────────────────────────────────────────── */

const sqliteAi = sqlite as unknown as Record<string, any>;

function makeModel<Row extends Record<string, unknown>>(def: ModelDef) {
  const viaSqlite = <R>(op: (m: any) => R | Promise<R>): Promise<R> =>
    Promise.resolve(op(sqliteAi[def.model])) as Promise<R>;

  return {
    findMany: async (args?: FindArgs & { include?: unknown }): Promise<Row[]> => {
      const m = await modeOf(def);
      if (m === 'firebase') return fsFindMany<Row>(def, args);
      if (m === 'supabase') return sbFindMany<Row>(def, args);
      return viaSqlite((mod) => mod.findMany(args)) as Promise<Row[]>;
    },
    findFirst: async (args?: FindArgs): Promise<Row | null> => {
      const rows = await makeModel<Row>(def).findMany({ ...args, take: 1 });
      return rows[0] ?? null;
    },
    findUnique: async (args: { where: { id: string }; select?: Record<string, unknown> }): Promise<Row | null> => {
      const m = await modeOf(def);
      if (m === 'firebase') return fsFindUnique<Row>(def, args.where.id);
      if (m === 'supabase') {
        const rows = await sbFindMany<Row>(def, { where: { id: args.where.id } as WhereClause, select: args.select });
        return rows[0] ?? null;
      }
      return viaSqlite((mod) => (mod.findUnique ? mod.findUnique(args) : null)) as Promise<Row | null>;
    },
    create: async (args: { data: Record<string, unknown> }): Promise<Row> => {
      const m = await modeOf(def);
      if (m === 'firebase') return fsCreate<Row>(def, args.data);
      if (m === 'supabase') return sbCreate<Row>(def, args.data);
      return viaSqlite((mod) => mod.create(args)) as Promise<Row>;
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }): Promise<Row> => {
      const m = await modeOf(def);
      if (m === 'firebase') return fsUpdate<Row>(def, args.where.id, args.data);
      if (m === 'supabase') return sbUpdate<Row>(def, args.where.id, args.data);
      return viaSqlite((mod) => mod.update(args)) as Promise<Row>;
    },
    updateMany: async (args: { where: WhereClause; data: Record<string, unknown> }): Promise<{ count: number }> => {
      const m = await modeOf(def);
      if (m === 'firebase') return fsUpdateMany(def, args.where, args.data);
      if (m === 'supabase') {
        const matches = await sbFindMany<{ id: string }>(def, { where: args.where });
        let count = 0;
        for (const r of matches) {
          await sbUpdate(def, r.id, args.data);
          count++;
        }
        return { count };
      }
      return viaSqlite((mod) => (mod.updateMany ? mod.updateMany(args) : { count: 0 })) as Promise<{ count: number }>;
    },
    delete: async (args: { where: { id: string } }): Promise<Row | null> => {
      const m = await modeOf(def);
      if (m === 'firebase') return fsDelete<Row>(def, args.where.id);
      if (m === 'supabase') return sbDelete<Row>(def, args.where.id);
      return viaSqlite((mod) => (mod.delete ? mod.delete(args) : null)) as Promise<Row | null>;
    },
  };
}

/* groupBy (ai_project_tasks only) */
interface GroupCount { projectId: string | null; status: string; _count: { _all: number } }

function computeGroupBy(rows: Array<{ projectId: string | null; status: string }>): GroupCount[] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.projectId ?? '__none__'}|${r.status}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].map(([key, n]) => {
    const [projectId, status] = key.split('|');
    return { projectId: projectId === '__none__' ? null : projectId, status, _count: { _all: n } };
  });
}

const aiTeamTask = makeModel<AiTeamTaskRow>(AI_TEAM_TASKS);
const agentSop = makeModel<AgentSopRow>(AGENT_SOPS);
const aiProject = makeModel<AiProjectRow>(AI_PROJECTS);
const aiProjectTaskBase = makeModel<AiProjectTaskRow>(AI_PROJECT_TASKS);
const automationRun = makeModel<AutomationRunRow>(AUTOMATION_RUNS);
const automationBase = makeModel<AutomationRow>(AUTOMATIONS);

const aiProjectTask = {
  ...aiProjectTaskBase,
  groupBy: async (args: { by: string[]; _count: { _all: true } }): Promise<GroupCount[]> => {
    const m = await modeOf(AI_PROJECT_TASKS);
    if (m === 'firebase') {
      const docs = await fsListDocs('ai_project_tasks', { pageSize: 500 });
      return computeGroupBy(
        docs.map((d) => ({
          projectId: typeof d.data.projectId === 'string' ? d.data.projectId : null,
          status: String(d.data.status || 'TODO'),
        }))
      );
    }
    if (m === 'supabase') {
      const { data, error } = await supabaseAdmin.from(AI_PROJECT_TASKS.table).select('project_id,status').limit(5000);
      if (error) throw new Error(`ai-store groupBy: ${error.message}`);
      return computeGroupBy(
        ((data || []) as Array<{ project_id: string | null; status: string }>).map((r) => ({
          projectId: r.project_id,
          status: r.status,
        }))
      );
    }
    return (await Promise.resolve(sqliteAi.aiProjectTask.groupBy ? sqliteAi.aiProjectTask.groupBy(args) : [])) as GroupCount[];
  },
};

const automation = {
  ...automationBase,
  findMany: async (args?: FindArgs & { include?: { runs?: unknown } }): Promise<AutomationRowWithRuns[]> => {
    const m = await modeOf(AUTOMATIONS);
    if (m === 'firebase') {
      return fsAttachRuns(await fsFindMany<AutomationRow>(AUTOMATIONS, args));
    }
    if (m === 'supabase') {
      const rows = await sbFindMany<AutomationRow>(AUTOMATIONS, args);
      return rows.map((r) => ({ ...r, runs: [] }));
    }
    return (await Promise.resolve(sqliteAi.automation.findMany ? sqliteAi.automation.findMany(args) : [])) as AutomationRowWithRuns[];
  },
  findUnique: async (args: { where: { id: string }; include?: { runs?: unknown } }): Promise<AutomationRowWithRuns | null> => {
    const m = await modeOf(AUTOMATIONS);
    if (m === 'firebase') {
      const row = await fsFindUnique<AutomationRow>(AUTOMATIONS, args.where.id);
      return row ? (await fsAttachRuns([row]))[0] : null;
    }
    if (m === 'supabase') {
      const rows = await sbFindMany<AutomationRow>(AUTOMATIONS, { where: { id: args.where.id } as WhereClause });
      return rows[0] ? { ...rows[0], runs: [] } : null;
    }
    return ((await Promise.resolve(sqliteAi.automation.findUnique ? sqliteAi.automation.findUnique(args) : null)) ?? null) as AutomationRowWithRuns | null;
  },
  create: async (args: { data: Record<string, unknown> }): Promise<AutomationRowWithRuns> => {
    const row = await automationBase.create(args);
    return { ...row, runs: [] };
  },
};

export const prisma = {
  aiTeamTask,
  agentSop,
  aiProject,
  aiProjectTask,
  automation,
  automationRun,
};

export type AiTeamStoreMode = Mode;

/** Which backend each AI-team collection is currently using. */
export async function aiTeamStoreModes(): Promise<Record<string, Mode>> {
  const out: Record<string, Mode> = {};
  for (const def of [AI_TEAM_TASKS, AGENT_SOPS, AI_PROJECTS, AI_PROJECT_TASKS, AUTOMATIONS, AUTOMATION_RUNS]) {
    out[def.collection] = await modeOf(def);
  }
  return out;
}
