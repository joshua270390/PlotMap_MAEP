import { valueForPlot, idForInventoryNumber, mapPointFromScreen } from './plotKeys.js';
import { downloadMap } from './mapDownload.js';
import { forwardRef, memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { P as V_P, G as V_G, LB as V_LB } from './data.js';
import { COMPANY, LAYOUT, PROJECT } from './config.js';
import { NAMES, PM, cents, inr } from './plots.js';
import CanvasEditor from './CanvasEditor.jsx';
import ShapeEditor from './ShapeEditor.jsx';
import { TREE_SYMBOL } from './decorEdits.js';
import { constrainMove, fxId, hasShadow, plotOfText, tStyle, tWrap } from './canvasStyle.js';

// Editable text wrapper: move/rotate lives on the <g>, look lives on the <text>.
// Optional text background (rect sized to the text) and text shadow (SVG drop shadow).
const EMPTY = {};
const ET = ({ k, s, cx, cy, children }) => {
  const rr = useRef(null), gr = useRef(null);
  const sh = hasShadow(s), bg = s && s.bgColor;
  useLayoutEffect(() => {
    if (!bg || !rr.current || !gr.current) return;
    const t = gr.current.querySelector('text'); if (!t) return;
    const b = t.getBBox(), px = b.height * 0.22, py = b.height * 0.08, r = rr.current;
    r.setAttribute('x', b.x - px); r.setAttribute('y', b.y - py); r.setAttribute('width', b.width + px * 2); r.setAttribute('height', b.height + py * 2);
    r.setAttribute('rx', b.height * 0.15);
    const tf = t.getAttribute('transform'); if (tf) r.setAttribute('transform', tf); else r.removeAttribute('transform');
  });
  const op = v => v == null ? 1 : Math.max(0, Math.min(100, +v)) / 100;
  return <g data-tw={k} data-cx={cx} data-cy={cy} transform={tWrap(s, cx, cy)}>
    {sh && <filter id={fxId(k)} x="-100%" y="-100%" width="300%" height="300%"><feDropShadow dx={+s.shX || 0} dy={+s.shY || 0} stdDeviation={+s.shBlur || 0} floodColor={s.shColor} floodOpacity={op(s.shOp)} /></filter>}
    {bg && <rect ref={rr} className="tbg" fill={s.bgColor} fillOpacity={op(s.bgOp)} pointerEvents="none" />}
    {sh || bg ? <g ref={gr} filter={sh ? `url(#${fxId(k)})` : undefined}>{children}</g> : children}
  </g>;
};

const TREE = `<symbol id="tr1" viewBox="0 0 100 120"><ellipse cx="50" cy="111" rx="30" ry="7" fill="rgba(0,0,0,.24)"/><path class="tk" d="M44 112 L47 66 L53 66 L56 112Z"/><path class="tk" d="M50 88 L36 72 L40 70 L50 80Z"/><circle class="g1" cx="50" cy="46" r="34"/><circle class="g1" cx="25" cy="62" r="22"/><circle class="g1" cx="75" cy="62" r="22"/><circle class="g2" cx="48" cy="42" r="28"/><circle class="g2" cx="28" cy="57" r="16"/><circle class="g2" cx="72" cy="57" r="16"/><circle class="g3" cx="40" cy="32" r="13"/><circle class="g3" cx="63" cy="44" r="9"/><circle class="g3" cx="25" cy="52" r="7"/></symbol><symbol id="tr-c" viewBox="0 0 100 120"><ellipse cx="50" cy="112" rx="20" ry="5" fill="rgba(0,0,0,.22)"/><path class="tk" d="M46 112 Q49 78 54 42 L58 43 Q54 78 53 112Z"/><g transform="translate(56 42) scale(.92)"><path class="g2" transform="rotate(-70)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g1" transform="rotate(-35)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g2" transform="rotate(0)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g1" transform="rotate(30)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g2" transform="scale(-1 1) rotate(-70)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g1" transform="scale(-1 1) rotate(-35)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g2" transform="scale(-1 1) rotate(0)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g1" transform="scale(-1 1) rotate(30)" d="M0 0 Q18 -13 42 3 Q38 5 35 9 Q18 -3 0 4Z"/><path class="g3" d="M0 0 Q-3 -18 3 -30 Q4 -16 3 0Z"/></g><circle cx="52" cy="46" r="4.2" fill="#8a5a2b"/><circle cx="59.5" cy="47" r="4.2" fill="#6f4520"/><circle cx="56" cy="50.5" r="3.8" fill="#7d5026"/></symbol><symbol id="tr-p" viewBox="0 0 100 120"><ellipse cx="50" cy="112" rx="24" ry="6" fill="rgba(0,0,0,.22)"/><path class="tk" d="M45 112 L47 52 L53 52 L55 112Z"/><path d="M46 100h8M46 88h8M47 76h6M47 64h6" stroke="rgba(0,0,0,.28)" stroke-width="2"/><g transform="translate(50 52)"><ellipse class="g1" transform="rotate(-180) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g2" transform="rotate(-160) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g1" transform="rotate(-140) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g2" transform="rotate(-120) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g1" transform="rotate(-100) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g2" transform="rotate(-80) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g1" transform="rotate(-60) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g2" transform="rotate(-40) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g1" transform="rotate(-20) translate(23 0)" rx="24" ry="4.6"/><ellipse class="g2" transform="rotate(0) translate(23 0)" rx="24" ry="4.6"/><circle class="g3" r="7"/></g></symbol><symbol id="tr-pi" viewBox="0 0 100 120"><ellipse cx="50" cy="112" rx="24" ry="6" fill="rgba(0,0,0,.22)"/><path class="tk" d="M46 112 L46 90 L54 90 L54 112Z"/><path class="pi1" d="M50 6 L70 36 L60 36 L78 62 L66 62 L86 94 L14 94 L34 62 L22 62 L40 36 L30 36Z"/><path class="pi2" d="M50 6 L40 36 L30 36 L50 20Z M40 36 L22 62 L34 62 L50 44Z M34 62 L14 94 L32 94 L50 72Z"/></symbol>`;

// Static drawing: never re-renders.
const fillOf = c => c ? { fill: c } : undefined;
// Moving cars on road centre lines (opt-in per geometry via `cars`).
const CAR_COLORS = ['#facc15', '#2563eb', '#f8fafc', '#ef4444', '#f59e0b', '#0ea5e9', '#16a34a', '#2563eb'];
const Cars = memo(({ lines = [], scale = 1 }) => {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  return <g className="map-cars" pointerEvents="none">{lines.map(([a, b], i) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), o = 11 * scale, nx = -dy / len * o, ny = dx / len * o;
    const path = `M${a[0] + nx},${a[1] + ny}L${b[0] + nx},${b[1] + ny}L${b[0] - nx},${b[1] - ny}L${a[0] - nx},${a[1] - ny}Z`;
    return <g key={i} fill={CAR_COLORS[i % CAR_COLORS.length]}>
      <g transform={scale === 1 ? undefined : `scale(${scale})`}><rect x="-18" y="-9" width="36" height="18" rx="6" stroke="rgba(0,0,0,.35)" strokeWidth="1.5" />
      <rect x="-7" y="-7" width="13" height="14" rx="3" fill="#0b1220" opacity=".72" /></g>
      <animateMotion dur={(len * 2 / (95 * scale)).toFixed(1) + 's'} repeatCount="indefinite" rotate="auto" path={path} begin={(-i * 1.7).toFixed(1) + 's'} />
    </g>;
  })}</g>;
});
const Ground = memo(({ colors = {}, fills = {}, G }) => (
  <>
    {G.base.map((d, i) => <path key={'b' + i} d={d} data-sk={'rd' + i} className="rd" style={fillOf(fills['rd' + i] || colors.road)} />)}
    {G.park.map((d, i) => <path key={'p' + i} d={d} data-sk={'pk' + i} className="pk" style={fillOf(fills['pk' + i] || colors.soil)} />)}
    {G.misc.map((d, i) => <path key={'m' + i} d={d} data-sk={'ms' + i} className="ms" style={fillOf(fills['ms' + i])} />)}
    {(G.newRoads || []).map((d, i) => <path key={'nr' + i} d={d} data-sk={G.newRoadKeys[i]} className="rd" style={fillOf(fills[G.newRoadKeys[i].split(':').slice(0, 2).join(':')] || colors.road)} />)}
    {G.dash.map((d, i) => <path key={'d' + i} d={d} className="dash" />)}
    {(G.newRoadDash || []).map((d, i) => <path key={'nd' + i} d={d} className="dash" />)}
  </>
));
const Trees = memo(({ G }) => {
  const uses = useMemo(() => [...G.trees].sort((a, b) => a[1] - b[1]).map(([x, y, r, t], i) => {
    const h = Math.abs(Math.round(x * 3 + y * 5)) % 5, w = r * 2.9 * (0.94 + h * 0.03) * (t === 'c' ? 1.25 : 1), hh = w * 1.2;
    return <use key={i} href={TREE_SYMBOL[t] || '#tr1'} x={x - w / 2} y={y - hh * 0.62} width={w} height={hh} />;
  }), [G]);
  return <><defs dangerouslySetInnerHTML={{ __html: TREE }} /><g className="trees">{uses}</g></>;
});
const Dims = memo(({ LB, ts = {}, ov = {} }) => LB.map(([s, x, y, r], i) => (
  <ET key={i} k={'lb' + i} s={ts['lb' + i]} cx={x} cy={y}><text data-tk={'lb' + i} data-saraswathi-dimension={i} className={'saraswathi-dimension' + (/ROAD/i.test(s) ? ' road-name' : '')} style={tStyle(ts['lb' + i])} transform={`translate(${x} ${y}) rotate(${r}) translate(0 0)`}>{ov['lb' + i] || s}</text></ET>
)));
// Copies pasted in Admin studio (road names, labels).
const ExtraTexts = memo(({ xt = {}, ts = {} }) => <g className="extra-texts">{Object.entries(xt).filter(([, v]) => v).map(([k, { t, x, y, r = 0, cls = 'road-label' }]) => <ET key={k} k={k} s={ts[k]} cx={x} cy={y}><text data-tk={k} className={cls} style={tStyle(ts[k])} transform={`translate(${x} ${y}) rotate(${r})`}>{t}</text></ET>)}</g>);

