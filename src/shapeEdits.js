// Shape edits made in Admin / Employee studio: plot boundaries, roads, new plots and new roads.
// Saved inside the shared map edits (ad), so they work for every project and sync like other edits.
//   ad.plotPts  { [plotId]: "x,y x,y …" }      changed boundary of a plot
//   ad.newPlots { [plotId]: { pts, area } }     plots drawn in the studio
//   ad.roadPts  { ['rd' + i]: "x,y x,y …" | "" } changed road shape ("" = road removed)
//   ad.newRoads { [key]: { line: [[x,y]…], w } } roads drawn in the studio (centre line + width)

export const parsePts = s => String(s || '').trim().split(/\s+/).filter(Boolean).map(p => p.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite));
const r1 = n => Math.round(n * 10) / 10;
export const ptsStr = pts => pts.map(([x, y]) => r1(x) + ',' + r1(y)).join(' ');
const pathOf = pts => 'M' + pts.map(([x, y]) => r1(x) + ',' + r1(y)).join('L') + 'Z';

// A road path that is one simple outline of straight lines (M … L … Z) can be edited point by point.
export function pathToPts(d) {
  const s = String(d || '').trim();
  if (!/^M[^MmCcQqAaSsTtHhVv]*Z?$/i.test(s) || /[a-y]/.test(s.replace(/[eE]/g, ''))) return null;
  const n = (s.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) || []).map(Number);
  if (n.length < 6 || n.length % 2) return null;
  const pts = []; for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]);
  return pts.length <= 80 ? pts : null;
}

export function polyArea(pts) { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(a / 2); }
// Where the plot number sits: centre of the outline.
export function centroid(pts) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const f = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
    a += f; cx += (pts[j][0] + pts[i][0]) * f; cy += (pts[j][1] + pts[i][1]) * f;
  }
  if (Math.abs(a) < 1e-6) { const n = pts.length || 1; return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n]; }
  return [cx / (3 * a), cy / (3 * a)];
}

// A drawn road: one straight strip per piece of the centre line, a little longer so turns have no gaps.
export function roadPieces(line, w) {
  // One clean outline for the whole road: the two edges meet at each turn (mitred; very sharp turns are cut flat).
  const h = Math.max(4, +w || 60) / 2;
  const L = (line || []).filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) >= 1);
  if (L.length < 2) return [];
  const dirs = L.slice(1).map((b, i) => { const a = L[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; });
  const left = [], right = [];
  L.forEach((p, i) => {
    const d0 = dirs[Math.max(0, i - 1)], d1 = dirs[Math.min(dirs.length - 1, i)];
    const n0 = [-d0[1], d0[0]], n1 = [-d1[1], d1[0]];
    if (i === 0 || i === L.length - 1) { const n = i === 0 ? n1 : n0; left.push([p[0] + n[0] * h, p[1] + n[1] * h]); right.push([p[0] - n[0] * h, p[1] - n[1] * h]); return; }
    const mx = n0[0] + n1[0], my = n0[1] + n1[1], ml = Math.hypot(mx, my);
    const cos = ml / 2; // cos of half the turn
    if (ml < 1e-6 || 1 / cos > 4) {
      // very sharp turn: cut the outside corner flat, inside uses a short mitre
      const turnL = d0[0] * d1[1] - d0[1] * d1[0] > 0; // turning to the left side?
      const out0 = turnL ? [-n0[0], -n0[1]] : n0, out1 = turnL ? [-n1[0], -n1[1]] : n1;
      const outer = [[p[0] + out0[0] * h, p[1] + out0[1] * h], [p[0] + out1[0] * h, p[1] + out1[1] * h]];
      const inner = [p[0] - (out0[0] + out1[0]) / 2 * h, p[1] - (out0[1] + out1[1]) / 2 * h];
      if (turnL) { left.push(inner); right.push(...outer); } else { left.push(...outer); right.push(inner); }
      return;
    }
    const k = h / cos, ux = mx / ml, uy = my / ml;
    left.push([p[0] + ux * k, p[1] + uy * k]); right.push([p[0] - ux * k, p[1] - uy * k]);
  });
  return [[...left, ...right.reverse()]];
}

