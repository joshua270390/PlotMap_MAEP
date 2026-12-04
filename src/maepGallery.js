// Photo + video gallery for Advanced editor pages, with a colourful pop-up slide show.
// Grid: 5 per row on computers (changeable), 3 on tablets, 2 on phones.
// Pop-up: slides move sideways, videos play inside (uploaded MP4 or YouTube), thumbnails, keys and swipe.

export const GALLERY_CSS = `
.maep-gallery{display:grid;grid-template-columns:repeat(var(--gal-cols,5),minmax(0,1fr));column-gap:14px;row-gap:14px;padding:8px}
.maep-gal-item{position:relative;margin:0;aspect-ratio:4/3;border-radius:16px;overflow:hidden;cursor:zoom-in;background:linear-gradient(135deg,#0f3b33,#4c1d95);box-shadow:0 10px 26px rgba(15,23,42,.14)}
.maep-gal-item video{pointer-events:none}
.maep-gal-item img,.maep-gal-item video{width:100%;height:100%;object-fit:cover;display:block;transition:transform .45s ease}
.maep-gal-item:hover img,.maep-gal-item:hover video{transform:scale(1.07)}
.maep-gal-item::after{content:'';position:absolute;left:0;right:0;bottom:0;height:45%;background:linear-gradient(transparent,rgba(0,0,0,.55));opacity:0;transition:opacity .3s;pointer-events:none}
.maep-gal-item:hover::after{opacity:1}
.maep-gal-cap{position:absolute;left:12px;right:12px;bottom:10px;color:#fff;font-size:13px;font-weight:700;z-index:2;opacity:0;transform:translateY(6px);transition:all .3s;pointer-events:none}
.maep-gal-item:hover .maep-gal-cap{opacity:1;transform:none}
.maep-gal-play{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:linear-gradient(135deg,#ff5f6d,#ffc371);color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;padding-left:4px;box-sizing:border-box;box-shadow:0 8px 22px rgba(255,95,109,.5);z-index:2;pointer-events:none}
@media(max-width:992px){.maep-gallery{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:760px){.maep-gallery{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:10px;row-gap:10px}}
`;

export const VIDEO_GRID_CSS = `
.maep-video-grid{display:grid;grid-template-columns:repeat(var(--vg-cols,5),minmax(0,1fr));column-gap:14px;row-gap:14px;padding:8px}
.maep-video-grid>video,.maep-video-grid>iframe{width:100%;height:auto;aspect-ratio:16/9;border-radius:14px;background:#000;display:block;border:0;box-shadow:0 10px 26px rgba(15,23,42,.14)}
@media(max-width:992px){.maep-video-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){.maep-video-grid{grid-template-columns:1fr}}
`;

export const ytId = url => (String(url || '').match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{6,})/) || String(url || '').match(/^([\w-]{11})$/) || [])[1] || '';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Video grid: several players side by side (uploaded files or YouTube links).
export function videoTagHtml(src) {
  const id = ytId(src);
  return id ? `<iframe src="https://www.youtube.com/embed/${id}" title="Video" allow="encrypted-media; fullscreen" allowfullscreen></iframe>`
    : `<video src="${esc(src)}" controls playsinline preload="metadata"></video>`;
}
export function videoGridHtml(srcs, cols = 5) {
  return `<div class="maep-video-grid" data-maep="videos" data-gjs-name="Video grid" style="--vg-cols:${cols}">${srcs.map(videoTagHtml).join('')}</div>`;
}

// One tile. item = { type: 'image'|'video', src, caption }
export function galleryItemHtml({ type = 'image', src = '', caption = '' } = {}) {
  const cap = caption ? `<figcaption class="maep-gal-cap">${esc(caption)}</figcaption>` : '';
  if (type === 'video') {
    const id = ytId(src);
    const thumb = id ? `<img src="https://img.youtube.com/vi/${id}/hqdefault.jpg" alt="${esc(caption || 'Video')}">`
      : `<video src="${esc(src)}#t=0.5" muted playsinline preload="metadata"></video>`;
    return `<figure class="maep-gal-item maep-gal-video" data-type="video" data-src="${esc(src)}" data-caption="${esc(caption)}" data-gjs-name="Gallery video">${thumb}<span class="maep-gal-play">▶</span>${cap}</figure>`;
  }
  return `<figure class="maep-gal-item" data-type="image" data-src="${esc(src)}" data-caption="${esc(caption)}" data-gjs-name="Gallery photo"><img src="${esc(src)}" alt="${esc(caption || 'Photo')}">${cap}</figure>`;
}
export function galleryHtml(items, cols = 5) {
  return `<div class="maep-gallery" data-maep="gallery" data-gjs-name="Gallery" style="--gal-cols:${cols}">${items.map(galleryItemHtml).join('')}</div>`;
}

