// Shared building blocks for the Layout Landing page builder.
// The same renderer draws the editor canvas and the public /<project> page.
import React, { useState } from 'react';
import './landingBlocks.css';

export const uid = () => Math.random().toString(36).slice(2, 10);
const text = v => (v == null ? '' : String(v));
const safeUrl = v => (/^(https?:)?\/\//i.test(text(v).trim()) || text(v).trim().startsWith('/') ? text(v).trim() : '');
const digits = v => text(v).replace(/\D/g, '');

export const LAYOUT_DEFAULTS = { bg: '#f6f3ec', textColor: '#1f2a37', accent: '#0f3b33', gold: '#c9a14a', width: 1120, font: 'inherit' };

// ---------- block catalogue ----------
export const BLOCKS = {
  title: { label: 'Title', icon: 'T', make: () => ({ props: { text: 'Your heading here', level: 'h2' }, style: { align: 'left', size: 34, weight: 800 } }) },
  text: { label: 'Text', icon: '≡', make: () => ({ props: { text: 'Write a few lines about this project. Use a new line for a new paragraph.' }, style: { align: 'left', size: 16 } }) },
  image: { label: 'Image', icon: '▣', make: () => ({ props: { src: '', alt: '', link: '' }, style: { align: 'center', width: 100, radius: 14 } }) },
  video: { label: 'Video', icon: '▶', make: () => ({ props: { url: '' }, style: { radius: 14 } }) },
  button: { label: 'Button', icon: '⬭', make: () => ({ props: { label: 'View Layout', action: 'layout', value: '' }, style: { align: 'left', bg: '', color: '#ffffff', radius: 30, full: false } }) },
  social: { label: 'Social', icon: '⤴', make: () => ({ props: { facebook: '', instagram: '', youtube: '', whatsapp: '', phone: '' }, style: { align: 'center' } }) },
  html: { label: 'HTML', icon: '</>', make: () => ({ props: { code: '<p style="font-family:sans-serif">Custom HTML</p>', height: 200 }, style: {} }) },
  divider: { label: 'Divider', icon: '—', make: () => ({ props: {}, style: { color: '#d9d3c4', thickness: 1, width: 100 } }) },
  spacer: { label: 'Spacer', icon: '↕', make: () => ({ props: { height: 40 }, style: {} }) },
  layoutMap: { label: 'Plot Map', icon: '▦', make: () => ({ props: { height: 560, mode: 'embed' }, style: { radius: 16 } }) },
  location: { label: 'Location', icon: '⌖', make: () => ({ props: { query: '', height: 360 }, style: { radius: 16 } }) },
  enquiry: { label: 'Enquiry Form', icon: '✉', make: () => ({ props: { heading: 'Get plot details', whatsapp: '', button: 'Send on WhatsApp', sizes: '600 sq.ft, 900 sq.ft, 1200 sq.ft, 1500+ sq.ft' }, style: { bg: '#ffffff', radius: 18 } }) },
  feature: { label: 'Feature Card', icon: '★', make: () => ({ props: { icon: '01', title: 'Feature title', text: 'Short description of this benefit.' }, style: { bg: '#ffffff', radius: 18, align: 'left' } }) },
};
export const BLOCK_ORDER = ['title', 'text', 'image', 'video', 'button', 'social', 'html', 'divider', 'spacer', 'feature', 'layoutMap', 'location', 'enquiry'];
export const newBlock = type => ({ id: uid(), type, ...JSON.parse(JSON.stringify(BLOCKS[type].make())) });

export const SECTIONS = [
  { key: '1', label: '1 Column', hint: 'Full width single column', cols: [100] },
  { key: '2', label: '2 Columns', hint: '50/50 split', cols: [50, 50] },
  { key: '3', label: '3 Columns', hint: 'Equal three columns', cols: [33.333, 33.333, 33.334] },
  { key: '4', label: '4 Columns', hint: 'Four equal columns', cols: [25, 25, 25, 25] },
  { key: '64', label: '2 Columns (60/40)', hint: '60% left, 40% right', cols: [60, 40] },
  { key: '46', label: '2 Columns (40/60)', hint: '40% left, 60% right', cols: [40, 60] },
  { key: '252', label: '3 Columns (25/50/25)', hint: 'Sidebar, content, sidebar', cols: [25, 50, 25] },
];
export const newRow = (widths, blocks = []) => ({
  id: uid(), style: { bg: '', bgImage: '', overlay: 0, padY: 48, padX: 24, full: false, valign: 'top', gap: 24 },
  cols: widths.map((w, i) => ({ id: uid(), width: w, blocks: blocks[i] || [] })),
});
export const makeBlock = (type, props = {}, style = {}) => { const b = newBlock(type); b.props = { ...b.props, ...props }; b.style = { ...b.style, ...style }; return b; };
const B = makeBlock;

// Ready-made sections for a land project page.
export const PREBUILT = [
  { key: 'hero', label: 'Hero banner', hint: 'Big title, intro and buttons on a photo', make: p => { const r = newRow([60, 40], [[
      B('text', { text: 'MARY ANN ELITE PROPERTIES' }, { size: 12, color: '#e9c97a', weight: 800, letter: 3 }),
      B('title', { text: p.name, level: 'h1' }, { size: 52, color: '#ffffff' }),
      B('text', { text: p.location ? p.location + '\nDTCP approved plots with clear title. Explore the live plot map and book a site visit.' : 'Explore the live plot map and book a site visit.' }, { size: 18, color: '#f1efe8' }),
      B('button', { label: 'View Layout', action: 'layout' }, { bg: '#c9a14a', color: '#1b1b1b' }),
      B('button', { label: 'WhatsApp us', action: 'whatsapp', value: '8838286576' }, { bg: '#25d366' }),
    ], [B('enquiry', { whatsapp: '8838286576' })]]); r.style = { ...r.style, bg: '#0f3b33', padY: 96, valign: 'center' }; return r; } },
  { key: 'highlights', label: 'Highlights (3 cards)', hint: 'Three benefit cards', make: () => [
      newRow([100], [[B('title', { text: 'Why choose this project?' }, { align: 'center' })]]),
      newRow([33.333, 33.333, 33.334], [[B('feature', { icon: '01', title: 'Clear title', text: 'DTCP approved layout with verified documents.' })], [B('feature', { icon: '02', title: 'Good connectivity', text: 'Easy access to main road, schools and markets.' })], [B('feature', { icon: '03', title: 'Easy booking', text: 'Book with a small advance and flexible EMI.' })]]),
    ] },
  { key: 'map', label: 'Live plot map', hint: 'Interactive layout with availability', make: () => newRow([100], [[B('title', { text: 'Live plot availability' }, { align: 'center' }), B('text', { text: 'Tap any plot to see its size and status.' }, { align: 'center' }), B('layoutMap')]]) },
  { key: 'gallery', label: 'Photo gallery', hint: 'Three site photos', make: () => newRow([33.333, 33.333, 33.334], [[B('image')], [B('image')], [B('image')]]) },
  { key: 'location', label: 'Location + text', hint: 'Google map with directions text', make: p => newRow([40, 60], [[B('title', { text: 'Project location' }), B('text', { text: (p.location || 'Madurai, Tamil Nadu') + '\nNear schools, hospitals and the main bus route.' }), B('button', { label: 'Book Site Visit', action: 'whatsapp', value: '8838286576' })], [B('location', { query: p.location || p.name })]]) },
  { key: 'enquiry', label: 'Enquiry section', hint: 'Text with a WhatsApp enquiry form', make: () => { const r = newRow([50, 50], [[B('title', { text: 'Book your plot today' }, { color: '#ffffff' }), B('text', { text: 'Share your name and number. Our team will call you with prices, approvals and site-visit details.' }, { color: '#e8efe9' }), B('social', { whatsapp: '8838286576', phone: '8838286576' }, { align: 'left' })], [B('enquiry', { whatsapp: '8838286576' })]]); r.style = { ...r.style, bg: '#0f3b33', valign: 'center' }; return r; } },
  { key: 'contact', label: 'Contact footer', hint: 'Call and WhatsApp buttons', make: () => { const r = newRow([100], [[B('text', { text: 'Mary Ann Elite Properties · 88382 86576 · 96762 22700' }, { align: 'center', size: 15 }), B('button', { label: 'Call now', action: 'call', value: '8838286576' }, { align: 'center' })]]); r.style = { ...r.style, bg: '#ece6d6', padY: 32 }; return r; } },
];
export const starterPage = p => ({
  version: 1, settings: { ...LAYOUT_DEFAULTS },
  rows: [PREBUILT[0].make(p), ...PREBUILT[1].make(p), PREBUILT[2].make(p), PREBUILT[3].make(p), PREBUILT[4].make(p), PREBUILT[6].make(p)],
});
export const emptyPage = () => ({ version: 1, settings: { ...LAYOUT_DEFAULTS }, rows: [] });

// ---------- rendering ----------
function videoEmbed(url) {
  const u = text(url).trim();
  const yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{6,})/);
  if (yt) return { kind: 'iframe', src: 'https://www.youtube.com/embed/' + yt[1] };
  const vm = u.match(/vimeo\.com\/(\d+)/);
  if (vm) return { kind: 'iframe', src: 'https://player.vimeo.com/video/' + vm[1] };
  return safeUrl(u) ? { kind: 'video', src: u } : null;
}
const Placeholder = ({ children }) => <div className="lb-placeholder">{children}</div>;

