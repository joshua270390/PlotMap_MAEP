// Trees and moving cars placed by hand in Admin Edit ("Trees & cars" in the boundary & road tools).
// ad.trees: [[x, y, r, type], ...] and ad.cars: [[[x1, y1], [x2, y2]], ...] replace the map's own
// trees / car lanes once they are first changed. type: 'n' normal, 'c' coconut, 'p' palm, 'pi' pine.

export const TREE_TYPES = [['n', 'Normal', '🌳'], ['c', 'Coconut', '🥥'], ['p', 'Palm', '🌴'], ['pi', 'Pine', '🌲']];
export const TREE_SYMBOL = { n: '#tr1', c: '#tr-c', p: '#tr-p', pi: '#tr-pi' };
const r1 = v => Math.round(v * 10) / 10;

export function applyDecor(g, ad) {
  const t = Array.isArray(ad?.trees), c = Array.isArray(ad?.cars), d = Array.isArray(ad?.dash);
  if (!t && !c && !d) return g;
  const out = { ...g, G: { ...(g.G || {}) } };
  if (t) { out.G.trees = ad.trees; if (g.compact) out.showTrees = true; }
  if (d) out.G.dash = ad.dash;
  if (c) out.cars = ad.cars;
  return out;
}

// Road centre lines (the white dashes): ad.dash = ['Mx,yLx,y...', ...] replaces the map's own once changed.
// `geometry` here is the map with the boundary/road edits applied (they can move a road's dash).
export const dashNow = (a, geometry) => (Array.isArray(a?.dash) ? a.dash : geometry?.G?.dash || []);
export const dashPts = d => { const n = (String(d).match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number), o = []; for (let i = 0; i + 1 < n.length; i += 2) o.push([n[i], n[i + 1]]); return o; };
export const ptsToDash = pts => 'M' + pts.map(p => r1(p[0]) + ',' + r1(p[1])).join('L');
export function setDash(a, geometry, i, pts) {
  const d = dashNow(a, geometry);
  if (!d[i] || pts.length < 2) return a;
  return { ...a, dash: d.map((x, j) => (j === i ? ptsToDash(pts) : x)) };
}
export function addDash(a, geometry, p, q) {
  if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 5) return a;
  return { ...a, dash: [...dashNow(a, geometry), ptsToDash([p, q])] };
}
export const deleteDash = (a, geometry, i) => ({ ...a, dash: dashNow(a, geometry).filter((_, j) => j !== i) });

// The trees / car lanes as they are now (hand-placed ones, else the map's own).
export const treesNow = (a, geometry) => (Array.isArray(a?.trees) ? a.trees : geometry?.G?.trees || []);
export const carsNow = (a, geometry) => (Array.isArray(a?.cars) ? a.cars : geometry?.cars || []);

// Size for a new tree: the usual size of the trees already on the map.
export function treeSize(trees, geometry) {
  const rs = trees.map(t => +t[2]).filter(v => v > 0).sort((a, b) => a - b);
  if (rs.length) return rs[rs.length >> 1];
  const W = geometry?.canvasWidth || geometry?.bounds?.width || 2000;
  return r1(Math.max(5, W * 0.0037));
}

export function plantTree(a, geometry, x, y, type = 'n') {
  const t = treesNow(a, geometry);
  return { ...a, trees: [...t, [r1(x), r1(y), treeSize(t, geometry), type]] };
}
export function editTree(a, geometry, i, fn) {
  const t = treesNow(a, geometry);
  if (!t[i]) return a;
  const next = t.map((tr, j) => (j === i ? fn([...tr]) : tr)).filter(Boolean);
  return { ...a, trees: next };
}
export const moveTree = (a, g, i, x, y) => editTree(a, g, i, t => { t[0] = r1(x); t[1] = r1(y); return t; });
export const setTreeType = (a, g, i, type) => editTree(a, g, i, t => { t[3] = type; return t; });
export const sizeTree = (a, g, i, f) => editTree(a, g, i, t => { t[2] = r1(Math.max(2, Math.min(80, (+t[2] || 8) * f))); return t; });
export const deleteTree = (a, g, i) => editTree(a, g, i, () => null);

export function addCar(a, geometry, p, q) {
  if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 5) return a;
  return { ...a, cars: [...carsNow(a, geometry), [[r1(p[0]), r1(p[1])], [r1(q[0]), r1(q[1])]]] };
}
export function moveCar(a, geometry, i, line) {
  const c = carsNow(a, geometry);
  if (!c[i]) return a;
  return { ...a, cars: c.map((l, j) => (j === i ? line.map(p => [r1(p[0]), r1(p[1])]) : l)) };
}
export const deleteCar = (a, geometry, i) => ({ ...a, cars: carsNow(a, geometry).filter((_, j) => j !== i) });
export const deleteAllCars = a => ({ ...a, cars: [] });

export function resetDecor(a, what) {
  const n = { ...a };
  delete n[what];
  return n;
}

// Which way north points on a map (degrees clockwise from up). Admin can set it (ad.northDeg);
// otherwise the project's own geometry.northDeg, else a known default, else up.
const NORTH_DEFAULT = { custom_project_2a1ad6cd827d4ebb864d009abb8cbd43: 90 }; // Mustakuruchi village: north to the right
export function northOf(geometry, ad) {
  const v = ad?.northDeg ?? geometry?.northDeg ?? NORTH_DEFAULT[geometry?.key] ?? 0;
  return ((Math.round(+v || 0) % 360) + 360) % 360;
}
