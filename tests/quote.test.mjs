import test from 'node:test';
import assert from 'node:assert/strict';
import { blankQuote, quoteTotals, quoteProblems, toCents, plotValue } from '../src/quoteCalc.js';

const q = blankQuote({
  customer: { name: 'Ravi', phone: '98765 43210', address: '' },
  project: { key: 'grace_city', name: 'Grace City' },
  plots: [{ id: 12, label: '12', area: 1200, road: 200 }, { id: 13, label: '13', area: 1000, road: 180 }],
  plotRate: 299, roadRate: 0, roadFree: true,
  charges: { registration: 25000, documentation: 0, development: 0, other: 0 },
  discount: 0, advance: 50000, regPerPlot: false, emiMonths: [6, 12],
});

test('plot + road areas, cents and road free totals (ChatGPT sample: 2 plots)', () => {
  const t = quoteTotals(q);
  assert.equal(t.plotArea, 2200);
  assert.equal(t.roadArea, 380);
  assert.equal(t.totalArea, 2580);
  assert.equal(t.cents, 5.923);
  // road is free: only the plot area is charged (2200 x 299)
  assert.equal(t.landValue, 657800);
  assert.equal(t.roadValue, 0);
  assert.equal(t.total, 682800);
  assert.equal(t.balance, 632800);
  assert.deepEqual(t.emi.map(e => e.months), [6, 12]);
  assert.equal(t.emi[0].amount, Math.ceil(632800 / 6));
});

test('paid road, discount, picking only some plots', () => {
  const paid = { ...q, roadFree: false, roadRate: 100, discount: 10000 };
  assert.deepEqual(plotValue(paid, paid.plots[0]), { land: 358800, road: 20000, total: 378800 });
  const t = quoteTotals(paid, [12]);
  assert.equal(t.count, 1);
  assert.equal(t.total, 358800 + 20000 + 25000 - 10000);
  assert.equal(t.balance, t.total - 50000);
});

test('validation', () => {
  assert.deepEqual(quoteProblems(q), []);
  assert.ok(quoteProblems({ ...q, customer: { name: '', phone: '123' } }).length >= 2);
  assert.ok(quoteProblems({ ...q, advance: 99999999 }).includes('The booking advance is more than the total.'));
  assert.equal(toCents(435.6), 1);
});

test('feet parsing and area from dimensions', async () => {
  const { parseFeet, areaFromDims } = await import('../src/quoteCalc.js');
  assert.equal(parseFeet("28'6\""), 28.5); assert.equal(parseFeet("40'"), 40); assert.equal(parseFeet('40'), 40); assert.equal(parseFeet('abc'), 0);
  assert.equal(areaFromDims({ n: "28'6\"", s: "28'6\"", e: "40'", w: '40' }), 1140);
  assert.equal(areaFromDims({ n: "36'3\"", s: "28'6\"", e: "50'", w: "50'" }), 1618.75);
});

test('rectangle check for the area hint', async () => {
  const { dimsLookRectangular } = await import('../src/quoteCalc.js');
  assert.equal(dimsLookRectangular({ n: "22'", s: "22'", e: '40', w: '40' }), true);
  assert.equal(dimsLookRectangular({ n: "40.52'", s: "40'", e: '26', w: '' }), false);
  assert.equal(dimsLookRectangular({ n: "25'", s: "30'", e: '30', w: '17' }), false);
});
test('Velavan Nagar: dimensions found for every side of the plots in the screenshot', async () => {
  const { GEOMETRIES } = await import('../src/geometries.js');
  const { makeApi, AD0 } = await import('../src/adminData.js');
  const { plotDims } = await import('../src/shapeEdits.js');
  const ax = makeApi(AD0(), GEOMETRIES.velavan_nagar);
  assert.deepEqual(plotDims(ax, 6), { n: "22'", s: "22'", e: '40', w: '40' });
  assert.deepEqual(plotDims(ax, 7), { n: "22'", s: "22'", e: '40', w: '40' });
  assert.deepEqual(plotDims(ax, 12), { n: "22'", s: "22'", e: '36', w: '36' });
  assert.ok(!Object.values(plotDims(ax, 2)).includes('1919'), 'a stray number is not a dimension');
});

test('registration per plot, amount in words, size text (reference quotation: plot 143)', async () => {
  const { amountInWords, sizeText } = await import('../src/quoteCalc.js');
  const one = blankQuote({ plots: [{ id: '143', label: '143', area: 880 }], plotRate: 299, charges: { registration: 25000 } });
  assert.equal(quoteTotals(one).total, 288120);
  assert.equal(amountInWords(288120), 'Rupees Two Lakh Eighty-Eight Thousand One Hundred Twenty Only');
  assert.equal(amountInWords(9082000), 'Rupees Ninety Lakh Eighty-Two Thousand Only');
  assert.equal(amountInWords(123456789), 'Rupees Twelve Crore Thirty-Four Lakh Fifty-Six Thousand Seven Hundred Eighty-Nine Only');
  assert.equal(sizeText({ n: "22'", s: "22'", e: '40', w: '40' }), '22 × 40');
  assert.equal(sizeText({ n: "28'6\"", e: "40'" }), "28'6\" × 40");
  const two = { ...one, plots: [...one.plots, { id: '144', label: '144', area: 880 }] };
  assert.equal(quoteTotals(two).registration, 50000);
  assert.equal(quoteTotals({ ...two, regPerPlot: false }).registration, 25000);
});
