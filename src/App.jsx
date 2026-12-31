import { styleCreatedGeometry } from './createdGeometryStyle.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PlotMap from './PlotMap.jsx';
import AdminPanel from './AdminPanel.jsx';
import { valueForPlot } from './plotKeys.js';
import { lazy, Suspense } from 'react';
const View3D = lazy(() => import('./View3D.jsx'));
import { EnquiryModal, UnitModal, PlotStatusModal } from './Modals.jsx';
import { toStatus } from './plots.js';
import { GEOMETRIES } from './geometries.js';
import { relabelPlot, labelsOfPlot, mapLabels, roadLabelPos, setStraightLength, repairLabels, orphanDims } from './shapeEdits.js';
import { applyShapes, inPolyPts, ptsStr, parsePts, nextPlotId, areaScale, polyArea, quadInfo, setQuadWidth, pathToPts } from './shapeEdits.js';
import { setDm as setDmAd, deleteTexts } from './adminData.js';
import { applyDecor, plantTree, moveTree, setTreeType, sizeTree, deleteTree, addCar, moveCar, deleteCar, deleteAllCars, resetDecor, setDash, addDash, deleteDash } from './decorEdits.js';
import { addDm, loadAd, makeApi, saveAd, fetchServerAd, pushServerAd, reclaimAdmin, loadBase, saveBase, backupLocal, AD0 } from './adminData.js';
import { diffAd, applyDiff, isEmptyDiff, hasEdits, sameDoc, sameStamp } from './mapSync.js';

