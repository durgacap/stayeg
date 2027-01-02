/**
 * AI Agent Team — shared task board (Prisma / local SQLite).
 *
 * GET    /api/ai-team/tasks           → list tasks (newest first, open first)
 * POST   /api/ai-team/tasks           → create { title, details?, assignee?, priority?, dueDate? }
 * PATCH  /api/ai-team/tasks           → update { id, status?, priority?, assignee?, dueDate?, title?, details? }
 * DELETE /api/ai-team/tasks?id=...    → delete
 *
 * Auth: ADMIN or STAFF session (this is the founder's internal ops board).
 * The same helpers are exposed to agents as tasks_read / tasks_create /
 * tasks_update tools inside /api/ai-team/chat.
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { prisma as db } from '@/lib/ai-team/store';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'];

const PRIORITY_ORDER: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const STATUS_ORDER: Record<string, number> = { TODO: 0, IN_PROGRESS: 1, BLOCKED: 2, DONE: 3 };

function forbidden() {
  return NextResponse.json({ error: 'Forbidden: AI team tools require ADMIN or STAFF role' }, { status: 403 });
}

/** Session (ADMIN/STAFF) OR internal secret (Telegram bridge on this machine). */
async function authorize(request: NextRequest): Promise<boolean> {
  const internalSecret = request.headers.get('x-internal-secret');
  if (internalSecret && process.env.ADMIN_SECRET && internalSecret === process.env.ADMIN_SECRET) return true;
  const auth = await requireSession(request);
  if ('error' in auth) return false;
  return ['ADMIN', 'STAFF'].includes(auth.user.role);
}

async function _GETHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const tasks = await db.aiTeamTask.findMany({ orderBy: [{ createdAt: 'desc' }], take: 200 });
  tasks.sort((a, b) => {
    const s = (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9);
    if (s !== 0) return s;
    const p = (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9);
    if (p !== 0) return p;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  return NextResponse.json({ success: true, tasks });
}

async function _POSTHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const body = await request.json().catch(() => null);
  const title = String(body?.title || '').trim();
  if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });

  const task = await db.aiTeamTask.create({
    data: {
      title: title.slice(0, 300),
      details: String(body?.details || '').slice(0, 4000),
      assignee: String(body?.assignee || 'captain').slice(0, 60),
      priority: PRIORITIES.includes(String(body?.priority)) ? String(body.priority) : 'MEDIUM',
      status: STATUSES.includes(String(body?.status)) ? String(body.status) : 'TODO',
      dueDate: body?.dueDate ? String(body.dueDate).slice(0, 40) : null,
      createdBy: body?.createdBy ? String(body.createdBy).slice(0, 60) : 'founder',
    },
  });
  return NextResponse.json({ success: true, task });
}

async function _PATCHHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const body = await request.json().catch(() => null);
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const data: Record<string, string | null> = {};
  if (body?.status !== undefined) {
    if (!STATUSES.includes(String(body.status))) return NextResponse.json({ error: `status must be one of ${STATUSES.join(', ')}` }, { status: 400 });
    data.status = String(body.status);
  }
  if (body?.priority !== undefined) {
    if (!PRIORITIES.includes(String(body.priority))) return NextResponse.json({ error: `priority must be one of ${PRIORITIES.join(', ')}` }, { status: 400 });
    data.priority = String(body.priority);
  }
  if (body?.assignee !== undefined) data.assignee = String(body.assignee).slice(0, 60);
  if (body?.title !== undefined) data.title = String(body.title).slice(0, 300);
  if (body?.details !== undefined) data.details = String(body.details).slice(0, 4000);
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? String(body.dueDate).slice(0, 40) : null;

  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'nothing to update' }, { status: 400 });

  const task = await db.aiTeamTask.update({ where: { id }, data }).catch(() => null);
  if (!task) return NextResponse.json({ error: 'task not found' }, { status: 404 });
  return NextResponse.json({ success: true, task });
}

async function _DELETEHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const id = new URL(request.url).searchParams.get('id') || '';
  if (!id) return NextResponse.json({ error: 'id query param is required' }, { status: 400 });
  await db.aiTeamTask.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ success: true });
}


export async function GET(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _GETHandler(request));
}

export async function POST(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _POSTHandler(request));
}

export async function PATCH(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _PATCHHandler(request));
}

export async function DELETE(request: NextRequest) {
  return withFirebaseRequestContext(request, () => _DELETEHandler(request));
}
