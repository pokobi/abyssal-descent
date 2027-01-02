'use strict';
// Foes that use a skill. Now and then (one in every FS.EVERY areas, at a place in the run drawn from its seed) one of an area's foes
// comes as an elite that has learnt a skill, one of the skills you can learn yourself. It uses it on you, and when it falls the skill
// drops out of it as a 刻石 (skillstone.js): take it up and the skill is yours. With the shrines of trial (shrine.js) these are the ways
// to a skill that cost no coin.
// Which foe knows what (FS.TABLE) follows how it fights: a hound runs at you, an imp throws fire, a shaman calls lightning. Every cast is
// warned of first (0.75 - 1.3 s): the foe winds up (its own wind-up pose), the skill's element gathers at it, the place it will strike is
// marked on the floor (a circle, or lanes), and the same sound rises before each of them. A foe with a skill wears its sign over its head
// in a small iron frame and its element trails from it; its name says what it uses ("火球使い・…") and its bar carries a 技 chip.
// What it can do as a foe is held to a foe's measure: about as hard as the strongest blow of a foe of that depth, once in 6 - 10 s.
// No foe is given a skill that only strengthens itself, nor one that would be unfair from a foe (time slowed, invisibility, a kill
// outright), nor a ミシック one.
// How a skill hits is worked out on each screen for its own player (FS.fire: a sweep along lanes, a circle, a field that pulls or
// slows), as each screen's copy of a foe's shot hits its own player; the host (or a solo game) decides when and where, the others are
// told (coop/sync.js 'fsc'). Projectiles and lingering ground go through combat.js as any foe's do (they are shared already).
// The roll of which wave foe becomes it does not draw from the area's spawning stream any more than before (the elite roll is drawn as
// always, only its answer is taken as yes), and which areas have one is a hash of the run's seed: nothing of the fields' building moves.
(function () {
  const FS = (G.FoeSkill = {});
  const V3 = THREE.Vector3;
  const V = (x, y, z) => new V3(x, y, z);
  const U = G.U;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const MV = () => G.FoeMoves;   // (what a cast shows as it goes off goes by its seen: every screen has it, foemoves.js)
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ------------------------------------------------ how often
  FS.EVERY = 10;        // one foe with a skill in every this many areas (normal: 2 in a run of 21; easy: 2 in 14)
  FS.FIRST_FROM = 3;    // never before this area
  FS.CD = [6, 10];      // seconds between its casts
  FS.FIRST_CD = [2.5, 4.5];
  const KINDS = ['combat', 'elite', 'cursed', 'vault'];   // (the areas with waves of foes)

  // ------------------------------------------------ what each skill does as a foe's
  // a: how it works - rush (runs along a lane at you), leap (jumps onto a marked circle), bolt (a shot along a marked lane), strike
  // (from above onto a marked circle), zone (ground that lingers on a marked circle), nova (a ring out of itself), lanes (the floor
  // breaks along marked lanes). k: its blow against the depth's measure (see power). col: the colour of its warning and its trail.
  // trail: what trails from its body. fly: a flyer can use it.
  const SK = FS.SK = {
    dash:          { a: 'rush', len: 13, hw: 0.95, sp: 21, wind: 0.85, k: 1.4, knock: 7, col: 0xc8bca0, trail: 'dust' },
    sk_shieldrush: { a: 'rush', len: 11, hw: 1.15, sp: 17, wind: 0.95, k: 1.6, knock: 11, col: 0xc8bca0, trail: 'dust', bash: true },
    lunge:         { a: 'rush', len: 9, hw: 0.85, sp: 19, wind: 0.8, k: 1.5, knock: 4, col: 0xb03028, trail: 'blood', heal: 0.3 },
    leap:          { a: 'leap', r: 3.4, air: 0.6, wind: 0.8, k: 1.7, col: 0xd8d0a0, trail: 'spark', elem: 'shock', style: 'emp' },
    fireball:      { a: 'bolt', proj: 'fireball', sp: 17, boom: 2.4, wind: 0.85, k: 1.5, col: 0xd86020, trail: 'ember', elem: 'fire', fly: true },
    icespear:      { a: 'bolt', proj: 'icespear', sp: 27, wind: 0.8, k: 1.5, col: 0x80b8d8, trail: 'frost', elem: 'frost', slow: 1.6, fly: true },
    waterbolt:     { a: 'bolt', proj: 'waterorb', sp: 19, boom: 2.0, wind: 0.8, k: 1.4, col: 0x6a98a8, trail: 'drip', elem: 'water', fly: true },
    spear:         { a: 'bolt', proj: 'spear', sp: 30, wind: 0.85, k: 1.7, col: 0xc8b890, trail: 'dust', fly: true },
    chain:         { a: 'strike', r: 2.6, wind: 1.0, k: 1.7, col: 0xc8d8f0, trail: 'spark', elem: 'shock', bolt: 'lightning', fly: true },
    meteor:        { a: 'strike', r: 3.6, wind: 1.3, k: 2.0, col: 0xd86020, trail: 'ember', elem: 'fire', bolt: 'meteor', fly: true },
    firestorm:     { a: 'zone', kind: 'fire', r: 3.6, dur: 4.5, dps: 0.34, wind: 1.0, col: 0xd86020, trail: 'ember', elem: 'fire', fly: true },
    toxic:         { a: 'zone', kind: 'poison', r: 3.8, dur: 5, dps: 0.3, wind: 1.0, col: 0x7a8a30, trail: 'drip', elem: 'poison', fly: true },
    sk_acid:       { a: 'zone', kind: 'acid', r: 3.5, dur: 4.5, dps: 0.32, wind: 1.05, col: 0x8a9a30, trail: 'drip', elem: 'poison', rain: true, fly: true },
    arrowrain:     { a: 'zone', kind: 'arrowrain', r: 3.6, dur: 3.2, dps: 0.42, wind: 1.1, col: 0xc8b890, trail: 'dust', fly: true },
    gravity:       { a: 'zone', kind: 'gravity', r: 4.2, dur: 3.2, dps: 0.24, wind: 1.05, col: 0x504860, trail: 'dark', pull: 3.4, fly: true },
    whirlpool:     { a: 'zone', kind: 'whirl', r: 4.0, dur: 3.4, dps: 0.3, wind: 1.0, col: 0x5a8898, trail: 'drip', elem: 'water', pull: 2.6, fly: true },
    grasp:         { a: 'zone', kind: 'grasp', r: 3.2, dur: 3.0, dps: 0.24, wind: 1.0, col: 0x3a3040, trail: 'dark', slow: 1.2, fly: true },
    frostnova:     { a: 'nova', r: 5.2, wind: 1.0, k: 1.3, col: 0x80b8d8, trail: 'frost', elem: 'frost', style: 'ice', slow: 2.2, fly: true },
    drain:         { a: 'nova', r: 5.0, wind: 1.0, k: 1.25, col: 0xa02828, trail: 'blood', style: 'blood', heal: 0.12, fly: true },
    groundpound:   { a: 'lanes', n: 3, spread: 0.34, len: 10, hw: 0.85, sp: 22, wind: 0.95, k: 1.5, col: 0xb89a70, trail: 'dust', spikes: 'rock' },
    spikes:        { a: 'lanes', n: 1, len: 14, hw: 1.0, sp: 24, wind: 0.95, k: 1.75, col: 0xb89a70, trail: 'dust', spikes: 'rock' },
    shockwave:     { a: 'lanes', n: 1, len: 11, hw: 2.1, sp: 20, wind: 0.9, k: 1.4, col: 0xc8bca0, trail: 'dust', wave: true, knock: 8 },
  };
  // the colour of each one's warning on the floor: bright and of its element, as the other foes' are (FX.telegraph glows it as heat
  // unless it is bluer than red - frost and water). col stays the colour of its trail and its blast
  const TC = { dash: 0xe08a3a, sk_shieldrush: 0xe08a3a, shockwave: 0xe08a3a, groundpound: 0xe07a30, spikes: 0xe07a30, spear: 0xe0a040, arrowrain: 0xe0a040,
    lunge: 0xd03830, drain: 0xd03030, leap: 0xffd860, chain: 0xffd860, fireball: 0xf06020, meteor: 0xf06020, firestorm: 0xf06020,
    icespear: 0x80c8ff, frostnova: 0x80c8ff, waterbolt: 0x58b0e0, whirlpool: 0x58b0e0, toxic: 0xa8c830, sk_acid: 0xb8d030, gravity: 0xa050f0, grasp: 0x9040d0 };
  for (const k in TC) SK[k].tc = TC[k];
  // which foe knows which (by the foe's own id first, then by its kind of body); its element's own ones come first
  const TABLE = FS.TABLE = {
    hound: ['dash', 'lunge'], imp: ['fireball', 'firestorm'], skeleton: ['spear', 'sk_shieldrush'], slime: ['toxic', 'waterbolt'], bat: ['drain', 'chain'],
    spider: ['leap', 'toxic'], brute: ['groundpound', 'leap'], gargoyle: ['shockwave', 'meteor'], beetle: ['sk_shieldrush', 'dash'], wraith: ['grasp', 'drain'],
    mushroom: ['toxic', 'sk_acid'], golem: ['spikes', 'shockwave'], shaman: ['chain', 'gravity'], mantis: ['lunge', 'dash'], worm: ['spikes', 'groundpound'],
    ff_ghoul: ['lunge'], ff_miner: ['groundpound'], ff_scarecrow: ['firestorm'], ff_knight: ['sk_shieldrush'], ff_pikeman: ['spear', 'dash'], ff_archer: ['arrowrain'],
    ff_drowned: ['whirlpool', 'grasp'], ff_leech: ['drain'], ff_smith: ['fireball', 'firestorm'], ff_seraph: ['meteor', 'chain'], ff_lineman: ['chain'], ff_rover: ['shockwave'],
    ff_sentinel: ['spikes'], ff_icewarden: ['frostnova', 'icespear'], ff_rockwarden: ['meteor', 'spikes'], ff_rimewraith: ['icespear', 'frostnova'], ff_hookwraith: ['grasp'],
    ff_voidray: ['gravity'], ff_crow: ['drain'], ff_vulture: ['drain'], ff_bonecrawler: ['leap'], ff_gravecaller: ['grasp', 'gravity'], ff_sinker: ['gravity'],
    ff_cloudguard: ['shockwave', 'chain'], ff_orebeetle: ['sk_shieldrush'], ff_slag: ['groundpound', 'firestorm'],
    ff_turnkey: ['groundpound', 'spear'], ff_stoker: ['fireball', 'firestorm'],
    ff_robber: ['fireball', 'firestorm'], ff_dog: ['dash', 'lunge'], ff_jailer: ['grasp', 'sk_shieldrush'], ff_prisoner: ['groundpound', 'spikes'],
    ff_lost: ['dash', 'lunge'], ff_wiring: ['chain'],
    ff_netman: ['spear'], ff_lion: ['dash'],
    ff_treant: ['groundpound', 'spikes'], ff_orbspider: ['toxic', 'leap'],
    ff_drone: ['chain'], ff_bouncer: ['groundpound', 'dash'],
    ff_spacesuit: ['shockwave', 'gravity'], ff_parasite: ['leap', 'toxic'],
    ff_mannequin: ['dash', 'lunge'], ff_guard: ['chain'],
    ff_sporeman: ['toxic', 'spikes'], ff_toad: ['leap', 'grasp'],
    ff_halfman: ['grasp', 'gravity'], ff_block: ['groundpound', 'leap'],
  };
  const BY_VARIANT = { fire: ['fireball', 'firestorm', 'meteor'], frost: ['icespear', 'frostnova'], venom: ['toxic', 'sk_acid'], storm: ['chain', 'leap'], tide: ['waterbolt', 'whirlpool'], shadow: ['grasp', 'gravity'], bone: ['spikes', 'spear'], crystal: ['icespear', 'spikes'], abyss: ['gravity', 'meteor'] };
  // a foe's name with what it uses (as 覇者・ is written): 火球使い・…
  const PREFIX = { dash: '疾駆', sk_shieldrush: '盾突進', lunge: '吸血刃', leap: '雷跳', fireball: '火球', icespear: '氷槍', waterbolt: '水弾', spear: '投槍', chain: '連鎖雷', meteor: '隕石', firestorm: '火災旋風', toxic: '毒霧', sk_acid: '腐食雨', arrowrain: '矢の雨', gravity: '重力', whirlpool: '渦潮', grasp: '亡者の手', frostnova: '氷輪', drain: '吸命', groundpound: '地裂', spikes: '針の山', shockwave: '衝撃波' };
  FS.prefix = (id) => (PREFIX[id] || (G.SKILL_BY_ID[id] ? G.SKILL_BY_ID[id].name : id)) + '使い・';

  // ------------------------------------------------ which areas have one (a hash of the run's seed: the same on every screen)
  const h01 = (s) => { const x = U.hashStr(String(s)); return ((Math.imul(x ^ (x >>> 15), 2246822519) ^ (x >>> 13)) >>> 0) / 4294967296; };
  // the areas of block b (every n areas) it may fall in, and the one drawn (never the block's last: room to pass on to the next)
  FS.blockPick = function (n, every, salt, first) {
    const R = G.Run, GM = G.game, b = Math.floor((n - 1) / every), a0 = b * every + 1, a1 = Math.min(a0 + every - 1, R.areas());
    const cands = [];
    for (let m = Math.max(a0, first); m <= a1; m++) if (!R.isBoss(m) && !R.isPrep(m)) cands.push(m);
    if (!cands.length) return null;
    const h = h01((GM.seed >>> 0) + ':' + salt + ':' + b);
    return { from: cands[Math.floor(h * Math.max(1, cands.length - 1))], cands };
  };
  // does area n (entered as kind) have it: the drawn area, or the first after it in the block that could take it, when the ones from
  // the drawn one on could not (a room, a shop: read from the route the run took)
  FS.blockHas = function (n, kind, every, salt, first, ok) {
    const GM = G.game; if (!GM.run || GM.tutorial || !ok(kind)) return false;
    const p = FS.blockPick(n, every, salt, first); if (!p || n < p.from || !p.cands.includes(n)) return false;
    const route = GM.route || [];
    for (const m of p.cands) { if (m >= n) break; if (m >= p.from && ok(route[m - 1])) return false; }
    return true;
  };
  FS.planned = (n, kind) => FS.blockHas(n, kind, FS.EVERY, 'foeskill', FS.FIRST_FROM, (k) => KINDS.includes(k));

  // ------------------------------------------------ the one wave foe that becomes it
  let PL = null;
  function plan() {
    const GM = G.game; if (!GM.run || GM.tutorial) return null;
    const key = (GM.seed >>> 0) + ':' + GM.area + ':' + (GM.route || []).length;
    if (PL && PL.key === key) return PL;
    PL = { key, done: !!(GM.run.fsk && GM.run.fsk.a === GM.area), at: Infinity };
    if (FS.planned(GM.area, GM.stage)) {
      const O = GM.objective, tot = (O && O.total) || 6;
      PL.at = Math.max(1, Math.floor(tot * (0.2 + 0.35 * h01((GM.seed >>> 0) + ':fskat:' + GM.area))));
      PL.on = true;
    }
    return PL;
  }
  FS.plan = plan;
  // (tests/foeskill_test.js: the plan made again, the area's state changed)
  FS._resetPlan = () => { PL = null; };
  const GM0 = G.game, sp0 = GM0.spawnEnemy;
  GM0.spawnEnemy = function (opts) {
    const o = opts || {}, Pl = plan();
    if (!Pl || !Pl.on || Pl.done || !o.wave || o.elite || o.mark || o.grave || o.at) return sp0.apply(this, arguments);
    const O = GM0.objective;
    if (((O && O.spawned) || 0) < Pl.at) return sp0.apply(this, arguments);
    // (this one comes as an elite: the elite roll is drawn as always, only its answer is taken as yes)
    const r = GM0.arng, own = Object.prototype.hasOwnProperty.call(r, 'chance'), ch = r.chance;
    let first = true;
    r.chance = function (p) { const v = ch.call(this, p); if (first) { first = false; return true; } return v; };
    let e;
    try { e = sp0.apply(this, arguments); } finally { if (own) r.chance = ch; else delete r.chance; }
    if (e && FS.arm(e)) Pl.done = true;
    return e;
  };

  // ------------------------------------------------ giving a foe its skill
  FS.foes = new Set();
  // the skill a foe of this kind gets here: its element's first, then its kind's; one you do not have yet before one you have
  FS.choose = function (e) {
    const d = e.def, P = G.player;
    const list = [...(BY_VARIANT[d.variant] || []), ...(TABLE[d.base || d.id] || []), ...(TABLE[d.plan] || [])];
    const valid = [...new Set(list)].filter((id) => SK[id] && G.SKILL_BY_ID[id] && G.SKILL_BY_ID[id].rarity !== 'mythic' && (!e.flyer || SK[id].fly));
    const pool = valid.length ? valid : (e.flyer ? ['chain', 'fireball'] : ['spikes', 'dash']).filter((id) => G.SKILL_BY_ID[id]);
    if (!pool.length) return null;
    const owned = new Set((P.skills || []).filter(Boolean).map((s) => s.id));
    const fresh = pool.filter((id) => !owned.has(id));
    const from = fresh.length ? fresh : pool;
    // (its own element's skill when it has one; otherwise drawn by the area)
    const lead = (BY_VARIANT[d.variant] || []).filter((id) => from.includes(id));
    const pickFrom = lead.length ? lead : from;
    return pickFrom[Math.floor(h01((G.game.seed >>> 0) + ':fskpick:' + G.game.area + ':' + d.id) * pickFrom.length)];
  };
  // give it (the host / solo: id chosen here; a guest: told which by the host)
  FS.arm = function (e, id) {
    id = id || FS.choose(e); if (!id || !SK[id]) return false;
    e.fsk = { id, cd: rnd(FS.FIRST_CD[0], FS.FIRST_CD[1]), cast: 0 };
    if (!e._rep) e.def = Object.assign({}, e.def, { name: FS.prefix(id) + e.def.name });
    // (the run remembers that this area's one was given, and whether its stone has dropped: a run resumed here neither gives a second
    // nor loses the one given)
    const GM = G.game; if (!e._rep && GM.run) GM.run.fsk = { a: GM.area, id, got: 0 };
    FS.foes.add(e);
    return true;
  };
  // a guest's copy of a foe the host gave one (coop/client.js, from the foe's row)
  FS.mark = function (e, id) { if (e && id && SK[id] && !e.fsk) { e.fsk = { id, cd: 99, cast: 0 }; FS.foes.add(e); } };
  // its chip on the health bar (enemies.js updateBars): 技, and by name "〇〇を使う"
  FS.chip = function (e) { const d = e.fsk && G.SKILL_BY_ID[e.fsk.id]; return d ? ['技', '#c8a660', d.name + 'を使う'] : null; };

  // ------------------------------------------------ the measure of its blow
  // about as hard as the strongest blow of a foe of this depth: half its own, half what a foe of 16 base damage does where it is
  const power = (e, k) => { const d = Math.max(4, e.def.dmg || 16); return (e.dmg + e.dmg * 16 / d) / 2 * (k || 1); };
  FS.power = power;
  const floorY = (x, z, y) => { const w = G.world; const f = w ? w.floorBelow(x, y + 1.6, z) : -100; return f > -50 && f > y - 6 ? f : y; };
  const walkable = (x, z, y) => {
    const w = G.world; if (!w || !w.nf) return false;
    const i = w.navIdx(x, z, y + 1); if (i < 0 || w.nb[i] || !(w.nf[i] > -50)) return false;
    if (w.reachMask && !w.reachMask[i]) return false;
    return Math.abs(w.nf[i] - y) < 1.2;
  };

  // ------------------------------------------------ starting a cast (enemies.js tryAttack, wrapped below)
  // can it cast now, and where: the attack state's data, or null
  function can(e, S, tgt, toT, distH) {
    const dy = toT.y, w = G.world;
    if (!e.hasLOS || tgt.probe || e._deep) return null;
    const f = Math.hypot(toT.x, toT.z) || 1, dir = V(toT.x / f, 0, toT.z / f);
    switch (S.a) {
      case 'rush': {
        if (e.flyer || distH < 3.5 || distH > S.len - 1 || Math.abs(dy) > 1.3 || e.barredFrom(tgt)) return null;
        // (along the floor to you and a little past: as far as it is walked and level)
        const a = e.pos.clone(); let len = 0;
        for (let s = 1; s <= Math.min(S.len, distH + 3); s += 0.5) { const x = a.x + dir.x * s, z = a.z + dir.z * s; if (!walkable(x, z, a.y)) break; len = s; }
        if (len < Math.min(distH, 4)) return null;
        return { a, b: a.clone().addScaledVector(dir, len), dir, len, lockYaw: true };
      }
      case 'leap': {
        if (e.flyer || distH < 4 || distH > 14 || Math.abs(dy) > 2.5) return null;
        const c = tgt.pos.clone().addScaledVector(tgt.vel || V(), 0.25); c.y = floorY(c.x, c.z, tgt.pos.y);
        if (!walkable(c.x, c.z, c.y)) return null;
        return { c, from: e.pos.clone(), lockYaw: true };
      }
      case 'bolt': {
        if (distH < 4.5 || distH > 30) return null;
        const from = e.centerPos(); from.y += e.height * 0.12;
        const to = tgt.eye ? tgt.eye.clone() : tgt.pos.clone().setY(tgt.pos.y + 1.3);
        const d = to.clone().sub(from), L = d.length(); d.divideScalar(L || 1);
        const g0 = V(from.x, floorY(from.x, from.z, e.pos.y), from.z);
        return { from, d, L, g0, lockYaw: true };
      }
      case 'strike': case 'zone': {
        if (distH > (S.a === 'zone' ? 24 : 26)) return null;
        const c = tgt.pos.clone().addScaledVector(tgt.vel || V(), S.a === 'strike' ? 0.2 : 0.1); c.y = floorY(c.x, c.z, tgt.pos.y);
        if (Math.abs(c.y - tgt.pos.y) > 2) c.copy(tgt.pos);
        return { c };
      }
      case 'nova': {
        // (a flyer's ring spreads on the floor under it: from as high as it flies (2.5 - 4.5 m), with you on that floor)
        if (distH > S.r - 0.8 || Math.abs(dy) > (e.flyer ? 5.2 : 2)) return null;
        const c = e.pos.clone(); c.y = floorY(c.x, c.z, e.pos.y + (e.flyer ? 0 : 0.2));
        if (e.flyer && (e.pos.y - c.y > 5.2 || Math.abs(tgt.pos.y - c.y) > 1.2)) return null;
        return { c };
      }
      case 'lanes': {
        if (e.flyer || distH > S.len - 1 || Math.abs(dy) > 1.3) return null;
        const a = e.pos.clone().addScaledVector(dir, e.radius * 0.8), ls = [];
        for (let i = 0; i < S.n; i++) {
          const ang = (i - (S.n - 1) / 2) * (S.spread || 0), c = Math.cos(ang), s = Math.sin(ang), dd = V(dir.x * c - dir.z * s, 0, dir.x * s + dir.z * c);
          let len = 0; for (let q = 1; q <= S.len; q += 0.5) { if (!walkable(a.x + dd.x * q, a.z + dd.z * q, a.y)) break; len = q; }
          if (len >= 3) ls.push({ d: dd, len });
        }
        if (!ls.length) return null;
        return { a, ls, lockYaw: true };
      }
    }
    return null;
  }
  const EP = G.enemies.Enemy.prototype, try1 = EP.tryAttack, upd1 = EP.updateAttack;
  EP.tryAttack = function (tgt, toT, distH) {
    const f = this.fsk;
    if (f && !this._rep && f.cd <= 0 && this.state !== 'spawn' && this.atkCd <= 0.6 && !this.ally && tgt && !tgt.decoy) {
      if (f.ids) f.id = f.ids[f.cast % f.ids.length]; // (more than one: taken by turns - the elite hunt's, hunt.js)
      const S = SK[f.id], A = S && can(this, S, tgt, toT, distH);
      if (A) {
        this.attackState = Object.assign({ kind: 'fsk', t: 0, wind: S.wind, S, id: f.id }, A);
        this.wind = 0;
        f.cd = rnd(FS.CD[0], FS.CD[1]); f.cast++;
        begin(this, S, this.attackState);
        return;
      }
    }
    return try1.call(this, tgt, toT, distH);
  };
  EP.updateAttack = function (dt, tgt, toT, distH) {
    const A = this.attackState;
    if (A && A.kind === 'fsk') return update(this, A, dt, tgt, toT, distH);
    return upd1.call(this, dt, tgt, toT, distH);
  };

  // ------------------------------------------------ the warning (the host draws the floor's marks: they reach the others by themselves)
  const ARR = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];
  const VEC = (a) => V(a[0], a[1], a[2]);
  FS.net = null;   // (co-op: sends to the others)
  const send = (e, p, k, d) => { if (FS.net) { try { FS.net({ t: 'fsc', p, i: e ? e._nid : 0, k, d }); } catch (er) { console.warn(er); } } };
  function begin(e, S, A) {
    const FX = G.fx, w = S.wind;
    let d = null;
    switch (S.a) {
      case 'rush': e.yaw = Math.atan2(A.dir.x, A.dir.z); e.tele = FX.teleLine(A.a, A.b, S.hw * 2, w, S.tc || S.col); d = { a: ARR(A.a), b: ARR(A.b) }; break;
      case 'leap': e.tele = FX.telegraph(A.c, S.r, w + S.air, S.tc || S.col); d = { c: ARR(A.c) }; break;
      case 'bolt': { const b = A.g0.clone().addScaledVector(V(A.d.x, 0, A.d.z).normalize(), Math.min(34, A.L + 4)); e.tele = FX.teleLine(A.g0, b, 1.1, w, S.tc || S.col); d = { c: ARR(A.from), b: ARR(b) }; break; }
      case 'strike': case 'zone': e.tele = FX.telegraph(A.c, S.r, w, S.tc || S.col); d = { c: ARR(A.c) }; break;
      case 'nova': e.tele = FX.telegraph(A.c, S.r, w, S.tc || S.col); d = { c: ARR(A.c) }; break;
      case 'lanes': A.tl = A.ls.map((l) => FX.teleLine(A.a, A.a.clone().addScaledVector(l.d, l.len), l.hw || S.hw * 2, w, S.tc || S.col)); e.tele = A.tl[0]; d = { a: ARR(A.a), ls: A.ls.map((l) => [Math.round(l.d.x * 1000) / 1000, Math.round(l.d.z * 1000) / 1000, l.len]) }; break;
    }
    A.wd = d; // (the warning's data. Not A.d: that is the way the bolt flies, read again when it is loosed)
    // (the cast and its first warning, kept on the foe: stopped before it strikes, its warnings go with it - stopped(), FS.tick)
    A.te = e.tele; e._fsA = A;
    windFx(e, A.id, S, d, false);
    send(e, 'w', A.id, d);
  }
  // what is seen and heard of the wind-up, on every screen: the element gathering at the foe, the sound that comes before every foe's
  // skill, and (a meteor) what is to fall seen coming down in time
  FS.winds = [];
  function windFx(e, id, S, d, remote) {
    if (G.sfx.foeSkill) G.sfx.foeSkill('wind', e ? e.pos : (d && d.c ? VEC(d.c) : null), S.elem || S.trail);
    if (e) FS.winds.push({ e, S, t: 0, dur: S.wind });
    if (S.bolt === 'meteor' && d && d.c && G.vfx.meteor) {
      const c = VEC(d.c), from = c.clone().add(V(rnd(-5, 5), 24, rnd(-5, 5))), fall = 0.75, dl = Math.max(0, S.wind - fall);
      later(dl, () => { if (e && (!e.alive || (!remote && !(e.attackState && e.attackState.kind === 'fsk')))) return; G.vfx.meteor(from, c, fall, 1.1); });
    }
    if (S.a === 'rush' && e) for (let i = 0; i < 6; i++) G.fx.dust(e.pos.clone().add(V(rnd(-0.4, 0.4), 0.05, rnd(-0.4, 0.4))), V(0, 1, 0), 0x6a6050, 1);
  }
  // (a few things timed on this screen)
  const LATER = [];
  function later(t, fn) { LATER.push({ t, fn }); }

  // ------------------------------------------------ the cast going on (host / solo)
  function update(e, A, dt, tgt, toT, distH) {
    const S = A.S, inWind = A.t < A.wind;
    A.t += dt;
    e.wind = inWind ? A.t / A.wind : 0;
    const end = (cd) => { e.attackState = null; e.atk = 0; e.wind = 0; e.atkCd = Math.max(e.atkCd, cd ?? 1.2); if (e.tele) { G.fx.endTelegraph(e.tele); e.tele = null; } if (A.tl) for (const l of A.tl) G.fx.endTeleLine && G.fx.endTeleLine(l); A.tl = null; };
    switch (S.a) {
      case 'rush': {
        if (inWind) { e.yaw = Math.atan2(A.dir.x, A.dir.z); return { x: 0, z: 0 }; }
        if (!A.go) {
          A.go = true; A.t0 = A.t; e.tele = null;
          fire(e, A.id, { s: 'sweep', a: ARR(A.a), d: [A.dir.x, A.dir.z], len: A.len, hw: S.hw, sp: S.sp, dmg: Math.round(power(e, S.k)), knock: S.knock || 0, src: 'melee', heal: S.heal || 0 });
          MV().seen('skillSound', 'rush', e.pos);
        }
        e.atk = 0.6;
        const run = A.t - A.t0, gone = e.pos.distanceTo(A.a);
        if (G.vfx.rushTrail && A.last) G.vfx.rushTrail(A.last, e.centerPos(), S.col, { w: 0.3, dur: 0.35, a: 0.5 });
        A.last = e.centerPos();
        if (gone >= A.len - 0.3 || run > A.len / S.sp + 0.35 || (e.hitWallFlag && run > 0.12)) {
          if (S.bash) MV().seen('bashEnd', e.centerPos(), e.pos);
          end(1.4); return null;
        }
        return { x: A.dir.x, z: A.dir.z, speed: S.sp };
      }
      case 'leap': {
        if (inWind) { e.yaw = Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z); return { x: 0, z: 0 }; }
        const dx = A.c.x - A.from.x, dz = A.c.z - A.from.z, hd = Math.hypot(dx, dz) || 1;
        if (!A.go) { A.go = true; A.t0 = A.t; e.leapUp((A.c.y - e.pos.y) / S.air + 0.5 * 22 * S.air, A.c, S.air); G.sfx.whoosh(0.3, 0.6); }
        const run = A.t - A.t0;
        if (!A.hit && (run >= S.air || (run > S.air * 0.5 && e.grounded))) {
          A.hit = true; e.tele = null;
          fire(e, A.id, { s: 'circle', c: ARR(A.c), r: S.r, dmg: Math.round(power(e, S.k)), knock: 7, up: 5, src: 'aoe', elem: S.elem });
        }
        if (A.hit) { if (run > S.air + 0.45) end(1.6); return { x: 0, z: 0, speed: 0 }; }
        return { x: dx / hd, z: dz / hd, speed: hd / S.air };
      }
      case 'bolt': {
        if (inWind) return { x: 0, z: 0 };
        if (!A.shot) {
          A.shot = true; e.tele = null;
          const from = A.from.clone(), vel = A.d.clone().multiplyScalar(S.sp);
          const pr = { kind: S.proj, pos: from, vel, grav: 0, owner: 'enemy', dmg: power(e, S.k), radius: S.proj === 'spear' ? 0.3 : 0.32, life: 3, attacker: e, elem: S.elem === 'shock' ? null : S.elem };
          if (S.boom) { pr.explode = S.boom; pr.info = { elem: S.elem, color: S.col }; }
          G.combat.spawnProjectile(pr);
          MV().seen('skillSound', 'throw', e.pos, S.elem);
          e.atk = 1;
        }
        if (A.t - A.wind > 0.35) end(1.2);
        return { x: 0, z: 0 };
      }
      case 'strike': case 'zone': case 'nova': {
        if (inWind) return { x: 0, z: 0 };
        if (!A.hit) {
          A.hit = true; e.tele = null; e.atk = 1;
          if (S.a === 'zone') {
            const z = G.combat.zone(A.c, S.r, S.dur, S.kind, power(e, 1) * S.dps, { enemy: true, elem: S.elem, rain: S.rain ? 1 : 0 });
            if (z && S.kind === 'acid') z.rain = true;
            fire(e, A.id, { s: 'field', c: ARR(A.c), r: S.r, dur: S.dur, pull: S.pull || 0, slow: S.slow || 0 });
          } else {
            fire(e, A.id, { s: 'circle', c: ARR(A.c), r: S.r, dmg: Math.round(power(e, S.k)), knock: S.a === 'nova' ? 6 : 3, up: 3, src: 'aoe', elem: S.elem, slow: S.slow || 0, heal: S.heal || 0 });
          }
        }
        if (A.t - A.wind > 0.4) end(1.2);
        return { x: 0, z: 0 };
      }
      case 'lanes': {
        if (inWind) return { x: 0, z: 0 };
        if (!A.hit) {
          A.hit = true; e.tele = null; A.tl = null; e.atk = 1;
          for (const l of A.ls) fire(e, A.id, { s: 'sweep', a: ARR(A.a), d: [l.d.x, l.d.z], len: l.len, hw: S.hw, sp: S.sp, dmg: Math.round(power(e, S.k)), knock: S.knock || 3, up: 4, src: 'aoe', lane: 1 });
          MV().seen('skillSound', 'slam', e.pos);
        }
        if (A.t - A.wind > 0.5) end(1.4);
        return { x: 0, z: 0 };
      }
    }
    end(); return null;
  }

  // ------------------------------------------------ what hits, on each screen for its own player
  FS.live = [];   // ({ s, ..., t (time since), hit (done with you) })
  // the host's (solo's) cast: here, and to the others
  function fire(e, id, spec) {
    send(e, 'h', id, spec);
    FS.pend.push({ e, id, spec });
  }
  FS.pend = [];
  // (a cast's strike starts in the next tick: never inside a foe's update, where the player may be stood in for another, co-op)
  function start(e, id, spec) {
    const S = SK[id]; if (!S) return;
    const L = Object.assign({ e, id, S, t: 0, hit: false }, spec);
    FS.live.push(L);
    impactFx(e, id, S, spec);
  }
  // the others are told (coop/sync.js)
  FS.remote = function (m) {
    const e = m.i ? G.enemies.list.find((x) => x._nid === m.i && x.alive) : null, S = SK[m.k]; if (!S) return;
    if (m.p === 'w') windFx(e, m.k, S, m.d, true);
    else if (m.p === 'h') start(e, m.k, m.d);
  };
  const _pv = new V3();
  function hurt(L, k) {
    const P = G.player; if (P.dead) return;
    const pos = L.c ? VEC(L.c) : L.a ? VEC(L.a) : P.pos.clone();
    const dealt = G.combat.damagePlayer(L.dmg * (k || 1), { src: L.src || 'aoe', attacker: L.e || null, pos, elem: L.elem || (L.S && L.S.elem) || undefined, blA: G.Blame.skill(L.id) });
    if (L.knock) {
      const dx = P.pos.x - pos.x, dz = P.pos.z - pos.z, l = Math.hypot(dx, dz) || 1;
      const kx = L.d ? L.d[0] * 0.7 + dx / l * 0.3 : dx / l, kz = L.d ? L.d[1] * 0.7 + dz / l * 0.3 : dz / l;
      P.vel.x += kx * L.knock; P.vel.z += kz * L.knock; if (L.up) P.vel.y = Math.max(P.vel.y, L.up);
    }
    if (L.slow) { P.st.slow = Math.max(P.st.slow || 0, L.slow); P.st.slowLv = Math.max(P.st.slowLv || 1, 2); }
    // (a draining blow feeds the foe that dealt it: only where that foe is the real one, the host's or a solo game's)
    if (L.heal && L.e && !L.e._rep && L.e.alive && dealt > 0) { L.e.hp = Math.min(L.e.maxHp, L.e.hp + L.e.maxHp * L.heal); G.fx.blood && G.fx.blood(L.e.centerPos(), null, 0x6a1010, 4); }
    if (P.addShake) P.addShake(0.25, pos);
  }
  // you, in the open to a sweep (enemies.js E.openAt): to where the floor began to break (lanes), or to the foe as it goes by you (a rush)
  function inOpen(L, along) {
    const P = G.player, k = L.lane ? 0 : clamp(along, 0, L.len);
    return G.enemies.openAt(V(L.a[0] + L.d[0] * k, L.a[1], L.a[2] + L.d[1] * k), { pos: P.pos, eye: P.chestPos() });
  }
  function tickLive(dt) {
    const P = G.player, p = P.pos;
    for (let i = FS.live.length - 1; i >= 0; i--) {
      const L = FS.live[i]; L.t += dt;
      if (L.s === 'sweep') {
        const ax = L.a[0], az = L.a[2], dx = L.d[0], dz = L.d[1];
        const front = Math.min(L.len, L.sp * L.t), rx = p.x - ax, rz = p.z - az, along = rx * dx + rz * dz, side = Math.abs(rx * dz - rz * dx);
        if (!L.hit && side < L.hw + 0.3 && along > -0.6 && along < L.len + 0.8 && front >= along - 0.9 && front <= along + 1.6 && Math.abs(p.y - L.a[1]) < 1.8 && inOpen(L, along)) { L.hit = true; hurt(L); }
        if (L.lane) laneFx(L, front);
        // (the streak behind one that rushes: on the page that works it out it is drawn as it goes, above)
        else if (L.e && L.e._rep && L.e.alive && front < L.len) { const c = L.e.centerPos(); if (G.vfx.rushTrail && L.last) G.vfx.rushTrail(L.last, c, L.S.col, { w: 0.3, dur: 0.35, a: 0.5 }); L.last = c; }
        if (front >= L.len && L.t > L.len / L.sp + 0.15) FS.live.splice(i, 1);
      } else if (L.s === 'circle') {
        if (!L.hit) {
          L.hit = true;
          const c = VEC(L.c), d = Math.hypot(p.x - c.x, p.z - c.z);
          // (out of the sky: whoever is over it, in its way, too)
          if (L.S.a === 'strike' && G.enemies.inFall(p, c, L.r + 0.35, { up: 2.4, top: L.S.bolt === 'meteor' ? undefined : 30 })) hurt(L, 1 - 0.35 * clamp(d / (L.r + 0.35), 0, 1));
          else if (d < L.r + 0.35 && p.y - c.y < 2.4 && p.y - c.y > -1.6 && (!G.world || G.world.los(c.clone().setY(c.y + 0.6), P.pos.clone().setY(P.pos.y + 1)))) hurt(L, 1 - 0.35 * clamp(d / (L.r + 0.35), 0, 1));
        }
        FS.live.splice(i, 1);
      } else if (L.s === 'field') {
        const c = VEC(L.c), dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz);
        if (d < L.r && Math.abs(p.y - c.y) < 2.2 && !P.dead) {
          if (L.pull && d > 0.5) { const k = L.pull * (0.45 + 0.55 * (1 - d / L.r)); P.vel.x += dx / d * k * dt * 6; P.vel.z += dz / d * k * dt * 6; }
          if (L.slow) { P.st.slow = Math.max(P.st.slow || 0, 0.35); P.st.slowLv = Math.max(P.st.slowLv || 1, 3); }
        }
        if (L.t >= L.dur) FS.live.splice(i, 1);
      } else FS.live.splice(i, 1);
    }
  }
  // the floor breaking along a lane as its front passes (spikes of rock; a shockwave is one wave drawn at once, impactFx)
  function laneFx(L, front) {
    if (!L.S.spikes) return;
    L.fx = L.fx || 0;
    while (L.fx < front && L.fx < L.len) {
      L.fx += 1.2;
      const x = L.a[0] + L.d[0] * L.fx, z = L.a[2] + L.d[1] * L.fx, y = floorY(x, z, L.a[1]);
      if (G.vfx.spikes) G.vfx.spikes([V(x, y, z)], { kind: L.S.spikes, r: Math.min(1.1, L.hw + 0.1), h: 0.9 + 0.5 * Math.random(), n: 2, dur: 0.5 });
      if (Math.random() < 0.5) G.fx.dust(V(x, y + 0.1, z), V(0, 1, 0), 0x7a6a52, 2);
    }
  }
  // what is seen and heard at the moment it hits
  function impactFx(e, id, S, s) {
    const VX = G.vfx, FX = G.fx, c = s.c ? VEC(s.c) : null;
    if (S.a === 'leap' && c) {
      if (VX.nova) VX.nova(c, S.r, 0.16, { style: 'shock', dome: false, walls: 1.1 });
      if (FX.debris && G.world && G.world.mats) FX.debris(c.clone().add(V(0, 0.3, 0)), G.world.mats.rock, 7, 0.2, 6);
      FX.dust(c, V(0, 1, 0), 0x8a7a60, 12); if (FX.decal) FX.decal(c.clone().setY(c.y + 0.02), V(0, 1, 0), 'crack', S.r * 1.4, true);
      for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28; FX.lightning(c.clone().add(V(0, 0.2, 0)), c.clone().add(V(Math.cos(a) * S.r * 0.9, 0.1, Math.sin(a) * S.r * 0.9)), 0xd8d0a0); }
      G.sfx.explosion(c, 0.45); G.sfx.zap && G.sfx.zap(c);
    } else if (S.bolt === 'lightning' && c) {
      const top = c.clone().add(V(rnd(-1.5, 1.5), 16, rnd(-1.5, 1.5)));
      FX.lightning(top, c, 0xd8e4ff); FX.lightning(top.clone().add(V(0.6, -3, 0.3)), c.clone().add(V(rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6))), 0xc0d0f0);
      if (e && !e._dead) FX.lightning(e.centerPos(), e.centerPos().add(V(0, 3, 0)), 0xc0d0f0);
      if (VX.nova) VX.nova(c, S.r, 0.14, { style: 'emp', dome: false, walls: 1.1 });
      FX.flash(c.clone().setY(c.y + 2), 0xc8d8ff, 9, 0.15, 18); if (FX.decal) FX.decal(c.clone().setY(c.y + 0.02), V(0, 1, 0), 'scorch', S.r * 1.2, true);
      G.sfx.zap && G.sfx.zap(c); G.sfx.explosion(c, 0.35);
    } else if (S.bolt === 'meteor' && c) {
      if (VX.fireball) VX.fireball(c.clone().setY(c.y + 0.3), S.r);
      if (FX.debris && G.world && G.world.mats) FX.debris(c.clone().add(V(0, 0.4, 0)), G.world.mats.rock, 10, 0.25, 8);
      if (FX.decal) FX.decal(c.clone().setY(c.y + 0.02), V(0, 1, 0), 'scorch', S.r * 1.7, true);
      G.sfx.explosion(c, 0.9); if (G.player.addShake) G.player.addShake(Math.max(0, 0.7 - G.player.pos.distanceTo(c) * 0.03), c);
    } else if (S.a === 'zone' && c) {
      if (VX.nova) VX.nova(c, S.r, 0.3, { style: S.kind === 'fire' ? 'fire' : S.kind === 'gravity' || S.kind === 'grasp' ? 'dark' : 'shock', dome: false });
      if (S.kind === 'fire' && FX.fireBurst) FX.fireBurst(c.clone(), S.r * 0.6);
      G.sfx.magic(c, S.kind === 'gravity' || S.kind === 'grasp' ? 'dark' : undefined);
    } else if (S.a === 'nova' && c) {
      if (VX.nova) VX.nova(c, S.r, 0.3, { style: S.style, walls: 1.1 });
      if (S.style === 'ice' && FX.iceBurst) FX.iceBurst(c.clone().setY(c.y + 0.8), 18, 6, 0.12);
      G.sfx.magic(c, S.style === 'blood' ? 'dark' : undefined);
    } else if (S.a === 'lanes' && s.lane && S.wave && VX.wave && s.a) {
      const a = VEC(s.a), f = V(s.d[0], 0, s.d[1]);
      VX.wave(a, f, s.len, s.hw * 2, s.sp, { col: S.col });
      FX.dust(a, V(0, 1, 0), 0x8a7a60, 10);
    } else if (S.a === 'lanes' && s.lane && s.a) {
      const a = VEC(s.a); FX.dust(a, V(0, 1, 0), 0x8a7a60, 10); if (FX.debris && G.world && G.world.mats) FX.debris(a.clone().add(V(0, 0.3, 0)), G.world.mats.rock, 5, 0.18, 5);
    }
  }

  // ------------------------------------------------ the sign over its head and the trail of its element
  const SIGN = new Map();
  function signTex(id) {
    if (SIGN.has(id)) return SIGN.get(id);
    const def = G.SKILL_BY_ID[id], S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    // (an iron frame, its plate dark, a rim of old gold worn through to the iron in places; the skill's sign in it)
    const r = S * 0.4;
    g.beginPath(); g.arc(S / 2, S / 2, r + 7, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,0.55)'; g.fill();
    const gr = g.createRadialGradient(S / 2, S / 2 - 8, 4, S / 2, S / 2, r); gr.addColorStop(0, '#2c2722'); gr.addColorStop(1, '#14110e');
    g.beginPath(); g.arc(S / 2, S / 2, r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    g.lineWidth = 5; g.strokeStyle = '#8e7448'; g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = '#d4b47a'; g.beginPath(); g.arc(S / 2, S / 2, r - 3, Math.PI * 1.1, Math.PI * 1.75); g.stroke();
    g.strokeStyle = '#3a3026'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, r + 3, 0, Math.PI * 2); g.stroke();
    g.font = (S * 0.44) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const key = def && G.Icons && G.Icons.split ? G.Icons.split(String(def.icon)).find((q) => typeof q !== 'string') : null;
    g.globalAlpha = 0.92;
    if (key) G.Icons.drawIcon(g, key.key, S * 0.26, S * 0.26, S * 0.48); else if (def) g.fillText(def.icon, S / 2, S / 2 + 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    SIGN.set(id, t);
    return t;
  }
  function signOf(e) {
    if (e._fsSign) return e._fsSign;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex(e.fsk.id), transparent: true, depthWrite: false, opacity: 0.95 }));
    sp.scale.set(0.5, 0.5, 1); sp.renderOrder = 3;
    G.scene.add(sp); e._fsSign = sp;
    return sp;
  }
  // (for warmup.js: the sign's material, made once before the first skilled foe)
  FS.warmObj = function (id) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex(id), transparent: true, depthWrite: false, opacity: 0.95 })); sp.position.y = 1; return sp; };
  function dropSign(e) { if (e._fsSign) { G.scene.remove(e._fsSign); e._fsSign.material.dispose(); e._fsSign = null; } }
  const TRAIL = {
    ember: (x, y, z) => G.fx.add.spawn(x, y, z, rnd(-0.15, 0.15), rnd(0.5, 1.1), rnd(-0.15, 0.15), rnd(0.5, 0.9), 0.035, 0.012, 1.0, 0.5, 0.18, 0.9, -0.3, 0.5),
    frost: (x, y, z) => G.fx.norm.spawn(x, y, z, rnd(-0.1, 0.1), rnd(-0.2, 0.05), rnd(-0.1, 0.1), rnd(0.8, 1.3), 0.12, 0.35, 0.78, 0.84, 0.88, 0.3, 0.05, 0.6),
    drip: (x, y, z) => G.fx.drops.spawn(x, y, z, 0, -0.5, 0, 0.6, 0.012, 0.34, 0.4, 0.36, 9.8, 0.3, 0.02),
    spark: (x, y, z) => G.fx.add.spawn(x, y, z, rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1), 0.12, 0.02, 0.008, 0.85, 0.9, 1.0, 1, 0, 2),
    dark: (x, y, z) => G.fx.norm.spawn(x, y, z, rnd(-0.1, 0.1), rnd(0.2, 0.5), rnd(-0.1, 0.1), rnd(0.8, 1.3), 0.1, 0.3, 0.06, 0.05, 0.07, 0.55, -0.05, 0.5),
    blood: (x, y, z) => G.fx.drops.spawn(x, y, z, 0, -0.4, 0, 0.6, 0.012, 0.3, 0.05, 0.04, 9.8, 0.3, 0.02),
    dust: (x, y, z) => G.fx.norm.spawn(x, y, z, rnd(-0.2, 0.2), rnd(0.1, 0.3), rnd(-0.2, 0.2), rnd(0.7, 1.1), 0.1, 0.28, 0.42, 0.38, 0.32, 0.4, 0.05, 0.6),
  };
  function marks(dt) {
    const cam = G.camera, P = G.player;
    for (const e of FS.foes) {
      if (!e.alive || e.dying || !e.model || !G.enemies.list.includes(e)) { dropSign(e); FS.foes.delete(e); continue; }
      const sp = signOf(e), hidden = e.state === 'spawn' || e.burrowed || e.cloakOn;
      sp.visible = !hidden;
      sp.position.set(e.pos.x, e.pos.y + e.height + 1.05, e.pos.z);
      // (a little larger as it is farther, so it can be told from afar; never more than a hand's width at arm's length)
      const d = cam ? cam.position.distanceTo(sp.position) : 10, s = clamp(0.36 + d * 0.012, 0.4, 0.85);
      sp.scale.set(s, s, 1);
      // its element trailing from it (near enough to be seen), more while it winds up
      if (!hidden && d < 45) {
        const S = SK[e.fsk.id], fn = TRAIL[S && S.trail], rate = (e.attackState && e.attackState.kind === 'fsk' ? 26 : 5) * dt;
        if (fn) for (let i = 0; i < 3 && (i < rate || Math.random() < rate - i); i++) {
          const a = Math.random() * 6.283, rr = e.radius * rnd(0.4, 0.9);
          fn(e.pos.x + Math.cos(a) * rr, e.pos.y + e.height * rnd(0.25, 0.85), e.pos.z + Math.sin(a) * rr);
        }
      }
    }
    // the wind-ups: the element gathers at the foe (drawn in toward its front, at the height it holds its blow)
    for (let i = FS.winds.length - 1; i >= 0; i--) {
      const W = FS.winds[i]; W.t += dt;
      const e = W.e; if (!e || !e.alive || W.t > W.dur) { FS.winds.splice(i, 1); continue; }
      const k = W.t / W.dur, fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), c = e.centerPos().add(V(fx * e.radius * 0.9, e.height * 0.1, fz * e.radius * 0.9));
      const col = new THREE.Color(W.S.col);
      for (let n = 0, m = dt * (20 + 40 * k); n < m || Math.random() < m - n; n++) {
        if (n > 5) break;
        const a = Math.random() * 6.283, b = rnd(-0.8, 0.8), r = rnd(0.7, 1.4) * (1 - k * 0.5);
        const x = c.x + Math.cos(a) * Math.cos(b) * r, y = c.y + Math.sin(b) * r, z = c.z + Math.sin(a) * Math.cos(b) * r;
        G.fx.add.spawn(x, y, z, (c.x - x) * 2.2, (c.y - y) * 2.2, (c.z - z) * 2.2, 0.4, 0.03, 0.01, col.r * 0.9, col.g * 0.9, col.b * 0.9, 0.7, 0, 1.5);
      }
      if (Math.random() < dt * 6 && G.fx.flash) G.fx.flash(c, W.S.col, 1.5 + 3 * k, 0.12, 5);
    }
  }

  // ------------------------------------------------ the stone it drops (every screen its own: combat.js killEnemy, wrapped)
  const C = G.combat, ke0 = C.killEnemy;
  C.killEnemy = function (e, info, ov) {
    const had = e && e.fsk && e.alive && !e._fsDone;
    const r = ke0.apply(this, arguments);
    if (had && (!e.alive || e.dying)) {
      e._fsDone = true; dropSign(e); FS.foes.delete(e); if (e._fsA) stopped(e);
      // (not when the area's clear swept it away unbeaten)
      if (!e.noReward && !e.fsk.noStone && !(info && info.src === 'clear') && G.SkillStone) {
        // (before it, where it faced: a body falls on to its side, so the stone lies clear of it and the body's own search does not
        // cover it)
        const fr = (e.radius || 0.6) + 0.9, at = e.pos.clone().add(V(Math.sin(e.yaw || 0) * fr, 0, Math.cos(e.yaw || 0) * fr)), id = e.fsk.id, w0 = G.world, GM = G.game;
        if (!G.SkillStone.spot(at)) at.copy(e.pos);
        if (GM.run && GM.run.fsk && GM.run.fsk.a === GM.area) GM.run.fsk.got = 1;
        setTimeout(() => { if (G.world === w0 && G.game.run) G.SkillStone.drop(id, at.clone().setY(at.y + Math.min(1.6, e.height * 0.6))); }, 350);
        if (G.game.run) G.game.run.foeSkills = (G.game.run.foeSkills || 0) + 1;
      }
    }
    return r;
  };

  // a cast ended or stopped: done with it. Stopped before it struck (a stun or fear ends the attack state in enemies.js, a freeze or
  // roots hold it and take its warning away, FS.tick ends it then; or the foe falls), its warnings all go at once (the lanes after the
  // first too), rather than filling on to a blow that never comes
  function stopped(e) {
    const A = e._fsA; e._fsA = null;
    if (!A || A.hit || A.shot || A.go) return;
    if (A.tl) { for (const l of A.tl) G.fx.endTeleLine(l); A.tl = null; }
    if (A.te && A.te.active) G.fx.endTelegraph(A.te);
    if (e.tele === A.te) e.tele = null;
  }
  FS._stopped = stopped;

  // ------------------------------------------------ every frame (skillstone.js SS.tick)
  let world = null;
  FS.tick = function (dt) {
    if (G.world !== world) { world = G.world; FS.live.length = 0; FS.pend.length = 0; FS.winds.length = 0; LATER.length = 0; for (const e of FS.foes) if (!e.alive || !G.enemies.list.includes(e)) { dropSign(e); FS.foes.delete(e); } FS._back = 1.2; } // (those given theirs while the area was made, the elite hunt's, stay: struck off, their skills never came round)
    if (!world) return;
    // (a run resumed in this area after its skilled foe was given and before it fell: the skill goes to one of the foes put back, an
    // elite first; the save keeps the foes but not what they were given)
    if (FS._back > 0 && (FS._back -= dt) <= 0) {
      const GM = G.game, rec = GM.run && GM.run.fsk;
      if (rec && rec.a === GM.area && !rec.got && !FS.foes.size) {
        const c = G.enemies.list.filter((e) => e.alive && !e._rep && !e.boss && !e.ally && !e.custom && !e.ordeal && e.isEnemy !== false && !e.fsk);
        const e = c.find((q) => q.elite) || c[0];
        if (e) FS.arm(e, rec.id);
      }
    }
    const ts = G.game.enemyTimeScale ?? 1;
    for (const e of FS.foes) {
      if (e.fsk && !e._rep && e.alive && !e.attackState) e.fsk.cd -= dt * ts;
      const A = e._fsA;
      if (A && e.attackState === A && e.st && (e.st.frozen > 0 || e.st.root > 0) && !(A.hit || A.shot || A.go)) { e.attackState = null; e.atk = 0; e.wind = 0; }
      if (A && (e.attackState !== A || !e.alive)) stopped(e);
    }
    while (FS.pend.length) { const q = FS.pend.shift(); start(q.e, q.id, q.spec); }
    for (let i = LATER.length - 1; i >= 0; i--) { const L = LATER[i]; L.t -= dt; if (L.t <= 0) { LATER.splice(i, 1); try { L.fn(); } catch (er) { console.warn(er); } } }
    tickLive(dt);
    marks(dt);
  };
})();
