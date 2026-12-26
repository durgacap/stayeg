/**
 * StayEg AI Team store — SERVER ONLY.
 *
 * PURPOSE (founder's order, 2026-12-26):
 *   Auth lives in Firebase. The application backend (including the AI agent
 *   team's task board, SOPs, projects, automations) lives in SUPABASE.
 *   The previous implementation stored AI-team data in local SQLite via
 *   Prisma, which silently dies on Vercel (serverless has no persistent
 *   disk). This store moves that data to Supabase Postgres over the REST
 *   API (no TCP needed) while keeping a safe local fallback.
 *
 * HOW IT WORKS:
 *   - Prisma-compatible drop-in: exposes `prisma`-shaped model objects
 *     (findMany / findFirst / findUnique / create / update / updateMany /
 *     delete / groupBy) for exactly the query shapes the AI-team code uses.
 *     Call sites only swap the import — zero logic changes anywhere.
 *   - SUPABASE-FIRST: once the Supabase tables exist (run
 *     supabase/migrations/009_ai_team_supabase.sql), all reads/writes go to
 *     Supabase automatically (60s probe cache — no restart needed).
 *   - SQLITE-FALLBACK: until the migration is applied (or if Supabase is
 *     unreachable), every call transparently falls back to the original
 *     Prisma/SQLite store, so nothing ever breaks or loses data.
 *   - One-shot backfill: scripts/backfill-ai-team-to-supabase.mjs copies
 *     existing SQLite rows into Supabase (idempotent, run after migration).
 */

import { prisma as sqlite } from '@/lib/prisma';
import { supabaseAdmin } from '@/lib/supabase-admin';

/* ────────────────────────────────────────────────────────────
 * Table definitions (camelCase field → snake_case column)
 * ──────────────────────────────────────────────────────────── */

interface ModelDef {
  table: string;   // Supabase table
  model: string;   // Prisma model accessor (SQLite fallback)
  cols: Record<string, string>;
  dates: string[];
}

