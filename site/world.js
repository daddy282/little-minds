// The Aerisprite ecosystem: habitat, food web, life cycle and bodies.
// Senses feed real fly sensory neurons; movement is read from real descending
// neurons. Nothing in here decides behaviour — the brain does that.
(function (root) {
  'use strict';
  const FB = root.FlyBrain;

  const DEFAULTS = {
    temperature: 24, humidity: 0.6,
    bloom: 0.6,            // how readily flowers and fungi renew
    preyRate: 0.5,         // how many of the six small species the habitat holds
    predatorRate: 0.3,     // how much hunting pressure
    dayNight: true,
    mutationRate: 1,
    brainMs: 10,
    maxPop: 16,
    seasonLength: 2600,
    predatorEvolve: true,
  };

  // The six small species of the field guide, each living off its own resource.
  const PREY = [
    { id: 'larvix',   name: 'Larvix',   eats: 'leaf',     hue: 42,  r: 6.5, speed: 0.22, food: 46, note: 'feeds on plant matter' },
    { id: 'sporemite',name: 'Sporemite',eats: 'fungus',   hue: 44,  r: 6,   speed: 0.5,  food: 40, note: 'feeds on fungi' },
    { id: 'pollenix', name: 'Pollenix', eats: 'flower',   hue: 50,  r: 6,   speed: 1.0,  food: 38, note: 'feeds on pollen' },
    { id: 'funglet',  name: 'Funglet',  eats: 'fungus',   hue: 205, r: 6.5, speed: 0.35, food: 44, note: 'feeds on fungi' },
    { id: 'seedlet',  name: 'Seedlet',  eats: 'seed',     hue: 110, r: 6.5, speed: 0.3,  food: 44, note: 'feeds on seeds' },
    { id: 'dewdrop',  name: 'Dewdrop',  eats: 'sap',      hue: 195, r: 6,   speed: 0.45, food: 42, note: 'feeds on plant sap' },
  ];

  // The four predators, each hunting the way the guide describes.
  const PREDATORS = [
    { id: 'virex',      name: 'Virex',      style: 'dive',   hue: 8,   r: 15, speed: 1.6, sense: 250, note: 'dive and slash' },
    { id: 'mantispoise',name: 'Mantispoise',style: 'ambush', hue: 62,  r: 14, speed: 2.3, sense: 120, note: 'ambush' },
    { id: 'spinewisp',  name: 'Spinewisp',  style: 'net',    hue: 285, r: 13, speed: 0.6, sense: 200, note: 'trap and ensnare' },
    { id: 'voidmoth',   name: 'Voidmoth',   style: 'drain',  hue: 340, r: 14, speed: 0.9, sense: 220, note: 'hover and drain' },
  ];

  const STAGES = ['egg', 'larva', 'pupa', 'adult'];

  class World {
    constructor(S, opts) {
      this.S = S;
      this.w = 2400; this.h = 1500;
      this.p = Object.assign({}, DEFAULTS, opts || {});
      this.rng = FB.mulberry((opts && opts.seed) || 12345);
      this.tick = 0;
      this.creatures = []; this.nextId = 1; this.corpses = []; this.matings = 0;
      this.history = []; this.events = [];
      this.births = 0; this.deaths = 0; this.pollinations = 0;
      this.causes = {};
      this.buildHabitat();
      for (let i = 0; i < 34; i++) this.spawnPrey();
      this.syncPredators();
    }
    rnd(a, b) { return a + this.rng() * (b - a); }
    pick(a) { return a[Math.floor(this.rng() * a.length)]; }

    // ---------- habitat ----------
    buildHabitat() {
      const R = () => this.rng();
      this.plants = [];     // leafy cover, where eggs are laid and sap seeps
      this.flowers = [];    // pollen and nectar; Aerisprites pollinate these
      this.fungi = [];      // mushroom clusters
      this.seeds = [];
      this.webs = [];       // Spinewisp traps
      for (let i = 0; i < 46; i++) {
        this.plants.push({ x: this.rnd(40, this.w - 40), y: this.rnd(40, this.h - 40),
          r: this.rnd(34, 78), sap: this.rnd(10, 40), leaf: this.rnd(60, 160),
          lean: this.rnd(-0.4, 0.4), blades: 3 + Math.floor(R() * 4) });
      }
      for (let i = 0; i < 115; i++) this.spawnFlower();
      for (let i = 0; i < 62; i++) this.spawnFungus();
      for (let i = 0; i < 48; i++) this.spawnSeed();
    }
    spawnFlower() {
      this.flowers.push({ x: this.rnd(30, this.w - 30), y: this.rnd(30, this.h - 30),
        r: this.rnd(9, 14), nectar: this.rnd(34, 70), pollen: this.rnd(10, 30),
        pollinated: 0, hue: this.rnd(270, 320), petals: 5 + Math.floor(this.rng() * 3) });
    }
    spawnFungus() {
      this.fungi.push({ x: this.rnd(30, this.w - 30), y: this.rnd(30, this.h - 30),
        r: this.rnd(7, 14), spore: this.rnd(18, 44), toxic: this.rng() < 0.22,
        caps: 1 + Math.floor(this.rng() * 3) });
    }
    spawnSeed() {
      this.seeds.push({ x: this.rnd(30, this.w - 30), y: this.rnd(30, this.h - 30),
        r: this.rnd(5, 8), amount: this.rnd(18, 40) });
    }
    spawnPrey(kind) {
      const k = kind || this.pick(PREY);
      this.prey = this.prey || [];
      this.prey.push({ kind: k, x: this.rnd(30, this.w - 30), y: this.rnd(30, this.h - 30),
        vx: this.rnd(-0.4, 0.4), vy: this.rnd(-0.4, 0.4), r: k.r,
        amount: k.food, age: 0, phase: this.rng() * 6.28 });
    }
    syncPredators() {
      this.predators = this.predators || [];
      const adults = this.creatures.reduce((n, c) => n + (c.alive && c.stage === 'adult' ? 1 : 0), 0);
      const want = Math.round(this.p.predatorRate * (8 + adults * 0.7));
      while (this.predators.length < want) {
        const k = this.pick(PREDATORS);
        this.predators.push({ kind: k, x: this.rnd(0, this.w), y: this.rnd(0, this.h),
          vx: 0, vy: 0, r: k.r, speed: k.speed * this.rnd(0.85, 1.15),
          sense: k.sense * this.rnd(0.85, 1.15), age: 0, kills: 0, rest: 0,
          anchor: null, phase: this.rng() * 6.28 });
      }
      while (this.predators.length > want) this.predators.pop();
    }

    light() { return this.p.dayNight ? 0.5 + 0.5 * Math.cos(this.tick / 520) : 1; }
    season() { return Math.sin(this.tick / this.p.seasonLength); }
    temp() { return this.p.temperature + 3.5 * this.season(); }

    // ---------- creatures ----------
    addCreature(genome, x, y, stage) {
      const rng = FB.mulberry(genome.bodySeed ^ this.nextId * 7919);
      const brain = new FB.Brain(this.S, genome, rng);
      const body = FB.deriveBody(genome, this.S);
      const c = {
        id: this.nextId++, genome, brain, body, rng,
        x: x == null ? this.rnd(80, this.w - 80) : x,
        y: y == null ? this.rnd(80, this.h - 80) : y,
        heading: this.rnd(0, 6.28), stage: stage || 'adult', stageAge: 0,
        energy: 210, reserve: 60, age: 0, alive: true, eaten: 0, children: 0, pollinated: 0,
        lastMate: -9999, mateReady: false, torpid: false,
        speed: 0, wing: this.rng() * 6.28, behaviour: 'hover', stuck: 0,
        birthTick: this.tick, drives: { fwd: 0, turn: 0, back: 0, escape: 0, feed: 0, dn: 0 },
      };
      this.creatures.push(c);
      this.births++;
      return c;
    }

    nearest(list, x, y, max) {
      let best = null, bd = max == null ? 1e9 : max;
      for (const it of list) { const d = Math.hypot(it.x - x, it.y - y); if (d < bd) { bd = d; best = it; } }
      return best ? { it: best, d: bd } : null;
    }

    gradient(c, items, range) {
      const d = 14 * c.body.antenna;
      const lx = c.x + Math.cos(c.heading - 0.6) * d, ly = c.y + Math.sin(c.heading - 0.6) * d;
      const rx = c.x + Math.cos(c.heading + 0.6) * d, ry = c.y + Math.sin(c.heading + 0.6) * d;
      let L = 0, R = 0;
      for (const it of items) {
        const dl = Math.hypot(it.x - lx, it.y - ly), dr = Math.hypot(it.x - rx, it.y - ry);
        if (dl < range) L += (1 - dl / range) ** 2;
        if (dr < range) R += (1 - dr / range) ** 2;
      }
      return [L, R];
    }

    senses(c) {
      const S = {}, b = c.body, fly = c.stage === 'adult';
      const food = this.flowers.concat(this.prey);
      const [foL, foR] = this.gradient(c, food, 300 * b.antenna);
      S.food_odor = { L: Math.min(60, foL * 34), R: Math.min(60, foR * 34) };
      const danger = this.predators.concat(this.webs, this.fungi.filter(f => f.toxic));
      const [daL, daR] = this.gradient(c, danger, 270 * b.antenna);
      S.danger_odor = { L: Math.min(52, daL * 32), R: Math.min(52, daR * 32) };
      const kin = this.creatures.filter(o => o.alive && o !== c && o.stage === 'adult');
      const [soL, soR] = this.gradient(c, kin, 190 * b.reach);
      S.social = { L: Math.min(42, soL * 28), R: Math.min(42, soR * 28) };

      let sugar = 0, bitter = 0, touch = 0;
      const reach = 13 * b.size;
      for (const f of this.flowers) if (f.nectar > 0 && Math.hypot(f.x - c.x, f.y - c.y) < f.r + reach) sugar += 66;
      for (const p of this.prey) if (Math.hypot(p.x - c.x, p.y - c.y) < p.r + reach) sugar += 44;
      for (const f of this.fungi) if (Math.hypot(f.x - c.x, f.y - c.y) < f.r + reach) { if (f.toxic) bitter += 78; else sugar += 20; }
      for (const pl of this.plants) if (Math.hypot(pl.x - c.x, pl.y - c.y) < pl.r) touch += 16;
      const m = 30;
      if (c.x < m || c.y < m || c.x > this.w - m || c.y > this.h - m) touch += 44;
      for (const o of kin) if (Math.hypot(o.x - c.x, o.y - c.y) < 24 * b.size) touch += 22;
      for (const w of this.webs) if (Math.hypot(w.x - c.x, w.y - c.y) < w.r) touch += 60;
      S.sugar = { L: sugar, R: sugar }; S.bitter = { L: bitter, R: bitter };
      S.touch = { L: touch, R: touch };
      const lt = 15 * this.light() * b.eye * (fly ? 1 : 0.4);
      S.light = { L: lt, R: lt };
      const t = this.temp();
      S.cold = { L: Math.max(0, (20 - t) * 6), R: Math.max(0, (20 - t) * 6) };
      S.heat = { L: Math.max(0, (t - 29) * 6), R: Math.max(0, (t - 29) * 6) };
      S.wind = { L: 5 + 11 * Math.abs(c.speed), R: 5 + 11 * Math.abs(c.speed) };
      return S;
    }

    // ---------- one creature ----------
    stepCreature(c) {
      c.age++; c.stageAge++;
      // insect development runs on temperature: warm speeds it up, cold stalls it
      const devRate = Math.max(0, Math.min(2.2, (this.temp() - 9) / 15));
      if (c.stage === 'egg') {
        c.energy -= 0.012; c.dev = (c.dev || 0) + devRate;
        if (c.dev > 90) { c.stage = 'larva'; c.stageAge = 0; c.dev = 0; c.energy = Math.max(c.energy, 160); }
        if (c.energy <= 0) this.kill(c, 'the egg did not hatch');
        return;                                   // the brain is not running yet
      }
      if (c.stage === 'pupa') {
        c.energy -= 0.04; c.dev = (c.dev || 0) + devRate;
        if (c.dev > 150) {
          c.stage = 'adult'; c.stageAge = 0; c.dev = 0;
          this.note(`#${c.id} emerged as an adult`, 'stage');
        }
        if (c.energy <= 0) this.kill(c, 'did not survive the pupa');
        return;
      }

      const B = c.brain, G = this.S.meta.groups, ms = this.p.brainMs;
      const rates = this.senses(c);
      let reward = 0, punish = 0;
      if (rates.sugar.L > 0) reward += 1;
      if (rates.bitter.L > 0) punish += 1.5;
      if (rates.social.L + rates.social.R > 8) reward += 0.4 * c.genome.socialGain;
      if (reward || punish) B.teach(reward, punish);
      for (let k = 0; k < ms; k++) { B.inject(rates); B.step(); }

      const win = ms + 12;
      const read = (ch) => {
        const grp = G[ch], gain = c.genome.outGain[ch] || 0;
        return { L: B.countRecent(grp.L, win) * gain, R: B.countRecent(grp.R, win) * gain };
      };
      const dn = G.DN_all ? { L: B.countRecent(G.DN_all.L, win), R: B.countRecent(G.DN_all.R, win) } : { L: 0, R: 0 };
      const fwd = read('fwd'), turn = read('turn'), back = read('back'),
            esc = read('escape'), feed = read('feed');
      const d = c.drives, gf = c.genome.outGain.fwd || 0;
      d.dn = dn.L + dn.R;
      d.fwd = 6 * fwd.L + 6 * fwd.R + 0.42 * d.dn * gf;
      d.turn = (turn.R - turn.L) * 2.5 + 0.10 * (dn.R - dn.L) * (c.genome.outGain.turn || 0);
      d.back = back.L + back.R;
      d.escape = esc.L + esc.R;
      d.feed = 0.6 * (feed.L + feed.R) + 0.012 * d.dn;

      const warm = this.temp() >= 12;            // a cold insect cannot fly
      const flying = c.stage === 'adult' && warm;
      const mob = flying ? 1 : 0.30;             // a larva crawls; so does a chilled adult
      const sizeF = 1 / (0.6 + 0.5 * c.body.size);
      let sp = (d.fwd * 0.55 - d.back * 0.5 + d.escape * 2.2) * sizeF * mob;
      // caught in a Spinewisp web
      let webbed = false;
      for (const wb of this.webs) if (Math.hypot(wb.x - c.x, wb.y - c.y) < wb.r) { webbed = true; wb.hold = (wb.hold || 0) + 1; }
      if (webbed) sp *= 0.12;
      c.speed = c.speed * 0.6 + Math.max(-1.2, Math.min(4.6, sp)) * 0.4;
      c.heading += Math.max(-0.5, Math.min(0.5, d.turn * 0.12 + (this.rng() - 0.5) * 0.03));
      c.x += Math.cos(c.heading) * c.speed; c.y += Math.sin(c.heading) * c.speed;
      c.wing += 0.5 + Math.abs(c.speed) * 0.7;
      if (c.x < 10) { c.x = 10; c.heading = Math.PI - c.heading; }
      if (c.x > this.w - 10) { c.x = this.w - 10; c.heading = Math.PI - c.heading; }
      if (c.y < 10) { c.y = 10; c.heading = -c.heading; }
      if (c.y > this.h - 10) { c.y = this.h - 10; c.heading = -c.heading; }

      // the behaviours named in the field guide, read off the brain's own drives
      c.behaviour = d.escape > 0.8 ? (d.fwd > 2 ? 'dive' : 'flee')
        : !flying ? 'crawl'
        : Math.abs(c.speed) < 0.35 ? (d.feed > 0.5 ? 'land' : 'hover')
        : Math.abs(d.turn) > 1.2 ? 'turn'
        : Math.abs(c.speed) > 2.2 ? 'dash' : 'hover';

      // ---------- feeding and pollination ----------
      const full = c.energy > 330;               // a full creature stops feeding
      if (d.feed > 0 && !full) {
        for (const f of this.flowers) {
          if (Math.hypot(f.x - c.x, f.y - c.y) < f.r + reachOf(c)) {
            if (f.nectar > 0) {
              const bite = Math.min(f.nectar, 1.5 * d.feed);
              f.nectar -= bite; c.energy += bite * 2.3; c.eaten += bite;
            }
            // its role in the web: it carries pollen on to the next flower
            if (f.pollen > 0 && !c.carrying) { c.carrying = 1; f.pollen -= 1; }
            else if (c.carrying && f.pollinated < 3 && this.rng() < 0.35) {
              f.pollinated++; c.carrying = 0; c.pollinated++; this.pollinations++;
            }
          }
        }
        for (let i = this.prey.length - 1; i >= 0; i--) {
          const p = this.prey[i];
          if (Math.hypot(p.x - c.x, p.y - c.y) < p.r + reachOf(c)) {
            c.energy += p.amount; c.eaten += p.amount; this.prey.splice(i, 1);
          }
        }
        if (!flying) for (const pl of this.plants) {
          if (pl.leaf > 0 && Math.hypot(pl.x - c.x, pl.y - c.y) < pl.r) {
            const bite = Math.min(pl.leaf, 0.9 * d.feed);
            pl.leaf -= bite; c.energy += bite * 2.6; c.eaten += bite;
          }
        }
        for (const f of this.fungi) {
          if (!f.toxic && f.spore > 0 && Math.hypot(f.x - c.x, f.y - c.y) < f.r + reachOf(c)) {
            const bite = Math.min(f.spore, 0.8 * d.feed);
            f.spore -= bite; c.energy += bite * 1.4; c.eaten += bite;
          }
        }
      }
      if (rates.bitter.L > 0) c.energy -= 2.4;

      // Energy budget. A real insect carries a fat body and drops into torpor
      // when there is nothing to find, so starvation is slow and survivable.
      const t = this.temp(), thermal = Math.abs(t - 24) * 0.03;
      const nothingAbout = (rates.food_odor.L + rates.food_odor.R) < 1.5 && rates.sugar.L === 0;
      c.torpid = c.energy < 90 && nothingAbout;
      const metabolic = c.torpid ? 0.3 : 1;
      c.energy -= ((flying ? 0.26 : 0.14) + 0.08 * Math.abs(c.speed) * c.body.size + thermal
                + B.spikes * 0.9e-4 + 0.002 * c.body.legs) * metabolic;
      B.spikes = 0;
      // surplus goes into the fat body; shortfall is drawn back out of it
      const cap = 160 * c.body.size;
      if (c.energy > 260 && c.reserve < cap) { const put = Math.min(c.energy - 260, cap - c.reserve, 1.2);
        c.energy -= put; c.reserve += put; }
      else if (c.energy < 110 && c.reserve > 0) { const take = Math.min(c.reserve, 1.6);
        c.reserve -= take; c.energy += take; }
      if (c.age % 140 === 0) B.rewire(c.rng, 8);

      // a well-fed larva pupates
      if (c.stage === 'larva' && c.energy > 260 && c.stageAge > 150) {
        c.stage = 'pupa'; c.stageAge = 0; c.speed = 0;
        this.note(`#${c.id} became a pupa`, 'stage');
      }
      if (c.energy <= 0 && c.reserve <= 0) this.kill(c, 'starved');
    }

    note(text, kind) {
      this.events.push({ t: this.tick, text, kind: kind || 'info' });
      if (this.events.length > 500) this.events.splice(0, this.events.length - 500);
    }
    kill(c, why) {
      if (!c.alive) return;
      c.alive = false; c.deathReason = why; c.deathTick = this.tick;
      this.corpses.push({ x: c.x, y: c.y, r: 7 * c.body.size, life: 520, hue: c.body.hue });
      this.deaths++;
      this.causes[why] = (this.causes[why] || 0) + 1;
      this.note(`#${c.id} died — ${why}`, 'death');
    }
    layEgg(c) {
      const g = FB.cloneGenome(c.genome);
      g.generation = c.genome.generation + 1;
      const log = FB.mutate(g, this.S, c.rng, this.p.mutationRate);
      FB.deriveBody(g, this.S);
      c.energy -= 120; c.children++;
      // eggs are laid on leaf cover where they are safer
      const leaf = this.nearest(this.plants, c.x, c.y, 260);
      const px = leaf ? leaf.it.x + this.rnd(-20, 20) : c.x + this.rnd(-24, 24);
      const py = leaf ? leaf.it.y + this.rnd(-20, 20) : c.y + this.rnd(-24, 24);
      const child = this.addCreature(g, px, py, 'egg');
      child.parent = c.id; child.mutationLog = log;
      this.note(`#${c.id} laid an egg — #${child.id}, generation ${g.generation + 1}`, 'birth');
      return child;
    }

    // ---------- the rest of the world ----------
    stepEnvironment() {
      this.tick++;
      const season = this.season(), bloom = this.p.bloom * (0.55 + 0.55 * (season + 1));
      if (this.rng() < bloom * 0.14) this.spawnFlower();
      if (this.rng() < bloom * 0.09) this.spawnFungus();
      if (this.rng() < bloom * 0.07) this.spawnSeed();
      // pollinated flowers set seed and raise the next bloom
      for (const f of this.flowers) {
        if (f.pollinated >= 2 && this.rng() < 0.004) {
          f.pollinated = 0;
          this.seeds.push({ x: f.x + this.rnd(-40, 40), y: f.y + this.rnd(-40, 40), r: 6, amount: 34 });
          if (this.rng() < 0.5) this.spawnFlower();
        }
        if (f.nectar < 70 && this.rng() < 0.08 + 0.06 * this.p.humidity) f.nectar += 1.4;
      }
      for (const f of this.fungi) if (f.spore < 44 && this.rng() < 0.04 + 0.05 * this.p.humidity) f.spore += 1.2;
      for (const pl of this.plants) if (pl.leaf < 160 && this.rng() < 0.25) pl.leaf += 1;
      this.flowers = this.flowers.filter(f => f.nectar > 0.4 || f.pollen > 0);
      this.fungi = this.fungi.filter(f => f.spore > 0.4);
      this.seeds = this.seeds.filter(s => s.amount > 0.4);
      if (this.flowers.length > 150) this.flowers.length = 150;
      if (this.fungi.length > 90) this.fungi.length = 90;

      // the six small species feed, breed and get eaten
      const wantPrey = Math.round(this.p.preyRate * 90);
      if (this.prey.length < wantPrey && this.rng() < 0.2) this.spawnPrey();
      for (const p of this.prey) {
        p.age++; p.phase += 0.1;
        const src = p.kind.eats === 'flower' ? this.flowers : p.kind.eats === 'fungus' ? this.fungi
          : p.kind.eats === 'seed' ? this.seeds : this.plants;
        const tgt = this.nearest(src, p.x, p.y, 300);
        if (tgt) {
          const a = Math.atan2(tgt.it.y - p.y, tgt.it.x - p.x);
          p.vx = p.vx * 0.9 + Math.cos(a) * p.kind.speed * 0.2;
          p.vy = p.vy * 0.9 + Math.sin(a) * p.kind.speed * 0.2;
          if (tgt.d < 14) {
            if (p.kind.eats === 'seed' && tgt.it.amount) tgt.it.amount -= 0.05;
            if (p.kind.eats === 'fungus' && tgt.it.spore) tgt.it.spore -= 0.04;
            if (p.kind.eats === 'flower' && tgt.it.pollen) tgt.it.pollen -= 0.02;
            if (p.kind.eats === 'leaf' && tgt.it.leaf) tgt.it.leaf -= 0.03;
          }
        } else if (this.rng() < 0.05) { p.vx += this.rnd(-.3, .3); p.vy += this.rnd(-.3, .3); }
        const sp = Math.hypot(p.vx, p.vy), lim = p.kind.speed;
        if (sp > lim) { p.vx *= lim / sp; p.vy *= lim / sp; }
        p.x = Math.max(8, Math.min(this.w - 8, p.x + p.vx));
        p.y = Math.max(8, Math.min(this.h - 8, p.y + p.vy));
      }

      // a body breaks down and the fungi grow where it fell
      for (let i = this.corpses.length - 1; i >= 0; i--) {
        const b = this.corpses[i]; b.life--;
        if (b.life <= 0) {
          this.fungi.push({ x: b.x + this.rnd(-14, 14), y: b.y + this.rnd(-14, 14),
            r: this.rnd(8, 13), spore: this.rnd(30, 52), toxic: this.rng() < 0.12,
            caps: 1 + Math.floor(this.rng() * 3) });
          this.corpses.splice(i, 1);
        }
      }
      this.syncPredators();
      for (const w of this.webs) w.life--;
      this.webs = this.webs.filter(w => w.life > 0);

      for (const p of this.predators) {
        p.age++; p.phase += 0.08;
        if (p.rest > 0) p.rest--;
        const k = p.kind;
        let target = null, bd = p.sense;
        if (p.rest === 0) for (const c of this.creatures) {
          if (!c.alive) continue;
          // each predator wants what the guide says it wants
          const wants = k.style === 'net' ? (c.stage === 'pupa' || c.stage === 'adult')
            : k.style === 'drain' ? (c.stage === 'larva' || c.stage === 'adult')
            : k.style === 'ambush' ? (c.stage === 'larva' || c.stage === 'adult')
            : c.stage === 'adult';
          if (!wants) continue;
          const d = Math.hypot(c.x - p.x, c.y - p.y);
          const vis = p.sense * (0.4 + 0.6 * Math.min(1, Math.abs(c.speed) / 2));
          if (d < bd && d < vis) { bd = d; target = c; }
        }
        if (k.style === 'ambush') {
          // sits camouflaged and strikes only when something comes close
          if (!target || bd > 90) { p.vx *= 0.8; p.vy *= 0.8; }
          else { const a = Math.atan2(target.y - p.y, target.x - p.x);
                 p.vx = Math.cos(a) * p.speed; p.vy = Math.sin(a) * p.speed; }
        } else if (k.style === 'net') {
          // drifts and spins traps rather than chasing
          if (this.rng() < 0.03) { p.vx += this.rnd(-.4, .4); p.vy += this.rnd(-.4, .4); }
          if (this.rng() < 0.012 && this.webs.length < 26)
            this.webs.push({ x: p.x, y: p.y, r: this.rnd(26, 46), life: 900, hold: 0 });
        } else if (k.style === 'drain') {
          if (target) { const a = Math.atan2(target.y - p.y, target.x - p.x);
            p.vx = p.vx * 0.9 + Math.cos(a) * p.speed * 0.3;
            p.vy = p.vy * 0.9 + Math.sin(a) * p.speed * 0.3; }
          else { p.vx = p.vx * 0.95 + Math.cos(p.phase) * 0.12; p.vy = p.vy * 0.95 + Math.sin(p.phase * 1.3) * 0.12; }
        } else {
          if (target) { const a = Math.atan2(target.y - p.y, target.x - p.x);
            p.vx = p.vx * 0.78 + Math.cos(a) * p.speed * 0.5;
            p.vy = p.vy * 0.78 + Math.sin(a) * p.speed * 0.5; }
          else if (this.rng() < 0.05) { p.vx += this.rnd(-.6, .6); p.vy += this.rnd(-.6, .6); }
        }
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > p.speed) { p.vx *= p.speed / sp; p.vy *= p.speed / sp; }
        p.x += p.vx; p.y += p.vy;
        if (p.x < 6 || p.x > this.w - 6) p.vx *= -1;
        if (p.y < 6 || p.y > this.h - 6) p.vy *= -1;
        p.x = Math.max(6, Math.min(this.w - 6, p.x)); p.y = Math.max(6, Math.min(this.h - 6, p.y));
        p.heading = Math.atan2(p.vy, p.vx);
        for (const c of this.creatures) {
          if (!c.alive || Math.hypot(c.x - p.x, c.y - p.y) > p.r + 11 * c.body.size) continue;
          if (k.style === 'drain') {
            c.energy -= 2.6;
            if (c.energy <= 0) { this.kill(c, `drained by a ${k.name}`); p.kills++; p.rest = 160; }
          } else {
            this.kill(c, `taken by a ${k.name}`); p.kills++; p.rest = k.style === 'ambush' ? 320 : 240;
          }
        }
      }
      if (this.p.predatorEvolve) for (const p of this.predators) if (p.age % 700 === 0) {
        const k = p.kills; p.kills = 0;
        p.speed = Math.max(0.5, Math.min(3, p.speed * (k > 0 ? 1.06 : 0.97)));
        p.sense = Math.max(80, Math.min(380, p.sense * (k > 0 ? 1.04 : 0.98)));
      }
    }

    // Two adults that meet while both are ready make an egg together, and the
    // child's genome is drawn from both. Recombination is what lets a useful
    // change from one family line meet a useful change from another.
    mate(a, b) {
      const g = FB.crossover(a.genome, b.genome, this.S, a.rng);
      const log = FB.mutate(g, this.S, a.rng, this.p.mutationRate);
      FB.deriveBody(g, this.S);
      a.energy -= 80; b.energy -= 80;
      a.lastMate = b.lastMate = this.tick;
      a.children++; b.children++;
      this.matings++;
      const leaf = this.nearest(this.plants, a.x, a.y, 300);
      const px = leaf ? leaf.it.x + this.rnd(-22, 22) : a.x + this.rnd(-24, 24);
      const py = leaf ? leaf.it.y + this.rnd(-22, 22) : a.y + this.rnd(-24, 24);
      const child = this.addCreature(g, px, py, 'egg');
      child.parent = a.id; child.parentB = b.id; child.mutationLog = log;
      this.note(`#${a.id} and #${b.id} mated — egg #${child.id}, generation ${g.generation + 1}`, 'birth');
      return child;
    }

    endOfTick() {
      let nLive = 0; for (const c of this.creatures) if (c.alive) nLive++;
      const ready = [];
      for (const c of this.creatures) {
        if (!c.alive) continue;
        c.mateReady = c.stage === 'adult' && c.energy > 250 && c.stageAge > 170
                   && this.tick - c.lastMate > 200;
        if (c.mateReady) ready.push(c);
      }
      if (nLive < this.p.maxPop) {
        for (let i = 0; i < ready.length; i++) {
          const a = ready[i]; if (!a.mateReady || nLive >= this.p.maxPop) continue;
          for (let j = i + 1; j < ready.length; j++) {
            const b = ready[j]; if (!b.mateReady) continue;
            if (Math.hypot(a.x - b.x, a.y - b.y) < 46 * Math.max(a.body.size, b.body.size)) {
              this.mate(a, b); a.mateReady = b.mateReady = false; nLive++; break;
            }
          }
        }
        // a creature that has been ready a long time and found nobody lays alone
        for (const c of ready) {
          if (c.mateReady && nLive < this.p.maxPop && this.tick - c.lastMate > 1400 && c.energy > 330) {
            this.layEgg(c); c.lastMate = this.tick; nLive++;
          }
        }
      }
      for (const c of this.creatures) {
        if (!c.alive) continue;
        if (c.age > 11000) this.kill(c, 'old age');
      }
      if (this.creatures.length > 500) {
        const live = this.creatures.filter(c => c.alive);
        this.creatures = live.concat(this.creatures.filter(c => !c.alive).slice(-60));
      }
      if (this.tick % 20 === 0) {
        const alive = this.alive();
        const byStage = {}; for (const s of STAGES) byStage[s] = 0;
        for (const c of alive) byStage[c.stage]++;
        this.history.push({
          t: this.tick, alive: alive.length,
          gen: alive.length ? Math.max(...alive.map(c => c.genome.generation)) : 0,
          energy: alive.length ? alive.reduce((s, c) => s + c.energy, 0) / alive.length : 0,
          flowers: this.flowers.length, prey: this.prey.length,
          pollinated: this.pollinations, matings: this.matings, stages: byStage,
          legs: alive.length ? alive.reduce((s, c) => s + c.body.legs, 0) / alive.length : 0,
          antenna: alive.length ? alive.reduce((s, c) => s + c.body.antenna, 0) / alive.length : 0,
          crown: alive.length ? alive.reduce((s, c) => s + c.body.crown, 0) / alive.length : 0,
        });
        if (this.history.length > 900) this.history.shift();
      }
    }

    step() {
      this.stepEnvironment();
      for (const c of this.creatures) if (c.alive) this.stepCreature(c);
      this.endOfTick();
    }

    // Spread one tick's work over several frames so the picture never stalls.
    stepSlice(budgetMs) {
      const t0 = performance.now();
      if (!this.slice) { this.stepEnvironment(); this.slice = this.creatures.filter(c => c.alive); this.sliceAt = 0; }
      while (this.sliceAt < this.slice.length) {
        const c = this.slice[this.sliceAt++];
        if (c.alive) this.stepCreature(c);
        if (performance.now() - t0 > budgetMs) return false;
      }
      this.endOfTick();
      this.slice = null;
      return true;
    }
    alive() { return this.creatures.filter(c => c.alive); }
    adults() { return this.creatures.filter(c => c.alive && c.stage === 'adult'); }
  }
  function reachOf(c) { return 14 * c.body.size; }

  root.FlyWorld = { World, DEFAULTS, PREY, PREDATORS, STAGES };
})(typeof self !== 'undefined' ? self : globalThis);