function buttonHref(props, ctx) {
  const v = text(props.value).trim();
  if (props.action === 'layout') return ctx.layoutUrl;
  if (props.action === 'call') return digits(v) ? 'tel:+91' + digits(v).slice(-10) : '';
  if (props.action === 'whatsapp') return digits(v) ? 'https://wa.me/91' + digits(v).slice(-10) + '?text=' + encodeURIComponent('Hi, I am interested in ' + ctx.projectName + '.') : '';
  return safeUrl(v);
}

function EnquiryForm({ props, ctx, editing }) {
  const [msg, setMsg] = useState('');
  const sizes = text(props.sizes).split(',').map(s => s.trim()).filter(Boolean);
  const submit = e => {
    e.preventDefault();
    if (editing) return;
    const f = new FormData(e.currentTarget), name = text(f.get('name')).trim(), phone = text(f.get('phone')).trim(), size = text(f.get('size'));
    if (!name || !/^[0-9+\s-]{10,15}$/.test(phone)) { setMsg('Please enter your name and a valid phone number.'); return; }
    const to = digits(props.whatsapp).slice(-10);
    const body = 'Hi, I am ' + name + '. Phone: ' + phone + (size ? '. Plot size: ' + size : '') + '. I am interested in ' + ctx.projectName + '. Please call me.';
    if (to) window.open('https://wa.me/91' + to + '?text=' + encodeURIComponent(body), '_blank');
    setMsg(to ? 'Your enquiry is ready. Please press Send in WhatsApp.' : 'Thank you. Please call our team.');
    e.currentTarget.reset();
  };
  return <form className="lb-enquiry" onSubmit={submit} noValidate data-maep-enquiry="" data-whatsapp={digits(props.whatsapp).slice(-10)} data-project={ctx.projectName}>
    {props.heading && <h3>{props.heading}</h3>}
    <label>Your name<input name="name" autoComplete="name" /></label>
    <label>Phone / WhatsApp<input name="phone" type="tel" inputMode="tel" autoComplete="tel" /></label>
    {sizes.length > 0 && <label>Plot size<select name="size" defaultValue=""><option value="">Select</option>{sizes.map(s => <option key={s}>{s}</option>)}</select></label>}
    <button type="submit">{props.button || 'Send'}</button>
    {msg && <p className="lb-form-msg">{msg}</p>}
  </form>;
}