// Uploaded / added plot dimensions are feet: show a ' after a plain number (12.20 -> 12.20').
const dimText = d => { const t = String(d.t ?? '').trim(); return d.k[0] === 'a' && /^\d+(?:\.\d+)?$/.test(t) ? t + "'" : d.t; };
const Measures = memo(({ ax, selD, ts = {} }) => ax.dmList().map(d => (
  <ET key={d.k} k={'dm:' + d.k} s={ts['dm:' + d.k]} cx={d.x} cy={d.y}><text data-tk={'dm:' + d.k} data-dm={d.k} className={'dm' + (selD === d.k ? ' dsel' : '')} style={tStyle(ts['dm:' + d.k])} transform={`translate(${d.x} ${d.y}) rotate(${d.r})`}>{dimText(d)}</text></ET>
)));

const PlotAreaLabels = memo(({ labels = [] }) => <g className="plot-area-labels">{labels.map(({ id, x, y, area, cents }) => <text key={id} x={x} y={y} className="plot-area-label">{area} Sq.ft. · {cents} cents</text>)}</g>);
const RoadLabels = memo(({ labels = [], ts = {}, ov = {} }) => <g className="road-labels">{labels.map(({ text, x, y, rotate = 0 }, i) => <ET key={i} k={'rl' + i} s={ts['rl' + i]} cx={x} cy={y}><text data-tk={'rl' + i} x={x} y={y} transform={`rotate(${rotate} ${x} ${y})`} className="road-label" style={tStyle(ts['rl' + i])}>{ov['rl' + i] || text}</text></ET>)}</g>);
const DimensionLabels = memo(({ labels = [], ts = {}, ov = {} }) => <g className="dimension-labels">{labels.map(({ text, x, y, rotate = 0 }, i) => <ET key={i} k={'dl' + i} s={ts['dl' + i]} cx={x} cy={y}><text data-tk={'dl' + i} x={x} y={y} transform={`rotate(${rotate} ${x} ${y})`} className="dimension-label" style={tStyle(ts['dl' + i])}>{ov['dl' + i] || text}</text></ET>)}</g>);

