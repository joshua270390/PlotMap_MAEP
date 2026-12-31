// "Trees & cars" tools drawn on top of the map (map coordinates):
//  - drag a tree to move it (pluck & plant) · click it to pick it (then change type / size or delete it)
//  - click a car's road line to pick that car · drag its end dots to change where it drives · drag the line to move it
//  - Plant tree / Add car tools: clicks on the map are handled by App (onTap)
import { useEffect, useRef, useState } from 'react';
import { dashPts } from './decorEdits.js';

const toMap = (svg, cx, cy) => { const m = svg.getScreenCTM(); if (!m) return [cx, cy]; const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; };

export default function DecorEditor({ shape, geometry, ovRef, actions, k = 1 }) {
  const trees = geometry.G?.trees || [], cars = geometry.cars || [], sc = geometry.carScale || 1, dashes = (geometry.G?.dash || []).map(dashPts);
  const sel = shape.sel, tool = shape.tool || 'pick';
  const [live, setLive] = useState(null);              // { kind, i, p:[x,y] } or { kind:'car', i, line }
  const [hover, setHover] = useState(null);
  const drag = useRef(null);
  useEffect(() => { setLive(null); }, [trees, cars, geometry.G?.dash]);
  useEffect(() => {
    if ((tool !== 'car' && tool !== 'dash') || !(shape.draft || []).length) { setHover(null); return; }
    const svg = ovRef.current; if (!svg) return;
    const mv = e => setHover(toMap(svg, e.clientX, e.clientY));
    svg.addEventListener('pointermove', mv); return () => svg.removeEventListener('pointermove', mv);
  }, [tool, shape.draft, ovRef]);

  const start = (e, what, onMove, onDone, onClick) => {
    if (e.button) return;
    e.stopPropagation(); e.preventDefault();
    const svg = ovRef.current; if (!svg) return;
    const p0 = toMap(svg, e.clientX, e.clientY), c0 = [e.clientX, e.clientY];
    drag.current = { moved: false };
    const mv = ev => {
      if (!drag.current.moved && Math.hypot(ev.clientX - c0[0], ev.clientY - c0[1]) < 4) return;
      drag.current.moved = true;
      const p = toMap(svg, ev.clientX, ev.clientY);
      setLive(onMove(p[0] - p0[0], p[1] - p0[1]));
    };
    const up = ev => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      if (drag.current?.moved) { const p = toMap(svg, ev.clientX, ev.clientY); onDone(p[0] - p0[0], p[1] - p0[1]); }
      else if (onClick) onClick();
      drag.current = null;
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };

  const treeAt = i => (live?.kind === 'tree' && live.i === i ? live.p : trees[i]);
  const carAt = i => (live?.kind === 'car' && live.i === i ? live.line : cars[i]);
  const dashAt = i => (live?.kind === 'dash' && live.i === i ? live.line : dashes[i]);
  const onDash = (e, i, end) => {
    const l = dashes[i];
    const moved = (dx, dy) => l.map((p, j) => (end == null || end === j ? [p[0] + dx, p[1] + dy] : p));
    start(e, 'dash',
      (dx, dy) => ({ kind: 'dash', i, line: moved(dx, dy) }),
      (dx, dy) => { actions.setDash(i, moved(dx, dy)); actions.selectDecor({ kind: 'dash', i }); },
      () => actions.selectDecor({ kind: 'dash', i }));
  };
  // double-click on a picked centre line: add a bend point there
  const addBend = (e, i) => {
    e.stopPropagation(); e.preventDefault();
    const svg = ovRef.current, l = dashes[i]; if (!svg || !l) return;
    const [x, y] = toMap(svg, e.clientX, e.clientY);
    let best = 0, bd = Infinity;
    for (let j = 0; j + 1 < l.length; j++) {
      const [a, b] = [l[j], l[j + 1]], vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)));
      const d = Math.hypot(a[0] + vx * t - x, a[1] + vy * t - y); if (d < bd) { bd = d; best = j; }
    }
    actions.setDash(i, [...l.slice(0, best + 1), [x, y], ...l.slice(best + 1)]);
  };

  const onTree = (e, i) => {
    const t = trees[i];
    start(e, 'tree',
      (dx, dy) => ({ kind: 'tree', i, p: [t[0] + dx, t[1] + dy, t[2], t[3]] }),
      (dx, dy) => { actions.moveTree(i, t[0] + dx, t[1] + dy); actions.selectDecor({ kind: 'tree', i }); },
      () => actions.selectDecor({ kind: 'tree', i }));
  };
  const onCar = (e, i, end) => {
    const l = cars[i];
    const moved = (dx, dy) => l.map((p, j) => (end == null || end === j ? [p[0] + dx, p[1] + dy] : p));
    start(e, 'car',
      (dx, dy) => ({ kind: 'car', i, line: moved(dx, dy) }),
      (dx, dy) => { actions.moveCar(i, moved(dx, dy)); actions.selectDecor({ kind: 'car', i }); },
      () => actions.selectDecor({ kind: 'car', i }));
  };

  const r = 4 * k, sw = 1.6 * k;
  return <g className="sh-ui dc-ui" style={{ pointerEvents: 'auto' }}>
    {dashes.map((l0, i) => {
      const l = dashAt(i); if (!l || l.length < 2) return null;
      const on = tool === 'dash' && sel?.kind === 'dash' && sel.i === i, d = 'M' + l.map(p => p.join(',')).join('L');
      return <g key={'d' + i} className={'dc-dash' + (on ? ' on' : '')}>
        <path className="dc-dashhit" d={d} pointerEvents={tool === 'dash' ? undefined : 'none'} strokeWidth={Math.max(16 * sc, 10 * k)} onPointerDown={e => onDash(e, i)} onDoubleClick={e => on && addBend(e, i)}><title>Road centre line – click to pick it, drag its end dots to extend it</title></path>
        <path className="dc-dashline" d={d} strokeWidth={sw * (on ? 2 : 1.2)} pointerEvents="none" />
        {on && l.map((p, j) => <circle key={j} className="sh-corner" cx={p[0]} cy={p[1]} r={r * 1.3} strokeWidth={sw} onPointerDown={e => onDash(e, i, j)}><title>Drag to extend / move this end</title></circle>)}
      </g>;
    })}
    {cars.map((l0, i) => {
      const l = carAt(i); if (!l || l.length < 2) return null;
      const on = tool === 'pick' && sel?.kind === 'car' && sel.i === i, w = Math.max(26 * sc, 12 * k);
      return <g key={'c' + i} className={'dc-car' + (on ? ' on' : '')}>
        <line className="dc-carhit" pointerEvents={tool === 'pick' ? undefined : 'none'} x1={l[0][0]} y1={l[0][1]} x2={l[1][0]} y2={l[1][1]} strokeWidth={w} onPointerDown={e => onCar(e, i)}><title>Car – click to pick it, drag to move its road line</title></line>
        <line className="dc-carline" x1={l[0][0]} y1={l[0][1]} x2={l[1][0]} y2={l[1][1]} strokeWidth={sw * (on ? 2 : 1.2)} pointerEvents="none" />
        {on && l.map((p, j) => <circle key={j} className="sh-corner" cx={p[0]} cy={p[1]} r={r * 1.3} strokeWidth={sw} onPointerDown={e => onCar(e, i, j)}><title>Drag to change where the car drives</title></circle>)}
      </g>;
    })}
    {trees.map((t0, i) => {
      const t = treeAt(i); if (!t) return null;
      const rr = Math.max((+t[2] || 8) * 1.5, 7 * k), on = sel?.kind === 'tree' && sel.i === i;
      return <circle key={'t' + i} className={'dc-tree' + (on ? ' on' : '')} pointerEvents={tool === 'pick' ? undefined : 'none'} cx={t[0]} cy={t[1] - (+t[2] || 8) * 0.9} r={rr} strokeWidth={sw} onPointerDown={e => onTree(e, i)}><title>Tree – drag to move it, click to pick it</title></circle>;
    })}
    {live?.kind === 'tree' && <use href={{ c: '#tr-c', p: '#tr-p', pi: '#tr-pi' }[live.p[3]] || '#tr1'} pointerEvents="none" opacity=".75"
      x={live.p[0] - live.p[2] * 1.45} y={live.p[1] - live.p[2] * 2.9 * 1.2 * 0.62} width={live.p[2] * 2.9} height={live.p[2] * 2.9 * 1.2} />}
    {(tool === 'car' || tool === 'dash') && (shape.draft || []).length > 0 && <g className="sh-draft" pointerEvents="none">
      {hover && <line x1={shape.draft[0][0]} y1={shape.draft[0][1]} x2={hover[0]} y2={hover[1]} className="dc-draft" strokeWidth={sw * 2} />}
      <circle cx={shape.draft[0][0]} cy={shape.draft[0][1]} r={r * 1.4} className="sh-first" strokeWidth={sw} />
    </g>}
  </g>;
}