const LB_CSS = `
.maep-lb{position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;color:#fff;font-family:inherit;
  background:radial-gradient(1200px 600px at 10% 0%,rgba(255,95,109,.55),transparent 60%),radial-gradient(900px 600px at 100% 100%,rgba(255,195,113,.45),transparent 60%),linear-gradient(135deg,#0f3b33 0%,#312e81 55%,#4c1d95 100%);
  animation:maepLbIn .3s ease}
@keyframes maepLbIn{from{opacity:0}to{opacity:1}}
.maep-lb-top{display:flex;align-items:center;gap:12px;padding:16px 20px}
.maep-lb-count{background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.25);padding:6px 14px;border-radius:999px;font-weight:800;font-size:13px;letter-spacing:.04em;backdrop-filter:blur(6px)}
.maep-lb-cap{flex:1;font-weight:700;font-size:15px;text-shadow:0 2px 10px rgba(0,0,0,.35);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.maep-lb-x{width:44px;height:44px;border-radius:50%;border:0;cursor:pointer;font-size:22px;color:#fff;background:linear-gradient(135deg,#ff5f6d,#ffc371);box-shadow:0 8px 22px rgba(255,95,109,.45)}
.maep-lb-stage{position:relative;flex:1;overflow:hidden;min-height:0}
.maep-lb-track{display:flex;height:100%;transition:transform .5s cubic-bezier(.22,.8,.24,1)}
.maep-lb-slide{flex:0 0 100%;height:100%;display:flex;align-items:center;justify-content:center;padding:10px 80px;box-sizing:border-box}
.maep-lb-slide img,.maep-lb-slide video,.maep-lb-slide iframe{max-width:100%;max-height:100%;border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.45);background:#000;border:0}
.maep-lb-slide iframe{width:min(100%,1100px);aspect-ratio:16/9;height:auto}
.maep-lb-nav{position:absolute;top:50%;transform:translateY(-50%);width:56px;height:56px;border-radius:50%;border:0;cursor:pointer;font-size:30px;line-height:1;color:#fff;background:linear-gradient(135deg,#f59e0b,#ec4899);box-shadow:0 10px 26px rgba(236,72,153,.45);z-index:2;transition:transform .2s}
.maep-lb-nav:hover{transform:translateY(-50%) scale(1.08)}
.maep-lb-prev{left:16px}.maep-lb-next{right:16px}
.maep-lb-thumbs{display:flex;gap:10px;padding:14px 20px 20px;overflow-x:auto;justify-content:center;scrollbar-width:none}
.maep-lb-thumbs::-webkit-scrollbar{display:none}
.maep-lb-thumb{flex:0 0 auto;width:74px;height:54px;border-radius:10px;overflow:hidden;border:2px solid transparent;opacity:.6;cursor:pointer;padding:0;background:#111;position:relative;transition:all .2s}
.maep-lb-thumb img,.maep-lb-thumb video{width:100%;height:100%;object-fit:cover;display:block}
.maep-lb-thumb.on{opacity:1;border-color:#ffc371;box-shadow:0 0 0 3px rgba(255,195,113,.35);transform:translateY(-2px)}
.maep-lb-thumb .maep-lb-tplay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:14px;background:rgba(0,0,0,.3)}
@media(max-width:760px){.maep-lb-slide{padding:8px 10px}.maep-lb-nav{width:44px;height:44px;font-size:24px}.maep-lb-prev{left:8px}.maep-lb-next{right:8px}.maep-lb-thumb{width:58px;height:44px}}
`;

function itemsOf(gallery) {
  const tiles = [...gallery.querySelectorAll('.maep-gal-item')];
  if (tiles.length) return tiles.map(t => ({ el: t, type: t.dataset.type === 'video' ? 'video' : 'image', src: t.dataset.src || t.querySelector('img,video')?.getAttribute('src') || '', caption: t.dataset.caption || '' }));
  // Older galleries: plain pictures.
  return [...gallery.querySelectorAll('img')].map(img => ({ el: img, type: 'image', src: img.getAttribute('src'), caption: img.getAttribute('alt') || '' }));
}

