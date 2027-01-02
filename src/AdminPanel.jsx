import { TREE_TYPES, northOf } from './decorEdits.js';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AD0, delDm, revertPlot, setDm, setPlot } from './adminData.js';
import { cents } from './plots.js';
import { areaScale, parsePts, polyArea, quadInfo, pathToPts } from './shapeEdits.js';
import { normalizeIndianMobile, INDIAN_MOBILE_ERROR } from './validation.js';
import { readDimensionFile, placeDimensions, applyDimensions, restorePlanDimensions } from './dimensionImport.js';
import { readCustomerFile, loadProjectIndex, matchProject, toInventoryNumber } from './customerImport.js';

const num = v => parseFloat(v);

function PlotEditor({ id, ax, setAd }) {
  const p = ax.posOf(id);
  const [f, setF] = useState({ n: ax.lbl(id), a: String(ax.areaOf(id)), x: String(p[0]), y: String(p[1]) });
  const [m, setM] = useState(null);
  const set = k => e => setF(s => ({ ...s, [k]: e.target.value }));
  const a = num(f.a), [c, rem] = cents(a > 0 ? a : 0);
  const say = (t, ok) => setM({ t, ok });
  const save = () => {
    const nv = f.n.trim(), av = num(f.a), xv = num(f.x), yv = num(f.y);
    if (!nv) return say('Plot number cannot be empty.');
    const o = ax.findId(nv); if (o != null && o !== id) return say('Number ' + nv + ' is already used by another plot.');
    if (!(av > 0)) return say('Enter a valid area.');
    if (isNaN(xv) || isNaN(yv)) return say('Enter valid X and Y values.');
    setAd(ad => setPlot(ad, id, { nv, av, xv, yv }, ax.geometry)); say('Saved.', true);
  };
  const revert = () => {
    setAd(ad => revertPlot(ad, id, ax.geometry));
    const q = ax.posOf(id); setF({ n: String(id), a: String(ax.areaOf(id)), x: String(q[0]), y: String(q[1]) }); say('Reverted number, area and position to original.', true);
  };
  return (
    <>
      <div className="eh"><span className="badge">{ax.lbl(id)}</span><div><b className="et">Plot {ax.lbl(id)}</b><small>{a > 0 ? `${a} sq.ft. \u00b7 ${c} cent ${rem} sqft approx.` : 'Enter an area'}</small></div></div>
      <div className="grid2">
        <label><span>Plot number</span><input type="text" inputMode="numeric" autoComplete="off" value={f.n} onChange={set('n')} /></label>
        <label><span>Area (sq.ft.)</span><input type="number" min="1" step="any" value={f.a} onChange={set('a')} /></label>
      </div>
      <div className="sec">Number position on map</div>
      <div className="grid2">
        <label><span>X axis</span><input type="number" step="any" value={f.x} onChange={set('x')} /></label>
        <label><span>Y axis</span><input type="number" step="any" value={f.y} onChange={set('y')} /></label>
      </div>
      <div className="arow"><button className="pri" type="button" onClick={save}>Save</button><button type="button" onClick={revert}>Revert</button></div>
      <p className={'hint' + (m ? (m.ok ? ' ok' : ' err') : '')}>{m && m.t}</p>
    </>
  );
}

