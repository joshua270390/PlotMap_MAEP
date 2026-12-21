// Plots of a project for the Quotations module: number, area (as on the map, with Admin edits),
// dimensions by side and current status. Loads the map code only when a quotation is being made.
import { GEOMETRIES } from './geometries.js';
import { styleCreatedGeometry } from './createdGeometryStyle.js';
import { fetchServerAd, makeApi, AD0 } from './adminData.js';
import { applyShapes, plotDims } from './shapeEdits.js';
import { valueForPlot } from './plotKeys.js';
import { areaFromDims } from './quoteCalc.js';

const NAMES = { a: 'Available', r: 'Reserved', b: 'Booked', s: 'Sold' };
const toName = v => (['Available', 'Reserved', 'Booked', 'Sold'].includes(v) ? v : NAMES[v] || 'Available');

let customCache = null;
async function customProjects() {
  if (!customCache) customCache = fetch('/api/projects', { cache: 'no-store' }).then(r => r.json()).then(d => (d.projects || []).filter(p => p.customProjectId != null && p.geometry?.P?.length)).catch(() => []);
  return customCache;
}

// [{ key, name, layout }] for the project picker.
export async function listProjects() {
  const built = Object.values(GEOMETRIES).map(g => ({ key: g.key, name: g.projectName, layout: g.layoutName || '' }));
  const extra = (await customProjects()).map(p => ({ key: p.geometry.key || p.slug, name: p.name, layout: p.layout || '' }));
  return [...built, ...extra.filter(e => !built.some(b => b.key === e.key))];
}

async function geometryFor(key) {
  if (GEOMETRIES[key]) return GEOMETRIES[key];
  const p = (await customProjects()).find(x => (x.geometry.key || x.slug) === key);
  if (!p) throw new Error('Project map was not found.');
  return styleCreatedGeometry({ ...p.geometry, key: p.geometry.key || p.slug, projectId: p.project_id, projectName: p.name, layoutName: p.layout || (p.name + ' layout'), compact: true });
}

export async function loadProjectPlots(key, auth = {}) {
  const geometry = await geometryFor(key);
  let ad = AD0();
  try { const s = await fetchServerAd(geometry); if (s.data) ad = s.data; } catch { /* map edits not reachable: plan values */ }
  const geo = applyShapes(geometry, ad), ax = makeApi(ad, geo);
  let plotsDb = {};
  try {
    const headers = auth.employeeToken ? { 'x-employee-token': auth.employeeToken } : auth.pin ? { 'x-admin-pin': auth.pin } : {};
    const r = await fetch('/api/plots?project_id=' + encodeURIComponent(geometry.projectId) + '&_=' + Date.now(), { headers, cache: 'no-store' });
    const j = await r.json(); if (j.ok) plotsDb = j.plots || {};
  } catch { /* status unknown */ }
  const plots = geo.P.map(p => {
    const dims = plotDims(ax, p[0]), mapArea = Math.round((+ax.areaOf(p[0]) || 0) * 100) / 100, dimsArea = areaFromDims(dims);
    // No Sq.ft on the map: use the area worked out from the plot's four dimensions.
    return { id: String(p[0]), label: ax.lbl(p[0]), area: mapArea || dimsArea, fromDims: !mapArea && dimsArea > 0, dims, status: toName(valueForPlot(plotsDb, geometry, p[0])) };
  }).sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
  return { project: { key: geometry.key, name: geometry.projectName, layout: geometry.layoutName || '' }, rate: +ad.rate || 0, plots };
}
