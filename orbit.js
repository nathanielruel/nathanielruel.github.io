// One scene clock keeps the agents, their trails and the replay caption in step.
(() => {
  const scene = document.querySelector('.scene');
  const sky = document.querySelector('#sky');
  const canvas = scene.querySelector('canvas');
  const hole = scene.querySelector('img');
  const ctx = canvas.getContext('2d');
  const motion = document.querySelector('#motion');
  const restart = document.querySelector('#restart');
  const caption = document.querySelector('#stage');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const {sin,cos,PI} = Math;
  const tau = 2*PI;
  let seed = 461;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const colors = ['#baa2ff','#77eaff','#8fafff','#7efadd'];
  const rings = [
    // semi-axes, tilt, speed, initial phase, color
    [377,212,-.64,.22,3.86,0],
    [334,218,.34,-.29,5.01,1],
    [302,261,-.9,.32,1.46,2],
    [408,131,-.32,-.24,2.42,0],
    [363,149,.09,.37,.47,1]
  ].map(([a,b,tilt,speed,offset,color])=>({a,b,cos:cos(tilt),sin:sin(tilt),speed,offset,color}));
  const agents = rings.flatMap((ring,i)=>[0,1].map(j=>({
    ring, offset:ring.offset + j*(PI+.15*i), size:j===0?1:.69,
    tint:colors[ring.color]
  })));
  const particles = Array.from({length:510},(_,i)=>({
    radius:193+random()*255,phase:random()*tau, speed:.10+random()*.35,
    y:(random()-.5)*35, tint:colors[i%3],size:.38+random()*1.65
  }));
  const phases = [
    [0,'Working in parallel'], [3.5,'Checking outputs'], [6,'Still clip caught'],
    [8,'Retrying clip'], [11,'Checking frames'], [13,'All checks passed']
  ];
  let t=0,last=0,frame=0,visible=true,paused=false,phase=-1,compact=false,ready=false;
  const point = (r,a) => {
    const x=r.a*cos(a), y=r.b*sin(a);
    return [x*r.cos-y*r.sin,x*r.sin+y*r.cos];
  };

  function backdrop(){
    seed=208;
    const dpr=Math.min(devicePixelRatio,1.5);
    const w=sky.clientWidth,h=sky.clientHeight;
    sky.width=w*dpr;sky.height=h*dpr;
    const c=sky.getContext('2d');
    c.scale(dpr,dpr);
    for(let i=0;i<w*h/720;i++){
      const x=random()*w,y=random()*h;
      const intensity=random()**4;
      c.globalAlpha=(.16+.73*intensity)*(x<w*.38?.55:1);
      c.fillStyle=i%4===0?'#a893ff':'#bdd9ff';
      c.beginPath();c.arc(x,y,.28+.68*intensity,0,tau);c.fill();
      if(i%71===0){
        const size=2+random()*4;
        c.globalAlpha=.74;
        c.fillStyle='#e2eaff';
        c.beginPath();
        c.moveTo(x,y-size);c.quadraticCurveTo(x+.3,y-.3,x+size*.84,y);
        c.quadraticCurveTo(x+.3,y+.3,x,y+size);
        c.quadraticCurveTo(x-.3,y+.3,x-size*.84,y);
        c.quadraticCurveTo(x-.3,y-.3,x,y-size);c.fill();
      }
    }
  }

  // The outer route doubles back for the clip that failed verification.
  function position(agent,time){
    const r=agent.ring;
    let angle=agent.offset+time*r.speed;
    if(agent===agents[0]){
      const cycle=((time%16)+16)%16;
      const p=Math.min(1,Math.max(0,(cycle-6)/6));
      angle-=1.25*sin(p*PI)**2;
    }
    return point(r,angle);
  }

  function drawAgent(agent){
    const [x,y]=position(agent,t);
    const [tx,ty]=position(agent,t-1.55);
    const retry=agent===agents[0] && t%16>=6 && t%16<13;
    const color=retry?'#cc96ff':t%16>=13?'#72ffe1':agent.tint;
    const gradient=ctx.createLinearGradient(x,y,tx,ty);
    gradient.addColorStop(0,color);
    gradient.addColorStop(.32,color+'a0');
    gradient.addColorStop(1,color+'00');
    ctx.beginPath();
    ctx.moveTo(x,y);
    for(let i=1;i<=20;i++)ctx.lineTo(...position(agent,t-i*.0775));
    ctx.strokeStyle=gradient;
    ctx.lineWidth=1.9*agent.size;ctx.stroke();
    ctx.globalAlpha=.16;ctx.lineWidth=6*agent.size;ctx.stroke();ctx.globalAlpha=1;
    const [px,py]=position(agent,t-.025);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.atan2(y-py,x-px));
    const k=agent.size*(compact?1.42:1.06);
    ctx.scale(k,k);
    const halo=ctx.createRadialGradient(0,0,0,0,0,29);
    halo.addColorStop(0,'#ffffffea');halo.addColorStop(.24,color+'80');halo.addColorStop(1,color+'00');
    ctx.fillStyle=halo;ctx.fillRect(-29,-29,58,58);
    ctx.fillStyle='#fff';
    ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-8,-6.5);ctx.lineTo(-4,0);ctx.lineTo(-8,6.5);ctx.fill();
    ctx.fillStyle=color;
    ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-4,0);ctx.lineTo(-8,6.5);ctx.fill();
    if(retry){
      ctx.strokeStyle=color;ctx.lineWidth=1.35;
      ctx.beginPath();ctx.arc(0,0,15+3*sin(t*6),0,tau);ctx.stroke();
    }
    ctx.restore();
  }
  function draw(){
    const scale=canvas.width/1000;
    ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
    ctx.clearRect(-500,-500,1000,1000);
    for(const [i,r] of rings.entries()){
      ctx.strokeStyle=colors[r.color]+(i<2?'67':'47');
      ctx.lineWidth=compact?1.7:.95;
      ctx.setLineDash(i===2?[2,7]:[]);
      ctx.beginPath();ctx.ellipse(0,0,r.a,r.b,Math.atan2(r.sin,r.cos),0,tau);ctx.stroke();
      ctx.setLineDash([]);
      for(let j=0;j<7;j++){
        const a=t*r.speed*.65+j*2.4+i;
        const [x,y]=point(r,a);
        ctx.fillStyle=colors[r.color];
        ctx.beginPath();ctx.arc(x,y,j%3?1.6:2.75,0,tau);ctx.fill();
      }
    }
    ctx.save();ctx.rotate(-.33);
    for(let i=0;i<particles.length;i+=compact?2:1){
      const p=particles[i], a=p.phase+t*p.speed;
      const x=p.radius*cos(a),y=p.radius*.195*sin(a)+p.y;
      if(y<0 && x*x+y*y<30000)continue;
      ctx.fillStyle=p.tint;ctx.globalAlpha=.5+.45*sin(5*a);
      ctx.fillRect(x,y,p.size,p.size);
    }
    ctx.restore();
    agents.forEach(drawAgent);
    const index=phases.findLastIndex(([start])=>t%16>=start);
    if(phase!==index){
      phase=index;
      caption.textContent=still.matches?'Check & retry':phases[index][1];
      caption.dataset.state=index===5?'passed':index===2||index===3?'retry':'active';
    }
  }
  function tick(now){
    if(last)t+=Math.min(.06,(now-last)/1000);
    last=now;
    draw();frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    last=0;
    motion.hidden=restart.hidden=still.matches;
    motion.setAttribute('aria-label',paused?'Play agent swarm':'Pause agent swarm');
    motion.querySelector('use').setAttribute('href',paused?'#play':'#pause');
    if(!ready)return;
    if(still.matches)t=0;
    phase=-1;draw();
    if(!still.matches && !paused && visible && !document.hidden)frame=requestAnimationFrame(tick);
  }
  function fit(){
    compact=scene.offsetWidth<690;
    canvas.width=canvas.height=Math.round(Math.min(scene.offsetWidth*devicePixelRatio,compact?880:1440));
    backdrop();
    sync();
  }
  motion.onclick=()=>{paused=!paused;sync()};
  restart.onclick=()=>{t=0;paused=false;sync()};
  still.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(scene);
  new ResizeObserver(fit).observe(sky.parentElement);
  function start(){
    ready=true;fit();
    window.__sceneReady = true;
  }
  if(hole.complete)start();
  else hole.addEventListener('load',start,{once:true});
})();