export const ICONS = {
  facebook: <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H8v4h2v8h4v-8h3l1-4h-4V8z" />,
  instagram: <><rect x="4" y="4" width="16" height="16" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17" cy="7" r="1.2" /></>,
  youtube: <path d="M21 8.5a3 3 0 0 0-2-2C17 6 12 6 12 6s-5 0-7 .5a3 3 0 0 0-2 2A30 30 0 0 0 2.6 12 30 30 0 0 0 3 15.5a3 3 0 0 0 2 2c2 .5 7 .5 7 .5s5 0 7-.5a3 3 0 0 0 2-2 30 30 0 0 0 .4-3.5 30 30 0 0 0-.4-3.5zM10 15V9l5 3-5 3z" />,
  whatsapp: <path d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.5-1.2A9 9 0 1 0 12 3zm4.6 12.6c-.2.6-1.2 1.1-1.7 1.1s-1 .3-3.4-.7a8 8 0 0 1-3.3-3c-.3-.4-.9-1.4-.9-2.4s.6-1.6.8-1.8c.2-.2.5-.3.6-.3h.5c.2 0 .4 0 .6.5l.8 1.9c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2 1.2 1 2 1.2 2.3 1.4.3.1.5.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.9.9c.3.1.4.2.5.3 0 .1 0 .7-.3 1.3z" />,
  phone: <path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2z" />,
};
function Social({ props }) {
  const links = [
    ['facebook', safeUrl(props.facebook)], ['instagram', safeUrl(props.instagram)], ['youtube', safeUrl(props.youtube)],
    ['whatsapp', digits(props.whatsapp) ? 'https://wa.me/91' + digits(props.whatsapp).slice(-10) : ''], ['phone', digits(props.phone) ? 'tel:+91' + digits(props.phone).slice(-10) : ''],
  ].filter(([, href]) => href);
  if (!links.length) return <Placeholder>Add social links in Styling</Placeholder>;
  return <div className="lb-social">{links.map(([k, href]) => <a key={k} className={'lb-soc lb-soc-' + k} href={href} target="_blank" rel="noreferrer" aria-label={k}><svg viewBox="0 0 24 24" fill="currentColor">{ICONS[k]}</svg></a>)}</div>;
}