const Plots = memo(({ P, status, filt, sel, ax, colors = {} }) => (
  <>
    {P.map(([id, , , pt]) => {
      const v = status[id] || 'a';
      return (
        <path key={id} data-id={id} d={'M' + pt.replace(/ /g, 'L') + 'Z'}
          className={'p ' + v + (colors[id] ? ' cc' : '') + (sel === id ? ' sel' : '')} style={colors[id] ? { fill: colors[id], '--custom-fill': colors[id] } : undefined}>
          <title>Plot {ax.lbl(id)}</title>
        </path>
      );
    })}
  </>
));
const EnquiryPins = memo(({ P, enquiries, ax }) => {
  const pins = enquiries.map(item => {
    // Bookings carry the inventory number; on a renumbered map that differs from the label shown.
    const id = idForInventoryNumber(P, ax.geometry, item.plotNumber);
    if (id == null) return null;
    const plot = P.find(row => row[0] === id);
    if (!plot) return null;
    const points = plot[3].split(' ').map(pair => pair.split(',').map(Number));
    const topRight = points.reduce((best, point) => point[0] - point[1] > best[0] - best[1] ? point : best, points[0]);
    const x = topRight[0] - 18;
    const y = topRight[1] + 34;
    const names = (item.names || []).filter(Boolean);
    if (!names.length) return null;
    return <g key={String(item.plotNumber)} data-enquiry-pin="true" className="enquiry-map-pin" transform={`translate(${x} ${y}) rotate(22)`}>
      <title>{`Enquiry for Unit ${ax.lbl(id)}: ${names.join(', ')}`}</title>
      <ellipse className="pin-shadow" cx="3" cy="0.5" rx="5" ry="1.6" />
      <line className="pin-needle" x1="0" y1="0" x2="0" y2="-15" />
      <ellipse className="pin-collar" cx="0" cy="-15.5" rx="9" ry="3.6" />
      <path className="pin-body" d="M-4.2 -16 L-3 -28 L3 -28 L4.2 -16 Z" />
      <ellipse className="pin-cap" cx="0" cy="-29" rx="7.6" ry="3.8" />
      <ellipse className="pin-shine" cx="-2.6" cy="-30" rx="2.6" ry="1.1" />
    </g>;
  });
  return <g className="admin-enquiry-pins" aria-label="Customer enquiry pins">
    <defs>
      <linearGradient id="pinRed" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#6ea8ff" /><stop offset=".45" stopColor="#2563eb" /><stop offset="1" stopColor="#173a8a" /></linearGradient>
    </defs>
    {pins}
  </g>;
});