// Straight 4-corner road: its two short ends, width and centre line.
export function quadInfo(pts) {
  if (!pts || pts.length !== 4) return null;
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const e01 = d(pts[0], pts[1]) + d(pts[2], pts[3]), e12 = d(pts[1], pts[2]) + d(pts[3], pts[0]);
  // Short ends: (0-1, 2-3) or (1-2, 3-0)
  const ends = e01 < e12 ? [[0, 1], [3, 2]] : [[1, 2], [0, 3]];
  const mid = ([i, j]) => [(pts[i][0] + pts[j][0]) / 2, (pts[i][1] + pts[j][1]) / 2];
  const a = mid(ends[0]), b = mid(ends[1]);
  const width = (d(pts[ends[0][0]], pts[ends[0][1]]) + d(pts[ends[1][0]], pts[ends[1][1]])) / 2;
  return { ends, a, b, width, length: d(a, b) };
}
// Same road with a new width (both sides move equally, the centre line stays).
export function setQuadWidth(pts, width) {
  const q = quadInfo(pts); if (!q || !(width > 0)) return pts;
  const len = q.length || 1, ux = (q.b[0] - q.a[0]) / len, uy = (q.b[1] - q.a[1]) / len, nx = -uy * width / 2, ny = ux * width / 2;
  const out = pts.map(p => [...p]);
  [[q.ends[0], q.a], [q.ends[1], q.b]].forEach(([[i, j], m]) => {
    // keep each corner on its own side of the centre line
    const side = k => Math.sign((pts[k][0] - m[0]) * nx + (pts[k][1] - m[1]) * ny) || 1;
    out[i] = [m[0] + nx * side(i), m[1] + ny * side(i)];
    out[j] = [m[0] + nx * side(j), m[1] + ny * side(j)];
  });
  return out;
}

const numPairs = d => { const n = (String(d || '').match(/-?\d+(?:\.\d+)?/g) || []).map(Number); const o = []; for (let i = 0; i + 1 < n.length; i += 2) o.push([n[i], n[i + 1]]); return o; };
const inPoly = (x, y, pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };

export const hasShapeEdits = ad => ['plotPts', 'newPlots', 'roadPts', 'newRoads'].some(k => ad?.[k] && Object.keys(ad[k]).length);
export const nextPlotId = (geometry, ad) => Math.max(0, ...geometry.P.map(p => +p[0] || 0), ...Object.keys(ad?.newPlots || {}).map(Number).filter(Number.isFinite)) + 1;

// The map as it should be drawn, with the studio's shape edits applied.
export function applyShapes(geometry, ad) {
  if (!geometry || !hasShapeEdits(ad)) return geometry;
  const plotPts = ad.plotPts || {}, newPlots = ad.newPlots || {}, roadPts = ad.roadPts || {}, newRoads = ad.newRoads || {};
  const P = geometry.P.map(row => {
    const s = plotPts[row[0]]; if (!s) return row;
    const pts = parsePts(s); if (pts.length < 3) return row;
    const [cx, cy] = centroid(pts);
    return [row[0], r1(cx), r1(cy), ptsStr(pts), ...row.slice(4)];
  });
  Object.entries(newPlots).forEach(([id, v]) => {
    const pts = parsePts(plotPts[id] || v?.pts); if (!v || pts.length < 3) return;
    const [cx, cy] = centroid(pts);
    P.push([+id, r1(cx), r1(cy), ptsStr(pts), +v.area || 0, 0]);
  });
  const G0 = geometry.G || { base: [], park: [], misc: [], dash: [], trees: [] };
  const dash = [...(G0.dash || [])];
  const roadOrig = {};
  const base = (G0.base || []).map((d, i) => {
    const k = 'rd' + i; if (!(k in roadPts)) return d;
    const pts = parsePts(roadPts[k]);
    if (!pts.length) return 'M0,0Z';            // removed road
    // A straight road keeps its centre dash in the middle of the new shape.
    const orig = pathToPts(d), q = quadInfo(pts);
    if (orig && q) {
      const di = dash.findIndex(dd => { const dp = numPairs(dd); return dp.length >= 2 && dp.every(([x, y]) => inPoly(x, y, orig)); });
      if (di >= 0) { const len = q.length || 1, ux = (q.b[0] - q.a[0]) / len, uy = (q.b[1] - q.a[1]) / len, inset = Math.min(q.width * 0.5, len * 0.1); dash[di] = `M${r1(q.a[0] + ux * inset)},${r1(q.a[1] + uy * inset)}L${r1(q.b[0] - ux * inset)},${r1(q.b[1] - uy * inset)}`; }
    }
    roadOrig[k] = true;
    return pathOf(pts);
  });
  const newBase = [], newDash = [], newKeys = [];
  Object.entries(newRoads).forEach(([k, v]) => {
    const line = (v?.line || []).filter(p => Array.isArray(p) && p.length === 2); if (line.length < 2) return;
    roadPieces(line, v.w).forEach((q, j) => { newBase.push(pathOf(q)); newKeys.push(j === 0 ? 'nr:' + k : 'nr:' + k + ':' + j); });
    newDash.push('M' + line.map(([x, y]) => r1(x) + ',' + r1(y)).join('L'));
  });
  // The map frame stays the same (no jump); anything drawn outside it still shows (#ov overflow: visible).
  return { ...geometry, P, G: { ...G0, base, dash, newRoads: newBase, newRoadDash: newDash, newRoadKeys: newKeys } };
}

