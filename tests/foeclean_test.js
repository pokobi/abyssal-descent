'use strict';
// A blow stopped short leaves nothing behind, solo, the game's clock stepped by hand and nothing drawn. Three rules, whoever's blow it is:
// the warnings of what will not come are gone within two frames; nothing strikes but where a warning lies (what had already left its hand
// goes on to its ring, js/foemoves.js AWAY, js/multiboss.js BS.loose); and it makes its next blow as if nothing had been.
//  a. foes: every move of every kind, frozen and felled as it winds up, frozen and felled as it strikes; stunned and held by the foot for
//     one move of each kind; the great worm's bite, and its coming up, once you are lost to it; the rings of the rock fall and the quake
//  b. guardians of the halls whose moves are cut short by what is done to them (HALL below): every move of theirs; what is their own of it -
//     feet, arms, the pillar's lane, the lances, the clod; a pool goes with the one of a pair whose it is
//  c. great foes of the elite hunt: held, and losing sight of you, one of two and by itself; copies, wisps and rings go with the move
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
  const T = (window.FC = { V, hits: null });
  // a warning's own ground: the circle or the lane drawn, the player's own width added
  const over = (o, x, z, pad) => {
    const m = o.m, dx = x - m.position.x, dz = z - m.position.z, u = m.material.uniforms;
    if (!u.uHW) { const f = u.uFan.value; return Math.hypot(dx, dz) <= o.r + pad && (f > 3.1 || Math.hypot(dx, dz) < 1.5 || Math.abs(G.U.wrapAngle(Math.atan2(dx, dz) - m.rotation.y)) < f + 0.35); }
    const a = m.rotation.y, c = Math.cos(a), s = Math.sin(a); return Math.abs(dx * c - dz * s) <= u.uHW.value + pad && Math.abs(dx * s + dz * c) <= u.uHL.value + pad;
  };
  T.lit = (f) => G.fx.teleAll().filter((o) => o.active && (!f || f(o)));
  T.xz = (o) => [+o.m.position.x.toFixed(1), +o.m.position.z.toFixed(1), +(o.r || o.m.scale.z).toFixed(1), +(o.t / o.ml).toFixed(2)];
  // every blow at the player: who, what, and whether a warning lay there (now, or in the frame before: it ends on the hit)
  let was = [];
  const dp0 = C.damagePlayer;
  C.damagePlayer = function (d, o) {
    if (T.hits) { const p = G.player.pos, all = was.concat(T.lit()); T.hits.push({ t: +GM.time.toFixed(2), src: o && o.src, k: o && o.blA, by: o && o.attacker && (o.attacker.name || (o.attacker.def && o.attacker.def.id)), seen: all.some((o2) => over(o2, p.x, p.z, 0.6)), full: Math.max(0, ...all.filter((o2) => over(o2, p.x, p.z, 0.6)).map((o2) => o2.t / o2.ml)) }); return 0; }
    return dp0.apply(this, arguments);
  };
  T.step = (n, dt, f) => { const P = G.player; for (let i = 0; i < n; i++) { was = T.lit(); P.hp = P.stats.maxHp; P.dead = false; if (f && f(i) === true) return i; GM.step(dt || 1 / 60, 1); if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } } return n; };
  // (what goes on burning or lying where it was set - a pool, a cloud - is seen by itself; a shot too)
  T.blind = () => T.hits.filter((h) => !h.seen && !/zone|pool|dot|bullet|proj/.test(h.src || ''));
  return 1;
}

