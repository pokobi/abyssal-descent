'use strict';
// A blow stopped short leaves nothing behind, solo, the game's clock stepped by hand and nothing drawn. Three rules, whoever's blow it is:
// the warnings of what will not come are gone within two frames; nothing strikes but where a warning lies (what had already left its hand
// goes on to its ring, js/foemoves.js AWAY, js/multiboss.js BS.loose); and it makes its next blow as if nothing had been.
//  a. foes: every move of every kind, frozen and felled as it winds up, frozen and felled as it strikes; stunned and held by the foot both
//     times for one move of each kind; the great worm's bite, and its coming up, once you are lost to it
//  b. guardians of the halls whose moves are cut short by what is done to them (HALL below): every move of theirs; what is their own of it -
//     feet, arms, the pillar's lane, the lances, the clod; a pool goes with the one of a pair whose it is
//  c. great foes of the elite hunt: held, and losing sight of you, one of two and by itself; copies, wisps and rings go with the move
// Only the one stopped is looked at: the weather is held still (its bolts mark and strike the ground by themselves), the other foes keep
// their blows to themselves, and a shot in the air or a pool on the floor is seen for what it is.
//   node tests/foeclean_test.js [foes | halls | hunt] [foe or guardian id ...]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9887;
const ARG = process.argv.slice(2), PARTS = ['foes', 'halls', 'hunt'], part = ARG.filter((a) => PARTS.includes(a)), only = ARG.filter((a) => !PARTS.includes(a));
const does = (k) => !part.length || part.includes(k), want = (id) => !only.length || only.includes(id);

function setup() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), GM = G.game, C = G.combat;
  window.requestAnimationFrame = () => 0; G.renderer.render = () => {}; G.renderer.compile = () => {};
  GM.dev = { god: true, speed: 1 };
  G.Weather.reset(); G.Weather.update = () => {};
  const T = (window.FC = { V, hits: null, shots: null, trail: [], foe: null, alone: false });
  // a warning's own ground: the circle or the lane drawn, the player's own width added
  const over = (o, x, z, pad) => {
    const m = o.m, dx = x - m.position.x, dz = z - m.position.z, u = m.material.uniforms;
    if (!u.uLane.value) { const f = u.uFan.value; return Math.hypot(dx, dz) <= o.r + pad && (f > 3.1 || Math.hypot(dx, dz) < 1.5 || Math.abs(G.U.wrapAngle(Math.atan2(dx, dz) - m.rotation.y)) < f + 0.35); }
    const a = m.rotation.y, c = Math.cos(a), s = Math.sin(a); return Math.abs(dx * c - dz * s) <= u.uHW.value + pad && Math.abs(dx * s + dz * c) <= u.uHL.value + pad;
  };
  T.lit = (f) => G.fx.teleAll().filter((o) => o.active && (!f || f(o)));
  T.xz = (o) => [+o.m.position.x.toFixed(1), +o.m.position.z.toFixed(1), +(o.r || o.m.scale.z).toFixed(1), +(o.t / o.ml).toFixed(2)];
  // the warnings as they lay in the last tenth of a second (a blow comes as its warning ends, or a frame or two after), and every place one
  // has lain since T.trail was emptied
  const NOW = 0.1; let recent = [], now = 0;
  const copy = (o) => { const u = o.m.material.uniforms, q = {}; for (const k of ['uLane', 'uHW', 'uHL', 'uFan']) q[k] = { value: u[k].value }; return { o, n: o.gen, r: o.r, t: o.t, ml: o.ml, m: { position: { x: o.m.position.x, z: o.m.position.z }, rotation: { y: o.m.rotation.y }, material: { uniforms: q } } }; };
  const look = () => {
    const L = T.lit().map(copy); recent.push({ t: now, L }); while (recent[0].t < now - NOW - 1e-6) recent.shift();
    for (const c of L) { let p = null; for (const q of T.trail) if (q.o === c.o && q.n === c.n) p = q; if (!p || Math.hypot(p.m.position.x - c.m.position.x, p.m.position.z - c.m.position.z) > 0.2) T.trail.push(c); }
  };
  // every blow at the player: who, what, whether a warning lay there (seen) or had lain there since the blow was begun (trail); a shot or a
  // burst (combat.js names whose it was, tl), a pool's burning (tick)
  const dp0 = C.damagePlayer, sp0 = C.spawnProjectile;
  C.damagePlayer = function (d, o) {
    if (!T.hits) return dp0.apply(this, arguments);
    const p = G.player.pos, L = T.lit().concat(...recent.map((q) => q.L)).filter((q) => over(q, p.x, p.z, 0.6)), a = o && o.attacker;
    const h = { t: +now.toFixed(2), src: o && o.src, k: o && o.blA, by: a && (a.name || (a.def && a.def.id)), seen: L.length > 0, trail: L.length > 0 || T.trail.some((q) => over(q, p.x, p.z, 0.6)), full: Math.max(0, ...L.map((q) => q.t / q.ml)) };
    // (the leaves the flock of books throws are in the air, in sight, all their way: no ring is laid for them. Walls stop each of them, nffoes_library.js pages)
    if (h.by === 'ff_bookswarm' && h.src === 'ranged') h.shot = 1;
    if (o && 'tl' in o) h.shot = 1; if (o && o.tick) h.pool = 1;
    Object.defineProperty(h, 'who', { value: a || null }); T.hits.push(h); return 0;
  };
  C.spawnProjectile = function (o) { if (T.shots && o && o.owner === 'enemy') T.shots.push(o.attacker || null); return sp0.apply(this, arguments); };
  T.step = (n, dt, f) => {
    const P = G.player;
    for (let i = 0; i < n; i++) {
      P.hp = P.stats.maxHp; P.dead = false; if (f && f(i) === true) return i;
      if (T.foe || T.alone) for (const o of G.enemies.list) if (o !== T.foe) { o.atkCd = 1e9; if (o.attackState) { o.attackState = null; o.atk = o.wind = 0; } }
      look(); now += dt || 1 / 60; GM.step(dt || 1 / 60, 1); if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; }
    }
    return n;
  };
  // (what goes on burning or lying where it was set - a pool, a cloud - is seen by itself; a shot too)
  const plain = (h) => !h.shot && !h.pool && !/zone|pool|dot|bullet|proj/.test(h.src || '');
  T.blind = () => T.hits.filter((h) => !h.seen && plain(h));
  // of the blows of e (or of nobody by name): off: what it had sent goes on, along where its warnings have lain
  T.unseen = (e, off) => T.hits.filter((h) => (h.who === e || !h.who) && plain(h) && !(off ? h.trail : h.seen));
  return 1;
}

