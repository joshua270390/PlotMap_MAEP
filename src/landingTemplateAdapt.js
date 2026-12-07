// Copy a landing page to another project: swap project words and links everywhere in it.
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function adaptContent(content, pairs) {
  let text = JSON.stringify({ mode: content.mode, builder: content.builder, advanced: content.advanced });
  pairs.filter(([a, b]) => a && a.trim() && b != null && a.trim() !== String(b).trim()).forEach(([a, b]) => {
    const from = a.trim(), to = String(b).trim();
    const json = s => JSON.stringify(s).slice(1, -1); // same escaping as inside the JSON text
    // Links like /velavan_nagar/layout: only where a link starts, never inside an uploaded photo's address.
    if (from.startsWith('/')) text = text.replace(new RegExp('(^|[^A-Za-z0-9_.\\-])' + esc(json(from)) + '(?=[/"?#\\\\]|$)', 'g'), (m, pre) => pre + json(to));
    else text = text.replace(new RegExp(esc(json(from)), 'g'), json(to));
    if (from.toUpperCase() !== from) text = text.replace(new RegExp(esc(json(from.toUpperCase())), 'g'), json(to.toUpperCase()));
  });
  const out = JSON.parse(text);
  if (out.advanced) out.advanced.project = undefined;
  return out;
}