function openLightbox(items, start) {
  if (!document.getElementById('maep-lb-css')) { const st = document.createElement('style'); st.id = 'maep-lb-css'; st.textContent = LB_CSS; document.head.appendChild(st); }
  let i = start;
  const lb = document.createElement('div'); lb.className = 'maep-lb'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = '<div class="maep-lb-top"><span class="maep-lb-count"></span><span class="maep-lb-cap"></span><button type="button" class="maep-lb-x" aria-label="Close">✕</button></div>'
    + '<div class="maep-lb-stage"><div class="maep-lb-track"></div><button type="button" class="maep-lb-nav maep-lb-prev" aria-label="Previous">‹</button><button type="button" class="maep-lb-nav maep-lb-next" aria-label="Next">›</button></div><div class="maep-lb-thumbs"></div>';
  const track = lb.querySelector('.maep-lb-track'), thumbs = lb.querySelector('.maep-lb-thumbs');
  items.forEach((it, k) => {
    const s = document.createElement('div'); s.className = 'maep-lb-slide'; s.dataset.k = k; track.appendChild(s);
    const t = document.createElement('button'); t.type = 'button'; t.className = 'maep-lb-thumb'; t.dataset.k = k;
    const id = it.type === 'video' ? ytId(it.src) : '';
    t.innerHTML = it.type === 'video' ? (id ? `<img src="https://img.youtube.com/vi/${id}/default.jpg" alt="">` : `<video src="${esc(it.src)}#t=0.5" muted preload="metadata"></video>`) + '<span class="maep-lb-tplay">▶</span>' : `<img src="${esc(it.src)}" alt="">`;
    thumbs.appendChild(t);
  });
  const fill = k => {
    // Only the shown slide holds a playing video; the others are emptied so sound stops.
    [...track.children].forEach((s, n) => {
      const it = items[n];
      if (it.type === 'image') { if (!s.firstChild) s.innerHTML = `<img src="${esc(it.src)}" alt="${esc(it.caption)}">`; return; }
      if (n !== k) { s.innerHTML = ''; return; }
      const id = ytId(it.src);
      s.innerHTML = id ? `<iframe src="https://www.youtube.com/embed/${id}?autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen" allowfullscreen title="${esc(it.caption || 'Video')}"></iframe>`
        : `<video src="${esc(it.src)}" controls autoplay playsinline></video>`;
    });
  };
  const show = k => {
    i = (k + items.length) % items.length;
    track.style.transform = `translateX(${-i * 100}%)`;
    lb.querySelector('.maep-lb-count').textContent = (i + 1) + ' / ' + items.length;
    lb.querySelector('.maep-lb-cap').textContent = items[i].caption || '';
    [...thumbs.children].forEach((t, n) => t.classList.toggle('on', n === i));
    thumbs.children[i]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    fill(i);
  };
  const close = () => { document.removeEventListener('keydown', onKey); lb.remove(); document.body.style.overflow = prevOverflow; };
  const onKey = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(i + 1); else if (e.key === 'ArrowLeft') show(i - 1); };
  lb.addEventListener('click', e => {
    if (e.target.closest('.maep-lb-x')) return close();
    if (e.target.closest('.maep-lb-next')) return show(i + 1);
    if (e.target.closest('.maep-lb-prev')) return show(i - 1);
    const t = e.target.closest('.maep-lb-thumb'); if (t) return show(Number(t.dataset.k));
    if (e.target.classList.contains('maep-lb-slide')) close();
  });
  let x0 = null;
  lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
  document.addEventListener('keydown', onKey);
  const prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
  if (items.length < 2) lb.querySelectorAll('.maep-lb-nav').forEach(b => { b.style.display = 'none'; });
  document.body.appendChild(lb);
  track.style.transition = 'none'; show(i); void track.offsetWidth; track.style.transition = '';
  return close;
}

// Public page: clicking a gallery photo or video opens the slide show.
export function wireGallery(root) {
  if (!root) return () => {};
  const onClick = e => {
    const gal = e.target.closest?.('[data-maep="gallery"], .maep-gallery');
    if (!gal) return;
    const items = itemsOf(gal);
    const k = items.findIndex(it => it.el === e.target || it.el.contains(e.target));
    if (k < 0) return;
    e.preventDefault();
    openLightbox(items, k);
  };
  // Video tiles are thumbnails only (the editor saves them with player controls).
  root.querySelectorAll('.maep-gal-item video').forEach(v => { v.removeAttribute('controls'); v.controls = false; v.muted = true; v.removeAttribute('autoplay'); });
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
