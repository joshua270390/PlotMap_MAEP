import { useEffect, useState } from 'react';
import './Quotations.css';
import { quoteTotals, plotValue, inrPlain, amountInWords, sizeText } from './quoteCalc.js';
import { PHONE } from './config.js';

// Customer quotation /q/<token>: the company's plot quotation (letterhead, plot table, amount in words,
// notes, signatory). Read-only. ?print=1 opens the print dialog to save it as an A4 PDF.
const ddmmyyyy = s => { if (!s) return ''; const d = new Date(s.length === 10 ? s + 'T00:00:00' : s); return [d.getDate(), d.getMonth() + 1].map(x => String(x).padStart(2, '0')).join('-') + '-' + d.getFullYear(); };
const digits = v => String(v || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
const spaced = p => String(p || '').replace(/(\d{5})(\d{5})/, '$1 $2');

export function QuoteDocument({ q }) {
  const d = q.data || {}, plots = d.plots || [], t = quoteTotals(d), c = d.charges || {};
  const anyRoad = plots.some(p => +p.road > 0), paidRoad = !d.roadFree && anyRoad, perPlot = !!d.regPerPlot;
  const reg = +c.registration || 0;
  const rowTotal = p => plotValue(d, p).total + (perPlot ? reg : 0);
  const extras = [['Documentation charges', +c.documentation], ['Development charges', +c.development], ['Other charges', +c.other], ...(perPlot ? [] : [['Registration', reg]])].filter(x => x[1] > 0);
  const subTotal = plots.reduce((s, p) => s + rowTotal(p), 0);
  const hasMore = extras.length > 0 || t.discount > 0;
  const rate = '₹' + inrPlain(d.plotRate);
  const notes = [
    'Plot rate ' + rate + ' per sq ft' + (d.offer ? ' (' + d.offer.toLowerCase() + ')' : '') + '.' + (d.roadFree ? ' Road free.' : paidRoad ? ' Road area ₹' + inrPlain(d.roadRate) + ' per sq ft.' : ''),
    reg > 0 ? 'Registration charge ₹' + inrPlain(reg) + (perPlot ? ' per plot.' : '.') : '',
    t.advance > 0 ? 'Booking advance ₹' + inrPlain(t.advance) + '; balance ₹' + inrPlain(t.balance) + '.' : '',
    d.validTill ? 'This quotation is valid till ' + ddmmyyyy(d.validTill) + '.' : '',
    'Conditions apply.',
  ].filter(Boolean);
  const cols = 4 + (anyRoad ? 1 : 0) + (paidRoad ? 1 : 0) + (perPlot ? 1 : 0);
  return <article className="qd">
    <div className="qd-head">
      <img src="/mary-ann-quote-logo.png" alt="Mary Ann Elite Properties" />
      <div className="qd-co">
        <h1>MARY ANN ELITE PROPERTIES</h1>
        <div className="qd-offices">
          <div><b>INDIA OFFICE</b><span>1st Floor, TELC Building, Arasaradi,</span><span>Madurai - 625 016</span><span>Ph: 88382 86576 | 96762 22700</span></div>
          <div><b>DUBAI OFFICE – Mary Ann Elite - FZCO</b><span>IFZA Business Park, Dubai Digital Park,</span><span>Building A1, #56660-001, Dubai Silicon Oasis</span><span>Ph: +971 56 955 7102 | +971 56 677 4064</span></div>
        </div>
        <a className="qd-web" href="https://www.maryanneliteproperties.com">www.maryanneliteproperties.com</a>
      </div>
    </div>
    <div className="qd-rule" />
    <h2 className="qd-title">PLOT QUOTATION</h2>
    <div className="qd-meta">
      <div>
        <p className="qd-to">To: <b>{q.customer?.name}</b>{q.customer?.phone ? <> &nbsp;|&nbsp; Mobile: <b>{spaced(q.customer.phone)}</b></> : null}</p>
        <p>Project: {d.project?.name}{d.project?.location ? ', ' + d.project.location : ''}</p>
        {(d.project?.survey || d.project?.approval) && <p>{[d.project.survey && 'S.No. ' + d.project.survey, d.project.approval].filter(Boolean).join('  |  ')}</p>}
        <p>{d.offer ? d.offer + ': ' : 'Rate: '}{rate} per sq ft{d.roadFree ? '  |  Road free' : ''}</p>
      </div>
      <div className="qd-date"><p>Date: {ddmmyyyy(q.updated_at || q.created_at)}</p><p className="qd-no">{q.quote_no}{q.revision > 1 ? ' (Rev ' + q.revision + ')' : ''}</p></div>
    </div>
    <div className="qd-tablewrap"><table className="qd-table">
      <thead><tr><th>Plot No.</th><th>Size (ft)</th><th>Area (sq ft)</th>{anyRoad && <th>Road area</th>}<th>Plot Cost @ {rate}</th>{paidRoad && <th>Road @ ₹{inrPlain(d.roadRate)}</th>}{perPlot && <th>Registration</th>}<th>Total</th></tr></thead>
      <tbody>{plots.map(p => { const v = plotValue(d, p); return <tr key={p.id}>
        <td>{p.label}</td><td>{sizeText(p.dims)}</td><td>{inrPlain(p.area)}</td>{anyRoad && <td>{inrPlain(p.road)}</td>}
        <td className="r">{inrPlain(v.land)}</td>{paidRoad && <td className="r">{inrPlain(v.road)}</td>}{perPlot && <td className="r">{inrPlain(reg)}</td>}<td className="r">{inrPlain(rowTotal(p))}</td></tr>; })}</tbody>
      <tfoot>
        <tr className="qd-total"><td colSpan="2">TOTAL</td><td>{inrPlain(t.plotArea)}</td>{anyRoad && <td>{inrPlain(t.roadArea)}</td>}<td className="r">{inrPlain(t.landValue)}</td>{paidRoad && <td className="r">{inrPlain(t.roadValue)}</td>}{perPlot && <td className="r">{inrPlain(t.registration)}</td>}<td className="r">{hasMore ? inrPlain(subTotal) : '₹' + inrPlain(t.total)}</td></tr>
        {extras.map(([l, v]) => <tr key={l} className="qd-extra"><td colSpan={cols}>{l}</td><td className="r">{inrPlain(v)}</td></tr>)}
        {t.discount > 0 && <tr className="qd-extra"><td colSpan={cols}>Discount</td><td className="r">− {inrPlain(t.discount)}</td></tr>}
        {hasMore && <tr className="qd-total"><td colSpan={cols}>GRAND TOTAL</td><td className="r">₹{inrPlain(t.total)}</td></tr>}
      </tfoot>
    </table></div>
    <p className="qd-words"><b>Amount in words:</b> {amountInWords(t.total)}</p>
    <div className="qd-notes"><b>Notes:</b><ul>{notes.map(n => <li key={n}>{n}</li>)}</ul></div>
    <div className="qd-sign"><b>For MARY ANN ELITE PROPERTIES</b><span>Authorised Signatory</span></div>
    <div className="qd-foot">Turning Dreams into Reality &nbsp;•&nbsp; www.maryanneliteproperties.com</div>
  </article>;
}

export default function QuotePage({ token }) {
  const params = new URLSearchParams(window.location.search);
  const print = params.get('print') === '1', preview = params.get('preview') === '1';
  const [q, setQ] = useState(null), [err, setErr] = useState('');
  useEffect(() => {
    fetch('/api/quote?t=' + encodeURIComponent(token) + (preview || print ? '&preview=1' : ''), { cache: 'no-store' })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || 'Could not open the quotation.'); return j.quotation; })
      .then(x => { setQ(x); document.title = 'Quotation ' + x.quote_no + ' – ' + (x.customer?.name || '') + ' – Mary Ann Elite Properties'; })
      .catch(e => setErr(e.message));
  }, [token]);
  useEffect(() => { if (print && q) { const t = setTimeout(() => window.print(), 700); return () => clearTimeout(t); } }, [print, q]);
  const phone = digits(q?.data?.contact) || PHONE;
  if (err) return <main className="qp qp-state"><img src="/mary-ann-quote-logo.png" alt="Mary Ann Elite Properties" /><p>{err}</p><a className="qp-btn" href={'tel:' + phone}>📞 Call us</a></main>;
  if (!q) return <main className="qp qp-state"><p>Opening your quotation…</p></main>;
  return <main className={'qp' + (print ? ' qp-print' : '')}>
    <div className="qp-bar">
      <a className="qp-btn" href={'?print=1' + (preview ? '&preview=1' : '')}>⬇ Download PDF</a>
      <a className="qp-btn" href={'tel:' + phone}>📞 {spaced(phone)}</a>
    </div>
    <QuoteDocument q={q} />
  </main>;
}
