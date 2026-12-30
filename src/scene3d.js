// 3D view of a compact plot map (opt-in per geometry with `show3D: true`).
// Built only from the geometry already used by the 2D map: plot polygons (P),
// roads/parks (G.base / G.park), trees (G.trees) and car lanes (cars).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const STATUS_COLORS = { a: '#43a957', r: '#f28c28', b: '#d99a1c', s: '#b4313f' };
const DESIGN_COLORS = ['#4fae5c', '#d3ebbb'];
const MOODS = {
  day: { bg: 0xbcd7ee, fog: 0xd6e3ec, hemi: [0xffffff, 0x5d6e45, 0.65], sun: [0xfff6e8, 1.25, [380, 700, 260]], lamp: 0, ground: 0xc9d6b0 },
  golden: { bg: 0xf2c08a, fog: 0xf0c99c, hemi: [0xffe0b8, 0x6b5a3f, 0.55], sun: [0xffb066, 1.25, [760, 220, 120]], lamp: 0.25, ground: 0xe8dcc6 },
  night: { bg: 0x0a1226, fog: 0x0d1630, hemi: [0x5b6c9a, 0x1a1f2a, 0.28], sun: [0x9fb3ff, 0.22, [-300, 600, -200]], lamp: 1.6, ground: 0x2b3140 },
};

