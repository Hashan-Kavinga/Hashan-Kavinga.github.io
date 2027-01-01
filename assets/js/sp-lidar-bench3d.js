/* 3D bench scene for sp-lidar-lab.html. The head's front surface comes from the bench's own recorded data. */
import * as T from '../vendor/three/three.module.min.js';

const GREEN = 0x2fd08a, AMBER = 0xffb727, BLUE = 0x6fb3ff;
const lerp = (a, b, u) => a + (b - a) * u;
const V = (x, y, z) => new T.Vector3(x, y, z);

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.65)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
function tableTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#59616a'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#20252a'; g.beginPath(); g.arc(32, 32, 7, 0, 7); g.fill();
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(36, 18); t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace;
  return t;
}
function faceTexture(w, h, paint) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

async function headMesh() {
  const img = new Image(); img.src = new URL('../img/lab/head-mesh.png', import.meta.url).href; await img.decode();
  const W = img.width / 2, H = img.height, c = document.createElement('canvas'); c.width = img.width; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, img.width, H).data, S = 0.0078;
  const pos = [], col = [], ids = [[], []], index = [];
  const at = (x, y, k) => d[(y * img.width + x) * 4 + k], inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && at(x, y, 2) > 0;
  const rim = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some((q) => !inside(x + q[0], y + q[1]));
  for (let side = 0; side < 2; side++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue;
    if (side && rim(x, y)) { ids[1][y * W + x] = ids[0][y * W + x]; continue; }   // share outline points so there is no seam
    ids[side][y * W + x] = pos.length / 3;
    const z = (at(x + side * W, y, 0) * 256 + at(x + side * W, y, 1)) / 64, a = side ? 0.62 : at(x, y, 2) / 255, k = 0.3 + 0.95 * a;
    pos.push(z * S, (H - 1 - y) * 2 * S, (x - W / 2) * 2 * S);
    col.push(0.86 * k, 0.60 * k, 0.47 * k);
  }
  const F = ids[0], B = ids[1], ok = (x, y) => inside(x, y) && inside(x + 1, y) && inside(x, y + 1) && inside(x + 1, y + 1);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    if (!ok(x, y)) continue;
    const a = y * W + x, b = a + 1, e = a + W, f = e + 1;
    index.push(F[a], F[b], F[e], F[b], F[f], F[e], B[a], B[e], B[b], B[b], B[e], B[f]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.setIndex(index); geo.computeVertexNormals();
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }));
  m.castShadow = true; return m;
}

