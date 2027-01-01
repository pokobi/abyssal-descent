'use strict';
// Blows at one who stays up in the air (a jet pack, a long hang on a hook): who counts as up there, whose turn it is to strike at them, the
// mark they see, and the pieces such a blow is made of. The blows themselves: fboss_air.js (the guardians), hunt_air.js (the strong
// foes of the elite hunt), foemoves_air.js (the common foes).
//  - Up there: more than AIR.H over the floor beneath for AIR.T s on end. Touching anything to stand on, a ladder or water, or coming down below that,
//    starts the count anew. Over a void the floor is the one last stood on. Kept for each player by the page that works the foes out; never for
//    the mercenary, a summoned ally or a decoy.
//  - A blow at one up there: first its wind-up (WIND s at the least), the mark going with them; then it is aimed (AIR.lock: the mark goes
//    to where they will be by then, going on as they are, and stays there) and lands HOLD s later at the soonest. One who turns as it is aimed is out of it;
//    one who hangs still or goes straight on is not. No more than HITS of all there are land on one within SPAN s (AIR.room). Nothing takes them down.
// One who strikes: AIR.can(o, tgt, gap) in the choice of its move; AIR.start(o, T, foe) as it begins; AIR.aim / lock / off for the mark.
(function () {
  const U = G.U, V = U.V, MV = G.FoeMoves, E = G.enemies;
  const AIR = (G.Air = { H: 3.5, T: 1.5, WIND: 0.6, HOLD: 0.3, GAP: { boss: 4, elite: 5, foe: 6 }, MOST: 3, HITS: 3, SPAN: 3, disabled: false });
  const P = () => G.player, C = () => G.combat;

  // ------------------------------------------------ who is up there
  // (the shared game gives every player it has: host.js) gnd: stands on something, held: carried by a foe or the world, not by themselves
  const held = (p) => !!(p.liftVy != null || p.liftLock || p.dragT > 0 || p.mantle || p.climbing || p.swimming || p.inWater);
  AIR.players = () => { const p = P(); return p ? [{ id: 0, pos: p.pos, gnd: !!p.grounded, dead: !!p.dead, held: held(p) }] : []; };
  const S = new Map(); let clock = 0;
  const fresh = (id) => ({ id, t: 0, h: 0, base: null, w: null, p: null, v: V(), due: [] });
  AIR.clock = () => clock;
  AIR.stateOf = (id) => S.get(id) || null;
  AIR.tick = function (dt) {
    clock += dt; const w = G.world, L = AIR.players(), seen = new Set(); if (!w || !w.floorBelow) return;
    for (const q of L) {
      seen.add(q.id); let s = S.get(q.id); if (!s) S.set(q.id, (s = fresh(q.id)));
      if (s.w !== w) { s.w = w; s.base = null; s.t = 0; }
      const f = w.floorBelow(q.pos.x, q.pos.y + 0.05, q.pos.z);
      if (f > -50) s.base = f; else if (s.base === null) s.base = q.pos.y;
      if (q.gnd) s.base = q.pos.y;
      // (how fast they go, from where they were: a guest's is known no other way)
      if (!s.p || dt <= 0) s.p = V(q.pos.x, q.pos.y, q.pos.z); else { const k = Math.min(1, dt * 20); for (const x of ['x', 'y', 'z']) s.v[x] += (U.clamp((q.pos[x] - s.p[x]) / dt, -22, 22) - s.v[x]) * k; s.p.set(q.pos.x, q.pos.y, q.pos.z); }
      s.h = q.pos.y - s.base;
      const up = !q.gnd && !q.dead && !q.held && s.h > AIR.H && !(G.Strata && G.Strata.ladders && G.Strata.ladders.length && G.Strata.atLadder(q));
      s.t = up ? s.t + dt : 0;
    }
    for (const id of S.keys()) if (!seen.has(id)) S.delete(id);
  };
  AIR.reset = () => { S.clear(); busy.length = 0; };
  // The one a foe goes for now, if they are up there: their state { id, t, h: how high over the floor beneath, base: that floor's height }, else null.
  // tgt: a common foe's target (enemies.js target); without it "the player" as a guardian or a strong foe sees them
  AIR.up = function (tgt) {
    if (AIR.disabled || (G.Lobby && G.Lobby.active)) return null;
    if (tgt) { if (!tgt.isPlayer) return null; } else if ((G.bosses && G.bosses.swapMerc) || (G.Hunt && G.Hunt.swapT)) return null;
    const s = S.get(MV ? MV.who() : 0); return s && s.t >= AIR.T ? s : null;
  };

  // ------------------------------------------------ whose turn it is
  const last = new WeakMap(), busy = [];   // (when each struck at one up there last; the common foes at it now: { o, id, end })
  const going = (id) => { let n = 0; for (let i = busy.length - 1; i >= 0; i--) { const b = busy[i]; if (b.end <= clock || b.o.alive === false) busy.splice(i, 1); else if (b.id === id) n++; } return n; };
  // may o begin one now? gap: seconds between two of its own. foe: a common one (no more than MOST of them at one player at once)
  AIR.can = function (o, tgt, gap, foe) {
    const s = AIR.up(tgt); if (!s) return null;
    if (clock - (last.has(o) ? last.get(o) : -99) < (gap || AIR.GAP.boss)) return null;
    return foe && going(s.id) >= AIR.MOST ? null : s;
  };
  AIR.rested = (o, gap) => clock - (last.has(o) ? last.get(o) : -99) >= gap;
  // everyone up there now: their states
  AIR.allUp = () => (AIR.disabled || (G.Lobby && G.Lobby.active) ? [] : [...S.values()].filter((s) => s.t >= AIR.T));
  // (more: one more of a row it has begun: its rest is counted from the first)
  AIR.start = function (o, T, foe, more) { if (!more) last.set(o, clock); if (foe) { const id = MV ? MV.who() : 0; going(id); busy.push({ o, id, end: clock + (T || 2) }); } };

  // ------------------------------------------------ the pieces
  // the middle of their body, a copy
  AIR.chest = (tgt) => (tgt && tgt.eye ? V(tgt.pos.x, tgt.pos.y + 1, tgt.pos.z) : V(P().pos.x, P().pos.y + 1, P().pos.z));
  // where that will be in T s, going on as they are (k: how much of it is reckoned with); never through a wall, nor into the floor
  AIR.lead = function (T, k, tgt) {
    const c = AIR.chest(tgt), s = S.get(MV ? MV.who() : 0); if (!s || !s.p) return c; k = k === undefined ? 1 : k;
    const p = V(c.x + s.v.x * T * k, c.y + s.v.y * T * k * 0.8, c.z + s.v.z * T * k); if (s.base !== null) p.y = Math.max(p.y, Math.min(c.y, s.base + 2.2));
    return p.distanceToSquared(c) > 0.01 ? AIR.wayTo(c, p, 0) : c;
  };
  // is there room for one more to land on them T s from now? No more than HITS within SPAN s, whoever they come from. take: this one is among them from now on. (more: s over, for those that do not land just when they are reckoned to)
  AIR.room = function (T, take, more) {
    const s = S.get(MV ? MV.who() : 0); if (!s) return true; const span = AIR.SPAN + (more || 0), t = clock + T, L = (s.due = s.due.filter((x) => x > clock - AIR.SPAN - 0.6)), A = [...L, t].sort((a, b) => a - b);
    if (take) L.push(t);   // (begun already: it counts, room or none)
    for (let i = 0; i + AIR.HITS < A.length; i++) if (A[i + AIR.HITS] - A[i] < span && A[i] <= t && t <= A[i + AIR.HITS]) return false;
    return true;
  };
  // no more than this of a blow's own number (k: what it is multiplied by on its way), so that none of them takes more than 45% of their health
  AIR.most = (dmg, k) => Math.min(dmg, 0.45 * (AIR.full ? AIR.full() : P().stats.maxHp) / Math.max(0.1, k || 1) / (C().ENEMY_DMG || 1) / 1.2);
  // how near the body of whoever is looked at now (t: as a move's each gives it, or none: "the player") comes to a point / to a line from a to b
  const q0 = V(), q1 = V();
  const near = (x, y, z, p) => { const h = Math.max(0.3, Math.min(1.45, y - p.y)); return Math.hypot(x - p.x, y - p.y - h, z - p.z); };
  AIR.near = (c, t) => near(c.x, c.y, c.z, t ? t.pos : P().pos);
  AIR.nearLine = function (a, b, t) {
    const p = t ? t.pos : P().pos, L = a.distanceTo(b), n = Math.max(1, Math.ceil(L / 0.25)); let m = 1e9;
    for (let i = 0; i <= n; i++) { q0.lerpVectors(a, b, i / n); m = Math.min(m, near(q0.x, q0.y, q0.z, p)); }
    return m;
  };
  // nothing solid between two points
  AIR.open = (a, b) => { const w = G.world; return !w || !w.los || w.los(a, b); };
  // where a straight way from a to b (and on, over: metres past it) is stopped by something solid
  AIR.wayTo = function (a, b, over) {
    const d = q1.copy(b).sub(a), L = d.length() + (over || 0); d.normalize(); const w = G.world, h = w && w.raycast ? w.raycast(a, d.clone(), L) : null;
    return a.clone().addScaledVector(d, h ? Math.max(0, h.t - 0.05) : L);
  };
  // the height of a roof over p (up to h over it), or Infinity
  AIR.roof = (p, h) => { const w = G.world, r = w && w.raycast ? w.raycast(V(p.x, p.y + 0.1, p.z), V(0, 1, 0), h || 20) : null; return r ? p.y + 0.1 + r.t : Infinity; };
  // a floor one may be knocked down onto: no void, no molten iron under it
  AIR.safe = function (p) {
    const w = G.world; if (!w || !w.floorBelow) return false; const f = w.floorBelow(p.x, p.y + 0.05, p.z); if (!(f > -50) || (w.killY !== undefined && f <= w.killY)) return false;
    if (w.navIdx && w.nf) { const i = w.navIdx(p.x, p.z, f + 1); if (i >= 0 && w.nb && w.nb[i]) return false; }
    return !(C().zones || []).some((z) => z.enemy && z.pos && Math.hypot(z.pos.x - p.x, z.pos.z - p.z) < (z.r || 0) + 0.5 && Math.abs(z.pos.y - f) < 1.5);
  };
  // a shot sent so that it is at `to` in HOLD s or a little more (T), straight: what it is made of, o as for C.spawnProjectile (dmg with the foe's own scale on it)
  AIR.shoot = function (by, from, to, T, o) {
    const d = to.clone().sub(from), L = d.length() || 0.01, t = Math.max(AIR.HOLD, T || 0.45);
    return C().spawnProjectile(Object.assign({ kind: 'rock', pos: from.clone(), vel: d.multiplyScalar(1 / t), grav: 0, owner: 'enemy', radius: 0.4, life: t * (1 + 14 / L), attacker: by }, o || {}));
  };

  // ------------------------------------------------ the mark
  // A hoop lying in the air about their feet as wide as the blow (r) and a second one closing onto it until it is aimed; a hoop across the way it comes, in
  // front of them, closing onto the breast until it lands; a thin line from the one who strikes. tall: the blow is a whole column from the floor up
  // AIR.aim(tgt, { from, T, r, col, tall }) -> its number; AIR.lock(n, at, T) as it is aimed; AIR.drop(n) if it does not come
  let num = 0;
  const show = (n, ...a) => { if (MV) MV.show(n, ...a); };
  AIR.aim = function (tgt, o) { const n = ++num; show('airAim', n, MV ? MV.who() : 0, AIR.chest(tgt), o.from ? o.from.clone() : AIR.chest(tgt), o.T || AIR.WIND, o.r || 1.2, o.col || 0xff5030, o.tall ? 1 : 0); return n; };
  AIR.lock = function (n, at, T, from) { show('airLock', n, at.clone(), T || AIR.HOLD, from ? from.clone() : null); if (MV) MV.sound('airLock', at.clone()); };
  AIR.drop = (n) => { if (n) show('airOff', n); };
  // where the player of that number is on this page (host.js, client.js)
  AIR.seen = (id) => (!MV || MV.isMe(id) ? P().pos : MV.where(id));

  if (!MV) return;
  const out = [], pool = [], up0 = G.vfx.update, clr0 = G.vfx.clear, UP = V(0, 1, 0), a0 = V(), b0 = V(), d0 = V(), qq = new THREE.Quaternion();
  const c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  let geo = null;
  function make() {
    if (!geo) {
      const band = new THREE.RingGeometry(0.93, 1, 56), flat = band.clone().rotateX(-Math.PI / 2);
      geo = { band, flat, disc: new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), rod: new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), wall: new THREE.CylinderGeometry(1, 1, 1, 40, 1, true) };
    }
    const g = new THREE.Group(), M = {}, mk = (k, ge) => { const m = new THREE.Mesh(ge, new THREE.MeshBasicMaterial({ color: 0xff5030, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; m.renderOrder = 7; g.add(m); M[k] = m; };
    mk('hoop', geo.flat); mk('close', geo.flat); mk('fill', geo.disc); mk('front', geo.band); mk('line', geo.rod); mk('wall', geo.wall);
    return { g, M };
  }
  AIR.warm = () => { const o = make(); for (const k in o.M) o.M[k].material.opacity = 0.01; return o.g; };   // (its surfaces, for the warm-up)
  const done = (o) => { o.g.visible = false; if (o.g.parent) o.g.parent.remove(o.g); pool.push(o); };
  function draw(o, dt) {
    o.t += dt; const M = o.M, lock = o.lt !== undefined, body = lock ? null : AIR.seen(o.who);
    if (body) o.at.set(body.x, body.y + 1, body.z);
    if (lock) o.lt += dt;
    const k = lock ? c01(o.lt / o.H) : 0, w = lock ? 1 : c01(o.t / o.T), on = c01(o.t / 0.12) * (o.end ? c01(1 - o.end / 0.16) : 1), fy = o.at.y - 1.05, r = o.r;
    if (lock && o.lt >= o.H && !o.end) o.end = 0.001; if (o.end) { o.end += dt; if (o.end > 0.16) return false; }
    if (!lock && o.t > o.T + 2.5) return false;   // (no more word of it)
    M.hoop.position.set(o.at.x, fy, o.at.z); M.hoop.scale.set(r, 1, r); M.hoop.material.opacity = on * (lock ? 0.95 : 0.55 + 0.2 * w);
    const cr = r * (1 + 1.1 * (1 - w)); M.close.position.copy(M.hoop.position); M.close.scale.set(cr, 1, cr); M.close.visible = !lock; M.close.material.opacity = on * 0.6 * w;
    M.fill.position.copy(M.hoop.position); { const f = Math.max(0.01, r * (lock ? k : 0.01)); M.fill.scale.set(f, 1, f); } M.fill.visible = lock; M.fill.material.opacity = on * 0.3;
    // the line and the hoop across it
    b0.copy(o.at); a0.copy(o.from); d0.copy(b0).sub(a0); const L = d0.length();
    const lined = L > 2.5 && !o.tall; M.line.visible = M.front.visible = lined;
    if (lined) {
      d0.multiplyScalar(1 / L); qq.setFromUnitVectors(UP, d0);
      const L1 = Math.max(0.1, L - 2.2), s0 = Math.min(1, L * 0.1); M.line.position.copy(a0).addScaledVector(d0, (s0 + L1) / 2); M.line.quaternion.copy(qq); { const q = lock ? 0.035 : 0.018; M.line.scale.set(q, Math.max(0.1, L1 - s0), q); } M.line.material.opacity = on * (lock ? 0.8 : 0.22 + 0.25 * w);
      M.front.position.copy(b0).addScaledVector(d0, -2.2); M.front.quaternion.setFromUnitVectors(a0.set(0, 0, 1), d0); { const f = (lock ? 1 - 0.65 * k : 1.35 - 0.35 * w) * Math.min(r, 1.3); M.front.scale.set(f, f, 1); } M.front.material.opacity = on * (lock ? 0.9 : 0.3 + 0.25 * w);
    }
    M.wall.visible = !!o.tall; if (o.tall) { const y0 = Math.min(o.from.y, fy), h = o.at.y + 1.2 - y0; M.wall.position.set(o.at.x, y0 + h / 2, o.at.z); M.wall.scale.set(r, h, r); M.wall.material.opacity = on * (lock ? 0.16 + 0.12 * k : 0.07); }
    return true;
  }
  G.vfx.update = function (dt) { up0.apply(this, arguments); for (let i = out.length - 1; i >= 0; i--) if (!draw(out[i], dt)) { const o = out[i]; out.splice(i, 1); done(o); } };
  G.vfx.clear = function () { clr0.apply(this, arguments); for (const o of out) done(o); out.length = 0; };
  MV.V.airAim = function (n, who, at, from, T, r, col, tall) {
    const o = pool.pop() || make(); Object.assign(o, { n, who, at: V(at.x, at.y, at.z), from: V(from.x, from.y, from.z), T, r, tall, t: 0, lt: undefined, H: 0, end: 0 });
    for (const k in o.M) o.M[k].material.color.setHex(col); o.g.visible = true; G.scene.add(o.g); out.push(o); draw(o, 0);
  };
  MV.V.airLock = function (n, at, T, from) { const o = out.find((x) => x.n === n); if (!o) return; o.at.set(at.x, at.y, at.z); if (from) o.from.set(from.x, from.y, from.z); o.lt = 0; o.H = T; };
  MV.V.airOff = function (n) { const o = out.find((x) => x.n === n); if (o && !o.end) { o.end = 0.001; if (o.lt === undefined) { o.lt = 0; o.H = 9; } } };
  AIR.marks = () => out;
  // aimed: a short rising scrape where they are
  MV.S.airLock = (pos) => G.sfx.make(pos, 0.45, 0.9, (k) => { k.nz({ f: [['bandpass', 900, 3, 2600, 0.16]], g: 0.7, a: 0.02, d: 0.16 }); k.tn({ type: 'triangle', f0: 620, f1: 930, g: 0.22, a: 0.01, d: 0.14 }); });

  // every frame, before the foes and the guardians think
  const eu0 = E.update;
  E.update = function (dt) { try { AIR.tick(dt); } catch (e) { console.error(e); } return eu0.apply(this, arguments); };
  const ec0 = E.clear;
  if (ec0) E.clear = function () { AIR.reset(); return ec0.apply(this, arguments); };
})();
