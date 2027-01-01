'use strict';
// 水没回廊 (flooded)'s own guardian: 貯水槽の大蛸 (fb_flooded). A giant octopus living in a sunken cistern in the middle of its hall.
//  - The hall: its own arena 'cistern' (a deep basin of water with four stairs, four pillars standing in it, six more round it, low
//    stumps of broken columns for cover, two old wells by the side walls, shallow water over parts of the floor). Laid from this file:
//    LG.bossStyle gives fb_flooded the 'cistern' arena, H.floors leaves the basin open, H.arenaDressing keeps out of it.
//  - The body: a wet mantle with folds, warts, barnacles, weed, an old helm and a broken sword in it; two eyes with a bar pupil; a funnel;
//    ten arms (eight round the body, two that come up out of the wells in the last phase) on bones, each a target of its own.
//  - The arms: each follows a curve (its root on the body, three control points under the guardian's root) as a chain that lags
//    towards its tip. Only the control points are under the root (so a shared game sends them, not the bones); the chain itself is
//    worked out on every machine from them (puppetTick on a guest).
//  - Weak points: the eyes (a head hit). Damage to an arm goes 70% on to the guardian; an arm shot off regrows later; three of them shot
//    off and the head comes down to the water for a while (+50% damage taken).
(function () {
  const ID = 'fb_flooded';
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // ---------------------------------------------------------------- the numbers (all in one place)
  const NUM = {
    hp: 4550,                    // base health (R.TIER_POW.halls: the middle depths' big guardians)
    armK: 0.045,                 // one arm's health, of the guardian's
    armShare: 0.7,               // what an arm takes goes on to the guardian at this share
    regrow: [16, 16, 12],        // seconds before an arm shot off grows again (by phase)
    cutSlump: 3,                 // arms shot off that bring the head down
    slumpT: 5.5, slumpMul: 1.5,  // how long the head stays down, damage taken meanwhile
    plantMul: 1.5,               // damage taken by an arm lying where it struck
    grabFree: 0.3,               // of an arm's health shot into it: it lets go
    phase: [2 / 3, 1 / 3],          // health left at phase 2 / phase 3
    dmg: { slam: 30, lane: 22, sweep: 24, grab: 8, grabTick: 3, dunk: 14, ink: 16, inkDps: 5, rock: 28, rise: 30, wave: 22, whirl: 6, barrage: 26, well: 22 },
  };
  // ---------------------------------------------------------------- the hall (76 x 76; z grows towards the way in)
  const PX0 = 27, PX1 = 49, PZ0 = 18, PZ1 = 38, WY = -0.5, BED = WY - 1.6;
  const PCX = (PX0 + PX1) / 2, PCZ = (PZ0 + PZ1) / 2;
  const PIL_IN = [[30.4, 21.4], [45.6, 21.4], [30.4, 34.6], [45.6, 34.6]], PIL_IN_S = 1.3;
  const PIL_OUT = [[13, 16], [63, 16], [13, 46], [63, 46], [25, 58], [51, 58]], PIL_OUT_S = 1.8;
  const STUMPS = [[19, 31], [57, 31], [31, 49], [45, 49]];
  const WELLS = [[8.5, 30], [67.5, 30]];
  const WELL_R = 1.3, WELL_TOP = 0.9;
  const SHALLOW = [[5, 41, 25, 64], [51, 41, 71, 64], [25, 43, 51, 54], [4, 6, 21, 25], [55, 6, 72, 25]];
  const Mx = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(sx, sy, sz));

  function cistern(w, rng, W, AD, cx) {
    const LG = G.LevelGen, H = LG._, PG = G.Props.PG;
    // the basin: its bed, the lining of its sides, slime at the waterline, a kerb round it (open at the stairs)
    w.solid('cobble', PX0, BED - 0.6, PZ0, PX1, BED, PZ1, { uv: 3 });
    for (const [x0, z0, x1, z1] of [[PX0, PZ0, PX0 + 0.05, PZ1], [PX1 - 0.05, PZ0, PX1, PZ1], [PX0, PZ0, PX1, PZ0 + 0.05], [PX0, PZ1 - 0.05, PX1, PZ1]]) {
      w.visual('block', x0, BED, z0, x1, -0.42, z1, { uv: 2.5 });
      w.visual('moss', x0 + (x1 - x0 < 1 ? (x0 === PX0 ? 0.04 : -0.04) : 0), WY - 0.3, z0 + (z1 - z0 < 1 ? (z0 === PZ0 ? 0.04 : -0.04) : 0), x1 + (x1 - x0 < 1 ? (x0 === PX0 ? 0.04 : -0.04) : 0), WY + 0.25, z1 + (z1 - z0 < 1 ? (z0 === PZ0 ? 0.04 : -0.04) : 0), { uv: 2, grad: false });
    }
    const K = 0.55, KH = 0.22, gap = 1.4, mz = PCZ;
    const kerb = (x0, z0, x1, z1) => { if (x1 - x0 > 0.05 && z1 - z0 > 0.05) w.solid('trim', x0, 0, z0, x1, KH, z1, { uv: 1.5 }); };
    kerb(PX0 - K, PZ1, cx - gap, PZ1 + K); kerb(cx + gap, PZ1, PX1 + K, PZ1 + K);
    kerb(PX0 - K, PZ0 - K, cx - gap, PZ0); kerb(cx + gap, PZ0 - K, PX1 + K, PZ0);
    kerb(PX0 - K, PZ0, PX0, mz - gap); kerb(PX0 - K, mz + gap, PX0, PZ1);
    kerb(PX1, PZ0, PX1 + K, mz - gap); kerb(PX1, mz + gap, PX1 + K, PZ1);
    // the water: deep (you wade chest-deep in it and swim up out of it, fields.js / player.js)
    w.visual('water', PX0, WY - 0.02, PZ0, PX1, WY + 0.02, PZ1, { uv: 4, grad: false, skip: { bottom: true } });
    w.waterZones.push({ x0: PX0, z0: PZ0, x1: PX1, z1: PZ1, y: WY, deep: 1.6 });
    w.deepWater = (w.deepWater || []).concat([{ x0: PX0, z0: PZ0, x1: PX1, z1: PZ1, y: WY }]);
    // four flights of steps down into it
    H.stairs(w, 'N', PZ1, cx, 2.6, BED, 0, 'trim'); H.stairs(w, 'S', PZ0, cx, 2.6, BED, 0, 'trim');
    H.stairs(w, 'E', PX0, mz, 2.6, BED, 0, 'trim'); H.stairs(w, 'W', PX1, mz, 2.6, BED, 0, 'trim');
    // pillars standing in the water (the arms wind round them), more round the basin; stumps of fallen ones to hide behind
    w.fbPillars = [];
    for (const [x, z] of PIL_IN) { LG.pillar(w, x, z, BED, 16 - BED, PIL_IN_S); w.bossPillars.push(V(x, 0, z)); w.fbPillars.push({ x, z, r: PIL_IN_S / 2, top: 16 }); }
    for (const [x, z] of PIL_OUT) { LG.pillar(w, x, z, 0, 13, PIL_OUT_S); w.bossPillars.push(V(x, 0, z)); w.fbPillars.push({ x, z, r: PIL_OUT_S / 2, top: 13 }); }
    for (const [x, z] of STUMPS) { LG.pillar(w, x, z, 0, 1.6 + rng.range(0, 0.9), 1.5); w.fbPillars.push({ x, z, r: 0.75, top: 2.4 }); }
    // the wells by the side walls: an octagonal coping, water standing to its brim
    for (const [x, z] of WELLS) {
      const r = WELL_R / Math.cos(Math.PI / 8);
      w.batch.geo('block', PG.oct, Mx(x, WELL_TOP / 2, z, r, WELL_TOP, r), { su: 4, sv: 0.6 });
      w.batch.geo('trim', PG.oct, Mx(x, WELL_TOP + 0.04, z, r + 0.08, 0.08, r + 0.08));
      w.batch.geo('water', PG.oct, Mx(x, WELL_TOP + 0.085, z, r * 0.82, 0.01, r * 0.82));
      w.addCollider(x - WELL_R, 0, z - WELL_R, x + WELL_R, WELL_TOP + 0.08, z + WELL_R);
      w.visual('moss', x - WELL_R - 0.05, 0, z - WELL_R - 0.05, x + WELL_R + 0.05, 0.3, z + WELL_R + 0.05, { uv: 1, grad: false, skip: { top: true, bottom: true } });
    }
    // shallow water standing over parts of the floor
    for (const [x0, z0, x1, z1] of SHALLOW) { w.visual('water', x0, 0.0, z0, x1, 0.035, z1, { uv: 4, grad: false, skip: { bottom: true } }); w.waterZones.push({ x0, z0, x1, z1, y: 0.03 }); }
    // the basin's own light, pale and green, from the water
    for (const [x, z] of [[PX0 + 4, PZ0 + 4], [PX1 - 4, PZ0 + 4], [PX0 + 4, PZ1 - 4], [PX1 - 4, PZ1 - 4]]) w.addLight(x, 0.4, z, { flame: 0, intensity: 4, range: 11, color: '#5fc8b8', emit: false, prio: 0.6, steady: true });
    w.addLight(PCX, 10, PCZ + 2, { flame: 0, intensity: 7, range: 20, color: '#9fc8c0', emit: false, prio: 0.8, steady: true });
    for (const [x, z] of [[19, 44], [57, 44], [38, 64]]) G.Props.brazier(w, x, 0, z, 0.9, true);
    w.fbPool = { x0: PX0, x1: PX1, z0: PZ0, z1: PZ1, wy: WY, bed: BED, cx: PCX, cz: PCZ, wells: WELLS.map(([x, z]) => ({ x, z })), pillars: w.fbPillars };
    w.bossHome = V(PCX, 0, PCZ);
  }

  // ---------------------------------------------------------------- a fixed random for shapes (the same on every machine)
  function rnd32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // smooth 3D value noise
  const N3 = (() => {
    const r = rnd32(77), P = new Float32Array(512); for (let i = 0; i < 512; i++) P[i] = r();
    const h = (x, y, z) => P[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 511];
    const f = (t) => t * t * (3 - 2 * t);
    return (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = f(x - xi), yf = f(y - yi), zf = f(z - zi);
      const l = (a, b, t) => a + (b - a) * t;
      return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), xf), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf), l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf), zf);
    };
  })();
  const fbm3 = (x, y, z) => N3(x, y, z) * 0.5 + N3(x * 2.1, y * 2.1, z * 2.1) * 0.27 + N3(x * 4.3, y * 4.3, z * 4.3) * 0.15 + N3(x * 8.7, y * 8.7, z * 8.7) * 0.08;

  // ---------------------------------------------------------------- the surface: wet, folded, warty skin (gfx.js bakes it)
  const SKIN_SRC = [512, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 21.), n2 = fbm(uv, 16., 22.), n3 = fbm(uv, 48., 23.);
  vec3 v = voro(uv + (vec2(fbm(uv, 8., 24.), fbm(uv, 8., 25.)) - .5) * .06, 26., 26.);
  float pap = 1. - smoothstep(.0, .42, v.x);
  vec3 v2 = voro(uv, 9., 27.); float big = 1. - smoothstep(.0, .3, v2.x);
  float fold = ridge(uv + vec2(n1 * .05, 0.), 7., 28.);
  float crease = smoothstep(.72, .95, fold);
  float spot = smoothstep(.58, .74, fbm(uv, 11., 29.));
  float pore = smoothstep(.7, .9, vnoise(uv * 160., 160., 30.));
  h = .5 + pap * .1 + big * .07 - crease * .16 + (n2 - .5) * .1 - pore * .05;
  vec3 c = mix(vec3(.78, .66, .6), vec3(.62, .5, .46), n1);
  c *= .9 + pap * .14 + (n3 - .5) * .1;
  c = mix(c, c * vec3(.42, .36, .4), spot * .7);
  c = mix(c, vec3(.3, .25, .26), crease * .45);
  col = S(c);
  rough = .26 + crease * .28 + (n2 - .5) * .12 + pore * .1 + (1. - pap) * .06; metal = 0.;
}`];
  let TX = null;
  const skinTex = () => {
    if (TX !== null) return TX;
    const X = G.GFX; TX = null;
    if (X && X.EXSRC && X.tex) { if (!X.EXSRC.fbSkin) X.EXSRC.fbSkin = SKIN_SRC; TX = X.tex('fbSkin'); }
    return TX || (TX = false);
  };
  // the iris (gold streaks round a dark rim) and the foam of a whirl, drawn once
  let IRIS = null, FOAM = null, SPLAT = null;
  // where a glob of ink will land: a spatter of drops and a ragged ring (alpha), drawn over the warning circle
  function splatTex() {
    if (SPLAT) return SPLAT;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rnd32(17);
    x.clearRect(0, 0, 256, 256); x.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) { const a = r() * Math.PI * 2, d = Math.pow(r(), 0.6) * 92, w = 3 + r() * 13 * (1 - d / 120); x.globalAlpha = 0.5 + r() * 0.5; x.beginPath(); x.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, w, 0, Math.PI * 2); x.fill(); }
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + r() * 0.3, d0 = 70 + r() * 20, d1 = d0 + 18 + r() * 22; x.globalAlpha = 0.85; x.lineWidth = 3 + r() * 4; x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(128 + Math.cos(a) * d0, 128 + Math.sin(a) * d0); x.lineTo(128 + Math.cos(a) * d1, 128 + Math.sin(a) * d1); x.stroke(); x.beginPath(); x.arc(128 + Math.cos(a) * d1, 128 + Math.sin(a) * d1, 3 + r() * 4, 0, Math.PI * 2); x.fill(); }
    x.globalAlpha = 1; x.lineWidth = 7; x.beginPath(); for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, d = 112 + Math.sin(a * 7) * 3 + (r() - 0.5) * 5; i ? x.lineTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d) : x.moveTo(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); } x.stroke();
    SPLAT = new THREE.CanvasTexture(c);
    return SPLAT;
  }
  function irisTex() {
    if (IRIS) return IRIS;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = rnd32(5);
    const g = x.createRadialGradient(64, 64, 6, 64, 64, 64); g.addColorStop(0, '#ffe6a0'); g.addColorStop(0.45, '#f0b040'); g.addColorStop(0.8, '#a05a10'); g.addColorStop(1, '#1a0c04');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 140; i++) { const a = r() * Math.PI * 2, r0 = 10 + r() * 14, r1 = 36 + r() * 26; x.strokeStyle = r() < 0.5 ? 'rgba(255,240,180,0.35)' : 'rgba(80,30,0,0.35)'; x.lineWidth = 0.6 + r() * 1.4; x.beginPath(); x.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); x.lineTo(64 + Math.cos(a + 0.05) * r1, 64 + Math.sin(a + 0.05) * r1); x.stroke(); }
    IRIS = new THREE.CanvasTexture(c); IRIS.colorSpace = THREE.SRGBColorSpace;
    return IRIS;
  }
  function foamTex() {
    if (FOAM) return FOAM;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rnd32(9);
    x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);
    for (let arm = 0; arm < 5; arm++) for (let i = 0; i < 260; i++) {
      const k = i / 260, a = arm / 5 * Math.PI * 2 + k * 7.5, rr = 10 + k * 116, w = 2 + k * 9 + r() * 5;
      x.fillStyle = `rgba(230,245,240,${0.06 + r() * 0.14 * (1 - k * 0.5)})`; x.beginPath(); x.arc(128 + Math.cos(a) * rr + (r() - 0.5) * 6, 128 + Math.sin(a) * rr + (r() - 0.5) * 6, w, 0, Math.PI * 2); x.fill();
    }
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.18, 'rgba(0,0,0,0)'); g.addColorStop(0.9, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    FOAM = new THREE.CanvasTexture(c);
    return FOAM;
  }

  // ---------------------------------------------------------------- shapes (made once)
  const GEO = {};
  const EYE_D = [[-0.62, 0.3, 0.72], [0.62, 0.3, 0.72]].map((d) => { const l = Math.hypot(...d); return d.map((v) => v / l); });
  const ARM = { NB: 14, L: 13.5, CUT: 4 };
  ARM.seg = ARM.L / ARM.NB;
  ARM.r = (s) => 0.07 + 0.62 * Math.pow(Math.max(0, 1 - s / ARM.L), 0.95) + 0.1 * Math.max(0, 1 - s / 1.6);
  // the mantle: an egg leaning back, folds round the eyes and the neck, warts, a scar; colour by height and spots (vertex colours)
  function mantleGeo() {
    if (GEO.mantle) return GEO.mantle;
    const g = new THREE.SphereGeometry(1, 60, 44), p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), r = rnd32(31);
    const warts = []; for (let i = 0; i < 46; i++) { const a = r() * Math.PI * 2, y = r() * 1.6 - 0.5; warts.push([Math.cos(a) * Math.sqrt(1 - Math.min(0.9, y * y)), y, Math.sin(a) * Math.sqrt(1 - Math.min(0.9, y * y)), 0.05 + r() * 0.12, 0.02 + r() * 0.03]); }
    const eyeD = EYE_D.map((d) => { const l = Math.hypot(...d); return d.map((v) => v / l); });
    const U0 = [];
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      U0.push([x, y, z]);
      const up = Math.max(0, y);
      // a head low at the front, the sack of the mantle swelling behind and over it, leaning back
      const sack = sstep(0.12, 0.7, up) * (1 - 0.35 * sstep(0.8, 1, up));
      let X = x * 2.3 * (1 + 0.24 * sack) * (1 + 0.035 * Math.sin(y * 5 + z * 3)), Y = y > 0 ? y * 3.5 : y * 1.25, Z = z * 2.5 * (1 + 0.2 * sack);
      Z -= Math.pow(up, 1.35) * 2.2;
      Y += 1.0;
      // the eye sockets: bulges
      let sock = 0; for (const e of eyeD) { const d = x * e[0] + y * e[1] + z * e[2]; sock = Math.max(sock, Math.exp(-Math.pow((1 - d) / 0.075, 2))); }
      const nx = x, ny = y, nz = z;
      let disp = sock * 0.42;
      // folds: across the lower front (the neck) and fine wrinkles round the sockets
      const neck = sstep(0.45, -0.1, y) * sstep(-0.6, -0.15, y) * sstep(-0.2, 0.5, z);
      disp += neck * 0.08 * Math.sin(y * 38 + Math.sin(x * 6) * 2);
      disp += (fbm3(x * 2.2 + 3, y * 2.2, z * 2.2) - 0.5) * 0.36 + (N3(x * 9, y * 9, z * 9) - 0.5) * 0.07;
      for (const wv of warts) { const d = x * wv[0] + y * wv[1] + z * wv[2]; if (d > 0.9) disp += wv[4] * Math.exp(-Math.pow((1 - d) / (wv[3] * 0.35), 2)); }
      const k = 1 + disp / 2.4;
      p.setXYZ(i, X * k, (Y - 1.0) * k + 1.0 + (y < -0.4 ? 0 : 0), Z * k);
      // colour: darker on top and back, paler under, blotches, a pale scar across the back
      const sp = sstep(0.55, 0.7, fbm3(x * 3 + 9, y * 3, z * 3));
      const scar = Math.exp(-Math.pow((y * 0.8 + x * 0.6 - 0.3) / 0.03, 2)) * sstep(0, -0.6, z) * sstep(-0.2, 0.3, y);
      let c = 1.05 - 0.28 * sstep(0.1, 1, y) - 0.12 * sstep(0.2, -0.8, z) + 0.55 * sstep(-0.05, -0.75, y) - sp * 0.3 + scar * 0.7 - sock * 0.1;
      col[i * 3] = c * 1.02; col[i * 3 + 1] = c; col[i * 3 + 2] = c * 0.98;
      void nx; void ny; void nz;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 3);
    g.computeVertexNormals();
    // a point of its surface, in the direction d of the sphere it was made from (things are set on it from this)
    GEO.mSurf = (d, inset) => {
      const l = Math.hypot(d[0], d[1], d[2]); let bi = 0, bd = -2;
      for (let i = 0; i < n; i++) { const q = U0[i]; const t = (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l; if (t > bd) { bd = t; bi = i; } }
      const pt = V(p.getX(bi), p.getY(bi), p.getZ(bi)), nn = V(g.attributes.normal.getX(bi), g.attributes.normal.getY(bi), g.attributes.normal.getZ(bi));
      return { p: pt.addScaledVector(nn, -(inset || 0)), n: nn };
    };
    return (GEO.mantle = g);
  }
  // the web round the arms' roots: a flared skirt with a scalloped edge
  function skirtGeo() {
    if (GEO.skirt) return GEO.skirt;
    const pts = []; for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push(new THREE.Vector2(1.1 + k * 2.6, -0.15 - k * 0.85 - Math.sin(k * Math.PI) * 0.15)); }
    const g = new THREE.LatheGeometry(pts, 48), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), rr = Math.hypot(x, z), k = clamp((rr - 1.1) / 2.6, 0, 1), f = 1 - k * 0.22 * (0.5 + 0.5 * Math.cos(a * 8)); p.setXYZ(i, x * f, y + k * 0.15 * Math.cos(a * 8), z * f); const c = 1.25 + k * 0.25; col[i * 3] = c; col[i * 3 + 1] = c * 0.97; col[i * 3 + 2] = c * 0.96; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return (GEO.skirt = g);
  }
  // an arm along +y from 0 to L: a tube flattened under (-z), two rows of suckers under it, skinned to NB bones
  function armGeo() {
    if (GEO.arm) return GEO.arm;
    const { NB, L, seg } = ARM, RING = 12, NS = 60;
    const pos = [], nor = [], uvs = [], cols = [], si = [], sw = [], idx = [];
    const skin = (s) => { const u = s / seg - 0.5, i0 = Math.floor(u), f = u - i0, a = clamp(i0, 0, NB - 1), b = clamp(i0 + 1, 0, NB - 1); si.push(a, b, 0, 0); sw.push(a === b ? 1 : 1 - f, a === b ? 0 : f, 0, 0); };
    const rx = (s) => ARM.r(s) * 1.1, rzUp = (s) => ARM.r(s) * 0.95, rzDn = (s) => ARM.r(s) * 0.72;
    const ring = (s, a) => { const c = Math.cos(a), sn = Math.sin(a); return [c * rx(s), s, sn * (sn >= 0 ? rzUp(s) : rzDn(s))]; };
    for (let i = 0; i <= NS; i++) {
      const s = L * Math.pow(i / NS, 0.92);
      for (let j = 0; j <= RING; j++) {
        const a = j / RING * Math.PI * 2 - Math.PI / 2, q = ring(s, a), sn = Math.sin(a);
        pos.push(q[0], q[1], q[2]);
        const nn = V(Math.cos(a) / rx(s), 0, sn / (sn >= 0 ? rzUp(s) : rzDn(s))).normalize(); nor.push(nn.x, nn.y, nn.z);
        uvs.push(j / RING, s / 1.7);
        const pale = sstep(0.1, -0.55, sn), c = 0.92 + pale * 0.55 + 0.06 * Math.sin(s * 2.3 + j);
        cols.push(c * 1.02, c * (1 - pale * 0.04), c * (1 - pale * 0.02));
        skin(s);
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < RING; j++) { const a = i * (RING + 1) + j, b = a + 1, c = a + RING + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    // the tip closed
    { const base = pos.length / 3; pos.push(0, L + 0.02, 0); nor.push(0, 1, 0); uvs.push(0.5, L / 1.7); cols.push(1, 1, 1); skin(L); const last = NS * (RING + 1); for (let j = 0; j < RING; j++) idx.push(last + j, base, last + j + 1); }
    // suckers: a short cup each, set on the underside
    const R8 = 8, add = (s, side) => {
      const r0 = ARM.r(s), rs = r0 * 0.34, a = -Math.PI / 2 + side * 0.5, q = ring(s, a), nn = V(Math.cos(a) / rx(s), 0, Math.sin(a) / rzDn(s)).normalize();
      const t1 = V(0, 1, 0), t2 = V().crossVectors(nn, t1).normalize(), h = rs * 0.55, base = pos.length / 3;
      const c0 = V(q[0], q[1], q[2]).addScaledVector(nn, -rs * 0.15);
      for (let k = 0; k <= R8; k++) {
        const an = k / R8 * Math.PI * 2, d = t1.clone().multiplyScalar(Math.cos(an)).addScaledVector(t2, Math.sin(an));
        for (const [rr, hh, cc] of [[rs * 1.05, 0, 1.25], [rs, h, 1.6], [rs * 0.62, h * 0.9, 1.7], [rs * 0.3, h * 0.35, 1.05]]) {
          const pp = c0.clone().addScaledVector(d, rr).addScaledVector(nn, hh); pos.push(pp.x, pp.y, pp.z);
          const no = nn.clone().multiplyScalar(0.6).addScaledVector(d, rr === rs * 0.62 ? -0.6 : 0.6).normalize(); nor.push(no.x, no.y, no.z);
          uvs.push(k / R8, s / 1.7); cols.push(cc * 1.04, cc * 0.96, cc * 0.94); skin(s);
        }
      }
      for (let k = 0; k < R8; k++) for (let l = 0; l < 3; l++) { const a0 = base + k * 4 + l, b0 = base + (k + 1) * 4 + l; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
    };
    for (let s = 0.55; s < L - 0.35;) {
      const r0 = ARM.r(s);
      if (s < L * 0.72) { add(s, -1); add(s + r0 * 0.5, 1); } else add(s, 0);
      s += Math.max(0.17, r0 * 1.05);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return (GEO.arm = g);
  }
  // what is left of an arm shot off: its outer part, bent, as one still shape
  function chunkGeo() {
    if (GEO.chunk) return GEO.chunk;
    const s0 = ARM.CUT * ARM.seg, L = ARM.L, RING = 10, NS = 26, pos = [], idx = [], uvs = [], cols = [];
    for (let i = 0; i <= NS; i++) {
      const k = i / NS, s = s0 + (L - s0) * k, bend = k * 2.4, cx = Math.sin(bend) * 2.2, cy = (1 - Math.cos(bend)) * -2.2 + k * 3;
      for (let j = 0; j <= RING; j++) { const a = j / RING * Math.PI * 2, r = ARM.r(s); pos.push(cx + Math.cos(a) * r * Math.cos(bend), cy + Math.cos(a) * r * Math.sin(bend) * -0.0 + (s - s0) * 0 , Math.sin(a) * r); uvs.push(j / RING, s / 1.7); const c = 0.95 + 0.5 * sstep(0.1, -0.6, Math.sin(a)); cols.push(c, c * 0.97, c * 0.96); }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < RING; j++) { const a = i * (RING + 1) + j, b = a + 1, c = a + RING + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals();
    return (GEO.chunk = g);
  }
  function barnacleGeo() {
    if (GEO.barn) return GEO.barn;
    const pts = [V(0, 0), V(1, 0), V(0.95, 0.35), V(0.62, 0.8), V(0.42, 0.86), V(0.36, 0.55)].map((v) => new THREE.Vector2(v.x, v.y));
    return (GEO.barn = new THREE.LatheGeometry(pts, 7));
  }
  function inkGeo() { return GEO.ink || (GEO.ink = (() => { const g = new THREE.CircleGeometry(1, 28); const p = g.attributes.position, r = rnd32(3); for (let i = 1; i < p.count; i++) { const k = 0.78 + r() * 0.3; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, 0); } g.rotateX(-Math.PI / 2); return g; })()); }
  function globGeo() { return GEO.glob || (GEO.glob = new THREE.IcosahedronGeometry(0.42, 2)); }
  function drumGeo() { return GEO.drum || (GEO.drum = (() => { const g = new THREE.CylinderGeometry(0.85, 0.9, 1.5, 14, 2); const p = g.attributes.position, r = rnd32(4); for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.7) p.setY(i, y + (r() - 0.5) * 0.35); else if (y < -0.7) p.setY(i, y + (r() - 0.5) * 0.25); } g.computeVertexNormals(); return g; })()); }

  // ---------------------------------------------------------------- colours of each individual (k = 0 the first; 1, 2 in a group)
  const VAR = [
    { skin: 0x9a4a36, eye: 0xffb030, rage: 0x6a1410, glow: 0xff4a20, weed: 0x3d5a2a, iris: 0xffffff },
    { skin: 0x5e8a86, eye: 0x8ff0d8, rage: 0x163848, glow: 0x30d0ff, weed: 0x2c4a3a, iris: 0x9ff8ff },
    { skin: 0x86669e, eye: 0xff78c8, rage: 0x2e1040, glow: 0xc040ff, weed: 0x3a3a30, iris: 0xffc8f0 },
  ];
  const TELE = 0x40d0c0, INKC = 0x7040c0;
  // what it tells you (each said on every screen: the index and a count on a node under its root, read as sent - see say())
  const SAY = ['🌊 大蛸が怒り狂う', '🌊 頭が下がった', '🌊 伸びた腕を撃て', '⚠ 薙ぎ払い — 跳べ！', '⚠ 薙ぎ払い — しゃがめ！', '⚠ 渦 — 引き込まれるな！'];
  const PUD_R = 5.2; // (the pool it brings where there is no basin)
  const BODY_K = 1.25; // (the head and mantle a quarter over the size they are modelled at)

  // ---------------------------------------------------------------- install (after every script of the page: the guardians' files
  // are later in it than this one)
  function install() {
    const BS = G.bosses, U = G.U, LG = G.LevelGen, H = LG && LG._;
    if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player;
    const { mat, mesh, joint } = BS.h;
    // ---- the hall
    if (H && H.ARENA) {
      H.ARENA.cistern = cistern;
      const bst = LG.bossStyle;
      LG.bossStyle = function (bossId) { if (bossId === ID) return { facade: 'ruin', arena: 'cistern' }; return bst.apply(this, arguments); };
      const fl0 = H.floors;
      H.floors = function (w, W, D, pit, mk) {
        if (!pit && w && w.bossStyle && w.bossStyle.arena === 'cistern' && W === 76) { pit = new Uint8Array(W * D); for (let z = PZ0; z < PZ1; z++) for (let x = PX0; x < PX1; x++) pit[z * W + x] = 1; }
        return fl0.call(this, w, W, D, pit, mk);
      };
      const ad0 = H.arenaDressing;
      H.arenaDressing = function (w) {
        if (!(w && w.fbPool)) return ad0.apply(this, arguments);
        const own = Object.prototype.hasOwnProperty.call(w, 'boxFree'), bf = w.boxFree;
        const keep = (x0, z0, x1, z1) => (x1 > PX0 - 3 && x0 < PX1 + 3 && z1 > PZ0 - 3 && z0 < PZ1 + 3) || WELLS.some(([x, z]) => x1 > x - 3 && x0 < x + 3 && z1 > z - 3 && z0 < z + 3);
        w.boxFree = function (x0, y0, z0, x1, y1, z1) { return !keep(x0, z0, x1, z1) && (!bf || bf.call(w, x0, y0, z0, x1, y1, z1)); };
        try { return ad0.apply(this, arguments); } finally { if (own) w.boxFree = bf; else delete w.boxFree; }
      };
    }

    // ================================================================ the guardian
    class Devilfish extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { attacks: ATK, radius: 3.2 };
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = NUM.phase;
        this.bloodColor = 0x1c1026;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        const pool = world.fbPool;
        // (a hall without its basin - extra's last area: the floor that falls away, bossabyss.js - it brings a pool of its own: a round of
        // dark water about its body, on whatever floor it stands; its arms go down into that, it never leaves it)
        this.own = !pool;
        this.wy = pool ? WY : 0.03; this.bed = this.wy - 1.6;
        this.pool = pool || { x0: world.arenaCenter.x - PUD_R, x1: world.arenaCenter.x + PUD_R, z0: world.arenaCenter.z - PUD_R, z1: world.arenaCenter.z + PUD_R, wy: this.wy, bed: this.bed, cx: world.arenaCenter.x, cz: world.arenaCenter.z, wells: [], pillars: [] };
        this.root.position.set(this.pool.cx, 0, this.pool.cz);
        this.pos.set(this.pool.cx, 0, this.pool.cz);
        this.yaw = 0; this.lift = -6; this.lean = 0; this.roll = 0; this.breath = 0; this.lookK = 0;
        this.state = 'intro'; this.introT = 0; this.cut = 0; this.slumpT = 0; this.under = false; this.last = null; this.dmgWin = []; this.flinchT = 0; this.flinchCd = 0;
        this.var = VAR[0]; this.vk = 0; this.mbN = BS._mbN || 1;
        this.objs = { globs: [], drums: [], chunks: [], puddles: [] };
        this.build();
        this.buildArms();
        // the body: the mantle and the eyes (a head hit); arms come after it in the list, in a fixed order
        const J = this.J;
        this.main = this.part({ name: def.name, blood: this.bloodColor, radius: 3.2, height: 5, hitW: [
          { n: J.mantle, r: 2.5, part: 'body', o: V(0, 0.9, 0.2) }, { n: J.mantle, r: 2.7, part: 'body', o: V(0, 2.6, -1.1) }, { n: J.mantle, r: 2.0, part: 'body', o: V(0, 3.9, -2.2) },
          { n: J.eyes[0].g, r: 0.72, part: 'head' }, { n: J.eyes[1].g, r: 0.72, part: 'head' },
        ] });
        this.main.noFalloff = true;
        this.main.isInvuln = () => this.state === 'intro' || this.flag(1);
        this.main.dmgMul = () => (this.flag(0) ? NUM.slumpMul : 1);
        const boss = this;
        for (const a of this.arms) {
          const p = this.part({ name: '大蛸の腕', shared: false, blood: this.bloodColor, radius: 0.7, height: 1.2,
            hitW: [3, 5, 7, 9, 11, 13].map((j) => ({ n: a.bones[j], r: ARM.r(j * ARM.seg) + 0.32, part: 'body', o: V(0, ARM.seg * 0.5, 0) })) });
          Object.defineProperty(p, 'maxHp', { configurable: true, get: () => boss.maxHp * NUM.armK });
          Object.defineProperty(p, 'hp', { configurable: true, get: () => a.hpK * boss.maxHp * NUM.armK, set: (v) => {
            const mx = boss.maxHp * NUM.armK, cur = a.hpK * mx; a.hpK = clamp(v / (mx || 1), 0, 1);
            const d = cur - a.hpK * mx; if (d > 0) boss.armHurt(a, d);
          } });
          p.noFalloff = true;
          p.dmgMul = () => (a.c3n.visible ? 1 : NUM.plantMul); // (an arm lying where it struck: its control point hidden says so on every machine)
          p.alive = !a.hidden;
          a.part = p;
        }
        if (G.Elem && G.Elem.BOSS && !G.Elem.BOSS[ID]) G.Elem.BOSS[ID] = ['water', 'volt'];
        this.setVariant(0);
        this.introPose();
      }
      // a flag of the guardian's state, kept on a node under the root so that a guest reads it too: 0 the head is down, 1 under water
      flag(i) { const p = this.J.st.position; return (i === 0 ? p.x : i === 1 ? p.y : p.z) > 0.5; }
      setFlag(i, on) { const p = this.J.st.position; if (i === 0) p.x = on ? 1 : 0; else if (i === 1) p.y = on ? 1 : 0; else p.z = on ? 1 : 0; }
      phaseText() { return ''; }
      rate() { const cap = [1.05, 1.12, 1.2, 1.3][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.tempo * (this.phase === 3 ? 1.16 : this.phase === 2 ? 1.08 : 1), cap); }
      atkRate() { return this.rate(); }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src, pos, elem || 'water'); }
      // ---------------------------------------------------------------- the body
      build() {
        const r = this.root, J = (this.J = {});
        const T = skinTex();
        const skin = (this.mSkin = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: T ? 1 : 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.32, emissive: 0x000000, emissiveIntensity: 0 }));
        if (T) { skin.map = T.map; skin.normalMap = T.normalMap; skin.roughnessMap = T.orm; skin.emissiveMap = T.map; skin.normalScale = new THREE.Vector2(1.3, 1.3); skin.userData.uvk = 1; }
        this.mEye = mat('#000', { emissive: 0xffb030, emissiveIntensity: 0.85, emissiveMap: irisTex(), roughness: 0.2 });
        // (the small parts made without colours of their own: the same skin, no vertex colours)
        const skinP = (this.mSkinP = skin.clone()); skinP.vertexColors = false; skinP.color.setHex(0xffffff);
        this.mSclera = mat('#2a201a', { roughness: 0.12, metalness: 0.1 });
        this.mCornea = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false });
        this.mPupil = mat('#050304', { roughness: 0.3 });
        const iron = mat('#5a4030', { roughness: 0.85, metalness: 0.5 }), steel = mat('#6a6a68', { roughness: 0.45, metalness: 0.85 });
        { const t = G.GFX && G.GFX.tex ? G.GFX.tex('castIron') : null; if (t) { iron.map = t.map; iron.normalMap = t.normalMap; iron.roughnessMap = t.orm; iron.userData.uvk = 1; } }
        this.mWeed = new THREE.MeshStandardMaterial({ color: 0x3d5a2a, roughness: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
        const barnM = mat('#7c7a6c', { roughness: 0.95 });
        // root (fixed at the basin's middle) -> body (where it swims, its facing) -> tilt (its lean) -> the parts
        J.body = joint(r); J.tilt = joint(J.body); J.tilt.scale.setScalar(BODY_K);
        J.mantle = joint(J.tilt);
        J.mantleM = mesh(J.mantle, mantleGeo(), skin, 1, 1, 1);
        J.skirt = mesh(J.tilt, skirtGeo(), skin, 1, 1, 1, 0, -0.35, 0.3);
        // barnacles in crusts over the back and the crown
        {
          const g = mantleGeo(), p = g.attributes.position, nrm = g.attributes.normal, rr = rnd32(41), n = 54;
          const im = new THREE.InstancedMesh(barnacleGeo(), barnM, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
          let k = 0;
          for (let tries = 0; k < n && tries < 4000; tries++) {
            const i = Math.floor(rr() * p.count), y = p.getY(i), z = p.getZ(i);
            if (y < 1.6 || z > 0.2) continue;
            const cl = N3(p.getX(i) * 1.3 + 5, y * 1.3, z * 1.3); if (cl < 0.52) continue;
            const nn = V(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).normalize(), s = 0.07 + rr() * 0.13;
            q.setFromUnitVectors(up, nn);
            m4.compose(V(p.getX(i), y, z).addScaledVector(nn, -0.02), q, V(s, s * (0.7 + rr() * 0.6), s)); im.setMatrixAt(k++, m4);
          }
          im.count = k; im.castShadow = true; J.mantle.add(im);
        }
        // an old helm stuck in the flesh of its left side, a broken sword in its back, a length of chain from the hilt
        {
          const sf = (d, k) => mantleGeo() && GEO.mSurf(d, k);
          const hs = sf([-0.85, 0.35, -0.4], 0.3), hg = joint(J.mantle, hs.p.x, hs.p.y, hs.p.z); hg.quaternion.setFromUnitVectors(V(0, 1, 0), hs.n); hg.rotateY(0.6); hg.rotateZ(0.35);
          mesh(hg, new THREE.CylinderGeometry(0.5, 0.56, 0.8, 14, 1, true), iron, 1, 1, 1);
          mesh(hg, new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), iron, 1, 0.55, 1, 0, 0.4, 0);
          mesh(hg, G.Props.PG.box, mat('#0a0806'), 0.62, 0.07, 0.2, 0, 0.12, 0.42);
          mesh(hg, G.Props.PG.box, iron, 0.08, 0.6, 0.12, 0, 0.05, 0.52);
          const ss = sf([0.3, 0.6, -0.75], 0.5), sg = joint(J.mantle, ss.p.x, ss.p.y, ss.p.z); sg.quaternion.setFromUnitVectors(V(0, 1, 0), ss.n.clone().add(V(0.3, 0.2, 0)).normalize());
          mesh(sg, G.Props.PG.box, steel, 0.12, 1.5, 0.025, 0, 0.75, 0);
          mesh(sg, G.Props.PG.box, iron, 0.55, 0.08, 0.09, 0, 1.5, 0);
          mesh(sg, new THREE.CylinderGeometry(0.045, 0.05, 0.42, 8), mat('#2a1a10', { roughness: 0.9 }), 1, 1, 1, 0, 1.75, 0);
          const lg = new THREE.TorusGeometry(0.11, 0.032, 6, 10);
          for (let i = 0; i < 10; i++) { const t = i / 9, q = sf([0.3 + t * 0.55, 0.55 - t * 0.75, -0.75 + t * 0.35], -0.06).p; mesh(J.mantle, lg, iron, 1, 1, 1, q.x, q.y, q.z, 0.3 + i * 0.4, i % 2 ? Math.PI / 2 : 0, 0.4); }
        }
        // weed hanging from the crown and the sides
        J.weeds = [];
        { const wg = new THREE.PlaneGeometry(0.22, 2.2, 1, 6); wg.translate(0, -1.1, 0); const pw = wg.attributes.position; for (let i = 0; i < pw.count; i++) { const y = pw.getY(i); pw.setX(i, pw.getX(i) * (1 - (-y) * 0.25) + Math.sin(y * 3) * 0.06); pw.setZ(i, Math.sin(-y * 2.4) * 0.12); } wg.computeVertexNormals();
          for (const [dx, dy, dz, ry, s] of [[-0.5, 0.55, -0.6, 0.4, 1], [0.55, 0.45, -0.7, -0.6, 1.2], [-0.15, 0.85, -0.5, 0.1, 0.9], [0.9, 0.2, -0.3, -1.2, 0.8], [-0.9, 0.15, 0.1, 1.3, 0.85], [0.15, 0.95, -0.3, 0.3, 0.7]]) {
            const q = GEO.mSurf([dx, dy, dz], 0.05).p, j = joint(J.mantle, q.x, q.y, q.z); j.rotation.y = ry; const m = mesh(j, wg, this.mWeed, s, s, s); m.castShadow = false; J.weeds.push(j);
          } }
        // the eyes: a ball in a socket, a gold iris with a bar pupil, a wet cornea, two lids
        J.eyes = [];
        for (const sx of [-1, 1]) {
          const es = GEO.mSurf(EYE_D[sx < 0 ? 0 : 1], 0.3), so = joint(J.mantle, es.p.x, es.p.y, es.p.z); so.rotation.set(-0.25, sx * 0.62, 0);
          const g = joint(so); const e = { so, g, sx };
          mesh(g, new THREE.SphereGeometry(0.56, 24, 16), this.mSclera, 1, 1, 1);
          const iris = mesh(g, new THREE.CircleGeometry(0.4, 28), this.mEye, 1, 1, 1, 0, 0, 0.545); iris.castShadow = false;
          const pup = mesh(g, new THREE.CircleGeometry(1, 20), this.mPupil, 0.25, 0.055, 1, 0, 0, 0.549); pup.castShadow = false;
          const cor = mesh(g, new THREE.SphereGeometry(0.6, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), this.mCornea, 1, 1, 1, 0, 0, 0, Math.PI / 2, 0, 0); cor.castShadow = false;
          e.lu = joint(so); e.ll = joint(so);
          const lidG = new THREE.SphereGeometry(0.64, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2);
          mesh(e.lu, lidG, skinP, 1, 1, 1.02); mesh(e.ll, lidG, skinP, 1, 0.9, 1.02, 0, 0, 0, Math.PI, 0, 0);
          // a ridge of skin over the eye
          mesh(so, new THREE.TorusGeometry(0.62, 0.17, 8, 18, Math.PI * 1.1), skinP, 1, 1, 1.3, 0, 0.05, -0.05, 0, 0, -0.05 + Math.PI * -0.05);
          J.eyes.push(e);
        }
        // the funnel on its left side, under the eye
        { const q = GEO.mSurf([-0.9, -0.35, 0.25], 0.15).p; J.siphon = joint(J.mantle, q.x, q.y, q.z); } J.siphon.rotation.set(0.2, -1.3, 0);
        { const tg = new THREE.CylinderGeometry(0.36, 0.55, 1.4, 14, 3, true); tg.rotateX(Math.PI / 2); tg.translate(0, 0, 0.6); mesh(J.siphon, tg, skinP, 1, 1, 1); const lip = mesh(J.siphon, new THREE.TorusGeometry(0.36, 0.08, 8, 16), skinP, 1, 1, 1, 0, 0, 1.3); lip.castShadow = false; }
        // the state flags (see flag()), the arms' controls, and the things it makes
        if (this.own) { const w0 = this.world.mats && this.world.mats.water, wm = new THREE.MeshStandardMaterial({ color: 0x13302f, roughness: 0.07, metalness: 0, envMapIntensity: 0.35, normalMap: (w0 && w0.normalMap) || null }); if (wm.normalMap) wm.normalScale.set(0.35, 0.35); J.pud = mesh(r, new THREE.CircleGeometry(PUD_R, 48).rotateX(-Math.PI / 2), wm, 1, 1, 1, 0, this.wy, 0); J.pud.castShadow = false; J.pud.receiveShadow = true; J.pudRim = mesh(r, new THREE.RingGeometry(PUD_R - 0.1, PUD_R + 0.6, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050a0c, transparent: true, opacity: 0.55, depthWrite: false }), 1, 1, 1, 0, this.wy - 0.01, 0); J.pudRim.castShadow = false; }
        J.st = joint(r); J.clk = joint(r); J.say = joint(r); this._sayN = 0; // (the clock of the arms' waves, sent with the rest: a guest's waves in step with the host's)
        J.wake = mesh(r, new THREE.RingGeometry(2.6, 4.6, 40, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: foamTex(), color: 0x9fd0c8, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }), 1, 1, 1, 0, this.wy + 0.05, 0);
        J.wake.castShadow = false;
        J.vortex = mesh(r, new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: foamTex(), color: 0x8fd8cc, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), 0.01, 1, 0.01, 0, this.wy + 0.07, 0);
        J.vortex.castShadow = false; J.vortex.visible = false;
        this.mInk = mat('#0b0812', { roughness: 0.12, metalness: 0.1 });
        const inkPud = new THREE.MeshStandardMaterial({ color: 0x07050c, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
        const mkM = new THREE.MeshBasicMaterial({ map: splatTex(), alphaMap: splatTex(), color: 0x14061e, transparent: true, opacity: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
        for (let i = 0; i < 6; i++) { const m = mesh(r, globGeo(), this.mInk, 1, 1, 1); m.visible = false; const mk = mesh(r, new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mkM, 1, 1, 1); mk.visible = false; mk.castShadow = false; mk.renderOrder = 12; this.objs.globs.push({ m, mk, live: false, v: V() }); }
        for (let i = 0; i < 6; i++) { const m = mesh(r, inkGeo(), inkPud, 1, 1, 1); m.visible = false; m.castShadow = false; m.receiveShadow = true; this.objs.puddles.push({ m, t: 0, life: 0, r: 2 }); }
        const stoneM = mat('#7a7468', { roughness: 0.9 }); { const t = G.GFX && G.GFX.tex ? G.GFX.tex('rock') : null; if (t) { stoneM.map = t.map; stoneM.normalMap = t.normalMap; stoneM.roughnessMap = t.orm; stoneM.userData.uvk = 1; } }
        this.mStone = stoneM;
        for (let i = 0; i < 2; i++) { const m = mesh(r, drumGeo(), stoneM, 1, 1, 1); m.visible = false; this.objs.drums.push({ m, state: 'off', v: V(), t: 0 }); }
        for (let i = 0; i < 2; i++) { const m = mesh(r, chunkGeo(), skin, 1, 1, 1); m.visible = false; this.objs.chunks.push({ m, t: 9, v: V(), av: V() }); }
        J.inkCloud = mesh(r, new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05030a, transparent: true, opacity: 0, depthWrite: false }), 1, 1, 1, 0, this.wy + 0.06, 0);
        J.inkCloud.castShadow = false; J.inkCloud.visible = false;
      }
      // ---------------------------------------------------------------- the arms
      // eight round the body (their roots on the web), two that come up out of the wells (the last phase; the first of a group only)
      buildArms() {
        const T = this.root, NB = ARM.NB;
        this.rig = new THREE.Group(); this.rig.name = 'fbArms';
        G.scene.add(this.rig);
        this.arms = [];
        for (let i = 0; i < 10; i++) {
          const well = i >= 8, th = well ? 0 : (i + 0.5) / 8 * Math.PI * 2;
          const bones = []; let prev = null;
          for (let j = 0; j < NB; j++) { const b = new THREE.Bone(); b.position.y = j ? ARM.seg : 0; if (prev) prev.add(b); bones.push(b); prev = b; }
          const m = new THREE.SkinnedMesh(armGeo(), this.mSkin); m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
          this.rig.add(m);
          const ctl = joint(T), c1n = joint(T), c2n = joint(T), c3n = joint(T);
          const a = { i, well, th, bones, mesh: m, ctl, c1n, c2n, c3n, P: [], Pp: [], T: [], vv: [], R: V(), rl: well ? null : V(Math.sin(th) * 1.55, -0.45, Math.cos(th) * 1.55 + 0.3),
            hpK: 1, hidden: well || i === 3 || i === 4, busy: null, regrowT: 0, g: 1, grabDmg: 0, lastSplash: 0, lastRip: 0, wrap: null, seed: (i * 1.73) % 6.28, liftT: 2 + i * 0.7, lift: 0 };
          if (well) { const wl = this.pool.wells[i - 8]; a.wellP = wl ? V(wl.x, 0, wl.z) : null; if (!wl) a.dead = true; }
          for (let j = 0; j <= NB; j++) { a.P.push(V()); a.Pp.push(V()); a.T.push(V()); a.vv.push(V(0, -1, 0)); }
          ctl.position.set(0.3, 0, 6); ctl.scale.setScalar(1);
          this.arms.push(a);
        }
      }
      // the world point an arm grows from
      armRoot(a, out) {
        if (a.well) { const w = a.wellP || this.pos; return out.set(w.x, this.wy, w.z); }
        return this.J.tilt.localToWorld(out.copy(a.rl));
      }
      // set an arm's curve: control points in the world, the wave on it, a coil (radius) round c3, how fast it follows, its tip's curl
      setCtl(a, c1, c2, c3, amp, coil, rate, curl) {
        const o = this.root.position;
        a.c1n.position.set(c1.x - o.x, c1.y, c1.z - o.z); a.c2n.position.set(c2.x - o.x, c2.y, c2.z - o.z); a.c3n.position.set(c3.x - o.x, c3.y, c3.z - o.z);
        a.ctl.position.set(amp || 0, coil || 0, rate || 6);
        a.c1n.scale.setScalar(curl == null ? 1 : Math.max(0.01, curl));
      }
      // ---- the chain: the same on every machine (from the controls)
      simArm(a, dt, snap) {
        const NB = ARM.NB, o = this.root.position, R = this.armRoot(a, a.R);
        const amp = a.ctl.position.x, coil = a.ctl.position.y, rate = a.ctl.position.z || 6, g = clamp(a.ctl.scale.x, 0.02, 1), curl = a.c1n.scale.x;
        a.mesh.visible = a.ctl.visible;
        if (!a.mesh.visible) return;
        const c1 = V(a.c1n.position.x + o.x, a.c1n.position.y, a.c1n.position.z + o.z), c2 = V(a.c2n.position.x + o.x, a.c2n.position.y, a.c2n.position.z + o.z);
        const c3 = V(a.c3n.position.x + o.x, a.c3n.position.y, a.c3n.position.z + o.z);
        let E = c3;
        if (coil > 0.05) { const d = V(c2.x - c3.x, 0, c2.z - c3.z); if (d.lengthSq() < 1e-4) d.set(1, 0, 0); d.normalize(); E = c3.clone().addScaledVector(d, coil); }
        // the curve sampled, and its length so far at each sample
        const K = 18, pts = this._pts || (this._pts = Array.from({ length: K + 1 }, () => V())), len = this._len || (this._len = new Float32Array(K + 1));
        for (let k = 0; k <= K; k++) { const u = k / K, iu = 1 - u, b0 = iu * iu * iu, b1 = 3 * iu * iu * u, b2 = 3 * iu * u * u, b3 = u * u * u; pts[k].set(R.x * b0 + c1.x * b1 + c2.x * b2 + E.x * b3, R.y * b0 + c1.y * b1 + c2.y * b2 + E.y * b3, R.z * b0 + c1.z * b1 + c2.z * b2 + E.z * b3); len[k] = k ? len[k - 1] + pts[k].distanceTo(pts[k - 1]) : 0; }
        const tot = len[K], segs = (j) => (j > ARM.CUT ? ARM.seg * g : ARM.seg);
        let s = 0, kk = 1; const tEnd = V().subVectors(pts[K], pts[K - 1]).normalize();
        const side = V().crossVectors(tEnd, V(0, 1, 0)); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
        const ph = this.J.clk.position.x * 3.1 + a.seed, lat = V(), tmp = V(), dir = tEnd.clone();
        let phi0 = 0, cc = null;
        if (coil > 0.05) { cc = c3; phi0 = Math.atan2(E.z - c3.z, E.x - c3.x); }
        for (let j = 0; j <= NB; j++) {
          if (j) s += segs(j);
          const T = a.T[j];
          if (s <= tot) {
            while (kk < K && len[kk] < s) kk++;
            const f = (s - len[kk - 1]) / Math.max(1e-5, len[kk] - len[kk - 1]);
            T.lerpVectors(pts[kk - 1], pts[kk], f);
            lat.subVectors(pts[kk], pts[kk - 1]).normalize();
          } else if (cc) {
            const e = s - tot, phi = phi0 + e / coil * (a.i % 2 ? 1 : -1);
            T.set(cc.x + Math.cos(phi) * coil, cc.y + e * 0.16, cc.z + Math.sin(phi) * coil);
            lat.set(-Math.sin(phi), 0, Math.cos(phi));
          } else {
            // past the curve: on along its end, curling (down and in) towards the tip
            const e = s - tot; dir.applyAxisAngle(side, -curl * 0.22 * Math.min(1, e / 3 + 0.25));
            T.copy(j ? a.T[j - 1] : R).addScaledVector(dir, segs(j));
            lat.copy(dir);
          }
          // the wave down the arm (its tip moves most)
          if (amp > 0 && j > 0) {
            const k = Math.pow(j / NB, 0.9);
            tmp.crossVectors(lat, V(0, 1, 0)); if (tmp.lengthSq() < 1e-4) tmp.set(1, 0, 0); tmp.normalize();
            T.addScaledVector(tmp, amp * k * Math.sin(ph - j * 0.55)).y += amp * 0.55 * k * Math.cos(ph * 0.8 - j * 0.5);
          }
        }
        // follow: the root at once, the rest with a lag that grows to the tip
        const P = a.P;
        for (let j = 0; j <= NB; j++) {
          a.Pp[j].copy(P[j]);
          if (snap) P[j].copy(a.T[j]);
          else { const k = 1 - Math.exp(-rate * (1 - 0.55 * j / NB) * dt); P[j].lerp(a.T[j], k); }
        }
        P[0].copy(R);
        const pl = this.pool, pil = this.world.fbPillars || pl.pillars || [];
        const keepLen = () => { for (let j = 1; j <= NB; j++) { const d = tmp.subVectors(P[j], P[j - 1]), l = d.length() || 1e-5; P[j].copy(P[j - 1]).addScaledVector(d, segs(j) / l); } };
        keepLen();
        // the floor, the basin, the wells, the pillars
        for (let j = 1; j <= NB; j++) {
          const p = P[j], rr = ARM.r(j * ARM.seg) * (j > ARM.CUT ? g : 1);
          const inPool = this.inP(p.x, p.z, -0.15);
          const inWell = a.well && a.wellP && Math.hypot(p.x - a.wellP.x, p.z - a.wellP.z) < WELL_R * 0.8;
          const floor = inPool ? pl.bed + rr : inWell ? -3 : (a.well && a.wellP && Math.hypot(p.x - a.wellP.x, p.z - a.wellP.z) < WELL_R + 0.1 ? WELL_TOP + rr : rr * 0.8);
          if (p.y < floor) p.y = floor;
          for (const q of pil) {
            if (p.y > q.top) continue;
            const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), m = q.r * 1.25 + rr;
            if (d < m && d > 1e-4) { p.x = q.x + dx / d * m; p.z = q.z + dz / d * m; }
          }
        }
        keepLen();
        // the bones: each points at the next point, its underside (the suckers) towards the inside of the bend
        const bq = this._bq || (this._bq = new THREE.Quaternion()), Q = this._Q || (this._Q = new THREE.Quaternion()), Qp = this._Qp || (this._Qp = new THREE.Quaternion()), M = this._M || (this._M = new THREE.Matrix4());
        const ty = V(), vz = V(), vx = V(), cv = V();
        a.mesh.position.copy(R);
        Qp.identity();
        for (let j = 0; j < NB; j++) {
          ty.subVectors(P[j + 1], P[j]).normalize();
          const jn = Math.min(NB - 1, Math.max(1, j));
          cv.subVectors(P[jn + 1], P[jn]).sub(tmp.subVectors(P[jn], P[jn - 1]));
          cv.addScaledVector(ty, -cv.dot(ty));
          const vv = a.vv[j];
          if (cv.lengthSq() > 1e-4 * ARM.seg * ARM.seg) { cv.normalize(); vv.lerp(cv, snap ? 1 : 1 - Math.exp(-8 * dt)); }
          else vv.lerp(tmp.set(0, -1, 0), snap ? 1 : 1 - Math.exp(-2 * dt));
          if (j > 0) vv.lerp(a.vv[j - 1], 0.35);
          vv.addScaledVector(ty, -vv.dot(ty)); if (vv.lengthSq() < 1e-6) vv.set(0, -1, 0).addScaledVector(ty, -ty.y); vv.normalize();
          vz.copy(vv).negate(); vx.crossVectors(ty, vz).normalize(); vz.crossVectors(vx, ty);
          M.makeBasis(vx, ty, vz); Q.setFromRotationMatrix(M);
          bq.copy(Qp).invert().multiply(Q);
          const b = a.bones[j]; b.quaternion.copy(bq);
          b.position.y = j ? segs(j) / (j > ARM.CUT + 1 ? g : 1) : 0;
          b.scale.setScalar(j === ARM.CUT + 1 ? g : 1);
          Qp.copy(Q);
        }
      }
      // a quick settle (the pose made at once, not followed into)
      snapArms() { this.root.updateMatrixWorld(true); for (const a of this.arms) { a.ctl.visible = !a.hidden; this.idleArm(a, 0); this.simArm(a, 0.016, true); for (let k = 0; k < 4; k++) this.simArm(a, 0.25); } this.rig.updateMatrixWorld(true); }
      // the codex's pose: out of the water, the arms spread
      showPose() { this.lift = 0; this.under = false; this.state = 'fight'; for (const a of this.arms) a.hidden = a.well; this.poseBody(0.016, true); this.snapArms(); }
      introPose() { this.lift = -6.5; this.poseBody(0.016, true); for (const a of this.arms) { a.ctl.visible = false; } this.snapArms(); for (const a of this.arms) a.mesh.visible = false; }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        if (!this.home) this.home = this.pos.clone(); // (where it settled: a group's place, the last area's floor)
        if (this.flinchCd > 0) this.flinchCd -= dt;
        this.groupLook();
        if (this.state === 'intro') this.tickIntro(dt);
        else {
          this.watch(dt);
          if (this.state === 'slump') this.tickSlump(dt);
          else {
            this.cd -= dt * this.rate();
            if (this.act) {
              const a = this.act; a.t += dt * this.rate();
              G.fx.teleK = this.rate();
              let done = true;
              try { const fn = this['a_' + a.k]; done = !fn || fn.call(this, a, dt); } catch (e) { console.error(e); done = true; } finally { G.fx.teleK = 1; }
              if (done && this.act === a) this.end();
            } else { this.drift(dt); if (this.cd <= 0 && !(this.graceT > 0)) this.choose(); }
            if (this.graceT > 0) this.graceT -= dt;
          }
          this.tickWells(dt);
        }
        this.J.clk.position.x = this.t % 600;
        this.tickArms(dt);
        this.tickObjs(dt);
        this.poseBody(dt);
        this.vis(dt);
        this.updateHits();
        this.bar();
      }
      // a guest's copy: the body comes from the host, the arms are worked out here from their controls
      puppetTick(dt) {
        this._pup = true; this.t += dt; this.groupLook();
        if (this.state === 'intro') { this.introT += dt; if (this.introT > 6.2) this.state = 'fight'; } // (a guest's own clock of the opening: the eyes open with it)
        // the arms' controls and their clock as sent, not eased in after them: the chain's own follow is the only lag, as on the host,
        // so a blow's arm comes down on the warning when the host's does
        const put = (n) => { const q = this.sent(n); if (q) n.position.set(q[1], q[2], q[3]); };
        put(this.J.clk); for (const a of this.arms) { put(a.c1n); put(a.c2n); put(a.c3n); put(a.ctl); }
        const w = this.sent(this.J.say);
        if (w && w[2] !== this._sayN) { if (this._sayN > 0 || this.t > 1) this.show(Math.round(w[1])); this._sayN = w[2]; }
        this.root.updateMatrixWorld(true); this.vis(dt);
      }
      // a word for every screen: shown here, and its index and a count put on J.say for a guest (puppetTick)
      say(i) { if (this._pup) return; this.show(i); this._sayN++; this.J.say.position.set(i, this._sayN, 0); }
      show(i) { if (i === 99) G.ui.banner(this.def.name, '— 沈んだ水槽の底から —', true); else if (SAY[i]) G.ui.toastSmall(SAY[i]); }
      // a node's pose as the host last sent it (not the eased one): what must land where the host's lands reads this
      sent(n) { const N = this._kNodes, Q = this._kPose; if (!N || !Q) return null; if (!this._kIx || this._kIx.size !== N.length) this._kIx = new Map(N.map((x, i) => [x, i])); const i = this._kIx.get(n); return i == null ? null : Q[i]; }
      // one of a group: its colours and its own part of the basin
      groupLook() { const i = this.mbI | 0; if (this.vk !== i) this.setVariant(i); }
      updateHits() {
        this.root.updateMatrixWorld(true); this.rig.updateMatrixWorld(true);
        for (const p of this.parts) {
          for (const h of p.hitW) if (h.n) h.w.copy(h.o).applyMatrix4(h.n.matrixWorld);
          if (p.hitW.length) { p.centerRef.copy(p.hitW[0].w); p.pos.copy(p.hitW[0].w); p.pos.y -= p.height * 0.5; }
        }
      }
      // ---- the body's pose (on the host; a guest is sent it)
      poseBody(dt, snap) {
        const J = this.J, o = this.root.position, P = Pl();
        const k = snap ? 1 : 1 - Math.exp(-6 * dt);
        this.liftV = this.liftV == null ? this.lift : this.liftV + (this.lift - this.liftV) * (snap ? 1 : 1 - Math.exp(-(this.liftRate || 3) * dt));
        this.breath += dt * (this.act ? 2.4 : 1.6);
        const bob = Math.sin(this.t * 1.3) * 0.1 + Math.sin(this.t * 0.47) * 0.06;
        J.body.position.set(this.pos.x - o.x, this.wy + this.liftV + bob, this.pos.z - o.z);
        J.body.rotation.y = this.yaw;
        J.tilt.rotation.x = U.damp(J.tilt.rotation.x, this.lean + Math.sin(this.t * 0.8) * 0.03, 5, snap ? 10 : dt);
        J.tilt.rotation.z = U.damp(J.tilt.rotation.z, this.roll + Math.sin(this.t * 0.6) * 0.04, 4, snap ? 10 : dt);
        const br = 1 + Math.sin(this.breath) * 0.035 + (this.inflate || 0);
        J.mantle.scale.set(br, 1 + Math.sin(this.breath) * 0.02 + (this.inflate || 0) * 0.6, br);
        this.inflate = U.damp(this.inflate || 0, 0, 3, dt);
        // the eyes follow you; they blink now and then (and close tight when it is hurt or dying)
        const tgt = P ? P.pos.clone().setY(P.pos.y + 1.4) : null;
        for (const e of J.eyes) {
          if (tgt) { const l = e.so.worldToLocal(tgt.clone()); const yw = clamp(Math.atan2(l.x, l.z), -0.7, 0.7), pt = clamp(-Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.5, 0.5); e.g.rotation.y = U.damp(e.g.rotation.y, yw, 6, snap ? 10 : dt); e.g.rotation.x = U.damp(e.g.rotation.x, pt, 6, snap ? 10 : dt); }
          const blink = (this.t % 4.3) < 0.14 ? 1 : 0, shut = this.dead ? 1 : this.flinchT > 0 ? 0.85 : this.flag(0) ? 0.45 : this.state === 'intro' && this.introT < 4 ? 1 : blink;
          e.open = U.damp(e.open == null ? 1 : e.open, 1 - shut, 18, snap ? 10 : dt);
          e.lu.rotation.x = -0.15 - (1 - e.open) * 1.25 + Math.PI * -0.0; e.ll.rotation.x = 0.2 + (1 - e.open) * 0.75;
          e.lu.rotation.x = -(Math.PI / 2) + 0.55 + (1 - e.open) * 0.95; e.ll.rotation.x = (Math.PI / 2) - 0.75 - (1 - e.open) * 0.6;
        }
        // the funnel pulses; the weed sways
        J.siphon.scale.setScalar(1 + Math.sin(this.breath * 1.3) * 0.06 + (this.spitK || 0) * 0.35);
        this.spitK = U.damp(this.spitK || 0, 0, 5, dt);
        J.weeds.forEach((w, i) => { w.rotation.x = Math.sin(this.t * 1.1 + i * 1.7) * 0.18 + 0.08; w.rotation.z = Math.sin(this.t * 0.8 + i) * 0.14; });
        // the foam round the body at the waterline
        const wk = this.under || this.liftV < -2.5 ? 0.01 : 1;
        J.wake.position.set(J.body.position.x, this.wy + 0.05, J.body.position.z);
        if (J.pud) { J.pud.position.set(J.body.position.x, this.wy, J.body.position.z); J.pudRim.position.set(J.body.position.x, this.wy - 0.01, J.body.position.z); }
        J.wake.scale.setScalar(U.damp(J.wake.scale.x, wk * (1 + Math.sin(this.t * 1.7) * 0.06), 3, snap ? 10 : dt));
        J.wake.rotation.y = this.t * 0.12;
        J.wake.visible = J.wake.scale.x > 0.05;
        void k;
      }
      // ---- every machine: the arms' chains, the look of the rage, splashes where the arms meet the water, you kept out of the body
      vis(dt) {
        this.root.updateMatrixWorld(true);
        for (const a of this.arms) this.simArm(a, Math.min(dt, 0.05));
        // the rage of the last phase: the skin darkens, its warts glow in pulses
        const rage = this.phase >= 3 && !this.dead ? 1 : 0;
        this.rageK = U.damp(this.rageK || 0, rage, 1.2, dt);
        const v = this.var;
        if (v) {
          const c = this._c || (this._c = new THREE.Color()), c2 = this._c2 || (this._c2 = new THREE.Color());
          c.setHex(v.skin); c2.setHex(v.rage); c.lerp(c2, this.rageK * 0.6);
          for (const m of [this.mSkin, this.mSkinP]) { m.color.copy(c); m.emissive.setHex(v.glow); m.emissiveIntensity = this.rageK * (0.06 + 0.07 * Math.sin(this.t * 4.2)); }
          this.mEye.emissiveIntensity = this.dead ? Math.max(0, 0.85 - (this.deathT || 0) * 0.3) : 0.85 + this.rageK * 0.9 + (this.flinchT > 0 ? 0.5 : 0);
        }
        if (this.flinchT > 0) this.flinchT -= dt;
        this.splashes(dt);
        // you are kept out of its body (it is not a wall: a push out of its round)
        const P = Pl(), J = this.J;
        if (P && !P.dead && !this.dead) {
          const bp = J.body.getWorldPosition(V()), d = Math.hypot(P.pos.x - bp.x, P.pos.z - bp.z), R = 3.3;
          if (d < R && P.pos.y < bp.y + 5 && P.pos.y > bp.y - 2.5) { const k = (R - d) / (d || 1); P.carry(V((P.pos.x - bp.x) * k, 0, (P.pos.z - bp.z) * k)); }
        }
      }
      // splashes and rings where an arm strikes or crosses the water, drops off the raised parts (made on every machine, not sent)
      splashes(dt) {
        const Wt = G.Water, N = G.fx.norm, now = this.t;
        if (!Wt || !dt) return;
        for (const a of this.arms) {
          if (!a.mesh.visible) continue;
          const P = a.P, Pp = a.Pp;
          for (let j = 4; j <= ARM.NB; j += 2) {
            const p = P[j], vy = (p.y - Pp[j].y) / dt, surf = this.surfAt(p);
            if (vy < -7 && Pp[j].y > surf + 0.12 && p.y <= surf + 0.35 && now - a.lastSplash > 0.22) {
              a.lastSplash = now;
              const sz = clamp(-vy / 16, 0.4, 1.5);
              if (surf <= this.wy + 0.01 || Wt.at(V(p.x, surf, p.z), 0.3, 0.3)) Wt.splash(V(p.x, surf, p.z), sz, { column: sz > 1 });
              else for (let i = 0; i < 10; i++) { const an = Math.random() * 6.28, sp = 1 + Math.random() * 3; N.spawn(p.x, surf + 0.1, p.z, Math.cos(an) * sp, 0.6 + Math.random() * 1.4, Math.sin(an) * sp, 0.6 + Math.random() * 0.5, 0.25, 0.9, 0.46, 0.43, 0.4, 0.35, 1.5, 1.2); }
              if (G.sfx.splash && sz > 0.6) G.sfx.splash(V(p.x, surf, p.z), sz * 0.8);
            }
          }
          // where it passes through the water's face: rings
          if (now - a.lastRip > 0.3 && (this._ripT || 0) < now) {
            for (let j = 1; j < ARM.NB; j++) {
              const p0 = P[j], p1 = P[j + 1];
              if ((p0.y - this.wy) * (p1.y - this.wy) < 0 && this.inWater(p0)) { const f = (this.wy - p0.y) / (p1.y - p0.y); Wt.ripple(p0.x + (p1.x - p0.x) * f, p0.z + (p1.z - p0.z) * f, 0.5); a.lastRip = now; this._ripT = now + 0.07; break; }
            }
          }
          // drops running off what is out of the water
          if (Math.random() < dt * 5) { const j = 3 + Math.floor(Math.random() * (ARM.NB - 3)), p = P[j]; if (p.y > this.wy + 0.8) N.spawn(p.x, p.y - 0.2, p.z, 0, -0.5, 0, 0.7, 0.05, 0.02, 0.8, 0.9, 0.95, 0.75, 9.8, 0.2); }
        }
        // off the mantle
        if (!this.flag(1) && Math.random() < dt * 8) { const b = this.J.mantle.localToWorld(V((Math.random() - 0.5) * 3.4, 1 + Math.random() * 3.6, (Math.random() - 0.6) * 3)); if (b.y > this.wy + 0.3) N.spawn(b.x, b.y, b.z, 0, -0.3, 0, 0.8, 0.06, 0.03, 0.78, 0.88, 0.92, 0.7, 9.8, 0.2); }
        if (this.flag(1) && Math.random() < dt * 14) { const b = this.J.body.getWorldPosition(V()); const x = b.x + (Math.random() - 0.5) * 4, z = b.z + (Math.random() - 0.5) * 4; N.spawn(x, this.wy + 0.05, z, 0, 0.4, 0, 0.5, 0.12, 0.3, 0.8, 0.92, 0.92, 0.6, 0, 1); if (Math.random() < 0.3) Wt.ripple(x, z, 0.4); }
      }
      inWater(p) { if (this.inP(p.x, p.z, 0)) return true; return this.pool.wells.some((w) => Math.hypot(p.x - w.x, p.z - w.z) < WELL_R); }
      surfAt(p) { return this.inP(p.x, p.z, 0) ? this.wy : 0; }
      // within the water (pad: more, or less if below 0): the basin's box, or the round of its own pool
      inP(x, z, pad) { const pl = this.pool; if (this.own) return Math.hypot(x - this.pos.x, z - this.pos.z) < PUD_R + pad; return x > pl.x0 - pad && x < pl.x1 + pad && z > pl.z0 - pad && z < pl.z1 + pad; }
      groundAt(x, z) { return this.inP(x, z, 0) ? this.wy : 0; }
      // ---------------------------------------------------------------- health: phases, flinches, arms shot off
      watch(dt) {
        const P = Pl(), f = this.hp / this.maxHp;
        if (this.phase === 1 && f <= NUM.phase[0]) this.phaseUp(2);
        else if (this.phase === 2 && f <= NUM.phase[1]) this.phaseUp(3);
        // a flinch: much damage in a short time
        const now = this.t; this.dmgWin = this.dmgWin.filter((q) => now - q[0] < 1.2);
        if (this.flinchCd <= 0 && this.dmgWin.reduce((s, q) => s + q[1], 0) > this.maxHp * 0.05) { this.flinch(); }
        if (this._hp0 != null && this.hp < this._hp0) this.dmgWin.push([now, this._hp0 - this.hp]);
        this._hp0 = this.hp;
        void P; void dt;
      }
      flinch() { this.flinchT = 0.55; this.flinchCd = 4; this.dmgWin = []; this.leanKick(-0.3); G.sfx.monster(this.pos.clone().setY(2), 'groan', 0.55, 0.9); }
      leanKick(k) { this.J.tilt.rotation.x += k; }
      phaseUp(ph) {
        this.phase = ph; this.gateT0 = this.t; this.end(1.4);
        const P = Pl(); P.addShake(0.6);
        G.sfx.monster(this.pos.clone().setY(3), 'roar', ph === 3 ? 0.32 : 0.4, 1.4); G.sfx.rumble && G.sfx.rumble(1.2, 0.9);
        G.fx.ring(this.pos.clone().setY(this.wy + 0.1), 12, 0xbfe8e0, 0.8);
        G.vfx.nova(this.pos.clone().setY(this.wy), 10, 0.5, { style: 'shock', dome: false, ground: TELE });
        for (const a of this.arms) if (!a.well) { if (a.hidden) { a.hidden = false; a.part.alive = a.hpK > 0; a.ctl.visible = true; } a.slap = 0.9; }
        if (ph === 3) {
          this.say(0);
          if ((this.mbI | 0) === 0) for (const a of this.arms) if (a.well && a.wellP && !a.dead) { a.hidden = false; a.part.alive = true; a.ctl.visible = true; a.wellT = 2.5; a.rise = 0; G.fx.explosion(a.wellP.clone().setY(1), 2, 0x9fd8d0, { decal: false, noSmoke: true }); }
        }
      }
      // what an arm takes goes on to the guardian (not on a guest: the host's numbers come back to it)
      armHurt(a, d) {
        if (this._pup || this.dead) return;
        a.grabDmg += d;
        this.hp = this.toGate(Math.max(0, this.hp - d * NUM.armShare));
        if (this.hp <= 0 && !this.dead) { this.hp = 0; this.kill(); }
      }
      onPartDeath(p) {
        if (this.dead) return false;
        const a = this.arms.find((q) => q.part === p);
        if (a) { if (!this._pup) this.sever(a); return false; }
        if (this.hp > 0) return false;
        this.kill(); return true;
      }
      // an arm shot off: its outer part falls, a stump is left; it grows again later
      sever(a) {
        if (a.cutAt != null && a.g < 1 || a.regrowT > 0) return;
        a.part.alive = false; a.regrowT = NUM.regrow[this.phase - 1]; a.cutAt = this.t; a.g = 0.04; a.ctl.scale.setScalar(a.g);
        const j = ARM.CUT + 1, at = a.P[j].clone(), dir = V().subVectors(a.P[Math.min(ARM.NB, j + 3)], a.P[j]).normalize();
        G.fx.blood(at, dir, 0x1a1024, 26); G.fx.explosion(at, 1.4, 0x2a1838, { decal: false, noSmoke: true, noRing: true });
        G.sfx.monster(this.pos.clone().setY(2.5), 'screech', 0.45, 1.1); G.sfx.splash && G.sfx.splash(at, 1.2);
        // the piece that falls
        const ch = this.objs.chunks.find((c) => c.t > 3) || this.objs.chunks[0];
        ch.t = 0; ch.m.visible = true; ch.m.position.set(at.x - this.root.position.x, at.y, at.z - this.root.position.z);
        ch.m.quaternion.setFromUnitVectors(V(0, 1, 0), dir); ch.v.copy(dir).multiplyScalar(4).setY(3); ch.av.set(U.rand(-3, 3), U.rand(-3, 3), U.rand(-3, 3)); ch.m.scale.setScalar(1);
        if (a.busy && a.busy.onCut) a.busy.onCut();
        a.busy = null; a.planted = false; a.c3n.visible = true;
        this.cut++;
        if (this.cut >= NUM.cutSlump && this.state === 'fight') this.slump();
      }
      slump() {
        this.cut = 0; this.end(0.5); this.state = 'slump'; this.slumpT = NUM.slumpT; this.setFlag(0, true);
        this.lift = -0.75; this.lean = 0.5; this.liftRate = 4;
        G.sfx.monster(this.pos.clone().setY(1), 'groan', 0.35, 1.3); Pl().addShake(0.4);
        G.Water && G.Water.splash(this.pos.clone().setY(this.wy), 1.4, { column: true });
        if (!this._slumpTip) { this._slumpTip = true; this.say(1); }
      }
      tickSlump(dt) {
        this.slumpT -= dt;
        if (this.slumpT <= 0) { this.state = 'fight'; this.setFlag(0, false); this.lift = 0; this.lean = 0; this.liftRate = 3; this.cd = 1.2; this.graceT = 0.8; G.sfx.monster(this.pos.clone().setY(3), 'roar', 0.42, 1.1); }
      }
      // ---------------------------------------------------------------- the opening: the water stirs, the arms come out one by one onto the
      // edge and the pillars, the head rises out of the middle
      tickIntro(dt) {
        this.introT += dt; const t = this.introT, P = Pl();
        const order = [0, 7, 1, 6, 2, 5];
        if (t < 1.6) { if (Math.random() < dt * 30) { const x = this.pos.x + U.rand(-5, 5), z = this.pos.z + U.rand(-5, 5); G.fx.norm.spawn(x, this.wy + 0.05, z, 0, 0.5, 0, 0.5, 0.15, 0.35, 0.8, 0.92, 0.92, 0.6, 0, 1); if (Math.random() < 0.3 && G.Water) G.Water.ripple(x, z, 0.6); } if (!this._i0) { this._i0 = true; G.sfx.rumble && G.sfx.rumble(1.6, 0.7); } }
        order.forEach((i, n) => {
          const a = this.arms[i], at = 1.2 + n * 0.38;
          if (t >= at && !a.shown) { a.shown = true; a.ctl.visible = true; a.introT = 0; }
        });
        if (t > 3.4 && !this._i1) { this._i1 = true; this.lift = 0; this.liftRate = 1.6; G.sfx.monster(this.pos.clone().setY(1), 'groan', 0.32, 1.2); }
        if (t > 4.7 && !this._i2) { this._i2 = true; G.sfx.monster(this.pos.clone().setY(3), 'roar', 0.36, 1.5); P.addShake(0.7); this.say(99); G.Water && G.Water.splash(this.pos.clone().setY(this.wy), 1.5, { column: true }); }
        if (t > 3.2 && t < 5 && Math.random() < dt * 4) P.addShake(0.1);
        this.face(P.pos, dt, 1.5);
        if (t > 6.2) { this.state = 'fight'; this.cd = 1.4; this.liftRate = 3; for (const a of this.arms) if (!a.hidden) a.ctl.visible = true; }
      }
      // ---------------------------------------------------------------- moving about the basin (only its body; it never leaves the water)
      bodyBox() {
        const pl = this.pool, m = 5, n = this.mbN || 1, i = this.mbI | 0;
        if (this.own) { const h = this.home || this.pos; return { x0: h.x - 2, x1: h.x + 2, z0: h.z - 2, z1: h.z + 2 }; }
        if (n < 2) return { x0: pl.x0 + m, x1: pl.x1 - m, z0: pl.z0 + m, z1: pl.z1 - m };
        const H = n === 2 ? [[-5.5, 0], [5.5, 0]] : [[0, -5], [-6, 4], [6, 4]], h = H[i] || H[0], cx = (pl.x0 + pl.x1) / 2 + h[0], cz = (pl.z0 + pl.z1) / 2 + h[1];
        return { x0: cx - 2.5, x1: cx + 2.5, z0: cz - 2.5, z1: cz + 2.5 };
      }
      clampBody(p) {
        const b = this.bodyBox(); p.x = clamp(p.x, b.x0, b.x1); p.z = clamp(p.z, b.z0, b.z1);
        // (off the pillars standing in the water)
        for (const q of this.world.fbPillars || []) {
          const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), m = q.r + 2.9;
          if (q.top > 14 && d < m) { if (d < 1e-3) { p.x += m; continue; } p.x = q.x + dx / d * m; p.z = q.z + dz / d * m; }
        }
        return p;
      }
      drift(dt) {
        const P = Pl(); this.face(P.pos, dt, 1.8);
        const want = this.clampBody(P.pos.clone());
        const d = hd(want, this.pos); if (d < 0.5) { this.clampBody(this.pos); return; }
        const sp = Math.min(1.6, d) * dt;
        this.pos.x += (want.x - this.pos.x) / d * sp; this.pos.z += (want.z - this.pos.z) / d * sp;
        this.clampBody(this.pos);
        this.roll = U.damp(this.roll, clamp((want.x - this.pos.x) * 0.02, -0.08, 0.08), 2, dt);
      }
      // ---------------------------------------------------------------- the arms at rest, and the clock of each
      freeArms() { return this.arms.filter((a) => !a.well && !a.hidden && !a.busy && a.g >= 1 && !(a.regrowT > 0)); }
      pickArm(toward, list) {
        const L = (list || this.freeArms()); if (!L.length) return null;
        const R = V(); let best = null, bd = -9;
        for (const a of L) { this.armRoot(a, R); const d = V(toward.x - R.x, 0, toward.z - R.z).normalize(), o = V(R.x - this.pos.x, 0, R.z - this.pos.z).normalize(); const s = d.dot(o) + Math.random() * 0.15; if (s > bd) { bd = s; best = a; } }
        return best;
      }
      tickArms(dt) {
        for (const a of this.arms) {
          if (a.dead) { a.ctl.visible = false; continue; }
          // regrowth
          if (a.regrowT > 0) { a.regrowT -= dt; if (a.regrowT <= 0) { a.regrow = 0; } }
          if (a.regrow != null) { a.regrow += dt; a.g = Math.min(1, 0.04 + a.regrow / 2.5); if (a.g >= 1) { a.regrow = null; a.hpK = 1; a.grabDmg = 0; a.part.alive = !a.hidden; a.cutAt = null; } }
          a.ctl.scale.setScalar(a.g);
          if (a.busy) continue;
          this.idleArm(a, dt);
        }
      }
      // an arm not in an attack: arched out of the water and back into it, slow waves; two wind round the pillars in the water;
      // now and then one lifts its tip to feel the air. Under the water while hidden or while the body is down there.
      idleArm(a, dt) {
        const R = this.armRoot(a, V()), t = this.t;
        if (a.well) {
          if (a.hidden || !a.wellP) { this.setCtl(a, V(R.x, -3, R.z), V(R.x, -3, R.z), V(R.x, -3, R.z), 0, 0, 6, 1); return; }
          a.rise = Math.min(1, (a.rise || 0) + dt * 0.8);
          const r = a.rise, sw = Math.sin(t * 0.9 + a.i), out = V(this.pos.x - R.x, 0, this.pos.z - R.z).normalize();
          this.setCtl(a, V(R.x, 2.5 * r, R.z), V(R.x + out.x * 1.5 + sw, 5.5 * r, R.z + out.z * 1.5), V(R.x + out.x * 4 + sw * 1.5, 3.2 * r, R.z + out.z * 4 - sw), 0.3, 0, 4, 1.6);
          return;
        }
        const yaw = this.yaw + a.th, out = V(Math.sin(yaw), 0, Math.cos(yaw)), sw = Math.sin(t * 0.45 + a.seed);
        if (a.hidden || this.under || (this.state === 'intro' ? !a.shown : this.liftV < -2.5)) {
          this.setCtl(a, R.clone().addScaledVector(out, 2).setY(this.bed + 0.5), R.clone().addScaledVector(out, 4).setY(this.bed + 0.4), R.clone().addScaledVector(out, 6.5).setY(this.bed + 0.3), 0.35, 0, this.under ? 5 : 3, 1.4);
          return;
        }
        if (this.state === 'intro' && a.introT != null && a.introT < 1.6) {
          // out of the water and onto the basin's edge (a slap), or round a pillar
          a.introT += dt;
          const e = this.edgeAt(R, out);
          if (a.introT < 0.5) this.setCtl(a, R.clone().add(V(0, 3, 0)), R.clone().addScaledVector(out, 2).setY(6.5), R.clone().addScaledVector(out, 4).setY(7), 0.2, 0, 9, 2);
          else this.setCtl(a, R.clone().addScaledVector(out, 2).setY(2.5), e.clone().addScaledVector(out, -3).setY(2.2), e.clone().setY(0.4), 0.15, 0, 14, 0.6);
          return;
        }
        if (this.flag(0)) { // the head down: the arms lie limp on the water
          this.setCtl(a, R.clone().addScaledVector(out, 2).setY(this.wy + 0.3), R.clone().addScaledVector(out, 5).setY(this.wy), R.clone().addScaledVector(out, 8).setY(this.wy - 0.1), 0.12, 0, 2, 0.6);
          return;
        }
        // round a pillar in the water (two arms, if one stands near)
        if ((a.i === 1 || a.i === 6) && !a.slap) {
          const pil = (this.world.fbPillars || []).filter((q) => q.top > 14).map((q) => [q, Math.hypot(q.x - R.x, q.z - R.z)]).filter(([q, d]) => d < 10 && out.dot(V(q.x - R.x, 0, q.z - R.z).normalize()) > -0.2).sort((x, y) => x[1] - y[1])[0];
          if (pil) { const q = pil[0], c = V(q.x, 1.2 + Math.sin(t * 0.3 + a.i) * 0.3, q.z); this.setCtl(a, R.clone().add(V(0, 2.5, 0)).addScaledVector(out, 1), V((R.x + q.x) / 2, 3.2, (R.z + q.z) / 2), c, 0.08, q.r * 1.25 + 0.55, 3, 1); return; }
        }
        // the phase change: every arm slaps the water at once
        if (a.slap > 0) { a.slap -= dt; const up = a.slap > 0.45; this.setCtl(a, R.clone().add(V(0, up ? 4 : 1, 0)), R.clone().addScaledVector(out, up ? 3 : 5).setY(up ? 7.5 : 1), R.clone().addScaledVector(out, up ? 5 : 8.5).setY(up ? 8 : this.wy - 0.2), 0.1, 0, up ? 7 : 18, up ? 2 : 0.4); return; }
        // now and then a tip lifts and feels the air
        a.liftT -= dt; if (a.liftT <= 0) { a.lift = a.lift ? 0 : 1; a.liftT = a.lift ? U.rand(2, 3.5) : U.rand(4, 9); }
        a.liftK = U.damp(a.liftK || 0, a.lift, 1.5, dt);
        const reach = 5.2 + 1.4 * sw + a.liftK * 1.5, h = 2.4 + 0.7 * Math.sin(t * 0.6 + a.seed * 2) + a.liftK * 3;
        this.setCtl(a, R.clone().addScaledVector(out, 1.2).add(V(0, 2.2, 0)), R.clone().addScaledVector(out, reach * 0.55).setY(h),
          R.clone().addScaledVector(out, reach).setY(a.liftK > 0.5 ? h + 1.2 : this.wy - 0.3 + a.liftK * 3), 0.3 + a.liftK * 0.25, 0, 3.5, 1.3 + a.liftK * 0.9);
      }
      // where the basin's edge lies from p along dir (on the floor just past it)
      edgeAt(p, dir) {
        const pl = this.pool; let t = 99;
        if (this.own) return this.pos.clone().addScaledVector(dir, PUD_R + 1).setY(0);
        if (dir.x > 1e-3) t = Math.min(t, (pl.x1 - p.x) / dir.x); if (dir.x < -1e-3) t = Math.min(t, (pl.x0 - p.x) / dir.x);
        if (dir.z > 1e-3) t = Math.min(t, (pl.z1 - p.z) / dir.z); if (dir.z < -1e-3) t = Math.min(t, (pl.z0 - p.z) / dir.z);
        return p.clone().addScaledVector(dir, Math.min(t + 0.8, 10)).setY(0);
      }
      // ---------------------------------------------------------------- choosing an attack
      choose() {
        const d = this.playerDistH(), ph = this.phase, big = BS.bigFree ? BS.bigFree(this) : true;
        const free = this.freeArms().length;
        const L = ATK.filter((a) => a.ph <= ph && d >= (a.min || 0) && d <= (a.max || 99) && (big || a.plain) && free >= (a.arms || 1));
        if (!L.length) { this.cd = 0.4; return; }
        const wt = (a) => a.w * (a.k === this.last ? 0.25 : 1);
        let tot = 0; for (const a of L) tot += wt(a);
        let x = Math.random() * tot, pick = L[0];
        for (const a of L) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last = pick.k;
        this.act = { k: pick.k, t: 0 };
      }
      end(cd) {
        const a = this.act;
        if (a) {
          for (const o of a.tl || []) { G.fx.endTelegraph(o); G.fx.endTeleLine(o); }
          for (const s of a.st || []) this.freeStrike(s);
          if (a.arm) { a.arm.busy = null; a.arm.planted = false; a.arm.c3n.visible = true; }
          if (a.arm2) { a.arm2.busy = null; }
          if (a.stir) for (const m of a.stir) if (m.busy === a) m.busy = null; // (the arms that stir the whirl)
          if (a.held) this.letGo(a, false);
          if (a.drum && a.drum.state === 'held') { a.drum.state = 'off'; a.drum.m.visible = false; }
          if (a.k === 'dive' && this.under) { this.under = false; this.setFlag(1, false); this.lift = 0; this.liftRate = 3; }
          if (a.k === 'whirl') this.J.vortex.visible = false;
        }
        this.act = null; this.inflate = 0;
        this.cd = cd ?? [1.5, 1.25, 1.0][this.phase - 1];
      }
      tl(a, o) { (a.tl || (a.tl = [])).push(o); return o; }
      // ---------------------------------------------------------------- strikes (one arm comes down on a spot): the slam, the barrage,
      // the whirl's blows and the wells' arms all use this
      // s = { arm, T, W (wind), t0, r, dmg }; returns true when it has played out
      newStrike(a, arm, T, W, t0, r, dmg, plant) {
        const s = { arm, T: T.clone(), W, t0, r, dmg, plant: plant ?? 1.4, done: false, hit: false };
        s.T.y = this.groundAt(T.x, T.z);
        const R = this.armRoot(arm, V()); s.dir = V(s.T.x - R.x, 0, s.T.z - R.z).normalize();
        arm.busy = s; arm.planted = false;
        (a.st || (a.st = [])).push(s);
        return s;
      }
      freeStrike(s) { if (s.tele) G.fx.endTelegraph(s.tele); if (s.lane) G.fx.endTeleLine(s.lane); if (s.arm && s.arm.busy === s) { s.arm.busy = null; } if (s.arm) { s.arm.planted = false; s.arm.c3n.visible = true; } }
      runStrike(a, s, dt) {
        const t = a.t - s.t0, arm = s.arm, R = this.armRoot(arm, V()), T = s.T, P = Pl();
        if (t < 0 || s.over) return s.over;
        if (arm.busy !== s) { s.over = true; this.freeStrike(s); return true; } // (shot off under it)
        const DROP = 0.2, rise = T.clone().addScaledVector(s.dir, -2.5);
        if (!s.tele) {
          s.tele = this.tl(a, G.fx.telegraph(T, s.r, s.W + DROP, TELE));
          const q0 = T.clone().addScaledVector(s.dir, -Math.min(7, hd(T, R) - 2)); s.lane = this.tl(a, G.fx.teleLine(q0, T, 1.7, s.W + DROP, TELE));
          G.sfx.attackWind && G.sfx.attackWind(T, true);
        }
        if (t < s.W) {
          // up over the spot, the tip curled, swaying as it takes aim
          const k = Math.min(1, t / 0.5);
          this.setCtl(arm, R.clone().add(V(0, 3.5 + k * 1.5, 0)).addScaledVector(s.dir, 1), R.clone().lerp(rise, 0.55).setY(6.5 + k * 2.5), rise.clone().setY(6 + k * 2.5 + Math.sin(t * 7) * 0.3), 0.18, 0, 6, 1.9);
          this.lean = -0.1;
          return false;
        }
        if (t < s.W + DROP) {
          this.setCtl(arm, R.clone().add(V(0, 2, 0)).addScaledVector(s.dir, 3), R.clone().lerp(T, 0.62).setY(1.2), T.clone().addScaledVector(s.dir, 1.5).setY(T.y + 0.2), 0, 0, 26, 0.15);
          this.lean = 0.12;
          return false;
        }
        if (!s.hit) {
          s.hit = true; arm.planted = true; arm.c3n.visible = false;
          const surf = T.y;
          G.fx.ring(T.clone().setY(surf + 0.05), s.r + 0.5, surf < 0 ? 0xbfe8e0 : 0x8a8070, 0.45);
          G.vfx.nova(T.clone().setY(surf), s.r, 0.12, { style: 'shock', dome: false, ground: TELE });
          if (surf >= 0) { G.fx.dust(T.clone().setY(0.2), V(0, 1, 0), 0x6a6a60, 14); G.fx.decal(T.clone().setY(0.03), V(0, 1, 0), 'crack', s.r * 1.8, true); }
          G.sfx.explosion(T, 0.9); G.sfx.monster(T, 'rumble', 0.5, 0.5); P.addShake(Math.max(0.15, 0.7 - hd(P.pos, T) * 0.03));
          this.area(() => { if (hd(P.pos, T) < s.r && P.pos.y < surf + 2.6 && !(a.hT > a.t - 0.1)) { // (arms coming down together: where their circles lie over one another, one blow)
            a.hT = a.t; this.hit(s.dmg, 'aoe', T.clone()); const kd = P.pos.clone().sub(T).setY(0); if (kd.lengthSq() < 0.01) kd.copy(s.dir); kd.normalize(); P.vel.addScaledVector(kd, 9); P.vel.y = Math.max(P.vel.y, 5); s.hitP = true; } }, s, 0, { hitP: false }, undefined, a, { hT: undefined });
          s.laneT = 0.12;
        }
        // the arm's length coming down on you along the lane
        if (s.laneT > 0) { s.laneT -= dt; this.each(s, 0, { hitP: false }, () => { if (!s.hitP && !(a.hT > a.t - 0.2) && (P.pos.x - T.x) * s.dir.x + (P.pos.z - T.z) * s.dir.z < s.r + 0.3 && this.armTouch(arm, 5, 0.25)) { s.hitP = true; // (not its end, thrown on past the circle)
          a.hT = a.t; this.hit(NUM.dmg.lane, 'melee', P.pos.clone()); P.vel.addScaledVector(V(-s.dir.z, 0, s.dir.x).multiplyScalar(Math.sign(Math.random() - 0.5) * 7), 1); } }, a, { hT: undefined }); }
        const lie = t - s.W - DROP;
        if (lie < s.plant) {
          // lying where it struck: it twitches (a mark for your guns)
          this.setCtl(arm, R.clone().add(V(0, 1.2, 0)).addScaledVector(s.dir, 3), R.clone().lerp(T, 0.62).setY(T.y + 0.35), T.clone().addScaledVector(s.dir, 2).setY(T.y + 0.3), 0.06, 0, 8, 0.3);
          if (!this._plantTip && lie > 0.3 && !this._pup) { this._plantTip = true; this.say(2); }
          return false;
        }
        arm.planted = false; arm.c3n.visible = true;
        if (lie < s.plant + 0.45) { this.idleArm(arm, dt); arm.ctl.position.z = 5; return false; }
        s.over = true; if (arm.busy === s) arm.busy = null;
        return true;
      }
      // does the arm touch you (its bones from j0 on; pad: more reach)
      armTouch(arm, j0, pad) {
        const P = Pl(), NB = ARM.NB, y0 = P.pos.y, y1 = P.pos.y + (P.height || 1.8), q = V();
        for (let j = j0 || 2; j < NB; j++) {
          const r = ARM.r(j * ARM.seg) + 0.35 + (pad || 0);
          for (let f = 0; f <= 1; f += 0.5) {
            q.lerpVectors(arm.P[j], arm.P[j + 1], f);
            const dy = q.y < y0 ? y0 - q.y : q.y > y1 ? q.y - y1 : 0;
            if (Math.hypot(q.x - P.pos.x, q.z - P.pos.z, dy) < r) return true;
          }
        }
        return false;
      }
      // ---------------------------------------------------------------- the attacks (a.t runs on the guardian's own clock)
      // 叩きつけ: an arm rises over you and comes down (two one after the other from phase 2, three at once in phase 3)
      a_slam(a, dt) {
        const P = Pl();
        if (!a.st) {
          const n = this.phase, base = P.pos.clone().setY(0);
          for (let i = 0; i < n; i++) {
            const arm = this.pickArm(P.pos); if (!arm) break;
            let T = base.clone();
            if (n === 3 && i > 0) { const an = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) + (i === 1 ? 1 : -1) * 0.5; T = this.pos.clone().add(V(Math.sin(an), 0, Math.cos(an)).multiplyScalar(Math.min(15, hd(P.pos, this.pos)))); }
            T = this.reach(T, 15.5);
            this.newStrike(a, arm, T, 1.2, n === 2 ? i * 0.75 : 0, 3.2, NUM.dmg.slam);
          }
          if (!a.st) return true;
        }
        if (a.st.length > 1 && this.phase === 2) { const s1 = a.st[1]; if (!s1.re && a.t > s1.t0 - 0.05) { s1.re = true; s1.T.copy(this.reach(P.pos.clone().setY(0), 15.5)); s1.T.y = this.groundAt(s1.T.x, s1.T.z); const R = this.armRoot(s1.arm, V()); s1.dir = V(s1.T.x - R.x, 0, s1.T.z - R.z).normalize(); } }
        let all = true; for (const s of a.st) if (!this.runStrike(a, s, dt)) all = false;
        return all;
      }
      // a point brought within reach of the body
      reach(T, max) { const d = hd(T, this.pos); if (d > max) { T.x = this.pos.x + (T.x - this.pos.x) / d * max; T.z = this.pos.z + (T.z - this.pos.z) / d * max; } return T; }
      // 薙ぎ払い: an arm swept round the body, low (jump it) or high (crouch under it); twice, low then high, in phase 3
      a_sweep(a, dt) {
        const P = Pl();
        if (!a.arm) {
          a.arm = this.pickArm(P.pos); if (!a.arm) return true;
          a.arm.busy = a; a.n = this.phase >= 3 ? 2 : 1; a.i = 0;
          this.sweepSet(a, Math.random() < (this.phase === 1 ? 0.65 : 0.5));
        }
        const W = 1.1, GO = 0.7, arm = a.arm, R = this.armRoot(arm, V()), t = a.t - a.t0;
        const ang = (k) => a.a0 + (a.a1 - a.a0) * k, at = (an, r, y) => V(this.pos.x + Math.sin(an) * r, y, this.pos.z + Math.cos(an) * r);
        if (t < W) {
          const an = ang(0) - a.sd * 0.25 * (1 - t / W);
          this.setCtl(arm, R.clone().add(V(0, a.h + 1.2, 0)), at(an, 6.5, a.h + 0.6), at(an, 12.5, a.h + (a.low ? 0 : 0.4)), 0.15, 0, 5, 0.5);
          this.yaw += U.wrapAngle(an - this.yaw) * Math.min(1, dt * 2);
          if (a.low && Math.random() < dt * 30) { const an2 = ang(Math.random()), r = U.rand(4, 13); G.fx.norm.spawn(this.pos.x + Math.sin(an2) * r, 0.1, this.pos.z + Math.cos(an2) * r, 0, U.rand(1, 2.5), 0, 0.5, 0.1, 0.05, 0.8, 0.9, 0.95, 0.7, 6, 0.5); }
          return false;
        }
        const k = Math.min(1, (t - W) / GO), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, an = ang(e);
        if (!a.go) { a.go = true; G.sfx.whoosh(0.7, 1.4); }
        this.setCtl(arm, R.clone().add(V(0, a.h + 1, 0)), at(an - a.sd * 0.1, 6.5, a.h + (a.low ? 0.05 : 0.2)), at(an - a.sd * 0.35, 13, a.h), 0, 0, 24, 0.2);
        this.yaw += U.wrapAngle(an - this.yaw) * Math.min(1, dt * 4);
        this.each(a, a.i, { hitP: false }, () => {
          const up = a.low && P.pos.y - Math.max(this.groundAt(P.pos.x, P.pos.z), G.bosses.standY()) >= 0.7; // (jumped)
          if (a.hitP || up || !(k > 0.05 && k < 0.98) || !this.armTouch(arm, 4, 0)) return;
          a.hitP = true; this.hit(NUM.dmg.sweep, 'melee', P.pos.clone());
          const o = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(), tg = V(o.z, 0, -o.x).multiplyScalar(a.sd);
          P.vel.addScaledVector(o, 8).addScaledVector(tg, 8); P.vel.y = Math.max(P.vel.y, 5);
        });
        if (k >= 1 && t > W + GO + 0.25) {
          if (++a.i < a.n) { this.sweepSet(a, !a.low); return false; }
          return true;
        }
        return false;
      }
      sweepSet(a, low) {
        const P = Pl(), pa = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
        a.low = low; a.h = low ? 0.25 : 1.72; a.sd = Math.random() < 0.5 ? 1 : -1;
        a.a0 = pa - a.sd * 1.7; a.a1 = pa + a.sd * 1.7; a.t0 = a.t; a.go = false; a.hitP = false;
        this.say(low ? 3 : 4);
        G.sfx.attackWind && G.sfx.attackWind(this.pos, true);
      }
      // 掴み: an arm shoots along a lane at you; caught, you are wound in it, lifted and carried to the basin and plunged in. Shoot the
      // arm (anyone can) and it lets go.
      a_grab(a, dt) {
        const P = Pl();
        if (!a.arm) {
          a.arm = this.pickArm(P.pos); if (!a.arm) return true;
          a.arm.busy = a; a.grabDmg0 = a.arm.grabDmg;
          const R = this.armRoot(a.arm, V());
          a.dir = V(P.pos.x - R.x, 0, P.pos.z - R.z).normalize(); a.len = Math.min(15.5, hd(P.pos, R) + 2.5);
          a.tl = [G.fx.teleLine(R.clone().setY(0), R.clone().addScaledVector(a.dir, a.len).setY(0), 2.2, 1.05, TELE)];
          G.sfx.attackWind && G.sfx.attackWind(P.pos, true);
          a.arm.onCut = null; a.onCut = () => { if (a.held) this.letGo(a, false); };
        }
        const arm = a.arm, R = this.armRoot(arm, V()), W = 1.05, GO = 0.32;
        if (a.held) return this.holdGrab(a, dt);
        if (a.t < W) {
          this.setCtl(arm, R.clone().add(V(0, 2.8, 0)).addScaledVector(a.dir, -1), R.clone().addScaledVector(a.dir, 2).setY(5), R.clone().addScaledVector(a.dir, 3.5).setY(6 + Math.sin(a.t * 9) * 0.3), 0.12, 0, 6, 2.4);
          this.lean = -0.15; return false;
        }
        if (a.t < W + GO) {
          const k = (a.t - W) / GO;
          this.setCtl(arm, R.clone().add(V(0, 1.6, 0)).addScaledVector(a.dir, 3), R.clone().addScaledVector(a.dir, a.len * 0.6).setY(1.6), R.clone().addScaledVector(a.dir, a.len * (0.6 + 0.4 * k)).setY(1.1), 0, 0, 28, 0.1);
          this.lean = 0.15;
          if (!a.go) { a.go = true; G.sfx.whoosh(0.5, 1.5); }
          if (k > 0.2 && (P.pos.x - R.x) * a.dir.x + (P.pos.z - R.z) * a.dir.z < a.len + 0.4 && this.armTouch(arm, ARM.NB - 5, 0.15) && !P.dead) { // (not past the lane's end)
            a.held = true; a.ht = 0; a.tick = 0.5; a.from = P.pos.clone(); this.hit(NUM.dmg.grab, 'melee', P.pos.clone());
            G.sfx.monster(this.pos.clone().setY(2), 'snarl', 0.5, 0.9); G.sfx.chain && G.sfx.chain(0.3, 0.6);
          }
          return false;
        }
        if (a.t < W + GO + 0.7) { this.idleArm(arm, dt); arm.ctl.position.z = 5; return false; }
        return true;
      }
      holdGrab(a, dt) {
        const P = Pl(), arm = a.arm, R = this.armRoot(arm, V());
        a.ht += dt;
        // where you are carried: up and towards the basin, over it, then down into it
        const dest = this.clampBody(this.pos.clone().addScaledVector(V(a.from.x - this.pos.x, 0, a.from.z - this.pos.z).normalize(), 6.5));
        const k = Math.min(1, a.ht / 1.9), hold = a.from.clone().lerp(dest, k * k * (3 - 2 * k)); hold.y = Math.max(this.groundAt(hold.x, hold.z), 0) + 2.4 * Math.sin(Math.min(1, a.ht / 0.6) * Math.PI / 2);
        P.pos.copy(hold); P.vel.set(0, 0, 0); P.grounded = false; P.dragT = Math.max(P.dragT || 0, 0.15);
        this.setCtl(arm, R.clone().add(V(0, 3, 0)), R.clone().lerp(hold, 0.6).setY(hold.y + 2.2), hold.clone().setY(hold.y + 0.7), 0.05, 0.62, 14, 1);
        a.tick -= dt; if (a.tick <= 0) { a.tick = 0.5; this.hit(NUM.dmg.grabTick, 'melee', P.pos.clone()); }
        if (Math.random() < dt * 6) G.fx.norm.spawn(hold.x, hold.y + 1, hold.z, 0, -1, 0, 0.6, 0.06, 0.03, 0.8, 0.9, 0.95, 0.8, 9.8, 0.2);
        // shot enough: it lets go
        if (arm.grabDmg - a.grabDmg0 >= arm.part.maxHp * NUM.grabFree) { this.letGo(a, false); G.sfx.monster(this.pos.clone().setY(2), 'screech', 0.6, 1); return this.retract(a); }
        if (a.ht >= 2.5 || P.dead) { this.letGo(a, true); return this.retract(a); }
        return false;
      }
      retract(a) { a.held = false; a.t = 99; a.arm.busy = null; return true; }
      // let go of whoever is held (dunk: plunged into the basin)
      letGo(a, dunk) {
        const P = Pl(); a.held = false; P.dragT = 0;
        if (dunk && !P.dead) {
          const p = this.clampBody(P.pos.clone()); P.pos.set(p.x, this.own ? 0.05 : this.wy - 0.3, p.z); P.vel.set(0, -5, 0);
          this.hit(NUM.dmg.dunk, 'aoe', P.pos.clone());
          G.Water && G.Water.splash(V(p.x, this.wy, p.z), 1.4, { column: true }); G.sfx.splash && G.sfx.splash(V(p.x, this.wy, p.z), 1.3);
        } else { P.vel.set(0, 2, 0); }
      }
      // 墨吐き: the funnel turns on you and spits gobs of ink in arcs; each leaves a pool that stings, and one in the face blinds
      a_ink(a, dt) {
        const P = Pl(), W = 0.85, n = 2 + this.phase, gap = 0.24;
        if (a.t < W) { this.face(P.pos, dt, 4); this.inflate = Math.max(this.inflate || 0, 0.07 * a.t / W); this.lean = -0.12; if (!a.snd) { a.snd = true; G.sfx.monster(this.pos.clone().setY(1), 'hiss', 0.4, 0.8); } return false; }
        a.n = a.n || 0;
        while (a.n < n && a.t >= W + a.n * gap) {
          const lead = P.vel.clone().setY(0).multiplyScalar(0.35 + a.n * 0.12), T = P.pos.clone().add(lead).setY(0);
          if (a.n > 0) { T.x += U.rand(-2.5, 2.5); T.z += U.rand(-2.5, 2.5); }
          this.spit(T); a.n++;
        }
        this.face(P.pos, dt, 3);
        return a.t > W + n * gap + 0.4;
      }
      spit(T) {
        const g = this.objs.globs.find((q) => !q.live); if (!g) return;
        const S = this.J.siphon.localToWorld(V(0, 0, 1.4)), o = this.root.position;
        T.y = this.groundAt(T.x, T.z);
        const tf = 0.95 + hd(S, T) * 0.012, GR = 14;
        g.live = true; g.t = 0; g.tf = tf; g.T = T.clone(); g.m.visible = true; g.m.position.set(S.x - o.x, S.y, S.z - o.z);
        g.v.set((T.x - S.x) / tf, (T.y - S.y) / tf + 0.5 * GR * tf, (T.z - S.z) / tf);
        g.tele = G.fx.telegraph(T, 2.3, tf * (G.fx.teleK || 1), INKC);
        g.mk.visible = true; g.mk.position.set(T.x - o.x, T.y + 0.1, T.z - o.z); g.mk.rotation.y = Math.random() * 6.28; g.mk.scale.setScalar(0.5);
        this.spitK = 1; G.sfx.spit ? G.sfx.spit(S) : G.sfx.whoosh(0.3, 0.8);
        for (let i = 0; i < 6; i++) G.fx.norm.spawn(S.x, S.y, S.z, g.v.x * 0.2 + U.rand(-1, 1), g.v.y * 0.2, g.v.z * 0.2 + U.rand(-1, 1), 0.6, 0.25, 0.7, 0.05, 0.03, 0.08, 0.8, 1, 1);
      }
      // 瓦礫投げ: an arm pulls a column drum out of the water and hurls it at you in a high arc
      a_hurl(a, dt) {
        const P = Pl(), DIP = 0.55, LIFT = 1.05;
        if (!a.arm) {
          a.arm = this.pickArm(V(this.pos.x * 2 - P.pos.x, 0, this.pos.z * 2 - P.pos.z)); if (!a.arm) return true;
          a.arm.busy = a; a.drum = this.objs.drums.find((d) => d.state === 'off'); if (!a.drum) { a.arm.busy = null; return true; }
          a.drum.state = 'held'; a.dir = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize();
        }
        const arm = a.arm, R = this.armRoot(arm, V()), dr = a.drum, o = this.root.position;
        this.face(P.pos, dt, 2);
        if (a.t < DIP) { const back = this.pos.clone().addScaledVector(a.dir, -5); this.setCtl(arm, R.clone().add(V(0, 2, 0)), back.clone().setY(1.5), back.clone().setY(this.bed + 0.6), 0.1, 0, 8, 0.4); return false; }
        const tip = arm.P[ARM.NB];
        if (a.t < DIP + LIFT) {
          const k = (a.t - DIP) / LIFT, back = this.pos.clone().addScaledVector(a.dir, -3);
          this.setCtl(arm, R.clone().add(V(0, 3, 0)), back.clone().setY(4 + k * 4), back.clone().setY(5 + k * 4.5), 0.05, 0.8, 7, 1);
          if (!a.up) { a.up = true; dr.m.visible = true; G.Water && G.Water.splash(tip.clone().setY(this.wy), 1.2, { column: true }); G.sfx.stoneGrind && G.sfx.stoneGrind(tip, 0.6); }
          dr.m.position.set(tip.x - o.x, tip.y - 0.6, tip.z - o.z); dr.m.rotation.set(0.4, this.t, 0.2);
          this.lean = -0.2;
          return false;
        }
        if (!a.thrown) {
          this.setCtl(arm, R.clone().add(V(0, 2, 0)).addScaledVector(a.dir, 2), R.clone().addScaledVector(a.dir, 6).setY(6), R.clone().addScaledVector(a.dir, 11).setY(4), 0, 0, 22, 0.3);
          this.lean = 0.15;
          dr.m.position.set(tip.x - o.x, tip.y - 0.6, tip.z - o.z);
          if (a.t > DIP + LIFT + 0.16) {
            a.thrown = true;
            const T = P.pos.clone().add(P.vel.clone().setY(0).multiplyScalar(0.25)); T.y = this.groundAt(T.x, T.z);
            const S = tip.clone(), tf = 1.25, GR = 14;
            dr.state = 'fly'; dr.t = 0; dr.tf = tf; dr.T = T.clone(); dr.v.set((T.x - S.x) / tf, (T.y + 0.75 - S.y) / tf + 0.5 * GR * tf, (T.z - S.z) / tf);
            dr.tele = G.fx.telegraph(T, 3.4, tf * (G.fx.teleK || 1), TELE);
            G.sfx.whoosh(0.8, 1.5);
          }
          return false;
        }
        if (a.t < DIP + LIFT + 0.9) return false;
        return true;
      }
      // 潜行: it sinks out of sight, swims under the water (its bubbles and its wake show where), and bursts up somewhere else:
      // a blow where it comes up, and a ring of water running out from there (jump it)
      a_dive(a, dt) {
        const P = Pl(), SINK = 0.85, SWIM = 1.6, RISE = 0.35;
        if (!a.to) {
          a.from = this.pos.clone();
          let best = null; for (let i = 0; i < 12; i++) { const bb = this.bodyBox(), c = this.clampBody(V(U.rand(bb.x0 - 3, bb.x1 + 3), 0, U.rand(bb.z0 - 3, bb.z1 + 3))); const s = -hd(c, P.pos) + Math.min(8, hd(c, a.from)) * 1.5; if (!best || s > best[1]) best = [c, s]; }
          a.to = best[0];
          this.lift = -5.5; this.liftRate = 3.5; this.lean = 0.3;
          G.sfx.monster(this.pos.clone().setY(1), 'groan', 0.4, 0.9); G.Water && G.Water.splash(this.pos.clone().setY(this.wy), 1.3, { column: true });
        }
        if (a.t < SINK) return false;
        if (!this.under) { this.under = true; this.setFlag(1, true); }
        if (a.t < SINK + SWIM) {
          const k = (a.t - SINK) / SWIM, e = k * k * (3 - 2 * k);
          this.pos.lerpVectors(a.from, a.to, e);
          if (!a.tele && k > 0.35) { a.tele = this.tl(a, G.fx.telegraph(a.to.clone().setY(this.wy), 4.2, SWIM * 0.65 + RISE, TELE)); }
          if (k > 0.4 && Math.random() < dt * 20) G.fx.norm.spawn(a.to.x + U.rand(-3, 3), this.wy + 0.05, a.to.z + U.rand(-3, 3), 0, U.rand(0.5, 1.5), 0, 0.5, 0.12, 0.3, 0.8, 0.92, 0.92, 0.6, 0, 1);
          this.face(P.pos, dt, 2);
          return false;
        }
        if (!a.up) {
          a.up = true; this.under = false; this.setFlag(1, false); this.lift = 0; this.liftRate = 9; this.lean = -0.25;
          const c = this.pos.clone().setY(this.wy);
          G.Water && G.Water.splash(c, 1.5, { column: true }); G.fx.explosion(c.clone().setY(0.5), 3, 0xa8d8d0, { decal: false, noSmoke: true, noRing: true });
          G.sfx.explosion(c, 1.2); G.sfx.monster(c.clone().setY(3), 'roar', 0.42, 1.2); P.addShake(0.7);
          this.area(() => { if (hd(P.pos, c) < 4.2 && P.pos.y < 3) { this.hit(NUM.dmg.rise, 'aoe', c.clone()); P.vel.y = Math.max(P.vel.y, 7); } });
          a.wave = { r: 4, hit: false };
          G.vfx.nova(c.clone().setY(0.02), 25, 25 / 15, { style: 'shock', dome: false, ground: TELE, lin: true, at: 4 / 15, hw: 0.9 }); // (where the wave that hurts is: from 4 m out, 15 m a second)
          for (const arm of this.arms) if (!arm.well && !arm.busy && !arm.hidden) arm.slap = 0.7;
        }
        if (a.wave) {
          const w = a.wave; w.r += dt * 15;
          const c = this.pos;
          for (let i = 0; i < 6; i++) { const an = Math.random() * 6.28; const x = c.x + Math.sin(an) * w.r, z = c.z + Math.cos(an) * w.r; G.fx.norm.spawn(x, 0.15, z, Math.sin(an) * 2, U.rand(1.5, 3), Math.cos(an) * 2, 0.45, 0.12, 0.05, 0.82, 0.92, 0.96, 0.8, 9, 0.6); }
          this.area(() => { if (!w.hit && Math.abs(hd(P.pos, c) - w.r) < 0.9 && P.pos.y < this.groundAt(P.pos.x, P.pos.z) + 0.6) { w.hit = true; this.hit(NUM.dmg.wave, 'aoe', P.pos.clone()); P.vel.y = Math.max(P.vel.y, 5); P.vel.addScaledVector(V(P.pos.x - c.x, 0, P.pos.z - c.z).normalize(), 6); } }, w, 0, { hit: false }, 0.6);
          if (w.r > 25) a.wave = null;
          return false;
        }
        return true;
      }
      // 渦 (phase 3): it spins the basin into a whirl that drags you towards it; arms come down on you while you fight it
      a_whirl(a, dt) {
        const P = Pl(), W = 1.0, DUR = 6.2, V0 = this.J.vortex;
        if (!a.on) {
          a.on = true; V0.visible = true; V0.scale.set(0.01, 1, 0.01);
          G.sfx.monster(this.pos.clone().setY(2), 'roar', 0.34, 1.3); G.sfx.waterRush ? G.sfx.waterRush(this.pos, DUR) : G.sfx.rumble && G.sfx.rumble(DUR, 0.6);
          this.say(5);
          a.blows = [2.2, 4.0];
        }
        const k = Math.min(1, a.t / W) * Math.min(1, (W + DUR - a.t) / 0.6);
        const o = this.root.position;
        V0.position.set(this.pos.x - o.x, this.wy + 0.07, this.pos.z - o.z); V0.scale.set(Math.max(0.01, k * 6.7), 1, Math.max(0.01, k * 6.7)); V0.rotation.y -= dt * 2.4; // (its foam, faded out at 0.9 of its size, turns over the water that hurts)
        if (a.t > W && a.t < W + DUR && !P.dead) {
          const d = hd(P.pos, this.pos);
          if (d < 24 && d > 2.8 && !(P.dragT > 0)) {
            const sp = (3.0 + 2.4 * (1 - d / 24)) * dt, dx = (this.pos.x - P.pos.x) / d, dz = (this.pos.z - P.pos.z) / d;
            P.pos.x += dx * sp + dz * sp * 0.35; P.pos.z += dz * sp - dx * sp * 0.35;
            if (G.world.depenetrate) G.world.depenetrate(P.pos, P.hw, P.height);
          }
          // (d0: the one it draws in, how far off they were before that)
          let d0 = d;
          this.area(() => { const q = d0 === null ? hd(P.pos, this.pos) : d0; d0 = null; a.tick = (a.tick || 0) - dt; if (q < 6 && P.pos.y < this.wy + 1.5 && a.tick <= 0) { a.tick = 0.5; this.hit(NUM.dmg.whirl, 'aoe', P.pos.clone()); } }, a, 0, { tick: 0 });
          if (Math.random() < dt * 30) { const an = Math.random() * 6.28, r = U.rand(2, 10 * k); G.fx.norm.spawn(this.pos.x + Math.sin(an) * r, this.wy + 0.1, this.pos.z + Math.cos(an) * r, Math.cos(an) * 3, U.rand(0.5, 1.5), -Math.sin(an) * 3, 0.6, 0.15, 0.4, 0.85, 0.93, 0.95, 0.6, 2, 1); }
        }
        // the arms not striking stir the water round it
        for (const arm of this.freeArms()) { const R = this.armRoot(arm, V()), an = this.t * 1.8 + arm.th; arm.busy = a; this.setCtl(arm, R.clone().add(V(0, 1.5, 0)), V(this.pos.x + Math.sin(an) * 5, 1, this.pos.z + Math.cos(an) * 5), V(this.pos.x + Math.sin(an + 0.8) * 8, this.wy - 0.2, this.pos.z + Math.cos(an + 0.8) * 8), 0.2, 0, 6, 0.5); (a.stir || (a.stir = new Set())).add(arm); }
        // blows on you meanwhile
        for (const tb of a.blows) {
          if (a.t >= tb && !(a.done || (a.done = new Set())).has(tb)) {
            a.done.add(tb);
            const arm = a.stir && [...a.stir][0];
            if (arm) { a.stir.delete(arm); arm.busy = null; this.newStrike(a, arm, this.reach(P.pos.clone().setY(0), 15.5), 1.15, tb, 3, NUM.dmg.slam); }
          }
        }
        if (a.st) for (const s of a.st) this.runStrike(a, s, dt);
        const over = a.t > W + DUR && (!a.st || a.st.every((s) => s.over));
        if (over) { V0.visible = false; if (a.stir) for (const arm of a.stir) if (arm.busy === a) arm.busy = null; }
        return over;
      }
      // 乱打 (phase 3): arm after arm comes down along a line running from the basin through where you stand
      a_barrage(a, dt) {
        const P = Pl();
        if (!a.st) {
          const dir = V(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z), d = dir.length(); dir.normalize();
          const L = this.freeArms();
          for (let i = 0; i < 4 && L.length; i++) {
            const T = this.reach(this.pos.clone().addScaledVector(dir, clamp(d - 6 + i * 4, 4, 17)), 16);
            const arm = this.pickArm(T, L); L.splice(L.indexOf(arm), 1);
            this.newStrike(a, arm, T, 1.15, i * 0.3, 2.7, NUM.dmg.barrage, 0.7);
          }
          if (!a.st) return true;
          G.sfx.monster(this.pos.clone().setY(2), 'roar', 0.5, 1);
        }
        let all = true; for (const s of a.st) if (!this.runStrike(a, s, dt)) all = false;
        return all;
      }
      // the arms of the wells (phase 3): each strikes at whoever comes near its well, on its own clock
      tickWells(dt) {
        if (this.phase < 3 || this.state !== 'fight') return;
        const P = Pl();
        for (const arm of this.arms) {
          if (!arm.well || arm.hidden || arm.dead || !arm.wellP || arm.g < 1) continue;
          if (arm.wellAct) {
            const w = arm.wellAct; w.t += dt * this.rate();
            const fake = { t: w.t, tl: w.tl, st: [w.s] };
            const done = this.runStrike(fake, w.s, dt); w.tl = fake.tl;
            if (done) { arm.wellAct = null; arm.wellT = U.rand(4.5, 7); }
            continue;
          }
          arm.wellT = (arm.wellT || 3) - dt;
          if (arm.wellT <= 0 && hd(P.pos, arm.wellP) < 10.5) {
            const w = { t: 0, tl: [] }, T = P.pos.clone().setY(0), d = hd(T, arm.wellP);
            if (d > 9.5) { T.x = arm.wellP.x + (T.x - arm.wellP.x) / d * 9.5; T.z = arm.wellP.z + (T.z - arm.wellP.z) / d * 9.5; }
            const fake = { t: 0, tl: w.tl }; w.s = this.newStrike(fake, arm, T, 1.1, 0, 2.6, NUM.dmg.well, 1.0); w.tl = fake.tl; arm.wellAct = w;
          }
        }
      }
      // ---------------------------------------------------------------- what it throws and leaves (on the host; their nodes are sent)
      tickObjs(dt) {
        const P = Pl(), o = this.root.position, GR = 14;
        for (const g of this.objs.globs) {
          if (!g.live) continue;
          g.t += dt; g.v.y -= GR * dt;
          g.m.position.addScaledVector(g.v, dt);
          g.m.scale.setScalar(1 + Math.sin(g.t * 22) * 0.12);
          g.mk.scale.setScalar(0.5 + 1.75 * Math.min(1, g.t / g.tf)); // (the spatter spreads to the circle's edge as it falls)
          const wp = V(g.m.position.x + o.x, g.m.position.y, g.m.position.z + o.z);
          if (Math.random() < 0.7) G.fx.norm.spawn(wp.x, wp.y, wp.z, 0, 0, 0, 0.45, 0.22, 0.5, 0.05, 0.03, 0.08, 0.7, 0, 1);
          const S = g.T, ink = () => { this.hit(NUM.dmg.ink, 'aoe', S.clone()); P.faBlind = Math.max(P.faBlind || 0, 1.8); P.st.slow = Math.max(P.st.slow || 0, 1.2); }; // (S: its book too, a new one each throw)
          if (g.v.y < 0 && g.t < g.tf && wp.y > S.y) this.downOn(S, V(wp.x, S.y, wp.z), 1.1, wp.y - 0.4, { up: 2.4, arc: true }, ink);
          if (g.t >= g.tf || (g.v.y < 0 && wp.y <= g.T.y)) { // (coming down: the funnel can lie lower than the floor beside the basin, and a gob burst on you as it was spat)
            g.live = false; g.m.visible = false; g.mk.visible = false; G.fx.endTelegraph(g.tele);
            const T = g.T, inW = T.y < 0;
            G.fx.blood(T.clone().setY(T.y + 0.2), V(0, 1, 0), 0x120a1c, 24); G.fx.smoke(T.clone().setY(T.y + 0.3), 4, 1.2, 0x140e1c, 0.4, 1.2);
            G.sfx.splash ? G.sfx.splash(T, 0.7) : G.sfx.impact(T, 'flesh');
            if (inW && G.Water) G.Water.splash(T, 0.8, { silent: true });
            this.area(() => { if (!T.air && hd(P.pos, T) < 2.3 && P.pos.y < T.y + 2.4) ink(); }, T, 0, { air: false });
            const pu = this.objs.puddles.find((q) => q.t >= q.life) || this.objs.puddles[0];
            pu.t = 0; pu.life = inW ? 4 : 7; pu.r = inW ? 3 : 2.1; pu.m.visible = true; pu.m.position.set(T.x - o.x, T.y + 0.04, T.z - o.z); pu.m.rotation.y = Math.random() * 6.28; pu.m.scale.setScalar(0.3);
            G.combat.zone(V(T.x, T.y, T.z), 2.0, pu.life, 'ink', NUM.dmg.inkDps * this.dmgScale, { enemy: true, elem: 'water' });
          }
        }
        for (const pu of this.objs.puddles) {
          if (pu.t >= pu.life) { if (pu.m.visible) pu.m.visible = false; continue; }
          pu.t += dt; const k = Math.min(1, pu.t / 0.35) * Math.min(1, (pu.life - pu.t) / 0.8);
          pu.m.scale.setScalar(Math.max(0.01, pu.r * (0.6 + 0.4 * k)));
        }
        for (const d of this.objs.drums) {
          if (d.state === 'fly') {
            d.t += dt; d.v.y -= GR * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += dt * 5; d.m.rotation.z += dt * 2;
            const wp = V(d.m.position.x + o.x, d.m.position.y, d.m.position.z + o.z);
            const S = d.T, on = () => { this.hit(NUM.dmg.rock, 'aoe', S.clone(), 'earth'); const kd = P.pos.clone().sub(S).setY(0).normalize(); P.vel.addScaledVector(kd, 8); P.vel.y = Math.max(P.vel.y, 4); };
            if (d.v.y < 0 && d.t < d.tf && wp.y > S.y + 0.75) this.downOn(S, V(wp.x, S.y, wp.z), 1.5, wp.y - 0.75, { up: 3, arc: true }, on);
            if (d.t >= d.tf || wp.y <= d.T.y + 0.75) {
              d.state = 'lie'; d.t = 0; G.fx.endTelegraph(d.tele);
              const T = d.T;
              d.m.position.set(T.x - o.x, T.y + 0.75, T.z - o.z); d.m.rotation.set(Math.PI / 2, Math.random() * 6, 0);
              G.fx.explosion(T.clone().setY(T.y + 0.5), 2.6, 0x9a9080, { decal: false, noSmoke: true });
              G.fx.debris(T.clone().setY(T.y + 0.8), this.mStone, 10, 0.32, 7); G.fx.dust(T.clone().setY(0.2), V(0, 1, 0), 0x7a7266, 20);
              G.fx.ring(T.clone().setY(T.y + 0.05), 3.8, 0x8a8070, 0.4);
              if (T.y < 0 && G.Water) G.Water.splash(T, 1.4, { column: true, silent: true });
              G.sfx.explosion(T, 1.0); G.sfx.breakObj && G.sfx.breakObj(T, 'stone'); P.addShake(Math.max(0.1, 0.6 - hd(P.pos, T) * 0.03));
              this.area(() => { if (!T.air && hd(P.pos, T) < 3.4 && P.pos.y < T.y + 3) on(); }, T, 0, { air: false });
            }
          } else if (d.state === 'lie') {
            d.t += dt;
            if (d.t > 1.0) { d.m.scale.setScalar(Math.max(0.01, 1 - (d.t - 1) * 2.5)); if (d.t > 1.4) { d.state = 'off'; d.m.visible = false; d.m.scale.setScalar(1); G.fx.dust(V(d.m.position.x + o.x, 0.3, d.m.position.z + o.z), V(0, 1, 0), 0x7a7266, 10); } }
          }
        }
        for (const c of this.objs.chunks) {
          if (c.t > 3) { if (c.m.visible) c.m.visible = false; continue; }
          c.t += dt; c.v.y -= GR * dt; c.m.position.addScaledVector(c.v, dt);
          c.m.rotation.x += c.av.x * dt; c.m.rotation.z += c.av.z * dt;
          const wx = c.m.position.x + o.x, wz = c.m.position.z + o.z, gy = this.groundAt(wx, wz);
          if (c.m.position.y < gy + 0.3) { if (!c.landed) { c.landed = true; if (gy < 0 && G.Water) G.Water.splash(V(wx, gy, wz), 1.1, { column: true }); else G.fx.dust(V(wx, 0.2, wz), V(0, 1, 0), 0x4a4048, 8); } c.m.position.y = gy < 0 ? c.m.position.y : gy + 0.3; c.v.multiplyScalar(gy < 0 ? 0.9 : 0.6); c.av.multiplyScalar(0.8); if (gy < 0) c.v.y = -0.8; }
          if (c.t > 2.2) c.m.scale.setScalar(Math.max(0.01, 1 - (c.t - 2.2) / 0.8));
          if (c.t > 3) c.landed = false;
        }
      }
      // ---------------------------------------------------------------- the fall: the arms thrash, then go limp and slide into the
      // water; the body sinks leaning back, its eyes close, and its ink spreads over the whole basin
      kill() {
        if (this.dead) return;
        super.kill();
        this.deathT = 0;
      }
      updateDeath(dt) {
        this.deathT += dt; this.t += dt;
        const t = this.deathT, J = this.J, P = Pl();
        J.clk.position.x += dt;
        if (t < 1.3) {
          for (const a of this.arms) if (a.ctl.visible && !a.well) { const R = this.armRoot(a, V()), an = this.yaw + a.th + Math.sin(t * 9 + a.i) * 0.6, out = V(Math.sin(an), 0, Math.cos(an)); this.setCtl(a, R.clone().add(V(0, 3, 0)), R.clone().addScaledVector(out, 4).setY(6 + Math.sin(t * 11 + a.i) * 2), R.clone().addScaledVector(out, 8).setY(4 + Math.sin(t * 13 + a.i * 2) * 3), 0.6, 0, 10, 2); }
          this.lean = -0.35 + Math.sin(t * 14) * 0.08; this.roll = Math.sin(t * 9) * 0.1;
          if (!this._d0) { this._d0 = true; G.sfx.monster(this.pos.clone().setY(3), 'roar', 0.3, 1.5); G.sfx.monster(this.pos.clone().setY(2), 'die', 0.4, 1.2); P.addShake(0.8); }
          if (Math.random() < dt * 6) { const b = J.mantle.localToWorld(V(U.rand(-1.5, 1.5), U.rand(1, 4), U.rand(-1.5, 1))); G.fx.blood(b, V(0, 1, 0), 0x1a1024, 10); }
        } else {
          for (const a of this.arms) if (a.ctl.visible) { const R = this.armRoot(a, V()), an = this.yaw + a.th, out = V(Math.sin(an), 0, Math.cos(an)), sink = Math.min(1, (t - 1.3) / 2.5); if (a.well) this.setCtl(a, R.clone().add(V(0, 2 - sink * 4, 0)), R.clone().add(V(1, 1 - sink * 4, 0)), R.clone().add(V(2, -sink * 4, 0)), 0.05, 0, 1.6, 0.6); else this.setCtl(a, R.clone().addScaledVector(out, 2).setY(this.wy + 0.2 - sink * 1.6), R.clone().addScaledVector(out, 5.5).setY(this.wy - sink * 1.3), R.clone().addScaledVector(out, 9).setY(this.wy - 0.1 - sink * 1.2), 0.04, 0, 1.4, 0.5); }
          this.lift = -1.2 - Math.max(0, t - 2.4) * 1.9; this.liftRate = 1.2; this.lean = U.damp(this.lean, -0.45, 1, dt); this.roll = U.damp(this.roll, 0.18, 1, dt);
          // the ink spreading over the water
          const ic = J.inkCloud, k = clamp((t - 1.5) / 3, 0, 1);
          ic.visible = true; ic.position.set(this.pos.x - this.root.position.x, this.wy + 0.06, this.pos.z - this.root.position.z);
          ic.scale.set(Math.max(0.01, k * 11), 1, Math.max(0.01, k * 10)); ic.material.opacity = 0.75 * k * Math.min(1, (6.5 - t) / 1.2);
          if (Math.random() < dt * 10) { const x = this.pos.x + U.rand(-6, 6) * k, z = this.pos.z + U.rand(-6, 6) * k; G.fx.norm.spawn(x, this.wy + 0.05, z, 0, 0.3, 0, 0.8, 0.2, 0.6, 0.06, 0.04, 0.1, 0.7, 0, 1); if (Math.random() < 0.4 && G.Water) G.Water.ripple(x, z, 0.5); }
          if (!this._d1 && t > 2.2) { this._d1 = true; G.sfx.monster(this.pos.clone().setY(1), 'groan', 0.28, 1.1); G.sfx.bubbles && G.sfx.bubbles(this.pos.clone().setY(this.wy), 14, 0.7); }
        }
        this.poseBody(dt);
        this.vis(dt);
        if (t > 6.5) {
          G.sfx.bell(); this.dispose(); BS.active = null; BS.defeated(this);
          return true;
        }
        return false;
      }
      putAway() {
        for (const g of this.objs.globs) { g.live = false; g.m.visible = false; g.mk.visible = false; }
        for (const d of this.objs.drums) { d.state = 'off'; d.m.visible = false; d.m.scale.setScalar(1); }
      }
      extraDispose() {
        this.putAway();
        const P = Pl(); if (P && P.dragT > 0 && this.act && this.act.held) P.dragT = 0;
        if (this.J) this.J.vortex.visible = false;
      }
      dispose() { super.dispose(); if (this.rig && this.rig.parent) this.rig.parent.remove(this.rig); }
      // ---------------------------------------------------------------- colours of one of a group (0 the first)
      setVariant(k) {
        const v = VAR[k % VAR.length] || VAR[0]; this.var = v; this.vk = k;
        this.mSkin.color.setHex(v.skin); this.mSkinP.color.setHex(v.skin); this.mEye.emissive.setHex(v.eye); this.mWeed.color.setHex(v.weed);
      }
    }
    // ---- the attacks it picks among (bosstest.js forces each in turn; multiboss.js: the plain ones may run beside another's big move)
    const ATK = [
      { k: 'slam', ph: 1, w: 3, max: 16.5, plain: true },
      { k: 'sweep', ph: 1, w: 2, max: 15, plain: true },
      { k: 'grab', ph: 1, w: 1.6, min: 4, max: 15.5 },
      { k: 'ink', ph: 1, w: 2, min: 4, plain: true },
      { k: 'hurl', ph: 2, w: 1.6, min: 7 },
      { k: 'dive', ph: 2, w: 1.1 },
      { k: 'barrage', ph: 3, w: 1.6, max: 24, arms: 3 },
      { k: 'whirl', ph: 3, w: 1.0, arms: 2 },
    ];
    BS.CLS[ID] = Devilfish;
    BS.Devilfish = Devilfish;
    // ---- a group: its big moves one at a time like the others (multiboss.js)
    if (BS.isBig) { const ib = BS.isBig; BS.isBig = function (b, a) { if (b instanceof Devilfish) return !!a && !(ATK.find((q) => q.k === a.k) || {}).plain; return ib.apply(this, arguments); }; }
    // ---- the codex's model: its arms (kept outside the root in a fight) put back on it, spread out of the water
    if (BS.buildModelOnly) {
      const bm = BS.buildModelOnly;
      BS.buildModelOnly = function (id) {
        const m = bm.apply(this, arguments);
        if (m && m.boss instanceof Devilfish) { const b = m.boss; try { b.showPose(); b.rig.position.copy(b.root.position).negate(); m.root.add(b.rig); b.rig.position.set(-b.pool.cx, 0, -b.pool.cz); } catch (e) { console.error(e); } }
        return m;
      };
    }
    // ---- the shaders of its body, arms and ink made with the hall's own (warmup.js lateKit)
    if (G.Warm && G.Warm.lateKit) {
      const lk = G.Warm.lateKit;
      G.Warm.lateKit = function () {
        const kit = lk.apply(this, arguments);
        try { const w = G.world; if (kit && w && (w.fbPool || (w.abyssIds && w.abyssIds.includes(ID))) && BS.buildModelOnly) { const m = BS.buildModelOnly(ID, 5); if (m) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } } } catch (e) { /* made at the fight's start */ }
        return kit;
      };
    }
    // ---- the entry, its depth and its element
    const def = { id: ID, name: '水葬の大蛸', title: 'THE DROWNER', icon: '🌊', field: true,
      desc: '水没回廊の底の貯水槽に棲む大蛸。沈んだ兵の兜と剣を体に残し、十本の腕で水辺の獲物を掴んで沈める。',
      mech: ['眼が弱点', '腕を3本落とすと頭が下がる', '掴まれたら腕を撃て', '薙ぎ払いは跳ぶ・しゃがむで避ける', 'HP30%で井戸からも腕が出る'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID[ID] = G.BOSSES.find((b) => b.id === ID);
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['water', 'volt'];
    BS.fbFlooded = { NUM, VAR, ARM };
  }
  // its field's own guardian: met in every guardian's hall of the drowned corridor (runplan.js R.FIELD_BOSS; its depth's strength from there)
  { const R0 = (G.Run = G.Run || {}); (R0.FIELD_BOSS = R0.FIELD_BOSS || {}).flooded = ID; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
})();