function StatusEditor({ id, ax, status, setStatus, pin, token, setAd, onOpenAddCustomer }) {
  const currentStatus = ({ a: 'Available', r: 'Reserved', b: 'Booked', s: 'Sold' })[status[id] || 'a'];
  const [value, setValue] = useState('');
  const [m, setM] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reservedCustomers, setReservedCustomers] = useState([]);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [customersLoading, setCustomersLoading] = useState(false);
  const currentColor = ax.ad.colors?.[id] || '#c7dfc7';

  useEffect(() => {
    setValue(currentStatus); setM(null); setSelectedBookingId('');
  }, [id, currentStatus]);

  useEffect(() => {
    let cancelled = false;
    async function loadReservedCustomers() {
      if ((currentStatus !== 'Reserved' && !['Booked', 'Sold'].includes(value)) || (!pin && !token)) { setReservedCustomers([]); return; }
      setCustomersLoading(true);
      try {
        const response = await fetch('/api/admin-data?view=bookings&project_id=' + encodeURIComponent(ax.geometry?.projectId || 1), {
          headers: token ? { 'x-employee-token': token } : { 'x-admin-pin': pin }, cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load Reserved customers.');
        const plot = (data.plots || []).find(item => String(item.plot_number ?? item.unit_number ?? item.plot_no ?? item.unit_no ?? '') === String(id));
        const rows = (data.bookings || []).filter(row =>
          String(row.plot_id) === String(plot?.id) &&
          String(row.status).toLowerCase() === 'reserved' &&
          String(row.customer_name || row.name || '').trim() !== '' &&
          String(row.phone || row.phone_number || '').trim() !== ''
        );
        if (!cancelled) setReservedCustomers(rows);
      } catch (error) {
        if (!cancelled) setM({ t: error.message || 'Could not load Reserved customers.' });
      } finally { if (!cancelled) setCustomersLoading(false); }
    }
    loadReservedCustomers();
    return () => { cancelled = true; };
  }, [id, currentStatus, value, pin, token, ax]);

  const presets = ['#c7dfc7', '#9fd7c2', '#a9c9f2', '#f6d58b', '#f4b6b6', '#d6c2f0', '#f2c6a0', '#d5dde6'];
  const save = async () => {
    if (!['Available', 'Reserved', 'Booked', 'Sold'].includes(value)) return;
    if (['Booked', 'Sold'].includes(value) && !selectedBookingId) {
      setM({ t: 'Select a Reserved customer with name and phone number first.' }); return;
    }
    setBusy(true); setM(null);
    try {
      const response = await fetch('/api/plot-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'x-employee-token': token } : { 'x-admin-pin': pin }) },
        body: JSON.stringify({ plot_number: String(id), display_plot_number: ax.lbl(id), status: value, booking_id: selectedBookingId || undefined, project_id: ax.geometry?.projectId || 1 }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not update plot status.');
      setStatus(old => ({ ...old, [id]: ({ Available: 'a', Reserved: 'r', Booked: 'b', Sold: 's' })[value] }));
      window.dispatchEvent(new Event('maep-plots-changed'));
      setValue(''); setSelectedBookingId('');
      setM({ t: 'Status saved.', ok: true });
    } catch (e) { setM({ t: e.message || 'Could not update plot status.' }); }
    finally { setBusy(false); }
  };
  const chooseColor = color => setAd(ad => ({ ...ad, colors: { ...(ad.colors || {}), [id]: color } }));
  return (
    <>
      <div className="sec">Availability status</div>
      <label><span>Plot status</span>
        <select value={value || currentStatus} onChange={e => {
          const next = e.target.value; setM(null); setSelectedBookingId('');
          if (['Booked', 'Sold', 'Available'].includes(next)) setValue(next);
          else if (next === 'Reserved') {
            setValue(currentStatus);
            onOpenAddCustomer('Reserved', id);
          }
        }}>
          <option value="">Select status</option>
          <option value="Available">Available</option>
          <option value="Reserved">Reserved</option>
          <option value="Booked">Booked</option>
          <option value="Sold">Sold</option>
        </select>
      </label>
      {['Booked', 'Sold'].includes(value) && <>
        <label><span>Customer name · Phone number</span>
          <select value={selectedBookingId} onChange={e => setSelectedBookingId(e.target.value)} disabled={customersLoading || !reservedCustomers.length} required>
            <option value="">{customersLoading ? 'Loading customers…' : 'Select customer'}</option>
            {reservedCustomers.map(row => <option key={row.id} value={String(row.id)}>{row.customer_name || row.name} · {row.phone || row.phone_number}</option>)}
          </select>
        </label>
      </>}
      {value && <div className="arow"><button className="pri" type="button" disabled={busy || (['Booked', 'Sold'].includes(value) && !selectedBookingId)} onClick={save}>{busy ? 'Saving…' : 'Save status'}</button></div>}
      <div className="sec plot-color-heading">Unit plot color</div>
      <div className="plot-color-palette" role="group" aria-label="Choose unit plot color">
        {presets.map(color => <button key={color} type="button" className={'plot-color-swatch' + (currentColor.toLowerCase() === color ? ' selected' : '')} style={{ backgroundColor: color }} aria-label={'Set plot color ' + color} aria-pressed={currentColor.toLowerCase() === color} onClick={() => chooseColor(color)} />)}
        <label className="plot-custom-color"><span>Custom</span><input type="color" value={currentColor} onChange={e => chooseColor(e.target.value)} aria-label="Choose custom plot color" /></label>
        <button type="button" className="plot-color-reset" onClick={() => setAd(ad => { const colors = { ...(ad.colors || {}) }; delete colors[id]; return { ...ad, colors }; })}>Default</button>
      </div>
      <p className="hint">Color changes are saved and shown to everyone within a few seconds.</p>
      <p className={'hint' + (m ? (m.ok ? ' ok' : ' err') : '')}>{m && m.t}</p>
    </>
  );
}

function ResetAvailabilityEditor({ ids, ax, status, setStatus, pin, token }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [eligibleIds, setEligibleIds] = useState([]);
  const [blockedPlots, setBlockedPlots] = useState([]);
  const [checking, setChecking] = useState(true);
  const statusKey = ids.map(id => String(id) + ':' + (status[id] || 'a')).join('|');
  const normalizePlotKey = value => {
    let key = String(value ?? '').trim().toLowerCase().replace(/^plot[\s-]*/, '');
    if (/^\d+$/.test(key)) key = String(Number(key));
    return key;
  };
  const hasCustomerDetails = row => [
    row.customer_name, row.customername, row.customer_full_name, row.name, row.customer,
    row.phone, row.phone_number, row.mobile, row.mobile_number, row.mobile_no, row.mobilenumber,
  ].some(value => String(value ?? '').trim() !== '');

  useEffect(() => {
    let cancelled = false;
    async function checkEligibility() {
      setChecking(true); setEligibleIds([]); setBlockedPlots([]); setMessage(null);
      const candidates = ids.filter(id => ['r', 'b', 's'].includes(status[id] || 'a'));
      if (!candidates.length) { setChecking(false); return; }
      try {
        const response = await fetch('/api/admin-data?view=bookings&project_id=' + encodeURIComponent(ax.geometry?.projectId || 1), {
          headers: token ? { 'x-employee-token': token } : { 'x-admin-pin': pin }, cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not verify customer details.');
        const eligible = [];
        const blocked = [];
        candidates.forEach(id => {
          const plotNumber = String(ax.lbl(id));
          const inventoryKey = normalizePlotKey(id);
          const plot = (data.plots || []).find(item =>
            [item.plot_number, item.unit_number, item.plot_no, item.unit_no].some(value => normalizePlotKey(value) === inventoryKey)
          );
          if (!plot) {
            blocked.push({ number: plotNumber, reason: 'Plot record was not found in the project inventory.' });
            return;
          }
          const bookings = (data.bookings || []).filter(row =>
            [row.plot_id, row.plot_number, row.unit_number, row.plot_no].some(value =>
              String(value ?? '') === String(plot.id) || normalizePlotKey(value) === inventoryKey
            )
          );
          if (bookings.some(hasCustomerDetails)) {
            blocked.push({ number: plotNumber, reason: 'Customer name or phone number exists in the Bookings table.' });
            return;
          }
          eligible.push(id);
        });
        if (!cancelled) { setEligibleIds(eligible); setBlockedPlots(blocked); }
      } catch (error) {
        if (!cancelled) setMessage({ ok: false, text: error.message || 'Could not verify customer details.' });
      } finally { if (!cancelled) setChecking(false); }
    }
    checkEligibility();
    return () => { cancelled = true; };
  }, [statusKey, pin, token, ax]);

  if (checking) return null;
  if (eligibleIds.length === 0 && blockedPlots.length === 0 && !message) return null;

  const reset = async () => {
    if (!eligibleIds.length || busy) return;
    setBusy(true); setMessage(null);
    try {
      const response = await fetch('/api/plot-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'x-employee-token': token } : { 'x-admin-pin': pin }) },
        body: JSON.stringify({ action: 'reset-empty-customer-plots', plot_numbers: eligibleIds.map(id => String(id)), display_plot_numbers: eligibleIds.map(id => ax.lbl(id)), project_id: ax.geometry?.projectId || 1 }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not reset selected plots.');
      const resetSet = new Set((result.reset || []).map(normalizePlotKey));
      setStatus(old => {
        const next = { ...old };
        ids.forEach(id => { if (resetSet.has(normalizePlotKey(id))) next[id] = 'a'; });
        return next;
      });
      window.dispatchEvent(new Event('maep-plots-changed'));
      const skipped = [...blockedPlots, ...(result.skipped || [])];
      const details = skipped.map(item => 'Plot ' + item.plot_number + ': ' + item.reason).join(' ');
      const resetCount = (result.reset || []).length;
      setMessage({
        ok: skipped.length === 0,
        text: (resetCount ? resetCount + ' plot(s) reset to Available.' : 'No plots were reset.') +
          (details ? ' Not reset — ' + details : ''),
      });
      setBlockedPlots(skipped);
    } catch (error) { setMessage({ ok: false, text: error.message || 'Could not reset selected plots.' }); }
    finally { setBusy(false); }
  };
  return (
    <>
      <div className="sec">Reset plot availability</div>
      <p className="hint">{eligibleIds.length} selected plot(s) are eligible for reset. Booking records will not be changed or deleted.</p>
      {eligibleIds.length > 0 && <div className="arow"><button type="button" className="dng" disabled={busy} onClick={reset}>{busy ? 'Resetting…' : 'Reset selected to Available'}</button></div>}
      {message && <p className={'hint' + (message.ok ? ' ok' : ' err')}>{message.text}</p>}
      {!message && blockedPlots.length > 0 && <p className="hint err">{blockedPlots.map(item => 'Plot ' + item.number + ': ' + item.reason).join(' ')}</p>}
    </>
  );
}

function DmEditor({ k, ax, setAd, onGone }) {
  const d = ax.dmList().find(x => x.k === k);
  const [f, setF] = useState({ t: d.t, x: String(d.x), y: String(d.y), r: String(d.r) });
  const [m, setM] = useState(null);
  const set = key => e => setF(s => ({ ...s, [key]: e.target.value }));
  const save = () => {
    const x = num(f.x), y = num(f.y), r = num(f.r), t = f.t.trim();
    if (!t || isNaN(x) || isNaN(y) || isNaN(r)) return setM({ t: 'Fill text, X, Y and rotation.' });
    setAd(ad => setDm(ad, k, { t, x, y, r })); setM({ t: 'Saved.', ok: true });
  };
  return (
    <>
      <div className="eh"><span className="badge">&harr;</span><div><b>Dimension label</b><small>Road or plot width marker</small></div></div>
      <label><span>Text</span><input type="text" autoComplete="off" value={f.t} onChange={set('t')} /></label>
      <div className="grid2">
        <label><span>X axis</span><input type="number" step="any" value={f.x} onChange={set('x')} /></label>
        <label><span>Y axis</span><input type="number" step="any" value={f.y} onChange={set('y')} /></label>
      </div>
      <label><span>Rotation (degrees)</span><input type="number" step="any" value={f.r} onChange={set('r')} /></label>
      <div className="arow"><button className="pri" type="button" onClick={save}>Save</button><button className="dng" type="button" onClick={() => { setAd(ad => delDm(ad, k)); onGone(); }}>Delete</button></div>
      <p className={'hint' + (m ? (m.ok ? ' ok' : ' err') : '')}>{m && m.t}</p>
    </>
  );
}

export default function AdminPanel({ panel, setPanel, ax, setAd, sel, selD, setCv, shape, shapeActions, shapePts, cv, addMode, setAddMode, clearSel, status, setStatus, onAdminAuth, onAdminExit, initialAdminPin = '', employeeSession = false, employeeToken = '', allGeometries = null }) {
  const geometry = ax.geometry;
  const custFile = useRef(null);
  const [custBusy, setCustBusy] = useState(false), [custNote, setCustNote] = useState(null);
  // Upload customer plot status: Excel rows -> bookings + plot status, for this or any listed project.
  const importCustomers = async e => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setCustBusy(true); setCustNote(null);
    try {
      const rows = await readCustomerFile(file);
      const index = await loadProjectIndex(allGeometries || { [geometry?.key || 'current']: geometry });
      const here = index.find(p => p.projectId === geometry?.projectId) || { projectId: geometry?.projectId || 1, name: geometry?.projectName || 'this project', geometry };
      const groups = new Map(), unknown = [];
      rows.forEach(r => {
        const target = r.project ? matchProject(index, r.project) : here;
        if (!target) { unknown.push(r); return; }
        if (!groups.has(target.projectId)) groups.set(target.projectId, { target, rows: [] });
        groups.get(target.projectId).rows.push({ row: r.row, plot_number: toInventoryNumber(target.geometry, r.plot), display_plot_number: r.plot, customer_name: r.customer_name, phone: r.phone, status: r.status });
      });
      const lines = [], problems = [];
      for (const { target, rows: all } of groups.values()) {
        let updated = 0; const skippedRows = []; let failed = '';
        for (let i = 0; i < all.length; i += 100) {             // small batches stay inside the server time limit
          const res = await fetch('/api/admin-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-admin-pin': authPin },
            body: JSON.stringify({ action: 'import-customers', project_id: target.projectId, rows: all.slice(i, i + 100) }),
            signal: AbortSignal.timeout(60000),
          }).catch(err => ({ ok: false, status: 0, json: async () => ({ error: err.name === 'TimeoutError' ? 'the server took too long' : 'network error' }) }));
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) { failed = data.error || ('server error ' + res.status); break; }
          updated += data.updated.length; skippedRows.push(...data.skipped);
        }
        if (failed) problems.push(target.name + ': upload stopped (' + failed + '). Rows already sent are saved; upload the same sheet again to finish.');
        lines.push(target.name + ': ' + updated + ' updated' + (skippedRows.length ? ', ' + skippedRows.length + ' skipped' : ''));
        skippedRows.slice(0, 8).forEach(x => problems.push(target.name + ' row ' + x.row + ' (plot ' + x.plot + '): ' + x.reason));
        if (skippedRows.length > 8) problems.push('…and ' + (skippedRows.length - 8) + ' more skipped rows in ' + target.name);
      }
      if (unknown.length) problems.push(unknown.length + ' row(s) skipped: project name not found (' + [...new Set(unknown.map(r => r.project))].slice(0, 3).join(', ') + ').');
      window.dispatchEvent(new Event('maep-plots-changed'));
      setCustNote({ ok: !problems.length, t: [lines.join(' · ') || 'Nothing was updated.', ...problems].join('\n') });
    } catch (err) {
      setCustNote({ ok: false, t: err.message || 'Could not read the file.' });
    } finally { setCustBusy(false); }
  };
  const [pin, setPin] = useState(''), [authPin, setAuthPin] = useState(''), [pm, setPm] = useState(''), [note, setNote] = useState(null), [rst, setRst] = useState(false), [authBusy, setAuthBusy] = useState(false);
  const [rate, setRate] = useState(ax.ad.rate || '');
  const [isClosing, setIsClosing] = useState(false);
  const [mobileCompact, setMobileCompact] = useState(true);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerForm, setCustomerForm] = useState({ customer_name: '', phone: '', plot_id: '', status: 'Available' });
  const [customerPlots, setCustomerPlots] = useState([]);
  const [customerBusy, setCustomerBusy] = useState(false);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState('');
  const [customerNotice, setCustomerNotice] = useState('');
  const file = useRef(null), rt = useRef(0);
  const dimFile = useRef(null);
  const [dimNote, setDimNote] = useState(null), [dimBusy, setDimBusy] = useState(false);
  const importDimensions = async e => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setDimBusy(true); setDimNote(null);
    try {
      const data = await readDimensionFile(f);
      const { labels, notFound, plotCount, polygons } = placeDimensions(data, geometry, ax);
      if (!labels.length) throw new Error('No dimensions matched the plots on this map. Check the Plot No column.');
      setAd(ad => applyDimensions(ad, geometry, labels, polygons));
      setDimNote({ ok: true, t: labels.length + ' dimensions placed on ' + plotCount + ' plots.' + (notFound.length ? ' Not on this map: ' + notFound.slice(0, 12).join(', ') + (notFound.length > 12 ? '…' : '') + '.' : '') });
    } catch (err) {
      setDimNote({ ok: false, t: err.message || 'Could not read the file.' });
    } finally { setDimBusy(false); }
  };
  const downloadDimTemplate = () => {
    const rows = [['Plot No', 'North', 'South', 'East', 'West'], ...(geometry?.P || []).map(r => [ax.lbl(r[0]), '', '', '', ''])];
    const csv = rows.map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = (geometry?.key || 'plots') + '_dimensions_template.csv';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  useEffect(() => { if (initialAdminPin) setAuthPin(initialAdminPin); }, [initialAdminPin]);
  // "Advance options" in the canvas toolbar opens the full editor.
  useEffect(() => { const open = () => setMobileCompact(false); window.addEventListener('maep-advanced', open); return () => window.removeEventListener('maep-advanced', open); }, []);

  if (panel === 'off') return <button id="admbtn" className="fl" type="button" onClick={() => { if (employeeSession) setPanel('tools'); else if (initialAdminPin) { setAuthPin(initialAdminPin); setPanel('tools'); if (onAdminAuth) onAdminAuth(initialAdminPin); } else setPanel('lock'); }}>{employeeSession ? 'Employee Edit' : 'Admin Edit'}</button>;

  const unlock = async () => {
    if (authBusy || !pin) return;
    setAuthBusy(true); setPm('');
    try {
      const response = await fetch('/api/admin-auth', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'Wrong PIN.');
      window.sessionStorage.setItem('maep_admin_pin', pin);
      setAuthPin(pin); setPin(''); setPanel('tools'); if (onAdminAuth) onAdminAuth(pin);
    } catch (error) {
      setPm(error.message || 'Admin authentication failed.');
    } finally { setAuthBusy(false); }
  };
  const exit = () => {
    if (isClosing) return;
    setIsClosing(true);
    setPin(''); setAuthPin(''); setPm(''); setNote(null); clearSel();
    if (onAdminExit) onAdminExit();
    window.setTimeout(() => { setPanel('off'); setIsClosing(false); }, 280);
  };
  const exportEdits = () => {
    const b = new Blob([JSON.stringify({ admin: ax.ad, status: {} }, null, 1)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'velavan-plot-edits.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
  const importEdits = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const o = JSON.parse(rd.result); if (!o || typeof o !== 'object' || !o.admin) throw 0;
        const n = Object.assign(AD0(), o.admin); setAd(n); setRate(n.rate || ''); clearSel(); setNote({ t: 'Imported.', ok: true });
      } catch (_) { setNote({ t: 'That file is not a valid edits file.' }); }
    };
    rd.readAsText(f);
  };
  const reset = () => {
    if (!rst) { setRst(true); rt.current = setTimeout(() => setRst(false), 3000); return; }
    clearTimeout(rt.current); setRst(false); setAd(AD0()); setRate(''); clearSel(); setNote({ t: 'All edits cleared.', ok: true });
  };

  const openAddCustomer = async (defaultStatus = 'Available', targetPlotId = sel) => {
    setCustomerOpen(true); setCustomerError(''); setCustomerNotice('');
    setCustomerForm({ customer_name: '', phone: '', plot_id: '', status: defaultStatus });
    setCustomerLoading(true);
    try {
      const response = await fetch('/api/admin-data?view=bookings&project_id=' + encodeURIComponent(ax.geometry?.projectId || 1), { headers: employeeToken ? { 'x-employee-token': employeeToken } : { 'x-admin-pin': authPin }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load plot units.');
      setCustomerPlots(data.plots || []);
      // Preselect the plot currently highlighted on the map, for every project geometry.
      if (targetPlotId != null) {
        const selectedPlotNumber = String(targetPlotId);
        const selectedPlot = (data.plots || []).find(plot =>
          String(plot.plot_number ?? plot.unit_number ?? plot.plot_no ?? plot.unit_no ?? '') === selectedPlotNumber
        );
        if (selectedPlot) {
          setCustomerForm(old => ({
            ...old,
            plot_id: String(selectedPlot.id),
            status: defaultStatus === 'Reserved' || String(selectedPlot.status || '').trim().toLowerCase() === 'reserved' ? 'Reserved' : defaultStatus,
          }));
        }
      }
      if (data.warning) setCustomerError(data.warning);
      else if (!(data.plots || []).length) setCustomerError('No plot units were returned by the database for this project. Check PROJECT_ID and the plots table project_id values in Netlify environment variables.');
    } catch (error) {
      setCustomerError(error.name === 'TimeoutError' ? 'Loading units timed out. Please close the form and try again.' : (error.message || 'Could not load plot units.'));
    } finally { setCustomerLoading(false); }
  };

  const saveCustomer = async event => {
    event.preventDefault();
    if (customerBusy) return;
    setCustomerBusy(true); setCustomerError(''); setCustomerNotice('');
    try {
      const phone = normalizeIndianMobile(customerForm.phone);
      if (!phone) { setCustomerError(INDIAN_MOBILE_ERROR); return; }
      const response = await fetch('/api/admin-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(employeeToken ? { 'x-employee-token': employeeToken } : { 'x-admin-pin': authPin }) },
        body: JSON.stringify({ ...customerForm, phone, project_id: ax.geometry?.projectId || 1 }),
        signal: AbortSignal.timeout(20000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not add customer.');
      const selectedPlot = customerPlots.find(plot => String(plot.id) === String(customerForm.plot_id));
      const selectedOriginalNumber = String(selectedPlot?.plot_number ?? selectedPlot?.unit_number ?? selectedPlot?.plot_no ?? selectedPlot?.unit_no ?? '');
      const plotMapEntry = (ax.geometry?.P || []).find(([mapId]) => String(mapId) === selectedOriginalNumber);
      const plotMapId = plotMapEntry ? plotMapEntry[0] : null;
      const statusCode = ({ Available: 'a', Reserved: 'r', Booked: 'b', Sold: 's' })[customerForm.status] || 'a';
      if (plotMapId != null) setStatus(previous => ({ ...previous, [plotMapId]: statusCode }));
      setCustomerOpen(false);
      setNote({ t: data.warning || 'Customer added successfully. The record is saved to Supabase and will appear in the Bookings table.', ok: true });
    } catch (error) {
      setCustomerError(error.name === 'TimeoutError' ? 'Saving timed out. Please check the Bookings page before retrying to avoid a duplicate.' : (error.message || 'Could not add customer.'));
    } finally { setCustomerBusy(false); }
  };

  const handleOverlayMouseDown = event => {
    if (event.target === event.currentTarget) setCustomerOpen(false);
  };

  const selectedPlotIds = [];
  const selectedItems = cv && Array.isArray(cv.items) ? cv.items : (cv ? [cv] : (sel != null ? [{ kind: 'plot', id: sel }] : []));
  selectedItems.forEach(item => { if (item && item.kind === 'plot' && item.id != null && !selectedPlotIds.includes(item.id)) selectedPlotIds.push(item.id); });
  const selectedHasClosedStatus = selectedPlotIds.some(id => ['r', 'b', 's'].includes(status[id] || 'a'));

  return (
    <>
    <div id="adm" className={"apn fl" + (isClosing ? " is-closing" : "") + (panel === "tools" ? (mobileCompact ? " mobile-compact" : " mobile-expanded") : "")}>
      <div className="ah">
        <div className="at">
          <span className="ai"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.3 8-8 9-4.7-1-8-4.5-8-9V6z" /><path d="m9 12 2 2 4-4" /></svg></span>
          <div><b>{employeeSession ? 'Employee studio' : 'Admin studio'}</b><small>Plots, labels and rates</small></div>
        </div>
        <div className="admin-header-actions">
          {panel === "tools" && <button className="admin-compact-toggle" type="button" onClick={() => setMobileCompact(value => !value)} aria-expanded={!mobileCompact} aria-label={mobileCompact ? "Expand Admin Studio editor" : "Collapse Admin Studio editor"}>{mobileCompact ? "Expand editor ＋" : "Collapse −"}</button>}
          <button className="ghost" type="button" onClick={exit}>Exit</button>
        </div>
      </div>
      <div className="abody">
        {panel === 'lock' ? (
          <div className="lockc">
            <div className="lk"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg></div>
            <p className="lt2">Enter your PIN to edit the plot map</p>
            <label><span>Admin PIN</span><input autoFocus type="password" inputMode="text" autoComplete="current-password" placeholder="Enter admin PIN" value={pin} onChange={e => setPin(e.target.value)} onKeyDown={e => e.key === 'Enter' && unlock()} /></label>
            <div className="arow"><button className="pri" type="button" disabled={authBusy} onClick={unlock}>{authBusy ? 'Checking…' : 'Unlock'}</button></div>
            <p className="hint" style={{ color: 'var(--sd)' }}>{pm}</p>
          </div>
        ) : (
          <div>
            {shape && shapeActions && <><div className="sec">Boundaries &amp; roads</div><ShapePanel shape={shape} actions={shapeActions} shapePts={shapePts} ax={ax} setAd={setAd} /></>}
            <div className="sec">Selected</div>
            <div className="card">
              {selectedPlotIds.length > 0 && <ResetAvailabilityEditor ids={selectedPlotIds} ax={ax} status={status} setStatus={setStatus} pin={authPin} token={employeeToken} />}
              {addMode ? <p className="hint">Click on the map where the new dimension label should go.</p>
                : sel != null ? <><PlotEditor key={sel} id={sel} ax={ax} setAd={setAd} /><StatusEditor key={'status-' + sel} id={sel} ax={ax} status={status} setStatus={setStatus} pin={authPin} token={employeeToken} setAd={setAd} onOpenAddCustomer={openAddCustomer} /></>
                : selD && ax.dmList().some(d => d.k === selD) ? <DmEditor key={selD} k={selD} ax={ax} setAd={setAd} onGone={clearSel} />
                : selectedPlotIds.length > 1 ? <p className="hint">{selectedPlotIds.length} plots selected. Use the reset action above to safely clear eligible statuses.</p>
                : <p className="hint">Click a plot or a dimension label on the map to edit it.</p>}
            </div>
            {!selectedHasClosedStatus && <><div className="sec">Customers & bookings</div>
            <div className="card">
              <button className="tool admin-add-customer" type="button" onClick={() => openAddCustomer('Available', sel)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /><circle cx="12" cy="12" r="10" /></svg>
                Add Customer
              </button>
              <p className="hint">Add a customer here; the saved booking is shared with the Bookings page.</p>
            </div></>}
            <div className="sec">Map tools</div>
            <div className="card">
              {shapeActions && <button className="tool" type="button" aria-pressed={Boolean(shape)} onClick={() => (shape ? shapeActions.stop() : shapeActions.start('edit'))}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 18 9 5l6 9 5-6" /><circle cx="4" cy="18" r="1.6" /><circle cx="9" cy="5" r="1.6" /><circle cx="15" cy="14" r="1.6" /><circle cx="20" cy="8" r="1.6" /></svg>{shape ? 'Close boundary & road tools' : 'Edit boundaries & roads'}
              </button>}
              {shapeActions && !shape && <button className="tool" type="button" onClick={() => shapeActions.start('decor')}>🌳 Trees &amp; cars (move, plant, delete)</button>}
              <div className="north-pick"><span>Compass – north points</span>
                <div className="decor-types">{[[0, '↑ Up'], [90, '→ Right'], [180, '↓ Down'], [270, '← Left']].map(([d, l]) => <button key={d} type="button" className={northOf(ax.geometry, ax.ad) === d ? 'on' : ''} aria-pressed={northOf(ax.geometry, ax.ad) === d} onClick={() => setAd(a => ({ ...a, northDeg: d }))}>{l}</button>)}</div>
              </div>
              <button className="tool" type="button" aria-pressed={addMode} onClick={() => { clearSel(); setAddMode(!addMode); }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Add dimension label
              </button>
              {setCv && <div className="selall">
                <p className="hint" style={{ margin: 0 }}>Change size / font / colour of many texts at once:</p>
                {[['numbers', 'Select all plot numbers'], ['dims', 'Select all dimensions'], ['roads', 'Select all road names']].map(([g, l]) => {
                  const keys = textGroup(ax, g);
                  return <button key={g} className="tool" type="button" disabled={!keys.length} onClick={() => { clearSel(); const its = keys.map(k => ({ kind: 'text', key: k })); setCv({ ...its[its.length - 1], items: its }); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7V4h16v3M9 20h6M12 4v16" /></svg>{l} ({keys.length})
                  </button>;
                })}
              </div>}
              <label style={{ margin: 0 }}><span>Rate (&#8377; per sq.ft.)</span>
                <div className="pre"><em>&#8377;</em><input type="number" min="0" step="any" placeholder="0" value={rate} onChange={e => setRate(e.target.value)}
                  onBlur={() => setAd(ad => ({ ...ad, rate: Math.max(0, num(rate) || 0) }))} /></div>
              </label>
            </div>
            {!employeeSession && <><div className="sec">Customer plot status</div>
            <div className="card">
              <button className="tool" type="button" disabled={custBusy || !authPin} onClick={() => custFile.current.click()}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>{custBusy ? 'Updating…' : 'Upload customer plot status'}
              </button>
              <input type="file" ref={custFile} accept=".xlsx,.xls,.csv" hidden onChange={importCustomers} />
              <p className={'hint' + (custNote?.ok ? ' ok' : '')} style={{ whiteSpace: 'pre-line', ...(custNote && !custNote.ok ? { color: 'var(--sd)' } : {}) }}>
                {custNote ? custNote.t : 'Columns: Project Name (optional), Plot No, Customer Name, Customer Number, Status (Sold, Booked, Reserved or Available). Rows without a project name go to this project. Updates the Bookings page and the plot map. A plot already Booked/Sold for another customer is left as it is.'}
              </p>
            </div></>}
            <div className="sec">Dimension</div>
            <div className="card">
              <button className="tool" type="button" disabled={dimBusy} onClick={() => dimFile.current.click()}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>{dimBusy ? 'Reading…' : 'Upload dimension Excel'}
              </button>
              <input type="file" ref={dimFile} accept=".xlsx,.xls,.csv" hidden onChange={importDimensions} />
              <button type="button" className="plot-color-reset" onClick={downloadDimTemplate}>Download blank template</button>
              {(ax.ad.dmDel || []).length > 0 && <button type="button" className="plot-color-reset" onClick={() => { setAd(ad => restorePlanDimensions(ad, geometry).ad); setDimNote({ ok: true, t: 'Plan dimensions restored on plots that have no uploaded values.' }); }}>Restore plan dimensions</button>}
              <p className={'hint' + (dimNote?.ok ? ' ok' : '')} style={dimNote && !dimNote.ok ? { color: 'var(--sd)' } : undefined}>
                {dimNote ? dimNote.t : 'Columns: Plot No, North, South, East, West. Only the plots in the sheet are updated; every other dimension stays. North/South show horizontally, East/West vertically. Use Undo to go back.'}
              </p>
            </div>
            <div className="sec">Map colours</div>
            <div className="card map-colour-card">
              <label className="map-colour-field"><span>Road colour</span><input type="color" value={ax.ad.mapColors?.road || '#363e4c'} onChange={e => setAd(ad => ({ ...ad, mapColors: { ...(ad.mapColors || {}), road: e.target.value } }))} aria-label="Change road colour" /></label>
              <label className="map-colour-field"><span>Empty soil land colour</span><input type="color" value={ax.ad.mapColors?.soil || '#cf9560'} onChange={e => setAd(ad => ({ ...ad, mapColors: { ...(ad.mapColors || {}), soil: e.target.value } }))} aria-label="Change empty soil land colour" /></label>
              <button type="button" className="plot-color-reset" onClick={() => setAd(ad => { const mapColors = { ...(ad.mapColors || {}) }; delete mapColors.road; delete mapColors.soil; return { ...ad, mapColors }; })}>Reset map colours</button>
              <p className="hint">Changes apply immediately and are saved in this browser on desktop, tablet and mobile.</p>
            </div>
            <div className="sec">Backup</div>
            <div className="arow"><button type="button" onClick={exportEdits}>Export</button><button type="button" onClick={() => file.current.click()}>Import</button></div>
            <button className="dng wide" type="button" onClick={reset}>{rst ? 'Tap again to confirm' : 'Reset edits'}</button>
            <input type="file" ref={file} accept="application/json,.json" hidden onChange={importEdits} />
            <p className={'hint' + (note ? (note.ok ? ' ok' : '') : '')} style={note && !note.ok ? { color: 'var(--sd)' } : undefined}>
              {note ? note.t : 'Edits are saved in this browser only. Use Export to keep a backup or to move them to another device.'}
            </p>
          </div>
        )}
      </div>
    </div>
    {customerOpen && createPortal(<div className="admin-customer-overlay" role="presentation" onMouseDown={handleOverlayMouseDown}>
      <form className="admin-customer-modal" onSubmit={saveCustomer}>
        <button type="button" className="admin-customer-close" onClick={() => setCustomerOpen(false)} aria-label="Close">×</button>
        <p className="admin-customer-eyebrow">MANUAL CUSTOMER ENTRY</p>
        <h2>Add Customer</h2>
        <p className="admin-customer-copy">Enter the customer details. After saving, the booking will be available in the Bookings page.</p>
        <label>Customer Name<input value={customerForm.customer_name} onChange={event => setCustomerForm(old => ({ ...old, customer_name: event.target.value }))} required maxLength={120} autoFocus /></label>
        <label>Phone Number<input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210 or +91 98765 43210" value={customerForm.phone} onChange={event => setCustomerForm(old => ({ ...old, phone: event.target.value }))} onBlur={() => setCustomerForm(old => ({ ...old, phone: normalizeIndianMobile(old.phone) || old.phone }))} required maxLength={16} /></label>
        <label>Unit Number<select value={customerForm.plot_id} onChange={event => {
            const selected = customerPlots.find(plot => String(plot.id) === event.target.value);
            setCustomerForm(old => ({ ...old, plot_id: event.target.value, status: String(selected?.status || '').toLowerCase() === 'reserved' ? 'Reserved' : old.status }));
          }} required disabled={customerLoading || customerBusy || !customerPlots.length || (sel != null && customerPlots.some(plot => String(plot.id) === String(customerForm.plot_id) && String(plot.plot_number ?? plot.unit_number ?? plot.plot_no ?? plot.unit_no ?? '') === String(sel)))}>
          <option value="" disabled>{customerLoading ? 'Loading units…' : 'Select a unit'}</option>
          {customerPlots.filter(plot => String(plot.id) === String(customerForm.plot_id) || !['booked', 'sold'].includes(String(plot.status || 'Available').trim().toLowerCase())).map(plot => <option key={plot.id} value={String(plot.id)}>{ax.lbl(Number(plot.plot_number ?? plot.unit_number ?? plot.id))}{String(plot.status || '').toLowerCase() === 'reserved' ? ' · Reserved' : ''} (Plot ID: {plot.id})</option>)}
        </select></label>
        <label>Status<select value={customerForm.status} onChange={event => setCustomerForm(old => ({ ...old, status: event.target.value }))}>
          <option value="Available">Available</option><option value="Reserved">Reserved</option><option value="Booked">Booked</option><option value="Sold">Sold</option>
        </select></label>
        {customerError && <p className="admin-customer-error" role="alert">{customerError}</p>}
        <div className="admin-customer-actions"><button type="button" className="admin-customer-cancel" onClick={() => setCustomerOpen(false)}>Cancel</button><button type="submit" className="admin-customer-submit" disabled={customerBusy || customerLoading || !customerPlots.length}>{customerBusy ? 'Saving…' : customerLoading ? 'Loading units…' : 'Add Customer'}</button></div>
      </form>
    </div>, document.body)}
    </>
  );
}

// Keys of every text in a group, for "Select all …" (every project).
function textGroup(ax, g) {
  const geo = ax.geometry || {}, xt = Object.entries(ax.ad.extraTexts || {}).filter(([, v]) => v);
  if (g === 'numbers') return (geo.P || []).map(p => 'n' + p[0]);
  const isRoadText = t => /ROAD|RD\b|STREET|ST\b/i.test(String(t || ''));
  const lb = !geo.compact ? (geo.LB || []).map((d, i) => [d[0], 'lb' + i]) : [];
  if (g === 'dims') return [
    ...ax.dmList().filter(d => !isRoadText(d.t)).map(d => 'dm:' + d.k),
    ...(geo.dimensionLabels || []).map((d, i) => 'dl' + i),
    ...lb.filter(([t]) => !isRoadText(t)).map(([, k]) => k),
    ...xt.filter(([, v]) => /dm|dimension/.test(v.cls || '') && !isRoadText(v.t)).map(([k]) => k)];
  return [
    ...(geo.roadLabels || []).map((d, i) => 'rl' + i),
    ...lb.filter(([t]) => isRoadText(t)).map(([, k]) => k),
    ...ax.dmList().filter(d => isRoadText(d.t)).map(d => 'dm:' + d.k),
    ...xt.filter(([, v]) => isRoadText(v.t) || /road/.test(v.cls || '')).map(([k]) => k)];
}

// Boundaries & roads tools (Admin and Employee studio, every project).
function Stepper({ value, step = 5, onChange }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => { setV(value ?? ''); }, [value]);
  const t = useRef(null);
  const send = nv => { clearTimeout(t.current); t.current = setTimeout(() => { if (+nv > 0) onChange(+nv); }, 350); };
  const bump = d => { const nv = Math.max(1, Math.round((+v || 0) + d)); setV(nv); clearTimeout(t.current); onChange(nv); };
  return <span className="shape-step">
    <button type="button" aria-label="Less" onClick={() => bump(-step)}>−</button>
    <input type="number" min="1" value={v} onChange={e => { setV(e.target.value); send(e.target.value); }} onKeyDown={e => e.stopPropagation()} />
    <button type="button" aria-label="More" onClick={() => bump(step)}>+</button>
  </span>;
}
function RepairBtn({ actions }) {
  const [msg, setMsg] = useState('');
  return <div className="shape-repair">
    <button type="button" className="tool" onClick={() => { const n = actions.repairLabels(); setMsg(n ? n + ' dimension' + (n > 1 ? 's' : '') + ' moved back to the right plot.' : 'All dimensions are in the right plot.'); }}>🧹 Fix misplaced dimensions (whole map)</button>
    {actions.removeOrphanDims && <button type="button" className="tool" onClick={() => { const n = actions.removeOrphanDims(); setMsg(n ? n + ' dimension' + (n > 1 ? 's' : '') + ' with no plot removed (Ctrl+Z brings back).' : 'No dimension is left without a plot.'); }}>🗑 Remove dimensions left without a plot</button>}
    {msg && <p className="hint">{msg}</p>}
  </div>;
}
function DecorPanel({ shape, actions, ax }) {
  const g = ax.geometry, trees = g.G?.trees || [], cars = g.cars || [], tool = shape.tool || 'pick', sel = shape.sel;
  const tree = sel?.kind === 'tree' && tool === 'pick' ? trees[sel.i] : null, car = sel?.kind === 'car' && tool === 'pick' ? cars[sel.i] : null;
  const dash = sel?.kind === 'dash' && tool === 'dash' ? (g.G?.dash || [])[sel.i] : null;
  const type = tree ? (tree[3] || 'n') : (shape.treeType || 'n');
  return <div className="decor-card">
    <div className="shape-modes decor-tools">
      <button type="button" className={tool === 'pick' ? 'on' : ''} onClick={() => actions.setTool('pick')}>✋ Move / pick</button>
      <button type="button" className={tool === 'tree' ? 'on' : ''} onClick={() => actions.setTool('tree')}>🌱 Plant tree</button>
      <button type="button" className={tool === 'car' ? 'on' : ''} onClick={() => actions.setTool('car')}>🚗 Add car</button>
      <button type="button" className={tool === 'dash' ? 'on' : ''} onClick={() => actions.setTool('dash')}>〰 Road lines</button>
    </div>
    <p className="hint shape-how">{tool === 'tree' ? <>Click on the map where the new tree should grow.</>
      : tool === 'car' ? <>Click the <b>start</b> of the road, then the <b>end</b>. The car drives up and down along it.{(shape.draft || []).length ? ' Now click the end.' : ''}</>
      : tool === 'dash' ? ((shape.draft || []).length ? <>Now click where the new centre line ends.</> : <><b>Click a road's centre line</b> to pick it, then drag its end dots to extend it. Double-click the picked line to add a bend. Click two points on empty ground to draw a new line.</>)
      : <><b>Drag a tree</b> to move it anywhere. <b>Click a tree or a car</b> to pick it.</>}</p>
    {tool === 'dash' ? null : <div className="shape-w">{tree ? 'Change this tree to' : 'Tree type'}
      <div className="decor-types">{TREE_TYPES.map(([k, l, ic]) => <button key={k} type="button" className={type === k ? 'on' : ''} aria-pressed={type === k} onClick={() => actions.setTreeType(k)}>{ic} {l}</button>)}</div>
    </div>}
    {dash && <>
      <div className="shape-sel"><b>Centre line picked</b></div>
      <p className="hint">Drag an end dot along the road to extend it. Double-click the line to add a bend.</p>
      <div className="arow"><button type="button" className="danger" onClick={() => actions.deleteDash(sel.i)}>Delete line</button></div>
    </>}
    {tree && <>
      <div className="shape-sel"><b>Tree picked</b></div>
      <div className="arow">
        <button type="button" onClick={() => actions.sizeTree(sel.i, 1 / 1.2)}>− Smaller</button>
        <button type="button" onClick={() => actions.sizeTree(sel.i, 1.2)}>＋ Bigger</button>
        <button type="button" className="danger" onClick={() => actions.deleteTree(sel.i)}>Delete tree</button>
      </div>
    </>}
    {car && <>
      <div className="shape-sel"><b>Car picked</b></div>
      <p className="hint">Drag its end dots to change where it drives.</p>
      <div className="arow"><button type="button" className="danger" onClick={() => actions.deleteCar(sel.i)}>Delete car</button></div>
    </>}
    {tool !== 'dash' && cars.length > 0 && <details className="decor-carlist" open>
      <summary>Cars on the map ({cars.length})</summary>
      <div className="decor-cars">{cars.map((c, i) => <div key={i} className={'dc-row' + (sel?.kind === 'car' && sel.i === i ? ' on' : '')}>
        <button type="button" className="nm" onClick={() => { actions.setTool('pick'); actions.selectDecor({ kind: 'car', i }); }}>🚗 Car {i + 1}</button>
        <button type="button" className="x" title={'Remove car ' + (i + 1)} aria-label={'Remove car ' + (i + 1)} onClick={() => actions.deleteCar(i)}>🗑</button>
      </div>)}</div>
      <div className="arow"><button type="button" className="danger" onClick={() => actions.deleteAllCars()}>Remove all cars</button></div>
    </details>}
    <p className="hint">{trees.length} tree{trees.length === 1 ? '' : 's'} · {cars.length} car{cars.length === 1 ? '' : 's'} · Delete key removes the picked one · Ctrl+Z undoes.</p>
    {(Array.isArray(ax.ad.trees) || Array.isArray(ax.ad.cars) || Array.isArray(ax.ad.dash)) && <div className="arow">
      {Array.isArray(ax.ad.trees) && <button type="button" onClick={() => actions.resetDecor('trees')}>↺ Original trees</button>}
      {Array.isArray(ax.ad.cars) && <button type="button" onClick={() => actions.resetDecor('cars')}>↺ Original cars</button>}
      {Array.isArray(ax.ad.dash) && <button type="button" onClick={() => actions.resetDecor('dash')}>↺ Original road lines</button>}
    </div>}
  </div>;
}
function ShapePanel({ shape, actions, shapePts, ax, setAd }) {
  const g = ax.geometry, sel = shape.mode === 'decor' ? null : shape.sel, drawing = shape.mode === 'plot' || shape.mode === 'road';
  const pts = sel ? shapePts(g, sel) : null;
  const isNewPlot = sel?.kind === 'plot' && Boolean(ax.ad.newPlots?.[sel.id]);
  const isNewRoad = sel?.kind === 'road' && sel.key.startsWith('nr:');
  const changed = sel?.kind === 'plot' ? Boolean(ax.ad.plotPts?.[sel.id]) : sel ? sel.key in (ax.ad.roadPts || {}) : false;
  const q = sel?.kind === 'road' && !isNewRoad ? quadInfo(pts) : null;
  const nr = isNewRoad ? ax.ad.newRoads?.[sel.key.slice(3)] : null;
  const roadW = isNewRoad ? nr?.w : q ? Math.round(q.width) : null;
  const roadLen = isNewRoad ? (nr?.line?.length === 2 ? Math.round(Math.hypot(nr.line[1][0] - nr.line[0][0], nr.line[1][1] - nr.line[0][1])) : null) : q ? Math.round(q.length) : null;
  const roadName = isNewRoad ? ax.ad.extraTexts?.['xtr' + sel.key.slice(3)]?.t || '' : '';
  const k = sel?.kind === 'plot' && pts ? areaScale(g, ax.areaOf) : 0;
  const shapeArea = k && pts ? Math.round(polyArea(pts) * k) : 0;
  const nDraft = (shape.draft || []).length;
  const complexRoad = sel?.kind === 'road' && !isNewRoad && !pts;
  const nameT = useRef(null);
  return <div className="card shape-card">
    <div className="shape-modes" role="tablist">
      <button type="button" className={shape.mode === 'edit' ? 'on' : ''} onClick={() => actions.start('edit')}>✋ Edit</button>
      <button type="button" className={shape.mode === 'plot' ? 'on' : ''} onClick={() => actions.start('plot')}>＋ New plot</button>
      <button type="button" className={shape.mode === 'road' ? 'on' : ''} onClick={() => actions.start('road')}>＋ New road</button>
      <button type="button" className={shape.mode === 'decor' ? 'on' : ''} onClick={() => actions.start('decor')}>🌳 Trees &amp; cars</button>
    </div>
    {shape.mode === 'decor' && <DecorPanel shape={shape} actions={actions} ax={ax} />}
    {shape.mode === 'edit' && !sel && <p className="hint">Click a plot or a road on the map.</p>}
    {shape.mode === 'edit' && sel && <>
      <div className="shape-sel"><b>{sel.kind === 'plot' ? 'Plot ' + ax.lbl(sel.id) : isNewRoad ? 'New road' : 'Road'}</b>{changed && <span className="shape-tag">changed</span>}{(isNewPlot || isNewRoad) && <span className="shape-tag new">new</span>}</div>
      {complexRoad ? <p className="hint">This road is drawn as one big shape, so it can’t be changed here. Draw a new road on top of it instead (＋ New road).</p>
        : isNewRoad ? <p className="hint shape-how"><b>Drag an end dot</b> to make the road longer or shorter. <b>Drag the road</b> to move it.</p>
        : <p className="hint shape-how"><b>Drag a side</b> to move that side (it stays straight). <b>Drag a dot</b> to move one corner. <b>Drag inside</b> to move all.{sel.kind === 'plot' ? ' The plot number and dimensions move with it.' : ''}</p>}
      {roadW != null && <div className="shape-w">Road width <Stepper value={Math.round(roadW)} step={5} onChange={w => actions.setWidth(sel, w)} /></div>}
      {roadLen != null && <div className="shape-w">Road length <Stepper value={roadLen} step={20} onChange={l => actions.setLength(sel, l)} /><small>The start stays; the other end moves.</small></div>}
      {isNewRoad && <label className="shape-w">Road name (shown on the road)
        <input type="text" defaultValue={roadName} key={sel.key} placeholder="e.g. 20 FEET WIDE ROAD" onKeyDown={e => e.stopPropagation()}
          onChange={e => { const v = e.target.value; clearTimeout(nameT.current); nameT.current = setTimeout(() => actions.setRoadName(sel, v), 400); }} />
      </label>}
      {isNewRoad && roadName && <button type="button" className="tool" onClick={() => actions.editText('xtr' + sel.key.slice(3))}>✎ Style road name (size, colour, B I U, rotate)</button>}
      {sel.kind === 'road' && !complexRoad && <button type="button" className="tool" onClick={() => actions.addRoadText(sel)}>＋ Add text on this road</button>}
      {sel.kind === 'plot' && shapeArea > 0 && <p className="hint">Area from this shape ≈ <b>{shapeArea} Sq.ft.</b> (now {ax.areaOf(sel.id) || 0}). <button type="button" className="linkbtn" onClick={() => setAd(a => ({ ...a, area: { ...(a.area || {}), [sel.id]: shapeArea } }))}>Use it</button></p>}
      {sel.kind === 'plot' && changed && !isNewPlot && <button type="button" className="tool" onClick={() => actions.fitLabels(sel.id)}>⤢ Put plot number &amp; dimensions inside</button>}
      <div className="arow">
        {changed && !isNewPlot && <button type="button" onClick={() => actions.reset(sel)}>↺ Original shape</button>}
        {(isNewPlot || sel.kind === 'road') && <button type="button" className="danger" onClick={() => actions.remove(sel)}>{isNewPlot ? 'Delete plot' : isNewRoad ? 'Delete road' : 'Remove road'}</button>}
      </div>
      <details className="shape-more"><summary>More tips</summary>
        <ul className="shape-help">
          <li>Double-click a side to add a corner · double-click a dot to remove it.</li>
          <li>Arrow keys move the whole shape (Shift = 10×). Shift while dragging = free / straight.</li>
          <li>Ctrl+Z undoes any step.</li>
        </ul>
      </details>
    </>}
    {drawing && <>
      <p className="hint">{shape.mode === 'plot' ? 'Click on the map at each corner of the new plot. Click the first dot to close.' : 'Click on the map at the start and the end of the road (and at each turn).'}{nDraft ? ' ' + nDraft + ' point' + (nDraft > 1 ? 's' : '') + '.' : ''}</p>
      {shape.mode === 'road' && <div className="shape-w">Road width <Stepper value={shape.roadW || ''} step={5} onChange={w => actions.setRoadW(w)} /><small>Empty = same as the other roads.</small></div>}
      <div className="arow">
        <button type="button" className="pri" disabled={nDraft < (shape.mode === 'plot' ? 3 : 2)} onClick={actions.finish}>✓ Finish{shape.mode === 'plot' ? ' plot' : ' road'}</button>
        <button type="button" disabled={!nDraft} onClick={actions.undoPoint}>↶ Undo point</button>
        <button type="button" onClick={actions.cancelDraw}>Cancel</button>
      </div>
    </>}
    {shape.mode === 'edit' && <RepairBtn actions={actions} />}
    {shape.mode !== 'decor' && <label className="shape-snap"><input type="checkbox" checked={shape.snap !== false} onChange={e => actions.setSnap(e.target.checked)} /> Snap to nearby corners</label>}
  </div>;
}

