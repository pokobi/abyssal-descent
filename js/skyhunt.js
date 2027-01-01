'use strict';
// The flying foes and someone who stays up in the air: they come to them. While the one they go for is over SK.h of open air, each flyer climbs
// to their height, keeps up with where they are going, stays near and waits less between its blows; its dive bends after them (enemies.js
// SWOOP_UP), a thrown stone is thrown ahead of them, a crow's beak follows them. Back on the ground nothing of this is so.
//   e._sky: seconds it has been hunting so (0: not)
(function () {
  const E = G.enemies, EP = E.Enemy.prototype, U = G.U, MV = G.FoeMoves;
  // k: how much faster it flies, near: how close it stays (m), lvl: how far over their feet it keeps, rest: how fast its wait runs down
  const SK = (E.SKY = { h: 3, wait: 0.35, lead: 0.7, gap: 0.5, kinds: {
    bat: { k: 1.4, near: 6.5, lvl: 1.6, rest: 1.2, dive: 0.85, w: 0.35 }, ff_crow: { k: 1.3, near: 2.2, lvl: 1, rest: 1.6 }, ff_vulture: { k: 1.35, near: 7.5, lvl: 2, rest: 1.4, dive: 0.9 },
    ff_bookswarm: { k: 1.6, near: 5, lvl: 1.2, rest: 1.4, dive: 0.5 }, gargoyle: { k: 2.3, near: 8, lvl: 1.5, rest: 1.5, dive: 0.8, as: 'rockthrow', w: 1, far: 20 }, ff_cloudguard: { k: 2.3, near: 7, lvl: 1, rest: 1.3, dive: 0.4 }, ff_voidray: { k: 1.5, near: 6, lvl: 1.5, rest: 1.4, dive: 0.65 },
  }, other: { k: 1.4, near: 6, lvl: 1.5, rest: 1.3 } });
  const row = (e) => SK.kinds[MV.keyOf(e.def)] || SK.other;
  const floorOf = (t) => { const w = G.world, y = w.floorBelow(t.pos.x, t.pos.y + 0.3, t.pos.z); return y > -50 ? y : t.pos.y - 99; };
  // whether whoever it goes for is up there (looked at ten times a second)
  function up(e, t, dt) {
    if (!e.flyer || e.boss || e.custom || e.ally || !t || !t.pos || !t.isPlayer) return false;
    e._skyT = (e._skyT || 0) - dt; if (e._skyT <= 0) { e._skyT = 0.1; e._skyUp = t.pos.y - floorOf(t) > SK.h; }
    return e._skyUp;
  }
  // (drawing itself up for a blow: it goes along beside them, and keeps its height to theirs)
  E.skyAlong = function (e, t, dt) {
    const c = row(e), v = t.vel || { x: 0, z: 0 }, n = Math.hypot(v.x, v.z), P = G.player;
    e.alt = U.damp(e.alt, t.pos.y + c.lvl - Math.max(P.pos.y, G.world.navFloor(e.pos.x, e.pos.z, e.pos.y) || 0), 5, dt);
    return n > 0.5 ? { x: v.x / n, z: v.z / n, speed: Math.min(n, e.speed * c.k) } : { x: 0, z: 0 };
  };
  const move0 = EP.decideMove;
  EP.decideMove = function (tgt, toT, distH, dt) {
    if (!up(this, tgt, dt)) { if (this._sky) { this._sky = 0; this.alt = U.clamp(this.alt, 2.5, 4.5); } return move0.call(this, tgt, toT, distH, dt); }
    const c = row(this); this._sky = (this._sky || 0) + dt;
    this.atkCd -= dt * (c.rest - 1); if (this.repoT > 0) this.repoT -= dt;
    // (its height: physics() keeps it at alt over the page's own player or the floor, whichever is higher)
    const P = G.player, fl = G.world.navFloor(this.pos.x, this.pos.z, this.pos.y), base = Math.max(isFinite(fl) ? fl : 0, P.pos.y);
    this.alt = U.damp(this.alt, tgt.pos.y + c.lvl - base, 5, dt);
    if (!this.hasLOS || this.repoT > 0) { const o = move0.call(this, tgt, toT, distH, dt); o.speed = (o.speed || this.speed) * c.k; return o; }
    const v = tgt.vel || { x: 0, z: 0 }, sp = this.speed * c.k, t = Math.min(SK.lead, distH / sp), dx = toT.x + v.x * t, dz = toT.z + v.z * t, l = Math.hypot(dx, dz) || 1, o = { x: dx / l, z: dz / l, speed: sp };
    if (l < c.near) {
      // near enough: round them, going along with them
      const s = this.strafeDir || (this.strafeDir = Math.random() < 0.5 ? 1 : -1), q = l < c.near * 0.55 ? -0.7 : 0, w = Math.min(sp, this.speed) * 0.7, x = (-dz / l * s + dx / l * q) * w + v.x, z = (dx / l * s + dz / l * q) * w + v.z, n = Math.hypot(x, z) || 1;
      o.x = x / n; o.z = z / n; o.speed = Math.min(sp, n);
    }
    return o;
  };
  // (one whose own blow from above goes for the floor dives at the body instead, most of the time)
  // (gap: s between the starts of two such blows of a flock)
  const try0 = EP.tryAttack; let last = -9;
  EP.tryAttack = function (tgt, toT, distH) {
    const c = this._sky > SK.wait && !this.attackState && !(this.atkCd > 0) && this.state !== 'spawn' ? row(this) : null;
    if (c && c.dive && this.hasLOS && distH < (c.far || 12) && !(this.repoT > 0) && Math.abs(G.game.time - last) > SK.gap && Math.random() < c.dive) { last = G.game.time; this.attackState = { kind: c.as || 'swoop', t: 0, wind: c.w || 0.45 }; this.wind = 0; return; }
    return try0.apply(this, arguments);
  };
})();
