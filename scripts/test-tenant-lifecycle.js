/**
 * Tenant lifecycle E2E — QR join (pending approval) → owner approves →
 * rent config → tenants contract → removal. Uses service key for fixtures.
 */
const jwt = require('jsonwebtoken');
require('fs').readFileSync('.env', 'utf8').split('\n').forEach((l) => {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
});

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const BASE = 'http://127.0.0.1:3000';
const OWNER_ID = '6458bbd1-791d-4f3b-8954-ef266d8daa9c';
const PG_ID = 'ad5440db-eb41-4173-908d-6503af1509d9';

const token = jwt.sign({ userId: OWNER_ID, email: 'owner@stayeg.com', role: 'OWNER' }, process.env.JWT_SECRET, { expiresIn: '1h' });

async function api(method, path, body, bearer) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer || token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}
async function sb(path) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: SB });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return []; }
}

(async () => {
  // Fixture: a dedicated test tenant
  let user = (await sb(`users?email=eq.lifecycle.tenant@stayegtest.in&select=id,name,email,phone,kyc_status`))[0];
  if (!user) {
    const res = await fetch(`${SB_URL}/rest/v1/users`, { method: 'POST', headers: SB, body: JSON.stringify({ name: 'Lifecycle Tenant', email: 'lifecycle.tenant@stayegtest.in', phone: '97000111222', role: 'TENANT', is_verified: true }) });
    const created = await res.json();
    user = Array.isArray(created) ? created[0] : created;
  }
  console.log('tenant fixture:', user.id);

  // Available bed in Test PG
  const beds = await sb(`beds?room_id=in.(${(await sb(`rooms?pg_id=eq.${PG_ID}&select=id`)).map(r => r.id).join(',')})&status=eq.AVAILABLE&select=id,bed_number,room_id&limit=1`);
  if (!beds.length) throw new Error('No available bed in Test PG');
  const bed = beds[0];
  console.log('bed fixture:', bed.id, '#', bed.bed_number);

  // Reset auto-approve OFF (already set in test 1)
  await api('PUT', '/api/owner/ops-settings', { pgId: PG_ID, autoApprove: false });

  // 1. QR join → expect PENDING booking
  const join = await api('POST', '/api/qr/join', { pgId: PG_ID, mode: 'login', identifier: 'lifecycletest', password: 'Lifecycle#2026' });
  let bookingId;
  if (join.status === 409 || (join.json && join.json.code === 'ACCOUNT_EXISTS')) {
    console.log('join: account exists path — falling back to direct booking fixture');
    const res = await fetch(`${SB_URL}/rest/v1/bookings`, { method: 'POST', headers: SB, body: JSON.stringify({ user_id: user.id, pg_id: PG_ID, bed_id: bed.id, check_in_date: new Date().toISOString(), status: 'PENDING' }) });
    const bk = await res.json();
    bookingId = (Array.isArray(bk) ? bk[0] : bk).id;
  } else {
    console.log('join:', join.status, JSON.stringify(join.json).slice(0, 300));
    bookingId = join.json?.data?.booking?.id;
  }
  console.log('bookingId:', bookingId, 'requiresApproval:', join.json?.data?.booking?.requiresApproval);

  // If join created booking for a different user/bed, that's fine — proceed with whatever exists.
  // Verify it is PENDING
  const bkRow = (await sb(`bookings?id=eq.${bookingId}&select=id,user_id,pg_id,bed_id,status`))[0];
  console.log('booking status after join:', bkRow?.status);

  // 2. Owner sees it in PENDING list
  const pend = await api('GET', `/api/tenants?ownerId=${OWNER_ID}&status=PENDING`);
  const pendRow = Array.isArray(pend.json) ? pend.json.find(t => t.bookingId === bookingId) : null;
  console.log('PENDING list count:', Array.isArray(pend.json) ? pend.json.length : pend.json, 'found:', Boolean(pendRow));

  // 3. Approve
  const appr = await api('PUT', '/api/tenants', { bookingId, status: 'ACTIVE' });
  console.log('approve:', appr.status, JSON.stringify(appr.json).slice(0, 160));
  const bkAfter = (await sb(`bookings?id=eq.${bookingId}&select=status`))[0];
  console.log('booking status after approve:', bkAfter?.status);

  // 4. Set rent config via PUT
  const rentPut = await api('PUT', '/api/tenants', { bookingId, rentAmount: 7500, rentDueDay: 12, notes: 'Prefers upper floor' });
  console.log('rent/notes PUT:', rentPut.status);

  // 5. Verify full contract in ACTIVE list
  const active = await api('GET', `/api/tenants?ownerId=${OWNER_ID}&status=ACTIVE`);
  const row = Array.isArray(active.json) ? active.json.find(t => t.bookingId === bookingId) : null;
  if (row) {
    console.log('contract:', JSON.stringify({
      pgName: row.pgName, roomCode: row.roomCode, floor: row.floor, bedNumber: row.bedNumber,
      rentAmount: row.rentAmount, rentDueDay: row.rentDueDay, notes: row.notes,
      kycStatus: row.kycStatus, status: row.status, name: row.name,
    }));
  } else {
    console.log('ACTIVE row NOT FOUND — count:', Array.isArray(active.json) ? active.json.length : active.json);
  }

  // 6. Remove (cancel) → bed freed
  const del = await api('DELETE', `/api/tenants?bookingId=${bookingId}`);
  console.log('remove:', del.status);
  const bedAfter = (await sb(`beds?id=eq.${bkRow.bed_id}&select=status`))[0];
  console.log('bed status after remove:', bedAfter?.status);

  // 7. Auto-approve back ON + direct POST /api/tenants with all fields
  await api('PUT', '/api/owner/ops-settings', { pgId: PG_ID, autoApprove: true });
  const post = await api('POST', '/api/tenants', { userId: user.id, pgId: PG_ID, bedId: bed.id, rentAmount: 8000, rentDueDay: 7, aadhaar: '987654321234', notes: 'VIP tenant test', advancePaid: 500 });
  console.log('POST tenant:', post.status, JSON.stringify(post.json).slice(0, 120));
  if (post.status === 201) {
    const pbk = post.json.id;
    const again = await api('GET', `/api/tenants?ownerId=${OWNER_ID}&status=ACTIVE`);
    const arow = Array.isArray(again.json) ? again.json.find(t => t.bookingId === pbk) : null;
    console.log('after POST contract:', JSON.stringify({
      rentAmount: arow?.rentAmount, rentDueDay: arow?.rentDueDay, notes: arow?.notes,
      kycStatus: arow?.kycStatus, hasAadhaar: arow?.hasAadhaar, advancePaid: arow?.advancePaid,
    }));
    await api('DELETE', `/api/tenants?bookingId=${pbk}`);
    console.log('cleanup done');
  }
})();
