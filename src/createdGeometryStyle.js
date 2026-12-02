// Grace City look for projects made in Create Plots: tidy AI-traced plot
// outlines, then add road centre lines, moving cars and trees around the layout.
// Runs in the browser when the map loads, so every created project (old and new)
// gets it without re-analysing. Canvas coordinates are kept as they are, so saved
// admin edits (dimensions, positions) still line up.

const num = v => Math.round(v * 10) / 10;
const parsePts = s => String(s || '').trim().split(/\s+/).map(p => p.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite));
const pathPts = d => (String(d || '').match(/-?\d+(?:\.\d+)?/g) || []).map(Number).reduce((a, n, i, arr) => (i % 2 ? a : a.concat([[n, arr[i + 1]]])), []);
const toPath = pts => 'M' + pts.map(([x, y]) => num(x) + ',' + num(y)).join('L') + 'Z';
const area = pts => Math.abs(pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0)) / 2;

// ---- 1. Tidy plot outlines -------------------------------------------------
// a) corners of neighbouring plots that almost touch become one shared corner;
// b) edges that are almost horizontal / vertical are straightened, but only when
//    the corners involved are already close, so real slanted rows stay slanted.
function tidyPlots(P, W) {
  const tol = Math.max(3, W * 0.006);
  const polys = P.map(r => parsePts(r[3]));
  const verts = []; const ref = polys.map(pts => pts.map(([x, y]) => { verts.push([x, y]); return verts.length - 1; }));
  // cluster corners (grid buckets for speed)
  const parent = verts.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const cell = tol, buckets = new Map(), key = (gx, gy) => gx + ':' + gy;
  verts.forEach(([x, y], i) => { const k = key(Math.floor(x / cell), Math.floor(y / cell)); (buckets.get(k) || buckets.set(k, []).get(k)).push(i); });
  verts.forEach(([x, y], i) => {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) (buckets.get(key(gx + dx, gy + dy)) || []).forEach(j => {
      if (j > i && Math.hypot(verts[j][0] - x, verts[j][1] - y) <= tol) parent[find(j)] = find(i);
    });
  });
  const groups = new Map();
  verts.forEach((v, i) => { const r = find(i); (groups.get(r) || groups.set(r, []).get(r)).push(i); });
  const pos = new Map();
  groups.forEach((ids, r) => pos.set(r, [ids.reduce((s, i) => s + verts[i][0], 0) / ids.length, ids.reduce((s, i) => s + verts[i][1], 0) / ids.length]));
  // straighten near-axis edges (union x or y of the two corner groups)
  const axis = (k) => {
    const par = new Map(), f = a => { while (par.get(a) !== a) a = par.get(a); return a; };
    const members = new Map();
    pos.forEach((_, r) => { par.set(r, r); members.set(r, [r]); });
    ref.forEach(ids => ids.forEach((id, n) => {
      const a = find(id), b = find(ids[(n + 1) % ids.length]); if (a === b) return;
      const pa = pos.get(a), pb = pos.get(b), along = Math.abs(pa[1 - k] - pb[1 - k]), across = Math.abs(pa[k] - pb[k]);
      if (along < tol * 2 || across > along * 0.05 || across > tol) return;   // only short offsets on clear axis edges
      const ra = f(a), rb = f(b); if (ra === rb) return;
      const all = members.get(ra).concat(members.get(rb)), vals = all.map(r => pos.get(r)[k]);
      if (Math.max(...vals) - Math.min(...vals) > tol) return;                // never let a row drift
      par.set(rb, ra); members.set(ra, all); members.delete(rb);
    }));
    members.forEach(list => { const m = list.reduce((s, r) => s + pos.get(r)[k], 0) / list.length; list.forEach(r => { pos.get(r)[k] = m; }); });
  };
  axis(1); axis(0);
  return P.map((row, i) => {
    const pts = ref[i].map(id => pos.get(find(id))).filter((p, n, a) => n === 0 || Math.hypot(p[0] - a[n - 1][0], p[1] - a[n - 1][1]) > 0.5);
    if (pts.length < 3 || area(pts) < area(polys[i]) * 0.5) return row;      // safety: keep the original if tidying broke it
    const s = pts.map(([x, y]) => num(x) + ',' + num(y)).join(' ');
    return [row[0], row[1], row[2], s, ...row.slice(4)];
  });
}

// ---- 2. Road centre lines (also used as car lanes) -------------------------
function centreLine(pts) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0; pts.forEach(([x, y]) => { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); });
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang);
  const t = pts.map(([x, y]) => (x - mx) * ux + (y - my) * uy), w = pts.map(([x, y]) => -(x - mx) * uy + (y - my) * ux);
  const len = Math.max(...t) - Math.min(...t), wid = Math.max(...w) - Math.min(...w);
  if (len < wid * 3) return null;                                               // not a road strip
  const off = (Math.max(...w) + Math.min(...w)) / 2, a = Math.min(...t) + wid * 0.5, b = Math.max(...t) - wid * 0.5;
  const at = s => [mx + ux * s - uy * off, my + uy * s + ux * off];
  return { line: [at(a), at(b)].map(p => p.map(num)), width: wid };
}

