/* Data cube (x, y, arrival time) for sp-lidar-lab.html, built from the bench's recorded transient frames. */
import * as T from '../vendor/three/three.module.min.js';

const W = 208, H = 250, COLS = 10, N = 90, STEP = 2;            // sprite layout; every 2nd pixel is used
const NX = W / STEP, NY = H / STEP, SX = 1.75, SY = 2.1, ST = 2.3;
const FONT = '"Open Sans", sans-serif';
const SCAN = 9, HOLD = 3.5, SWEEP = 9;                          // seconds
const el = (id) => document.getElementById(id);

function ramp(u) {                                              // blue = early, red = late, as in the depth map
  const s = [[0.10, 0.35, 1], [0.05, 0.80, 1], [0.35, 1, 0.55], [1, 0.82, 0.15], [1, 0.28, 0.10]], q = Math.min(3.999, Math.max(0, u) * 4), i = Math.floor(q), f = q - i;
  return s[i].map((a, k) => a + (s[i + 1][k] - a) * f);
}
function random(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

export async function createCube(host, plot, reduced) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const img = new Image(); img.src = 'assets/img/lab/transient-sprite.jpg'; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const val = (x, y, k) => d[((Math.floor(k / COLS) * H + y) * c.width + (k % COLS) * W + x) * 4];

  // Dots, in scan order, drawn in proportion to the recorded brightness
  const rnd = random(7), pos = [], col = [], rowEnd = new Uint32Array(NX * NY);
  const px = (x) => (x / W - 0.5) * SX, py = (y) => (0.5 - y / H) * SY, pz = (k) => (0.5 - k / N) * ST;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x = i * STEP, y = j * STEP;
    for (let k = 0; k < N; k++) {
      const v = val(x, y, k); if (v < 9) continue;
      if (rnd() > 0.75 * Math.pow(v / 255, 0.75)) continue;
      pos.push(px(x + rnd() * STEP), py(y + rnd() * STEP), pz(k + rnd()));
      const r = ramp((k - 2) / 56), b = 0.35 + 0.65 * v / 255; col.push(r[0] * b, r[1] * b, r[2] * b);
    }
    rowEnd[j * NX + i] = pos.length / 3;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const mat = new T.PointsMaterial({ size: 0.02, vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false, blending: T.AdditiveBlending });
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 40);
  const dots = new T.Points(geo, mat); dots.frustumCulled = false; scene.add(dots);
  scene.add(new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(SX, SY, ST)), new T.LineBasicMaterial({ color: 0x8b96a3 })));

  const needle = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0, ST / 2), new T.Vector3(0, 0, -ST / 2)]), new T.LineBasicMaterial({ color: 0xffffff }));
  scene.add(needle);
  const tex = new T.Texture(img); tex.colorSpace = T.SRGBColorSpace; tex.repeat.set(1 / COLS, 1 / 9); tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
  const slice = new T.Group(); scene.add(slice);
  slice.add(new T.Mesh(new T.PlaneGeometry(SX, SY), new T.MeshBasicMaterial({ map: tex, color: 0xd8d8d8, side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false })));
  slice.add(new T.LineSegments(new T.EdgesGeometry(new T.PlaneGeometry(SX, SY)), new T.LineBasicMaterial({ color: 0xffb727 })));

  const layer = document.createElement('div'); layer.className = 'lab-labels'; layer.setAttribute('aria-hidden', 'true');
  const labels = [['x', 0, -SY / 2 - 0.13, ST / 2], ['y', -SX / 2 - 0.13, 0, ST / 2], ['arrival time t', SX / 2 + 0.12, -SY / 2 - 0.1, 0]].map((l) => {
    const e = document.createElement('span'); e.textContent = l[0]; layer.appendChild(e); return { e, p: new T.Vector3(l[1], l[2], l[3]) };
  });
  host.replaceChildren(renderer.domElement, layer);

  let clock = reduced ? SCAN + 0.01 : 0, playing = !reduced, visible = false, last = 0, az = 0.62, tilt = 0.24, touched = false, drag = null, w0 = 0, h0 = 0;
  const btn = el('cube-play'), slider = el('cube-t'), status = el('cube-status'), TOTAL = SCAN + HOLD + SWEEP + 1;
  const label = () => { btn.textContent = playing ? 'Pause' : 'Play'; };

  function histogram(x, y, k) {
    const r = plot.getBoundingClientRect(), dp = Math.min(window.devicePixelRatio || 1, 2);
    plot.width = Math.round(r.width * dp); plot.height = Math.round(r.height * dp);
    const q = plot.getContext('2d'); q.scale(dp, dp);
    const L = 30, R = r.width - 10, A = 44, B = r.height - 32, v = [];
    for (let t = 0; t < N; t++) { let s = 0, n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < W && Y < H) { s += val(X, Y, t); n++; } } v.push(s / n); }
    const mx = Math.max(25, ...v), bw = (R - L) / N;
    q.font = '600 12px ' + FONT; q.fillStyle = '#e8ecf0'; q.fillText('Histogram at one pixel', L, 16);
    q.font = '11px ' + FONT; q.fillStyle = '#aab4bf'; q.fillText('x = ' + x + ', y = ' + y, L, 32);
    v.forEach((a, t) => { q.fillStyle = 'rgb(' + ramp((t - 2) / 56).map((s) => Math.round(s * 255)).join() + ')'; const h = a / mx * (B - A); q.fillRect(L + t * bw, B - h, Math.max(1, bw - 0.6), h); });
    q.strokeStyle = '#3b444e'; q.beginPath(); q.moveTo(L, A); q.lineTo(L, B); q.lineTo(R, B); q.stroke();
    q.fillStyle = '#aab4bf'; q.textAlign = 'center'; q.fillText('Arrival time t, later →', (L + R) / 2, B + 20);
    q.save(); q.translate(14, (A + B) / 2); q.rotate(-Math.PI / 2); q.fillText('Recorded brightness', 0, 0); q.restore();
    if (k >= 0) { q.strokeStyle = '#ffb727'; q.lineWidth = 1.5; const X = L + (k + 0.5) * bw; q.beginPath(); q.moveTo(X, A); q.lineTo(X, B); q.stroke(); }
  }

  function draw(now) {
    const w = host.clientWidth, h = host.clientHeight;
    if (w !== w0 || h !== h0) { w0 = w; h0 = h; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const a = az + (touched || reduced ? 0 : 0.22 * Math.sin(now / 3600)), R = Math.max(6.5, 7.0 / cam.aspect);
    cam.position.set(R * Math.sin(a) * Math.cos(tilt), R * Math.sin(tilt), R * Math.cos(a) * Math.cos(tilt)); cam.lookAt(0, -0.04, 0);
    const scanning = clock < SCAN, sweeping = clock >= SCAN + HOLD;
    let k = -1, x = 104, y = 119, msg;
    if (scanning) {
      const n = Math.min(NX * NY - 1, Math.floor(clock / SCAN * NX * NY)), j = Math.floor(n / NX), i = n % NX;
      x = i * STEP; y = j * STEP; geo.setDrawRange(0, rowEnd[n]); needle.position.set(px(x), py(y), 0); msg = 'The beam scans the scene. Each pixel adds its own histogram to the cube.';
    } else {
      geo.setDrawRange(0, Infinity); needle.position.set(px(x), py(y), 0);
      msg = 'The finished cube: two image directions and arrival time. Colour shows time, from blue (early) to red (late).';
    }
    if (sweeping) {
      k = Math.min(N - 1, Math.floor((clock - SCAN - HOLD) / SWEEP * N)); slice.position.z = pz(k + 0.5);
      tex.offset.set((k % COLS) / COLS, 1 - (Math.floor(k / COLS) + 1) / 9); msg = 'One slice of the cube is an image of the light at that instant.'; slider.value = k;
    } else slider.value = 0;
    slice.visible = sweeping; mat.opacity = sweeping ? 0.09 : 0.3;
    if (status.textContent !== msg) status.textContent = msg;
    renderer.render(scene, cam); histogram(x, y, k);
    labels.forEach((l) => { const p = l.p.clone().project(cam); l.e.style.transform = `translate(-50%,-50%) translate(${((p.x + 1) / 2 * w).toFixed(1)}px,${((1 - p.y) / 2 * h).toFixed(1)}px)`; });
  }
  const redraw = () => { if (!playing) draw(performance.now()); };

  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; touched = true; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; az -= (e.clientX - drag[0]) * 0.008; tilt = Math.max(-1.2, Math.min(1.3, tilt + (e.clientY - drag[1]) * 0.006)); drag = [e.clientX, e.clientY]; redraw(); });
  ['pointerup', 'pointercancel'].forEach((n) => cv.addEventListener(n, () => { drag = null; }));
  btn.addEventListener('click', () => { playing = !playing; label(); });
  el('cube-rescan').addEventListener('click', () => { clock = 0; playing = true; label(); });
  slider.addEventListener('input', () => { playing = false; label(); clock = SCAN + HOLD + (+slider.value + 0.5) / N * SWEEP; redraw(); });
  window.addEventListener('resize', redraw);
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; }, { threshold: 0.05 }).observe(host);
  label(); draw(0);
  requestAnimationFrame(function loop(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    if (playing && visible) { clock += dt; if (clock > TOTAL) clock = SCAN; draw(ts); }   // after the first scan, keep replaying the cube and the sweep
    requestAnimationFrame(loop);
  });
  return pos.length / 3;
}