function foes() {
  const { V } = FC, GM = G.game, P = G.player, MV = G.FoeMoves, H = MV.H, E = G.enemies, C = G.combat, T = FC;
  const FIRST = { 'ff_gravecaller bonebomb': 'raise' };
  // (what some want of the ground: to stand on a roof over you, a low fence between, water under it)
  const GROUND = { 'ff_ghoul drop': { roof: 3 }, 'ff_dog vault': { fence: 0.9 }, 'ff_leech ambush': { pond: 0.3 } };
  let spot = null, built = [], pond = null;
  const place = (L) => {
    if (spot && spot.w === G.world && spot.l >= L - 0.1) return spot;
    const w = G.world; let best = null, bs = -1;
    for (let i = 0; i < 200; i++) {
      const p = w.randomOpenCell(GM.arng, (x, z, k) => !w.reachMask || w.reachMask[k]); if (!p) continue;
      for (let a = 0; a < 8; a++) { const d = V(Math.cos(a * Math.PI / 4), 0, Math.sin(a * Math.PI / 4)), l = H.run(V(p.x, p.y, p.z), d, L); if (l > bs) { bs = l; best = { p: V(p.x, p.y, p.z), d, l, w }; } }
      if (bs >= L - 0.1) break;
    }
    return (spot = best);
  };
  const level = () => { for (const c of built) G.world.removeCollider(c); built = []; };
  const clean = () => {
    T.foe = null; E.clear(); G.fx.clearTelegraphs(); C.projectiles.length = 0; for (const z of C.zones || []) z.t = z.dur; GM.objective = null; GM.waves = null;
    level(); const w = G.world; if (pond && w.waterZones) w.waterZones = w.waterZones.filter((z) => z !== pond); pond = null;
  };
  const put = (def, D, o) => {
    clean(); const q = place(19); if (!q) return null;
    P.pos.copy(q.p).addScaledVector(q.d, Math.min(D, q.l)); P.vel.set(0, 0, 0); P.yaw = Math.atan2(q.d.x, q.d.z);
    const e = E.spawn(def, 9, q.p.clone(), { noLoot: true, packChild: true }); if (!e) return null;
    e.state = 'chase'; e.stateT = 0; e.aware = true; e.atkCd = 9; e.yaw = Math.atan2(q.d.x, q.d.z); if (e.flyer) e.pos.y += 2.4;
    if (o.hp) { e.hp = e.maxHp * o.hp; e.shield = 0; }
    if (o.friend) { const f = E.spawn(G.ENEMY_BY_ID[o.friend], 9, q.p.clone().add(V(-q.d.z * 2, 0, q.d.x * 2)), { noLoot: true, packChild: true }); if (f) { f.state = 'chase'; f.stateT = 0; f.atkCd = 1e9; f.hp = f.maxHp * 0.6; } }
    const w = G.world, box = (c, r, h) => built.push(w.addCollider(c.x - r, q.p.y, c.z - r, c.x + r, q.p.y + h, c.z + r));
    if (o.roof) { box(q.p, 1.2, o.roof); e.pos.y = q.p.y + o.roof + 0.02; }
    if (o.fence) for (let i = -2; i <= 2; i++) box(q.p.clone().addScaledVector(q.d, D / 2).add(V(-q.d.z * i * 0.5, 0, q.d.x * i * 0.5)), 0.3, o.fence);
    if (o.pond) { pond = { x0: q.p.x - 30, x1: q.p.x + 30, z0: q.p.z - 30, z1: q.p.z + 30, y: q.p.y + o.pond }; w.waterZones = (w.waterZones || []).concat(pond); }
    T.foe = e; T.step(20, 0, () => { if (o.roof) { e.pos.set(q.p.x, q.p.y + o.roof + 0.02, q.p.z); e.vel.set(0, 0, 0); } }); return e;
  };
  const near = {}; // (from where each was begun: asked for from there first the next time)
  const beginIt = (id, move) => {
    const def = G.ENEMY_BY_ID[id], k = id + ' ' + move, all = [];
    for (const o of [{}, { friend: 'skeleton_normal' }, { friend: 'skeleton_normal', hp: 0.45 }, { turned: true }]) for (const D of [3.5, 8, 5.5, 2, 11, 15]) all.push([GROUND[k] ? Object.assign({}, o, GROUND[k]) : o, D]);
    if (near[k]) all.unshift(near[k]);
    for (const [o, D] of all) {
      const e = put(def, D, o); if (!e || !e._mv) continue; const s = e._mv; if (o.turned) e.yaw += Math.PI;
      // (one that keeps its distance has backed away from you by now: close to it again for what it does close by)
      if (D <= 3.5 && !GROUND[k]) { P.pos.x = e.pos.x + spot.d.x * D; P.pos.z = e.pos.z + spot.d.z * D; }
      e.atkCd = 0; s.seen = 99; s.force = move;
      if (FIRST[k]) { s.force = FIRST[k]; T.step(600, 0, () => !(s.force || e.attackState || s.i)); T.step(90); s.force = move; e.atkCd = 0; }
      T.trail = []; T.step(D > 5 ? 600 : 75, 0, () => {
        if (def.plan === 'worm' && !e.burrowed && D > 5 && e.pos.distanceTo(P.pos) < 5.2) P.pos.copy(spot.p);
        return !s.force && !!e.attackState;
      });
      if (!s.force && e.attackState) { near[k] = [o, D]; return e; }
    }
    return null;
  };
  const DO = {
    frozen: (e) => { e.st.frozen = 1.2; }, root: (e) => { e.st.root = 1.2; }, stun: (e) => { e.st.stun = 1.2; },
    felled: (e) => { C.damageEnemy(e, (e.maxHp + (e.shield || 0)) * 50, { src: 'bullet', proc: true, noBuffs: true, silent: true, armorPierce: true, pos: e.centerPos() }); },
  };
  // when: 'wind' | 'strike'
  T.cut = (id, move, when, what) => {
    // (not to be begun where they stand: once more, somewhere else)
    let e = beginIt(id, move); if (!e) { spot = null; e = beginIt(id, move); }
    const r = { begun: !!e }; if (!e) return r;
    const A = e.attackState, w = A.wind || 0;
    if (when === 'wind' && !(w > 0.1)) { r.none = true; return r; }
    const n = T.step(60 * 8, 0, () => e.attackState !== A || (when === 'wind' ? A.t >= w * 0.6 : A.t >= w + 0.05));
    if (e.attackState !== A || n >= 60 * 8) { r.none = true; return r; }
    // stopped now (and what it had strengthened itself by gone: that is seen on it, and strikes by itself). What is out by then: its warnings (gone two frames later, unless what it had sent is off by itself: its time runs on)
    const mk = (A.marks || []).filter(({ o, n: g }) => o.active && o.gen === g).sort((a, b) => (a.o.ml - a.o.t) - (b.o.ml - b.o.t)), at = mk.length ? mk[mk.length - 1].o.m.position.clone() : null;
    const was = T.lit().map((o) => [o, o.gen]), t0 = A.t; T.shots = []; DO[what](e); if (e._mv) for (let i = 0; i < 4 && e._mv.buffs.length; i++) MV.unbuff(e, e._mv.buffs[0].k); T.step(2); r.off = A.t > t0 + 1e-6; r.had = was.length;
    const mine = T.lit((o) => what !== 'felled' || was.some(([q, g]) => q === o && g === o.gen)); r.rings = mine.length; r.left = r.off ? [] : mine.map(T.xz);
    if (at) P.pos.set(at.x, at.y + 0.02, at.z); P.vel.set(0, 0, 0); const stand = P.pos.clone();
    T.hits = []; T.step(60 * 5, 0, () => { P.pos.copy(stand); P.vel.set(0, 0, 0); if (e.atkCd < 5) e.atkCd = 1e9; e._spewT = 1; }); // (_spewT: the worm's own wait)
    r.hits = T.hits.filter((h) => h.who === e || !h.who).length; r.blind = T.unseen(e, r.off); r.shot = r.off ? 0 : T.shots.filter((q) => q === e).length; T.hits = T.shots = null; r.late = T.lit().map(T.xz);
    if (what !== 'felled') {
      // its next: from where it began this one, over open floor
      level(); e._spewT = 0;
      const D = near[id + ' ' + move][1]; P.pos.copy(spot.p).addScaledVector(spot.d, Math.min(D, spot.l)); e.atkCd = 0; if (e._mv) { e._mv.seen = 99; e._mv.cd = {}; }
      const goes = () => T.step(60 * 14, 0, () => !!e.attackState || !!e.erupt || !e.alive || e.atkCd > 0.2) < 60 * 14; r.next = goes();
      // (caught on something of the ground on its way back, never in sight of you: that is its walking, not the blow stopped. It is told
      // apart and printed; set down before you, it must still do its next)
      if (!r.next && !e.hasLOS && !e.burrowed) { r.caught = [e.pos, P.pos].map((q) => [q.x, q.y, q.z].map((c) => +c.toFixed(1))); e.pos.set(spot.p.x, spot.p.y + (e.flyer ? 2.4 : 0.02), spot.p.z); e.vel.set(0, 0, 0); r.next = goes(); }
      if (!r.next) r.why = [e.state, +e.pos.distanceTo(P.pos).toFixed(1), e._mv && e._mv.last, !!e.hasLOS, +(e.pos.y - P.pos.y).toFixed(1)];
    }
    clean(); return r;
  };
  // the worm: it bites a decoy, you are far off; it is about to come up, and loses you
  T.worm = () => {
    const def = G.ENEMIES.find((d) => d.plan === 'worm' || d.key === 'worm' || /^worm/.test(d.id)), out = { id: def.id };
    let e = put(def, 14, {}); const up = () => { e.burrowed = false; e.surfaceT = 30; e.model.group.visible = true; };
    up(); e.atkCd = 0; const dp = e.pos.clone().addScaledVector(spot.d, 1.6); C.addDecoy(dp, 20, 0); T.hits = [];
    const D0 = C.decoys[C.decoys.length - 1], t0 = D0.t; out.bit = T.step(240, 0, () => { e.surfaceT = 30; return e.atkCd > 0.5; }) < 240; T.step(3); out.far = +e.pos.distanceTo(P.pos).toFixed(1); out.you = T.hits.length; out.dec = +(t0 - D0.t).toFixed(1); for (const q of C.decoys) q.t = 0;
    e = put(def, 3, {}); e.burrowed = true; e.atkCd = 0; T.hits = [];
    out.ring = T.step(240, 0, () => !!(e.erupt && e.erupt.t > 0.3)) < 240; e.st.frozen = 1.4; T.step(2); out.left = T.lit().length;
    // (its coming up, that is: up out of the floor it bites as well)
    const at = P.pos.clone(); T.step(60 * 6, 0, () => { P.pos.copy(at); });
    out.blind = T.unseen(e).filter((h) => /突き上げ/.test(h.k || '')).length; out.hits = T.hits.map((h) => [h.t, h.src, h.k, h.seen]); out.next = !!T.hits.length || !!e.erupt || !e.burrowed; T.hits = null; clean(); return out;
  };
  return 1;
}

