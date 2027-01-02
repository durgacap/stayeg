/**
 * End-user-credential Firestore REST API v1 client (server-only).
 * Calls the provisioned named Firestore database using the caller's verified
 * Firebase ID token (`Authorization: Bearer <idToken>`), so ALL reads/writes
 * are enforced directly by `firestore.rules` with zero IAM / service account.
 */
import { FIREBASE_CONFIG, isFirebaseConfigured } from './config';
import { getFirebaseRequestContext } from './request-context';

const REST_TIMEOUT_MS = 8_000;

export function firestoreBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_CONFIG.projectId
  )}/databases/${encodeURIComponent(FIREBASE_CONFIG.firestoreDatabaseId)}/documents`;
}

export function hasActiveFirebaseSession(): boolean {
  if (!isFirebaseConfigured()) return false;
  const ctx = getFirebaseRequestContext();
  return Boolean(ctx.idToken && ctx.uid && ctx.emailVerified);
}

export function currentFirebaseUid(): string | null {
  return getFirebaseRequestContext().uid ?? null;
}

export function currentFirebaseEmail(): string | null {
  return getFirebaseRequestContext().email ?? null;
}

// ── Value codecs (JS <-> Firestore REST Value) ──────────────────────────────

export type FsValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

export function toFsValue(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { nullValue: null };
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') {
    const fields: Record<string, FsValue> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (val !== undefined) fields[k] = toFsValue(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

export function fromFsValue(v: FsValue | undefined): unknown {
  if (!v) return null;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return new Date(v.timestampValue);
  if ('stringValue' in v) return v.stringValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in v) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) {
      out[k] = fromFsValue(val);
    }
    return out;
  }
  return null;
}

export interface FsDoc<T = Record<string, unknown>> {
  id: string;
  data: T;
  createTime?: string;
  updateTime?: string;
}

function decodeDoc<T>(raw: { name?: string; fields?: Record<string, FsValue>; createTime?: string; updateTime?: string }): FsDoc<T> {
  const parts = String(raw.name || '').split('/');
  const id = parts[parts.length - 1] || '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw.fields || {})) {
    data[k] = fromFsValue(v);
  }
  return { id, data: data as T, createTime: raw.createTime, updateTime: raw.updateTime };
}

function encodeFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFsValue(v);
  }
  return fields;
}

async function fsFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const { idToken } = getFirebaseRequestContext();
  if (!idToken) {
    throw new Error('Missing verified Firebase ID token for Firestore request');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...(init.headers || {}),
      },
      signal: controller.signal,
      cache: 'no-store',
    });
  } finally {
    clearTimeout(timer);
  }
}

function docResourceName(docPath: string): string {
  return `projects/${FIREBASE_CONFIG.projectId}/databases/${FIREBASE_CONFIG.firestoreDatabaseId}/documents/${docPath}`;
}

// ── Public CRUD Helpers ─────────────────────────────────────────────────────

export async function fsGetDoc<T = Record<string, unknown>>(docPath: string): Promise<FsDoc<T> | null> {
  const res = await fsFetch(`${firestoreBaseUrl()}/${docPath}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore GET ${docPath} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  return decodeDoc<T>(await res.json());
}

export async function fsListDocs<T = Record<string, unknown>>(
  collectionPath: string,
  opts: { pageSize?: number } = {}
): Promise<FsDoc<T>[]> {
  const qs = new URLSearchParams();
  qs.set('pageSize', String(Math.min(opts.pageSize ?? 200, 500)));
  const res = await fsFetch(`${firestoreBaseUrl()}/${collectionPath}?${qs.toString()}`);
  if (res.status === 404) return [];
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore LIST ${collectionPath} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const json = (await res.json()) as { documents?: Array<{ name?: string; fields?: Record<string, FsValue>; createTime?: string; updateTime?: string }> };
  return (json.documents || []).map((d) => decodeDoc<T>(d));
}

export interface FsWhereFilter {
  field: string;
  op: 'EQUAL' | 'NOT_EQUAL' | 'LESS_THAN' | 'LESS_THAN_OR_EQUAL' | 'GREATER_THAN' | 'GREATER_THAN_OR_EQUAL' | 'IN';
  value: unknown;
}

