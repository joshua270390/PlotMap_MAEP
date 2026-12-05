// Public view of a page made in the Advanced (GrapesJS) editor.
import React, { useEffect, useMemo, useRef } from 'react';
import { wireWidgets, autoplayCarousels } from './maepWidgets.js';
import { wireGallery } from './maepGallery.js';

const ALLOWED_FRAME = /^(\/|https:\/\/(www\.youtube\.com|youtube\.com|player\.vimeo\.com|maps\.google\.com|www\.google\.com|maryanneliteproperties\.netlify\.app)\/)/i;

// Remove scripts, inline event handlers and unsafe links before showing saved HTML.
export function cleanHtml(html) {
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
  doc.querySelectorAll('script,object,embed,base,meta,link').forEach(n => n.remove());
  doc.querySelectorAll('*').forEach(el => {
    [...el.attributes].forEach(a => {
      const name = a.name.toLowerCase(), value = a.value.trim();
      if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') el.removeAttribute(a.name);
      else if (['href', 'src', 'action', 'xlink:href'].includes(name) && /^(javascript|data:text|vbscript):/i.test(value)) el.removeAttribute(a.name);
    });
    if (el.tagName === 'IFRAME' && !ALLOWED_FRAME.test(el.getAttribute('src') || '')) el.remove();
  });
  return doc.body.innerHTML;
}
export const cleanCss = css => String(css || '').replace(/<\/style/gi, '').replace(/expression\s*\(/gi, '').replace(/javascript:/gi, '');

// WhatsApp enquiry forms (data-maep-enquiry) work on the public page.
export function wireEnquiryForms(root, projectName) {
  if (!root) return () => {};
  const handler = e => {
    const form = e.target.closest?.('form[data-maep-enquiry]');
    if (!form) return;
    e.preventDefault();
    const f = new FormData(form);
    const name = String(f.get('name') || '').trim(), phone = String(f.get('phone') || '').trim(), size = String(f.get('size') || '');
    let msg = form.querySelector('.lb-form-msg');
    if (!msg) { msg = document.createElement('p'); msg.className = 'lb-form-msg'; form.appendChild(msg); }
    if (!name || !/^[0-9+\s-]{10,15}$/.test(phone)) { msg.textContent = 'Please enter your name and a valid phone number.'; return; }
    const to = String(form.dataset.whatsapp || '').replace(/\D/g, '').slice(-10);
    const body = 'Hi, I am ' + name + '. Phone: ' + phone + (size ? '. Plot size: ' + size : '') + '. I am interested in ' + (form.dataset.project || projectName) + '. Please call me.';
    if (to) window.open('https://wa.me/91' + to + '?text=' + encodeURIComponent(body), '_blank');
    msg.textContent = to ? 'Your enquiry is ready. Please press Send in WhatsApp.' : 'Thank you. Please call our team.';
    form.reset();
  };
  root.addEventListener('submit', handler);
  root.querySelectorAll('form[data-maep-enquiry] button').forEach(b => b.setAttribute('type', 'submit'));
  return () => root.removeEventListener('submit', handler);
}

export default function AdvancedPageView({ advanced, projectName }) {
  const ref = useRef(null);
  const html = useMemo(() => cleanHtml(advanced?.html), [advanced?.html]);
  useEffect(() => {
    const a = wireEnquiryForms(ref.current, projectName), b = wireWidgets(ref.current), c = autoplayCarousels(ref.current), d = wireGallery(ref.current);
    return () => { a(); b(); c(); d(); };
  }, [html, projectName]);
  return <main className="lb-advanced-page">
    <style>{cleanCss(advanced?.css)}</style>
    {/* Already-published pages: columns stack at their natural height on mobile (no overlap). */}
    <style>{'@media(max-width:760px){.maep-row>.maep-col{flex:0 0 auto!important;width:100%}}'}</style>
    <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />
  </main>;
}
