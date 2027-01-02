'use strict';
// 試練の祠 (the shrine of trial). Now and then (one in every SH.EVERY areas, and one in the first few) a fighting area holds a small old
// shrine of stone: a stepped plinth, a back wall with a bell cut in it, two pillars and a stone roof, a bell hung under the lintel, an
// iron stand with three skill stones (刻石, skillstone.js) set upright in it, candle ends burnt nearly out, old arms laid down as
// offerings, and a censer whose smoke rises far over it.
// Choose one of the stones and the trial begins: the bell is struck, at once a veil rises round the square before the shrine (the
// censer's smoke and the candles' light, hanging amber and thin: see 'the veil' below), the candles burn up red, and a moment later foes
// of the area come out of the ground in three waves. The veil is passed from outside in, never from inside out; nothing thrown, shot or
// cast passes it either way, so the trial's foes are fought only from inside it. Kill them all within the time (40 s at the top, up to 50 s
// deep down) and the bell rings again, every candle is lit, and the stone you chose rises from the stand for you to take. Fail, and
// the foes left are gone, the candles go out one by one, the stone cracks to dust, and the shrine is closed: there is no second try.
// You may pass it by; its foes are not the area's (they do not count toward clearing it, and the clear does not sweep them away).
// Where it stands is found from the area's own walkways (the same on every screen: no seeded draw is taken from the building of the
// field), and which areas have one is a hash of the run's seed. In co-op the host runs the trial; anyone may choose, and everyone
// fights it; won, the chooser gets the stone chosen, and the rest stand up out of the stand again for the others to choose from, one
// each, first come first served (the stand holds as many as there are players, three at least).
(function () {
  const SH = (G.Shrine = {});
  const V3 = THREE.Vector3;
  const V = (x, y, z) => new V3(x, y, z);
  const U = G.U;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const h01 = (s) => { const x = U.hashStr(String(s)); return ((Math.imul(x ^ (x >>> 15), 2246822519) ^ (x >>> 13)) >>> 0) / 4294967296; };

  // ------------------------------------------------ the numbers
  SH.EVERY = 7;           // one shrine in every this many areas (normal: 3 in a run of 21; easy: 2 in 14)
  SH.FIRST_FROM = 2;      // never in area 1
  SH.TIME = [40, 50];     // the time to win in (s): the first at the top, the second from depth 31 on
  SH.FENCE = [12, 10, 8, 7, 6];  // half the side of the veiled square (m): the largest the area has room for
  SH.FENCE_OK = { 12: [0.6, 0.06, 4], 10: [0.6, 0.06, 4], 8: [0.6, 0.06, 4], 7: [0.6, 0.06, 4], 6: [0.5, 0.1, 3] };   // (for each: the least share of it to stand on, the most that harms, how far round its middle nothing harms nor drops)
  SH.CALL = 1.2;          // from the bell (the veil rising with it) to the fight; the first foes come 0.7 s into it (s)
  SH.SPREAD = 9;          // the farthest from the middle a foe comes out (m): a wide square does not scatter the fight
  SH.VEIL_H = 4.6;        // how high the veil is seen to hang over the floor before it thins away (m; its wall stands far higher)
  SH.IN_M = 0.6;          // how far inside its line a player must be to count as inside (m: clear of the veil's wall, whose half-thickness is 0.16)
  SH.WAVES = [0.3, 0.35, 0.35];   // how the foes are shared out between the three waves
  SH.WAVE_GAP = 14;       // a wave comes when the last is killed, or this long after it came
  SH.FOES = (cap) => clamp(Math.round(cap * 1.5) + 1, 5, 13);   // how many foes in all (G.Run.cap: an area's foes at once; an area's
  // own fight brings about 1.8 times as many over a minute or two, this many come in the 40-50 s)
  SH.foeMul = () => 1;    // (co-op: more for more players)
  const KINDS = ['combat', 'elite', 'cursed', 'vault'];
  SH.planned = (n, kind) => !!(G.FoeSkill && G.FoeSkill.blockHas(n, kind, SH.EVERY, 'ordeal', SH.FIRST_FROM, (k) => KINDS.includes(k)));
  SH.timeFor = (n) => Math.round(SH.TIME[0] + (SH.TIME[1] - SH.TIME[0]) * clamp((G.Run.depthArea(n) - 1) / 30, 0, 1));

  // co-op (coop/sync.js sets these): who is here, who you are, telling the others
  SH.role = () => 'solo';
  SH.me = () => 0;
  SH.ids = () => [0];
  SH.nameOf = () => '';
  SH.colOf = () => '#e8d6b0';
  SH.others = () => [];   // (the others' places, for where foes may come out)
  SH.net = null;

  // ------------------------------------------------ where it stands
  // a square of floor you walk (FENCE each way round its middle): most of it ground you stand on at about one height, hardly any of it
  // harmful (lava, poison, a vent, fire, spikes, deep water to swim in: at most a few cells, none near the middle), no drop near the
  // middle, away from where you come in and from the gates, nothing on the line the fence will stand on (a chest, a device, a fire)
  // and no device or moving floor inside it. The shrine at its back, on ground about level (a step at most), with room over it; its
  // face to the middle and as near as may be toward where you come in, the way from the middle to its stand open
  const inR = (q, x, z, m) => x > q.x0 - (m || 0) && x < q.x1 + (m || 0) && z > q.z0 - (m || 0) && z < q.z1 + (m || 0);
  // what harms you standing at (x, z) on a floor at f: its name, or null
  function hurtAt(w, x, z, f) {
    for (const q of w.fields || []) if ((q.kind === 'lava' || q.kind === 'poison' || q.kind === 'vent') && inR(q, x, z) && Math.abs(f - (q.y || 0)) < 1.2) return q.kind;
    for (const q of w.hotZones || []) if (!q.pOnly && inR(q, x, z)) return 'hot';
    for (const q of w.fireSpots || []) if (Math.hypot(x - q.x, z - q.z) < (q.r || 0.5) + 0.6) return 'fire';
    for (const h of w.hazards || []) if (h && h.x !== undefined && Math.abs(x - h.x) < (h.s || 2) / 2 + 0.3 && Math.abs(z - h.z) < (h.s || 2) / 2 + 0.3) return 'spikes';
    return null;
  }
  // deep water over a floor at f (you swim there: no ground to stand on, but no harm)
  const deepAt = (w, x, z, f) => (w.deepWater || []).some((q) => inR(q, x, z) && f < q.y - 0.1);
  // the ground of a cell: 0 to stand on, 1 not (a wall, not reached, another height, deep water), 2 harmful, 3 a drop (no floor, or
  // far below). What does not hang on the height asked about is worked out once a cell (w._shk)
  function cellKind(w, x, z, y0) {
    const j = w.navIdx(x, z); if (j < 0) return 3;
    const K = w._shk || (w._shk = new Int8Array(w.nf.length).fill(-1));
    let b = K[j];
    if (b < 0) {
      const f0 = w.nf[j];
      b = !(f0 > -50) ? 3 : hurtAt(w, x, z, f0) ? 2 : w.nb[j] || (w.reachMask && !w.reachMask[j]) || deepAt(w, x, z, f0) ? 1 : 0;
      K[j] = b;
    }
    if (b === 3) return 3;
    const f = w.nf[j];
    if (f < y0 - 2.5) return 3;
    if (b === 2) return 2;
    return b === 1 || Math.abs(f - y0) > 1.6 ? 1 : 0;
  }
  SH._cell = cellKind;
  const cellOk = (w, i) => i >= 0 && !w.nb[i] && w.nf[i] > -50 && (!w.reachMask || w.reachMask[i]);
  // the places of what is worked or taken (chests, devices, fires) and of the gates
  function marks(w) {
    const p = [];
    for (const it of w.interactables || []) if (it.pos) p.push([it.pos.x, it.pos.z, 'it:' + it.type]);
    for (const g of w.gims || []) { const q = g.use || g.look; if (q) p.push([q.x, q.z, 'gim']); }
    for (const f of w.fireSpots || []) p.push([f.x, f.z, 'fire']);
    return p;
  }
  // the whole way a moving floor goes
  const travel = (m) => ({ x0: Math.min(m.x0, m.x0 + (m.dx || 0)), x1: Math.max(m.x1, m.x1 + (m.dx || 0)), z0: Math.min(m.z0, m.z0 + (m.dz || 0)), z1: Math.max(m.z1, m.z1 + (m.dz || 0)) });
  // why the square round (x, z), FH each way, will not do for these (null: it will)
  function blocked(w, x, z, M, FH) {
    if (w.noShrineAt && w.noShrineAt(x, z)) return 'field';   // (a field keeps a place free of it: before a gate)
    const x0 = x - FH, z0 = z - FH, x1 = x + FH, z1 = z + FH;
    for (const ex of w.exits || []) { const ez = ex.z !== undefined ? ex.z : -1; if (ex.x > x0 - 5 && ex.x < x1 + 5 && ez > z0 - 5 && ez < z1 + 5) return 'exit'; }
    for (const t of w.triggers || []) if (t.kind === 'exit') { const r = t._r || t; if (r.x1 !== undefined && r.x1 > x0 - 3 && r.x0 < x1 + 3 && r.z1 > z0 - 3 && r.z0 < z1 + 3) return 'trigger'; }
    for (const m of w.movers || []) { if (m.x1 === undefined) continue; const q = travel(m); if (q.x1 > x0 - 1 && q.x0 < x1 + 1 && q.z1 > z0 - 1 && q.z0 < z1 + 1) return 'mover'; }
    for (const [px, pz, k] of M) {
      const ax = Math.abs(px - x), az = Math.abs(pz - z);
      if (ax > FH + 1.3 || az > FH + 1.3) continue;
      if (k === 'gim') return 'gim';
      if (Math.abs(ax - FH) < 1.3 || Math.abs(az - FH) < 1.3) return k;
    }
    return null;
  }
  SH._blocked = blocked;
  const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0]];
  // the shrine's own ground: u across it, v from its back (-) to its front (+), round its middle S
  const FOOT = { u0: -2.6, u1: 2.6, v0: -2.25, v1: 1.85 }, TOP = 4.1;
  // (how far behind the middle of the square the shrine's middle is: its back 0.35 m inside the fence)
  const backOf = (FH) => FH + FOOT.v0 - 0.35;
  // the square round (x, z): its share of ground to stand on, of harmful ground, and whether a drop or harm is near its middle
  function square(w, x, z, y0, FH, nr) {
    const n2 = (nr || 4) * (nr || 4);
    let tot = 0, good = 0, hurt = 0, near = false;
    for (let dz = -FH + 0.5; dz < FH; dz += 1) for (let dx = -FH + 0.5; dx < FH; dx += 1) {
      tot++;
      const k = cellKind(w, x + dx, z + dz, y0);
      if (k === 0) good++;
      else if (k === 2) hurt++;
      if ((k === 2 || k === 3) && dx * dx + dz * dz < n2) near = true;
    }
    return { frac: good / tot, hurt: hurt / tot, near };
  }
  SH._square = square;
  // the place for this area's shrine (the same on every screen: worked out from the area as it was built); null: none
  SH.findSpot = function (w) {
    if (!w || !w.nf || !w.nb) return null;
    w._shk = null;
    try {
      for (const FH of SH.FENCE) { const r = findAt(w, FH); if (r) return r; }
      return null;
    } finally { w._shk = null; }
  };
  function findAt(w, FH) {
    const sp = w.spawn || { x: w.W / 2, z: w.D - 4.5 }, cands = [], M = marks(w), seed = w.seed || 0, [minGood, maxHurt, nr] = SH.FENCE_OK[FH] || [0.6, 0.06, 4], BACK = backOf(FH);
    for (let z = FH + 1.5; z <= w.D - FH - 1.5; z += 2) for (let x = FH + 1.5; x <= w.W - FH - 1.5; x += 2) {
      const i = w.navIdx(x, z); if (!cellOk(w, i)) continue;
      const y0 = w.nf[i];
      if (Math.hypot(x - sp.x, z - sp.z) < Math.max(18, FH + 8) || cellKind(w, x, z, y0) !== 0) continue;
      if (blocked(w, x, z, M, FH)) continue;
      const q = square(w, x, z, y0, FH, nr);
      if (q.frac < minGood || q.hurt > maxHurt || q.near) continue;
      cands.push({ x, z, y0, frac: q.frac, gap: gaps(w, x, z, y0, FH) > 0.1, h: h01(seed + ':' + x + ':' + z) });
    }
    // (a square whose fence would stand closed all round first: where the floor under its line drops away the fence has no bars, and
    // the fight could be left by the drop; then the more open; among those alike, any: no two areas put it in the same kind of place)
    cands.sort((a, b) => a.gap - b.gap || Math.round(b.frac * 10) - Math.round(a.frac * 10) || a.h - b.h);
    for (const c of cands.slice(0, 120)) {
      const tsp = V(sp.x - c.x, 0, sp.z - c.z).normalize();
      const dirs = DIRS.slice().sort((a, b) => (b[0] * tsp.x + b[1] * tsp.z) - (a[0] * tsp.x + a[1] * tsp.z));
      for (const [fx, fz] of dirs) {
        const S = { x: c.x - fx * BACK, z: c.z - fz * BACK }, F = V(fx, 0, fz), R = V(-fz, 0, fx);
        const iS = w.navIdx(S.x, S.z); if (!cellOk(w, iS)) continue;
        const ys = w.nf[iS]; if (Math.abs(ys - c.y0) > 0.6) continue;
        // (its ground: stood on, not harmful nor under water, a step from level at most; nothing to work or take on it, no pillar, ice or
        // moving floor)
        let ok = true, lo = ys, hi = ys;
        for (let v = FOOT.v0; v <= FOOT.v1 + 1e-6 && ok; v += 0.5) for (let u = FOOT.u0; u <= FOOT.u1 + 1e-6 && ok; u += 0.5) {
          const p = L0(S, F, R, u, v), j = w.navIdx(p.x, p.z);
          if (cellKind(w, p.x, p.z, ys) !== 0) { ok = false; break; }
          const f = w.nf[j]; lo = Math.min(lo, f); hi = Math.max(hi, f);
          if (hi - lo > 0.25) ok = false;
          for (const arr of [w.pillars, w.iceTiles]) for (const q of arr || []) if (q.x1 !== undefined && inR(q, p.x, p.z, 0.3)) ok = false;
          for (const m of w.movers || []) if (m.x1 !== undefined && inR(travel(m), p.x, p.z, 0.3)) ok = false;
        }
        if (!ok) continue;
        const a = L0(S, F, R, FOOT.u0, FOOT.v0), b = L0(S, F, R, FOOT.u1, FOOT.v1);
        const bx0 = Math.min(a.x, b.x), bz0 = Math.min(a.z, b.z), bx1 = Math.max(a.x, b.x), bz1 = Math.max(a.z, b.z);
        if (M.some(([px, pz]) => px > bx0 - 1 && px < bx1 + 1 && pz > bz0 - 1 && pz < bz1 + 1) || (w.passes || []).some((q) => q.x1 > bx0 && q.x0 < bx1 && q.z1 > bz0 && q.z0 < bz1)) continue; // (w.passes: the ways of a field that must stay open)
        if (!w.boxFree(bx0, hi + 0.08, bz0, bx1, ys + TOP, bz1)) continue;
        // (the way from the middle of the square to the front of the shrine: ground to stand on, open)
        let way = true;
        for (let d = 0; d <= BACK - FOOT.v1 + 0.01 && way; d += 0.5) if (cellKind(w, c.x - fx * d, c.z - fz * d, c.y0) !== 0) way = false;
        if (!way || !w.boxFree(c.x - 0.4, c.y0 + 0.3, c.z - 0.4, c.x + 0.4, c.y0 + 2, c.z + 0.4)) continue;
        return { C: V(c.x, c.y0, c.z), S: V(S.x, hi, S.z), F, R, frac: c.frac, lo, FH };
      }
    }
    return null;
  }
  // the share of the fence's line (every metre round the square) with no floor for a bar to stand on (fence: as far below as 12 m, up to
  // 6 m above the square)
  function gaps(w, x, z, y0, FH) {
    let n = 0, open = 0;
    for (let s = -FH; s < FH; s += 1) for (const [px, pz] of [[x + s, z - FH], [x + FH, z + s], [x - s, z + FH], [x - FH, z - s]]) {
      const i = w.navIdx(px, pz), f = i >= 0 ? w.nf[i] : -Infinity; n++;
      if (!(f > y0 - 12) || f > y0 + 6) open++;
    }
    return open / Math.max(1, n);
  }
  // a point of the shrine's own ground in the world
  function L0(S, F, R, u, v) { return { x: S.x + R.x * u + F.x * v, z: S.z + R.z * u + F.z * v }; }

  // ------------------------------------------------ materials and pictures (made once)
  let MT = null;
  function mats(w) {
    if (MT) return MT;
    const mk = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = 1.6; return m; };
    MT = {
      bronze: mk({ color: 0x4e3c26, metalness: 0.85, roughness: 0.48 }),
      wax: mk({ color: 0xb8ab90, roughness: 0.55, metalness: 0 }),
      cloth: mk({ color: 0x3a2a20, roughness: 0.95, metalness: 0 }),
      rust: mk({ color: 0x3a2c22, metalness: 0.55, roughness: 0.75 }),
      relief: null,
    };
    return MT;
  }
  // the back wall's face: a bell cut in the stone, a line of worn marks under it (nothing to read: too old)
  function reliefTex() {
    const N = G.Tex.pn, S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    g.clearRect(0, 0, S, S);
    const cut = (draw, w) => {
      g.save(); g.translate(2, 2); g.strokeStyle = 'rgba(200,190,170,0.28)'; g.lineWidth = w; draw(); g.stroke(); g.restore();
      g.strokeStyle = 'rgba(12,10,8,0.8)'; g.lineWidth = w; draw(); g.stroke();
    };
    g.lineCap = 'round'; g.lineJoin = 'round';
    // the bell
    cut(() => { g.beginPath(); g.moveTo(98, 70); g.bezierCurveTo(96, 120, 84, 150, 72, 168); g.lineTo(184, 168); g.bezierCurveTo(172, 150, 160, 120, 158, 70); g.bezierCurveTo(156, 44, 100, 44, 98, 70); }, 5);
    cut(() => { g.beginPath(); g.moveTo(128, 46); g.lineTo(128, 30); g.moveTo(112, 30); g.lineTo(144, 30); g.moveTo(84, 150); g.lineTo(172, 150); }, 4);
    cut(() => { g.beginPath(); g.arc(128, 180, 9, 0, Math.PI * 2); }, 4);
    // the marks under it, worn half away
    for (let i = 0; i < 9; i++) {
      const x = 56 + i * 18, y = 212 + (i % 2) * 2, h = N.h2(i, 3, 91);
      if (h < 0.2) continue;
      cut(() => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 * (h - 0.5), y + 14); if (h > 0.6) { g.moveTo(x - 4, y + 6); g.lineTo(x + 5, y + 6); } }, 2.5);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  let BELL = null;
  function bellGeo() {
    if (BELL) return BELL;
    const pts = [];
    for (let i = 0; i <= 18; i++) { const y = i / 18; pts.push(new THREE.Vector2(0.06 + 0.17 * Math.pow(1 - y, 2.1) + (y < 0.05 ? 0.018 : 0), -y * 0.46)); }
    pts.push(new THREE.Vector2(0.001, -0.47));
    const body = new THREE.LatheGeometry(pts.reverse(), 22);
    BELL = { body, crown: new THREE.TorusGeometry(0.035, 0.012, 6, 12), clap: new THREE.SphereGeometry(0.035, 8, 6) };
    return BELL;
  }

  // ------------------------------------------------ building it (game.js enterArea, before the area is laid out for drawing)
  SH.st = null;
  SH.setup = function (w, n, kind) {
    SH.st = null;
    const GM = G.game;
    if (!w || !GM.run || GM.tutorial || !SH.planned(n, kind)) return;
    let spot = null;
    try { spot = SH.findSpot(w); } catch (e) { console.warn('shrine: no spot', e); }
    if (!spot) return;
    const st = { w, n, spot, phase: 'idle', offers: null, pick: -1, by: 0, left: SH.timeFor(n), wave: 0, waves: 3, alive: 0, foes: [], t: 0, as: null, stones: [], flames: [], seen: false };
    build(w, st);
    w.ordealShrine = st;
    SH.st = st;
    remembered(st);
    if (st.phase === 'idle' && SH.role() !== 'guest') st.offers = rollOffers(n, Math.max(3, SH.ids().length));
  };
  // what the run remembers of the shrine of this area (GM.run.ordeal): won and not yet taken, the stone stands on the stand again;
  // taken, the shrine stands lit and empty; begun and not finished (the run was left in the middle of it) or lost, it stands dark
  function remembered(st) {
    const GM = G.game, rec = GM.run && GM.run.ordeal;
    st._rec = rec || null;
    if (!rec || rec.a !== st.n || SH.role() === 'guest' || st.phase !== 'idle') return;
    if (rec.s === 'won' && rec.k) { st.offers = rec.o || [rec.k]; st.pick = Math.max(0, st.offers.indexOf(rec.k)); st.as = { [SH.me()]: rec.k }; st.resumeWon = true; st.phase = 'won'; }
    else if (rec.s === 'taken') st.phase = 'done';
    else { st.phase = 'spent'; dark(st, true); }
    for (const q of st.stones) { if (q.g.parent) q.g.parent.remove(q.g); q.gone = true; }
  }
  // the skills on the stand: drawn by grade as a shop deep here would draw them (no ミシック), none you have, no two the same
  function rollOffers(n, count) {
    const GM = G.game, P = G.player, r = new G.RNG((GM.seed ^ U.hashStr('ordealoffer' + n)) >>> 0);
    const owned = new Set((P.skills || []).filter(Boolean).map((s) => s.id));
    const pool = G.SKILLS.filter((s) => s.rarity !== 'mythic' && !s.own && !s.ult && !owned.has(s.id));
    const d = G.Run.depthArea(n) + (G.Run.shopRarityBonus ? G.Run.shopRarityBonus(n) : 0), luck = (P.stats && P.stats.luck) || 0;
    const R = G.RARITY_ORDER.filter((k) => k !== 'mythic');
    const out = [];
    for (let t = 0; t < 40 && out.length < count; t++) {
      const rar = r.weighted(R, (k) => G.rarityWeightD(k, d, luck));
      let c = pool.filter((s) => s.rarity === rar && !out.includes(s.id));
      if (!c.length) c = pool.filter((s) => !out.includes(s.id));
      if (!c.length) break;
      const s = G.Classes && G.Classes.pick ? G.Classes.pick(r, c) : r.pick(c);
      if (s && !out.includes(s.id)) out.push(s.id);
    }
    return out;
  }

  function build(w, st) {
    const { S, F, R } = st.spot, y0 = S.y, M = mats(w);
    const L = (u, v) => L0(S, F, R, u, v);
    const yaw = Math.atan2(F.x, F.z);
    st.yaw = yaw;
    const box = (solid, mk, u0, v0, y1, u1, v1, y2, o) => {
      const a = L(u0, v0), b = L(u1, v1);
      const args = [mk, Math.min(a.x, b.x), y0 + y1, Math.min(a.z, b.z), Math.max(a.x, b.x), y0 + y2, Math.max(a.z, b.z), o || {}];
      return solid ? w.solid(...args) : w.visual(...args);
    };
    // the plinth: two steps of dressed stone (each no higher than a step)
    box(true, 'block', -2.3, -1.9, Math.min(-0.3, (st.spot.lo !== undefined ? st.spot.lo : y0) - y0 - 0.3), 2.3, 1.5, 0.24);
    box(true, 'trim', -1.95, -1.9, 0.24, 1.95, 0.9, 0.48);
    // the back wall and the low walls of the niche
    box(true, 'block', -1.85, -1.9, 0.48, 1.85, -1.5, 3.35, { uv: 2 });
    box(true, 'block', -1.85, -1.5, 0.48, -1.58, -0.45, 1.55);
    box(true, 'block', 1.58, -1.5, 0.48, 1.85, -0.45, 1.55);
    box(false, 'trim', -1.9, -1.55, 1.55, -1.53, -0.4, 1.66);
    box(false, 'trim', 1.53, -1.55, 1.55, 1.9, -0.4, 1.66);
    // the pillars (a base and a capital of trim), the lintel over them (the bell under it hangs clear over a head on the top step)
    for (const u of [-1.62, 1.62]) {
      box(true, 'trim', u - 0.27, 0.28, 0.48, u + 0.27, 0.82, 0.66);
      box(true, 'block', u - 0.2, 0.35, 0.66, u + 0.2, 0.75, 3.0, { uv: 2 });
      box(true, 'trim', u - 0.27, 0.28, 3.0, u + 0.27, 0.82, 3.16);
    }
    box(true, 'trim', -1.92, 0.3, 3.16, 1.92, 0.8, 3.35);
    // the roof: stone slabs laid one over another, each a little smaller, a ridge on top
    box(true, 'trim', -2.2, -2.2, 3.35, 2.2, 1.0, 3.55);
    box(true, 'block', -1.9, -1.95, 3.55, 1.9, 0.72, 3.73);
    box(true, 'trim', -1.45, -1.5, 3.73, 1.45, 0.28, 3.88);
    box(true, 'block', -0.95, -1.0, 3.88, 0.95, -0.22, 4.0);
    // the iron stand: a forged block, its top plate a little wider, a slot in it for each stone; rivets down its corners
    box(false, 'iron', -1.05, -1.05, 0.48, 1.05, -0.45, 1.3);
    box(false, 'iron', -1.12, -1.12, 1.3, 1.12, -0.38, 1.36);
    box(false, 'iron', -1.1, -1.1, 0.48, 1.1, -0.4, 0.56);
    { const a = L(-1.12, -1.12), b = L(1.12, -0.38); w.addCollider(Math.min(a.x, b.x), y0 + 0.48, Math.min(a.z, b.z), Math.max(a.x, b.x), y0 + 1.36, Math.max(a.z, b.z), { surf: 'metal' }); }
    st.standY = y0 + 1.36;
    // the censer before it: a bowl of iron on three legs
    {
      const c = L(0, 1.18), g = new THREE.Group(); g.position.set(c.x, y0 + 0.24, c.z);
      const iron = w.mats.iron || M.rust;
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), iron); bowl.position.y = 0.36; bowl.scale.y = 0.75;
      g.add(bowl);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.014, 6, 18), iron); rim.rotation.x = Math.PI / 2; rim.position.y = 0.36; g.add(rim);
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.3, 5), iron); leg.position.set(Math.cos(a) * 0.12, 0.15, Math.sin(a) * 0.12); leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); g.add(leg); }
      const ash = new THREE.Mesh(new THREE.CircleGeometry(0.15, 14), new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 1 })); ash.rotation.x = -Math.PI / 2; ash.position.y = 0.345; g.add(ash);
      w.group.add(g);
      st.censer = V(c.x, y0 + 0.62, c.z);
      w.addCollider(c.x - 0.2, y0 + 0.24, c.z - 0.2, c.x + 0.2, y0 + 0.62, c.z + 0.2, { surf: 'metal' });
    }
    // what lies offered: an old sword leant on the back wall, a dented shield against the niche, a helmet on its side
    offerings(w, st, L, y0, yaw);
    // the bell cut in the back wall
    {
      if (!M.relief) M.relief = new THREE.MeshStandardMaterial({ map: reliefTex(), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3 });
      const c = L(0, -1.5 + 0.012), m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), M.relief);
      m.position.set(c.x, y0 + 0.48 + 1.62, c.z); m.rotation.y = yaw; w.group.add(m);
    }
    // the candles: stubs burnt down nearly to nothing, in clusters on the steps, the stand and the corners (some still alight)
    candles(w, st, L, y0);
    // what moves: the bell, the stones, the fence (kept whole: never merged with the area's still things)
    const dyn = new THREE.Group(); w.group.add(dyn); st.dyn = dyn;
    {
      const B = bellGeo(), c = L(0, 0.55), g = new THREE.Group(); g.position.set(c.x, y0 + 3.16, c.z); g.rotation.y = yaw;
      const hang = new THREE.Group(); g.add(hang);
      const iron = w.mats.iron || M.rust;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), iron); arm.position.y = -0.07; hang.add(arm);
      const crown = new THREE.Mesh(B.crown, M.bronze); crown.position.y = -0.15; crown.rotation.y = Math.PI / 2; hang.add(crown);
      const body = new THREE.Mesh(B.body, M.bronze); body.position.y = -0.18; hang.add(body);
      const clap = new THREE.Mesh(B.clap, iron); clap.position.y = -0.58; hang.add(clap);
      dyn.add(g); st.bell = { g, hang, sw: 0, ph: 0 };
    }
    // the lights: one warm over the stand, one before the shrine (both low while it waits)
    st.lamp = { pos: V(L(0, -0.4).x, y0 + 2.5, L(0, -0.4).z), color: '#d8a060', intensity: 3.2, range: 9, flame: 0, emit: false, ph: 3.1, prio: 1.3, steady: false };
    const fr = L(0, 1.7);
    st.lamp2 = { pos: V(fr.x, y0 + 1.4, fr.z), color: '#b88048', intensity: 2.0, range: 9, flame: 0, emit: false, ph: 1.7, prio: 1.1, steady: false };
    w.lightSources.push(st.lamp, st.lamp2);
    // the veil round the square (made now, unseen until it rises)
    fence(w, st);
    // the column of the censer's smoke over it, lit from below (what tells where the shrine is from far off)
    beacon(w, st);
    // (the ground plan, made before the shrine was: the plinth and the stand worked into it)
    if (w.navPatch && w.nf) {
      const a = L(FOOT.u0 - 0.6, FOOT.v0 - 0.6), b = L(FOOT.u1 + 0.6, FOOT.v1 + 0.6);
      try { w.navPatch(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z)); } catch (e) { console.warn(e); }
    }
  }
  function offerings(w, st, L, y0, yaw) {
    const M = mats(w), iron = w.mats.iron || M.rust, wood = w.mats.woodDark || M.cloth;
    const put = (obj, u, v, y, ry, rx, rz) => { const c = L(u, v); obj.position.set(c.x, y0 + y, c.z); obj.rotation.set(rx || 0, yaw + (ry || 0), rz || 0, 'YXZ'); w.group.add(obj); };
    // a sword, its point on the step, its hilt against the wall
    {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.82, 0.008), iron); blade.position.y = 0.41; g.add(blade);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 4), iron); tip.rotation.z = Math.PI; tip.scale.z = 0.2; tip.position.y = -0.04; g.add(tip);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.03), iron); guard.position.y = 0.83; g.add(guard);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.16, 6), M.cloth); grip.position.y = 0.93; g.add(grip);
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), iron); pom.position.y = 1.02; g.add(pom);
      put(g, -1.2, -1.32, 0.5, 0.1, -0.28, 0.08);
    }
    // a round shield of planks, an iron rim and boss, dented: leant against the niche's wall
    {
      const g = new THREE.Group();
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 20), wood); face.rotation.x = Math.PI / 2; g.add(face);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.016, 5, 24), iron); g.add(rim);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), iron); boss.rotation.x = Math.PI / 2; boss.position.z = 0.015; g.add(boss);
      const p = g.children[0].geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (Math.hypot(x - 0.12, z + 0.1) < 0.12) p.setY(i, p.getY(i) - 0.012); }
      g.children[0].geometry.computeVertexNormals();
      put(g, 1.3, -0.95, 0.82, -Math.PI / 2 + 0.15, -0.18, 0);
    }
    // a helmet on its side by the step's edge, a nasal bar down its front
    {
      const g = new THREE.Group();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), iron); g.add(dome);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.014, 5, 18), iron); band.rotation.x = Math.PI / 2; band.position.y = 0.02; g.add(band);
      const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.012), iron); nasal.position.set(0, -0.03, 0.14); g.add(nasal);
      put(g, -1.25, 0.15, 0.6, 0.6, 0, 1.25);
    }
  }
  function candles(w, st, L, y0) {
    const M = mats(w), G0 = G.Props;
    const spots = [[-1.22, 0.72, 0.48, 4], [1.22, 0.72, 0.48, 3], [-1.0, -0.22, 0.48, 3], [1.0, -0.22, 0.48, 4], [-1.3, -1.3, 0.48, 3], [1.3, -1.3, 0.48, 3], [-0.62, 1.22, 0.24, 2], [0.62, 1.22, 0.24, 3], [-0.98, -0.75, 1.36, 1], [0.98, -0.75, 1.36, 1]];
    let k = 0;
    for (const [u, v, yy, n] of spots) {
      for (let i = 0; i < n; i++, k++) {
        const hh = h01('cd' + k + st.n), a = h01('ca' + k) * 6.283, rr = n > 1 ? 0.06 + 0.1 * h01('cr' + k) : 0;
        const c = L(u + Math.cos(a) * rr, v + Math.sin(a) * rr), h = 0.04 + 0.11 * hh, base = y0 + yy;
        if (G0 && G0.put) G0.put(w, 'candle', c.x, base + h / 2, c.z, a, 0.034, { sy: h, inst: true });
        // (a little pool of the wax that ran, round its foot)
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.05 + 0.03 * hh, 0.06 + 0.03 * hh, 0.012, 10), M.wax); pool.position.set(c.x, base + 0.006, c.z); w.group.add(pool);
        const lit = h01('cl' + k + st.n) < 0.62;
        const f0 = 0.15 + 0.1 * h01('cf' + k);
        const s = { pos: V(c.x, base + h + 0.014, c.z), color: '#ffb060', intensity: 0, range: 0, flame: lit ? f0 : 0, emit: true, noLight: true, ph: k * 7.3, prio: 0.0001, f0, lit };
        w.lightSources.push(s); st.flames.push(s);
      }
    }
  }
  // ------------------------------------------------ the column of smoke (seen from far off)
  // The censer's smoke goes up in a column far over the roof, thin at the bowl and spreading as it rises, lit amber from below by the
  // candles and the censer's coals and turning to grey smoke higher up: in the dark of a cave or a night sky a dim amber streak, by day
  // a grey column. It is drawn through the fog more than other things (a light in the haze is seen further than the haze lets a stone
  // be), stops at whatever roof is over it, and throws no shadow. One lathe-turned sheet, seen from all round
  const BEAM_VS = `
    uniform float uT;
    varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vV; varying float vDepth;
    void main() {
      vUv = uv; vec3 p = position; float y = p.y;
      // (it wavers as it rises: the higher, the further the air carries it about)
      p.x += (sin(y * 0.17 + uT * 0.23) * 0.07 + sin(y * 0.43 + uT * 0.37 + 1.3) * 0.03) * y;
      p.z += (cos(y * 0.13 + uT * 0.19 + 0.7) * 0.06 + sin(y * 0.37 + uT * 0.31) * 0.025) * y;
      vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz; vec4 mv = viewMatrix * wp; vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const BEAM_FS = `
    uniform float uT, uA, uFogD; uniform vec3 uFogC, uC1, uC2;
    varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vV; varying float vDepth;
    float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
    void main() {
      float y = vUv.y;
      float face = pow(abs(dot(normalize(vN), normalize(vV))), 1.4);
      vec2 q = vec2((vW.x * 0.8 + vW.z * 0.6) * 0.7, vW.y * 0.13 - uT * 0.22);
      float n = fbm(q + vec2(fbm(q * 0.7 + vec2(0.0, uT * 0.05)) * 1.8, 0.0));
      float n2 = fbm(vec2((vW.z * 0.8 - vW.x * 0.6) * 1.6, vW.y * 0.35 - uT * 0.5));
      float body = pow(1.0 - smoothstep(0.0, 1.0, y), 0.9) * smoothstep(0.0, 0.03, y);
      float lit = exp(-y * 4.0);
      float a = pow(face, 0.8) * body * smoothstep(0.22, 0.7, n) * (0.55 + 0.45 * n2) * 0.95 * uA;
      vec3 col = mix(uC1, uC2, lit * 0.8) * (0.5 + 0.6 * n) + uC2 * lit * 0.3;
      float d = vDepth * 0.55;
      float fogv = exp(-uFogD * uFogD * d * d);
      if (a < 0.003) discard;
      gl_FragColor = vec4(mix(uFogC, col, fogv), clamp(a, 0.0, 0.8) * mix(0.2, 1.0, fogv));
    }`;
  let BEAM_M = null, BEAM_G = null;
  function beaconMat() {
    if (BEAM_M) return BEAM_M;
    const tone = (c) => (G.fx && G.fx.tone ? G.fx.tone(c) : new THREE.Color(c));
    BEAM_M = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uA: { value: 1 }, uFogD: { value: 0.02 }, uFogC: { value: new THREE.Color(0) }, uC1: { value: tone(0x3e3832) }, uC2: { value: tone(0xd09048) } },
      vertexShader: BEAM_VS, fragmentShader: BEAM_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    return BEAM_M;
  }
  function beaconGeo() {
    if (BEAM_G) return BEAM_G;
    // (its profile: a thread over the bowl, swelling past the roof, a broad drift high up)
    const prof = [[0, 0.14], [1.5, 0.26], [3.5, 0.42], [7, 1.1], [12, 1.9], [20, 2.9], [32, 4.0]];
    BEAM_G = new THREE.LatheGeometry(prof.map(([y, r]) => new THREE.Vector2(r, y)), 20, 0, Math.PI * 2);
    return BEAM_G;
  }
  SH.BEACON_H = 32;
  function beacon(w, st) {
    const m = new THREE.Mesh(beaconGeo(), beaconMat());
    m.position.copy(st.censer); m.renderOrder = 2;
    st.dyn.add(m); st.beacon = m;
  }

  // ------------------------------------------------ the veil
  // Round the square hangs a veil of the censer's smoke with the candles' light in it: amber and thin, thickest at the floor and gone
  // into the air at SH.VEIL_H, drifting slowly up, an old-gold seam where it meets the floor, a low marker stone at each corner. From
  // outside the square shows through it; from inside it is drawn a little thicker. A player walks in through it (a ring spreads where
  // they pass); nobody walks out, and nothing shot, thrown or cast crosses it either way (a ring where it strikes).
  // Its walls (one a run of floor round the square, as the iron fence had: over a drop there is none) are colliders as high as nobody
  // climbs, no hook takes on them, and shots and sight stop on them (c.veil). The player's own movement passes them while not inside
  // (world.js query: w.veilPass); foes, the trial's and the area's, are held by them both ways. Made now with the shrine (the same on
  // every screen, in the same order), lying dead (c.alive false) until the veil rises.
  const VEIL_VS = `
    attribute float aH;
    varying vec3 vW; varying float vH; varying float vDepth;
    void main() { vH = aH; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mv = viewMatrix * wp; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const VEIL_FS = `
    uniform float uT, uK, uIn, uH, uFogD; uniform vec3 uFogC, uC1, uC2, uGold; uniform vec4 uRip[8];
    varying vec3 vW; varying float vH; varying float vDepth;
    float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
    void main() {
      float along = vW.x + vW.z, h = vH;
      // (rising: it climbs out of the floor; uK 0 to 1)
      float top = uK * (uH + 0.8);
      float rise = 1.0 - smoothstep(top - 0.9, top, h);
      // smoke: a slow warped drift upward, finer wisps through it
      vec2 q = vec2(along * 0.42, h * 0.38 - uT * 0.22);
      float n = fbm(q + vec2(fbm(q * 0.8 + vec2(uT * 0.03, 0.0)) * 1.4, 0.0));
      float wisp = fbm(vec2(along * 1.3 + 4.0, h * 0.75 - uT * 0.45));
      float g = 1.0 - smoothstep(0.0, uH, h);
      float low = 1.0 - smoothstep(0.0, 1.1, h);
      float puff = smoothstep(0.28, 0.8, n);
      float body = g * (0.1 + 0.9 * puff) + low * 0.35 * n;
      float strk = smoothstep(0.55, 0.85, wisp) * (1.0 - smoothstep(0.3, uH * 0.95, h));
      float a = body * 0.44 + strk * 0.14;
      a *= mix(1.0, 1.6, uIn);
      a *= smoothstep(-0.06, 0.16, h);
      // the rings where it is passed or struck
      float rp = 0.0;
      for (int i = 0; i < 8; i++) {
        vec4 r = uRip[i]; float age = uT - r.w;
        if (age < 0.0 || age > 1.6) continue;
        float d = distance(vW, r.xyz);
        rp += exp(-pow((d - age * 2.4) / 0.14, 2.0)) * exp(-age * 2.4) + exp(-d * d * 5.0) * exp(-age * 6.0) * 0.9;
      }
      vec3 col = mix(uC1, uC2, clamp(n * 1.3 - 0.2, 0.0, 1.0)) * (0.5 + 0.6 * g + 0.4 * low);
      col += uC2 * rp * 1.3;
      a += rp * 0.4;
      // the seam of old gold on the floor
      float seam = (1.0 - smoothstep(0.008, 0.03, abs(h - 0.02))) * (0.75 + 0.25 * vn(vec2(along * 3.0, 0.5)));
      col = mix(col, uGold, seam * 0.7); a = max(a, seam * 0.42);
      a *= rise * clamp(uK * 1.4, 0.0, 1.0);
      float fogv = exp(-uFogD * uFogD * vDepth * vDepth);
      if (a < 0.004) discard;
      gl_FragColor = vec4(mix(uFogC, col, fogv), clamp(a, 0.0, 0.9) * mix(0.35, 1.0, fogv));
    }`;
  let VEIL_M = null;
  function veilMat() {
    if (VEIL_M) return VEIL_M;
    const rip = []; for (let i = 0; i < 8; i++) rip.push(new THREE.Vector4(0, -999, 0, -99));
    const tone = (c) => (G.fx && G.fx.tone ? G.fx.tone(c) : new THREE.Color(c));
    VEIL_M = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: 0 }, uIn: { value: 0 }, uH: { value: SH.VEIL_H }, uFogD: { value: 0.02 }, uFogC: { value: new THREE.Color(0) },
        uC1: { value: tone(0x56442e) }, uC2: { value: tone(0xd8aa6c) }, uGold: { value: tone(0x8a6a34) }, uRip: { value: rip } },
      vertexShader: VEIL_VS, fragmentShader: VEIL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    return VEIL_M;
  }
  SH.veilMat = veilMat; // (the lift chamber's veil is drawn with a copy of it: arrival.js)
  // the veil's sheets: one strip a run, a pair of points every half metre, each its own floor's height (aH: height over that floor;
  // hgt: how high the sheet stands, SH.VEIL_H and a little by default)
  function veilGeo(runs, hgt) {
    const pos = [], aH = [], idx = [];
    const H = hgt != null ? hgt : SH.VEIL_H + 0.4;
    for (const r of runs) {
      const p = r.pts; if (p.length < 1) continue;
      // (half a step past each end, so the sheets of two sides meet in the corner)
      const ext = (a, b, k) => ({ x: a.x + (a.x - b.x) * k, z: a.z + (a.z - b.z) * k, f: a.f });
      const L = p.length > 1 ? [ext(p[0], p[1], 0.5), ...p, ext(p[p.length - 1], p[p.length - 2], 0.5)] : [p[0]];
      if (L.length < 2) continue;
      const b = pos.length / 3;
      for (const q of L) { pos.push(q.x, q.f - 0.3, q.z, q.x, q.f + H, q.z); aH.push(-0.3, H); }
      for (let i = 0; i < L.length - 1; i++) { const a = b + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(aH, 1));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  SH.veilGeo = veilGeo;
  function fence(w, st) {
    const { C, FH } = st.spot, runs = [];
    for (let side = 0; side < 4; side++) {
      let run = null, lastF = C.y;
      for (let s = -FH; s <= FH - 0.25; s += 0.5) {
        const x = side === 0 ? C.x + s : side === 1 ? C.x + FH : side === 2 ? C.x - s : C.x - FH;
        const z = side === 0 ? C.z - FH : side === 1 ? C.z + s : side === 2 ? C.z + FH : C.z - s;
        // (the floor at the square's own storey: in a field of two storeys, not the gallery over it)
        const i = w.navIdx(x, z, C.y + 1.2), f = i >= 0 ? w.nf[i] : -Infinity;
        if (!(f > C.y - 12) || f > C.y + 6) { run = null; continue; }
        if (!run) { run = { side, s0: s, s1: s, lo: f, hi: f, pts: [] }; runs.push(run); }
        run.s1 = s; run.lo = Math.min(run.lo, f); run.hi = Math.max(run.hi, f);
        // (in a wall the sheet stands hidden in it: drawn at the floor beside it)
        const fy = w.nb[i] ? lastF : f; lastF = fy;
        run.pts.push({ x, z, f: fy });
      }
    }
    const mesh = new THREE.Mesh(veilGeo(runs), veilMat());
    mesh.visible = false; mesh.renderOrder = 9; st.dyn.add(mesh);
    const T = 0.16, cols = [];
    for (const r of runs) {
      const a = r.s0 - 0.5, b = r.s1 + 0.5, y0 = r.lo - 3, y1 = Math.max(r.hi, C.y) + 12;
      const box = r.side === 0 ? [C.x + a, C.z - FH - T, C.x + b, C.z - FH + T] : r.side === 1 ? [C.x + FH - T, C.z + a, C.x + FH + T, C.z + b]
        : r.side === 2 ? [C.x - b, C.z + FH - T, C.x - a, C.z + FH + T] : [C.x - FH - T, C.z - b, C.x - FH + T, C.z - a];
      cols.push(w.addCollider(box[0], y0, box[1], box[2], y1, box[3], { surf: 'veil', noGrapple: true }));
    }
    for (const c of cols) { c.veil = true; c.ordeal = true; c.noFire = true; c.navIgnore = false; c.alive = false; }
    // the marker stones at the corners: low, dressed, standing whether the veil is up or not (where the corner has floor of the square's own)
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = C.x + sx * FH, z = C.z + sz * FH, i = w.navIdx(x, z);
      if (i < 0 || w.nb[i] || !(Math.abs(w.nf[i] - C.y) < 1.2) || cellKind(w, x, z, C.y) !== 0 || (w.passes || []).some((q) => inR(q, x, z, 0.3))) continue;
      const f = w.nf[i], hv = h01('mk' + x + ':' + z);
      w.solid('block', x - 0.2, f - 0.2, z - 0.2, x + 0.2, f + 0.5 + 0.08 * hv, z + 0.2, { uv: 2 });
      w.visual('trim', x - 0.24, f + 0.5 + 0.08 * hv, z - 0.24, x + 0.24, f + 0.6 + 0.08 * hv, z + 0.24);
      if (w.navPatch) { try { w.navPatch(x - 0.8, z - 0.8, x + 0.8, z + 0.8); } catch (e) { console.warn(e); } }
    }
    st.fence = { mesh, k: 0, want: 0, cols, up: false, runs };
    for (const r of veilMat().uniforms.uRip.value) r.set(0, -999, 0, -99);
    st.rip = 0; st.vt = 0;
    setFence(st, 0);
  }
  function setFence(st, k) {
    const f = st.fence; if (!f) return;
    f.k = k; f.mesh.visible = k > 0.001;
  }
  // the veil's walls up or down (and the ground plan along them worked out again)
  function fenceWalls(st, on) {
    const f = st.fence; if (!f || f.up === on) return;
    f.up = on;
    for (const c of f.cols) c.alive = on;
    patch(st);
    if (on) pushOut(st);
    else { st.inMe = false; if (st.w) st.w.veilPass = false; }
  }
  // (tests/shrine_test.js: the veil's walls up without the trial)
  SH._walls = (st, on) => fenceWalls(st, on);
  // inside the square (x, z) is, by m clear of its line (m < 0: as far outside it)
  const inSq = (st, x, z, m) => { const { C, FH } = st.spot; return Math.abs(x - C.x) < FH - (m || 0) && Math.abs(z - C.z) < FH - (m || 0); };
  SH._inSq = inSq;
  // whoever stands on the line where a wall of the veil rises is drawn inside (the veil is passed inward only: nobody is shut out by it)
  function pushOut(st) {
    const P = G.player, { C, FH } = st.spot;
    if (!P || P.dead) return;
    const dx = P.pos.x - C.x, dz = P.pos.z - C.z, r = SH.IN_M + 0.05;
    if (Math.abs(dx) > FH + 0.6 || Math.abs(dz) > FH + 0.6) { st.inMe = false; return; }
    for (const [d, ax] of [[dx, 'x'], [dz, 'z']]) if (Math.abs(d) > FH - r) P.pos[ax] = (ax === 'x' ? C.x : C.z) + Math.sign(d || 1) * (FH - r);
    st.inMe = true;
  }
  // a ring spread on the veil at p (the newest takes the oldest's place; two at one spot within a moment are one)
  SH.ripple = function (p, k) {
    const st = SH.st; if (!st || !st.fence || st.fence.k < 0.05 || st.w !== G.world) return false;
    const R = veilMat().uniforms.uRip.value, now = st.vt;
    for (const r of R) if (now - r.w < 0.07 && (r.x - p.x) ** 2 + (r.y - p.y) ** 2 + (r.z - p.z) ** 2 < 0.25) return false;
    const q = onLine(st, p);
    R[st.rip % 8].set(q.x, p.y, q.z, now - (k === 2 ? 0.12 : 0)); st.rip++;
    return true;
  };
  // the point of the veil's line nearest p
  function onLine(st, p) {
    const { C, FH } = st.spot, dx = p.x - C.x, dz = p.z - C.z;
    const cx = clamp(dx, -FH, FH), cz = clamp(dz, -FH, FH);
    if (FH - Math.abs(cx) < FH - Math.abs(cz)) return { x: C.x + Math.sign(cx || 1) * FH, z: C.z + cz };
    return { x: C.x + cx, z: C.z + Math.sign(cz || 1) * FH };
  }
  // p on the veil itself (within d of its line, inside its height)
  SH.onVeil = function (p, d) {
    const st = SH.st; if (!st || !st.fence || !st.fence.up || st.w !== G.world) return false;
    const { C, FH } = st.spot, ax = Math.abs(p.x - C.x), az = Math.abs(p.z - C.z), m = d || 0.3;
    if (ax > FH + m || az > FH + m) return false;
    if (Math.abs(ax - FH) > m && Math.abs(az - FH) > m) return false;
    return p.y > C.y - 14 && p.y < C.y + 20;
  };
  // the veil stands between a and b (one inside the square, the other out): what one does cannot reach the other
  SH.cut = function (a, b) {
    const st = SH.st; if (!st || !st.fence || !st.fence.up || st.w !== G.world || !a || !b) return false;
    return inSq(st, a.x, a.z, 0) !== inSq(st, b.x, b.z, 0);
  };
  // where the line from a to b crosses the veil (for its ring)
  SH.cross = function (a, b) {
    const st = SH.st; if (!st) return b.clone ? b.clone() : V(b.x, b.y, b.z);
    const { C, FH } = st.spot;
    let best = 1;
    for (const [ax, c0] of [['x', C.x - FH], ['x', C.x + FH], ['z', C.z - FH], ['z', C.z + FH]]) {
      const d = b[ax] - a[ax]; if (Math.abs(d) < 1e-6) continue;
      const t = (c0 - a[ax]) / d; if (t < 0 || t > 1) continue;
      const o = ax === 'x' ? a.z + (b.z - a.z) * t : a.x + (b.x - a.x) * t, oc = ax === 'x' ? C.z : C.x;
      if (Math.abs(o - oc) <= FH + 1e-3 && t < best) best = t;
    }
    return V(a.x + (b.x - a.x) * best, a.y + (b.y - a.y) * best, a.z + (b.z - a.z) * best);
  };
  // where an attack is from: a guest's (on the host: info.remote), else this screen's player
  SH.posOf = () => null;
  SH.keyOf = (id) => String(id);   // (co-op: who a player is across a reload - its place in the room is new)
  // the last guard (combat.js damageEnemy / C.status / damagePlayer): what the veil should have stopped and did not. Counted by kind
  // (SH.leaks, for the tests: ideally none), a ring where it would have struck the veil, and nothing else: no number, no mark, no sound
  SH.leaks = {};
  function leak(kind, a, b) {
    SH.leaks[kind] = (SH.leaks[kind] || 0) + 1;
    try { SH.ripple(SH.cross(a, b)); } catch (e) { /* (only the ring) */ }
  }
  SH.blockHit = function (e, info) {
    const st = SH.st; if (!e || !e.ordeal || !st || !st.fence || !st.fence.up || st.w !== G.world) return false;
    info = info || {};
    if (info.src === 'dot' && info.remote === undefined) return false;   // (a burn or poison ticking: it was let on only from inside)
    if (info.src === 'react' || info.src === 'clear') return false;
    const from = info.remote !== undefined ? SH.posOf(info.remote) : G.player.pos;
    if (!from || !SH.cut(from, e.pos)) return false;
    leak((info.remote !== undefined ? 'remote:' : '') + (info.src || 'bullet') + (info.sk ? ':' + info.sk : info.weapon && info.weapon.def ? ':' + info.weapon.def.arch : ''), from, e.centerPos ? e.centerPos() : e.pos);
    return true;
  };
  SH.blockStatus = function (e, kind) {
    const st = SH.st; if (!e || !e.ordeal || !st || !st.fence || !st.fence.up || st.w !== G.world) return false;
    if (!SH.cut(G.player.pos, e.pos)) return false;
    leak('status:' + kind, G.player.pos, e.pos);
    return true;
  };
  // a blow of the trial's foes on a player across the veil (to: where that player stands; this screen's own when not given)
  SH.blockHurt = function (info, to) {
    const st = SH.st, a = info && info.attacker; if (!a || !a.ordeal || !st || !st.fence || !st.fence.up || st.w !== G.world) return false;
    const p = to || G.player.pos; if (!a.pos || !SH.cut(a.pos, p)) return false;
    leak('hurt:' + (info.src || 'melee'), a.pos, p);
    return true;
  };
  function patch(st) {
    const w = st.w, { C, FH } = st.spot;
    if (!w.navPatch) return;
    try { for (const [x0, z0, x1, z1] of [[C.x - FH - 1, C.z - FH - 1, C.x + FH + 1, C.z - FH + 1], [C.x - FH - 1, C.z + FH - 1, C.x + FH + 1, C.z + FH + 1], [C.x - FH - 1, C.z - FH - 1, C.x - FH + 1, C.z + FH + 1], [C.x + FH - 1, C.z - FH - 1, C.x + FH + 1, C.z + FH + 1]]) w.navPatch(x0, z0, x1, z1); } catch (e) { console.warn(e); }
  }

  // ------------------------------------------------ the stones on the stand
  function slotPos(st, i, n) {
    const sp = Math.min(0.62, 1.6 / Math.max(1, n - 1)), u = (i - (n - 1) / 2) * sp, c = L0(st.spot.S, st.spot.F, st.spot.R, u, -0.75);
    return V(c.x, st.standY, c.z);
  }
  function showStones(st) {
    if (!st.offers || st.stones.length) return;
    const n = st.offers.length;
    st.offers.forEach((id, i) => {
      const g = G.SkillStone.mesh(id); const p = slotPos(st, i, n);
      g.position.copy(p); g.position.y -= 0.035; g.rotation.set(-0.08, st.yaw, 0, 'YXZ');
      st.dyn.add(g); st.stones.push({ id, g, i, p, y: 0, gone: false });
    });
  }
  function stoneMat(s) { const m = s.g.userData.slab; if (!s.own) { m.material = m.material.clone(); s.own = true; } return m.material; }

  // ------------------------------------------------ choosing (game.js updateInteraction, through skillstone.js)
  SH.consider = function (consider) {
    const st = SH.st; if (!st || st.w !== G.world) return;
    if (st.phase === 'idle' && st.offers) for (const s of st.stones) if (!s.gone) consider(s.p.clone().setY(s.p.y + 0.24), 0.2, { type: 'ordeal', s, prompt: SH.prompt }, 3.4);
    // (won, in co-op: the stones left on the stand, for one who has none yet)
    if (st.phase === 'won' && st.as && !st.as[SH.me()]) for (const s of st.stones) if (!s.gone && s.back && !s.hide && !s.crumble) consider(s.p.clone().setY(s.p.y + 0.24), 0.2, { type: 'ordeal', s, claim: true, prompt: SH.prompt }, 3.4);
    if (st.phase !== 'idle' && st.phase !== 'won' && st.phase !== 'call' && st.phase !== 'fight') consider(V(st.spot.S.x, st.standY + 0.25, st.spot.S.z).add(st.spot.F.clone().multiplyScalar(-0.75)), 1.1, { type: 'ordeal', spent: true, prompt: SH.prompt }, 3.6);
  };
  const RN = (r) => (G.RARITY[r] ? G.RARITY[r].name : r);
  // a skill you have at its highest level already: its stone would do nothing for you (skillstone.js SS.prompt does not let you take it),
  // so you cannot choose it. Yours alone to answer: another player who can still raise it chooses it as ever
  const have = (id) => G.player.skills.find((k, i) => i > 0 && k && k.id === id);
  const maxed = (id) => { const o = have(id); return !!o && (o.lv || 0) >= G.abilities.MAXLV; };
  SH.prompt = function (best, I) {
    const st = SH.st;
    if (best.spent) { const shut = st.phase === 'lost' || st.phase === 'spent'; G.ui.showInteract({ key: 'ordealx' + st.phase, icon: '🔔', name: shut ? '閉ざされた祠' : '試練を終えた祠', rc: '#8a7a60', cat: '試練の祠', desc: shut ? '灯は消え、祠はもう応えない。' : '試練は越えた。台は空になり、祠はもう応えない。', action: null }); return; }
    const s = best.s, def = G.SKILL_BY_ID[s.id]; if (!def) return;
    const T = st.left, own = have(s.id), cat = `試練の祠 — スキル（${RN(def.rarity)}）`;
    if (maxed(s.id)) { G.ui.showInteract({ sk: s.id, key: 'ordealm' + s.id, icon: def.icon, name: def.name, rc: G.ui.R(def.rarity), cat, desc: `${G.abilities.saysOf(def)}<br><small>習得済み：最大レベル</small>`, action: null }); return; }
    if (best.claim) {
      G.ui.showInteract({ sk: s.id, key: 'ordealc' + s.id, icon: def.icon, name: def.name, rc: G.ui.R(def.rarity), cat, desc: `${G.abilities.saysOf(def)}<br><small>台に残った刻石から1つ選択・早い者勝ち${own ? '・習得済み：入手で Lv+1' : ''}</small>`, action: '選ぶ' });
      if (I.hit('interact')) confirmClaim(s);
      return;
    }
    G.ui.showInteract({ sk: s.id, key: 'ordeal' + s.id, icon: def.icon, name: def.name, rc: G.ui.R(def.rarity), cat, desc: `${G.abilities.saysOf(def)}<br><small>試練：囲いの中の敵を${T}秒以内に全て倒すとこのスキルを入手${own ? '・習得済み：入手で Lv+1' : ''}</small>`, action: '選ぶ' });
    if (I.hit('interact')) confirm(s);
  };
  function confirm(s) {
    const st = SH.st, def = G.SKILL_BY_ID[s.id], GM = G.game;
    if (!st || st.phase !== 'idle' || GM.state !== 'playing') return;
    G.ui.showInteract(null);
    const N = foeCount(st);
    GM.modal('試練の祠', `${def.icon} <b>${def.name}</b>（${RN(def.rarity)}）<br>帳が閉じて敵の波が3回来ます。<b>${st.left}秒</b>以内に全て倒すと刻石を入手、失敗するとこのスキルは入手できません。`, [
      { icon: '🔔', label: '試練を受ける', sub: `敵 ${N}体`, onPick: () => SH.request(s.i) },
      { icon: '✋', label: 'キャンセル', onPick: () => {} },
    ]);
  }
  function confirmClaim(s) {
    const st = SH.st, def = G.SKILL_BY_ID[s.id], GM = G.game;
    if (!st || st.phase !== 'won' || GM.state !== 'playing') return;
    G.ui.showInteract(null);
    GM.modal('試練の祠', `${def.icon} <b>${def.name}</b>（${RN(def.rarity)}）<br>選べるのは1人1つ。選び直しはできません。`, [
      { icon: def.icon, label: 'この刻石を選ぶ', sub: '仲間が先に選んだ場合は選べない', onPick: () => SH.claim(s.i) },
      { icon: '✋', label: 'キャンセル', onPick: () => {} },
    ]);
  }
  // one of the stones left, asked for (a guest asks the host) and given (the host / solo: to one who has none, a stone nobody has)
  SH.claim = function (i) {
    const st = SH.st; if (!st || (st.phase !== 'won' && st.phase !== 'done') || (st.offers && maxed(st.offers[i]))) return;
    if (SH.role() === 'guest') { if (SH.net) SH.net({ t: 'osc', a: st.n, i }); return; }
    grant(st, i, SH.me());
  };
  SH.askClaim = function (m, from) { const st = SH.st; if (!st || m.a !== st.n || SH.role() !== 'host') return; grant(st, m.i | 0, from); };
  function grant(st, i, by) {
    if ((st.phase !== 'won' && st.phase !== 'done') || !st.as || !st.offers || st.as[by] || !st.offers[i] || (st.dust && st.dust[i])) return;
    if (Object.values(st.as).includes(st.offers[i])) return;
    // (one who took a stone here, gone and come back in under a new place in the room: not a second one)
    if (st.took && Object.values(st.took).includes(SH.keyOf(by))) return;
    st.as = Object.assign({}, st.as, { [by]: st.offers[i] });
    const GM = G.game; if (GM.run && by === SH.me() && st.phase === 'won') GM.run.ordeal = { a: st.n, s: 'won', k: st.offers[i], o: st.offers.slice() };
    placeWon(st);
    sync(st);
  }
  // the stones of a trial won, as they stand now (again whenever one more is chosen): each player's own out of the stand - yours to
  // take, the others' seen faint with their name; the ones nobody has yet stand up again, to be chosen; once everyone has one the
  // rest go to dust
  function placeWon(st) {
    const as = st.as || {}, n = st.offers.length, me = SH.me(), took = st.took || {};
    st.placed = st.placed || {};
    st.dust = st.dust || {};
    // (one who chose and went without taking it: its stone back on the stand)
    for (const pid of Object.keys(st.placed)) if (as[pid] === undefined) release(st, pid);
    for (const [pid, id] of Object.entries(as)) {
      if (st.placed[pid]) continue;
      st.placed[pid] = id;
      const i = Math.max(0, st.offers.indexOf(id)), p = slotPos(st, i, n), mine = String(pid) === String(me);
      const s0 = st.stones.find((s) => s.i === i), stood = !!(s0 && s0.back && !s0.gone);
      if (s0) s0.hide = true;
      // (taken already, before this screen saw it: nothing to put out)
      if (took[pid]) { if (mine && st.phase === 'won') st.phase = 'done'; continue; }
      const t = G.SkillStone.place(id, p, { shrine: true, yaw: st.yaw, src: 'shrine', ghost: !mine, owner: +pid, name: SH.nameOf(+pid), col: SH.colOf(+pid) });
      if (t) { if (!stood && !st.quiet) { t.rise = 1; t.lean.position.y = -0.5; } if (mine) { t.onTaken = () => taken(st); st.mine = t; } }
    }
    // (the host's word on who is here, on a guest: the same judgement on every screen)
    const ids = st.hids || SH.ids(), open = !ids.every((id) => as[id]);
    for (const s of st.stones) {
      if (s.gone || s.hide) continue;
      if (st.dust[s.i] || !open) { st.dust[s.i] = 1; if (s.back && !st.quiet) s.crumble = true; else s.hide = true; continue; }
      s.back = true; s.sink = 0;
    }
  }
  // a stone chosen and never taken, its chooser gone: it stands up out of the stand again (to dust at once if everyone left has one)
  function release(st, pid) {
    const id = st.placed[pid]; delete st.placed[pid];
    try { G.SkillStone.unghost(+pid, id); } catch (e) { console.warn(e); }
    const i = st.offers.indexOf(id), s = st.stones.find((q) => q.i === i);
    if (!s || s.crumble || st.dust[i]) return;
    if (s.gone) { st.dyn.add(s.g); s.gone = false; }
    s.hide = false; s.back = true; s.sink = 0; s.y = 0.5; s.g.visible = true; s.g.position.y = s.p.y - 0.035 - s.y;
  }
  // the host: one gone from the room (sync.js K.onLeave). A stone it chose and did not take goes back; whether the rest go to dust is
  // judged again by those left
  SH.left = function (id) {
    const st = SH.st; if (!st || SH.role() !== 'host' || (st.phase !== 'won' && st.phase !== 'done') || !st.as || !st.offers) return;
    if (st.as[id] !== undefined && !(st.took && st.took[id])) { const as = Object.assign({}, st.as); delete as[id]; st.as = as; }
    placeWon(st);
    sync(st);
  };
  // the host: one who took its stone ('ost')
  SH.took = function (id, a) {
    const st = SH.st; if (!st || a !== st.n || SH.role() !== 'host') return;
    st.took = Object.assign({}, st.took, { [id]: SH.keyOf(id) });
  };
  SH.request = function (i) {
    const st = SH.st; if (!st || st.phase !== 'idle' || (st.offers && maxed(st.offers[i]))) return;
    if (SH.role() === 'guest') { if (SH.net) SH.net({ t: 'osp', a: st.n, i }); return; }
    SH.begin(i, SH.me());
  };
  const foeCount = (st) => Math.round(SH.FOES(G.Run.cap(st.n)) * SH.foeMul());

  // ------------------------------------------------ the trial (the host / solo runs it; the others follow what they are told)
  SH.begin = function (i, by) {
    const st = SH.st; if (!st || st.phase !== 'idle' || !st.offers || !st.offers[i]) return;
    st.pick = i; st.by = by;
    const N = foeCount(st), w = SH.WAVES;
    const a = Math.max(1, Math.round(N * w[0])), b = Math.max(1, Math.round(N * w[1]));
    st.plan = [a, b, Math.max(1, N - a - b)];
    st.rng = new G.RNG((G.game.seed ^ U.hashStr('ordealfoes' + st.n)) >>> 0);
    const GM = G.game; if (GM.run) GM.run.ordeal = { a: st.n, s: 'fight', k: st.offers[i], o: st.offers.slice() };
    enter(st, 'call');
    sync(st);
  };
  // the veil up (once): its walls alive, its sheets rising out of the floor, a breath of smoke along its foot. A player outside it is
  // told it can be walked through (and that nothing reaches through it)
  function raise(st) {
    const f = st.fence; if (!f || f.up) return;
    f.want = 1; fenceWalls(st, true);
    // (seen from the very frame its walls stand - no unseen wall to walk into while it fades up: it starts a third of the way in)
    setFence(st, Math.max(f.k, 0.35)); veilMat().uniforms.uK.value = ss(0, 1, f.k);
    if (G.sfx.ordeal) G.sfx.ordeal('veil', st.spot.C);
    for (const r of f.runs) for (const q of r.pts) if (Math.random() < 0.18) G.fx.smoke(V(q.x, q.f + 0.15, q.z), 1, 0.5, 0x8a7458, 0.4, 0.8);
    if (!st.inMe) G.ui.toastSmall('🔔 帳の外 — 外からの攻撃は無効・外から入れる');
  }
  // a phase entered (on every screen)
  // (st.quiet: come into the area after it was over - put as it stands, no bell, no banner, no veil)
  function enter(st, ph) {
    if (st.phase === ph) return;
    const prev = st.phase; st.phase = ph; st.t = 0;
    const GM = G.game, P = G.player, me = SH.me(), quiet = !!st.quiet;
    if (ph === 'call') {
      toll(st, 1);
      showStones(st);
      // (the stones go into the stand: the chosen one to be won; solo, the others crack to dust)
      for (const s of st.stones) { s.sink = 1; if (SH.ids().length <= 1 && s.i !== st.pick) s.crumble = true; }
      // (the veil rises at once, with the bell: the one who chose has no moment to step out of it)
      raise(st);
      const def = G.SKILL_BY_ID[st.offers[st.pick]];
      G.ui.banner('試練の祠', '— 鐘が鳴った。帳の内の魔物を全て倒せ —');
      if (st.by !== me && SH.role() !== 'solo') G.ui.toast(`🔔 ${SH.nameOf(st.by)} が試練を始めた（${def ? def.icon + ' ' + def.name : ''}）— 帳は外から入れる`, 'warn');
      if (G.sfx.ordeal) G.sfx.ordeal('call', st.spot.S);
    } else if (ph === 'fight') {
      raise(st); toll(st, 0.6);
      st.wave = 0; st.waveT = 0;
    } else if (ph === 'won') {
      if (!quiet) { toll(st, 1.2); setTimeout(() => toll(st, 0.8), 900); }
      st.fence.want = 0; fenceWalls(st, false);
      for (const s of st.flames) { s.lit = true; }
      // (the chooser's stone rises out of the stand - seen faint by the others, with the name; the rest stand up again for the
      // others to choose from: placeWon)
      const as = st.as || {};
      placeWon(st);
      if (quiet) { if (!as[me] && st.phase === 'won') G.ui.toastSmall('🔔 試練の祠：台に残った刻石から1つ選べる'); }
      else if (!st.resumeWon) {
        G.ui.banner('試練を越えた', as[me] ? '— 台の刻石を手に取れ —' : '— 台に残った刻石から1つ選べ —');
        if (G.sfx.ordeal) G.sfx.ordeal('win', st.spot.S);
        if (!as[me]) G.ui.toast('🔔 台に残った刻石から1つ選べる — 早い者勝ち', 'good');
      }
      const GM2 = G.game; if (GM2.run && SH.role() !== 'guest' && as[me]) GM2.run.ordeal = { a: st.n, s: 'won', k: as[me], o: st.offers.slice() };
    } else if (ph === 'lost') {
      st.fence.want = 0; fenceWalls(st, false);
      for (const s of st.stones) { if (quiet) s.hide = true; else s.crumble = true; }
      dark(st, quiet);
      if (!quiet) G.ui.banner('試練に敗れた', '— 祠の灯は消えた —');
      if (G.sfx.ordeal && !quiet) G.sfx.ordeal('fail', st.spot.S);
      if (GM.run && SH.role() !== 'guest') GM.run.ordeal = { a: st.n, s: 'lost' };
    }
    void prev;
  }
  function taken(st) {
    const GM = G.game;
    if (GM.run && SH.role() !== 'guest') GM.run.ordeal = { a: st.n, s: 'taken' };
    if (SH.role() === 'host') SH.took(SH.me(), st.n);
    st.mine = null;
    if (st.phase === 'won') { st.phase = 'done'; }
  }
  // the candles going out (one after another; at once when it is only being shown spent)
  function dark(st, now) {
    st.flames.forEach((s, i) => { if (now) { s.lit = false; s.flame = 0; } else { s.outAt = 0.15 + i * 0.11; } });
    st.dark = true;
  }
  function toll(st, k) {
    const b = st.bell; if (b) { b.sw = Math.max(b.sw, 0.4 * k); b.ph = 0; }
    if (G.sfx.ordeal) G.sfx.ordeal('bell', st.spot.S, k); else if (G.sfx.bell) G.sfx.bell();
  }

  // the host's (solo's) running of the fight
  function hostFight(st, dt) {
    const GM = G.game;
    st.left = Math.max(0, st.left - dt);
    st.waveT += dt;
    st.foes = st.foes.filter((e) => e.alive && !e.dying);
    // (the next wave: the first a moment after the fence is up; the next when this one is down, or after a while)
    if (st.wave < st.plan.length && ((st.wave === 0 && st.t > 0.7) || (st.wave > 0 && (st.foes.length === 0 || st.waveT > SH.WAVE_GAP)))) spawnWave(st);
    // (counted after the wave that may have just come in: the last wave in, the trial is not won before it is fought)
    const alive = st.foes.length;
    const unspawned = st.plan.slice(st.wave).reduce((a, b) => a + b, 0);
    st.alive = alive + unspawned;
    if (st.wave >= st.plan.length && alive === 0) {
      // won: the chooser gets the one chosen; the others choose from the rest themselves, first come first served (SH.claim). They
      // used to be handed one each by the order of the players
      // (the chooser gone from the room meanwhile: no one's yet - all of them stand up for those here)
      st.as = SH.ids().some((id) => String(id) === String(st.by)) ? { [st.by]: st.offers[st.pick] } : {};
      enter(st, 'won'); sync(st);
      return;
    }
    if (st.left <= 0) {
      for (const e of st.foes) if (e.alive) { G.fx.smoke(e.centerPos(), 8, 1.1, 0x1a1412, 1, 1); e.noReward = true; e.alive = false; e.dying = false; if (e.remove) e.remove(); }
      st.foes.length = 0;
      enter(st, 'lost'); sync(st);
      return;
    }
    st.syncT = (st.syncT || 0) + dt; if (st.syncT > 2) { st.syncT = 0; sync(st); }
    void GM;
  }
  function spawnWave(st) {
    const GM = G.game, w = st.w, n = st.plan[st.wave], last = st.wave === st.plan.length - 1;
    st.wave++; st.waveT = 0;
    const pts = spawnPoints(st, n), pool = GM.enemyPool(st.n);
    const r0 = GM.arng; GM.arng = st.rng;
    try {
      pts.forEach((p, k) => {
        const def = st.rng.weighted(pool, (q) => q[1])[0];
        const i0 = G.enemies.list.length;
        const e = GM.spawnEnemy({ at: p, def, elite: last && k === 0 });
        if (!e) return;
        // (it and any that came with it, as a pack's second does (fieldfoes.js): all the shrine's, out of the area's count, gone if it is lost)
        for (const o of G.enemies.list.slice(i0)) {
          if (!o.alive || o.ally || o.custom || st.foes.includes(o)) continue;
          o.ordeal = true; o.ignoreCount = true; o.aware = true;
          st.foes.push(o);
        }
        // (each comes up out of the ground: a breath of dust where it stands)
        G.fx.dust(p.clone().add(V(0, 0.05, 0)), V(0, 1, 0), 0x5a5046, 6);
      });
    } finally { GM.arng = r0; }
    if (st.wave > 1) { toll(st, 0.45); G.ui.toastSmall(`🔔 第${st.wave}波 — ${st.wave === st.plan.length ? '最後の波' : '次の波'}が現れた`); }
    void w;
    sync(st);
  }
  function spawnPoints(st, n) {
    const w = st.w, { C, FH } = st.spot, r = st.rng, out = [], P = G.player;
    const players = [P.pos].concat(SH.others());
    // (on ground one gets to from the middle with the veil up: a wall from floor to roof may cut the square in two, and one come out beyond it could
    // neither be got at nor come. Where that leaves too few places - a small square, on a bay over the melt - those right by the veil will do
    // too, and at the last the rest of the square)
    const c = w.navIdx(C.x, C.z), way = c >= 0 && !w.nb[c] ? w.reach(c) : null;
    for (const [on, pen] of way ? [[way, 0.4], [way, 1.5], [null, 0.4]] : [[null, 0.4]]) for (let g = 0; g < 500 && out.length < n; g++) {
      const a = r.next() * Math.PI * 2, d = 3 + r.next() * (Math.min(FH, SH.SPREAD) - 4), x = C.x + Math.cos(a) * d, z = C.z + Math.sin(a) * d;
      if (Math.abs(x - C.x) > FH - 1 || Math.abs(z - C.z) > FH - 1) continue;
      const i = w.navIdx(x, z); if (!cellOk(w, i) || (on && !on[i]) || cellKind(w, x, z, C.y) !== 0 || Math.abs(w.nf[i] - C.y) > 1.5 || w.npen[i] > pen) continue;
      const p = V(x, w.nf[i], z);
      if (!w.boxFree(x - 0.35, p.y + 0.6, z - 0.35, x + 0.35, p.y + 1.7, z + 0.35)) continue; // (the cell's middle is open, this corner of it may not be)
      if (players.some((q) => Math.hypot(q.x - x, q.z - z) < 3.5)) continue;
      if (out.some((q) => q.distanceTo(p) < 1.6)) continue;
      if (inShrine(st, x, z)) continue;
      out.push(p);
    }
    return out;
  }
  SH._points = spawnPoints;
  function inShrine(st, x, z) {
    const { S, F, R } = st.spot, dx = x - S.x, dz = z - S.z, u = dx * R.x + dz * R.z, v = dx * F.x + dz * F.z;
    return u > FOOT.u0 - 0.5 && u < FOOT.u1 + 0.5 && v > FOOT.v0 - 0.5 && v < FOOT.v1 + 0.5;
  }

  const GM0 = G.game, ocs = GM0.onChildSpawn;
  GM0.onChildSpawn = function (parent, child) {
    if (parent && parent.ordeal && child) { child.ordeal = true; child.ignoreCount = true; const st = SH.st; if (st && st.phase === 'fight' && !child._rep) st.foes.push(child); }
    return ocs.apply(this, arguments);
  };
  if (G.MidSave && G.MidSave.snapshot) {
    const snap0 = G.MidSave.snapshot;
    G.MidSave.snapshot = function () {
      const hid = G.enemies.list.filter((e) => e.ordeal && e.alive);
      for (const e of hid) e.alive = false;
      try { return snap0.apply(this, arguments); } finally { for (const e of hid) e.alive = true; }
    };
  }

  // ------------------------------------------------ co-op: what the others are told, what a guest is told
  function snap(st) {
    const m = { t: 'oso', a: st.n, o: st.offers, s: st.phase, k: st.pick, by: st.by, tl: Math.round(st.left * 10) / 10, w: st.wave, al: st.alive, as: st.as };
    if (st.phase === 'won' || st.phase === 'done') { m.ids = SH.ids(); m.tk = Object.keys(st.took || {}).map(Number); m.du = Object.keys(st.dust || {}).map(Number); }
    return m;
  }
  function sync(st) { if (SH.net && SH.role() === 'host') { try { SH.net(snap(st)); } catch (e) { console.warn(e); } } }
  SH.snap = () => (SH.st && SH.st.w === G.world ? snap(SH.st) : null);
  // a guest: the host's word
  SH.apply = function (m) {
    const st = SH.st; if (!st || m.a !== st.n || SH.role() !== 'guest') return;
    // (heard before the area's first frame - one come in is told at once: the stones put out now would be swept with the last area's,
    // skillstone.js SS.tick. Kept for that frame)
    if (!st.ticked) { st.held = m; return; }
    if (m.o && !st.offers) { st.offers = m.o.slice(); }
    if (st.phase === 'idle' && st.offers && !st.stones.length) showStones(st);
    st.pick = m.k; st.by = m.by; st.left = m.tl; st.wave = m.w; st.alive = m.al; if (m.as) st.as = m.as;
    if (m.ids) st.hids = m.ids;
    if (m.tk) { st.took = {}; for (const p of m.tk) st.took[p] = 1; }
    if (m.du) { st.dust = st.dust || {}; for (const i of m.du) st.dust[i] = 1; }
    // (the host done - its own stone taken - is won for the rest; spent is lost, seen from outside)
    const ms = m.s === 'done' ? 'won' : m.s === 'spent' ? 'lost' : m.s;
    // (one who has taken its stone is done here while the host still says won - the others are choosing: not won again)
    if (ms !== st.phase && !(ms === 'won' && st.phase === 'done')) {
      // (come in after it was over: as it stands, quietly)
      if ((ms === 'won' || ms === 'lost') && st.phase === 'idle') { st.quiet = true; try { enter(st, ms); } finally { st.quiet = false; } }
      else {
        if (ms === 'fight' && st.phase === 'idle') enter(st, 'call');
        if ((ms === 'won' || ms === 'lost') && st.phase === 'call') enter(st, 'fight');
        enter(st, ms);
      }
    }
    // (a stone chosen since: out of the stand for the one who chose it)
    if ((st.phase === 'won' || st.phase === 'done') && st.as && st.offers) placeWon(st);
  };
  // the host: a guest's choice
  SH.ask = function (m, from) { const st = SH.st; if (!st || m.a !== st.n || SH.role() !== 'host' || st.phase !== 'idle') return; SH.begin(m.i, from); };

  // ------------------------------------------------ every frame (skillstone.js SS.tick)
  let hud = null;
  const hideHud = () => { if (hud && hud.style.display !== 'none') hud.style.display = 'none'; }; // (written only when it changes, not every frame)
  SH.tick = function (dt) {
    const st = SH.st, GM = G.game;
    if (!st || st.w !== G.world) { hideHud(); return; }
    if (!st.ticked) { st.ticked = true; if (st.held) { const m = st.held; st.held = null; SH.apply(m); } }
    st.t += dt;
    // (a guest asks for what the host has: the stand's skills, where the trial is)
    if (SH.role() === 'guest' && !st.offers && !st.asked) { st.asked = true; if (SH.net) SH.net({ t: 'osq', a: st.n }); }
    if (st.phase === 'idle' && st.offers) showStones(st);
    if (!st.seen && st.phase === 'idle' && GM.state === 'playing') { st.seen = true; setTimeout(() => { if (SH.st === st && st.phase === 'idle') G.ui.toast('🔔 このエリアに試練の祠あり — 琥珀の煙の柱の下・羅針盤の 🔔', 'good'); }, 2600); }
    // (a run resumed in the middle of this area: what it remembers, put back after the area was built)
    if (GM.run && GM.run.ordeal !== st._rec && st.phase === 'idle') remembered(st);
    if (st.resumeWon && !st.mine && st.phase === 'won' && !st._rw) { st._rw = true; st.phase = 'resume'; enter(st, 'won'); }
    // the phases
    if (st.phase === 'call' && st.t >= SH.CALL && SH.role() !== 'guest') { enter(st, 'fight'); sync(st); }
    if (st.phase === 'fight') { if (SH.role() !== 'guest') hostFight(st, dt); else st.left = Math.max(0, st.left - dt); }
    // the veil rising or going down
    const f = st.fence;
    if (f && f.k !== f.want) {
      const sp = f.want > f.k ? 1 / 1.0 : 1 / 1.4, k = f.want > f.k ? Math.min(f.want, f.k + dt * sp) : Math.max(f.want, f.k - dt * sp);
      setFence(st, k);
    }
    veilTick(st, dt);
    // the stones: into the stand, out of it, to dust
    for (const s of st.stones) {
      if (s.gone) continue;
      if (s.crumble && st.t > 0.25) {
        s.gone = true; const p = s.g.position.clone().add(V(0, 0.22, 0));
        G.fx.dust(p, V(0, 1, 0), 0x6a6258, 10);
        if (G.fx.debris && st.w.mats.rock) G.fx.debris(p, st.w.mats.rock, 5, 0.05, 1.6);
        st.dyn.remove(s.g);
        if (G.sfx.stone) G.sfx.stone('crumble', p);
        continue;
      }
      if (s.hide) { st.dyn.remove(s.g); s.gone = true; continue; }
      if (s.sink) { s.y = Math.min(0.5, s.y + dt * 0.45); s.g.position.y = s.p.y - 0.035 - s.y; if (s.y >= 0.5) s.g.visible = false; }
      else if (s.back && s.y > 0) { s.g.visible = true; s.y = Math.max(0, s.y - dt * 0.45); s.g.position.y = s.p.y - 0.035 - s.y; }
    }
    // the won stones rising out of the stand
    for (const t of G.SkillStone.list.concat(G.SkillStone.ghosts)) if (t.rise && t.shrine) { t.rise = Math.max(0, t.rise - dt / 1.4); t.lean.position.y = -0.5 * ss(0, 1, t.rise); if (!t.rise) t.rise = 0; }
    // the candles and the lights
    lights(st, dt);
    // the bell swinging
    const b = st.bell;
    if (b && b.sw > 0.001) { b.ph += dt * 5.2; b.sw *= Math.exp(-dt * 0.9); b.hang.rotation.x = Math.sin(b.ph) * b.sw; }
    // the censer's smoke, rising far (what is seen of it from away)
    if (st.phase !== 'spent' && st.phase !== 'lost' && !st.dark && st.censer) {
      st.smk = (st.smk || 0) + dt * 3.2;
      const cam = G.camera, d2 = cam ? cam.position.distanceToSquared(st.censer) : 0;
      while (st.smk >= 1) { st.smk -= 1; if (d2 < 120 * 120) G.fx.norm.spawn(st.censer.x + (Math.random() - 0.5) * 0.08, st.censer.y, st.censer.z + (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.06, 0.75 + Math.random() * 0.25, (Math.random() - 0.5) * 0.06, 10, 0.18, 2.4, 0.5, 0.47, 0.44, 0.26, -0.02, 0.05); }
    }
    // the column over it: up while the shrine waits and while it is fought for, brighter as the candles burn up; gone when it is spent
    if (st.beacon) {
      const on = !st.dark && st.phase !== 'spent' && st.phase !== 'lost' && st.phase !== 'done';
      const want = !on ? 0 : st.phase === 'call' || st.phase === 'fight' ? 1.25 : st.phase === 'won' ? 1.1 : 1;
      st.bk = (st.bk === undefined ? want : st.bk) + (want - (st.bk === undefined ? want : st.bk)) * Math.min(1, dt * 1.5);
      const u = beaconMat().uniforms; u.uT.value = st.vt; u.uA.value = st.bk;
      const fg = G.scene && G.scene.fog; if (fg) { u.uFogC.value.copy(fg.color); u.uFogD.value = fg.isFogExp2 ? fg.density : 0; }
      st.beacon.visible = st.bk > 0.01;
    }
    hudTick(st);
  };
  // the veil every frame: its look (time, rising, seen from inside, the fog), who is inside it, and what got where it may not be
  function veilTick(st, dt) {
    const f = st.fence; if (!f) return;
    st.vt += dt;
    const w = st.w, P = G.player, u = veilMat().uniforms;
    if (f.mesh.visible) {
      u.uT.value = st.vt; u.uK.value = ss(0, 1, f.k);
      const cam = G.camera; u.uIn.value = cam && inSq(st, cam.position.x, cam.position.z, 0) ? 1 : 0;
      const fg = G.scene && G.scene.fog; if (fg) { u.uFogC.value.copy(fg.color); u.uFogD.value = fg.isFogExp2 ? fg.density : 0; }
    }
    wrapFx();
    if (!f.up) { w.veilPass = false; st._pOut = undefined; return; }
    if (P && !P.dead) {
      // (walked in: a ring where they went through, a breath of it heard; inside once clear of the wall, and from then on held)
      const inNow = inSq(st, P.pos.x, P.pos.z, 0);
      if (!st.inMe && inNow && st._pOut) { const q = onLine(st, P.pos); if (SH.ripple(V(q.x, P.pos.y + 1.1, q.z), 2) && G.sfx.ordeal) G.sfx.ordeal('veilPass', P.pos); }
      st._pOut = !inNow;
      if (!st.inMe && inSq(st, P.pos.x, P.pos.z, SH.IN_M)) st.inMe = true;
      // (inside, and found past the wall all the same - a blink, a shove the walls missed: set back inside, where there is floor to
      // stand on there; where the square's edge is a drop the veil has no wall, and the drop may be taken, as it always could)
      if (st.inMe && !inSq(st, P.pos.x, P.pos.z, 0.25)) {
        const { C, FH } = st.spot, to = { x: P.pos.x, z: P.pos.z }, lim = FH - SH.IN_M;
        for (const ax of ['x', 'z']) { const c = ax === 'x' ? C.x : C.z, d = to[ax] - c; if (Math.abs(d) > lim) to[ax] = c + Math.sign(d) * lim; }
        const i = w.navIdx(to.x, to.z), fl = i >= 0 ? w.nf[i] : -100;
        if (fl > P.pos.y - 3 && fl < P.pos.y + 1.2 && inSq(st, P.pos.x, P.pos.z, -2.5)) {
          if (Math.abs(P.pos.x - to.x) > 1e-6) P.vel.x = 0; if (Math.abs(P.pos.z - to.z) > 1e-6) P.vel.z = 0;
          P.pos.x = to.x; P.pos.z = to.z;
        } else st.inMe = false;
      }
    }
    w.veilPass = !st.inMe;
    // (the others, walking in: their ring on this screen too)
    const seen = st._oOut || (st._oOut = new WeakMap());
    for (const p of SH.others()) { const o = !inSq(st, p.x, p.z, 0); if (!o && seen.get(p) === true) { const q = onLine(st, p); SH.ripple(V(q.x, p.y + 1.1, q.z), 2); } seen.set(p, o); }
    // (the trial's foes: held inside - a throw the walls missed sets them back within it; a guest's are the host's)
    if (SH.role() !== 'guest') for (const e of st.foes) {
      if (!e.alive || e.dying || inSq(st, e.pos.x, e.pos.z, 0.1) || !inSq(st, e.pos.x, e.pos.z, -3)) continue;
      const { C, FH } = st.spot, lim = FH - (e.radius || 0.5) - 0.2;
      for (const ax of ['x', 'z']) { const c = ax === 'x' ? C.x : C.z, d = e.pos[ax] - c; if (Math.abs(d) > lim) { e.pos[ax] = c + Math.sign(d) * lim; if (e.vel) e.vel[ax] = 0; } }
    }
  }
  // what strikes the veil: the marks a shot or a blast leaves on a wall (a hole, sparks, dust) are a ring on it instead, and a soft
  // dull sound. Put round the game's own drawing of them (fx.js, weapons.js, combat.js draw them where the shot stopped)
  // (SH.hitters: other veils of the same kind - the lift chamber's, arrival.js - each (p) => true when it took the hit at p)
  let wrapped = false;
  SH.hitters = [];
  function hitVeil(p) { if (SH.ripple(p) && G.sfx.ordeal) G.sfx.ordeal('veilHit', p); }
  const onAny = (p) => { if (!p) return false; if (SH.onVeil(p, 0.3)) { hitVeil(p); return true; } for (const h of SH.hitters) if (h(p)) return true; return false; };
  function wrapFx() {
    if (wrapped || !G.fx || !G.sfx) return;
    wrapped = true;
    const dec = G.fx.decal;
    if (dec) G.fx.decal = function (p) { if (onAny(p)) return null; return dec.apply(this, arguments); };
    for (const k of ['sparks', 'dust']) {
      const f0 = G.fx[k]; if (!f0) continue;
      G.fx[k] = function (p) { if (onAny(p)) return null; return f0.apply(this, arguments); };
    }
    const imp = G.sfx.impact;
    if (imp) G.sfx.impact = function (p, surf) { if (surf === 'veil') return; return imp.apply(this, arguments); };
  }
  SH.wrapFx = wrapFx;
  function lights(st, dt) {
    const fight = st.phase === 'call' || st.phase === 'fight', won = st.phase === 'won' || st.phase === 'done', blue = st.w.blue && G.Blue && G.Blue.light;
    const col = (c) => (blue ? G.Blue.light(c) : c);
    for (const s of st.flames) {
      if (s.outAt !== undefined) { s.outAt -= dt; if (s.outAt <= 0 && s.lit) { s.lit = false; G.fx.smoke(s.pos.clone(), 2, 0.3, 0x3a3632, 0.6, 1.4); } }
      const want = !s.lit ? 0 : fight ? s.f0 * 2.1 : won ? s.f0 * 1.8 + 0.08 : s.f0;
      s.flame += (want - s.flame) * Math.min(1, dt * (want > s.flame ? 5 : 3));
      if (s.flame < 0.02 && want === 0) s.flame = 0;
    }
    const L = st.lamp, L2 = st.lamp2;
    const want = st.dark ? 0 : fight ? 4.6 : won ? 6.5 : 3.2, want2 = st.dark ? 0 : fight ? 3.4 : won ? 4.5 : 2.0;
    L.intensity += (want - L.intensity) * Math.min(1, dt * 2.5); L2.intensity += (want2 - L2.intensity) * Math.min(1, dt * 2.5);
    const c = fight ? '#d0502a' : won ? '#e8b870' : '#d8a060';
    if (L._c !== c) { L._c = c; L.color = col(c); L2.color = col(fight ? '#b84020' : won ? '#d8a868' : '#b88048'); }
    L.steady = won; L2.steady = won;
    if (L.intensity < 0.02 && st.dark) L.intensity = L2.intensity = 0;
  }

  // ------------------------------------------------ the panel of the trial (the time, the wave, the foes left)
  function hudTick(st) {
    const on = st.phase === 'call' || st.phase === 'fight';
    if (!on) { hideHud(); return; }
    if (!hud) { hud = document.createElement('div'); hud.id = 'ordeal-hud'; hud.innerHTML = '<div class="oh-h">🔔 試練の祠</div><div class="oh-t"></div><div class="oh-bar"><i></i></div><div class="oh-s"></div>'; (G.ui.el.hud || document.body).appendChild(hud); }
    if (hud.style.display) hud.style.display = '';
    const now = performance.now(); if (hud._t && now - hud._t < 90) return; hud._t = now;
    const T = SH.timeFor(st.n), left = st.phase === 'call' ? T : st.left, sec = Math.ceil(left);
    const tt = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    const sub = st.phase === 'call' ? `敵が来る — ${Math.max(0, SH.CALL + 0.7 - st.t).toFixed(1)}秒` : `第${Math.max(1, st.wave)}波 / ${st.waves || 3} ・ 残り <b>${st.alive}</b>体`;
    const el = hud.children;
    if (el[1].textContent !== tt) el[1].textContent = tt;
    el[2].firstChild.style.width = (clamp(left / T, 0, 1) * 100).toFixed(1) + '%';
    if (el[3]._h !== sub) { el[3].innerHTML = sub; el[3]._h = sub; }
    const hot = st.phase === 'fight' && left <= 10;
    hud.classList.toggle('hot', hot);
    if (hot && sec !== hud._sec) { hud._sec = sec; if (G.sfx.ordeal) G.sfx.ordeal('tick', null, sec); }
  }

  // (for warmup.js: the bell, the wax, the relief cut in the back wall, made once before the first shrine)
  SH.warmObj = function () {
    const g = new THREE.Group(), M = mats(G.world || { mats: {} }), B = bellGeo();
    if (!M.relief) M.relief = new THREE.MeshStandardMaterial({ map: reliefTex(), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3 });
    g.add(new THREE.Mesh(B.body, M.bronze), new THREE.Mesh(B.clap, M.wax), new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), M.relief), new THREE.Mesh(B.crown, M.rust));
    // (the veil and the column of smoke: their shaders made with the rest)
    const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0, 1, 0, 0], 3)); vg.setAttribute('aH', new THREE.Float32BufferAttribute([0, 1, 0], 1));
    const vm = new THREE.Mesh(vg, veilMat()); vm.frustumCulled = false; g.add(vm);
    const bm = new THREE.Mesh(beaconGeo(), beaconMat()); bm.frustumCulled = false; bm.scale.setScalar(0.05); g.add(bm);
    return g;
  };

  // ------------------------------------------------ the compass (ui.js): where it stands
  SH.compass = function () {
    const st = SH.st, out = [];
    if (st && st.w === G.world && st.phase !== 'spent' && st.phase !== 'lost' && st.phase !== 'done') out.push([st.spot.S.x, st.spot.S.z, st.phase === 'won' && st.mine ? '🪨' : '🔔']);
    // (a skill stone of yours on the floor, not on the shrine's stand)
    if (G.SkillStone) for (const t of G.SkillStone.list) if (!t.gone && !t.shrine) out.push([t.pos.x, t.pos.z, '🪨']);
    return out;
  };

  const css = document.createElement('style');
  css.textContent = `
  #ordeal-hud{position:fixed;left:50%;top:86px;transform:translateX(-50%);z-index:6;min-width:230px;padding:7px 18px 8px;text-align:center;pointer-events:none;font-family:'Noto Sans JP',sans-serif;
    background:linear-gradient(180deg,rgba(24,20,16,.92),rgba(12,10,8,.9));border:1px solid rgba(142,116,72,.75);border-radius:3px;box-shadow:0 0 0 1px #000,0 4px 14px rgba(0,0,0,.6)}
  #ordeal-hud .oh-h{font-size:12px;letter-spacing:.18em;color:#c8b48a}
  #ordeal-hud .oh-t{font:700 30px/1.1 'Noto Serif JP','Noto Sans JP',serif;color:#efdcb0;letter-spacing:.06em;text-shadow:0 1px 0 #000}
  #ordeal-hud .oh-bar{height:4px;margin:3px 0 4px;background:rgba(0,0,0,.6);border:1px solid rgba(142,116,72,.4)}
  #ordeal-hud .oh-bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#7a5a2a,#c89a50)}
  #ordeal-hud .oh-s{font-size:13px;color:#cdbf9f}
  #ordeal-hud .oh-s b{color:#f0dca8}
  #ordeal-hud.hot .oh-t{color:#ff9a6a;animation:ohHot .5s ease-in-out infinite alternate}
  #ordeal-hud.hot .oh-bar i{background:linear-gradient(90deg,#8a2a14,#d05a2a)}
  @keyframes ohHot{from{opacity:1}to{opacity:.6}}
  html.m #ordeal-hud{zoom:.75;top:64px}
  `;
  document.head.appendChild(css);
})();
