// Hero background: a black hole that really bends light. Each pixel shoots a ray past the hole;
// the ray curves (photon-orbit approximation), may hit the glowing accretion disk (violet to mint,
// spinning, brighter on the side moving toward us) or escapes into a lensed nebula with stars.
// Rendered at reduced resolution and scaled up; pauses off-screen; a still frame for reduced motion.
// Where the hole sits, as fractions of the canvas from the top-left (the swarm uses this too).
export const HOLE = {desk: [.71, .4], phone: [.5, .36]};
export function startBlackHole(canvas, {watch, mobile, toggle}) {
  const gl = canvas.getContext('webgl', {alpha: true, antialias: false, depth: false, premultipliedAlpha: true});
  if (!gl) { canvas.hidden = true; return; }
  const vs = `attribute vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;
  const fs = (steps) => `
  precision highp float;
  uniform vec2 res, ctr, tilt; uniform float t, zoom, scale, rot;
  float h(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
  float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return v; }
  vec3 nebula(vec3 d){
    float a=fbm(d*2.2+vec3(0.,0.,t*.015)), b=fbm(d*4.5-vec3(t*.01,0.,0.)+a*1.4);
    float m=smoothstep(.42,.95,b*a*1.9);
    vec3 c=mix(vec3(.30,.10,.75), vec3(.05,.80,.72), smoothstep(.25,.75,fbm(d*1.3+3.)));
    c=mix(c, vec3(.95,.35,.85), .25*smoothstep(.6,.9,a));
    vec3 col=c*m*.55 + vec3(.04,.02,.09)*a;
    // stars
    vec3 q=d*170.; vec3 id=floor(q); float s=h(id); vec3 f=fract(q)-.5;
    col+=vec3(.8,.9,1.)*smoothstep(.993,1.,s)*smoothstep(.35,.0,length(f))*2.;
    return col;
  }
  void main(){
    vec2 uv=(gl_FragCoord.xy-ctr)/scale;              // hole at ctr, 1 unit = scale px
    // camera: looking at the hole, tilted so the disk is seen nearly edge-on
    float inc=.16+tilt.y*.25, yaw=tilt.x*.6;
    vec3 ro=vec3(0., 0., -22.+zoom*8.);
    vec3 rd=normalize(vec3(uv, 2.6));
    float ci=cos(inc), si=sin(inc), cy=cos(yaw), sy=sin(yaw);
    mat3 R=mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,ci,si, 0.,-si,ci);
    ro=R*ro; rd=R*rd;
    vec3 p=ro, v=rd; vec3 col=vec3(0.); float alpha=1.;
    float h2=pow(length(cross(p,v)),2.);
    bool hit=false;
    for(int i=0;i<${steps};i++){
      float r=length(p);
      float dt=clamp(.08*r, .05, 1.4);
      vec3 pn=p+v*dt;
      v+= -1.5*h2*p/pow(r,5.)*dt;                     // light bends toward the hole
      v=normalize(v);
      // disk crossing (plane y=0)
      if(p.y*pn.y<0.){
        vec3 c=mix(p,pn,p.y/(p.y-pn.y)); float rr=length(c.xz);
        if(rr>2.4 && rr<10.5){
          float ang=atan(c.z,c.x)+t*1.4/pow(rr,1.5)*3.+rot;
          float den=fbm(vec3(rr*1.6, ang*2.2, t*.05)) ;
          den=smoothstep(.25,.9,den)*smoothstep(10.5,6.,rr)*smoothstep(2.4,3.2,rr);
          float dop=pow(1.-.6*(c.x/rr), 2.);            // the approaching side is brighter
          vec3 dc=mix(vec3(1.,.95,1.), mix(vec3(.62,.36,1.), vec3(.10,.95,.80), smoothstep(3.,8.5,rr)), smoothstep(2.4,5.,rr));
          float e=(den*.85+.15)*smoothstep(10.5,7.,rr)*dop*pow(3.2/rr,1.6);
          col+=alpha*dc*e*1.6; alpha*=1.-clamp(den*.85,0.,.95);
        }
      }
      p=pn;
      if(r<1.){ hit=true; break; }
      if(r>40.) break;
    }
    if(!hit) col+=alpha*nebula(v);
    // photon-ring glow
    float rr=length(uv); if(!hit) col+=vec3(.6,.8,1.)*.0035/(abs(rr-.37)+.01)*smoothstep(.7,.38,rr);
    col=1.-exp(-col*1.35);                             // soft tone map
    gl_FragColor=vec4(col,1.);
  }`;
  let prog, U = {};
  function compile(steps) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs(steps)]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p); gl.useProgram(p); prog = p;
    for (const n of ['res', 'ctr', 'tilt', 't', 'zoom', 'scale', 'rot']) U[n] = gl.getUniformLocation(p, n);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  }
  let small = null, q = 1, time = 8, last = 0, frame = 0, active = false, paused = false, reduced = false;
  let tx = 0, ty = 0, x = 0, y = 0, zoom = 0, slowFrames = 0;
  function resize() {
    const w = canvas.clientWidth, hgt = canvas.clientHeight; if (!w || !hgt) return;
    if (small !== mobile.matches) { small = mobile.matches; compile(small ? 90 : 150); q = small ? .8 : ((devicePixelRatio || 1) >= 2 ? .6 : .95); }
    const dpr = Math.min(devicePixelRatio || 1, 2) * q;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(hgt * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    // where the hole sits (GL y is from the bottom)
    gl.uniform2f(U.ctr, canvas.width * (small ? .5 : .71), canvas.height * (small ? .66 : .6));
    gl.uniform1f(U.scale, Math.min(canvas.width * (small ? .45 : .25), canvas.height * (small ? .36 : .36)));
    paint();
  }
  function paint() {
    gl.uniform1f(U.t, time); gl.uniform2f(U.tilt, x, y); gl.uniform1f(U.zoom, zoom); gl.uniform1f(U.rot, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    window.__sceneReady = true;
  }
  function loop(now) {
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    // if a weak device can't keep up, drop resolution once
    // after the first 3 s (page load), if a weak device keeps missing frames, drop resolution a step
    if (time > 11 && dt > .028) { if (++slowFrames === 90 && q > .4) { q *= .75; slowFrames = 0; resize(); } } else slowFrames = Math.max(0, slowFrames - 1);
    time += dt; const k = 1 - Math.exp(-dt * 3);
    x += (tx - x) * k; y += (ty - y) * k;
    const hero = canvas.closest('section').getBoundingClientRect();
    const target = Math.min(1, Math.max(0, -hero.top / hero.height));
    zoom += (target - zoom) * k;
    paint();
    frame = requestAnimationFrame(loop);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    if (reduced) { paint(); return; }
    if (active && !paused) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }
  toggle.addEventListener('click', () => { paused = !paused; refresh(); });
  const hero = canvas.closest('section');
  hero.addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - .5); ty = (e.clientY / innerHeight - .5); }, {passive: true});
  hero.addEventListener('pointerleave', () => { tx = ty = 0; });
  resize(); new ResizeObserver(resize).observe(canvas);
  watch(canvas, (visible, calm) => { active = visible; reduced = calm; refresh(); });
}
