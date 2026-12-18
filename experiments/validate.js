const fs=require('fs'), zlib=require('zlib'); require('./site/brain.js');
const meta=JSON.parse(fs.readFileSync('site/meta.json'));
let t0=Date.now(); const raw=zlib.gunzipSync(fs.readFileSync('site/connectome.bin'));
const S=FlyBrain.decodeConnectome(new Uint8Array(raw.buffer,raw.byteOffset,raw.length),meta);
console.log('decode ms',Date.now()-t0,'plastic syn',S.plConn.length,'DANs->MBON',S.danTargets.size);
const G=meta.groups;
function run(name,rates,ms){
  const rng=FlyBrain.mulberry(1); const b=new FlyBrain.Brain(S,FlyBrain.newGenome(rng),rng);
  const cnt={}; for(const k of FlyBrain.CHANNELS_OUT) cnt[k]={L:0,R:0};
  const spikeAt={}; for(const k of FlyBrain.CHANNELS_OUT) for(const s of ['L','R']) for(const i of G[k][s]) spikeAt[i]=[k,s];
  let tot=0, maxAct=0; const t1=Date.now();
  for(let t=0;t<ms;t++){ b.inject(rates); const before=b.ring[(b.t+2)%3].length; b.step(); 
    maxAct=Math.max(maxAct,b.nAct);}
  // count via lastSpike won't give totals; re-run counting differently
  const el=Date.now()-t1;
  return {b,el,maxAct};
}
// instrument fire to count output spikes
const origFire=FlyBrain.Brain.prototype.fire;
let counter=null, total=0;
FlyBrain.Brain.prototype.fire=function(i){ total++; if(counter&&counter.map[i]) {const [k,s]=counter.map[i]; counter.c[k][s]++;} return origFire.call(this,i); };
const map={}; for(const k of FlyBrain.CHANNELS_OUT) for(const s of ['L','R']) for(const i of G[k][s]) map[i]=[k,s];
for(const [name,rates] of [['none',{}],['sugar150',{sugar:{L:150,R:150}}],['bitter150',{bitter:{L:150,R:150}}],['sugarL',{sugar:{L:150}}],['foodOdorL',{food_odor:{L:100}}],['dangerOdor',{danger_odor:{L:100,R:100}}],['touchL',{touch:{L:50}}],['light',{light:{L:20,R:20}}]]){
  const c={}; for(const k of FlyBrain.CHANNELS_OUT) c[k]={L:0,R:0}; counter={map,c}; total=0;
  const r=run(name,rates,1000);
  console.log(name.padEnd(11),'ms',r.el,'spikes',total,'maxActive',r.maxAct, JSON.stringify(c));
}
