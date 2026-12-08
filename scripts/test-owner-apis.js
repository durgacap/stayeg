/**
 * Owner APIs smoke test — signs a real JWT for a seeded owner and exercises
 * every new ops endpoint. Server-only script (uses service key + JWT secret).
 */
const jwt = require('jsonwebtoken');
require('fs').readFileSync('.env', 'utf8').split('\n').forEach((l) => {
  const m = l.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
});

const BASE = 'http://127.0.0.1:3000';
const OWNER_ID = '6458bbd1-791d-4f3b-8954-ef266d8daa9c';
const PG_ID = 'ad5440db-eb41-4173-908d-6503af1509d9'; // Test PG - Bangalore

const token = jwt.sign({ userId: OWNER_ID, email: 'owner@stayeg.com', role: 'OWNER' }, process.env.JWT_SECRET, { expiresIn: '1h' });

async function call(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text.slice(0, 200); }
  return { status: res.status, json };
}

(async () => {
  const out = (name, r) => console.log(`${name}: ${r.status}`, JSON.stringify(r.json).slice(0, 220));

  // 1. Ops settings
  out('ops PUT', await call('PUT', '/api/owner/ops-settings', { pgId: PG_ID, autoApprove: false, rentDueDay: 10, wifiName: 'StayEG-Net', wifiPassword: 'pgnet123', houseRules: 'No smoking', reminderDaysBefore: 4 }));
  out('ops GET', await call('GET', `/api/owner/ops-settings?pgId=${PG_ID}`));

  // 2. Menu
  out('menu PUT', await call('PUT', '/api/owner/menu', { pgId: PG_ID, entries: [
    { dayOfWeek: 1, mealType: 'BREAKFAST', items: 'Idli, Sambar, Coconut Chutney' },
    { dayOfWeek: 1, mealType: 'LUNCH', items: 'Rice, Dal, Paneer Curry' },
    { dayOfWeek: 2, mealType: 'DINNER', items: 'Chapati, Veg Kurma' },
  ] }));
  out('menu GET', await call('GET', `/api/owner/menu?pgId=${PG_ID}`));

  // 3. Inventory
  out('inv POST', await call('POST', '/api/owner/inventory', { pgId: PG_ID, name: 'Broom', category: 'SUPPLIES', quantity: 1, unit: 'pcs', minQuantity: 3 }));
  out('inv GET', await call('GET', `/api/owner/inventory?ownerId=${OWNER_ID}`));

  // 4. Expenses
  out('exp POST', await call('POST', '/api/owner/expenses', { pgId: PG_ID, date: new Date().toISOString().slice(0, 10), category: 'GROCERIES', amount: 850, description: 'Weekly vegetables', method: 'CASH' }));
  out('exp GET', await call('GET', `/api/owner/expenses?ownerId=${OWNER_ID}&month=${new Date().toISOString().slice(0, 7)}`));

  // 5. Tenants (new contract)
  const t = await call('GET', `/api/tenants?ownerId=${OWNER_ID}`);
  console.log('tenants GET:', t.status, 'rows=', Array.isArray(t.json) ? t.json.length : t.json);
  if (Array.isArray(t.json) && t.json[0]) console.log('  sample keys:', Object.keys(t.json[0]).join(','));

  // 6. Rent reminders (PG may have 0 tenants → expect graceful error)
  out('remind POST', await call('POST', '/api/owner/rent-reminders', { pgId: PG_ID, force: true }));

  // 7. Announcements SELECTED to self (avoids spamming real tenants)
  out('ann POST(self)', await call('POST', '/api/owner/announcements', { pgId: PG_ID, title: 'Water maintenance', message: 'Water supply off 10am-1pm Saturday.', audience: 'SELECTED', tenantIds: [OWNER_ID] }));
  out('ann GET', await call('GET', `/api/owner/announcements?ownerId=${OWNER_ID}`));

  // 8. tenant-kyc (self as tenant — graceful)
  out('kyc GET', await call('GET', `/api/owner/tenant-kyc?userId=${OWNER_ID}`));
})();
