// Admin Editor -> "Upload customer plot status".
// Reads an Excel/CSV sheet with Project Name (optional), Plot No, Customer Name,
// Customer Number and Status columns, works out which project each row belongs
// to, and sends each project's rows to /api/admin-data (action import-customers).

const norm = value => String(value ?? '').toLowerCase().replace(/\bsri\b/g, '').replace(/[^a-z0-9]/g, '').replace(/s$/, '');

function pickColumns(header) {
  const h = header.map(c => String(c ?? '').trim().toLowerCase());
  // Try each test in order of preference across all columns, so "Customer Name" wins over
  // "Project Name" (both contain "name").
  const find = (...tests) => { for (const t of tests) { const i = h.findIndex(t); if (i >= 0) return i; } return -1; };
  return {
    project: find(c => c.includes('project'), c => c.includes('layout'), c => c.includes('site')),
    plot: find(c => /^plot/.test(c) || c.includes('plot no') || c.includes('unit'), c => c === 'no' || c === 'plot'),
    name: find(c => c.includes('customer name'), c => c.includes('customer') && !c.includes('number') && !c.includes('phone') && !c.includes('mobile'), c => c === 'name', c => c.includes('name') && !c.includes('project') && !c.includes('layout') && !c.includes('site')),
    phone: find(c => c.includes('number') && !c.includes('plot'), c => c.includes('phone'), c => c.includes('mobile'), c => c.includes('contact')),
    status: find(c => c.includes('status')),
  };
}

export async function readCustomerFile(file) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new Error('The file has no sheet.');
  const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
  const headerRow = table.findIndex(r => r.some(c => /plot/i.test(String(c))) && r.some(c => /status/i.test(String(c))));
  if (headerRow < 0) throw new Error('Could not find the header row. Columns needed: Plot No, Customer Name, Customer Number, Status (Project Name optional).');
  const col = pickColumns(table[headerRow]);
  if (col.plot < 0 || col.status < 0) throw new Error('The sheet needs Plot No and Status columns.');
  const rows = [];
  table.slice(headerRow + 1).forEach((r, i) => {
    const plot = String(r[col.plot] ?? '').trim();
    if (!plot) return;
    rows.push({
      row: headerRow + i + 2,
      project: col.project >= 0 ? String(r[col.project] ?? '').trim() : '',
      plot,
      customer_name: col.name >= 0 ? String(r[col.name] ?? '').trim() : '',
      phone: col.phone >= 0 ? String(r[col.phone] ?? '').replace(/\.0+$/, '').trim() : '',
      status: String(r[col.status] ?? '').trim(),
    });
  });
  if (!rows.length) throw new Error('The sheet has no plot rows.');
  return rows;
}

// Projects the upload can target: every map in the app plus Create Plots projects.
export async function loadProjectIndex(geometries) {
  const list = [];
  Object.entries(geometries || {}).forEach(([key, geo]) => {
    if (!geo?.projectId) return;
    list.push({ key, projectId: geo.projectId, name: geo.projectName || key.replace(/_/g, ' '), names: [key, geo.projectName].filter(Boolean), geometry: geo });
  });
  try {
    const res = await fetch('/api/projects', { cache: 'no-store' });
    const data = await res.json();
    (data.projects || []).forEach(p => {
      if (p.customProjectId == null || !p.project_id) return;
      list.push({ key: p.slug, projectId: Number(p.project_id), name: p.name, names: [p.slug, p.name], geometry: p.geometry });
    });
    (data.projects || []).forEach(p => {             // built-in names as shown on the plot list
      const hit = list.find(x => x.key === (p.mapKey || p.slug));
      if (hit && p.name) hit.names.push(p.name);
    });
  } catch { /* built-in maps still work */ }
  return list;
}

export function matchProject(index, name) {
  const n = norm(name);
  if (!n) return null;
  return index.find(p => p.names.some(x => norm(x) === n)) || index.find(p => p.names.some(x => { const m = norm(x); return m && (m.startsWith(n) || n.startsWith(m)); })) || null;
}

// Plot label on the sheet (e.g. 62A) -> inventory plot number used by the database.
export function toInventoryNumber(geometry, label) {
  const want = String(label).trim().toLowerCase().replace(/\s+/g, '');
  const labels = geometry?.plotLabels || {};
  const hit = Object.entries(labels).find(([, l]) => String(l).trim().toLowerCase().replace(/\s+/g, '') === want);
  return hit ? String(hit[0]) : String(label).trim();
}
