// Interactive pieces for Advanced editor pages: accordion, tabs, carousel/slider, cards.
// The same CSS goes into the page; the same click handling runs in the editor canvas and on the public page.

const LIST_CSS_TEXT = '.maep-list{list-style:none;padding:0;margin:0;display:grid;row-gap:var(--li-gap,10px);column-gap:24px;grid-template-columns:repeat(var(--li-cols,1),minmax(0,1fr))}.maep-list>li{display:flex;align-items:flex-start;column-gap:var(--li-space,10px);line-height:1.5}.maep-list>li::before{content:var(--li-icon,"\\2713");color:var(--li-color,#c9a14a);font-size:var(--li-size,1em);font-weight:700;flex:none;line-height:1.5;min-width:1em;text-align:center}.maep-list.maep-ico-circle>li::before{background-color:var(--li-bg,#f3ead2);border-radius:50%;width:1.9em;height:1.9em;min-width:1.9em;display:inline-flex;align-items:center;justify-content:center;line-height:1}.maep-list.maep-ico-square>li::before{background-color:var(--li-bg,#f3ead2);border-radius:6px;width:1.9em;height:1.9em;min-width:1.9em;display:inline-flex;align-items:center;justify-content:center;line-height:1}.maep-list.maep-ord{counter-reset:mli}.maep-list.maep-ord>li{counter-increment:mli}.maep-ord-decimal>li::before{content:counter(mli) "."}.maep-ord-zero>li::before{content:counter(mli,decimal-leading-zero)}.maep-ord-alpha>li::before{content:counter(mli,lower-alpha) ")"}.maep-ord-roman>li::before{content:counter(mli,upper-roman) "."}@media(max-width:760px){.maep-list{grid-template-columns:1fr}}.maep-feat-ico{display:inline-flex!important;align-items:center;justify-content:center;width:var(--fi-box,56px);height:var(--fi-box,56px);border-top-left-radius:var(--fi-radius,50%);border-top-right-radius:var(--fi-radius,50%);border-bottom-left-radius:var(--fi-radius,50%);border-bottom-right-radius:var(--fi-radius,50%);background-color:var(--fi-bg,#f3ead2);color:var(--fi-color,#c9a14a);font-size:var(--fi-size,28px);line-height:1;margin-bottom:12px}.maep-feat-ico img{width:60%;height:60%;object-fit:contain}';
export const LIST_CSS = LIST_CSS_TEXT;
const TAB_VAR_CSS_TEXT = '.maep-tab{background-color:var(--tab-bg,#fff);color:var(--tab-color,#1f2a37);border-top-color:var(--tab-border,#d6dde8);border-right-color:var(--tab-border,#d6dde8);border-bottom-color:var(--tab-border,#d6dde8);border-left-color:var(--tab-border,#d6dde8)}.maep-tab.is-active{background-color:var(--tab-active-bg,#0f3b33);color:var(--tab-active-color,#fff);border-top-color:var(--tab-active-border,#0f3b33);border-right-color:var(--tab-active-border,#0f3b33);border-bottom-color:var(--tab-active-border,#0f3b33);border-left-color:var(--tab-active-border,#0f3b33)}';
export const TAB_VAR_CSS = TAB_VAR_CSS_TEXT;
const PER_CSS_TEXT = '.maep-per-2 .maep-slide{flex:0 0 calc((100% - 16px)/2)}.maep-per-3 .maep-slide{flex:0 0 calc((100% - 32px)/3)}.maep-per-4 .maep-slide{flex:0 0 calc((100% - 48px)/4)}@media(max-width:760px){.maep-slider.maep-per-2 .maep-slide,.maep-slider.maep-per-3 .maep-slide,.maep-slider.maep-per-4 .maep-slide{flex:0 0 85%}}';
export const PER_CSS = PER_CSS_TEXT;
export const WIDGET_CSS = `
.maep-acc{display:grid;gap:10px}
.maep-acc details{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:0 18px}
.maep-acc summary{cursor:pointer;font-weight:700;padding:16px 0;list-style:none;display:flex;justify-content:space-between;gap:12px}
.maep-acc summary::-webkit-details-marker{display:none}
.maep-acc summary::after{content:'+';font-size:20px;line-height:1;color:#c9a14a}
.maep-acc details[open] summary::after{content:'–'}
.maep-acc details>div{padding:0 0 16px;line-height:1.6;color:#475569}
.maep-tabs{display:flex;flex-direction:column;gap:14px}
.maep-tabs-v{flex-direction:row}
.maep-tab-list{display:flex;gap:8px;flex-wrap:wrap}
.maep-tabs-v .maep-tab-list{flex-direction:column;flex:0 0 220px}
.maep-tab{border:1px solid #d6dde8;background:#fff;color:#1f2a37;padding:12px 18px;border-radius:10px;font:inherit;font-weight:700;cursor:pointer;text-align:left}
.maep-tab.is-active{background:#0f3b33;border-color:#0f3b33;color:#fff}
.maep-tab-panels{flex:1;min-width:0}
.maep-tab-panel{display:none;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:22px;line-height:1.6}
.maep-tab-panel.is-active{display:block}
.maep-carousel{position:relative}
.maep-track{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none;padding:4px}
.maep-track::-webkit-scrollbar{display:none}
.maep-slide{flex:0 0 100%;scroll-snap-align:start;position:relative;border-radius:16px;overflow:hidden;min-height:120px}
.maep-slider .maep-slide{flex:0 0 calc((100% - 32px)/3)}
.maep-slide img{width:100%;height:100%;object-fit:cover;display:block;min-height:260px}
.maep-caption{position:absolute;left:0;right:0;bottom:0;padding:18px 22px;color:#fff;background:linear-gradient(transparent,rgba(0,0,0,.65));font-weight:700}
.maep-nav{position:absolute;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;border:0;background:rgba(255,255,255,.92);box-shadow:0 4px 14px rgba(0,0,0,.18);font-size:22px;line-height:1;cursor:pointer;z-index:2;color:#0f3b33}
.maep-prev{left:10px}.maep-next{right:10px}
.maep-card{background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px rgba(15,23,42,.08);display:flex;flex-direction:column;height:100%}
.maep-card img{width:100%;height:210px;object-fit:cover;display:block}
.maep-card-body{padding:22px;display:flex;flex-direction:column;gap:10px;flex:1}
.maep-card-body h3{margin:0;font-size:20px}
.maep-card-body p{margin:0;line-height:1.55;color:#5b6573;flex:1}
.maep-card-btn{align-self:flex-start;display:inline-block;padding:11px 20px;background:#0f3b33;color:#fff;border-radius:30px;font-weight:700;text-decoration:none}
${PER_CSS_TEXT}
${TAB_VAR_CSS_TEXT}
${LIST_CSS_TEXT}
@media(max-width:760px){.maep-tabs-v{flex-direction:column}.maep-tabs-v .maep-tab-list{flex:none;flex-direction:row}.maep-slider .maep-slide{flex:0 0 85%}}
`;