// Every corner on the map (for snapping a dragged corner onto a neighbour's corner).
export function allCorners(geometry, skip) {
  const out = [];
  geometry.P.forEach(p => { if (skip !== 'p' + p[0]) parsePts(p[3]).forEach(q => out.push(q)); });
  (geometry.G?.base || []).forEach((d, i) => { if (skip !== 'rd' + i) (pathToPts(d) || []).forEach(q => out.push(q)); });
  (geometry.G?.newRoads || []).forEach(d => (pathToPts(d) || []).forEach(q => out.push(q)));
  return out;
}

// Sq.ft. per map unit², learnt from plots that already have an area (for a drawn or reshaped plot).
export function areaScale(geometry, areaOf) {
  const k = geometry.P.map(p => { const a = +areaOf(p[0]) || 0, g = polyArea(parsePts(p[3])); return a > 0 && g > 0 ? a / g : 0; }).filter(v => v > 0).sort((a, b) => a - b);
  return k.length ? k[Math.floor(k.length / 2)] : 0;
}

// ---- Keep a plot's number and dimensions inside it when its boundary changes ----
const segInfo = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  const qx = a[0] + dx * t, qy = a[1] + dy * t, len = Math.sqrt(L2);
  const off = ((p[0] - a[0]) * -dy + (p[1] - a[1]) * dx) / len; // signed distance from the side
  return { t, off, dist: Math.hypot(p[0] - qx, p[1] - qy), ang: Math.atan2(dy, dx) * 180 / Math.PI, len };
};
const nearestSide = (p, pts) => {
  let best = null;
  pts.forEach((a, i) => { const s = segInfo(p, a, pts[(i + 1) % pts.length]); if (!best || s.dist < best.dist) best = { ...s, i }; });
  return best;
};
// The side a label belongs to: the nearest side that runs the same way as the text (a 0° label is on a
// horizontal side, a 90° label on an upright side).
const sideAlong = (p, pts, rot) => {
  let best = null;
  pts.forEach((a, i) => {
    const s = segInfo(p, a, pts[(i + 1) % pts.length]);
    let d = Math.abs(((s.ang - (+rot || 0)) % 180 + 180) % 180); d = Math.min(d, 180 - d);
    if (d > 25) return;
    if (!best || s.dist < best.dist) best = { ...s, i };
  });
  return best || nearestSide(p, pts);
};
const distToPoly = (p, pts) => inPoly(p[0], p[1], pts) ? 0 : nearestSide(p, pts).dist;
export const inPolyPts = inPoly;
// Added dimensions with no plot under or right next to them (left over from a deleted plot): their keys.
export function orphanDims(ax) {
  const plots = ax.geometry.P.map(p => parsePts(p[3])).filter(q => q.length > 2);
  if (!plots.length) return [];
  const shorts = plots.map(q => { const xs = q.map(p => p[0]), ys = q.map(p => p[1]); return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); }).sort((a, b) => a - b);
  const tol = Math.max(8, shorts[shorts.length >> 1] * 0.45), ts = ax.ad.textStyles || {};
  return ax.dmList().filter(d => String(d.k)[0] === 'a').filter(d => {
    const s = ts['dm:' + d.k] || {}, p = [+d.x + (+s.dx || 0), +d.y + (+s.dy || 0)];
    return plots.every(q => distToPoly(p, q) > tol);
  }).map(d => 'dm:' + d.k);
}
const upright = r => { let v = ((r % 360) + 540) % 360 - 180; if (v > 90) v -= 180; if (v <= -90) v += 180; return Math.round(v * 10) / 10; };

