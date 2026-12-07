import { useEffect, useState } from 'react';
import { adaptContent } from './landingTemplateAdapt.js';

// Ready-made templates for Layout Landing.
// - Save any built page (e.g. Velavan Nagar) as a named template.
// - Use a template, or another project's built page, for the selected project: the page is copied,
//   the project's name / location / links are swapped, and it opens in the editor unsaved.
// Templates are stored in layout_landing_pages under slugs starting with "tpl_" (no project uses that).

export const TEMPLATE_PREFIX = 'tpl_';
const keyFor = name => TEMPLATE_PREFIX + String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
export default function LandingTemplates({ open, onClose, authHeaders, projects, project, current, onApply, setNotice }) {
  const [pages, setPages] = useState([]), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [name, setName] = useState(''), [using, setUsing] = useState(null), [pairs, setPairs] = useState([]);

  const refresh = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/layout-landing?all=1', { headers: authHeaders, cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Could not load templates.');
      setPages((d.pages || []).filter(p => p.content?.builder?.rows || p.content?.advanced?.html));
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  useEffect(() => { if (open) { refresh(); setUsing(null); setName(''); } }, [open]);
  if (!open) return null;

  const templates = pages.filter(p => p.slug.startsWith(TEMPLATE_PREFIX));
  const projectPages = pages.filter(p => !p.slug.startsWith(TEMPLATE_PREFIX) && p.slug !== project.slug);
  const nameOf = slug => projects.find(p => p.slug === slug)?.name || slug;
  const sourceInfo = p => p.slug.startsWith(TEMPLATE_PREFIX)
    ? { label: p.content?.template?.name || p.slug.slice(TEMPLATE_PREFIX.length), fromName: p.content?.template?.fromName || '', fromLocation: p.content?.template?.fromLocation || '', fromSlug: p.content?.template?.fromSlug || '', fromPath: p.content?.template?.fromPath || '' }
    : { label: nameOf(p.slug), fromName: nameOf(p.slug), fromLocation: projects.find(x => x.slug === p.slug)?.location || '', fromSlug: p.slug, fromPath: projects.find(x => x.slug === p.slug)?.path || '/' + p.slug };

  const startUse = p => {
    const s = sourceInfo(p);
    const rows = [[s.fromName, project.name], [s.fromLocation, project.location]];
    if (s.fromPath) rows.push([s.fromPath + '/layout', project.path + '/layout'], [s.fromPath, project.path]);
    setPairs(rows.filter(([a]) => a).concat([['', ''], ['', '']]));
    setUsing(p);
  };
  const apply = () => {
    if (!window.confirm('Replace the page you are editing for ' + project.name + ' with "' + sourceInfo(using).label + '"? Nothing is published until you press Save & publish.')) return;
    onApply(adaptContent(using.content, pairs));
    setNotice('Template applied to ' + project.name + '. Check the texts, photos, prices and phone numbers, then press Save & publish.');
    onClose();
  };
  const saveTemplate = async () => {
    const n = name.trim();
    if (!n) { setErr('Give the template a name.'); return; }
    if (!current) { setErr('Build or open this project\'s page first, then save it as a template.'); return; }
    const slug = keyFor(n);
    if (slug.length <= TEMPLATE_PREFIX.length) { setErr('Use letters or numbers in the name.'); return; }
    if (templates.some(t => t.slug === slug) && !window.confirm('A template named "' + n + '" exists. Replace it?')) return;
    setBusy(true); setErr('');
    try {
      const content = { ...current, template: { name: n, fromSlug: project.slug, fromName: project.name, fromLocation: project.location || '', fromPath: project.path, savedAt: new Date().toISOString() } };
      const r = await fetch('/api/layout-landing', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug, content }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Could not save the template.');
      setName(''); setNotice('Template "' + n + '" saved. Use it for any project from Templates.'); await refresh();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const removeTemplate = async p => {
    if (!window.confirm('Delete template "' + sourceInfo(p).label + '"? Pages already made from it stay as they are.')) return;
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/layout-landing?slug=' + encodeURIComponent(p.slug), { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug: p.slug }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Delete failed.');
      await refresh();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const kind = c => (c?.mode === 'advanced' && c?.advanced?.html ? 'Advanced editor' : 'Block builder');
  const when = t => (t ? new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  return <div className="ltp-back" role="dialog" aria-modal="true" aria-label="Templates" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="ltp">
      <div className="ltp-head"><h3>📑 Templates</h3><button type="button" className="ltp-x" onClick={onClose} aria-label="Close">✕</button></div>
      {err && <p className="ltp-err">{err}</p>}
      {using ? <div className="ltp-use">
        <h4>Use "{sourceInfo(using).label}" for {project.name}</h4>
        <p className="ltp-hint">The whole page is copied. These words are swapped everywhere in it — check and edit them, add more (for example the Tamil project name or the price).</p>
        <div className="ltp-pairs">
          <b>Replace</b><b>With</b>
          {pairs.map(([a, b], i) => <div key={i} className="ltp-pair">
            <input value={a} placeholder="word in template" onChange={e => setPairs(ps => ps.map((x, k) => (k === i ? [e.target.value, x[1]] : x)))} />
            <input value={b} placeholder={'word for ' + project.name} onChange={e => setPairs(ps => ps.map((x, k) => (k === i ? [x[0], e.target.value] : x)))} />
          </div>)}
        </div>
        <button type="button" className="ltp-link" onClick={() => setPairs(ps => ps.concat([['', '']]))}>+ Add another word</button>
        <div className="ltp-actions"><button type="button" className="ll-ghost" onClick={() => setUsing(null)}>Back</button><button type="button" className="ll-save" onClick={apply}>Use this template</button></div>
      </div> : <>
        <section>
          <h4>Save {project.name}'s page as a template</h4>
          <div className="ltp-row"><input value={name} placeholder={'Template name, e.g. ' + project.name + ' style'} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveTemplate(); }} />
            <button type="button" className="ll-save" onClick={saveTemplate} disabled={busy || !current}>Save as template</button></div>
          {!current && <p className="ltp-hint">This project has no built page yet. Open one that has (e.g. Velavan Nagar) to save it as a template.</p>}
        </section>
        <section>
          <h4>Templates</h4>
          {busy && !pages.length ? <p className="ltp-hint">Loading…</p> : templates.length ? <div className="ltp-list">{templates.map(t => <div key={t.slug} className="ltp-item">
            <div><b>{sourceInfo(t).label}</b><small>{kind(t.content)} · from {sourceInfo(t).fromName || '—'} · {when(t.content?.template?.savedAt || t.updated_at)}</small></div>
            <span><button type="button" className="ll-save" onClick={() => startUse(t)}>Use for {project.name}</button><button type="button" className="ltp-del" onClick={() => removeTemplate(t)} title="Delete template">✕</button></span>
          </div>)}</div> : <p className="ltp-hint">No templates yet. Save a page above, or copy another project's page below.</p>}
        </section>
        <section>
          <h4>Copy another project's page</h4>
          {projectPages.length ? <div className="ltp-list">{projectPages.map(p => <div key={p.slug} className="ltp-item">
            <div><b>{nameOf(p.slug)}</b><small>{kind(p.content)} · updated {when(p.updated_at)}</small></div>
            <span><button type="button" className="ll-ghost" onClick={() => startUse(p)}>Use for {project.name}</button></span>
          </div>)}</div> : <p className="ltp-hint">No other project has a built page yet.</p>}
        </section>
      </>}
    </div>
  </div>;
}
