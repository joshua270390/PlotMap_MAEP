// Admin edits (plot number, area, position, dimension labels). Same storage key and shape as the old PHP version.
import { P as V_P, DM as V_DM } from './data.js';
import { RATE } from './config.js';

export const AKEY = 'velavan-plot-admin-v1';
// Existing projects keep their old keys; any new project gets its own key automatically.
export const projectKey = geometry => !geometry?.key || geometry.key === 'velavan_nagar' ? AKEY : geometry.key === 'saraswathi_garden' ? 'saraswathi-gardens-plot-admin-v1' : geometry.key === 'shanmuga_avenue' ? 'shanmuga-avenue-plot-admin-v1' : geometry.key.replace(/_/g, '-') + '-plot-admin-v1';
const modelFor = geometry => {
  const P = geometry?.P || V_P;
  const AREAS = {}, POS = {};
  P.forEach(([id, x, y, , area]) => { AREAS[id] = area; POS[id] = [x, y]; });
  return { P, DM: geometry?.compact ? (geometry.LB || []) : (geometry?.DM || V_DM), AREAS, POS };
};
export const AD0 = () => ({ lbl: {}, area: {}, pos: {}, dm: {}, dmDel: [], dmAdd: [], colors: {}, mapColors: {}, plotDetails: {}, textStyles: {}, shapeFills: {}, textOverrides: {}, extraTexts: {}, rate: 0 });
export const loadAd = geometry => { try { return Object.assign(AD0(), JSON.parse(localStorage.getItem(projectKey(geometry)) || '{}')); } catch (_) { return AD0(); } };
export const saveAd = (ad, geometry) => { try { localStorage.setItem(projectKey(geometry), JSON.stringify(ad)); } catch (_) {} };

const inPoly = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const pathPts = d => (String(d).match(/-?\d+(?:\.\d+)?/g) || []).map(Number).reduce((a, n, i, arr) => (i % 2 ? a : a.concat([[n, arr[i + 1]]])), []);
// Open land with no plot number (park / green area): dimension labels there are hidden when the layout asks for it.
const openLandTest = (geometry, P) => {
  if (!geometry?.noOpenLandDims) return () => false;
  const parks = (geometry.G?.park || []).map(pathPts).filter(p => p.length > 2);
  const plots = P.map(p => String(p[3] || '').trim().split(/\s+/).map(q => q.split(',').map(Number))).filter(p => p.length > 2);
  return (x, y) => parks.some(pts => inPoly(x, y, pts)) && !plots.some(pts => inPoly(x, y, pts));
};

export function makeApi(ad, geometry) {
  const { P, DM, AREAS, POS } = modelFor(geometry);
  const onOpenLand = openLandTest(geometry, P);
  const lbl = id => { const v = ad.lbl[id]; return v != null && v !== '' ? String(v) : String(geometry?.plotLabels?.[id] ?? id); };
  const areaOf = id => { const v = ad.area[id]; return v != null ? +v : AREAS[id]; };
  const posOf = id => ad.pos[id] || POS[id];
  const findId = v => { v = String(v).trim(); if (!v) return null; const p = P.find(a => lbl(a[0]) === v); return p ? p[0] : null; };
  const dmList = () => {
    const L = [];
    DM.forEach((d, i) => {
      if (ad.dmDel.includes(i)) return;
      const o = ad.dm[i];
      L.push(o ? { k: 'b' + i, ...o } : { k: 'b' + i, t: d[0], x: d[1], y: d[2], r: d[3] });
    });
    ad.dmAdd.forEach((d, i) => { if (d) L.push({ k: 'a' + i, t: d[0], x: d[1], y: d[2], r: d[3] }); });
    return L.filter(d => !onOpenLand(+d.x, +d.y));
  };
  // Road names and other map texts: changed words (textOverrides) and pasted copies (extraTexts).
  const textOf = (key, original) => { const v = ad.textOverrides?.[key]; return v != null && v !== '' ? String(v) : original; };
  const xtList = () => Object.entries(ad.extraTexts || {}).filter(([, v]) => v).map(([k, v]) => ({ k, ...v }));
  return { ad, geometry, lbl, areaOf, posOf, findId, dmList, textOf, xtList, rate: +ad.rate || RATE };
}

