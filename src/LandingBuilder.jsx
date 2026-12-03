// Drag-and-drop page builder for project landing pages (Layout Landing).
import React, { useEffect, useRef, useState } from 'react';
import { BLOCKS, BLOCK_ORDER, SECTIONS, PREBUILT, LAYOUT_DEFAULTS, Block, newBlock, newRow, rowStyle, innerStyle, uid } from './landingBlocks.jsx';
import './LandingBuilder.css';

const clone = v => JSON.parse(JSON.stringify(v));
const get = (o, path) => path.split('.').reduce((n, k) => n?.[k], o);
const setIn = (o, path, value) => { const keys = path.split('.'); let n = o; keys.slice(0, -1).forEach(k => { n[k] = n[k] || {}; n = n[k]; }); n[keys.at(-1)] = value; };

const BTN_ACTIONS = [['layout', 'Open plot map'], ['whatsapp', 'WhatsApp number'], ['call', 'Phone call'], ['link', 'Web link']];
const FIELDS = {
  title: [['props.text', 'Heading text', 'textarea'], ['props.level', 'Heading size', 'select', [['h1', 'H1 – page title'], ['h2', 'H2 – section'], ['h3', 'H3 – small']]], ['style.size', 'Font size (px)', 'number'], ['style.weight', 'Weight', 'select', [[400, 'Regular'], [600, 'Semi bold'], [800, 'Bold']]], ['style.color', 'Text colour', 'color'], ['style.align', 'Align', 'align']],
  text: [['props.text', 'Text (new line = new paragraph)', 'textarea'], ['style.size', 'Font size (px)', 'number'], ['style.weight', 'Weight', 'select', [[400, 'Regular'], [600, 'Semi bold'], [800, 'Bold']]], ['style.color', 'Text colour', 'color'], ['style.align', 'Align', 'align']],
  image: [['props.src', 'Image', 'image'], ['props.alt', 'Description (for Google)', 'text'], ['props.link', 'Link when clicked (optional)', 'text'], ['style.width', 'Width (%)', 'range', [10, 100]], ['style.radius', 'Corner round (px)', 'number'], ['style.align', 'Align', 'align']],
  video: [['props.url', 'YouTube / video link', 'text'], ['style.radius', 'Corner round (px)', 'number']],
  button: [['props.label', 'Button text', 'text'], ['props.action', 'When clicked', 'select', BTN_ACTIONS], ['props.value', 'Number or link', 'text', null, b => b.props.action !== 'layout'], ['style.bg', 'Button colour', 'color'], ['style.color', 'Text colour', 'color'], ['style.radius', 'Corner round (px)', 'number'], ['style.full', 'Full width', 'check'], ['style.align', 'Align', 'align']],
  social: [['props.whatsapp', 'WhatsApp number', 'text'], ['props.phone', 'Phone number', 'text'], ['props.facebook', 'Facebook link', 'text'], ['props.instagram', 'Instagram link', 'text'], ['props.youtube', 'YouTube link', 'text'], ['style.align', 'Align', 'align']],
  html: [['props.code', 'HTML code', 'code'], ['props.height', 'Height (px)', 'number']],
  divider: [['style.color', 'Line colour', 'color'], ['style.thickness', 'Thickness (px)', 'number'], ['style.width', 'Width (%)', 'range', [10, 100]]],
  spacer: [['props.height', 'Height (px)', 'number']],
  feature: [['props.icon', 'Number / emoji', 'text'], ['props.title', 'Title', 'text'], ['props.text', 'Description', 'textarea'], ['style.bg', 'Card colour', 'color'], ['style.color', 'Text colour', 'color'], ['style.radius', 'Corner round (px)', 'number'], ['style.align', 'Align', 'align']],
  layoutMap: [['props.mode', 'Show as', 'select', [['embed', 'Live map inside the page'], ['button', 'Button to open the map']]], ['props.height', 'Map height (px)', 'number'], ['style.radius', 'Corner round (px)', 'number']],
  location: [['props.query', 'Address or place name', 'text'], ['props.height', 'Map height (px)', 'number'], ['style.radius', 'Corner round (px)', 'number']],
  enquiry: [['props.heading', 'Form heading', 'text'], ['props.whatsapp', 'Send enquiries to WhatsApp', 'text'], ['props.button', 'Button text', 'text'], ['props.sizes', 'Plot size options (comma separated)', 'text'], ['style.bg', 'Card colour', 'color'], ['style.radius', 'Corner round (px)', 'number']],
};
const ROW_FIELDS = [['style.bg', 'Background colour', 'color'], ['style.bgImage', 'Background image', 'image'], ['style.overlay', 'Dark overlay on image (%)', 'range', [0, 80]], ['style.padY', 'Top & bottom space (px)', 'number'], ['style.padX', 'Side space (px)', 'number'], ['style.gap', 'Gap between columns (px)', 'number'], ['style.valign', 'Vertical align', 'select', [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']]], ['style.full', 'Full width (no max width)', 'check']];
const PAGE_FIELDS = [['bg', 'Page background', 'color'], ['textColor', 'Text colour', 'color'], ['accent', 'Main colour (buttons)', 'color'], ['gold', 'Highlight colour', 'color'], ['width', 'Content width (px)', 'number'], ['font', 'Font', 'select', [['inherit', 'Site font'], ['Georgia, serif', 'Serif'], ['"Trebuchet MS", sans-serif', 'Rounded'], ['system-ui, sans-serif', 'System']]]];

function Field({ f, value, onChange, upload, block }) {
  const [path, label, kind, opts, show] = f;
  const [busy, setBusy] = useState(false);
  if (show && block && !show(block)) return null;
  const id = 'f-' + path;
  if (kind === 'check') return <label className="lbe-check"><input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} />{label}</label>;
  let input;
  if (kind === 'textarea' || kind === 'code') input = <textarea id={id} rows={kind === 'code' ? 8 : 4} className={kind === 'code' ? 'lbe-code' : ''} value={value ?? ''} onChange={e => onChange(e.target.value)} />;
  else if (kind === 'number') input = <input id={id} type="number" value={value ?? ''} onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} />;
  else if (kind === 'range') input = <div className="lbe-range"><input id={id} type="range" min={opts[0]} max={opts[1]} value={value ?? opts[1]} onChange={e => onChange(Number(e.target.value))} /><span>{value ?? opts[1]}</span></div>;
  else if (kind === 'select') input = <select id={id} value={value ?? ''} onChange={e => onChange(isNaN(Number(e.target.value)) || e.target.value === '' ? e.target.value : Number(e.target.value))}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  else if (kind === 'color') input = <div className="lbe-color"><input type="color" value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ffffff'} onChange={e => onChange(e.target.value)} /><input id={id} value={value ?? ''} placeholder="Default" onChange={e => onChange(e.target.value)} />{value ? <button type="button" onClick={() => onChange('')}>Clear</button> : null}</div>;
  else if (kind === 'align') input = <div className="lbe-align">{['left', 'center', 'right'].map(a => <button type="button" key={a} className={value === a ? 'on' : ''} onClick={() => onChange(a)}>{a === 'left' ? '⟸' : a === 'center' ? '⇔' : '⟹'}</button>)}</div>;
  else if (kind === 'image') input = <div className="lbe-imagefield">
    {value ? <img src={value} alt="" /> : null}
    <input id={id} value={value ?? ''} placeholder="Paste image link or upload" onChange={e => onChange(e.target.value)} />
    <label className="lbe-upload">{busy ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={async e => {
      const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
      setBusy(true); try { onChange(await upload(file)); } catch (err) { alert(err.message); } finally { setBusy(false); }
    }} /></label>
  </div>;
  else input = <input id={id} value={value ?? ''} onChange={e => onChange(e.target.value)} />;
  return <div className="lbe-field"><label htmlFor={id}>{label}</label>{input}</div>;
}

export default function LandingBuilder({ page, onChange, ctx, upload, publicPath }) {
  const [sel, setSel] = useState(null); // {row, block?}
  const [tab, setTab] = useState('contents'), [sub, setSub] = useState('blocks');
  const [device, setDevice] = useState('desktop'), [preview, setPreview] = useState(false);
  const [dragOver, setDragOver] = useState(null);
  const hist = useRef({ past: [], future: [], last: 0, key: '' });
  const settings = { ...LAYOUT_DEFAULTS, ...(page.settings || {}) };
  const c = { ...ctx, accent: settings.accent, gold: settings.gold };

  const commit = (mutate, key = '') => {
    const next = clone(page); mutate(next);
    const h = hist.current, now = Date.now();
    if (!(key && key === h.key && now - h.last < 800)) { h.past.push(clone(page)); if (h.past.length > 60) h.past.shift(); }
    h.future = []; h.last = now; h.key = key;
    onChange(next);
  };
  const undo = () => { const h = hist.current; if (!h.past.length) return; h.future.push(clone(page)); h.key = ''; onChange(h.past.pop()); };
  const redo = () => { const h = hist.current; if (!h.future.length) return; h.past.push(clone(page)); h.key = ''; onChange(h.future.pop()); };
  useEffect(() => {
    const k = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); e.shiftKey ? redo() : undo(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  const findBlock = (p, id) => { for (const r of p.rows) for (const col of r.cols) { const i = col.blocks.findIndex(b => b.id === id); if (i >= 0) return { r, col, i, b: col.blocks[i] }; } return null; };
  const selBlock = sel?.block ? findBlock(page, sel.block) : null;
  const selRow = sel?.row ? page.rows.find(r => r.id === sel.row) : null;

  // ----- actions -----
  const insertRows = (rows, index = page.rows.length) => commit(p => { p.rows.splice(index, 0, ...rows); });
  const addBlock = (type, rowId, colId, index) => {
    const b = newBlock(type);
    commit(p => {
      const r = p.rows.find(x => x.id === rowId), col = r?.cols.find(x => x.id === colId);
      if (col) col.blocks.splice(index ?? col.blocks.length, 0, b); else p.rows.push(newRow([100], [[b]]));
    });
    setSel({ row: rowId || null, block: b.id }); setTab('styling');
  };
  const clickAddBlock = type => {
    if (selBlock) { addBlock(type, selBlock.r.id, selBlock.col.id, selBlock.i + 1); return; }
    if (sel?.row && sel.col) { addBlock(type, sel.row, sel.col); return; }
    const b = newBlock(type); commit(p => { p.rows.push(newRow([100], [[b]])); }); setSel({ block: b.id }); setTab('styling');
  };
  const sectionRows = s => [newRow(s.cols)];
  const prebuiltRows = key => { const out = PREBUILT.find(x => x.key === key).make(ctx); return Array.isArray(out) ? out : [out]; };
  const moveBlockTo = (id, rowId, colId, index) => commit(p => {
    const from = findBlock(p, id); if (!from) return;
    const r = p.rows.find(x => x.id === rowId), col = r?.cols.find(x => x.id === colId); if (!col) return;
    from.col.blocks.splice(from.i, 1);
    let at = index ?? col.blocks.length; if (from.col.id === colId && from.i < at) at -= 1;
    col.blocks.splice(at, 0, from.b);
  });
  const rowAct = (id, act) => commit(p => {
    const i = p.rows.findIndex(r => r.id === id); if (i < 0) return;
    if (act === 'up' && i > 0) [p.rows[i - 1], p.rows[i]] = [p.rows[i], p.rows[i - 1]];
    if (act === 'down' && i < p.rows.length - 1) [p.rows[i + 1], p.rows[i]] = [p.rows[i], p.rows[i + 1]];
    if (act === 'dup') { const d = clone(p.rows[i]); d.id = uid(); d.cols.forEach(col => { col.id = uid(); col.blocks.forEach(b => { b.id = uid(); }); }); p.rows.splice(i + 1, 0, d); }
    if (act === 'del') p.rows.splice(i, 1);
  });
  const blockAct = (id, act) => commit(p => {
    const f = findBlock(p, id); if (!f) return;
    if (act === 'up' && f.i > 0) [f.col.blocks[f.i - 1], f.col.blocks[f.i]] = [f.col.blocks[f.i], f.col.blocks[f.i - 1]];
    if (act === 'down' && f.i < f.col.blocks.length - 1) [f.col.blocks[f.i + 1], f.col.blocks[f.i]] = [f.col.blocks[f.i], f.col.blocks[f.i + 1]];
    if (act === 'dup') { const d = clone(f.b); d.id = uid(); f.col.blocks.splice(f.i + 1, 0, d); }
    if (act === 'del') f.col.blocks.splice(f.i, 1);
  });
  const changeLayout = (rowId, widths) => commit(p => {
    const r = p.rows.find(x => x.id === rowId); if (!r) return;
    const old = r.cols; r.cols = widths.map((w, i) => ({ id: old[i]?.id || uid(), width: w, blocks: old[i]?.blocks || [] }));
    old.slice(widths.length).forEach(col => r.cols.at(-1).blocks.push(...col.blocks));
  });

  // ----- drag & drop -----
  const dragData = e => { try { return JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return null; } };
  const startDrag = (e, data) => { e.stopPropagation(); e.dataTransfer.setData('text/plain', JSON.stringify(data)); e.dataTransfer.effectAllowed = 'copyMove'; };
  const zoneProps = (key, onDropData) => ({
    onDragOver: e => { e.preventDefault(); e.stopPropagation(); if (dragOver !== key) setDragOver(key); },
    onDragLeave: e => { e.stopPropagation(); if (dragOver === key) setDragOver(null); },
    onDrop: e => { e.preventDefault(); e.stopPropagation(); setDragOver(null); const d = dragData(e); if (d) onDropData(d); },
  });
  const dropInColumn = (rowId, colId, index) => d => {
    if (d.kind === 'block') addBlock(d.type, rowId, colId, index);
    else if (d.kind === 'move') moveBlockTo(d.id, rowId, colId, index);
  };
  const dropBetweenRows = index => d => {
    if (d.kind === 'section') insertRows(sectionRows(SECTIONS.find(s => s.key === d.key)), index);
    else if (d.kind === 'prebuilt') insertRows(prebuiltRows(d.key), index);
    else if (d.kind === 'block') { const b = newBlock(d.type); insertRows([newRow([100], [[b]])], index); setSel({ block: b.id }); setTab('styling'); }
    else if (d.kind === 'move') commit(p => { const f = findBlock(p, d.id); if (!f) return; f.col.blocks.splice(f.i, 1); p.rows.splice(index, 0, newRow([100], [[f.b]])); });
  };
  const RowGap = ({ index }) => preview ? null : <div className={'lbe-rowgap' + (dragOver === 'g' + index ? ' over' : '')} {...zoneProps('g' + index, dropBetweenRows(index))}><span>Drop section here</span></div>;

  // ----- styling panel -----
  const patchBlock = (path, value) => commit(p => { const f = findBlock(p, sel.block); if (f) setIn(f.b, path, value); }, sel.block + path);
  const patchRow = (path, value) => commit(p => { const r = p.rows.find(x => x.id === sel.row); if (r) setIn(r, path, value); }, sel.row + path);
  const patchPage = (path, value) => commit(p => { p.settings = { ...LAYOUT_DEFAULTS, ...(p.settings || {}) }; setIn(p.settings, path, value); }, 'page' + path);

  const stylingPanel = () => {
    if (selBlock) {
      const b = selBlock.b;
      return <div className="lbe-panel-body">
        <div className="lbe-panel-head"><b>{BLOCKS[b.type]?.label} block</b><button type="button" onClick={() => setSel({ row: selBlock.r.id })}>Section settings</button></div>
        {(FIELDS[b.type] || []).map(f => <Field key={f[0]} f={f} block={b} value={get(b, f[0])} onChange={v => patchBlock(f[0], v)} upload={upload} />)}
        <Field f={['style.padY', 'Space above & below (px)', 'number']} value={get(b, 'style.padY') ?? 8} onChange={v => patchBlock('style.padY', v)} />
        <div className="lbe-actions"><button type="button" onClick={() => blockAct(b.id, 'dup')}>Duplicate</button><button type="button" className="danger" onClick={() => { blockAct(b.id, 'del'); setSel(null); }}>Delete block</button></div>
      </div>;
    }
    if (selRow) {
      const cur = selRow.cols.map(col => Math.round(col.width)).join('/');
      return <div className="lbe-panel-body">
        <div className="lbe-panel-head"><b>Section</b><button type="button" onClick={() => setSel(null)}>Page settings</button></div>
        <div className="lbe-field"><label>Columns</label><select value={SECTIONS.find(s => s.cols.map(Math.round).join('/') === cur)?.key || ''} onChange={e => changeLayout(selRow.id, SECTIONS.find(s => s.key === e.target.value).cols)}>
          {!SECTIONS.some(s => s.cols.map(Math.round).join('/') === cur) && <option value="">{cur}</option>}{SECTIONS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></div>
        {ROW_FIELDS.map(f => <Field key={f[0]} f={f} value={get(selRow, f[0])} onChange={v => patchRow(f[0], v)} upload={upload} />)}
        <div className="lbe-actions"><button type="button" onClick={() => rowAct(selRow.id, 'dup')}>Duplicate</button><button type="button" className="danger" onClick={() => { rowAct(selRow.id, 'del'); setSel(null); }}>Delete section</button></div>
      </div>;
    }
    return <div className="lbe-panel-body">
      <div className="lbe-panel-head"><b>Page settings</b></div>
      <p className="lbe-hint">Click a block or a section on the page to change its text, colours and images.</p>
      {PAGE_FIELDS.map(f => <Field key={f[0]} f={f} value={settings[f[0]]} onChange={v => patchPage(f[0], v)} />)}
    </div>;
  };

  const contentsPanel = () => <div className="lbe-panel-body">
    <div className="lbe-subtabs">{[['blocks', 'Blocks'], ['sections', 'Sections'], ['layouts', 'Ready-made']].map(([k, l]) => <button type="button" key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}</button>)}</div>
    {sub === 'blocks' && <><p className="lbe-hint">Drag a block onto the page, or click to add it.</p><div className="lbe-blockgrid">{BLOCK_ORDER.map(t => <button type="button" key={t} draggable onDragStart={e => startDrag(e, { kind: 'block', type: t })} onClick={() => clickAddBlock(t)} className="lbe-tile"><i>{BLOCKS[t].icon}</i><span>{BLOCKS[t].label}</span></button>)}</div></>}
    {sub === 'sections' && <><p className="lbe-hint">Empty column layouts. Drag between sections, or click to add at the end.</p><div className="lbe-sectiongrid">{SECTIONS.map(s => <button type="button" key={s.key} draggable onDragStart={e => startDrag(e, { kind: 'section', key: s.key })} onClick={() => insertRows(sectionRows(s))} className="lbe-sectile"><b>{s.label}</b><span className="lbe-cols">{s.cols.map((w, i) => <i key={i} style={{ flexBasis: w + '%' }} />)}</span><small>{s.hint}</small></button>)}</div></>}
    {sub === 'layouts' && <><p className="lbe-hint">Ready-made sections filled for {ctx.projectName}. Edit any text after adding.</p><div className="lbe-prelist">{PREBUILT.map(s => <button type="button" key={s.key} draggable onDragStart={e => startDrag(e, { kind: 'prebuilt', key: s.key })} onClick={() => insertRows(prebuiltRows(s.key))} className="lbe-pretile"><b>{s.label}</b><small>{s.hint}</small></button>)}</div></>}
  </div>;

  const canvas = <div className={'lbe-canvas ' + (device === 'mobile' ? 'lb-mobile' : '')} style={{ background: settings.bg, color: settings.textColor, fontFamily: settings.font }} onClick={() => !preview && setSel(null)}>
    {!page.rows.length && <div className={'lbe-empty' + (dragOver === 'g0' ? ' over' : '')} {...zoneProps('g0', dropBetweenRows(0))}><b>Drop your first section here</b><span>Or pick a ready-made section on the right</span></div>}
    {page.rows.map((row, ri) => <React.Fragment key={row.id}>
      {ri === 0 && <RowGap index={0} />}
      <section className={'lb-row lbe-row' + (sel?.row === row.id && !sel.block ? ' selected' : '') + (preview ? ' preview' : '')} style={rowStyle(row)} onClick={e => { e.stopPropagation(); if (!preview) { setSel({ row: row.id }); setTab('styling'); } }}>
        {!preview && <div className="lbe-rowbar" onClick={e => e.stopPropagation()}>
          <span>Section {ri + 1}</span>
          <button type="button" title="Move up" onClick={() => rowAct(row.id, 'up')}>↑</button><button type="button" title="Move down" onClick={() => rowAct(row.id, 'down')}>↓</button>
          <button type="button" title="Duplicate" onClick={() => rowAct(row.id, 'dup')}>⧉</button><button type="button" title="Settings" onClick={() => { setSel({ row: row.id }); setTab('styling'); }}>⚙</button>
          <button type="button" title="Delete" className="danger" onClick={() => { rowAct(row.id, 'del'); setSel(null); }}>✕</button>
        </div>}
        <div className="lb-row-inner" style={innerStyle(row, settings)}>
          {row.cols.map(col => <div key={col.id} className={'lb-col lbe-col' + (sel?.col === col.id ? ' colsel' : '')} style={{ flexBasis: col.width + '%' }}
            onClick={e => { if (preview) return; e.stopPropagation(); setSel({ row: row.id, col: col.id }); setTab('styling'); }}>
            {!col.blocks.length && !preview
              ? <div className={'lbe-drop-empty' + (dragOver === col.id + ':0' ? ' over' : '')} {...zoneProps(col.id + ':0', dropInColumn(row.id, col.id, 0))}><i>⬚</i><span>Drop your block here</span></div>
              : col.blocks.map((b, bi) => <React.Fragment key={b.id}>
                {!preview && <div className={'lbe-slot' + (dragOver === col.id + ':' + bi ? ' over' : '')} {...zoneProps(col.id + ':' + bi, dropInColumn(row.id, col.id, bi))} />}
                <div className={'lb-block lbe-block' + (sel?.block === b.id ? ' selected' : '')} draggable={!preview} onDragStart={e => startDrag(e, { kind: 'move', id: b.id })}
                  style={{ paddingTop: (b.style?.padY ?? 8) + 'px', paddingBottom: (b.style?.padY ?? 8) + 'px' }}
                  onClick={e => { if (preview) return; e.stopPropagation(); setSel({ row: row.id, col: col.id, block: b.id }); setTab('styling'); }}>
                  {!preview && <div className="lbe-blockbar" onClick={e => e.stopPropagation()}><span>{BLOCKS[b.type]?.label}</span>
                    <button type="button" title="Move up" onClick={() => blockAct(b.id, 'up')}>↑</button><button type="button" title="Move down" onClick={() => blockAct(b.id, 'down')}>↓</button>
                    <button type="button" title="Duplicate" onClick={() => blockAct(b.id, 'dup')}>⧉</button><button type="button" title="Delete" className="danger" onClick={() => { blockAct(b.id, 'del'); setSel(null); }}>✕</button></div>}
                  <Block block={b} ctx={c} editing={!preview} />
                </div>
                {!preview && bi === col.blocks.length - 1 && <div className={'lbe-slot end' + (dragOver === col.id + ':' + (bi + 1) ? ' over' : '')} {...zoneProps(col.id + ':' + (bi + 1), dropInColumn(row.id, col.id, bi + 1))} />}
              </React.Fragment>)}
          </div>)}
        </div>
      </section>
      <RowGap index={ri + 1} />
    </React.Fragment>)}
  </div>;

  return <div className="lbe">
    <div className="lbe-top">
      <div className="lbe-tools">
        <button type="button" onClick={undo} disabled={!hist.current.past.length} title="Undo (Ctrl+Z)">↶</button>
        <button type="button" onClick={redo} disabled={!hist.current.future.length} title="Redo (Ctrl+Shift+Z)">↷</button>
        <span className="lbe-sep" />
        <button type="button" className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}>🖥 Desktop</button>
        <button type="button" className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}>📱 Mobile</button>
        <span className="lbe-sep" />
        <button type="button" className={preview ? 'on' : ''} onClick={() => { setPreview(v => !v); setSel(null); }}>👁 {preview ? 'Back to edit' : 'Preview'}</button>
      </div>
      <a href={publicPath} target="_blank" rel="noreferrer" className="lbe-live">Open live page ↗</a>
    </div>
    <div className={'lbe-body' + (preview ? ' is-preview' : '')}>
      <div className={'lbe-stage ' + device}>{canvas}</div>
      {!preview && <aside className="lbe-panel">
        <div className="lbe-tabs"><button type="button" className={tab === 'contents' ? 'on' : ''} onClick={() => setTab('contents')}>Contents</button><button type="button" className={tab === 'styling' ? 'on' : ''} onClick={() => setTab('styling')}>Styling</button></div>
        {tab === 'contents' ? contentsPanel() : stylingPanel()}
      </aside>}
    </div>
  </div>;
}
