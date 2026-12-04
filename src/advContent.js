import { galleryItemHtml, galleryHtml, ytId, videoGridHtml, videoTagHtml } from './maepGallery.js';

// Right-side "Content" panel for the Advanced editor.
// For the selected element it finds the module it belongs to (accordion, tabs, carousel, card,
// button, map, form …) and shows the fields that module needs: every text, links, images,
// numbers, and add / remove / reorder for repeating items.

const TEXT_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'summary', 'button', 'a', 'span', 'b', 'strong', 'small', 'em', 'label', 'blockquote', 'figcaption', 'td', 'th', 'option'];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cls = c => (c?.getClasses?.() || []).map(x => (typeof x === 'string' ? x : x.get?.('name')));
const has = (c, k) => cls(c).includes(k);
const tag = c => String(c?.get?.('tagName') || '').toLowerCase();
const attr = (c, k) => c?.getAttributes?.()[k];
const kids = c => (c?.components?.() ? c.components().models.slice() : []);
const find = (c, pred) => { const out = []; const walk = x => kids(x).forEach(k => { if (pred(k)) out.push(k); walk(k); }); walk(c); return out; };
const first = (c, pred) => find(c, pred)[0];
const digits = s => String(s || '').replace(/\D/g, '');

// What kind of module a component is ('' = none).
function kindOf(c) {
  if (!c || !c.get) return '';
  const m = attr(c, 'data-maep');
  if (m) return m;
  if (has(c, 'maep-acc')) return 'accordion';
  if (has(c, 'maep-tabs')) return 'tabs';
  if (has(c, 'maep-carousel')) return has(c, 'maep-slider') ? 'slider' : 'carousel';
  if (has(c, 'maep-card')) return 'card';
  if (has(c, 'maep-stack')) return 'stack';
  if (has(c, 'lb-enquiry-card') || (tag(c) === 'form' && attr(c, 'data-maep-enquiry') != null)) return 'enquiry';
  if (has(c, 'lb-social')) return 'social';
  if (has(c, 'lb-feature')) return 'feature';
  const t = tag(c), type = c.get('type');
  if (type === 'video') return 'video';
  if (type === 'image') return 'image';
  if (t === 'iframe') return /maps\.google|google\.com\/maps/.test(attr(c, 'src') || '') ? 'location' : 'plotmap';
  if (t === 'a') { const h = attr(c, 'href') || ''; return /wa\.me|whatsapp/i.test(h) ? 'whatsapp' : /^tel:/i.test(h) ? 'call' : 'button'; }
  if (t === 'button' && !has(c, 'maep-tab') && !has(c, 'maep-nav')) return 'button';
  if (t === 'hr') return 'divider';
  if (t === 'ul' || t === 'ol') return 'list';
  if (/^h[1-6]$/.test(t)) return 'heading';
  if (t === 'p' || (type === 'text' && t !== 'div')) return 'text';
  if (t === 'div' && !kids(c).length && /height/.test(JSON.stringify(c.getStyle?.() || {}))) return 'spacer';
  return '';
}
const ICONS = ['✓', '✔', '•', '★', '➜', '›', '◆', '✦', '♥', '☎', '✉', '📍', '🏠', '🌳', '🚗', '💧', '⚡', '🛣️', '🏫', '🏥', '🛕', '🛒', '🔒', '💰', '📄', '🌿', '☀️', '🏡'];
const cssStr = v => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
const fromCssStr = v => String(v || '').trim().replace(/^['"]|['"]$/g, '').replace(/\\([0-9a-f]{2,6})\s?/gi, (m, hx) => String.fromCodePoint(parseInt(hx, 16)));
const TITLES = { accordion: 'Accordion', tabs: 'Tabs', carousel: 'Carousel', slider: 'Card slider', card: 'Advance card', stack: 'Stack', enquiry: 'Enquiry form', social: 'Social icons', video: 'Video', image: 'Image', location: 'Location map', plotmap: 'Plot map', whatsapp: 'WhatsApp button', call: 'Call button', button: 'Button / link', divider: 'Divider', list: 'List', heading: 'Title', text: 'Text', spacer: 'Spacer', gallery: 'Gallery', videos: 'Video grid', price: 'Price card', feature: 'Feature card', amenities: 'Amenities' };
// Big modules win over small ones: clicking the question of an accordion edits the accordion.
const OUTER = ['accordion', 'tabs', 'carousel', 'slider', 'card', 'enquiry', 'gallery', 'videos', 'price', 'feature', 'amenities', 'social'];

function moduleOf(sel) {
  const chain = [sel, ...(sel.parents?.() || [])];
  let outer = chain.find(c => OUTER.includes(kindOf(c))) || chain.find(c => kindOf(c) === 'list');
  // A card inside a slider is edited from the slider (slides, images, texts in one place).
  if (outer && kindOf(outer) === 'card') outer = chain.find(c => ['slider', 'carousel'].includes(kindOf(c))) || outer;
  // Modules placed inside a tab (video, image, map, list, button, another accordion …) get their own editor.
  if (outer && kindOf(outer) === 'tabs') {
    const pi = chain.findIndex(c => has(c, 'maep-tab-panel'));
    if (pi > 0) { const inner = chain.slice(0, pi).reverse().find(c => kindOf(c) && !['stack', 'text', 'heading'].includes(kindOf(c))); if (inner) return inner; }
  }
  if (outer) return outer;
  return chain.find(c => kindOf(c) && kindOf(c) !== 'stack') || null;
}

// A text the user can edit: a text element whose children are only text / <br>, or a bare text node.
function textItems(root, limit = 60) {
  const out = [];
  const isLeafText = c => {
    const t = tag(c), type = c.get('type');
    if (!(type === 'text' || type === 'link' || TEXT_TAGS.includes(t))) return false;
    const ks = kids(c);
    return ks.length === 0 ? Boolean((c.getEl?.()?.textContent || c.get('content') || '').trim()) : ks.every(k => k.get('type') === 'textnode' || tag(k) === 'br');
  };
  const walk = c => {
    if (out.length >= limit) return;
    if (c !== root && kindOf(c) === 'image') return;
    if (isLeafText(c)) { out.push({ comp: c, mode: 'text' }); return; }
    if (c.get('type') === 'textnode') { if (String(c.get('content') || '').trim()) out.push({ comp: c, mode: 'node' }); return; }
    if (['select', 'script', 'style', 'iframe', 'svg'].includes(tag(c))) return;
    kids(c).forEach(walk);
  };
  walk(root);
  return out;
}
const readText = it => {
  if (it.mode === 'node') return String(it.comp.get('content') || '');
  const el = it.comp.getEl?.();
  if (el) { const cl = el.cloneNode(true); cl.querySelectorAll('br').forEach(b => b.replaceWith('\n')); return cl.textContent; }
  return String(it.comp.get('content') || '');
};
const writeText = (it, v) => {
  if (it.mode === 'node') { it.comp.set('content', v); it.comp.parent()?.view?.render?.(); return; }
  it.comp.components(esc(v).replace(/\n/g, '<br>'));
};
const labelOf = c => {
  const n = c.get('name');
  if (n && !c.get('maepAutoName')) return n;
  const t = tag(c);
  return ({ h1: 'Heading', h2: 'Heading', h3: 'Heading', h4: 'Heading', p: 'Text', li: 'List item', summary: 'Question', button: 'Button text', a: 'Link / button text', label: 'Field label', b: 'Bold text', strong: 'Bold text', small: 'Small text', span: 'Text', option: 'Option' })[t] || n || 'Text';
};

// ---------- tiny DOM helpers ----------
function h(tagName, props = {}, ...children) {
  const el = document.createElement(tagName);
  Object.entries(props).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = v; else el.setAttribute(k, v === true ? '' : v);
  });
  children.flat().forEach(ch => ch != null && el.append(ch.nodeType ? ch : document.createTextNode(String(ch))));
  return el;
}
const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export function mountContentPanel(editor, host, { upload, ctx = {} } = {}) {
  if (!host) return () => {};
  let current = null, collapsed = false;
  const um = editor.UndoManager;

  const field = (label, value, onChange, { multiline = false, type = 'text', placeholder = '' } = {}) => {
    const live = debounce(v => onChange(v), 220);
    const input = multiline
      ? h('textarea', { rows: Math.min(6, Math.max(2, String(value).split('\n').length + 1)), placeholder, onInput: e => live(e.target.value) })
      : h('input', { type, placeholder, onInput: e => live(e.target.value) });
    input.value = value ?? '';
    return h('label', { class: 'acp-field' }, h('span', {}, label), input);
  };
  const check = (label, value, onChange) => h('label', { class: 'acp-check' }, h('input', { type: 'checkbox', checked: Boolean(value), onChange: e => onChange(e.target.checked) }), label);
  const select = (label, value, options, onChange) => {
    const s = h('select', { onChange: e => onChange(e.target.value) }, options.map(([v, t]) => h('option', { value: v }, t)));
    s.value = value; return h('label', { class: 'acp-field' }, h('span', {}, label), s);
  };
  const btn = (text, onClick, extra = '') => h('button', { type: 'button', class: 'acp-btn ' + extra, onClick }, text);
  const section = (title, ...body) => h('div', { class: 'acp-sec' }, title ? h('div', { class: 'acp-sec-title' }, title) : null, ...body);

  // Pick a symbol / emoji, or type any.
  const iconPicker = (cur, onPick) => {
    const custom = h('input', { type: 'text', placeholder: 'or type / paste any symbol or emoji', onInput: debounce(e => { const v = e.target.value.trim(); if (v) onPick(v); }, 250) });
    if (!ICONS.includes(cur)) custom.value = cur || '';
    return h('div', { class: 'acp-icons' }, h('span', { class: 'acp-lbl' }, 'Icon'),
      h('div', { class: 'acp-icon-grid' }, ...ICONS.map(ic => btn(ic, () => { onPick(ic); render(); }, 'acp-ico' + (ic === cur ? ' on' : '')))), custom);
  };
  // List look: bullets or numbers, icon, colours, size, spacing, columns.
  const listStyle = L => {
    const st = L.getStyle?.() || {};
    const ord = ['decimal', 'zero', 'alpha', 'roman'].find(k => has(L, 'maep-ord-' + k));
    const icon = fromCssStr(st['--li-icon']) || '✓';
    const shape = has(L, 'maep-ico-circle') ? 'circle' : has(L, 'maep-ico-square') ? 'square' : 'plain';
    const ensure = () => { if (!has(L, 'maep-list')) L.addClass('maep-list'); };
    const setOrd = v => run(() => { ensure(); L.removeClass(['maep-ord', 'maep-ord-decimal', 'maep-ord-zero', 'maep-ord-alpha', 'maep-ord-roman']); if (v !== 'none') L.addClass(['maep-ord', 'maep-ord-' + v]); });
    const sty = obj => { ensure(); L.addStyle(obj); };
    return section('List style',
      h('div', { class: 'acp-seg' }, btn('• Unordered (icons)', () => setOrd('none'), ord ? '' : 'on'), btn('1. Ordered (numbers)', () => setOrd(ord || 'decimal'), ord ? 'on' : '')),
      ord ? select('Number style', ord, [['decimal', '1. 2. 3.'], ['zero', '01 02 03'], ['alpha', 'a) b) c)'], ['roman', 'I. II. III.']], v => setOrd(v))
        : iconPicker(icon, ic => sty({ '--li-icon': cssStr(ic) })),
      h('div', { class: 'acp-grid2' },
        field(ord ? 'Number colour' : 'Icon colour', st['--li-color'] || '#c9a14a', v => sty({ '--li-color': v }), { type: 'color' }),
        field(ord ? 'Number size (px)' : 'Icon size (px)', parseInt(st['--li-size']) || 16, v => sty({ '--li-size': (Number(v) || 16) + 'px' }), { type: 'number' }),
        select('Icon background', shape, [['plain', 'None'], ['circle', 'Circle'], ['square', 'Rounded square']], v => run(() => { ensure(); L.removeClass(['maep-ico-circle', 'maep-ico-square']); if (v !== 'plain') L.addClass('maep-ico-' + v); })),
        shape !== 'plain' ? field('Background colour', st['--li-bg'] || '#f3ead2', v => sty({ '--li-bg': v }), { type: 'color' }) : null,
        field('Gap between items (px)', parseInt(st['--li-gap']) || 10, v => sty({ '--li-gap': (Number(v) || 0) + 'px' }), { type: 'number' }),
        field('Icon to text space (px)', parseInt(st['--li-space']) || 10, v => sty({ '--li-space': (Number(v) || 0) + 'px' }), { type: 'number' }),
        select('Columns (computer)', String(st['--li-cols'] || '1'), [['1', '1'], ['2', '2'], ['3', '3']], v => sty({ '--li-cols': v }))),
      has(L, 'maep-list') ? null : h('p', { class: 'acp-hint' }, 'Changing any option switches this list to the icon style.'));
  };
  // Upload any file (video here) and hand back its public link.
  const fileButton = (label, accept, onUrl) => {
    const msg = h('small', { class: 'acp-msg' });
    const file = h('input', { type: 'file', accept, hidden: true, onChange: async e => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      if (!upload) { msg.textContent = 'Upload is not available here.'; return; }
      if (f.size > 50 * 1024 * 1024) { msg.textContent = 'Video must be under 50 MB. For long videos use a YouTube link.'; return; }
      msg.textContent = 'Uploading… ' + Math.round(f.size / 1048576) + ' MB';
      try { const u = await upload(f); msg.textContent = 'Uploaded ✓'; onUrl(u); } catch (err) { msg.textContent = err.message || 'Upload failed'; }
    } });
    return h('div', { class: 'acp-img' }, h('label', { class: 'acp-upload' }, label, file), msg);
  };
  // Pick or drop many files; uploads 3 at a time with progress, then hands back [{ type, src }].
  const bulkZone = ({ title, label, accept, hint, onDone }) => {
    const msg = h('small', { class: 'acp-msg' });
    const go = async files => {
      const okType = new RegExp('^(' + accept.split(',').map(x => x.trim().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|') + ')$');
      files = [...files].filter(f => okType.test(f.type));
      if (!files.length) { msg.textContent = 'Choose files of this type: ' + accept.replace(/(image|video)\//g, '').toUpperCase(); return; }
      if (!upload) { msg.textContent = 'Upload is not available here.'; return; }
      const done = [], failed = [];
      let next = 0, finished = 0;
      const one = async () => {
        while (next < files.length) {
          const k = next++, f = files[k], isVid = f.type.startsWith('video/');
          if (f.size > (isVid ? 50 : 8) * 1048576) { failed.push(f.name + ' (too big)'); finished++; continue; }
          try { done[k] = { type: isVid ? 'video' : 'image', src: await upload(f) }; } catch { failed.push(f.name); }
          finished++;
          msg.textContent = 'Uploading ' + finished + ' / ' + files.length + '…';
        }
      };
      msg.textContent = 'Uploading 0 / ' + files.length + '…';
      await Promise.all([one(), one(), one()]);
      const ok = done.filter(Boolean);
      if (ok.length) onDone(ok);
      setTimeout(() => { const m = host.querySelector('.acp-bulk .acp-msg'); if (m) m.textContent = ok.length + ' added' + (failed.length ? ' · not uploaded: ' + failed.join(', ') : ' ✓'); }, 80);
    };
    const input = h('input', { type: 'file', multiple: true, accept, hidden: true, onChange: e => { const fl = e.target.files; go(fl); e.target.value = ''; } });
    const zone = h('label', { class: 'acp-drop' }, h('b', {}, label), h('span', {}, 'Select many files, or drag & drop them here'), input);
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('over'));
    zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('over'); go(e.dataTransfer.files); });
    return section(title, h('div', { class: 'acp-bulk' }, zone, msg), hint ? h('p', { class: 'acp-hint' }, hint) : null);
  };
  const imageField = (label, getSrc, setSrc) => {
    const src = getSrc() || '';
    const real = /^(https?:|\/|data:image\/(png|jpe?g|webp|gif))/i.test(src);
    const img = h('img', { alt: '', src: real ? src : null });
    const msg = h('small', { class: 'acp-msg' });
    const url = h('input', { type: 'text', placeholder: 'or paste image link (https://…)', onChange: e => { const v = e.target.value.trim(); if (v) { setSrc(v); img.src = v; } } });
    url.value = /^(https?:|\/)/i.test(src) ? src : '';
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onChange: async e => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      if (!upload) { msg.textContent = 'Upload is not available here.'; return; }
      msg.textContent = 'Uploading…';
      try { const u = await upload(f); setSrc(u); img.src = u; url.value = u; editor.AssetManager.add({ src: u }); msg.textContent = 'Uploaded ✓'; } catch (err) { msg.textContent = err.message || 'Upload failed'; }
    } });
    return h('div', { class: 'acp-img' }, h('span', { class: 'acp-lbl' }, label), h('div', { class: 'acp-img-prev' }, img),
      h('label', { class: 'acp-upload' }, '⬆ Upload image', file), url, msg);
  };
  const imgOf = c => (kindOf(c) === 'image' ? c : first(c, x => kindOf(x) === 'image'));
  const imageOfComp = (label, c) => { const im = imgOf(c); return im ? imageField(label, () => im.get('src'), v => im.set('src', v)) : null; };

  // Repeating items: each row has its own fields plus ↑ ↓ ✕; "+ Add" clones the last item.
  const repeater = (title, parent, items, rowFields, { addLabel = '+ Add item', onAdd, onRemove, onMove, min = 1 } = {}) => {
    const list = h('div', { class: 'acp-list' });
    items.forEach((it, i) => {
      const head = h('div', { class: 'acp-item-head' }, h('b', {}, (title.replace(/s$/, '')) + ' ' + (i + 1)),
        h('span', { class: 'acp-item-tools' },
          i > 0 ? btn('↑', () => run(() => (onMove ? onMove(i, i - 1) : moveComp(parent, it, i - 1))), 'acp-mini') : null,
          i < items.length - 1 ? btn('↓', () => run(() => (onMove ? onMove(i, i + 1) : moveComp(parent, it, i + 1))), 'acp-mini') : null,
          items.length > min ? btn('✕', () => run(() => (onRemove ? onRemove(i) : it.remove())), 'acp-mini acp-del') : null));
      list.append(h('div', { class: 'acp-item' }, head, ...[].concat(rowFields(it, i)).filter(Boolean)));
    });
    return section(title, list, btn(addLabel, () => run(() => {
      if (onAdd) return onAdd();
      const last = items[items.length - 1]; if (!last) return;
      parent.append(last.clone(), { at: parent.components().indexOf(last) + 1 });
    }), 'acp-add'));
  };
  const moveComp = (parent, comp, to) => { const cl = comp.clone(); comp.remove(); parent.append(cl, { at: to }); };
  const run = fn => { um?.start?.(); try { fn(); } finally { um?.stop?.(); } setTimeout(render, 30); };

  // Texts inside a component, each as an input (long ones as text boxes).
  const textFields = (root, { title = 'Texts', skip = [] } = {}) => {
    const items = textItems(root).filter(it => !skip.includes(it.comp));
    if (!items.length) return null;
    return section(title, ...items.map(it => {
      const v = readText(it);
      return field(labelOf(it.mode === 'node' ? it.comp.parent() : it.comp), v, nv => writeText(it, nv), { multiline: v.length > 40 || /\n/.test(v) || ['p', 'div', 'li'].includes(tag(it.comp)) });
    }));
  };
  const linkFields = (a, { label = 'Link (URL)' } = {}) => [
    field(label, attr(a, 'href') || '', v => a.addAttributes({ href: v })),
    check('Open in new tab', attr(a, 'target') === '_blank', on => (on ? a.addAttributes({ target: '_blank', rel: 'noopener' }) : a.removeAttributes(['target', 'rel']))),
    h('div', { class: 'acp-quick' }, h('span', {}, 'Quick link:'),
      btn('Plot map', () => { a.addAttributes({ href: ctx.layoutUrl || '#' }); render(); }, 'acp-chip'),
      btn('WhatsApp', () => { a.addAttributes({ href: 'https://wa.me/91' + (ctx.phone || '8838286576') }); render(); }, 'acp-chip'),
      btn('Call', () => { a.addAttributes({ href: 'tel:+91' + (ctx.phone || '8838286576') }); render(); }, 'acp-chip')),
  ];
  const sizeField = (label, comp, prop, units = 'px') => {
    const cur = String(comp.getStyle?.()[prop] || '').replace(units, '');
    return field(label + ' (' + units + ')', cur, v => comp.addStyle({ [prop]: v === '' ? '' : (/^\d+(\.\d+)?$/.test(v) ? v + units : v) }), { type: 'text' });
  };

  // A box that holds other modules (a tab's content): its own texts, the modules inside it
  // (Edit / ↑ ↓ / ✕), and "+ Add" for text, image, video, gallery, accordion …
  const ADDABLE = [['text', 'Text'], ['heading', 'Title'], ['list', 'List'], ['image', 'Image'], ['video', 'Video'], ['videogrid', 'Video grid'], ['gallery', 'Gallery'], ['accordion', 'Accordion'], ['card', 'Advance card'], ['carousel', 'Carousel'], ['slider', 'Card slider'], ['button', 'Button'], ['feature', 'Feature card'], ['price', 'Price card'], ['amenities', 'Amenities'], ['location', 'Location map'], ['plotmap', 'Plot map'], ['whatsapp', 'WhatsApp button'], ['call', 'Call button'], ['divider', 'Divider'], ['spacer', 'Spacer']];
  const holder = (box, title, beforeAdd) => {
    const inside = kids(box);
    const own = textItems(box).filter(it => { const up = [it.comp, ...it.comp.parents()]; const stop = up.indexOf(box); return !up.slice(0, stop < 0 ? up.length : stop).some(c => c !== it.comp && OUTER.concat(['list', 'video', 'location', 'plotmap']).includes(kindOf(c))); });
    const ownComps = new Set(own.map(it => (it.mode === 'node' ? it.comp.parent() : it.comp)));
    const modules = inside.filter(c => !ownComps.has(c) && c.get('type') !== 'textnode');
    const bm = editor.Blocks || editor.BlockManager;
    const pick = h('select', {}, h('option', { value: '' }, 'Choose a module…'), ...ADDABLE.filter(([id]) => bm.get(id)).map(([id, l]) => h('option', { value: id }, l)));
    const add = () => {
      const id = pick.value; if (!id) return;
      beforeAdd?.();
      let added;
      um?.start?.(); try { added = box.append(bm.get(id).get('content')); } finally { um?.stop?.(); }
      const nc = [].concat(added)[0];
      if (nc) setTimeout(() => editor.select(nc), 60); else setTimeout(render, 60);
    };
    return section(title,
      ...own.map(it => { const v = readText(it); return field(labelOf(it.mode === 'node' ? it.comp.parent() : it.comp), v, nv => writeText(it, nv), { multiline: v.length > 40 || ['p', 'div', 'li'].includes(tag(it.comp)) }); }),
      modules.length ? h('div', { class: 'acp-mods' }, ...modules.map((c, k) => h('div', { class: 'acp-mod' },
        h('span', {}, TITLES[kindOf(c)] || c.get('name') || tag(c)),
        h('span', { class: 'acp-item-tools' },
          btn('Edit', () => { beforeAdd?.(); editor.select(c); }, 'acp-chip'),
          k > 0 ? btn('↑', () => run(() => moveComp(box, c, box.components().indexOf(modules[k - 1]))), 'acp-mini') : null,
          k < modules.length - 1 ? btn('↓', () => run(() => moveComp(box, c, box.components().indexOf(modules[k + 1]))), 'acp-mini') : null,
          btn('✕', () => run(() => c.remove()), 'acp-mini acp-del'))))) : null,
      h('div', { class: 'acp-addmod' }, pick, btn('+ Add', add, 'acp-add')));
  };

  // Tab button colours (active and normal) as CSS variables on the tabs box.
  const TAB_PRESETS = [
    ['Green', { '--tab-active-bg': '#0f3b33', '--tab-active-color': '#ffffff', '--tab-active-border': '#0f3b33', '--tab-bg': '#ffffff', '--tab-color': '#1f2a37', '--tab-border': '#d6dde8' }],
    ['Gold', { '--tab-active-bg': '#c9a14a', '--tab-active-color': '#1f2a37', '--tab-active-border': '#c9a14a', '--tab-bg': '#fffaf0', '--tab-color': '#5b4a1f', '--tab-border': '#ecd9ad' }],
    ['Maroon', { '--tab-active-bg': '#7f1d1d', '--tab-active-color': '#ffffff', '--tab-active-border': '#7f1d1d', '--tab-bg': '#ffffff', '--tab-color': '#7f1d1d', '--tab-border': '#f1c9c9' }],
    ['Navy', { '--tab-active-bg': '#1e3a8a', '--tab-active-color': '#ffffff', '--tab-active-border': '#1e3a8a', '--tab-bg': '#eef2ff', '--tab-color': '#1e3a8a', '--tab-border': '#c7d2fe' }],
    ['Outline', { '--tab-active-bg': '#ffffff', '--tab-active-color': '#0f3b33', '--tab-active-border': '#0f3b33', '--tab-bg': '#ffffff', '--tab-color': '#64748b', '--tab-border': '#e2e8f0' }],
  ];
  const tabColours = root => {
    const st = root.getStyle?.() || {};
    const v = (k, d) => st[k] || d;
    const set = obj => { root.addStyle(obj); };
    const col = (label, key, def) => field(label, v(key, def), x => set({ [key]: x }), { type: 'color' });
    return section('Tab colours',
      h('div', { class: 'acp-quick' }, h('span', {}, 'Quick:'), ...TAB_PRESETS.map(([n, o]) => {
        const b = btn(n, () => { set(o); render(); }, 'acp-chip acp-swatch');
        b.style.setProperty('--sw', o['--tab-active-bg']); return b;
      })),
      h('div', { class: 'acp-sub' }, 'Active tab'),
      h('div', { class: 'acp-grid3' }, col('Background', '--tab-active-bg', '#0f3b33'), col('Text', '--tab-active-color', '#ffffff'), col('Border', '--tab-active-border', '#0f3b33')),
      h('div', { class: 'acp-sub' }, 'Other tabs'),
      h('div', { class: 'acp-grid3' }, col('Background', '--tab-bg', '#ffffff'), col('Text', '--tab-color', '#1f2a37'), col('Border', '--tab-border', '#d6dde8')));
  };

  // ---------- module editors ----------
  const EDIT = {
    accordion(root) {
      const items = kids(root).filter(c => tag(c) === 'details');
      const single = attr(root, 'data-single') != null;
      const setSingle = on => run(() => {
        if (on) { const g = 'acc-' + root.getId(); root.addAttributes({ 'data-single': '' }); kids(root).filter(c => tag(c) === 'details').forEach((d, k) => { d.addAttributes({ name: g }); if (k > 0) d.removeAttributes('open'); }); }
        else { root.removeAttributes('data-single'); kids(root).filter(c => tag(c) === 'details').forEach(d => d.removeAttributes('name')); }
      });
      return [section('Behaviour', check('Only one item open at a time (opening one closes the open item)', single, setSingle)),
        repeater('Items', root, items, it => {
        const q = first(it, c => tag(c) === 'summary'), a = kids(it).find(c => tag(c) !== 'summary');
        const qi = q && textItems(q)[0], ai = a && (textItems(a).length === 1 ? textItems(a)[0] : { comp: a, mode: 'text' });
        return [
          q ? field('Question', qi ? readText(qi) : '', v => (qi ? writeText(qi, v) : q.components(esc(v)))) : null,
          a ? field('Answer', readText(ai), v => writeText(ai, v), { multiline: true }) : null,
          check('Open by default', attr(it, 'open') != null, on => { if (on && single) items.forEach(x => x !== it && x.removeAttributes('open')); on ? it.addAttributes({ open: '' }) : it.removeAttributes('open'); if (single) setTimeout(render, 30); }),
        ];
      }, { addLabel: '+ Add accordion item', onAdd: () => {
        const last = items[items.length - 1]; const cl = last.clone(); cl.removeAttributes('open');
        root.append(cl, { at: root.components().indexOf(last) + 1 });
        const q = first(cl, c => tag(c) === 'summary'); if (q) q.components('New question?');
        const a = kids(cl).find(c => tag(c) !== 'summary'); if (a) a.components('Write the answer here.');
      } })];
    },
    tabs(root) {
      const list = first(root, c => has(c, 'maep-tab-list')), panelsBox = first(root, c => has(c, 'maep-tab-panels'));
      const btns = kids(list).filter(c => has(c, 'maep-tab')), panels = kids(panelsBox).filter(c => has(c, 'maep-tab-panel'));
      const activate = i => { btns.forEach((b, k) => (k === i ? b.addClass('is-active') : b.removeClass('is-active'))); panels.forEach((p, k) => (k === i ? p.addClass('is-active') : p.removeClass('is-active'))); };
      const vertical = has(root, 'maep-tabs-v');
      return [
        tabColours(root),
        section('Layout', select('Tab position', vertical ? 'v' : 'h', [['h', 'Horizontal (tabs on top)'], ['v', 'Vertical (tabs on left)']], v => run(() => { root.removeClass(['maep-tabs-h', 'maep-tabs-v']); root.addClass('maep-tabs-' + v); }))),
        repeater('Tabs', list, btns, (b, i) => {
          const bi = textItems(b)[0];
          return [
            field('Tab title', bi ? readText(bi) : '', v => (bi ? writeText(bi, v) : b.components(esc(v)))),
            panels[i] ? holder(panels[i], 'Tab ' + (i + 1) + ' content', () => activate(i)) : null,
            btn(has(b, 'is-active') ? '● Shown first' : 'Show this tab first', () => run(() => activate(i)), 'acp-chip'),
          ];
        }, {
          addLabel: '+ Add tab',
          onAdd: () => {
            const lb = btns[btns.length - 1], lp = panels[panels.length - 1];
            const nb = lb.clone(); nb.removeClass('is-active'); list.append(nb); nb.components('New tab');
            if (lp) { const np = lp.clone(); np.removeClass('is-active'); panelsBox.append(np); np.components('<h3>New tab</h3><p>Write the details here.</p>'); }
          },
          onRemove: i => { const wasActive = has(btns[i], 'is-active'); btns[i].remove(); panels[i]?.remove(); if (wasActive) { const b0 = kids(list).find(c => has(c, 'maep-tab')), p0 = kids(panelsBox).find(c => has(c, 'maep-tab-panel')); b0?.addClass('is-active'); p0?.addClass('is-active'); } },
          onMove: (i, j) => { moveComp(list, btns[i], j); if (panels[i]) moveComp(panelsBox, panels[i], j); },
        }),
      ];
    },
    carousel(root) { return EDIT.slider(root); },
    slider(root) {
      const track = first(root, c => has(c, 'maep-track'));
      const slides = kids(track).filter(c => has(c, 'maep-slide'));
      const navs = find(root, c => has(c, 'maep-nav'));
      const arrowsOn = navs.every(n => (n.getStyle?.().display || '') !== 'none');
      const auto = attr(root, 'data-autoplay');
      const per = ['2', '3', '4'].find(n => has(root, 'maep-per-' + n)) || (has(root, 'maep-slider') ? '3' : '1');
      return [
        section('Settings',
          check('Auto play (slides move by themselves)', auto != null, on => run(() => (on ? root.addAttributes({ 'data-autoplay': '4500' }) : root.removeAttributes('data-autoplay')))),
          auto != null ? field('Seconds per slide', String(Math.round(Number(auto) / 1000) || 4), v => { const n = Math.max(2.5, Number(v) || 4); root.addAttributes({ 'data-autoplay': String(Math.round(n * 1000)) }); }, { type: 'number' }) : null,
          check('Show arrows', arrowsOn, on => run(() => navs.forEach(n => n.addStyle({ display: on ? '' : 'none' })))),
          select('Slides visible at once (computer)', per, [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], v => run(() => {
            root.removeClass(['maep-per-1', 'maep-per-2', 'maep-per-3', 'maep-per-4']);
            if (v === '1') root.removeClass('maep-slider'); else root.addClass(['maep-slider', 'maep-per-' + v]);
          }))),
        repeater('Slides', track, slides, s => {
          const cap = first(s, c => has(c, 'maep-caption'));
          const card = first(s, c => has(c, 'maep-card'));
          return [
            imageOfComp('Slide image', s),
            cap ? field('Caption', readText(textItems(cap)[0] || { comp: cap, mode: 'text' }), v => cap.components(esc(v))) : null,
            card ? textFields(card, { title: 'Card texts' }) : null,
            card ? (() => { const a = first(card, c => tag(c) === 'a'); return a ? field('Card button link', attr(a, 'href') || '', v => a.addAttributes({ href: v })) : null; })() : null,
          ];
        }, { addLabel: '+ Add slide' }),
      ];
    },
    card(root) {
      const a = first(root, c => tag(c) === 'a');
      const body = first(root, c => has(c, 'maep-card-body')) || root;
      return [
        imageOfComp('Card image', root),
        textFields(body, { title: 'Card texts' }),
        a ? section('Button', ...linkFields(a), check('Show button', (a.getStyle?.().display || '') !== 'none', on => a.addStyle({ display: on ? '' : 'none' }))) : null,
      ];
    },
    enquiry(root) {
      const form = tag(root) === 'form' ? root : first(root, c => tag(c) === 'form');
      if (!form) return [textFields(root)];
      const sel = first(form, c => tag(c) === 'select');
      const opts = sel ? kids(sel).filter(c => tag(c) === 'option' && (attr(c, 'value') ?? 'x') !== '') : [];
      return [
        section('Send enquiries to',
          field('WhatsApp number (10 digits)', digits(attr(form, 'data-whatsapp')).slice(-10), v => form.addAttributes({ 'data-whatsapp': digits(v).slice(-10) }), { type: 'tel' }),
          field('Project name in the message', attr(form, 'data-project') || ctx.projectName || '', v => form.addAttributes({ 'data-project': v }))),
        textFields(form, { title: 'Form texts (heading, labels, button)' }),
        sel ? section('Plot size choices', field('One per line', opts.map(o => o.getEl?.()?.textContent || '').join('\n'), v => {
          const lines = v.split('\n').map(x => x.trim()).filter(Boolean);
          sel.components('<option value="">Select</option>' + lines.map(l => '<option>' + esc(l) + '</option>').join(''));
        }, { multiline: true })) : null,
      ];
    },
    gallery(root) {
      const tiles = kids(root).filter(c => has(c, 'maep-gal-item'));
      if (!tiles.length) {
        // Older gallery (plain pictures in columns): edit photos, or switch to the pop-up gallery.
        const cols = kids(root);
        const imgs = find(root, c => kindOf(c) === 'image').map(im => ({ type: 'image', src: im.get('src'), caption: attr(im, 'alt') || '' }));
        return [
          section('Upgrade', h('p', { class: 'acp-hint' }, 'Switch to the new gallery: photos and videos, 5 per row, pop-up slide show.'),
            btn('Switch to pop-up gallery', () => { const parent = root.parent(); const at = parent.components().indexOf(root); um?.start?.(); const [n] = parent.append(galleryHtml(imgs, 5), { at }); root.remove(); um?.stop?.(); editor.select(n); }, 'acp-add')),
          repeater('Photos', root, cols, c => [imageOfComp('Photo', c)], { addLabel: '+ Add photo' }),
        ];
      }
      const data = t => ({ type: attr(t, 'data-type') === 'video' ? 'video' : 'image', src: attr(t, 'data-src') || '', caption: attr(t, 'data-caption') || '' });
      const replace = (t, d) => { const at = root.components().indexOf(t); root.append(galleryItemHtml(d), { at }); t.remove(); };
      const setCaption = (t, v) => {
        t.addAttributes({ 'data-caption': v });
        const cap = first(t, c => has(c, 'maep-gal-cap'));
        if (cap && v) cap.components(esc(v)); else if (cap && !v) cap.remove(); else if (v) t.append('<figcaption class="maep-gal-cap">' + esc(v) + '</figcaption>');
      };
      const cols = String((root.getStyle?.() || {})['--gal-cols'] || '5');
      return [
        bulkZone({ title: 'Add many at once', label: '⬆ Bulk upload photos & videos', accept: 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime',
          hint: 'Photos up to 8 MB, videos up to 50 MB each. Sample photos are replaced by your uploads.',
          onDone: ok => run(() => {
            editor.select(root); // the clicked sample tile may be removed below
            kids(root).filter(t => has(t, 'maep-gal-item') && /placehold\.co/.test(attr(t, 'data-src') || '')).forEach(t => t.remove());
            ok.forEach(d => root.append(galleryItemHtml({ ...d, caption: '' })));
          }) }),
        section('Layout', select('Items per row (computer)', cols, [['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], v => root.addStyle({ '--gal-cols': v })),
          h('p', { class: 'acp-hint' }, 'Tablet shows 3 per row, mobile 2. Clicking any photo or video opens the pop-up slide show (on the live page).')),
        repeater('Items', root, tiles, t => {
          const d = data(t);
          return [
            h('div', { class: 'acp-seg' }, btn('🖼 Photo', () => { if (d.type !== 'image') run(() => replace(t, { ...d, type: 'image', src: '' })); }, d.type === 'image' ? 'on' : ''), btn('🎬 Video', () => { if (d.type !== 'video') run(() => replace(t, { ...d, type: 'video', src: '' })); }, d.type === 'video' ? 'on' : '')),
            d.type === 'image'
              ? imageField('Photo', () => d.src, v => run(() => replace(t, { ...d, src: v })))
              : h('div', { class: 'acp-img' },
                fileButton('⬆ Upload video (MP4, up to 50 MB)', 'video/mp4,video/webm,video/quicktime', u => run(() => replace(t, { ...d, src: u }))),
                field('or YouTube / video link', d.src, v => { if (/^https?:\/\//.test(v) || ytId(v)) run(() => replace(t, { ...d, src: v.trim() })); }, { placeholder: 'https://youtu.be/…' })),
            field('Caption (shown on hover and in the pop-up)', d.caption, v => setCaption(t, v)),
          ];
        }, {
          addLabel: '+ Add photo',
          onAdd: () => root.append(galleryItemHtml({ type: 'image', src: 'https://placehold.co/800x600?text=New+photo', caption: '' })),
        }),
        btn('+ Add video', () => run(() => root.append(galleryItemHtml({ type: 'video', src: '', caption: 'New video' }))), 'acp-add'),
      ];
    },
    amenities(root) { return EDIT.list(first(root, c => ['ul', 'ol'].includes(tag(c))) || root, root); },
    list(listComp, outer) {
      const lis = kids(listComp).filter(c => tag(c) === 'li');
      const head = outer ? textItems(outer).filter(it => !lis.some(li => li === it.comp || it.comp.parents().includes(li))) : [];
      return [
        head.length ? section('Heading', ...head.map(it => field(labelOf(it.comp), readText(it), v => writeText(it, v)))) : null,
        listStyle(listComp),
        repeater('Items', listComp, lis, li => { const it = textItems(li)[0] || { comp: li, mode: 'text' }; return [field('Text', readText(it), v => writeText(it, v), { multiline: readText(it).length > 40 })]; }, {
          addLabel: '+ Add item',
          onAdd: () => { const last = lis[lis.length - 1]; const cl = last ? last.clone() : null; if (cl) { listComp.append(cl); cl.components('New item'); } else listComp.append('<li>New item</li>'); },
        }),
      ];
    },
    price(root) { return [textFields(root, { title: 'Price card texts' })]; },
    feature(root) {
      const mk = kids(root).find(c => tag(c) === 'b' || attr(c, 'data-marker') != null || c.get('name') === 'Number');
      if (!mk) return [textFields(root, { title: 'Feature card texts' })];
      const mode = attr(mk, 'data-marker') || 'number';
      const st = mk.getStyle?.() || {};
      const setMode = m => run(() => {
        if (m === 'number') { mk.removeClass('maep-feat-ico'); mk.addAttributes({ 'data-marker': 'number' }); mk.components(esc(attr(mk, 'data-number') || '01')); mk.addStyle({ display: '' }); }
        else if (m === 'none') { mk.addAttributes({ 'data-marker': 'none' }); mk.addStyle({ display: 'none' }); }
        else {
          if (mode === 'number') mk.addAttributes({ 'data-number': (mk.getEl?.()?.textContent || '01').trim() });
          mk.addClass('maep-feat-ico'); mk.addAttributes({ 'data-marker': m }); mk.addStyle({ display: '' });
          if (m === 'icon') mk.components(attr(mk, 'data-icon') || '★');
          else mk.components('<img src="' + (attr(mk, 'data-img') || 'https://placehold.co/96x96?text=Icon') + '" alt="">');
        }
      });
      const mkText = { comp: mk, mode: 'text' };
      return [
        section('Top marker',
          h('div', { class: 'acp-seg' }, ...[['number', 'Number'], ['icon', 'Icon'], ['image', 'Image icon'], ['none', 'None']].map(([v, l]) => btn(l, () => setMode(v), mode === v ? 'on' : ''))),
          mode === 'number' ? field('Number / text', readText(mkText), v => { writeText(mkText, v); mk.addAttributes({ 'data-number': v }); }) : null,
          mode === 'icon' ? iconPicker(attr(mk, 'data-icon') || (mk.getEl?.()?.textContent || '★').trim(), ic => { mk.addAttributes({ 'data-icon': ic }); mk.components(esc(ic)); }) : null,
          mode === 'image' ? imageField('Icon image', () => attr(mk, 'data-img') || '', v => { mk.addAttributes({ 'data-img': v }); mk.components('<img src="' + esc(v) + '" alt="">'); }) : null,
          ['icon', 'image'].includes(mode) ? h('div', { class: 'acp-grid2' },
            field('Icon colour', st['--fi-color'] || '#c9a14a', v => mk.addStyle({ '--fi-color': v }), { type: 'color' }),
            field('Circle colour', st['--fi-bg'] || '#f3ead2', v => mk.addStyle({ '--fi-bg': v }), { type: 'color' }),
            field('Icon size (px)', parseInt(st['--fi-size']) || 28, v => mk.addStyle({ '--fi-size': (Number(v) || 28) + 'px' }), { type: 'number' }),
            select('Shape', st['--fi-radius'] === '12px' ? 'rounded' : st['--fi-radius'] === '0' ? 'none' : 'circle', [['circle', 'Circle'], ['rounded', 'Rounded square'], ['none', 'No background']], v => mk.addStyle(v === 'none' ? { '--fi-radius': '0', '--fi-bg': 'transparent' } : { '--fi-radius': v === 'rounded' ? '12px' : '50%', '--fi-bg': st['--fi-bg'] && st['--fi-bg'] !== 'transparent' ? st['--fi-bg'] : '#f3ead2' }))) : null),
        textFields(root, { title: 'Feature card texts', skip: [mk] }),
      ];
    },
    heading(root) {
      const t = tag(root);
      return [
        textFields(root, { title: 'Text' }),
        section('Size', select('Heading level', t, [['h1', 'H1 – page title'], ['h2', 'H2 – section title'], ['h3', 'H3 – sub title'], ['h4', 'H4 – small title']], v => {
          if (v === t) return;
          const parent = root.parent(); if (!parent) return;
          const at = parent.components().indexOf(root);
          const html = root.toHTML().replace(new RegExp('^<' + t), '<' + v).replace(new RegExp('</' + t + '>$'), '</' + v + '>');
          um?.start?.(); const [n] = parent.append(html, { at }); root.remove(); um?.stop?.();
          editor.select(n);
        })),
      ];
    },
    button(root) {
      const isA = tag(root) === 'a';
      return [textFields(root, { title: 'Button text' }), isA ? section('Link', ...linkFields(root)) : null];
    },
    whatsapp(root) {
      const href = attr(root, 'href') || '';
      const num = digits(href.split('?')[0]).slice(-10);
      const msg = decodeURIComponent((href.split('text=')[1] || '').split('&')[0] || '');
      const setHref = (n, m) => root.addAttributes({ href: 'https://wa.me/91' + digits(n).slice(-10) + (m ? '?text=' + encodeURIComponent(m) : ''), target: '_blank' });
      let n = num, m = msg;
      return [
        textFields(root, { title: 'Button text' }),
        section('WhatsApp',
          field('WhatsApp number (10 digits)', num, v => { n = v; setHref(n, m); }, { type: 'tel' }),
          field('Ready message (optional)', msg, v => { m = v; setHref(n, m); }, { multiline: true, placeholder: 'Hi, I want plot details…' })),
      ];
    },
    call(root) {
      const num = digits(attr(root, 'href')).slice(-10);
      return [textFields(root, { title: 'Button text' }), section('Phone', field('Phone number (10 digits)', num, v => root.addAttributes({ href: 'tel:+91' + digits(v).slice(-10) }), { type: 'tel' }))];
    },
    location(root) {
      const src = attr(root, 'src') || '';
      const q = decodeURIComponent(((src.match(/[?&]q=([^&]*)/) || [])[1] || '').replace(/\+/g, ' '));
      const z = (src.match(/[?&]z=(\d+)/) || [])[1] || '14';
      let place = q, zoom = z;
      const set = () => root.addAttributes({ src: 'https://maps.google.com/maps?q=' + encodeURIComponent(place) + '&z=' + zoom + '&output=embed' });
      return [section('Map',
        field('Place, address or lat,long', q, v => { place = v; set(); }, { placeholder: 'Kallikudi, Madurai' }),
        select('Zoom', z, [['11', 'Area (11)'], ['13', 'Town (13)'], ['14', 'Locality (14)'], ['16', 'Street (16)'], ['18', 'Close (18)']], v => { zoom = v; set(); }),
        sizeField('Height', root, 'height'))];
    },
    plotmap(root) {
      return [section('Plot map',
        field('Map page link', attr(root, 'src') || '', v => root.addAttributes({ src: v })),
        btn('Use this project\'s plot map', () => run(() => root.addAttributes({ src: ctx.layoutUrl })), 'acp-chip'),
        sizeField('Height', root, 'height'))];
    },
    video(root) {
      const id = root.get('videoId') || '';
      const src = root.get('provider') === 'so' ? (root.get('src') || '') : (id ? 'https://youtu.be/' + id : '');
      const hasVideo = (root.get('provider') === 'so' && root.get('src')) || (root.get('provider') !== 'so' && id);
      const bulkVideos = bulkZone({ title: 'Many videos at once', label: '⬆ Bulk upload videos', accept: 'video/mp4,video/webm,video/quicktime',
        hint: 'One video: it goes here. Several videos: this becomes a Video grid (5 per row, change below).',
        onDone: ok => {
          if (ok.length === 1) return run(() => { root.set('provider', 'so'); root.set('src', ok[0].src); root.addAttributes({ src: ok[0].src }); });
          const parent = root.parent(); if (!parent) return;
          const list = (hasVideo ? [root.get('provider') === 'so' ? root.get('src') : 'https://youtu.be/' + id] : []).concat(ok.map(o => o.src));
          const at = parent.components().indexOf(root);
          um?.start?.(); const [g] = parent.append(videoGridHtml(list, 5), { at }); root.remove(); um?.stop?.();
          editor.select(g);
        } });
      return [bulkVideos, section('Video',
        fileButton('⬆ Upload video (MP4, up to 50 MB)', 'video/mp4,video/webm,video/quicktime', u => run(() => { root.set('provider', 'so'); root.set('src', u); root.addAttributes({ src: u }); })),
        field('or YouTube / video link', src, v => {
          const y = ytId(v);
          if (y) root.set({ provider: 'yt', videoId: y });
          else if (/^https?:\/\/.+\.(mp4|webm|mov)(\?|$)/i.test(v.trim())) { root.set('provider', 'so'); root.set('src', v.trim()); }
        }, { placeholder: 'https://youtu.be/… or https://…/video.mp4' }),
        check('Show player controls', root.get('controls') !== false, on => root.set('controls', on)),
        check('Auto play (muted)', Boolean(root.get('autoplay')), on => root.set({ autoplay: on, muted: on })),
        check('Loop', Boolean(root.get('loop')), on => root.set('loop', on)),
        sizeField('Height', root, 'height'))];
    },
    videos(root) {
      const vids = kids(root);
      const srcOf = v => (v.get('provider') === 'so' ? v.get('src') || attr(v, 'src') : (v.get('videoId') ? 'https://youtu.be/' + v.get('videoId') : attr(v, 'src') || ''));
      const replace = (v, src) => { const at = root.components().indexOf(v); root.append(videoTagHtml(src), { at }); v.remove(); };
      const cols = String((root.getStyle?.() || {})['--vg-cols'] || '5');
      return [
        bulkZone({ title: 'Add many at once', label: '⬆ Bulk upload videos', accept: 'video/mp4,video/webm,video/quicktime', hint: 'Videos up to 50 MB each. For long videos use YouTube links.',
          onDone: ok => run(() => ok.forEach(o => root.append(videoTagHtml(o.src)))) }),
        section('Layout', select('Videos per row (computer)', cols, [['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], v => root.addStyle({ '--vg-cols': v })),
          h('p', { class: 'acp-hint' }, 'Tablet shows 2 per row, mobile 1.')),
        repeater('Videos', root, vids, v => [
          fileButton('⬆ Replace with upload', 'video/mp4,video/webm,video/quicktime', u => run(() => replace(v, u))),
          field('or YouTube / video link', srcOf(v), x => { if (/^https?:\/\//.test(x) || ytId(x)) run(() => replace(v, x.trim())); }, { placeholder: 'https://youtu.be/…' }),
        ], { addLabel: '+ Add video (YouTube link)', onAdd: () => root.append(videoTagHtml('https://youtu.be/dQw4w9WgXcQ')) }),
      ];
    },
    divider(root) {
      const st = root.getStyle?.() || {};
      const bt = String(st['border-top'] || '1px solid #d9d3c4').split(' ');
      let w = parseInt(bt[0]) || 1, style = bt[1] || 'solid', color = bt.slice(2).join(' ') || '#d9d3c4';
      const set = () => root.addStyle({ 'border-top': w + 'px ' + style + ' ' + color });
      return [section('Divider',
        field('Thickness (px)', String(w), v => { w = Number(v) || 1; set(); }, { type: 'number' }),
        select('Line style', style, [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']], v => { style = v; set(); }),
        field('Colour', color, v => { color = v; set(); }, { type: 'color' }),
        sizeField('Width', root, 'width', '%'))];
    },
    spacer(root) { return [section('Spacer', sizeField('Height', root, 'height'))]; },
    social(root) {
      const links = find(root, c => tag(c) === 'a');
      return [section('Social links', ...links.map((a, i) => field((attr(a, 'aria-label') || attr(a, 'title') || 'Link ' + (i + 1)), attr(a, 'href') || '', v => a.addAttributes({ href: v }))))];
    },
    image() { return [h('p', { class: 'acp-hint' }, 'Use Upload image below to change this picture.')]; },
    stack(root) { return [textFields(root)]; },
    text(root) { return [textFields(root, { title: 'Text' })]; },
  };

  function render() {
    host.innerHTML = '';
    const sel = editor.getSelected();
    current = sel;
    if (!sel || sel === editor.getWrapper()) { host.style.display = 'none'; return; }
    host.style.display = '';
    const root = moduleOf(sel);
    const kind = root ? kindOf(root) : '';
    const head = h('div', { class: 'acp-head' }, h('div', { class: 'acp-head-row' }, h('b', {}, 'Content' + (kind ? ' · ' + (TITLES[kind] || kind) : '')),
      btn(collapsed ? 'Show ▾' : 'Hide ▴', () => { collapsed = !collapsed; render(); }, 'acp-link')));
    if (root && root !== sel) head.append(h('small', {}, 'Editing the whole ' + (TITLES[kind] || 'block').toLowerCase() + '. ', btn('Select it', () => editor.select(root), 'acp-link')));
    // Other modules this element sits in (e.g. an accordion inside a tab): one click to edit them.
    const others = [sel, ...(sel.parents?.() || [])].filter(c => c !== root && kindOf(c) && !['stack', 'image'].includes(kindOf(c)) && TITLES[kindOf(c)]);
    if (others.length) head.append(h('div', { class: 'acp-quick' }, h('span', {}, 'Also edit:'), ...others.slice(0, 3).map(c => btn(TITLES[kindOf(c)], () => { editor.select(c); }, 'acp-chip'))));
    host.append(head);
    if (collapsed) return;
    let parts = [];
    try { parts = root && EDIT[kind] ? EDIT[kind](root) : [textFields(sel, { title: 'Texts in this element' })]; } catch (e) { console.warn('content panel', e); parts = [textFields(root || sel)]; }
    parts = parts.filter(Boolean);
    if (!parts.length) parts = [h('p', { class: 'acp-hint' }, 'No text here. Use Styling below for colours, size and layout.')];
    host.append(...parts);
  }

  const onSelect = () => setTimeout(render, 0);
  // Re-draw when the page changes elsewhere (undo, canvas typing), but never while typing in the panel.
  const onUpdate = debounce(() => { if (!host.contains(document.activeElement) && current === editor.getSelected()) render(); }, 350);
  editor.on('component:selected', onSelect);
  editor.on('component:deselected', onSelect);
  editor.on('undo redo', onSelect);
  editor.on('rte:disable', onUpdate);
  render();
  return () => { editor.off('component:selected', onSelect); editor.off('component:deselected', onSelect); editor.off('undo redo', onSelect); editor.off('rte:disable', onUpdate); host.innerHTML = ''; };
}
