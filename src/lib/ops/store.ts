/**
 * Company Operational System store — Firebase Firestore FIRST.
 * Stores `ops_system_issues` and `ops_health_runs` in Firestore using the
 * caller's verified Firebase ID token (enforced by `firestore.rules`).
 * Falls back safely to local Prisma/SQLite when no Firebase token is attached.
 */
import { prisma as sqlite } from '@/lib/prisma';
import {
  hasActiveFirebaseSession,
  currentFirebaseUid,
  fsListDocs,
  fsGetDoc,
  fsCreateDoc,
  fsUpdateDoc,
  fsDeleteDoc,
} from '@/lib/firebase/firestore-rest';

const ISSUES_COL = 'ops_system_issues';
const RUNS_COL = 'ops_health_runs';

export interface SystemIssueRow {
  id: string;
  checkId: string;
  title: string;
  severity: string;
  status: string;
  detail: string;
  diagnosis: string;
  fixPlan: string;
  assignedAgent: string;
  attempts: number;
  patchApplied: string;
  workLog: string;
  fixActions: string;
  resolvedAt: Date | null;
  resolvedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface HealthCheckRunRow {
  id: string;
  status: string;
  results: string;
  issuesFound: number;
  issuesFixed: number;
  durationMs: number;
  trigger: string;
  createdAt: Date;
}

const str = (v: unknown, max: number, fb = ''): string =>
  (typeof v === 'string' ? v : v == null ? fb : String(v)).slice(0, max);

function matchStatus(val: string, cond: unknown): boolean {
  if (cond === undefined) return true;
  if (typeof cond === 'string') return val === cond;
  if (cond && typeof cond === 'object' && 'in' in cond) {
    const list = (cond as { in?: unknown[] }).in;
    return Array.isArray(list) && list.includes(val);
  }
  return true;
}

function toDate(v: unknown): Date {
  if (v instanceof Date) return v;
  const d = new Date(String(v || Date.now()));
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function mapIssue(id: string, data: Record<string, unknown>): SystemIssueRow {
  return {
    id,
    checkId: String(data.checkId || ''),
    title: String(data.title || ''),
    severity: String(data.severity || 'LOW'),
    status: String(data.status || 'OPEN'),
    detail: String(data.detail || ''),
    diagnosis: String(data.diagnosis || ''),
    fixPlan: String(data.fixPlan || ''),
    assignedAgent: String(data.assignedAgent || ''),
    attempts: typeof data.attempts === 'number' ? data.attempts : 0,
    patchApplied: String(data.patchApplied || ''),
    workLog: String(data.workLog || '[]'),
    fixActions: String(data.fixActions || '[]'),
    resolvedAt: data.resolvedAt ? toDate(data.resolvedAt) : null,
    resolvedBy: String(data.resolvedBy || ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapRun(id: string, data: Record<string, unknown>): HealthCheckRunRow {
  return {
    id,
    status: String(data.status || 'HEALTHY'),
    results: String(data.results || '[]'),
    issuesFound: typeof data.issuesFound === 'number' ? data.issuesFound : 0,
    issuesFixed: typeof data.issuesFixed === 'number' ? data.issuesFixed : 0,
    durationMs: typeof data.durationMs === 'number' ? data.durationMs : 0,
    trigger: String(data.trigger || 'manual'),
    createdAt: toDate(data.createdAt),
  };
}

const MUTABLE_ISSUE_KEYS = [
  'title', 'severity', 'status', 'detail', 'diagnosis', 'fixPlan',
  'assignedAgent', 'attempts', 'patchApplied', 'workLog', 'fixActions',
  'resolvedAt', 'resolvedBy',
];

export const opsDb = {
  systemIssue: {
    findUnique: async (args: { where: { id?: string; checkId?: string } }): Promise<SystemIssueRow | null> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.systemIssue.findUnique(args as never).catch(() => null)) as unknown as SystemIssueRow | null;
      }
      if (args.where.id) {
        const d = await fsGetDoc<Record<string, unknown>>(`${ISSUES_COL}/${args.where.id}`);
        return d ? mapIssue(d.id, d.data) : null;
      }
      if (args.where.checkId) {
        const docs = await fsListDocs<Record<string, unknown>>(ISSUES_COL, { pageSize: 200 });
        const found = docs.find((d) => String(d.data.checkId || '') === args.where.checkId);
        return found ? mapIssue(found.id, found.data) : null;
      }
      return null;
    },
    findMany: async (args: { where?: { status?: unknown }; orderBy?: { updatedAt?: 'asc' | 'desc' }; take?: number } = {}): Promise<SystemIssueRow[]> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.systemIssue.findMany(args as never).catch(() => [])) as unknown as SystemIssueRow[];
      }
      const docs = await fsListDocs<Record<string, unknown>>(ISSUES_COL, { pageSize: 200 });
      let rows = docs.map((d) => mapIssue(d.id, d.data));
      if (args.where?.status !== undefined) {
        rows = rows.filter((r) => matchStatus(r.status, args.where!.status));
      }
      const mul = args.orderBy?.updatedAt === 'asc' ? 1 : -1;
      rows.sort((a, b) => (a.updatedAt.getTime() - b.updatedAt.getTime()) * mul);
      if (args.take) rows = rows.slice(0, args.take);
      return rows;
    },
    create: async (args: { data: Record<string, unknown> }): Promise<SystemIssueRow> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.systemIssue.create(args as never)) as unknown as SystemIssueRow;
      }
      const ownerId = currentFirebaseUid();
      if (!ownerId) throw new Error('Missing Firebase UID');
      const d = args.data;
      const checkId = str(d.checkId, 128).replace(/[^a-zA-Z0-9_\-]/g, '-');
      const id = `issue-${checkId}`.slice(0, 128);
      const created = await fsCreateDoc<Record<string, unknown>>(
        ISSUES_COL,
        id,
        {
          checkId,
          title: str(d.title, 300, 'System Issue'),
          severity: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(String(d.severity)) ? String(d.severity) : 'MEDIUM',
          status: ['OPEN', 'DIAGNOSING', 'FIXING', 'RESOLVED', 'FAILED'].includes(String(d.status)) ? String(d.status) : 'OPEN',
          detail: str(d.detail, 4000, ''),
          diagnosis: str(d.diagnosis, 4000, ''),
          fixPlan: str(d.fixPlan, 4000, ''),
          assignedAgent: str(d.assignedAgent, 80, ''),
          attempts: typeof d.attempts === 'number' ? d.attempts : 0,
          patchApplied: str(d.patchApplied, 300, ''),
          workLog: str(d.workLog, 20000, '[]'),
          fixActions: str(d.fixActions, 10000, '[]'),
          resolvedAt: d.resolvedAt instanceof Date ? d.resolvedAt : null,
          resolvedBy: str(d.resolvedBy, 80, ''),
          ownerId,
        },
        ['createdAt', 'updatedAt']
      );
      return mapIssue(created.id, created.data);
    },
    update: async (args: { where: { id: string }; data: Record<string, unknown> }): Promise<SystemIssueRow> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.systemIssue.update(args as never)) as unknown as SystemIssueRow;
      }
      const patch: Record<string, unknown> = {};
      for (const k of MUTABLE_ISSUE_KEYS) {
        if (args.data[k] !== undefined) patch[k] = args.data[k];
      }
      const updated = await fsUpdateDoc<Record<string, unknown>>(`${ISSUES_COL}/${args.where.id}`, patch, ['updatedAt']);
      return mapIssue(updated.id, updated.data);
    },
    count: async (args: { where?: { status?: unknown } } = {}): Promise<number> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.systemIssue.count(args as never).catch(() => 0)) as number;
      }
      const rows = await opsDb.systemIssue.findMany({ where: args.where });
      return rows.length;
    },
  },
  healthCheckRun: {
    findFirst: async (args: { orderBy?: { createdAt?: 'asc' | 'desc' } } = {}): Promise<HealthCheckRunRow | null> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.healthCheckRun.findFirst(args as never).catch(() => null)) as unknown as HealthCheckRunRow | null;
      }
      const rows = await opsDb.healthCheckRun.findMany({ orderBy: args.orderBy, take: 1 });
      return rows[0] ?? null;
    },
    findMany: async (args: { orderBy?: { createdAt?: 'asc' | 'desc' }; skip?: number; take?: number; select?: Record<string, boolean> } = {}): Promise<HealthCheckRunRow[]> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.healthCheckRun.findMany(args as never).catch(() => [])) as unknown as HealthCheckRunRow[];
      }
      const docs = await fsListDocs<Record<string, unknown>>(RUNS_COL, { pageSize: 200 });
      let rows = docs.map((d) => mapRun(d.id, d.data));
      const mul = args.orderBy?.createdAt === 'asc' ? 1 : -1;
      rows.sort((a, b) => (a.createdAt.getTime() - b.createdAt.getTime()) * mul);
      if (args.skip) rows = rows.slice(args.skip);
      if (args.take) rows = rows.slice(0, args.take);
      return rows;
    },
    create: async (args: { data: Record<string, unknown> }): Promise<HealthCheckRunRow> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.healthCheckRun.create(args as never)) as unknown as HealthCheckRunRow;
      }
      const ownerId = currentFirebaseUid();
      if (!ownerId) throw new Error('Missing Firebase UID');
      const d = args.data;
      const created = await fsCreateDoc<Record<string, unknown>>(
        RUNS_COL,
        crypto.randomUUID(),
        {
          status: ['HEALTHY', 'DEGRADED', 'CRITICAL'].includes(String(d.status)) ? String(d.status) : 'HEALTHY',
          results: str(d.results, 20000, '[]'),
          issuesFound: typeof d.issuesFound === 'number' ? d.issuesFound : 0,
          issuesFixed: typeof d.issuesFixed === 'number' ? d.issuesFixed : 0,
          durationMs: typeof d.durationMs === 'number' ? Math.max(0, Math.min(600000, d.durationMs)) : 0,
          trigger: str(d.trigger, 40, 'manual'),
          ownerId,
        },
        ['createdAt']
      );
      return mapRun(created.id, created.data);
    },
    deleteMany: async (args: { where: { id: { in: string[] } } }): Promise<{ count: number }> => {
      if (!hasActiveFirebaseSession()) {
        return (await sqlite.healthCheckRun.deleteMany(args as never).catch(() => ({ count: 0 }))) as { count: number };
      }
      let count = 0;
      for (const id of args.where.id.in) {
        if (await fsDeleteDoc(`${RUNS_COL}/${id}`).catch(() => false)) count++;
      }
      return { count };
    },
  },
};