function PlotMapApp({ geometry, backToProject = null }) {
  // Keep the browser/APK page title aligned with the selected map, not index.html's default.
  useEffect(() => {
    document.title = geometry.projectName + ' plot map';
  }, [geometry.projectName]);
  const P = geometry.P;
  const [status, setStatus] = useState({});          // a=Available, r=Reserved, b=Booked, s=Sold (from Supabase)
  const [plotDetails, setPlotDetails] = useState({});
  const [filt, setFilt] = useState(null);
  const [sel, setSel] = useState(null);              // selected plot (highlight / admin editor)
  const [selD, setSelD] = useState(null);            // selected dimension label (admin)
  const [unit, setUnit] = useState(null);
  const [closedPlot, setClosedPlot] = useState(null);
  const [form, setForm] = useState(false);
  const [ad, setAd] = useState(() => loadAd(geometry));              // admin edits, saved in this browser
  const [cv, setCv] = useState(null);                // canvas selection: {kind:'text',key} | {kind:'shape',key} | {kind:'plot',id}
  // Undo / redo history for every admin edit.
  const adRef = useRef(ad); adRef.current = ad;
  const past = useRef([]), future = useRef([]);
  const dirty = useRef(false);
  const [, bump] = useState(0);
  const setAdH = useCallback(fn => {
    const prev = adRef.current, next = typeof fn === 'function' ? fn(prev) : fn;
    if (!next || next === prev) return;
    past.current.push(prev); if (past.current.length > 100) past.current.shift();
    future.current = []; adRef.current = next; dirty.current = true; setAd(next); bump(x => x + 1);
  }, []);
  const undo = useCallback(() => { const prev = past.current.pop(); if (!prev) return; future.current.push(adRef.current); adRef.current = prev; dirty.current = true; setAd(prev); bump(x => x + 1); }, []);
  const redo = useCallback(() => { const next = future.current.pop(); if (!next) return; past.current.push(adRef.current); adRef.current = next; dirty.current = true; setAd(next); bump(x => x + 1); }, []);
  const [adminEnquiries, setAdminEnquiries] = useState([]);
  const [userMode, setUserMode] = useState(false);
  const [checkingUserSession, setCheckingUserSession] = useState(() => window.sessionStorage.getItem('maep_user_mode') === 'true' || Boolean(window.sessionStorage.getItem('maep_employee_token')));
  const [panel, setPanel] = useState('off');         // 'off' | 'lock' | 'tools'
  const [adminPin, setAdminPin] = useState('');
  const [employeeToken, setEmployeeToken] = useState(() => window.sessionStorage.getItem('maep_employee_token') || '');
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [addMode, setAddMode] = useState(false);
  // Shape tools: mode 'edit' (drag corners of a plot / road), 'plot' or 'road' (drawing); sel = what is being edited.
  const [shape, setShape] = useState(null);
  const shapeRef = useRef(null);           // { mode, sel: {kind:'plot',id} | {kind:'road',key}, draft: [[x,y]…], roadW, snap }
  const [show3D, setShow3D] = useState(false);
  const mapRef = useRef(null);
  // The map as drawn: original layout + boundaries / roads changed in the studio.
  const geoView = useMemo(() => applyDecor(applyShapes(geometry, ad), ad), [geometry, ad.plotPts, ad.newPlots, ad.roadPts, ad.newRoads, ad.trees, ad.cars, ad.dash]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewP = useRef(geometry.P); viewP.current = geoView.P;
  const ax = useMemo(() => makeApi(ad, geoView), [ad, geoView]);
  // A plot can disappear (a drawn plot undone / deleted): never point the editors at it.
  const plotIds = useMemo(() => new Set(geoView.P.map(p => p[0])), [geoView]);
  const selLive = sel != null && plotIds.has(sel) ? sel : null;
  useEffect(() => {
    if (sel != null && !plotIds.has(sel)) setSel(null);
    if (unit != null && !plotIds.has(unit)) setUnit(null);
    setShape(s => (s?.sel?.kind === 'plot' && !plotIds.has(s.sel.id)) || (s?.sel?.kind === 'road' && s.sel.key.startsWith('nr:') && !ad.newRoads?.[s.sel.key.slice(3)]) ? { ...s, sel: null } : s);
  }, [plotIds, ad.newRoads]); // eslint-disable-line react-hooks/exhaustive-deps
  const admin = panel === 'tools';

  useEffect(() => {
    // Public User login is stored by the dashboard as maep_user_mode.
    // Treat it as a read-only map session and never show Admin Studio controls.
    if (window.sessionStorage.getItem('maep_user_mode') === 'true') {
      setUserMode(true);
      setCheckingUserSession(false);
      return;
    }
    const employee = window.sessionStorage.getItem('maep_employee_token');
    if (employee) { setEmployeeToken(employee); setAdminAuthenticated(true); }
    setCheckingUserSession(false);
  }, []);

  useEffect(() => { saveAd(ad, geometry); }, [ad, geometry]);
  const [syncNote, setSyncNote] = useState('');
  const [savedAt, setSavedAt] = useState(0);         // last time this browser's edits reached the server
  useEffect(() => { if (!savedAt) return; const t = window.setTimeout(() => setSavedAt(0), 2500); return () => window.clearTimeout(t); }, [savedAt]);
  // ---- Shared edits: everyone (Admin, Employees, Users) sees the same map ----
  // sync.base = last server copy this browser saw; our own changes = diff(base, current).
  // Pull: newest server copy + our unsaved changes replayed on top (nothing is lost).
  // Push: only if nobody saved in between (server checks `base`), else merge and retry.
  const authRef = useRef({}); authRef.current = { employeeToken, adminPin: adminPin || window.sessionStorage.getItem('maep_admin_pin') || '' };
  const syncRef = useRef(null);
  if (!syncRef.current || syncRef.current.geo !== geometry) {
    const saved = loadBase(geometry);
    syncRef.current = { geo: geometry, base: saved ? saved.data : null, stamp: saved ? saved.stamp : null, known: Boolean(saved), busy: false, again: false };
  }
  const applyRemote = useCallback(next => {
    if (sameDoc(next, adRef.current)) return;
    past.current = []; future.current = [];          // history belonged to the old copy
    adRef.current = next; setAd(next); bump(x => x + 1);
  }, []);
  const sync = useCallback(async () => {
    const s = syncRef.current;
    if (s.busy) { s.again = true; return; }
    s.busy = true;
    const auth = authRef.current, canEdit = Boolean(auth.employeeToken || auth.adminPin);
    const pull = async () => {
      const { data, updatedAt } = await fetchServerAd(geometry);
      if (s.known && sameStamp(updatedAt, s.stamp)) return;
      const server = data || AD0(), local = adRef.current;
      let next;
      if (!canEdit) next = server;                      // Users only view: always show the shared copy
      else if (!s.known) {
        // First time this browser talks to the server for this project.
        if (data && hasEdits(server)) { if (hasEdits(local) && !sameDoc(local, server)) backupLocal(geometry, local); next = server; }
        else next = local;                               // server empty: keep (and, for Admin/Employee, upload) this browser's edits
      } else next = applyDiff(server, diffAd(s.base, local));
      s.base = server; s.stamp = updatedAt; s.known = true; saveBase(geometry, server, updatedAt);
      applyRemote(next);
    };
    const push = async () => {
      if (!canEdit) return 'done';
      const local = adRef.current;
      if (isEmptyDiff(diffAd(s.base || AD0(), local))) return 'done';
      dirty.current = false;
      const r = await pushServerAd(local, geometry, auth, s.stamp);
      if (r.ok) { s.base = local; s.stamp = r.updatedAt; saveBase(geometry, local, r.updatedAt); s.pushed = true; return 'done'; }
      if (r.status === 409) return 'conflict';
      if (r.status === 401 && !auth.employeeToken) {
        const re = await reclaimAdmin(auth.adminPin);
        if (re.ok) return 'retry';
        throw new Error(re.status === 409 ? 'Another device is signed in as Admin, so your map changes cannot be saved. Sign in again after they sign out.' : 'Your Admin session has ended. Please sign in again to save map changes.');
      }
      if (r.status === 401) throw new Error('Your Employee session has ended. Please sign in again to save map changes.');
      throw new Error(r.error);
    };
    try {
      let rounds = 0;
      do {
        s.again = false;
        await pull();
        for (let i = 0; i < 4; i++) {
          const res = await push();
          if (res === 'conflict') { await pull(); continue; }
          if (res === 'retry') continue;
          break;
        }
      } while (s.again && ++rounds < 3);
      setSyncNote('');
      if (s.pushed) { s.pushed = false; setSavedAt(Date.now()); }
    } catch (e) {
      console.warn('[map-edits]', e.message);
      if (canEdit) setSyncNote(e.message || 'Could not save map changes.');
    } finally { s.busy = false; }
  }, [geometry, applyRemote]);
  // Check for changes from other devices every few seconds and whenever the tab is opened again.
  useEffect(() => {
    sync();
    const t = window.setInterval(() => { if (!document.hidden) sync(); }, 5000);
    const onShow = () => { if (!document.hidden) sync(); };
    window.addEventListener('focus', onShow);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('online', onShow);
    return () => { window.clearInterval(t); window.removeEventListener('focus', onShow); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('online', onShow); };
  }, [sync]);
  // Save this person's edits shortly after they make them (Admin or Employee only).
  useEffect(() => {
    if (!dirty.current) return;
    const t = window.setTimeout(() => sync(), 600);
    return () => window.clearTimeout(t);
  }, [ad, sync]);
  // Signing in (Admin or Employee) uploads any edits this browser still holds.
  useEffect(() => { if (employeeToken || adminPin) sync(); }, [employeeToken, adminPin, sync]);
  // Plot status (Available/Reserved/Booked/Sold) + customer details live in the database.
  // Re-read them every few seconds so a status saved on another system shows up here too.
  const plotsJson = useRef('');
  useEffect(() => {
    let stop = false, busy = false;
    plotsJson.current = '';
    const load = async () => {
      if (busy || stop) return; busy = true;
      try {
        const auth = authRef.current;
        const headers = {};
        if (auth.employeeToken) headers['x-employee-token'] = auth.employeeToken;
        else if (auth.adminPin) headers['x-admin-pin'] = auth.adminPin;
        const r = await fetch('/api/plots?project_id=' + encodeURIComponent(geometry.projectId) + '&_=' + Date.now(), {
          headers, credentials: 'same-origin', cache: 'no-store',
        });
        const j = await r.json();
        if (stop || !j.ok) return;
        const m = {};
        // Inventory number first: on a renumbered map a plot's label can equal another plot's number.
        viewP.current.forEach(([id]) => { const v = valueForPlot(j.plots, geometry, id); if (v) m[id] = toStatus(v); });
        const key = JSON.stringify([m, j.details || {}]);
        if (key === plotsJson.current) return;      // nothing changed: skip re-render
        plotsJson.current = key;
        setStatus(m);
        setPlotDetails(j.details || {});
      } catch { /* no API (plain `vite` dev) or offline: try again next round */ }
      finally { busy = false; }
    };
    load();
    const t = window.setInterval(() => { if (!document.hidden) load(); }, 5000);
    const onShow = () => { if (!document.hidden) load(); };
    window.addEventListener('focus', onShow);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('maep-plots-changed', load);
    return () => { stop = true; window.clearInterval(t); window.removeEventListener('focus', onShow); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('maep-plots-changed', load); };
  }, [geometry, P]);

  const loadAdminEnquiries = useCallback(async adminPin => {
    try {
      const response = await fetch('/api/admin-data?view=bookings&project_id=' + encodeURIComponent(geometry.projectId), { headers: { 'x-admin-pin': adminPin }, cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load customer enquiries.');
      const numberById = new Map((data.plots || []).map(plot => [String(plot.id), String(plot.plot_number ?? '')]));
      const grouped = new Map();
      (data.bookings || []).forEach(booking => {
        const plotNumber = numberById.get(String(booking.plot_id));
        const customerName = String(booking.customer_name || '').trim();
        if (!plotNumber || !customerName) return;
        if (!grouped.has(plotNumber)) grouped.set(plotNumber, new Set());
        grouped.get(plotNumber).add(customerName);
      });
      setAdminEnquiries([...grouped].map(([plotNumber, names]) => ({ plotNumber, names: [...names] })));
    } catch (error) {
      console.error('[admin-map] Could not load enquiry pins:', error);
      setAdminEnquiries([]);
    }
  }, [geometry]);

  // Restore the Admin Studio session when an Admin opens the map from the dashboard.
  useEffect(() => {
    if (window.sessionStorage.getItem('maep_user_mode') === 'true' || window.sessionStorage.getItem('maep_employee_token')) return;
    const savedPin = window.sessionStorage.getItem('maep_admin_pin');
    if (!savedPin) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/admin-auth', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: savedPin }), cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (response.ok && data.ok) {
          setAdminPin(savedPin);
          setAdminAuthenticated(true);
          loadAdminEnquiries(savedPin);
        } else {
          window.sessionStorage.removeItem('maep_admin_pin');
          setAdminPin('');
          setAdminAuthenticated(false);
        }
      } catch {
        // Keep the saved PIN for a temporary network failure; do not unlock without verification.
      }
    })();
    return () => { cancelled = true; };
  }, [loadAdminEnquiries]);

  const handleAdminAuth = useCallback(adminPinValue => {
    window.sessionStorage.setItem('maep_admin_pin', adminPinValue);
    setAdminPin(adminPinValue);
    setAdminAuthenticated(true);
    loadAdminEnquiries(adminPinValue);
  }, [loadAdminEnquiries]);

  // ---- shape actions (boundaries, roads, new plots, new roads) ----
  const shapePts = useCallback((g, sel0) => {
    if (!sel0) return null;
    if (sel0.kind === 'plot') { const row = g.P.find(p => p[0] === sel0.id); return row ? parsePts(row[3]) : null; }
    if (sel0.key.startsWith('nr:')) return (ad.newRoads?.[sel0.key.slice(3)]?.line || null);
    const i = +sel0.key.slice(2); return pathToPts(g.G.base[i]);
  }, [ad.newRoads]);
  const origPlots = useMemo(() => geometry.P.map(p => [p[0], parsePts(p[3])]), [geometry]);
  const commitShape = useCallback((sel0, pts) => setAdH(a => {
    if (sel0.kind === 'plot') {
      // Its number and dimensions move with the boundary.
      const gNow = applyShapes(geometry, a), axNow = makeApi(a, gNow);
      const from = parsePts(gNow.P.find(p => p[0] === sel0.id)?.[3]);
      const b = relabelPlot(a, axNow, sel0.id, from, pts, setDmAd, origPlots);
      if (b.newPlots?.[sel0.id]) return { ...b, newPlots: { ...b.newPlots, [sel0.id]: { ...b.newPlots[sel0.id], pts: ptsStr(pts) } } };
      return { ...b, plotPts: { ...(b.plotPts || {}), [sel0.id]: ptsStr(pts) } };
    }
    if (sel0.key.startsWith('nr:')) {
      const k = sel0.key.slice(3), line = pts.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
      const b = { ...a, newRoads: { ...(a.newRoads || {}), [k]: { ...a.newRoads[k], line } } };
      return withRoadName(b, k);
    }
    return { ...a, roadPts: { ...(a.roadPts || {}), [sel0.key]: ptsStr(pts) } };
  }), [setAdH, geometry, origPlots]);
  shapeRef.current = shape;
  const shapeActions = useMemo(() => ({
    repairLabels: () => {
      const run = a => repairLabels(a, makeApi(a, applyShapes(geometry, a)), origPlots, setDmAd);
      const r = run(adRef.current);
      if (r.fixed) setAdH(a => run(a).ad);
      return r.fixed;
    },
    select: sel0 => { setSel(null); setCv(null); setShape(s => ({ ...s, sel: sel0 })); },

    editText: key => setCv({ kind: 'text', key }),
    // An extra text on a road (its middle, along the road), then straight into the text toolbar.
    addRoadText: sel0 => {
      const pts = shapePts(geoView, sel0); if (!pts || pts.length < 2) return;
      let pos;
      // a quarter of the way along the road, so it does not sit on top of the road name in the middle
      const line = sel0.key.startsWith('nr:') ? pts : (q => q ? [q.a, q.b] : null)(quadInfo(pts));
      if (line) {
        const segs = line.slice(1).map((b, i) => [line[i], b, Math.hypot(b[0] - line[i][0], b[1] - line[i][1])]);
        let want = segs.reduce((t, sg) => t + sg[2], 0) * 0.25, at = segs[0];
        for (const sg of segs) { if (want <= sg[2]) { at = sg; break; } want -= sg[2]; }
        const [a, b, L] = at, f = L ? Math.min(1, want / L) : 0.5;
        const r = roadLabelPos([a, b]).r;
        pos = { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, r };
      } else pos = { x: pts.reduce((s0, p) => s0 + p[0], 0) / pts.length, y: pts.reduce((s0, p) => s0 + p[1], 0) / pts.length, r: 0 };
      const key = 'xt' + Date.now().toString(36);
      setAdH(a => ({ ...a, extraTexts: { ...(a.extraTexts || {}), [key]: { t: 'TEXT', x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10, r: pos.r, cls: geometry.compact ? 'road-label' : 'saraswathi-dimension road-name' } } }));
      setTimeout(() => setCv({ kind: 'text', key }), 50);
    },
    start: mode => { clearSelRef.current(); setShape(s => ({ snap: true, roadW: s?.roadW || 0, ...(s || {}), mode, sel: null, draft: [] })); },
    stop: () => setShape(null),
    cancelDraw: () => setShape(s => s && ({ ...s, mode: 'edit', draft: [] })),
    undoPoint: () => setShape(s => s && ({ ...s, draft: (s.draft || []).slice(0, -1) })),
    setSnap: on => setShape(s => s && ({ ...s, snap: on })),
    setRoadW: w => setShape(s => s && ({ ...s, roadW: w })),
    finish: () => {
      const s = shapeRef.current;
      if (!s) return;
      const d = (s.draft || []).filter((p, i, arr) => i === 0 || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > 0.5);
      if (s.mode === 'plot' && d.length >= 3) {
        const id = nextPlotId(geometry, adRef.current);
        const k = areaScale(geoView, ax.areaOf), area = k ? Math.round(polyArea(d) * k) : 0;
        setAdH(a => ({ ...a, newPlots: { ...(a.newPlots || {}), [id]: { pts: ptsStr(d), area } }, area: area ? { ...(a.area || {}), [id]: area } : a.area }));
        setSel(id);
        setShape({ ...s, mode: 'edit', draft: [], sel: { kind: 'plot', id } });
        return;
      }
      if (s.mode === 'road' && d.length >= 2) {
        const key = 'r' + Date.now().toString(36);
        const w = +s.roadW || typicalRoadW(geoView);
        setAdH(a => ({ ...a, newRoads: { ...(a.newRoads || {}), [key]: { line: d, w } } }));
        setShape({ ...s, mode: 'edit', draft: [], sel: { kind: 'road', key: 'nr:' + key } });
      }
    },
    reset: sel0 => setAdH(a => {
      if (sel0.kind === 'plot') {
        const gNow = applyShapes(geometry, a), axNow = makeApi(a, gNow);
        const from = parsePts(gNow.P.find(p => p[0] === sel0.id)?.[3]), to = parsePts(geometry.P.find(p => p[0] === sel0.id)?.[3]);
        const b = relabelPlot(a, axNow, sel0.id, from, to, setDmAd, origPlots);
        const o = { ...(b.plotPts || {}) }; delete o[sel0.id]; return { ...b, plotPts: o };
      }
      const o = { ...(a.roadPts || {}) }; delete o[sel0.key]; return { ...a, roadPts: o };
    }),
    remove: sel0 => {
      setAdH(a => {
        if (sel0.kind === 'plot') {
          // the new plot goes, and so do the dimensions / texts given inside it
          const pts = parsePts(a.plotPts?.[sel0.id] || a.newPlots?.[sel0.id]?.pts);
          const axNow = makeApi(a, applyShapes(geometry, a)), plots = axNow.geometry.P.map(p => [p[0], parsePts(p[3])]);
          const keys = pts.length > 2 ? labelsOfPlot(mapLabels(axNow), sel0.id, pts, plots, origPlots, a.lblOwner).map(l => l.key) : [];
          Object.entries(a.lblOwner || {}).forEach(([k, o]) => { if (String(o) === String(sel0.id) && !keys.includes(k)) keys.push(k); });
          Object.entries(a.extraTexts || {}).forEach(([k, v]) => { if (v && pts.length > 2 && inPolyPts(v.x, v.y, pts) && !keys.includes(k)) keys.push(k); });
          // added dimensions sitting inside it (unless they were given to another plot)
          if (pts.length > 2) axNow.dmList().filter(d => String(d.k)[0] === 'a').forEach(d => {
            const k = 'dm:' + d.k, st = a.textStyles?.[k] || {}, own = a.lblOwner?.[k];
            if ((own == null || String(own) === String(sel0.id)) && inPolyPts(+d.x + (+st.dx || 0), +d.y + (+st.dy || 0), pts) && !keys.includes(k)) keys.push(k);
          });
          let b = deleteTexts(a, keys.filter(k => /^(dm:a|xt)/.test(k)));
          const o = { ...(b.newPlots || {}) }; delete o[sel0.id]; const q = { ...(b.plotPts || {}) }; delete q[sel0.id];
          const ar = { ...(b.area || {}) }; delete ar[sel0.id];
          const own = { ...(b.lblOwner || {}) }; Object.keys(own).forEach(k => { if (String(own[k]) === String(sel0.id)) delete own[k]; });
          return { ...b, newPlots: o, plotPts: q, area: ar, lblOwner: own };
        }
        if (sel0.key.startsWith('nr:')) { const o = { ...(a.newRoads || {}) }; delete o[sel0.key.slice(3)]; const xt = { ...(a.extraTexts || {}) }; delete xt['xtr' + sel0.key.slice(3)]; return { ...a, newRoads: o, extraTexts: xt }; }
        return { ...a, roadPts: { ...(a.roadPts || {}), [sel0.key]: '' } };
      });
      setSel(null); setShape(s => s && ({ ...s, sel: null }));
    },
    // Dimensions left on the map with no plot under them (e.g. from a deleted plot).
    removeOrphanDims: () => {
      const keys = orphanDims(makeApi(adRef.current, applyShapes(geometry, adRef.current)));
      if (keys.length) setAdH(a => deleteTexts(a, keys));
      return keys.length;
    },
    // Trees & cars
    setTool: tool => setShape(s => s && ({ ...s, tool, draft: [] })),
    setTreeType: type => {
      const s = shapeRef.current; if (!s) return;
      setShape(x => ({ ...x, treeType: type }));
      if (s.sel?.kind === 'tree' && (s.tool || 'pick') === 'pick') setAdH(a => setTreeType(a, geometry, s.sel.i, type));
    },
    plantTree: (x, y) => {
      const s = shapeRef.current, i = (Array.isArray(adRef.current.trees) ? adRef.current.trees : geometry.G?.trees || []).length;
      setAdH(a => plantTree(a, geometry, x, y, s?.treeType || 'n'));
      setShape(x2 => x2 && ({ ...x2, sel: { kind: 'tree', i } }));
    },
    moveTree: (i, x, y) => setAdH(a => moveTree(a, geometry, i, x, y)),
    sizeTree: (i, f) => setAdH(a => sizeTree(a, geometry, i, f)),
    deleteTree: i => { setAdH(a => deleteTree(a, geometry, i)); setShape(s => s && ({ ...s, sel: null })); },
    moveCar: (i, line) => setAdH(a => moveCar(a, geometry, i, line)),
    deleteCar: i => { setAdH(a => deleteCar(a, geometry, i)); setShape(s => s && ({ ...s, sel: null })); },
    deleteAllCars: () => { setAdH(a => deleteAllCars(a)); setShape(s => s && ({ ...s, sel: null })); },
    setDash: (i, pts) => setAdH(a => setDash(a, applyShapes(geometry, a), i, pts)),
    deleteDash: i => { setAdH(a => deleteDash(a, applyShapes(geometry, a), i)); setShape(s => s && ({ ...s, sel: null })); },
    dashPoint: (x, y) => {
      const s = shapeRef.current; if (!s) return;
      const p = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      if (!(s.draft || []).length) {
        if (s.sel?.kind === 'dash') { setShape(x2 => ({ ...x2, sel: null })); return; } // first click off a picked line just un-picks it
        setShape(x2 => ({ ...x2, draft: [p], sel: null })); return;
      }
      const a0 = adRef.current, i = (Array.isArray(a0.dash) ? a0.dash : applyShapes(geometry, a0).G?.dash || []).length;
      setAdH(a => addDash(a, applyShapes(geometry, a), s.draft[0], p));
      setShape(x2 => ({ ...x2, draft: [], sel: { kind: 'dash', i } }));
    },
    resetDecor: what => { setAdH(a => resetDecor(a, what)); setShape(s => s && ({ ...s, sel: null })); },
    selectDecor: sel0 => { setCv(null); setShape(s => s && ({ ...s, sel: sel0 })); },
    carPoint: (x, y) => {
      const s = shapeRef.current; if (!s) return;
      const p = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      if (!(s.draft || []).length) { setShape(x2 => ({ ...x2, draft: [p], sel: null })); return; }
      const i = (Array.isArray(adRef.current.cars) ? adRef.current.cars : geometry.cars || []).length;
      setAdH(a => addCar(a, geometry, s.draft[0], p));
      setShape(x2 => ({ ...x2, draft: [], sel: { kind: 'car', i } }));
    },
    setLength: (sel0, len) => {
      if (!(len > 0)) return;
      const isLine = sel0.key.startsWith('nr:'), pts = shapePts(geoView, sel0);
      if (pts) commitShape(sel0, setStraightLength(pts, len, isLine));
    },
    // Name on a drawn road (centred, along the road; follows the road when it is changed).
    setRoadName: (sel0, text) => setAdH(a => {
      if (!sel0.key.startsWith('nr:')) return a;
      const k = sel0.key.slice(3), xk = 'xtr' + k, xt = { ...(a.extraTexts || {}) };
      if (!String(text || '').trim()) { delete xt[xk]; return { ...a, extraTexts: xt }; }
      const pos = roadLabelPos(a.newRoads?.[k]?.line); if (!pos) return a;
      xt[xk] = { ...(xt[xk] || {}), t: String(text).trim(), x: pos.x, y: pos.y, r: pos.r, cls: geometry.compact ? 'road-label' : 'saraswathi-dimension road-name' };
      return { ...a, extraTexts: xt };
    }),
    setWidth: (sel0, w) => {
      if (!(w > 0)) return;
      if (sel0.key.startsWith('nr:')) { const k = sel0.key.slice(3); setAdH(a => ({ ...a, newRoads: { ...(a.newRoads || {}), [k]: { ...a.newRoads[k], w } } })); return; }
      const pts = shapePts(geoView, sel0); if (pts && quadInfo(pts)) commitShape(sel0, setQuadWidth(pts, w));
    },
    commit: commitShape,
    // Boundary changed before labels followed it: place this plot's number and dimensions from the original
    // layout into the new boundary (original labels and places are used, so pressing it twice is safe).
    fitLabels: id => setAdH(a => {
      const orig = parsePts(geometry.P.find(p => p[0] === id)?.[3]);
      const gNow = applyShapes(geometry, a), now = parsePts(gNow.P.find(p => p[0] === id)?.[3]);
      if (orig.length < 3 || now.length < 3) return a;
      const plain = x => ({ ...x, plotPts: {}, newPlots: {} });
      const a0 = { ...a, dm: { ...(a.dm || {}) }, textStyles: { ...(a.textStyles || {}) }, pos: { ...(a.pos || {}) } };
      const plots0 = geometry.P.map(p => [p[0], parsePts(p[3])]);
      labelsOfPlot(mapLabels(makeApi(plain(a0), geometry)), id, orig, plots0, plots0, null).forEach(l => {
        if (l.key.startsWith('dm:a')) return;                     // added labels have no original place
        if (l.key.startsWith('dm:b')) delete a0.dm[+l.key.slice(4)];
        const { dx, dy, rot, ...rest } = a0.textStyles[l.key] || {}; a0.textStyles[l.key] = rest;
      });
      delete a0.pos[id]; { const { dx, dy, ...rest } = a0.textStyles['n' + id] || {}; a0.textStyles['n' + id] = rest; }
      return relabelPlot(a0, makeApi(plain(a0), geometry), id, orig, now, setDmAd, plots0);
    }),
  }), [geometry, geoView, ax, setAdH, commitShape, shapePts, origPlots]);
  const clearSelRef = useRef(null);
  const clearSel = useCallback(() => { setSel(null); setSelD(null); setAddMode(false); setCv(null); }, []);
  clearSelRef.current = clearSel;
  useEffect(() => { if (!admin) setShape(null); }, [admin]);
  const closeUnit = useCallback(() => { setUnit(null); setSel(null); }, []);
  useEffect(() => {
    const onKey = e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if (admin && !typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (admin && !typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (admin && shape && !typing && shape.mode === 'decor') {
        const d0 = shape.sel;
        if (e.key === 'Escape') { e.preventDefault(); if ((shape.draft || []).length) setShape(s => ({ ...s, draft: [] })); else if (d0) setShape(s => ({ ...s, sel: null })); else setShape(null); return; }
        if (d0 && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); if (d0.kind === 'tree') shapeActions.deleteTree(d0.i); else if (d0.kind === 'dash') shapeActions.deleteDash(d0.i); else shapeActions.deleteCar(d0.i); return; }
        return;
      }
      if (admin && shape && !typing) {
        if ((shape.mode === 'plot' || shape.mode === 'road') && e.key === 'Enter') { e.preventDefault(); shapeActions.finish(); return; }
        if (e.key === 'Escape') { e.preventDefault(); if (shape.mode !== 'edit') shapeActions.cancelDraw(); else if (shape.sel) { setSel(null); setShape(s => ({ ...s, sel: null })); } else setShape(null); return; }
        if ((shape.mode === 'plot' || shape.mode === 'road') && e.key === 'Backspace') { e.preventDefault(); shapeActions.undoPoint(); return; }
        if (shape.mode === 'edit' && shape.sel && (e.key === 'Delete') && !cv) {
          const s0 = shape.sel, isNew = s0.kind === 'plot' ? Boolean(ad.newPlots?.[s0.id]) : true;
          if (isNew) { e.preventDefault(); shapeActions.remove(s0); }
          return;
        }
        const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (mv && shape.mode === 'edit' && shape.sel) {
          const pts = shapePts(geoView, shape.sel); if (!pts) return;
          e.preventDefault(); const st = e.shiftKey ? 10 : 1;
          commitShape(shape.sel, pts.map(([x, y]) => [x + mv[0] * st, y + mv[1] * st]));
          return;
        }
      }
      if (e.key !== 'Escape') return;
      if (admin && cv) { setCv(null); return; }
      if (form) setForm(false); else if (unit != null) closeUnit(); else if (closedPlot != null) setClosedPlot(null);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [form, unit, closedPlot, closeUnit, admin, cv, undo, redo, shape, shapeActions, shapePts, commitShape, geoView, ad.newPlots]);

  const onTap = ({ id, dm, tk, sk, x, y, multi, keep }) => {
    if (admin && shape) {
      if (shape.mode === 'decor') {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        setSel(null); setSelD(null); setCv(null);
        if (shape.tool === 'tree') shapeActions.plantTree(x, y);
        else if (shape.tool === 'car') shapeActions.carPoint(x, y);
        else if (shape.tool === 'dash') shapeActions.dashPoint(x, y);
        else setShape(s => ({ ...s, sel: null }));
        return;
      }
      if (shape.mode === 'plot' || shape.mode === 'road') { if (Number.isFinite(x) && Number.isFinite(y)) setShape(s => ({ ...s, draft: [...(s.draft || []), [Math.round(x * 10) / 10, Math.round(y * 10) / 10]] })); return; }
      const pid = id != null ? id : tk && /^n\d+$/.test(tk) ? +tk.slice(1) : null;
      const road = sk && /^(rd\d+|nr:)/.test(sk) ? (sk.startsWith('nr:') ? 'nr:' + sk.split(':')[1] : sk) : null;
      const nameRoad = tk && /^xtr/.test(tk) && ad.newRoads?.[tk.slice(3)] ? 'nr:' + tk.slice(3) : null;
      setSelD(null);
      // a road name / dimension / any text: open the text toolbar (size, colour, B I U, rotate) right here
      if (tk && !/^n\d+$/.test(tk)) {
        setCv({ kind: 'text', key: tk });
        if (nameRoad) { setSel(null); setShape(s => ({ ...s, sel: { kind: 'road', key: nameRoad } })); }
        return;
      }
      setCv(null);
      if (nameRoad) { setSel(null); setShape(s => ({ ...s, sel: { kind: 'road', key: nameRoad } })); }
      else if (pid != null) { setSel(pid); setShape(s => ({ ...s, sel: { kind: 'plot', id: pid } })); }
      else if (road) { setSel(null); setShape(s => ({ ...s, sel: { kind: 'road', key: road } })); }
      else { setSel(null); setShape(s => ({ ...s, sel: null })); }
      return;
    }
    if (admin) {
      const it = tk ? { kind: 'text', key: tk } : (id != null && !dm) ? { kind: 'plot', id } : sk && !dm ? { kind: 'shape', key: sk } : null;
      const ik = o => o.kind + ':' + (o.kind === 'plot' ? o.id : o.key);
      if (keep && it && cv?.items?.length > 1 && cv.items.some(o => ik(o) === ik(it))) return;
      // Multi-select: Shift / Ctrl / Cmd click (or the Multi-select button) adds or removes items.
      if (multi && it && !addMode) {
        const cur = cv ? (cv.items || [cv]) : [];
        const has = cur.some(o => ik(o) === ik(it));
        const items = has ? cur.filter(o => ik(o) !== ik(it)) : [...cur, it];
        setSel(null); setSelD(null);
        setCv(items.length ? { ...items[items.length - 1], items } : null);
        return;
      }
      if (addMode) { const [n, k] = addDm(ad, x, y); setAdH(n); setAddMode(false); setSel(null); setSelD(k); setCv({ kind: 'text', key: 'dm:' + k }); }
      else if (tk) {
        setCv({ kind: 'text', key: tk });
        // Plot number text also opens that plot in the existing editor; dimension text opens its editor.
        if (/^n\d+$/.test(tk)) { setSelD(null); setSel(+tk.slice(1)); }
        else if (tk.startsWith('dm:')) { setSel(null); setSelD(tk.slice(3)); }
        else { setSel(null); setSelD(null); }
      }
      else if (dm) { setSel(null); setSelD(dm); }
      else if (id != null) { setSelD(null); setSel(id); setCv({ kind: 'plot', id }); }
      else if (sk) { setSel(null); setSelD(null); setCv({ kind: 'shape', key: sk }); }
      else clearSel();
      return;
    }
    if (id == null) { setSel(null); return; }
    const plotStatus = status[id] || 'a';
    if (plotStatus === 'b' || plotStatus === 's') {
      setForm(false);
      setUnit(null);
      setSel(null);
      setClosedPlot({ id, status: plotStatus });
      return;
    }
    setClosedPlot(null);
    setSel(id);
    setUnit(id);
    setForm(false);
  };

  return (
    <>
      <PlotMap ref={mapRef} backToProject={backToProject} geometry={geoView} shape={admin ? shape : null} shapeActions={shapeActions} projectName={geometry.projectName} layoutName={geometry.layoutName} ax={ax} status={status} details={plotDetails} filt={filt} setFilt={setFilt} sel={selLive} selD={selD} setSel={setSel}
        onTap={onTap} admin={admin} addMode={addMode} adminEnquiries={adminEnquiries} cv={cv} setCv={setCv} setAd={setAdH}
        history={{ undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0 }}
        onOpen3D={geometry.show3D ? () => setShow3D(true) : undefined}>
        {syncNote ? <div className="sync-note" role="alert">{syncNote}</div> : savedAt ? <div className="sync-note ok" role="status">✓ Saved — everyone can see this change</div> : null}
        {!userMode && !checkingUserSession && <AdminPanel allGeometries={GEOMETRIES} employeeSession={Boolean(employeeToken)} employeeToken={employeeToken} geometry={geoView} shape={shape} shapeActions={shapeActions} shapePts={shapePts} panel={panel} setPanel={setPanel} ax={ax} setAd={setAdH} setCv={setCv} sel={selLive} selD={selD} status={status} setStatus={setStatus} initialAdminPin={adminPin} cv={cv}
          addMode={addMode} setAddMode={setAddMode} clearSel={clearSel} onAdminAuth={handleAdminAuth} onAdminExit={() => { setAdminEnquiries([]); setCv(null); }} />}
      </PlotMap>
      {closedPlot != null && <PlotStatusModal id={closedPlot.id} status={closedPlot.status} ax={ax}
        customer={valueForPlot(plotDetails, geometry, closedPlot.id) || {}}
        onClose={() => setClosedPlot(null)} />}
      {unit != null && plotIds.has(unit) && !form && (
        <UnitModal id={unit} ax={ax} status={status[unit]} setAd={setAdH} admin={adminAuthenticated && !employeeToken} onClose={closeUnit} onEnquire={() => setForm(true)}
          reservedCustomers={valueForPlot(plotDetails, geometry, unit)?.reservedCustomers || []}
          onViewMap={() => { const id = unit; setUnit(null); setSel(id); mapRef.current.focusOn(id); }} />
      )}
      {form && unit != null && plotIds.has(unit) && <EnquiryModal id={unit} ax={ax} onClose={() => setForm(false)} />}
      {show3D && <Suspense fallback={null}><View3D geometry={geoView} ax={ax} status={status} onClose={() => setShow3D(false)} onDetails={id => { setShow3D(false); onTap({ id }); }} /></Suspense>}
    </>
  );
}


export default function App({ projectSlug = 'velavan_nagar', backTo = '' }) {
  const staticGeometry = GEOMETRIES[projectSlug];
  const [dynamicGeometry, setDynamicGeometry] = useState(null);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    if (staticGeometry) { setDynamicGeometry(null); setLoadError(''); return; }
    let cancelled = false;
    fetch('/api/projects', { cache: 'no-store' })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.ok) throw new Error(data.error || 'Could not load this project.');
        const project = (data.projects || []).find(item => item.slug === projectSlug || item.route === '/' + projectSlug);
        if (!project?.geometry?.P?.length) throw new Error('Project map was not found.');
        if (!cancelled) setDynamicGeometry(styleCreatedGeometry({
          ...project.geometry,
          key: project.geometry.key || project.slug,
          projectId: project.project_id,
          projectName: project.name,
          layoutName: project.layout || (project.name + ' layout'),
          compact: true,
        }));
      })
      .catch(error => { if (!cancelled) setLoadError(error.message || 'Could not load project map.'); });
    return () => { cancelled = true; };
  }, [projectSlug, staticGeometry]);

  const geometry = staticGeometry || dynamicGeometry;
  if (!geometry) return <main className="project-load-state"><div><strong>{loadError ? 'Project unavailable' : 'Loading plot map…'}</strong><p>{loadError || 'Please wait while we load the interactive layout.'}</p><a href="/plot_lists">Back to Plot Lists</a></div></main>;
  return <PlotMapApp geometry={geometry} backToProject={staticGeometry ? '/' + projectSlug : (backTo || '/plot_lists')} />;
}

// Usual road width on this map (for a new road): middle width of its straight roads.
function typicalRoadW(g) {
  const w = (g.G?.base || []).map(d => quadInfo(pathToPts(d))?.width).filter(v => v > 5).sort((a, b) => a - b);
  return w.length ? Math.round(w[Math.floor(w.length / 2)]) : 80;
}

// Keep a drawn road's name in the middle of the road, along it.
function withRoadName(a, k) {
  const xk = 'xtr' + k, cur = a.extraTexts?.[xk];
  if (!cur) return a;
  const pos = roadLabelPos(a.newRoads?.[k]?.line); if (!pos) return a;
  return { ...a, extraTexts: { ...a.extraTexts, [xk]: { ...cur, x: pos.x, y: pos.y, r: pos.r } } };
}
