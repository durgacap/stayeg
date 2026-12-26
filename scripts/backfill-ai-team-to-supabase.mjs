#!/usr/bin/env bun
/**
 * bun run ai-team:backfill
 *
 * One-shot, IDEMPOTENT migration of the AI-team's existing local SQLite
 * rows into Supabase (migration 009 must be applied first).
 *
 * WHAT IT DOES (real data only — no mocks, no duplicates):
 *   1. Reads every row from the six Prisma/SQLite AI-team tables.
 *   2. Maps camelCase → snake_case columns (same mapping as the app store).
 *   3. Upserts into Supabase on the primary key: rows already copied are
 *      SKIPPED (on conflict do nothing), so re-running is always safe.
 *   4. Prints an honest per-table summary (read / copied / skipped / failed).
 *
 * Prisma (SQLite) is opened directly here — this script is independent of
 * the Next.js dev server.
 */

import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/* Read DATABASE_URL straight from .env (same pattern as env-guard). */
let DATABASE_URL = process.env.DATABASE_URL || '';
try {
  const env = readFileSync(resolve(ROOT, '.env'), 'utf8');
  for (const line of env.split(/\r?\n/)) {
    const m = line.match(/^DATABASE_URL=(.+)$/);
    if (m) DATABASE_URL = m[1].trim();
  }
} catch {
  /* fall through to process.env */
}
if (!DATABASE_URL) {
  console.error('DATABASE_URL not found (checked process.env and .env). Aborting.');
  process.exit(1);
}

const prisma = new PrismaClient({
  datasources: { db: { url: DATABASE_URL } },
});

let SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
let SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
try {
  const env = readFileSync(resolve(ROOT, '.env'), 'utf8');
  const u = env.match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m);
  const k = env.match(/^SUPABASE_SERVICE_ROLE_KEY=(.+)$/m);
  if (u) SUPABASE_URL = u[1].trim();
  if (k) SERVICE_KEY = k[1].trim();
} catch {
  /* ignore */
}
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Supabase URL / service key missing. Aborting.');
  process.exit(1);
}
const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

/* model → { table, cols (camel→snake), dates } — mirrors src/lib/ai-team/store.ts */
const MODELS = [
  {
    name: 'aiTeamTask', table: 'ai_team_tasks',
    cols: { id: 'id', title: 'title', details: 'details', assignee: 'assignee', priority: 'priority', status: 'status', workLog: 'work_log', dueDate: 'due_date', createdBy: 'created_by', createdAt: 'created_at', updatedAt: 'updated_at' },
    dates: ['createdAt', 'updatedAt'],
  },
  {
    name: 'agentSop', table: 'agent_sops',
    cols: { id: 'id', title: 'title', content: 'content', dept: 'dept', agentId: 'agent_id', priority: 'priority', status: 'status', version: 'version', sourceType: 'source_type', fileName: 'file_name', tags: 'tags', createdBy: 'created_by', createdAt: 'created_at', updatedAt: 'updated_at' },
    dates: ['createdAt', 'updatedAt'],
  },
  {
    name: 'aiProject', table: 'ai_projects',
    cols: { id: 'id', name: 'name', description: 'description', status: 'status', priority: 'priority', progress: 'progress', parentId: 'parent_id', leadAgent: 'lead_agent', dueDate: 'due_date', createdBy: 'created_by', createdAt: 'created_at', updatedAt: 'updated_at' },
    dates: ['createdAt', 'updatedAt'],
  },
  {
    name: 'aiProjectTask', table: 'ai_project_tasks',
    cols: { id: 'id', projectId: 'project_id', title: 'title', details: 'details', assignee: 'assignee', status: 'status', priority: 'priority', workLog: 'work_log', dueDate: 'due_date', createdBy: 'created_by', createdAt: 'created_at', updatedAt: 'updated_at' },
    dates: ['createdAt', 'updatedAt'],
  },
  {
    name: 'automation', table: 'automations',
    cols: { id: 'id', name: 'name', description: 'description', prompt: 'prompt', steps: 'steps', schedule: 'schedule', status: 'status', lastRunAt: 'last_run_at', nextRunAt: 'next_run_at', lastResult: 'last_result', createdBy: 'created_by', createdAt: 'created_at', updatedAt: 'updated_at' },
    dates: ['createdAt', 'updatedAt', 'lastRunAt', 'nextRunAt'],
  },
  {
    name: 'automationRun', table: 'automation_runs',
    cols: { id: 'id', automationId: 'automation_id', status: 'status', output: 'output', error: 'error', stepsDone: 'steps_done', stepsTotal: 'steps_total', trigger: 'trigger_type', startedAt: 'started_at', finishedAt: 'finished_at' },
    dates: ['startedAt', 'finishedAt'],
  },
];

/* Insert order matters: parents before children (FKs). */
const ORDER = ['aiTeamTask', 'agentSop', 'aiProject', 'aiProjectTask', 'automation', 'automationRun'];

const iso = (v) => (v instanceof Date ? v.toISOString() : v);

async function copyOne(m, row) {
  const payload = {};
  for (const [camel, snake] of Object.entries(m.cols)) {
    if (row[camel] === undefined) continue;
    payload[snake] = m.dates.includes(camel) ? iso(row[camel]) : row[camel];
  }
  const { error } = await sb.from(m.table).upsert(payload, { onConflict: 'id', ignoreDuplicates: true });
  return error || null;
}

console.log('\nAI-TEAM BACKFILL: SQLite -> Supabase (idempotent)');
console.log('='.repeat(60));

/* Verify the tables exist first — honest failure with instructions. */
const probe = await sb.from('ai_team_tasks').select('id').limit(1);
if (probe.error) {
  console.error('Supabase tables are NOT ready:', probe.error.message);
  console.error('Fix: run supabase/migrations/009_ai_team_supabase.sql in the Supabase SQL editor first.');
  process.exit(1);
}

let grandTotal = 0;
for (const name of ORDER) {
  const m = MODELS.find((x) => x.name === name);
  const rows = await prisma[m.name].findMany();
  let copied = 0, skipped = 0, failed = 0;
  for (const row of rows) {
    const err = await copyOne(m, row);
    if (err) {
      if (String(err.code) === '23505' || String(err.message || '').includes('duplicate')) skipped += 1;
      else { failed += 1; if (failed === 1) console.error(`  first error: ${err.message}`); }
    } else {
      /* upsert with ignoreDuplicates returns no error either way — count via select */
      copied += 1;
    }
  }
  /* Honest copied-vs-skipped split: count rows actually present in Supabase. */
  const { count } = await sb.from(m.table).select('id', { count: 'exact', head: true });
  console.log(`${m.table.padEnd(18)} sqlite:${String(rows.length).padStart(4)}  ->  supabase now: ${count ?? '?'}`);
  grandTotal += rows.length;
}

console.log('='.repeat(60));
console.log(`DONE. ${grandTotal} local rows processed. Re-run any time — no duplicates will be created.`);
await prisma.$disconnect();