// Where a point that sat near side i of `from` goes on `to` (same side, same distance along it and from it).
export function movePoint(p, from, to, rot) {
  const s = rot == null ? nearestSide(p, from) : sideAlong(p, from, rot);
  let j = s.i;
  if (to.length !== from.length) { const q = nearestSide(p, to); j = q.i; }
  const a = to[j], b = to[(j + 1) % to.length];
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const t = to.length === from.length ? s.t : segInfo(p, a, b).t;
  const nx = -dy / len, ny = dx / len;
  let out = [a[0] + dx * t + nx * s.off, a[1] + dy * t + ny * s.off];
  if (to.length !== from.length && inPoly(p[0], p[1], to)) out = [...p];
  return { p: out, turn: to.length === from.length ? Math.atan2(dy, dx) * 180 / Math.PI - s.ang : 0 };
}

// Which plot a label belongs to. A label owned before (ad.lblOwner) keeps its owner, so a label never
// "jumps" to a neighbour just because a boundary was dragged over it for a moment. Otherwise: the plot it is in
// (or nearest to); when two plots overlap it, the plot whose ORIGINAL layout shape holds it wins.
export function ownerOfLabel(l, plots, origPlots, saved) {
  const own = saved?.[l.key];
  if (own != null && plots.some(([pid]) => String(pid) === String(own))) return plots.find(([pid]) => String(pid) === String(own))[0];
  const p = [l.x, l.y];
  let best = null;
  plots.forEach(([pid, q]) => {
    if (!q || q.length < 3) return;
    const d = distToPoly(p, q);
    const inOrig = (origPlots || []).some(([oid, oq]) => oid === pid && oq?.length > 2 && inPoly(p[0], p[1], oq));
    if (!best || d < best.d - 0.01 || (Math.abs(d - best.d) <= 0.01 && inOrig && !best.inOrig)) best = { pid, d, inOrig };
  });
  return best ? best.pid : null;
}
// labels: [{ key, x, y, r }] effective positions now; plots: [[id, pts]] (current shapes).
export function labelsOfPlot(labels, id, pts, plots, origPlots, saved) {
  const minSide = Math.min(...pts.map((a, i) => Math.hypot(pts[(i + 1) % pts.length][0] - a[0], pts[(i + 1) % pts.length][1] - a[1])).filter(v => v > 0));
  return labels.filter(l => {
    const p = [l.x, l.y], d = distToPoly(p, pts);
    if (saved?.[l.key] != null) return String(saved[l.key]) === String(id);
    if (d > Math.max(8, minSide * 0.35)) return false;
    return ownerOfLabel(l, plots, origPlots, saved) === id;
  });
}
// Text labels of the map with their place (dimensions, compact-map dimension labels, plain-map labels).
export function mapLabels(ax) {
  const ts = ax.ad.textStyles || {}, g = ax.geometry || {}, out = [];
  ax.dmList().forEach(d => { const s = ts['dm:' + d.k] || {}; out.push({ key: 'dm:' + d.k, kind: 'dm', d, x: +d.x + (+s.dx || 0), y: +d.y + (+s.dy || 0), r: +d.r || 0 }); });
  (g.dimensionLabels || []).forEach((d, i) => { const s = ts['dl' + i] || {}; out.push({ key: 'dl' + i, kind: 'ts', bx: d.x, by: d.y, x: d.x + (+s.dx || 0), y: d.y + (+s.dy || 0), r: (d.rotate || 0) + (+s.rot || 0) }); });
  if (!g.compact) (g.LB || []).forEach((d, i) => { if (/ROAD/i.test(d[0])) return; const s = ts['lb' + i] || {}; out.push({ key: 'lb' + i, kind: 'ts', bx: d[1], by: d[2], x: d[1] + (+s.dx || 0), y: d[2] + (+s.dy || 0), r: (d[3] || 0) + (+s.rot || 0) }); });
  return out;
}
// Move the plot's dimensions with their side, and keep its number inside.
export function relabelPlot(ad, ax, id, from, to, setDmFn, origPlots) {
  if (!from || !to || from.length < 3 || to.length < 3) return ad;
  const plots = ax.geometry.P.map(p => [p[0], parsePts(p[3])]);
  const all = mapLabels(ax), saved = ad.lblOwner || {};
  const mine = labelsOfPlot(all, id, from, plots, origPlots, saved);
  let n = { ...ad, textStyles: { ...(ad.textStyles || {}) }, lblOwner: { ...saved } };
  // Remember who owns every label around this plot (its own and its neighbours'), so later drags can't steal them.
  const near = Math.max(...from.map(q => Math.hypot(q[0] - centroid(from)[0], q[1] - centroid(from)[1]))) * 1.6;
  all.forEach(l => {
    if (n.lblOwner[l.key] != null) return;
    if (Math.hypot(l.x - centroid(from)[0], l.y - centroid(from)[1]) > near) return;
    const o = mine.includes(l) ? id : ownerOfLabel(l, plots, origPlots, saved);
    if (o != null) n.lblOwner[l.key] = o;
  });
  mine.forEach(l => {
    const m = movePoint([l.x, l.y], from, to, l.r);
    const s = n.textStyles[l.key] || {};
    if (l.kind === 'dm') {
      const dx = +s.dx || 0, dy = +s.dy || 0;
      n = setDmFn(n, l.d.k, { t: l.d.t, x: r1(m.p[0] - dx), y: r1(m.p[1] - dy), r: upright((+l.d.r || 0) + m.turn) });
      n.textStyles = { ...(n.textStyles || {}) };
    } else {
      n.textStyles[l.key] = { ...s, dx: r1(m.p[0] - l.bx), dy: r1(m.p[1] - l.by), ...(m.turn ? { rot: upright((+s.rot || 0) + m.turn) } : {}) };
    }
  });
  // Plot number: one that was placed by hand moves along; it must end up inside the new boundary.
  const key = 'n' + id, s = n.textStyles[key] || {}, hand = ad.pos?.[id];
  if (hand || s.dx || s.dy) {
    const [cx0, cy0] = centroid(from), [cx1, cy1] = centroid(to);
    const base = hand || ax.posOf(id), px = base[0] + (+s.dx || 0) + (cx1 - cx0), py = base[1] + (+s.dy || 0) + (cy1 - cy0);
    if (inPoly(px, py, to)) { if (hand) n.pos = { ...(n.pos || {}), [id]: [r1(px - (+s.dx || 0)), r1(py - (+s.dy || 0))] }; else n.textStyles[key] = { ...s, dx: r1((+s.dx || 0) + cx1 - cx0), dy: r1((+s.dy || 0) + cy1 - cy0) }; }
    else { if (hand) { const p2 = { ...(n.pos || {}) }; delete p2[id]; n.pos = p2; } const { dx, dy, ...rest } = s; n.textStyles[key] = rest; }
  }
  return n;
}

