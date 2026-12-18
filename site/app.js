// Loading, the terrarium view, the observatory and the field guide.
{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const bootbar = $('bootbar'), bootlog = $('bootlog');
let loaded = 0, totalGuess = 45.2e6;
function say(t){ const d=document.createElement('div'); d.textContent=t; bootlog.appendChild(d); }

function b64bytes(s){
  const clean=s.trim(), out=new Uint8Array(Math.floor(clean.length/4)*3);
  let o=0;
  for(let i=0;i<clean.length;i+=32768){
    const bin=atob(clean.slice(i,i+32768));
    for(let j=0;j<bin.length;j++) out[o++]=bin.charCodeAt(j);
  }
  return out.subarray(0,o);
}
async function grab(urls,label){
  const chunks=[]; let n=0;
  for(const url of urls){
    const res=await fetch(url); if(!res.ok) throw new Error(label+' did not load');
    const rd=res.body.getReader(), raw=[]; let got=0;
    for(;;){ const {done,value}=await rd.read(); if(done) break;
      raw.push(value); got+=value.length; loaded+=value.length;
      bootbar.style.width=Math.min(99,loaded/totalGuess*100)+'%'; }
    const txt=new Uint8Array(got); let p=0;
    for(const r of raw){ txt.set(r,p); p+=r.length; }
    chunks.push(b64bytes(new TextDecoder().decode(txt))); n+=got;
    await new Promise(r=>setTimeout(r,0));
  }
  let total=0; for(const c of chunks) total+=c.length;
  const buf=new Uint8Array(total); let o=0;
  for(const c of chunks){ buf.set(c,o); o+=c.length; }
  say(`${label}: ${(n/1e6).toFixed(1)} MB`);
  return buf;
}
async function gunzip(u8){
  if(typeof DecompressionStream==='undefined') return u8;
  const ab=await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return new Uint8Array(ab);
}

let S,W,NAT,calib,NM,FOCUS=null,running=true,ff=false;
const chron=new Map();

(async function boot(){
  try{
    const [meta,gmeta,cal,man]=await Promise.all([
      fetch('meta.json').then(r=>r.json()), fetch('grafts.json').then(r=>r.json()),
      fetch('calibration.json').then(r=>r.json()), fetch('data-manifest.json').then(r=>r.json())]);
    say('neuron labels, groups and sources read');
    const flyGz=await grab(man.connectome,'fly connectome');
    const graftGz=await grab(man.grafts,'grafted modules');
    const neuGz=await grab(man.neurons,'neuron positions');
    say('unpacking…'); await new Promise(r=>setTimeout(r,20));
    const fly=await gunzip(flyGz), graft=await gunzip(graftGz), neu=await gunzip(neuGz);
    S=FlyBrain.decode(fly,graft,meta,gmeta); calib=cal;
    const N=S.NFLY, nb=neu.byteOffset;
    NM={ cls:neu.slice(0,N),
      px:new Int16Array(neu.buffer.slice(nb+N,nb+N+N*2)),
      py:new Int16Array(neu.buffer.slice(nb+N+N*2,nb+N+N*4)),
      pz:new Int16Array(neu.buffer.slice(nb+N+N*4,nb+N+N*6)) };
    say(`${S.NFLY.toLocaleString()} fly neurons + ${(S.TOT-S.NFLY).toLocaleString()} grafted · ${(S.M+S.GM).toLocaleString()} connections`);
    bootbar.style.width='100%';
    start();
  }catch(e){ say('could not start: '+e.message); }
})();

const VIEWS=['field','observatory','guide'];
function route(){
  let h=(location.hash||'#field').slice(1);
  if(!VIEWS.includes(h)) h='field';
  for(const v of VIEWS){ $('view-'+v).classList.toggle('on',v===h); $('nav-'+v).classList.toggle('on',v===h); }
  if(h==='observatory') layoutBrain();
}
addEventListener('hashchange',route);

const MODCOL={ human_ctx:[150,110,220], crow_pallium:[86,150,230], crow_ncl:[70,120,210],
  mouse_v1:[92,195,140], octopus_vl:[228,110,170], dog_str:[236,180,80], cetacean_ven:[60,205,196] };
const FLYCOL=[[150,138,170],[122,112,132],[224,132,110],[150,180,220],[196,170,120],
  [208,150,100],[160,196,140],[140,168,200],[224,110,140],[120,196,186]];
const modOf=(l)=>l.split('.')[0];

// ---------------------------------------------------------------- the field
const cv=$('world'), cx=cv.getContext('2d');
let bg=null, bgTick=-1;
const cam={ x:1200, y:750, z:1.95, follow:true };

function start(){
  W=new FlyWorld.World(S,{seed:20261218,brainMs:10});
  NAT=new Naturalist(W,S);
  NAT.baseGains=calib.start_gains;
  const base=new Float32Array(S.nClasses);
  S.gmeta.bridge_classes.forEach((c,i)=>base[i]=(calib.start_gains||calib.gains)[c.name]||0);
  const rng=FlyBrain.mulberry(4242);
  for(let i=0;i<7;i++){
    const g=FlyBrain.newGenome(S,rng);
    g.bridge=Float32Array.from(base);
    const c=W.addCreature(g);
    if(i===0){ chronicle(c); FOCUS=c; }
  }
  $('boot').style.display='none';
  route(); buildGuide(); bindControls();
  requestAnimationFrame(frame); loop();
}
function chronicle(c){
  const g=c.genome.generation;
  if(!chron.has(g)){ chron.set(g,c); c.chronicled=true; c.brain.watch=true; refreshGenPick(); }
}
function fitCamera(){ cam.follow=false; cam.z=1; cam.x=W.w/2; cam.y=W.h/2; }
function closeCamera(){ cam.follow=true; cam.z=2.6; }

function bindControls(){
  const bind=(id,key,fmt)=>{ const el=$('s-'+id), out=$('v-'+id);
    const go=()=>{ W.p[key]=+el.value; out.textContent=fmt(+el.value); };
    el.addEventListener('input',go); go(); };
  bind('temp','temperature',v=>v+'°C');
  bind('hum','humidity',v=>Math.round(v*100)+'%');
  bind('bloom','bloom',v=>v<0.05?'barren':Math.round(v*100)+'%');
  bind('prey','preyRate',v=>Math.round(v*90)+' of them');
  bind('pred','predatorRate',v=>v<0.03?'none':Math.round(v*16)+' hunting');
  bind('mut','mutationRate',v=>v===0?'frozen':v.toFixed(1)+'×');
  bind('pop','maxPop',v=>v+' creatures');
  bind('ms','brainMs',v=>v+' ms');
  $('s-night').addEventListener('change',e=>W.p.dayNight=e.target.checked);
  $('b-play').addEventListener('click',e=>{ running=!running; e.target.textContent=running?'Pause':'Play'; });
  $('b-ff').addEventListener('click',e=>{ ff=!ff; e.target.textContent=ff?'Normal speed':'Fast forward'; e.target.classList.toggle('go',ff); });
  $('b-seed').addEventListener('click',()=>{
    const rng=FlyBrain.mulberry((Date.now()^W.tick)&0xffff);
    const g=FlyBrain.newGenome(S,rng);
    S.gmeta.bridge_classes.forEach((c,i)=>g.bridge[i]=(calib.start_gains||calib.gains)[c.name]||0);
    FlyBrain.mutate(g,S,rng,W.p.mutationRate);
    const c=W.addCreature(g); FOCUS=c; c.brain.watch=true;
  });
  $('b-zoomout').addEventListener('click',fitCamera);
  $('b-follow').addEventListener('click',()=>{ if(FOCUS) closeCamera(); });
  cv.addEventListener('click',ev=>{
    const r=cv.getBoundingClientRect();
    const sx=(ev.clientX-r.left)/r.width*cv.width, sy=(ev.clientY-r.top)/r.height*cv.height;
    const wx=cam.x+(sx-cv.width/2)/cam.z, wy=cam.y+(sy-cv.height/2)/cam.z;
    let best=null,bd=70/cam.z;
    for(const c of W.alive()){ const d=Math.hypot(c.x-wx,c.y-wy); if(d<bd){bd=d;best=c;} }
    if(best){ FOCUS=best; best.brain.watch=true; closeCamera(); }
  });
  $('genpick').addEventListener('change',e=>{ const c=chron.get(+e.target.value); if(c){ FOCUS=c; c.brain.watch=true; } });
}

function loop(){
  const budget=ff?200:11;
  if(running){
    const t0=performance.now();
    do{ W.stepSlice(ff?60:9); for(const c of W.creatures) if(c.alive&&!c.seen){ c.seen=true; chronicle(c); } }
    while(performance.now()-t0<budget);
    NAT.tick();
  }
  setTimeout(loop,ff?0:4);
}

function paintBackground(){
  if(!bg){ bg=document.createElement('canvas'); bg.width=cv.width; bg.height=cv.height; }
  Art.paintGround(bg.getContext('2d'),W,bg.width,bg.height);
  bgTick=W.tick;
}

function frame(){
  if(W){
    if(bgTick<0||W.tick-bgTick>900) paintBackground();
    if(cam.follow&&FOCUS&&FOCUS.alive){ cam.x+=(FOCUS.x-cam.x)*0.08; cam.y+=(FOCUS.y-cam.y)*0.08; }
    const t=W.tick*10+performance.now()*0.06;
    cx.save();
    cx.translate(cv.width/2,cv.height/2); cx.scale(cam.z,cam.z); cx.translate(-cam.x,-cam.y);
    cx.drawImage(bg,0,0);
    for(const s of W.seeds) Art.drawSeed(cx,s);
    for(const f of W.fungi) Art.drawFungus(cx,f);
    for(const f of W.flowers) Art.drawFlower(cx,f,t);
    for(const wb of W.webs) Art.drawWeb(cx,wb,t);
    for(const p of W.prey) Art.drawPrey(cx,p,t);
    for(const c of W.creatures) if(c.alive) Art.drawAerisprite(cx,c,t,cam.z);
    for(const p of W.predators) Art.drawPredator(cx,p,t);
    // drifting spores
    cx.fillStyle='rgba(245,238,255,.3)';
    for(let i=0;i<60;i++){
      const x=(i*421+t*0.08)%W.w, y=(i*271+Math.sin(t*0.001+i)*40)%W.h;
      cx.beginPath(); cx.arc(x,y,1.3,0,6.283); cx.fill();
    }
    if(FOCUS&&FOCUS.alive){
      cx.strokeStyle='rgba(166,149,239,.85)'; cx.lineWidth=2/cam.z;
      cx.beginPath(); cx.arc(FOCUS.x,FOCUS.y,26,0,6.283); cx.stroke();
    }
    const night=1-W.light();
    if(night>0.02){ cx.fillStyle=`rgba(26,22,52,${night*0.5})`; cx.fillRect(0,0,W.w,W.h); }
    cx.restore();
    paintHud();
  }
  requestAnimationFrame(frame);
}

let hudAt=0;
function paintHud(){
  if(performance.now()-hudAt<180) return; hudAt=performance.now();
  const live=W.alive(), gen=live.length?Math.max(...live.map(c=>c.genome.generation)):0;
  $('hud').innerHTML=`<span class="chip">day ${(W.tick/1040).toFixed(1)}</span>
    <span class="chip">${W.temp().toFixed(0)}°C</span>
    <span class="chip">${live.length} alive</span>
    <span class="chip">gen ${gen+1}</span>
    <span class="chip">brain clock ${(W.tick*W.p.brainMs/1000).toFixed(0)}s</span>
    <span class="chip">${W.pollinations} pollinated</span>`;
  $('headline').textContent=`${live.length} alive · generation ${gen+1} · ${W.births} born, ${W.deaths} lost`;
  const stages={egg:0,larva:0,pupa:0,adult:0}; for(const c of live) stages[c.stage]++;
  $('stats').innerHTML=[['alive',live.length],['generation',gen+1],['eggs',stages.egg],['larvae',stages.larva],
    ['pupae',stages.pupa],['adults',stages.adult],['born',W.births],['lost',W.deaths],
    ['flowers',W.flowers.length],['small life',W.prey.length]]
    .map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('');
  const ev=$('events');
  if(ev.dataset.n!=String(W.events.length)){
    ev.dataset.n=W.events.length;
    ev.innerHTML=W.events.slice(-26).reverse().map(e=>`<div>${esc(e.text)}</div>`).join('');
  }
  const r=NAT.reading();
  $('nat').innerHTML=`<div class="head">${esc(r.headline)}</div>`+r.lines.map(l=>`<p>${esc(l)}</p>`).join('');
  const d=$('disp');
  if(d.dataset.n!=String(NAT.dispatches.length)){
    d.dataset.n=NAT.dispatches.length;
    d.innerHTML=NAT.dispatches.slice().reverse()
      .map(x=>`<div><b>tick ${x.t.toLocaleString()}</b><br>${esc(x.text)}</div>`).join('')
      || '<div>The Naturalist is still watching.</div>';
  }
  drawSpark();
  if(FOCUS){
    const b=FOCUS.body, dr=FOCUS.drives;
    $('focuscard').innerHTML=`<b style="color:var(--ink)">#${FOCUS.id}</b> · generation ${FOCUS.genome.generation+1}
      · <span style="color:var(--iris)">${esc(FOCUS.stage)}</span>${FOCUS.alive?'':' · gone'}<br>
      energy ${FOCUS.energy.toFixed(0)} · age ${FOCUS.age} · eaten ${FOCUS.eaten.toFixed(0)}
      · eggs ${FOCUS.children} · pollinated ${FOCUS.pollinated}<br>
      <span style="color:var(--soft)">doing: <b style="color:var(--petal)">${esc(FOCUS.behaviour)}</b> ·
      ${b.legs} legs · antennae ${b.antenna.toFixed(1)} · eyes ${b.eye.toFixed(1)}</span>`;
  }
}

const spark=$('spark'), sctx=spark.getContext('2d');
function drawSpark(){
  const H=W.history; sctx.clearRect(0,0,spark.width,spark.height);
  if(H.length<2) return;
  const n=Math.min(H.length,220), from=H.length-n;
  const series=[['alive',c=>c.alive,'#a695ef'],['flowers',c=>c.flowers/12,'#e398c4'],['small life',c=>c.prey/6,'#74c396']];
  let max=1;
  for(let i=from;i<H.length;i++) for(const s of series) max=Math.max(max,s[1](H[i]));
  for(const [name,f,col] of series){
    sctx.strokeStyle=col; sctx.lineWidth=2; sctx.beginPath();
    for(let i=from;i<H.length;i++){
      const x=(i-from)/(n-1)*spark.width, y=spark.height-f(H[i])/max*(spark.height-8)-4;
      sctx[i===from?'moveTo':'lineTo'](x,y);
    }
    sctx.stroke();
  }
  sctx.fillStyle='#9b8fa8'; sctx.font='11px Inter,sans-serif';
  sctx.fillText('colony · flowers · small life',6,12);
}

// ---------------------------------------------------------------- observatory
const bcv=$('brain'), bctx=bcv.getContext('2d');
let img=null,buf=null,gp=null,spin=true,ghost=true,yaw=0.6,pitch=-0.25,drag=null;
let prevSums=null,prevT=0,prevBrain=null,lastRates={},hidden=new Set();

function layoutBrain(){
  if(gp||!S) return;
  const labels=S.gmeta.labels, n=labels.length;
  gp=new Float32Array(n*3);
  const byMod={}; labels.forEach((l,i)=>{ const m=modOf(l); (byMod[m]=byMod[m]||[]).push(i); });
  const mods=Object.keys(byMod);
  // clusters filled with a hashed scatter, so they read as tissue and not as rings
  const hash=(n)=>{ let x=Math.sin(n*127.1+311.7)*43758.5453; return x-Math.floor(x); };
  mods.forEach((m,mi)=>{
    const a=mi/mods.length*Math.PI*2 - 0.4, R=2380;
    const ox=Math.cos(a)*R, oy=Math.sin(a)*R*0.52, oz=Math.sin(a*1.6)*760;
    const list=byMod[m], rad=110+Math.sqrt(list.length)*5.4;
    list.forEach((i,k)=>{
      const u=hash(i*3.1+mi), v=hash(i*7.7+mi*2), wv=hash(i*13.3+mi*3);
      const th=u*Math.PI*2, ph=Math.acos(2*v-1), rr=rad*Math.cbrt(0.1+0.9*wv);
      gp[i*3]=ox+Math.sin(ph)*Math.cos(th)*rr;
      gp[i*3+1]=oy+Math.sin(ph)*Math.sin(th)*rr*0.78;
      gp[i*3+2]=oz+Math.cos(ph)*rr;
    });
    byMod[m].c=[ox,oy,oz];
  });
  gp.byMod=byMod; gp.mods=mods;
  img=bctx.createImageData(bcv.width,bcv.height);
  buf=new Uint32Array(img.data.buffer);
  $('brainlegend').innerHTML=mods.map(m=>{
    const c=MODCOL[m]||[150,150,150];
    return `<span data-m="${esc(m)}"><i style="background:rgb(${c})"></i>${esc(m.replace(/_/g,' '))}</span>`;
  }).join('')+`<span data-m="fly"><i style="background:rgb(${FLYCOL[1]})"></i>fly brain</span>`;
  $('brainlegend').querySelectorAll('span').forEach(el=>el.addEventListener('click',()=>{
    const m=el.dataset.m; if(hidden.has(m)) hidden.delete(m); else hidden.add(m);
    el.classList.toggle('off',hidden.has(m));
  }));
}

bcv.addEventListener('pointerdown',e=>{ drag={x:e.clientX,y:e.clientY,yaw,pitch}; bcv.setPointerCapture(e.pointerId); });
bcv.addEventListener('pointermove',e=>{ if(!drag) return;
  yaw=drag.yaw+(e.clientX-drag.x)*0.006; pitch=Math.max(-1.4,Math.min(1.4,drag.pitch+(e.clientY-drag.y)*0.006)); });
bcv.addEventListener('pointerup',()=>drag=null);
$('b-spin').addEventListener('click',e=>{ spin=!spin; e.target.classList.toggle('on',spin); });
$('b-ghost').addEventListener('click',e=>{ ghost=!ghost; e.target.classList.toggle('on',ghost); });
$('b-reset').addEventListener('click',()=>{ yaw=0.6; pitch=-0.25; });

function renderBrain(){
  if(!img||!FOCUS) return;
  const w=bcv.width,h=bcv.height,B=FOCUS.brain,N=S.NFLY;
  if(spin&&!drag) yaw+=0.0032;
  buf.fill(0xff120c16);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const SC=h*0.00026, cxp=w/2, cyp=h/2+6, F=5600;
  const proj=(x,y,z)=>{
    const X=x*cy-z*sy, Z=x*sy+z*cy;
    const Y=y*cp-Z*sp, Z2=y*sp+Z*cp;
    const d=F/(F+Z2);
    return [cxp+X*SC*d, cyp+Y*SC*d, d];
  };
  const put=(x,y,z,r,g2,b2)=>{
    const [fx,fy,d]=proj(x,y,z);
    const px=fx|0, py=fy|0;
    if(px<0||py<0||px>=w||py>=h) return -1;
    const sh=0.52+0.62*(d-0.72);
    const s2=sh<0.2?0.2:sh>1.3?1.3:sh;
    buf[py*w+px]=0xff000000|((b2*s2)&255)<<16|((g2*s2)&255)<<8|((r*s2)&255);
    return py*w+px;
  };
  if(ghost&&!hidden.has('fly')){
    for(let i=0;i<N;i++){
      const k=NM.cls[i]===255?1:NM.cls[i], c=FLYCOL[k];
      const b=k===0?0.52:0.95;            // optic lobes held back so the centre reads
      put(NM.px[i]*1.25,NM.py[i],NM.pz[i]*1.25,c[0]*b,c[1]*b,c[2]*b);
    }
  }
  if(ghost) for(const m of gp.mods){
    if(hidden.has(m)) continue;
    const c=MODCOL[m]||[140,140,140], list=gp.byMod[m];
    for(let k=0;k<list.length;k++){ const i=list[k];
      put(gp[i*3],gp[i*3+1],gp[i*3+2],c[0]*0.9,c[1]*0.9,c[2]*0.9); }
  }
  // the neurons that just fired
  const log=B.spikeLog;
  if(log&&log.length){
    const shown=log.length>9000?log.slice(-9000):log;
    for(let q=0;q<shown.length;q++){
      const i=shown[q];
      let x,y,z,r,g2,b2;
      if(i<N){ if(hidden.has('fly')) continue;
        x=NM.px[i]*1.25; y=NM.py[i]; z=NM.pz[i]*1.25; r=255; g2=214; b2=138; }
      else{ const k=i-N; if(k*3+2>=gp.length) continue;
        const m=modOf(S.gmeta.labels[k]||''); if(hidden.has(m)) continue;
        const c=MODCOL[m]||[255,255,255];
        x=gp[k*3]; y=gp[k*3+1]; z=gp[k*3+2];
        r=Math.min(255,c[0]*1.5); g2=Math.min(255,c[1]*1.5); b2=Math.min(255,c[2]*1.5); }
      const p=put(x,y,z,r,g2,b2);
      if(p>=0){
        const v=buf[p], dim=0xff000000|(((v>>16&255)*0.55)&255)<<16|(((v>>8&255)*0.55)&255)<<8|((v&255)*0.55&255);
        const px=p%w;
        if(px+1<w) buf[p+1]=v;
        if(px>0) buf[p-1]=dim;
        if(p+w<buf.length) buf[p+w]=dim;
        if(p-w>=0) buf[p-w]=dim;
        if(p+w+1<buf.length&&px+1<w) buf[p+w+1]=dim;
      }
    }
    log.length=0;
  }
  bctx.putImageData(img,0,0);
  bctx.lineWidth=1;
  for(const m of gp.mods){
    if(hidden.has(m)) continue;
    const c=gp.byMod[m].c, col=MODCOL[m]||[180,180,180];
    const [px,py]=proj(c[0],c[1],c[2]), [ox2,oy2]=proj(0,0,0);
    bctx.strokeStyle=`rgba(${col[0]},${col[1]},${col[2]},.16)`;
    bctx.beginPath(); bctx.moveTo(ox2,oy2); bctx.lineTo(px,py); bctx.stroke();
  }
  // module names, drawn on top
  bctx.font='600 12px Inter,sans-serif'; bctx.textAlign='center';
  for(const m of gp.mods){
    if(hidden.has(m)) continue;
    const c=gp.byMod[m].c;
    const [px,py,d]=proj(c[0],c[1],c[2]);
    const col=MODCOL[m]||[200,200,200];
    bctx.fillStyle=`rgba(${col[0]},${col[1]},${col[2]},${Math.min(1,0.3+d*0.7)})`;
    bctx.fillText(m.replace(/_/g,' '),px,py-34);
  }
  const live=FOCUS.alive;
  $('brainhud').innerHTML=`<b>#${FOCUS.id}</b>generation ${FOCUS.genome.generation+1} · ${esc(FOCUS.stage)}${live?'':' · gone'}<br>
    brain clock ${(FOCUS.brain.t/1000).toFixed(1)} s · drag to turn`;
}

function paintObs(){
  if(!FOCUS||!S) return;
  const B=FOCUS.brain, g=FOCUS.genome;
  const groups={...S.pops}, G=S.meta.groups;
  for(const ch of ['DN_all','feed']) if(G[ch]) groups['output · '+ch.replace('_all',' neurons')]=G[ch].L.concat(G[ch].R);
  const sums={};
  for(const [k,list] of Object.entries(groups)){ let s=0; for(const i of list) s+=B.count[i]; sums[k]=s; }
  if(prevBrain!==B){ prevBrain=B; prevSums=sums; prevT=B.t;
    for(const [k,list] of Object.entries(groups)) lastRates[k]=sums[k]/list.length/Math.max(0.001,B.t/1000);
  } else if(B.t-prevT>=120){
    const dt=(B.t-prevT)/1000;
    for(const [k,list] of Object.entries(groups)) lastRates[k]=((sums[k]-(prevSums[k]||0))/list.length)/dt;
    prevSums=sums; prevT=B.t;
  }
  const rows=Object.keys(groups).map(k=>[k,lastRates[k]||0]);
  const max=Math.max(1,...rows.map(r=>r[1]));
  $('popfire').innerHTML=rows.map(([k,v])=>{
    const c=MODCOL[modOf(k)]||[140,130,150];
    return `<div><span style="color:rgb(${c})">${esc(k.replace(/_/g,' '))}</span><i>${v.toFixed(1)} Hz</i></div>
      <div class="meter"><i style="width:${Math.min(100,v/max*100)}%;background:rgb(${c})"></i></div>`;
  }).join('');
  $('obsinfo').innerHTML=`<b>#${FOCUS.id}</b> · generation ${g.generation+1} · ${esc(FOCUS.stage)}
    ${FOCUS.alive?'':'· no longer alive'}<br>
    <span style="color:var(--soft)">family line ${g.lineage} · ${FOCUS.parent?'hatched from #'+FOCUS.parent:'one of the founders'}</span><br>
    ${g.added.length} connections its ancestors did not have · ${g.extraNeurons} neurons grown from nothing ·
    rewired itself ${B.rewired||0} times`;
  const list=FOCUS.mutationLog||g.mutationLog||[];
  $('mutlog').innerHTML=(list.length?list:['nothing changed — this one is a founder'])
    .map(t=>`<div>${esc(t)}</div>`).join('');
  drawBody();
}
const bodyCv=$('bodycv'), bodyCx=bodyCv.getContext('2d');
function drawBody(){
  const c=FOCUS; if(!c) return;
  bodyCx.clearRect(0,0,bodyCv.width,bodyCv.height);
  const save={x:c.x,y:c.y,heading:c.heading,stage:c.stage};
  c.x=0;c.y=0;c.heading=0; c.stage='adult';
  bodyCx.save(); bodyCx.translate(110,110); bodyCx.scale(2.1,2.1);
  Art.drawAerisprite(bodyCx,c,performance.now(),1);
  bodyCx.restore(); Object.assign(c,save);
  const b=c.body;
  $('bodynums').innerHTML=[['legs',b.legs],['antenna length',b.antenna.toFixed(2)],['eye size',b.eye.toFixed(2)],
    ['body size',b.size.toFixed(2)],['feeler reach',b.reach.toFixed(2)],['graft wiring',b.crown.toFixed(2)]]
    .map(([k,v])=>`<div><span>${k}</span><i>${v}</i></div>`).join('');
}
function refreshGenPick(){
  const sel=$('genpick'), keys=[...chron.keys()].sort((a,b)=>a-b), cur=sel.value;
  sel.innerHTML=keys.map(k=>`<option value="${k}">generation ${k+1} — creature #${chron.get(k).id}</option>`).join('');
  if(cur&&keys.includes(+cur)) sel.value=cur; else sel.value=keys[keys.length-1];
}
function obsFrame(){
  if(location.hash==='#observatory'&&gp) renderBrain();
  requestAnimationFrame(obsFrame);
}
requestAnimationFrame(obsFrame);
setInterval(()=>{ if(location.hash==='#observatory') paintObs(); },420);

// ---------------------------------------------------------------- field guide
function specimen(draw,w,h){
  const c=document.createElement('canvas'); c.width=w*2; c.height=h*2;
  const g=c.getContext('2d'); g.scale(2,2); draw(g); return c;
}
function buildGuide(){
  const cyc=$('cycle'), stages=[['egg','laid on leaf cover'],['larva','crawls and grazes'],
    ['pupa','transforms'],['adult','flies, feeds, pollinates']];
  cyc.innerHTML='';
  stages.forEach(([st,note],i)=>{
    const fake={x:55,y:46,heading:0,stage:st,speed:0,wing:1.2,id:3,drives:{feed:0},
      body:{hue:268,size:1.1,legs:6,antenna:1.1,eye:1.1,reach:1,crown:.5}};
    const el=document.createElement('div'); el.className='st';
    el.appendChild(specimen(g=>Art.drawAerisprite(g,fake,500,1),110,90));
    el.insertAdjacentHTML('beforeend',`<b>${st}</b><span>${note}</span>`);
    cyc.appendChild(el);
    if(i<3){ const a=document.createElement('div'); a.className='arrow'; a.textContent='→'; cyc.appendChild(a); }
  });
  const pp=$('predplate'); pp.innerHTML='';
  for(const k of FlyWorld.PREDATORS){
    const fake={x:60,y:45,kind:k,r:k.r*0.8,heading:0,phase:1};
    const d=document.createElement('div'); d.className='sp';
    d.appendChild(specimen(g=>Art.drawPredator(g,fake,0),120,90));
    d.insertAdjacentHTML('beforeend',
      `<div class="role">${esc(k.style==='dive'?'aerial hunter':k.style==='ambush'?'ambush predator':k.style==='net'?'net predator':'suction predator')}</div>
       <h4>${esc(k.name)}</h4><p>${esc(k.note)}</p>`);
    pp.appendChild(d);
  }
  const yp=$('preyplate'); yp.innerHTML='';
  for(const k of FlyWorld.PREY){
    const fake={x:60,y:45,kind:k,r:k.r*1.7,phase:1};
    const d=document.createElement('div'); d.className='sp';
    d.appendChild(specimen(g=>Art.drawPrey(g,fake,0),120,90));
    d.insertAdjacentHTML('beforeend',`<div class="role">${esc(k.id)}</div><h4>${esc(k.name)}</h4><p>${esc(k.note)}</p>`);
    yp.appendChild(d);
  }
  document.querySelector('#provtable tbody').innerHTML=S.gmeta.provenance.map(p=>{
    const c=MODCOL[p.module]||[120,110,130];
    return `<tr><td style="color:rgb(${c});font-weight:700">${esc(p.module.replace(/_/g,' '))}</td>
      <td>${esc(p.rule)}</td><td>${esc(p.source)}</td><td style="color:var(--soft)">${esc(p.note)}</td></tr>`;
  }).join('');
  const gains=calib.start_gains||calib.gains;
  document.querySelector('#calibtable tbody').innerHTML=S.gmeta.bridge_classes.map(c=>
    `<tr><td style="font-weight:600">${esc(c.name.replace(/_/g,' '))}</td>
     <td>${(gains[c.name]??0).toFixed(2)}</td>
     <td style="color:var(--soft)">${esc(c.why)}</td></tr>`).join('');
}
}
