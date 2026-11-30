import { useEffect, useRef, useState } from 'react';
import { NAMES } from './plots.js';

const CAMS = [['3d', '3D'], ['aerial', 'Aerial'], ['corner', 'Corner'], ['top', 'Top'], ['street', 'Street']];
const MOODS = [['day', '☀', 'Day'], ['golden', '🌅', 'Golden hour'], ['night', '☾', 'Night']];

// Full-screen 3D view of the plot map. three.js loads only when this opens.
export default function View3D({ geometry, ax, status, onClose, onDetails }) {
  const host = useRef(null), api = useRef(null);
  const [state, setState] = useState('loading');
  const [cam, setCam] = useState('3d'), [mode, setMode] = useState('availability'), [mood, setMood] = useState('day'), [live, setLive] = useState(true);
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    let gone = false;
    import('./scene3d.js').then(({ createScene3D, hasWebGL }) => {
      if (gone) return;
      if (!hasWebGL()) { setState('nogl'); return; }
      api.current = createScene3D(host.current, { geometry, lbl: id => ax.lbl(id), onPick: id => setPicked(id) });
      api.current.setStatus(status);
      setState('ready');
    }).catch(() => { if (!gone) setState('error'); });
    return () => { gone = true; api.current?.dispose(); api.current = null; };
  }, [geometry]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api.current?.setStatus(status); }, [status, state]);
  useEffect(() => { const k = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const st = picked != null ? status[picked] || 'a' : 'a';
  return (
    <div className="v3d" role="dialog" aria-modal="true" aria-label={'3D view of ' + geometry.projectName}>
      <div className="v3d-gl" ref={host} />
      <div className="v3d-head">
        <h2>{geometry.projectName}</h2>
        <p>{geometry.layoutName}</p>
        <p className="v3d-imp">Artistic impression · for visualisation only</p>
        <p className="v3d-hint">Drag to rotate · right-drag to pan · scroll to zoom · double-click to fly in · tap a plot</p>
      </div>
      <button className="v3d-close" type="button" onClick={onClose} aria-label="Close 3D view">×</button>
      {state !== 'ready' && <div className="v3d-load"><p>{state === 'loading' ? 'Raising plots and landscape…' : state === 'nogl' ? '3D view needs WebGL, which this browser does not have.' : 'Could not load the 3D view. Check the connection and try again.'}</p></div>}
      {picked != null && <div className="v3d-card">
        <div className="v3d-card-top"><b>{ax.lbl(picked)}</b><span className={'v3d-tag s-' + st}>{NAMES[st]}</span>
          <button type="button" onClick={() => { setPicked(null); api.current?.clearPick(); }} aria-label="Close">×</button></div>
        <button type="button" className="v3d-pri" onClick={() => onDetails(picked)}>View plot details</button>
      </div>}
      {state === 'ready' && <div className="v3d-bar">
        <div className="v3d-seg">{CAMS.map(([k, t]) => <button key={k} type="button" className={cam === k ? 'on' : ''} onClick={() => { setCam(k); api.current.preset(k); }}>{t}</button>)}
          <button type="button" onClick={() => api.current.zoomIn()} aria-label="Zoom in">+</button><button type="button" onClick={() => api.current.zoomOut()} aria-label="Zoom out">−</button></div>
        <div className="v3d-seg">{[['availability', 'Availability'], ['design', 'Design']].map(([k, t]) => <button key={k} type="button" className={mode === k ? 'on' : ''} onClick={() => { setMode(k); api.current.setMode(k); }}>{t}</button>)}</div>
        <div className="v3d-seg">{MOODS.map(([k, i, t]) => <button key={k} type="button" className={mood === k ? 'on' : ''} aria-label={t} title={t} onClick={() => { setMood(k); api.current.setMood(k); }}>{i}</button>)}</div>
        <div className="v3d-seg"><button type="button" className={live ? 'on' : ''} aria-pressed={live} onClick={() => { setLive(!live); api.current.setLive(!live); }}>Live</button></div>
      </div>}
    </div>
  );
}
