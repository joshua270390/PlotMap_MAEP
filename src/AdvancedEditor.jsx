// Advanced (GrapesJS) editor for project landing pages, laid out like the block builder:
// canvas on the left, Contents / Styling tabs on the right.
import React, { useEffect, useRef, useState } from 'react';
import grapesjs from 'grapesjs';
import 'grapesjs/dist/css/grapes.min.css';
import { renderToStaticMarkup } from 'react-dom/server';
import { BuilderPageView, ICONS as SOCIAL_ICONS } from './landingBlocks.jsx';
import lbCss from './landingBlocks.css?inline';
import './LandingBuilder.css';
import './AdvancedEditor.css';
import { mountContentPanel } from './advContent.js';
import { GALLERY_CSS, VIDEO_GRID_CSS, galleryHtml, videoGridHtml } from './maepGallery.js';
import { WIDGET_CSS, PER_CSS, LIST_CSS, TAB_VAR_CSS, BTN_ICON_CSS, MENU_CSS, menuHtml, wireWidgets, widgetBlocks } from './maepWidgets.js';

const STACK_CSS = '.maep-stack{display:flex;box-sizing:border-box;min-height:40px}.maep-stack>*{min-width:0}@media(max-width:760px){.maep-stack-m{flex-direction:column!important;align-items:stretch!important}}';
// Columns: no fixed min-height (only an empty column keeps 60px so blocks can be dropped in). On mobile the
// columns stack at their natural height (flex-basis 0 + min-height made content overflow onto the next column).
export const ROW_CSS = '.maep-row{display:flex;gap:16px;box-sizing:border-box}.maep-col{flex:1 1 0;min-width:0;padding:12px;box-sizing:border-box}.maep-col:empty{min-height:60px}@media(max-width:760px){.maep-row{flex-direction:column}.maep-col{width:100%;flex:0 0 auto!important}}';

// Static HTML of a builder page, to start the advanced editor from what is already there.
export function seedFromBuilder(page, ctx) {
  const html = page?.rows?.length ? renderToStaticMarkup(<BuilderPageView page={page} ctx={ctx} />) : '<main class="lb-page" style="background:#f6f3ec;color:#1f2a37;padding:60px 24px;text-align:center"><h1>' + (ctx.projectName || 'New page') + '</h1><p>Drag blocks from the right to build this page.</p></main>';
  // Advanced pages: mobile H1 size stays editable (34px default is added per title on load).
  const css0 = lbCss.replace(/h1\.lb-title:not\(\.lb-advanced-page \*\)\{font-size:34px!important\}/g, 'h1.lb-title{font-size:34px}');
  return { html, css: css0 + '\n' + ROW_CSS + '\n' + STACK_CSS + '\n' + WIDGET_CSS + '\n' + GALLERY_CSS + '\n' + VIDEO_GRID_CSS };
}

const col = (w = 1) => `<div class="maep-col" style="flex:${w} 1 0"></div>`;
const row = ws => `<div class="maep-row" data-gjs-name="Row" style="padding:12px">${ws.map(col).join('')}</div>`;
const icon = s => `<span class="adv-ico">${s}</span>`;

function addBlocks(editor, ctx) {
  const bm = editor.BlocksManager || editor.BlockManager;
  const phone = '8838286576';
  const add = (id, label, media, category, content) => bm.add(id, { label, media: icon(media), category, content });
  add('section', 'Section', '▭', 'Layout', `<section data-gjs-name="Section" style="padding:48px 24px"><div data-gjs-name="Container" style="max-width:1120px;margin:0 auto">${row([1])}</div></section>`);
  add('container', 'Container', '▢', 'Layout', `<div data-gjs-name="Container" style="max-width:1120px;margin:0 auto;padding:20px;min-height:80px"></div>`);
  [['r1', '1 Column', [1]], ['r2', '2 Columns', [1, 1]], ['r3', '3 Columns', [1, 1, 1]], ['r4', '4 Columns', [1, 1, 1, 1]], ['r12', '1 : 2 Columns', [1, 2]], ['r21', '2 : 1 Columns', [2, 1]], ['r121', '1 : 2 : 1 Columns', [1, 2, 1]]]
    .forEach(([id, label, ws]) => add(id, label, '▥', 'Layout', row(ws)));
  const btn = '<a href="#" style="display:inline-block;background:#1f4d3d;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">Button</a>';
  add('vstack', 'Vertical stack', '⇣', 'Layout', `<div class="maep-stack" data-gjs-name="Vertical stack" style="flex-direction:column;gap:16px;align-items:flex-start;padding:12px"><h3 style="margin:0">Heading</h3><p style="margin:0">Write a few lines here.</p>${btn}</div>`);
  add('hstack', 'Horizontal stack', '⇢', 'Layout', `<div class="maep-stack maep-stack-m" data-gjs-name="Horizontal stack" style="flex-direction:row;gap:16px;align-items:center;justify-content:space-between;padding:12px"><img src="${ctx.logo || 'https://placehold.co/80x80?text=Logo'}" alt="Logo" style="width:64px;height:64px;object-fit:contain"><p style="margin:0">Write a few lines here.</p>${btn}</div>`);
  add('grid', 'Grid', '▦', 'Layout', `<div data-gjs-name="Grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;padding:16px">${col()}${col()}${col()}</div>`);
  add('heading', 'Title', 'T', 'Basic', '<h2 style="margin:0;font-size:34px">Your heading here</h2>');
  add('text', 'Text', '≡', 'Basic', '<p style="line-height:1.6">Write a few lines about this project.</p>');
  add('image', 'Image', '▣', 'Basic', { type: 'image', style: { 'max-width': '100%', 'border-radius': '14px' }, activate: true });
  add('videogrid', 'Video grid', '▦', 'Basic', videoGridHtml(['https://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ'], 5));
  add('video', 'Video', '▶', 'Basic', { type: 'video', provider: 'yt', videoId: '', style: { width: '100%', height: '360px' } });
  add('button', 'Button', '⬭', 'Basic', `<a href="${ctx.layoutUrl}" style="display:inline-block;padding:14px 26px;background:#0f3b33;color:#fff;border-radius:30px;font-weight:700;text-decoration:none">View Layout</a>`);
  add('list', 'List', '☰', 'Basic', '<ul class="maep-list" data-maep="list" data-gjs-name="List" style="--li-icon:\'\\2713\';--li-color:#c9a14a"><li>DTCP approved layout</li><li>Bank loan available</li><li>Clear title documents</li><li>Ready to register</li></ul>');
  add('menu', 'Menu', '≣', 'Basic', menuHtml());
  add('spacer', 'Spacer', '↕', 'Basic', '<div data-maep="spacer" data-gjs-name="Spacer" style="height:40px"></div>');
  add('divider', 'Divider', '—', 'Basic', '<hr style="border:0;border-top:1px solid #d9d3c4;margin:16px 0">');
  add('gallery', 'Gallery', '▤', 'Basic', galleryHtml(['Site entrance', 'Roads', 'Plots', 'Park', 'Nearby'].map(t => ({ type: 'image', src: 'https://placehold.co/800x600?text=' + encodeURIComponent(t), caption: t })), 5));
  widgetBlocks().forEach(([id, label, media, html]) => add(id, label, media, 'Interactive', html));
  add('plotmap', 'Plot Map', '▦', 'Real Estate', `<iframe src="${ctx.layoutUrl}" title="Plot map" style="width:100%;height:560px;border:0;border-radius:16px"></iframe>`);
  add('location', 'Location', '⌖', 'Real Estate', `<iframe src="https://maps.google.com/maps?q=${encodeURIComponent(ctx.location || ctx.projectName || 'Madurai')}&z=14&output=embed" title="Location" style="width:100%;height:360px;border:0;border-radius:16px"></iframe>`);
  add('price', 'Price Card', '₹', 'Real Estate', '<div data-maep="price" data-gjs-name="Price card" style="padding:24px;background:#f0f5ec;text-align:center;border-radius:14px"><h2 data-gjs-name="Price" style="margin:0">₹299 / sq.ft</h2><p data-gjs-name="Price label">Project price</p></div>');
  add('feature', 'Feature Card', '★', 'Real Estate', '<div data-maep="feature" data-gjs-name="Feature card" style="padding:26px;background:#fff;border-radius:18px;box-shadow:0 10px 30px rgba(15,23,42,.06)"><b data-gjs-name="Number" style="font-size:26px;color:#c9a14a">01</b><h3 data-gjs-name="Title">Feature title</h3><p data-gjs-name="Description">Short description of this benefit.</p></div>');
  add('amenities', 'Amenities', '✓', 'Real Estate', '<div data-maep="amenities" data-gjs-name="Amenities" style="padding:20px"><h2>Project Amenities</h2><ul><li>Road access</li><li>Compound wall</li><li>Street lights</li></ul></div>');
  add('enquiry', 'Enquiry Form', '✉', 'Contact', `<div class="lb-enquiry-card" style="background:#fff;border-radius:18px"><form class="lb-enquiry" data-maep-enquiry="" data-whatsapp="${phone}" data-project="${ctx.projectName}"><h3>Get plot details</h3><label>Your name<input name="name"/></label><label>Phone / WhatsApp<input name="phone" type="tel"/></label><label>Plot size<select name="size"><option value="">Select</option><option>600 sq.ft</option><option>900 sq.ft</option><option>1200 sq.ft</option><option>1500+ sq.ft</option></select></label><button type="submit">Send on WhatsApp</button></form></div>`);
  add('whatsapp', 'WhatsApp', '✆', 'Contact', `<a href="https://wa.me/91${phone}" target="_blank" style="display:inline-block;padding:14px 26px;background:#25d366;color:#fff;border-radius:30px;font-weight:700;text-decoration:none">WhatsApp us</a>`);
  add('call', 'Call', '☎', 'Contact', `<a href="tel:+91${phone}" style="display:inline-block;padding:14px 26px;background:#c9a14a;color:#1b1b1b;border-radius:30px;font-weight:700;text-decoration:none">Call now</a>`);
}

