const TOOLS = [
  {name:'LeadSort', tags:['Extraction','Guardrails','Human review'], img:'img/tools/leadsort.webp',
   from:'76%', to:'89%', label:'field accuracy on the same small local model',
   blurb:'A guarded LLM pipeline: private data removed first, every answer checked against the source, errors fed back for a retry, and anything still unsure goes to a person.',
   links:[['Read the story','stories/leadsort.html'],['See the report','tools/leadsort-report.html']]},
  {name:'Prompt Autopilot', tags:['Prompt optimization','Held-out tests'], img:'img/tools/autopilot.webp',
   from:'7', to:'8', label:'of 14 cases fully passing, vs the best hand-written prompt',
   blurb:'A bigger model rewrites the prompt from its test failures and the gate decides what ships. Its held-out split caught it overfitting.',
   links:[['Read the story','stories/prompt-autopilot.html'],['See the report','tools/autopilot-report.html']]},
  {name:'PromptCheck', tags:['Prompt testing','LLM judge','CI gate'], img:'img/tools/promptcheck.webp',
   from:'79%', to:'90%', label:'of checks passed on a support-reply prompt',
   blurb:'Regression tests for LLM prompts: exact checks, an LLM judge, repeat runs and a pass/fail gate. It also caught a "better" revision that reopened a prompt-injection leak.',
   links:[['Read the story','stories/promptcheck.html'],['See the report','tools/promptcheck-report.html']]},
  {name:'RaterBench', tags:['AI rating','Rubrics','Agreement scoring'], img:'img/tools/raterbench-still.webp',
   from:'0.12', to:'0.58', label:'LLM-judge agreement with reference raters, after a reasoning-first prompt',
   blurb:'Rate AI responses side by side with a rubric, rater self-checks, calibration against an answer key and inter-rater agreement.',
   links:[['Read the story','stories/raterbench.html'],['Open it live','tools/raterbench/index.html']]},
];
const $ = selector => document.querySelector(selector);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

function watch(element, callback) {
  let visible = false;
  const update = () => callback(visible && !document.hidden, reduce.matches);
  new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; update()}).observe(element);
  document.addEventListener('visibilitychange', update);
  reduce.addEventListener('change', update);
}
const header=$('header');
const links=Array.from(document.querySelectorAll('#nav a'));
const chapters=links.map(link=>document.querySelector(link.hash));
function navigation(){
  header.classList.toggle('scrolled',scrollY>8);
  const last=scrollY+innerHeight>=document.documentElement.scrollHeight-2;
  let current=links.length-1;
  if(!last)while(current>=0&&chapters[current].getBoundingClientRect().top>innerHeight*.32)current--;
  links.forEach((link,i)=>{
    if(i===current){
      if(!link.hasAttribute('aria-current'))link.setAttribute('aria-current','location');
    }else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll',navigation,{passive:true});
window.addEventListener('resize',navigation);
function setMenu(open){
  $('#nav').classList.toggle('show',open);
  $('#menu').setAttribute('aria-expanded',String(open));
}
$('#menu').onclick=()=>setMenu(!$('#nav').classList.contains('show'));
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))setMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});

