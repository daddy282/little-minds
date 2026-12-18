// Homeostatic calibration of the bridges between the fly brain and the grafts.
// Each bridge gain is searched, in dependency order, until the population it
// feeds settles into a normal firing range instead of being silent or seizing.
// Real nervous systems regulate their own firing rates this way; doing it here
// means the integration strengths are measured rather than chosen by hand.
const fs = require('fs'), zlib = require('zlib');
require('./site/brain.js');

const meta = JSON.parse(fs.readFileSync('site/meta.json'));
const gmeta = JSON.parse(fs.readFileSync('site/grafts.json'));
const f = zlib.gunzipSync(fs.readFileSync('site/connectome.bin'));
const g = zlib.gunzipSync(fs.readFileSync('site/grafts.bin'));
const S = FlyBrain.decode(new Uint8Array(f.buffer, f.byteOffset, f.length),
                          new Uint8Array(g.buffer, g.byteOffset, g.length), meta, gmeta);
const CL = gmeta.bridge_classes.map(c => c.name);
const ci = {}; CL.forEach((n, i) => ci[n] = i);

// sensory drive a creature meets when food is nearby and it is awake
const STIM = { food_odor: { L: 34, R: 20 }, danger_odor: { L: 8, R: 6 }, light: { L: 14, R: 14 },
               touch: { L: 10, R: 10 }, social: { L: 10, R: 6 }, sugar: { L: 20, R: 20 },
               wind: { L: 8, R: 8 } };
const MS = 500;

function rates(gains, pops) {
  const rng = FlyBrain.mulberry(4242);
  const gm = FlyBrain.newGenome(S, rng);
  gm.bridge = Float32Array.from(gains);
  const B = new FlyBrain.Brain(S, gm, rng);
  const count = new Int32Array(S.TOT + FlyBrain.EXTRA);
  const of = B.fire.bind(B);
  B.fire = function (i) { count[i]++; return of(i); };
  for (let k = 0; k < MS; k++) { B.inject(STIM); B.step(); }
  const out = {};
  for (const name of pops) {
    const list = S.pops[name] || [];
    let s = 0; for (const i of list) s += count[i];
    out[name] = list.length ? s / list.length / (MS / 1000) : 0;   // Hz per neuron
  }
  return out;
}

// bridges in dependency order, each with the population it must bring to life
const STAGES = [
  { cls: ['vision_to_mouse_v1'], target: 'mouse_v1.e' },
  { cls: ['sense_to_human_L4'], target: 'human_ctx.L4e' },
  { cls: ['mouse_v1_to_human_L4'], target: 'human_ctx.L4e', keep: true },
  { cls: ['fly_MBON_to_human'], target: 'human_ctx.L23e' },
  { cls: ['taste_to_dog_str', 'social_to_dog_str'], target: 'dog_str.msn' },
  { cls: ['dog_str_to_human_ctx'], target: 'human_ctx.L23e', keep: true },
  { cls: ['human_L23_to_crow_ncl'], target: 'crow_pallium.L4e' },
  { cls: ['fly_KC_to_vl_in'], target: 'octopus_vl.sam' },
  { cls: ['vl_out_to_crow_ncl'], target: 'crow_ncl.wm' },
  { cls: ['crow_to_vl'], target: 'octopus_vl.in', keep: true },
  { cls: ['ven_long_range'], target: 'cetacean_ven.ven' },
  { cls: ['ven_to_output'], target: 'crow_ncl.arco' },
  { cls: ['crow_arco_to_fly_DN'], target: 'crow_ncl.arco', keep: true, fixed: 1 },
  { cls: ['human_L5_to_fly_DN'], target: 'human_ctx.L5e', keep: true, fixed: 1 },
  { cls: ['dog_str_to_fly_DA'], target: 'dog_str.msn', keep: true, fixed: 1 },
];
const LO = 1.5, HI = 14;   // target firing band, spikes per second per neuron

const gains = new Float32Array(CL.length).fill(0);
const allPops = Object.keys(S.pops);
console.log(`calibrating ${CL.length} bridge classes against ${allPops.length} grafted populations`);
console.log(`target firing band ${LO}-${HI} Hz per neuron, ${MS} ms of brain time per probe\n`);

for (const st of STAGES) {
  if (st.fixed !== undefined) {
    for (const c of st.cls) gains[ci[c]] = st.fixed;
    console.log(`${st.cls.join('+').padEnd(34)} fixed at ${st.fixed} (output stage, no target to tune)`);
    continue;
  }
  let lo = 0, hi = 40, best = 0, bestR = 0;
  for (let it = 0; it < 9; it++) {
    const mid = (lo + hi) / 2;
    const trial = Float32Array.from(gains);
    for (const c of st.cls) trial[ci[c]] = mid;
    const r = rates(trial, [st.target])[st.target];
    if (r < LO) lo = mid; else if (r > HI) hi = mid; else { best = mid; bestR = r; break; }
    best = mid; bestR = r;
    if (r >= LO && r <= HI) break;
  }
  for (const c of st.cls) gains[ci[c]] = best;
  console.log(`${st.cls.join('+').padEnd(34)} gain ${best.toFixed(2).padStart(6)}  ->  ${st.target} at ${bestR.toFixed(2)} Hz`);
}

console.log('\nfinal population rates with the calibrated bridges:');
const final = rates(gains, allPops);
for (const [k, v] of Object.entries(final)) console.log(`  ${k.padEnd(22)} ${v.toFixed(2).padStart(7)} Hz  (${S.pops[k].length} neurons)`);

const out = {};
CL.forEach((n, i) => out[n] = +gains[i].toFixed(3));
fs.writeFileSync('site/calibration.json', JSON.stringify({
  band: [LO, HI], stimulus: STIM, probe_ms: MS, gains: out, rates: final,
  method: 'each bridge gain searched in dependency order until the population it feeds fires ' +
          'inside a normal band; downstream stages are calibrated with upstream gains already in place',
}, null, 1));
console.log('\nwrote site/calibration.json');
