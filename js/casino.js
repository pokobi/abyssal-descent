'use strict';
// The casino (its room kind is 'casino': levelgen.js LG.room, rooms2.js): a gaming hall under a roof, the same under every field, its
// machines played where they stand - walk up, one press, and the thing itself turns. No dialog is opened over any of it.
//  - CZ.build(w, W, D, c, gates): the hall: its panelled walls, floor, roof, pillars and lamps, the counter and its shelves, the machines
//    (shaped here, registered with gfx.js's furniture G.GFX.PROP and set down in the world's own mesh by props.js P.put; what turns is
//    kept apart). Nothing here draws on the level's dice
//  - CZ.setup(c): the dealer behind the counter (he only watches), the machines made ready
//  - the slot machines (sixteen, SLOTS turns a visit between them), the chest wheel (LOTS spins a visit; its sectors are as wide as
//    their odds), the two roulette tables (the stake is a share of what you hold, on red). CZ.ODDS is the one table of their numbers
//  - a draw is made and its price taken as it is begun; what it won is kept with the run (GM.run.lots: a the area, n / s the spins
//    and turns left, w / e the coins still to be handed over, p the chest wheel's outcome still to come) until the reels, the ball or the wheel have
//    stopped, so a page closed midway loses nothing and the purse does not tell the outcome before the machine does
//  - in a shared run each player's draws are their own; the others see the machine turn (CZ.net / CZ.remote)
(function () {
  const CZ = (G.Casino = {});
  const V3 = THREE.Vector3, TAU = Math.PI * 2, HX = Math.PI / 2;
  const V = (x, y, z) => new V3(x, y, z);
  const GEO = () => G.GFX.Geo;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const hs = (a, b, k) => { const v = Math.sin(a * 12.9898 + b * 78.233 + (k || 0) * 37.719) * 43758.5453; return v - Math.floor(v); };

  // ---------------- the numbers ----------------
  // table: the stake is frac of what you hold (min at least), won back mul times over with the chance win
  // lot: the wheel's sectors in order round it (k: the chest's tier, or 'm' the mimic; p: its share of the rim, which is its chance)
  // slot: pay: [chance, times the stake], the rest nothing (0.3 + 0.3 + 0.3 + 0.4: 1.3 times the stake comes back on average)
  CZ.ODDS = {
    table: { win: 0.47, mul: 2, frac: 0.25, min: 100 },
    lot: { base: 500, n: 2, rim: [[0, 0.1375], [1, 0.1], [0, 0.1375], [1, 0.1], [0, 0.1375], [1, 0.1], [0, 0.1375], [2, 0.08], ['m', 0.07]] },
    slot: { base: 150, n: 5, pay: [[0.006, 50], [0.02, 15], [0.06, 5], [0.2, 2]] },
  };
  const OD = CZ.ODDS;

  // ---------------- the pictures: one sheet for the reels, the signs, the wheels and the table's cloth ----------------
  // the reels' five signs: 0 cherries, 1 a gem, 2 a skull, 3 a crown, 4 a bell
  const SYM = { cherry: 0, gem: 1, skull: 2, crown: 3, bell: 4 };
  const A = 1024, BOX = { sign: [0, 0, 256, 256], pay: [256, 0, 256, 320], cloth: [512, 0, 512, 256], plate: [512, 256, 512, 128], plate2: [512, 384, 512, 128], disc: [0, 512, 512, 512], wheel: [512, 512, 512, 512] };
  const cell = (k) => [k * 102, 400, 102, 102];
  // the pockets of the roulette's wheel, in its order (37: the double nought)
  const POCK = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, 37, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2];
  const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const SERIF = '"Cinzel","Shippori Mincho","Yu Mincho",serif';
  function symbol(g, k, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.lineJoin = g.lineCap = 'round';
    if (k === SYM.cherry) {
      g.strokeStyle = '#3f6a2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(34, 62); g.quadraticCurveTo(38, 34, 62, 16); g.moveTo(66, 66); g.quadraticCurveTo(68, 38, 62, 16); g.stroke();
      g.fillStyle = '#4f8a34'; g.beginPath(); g.ellipse(76, 22, 16, 7, 0.35, 0, TAU); g.fill();
      for (const [a, b] of [[32, 70], [68, 74]]) { g.fillStyle = '#b3161c'; g.beginPath(); g.arc(a, b, 17, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,214,200,.75)'; g.beginPath(); g.ellipse(a - 6, b - 7, 4.5, 3, -0.6, 0, TAU); g.fill(); }
    } else if (k === SYM.gem) {
      g.fillStyle = '#2f8fc8'; g.beginPath(); g.moveTo(26, 28); g.lineTo(74, 28); g.lineTo(90, 46); g.lineTo(50, 90); g.lineTo(10, 46); g.closePath(); g.fill();
      g.fillStyle = '#8fd4f2'; g.beginPath(); g.moveTo(26, 28); g.lineTo(38, 46); g.lineTo(10, 46); g.closePath(); g.fill(); g.beginPath(); g.moveTo(38, 46); g.lineTo(62, 46); g.lineTo(50, 90); g.closePath(); g.fill();
      g.fillStyle = '#c9eefc'; g.beginPath(); g.moveTo(38, 46); g.lineTo(50, 28); g.lineTo(62, 46); g.closePath(); g.fill();
      g.strokeStyle = '#174a6c'; g.lineWidth = 3; g.beginPath(); g.moveTo(26, 28); g.lineTo(74, 28); g.lineTo(90, 46); g.lineTo(50, 90); g.lineTo(10, 46); g.closePath(); g.moveTo(10, 46); g.lineTo(90, 46); g.stroke();
    } else if (k === SYM.skull) {
      g.fillStyle = '#2a2320'; g.beginPath(); g.arc(50, 44, 31, 0, TAU); g.fill(); g.fillRect(34, 62, 32, 24);
      g.fillStyle = '#efe4c8'; g.beginPath(); g.ellipse(38, 47, 8.5, 9.5, 0, 0, TAU); g.ellipse(62, 47, 8.5, 9.5, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(50, 56); g.lineTo(45, 66); g.lineTo(55, 66); g.closePath(); g.fill();
      for (const a of [41, 48.5, 56]) g.fillRect(a, 74, 3, 13);
    } else if (k === SYM.crown) {
      g.fillStyle = '#d79a22'; g.beginPath(); g.moveTo(14, 78); g.lineTo(9, 34); g.lineTo(31, 52); g.lineTo(50, 18); g.lineTo(69, 52); g.lineTo(91, 34); g.lineTo(86, 78); g.closePath(); g.fill(); g.strokeStyle = '#7a4c0c'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#f4cf6a'; g.fillRect(15, 66, 70, 7); g.fillStyle = '#b3161c'; for (const [a, b, r] of [[50, 18, 6], [9, 34, 5], [91, 34, 5]]) { g.beginPath(); g.arc(a, b, r, 0, TAU); g.fill(); }
    } else {
      g.fillStyle = '#d79a22'; g.beginPath(); g.moveTo(16, 74); g.quadraticCurveTo(28, 64, 29, 44); g.quadraticCurveTo(31, 20, 50, 19); g.quadraticCurveTo(69, 20, 71, 44); g.quadraticCurveTo(72, 64, 84, 74); g.closePath(); g.fill(); g.strokeStyle = '#7a4c0c'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#7a4c0c'; g.beginPath(); g.arc(50, 80, 8, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,240,190,.8)'; g.beginPath(); g.ellipse(41, 38, 4, 12, 0.25, 0, TAU); g.fill();
    }
    g.restore();
  }
  // a chest seen from its front (the wheel's sectors), by its tier; 'm': one with teeth
  function chestSign(g, k, x, y, s) {
    const C = { 0: ['#6b4a2c', '#a08a68'], 1: ['#3c5f78', '#cfdde6'], 2: ['#7a2a1c', '#f0c050'], m: ['#3a1512', '#d8542c'] }[k];
    g.save(); g.translate(x, y); g.scale(s / 100, s / 100); g.translate(-50, -50);
    g.fillStyle = C[0]; g.beginPath(); g.moveTo(12, 46); g.lineTo(12, 38); g.quadraticCurveTo(14, 18, 34, 18); g.lineTo(66, 18); g.quadraticCurveTo(86, 18, 88, 38); g.lineTo(88, 46); g.closePath(); g.fill(); g.fillRect(12, 50, 76, 34);
    g.strokeStyle = C[1]; g.lineWidth = 5; g.strokeRect(12, 50, 76, 34); g.beginPath(); g.moveTo(12, 46); g.lineTo(12, 38); g.quadraticCurveTo(14, 18, 34, 18); g.lineTo(66, 18); g.quadraticCurveTo(86, 18, 88, 38); g.lineTo(88, 46); g.closePath(); g.stroke();
    g.fillStyle = C[1];
    if (k === 'm') { for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(16 + i * 12, 46); g.lineTo(22 + i * 12, 60); g.lineTo(28 + i * 12, 46); g.closePath(); g.fill(); } g.beginPath(); g.arc(34, 34, 5, 0, TAU); g.arc(66, 34, 5, 0, TAU); g.fill(); } else { g.fillRect(42, 44, 16, 18); if (k > 0) { g.fillRect(26, 18, 6, 66); g.fillRect(68, 18, 6, 66); } }
    g.restore();
  }
  let SHEET = null;
  function sheet() {
    if (SHEET) return SHEET;
    const c = document.createElement('canvas'); c.width = c.height = A; const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const inBox = (b, f) => { g.save(); g.translate(b[0], b[1]); g.beginPath(); g.rect(0, 0, b[2], b[3]); g.clip(); f(b[2], b[3]); g.restore(); };
    // the round sign on a slot machine's head
    inBox(BOX.sign, (w) => { const r = w / 2, q = g.createRadialGradient(r, r, 10, r, r, r); q.addColorStop(0, '#8a1218'); q.addColorStop(1, '#3a0608'); g.fillStyle = q; g.fillRect(0, 0, w, w); g.strokeStyle = '#d9a548'; g.lineWidth = 6; g.beginPath(); g.arc(r, r, r - 14, 0, TAU); g.stroke(); g.fillStyle = '#ffdf94'; g.font = '900 96px ' + SERIF; g.fillText('777', r, r + 6); });
    // what the reels pay, on the machine's belly
    inBox(BOX.pay, (w, h) => {
      g.fillStyle = '#210a0a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c8973e'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
      const rows = [[[3, 3, 3], 0], [[1, 1, 1], 1], [[4, 4, 4], 2], [[0, 0], 3]];
      rows.forEach(([s, i], j) => { const y = 24 + j * 70; s.forEach((k, m) => { g.fillStyle = '#efe4c8'; g.fillRect(20 + m * 46, y + 8, 42, 44); symbol(g, k, 21 + m * 46, y + 10, 40); }); g.fillStyle = '#ffdf94'; g.textAlign = 'right'; g.font = '700 38px ' + SERIF; g.fillText('×' + OD.slot.pay[i][1], w - 20, y + 25); g.font = '500 17px ' + SERIF; g.fillStyle = '#c9a878'; g.fillText(+(OD.slot.pay[i][0] * 100).toFixed(1) + '%', w - 21, y + 52); });
      g.textAlign = 'center';
    });
    // the roulette's cloth: the numbers in three rows, red and black under them
    inBox(BOX.cloth, (w, h) => {
      g.fillStyle = '#14492f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9c890'; g.lineWidth = 2.5;
      const x0 = 56, cw = 36, ch = 50, y0 = 14; g.fillStyle = '#1f6b42'; g.fillRect(14, y0, x0 - 18, ch * 3); g.strokeRect(14, y0, x0 - 18, ch * 3); g.font = '700 22px ' + SERIF; g.fillStyle = '#f2e6c4'; g.fillText('0', 33, y0 + ch * 0.75); g.fillText('00', 33, y0 + ch * 2.25);
      for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) { const n = i * 3 + (3 - j); g.fillStyle = RED.has(n) ? '#93191c' : '#171310'; g.fillRect(x0 + i * cw, y0 + j * ch, cw, ch); g.strokeRect(x0 + i * cw, y0 + j * ch, cw, ch); g.fillStyle = '#f2e6c4'; g.fillText(String(n), x0 + (i + 0.5) * cw, y0 + (j + 0.5) * ch + 1); }
      g.fillStyle = '#93191c'; g.fillRect(x0, y0 + ch * 3 + 10, cw * 6 - 5, 62); g.strokeRect(x0, y0 + ch * 3 + 10, cw * 6 - 5, 62); g.fillStyle = '#171310'; g.fillRect(x0 + cw * 6 + 5, y0 + ch * 3 + 10, cw * 6 - 5, 62); g.strokeRect(x0 + cw * 6 + 5, y0 + ch * 3 + 10, cw * 6 - 5, 62);
      g.fillStyle = '#f2e6c4'; g.font = '700 34px ' + SERIF; g.fillText('赤', x0 + cw * 3, y0 + ch * 3 + 42); g.fillText('黒', x0 + cw * 9, y0 + ch * 3 + 42);
    });
    // two plates of old brass: the wheel's name, the roulette's
    const plate = (b, t) => inBox(b, (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#4a0d10'); q.addColorStop(1, '#2a0608'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9a548'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#ffdf94'; g.font = '700 66px ' + SERIF; g.fillText(t, w / 2, h / 2 + 3); });
    plate(BOX.plate, '宝箱くじ'); plate(BOX.plate2, '赤なら2倍');
    // the roulette's wheel from above
    inBox(BOX.disc, (w) => {
      const r = w / 2; g.fillStyle = '#3a2012'; g.fillRect(0, 0, w, w);
      POCK.forEach((n, i) => { const a = i / 38 * TAU, b = (i + 1) / 38 * TAU; g.beginPath(); g.moveTo(r, r); g.arc(r, r, r - 2, a, b); g.closePath(); g.fillStyle = n === 0 || n === 37 ? '#1f6b42' : RED.has(n) ? '#9c1a1e' : '#14100e'; g.fill(); g.strokeStyle = '#d6a953'; g.lineWidth = 2; g.stroke(); g.save(); g.translate(r, r); g.rotate((a + b) / 2 + HX); g.fillStyle = '#f2e6c4'; g.font = '700 22px ' + SERIF; g.fillText(n === 37 ? '00' : String(n), 0, -r * 0.91); g.restore(); });
      g.strokeStyle = '#d6a953'; g.lineWidth = 5; g.beginPath(); g.arc(r, r, r * 0.82, 0, TAU); g.stroke();
      const q = g.createRadialGradient(r, r, 10, r, r, r * 0.62); q.addColorStop(0, '#7a4a24'); q.addColorStop(1, '#3a2012'); g.fillStyle = q; g.beginPath(); g.arc(r, r, r * 0.62, 0, TAU); g.fill(); g.stroke();
    });
    // the chest wheel: each sector as wide as its chance
    inBox(BOX.wheel, (w) => {
      const r = w / 2, COL = { 0: '#4a3826', 1: '#24485e', 2: '#b07c22', m: '#6e1214' }; let t = 0; g.fillStyle = '#1c120c'; g.fillRect(0, 0, w, w);
      for (const [k, p] of OD.lot.rim) {
        const a = -HX + t * TAU, b = a + p * TAU; t += p; g.beginPath(); g.moveTo(r, r); g.arc(r, r, r - 3, a, b); g.closePath(); g.fillStyle = COL[k]; g.fill(); g.strokeStyle = '#ecd08a'; g.lineWidth = 4; g.stroke();
        g.save(); g.translate(r, r); g.rotate((a + b) / 2 + HX); chestSign(g, k, 0, -r * 0.7, 84); g.restore();
      }
      g.fillStyle = '#4a2a16'; g.beginPath(); g.arc(r, r, r * 0.26, 0, TAU); g.fill(); g.strokeStyle = '#d6a953'; g.lineWidth = 8; g.stroke();
    });
    for (let k = 0; k < 5; k++) inBox(cell(k), (w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#d9cba8'); q.addColorStop(0.5, '#f4ead0'); q.addColorStop(1, '#d9cba8'); g.fillStyle = q; g.fillRect(0, 0, w, h); symbol(g, k, 9, 9, 84); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return (SHEET = t);
  }
  // a part of the sheet as the corners of a face: u0, v0 (left, bottom), u1, v1
  const uvb = (b) => [b[0] / A, 1 - (b[1] + b[3]) / A, (b[0] + b[2]) / A, 1 - b[1] / A];
  const onSheet = (g, b) => { const q = uvb(b), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, q[0] + uv.getX(i) * (q[2] - q[0]), q[1] + uv.getY(i) * (q[3] - q[1])); return g; };

  // ---------------- what it is made of (one set for every field, lent to the world it stands in) ----------------
  let SET = null;
  function lend(w) {
    if (!SET) {
      const T = G.Tex.tex, S = {};
      const mk = (tex, col, rough, metal, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(col), roughness: rough, metalness: metal }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); m.envMapIntensity = 0.35; return m; };
      S.czWood = mk(T.planks, '#7a4a2c', 0.62, 0, 0.7);
      S.czLacq = mk(T.smooth, '#8a1a1c', 0.38, 0.05, 0.3);
      S.czFelt = mk(T.cloth, '#2c7a50', 1, 0, 0.6);
      S.czGlass = mk(T.smooth, '#ffffff', 0.16, 0.1, 0.1);
      S.czIvory = mk(T.smooth, '#ffffff', 0.5, 0, 0.2);
      S.czArt = new THREE.MeshStandardMaterial({ map: sheet(), roughness: 0.75 });
      S.czLit = new THREE.MeshStandardMaterial({ map: sheet(), roughness: 0.5, emissive: 0xffffff, emissiveMap: sheet(), emissiveIntensity: 0.42 });
      for (const k of ['czArt', 'czLit']) S[k].envMapIntensity = 0.35;
      SET = { plain: S, vc: {} }; for (const k in S) { const c = S[k].clone(); c.vertexColors = true; SET.vc[k] = c; }
    }
    // (a blue world keeps its own copy of the table: lent to that one too)
    for (const k in SET.plain) { if (!w.mats[k]) w.mats[k] = SET.plain[k]; if (!w.mats.vc[k]) w.mats.vc[k] = SET.vc[k]; }
  }

  // ---------------- shapes ----------------
  function boxUV(g, k) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) * k, y = p.getY(i) * k, z = p.getZ(i) * k; if (ax >= ay && ax >= az) uv.setXY(i, z, y); else if (ay >= az) uv.setXY(i, x, z); else uv.setXY(i, x, y); }
    return g;
  }
  const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
  const part = (m, list, k, tint) => ({ g: boxUV(GEO().merge(list), k || 1), m, tint: tint ? lin(tint) : null });
  const art = (m, list) => ({ g: GEO().merge(list), m, tint: null });
  const cb = (w, h, d, r, x, y, z, rot) => GEO().xf(G.GFX.makeCbox(w, h, d, r), [x, y, z], rot);
  const cyl = (r, h, x, y, z, seg, rot, r2, open) => GEO().xf(new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, h, seg || 16, 1, !!open), [x, y, z], rot);
  const ball = (r, x, y, z, s) => { const g = new THREE.SphereGeometry(r, 10, 7); if (s) g.scale(s[0], s[1], s[2]); g.translate(x, y, z); return g; };
  const turn = (pts, x, y, z, seg) => { let a = 0; const q = pts.concat([[0, pts[pts.length - 1][1]], [0, pts[0][1]]]); for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p[0] * n[1] - n[0] * p[1]; } const g = GEO().lathe(a < 0 ? pts.slice().reverse() : pts, seg || 20); g.translate(x || 0, y || 0, z || 0); return g; };
  const ring = (R, t, x, y, z, rot, ts) => GEO().xf(new THREE.TorusGeometry(R, t, 6, ts || 32), [x, y, z], rot);
  const quad = (b, w, h, x, y, z, rot) => GEO().xf(onSheet(new THREE.PlaneGeometry(w, h), b), [x, y, z], rot);
  const disc = (b, r, x, y, z, rot) => GEO().xf(onSheet(new THREE.CircleGeometry(r, 40), b), [x, y, z], rot);
  const PROP = {};

  // a slot machine, its back to -z: a cabinet of dark wood on a plinth, a red head with a round sign, the window of the reels in a brass
  // frame, what they pay on its belly, a tray for the coins. Its reels and its lever are not here (they turn: machines)
  const RY = 1.27, RZ = 0.095, RR = 0.205;   // (the reels: how high, how far forward, their radius)
  PROP.cz_slot = () => {
    const wd = [cb(0.86, 0.1, 0.7, 0.012, 0, 0.05, 0), cb(0.8, 0.82, 0.6, 0.02, 0, 0.5, 0)];
    const lq = [cb(0.8, 0.66, 0.08, 0.02, 0, 1.24, -0.26), cb(0.09, 0.66, 0.56, 0.02, -0.355, 1.24, 0), cb(0.09, 0.66, 0.56, 0.02, 0.355, 1.24, 0), cb(0.64, 0.12, 0.5, 0.01, 0, 0.97, 0.02), cb(0.8, 0.32, 0.56, 0.02, 0, 1.63, 0), cyl(0.4, 0.56, 0, 1.79, 0, 32, [HX, 0, 0])];
    const br = [cb(0.84, 0.035, 0.66, 0.008, 0, 0.925, 0.01), cb(0.88, 0.03, 0.72, 0.008, 0, 0.115, 0), ring(0.3, 0.018, 0, 1.8, 0.282, null, 36), ...[-1, 1].map((q) => ring(0.02, 0.012, q * 0.34, 1.52, 0.284, null, 12))];
    // the window's frame and the two bars between the reels
    for (const y of [RY - 0.175, RY + 0.175]) br.push(cb(0.68, 0.035, 0.05, 0.008, 0, y, 0.285)); for (const x of [-0.325, 0.325]) br.push(cb(0.035, 0.38, 0.05, 0.008, x, RY, 0.285)); for (const x of [-0.1, 0.1]) br.push(cb(0.022, 0.33, 0.03, 0.005, x, RY, 0.29));
    // the tray, the coin's slot, the belly's frame
    br.push(cb(0.5, 0.025, 0.2, 0.006, 0, 0.93, 0.4), cb(0.5, 0.07, 0.02, 0.006, 0, 0.965, 0.495), cb(0.02, 0.07, 0.2, 0.006, -0.245, 0.965, 0.4), cb(0.02, 0.07, 0.2, 0.006, 0.245, 0.965, 0.4), cb(0.09, 0.05, 0.02, 0.006, 0.24, 1.02, 0.28), cyl(0.045, 0.08, 0.43, 1.12, 0.05, 14, [0, 0, HX]));
    for (const x of [-0.29, 0.29]) br.push(cb(0.02, 0.7, 0.015, 0.004, x, 0.5, 0.305)); for (const y of [0.155, 0.845]) br.push(cb(0.6, 0.02, 0.015, 0.004, 0, y, 0.305));
    return [part('czWood', wd, 1.2), part('czLacq', lq, 1), part('brass', br, 2), part('dark', [cb(0.62, 0.36, 0.02, 0.002, 0, RY, -0.2), cb(0.07, 0.012, 0.01, 0.001, 0.24, 1.02, 0.291)], 1), art('czLit', [disc(BOX.sign, 0.29, 0, 1.8, 0.2835)]), art('czArt', [quad(BOX.pay, 0.54, 0.66, 0, 0.5, 0.302)])];
  };
  // the counter, w long (its front to +z): red panels in brass, a cloth let into its top, a foot rail
  const BAR = 9;
  PROP.cz_bar = () => {
    const w = BAR, wd = [cb(w, 1.0, 0.56, 0.015, 0, 0.5, 0), cb(w + 0.2, 0.08, 0.8, 0.02, 0, 1.04, 0.02), cb(w + 0.06, 0.1, 0.62, 0.012, 0, 0.05, 0)], lq = [], br = [cyl(0.026, w, 0, 0.2, 0.46, 10, [0, 0, HX])], n = 8;
    for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * w - w / 2, k = w / n; lq.push(cb(k - 0.24, 0.6, 0.03, 0.01, x, 0.54, 0.285)); for (const y of [0.215, 0.865]) br.push(cb(k - 0.16, 0.022, 0.03, 0.005, x, y, 0.292)); for (const s of [-1, 1]) br.push(cb(0.022, 0.67, 0.03, 0.005, x + s * (k / 2 - 0.091), 0.54, 0.292)); if (i) wd.push(cb(0.1, 0.9, 0.05, 0.012, i / n * w - w / 2, 0.5, 0.29)); }
    for (let i = 0; i <= 6; i++) { const x = -w / 2 + 0.3 + i * (w - 0.6) / 6; br.push(cyl(0.014, 0.2, x, 0.2, 0.37, 6, [HX, 0, 0]), ball(0.036, x, 0.2, 0.46)); }
    return [part('czWood', wd, 0.8), part('czLacq', lq, 1), part('brass', br, 2), part('czFelt', [cb(w - 0.14, 0.012, 0.5, 0.002, 0, 1.084, 0.02)], 2)];
  };
  // the shelves behind it and their bottles, a lamp's rail along the top
  const BCOL = ['#3f7a34', '#9a4a18', '#7a1a20', '#c8963c', '#2f5a6a'];
  PROP.cz_shelf = () => {
    const w = BAR - 1.6, wd = [cb(w, 2.9, 0.08, 0.01, 0, 1.45, -0.2), cb(w + 0.3, 0.12, 0.52, 0.02, 0, 2.96, 0), cb(w + 0.2, 0.86, 0.44, 0.015, 0, 0.43, 0)], out = BCOL.map(() => []);
    for (const y of [1.42, 2.0]) wd.push(cb(w, 0.04, 0.34, 0.006, 0, y, 0)); for (const x of [-w / 2, -w / 6, w / 6, w / 2]) wd.push(cb(0.12, 2.9, 0.4, 0.012, x, 1.45, 0.0));
    let i = 0;
    for (const y of [0.86, 1.44, 2.02]) for (let x = -w / 2 + 0.18; x < w / 2 - 0.12; x += 0.15 + hs(i, 3, 1) * 0.1, i++) {
      if (Math.abs(Math.abs(x) - w / 6) < 0.12) continue;
      const r = 0.036 + hs(i, 1, 2) * 0.014, h = 0.2 + hs(i, 2, 3) * 0.1, z = -0.02 + (hs(i, 4, 4) - 0.5) * 0.12;
      out[Math.floor(hs(i, 5, 5) * 5) % 5].push(turn([[0.001, 0], [r, 0.004], [r, h * 0.72], [r * 0.4, h * 0.9], [r * 0.34, h * 1.28], [r * 0.46, h * 1.3], [r * 0.46, h * 1.36], [0.001, h * 1.36]], x, y, z, 9));
    }
    return [part('czWood', wd, 0.8), part('brass', [cb(w + 0.32, 0.03, 0.54, 0.006, 0, 3.035, 0), cb(w + 0.32, 0.03, 0.54, 0.006, 0, 2.89, 0)], 2)].concat(out.map((l, k) => part('czGlass', l, 1, BCOL[k])));
  };
  // chips in little stacks (k: which way they lie), cards, coins in a heap
  const CH = ['#a51c22', '#24201d', '#d0a548', '#eadfc6'];
  const stack = (out, c, x, y, z, n) => { for (let i = 0; i < n; i++) out[c].push(cyl(0.032, 0.0108, x + (hs(i, n, c) - 0.5) * 0.005, y + 0.0062 + i * 0.0124, z + (hs(n, i, c) - 0.5) * 0.005, 14)); };
  const chipParts = (out) => out.map((l, k) => (l.length ? part('czIvory', l, 2, CH[k]) : null)).filter(Boolean);
  for (let k = 0; k < 4; k++) PROP['cz_chips' + k] = () => { const out = [[], [], [], []], n = 3 + Math.floor(hs(k, 1, 9) * 3); for (let i = 0; i < n; i++) stack(out, (i + k) % 4, (i % 3) * 0.078 - 0.07 + hs(i, k, 7) * 0.012, 0, Math.floor(i / 3) * 0.08 + hs(k, i, 8) * 0.012, 2 + Math.floor(hs(i, k, 6) * 8)); return chipParts(out); };
  PROP.cz_coins = () => { const l = []; for (let i = 0; i < 70; i++) { const a = hs(i, 1, 1) * TAU, r = Math.sqrt(hs(i, 2, 2)) * 0.24; l.push(cyl(0.032, 0.006, Math.cos(a) * r, 0.01 + hs(i, 3, 3) * 0.15 * (1 - r / 0.27), Math.sin(a) * r, 10, [(hs(i, 4, 4) - 0.5) * 1.1, 0, (hs(i, 5, 5) - 0.5) * 1.1])); } return [part('gold', l, 3)]; };
  // the roulette's table, long along x: the bowl of the wheel at its west end, the cloth on the rest, turned legs
  const TB = { hx: 1.7, hz: 0.78, y: 0.86, wx: -1.0, R: 0.56 };
  PROP.cz_roulette = () => {
    const { hx, hz, y, wx, R } = TB, wd = [cb(hx * 2, 0.14, hz * 2, 0.03, 0, y - 0.06, 0)], br = [cb(hx * 2 + 0.03, 0.025, hz * 2 + 0.03, 0.006, 0, y - 0.115, 0)];
    for (const [w, d, x, z] of [[hx * 2, 0.1, 0, hz - 0.05], [hx * 2, 0.1, 0, -hz + 0.05], [0.1, hz * 2, hx - 0.05, 0], [0.1, hz * 2, -hx + 0.05, 0]]) wd.push(cb(w, 0.06, d, 0.02, x, y + 0.035, z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { wd.push(turn([[0.001, 0], [0.075, 0.0], [0.085, 0.06], [0.05, 0.12], [0.07, 0.3], [0.085, 0.5], [0.05, 0.6], [0.09, 0.66], [0.09, 0.76], [0.001, 0.76]], sx * (hx - 0.22), 0, sz * (hz - 0.2), 14)); br.push(turn([[0.001, 0], [0.095, 0], [0.1, 0.05], [0.082, 0.075], [0.001, 0.075]], sx * (hx - 0.22), 0, sz * (hz - 0.2), 14)); }
    // the bowl: a wall of turned wood round the wheel, sloping in to it
    wd.push(turn([[R - 0.04, y - 0.01], [R - 0.03, y + 0.05], [R + 0.02, y + 0.1], [R + 0.075, y + 0.13], [R + 0.115, y + 0.12], [R + 0.13, y + 0.06], [R + 0.13, y - 0.01]], wx, 0, 0, 44)); br.push(ring(R + 0.082, 0.009, wx, y + 0.13, 0, [HX, 0, 0], 44), ring(R - 0.022, 0.006, wx, y + 0.056, 0, [HX, 0, 0], 44));
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; br.push(GEO().xf(G.GFX.makeCbox(0.045, 0.008, 0.014, 0.003), [wx + Math.cos(a) * (R + 0.03), y + 0.104, -Math.sin(a) * (R + 0.03)], [0, a + (i % 2 ? HX : 0), 0.0])); }
    return [part('czWood', wd, 1.2), part('brass', br, 2), part('czFelt', [cb(hx * 2 - 0.18, 0.012, hz * 2 - 0.18, 0.002, 0, y + 0.016, 0)], 2), art('czArt', [quad(BOX.cloth, 1.98, 0.99, 0.57, y + 0.0245, 0, [-HX, 0, 0])])];
  };
  // a plate on a stand (the roulette's odds), its face to +z
  PROP.cz_plate = () => [part('brass', [turn([[0.001, 0], [0.11, 0], [0.11, 0.012], [0.02, 0.03], [0.012, 0.05], [0.012, 0.17], [0.001, 0.17]], 0, 0, 0, 14), cb(0.46, 0.13, 0.014, 0.004, 0, 0.225, -0.004)], 2), art('czLit', [quad(BOX.plate2, 0.44, 0.11, 0, 0.225, 0.0042)])];
  // a round table for cards, a stool
  PROP.cz_card = () => {
    const out = [[], [], [], []], cw = [], cr = [];
    for (let i = 0; i < 4; i++) { const a = i * HX + 0.4; for (let k = 0; k < 3; k++) (i % 2 ? cr : cw).push(GEO().xf(G.GFX.makeCbox(0.064, 0.002, 0.09, 0.0006), [Math.cos(a) * 0.58 + k * 0.03, 0.835 + k * 0.0022, Math.sin(a) * 0.58 + k * 0.012], [0, a + k * 0.24 - 0.2, 0])); for (let s = 0; s < 3; s++) stack(out, (i + s) % 4, Math.cos(a + 0.42 + s * 0.11) * 0.62, 0.83, Math.sin(a + 0.42 + s * 0.11) * 0.62, 2 + Math.floor(hs(i, s, 4) * 6)); }
    return [part('czWood', [turn([[0.001, 0.72], [0.94, 0.72], [1.0, 0.75], [1.02, 0.79], [1.0, 0.83], [0.95, 0.845], [0.9, 0.828], [0.001, 0.828]], 0, 0, 0, 40), turn([[0.001, 0], [0.46, 0], [0.47, 0.04], [0.2, 0.1], [0.1, 0.2], [0.13, 0.36], [0.09, 0.5], [0.16, 0.66], [0.3, 0.72], [0.001, 0.72]], 0, 0, 0, 20)], 1), part('czFelt', [cyl(0.9, 0.006, 0, 0.831, 0, 40)], 2), part('brass', [ring(1.018, 0.01, 0, 0.785, 0, [HX, 0, 0], 40)], 2), part('czIvory', cw, 2, '#f2e8d2'), part('czIvory', cr, 2, '#7a1a20')].concat(chipParts(out));
  };
  PROP.cz_stool = () => [part('czLacq', [turn([[0.001, 0.5], [0.17, 0.5], [0.2, 0.53], [0.2, 0.57], [0.16, 0.6], [0.001, 0.61]], 0, 0, 0, 20)], 2), part('czWood', [turn([[0.001, 0], [0.17, 0], [0.18, 0.03], [0.06, 0.07], [0.035, 0.14], [0.05, 0.3], [0.035, 0.42], [0.08, 0.5], [0.001, 0.5]], 0, 0, 0, 14)], 2), part('brass', [ring(0.198, 0.008, 0, 0.525, 0, [HX, 0, 0], 24), ring(0.12, 0.009, 0, 0.2, 0, [HX, 0, 0], 20)], 2)];
  // a lamp under a green shade on a rod (the rod's length is laid apart), its light at the origin
  PROP.cz_shade = () => {
    const out = turn([[0.42, 0.0], [0.4, 0.03], [0.3, 0.13], [0.14, 0.22], [0.075, 0.25]], 0, 0, 0, 28), inn = turn([[0.415, 0.002], [0.392, 0.03], [0.292, 0.125], [0.13, 0.212], [0.02, 0.23]], 0, 0, 0, 28);
    { const g = inn.index ? inn.toNonIndexed() : inn, p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { let q = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = q; q = n[i + 3 + k]; n[i + 3 + k] = n[i + 6 + k]; n[i + 6 + k] = q; } for (let i = 0; i < n.length; i++) n[i] = -n[i]; inn.copy(g); }
    return [part('czGlass', [out], 1, '#1c7a50'), part('czIvory', [inn], 1, '#d8e6c8'), part('brass', [ring(0.42, 0.012, 0, 0, 0, [HX, 0, 0], 32), turn([[0.001, 0.24], [0.08, 0.24], [0.085, 0.27], [0.03, 0.31], [0.014, 0.36], [0.001, 0.36]], 0, 0, 0, 14)], 2), part('glow', [ball(0.07, 0, 0.07, 0)], 1)];
  };
  // the chest wheel's stand: two leaning posts on a foot, the fixed ring of lamps round the wheel, its name over it
  const WH = { y: 1.85, R: 1.05 };
  PROP.cz_wheelstand = () => {
    const { y, R } = WH, wd = [cb(2.1, 0.14, 0.86, 0.03, 0, 0.07, -0.1), ring(R + 0.1, 0.06, 0, y, 0.0, null, 48)], gl = [], br = [ring(R + 0.045, 0.014, 0, y, 0.05, null, 48), ring(R + 0.155, 0.014, 0, y, 0.05, null, 48), cb(1.96, 0.02, 0.74, 0.005, 0, 0.15, -0.1)];
    for (const s of [-1, 1]) wd.push(cb(0.14, 1.95, 0.16, 0.02, s * 0.62, 1.0, -0.2, [0.03, 0, s * 0.26])); wd.push(cb(1.4, 0.12, 0.1, 0.02, 0, 0.72, -0.2), cb(0.24, 0.24, 0.3, 0.04, 0, y, -0.17));
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; gl.push(ball(0.026, Math.cos(a) * (R + 0.1), y + Math.sin(a) * (R + 0.1), 0.068)); }
    wd.push(cb(1.3, 0.38, 0.08, 0.02, 0, y + R + 0.42, -0.02)); br.push(cb(1.34, 0.03, 0.1, 0.006, 0, y + R + 0.62, -0.02));
    return [part('czWood', wd, 1), part('brass', br, 2), part('glow', gl, 1), art('czLit', [quad(BOX.plate, 1.18, 0.295, 0, y + R + 0.42, 0.022)])];
  };
  // a lamp on the wall: a brass plate, a bent arm, a globe of milk glass; its back at the origin, out along +z
  PROP.cz_sconce = () => [part('brass', [cb(0.13, 0.34, 0.03, 0.01, 0, 0, 0.015), GEO().rod([0, -0.06, 0.02], [0, -0.1, 0.22], 0.012, 8), GEO().rod([0, -0.1, 0.22], [0, 0.03, 0.27], 0.012, 8), turn([[0.001, 0.02], [0.05, 0.02], [0.06, 0.05], [0.045, 0.07], [0.001, 0.07]], 0, 0, 0.27, 14)], 2), part('glow', [ball(0.095, 0, 0.15, 0.27)], 1)];
  // a pillar of the hall: turned wood in brass bands, from the floor to the roof
  const H = 9.4;
  PROP.cz_pillar = () => [part('czWood', [turn([[0.001, 0], [0.62, 0], [0.62, 0.24], [0.5, 0.34], [0.46, 0.5], [0.45, 3.0], [0.42, H - 1.5], [0.44, H - 1.2], [0.6, H - 0.9], [0.78, H - 0.5], [0.8, H], [0.001, H]], 0, 0, 0, 26)], 0.7), part('brass', [turn([[0.6, 0.24], [0.64, 0.26], [0.64, 0.32], [0.5, 0.36]], 0, 0, 0, 26), turn([[0.45, 2.9], [0.49, 2.92], [0.49, 3.08], [0.445, 3.1]], 0, 0, 0, 26), turn([[0.42, H - 1.56], [0.47, H - 1.54], [0.47, H - 1.42], [0.43, H - 1.4]], 0, 0, 0, 26), turn([[0.77, H - 0.52], [0.84, H - 0.5], [0.84, H - 0.36], [0.79, H - 0.34]], 0, 0, 0, 26)], 1)];
  // a bay of the walls' panelling, 2.2 m long, its face to +z: dark boards, a red panel in a brass bead, a rail
  PROP.cz_bay = () => { const wd = [cb(2.2, 3.0, 0.1, 0.01, 0, 1.5, 0), cb(2.2, 0.3, 0.16, 0.014, 0, 0.15, 0.02), cb(2.2, 0.1, 0.2, 0.02, 0, 3.02, 0.03), cb(0.18, 2.6, 0.14, 0.014, -1.05, 1.62, 0.02)], br = []; for (const y of [0.62, 2.72]) br.push(cb(1.66, 0.025, 0.02, 0.004, 0.04, y, 0.056)); for (const s of [-1, 1]) br.push(cb(0.025, 2.12, 0.02, 0.004, 0.04 + s * 0.82, 1.67, 0.056)); br.push(cb(2.2, 0.022, 0.03, 0.005, 0, 3.08, 0.12)); return [part('czWood', wd, 0.8), part('czLacq', [cb(1.6, 2.04, 0.03, 0.008, 0.04, 1.67, 0.05)], 0.7), part('brass', br, 2)]; };
  CZ.PROPS = Object.keys(PROP);
  if (G.GFX && G.GFX.PROP) Object.assign(G.GFX.PROP, PROP);

  // ---------------- the hall ----------------
  // the chequered floor: dark and pale marble, veined, polished
  let FLOOR = null;
  function floorMat(W, D) {
    if (FLOOR) return FLOOR;
    const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), N = G.Tex.pn, q = n / 4, im = g.createImageData(n, n), d = im.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const pale = ((Math.floor(x / q) + Math.floor(y / q)) & 1) === 0, sx = Math.floor(x / q) * 17, sy = Math.floor(y / q) * 31, u = (x % q) / q * 3 + sx, v = (y % q) / q * 3 + sy, e = Math.min(x % q, y % q, q - (x % q), q - (y % q));
      const f = N.fb(u, v, 811, 4), vein = Math.max(0, 1 - Math.abs(N.fb(u * 0.8 + 3, v * 0.8, 812, 4) - 0.5) * 34), k = (0.86 + 0.28 * f) * (e < 2 ? 0.45 : 1), i = (y * n + x) * 4;
      if (pale) { d[i] = 122 * k - vein * 26; d[i + 1] = 104 * k - vein * 24; d[i + 2] = 84 * k - vein * 20; } else { d[i] = 30 * k + vein * 34; d[i + 1] = 25 * k + vein * 28; d[i + 2] = 23 * k + vein * 22; }
      d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 5, D / 5); t.anisotropy = 8;
    FLOOR = new THREE.MeshStandardMaterial({ map: t, roughness: 0.46, metalness: 0.03 }); FLOOR.envMapIntensity = 0.35; return FLOOR;
  }
  const moving = (o) => { o.userData.cz = true; if (o.geometry) o.geometry.userData.shared = true; return o; };
  CZ.build = function (w, W, D, c, gates) {
    const Pr = G.Props, put = Pr.put, LG = G.LevelGen;
    lend(w); w._dressed = true; // (swept: none of the field's dirt, snow or fallen leaves on its floor, props.js P.dress)
    // (the light of the place is the hall's own, whatever field it stands under: no sky, a warm dusk of smoke under its lamps)
    // (the fewer lamps the setting keeps lit at once, the more of the room's light is its own)
    const ql = (G.save && G.save.data.settings.quality) || 'high', LK = ql === 'low' ? 2.1 : ql === 'med' ? 1.35 : 1;
    w.envOverride = { outdoor: undefined, sky: undefined, sunDir: undefined, sunCol: undefined, stars: false, night: false, fog: '#3a2014', fogD: 0.0095, amb: LK * 1.05, hemiS: '#d0a888', hemiG: '#6a4630', hemiI: 1.15 * (0.6 + 0.4 * LK), moon: '#ffc890', moonI: 0.25 };
    const col = (x0, y0, z0, x1, y1, z1, surf) => { const q = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'wood' }); q.vis = true; return q; };
    const lamp0 = (x, y, z, o) => w.addLight(x, y, z, Object.assign({ flame: 0, emit: false, steady: true, color: '#ffc080', prio: 1 }, o));
    for (let x = 0; x <= W; x += 4) for (let z = 0; z <= D; z += 4) Pr.clearGrass(w, x, z, 3);
    // ---- the walls' plaster over the field's stone, open at the gates and at the way in; the roof on its beams
    const wl = (x0, z0, x1, z1, y0) => w.batch.box('wall', x0, y0 || 0, z0, x1, H, z1, { uv: 4, tint: [0.62, 0.5, 0.42] });
    wl(-0.6, -0.6, 0.05, D + 0.6); wl(W - 0.05, -0.6, W + 0.6, D + 0.6); col(-0.6, 0, -0.6, 0.05, H, D + 0.6, 'stone'); col(W - 0.05, 0, -0.6, W + 0.6, H, D + 0.6, 'stone');
    { let a = 0; for (const q of [...LG.gateXs(W, gates || 1), W + 100]) { wl(a, 0.1, Math.min(W, q - 2.6), 0.8); col(a, 0, 0.1, Math.min(W, q - 2.6), H, 0.8, 'stone'); if (q < W) { wl(q - 2.6, 0.1, q + 2.6, 0.8, 5.6); col(q - 2.6, 5.6, 0.1, q + 2.6, H, 0.8, 'stone'); } a = q + 2.6; if (q >= W) break; } }
    wl(0, D - 0.8, W / 2 - 3, D - 0.1); wl(W / 2 + 3, D - 0.8, W, D - 0.1); wl(W / 2 - 3, D - 0.8, W / 2 + 3, D - 0.1, 5); col(0, 0, D - 0.8, W / 2 - 3, H, D - 0.1, 'stone'); col(W / 2 + 3, 0, D - 0.8, W, H, D - 0.1, 'stone');
    w.solid('woodDark', -0.6, H, -0.6, W + 0.6, H + 0.4, D + 0.6, { uv: 2, tint: [0.7, 0.55, 0.45] });
    for (let x = 4; x < W; x += 5.33) w.batch.box('woodDark', x - 0.2, H - 0.5, 0, x + 0.2, H, D, { uv: 1.5, tint: [0.8, 0.62, 0.5] });
    for (const x of [1, 2]) w.batch.box('woodDark', 0, H - 0.75, D * x / 3 - 0.24, W, H - 0.3, D * x / 3 + 0.24, { uv: 1.5, tint: [0.8, 0.62, 0.5] });
    for (let z = 2.0; z < D - 1; z += 2.2) { put(w, 'cz_bay', 0.11, 0, z, HX); put(w, 'cz_bay', W - 0.11, 0, z, -HX); }
    for (let x = 1.9; x < W - 1; x += 2.2) if (Math.abs(x - W / 2) > 4.2) put(w, 'cz_bay', x, 0, D - 0.86, Math.PI);
    w.deferred.push((grp) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat(W, D)); f.rotation.x = -HX; f.position.set(W / 2, 0.02, D / 2); f.receiveShadow = true; f.userData.cz = true; f.userData.noAudit = true; grp.add(f); });
    Pr.rug(w, c.x, D / 2 + 6.2, 0.03, 4.6, 11, [0.5, 0.06, 0.06]);
    for (const x of [9, W - 9]) for (const z of [7, 16, 25]) { put(w, 'cz_pillar', x, 0, z, hs(x, z, 1)); for (const q of w.roundCollider(x, z, 0.5, 0, H, { surf: 'wood' })) q.vis = true; }
    // (only so many lights are lit at once, the nearest by their weight, prio: world.js. So the hall's light is a few wide ones - over the
    // counter, the middle, the tables, the two rows of machines, the gates - and the candles and the globes on the walls only burn)
    { const n0 = w.lightSources.length; for (const [x, z] of [[W / 2 - 9, D / 2 + 3], [W / 2 + 9, D / 2 + 3], [W / 2, D / 2 + 3.5]]) Pr.chandelier(w, x, x === W / 2 ? 5.9 : 5.4, z, H - 0.2); for (let i = n0; i < w.lightSources.length; i++) w.lightSources[i].noLight = true; }
    lamp0(W / 2, 5.4, D / 2 + 3.5, { intensity: 34, range: 24, prio: 5 }); for (const q of [-1, 1]) lamp0(W / 2 + q * 8.6, 4.6, D / 2 + 5, { intensity: 24, range: 17, prio: 3 });
    lamp0(c.x, 3.7, c.z + 0.9, { intensity: 26, range: 13, color: '#ffca88', prio: 6 }); for (const x of [2.9, W - 2.9]) lamp0(x, 3.2, 16.1, { intensity: 26, range: 14, color: '#ffbe7c', prio: 5 });
    for (const x of [8.5, W - 8.5]) lamp0(x, 4.4, 5.6, { intensity: 22, range: 15, prio: 2.4 });
    // lamps of milk glass on brass arms along the walls
    const wlamp = (x, z, ry) => put(w, 'cz_sconce', x, 3.55, z, ry);
    for (const z of [5.2, 8.6, 16.1, 23.7, 29]) { wlamp(0.05, z, HX); wlamp(W - 0.05, z, -HX); }
    for (const x of [4, W / 2 - 5.6, W / 2 + 5.6, W - 4]) { wlamp(x, D - 0.8, Math.PI); if (LG.gateXs(W, gates || 1).every((q) => Math.abs(q - x) > 3.4)) wlamp(x, 0.8, 0); }
    for (const z of [9, 14, 19, 24]) { Pr.banner(w, 0.3, 7.6, z, 'px', 3.6, 0x6a1014); Pr.banner(w, W - 0.3, 7.6, z, 'nx', 3.6, 0x6a1014); }
    // ---- the lamps with green shades over the tables and the counter
    const lamp = (x, y, z, own) => { put(w, 'cz_shade', x, y, z, 0); w.batch.geo('brass', GEO().xf(new THREE.CylinderGeometry(0.011, 0.011, H - y - 0.36, 6), [x, (H + y + 0.36) / 2, z]), new THREE.Matrix4(), {}); if (own) lamp0(x, y - 0.12, z, { intensity: 11, range: 8.5, color: '#ffce8c', prio: 1.3 }); };
    // ---- the counter, the shelves behind it
    const zb = c.z + 1.3, zs = c.z - 1.55, sw = BAR - 1.6;
    put(w, 'cz_bar', c.x, 0, zb, 0); col(c.x - BAR / 2 - 0.1, 0, zb - 0.36, c.x + BAR / 2 + 0.1, 1.08, zb + 0.42);
    put(w, 'cz_shelf', c.x, 0, zs, 0); col(c.x - sw / 2 - 0.12, 0, zs - 0.24, c.x + sw / 2 + 0.12, 3.03, zs + 0.24);
    for (const [k, dx, dz] of [[0, -1.25, 0.05], [1, -0.85, 0.14], [2, 1.0, 0.1], [3, 2.9, 0.0], [1, -3.3, 0.06]]) put(w, 'cz_chips' + k, c.x + dx, 1.09, zb + dz, dx * 2);
    put(w, 'cz_coins', c.x + 1.8, 1.09, zb + 0.02, 0.4);
    for (const x of [-3, 0, 3]) lamp(c.x + x, 2.8, zb + 0.1);
    // ---- what is played
    const L = [], CS = { slot: [], table: [], lot: [] };
    const machine = (kind, x, z, ry, o) => { const m = Object.assign({ kind, i: L.length, x, z, ry, k: CS[kind].length }, o); L.push(m); CS[kind].push(m); return m; };
    for (const s of [0, 1]) for (const z of [10, 11.4, 12.8, 14.2, 18, 19.4, 20.8, 22.2]) {
      const x = s ? W - 0.72 : 0.72, ry = s ? -HX : HX;
      put(w, 'cz_slot', x, 0, z, ry); col(x - 0.36, 0, z - 0.43, x + 0.36, 2.1, z + 0.43);
      machine('slot', x, z, ry, { at: V(x + (s ? -0.3 : 0.3), 1.25, z), tray: V(x + (s ? -0.4 : 0.4), 0.98, z) });
    }
    for (const s of [-1, 1]) {
      const x = c.x + s * 6.2, z = c.z + 5.6;
      put(w, 'cz_roulette', x, 0, z, 0); col(x - TB.hx, 0, z - TB.hz, x + TB.hx, TB.y + 0.07, z + TB.hz); col(x + TB.wx - 0.6, TB.y + 0.07, z - 0.6, x + TB.wx + 0.6, TB.y + 0.14, z + 0.6);
      put(w, 'cz_plate', x - 0.12, TB.y + 0.024, z - 0.52, 0.25); put(w, 'cz_chips0', x + 0.55, TB.y + 0.026, z - 0.24, 1); put(w, 'cz_chips2', x + 1.2, TB.y + 0.026, z - 0.05, 2.3); put(w, 'cz_chips3', x + 1.35, TB.y + 0.026, z + 0.36, 0.4);
      lamp(x, 2.7, z, true);
      machine('table', x, z, 0, { at: V(x + TB.wx * 0.4, TB.y + 0.15, z), top: V(x + TB.wx, TB.y, z) });
    }
    for (const [x, z] of [[c.x + 6.4, c.z + 10], [c.x - 6.4, c.z + 10], [c.x + 7.8, c.z + 0.2]]) {
      put(w, 'cz_card', x, 0, z, x + z); for (const q of w.roundCollider(x, z, 0.98, 0, 0.84, { surf: 'wood' })) q.vis = true;
      for (let i = 0; i < 4; i++) { const a = i * HX + 0.4 + x; const sx = x + Math.cos(a) * 1.42, sz = z + Math.sin(a) * 1.42; put(w, 'cz_stool', sx, 0, sz, a); col(sx - 0.17, 0, sz - 0.17, sx + 0.17, 0.6, sz + 0.17); }
      lamp(x, 2.6, z, true);
    }
    {
      const x = c.x - 7.4, z = c.z - 0.6, ry = 0.5, cs = Math.cos(ry), sn = Math.sin(ry);
      put(w, 'cz_wheelstand', x, 0, z, ry);
      // (what stops you, in slices along its slanting face: the foot, the two posts, the wheel in its ring - open under its sides - and the sign)
      const at = (a, d, hw, y0, y1) => { const px = x + a * cs + d * sn, pz = z - a * sn + d * cs; col(px - hw, y0, pz - hw, px + hw, y1, pz + hw); };
      for (let a = -0.9; a < 1; a += 0.3) for (const d of [-0.36, -0.1, 0.16]) at(a, d, 0.17, 0, 0.14);
      for (const q of [-1, 1]) { at(q * 0.78, -0.2, 0.11, 0.14, 0.6); at(q * 0.66, -0.2, 0.11, 0.6, 1.1); }
      for (let a = -1.05; a < 1.1; a += 0.15) { const q = Math.sqrt(Math.max(0, 1.17 * 1.17 - a * a)); at(a, 0, 0.1, WH.y - q, WH.y + q); }
      for (let a = -0.55; a < 0.6; a += 0.22) at(a, -0.02, 0.12, WH.y + WH.R + 0.1, WH.y + WH.R + 0.63);
      lamp0(x + sn * 1.5, 2.3, z + cs * 1.5, { intensity: 8, range: 7, color: '#ffc880', prio: 2 });
      machine('lot', x, z, ry, { at: V(x + sn * 0.15, 1.6, z + cs * 0.15), top: V(x + sn * 0.4, 1.9, z + cs * 0.4) });
    }
    // ---- what turns: the reels and the levers of all the machines (one mesh of each, an instance a piece), the tables' wheels and balls,
    // the stake on red, the chest wheel and the tongue over it
    const K = (w.casino = { list: L, slots: CS.slot, reels: null, arms: null, knobs: null });
    w.deferred.push((grp) => {
      const n = CS.slot.length, im = (g, m, k) => { const q = moving(new THREE.InstancedMesh(g, m, k)); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.frustumCulled = false; q.receiveShadow = true; grp.add(q); return q; };
      K.reels = im(reelGeo(), w.mats.czLit, n * 3); K.arms = im(armGeo(), w.mats.brass, n); K.knobs = im(knobGeo(), w.mats.czLacq, n);
      for (const m of CS.slot) { m.phi = [0, 1, 2].map((i) => Math.floor(hs(m.k, i, 11) * 10) * STEP); m.arm = 0; m.base = new THREE.Matrix4().compose(V(m.x, 0, m.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, m.ry, 0)), V(1, 1, 1)); layReels(K, m); layArm(K, m); }
      for (const m of CS.table) {
        const r = moving(new THREE.Group()), d = moving(new THREE.Mesh(DISC(), w.mats.czArt)), h = moving(new THREE.Mesh(hubGeo(), w.mats.brass)); r.add(d, h); r.position.set(m.x + TB.wx, TB.y + 0.045, m.z); r.rotation.y = hs(m.k, 3, 3) * TAU; d.receiveShadow = true; h.castShadow = true;
        const b = moving(new THREE.Mesh(BALL(), w.mats.czIvory)), chips = [0, 1].map((i) => { const q = moving(new THREE.Mesh(CHIPS(), w.mats.czLacq)); q.position.set(m.x - 0.06 + i * 0.09, TB.y + 0.026, m.z + 0.3); q.visible = false; grp.add(q); return q; });
        grp.add(r, b); Object.assign(m, { rotor: r, ball: b, chips, pocket: Math.floor(hs(m.k, 5, 5) * 38) }); layBall(m, r.rotation.y + pocketAt(m.pocket), 0, 0);
      }
      for (const m of CS.lot) {
        const g = moving(new THREE.Group()), f = moving(new THREE.Mesh(FACE(), w.mats.czLit)), bk = moving(new THREE.Mesh(faceRim(), w.mats.brass)), tg = moving(new THREE.Mesh(tongueGeo(), w.mats.czLacq));
        g.position.set(m.x, 0, m.z); g.rotation.y = m.ry; const s = moving(new THREE.Group()); s.position.set(0, WH.y, 0.03); s.add(f, bk); tg.position.set(0, WH.y + WH.R + 0.12, 0.1); g.add(s, tg); grp.add(g); s.rotation.z = 0.4; Object.assign(m, { face: s, tongue: tg });
      }
    });
  };

  // ---------------- what turns ----------------
  const GC = {}, keep = (k, f) => GC[k] || (GC[k] = f());
  // a reel: ten places round it, each sign twice, the first of them to the front at rest; STEP: from one place to the next
  const STRIP = [0, 4, 2, 1, 0, 3, 2, 4, 1, 3], STEP = TAU / 10;
  const reelGeo = () => keep('reel', () => {
    const pos = [], nor = [], uv = [], idx = [], n = 4, hw = 0.088;
    STRIP.forEach((k, j) => { const q = uvb(cell(k)); for (let i = 0; i <= n; i++) { const f = i / n, a = (j - 0.5 + f) * STEP, y = Math.sin(a), z = Math.cos(a); for (const s of [-1, 1]) { pos.push(s * hw, y * RR, z * RR); nor.push(0, y, z); uv.push(s < 0 ? q[0] : q[2], q[1] + (q[3] - q[1]) * f); } if (i < n) { const b = pos.length / 3 - 2; idx.push(b, b + 1, b + 3, b, b + 3, b + 2); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  });
  const armGeo = () => keep('arm', () => GEO().merge([GEO().rod([0, 0, 0], [0.05, 0, 0], 0.03, 10), GEO().rod([0.05, 0, 0], [0.05, 0.42, 0], 0.014, 8, 0.011)]));
  const knobGeo = () => keep('knob', () => new THREE.SphereGeometry(0.045, 14, 10).translate(0.05, 0.44, 0));
  const hubGeo = () => keep('hub', () => GEO().merge([turn([[0.001, 0.0], [0.16, 0.0], [0.09, 0.035], [0.035, 0.05], [0.03, 0.11], [0.055, 0.125], [0.03, 0.165], [0.001, 0.175]], 0, 0, 0, 20), ...[0, 1].map((i) => GEO().rod([Math.cos(i * HX) * -0.12, 0.1, Math.sin(i * HX) * -0.12], [Math.cos(i * HX) * 0.12, 0.1, Math.sin(i * HX) * 0.12], 0.008, 6))]));
  const DISC = () => keep('disc', () => disc(BOX.disc, TB.R - 0.03, 0, 0, 0, [-HX, 0, 0]));
  const BALL = () => keep('ball', () => new THREE.SphereGeometry(0.017, 12, 8));
  const CHIPS = () => keep('chips', () => GEO().merge([0, 1, 2, 3, 4, 5].map((i) => cyl(0.034, 0.0108, (hs(i, 1, 1) - 0.5) * 0.006, 0.0062 + i * 0.0124, (hs(i, 2, 1) - 0.5) * 0.006, 16))));
  const FACE = () => keep('face', () => disc(BOX.wheel, WH.R, 0, 0, 0.02));
  const faceRim = () => keep('faceRim', () => GEO().merge([ring(WH.R, 0.022, 0, 0, 0.01, null, 48), turn([[0.001, 0], [0.13, 0], [0.11, 0.05], [0.05, 0.08], [0.001, 0.085]], 0, 0, 0, 20).rotateX(HX).translate(0, 0, 0.02)].concat(edges().map((t) => { const a = HX - t * TAU; return cyl(0.012, 0.05, Math.cos(a) * (WH.R - 0.03), Math.sin(a) * (WH.R - 0.03), 0.045, 8, [HX, 0, 0]); }))));
  const tongueGeo = () => keep('tongue', () => { const sh = new THREE.Shape([[-0.045, 0.04], [0.045, 0.04], [0.035, -0.06], [0, -0.2], [-0.035, -0.06]].map((p) => new THREE.Vector2(p[0], p[1]))); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }); g.translate(0, 0, -0.01); return g; });
  const edges = () => { let t = 0; return OD.lot.rim.map((q) => { const v = t; t += q[1]; return v; }); };
  const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), EU = new THREE.Euler(), QU = new THREE.Quaternion(), ONE = V(1, 1, 1), AT = V(0, 0, 0);
  function layReels(K, m) { for (let i = 0; i < 3; i++) { M4.compose(AT.set((i - 1) * 0.2, RY, RZ), QU.setFromEuler(EU.set(m.phi[i], 0, 0)), ONE); K.reels.setMatrixAt(m.k * 3 + i, M5.multiplyMatrices(m.base, M4)); } K.reels.instanceMatrix.needsUpdate = true; }
  function layArm(K, m) { M4.compose(AT.set(0.44, 1.12, 0.05), QU.setFromEuler(EU.set(m.arm, 0, 0)), ONE); M5.multiplyMatrices(m.base, M4); for (const q of [K.arms, K.knobs]) { q.setMatrixAt(m.k, M5); q.instanceMatrix.needsUpdate = true; } }
  // where a pocket lies round the wheel (as the ball is laid: x = cos, z = -sin)
  const pocketAt = (j) => -(j + 0.5) / 38 * TAU;
  // the ball at an angle, out from its pocket to the bowl's track by k (0 .. 1), up by h
  function layBall(m, a, k, h) { const r = (TB.R - 0.03) * 0.75 + ((TB.R - 0.01) - (TB.R - 0.03) * 0.75) * k; m.ball.position.set(m.x + TB.wx + Math.cos(a) * r, TB.y + 0.062 + 0.022 * k + h, m.z - Math.sin(a) * r); }

  // ---------------- the room set up ----------------
  let W0 = null;
  CZ.setup = function (c) {
    const w = (W0 = G.world), GM = G.game;
    const m = G.KeepFigs.model('dealer', { yaw: 0, turn: 1.0 }); m.group.position.copy(c); w.group.add(m.group); if (G.Areas.keeperCol) G.Areas.keeperCol(w, m); CZ.dealer = m;
    GM.objective = { icon: '🎰', text: () => 'カジノ — 準備ができたら門へ', done: true };
  };

  // ---------------- play ----------------
  const P = () => G.player, coins = () => G.game.run.coins;
  // what is left of this visit's turns (kept with the run; a save from before has only a, n and s)
  CZ.left = function () {
    const R = G.game.run, L = R.lots;
    if (L && L.a === G.game.area) { if (L.s === undefined) L.s = OD.slot.n; return L; }
    const N = { a: G.game.area, n: OD.lot.n, s: OD.slot.n }; if (L && L.w) { N.w = L.w; N.e = L.e || 0; } // (coins still owed come along)
    return (R.lots = N);
  };
  CZ.cost = (kind) => (kind === 'slot' ? G.game.price(OD.slot.base) : kind === 'lot' ? G.game.price(OD.lot.base) : Math.max(OD.table.min, Math.round(coins() * OD.table.frac / 10) * 10));
  const take = (v) => { G.game.run.coins -= Math.round(v); G.sfx.coins(3); G.game.quietUntil = performance.now() + 1200; };
  const no = (t) => { G.sfx.ui('deny'); G.ui.toastSmall(t); return false; };
  // what the winnings and the chest bring is asked of the host in a shared run (coop/client.js puts its own round this)
  CZ.bring = (fn) => fn();
  CZ.net = null; // (told of each play begun here: coop/sync.js)
  // one press at machine m. dice (the tests'): what stands in for the draw - a number from 0 to 1
  CZ.use = function (m, dice) {
    const GM = G.game, w = G.world; if (!w || !w.casino || !m || m.play || !GM.run || P().dead) return false;
    const L = CZ.left(), cost = CZ.cost(m.kind), r = dice === undefined ? Math.random() : dice;
    if (m.kind === 'slot' && L.s <= 0) return no('🎰 スロットは終了'); if (m.kind === 'lot' && L.n <= 0) return no('📦 宝箱くじは売り切れ');
    if (coins() < cost) return no('🪙 コインが足りない');
    take(cost);
    let v;
    if (m.kind === 'slot') {
      L.s--; let mul = 0, t = 0; for (const [p, k] of OD.slot.pay) { t += p; if (r < t) { mul = k; break; } }
      const f = facesOf(mul); v = { f, mul, won: cost * mul, earned: mul ? cost * (mul - 1) : 0 };
    } else if (m.kind === 'lot') {
      L.n--; let t = 0, k = 0; for (const [q, p] of OD.lot.rim) { t += p; if (r < t) { k = q; break; } }
      v = { r, k }; L.p = k; L.c = cost;
    } else {
      const win = r < OD.table.win, of = POCK.map((n, i) => i).filter((i) => RED.has(POCK[i]) === win);
      v = { p: of[Math.floor(Math.random() * of.length)], win, won: win ? cost * OD.table.mul : 0, earned: win ? cost * (OD.table.mul - 1) : 0 };
    }
    if (v.won) { L.w = (L.w || 0) + v.won; L.e = (L.e || 0) + v.earned; }
    begin(m, v, true);
    if (CZ.net) CZ.net({ i: m.i, v: m.kind === 'slot' ? { f: v.f, mul: v.mul } : m.kind === 'lot' ? { r: Math.round(r * 1e4) / 1e4, k: v.k } : { p: v.p, win: v.win } });
    return true;
  };
  // the three signs that show what was drawn (a miss never shows three alike, nor two cherries first: those pay)
  function facesOf(mul) {
    const any = () => Math.floor(Math.random() * 5);
    if (mul === 50) return [3, 3, 3]; if (mul === 15) return [1, 1, 1]; if (mul === 5) return [4, 4, 4]; if (mul === 2) return [0, 0, any()];
    const f = [any(), any(), any()]; if (f[0] === 0 && f[1] === 0) f[1] = 2; if (f[0] === f[1] && f[1] === f[2]) f[2] = (f[2] + 1) % 5; return f;
  }
  // another player's play, shown (coop/sync.js)
  CZ.remote = function (d) {
    const w = G.world, K = w && w.casino, m = K && K.reels && d && K.list[d.i], v = d && d.v, n = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    if (!m || m.play || !v || typeof v !== 'object') return;
    if (m.kind === 'slot' ? !(Array.isArray(v.f) && v.f.length === 3 && v.f.every((x) => n(x, 0, 4))) : m.kind === 'lot' ? !(v.r >= 0 && v.r <= 1) : !n(v.p, 0, 37)) return;
    begin(m, v, false);
  };
  function begin(m, v, own) {
    const p = (m.play = { t: 0, v, own, n: 0 });
    if (m.kind === 'slot') {
      const tease = v.f[0] === v.f[1]; p.stop = [0.75, 1.15, tease ? 2.4 : 1.55]; p.tease = tease; p.end = p.stop[2] + 0.25;
      p.to = v.f.map((s) => { const at = STRIP.map((k, j) => (k === s ? j : -1)).filter((j) => j >= 0); return at[Math.floor(Math.random() * at.length)] * STEP; });
      p.go = p.to.map((a, i) => (((a - m.phi[i]) % TAU) + TAU) % TAU + TAU * Math.round(p.stop[i] * (i === 2 && tease ? 1.9 : 2.6)));
      if (own) G.sfx.mech('boltBack', 0, 0.7);
    } else if (m.kind === 'lot') { p.end = 4.6; p.from = m.face.rotation.z; p.go = -((((p.from - v.r * TAU) % TAU) + TAU) % TAU + TAU * 5); if (own) G.sfx.mech('boltBack', 0, 0.5); } else {
      p.end = 4.1; p.from = m.rotor.rotation.y; m.chips[0].visible = own; m.chips[1].visible = false; if (own) G.sfx.ui('card');
    }
  }
  const out2 = (x) => 1 - (1 - x) * (1 - x), out3 = (x) => 1 - Math.pow(1 - x, 3);
  CZ.tick = function (dt) {
    const GM = G.game, w = G.world, K = w && w.casino, R = GM.run; let own = false;
    if (K && K.reels) {
      for (const m of K.list) { const p = m.play; if (!p) continue; p.t += dt; if (p.own) own = true; step(K, m, p); if (p.t >= p.end) { m.play = null; if (p.own) finish(m, p); if (m.kind === 'table') { m.chips[1].visible = p.own && p.v.win; m.chipsT = GM.time + 1.6; if (!p.v.win) m.chips[0].visible = false; } } }
      for (const m of K.list) if (m.chipsT && GM.time > m.chipsT) { m.chipsT = 0; if (!m.play) for (const q of m.chips) q.visible = false; }
      if (CZ.dealer && W0 === w && CZ.dealer.animate) { CZ.dealer.animate({ t: GM.time }); }
    }
    // (what a machine still owed when its page was closed, or when you left it turning)
    const L = R && R.lots;
    if (L && !own && GM.state === 'playing') {
      if (L.w) hand(L, L.w, L.e || 0);
      if (L.p !== undefined && L.p !== null) { if (L.a === GM.area && K) prize(L); else { L.p = null; hand(L, L.c || 0, 0); } } // (gone on before the wheel stopped: its price back)
    }
  };
  function hand(L, v, e) { G.game.run.coins += Math.round(v); G.game.run.coinsTotal += Math.round(e); L.w = Math.max(0, (L.w || 0) - v); L.e = Math.max(0, (L.e || 0) - e); }
  function prize(L) {
    const GM = G.game, k = L.p; L.p = null;
    CZ.bring(() => { if (k === 'm') { G.ui.toast('📦 ミミックだ！', 'warn'); for (let i = 0; i < 2; i++) GM.spawnEnemy({ elite: true, near: true }); } else GM.spawnChestNear(k); });
  }
  const glint = (at, n) => { const S = G.fx.add; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = 0.4 + Math.random() * 1.1; S.spawn(at.x, at.y + 0.05, at.z, Math.cos(a) * s, 1.6 + Math.random() * 2.2, Math.sin(a) * s, 0.7 + Math.random() * 0.6, 0.03, 0.018, 2.0, 1.35, 0.4, 1, 7, 0.3); } G.fx.flash(at, 0xffd070, 16 + n * 0.5, 0.5, 6); };
  function finish(m, p) {
    const v = p.v, L = G.game.run && G.game.run.lots; if (!L) return;
    if (m.kind === 'lot') { if (v.k === 'm') G.sfx.ui('deny'); else { G.sfx.ui(v.k ? 'rare' : 'ready'); glint(m.top, [12, 26, 48][v.k]); } if (L.p !== undefined && L.p !== null) prize(L); return; }
    if (!v.won) { G.sfx.ui('deny'); return; }
    hand(L, v.won, v.earned); G.ui.coinPop(Math.round(v.won), m.kind === 'slot' ? 'スロット' : 'ルーレット'); G.sfx.coins(5);
    const big = m.kind === 'table' ? 2 : v.mul === 50 ? 3 : v.mul >= 5 ? 2 : 1; if (big > 1) G.sfx.ui('rare'); if (big === 3 && G.sfx.bell) G.sfx.bell();
    glint(m.kind === 'slot' ? m.tray : m.top, [0, 12, 26, 60][big]);
  }
  // one moment of a play
  function step(K, m, p) {
    const t = p.t, v = p.v;
    if (m.kind === 'slot') {
      for (let i = 0; i < 3; i++) {
        const T = p.stop[i];
        if (t < T) { const x = t / T, left = i === 2 && p.tease ? (1 - x) * (1 - x) : 1 - x; m.phi[i] = p.to[i] - p.go[i] * left; } else { const s = t - T; m.phi[i] = p.to[i] + (i === 2 && p.tease ? 0 : 0.13 * Math.exp(-s * 16) * Math.sin(s * 40)); if (p.n === i) { p.n++; if (p.own) G.sfx.ui('click'); } }
        if (t >= p.end) m.phi[i] = p.to[i] % TAU;
      }
      layReels(K, m);
      const a = t < 0.16 ? out2(t / 0.16) : Math.max(0, 1 - out2(clamp((t - 0.16) / 0.42, 0, 1))); if (m.arm !== a * 1.15) { m.arm = a * 1.15; layArm(K, m); }
    } else if (m.kind === 'lot') {
      const x = clamp(t / (p.end - 0.35), 0, 1), z = p.from + p.go * out3(x); m.face.rotation.z = x >= 1 ? ((v.r * TAU) % TAU) : z;
      // (the tongue is pushed aside by each peg that goes by: the pegs stand between the sectors)
      const f = (((z / TAU) % 1) + 1) % 1; let near = 1; for (const e of EDGE || (EDGE = edges())) { let d = f - e; d -= Math.floor(d); if (d < near) near = d; }
      const sp = Math.abs(p.go) * 3 * (1 - x) * (1 - x) / p.end; m.tongue.rotation.z = -clamp(1 - near / 0.022, 0, 1) * 0.5 * clamp(sp * 0.6, 0.15, 1);
      const pg = Math.floor(z / (TAU / 18)); if (p.own && pg !== p.pg) { if (p.pg !== undefined && t > (p.ck || 0)) { p.ck = t + 0.05; G.sfx.ui('hover'); } p.pg = pg; }
      if (x >= 1) m.tongue.rotation.z = 0;
    } else {
      const x = clamp(t / p.end, 0, 1), rot = p.from + 8.5 * out2(x), tl = 3.35, u = clamp(t / tl, 0, 1); m.rotor.rotation.y = rot;
      // (the ball runs the other way round the track, falls in, hops twice and rides the wheel in its pocket)
      const a = rot + pocketAt(v.p) + TAU * 6.4 * Math.pow(1 - u, 1.7), k = u < 0.68 ? 1 : Math.max(0, 1 - (u - 0.68) / 0.2), h = u > 0.8 && u < 1 ? Math.abs(Math.sin((u - 0.8) / 0.2 * Math.PI * 2)) * 0.035 * (1 - (u - 0.8) / 0.2) : 0;
      layBall(m, a, k, h);
      if (p.own) { const c = Math.floor((a - rot) / (TAU / 8)); if (u < 1 && c !== p.pg && t > (p.ck || 0)) { p.pg = c; p.ck = t + 0.07; G.sfx.ui('hover'); } if (u >= 1 && !p.n) { p.n = 1; G.sfx.ui('click'); } }
      if (x >= 1) { m.pocket = v.p; m.rotor.rotation.y = rot % TAU; }
    }
  }
  let EDGE = null;

  // ---------------- looked at ----------------
  CZ.consider = function (consider) {
    const w = G.world, K = w && w.casino; if (!K) return;
    for (const m of K.list) if (!m.play) consider(m.at, m.kind === 'slot' ? 0.55 : m.kind === 'table' ? 1.1 : 1.0, m.look || (m.look = { type: 'casino', m, prompt: CZ.prompt }), m.kind === 'slot' ? 2.6 : 3.4);
  };
  CZ.prompt = function (best, I) {
    // (its price at the foot, red while the coins are short: no key is shown then, nor with no turns left)
    const m = best.m, L = CZ.left(), cost = CZ.cost(m.kind), short = coins() < cost, over = m.kind === 'slot' ? L.s <= 0 : m.kind === 'lot' && L.n <= 0;
    const o = m.kind === 'slot' ? { icon: '🎰', name: 'スロット', cat: over ? '終了' : `残り${L.s}回`, action: '回す' }
      : m.kind === 'lot' ? { icon: '📦', name: '宝箱くじ', cat: over ? '売り切れ' : `残り${L.n}回`, action: '引く' }
        : { icon: '🎲', name: 'ルーレット', cat: `${Math.round(OD.table.win * 100)}%で${OD.table.mul}倍`, action: '賭ける' };
    G.ui.showInteract({ key: 'cz' + m.i + o.cat + cost + (short ? 'x' : ''), icon: o.icon, name: o.name, rc: '#e0a040', cat: o.cat, desc: '', price: over ? undefined : cost, afford: !short, action: over || short ? null : o.action });
    if (I.hit('interact')) CZ.use(m);
  };
})();
