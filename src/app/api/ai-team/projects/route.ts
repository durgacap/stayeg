/**
 * StayEg OS — startup project tree (programs -> sub-projects -> tasks).
 *
 * GET    /api/ai-team/projects              → full project list with task counts
 * POST   /api/ai-team/projects              → create { name, description?, parentId?, leadAgent?, priority?, status?, dueDate? }
 * PATCH  /api/ai-team/projects              → update { id, name?, description?, status?, priority?, progress?, leadAgent?, dueDate? }
 * DELETE /api/ai-team/projects?id=...       → delete (cascades to sub-projects and tasks)
 *
 * The same operations are exposed to Nitya / Captain / department chiefs as
 * tools (projects_read, project_create, project_update) in /api/ai-team/chat.
 *
 * Auth: ADMIN or STAFF session.
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { prisma as db } from '@/lib/ai-team/store';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];

function forbidden() {
  return NextResponse.json({ error: 'Forbidden: projects require ADMIN or STAFF role' }, { status: 403 });
}

async function authorize(request: NextRequest): Promise<boolean> {
  const auth = await requireSession(request);
  if ('error' in auth) return false;
  return ['ADMIN', 'STAFF'].includes(auth.user.role);
}

async function _GETHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const projects = await db.aiProject.findMany({ orderBy: [{ createdAt: 'desc' }], take: 200 });
  const tasks = await db.aiProjectTask.findMany({ orderBy: [{ updatedAt: 'desc' }], take: 500 });

  const tasksByProject = new Map<string, typeof tasks>();
  for (const t of tasks) {
    const key = t.projectId || '_none';
    if (!tasksByProject.has(key)) tasksByProject.set(key, []);
    tasksByProject.get(key)!.push(t);
  }

  const withMeta = projects.map((p) => {
    const pt = tasksByProject.get(p.id) || [];
    return {
      ...p,
      openTasks: pt.filter((t) => ['TODO', 'IN_PROGRESS', 'BLOCKED'].includes(t.status)).length,
      doneTasks: pt.filter((t) => t.status === 'DONE').length,
      totalTasks: pt.length,
      tasks: pt,
    };
  });

  return NextResponse.json({ success: true, projects: withMeta });
}

async function _POSTHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const body = await request.json().catch(() => null);
  const name = String(body?.name || '').trim();
  if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 });

  const parentId = body?.parentId ? String(body.parentId) : null;
  if (parentId) {
    const parent = await db.aiProject.findUnique({ where: { id: parentId } });
    if (!parent) return NextResponse.json({ error: 'parent project not found' }, { status: 400 });
  }

  const leadAgent = body?.leadAgent ? String(body.leadAgent).toLowerCase().slice(0, 40) : null;

  const project = await db.aiProject.create({
    data: {
      name: name.slice(0, 200),
      description: String(body?.description || '').slice(0, 3000),
      parentId,
      leadAgent,
      status: STATUSES.includes(String(body?.status)) ? String(body.status) : 'PLANNING',
      priority: PRIORITIES.includes(String(body?.priority)) ? String(body.priority) : 'MEDIUM',
      dueDate: body?.dueDate ? String(body.dueDate).slice(0, 40) : null,
      createdBy: 'founder',
    },
  });

  return NextResponse.json({ success: true, project });
}

async function _PATCHHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const body = await request.json().catch(() => null);
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const existing = await db.aiProject.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'project not found' }, { status: 404 });

  const data: Record<string, string | number | null> = {};
  if (body?.name !== undefined) data.name = String(body.name).trim().slice(0, 200) || existing.name;
  if (body?.description !== undefined) data.description = String(body.description).slice(0, 3000);
  if (body?.status !== undefined && STATUSES.includes(String(body.status))) data.status = String(body.status);
  if (body?.priority !== undefined && PRIORITIES.includes(String(body.priority))) data.priority = String(body.priority);
  if (body?.progress !== undefined) data.progress = Math.max(0, Math.min(100, Math.round(Number(body.progress) || 0)));
  if (body?.leadAgent !== undefined) data.leadAgent = body.leadAgent ? String(body.leadAgent).toLowerCase().slice(0, 40) : null;
  if (body?.dueDate !== undefined) data.dueDate = body.dueDate ? String(body.dueDate).slice(0, 40) : null;

  const project = await db.aiProject.update({ where: { id }, data });
  return NextResponse.json({ success: true, project });
}

async function _DELETEHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  try {
    // Prisma onDelete: Cascade removes sub-projects and their tasks.
    await db.aiProject.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'project not found' }, { status: 404 });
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
