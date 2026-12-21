// Server functions for Quotations, against a tiny in-memory PostgREST stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

process.env.ADMIN_PIN = '1234'; process.env.SUPABASE_URL = 'https://db.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'; process.env.EMPLOYEE_SESSION_SECRET = 's3cret';
const T = { quotations: [], employees: [{ id: 7, username: 'priya', active: true }], bookings: [{ customer_name: 'Ravi', phone: '9876543210' }] };
let seq = 0, no = 0;
globalThis.fetch = async (url, opt = {}) => {
  const u = new URL(url), table = u.pathname.replace('/rest/v1/', ''), m = opt.method || 'GET';
  const body = opt.body ? JSON.parse(opt.body) : undefined;
  const res = d => new Response(JSON.stringify(d), { status: 200 });
  if (table === 'rpc/next_quote_no') return res('QT-2026-' + String(++no).padStart(4, '0'));
  const rows = T[table] || [];
  const match = r => [...u.searchParams].every(([k, v]) => ['select', 'order', 'limit', 'on_conflict'].includes(k) || (v.startsWith('eq.') ? String(r[k]) === v.slice(3) : true));
  if (m === 'GET') return res(rows.filter(match).filter(r => u.searchParams.get('accepted_at') !== 'not.is.null' || r.accepted_at));
  if (m === 'POST') { const r = { id: ++seq, revision: 1, view_count: 0, customer_response: {}, history: [], created_at: new Date().toISOString(), ...body }; rows.push(r); return res([r]); }
  if (m === 'PATCH') { const hit = rows.filter(match); hit.forEach(r => Object.assign(r, body)); return res(hit); }
  if (m === 'DELETE') { T[table] = rows.filter(r => !match(r)); return res([]); }
};
const staff = (await import('../netlify/functions/quotations.mjs')).default;
const pub = (await import('../netlify/functions/quote.mjs')).default;
const adminH = { 'x-admin-pin': '1234', 'Content-Type': 'application/json' };
const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
const empTok = (() => { const p = b64({ sub: 7, role: 'employee', exp: Math.floor(Date.now() / 1000) + 3600 }); return p + '.' + createHmac('sha256', 's3cret').update(p).digest('base64url'); })();
const empH = { 'x-employee-token': empTok, 'Content-Type': 'application/json' };
const call = async (fn, method, headers, body, qs = '') => { const r = await fn(new Request('https://x.test/api' + qs, { method, headers, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, j: await r.json() }; };
const data = (o = {}) => ({ customer: { name: 'Ravi', phone: '+91 98765 43210' }, project: { key: 'grace_city', name: 'Grace City' }, plots: [{ id: '12', label: '12', area: 1200, road: 200 }, { id: '13', label: '13', area: 1000, road: 180 }], plotRate: 299, roadFree: true, charges: { registration: 25000 }, advance: 50000, emiMonths: [6, 12], ...o });

test('sign-in is required', async () => { assert.equal((await call(staff, 'GET', {})).status, 401); });

test('admin creates, the customer opens and accepts', async () => {
  const s = await call(staff, 'POST', adminH, { action: 'save', data: data() });
  assert.equal(s.status, 200, JSON.stringify(s.j));
  const q = s.j.quotation;
  assert.equal(q.quote_no, 'QT-2026-0001'); assert.equal(q.phone, '9876543210'); assert.equal(+q.total_amount, 682800);
  const o = await call(pub, 'GET', {}, null, '/quote?t=' + q.token);
  assert.equal(o.status, 200); assert.equal(o.j.quotation.totals.total, 682800); assert.equal(o.j.quotation.data.customer, undefined);
  assert.equal(T.quotations[0].view_count, 1);
  const a = await call(pub, 'POST', { 'Content-Type': 'application/json' }, { t: q.token, action: 'accept', plots: ['12'], payment: 6 });
  assert.equal(a.status, 200); assert.equal(T.quotations[0].status, 'Accepted'); assert.deepEqual(T.quotations[0].customer_response.accepted.plots, ['12']);
  assert.equal((await call(pub, 'GET', {}, null, '/quote?t=nope')).status, 404);
});

test('employee: own list only, discount waits for approval, cannot delete', async () => {
  const s = await call(staff, 'POST', empH, { action: 'save', data: data({ discount: 5000 }) });
  assert.equal(s.status, 200, JSON.stringify(s.j)); const q = s.j.quotation;
  assert.equal(q.discount_status, 'pending'); assert.equal(q.created_by, 'priya');
  assert.equal((await call(pub, 'GET', {}, null, '/quote?t=' + q.token)).status, 409);
  assert.equal((await call(staff, 'POST', empH, { action: 'status', id: q.id, status: 'Sent' })).status, 409);
  const list = await call(staff, 'GET', empH);
  assert.deepEqual(list.j.quotations.map(r => r.id), [q.id]);
  assert.equal((await call(staff, 'POST', empH, { action: 'delete', id: q.id })).status, 403);
  assert.equal((await call(staff, 'POST', empH, { action: 'approve-discount', id: q.id })).status, 403);
  assert.equal((await call(staff, 'POST', adminH, { action: 'approve-discount', id: q.id })).status, 200);
  assert.equal((await call(pub, 'GET', {}, null, '/quote?t=' + q.token)).status, 200);
  // the employee cannot open the admin's quotation
  assert.equal((await call(staff, 'POST', empH, { action: 'status', id: 1, status: 'Sent' })).status, 404);
});

test('revise keeps history; duplicate gets a new number; validation', async () => {
  const r = await call(staff, 'POST', adminH, { action: 'save', id: 1, revise: true, data: data({ plotRate: 310 }) });
  assert.equal(r.status, 200); assert.equal(r.j.quotation.revision, 2); assert.equal(r.j.quotation.history.at(-1).revision, 1);
  const d = await call(staff, 'POST', adminH, { action: 'duplicate', id: 1 });
  assert.equal(d.j.quotation.status, 'Draft'); assert.notEqual(d.j.quotation.token, T.quotations[0].token);
  const bad = await call(staff, 'POST', adminH, { action: 'save', data: data({ plots: [] }) });
  assert.equal(bad.status, 422);
  const list = await call(staff, 'GET', adminH);
  assert.deepEqual(list.j.customers, [{ name: 'Ravi', phone: '9876543210' }]);
});

test('accepted check: only accepted quotations, employee sees own', async () => {
  const a = await call(staff, 'GET', adminH, null, '/quotations?view=accepted');
  assert.equal(a.status, 200); assert.ok(a.j.accepted.length >= 1); assert.ok(a.j.accepted.every(r => r.accepted_at));
  const e = await call(staff, 'GET', empH, null, '/quotations?view=accepted');
  assert.deepEqual(e.j.accepted, []);
});
