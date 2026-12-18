const fs=require('fs'), zlib=require('zlib'); require('./site/brain.js');
const meta=JSON.parse(fs.readFileSync('site/meta.json'));
const raw=zlib.gunzipSync(fs.readFileSync('site/connectome.bin'));
const S=FlyBrain.decodeConnectome(new Uint8Array(raw.buffer,raw.byteOffset,raw.length),meta);
const G=meta.groups; const map={}; for(const k of FlyBrain.CHANNELS_OUT) for(const s of ['L','R']) for(const i of G[k][s]) map[i]=[k,s];
const of=FlyBrain.Brain.prototype.fire; let C=null,tot=0;
FlyBrain.Brain.prototype.fire=function(i){tot++; const m=map[i]; if(m&&C) C[m[0]][m[1]]++; return of.call(this,i);};
const tests=[['sugar',{sugar:{L:100,R:100}}],['sugarL',{sugar:{L:100}}],['bitter',{bitter:{L:100,R:100}}],['odorL20',{food_odor:{L:20}}],['odorLR30',{food_odor:{L:30,R:30}}],['danger30',{danger_odor:{L:30,R:30}}],['mix',{food_odor:{L:25,R:15},touch:{L:20},light:{L:8,R:8}}]];
for(const [a,t] of JSON.parse(process.argv[2])){
  FlyBrain.setAdapt(a,t); console.log('--- adapt',a,'tau',t);
  for(const [name,rates] of tests){ C={}; for(const k of FlyBrain.CHANNELS_OUT) C[k]={L:0,R:0}; tot=0;
    const rng=FlyBrain.mulberry(1); const b=new FlyBrain.Brain(S,FlyBrain.newGenome(rng),rng); const t1=Date.now(); let mx=0;
    for(let s=0;s<1000;s++){b.inject(rates); b.step(); mx=Math.max(mx,b.nAct);}
    const o=Object.entries(C).map(([k,v])=>k+':'+v.L+'/'+v.R).join(' ');
    console.log(name.padEnd(7),'ms',String(Date.now()-t1).padStart(5),'spk',String(tot).padStart(7),'act',String(mx).padStart(6),o);}
}
