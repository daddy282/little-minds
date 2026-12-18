// The Naturalist: a resident observer that watches the colony and writes down
// what is happening in plain words. It reads the same numbers the simulation
// produces and never invents one; where it cannot tell, it says so.
(function (root) {
  'use strict';

  const pct = (a, b) => (b === 0 ? 0 : Math.round((a / b - 1) * 100));
  const plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;

  class Naturalist {
    constructor(world, S) {
      this.W = world; this.S = S;
      this.dispatches = [];
      this.founder = null;
      this.lastTick = 0;
      this.lastPollin = 0;
      this.seen = new Set();
    }

    // average of a measurement across the living colony
    avg(list, f) { return list.length ? list.reduce((s, c) => s + f(c), 0) / list.length : 0; }

    snapshot() {
      const W = this.W, live = W.alive();
      const adults = live.filter(c => c.stage === 'adult');
      const s = {
        t: W.tick, alive: live.length, adults: adults.length,
        gen: live.length ? Math.max(...live.map(c => c.genome.generation)) : 0,
        legs: this.avg(live, c => c.body.legs),
        antenna: this.avg(live, c => c.body.antenna),
        eye: this.avg(live, c => c.body.eye),
        size: this.avg(live, c => c.body.size),
        crown: this.avg(live, c => c.body.crown),
        learn: this.avg(live, c => c.genome.learnRate),
        social: this.avg(live, c => c.genome.socialGain),
        smell: this.avg(live, c => c.genome.inGain.food_odor),
        fear: this.avg(live, c => c.genome.inGain.danger_odor),
        speedGain: this.avg(live, c => c.genome.outGain.fwd),
        added: this.avg(live, c => c.genome.added.length),
        grown: this.avg(live, c => c.genome.extraNeurons),
        pollinations: W.pollinations,
        flowers: W.flowers.length, prey: W.prey.length,
      };
      if (!this.founder && live.length) this.founder = { ...s };
      return s;
    }

    // which grafted modules are carrying the colony's thinking
    moduleUse() {
      const W = this.W, adults = W.adults();
      if (!adults.length) return null;
      const names = this.S.gmeta.bridge_classes.map(c => c.name);
      const out = {};
      names.forEach((n, i) => { out[n] = this.avg(adults, c => c.genome.bridge[i]); });
      return out;
    }

    leadingLineage() {
      const by = new Map();
      for (const c of this.W.creatures) {
        const k = c.genome.lineage;
        const e = by.get(k) || { n: 0, alive: 0, kids: 0 };
        e.n++; if (c.alive) e.alive++; e.kids += c.children;
        by.set(k, e);
      }
      let best = null;
      for (const [k, e] of by) if (!best || e.alive > best.e.alive || (e.alive === best.e.alive && e.kids > best.e.kids)) best = { k, e };
      return best ? { lineage: best.k, ...best.e, families: by.size } : null;
    }

    topCause() {
      const c = this.W.causes, k = Object.keys(c);
      if (!k.length) return null;
      k.sort((a, b) => c[b] - c[a]);
      return { why: k[0], n: c[k[0]], total: k.reduce((s, x) => s + c[x], 0) };
    }

    // ---------- the live reading ----------
    reading() {
      const W = this.W, s = this.snapshot(), f = this.founder;
      const live = W.alive();
      if (!live.length) {
        return { headline: 'The colony has died out.',
          lines: [`It lasted ${W.tick.toLocaleString()} ticks and reached generation ${s.gen + 1}.`,
                  'Add a creature to begin again, or soften the world first — fewer predators, more bloom.'] };
      }
      const stages = { egg: 0, larva: 0, pupa: 0, adult: 0 };
      for (const c of live) stages[c.stage]++;
      const lines = [];

      lines.push(`${plural(live.length, 'creature')} alive: ${stages.egg} eggs, ${stages.larva} larvae, ` +
                 `${stages.pupa} pupae, ${stages.adult} adults. The oldest line has reached generation ${s.gen + 1}.`);

      const cause = this.topCause();
      if (cause) {
        const share = Math.round(cause.n / cause.total * 100);
        lines.push(`Most deaths so far — ${share}% of ${cause.total} — came the same way: ${cause.why}.`);
      }

      // what has actually changed since the founders
      if (f && s.gen > 0) {
        const moved = [];
        const check = (key, label, up, down) => {
          const d = pct(s[key], f[key]);
          if (Math.abs(d) >= 12) moved.push(`${label} ${d > 0 ? up : down} by ${Math.abs(d)}%`);
        };
        check('smell', 'their sense of smell has', 'sharpened', 'dulled');
        check('fear', 'their nose for danger has', 'sharpened', 'dulled');
        check('antenna', 'their antennae have', 'lengthened', 'shortened');
        check('eye', 'their eyes have', 'grown', 'shrunk');
        check('speedGain', 'their drive to fly has', 'risen', 'fallen');
        check('social', 'their pull toward each other has', 'strengthened', 'weakened');
        check('crown', 'the grafted brain is wired in', 'more strongly', 'more loosely');
        if (moved.length) lines.push('Since the founders, ' + moved.slice(0, 3).join(', ') + '.');
        else lines.push('Nothing about them has drifted far from the founders yet.');
      } else {
        lines.push('These are still the founding creatures; nothing has been inherited yet.');
      }

      if (s.added > 1 || s.grown > 0.2) {
        lines.push(`On average each one now carries ${Math.round(s.added)} connections its ancestors did not have` +
          (s.grown > 0.2 ? `, and ${s.grown.toFixed(1)} neurons grown from nothing.` : '.'));
      }

      const rate = (W.pollinations - this.lastPollin);
      lines.push(`They have pollinated ${W.pollinations.toLocaleString()} flowers. ` +
        (W.flowers.length > 120 ? 'The habitat is flowering heavily.'
         : W.flowers.length < 50 ? 'The habitat is running thin on flowers.'
         : 'The habitat is holding steady.'));

      const lin = this.leadingLineage();
      if (lin && lin.families > 1) {
        lines.push(`${plural(lin.families, 'family line')} have appeared; the strongest has ${lin.alive} alive ` +
          `and ${plural(lin.kids, 'egg')} laid between them.`);
      }

      const headline = stages.adult === 0 ? 'No adults are flying right now.'
        : s.gen === 0 ? 'The founders are settling in.'
        : live.length > (f ? f.alive : 6) ? 'The colony is growing.'
        : live.length < 4 ? 'The colony is in trouble.'
        : 'The colony is holding on.';
      return { headline, lines };
    }

    // ---------- dispatches, written as things happen ----------
    tick() {
      const W = this.W;
      if (W.tick - this.lastTick < 400) return;
      this.lastTick = W.tick;
      const s = this.snapshot(), f = this.founder;
      const live = W.alive();
      if (!live.length) return;
      const out = [];

      if (s.gen > 0 && !this.seen.has('gen' + s.gen)) {
        this.seen.add('gen' + s.gen);
        out.push(`Generation ${s.gen + 1} is flying. Each of them inherited a brain that was copied and then ` +
                 `changed — some synapses retuned, some connections new, sometimes a neuron that had no ancestor.`);
      }
      const mods = this.moduleUse();
      if (mods && f) {
        const names = Object.keys(mods);
        let big = null, small = null;
        for (const n of names) {
          const base = this.baseGains ? this.baseGains[n] : null;
          if (!base) continue;
          const d = mods[n] / base;
          if (d > 1.5 && (!big || d > big.d)) big = { n, d };
          if (d < 0.5 && (!small || d < small.d)) small = { n, d };
        }
        if (big) out.push(`They are leaning harder on one borrowed pathway: ${pretty(big.n)}, now ` +
          `${big.d.toFixed(1)} times as strong as it started. Whatever that route does for them, selection is keeping it.`);
        if (small) out.push(`One borrowed pathway is fading: ${pretty(small.n)} has dropped to ` +
          `${Math.round(small.d * 100)}% of its original strength. The colony is doing without it.`);
      }
      const cause = this.topCause();
      if (cause && cause.n >= 4 && !this.seen.has('cause' + cause.why)) {
        this.seen.add('cause' + cause.why);
        out.push(`A pattern in the deaths: ${cause.why} has now taken ${cause.n}. ` +
          `If that keeps up, whatever survives it will be what the next generation is built from.`);
      }
      const poll = W.pollinations - this.lastPollin;
      this.lastPollin = W.pollinations;
      if (poll > 30) out.push(`${poll} flowers pollinated since the last note. The creatures are feeding the habitat ` +
        `that feeds them, which is the role the field guide gives them.`);

      for (const text of out) this.dispatches.push({ t: W.tick, text });
      if (this.dispatches.length > 60) this.dispatches.splice(0, this.dispatches.length - 60);
    }
  }
  function pretty(n) { return n.replace(/_/g, ' ').replace(/\bfly\b/, 'fly').replace(/\bDN\b/, 'descending neurons'); }

  root.Naturalist = Naturalist;
})(typeof self !== 'undefined' ? self : globalThis);
