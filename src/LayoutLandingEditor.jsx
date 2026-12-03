import { useEffect, useState } from 'react';
import LandingBuilder from './LandingBuilder.jsx';
import { starterPage, emptyPage } from './landingBlocks.jsx';
import { currentPageToBuilder } from './landingImport.js';
import { LEGACY_PROJECTS } from './ProjectLandingPage.jsx';
import './LayoutLandingEditor.css';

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
  const [busy, setBusy] = useState(false), [dirty, setDirty] = useState(false), [loaded, setLoaded] = useState(false);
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
  const editCurrent = () => {
    const legacy = LEGACY_PROJECTS[slug];
    const defaultInfo = legacy || {
      name: project.name, location: project.location || 'Madurai, Tamil Nadu', layout: project.layout || 'Project layout',
      plots: project.plots ? project.plots + ' plots' : undefined,
      intro: project.description || 'Discover this project and explore its interactive plot layout online.',
      tamil: 'இந்த மனைப்பிரிவை அறிந்துகொண்டு அதன் வரைபடத்தை ஆன்லைனில் பார்வையிடுங்கள்.',
    };
    edit(currentPageToBuilder({ stored, defaultInfo, name: project.name }));
  };
  async function load(next = slug) {
    setBusy(true); setError('');
    try {
      const r = await fetch('/api/layout-landing?slug=' + encodeURIComponent(next), { cache: 'no-store' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || 'Could not load landing page.');
      const content = d.page?.content || null;
      setStored(content); setPage(content?.builder?.rows ? copy(content.builder) : null); setDirty(false); setLoaded(true);
    } catch (e) { setError(e.message); setLoaded(true); } finally { setBusy(false); }
  }
  useEffect(() => { load(slug); }, [pin, employeeToken]);

  const changeProject = next => {
    if (dirty && !window.confirm('You have unsaved changes. Switch project without saving?')) return;
    setSlug(next); load(next);
  };
  const edit = next => { setPage(next); setDirty(true); };

  async function save() {
    if (!page) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const content = { ...(stored || {}), builder: page };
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
      if (stored?.builder) {
        const { builder, ...rest } = stored;
        const keep = Object.keys(rest).length > 0;
        const r = keep
          ? await fetch('/api/layout-landing', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug, content: rest }) })
          : await fetch('/api/layout-landing?slug=' + encodeURIComponent(slug), { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.ok) throw new Error(d.error || 'Delete failed.');
        setStored(keep ? rest : null);
      }
      setPage(null); setDirty(false); setNotice('Built page removed. ' + project.name + ' shows its default page again.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  async function upload(file) {
    const r = await fetch('/api/layout-landing?action=upload', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders }, body: JSON.stringify({ slug, type: file.type, size: file.size }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) throw new Error(d.error || 'Upload failed.');
    const put = await fetch(d.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!put.ok) throw new Error('Image upload failed. Please retry.');
    return d.publicUrl;
  }

  if (!loaded) return <div className="ll-loading">Loading Layout Landing…</div>;
  const published = Boolean(stored?.builder);
  return <div className="ll-manager ll-builder-mode">
    <div className="ll-toolbar">
      <label>Project<select value={slug} onChange={e => changeProject(e.target.value)} disabled={busy}>{projects.map(p => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select></label>
      <div className="ll-toolbar-right">
        <span className={'ll-state' + (published ? '' : ' muted')}>{published ? 'Built page live' : stored?.hero ? 'Current page live' : 'Default page live'}</span>
        <a href={project.path} target="_blank" rel="noreferrer">Preview public page ↗</a>
      </div>
    </div>
    {!page ? <div className="ll-start">
      <h3>{project.name} is showing its {stored?.hero ? 'current' : 'default'} page</h3>
      <p>Edit the current page as blocks, or build a new one. Until you publish, visitors keep seeing the current page.</p>
      <div className="ll-start-actions">
        <button type="button" className="ll-save" onClick={editCurrent}>Edit current page</button>
        <button type="button" className="ll-ghost" onClick={() => edit(starterPage(ctx))}>Start with ready-made page</button>
        <button type="button" className="ll-ghost" onClick={() => edit(emptyPage())}>Start blank</button>
      </div>
    </div> : <>
      <LandingBuilder page={page} onChange={edit} ctx={ctx} upload={upload} publicPath={project.path} />
      <div className="ll-savebar">
        <span>{dirty ? 'Unsaved changes' : published ? 'Published' : 'Not published yet'}</span>
        <button type="button" className="ll-delete" onClick={removePage} disabled={busy}>{published ? 'Delete built page' : 'Discard'}</button>
        <button type="button" className="ll-save" onClick={save} disabled={busy || (!dirty && published)}>{busy ? 'Saving…' : 'Save & publish'}</button>
      </div>
    </>}
  </div>;
}
