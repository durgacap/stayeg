/**
 * StayEg OS — founder's standing orders (SOP library).
 *
 * GET    /api/ai-team/sops?status=ACTIVE&dept=Engineering&agentId=cto  → list
 * POST   /api/ai-team/sops        → create. JSON body OR multipart/form-data
 *                                 with a `file` field (.txt/.md/.csv/.json/.log)
 *                                 to upload instructions from a document.
 * PATCH  /api/ai-team/sops        → update { id, ...fields } (content change bumps version)
 * DELETE /api/ai-team/sops?id=... → delete
 *
 * Active SOPs addressed to an agent (by id, dept or ALL) are injected into
 * that agent's system prompt by /api/ai-team/chat — so whatever the founder
 * writes here becomes real standing behaviour for the team. Zero cost.
 *
 * Auth: ADMIN or STAFF session.
 */

import { withFirebaseRequestContext } from '@/lib/firebase/request-context';
import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/api-auth';
import { prisma as db } from '@/lib/ai-team/store';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'];
const TEXT_EXTENSIONS = ['.txt', '.md', '.markdown', '.csv', '.json', '.log', '.yaml', '.yml', '.sop'];
const MAX_CONTENT = 20000;

function forbidden() {
  return NextResponse.json({ error: 'Forbidden: SOP library requires ADMIN or STAFF role' }, { status: 403 });
}

async function authorize(request: NextRequest): Promise<boolean> {
  const auth = await requireSession(request);
  if ('error' in auth) return false;
  return ['ADMIN', 'STAFF'].includes(auth.user.role);
}

async function _GETHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get('status');
  const dept = searchParams.get('dept');
  const agentId = searchParams.get('agentId');

  const where: Record<string, unknown> = {};
  if (status && ['DRAFT', 'ACTIVE', 'ARCHIVED'].includes(status)) where.status = status;
  if (dept && dept !== 'ALL') where.OR = [{ dept }, { dept: 'ALL' }];
  if (agentId) where.OR = [{ agentId }, { dept: 'ALL' }];

  const sops = await db.agentSop.findMany({
    where,
    orderBy: [{ updatedAt: 'desc' }],
    take: 200,
  });

  return NextResponse.json({ success: true, sops });
}

async function _POSTHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const contentType = request.headers.get('content-type') || '';
  let title = '';
  let content = '';
  let dept = 'ALL';
  let agentId: string | null = null;
  let priority = 'MEDIUM';
  let status = 'ACTIVE';
  let tags = '';
  let sourceType = 'TEXT';
  let fileName: string | null = null;

  if (contentType.includes('multipart/form-data')) {
    // File upload flow — extract plain text from supported documents.
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: 'invalid form data' }, { status: 400 });
    title = String(form.get('title') || '').trim();
    dept = String(form.get('dept') || 'ALL');
    agentId = String(form.get('agentId') || '').trim() || null;
    priority = String(form.get('priority') || 'MEDIUM');
    status = String(form.get('status') || 'ACTIVE');
    tags = String(form.get('tags') || '');
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'file field is required for upload' }, { status: 400 });
    }
    const lower = file.name.toLowerCase();
    if (!TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      return NextResponse.json(
        { error: `Unsupported file type "${file.name}". Upload .txt, .md, .csv, .json, .log or .yml — or paste the text directly.` },
        { status: 400 }
      );
    }
    if (file.size > 2 * 1024 * 1024) {
      return NextResponse.json({ error: 'File too large (max 2 MB). Split it or paste the key part.' }, { status: 400 });
    }
    content = await file.text();
    fileName = file.name.slice(0, 120);
    sourceType = 'FILE';
    if (!title) title = fileName.replace(/\.[^.]+$/, '');
  } else {
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
    title = String(body.title || '').trim();
    content = String(body.content || '').trim();
    dept = String(body.dept || 'ALL');
    agentId = body.agentId ? String(body.agentId) : null;
    priority = String(body.priority || 'MEDIUM');
    status = String(body.status || 'ACTIVE');
    tags = String(body.tags || '');
    sourceType = String(body.sourceType || 'TEXT');
  }

  if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });
  if (!content.trim()) return NextResponse.json({ error: 'content is required (empty file or text)' }, { status: 400 });
  if (!PRIORITIES.includes(priority)) priority = 'MEDIUM';
  if (!STATUSES.includes(status)) status = 'ACTIVE';

  const sop = await db.agentSop.create({
    data: {
      title: title.slice(0, 200),
      content: content.slice(0, MAX_CONTENT),
      dept: dept.slice(0, 40) || 'ALL',
      agentId: agentId ? agentId.slice(0, 40) : null,
      priority,
      status,
      tags: tags.slice(0, 200),
      sourceType,
      fileName,
      createdBy: 'founder',
      version: 1,
    },
  });

  return NextResponse.json({ success: true, sop });
}

async function _PATCHHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const body = await request.json().catch(() => null);
  const id = String(body?.id || '');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const existing = await db.agentSop.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: 'SOP not found' }, { status: 404 });

  const data: Record<string, string | number | null> = {};
  if (body?.title !== undefined) data.title = String(body.title).trim().slice(0, 200) || existing.title;
  if (body?.content !== undefined) {
    const nextContent = String(body.content).slice(0, MAX_CONTENT);
    if (nextContent.trim() && nextContent !== existing.content) data.version = existing.version + 1;
    data.content = nextContent;
  }
  if (body?.dept !== undefined) data.dept = String(body.dept).slice(0, 40) || 'ALL';
  if (body?.agentId !== undefined) data.agentId = body.agentId ? String(body.agentId).slice(0, 40) : null;
  if (body?.priority !== undefined && PRIORITIES.includes(String(body.priority))) data.priority = String(body.priority);
  if (body?.status !== undefined && STATUSES.includes(String(body.status))) data.status = String(body.status);
  if (body?.tags !== undefined) data.tags = String(body.tags).slice(0, 200);

  const sop = await db.agentSop.update({ where: { id }, data });
  return NextResponse.json({ success: true, sop });
}

async function _DELETEHandler(request: NextRequest) {
  if (!(await authorize(request))) return forbidden();

  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  try {
    await db.agentSop.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'SOP not found' }, { status: 404 });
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
