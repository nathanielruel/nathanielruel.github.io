// Name assembly: agents leave the black hole in small crews, carry light to the headline and
// dock it onto the letters with spring physics (overshoot, wobble). Letters fill in from many
// places at once, not left to right. A few crews dock in the wrong place; an inspector agent
// knocks them loose and they re-seat. When the name is built, the real text fades in crisp.
// It keeps running if the visitor scrolls, so the name always finishes.
(() => {
  const hero = document.getElementById('top'), h1 = document.getElementById('name');
  const scene = hero && hero.querySelector('.scene');
  if (!hero || !h1 || !scene) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'assemble'; canvas.setAttribute('aria-hidden', 'true');
  hero.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, parts = [], sparks = [], inspectors = [], t0 = 0, frame = 0, done = true, revealAt = 0;
  const rand = (a, b) => a + Math.random() * (b - a);

  function lineBoxes() {
    // one box per line of the headline: "Nathaniel" (text node) and "J. Ruel" (the span)
    const r0 = hero.getBoundingClientRect(), out = [];
    const range = document.createRange();
    const textNode = [...h1.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    const span = h1.querySelector('span');
    if (textNode) { range.selectNodeContents(textNode); const b = range.getBoundingClientRect(); out.push({text: textNode.textContent.trim(), b, el: h1, grad: false}); }
    if (span) { range.selectNodeContents(span); const b = range.getBoundingClientRect(); out.push({text: span.textContent.trim(), b, el: span, grad: true}); }
    return out.map(o => ({...o, x: o.b.left - r0.left, y: o.b.top - r0.top, w: o.b.width, h: o.b.height}));
  }

  function targets() {
    const small = innerWidth < 740, step = small ? 3.2 : 4.2, pts = [];
    const cs = getComputedStyle(h1);
    for (const line of lineBoxes()) {
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = Math.ceil(line.w + 40); c.height = Math.ceil(line.h + 20);
      x.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
      if (x.letterSpacing !== undefined) x.letterSpacing = cs.letterSpacing;
      const m = x.measureText(line.text), base = (line.h + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 + 10;
      x.fillText(line.text, 0, base);
      const img = x.getImageData(0, 0, c.width, c.height).data;
      for (let yy = 0; yy < c.height; yy += step) for (let xx = (Math.round(yy / step) % 2) * step / 2; xx < c.width; xx += step) {
        if (img[(Math.round(yy) * c.width + Math.round(xx)) * 4 + 3] > 150) {
          const u = Math.min(1, xx / line.w);
          // first line in near-white lilac; second line follows the headline's purple-to-cyan gradient
          const col = line.grad ? [200 - 83 * u, 164 + 59 * u, 255 - 4 * u] : [238, 236, 255];
          pts.push({x: line.x + xx, y: line.y + yy - 10, col});
        }
      }
    }
    return pts;
  }

  function build() {
    const r = hero.getBoundingClientRect(), s = scene.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 2); W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const hx = s.left - r.left + s.width * .52, hy = s.top - r.top + s.height * .48, ring = Math.min(s.width, s.height) * .33;
    const pts = targets(), maxN = innerWidth < 740 ? 1400 : 2600;
    const pick = pts.length > maxN ? pts.filter((_, i) => i % Math.ceil(pts.length / maxN) === 0) : pts;
    // crews: neighbouring target points leave together and fly as a little group
    const crewSize = 7, crews = [];
    pick.sort((a, b) => (a.x - b.x) || (a.y - b.y));
    for (let i = 0; i < pick.length; i += crewSize) crews.push(pick.slice(i, i + crewSize));
    // letters fill in from many places at once: crews launch in random order, not left to right
    crews.sort(() => Math.random() - .5);
    parts = [];
    crews.forEach((crew, ci) => {
      const delay = .25 + (ci / crews.length) * 2.4 + rand(0, .35);
      const a = rand(0, Math.PI * 2), sx = hx + Math.cos(a) * ring * rand(.9, 1.15), sy = hy + Math.sin(a) * ring * .38;
      const wrong = Math.random() < .045, off = wrong ? [rand(-38, 38), rand(-30, 30)] : [0, 0];
      const swing = rand(-1, 1) * 160;
      for (const p of crew) parts.push({
        x: sx + rand(-6, 6), y: sy + rand(-6, 6), vx: rand(-40, 40) - swing, vy: rand(-140, -40),
        tx: p.x, ty: p.y, ox: off[0], oy: off[1], wrong, fixedAt: 0, col: p.col,
        delay: delay + rand(0, .12), k: rand(26, 40), c: rand(5.5, 8), docked: false, s: rand(1.5, 2.6),
      });
    });
    sparks = []; inspectors = []; done = false; revealAt = 0;
  }

  function step(dt, t) {
    let docked = 0;
    for (const p of parts) {
      if (t < p.delay) continue;
      // wrong crews get knocked loose by an inspector a moment after they settle
      if (p.wrong && p.docked && !p.fixedAt && t > p.delay + 1.3) {
        p.fixedAt = t; p.wrong = false; p.docked = false; p.ox = p.oy = 0; p.vx += rand(-220, 220); p.vy += rand(-260, -80);
        if (Math.random() < .2) inspectors.push({x: W * .72, y: H * .45, tx: p.x, ty: p.y, life: .45});
        sparks.push({x: p.x, y: p.y, r: 0, life: .5, col: [196, 140, 255]});
      }
      const gx = p.tx + p.ox, gy = p.ty + p.oy, dx = gx - p.x, dy = gy - p.y;
      const ramp = Math.min(1, (t - p.delay) * 1.4);           // gentle launch, then the spring takes over
      p.vx += (dx * p.k * ramp - p.vx * p.c) * dt; p.vy += (dy * p.k * ramp - p.vy * p.c) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const d2 = dx * dx + dy * dy, slow = p.vx * p.vx + p.vy * p.vy < 400;
      if (!p.docked && d2 < 2.5 && slow) { p.docked = true; if (Math.random() < .05) sparks.push({x: p.x, y: p.y, r: 0, life: .35, col: p.col}); }
      if (p.docked && !p.wrong) docked++;
    }
    for (const s of sparks) { s.life -= dt; s.r += 60 * dt; }
    sparks = sparks.filter(s => s.life > 0);
    for (const q of inspectors) { q.life -= dt; q.x += (q.tx - q.x) * Math.min(1, dt * 10); q.y += (q.ty - q.y) * Math.min(1, dt * 10); }
    inspectors = inspectors.filter(q => q.life > 0);
    if (!revealAt && (docked > parts.length * .96 || t > 6.5)) { revealAt = t; h1.classList.remove('assembling'); }
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    const fade = revealAt ? Math.max(0, 1 - (t - revealAt) / .9) : 1;
    ctx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      if (t < p.delay) continue;
      const sp = Math.min(1, Math.hypot(p.vx, p.vy) / 900), a = (.75 + .25 * (1 - sp)) * fade;
      const [r, g, b] = p.wrong ? [205, 120, 255] : p.col;
      ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
      const s = p.s * (1 + sp * 1.5);
      if (sp > .15) { // streak along the direction of travel while flying
        ctx.strokeStyle = `rgba(${r},${g},${b},${a * .5})`; ctx.lineWidth = s * .8;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * .03, p.y - p.vy * .03); ctx.stroke();
      }
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    for (const s of sparks) {
      ctx.strokeStyle = `rgba(${s.col[0]},${s.col[1]},${s.col[2]},${s.life * 1.6 * fade})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    }
    for (const q of inspectors) { ctx.fillStyle = `rgba(117,223,251,${q.life * 2})`; ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    return fade;
  }

  let last = 0;
  function tick(now) {
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    const t = (now - t0) / 1000;
    step(dt, t);
    const left = draw(t);
    if (revealAt && left <= 0) { ctx.clearRect(0, 0, W, H); done = true; return; }
    frame = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(frame);
    if (still.matches) { h1.classList.remove('assembling'); ctx.clearRect(0, 0, W, H); return; }
    h1.classList.add('assembling');
    build(); t0 = last = performance.now(); frame = requestAnimationFrame(tick);
  }

  const go = () => document.fonts ? document.fonts.ready.then(run) : run();
  if (document.readyState === 'complete') go(); else addEventListener('load', go);
  const replay = document.getElementById('restart');
  if (replay) replay.addEventListener('click', run);
  addEventListener('resize', () => { if (!done) run(); });
})();