function halls() {
  const { V } = FC, GM = G.game, P = G.player, BS = G.bosses, T = FC, C = G.combat;
  C.playerHitsOnly = 0; T.alone = true;
  const me = () => BS.active || BS.all()[0];
  // (what is in the air already comes down on its ring whatever becomes of its thrower: marked free, or the ring of a stone, a gob, a drum on its way)
  const AIR = { fb_pillars: (b) => b.objs.rocks.filter((o) => o.live), fb_flooded: (b) => b.objs.globs.filter((o) => o.live).concat(b.objs.drums.filter((o) => o.state === 'fly')) };
  const flying = (b) => (AIR[b.def.id] ? AIR[b.def.id](b).map((o) => o.tele) : []);
  const mine = (b) => T.lit((o) => o.mbOwner === b), fast = (b) => { const F = flying(b); return mine(b).filter((o) => !o.free && !F.includes(o)); };
  T.moves = () => { const b = me(); return b.attackList ? b.attackList() : b.S.attacks.map((a) => a.id || a.k); };
  const ready = (b) => {
    if (b.def.id === 'fb_snowpeak') b.phase = 1;
    if (b.def.id === 'fb_frozen') { b.phase = 2; if (b.chestOut) { b.chestP.hp = 1; b.refreeze(); } }
    if (b.def.id === 'fb_grave' && b.lanOut > 0) b.relight();
    if (b.def.id === 'fb_twister') { b.wOut = false; b.wall.alive = true; b.wall.hp = b.wSeen = b.wMx = b.wall.maxHp; for (const n of ['wallL', 'wallR']) b.ps.st[n].off = 0; }
    if (b.def.id === 'fb_foundry' || b.def.id === 'fb_sanctum') b.phase = 1;
    if (b.def.id === 'fb_jukai' || b.def.id === 'fb_shroom' || b.def.id === 'fb_glitch') b.phase = 1;
    if (b.def.id === 'fb_halls' && !b.split) for (const a of b.arms) if (!a.alive) { a.alive = true; a.part.alive = true; a.part.hp = a.part.maxHp; }
    if (b.def.id === 'fb_flooded') for (const a of b.arms) { a.regrowT = 0; a.g = 1; a.cutAt = null; a.part.alive = true; a.ctl.scale.setScalar(1); }
    if (b.def.id === 'fb_highrise') { b.cut = false; b.armP.alive = true; b.armP.hp = b.aSeen = b.armP.maxHp; for (const k in b.ps.st) b.ps.st[k].off = 0; }
    b.hp = b.maxHp; if (b.hpSeen !== undefined) b.hpSeen = b.hp; if (b.hp0 !== undefined) b.hp0 = b.hp; if (b._hp0 !== undefined) b._hp0 = b.hp;
  };
  // what is done to each to cut its move short, as the fight does it
  const CUT = {
    fb_backroom: (b) => { b.lamp.hp = 0; }, fb_snowpeak: (b) => { b.hp = b.maxHp * 0.6; }, fb_jukai: (b) => { b.hp = b.maxHp * 0.6; }, fb_mall: (b) => { b.bunch.hp = 0; }, fb_fightpit: (b) => { b.caught(); }, fb_twister: (b) => { b.wall.hp = 0; },
    fb_library: (b) => { b.book.hp = 0; },
    fb_shroom: (b) => { b.hp = b.maxHp * 0.6; },
    fb_glitch: (b) => { b.hp = b.maxHp * 0.6; },
    fb_highrise: (b) => { b.armP.hp = 0; },
    fb_frozen: (b) => { b.chestP.hp = 0; }, fb_grave: (b) => { b.lantern.hp = 0; },
    fb_shaft: (b) => { if (!b.airborne()) return false; b.crashCd = 0; b.wingAcc = b.maxHp; }, fb_foundry: (b) => { b.hp = b.maxHp * 0.6; },
    fb_neon: (b) => { if (!b.wall) return false; b.knockOff(); },
    fb_plant: (b) => { b.insulBroken(0); }, fb_sanctum: (b) => { b.hp = b.maxHp * 0.58; }, fb_pillars: (b) => { b.flinch(); },
    fb_station: (b) => { b.radBroken(0); }, fb_flooded: (b) => { b.slump(); }, fb_halls: (b) => { const u = b.act.uses || (b.act.sub && b.act.sub.uses); if (!u) return false; b.sever(b.arms.find((a) => a.key === u[0])); },
  };
  const far = (b) => { P.vel.set(0, 0, 0); const w = G.world, c = w.arenaCenter; const d = V(c.x - b.pos.x, 0, c.z - b.pos.z); if (d.length() < 2) d.set(0, 0, 1); d.normalize(); P.pos.set(b.pos.x + d.x * 8.5, 0.05, b.pos.z + d.z * 8.5);
    // (the watchman is cut short on a wall alone: you, where it finds one to hang on over you)
    if (b.def.id === 'fb_neon') find: for (const [u, v] of [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12], [12, 12], [-12, 12], [-12, -12], [12, -12]]) for (let r = 9; r < 24; r += 3) for (let k = 0; k < 16; k++) { b.pos.set(c.x + u, b.pos.y, c.z + v); P.pos.set(c.x + Math.cos(k * Math.PI / 8) * r, 0.05, c.z + Math.sin(k * Math.PI / 8) * r); if (b.pickWall()) break find; }
  };
  const force = (b, i) => { if (b.attackList && b.forceAttack) b.forceAttack(i); else if (b.def.id === 'fb_fightpit') { b.state = 'fight'; b.startAct(Object.assign({ hi: false }, b.S.attacks[i])); } else { b.state = 'fight'; b.act = Object.assign({ t: 0, step: 0 }, b.S.attacks[i]); b.pose = b.S.build ? b.pose : { n: null, k: 0 }; } };
  const rest = (b) => { C.projectiles.length = 0; G.fx.clearTelegraphs(); b.act = null; if (b.putAway) b.putAway(); };
  T.hall = (i, when) => {
    const b = me(), id = b.def.id, r = { move: T.moves()[i] };
    // (the pair: the moves of the one left alone come last, one of them felled for those)
    if (id === 'fb_fightpit') { const so = !!b.S.attacks[i].solo; if (so && !b.solo) { b.hp = b.maxHp * 0.45; T.step(900, 1 / 30, () => { b.cd = 99; return b.solo && b.state === 'fight' && !b.act; }); } if (so !== !!b.solo) { r.none = true; return r; } }
    T.step(400, 1 / 30, () => { b.cd = 99; return b.state === 'fight' && !b.act; }); ready(b); b.cd = 99; far(b); T.step(3); far(b);
    force(b, i); const A = b.act;
    // cut as its first warning has been out a moment, or as the last of its blows is under way
    let lit = 0; const n = T.step(60 * 9, 0, () => { b.hp = Math.max(b.hp, b.maxHp * 0.9); if (!b.act || b.act !== A) return true; const f = mine(b); if (f.length) lit++; return when === 'late' ? f.some((o) => o.t / o.ml > 0.85) : lit > 14; });
    if (!b.act || b.act !== A || n >= 60 * 9) { r.none = true; rest(b); return r; }
    const F = mine(b), at = F[F.length - 1].m.position.clone(), lt = F[F.length - 1]; r.had = F.length; r.k = A.k;
    if (CUT[id](b) === false) { r.none = true; rest(b); return r; }
    T.step(2); r.off = b.act !== A; r.left = fast(b).map(T.xz); r.loose = mine(b).length; const comes = lt.active && !r.left.length;
    P.pos.set(at.x, 0.05, at.z); const s = P.pos.clone(); T.hits = [];
    T.step(60 * 3, 0, () => { b.cd = 99; P.pos.copy(s); P.vel.set(0, 0, 0); });
    r.hits = T.hits.length; r.blind = T.blind(); T.hits = null; if (comes) r.came = r.hits > 0; r.late = fast(b).map(T.xz);
    // on its feet, and at its next
    T.step(60 * 9, 1 / 30, () => b.state === 'fight' && !b.act); far(b); b.cd = 0; r.next = T.step(60 * 8, 1 / 30, () => { if (b.graceT > 0) b.graceT = 0; return !!b.act; }) < 60 * 8; r.st = b.state;
    rest(b); return r;
  };
  // what is each one's own
  T.own = () => {
    const b = me(), id = b.def.id, L = T.moves(), out = {}, go = (k, f, s, at) => { T.step(400, 1 / 30, () => { b.cd = 99; return b.state === 'fight' && !b.act; }); ready(b); b.cd = 99; far(b); if (at) at(); force(b, L.indexOf(k)); const A = b.act; const n = T.step((s || 9) * 60, 0, () => { b.hp = Math.max(b.hp, b.maxHp * 0.9); return b.act !== A || !!f(A); }); return b.act === A && n < (s || 9) * 60 ? A : null; };
    if (id === 'fb_plant') {
      const A = go('leap', () => b.jumpY > 1.5); out.air = !!A; b.insulBroken(1); T.step(2); out.lift = b.feet.filter((f) => f.lift).length; out.y = b.jumpY;
      T.step(60 * 8, 1 / 30, () => b.state === 'fight'); let sw = 0; const w = G.world.arenaCenter; T.step(150, 1 / 30, () => { b.cd = 99; P.pos.set(w.x + (b.pos.x > w.x ? -14 : 14), 0.05, w.z); if (b.feet.some((f) => f.sw)) sw++; }); out.steps = sw;
      const B = go('cable', () => b.cableHold && b.cableHold.mode === 'carry'); out.cable = !!B; b.insulBroken(2); T.step(2); out.carried = !!(b.cableHold && b.cableHold.mode === 'carry');
      out.ok = out.air && !out.lift && !out.y && out.steps > 0 && !out.carried;
    }
    if (id === 'fb_flooded') {
      b.phase = 3; const A = go('whirl', (a) => a.stir && a.stir.size > 1, 12); out.whirl = !!A; b.slump(); T.step(2); out.busy = b.arms.filter((m) => m.busy).length; out.free = b.freeArms().length; out.ok = out.whirl && !out.busy && out.free > 2;
    }
    if (id === 'fb_halls') {
      const A = go('combo', (a) => a.sub && (a.sub.uses || []).includes('S')); out.combo = !!A; const S = b.arms.find((a) => a.key === 'S'); if (A) b.sever(S); out.off = b.act !== A;
      b.state = 'fight'; b.cd = 99; const seen = []; force(b, L.indexOf('combo') < 0 ? b.S.attacks.findIndex((a) => a.k === 'combo') : L.indexOf('combo')); const B = b.act; far(b); T.step(60 * 12, 0, () => { if (B.sub && seen[seen.length - 1] !== B.sub.k) seen.push(B.sub.k); return b.act !== B; }); out.after = seen.join(); out.ok = out.combo && out.off && seen.length > 0 && !seen.includes('sweep');
      // the arm of its second or third blow gone while the first is made: that blow is passed over
      S.alive = true; S.part.alive = true; const D = go('combo', (a) => a.sub && a.sub.k === 'sweep' && a.sub.t > 0.2); const s2 = []; if (D) { b.sever(b.arms.find((a) => a.key === 'P')); T.step(60 * 12, 0, () => { if (D.sub && s2[s2.length - 1] !== D.sub.k) s2.push(D.sub.k); return b.act !== D; }); } out.over = s2.join(); out.ok = out.ok && !!D && s2.includes('slam') && !s2.includes('thrust');
    }
    if (id === 'fb_grave') {
      const A = go('fling', () => b.lands && b.lands.some((l) => !l.done)); out.air = !!A; const l = A && b.lands[0].c.clone(); b.lantern.hp = 0; T.step(2); out.rings = T.lit((o) => o.mbOwner === b).length; T.hits = []; if (l) T.step(120, 0, () => { P.pos.set(l.x, 0.05, l.z); P.vel.set(0, 0, 0); }); out.hits = T.hits.length; out.blind = T.blind().length; T.hits = null;
      const B = go('fling', () => b.J.clod.visible); b.lantern.hp = 0; T.step(2); out.clod = !!B && b.J.clod.visible; out.ok = out.air && out.rings > 0 && out.hits > 0 && !out.blind && !!B && !out.clod;
    }
    if (id === 'fb_sanctum') {
      let m = null; const A = go('lances', (a) => { const p = (a.pts || []).find((q) => q.m); m = p && p.m; return !!m; }); out.lance = !!A; b.hp = b.maxHp * 0.58; T.step(2); T.step(50); out.hung = !!(m && m.parent); out.ok = out.lance && !out.hung;
    }
    if (id === 'fb_pillars') {
      // (beside a pillar that stands: those thrown down rise again in a while)
      const up = () => b.standing().filter((q) => q !== b.pil && b.floorOK(q.x, q.z + 3.4, 1)); T.step(1200, 1 / 30, () => { b.cd = 99; return up().length > 0; });
      const A = go('topple', (a) => a.pill && a.pill.st === 'crack' && a.pill.lane, 9, () => { const q = up()[0]; if (q) P.pos.set(q.x, 0.05, q.z + 3.4); }); out.crack = !!A; const p = A && A.pill, l = p && p.lane; b.flinch(); T.step(2); out.st = p && p.st; out.lane = !!(l && l.active); T.step(90); out.later = p && p.st; out.ok = out.crack && out.st === 'up' && !out.lane && out.later === 'up';
    }
    if (id === 'fb_foundry') {
      const n0 = C.zones.length; const A = go('spit', () => C.zones.length > n0 && C.zones.some((z) => z.kind === 'fbmelt'), 12); out.pool = !!A || C.zones.some((z) => z.kind === 'fbmelt'); out.whose = C.zones.filter((z) => z.kind === 'fbmelt').every((z) => z.mbOwner === b);
      out.ok = out.pool && out.whose;
    }
    rest(b); return Object.keys(out).length ? out : null;
  };
  // a pair: the pool of the one felled goes, the other's stays
  T.pair = () => {
    const [a, b] = BS.all(), out = { n: BS.all().length }; if (!b) { const R = G.Run; return Object.assign(out, { ok: false, cur: R.cur, count: R.bossCount(7), set: R.bossSetFor(7), list: BS.list.length, area: GM.area, stage: GM.stage, going: !!GM.transitioning, warming: !!GM._warming, at: BS.all().map((o) => o.state) }); }
    const z = (o) => C.zones.filter((q) => q.kind === 'fbmelt' && q.mbOwner === o && q.t > 0).length;
    // (one after the other: two of a pair are never in such a move at once)
    const wait = (n, dt, f) => T.step(n, dt, () => { a.cd = b.cd = 99; return f(); });
    for (const o of [a, b]) { wait(400, 1 / 30, () => [a, b].every((q) => q.state === 'fight' && !q.act)); far(o); force(o, T.moves().indexOf('spit')); wait(60 * 9, 0, () => z(o) > 0); }
    out.before = [z(a), z(b)]; for (const q of a.parts) q.hp = 0; a.hp = 0; a.kill(); T.step(3); out.after = [z(a), z(b)]; out.up = !b.dead; out.ok = out.before[0] > 0 && out.before[1] > 0 && !out.after[0] && out.after[1] > 0 && out.up; return out;
  };
  return 1;
}

