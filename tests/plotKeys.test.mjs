// Unit checks for plot number handling (run: npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { labelOf, valueForPlot, idForInventoryNumber, idForLabel, labelCollisions, mapPointFromScreen } from '../src/plotKeys.js';

// Like Elite Avenue: inventory 1 is painted "13", inventory 34 is painted "1".
const geometry = { plotLabels: { 1: '13', 2: '14', 34: '1', 35: 'Shop-2' } };
const P = [[1], [2], [13], [14], [34], [35]];

test('label falls back to the inventory number', () => {
  assert.equal(labelOf(geometry, 34), '1');
  assert.equal(labelOf(geometry, 13), '13');
});

test('status / customer is read by inventory number, never by a colliding label', () => {
  const api = { 1: 'Available', 34: 'Sold', 13: 'Reserved' };
  assert.equal(valueForPlot(api, geometry, 34), 'Sold');      // painted "1": must not read inventory 1
  assert.equal(valueForPlot(api, geometry, 1), 'Available');  // painted "13": must not read inventory 13
  assert.equal(valueForPlot({ 'Shop-2': 'Sold' }, geometry, 35), 'Sold'); // label-only data still works
  assert.equal(valueForPlot({}, geometry, 2), undefined);
});

test('booking / pin plot number maps to the inventory plot', () => {
  assert.equal(idForInventoryNumber(P, geometry, '34'), 34);
  assert.equal(idForInventoryNumber(P, geometry, '1'), 1);
  assert.equal(idForInventoryNumber(P, geometry, 'Shop-2'), 35);
  assert.equal(idForInventoryNumber(P, geometry, '999'), null);
});

test('typed / visible number maps by label', () => {
  assert.equal(idForLabel(P, geometry, '1'), 34);
  assert.equal(idForLabel(P, geometry, 'shop-2'), 35);
});

test('collisions are detected', () => {
  assert.deepEqual(labelCollisions(P, geometry).map(c => c.id).sort((a, b) => a - b), [1, 2, 34]);
});

test('screen click converts to map units including the viewBox origin', () => {
  const pt = mapPointFromScreen({ clientX: 500, clientY: 300, rectLeft: 100, rectTop: 50, tx: 40, ty: 10, s: 0.5, originX: -120, originY: -390 });
  assert.deepEqual(pt, { x: (500 - 100 - 40) / 0.5 - 120, y: (300 - 50 - 10) / 0.5 - 390 });
});
