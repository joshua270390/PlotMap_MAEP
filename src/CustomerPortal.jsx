import { useEffect, useState } from 'react';
import './CustomerPortal.css';
import { loadProjects, projectName, schedule, inr, fmtDate, openReceipt, receiptSummary } from './emi.js';

// Map geometry per built-in project (loaded only when needed).
const GEO = {
  velavan_nagar: () => import('./data.js'), saraswathi_garden: () => import('./saraswathiGeometry.js'),
  shanmuga_avenue: () => import('./shanmugaGeometry.js'), meenakshi_garden_phase1: () => import('./meenakshiPhase1Geometry.js'),
  meenakshi_garden_phase2: () => import('./meenakshiPhase2Geometry.js'), grace_city: () => import('./graceCityGeometry.js'),
  sivagangai_farm_land: () => import('./sivagangaiFarmGeometry.js'), poonchuthi_farm_land: () => import('./poonchuthiFarmGeometry.js'),
};
const KEY = 'maep_customer_token';

export default function CustomerPortal() {
  const [token, setToken] = useState(() => window.localStorage.getItem(KEY) || '');
  const [me, setMe] = useState(null), [err, setErr] = useState(''), [projects, setProjects] = useState([]);
  useEffect(() => { document.title = 'My Plot | Mary Ann Elite Properties'; loadProjects().then(setProjects); }, []);
  useEffect(() => {
    if (!token) return;
    fetch('/api/customer', { headers: { 'x-customer-token': token }, cache: 'no-store' })
      .then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok || !d.ok) throw new Error(d.error || 'Please log in again.'); setMe(d); })
      .catch(e => { setErr(e.message); window.localStorage.removeItem(KEY); setToken(''); });
  }, [token]);
  const logout = () => { window.localStorage.removeItem(KEY); setToken(''); setMe(null); };
  if (!token) return <Login onLogin={t => { setErr(''); window.localStorage.setItem(KEY, t); setToken(t); }} note={err} />;
  if (!me) return <div className="cp-shell"><p className="cp-loading">Loading your plots…</p></div>;
  return <div className="cp-shell">
    <header className="cp-top"><img src="/mary-ann-logo.svg" alt="Mary Ann Elite Properties" /><div><b>Hello, {me.name || 'Customer'}</b><small>{me.phone}</small></div><button onClick={logout}>Log out</button></header>
    {!me.items.length && <div className="cp-card"><p>No plots are linked to this mobile number yet. Please call us: 88382 86576 · 96762 22700.</p></div>}
    {me.items.map(item => <PlotCard key={item.project_id + ':' + item.plot_id} item={item} projects={projects} />)}
    <ChangePassword token={token} />
    <footer className="cp-foot">Mary Ann Elite Properties · Turning Dreams into Reality · <a href="tel:+918838286576">88382 86576</a> · <a href="tel:+919676222700">96762 22700</a></footer>
  </div>;
}

function Login({ onLogin, note }) {
  const [phone, setPhone] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState(note || ''), [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await fetch('/api/customer?action=login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, password }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Login failed.');
      onLogin(d.token);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };
  return <div className="cp-login-wrap"><form className="cp-login" onSubmit={submit}>
    <img src="/mary-ann-logo.svg" alt="Mary Ann Elite Properties" />
    <h1>Customer Login</h1><p>See your plot, EMI schedule and receipts.</p>
    <label>Mobile number<input inputMode="numeric" autoComplete="username" value={phone} onChange={e => setPhone(e.target.value)} placeholder="10-digit mobile number" /></label>
    <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
    {err && <div className="cp-err">{err}</div>}
    <button disabled={busy}>{busy ? 'Signing in…' : 'Log in'}</button>
    <small>Don't have a password? Call <a href="tel:+918838286576">88382 86576</a> and we'll send it on WhatsApp.</small>
  </form></div>;
}

