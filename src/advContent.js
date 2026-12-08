import { ICON_GROUPS, ALL_ICONS, searchIcons } from './iconLibrary.js';
import { galleryItemHtml, galleryHtml, ytId, videoGridHtml, videoTagHtml } from './maepGallery.js';
import { menuItemsHtml } from './maepWidgets.js';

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
const ICONS = ALL_ICONS;
const cssStr = v => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
const fromCssStr = v => String(v || '').trim().replace(/^['"]|['"]$/g, '').replace(/\\([0-9a-f]{2,6})\s?/gi, (m, hx) => String.fromCodePoint(parseInt(hx, 16)));
const TITLES = { accordion: 'Accordion', tabs: 'Tabs', carousel: 'Carousel', slider: 'Card slider', card: 'Advance card', stack: 'Stack', enquiry: 'Enquiry form', social: 'Social icons', video: 'Video', image: 'Image', location: 'Location map', plotmap: 'Plot map', whatsapp: 'WhatsApp button', call: 'Call button', button: 'Button / link', divider: 'Divider', list: 'List', heading: 'Title', text: 'Text', spacer: 'Spacer', gallery: 'Gallery', videos: 'Video grid', price: 'Price card', feature: 'Feature card', amenities: 'Amenities', menu: 'Menu' };
// Big modules win over small ones: clicking the question of an accordion edits the accordion.
const OUTER = ['menu', 'accordion', 'tabs', 'carousel', 'slider', 'card', 'enquiry', 'gallery', 'videos', 'price', 'feature', 'amenities', 'social'];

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

export function mountContentPanel(editor, host, { upload, ctx = {}, socialHtml } = {}) {
  if (!host) return () => {};
  let current = null, collapsed = false;
  const um = editor.UndoManager;
  // Record panel changes as undo steps, then put tracking back the way it was (never leave undo switched off).
  const umOn = () => { const was = um?.um?.isTracking?.() ?? true; um?.start?.(); return was; };
  const umOff = was => { if (!was) um?.stop?.(); };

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
  // Pick a symbol / emoji: groups as tabs, search by word, or type / paste any.
  let iconGroup = 0;
  const iconPicker = (cur, onPick) => {
    const grid = h('div', { class: 'acp-icon-grid' });
    const tabs = h('div', { class: 'acp-icon-tabs' });
    const fill = list => {
      grid.innerHTML = '';
      if (!list.length) { grid.append(h('small', { class: 'acp-hint' }, 'No icon found. Try another word, or paste any emoji below.')); return; }
      list.forEach(ic => grid.append(btn(ic, () => { onPick(ic); render(); }, 'acp-ico' + (ic === cur ? ' on' : ''))));
    };
    const showGroup = k => { iconGroup = k; [...tabs.children].forEach((t, n) => t.classList.toggle('on', n === k)); fill(ICON_GROUPS[k].items.map(i => i.icon)); };
    ICON_GROUPS.forEach((g, k) => tabs.append(btn(g.name, () => { search.value = ''; showGroup(k); }, 'acp-icon-tab')));
    const search = h('input', { type: 'search', class: 'acp-icon-search', placeholder: 'Search icons (road, temple, water, tick…)', onInput: debounce(e => { const v = e.target.value.trim(); if (v) { [...tabs.children].forEach(t => t.classList.remove('on')); fill(searchIcons(v)); } else showGroup(iconGroup); }, 150) });
    const custom = h('input', { type: 'text', placeholder: 'or type / paste any symbol or emoji', onInput: debounce(e => { const v = e.target.value.trim(); if (v) onPick(v); }, 250) });
    if (!ICONS.includes(cur)) custom.value = cur || '';
    const curGroup = ICON_GROUPS.findIndex(g => g.items.some(i => i.icon === cur));
    showGroup(curGroup >= 0 ? curGroup : iconGroup);
    return h('div', { class: 'acp-icons' }, h('span', { class: 'acp-lbl' }, 'Icon (' + ICONS.length + ' to choose from)'), search, tabs, grid, custom);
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
  const run = fn => { const umWas = umOn(); try { fn(); } finally { umOff(umWas); } setTimeout(render, 30); };

  // Texts inside a component, each as an input (long ones as text boxes).
  const textFields = (root, { title = 'Texts', skip = [] } = {}) => {
    const items = textItems(root).filter(it => !skip.includes(it.comp));
    if (!items.length) return null;
    return section(title, ...items.map(it => {
      const v = readText(it);
      return field(labelOf(it.mode === 'node' ? it.comp.parent() : it.comp), v, nv => writeText(it, nv), { multiline: v.length > 40 || /\n/.test(v) || ['p', 'div', 'li'].includes(tag(it.comp)) });
    }));
  };
  // One link box for both: a web link (https://…, tel:, /page) or a section on this page (#gallery_section).
  // A section is any element given a Custom ID (Styling → Extra). Typing just the ID adds the # for you.
  const idOnPage = id => { let hit = false; const walk = c => kids(c).forEach(k => { if (hit) return; if (attr(k, 'id') === id) hit = true; else walk(k); }); walk(editor.getWrapper()); return hit; };
  const linkInput = (label, a, { placeholder = 'https://…  or  #section-id' } = {}) => {
    const note = h('small', { class: 'acp-linknote' });
    const show = v => {
      note.className = 'acp-linknote'; note.textContent = '';
      const m = /^#(.+)$/.exec(v || '');
      if (!m) return;
      if (idOnPage(m[1])) { note.classList.add('ok'); note.textContent = '✓ Scrolls to the section with ID "' + m[1] + '" on this page'; }
      else { note.classList.add('warn'); note.textContent = '⚠ No section has the ID "' + m[1] + '" yet. Select that section → Styling → Extra → Custom ID → ' + m[1]; }
    };
    const input = h('input', { type: 'text', placeholder, onInput: debounce(e => {
      let v = e.target.value.trim();
      if (v && !/[#/:.?=@]/.test(v) && idOnPage(v)) { v = '#' + v; e.target.value = v; } // typed just the ID
      a.addAttributes({ href: v || '#' }); show(v);
    }, 250) });
    input.value = attr(a, 'href') || '';
    show(input.value);
    return h('label', { class: 'acp-field' }, h('span', {}, label), input, note);
  };
  const linkFields = (a, { label = 'Link' } = {}) => [
    linkInput(label, a),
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
  const ADDABLE = [['text', 'Text'], ['heading', 'Title'], ['list', 'List'], ['image', 'Image'], ['video', 'Video'], ['videogrid', 'Video grid'], ['gallery', 'Gallery'], ['accordion', 'Accordion'], ['card', 'Advance card'], ['carousel', 'Carousel'], ['slider', 'Card slider'], ['button', 'Button'], ['feature', 'Feature card'], ['price', 'Price card'], ['amenities', 'Amenities'], ['location', 'Location map'], ['plotmap', 'Plot map'], ['whatsapp', 'WhatsApp button'], ['call', 'Call button'], ['menu', 'Menu'], ['divider', 'Divider'], ['spacer', 'Spacer']];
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
      const umWas = umOn(); try { added = box.append(bm.get(id).get('content')); } finally { umOff(umWas); }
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
  const tabColours = root => {
    const st = root.getStyle?.() || {};
    const v = (k, d) => st[k] || d;
    const set = obj => { root.addStyle(obj); };
    const col = (label, key, def) => field(label, v(key, def), x => set({ [key]: x }), { type: 'color' });
    return section('Tab colours',
      h('div', { class: 'acp-sub' }, 'Active tab'),
      h('div', { class: 'acp-grid3' }, col('Background', '--tab-active-bg', '#0f3b33'), col('Text', '--tab-active-color', '#ffffff'), col('Border', '--tab-active-border', '#0f3b33')),
      h('div', { class: 'acp-sub' }, 'Other tabs'),
      h('div', { class: 'acp-grid3' }, col('Background', '--tab-bg', '#ffffff'), col('Text', '--tab-color', '#1f2a37'), col('Border', '--tab-border', '#d6dde8')));
  };

  // ---------- module editors ----------
  // Button icon: on / off, Start or End, icon, size, space, colour. Stored as CSS variables on the button.
  const buttonIcon = root => {
    const st = root.getStyle?.() || {};
    const on = has(root, 'maep-bi'), end = has(root, 'maep-bi-end');
    const icon = fromCssStr(st['--bi']) || '→';
    const sty = obj => root.addStyle(obj);
    const toggle = v => run(() => { if (v) { root.addClass('maep-bi'); if (!st['--bi']) sty({ '--bi': cssStr('→') }); } else root.removeClass(['maep-bi', 'maep-bi-end']); });
    const setPos = e => run(() => (e ? root.addClass('maep-bi-end') : root.removeClass('maep-bi-end')));
    return section('Button icon',
      check('Show an icon on this button', on, toggle),
      on ? h('div', { class: 'acp-seg' }, btn('⇤ Start (before text)', () => setPos(false), end ? '' : 'on'), btn('End (after text) ⇥', () => setPos(true), end ? 'on' : '')) : null,
      on ? iconPicker(icon, ic => sty({ '--bi': cssStr(ic) })) : null,
      on ? h('div', { class: 'acp-grid2' },
        field('Icon size (px)', parseInt(st['--bi-size']) || '', v => sty({ '--bi-size': v === '' ? '' : (Number(v) || 16) + 'px' }), { type: 'number', placeholder: 'auto' }),
        field('Space to text (px)', parseInt(st['--bi-gap']) || 8, v => sty({ '--bi-gap': (Number(v) || 0) + 'px' }), { type: 'number' }),
        field('Icon colour', st['--bi-color'] || '#ffffff', v => sty({ '--bi-color': v }), { type: 'color' }),
        btn('Same as text colour', () => run(() => sty({ '--bi-color': '' })), 'acp-chip')) : null);
  };

  // Hover look of a button / link (all screens): colours and a small lift. Full control: Styling → Hover.
  const buttonHover = root => {
    const id = root.getId();
    const hov = () => editor.Css.getRule('#' + id + ':hover')?.getStyle() || {};
    const cur = hov();
    const set = obj => run(() => {
      const base = editor.Css.getRule('#' + id);
      if (!(base?.getStyle()?.transition || root.getStyle()?.transition)) editor.Css.setRule('#' + id, { ...(base?.getStyle() || {}), transition: 'all .2s ease' });
      const next = { ...hov(), ...obj }; Object.keys(next).forEach(k => next[k] === '' && delete next[k]);
      editor.Css.setRule('#' + id + ':hover', next);
    });
    const lift = /translateY/.test(cur.transform || '');
    return section('Hover (mouse over)',
      h('div', { class: 'acp-grid2' },
        field('Hover background', cur['background-color'] || '#c9a14a', v => set({ 'background-color': v }), { type: 'color' }),
        field('Hover text colour', cur.color || '#ffffff', v => set({ color: v }), { type: 'color' })),
      check('Lift up a little on hover', lift, on => set(on ? { transform: 'translateY(-2px)', 'box-shadow': '0 8px 20px rgba(0,0,0,.18)' } : { transform: '', 'box-shadow': '' })),
      Object.keys(cur).length ? btn('Remove hover look', () => run(() => editor.Css.setRule('#' + id + ':hover', {})), 'acp-chip') : null,
      h('p', { class: 'acp-hint' }, 'For more (border, size, shadow…) choose Styling → "Hover (mouse over)".'));
  };

  // Menu (like WordPress → Menus), kept short: one line per item (label + ✎ + ✕).
  // ✎ opens that item's link and move / sub-item buttons. Layout and Look are folded.
  let menuOpen = -1, menuOpenRoot = null;
  const menuFold = { layout: false, look: false };
  const fold = (key, title, ...body) => {
    const d = h('details', { class: 'acp-sec acp-fold', open: menuFold[key] || null }, h('summary', { class: 'acp-sec-title' }, title), h('div', { class: 'acp-fold-body' }, ...body));
    d.addEventListener('toggle', () => { menuFold[key] = d.open; });
    return d;
  };
  // Flat list helpers: an item moves together with its sub items (like WordPress).
  const mEnd = (n, i) => { let k = i + 1; while (k < n.length && n[k].depth > n[i].depth) k++; return k; };
  const mPrev = (n, i) => { for (let k = i - 1; k >= 0; k--) { if (n[k].depth < n[i].depth) return -1; if (n[k].depth === n[i].depth) return k; } return -1; };
  const mNext = (n, i) => { const e = mEnd(n, i); return e < n.length && n[e].depth === n[i].depth ? e : -1; };
  const mMaxDepth = (n, i) => Math.max(...n.slice(i, mEnd(n, i)).map(x => x.depth));
  const mUp = n => i => { const p = mPrev(n, i); if (p < 0) return i; const blk = n.splice(i, mEnd(n, i) - i); n.splice(p, 0, ...blk); return p; };
  const mDown = n => i => { const q = mNext(n, i); if (q < 0) return i; const len = mEnd(n, i) - i, qEnd = mEnd(n, q); const blk = n.splice(i, len); n.splice(qEnd - len, 0, ...blk); return qEnd - len; };
  const mIn = n => i => { n.slice(i, mEnd(n, i)).forEach(x => { x.depth += 1; }); return i; };
  const mOut = n => i => {
    const d = n[i].depth; if (!d) return i;
    let p = i - 1; while (p >= 0 && n[p].depth !== d - 1) p--;
    const blk = n.splice(i, mEnd(n, i) - i).map(x => ({ ...x, depth: x.depth - 1 }));
    const at = mEnd(n, p); n.splice(at, 0, ...blk); return at;
  };
  const menuEditor = root => {
    const list = first(root, c => has(c, 'maep-menu-list'));
    const items = [];
    const walk = (ul, depth) => kids(ul).forEach(li => {
      if (!has(li, 'maep-mi')) return;
      const a = kids(li).find(k => tag(k) === 'a');
      const el = a?.getEl?.();
      items.push({ li, a, label: (el ? el.textContent : '').trim() || 'Menu item', href: attr(a, 'href') || '#', newTab: attr(a, 'target') === '_blank', depth });
      const sub = kids(li).find(k => has(k, 'maep-sub'));
      if (sub) walk(sub, depth + 1);
    });
    if (list) walk(list, 0);
    if (menuOpenRoot !== root) { menuOpenRoot = root; menuOpen = -1; }
    // Clicking a menu item on the page opens it here.
    const sel = editor.getSelected();
    const hit = items.findIndex(it => sel && (sel === it.a || sel === it.li));
    if (hit >= 0) menuOpen = hit;
    const write = next => {
      const at = list ? root.components().indexOf(list) : root.components().length;
      list?.remove();
      root.append(menuItemsHtml(next), { at });
    };
    const change = (fn, open) => run(() => {
      const next = items.map(({ a, li, ...x }) => ({ ...x })); const o = fn(next); menuOpen = open ?? (typeof o === 'number' ? o : menuOpen);
      const cur = editor.getSelected(); const inList = cur && list && [cur, ...(cur.parents?.() || [])].includes(list);
      write(next);
      if (inList) editor.select(root); // the old item is gone: keep editing the menu
    });
    const st = root.getStyle?.() || {};
    const sty = obj => root.addStyle(obj);

    const rows = items.map((it, i) => {
      const a = it.a, open = menuOpen === i;
      const canIn = mPrev(items, i) >= 0 && mMaxDepth(items, i) < 2;
      const canUp = mPrev(items, i) >= 0, canDown = mNext(items, i) >= 0;
      const label = h('input', { type: 'text', class: 'acp-mlabel', placeholder: 'Menu label', onInput: debounce(e => a && a.components(esc(e.target.value || 'Menu item')), 220) });
      label.value = it.label;
      const line = h('div', { class: 'acp-mline' },
        it.depth ? h('span', { class: 'acp-mdepth' }, '↳') : null,
        label,
        h('button', { type: 'button', class: 'acp-btn acp-mini' + (open ? ' on' : ''), title: open ? 'Close' : 'Link & move', onClick: () => { menuOpen = open ? -1 : i; render(); } }, open ? '▴' : '✎'),
        items.length > 1 ? h('button', { type: 'button', class: 'acp-btn acp-mini acp-del', title: 'Remove item', onClick: () => change(n => { const d = n[i].depth; n.splice(i, 1); for (let k = i; k < n.length && n[k].depth > d; k++) n[k].depth -= 1; return -1; }) }, '✕') : null);
      const more = open ? h('div', { class: 'acp-mmore' },
        a ? linkInput('Link', a) : null,
        h('div', { class: 'acp-quick' },
          btn('Plot map', () => { a?.addAttributes({ href: ctx.layoutUrl || '#' }); render(); }, 'acp-chip'),
          btn('WhatsApp', () => { a?.addAttributes({ href: 'https://wa.me/91' + (ctx.phone || '8838286576'), target: '_blank' }); render(); }, 'acp-chip'),
          btn('Call', () => { a?.addAttributes({ href: 'tel:+91' + (ctx.phone || '8838286576') }); render(); }, 'acp-chip')),
        check('Open in new tab', it.newTab, on => a && (on ? a.addAttributes({ target: '_blank', rel: 'noopener' }) : a.removeAttributes(['target', 'rel']))),
        h('div', { class: 'acp-mmove' },
          canUp ? h('button', { type: 'button', class: 'acp-btn acp-mini', title: 'Move up (with its sub items)', onClick: () => change(n => mUp(n)(i)) }, '↑') : null,
          canDown ? h('button', { type: 'button', class: 'acp-btn acp-mini', title: 'Move down (with its sub items)', onClick: () => change(n => mDown(n)(i)) }, '↓') : null,
          canIn ? h('button', { type: 'button', class: 'acp-btn acp-chip', title: 'Put it under the item above (drop-down)', onClick: () => change(n => mIn(n)(i)) }, '→ Sub item') : null,
          it.depth > 0 ? h('button', { type: 'button', class: 'acp-btn acp-chip', title: 'Move out one level', onClick: () => change(n => mOut(n)(i)) }, '← Move out') : null)) : null;
      return h('div', { class: 'acp-mrow' + (open ? ' open' : ''), style: it.depth ? 'margin-left:' + (it.depth * 16) + 'px' : null }, line, more);
    });

    const vertical = has(root, 'maep-menu-v'), burger = has(root, 'maep-menu-burger'), hasToggle = Boolean(first(root, c => has(c, 'maep-menu-toggle')));
    return [
      section('Menu items', h('div', { class: 'acp-mlist' }, ...rows),
        btn('+ Add item', () => change(n => { n.push({ label: 'New item', href: '#', depth: 0 }); return n.length - 1; }), 'acp-add'),
        h('p', { class: 'acp-hint' }, 'Type a name on each line. ✎ = link, move and "→ Sub item" (drop-down).')),
      fold('layout', 'Layout',
        h('div', { class: 'acp-seg' }, btn('Single line', () => run(() => root.removeClass('maep-menu-v')), vertical ? '' : 'on'), btn('Vertical', () => run(() => root.addClass('maep-menu-v')), vertical ? 'on' : '')),
        select('Align', String(st['--mn-align'] || 'flex-start'), [['flex-start', 'Left'], ['center', 'Center'], ['flex-end', 'Right'], ['space-between', 'Spread out']], v => sty({ '--mn-align': v })),
        check('☰ menu button on mobile', burger && hasToggle, on => run(() => {
          if (on) { root.addClass('maep-menu-burger'); if (!hasToggle) root.append('<button type="button" class="maep-menu-toggle" aria-label="Open menu" data-gjs-name="Mobile menu button">&#9776;</button>', { at: 0 }); }
          else root.removeClass(['maep-menu-burger', 'maep-menu-open']);
        }))),
      fold('look', 'Colours & size',
        h('div', { class: 'acp-grid2' },
          field('Text', st['--mn-color'] || '#1f2a37', v => sty({ '--mn-color': v }), { type: 'color' }),
          field('Hover', st['--mn-hover'] || '#c9a14a', v => sty({ '--mn-hover': v }), { type: 'color' }),
          field('Drop-down bg', st['--mn-sub-bg'] || '#ffffff', v => sty({ '--mn-sub-bg': v }), { type: 'color' }),
          field('Drop-down text', st['--mn-sub-color'] || '#1f2a37', v => sty({ '--mn-sub-color': v }), { type: 'color' }),
          field('Bar background', st['--mn-bg'] && st['--mn-bg'] !== 'transparent' ? st['--mn-bg'] : '#ffffff', v => sty({ '--mn-bg': v }), { type: 'color' }),
          btn('No bar background', () => run(() => sty({ '--mn-bg': 'transparent' })), 'acp-chip'),
          field('Font size (px)', parseInt(st['--mn-size']) || 15, v => sty({ '--mn-size': (Number(v) || 15) + 'px' }), { type: 'number' }),
          field('Space (px)', parseInt(st['--mn-gap']) || 22, v => sty({ '--mn-gap': (Number(v) || 0) + 'px' }), { type: 'number' }),
          select('Weight', String(st['--mn-weight'] || '600'), [['400', 'Normal'], ['600', 'Semi bold'], ['700', 'Bold'], ['800', 'Extra bold']], v => sty({ '--mn-weight': v })))),
    ];
  };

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
      const hasPrev = navs.some(n => has(n, 'maep-prev')), hasNext = navs.some(n => has(n, 'maep-next'));
      const arrowsOn = hasPrev && hasNext && navs.every(n => (n.getStyle?.().display || '') !== 'none');
      const setArrows = on => run(() => {
        if (on) {
          if (!hasPrev) root.append('<button class="maep-nav maep-prev" type="button" data-gjs-name="Previous arrow">‹</button>', { at: 0 });
          if (!hasNext) root.append('<button class="maep-nav maep-next" type="button" data-gjs-name="Next arrow">›</button>');
        }
        find(root, c => has(c, 'maep-nav')).forEach(n => n.addStyle({ display: on ? '' : 'none' }));
      });
      const auto = attr(root, 'data-autoplay');
      const per = ['2', '3', '4'].find(n => has(root, 'maep-per-' + n)) || (has(root, 'maep-slider') ? '3' : '1');
      return [
        section('Settings',
          check('Auto play (slides move by themselves)', auto != null, on => run(() => (on ? root.addAttributes({ 'data-autoplay': '4500' }) : root.removeAttributes('data-autoplay')))),
          auto != null ? field('Seconds per slide', String(Math.round(Number(auto) / 1000) || 4), v => { const n = Math.max(2.5, Number(v) || 4); root.addAttributes({ 'data-autoplay': String(Math.round(n * 1000)) }); }, { type: 'number' }) : null,
          check('Show arrows', arrowsOn, setArrows),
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
            btn('Switch to pop-up gallery', () => { const parent = root.parent(); const at = parent.components().indexOf(root); const umWas = umOn(); const [n] = parent.append(galleryHtml(imgs, 5), { at }); root.remove(); umOff(umWas); editor.select(n); }, 'acp-add')),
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
      const isMk = c => tag(c) === 'b' || attr(c, 'data-marker') != null || c.get('name') === 'Number';
      let mk = kids(root).find(isMk);
      const hidden = mk && (mk.getStyle?.().display === 'none' || attr(mk, 'data-marker') === 'none');
      const mode = !mk ? 'none' : hidden ? 'none' : (attr(mk, 'data-marker') || 'number');
      const st = mk?.getStyle?.() || {};
      // Marker deleted: make a new one at the top, copying the look of another feature card's marker.
      const createMarker = () => {
        const donor = editor.getWrapper().find('[data-maep="feature"], .lb-feature').filter(c => c !== root).map(c => kids(c).find(isMk)).find(Boolean);
        const [n] = donor ? root.append(donor.clone(), { at: 0 }) : root.append('<b data-gjs-name="Number" data-marker="number" style="display:block;font-size:26px;font-weight:800;color:#c9a14a;margin-bottom:10px">01</b>', { at: 0 });
        n.addStyle({ display: '' }); n.removeAttributes(['data-number']);
        return n;
      };
      // Number for this card from its place among the feature cards around it (01, 02, 03 …).
      const autoNum = () => {
        const sel = '[data-maep="feature"], .lb-feature';
        let anc = root.parent(); while (anc && anc.find(sel).length < 2) anc = anc.parent();
        const list = anc ? anc.find(sel) : [root];
        return String(Math.max(1, list.indexOf(root) + 1)).padStart(2, '0');
      };
      const setMode = m => run(() => {
        if (m !== 'none' && !mk) mk = createMarker();
        if (!mk) return;
        if (m === 'number') { mk.removeClass('maep-feat-ico'); mk.addAttributes({ 'data-marker': 'number' }); mk.components(esc(attr(mk, 'data-number') || autoNum())); mk.addStyle({ display: '' }); }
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
          !mk ? h('p', { class: 'acp-hint' }, 'This card has no top marker. Choose Number, Icon or Image icon to add it back.') : null,
          mk && mode === 'number' ? field('Number / text', readText(mkText), v => { writeText(mkText, v); mk.addAttributes({ 'data-number': v }); }) : null,
          mode === 'icon' ? iconPicker(attr(mk, 'data-icon') || (mk.getEl?.()?.textContent || '★').trim(), ic => { mk.addAttributes({ 'data-icon': ic }); mk.components(esc(ic)); }) : null,
          mode === 'image' ? imageField('Icon image', () => attr(mk, 'data-img') || '', v => { mk.addAttributes({ 'data-img': v }); mk.components('<img src="' + esc(v) + '" alt="">'); }) : null,
          ['icon', 'image'].includes(mode) ? h('div', { class: 'acp-grid2' },
            field('Icon colour', st['--fi-color'] || '#c9a14a', v => mk.addStyle({ '--fi-color': v }), { type: 'color' }),
            field('Circle colour', st['--fi-bg'] || '#f3ead2', v => mk.addStyle({ '--fi-bg': v }), { type: 'color' }),
            field('Icon size (px)', parseInt(st['--fi-size']) || 28, v => mk.addStyle({ '--fi-size': (Number(v) || 28) + 'px' }), { type: 'number' }),
            select('Shape', st['--fi-radius'] === '12px' ? 'rounded' : st['--fi-radius'] === '0' ? 'none' : 'circle', [['circle', 'Circle'], ['rounded', 'Rounded square'], ['none', 'No background']], v => mk.addStyle(v === 'none' ? { '--fi-radius': '0', '--fi-bg': 'transparent' } : { '--fi-radius': v === 'rounded' ? '12px' : '50%', '--fi-bg': st['--fi-bg'] && st['--fi-bg'] !== 'transparent' ? st['--fi-bg'] : '#f3ead2' }))) : null),
        textFields(root, { title: 'Feature card texts', skip: mk ? [mk] : [] }),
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
          const umWas = umOn(); const [n] = parent.append(html, { at }); root.remove(); umOff(umWas);
          editor.select(n);
        })),
      ];
    },
    button(root) {
      const isA = tag(root) === 'a';
      return [textFields(root, { title: 'Button text' }), isA ? section('Link', ...linkFields(root)) : null, buttonIcon(root), buttonHover(root)];
    },
    menu(root) { return menuEditor(root); },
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
        buttonIcon(root),
        buttonHover(root),
      ];
    },
    call(root) {
      const num = digits(attr(root, 'href')).slice(-10);
      return [textFields(root, { title: 'Button text' }), section('Phone', field('Phone number (10 digits)', num, v => root.addAttributes({ href: 'tel:+91' + digits(v).slice(-10) }), { type: 'tel' })), buttonIcon(root), buttonHover(root)];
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
      const bulkVideos = bulkZone({ title: 'Upload videos', label: '⬆ Upload videos (one or many)', accept: 'video/mp4,video/webm,video/quicktime',
        hint: 'MP4 / WEBM / MOV up to 50 MB each. One video: it goes here. Several videos: this becomes a Video grid (5 per row).',
        onDone: ok => {
          if (ok.length === 1) return run(() => { root.set('provider', 'so'); root.set('src', ok[0].src); root.addAttributes({ src: ok[0].src }); });
          const parent = root.parent(); if (!parent) return;
          const list = (hasVideo ? [root.get('provider') === 'so' ? root.get('src') : 'https://youtu.be/' + id] : []).concat(ok.map(o => o.src));
          const at = parent.components().indexOf(root);
          const umWas = umOn(); const [g] = parent.append(videoGridHtml(list, 5), { at }); root.remove(); umOff(umWas);
          editor.select(g);
        } });
      return [bulkVideos, section('Video',
        field('YouTube / video link', src, v => {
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
      const P = [['facebook', 'Facebook link'], ['instagram', 'Instagram link'], ['youtube', 'YouTube link'], ['whatsapp', 'WhatsApp number'], ['phone', 'Phone number']];
      const linkOf = k => links.find(a => has(a, 'lb-soc-' + k) || attr(a, 'aria-label') === k);
      const hrefFor = (k, v) => { v = String(v || '').trim(); if (!v) return ''; if (k === 'whatsapp') return digits(v) ? 'https://wa.me/91' + digits(v).slice(-10) : ''; if (k === 'phone') return digits(v) ? 'tel:+91' + digits(v).slice(-10) : ''; return /^https?:\/\//i.test(v) ? v : 'https://' + v; };
      const showVal = (k, a) => { const h0 = attr(a, 'href') || ''; return ['whatsapp', 'phone'].includes(k) ? digits(h0).slice(-10) : h0; };
      const others = links.filter(a => !P.some(([k]) => a === linkOf(k)));
      return [section('Social icons',
        ...P.map(([k, label]) => {
          const a = linkOf(k);
          return field(label + (a ? '' : ' (not shown)'), a ? showVal(k, a) : '', v => {
            const href = hrefFor(k, v);
            const cur = linkOf(k);
            if (!href) { if (cur) run(() => cur.remove()); return; }
            if (cur) cur.addAttributes({ href });
            else if (socialHtml) run(() => { const order = P.map(([x]) => x); const before = order.slice(0, order.indexOf(k)).map(linkOf).filter(Boolean); const at = before.length ? root.components().indexOf(before[before.length - 1]) + 1 : 0; root.append(socialHtml(k, href), { at }); });
          }, { type: ['whatsapp', 'phone'].includes(k) ? 'tel' : 'text', placeholder: ['whatsapp', 'phone'].includes(k) ? '10 digit number' : 'https://…' });
        }),
        ...others.map((a, i) => field(attr(a, 'aria-label') || 'Link ' + (i + 1), attr(a, 'href') || '', v => a.addAttributes({ href: v }))),
        h('p', { class: 'acp-hint' }, 'Type a link to show that icon. Clear the box to hide it.'))];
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
