import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import './Quotations.css';
import { blankQuote, quoteTotals, quoteProblems, plotValue, inr, sqft, areaFromDims, dimsLookRectangular, STATUSES, STATUS_LABEL, PAYMENT_LABEL } from './quoteCalc.js';
import { PHONE } from './config.js';

// Quotations for customers: dashboard, create / edit / revise, customer link, PDF and WhatsApp.
// Admin sees every quotation; an Employee sees only their own and their discounts wait for Admin approval.
const FACINGS = ['', 'East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West'];
const plusDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const fmtDate = s => (s ? new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const fmtTime = s => (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
export const quoteLink = row => window.location.origin + '/q/' + row.token;
export const whatsappLink = row => {
  const t = quoteTotals(row.data);
  const msg = 'Dear ' + row.customer_name + ',\n\nThank you for your interest in ' + (row.project_name || 'our project') + '.\n'
    + 'Quotation ' + row.quote_no + ': Plot ' + (row.data.plots || []).map(p => p.label).join(', ') + ' – ' + inr(t.total) + '.\n\n'
    + 'View your quotation, choose a payment option and book a site visit here:\n' + quoteLink(row) + '\n\nMary Ann Elite Properties';
  return 'https://wa.me/91' + row.phone + '?text=' + encodeURIComponent(msg);
};
const badge = s => 'qt-status qt-' + s.toLowerCase();

export default function QuotationsPage({ pin, employeeToken }) {
  const headers = { 'Content-Type': 'application/json', ...(employeeToken ? { 'x-employee-token': employeeToken } : { 'x-admin-pin': pin }) };
  const [data, setData] = useState(null), [err, setErr] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const [q, setQ] = useState(''), [st, setSt] = useState('all'), [edit, setEdit] = useState(null), [del, setDel] = useState(null), [info, setInfo] = useState(null);
  const admin = data?.role === 'admin';
  const load = async (quiet = false) => {
    if (!quiet) setErr('');
    try {
      const r = await fetch('/api/quotations', { headers, cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'Could not load quotations.');
      setData(j);
    } catch (e) { if (!quiet) setErr(e.message); setData(d => d || { quotations: [], customers: [], role: employeeToken ? 'employee' : 'admin' }); }
  };
  // Keep the list fresh without a page refresh: every 20 s while the tab is open, when it comes back, and
  // right away when the accepted pop-up sees a new acceptance.
  const loadRef = useRef(load); loadRef.current = load;
  useEffect(() => {
    load();
    const quiet = () => { if (!document.hidden) loadRef.current(true); };
    const t = setInterval(quiet, 20000);
    document.addEventListener('visibilitychange', quiet); window.addEventListener('focus', quiet); window.addEventListener('maep-quotes-changed', quiet);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', quiet); window.removeEventListener('focus', quiet); window.removeEventListener('maep-quotes-changed', quiet); };
  }, []);
  const post = async body => {
    setBusy(true); setErr(''); setNote('');
    try {
      const r = await fetch('/api/quotations', { method: 'POST', headers, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'Could not save.');
      await load(); return j;
    } catch (e) { setErr(e.message); return null; } finally { setBusy(false); }
  };
  const rows = data?.quotations || [];
  const stats = useMemo(() => ({
    total: rows.length,
    pending: rows.filter(r => ['Draft', 'Sent', 'Negotiation'].includes(r.status)).length,
    accepted: rows.filter(r => ['Accepted', 'Converted'].includes(r.status)).length,
    rejected: rows.filter(r => r.status === 'Rejected').length,
    approvals: rows.filter(r => r.discount_status === 'pending').length,
  }), [rows]);
  const shown = rows.filter(r => (st === 'all' || (st === 'approval' ? r.discount_status === 'pending' : r.status === st))
    && (!q.trim() || [r.quote_no, r.customer_name, r.phone, r.project_name, ...(r.data?.plots || []).map(p => p.label)].join(' ').toLowerCase().includes(q.trim().toLowerCase())));

  if (edit) return <QuoteEditor key={edit.id || 'new'} row={edit} admin={admin} customers={data?.customers || []} pin={pin} employeeToken={employeeToken} busy={busy} err={err}
    onCancel={() => { setEdit(null); setErr(''); }}
    onSave={async (d, opts) => { const j = await post({ action: 'save', id: edit.id || undefined, data: d, ...opts }); if (j) { setEdit(null); setInfo(j.quotation); setNote('Quotation ' + j.quotation.quote_no + ' saved.'); } }} />;

  const copy = async row => { try { await navigator.clipboard.writeText(quoteLink(row)); setNote('Customer link copied.'); } catch { window.prompt('Copy the customer link:', quoteLink(row)); } };
  const send = async row => {
    if (row.discount_status === 'pending') { setErr('The discount on ' + row.quote_no + ' is waiting for Admin approval.'); return; }
    window.open(whatsappLink(row), '_blank', 'noopener');
    if (row.status === 'Draft') await post({ action: 'status', id: row.id, status: 'Sent' });
  };
  return <div className="qt-page">
    <div className="page-intro"><div><h2>Quotation management</h2><p>Prepare quotations with plot + road area, share a live link or PDF, and see when customers open and accept them.</p></div>
      <button type="button" className="add-customer-btn" onClick={() => { setErr(''); setEdit({ data: blankQuote({ validTill: plusDays(15), contact: PHONE }) }); }}>New quotation +</button></div>
    {err && <p className="qt-msg qt-err" role="alert">{err}</p>}
    {note && <p className="qt-msg qt-ok" role="status">{note}</p>}
    <div className="qt-stats">
      {[['Total quotations', stats.total, 'all'], ['Pending', stats.pending, 'Sent'], ['Accepted', stats.accepted, 'Accepted'], ['Rejected', stats.rejected, 'Rejected']].map(([l, v, f]) =>
        <button type="button" key={l} className={'qt-stat' + (st === f ? ' on' : '')} onClick={() => setSt(f)}><span>{l}</span><strong>{v}</strong></button>)}
      {admin && stats.approvals > 0 && <button type="button" className={'qt-stat warn' + (st === 'approval' ? ' on' : '')} onClick={() => setSt('approval')}><span>Discount approvals</span><strong>{stats.approvals}</strong></button>}
    </div>
    <section className="table-card">
      <div className="table-toolbar">
        <label className="search-field"><span>⌕</span><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search quotation no, customer, mobile, plot" /></label>
        <select className="filter-select" value={st} onChange={e => setSt(e.target.value)} aria-label="Status filter">
          <option value="all">All statuses</option>{STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}<option value="approval">Discount waiting approval</option>
        </select>
      </div>
      <div className="table-wrap"><table className="data-table qt-table">
        <thead><tr><th>Quotation</th><th>Customer</th><th>Project / plots</th><th>Total</th><th>Status</th><th>Customer</th><th>Actions</th></tr></thead>
        <tbody>
          {!data && <tr><td colSpan="7" className="table-state">Loading…</td></tr>}
          {data && !shown.length && <tr><td colSpan="7" className="empty-cell">{rows.length ? 'No quotation matches.' : 'No quotations yet. Click “New quotation +”.'}</td></tr>}
          {shown.map(r => <tr key={r.id}>
            <td><strong>{r.quote_no}</strong>{r.revision > 1 && <small className="qt-rev">Rev {r.revision}</small>}<small>{fmtDate(r.created_at)}{admin && r.created_by !== 'admin' ? ' · ' + r.created_by : ''}</small></td>
            <td><strong>{r.customer_name}</strong><small>{r.phone}</small></td>
            <td>{r.project_name}<small>Plot {(r.data?.plots || []).map(p => p.label).join(', ')}</small></td>
            <td><strong>{inr(r.total_amount)}</strong>{Number(r.discount_amount) > 0 && <small className={r.discount_status === 'pending' ? 'qt-warn' : ''}>Discount {inr(r.discount_amount)}{r.discount_status === 'pending' ? ' · waiting approval' : ''}</small>}</td>
            <td><select className={badge(r.status)} value={r.status} disabled={busy} onChange={e => post({ action: 'status', id: r.id, status: e.target.value })} aria-label={'Status of ' + r.quote_no}>
              {STATUSES.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></td>
            <td>{r.view_count ? <span className="qt-seen">👁 {r.view_count}× · {fmtTime(r.viewed_at)}</span> : <small>Not opened</small>}
              {r.customer_response?.accepted && <small className="qt-good">✅ Accepted {fmtTime(r.customer_response.accepted.at)}</small>}
              {r.customer_response?.siteVisit && <small>📅 Site visit {fmtDate(r.customer_response.siteVisit.date)}</small>}
              {r.customer_response?.emiRequest && <small>💰 Asked for EMI details</small>}</td>
            <td><div className="qt-actions">
              <button type="button" className="edit-btn" onClick={() => { setErr(''); setEdit(r); }}>Edit</button>
              <button type="button" className="qt-btn wa" onClick={() => send(r)} title="Send on WhatsApp">WhatsApp</button>
              <button type="button" className="qt-btn" onClick={() => copy(r)}>Copy link</button>
              <a className="qt-btn" href={'/q/' + r.token + '?preview=1'} target="_blank" rel="noopener">View</a>
              <a className="qt-btn" href={'/q/' + r.token + '?print=1&preview=1'} target="_blank" rel="noopener">PDF</a>
              <button type="button" className="qt-btn" disabled={busy} onClick={async () => { const j = await post({ action: 'duplicate', id: r.id }); if (j) setNote('Copied as ' + j.quotation.quote_no + '.'); }}>Duplicate</button>
              <button type="button" className="qt-btn" onClick={() => setInfo(r)}>History</button>
              {admin && r.discount_status === 'pending' && <button type="button" className="qt-btn ok" disabled={busy} onClick={() => post({ action: 'approve-discount', id: r.id })}>Approve discount</button>}
              {admin && <button type="button" className="delete-btn" onClick={() => setDel(r)}>Delete</button>}
            </div></td>
          </tr>)}
        </tbody>
      </table></div>
      <div className="table-footer">Showing {shown.length} of {rows.length} quotations{!admin && data ? ' (your quotations)' : ''}</div>
    </section>
    {del && <div className="edit-overlay confirm-overlay" role="presentation"><section className="confirm-modal" role="alertdialog" aria-modal="true"><div className="confirm-icon">!</div><p className="eyebrow">CONFIRM ACTION</p><h2>Delete quotation?</h2><p>Delete <strong>{del.quote_no}</strong> for {del.customer_name}? The customer link will stop working. This cannot be undone.</p>
      <div className="modal-actions"><button type="button" className="cancel-btn" onClick={() => setDel(null)} disabled={busy}>Cancel</button><button type="button" className="confirm-delete-btn" disabled={busy} onClick={async () => { const j = await post({ action: 'delete', id: del.id }); if (j) { setDel(null); setNote('Quotation deleted.'); } }}>{busy ? 'Deleting…' : 'Yes, delete'}</button></div></section></div>}
    {info && <QuoteInfo row={rows.find(x => x.id === info.id) || info} onClose={() => setInfo(null)} onSend={send} onCopy={copy} />}
  </div>;
}

function QuoteInfo({ row, onClose, onSend, onCopy }) {
  const res = row.customer_response || {};
  const items = [...(row.history || []).map(h => ({ at: h.at, text: (h.event || ('revision ' + h.revision + ' saved')) + (h.by ? ' · ' + h.by : '') })),
    ...(res.events || []).map(e => ({ at: e.at, text: 'Customer: ' + e.event }))].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return <div className="edit-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><section className="edit-modal qt-info" role="dialog" aria-modal="true">
    <button type="button" className="modal-close" onClick={onClose}>×</button>
    <p className="eyebrow">QUOTATION {row.quote_no}</p><h2>{row.customer_name}</h2>
    <p className="modal-copy">{row.project_name} · Plot {(row.data?.plots || []).map(p => p.label).join(', ')} · {inr(row.total_amount)}</p>
    <div className="qt-info-actions"><button type="button" className="qt-btn wa" onClick={() => onSend(row)}>Send on WhatsApp</button><button type="button" className="qt-btn" onClick={() => onCopy(row)}>Copy customer link</button><a className="qt-btn" href={'/q/' + row.token + '?print=1&preview=1'} target="_blank" rel="noopener">Download PDF</a></div>
    {res.plots?.length > 0 && <p className="qt-small">Customer picked plot {res.plots.map(id => (row.data.plots.find(p => String(p.id) === id) || {}).label || id).join(', ')} · {PAYMENT_LABEL(res.payment || 0)}</p>}
    <ul className="qt-history">{items.map((h, i) => <li key={i}><span>{fmtTime(h.at)}</span>{h.text}</li>)}{!items.length && <li>No history yet.</li>}</ul>
  </section></div>;
}

function Num({ label, value, onChange, hint, step = 'any' }) {
  return <label className="qt-field">{label}<input type="number" min="0" step={step} inputMode="decimal" value={value === 0 ? '' : value} placeholder="0" onChange={e => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />{hint && <small>{hint}</small>}</label>;
}
function Txt({ label, value, onChange, ...rest }) {
  return <label className="qt-field">{label}<input value={value || ''} onChange={e => onChange(e.target.value)} {...rest} /></label>;
}

function QuoteEditor({ row, admin, customers, pin, employeeToken, busy, err, onCancel, onSave }) {
  const [d, setD] = useState(() => JSON.parse(JSON.stringify(row.data)));
  const [projects, setProjects] = useState([]), [plots, setPlots] = useState(null), [plotErr, setPlotErr] = useState(''), [find, setFind] = useState(''), [tried, setTried] = useState(false);
  const set = (path, v) => setD(o => { const n = JSON.parse(JSON.stringify(o)); const k = path.split('.'); let t = n; k.slice(0, -1).forEach(x => { t = t[x] = t[x] || {}; }); t[k[k.length - 1]] = v; return n; });
  const mod = useMemo(() => import('./quotePlots.js'), []);
  useEffect(() => { mod.then(m => m.listProjects()).then(setProjects).catch(() => setProjects([])); }, [mod]);
  useEffect(() => {
    if (!d.project.key) { setPlots(null); return; }
    let stop = false; setPlots(null); setPlotErr('');
    mod.then(m => m.loadProjectPlots(d.project.key, { pin, employeeToken })).then(r => {
      if (stop) return;
      setPlots(r.plots);
      setD(o => ({ ...o, project: { ...o.project, name: o.project.name || r.project.name }, plotRate: o.plotRate || r.rate || 0 }));
    }).catch(e => { if (!stop) setPlotErr(e.message || 'Could not load the plots.'); });
    return () => { stop = true; };
  }, [d.project.key]);
  const t = quoteTotals(d), problems = quoteProblems(d);
  const chosen = new Set(d.plots.map(p => String(p.id)));
  const list = (plots || []).filter(p => !chosen.has(p.id) && (!find.trim() || p.label.toLowerCase().includes(find.trim().toLowerCase()))).slice(0, 60);
  const addPlot = p => setD(o => ({ ...o, plots: [...o.plots, { id: p.id, label: p.label, area: p.area, road: 0, facing: '', dims: { ...p.dims } }] }));
  const setPlot = (i, k, v) => setD(o => { const n = { ...o, plots: o.plots.map(x => ({ ...x, dims: { ...x.dims } })) }; if (k.startsWith('dims.')) n.plots[i].dims[k.slice(5)] = v; else n.plots[i][k] = v; return n; });
  const pickCustomer = v => { const c = customers.find(x => x.phone === v.replace(/\D/g, '').slice(-10) || x.name.toLowerCase() === v.toLowerCase()); if (c) setD(o => ({ ...o, customer: { ...o.customer, name: c.name, phone: c.phone } })); };
  const save = opts => { setTried(true); if (!problems.length) onSave(d, opts); };
  const emiOn = m => d.emiMonths.includes(m);
  return <div className="qt-editor">
    <div className="page-intro"><div><h2>{row.id ? 'Edit quotation ' + row.quote_no + (row.revision > 1 ? ' (Rev ' + row.revision + ')' : '') : 'New quotation'}</h2><p>Fill the details; the totals update as you type.</p></div>
      <button type="button" className="cancel-btn" onClick={onCancel}>← Back to quotations</button></div>
    {err && <p className="qt-msg qt-err" role="alert">{err}</p>}
    {tried && problems.length > 0 && <ul className="qt-msg qt-err">{problems.map(p => <li key={p}>{p}</li>)}</ul>}
    <div className="qt-grid">
      <div className="qt-form">
        <section className="qt-card"><h3>Customer</h3>
          <div className="qt-row">
            <label className="qt-field">Customer name<input list="qt-customers" value={d.customer.name} onChange={e => { set('customer.name', e.target.value); pickCustomer(e.target.value); }} placeholder="Type or pick from Bookings" /></label>
            <label className="qt-field">Mobile number<input list="qt-phones" inputMode="tel" value={d.customer.phone} onChange={e => { set('customer.phone', e.target.value); pickCustomer(e.target.value); }} placeholder="10-digit mobile" /></label>
          </div>
          <datalist id="qt-customers">{customers.slice(0, 500).map(c => <option key={c.phone} value={c.name}>{c.phone}</option>)}</datalist>
          <datalist id="qt-phones">{customers.slice(0, 500).map(c => <option key={c.phone} value={c.phone}>{c.name}</option>)}</datalist>
          <Txt label="Address" value={d.customer.address} onChange={v => set('customer.address', v)} placeholder="Optional" />
        </section>
        <section className="qt-card"><h3>Project</h3>
          <div className="qt-row">
            <label className="qt-field">Project<select value={d.project.key} onChange={e => { const p = projects.find(x => x.key === e.target.value); setD(o => ({ ...o, plots: [], project: { ...o.project, key: e.target.value, name: p?.name || '' } })); }}>
              <option value="">Choose project…</option>{projects.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
            <Txt label="Location / village" value={d.project.location} onChange={v => set('project.location', v)} placeholder="e.g. Kallikudi, Madurai" />
          </div>
          <div className="qt-row three">
            <Txt label="Survey number" value={d.project.survey} onChange={v => set('project.survey', v)} />
            <Txt label="DTCP / RERA approval no." value={d.project.approval} onChange={v => set('project.approval', v)} />
            <Txt label="Road width" value={d.project.roadWidth} onChange={v => set('project.roadWidth', v)} placeholder="e.g. 20 ft" />
          </div>
        </section>
        <section className="qt-card"><h3>Plots <small>{d.plots.length ? d.plots.length + ' added' : 'add one or more'}</small></h3>
          {d.plots.length > 0 && <div className="table-wrap"><table className="qt-plots">
            <thead><tr><th>Plot</th><th>Plot area (Sq.ft)</th><th>Road area (Sq.ft)</th><th>Facing</th><th>N</th><th>S</th><th>E</th><th>W</th><th>Value</th><th /></tr></thead>
            <tbody>{d.plots.map((p, i) => <tr key={p.id}>
              <td><strong>{p.label}</strong>{(() => { const da = dimsLookRectangular(p.dims) ? areaFromDims(p.dims) : 0; return da > 0 && Math.abs(da - (+p.area || 0)) > Math.max(5, da * 0.03)
                ? <button type="button" className="qt-check" title="Area from the N/S/E/W dimensions" onClick={() => setPlot(i, 'area', da)}>Dims ≈ {Math.round(da)} sq.ft · use</button> : null; })()}</td>
              <td><input type="number" min="0" step="any" value={p.area || ''} onChange={e => setPlot(i, 'area', Number(e.target.value))} aria-label={'Plot ' + p.label + ' area'} /></td>
              <td><input type="number" min="0" step="any" value={p.road || ''} placeholder="0" onChange={e => setPlot(i, 'road', Number(e.target.value))} aria-label={'Plot ' + p.label + ' road area'} /></td>
              <td><select value={p.facing} onChange={e => setPlot(i, 'facing', e.target.value)} aria-label={'Plot ' + p.label + ' facing'}>{FACINGS.map(f => <option key={f} value={f}>{f || '—'}</option>)}</select></td>
              {['n', 's', 'e', 'w'].map(k => <td key={k}><input className="qt-dim" value={p.dims?.[k] || ''} onChange={e => setPlot(i, 'dims.' + k, e.target.value)} aria-label={'Plot ' + p.label + ' ' + k.toUpperCase()} /></td>)}
              <td className="qt-val">{inr(plotValue(d, p).total)}</td>
              <td><button type="button" className="qt-x" onClick={() => setD(o => ({ ...o, plots: o.plots.filter((_, j) => j !== i) }))} aria-label={'Remove plot ' + p.label}>×</button></td>
            </tr>)}</tbody></table></div>}
          {!d.project.key ? <p className="qt-small">Choose the project to see its plots.</p>
            : plotErr ? <p className="qt-msg qt-err">{plotErr}</p>
            : !plots ? <p className="qt-small">Loading plots…</p>
            : <div className="qt-picker">
              <label className="search-field"><span>⌕</span><input value={find} onChange={e => setFind(e.target.value)} placeholder="Find plot number" aria-label="Find plot number" /></label>
              <div className="qt-chips">{list.map(p => <button type="button" key={p.id} className={'qt-chip s-' + p.status.toLowerCase()} onClick={() => addPlot(p)} title={p.status + ' · ' + sqft(p.area)}>
                <b>{p.label}</b><span>{p.area ? Math.round(p.area) + ' sq.ft' : 'no area'}{p.fromDims ? '*' : ''}</span>{p.status !== 'Available' && <em>{p.status}</em>}</button>)}
                {!list.length && <span className="qt-small">No plot matches.</span>}</div>
              {(plots || []).some(p => p.fromDims) && <p className="qt-small">* No Sq.ft on the map for this plot: area worked out from its N/S/E/W dimensions. Please check it.</p>}
            </div>}
        </section>
        <section className="qt-card"><h3>Rates &amp; charges</h3>
          <div className="qt-row three">
            <Num label="Plot rate / Sq.ft (₹)" value={d.plotRate} onChange={v => set('plotRate', v)} />
            <label className="qt-field">Road<select value={d.roadFree ? 'free' : 'paid'} onChange={e => set('roadFree', e.target.value === 'free')}><option value="free">Road free</option><option value="paid">Road charged</option></select></label>
            {!d.roadFree && <Num label="Road rate / Sq.ft (₹)" value={d.roadRate} onChange={v => set('roadRate', v)} />}
          </div>
          <div className="qt-row four">
            <Num label="Registration (₹)" value={d.charges.registration} onChange={v => set('charges.registration', v)} />
            <Num label="Documentation (₹)" value={d.charges.documentation} onChange={v => set('charges.documentation', v)} />
            <Num label="Development (₹)" value={d.charges.development} onChange={v => set('charges.development', v)} />
            <Num label="Other charges (₹)" value={d.charges.other} onChange={v => set('charges.other', v)} />
          </div>
          <div className="qt-row three">
            <Num label="Discount (₹)" value={d.discount} onChange={v => set('discount', v)} hint={!admin && d.discount > 0 ? 'Needs Admin approval before it can be sent.' : ''} />
            <Num label="Booking advance (₹)" value={d.advance} onChange={v => set('advance', v)} />
            <Txt label="Valid till" type="date" value={d.validTill} onChange={v => set('validTill', v)} />
          </div>
          <div className="qt-field">Payment options for the customer
            <div className="qt-checks"><label><input type="checkbox" checked disabled /> Full payment</label>
              {[3, 6, 12, 24].map(m => <label key={m}><input type="checkbox" checked={emiOn(m)} onChange={e => set('emiMonths', (e.target.checked ? [...d.emiMonths, m] : d.emiMonths.filter(x => x !== m)).sort((a, b) => a - b))} /> {m} months EMI</label>)}</div></div>
        </section>
        <section className="qt-card"><h3>Links on the customer page &amp; PDF</h3>
          <div className="qt-row">
            <Txt label="📍 Google Maps location" value={d.links.map} onChange={v => set('links.map', v)} placeholder="https://maps.app.goo.gl/…" />
            <Txt label="🎬 Site video" value={d.links.video} onChange={v => set('links.video', v)} placeholder="https://…" />
          </div>
          <div className="qt-row">
            <Txt label="🗺️ Approved layout plan" value={d.links.layout} onChange={v => set('links.layout', v)} placeholder={'Empty = this project\u2019s plot map'} />
            <Txt label="📷 Site photos" value={d.links.photos} onChange={v => set('links.photos', v)} placeholder="https://…" />
          </div>
          <div className="qt-row">
            <Txt label="📞 Contact number" value={d.contact} onChange={v => set('contact', v)} />
            <label className="qt-field">Note to the customer<textarea rows="2" value={d.notes} onChange={e => set('notes', e.target.value)} placeholder="Optional (shown on the quotation)" /></label>
          </div>
        </section>
      </div>
      <aside className="qt-summary">
        <h3>Summary</h3>
        <dl>
          <dt>Plots</dt><dd>{t.count}</dd>
          <dt>Plot area</dt><dd>{sqft(t.plotArea)}</dd>
          <dt>Road area</dt><dd>{sqft(t.roadArea)}</dd>
          <dt>Total area</dt><dd><b>{sqft(t.totalArea)}</b><small>{t.cents} cents · {t.acres} acre</small></dd>
          <dt>Land value</dt><dd>{inr(t.landValue)}</dd>
          <dt>Road charges</dt><dd>{d.roadFree ? 'Road free' : inr(t.roadValue)}</dd>
          <dt>Registration &amp; other</dt><dd>{inr(t.charges)}</dd>
          <dt>Discount</dt><dd>− {inr(t.discount)}</dd>
          <dt className="big">Total quotation</dt><dd className="big">{inr(t.total)}</dd>
          <dt>Booking advance</dt><dd>{inr(t.advance)}</dd>
          <dt>Balance</dt><dd><b>{inr(t.balance)}</b></dd>
          {t.emi.map(e => <Fragment key={e.months}><dt>{e.months} months EMI</dt><dd>{inr(e.amount)} / month</dd></Fragment>)}
        </dl>
        <div className="qt-save">
          <button type="button" className="primary-btn" disabled={busy} onClick={() => save({})}>{busy ? 'Saving…' : row.id ? 'Save changes' : 'Save quotation'}</button>
          {row.id && <button type="button" className="cancel-btn" disabled={busy} onClick={() => save({ revise: true })} title="Keeps the old version in History">Save as new revision</button>}
          <button type="button" className="cancel-btn" onClick={onCancel}>Cancel</button>
        </div>
      </aside>
    </div>
  </div>;
}
