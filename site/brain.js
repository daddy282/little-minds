// A creature brain: the whole FlyWire adult fly connectome, plus grafted modules
// generated from published measurements of human, mouse, octopus, crow, dog and
// dolphin brains, joined by bridge connections that evolution is free to retune.
//
// Leaky integrate-and-fire parameters follow Shiu et al. 2024 (Nature), the
// published whole-fly-brain model. Two additions are needed to make the full
// brain usable inside a living creature and are marked below: spike-frequency
// adaptation, and slow (NMDA-like) synapses for the working-memory module.
(function (root) {
  'use strict';

  const DT = 1.0;
  const T_MBR = 20, T_SYN = 5, T_SLOW = 100;
  const V_TH = 7.0;
  const W_SYN = 0.275;
  const REFRAC = 2, DELAY = 2;
  const EM = Math.exp(-DT / T_MBR), ES = Math.exp(-DT / T_SYN), EL = Math.exp(-DT / T_SLOW);
  const CQ = T_SYN / (T_SYN - T_MBR), CL = T_SLOW / (T_SLOW - T_MBR);
  const CG = CQ * (ES - EM), CGL = CL * (EL - EM);
  let ADAPT = 4.0, T_ADAPT = 120;            // addition 1: adaptation
  let EA = Math.exp(-DT / T_ADAPT);
  const EXTRA = 128;

  const LUT = 4096, EMK = new Float64Array(LUT), ESK = new Float64Array(LUT),
        ELK = new Float64Array(LUT), EAK = new Float64Array(LUT);
  function buildLUT() {
    for (let k = 0; k < LUT; k++) {
      EMK[k] = Math.pow(EM, k); ESK[k] = Math.pow(ES, k);
      ELK[k] = Math.pow(EL, k); EAK[k] = Math.pow(EA, k);
    }
  }
  buildLUT();

  const CHANNELS_IN = ['sugar', 'bitter', 'water', 'food_odor', 'danger_odor',
                       'touch', 'light', 'social', 'cold', 'heat', 'wind'];
  const CHANNELS_OUT = ['fwd', 'turn', 'back', 'escape', 'feed'];

  // ---------- decoding ----------
  function readVarints(bytes, start, count, out) {
    let p = start;
    for (let i = 0; i < count; i++) {
      let b = bytes[p++], v = b & 0x7f;
      if (b & 0x80) { b = bytes[p++]; v |= (b & 0x7f) << 7; if (b & 0x80) { b = bytes[p++]; v |= b << 14; } }
      out[i] = v;
    }
    return p;
  }

  function decode(flyRaw, graftRaw, meta, gmeta) {
    const hdr = new Uint32Array(flyRaw.buffer, flyRaw.byteOffset, 5);
    const NFLY = hdr[0], M = hdr[1];
    const counts = new Uint32Array(NFLY);
    let p = readVarints(flyRaw, 20, NFLY, counts);
    const post = new Uint32Array(M);
    p = readVarints(flyRaw, p, M, post);
    const zz = new Uint32Array(M);
    readVarints(flyRaw, p, M, zz);
    const off = new Uint32Array(NFLY + 1);
    for (let i = 0; i < NFLY; i++) off[i + 1] = off[i] + counts[i];
    for (let i = 0; i < NFLY; i++) {
      let prev = 0;
      for (let c = off[i]; c < off[i + 1]; c++) { prev += post[c]; post[c] = prev; }
    }
    const w = new Int16Array(M);
    for (let c = 0; c < M; c++) { const z = zz[c]; w[c] = (z & 1) ? -((z + 1) >> 1) : (z >> 1); }

    // graft + bridge CSR over the combined index space
    const gh = new Uint32Array(graftRaw.buffer, graftRaw.byteOffset, 2);
    const TOT = gh[0], GM = gh[1];
    let o = 8;
    const goff = new Uint32Array(graftRaw.buffer.slice(graftRaw.byteOffset + o, graftRaw.byteOffset + o + (TOT + 1) * 4)); o += (TOT + 1) * 4;
    const gpost = new Uint32Array(graftRaw.buffer.slice(graftRaw.byteOffset + o, graftRaw.byteOffset + o + GM * 4)); o += GM * 4;
    const gw = new Int16Array(graftRaw.buffer.slice(graftRaw.byteOffset + o, graftRaw.byteOffset + o + GM * 2)); o += GM * 2;
    const gcls = new Uint8Array(graftRaw.buffer.slice(graftRaw.byteOffset + o, graftRaw.byteOffset + o + GM));

    return build(NFLY, M, off, post, w, TOT, GM, goff, gpost, gw, gcls, meta, gmeta);
  }

  function build(NFLY, M, off, post, w, TOT, GM, goff, gpost, gw, gcls, meta, gmeta) {
    const G = meta.groups;
    const isMBON = new Uint8Array(TOT); for (const i of G.MBON) isMBON[i] = 1;
    const kcList = G.KC;
    const kcPlStart = new Int32Array(NFLY).fill(-1), kcPlLen = new Uint16Array(NFLY);
    const plConn = [], plPost = [];
    for (const k of kcList) {
      kcPlStart[k] = plConn.length;
      for (let c = off[k]; c < off[k + 1]; c++) if (isMBON[post[c]]) { plConn.push(c); plPost.push(post[c]); }
      kcPlLen[k] = plConn.length - kcPlStart[k];
    }
    const isDAN = new Uint8Array(TOT);
    for (const i of G.PAM) isDAN[i] = 1; for (const i of G.PPL1) isDAN[i] = 1;
    const danTargets = new Map();
    for (const d of [...G.PAM, ...G.PPL1]) {
      const t = [];
      for (let c = off[d]; c < off[d + 1]; c++) if (isMBON[post[c]]) t.push(post[c]);
      if (t.length) danTargets.set(d, Int32Array.from(t));
    }
    const isKC = new Uint8Array(NFLY); for (const k of kcList) isKC[k] = 1;

    // graft plastic edges -> slot table
    const gSlot = new Int32Array(GM).fill(-1);
    const gKind = [];                       // 0 = vl_out (reward LTP), 1 = ctx_rec (Hebbian)
    let slot = 0;
    for (const [name, list] of Object.entries(gmeta.plastic || {})) {
      const kind = name === 'vl_out' ? 0 : 1;
      for (const e of list) { gSlot[e] = slot++; gKind.push(kind); }
    }
    const slow = new Uint8Array(TOT);
    for (let i = 0; i < gmeta.slow.length; i++) if (gmeta.slow[i]) slow[NFLY + i] = 1;

    const pops = {};
    for (const [k, v] of Object.entries(gmeta.pops)) pops[k] = v.map(x => x + NFLY);

    return { NFLY, M, off, post, w, TOT, GM, goff, gpost, gw, gcls, slow,
      meta, gmeta, pops, isKC, isDAN, danTargets, isMBON,
      kcPlStart, kcPlLen, plConn: Int32Array.from(plConn), plPost: Int32Array.from(plPost),
      gSlot, gKind: Uint8Array.from(gKind), nGraftPlastic: slot,
      nClasses: gmeta.bridge_classes.length,
      vlOut: new Set(pops['octopus_vl.out'] || []) };
  }

  // ---------- genome ----------
  function newGenome(S, rng) {
    const g = {
      inGain: {}, outGain: {},
      bridge: new Float32Array(S.nClasses).fill(1),   // per bridge class
      learnRate: 0.02, vlRate: 0.02, ctxRate: 0.004,
      rewardGain: 1, punishGain: 1, socialGain: 1,
      synScale: new Map(), gSynScale: new Map(), neuronGain: new Map(),
      added: [], extraNeurons: 0, generation: 0,
      lineage: Math.floor(rng() * 1e9), bodySeed: Math.floor(rng() * 1e9),
      body: { size: 1, legs: 6, antenna: 1, reach: 1, hue: rng() * 360 },
    };
    for (const c of CHANNELS_IN) g.inGain[c] = 1;
    for (const c of CHANNELS_OUT) g.outGain[c] = 1;
    return g;
  }

  function cloneGenome(g) {
    return { inGain: { ...g.inGain }, outGain: { ...g.outGain },
      bridge: Float32Array.from(g.bridge),
      learnRate: g.learnRate, vlRate: g.vlRate, ctxRate: g.ctxRate,
      rewardGain: g.rewardGain, punishGain: g.punishGain, socialGain: g.socialGain,
      synScale: new Map(g.synScale), gSynScale: new Map(g.gSynScale),
      neuronGain: new Map(g.neuronGain),
      added: g.added.map(a => a.slice()), extraNeurons: g.extraNeurons,
      generation: g.generation, lineage: g.lineage, bodySeed: g.bodySeed,
      body: { ...g.body } };
  }

  // Two parents make a child: every part of the genome is drawn from one side
  // or the other, and the synapse changes and grown neurons are inherited as a
  // mixture. This is what sex buys over cloning — useful changes that arose in
  // different lines can end up in the same creature.
  function crossover(a, b, S, rng) {
    const pick = () => (rng() < 0.5 ? a : b);
    const g = cloneGenome(pick());
    for (const c of CHANNELS_IN) g.inGain[c] = pick().inGain[c];
    for (const c of CHANNELS_OUT) g.outGain[c] = pick().outGain[c];
    // bridges cross over in blocks, the way real chromosomes do
    const cut = Math.floor(rng() * a.bridge.length);
    const first = rng() < 0.5 ? a : b, second = first === a ? b : a;
    for (let i = 0; i < g.bridge.length; i++) g.bridge[i] = (i < cut ? first : second).bridge[i];
    g.learnRate = pick().learnRate; g.vlRate = pick().vlRate; g.ctxRate = pick().ctxRate;
    g.rewardGain = pick().rewardGain; g.punishGain = pick().punishGain;
    g.socialGain = pick().socialGain;
    g.body = { ...pick().body };
    g.body.hue = (a.body.hue + b.body.hue) / 2 + (rng() * 2 - 1) * 12;
    // synapse changes: each parent's set is inherited with even odds
    g.synScale = new Map(); g.gSynScale = new Map();
    for (const [m, src] of [[g.synScale, 'synScale'], [g.gSynScale, 'gSynScale']]) {
      for (const [k, v] of a[src]) if (rng() < 0.5) m.set(k, v);
      for (const [k, v] of b[src]) if (rng() < 0.5) m.set(k, v);
    }
    g.neuronGain = new Map();
    for (const [k, v] of a.neuronGain) if (rng() < 0.5) g.neuronGain.set(k, v);
    for (const [k, v] of b.neuronGain) if (rng() < 0.5) g.neuronGain.set(k, v);
    // grown connections: a slice from each parent
    const ca = Math.floor(rng() * (a.added.length + 1)), cb = Math.floor(rng() * (b.added.length + 1));
    g.added = a.added.slice(0, ca).concat(b.added.slice(cb)).map(x => x.slice());
    g.extraNeurons = Math.max(a.extraNeurons, b.extraNeurons);
    if (g.added.length > 5000) g.added.splice(0, g.added.length - 5000);
    g.generation = Math.max(a.generation, b.generation) + 1;
    g.lineage = rng() < 0.5 ? a.lineage : b.lineage;
    g.bodySeed = Math.floor(rng() * 1e9);
    g.parents = [a.lineage, b.lineage];
    return g;
  }

  // Mutation touches wiring, gains, learning rates and the body plan. The body
  // is then re-derived from the brain, so brain changes reshape the creature.
  function mutate(g, S, rng, rate) {
    const r = rate == null ? 1 : rate, log = [];
    const jit = (x, s) => Math.max(0, x * Math.exp((rng() * 2 - 1) * s * r));
    for (const c in g.inGain) if (rng() < 0.25) { const o = g.inGain[c]; g.inGain[c] = jit(o, 0.3); log.push(`sense ${c} ${o.toFixed(2)}->${g.inGain[c].toFixed(2)}`); }
    for (const c in g.outGain) if (rng() < 0.25) { const o = g.outGain[c]; g.outGain[c] = jit(o, 0.3); log.push(`muscle ${c} ${o.toFixed(2)}->${g.outGain[c].toFixed(2)}`); }
    for (let i = 0; i < g.bridge.length; i++) if (rng() < 0.30) {
      const o = g.bridge[i];
      g.bridge[i] = rng() < 0.04 ? 0 : jit(o || 0.05, 0.5);
      log.push(`bridge ${S.gmeta.bridge_classes[i].name} ${o.toFixed(2)}->${g.bridge[i].toFixed(2)}`);
    }
    if (rng() < 0.3) g.learnRate = jit(g.learnRate, 0.3);
    if (rng() < 0.3) g.vlRate = jit(g.vlRate, 0.3);
    if (rng() < 0.3) g.ctxRate = jit(g.ctxRate, 0.3);
    if (rng() < 0.2) g.rewardGain = jit(g.rewardGain, 0.3);
    if (rng() < 0.2) g.punishGain = jit(g.punishGain, 0.3);
    if (rng() < 0.2) g.socialGain = jit(g.socialGain, 0.3);

    let nf = 0;
    for (let i = 0; i < Math.round(250 * r); i++) {
      const c = Math.floor(rng() * S.M);
      const cur = g.synScale.has(c) ? g.synScale.get(c) : 1;
      const v = rng() < 0.05 ? 0 : jit(cur, 0.6);
      if (Math.abs(v - 1) < 0.02) g.synScale.delete(c); else { g.synScale.set(c, v); nf++; }
    }
    let ng = 0;
    for (let i = 0; i < Math.round(250 * r); i++) {
      const c = Math.floor(rng() * S.GM);
      const cur = g.gSynScale.has(c) ? g.gSynScale.get(c) : 1;
      const v = rng() < 0.05 ? 0 : jit(cur, 0.6);
      if (Math.abs(v - 1) < 0.02) g.gSynScale.delete(c); else { g.gSynScale.set(c, v); ng++; }
    }
    if (nf || ng) log.push(`${nf} fly synapses, ${ng} graft synapses retuned`);

    let nn = 0;
    for (let i = 0; i < Math.round(20 * r); i++) {
      const n = Math.floor(rng() * S.TOT);
      const cur = g.neuronGain.has(n) ? g.neuronGain.get(n) : 1;
      const v = rng() < 0.03 ? 0 : jit(cur, 0.4);
      if (Math.abs(v - 1) < 0.02) g.neuronGain.delete(n); else { g.neuronGain.set(n, v); nn++; }
    }
    if (nn) log.push(`${nn} neurons re-weighted`);

    const Gr = S.meta.groups;
    const pickIn = () => { const ch = CHANNELS_IN[Math.floor(rng() * CHANNELS_IN.length)]; const grp = Gr[ch]; if (!grp) return Math.floor(rng() * S.NFLY); const a = rng() < 0.5 ? grp.L : grp.R; return a.length ? a[Math.floor(rng() * a.length)] : Math.floor(rng() * S.NFLY); };
    const pickOut = () => { const ch = CHANNELS_OUT[Math.floor(rng() * CHANNELS_OUT.length)]; const grp = Gr[ch]; const a = rng() < 0.5 ? grp.L : grp.R; return a.length ? a[Math.floor(rng() * a.length)] : Math.floor(rng() * S.NFLY); };
    const total = S.TOT + g.extraNeurons;
    const nNew = rng() < 0.6 ? Math.round((1 + rng() * 8) * r) : 0;
    for (let i = 0; i < nNew; i++) {
      let pre, post; const kind = rng();
      if (kind < 0.3) { pre = pickIn(); post = Math.floor(rng() * total); }
      else if (kind < 0.6) { pre = Math.floor(rng() * total); post = pickOut(); }
      else { pre = Math.floor(rng() * total); post = Math.floor(rng() * total); }
      g.added.push([pre, post, Math.round((rng() * 2 - 1) * 40)]);
    }
    if (nNew) log.push(`${nNew} new connections grown`);
    if (g.extraNeurons < EXTRA && rng() < 0.10 * r) {
      const n = S.TOT + g.extraNeurons++;
      const ins = 1 + Math.floor(rng() * 5), outs = 1 + Math.floor(rng() * 4);
      for (let i = 0; i < ins; i++) g.added.push([rng() < 0.5 ? pickIn() : Math.floor(rng() * total), n, Math.round(10 + rng() * 40)]);
      for (let i = 0; i < outs; i++) g.added.push([n, rng() < 0.5 ? pickOut() : Math.floor(rng() * total), Math.round((rng() * 2 - 1) * 60)]);
      log.push(`a new neuron grew (#${g.extraNeurons}), ${ins} in, ${outs} out`);
    }
    if (g.added.length > 5000) g.added.splice(0, g.added.length - 5000);
    for (const m of [g.synScale, g.gSynScale]) if (m.size > 40000) { const it = m.keys(); for (let i = 0; i < 8000; i++) m.delete(it.next().value); }
    g.mutationLog = log;
    return log;
  }

  // The body grows from the brain it has: more drive to a muscle group means
  // more of the matching body part. Nothing here is set by hand per creature.
  function deriveBody(g, S) {
    const b = g.body;
    const w = (c) => g.outGain[c] || 0;
    b.legs = Math.max(4, Math.min(10, Math.round(4 + 4 * w('fwd') + 2 * w('turn'))));
    b.antenna = Math.max(0.4, Math.min(2.5, 0.6 * (g.inGain.food_odor + g.inGain.danger_odor)));
    b.reach = Math.max(0.5, Math.min(2.5, 0.5 + 0.8 * g.inGain.touch + 0.6 * g.inGain.social));
    b.size = Math.max(0.6, Math.min(2.0, 0.7 + 0.3 * w('feed') + 0.2 * b.legs / 6));
    b.eye = Math.max(0.4, Math.min(2.2, 0.5 + g.inGain.light));
    const bg = g.bridge;
    b.crown = 0; for (let i = 0; i < bg.length; i++) b.crown += bg[i];
    b.crown /= Math.max(1, bg.length);     // how strongly the grafts are wired in
    return b;
  }

  // ---------- brain ----------
  class Brain {
    constructor(S, genome, rng) {
      this.S = S; this.g = genome; this.rng = rng;
      const T = S.TOT + EXTRA; this.T = T;
      this.v = new Float32Array(T); this.gs = new Float32Array(T);
      this.gl = new Float32Array(T); this.th = new Float32Array(T);
      this.ref = new Int32Array(T); this.lastT = new Int32Array(T);
      this.act = new Int32Array(T); this.inAct = new Uint8Array(T); this.nAct = 0;
      this.ring = [[], [], []]; this.t = 0;
      this.plW = new Float32Array(S.plConn.length).fill(1);
      this.gplW = new Float32Array(S.nGraftPlastic).fill(1);
      this.kcLast = new Int32Array(S.NFLY).fill(-1e9);
      this.lastSpike = new Int32Array(T).fill(-1e9);
      this.count = new Int32Array(T);
      this.spikes = 0; this.spikeLog = [];
      this.compile();
    }
    compile() {
      const g = this.g, S = this.S;
      this.ovPre = new Uint8Array(this.T);
      for (const c of g.synScale.keys()) {
        let lo = 0, hi = S.NFLY - 1; const off = S.off;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (off[m] <= c) lo = m; else hi = m - 1; }
        this.ovPre[lo] = 1;
      }
      this.gOvPre = new Uint8Array(this.T);
      for (const c of g.gSynScale.keys()) {
        let lo = 0, hi = S.TOT - 1; const off = S.goff;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (off[m] <= c) lo = m; else hi = m - 1; }
        this.gOvPre[lo] = 1;
      }
      this.nGain = new Float32Array(this.T).fill(1);
      for (const [n, v] of g.neuronGain) if (n < this.T) this.nGain[n] = v;
      this.addedOut = new Map();
      for (const [pre, post, w] of g.added) {
        if (pre >= this.T || post >= this.T) continue;
        if (!this.addedOut.has(pre)) this.addedOut.set(pre, []);
        this.addedOut.get(pre).push(post, w);
      }
      this.bridge = g.bridge;
    }
    catchUp(i) {
      const k = this.t - this.lastT[i];
      if (k <= 0) return;
      if (k >= LUT) { this.v[i] = 0; this.gs[i] = 0; this.gl[i] = 0; this.th[i] = 0; return; }
      const em = EMK[k];
      this.v[i] = this.v[i] * em + this.gs[i] * CQ * (ESK[k] - em) + this.gl[i] * CL * (ELK[k] - em);
      this.gs[i] *= ESK[k]; this.gl[i] *= ELK[k]; this.th[i] *= EAK[k];
    }
    touch(i) { if (this.inAct[i]) return; this.catchUp(i); this.inAct[i] = 1; this.act[this.nAct++] = i; }
    deliver(post, amount) {
      this.touch(post);
      if (this.S.slow[post]) this.gl[post] += amount; else this.gs[post] += amount;
    }
    fire(i) {
      this.lastSpike[i] = this.t;
      this.count[i]++;
      this.ring[(this.t + DELAY) % 3].push(i);
      this.spikes++;
      if (i < this.S.NFLY && this.S.isKC[i]) this.kcLast[i] = this.t;
      if (this.watch) { if (this.spikeLog.length > 24000) this.spikeLog.length = 0; this.spikeLog.push(i); }
    }
    propagate(i) {
      const S = this.S, gain = this.nGain[i] * W_SYN;
      if (gain === 0) return;
      // --- fly connectome rows
      if (i < S.NFLY) {
        const a = S.off[i], b = S.off[i + 1], post = S.post, w = S.w;
        if (this.ovPre[i]) {
          const sc = this.g.synScale;
          for (let c = a; c < b; c++) { const s = sc.get(c); this.deliver(post[c], w[c] * gain * (s === undefined ? 1 : s)); }
        } else if (S.kcPlLen[i] > 0) {
          const st = S.kcPlStart[i], en = st + S.kcPlLen[i]; let k = st;
          for (let c = a; c < b; c++) {
            let m = 1;
            if (k < en && S.plConn[k] === c) { m = this.plW[k]; k++; }
            this.deliver(post[c], w[c] * gain * m);
          }
        } else {
          const gs = this.gs, inAct = this.inAct, act = this.act, slow = S.slow, gl = this.gl;
          let n = this.nAct;
          for (let c = a; c < b; c++) {
            const j = post[c];
            if (!inAct[j]) { this.catchUp(j); inAct[j] = 1; act[n++] = j; }
            if (slow[j]) gl[j] += w[c] * gain; else gs[j] += w[c] * gain;
          }
          this.nAct = n;
        }
        if (S.isDAN[i]) { const tg = S.danTargets.get(i); if (tg) this.dopamine(tg); }
      }
      // --- graft and bridge rows
      const ga = S.goff[i], gb = S.goff[i + 1];
      if (gb > ga) {
        const gpost = S.gpost, gw = S.gw, gcls = S.gcls, gSlot = S.gSlot, br = this.bridge;
        const hasOv = this.gOvPre[i], sc = this.g.gSynScale;
        const lr = this.g.ctxRate, last = this.lastSpike, t = this.t;
        for (let c = ga; c < gb; c++) {
          const cl = gcls[c];
          let m = cl === 255 ? 1 : br[cl];
          if (m === 0) continue;
          if (hasOv) { const s = sc.get(c); if (s !== undefined) m *= s; }
          const sl = gSlot[c];
          if (sl >= 0) {
            m *= this.gplW[sl];
            // correlation-based Hebbian learning in the cortical recurrent pool
            if (S.gKind[sl] === 1 && t - last[gpost[c]] < 20) {
              this.gplW[sl] = Math.min(3, this.gplW[sl] + lr);
            }
          }
          this.deliver(gpost[c], gw[c] * gain * m);
        }
      }
      const ex = this.addedOut.get(i);
      if (ex) for (let j = 0; j < ex.length; j += 2) this.deliver(ex[j], ex[j + 1] * gain);
    }
    // Dopamine depresses recently-active Kenyon-cell synapses onto their mushroom
    // body output neurons, the learning rule measured in real flies.
    dopamine(mbons) {
      const S = this.S, lr = this.g.learnRate, t = this.t;
      const set = this._mb || (this._mb = new Uint8Array(S.TOT));
      for (const m of mbons) set[m] = 1;
      for (const k of this.recentKC()) {
        const st = S.kcPlStart[k], en = st + S.kcPlLen[k];
        const e = Math.exp(-(t - this.kcLast[k]) / 100);
        for (let q = st; q < en; q++) if (set[S.plPost[q]]) this.plW[q] = Math.max(0, this.plW[q] - lr * e * this.plW[q]);
      }
      for (const m of mbons) set[m] = 0;
      this.vlReward = t;   // the same signal potentiates the octopus memory site
    }
    recentKC() {
      if (this._rkT === this.t) return this._rk;
      const S = this.S, out = [];
      for (const k of S.meta.groups.KC) if (this.t - this.kcLast[k] < 300) out.push(k);
      this._rkT = this.t; this._rk = out; return out;
    }
    inject(rates) {
      const G = this.S.meta.groups, rng = this.rng;
      for (const ch in rates) {
        const grp = G[ch]; if (!grp) continue;
        const gain = (this.g.inGain[ch] ?? 1) * (ch === 'social' ? this.g.socialGain : 1);
        const r = rates[ch];
        for (const side of ['L', 'R']) {
          const hz = (r[side] || 0) * gain; if (hz <= 0) continue;
          const list = grp[side]; const n = list.length; if (!n) continue;
          const lam = n * hz * DT / 1000;
          let k;
          if (lam < 30) { k = 0; let L = Math.exp(-lam), p = 1; do { k++; p *= rng(); } while (p > L); k--; }
          else k = Math.max(0, Math.round(lam + Math.sqrt(lam) * gauss(rng)));
          for (let j = 0; j < k; j++) { const i = list[Math.floor(rng() * n)]; if (this.t - this.lastSpike[i] >= REFRAC) this.fire(i); }
        }
      }
    }
    teach(reward, punish) {
      const G = this.S.meta.groups, rng = this.rng;
      if (reward > 0) {
        for (let j = 0; j < 6 * reward * this.g.rewardGain; j++) this.fire(G.PAM[Math.floor(rng() * G.PAM.length)]);
        this.potentiateVL();
      }
      if (punish > 0) for (let j = 0; j < 3 * punish * this.g.punishGain; j++) this.fire(G.PPL1[Math.floor(rng() * G.PPL1.length)]);
    }
    // Long-term potentiation at the octopus vertical-lobe memory site.
    potentiateVL() {
      const S = this.S, lr = this.g.vlRate, t = this.t;
      const sams = S.pops['octopus_vl.sam']; if (!sams) return;
      for (const s of sams) {
        if (t - this.lastSpike[s] > 200) continue;
        for (let c = S.goff[s]; c < S.goff[s + 1]; c++) {
          const sl = S.gSlot[c];
          if (sl >= 0 && S.gKind[sl] === 0) this.gplW[sl] = Math.min(4, this.gplW[sl] + lr);
        }
      }
    }
    step() {
      const slot = this.ring[this.t % 3];
      for (let s = 0; s < slot.length; s++) this.propagate(slot[s]);
      slot.length = 0;
      const v = this.v, gs = this.gs, gl = this.gl, th = this.th,
            act = this.act, inAct = this.inAct, ref = this.ref;
      let w = 0;
      for (let r = 0; r < this.nAct; r++) {
        const i = act[r];
        if (ref[i] > 0) { ref[i]--; act[w++] = i; continue; }
        const nv = v[i] * EM + gs[i] * CG + gl[i] * CGL;
        gs[i] *= ES; gl[i] *= EL; v[i] = nv; th[i] *= EA;
        if (nv > V_TH + th[i]) { v[i] = 0; gs[i] = 0; gl[i] = 0; th[i] += ADAPT; ref[i] = REFRAC; this.fire(i); act[w++] = i; continue; }
        const drive = gs[i] + gl[i];
        if (drive <= nv || nv + 0.25 * gs[i] + 0.9 * gl[i] < V_TH + 0.85 * th[i]) { inAct[i] = 0; this.lastT[i] = this.t + 1; }
        else act[w++] = i;
      }
      this.nAct = w;
      this.t++;
    }
    // Structural plasticity: during its own life the brain prunes connections it
    // is not using and sprouts new ones between neurons that keep firing together.
    // Synapse turnover of this kind is measured in real brains; here it lets a
    // creature rewire itself without waiting for the next generation.
    rewire(rng, budget) {
      const S = this.S, t = this.t, g = this.g;
      let pruned = 0, grown = 0;
      // prune: plastic synapses that have decayed and whose neuron is silent
      for (let i = 0; i < budget; i++) {
        const sl = Math.floor(rng() * this.gplW.length);
        if (this.gplW[sl] < 0.25) { this.gplW[sl] = 0; pruned++; }
      }
      // sprout: connect two neurons that both fired in the last 200 ms
      const recent = [];
      for (let i = 0; i < this.nAct && recent.length < 400; i++) {
        const n = this.act[i];
        if (t - this.lastSpike[n] < 200) recent.push(n);
      }
      if (recent.length > 4) {
        for (let i = 0; i < budget; i++) {
          const a = recent[Math.floor(rng() * recent.length)];
          const b = recent[Math.floor(rng() * recent.length)];
          if (a === b) continue;
          g.added.push([a, b, Math.round(4 + rng() * 14)]);
          if (!this.addedOut.has(a)) this.addedOut.set(a, []);
          const arr = this.addedOut.get(a);
          arr.push(b, Math.round(4 + rng() * 14));
          grown++;
        }
      }
      if (g.added.length > 5000) g.added.splice(0, g.added.length - 5000);
      this.rewired = (this.rewired || 0) + grown;
      return { pruned, grown };
    }
    countRecent(list, win) { let n = 0; for (const i of list) if (this.t - this.lastSpike[i] <= win) n++; return n; }
    sumRecent(list, win) { let n = 0; for (const i of list) if (this.t - this.lastSpike[i] <= win) n++; return n / Math.max(1, list.length); }
  }

  function gauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function mulberry(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  root.FlyBrain = {
    setAdapt: (a, t) => { ADAPT = a; T_ADAPT = t; EA = Math.exp(-DT / t); buildLUT(); },
    decode, Brain, newGenome, cloneGenome, crossover, mutate, deriveBody, mulberry,
    CHANNELS_IN, CHANNELS_OUT, EXTRA, W_SYN, V_TH,
  };
})(typeof self !== 'undefined' ? self : globalThis);
