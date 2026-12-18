// Headless test: does grafting other species' brain modules into the fly brain
// actually help a creature survive? Each variant faces the identical world.
const fs = require('fs'), zlib = require('zlib');
require('./site/brain.js');
require('./site/world.js');

const meta = JSON.parse(fs.readFileSync('site/meta.json'));
const gmeta = JSON.parse(fs.readFileSync('site/grafts.json'));
const fly = zlib.gunzipSync(fs.readFileSync('site/connectome.bin'));
const gr = zlib.gunzipSync(fs.readFileSync('site/grafts.bin'));
const t0 = Date.now();
const S = FlyBrain.decode(new Uint8Array(fly.buffer, fly.byteOffset, fly.length),
                          new Uint8Array(gr.buffer, gr.byteOffset, gr.length), meta, gmeta);
console.log(`loaded in ${Date.now() - t0} ms: ${S.NFLY} fly + ${S.n_graft || S.TOT - S.NFLY} grafted neurons, ` +
            `${S.M} fly connections + ${S.GM} graft/bridge connections`);

const CL = gmeta.bridge_classes.map(c => c.name);
const ci = {}; CL.forEach((n, i) => ci[n] = i);

const CALIB = JSON.parse(fs.readFileSync('site/calibration.json')).gains;
const base = new Float32Array(CL.length);
CL.forEach((n, i) => base[i] = CALIB[n]);
function gains(spec) {            // values multiply the calibrated strength
  const g = new Float32Array(CL.length).fill(0);
  for (const [k, v] of Object.entries(spec)) {
    if (k === '*') { for (let i = 0; i < g.length; i++) g[i] = base[i] * v; continue; }
    if (ci[k] === undefined) throw new Error('unknown bridge ' + k);
    g[ci[k]] = base[ci[k]] * v;
  }
  return g;
}

const SENSE = ['sense_to_human_L4', 'vision_to_mouse_v1', 'mouse_v1_to_human_L4', 'fly_MBON_to_human'];
const MOTOR = ['crow_arco_to_fly_DN', 'human_L5_to_fly_DN'];
const REWARD = ['taste_to_dog_str', 'social_to_dog_str', 'dog_str_to_fly_DA', 'dog_str_to_human_ctx'];
const LEARN = ['fly_KC_to_vl_in', 'vl_out_to_crow_ncl', 'crow_to_vl'];
const ASSOC = ['human_L23_to_crow_ncl'];
const VEN = ['ven_long_range', 'ven_to_output'];
const pick = (list, v) => Object.fromEntries(list.map(k => [k, v]));

const VARIANTS = {
  fly_only:       gains({}),
  strong_motor:   gains({ ...pick(SENSE, 0.5), ...pick(ASSOC, 0.5), ...pick(MOTOR, 2.0) }),
  no_cortex:      gains({ ...pick(LEARN, 1), ...pick(REWARD, 1), ...pick(VEN, 1), crow_arco_to_fly_DN: 1 }),
  whole_brain:    gains({ ...pick(SENSE, 0.6), ...pick(ASSOC, 0.6), ...pick(LEARN, 0.9),
                          ...pick(REWARD, 1.0), ...pick(MOTOR, 2.0), ...pick(VEN, 0.3) }),
  whole_strong:   gains({ ...pick(SENSE, 0.8), ...pick(ASSOC, 0.8), ...pick(LEARN, 1.0),
                          ...pick(REWARD, 1.2), ...pick(MOTOR, 2.6), ...pick(VEN, 0.5) }),
  motor_learn:    gains({ ...pick(LEARN, 1), ...pick(REWARD, 1), ...pick(MOTOR, 2.0) }),
};

const TICKS = +(process.argv[2] || 400);
const N = +(process.argv[3] || 4);
const SEEDS = [777, 4242];

function trial(name, bridge, SEED) {
  const W = new FlyWorld.World(S, { seed: SEED, mutationRate: 0.6 });
  const rng = FlyBrain.mulberry(SEED);
  for (let i = 0; i < N; i++) {
    const g = FlyBrain.newGenome(S, rng);
    g.bridge = Float32Array.from(bridge);
    W.addCreature(g, 200 + i * 90, 300 + (i % 2) * 220);
  }
  const t = Date.now();
  let spikeTotal = 0, moved = 0, lastPos = W.creatures.map(c => [c.x, c.y]);
  for (let k = 0; k < TICKS; k++) {
    W.step();
    W.creatures.forEach((c, i) => {
      if (!c.alive || i >= lastPos.length) return;
      moved += Math.hypot(c.x - lastPos[i][0], c.y - lastPos[i][1]);
      lastPos[i] = [c.x, c.y];
    });
    if (W.alive().length === 0) break;
  }
  const cs = W.creatures.slice(0, N);
  const surv = cs.map(c => c.alive ? TICKS : (c.deathTick - c.birthTick));
  const food = cs.map(c => c.eaten);
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  return {
    name, alive: cs.filter(c => c.alive).length, survival: mean(surv),
    food: mean(food), energy: mean(cs.map(c => Math.max(0, c.energy))),
    moved: moved / N, children: cs.reduce((s, c) => s + c.children, 0),
    ms: Date.now() - t,
  };
}

const rows = [];
for (const [name, bridge] of Object.entries(VARIANTS)) {
  const reps = SEEDS.map(sd => trial(name, bridge, sd));
  const m = k => reps.reduce((s, r) => s + r[k], 0) / reps.length;
  const r = { name, alive: m('alive'), survival: m('survival'), food: m('food'),
              energy: m('energy'), moved: m('moved'), children: m('children'), ms: reps.reduce((s,x)=>s+x.ms,0) };
  rows.push(r);
  console.log(`${name.padEnd(14)} alive ${r.alive.toFixed(1)}/${N}  survived ${r.survival.toFixed(0).padStart(4)}  ` +
              `food ${r.food.toFixed(1).padStart(6)}  moved ${r.moved.toFixed(0).padStart(6)}  ` +
              `kids ${r.children.toFixed(1)}  [${(r.ms/1000).toFixed(0)}s]`);
}
rows.sort((a, b) => (b.survival * 2 + b.food * 3) - (a.survival * 2 + a.food * 3));
console.log('\nbest by survival + food:');
rows.slice(0, 5).forEach((r, i) => console.log(` ${i + 1}. ${r.name}  survived ${r.survival.toFixed(0)}, food ${r.food.toFixed(1)}`));
fs.writeFileSync('experiment_results.json', JSON.stringify(rows, null, 1));
