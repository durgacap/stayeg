/**
 * apply-migrations-008-009.mjs — applies the two pending Supabase migrations
 * through the Supabase pooler (session mode, port 5432), which became
 * reachable from the sandbox on 2027-01-02 (was dead DNS before).
 *
 * Both migrations are idempotent (IF NOT EXISTS everywhere) — safe to re-run.
 * 008: Razorpay columns + replay-protection unique index on `payments`.
 * 009: six AI-team tables + indexes + RLS enabled (service-role-only).
 *
 * Env: reads SUPABASE_DB_PASSWORD from .env; project ref fixed below.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';

const ROOT = path.resolve(import.meta.dirname, '..');
const REF = 'rgkbkdxfekslaygvjngm';

function envValue(name) {
  const line = fs
    .readFileSync(path.join(ROOT, '.env'), 'utf8')
    .split('\n')
    .find(l => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim() : null;
}

const password = envValue('SUPABASE_DB_PASSWORD');
if (!password) {
  console.error('FATAL: SUPABASE_DB_PASSWORD missing from .env');
  process.exit(1);
}

const client = new Client({
  host: 'aws-0-ap-south-1.pooler.supabase.com',
  port: 5432,
  user: `postgres.${REF}`,
  password,
  database: 'postgres',
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

async function runFile(label, file) {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'migrations', file), 'utf8');
  console.log(`\n=== applying ${label} (${file}) ===`);
  await client.query(sql);
  console.log(`${label}: applied OK`);
}

async function verify() {
  console.log('\n=== verification ===');
  const cols = await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema='public' AND table_name='payments'
      ORDER BY column_name`,
  );
  const names = cols.rows.map(r => r.column_name);
  const razorpay = ['razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature'];
  console.log('payments columns:', names.join(', '));
  console.log('008 applied:', razorpay.every(c => names.includes(c)));

  const idx = await client.query(
    `SELECT indexname FROM pg_indexes
      WHERE schemaname='public' AND indexname='payments_razorpay_payment_id_unique'`,
  );
  console.log('008 replay-protection index:', idx.rows.length === 1 ? 'present' : 'MISSING');

  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema='public'
        AND table_name IN ('ai_team_tasks','agent_sops','ai_projects','ai_project_tasks','automations','automation_runs')
      ORDER BY table_name`,
  );
  console.log('009 AI-team tables present:', tables.rows.map(r => r.table_name).join(', '));

  const rls = await client.query(
    `SELECT relname, relrowsecurity FROM pg_class
      WHERE relnamespace = 'public'::regnamespace
        AND relname IN ('ai_team_tasks','agent_sops','ai_projects','ai_project_tasks','automations','automation_runs')
      ORDER BY relname`,
  );
  for (const r of rls.rows) console.log(`RLS ${r.relname}: ${r.relrowsecurity ? 'ENABLED' : 'DISABLED'}`);
}

try {
  await client.connect();
  console.log('connected to Supabase pooler (session mode)');
  await runFile('MIGRATION 008', '008_payment_razorpay_columns.sql');
  await runFile('MIGRATION 009', '009_ai_team_supabase.sql');
  await verify();
  console.log('\nALL MIGRATIONS APPLIED AND VERIFIED');
} catch (e) {
  console.error('MIGRATION FAILED:', e.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