function hunt() {
  const { V } = FC, P = G.player, BS = G.bosses, T = FC, C = G.combat, H = G.Hunt;
  T.alone = true;
  const live = () => BS.list.concat(BS.active ? [BS.active] : []).filter((b, i, l) => b && b.hu && !b._gone && !b.dead && l.indexOf(b) === i);
  T.great = () => live().map((b) => [b.def.id, b.S.attacks.map((a) => a.id || a.k)]);
  T.only = (id) => { for (const b of live()) if (b.def.id !== id) { for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); } T.step(120, 1 / 30); return live().length; };
  // how: 'stun' | 'ice' | 'lost' (smoke)
  T.hold = (id, i, how) => {
    const b = live().find((o) => o.def.id === id), at = b.S.attacks[i], r = { move: at.id || at.k }, st = b.main.st;
    for (const o of live()) if (o !== b) { o.act = null; o.cd = 99; }
    const calm = () => { for (const o of live()) o.cd = 99; };
    st.stun = st.frozen = 0; P.smokeT = 0; T.step(60 * 5, 1 / 30, () => { calm(); return !b.act && !b.hu.cc; }); b.hp = b.maxHp; b.phase = 2;
    const near = () => { P.vel.set(0, 0, 0); for (const [dx, dz] of [[7, 0], [-7, 0], [0, 7], [0, -7], [4, 0], [-4, 0]]) if (H.inside(b, b.pos.x + dx, b.pos.z + dz)) { P.pos.set(b.pos.x + dx, b.pos.y + 0.05, b.pos.z + dz); return; } };
    near(); T.step(10, 1 / 30, calm); G.fx.clearTelegraphs(); b.act = Object.assign({ t: 0, step: 0 }, at); b.pose = b.S.build ? b.pose : { n: at.pose || null, k: 0, head: at.head }; b.hu.awake = true;
    // (not while it is sunk out of sight or cannot be hurt: nothing holds it then, hunt.js: as it comes up)
    let k = 0; const A = b.act, props = () => (b.objs || []).filter((o) => o !== b.shade && o.parent).length;
    const n = T.step(60 * 7, 0, () => { calm(); if (b.act !== A) return true; if (T.lit((o) => o.mbOwner === b).length || props() || (A.fx && A.fx.length)) k++; return k > 12 && b.root.visible && !b.main.invuln; });
    if (b.act !== A || n >= 60 * 7) { r.none = true; return r; }
    r.had = T.lit((o) => o.mbOwner === b).length; r.props = props(); r.fx = (A.fx || []).length;
    const at1 = T.lit((o) => o.mbOwner === b).map((o) => o.m.position.clone()).pop();
    if (how === 'stun') st.stun = 1.2; else if (how === 'ice') st.frozen = 1.2; else P.smokeT = 1.6;
    T.step(how === 'lost' ? 4 : 2); r.off = b.act !== A; r.left = T.lit((o) => o.mbOwner === b && !o.free).map(T.xz); r.still = props();
    if (at1) P.pos.set(at1.x, b.pos.y + 0.05, at1.z); const s = P.pos.clone(); T.hits = []; T.step(60 * 2, 0, () => { calm(); if (how === 'lost') P.smokeT = 1; P.pos.copy(s); P.vel.set(0, 0, 0); }); r.blind = T.blind(); T.hits = null;
    st.stun = st.frozen = 0; P.smokeT = 0; r.next = T.step(60 * 12, 1 / 30, () => { if (T._k++ % 30 === 0) near(); for (const o of live()) o.cd = o === b ? Math.min(o.cd, 0.1) : 99; return !!b.act; }) < 60 * 12;
    b.act = null; H.stop(b, 1); return r;
  };
  T._k = 0;
  return 1;
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], t0 = Date.now();
  const check = (ok, what) => { if (!ok) { console.log('FAIL ' + what); fails.push(what); } else if (!/^ /.test(what)) console.log('ok   ' + what); };
  const clock = (w) => console.log(`      (${w}: ${Math.round((Date.now() - t0) / 1000)} s)`);
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.booted();
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`));
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await p.running(undefined, 120000);
    let set = false;
    const area = async (n, f, stage, d, ready) => {
      await p.eval(`(() => { const R = G.Run; R._f0 = R._f0 || R.field; R.field = () => '${f}'; R.set('${d ? d.id : 'normal'}', ${d ? d.lv : 0}); R.keepBoss = null; G.enemies.clear(); G.bosses.clear(); G.game.transitioning = false; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.game.area = ${n}; G.game.enterArea(${n}, '${stage}'); return 1; })()`);
      if (!set) { await sleep(400); await p.running(undefined, 120000); await p.eval(`(${setup})()`); set = true; } else await p.eval('(async () => { for (let k = 0; k < 600 && (G.game._warming || G.game.transitioning); k++) { try { G.game.step(1 / 60, 1); } catch (e) { /* being made */ } await new Promise((r) => setTimeout(r, 40)); } return 1; })()');
      if (ready) await p.eval(`(async () => { for (let k = 0; k < 900 && !(${ready}); k++) { FC.step(2, 1 / 30); if (k % 20 === 0) await new Promise((r) => setTimeout(r, 5)); } return 1; })()`);
    };
    const bad = (r, what) => { check(!r.left.length, ` ${what}: no warning of it is left (${JSON.stringify(r.left)})`); check(!r.blind.length, ` ${what}: nothing strikes unseen (${JSON.stringify(r.blind.slice(0, 2))})`); check(r.next !== false, ` ${what}: it goes on to its next blow`); };

    // ---------------- a. foes ----------------
    if (does('foes')) {
      await area(3, 'grave', 'combat'); await p.eval(`(${foes})()`);
      const kinds = await J("(() => { const MV = G.FoeMoves, seen = new Set(), out = []; for (const d of G.ENEMIES) { const k = MV.keyOf(d); if (!k || !MV.T[k] || seen.has(k)) continue; seen.add(k); out.push([d.id, MV.T[k].map((m) => m.id)]); } return out; })()");
      let n = 0, away = 0; const miss = [], caught = [];
      for (const [id, moves] of kinds.filter(([k]) => want(k))) {
        let first = true;
        for (const m of moves) {
          const L = []; for (const when of ['wind', 'strike']) { L.push([when, 'frozen'], [when, 'felled']); if (first) L.push([when, 'stun'], [when, 'root']); }
          for (const [when, what] of L) {
            const r = await J(`FC.cut('${id}', '${m}', '${when}', '${what}')`); if (!r.begun) { miss.push(id + ' ' + m); break; } if (r.none) continue; n++; first = false;
            const w = `${id} ${m}, ${what} as it ${when === 'wind' ? 'winds up' : 'strikes'}`;
            if (r.off) { away++; if (r.rings) check(r.hits > 0, ` ${w}: the ring of what it had sent is struck`); }
            check(!r.shot, ` ${w}: nothing more is shot (${r.shot})`); check(!r.late.length, ` ${w}: no warning stays on the floor (${JSON.stringify(r.late)})`); bad(r, w); if (r.caught) caught.push(w + ' ' + JSON.stringify(r.caught)); if (r.why) console.log('      ' + JSON.stringify(r.why));
          }
        }
      }
      check(n > 0, `a. ${n} blows of ${kinds.length} kinds stopped short (${away} had left the hand: they go on to their rings)`); if (miss.length) console.log('      not begun here: ' + miss.join(', ')); if (caught.length) console.log('      caught on the ground on its way back to you (where, and you): ' + caught.join('; ')); clock('foes');
      if (!only.length) {
        const w = await J('FC.worm()'); check(w.bit && w.you === 0 && w.dec > 0, `a. the great worm bites the decoy it goes for, not you ${w.far} m off ${JSON.stringify(w)}`); check(w.ring && !w.left && !w.blind && w.next, 'a. held under the floor as its ring runs: no ring left, it does not come up unseen, and comes again');
      }
    }
    // ---------------- b. guardians ----------------
    if (does('halls')) {
      let first = true;
      // (in at the hall's door, till its guardians, n of them, are through with their coming)
      const enter = async (n) => {
        await p.eval("(() => { const w = G.world, P = G.player; P.pos.set(w.arenaCenter.x, 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); return 1; })()");
        await p.eval(`(() => { FC.step(900, 1 / 30, () => G.bosses.all().length === ${n} && G.bosses.all().every((b) => !b._intro && b.state !== "intro")); return 1; })()`);
      };
      for (const f of ['frozen', 'grave', 'shaft', 'foundry', 'plant', 'sanctum', 'pillars', 'flooded', 'halls', 'fightpit', 'snowpeak', 'shroom', 'twister', 'jukai', 'glitch', 'neon'].filter((k) => want(k) || want('fb_' + k))) {
        await area(7, f, 'boss', null, 'G.bosses.all().length === 1 && !G.bosses.all().some((b) => b._intro || b.state === "intro")');
        await enter(1); if (first) { await p.eval(`(${halls})()`); first = false; }
        const L = await J('FC.moves()'); let n = 0; const row = [];
        for (let i = 0; i < L.length; i++) for (const when of ['early', 'late']) {
          const r = await J(`FC.hall(${i}, '${when}')`); if (r.none) { row.push(L[i] + (when === 'late' ? "'" : '') + ' -'); continue; } n++; row.push(`${L[i]}${when === 'late' ? "'" : ''} ${r.had}>${r.left.length}${r.loose ? '+' + r.loose : ''}`);
          check(r.off, ` fb_${f} ${L[i]}: cut short`); if (r.came !== undefined) check(r.came, ` fb_${f} ${L[i]} (${when}): what was in the air comes down on its ring`); check(!r.late.length, ` fb_${f} ${L[i]} (${when}): no warning stays on the floor (${JSON.stringify(r.late)})`); bad(r, `fb_${f} ${L[i]} (${when})`);
        }
        console.log('      ' + row.join('  ')); check(n > 0, `b. fb_${f}: ${n} moves cut short`);
        const o = await J('FC.own()'); if (o) check(o.ok, `b. fb_${f}: its own ${JSON.stringify(o)}`); clock(f);
        if (f === 'foundry') { await area(7, f, 'boss', { id: 'extra', lv: 6 }, 'G.bosses.all().length === 2 && !G.bosses.all().some((b) => b._intro || b.state === "intro")'); await enter(2); const q = await J('FC.pair()'); check(q.ok, `b. a pair: the pools of the one felled go with it, the other's stay ${JSON.stringify(q)}`); }
      }
    }
    // ---------------- c. the hunt ----------------
    if (does('hunt')) {
      let first = true;
      for (const [f, ids] of [['grave', ['oboro', 'foxfire']], ['foundry', ['karakuri', 'warden']], ['grave', ['arbiter', 'houndlord']]].filter(([, l]) => l.some(want))) {
        await p.eval(`(() => { G.Hunt._p0 = G.Hunt._p0 || G.Hunt.pick; G.Hunt.pick = () => ${JSON.stringify(ids)}; return 1; })()`);
        await area(9, f, 'elite', null, 'G.Hunt.plan && G.Hunt.plan.done'); if (first) { await p.eval(`(${hunt})()`); first = false; }
        const G2 = await J('FC.great()'); check(G2.length === 2, `c. ${ids.join(' and ')} stand in the area`);
        let n = 0; const go = async (id, L, hows) => { const row = []; for (let i = 0; i < L.length; i++) for (const how of hows) { const r = await J(`FC.hold('${id}', ${i}, '${how}')`); if (r.none) { row.push(L[i] + ' -'); continue; } n++; row.push(`${L[i]}/${how} ${r.had}>${r.left.length} ${r.props}>${r.still}${r.fx ? ' fx' + r.fx : ''}`); check(r.off, ` ${id} ${L[i]} (${how}): stopped`); check(!r.still, ` ${id} ${L[i]} (${how}): nothing it had put out is left (${r.still})`); bad(r, `${id} ${L[i]} (${how})`); } console.log(`      ${id}: ` + row.join('  ')); };
        for (const [id, L] of G2) await go(id, L, ['stun', 'lost']);
        const [id, L] = G2[0]; const left = await J(`FC.only('${id}')`); check(left === 1, `c. ${id} by itself`); await go(id, L, ['ice']);
        check(n > 0, `c. ${ids.join(' and ')}: ${n} moves stopped`); clock(ids.join(' '));
      }
    }
    check(!p.errs.length, 'no page error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  clock('all'); console.log(fails.length ? `FOECLEAN TEST FAILED (${fails.length})` : 'FOECLEAN TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
