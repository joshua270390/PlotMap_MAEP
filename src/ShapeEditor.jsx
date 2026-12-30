// Studio shape tools drawn on top of the map (map coordinates). Kept simple:
//  - drag a SIDE to move the whole side (it stays straight and parallel; points on that straight side move together)
//  - drag a small CORNER dot to move one corner · double-click a side to add a corner · double-click a corner to remove it
//  - drag inside the shape to move all of it
//  Corners / sides snap onto nearby corners of other plots and roads (can be switched off).
import { useEffect, useRef, useState } from 'react';
import { allCorners, parsePts, pathToPts } from './shapeEdits.js';
import DecorEditor from './DecorEditor.jsx';

const toMap = (svg, cx, cy) => { const m = svg.getScreenCTM(); if (!m) return [cx, cy]; const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; };

// Corners that lie on one straight side with side i (so the whole straight side moves together).
// A map text (road name, dimension…) under the pointer, below these handles.
const textUnder = e => { const el = document.elementsFromPoint(e.clientX, e.clientY).find(x => !x.closest('.sh-ui') && x.closest('[data-tk]')); return el ? el.closest('[data-tk]').getAttribute('data-tk') : null; };

export function straightRun(pts, i, closed) {
  const n = pts.length, ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const base = ang(pts[i], pts[(i + 1) % n]);
  const same = (a, b) => { let d = Math.abs(ang(a, b) - base) % Math.PI; d = Math.min(d, Math.PI - d); return d < 0.07; }; // about 4°
  const run = new Set([i, (i + 1) % n]);
  for (let j = i; ; ) { const pj = closed ? (j - 1 + n) % n : j - 1; if (pj < 0 || run.has(pj) || !same(pts[pj], pts[j])) break; run.add(pj); j = pj; if (run.size >= n) break; }
  for (let j = (i + 1) % n; ; ) { const nj = closed ? (j + 1) % n : j + 1; if (nj >= n || run.has(nj) || !same(pts[j], pts[nj])) break; run.add(nj); j = nj; if (run.size >= n) break; }
  return [...run];
}