const PlotNumbers = memo(({ P, status, filt, ax, ts = {} }) => (
  <>
    {P.map(([id]) => {
      const v = status[id] || 'a', [x, y] = ax.posOf(id), k = 'n' + id;
      return <ET key={id} k={k} s={ts[k]} cx={x} cy={y}><text data-tk={k} x={x} y={y} className={'n ' + v} style={tStyle(ts[k])}>{ax.lbl(id)}</text></ET>;
    })}
  </>
));

const Tooltip = forwardRef(({ status, vpRef, ax, details = {} }, ref) => {
  const [t, setT] = useState(null);
  const el = useRef(null);
  useImperativeHandle(ref, () => ({ show: (id, cx, cy) => setT({ id, cx, cy }), hide: () => setT(null) }), []);
  useLayoutEffect(() => {
    if (!t || !el.current) return;
    const r = vpRef.current.getBoundingClientRect(), w = el.current.offsetWidth, h = el.current.offsetHeight;
    let x = t.cx - r.left - w / 2, y = t.cy - r.top - h - 18;
    if (y < 8) y = t.cy - r.top + 22;
    x = Math.max(8, Math.min(r.width - w - 8, x));
    el.current.style.transform = `translate(${x}px,${y}px)`;
  });
  const s = t ? status[t.id] || 'a' : 'a', a = t ? ax.areaOf(t.id) : 0, [c, rem] = cents(a);
  const customer = t ? valueForPlot(details, ax.geometry, t.id) : null;
  return (
    <div id="tip" role="tooltip" hidden={!t} ref={el}>
      {t && <>
        <div className="chips"><span className="ch u">Unit: {ax.lbl(t.id)}</span><span className={'ch ' + s}>Status: {NAMES[s]}</span></div>
        <div className="ar"><b>{a} Sq.ft.</b><span> &middot; {c} cent {rem} sqft <small>approx.</small></span></div>
        {(s === 'b' || s === 's') && <div className="plot-customer-detail"><strong>This plot is {s === 'b' ? 'Booked' : 'Sold'} by:</strong><span>Name: {customer?.name || '—'}</span><span>Mobile No: {customer?.mobile || '—'}</span></div>}
        {ax.rate > 0 && <><hr /><div className="pr"><i>Actual Price</i><b>{inr(a * ax.rate)}</b></div></>}
      </>}
    </div>
  );
});

