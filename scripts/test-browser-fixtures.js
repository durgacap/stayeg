/** Browser-E2E fixtures: owner + one ACTIVE tenant + one PENDING tenant + pending rent records in Test PG. */
require('fs').readFileSync('.env', 'utf8').split('\n').forEach((l) => {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
});
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };

const OWNER_ID = '6458bbd1-791d-4f3b-8954-ef266d8daa9c';
const PG_ID = 'ad5440db-eb41-4173-908d-6503af1509d9';

async function sb(path, method = 'GET', body) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, { method, headers: SB, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return []; }
}

(async () => {
  const rooms = await sb(`rooms?pg_id=eq.${PG_ID}&select=id,room_code,floor`);
  const beds = await sb(`beds?room_id=in.(${rooms.map(r => r.id).join(',')})&select=id,bed_number,price,room_id,status`);
  const free = beds.filter(b => b.status === 'AVAILABLE');
  console.log('rooms:', rooms.length, 'beds:', beds.length, 'free:', free.length);
  if (free.length < 2) throw new Error('Need 2 free beds');

  // Two tenant fixtures
  const tenants = [];
  for (const [name, email, phone] of [['Browser Tenant One', 'browser.t1@stayegtest.in', '97000333444'], ['Browser Tenant Two', 'browser.t2@stayegtest.in', '97000555666']]) {
    let u = (await sb(`users?email=eq.${email}&select=id,name,email,phone`))[0];
    if (!u) u = (await sb('users', 'POST', { name, email, phone, role: 'TENANT', is_verified: true }))[0];
    tenants.push(u);
  }
  console.log('tenants:', tenants.map(t => t.id).join(', '));

  // Clean old bookings for these tenants in this PG to avoid dupes
  await sb(`bookings?user_id=in.(${tenants.map(t => t.id).join(',')})&pg_id=eq.${PG_ID}`, 'DELETE');

  // ACTIVE booking + PENDING booking
  const b1 = (await sb('bookings', 'POST', { user_id: tenants[0].id, pg_id: PG_ID, bed_id: free[0].id, check_in_date: new Date(Date.now() - 20 * 864e5).toISOString(), status: 'ACTIVE', advance_paid: 0 }))[0];
  const b2 = (await sb('bookings', 'POST', { user_id: tenants[1].id, pg_id: PG_ID, bed_id: free[1].id, check_in_date: new Date().toISOString(), status: 'PENDING', advance_paid: 0 }))[0];
  await sb(`beds?id=in.(${free[0].id},${free[1].id})`, 'PATCH', { status: 'OCCUPIED' });
  console.log('bookings:', b1.id, '(ACTIVE) |', b2.id, '(PENDING)');

  // Pending rent record for the ACTIVE tenant (current month)
  const month = new Date().toISOString().slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const pay = (await sb('payments', 'POST', { user_id: tenants[0].id, pg_id: PG_ID, amount: Number(free[0].price) || 6000, type: 'RENT', status: 'PENDING', due_date: new Date(Date.UTC(y, m - 1, 5)).toISOString() }))[0];
  console.log('pending rent:', pay?.id, 'amount:', pay?.amount);
})();
