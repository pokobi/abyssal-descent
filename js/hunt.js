'use strict';
// The elite hunt (精鋭狩り, areas.js AR.TYPES elite): no waves and no lesser foes. Those that were once the guardians of the halls, called
// 強敵 in every text now (the word 守護者 is kept for a field's own guardian; the codex lists them apart, codex.js) - one, two or three by the run's segment (H.count),
// each on open flat ground anywhere on the field (drawn by the area: H.spots), apart from the others and not where you come in.
// The compass shows each by a crown (ui.js); its bar stands over it, framed in gold (css .ebar.hunt).
//  - Which: drawn (seeded by the area) from the guardians of the segment's tier that fight on open ground (H.OK), never one met in an
//    earlier hunt of the run nor one drawn for a hall of the run, while there are others.
//  - Size: a big body at half its size (H.SIZE), a small one as it is; its reach, its warnings and its steps with it (H.shape).
//  - No duel, no ward to break first (its crystals, its lanterns): it is hurt from the first shot to the last. Its summons stay.
//  - Where it fights: it stands up on its own ground (H.spots: the floor at the ground's height round its middle, to H.R_CAP) as the area
//    begins, roars with the bell after the area's banner, and comes for you at once, going wherever that floor goes (never up or down
//    off it, never off the field). Far from you, or with a wall between, it begins no move: it runs to you by the way round (H.coming).
//  - Where each stands is shown all the time, on every screen: its shape through walls and from afar, a crown at the screen's edge.
//  - Whom it goes for: as any foe (enemies.js target, H.aim): a decoy, the mercenary, an ally that draws foes, one unseen it loses and
//    looks for where it saw them last. A hall's guardian goes on as it always has.
//  - Health: together H.SHARE of all an ordinary fight of the same area would bring (game.js GM.foeBudget), shared out evenly. Blows:
//    the guardian's own, by H.DMG for the segment's tier.
//  - Each one that falls pays every player: H.PAY by the run's segment for all of them together, shared out evenly. No chest.
(function () {
  const H = (G.Hunt = {});
  const U = G.U, V = U.V, BS = G.bosses;
  H.SHARE = 2.0;
  // (how many: one in a run's first segment, two in its second, three in its third - pokobi, 2026-12-19. Together they still carry H.SHARE)
  H.count = (n) => Math.min(3, G.Run.seg(n) + 1);
  // the coins of an area's all together, by the run's segment (what the chest they used to leave was worth - pokobi, 2026-12-25)
  H.PAY = [1200, 1700, 2500];
  H.payOf = (n) => H.PAY[Math.min(H.PAY.length - 1, G.Run.seg(n))] / Math.max(1, H.plan ? H.plan.list.length : H.count(n));
  // the guardians that fight here: those that need no hall of their own. Left out: the colossus (its cores make it unhurt until they
  // break), the serpent (it lives under the hall's floor), the brood mother (her nest on the hall's wall and her egg sacs), the
  // executioner (his charges are made to break on the hall's pillars)
  H.OK = ['houndlord', 'boneking', 'warlock', 'cerberus', 'madman', 'ossuary', 'hollowknight', 'lich', 'behemoth', 'weaver', 'warden', 'arbiter', 'minotaur', 'cinderpriest', 'ashdrake', 'oboro', 'foxfire', 'karakuri', 'stormimp'];
  // the size of each here, over its size in a hall (its height there, measured 2026-12-18: every big one is 5 m and over and is halved;
  // the small ones, 2.4 m and under, keep theirs)
  H.SIZE = { houndlord: 0.5, boneking: 0.5, warlock: 0.5, cerberus: 0.5, madman: 0.5, ossuary: 0.5, hollowknight: 0.5, lich: 0.5, behemoth: 0.5, weaver: 0.5, warden: 0.5, arbiter: 0.5, minotaur: 0.5, cinderpriest: 0.5, ashdrake: 0.5 };
  // how far a halved one reaches, over its reach in a hall: its body is halved, its blows less so (H.ATK), and it walks at the root of
  // that - at half reach a step back was out of nearly all it had (pokobi, 2026-12-21). What is measured on its own body keeps the body's
  H.ATK = 0.7;
  H.aOf = (id) => { const k = H.kOf(id); return k === 1 ? 1 : Math.max(k, H.ATK); };
  // the room over its floor it needs (m): a halved body's and a small one's own height, not a hall's
  H.ROOF = 4;
  H.kOf = (id) => (G.BOSS_BY_ID[id] && G.BOSS_BY_ID[id].small ? 1 : H.SIZE[id] || 1);
  // their blows here, by the segment's tier (the guardian's own blow x this). Measured 2026-12-18 (a bot that stands and shoots, areas
  // 3/8/13/18, normal and hard): at x1 the hunt cost 1.2 to 22 times the hurt of an ordinary fight of the area, about 5 in the middle;
  // at x0.45 about 2 in the middle (0.6 to 8: the bot does not step out of a warning)
  H.DMG = { grave: 0.45, gate: 0.45, halls: 0.45, ruin: 0.45 };
  H.dmgK = (n) => H.DMG[G.Run.segBase(n)] || 1;
  // its ground: the floor at the ground's height (as a hall's, y 0) joined to its middle, no further out than H.R_CAP; the middle at
  // least H.C_MIN from anything else; wanted H.A_WANT square metres of it, at the least H.A_MIN
  H.R_CAP = 15; H.C_MIN = 3; H.A_WANT = 450; H.A_MIN = 60;
  H.WAKE = 4; H.LEAVE = 28; H.ROAR = 1.4;
  // a move that runs on past this many seconds (one that heads for a point off its floor: it is held at the edge) is ended
  H.ACT_MAX = 9;

  // ---------------- health: a share of the area's budget ----------------
  // all the foes of an ordinary fight of area n together, in health (the waves' budget is in foes' weights: a weight is 100 health)
  H.total = function (n) {
    const GM = G.game, B = GM.foeBudget(n), L0 = G.Run.enemyLv(n);
    const perLv = (G.Nums.foeHp(L0 - 1) + G.Nums.foeHp(L0)) / 2; // (an ordinary foe comes at its level or one above)
    return B.budget * 100 * perLv * Math.max(0.3, 1 + G.Toll.stat('enemyHp')) * GM.areaMods.hp * GM.partyHp();
  };

  // ---------------- which ----------------
  const small = (id) => !!(G.BOSS_BY_ID[id] && G.BOSS_BY_ID[id].small);
  H.pick = function (n, k) {
    const R = G.Run, GM = G.game, run = GM.run || {}, met = new Set();
    const hm = run.huntMet && typeof run.huntMet === 'object' ? run.huntMet : {};
    for (const a in hm) if (+a !== n && Array.isArray(hm[a])) for (const id of hm[a]) met.add(id);
    try { for (let m = R.CYCLE; m <= R.areas(); m += R.CYCLE) for (const id of R.bossSetFor(m) || []) met.add(id); } catch (e) { /* the halls' draw: left out of it */ }
    const ok = (id) => H.OK.includes(id) && BS.has(id) && !!G.BOSS_BY_ID[id];
    let pool = R.bossPool(R.segBase(n)).filter(ok);
    if (pool.length < k) pool = H.OK.filter(ok);
    const rng = new G.RNG(((GM.seed || 1) ^ U.hashStr('hunt' + n)) >>> 0), out = [];
    while (out.length < k) {
      const left = pool.filter((id) => !out.includes(id)), fresh = left.filter((id) => !met.has(id)), from = fresh.length ? fresh : left;
      if (!from.length) break;
      // (the small guardians come about as often as in a hall's draw: runplan.js R.SMALL_SHARE)
      const ns = from.filter(small).length, nb = from.length - ns, ws = ns && nb ? R.SMALL_SHARE * nb / ((1 - R.SMALL_SHARE) * ns) : 1;
      let x = rng.next() * from.reduce((s, id) => s + (small(id) ? ws : 1), 0), pick = from[from.length - 1];
      for (const id of from) { x -= small(id) ? ws : 1; if (x <= 0) { pick = id; break; } }
      out.push(pick);
    }
    if (GM.run) { hm[n] = out.slice(); GM.run.huntMet = hm; }
    return out;
  };

  // ---------------- where ----------------
  // The columns of the floor you can walk to that stand at the ground's own height (the guardians stand on y 0, as in a hall) with room
  // over them; how far each is from the nearest that is not (in cells of a metre); then k middles, each with as much of that floor round
  // it as can be, away from the others and from where you come in. m: its ground (1) and a few metres round it (2), by cell.
  const cellOf = (w, x, z) => { const a = Math.floor(x) + (w.xo || 0), c = Math.floor(z) + (w.zo || 0); return a < 0 || c < 0 || a >= w.Wn || c >= w.Dn ? -1 : c * w.Wn + a; };
  // rng (the area's own draw): each middle is drawn from every ground about as wide as the widest there is (H.A_ANY of it), wherever
  // on the field it lies - not the widest and furthest alone, which was the same far end of a field every time. Without rng: the widest
  H.A_ANY = 0.5; H.MAIN = 0.5;
  // (less: how far from anything else its middle is and how much ground it has at the least, where the usual H.C_MIN and H.A_MIN find none)
  H.LESS = [[2.5, 45], [2, 35], [1.5, 20]];
  H.spots = function (w, k, start, rng, less) {
    const out = [], [cMin, aMin] = less || [H.C_MIN, H.A_MIN];
    if (!w || !w.nf) return out;
    const Wn = w.Wn, Dn = w.Dn, N = w.N, L = w.L || 1, M = Wn * Dn;
    const ok = (i) => !w.nb[i] && w.nf[i] > -50 && (!w.reachMask || w.reachMask[i]) && !(w.npen && w.npen[i] > 0.4);
    const g = new Uint8Array(M), d = new Float32Array(M);
    for (let l = 0; l < L; l++) for (let c = 0; c < M; c++) { const i = l * N + c; if (ok(i) && Math.abs(w.nf[i]) < 0.3 && (!w.nc || w.nc[i] - w.nf[i] > H.ROOF)) { g[c] = 1; d[c] = 1e9; } }
    // (the distance to the nearest column that is not: two passes)
    const S2 = Math.SQRT2;
    for (let z = 0; z < Dn; z++) for (let x = 0; x < Wn; x++) {
      const c = z * Wn + x; if (!d[c]) continue;
      let v = x === 0 || z === 0 || x === Wn - 1 || z === Dn - 1 ? 1 : d[c];
      if (x > 0) v = Math.min(v, d[c - 1] + 1); if (z > 0) v = Math.min(v, d[c - Wn] + 1);
      if (x > 0 && z > 0) v = Math.min(v, d[c - Wn - 1] + S2); if (x < Wn - 1 && z > 0) v = Math.min(v, d[c - Wn + 1] + S2);
      d[c] = v;
    }
    for (let z = Dn - 1; z >= 0; z--) for (let x = Wn - 1; x >= 0; x--) {
      const c = z * Wn + x; if (!d[c]) continue;
      let v = d[c];
      if (x < Wn - 1) v = Math.min(v, d[c + 1] + 1); if (z < Dn - 1) v = Math.min(v, d[c + Wn] + 1);
      if (x < Wn - 1 && z < Dn - 1) v = Math.min(v, d[c + Wn + 1] + S2); if (x > 0 && z < Dn - 1) v = Math.min(v, d[c + Wn - 1] + S2);
      d[c] = v;
    }
    const X = (c) => (c % Wn) - (w.xo || 0) + 0.5, Z = (c) => ((c / Wn) | 0) - (w.zo || 0) + 0.5;
    // (not where you come in, nor next to it)
    const ban = new Uint8Array(M);
    for (let c = 0; c < M; c++) if (g[c] && (Math.hypot(X(c) - start.x, Z(c) - start.z) < 10 || (G.Arrival && G.Arrival.near && G.Arrival.near(X(c), Z(c), 5)))) ban[c] = 1;
    const near0 = (c) => ban[c] === 1;
    const taken = new Uint8Array(M), seen = new Int32Array(M), Q = new Int32Array(M);
    let mark = 0;
    // (which joined piece of that floor each column is of, and how wide each piece is)
    const cp = new Int32Array(M), wide = [0];
    for (let c0 = 0; c0 < M; c0++) {
      if (!g[c0] || cp[c0]) continue;
      const id = wide.length; let h = 0, t = 0; Q[t++] = c0; cp[c0] = id;
      while (h < t) {
        const c = Q[h++], x = c % Wn;
        if (x > 0 && g[c - 1] && !cp[c - 1]) { cp[c - 1] = id; Q[t++] = c - 1; } if (x < Wn - 1 && g[c + 1] && !cp[c + 1]) { cp[c + 1] = id; Q[t++] = c + 1; }
        if (c >= Wn && g[c - Wn] && !cp[c - Wn]) { cp[c - Wn] = id; Q[t++] = c - Wn; } if (c + Wn < M && g[c + Wn] && !cp[c + Wn]) { cp[c + Wn] = id; Q[t++] = c + Wn; }
      }
      wide.push(t);
    }
    const most = wide.reduce((a, b) => Math.max(a, b), 0);
    // the floor joined to middle c0 within H.R_CAP of it and not taken: its cells
    const grow = (c0) => {
      mark++; let h = 0, t = 0; Q[t++] = c0; seen[c0] = mark;
      const x0 = X(c0), z0 = Z(c0), R2 = H.R_CAP * H.R_CAP;
      while (h < t) {
        const c = Q[h++], x = c % Wn, z = (c / Wn) | 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= Wn || nz >= Dn) continue;
          const n = nz * Wn + nx;
          if (seen[n] === mark || !g[n] || taken[n] || near0(n)) continue;
          const ex = X(n) - x0, ez = Z(n) - z0; if (ex * ex + ez * ez > R2) continue;
          seen[n] = mark; Q[t++] = n;
        }
      }
      return Q.slice(0, t);
    };
    const cand = [];
    for (let z = 0; z < Dn; z += 2) for (let x = 0; x < Wn; x += 2) { const c = z * Wn + x; if (d[c] >= cMin && !near0(c)) cand.push(c); }
    const mids = [[start.x, start.z]];
    for (let s = 0; s < k; s++) {
      let best = null, bs = -1, bc = null;
      const any = [], anyA = [];
      for (const c of cand) {
        if (taken[c]) continue;
        let sep = Infinity; for (const p of mids) sep = Math.min(sep, Math.hypot(X(c) - p[0], Z(c) - p[1]));
        const cells = grow(c), A = cells.length;
        if (A < aMin) continue;
        if (rng) { any.push(c); anyA.push(Math.min(A, H.A_WANT)); continue; }
        const sc = Math.min(A, H.A_WANT) + Math.min(d[c], 8) * 12 + Math.min(sep, 80) * 0.6;
        if (sc > bs) { bs = sc; best = c; bc = cells; }
      }
      if (rng && any.length) {
        // (on a wide piece of the floor while there is room on one: on a small one cut off from the rest it could never come to you)
        let ix = any.map((c, i) => i); const on = ix.filter((i) => wide[cp[any[i]]] >= most * H.MAIN); if (on.length) ix = on;
        const top = ix.reduce((a, i) => Math.max(a, anyA[i]), 0), from = ix.filter((i) => anyA[i] >= top * H.A_ANY).map((i) => any[i]);
        best = from[Math.floor(rng.next() * from.length)]; bc = grow(best);
      }
      if (best === null) break;
      // its ground (1) and a few metres round it (2); what is near it is no other's ground
      const m = new Uint8Array(M), cx = X(best), cz = Z(best);
      let R = 0;
      for (const c of bc) { m[c] = 1; R = Math.max(R, Math.hypot(X(c) - cx, Z(c) - cz)); }
      const G2 = Math.ceil(H.WAKE), F = 6;
      for (const c of bc) {
        const x = c % Wn, z = (c / Wn) | 0;
        for (let dz = -F; dz <= F; dz++) for (let dx = -F; dx <= F; dx++) {
          const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= Wn || nz >= Dn) continue;
          const n = nz * Wn + nx, dd = Math.hypot(dx, dz);
          if (dd <= F) taken[n] = 1;
          if (dd <= G2 && !m[n]) m[n] = 2;
        }
      }
      mids.push([cx, cz]);
      out.push({ x: cx, y: 0, z: cz, r: R, a: bc.length, m, g, d, cp });
    }
    return out;
  };
  // on the floor it may go on (the ground's height, joined or not)
  H.inside = (b, x, z) => { const hu = b && b.hu; if (!hu || !hu.g) return true; if (hu.as && hu.as.air && hu.as.k === 'dive' && b.act === hu.as.a) return true; if (hu.fy) return H.onLevel(hu.fy, x, z); const c = cellOf(G.world, x, z); return c >= 0 && hu.g[c] === 1; };

  // ---------------- the area ----------------
  H.plan = null;
  H.setup = function (n) {
    const GM = G.game, w = G.world, k = H.count(n);
    const O = GM.objective = { kind: 'elite', title: '精鋭狩り', icon: '👑', waves: [], wave: 1, total: k, spawned: 0, killed: 0, targets: k, placed: 0, down: 0, missed: 0 };
    const ids = H.pick(n, k);
    const start = w.spawn ? { x: w.spawn.x, z: w.spawn.z } : { x: G.player.pos.x, z: G.player.pos.z };
    const draw = (less) => H.spots(w, ids.length, start, new G.RNG(((GM.seed || 1) ^ U.hashStr('huntspot' + n)) >>> 0), less);
    let spots = draw();
    // (no ground broad enough for even one - a mine all galleries and pits: narrower will do. The area was clear as you came in, its foe never seen)
    for (const q of H.LESS) { if (spots.length) break; spots = draw(q); }
    O.missed = ids.length - spots.length;
    const share = H.SHARE / Math.max(1, spots.length);
    const plan = (H.plan = { w, n, done: false, list: spots.map((s, i) => ({ id: ids[i], s, i, hpK: share, frac: 1, down: false, awake: false, b: null })) });
    O.placed = O.targets = O.total = O.spawned = plan.list.length;
    // (the frenzy of a fight that drags on counts from the foes there are, game.js updateEnrage: these few stand for a whole fight's)
    { const B = GM.foeBudget(n); O.foes = Math.max(plan.list.length, Math.min(GM.FOE_MAX, Math.round(B.budget / B.avgW))); }
    const live = () => plan.list.filter((e) => !e.down);
    O.text = () => `強敵を倒せ <b>${O.down}/${O.targets}</b>`;
    O.sub = () => '';
    O.segs = () => plan.list.map((e) => (e.down ? { w: 1, k: 1 } : { w: 1, k: e.b ? U.clamp(1 - e.b.hp / Math.max(1, e.b.maxHp), 0, 0.99) : 1 - e.frac, cur: !!(e.b && e.b.hu && e.b.hu.awake) }));
    O.progress = () => O.down / Math.max(1, O.targets);
    // (a mid-area save, midsave.js: each one's health and whether it is up)
    O.save = () => plan.list.map((e) => [e.id, e.down ? 0 : e.b ? (e.b.dead ? 0 : +(e.b.hp / Math.max(1, e.b.maxHp)).toFixed(3)) : e.frac, (e.b ? e.b.hu && e.b.hu.awake : e.awake) ? 1 : 0]);
    O.load = (x) => {
      if (!Array.isArray(x)) return;
      x.forEach((s, i) => { const e = plan.list[i]; if (!e || !Array.isArray(s) || s[0] !== e.id) return; e.frac = U.clamp(+s[1] || 0, 0, 1); e.down = !(e.frac > 0); e.awake = !!s[2]; });
    };
  };
  // the guardians come into the area with its first frame of play (so every screen of a shared game has the area built first)
  function pump() {
    const q = H.plan, GM = G.game;
    if (!q) return;
    // (first of all: a plan carried out was kept past its area, and the whole world of it with it, till the next hunt)
    if (G.world !== q.w) { H.plan = null; return; }
    if (q.done) return;
    if (GM.stage !== 'elite' || GM.state !== 'playing' || GM.transitioning || !GM.run) return;
    q.done = true;
    // (a guest's copies come from the host)
    if (G.Duel && !G.Duel.authority) return;
    const w = q.w, ac = w.arenaCenter, nb = q.list.length;
    BS.list = []; BS.bigOwner = null;
    try {
      for (const e of q.list) {
        if (e.down) continue;
        BS._mbIdx = e.i; BS._mbN = nb; H.mk = e; w.arenaCenter = V(e.s.x, 0, e.s.z);
        let b = null;
        try { b = BS.start(e.id, q.n, w); } catch (err) { console.error(err); }
        if (!b) { e.down = true; continue; } // (it could not be made: the area does not wait for it)
        if (e.frac < 1) b.hp = Math.max(1, b.maxHp * e.frac);
        if (e.awake) b.hu.awake = true;
        b.mbI = e.i; BS.list[e.i] = b; e.b = b;
      }
    } finally { BS._mbIdx = 0; BS._mbN = 0; H.mk = null; w.arenaCenter = ac; }
    // (all up at once, coming for you: their roar now, the bell after the area's banner - cueTick)
    for (const b of BS.list) if (b && b.hu) { H.wake(b); b.hu.seen = V(G.player.pos.x, 0, G.player.pos.z); }
    if (BS.list.length === 1) BS.list = [];
    { const O = GM.objective; if (O && O.kind === 'elite') { O.placed = O.targets = O.total = nb; O.down = q.list.filter((e) => e.down).length; } }
    BS.active = BS.list.find((b) => b && !b._gone) || BS.active || null;
  }
  const tk0 = BS.tick;
  BS.tick = function () { pump(); cueTick(); const r = tk0.apply(this, arguments); notes(); return r; };
  // over its bar, a word or two of what the hall's bar would tell: its second form (and a flash as it comes), an opening to strike
  function notes() {
    for (const b of BS.list) {
      if (!b || !b.hu || b.dead) continue;
      const m = b.main || b.parts[0], el = m && m.bar && m.bar.el;
      if (!el) continue;
      let n = el.querySelector('.hn');
      if (!n) { n = document.createElement('div'); n.className = 'hn'; el.insertBefore(n, el.querySelector('.en')); }
      let txt = ''; try { txt = (b.phaseText && b.phaseText()) || ''; } catch (err) { txt = ''; }
      const ph = b.phase || 1, open = /隙|今だ/.test(txt) || !!(m.st && m.st.stun > 0);
      const k = (ph > 1 ? 'p' : '') + (open ? 'o' : '');
      if (n._b !== b || n._k !== k) { n._b = b; n._k = k; n.innerHTML = (ph > 1 ? '<span class="hc ph">第2形態</span>' : '') + (open ? '<span class="hc op">隙</span>' : ''); }
      if (b.hu.ph && ph > b.hu.ph) { el.classList.remove('huflash'); void el.offsetWidth; el.classList.add('huflash'); }
      b.hu.ph = ph;
    }
  }

  // ---------------- one made for the hunt ----------------
  // (every screen makes its guardians through here: the host's and one alone's in pump, a guest's from the host's word, coop/client.js)
  const st0 = BS.start;
  BS.start = function (id, level, world) {
    const e = H.mk, on = !!e || (G.game.stage === 'elite' && !(world && world.isBoss));
    if (!on) return st0.apply(this, arguments);
    // (no roar and no bell as it is made: it waits for you, H.rise)
    const ac = world && world.arenaCenter, S = G.sfx, bell = S.bell, mon = S.monster;
    if (world && !ac) world.arenaCenter = V(world.W / 2, 0, world.D / 2);
    S.bell = () => {}; S.monster = () => {};
    let b;
    try { b = st0.apply(this, arguments); } finally { if (world && !ac) world.arenaCenter = undefined; S.bell = bell; S.monster = mon; }
    if (b) H.shape(b, e);
    return b;
  };
  // what it reaches with, as far as its body goes (H.shape): distances in its moves and in itself
  // (top: how high a low beam still hits)
  const DIST = ['r', 'range', 'max', 'min', 'off', 'height', 'jump', 'len', 'wid', 'dist', 'y', 'h', 'top'];
  const BODY = ['off', 'height', 'y', 'h', 'top'];
  const DEF_LW = { lines: [38, 3], beam: [36, 1.8], shockline: [42, 5] };
  function shrinkAtk(a, kb, k) {
    const o = Object.assign({}, a);
    if (DEF_LW[o.k]) { if (o.len === undefined) o.len = DEF_LW[o.k][0]; if (o.wid === undefined) o.wid = DEF_LW[o.k][1]; }
    if (o.k === 'meteors' && o.range === undefined) o.range = 15;
    if (o.k === 'mblink' && o.dist === undefined) o.dist = 3.4;
    if (o.k === 'beam' && o.low && o.top === undefined) o.top = 0.7;
    for (const key of DIST) if (typeof o[key] === 'number') o[key] *= BODY.includes(key) ? kb : k;
    if (o.k === 'charge') { const q = Math.sqrt(k); o.speed = (o.speed || 20) * q; o.dur = (o.dur || 1.1) * q; }
    return o;
  }
  // how far a blow of its own body goes (bosses4.js run0), body: its radius. null: what goes further by itself (a shot, a circle under you, a leap)
  // (B: BS.blowAt, what it strikes with and how far it steps in for it)
  H.reach = function (a, body, B) {
    if (a.k === 'swipe') return B ? B.step + B.r : a.r * 1.15 + 0.4;
    if (a.k === 'slam' && a.at !== 'player') return (a.off || 0) + a.r;
    if (a.k === 'charge') return (a.speed || 20) * (a.dur || 1.1) + body;
    if (a.k === 'breath') return a.r || 11;
    if (a.k === 'beam') return a.len || 36; // (a chain swung round it is as long as it is; a ray goes across the field)
    return null;
  };
  // such a blow is begun from where it lands, and no further off: in the halls a slam is begun from up to twice as far as it goes (its
  // circle and its splinters keep you off), and out here that was a blow at the empty floor, one after another (pokobi, 2026-12-23)
  function within(a, body, B) {
    const q = H.reach(a, body, B); if (q === null || (a.max !== undefined && a.max <= q * 0.95)) return a;
    return Object.assign({}, a, { max: q * 0.95 });
  }
  const wards = (ph) => !!ph && typeof ph.fn === 'function' && /raiseTotems/.test(String(ph.fn));
  H.shape = function (b, e) {
    const id = b.def.id, k = H.kOf(id), ka = H.aOf(id), GM = G.game;
    b.hu = { awake: false, c: e ? V(e.s.x, 0, e.s.z) : null, R: e ? e.s.r : 0, m: e ? e.s.m : null, g: e ? e.s.g : null, d: e ? e.s.d : null, cp: e ? e.s.cp : null, lx: e ? e.s.x : 0, lz: e ? e.s.z : 0 };
    // no duel (duel.js) and no ward that has to be broken first
    if (b.duelSt) b.duelSt = null;
    b.raiseTotems = function () {};
    if (b.S) {
      const S = b.S, q = Math.sqrt(ka), B = BS.blowAt(id, k);
      const S2 = Object.assign({}, S, { attacks: S.attacks.filter((a) => a.k !== 'shield').map((a) => within(k === 1 ? a : shrinkAtk(a, k, ka), (S.radius || 1.6) * k, B)) });
      if (S.phases) S2.phases = S.phases.map((ph) => (wards(ph) ? Object.assign({}, ph, { fn: undefined, msg: undefined }) : ph));
      if (S.phaseText) S2.phaseText = (bb) => (bb.totems && bb.totems.length ? '' : S.phaseText(bb));
      if (k !== 1) {
        if (typeof S.radius === 'number') S2.radius = S.radius * k;
        if (typeof S.range === 'number') S2.range = S.range * ka;
        if (S.speed) S2.speed = S.speed * q;
        if (S.stride) S2.stride = S.stride * q / k;
      }
      b.S = S2;
    }
    if (k !== 1) {
      b.root.scale.multiplyScalar(k);
      if (b.J && b.J.height) b.J.height *= k;
      for (const p of b.parts) { for (const h of p.hitW) if (h.r) h.r *= k; if (p.radius) p.radius *= k; if (p.height) p.height *= k; }
    }
    b.huK = k;
    // what holds a foe still holds it (combat.js C.ccBoss): stun, freezing, fear, a knock and a slow. A knock on any of its bodies moves it
    for (const p of b.parts) {
      p.huCC = true;
      p.knockback = function (dir, f) { if (!b.hu || !auth() || b.dead) return; const q = 0.3 * Math.min(1, 1 / Math.max(0.5, k * 2)); b.hu.kb = { x: dir.x * f * q, z: dir.z * f * q, t: 0.3 }; };
    }
    // its bar over it, framed in gold, and its crown on the compass (enemies.js E.updateBars, ui.js); no bar across the top
    const m = b.main || b.parts[0];
    if (m) { m.showBar = true; m.hunt = 1; m.elite = true; m.barPos = () => BV.set(b.pos.x, (b.pos.y || 0) + topOf(b), b.pos.z); }
    b.bar = function () {};
    if (e) {
      const n = GM.area;
      // (a shared game's host adds the party's share itself: coop/host.js)
      b.maxHp = Math.max(1, Math.round(e.hpK * H.total(n) / Math.max(1, GM.partyHp()))); b.hp = b.maxHp;
      b.dmgScale *= H.dmgK(n);
      b.pos.set(e.s.x, 0, e.s.z); b.yaw = Math.random() * Math.PI * 2;
      if (b.root) { b.root.position.set(b.pos.x, b.root.position.y, b.pos.z); b.root.rotation.y = b.yaw; }
      b.cd = Math.max(b.cd || 0, 2);
    }
    b.updateHits();
  };
  const BV = new THREE.Vector3();
  const topOf = (b) => ((b.J && b.J.height) || 3) + (b.hYbase || 0) + (b.y || 0) + (b.hY || 0) + 0.45;

  // ---------------- waking, whom it goes for, its ground ----------------
  const auth = () => !G.Duel || G.Duel.authority;
  const players = () => (G.Duel && G.Duel.players ? G.Duel.players() : [{ pos: G.player.pos, alive: !G.player.dead }]);
  // an elite hunt's guardian: a foe like any other for whom it goes for and what holds it (C.ccBoss)
  H.plain = (e) => !!(e && (e.hu || (e.huCC && e.boss)));
  H.swapT = null;
  // whom b goes for this frame, by a foe's own rule (enemies.js Enemy.target: the arrival room, shots that give you away, a decoy that
  // draws it, 不屈の城塞, an ally that draws foes, the mercenary when nearer or you unseen). Returns { pos, swap (not you), lost (unseen) }
  H.aim = function (b, dt) {
    const hu = b.hu, E = G.enemies, P = G.player;
    const ai = hu.ai || (hu.ai = { pos: b.pos, spotT: 0, aggroM: false, attackState: null, tele: null, atk: 0, wind: 0, huB: b });
    ai.pos = b.pos;
    let sp = 0; for (const p of b.parts) if (p.spotT > 0) { p.spotT -= dt; sp = Math.max(sp, p.spotT); }
    ai.spotT = sp;
    const t = E.Enemy.prototype.target.call(ai);
    ai.lured = t.decoy || null; for (const p of b.parts) p.lured = ai.lured;
    hu.aim = t.decoy ? 'decoy' : t.ally ? 'ally' : t.isPlayer ? (t.invisible ? 'lost' : 'player') : 'other';
    if (t.isPlayer && !t.invisible) { (hu.seen || (hu.seen = V())).set(P.pos.x, 0, P.pos.z); hu.hp0 = b.hp; hu.shot = E.lastShot ? E.lastShot.t : -1; return { pos: P.pos, swap: false, lost: false }; }
    if (t.isPlayer) {
      // (lost: hurt, or a shot heard within reach - it goes to look where the shot came from, enemies.js E.onDamaged / E.heardShot)
      const ls = E.lastShot, now = G.game.time, hurt = hu.hp0 != null && b.hp < hu.hp0 - 0.5;
      const heard = ls && ls.t !== hu.shot && now - ls.t < 0.5 && now >= ls.t && Math.hypot(ls.p.x - b.pos.x, ls.p.z - b.pos.z) < 40;
      if (hurt || heard) { (hu.seen || (hu.seen = V())).set(ls && now - ls.t < 3 && now >= ls.t ? ls.p.x : P.pos.x, 0, ls && now - ls.t < 3 && now >= ls.t ? ls.p.z : P.pos.z); hu.look = 0; }
      hu.hp0 = b.hp; if (ls) hu.shot = ls.t;
      if (b.act) H.stop(b, 0.6);
      return { pos: null, swap: false, lost: true };
    }
    hu.hp0 = b.hp;
    return { pos: t.pos, swap: true, lost: false, decoy: t.decoy || null, ally: t.ally || null };
  };
  // looking for one it lost: to where it saw them last, then round about there (as a foe that cannot see you wanders, enemies.js)
  function seek(b, dt) {
    const hu = b.hu, s = hu.seen;
    if (!s) { idle(b, dt, null); return; }
    hu.look = (hu.look || 0) - dt;
    const far = Math.hypot(s.x - b.pos.x, s.z - b.pos.z) > 2;
    if (!far && hu.look <= 0) { hu.look = 2 + Math.random() * 1.6; const a = Math.random() * 6.28; hu.lookTo = V(s.x + Math.cos(a) * 5, 0, s.z + Math.sin(a) * 5); }
    idle(b, dt, far || !hu.lookTo ? s : hu.lookTo);
  }
  // a blow on "the player" while it goes for a decoy or an ally lands on that (as a foe's, enemies.js hitPlayer)
  const hp0 = BS.Boss.prototype.hurtPlayer;
  BS.Boss.prototype.hurtPlayer = function (dmg, src, pos, elem) {
    const t = H.swapT;
    if (!t || !this.hu || this.dead) return hp0.apply(this, arguments);
    if (t.decoy) { t.decoy.t -= 1; return; }
    if (t.ally) { const mc = BS.mercOf(); if (t.ally === mc) BS.hurtMerc(mc, dmg * this.dmgScale, elem); else if (t.ally.boss) t.ally.boss(dmg * this.dmgScale, elem); else if (t.ally.hurt) t.ally.hurt(dmg * this.dmgScale, elem); return; }
    return hp0.apply(this, arguments);
  };
  const up0 = BS.update;
  BS.update = function () {
    const b = BS.active;
    if (b && b.hu && b.dead && H.feet(b)) { H.sink(b, arguments[0]); return H.at(b, H.feet(b), false, () => up0.apply(this, arguments)); }
    if (!b || !b.hu || !b.hu.c || b.dead || !auth()) return up0.apply(this, arguments);
    const hu = b.hu, dt = arguments[0], cc = ccOf(b);
    if (!hu.awake) H.wake(b);
    H.settle(b, dt);
    // knocked: slid along its floor for a moment (as a wall stops it, its floor's edge stops it)
    if (hu.kb && hu.kb.t > 0) { const kb = hu.kb, l = Math.hypot(kb.x, kb.z); kb.t -= dt; if (l > 0.01) b.groundMove(kb.x / l, kb.z / l, l / 0.3, dt, BS.radiusOf(b)); if (kb.t <= 0) hu.kb = null; }
    // held (stunned, frozen, afraid): what it was doing is put away (its warnings fade, nothing of it lands), it stands dazed until it
    // is free, then goes on with its next move. Not while it is hidden or cannot be hurt (sunk into its shadow, a form's change)
    if (cc.t > 0 && !hidden(b)) {
      if (!hu.cc) { hu.cc = 1; H.held(b, cc.t, cc.ice, fold(b)); H.settle(b, 0); }
      b.t = (b.t || 0) + dt; daze(b, dt, cc.ice); return;
    }
    if (hu.cc) { hu.cc = 0; b.cd = Math.max(b.cd || 0, 0.5); }
    // whom it goes for: one it cannot see is looked for where it was seen last (or where a shot came from); a decoy or an ally it goes for
    // stands where "the player" is for this frame, and its blows land on that (BS.Boss hurtPlayer below)
    const t = H.aim(b, dt);
    if (t.lost) {
      // (dazed by a wall it ran into, bosses4.js stunned: that runs out first, where it stands)
      if (b.state === 'stunned' && b.stunUntil !== undefined) { b.onMerc = false; return H.onOwn(b, () => up0.apply(this, arguments)); } // (on the floor it stands on)
      b.t = (b.t || 0) + dt; seek(b, dt); return;
    }
    H.sight(b, t.pos, t.swap, dt);
    const back = t.swap ? G.combat.standIn(t.pos, t.ally) : null;
    if (back) H.swapT = t;
    // (a decoy's own ways lead to it: enemies.js wayTo)
    const w0 = G.world, fd = t.decoy && t.decoy.field, nd0 = fd && w0 && w0.ndist && w0.ndist.length === fd.length ? w0.ndist : null; if (nd0) w0.ndist = fd;
    // (never the mercenary by the hall's own one-in-ten draw, bosses.js BS.update: whom it goes for is chosen above)
    b.onMerc = false; b._hadAct = true;
    // far off, or out of its sight: it runs to them (its own walk, sent another way: groundMove and face below) and begins no move
    const go = !b.act && !hidden(b) && H.coming(b, t.pos, dt, t.swap), rg = b.S && b.S.range;
    if (go) { hu.going = 1; b.cd = Math.max(b.cd || 0, 0.3); if (b.S) b.S.range = 0.01; }
    // (come to where it can get at them on their floor: it stays there for its blow)
    const stay = !go && hu.holdT > 0 && rg !== undefined; if (hu.holdT > 0) hu.holdT -= dt; if (stay) b.S.range = Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z);
    // slowed: its time runs slower
    let r;
    try { r = H.turn(b, dt, () => (cc.slow > 0 ? up0.apply(this, [dt * (1 - cc.slow)].concat([].slice.call(arguments, 1))) : up0.apply(this, arguments))); }
    finally { if (nd0) w0.ndist = nd0; if (go) { hu.going = 0; if (b.S) b.S.range = rg; } if (stay) b.S.range = rg; if (back) { H.swapT = null; back(); } }
    // (in the air in a leap it goes over what is not its ground - a fence, a row of crates: it comes down on it again, BS.leapTo. Others that
    // are up there hover, and are kept in as if they stood)
    if (!b.dead && hu.airY == null && !(hu.run && hu.run.nav)) { if (H.hop(b) < 0.3 || (!hu.fy && !(b.act && H.kind(b.act) === 'leap'))) rim(b, true, dt); unwedge(b); }
    if (b.act && b.act.t > H.ACT_MAX) H.stop(b, 0.8);
    return r;
  };
  // how high it is over its floor in a move of its own
  H.hop = (b) => (b.J.anim ? b.hYbase : b.hY) || 0;
  // come down in the middle of something that stands on its floor (a blink into a barrel): out by its nearest side. Its own steps push it
  // off what it touches from outside only (bosses.js groundMove), so it stood in there for the rest of its moves (hunt_boss_test, 2026-12-22)
  // Closer to its side than WEDGE it stands half in it as well: nothing pushes it off while it stands there for a move
  const WEDGE = 0.3;
  function unwedge(b) {
    // (over it in a hop of its own: it goes on)
    const w = G.world, p = b.pos, y = b.hu.fy || 0; if (p.y - y > 0.3 || H.hop(b) > 0.3 || hidden(b)) return;
    const at = (x, z) => w.query(x - WEDGE, y + 0.9, z - WEDGE, x + WEDGE, y + 1.6, z + WEDGE), L = at(p.x, p.z); if (!L.length) return;
    const r = Math.max(BS.radiusOf(b), WEDGE + 0.05); let W = null, bd = 1e9;
    const look = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < bd && H.inside(b, x, z) && !at(x, z).length) { bd = d; W = [x, z]; } };
    for (const c of L) { look(c.x0 - r, p.z); look(c.x1 + r, p.z); look(p.x, c.z0 - r); look(p.x, c.z1 + r); }
    // (no side of it open - a corner, things that stand close together: the nearest open place round it)
    for (let d = 0.4; !W && d <= 4; d += 0.4) for (let i = 0; i < 16; i++) look(p.x + Math.sin(i * PI4 / 2) * d, p.z + Math.cos(i * PI4 / 2) * d);
    if (!W) return;
    p.x = W[0]; p.z = W[1]; if (b.hu) { b.hu.lx = p.x; b.hu.lz = p.z; }
    if (b.root) { b.root.position.x = p.x; b.root.position.z = p.z; b.updateHits(); }
  }
  // kept on its floor: what took it off (a leap, a blink) leaves it at the floor's edge on the way back to its middle; a step off it is
  // not taken (the edge stops a charge as a wall would: its own move asks)
  function rim(b, put, dt) {
    const hu = b.hu; if (!hu || !hu.g) return null;
    if (H.inside(b, b.pos.x, b.pos.z)) { hu.lx = b.pos.x; hu.lz = b.pos.z; hu.nav = false; return null; }
    const dx = hu.c.x - b.pos.x, dz = hu.c.z - b.pos.z, l = Math.hypot(dx, dz);
    let x = hu.lx, z = hu.lz;
    // (off the ground, or just come down to it by a way of its own: where it stood last, or the nearest place it may stand - none: it stays)
    if (hu.fy || hu.nav) {
      if (!H.inside(b, x, z)) { x = b.pos.x; z = b.pos.z; for (let i = 0; i < 40; i++) { const r = 1 + (i >> 3) * 0.5, a = i * PI4, qx = b.pos.x + Math.sin(a) * r, qz = b.pos.z + Math.cos(a) * r; if (H.inside(b, qx, qz)) { x = qx; z = qz; break; } } }
    } else for (let t = 0.5; t < l; t += 0.5) { const qx = b.pos.x + dx / l * t, qz = b.pos.z + dz / l * t; if (H.inside(b, qx, qz)) { x = qx; z = qz; break; } }
    if (hu.fy || hu.nav) { const ux = x - b.pos.x, uz = z - b.pos.z, u = Math.min(1, 8 * (dt || 0.02) / (Math.hypot(ux, uz) || 1)); x = b.pos.x + ux * u; z = b.pos.z + uz * u; }
    else { hu.lx = x; hu.lz = z; }
    b.pos.x = x; b.pos.z = z;
    if (put && b.root) { b.root.position.x = b.pos.x; b.root.position.z = b.pos.z; b.updateHits(); }
    return RIM;
  }
  const PI4 = Math.PI / 4;
  const RIM = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0, rim: true };
  const gm0 = BS.Boss.prototype.groundMove;
  BS.Boss.prototype.groundMove = function (dx, dz, speed, dt, r) {
    const hu = this.hu;
    if (!hu || !hu.g) return gm0.apply(this, arguments);
    if (hu.airY != null && !this.act) return null;
    if (hu.airY == null && hu.fy && !hu.in) { hu.in = 1; try { return H.onOwn(this, () => this.groundMove(dx, dz, speed, dt, r)); } finally { hu.in = 0; } }
    // (coming from afar: the way round and the pace are the run's, its legs that much quicker)
    if (hu.going === 1 && hu.run && !this.act) {
      hu.going = 2; const q = hu.run, k = q.v / Math.max(1, speed);
      if (k > 1) this.walk = (this.walk || 0) + dt * ((this.S && this.S.stride) || 5) * Math.min(1.2, k - 1);
      dx = q.x; dz = q.z; speed = q.v;
      if (q.nav) hu.nav = true;
      if (q.nav) return H.really(() => H.stepUp(this, dx, dz, speed, dt));
    }
    const x0 = this.pos.x, z0 = this.pos.z, hit = gm0.call(this, dx, dz, speed, dt, r);
    if (hit && hu.going) H.smash(hit, this.pos);
    // (out of what it has come to stand in - a narrow place it ran through - step by step)
    { const l = Math.hypot(this.pos.x - x0, this.pos.z - z0), m = (speed + 5) * dt; if (l > m && l > 0.05) { this.pos.x = x0 + (this.pos.x - x0) * m / l; this.pos.z = z0 + (this.pos.z - z0) * m / l; } }
    if (H.inside(this, this.pos.x, this.pos.z) || (hu.nav && !H.inside(this, x0, z0))) return hit;
    // (along the edge if it can: one way of the step kept)
    if (H.inside(this, this.pos.x, z0)) { this.pos.z = z0; return hit || RIM; }
    if (H.inside(this, x0, this.pos.z)) { this.pos.x = x0; return hit || RIM; }
    this.pos.x = x0; this.pos.z = z0;
    return hit || RIM;
  };
  // what breaks (a fence, a crate) does not hold one on the run: the routes go through it (world.js buildNav)
  H.smash = (c, at) => { const d = c.dest; if (!d || !d.alive) return false; H.really(() => G.combat.damageDestructible(d, 9999, at.clone().setY(d.pos ? d.pos.y : 0.6))); return true; };
  const fc0 = BS.Boss.prototype.face;
  BS.Boss.prototype.face = function (target, dt, rate) {
    const hu = this.hu;
    if (hu && hu.going && hu.run && !this.act) return fc0.call(this, BV.set(this.pos.x + hu.run.x * 5, 0, this.pos.z + hu.run.z * 5), dt, 8);
    return fc0.apply(this, arguments);
  };

  // ---------------- one far from you: it comes, and strikes once it is there ----------------
  // A move with no longest reach was begun from any distance, each one standing still, and it walked straight at you into whatever stood
  // between: at the far end of a wide field it struck the air where it stood (pokobi, 2026-12-23). Now, further off than H.FAR (or than
  // its own range and H.FAR_R more), or with a wall between for H.BLIND s, it begins none: it runs by the way round, over its own floor
  // (H.g), the faster the further, until it sees you from its range and H.NEAR_R more. Where that floor ends short of you (you stand
  // higher up) it goes to the nearest of it: there it strikes if it sees you or is near, and paces about if not. Never moved but by its legs.
  H.FAR = 20; H.FAR_R = 10; H.NEAR = 9; H.NEAR_R = 5; H.BLIND = 0.8;
  H.RUN0 = 6; H.RUN1 = 13; H.RUN_K = 0.35; // m/s: at 8 m of way left, at the most, and more for each metre of way (you run at 10.9)
  H.GIVE = 6; // s: held up on its way for 4 s, it fights from where it is for this long
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DC = [10, 10, 10, 10, 14, 14, 14, 14], RING = 64, FARV = 1e9;
  let pc = null, pn = null; const head = new Int32Array(RING);
  // the way (tenths of a metre, dearer along a wall) from every column of the piece of floor to column c0. A ring of lists by cost: no heap
  H.flood = function (Wn, Dn, s, c0, r, D) {
    const M = Wn * Dn, g = s.g, d = s.d, cap = M * 8;
    if (!pc || pc.length < cap) { pc = new Int32Array(cap); pn = new Int32Array(cap); }
    D.fill(FARV); head.fill(-1); D[c0] = 0; pc[0] = c0; pn[0] = -1; head[0] = 0;
    let n = 1, left = 1;
    for (let k = 0; left > 0; k++) {
      let e = head[k % RING]; head[k % RING] = -1;
      for (; e >= 0; e = pn[e]) {
        left--; const c = pc[e]; if (D[c] !== k) continue;
        const x = c % Wn, z = (c / Wn) | 0, pen = d[c] < r + 0.5 ? 40 : d[c] < r + 1.5 ? 10 : 0;
        for (let i = 0; i < 8; i++) {
          const nx = x + DX[i], nz = z + DZ[i]; if (nx < 0 || nz < 0 || nx >= Wn || nz >= Dn) continue;
          const q = nz * Wn + nx; if (!g[q] || (i > 3 && (!g[z * Wn + nx] || !g[nz * Wn + x]))) continue;
          const v = k + DC[i] + pen; if (v >= D[q] || n >= cap) continue;
          D[q] = v; pc[n] = q; pn[n] = head[v % RING]; head[v % RING] = n++; left++;
        }
      }
    }
    return D;
  };
  // the column of its piece of floor to make for: where they stand, or the nearest to it
  H.goal = function (Wn, s, id, ct, r) {
    if (ct >= 0 && s.cp[ct] === id) return ct;
    const tx = ct % Wn, tz = (ct / Wn) | 0; let best = -1, bd = Infinity;
    for (let c = 0; c < s.cp.length; c++) { if (s.cp[c] !== id) continue; const x = c % Wn - tx, z = ((c / Wn) | 0) - tz, v = x * x + z * z + (s.d[c] < r + 0.5 ? 9 : 0); if (v < bd) { bd = v; best = c; } }
    return best;
  };
  // which way from (x, z) by field D: towards the furthest of the next steps it can go to in a straight line. left: the way left (m)
  H.heading = function (w, s, D, x, z, r) {
    const Wn = w.Wn, xo = w.xo || 0, zo = w.zo || 0, c0 = cellOf(w, x, z);
    if (c0 < 0 || D[c0] >= FARV) return null;
    const left = D[c0] / 10; if (D[c0] < 15) return { end: true, left };
    const own = Math.min(r + 0.5, s.d[c0]);
    let c = c0, gx = 0, gz = 0, any = false;
    for (let i = 0; i < 7; i++) {
      const cx = c % Wn, cz = (c / Wn) | 0; let b = -1, bv = D[c];
      for (let j = 0; j < 8; j++) {
        const nx = cx + DX[j], nz = cz + DZ[j]; if (nx < 0 || nz < 0 || nx >= Wn || nz >= w.Dn) continue;
        const q = nz * Wn + nx; if (!s.g[q] || (j > 3 && (!s.g[cz * Wn + nx] || !s.g[nz * Wn + cx]))) continue;
        if (D[q] < bv) { bv = D[q]; b = q; }
      }
      if (b < 0) break;
      c = b; const px = c % Wn - xo + 0.5, pz = ((c / Wn) | 0) - zo + 0.5;
      if (any) { let ok = true; const l = Math.hypot(px - x, pz - z), m = Math.ceil(l * 2); for (let k = 1; k < m && ok; k++) { const q = cellOf(w, x + (px - x) * k / m, z + (pz - z) * k / m); ok = q >= 0 && !!s.g[q] && s.d[q] >= own; } if (!ok) break; }
      gx = px; gz = pz; any = true;
    }
    const l = Math.hypot(gx - x, gz - z); if (!any || l < 1e-3) return { end: true, left };
    return { x: (gx - x) / l, z: (gz - z) / l, left };
  };
  const EY = new THREE.Vector3(), TY = new THREE.Vector3();
  // whether it comes to pos now, and how: b.hu.run { x, z, v }, or null (it fights)
  H.coming = function (b, pos, dt, swap) {
    const hu = b.hu, w = G.world, r = BS.radiusOf(b), dh = Math.hypot(pos.x - b.pos.x, pos.z - b.pos.z), rg = (b.S && b.S.range) || 4;
    hu.eyeT = (hu.eyeT || 0) - dt;
    if (hu.eyeT <= 0) { hu.eyeT = 0.2 + Math.random() * 0.1; hu.eye = w.los(EY.set(b.pos.x, H.feet(b) + (b.y || 0) + Math.max(1, ((b.J && b.J.height) || 2) * 0.8), b.pos.z), TY.set(pos.x, pos.y + 1.2, pos.z)); }
    hu.blind = hu.eye ? 0 : (hu.blind || 0) + dt;
    const stop = () => { hu.run = null; hu.way2 = null; return null; };
    // (in sight of you, but its walk straight at you held up by something low for 0.7 s: by the way round it)
    // (nor that way: penned in by what it leapt over, a fence of graves. Out of it by a leap at you: huntup.js takes it as across a gap)
    if (hu.penT > 0) { hu.penT -= dt; if (dh < rg + 1) hu.penT = 0; }
    else if (hu.goT > 0) { hu.goT -= dt; if (dh < rg + 0.5) hu.goT = 0; else if (hu.goT <= 0) { hu.penT = 8; hu.wayT = 0; } }
    else if (!hu.run && Math.abs(hu.up) < H.LEV && !(hu.giveT > 0) && dh > rg + 1 && hu.kx !== undefined && Math.hypot(b.pos.x - hu.kx, b.pos.z - hu.kz) < 0.6 * dt) { if ((hu.stuckT = (hu.stuckT || 0) + dt) > 0.7) { hu.stuckT = 0; hu.goT = 3; } }
    else hu.stuckT = 0;
    hu.kx = b.pos.x; hu.kz = b.pos.z;
    // (you on another floor, or it on one over the ground: huntup.js)
    { const q = H.between(b, pos, dt, swap); if (q !== undefined) return q || stop(); }
    if (hu.giveT > 0) { hu.giveT -= dt; return stop(); }
    if (!(hu.goT > 0) && !(hu.run ? dh > Math.max(H.NEAR, rg + H.NEAR_R) || !hu.eye : dh > Math.max(H.FAR, rg + H.FAR_R) || (hu.blind > H.BLIND && dh > 1.5))) return stop();
    // (as near as its floor goes and something still between: to the nearest place they are seen from)
    if (hu.vw) {
      const h = hu.eye ? null : H.toCell(b, hu.vw.x, hu.vw.z, dt);
      if (h && !h.end) { const r = H.pace(b, h.x, h.z, h.left, dt); if (!r) hu.vw = null; return r; }
      hu.vw = null; hu.viewT = 4; return stop();
    }
    if (hu.viewT > 0) { hu.viewT -= dt; if (dh < H.FAR) return stop(); }
    // the field to where they are: made again once they have gone 1.5 m, at most every 0.35 s (at once when they are somewhere else altogether)
    const c = cellOf(w, b.pos.x, b.pos.z), id = c >= 0 && hu.cp ? hu.cp[c] : 0; if (!id) return stop();
    const f = hu.fd || (hu.fd = { D: new Int32Array(w.Wn * w.Dn), id: 0, at: 0, x: 0, z: 0 });
    f.at += dt;
    const gone = Math.hypot(f.x - pos.x, f.z - pos.z);
    if (f.id !== id || (f.at > 0.35 && gone > 1.5) || gone > 8) {
      const to = H.goal(w.Wn, hu, id, cellOf(w, U.clamp(pos.x, 1 - (w.xo || 0), w.Wn - (w.xo || 0) - 1), U.clamp(pos.z, 1 - (w.zo || 0), w.Dn - (w.zo || 0) - 1)), r);
      if (to < 0) return stop();
      H.flood(w.Wn, w.Dn, hu, to, r, f.D); f.id = id; f.at = 0; f.x = pos.x; f.z = pos.z;
    }
    const h = H.heading(w, hu, f.D, b.pos.x, b.pos.z, r); if (!h) return stop();
    // (the nearest its floor goes: close by, they are fought from there; far off, no blow would come of it, it paces about)
    if (h.end || way2(b).hold > 0) {
      if (!hu.eye && dh < H.FAR && (hu.vw = H.view(b, pos))) return H.coming(b, pos, 0, swap);
      if (dh < Math.max(H.FAR, rg + (hu.eye ? H.FAR_R : 0))) return stop();
      const q = way2(b), pace = paceOf(b);
      // (a stretch at a time, along its own ground, not back to that end a step after leaving it. Only while its floor does end short of
      // them: each stretch began the next, and it paced about for good once they were within its reach again, but far off)
      q.hold -= dt; if (q.hold <= 0 && !h.end) { hu.way2 = null; return H.pace(b, h.x, h.z, Math.max(h.left, dh), dt); }
      if (q.hold <= 0) { q.hold = 1.4 + Math.random() * 1.4; for (let k = 0; k < 8; k++) { q.a = Math.random() * 6.28; if (H.inside(b, b.pos.x + Math.cos(q.a) * 4, b.pos.z + Math.sin(q.a) * 4)) break; } }
      q.t = 0; q.n = 0; q.x = b.pos.x; q.z = b.pos.z; q.v = pace * 0.6;
      return (hu.run = { x: Math.cos(q.a), z: Math.sin(q.a), v: q.v });
    }
    return H.pace(b, h.x, h.z, Math.max(h.left, dh), dt);
  };
  H.view = function (b, pos) {
    const hu = b.hu, w = G.world, c0 = cellOf(w, b.pos.x, b.pos.z), id = c0 >= 0 ? hu.cp[c0] : 0; let best = null, bd = Infinity;
    for (const r of [2, 3, 4.5, 6.5, 9, 12]) for (let i = 0; i < 14; i++) {
      const an = i / 14 * Math.PI * 2 + r, x = pos.x + Math.sin(an) * r, z = pos.z + Math.cos(an) * r, d = Math.hypot(x - b.pos.x, z - b.pos.z) + r * 0.3, c = cellOf(w, x, z);
      if (d >= bd || d < 1.6 || c < 0 || hu.cp[c] !== id || hu.d[c] < 1.4) continue;
      if (!w.los(EY.set(x, (b.y || 0) + Math.max(1, ((b.J && b.J.height) || 2) * 0.8), z), TY.set(pos.x, pos.y + 1.2, pos.z))) continue;
      bd = d; best = { x, z };
    }
    if (!best) hu.viewT = 4;
    return best;
  };
  const paceOf = (b) => ((b.S && b.S.speed) || 4) * (b.speedK || 1);
  const way2 = (b) => b.hu.way2 || (b.hu.way2 = { t: 0, x: b.pos.x, z: b.pos.z, n: 0, side: 1, sT: 0, v: paceOf(b), hold: 0, a: 0 });
  // its run this way (hx, hz) with left metres to go; nav: over steps and floors (huntup.js)
  H.pace = function (b, hx, hz, left, dt, nav) {
    const hu = b.hu, q = way2(b);
    q.v = U.damp(q.v, Math.max(paceOf(b), Math.min(H.RUN1, H.RUN0 + (left - 8) * H.RUN_K)), 3, dt);
    // (caught on something: aside for a moment, one way and then the other; for 4 s on end, let go of)
    q.t += dt;
    if (q.t > 1) { if (Math.hypot(b.pos.x - q.x, b.pos.z - q.z) < 0.8) { q.n++; q.side = -q.side; q.sT = 0.7; if (q.n >= 4) { if (hu.goT > 0) hu.goT = 1e-3; else if (left > H.FAR + 10) { q.n = 0; q.sT = 1.4; q.t = 0; return (hu.run = { x: -hx, z: -hz, v: q.v, nav: !!nav }); } else hu.giveT = H.GIVE; hu.run = null; hu.way2 = null; return null; } } else q.n = 0; q.t = 0; q.x = b.pos.x; q.z = b.pos.z; }
    // (no nearer to it for 3 s, as at a door too narrow for its own way: by the way every foe walks, for a while)
    if (!(left > (q.best === undefined ? 1e9 : q.best) - 1)) { q.best = left; q.bt = 0; } else if ((q.bt += dt) > (hu.goT > 0 ? 1 : 3)) { q.best = left; q.bt = 0; if (!nav && !(hu.byWay > 0.6)) { hu.byWay = 12; if (hu.goT > 0) hu.goT = 6; } else if (hu.goT > 0) hu.goT = 1e-3; }
    let x = hx, z = hz;
    if (q.sT > 0) { q.sT -= dt; const a = q.side * 1.25, cs = Math.cos(a), sn = Math.sin(a); x = hx * cs - hz * sn; z = hx * sn + hz * cs; }
    return (hu.run = { x, z, v: q.v, nav: !!nav });
  };
  // which way to a place of its own ground (x, z)
  H.toCell = function (b, x, z, dt) {
    const hu = b.hu, w = G.world, c = cellOf(w, b.pos.x, b.pos.z), id = c >= 0 && hu.cp ? hu.cp[c] : 0; if (!id) return null;
    const f = hu.fp || (hu.fp = { D: new Int32Array(w.Wn * w.Dn), x: NaN, z: NaN });
    if (f.x !== x || f.z !== z) { const to = H.goal(w.Wn, hu, id, cellOf(w, x, z), BS.radiusOf(b)); if (to < 0) return null; H.flood(w.Wn, w.Dn, hu, to, BS.radiusOf(b), f.D); f.x = x; f.z = z; }
    return H.heading(w, hu, f.D, b.pos.x, b.pos.z, BS.radiusOf(b));
  };
  // the strongest hold on any of its bodies: t, how long it is held; ice, held by ice; slow, how much slower it goes
  function ccOf(b) {
    let t = 0, ice = false, slow = 0;
    for (const p of b.parts) {
      const s = p && p.st; if (!s || !p.alive) continue;
      if (s.stun > t) { t = s.stun; ice = false; }
      if (s.fear > t) { t = s.fear; ice = false; }
      if (s.frozen > t) { t = s.frozen; ice = true; }
      if (s.shellSlow > 0) slow = Math.max(slow, Math.min(0.6, s.shellSlowK || 0.4));
    }
    return { t, ice, slow };
  }
  // a move ended from outside: its own end where it has one, and seen again if it was hidden (a blink, a sink into its shadow: a
  // guardian of the halls ends those itself, bosses4.js blink). Its warnings on the floor go out with it, and what it had drawn over a
  // place for as long as the move lasts (a.fx); where the warnings lay is returned
  H.stop = function (b, cd) {
    const a = b.act; for (const f of (a && a.fx) || []) if (f && f.end) f.end(0.3);
    if (typeof b.end === 'function') b.end(cd); else b.act = null;
    b.act = null; b.cd = Math.max(b.cd || 0, cd);
    if (b.root) b.root.visible = true;
    if (b.main && !(b.totems && b.totems.length)) b.main.invuln = false;
    if (b.shade) b.shade.visible = false;
    return BS.callOff(b);
  };
  // (held: a guest is told, coop/host.js, and shows it on its own copy's bar; the warnings put away go out there too, by where they lay)
  H.held = function () {};
  const hidden = (b) => (b.root && !b.root.visible) || !!(b.main && b.main.invuln);
  // what it was doing put away: its own end of a move where it has one (back on its feet, back to its height)
  function fold(b) {
    const gone = H.stop(b, 0.5);
    b.hY = 0; b.hYbase = 0; b.charging = false; b.mv = 0;
    if (b.state === 'stunned') b.state = 'fight';
    if (!(b.S && b.S.fly)) b.y = 0;
    if (b.pos) b.pos.y = H.feet(b);
    return gone;
  }
  // dazed: stars over its head (ice: frost), its fight pose let go
  function daze(b, dt, ice) {
    b.mv = 0;
    const top = topOf(b) + H.feet(b), y0 = (b.pos.y = H.feet(b));
    if (Math.random() < dt * 6) G.fx.sparks(V(b.pos.x, top - 0.2, b.pos.z), null, 2, ice ? 0xa8e0ff : 0xfff0a0, 2);
    if (b.S && b.S.build) { b.pose = 'idle'; b.root.position.set(b.pos.x, y0 + (b.y || 0) + (b.J.dy || 0), b.pos.z); b.root.rotation.y = b.yaw; if (!ice) b.S.anim(b, dt * 0.4); }
    else if (b.J && b.J.anim) { b.pose = { n: 'slam', k: 0.4, hit: 1 }; b.root.position.set(b.pos.x, y0, b.pos.z); b.root.rotation.y = b.yaw; if (!ice) b.J.anim(b, dt * 0.5); }
    else if (b.root) { b.root.position.copy(b.pos); b.root.rotation.y = b.yaw; }
    b.updateHits();
  }
  // standing (or walking somewhere: where it saw you last) with no attack: as a group's guardians wait outside a duel (multiboss.js)
  function idle(b, dt, to) {
    b.mv = 0;
    if (to) {
      const dx = to.x - b.pos.x, dz = to.z - b.pos.z, l = Math.hypot(dx, dz);
      if (l > 1.2) {
        // (caught on a corner on its way: it goes aside for a moment, one way and then the other, and turns back to its way)
        const s = b.hu.way || (b.hu.way = { t: 0, x: b.pos.x, z: b.pos.z, side: 0, sT: 0, n: 0 });
        let ux = dx / l, uz = dz / l;
        if (s.sT > 0) { s.sT -= dt; const a = s.side * 1.25, c = Math.cos(a), sn = Math.sin(a); const rx = ux * c - uz * sn, rz = ux * sn + uz * c; ux = rx; uz = rz; }
        b.groundMove(ux, uz, ((b.S && b.S.speed) || 4) * 0.6, dt, BS.radiusOf(b)); b.mv = 1; b.walk = (b.walk || 0) + dt * ((b.S && b.S.stride) || 5) * 0.6;
        BV.set(b.pos.x + ux * 5, 0, b.pos.z + uz * 5); b.face(BV, dt, 3);
        s.t += dt;
        if (s.t > 1.2) { if (Math.hypot(b.pos.x - s.x, b.pos.z - s.z) < 0.5) { s.n++; s.side = s.n % 2 ? 1 : -1; s.sT = 1 + (s.n % 3) * 0.6; } else if (s.sT <= 0) s.n = 0; s.t = 0; s.x = b.pos.x; s.z = b.pos.z; }
      } else if (b.hu.way) b.hu.way = null;
    }
    const y0 = (b.pos.y = H.feet(b));
    if (b.S && b.S.build) { b.pose = b.mv ? (b.S.runPose || 'idle') : 'idle'; b.root.position.set(b.pos.x, y0 + (b.y || 0) + (b.J.dy || 0), b.pos.z); b.root.rotation.y = b.yaw; b.S.anim(b, dt); }
    else if (b.J && b.J.anim) { b.pose = { n: null, k: 0 }; b.hYbase = 0; b.root.position.set(b.pos.x, y0, b.pos.z); b.root.rotation.y = b.yaw; b.J.anim(b, dt); }
    else if (b.root) { b.root.position.copy(b.pos); b.root.rotation.y = b.yaw; }
    b.updateHits();
  }
  // it wakes: the ground breaks under it and it roars (every screen: a guest is told, coop/host.js)
  H.wake = function (b) {
    const hu = b.hu; if (!hu || hu.awake) return;
    hu.awake = true;
    b.cd = Math.max(b.cd || 0, H.ROAR + 0.6); b.graceT = Math.max(b.graceT || 0, H.ROAR);
    H.rise(b);
  };
  H.rise = function (b) {
    // (the first to wake in an area: the hunt is told as a wave's coming is - game.js GM.waveCue - once, on every screen)
    if (G.world && !G.world._huntCue) { G.world._huntCue = 1; cueP = { w: G.world }; }
    const f = b.pos.clone().setY(0), r = BS.radiusOf(b);
    if (G.vfx && G.vfx.quake) G.vfx.quake(f, 3.2 + r * 2.2, null);
    G.fx.decal(V(f.x, 0.02, f.z), V(0, 1, 0), 'crack', r * 3.2, true);
    if (G.world && G.world.mats) G.fx.debris(V(f.x, 0.4, f.z), G.world.mats.rock || G.world.mats.floor, 10, 0.24, 7);
    G.fx.smoke(f.clone().setY(0.3), 16, 2.2, 0x14100a, 1.2, 1.6);
    G.fx.ring(f.clone().setY(0.1), r * 4, 0xd8a640, 0.7);
    G.sfx.monster(b.pos, 'roar', ((b.S && b.S.pitch) || 0.6) * 0.9, 1.2);
    G.sfx.rumble && G.sfx.rumble(0.9, 1.1);
    const P = G.player, dd = Math.hypot(P.pos.x - f.x, P.pos.z - f.z); if (P.addShake && dd < 26) P.addShake(0.25 * (1 - dd / 26));
  };
  // the hunt's own words and bell: not over the area's banner while it can still be read, after it (each screen its own)
  let cueP = null;
  function cueTick() {
    const q = cueP; if (!q) return;
    if (G.world !== q.w || !G.game.run) { cueP = null; return; }
    const UI = G.ui, bn = UI.el && UI.el.banner;
    if (bn && bn.classList.contains('show') && performance.now() < (UI.bannerUntil || 0)) return;
    cueP = null;
    UI.feed('👑 精鋭狩り', 'big'); UI.banner('精鋭狩り', '— 強敵が来る —'); G.sfx.bell();
  }

  // ---------------- the bars: over each, none across the top ----------------
  H.on = () => BS.list.some((b) => b && b.hu);
  const bb0 = G.ui.bossBars;
  G.ui.bossBars = function (list) { if (list && list.some((b) => b && b.hu)) return; return bb0.apply(this, arguments); };

  // ---------------- where each stands, shown from the first to the last (pokobi, 2026-12-23) ----------------
  // its shape in gold, through walls and from afar (its larger parts drawn again over everything: laid beside its body, not in it, as a
  // shared game sends a body by its nodes). In plain sight near you its bar over it says it; past the bar's reach, off the screen or
  // behind a wall a crown with the distance does (enemies.js E.edgeMark)
  H.LIT = { wall: 0.34, far: 0.2, D: 25, N: 28 };
  const LIT = new Map(), CP = new THREE.Vector3();
  function lightUp(b) {
    const mat = G.enemies.huntMat(), grp = new THREE.Group(), all = [];
    b.root.updateMatrixWorld(true);
    b.root.traverse((o) => {
      const m = o.isMesh && (Array.isArray(o.material) ? o.material[0] : o.material);
      if (!m || !o.geometry || o.isInstancedMesh || o.isSkinnedMesh || m.transparent || m.blending === THREE.AdditiveBlending) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      all.push([o, o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis()]);
    });
    for (const [o] of all.sort((p, q) => q[1] - p[1]).slice(0, H.LIT.N)) {
      const x = new THREE.Mesh(o.geometry, mat); x.matrixAutoUpdate = false; x.matrix = o.matrixWorld; x.userData.of = o;
      x.renderOrder = 4; x.castShadow = false; x.raycast = () => {}; grp.add(x);
    }
    grp.visible = false; G.scene.add(grp);
    return { grp, mat, k: 0, t: 0, want: 0, at: performance.now() };
  }
  const putOut = (b, f) => { G.scene.remove(f.grp); f.mat.dispose(); LIT.delete(b); };
  function shine() {
    const live = BS.all().filter((b) => b && b.hu && !b.dead && b.root);
    for (const [b, f] of LIT) if (!live.includes(b)) putOut(b, f);
    for (const b of live) {
      let f = LIT.get(b); if (!f) LIT.set(b, (f = lightUp(b)));
      const now = performance.now(), dt = Math.min(0.1, (now - f.at) / 1000); f.at = now; f.t -= dt;
      if (f.t <= 0) {
        f.t = 0.2; CP.set(b.pos.x, (b.pos.y || 0) + (b.y || 0) + ((b.J && b.J.height) || 2) * 0.6, b.pos.z);
        f.want = !G.world.los(G.camera.position, CP) ? H.LIT.wall : CP.distanceTo(G.camera.position) > H.LIT.D ? H.LIT.far : 0;
      }
      f.k = U.damp(f.k, b.root.visible ? f.want : 0, 8, dt);
      f.mat.opacity = f.k; f.grp.visible = b.root.visible && f.k > 0.01;
      if (f.grp.visible) for (const x of f.grp.children) { x.visible = x.userData.of.visible; x.matrixWorldNeedsUpdate = true; }
    }
  }
  const cl0 = BS.clear;
  BS.clear = function () { for (const [b, f] of LIT) putOut(b, f); return cl0.apply(this, arguments); };
  const ub0 = G.enemies.updateBars;
  G.enemies.updateBars = function () { const r = ub0.apply(this, arguments); if (LIT.size || H.on() || (BS.active && BS.active.hu)) shine(); return r; };

  // ---------------- one falls ----------------
  const df0 = BS.defeated;
  BS.defeated = function (b) {
    if (!b || !b.hu) return df0.apply(this, arguments);
    b._gone = true;
    if (!BS.list.some((q) => q && !q._gone)) { BS.list = []; BS.bigOwner = null; BS.active = null; }
    else BS.active = BS.list.find((q) => q && !q._gone) || null;
    if (auth()) H.felled(b);
  };
  // (counted as it is killed, as any foe is: the area does not wait for its body to sink - pokobi, 2026-12-21)
  const kl0 = BS.Boss.prototype.kill;
  // (its coins on every screen: each falls on all of them, coop/client.js)
  BS.Boss.prototype.kill = function () {
    const r = kl0.apply(this, arguments);
    // (where it fell, told at once: with the last of them the area is cleared in this same frame, lastblow.js)
    if (this.hu && this.dead && G.LastBlow) G.LastBlow.fell({ pos: this.pos.clone().setY(this.hu.fy || 0) });
    if (this.hu && !this._paid) { this._paid = true; if (G.game.stage === 'elite') G.combat.coins(Math.round(H.payOf(G.game.area)), this.pos.clone().setY((this.hu.fy || 0) + 1.2)); }
    if (this.hu && auth()) H.felled(this);
    return r;
  };
  H.felled = function (b) {
    const GM = G.game, O = GM.objective; if (!O || O.kind !== 'elite') return;
    const q = H.plan, e = q && q.list.find((x) => x.b === b);
    if (e) { if (e.down) return; e.down = true; }
    if (b._fell) return; b._fell = true;
    O.down++;
  };
})();
