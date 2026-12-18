const fs=require('fs'),zlib=require('zlib'); require('./site/brain.js');
const meta=JSON.parse(fs.readFileSync('site/meta.json')), gmeta=JSON.parse(fs.readFileSync('site/grafts.json'));
const f=zlib.gunzipSync(fs.readFileSync('site/connectome.bin')), g=zlib.gunzipSync(fs.readFileSync('site/grafts.bin'));
const S=FlyBrain.decode(new Uint8Array(f.buffer,f.byteOffset,f.length),new Uint8Array(g.buffer,g.byteOffset,g.length),meta,gmeta);
console.log('TOT',S.TOT,'GM',S.GM,'goff len',S.goff.length,'last',S.goff[S.TOT]);
console.log('gmeta n_total',gmeta.n_total,'edges',gmeta.edges);
let withOut=0; for(let i=0;i<S.TOT;i++) if(S.goff[i+1]>S.goff[i]) withOut++;
console.log('neurons with graft/bridge outgoing:',withOut);
// sensory neurons with bridges
const od=meta.groups.food_odor.L.slice(0,5);
for(const i of od) console.log('odor neuron',i,'graft out',S.goff[i+1]-S.goff[i]);
let flyPre=0; for(let i=0;i<S.NFLY;i++) flyPre+=S.goff[i+1]-S.goff[i];
console.log('bridge edges from fly side:',flyPre);
// check a graft neuron
const sam=S.pops['octopus_vl.sam'][0]; console.log('sam',sam,'out',S.goff[sam+1]-S.goff[sam]);
const l4=S.pops['human_ctx.L4e'][0]; console.log('L4e',l4,'out',S.goff[l4+1]-S.goff[l4]);
console.log('sample gpost around L4e:',Array.from(S.gpost.slice(S.goff[l4],S.goff[l4]+6)),'w',Array.from(S.gw.slice(S.goff[l4],S.goff[l4]+6)));
console.log('class counts:'); const cc={}; for(let c=0;c<S.GM;c++){const k=S.gcls[c];cc[k]=(cc[k]||0)+1;}
console.log(Object.entries(cc).map(([k,v])=>(k==255?'internal':gmeta.bridge_classes[k].name)+':'+v).join('  '));
