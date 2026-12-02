// Turn a project's current landing page (default page or the older form-based page)
// into builder rows, so it can be edited in the Layout Landing builder.
import { makeBlock as B, newRow, LAYOUT_DEFAULTS } from './landingBlocks.jsx';

const t = v => (v == null ? '' : String(v).trim());
const has = v => t(v).length > 0;
const digits = v => t(v).replace(/\D/g, '').slice(-10);
const chunk = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };
const row = (widths, cols, style = {}) => { const r = newRow(widths, cols); r.style = { ...r.style, ...style }; return r; };
const cardRows = (cards, style = {}, perRow = 3) => chunk(cards, perRow).map(group => row(group.map(() => 100 / group.length), group.map(c => [c]), { padY: 12, ...style }));
const kicker = (text, color = '#a17d42') => B('text', { text }, { size: 11, color, weight: 800, letter: 2 });

function header() {
  return row([50, 50], [
    [B('image', { src: '/mary-ann-plotmap-logo.png', alt: 'Mary Ann Elite Properties', link: '/' }, { width: 16, align: 'left', radius: 0 })],
    [B('button', { label: 'Customer Login', action: 'link', value: '/customer' }, { align: 'right', bg: '#183d35', radius: 30 })],
  ], { bg: '#f7f6f1', padY: 14, valign: 'center' });
}

// The default page shown when nothing was saved for the project.
function fromDefault(p) {
  const facts = [['LOCATION', p.location], ['INDICATIVE PRICE', p.price], ['PROJECT SIZE', p.plots]].filter(([, v]) => has(v));
  return [
    header(),
    row([50, 50], [[
      kicker('MARY ANN ELITE PROPERTIES · ' + t(p.layout).toUpperCase()),
      B('title', { text: p.name, level: 'h1' }, { size: 56, color: '#18352f' }),
      B('text', { text: p.intro }, { color: '#65736b', size: 15 }),
      ...(has(p.tamil) ? [B('text', { text: p.tamil }, { color: '#65736b', size: 15 })] : []),
      B('button', { label: 'View Layout ↗', action: 'layout' }, { bg: '#183d35', radius: 0 }),
      ...(facts.length ? [B('divider', {}, { color: '#d9d7cc' }), B('text', { text: facts.map(([k, v]) => k + ': ' + v).join('\n') }, { size: 13, color: '#18352f', weight: 600 })] : []),
    ], [B('layoutMap', { height: 440 })]], { bg: '#efeee5', padY: 75, valign: 'center' }),
    row([100], [[kicker('DISCOVER THE PROJECT'), B('title', { text: 'A closer look at ' + p.name + '.' }, { size: 44, color: '#18352f' })]], { bg: '#fbfaf6', padY: 30 }),
    ...cardRows([
      B('feature', { icon: '01', title: 'Explore the layout', text: 'View the interactive plot map and check individual plot details online.' }, { bg: '#f6f5ef', radius: 0 }),
      B('feature', { icon: '02', title: 'Check plot availability', text: 'See the latest plot status displayed on the interactive layout.' }, { bg: '#f6f5ef', radius: 0 }),
      B('feature', { icon: '03', title: 'Plan your next step', text: 'Contact our team for verified pricing, approvals and site-visit details.' }, { bg: '#f6f5ef', radius: 0 }),
    ], { bg: '#fbfaf6', padY: 30 }),
    row([65, 35], [[kicker('PROJECT LOCATION'), B('title', { text: p.location }, { size: 36, color: '#18352f' }), B('text', { text: 'Confirm current pricing, directions and approval documents with our team.' }, { color: '#65736b', size: 15 })],
      [B('button', { label: 'View Layout ↗', action: 'layout' }, { bg: '#183d35', radius: 0, align: 'right' })]], { bg: '#e9e8dc', padY: 65, valign: 'center' }),
    row([100], [[kicker('HOW TO GET STARTED', '#e9c97a'), B('title', { text: 'Your plot search starts with a closer look.' }, { size: 44, color: '#ffffff' })]], { bg: '#193b33', padY: 40 }),
    ...cardRows([
      B('feature', { icon: '01', title: 'Open the layout', text: 'Explore the interactive project map.' }, { bg: '#21473e', radius: 0 }),
      B('feature', { icon: '02', title: 'Select a plot', text: 'Tap a plot to see its current details and status.' }, { bg: '#21473e', radius: 0 }),
      B('feature', { icon: '03', title: 'Make an enquiry', text: 'Use the enquiry option on the map to request information.' }, { bg: '#21473e', radius: 0 }),
    ], { bg: '#193b33', padY: 30 }).map(r => { r.cols.forEach(c => c.blocks.forEach(b => { b.style.color = '#ffffff'; })); return r; }),
    row([33.333, 33.333, 33.334], [
      [B('image', { src: '/mary-ann-plotmap-logo.png', alt: 'Mary Ann Elite Properties' }, { width: 30, align: 'left', radius: 0 })],
      [B('text', { text: '© ' + new Date().getFullYear() + ' Mary Ann Elite Properties.' }, { size: 12, color: '#879087', align: 'center' })],
      [B('button', { label: 'View Layout ↗', action: 'layout' }, { bg: '#183d35', radius: 0, align: 'right' })],
    ], { bg: '#fbfaf6', padY: 18, valign: 'center' }),
  ];
}