const clone = ad => JSON.parse(JSON.stringify(ad));
export function setPlot(ad, id, { nv, av, xv, yv }, geometry) {
  const { AREAS, POS } = modelFor(geometry);
  const n = clone(ad), b = POS[id];
  if (nv === String(id)) delete n.lbl[id]; else n.lbl[id] = nv;
  if (av === AREAS[id]) delete n.area[id]; else n.area[id] = av;
  if (xv === b[0] && yv === b[1]) delete n.pos[id]; else n.pos[id] = [xv, yv];
  return n;
}
export function revertPlot(ad, id, geometry) { const n = clone(ad); delete n.lbl[id]; delete n.area[id]; delete n.pos[id]; return n; }
export function setDm(ad, k, o) {
  const n = clone(ad), i = +k.slice(1);
  if (k[0] === 'b') n.dm[i] = o; else n.dmAdd[i] = [o.t, o.x, o.y, o.r];
  return n;
}
export function delDm(ad, k) {
  const n = clone(ad), i = +k.slice(1);
  if (k[0] === 'b') { delete n.dm[i]; if (!n.dmDel.includes(i)) n.dmDel.push(i); } else n.dmAdd[i] = null;
  return n;
}
export function addDm(ad, x, y) {
  const n = clone(ad);
  n.dmAdd.push(['36', Math.round(x * 10) / 10, Math.round(y * 10) / 10, -90.8]);
  return [n, 'a' + (n.dmAdd.length - 1)];
}