// Middle of a drawn road and its direction (for its name).
export function roadLabelPos(line) {
  if (!line || line.length < 2) return null;
  const seg = line.slice(1).map((b, i) => { const a = line[i]; return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
  const total = seg.reduce((s, q) => s + q.len, 0); let half = total / 2, s0 = seg[0];
  for (const q of seg) { if (half <= q.len) { s0 = { ...q, t: q.len ? half / q.len : 0.5 }; break; } half -= q.len; }
  const t = s0.t ?? 0.5, ang = Math.atan2(s0.b[1] - s0.a[1], s0.b[0] - s0.a[0]) * 180 / Math.PI;
  let r = ((ang % 360) + 540) % 360 - 180; if (r > 90) r -= 180; if (r <= -90) r += 180;
  return { x: r1(s0.a[0] + (s0.b[0] - s0.a[0]) * t), y: r1(s0.a[1] + (s0.b[1] - s0.a[1]) * t), r: Math.round(r * 10) / 10 };
}
// A straight road (4 corners or a 2-point drawn road) with a new length; the start stays.
export function setStraightLength(pts, len, isLine) {
  if (!(len > 0)) return pts;
  if (isLine) { if (pts.length !== 2) return pts; const [a, b] = pts, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a, [a[0] + (b[0] - a[0]) / L * len, a[1] + (b[1] - a[1]) / L * len]]; }
  const q = quadInfo(pts); if (!q) return pts;
  const L = q.length || 1, ux = (q.b[0] - q.a[0]) / L, uy = (q.b[1] - q.a[1]) / L, dx = ux * (len - L), dy = uy * (len - L);
  const out = pts.map(p => [...p]); q.ends[1].forEach(j => { out[j] = [out[j][0] + dx, out[j][1] + dy]; });
  return out;
}

// Whole-map clean-up: a plot that has two dimensions on the same side while the plot next to it (sharing that
// straight line) has none there -> the extra one goes back to the middle of the neighbour's side.
export function repairLabels(ad, ax, origPlots, setDmFn) {
  const plots = ax.geometry.P.map(p => [p[0], parsePts(p[3])]).filter(([, q]) => q.length > 2);
  const byId = new Map(plots);
  const labels = mapLabels(ax).filter(l => l.kind === 'dm' || l.kind === 'ts');
  const owner = new Map(labels.map(l => [l.key, ownerOfLabel(l, plots, origPlots, null)]));
  const sideOf = l => { const q = byId.get(owner.get(l.key)); return q ? sideAlong([l.x, l.y], q, l.r) : null; };
  const groups = new Map();
  labels.forEach(l => { const o = owner.get(l.key); if (o == null) return; const sd = sideOf(l); if (!sd || sd.dist > 60) return; const g = o + '|' + sd.i; if (!groups.has(g)) groups.set(g, []); groups.get(g).push({ l, sd }); });
  let n = { ...ad, textStyles: { ...(ad.textStyles || {}) }, lblOwner: { ...(ad.lblOwner || {}) } }, fixed = 0;
  const used = new Set();
  groups.forEach((arr, g) => {
    if (arr.length < 2) return;
    const [oid, si] = g.split('|'), q = byId.get(plots.find(([pid]) => String(pid) === oid)[0]), i = +si;
    const a = q[i], b = q[(i + 1) % q.length], ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    arr.sort((x, y) => Math.abs(x.sd.t - 0.5) - Math.abs(y.sd.t - 0.5));
    arr.slice(1).forEach(({ l, sd }) => {
      // neighbour side on the same straight line, without a label of its own there
      let best = null;
      plots.forEach(([pid, r]) => {
        if (String(pid) === oid) return;
        r.forEach((c, k) => {
          const e = r[(k + 1) % r.length];
          let da = Math.abs(Math.atan2(e[1] - c[1], e[0] - c[0]) - ang) % Math.PI; da = Math.min(da, Math.PI - da);
          if (da > 0.09) return;
          const line = segInfo(c, a, b); // c relative to owner's side line
          const offLine = Math.abs(((c[0] - a[0]) * -(b[1] - a[1]) + (c[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1));
          if (offLine > 6) return;
          // the neighbour must lie on the same side of that line as the label (not the plot across it)
          const side = pt => (pt[0] - a[0]) * -(b[1] - a[1]) + (pt[1] - a[1]) * (b[0] - a[0]);
          if (side(centroid(r)) * side([l.x, l.y]) <= 0) return;
          const gk = pid + '|' + k;
          if ((groups.get(gk) || []).length || used.has(gk)) return;
          const s2 = segInfo([l.x, l.y], c, e);
          // only a label sitting at the end of the side, next to that neighbour (not one placed mid-side on purpose)
          const midDist = Math.hypot(l.x - (a[0] + b[0]) / 2, l.y - (a[1] + b[1]) / 2);
          if (s2.dist > 200 || line === null || s2.dist >= midDist) return;
          if (!best || s2.dist < best.dist) best = { pid, k, c, e, dist: s2.dist, gk };
        });
      });
      if (!best) return;
      const r = byId.get(best.pid), [cx, cy] = centroid(r);
      const mx = (best.c[0] + best.e[0]) / 2, my = (best.c[1] + best.e[1]) / 2, L = Math.hypot(best.e[0] - best.c[0], best.e[1] - best.c[1]) || 1;
      let nx = -(best.e[1] - best.c[1]) / L, ny = (best.e[0] - best.c[0]) / L;
      if ((cx - mx) * nx + (cy - my) * ny < 0) { nx = -nx; ny = -ny; }
      const off = Math.abs(sd.off) || 16, to = [r1(mx + nx * off), r1(my + ny * off)];
      const st = n.textStyles[l.key] || {};
      if (l.kind === 'dm') { n = setDmFn(n, l.d.k, { t: l.d.t, x: r1(to[0] - (+st.dx || 0)), y: r1(to[1] - (+st.dy || 0)), r: +l.d.r || 0 }); n.textStyles = { ...(n.textStyles || {}) }; n.lblOwner = { ...(n.lblOwner || {}) }; }
      else n.textStyles[l.key] = { ...st, dx: r1(to[0] - l.bx), dy: r1(to[1] - l.by) };
      n.lblOwner[l.key] = best.pid; used.add(best.gk); fixed++;
    });
  });
  return { ad: n, fixed };
}

// The dimensions written around a plot, by side: { n, s, e, w } (top of the map = North). Used by Quotations.
// A side takes the nearest text that runs along it and sits beside it (inside, on the line, or just outside:
// a label on a shared line belongs to both plots). Every match is cross-checked against the map: the text's
// feet must fit the side's drawn length at the layout's own scale (map units per foot, the median of all
// matches), so a boundary length or a stray number is not taken. A side with no text of its own takes the
// text of the opposite side, or of the same side of a plot nearby, only when that side has the same length on the map.
const feetOf = v => {
  const s = String(v ?? '').replace(/[’′]/g, "'").replace(/[”″]/g, '"').trim();
  const m = /^(\d+(?:\.\d+)?)\s*(?:'|ft)?\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/i.exec(s);
  if (!m || (!/['"]|ft|in/i.test(s) && /\./.test(m[1]))) return 0;
  return +m[1] + (m[2] ? +m[2] / 12 : 0);
};
const dimsCache = new WeakMap();
function dimsIndex(ax) {
  if (dimsCache.has(ax.ad)) { const c = dimsCache.get(ax.ad); if (c.geometry === ax.geometry) return c; }
  const g = ax.geometry || {}, P = g.P || [];
  const textOf = l => {
    let t = '';
    if (l.kind === 'dm') t = l.d.t;
    else if (/^dl\d/.test(l.key)) { const d = (g.dimensionLabels || [])[+l.key.slice(2)] || {}; t = d.text ?? d.label ?? d.t ?? ''; }
    else if (/^lb\d/.test(l.key)) t = ((g.LB || [])[+l.key.slice(2)] || [])[0] || '';
    return String(ax.textOf ? ax.textOf(l.key, String(t)) : t).trim();
  };
  const labels = mapLabels(ax).map(l => ({ ...l, text: textOf(l) })).map(l => ({ ...l, ft: feetOf(l.text) })).filter(l => l.ft > 0);
  const plots = new Map();
  P.forEach(row => {
    const pts = parsePts(row[3]); if (pts.length < 3) return;
    const lens = pts.map((a, i) => Math.hypot(pts[(i + 1) % pts.length][0] - a[0], pts[(i + 1) % pts.length][1] - a[1]));
    const med = [...lens].sort((x, y) => x - y)[Math.floor(lens.length / 2)];
    const reach = Math.max(18, med * 0.3), [cx, cy] = centroid(pts);
    const sides = pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length], L = lens[i];
      const mx = (a[0] + b[0]) / 2 - cx, my = (a[1] + b[1]) / 2 - cy;
      const dir = Math.abs(my) >= Math.abs(mx) ? (my < 0 ? 'n' : 's') : (mx > 0 ? 'e' : 'w');
      const side = { a, b, L, dir, ang: Math.atan2(b[1] - a[1], b[0] - a[0]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cands: [] };
      if (!L) return side;
      const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, ang = side.ang * 180 / Math.PI;
      labels.forEach(l => {
        let da = Math.abs((((ang - l.r) % 180) + 180) % 180); da = Math.min(da, 180 - da);
        if (da > 25) return;
        const t = ((l.x - a[0]) * ux + (l.y - a[1]) * uy) / L, off = Math.abs((l.x - a[0]) * -uy + (l.y - a[1]) * ux);
        if (t < -0.05 || t > 1.05 || off > reach) return;
        side.cands.push({ off, text: l.text, ratio: L / l.ft });
      });
      side.cands.sort((x, y) => x.off - y.off);
      return side;
    });
    plots.set(String(row[0]), { pts, sides });
  });
  // the layout's scale: median map units per foot over the nearest match of every side, kept apart for
  // across (left-right) and up-down sides, since a traced plan is often stretched more one way than the other
  const across = sd => Math.abs(Math.cos(sd.ang)) >= Math.abs(Math.sin(sd.ang));
  const median = a => { a.sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
  const rs = { h: [], v: [] };
  plots.forEach(p => p.sides.forEach(sd => sd.cands[0] && rs[across(sd) ? 'h' : 'v'].push(sd.cands[0].ratio)));
  const scale = { h: median(rs.h), v: median(rs.v) };
  plots.forEach(p => p.sides.forEach(sd => {
    const sc = scale[across(sd) ? 'h' : 'v'], fits = c => !sc || Math.abs(c.ratio - sc) / sc < 0.18;
    sd.text = (sd.cands.find(fits) || {}).text || '';
  }));
  const c = { geometry: ax.geometry, plots, scale };
  dimsCache.set(ax.ad, c);
  return c;
}
export function plotDims(ax, id) {
  const out = { n: '', s: '', e: '', w: '' };
  const { plots } = dimsIndex(ax), me = plots.get(String(id)); if (!me) return out;
  const own = k => me.sides.filter(sd => sd.dir === k && sd.text).sort((x, y) => y.L - x.L)[0];
  ['n', 's', 'e', 'w'].forEach(k => { const h = own(k); if (h) out[k] = h.text; });
  const same = (x, y) => x && y && Math.abs(x - y) / Math.max(x, y) < 0.025;
  const parallel = (x, y) => { let d = Math.abs(x - y) % Math.PI; d = Math.min(d, Math.PI - d); return d < 0.05; };
  const opp = { n: 's', s: 'n', e: 'w', w: 'e' };
  ['n', 's', 'e', 'w'].forEach(k => {
    if (out[k]) return;
    const side = me.sides.filter(sd => sd.dir === k).sort((x, y) => y.L - x.L)[0]; if (!side) return;
    // 1. the opposite side of this plot, same length
    const o = me.sides.find(sd => sd.dir === opp[k] && sd.text && same(sd.L, side.L) && parallel(sd.ang, side.ang));
    if (o) { out[k] = o.text; return; }
    // 2. the same-length, parallel side of a plot close by (a row of equal plots has its depth written once)
    let best = null;
    plots.forEach((p, pid) => {
      if (pid === String(id)) return;
      p.sides.forEach(sd => {
        if (!sd.text || !same(sd.L, side.L) || !parallel(sd.ang, side.ang)) return;
        const d = Math.hypot(sd.mid[0] - side.mid[0], sd.mid[1] - side.mid[1]);
        if (d < side.L * 3 && (!best || d < best.d)) best = { d, text: sd.text };
      });
    });
    if (best) out[k] = best.text;
  });
  return out;
}
