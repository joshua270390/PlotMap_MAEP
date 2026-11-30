// Excel / CSV dimension import for Admin Studio.
// The sheet needs a plot-number column and North / South / East / West columns.
// Each value is placed on that side of the plot, just inside its edge:
// North and South run horizontally, East and West run vertically.

const SIDES = [
  { key: 'north', dir: [0, -1], rotate: 0 },
  { key: 'south', dir: [0, 1], rotate: 0 },
  { key: 'east', dir: [1, 0], rotate: -90 },
  { key: 'west', dir: [-1, 0], rotate: -90 },
];

const clean = v => String(v ?? '').trim();
const plotKey = v => clean(v).toUpperCase().replace(/^PLOT[\s.-]*/, '').replace(/\s+/g, '');

const parsePoints = pts => String(pts).trim().split(/\s+/).map(p => p.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite));

// Pick the edge that faces `dir` (longest of the edges facing that way) and
// return a point just inside its midpoint.
function sidePoint(points, dir) {
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const inset = Math.max(6, Math.min(30, span * 0.14));
  let best = null;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    let nx = dy / len, ny = -dx / len;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }   // make the normal point outwards
    const facing = nx * dir[0] + ny * dir[1];
    if (facing < 0.5) continue;
    const score = facing * len;
    if (!best || score > best.score) best = { score, mx, my, nx, ny };
  }
  if (!best) return null;
  return [Math.round((best.mx - best.nx * inset) * 10) / 10, Math.round((best.my - best.ny * inset) * 10) / 10];
}

// Turn sheet rows (arrays) into { header map, data rows }.
export function readDimensionRows(rows) {
  const isHeader = r => r.some(c => /plot|unit/i.test(clean(c))) && r.some(c => /north/i.test(clean(c)));
  const hi = rows.findIndex(r => Array.isArray(r) && isHeader(r));
  if (hi < 0) throw new Error('Could not find the header row. It needs a Plot No column and North, South, East, West columns.');
  const head = rows[hi].map(c => clean(c).toLowerCase());
  const col = re => head.findIndex(h => re.test(h));
  const cols = { plot: col(/plot|unit/), north: col(/north|^n$/), south: col(/south|^s$/), east: col(/east|^e$/), west: col(/west|^w$/) };
  const missing = Object.entries(cols).filter(([, i]) => i < 0).map(([k]) => k);
  if (missing.length) throw new Error('Missing column(s): ' + missing.join(', ') + '.');
  const data = rows.slice(hi + 1)
    .map(r => ({ plot: clean(r[cols.plot]), north: clean(r[cols.north]), south: clean(r[cols.south]), east: clean(r[cols.east]), west: clean(r[cols.west]) }))
    .filter(r => r.plot);
  return data;
}

export async function readDimensionFile(file) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new Error('The file has no sheet.');
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
  return readDimensionRows(rows);
}

// Build dimension labels [text, x, y, rotate] for every matched plot.
export function placeDimensions(data, geometry, ax) {
  const byLabel = new Map();
  (geometry?.P || []).forEach(row => { byLabel.set(plotKey(ax.lbl(row[0])), row); });
  const labels = [], notFound = [], plots = new Set();
  data.forEach(r => {
    const row = byLabel.get(plotKey(r.plot));
    if (!row) { notFound.push(r.plot); return; }
    const pts = parsePoints(row[3]);
    if (pts.length < 3) { notFound.push(r.plot); return; }
    SIDES.forEach(s => {
      const text = r[s.key];
      if (!text || text === '-' ) return;
      const at = sidePoint(pts, s.dir);
      if (!at) return;
      labels.push([text.slice(0, 24), at[0], at[1], s.rotate]);
      plots.add(row[0]);
    });
  });
  return { labels, notFound, plotCount: plots.size };
}

// Replace every existing dimension label with the imported ones.
export function applyDimensions(ad, geometry, labels) {
  const baseCount = (geometry?.compact ? geometry.LB : geometry?.DM)?.length || 0;
  return { ...ad, dm: {}, dmDel: Array.from({ length: baseCount }, (_, i) => i), dmAdd: labels.map(l => [...l]) };
}