export async function fsRunQuery<T = Record<string, unknown>>(
  collectionId: string,
  opts: {
    parentPath?: string; // relative path for subcollections (e.g., "automations/abc")
    filters?: FsWhereFilter[];
    orderBy?: Array<{ field: string; direction?: 'ASCENDING' | 'DESCENDING' }>;
    limit?: number;
  } = {}
): Promise<FsDoc<T>[]> {
  const base = opts.parentPath ? `${firestoreBaseUrl()}/${opts.parentPath}:runQuery` : `${firestoreBaseUrl()}:runQuery`;
  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId }],
    limit: Math.min(opts.limit ?? 200, 500),
  };

  if (opts.filters && opts.filters.length > 0) {
    const fieldFilters = opts.filters.map((f) => ({
      fieldFilter: {
        field: { fieldPath: f.field },
        op: f.op,
        value: toFsValue(f.value),
      },
    }));
    structuredQuery.where =
      fieldFilters.length === 1
        ? fieldFilters[0]
        : { compositeFilter: { op: 'AND', filters: fieldFilters } };
  }

  if (opts.orderBy && opts.orderBy.length > 0) {
    structuredQuery.orderBy = opts.orderBy.map((o) => ({
      field: { fieldPath: o.field },
      direction: o.direction || 'DESCENDING',
    }));
  }

  const res = await fsFetch(base, {
    method: 'POST',
    body: JSON.stringify({ structuredQuery }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore QUERY ${collectionId} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, FsValue>; createTime?: string; updateTime?: string } }>;
  return rows.filter((r) => r.document).map((r) => decodeDoc<T>(r.document!));
}

/**
 * Commit a create/upsert with server timestamps (`REQUEST_TIME`) so strict
 * temporal rules (`incoming().createdAt == request.time`) always succeed.
 */
export async function fsCreateDoc<T = Record<string, unknown>>(
  collectionPath: string,
  docId: string,
  fields: Record<string, unknown>,
  serverTimestampFields: string[] = ['createdAt', 'updatedAt']
): Promise<FsDoc<T>> {
  const docPath = `${collectionPath}/${docId}`;
  const cleanFields: Record<string, unknown> = { ...fields };
  for (const tf of serverTimestampFields) delete cleanFields[tf];

  const write: Record<string, unknown> = {
    update: {
      name: docResourceName(docPath),
      fields: encodeFields(cleanFields),
    },
    currentDocument: { exists: false },
  };
  if (serverTimestampFields.length > 0) {
    write.updateTransforms = serverTimestampFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    }));
  }

  const res = await fsFetch(`${firestoreBaseUrl()}:commit`, {
    method: 'POST',
    body: JSON.stringify({ writes: [write] }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore CREATE ${docPath} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const fetched = await fsGetDoc<T>(docPath);
  if (!fetched) {
    return { id: docId, data: fields as T };
  }
  return fetched;
}

/**
 * Commit a partial update with `updateMask` + server timestamp (`REQUEST_TIME`).
 */
export async function fsUpdateDoc<T = Record<string, unknown>>(
  docPath: string,
  patch: Record<string, unknown>,
  serverTimestampFields: string[] = ['updatedAt']
): Promise<FsDoc<T>> {
  const cleanPatch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v !== undefined && !serverTimestampFields.includes(k)) {
      cleanPatch[k] = v;
    }
  }
  const fieldPaths = Object.keys(cleanPatch);

  const write: Record<string, unknown> = {
    update: {
      name: docResourceName(docPath),
      fields: encodeFields(cleanPatch),
    },
    updateMask: { fieldPaths },
    currentDocument: { exists: true },
  };
  if (serverTimestampFields.length > 0) {
    write.updateTransforms = serverTimestampFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    }));
  }

  const res = await fsFetch(`${firestoreBaseUrl()}:commit`, {
    method: 'POST',
    body: JSON.stringify({ writes: [write] }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore UPDATE ${docPath} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  const fetched = await fsGetDoc<T>(docPath);
  if (!fetched) throw new Error('Record not found');
  return fetched;
}

export async function fsDeleteDoc(docPath: string): Promise<boolean> {
  const res = await fsFetch(`${firestoreBaseUrl()}/${docPath}`, { method: 'DELETE' });
  if (res.status === 404) return false;
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore DELETE ${docPath} failed (${res.status}): ${body.slice(0, 300)}`);
  }
  return true;
}
