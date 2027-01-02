import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSessionWithRole } from '@/lib/api-auth';
import { hqInsert, hqList, hqUpdate, hqDelete, type HqEntityType } from '@/lib/hq-ledger';

/**
 * /api/hq/records — generic CRUD for the BizMeals Company OS modules.
 *
 * GET    ?module=leads            → list records (shared company workspace)
 * POST   { module, fields }       → create (actor recorded for audit)
 * PUT    { rowId, patch }         → merge-patch one record
 * DELETE ?rowId=...               → remove one record
 *
 * Access: ADMIN + STAFF. Modules map to HQ_* ledger entity types — see
 * src/lib/hq-ledger.ts for the storage design.
 */

const MODULE_TO_TYPE: Record<string, HqEntityType> = {
  employees: 'HQ_EMPLOYEE',
  leads: 'HQ_LEAD',
  clients: 'HQ_CLIENT',
  projects: 'HQ_PROJECT',
  tasks: 'HQ_TASK',
  onboarding: 'HQ_ONBOARDING',
  campaigns: 'HQ_CAMPAIGN',
  payroll: 'HQ_PAYROLL',
  vendors: 'HQ_VENDOR',
};

function resolveType(module: unknown): HqEntityType | null {
  const key = String(module || '').trim().toLowerCase();
  return MODULE_TO_TYPE[key] || null;
}

/** Only primitive values land in the ledger — strip nested objects. */
function sanitizeFields(fields: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (fields && typeof fields === 'object') {
    for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
      if (v === undefined) continue;
      if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        out[k] = v;
      }
    }
  }
  return out;
}

async function _GETHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN', 'STAFF']);
    if ('error' in auth) return auth.error;

    const type = resolveType(new URL(request.url).searchParams.get('module'));
    if (!type) {
      return NextResponse.json({ success: false, error: 'Unknown module' }, { status: 400 });
    }

    const rows = await hqList(type, { limit: 500 });
    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error('GET /api/hq/records error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load records' }, { status: 500 });
  }
}

async function _POSTHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN', 'STAFF']);
    if ('error' in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const type = resolveType((body as { module?: string } | null)?.module);
    if (!type) {
      return NextResponse.json({ success: false, error: 'Unknown module' }, { status: 400 });
    }

    const fields = sanitizeFields((body as { fields?: unknown } | null)?.fields);
    const rowId = await hqInsert(type, crypto.randomUUID(), { id: auth.user.id, name: auth.user.name }, fields);
    if (!rowId) {
      return NextResponse.json({ success: false, error: 'Could not save the record' }, { status: 500 });
    }
    return NextResponse.json({ success: true, data: { rowId } }, { status: 201 });
  } catch (error) {
    console.error('POST /api/hq/records error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create record' }, { status: 500 });
  }
}

async function _PUTHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN', 'STAFF']);
    if ('error' in auth) return auth.error;

    const body = await request.json().catch(() => null);
    const rowId = String((body as { rowId?: string } | null)?.rowId || '');
    if (!rowId) {
      return NextResponse.json({ success: false, error: 'rowId is required' }, { status: 400 });
    }

    const patch = sanitizeFields((body as { patch?: unknown } | null)?.patch);
    const ok = await hqUpdate(rowId, patch);
    if (!ok) {
      return NextResponse.json({ success: false, error: 'Could not update the record' }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('PUT /api/hq/records error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update record' }, { status: 500 });
  }
}

async function _DELETEHandler(request: NextRequest) {
  try {
    const auth = await requireSessionWithRole(request, ['ADMIN', 'STAFF']);
    if ('error' in auth) return auth.error;

    const rowId = new URL(request.url).searchParams.get('rowId') || '';
    if (!rowId) {
      return NextResponse.json({ success: false, error: 'rowId is required' }, { status: 400 });
    }

    const ok = await hqDelete(rowId);
    if (!ok) {
      return NextResponse.json({ success: false, error: 'Could not delete the record' }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/hq/records error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete record' }, { status: 500 });
  }
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}

export async function POST(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _POSTHandler(request));
}

export async function PUT(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _PUTHandler(request));
}

export async function DELETE(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _DELETEHandler(request));
}
