// Everything the terrarium looks like. Drawn from the field guide: translucent
// veined wings, compound eyes, lavender habitat, purple fungi.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;

  function blob(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }

  // ---------------------------------------------------------------- habitat
  function paintGround(g, W, w, h) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#5c7352'); sky.addColorStop(0.45, '#6b8259'); sky.addColorStop(1, '#55684c');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // moss and damp patches
    for (let i = 0; i < 150; i++) {
      const x = (i * 613) % w, y = (i * 919) % h, r = 40 + (i % 7) * 26;
      g.fillStyle = i % 3 ? 'rgba(140,176,120,.18)' : 'rgba(166,150,205,.15)';
      blob(g, x, y, r, r * 0.52, i); g.fill();
    }
    // leaf litter
    for (let i = 0; i < 90; i++) {
      const x = (i * 277) % w, y = (i * 487) % h;
      g.fillStyle = 'rgba(96,118,82,.45)';
      blob(g, x, y, 22 + (i % 5) * 7, 7, i * 0.7); g.fill();
    }
    // the plants: broad translucent leaves
    for (const pl of W.plants) {
      const n = pl.blades, base = 140 + (pl.r % 40);
      for (let i = 0; i < n; i++) {
        const a = pl.lean + i / n * TAU;
        const L = pl.r * (0.8 + 0.4 * ((i * 7) % 3) / 3);
        const tipx = pl.x + Math.cos(a) * L, tipy = pl.y + Math.sin(a) * L * 0.72;
        const grad = g.createLinearGradient(pl.x, pl.y, tipx, tipy);
        grad.addColorStop(0, `hsla(${base} 36% 46% / .9)`);
        grad.addColorStop(1, `hsla(${base + 25} 42% 62% / .62)`);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(pl.x, pl.y);
        g.quadraticCurveTo(pl.x + Math.cos(a - 0.5) * L * 0.8, pl.y + Math.sin(a - 0.5) * L * 0.6, tipx, tipy);
        g.quadraticCurveTo(pl.x + Math.cos(a + 0.5) * L * 0.8, pl.y + Math.sin(a + 0.5) * L * 0.6, pl.x, pl.y);
        g.fill();
        g.strokeStyle = 'rgba(210,230,200,.18)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(pl.x, pl.y); g.lineTo(tipx, tipy); g.stroke();
      }
    }
    // shafts of light through the canopy
    for (let i = 0; i < 7; i++) {
      const x = (i * 331) % w;
      const grd = g.createLinearGradient(x, 0, x + 190, h);
      grd.addColorStop(0, 'rgba(255,248,222,.16)'); grd.addColorStop(1, 'rgba(255,246,214,0)');
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 130, 0); g.lineTo(x + 330, h); g.lineTo(x + 130, h); g.fill();
    }
  }

  function drawFlower(g, f, t) {
    const open = Math.min(1, f.nectar / 34);
    g.save(); g.translate(f.x, f.y);
    g.rotate(Math.sin(t * 0.0012 + f.x) * 0.06);
    if (open > 0.25) { g.fillStyle = `hsla(${f.hue} 70% 72% / ${0.14 * open})`;
      blob(g, 0, 0, f.r * 3, f.r * 3); g.fill(); }
    for (let i = 0; i < f.petals; i++) {
      const a = i / f.petals * TAU;
      const grd = g.createLinearGradient(0, 0, Math.cos(a) * f.r * 1.7, Math.sin(a) * f.r * 1.7);
      grd.addColorStop(0, `hsl(${f.hue} 48% 84%)`); grd.addColorStop(1, `hsl(${f.hue} 62% ${58 + open * 10}%)`);
      g.fillStyle = grd;
      blob(g, Math.cos(a) * f.r * 0.82, Math.sin(a) * f.r * 0.82, f.r * 0.86, f.r * 0.5, a); g.fill();
    }
    g.fillStyle = f.pollen > 0 ? '#f6d066' : '#cbb79a';
    blob(g, 0, 0, f.r * 0.44, f.r * 0.44); g.fill();
    if (f.pollinated) { g.strokeStyle = 'rgba(246,208,102,.75)'; g.lineWidth = 1.4;
      blob(g, 0, 0, f.r * 1.5, f.r * 1.5); g.stroke(); }
    g.restore();
  }

  function drawFungus(g, f) {
    const hue = f.toxic ? 300 : 272;
    for (let i = 0; i < f.caps; i++) {
      const ox = (i - (f.caps - 1) / 2) * f.r * 1.1, sc = 1 - Math.abs(i - (f.caps - 1) / 2) * 0.2;
      g.fillStyle = 'rgba(236,230,245,.9)';
      g.fillRect(f.x + ox - f.r * 0.14 * sc, f.y, f.r * 0.28 * sc, f.r * 0.9 * sc);
      const grd = g.createLinearGradient(f.x + ox, f.y - f.r * sc, f.x + ox, f.y);
      grd.addColorStop(0, `hsl(${hue} 60% 76%)`); grd.addColorStop(1, `hsl(${hue} 52% 52%)`);
      g.fillStyle = grd;
      g.beginPath(); g.ellipse(f.x + ox, f.y, f.r * 0.85 * sc, f.r * 0.62 * sc, 0, Math.PI, 0); g.fill();
      if (f.toxic) { g.fillStyle = 'rgba(255,255,255,.75)';
        for (let k = 0; k < 3; k++) { blob(g, f.x + ox - f.r * 0.4 + k * f.r * 0.4, f.y - f.r * 0.26, 1.5, 1.1); g.fill(); } }
    }
    if (f.spore > 20) { g.fillStyle = `hsla(${hue} 70% 80% / .1)`; blob(g, f.x, f.y - f.r * 0.4, f.r * 2.1, f.r * 1.5); g.fill(); }
  }

  function drawSeed(g, s) {
    g.fillStyle = '#b9a278';
    blob(g, s.x, s.y, s.r, s.r * 0.74, 0.5); g.fill();
    g.strokeStyle = '#8d7854'; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(s.x - s.r * 0.5, s.y - s.r * 0.2); g.lineTo(s.x + s.r * 0.5, s.y + s.r * 0.2); g.stroke();
  }

  function drawWeb(g, wb, t) {
    g.save(); g.translate(wb.x, wb.y);
    g.strokeStyle = 'rgba(226,214,246,.42)'; g.lineWidth = 0.9;
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * wb.r, Math.sin(a) * wb.r); g.stroke(); }
    for (let r = wb.r * 0.3; r < wb.r; r += wb.r * 0.26) {
      g.beginPath();
      for (let i = 0; i <= 9; i++) { const a = i / 9 * TAU, rr = r * (1 + 0.07 * Math.sin(a * 3 + t * 0.002));
        g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.stroke();
    }
    g.restore();
  }

  // ---------------------------------------------------------------- Aerisprite
  function wing(g, len, wid, phase, hue, alpha) {
    const flap = Math.sin(phase) * 0.34;
    g.save(); g.rotate(flap);
    const grd = g.createLinearGradient(0, 0, len, 0);
    grd.addColorStop(0, `hsla(${hue} 60% 92% / ${alpha})`);
    grd.addColorStop(0.55, `hsla(${hue + 14} 62% 80% / ${alpha * 0.82})`);
    grd.addColorStop(1, `hsla(${hue + 28} 58% 72% / ${alpha * 0.5})`);
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.5, -wid, len, -wid * 0.22);
    g.quadraticCurveTo(len * 0.55, wid * 0.42, 0, 0);
    g.fill();
    g.strokeStyle = `hsla(${hue + 30} 42% 56% / ${alpha * 0.5})`; g.lineWidth = 0.7;
    for (let i = 1; i <= 3; i++) {
      g.beginPath(); g.moveTo(len * 0.06, 0);
      g.quadraticCurveTo(len * 0.5, -wid * (0.2 + i * 0.22), len * (0.86 - i * 0.06), -wid * 0.16);
      g.stroke();
    }
    g.restore();
  }

  // the four stages of the life cycle
  function drawAerisprite(g, c, t, zoom) {
    const b = c.body, hue = b.hue, s = (9 + 7 * b.size) * (c.stage === 'adult' ? 1 : 0.8);
    g.save(); g.translate(c.x, c.y);
    g.fillStyle = 'rgba(20,26,18,.22)';
    blob(g, 2, s * 0.8, s * 1.05, s * 0.34); g.fill();

    if (c.stage === 'egg') {
      g.rotate(c.heading * 0.2);
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * TAU + t * 0.0004;
        g.fillStyle = 'rgba(248,246,238,.95)';
        blob(g, Math.cos(a) * s * 0.34, Math.sin(a) * s * 0.26, s * 0.3, s * 0.38, a); g.fill();
        g.strokeStyle = 'rgba(190,180,200,.6)'; g.lineWidth = 0.7; g.stroke();
      }
      g.restore(); return;
    }
    if (c.stage === 'pupa') {
      const sh = 1 + 0.04 * Math.sin(t * 0.004 + c.id);
      g.scale(sh, 1 / sh);
      const grd = g.createLinearGradient(-s, -s, s, s);
      grd.addColorStop(0, '#e9e0cf'); grd.addColorStop(1, `hsl(${hue} 42% 72%)`);
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(0, -s * 1.5); g.quadraticCurveTo(s * 0.95, -s * 0.2, s * 0.5, s * 1.05);
      g.quadraticCurveTo(0, s * 1.35, -s * 0.5, s * 1.05);
      g.quadraticCurveTo(-s * 0.95, -s * 0.2, 0, -s * 1.5);
      g.fill();
      g.strokeStyle = `hsla(${hue} 40% 48% / .4)`; g.lineWidth = 0.8;
      for (let i = -1; i <= 1; i++) { g.beginPath();
        g.moveTo(i * s * 0.34, -s * 0.9); g.quadraticCurveTo(i * s * 0.6, 0, i * s * 0.26, s * 0.9); g.stroke(); }
      g.restore(); return;
    }
    if (c.stage === 'larva') {
      g.rotate(c.heading);
      const segs = 6;
      for (let i = segs - 1; i >= 0; i--) {
        const f = i / segs, r = s * (0.7 - f * 0.22);
        g.fillStyle = `hsl(${hue + 18} 34% ${84 - f * 10}%)`;
        blob(g, -i * s * 0.44 + Math.sin(t * 0.006 + i * 0.8) * 1.4, 0, r, r * 0.86); g.fill();
      }
      g.fillStyle = '#2b2430';
      for (const sd of [-1, 1]) { blob(g, s * 0.34, sd * s * 0.26, s * 0.16, s * 0.16); g.fill(); }
      g.restore(); return;
    }

    // adult
    g.rotate(c.heading);
    const flight = Math.min(1, Math.abs(c.speed) / 2.4);
    // four wings, back pair first
    for (const sd of [-1, 1]) {
      g.save(); g.translate(-s * 0.1, sd * s * 0.2); g.scale(1, sd);
      wing(g, s * 2.0, s * 0.92, c.wing * 0.8 + 1.1, hue + 200, 0.5 + 0.2 * flight);
      g.restore();
      g.save(); g.translate(s * 0.12, sd * s * 0.16); g.scale(1, sd);
      wing(g, s * 2.5, s * 1.15, c.wing, hue + 212, 0.58 + 0.22 * flight);
      g.restore();
    }
    // legs
    g.strokeStyle = `hsl(${hue} 34% 44%)`; g.lineWidth = Math.max(1, s * 0.11); g.lineCap = 'round';
    for (let i = 0; i < b.legs; i++) {
      const sd = i % 2 ? 1 : -1, k = Math.floor(i / 2);
      const ax = s * (0.42 - k * 0.42), sw = Math.sin(c.wing * 0.4 + i) * 0.3 * (0.4 + flight);
      g.beginPath(); g.moveTo(ax, sd * s * 0.4);
      g.quadraticCurveTo(ax - s * 0.2, sd * s * 0.95, ax - s * 0.5 + sw * s, sd * s * (1.25 + Math.abs(sw) * 0.5));
      g.stroke();
    }
    // abdomen and thorax
    const body = g.createLinearGradient(-s, -s * 0.6, s, s * 0.6);
    body.addColorStop(0, `hsl(${hue} 30% 93%)`);
    body.addColorStop(0.55, `hsl(${hue} 36% 82%)`);
    body.addColorStop(1, `hsl(${hue + 18} 40% 66%)`);
    g.fillStyle = body;
    blob(g, -s * 0.62, 0, s * 0.78, s * 0.6); g.fill();          // abdomen
    g.strokeStyle = `hsla(${hue + 20} 36% 50% / .35)`; g.lineWidth = 0.8;
    for (let i = -1; i <= 1; i++) { g.beginPath();
      g.ellipse(-s * 0.62 + i * s * 0.26, 0, s * 0.1, s * 0.52, 0, 0, TAU); g.stroke(); }
    blob(g, s * 0.06, 0, s * 0.72, s * 0.66); g.fill();          // thorax
    // terminal stingers, non-venomous
    g.strokeStyle = `hsl(${hue + 24} 38% 52%)`; g.lineWidth = Math.max(0.9, s * 0.09);
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(-s * 1.3, sd * s * 0.14);
      g.lineTo(-s * 1.62, sd * s * 0.3); g.stroke(); }
    // head and compound eyes
    g.fillStyle = `hsl(${hue} 28% 95%)`;
    blob(g, s * 0.82, 0, s * 0.58, s * 0.56); g.fill();
    const er = s * (0.3 + 0.13 * b.eye);
    for (const sd of [-1, 1]) {
      g.fillStyle = '#2a2335';
      blob(g, s * 1.0, sd * s * 0.3, er, er * 0.96); g.fill();
      g.fillStyle = 'rgba(255,255,255,.88)';
      blob(g, s * 1.0 + er * 0.3, sd * s * 0.3 - er * 0.32, er * 0.3, er * 0.24); g.fill();
      g.fillStyle = 'rgba(168,150,230,.3)';
      blob(g, s * 1.0 - er * 0.2, sd * s * 0.3 + er * 0.3, er * 0.42, er * 0.3); g.fill();
    }
    // sensory antennae
    g.strokeStyle = `hsl(${hue + 10} 44% 56%)`; g.lineWidth = Math.max(1, s * 0.1);
    for (const sd of [-1, 1]) {
      const L = s * (0.9 + b.antenna * 0.95);
      g.beginPath(); g.moveTo(s * 1.15, sd * s * 0.2);
      g.quadraticCurveTo(s * 1.15 + L * 0.6, sd * (s * 0.5 + L * 0.3), s * 1.15 + L, sd * (s * 0.2 + L * 0.18));
      g.stroke();
      g.fillStyle = `hsl(${hue + 20} 62% 68%)`;
      blob(g, s * 1.15 + L, sd * (s * 0.2 + L * 0.18), s * 0.14, s * 0.14); g.fill();
    }
    if (c.drives.feed > 0.5) { g.fillStyle = '#b4656f';
      blob(g, s * 1.36, 0, s * 0.14, s * 0.12); g.fill(); }
    g.restore();
  }

  // ---------------------------------------------------------------- others
  function drawPredator(g, p, t) {
    const k = p.kind, r = p.r, hue = k.hue;
    g.save(); g.translate(p.x, p.y);
    g.fillStyle = 'rgba(18,20,16,.26)'; blob(g, 3, r * 0.75, r * 1.1, r * 0.34); g.fill();
    g.rotate(p.heading || 0);
    const fl = Math.sin(p.phase * 3) * 0.3;
    if (k.style === 'dive') {                       // Virex: long swept wings
      for (const sd of [-1, 1]) {
        g.save(); g.scale(1, sd); g.rotate(fl);
        g.fillStyle = `hsla(${hue} 72% 54% / .88)`;
        g.beginPath(); g.moveTo(0, 0);
        g.quadraticCurveTo(-r * 0.6, -r * 1.9, r * 1.9, -r * 1.5);
        g.quadraticCurveTo(r * 0.5, -r * 0.4, 0, 0); g.fill();
        g.fillStyle = 'rgba(32,24,28,.85)';
        g.beginPath(); g.moveTo(0, 0);
        g.quadraticCurveTo(-r * 0.4, -r * 1.2, r * 1.1, -r * 1.0);
        g.quadraticCurveTo(r * 0.3, -r * 0.3, 0, 0); g.fill();
        g.restore();
      }
      g.fillStyle = '#2b232c'; blob(g, 0, 0, r * 1.05, r * 0.42); g.fill();
      g.fillStyle = `hsl(${hue} 80% 58%)`; blob(g, r * 0.8, 0, r * 0.3, r * 0.3); g.fill();
    } else if (k.style === 'ambush') {              // Mantispoise: raptorial forelimbs
      g.fillStyle = `hsl(${hue} 46% 46%)`;
      blob(g, -r * 0.3, 0, r * 1.0, r * 0.5); g.fill();
      g.strokeStyle = `hsl(${hue} 52% 62%)`; g.lineWidth = r * 0.17; g.lineCap = 'round';
      for (const sd of [-1, 1]) {
        g.beginPath(); g.moveTo(r * 0.5, sd * r * 0.25);
        g.lineTo(r * 1.25, sd * r * (0.75 + fl)); g.lineTo(r * 1.9, sd * r * 0.1); g.stroke();
      }
      g.fillStyle = `hsl(${hue} 54% 58%)`; blob(g, r * 0.72, 0, r * 0.4, r * 0.34); g.fill();
      g.fillStyle = '#2b232c';
      for (const sd of [-1, 1]) { blob(g, r * 0.88, sd * r * 0.2, r * 0.13, r * 0.13); g.fill(); }
    } else if (k.style === 'net') {                 // Spinewisp: trailing silk
      g.strokeStyle = `hsla(${hue} 50% 78% / .6)`; g.lineWidth = 1;
      for (let i = 0; i < 7; i++) { const a = -0.8 + i * 0.26;
        g.beginPath(); g.moveTo(-r * 0.3, 0);
        g.quadraticCurveTo(-r * 1.4, Math.sin(p.phase + i) * r * 0.8, -r * 2.4, Math.sin(p.phase * 1.3 + i) * r * 1.3);
        g.stroke(); }
      for (const sd of [-1, 1]) {
        g.fillStyle = `hsla(${hue} 58% 76% / .55)`;
        g.save(); g.scale(1, sd); g.rotate(fl * 0.6);
        blob(g, r * 0.2, -r * 0.7, r * 1.4, r * 0.56, -0.3); g.fill(); g.restore();
      }
      g.fillStyle = `hsl(${hue} 42% 62%)`; blob(g, 0, 0, r * 0.85, r * 0.52); g.fill();
      g.fillStyle = '#2b232c'; blob(g, r * 0.6, 0, r * 0.26, r * 0.24); g.fill();
    } else {                                        // Voidmoth: pale wings, red eyespots
      for (const sd of [-1, 1]) {
        g.save(); g.scale(1, sd); g.rotate(fl * 0.8);
        g.fillStyle = 'rgba(240,236,244,.9)';
        blob(g, 0, -r * 0.85, r * 1.5, r * 0.78, -0.2); g.fill();
        g.fillStyle = `hsla(${hue} 70% 48% / .85)`;
        blob(g, r * 0.3, -r * 1.0, r * 0.34, r * 0.3); g.fill();
        g.restore();
      }
      g.fillStyle = '#3a3340'; blob(g, 0, 0, r * 0.92, r * 0.44); g.fill();
      g.strokeStyle = '#d9607a'; g.lineWidth = r * 0.13;
      g.beginPath(); g.moveTo(r * 0.8, 0); g.lineTo(r * 1.7, 0); g.stroke();
    }
    g.restore();
  }

  function drawPrey(g, p, t) {
    const k = p.kind, r = p.r, hue = k.hue;
    g.save(); g.translate(p.x, p.y);
    g.fillStyle = 'rgba(18,20,16,.18)'; blob(g, 1.5, r * 0.75, r * 0.9, r * 0.28); g.fill();
    const bob = Math.sin(p.phase) * 1.2;
    g.translate(0, bob);
    if (k.id === 'larvix') {
      for (let i = 3; i >= 0; i--) { g.fillStyle = `hsl(${hue} 32% ${88 - i * 3}%)`;
        blob(g, -i * r * 0.42, 0, r * (0.72 - i * 0.07), r * 0.62); g.fill(); }
    } else if (k.id === 'pollenix') {
      for (const sd of [-1, 1]) { g.fillStyle = 'rgba(248,226,150,.75)';
        g.save(); g.scale(1, sd); g.rotate(Math.sin(p.phase * 4) * 0.3);
        blob(g, 0, -r * 0.6, r * 1.3, r * 0.5, -0.2); g.fill(); g.restore(); }
      g.fillStyle = `hsl(${hue} 72% 58%)`; blob(g, 0, 0, r * 0.8, r * 0.6); g.fill();
    } else if (k.id === 'dewdrop') {
      g.fillStyle = `hsla(${hue} 62% 78% / .72)`; blob(g, 0, 0, r, r); g.fill();
      g.fillStyle = 'rgba(255,255,255,.8)'; blob(g, -r * 0.3, -r * 0.35, r * 0.26, r * 0.2); g.fill();
    } else {
      const grd = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r * 1.3);
      grd.addColorStop(0, `hsl(${hue} 62% 82%)`); grd.addColorStop(1, `hsl(${hue} 56% 58%)`);
      g.fillStyle = grd; blob(g, 0, 0, r, r * 0.92); g.fill();
    }
    g.strokeStyle = `hsl(${hue} 40% 40%)`; g.lineWidth = 1;
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
      const sw = Math.sin(p.phase * 3 + i) * 0.2;
      g.beginPath(); g.moveTo((i - 1) * r * 0.4, sd * r * 0.5);
      g.lineTo((i - 1) * r * 0.4 + sw * r, sd * r * 1.05); g.stroke();
    }
    g.fillStyle = '#2b2430';
    for (const sd of [-1, 1]) { blob(g, r * 0.45, sd * r * 0.25, r * 0.18, r * 0.18); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (const sd of [-1, 1]) { blob(g, r * 0.5, sd * r * 0.25 - r * 0.06, r * 0.06, r * 0.06); g.fill(); }
    g.restore();
  }

  root.Art = { paintGround, drawFlower, drawFungus, drawSeed, drawWeb,
               drawAerisprite, drawPredator, drawPrey };
})(typeof self !== 'undefined' ? self : globalThis);
