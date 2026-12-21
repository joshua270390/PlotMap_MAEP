import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import './Quotations.css';
import { quoteTotals, plotValue, inr, sqft, PAYMENT_LABEL } from './quoteCalc.js';
import { PHONE } from './config.js';

// Customer quotation: /q/<token>. Interactive on the phone (pick plots, payment option, site visit, accept);
// ?print=1 opens the same quotation as an A4 page and the print dialog ("Save as PDF"), with clickable links and a QR code.
const fmtDate = s => (s ? new Date(s.length === 10 ? s + 'T00:00:00' : s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const digits = v => String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');

export default function QuotePage({ token }) {
  const params = new URLSearchParams(window.location.search);
  const print = params.get('print') === '1', preview = params.get('preview') === '1';
  const [q, setQ] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const [pick, setPick] = useState([]), [pay, setPay] = useState(0), [visit, setVisit] = useState(''), [qr, setQr] = useState('');
  const link = window.location.origin + '/q/' + token;
  useEffect(() => {
    fetch('/api/quote?t=' + encodeURIComponent(token) + (preview || print ? '&preview=1' : ''), { cache: 'no-store' })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || 'Could not open the quotation.'); return j.quotation; })
      .then(x => {
        setQ(x); document.title = 'Quotation ' + x.quote_no + ' – Mary Ann Elite Properties';
        const ids = (x.data.plots || []).map(p => String(p.id));
        setPick(x.response?.plots?.length ? x.response.plots : ids); setPay(x.response?.payment || 0);
      })
      .catch(e => setErr(e.message));
    QRCode.toDataURL(link, { margin: 1, width: 220 }).then(setQr).catch(() => {});
  }, [token]);
  useEffect(() => { if (print && q && qr) { const t = setTimeout(() => window.print(), 600); return () => clearTimeout(t); } }, [print, q, qr]);
  const d = q?.data || {}, plots = d.plots || [];
  const t = useMemo(() => (q ? quoteTotals(d, print ? null : pick) : null), [q, pick, print]);
  const send = async (action, extra = {}) => {
    if (preview) { setMsg('Staff preview: buttons work only on the customer’s link.'); return; }
    setBusy(true); setMsg('');
    try {
      const r = await fetch('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token, action, plots: pick, payment: pay, ...extra }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || 'Could not save. Please try again.');
      setQ(j.quotation);
      setMsg(action === 'accept' ? 'Thank you! Your acceptance has been sent. Our team will call you shortly.' : action === 'visit' ? 'Site visit request sent for ' + fmtDate(extra.date) + '. We will call to confirm.' : action === 'emi' ? 'EMI details request sent. We will call you.' : '');
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  if (err) return <main className="qp qp-state"><img src="/mary-ann-logo.svg" alt="Mary Ann Elite Properties" /><p>{err}</p><a className="qp-btn" href={'tel:' + PHONE}>📞 Call us</a></main>;
  if (!q) return <main className="qp qp-state"><p>Opening your quotation…</p></main>;
  const phone = digits(d.contact) || PHONE;
  const wa = 'https://wa.me/91' + phone + '?text=' + encodeURIComponent('Hi, I have a question about quotation ' + q.quote_no + ' (' + (d.project?.name || '') + ').');
  const layout = d.links?.layout || (d.project?.key ? window.location.origin + '/' + d.project.key + '/layout' : '');
  const accepted = q.response?.accepted;
  const togglePlot = id => { const s = String(id); setPick(p => (p.includes(s) ? (p.length > 1 ? p.filter(x => x !== s) : p) : [...p, s])); };
  const expired = d.validTill && new Date(d.validTill + 'T23:59:59') < new Date();
  const links = [[d.links?.map, '📍', 'Location'], [d.links?.video, '🎬', 'Site video'], [layout, '🗺️', 'Layout plan'], [d.links?.photos, '📷', 'Site photos']].filter(l => l[0]);

  return <main className={'qp' + (print ? ' qp-print' : '')}>
    <header className="qp-head">
      <img src="/mary-ann-logo.svg" alt="Mary Ann Elite Properties" />
      <div><p className="qp-eyebrow">Property quotation</p><h1>{q.quote_no}{q.revision > 1 ? ' · Rev ' + q.revision : ''}</h1>
        <p>Date {fmtDate(q.updated_at || q.created_at)}{d.validTill ? ' · Valid till ' + fmtDate(d.validTill) : ''}</p></div>
    </header>
    {preview && !print && <p className="qp-note">Staff preview — opening it here is not counted as a customer view.</p>}
    {expired && !print && <p className="qp-note warn">This quotation's validity date has passed. Please call us for the latest price.</p>}
    <section className="qp-card">
      <p className="qp-eyebrow">Prepared for</p><h2>{q.customer?.name}</h2>{q.customer?.address && <p>{q.customer.address}</p>}
    </section>
    <section className="qp-card qp-project">
      <h2>{d.project?.name}</h2>
      {d.project?.location && <p>{d.project.location}</p>}
      <div className="qp-tags">{d.project?.approval && <span>✔ {d.project.approval}</span>}{d.project?.survey && <span>S.No. {d.project.survey}</span>}{d.project?.roadWidth && <span>Road {d.project.roadWidth}</span>}{d.roadFree && <span className="free">Road free</span>}</div>
    </section>
    <section className="qp-card">
      <h2>{print ? 'Plot details' : plots.length > 1 ? 'Select your plot' + (plots.length > 1 ? 's' : '') : 'Plot details'}</h2>
      <div className="qp-plots">{plots.map(p => {
        const on = print || pick.includes(String(p.id)), v = plotValue(d, p);
        return <button type="button" key={p.id} className={'qp-plot' + (on ? ' on' : '')} onClick={() => !print && !accepted && plots.length > 1 && togglePlot(p.id)} aria-pressed={on} disabled={print}>
          <div className="qp-plot-top"><b>Plot No. {p.label}</b>{!print && plots.length > 1 && <span className="qp-tick">{on ? '✓' : ''}</span>}</div>
          <dl><dt>Plot area</dt><dd>{sqft(p.area)}</dd>
            {+p.road > 0 && <><dt>Road area</dt><dd>{sqft(p.road)}</dd><dt>Total area</dt><dd>{sqft(+p.area + +p.road)}</dd></>}
            {p.facing && <><dt>Facing</dt><dd>{p.facing}</dd></>}
            {['n', 's', 'e', 'w'].some(k => p.dims?.[k]) && <><dt>Dimensions</dt><dd>{[['N', 'n'], ['S', 's'], ['E', 'e'], ['W', 'w']].filter(([, k]) => p.dims?.[k]).map(([l, k]) => l + ' ' + p.dims[k]).join(' · ')}</dd></>}
          </dl>
          <div className="qp-plot-val">{inr(v.total)}</div>
        </button>;
      })}</div>
    </section>
    <section className="qp-card qp-sum">
      <h2>Price details</h2>
      <dl>
        <dt>Plot area</dt><dd>{sqft(t.plotArea)}</dd>
        {t.roadArea > 0 && <><dt>Road area</dt><dd>{sqft(t.roadArea)}</dd></>}
        <dt>Total area</dt><dd>{sqft(t.totalArea)} <small>({t.cents} cents)</small></dd>
        <dt>Rate</dt><dd>{inr(d.plotRate)} / Sq.ft</dd>
        <dt>Land value</dt><dd>{inr(t.landValue)}</dd>
        <dt>Road charges</dt><dd>{d.roadFree ? 'FREE' : inr(t.roadValue) + ' (' + inr(d.roadRate) + ' / Sq.ft)'}</dd>
        {+d.charges?.registration > 0 && <><dt>Registration charges</dt><dd>{inr(d.charges.registration)}</dd></>}
        {+d.charges?.documentation > 0 && <><dt>Documentation charges</dt><dd>{inr(d.charges.documentation)}</dd></>}
        {+d.charges?.development > 0 && <><dt>Development charges</dt><dd>{inr(d.charges.development)}</dd></>}
        {+d.charges?.other > 0 && <><dt>Other charges</dt><dd>{inr(d.charges.other)}</dd></>}
        {t.discount > 0 && <><dt>Discount</dt><dd>− {inr(t.discount)}</dd></>}
        <dt className="big">Total amount</dt><dd className="big">{inr(t.total)}</dd>
        {t.advance > 0 && <><dt>Booking advance</dt><dd>{inr(t.advance)}</dd><dt>Balance</dt><dd><b>{inr(t.balance)}</b></dd></>}
      </dl>
    </section>
    <section className="qp-card">
      <h2>Payment option</h2>
      <div className="qp-pay">{[0, ...(d.emiMonths || [])].map(m => {
        const e = t.emi.find(x => x.months === m);
        return <label key={m} className={'qp-opt' + (pay === m ? ' on' : '')}><input type="radio" name="pay" checked={pay === m} disabled={print || accepted} onChange={() => setPay(m)} />
          <b>{PAYMENT_LABEL(m)}</b><span>{m ? inr(e?.amount) + ' / month for ' + m + ' months' + (t.advance > 0 ? ' after ' + inr(t.advance) + ' advance' : '') : inr(t.total) + (t.advance > 0 ? ' (' + inr(t.advance) + ' advance + ' + inr(t.balance) + ')' : '')}</span></label>;
      })}</div>
    </section>
    {d.notes && <section className="qp-card"><h2>Note</h2><p className="qp-pre">{d.notes}</p></section>}
    {links.length > 0 && <section className="qp-card qp-links">{links.map(([href, ic, label]) => <a key={label} href={href} target="_blank" rel="noopener">{ic} {label}</a>)}</section>}
    {!print && <section className="qp-card qp-act">
      {msg && <p className="qp-note" role="status">{msg}</p>}
      {accepted ? <p className="qp-note ok">✅ You accepted this quotation on {fmtDate(accepted.at)}. Our team will contact you.</p>
        : <button type="button" className="qp-btn main" disabled={busy || expired} onClick={() => send('accept')}>✅ Accept quotation</button>}
      <div className="qp-row">
        <a className="qp-btn" href={'tel:' + phone}>📞 Call now</a>
        <a className="qp-btn wa" href={wa} target="_blank" rel="noopener">💬 WhatsApp</a>
      </div>
      <div className="qp-visit"><label>📅 Book a site visit<input type="date" min={new Date().toISOString().slice(0, 10)} value={visit} onChange={e => setVisit(e.target.value)} /></label>
        <button type="button" className="qp-btn" disabled={busy || !visit} onClick={() => send('visit', { date: visit })}>Book visit</button></div>
      {q.response?.siteVisit && <p className="qp-small">Site visit requested for {fmtDate(q.response.siteVisit.date)}.</p>}
      {(d.emiMonths || []).length > 0 && <button type="button" className="qp-btn" disabled={busy} onClick={() => send('emi')}>💰 Request EMI details</button>}
      <a className="qp-btn ghost" href={'?print=1' + (preview ? '&preview=1' : '')}>⬇ Download PDF</a>
    </section>}
    {print && <section className="qp-card qp-qr">{qr && <img src={qr} alt="QR code to open this quotation" />}<div><b>Scan to open this quotation on your phone</b><p><a href={link}>{link}</a></p>
      <p>📞 <a href={'tel:' + phone}>{phone.replace(/(\d{5})(\d{5})/, '$1 $2')}</a> · 💬 <a href={wa}>WhatsApp</a></p></div></section>}
    <footer className="qp-foot"><b>MARY ANN ELITE PROPERTIES</b><span>Turning Dreams into Reality</span>
      <span>1st Floor, TELC Building, Arasaradi, Madurai-625 016 · www.maryanneliteproperties.com</span>
      <small>Prices and availability are as on the quotation date and subject to change after the validity date. Registration and government charges are as per actuals.</small></footer>
  </main>;
}
