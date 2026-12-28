import test from 'node:test';
import assert from 'node:assert/strict';
import { groupEmiRows, planPlotIds } from '../src/emi.js';

const plots = [36, 37, 38, 39, 40].map(n => ({ id: 1000 + n, project_id: 1, plot_number: String(n) }));
const bk = (n, name, phone, id) => ({ id, project_id: 1, plot_id: 1000 + n, customer_name: name, phone, status: 'Booked' });
const plan39 = { id: 7, project_id: 1, plot_id: 1039, customer_name: 'SARAVANAKUMAR P', phone: '9626554229', total_amount: 100000, advance_amount: 0, emi_amount: 10000, months: 10, first_due: '2026-12-28' };

test('same name + mobile in a project becomes one row with all units', () => {
  const data = { plots, bookings: [bk(36, 'SARAVANAKUMAR P', '9626554229', 1), bk(37, 'Saravanakumar  P', '+91 96265 54229', 2), bk(38, 'SARAVANAKUMAR P', '9626554229', 3), bk(39, 'SARAVANAKUMAR P', '9626554229', 4), bk(40, 'Dinesh', '9000000000', 5)], plans: [plan39], payments: [{ id: 1, plan_id: 7, amount: 25000, paid_on: '2026-12-28' }], accounts: [] };
  const rows = groupEmiRows(data);
  assert.equal(rows.length, 2);
  const s = rows.find(r => r.name === 'SARAVANAKUMAR P');
  assert.equal(s.unit, '36, 37, 38, 39');
  assert.equal(s.plan.id, 7);
  assert.deepEqual(s.uncovered, ['36', '37', '38']);
  assert.equal(s.pays.length, 1);
});

test('a combined plan covers all its plots', () => {
  const data = { plots, bookings: [bk(36, 'A', '9626554229', 1), bk(39, 'A', '9626554229', 4)], plans: [{ ...plan39, customer_name: 'A', plot_ids: [1039, 1036] }], payments: [], accounts: [] };
  const rows = groupEmiRows(data);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].unit, '36, 39');
  assert.deepEqual(rows[0].uncovered, []);
  assert.deepEqual(planPlotIds(rows[0].plan).sort(), ['1036', '1039']);
});

test('two separate plans for one customer stay separate rows', () => {
  const data = { plots, bookings: [bk(36, 'A', '9626554229', 1), bk(39, 'A', '9626554229', 4), bk(38, 'A', '9626554229', 3)], plans: [{ ...plan39, customer_name: 'A' }, { ...plan39, id: 8, plot_id: 1036, customer_name: 'A' }], payments: [], accounts: [] };
  const rows = groupEmiRows(data);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map(r => r.unit).sort(), ['36', '38', '39']);
});

test('unit labels from the map are used', () => {
  const data = { plots, bookings: [bk(36, 'A', '9626554229', 1), bk(37, 'A', '9626554229', 2)], plans: [], payments: [], accounts: [] };
  const rows = groupEmiRows(data, () => ({ 36: '36A' }));
  assert.equal(rows[0].unit, '36A, 37');
  assert.equal(rows[0].plan, null);
});