// ---- 3. Trees around the outside of the layout (and in parks) --------------
function makeTrees(plots, roads, parks, W, H) {
  const c = Math.max(4, W / 420), gw = Math.ceil(W / c) + 8, gh = Math.ceil(H / c) + 8;
  const grid = new Uint8Array(gw * gh), at = (x, y) => y * gw + x;
  const fill = (pts, v) => {                                                    // scanline fill of one polygon
    const ys = pts.map(p => p[1]); const y0 = Math.max(0, Math.floor(Math.min(...ys) / c)), y1 = Math.min(gh - 1, Math.ceil(Math.max(...ys) / c));
    for (let gy = y0; gy <= y1; gy++) {
      const yy = (gy + 0.5) * c, xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > yy) !== (yj > yy)) xs.push(xi + (yy - yi) * (xj - xi) / (yj - yi)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let gx = Math.max(0, Math.round(xs[k] / c)); gx <= Math.min(gw - 1, Math.round(xs[k + 1] / c)); gx++) grid[at(gx, gy)] |= v;
    }
  };
  plots.forEach(p => fill(p, 1)); parks.forEach(p => fill(p, 1)); roads.forEach(p => fill(p, 2));
  const grow = (src, r) => { const out = new Uint8Array(src.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (src[at(x, y)]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < gw && Y < gh && dx * dx + dy * dy <= r * r) out[at(X, Y)] = 1; } return out; };
  const shrink = (src, r) => { const inv = src.map(v => (v ? 0 : 1)); return grow(inv, r).map(v => (v ? 0 : 1)); };
  const solid = shrink(grow(grid.map(v => (v ? 1 : 0)), 3), 3);                // close small gaps between plots and roads
  const ring1 = grow(solid, 2), ring2 = grow(solid, 4), nearPlot = grow(grid.map(v => (v & 1 ? 1 : 0)), 7);
  const spacing = W * 0.0175, r = Math.max(5, W * 0.0037), trees = [], taken = new Map(), tk = (x, y) => Math.floor(x / spacing) + ':' + Math.floor(y / spacing);
  const free = (x, y, d) => { const gx = Math.floor(x / spacing), gy = Math.floor(y / spacing); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [px, py] of taken.get((gx + a) + ':' + (gy + b)) || []) if (Math.hypot(px - x, py - y) < d) return false; return true; };
  const put = (x, y, rr) => { trees.push([num(x), num(y), num(rr)]); const k = tk(x, y); (taken.get(k) || taken.set(k, []).get(k)).push([x, y]); };
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const i = at(x, y); if (!ring2[i] || ring1[i] || !nearPlot[i]) continue;
    const px = (x + 0.5) * c, py = (y + 0.5) * c; if (free(px, py, spacing)) put(px, py, r);
  }
  parks.forEach((pts, n) => {                                                   // a few trees inside each park
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), step = spacing * 1.6;
    for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
      const jx = x + Math.sin(x * 12.9 + y * 7.1 + n) * step * 0.3, jy = y + Math.cos(x * 4.3 + y * 9.7 + n) * step * 0.3;
      let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > jy) !== (yj > jy) && jx < (xj - xi) * (jy - yi) / (yj - yi) + xi) inside = !inside; }
      if (inside && free(jx, jy, spacing * 0.8)) put(jx, jy, r * 0.85);
    }
  });
  return trees;
}

export function styleCreatedGeometry(geo) {
  if (!geo?.P?.length || geo.styled) return geo;
  const W = geo.canvasWidth || geo.bounds?.width || 2000, H = geo.canvasHeight || geo.bounds?.height || 2000;
  let P = geo.P;
  try { P = tidyPlots(geo.P, W); } catch (_) { P = geo.P; }
  const G = geo.G || {};
  const roads = (G.base || []).map(pathPts).filter(p => p.length > 2);
  const parks = (G.park || []).map(pathPts).filter(p => p.length > 2);
  const plots = P.map(r => parsePts(r[3])).filter(p => p.length > 2);
  const lanes = roads.map(centreLine).filter(Boolean);
  let trees = G.trees || [];
  try { if (!trees.length) trees = makeTrees(plots, roads, parks, W, H); } catch (_) { trees = []; }
  const all = plots.flat().concat(roads.flat(), parks.flat(), trees.map(t => [t[0], t[1]]));
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]), pad = W * 0.03;
  const bounds = all.length ? { x: num(Math.min(...xs) - pad), y: num(Math.min(...ys) - pad), width: num(Math.max(...xs) - Math.min(...xs) + pad * 2), height: num(Math.max(...ys) - Math.min(...ys) + pad * 2) } : geo.bounds;
  // Text, strokes and dashes are sized in map units for Grace City (median plot ~129 units across).
  // Scale them to this layout's plot size so numbers and dimensions stay as compact as Grace City.
  const shorts = plots.map(pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); }).sort((a, b) => a - b);
  const textScale = shorts.length ? Math.max(0.25, Math.min(1.6, shorts[shorts.length >> 1] / 129)) : 1;
  return {
    ...geo, styled: true, P, bounds, textScale,
    G: { ...G, base: G.base || [], park: G.park || [], misc: G.misc || [], dash: (G.dash && G.dash.length) ? G.dash : lanes.map(l => 'M' + l.line[0].join(',') + 'L' + l.line[1].join(',')), trees },
    cars: geo.cars || lanes.filter(l => Math.hypot(l.line[1][0] - l.line[0][0], l.line[1][1] - l.line[0][1]) > W * 0.08).map(l => l.line),
    carScale: geo.carScale || Math.max(0.35, Math.min(1, W / 4000)),
    mapClass: geo.mapClass || 'grace-map', showTrees: true, show3D: true,
  };
}
