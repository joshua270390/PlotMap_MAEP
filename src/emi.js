// EMI schedule, money formatting, project names and the printable receipt,
// shared by the Admin EMI page and the customer portal.

export const PROJECTS = [
  { id: 1, key: 'velavan_nagar', name: 'Velavan Nagar' },
  { id: 2, key: 'shanmuga_avenue', name: 'Shanmuga Avenue' },
  { id: 3, key: 'saraswathi_garden', name: 'Saraswathi Garden' },
  { id: 4, key: 'meenakshi_garden_phase1', name: 'Sri Meenakshi Garden - Phase 1' },
  { id: 5, key: 'meenakshi_garden_phase2', name: 'Sri Meenakshi Garden - Phase 2' },
  { id: 6, key: 'grace_city', name: 'Grace City' },
  { id: 50, key: 'sivagangai_farm_land', name: 'Sivagangai Farm Land' },
  { id: 51, key: 'poonchuthi_farm_land', name: 'Poonchuthi Farm Land' },
];
// Built-in projects plus Create Plots projects (from /api/projects).
export async function loadProjects() {
  const list = PROJECTS.map(p => ({ ...p, route: '/' + p.key }));
  try {
    const d = await (await fetch('/api/projects', { cache: 'no-store' })).json();
    (d.projects || []).forEach(p => { if (p.customProjectId != null && p.project_id) list.push({ id: Number(p.project_id), key: p.slug, name: p.name, route: p.route || '/' + p.slug }); });
  } catch { /* built-in names still work */ }
  return list;
}
// Map geometry per built-in project (loaded only when needed).
const GEO = {
  velavan_nagar: () => import('./data.js'), saraswathi_garden: () => import('./saraswathiGeometry.js'),
  shanmuga_avenue: () => import('./shanmugaGeometry.js'), meenakshi_garden_phase1: () => import('./meenakshiPhase1Geometry.js'),
  meenakshi_garden_phase2: () => import('./meenakshiPhase2Geometry.js'), grace_city: () => import('./graceCityGeometry.js'),
  sivagangai_farm_land: () => import('./sivagangaiFarmGeometry.js'), poonchuthi_farm_land: () => import('./poonchuthiFarmGeometry.js'),
};
const layoutCache = {};
// Geometry + unit numbers for a project. plots.plot_number is the map's plot ID;
// the Unit number shown on the map comes from the admin's renames (map edits),
// then the layout's own labels, then the ID itself.
export function loadLayout(key) {
  if (!key) return Promise.resolve({ geo: null, labels: {} });
  if (!layoutCache[key]) layoutCache[key] = (async () => {
    let geo = null;
    try {
      if (GEO[key]) { const m = await GEO[key](); geo = { key, P: m.P, G: m.G, bounds: m.bounds || { x: 369, y: 160, width: 2501, height: 3012 }, plotLabels: m.plotLabels || {} }; }
      else {
        const d = await (await fetch('/api/projects', { cache: 'no-store' })).json();
        const p = (d.projects || []).find(x => x.slug === key);
        if (p?.geometry?.P) geo = { ...p.geometry, key: p.geometry.key || p.slug, plotLabels: p.geometry.plotLabels || {} };
      }
    } catch { /* map stays hidden */ }
    let edits = {};
    try { const j = await (await fetch('/api/map-edits?project=' + encodeURIComponent(geo?.key || key), { cache: 'no-store' })).json(); edits = j?.data?.lbl || {}; } catch { /* layout labels only */ }
    const labels = {};
    Object.entries(geo?.plotLabels || {}).forEach(([k, v]) => { if (v != null && v !== '') labels[k] = String(v); });
    Object.entries(edits).forEach(([k, v]) => { if (v != null && v !== '') labels[k] = String(v); });
    return { geo, labels };
  })();
  return layoutCache[key];
}
export const unitNo = (labels, plotNumber) => { const k = String(plotNumber ?? '').trim(); return k ? (labels?.[k] ?? k) : '?'; };
export const projectName = (projects, id) => projects.find(p => Number(p.id) === Number(id))?.name || 'Project ' + id;

export const inr = v => '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const fmtDate = d => d ? new Date(d + (String(d).length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
export const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const addMonths = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(y, m - 1 + n, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(d, last));
  return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
};

// Payments go to the advance first, then to the instalments in order.
export function schedule(plan, payments = []) {
  const total = Number(plan.total_amount), adv = Number(plan.advance_amount || 0), emi = Number(plan.emi_amount), n = Number(plan.months);
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
  let left = Math.max(0, paid - adv);
  const now = today(), rows = [];
  let remainingPlan = total - adv;
  for (let i = 1; i <= n; i++) {
    const amount = i === n ? Math.max(0, Math.round(remainingPlan * 100) / 100) : Math.min(emi, remainingPlan);
    remainingPlan -= amount;
    if (amount <= 0) break;
    const due = addMonths(plan.first_due, i - 1);
    const got = Math.min(left, amount); left -= got;
    const status = got >= amount - 0.005 ? 'Paid' : due < now ? 'Overdue' : got > 0 ? 'Part paid' : 'Due';
    rows.push({ no: i, due, amount, paid: got, status });
  }
  const balance = Math.max(0, total - paid);
  const next = rows.find(r => r.status !== 'Paid') || null;
  const overdue = rows.filter(r => r.status === 'Overdue');
  return { rows, paid, balance, total, advance: adv, advanceDue: Math.max(0, adv - paid), next, overdue, overdueAmount: overdue.reduce((s, r) => s + r.amount - r.paid, 0) };
}