export async function createBench(host, opts) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 60), glow = glowTexture();

  scene.add(new T.HemisphereLight(0xdfe9f5, 0x30343a, 1.5));
  const key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(-5, 8, 5); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 1, far: 22 }); scene.add(key);

  const mat = (c, r = 0.5, m = 0.2) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const black = mat(0x24282d, 0.45, 0.35), steel = mat(0xb9c2cb, 0.25, 0.85), cream = mat(0xe6e3d8, 0.6, 0);
  function add(geo, m, x, y, z, parent = scene) {
    const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  }
  const cube = (w, h, d, m, x, y, z, p) => add(new T.BoxGeometry(w, h, d), m, x, y, z, p);
  const post = (x, z, h) => { add(new T.CylinderGeometry(0.07, 0.07, h, 20), steel, x, h / 2, z); cube(0.5, 0.07, 0.34, black, x, 0.035, z); };

  // Table
  const side = mat(0x2b3036, 0.7, 0.2), top = new T.MeshStandardMaterial({ map: tableTexture(), roughness: 0.6, metalness: 0.35 });
  cube(12.4, 0.35, 6.2, [side, side, top, side, side, side], 0.1, -0.175, 0);

  // Laser, with its warning labels
  const AXIS = 1.15, laserTop = new T.MeshStandardMaterial({ roughness: 0.5, map: faceTexture(256, 128, (g) => {
    g.fillStyle = '#24282d'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#f2c21a';
    [34, 100, 166].forEach((x) => g.fillRect(x, 26, 52, 76)); g.fillStyle = '#24282d';
    [34, 100, 166].forEach((x) => { for (let i = 0; i < 4; i++) g.fillRect(x + 8, 38 + i * 15, 36, 4); });
  }) });
  cube(1.7, 0.42, 0.85, [black, black, laserTop, black, black, black], -4.6, AXIS, -0.55);
  post(-5.1, -0.55, 0.94); post(-4.1, -0.55, 0.94);
  add(new T.CylinderGeometry(0.11, 0.11, 0.3, 20), steel, -3.62, AXIS, -0.55).rotation.z = Math.PI / 2;
  const LASER = V(-3.45, AXIS, -0.55);

  // Galvo: two small mirrors on their motors
  const GALVO = V(-2.55, AXIS, -0.55), mirror = mat(0xe8f1fa, 0.08, 1);
  post(-2.55, -0.55, 0.62); cube(0.62, 0.14, 0.62, black, -2.55, 0.66, -0.55);
  add(new T.CylinderGeometry(0.15, 0.15, 0.5, 24), black, -2.55, 0.86, -0.55);
  const m1 = cube(0.04, 0.5, 0.34, mirror, GALVO.x, GALVO.y + 0.08, GALVO.z); m1.rotation.y = 0.75;
  const motor = add(new T.CylinderGeometry(0.15, 0.15, 0.5, 24), black, -2.3, AXIS + 0.02, -1.15); motor.rotation.x = Math.PI / 2;
  const m2 = cube(0.28, 0.04, 0.34, mirror, -2.3, AXIS + 0.02, -0.78); m2.rotation.z = 0.7;

  // SPAD
  const SPAD = V(-3.02, AXIS, 1.0);
  cube(0.95, 0.66, 0.85, black, -3.65, AXIS, 1.0); post(-3.65, 1.0, 0.82);
  add(new T.CylinderGeometry(0.2, 0.2, 0.18, 28), steel, -3.1, AXIS, 1.0).rotation.z = Math.PI / 2;
  const lens = add(new T.CircleGeometry(0.15, 28), new T.MeshStandardMaterial({ color: 0x17324d, roughness: 0.1, metalness: 0.4, emissive: AMBER, emissiveIntensity: 0 }), -3.005, AXIS, 1.0);
  lens.rotation.y = Math.PI / 2;

  // PicoHarp timing module with a working display
  const disp = document.createElement('canvas'); disp.width = 256; disp.height = 128; const dg = disp.getContext('2d');
  const dispTex = new T.CanvasTexture(disp); dispTex.colorSpace = T.SRGBColorSpace;
  cube(1.9, 1.75, 1.7, cream, -4.4, 0.9, -2.15);
  cube(1.74, 1.15, 0.04, mat(0xc9cdd0, 0.5, 0.3), -4.4, 0.98, -1.29);
  add(new T.PlaneGeometry(0.98, 0.49), new T.MeshBasicMaterial({ map: dispTex, toneMapped: false }), -4.66, 1.2, -1.262).castShadow = false;
  const SYNC = V(-3.85, 1.2, -1.25), STOP = V(-3.85, 0.72, -1.25);
  [SYNC, STOP].forEach((p) => { add(new T.CylinderGeometry(0.065, 0.065, 0.16, 16), mat(0xd6a63a, 0.3, 0.8), p.x, p.y, p.z).rotation.x = Math.PI / 2; });

  // Cables
  function cable(pts) {
    const c = new T.CatmullRomCurve3(pts); const o = new T.Mesh(new T.TubeGeometry(c, 60, 0.035, 10), mat(0x15181b, 0.6, 0.1)); o.castShadow = true; scene.add(o); return c;
  }
  const syncCable = cable([V(-5.42, AXIS, -0.55), V(-5.75, 0.9, -0.5), V(-5.5, 0.1, -0.2), V(-4.2, 0.06, -0.15), V(-3.5, 0.25, -0.95), V(-3.7, 1.1, -1.05), SYNC]);
  const stopCable = cable([V(-4.12, AXIS, 1.0), V(-4.6, 0.8, 1.0), V(-4.8, 0.08, 0.7), V(-4.3, 0.05, 0.2), V(-3.5, 0.06, -0.3), V(-3.55, 0.5, -1.0), STOP]);

  // Lamp for background light
  const LAMP = V(-0.3, 1.0, -2.45), bulbMat = new T.MeshStandardMaterial({ color: 0xfff1cf, emissive: AMBER, emissiveIntensity: 1 });
  add(new T.CylinderGeometry(0.3, 0.36, 0.5, 28), steel, LAMP.x, 0.25, LAMP.z); add(new T.SphereGeometry(0.27, 28, 20), bulbMat, LAMP.x, 0.78, LAMP.z).castShadow = false;
  const lampLight = new T.PointLight(0xffc766, 4, 9, 1.6); lampLight.position.set(LAMP.x, 0.95, LAMP.z); scene.add(lampLight);

  // Target on a stack of books, as in the lab
  const target = new T.Group(); scene.add(target);
  [[0x8b3540, 1.75, 1.5], [0x2f4f7d, 1.65, 1.42], [0x2c6a5b, 1.6, 1.45]].forEach((b, i) => {
    cube(b[1], 0.17, b[2], mat(b[0], 0.7, 0), 0.55, 0.085 + i * 0.17, 0, target).rotation.y = [0.05, -0.06, 0.03][i];
  });
  const head = await headMesh(); head.position.set(-0.25, 0.51, 0); head.receiveShadow = true; target.add(head);
  target.updateMatrixWorld(true);
  const NOSE = new T.Raycaster(V(-6, 1.38, 0), V(1, 0, 0)).intersectObject(head)[0].point.clone();

  // Light
  const additive = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false };
  const sprite = (c, s) => { const o = new T.Sprite(new T.SpriteMaterial({ map: glow, color: c, ...additive })); o.scale.setScalar(s); o.visible = false; scene.add(o); return o; };
  const ball = (c, r) => { const o = new T.Mesh(new T.SphereGeometry(r, 16, 12), new T.MeshBasicMaterial({ color: c, toneMapped: false })); o.visible = false; scene.add(o); return o; };
  const trail = []; for (let i = 0; i < 14; i++) trail.push(sprite(GREEN, 0.55 * (1 - i / 18)));
  const pulse = ball(0xd6ffe9, 0.07), photon = ball(0xd6ffe9, 0.075), photonGlow = sprite(GREEN, 0.7), spot = sprite(GREEN, 1.3);
  const sig = ball(BLUE, 0.075), sigGlow = sprite(BLUE, 0.6);
  const shells = [0, 1, 2].map(() => {
    const o = new T.Mesh(new T.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2.3), new T.MeshBasicMaterial({ color: GREEN, side: T.DoubleSide, ...additive }));
    o.rotation.z = Math.PI / 2; scene.add(o); return o;
  });
  const beamMat = (c, o) => new T.MeshBasicMaterial({ color: c, opacity: o, ...additive });
  const rod = (m) => { const o = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 1, 8), m); scene.add(o); return o; };
  const b1 = rod(beamMat(GREEN, 0.45)), b2 = rod(beamMat(GREEN, 0.45)), b3 = rod(beamMat(AMBER, 0.3));
  function between(o, a, b) { o.position.copy(a).lerp(b, 0.5); o.scale.y = a.distanceTo(b); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); }

  // Labels follow the parts
  const layer = document.createElement('div'); layer.className = 'lab-labels'; layer.setAttribute('aria-hidden', 'true');
  const hit = V(0, 0, 0), labels = [['Laser', V(-4.9, 1.5, -0.3)], ['Galvo mirrors', V(-2.35, 1.72, -0.6)], ['SPAD', V(-3.7, 0.62, 1.5)], ['Timing module', V(-4.4, 2.15, -2.1)], ['Lamp', V(LAMP.x, 1.3, LAMP.z)], ['Target', V(0, 2.8, 0)]]
    .map(([n, p]) => { const e = document.createElement('span'); e.textContent = n; layer.appendChild(e); return { e, p }; });
  host.append(renderer.domElement, layer);

  // Drag to rotate, within limits
  let az = -0.62, el = 0.42, touched = false, drag = null, W = 0, H = 0;
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; touched = true; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    az = Math.max(-1.25, Math.min(0.9, az - (e.clientX - drag[0]) * 0.006)); el = Math.max(0.12, Math.min(1.25, el + (e.clientY - drag[1]) * 0.005));
    drag = [e.clientX, e.clientY]; opts.onChange();
  });
  ['pointerup', 'pointercancel'].forEach((n) => cv.addEventListener(n, () => { drag = null; }));

  function display(s) {
    dg.fillStyle = '#0d1a14'; dg.fillRect(0, 0, 256, 128); dg.fillStyle = '#7dffc4'; dg.textAlign = 'center';
    dg.font = '700 58px monospace'; dg.fillText(s.clock.toFixed(1), 128, 70); dg.font = '26px monospace'; dg.fillText('ns', 128, 108); dispTex.needsUpdate = true;
  }

  function render(s, now) {
    const w = host.clientWidth, h = host.clientHeight;
    if (w !== W || h !== H) { W = w; H = h; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    target.position.x = lerp(-0.1, 4.0, (s.dist - 0.5) / 2.5); hit.copy(NOSE); hit.x += target.position.x;
    labels[5].p.x = target.position.x + 0.4;
    const a = az + (touched || opts.still ? 0 : 0.1 * Math.sin(now / 3200)), R = Math.max(13.4, 22.5 / cam.aspect), c = V(-0.75, 0.7, -0.2);
    cam.position.set(c.x + R * Math.sin(a) * Math.cos(el), c.y + R * Math.sin(el), c.z + R * Math.cos(a) * Math.cos(el)); cam.lookAt(c);

    between(b1, LASER, GALVO); between(b2, GALVO, hit); between(b3, hit, SPAD);
    bulbMat.emissiveIntensity = 0.15 + s.amb * 0.9; lampLight.intensity = s.amb * 2.4;
    const Tf = s.tof, t = s.t, live = !s.hold, L1 = LASER.distanceTo(GALVO), L2 = GALVO.distanceTo(hit);
    const along = (u) => { const q = u * (L1 + L2); return q < L1 ? LASER.clone().lerp(GALVO, q / L1) : GALVO.clone().lerp(hit, (q - L1) / L2); };
    const out = live && t < Tf / 2, u = t / (Tf / 2);
    pulse.visible = out; if (out) pulse.position.copy(along(u));
    trail.forEach((o, i) => { const q = u - i * 0.1 / (L1 + L2); o.visible = out && q > 0; if (o.visible) { o.position.copy(along(q)); o.material.opacity = 0.8 * (1 - i / 14); } });
    const v = (t - Tf / 2) / (Tf / 2), back = live && v >= 0 && v < 1;
    spot.visible = back && v < 0.5; spot.position.copy(hit); spot.material.opacity = 1 - 2 * v;
    shells.forEach((o, i) => { const q = v - i * 0.07; o.visible = back && q > 0; o.position.copy(hit); o.scale.setScalar(0.1 + 2.3 * q); o.material.opacity = Math.max(0, 0.2 * (1 - q) ** 1.5 / (1 + i)); });
    const bg = live && s.kind === 'background' && t < s.time && t > s.time - 3, echo = back && s.kind === 'signal' && !s.done;
    photon.visible = photonGlow.visible = bg || echo;
    if (echo) photon.position.copy(hit).lerp(SPAD, Math.min(1, v)); if (bg) photon.position.copy(LAMP).lerp(SPAD, (t - s.time + 3) / 3);
    photonGlow.position.copy(photon.position); photon.material.color.set(bg ? 0xffe9b8 : 0xd6ffe9); photonGlow.material.color.set(bg ? AMBER : GREEN);
    const age = s.done && s.kind !== 'none' && live ? t - s.time : 9;
    lens.material.emissiveIntensity = Math.max(0, 3 * (1 - age / 1.6));
    const wire = age < 1.6 ? stopCable.getPoint(age / 1.6) : live && t < 1.6 ? syncCable.getPoint(t / 1.6) : null;
    sig.visible = sigGlow.visible = !!wire;
    if (wire) { sig.position.copy(wire); sigGlow.position.copy(wire); sig.material.color.set(age < 1.6 ? AMBER : BLUE); sigGlow.material.color.set(age < 1.6 ? AMBER : BLUE); }
    display(s); renderer.render(scene, cam);
    labels.forEach((l) => { const p = l.p.clone().project(cam); l.e.style.transform = `translate(-50%,-50%) translate(${((p.x + 1) / 2 * W).toFixed(1)}px,${((1 - p.y) / 2 * H).toFixed(1)}px)`; });
  }
  return { render };
}
