'use strict';
// The flying foes and someone who stays up in the air: they go up after them, on the wing. Once the one they go for has been over SK.h of open
// air for a moment, each flyer climbs to their height as it flies, rounds them in wide turns and waits less between its blows; its dive bends
// after them (enemies.js SWOOP_UP), a thrown stone is thrown ahead of them, a crow's beak follows them. Back on the ground nothing of this is so.
// It flies as a thing with weight does: it is steered (acc: how hard), never set to a speed or a height, it goes for where they were a moment
// ago and not for every move they make, and out of a dive it goes on by and comes round again.
//   e._sky: seconds it has been hunting so (0: not); e._fw: what it flies with (v: its speed, y / vy: the height it is at and its climb)
(function () {
  const E = G.enemies, EP = E.Enemy.prototype, U = G.U, MV = G.FoeMoves;
  // k: how much faster it flies, acc: how hard it turns and gathers speed (m/s2), near: how wide it rounds them (m), lvl: how far over their
  // feet it keeps, rest: how fast its wait runs down
  const SK = (E.SKY = { h: 3, off: 2.2, see: 0.4, wait: 0.6, lead: 0.45, gap: 0.5, kinds: {
    bat: { k: 1.35, acc: 20, near: 6, lvl: 1.8, rest: 1.2, dive: 0.85, w: 0.4 }, ff_crow: { k: 1.2, acc: 17, near: 4, lvl: 1.2, rest: 1.5 }, ff_vulture: { k: 1.2, acc: 10, near: 8, lvl: 2.6, rest: 1.3, dive: 0.9 },
    ff_bookswarm: { k: 1.35, acc: 12, near: 5.5, lvl: 1.4, rest: 1.3, dive: 0.5 }, gargoyle: { k: 1.9, acc: 8, near: 8.5, lvl: 1.8, rest: 1.4, dive: 0.8, as: 'rockthrow', w: 1, far: 20 }, ff_cloudguard: { k: 1.8, acc: 7, near: 7.5, lvl: 1.4, rest: 1.3, dive: 0.4 }, ff_voidray: { k: 1.35, acc: 8, near: 7, lvl: 1.8, rest: 1.3, dive: 0.65 },
    ff_icehawk: { k: 1.25, acc: 14, near: 6.5, lvl: 2, rest: 1.3, dive: 0.5 },
    ff_windrider: { k: 1.45, acc: 9, near: 8.5, lvl: 1.5, rest: 1.5 }, ff_drone: { k: 1.3, acc: 13, near: 9, lvl: 1.5, rest: 1.3 },
  }, other: { k: 1.3, acc: 11, near: 6.5, lvl: 1.6, rest: 1.3 } });
  const row = (e) => SK.kinds[MV.keyOf(e.def)] || SK.other;
  const floorOf = (t) => { const w = G.world, y = w.floorBelow(t.pos.x, t.pos.y + 0.3, t.pos.z); return y > -50 ? y : t.pos.y - 99; };
  // whether whoever it goes for is up there and has been a moment (looked at ten times a second): a jump is not followed up
  function up(e, t, dt) {
    if (!e.flyer || e.boss || e.custom || e.ally || !t || !t.pos || !t.isPlayer) return false;
    e._skyT = (e._skyT || 0) - dt;
    if (e._skyT <= 0) { e._skyT = 0.1; const h = t.pos.y - floorOf(t); e._skyN = h > (e._sky > 0 ? SK.off : SK.h) ? (e._skyN || 0) + 0.1 : 0; }
    return e._skyN > (e._sky > 0 ? 0 : SK.see);
  }
  // the height its alt is counted from (enemies.js physics)
  const baseOf = (e) => { const P = G.player, w = G.world; if (e.airOn && w.navLayers > 1) return P.pos.y; const fl = w.navFloor(e.pos.x, e.pos.z, e.pos.y); return Math.max(isFinite(fl) ? fl : 0, P.pos.y); };
  function wing(e, t) {
    let f = e._fw; const now = G.game.time;
    if (!f || now - f.at > 0.5) { const s = (e.mv || 0) * e.speed; f = e._fw = { x: Math.sin(e.yaw) * s, z: Math.cos(e.yaw) * s, y: e.pos.y, vy: 0, tx: t.pos.x, ty: t.pos.y, tz: t.pos.z, tvx: 0, tvz: 0, side: Math.random() < 0.5 ? 1 : -1, ph: Math.random() * 6.28, at: now }; }
    f.at = now; return f;
  }
  // steered towards the speed (wx, wz) and the height y, as hard as it can and no harder
  function steer(e, f, c, wx, wz, y, dt) {
    // (out of a dive, faster than it flies: its wings are spread and brake it)
    if (e.hitWallFlag) { const q = Math.exp(-4 * dt); f.x *= q; f.z *= q; }
    let dx = wx - f.x, dz = wz - f.z; const d = Math.hypot(dx, dz), m = c.acc * dt * (Math.hypot(f.x, f.z) > e.speed * c.k + 1 ? 1.7 : 1); if (d > m) { dx *= m / d; dz *= m / d; } f.x += dx; f.z += dz;
    // (pressed to a wall it is lifted over it besides, climb: not counted in, or along a tower it would go up and up for good)
    // (it climbs on its way, the quicker it goes the steeper, and sinks faster than it climbs)
    const n = Math.hypot(f.x, f.z), vy = U.clamp((y - f.y) * 1.3, -4 - n * 0.5, 2.2 + n * 0.45); f.vy += U.clamp(vy - f.vy, -c.acc * 0.8 * dt, c.acc * 0.8 * dt); f.y += f.vy * dt;
    const up = e.climb || 0; f.y = U.clamp(f.y, e.pos.y - up - 3.5, e.pos.y - up + 3.5); e.alt = f.y - baseOf(e);
    return n > 0.05 ? { x: f.x / n, z: f.z / n, speed: n } : { x: 0, z: 0, speed: 0 };
  }
  // where they are as it sees it: a little behind what they do
  function seen(f, t, dt) {
    const v = t.vel || { x: 0, z: 0 }, q = 1 - Math.exp(-3.2 * dt);
    f.tx += (t.pos.x - f.tx) * q + v.x * dt * 0.6; f.tz += (t.pos.z - f.tz) * q + v.z * dt * 0.6; f.ty += (t.pos.y - f.ty) * q; f.tvx += (v.x - f.tvx) * q; f.tvz += (v.z - f.tvz) * q;
  }
  // (drawing itself up for a blow: it turns in on them, slower, and rises)
  E.skyAlong = function (e, t, dt) {
    const c = row(e), f = wing(e, t); seen(f, t, dt);
    const dx = f.tx - e.pos.x, dz = f.tz - e.pos.z, d = Math.hypot(dx, dz) || 1, s = e.speed * 0.6 * U.clamp((d - 3) / 3, -0.5, 1);
    return steer(e, f, c, dx / d * s + f.tvx * 0.5, dz / d * s + f.tvz * 0.5, f.ty + c.lvl + 0.9, dt);
  };
  // (its dive: from the speed it had up to the dive's own in SPUR s; over, it goes on the way it was going and pulls up out of it)
  const SPUR = 0.25;
  E.skyDive = (e, t) => { const f = e._fw, n = f ? Math.hypot(f.x, f.z) : 6; return U.lerp(Math.max(4, Math.min(n, 14)), E.SWOOP_UP.speed, Math.min(1, t / SPUR)); };
  E.skyOut = function (e, dir) { const f = e._fw; if (!f) return; const s = E.SWOOP_UP.speed * 0.85; f.at = G.game.time; f.x = dir.x * s; f.z = dir.z * s; f.y = e.pos.y; f.vy = dir.y * s; f.side = Math.random() < 0.5 ? 1 : -1; };
  const move0 = EP.decideMove;
  EP.decideMove = function (tgt, toT, distH, dt) {
    if (!up(this, tgt, dt)) { if (this._sky) { this._sky = 0; this._fw = null; this.alt = U.clamp(this.alt, 2.5, 4.5); } return move0.call(this, tgt, toT, distH, dt); }
    const c = row(this), f = wing(this, tgt), sp = this.speed * c.k; this._sky = (this._sky || 0) + dt; seen(f, tgt, dt);
    this.atkCd -= dt * (c.rest - 1); if (this.repoT > 0) this.repoT -= dt;
    const y = f.ty + c.lvl + 0.6 * Math.sin(G.game.time * 1.1 + f.ph);
    if (!this.hasLOS) { const o = move0.call(this, tgt, toT, distH, dt), s = o.speed || this.speed; return steer(this, f, c, o.x * s * c.k, o.z * s * c.k, y, dt); }
    // it makes for a point on the ring round them, a little on from where it is itself: far off that is straight in, near them a wide turn
    const ax = f.tx + f.tvx * SK.lead, az = f.tz + f.tvz * SK.lead, rx = this.pos.x - ax, rz = this.pos.z - az, a = Math.atan2(rz, rx) + f.side * (Math.hypot(rx, rz) > c.near * 2 ? 0.35 : 0.8);
    const gx = ax + Math.cos(a) * c.near - this.pos.x, gz = az + Math.sin(a) * c.near - this.pos.z, l = Math.hypot(gx, gz) || 1, s = Math.min(sp, Math.max(this.speed * 0.6, l * 1.5));
    let wx = gx / l * s + f.tvx * 0.45, wz = gz / l * s + f.tvz * 0.45; const n = Math.hypot(wx, wz); if (n > sp) { wx *= sp / n; wz *= sp / n; }
    return steer(this, f, c, wx, wz, y, dt);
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
