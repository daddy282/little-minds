const fs=require('fs'),zlib=require('zlib'); require('./site/brain.js'); require('./site/world.js');
const meta=JSON.parse(fs.readFileSync('site/meta.json')), gmeta=JSON.parse(fs.readFileSync('site/grafts.json'));
const f=zlib.gunzipSync(fs.readFileSync('site/connectome.bin')), g=zlib.gunzipSync(fs.readFileSync('site/grafts.bin'));
const S=FlyBrain.decode(new Uint8Array(f.buffer,f.byteOffset,f.length),new Uint8Array(g.buffer,g.byteOffset,g.length),meta,gmeta);
const calib=JSON.parse(fs.readFileSync('site/calibration.json'));
const W=new FlyWorld.World(S,{seed:20261218,brainMs:10});
const rng=FlyBrain.mulberry(99); const gm=FlyBrain.newGenome(S,rng);
S.gmeta.bridge_classes.forEach((c,i)=>gm.bridge[i]=calib.start_gains[c.name]||0);
const c=W.addCreature(gm); const B=c.brain;
console.log('t',B.t,'lastSpike[0]',B.lastSpike[0],'len',B.lastSpike.length,'T',B.T,'S.TOT',S.TOT);
const p=S.pops['human_ctx.L23e'];
console.log('pop range',p[0],p[p.length-1],'count',p.length);
console.log('countRecent before any step:',B.countRecent(p,260));
for(let k=0;k<60;k++) W.step();
console.log('after 60 ticks t=',B.t);
for(const n of ['human_ctx.L23e','human_ctx.L6i','mouse_v1.e','octopus_vl.sam','dog_str.msn','crow_ncl.arco']){
  const l=S.pops[n]; console.log(n, 'recent', B.countRecent(l,260), '/', l.length,
    'rate', (B.countRecent(l,260)/l.length/0.26).toFixed(2));
}
console.log('sample lastSpike', Array.from(S.pops['human_ctx.L6i'].slice(0,6)).map(i=>B.lastSpike[i]));