export function Block({ block, ctx, editing = false }) {
  const { type, props = {}, style = {} } = block;
  const s = {
    textAlign: style.align, color: style.color || undefined, fontSize: style.size ? style.size + 'px' : undefined,
    fontWeight: style.weight || undefined, letterSpacing: style.letter ? style.letter + 'px' : undefined,
  };
  switch (type) {
    case 'title': { const Tag = ['h1', 'h2', 'h3'].includes(props.level) ? props.level : 'h2'; return <Tag className="lb-title" style={s}>{text(props.text)}</Tag>; }
    case 'text': return <div className="lb-text" style={s}>{text(props.text).split('\n').map((line, i) => <p key={i}>{line || ' '}</p>)}</div>;
    case 'image': {
      const src = safeUrl(props.src);
      if (!src) return <Placeholder>Add an image in Styling</Placeholder>;
      const img = <img src={src} alt={text(props.alt)} style={{ width: (style.width || 100) + '%', borderRadius: (style.radius ?? 0) + 'px' }} loading="lazy" />;
      return <div className="lb-image" style={{ textAlign: style.align || 'center' }}>{safeUrl(props.link) && !editing ? <a href={safeUrl(props.link)}>{img}</a> : img}</div>;
    }
    case 'video': {
      const v = videoEmbed(props.url);
      if (!v) return <Placeholder>Paste a YouTube or video link in Styling</Placeholder>;
      return <div className="lb-video" style={{ borderRadius: (style.radius ?? 0) + 'px' }}>{v.kind === 'iframe' ? <iframe src={v.src} title="Video" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" allowFullScreen style={editing ? { pointerEvents: 'none' } : undefined} /> : <video src={v.src} controls playsInline />}</div>;
    }
    case 'button': {
      const href = buttonHref(props, ctx);
      const a = <a className="lb-button" href={editing ? undefined : href || undefined} target={props.action === 'link' || props.action === 'whatsapp' ? '_blank' : undefined} rel="noreferrer"
        style={{ background: style.bg || ctx.accent, color: style.color || '#fff', borderRadius: (style.radius ?? 30) + 'px', width: style.full ? '100%' : undefined }}>{text(props.label) || 'Button'}</a>;
      return <div className="lb-button-wrap" style={{ textAlign: style.align || 'left' }}>{a}</div>;
    }
    case 'social': return <div style={{ textAlign: style.align || 'center' }}><Social props={props} /></div>;
    case 'html': return <iframe className="lb-html" title="Custom HTML" sandbox="allow-scripts allow-popups" srcDoc={text(props.code)} style={{ height: (props.height || 200) + 'px', pointerEvents: editing ? 'none' : undefined }} />;
    case 'divider': return <div style={{ textAlign: 'center' }}><hr className="lb-divider" style={{ borderTopColor: style.color || '#d9d3c4', borderTopWidth: (style.thickness || 1) + 'px', width: (style.width || 100) + '%' }} /></div>;
    case 'spacer': return <div style={{ height: (props.height || 40) + 'px' }} className={editing ? 'lb-spacer-edit' : undefined} />;
    case 'feature': return <div className="lb-feature" style={{ background: style.bg || '#fff', borderRadius: (style.radius ?? 18) + 'px', textAlign: style.align, color: style.color || undefined }}>
      {props.icon && <b style={{ color: ctx.gold }}>{text(props.icon)}</b>}<h3>{text(props.title)}</h3><p>{text(props.text)}</p></div>;
    case 'layoutMap': return props.mode === 'button'
      ? <div className="lb-button-wrap" style={{ textAlign: 'center' }}><a className="lb-button" href={editing ? undefined : ctx.layoutUrl} style={{ background: ctx.accent }}>Open live plot map ↗</a></div>
      : <div className="lb-embed" style={{ borderRadius: (style.radius ?? 16) + 'px', height: (props.height || 560) + 'px' }}>
        <iframe src={ctx.layoutUrl} title={ctx.projectName + ' plot map'} loading="lazy" style={editing ? { pointerEvents: 'none' } : undefined} />
        {!editing && <a className="lb-embed-open" href={ctx.layoutUrl}>Open full screen ↗</a>}</div>;
    case 'location': {
      const q = text(props.query).trim();
      if (!q) return <Placeholder>Type the location or Google Maps address in Styling</Placeholder>;
      const src = 'https://maps.google.com/maps?q=' + encodeURIComponent(q) + '&z=14&output=embed';
      return <div className="lb-embed" style={{ borderRadius: (style.radius ?? 16) + 'px', height: (props.height || 360) + 'px' }}><iframe src={src} title="Location map" loading="lazy" style={editing ? { pointerEvents: 'none' } : undefined} /></div>;
    }
    case 'enquiry': return <div className="lb-enquiry-card" style={{ background: style.bg || '#fff', borderRadius: (style.radius ?? 18) + 'px' }}><EnquiryForm props={props} ctx={ctx} editing={editing} /></div>;
    default: return null;
  }
}

export function rowStyle(row) {
  const st = row.style || {};
  const bgImage = safeUrl(st.bgImage);
  return {
    background: bgImage ? `linear-gradient(rgba(0,0,0,${(st.overlay ?? 0) / 100}),rgba(0,0,0,${(st.overlay ?? 0) / 100})),url("${bgImage}") center/cover` : st.bg || undefined,
    paddingTop: (st.padY ?? 48) + 'px', paddingBottom: (st.padY ?? 48) + 'px',
  };
}
export const innerStyle = (row, settings) => ({
  maxWidth: row.style?.full ? 'none' : (settings.width || 1120) + 'px', paddingLeft: (row.style?.padX ?? 24) + 'px', paddingRight: (row.style?.padX ?? 24) + 'px',
  gap: (row.style?.gap ?? 24) + 'px', alignItems: { top: 'flex-start', center: 'center', bottom: 'flex-end' }[row.style?.valign || 'top'],
});

// Public page renderer.
export function BuilderPageView({ page, ctx }) {
  const st = { ...LAYOUT_DEFAULTS, ...(page.settings || {}) };
  const c = { ...ctx, accent: st.accent, gold: st.gold };
  return <main className="lb-page" style={{ background: st.bg, color: st.textColor, fontFamily: st.font }}>
    {(page.rows || []).map(row => <section key={row.id} className="lb-row" style={rowStyle(row)}>
      <div className="lb-row-inner" style={innerStyle(row, st)}>
        {row.cols.map(col => <div key={col.id} className="lb-col" style={{ flexBasis: col.width + '%', '--w': col.width + '%' }}>
          {col.blocks.map(b => <div key={b.id} className="lb-block" style={{ paddingTop: (b.style?.padY ?? 8) + 'px', paddingBottom: (b.style?.padY ?? 8) + 'px' }}><Block block={b} ctx={c} /></div>)}
        </div>)}
      </div>
    </section>)}
  </main>;
}