// Small, stored (uncompressed) ZIP with a license and a sample file.
const archive=Uint8Array.from(atob('UEsDBBQAAAAAACO3jl1QHqR+IgAAACIAAAALAAAATElDRU5TRS50eHRGb3IgdGhpcyBpbnRlcmFjdGl2ZSBleGFtcGxlIG9ubHkuUEsDBBQAAAAAACO3jl0REf99DwAAAA8AAAAKAAAAc2FtcGxlLnR4dERlbGl2ZXJ5IHNhbXBsZVBLAQIUABQAAAAAACO3jl1QHqR+IgAAACIAAAALAAAAAAAAAAAAAACAAQAAAABMSUNFTlNFLnR4dFBLAQIUABQAAAAAACO3jl0REf99DwAAAA8AAAAKAAAAAAAAAAAAAACAAUsAAABzYW1wbGUudHh0UEsFBgAAAAACAAIAcQAAAIIAAAAAAA=='),c=>c.charCodeAt(0));
function crc32(bytes){
  let n=-1;
  for(const byte of bytes){
    n^=byte;
    for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);
  }
  return (~n)>>>0;
}
// Only the sample format is accepted. Check both directories and each payload.
function validPackage({file,zip}){
  if(!/-v\d+\.\d+\.zip$/.test(file)||zip.length<22)return false;
  const data=new DataView(zip.buffer,zip.byteOffset,zip.length), end=zip.length-22;
  const u32=n=>data.getUint32(n,true),u16=n=>data.getUint16(n,true);
  const read=(n,len)=>new TextDecoder().decode(zip.subarray(n,n+len));
  if(u32(end)!==0x06054b50||u16(end+10)<2)return false;
  let entry=u32(end+16),license=false,content=false;
  if(entry+u32(end+12)!==end)return false;
  for(let i=0;i<u16(end+10);i++){
    if(entry+46>end||u32(entry)!==0x02014b50||u16(entry+10)!==0)return false;
    const local=u32(entry+42),size=u32(entry+24),len=u16(entry+28);
    if(!size||local+30>entry||u32(local)!==0x04034b50||u32(local+22)!==size)return false;
    const name=read(entry+46,len);
    const start=local+30+u16(local+26)+u16(local+28);
    if(start+size>entry||read(local+30,u16(local+26))!==name)return false;
    if(crc32(zip.subarray(start,start+size))!==u32(entry+16)||u32(local+14)!==u32(entry+16))return false;
    if(name==='LICENSE.txt')license=!!read(start,size).trim();
    else content=true;
    entry+=46+len+u16(entry+30)+u16(entry+32);
  }
  return entry===end&&license&&content;
}
const rules=[
  ['r_unique_previews',d=>d.previews.length>0&&new Set(d.previews).size===d.previews.length,'Two previews use the same picture.'],
  ['r_package_zip',validPackage,'The ZIP is empty. A versioned package needs files and a license.'],
  ['r_price_matches',d=>d.listed===d.approved,'The listing doesn’t match the approved price.'],
  ['r_demo_moves',d=>d.frames.some(frame=>frame.some((pixel,j)=>pixel!==d.frames[0][j])),'The clip repeats a single still frame.']
];
const base={file:'demo-v1.0.zip',zip:archive,approved:1,listed:1,previews:['front','side','detail'],frames:[[1,0,0],[0,1,0],[0,0,1]]};
const samples=[
  ['Still frame clip',{frames:Array(3).fill([1,0,0])},'M3 5h18v14H3z M10 9l5 3-5 3z'],
  ['Empty archive',{zip:new Uint8Array()},'M3 5h18v4H3z M5 9v11h14V9 M10 13h4'],
  ['Changed listing',{listed:2},'M3 3h10l8 8-10 10-8-8z M8 8h.1'],
  ['Complete package',{},'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10'],
  ['Reused preview',{previews:['front','side','front']},'M3 4h18v16H3z M3 17l6-6 6 6 3-3 3 3 M15 8h1']
];
const target=$('#target'), tested=new Set();
function showRules(results){
  $('#rules').replaceChildren(...rules.map(([name],i)=>{
    const row=document.createElement('div');
    row.textContent=name;
    const status=document.createElement('span');
    status.className=!results?'':results[i]?'mint':'alert';
    status.textContent=!results?'—':results[i]?'PASS':'FAIL';
    row.append(status);
    return row;
  }));
}
function check(i){
  const d={...base,...samples[i][1]};
  const result=rules.map(([,test])=>test(d));
  const failure=result.indexOf(false), pass=failure<0;
  const color=pass?'mint':'alert',label=pass?'PASS':'FAIL';
  buttons.forEach((button,j)=>button.classList.toggle('chosen',i===j));
  const mark=buttons[i].querySelector('small');
  mark.textContent=label;
  mark.className=color;
  tested.add(i);
  $('#progress').textContent=tested.size+' / '+samples.length+' tested';
  $('#reason').textContent=pass?'All four checks passed. This delivery gets through.':rules[failure][2];
  $('#verdict').className='mono '+color;
  $('#verdict').textContent=label+' · '+result.filter(Boolean).length+'/4';
  target.className=pass?'good':'bad';
  showRules(result);
  if(!reduce.matches)target.animate(pass?[{transform:'scale(.98)'},{transform:'scale(1.01)'},{transform:'none'}]:[-4,4,-2,2,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:270});
}
const buttons=samples.map(([label,,path],i)=>{
  const button=document.createElement('button');
  button.draggable=true;
  button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'+label+'<small></small>';
  button.onclick=()=>check(i);
  button.ondragstart=e=>e.dataTransfer.setData('application/x-delivery',String(i));
  button.ondragend=()=>target.classList.remove('over');
  $('#deliveries').append(button);
  return button;
});
target.ondragover=e=>{e.preventDefault();target.classList.add('over')};
target.ondragleave=()=>target.classList.remove('over');
target.ondrop=e=>{
  e.preventDefault();
  const id=e.dataTransfer.getData('application/x-delivery');
  if(/^[0-4]$/.test(id))check(Number(id));
};
$('#reset').onclick=()=>{
  tested.clear();
  buttons.forEach(b=>{b.className='';b.querySelector('small').textContent=''});
  $('#progress').textContent='0 / 5 tested';
  $('#verdict').textContent='Ready';
  $('#verdict').className='mono';
  $('#reason').textContent='Choose a delivery to see what gets through.';
  target.className='';
  showRules();
};
showRules();