// The older form-based page (Hero, Why, Prices, FAQ … fields).
function fromForm(c, name) {
  const rows = [header()];
  const contact = c.contact || {}, site = c.site || {}, enquiry = c.enquiry || {}, footer = c.footer || {};
  const wa = digits(contact.whatsappNumber || contact.callNumber), call = digits(contact.callNumber);
  const both = (en, ta) => [en, c.language === 'English' ? '' : ta].filter(has).join('\n');
  const photos = (Array.isArray(site.photos) ? site.photos : []).filter(x => has(x?.url));
  const videos = (Array.isArray(site.videos) ? site.videos : []).filter(x => has(x?.url));
  rows.push(row([55, 45], [[
    ...(has(c.hero?.badge) ? [kicker(c.hero.badge)] : []),
    B('title', { text: t(c.hero?.title) || name, level: 'h1' }, { size: 52, color: '#ffffff' }),
    ...(has(c.hero?.titleTa) && c.language !== 'English' ? [B('text', { text: c.hero.titleTa }, { size: 22, color: '#f1efe8', weight: 700 })] : []),
    ...(has(both(c.hero?.subtitle, c.hero?.subtitleTa)) ? [B('text', { text: both(c.hero?.subtitle, c.hero?.subtitleTa) }, { size: 17, color: '#e8efe9' })] : []),
    ...(call ? [B('button', { label: '☎ ' + (t(contact.callLabel) || 'Call Now'), action: 'call', value: call }, { bg: '#c9a14a', color: '#1b1b1b' })] : []),
    ...(wa ? [B('button', { label: t(contact.whatsappLabel) || 'WhatsApp Us', action: 'whatsapp', value: wa }, { bg: '#25d366' })] : []),
    B('button', { label: '▦ View Layout', action: 'layout' }, { bg: '#ffffff', color: '#0f3b33' }),
  ], [photos[0] ? B('image', { src: photos[0].url, alt: t(photos[0].alt) || name }, { radius: 18 }) : B('layoutMap', { height: 420 })]], { bg: '#0f3b33', padY: 80, valign: 'center' }));
  if (c.offer?.enabled !== false && (has(c.offer?.heading) || has(c.offer?.description)))
    rows.push(row([100], [[B('text', { text: [t(c.offer.heading), t(c.offer.description)].filter(Boolean).join(' — ') }, { align: 'center', weight: 700, size: 16, color: '#1b1b1b' })]], { bg: '#e9c97a', padY: 16 }));
  const highlights = Array.isArray(c.why?.highlights) ? c.why.highlights : [];
  if (has(c.why?.heading) || has(c.why?.description) || highlights.length) {
    rows.push(row([100], [[kicker('WHY THIS PROJECT'), B('title', { text: both(c.why?.heading || 'Why choose this project?', c.why?.headingTa) }), ...(has(c.why?.description) ? [B('text', { text: both(c.why.description, c.why.descriptionTa) })] : [])]], { padY: 40 }));
    rows.push(...cardRows(highlights.map(h => B('feature', { icon: '✓', title: both(h.title, h.titleTa), text: both(h.description, h.descriptionTa) }))));
  }
  const prices = Array.isArray(c.prices) ? c.prices : [];
  if (prices.length) {
    rows.push(row([100], [[kicker('PRICE DETAILS'), B('title', { text: 'Price Examples' })]], { bg: '#efece3', padY: 40 }));
    rows.push(...cardRows(prices.map(p => B('feature', { icon: t(p.price), title: [t(p.label), t(p.size)].filter(Boolean).join(' · '), text: t(p.note) })), { bg: '#efece3' }));
    rows.push(row([100], [[B('text', { text: 'Registration and other charges may be extra.' }, { size: 13, align: 'center' })]], { bg: '#efece3', padY: 16 }));
  }
  const audience = Array.isArray(c.audience?.items) ? c.audience.items : [];
  if (audience.length) {
    rows.push(row([100], [[kicker('WHO IS IT FOR?'), B('title', { text: both(c.audience?.heading || 'Who is it for?', c.audience?.headingTa) })]], { padY: 40 }));
    rows.push(...cardRows(audience.map(a => B('feature', { icon: '', title: both(a.title, a.titleTa), text: both(a.description, a.descriptionTa) }))));
  }
  const steps = Array.isArray(c.booking?.steps) ? c.booking.steps : [];
  if (steps.length) {
    rows.push(row([100], [[kicker('SIMPLE BOOKING PROCESS', '#e9c97a'), B('title', { text: both(c.booking?.heading || 'How to Book', c.booking?.headingTa) }, { color: '#ffffff' })]], { bg: '#0f3b33', padY: 40 }));
    rows.push(...cardRows(steps.map((s, i) => B('feature', { icon: String(i + 1).padStart(2, '0'), title: both(s.title, s.titleTa), text: both(s.description, s.descriptionTa) }, { bg: '#16493f', color: '#ffffff' })), { bg: '#0f3b33' }));
  }
  const faqs = Array.isArray(c.faq) ? c.faq : [];
  if (faqs.length) rows.push(row([100], [[kicker('FREQUENTLY ASKED QUESTIONS'), B('title', { text: 'Frequently Asked Questions' }),
    ...faqs.flatMap(f => [B('title', { text: both(f.question, f.questionTa), level: 'h3' }, { size: 19 }), B('text', { text: both(f.answer, f.answerTa) })])]], { padY: 48 }));
  const loc = t(site.location), isUrl = /^https?:\/\//i.test(loc);
  if (has(loc) || photos.length || videos.length) {
    rows.push(row([45, 55], [[kicker('VISIT THE PROJECT'), B('title', { text: both(site.heading || 'See the Site', site.headingTa) }),
      ...(has(loc) && !isUrl ? [B('text', { text: loc })] : []),
      ...(isUrl ? [B('button', { label: 'Open in Google Maps ↗', action: 'link', value: loc }, { bg: '#c9a14a', color: '#1b1b1b' })] : [])],
    [has(loc) && !isUrl ? B('location', { query: loc }) : B('layoutMap', { height: 360 })]], { bg: '#efece3', padY: 48, valign: 'center' }));
    if (photos.length) rows.push(...cardRows(photos.map(ph => B('image', { src: ph.url, alt: t(ph.alt) }, { radius: 14 })), { bg: '#efece3' }));
    if (videos.length) rows.push(...cardRows(videos.map(v => B('video', { url: v.url })), { bg: '#efece3' }, 2));
  }
  rows.push(row([50, 50], [[kicker('GET IN TOUCH', '#e9c97a'), B('title', { text: both(enquiry.heading || 'Book Your Plot / Site Visit', enquiry.headingTa) }, { color: '#ffffff' })],
    [B('enquiry', { heading: '', whatsapp: wa, button: t(enquiry.submitLabel) || 'Submit Enquiry' })]], { bg: '#0f3b33', padY: 60, valign: 'center' }));
  if (has(footer.ctaHeading) || has(footer.ctaDescription) || has(footer.footerText)) rows.push(row([100], [[
    ...(has(footer.ctaHeading) ? [B('title', { text: footer.ctaHeading }, { align: 'center' })] : []),
    ...(has(footer.ctaDescription) ? [B('text', { text: footer.ctaDescription }, { align: 'center' })] : []),
    ...(has(footer.footerText) ? [B('text', { text: footer.footerText }, { align: 'center', size: 13 })] : []),
  ]], { bg: '#ece6d6', padY: 36 }));
  return rows;
}

export function currentPageToBuilder({ stored, defaultInfo, name }) {
  const rows = stored?.hero ? fromForm(stored, name) : fromDefault(defaultInfo);
  return { version: 1, settings: { ...LAYOUT_DEFAULTS }, rows };
}
