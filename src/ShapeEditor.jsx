// Studio shape tools drawn on top of the map (map coordinates):
//  - selected plot / road: drag a corner, drag "+" on an edge to add a corner, double-click a corner to remove it,
//    drag the shape itself to move it; corners snap onto nearby corners of other plots and roads.
//  - drawing a new plot / road: the corners placed so far and a line to the mouse.
import { useEffect, useRef, useState } from 'react';
import { allCorners, parsePts, pathToPts } from './shapeEdits.js';

const toMap = (svg, cx, cy) => { const m = svg.getScreenCTM(); if (!m) return [cx, cy]; const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; };

export default function ShapeEditor({ shape, geometry, ad, ovRef, actions }) {
  const [k, setK] = useState(1);                      // map units per screen pixel (handles stay the same size on screen)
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

  const sel = shape.sel;
  const isLine = sel?.kind === 'road' && sel.key.startsWith('nr:');
  const basePts = !sel ? null
    : sel.kind === 'plot' ? parsePts(geometry.P.find(p => p[0] === sel.id)?.[3])
    : isLine ? (ad.newRoads?.[sel.key.slice(3)]?.line || [])
    : pathToPts(geometry.G.base[+sel.key.slice(2)]);
  useEffect(() => { setLive(null); }, [sel?.kind, sel?.id, sel?.key]);
  const pts = live || basePts;

  const startDrag = (e, kind, i) => {
    e.stopPropagation(); e.preventDefault();
    const svg = ovRef.current; if (!svg || !basePts) return;
    let work = basePts.map(p => [...p]);
    if (kind === 'mid') { const a = work[i], b = work[(i + 1) % work.length]; work.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); i += 1; }
    const corners = shape.snap ? allCorners(geometry, sel.kind === 'plot' ? 'p' + sel.id : sel.key) : [];
    const start = toMap(svg, e.clientX, e.clientY), orig = work.map(p => [...p]);
    dragRef.current = { moved: kind === 'mid' };
    setLive(work);
    const mv = ev => {
      const [x, y] = toMap(svg, ev.clientX, ev.clientY);
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 3) dragRef.current.moved = true;
      if (kind === 'body') { const dx = x - start[0], dy = y - start[1]; work = orig.map(([px, py]) => [px + dx, py + dy]); }
      else {
        let nx = x, ny = y;
        if (ev.shiftKey) { const ref = orig[(i - 1 + orig.length) % orig.length]; if (Math.abs(nx - ref[0]) < Math.abs(ny - ref[1])) nx = ref[0]; else ny = ref[1]; } // straight line
        else if (corners.length) { let best = null, bd = 10 * (1 / (svg.getScreenCTM()?.a || 1)); corners.forEach(c => { const d = Math.hypot(c[0] - nx, c[1] - ny); if (d < bd) { bd = d; best = c; } }); if (best) { nx = best[0]; ny = best[1]; } }
        work = work.map((p, j) => (j === i ? [nx, ny] : p));
      }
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

  const r = 4.5 * k, rm = 3.6 * k, sw = 1.2 * k;
  const closed = !isLine;
  return <g className="sh-ui" style={{ pointerEvents: 'auto' }}>
    {pts && pts.length > 1 && <>
      {closed
        ? <polygon className="sh-body" points={pts.map(p => p.join(',')).join(' ')} strokeWidth={sw} onPointerDown={e => startDrag(e, 'body')} />
        : <polyline className="sh-line" points={pts.map(p => p.join(',')).join(' ')} strokeWidth={Math.max(sw * 3, (ad.newRoads?.[sel.key.slice(3)]?.w || 40))} onPointerDown={e => startDrag(e, 'body')} />}
      {pts.map((p, i) => {
        if (!closed && i === pts.length - 1) return null;
        const q = pts[(i + 1) % pts.length];
        return <g key={'m' + i} className="sh-mid" onPointerDown={e => startDrag(e, 'mid', i)}>
          <circle cx={(p[0] + q[0]) / 2} cy={(p[1] + q[1]) / 2} r={rm} strokeWidth={sw * 0.7} />
          <path d={`M${(p[0] + q[0]) / 2 - rm * 0.55},${(p[1] + q[1]) / 2}h${rm * 1.1}M${(p[0] + q[0]) / 2},${(p[1] + q[1]) / 2 - rm * 0.55}v${rm * 1.1}`} strokeWidth={sw * 0.7} />
          <title>Drag to add a corner here</title>
        </g>;
      })}
      {pts.map((p, i) => <circle key={'c' + i} className="sh-corner" cx={p[0]} cy={p[1]} r={r} strokeWidth={sw} onPointerDown={e => startDrag(e, 'corner', i)} onDoubleClick={e => removeCorner(e, i)}><title>Drag to move · double-click to remove</title></circle>)}
    </>}
    {drawing && (shape.draft || []).length > 0 && <g className="sh-draft" pointerEvents="none">
      {shape.mode === 'road'
        ? <polyline points={[...shape.draft, ...(hover ? [hover] : [])].map(p => p.join(',')).join(' ')} className="sh-draft-road" strokeWidth={+shape.roadW || 60} />
        : <polygon points={[...shape.draft, ...(hover ? [hover] : [])].map(p => p.join(',')).join(' ')} className="sh-draft-plot" strokeWidth={sw} />}
      {shape.draft.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === 0 ? r * 1.25 : r * 0.8} className={i === 0 ? 'sh-first' : 'sh-pt'} strokeWidth={sw} />)}
    </g>}
    {drawing && shape.mode === 'plot' && (shape.draft || []).length >= 3 && <circle className="sh-close" cx={shape.draft[0][0]} cy={shape.draft[0][1]} r={r * 1.6} onPointerDown={e => { e.stopPropagation(); e.preventDefault(); actions.finish(); }}><title>Click to close the plot</title></circle>}
  </g>;
}