// ---- Shared edits on the server (everyone sees the same map) ----
export const serverKey = geometry => geometry?.key || 'velavan_nagar';
export async function fetchServerAd(geometry) {
  const r = await fetch('/api/map-edits?project=' + encodeURIComponent(serverKey(geometry)), { cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || 'Could not load map edits.');
  return { data: j.data ? Object.assign(AD0(), j.data) : null, updatedAt: j.updated_at || null };
}
// base = updated_at of the server copy these edits were built on (null when the server had none).
// The server refuses the save (409) if someone else saved in between; the caller then merges and retries.
export async function pushServerAd(ad, geometry, auth, base) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth.employeeToken) headers['x-employee-token'] = auth.employeeToken; else headers['x-admin-pin'] = auth.adminPin;
  try {
    const r = await fetch('/api/map-edits', { method: 'PUT', headers, cache: 'no-store', body: JSON.stringify({ project: serverKey(geometry), project_id: geometry?.projectId ?? null, data: ad, base: base ?? null }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) return { ok: true, updatedAt: j.updated_at };
    return { ok: false, status: r.status, code: j.code || '', error: j.error || 'Could not save map changes.' };
  } catch (e) { return { ok: false, status: 0, code: 'network', error: 'No internet connection. Map changes will be saved when you are back online.' }; }
}
// Re-open this tab's Admin session with the saved PIN (after sleep / a lost heartbeat).
// Fails with 409 when a different device is now the signed-in Admin.
export async function reclaimAdmin(pin) {
  if (!pin) return { ok: false, status: 401 };
  try {
    const r = await fetch('/api/admin-auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', body: JSON.stringify({ pin }) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok && !!j.ok, status: r.status, error: j.error || '' };
  } catch { return { ok: false, status: 0 }; }
}
// Last server copy this browser saw, so offline/unsaved edits can be merged later.
const baseKey = geometry => projectKey(geometry) + '-server-base';
export const loadBase = geometry => { try { const o = JSON.parse(localStorage.getItem(baseKey(geometry)) || 'null'); return o && 'stamp' in o ? { data: Object.assign(AD0(), o.data || {}), stamp: o.stamp } : null; } catch (_) { return null; } };
export const saveBase = (geometry, data, stamp) => { try { localStorage.setItem(baseKey(geometry), JSON.stringify({ data, stamp })); } catch (_) {} };
export const backupLocal = (geometry, ad) => { try { localStorage.setItem(projectKey(geometry) + '-backup-' + Date.now(), JSON.stringify(ad)); } catch (_) {} };

// ---- Copy / paste of map texts (road names, dimensions, labels) ----
// Where a text sits and what it says, from its data-tk key.
export function textSource(ax, key) {
  const g = ax.geometry || {}, st = ax.ad.textStyles?.[key] || {};
  let o = null;
  if (key.startsWith('dm:')) { const d = ax.dmList().find(x => x.k === key.slice(3)); if (d) o = { t: String(d.t), x: +d.x, y: +d.y, r: +d.r || 0, kind: 'dm' }; }
  else if (/^lb\d+$/.test(key)) { const d = (g.LB || [])[+key.slice(2)]; if (d) o = { t: ax.textOf(key, d[0]), x: d[1], y: d[2], r: d[3] || 0, cls: 'saraswathi-dimension' + (/ROAD/i.test(d[0]) ? ' road-name' : '') }; }
  else if (/^rl\d+$/.test(key)) { const d = (g.roadLabels || [])[+key.slice(2)]; if (d) o = { t: ax.textOf(key, d.text), x: d.x, y: d.y, r: d.rotate || 0, cls: 'road-label' }; }
  else if (/^dl\d+$/.test(key)) { const d = (g.dimensionLabels || [])[+key.slice(2)]; if (d) o = { t: ax.textOf(key, d.text), x: d.x, y: d.y, r: d.rotate || 0, cls: 'dimension-label' }; }
  else if (key.startsWith('xt')) { const d = ax.ad.extraTexts?.[key]; if (d) o = { t: d.t, x: d.x, y: d.y, r: d.r || 0, cls: d.cls || 'road-label' }; }
  if (!o) return null;
  const { dx, dy, ...style } = st;
  return { ...o, x: Math.round((o.x + (+dx || 0)) * 10) / 10, y: Math.round((o.y + (+dy || 0)) * 10) / 10, style };
}
export const copyableText = key => /^(dm:|lb\d|rl\d|dl\d|xt)/.test(key);
// Paste copies a little down-right of the original. Returns [ad, new keys].
// place(x, y, off) -> [x, y]: where a copy of a text at x, y goes (keeps it inside its own plot).
export function pasteTexts(ad, clip, step = 1, place) {
  const n = clone(ad); n.extraTexts = { ...(n.extraTexts || {}) }; n.textStyles = { ...(n.textStyles || {}) }; n.dmAdd = [...(n.dmAdd || [])];
  const keys = [], off = 26 * step, stamp = Date.now().toString(36);
  clip.forEach((c, i) => {
    const [px, py] = place ? place(c.x, c.y, off) : [c.x + off, c.y + off];
    const x = Math.round(px * 10) / 10, y = Math.round(py * 10) / 10;
    let key;
    if (c.kind === 'dm') { n.dmAdd.push([c.t, x, y, c.r]); key = 'dm:a' + (n.dmAdd.length - 1); }
    else { key = 'xt' + stamp + i; n.extraTexts[key] = { t: c.t, x, y, r: c.r, cls: c.cls }; }
    if (c.style && Object.keys(c.style).length) n.textStyles[key] = { ...c.style }; else delete n.textStyles[key];
    keys.push(key);
  });
  return [n, keys];
}
// Change the words of a map text.
export function setTextWords(ad, ax, key, t) {
  if (key.startsWith('dm:')) { const d = ax.dmList().find(x => x.k === key.slice(3)); return d ? setDm(ad, d.k, { t, x: d.x, y: d.y, r: d.r }) : ad; }
  if (key.startsWith('xt')) { const cur = ad.extraTexts?.[key]; return cur ? { ...ad, extraTexts: { ...ad.extraTexts, [key]: { ...cur, t } } } : ad; }
  const o = { ...(ad.textOverrides || {}) }; if (t === '' || t == null) delete o[key]; else o[key] = t;
  return { ...ad, textOverrides: o };
}
// Remove pasted texts / added dimensions.
export function deleteTexts(ad, keys) {
  let n = clone(ad); n.extraTexts = { ...(n.extraTexts || {}) };
  keys.forEach(k => {
    if (k.startsWith('xt')) delete n.extraTexts[k];
    else if (k.startsWith('dm:')) n = { ...delDm(n, k.slice(3)), extraTexts: n.extraTexts };
    if (n.textStyles) delete n.textStyles[k];
  });
  return n;
}
