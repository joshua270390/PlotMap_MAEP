// One place for the two kinds of plot number, so every screen converts them the same way.
//
// - Inventory number: the plot's id in the map geometry (P rows) = plots.plot_number in Supabase.
//   Bookings, status, customer details, Excel imports and pins all use this.
// - Label: the number painted on the map (geometry.plotLabels[id], or the id when there is none).
//   On renumbered maps (Elite Avenue, Abijeet Avenue, Grace City 4A…) a label can equal ANOTHER
//   plot's inventory number, so data must always be looked up by inventory number first.

export const labelOf = (geometry, id) => String(geometry?.plotLabels?.[id] ?? id);

// Value stored per plot (status, customer details, reserved list): inventory number first, label only as a fallback.
export function valueForPlot(map, geometry, id) {
  if (!map) return undefined;
  const byInventory = map[String(id)];
  return byInventory !== undefined ? byInventory : map[labelOf(geometry, id)];
}

// Map plot id for a plot number coming from the database / a booking (inventory number first).
export function idForInventoryNumber(P, geometry, number) {
  const key = String(number ?? '').trim();
  if (!key) return null;
  const row = (P || []).find(r => String(r[0]) === key);
  if (row) return row[0];
  const byLabel = (P || []).find(r => labelOf(geometry, r[0]) === key);
  return byLabel ? byLabel[0] : null;
}

// Map plot id for a number the person typed or read on the map (label first: that is what they see).
export function idForLabel(P, geometry, label) {
  const key = String(label ?? '').trim().toLowerCase();
  if (!key) return null;
  const row = (P || []).find(r => labelOf(geometry, r[0]).toLowerCase() === key);
  return row ? row[0] : null;
}

// Labels that equal a different plot's inventory number: the cases where mixing the two goes wrong.
export function labelCollisions(P, geometry) {
  const ids = new Set((P || []).map(r => String(r[0])));
  return (P || []).filter(r => labelOf(geometry, r[0]) !== String(r[0]) && ids.has(labelOf(geometry, r[0])))
    .map(r => ({ id: r[0], label: labelOf(geometry, r[0]) }));
}

// Map coordinates (SVG user units) under a screen point. The SVG is drawn at 1 unit = 1 px inside a
// panned (tx, ty) and zoomed (s) stage; compact maps start their viewBox at (originX, originY).
export const mapPointFromScreen = ({ clientX, clientY, rectLeft, rectTop, tx, ty, s, originX = 0, originY = 0 }) => ({
  x: (clientX - rectLeft - tx) / s + originX,
  y: (clientY - rectTop - ty) / s + originY,
});