const words = n => {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : '');
  const three = x => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
  if (!n) return 'Zero';
  let s = ''; const cr = Math.floor(n / 1e7), lk = Math.floor(n / 1e5) % 100, th = Math.floor(n / 1000) % 100, rest = n % 1000;
  if (cr) s += three(cr) + ' Crore '; if (lk) s += two(lk) + ' Lakh '; if (th) s += two(th) + ' Thousand '; if (rest) s += three(rest);
  return s.trim();
};
export const amountInWords = v => { const r = Math.floor(Number(v)), p = Math.round((Number(v) - r) * 100); return 'Rupees ' + words(r) + (p ? ' and ' + words(p) + ' Paise' : '') + ' Only'; };

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
// Opens the receipt in a new tab, ready to print or "Save as PDF".
export function openReceipt({ payment, plan, plotNumber, project, summary }) {
  const w = window.open('', '_blank');
  if (!w) { alert('Allow pop-ups to open the receipt.'); return; }
  const logo = window.location.origin + '/mary-ann-plotmap-logo.png';
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(payment.receipt_no)}</title>
<style>
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:"Segoe UI",Arial,sans-serif;color:#1f2933;margin:0;background:#f3f4f6}
.r{max-width:720px;margin:24px auto;background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden}
.h{display:flex;align-items:center;gap:16px;padding:22px 26px;background:#0f3b33;color:#fff}.h img{width:72px;height:72px;object-fit:contain;background:#fff;border-radius:50%;padding:4px;flex:none}
.h b{font-size:20px;letter-spacing:.3px}.h small{display:block;opacity:.85;margin-top:2px}
.t{display:flex;justify-content:space-between;align-items:flex-end;padding:18px 26px 6px}.t h1{margin:0;font-size:22px;color:#0f3b33}
.no{font-weight:700}.g{display:grid;grid-template-columns:1fr 1fr;gap:10px 26px;padding:12px 26px}.g div span{display:block;font-size:12px;color:#6b7280}.g div b{font-size:15px}
.amt{margin:14px 26px;padding:16px 18px;border-radius:12px;background:#ecfdf5;border:1px solid #a7f3d0}.amt b{font-size:26px;color:#065f46}.amt div{font-size:13px;color:#065f46;margin-top:4px}
table{width:calc(100% - 52px);margin:6px 26px 18px;border-collapse:collapse;font-size:14px}td{padding:8px 0;border-bottom:1px solid #f1f5f9}td:last-child{text-align:right;font-weight:600}
.f{display:flex;justify-content:space-between;padding:16px 26px 26px;font-size:12px;color:#6b7280}.sig{text-align:right}.sig b{display:block;margin-top:34px;color:#1f2933}
.bar{text-align:center;margin:16px}button{background:#0f3b33;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-size:15px;cursor:pointer}
@page{size:A4;margin:0}
@media print{body{background:#fff}.r{margin:14mm auto;border:1px solid #e5e7eb;max-width:180mm}.bar{display:none}}
</style></head><body><div class="bar"><button onclick="window.print()">Print / Save as PDF</button></div>
<div class="r"><div class="h"><img src="${logo}" alt=""><div><b>MARY ANN ELITE PROPERTIES</b><small>Turning Dreams into Reality · 88382 86576 · 96762 22700</small></div></div>
<div class="t"><h1>Payment Receipt</h1><div class="no">${esc(payment.receipt_no)}<br><small>${esc(fmtDate(payment.paid_on))}</small></div></div>
<div class="g"><div><span>Received from</span><b>${esc(plan.customer_name)}</b></div><div><span>Mobile</span><b>${esc(plan.phone)}</b></div>
<div><span>Project</span><b>${esc(project)}</b></div><div><span>Unit No.</span><b>${esc(plotNumber)}</b></div>
<div><span>Payment mode</span><b>${esc(payment.mode)}</b></div><div><span>Reference / UTR</span><b>${esc(payment.reference || '-')}</b></div></div>
<div class="amt"><b>${esc(inr(payment.amount))}</b><div>${esc(amountInWords(payment.amount))}</div></div>
<table><tr><td>Total plot value</td><td>${esc(inr(summary.total))}</td></tr><tr><td>Total paid (incl. this receipt)</td><td>${esc(inr(summary.paidUpTo))}</td></tr><tr><td>Balance</td><td>${esc(inr(summary.balanceAfter))}</td></tr>${payment.note ? `<tr><td>Note</td><td>${esc(payment.note)}</td></tr>` : ''}</table>
<div class="f"><div>This is a computer-generated receipt.<br>Thank you for your payment.</div><div class="sig">For Mary Ann Elite Properties<b>Authorised Signatory</b></div></div></div></body></html>`);
  w.document.close();
}
// Totals as at a given payment (for the receipt).
export function receiptSummary(plan, payments, payment) {
  const upTo = payments.filter(p => p.paid_on < payment.paid_on || (p.paid_on === payment.paid_on && Number(p.id) <= Number(payment.id)));
  const paidUpTo = upTo.reduce((s, p) => s + Number(p.amount), 0);
  return { total: Number(plan.total_amount), paidUpTo, balanceAfter: Math.max(0, Number(plan.total_amount) - paidUpTo) };
}
export const waLink = (phone, text) => 'https://wa.me/91' + String(phone).replace(/\D/g, '').slice(-10) + '?text=' + encodeURIComponent(text);

// Plot ids a plan covers: its own plot plus the other plots of a combined (multi-plot) plan.
export const planPlotIds = plan => [...new Set([plan?.plot_id, ...(Array.isArray(plan?.plot_ids) ? plan.plot_ids : [])].filter(v => v != null && v !== '').map(String))];
const normName = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
const normPhone = s => String(s || '').replace(/\D/g, '').slice(-10);
// One row per customer: Sold/Booked plots of the same project with the same name and
// mobile number are grouped, so one EMI plan (and one receipt) can cover all of them.
// labelsFor(projectId) gives the unit numbers shown on the map.
export function groupEmiRows(data, labelsFor = () => ({})) {
  if (!data) return [];
  const plotById = new Map((data.plots || []).map(p => [String(p.id), p]));
  const planByPlot = new Map();
  (data.plans || []).forEach(p => planPlotIds(p).forEach(id => planByPlot.set(p.project_id + ':' + id, p)));
  // Every plot once: bookings first, then plots that only have a plan.
  const entries = [], seen = new Set();
  const add = (projectId, plotId, booking, plan) => {
    const k = projectId + ':' + plotId; if (seen.has(k)) return; seen.add(k);
    entries.push({ projectId, plotId: String(plotId), booking, plan: plan || planByPlot.get(k) || null });
  };
  (data.bookings || []).forEach(b => add(b.project_id, b.plot_id, b, null));
  (data.plans || []).forEach(p => planPlotIds(p).forEach(id => add(p.project_id, id, null, p)));
  // Group: a plan keeps its plots together; plots without a plan join the customer's group.
  const groups = new Map(), order = [];
  const custKey = e => {
    const name = e.plan?.customer_name || e.booking?.customer_name || '', phone = normPhone(e.plan?.phone || e.booking?.phone);
    return e.projectId + ':' + (phone || '-') + ':' + normName(name);
  };
  const plansIn = new Map();
  entries.forEach(e => { if (e.plan) { const ck = custKey(e); if (!plansIn.has(ck)) plansIn.set(ck, new Set()); plansIn.get(ck).add(e.plan.id); } });
  entries.forEach(e => {
    const ck = custKey(e), n = plansIn.get(ck)?.size || 0;
    // Only one plan for this customer: unplanned plots join it. Several plans: each stays separate.
    const gk = e.plan ? (n > 1 ? 'plan:' + e.plan.id : 'cust:' + ck) : (n === 1 ? 'cust:' + ck : n > 1 ? 'free:' + ck : 'cust:' + ck);
    if (!groups.has(gk)) { groups.set(gk, []); order.push(gk); }
    groups.get(gk).push(e);
  });
  const accByPhone = new Map((data.accounts || []).map(a => [a.phone, a]));
  return order.map(gk => {
    const es = groups.get(gk), plan = es.find(e => e.plan)?.plan || null, booking = es.find(e => e.booking)?.booking || null;
    const projectId = es[0].projectId, labels = labelsFor(Number(projectId)) || {};
    const items = es.map(e => {
      const plot = plotById.get(e.plotId);
      const label = String(plot?.plot_number ?? '').trim();
      return { plotId: e.plotId, plot, booking: e.booking, unit: label ? (labels[label] ?? label) : '?' };
    }).sort((a, b) => String(a.unit).localeCompare(String(b.unit), undefined, { numeric: true }));
    const pays = plan ? (data.payments || []).filter(x => x.plan_id === plan.id) : [];
    const phone = normPhone(plan?.phone || booking?.phone);
    const covered = plan ? new Set(planPlotIds(plan)) : new Set();
    return {
      k: gk, projectId, plan, booking, bookings: items.map(i => i.booking).filter(Boolean), pays, phone,
      name: plan?.customer_name || booking?.customer_name || '',
      plotIds: items.map(i => i.plotId), items,
      unit: items.map(i => i.unit).join(', '),
      uncovered: plan ? items.filter(i => !covered.has(i.plotId)).map(i => i.unit) : [],
      sch: plan ? schedule(plan, pays) : null, acc: accByPhone.get(phone),
    };
  });
}
export const unitsLabel = row => (row.items?.length > 1 ? 'Units ' : 'Unit ') + row.unit;