// Tabs switch panels; carousel arrows scroll one slide. Works on any document (editor canvas or page).
export function wireWidgets(root) {
  if (!root) return () => {};
  const onClick = e => {
    const tab = e.target.closest?.('.maep-tab');
    if (tab) {
      const box = tab.closest('.maep-tabs'); if (!box) return;
      const tabs = [...box.querySelectorAll('.maep-tab')].filter(t => t.closest('.maep-tabs') === box);
      const panels = [...box.querySelectorAll('.maep-tab-panel')].filter(p => p.closest('.maep-tabs') === box);
      const i = tabs.indexOf(tab);
      tabs.forEach((t, k) => t.classList.toggle('is-active', k === i));
      panels.forEach((p, k) => p.classList.toggle('is-active', k === i));
      return;
    }
    const nav = e.target.closest?.('.maep-nav');
    if (nav) {
      const track = nav.closest('.maep-carousel')?.querySelector('.maep-track'); if (!track) return;
      const slide = track.querySelector('.maep-slide');
      const step = (slide ? slide.getBoundingClientRect().width + 16 : track.clientWidth);
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      const atStart = track.scrollLeft <= 4;
      if (nav.classList.contains('maep-next')) track.scrollTo({ left: atEnd ? 0 : track.scrollLeft + step });
      else track.scrollTo({ left: atStart ? track.scrollWidth : track.scrollLeft - step });
    }
  };
  // Accordion with "one open at a time": opening an item closes the others.
  const onToggle = e => {
    const d = e.target;
    if (d?.tagName !== 'DETAILS' || !d.open) return;
    const acc = d.parentElement?.closest?.('.maep-acc');
    if (!acc || acc.dataset.single == null) return;
    [...acc.querySelectorAll('details')].filter(x => x !== d && x.closest('.maep-acc') === acc).forEach(x => { x.open = false; });
  };
  root.addEventListener('click', onClick);
  root.addEventListener('toggle', onToggle, true);
  return () => { root.removeEventListener('click', onClick); root.removeEventListener('toggle', onToggle, true); };
}

