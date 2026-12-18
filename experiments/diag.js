const fs=require('fs'),zlib=require('zlib'); require('./site/brain.js'); require('./site/world.js');
const meta=JSON.parse(fs.readFileSync('site/meta.json')), gmeta=JSON.parse(fs.readFileSync('site/grafts.json'));
const f=zlib.gunzipSync(fs.readFileSync('site/connectome.bin')), g=zlib.gunzipSync(fs.readFileSync('site/grafts.bin'));
const S=FlyBrain.decode(new Uint8Array(f.buffer,f.byteOffset,f.length),new Uint8Array(g.buffer,g.byteOffset,g.length),meta,gmeta);
const ann=require('fs').existsSync('/home/claude/dl/ann/repo/supplemental_files/Supplemental_file1_neuron_annotations.tsv');
const rng=FlyBrain.mulberry(5); const gm=FlyBrain.newGenome(S,rng); gm.bridge.fill(1);
const B=new FlyBrain.Brain(S,gm,rng);
const DN=meta.groups.DN||null;
console.log('groups available:',Object.keys(meta.groups).join(','));
const rates={food_odor:{L:30,R:12},light:{L:14,R:14},wind:{L:8,R:8}};
let fired=new Map();
const of=FlyBrain.Brain.prototype.fire;
FlyBrain.Brain.prototype.fire=function(i){fired.set(i,(fired.get(i)||0)+1); return of.call(this,i);};
for(let k=0;k<1000;k++){B.inject(rates);B.step();}
console.log('total spiking neurons',fired.size,'spikes',[...fired.values()].reduce((a,b)=>a+b,0));
for(const ch of ['fwd','turn','back','escape','feed']){
  const grp=meta.groups[ch]; const l=grp.L.map(i=>fired.get(i)||0), r=grp.R.map(i=>fired.get(i)||0);
  console.log(ch,'L',l,'R',r);
}
// graft populations
for(const [k,v] of Object.entries(S.pops)){
  const n=v.filter(i=>fired.has(i)).length;
  if(n) console.log('  pop',k,n+'/'+v.length,'active');
}
for(const ch of ['DN_all','motor_all']){const grp=meta.groups[ch]; if(!grp)continue;
 const act=(l)=>l.filter(i=>fired.has(i)).length, sp=(l)=>l.reduce((s,i)=>s+(fired.get(i)||0),0);
 console.log(ch,'L',act(grp.L)+'/'+grp.L.length,'spikes',sp(grp.L),' R',act(grp.R)+'/'+grp.R.length,'spikes',sp(grp.R));}
