/**
 * StayEg OS — tasks inside projects (assigned to AI agents).
 *
 * GET    /api/ai-team/project-tasks?projectId=...&assignee=...  → list
 * POST   /api/ai-team/project-tasks        → create { projectId?, title, details?, assignee?, priority?, dueDate? }
 * PATCH  /api/ai-team/project-tasks        → update { id, title?, details?, status?, priority?, assignee?, workLog?, dueDate? }
 * DELETE /api/ai-team/project-tasks?id=... → delete
 *
 * Agents (Nitya, Captain, department chiefs) manage the same tasks through
 * the project_task_create / project_task_update tools in /api/ai-team/chat.
 *
 * Auth: ADMIN or STAFF session.
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { prisma as db } from '@/lib/ai-team/store';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'BLOCKED'];

function forbidden() {
  return NextResponse.json({ error: 'Forbidden: project tasks require ADMIN or STAFF role' }, { status: 403 });
}

async function authorize(request: NextRequest): Promise<boolean> {
  const auth = await requireSession(request);
  if ('error' in auth) return false;
  return ['ADMIN', 'STAFF'].includes(auth.user.role);
}

async function _GETHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');
  const assignee = searchParams.get('assignee');
  const status = searchParams.get('status');

  const where: Record<string, unknown> = {};
  if (projectId) where.projectId = projectId;
  if (assignee) where.assignee = assignee;
  if (status && STATUSES.includes(status)) where.status = status;

  const tasks = await db.aiProjectTask.findMany({
    where,
    orderBy: [{ updatedAt: 'desc' }],
    take: 300,
  });

  return NextResponse.json({ success: true, tasks });
}

async function _POSTHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const body = await request.json().catch(() => null);
  const title = String(body?.title || '').trim();
  if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });

  const projectId = body?.projectId ? String(body.projectId) : null;
  if (projectId) {
    const project = await db.aiProject.findUnique({ where: { id: projectId } });
    if (!project) return NextResponse.json({ error: 'project not found' }, { status: 400 });
  }

  const task = await db.aiProjectTask.create({
    data: {
      title: title.slice(0, 300),
      details: String(body?.details || '').slice(0, 4000),
      projectId,
      assignee: body?.assignee ? String(body.assignee).toLowerCase().slice(0, 40) : null,
      status: STATUSES.includes(String(body?.status)) ? String(body.status) : 'TODO',
      priority: PRIORITIES.includes(String(body?.priority)) ? String(body.priority) : 'MEDIUM',
      dueDate: body?.dueDate ? String(body.dueDate).slice(0, 40) : null,
      createdBy: 'founder',
    },
  });

  return NextResponse.json({ success: true, task });
}

async function _PATCHHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const body = await request.json().catch(() => null);
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const existing = await db.aiProjectTask.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'task not found' }, { status: 404 });

  const data: Record<string, string | null> = {};
  if (body?.title !== undefined) data.title = String(body.title).trim().slice(0, 300) || existing.title;
  if (body?.details !== undefined) data.details = String(body.details).slice(0, 4000);
  if (body?.status !== undefined && STATUSES.includes(String(body.status))) data.status = String(body.status);
  if (body?.priority !== undefined && PRIORITIES.includes(String(body.priority))) data.priority = String(body.priority);
  if (body?.assignee !== undefined) data.assignee = body.assignee ? String(body.assignee).toLowerCase().slice(0, 40) : null;
  if (body?.workLog !== undefined) data.workLog = String(body.workLog).slice(0, 2000);
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? String(body.dueDate).slice(0, 40) : null;

  const task = await db.aiProjectTask.update({ where: { id }, data });
  return NextResponse.json({ success: true, task });
}

async function _DELETEHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  try {
    await db.aiProjectTask.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'task not found' }, { status: 404 });
  }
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
