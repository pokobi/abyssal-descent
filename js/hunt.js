'use strict';
// The elite hunt (精鋭狩り, areas.js AR.TYPES elite): no waves and no lesser foes. Two great foes, 覇種 (three from area 15 on), and one
// 覇者 are set about the area: each where it is furthest from the others and from where you come in, the 覇者 the furthest of all; the
// compass shows each by a crown (ui.js). As the fight begins all of them wake at once (2026-12-18; until then each kept to its lair
// until someone came near or struck it): the ground breaks under each, it rises, roars and comes for you, wherever you go.
// Their health is a share of all an ordinary fight of the same area would bring (game.js GM.foeBudget: the waves' own budget, the area's
// toughness and the players' share of more foes, GM.partyHp): 覇種 H.SHARE[1] each (H.SHARE3 when three), 覇者 H.SHARE[2]. Bigger and
// harder, with mutations and skills of their own; a bullet alone does not make them flinch (a crit or a blast does: combat.js). The 覇者
// leaves a chest of the third tier where it falls. The look: the body sunk black with gold veins beating in it, the eyes and the mouth
// gold, a gold and black murk at the feet, the 覇者 crowned; their bars framed in gold (css). Their bodies: any of the area's foes that walk.
(function () {
  const H = (G.Hunt = {});
  const U = G.U, V = U.V;
  // (2026-12-18: 2.0 of the budget between them, not 1.3 - an ordinary fight's foes come to 1.1-1.4 of it once its chance elites are
  // counted, and these few are shot one at a time, their heads large)
  H.SHARE = [0, 0.55, 0.9]; H.SHARE3 = 0.4;
  H.SIZE = [1, 1.5, 1.8]; H.DMG = [1, 1.5, 1.7]; H.MUTS = [0, 2, 3]; H.SKILLS = [0, 1, 2];
  H.LAIR = 8; H.WAKE = 30; H.CALL = 45; H.RISE = 1.8;
  H.NAME = ['', '覇種', '覇者'];
  H.HEAVY = { brute: 1, golem: 1, beetle: 1, knight: 1 };
  H.lesser = (n) => (n >= 15 ? 3 : 2); // (how many 覇種)

  // ---------------- health: a share of the area's budget ----------------
  // all the foes of an ordinary fight of area n together, in health (the waves' budget is in foes' weights: a weight is 100 health)
  H.total = function (n) {
    const GM = G.game, P = G.player, B = GM.foeBudget(n), L0 = G.Run.enemyLv(n);
    const perLv = (G.Nums.foeHp(L0 - 1) + G.Nums.foeHp(L0)) / 2; // (an ordinary foe comes at its level or one above)
    return B.budget * 100 * perLv * Math.max(0.3, 1 + (P.stats.enemyHp || 0)) * GM.areaMods.hp * GM.partyHp();
  };
  H.shareOf = (tier, three) => (tier === 2 ? H.SHARE[2] : three ? H.SHARE3 : H.SHARE[1]);

  // ---------------- the kinds: the area's own foes that walk ----------------
  // Any foe of the area that goes on foot (2026-12-18: the heavy bodies alone were ogres and little else until deep), a heavy body
  // twice as often. Not those that split (their halves would outlive the hunt) nor those that only stand behind others.
  function kinds(n) {
    const pool = G.game.enemyPool(n).filter((p) => !p[0].flyer && !p[0].hover && !p[0].special && p[0].plan !== 'worm' && !p[0].split && p[0].ai !== 'support');
    return pool.map((p) => [p[0], p[1] * (H.HEAVY[p[0].plan] || p[0].big ? 2 : 1)]);
  }

  // ---------------- where they wait ----------------
  // Open floor you can walk to, with room round it for a big body (rc cells each way at much the same height, and head room), away from
  // the room you come in by. Then the furthest such place from where you come in (the 覇者), and each next one as far as can be from all
  // the places taken so far, where you come in among them. Looked at every second cell.
  H.spots = function (w, k, start) {
    const out = [];
    if (!w || !w.nf) return out;
    const Wn = w.Wn, Dn = w.Dn, N = w.N, L = w.L || 1;
    const ok = (i) => i >= 0 && !w.nb[i] && w.nf[i] > -50 && (!w.reachMask || w.reachMask[i]) && !(w.npen && w.npen[i] > 0.4);
    let cand = [];
    // (nothing over it lower than need: first room for the whole of it, else for a lesser foe)
    const over = [], low = (x, y, z, need) => { over.length = 0; w.query(x - 0.8, y + 1.9, z - 0.8, x + 0.8, y + need, z + 0.8, over); return over.some((c) => !c.navIgnore); };
    for (const [rc, need] of [[2, 5.8], [1, 5.8], [2, 3.4], [1, 3.4], [0, 0]]) {
      cand = [];
      for (let l = 0; l < L; l++) for (let z = rc; z < Dn - rc; z += 2) for (let x = rc; x < Wn - rc; x += 2) {
        const i = l * N + z * Wn + x;
        if (!ok(i)) continue;
        const y = w.nf[i], cx = x - w.xo + 0.5, cz = z - w.zo + 0.5;
        if (w.nc && w.nc[i] - y < need) continue;
        if (G.Arrival && G.Arrival.near && G.Arrival.near(cx, cz, 8)) continue;
        let room = true;
        for (let dz = -rc; dz <= rc && room; dz++) for (let dx = -rc; dx <= rc; dx++) {
          if (!dx && !dz) continue;
          const j = w.navIdx(cx + dx, cz + dz, y + 0.5);
          if (!ok(j) || Math.abs(w.nf[j] - y) > 0.5) { room = false; break; }
        }
        if (room && !(need && low(cx, y, cz, need))) cand.push(cx, y, cz);
      }
      if (cand.length >= 3 * (k + 1)) break;
    }
    const nC = cand.length / 3; if (!nC) return out;
    const pts = [[start.x, start.y || 0, start.z]], best = new Float32Array(nC).fill(Infinity);
    for (let s = 0; s < k; s++) {
      const p = pts[pts.length - 1];
      let bi = -1, bd = -1;
      for (let c = 0; c < nC; c++) {
        const dx = cand[c * 3] - p[0], dy = cand[c * 3 + 1] - p[1], dz = cand[c * 3 + 2] - p[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < best[c]) best[c] = d;
        if (best[c] > bd) { bd = best[c]; bi = c; }
      }
      if (bi < 0 || bd <= 0) break;
      pts.push([cand[bi * 3], cand[bi * 3 + 1], cand[bi * 3 + 2]]);
      out.push({ x: cand[bi * 3], y: cand[bi * 3 + 1], z: cand[bi * 3 + 2] });
    }
    return out;
  };

  // ---------------- the area ----------------
  H.setup = function (n) {
    const GM = G.game, w = G.world, nL = H.lesser(n), N = nL + 1;
    const O = GM.objective = { kind: 'elite', title: '精鋭狩り', icon: '👑', waves: [], wave: 1, total: N, spawned: 0, killed: 0, targets: N, placed: 0, down: 0, missed: 0 };
    const live = () => G.enemies.list.filter((e) => e.alive && e.hunt);
    O.text = () => `覇種と覇者を倒せ — <b>${O.down}/${O.targets}</b>`;
    O.sub = () => { const a = live().filter((e) => e.lair && e.lair.awake).length; return a ? `目覚めた覇種・覇者 <b>${a}</b>体` : '眠っている'; };
    O.segs = () => { const l = live().sort((a, b) => a.hunt - b.hunt); return Array.from({ length: O.targets }, (_, i) => { if (i < O.down) return { w: 1, k: 1 }; const e = l[i - O.down]; return { w: 1, k: e ? U.clamp(1 - e.hp / Math.max(1, e.maxHp), 0, 0.99) : 0, cur: !!(e && e.lair && e.lair.awake) }; }); };
    O.progress = () => O.down / Math.max(1, O.targets);
    const start = w.spawn ? { x: w.spawn.x, y: G.player.pos.y, z: w.spawn.z } : G.player.pos;
    const spots = H.spots(w, N, start);
    O.missed = N - spots.length;
    // (the frenzy of a fight that drags on counts from the foes there are, game.js updateEnrage: these few stand for a whole fight's)
    { const B = GM.foeBudget(n); O.foes = Math.max(N, Math.min(GM.FOE_MAX, Math.round(B.budget / B.avgW))); }
    // (no such place at all: anywhere you can walk to, so that there is something to beat)
    if (!spots.length) { const c = w.randomOpenCell(GM.arng, (x, z, idx) => !w.reachMask || w.reachMask[idx]); if (c) spots.push({ x: c.x, y: c.y, z: c.z }); }
    const rng = new G.RNG((GM.seed ^ U.hashStr('hunt' + n)) >>> 0), ks = kinds(n), total = H.total(n), lv = G.Run.enemyLv(n) + 1;
    const P = G.player, perLv = G.Nums.foeHp(lv - 1) * Math.max(0.3, 1 + (P.stats.enemyHp || 0)), usedPlan = {};
    spots.forEach((s, i) => {
      // (no two of one body in an area, while there are bodies left to choose from)
      const fresh = ks.filter((p) => !usedPlan[p[0].plan]), tier = i === 0 ? 2 : 1, def = rng.weighted(fresh.length ? fresh : ks, (p) => p[1])[0];
      usedPlan[def.plan] = 1;
      const hp = H.shareOf(tier, nL >= 3) * total;
      const e = GM.spawnEnemy({ at: s, def, lv, hpMul: hp / (def.hp * perLv), scale: H.SIZE[tier], dmgMul: H.DMG[tier], noMut: true });
      if (!e) return;
      H.arm(e, tier, V(s.x, s.y, s.z));
      O.placed++; O.spawned++;
      // (the area drawn for the skilled foe that drops its stone, foeskill.js FS.planned: the 覇者 is it)
      const FS = G.FoeSkill;
      if (tier === 2 && FS && e.fsk && GM.run && FS.planned(n, 'elite') && !(GM.run.fsk && GM.run.fsk.a === n)) { e.fsk.noStone = false; GM.run.fsk = { a: n, id: e.fsk.id, got: 0 }; }
    });
    O.targets = O.total = O.placed; // (what is there is what there is to beat)
  };
  // a great foe made of a foe just made: its rank, name, mutations, skills, lair and look
  H.arm = function (e, tier, home) {
    e.hunt = tier; e.elite = true; // (an elite to everything that asks: boons, the executioner's blade, the loot - not its own make-up, see H.dress)
    e.def = Object.assign({}, e.def, { name: H.NAME[tier] + ' ' + e.def.name });
    giveMuts(e, H.MUTS[tier]);
    giveSkills(e, H.SKILLS[tier]);
    e.lair = { home: home.clone(), awake: false, t0: G.game.time, goal: null, wait: U.rand(0.5, 3), go: 0 };
    e.state = 'chase'; e.stateT = 0; e.model.inner.position.y = 0; e.model.group.scale.setScalar(1);
    e.eyeUp = Math.min(e.height * 0.7, H.FIT.eye);
    H.dress(e, tier);
  };
  // ---------------- through doors made for lesser foes ----------------
  // The ways foes take are laid out for a body of ordinary size (world.js: 1.9 m of head room, a cell's width). Half as big again and
  // more, it stuck at every arch and low beam. So what is over its path does not stop it above H.FIT.h, and where its full width makes no
  // headway it draws its shoulders in, to H.FIT.r at the least, and spreads them again once there is room. (Not while it strikes: a
  // charge still ends at the wall.)
  // (h: less than the 1.9 m itself - on a stair it stands up to a step over the cell's floor the head room was measured from)
  H.FIT = { h: 1.4, r: 0.6, eye: 2.2 };
  const EPf = G.enemies.Enemy.prototype, po0 = EPf.pushOut, near = [];
  EPf.pushOut = function (dx, dz, y0, y1) {
    if (!this.hunt || this.flyer) return po0.call(this, dx, dz, y0, y1);
    const R = this.radius, lo = Math.min(R, H.FIT.r), k = G.game.time - (this._rimT || -9) < 0.4 ? 0 : this._fit === undefined ? 1 : this._fit, x0 = this.pos.x, z0 = this.pos.z, want = Math.hypot(dx, dz);
    y1 = Math.min(y1, this.pos.y + H.FIT.h);
    let hit;
    this.radius = lo + (R - lo) * k;
    try { hit = po0.call(this, dx, dz, y0, y1); } finally { this.radius = R; }
    // (coming down off a rim beside a stair, enemies.js: drawn in at once, or the sides of the stair throw it back up)
    if (k === 0) this._fit = 0;
    if (hit && want > 1e-4 && !this.attackState && ((this.pos.x - x0) * dx + (this.pos.z - z0) * dz) / want < want * 0.35) this._fit = Math.max(0, k - want * 0.5);
    else if (k < 1) {
      const k2 = Math.min(1, k + 0.002 + want * 0.25), r = (lo + (R - lo) * k2) * 0.8, p = this.pos;
      near.length = 0; G.world.query(p.x - r, y0, p.z - r, p.x + r, y1, p.z + r, near);
      if (!near.some((c) => Math.hypot(p.x - U.clamp(p.x, c.x0, c.x1), p.z - U.clamp(p.z, c.z0, c.z1)) < r)) this._fit = k2;
    }
    return hit;
  };
  function giveMuts(e, k) {
    const D = G.Depth; if (!D || !k) return;
    const pool = U.shuffle(D.MUTS.filter((m) => m.id !== 'splitter')); // (no lesser foes come of them)
    e.mut = {};
    for (let i = 0; i < Math.min(k, pool.length); i++) { e.mut[pool[i].id] = true; G.save.mark('items', 'mut_' + pool[i].id); }
    e.mutT = U.rand(2, 5);
    e.mutIcons = Object.keys(e.mut).map((id) => D.MUT_BY_ID[id].icon).join('');
    e.mutCol = D.MUT_BY_ID[Object.keys(e.mut)[0]].col;
    if (e.mut.hardshell) { e.maxShield = Math.max(e.maxShield || 0, Math.round(e.maxHp * 0.6)); e.shield = e.maxShield; }
  }
  // its skills (foeskill.js): taken by turns, and no skill stone when it falls (the area's own skilled foe is another)
  function giveSkills(e, k, ids) {
    const FS = G.FoeSkill; if (!FS || !k) return;
    if (!ids) {
      const d = e.def, first = FS.choose(e);
      const all = [first, ...(FS.TABLE[d.id] || []), ...(FS.TABLE[d.plan] || []), 'groundpound', 'shockwave', 'spikes'];
      ids = [...new Set(all)].filter((id) => id && FS.SK[id] && G.SKILL_BY_ID[id] && G.SKILL_BY_ID[id].rarity !== 'mythic' && (!e.flyer || FS.SK[id].fly)).slice(0, k);
    }
    if (!ids.length) return;
    e.fsk = { id: ids[0], ids, cd: U.rand(FS.FIRST_CD[0], FS.FIRST_CD[1]), cast: 0, noStone: true };
    FS.foes.add(e);
  }

  // ---------------- asleep, waking, rising ----------------
  const EP = G.enemies.Enemy.prototype, up0 = EP.update, an0 = EP.animate;
  EP.update = function (dt) {
    const L = this.lair;
    if (!L || !this.alive || this.dying) return up0.call(this, dt);
    if (!L.awake) return sleep(this, L, dt);
    if (this._riseT !== undefined) { const C = G.combat; C.updateStatus(this, dt); if (!this.alive) return; this.atkCd -= dt * G.game.enemyTimeScale; this.physics(dt * G.game.enemyTimeScale, 0, 0, 0); this.animate(dt); this.updateHits(); return; }
    return up0.call(this, dt);
  };
  function sleep(e, L, dt) {
    const C = G.combat, P = G.player, GM = G.game;
    C.updateStatus(e, dt);
    if (!e.alive) return;
    const sdt = dt * GM.enemyTimeScale;
    e.flinch = Math.max(0, e.flinch - sdt * 3); e.atkCd -= sdt; e.stateT -= sdt;
    // (2026-12-18: all of them wake as the fight begins, wherever they are, as the foes of any fight come for you at once - not at
    // H.WAKE of you any more: asleep and wandering they looked like foes that had not seen you)
    if (!(G.Arrival && G.Arrival.safe && G.Arrival.safe()) || e.lastHitT > L.t0) { H.wake(e); return; }
    // round its lair at a slow walk, standing a while at each place
    let mx = 0, mz = 0;
    const st = e.st;
    if (!(st.stun > 0 || st.frozen > 0 || st.root > 0)) {
      if (L.wait > 0) L.wait -= sdt;
      else if (!L.goal) {
        const a = Math.random() * 6.283, r = U.rand(2, H.LAIR), x = L.home.x + Math.cos(a) * r, z = L.home.z + Math.sin(a) * r;
        if (G.enemies.walkOk(x, z, L.home.y) && Math.abs(G.world.navFloor(x, z, L.home.y + 0.5) - L.home.y) < 0.8) { L.goal = V(x, L.home.y, z); L.go = 0; }
      } else {
        const dx = L.goal.x - e.pos.x, dz = L.goal.z - e.pos.z, d = Math.hypot(dx, dz);
        L.go += sdt;
        if (d < 0.8 || L.go > 8) { L.goal = null; L.wait = U.rand(2, 5); } else { mx = dx / d; mz = dz / d; }
      }
    }
    if (mx || mz) e.yaw += U.wrapAngle(Math.atan2(mx, mz) - e.yaw) * Math.min(1, sdt * 2.5);
    e.physics(sdt, mx, mz, e.speed * 0.32);
    e.animate(dt);
    e.updateHits();
  }
  // it wakes: the ground breaks, it rises and roars, and wakes those asleep within H.CALL of it
  H.wake = function (e) {
    const L = e.lair; if (!L || L.awake) return;
    L.awake = true; e.atkCd = Math.max(e.atkCd || 0, H.RISE + 0.4);
    H.rise(e);
    for (const o of G.enemies.list) if (o !== e && o.alive && o.lair && !o.lair.awake && o.pos.distanceTo(e.pos) < H.CALL) H.wake(o);
  };
  // the rising (every screen: a guest is told of it, coop/host.js)
  H.rise = function (e) {
    e._riseT = 0; e._roared = false;
    // (the first to rise in an area: the hunt is told as a wave's coming is - game.js GM.waveCue - once, on every screen)
    if (G.world && !G.world._huntCue) { G.world._huntCue = 1; cue(G.world, G.sfx.bell); }
    const f = e.pos.clone();
    if (G.vfx && G.vfx.quake) G.vfx.quake(f, 3.2 + e.radius * 2.2, null);
    G.fx.decal(V(f.x, f.y + 0.02, f.z), V(0, 1, 0), 'crack', e.radius * 3.2, true);
    if (G.world && G.world.mats) G.fx.debris(V(f.x, f.y + 0.4, f.z), G.world.mats.rock || G.world.mats.floor, 10, 0.24, 7);
    G.fx.smoke(f.clone().setY(f.y + 0.3), 16, 2.2, 0x14100a, 1.2, 1.6);
    G.sfx.rumble && G.sfx.rumble(0.9, 1.1);
    const P = G.player; if (P.addShake && P.pos.distanceTo(f) < 26) P.addShake(0.25 * (1 - P.pos.distanceTo(f) / 26));
  };
  // the hunt's own words and bell: not over the area's banner while it can still be read, after it (the bell taken as it was when the
  // rising was told - a guest's is the host's, heard through fxsync.js, coop/client.js). Given in a body's frame (tick), as the rising
  // itself is: on the host its bell is sent on from there.
  let cueP = null;
  const cue = (w, bell) => { cueP = { w, bell }; };
  function cueTick() {
    const q = cueP; if (!q) return;
    if (G.world !== q.w || !G.game.run) { cueP = null; return; }
    const UI = G.ui, b = UI.el && UI.el.banner;
    if (b && b.classList.contains('show') && performance.now() < (UI.bannerUntil || 0)) return;
    cueP = null;
    UI.feed('👑 精鋭狩り', 'big'); UI.banner('精鋭狩り', '— 覇種と覇者が目覚めた —'); if (q.bell) q.bell.call(G.sfx);
  }
  const ease = (k) => 1 - Math.pow(1 - k, 3);
  EP.animate = function (dt) {
    if (!this.hunt) return an0.call(this, dt);
    const T = this._riseT;
    if (T !== undefined) {
      // (out of the broken ground: from half sunk, up in the first part; then it roars)
      this._riseT = T + dt;
      const k = Math.min(1, this._riseT / (H.RISE * 0.55));
      this.wind = this._riseT < H.RISE * 0.55 ? 0.6 * k : Math.max(0, 1 - (this._riseT - H.RISE * 0.55) / (H.RISE * 0.45));
      if (!this._roared && this._riseT > H.RISE * 0.55) { this._roared = true; G.sfx.monster(this.pos, 'roar', (this.def.pitch || 1) * (this.hunt === 2 ? 0.62 : 0.72), 1); G.fx.ring(this.pos.clone().setY(this.pos.y + 0.1), this.radius * 4, 0xd8a640, 0.7); }
      if (this._riseT >= H.RISE) { this._riseT = undefined; this.wind = 0; this.model.inner.position.y = 0; }
      else this.model.inner.position.y = -(1 - ease(k)) * this.height * 0.55;
      if (Math.random() < dt * 30) { const a = Math.random() * 6.283, r = this.radius * U.rand(0.6, 1.4); G.fx.add.spawn(this.pos.x + Math.cos(a) * r, this.pos.y + 0.1, this.pos.z + Math.sin(a) * r, 0, U.rand(1.5, 3.5), 0, U.rand(0.6, 1.1), 0.12, 0.02, 1, 0.72, 0.25, 1, -0.8, 0.6); }
    }
    const r = an0.call(this, dt);
    if (this.alive) tick(this, dt);
    return r;
  };

  // ---------------- the look ----------------
  // the gold that beats in the black: one clock for every body (set each frame), each body's own strength
  const HT = { value: 0 };
  const VEIN_V = 'varying vec3 vHuP;\n';
  const VEIN_F = `varying vec3 vHuP; uniform float uHuT; uniform float uHuK;
float huVein(vec3 p) { vec3 q = p * 5.5; return sin(q.x + 1.7 * sin(q.y * 0.83 + 0.4)) * sin(q.y * 1.13 + 1.9 * sin(q.z * 0.71)) * sin(q.z * 0.97 + 1.3 * sin(q.x * 1.21)); }
// (how far the nearest line is, in metres: the field over how steeply it runs - as thin on a finger as on a shield, no blots where two cross)
float huDist(vec3 p) { const float h = 0.006; float n = huVein(p); vec3 g = vec3(huVein(p + vec3(h, 0., 0.)), huVein(p + vec3(0., h, 0.)), huVein(p + vec3(0., 0., h))) - n; return abs(n) / max(length(g) / h, 0.9); }
`;
  const VEIN_ADD = `
  { float n = huDist(vHuP); float vein = 1.0 - smoothstep(0.003, 0.011, n); float wide = 1.0 - smoothstep(0.0, 0.05, n);
    float beat = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(uHuT * 2.6 - vHuP.y * 3.5), 3.0);
    totalEmissiveRadiance += (vec3(1.0, 0.5, 0.1) * vein * (0.35 + 0.95 * beat) + vec3(1.0, 0.36, 0.05) * wide * 0.1 * beat) * uHuK; }
`;
  function veins(m, k) {
    const hk = { value: k };
    m.userData.huK = hk;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uHuT = HT; sh.uniforms.uHuK = hk;
      sh.vertexShader = VEIN_V + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHuP = position;');
      sh.fragmentShader = VEIN_F + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + VEIN_ADD);
    };
    m.customProgramCacheKey = () => 'huntVein';
    m.needsUpdate = true;
  }
  let crownM = null, crownG = null, glowM = null;
  function crown(e) {
    if (!crownM) {
      crownM = new THREE.MeshStandardMaterial({ color: 0xc89a3a, metalness: 0.85, roughness: 0.32, emissive: 0x5a3608, emissiveIntensity: 1 });
      const parts = [];
      const band = new THREE.CylinderGeometry(0.34, 0.31, 0.16, 24, 1, true); parts.push(band);
      const rim = new THREE.TorusGeometry(0.335, 0.025, 6, 32); rim.rotateX(Math.PI / 2); rim.translate(0, -0.08, 0); parts.push(rim);
      const rim2 = rim.clone(); rim2.translate(0, 0.16, 0); parts.push(rim2);
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2, tall = i % 2 ? 0.16 : 0.26;
        const sp = new THREE.ConeGeometry(0.06, tall, 4); sp.translate(0, 0.08 + tall / 2, 0); sp.translate(Math.sin(a) * 0.33, 0, Math.cos(a) * 0.33); parts.push(sp);
        if (!(i % 2)) { const b = new THREE.SphereGeometry(0.035, 8, 6); b.translate(Math.sin(a) * 0.33, 0.08 + tall + 0.02, Math.cos(a) * 0.33); parts.push(b); }
      }
      crownG = parts;
      glowM = new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xffc050, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    }
    const g = new THREE.Group();
    for (const p of crownG) { const m = new THREE.Mesh(p, crownM); m.raycast = () => {}; g.add(m); }
    const gl = new THREE.Sprite(glowM); gl.scale.setScalar(1.6); gl.raycast = () => {}; g.add(gl);
    g.scale.setScalar(Math.max(0.9, e.radius * 0.9));
    return g;
  }
  // Every body made dark with the gold in it: its own materials (mkMats makes them for it), any it shares with others copied first and
  // kept as its own. Done before the body is first drawn (H.setup runs in the area's warm-up; a guest's or a restored one as it is made,
  // the shaders made at boot with the samples, H.sample).
  H.dress = function (e, tier) {
    if (e._hd) return; e._hd = true;
    e.hunt = tier;
    const M = e.model.M, own = new Set(M.all);
    if (e.ring) { e.model.group.remove(e.ring); e.ring.geometry.dispose(); e.ring.material.dispose(); e.ring = null; } // (the elite's band: not theirs)
    e.model.group.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || own.has(o.material) || o.userData.tgtHull || o.userData.rime) return;
      const m = o.material; if (m.transparent || m.blending === THREE.AdditiveBlending || !m.isMeshStandardMaterial) return;
      const c = m.clone(); o.material = c; M.all.push(c); own.add(c);
    });
    const k = tier === 2 ? 1.25 : 1;
    for (const m of M.all) {
      if (!m.isMeshStandardMaterial || m.transparent) continue;
      if (m === M.eye) { m.emissive.setHex(0xffc040); m.emissiveIntensity = 3.4; continue; }
      m.color.multiplyScalar(0.13); if (m.emissive) m.emissive.setHex(0x000000);
      m.roughness = Math.min(1, m.roughness + 0.1);
      if (m === M.dark) { m.emissive.setHex(0xffa830); m.emissiveIntensity = 1.6; continue; } // (in the mouth and the throat: gold)
      veins(m, k);
    }
    // (its bar and name over the body as it really stands: a body made bigger stands further over its height than the bar's gap,
    // enemies.js E.updateBars)
    e._huTop = Math.max(e.height, topOf(e.model));
    e.barPos = () => BV.set(e.pos.x, e.pos.y + e._huTop + 0.35, e.pos.z);
    if (tier === 2) { const c = crown(e); c.position.y = e._huTop + 0.45; e.model.group.add(c); e._huCrown = c; }
    e._mistT = 0;
  };
  const BV = new THREE.Vector3(), TB = new THREE.Box3(), TB2 = new THREE.Box3();
  // the top of a body over its feet as it stands now (its solid parts: no glow, no see-through veil, not the crown over it)
  function topOf(m, skip) {
    const g = m.group; g.updateMatrixWorld(true); TB.makeEmpty();
    g.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry || (skip && o.parent === skip) || o.userData.tgtHull || !o.material || Array.isArray(o.material) || o.material.transparent || o.material.blending === THREE.AdditiveBlending) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      TB.union(TB2.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    return TB.isEmpty() ? 0 : TB.max.y - g.position.y - (m.inner ? m.inner.position.y : 0);
  }
  // each frame of a living one: the beat, the murk at its feet, the crown turning over its head
  function tick(e, dt) {
    HT.value = G.game.time;
    cueTick();
    const cam = G.camera; if (!cam) return;
    const d2 = cam.position.distanceToSquared(e.pos); if (d2 > 70 * 70) return;
    e._mistT = (e._mistT || 0) - dt;
    if (e._mistT <= 0) {
      e._mistT = 0.05;
      const R = e.radius * 1.3, a = Math.random() * 6.283, r = R * Math.sqrt(Math.random()), x = e.pos.x + Math.cos(a) * r, z = e.pos.z + Math.sin(a) * r;
      G.fx.norm.spawn(x, e.pos.y + 0.15, z, Math.cos(a) * 0.3, U.rand(0.15, 0.45), Math.sin(a) * 0.3, U.rand(1.4, 2.2), 0.5 * R, 1.4 * R, 0.05, 0.04, 0.03, 0.55, -0.05, 1.2);
      if (Math.random() < 0.6) G.fx.add.spawn(x, e.pos.y + 0.1, z, 0, U.rand(0.3, 0.9), 0, U.rand(0.8, 1.5), 0.07, 0.01, 1, 0.66, 0.2, 0.9, -0.2, 0.8);
    }
    // (the top as it moves - a club swung up, a head thrown back: the highest it has stood, read twice a second)
    if (e._riseT === undefined && G.game.time - (e._huTopT || -9) > 0.5) { e._huTopT = G.game.time; e._huTop = Math.max(e._huTop || e.height, topOf(e.model, e._huCrown)); }
    if (e._huCrown) { const c = e._huCrown; c.rotation.y += dt * 0.6; c.position.y = crownUp(e, c, cam, dt) + e.model.inner.position.y + Math.sin(G.game.time * 1.8) * 0.06; } // (down with the body as it rises)
  }
  // The crown over its bar on the screen, clear of it: the bar is drawn up from a point over the body (E.updateBars) a set number of
  // pixels high, and so as many metres high as those pixels are at that far. Its size read twice a second.
  function crownUp(e, c, cam, dt) {
    const base = e._huTop + 0.35, b = e.bar;
    let up = e._huTop + 0.35;
    if (b && b.el) {
      if (e._huBarEl !== b.el || G.game.time - (e._huBarT || -9) > 0.5) { e._huBarEl = b.el; e._huBarT = G.game.time; e._huBarPx = b.el.getBoundingClientRect().height || 0; }
      BV.set(e.pos.x, e.pos.y + base, e.pos.z).applyMatrix4(cam.matrixWorldInverse);
      const z = -BV.z, k = cam.projectionMatrix.elements[5];
      if (z > 0.1 && k > 0) up = Math.max(up, base + (e._huBarPx + 8) * 2 * z / (k * innerHeight));
    }
    // (and over the sign of the skill it uses, foeskill.js marks: as big as it is drawn there)
    if (G.FoeSkill && G.FoeSkill.foes.has(e)) up = Math.max(up, e.height + 1.05 + U.clamp(0.36 + cam.position.distanceTo(e.pos) * 0.012, 0.4, 0.85) / 2);
    up += c.scale.y * 0.3 + 0.06; // (its foot and the glow round it, and its bob)
    e._huUp = e._huUp === undefined ? up : e._huUp + (up - e._huUp) * Math.min(1, dt * 6);
    return e._huUp;
  }
  // a dressed body of each heavy kind and the crown, for the warm-up to make their shaders once (enemies.js warmSamples)
  H.sample = function () {
    const g = new THREE.Group(), seen = new Set();
    for (const d of G.ENEMIES || []) {
      if (!H.HEAVY[d.plan] || d.variant !== 'normal' && !d.fields || seen.has(d.plan)) continue; seen.add(d.plan);
      try { const m = G.enemies.buildModel(d, { scale: 1 }); const fake = { model: m, height: m.h, radius: m.r }; H.dress(fake, 2); g.add(m.group); } catch (e) { /* made when it first comes */ }
    }
    return g;
  };
  const ws0 = G.enemies.warmSamples;
  if (ws0) G.enemies.warmSamples = function () { const g = ws0.apply(this, arguments); try { g.add(H.sample()); } catch (e) { /* ignore */ } return g; };

  // ---------------- one falls ----------------
  H.felled = function (e) {
    const GM = G.game, O = GM.objective; if (!O || O.kind !== 'elite') return;
    O.down++; // (its word is the elite's: combat.js)
    if (e.hunt === 2 && O.placed > 0) {
      const w = G.world, at = { pos: e.pos.clone(), yaw: e.yaw };
      setTimeout(() => { if (G.world === w && GM.run) GM.spawnChestNear(2, at); }, 900);
    }
  };

  // ---------------- a mid-area save (midsave.js) ----------------
  H.save = (e) => (e.hunt ? [e.hunt, +e.lair.home.x.toFixed(2), +e.lair.home.y.toFixed(2), +e.lair.home.z.toFixed(2), e.lair.awake ? 1 : 0, e.fsk && e.fsk.ids ? e.fsk.ids : []] : 0);
  H.restore = function (e, s) {
    if (!Array.isArray(s)) return;
    const tier = s[0] === 2 ? 2 : 1;
    e.hunt = tier; e.elite = true;
    e.def = Object.assign({}, e.def, { name: H.NAME[tier] + ' ' + e.def.name });
    if (s[5] && s[5].length) giveSkills(e, s[5].length, s[5]);
    // (the 覇者 that was to drop the area's stone still is: H.setup)
    { const r = G.game.run && G.game.run.fsk; if (tier === 2 && e.fsk && r && r.a === G.game.area && !r.got) e.fsk.noStone = false; }
    e.eyeUp = Math.min(e.height * 0.7, H.FIT.eye);
    e.lair = { home: V(s[1], s[2], s[3]), awake: !!s[4], t0: G.game.time, goal: null, wait: 1, go: 0 };
    H.dress(e, tier);
  };
})();
