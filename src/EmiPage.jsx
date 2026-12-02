import { useEffect, useMemo, useState } from 'react';
import './EmiPage.css';
import { loadProjects, projectName, schedule, inr, fmtDate, today, openReceipt, receiptSummary, waLink, loadLayout, unitNo } from './emi.js';

// Admin: EMI plans, payments + receipts and customer logins for every Sold/Booked plot.
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
// Date range [from, to] (inclusive, YYYY-MM-DD) for the Paid tab filter. Weeks start on Monday.
function periodRange(period, from, to) {
  const now = new Date(), d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period === 'this-week') { const e = new Date(monday); e.setDate(monday.getDate() + 6); return [ymd(monday), ymd(e)]; }
  if (period === 'last-week') { const b = new Date(monday); b.setDate(monday.getDate() - 7); const e = new Date(monday); e.setDate(monday.getDate() - 1); return [ymd(b), ymd(e)]; }
  if (period === 'this-month') return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))];
  if (period === 'last-month') return [ymd(new Date(d.getFullYear(), d.getMonth() - 1, 1)), ymd(new Date(d.getFullYear(), d.getMonth(), 0))];
  if (period === 'custom') return [from || '0000-00-00', to || '9999-12-31'];
  return ['0000-00-00', '9999-12-31'];
}
const PERIODS = [['all', 'All dates'], ['custom', 'Datewise'], ['this-month', 'This month'], ['last-month', 'Last month'], ['this-week', 'This week'], ['last-week', 'Last week']];