// Auto-advance carousels marked data-autoplay (public page only).
export function autoplayCarousels(root) {
  if (!root) return () => {};
  const timers = [...root.querySelectorAll('.maep-carousel[data-autoplay]')].map(c => setInterval(() => {
    if (c.matches(':hover')) return;
    c.querySelector('.maep-next')?.click();
  }, Math.max(2500, Number(c.dataset.autoplay) || 4000)));
  return () => timers.forEach(clearInterval);
}

const img = (q, w = 900, h = 520) => `https://placehold.co/${w}x${h}?text=${encodeURIComponent(q)}`;
let n = 0; const uid = () => (Date.now().toString(36) + (n++).toString(36));

export const widgetBlocks = () => [
  ['accordion', 'Accordion', '☰', `<div class="maep-acc" data-gjs-name="Accordion">${['Is the layout DTCP approved?', 'Is a bank loan available?', 'Can I visit the site?'].map((q, i) =>
    `<details data-gjs-name="Accordion item ${i + 1}"${i === 0 ? ' open' : ''}><summary data-gjs-name="Question">${q}</summary><div data-gjs-name="Answer">Write the answer here.</div></details>`).join('')}</div>`],
  ['tabs-h', 'Horizontal Tabs', '⇆', tabs('h')],
  ['tabs-v', 'Vertical Tabs', '⇅', tabs('v')],
  ['carousel', 'Carousel', '◫', `<div class="maep-carousel" data-autoplay="4500" data-gjs-name="Carousel"><button class="maep-nav maep-prev" type="button" data-gjs-name="Previous arrow">‹</button><div class="maep-track" data-gjs-name="Slides">${['Site entrance', 'Layout roads', 'Nearby landmarks'].map((c, i) =>
    `<div class="maep-slide" data-gjs-name="Slide ${i + 1}"><img src="${img(c)}" alt="${c}"/><div class="maep-caption" data-gjs-name="Caption">${c}</div></div>`).join('')}</div><button class="maep-nav maep-next" type="button" data-gjs-name="Next arrow">›</button></div>`],
  ['slider', 'Card Slider', '▭▭', `<div class="maep-carousel maep-slider" data-gjs-name="Card slider"><button class="maep-nav maep-prev" type="button" data-gjs-name="Previous arrow">‹</button><div class="maep-track" data-gjs-name="Slides">${[1, 2, 3, 4, 5].map(i =>
    `<div class="maep-slide" data-gjs-name="Slide ${i}">${card('Plot ' + i, i)}</div>`).join('')}</div><button class="maep-nav maep-next" type="button" data-gjs-name="Next arrow">›</button></div>`],
  ['card', 'Advance Card', '▤', card('Card title', 1)],
];
function tabs(kind) {
  const names = ['Overview', 'Amenities', 'Location'];
  return `<div class="maep-tabs maep-tabs-${kind}" data-gjs-name="${kind === 'v' ? 'Vertical' : 'Horizontal'} tabs" data-key="${uid()}"><div class="maep-tab-list" data-gjs-name="Tab buttons">${names.map((t, i) =>
    `<button type="button" class="maep-tab${i === 0 ? ' is-active' : ''}" data-gjs-name="Tab ${i + 1} button">${t}</button>`).join('')}</div><div class="maep-tab-panels" data-gjs-name="Tab contents">${names.map((t, i) =>
    `<div class="maep-tab-panel${i === 0 ? ' is-active' : ''}" data-gjs-name="Tab ${i + 1} content"><h3>${t}</h3><p>Write the ${t.toLowerCase()} details here.</p></div>`).join('')}</div></div>`;
}
function card(title, i) {
  return `<div class="maep-card" data-gjs-name="Advance card"><img src="${img('Photo ' + i, 600, 400)}" alt="${title}" data-gjs-name="Card image"/><div class="maep-card-body" data-gjs-name="Card body"><h3 data-gjs-name="Card title">${title}</h3><p data-gjs-name="Card description">Short description: size, facing and price.</p><a class="maep-card-btn" href="#" data-gjs-name="Card button">View details</a></div></div>`;
}