const PlotMap = forwardRef(function PlotMap({ backToProject, geometry, projectName, layoutName, status, details = {}, filt, setFilt, sel, selD, setSel, onTap, ax, admin, addMode, adminEnquiries = [], cv = null, setCv, setAd, history, onOpen3D, shape = null, shapeActions, children }, ref) {
  const dimsKey = 'plotmap-dims-hidden:' + (geometry?.key || 'velavan_nagar');
  const [dimsHidden, setDimsHidden] = useState(() => { try { return window.localStorage.getItem(dimsKey) === '1'; } catch { return false; } });
  const toggleDims = () => setDimsHidden(v => { const n = !v; try { window.localStorage.setItem(dimsKey, n ? '1' : '0'); } catch { /* storage off */ } return n; });
  // Grace-style maps (3D enabled) always show the button, even before any dimensions are uploaded.
  const hasDims = ax.dmList().length > 0 || (!geometry?.compact && (geometry?.LB || []).length > 0) || !!geometry?.show3D;
  const { P, G, LB, bounds: layoutBounds, plotAreaLabels = [], roadLabels = [], dimensionLabels = [] } = geometry || { P: V_P, G: V_G, LB: V_LB, bounds: { x: 369, y: 160, width: 2501, height: 3012 } };
  // Project maps get the company logo (top-left) and a north compass (top-right),
  // like Velavan Nagar, in a band added above the layout so they never cover plots.
  const brandBand = geometry?.compact ? Math.round(Math.max(layoutBounds.width, layoutBounds.height) * 0.12) : 0;
  const bounds = useMemo(() => brandBand ? { ...layoutBounds, y: layoutBounds.y - brandBand, height: layoutBounds.height + brandBand } : layoutBounds, [layoutBounds, brandBand]);
  const vpRef = useRef(null), stageRef = useRef(null), ovRef = useRef(null), topRef = useRef(null), tipRef = useRef(null), qRef = useRef(null);
  const view = useRef({}), cb = useRef({});
  const [msg, setMsg] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [multiOn, setMultiOn] = useState(false);
  // Map point under the pointer = screen offset / zoom + where the SVG viewBox starts (compact maps start at bounds.x / bounds.y).
  cb.current = { onTap, ax, admin, setAd, multiOn, ox: geometry?.compact ? bounds.x : 0, oy: geometry?.compact ? bounds.y : 0 };

  useImperativeHandle(ref, () => ({ focusOn: id => view.current.focusOn(id) }), []);

  useEffect(() => {
    const vp = vpRef.current, stage = stageRef.current, ov = ovRef.current, v = view.current;
    // Keep the installed Android app's toolbar layout separate from the website.
    const nativeApp = /MAEPApp/i.test(navigator.userAgent) || window.Capacitor?.isNativePlatform?.() === true;
    vp.dataset.nativeApp = String(nativeApp);
    Object.assign(v, { s: 0.2, tx: 0, ty: 0, fitS: 0.2, z: null });
    const hideTip = () => tipRef.current && tipRef.current.hide();
    const apply = () => {
      stage.style.transform = `translate(${v.tx}px,${v.ty}px) scale(${v.s})`;
      ov.classList.toggle('zm', v.s > v.fitS * 1.6);
      const z = v.s < 0.25 ? '1' : v.s < 0.5 ? '2' : '3';
      if (z !== v.z) { v.z = z; ov.setAttribute('data-z', z); }
    };
    const go = anim => { if (anim) { stage.classList.add('anim'); setTimeout(() => stage.classList.remove('anim'), 420); } apply(); };
    v.fit = anim => {
      const r = vp.getBoundingClientRect(), tp = topRef.current, th = Math.round(tp.offsetTop + tp.offsetHeight + 12), bx = bounds.x, by = bounds.y, bw = bounds.width, bh = bounds.height;
      vp.style.setProperty('--th', th + 'px');
      v.fitS = Math.min(r.width / bw, (r.height - th) / bh) * 0.98; v.s = v.fitS;
      const own = !!geometry?.compact, ox = own ? 0 : bx, oy = own ? 0 : by;
      v.tx = (r.width - bw * v.s) / 2 - ox * v.s; v.ty = th + (r.height - th - bh * v.s) / 2 - oy * v.s; go(anim);
    };
    v.zoomAt = (cx, cy, f, anim) => {
      const ns = Math.min(1.6, Math.max(v.fitS * 0.8, v.s * f));
      v.tx = cx - (cx - v.tx) * ns / v.s; v.ty = cy - (cy - v.ty) * ns / v.s; v.s = ns; go(anim);
    };
    v.focusOn = id => {
      const r = vp.getBoundingClientRect(), q = cb.current.ax.posOf(id);
      v.s = Math.max(v.s, Math.min(1.2, v.fitS * 4)); const own = !!geometry?.compact; v.tx = r.width / 2 - (q[0] - (own ? bounds.x : 0)) * v.s; v.ty = r.height * 0.4 - (q[1] - (own ? bounds.y : 0)) * v.s; go(true);
    };
    v.fit(false);

    const skip = '.zoom,.top,.legend,.apn,#admbtn,.cv-ui,.cv-hist,.btn-3d,.btn-dims,.sh-ui';
    const ptr = new Map(); let moved = 0, tgt = null, tgtD = null, tgtT = null, tgtS = null, drag = null, pd = 0;
    const onWheel = e => {
      if (e.target.closest(skip)) return;
      e.preventDefault(); hideTip();
      const r = vp.getBoundingClientRect(); v.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    const onDown = e => {
      if (e.target.closest(skip) || e.target.closest('[data-enquiry-pin]')) return;
      vp.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptr.size === 1) {
        moved = 0; tgt = e.target.closest('[data-id]'); tgtD = e.target.closest('[data-dm]'); tgtT = e.target.closest('[data-tk]'); tgtS = e.target.closest('[data-sk]');
        const wrap = tgtT && tgtT.closest('[data-tw]');
        drag = cb.current.admin && wrap ? { key: tgtT.dataset.tk, wrap, text: tgtT, plot: plotOfText(tgtT), sx: e.clientX, sy: e.clientY, base: cb.current.ax.ad.textStyles?.[tgtT.dataset.tk] || {}, ddx: 0, ddy: 0 } : null;
      }
      else { const a = [...ptr.values()]; pd = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); moved = 99; }
    };
    const onMove = e => {
      const p = ptr.get(e.pointerId);
      if (!p) {
        if (e.pointerType !== 'mouse' || ptr.size || cb.current.admin) return;
        const t = e.target.closest('[data-id]');
        if (t) tipRef.current.show(+t.dataset.id, e.clientX, e.clientY); else hideTip();
        return;
      }
      const r = vp.getBoundingClientRect();
      if (ptr.size === 1) {
        if (moved > 6) hideTip();
        const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
        if (drag) {
          if (moved > 6) {
            const b = drag.base, bx = +b.dx || 0, by = +b.dy || 0;
            const [nx, ny] = constrainMove(drag.wrap, drag.text, drag.plot, b, bx + (e.clientX - drag.sx) / v.s, by + (e.clientY - drag.sy) / v.s, [bx + drag.ddx, by + drag.ddy]);
            drag.ddx = nx - bx; drag.ddy = ny - by;
          }
        } else { v.tx += dx; v.ty += dy; apply(); }
      } else if (ptr.size === 2) {
        const o = [...ptr.entries()].find(([k]) => k !== e.pointerId)[1], d = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (pd) v.zoomAt((e.clientX + o.x) / 2 - r.left, (e.clientY + o.y) / 2 - r.top, d / pd);
        pd = d;
      }
      p.x = e.clientX; p.y = e.clientY;
    };
    const onUp = e => {
      const was = ptr.size; ptr.delete(e.pointerId);
      if (drag && was === 1 && moved >= 6) {
        const d = drag; drag = null;
        const r1 = x => Math.round(x * 10) / 10;
        cb.current.setAd(ad => { const all = { ...(ad.textStyles || {}) }, o = { ...(all[d.key] || {}) }; o.dx = r1((+o.dx || 0) + d.ddx); o.dy = r1((+o.dy || 0) + d.ddy); all[d.key] = o; return { ...ad, textStyles: all }; });
        cb.current.onTap({ tk: d.key, keep: true });
        return;
      }
      drag = null;
      if (was === 1 && moved < 6 && e.type === 'pointerup') {
        hideTip();
        const r = vp.getBoundingClientRect();
        cb.current.onTap({ id: tgt ? +tgt.dataset.id : null, dm: tgtD ? tgtD.dataset.dm : null, tk: tgtT ? tgtT.dataset.tk : null, sk: tgtS ? tgtS.dataset.sk : null, multi: e.shiftKey || e.ctrlKey || e.metaKey || cb.current.multiOn, ...mapPointFromScreen({ clientX: e.clientX, clientY: e.clientY, rectLeft: r.left, rectTop: r.top, tx: v.tx, ty: v.ty, s: v.s, originX: cb.current.ox, originY: cb.current.oy }) });
      }
    };
    const onKey = e => { if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); qRef.current.focus(); } };
    const positionAdminBelowSearch = () => {
      const header = topRef.current;
      if (!header) return;
      const rect = header.getBoundingClientRect();
      document.documentElement.style.setProperty('--admin-search-top', Math.ceil(rect.bottom + 12) + 'px');
    };
    const onResize = () => { v.fit(false); positionAdminBelowSearch(); };
    positionAdminBelowSearch();
    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('pointerdown', onDown); vp.addEventListener('pointermove', onMove);
    vp.addEventListener('pointerup', onUp); vp.addEventListener('pointercancel', onUp); vp.addEventListener('pointerleave', hideTip);
    addEventListener('resize', onResize); addEventListener('keydown', onKey);
    return () => {
      vp.removeEventListener('wheel', onWheel); vp.removeEventListener('pointerdown', onDown); vp.removeEventListener('pointermove', onMove);
      vp.removeEventListener('pointerup', onUp); vp.removeEventListener('pointercancel', onUp); vp.removeEventListener('pointerleave', hideTip);
      removeEventListener('resize', onResize); removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => { ovRef.current.classList.toggle('adm', !!admin); }, [admin]);
  useEffect(() => { vpRef.current.classList.toggle('shape-on', !!shape); vpRef.current.classList.toggle('shape-draw', !!shape && shape.mode !== 'edit'); }, [shape]);
  useEffect(() => { vpRef.current.classList.toggle('addm', !!addMode); }, [addMode]);
  useEffect(() => {
    if (!searchOpen) return;
    const close = e => { if (!e.target.closest('.sw') && !e.target.closest('.search-toggle')) setSearchOpen(false); };
    const esc = e => { if (e.key === 'Escape') setSearchOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [searchOpen]);

  const n = { a: 0, r: 0, b: 0, s: 0 };
  P.forEach(([id]) => { n[status[id] || 'a']++; });
  const center = f => { const r = vpRef.current.getBoundingClientRect(); view.current.zoomAt(r.width / 2, r.height / 2, f, true); };
  const search = e => {
    if (e.key !== 'Enter') return;
    const val = e.target.value.trim(), fid = ax.findId(val), hit = fid != null ? [fid] : null;
    if (!hit) { setMsg('Plot ' + (val || '?') + ' is not on this layout. Try a number from the drawing.'); return; }
    const id = hit[0]; setMsg(''); setSel(id); setSearchOpen(false); view.current.focusOn(id);
    setTimeout(() => { const r = vpRef.current.getBoundingClientRect(); tipRef.current.show(id, r.left + r.width / 2, r.top + r.height * 0.4); }, 450);
  };
  const [dlOpen, setDlOpen] = useState(false), [dlBusy, setDlBusy] = useState(false);
  const doDl = async (plain) => { setDlOpen(false); setDlBusy(true); try { await downloadMap(ovRef.current, { plain, name: (geometry?.key || 'plotmap'), title: projectName || PROJECT, subtitle: layoutName || '' }); } catch (e) { console.error(e); alert('Download failed. Please try again.'); } setDlBusy(false); };
  const chips = [['a', 'var(--av)'], ['b', 'var(--bk)'], ['s', 'var(--sd)']];

  return (
    <main id="vp" ref={vpRef}>
      <div className="top" ref={topRef}>
        <button type="button" className="map-back-button" onClick={() => { if (backToProject) { window.location.assign(backToProject); return; } if (window.sessionStorage.getItem("maep_user_token")) { window.location.assign("/plot_lists"); return; } if (window.history.length > 1 && document.referrer && new URL(document.referrer).origin === window.location.origin) window.history.back(); else window.location.assign("/dashboard"); }} aria-label="Go back to previous page"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18 9 12l6-6" /></svg><span className="back-label">Back</span></button>
        <div className="brand fl" aria-label={COMPANY}>
          <div className="brand-copy">
            <b>{projectName || PROJECT}</b>
            <span className="sub">{layoutName || LAYOUT}</span>
          </div>
        </div>
        <button type="button" className="search-toggle" aria-label="Search plot number" aria-expanded={searchOpen} onClick={() => {
          const next = !searchOpen;
          setSearchOpen(next);
          setTimeout(() => {
            const header = topRef.current;
            if (header) {
              const rect = header.getBoundingClientRect();
              document.documentElement.style.setProperty('--admin-search-top', Math.ceil(rect.bottom + 12) + 'px');
            }
            if (next) qRef.current?.focus();
          }, 0);
        }}>
          <span className="search-toggle-icon" aria-hidden="true" />
        </button>
        <div className="legend fl" title="Hover a plot for a quick look. Click it for details and booking enquiry.">
          <div className="lrow">
            <div className="chip status-chip"><i style={{ background: 'var(--av)' }} /><span className="l">Availability</span><span className="c">{n.a}</span></div>
            <div className="chip status-chip"><i style={{ background: 'var(--reserved)' }} /><span className="l">Reserved</span><span className="c">{n.r}</span></div>
            <div className="chip status-chip"><i style={{ background: 'var(--bk)' }} /><span className="l">Booked</span><span className="c">{n.b}</span></div>
            <div className="chip status-chip"><i style={{ background: 'var(--sd)' }} /><span className="l">Sold</span><span className="c">{n.s}</span></div>
          </div>
        </div>
        <div className="dl-wrap">
          <button type="button" className="dl-btn" aria-haspopup="menu" aria-expanded={dlOpen} disabled={dlBusy} onClick={() => setDlOpen((o) => !o)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
            <span>{dlBusy ? 'Preparing…' : 'Download'}</span>
          </button>
          {dlOpen && <div className="dl-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => doDl(false)}>Download the plotmap<small>With Reserved, Booked &amp; Sold</small></button>
            <button type="button" role="menuitem" onClick={() => doDl(true)}>Download plain plotmap<small>Plain map, no status colours</small></button>
          </div>}
        </div>
        <div className={'sw' + (searchOpen ? ' mobile-search-open' : '')}>
          <label className="search fl">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input id="q" ref={qRef} type="search" inputMode="numeric" placeholder="Search plot number" aria-label="Search plot number" onKeyDown={search} onChange={() => setMsg('')} />
          </label>
          <p id="msg" role="alert">{msg}</p>
        </div>
      </div>
      <div id="stage" ref={stageRef} style={{ width: geometry?.canvasWidth || 4400, height: geometry?.canvasHeight || 3400 }}>
        <svg id="ov" ref={ovRef} className={[geometry?.compact ? "saraswathi-map" : "", geometry?.compact && geometry?.mapClass ? geometry.mapClass : "", dimsHidden ? "dims-off" : "", geometry?.compact && geometry?.textScale ? "created-map" : "", geometry?.plainDims ? "plain-dims" : ""].filter(Boolean).join(" ") || undefined} style={{ ...(geometry?.compact && geometry?.textScale ? { "--mk": geometry.textScale } : {}), width: !!geometry?.compact ? bounds.width : (geometry?.canvasWidth || 4400), height: !!geometry?.compact ? bounds.height : (geometry?.canvasHeight || 3400) }} viewBox={!!geometry?.compact ? `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}` : `0 0 ${geometry?.canvasWidth || 4400} ${geometry?.canvasHeight || 3400}`}>
          <Ground G={G} colors={ax.ad.mapColors || {}} fills={ax.ad.shapeFills || {}} />{geometry?.cars && <Cars lines={geometry.cars} scale={geometry.carScale || 1} />}<Plots P={P} status={status} filt={filt} sel={sel} ax={ax} colors={ax.ad.colors || {}} /><RoadLabels labels={roadLabels} ts={ax.ad.textStyles || {}} ov={ax.ad.textOverrides || EMPTY} /><DimensionLabels labels={dimensionLabels} ts={ax.ad.textStyles || {}} ov={ax.ad.textOverrides || EMPTY} /><ExtraTexts xt={ax.ad.extraTexts || EMPTY} ts={ax.ad.textStyles || {}} />{admin && <EnquiryPins P={P} enquiries={adminEnquiries} ax={ax} />}{(!geometry?.compact || geometry?.showTrees) && <Trees G={G} />}<PlotNumbers P={P} status={status} filt={filt} ax={ax} ts={ax.ad.textStyles || {}} /><Measures ax={ax} selD={selD} ts={ax.ad.textStyles || {}} />{!geometry?.compact && <Dims LB={LB} ts={ax.ad.textStyles || {}} ov={ax.ad.textOverrides || EMPTY} />}{!geometry?.compact && <image href="/mary-ann-plotmap-logo.png" x="470" y="440" width="600" height="451.7" preserveAspectRatio="xMidYMid meet" opacity="0.88" pointerEvents="none" />}
          {admin && shape && <ShapeEditor shape={shape} geometry={geometry} ad={ax.ad} ovRef={ovRef} actions={shapeActions} />}
          {brandBand > 0 && <g className="map-brand" pointerEvents="none">
            <image href="/mary-ann-plotmap-logo.png" x={layoutBounds.x + brandBand * 0.05} y={bounds.y + brandBand * 0.04} width={brandBand * 0.92} height={brandBand * 0.92} preserveAspectRatio="xMidYMid meet" opacity="0.92"><title>Mary Ann Elite Properties</title></image>
            <g className="map-compass" transform={`translate(${layoutBounds.x + layoutBounds.width - brandBand * 0.95} ${bounds.y + brandBand * 0.02}) scale(${brandBand * 0.0092})`} aria-label="North compass">
              <title>North compass</title>
              <text x="50" y="11" className="compass-direction">N</text>
              <text x="91" y="55" className="compass-direction">E</text>
              <text x="50" y="98" className="compass-direction">S</text>
              <text x="9" y="55" className="compass-direction">W</text>
              <circle cx="50" cy="54" r="30" className="compass-ring" />
              <path d="M50 26 L60 56 L50 50 L40 56 Z" className="compass-north" />
              <path d="M50 82 L40 52 L50 58 L60 52 Z" className="compass-south" />
              <circle cx="50" cy="54" r="3.5" className="compass-center" />
            </g>
          </g>}
          {!geometry?.compact && <g className="map-compass" transform="translate(2590 440) scale(2.4)" aria-label="North compass">
            <title>North compass</title>
            <text x="50" y="11" className="compass-direction">N</text>
            <text x="91" y="55" className="compass-direction">E</text>
            <text x="50" y="98" className="compass-direction">S</text>
            <text x="9" y="55" className="compass-direction">W</text>
            <circle cx="50" cy="54" r="30" className="compass-ring" />
            <path d="M50 26 L60 56 L50 50 L40 56 Z" className="compass-north" />
            <path d="M50 82 L40 52 L50 58 L60 52 Z" className="compass-south" />
            <circle cx="50" cy="54" r="3.5" className="compass-center" />
          </g>}
          {!geometry?.compact && <image href="/mary-ann-plotmap-dtcp.png" x="2650" y="790" width="360" height="271" preserveAspectRatio="xMidYMid meet" opacity="1" pointerEvents="none">
            <title>DTCP approved layout</title>
          </image>}
        </svg>
      </div>
      {hasDims && <button className="btn-dims fl" type="button" aria-pressed={!dimsHidden} onClick={toggleDims}>{dimsHidden ? 'Show dimensions' : 'Hide dimensions'}</button>}
      {onOpen3D && <button className="btn-3d fl" type="button" onClick={onOpen3D} aria-label="View this layout in 3D">
        <svg className="btn-3d-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d="M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5z" /><path d="M12 21.5V12M20.5 7.25L12 12 3.5 7.25" /></svg>
        <span className="btn-3d-txt">3D</span></button>}
      <div className="zoom fl">
        <button id="zi" aria-label="Zoom in" onClick={() => center(1.5)}>+</button>
        <button id="zo" aria-label="Zoom out" onClick={() => center(1 / 1.5)}>&minus;</button>
        <button id="zf" aria-label="Fit to screen" style={{ fontSize: 13 }} onClick={() => view.current.fit(true)}>Fit</button>
      </div>
      {admin && <CanvasEditor cv={cv} ax={ax} setAd={setAd} vpRef={vpRef} ovRef={ovRef} onClose={() => setCv && setCv(null)} onSelect={setCv} />}
      {admin && history && <div className="cv-hist fl" role="group" aria-label="Edit history">
        <button type="button" disabled={!history.canUndo} onClick={history.undo} aria-label="Undo (Ctrl+Z)">↶ Undo</button>
        <button type="button" disabled={!history.canRedo} onClick={history.redo} aria-label="Redo (Ctrl+Y)">↷ Redo</button>
        <button type="button" className={multiOn ? 'on' : ''} aria-pressed={multiOn} onClick={() => setMultiOn(m => !m)} title="Or hold Shift / Ctrl and click">☐ Multi-select{cv?.items?.length > 1 ? ` (${cv.items.length})` : ''}</button>
        <span>Auto-saved</span>
      </div>}
      <Tooltip ref={tipRef} status={status} vpRef={vpRef} ax={ax} details={details} />
      {children}
    </main>
  );
});
export default PlotMap;