export default function EmiPage({ pin }) {
  const [data, setData] = useState(null), [projects, setProjects] = useState([]), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [units, setUnits] = useState({});
  const [pageNo, setPageNo] = useState(1), [perPage, setPerPage] = useState(10);
  const [payer, setPayer] = useState('all'), [period, setPeriod] = useState('this-month'), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [tab, setTab] = useState('all'), [proj, setProj] = useState('all'), [q, setQ] = useState(''), [open, setOpen] = useState(null);
  const headers = { 'Content-Type': 'application/json', 'x-admin-pin': pin };
  const load = async () => {
    setErr('');
    try {
      const r = await fetch('/api/emi', { headers, cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Could not load EMI data (' + r.status + ').');
      setData(d);
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { load(); loadProjects().then(setProjects); }, []);
  const post = async body => {
    setBusy(true);
    try {
      const r = await fetch('/api/emi', { method: 'POST', headers, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Request failed (' + r.status + ').');
      await load(); return d;
    } finally { setBusy(false); }
  };

  // Unit numbers (as shown on the map) for every project in the list.
  useEffect(() => {
    if (!data || !projects.length) return;
    const ids = [...new Set([...data.bookings, ...data.plans].map(x => Number(x.project_id)))];
    ids.forEach(id => { const pr = projects.find(p => Number(p.id) === id); if (pr && !units[id]) loadLayout(pr.key).then(l => setUnits(u => ({ ...u, [id]: l.labels }))); });
  }, [data, projects]);

  // One row per Sold/Booked plot (booking), merged with its EMI plan.
  const rows = useMemo(() => {
    if (!data) return [];
    const plotById = new Map(data.plots.map(p => [String(p.id), p]));
    const planByPlot = new Map(data.plans.map(p => [p.project_id + ':' + p.plot_id, p]));
    const accByPhone = new Map(data.accounts.map(a => [a.phone, a]));
    const seen = new Set(), out = [];
    const add = (projectId, plotId, booking, plan) => {
      const k = projectId + ':' + plotId; if (seen.has(k)) return; seen.add(k);
      const pays = plan ? data.payments.filter(x => x.plan_id === plan.id) : [];
      const phone = String(plan?.phone || booking?.phone || '').replace(/\D/g, '').slice(-10);
      out.push({ k, projectId, plotId, booking, plan, pays, phone, name: plan?.customer_name || booking?.customer_name || '',
        plot: plotById.get(String(plotId)), unit: unitNo(units[Number(projectId)], plotById.get(String(plotId))?.plot_number), sch: plan ? schedule(plan, pays) : null, acc: accByPhone.get(phone) });
    };
    data.bookings.forEach(b => add(b.project_id, b.plot_id, b, planByPlot.get(b.project_id + ':' + b.plot_id)));
    data.plans.forEach(p => add(p.project_id, p.plot_id, null, p));
    return out;
  }, [data, units]);
  const in7 = (() => { const d = new Date(); d.setDate(d.getDate() + 7); return d.toISOString().slice(0, 10); })();
  const shown = rows.filter(r => (proj === 'all' || String(r.projectId) === proj)
    && (!q || [r.name, r.phone, r.unit].some(v => String(v || '').toLowerCase().includes(q.toLowerCase())))
    && (tab === 'all' || (tab === 'noplan' && !r.plan) || (tab === 'due' && r.sch && (r.sch.overdue.length || (r.sch.next && r.sch.next.due <= in7)))))
    .sort((a, b) => tab === 'due' ? String(a.sch?.next?.due || '9').localeCompare(String(b.sch?.next?.due || '9')) : 0);
  // Paid tab: one row per payment (receipt) in the chosen date range.
  const [pFrom, pTo] = periodRange(period, from, to);
  const paidRows = useMemo(() => {
    if (!data) return [];
    const rowByPlan = new Map(rows.filter(r => r.plan).map(r => [r.plan.id, r]));
    return data.payments.map(x => ({ x, r: rowByPlan.get(x.plan_id) })).filter(({ x, r }) => r
      && (payer === 'all' || r.k === payer)
      && String(x.paid_on) >= pFrom && String(x.paid_on) <= pTo
      && (proj === 'all' || String(r.projectId) === proj)
      && (!q || [r.name, r.phone, r.unit, x.receipt_no, x.reference].some(v => String(v || '').toLowerCase().includes(q.toLowerCase()))))
      .sort((a, b) => String(b.x.paid_on).localeCompare(String(a.x.paid_on)) || String(b.x.receipt_no).localeCompare(String(a.x.receipt_no)));
  }, [data, rows, pFrom, pTo, proj, q, payer]);
  // Customers who have paid at least once (for the Paid tab customer dropdown).
  const payers = useMemo(() => {
    if (!data) return [];
    const paidPlans = new Set(data.payments.map(x => x.plan_id));
    return rows.filter(r => r.plan && paidPlans.has(r.plan.id) && (proj === 'all' || String(r.projectId) === proj))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [data, rows, proj]);
  useEffect(() => { if (payer !== 'all' && !payers.some(r => r.k === payer)) setPayer('all'); }, [payers, payer]);
  const paidTotal = paidRows.reduce((s2, p) => s2 + Number(p.x.amount), 0);
  const list = tab === 'paid' ? paidRows : shown;
  useEffect(() => { setPageNo(1); }, [tab, proj, q, perPage, period, from, to, payer]);
  const pageCount = Math.max(1, Math.ceil(list.length / perPage)), curPage = Math.min(pageNo, pageCount);
  const pageRows = shown.slice((curPage - 1) * perPage, curPage * perPage);
  const pagePaid = paidRows.slice((curPage - 1) * perPage, curPage * perPage);
  const month = today().slice(0, 7);
  const stats = {
    plans: rows.filter(r => r.plan).length,
    month: data ? data.payments.filter(p => String(p.paid_on).startsWith(month)).reduce((s, p) => s + Number(p.amount), 0) : 0,
    overdue: rows.filter(r => r.sch?.overdue.length).length,
    overdueAmt: rows.reduce((s, r) => s + (r.sch?.overdueAmount || 0), 0),
    due7: rows.filter(r => r.sch?.next && !r.sch.overdue.length && r.sch.next.due <= in7).length,
  };
  const current = open && rows.find(r => r.k === open);

  return <div className="emi-page">
    {err && <div className="alert alert-error" role="alert">{err}</div>}
    <div className="emi-stats">
      <div><span>EMI plans</span><b>{stats.plans}</b></div>
      <div><span>Collected this month</span><b>{inr(stats.month)}</b></div>
      <div className={stats.overdue ? 'warn' : ''}><span>Overdue customers</span><b>{stats.overdue}</b><small>{inr(stats.overdueAmt)}</small></div>
      <div><span>Due in next 7 days</span><b>{stats.due7}</b></div>
    </div>
    <div className="emi-toolbar">
      <div className="emi-tabs" role="tablist">
        {[['all', 'All customers'], ['paid', 'Paid'], ['due', 'Due & overdue'], ['noplan', 'No EMI plan']].map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <select value={proj} onChange={e => setProj(e.target.value)} aria-label="Project">
        <option value="all">All projects</option>
        {projects.map(p => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
      </select>
      <input type="search" placeholder={tab === 'paid' ? 'Search name, mobile, unit or receipt' : 'Search name, mobile or unit'} value={q} onChange={e => setQ(e.target.value)} />
    </div>
    {tab === 'paid' && data && <div className="emi-paidbar">
      <select className="emi-payer" value={payer} onChange={e => setPayer(e.target.value)} aria-label="Paid customer">
        <option value="all">All paid customers ({payers.length})</option>
        {payers.map(r => <option key={r.k} value={r.k}>{(r.name || 'Customer') + ' · ' + projectName(projects, r.projectId) + ' · Unit ' + r.unit}</option>)}
      </select>
      <select value={period} onChange={e => setPeriod(e.target.value)} aria-label="Payment date">{PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {period === 'custom' && <><label>From <input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>To <input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></label></>}
      <span className="emi-range">{period === 'all' ? 'All payments' : period === 'custom' && !from && !to ? 'Pick a date range' : fmtDate(pFrom.startsWith('0000') ? '' : pFrom) + ' – ' + fmtDate(pTo.startsWith('9999') ? '' : pTo)}</span>
      <b className="emi-paidtotal">{inr(paidTotal)} <small>from {paidRows.length} payment{paidRows.length === 1 ? '' : 's'}</small></b>
    </div>}
    {!data && !err && <p className="emi-empty">Loading…</p>}
    {data && <div className="emi-table-wrap">{tab === 'paid' ? <table className="emi-table">
      <thead><tr><th>Date</th><th>Customer</th><th>Project · Unit</th><th>Amount</th><th>Mode · Ref</th><th>Receipt no.</th><th /></tr></thead>
      <tbody>
        {pagePaid.map(({ x, r }) => <tr key={x.id}>
          <td><b>{fmtDate(x.paid_on)}</b>{x.note ? <small>{x.note}</small> : null}</td>
          <td><b>{r.name || '—'}</b><small>{r.phone}</small></td>
          <td>{projectName(projects, r.projectId)}<small>Unit {r.unit}</small></td>
          <td><b>{inr(x.amount)}</b></td>
          <td>{x.mode}<small>{x.reference || '—'}</small></td>
          <td><small className="emi-rno">{x.receipt_no}</small></td>
          <td className="emi-rowbtns"><button className="emi-btn" onClick={() => openReceipt({ payment: x, plan: r.plan, plotNumber: r.unit, project: projectName(projects, r.projectId), summary: receiptSummary(r.plan, r.pays, x) })}>Receipt</button><button className="emi-btn" onClick={() => setOpen(r.k)}>Open</button></td>
        </tr>)}
        {!paidRows.length && <tr><td colSpan="7" className="emi-empty">No payments in this period.</td></tr>}
      </tbody>
    </table> : <table className="emi-table">
      <thead><tr><th>Customer</th><th>Project · Unit</th><th>EMI plan</th><th>Paid / Balance</th><th>Next due</th><th>Login</th><th /></tr></thead>
      <tbody>
        {pageRows.map(r => <tr key={r.k}>
          <td><b>{r.name || '—'}</b><small>{r.phone}</small></td>
          <td>{projectName(projects, r.projectId)}<small>Unit {r.unit}{r.booking ? ' · ' + r.booking.status : ''}</small></td>
          <td>{r.plan ? <>{inr(r.plan.emi_amount)} × {r.plan.months}<small>Total {inr(r.plan.total_amount)}</small></> : <span className="emi-muted">No plan</span>}</td>
          <td>{r.sch ? <>{inr(r.sch.paid)}<small>Bal {inr(r.sch.balance)}</small></> : '—'}</td>
          <td>{r.sch ? (r.sch.overdue.length ? <span className="emi-badge emi-bad">{r.sch.overdue.length} overdue</span> : r.sch.next ? <>{fmtDate(r.sch.next.due)}<small>{inr(r.sch.next.amount - r.sch.next.paid)}</small></> : <span className="emi-badge emi-ok">Completed</span>) : '—'}</td>
          <td>{r.acc ? <span className={'emi-badge ' + (r.acc.active ? 'emi-ok' : '')}>{r.acc.active ? 'Active' : 'Off'}</span> : <span className="emi-muted">—</span>}</td>
          <td><button className="emi-btn" onClick={() => setOpen(r.k)}>{r.plan ? 'Open' : 'Set EMI plan'}</button></td>
        </tr>)}
        {!shown.length && <tr><td colSpan="7" className="emi-empty">No customers here. Sold/Booked plots from the Bookings page show up here.</td></tr>}
      </tbody>
    </table>}
      <div className="booking-pagination emi-pagination">
        <div className="booking-pagination-summary">Showing {list.length ? (curPage - 1) * perPage + 1 : 0}–{Math.min(curPage * perPage, list.length)} of {list.length} {tab === 'paid' ? 'payments' : 'customers'}</div>
        <div className="booking-pagination-controls">
          <label>Items per page <select value={perPage} onChange={e => setPerPage(Number(e.target.value))}>{[5, 10, 20, 50, 100].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
          <button type="button" className="page-btn" onClick={() => setPageNo(1)} disabled={curPage <= 1}>First</button>
          <button type="button" className="page-btn" onClick={() => setPageNo(Math.max(1, curPage - 1))} disabled={curPage <= 1}>Previous</button>
          <span className="page-indicator">Page {curPage} of {pageCount}</span>
          <button type="button" className="page-btn" onClick={() => setPageNo(Math.min(pageCount, curPage + 1))} disabled={curPage >= pageCount}>Next</button>
          <button type="button" className="page-btn" onClick={() => setPageNo(pageCount)} disabled={curPage >= pageCount}>Last</button>
        </div>
      </div>
    </div>}
    {current && <EmiDrawer row={current} projects={projects} busy={busy} post={post} onClose={() => setOpen(null)} />}
  </div>;
}

function EmiDrawer({ row, projects, busy, post, onClose }) {
  const p = row.plan;
  const [f, setF] = useState(() => ({
    customer_name: p?.customer_name || row.name, phone: p?.phone || row.phone,
    total_amount: p?.total_amount || '', advance_amount: p?.advance_amount ?? '', emi_amount: p?.emi_amount || '', months: p?.months || 12,
    first_due: p?.first_due || today(), notes: p?.notes || '',
  }));
  const [pay, setPay] = useState({ amount: p?.emi_amount || '', paid_on: today(), mode: 'UPI', reference: '', note: '' });
  const [msg, setMsg] = useState(null), [login, setLogin] = useState(null), [editPlan, setEditPlan] = useState(!p);
  const proj = projectName(projects, row.projectId), plotNo = row.unit;
  const set = k => e => setF(v => ({ ...v, [k]: e.target.value }));
  // EMI is worked out from Total, Advance and Months: whole rupees each month,
  // the last instalment takes the few rupees left over.
  const emiCalc = (() => {
    const t = Number(f.total_amount) - Number(f.advance_amount || 0), m = Math.floor(Number(f.months));
    if (!(t > 0) || !(m > 0)) return null;
    const emi = Math.floor(t / m); return { emi, last: t - emi * (m - 1), balance: t, months: m };
  })();
  const run = async (fn, ok) => { setMsg(null); try { const d = await fn(); setMsg({ ok: true, t: typeof ok === 'function' ? ok(d) : ok }); return d; } catch (e) { setMsg({ ok: false, t: e.message }); } };
  const savePlan = () => run(() => (emiCalc ? post({ action: 'save-plan', project_id: row.projectId, plot_id: row.plotId, booking_id: row.booking?.id, ...f, emi_amount: emiCalc.emi }) : Promise.reject(new Error('Enter Total plot value, Advance (less than total) and Number of months.'))), 'EMI plan saved.').then(d => d && setEditPlan(false));
  const addPay = () => run(() => post({ action: 'add-payment', plan_id: p.id, ...pay }), d => 'Payment saved. Receipt ' + d.payment.receipt_no + '.').then(d => {
    if (!d) return;
    setPay(v => ({ ...v, amount: p?.emi_amount || '', reference: '', note: '' }));
    const all = [...row.pays, d.payment];
    openReceipt({ payment: d.payment, plan: p, plotNumber: plotNo, project: proj, summary: receiptSummary(p, all, d.payment) });
  });
  const portal = window.location.origin + '/customer';
  const makeLogin = () => run(() => post({ action: 'create-login', phone: f.phone, name: f.customer_name }), 'Login ready. Send it on WhatsApp now – the password is shown only once.').then(d => d && setLogin(d));
  const sch = row.sch;
  return <div className="emi-drawer-bg" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <aside className="emi-drawer" role="dialog" aria-label="EMI details">
      <header><div><h2>{row.name || 'Customer'}</h2><p>{proj} · Unit {plotNo} · {row.phone}</p></div><button className="emi-x" onClick={onClose} aria-label="Close">×</button></header>
      {msg && <div className={'emi-msg ' + (msg.ok ? 'ok' : 'bad')}>{msg.t}</div>}

      {sch && !editPlan && <section className="emi-sum">
        <div><span>Total</span><b>{inr(sch.total)}</b></div><div><span>Paid</span><b>{inr(sch.paid)}</b></div>
        <div><span>Balance</span><b>{inr(sch.balance)}</b></div>
        <div><span>Next due</span><b>{sch.next ? fmtDate(sch.next.due) : 'Completed'}</b></div>
        <button className="emi-link" onClick={() => setEditPlan(true)}>Edit plan</button>
      </section>}
      {sch && !editPlan && sch.advanceDue > 0 && <div className="emi-adv-note">
        <p><b>Advance {inr(sch.advance)} is not fully recorded.</b> Paid counts only recorded payments, and they go to the advance first. If the customer already paid the advance, record it here with the date it was received.</p>
        <button className="emi-btn" onClick={() => { setPay(v => ({ ...v, amount: String(sch.advance), note: 'Advance' })); setTimeout(() => document.getElementById('emi-pay-amount')?.focus(), 0); }}>Record advance {inr(sch.advance)}</button>
      </div>}

      {editPlan && <section className="emi-card"><h3>{p ? 'Edit EMI plan' : 'Set EMI plan'}</h3>
        <div className="emi-grid">
          <label>Customer name<input value={f.customer_name} onChange={set('customer_name')} /></label>
          <label>Mobile<input value={f.phone} onChange={set('phone')} inputMode="numeric" /></label>
          <label>Total plot value (₹)<input type="number" value={f.total_amount} onChange={set('total_amount')} /></label>
          <label>Advance / booking amount (₹)<input type="number" value={f.advance_amount} onChange={set('advance_amount')} /></label>
          <label>Number of months<input type="number" min="1" max="360" value={f.months} onChange={set('months')} /></label>
          <label><span>EMI per month (₹) <small className="emi-auto">auto</small></span><input className="emi-calc" readOnly tabIndex={-1} value={emiCalc ? inr(emiCalc.emi) : ''} placeholder="Fills automatically" />
            {emiCalc && <small className="emi-hint">{inr(emiCalc.balance)} ÷ {emiCalc.months} months{emiCalc.last !== emiCalc.emi ? ` · last EMI ${inr(emiCalc.last)}` : ''}</small>}</label>
          <label>First EMI due date<input type="date" value={f.first_due} onChange={set('first_due')} /></label>
          <label>Notes<input value={f.notes} onChange={set('notes')} /></label>
        </div>
        <div className="emi-actions"><button className="emi-btn primary" disabled={busy} onClick={savePlan}>Save plan</button>{p && <button className="emi-btn" onClick={() => setEditPlan(false)}>Cancel</button>}</div>
      </section>}

      {p && <section className="emi-card"><h3>Record payment</h3>
        <div className="emi-grid">
          <label>Amount (₹)<input id="emi-pay-amount" type="number" value={pay.amount} onChange={e => setPay(v => ({ ...v, amount: e.target.value }))} /></label>
          <label>Date<input type="date" value={pay.paid_on} onChange={e => setPay(v => ({ ...v, paid_on: e.target.value }))} /></label>
          <label>Mode<select value={pay.mode} onChange={e => setPay(v => ({ ...v, mode: e.target.value }))}>{['UPI', 'Cash', 'Bank', 'Cheque'].map(m => <option key={m}>{m}</option>)}</select></label>
          <label>UTR / reference<input value={pay.reference} onChange={e => setPay(v => ({ ...v, reference: e.target.value }))} /></label>
        </div>
        <div className="emi-actions"><button className="emi-btn primary" disabled={busy} onClick={addPay}>Save &amp; make receipt</button></div>
      </section>}

      {p && <section className="emi-card"><h3>Receipts</h3>
        {!row.pays.length && <p className="emi-muted">No payments yet.</p>}
        {row.pays.map(x => <div className="emi-pay" key={x.id}>
          <div><b>{inr(x.amount)}</b> · {fmtDate(x.paid_on)} · {x.mode}<small>{x.receipt_no}{x.reference ? ' · ' + x.reference : ''}</small></div>
          <div className="emi-pay-btns">
            <button className="emi-btn" onClick={() => openReceipt({ payment: x, plan: p, plotNumber: plotNo, project: proj, summary: receiptSummary(p, row.pays, x) })}>Receipt</button>
            <a className="emi-btn wa" target="_blank" rel="noreferrer" href={waLink(p.phone, `Dear ${p.customer_name}, we have received ${inr(x.amount)} on ${fmtDate(x.paid_on)} for ${proj} Unit ${plotNo}. Receipt no. ${x.receipt_no}. Download your receipt: ${portal}\n- Mary Ann Elite Properties`)}>WhatsApp</a>
            <button className="emi-btn ghost" onClick={() => { if (window.confirm('Delete this payment? Receipt ' + x.receipt_no + ' will be removed (the number is not reused).')) run(() => post({ action: 'delete-payment', id: x.id }), 'Payment deleted.'); }}>Delete</button>
          </div>
        </div>)}
      </section>}

      {sch && <section className="emi-card"><h3>EMI schedule</h3>
        {sch.advanceDue > 0 && <p className="emi-muted">Advance still due: {inr(sch.advanceDue)}</p>}
        <div className="emi-sched">{sch.rows.map(s => <div key={s.no} className={'s-' + s.status.replace(' ', '').toLowerCase()}><span>#{s.no}</span><span>{fmtDate(s.due)}</span><span>{inr(s.amount)}</span><span>{s.status}</span></div>)}</div>
        {sch.next && <a className="emi-btn wa" target="_blank" rel="noreferrer" href={waLink(p.phone, `Dear ${p.customer_name}, gentle reminder: your EMI of ${inr(sch.next.amount - sch.next.paid)} for ${proj} Unit ${plotNo} is due on ${fmtDate(sch.next.due)}.${sch.overdue.length ? ' Overdue amount: ' + inr(sch.overdueAmount) + '.' : ''} View your EMI details: ${portal}\n- Mary Ann Elite Properties`)}>Send reminder on WhatsApp</a>}
      </section>}

      <section className="emi-card"><h3>Customer login</h3>
        <p className="emi-muted">{row.acc ? 'Login active for ' + row.phone + (row.acc.last_login ? ' · last login ' + fmtDate(String(row.acc.last_login).slice(0, 10)) : ' · not used yet') : 'No login yet. The customer logs in at ' + portal + ' with mobile number + password.'}</p>
        {login && <div className="emi-login"><div>Mobile <b>{login.phone}</b> · Password <b>{login.password}</b></div>
          <a className="emi-btn wa" target="_blank" rel="noreferrer" href={waLink(login.phone, `Dear ${f.customer_name}, your Mary Ann Elite Properties customer login is ready.\nLink: ${portal}\nMobile: ${login.phone}\nPassword: ${login.password}\nYou can see your plot, EMI schedule and receipts there.`)}>Send login on WhatsApp</a></div>}
        <div className="emi-actions">
          <button className="emi-btn primary" disabled={busy || !f.phone} onClick={makeLogin}>{row.acc ? 'Reset password' : 'Create login'}</button>
          {row.acc && <button className="emi-btn ghost" disabled={busy} onClick={() => run(() => post({ action: 'set-active', phone: row.phone, active: !row.acc.active }), row.acc.active ? 'Login turned off.' : 'Login turned on.')}>{row.acc.active ? 'Turn off login' : 'Turn on login'}</button>}
        </div>
      </section>
      {p && !row.pays.length && <button className="emi-link danger" onClick={() => { if (window.confirm('Delete this EMI plan?')) run(() => post({ action: 'delete-plan', id: p.id }), 'Plan deleted.').then(d => d && onClose()); }}>Delete EMI plan</button>}
    </aside>
  </div>;
}