export default function AdvancedEditor({ initial, seedPage, ctx, upload, publicPath, onChange }) {
  const actionsRef = useRef({}), toastT = useRef(null), contentRef = useRef(null), canvasRef = useRef(null), blocksRef = useRef(null), layersRef = useRef(null), stylesRef = useRef(null), traitsRef = useRef(null), selRef = useRef(null);
  const edRef = useRef(null);
  const [tab, setTab] = useState('contents'), [sub, setSub] = useState('blocks');
  const [device, setDevice] = useState('desktop'), [preview, setPreview] = useState(false), [selected, setSelected] = useState(false), [toast, setToast] = useState('');
  const [linkSel, setLinkSel] = useState(false), [hoverMode, setHoverMode] = useState(false);

  useEffect(() => {
    const start = initial?.project ? null : (initial?.html != null ? initial : seedFromBuilder(seedPage, ctx));
    // Extra → Custom class / Custom ID / Custom style: edit the selected element itself (not a CSS property).
    const maepSepPlugin = ed => ed.StyleManager.addType('maep-sep', {
      create() { const el = document.createElement('div'); el.className = 'adv-sm-sep'; return el; },
      emit() {}, update() {}, destroy() {},
    });
    // Format: Bold / Italic / Underline toggles for the selected element (follows Desktop / Tablet / Mobile).
    // Texts and buttons: drag a CORNER handle to shrink / grow the text itself (font size, line height,
    // letter spacing, and a button's padding scale together, for the device being edited).
    // Side handles still change only the width.
    let rzHandle = '', rzSnap = null;
    const maepScalePlugin = ed => {
      const RZ = { tl: 1, tr: 1, bl: 1, br: 1, tc: 0, bc: 0, cl: 1, cr: 1, keepAutoHeight: true, updateTarget: (el, rect, o) => { rzHandle = o?.selectedHandler || ''; } };
      ['text', 'link'].forEach(t => { if (ed.Components.getType(t)) ed.Components.addType(t, { model: { defaults: { resizable: RZ } } }); });
      const px = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
      ed.on('component:resize:start', p => {
        const el = p.el || p.component?.getEl?.(); if (!el || !p.component?.get('resizable')) { rzSnap = null; return; }
        const cs = el.ownerDocument.defaultView.getComputedStyle(el);
        const model = (p.model?.getStyle?.() || {});
        const tagN = el.tagName.toLowerCase();
        const isBtn = (tagN === 'a' || tagN === 'button') && (px(cs.paddingLeft) + px(cs.paddingTop) > 0 || /inline-block|flex|block/.test(cs.display));
        rzSnap = { comp: p.component, w: p.rect?.w || el.getBoundingClientRect().width, fs: px(cs.fontSize) || 16, lh: cs.lineHeight, lhModel: model['line-height'], ls: cs.letterSpacing, width: model.width, isBtn,
          pad: [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)] };
      });
      ed.on('component:resize:update', p => {
        const sn = rzSnap; if (!sn || sn.comp !== p.component || !sn.w) return;
        // Side handles: width only, but never wider than the screen (so it still fits on mobile).
        if (['cl', 'cr'].includes(rzHandle)) { p.updateStyle({ ...p.style, 'max-width': '100%' }); return; }
        if (!['tl', 'tr', 'bl', 'br'].includes(rzHandle)) return;
        const k = Math.max(0.2, Math.min(6, p.rect.w / sn.w));
        const r1 = n => Math.round(n * 10) / 10;
        const st = { 'font-size': Math.max(6, r1(sn.fs * k)) + 'px' };
        const lhm = String(sn.lhModel || '');
        if (/px$/.test(lhm)) st['line-height'] = r1(px(lhm) * k) + 'px';
        else if (!lhm && sn.lh !== 'normal' && px(sn.lh)) st['line-height'] = String(Math.round(px(sn.lh) / sn.fs * 100) / 100);
        if (sn.ls && sn.ls !== 'normal' && px(sn.ls)) st['letter-spacing'] = r1(px(sn.ls) * k) + 'px';
        if (/px$/.test(String(sn.width || ''))) st.width = Math.round(px(sn.width) * k) + 'px';
        if (sn.isBtn) ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'].forEach((q, n) => { if (sn.pad[n]) st[q] = r1(sn.pad[n] * k) + 'px'; });
        p.updateStyle(st);
      });
      ed.on('component:resize:end', () => { rzSnap = null; rzHandle = ''; });
    };
    const maepFormatPlugin = ed => ed.StyleManager.addType('maep-format', {
      create() {
        const el = document.createElement('div'); el.className = 'adv-format';
        const defs = [
          ['b', 'B', 'Bold', cs => Number(cs.fontWeight) >= 600 || cs.fontWeight === 'bold', on => ({ 'font-weight': on ? '700' : '400' })],
          ['i', 'I', 'Italic', cs => cs.fontStyle === 'italic', on => ({ 'font-style': on ? 'italic' : 'normal' })],
          ['u', 'U', 'Underline', cs => /underline/.test(cs.textDecorationLine || cs.textDecoration), on => ({ 'text-decoration': on ? 'underline' : 'none' })],
        ];
        const btns = defs.map(([k, t, tip, isOn, style]) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'adv-fmt adv-fmt-' + k; b.textContent = t; b.title = tip + ' (' + ({ b: 'Ctrl+B', i: 'Ctrl+I', u: 'Ctrl+U' })[k] + ')';
          b.addEventListener('click', () => {
            const c = ed.getSelected(); const node = c?.getEl?.(); if (!node) return;
            const on = !isOn(node.ownerDocument.defaultView.getComputedStyle(node));
            const sm = ed.StyleManager;
            if (sm.addStyleTargets && sm.getSelected?.()) sm.addStyleTargets(style(on)); else c.addStyle(style(on));
            setTimeout(read, 30);
          });
          el.appendChild(b); return [b, isOn];
        });
        const read = () => { const node = ed.getSelected()?.getEl?.(); const cs = node && node.ownerDocument.defaultView.getComputedStyle(node); btns.forEach(([b, isOn]) => b.classList.toggle('on', Boolean(cs && isOn(cs)))); };
        el.__read = read; read();
        const evs = 'component:toggled component:styleUpdate change:device device:select undo redo';
        const later = () => { read(); setTimeout(read, 400); };
        ed.on(evs, later); el.__off = () => ed.off(evs, later);
        return el;
      },
      emit() {}, update({ el }) { el?.__read?.(); }, destroy({ el }) { el?.__off?.(); },
    });
    const maepAttrPlugin = ed => ed.StyleManager.addType('maep-attr', {
      create({ property }) {
        const kind = property.get('kind');
        const el = document.createElement('div'); el.className = 'adv-attr adv-attr-' + kind;
        const input = document.createElement(kind === 'style' ? 'textarea' : 'input');
        if (kind === 'style') input.rows = 4;
        input.placeholder = { class: 'e.g. hero-title big-text', id: 'e.g. contact', style: 'e.g. color: #0f3b33; padding: 20px;' }[kind];
        const hint = document.createElement('small');
        hint.textContent = { class: 'Space between names. Class names must start with a letter.', id: 'Used for links like #contact. Must be unique on the page.', style: 'CSS for this element on all screens. Replaces its own styles.' }[kind];
        el.append(input, hint);
        const read = () => {
          const c = ed.getSelected(); if (!c) { input.value = ''; return; }
          if (kind === 'class') input.value = c.getClasses().join(' ');
          else if (kind === 'id') input.value = c.getAttributes().id || c.getId();
          else input.value = Object.entries(c.getStyle() || {}).filter(([k]) => !k.startsWith('__')).map(([k, v]) => k + ': ' + v + ';').join('\n');
        };
        const write = () => {
          const c = ed.getSelected(); if (!c) return;
          const v = input.value.trim();
          if (kind === 'class') c.setClass(v.split(/\s+/).filter(x => /^-?[_a-zA-Z][\w-]*$/.test(x)));
          else if (kind === 'id') { const id = v.replace(/[^\w-]/g, ''); if (id && /^[a-zA-Z]/.test(id)) { if (c.setId) c.setId(id); else c.addAttributes({ id }); } }
          else {
            const st = {};
            v.split(';').forEach(d => { const i = d.indexOf(':'); if (i > 0) { const k = d.slice(0, i).trim().toLowerCase(), val = d.slice(i + 1).trim(); if (k && val) st[k] = val; } });
            c.setStyle(st);
          }
          ed.trigger('component:styleUpdate');
        };
        input.addEventListener('change', write);
        if (kind === 'style') input.addEventListener('blur', write);
        el.__read = read; read();
        el.__off = () => ed.off('component:toggled', read);
        ed.on('component:toggled', read);
        return el;
      },
      emit() {},
      update({ el }) { el?.__read?.(); },
      destroy({ el }) { el?.__off?.(); },
    });
    const addBlockByClick = (block, ed) => {
      const sel = ed.getSelected();
      const wrapper = ed.getWrapper();
      const holds = c => c && c.get('droppable') !== false && !['text', 'link', 'image', 'video', 'textnode', 'map', 'iframe'].includes(c.get('type'))
        && !['a', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'img', 'button', 'input', 'select', 'textarea', 'li', 'summary', 'b', 'strong', 'small', 'hr', 'br'].includes(String(c.get('tagName') || '').toLowerCase());
      let target = wrapper, at;
      if (sel && sel !== wrapper) {
        if (holds(sel)) target = sel;
        else { target = sel.parent() || wrapper; at = target.components().indexOf(sel) + 1; }
      }
      const um = ed.UndoManager; um?.start?.();
      let added;
      try { added = target.append(block.get('content'), at == null ? {} : { at }); } finally { um?.stop?.(); }
      const nc = [].concat(added)[0];
      if (nc) { ed.select(nc); setTimeout(() => nc.getEl?.()?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 80); }
    };
    let dead = false; // set when this editor is closed, so late timers do nothing
    const editor = grapesjs.init({
      plugins: [maepSepPlugin, maepFormatPlugin, maepAttrPlugin, maepScalePlugin],
      container: canvasRef.current, height: '100%', width: 'auto', fromElement: false, storageManager: false,
      panels: { defaults: [] },
      colorPicker: { appendTo: 'parent', offset: { top: 30, left: -150 } },
      // Drag & drop still works. A plain click adds the block into the selected element
      // (a column, section, tab…), or right after it when it cannot hold other elements.
      blockManager: { appendTo: blocksRef.current, appendOnClick: (block, ed) => addBlockByClick(block, ed) },
      layerManager: { appendTo: layersRef.current },
      styleManager: {
        appendTo: stylesRef.current,
        // General = size + typography + colours/backgrounds, a divider, then position; Box Model = margin/padding/border;
        // Decorations removed; Extra has custom class / id / style; Flex layout is added last.
        sectors: [
          { id: 'general', name: 'General', open: true, properties: ['width', 'height', 'max-width', 'min-height', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'color', 'background-color', 'box-shadow', { extend: 'background', label: 'Background Image' }, 'line-height', 'text-align', 'text-shadow', { type: 'maep-sep', property: '--maep-sep-general', label: ' ', full: true }, 'display', { type: 'number', property: 'z-index', label: 'Z-index', default: 'auto', units: [], min: -9999, max: 9999, step: 1 }, 'float', 'position', 'top', 'right', 'left', 'bottom'] },
          { id: 'box-model', name: 'Box Model', open: false, properties: ['margin', 'padding', 'border-radius', 'border'] },
          { id: 'extra', name: 'Extra', open: false, properties: [
            { type: 'maep-attr', property: '--maep-custom-class', label: 'Custom class', kind: 'class', full: true },
            { type: 'maep-attr', property: '--maep-custom-id', label: 'Custom ID', kind: 'id', full: true },
            { type: 'maep-attr', property: '--maep-custom-style', label: 'Custom style', kind: 'style', full: true },
            'opacity', 'transition', 'transform'] },
        ],
      },
      traitManager: { appendTo: traitsRef.current },
      undoManager: { trackSelection: false, maximumStackLength: 300 },
      selectorManager: { componentFirst: true },
      deviceManager: { devices: [{ id: 'desktop', name: 'Desktop', width: '' }, { id: 'tablet', name: 'Tablet', width: '820px', widthMedia: '992px' }, { id: 'mobile', name: 'Mobile', width: '390px', widthMedia: '760px' }] },
      assetManager: {
        upload: false, dropzone: false,
        uploadFile: async e => {
          const files = [...(e.dataTransfer ? e.dataTransfer.files : e.target.files)];
          for (const file of files) { try { editor.AssetManager.add({ src: await upload(file) }); } catch (err) { alert(err.message); } }
        },
      },
      ...(start ? { components: start.html || '', style: start.css || '' } : { projectData: initial.project }),
    });
    setTimeout(() => canvasRef.current?.closest('.lbe')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    edRef.current = editor; if (import.meta.env.DEV || window.__maepTest) window.__maepEditor = editor;
    addBlocks(editor, ctx);
    // Social icon (same markup as the page builder) so a removed icon can be added back.
    const socialHtml = (k, href) => renderToStaticMarkup(<a className={'lb-soc lb-soc-' + k} href={href} target="_blank" rel="noreferrer" aria-label={k}><svg viewBox="0 0 24 24" fill="currentColor">{SOCIAL_ICONS[k]}</svg></a>);
    const unmountContent = mountContentPanel(editor, contentRef.current, { upload, socialHtml, ctx: { ...ctx, phone: '8838286576' } });
    // Flex layout options, always visible (GrapesJS hides its Flex sector until display is flex).
    const SM = editor.StyleManager;
    const opt = (...ids) => ids.map(([id, label]) => ({ id, label }));
    SM.addSector('maep-flex', {
      name: 'Flex layout', open: true,
      properties: [
        { type: 'select', property: 'display', label: 'Display', default: 'block', options: opt(['block', 'Block'], ['flex', 'Flex'], ['inline-flex', 'Inline flex'], ['grid', 'Grid'], ['inline-block', 'Inline block'], ['none', 'Hidden']) },
        { type: 'radio', property: 'flex-direction', label: 'Direction', default: 'row', options: opt(['row', 'Row →'], ['column', 'Column ↓'], ['row-reverse', '← Row'], ['column-reverse', '↑ Col']) },
        { type: 'radio', property: 'flex-wrap', label: 'Wrap', default: 'nowrap', options: opt(['nowrap', 'No wrap'], ['wrap', 'Wrap']) },
        { type: 'select', property: 'justify-content', label: 'Justify content', default: 'flex-start', options: opt(['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['space-between', 'Space between'], ['space-around', 'Space around'], ['space-evenly', 'Space evenly']) },
        { type: 'select', property: 'align-items', label: 'Align items', default: 'stretch', options: opt(['stretch', 'Stretch'], ['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['baseline', 'Baseline']) },
        { type: 'select', property: 'align-content', label: 'Align content', default: 'normal', options: opt(['normal', 'Normal'], ['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['space-between', 'Space between'], ['stretch', 'Stretch']) },
        { type: 'number', property: 'gap', label: 'Gap', default: '0', units: ['px', 'rem', '%'], min: 0 },
        { type: 'select', property: 'align-self', label: 'Align self (this item)', default: 'auto', options: opt(['auto', 'Auto'], ['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['stretch', 'Stretch']) },
        { type: 'number', property: 'flex-grow', label: 'Grow', default: '0', min: 0 },
        { type: 'number', property: 'flex-shrink', label: 'Shrink', default: '1', min: 0 },
        { type: 'number', property: 'flex-basis', label: 'Basis', default: 'auto', units: ['px', '%', 'rem'] },
        { type: 'number', property: 'order', label: 'Order', default: '0' },
      ],
    }, { at: 2 }); // General, Box Model, Flex layout, then Extra last
    // Toolbar on every selected element: Select parent, Move, Align (left/center/right/justify), Copy, Delete.
    // Every icon shows a tooltip on hover; the current alignment is highlighted.
    const ALIGN_ICON = {
      left: '<svg viewBox="0 0 24 24"><path d="M3 5h18M3 10h12M3 15h18M3 20h12"/></svg>',
      center: '<svg viewBox="0 0 24 24"><path d="M3 5h18M6 10h12M3 15h18M6 20h12"/></svg>',
      right: '<svg viewBox="0 0 24 24"><path d="M3 5h18M9 10h12M3 15h18M9 20h12"/></svg>',
      justify: '<svg viewBox="0 0 24 24"><path d="M3 5h18M3 10h18M3 15h18M3 20h18"/></svg>',
    };
    // Bold / Italic / Underline sit in the element toolbar, right after Move (no Format block in Styling).
    const FMT = {
      b: { label: '<b>B</b>', tip: 'Bold (Ctrl+B)', isOn: cs => Number(cs.fontWeight) >= 600 || cs.fontWeight === 'bold', style: on => ({ 'font-weight': on ? '700' : '400' }) },
      i: { label: '<i>I</i>', tip: 'Italic (Ctrl+I)', isOn: cs => cs.fontStyle === 'italic', style: on => ({ 'font-style': on ? 'italic' : 'normal' }) },
      u: { label: '<u>U</u>', tip: 'Underline (Ctrl+U)', isOn: cs => /underline/.test(cs.textDecorationLine || cs.textDecoration), style: on => ({ 'text-decoration': on ? 'underline' : 'none' }) },
    };
    const fmtOn = (c, k) => { const el = c?.getEl?.(); return Boolean(el && FMT[k].isOn(el.ownerDocument.defaultView.getComputedStyle(el))); };
    const toggleFmt = k => {
      const sel = editor.getSelected(); if (!sel?.getEl?.()) return;
      const st = FMT[k].style(!fmtOn(sel, k)), sm = editor.StyleManager;
      if (sm.addStyleTargets && sm.getSelected?.()) sm.addStyleTargets(st); else sel.addStyle(st);
      setTimeout(() => setTb(sel), 30);
    };
    const alignOf = c => { const el = c?.getEl?.(); if (!el) return ''; const v = el.ownerDocument.defaultView.getComputedStyle(el).textAlign; return v === 'start' ? 'left' : v === 'end' ? 'right' : v; };
    // Copy / paste / duplicate, and undo / redo (deep = 10 steps at once), by toolbar, buttons and keyboard.
    const COPY_ICON = '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
    const PASTE_ICON = '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h6"/></svg>';
    const flash = msg => { setToast(msg); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 1600); };
    const doCopy = () => {
      const c = editor.getSelected(); if (!c) return;
      editor.runCommand('core:copy'); setTimeout(() => { lastCopy = 'element'; }, 0);
      const txt = (c.getEl?.()?.innerText || '').trim();
      copiedText = isTextComp(c) ? txt : ''; // Ctrl+V on another text replaces its words with this
      if (txt) navigator.clipboard?.writeText(txt).catch(() => {});
      setTb(c); editor.select(null); editor.select(c);
      flash(copiedText ? 'Copied — select a text and press Ctrl+V to replace its words' : 'Copied — press Ctrl+V to paste');
    };
    const doPaste = () => {
      if (!editor.getSelected() || !editor.getModel().get('clipboard')?.length) { flash('Nothing copied yet'); return; }
      editor.runCommand('core:paste'); flash('Pasted');
    };
    const DEEP = 10;
    const undoN = n => { const um = editor.UndoManager; let k = 0; while (k < n && um.hasUndo()) { um.undo(); k++; } flash(k ? (n > 1 ? 'Undid ' + k + ' steps' : 'Undo') : 'Nothing to undo'); };
    const redoN = n => { const um = editor.UndoManager; let k = 0; while (k < n && um.hasRedo()) { um.redo(); k++; } flash(k ? (n > 1 ? 'Redid ' + k + ' steps' : 'Redo') : 'Nothing to redo'); };
    actionsRef.current = { undoN, redoN, DEEP };
    ['core:undo', 'core:redo', 'core:copy', 'core:paste'].forEach(k => { try { editor.Keymaps.remove(k); } catch { /* none */ } });
    // Text elements: Ctrl+A / Ctrl+V on a selected text start editing it with all its text selected,
    // so the paste REPLACES the sentence (it used to paste a copy of the whole element below it).
    let lastCopy = 'element', copiedText = '', selectAllEl = null;
    const isTextComp = c => c && (['text', 'link'].includes(c.get('type')) || /^(h[1-6]|p|li|span|a|button|summary|label|blockquote|small|b|strong)$/i.test(String(c.get('tagName') || '')));
    const selectAllIn = el => { const doc = el.ownerDocument, r = doc.createRange(); r.selectNodeContents(el); const sel = doc.getSelection(); sel.removeAllRanges(); sel.addRange(r); };
    const editAllText = c => {
      const el = c.getEl?.(); if (!el) return false;
      c.trigger('active'); // GrapesJS: open the text editor on this element
      if (!el.isContentEditable) { el.setAttribute('contenteditable', 'true'); }
      el.focus();
      selectAllIn(el); selectAllEl = el;
      // GrapesJS opens its text editor a moment later and can move the cursor to the end: select again.
      setTimeout(() => { if (selectAllEl === el) selectAllIn(el); }, 0);
      setTimeout(() => { if (selectAllEl === el) selectAllIn(el); }, 80);
      return true;
    };
    const onCopyEvent = e => { if (!e.defaultPrevented) lastCopy = 'text'; };
    // Pasting into a text: plain text only (no colours/sizes from where it was copied), and undoable with Ctrl+Z.
    const onPasteEvent = e => {
      const t = editor.getEditing?.()?.getEl?.() || (e.target?.nodeType === 3 ? e.target.parentElement : e.target);
      if (!t?.isContentEditable || t.ownerDocument === document) return;
      const text = e.clipboardData?.getData('text/plain');
      if (text == null) return;
      e.preventDefault();
      const doc = t.ownerDocument, sel = doc.getSelection();
      const inside = sel && sel.rangeCount && t.contains(sel.getRangeAt(0).startContainer) && t.contains(sel.getRangeAt(0).endContainer);
      if (!inside || selectAllEl === t) { t.focus(); selectAllIn(t); }
      selectAllEl = null;
      doc.execCommand('insertText', false, text);
    };
    const onFrameDown = () => { selectAllEl = null; };
    const onKey = e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) { if (!/^(Control|Meta|Shift|Alt)$/.test(e.key)) selectAllEl = null; return; }
      // GrapesJS re-sends page key presses to this window as copies; handle each real key press once.
      if (!e.isTrusted || e.__maepDone) return;
      e.__maepDone = true;
      const t = e.target;
      // A text being edited on the page (GrapesJS keeps the key events on the page body, not the text).
      const editingEl = editor.getEditing?.()?.getEl?.() || (t?.ownerDocument?.activeElement?.isContentEditable && t.ownerDocument !== document ? t.ownerDocument.activeElement : null);
      const typing = editingEl || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
      const k = e.key.toLowerCase();
      if (typing) {
        // Ctrl+A inside a text being edited: select just that text (never the whole page).
        if (editingEl && k === 'a' && !e.shiftKey) {
          e.preventDefault(); e.stopPropagation();
          selectAllIn(editingEl); selectAllEl = editingEl;
          return;
        }
        // Ctrl+V of a copied text element while editing another text: replace with its words.
        if (editingEl && k === 'v' && !e.shiftKey && lastCopy === 'element' && copiedText) {
          e.preventDefault(); e.stopPropagation();
          if (selectAllEl === editingEl) selectAllIn(editingEl);
          editingEl.ownerDocument.execCommand('insertText', false, copiedText); selectAllEl = null;
          return;
        }
        // Inside a text being edited on the page: make the browser's own undo / redo work there.
        if (editingEl && (k === 'z' || k === 'y')) {
          e.preventDefault(); e.stopPropagation();
          editingEl.ownerDocument.execCommand((k === 'y' || e.shiftKey) ? 'redo' : 'undo');
        }
        return;
      }
      if (!canvasRef.current?.closest('.lbe')?.isConnected) return;
      const sel0 = editor.getSelected();
      const kids = sel0?.components?.();
      const selComp = isTextComp(sel0) ? sel0 : (kids && kids.length === 1 && isTextComp(kids.at(0)) ? kids.at(0) : sel0);
      if ((k === 'a' || (k === 'v' && lastCopy === 'text')) && !e.shiftKey && isTextComp(selComp)) {
        if (editAllText(selComp)) { if (k === 'a') e.preventDefault(); return; } // Ctrl+V: the browser now pastes into the selected text
      }
      // Ctrl+V of a copied TEXT element onto a selected text: replace its words (keeps this text's style).
      if (k === 'v' && !e.shiftKey && lastCopy === 'element' && copiedText && isTextComp(selComp)) {
        e.preventDefault();
        const el = selComp.getEl?.(); const words = copiedText;
        if (editAllText(selComp)) setTimeout(() => { if (!el.isConnected) return; selectAllIn(el); el.ownerDocument.execCommand('insertText', false, words); selectAllEl = null; flash('Text replaced'); }, 90);
        return;
      }
      if (k === 'a' && !e.shiftKey && t.ownerDocument !== document) { e.preventDefault(); return; } // not a text: don't select the whole page
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoN(1); }
      else if (k === 'y' && !e.shiftKey) { e.preventDefault(); redoN(1); }
      else if (k === 'z' && e.shiftKey) { e.preventDefault(); undoN(DEEP); }
      else if (k === 'y' && e.shiftKey) { e.preventDefault(); redoN(DEEP); }
      else if (k === 'c' && !e.shiftKey && editor.getSelected() && !String(t.ownerDocument.getSelection?.() || '')) { e.preventDefault(); doCopy(); }
      else if (k === 'v' && !e.shiftKey && lastCopy === 'element' && editor.getModel().get('clipboard')?.length && editor.getSelected()) { e.preventDefault(); doPaste(); }
      else if (['b', 'i', 'u'].includes(k) && !e.shiftKey && editor.getSelected()) { e.preventDefault(); toggleFmt(k); }
      else if (k === 'd' && !e.shiftKey && editor.getSelected()?.get('copyable')) { e.preventDefault(); editor.runCommand('tlb-clone'); flash('Duplicated'); }
    };
    document.addEventListener('keydown', onKey);
    let frameDoc = null;
    document.addEventListener('copy', onCopyEvent);
    const unhookFrame = () => { frameDoc?.removeEventListener('keydown', onKey, true); frameDoc?.removeEventListener('copy', onCopyEvent); frameDoc?.removeEventListener('paste', onPasteEvent, true); frameDoc?.removeEventListener('mousedown', onFrameDown, true); };
    const hookFrame = () => { const d = editor.Canvas.getDocument(); if (!d || d === frameDoc) return; unhookFrame(); frameDoc = d; d.addEventListener('keydown', onKey, true); d.addEventListener('copy', onCopyEvent); d.addEventListener('paste', onPasteEvent, true); d.addEventListener('mousedown', onFrameDown, true); };
    editor.on('canvas:frame:load', hookFrame); editor.on('load', () => setTimeout(hookFrame, 0));
    // Toolbar changes must not land in undo history (undo would bring back the plain toolbar).
    const setTb = c => { const um = editor.UndoManager; const go = () => c.set('toolbar', buildToolbar(c), { avoidStore: true }); um.skip ? um.skip(go) : go(); };
    const buildToolbar = c => {
      const t = [], cur = alignOf(c);
      if (c.parent()) t.push({ label: (editor.getModel?.().getIcon?.bind(editor.getModel()) || (() => ''))('arrowUp'), command: ed => ed.runCommand('core:component-exit', { force: 1 }), attributes: { 'data-tip': 'Select parent' } });
      if (c.get('draggable')) t.push({ label: (editor.getModel?.().getIcon?.bind(editor.getModel()) || (() => ''))('move'), command: 'tlb-move', attributes: { class: 'gjs-no-touch-actions', draggable: true, 'data-tip': 'Move (drag)' } });
      if (isTextComp(c)) ['b', 'i', 'u'].forEach(k => t.push({ label: FMT[k].label, command: () => toggleFmt(k), attributes: { class: 'adv-tlb-fmt' + (fmtOn(c, k) ? ' is-on' : ''), 'data-tip': FMT[k].tip } }));
      ['left', 'center', 'right', 'justify'].forEach(a => t.push({
        label: ALIGN_ICON[a],
        attributes: { class: 'adv-tlb-align' + (cur === a ? ' is-on' : ''), 'data-tip': 'Align ' + a },
        command: ed => { const sel = ed.getSelected(); if (!sel) return; sel.addStyle({ 'text-align': a }); setTimeout(() => { setTb(sel); ed.select(null); ed.select(sel); }, 0); },
      }));
      if (c.get('copyable')) {
        t.push({ label: COPY_ICON, command: () => doCopy(), attributes: { class: 'adv-tlb-svg', 'data-tip': 'Copy (Ctrl+C)' } });
        if (editor.getModel().get('clipboard')?.length) t.push({ label: PASTE_ICON, command: () => doPaste(), attributes: { class: 'adv-tlb-svg', 'data-tip': 'Paste after this (Ctrl+V)' } });
        t.push({ label: (editor.getModel?.().getIcon?.bind(editor.getModel()) || (() => ''))('copy'), command: 'tlb-clone', attributes: { 'data-tip': 'Duplicate (Ctrl+D)' } });
      }
      if (c.get('removable')) t.push({ label: (editor.getModel?.().getIcon?.bind(editor.getModel()) || (() => ''))('delete'), command: 'tlb-delete', attributes: { 'data-tip': 'Delete' } });
      return t;
    };
    editor.on('component:selected', c => { if (c && c !== editor.getWrapper()) setTb(c); });
    // Keep the element toolbar inside the canvas (small elements at the left edge pushed it off-screen).
    let tbObs;
    const keepToolbarIn = () => {
      if (dead) return;
      const root = canvasRef.current, cv = root?.querySelector('.gjs-cv-canvas');
      if (!root || !cv) return;
      const fix = tb => {
        if (!tb.offsetWidth) return;
        const c = cv.getBoundingClientRect(), r = tb.getBoundingClientRect(), left = parseFloat(tb.style.left || '0');
        if (r.left < c.left + 4) tb.style.left = (left + (c.left + 4 - r.left)) + 'px';
        else if (r.right > c.right - 4 && r.width < c.width - 8) tb.style.left = (left - (r.right - c.right + 4)) + 'px';
      };
      tbObs?.disconnect();
      tbObs = new MutationObserver(list => list.forEach(m => fix(m.target)));
      root.querySelectorAll('.gjs-toolbar').forEach(tb => { tbObs.observe(tb, { attributes: true, attributeFilter: ['style'] }); fix(tb); });
    };
    editor.on('load', () => setTimeout(keepToolbarIn, 100)); editor.on('component:toggled', () => setTimeout(keepToolbarIn, 0));
    // When a colour palette opens near the bottom of the side panel, scroll it fully into view.
    const panelEl = stylesRef.current?.closest('.lbe-panel');
    // Colour swatches in Styling open the browser's own colour picker (same as the Content panel),
    // instead of GrapesJS's small palette. Typing a value (e.g. transparent, rgba) still works.
    const toHex = v => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#000000'; c.fillStyle = String(v || '').trim() || '#000000'; const f = c.fillStyle; if (f.startsWith('#')) return f; const m = f.match(/\d+(\.\d+)?/g); return m ? '#' + m.slice(0, 3).map(n => Math.round(+n).toString(16).padStart(2, '0')).join('') : '#000000'; };
    const nativeInput = document.createElement('input');
    nativeInput.type = 'color'; nativeInput.className = 'adv-native-color'; nativeInput.tabIndex = -1;
    document.body.appendChild(nativeInput);
    let colorTarget = null, colorT;
    const pushColor = () => { if (!colorTarget) return; colorTarget.value = nativeInput.value; colorTarget.dispatchEvent(new Event('change', { bubbles: true })); };
    nativeInput.addEventListener('input', () => { clearTimeout(colorT); colorT = setTimeout(pushColor, 40); });
    nativeInput.addEventListener('change', pushColor);
    const onSwatch = e => {
      const sw = e.target.closest?.('.gjs-field-color-picker,.gjs-field-colorp');
      if (!sw) return;
      const text = sw.closest('.gjs-field')?.querySelector('input:not([type=color])');
      if (!text) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.type !== 'click') return;
      colorTarget = text;
      const r = sw.getBoundingClientRect();
      Object.assign(nativeInput.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      nativeInput.value = toHex(text.value || getComputedStyle(sw.querySelector('div') || sw).backgroundColor);
      try { nativeInput.showPicker(); } catch { nativeInput.click(); }
    };
    ['pointerdown', 'mousedown', 'click'].forEach(t => panelEl?.addEventListener(t, onSwatch, true));
    // Live preview: GrapesJS applies a typed value only on Enter/blur. Apply it while typing,
    // so every change on the right shows on the page straight away.
    let liveT;
    // Typing a style value (e.g. font size 30) is ONE undo step: the in-between values (3px) are not
    // recorded. Undo then goes straight back to the value before typing.
    let typing = null; // { el, target, before }
    const styleTarget = () => editor.StyleManager.getSelected?.() || editor.getSelected();
    const commitTyping = () => {
      const t = typing; if (!t) return; typing = null; clearTimeout(liveT);
      t.el.dispatchEvent(new Event('change', { bubbles: true })); // final value
      const um = editor.UndoManager, tgt = styleTarget();
      const base = tgt === t.target ? t.before : {};
      const after = { ...(tgt?.getStyle?.() || {}) };
      if (tgt && JSON.stringify(base) !== JSON.stringify(after)) { tgt.setStyle(base); um.start(); tgt.setStyle(after); }
      else um.start();
    };
    const onLive = e => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.type === 'file' || el.closest('.adv-img-trait')) return;
      if (!el.closest('.adv-styles, .adv-traits')) return;
      if (el.closest('.adv-styles') && !typing) {
        const target = styleTarget();
        typing = { el, target, before: { ...(target?.getStyle?.() || {}) } };
        editor.UndoManager.stop();
        el.addEventListener('blur', commitTyping, { once: true });
      }
      clearTimeout(liveT);
      liveT = setTimeout(() => { el.dispatchEvent(new Event('change', { bubbles: true })); }, 120);
    };
    const onLiveKey = e => { if (typing && e.key === 'Enter') setTimeout(commitTyping, 0); };
    panelEl?.addEventListener('input', onLive);
    panelEl?.addEventListener('keydown', onLiveKey);
    // Image settings in the side panel: preview, Upload button and image link.
    editor.TraitManager.addType('maep-image', {
      noLabel: true,
      createInput({ component }) {
        const box = document.createElement('div'); box.className = 'adv-img-trait';
        box.innerHTML = '<div class="adv-img-prev"><img alt=""></div><label class="adv-img-btn">⬆ Upload image<input type="file" accept="image/*" hidden></label><button type="button" class="adv-img-lib">Choose from uploaded</button><input class="adv-img-url" type="text" placeholder="or paste image link (https://…)"><small class="adv-img-msg"></small>';
        const img = box.querySelector('img'), url = box.querySelector('.adv-img-url'), msg = box.querySelector('.adv-img-msg');
        const show = () => { const src = String(component.get('src') || ''); const real = /^(https?:|\/|data:image\/(png|jpe?g|webp|gif))/i.test(src); img.src = real ? src : ''; img.style.display = real ? '' : 'none'; url.value = /^(https?:|\/)/i.test(src) ? src : ''; };
        const setSrc = src => { component.set('src', src); editor.AssetManager.add({ src }); show(); };
        box.querySelector('input[type=file]').addEventListener('change', async e => {
          const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
          msg.textContent = 'Uploading…';
          try { setSrc(await upload(file)); msg.textContent = 'Uploaded ✓'; } catch (err) { msg.textContent = err.message || 'Upload failed'; }
        });
        box.querySelector('.adv-img-lib').addEventListener('click', () => editor.runCommand('open-assets', { target: component, types: ['image'], accept: 'image/*', select(asset, complete) { setSrc(asset.getSrc()); if (complete) editor.Modal.close(); } }));
        url.addEventListener('change', () => { const v = url.value.trim(); if (v) setSrc(v); });
        show(); this.listenTo(component, 'change:src', show);
        return box;
      },
    });
    // Stack: simple controls for a box whose items line up with equal spacing.
    // Values go to the device being edited (Desktop = base, Tablet/Mobile = their media query).
    const setDeviceStyle = (comp, obj) => {
      const wm = editor.Devices.getSelected?.()?.get('widthMedia');
      if (!wm) { comp.addStyle(obj); return; }
      const sel = '#' + comp.getId(), opts = { atRuleType: 'media', atRuleParams: '(max-width: ' + wm + ')' };
      const prev = editor.Css.getRule(sel, opts)?.getStyle() || {};
      editor.Css.setRule(sel, { ...prev, ...obj }, opts);
    };
    editor.TraitManager.addType('maep-stack', {
      noLabel: true,
      createInput({ component }) {
        const box = document.createElement('div'); box.className = 'adv-stack';
        const seg = (key, label, items) => '<div class="adv-stack-row"><span>' + label + '</span><div class="adv-seg" data-key="' + key + '">' + items.map(([v, t]) => '<button type="button" data-v="' + v + '">' + t + '</button>').join('') + '</div></div>';
        box.innerHTML = '<div class="adv-stack-title">Stack</div>'
          + seg('flex-direction', 'Direction', [['column', '↓ Vertical'], ['row', '→ Horizontal']])
          + '<div class="adv-stack-row"><span>Spacing</span><div class="adv-seg adv-seg-sm" data-key="gap">' + [0, 8, 16, 24, 32].map(v => '<button type="button" data-v="' + v + 'px">' + v + '</button>').join('') + '</div><input class="adv-stack-gap" type="number" min="0" placeholder="px"></div>'
          + seg('align-items', 'Align', [['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['stretch', 'Stretch']])
          + seg('justify-content', 'Distribute', [['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['space-between', 'Space between']])
          + seg('flex-wrap', 'Wrap', [['nowrap', 'No wrap'], ['wrap', 'Wrap']])
          + '<label class="adv-stack-toggle"><input type="checkbox" class="adv-stack-m"> Stack vertically on mobile</label>'
          + '<small class="adv-stack-note"></small>';
        const gapIn = box.querySelector('.adv-stack-gap'), mob = box.querySelector('.adv-stack-m'), note = box.querySelector('.adv-stack-note');
        const show = () => {
          const el = component.getEl(); if (!el) return;
          const cs = el.ownerDocument.defaultView.getComputedStyle(el);
          const cur = { 'flex-direction': cs.flexDirection.replace('-reverse', ''), 'align-items': cs.alignItems === 'normal' ? 'stretch' : cs.alignItems, 'justify-content': cs.justifyContent === 'normal' ? 'flex-start' : cs.justifyContent, 'flex-wrap': cs.flexWrap, gap: cs.columnGap === 'normal' ? '0px' : cs.columnGap };
          box.querySelectorAll('.adv-seg').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === cur[g.dataset.key])));
          gapIn.value = parseFloat(cur.gap) || 0;
          mob.checked = component.getClasses().includes('maep-stack-m');
          const dev = editor.Devices.getSelected?.()?.id || 'desktop';
          note.textContent = 'Editing for ' + ({ desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile' }[dev] || dev) + '.' + (dev === 'mobile' && mob.checked ? ' "Stack vertically on mobile" is ON, so mobile is always vertical.' : '');
        };
        const apply = obj => { setDeviceStyle(component, obj); setTimeout(show, 30); };
        box.querySelectorAll('.adv-seg').forEach(g => g.addEventListener('click', e => { const b = e.target.closest('button'); if (b) apply({ [g.dataset.key]: b.dataset.v }); }));
        gapIn.addEventListener('input', () => { if (gapIn.value !== '') apply({ gap: gapIn.value + 'px' }); });
        mob.addEventListener('change', () => { mob.checked ? component.addClass('maep-stack-m') : component.removeClass('maep-stack-m'); setTimeout(show, 30); });
        setTimeout(show, 0);
        this.listenTo(editor, 'change:device', () => setTimeout(show, 150));
        return box;
      },
    });
    editor.DomComponents.addType('maep-stack', {
      isComponent: el => el?.classList?.contains?.('maep-stack') ? { type: 'maep-stack' } : false,
      model: { defaults: { name: 'Stack', traits: [{ type: 'maep-stack', name: 'maep-stack', changeProp: true }] } },
    });
    editor.DomComponents.addType('image', { model: { defaults: { traits: [{ type: 'maep-image', name: 'maep-image', changeProp: true }, 'alt'] } } });
    // Editor-only: let the canvas page scroll even though the map app locks scrolling.
    const scrollFix = () => { const doc = editor.Canvas.getDocument(); if (!doc?.head || doc.getElementById('adv-scroll')) return; const st = doc.createElement('style'); st.id = 'adv-scroll'; st.textContent = 'html{overflow-y:auto!important;height:100%!important}body{overflow-y:visible!important;height:auto!important;min-height:100%!important}iframe{pointer-events:none}'; doc.head.appendChild(st);
      // Same fonts as the live site, so the canvas looks like the published page.
      document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis"]').forEach(l => { const c = doc.createElement('link'); c.rel = 'stylesheet'; c.href = l.href; doc.head.appendChild(c); });
      const font = getComputedStyle(document.body).fontFamily; const f = doc.createElement('style'); f.textContent = 'body{font-family:' + font + '}'; doc.head.appendChild(f); };
    editor.on('canvas:frame:load', scrollFix); editor.on('load', scrollFix);
    // Clear names in the hover badge and Layers: Section, Container, Column 1, Column 2 …
    const CLASS_NAMES = [['lb-page', 'Page'], ['lb-row-inner', 'Container'], ['lb-row', 'Section'], ['maep-row', 'Row'], ['maep-stack', 'Stack'], ['lb-feature', 'Feature card'], ['lb-enquiry-card', 'Enquiry form'], ['lb-enquiry', 'Form'], ['lb-button-wrap', 'Button'], ['lb-text', 'Text'], ['lb-image', 'Image'], ['lb-embed', 'Map'], ['lb-video', 'Video'], ['lb-social', 'Social icons'], ['lb-block', 'Block']];
    const nameOf = (c, i) => {
      const cls = c.getClasses ? c.getClasses().map(x => (typeof x === 'string' ? x : x.get?.('name'))) : [];
      if (cls.includes('lb-col') || cls.includes('maep-col')) return 'Column ' + (i + 1);
      const hit = CLASS_NAMES.find(([k]) => cls.includes(k)); if (hit) return hit[1];
      const tag = c.get('tagName');
      if (tag === 'section') return 'Section';
      if (tag === 'div' && /grid/.test(String(c.getStyle?.()?.display || ''))) return 'Grid';
      return '';
    };
    let naming;
    const nameAll = () => { clearTimeout(naming); naming = setTimeout(() => { if (dead) return;
      const walk = comp => {
        let colIndex = 0;
        comp.components().forEach(child => {
          const isCol = (child.getClasses?.() || []).some(x => ['lb-col', 'maep-col'].includes(typeof x === 'string' ? x : x.get?.('name')));
          const auto = nameOf(child, isCol ? colIndex++ : 0);
          if (auto && (!child.get('name') || child.get('maepAutoName'))) { if (child.get('name') !== auto) child.set({ name: auto, maepAutoName: true }, { silent: true }); }
          walk(child);
        });
      };
      walk(editor.getWrapper());
      editor.LayerManager?.render?.();
    }, 120); };
    editor.on('load', () => {
      const css = editor.getCss() || '';
      if (!css.includes('.maep-row')) editor.addStyle(ROW_CSS);
      else {
        // Pages made before the column fix: drop the fixed 60px height and stack columns safely on mobile.
        const colRule = editor.Css.getRule('.maep-col');
        if (colRule && colRule.getStyle()['min-height'] === '60px') { const st = { ...colRule.getStyle() }; delete st['min-height']; colRule.setStyle(st); }
        if (!editor.Css.getRule('.maep-col:empty')) editor.addStyle('.maep-col:empty{min-height:60px}');
        if (!css.includes('flex:0 0 auto')) editor.addStyle('@media(max-width:760px){.maep-col{width:100%;flex:0 0 auto!important}}');
      }
      // Mobile H1: the old forced "34px !important" blocked any mobile font size. Keep 34px as the
      // default for each big title, but as a normal mobile style that can be changed.
      editor.Css.getRules().forEach(r => {
        const sel = r.selectorsToString?.() || '';
        const fs = r.getStyle()['font-size'];
        if (/h1\.lb-title/.test(sel) && /important/.test(String(fs || ''))) {
          const st = { ...r.getStyle() }; st['font-size'] = '34px'; r.setStyle(st);
        }
      });
      editor.getWrapper().find('h1').forEach(h => {
        if (!h.getClasses().includes('lb-title')) return;
        const id = h.getId(); const desk = editor.Css.getRule('#' + id)?.getStyle()['font-size'] || h.getStyle()['font-size'];
        const mq = { atRuleType: 'media', atRuleParams: '(max-width: 760px)' };
        if (desk && !editor.Css.getRule('#' + id, mq)?.getStyle()['font-size']) {
          const r = editor.Css.setRule('#' + id, { ...(editor.Css.getRule('#' + id, mq)?.getStyle() || {}), 'font-size': '34px' }, mq);
          r && r.set?.('maepMigrated', true);
        }
      });
      if (!css.includes('.maep-stack-m')) editor.addStyle(STACK_CSS);
      if (!css.includes('.maep-tab-panel')) editor.addStyle(WIDGET_CSS);
      else if (!css.includes('.maep-per-2')) editor.addStyle(PER_CSS);
      if (!css.includes('.maep-list')) editor.addStyle(LIST_CSS);
      if (!css.includes('.maep-bi')) editor.addStyle(BTN_ICON_CSS);
      if (!css.includes('.maep-menu-list')) editor.addStyle(MENU_CSS);
      else editor.Css.getRules().forEach(r => { // menus made before: a little more space around each item
        if (/^\.maep-mi\s*>\s*a$/.test(r.selectorsToString?.() || '') && r.getStyle()['padding-left'] === '4px') r.setStyle({ ...r.getStyle(), 'padding-left': '10px', 'padding-right': '10px' });
      });
      if (!css.includes('--tab-active-bg')) editor.addStyle(TAB_VAR_CSS);
      if (!css.includes('.maep-gal-item')) editor.addStyle(GALLERY_CSS);
      if (!css.includes('.maep-video-grid')) editor.addStyle(VIDEO_GRID_CSS);
      nameAll();
    });
    editor.on('component:add', nameAll); editor.on('component:remove', nameAll); editor.on('sorter:drag:end', nameAll);
    let unwire = () => {};
    editor.on('canvas:frame:load', () => { unwire(); unwire = wireWidgets(editor.Canvas.getDocument()?.body); });
    // Elementor-style "Add Section" box after the last section of the page (editor only, never saved).
    const SECTION_LAYOUTS = [['1', [1]], ['2', [1, 1]], ['3', [1, 1, 1]], ['4', [1, 1, 1, 1]], ['1 : 2', [1, 2]], ['2 : 1', [2, 1]], ['1 : 2 : 1', [1, 2, 1]], ['Empty', []]];
    const ADD_CSS = `#maep-add-section{margin:28px auto 40px;max-width:1120px;width:calc(100% - 48px);box-sizing:border-box;border:2px dashed #94a3b8;border-radius:16px;padding:26px 16px;text-align:center;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:rgba(248,250,252,.85);color:#334155;cursor:pointer;transition:border-color .2s,background .2s}
#maep-add-section:hover{border-color:#183a61;background:#f1f5ff}
#maep-add-section .mas-plus{width:46px;height:46px;border-radius:50%;margin:0 auto 8px;display:flex;align-items:center;justify-content:center;font-size:28px;line-height:1;color:#fff;background:linear-gradient(165deg,#102744,#183a61 58%,#102a49);box-shadow:0 6px 16px rgba(16,39,68,.25)}
#maep-add-section .mas-title{font-size:14px;font-weight:800;color:#102744}
#maep-add-section .mas-hint{font-size:12px;color:#64748b;margin-top:2px}
#maep-add-section .mas-grid{display:none;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;max-width:640px;margin:14px auto 0}
#maep-add-section.open .mas-grid{display:grid}
#maep-add-section.open .mas-hint{display:none}
#maep-add-section .mas-opt{border:1px solid #cbd5e1;border-radius:10px;background:#fff;padding:8px;cursor:pointer;font:inherit;font-size:11px;font-weight:700;color:#334155}
#maep-add-section .mas-opt:hover{border-color:#183a61;box-shadow:0 4px 12px rgba(16,39,68,.15)}
#maep-add-section .mas-cols{display:flex;gap:3px;height:26px;margin-bottom:6px}
#maep-add-section .mas-cols i{background:#183a61;border-radius:3px;opacity:.85}
#maep-add-section .mas-cols.empty{border:1px dashed #94a3b8;border-radius:3px}
#maep-add-section .mas-close{display:none;margin:12px auto 0;border:0;background:none;color:#64748b;font:inherit;font-size:12px;cursor:pointer;text-decoration:underline}
#maep-add-section.open .mas-close{display:block}
@media(max-width:760px){#maep-add-section .mas-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
    let addBoxObs = null;
    const pageRoot = () => {
      const w = editor.getWrapper(); const kids = w.components();
      const only = kids.length === 1 ? kids.at(0) : null;
      return only && (String(only.get('tagName')).toLowerCase() === 'main' || only.getClasses().includes('lb-page')) ? only : w;
    };
    const addSection = ws => {
      const inner = ws.length ? row(ws) : '';
      const html = `<section data-gjs-name="Section" style="padding:48px 24px"><div data-gjs-name="Container" style="max-width:1120px;margin:0 auto;min-height:80px">${inner}</div></section>`;
      const um = editor.UndoManager; um?.start?.();
      // New section goes after the last section; a page footer stays at the bottom.
      const root = pageRoot(), list = root.components(), last = list.at(list.length - 1);
      const beforeFooter = last && (String(last.get('tagName')).toLowerCase() === 'footer' || last.getClasses().some(c => /footer/i.test(c)));
      let added; try { added = root.append(html, beforeFooter ? { at: list.length - 1 } : {}); } finally { um?.stop?.(); }
      const sec = [].concat(added)[0]; if (!sec) return;
      const firstCol = sec.find('.maep-col')[0] || sec.components().at(0) || sec;
      editor.select(firstCol);
      setTimeout(() => { setTab('contents'); setSub('blocks'); sec.getEl?.()?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); }, 60);
    };
    const mountAddBox = () => {
      if (dead) return;
      const doc = editor.Canvas.getDocument(); const body = doc?.body; if (!body) return;
      if (!doc.getElementById('maep-add-section-css')) { const st = doc.createElement('style'); st.id = 'maep-add-section-css'; st.textContent = ADD_CSS; doc.head.appendChild(st); }
      let box = doc.getElementById('maep-add-section');
      if (!box) {
        box = doc.createElement('div'); box.id = 'maep-add-section';
        box.innerHTML = '<div class="mas-plus">+</div><div class="mas-title">Add Section</div><div class="mas-hint">Click to choose a layout</div><div class="mas-grid">'
          + SECTION_LAYOUTS.map(([l, ws], k) => '<button type="button" class="mas-opt" data-k="' + k + '"><div class="mas-cols' + (ws.length ? '' : ' empty') + '">' + ws.map(w => '<i style="flex:' + w + '"></i>').join('') + '</div>' + (ws.length ? l + (ws.length === 1 ? ' column' : ' columns') : 'Empty section') + '</button>').join('')
          + '</div><button type="button" class="mas-close">Cancel</button>';
        // Keep pointer events away from the editor (it would select the page); handle the click here.
        ['mousedown', 'mouseup', 'mouseover', 'mousemove', 'dblclick', 'pointerdown'].forEach(t => box.addEventListener(t, e => e.stopPropagation()));
        box.addEventListener('click', e => {
          e.stopPropagation(); e.preventDefault();
          const opt = e.target.closest('.mas-opt');
          if (opt) { box.classList.remove('open'); addSection(SECTION_LAYOUTS[Number(opt.dataset.k)][1]); return; }
          if (e.target.closest('.mas-close')) { box.classList.remove('open'); return; }
          box.classList.add('open');
        });
      }
      const keepLast = () => {
        let n = box.nextElementSibling;
        while (n && (n.tagName === 'STYLE' || n.tagName === 'SCRIPT' || n.tagName === 'LINK')) n = n.nextElementSibling;
        if (n || box.parentNode !== body) body.appendChild(box);
      };
      keepLast();
      addBoxObs?.disconnect(); addBoxObs = new MutationObserver(keepLast); addBoxObs.observe(body, { childList: true });
      box.style.display = editor.Commands.isActive('preview') ? 'none' : '';
    };
    editor.on('canvas:frame:load', () => setTimeout(mountAddBox, 50)); editor.on('load', () => setTimeout(mountAddBox, 100));

    let timer;
    const emit = () => { clearTimeout(timer); timer = setTimeout(() => !dead && onChange({ project: editor.getProjectData(), html: editor.getHtml(), css: editor.getCss() }), 400); };
    editor.on('update', emit);
    // Pressing Save & publish right after an edit: hand over the latest page first (no 0.4 s gap).
    const flushOnSave = e => { if (dead || !e.target.closest?.('.ll-save')) return; clearTimeout(timer); onChange({ project: editor.getProjectData(), html: editor.getHtml(), css: editor.getCss() }); };
    document.addEventListener('pointerdown', flushOnSave, true);
    editor.on('load', () => { if (start) emit(); });
    // Hover look for buttons and links: Styling → "Hover (mouse over)" edits the :hover style of the
    // selected element (per device). While it is on, the page shows the hover look so you can see it.
    const isLinkish = c => { const t = String(c?.get?.('tagName') || '').toLowerCase(); return t === 'a' || t === 'button' || c?.get?.('type') === 'link'; };
    const hoverPreview = () => {
      const doc = editor.Canvas.getDocument(); if (!doc?.head) return;
      let st = doc.getElementById('maep-hover-preview');
      if (!st) { st = doc.createElement('style'); st.id = 'maep-hover-preview'; doc.head.appendChild(st); }
      const c = editor.getSelected();
      if (editor.Selectors.getState() !== 'hover' || !c) { st.textContent = ''; return; }
      st.textContent = editor.Css.getRules('#' + c.getId()).filter(r => r.get('state') === 'hover').map(r => r.toCSS().replace(/:hover/g, '')).join('\n');
    };
    let hpT; const hoverPreviewSoon = () => { clearTimeout(hpT); hpT = setTimeout(() => !dead && hoverPreview(), 30); };
    editor.on('component:styleUpdate style:property:update component:update undo redo change:device', hoverPreviewSoon);
    actionsRef.current.setHover = on => {
      const c = editor.getSelected(); if (!c) return;
      if (on) {
        // Smooth change between normal and hover.
        const base = editor.Css.getRule('#' + c.getId());
        if (!(base?.getStyle()?.transition || c.getStyle()?.transition)) editor.Css.setRule('#' + c.getId(), { ...(base?.getStyle() || {}), transition: 'all .2s ease' });
      }
      editor.Selectors.setState(on ? 'hover' : '');
      setHoverMode(on); hoverPreviewSoon();
    };
    editor.on('component:selected', comp => {
      setSelected(true);
      if (editor.Selectors.getState()) editor.Selectors.setState('');
      setHoverMode(false); setLinkSel(isLinkish(comp)); hoverPreviewSoon();
      // Clicking a column (or a tab's content area) opens Contents → Blocks, ready to click a module into it.
      const cls = comp?.getClasses?.() || [];
      const isHolder = cls.includes('maep-col') || cls.includes('lb-col') || cls.includes('maep-tab-panel');
      if (isHolder) { setTab('contents'); setSub('blocks'); } else setTab('styling');
      // Clicking a tab button in the editor shows that tab's content, so each tab can be edited.
      const has = (c, k) => (c?.getClasses?.() || []).includes(k);
      const tabBtn = has(comp, 'maep-tab') ? comp : has(comp?.parent?.(), 'maep-tab') ? comp.parent() : null;
      if (tabBtn) {
        const list = tabBtn.parent(), box = list?.parent();
        const tabs = list ? list.components().filter(c => has(c, 'maep-tab')) : [];
        const panels = box?.components().find(c => has(c, 'maep-tab-panels'))?.components().filter(c => has(c, 'maep-tab-panel')) || [];
        const i = tabs.indexOf(tabBtn);
        tabs.forEach((t, k) => (k === i ? t.addClass('is-active') : t.removeClass('is-active')));
        panels.forEach((p, k) => (k === i ? p.addClass('is-active') : p.removeClass('is-active')));
      }
    });
    editor.on('component:deselected', () => { setSelected(Boolean(editor.getSelected())); if (!editor.getSelected()) { if (editor.Selectors.getState()) editor.Selectors.setState(''); setHoverMode(false); setLinkSel(false); hoverPreviewSoon(); } });
    // On a narrow screen (or browser zoom) the desktop canvas can be under 760 px, which would
    // switch the page to its mobile layout. In Desktop view keep the desktop columns.
    const keepDesktop = () => {
      if (dead) return;
      const doc = editor.Canvas.getDocument(); if (!doc?.head) return;
      let st = doc.getElementById('adv-desktop');
      if (!st) { st = doc.createElement('style'); st.id = 'adv-desktop'; doc.head.appendChild(st); }
      const mobile = /mobile/i.test(String(editor.getDevice()));
      // Not needed any more: each device is laid out at its real width (see fitDesktop). Kept empty
      // so it never overrides the flex direction the user picks.
      void mobile; st.textContent = '';
    };
    editor.on('canvas:frame:load', keepDesktop); editor.on('load', keepDesktop); editor.on('change:device', () => setTimeout(keepDesktop, 50));
    // Desktop view: always lay the page out at a real desktop width (1200 px) and scale it to fit,
    // so desktop styles (font size, spacing…) show exactly as on a computer, even on a small screen.
    // Tablet/Mobile: same idea at 820 px / 390 px when the canvas is narrower than that.
    const SIZE = { desktop: 1200, tablet: 820, mobile: 390 }, NATURAL = { desktop: '', tablet: '820px', mobile: '390px' };
    let fitT;
    const fitDesktop = () => {
      if (dead) return;
      const box = canvasRef.current; if (!box) return;
      const dev = editor.Devices.getSelected?.() || editor.Devices.get('desktop'), C = editor.Canvas;
      const id = dev?.id || 'desktop', target = SIZE[id] || 1200;
      const avail = box.clientWidth - 8, availH = box.clientHeight;
      if (avail >= target) {
        if (dev && (dev.get('width') !== NATURAL[id] || dev.get('height'))) dev.set({ width: NATURAL[id], height: '' });
        if (C.getZoom() !== 100) C.setZoom(100);
        C.setCoords(0, 0);
        return;
      }
      const z = Math.floor(avail / target * 1000) / 10;
      dev?.set({ width: target + 'px', height: Math.ceil(availH / (z / 100)) + 'px' });
      C.setZoom(z); C.setCoords(0, 0);
      clearTimeout(fitT);
      fitT = setTimeout(() => {
        if (dead) return;
        const cv = box.querySelector('.gjs-cv-canvas')?.getBoundingClientRect(), fr = box.querySelector('.gjs-frame')?.getBoundingClientRect();
        if (cv && fr) C.setCoords(Math.round(cv.x - fr.x + 4), Math.round(cv.y - fr.y));
        editor.refresh();
      }, 80);
    };
    const ro = new ResizeObserver(() => fitDesktop()); if (canvasRef.current) ro.observe(canvasRef.current);
    editor.on('load', () => setTimeout(fitDesktop, 50)); editor.on('change:device', () => setTimeout(fitDesktop, 60));
    return () => { dead = true; document.removeEventListener('pointerdown', flushOnSave, true); document.removeEventListener('keydown', onKey); unhookFrame(); document.removeEventListener('copy', onCopyEvent); clearTimeout(toastT.current); addBoxObs?.disconnect(); unmountContent(); tbObs?.disconnect(); clearTimeout(fitT); ro.disconnect(); clearTimeout(liveT); typing = null; panelEl?.removeEventListener('input', onLive); panelEl?.removeEventListener('keydown', onLiveKey); ['pointerdown', 'mousedown', 'click'].forEach(t => panelEl?.removeEventListener(t, onSwatch, true)); nativeInput.remove(); clearTimeout(colorT); unwire(); clearTimeout(timer); clearTimeout(naming); editor.destroy(); edRef.current = null; };
  }, []);

  const ed = () => edRef.current;
  const setDev = d => { setDevice(d); ed()?.setDevice({ desktop: 'Desktop', tablet: 'Tablet', mobile: 'Mobile' }[d]); };
  const togglePreview = () => { const e = ed(); if (!e) return; if (preview) e.stopCommand('preview'); else e.runCommand('preview'); const box = e.Canvas.getDocument()?.getElementById('maep-add-section'); if (box) box.style.display = preview ? '' : 'none'; setPreview(!preview); };

  return <div className="lbe adv">
    <div className="lbe-top">
      <div className="lbe-tools">
        <button type="button" onClick={() => actionsRef.current.undoN?.(1)} title="Undo (Ctrl+Z)">↶</button>
        <button type="button" onClick={() => actionsRef.current.redoN?.(1)} title="Redo (Ctrl+Y)">↷</button>
        <button type="button" className="adv-deep" onClick={() => actionsRef.current.undoN?.(10)} title="Deep undo – 10 steps back (Ctrl+Shift+Z)">↶↶</button>
        <button type="button" className="adv-deep" onClick={() => actionsRef.current.redoN?.(10)} title="Deep redo – 10 steps forward (Ctrl+Shift+Y)">↷↷</button>
        <span className="lbe-sep" />
        <button type="button" className={device === 'desktop' ? 'on' : ''} onClick={() => setDev('desktop')}>🖥 Desktop</button>
        <button type="button" className={device === 'tablet' ? 'on' : ''} onClick={() => setDev('tablet')}>▭ Tablet</button>
        <button type="button" className={device === 'mobile' ? 'on' : ''} onClick={() => setDev('mobile')}>📱 Mobile</button>
        <span className="lbe-sep" />
        <button type="button" className={preview ? 'on' : ''} onClick={togglePreview}>👁 {preview ? 'Back to edit' : 'Preview'}</button>
      </div>
      {toast && <span className="adv-toast" role="status">{toast}</span>}
      <a href={publicPath} target="_blank" rel="noreferrer" className="lbe-live">Open live page ↗</a>
    </div>
    <div className={'lbe-body' + (preview ? ' is-preview' : '')}>
      <div className="lbe-stage adv-stage"><div ref={canvasRef} className="adv-canvas" /></div>
      <aside className="lbe-panel" style={preview ? { display: 'none' } : undefined}>
        <div className="lbe-tabs"><button type="button" className={tab === 'contents' ? 'on' : ''} onClick={() => setTab('contents')}>Contents</button><button type="button" className={tab === 'styling' ? 'on' : ''} onClick={() => setTab('styling')}>Styling</button></div>
        <div className="lbe-panel-body" style={tab === 'contents' ? undefined : { display: 'none' }}>
          <div className="lbe-subtabs adv-sub2">{[['blocks', 'Blocks'], ['layers', 'Layers']].map(([k, l]) => <button type="button" key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}</button>)}</div>
          <p className="lbe-hint" style={sub === 'blocks' ? undefined : { display: 'none' }}>Drag a block onto the page. Double-click text to type. Click an image, then use Upload image on the right.</p>
          <div ref={blocksRef} className="adv-blocks" style={sub === 'blocks' ? undefined : { display: 'none' }} />
          <div ref={layersRef} className="adv-layers" style={sub === 'layers' ? undefined : { display: 'none' }} />
        </div>
        <div className="lbe-panel-body" style={tab === 'styling' ? undefined : { display: 'none' }}>
          {!selected && <p className="lbe-hint">Click any element on the page to style it: colours, fonts, spacing, size, borders, background and layout.</p>}
          <div ref={contentRef} className="adv-content" />
          <div className="adv-state" style={selected && linkSel ? undefined : { display: 'none' }}>
            <div className="adv-state-label">Style for</div>
            <div className="adv-state-seg" role="tablist">
              <button type="button" role="tab" aria-selected={!hoverMode} className={hoverMode ? '' : 'on'} onClick={() => actionsRef.current.setHover?.(false)}>Normal</button>
              <button type="button" role="tab" aria-selected={hoverMode} className={hoverMode ? 'on' : ''} onClick={() => actionsRef.current.setHover?.(true)}>Hover</button>
            </div>
            {hoverMode && <p className="adv-state-hint">Editing the look when the mouse is on it. Computers only, phones show Normal.</p>}
          </div>
          <div className="adv-device-note" style={selected ? undefined : { display: 'none' }}>Styles you set now apply to <b>{{ desktop: 'Desktop (all screens)', tablet: 'Tablet (≤ 992 px)', mobile: 'Mobile (≤ 760 px)' }[device]}</b>. Switch Desktop / Tablet / Mobile above to style each one.</div>
          <div className="adv-label" style={selected ? undefined : { display: 'none' }}>Settings</div>
          <div ref={traitsRef} className="adv-traits" />
          <div ref={stylesRef} className="adv-styles" />
        </div>
      </aside>
    </div>
  </div>;
}
