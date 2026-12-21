import { useEffect, useRef, useState } from 'react';
import { inr, PAYMENT_LABEL, quoteTotals } from './quoteCalc.js';

// Dashboard-wide: when a customer accepts a quotation, show a pop-up in the middle of the page.
// Checks every 20 seconds (and when the tab comes back). Each acceptance pops up once per browser;
// the first check on a new browser only remembers what is already accepted.
const KEY = 'maep_quote_accept_seen';
const readSeen = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const writeSeen = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
const when = s => (s ? new Date(s).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export default function QuoteAcceptWatcher({ pin, employeeToken, onAccepted }) {
  const [queue, setQueue] = useState([]);
  const auth = useRef({ pin, employeeToken }); auth.current = { pin, employeeToken };
  const cb = useRef(onAccepted); cb.current = onAccepted;
  useEffect(() => {
    let stop = false, busy = false;
    const check = async () => {
      if (stop || busy || document.hidden) return; busy = true;
      try {
        const a = auth.current, headers = a.employeeToken ? { 'x-employee-token': a.employeeToken } : { 'x-admin-pin': a.pin };
        const r = await fetch('/api/quotations?view=accepted', { headers, cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (stop || !r.ok || !j.ok) return;
        const seen = readSeen(), list = j.accepted || [];
        const key = q => q.id + '@' + q.accepted_at;
        if (!seen) { writeSeen(list.map(key)); return; }
        const fresh = list.filter(q => !seen.includes(key(q)));
        if (!fresh.length) return;
        writeSeen([...list.map(key), ...seen].slice(0, 200));
        setQueue(old => [...old, ...fresh.filter(f => !old.some(o => key(o) === key(f))).reverse()]);
        cb.current && cb.current();
      } catch { /* offline: try again next round */ } finally { busy = false; }
    };
    check();
    const t = setInterval(check, 20000);
    const onShow = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onShow); window.addEventListener('focus', onShow);
    return () => { stop = true; clearInterval(t); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('focus', onShow); };
  }, []);
  const q = queue[0];
  if (!q) return null;
  const res = q.customer_response || {}, acc = res.accepted || {};
  const plots = (acc.plots?.length ? acc.plots : (q.data?.plots || []).map(p => String(p.id)))
    .map(id => ((q.data?.plots || []).find(p => String(p.id) === String(id)) || {}).label || id);
  const close = () => setQueue(x => x.slice(1));
  return <div className="edit-overlay qt-accept-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
    <section className="qt-accept" role="alertdialog" aria-modal="true" aria-labelledby="qt-accept-title">
      <div className="qt-accept-icon" aria-hidden="true">✅</div>
      <p className="eyebrow">QUOTATION ACCEPTED{queue.length > 1 ? ' · 1 of ' + queue.length : ''}</p>
      <h2 id="qt-accept-title">{q.customer_name} accepted {q.quote_no}</h2>
      <dl>
        <dt>Project</dt><dd>{q.project_name}</dd>
        <dt>Plot{plots.length > 1 ? 's' : ''}</dt><dd>{plots.join(', ')}</dd>
        <dt>Payment</dt><dd>{PAYMENT_LABEL(acc.payment || 0)}</dd>
        <dt>Total for {plots.length > 1 ? 'these plots' : 'this plot'}</dt><dd>{inr(q.data?.plots?.length ? quoteTotals(q.data, acc.plots).total : q.total_amount)}</dd>
        <dt>Mobile</dt><dd>{q.phone}</dd>
        <dt>Accepted</dt><dd>{when(q.accepted_at)}</dd>
        {res.siteVisit && <><dt>Site visit</dt><dd>{new Date(res.siteVisit.date + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</dd></>}
      </dl>
      <div className="qt-accept-actions">
        <a className="qt-btn" href={'tel:' + q.phone}>📞 Call</a>
        <a className="qt-btn wa" href={'https://wa.me/91' + q.phone} target="_blank" rel="noopener">💬 WhatsApp</a>
        <a className="qt-btn" href={'/q/' + q.token + '?preview=1'} target="_blank" rel="noopener">View quotation</a>
        <button type="button" className="primary-btn" onClick={close}>{queue.length > 1 ? 'Next' : 'OK'}</button>
      </div>
    </section>
  </div>;
}