const parsePath = d => {
  if (/[CcQqAaSsTtHhVv]/.test(d)) return null;
  const pts = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
  const out = []; for (let i = 0; i + 1 < pts.length; i += 2) out.push([pts[i], pts[i + 1]]);
  return out.length >= 3 ? out : null;
};
const parsePoints = s => String(s).trim().split(/\s+/).map(p => p.split(',').map(Number));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function createScene3D(host, { geometry, lbl, onPick }) {
  seed = 7;
  const b = geometry.bounds || { x: 0, y: 0, width: 1000, height: 1000 };
  const S = b.width / 950;                                   // map units -> scene units (layout ~950 wide)
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const X = x => (x - cx) / S, Z = y => (y - cy) / S;
  const W = b.width / S, H = b.height / S;

  const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(R.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(45, 1, 1, 6000);
  const ctl = new OrbitControls(cam, R.domElement);
  Object.assign(ctl, { enableDamping: true, dampingFactor: 0.08, maxPolarAngle: Math.PI * 0.47, minDistance: 15, maxDistance: 2200, screenSpacePanning: false });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0xc9d6b0, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.2; ground.receiveShadow = true; scene.add(ground);

  // Painted ground: roads, lane dashes, parks.
  const K = 4, cw = Math.round(W * K), ch = Math.round(H * K);
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const g = canvas.getContext('2d');
  const P = ([x, y]) => [(x - b.x) / S * K, (y - b.y) / S * K];
  const fillPoly = (pts, color) => { g.beginPath(); pts.forEach((p, i) => { const [a, c] = P(p); i ? g.lineTo(a, c) : g.moveTo(a, c); }); g.closePath(); g.fillStyle = color; g.fill(); };
  g.fillStyle = '#b7cc8c'; g.fillRect(0, 0, cw, ch);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${120 + rnd() * 40 | 0},${150 + rnd() * 40 | 0},${80 + rnd() * 30 | 0},.12)`; g.beginPath(); g.arc(rnd() * cw, rnd() * ch, 4 + rnd() * 18, 0, 7); g.fill(); }
  (geometry.P || []).forEach(row => fillPoly(parsePoints(row[3]), '#dfe3cf'));
  (geometry.G?.base || []).forEach(d => { const p = parsePath(d); if (p) fillPoly(p, '#2a2c31'); });
  (geometry.G?.park || []).forEach(d => { const p = parsePath(d); if (p) fillPoly(p, '#7db35a'); });
  g.strokeStyle = '#f4f1e4'; g.lineWidth = 0.6 * K; g.setLineDash([5 * K, 5 * K]);
  (geometry.G?.dash || []).forEach(d => { const p = parsePath(d) || (d.match(/-?\d*\.?\d+/g) || []).map(Number).reduce((a, v, i, arr) => (i % 2 ? a : [...a, [v, arr[i + 1]]]), []); if (p.length < 2) return; g.beginPath(); p.forEach((q, i) => { const [a, c] = P(q); i ? g.lineTo(a, c) : g.moveTo(a, c); }); g.stroke(); });
  g.setLineDash([]);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = R.capabilities.getMaxAnisotropy();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  plane.rotation.x = -Math.PI / 2; plane.receiveShadow = true; scene.add(plane);

  // Plots: extruded blocks with numbers on top.
  const PH = 1.4, plots = [];
  (geometry.P || []).forEach((row, i) => {
    const pts = parsePoints(row[3]);
    const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    const inset = pts.map(p => [p[0] + (c[0] - p[0]) * 0.012, p[1] + (c[1] - p[1]) * 0.012]);
    const shape = new THREE.Shape(inset.map(p => new THREE.Vector2(X(p[0]), -Z(p[1]))));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: PH, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: STATUS_COLORS.a, roughness: 0.85 }));
    m.position.y = 0.05; m.castShadow = true; m.receiveShadow = true; m.userData = { id: row[0], i };
    scene.add(m); plots.push(m);
  });
  const labelCanvas = (night) => {
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle';
    (geometry.P || []).forEach(row => {
      const pts = parsePoints(row[3]); const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const w = (Math.max(...xs) - Math.min(...xs)) / S, h = (Math.max(...ys) - Math.min(...ys)) / S, t = String(lbl(row[0]));
      const vert = h > w * 1.25, len = vert ? h : w, thick = vert ? w : h;
      // Small plots keep the 12-unit cap; big farm plots get numbers that scale with the plot.
      const fs = Math.max(5, Math.min(thick * 0.55, len / (t.length * 0.62 + 0.4), Math.max(12, thick * 0.2))) * K;
      x.save(); x.translate((row[1] - b.x) / S * K, (row[2] - b.y) / S * K); if (vert) x.rotate(-Math.PI / 2);
      x.font = `700 ${fs}px Arial, sans-serif`; x.fillStyle = night ? 'rgba(240,248,255,.92)' : 'rgba(20,40,25,.8)'; x.fillText(t, 0, 0); x.restore();
    });
    const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = R.capabilities.getMaxAnisotropy(); return tt;
  };
  const labDay = labelCanvas(false), labNight = labelCanvas(true);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: labDay, transparent: true, depthWrite: false }));
  lab.rotation.x = -Math.PI / 2; lab.position.y = PH + 0.12; lab.renderOrder = 2; scene.add(lab);

  // Trees (instanced), by kind: normal, coconut, palm, pine.
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
  const allTrees = (geometry.G?.trees || []).map(([x, y, r, t]) => [X(x), Z(y), Math.max(0.7, Math.min(1.8, (r / S) / 4)), t || 'n']);
  const kinds = {
    n: { trunk: () => { const g = new THREE.CylinderGeometry(0.5, 0.7, 5, 6); g.translate(0, 2.5, 0); return g; }, crown: () => { const g = new THREE.IcosahedronGeometry(4, 1); g.translate(0, 7.5, 0); return g; }, hue: [0.27, 0.06], sat: 0.45, lit: 0.24 },
    c: { trunk: () => { const g = new THREE.CylinderGeometry(0.32, 0.5, 13, 6); g.translate(0, 6.5, 0); return g; }, crown: () => { const g = new THREE.ConeGeometry(4.6, 2.2, 9, 1, true); g.rotateX(Math.PI); g.translate(0, 13.2, 0); return g; }, hue: [0.25, 0.05], sat: 0.5, lit: 0.3 },
    p: { trunk: () => { const g = new THREE.CylinderGeometry(0.5, 0.7, 7, 7); g.translate(0, 3.5, 0); return g; }, crown: () => { const g = new THREE.SphereGeometry(4, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.55, 1); g.translate(0, 7, 0); return g; }, hue: [0.24, 0.05], sat: 0.55, lit: 0.32 },
    pi: { trunk: () => { const g = new THREE.CylinderGeometry(0.4, 0.6, 3, 6); g.translate(0, 1.5, 0); return g; }, crown: () => { const g = new THREE.ConeGeometry(3.4, 10, 8); g.translate(0, 7.5, 0); return g; }, hue: [0.36, 0.04], sat: 0.45, lit: 0.2 },
  };
  Object.entries(kinds).forEach(([kind, K]) => {
    const trees = allTrees.filter(t => (kinds[t[3]] ? t[3] : 'n') === kind);
    if (!trees.length) return;
    const trunks = new THREE.InstancedMesh(K.trunk(), new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 }), trees.length);
    const crowns = new THREE.InstancedMesh(K.crown(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true, side: kind === 'c' ? THREE.DoubleSide : THREE.FrontSide }), trees.length);
    trees.forEach((t, i) => {
      ps.set(t[0], 0, t[1]); sc.setScalar(t[2] * 1.6); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6); M.compose(ps, q, sc);
      trunks.setMatrixAt(i, M); crowns.setMatrixAt(i, M); col.setHSL(K.hue[0] + rnd() * K.hue[1], K.sat + rnd() * 0.15, K.lit + rnd() * 0.1); crowns.setColorAt(i, col);
    });
    [trunks, crowns].forEach(m => { m.castShadow = true; scene.add(m); });
  });

  // Street lights along the car lanes.
  const lanes = (geometry.cars || []).map(([a, c]) => [[X(a[0]), Z(a[1])], [X(c[0]), Z(c[1])]]);
  const lamps = [];
  lanes.forEach(([a, c]) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.floor(L / 48), dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L;
    for (let k = 1; k < n; k++) { const t = k / n, s = k % 2 ? 1 : -1; lamps.push([a[0] + (c[0] - a[0]) * t - dz * 9.5 * s, a[1] + (c[1] - a[1]) * t + dx * 9.5 * s]); } });
  const headM = new THREE.MeshStandardMaterial({ color: 0xdedede, emissive: 0xffd68a, emissiveIntensity: 0 });
  const glows = new THREE.Group(); glows.visible = false;
  if (lamps.length) {
    const poleG = new THREE.CylinderGeometry(0.22, 0.3, 10, 6); poleG.translate(0, 5, 0);
    const headG = new THREE.BoxGeometry(1.6, 0.5, 0.9); headG.translate(0, 10, 0);
    const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: 0x8a8f99, metalness: 0.4, roughness: 0.5 }), lamps.length);
    const heads = new THREE.InstancedMesh(headG, headM, lamps.length);
    const LS = new THREE.Matrix4().makeScale(1.8, 1.8, 1.8);
    lamps.forEach((l, i) => { M.makeTranslation(l[0], 0, l[1]).multiply(LS); poles.setMatrixAt(i, M); heads.setMatrixAt(i, M); });
    poles.castShadow = true; scene.add(poles, heads);
    const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,220,150,1)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    const glowTex = new THREE.CanvasTexture(gc);
    lamps.forEach(l => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(22, 22, 1); s.position.set(l[0], 17.5, l[1]); glows.add(s);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(13, 20), new THREE.MeshBasicMaterial({ map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(l[0], 0.4, l[1]); glows.add(pool);
    });
  }
  scene.add(glows);

  // Cars driving out and back along each lane.
  const carCols = [0xf5c518, 0x2563eb, 0xf8fafc, 0xdc2626, 0xf59e0b, 0x0ea5e9, 0x16a34a, 0x6b7280];
  const bodyG = new THREE.BoxGeometry(4.4, 1.4, 2.1); bodyG.translate(0, 1.1, 0);
  const cabG = new THREE.BoxGeometry(2.3, 1.1, 1.8); cabG.translate(-0.2, 2.3, 0);
  const lightM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2c4, emissiveIntensity: 0 });
  const lightG = new THREE.BoxGeometry(0.15, 0.35, 0.5);
  const cars = [];
  lanes.forEach(([a, c], i) => {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = L > 500 ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(bodyG, new THREE.MeshStandardMaterial({ color: carCols[(i * 3 + k) % carCols.length], metalness: 0.3, roughness: 0.45 })); body.castShadow = true;
      const h1 = new THREE.Mesh(lightG, lightM); h1.position.set(2.22, 1.2, 0.6); const h2 = h1.clone(); h2.position.z = -0.6;
      car.add(body, new THREE.Mesh(cabG, new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.5, roughness: 0.2 })), h1, h2);
      car.scale.setScalar(2.4); scene.add(car);
      cars.push({ g: car, a, c, L, t: (k / n + i * 0.13) % 1, sp: (22 + rnd() * 10) / (2 * L) });
    }
  });
  const placeCar = car => {
    let u = car.t * 2, dir = 1; if (u > 1) { u = 2 - u; dir = -1; }
    const dx = (car.c[0] - car.a[0]) / car.L, dz = (car.c[1] - car.a[1]) / car.L, off = 4.6 * dir;
    car.g.position.set(car.a[0] + (car.c[0] - car.a[0]) * u - dz * off, 0.05, car.a[1] + (car.c[1] - car.a[1]) * u + dx * off);
    car.g.rotation.y = Math.atan2(-dz * dir, dx * dir);
  };
  cars.forEach(placeCar);

  // Lights and moods.
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6b7d4f, 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -560, right: 560, top: 520, bottom: -520, near: 10, far: 2400 }); sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);
  const setMood = k => {
    const m = MOODS[k]; scene.background = new THREE.Color(m.bg); scene.fog = new THREE.Fog(m.fog, 1400, 3600);
    hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2] * Math.PI;
    sun.color.set(m.sun[0]); sun.intensity = m.sun[1] * Math.PI; sun.position.set(...m.sun[2]);
    headM.emissiveIntensity = m.lamp; lightM.emissiveIntensity = k === 'night' ? 2 : 0; glows.visible = k === 'night'; ground.material.color.set(m.ground);
    lab.material.map = k === 'night' ? labNight : labDay; lab.material.needsUpdate = true;
  };

  // Colours.
  let mode = 'availability', status = {}, hover = null, sel = null;
  const recolor = () => plots.forEach(m => {
    const st = status[m.userData.id] || 'a';
    m.material.color.set(mode === 'availability' ? STATUS_COLORS[st] || STATUS_COLORS.a : DESIGN_COLORS[m.userData.i % 2]);
    m.material.emissive.set(m === sel ? 0x38bdf8 : m === hover ? 0x335533 : 0x000000); m.material.emissiveIntensity = m === sel ? 0.55 : 0.35;
  });

  // Cameras.
  const pc = (geometry.P || []).reduce((a, r, _, arr) => [a[0] + X(r[1]) / arr.length, a[1] + Z(r[2]) / arr.length], [0, 0]);
  const off = ([x, y, z]) => [x + pc[0], y, z + pc[1]];
  const PRE = { '3d': { p: off([20, 470, 540]), t: off([0, 0, 0]) }, aerial: { p: off([0, 1050, 140]), t: off([0, 0, 0]) }, corner: { p: off([600, 230, 540]), t: off([20, 0, 20]) }, top: { p: off([0, 1150, 1]), t: off([0, 0, 0]) } };
  if (lanes[0]) { const [a, c] = lanes[0]; PRE.street = { p: [c[0], 6, c[1]], t: [a[0] + (c[0] - a[0]) * 0.3, 5, a[1] + (c[1] - a[1]) * 0.3] }; }
  let anim = null;
  const flyTo = (p, t, ms = 1000) => { anim = { p0: cam.position.clone(), t0: ctl.target.clone(), p1: new THREE.Vector3(...p), t1: new THREE.Vector3(...t), s: performance.now(), ms }; };
  const preset = (k, ms) => { const P0 = PRE[k] || PRE['3d']; const f = k === 'street' || cam.aspect >= 1.1 ? 1 : Math.min(2.6, 1.15 / cam.aspect);
    const t = new THREE.Vector3(...P0.t), p = new THREE.Vector3(...P0.p).sub(t).multiplyScalar(f).add(t); flyTo(p.toArray(), P0.t, ms); };
  const zoom = k => { const d = cam.position.clone().sub(ctl.target).multiplyScalar(k); flyTo(ctl.target.clone().add(d).toArray(), ctl.target.toArray(), 350); };

  // Picking.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let down = null;
  const pick = e => { const r = R.domElement.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, cam); return ray; };
  const onDown = e => { down = [e.clientX, e.clientY]; };
  const onMove = e => { if (e.pointerType !== 'mouse') return; const h = pick(e).intersectObjects(plots)[0]; const m = h ? h.object : null; if (m !== hover) { hover = m; R.domElement.style.cursor = m ? 'pointer' : 'grab'; recolor(); } };
  const onUp = e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const h = pick(e).intersectObjects(plots)[0];
    sel = h ? h.object : null; recolor(); onPick && onPick(sel ? sel.userData.id : null); };
  const onDbl = e => { const h = pick(e).intersectObject(plane)[0]; if (!h) return; const t = h.point, d = cam.position.clone().sub(ctl.target).setLength(140); flyTo(t.clone().add(d).toArray(), t.toArray(), 800); };
  R.domElement.addEventListener('pointerdown', onDown, true); R.domElement.addEventListener('pointermove', onMove);
  R.domElement.addEventListener('pointerup', onUp, true); R.domElement.addEventListener('dblclick', onDbl);

  const size = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(host); size();
  let live = true, run = true, last = performance.now(), raf = 0;
  const loop = () => {
    if (!run) return; raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (anim) { const k = Math.min(1, (now - anim.s) / anim.ms), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; cam.position.lerpVectors(anim.p0, anim.p1, e); ctl.target.lerpVectors(anim.t0, anim.t1, e); if (k >= 1) anim = null; }
    if (live) cars.forEach(c => { c.t = (c.t + c.sp * dt) % 1; placeCar(c); });
    ctl.update(); R.render(scene, cam);
  };
  cam.position.set(pc[0] + 60, 900, pc[1] + 1100); ctl.target.set(pc[0], 0, pc[1]);
  setMood('day'); recolor(); preset('3d', 1600); loop();

  return {
    setStatus(s) { status = s || {}; recolor(); },
    setMode(m) { mode = m; recolor(); },
    setMood, preset, zoomIn: () => zoom(0.7), zoomOut: () => zoom(1.4),
    setLive(v) { live = v; },
    clearPick() { sel = null; recolor(); },
    dispose() {
      run = false; cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose();
      R.domElement.removeEventListener('pointerdown', onDown, true); R.domElement.removeEventListener('pointermove', onMove);
      R.domElement.removeEventListener('pointerup', onUp, true); R.domElement.removeEventListener('dblclick', onDbl);
      scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { x.map?.dispose?.(); x.dispose?.(); }); });
      R.dispose(); R.domElement.remove();
    },
  };
}

export const hasWebGL = () => { try { const c = document.createElement('canvas'); return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch { return false; } };
