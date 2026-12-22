// Quotation maths, shared by the admin editor, the customer page, the PDF and the server.
// Areas are in Sq.ft. 1 cent = 435.6 Sq.ft, 1 acre = 100 cents = 43,560 Sq.ft.

export const SQFT_PER_CENT = 435.6;
export const STATUSES = ['Draft', 'Sent', 'Negotiation', 'Accepted', 'Rejected', 'Converted'];
export const STATUS_LABEL = { Draft: 'Draft', Sent: 'Sent to customer', Negotiation: 'Negotiation', Accepted: 'Accepted', Rejected: 'Rejected', Converted: 'Converted to booking' };
export const PAYMENT_LABEL = m => (+m > 0 ? m + ' months EMI' : 'Full payment');

const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const r2 = v => Math.round(v * 100) / 100;

export const toCents = sqft => Math.round(num(sqft) / SQFT_PER_CENT * 1000) / 1000;
export const toAcres = sqft => Math.round(num(sqft) / (SQFT_PER_CENT * 100) * 10000) / 10000;
export const inr = v => '₹' + Math.round(Number(v) || 0).toLocaleString('en-IN');
export const sqft = v => (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('en-IN') + ' Sq.ft';

// A new, empty quotation.
export const blankQuote = (over = {}) => ({
  customer: { name: '', phone: '', address: '' },
  project: { key: '', name: '', location: '', survey: '', approval: '', roadWidth: '' },
  plots: [],                       // [{ id, label, area, road, facing, dims: { n, s, e, w } }]
  plotRate: 0, roadRate: 0, roadFree: true, offer: '',
  regPerPlot: true,                // registration is charged per plot (older quotations: one amount)
  charges: { registration: 0, documentation: 0, development: 0, other: 0 },
  discount: 0, advance: 0,
  emiMonths: [],
  validTill: '',
  contact: '',
  ...over,
});

// Value of one plot (land + road share).
export function plotValue(q, p) {
  const land = num(p.area) * num(q.plotRate);
  const road = q.roadFree ? 0 : num(p.road) * num(q.roadRate);
  return { land: r2(land), road: r2(road), total: r2(land + road) };
}

// Totals for the whole quotation, or only for the plots in `only` (ids) when the customer picks some.
export function quoteTotals(q, only) {
  const pick = only && only.length ? new Set(only.map(String)) : null;
  const plots = (q.plots || []).filter(p => !pick || pick.has(String(p.id)));
  const plotArea = plots.reduce((s, p) => s + num(p.area), 0);
  const roadArea = plots.reduce((s, p) => s + num(p.road), 0);
  const landValue = plots.reduce((s, p) => s + plotValue(q, p).land, 0);
  const roadValue = plots.reduce((s, p) => s + plotValue(q, p).road, 0);
  const c = q.charges || {};
  const registration = q.regPerPlot ? num(c.registration) * plots.length : num(c.registration);
  const charges = registration + num(c.documentation) + num(c.development) + num(c.other);
  const discount = Math.min(num(q.discount), landValue + roadValue + charges);
  const total = r2(landValue + roadValue + charges - discount);
  const advance = Math.min(num(q.advance), total);
  const balance = r2(total - advance);
  const emi = (q.emiMonths || []).filter(m => num(m) > 0).map(m => ({ months: +m, amount: Math.ceil(balance / +m) }));
  const totalArea = plotArea + roadArea;
  return {
    count: plots.length, plotArea: r2(plotArea), roadArea: r2(roadArea), totalArea: r2(totalArea),
    cents: toCents(totalArea), acres: toAcres(totalArea),
    landValue: r2(landValue), roadValue: r2(roadValue), registration: r2(registration), charges: r2(charges), discount: r2(discount),
    total, advance: r2(advance), balance, emi,
  };
}

// Problems that stop a quotation from being saved / sent.
export function quoteProblems(q) {
  const out = [];
  if (!String(q.customer?.name || '').trim()) out.push('Enter the customer name.');
  if (!/^[6-9]\d{9}$/.test(String(q.customer?.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''))) out.push('Enter a valid 10-digit mobile number.');
  if (!q.project?.key) out.push('Choose the project.');
  if (!(q.plots || []).length) out.push('Add at least one plot.');
  if ((q.plots || []).some(p => !(num(p.area) > 0))) out.push('Every plot needs its area in Sq.ft.');
  if (!(num(q.plotRate) > 0)) out.push('Enter the plot rate per Sq.ft.');
  if (!q.roadFree && (q.plots || []).some(p => num(p.road) > 0) && !(num(q.roadRate) > 0)) out.push('Enter the road rate per Sq.ft, or mark the road as free.');
  const t = quoteTotals(q);
  if (num(q.discount) > t.landValue + t.roadValue + t.charges) out.push('The discount is more than the quotation value.');
  if (num(q.advance) > t.total) out.push('The booking advance is more than the total.');
  return out;
}

// "28'6\"" → 28.5, "40'" → 40, "40" → 40 (feet). Empty / unreadable → 0.
export function parseFeet(v) {
  const s = String(v ?? '').replace(/[’′]/g, "'").replace(/[”″]/g, '"').trim();
  const m = /^(\d+(?:\.\d+)?)\s*(?:'|ft)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/i.exec(s);
  if (!m) return 0;
  // A bare decimal like "12.20" is usually metres on the layout sheet, not feet: leave it out.
  if (!/['"]|ft|in/i.test(s) && /\./.test(m[1])) return 0;
  return +m[1] + (m[2] ? +m[2] / 12 : 0);
}
// Area from the four sides (average of opposite sides): the cross-check for the Sq.ft on the layout sheet.
export function areaFromDims(d = {}) {
  const avg = (a, b) => { const x = parseFeet(a), y = parseFeet(b); return x && y ? (x + y) / 2 : x || y; };
  const w = avg(d.n, d.s), h = avg(d.e, d.w);
  return w && h ? Math.round(w * h * 100) / 100 : 0;
}
// True when the four sides describe a rectangle-like plot (opposite sides within 5%): only then is
// width × depth a fair check of the Sq.ft (an odd-shaped corner plot is not).
export function dimsLookRectangular(d = {}) {
  const v = ['n', 's', 'e', 'w'].map(k => parseFeet(d[k]));
  if (v.some(x => !x)) return false;
  const close = (a, b) => Math.abs(a - b) / Math.max(a, b) <= 0.05;
  return close(v[0], v[1]) && close(v[2], v[3]);
}

// Indian-style amount in words: 288120 → "Rupees Two Lakh Eighty-Eight Thousand One Hundred Twenty Only".
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = n => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
const three = n => [n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' : '', two(n % 100)].filter(Boolean).join(' ');
export function amountInWords(v) {
  let n = Math.round(Number(v) || 0);
  if (n <= 0) return 'Rupees Zero Only';
  const parts = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thou = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push((crore >= 100 ? three(crore) : two(crore)) + ' Crore');
  if (lakh) parts.push(two(lakh) + ' Lakh');
  if (thou) parts.push(two(thou) + ' Thousand');
  if (n) parts.push(three(n));
  return 'Rupees ' + parts.join(' ') + ' Only';
}
// Plot size for the quotation table: width × depth from the N/S and E/W dimensions ("22 × 40").
export function sizeText(d = {}) {
  const clean = t => String(t || '').trim().replace(/^(\d+(?:\.\d+)?)\s*'$/, '$1');
  const w = clean(d.n || d.s), h = clean(d.e || d.w);
  return w && h ? w + ' × ' + h : w || h || '—';
}
export const inrPlain = v => Math.round(Number(v) || 0).toLocaleString('en-IN');