function PlotCard({ item, projects }) {
  const proj = projects.find(p => Number(p.id) === Number(item.project_id));
  const name = projectName(projects, item.project_id), plotNo = item.plot?.plot_number ?? '';
  const sch = item.id ? schedule(item, item.payments) : null;
  const [showAll, setShowAll] = useState(false);
  return <section className="cp-card">
    <div className="cp-head"><div><span>{name}</span><h2>Plot {plotNo}</h2></div><span className={'cp-status ' + String(item.plot?.status || item.status || '').toLowerCase()}>{item.plot?.status || item.status}</span></div>
    <MiniMap project={proj} plotNumber={plotNo} />
    {proj?.route && <a className="cp-maplink" href={proj.route + '/layout'}>Open full layout map →</a>}
    {!sch && <p className="cp-muted">EMI details will appear here once they are set up.</p>}
    {sch && <>
      <div className="cp-sum">
        <div><span>Total</span><b>{inr(sch.total)}</b></div><div><span>Paid</span><b>{inr(sch.paid)}</b></div>
        <div><span>Balance</span><b>{inr(sch.balance)}</b></div>
        <div className={sch.overdue.length ? 'bad' : ''}><span>{sch.overdue.length ? 'Overdue' : 'Next EMI'}</span><b>{sch.overdue.length ? inr(sch.overdueAmount) : sch.next ? fmtDate(sch.next.due) : 'Completed'}</b></div>
      </div>
      <div className="cp-bar"><i style={{ width: Math.min(100, sch.paid / sch.total * 100) + '%' }} /></div>
      <h3>EMI schedule</h3>
      <div className="cp-sched">{(showAll ? sch.rows : sch.rows.filter(r => r.status !== 'Paid').slice(0, 6)).map(r => <div key={r.no} className={'s-' + r.status.replace(' ', '').toLowerCase()}><span>#{r.no}</span><span>{fmtDate(r.due)}</span><span>{inr(r.amount)}</span><span>{r.status}</span></div>)}</div>
      {sch.rows.length > 6 && <button className="cp-link" onClick={() => setShowAll(v => !v)}>{showAll ? 'Show fewer' : 'Show full schedule (' + sch.rows.length + ')'}</button>}
      <h3>Receipts</h3>
      {!item.payments.length && <p className="cp-muted">No payments yet.</p>}
      {[...item.payments].reverse().map(x => <div className="cp-pay" key={x.id}>
        <div><b>{inr(x.amount)}</b> · {fmtDate(x.paid_on)} · {x.mode}<small>{x.receipt_no}</small></div>
        <button onClick={() => openReceipt({ payment: x, plan: item, plotNumber: plotNo, project: name, summary: receiptSummary(item, item.payments, x) })}>Download</button>
      </div>)}
    </>}
  </section>;
}

// Small layout map with the customer's plot highlighted.
function MiniMap({ project, plotNumber }) {
  const [geo, setGeo] = useState(null);
  useEffect(() => {
    let off = false;
    if (!project) return;
    if (GEO[project.key]) GEO[project.key]().then(m => !off && setGeo({ P: m.P, G: m.G, bounds: m.bounds || { x: 369, y: 160, width: 2501, height: 3012 }, plotLabels: m.plotLabels || {} }));
    else fetch('/api/projects', { cache: 'no-store' }).then(r => r.json()).then(d => { const p = (d.projects || []).find(x => x.slug === project.key); if (!off && p?.geometry?.P) setGeo({ ...p.geometry, plotLabels: p.geometry.plotLabels || {} }); }).catch(() => {});
    return () => { off = true; };
  }, [project?.key]);
  if (!geo) return <div className="cp-map cp-map-empty" />;
  const want = String(plotNumber).trim().toLowerCase();
  const mine = geo.P.find(r => String(r[0]).toLowerCase() === want || String(geo.plotLabels[r[0]] ?? '').toLowerCase() === want);
  const b = geo.bounds;
  return <svg className="cp-map" viewBox={`${b.x} ${b.y} ${b.width} ${b.height}`} role="img" aria-label={'Layout map with plot ' + plotNumber + ' highlighted'}>
    {(geo.G?.base || []).map((d, i) => <path key={'r' + i} d={d} className="cp-road" />)}
    {(geo.G?.park || []).map((d, i) => <path key={'k' + i} d={d} className="cp-park" />)}
    {geo.P.map(r => <polygon key={r[0]} points={r[3]} className={r === mine ? 'cp-mine' : 'cp-plot'} />)}
    {mine && <g><circle cx={mine[1]} cy={mine[2]} r={Math.max(b.width, b.height) * 0.035} className="cp-pulse" /><text x={mine[1]} y={mine[2]} className="cp-mine-label" fontSize={Math.max(b.width, b.height) * 0.03}>{plotNumber}</text></g>}
  </svg>;
}

function ChangePassword({ token }) {
  const [open, setOpen] = useState(false), [o, setO] = useState(''), [n, setN] = useState(''), [m, setM] = useState(null);
  const save = async e => {
    e.preventDefault(); setM(null);
    const r = await fetch('/api/customer?action=change-password', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-customer-token': token }, body: JSON.stringify({ old_password: o, new_password: n }) });
    const d = await r.json().catch(() => ({}));
    setM(r.ok && d.ok ? { ok: true, t: 'Password changed.' } : { ok: false, t: d.error || 'Could not change the password.' });
    if (r.ok && d.ok) { setO(''); setN(''); }
  };
  if (!open) return <button className="cp-link center" onClick={() => setOpen(true)}>Change password</button>;
  return <form className="cp-card cp-pw" onSubmit={save}><h3>Change password</h3>
    <label>Current password<input type="password" value={o} onChange={e => setO(e.target.value)} /></label>
    <label>New password<input type="password" value={n} onChange={e => setN(e.target.value)} /></label>
    {m && <div className={m.ok ? 'cp-ok' : 'cp-err'}>{m.t}</div>}
    <button>Save</button></form>;
}
