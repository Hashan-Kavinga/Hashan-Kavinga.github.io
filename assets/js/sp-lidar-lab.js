/* Animations for sp-lidar-lab.html: (1) illustrated pulse + histogram, (2) recorded transient viewer. */
(function () {
  'use strict';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FONT = '"Open Sans", sans-serif';
  var GREEN = '#2fd08a', AMBER = '#ffb727', GREY = '#8b96a3', INK = '#e8ecf0', BLUE = '#6fb3ff';

  function fit(cv) {
    var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    var c = cv.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, r.width, r.height);
    return { c: c, w: r.width, h: r.height };
  }
  function whenVisible(el, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (e) { cb(e[e.length - 1].isIntersecting); }, { threshold: 0.05 }).observe(el);
  }

  /* ---------- 1. Pulse and histogram (simulated) ---------- */
  (function () {
    var bench = document.getElementById('pulse-canvas'), hist = document.getElementById('hist-canvas');
    if (!bench) return;
    var WINDOW = 25, BINS = 84, C = 0.299792458;      // 40 MHz period in ns; m/ns
    var dist = document.getElementById('dist'), amb = document.getElementById('amb');
    var playBtn = document.getElementById('pulse-play'), status = document.getElementById('pulse-status');
    var bench3d = null;
    var counts, pulses, detected, t, playing = !reduced, visible = false, last = 0, shot, hold;
    // The first slow pulses are scripted so every outcome is seen once.
    var SCRIPT = ['signal', 'none', 'background', 'signal'];
    var TEXT = {
      signal: 'An echo photon is detected. Its arrival time goes into the histogram.',
      none: 'No photon is detected this time. That is the usual outcome.',
      background: 'A background photon is detected. It arrives at a random time.'
    };

    function gauss() {
      return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.283185 * Math.random());
    }
    function tof() { return 2 * dist.value / C; }
    function draw1(kind) {
      var x = kind === 'signal' ? tof() + 0.3 * gauss() : Math.random() * WINDOW;
      return Math.max(0, Math.min(WINDOW - 1e-6, x));
    }
    function randomKind() {
      var s = 0.05, b = 0.05 * amb.value, u = Math.random();
      return u < s ? 'signal' : u < s + b ? 'background' : 'none';
    }
    function record(kind, time) {
      pulses++;
      if (kind !== 'none') { detected++; counts[Math.floor(time / WINDOW * BINS)]++; }
    }
    function newShot() {
      var kind = pulses < SCRIPT.length ? SCRIPT[pulses] : randomKind();
      shot = { kind: kind, time: draw1(kind), done: false };
      t = 0;
    }
    function reset() {
      counts = new Array(BINS).fill(0); pulses = 0; detected = 0; hold = 0; newShot();
    }
    function fast() { return pulses >= SCRIPT.length; }

    function step(dt) {
      if (hold > 0) { hold -= dt; if (hold <= 0) reset(); return; }
      t += dt * (fast() ? 26 : 7);                     // ns of "light time" per second of animation
      if (!shot.done && (shot.kind === 'none' ? t >= tof() + 1 : t >= shot.time)) {
        record(shot.kind, shot.time); shot.done = true;
      }
      if (fast()) {
        var n = Math.round(Math.min(160, 4 + pulses / 60) * dt * 60);
        for (var i = 0; i < n; i++) { var k = randomKind(); record(k, draw1(k)); }
        if (pulses >= 20000) { hold = 3.5; return; }
      }
      if (t > WINDOW) newShot();
    }

    function box(c, x, y, w, h, title, sub, col) {
      c.fillStyle = '#242b33'; c.strokeStyle = col; c.lineWidth = 1.5;
      c.beginPath(); c.rect(x, y, w, h); c.fill(); c.stroke();
      c.textAlign = 'center'; c.fillStyle = INK; c.font = '600 12px ' + FONT;
      c.fillText(title, x + w / 2, y + h / 2 - 2);
      c.fillStyle = '#aab4bf'; c.font = '11px ' + FONT; c.fillText(sub, x + w / 2, y + h / 2 + 13);
    }
    function head(c, x, y, s) {
      c.save(); c.translate(x, y); c.scale(-s, s); c.fillStyle = '#d9a58c';
      c.beginPath(); c.moveTo(-10, 46); c.lineTo(-10, 28);
      c.bezierCurveTo(-34, 16, -34, -40, 4, -42); c.bezierCurveTo(26, -42, 30, -22, 28, -12);
      c.lineTo(37, 3); c.lineTo(29, 6); c.lineTo(30, 16); c.lineTo(26, 27);
      c.lineTo(14, 29); c.lineTo(16, 46); c.closePath(); c.fill(); c.restore();
    }
    function lerp(a, b, u) { return a + (b - a) * u; }
    function blob(c, x, y, col, r) {
      var g = c.createRadialGradient(x, y, 0, x, y, r * 3);
      g.addColorStop(0, col); g.addColorStop(0.35, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3, 0, 7); c.fill();
    }

    function drawBench() {
      if (bench3d) {
        bench3d.render({ t: t, tof: tof(), dist: +dist.value, amb: +amb.value, kind: shot.kind, time: shot.time, done: shot.done, hold: hold > 0,
          clock: hold > 0 ? tof() : shot.done && shot.kind !== 'none' ? shot.time : Math.min(t, WINDOW) }, performance.now());
        return;
      }
      var f = fit(bench), c = f.c, w = f.w, small = w < 560;
      var bw = small ? 84 : 122, bh = 46, x0 = small ? 8 : 20;
      var yL = 40, yS = 128, yT = 224;
      var gx = x0 + bw + (small ? 26 : 56), gy = yL + bh / 2;
      var near = gx + (small ? 62 : 110), far = w - (small ? 30 : 60);
      var tx = lerp(near, far, (dist.value - 0.5) / 2.5), ty = 104;
      var hx = tx - (small ? 26 : 37) * 1, sy = yS + bh / 2, sx = x0 + bw;
      // wires
      c.lineWidth = 1.5; c.strokeStyle = '#4b5560'; c.setLineDash([4, 4]);
      c.beginPath(); c.moveTo(x0 + 12, yL + bh); c.lineTo(x0 + 12, yT); c.stroke();
      c.beginPath(); c.moveTo(x0 + bw / 2 + 14, yS + bh); c.lineTo(x0 + bw / 2 + 14, yT); c.stroke();
      c.setLineDash([]);
      // optical paths
      c.strokeStyle = 'rgba(47,208,138,.28)';
      c.beginPath(); c.moveTo(x0 + bw, gy); c.lineTo(gx, gy); c.lineTo(hx, ty); c.stroke();
      c.strokeStyle = 'rgba(255,183,39,.25)';
      c.beginPath(); c.moveTo(hx, ty); c.lineTo(sx, sy); c.stroke();
      head(c, tx, ty, small ? 0.7 : 1);
      // hardware
      box(c, x0, yL, bw, bh, 'Laser', small ? '510 nm' : 'PILAS, 510 nm', GREEN);
      box(c, x0, yS, bw, bh, 'SPAD', small ? 'MPD' : 'MPD PDM', AMBER);
      box(c, x0, yT, bw, bh, 'TCSPC', 'PicoHarp 300', BLUE);
      c.save(); c.translate(gx, gy); c.rotate(0.95); c.fillStyle = '#cfd8e1'; c.fillRect(-15, -3, 30, 6); c.restore();
      c.textAlign = 'center'; c.fillStyle = INK; c.font = '600 12px ' + FONT; c.fillText('Galvo mirrors', gx + 8, gy - 24);
      c.fillStyle = '#aab4bf'; c.font = '11px ' + FONT;
      c.fillText('Target, ' + (+dist.value).toFixed(1) + ' m', Math.min(tx, w - 46), ty + (small ? 50 : 66));
      c.textAlign = 'left';
      c.fillText('sync', x0 + 18, yL + bh + 20); c.fillText('photon', x0 + bw / 2 + 20, yS + bh + 26);
      // stopwatch
      var T = tof(), now = shot.done && shot.kind !== 'none' ? shot.time : t;
      var wx = x0 + bw + (small ? 12 : 24);
      c.fillStyle = INK; c.font = '600 ' + (small ? 18 : 22) + 'px ' + FONT;
      c.fillText((hold > 0 ? T : Math.min(now, WINDOW)).toFixed(1) + ' ns', wx, yT + 22);
      c.fillStyle = '#aab4bf'; c.font = '11px ' + FONT;
      c.fillText(hold > 0 ? 'echo time at the peak' : shot.done && shot.kind !== 'none' ? 'photon time stamped' : 'time since the pulse left', wx, yT + 40);
      if (hold > 0) return;
      // sync signal on the wire, then light
      if (t < 1.6) { c.fillStyle = BLUE; c.beginPath(); c.arc(x0 + 12, lerp(yL + bh, yT, t / 1.6), 4, 0, 7); c.fill(); }
      if (t < T / 2) {
        var u = t / (T / 2), a = gx - x0 - bw, b = Math.hypot(hx - gx, ty - gy), s = u * (a + b);
        if (s < a) blob(c, x0 + bw + s, gy, GREEN, 5);
        else blob(c, lerp(gx, hx, (s - a) / b), lerp(gy, ty, (s - a) / b), GREEN, 5);
      } else if (t < T) {
        var v = (t - T / 2) / (T / 2), R = 10 + 70 * v;
        c.strokeStyle = 'rgba(47,208,138,' + (0.5 * (1 - v)).toFixed(3) + ')'; c.lineWidth = 2;
        c.beginPath(); c.arc(hx, ty, R, Math.PI * 0.62, Math.PI * 1.38); c.stroke();
        if (shot.kind === 'signal') blob(c, lerp(hx, sx, v), lerp(ty, sy, v), GREEN, 3.5);
      }
      if (shot.kind === 'background' && t < shot.time && t > shot.time - 3) {
        var q = (t - shot.time + 3) / 3;
        blob(c, lerp(sx + 130, sx, q), lerp(sy + 66, sy, q), AMBER, 3.5);
      }
      if (shot.done && shot.kind !== 'none' && t - shot.time < 1.6) {
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0 - 3, yS - 3, bw + 6, bh + 6);
        c.fillStyle = AMBER; c.beginPath();
        c.arc(x0 + bw / 2 + 14, lerp(yS + bh, yT, (t - shot.time) / 1.6), 4, 0, 7); c.fill();
      }
    }

    function drawHist() {
      var f = fit(hist), c = f.c, DX = 30, DY = 20, L = 42, R = f.w - 12 - DX, T0 = 36 + DY, B = f.h - 42, W = R - L, H = B - T0;
      var mx = Math.max(4, Math.max.apply(null, counts) * 1.08), T = tof(), bw = W / BINS;
      function quad(col, p) { c.fillStyle = col; c.beginPath(); c.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); }
      // room: back wall, side wall, floor
      var g = c.createLinearGradient(0, T0 - DY, 0, B); g.addColorStop(0, '#20262c'); g.addColorStop(1, '#2b333b');
      quad(g, [L + DX, T0 - DY, R + DX, T0 - DY, R + DX, B - DY, L + DX, B - DY]);
      quad('#1f252b', [L, T0, L + DX, T0 - DY, L + DX, B - DY, L, B]);
      quad('#39424c', [L, B, L + DX, B - DY, R + DX, B - DY, R, B]);
      c.strokeStyle = 'rgba(255,255,255,.09)'; c.lineWidth = 1;
      for (var q = 1; q <= 4; q++) { var gy = B - q / 4 * H; c.beginPath(); c.moveTo(L, gy); c.lineTo(L + DX, gy - DY); c.lineTo(R + DX, gy - DY); c.stroke(); }
      c.font = '11px ' + FONT; c.textAlign = 'center';
      for (var k = 0; k <= 25; k += 5) {
        var tx = L + k / WINDOW * W; c.beginPath(); c.moveTo(tx, B); c.lineTo(tx + DX, B - DY); c.stroke();
        c.fillStyle = '#aab4bf'; c.fillText(k, tx, B + 15);
      }
      c.fillText('Arrival time (ns)', L + W / 2, B + 32);
      c.textAlign = 'right'; c.fillText(Math.round(mx), L - 6, T0 + 6); c.fillText('0', L - 6, B);
      c.save(); c.translate(12, T0 + H / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText('Photon count', 0, 0); c.restore();
      // expected echo time, drawn in the plane of the bars
      var px = L + T / WINDOW * W + DX * 0.4, right = px > L + W * 0.65;
      c.strokeStyle = 'rgba(232,236,240,.5)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(px, T0 - DY); c.lineTo(px, B - DY * 0.4); c.stroke(); c.setLineDash([]);
      c.textAlign = right ? 'right' : 'left'; c.fillStyle = INK; c.fillText('echo at 2d/c = ' + T.toFixed(1) + ' ns', px + (right ? 4 : -4), T0 - DY - 9);
      // solid bars: side, top, front; drawn left to right so nearer faces cover farther ones
      var sx = DX * 0.2, sy = DY * 0.2, dx = DX * 0.45, dy = DY * 0.45, now = !fast() && shot.done && shot.kind !== 'none' ? Math.floor(shot.time / WINDOW * BINS) : -1;
      for (var i = 0; i < BINS; i++) if (counts[i]) {
        var hh = counts[i] / mx * H, x = L + i * bw + sx, x2 = x + Math.max(1, bw - 0.7), y = B - sy, yt = y - hh;
        quad(i === now ? '#c9ccd0' : '#9a6a0c', [x2, y, x2 + dx, y - dy, x2 + dx, yt - dy, x2, yt]);
        quad(i === now ? '#ffffff' : '#ffdb8c', [x, yt, x + dx, yt - dy, x2 + dx, yt - dy, x2, yt]);
        quad(i === now ? '#fff3d6' : AMBER, [x, y, x2, y, x2, yt, x, yt]);
      }
      document.getElementById('n-pulses').textContent = pulses.toLocaleString('en-US');
      document.getElementById('n-photons').textContent = detected.toLocaleString('en-US');
    }

    function draw() {
      drawBench(); drawHist();
      var msg = hold > 0 ? 'The peak gives the distance: d = c × t / 2 = ' + (+dist.value).toFixed(1) + ' m.'
        : fast() ? 'Sped up: thousands of pulses. The echo piles up while background spreads out.'
        : shot.done ? TEXT[shot.kind]
        : t < tof() / 2 ? 'The laser fires and the sync signal starts the clock.' : 'Light scatters off the target and a little heads back.';
      if (status.textContent !== msg) status.textContent = msg;
    }
    function label() { playBtn.textContent = playing ? 'Pause' : 'Play'; }
    function loop(ts) {
      var dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
      if (playing && visible) { step(dt); draw(); }
      requestAnimationFrame(loop);
    }
    playBtn.addEventListener('click', function () { playing = !playing; label(); });
    document.getElementById('pulse-restart').addEventListener('click', function () { reset(); playing = true; label(); draw(); });
    [dist, amb].forEach(function (el) {
      el.addEventListener('input', function () {
        document.getElementById('dist-out').textContent = (+dist.value).toFixed(1) + ' m';
        document.getElementById('amb-out').textContent = (+amb.value).toFixed(1) + '×';
        var wasFast = fast(); reset();
        if (wasFast) { pulses = SCRIPT.length; newShot(); }   // skip the slow intro when exploring
        draw();
      });
    });
    window.addEventListener('resize', draw);
    reset();
    if (reduced) { while (pulses < 6000) { var k = pulses < 4 ? SCRIPT[pulses] : randomKind(); record(k, draw1(k)); } }
    label(); draw(); whenVisible(bench.parentNode, function (v) { visible = v; if (v) draw(); });
    requestAnimationFrame(loop);

    // Swap the flat drawing for the 3D scene. If WebGL is missing, the flat drawing stays.
    var host = document.getElementById('bench-3d');
    import('./sp-lidar-bench3d.js?v=2').then(function (m) {
      return m.createBench(host, { still: reduced, onChange: function () { if (!playing) drawBench(); } });
    }).then(function (b) {
      bench3d = b; bench.style.display = 'none'; host.style.display = 'block';
      document.getElementById('drag-hint').hidden = false; draw();
    }).catch(function (e) { document.getElementById('no-3d').hidden = false; if (window.console) console.info('3D view unavailable, using the 2D drawing.', e); });
  })();

  /* ---------- 2. Recorded transient ---------- */
  (function () {
    var view = document.getElementById('trans-canvas'), plot = document.getElementById('trans-plot');
    if (!view) return;
    var W = 208, H = 250, COLS = 10, N = 90, slider = document.getElementById('trans-t');
    var btn = document.getElementById('trans-play'), img = new Image(), data = null;
    var playing = !reduced, visible = false, pos = reduced ? 14 : 0, last = 0;
    var pts = [{ x: 104, y: 119, c: GREEN, n: 'Nose' }, { x: 192, y: 105, c: AMBER, n: 'Ear' }, { x: 22, y: 215, c: BLUE, n: 'Wall behind' }], next = 0;

    function curve(p) {
      var o = [];
      for (var k = 0; k < N; k++) {
        var ox = (k % COLS) * W, oy = Math.floor(k / COLS) * H, s = 0, n = 0;
        for (var j = -2; j <= 2; j++) for (var i = -2; i <= 2; i++) {
          var x = p.x + i, y = p.y + j;
          if (x >= 0 && y >= 0 && x < W && y < H) { s += data[((oy + y) * COLS * W + ox + x) * 4]; n++; }
        }
        o.push(s / n);
      }
      var m = Math.max.apply(null, o) || 1;
      p.v = o.map(function (q) { return q / m; });
    }
    function draw() {
      if (!data) return;
      var k = Math.min(N - 1, Math.floor(pos)), f = fit(view), c = f.c;
      c.drawImage(img, (k % COLS) * W, Math.floor(k / COLS) * H, W, H, 0, 0, f.w, f.h);
      pts.forEach(function (p) {
        c.strokeStyle = p.c; c.lineWidth = 2; c.beginPath(); c.arc(p.x / W * f.w, p.y / H * f.h, 6, 0, 7); c.stroke();
      });
      slider.value = k;
      var g = fit(plot), d = g.c, L = 30, R = g.w - 10, T = 34, B = g.h - 34;
      d.strokeStyle = '#3b444e'; d.lineWidth = 1; d.beginPath(); d.moveTo(L, T); d.lineTo(L, B); d.lineTo(R, B); d.stroke();
      d.font = '11px ' + FONT; d.fillStyle = '#aab4bf'; d.textAlign = 'center';
      d.fillText('Arrival time, later →', (L + R) / 2, B + 20);
      d.save(); d.translate(14, (T + B) / 2); d.rotate(-Math.PI / 2); d.fillText('Brightness (each scaled to its peak)', 0, 0); d.restore();
      var lx = L;
      d.textAlign = 'left'; d.font = '600 12px ' + FONT;
      pts.forEach(function (p) {
        d.strokeStyle = p.c; d.lineWidth = 2; d.beginPath();
        p.v.forEach(function (q, i) { var x = L + i / (N - 1) * (R - L), y = B - q * (B - T); if (i) d.lineTo(x, y); else d.moveTo(x, y); });
        d.stroke(); d.fillStyle = p.c; d.fillText(p.n, lx, 16); lx += d.measureText(p.n).width + 18;
      });
      var cx = L + k / (N - 1) * (R - L);
      d.strokeStyle = 'rgba(255,255,255,.7)'; d.lineWidth = 1; d.beginPath(); d.moveTo(cx, T); d.lineTo(cx, B); d.stroke();
    }
    function label() { btn.textContent = playing ? 'Pause' : 'Play'; }
    btn.addEventListener('click', function () { playing = !playing; label(); });
    slider.addEventListener('input', function () { playing = false; label(); pos = +slider.value; draw(); });
    view.addEventListener('click', function (e) {
      if (!data) return;
      var r = view.getBoundingClientRect();
      pts[next] = { x: Math.round((e.clientX - r.left) / r.width * W), y: Math.round((e.clientY - r.top) / r.height * H), c: pts[next].c, n: 'Point ' + (next + 1) };
      curve(pts[next]); next = (next + 1) % 3; draw();
    });
    window.addEventListener('resize', draw);
    whenVisible(view, function (v) { visible = v; });
    img.onload = function () {
      var o = document.createElement('canvas'); o.width = img.width; o.height = img.height;
      var x = o.getContext('2d'); x.drawImage(img, 0, 0);
      data = x.getImageData(0, 0, o.width, o.height).data; pts.forEach(curve); draw();
    };
    img.src = 'assets/img/lab/transient-sprite.jpg'; label();
    requestAnimationFrame(function loop(ts) {
      var dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
      if (playing && visible && data) { pos = (pos + dt * 14) % N; draw(); }
      requestAnimationFrame(loop);
    });
  })();
})();
