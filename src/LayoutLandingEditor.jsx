import { lazy, Suspense, useEffect, useState } from 'react';
import LandingBuilder from './LandingBuilder.jsx';
import { starterPage, emptyPage } from './landingBlocks.jsx';
import { currentPageToBuilder } from './landingImport.js';
import { LEGACY_PROJECTS } from './ProjectLandingPage.jsx';
import LandingTemplates from './LandingTemplates.jsx';
import './LayoutLandingEditor.css';

const AdvancedEditor = lazy(() => import('./AdvancedEditor.jsx'));

const PROJECTS = [
  ['velavan_nagar', 'Velavan Nagar'], ['shanmuga_avenue', 'Shanmuga Avenue'], ['saraswathi_garden', 'Saraswathi Garden'],
  ['meenakshi_garden_phase1', 'Sri Meenakshi Garden – Phase 1'], ['meenakshi_garden_phase2', 'Sri Meenakshi Garden – Phase 2'], ['grace_city', 'Grace City'], ['sivagangai_farm_land', 'Sivagangai Farm Land'], ['poonchuthi_farm_land', 'Poonchuthi Farm Land'],
];
const copy = value => JSON.parse(JSON.stringify(value));

// Layout Landing: pick a project, build its landing page with blocks and sections.
// A project without a built page keeps showing its current default page.
export default function LayoutLandingEditor({ pin, employeeToken, setError, setNotice }) {
  const [projects, setProjects] = useState(PROJECTS.map(([slug, name]) => ({ slug, name, path: '/' + slug, location: '' })));
  const [slug, setSlug] = useState(PROJECTS[0][0]);
  const [stored, setStored] = useState(null); // whole saved content row for the project (may hold the old form fields)
  const [page, setPage] = useState(null);     // builder page being edited
  const [advanced, setAdvanced] = useState(null); // GrapesJS page {project, html, css}
  const [mode, setMode] = useState('builder');    // which editor is open / published
  const [advKey, setAdvKey] = useState(0);
  const [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false), [loaded, setLoaded] = useState(false), [tplOpen, setTplOpen] = useState(false);
  const authHeaders = employeeToken ? { 'x-employee-token': employeeToken } : { 'x-admin-pin': pin };

  useEffect(() => {
    fetch('/api/projects', { cache: 'no-store' }).then(r => r.json()).then(d => {
      const list = d?.projects || [];
      setProjects(current => {
        const merged = current.map(p => ({ ...p, location: list.find(x => x.slug === p.slug)?.location || p.location }));
        list.filter(p => p.customProjectId != null && /^[a-z0-9_]{2,80}$/.test(p.slug || '') && !merged.some(m => m.slug === p.slug))
          .forEach(p => merged.push({ slug: p.slug, name: p.name || p.slug, path: p.route || '/' + p.slug, location: p.location || '', layout: p.layout || '', description: p.description || '', plots: p.geometry?.P?.length || 0 }));
        return merged;
      });
    }).catch(() => {});
  }, []);

  const project = projects.find(p => p.slug === slug) || { slug, name: slug, path: '/' + slug, location: '' };
  const ctx = { slug, projectName: project.name, location: project.location, name: project.name, layoutUrl: project.path + '/layout' };

  // The page visitors see today, rebuilt as editable blocks.
  const currentPageFromSite = () => {
    const legacy = LEGACY_PROJECTS[slug];
    const defaultInfo = legacy || {
      name: project.name, location: project.location || 'Madurai, Tamil Nadu', layout: project.layout || 'Project layout',
      plots: project.plots ? project.plots + ' plots' : undefined,
      intro: project.description || 'Discover this project and explore its interactive plot layout online.',
      tamil: 'இந்த மனைப்பிரிவை அறிந்துகொண்டு அதன் வரைபடத்தை ஆன்லைனில் பார்வையிடுங்கள்.',
    };
    return currentPageToBuilder({ stored, defaultInfo, name: project.name });
  };
  const editCurrent = () => { setMode('builder'); edit(currentPageFromSite()); };
  // Advanced (GrapesJS) editor: starts from the builder page, or from the page visitors see today.
  const openAdvanced = () => {
    if (!advanced) { setAdvanced({ seed: true }); setAdvKey(k => k + 1); }
    setMode('advanced'); setDirty(true);
  };
  const openBuilder = () => { if (!page) setPage(currentPageFromSite()); setMode('builder'); setDirty(true); };
  async function load(next = slug) {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/layout-landing?slug=' + encodeURIComponent(next), { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Could not load landing page.');
      const content = d.page?.content || null;
      setStored(content); setPage(content?.builder?.rows ? copy(content.builder) : null);
      setAdvanced(content?.advanced?.html != null ? copy(content.advanced) : null);
      setMode(content?.mode === 'advanced' && content?.advanced ? 'advanced' : 'builder'); setAdvKey(k => k + 1);
      setDirty(false); setLoaded(true);
    } catch (e) { setError(e.message); setLoaded(true); } finally { setBusy(false); }
  }
  useEffect(() => { load(slug); }, [pin, employeeToken]);

  const changeProject = next => {
    if (dirty && !window.confirm('You have unsaved changes. Switch project without saving?')) return;
    setSlug(next); load(next);
  };
  const edit = next => { setPage(next); setDirty(true); };

  async function save() {
    if (mode === 'builder' ? !page : !advanced?.html) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const content = { ...(stored || {}), mode };
      if (page) content.builder = page;
      if (advanced?.html != null) content.advanced = { project: advanced.project, html: advanced.html, css: advanced.css };
      const r = await fetch('/api/layout-landing', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug, content }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Save failed.');
      setStored(content); setDirty(false); setNotice('Landing page published for ' + project.name + '.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function removePage() {
    if (!window.confirm('Delete the built landing page for ' + project.name + '? The project will show its default page again.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (stored?.builder || stored?.advanced) {
        const { builder, advanced: adv, mode: m, ...rest } = stored;
        const keep = Object.keys(rest).length > 0;
        const r = keep
          ? await fetch('/api/layout-landing', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug, content: rest }) })
          : await fetch('/api/layout-landing?slug=' + encodeURIComponent(slug), { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.ok) throw new Error(d.error || 'Delete failed.');
        setStored(keep ? rest : null);
      }
      setPage(null); setAdvanced(null); setMode('builder'); setDirty(false); setNotice('Built page removed. ' + project.name + ' shows its default page again.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function upload(file) {
    const r = await fetch('/api/layout-landing?action=upload', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug, type: file.type, size: file.size }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || 'Upload failed.');
    const put = await fetch(d.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!put.ok) throw new Error((String(file.type).startsWith('video/') ? 'Video' : 'Image') + ' upload failed. Please retry.');
    return d.publicUrl;
  }

  // Page to save as a template: what is open in the editor, else what is published.
  const currentForTemplate = () => {
    const m = page || advanced?.html ? mode : stored?.mode;
    const b = page || stored?.builder, a = advanced?.html != null ? { html: advanced.html, css: advanced.css } : stored?.advanced ? { html: stored.advanced.html, css: stored.advanced.css } : null;
    if (!b?.rows && !a?.html) return null;
    return { mode: a?.html && (m === 'advanced' || !b?.rows) ? 'advanced' : 'builder', ...(b?.rows ? { builder: copy(b) } : {}), ...(a?.html ? { advanced: copy(a) } : {}) };
  };
  const applyTemplate = c => {
    setPage(c.builder?.rows ? copy(c.builder) : null);
    setAdvanced(c.advanced?.html != null ? { html: c.advanced.html, css: c.advanced.css } : null);
    setMode(c.mode === 'advanced' && c.advanced?.html ? 'advanced' : 'builder');
    setAdvKey(k => k + 1); setDirty(true);
  };
  if (!loaded) return <div className="ll-loading">Loading Layout Landing…</div>;
  const published = Boolean(stored?.builder || stored?.advanced);
  const editing = mode === 'advanced' ? Boolean(advanced) : Boolean(page);
  return <div className="ll-manager ll-builder-mode">
    <div className="ll-toolbar">
      <label>Project<select value={slug} onChange={e => changeProject(e.target.value)} disabled={busy}>{projects.map(p => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
      <div className="ll-toolbar-right">
        <span className={'ll-state' + (published ? '' : ' muted')}>{published ? (stored?.mode === 'advanced' ? 'Advanced page live' : 'Built page live') : stored?.hero ? 'Current page live' : 'Default page live'}</span>
        <button type="button" className="ll-tpl-btn" onClick={() => setTplOpen(true)} disabled={busy}>📑 Templates</button>
        <a href={project.path} target="_blank" rel="noreferrer">Preview public page ↗</a>
      </div>
    </div>
    <LandingTemplates open={tplOpen} onClose={() => setTplOpen(false)} authHeaders={authHeaders} projects={projects} project={project}
      current={currentForTemplate()} onApply={applyTemplate} setNotice={setNotice} />
    {!editing ? <div className="ll-start">
      <h3>{project.name} is showing its {stored?.hero ? 'current' : 'default'} page</h3>
      <p>Edit the current page as blocks, or build a new one. Until you publish, visitors keep seeing the current page.</p>
      <div className="ll-start-actions">
        <button type="button" className="ll-save" onClick={editCurrent}>Edit current page</button>
        <button type="button" className="ll-ghost" onClick={() => edit(starterPage(ctx))}>Start with ready-made page</button>
        <button type="button" className="ll-ghost" onClick={() => edit(emptyPage())}>Start blank</button>
        <button type="button" className="ll-ghost" onClick={openAdvanced}>Advanced editor</button>
        <button type="button" className="ll-ghost" onClick={() => setTplOpen(true)}>📑 Use a template</button>
      </div>
    </div> : <>
      <div className="ll-modes" role="tablist" aria-label="Editor">
        <button type="button" role="tab" aria-selected={mode === 'builder'} className={mode === 'builder' ? 'on' : ''} onClick={openBuilder}>Block builder</button>
        <button type="button" role="tab" aria-selected={mode === 'advanced'} className={mode === 'advanced' ? 'on' : ''} onClick={openAdvanced}>Advanced editor (GrapesJS)</button>
        <span>{mode === 'advanced' ? 'Free design: style any element. The page you publish is the one in this editor.' : 'Blocks and sections. The page you publish is the one in this editor.'}</span>
      </div>
      {mode === 'builder' ? <LandingBuilder page={page} onChange={edit} ctx={ctx} upload={upload} publicPath={project.path} />
        : <Suspense fallback={<div className="ll-loading">Loading advanced editor…</div>}>
          <AdvancedEditor key={slug + ':' + advKey} initial={advanced?.seed ? null : advanced} seedPage={page || currentPageFromSite()} ctx={ctx} upload={upload} publicPath={project.path}
            onChange={data => { setAdvanced(data); setDirty(true); }} />
        </Suspense>}
      <div className="ll-savebar">
        <button type="button" className="ll-save" onClick={save} disabled={busy || (!dirty && published) || (mode === 'advanced' && !advanced?.html)}>{busy ? 'Saving…' : 'Save & publish'}</button>
        <button type="button" className="ll-delete" onClick={removePage} disabled={busy}>{published ? 'Delete built page' : 'Discard'}</button>
        <span>{dirty ? 'Unsaved changes' : published ? 'Published' : 'Not published yet'}</span>
      </div>
    </>}
  </div>;
}