function foes() {
  const { V } = FC, GM = G.game, P = G.player, MV = G.FoeMoves, H = MV.H, E = G.enemies, C = G.combat, T = FC;
  const FIRST = { 'ff_gravecaller bonebomb': 'raise' };
  let spot = null;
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
  const clean = () => { E.clear(); G.fx.clearTelegraphs(); C.projectiles.length = 0; for (const z of C.zones || []) z.t = z.dur; GM.objective = null; GM.waves = null; };
  const put = (def, D, o) => {
    clean(); const q = place(19); if (!q) return null;
    P.pos.copy(q.p).addScaledVector(q.d, Math.min(D, q.l)); P.vel.set(0, 0, 0); P.yaw = Math.atan2(q.d.x, q.d.z);
    const e = E.spawn(def, 9, q.p.clone(), { noLoot: true, packChild: true }); if (!e) return null;
    e.state = 'chase'; e.stateT = 0; e.aware = true; e.atkCd = 9; e.yaw = Math.atan2(q.d.x, q.d.z); if (e.flyer) e.pos.y += 2.4;
    if (o.hp) { e.hp = e.maxHp * o.hp; e.shield = 0; }
    if (o.friend) { const f = E.spawn(G.ENEMY_BY_ID[o.friend], 9, q.p.clone().add(V(-q.d.z * 2, 0, q.d.x * 2)), { noLoot: true, packChild: true }); if (f) { f.state = 'chase'; f.stateT = 0; f.atkCd = 1e9; f.hp = f.maxHp * 0.6; } }
    T.step(20); return e;
  };
  const near = {}; // (from where each was begun: asked for from there first the next time)
  const beginIt = (id, move) => {
    const def = G.ENEMY_BY_ID[id], k = id + ' ' + move, all = [];
    for (const o of [{}, { friend: 'skeleton_normal' }, { friend: 'skeleton_normal', hp: 0.45 }, { turned: true }]) for (const D of [3.5, 8, 5.5, 2, 11, 15]) all.push([o, D]);
    if (near[k]) all.unshift(near[k]);
    for (const [o, D] of all) {
      const e = put(def, D, o); if (!e || !e._mv) continue; const s = e._mv; if (o.turned) e.yaw += Math.PI;
      e.atkCd = 0; s.seen = 99; s.force = move;
      if (FIRST[k]) { s.force = FIRST[k]; T.step(600, 0, () => !(s.force || e.attackState || s.i)); T.step(90); s.force = move; e.atkCd = 0; }
      T.step(D > 5 ? 600 : 75, 0, () => {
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
    const r = { begun: false }, e = beginIt(id, move); if (!e) return r; r.begun = true;
    const A = e.attackState, w = A.wind || 0;
    if (when === 'wind' && !(w > 0.1)) { r.none = true; return r; }
    const n = T.step(60 * 8, 0, () => e.attackState !== A || (when === 'wind' ? A.t >= w * 0.6 : A.t >= w + 0.05));
    if (e.attackState !== A || n >= 60 * 8) { r.none = true; return r; }
    const mk = (A.marks || []).filter(({ o, n: g }) => o.active && o.gen === g), at = mk.length ? mk[mk.length - 1].o.m.position.clone() : null;
    r.had = T.lit().length; for (const o of E.list) o.atkCd = 1e9; DO[what](e); T.step(2);
    r.left = T.lit().map(T.xz); r.at = at && [+at.x.toFixed(1), +at.z.toFixed(1)];
    if (at) P.pos.set(at.x, at.y + 0.02, at.z); P.vel.set(0, 0, 0); const stand = P.pos.clone();
    T.hits = []; T.step(60 * 4, 0, () => { P.pos.copy(stand); P.vel.set(0, 0, 0); for (const o of E.list) if (o.atkCd < 5) o.atkCd = 1e9; });
    r.hits = T.hits.length; r.blind = T.blind(); T.hits = null; r.late = T.lit().map(T.xz);
    if (what !== 'felled') {
      // its next: from where it began this one
      const [o, D] = near[id + ' ' + move]; void o; P.pos.copy(spot.p).addScaledVector(spot.d, Math.min(D, spot.l)); e.atkCd = 0; if (e._mv) { e._mv.seen = 99; e._mv.cd = {}; }
      r.next = T.step(60 * 14, 0, () => !!e.attackState || !!e.erupt || !e.alive || e.atkCd > 0.2) < 60 * 14;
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
    const at = P.pos.clone(); let blind = 0; T.step(60 * 6, 0, () => { P.pos.copy(at); const b = e.burrowed, lit = T.lit().length; T._w = [b, lit]; return false; });
    blind = T.blind().length; out.blind = blind; out.next = !!T.hits.length || !!e.erupt || !e.burrowed; T.hits = null; clean(); return out;
  };
  return 1;
}

function halls() {
  const { V } = FC, GM = G.game, P = G.player, BS = G.bosses, T = FC, C = G.combat;
  C.playerHitsOnly = 0;
  const me = () => BS.active || BS.all()[0];
  const mine = (b) => T.lit((o) => o.mbOwner === b), fast = (b) => mine(b).filter((o) => !o.free);
  T.moves = () => { const b = me(); return b.attackList ? b.attackList() : b.S.attacks.map((a) => a.id || a.k); };
  const ready = (b) => {
    if (b.def.id === 'fb_frozen') { b.phase = 2; if (b.chestOut) { b.chestP.hp = 1; b.refreeze(); } }
    if (b.def.id === 'fb_grave' && b.lanOut > 0) b.relight();
    if (b.def.id === 'fb_foundry' || b.def.id === 'fb_sanctum') b.phase = 1;
    if (b.def.id === 'fb_halls' && !b.split) for (const a of b.arms) if (!a.alive) { a.alive = true; a.part.alive = true; a.part.hp = a.part.maxHp; }
    if (b.def.id === 'fb_flooded') for (const a of b.arms) { a.regrowT = 0; a.g = 1; a.cutAt = null; a.part.alive = true; a.ctl.scale.setScalar(1); }
    b.hp = b.maxHp; if (b.hpSeen !== undefined) b.hpSeen = b.hp; if (b.hp0 !== undefined) b.hp0 = b.hp; if (b._hp0 !== undefined) b._hp0 = b.hp;
  };
  // what is done to each to cut its move short, as the fight does it
  const CUT = {
    fb_frozen: (b) => { b.chestP.hp = 0; }, fb_grave: (b) => { b.lantern.hp = 0; },
    fb_shaft: (b) => { if (!b.airborne()) return false; b.crashCd = 0; b.wingAcc = b.maxHp; }, fb_foundry: (b) => { b.hp = b.maxHp * 0.6; },
    fb_plant: (b) => { b.insulBroken(0); }, fb_sanctum: (b) => { b.hp = b.maxHp * 0.58; }, fb_pillars: (b) => { b.flinch(); },
    fb_flooded: (b) => { b.slump(); }, fb_halls: (b) => { const u = b.act.uses || (b.act.sub && b.act.sub.uses); if (!u) return false; b.sever(b.arms.find((a) => a.key === u[0])); },
  };
  const far = (b) => { P.vel.set(0, 0, 0); const w = G.world, c = w.arenaCenter; const d = V(c.x - b.pos.x, 0, c.z - b.pos.z); if (d.length() < 2) d.set(0, 0, 1); d.normalize(); P.pos.set(b.pos.x + d.x * 8.5, 0.05, b.pos.z + d.z * 8.5); };
  const force = (b, i) => { if (b.attackList && b.forceAttack) b.forceAttack(i); else { b.state = 'fight'; b.act = Object.assign({ t: 0, step: 0 }, b.S.attacks[i]); b.pose = b.S.build ? b.pose : { n: null, k: 0 }; } };
  const rest = (b) => { C.projectiles.length = 0; G.fx.clearTelegraphs(); b.act = null; if (b.putAway) b.putAway(); };
  T.hall = (i, when) => {
    const b = me(), id = b.def.id, r = { move: T.moves()[i] };
    T.step(400, 1 / 30, () => { b.cd = 99; return b.state === 'fight' && !b.act; }); ready(b); b.cd = 99; far(b); T.step(3); far(b);
    force(b, i); const A = b.act;
    // cut as its first warning has been out a moment, or as the last of its blows is under way
    let lit = 0; const n = T.step(60 * 9, 0, () => { b.hp = Math.max(b.hp, b.maxHp * 0.9); if (!b.act || b.act !== A) return true; const f = fast(b); if (f.length) lit++; return when === 'late' ? f.some((o) => o.t / o.ml > 0.85) : lit > 14; });
    if (!b.act || b.act !== A || n >= 60 * 9) { r.none = true; rest(b); return r; }
    const F = fast(b), at = F[F.length - 1].m.position.clone(); r.had = F.length; r.k = A.k;
    if (CUT[id](b) === false) { r.none = true; rest(b); return r; }
    T.step(2); r.off = b.act !== A; r.left = fast(b).map(T.xz); r.loose = mine(b).length;
    P.pos.set(at.x, 0.05, at.z); const s = P.pos.clone(); T.hits = [];
    T.step(60 * 3, 0, () => { b.cd = 99; P.pos.copy(s); P.vel.set(0, 0, 0); });
    r.hits = T.hits.length; r.blind = T.blind(); T.hits = null;
    // on its feet, and at its next
    T.step(60 * 9, 1 / 30, () => b.state === 'fight' && !b.act); far(b); b.cd = 0; r.next = T.step(60 * 8, 1 / 30, () => { if (b.graceT > 0) b.graceT = 0; return !!b.act; }) < 60 * 8; r.st = b.state;
    rest(b); return r;
  };
  // what is each one's own
  T.own = () => {
    const b = me(), id = b.def.id, L = T.moves(), out = {}, go = (k, f, s) => { T.step(400, 1 / 30, () => { b.cd = 99; return b.state === 'fight' && !b.act; }); ready(b); b.cd = 99; far(b); force(b, L.indexOf(k)); const A = b.act; const n = T.step((s || 9) * 60, 0, () => { b.hp = Math.max(b.hp, b.maxHp * 0.9); return b.act !== A || f(A); }); return b.act === A && n < (s || 9) * 60 ? A : null; };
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
      const A = go('topple', (a) => a.pill && a.pill.st === 'crack' && a.pill.lane); out.crack = !!A; const p = A && A.pill, l = p && p.lane; b.flinch(); T.step(2); out.st = p && p.st; out.lane = !!(l && l.active); T.step(90); out.later = p && p.st; out.ok = out.crack && out.st === 'up' && !out.lane && out.later === 'up';
    }
    if (id === 'fb_foundry') {
      const n0 = C.zones.length; const A = go('spit', () => C.zones.length > n0 && C.zones.some((z) => z.kind === 'fbmelt'), 12); out.pool = !!A || C.zones.some((z) => z.kind === 'fbmelt'); out.whose = C.zones.filter((z) => z.kind === 'fbmelt').every((z) => z.mbOwner === b);
      out.ok = out.pool && out.whose;
    }
    rest(b); return Object.keys(out).length ? out : null;
  };
  // a pair: the pool of the one felled goes, the other's stays
  T.pair = () => {
    const [a, b] = BS.all(), out = { n: BS.all().length }, z = (o) => C.zones.filter((q) => q.kind === 'fbmelt' && q.mbOwner === o && q.t > 0).length;
    for (const o of [a, b]) { o.cd = 99; o.act = { k: 'spit', t: 0 }; o.state = 'fight'; }
    T.step(60 * 9, 0, () => { a.cd = b.cd = 99; return z(a) > 0 && z(b) > 0; }); out.before = [z(a), z(b)]; for (const q of a.parts) q.hp = 0; a.hp = 0; a.kill(); T.step(3); out.after = [z(a), z(b)]; out.up = !b.dead; out.ok = out.before[0] > 0 && out.before[1] > 0 && !out.after[0] && out.after[1] > 0 && out.up; return out;
  };
  return 1;
}

function hunt() {
  const { V } = FC, P = G.player, BS = G.bosses, T = FC, C = G.combat, H = G.Hunt;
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
    let k = 0; const A = b.act, props = () => (b.objs || []).filter((o) => o !== b.shade && o.parent).length;
    const n = T.step(60 * 7, 0, () => { calm(); if (b.act !== A) return true; if (T.lit((o) => o.mbOwner === b).length || props() || (A.fx && A.fx.length)) k++; return k > 12; });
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
      const kinds = await J("(() => { const MV = G.FoeMoves, seen = new Set(), out = []; for (const d of G.ENEMIES) { const k = MV.keyOf(d); if (!k || !MV.T[k] || seen.has(k)) continue; seen.add(k); out.push([d.id, MV.T[k].map((m) => [m.id, !!(m.kind || m.away || m.loose || m.stop)])]); } return out; })()");
      let n = 0, away = 0; const miss = [];
      for (const [id, moves] of kinds.filter(([k]) => want(k))) {
        let first = true;
        for (const [m, own] of moves) {
          const L = [['wind', 'frozen']]; if (own) L.push(['wind', 'felled'], ['strike', 'frozen'], ['strike', 'felled']); if (first) L.push(['wind', 'stun'], ['wind', 'root']);
          for (const [when, what] of L) {
            const r = await J(`FC.cut('${id}', '${m}', '${when}', '${what}')`); if (!r.begun) { miss.push(id + ' ' + m); break; } if (r.none) continue; n++; first = false;
            if (when === 'strike') { if (r.left.length) { away++; check(r.hits > 0 || r.left.length > 1, ` ${id} ${m} ${what} as it strikes: the ring left is struck`); console.log(`      ${id} ${m} (${what}, off by itself): rings ${r.left.length}, blows there ${r.hits}`); } r.left = r.late; }
            bad(r, `${id} ${m}, ${what} as it ${when === 'wind' ? 'winds up' : 'strikes'}`);
          }
        }
      }
      check(n > 0, `a. ${n} blows of ${kinds.length} kinds stopped short (${away} had left the hand: they go on to their rings)`); if (miss.length) console.log('      not begun here: ' + miss.join(', ')); clock('foes');
      if (!only.length) {
        const w = await J('FC.worm()'); check(w.bit && w.you === 0 && w.dec > 0, `a. the great worm bites the decoy it goes for, not you ${w.far} m off ${JSON.stringify(w)}`); check(w.ring && !w.left && !w.blind && w.next, 'a. held under the floor as its ring runs: no ring left, it does not come up unseen, and comes again');
      }
    }
    // ---------------- b. guardians ----------------
    if (does('halls')) {
      let first = true;
      for (const f of ['frozen', 'grave', 'shaft', 'foundry', 'plant', 'sanctum', 'pillars', 'flooded', 'halls'].filter((k) => want(k) || want('fb_' + k))) {
        await area(7, f, 'boss', null, 'G.bosses.all().length === 1 && !G.bosses.all().some((b) => b._intro || b.state === "intro")');
        await p.eval("(() => { const w = G.world, P = G.player; P.pos.set(w.arenaCenter.x, 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); return 1; })()");
        await p.eval('(() => { FC.step(900, 1 / 30, () => G.bosses.all().length === 1 && G.bosses.all().every((b) => !b._intro && b.state !== "intro")); return 1; })()');
        if (first) { await p.eval(`(${halls})()`); first = false; }
        const L = await J('FC.moves()'); let n = 0; const row = [];
        for (let i = 0; i < L.length; i++) for (const when of ['early', 'late']) {
          const r = await J(`FC.hall(${i}, '${when}')`); if (r.none) { row.push(L[i] + (when === 'late' ? "'" : '') + ' -'); continue; } n++; row.push(`${L[i]}${when === 'late' ? "'" : ''} ${r.had}>${r.left.length}${r.loose ? '+' + r.loose : ''}`);
          check(r.off, ` fb_${f} ${L[i]}: cut short`); bad(r, `fb_${f} ${L[i]} (${when})`);
        }
        console.log('      ' + row.join('  ')); check(n > 0, `b. fb_${f}: ${n} moves cut short`);
        const o = await J('FC.own()'); if (o) check(o.ok, `b. fb_${f}: its own ${JSON.stringify(o)}`); clock(f);
        if (f === 'foundry') { await area(7, f, 'boss', { id: 'extra', lv: 6 }, 'G.bosses.all().length === 2 && !G.bosses.all().some((b) => b._intro || b.state === "intro")'); const q = await J('FC.pair()'); check(q.ok, `b. a pair: the pools of the one felled go with it, the other's stay ${JSON.stringify(q)}`); }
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