// Replay the same four rules as the interactive checker. Keep every result in view.
const results=rules.map(([name])=>{
  const row=document.createElement('div');
  const status=document.createElement('span');
  row.append(name,status);
  $('#runChecks').append(row);
  return status;
});
const firstRun=['› Check the package','Compare previews, files and frames'];
const replay=[
  // Passed checks, stage, hold (ms), activity
  [0,'Running',340,...firstRun],
  [1,'Running',220,...firstRun],
  [2,'Running',220,...firstRun],
  [3,'Running',300,'› Check the demo clip','Compare the frames'],
  [3,'Issue found',1200,'› Check the demo clip','× Clip repeats a still frame'],
  [3,'Writing rule',1250,'+ Write checks/r_demo_moves.js','Require the frames to change'],
  [3,'Retrying',850,'› Replace the still clip','Run all four checks again'],
  [4,'Complete',5000,'+ Added checks/r_demo_moves.js','✓ New clip passes on retry']
];
let replayTimer, step=0, running=false, replayPaused=false;
function renderReplay(){
  clearTimeout(replayTimer);
  const [passed,state,delay,action,detail]=reduce.matches?replay.at(-1):replay[step];
  const complete=passed===results.length;
  const failed=state==='Issue found'||state==='Writing rule';
  results.forEach((status,i)=>{
    const pass=i<passed;
    status.textContent=pass?'PASS':failed?'FAIL':state==='Retrying'?'RETRY':'RUN';
    status.className=pass?'mint':failed?'alert':'violet';
  });
  $('#runAction').textContent=action;
  $('#runAction').className=state==='Writing rule'?'violet writing':'violet';
  $('#runDetail').textContent=detail;
  $('#runDetail').className=complete?'mint':state==='Issue found'?'alert':'';
  $('#runCount').textContent=passed?passed+'/'+results.length+' passed':'Checking package';
  $('#runState').textContent=state;
  $('#runState').className=complete?'mint':state==='Issue found'?'alert':'violet';
  const button=$('#playRun');
  button.hidden=reduce.matches;
  button.setAttribute('aria-label',replayPaused?'Play replay':'Pause replay');
  button.querySelector('use').setAttribute('href',replayPaused?'#play':'#pause');
  if(running&&!reduce.matches&&!replayPaused){
    replayTimer=setTimeout(()=>{step=(step+1)%replay.length;renderReplay()},delay);
  }
}
$('#playRun').onclick=()=>{replayPaused=!replayPaused;renderReplay()};
watch($('.terminal'),visible=>{running=visible;renderReplay()});



// Keep the hands-on test available as a direct destination as well.
function openChecker(open,focus){
  $('#checker').hidden=!open;
  $('#try').setAttribute('aria-expanded',String(open));
  $('#try').firstChild.textContent=open?'Close checker ':'Try the checker ';
  if(open && focus){
    $('#checker h3').focus({preventScroll:true});
    $('#checker').scrollIntoView({block:'start'});
  }
}
$('#try').onclick=()=>openChecker($('#checker').hidden,true);
function checkerLink(){if(location.hash==='#checker')openChecker(true,true)}
window.addEventListener('hashchange',checkerLink);
checkerLink();

for(const tool of TOOLS){
  const card=document.createElement('article');
  card.className='tool panel';
  card.innerHTML=`
    <div class="category">${tool.tags.join(' · ')}</div>
    <h3>${tool.name}</h3>
    <div class="row">
      <div>
        <div class="metric">${tool.from}<span>→</span><b>${tool.to}</b></div>
        <small>${tool.label}</small>
      </div>
      <img src="${tool.img}" alt="${tool.name} screenshot" loading="lazy">
    </div>
    <p>${tool.blurb}</p>
    <div class="links">${tool.links.map(([l,h])=>`<a class="link" href="${h}" aria-label="${tool.name} — ${l}">${l} <svg><use href="#open"/></svg></a>`).join('')}</div>`;
  $('#shelf').append(card);
}

// Static drawings for the workflow cards. Sample a family of projected curves.
function illustration(selector,color,lines,project){
  const canvas=$(selector);
  canvas.width=900;canvas.height=550;
  const c=canvas.getContext('2d');
  c.scale(2,2);
  c.strokeStyle=color;
  c.lineWidth=.8;
  for(let i=0;i<lines;i++){
    c.beginPath();
    for(let j=0;j<=180;j++)c.lineTo(...project(i,j/180));
    c.stroke();
  }
}
illustration('.terrain canvas','#bba2ff95',60,(i,t)=>{
  const x=t*450;
  const y=103+3*i+29*Math.sin(x*.019+.035*i)+18*Math.sin(x*.031-.068*i)+26*Math.cos(x*.012-.042*i);
  return [x,y];
});
illustration('.model canvas','#79faffaa',88,(i,t)=>{
  const u=t*2*Math.PI,v=i*Math.PI/44;
  const r=95+36*Math.cos(u*3+v);
  const x=r*Math.cos(u), y=r*Math.sin(u), z=39*Math.sin(u*3+v)+26*Math.cos(u*2);
  return [292+x*.83+y*.56,114-x*.42+y*.56+z*.71];
});
navigation();
window.addEventListener('load',navigation);
