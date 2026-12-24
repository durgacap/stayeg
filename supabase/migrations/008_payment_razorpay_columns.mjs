/**
 * Migration 008: add Razorpay columns to `payments`.
 *
 * Root cause (found in production-readiness testing, 2026-12-24):
 * POST /api/payments/verify inserts razorpay_order_id / razorpay_payment_id,
 * but the columns never existed → PGRST204 → every verified payment failed
 * with 500 AFTER the tenant had already paid. This migration adds the columns
 * and a unique index so webhook replays cannot double-record a payment.
 */
import pg from 'pg';
import fs from 'fs';


// Force IPv4 (sandbox has no IPv6 route to Supabase)

// Load env mirrors (canonical -> local) then real .env
for (const f of ['scripts/env-canonical.env', 'scripts/env-local.env', '.env']) {
  try {
    fs.readFileSync(f, 'utf8').split('\n').forEach((l) => {
      const m = l.match(/^([A-Z_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    });
  } catch { /* file may not exist */ }
}

const password = process.env.SUPABASE_DB_PASSWORD;
if (!password) { console.error('SUPABASE_DB_PASSWORD missing'); process.exit(1); }

const REF = process.env.NEXT_PUBLIC_SUPABASE_URL?.match(/https:\/\/([^.]+)\./)?.[1] || 'rgkbkdxfekslaygvjngm';
// Sandbox cannot reach db.<ref>.supabase.co directly (no IPv6 / DNS); the
// pooler host is the proven path used by fix-reviews-table.mjs.
const candidates = [
  `postgresql://postgres.${REF}:${encodeURIComponent(password)}@aws-0-ap-south-1.n.supabase.com:6543/postgres`,
  `postgresql://postgres.${REF}:${encodeURIComponent(password)}@aws-0-ap-south-1.n.supabase.com:5432/postgres`,
  `postgresql://postgres:${encodeURIComponent(password)}@db.${REF}.supabase.co:5432/postgres`,
];

async function columnExists(table, col) {
  const { rows } = await client.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`,
    [table, col],
  );
  return rows.length > 0;
}

async function connectAny() {
  for (const cs of candidates) {
    const host = cs.split('@')[1].split(':')[0];
    try {
      const c = new pg.Client({ connectionString: cs, connectionTimeoutMillis: 10000, ssl: { rejectUnauthorized: false } });
      await c.connect();
      console.log('Connected via', host);
      return c;
    } catch (e) {
      console.log('FAIL', host, '-', e.message.slice(0, 90));
    }
  }
  throw new Error('No database connection candidate worked');
}

async function main() {
  const client = await connectAny();

  const columns = [
    { col: 'razorpay_order_id', type: 'TEXT' },
    { col: 'razorpay_payment_id', type: 'TEXT' },
    { col: 'razorpay_signature', type: 'TEXT' },
  ];
  for (const { col, type } of columns) {
    if (await columnExists('payments', col)) {
      console.log(`  exists: payments.${col}`);
    } else {
      await client.query(`ALTER TABLE payments ADD COLUMN ${col} ${type}`);
      console.log(`  added: payments.${col} ${type}`);
    }
  }

  // Partial unique index: a given Razorpay payment id can only be recorded once
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS payments_razorpay_payment_id_unique
    ON payments (razorpay_payment_id)
    WHERE razorpay_payment_id IS NOT NULL
  `);
  console.log('  unique index on razorpay_payment_id ensured');

  // Verify by re-reading schema
  const { rows } = await client.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'payments' AND column_name LIKE 'razorpay%'`,
  );
  console.log('razorpay columns now:', rows.map((r) => r.column_name).join(', '));
  await client.end();
  console.log('MIGRATION 008 COMPLETE');
}

main().catch((e) => { console.error('MIGRATION FAILED:', e.message); process.exit(1); });
