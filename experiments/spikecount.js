const fs=require('fs'), zlib=require('zlib'); require('./site/brain.js');
const meta=JSON.parse(fs.readFileSync('site/meta.json'));
const raw=zlib.gunzipSync(fs.readFileSync('site/connectome.bin'));
const S=FlyBrain.decodeConnectome(new Uint8Array(raw.buffer,raw.byteOffset,raw.length),meta);
FlyBrain.setAdapt(4,120);
const cnt=new Int32Array(S.N); const of=FlyBrain.Brain.prototype.fire; FlyBrain.Brain.prototype.fire=function(i){if(i<S.N)cnt[i]++; return of.call(this,i);};
const rng=FlyBrain.mulberry(1); const b=new FlyBrain.Brain(S,FlyBrain.newGenome(rng),rng);
for(let s=0;s<1000;s++){b.inject({food_odor:{L:30,R:30}}); b.step();}
fs.writeFileSync('/tmp/cnt.json',JSON.stringify(Array.from(cnt)));