export default function ShapeEditor({ shape, geometry, ad, ovRef, actions }) {
  const [k, setK] = useState(1);                      // map units per screen pixel
  const [live, setLive] = useState(null);             // corners while dragging
  const [hover, setHover] = useState(null);           // mouse position while drawing
  const dragRef = useRef(null);
  useEffect(() => {
    let raf = 0, last = 0;
    const tick = () => { const m = ovRef.current?.getScreenCTM(); if (m && m.a) { const v = 1 / m.a; if (Math.abs(v - last) / (last || 1) > 0.05) { last = v; setK(v); } } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [ovRef]);

  const drawing = shape.mode === 'plot' || shape.mode === 'road';
  useEffect(() => {
    if (!drawing) { setHover(null); return; }
    const svg = ovRef.current; if (!svg) return;
    const mv = e => setHover(toMap(svg, e.clientX, e.clientY));
    svg.addEventListener('pointermove', mv); return () => svg.removeEventListener('pointermove', mv);
  }, [drawing, ovRef]);

  const sel = shape.mode === 'decor' ? null : shape.sel;
  const isLine = sel?.kind === 'road' && sel.key.startsWith('nr:');
  const basePts = !sel ? null
    : sel.kind === 'plot' ? parsePts(geometry.P.find(p => p[0] === sel.id)?.[3])
    : isLine ? (ad.newRoads?.[sel.key.slice(3)]?.line || [])
    : pathToPts(geometry.G.base[+sel.key.slice(2)]);
  useEffect(() => { setLive(null); }, [sel?.kind, sel?.id, sel?.key]);
  if (shape.mode === 'decor') return <DecorEditor shape={shape} geometry={geometry} ovRef={ovRef} actions={actions} k={k} />;
  const pts = live || basePts;
  const closed = !isLine;

  const snapDelta = (moving, dx, dy, corners, svg, dir) => {
    if (!corners.length) return [dx, dy];
    const th = 9 / (svg.getScreenCTM()?.a || 1);
    let best = null;
    moving.forEach(([px, py]) => corners.forEach(([cx, cy]) => {
      let ex = cx - (px + dx), ey = cy - (py + dy);
      if (dir) { const along = ex * dir[0] + ey * dir[1]; ex = dir[0] * along; ey = dir[1] * along; }
      const d = Math.hypot(ex, ey); if (d < th && (!best || d < best.d)) best = { d, ex, ey };
    }));
    return best ? [dx + best.ex, dy + best.ey] : [dx, dy];
  };

  const startDrag = (e, kind, i) => {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    if (kind === 'body' || (kind === 'side' && !closed)) { const tk = textUnder(e); if (tk && !/^n\d+$/.test(tk)) { actions.editText(tk); return; } }
    const svg = ovRef.current; if (!svg || !basePts) return;
    const orig = basePts.map(p => [...p]);
    const corners = shape.snap !== false ? allCorners(geometry, sel.kind === 'plot' ? 'p' + sel.id : sel.key) : [];
    const start = toMap(svg, e.clientX, e.clientY);
    // which corners move, and in which direction they may move
    let idx = [], dir = null;
    if (kind === 'corner') idx = [i];
    else if (kind === 'body') idx = orig.map((_, j) => j);
    else {
      idx = straightRun(orig, i, closed);
      const a = orig[i], b = orig[(i + 1) % orig.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      dir = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; // side moves straight out / in, stays parallel
    }
    let work = orig;
    dragRef.current = { moved: false };
    const mv = ev => {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 3) dragRef.current.moved = true;
      if (!dragRef.current.moved) return;
      const [x, y] = toMap(svg, ev.clientX, ev.clientY);
      let dx = x - start[0], dy = y - start[1];
      if (dir && !ev.shiftKey) { const s = dx * dir[0] + dy * dir[1]; dx = dir[0] * s; dy = dir[1] * s; }
      if (kind === 'corner' && ev.shiftKey) { const ref = orig[(i - 1 + orig.length) % orig.length], nx = orig[i][0] + dx, ny = orig[i][1] + dy; if (Math.abs(nx - ref[0]) < Math.abs(ny - ref[1])) dx = ref[0] - orig[i][0]; else dy = ref[1] - orig[i][1]; }
      else if (kind !== 'body') [dx, dy] = snapDelta(idx.map(j => orig[j]), dx, dy, corners, svg, dir && !ev.shiftKey ? dir : null);
      work = orig.map((p, j) => (idx.includes(j) ? [p[0] + dx, p[1] + dy] : p));
      setLive(work);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      if (dragRef.current?.moved) actions.commit(sel, work);
      setLive(null); dragRef.current = null;
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const removeCorner = (e, i) => {
    e.stopPropagation();
    const min = isLine ? 2 : 3; if (!basePts || basePts.length <= min) return;
    actions.commit(sel, basePts.filter((_, j) => j !== i));
  };
  const addCorner = (e, i) => {
    e.stopPropagation();
    const svg = ovRef.current; if (!svg || !basePts) return;
    const p = toMap(svg, e.clientX, e.clientY), a = basePts[i], b = basePts[(i + 1) % basePts.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0.05, Math.min(0.95, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const next = basePts.map(q => [...q]); next.splice(i + 1, 0, [a[0] + dx * t, a[1] + dy * t]);
    actions.commit(sel, next);
  };

  const r = 3.2 * k, sw = 1.5 * k, hit = 12 * k;
  const roadW = isLine ? (ad.newRoads?.[sel.key.slice(3)]?.w || 40) : 0;
  return <g className="sh-ui" style={{ pointerEvents: 'auto' }}>
    {/* drawn roads can lie over plots: a hit strip on top so a click picks the road */}
    {shape.mode === 'edit' && Object.entries(ad.newRoads || {}).filter(([kk, v]) => v?.line?.length > 1 && sel?.key !== 'nr:' + kk).map(([kk, v]) =>
      <polyline key={'h' + kk} className="sh-roadhit" points={v.line.map(p => p.join(',')).join(' ')} strokeWidth={Math.max(v.w || 40, 10 * k)}
        onPointerDown={e => { if (e.button) return; e.stopPropagation(); e.preventDefault(); const tk = textUnder(e); actions.select({ kind: 'road', key: 'nr:' + kk }); if (tk && !/^n\d+$/.test(tk)) setTimeout(() => actions.editText(tk), 0); }}><title>New road – click to change it</title></polyline>)}
    {pts && pts.length > 1 && <>
      {closed
        ? <polygon className="sh-body" points={pts.map(p => p.join(',')).join(' ')} strokeWidth={sw} onPointerDown={e => startDrag(e, 'body')}><title>Drag to move the whole {sel.kind === 'plot' ? 'plot' : 'road'}</title></polygon>
        : <polyline className="sh-line" points={pts.map(p => p.join(',')).join(' ')} strokeWidth={Math.max(sw * 3, roadW)} onPointerDown={e => startDrag(e, 'body')}><title>Drag to move the whole road</title></polyline>}
      {pts.map((p, i) => {
        if (!closed && i === pts.length - 1) return null;
        const q = pts[(i + 1) % pts.length];
        return <line key={'s' + i} className="sh-side" x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} strokeWidth={hit} onPointerDown={e => startDrag(e, 'side', i)} onDoubleClick={e => addCorner(e, i)}><title>Drag to move this side · double-click to add a corner</title></line>;
      })}
      {pts.map((p, i) => <circle key={'c' + i} className="sh-corner" cx={p[0]} cy={p[1]} r={r} strokeWidth={sw} onPointerDown={e => startDrag(e, 'corner', i)} onDoubleClick={e => removeCorner(e, i)}><title>Drag to move this corner · double-click to remove it</title></circle>)}
    </>}
    {drawing && (shape.draft || []).length > 0 && <g className="sh-draft" pointerEvents="none">
      {shape.mode === 'road'
        ? <polyline points={[...shape.draft, ...(hover ? [hover] : [])].map(p => p.join(',')).join(' ')} className="sh-draft-road" strokeWidth={+shape.roadW || 60} />
        : <polygon points={[...shape.draft, ...(hover ? [hover] : [])].map(p => p.join(',')).join(' ')} className="sh-draft-plot" strokeWidth={sw * 1.5} />}
      {shape.draft.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === 0 ? r * 1.6 : r} className={i === 0 ? 'sh-first' : 'sh-pt'} strokeWidth={sw} />)}
    </g>}
    {drawing && shape.mode === 'plot' && (shape.draft || []).length >= 3 && <circle className="sh-close" cx={shape.draft[0][0]} cy={shape.draft[0][1]} r={r * 2.6} onPointerDown={e => { e.stopPropagation(); e.preventDefault(); actions.finish(); }}><title>Click to close the plot</title></circle>}
  </g>;
}
