// Canva-style selection box + floating toolbar for the admin map editor.
// Works for every project because it only relies on data-tk (text), data-sk (road/ground) and data-id (plot).
import { parsePts, inPolyPts } from './shapeEdits.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FONTS, constrainMove, plotOfText, patchText, resetText, setPlotFill, setShapeFill, snapAngle, tWrap, toHex } from './canvasStyle.js';
import { copyableText, deleteTexts, pasteTexts, setTextWords, textSource } from './adminData.js';

// Copied map texts (road names, dimensions …). Kept while the page is open, so it works across projects too.
let CLIP = [], pasteStep = 0;

const sel = (kind, key) => kind === 'text' ? `[data-tk="${key}"]` : kind === 'plot' ? `path[data-id="${key}"]` : `[data-sk="${key}"]`;

export default function CanvasEditor({ cv, ax, setAd, vpRef, ovRef, onClose, onSelect }) {
  const boxRef = useRef(null), barRef = useRef(null), geo = useRef(null), act = useRef(null);
  const [base, setBase] = useState(null);
  const [fx, setFx] = useState(false);
  const [note, setNoteS] = useState('');
  const noteT = useRef(null);
  const setNote = v => { setNoteS(v); clearTimeout(noteT.current); noteT.current = setTimeout(() => setNoteS(''), 2600); };
  const items = cv ? (cv.items || [cv]) : [];
  const kOf = o => o.kind === 'plot' ? o.id : o.key;
  const texts = items.filter(o => o.kind === 'text').map(kOf);
  const fills = items.filter(o => o.kind !== 'text');
  const multi = items.length > 1;
  const pText = cv?.kind === 'text' ? cv.key : texts[texts.length - 1];
  // Primary item drives toolbar values / handles.
  const kind = pText != null ? 'text' : cv?.kind, key = pText != null ? pText : cv ? kOf(cv) : null;
  const sig = items.map(o => o.kind + kOf(o)).join('|');
  const s = kind === 'text' ? (ax.ad.textStyles?.[key] || {}) : {};
  const extraRefs = useRef([]);

  const find = () => ovRef.current?.querySelector(sel(kind, key));

  // Read the current (computed) look of the selected text so the toolbar shows real values.
  useLayoutEffect(() => {
    if (kind !== 'text') { setBase(null); return; }
    const el = find(); if (!el) { setBase(null); return; }
    const cs = getComputedStyle(el);
    setBase({ fill: toHex(cs.fill), size: Math.round(parseFloat(cs.fontSize) * 10) / 10, weight: parseInt(cs.fontWeight, 10) || 400, italic: cs.fontStyle === 'italic', underline: /underline/.test(cs.textDecorationLine || cs.textDecoration) });
  }, [kind, key, ax.ad]);

  // Keep the box glued to the element while panning / zooming.
  useEffect(() => {
    if (!cv) return;
    let raf;
    const tick = () => {
      const el = find(), box = boxRef.current, bar = barRef.current, vp = vpRef.current;
      if (el && box && vp) {
        const vr = vp.getBoundingClientRect();
        let cx, cy, w, h, ang = 0, halfH;
        if (kind === 'text') {
          const bb = el.getBBox(), m = el.getScreenCTM();
          const c = new DOMPoint(bb.x + bb.width / 2, bb.y + bb.height / 2).matrixTransform(m);
          const sc = Math.hypot(m.a, m.b);
          ang = Math.atan2(m.b, m.a) * 180 / Math.PI;
          cx = c.x - vr.left; cy = c.y - vr.top; w = bb.width * sc + 14; h = bb.height * sc + 10;
          const rad = ang * Math.PI / 180;
          halfH = (Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad))) / 2;
        } else {
          const r = el.getBoundingClientRect();
          cx = r.left + r.width / 2 - vr.left; cy = r.top + r.height / 2 - vr.top; w = r.width + 8; h = r.height + 8; halfH = h / 2;
        }
        geo.current = { cx: cx + vr.left, cy: cy + vr.top };
        box.style.display = 'block';
        box.style.left = cx + 'px'; box.style.top = cy + 'px'; box.style.width = w + 'px'; box.style.height = h + 'px';
        box.style.transform = `translate(-50%,-50%) rotate(${ang}deg)`;
        if (bar) {
          const bw = bar.offsetWidth, bh = bar.offsetHeight, th = parseFloat(getComputedStyle(vp).getPropertyValue('--th')) || 70;
          let top = cy - halfH - bh - (kind === 'text' ? 40 : 14);
          if (top < th) top = Math.min(vr.height - bh - 8, cy + halfH + 16);
          const left = Math.max(8, Math.min(vr.width - bw - 8, cx - bw / 2));
          bar.style.transform = `translate(${left}px,${Math.max(8, top)}px)`;
        }
      } else if (box) box.style.display = 'none';
      if (vp) {
        const vr = vp.getBoundingClientRect();
        items.forEach((o, i) => {
          const b = extraRefs.current[i]; if (!b) return;
          if (items.length > 60) { b.style.display = 'none'; return; } // "select all": no box per text, keeps the map smooth
          const e2 = ovRef.current?.querySelector(sel(o.kind, kOf(o)));
          if (!e2 || !multi || items.length > 60) { b.style.display = 'none'; return; }
          const r = e2.getBoundingClientRect();
          b.style.display = 'block';
          b.style.left = (r.left + r.width / 2 - vr.left) + 'px'; b.style.top = (r.top + r.height / 2 - vr.top) + 'px';
          b.style.width = (r.width + 8) + 'px'; b.style.height = (r.height + 8) + 'px'; b.style.transform = 'translate(-50%,-50%)';
        });
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [kind, key, sig]);

  // Keyboard arrows move the selected text(s); Shift = bigger steps. Plot texts stay inside their plot.
  const keyRef = useRef(null);
  keyRef.current = { texts, ad: ax.ad, setAd, root: ovRef.current, copy: () => doCopy(), paste: () => doPaste(), del: () => doDelete() };
  useEffect(() => {
    const onKey = e => {
      const ae0 = document.activeElement, typing = ae0 && (/^(TEXTAREA|SELECT|INPUT)$/.test(ae0.tagName) || ae0.isContentEditable);
      if (!typing && (e.ctrlKey || e.metaKey) && !e.altKey && ['c', 'v'].includes(e.key.toLowerCase())) {
        const r = e.key.toLowerCase() === 'c' ? keyRef.current.copy() : keyRef.current.paste();
        if (r) e.preventDefault();
        return;
      }
      if (!typing && (e.key === 'Delete' || e.key === 'Backspace') && keyRef.current.del(true)) { e.preventDefault(); return; }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
      const ae = document.activeElement; if (ae && (/^(TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable || (ae.tagName === 'INPUT' && !/^(checkbox|color|button|radio)$/.test(ae.type)))) return;
      const { texts: ks, ad, setAd: sa, root } = keyRef.current;
      if (!ks.length || !root) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1, out = {};
      ks.forEach(k => {
        const text = root.querySelector(`[data-tk="${k}"]`), wrap = text?.closest('[data-tw]'); if (!wrap) return;
        const st = ad.textStyles?.[k] || {}, x = +st.dx || 0, y = +st.dy || 0;
        const [nx, ny] = constrainMove(wrap, text, plotOfText(text), st, x + d[0] * step, y + d[1] * step, [x, y]);
        if (nx !== x || ny !== y) out[k] = { dx: Math.round(nx * 10) / 10, dy: Math.round(ny * 10) / 10 };
      });
      if (Object.keys(out).length) sa(a => Object.keys(out).reduce((n, k) => patchText(n, k, out[k]), a));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  // ---- words, copy, paste, delete (road names, dimensions, labels; works on every project) ----
  const copyKeys = texts.filter(copyableText);
  function doCopy() {
    const clip = copyKeys.map(k => textSource(ax, k)).filter(Boolean);
    if (!clip.length) return false;
    CLIP = clip; pasteStep = 0; setNote('Copied ' + (clip.length > 1 ? clip.length + ' texts' : '"' + clip[0].t + '"') + ' — Ctrl+V to paste');
    return true;
  }
  function doPaste() {
    if (!CLIP.length) return false;
    pasteStep += 1;
    let keys = [];
    // a copy stays inside the plot its original is in (a plain +x +y step can push it over the edge)
    const plots = (ax.geometry?.P || []).map(p => parsePts(p[3])).filter(q => q.length > 2);
    const place = (x, y, off) => {
      const home = plots.find(q => inPolyPts(x, y, q));
      const tries = [[off, off], [-off, -off], [off, -off], [-off, off], [0, off], [0, -off], [off, 0], [-off, 0], [off / 2, off / 2], [-off / 2, -off / 2], [0, off / 2], [0, -off / 2], [off / 2, 0], [-off / 2, 0]];
      if (home) for (const [dx, dy] of tries) if (inPolyPts(x + dx, y + dy, home)) return [x + dx, y + dy];
      return [x + off, y + off];
    };
    setAd(ad => { const [n, k] = pasteTexts(ad, CLIP, pasteStep, place); keys = k; return n; });
    setTimeout(() => { if (keys.length && onSelect) { const its = keys.map(k => ({ kind: 'text', key: k })); onSelect({ ...its[its.length - 1], items: its.length > 1 ? its : undefined }); } setNote('Pasted — drag it to its place'); }, 0);
    return true;
  }
  const delKeys = texts.filter(k => k.startsWith('xt') || k.startsWith('dm:'));
  function doDelete(fromKey) {
    if (!delKeys.length || (fromKey && delKeys.length !== texts.length)) return false;
    setAd(ad => deleteTexts(ad, delKeys)); onClose && onClose(); return true;
  }
  const single = texts.length === 1 && !fills.length ? texts[0] : null;
  const src = single && copyableText(single) ? textSource(ax, single) : null;

  if (!cv) return null;

  // ---- handles: resize (corners) and rotate (top) for text ----
  const startHandle = mode => e => {
    e.preventDefault(); e.stopPropagation();
    const el = find(); if (!el || !geo.current) return;
    const wrap = el.closest('[data-tw]');
    const { cx, cy } = geo.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    act.current = {
      mode, el, wrap, cx, cy,
      d0: Math.hypot(e.clientX - cx, e.clientY - cy) || 1,
      a0: Math.atan2(e.clientY - cy, e.clientX - cx),
      size0: parseFloat(getComputedStyle(el).fontSize) || 20,
      rot0: +s.rot || 0, val: null,
    };
  };
  const moveHandle = e => {
    const a = act.current; if (!a) return;
    if (a.mode === 'size') {
      const v = Math.max(4, Math.min(400, Math.round(a.size0 * Math.hypot(e.clientX - a.cx, e.clientY - a.cy) / a.d0 * 10) / 10));
      a.val = v; a.el.style.fontSize = v + 'px';
    } else {
      const v = snapAngle(a.rot0 + (Math.atan2(e.clientY - a.cy, e.clientX - a.cx) - a.a0) * 180 / Math.PI);
      a.val = v;
      const t = tWrap({ ...s, rot: v }, a.wrap.dataset.cx, a.wrap.dataset.cy);
      if (t) a.wrap.setAttribute('transform', t); else a.wrap.removeAttribute('transform');
    }
  };
  const endHandle = () => {
    const a = act.current; act.current = null;
    if (!a || a.val == null) return;
    setAd(ad => texts.reduce((n, k) => patchText(n, k, a.mode === 'size' ? { fontSize: a.val } : { rot: a.val || undefined }), ad));
  };
  const hp = mode => ({ onPointerDown: startHandle(mode), onPointerMove: moveHandle, onPointerUp: endHandle, onPointerCancel: endHandle });

  const t = patch => setAd(ad => texts.reduce((n, k) => patchText(n, k, patch), ad));
  const size = s.fontSize || base?.size || 20;
  const bold = s.bold ?? ((base?.weight || 400) >= 600);
  const italic = s.italic ?? !!base?.italic;
  const underline = s.underline ?? !!base?.underline;

  const f0 = fills[fills.length - 1];
  const fill = !f0 ? null : f0.kind === 'plot' ? ax.ad.colors?.[f0.id] : ax.ad.shapeFills?.[f0.key];
  const setFill = c => setAd(ad => fills.reduce((n, o) => o.kind === 'plot' ? setPlotFill(n, o.id, c) : setShapeFill(n, o.key, c), ad));
  const nameOf = o => o.kind === 'plot' ? 'Plot No: ' + ax.lbl(o.id) : String(o.key).startsWith('rd') ? 'Road' : String(o.key).startsWith('pk') ? 'Empty Land' : 'Ground';
  const fillLbl = !fills.length ? '' : fills.length === 1 ? nameOf(fills[0]) : fills.slice(0, 3).map(nameOf).join(', ') + (fills.length > 3 ? ' +' + (fills.length - 3) : '');


  return (
    <>
      <div ref={boxRef} className={'cv-box cv-ui' + (kind === 'text' ? ' txt' : '')} style={{ display: 'none' }}>
        {kind === 'text' && !multi && <>
          {['nw', 'ne', 'sw', 'se'].map(c => <span key={c} className={'cv-h ' + c} title="Drag to resize" {...hp('size')} />)}
          <span className="cv-stem" />
          <span className="cv-rot" title="Drag to rotate" {...hp('rot')}>⟳</span>
        </>}
      </div>
      {multi && items.map((o, i) => <div key={o.kind + kOf(o)} ref={el => { extraRefs.current[i] = el; }} className="cv-box cv-ui" style={{ display: 'none' }} />)}
      <div ref={barRef} className="cv-bar cv-ui" role="toolbar" aria-label={kind === 'text' ? 'Text options' : 'Background colour options'}>
        {multi && <span className="cv-lbl">{items.length} selected</span>}
        {src && <WordsBox key={single} value={src.t} onChange={v => setAd(ad => setTextWords(ad, ax, single, v))} />}
        {(copyKeys.length > 0 || CLIP.length > 0) && <>
          {copyKeys.length > 0 && <button type="button" className="cv-txt" title="Copy (Ctrl+C)" onClick={doCopy}>⧉ Copy</button>}
          {CLIP.length > 0 && <button type="button" className="cv-txt" title="Paste a copy (Ctrl+V)" onClick={doPaste}>📋 Paste</button>}
          {delKeys.length > 0 && delKeys.length === texts.length && <button type="button" className="cv-txt" title="Delete (Del)" onClick={() => doDelete()}>🗑</button>}
          <span className="cv-sep" />
        </>}
        {texts.length > 0 && <>
          <label className="cv-col" title="Text colour"><input type="color" value={s.fill || base?.fill || '#000000'} onChange={e => t({ fill: e.target.value })} aria-label="Text colour" /></label>
          <span className="cv-sep" />
          <button type="button" className="cv-b" onClick={() => t({ fontSize: Math.max(4, Math.round((size - 1) * 10) / 10) })} aria-label="Smaller text">−</button>
          <SizeBox value={size} onSet={v => t({ fontSize: v })} />
          <button type="button" className="cv-b" onClick={() => t({ fontSize: Math.min(400, Math.round((size + 1) * 10) / 10) })} aria-label="Bigger text">+</button>
          <span className="cv-sep" />
          <select className="cv-font" value={s.fontFamily || ''} onChange={e => t({ fontFamily: e.target.value || undefined })} aria-label="Font family">
            {FONTS.map(([v, l]) => <option key={l} value={v} style={v ? { fontFamily: v } : undefined}>{l}</option>)}
          </select>
          <span className="cv-sep" />
          <button type="button" className={'cv-b' + (bold ? ' on' : '')} aria-pressed={bold} onClick={() => t({ bold: !bold })} aria-label="Bold"><b>B</b></button>
          <button type="button" className={'cv-b' + (italic ? ' on' : '')} aria-pressed={italic} onClick={() => t({ italic: !italic || undefined })} aria-label="Italic"><i>I</i></button>
          <button type="button" className={'cv-b' + (underline ? ' on' : '')} aria-pressed={underline} onClick={() => t({ underline: !underline || undefined })} aria-label="Underline"><u>U</u></button>
          <span className="cv-sep" />
          <button type="button" className={'cv-txt' + (fx ? ' on' : '')} aria-pressed={fx} onClick={() => setFx(v => !v)}>Effects</button>
          <button type="button" className="cv-txt" onClick={() => setAd(ad => texts.reduce((n, k) => resetText(n, k), ad))}>Reset</button>
          {fx && <div className="cv-fx">
            <div className="cv-fx-row">
              <label className="cv-chk"><input type="checkbox" checked={!!s.shColor} onChange={e => t(e.target.checked ? { shColor: '#000000', shOp: 50, shX: Math.round(size * 0.08 * 10) / 10 || 1, shY: Math.round(size * 0.08 * 10) / 10 || 1, shBlur: Math.round(size * 0.06 * 10) / 10 || 0.5 } : { shColor: undefined, shOp: undefined, shX: undefined, shY: undefined, shBlur: undefined })} /> Text shadow</label>
              {s.shColor && <>
                <label className="cv-col" title="Shadow colour"><input type="color" value={toHex(s.shColor)} onChange={e => t({ shColor: e.target.value })} aria-label="Shadow colour" /></label>
                <Rng lbl="Transparency" v={100 - (s.shOp ?? 100)} min={0} max={100} step={1} unit="%" on={v => t({ shOp: 100 - v })} />
              </>}
            </div>
            {s.shColor && <div className="cv-fx-row">
              <span className="cv-sub">Position</span>
              <Rng lbl="X" v={+s.shX || 0} min={-20} max={20} step={0.5} on={v => t({ shX: v })} />
              <Rng lbl="Y" v={+s.shY || 0} min={-20} max={20} step={0.5} on={v => t({ shY: v })} />
              <Rng lbl="Blur" v={+s.shBlur || 0} min={0} max={10} step={0.5} on={v => t({ shBlur: v })} />
            </div>}
            <div className="cv-fx-row">
              <label className="cv-chk"><input type="checkbox" checked={!!s.stColor} onChange={e => t(e.target.checked ? { stColor: '#000000', stOp: 100, stW: Math.round(size * 0.12 * 10) / 10 || 1 } : { stColor: undefined, stOp: undefined, stW: undefined })} /> Text stroke</label>
              {s.stColor && <>
                <label className="cv-col" title="Stroke colour"><input type="color" value={toHex(s.stColor)} onChange={e => t({ stColor: e.target.value })} aria-label="Stroke colour" /></label>
                <Rng lbl="Width" v={+s.stW || 0} min={0} max={20} step={0.5} on={v => t({ stW: v })} />
                <Rng lbl="Transparency" v={100 - (s.stOp ?? 100)} min={0} max={100} step={1} unit="%" on={v => t({ stOp: 100 - v })} />
              </>}
            </div>
            <div className="cv-fx-row">
              <label className="cv-chk"><input type="checkbox" checked={!!s.bgColor} onChange={e => t(e.target.checked ? { bgColor: '#ffffff', bgOp: 80 } : { bgColor: undefined, bgOp: undefined })} /> Text BG colour</label>
              {s.bgColor && <>
                <label className="cv-col" title="Text background colour"><input type="color" value={toHex(s.bgColor)} onChange={e => t({ bgColor: e.target.value })} aria-label="Text background colour" /></label>
                <Rng lbl="Transparency" v={100 - (s.bgOp ?? 100)} min={0} max={100} step={1} unit="%" on={v => t({ bgOp: 100 - v })} />
              </>}
            </div>
            <div className="cv-fx-hint">Arrow keys move text · Shift + arrow = faster</div>
          </div>}
        </>}
        {fills.length > 0 && <>
          {texts.length > 0 && <span className="cv-sep" />}
          {fillLbl && <span className="cv-lbl" title={fillLbl}>{fillLbl}</span>}
          <label className="cv-col" title="Background colour"><input type="color" value={fill || '#c7dfc7'} onChange={e => setFill(e.target.value)} aria-label="Background colour" /></label>
          <button type="button" className="cv-txt" onClick={() => setFill(null)}>Reset</button>
        </>}

        <button type="button" className="cv-x" onClick={onClose} aria-label="Close selection">×</button>
        {note && <div className="cv-note">{note}</div>}
      </div>
    </>
  );
}

function Rng({ lbl, v, min, max, step, unit = '', on }) {
  return <label className="cv-rng"><span>{lbl}</span><input type="range" min={min} max={max} step={step} value={v} onChange={e => on(+e.target.value)} aria-label={lbl} /><em>{v}{unit}</em></label>;
}

// Words of the selected road name / label / dimension (saved as you type).
function WordsBox({ value, onChange }) {
  const [v, setV] = useState(value);
  const t = useRef(null);
  useEffect(() => () => clearTimeout(t.current), []);
  return <input className="cv-words" type="text" value={v} aria-label="Text" title="Change the words"
    onChange={e => { const nv = e.target.value; setV(nv); clearTimeout(t.current); t.current = setTimeout(() => { if (nv.trim()) onChange(nv.trim()); }, 300); }}
    onKeyDown={e => e.stopPropagation()} />;
}

// Font size box: you can clear it with Backspace and type a new number; it is applied as soon as it is a valid size.
function SizeBox({ value, onSet }) {
  const [v, setV] = useState(String(value));
  const [focus, setFocus] = useState(false);
  useEffect(() => { if (!focus) setV(String(value)); }, [value, focus]);
  const apply = s => { const n = parseFloat(s); if (n >= 4 && n <= 400) onSet(Math.round(n * 10) / 10); };
  return <input className="cv-num" type="text" inputMode="decimal" value={v} aria-label="Font size"
    onFocus={e => { setFocus(true); e.target.select(); }}
    onChange={e => { const s = e.target.value.replace(/[^0-9.]/g, ''); setV(s); apply(s); }}
    onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const n = (parseFloat(v) || value) + (e.key === 'ArrowUp' ? 1 : -1); setV(String(n)); apply(String(n)); } }}
    onBlur={() => { setFocus(false); setV(String(value)); }} />;
}
