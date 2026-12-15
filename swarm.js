// The hero swarm: thousands of glowing "agents" fly out of the check gates and lock into
// Nate's name. A few fail a check on the way, flash red, get thrown back and retry.
// The finger or mouse shoves them; scrolling blows the name apart into the page.
// CPU moves the points (typed arrays), WebGL draws them as additive glow sprites.
export function startSwarm(canvas, {watch, mobile, reduce, toggle}) {
  const gl = canvas.getContext('webgl', {alpha: true, antialias: false, depth: false, premultipliedAlpha: true});
  if (!gl) { canvas.hidden = true; return; }

  const prog = gl.createProgram();
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); };
  sh(gl.VERTEX_SHADER, `
    attribute vec2 p; attribute vec4 c; attribute float s;
    uniform vec2 res; varying vec4 col;
    void main(){ gl_Position=vec4(p/res*vec2(2.,-2.)+vec2(-1.,1.),0.,1.); gl_PointSize=s; col=c; }`);
  sh(gl.FRAGMENT_SHADER, `
    precision mediump float; varying vec4 col;
    void main(){ vec2 u=gl_PointCoord*2.-1.; float r=dot(u,u); if(r>1.)discard;
      float core=exp(-r*9.), halo=(1.-r)*(1.-r)*.35;
      gl_FragColor=vec4(col.rgb*(core+halo)*col.a,0.); }`);
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  const STRIDE = 7;  // x y r g b a size
  const attr = (n, size, off) => { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, STRIDE * 4, off * 4); };
  attr('p', 2, 0); attr('c', 4, 2); attr('s', 1, 6);
  const RES = gl.getUniformLocation(prog, 'res');

  let seed = 90210; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  let W = 0, H = 0, ratio = 1, small = false, N = 0;
  // per particle state
  let tx, ty, sx, sy, cx, cy, t0, dur, fail, ox, oy, vx, vy, ex, ey, tw, out, kind, fallT;
  let gfx;
  const TRAIL = 3;  // extra fading copies behind a flying agent

  // Where the name sits and where the agents come from, as fractions of the canvas.
  function layout() {
    return small
      ? {cx: .46, cy: .7, w: .8, src: [.5, .34], gate: [.12, .6], one: true}
      : {cx: .71, cy: .86, w: .46, src: [.71, .4], gate: [.45, .62], one: true};
  }

  function targets(count) {
    const L = layout(), boxW = W * L.w;
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const lines = L.one ? ['NATHANIEL J. RUEL'] : ['NATHANIEL', 'J. RUEL'];
    let fs = 200; x.font = `700 ${fs}px "Space Grotesk", Arial, sans-serif`;
    fs = Math.floor(fs * boxW / x.measureText(lines[0]).width);
    c.width = Math.ceil(boxW); c.height = Math.ceil(fs * (lines.length + .05));
    x.font = `700 ${fs}px "Space Grotesk", Arial, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    lines.forEach((t, i) => x.fillText(t, c.width / 2, fs * (.86 + i)));
    const img = x.getImageData(0, 0, c.width, c.height).data, pts = [];
    const step = Math.max(1, fs / (small ? 20 : 30));
    for (let y = 0; y < c.height; y += step) for (let xx = (Math.round(y / step) % 2) * step / 2; xx < c.width; xx += step)
      if (img[(Math.round(y) * c.width + Math.round(xx)) * 4 + 3] > 140) pts.push(xx, y);
    const ox0 = W * L.cx - c.width / 2, oy0 = H * L.cy - c.height / 2;
    const out = new Float32Array(count * 2), n = pts.length / 2;
    for (let i = 0; i < count; i++) {
      const k = i < n ? i : Math.floor(rnd() * n);  // cover every letter pixel first, then thicken
      const j = i < n ? .25 : .8;  // the first pass sits on a clean grid, extras fill between
      out[i * 2] = ox0 + pts[k * 2] + (rnd() - .5) * step * j;
      out[i * 2 + 1] = oy0 + pts[k * 2 + 1] + (rnd() - .5) * step * j;
    }
    return {pos: out, n};
  }

  function launch(i, now, delay) {
    const L = layout();
    // start deep inside the gate tunnel, tiny and dim
    const a = rnd() * 6.283, r = (small ? 60 : 120) + rnd() * (small ? 90 : 230);
    sx[i] = W * L.src[0] + Math.cos(a) * r; sy[i] = H * L.src[1] + Math.sin(a) * r * .12;  // on the disk plane
    const b = rnd() * 6.283, r2 = Math.sqrt(rnd()) * (small ? 55 : 120);
    cx[i] = W * L.gate[0] + Math.cos(b) * r2 * .6; cy[i] = H * L.gate[1] + Math.sin(b) * r2;
    t0[i] = now + delay; dur[i] = 1.1 + rnd() * 1.1;
  }

  function build() {
    small = mobile.matches;
    N = small ? 6000 : 16000;
    const T = targets(N);
    tx = new Float32Array(N); ty = new Float32Array(N);
    for (let i = 0; i < N; i++) { tx[i] = T.pos[i * 2]; ty[i] = T.pos[i * 2 + 1]; }
    [sx, sy, cx, cy, t0, dur, ox, oy, vx, vy, ex, ey, tw, fallT] = Array.from({length: 14}, () => new Float32Array(N));
    fail = new Uint8Array(N); kind = new Uint8Array(N); out = new Uint8Array(N);
    gfx = new Float32Array(N * (2 + TRAIL) * STRIDE + 64);
    for (let i = 0; i < N; i++) {
      const sweep = (tx[i] - W * .3) / W;           // letters fill in left to right
      launch(i, 0, .15 + Math.max(0, sweep) * 1.8 + rnd() * 1.1);
      fail[i] = rnd() < .07 ? 1 : 0;                // these will be caught at the gate first
      const d = rnd() * 6.283, f = 280 + rnd() * 900;  // scroll explosion direction
      ex[i] = Math.cos(d) * f; ey[i] = Math.sin(d) * f - 120;
      tw[i] = rnd() * 6.283;
      kind[i] = rnd() < .12 ? 1 : 0;                // brighter "lead" agents
    }
  }

  const ease = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  let time = 0, last = 0, frame = 0, active = false, paused = false, reduced = false;
  let mx = -1e4, my = -1e4, mActive = 0, scrollP = 0, nextRecheck = 7;

  let nextFall = 11;
  function step(dt) {
    time += dt;
    if (time > nextFall) {
      nextFall = time + 14;
      const L = layout(), hx = W * L.src[0];
      for (let i = 0; i < N; i++) if (time > t0[i] + dur[i]) { fallT[i] = time + Math.abs(tx[i] - hx) / W * 1.6 + rnd() * .5; }
    }
    // Continuous verification: every few seconds a handful of locked agents get re-checked.
    if (time > nextRecheck) {
      nextRecheck = time + 2.2 + rnd() * 1.5;
      for (let k = 0; k < (small ? 20 : 55); k++) {
        const i = Math.floor(rnd() * N);
        if (time > t0[i] + dur[i]) { launch(i, time, rnd() * .6); fail[i] = rnd() < .35 ? 1 : 0; }
      }
    }
    const R = small ? 85 : 150, R2 = R * R, k = 38, damp = Math.exp(-dt * 7);
    let o = 0;
    const res = small ? 1 : 1;
    for (let i = 0; i < N; i++) {
      let x, y, r, g, b, a, s, u = (time - t0[i]) / dur[i], flying = u < 1, red = 0, scanGlow = 0;
      if (fallT[i] && time > fallT[i]) {
        const L = layout(), hx = W * L.src[0], hy = H * L.src[1], v = (time - fallT[i]) / 1.7;
        if (v >= 1) { fallT[i] = 0; launch(i, time, .3 + rnd() * 1.6); fail[i] = rnd() < .06 ? 1 : 0; }
        // swirl from the letter into the hole: rotate the offset, shrink it, flatten it onto the disk
        const vv = Math.min(1, v), e = vv * vv * (3 - 2 * vv), th = e * 4.2 * (i % 2 ? 1 : .8);
        const dx0 = (tx[i] - hx) * (1 - e), dy0 = (ty[i] - hy) * (1 - e), c = Math.cos(th), sn = Math.sin(th);
        x = hx + dx0 * c - dy0 * sn; y = hy + (dx0 * sn + dy0 * c) * (1 - .7 * e);
        r = .7 + .3 * e; g = .55 * (1 - e) + .3; b = 1; a = 1.3 * (1 - e * .9); s = 2.6 * (1 - e * .6); flying = true;
      } else if (u < 0) { // waiting in the tunnel: faint spark
        x = sx[i]; y = sy[i]; r = .45; g = .25; b = 1; a = .0; s = 0;
      } else if (fail[i] && u < 1) {
        // fly to the gate, get caught (flash red), get thrown back, then retry for real
        if (u < .5) { const e = ease(u / .5); x = sx[i] + (cx[i] - sx[i]) * e; y = sy[i] + (cy[i] - sy[i]) * e; red = Math.max(0, (u - .38) / .12); }
        else { const e = ease((u - .5) / .5); x = cx[i] + (sx[i] - cx[i]) * e - Math.sin(e * 3.14) * 60; y = cy[i] + (sy[i] - cy[i]) * e + Math.sin(e * 3.14) * (i % 2 ? 50 : -50); red = 1 - e * .6; }
        r = .5 + red * .5; g = .25 * (1 - red) + .05; b = 1 - red * .9; a = .9; s = 2.4 + red * 2.5;
        if (u > .985) { fail[i] = 0; launch(i, time, .1 + rnd() * .5); }
      } else if (u < 1) {
        const e = ease(u), m = 1 - e;
        x = m * m * sx[i] + 2 * m * e * cx[i] + e * e * tx[i];
        y = m * m * sy[i] + 2 * m * e * cy[i] + e * e * ty[i];
        // colour from violet (agent) to mint (passed) after it clears the gate
        const pass = Math.min(1, Math.max(0, (e - .35) / .4));
        r = .52 - .4 * pass; g = .28 + .66 * pass; b = 1 - .15 * pass; a = .55 + .45 * e;
        s = (1.2 + 2.4 * e) * (kind[i] ? 1.6 : 1);
      } else { // locked in the name: breathe and twinkle
        const tt = time * 1.7 + tw[i];
        x = tx[i] + Math.sin(tt) * .6; y = ty[i] + Math.cos(tt * .8) * .6;
        const flash = Math.max(0, 1 - (time - t0[i] - dur[i]) * 2.5);  // arrival flash
        const tw2 = .8 + .2 * Math.sin(tt * 2.3);
        // a bright scan line sweeps across the name every few seconds ("checking...")
        const scanX = (((time - 2.4) * .5) % 1.5 - .2) * W, sd = (tx[i] - scanX) / (small ? 35 : 60), scan = time > 2.4 ? Math.exp(-sd * sd) : 0; scanGlow = scan;
        r = .5 + .5 * Math.max(flash, scan); g = 1; b = .88 + .12 * Math.max(flash, scan);
        a = (tw2 * (kind[i] ? 1.2 : .95) + flash + scan * 1.4) * 1.1;
        s = (kind[i] ? 3.3 : 2.4) * (small ? 1.05 : 1) + flash * 4 + scan * 1.6;
      }
      // pointer shove (springy), applies to everything on screen
      const dx = x + ox[i] - mx, dy = y + oy[i] - my, d2 = dx * dx + dy * dy;
      if (mActive && d2 < R2) { const f = (1 - d2 / R2) * 5200 * dt / (Math.sqrt(d2) + 8); vx[i] += dx * f; vy[i] += dy * f; }
      vx[i] = (vx[i] - ox[i] * k * dt) * damp; vy[i] = (vy[i] - oy[i] * k * dt) * damp;
      ox[i] += vx[i] * dt; oy[i] += vy[i] * dt;
      const sp = Math.min(1, Math.hypot(vx[i], vy[i]) / 600);
      x += ox[i] + ex[i] * scrollP * scrollP; y += oy[i] + ey[i] * scrollP * scrollP;
      a *= 1 - scrollP * .85;
      if (sp > .05) { r = r * (1 - sp) + sp * 1; g = g * (1 - sp) + sp * .55; b = b * (1 - sp) + sp; }  // shoved agents glow hot
      const w = ratio;
      gfx[o++] = x * w; gfx[o++] = y * w; gfx[o++] = r; gfx[o++] = g; gfx[o++] = b; gfx[o++] = a; gfx[o++] = s * w * (1 + sp);
      if (!flying && u >= 1 && (kind[i] || i % 3 === 0)) { gfx[o++] = x * w; gfx[o++] = y * w; gfx[o++] = .2 + .5 * scanGlow; gfx[o++] = .95; gfx[o++] = .8 + .2 * scanGlow; gfx[o++] = (kind[i] ? .06 : .035) * (1 + 2 * scanGlow) * (1 - scrollP); gfx[o++] = (kind[i] ? 26 : 15) * w; }
      // light trail behind fast movers
      if (flying && !fallT[i] && u > 0 && !reduced) for (let q = 1; q <= TRAIL; q++) {
        const uu = Math.max(0, u - q * .018), e = ease(Math.min(uu, 1)), m = 1 - e;
        let qx, qy;
        if (fail[i]) { qx = x; qy = y; } else { qx = m * m * sx[i] + 2 * m * e * cx[i] + e * e * tx[i] + ox[i]; qy = m * m * sy[i] + 2 * m * e * cy[i] + e * e * ty[i] + oy[i]; }
        gfx[o++] = qx * w; gfx[o++] = qy * w; gfx[o++] = r; gfx[o++] = g; gfx[o++] = b; gfx[o++] = a * (.45 - q * .12); gfx[o++] = s * w * (1 - q * .2);
      }
    }
    return o / STRIDE;
  }

  function draw(count) {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, gfx.subarray(0, count * STRIDE), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, count);
    window.__swarmReady = true;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    ratio = Math.min(devicePixelRatio || 1, mobile.matches ? 2 : 1.5);
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(RES, canvas.width, canvas.height);
    const rebuild = !N || W !== w || small !== mobile.matches;
    W = w; H = h;
    if (rebuild) { build(); time = 0; nextRecheck = 7; nextFall = 11; }
    if (reduced) { time = 60; draw(step(0)); }
  }

  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    const hero = canvas.closest('section').getBoundingClientRect();
    // Only blow the name apart once it is fully built (about 5 s) and the hero is mostly scrolled away;
    // on phones the name sits low, so a small scroll must not wipe it (Nate, 2026-12-15).
    const built = time > 5, start = small ? .45 : .2;
    const target = built ? Math.min(1, Math.max(0, (-hero.top / hero.height - start) / (1 - start))) : 0;
    scrollP += (target - scrollP) * Math.min(1, dt * 8);
    draw(step(dt));
    canvas.parentElement.classList.toggle('named', time > 2.6 && scrollP < .5);
    frame = requestAnimationFrame(loop);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (reduced) { time = 60; scrollP = 0; draw(step(0)); canvas.parentElement.classList.add('named'); return; }
    if (active && !paused) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }
  toggle.addEventListener('click', () => { paused = !paused; refresh(); });

  const hero = canvas.closest('section');
  const point = e => { const r = canvas.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; mActive = 1; };
  hero.addEventListener('pointermove', point, {passive: true});
  hero.addEventListener('pointerdown', point, {passive: true});
  hero.addEventListener('pointerleave', () => { mActive = 0; });
  hero.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') mActive = 0; });

  const go = () => { resize(); new ResizeObserver(resize).observe(canvas);
    watch(canvas, (visible, calm) => { active = visible; reduced = calm; refresh(); }); };
  // The name is drawn with the page's display font: wait for it so letters sample correctly.
  (document.fonts ? document.fonts.load('700 100px "Space Grotesk"').catch(() => {}) : Promise.resolve()).then(go, go);
}