const AI_TEAM_TASKS: ModelDef = {
  table: 'ai_team_tasks', model: 'aiTeamTask',
  cols: {
    id: 'id', title: 'title', details: 'details', assignee: 'assignee',
    priority: 'priority', status: 'status', workLog: 'work_log',
    dueDate: 'due_date', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt'],
};

const AGENT_SOPS: ModelDef = {
  table: 'agent_sops', model: 'agentSop',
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
  table: 'ai_projects', model: 'aiProject',
  cols: {
    id: 'id', name: 'name', description: 'description', status: 'status',
    priority: 'priority', progress: 'progress', parentId: 'parent_id',
    leadAgent: 'lead_agent', dueDate: 'due_date', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt'],
};

const AI_PROJECT_TASKS: ModelDef = {
  table: 'ai_project_tasks', model: 'aiProjectTask',
  cols: {
    id: 'id', projectId: 'project_id', title: 'title', details: 'details',
    assignee: 'assignee', status: 'status', priority: 'priority',
    workLog: 'work_log', dueDate: 'due_date', createdBy: 'created_by',
    createdAt: 'created_at', updatedAt: 'updated_at',
  },
  dates: ['createdAt', 'updatedAt'],
};

const AUTOMATIONS: ModelDef = {
  table: 'automations', model: 'automation',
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
  table: 'automation_runs', model: 'automationRun',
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
  /* attached only when the caller selects { project: { select: { name } } } */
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
 * Query argument shapes (the exact shapes the AI-team code uses)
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

type SbQuery = any; // supabase-js PostgrestFilterBuilder (chainable)

/* ────────────────────────────────────────────────────────────
 * Backend probe — Supabase-first with SQLite fallback (60s cache)
 * ──────────────────────────────────────────────────────────── */

type Mode = 'supabase' | 'sqlite';
const probeCache = new Map<string, { mode: Mode; at: number }>();
const PROBE_TTL = 60_000;

async function modeOf(def: ModelDef): Promise<Mode> {
  const cached = probeCache.get(def.table);
  if (cached && Date.now() - cached.at < PROBE_TTL) return cached.mode;

  let mode: Mode = 'sqlite';
  try {
    const { error } = await supabaseAdmin.from(def.table).select('id').limit(1);
    if (!error) {
      mode = 'supabase';
    } else {
      const code = (error as { code?: string }).code || '';
      const missing = code === 'PGRST205' || String(error.message || '').includes('Could not find the table');
      if (!missing) {
        console.warn(`[ai-store] ${def.table}: supabase probe error (${error.message}) — using SQLite fallback`);
      } else if (!cached || cached.mode !== 'sqlite') {
        console.warn(`[ai-store] ${def.table}: table missing in Supabase — using SQLite fallback. Fix: run supabase/migrations/009_ai_team_supabase.sql in the Supabase SQL editor, then bun run ai-team:backfill`);
      }
    }
  } catch (e) {
    console.warn(`[ai-store] ${def.table}: supabase unreachable (${e instanceof Error ? e.message : 'unknown'}) — using SQLite fallback`);
  }

  if (!cached || cached.mode !== mode) {
    if (mode === 'supabase') console.log(`[ai-store] ${def.table}: ACTIVE on Supabase Postgres`);
    probeCache.set(def.table, { mode, at: Date.now() });
  } else {
    cached.at = Date.now();
  }
  return mode;
}

/* ────────────────────────────────────────────────────────────
 * Mapping helpers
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

/* ────────────────────────────────────────────────────────────
 * Where translation (equality, in/not/lt/lte/gt/gte/contains/startsWith, OR)
 * ──────────────────────────────────────────────────────────── */

const OR_VALUE_SAFE = /^[\w\s.@-]+$/; // PostgREST or() syntax-safe values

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

/** All OR sub-conditions must be plain equality with syntax-safe values. */
function orIsRestSafe(or: Array<Record<string, FieldCond>>): boolean {
  return or.every((sub) =>
    Object.values(sub).every((cond) =>
      cond !== null && !(cond instanceof Date) && typeof cond !== 'object'
        ? String(cond).match(OR_VALUE_SAFE) !== null
        : false
    )
  );
}

function buildOrString(or: Array<Record<string, FieldCond>>, cols: Record<string, string>): string {
  return or
    .map((sub) =>
      Object.entries(sub)
        .map(([field, cond]) => `${cols[field]}.eq.${String(cond)}`)
        .join(',')
    )
    .join(',');
}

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
 * Core CRUD (Supabase path)
 * ──────────────────────────────────────────────────────────── */

const JS_PATH_CAP = 1000;

async function sbFindMany<T>(def: ModelDef, args: FindArgs = {}): Promise<T[]> {
  const sb = supabaseAdmin;
  const where = args.where || {};
  const { OR, ...and } = where;
  const order = normalizeOrder(args.orderBy);
  const selectArg = args.select && typeof args.select === 'object' ? args.select : null;
  const hasNestedProject = Boolean(selectArg?.project);

  /* Nested project select (task-worker) → project_id is needed for the join. */
  const fields = Object.keys(selectArg || def.cols).filter((f) => f !== 'project');
  const selectCols = fields.map((f) => def.cols[f] || f);
  if (hasNestedProject && !selectCols.includes(def.cols.projectId)) selectCols.push(def.cols.projectId);

  const buildQuery = (withOrderTake: boolean): SbQuery => {
    let q: SbQuery = sb.from(def.table).select(selectCols.join(','));
    for (const [field, cond] of Object.entries(and)) {
      if (cond === undefined) continue;
      q = applyCond(q, def.cols[field], cond as FieldCond);
    }
    const restSafe = OR && OR.length > 0 && orIsRestSafe(OR);
    if (OR && OR.length > 0 && restSafe) q = q.or(buildOrString(OR as Array<Record<string, FieldCond>>, def.cols));
    if (withOrderTake && (!OR || OR.length === 0 || restSafe)) {
      for (const [field, dir] of order) q = q.order(def.cols[field] || field, { ascending: dir === 'asc' });
      if (args.take) q = q.limit(args.take);
    }
    return q;
  };

  const needJsOr = Boolean(OR && OR.length > 0 && !orIsRestSafe(OR));
  const { data, error } = await buildQuery(!needJsOr);
  if (error) throw new Error(`ai-store ${def.table} findMany: ${error.message}`);

  let mapped = ((data || []) as Record<string, unknown>[]).map((r) => mapOut<T>(def, r) as unknown as Record<string, unknown>);

  if (needJsOr) {
    /* Unsafe OR values → wide fetch, then filter + sort + take in JS. */
    const { data: wide, error: wideErr } = await buildQuery(false).limit(JS_PATH_CAP);
    if (wideErr) throw new Error(`ai-store ${def.table} findMany(or): ${wideErr.message}`);
    mapped = jsSort(((wide || []) as Record<string, unknown>[]).map((r) => mapOut<T>(def, r) as unknown as Record<string, unknown>), order)
      .filter((r) => matchRow(r, where));
    if (args.take) mapped = mapped.slice(0, args.take);
  }

  /* Nested project attach for ai_project_tasks. */
  if (hasNestedProject) {
    const out = mapped as unknown as AiProjectTaskRow[];
    const ids = [...new Set(out.map((o) => o.projectId).filter(Boolean) as string[])];
    const names = new Map<string, string>();
    if (ids.length > 0) {
      const { data: projects, error: perr } = await sb.from(AI_PROJECTS.table).select('id,name').in('id', ids);
      if (!perr && projects) {
        for (const p of projects as Array<{ id: string; name: string }>) names.set(p.id, p.name);
      }
    }
    for (const o of out) o.project = o.projectId ? { name: names.get(o.projectId) || '' } : undefined;
  }

  return mapped as T[];
}

async function sbFindFirst<T>(def: ModelDef, args: FindArgs = {}): Promise<T | null> {
  const rows = await sbFindMany<T>(def, { ...args, take: 1 });
  return rows[0] ?? null;
}

async function sbFindUnique<T>(def: ModelDef, args: { where: { id: string }; select?: Record<string, unknown> }): Promise<T | null> {
  const rows = await sbFindMany<T>(def, { where: { id: args.where.id } as WhereClause, select: args.select });
  return rows[0] ?? null;
}

async function sbCreate<T>(def: ModelDef, data: Record<string, unknown>): Promise<T> {
  const sb = supabaseAdmin;
  const payload = mapIn(def, data);
  payload.id = typeof data.id === 'string' && data.id ? data.id : crypto.randomUUID();
  const { data: rows, error } = await sb.from(def.table).insert(payload).select();
  if (error) throw new Error(`ai-store ${def.table} create: ${error.message}`);
  const row = (rows || [])[0];
  if (!row) throw new Error(`ai-store ${def.table} create: no row returned`);
  return mapOut<T>(def, row);
}

async function sbUpdate<T>(def: ModelDef, id: string, data: Record<string, unknown>): Promise<T> {
  const sb = supabaseAdmin;
  const payload = mapIn(def, data);
  payload.updated_at = new Date().toISOString();
  const { data: rows, error } = await sb.from(def.table).update(payload).eq('id', id).select();
  if (error) throw new Error(`ai-store ${def.table} update: ${error.message}`);
  const row = (rows || [])[0];
  if (!row) throw new Error('Record not found'); // Prisma P2025-compatible
  return mapOut<T>(def, row);
}

async function sbUpdateMany(def: ModelDef, where: WhereClause, data: Record<string, unknown>): Promise<{ count: number }> {
  const sb = supabaseAdmin;
  const { OR, ...and } = where;
  const payload = mapIn(def, data);
  payload.updated_at = new Date().toISOString();

  let ids: string[] | null = null;
  if (OR && OR.length > 0 && !orIsRestSafe(OR)) {
    ids = (await sbFindMany<{ id: string }>(def, { where })).map((r) => r.id);
    if (ids.length === 0) return { count: 0 };
  }

  let q: SbQuery = sb.from(def.table).update(payload).select('id');
  if (ids) q = q.in('id', ids);
  for (const [field, cond] of Object.entries(and)) {
    if (cond === undefined) continue;
    q = applyCond(q, def.cols[field], cond as FieldCond);
  }
  const { data: rows, error } = await q;
  if (error) throw new Error(`ai-store ${def.table} updateMany: ${error.message}`);
  return { count: (rows || []).length };
}

async function sbDelete<T>(def: ModelDef, id: string): Promise<T | null> {
  const sb = supabaseAdmin;
  const { data: rows, error } = await sb.from(def.table).delete().eq('id', id).select();
  if (error) throw new Error(`ai-store ${def.table} delete: ${error.message}`);
  const row = (rows || [])[0];
  if (!row) throw new Error('Record not found'); // Prisma P2025-compatible
  return mapOut<T>(def, row);
}

/* ────────────────────────────────────────────────────────────
 * Model factory — SQLite fallback delegates to the original Prisma model
 * ──────────────────────────────────────────────────────────── */

const sqliteAi = sqlite as unknown as Record<string, any>;

function makeModel<Row extends Record<string, unknown>>(def: ModelDef) {
  const viaSqlite = <R>(op: (m: any) => R | Promise<R>): Promise<R> =>
    Promise.resolve(op(sqliteAi[def.model])) as Promise<R>;

  return {
    findMany: async (args?: FindArgs & { include?: unknown }): Promise<Row[]> => {
      if (await modeOf(def) !== 'supabase') return viaSqlite((m) => m.findMany(args)) as Promise<Row[]>;
      return sbFindMany<Row>(def, args);
    },
    findFirst: async (args?: FindArgs): Promise<Row | null> => {
      if (await modeOf(def) !== 'supabase') return viaSqlite((m) => (m.findFirst ? m.findFirst(args) : null)) as Promise<Row | null>;
      return sbFindFirst<Row>(def, args);
    },
    findUnique: async (args: { where: { id: string }; select?: Record<string, unknown> }): Promise<Row | null> => {
      if (await modeOf(def) !== 'supabase') return viaSqlite((m) => (m.findUnique ? m.findUnique(args) : null)) as Promise<Row | null>;
      return sbFindUnique<Row>(def, args);
    },
    create: async (args: { data: Record<string, unknown> }): Promise<Row> => {
      if (await modeOf(def) !== 'supabase') return viaSqlite((m) => m.create(args)) as Promise<Row>;
      return sbCreate<Row>(def, args.data);
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }): Promise<Row> => {
      if (await modeOf(def) !== 'supabase') return viaSqlite((m) => m.update(args)) as Promise<Row>;
      return sbUpdate<Row>(def, args.where.id, args.data);
    },
    updateMany: async (args: { where: WhereClause; data: Record<string, unknown> }): Promise<{ count: number }> => {
      if (await modeOf(def) !== 'supabase') {
        return viaSqlite((m) => (m.updateMany ? m.updateMany(args) : { count: 0 })) as Promise<{ count: number }>;
      }
      return sbUpdateMany(def, args.where, args.data);
    },
    delete: async (args: { where: { id: string } }): Promise<Row | null> => {
      if (await modeOf(def) !== 'supabase') return viaSqlite((m) => (m.delete ? m.delete(args) : null)) as Promise<Row | null>;
      return sbDelete<Row>(def, args.where.id);
    },
  };
}

/* groupBy (ai_project_tasks only) — Supabase path computes in JS. */
interface GroupCount { projectId: string | null; status: string; _count: { _all: number } }

async function sbGroupByProjectTask(): Promise<GroupCount[]> {
  const sb = supabaseAdmin;
  const { data, error } = await sb.from(AI_PROJECT_TASKS.table).select('project_id,status').limit(5000);
  if (error) throw new Error(`ai-store groupBy: ${error.message}`);
  const counts = new Map<string, number>();
  for (const r of (data || []) as Array<{ project_id: string | null; status: string }>) {
    const key = `${r.project_id ?? '__none__'}|${r.status}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].map(([key, n]) => {
    const [projectId, status] = key.split('|');
    return { projectId: projectId === '__none__' ? null : projectId, status, _count: { _all: n } };
  });
}

/* Automation include.runs support (GET route + executeAutomationRun). */
async function attachRuns(rows: AutomationRow[]): Promise<AutomationRowWithRuns[]> {
  const sb = supabaseAdmin;
  const ids = rows.map((r) => r.id);
  const byAutomation = new Map<string, AutomationRunRow[]>();
  if (ids.length > 0) {
    const { data, error } = await sb
      .from(AUTOMATION_RUNS.table)
      .select('*')
      .in('automation_id', ids)
      .order('started_at', { ascending: false })
      .limit(2000);
    if (!error && data) {
      for (const raw of data as Record<string, unknown>[]) {
        const run = mapOut<AutomationRunRow>(AUTOMATION_RUNS, raw);
        const list = byAutomation.get(run.automationId) || [];
        if (list.length < 5) list.push(run); // include.take = 5
        byAutomation.set(run.automationId, list);
      }
    }
  }
  return rows.map((r) => ({ ...r, runs: byAutomation.get(r.id) || [] }));
}

const aiTeamTask = makeModel<AiTeamTaskRow>(AI_TEAM_TASKS);
const agentSop = makeModel<AgentSopRow>(AGENT_SOPS);
const aiProject = makeModel<AiProjectRow>(AI_PROJECTS);
const aiProjectTaskBase = makeModel<AiProjectTaskRow>(AI_PROJECT_TASKS);
const automationRun = makeModel<AutomationRunRow>(AUTOMATION_RUNS);

const aiProjectTask = {
  ...aiProjectTaskBase,
  groupBy: async (args: { by: string[]; _count: { _all: true } }): Promise<GroupCount[]> => {
    if (await modeOf(AI_PROJECT_TASKS) !== 'supabase') {
      return viaGroupByFallback(args);
    }
    return sbGroupByProjectTask();
  },
};

async function viaGroupByFallback(args: { by: string[]; _count: { _all: true } }): Promise<GroupCount[]> {
  return (await Promise.resolve(sqliteAi.aiProjectTask.groupBy ? sqliteAi.aiProjectTask.groupBy(args) : [])) as GroupCount[];
}

const automationBase = makeModel<AutomationRow>(AUTOMATIONS);

const automation = {
  ...automationBase,
  findMany: async (args?: FindArgs & { include?: { runs?: unknown } }): Promise<AutomationRowWithRuns[]> => {
    if (await modeOf(AUTOMATIONS) !== 'supabase') {
      return (await Promise.resolve(sqliteAi.automation.findMany ? sqliteAi.automation.findMany(args) : [])) as AutomationRowWithRuns[];
    }
    return attachRuns(await sbFindMany<AutomationRow>(AUTOMATIONS, args));
  },
  findUnique: async (args: { where: { id: string }; include?: { runs?: unknown } }): Promise<AutomationRowWithRuns | null> => {
    if (await modeOf(AUTOMATIONS) !== 'supabase') {
      return ((await Promise.resolve(sqliteAi.automation.findUnique ? sqliteAi.automation.findUnique(args) : null)) ?? null) as AutomationRowWithRuns | null;
    }
    const row = await sbFindUnique<AutomationRow>(AUTOMATIONS, args);
    return row ? (await attachRuns([row]))[0] : null;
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

/** Which backend each table is currently using (diagnostics). */
export async function aiTeamStoreModes(): Promise<Record<string, Mode>> {
  const out: Record<string, Mode> = {};
  for (const def of [AI_TEAM_TASKS, AGENT_SOPS, AI_PROJECTS, AI_PROJECT_TASKS, AUTOMATIONS, AUTOMATION_RUNS]) {
    out[def.table] = await modeOf(def);
  }
  return out;
}
