'use strict';
// The elite hunt's great foes (hunt.js) on more than one floor: where you stand high up - a gallery, a roof, a stack of blocks - they
// come up, or strike you there from below (pokobi, 2026-12-23: four metres up nothing of theirs but a shot came to you).
//  - By the way there is: a route on foot no longer than H.WAY to your floor, or any at all where it can do nothing from below (world.js
//    updateFlow, the routes every foe walks): it runs up by it, begins no move on the way, and fights you there as it does on the
//    ground (H.climb, H.stepUp).
//  - No such way: of its own moves it takes those that go up to you - shots, what falls on you, a leap - and in the place of one that
//    does not, a blow as heavy from a leap (BS.atk.huup): up to your floor, down on your place, and there it stays if it has room to
//    stand, else back where it came from. From where it neither sees you nor can leap it goes to a place of its floor where it can (H.perch).
//  - What its body reaches from below: H.REACH of its height. A block you can hop onto is no cover from its swing.
// The guardians' moves are written for a floor at y 0. Off it one runs with everything about it carried down by the height of the floor
// its move is on (H.at: itself, you, the camera, what it asks of the world), and all it makes carried back up. On the ground, you no
// higher than a kerb, none of this runs.
(function () {
  const H = G.Hunt, BS = G.bosses, U = G.U, V = U.V, PI = Math.PI;
  H.LEV = 1.2;                         // m: no more than this between two floors, and it is one floor to a fight (a leap's blast goes this high)
  H.KERB = 0.35;                       // m: a floor this much off its own: warnings lie on yours too
  H.REACH = 0.7; H.REACH_MAX = 2.2;    // how high its swing goes, by its height
  H.WAY = 42;                          // how long a way on foot it takes to your floor (steps of a metre, dearer along walls)
  H.WAY_T = 8;                         // s on that way with no blow struck: it strikes from where it is, then goes on
  H.LEAP_AIR = 0.6; H.LEAP_REC = 0.7;  // a leap to another floor: its time in the air (more, the higher and the farther), and on its feet again
  H.LEAP_FAR = 15;                     // no farther than this
  const T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), Q = [], DIR = new THREE.Vector3();
  const live = () => !G.Duel || G.Duel.authority;

  // ---------------- its floor and yours ----------------
  // the height its feet are at: its floor, or on the way through the air between two
  H.feet = (b) => { const hu = b.hu; return hu.airY != null ? hu.airY : hu.fy || 0; };
  // the floor "the player" (or a decoy, an ally: pos) is on, or over in the air. In deep water: the water's own top
  function floorOf(pos, swap) {
    const w = G.world, P = G.player;
    if (!swap && P.inWater) return pos.y;
    const y = swap ? w.floorBelow(pos.x, pos.y + 0.3, pos.z) : BS.standY();
    return y > -50 ? y : null;
  }
  H.sight = function (b, pos, swap, dt) {
    const hu = b.hu, y = floorOf(pos, swap);
    if (hu.fy === undefined) hu.fy = 0;
    if (!hu.own) { hu.own = true; wrapOwn(b); }
    if (hu.ty === undefined) hu.ty = y === null ? 0 : y;
    // (a step up, a hop over something: not at once)
    if (y !== null && Math.abs(y - hu.ty) > H.KERB) { hu.tyT = (hu.tyT || 0) + dt; if (hu.tyT > 0.12) { hu.ty = y; hu.tyT = 0; } } else { hu.tyT = 0; if (y !== null) hu.ty = y; }
    hu.up = hu.ty - hu.fy;
  };
  // on the floor it stands on now, may it stand at (x, z)? (the ground: hunt.js H.g)
  H.onLevel = function (fy, x, z) {
    const w = G.world, i = w.navIdx(x, z, fy + 0.2);
    return i >= 0 && !w.nb[i] && Math.abs(w.nf[i] - fy) < 0.85 && (!w.nc || w.nc[i] - w.nf[i] > 2);
  };
  // how high over its floor a thing still stops it as it walks (bosses.js groundMove): not the bridge or the ceiling it is under
  H.head = function (b) {
    const w = G.world, y = H.feet(b), i = w.nc ? w.navIdx(b.pos.x, b.pos.z, y + 0.2) : -1;
    return U.clamp((i >= 0 ? w.nc[i] - w.nf[i] : 9) - 0.1, 1.7, H.ROOF);
  };
  // its floor as it walks on it: a step, a slope
  function follow(b, dt) {
    const hu = b.hu; if (!hu.fy) return;
    const w = G.world, i = w.navIdx(b.pos.x, b.pos.z, hu.fy + 0.2); if (i < 0 || w.nb[i]) return;
    const f = w.nf[i]; if (Math.abs(f - hu.fy) < 0.85) hu.fy = Math.abs(f - hu.fy) < 0.02 ? f : U.damp(hu.fy, f, 8, dt);
    if (Math.abs(hu.fy) < 0.3) { hu.fy = 0; return; }
    // (half its body out over a drop: a little further in, where there is floor on the other side)
    const p = b.pos, low = (x, z) => { const j = w.navIdx(x, z, hu.fy + 0.2); return j < 0 || w.nf[j] < hu.fy - 1; }, m = 0.6, v = 3 * dt;
    if (low(p.x - m, p.z) !== low(p.x + m, p.z)) p.x += low(p.x - m, p.z) ? v : -v;
    if (low(p.x, p.z - m) !== low(p.x, p.z + m)) p.z += low(p.x, p.z - m) ? v : -v;
  }
  // stopped in the middle of a leap (stunned, frozen, dead): its body flies on to where it was to land, or back the way it came where
  // there is no room to stand (hu.arc: from a to b, f of the way, h over the straight line, d: on or back)
  H.settle = function (b, dt) {
    const hu = b.hu, q = hu.arc; if (hu.airY == null) return;
    if (!b.dead && b.act && hu.as && hu.as.a === b.act && hu.as.air) return;
    if (!q) { hu.airY = null; return; }
    if (b.J.anim) b.hYbase = 0; else b.hY = 0;
    q.f = U.clamp(q.f + q.d * dt / q.air, 0, 1);
    b.pos.x = q.a.x + (q.b.x - q.a.x) * q.f; b.pos.z = q.a.z + (q.b.z - q.a.z) * q.f; hu.airY = q.y0 + (q.y1 - q.y0) * q.f + Math.sin(q.f * PI) * q.h;
    b.cd = Math.max(b.cd || 0, 0.3);
    if (q.d > 0 ? q.f < 1 : q.f > 0) return;
    const y = q.d > 0 ? q.y1 : q.y0; hu.fy = Math.abs(y) < 0.3 ? 0 : y; hu.airY = hu.arc = null; hu.lx = b.pos.x; hu.lz = b.pos.z;
  };
  // (dead in the air: what is left of it comes down with it)
  H.sink = function (b, dt) {
    const hu = b.hu, r = b.root.position; if (hu.airY == null) return;
    const y = hu.airY + H.hop(b); H.settle(b, dt); r.y += H.feet(b) - y; r.x = b.pos.x; r.z = b.pos.z;
  };
  const inGround = (b, x, z) => { const fy = b.hu.fy; b.hu.fy = 0; const r = H.inside(b, x, z); b.hu.fy = fy; return r; };

  const standAt = (b, y, x, z) => (Math.abs(y) < 0.3 ? inGround(b, x, z) : H.onLevel(y, x, z));
  // gone over the edge of its floor by a move of its own, nothing under its feet: down it comes, to the nearest place it may stand
  function over(b) {
    const hu = b.hu, w = G.world, p = b.pos; if (!hu.fy || hu.airY != null || (hu.run && hu.run.nav) || Math.abs(H.hop(b)) > 0.05 || H.onLevel(hu.fy, p.x, p.z)) return;
    let y = w.floorBelow(p.x, hu.fy + 0.5, p.z), x = p.x, z = p.z; if (y > hu.fy - 1) return;
    if (!(y > -50) || !standAt(b, y, x, z)) {
      let i = 0; for (; i < 40; i++) { const r = 1 + (i >> 3) * 0.6, a = i * PI / 4; x = p.x + Math.sin(a) * r; z = p.z + Math.cos(a) * r; y = w.floorBelow(x, hu.fy + 0.5, z); if (y > -50 && standAt(b, y, x, z)) break; }
      if (i === 40) return;
    }
    if (b.act) { H.stop(b, 0.8); hu.as = null; }
    const d = Math.max(0, hu.fy - y); hu.airY = hu.fy; hu.arc = { a: { x: p.x, z: p.z }, b: { x, z }, y0: hu.fy, y1: y, h: d * 0.2, f: 0, d: 1, air: Math.max(0.2, Math.sqrt(d / 11)) };
  }

  // ---------------- a fight on another floor, run as on the ground ----------------
  let cur = null, depth = 0, S = 0, mir = false; // cur: whose; S: how far everything is carried down; depth: inside a call handed to the world
  const NOCAM = new THREE.Vector3(), cam = () => (G.camera ? G.camera.position : NOCAM);
  // a call handed to the world: all where it really is
  function real(fn) {
    if (!cur || depth) return fn();
    const b = cur, s = S; depth++; G.player.pos.y += s; cam().y += s; b.pos.y = H.feet(b);
    try { return fn(); } finally { depth--; G.player.pos.y -= s; cam().y -= s; b.pos.y = 0; }
  }
  const up = (p) => (p && p.isVector3 ? p.clone().setY(p.y + S) : p);
  // (what falls about you on your floor: beside it, on the floor under there)
  let fall = false; const W0 = G.World.prototype, FB = W0.floorBelow;
  const floorAt = (x, z) => { if (!fall) return S; depth++; const f = FB.call(G.world, x, S + 0.6, z); depth--; return f > -50 && f < S - H.LEV ? f : S; };
  const under = (p) => (p.y < -H.KERB ? S : floorAt(p.x, p.z)); // (some moves have asked for that floor themselves)
  const on = (p) => (p && p.isVector3 ? p.clone().setY(p.y + under(p)) : p);
  // what it does to its floor - a blast, dust, spikes out of it - is not done in the air beyond that floor's edge
  const LAID = new Set(['explosion', 'decal', 'dust', 'fireBurst', 'iceBurst', 'strike', 'debris']);
  const beyond = (p) => { if (!cur || depth || fall || S <= H.LEV || !p || !p.isVector3 || p.y > 1) return false; depth++; const f = FB.call(G.world, p.x, S + 0.6, p.z); depth--; return !(f > S - H.LEV); };
  const laid = (g) => function (p) { return beyond(p) ? undefined : g.apply(this, arguments); };
  // the first n arguments of f are points
  const pts = (n, f, at) => { const w = at || up; return function () { if (!cur || depth) return f.apply(this, arguments); const a = [].slice.call(arguments), t = this; for (let i = 0; i < n; i++) a[i] = Array.isArray(a[i]) ? a[i].map(w) : w(a[i]); return real(() => f.apply(t, a)); }; };
  // f(x, y, z, ...)
  const yat = (i, f) => function () { if (!cur || depth) return f.apply(this, arguments); const a = [].slice.call(arguments), t = this; a[i] += S; return real(() => f.apply(t, a)); };
  const held = (n, f) => function () {
    const h = f.apply(this, arguments);
    if (h && typeof h.set === 'function' && !h._hu) { h._hu = true; h.set = pts(n, h.set); }
    return h;
  };
  // a warning on its floor lies on yours too where you stand on something it would be under (a block, a step): cut to that block
  function twin(o, c, r, y, mk) {
    const hu = cur.hu, P = G.player.pos, d = Math.abs(hu.ty - y); if (!o || d <= H.KERB || (!fall && (!mir || d > H.REACH_MAX)) || Math.hypot(P.x - c.x, P.z - c.z) > r + 3) return;
    const lane = o.m.material.uniforms.uLane.value > 0.5;
    if (!G.fx.teleAll().some((z) => !z.active && (z.m.material.uniforms.uLane.value > 0.5) === lane)) return;
    const at = T2.set(c.x, 0, c.z), t = mk(hu.ty + 0.02, cut(hu.ty, at, at, r)); if (t) o.huT = [t, t.gen, o.gen];
  }
  // A warning (or a shock running out) of r about a, or r to each side of the way from a to b, laid on a floor at y: the box round what
  // there is of that floor under it, so that it does not hang out over the floor's edges; undefined: all of it lies on that floor.
  // (some go along with the one that makes them: looked at a little farther out)
  const GOES = new Set(['slam', 'top', 'charge']);
  function cut(y, a, b, r) {
    const w = G.world, l = Math.hypot(b.x - a.x, b.z - a.z), ux = l ? (b.x - a.x) / l : 1, uz = l ? (b.z - a.z) / l : 0, far = l ? r : Math.min(14, r + (cur.act && GOES.has(idOf(cur.act)) ? 4 : 0));
    const st = l ? 0.5 : U.clamp(far / 6, 0.35, 1.2), n = Math.ceil((l || far) / st), m = l ? 1 : n; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, zl = 0, zr = 0, xn = 0, xf = 0, all = true;
    for (let i = l ? 0 : -n; i <= n; i++) for (let j = -m; j <= m; j++) {
      if (!l && Math.hypot(i, j) > n) continue;
      const t = l ? l * i / n : i * st, s = l ? j * r : j * st, x = a.x + ux * t - uz * s, z = a.z + uz * t + ux * s, f = FB.call(w, x, y + 0.6, z);
      if (!(f > y - H.LEV)) { all = false; continue; }
      if (x < x0) { x0 = x; zl = z; } if (x > x1) { x1 = x; zr = z; } if (z < z0) { z0 = z; xn = x; } if (z > z1) { z1 = z; xf = x; }
    }
    if (all || x0 > x1) return undefined;
    // (to the very edge, and as far as it goes where the floor goes on)
    const e = st / 2, there = (x, z) => FB.call(w, x, y + 0.6, z) > y - H.LEV, go = (x, z, dx, dz) => { let k = 0; while (k < st && there(x + dx * (k + 0.1), z + dz * (k + 0.1))) k += 0.1; return k >= st - 0.05 && !l ? 99 : Math.max(k, l ? e : 0.05); };
    const q0 = go(x0, zl, -1, 0), q1 = go(x1, zr, 1, 0), p0 = go(xn, z0, 0, -1), p1 = go(xf, z1, 0, 1);
    return [(x0 - q0 + x1 + q1) / 2, (z0 - p0 + z1 + p1) / 2, (x1 + q1 - x0 + q0) / 2, (z1 + p1 - z0 + p0) / 2];
  }
  const twinOf = (o) => (o && o.huT && o.huT[2] === o.gen && o.huT[0].active && o.huT[0].gen === o.huT[1] ? o.huT[0] : null);
  const MADE = {
    telegraph: (f) => function (p, r, dur, col, fan, clip) {
      if (!cur || depth) return f.apply(this, arguments);
      const g = under(p);
      return real(() => { const q = p.clone().setY(p.y + g), o = f.call(G.fx, q, r, dur, col, fan, clip || (q.y > H.KERB ? cut(q.y, q, q, r) : undefined)); if (!clip) twin(o, q, r, q.y, (y, c) => f.call(G.fx, q.clone().setY(y), r, dur, col, fan, c)); return o; });
    },
    teleLine: (f) => function (a, b, wid, dur, col, clip) {
      if (!cur || depth) return f.apply(this, arguments);
      return real(() => {
        const p = up(a), q = up(b), o = f.call(G.fx, p, q, wid, dur, col, clip || (S > H.KERB ? cut(S, p, q, wid / 2) : undefined)), P = G.player.pos;
        if (o) o.huY = Math.atan2(q.x - p.x, q.z - p.z);
        const L = Math.hypot(q.x - p.x, q.z - p.z) || 1, k = U.clamp(((P.x - p.x) * (q.x - p.x) + (P.z - p.z) * (q.z - p.z)) / (L * L), 0, 1);
        if (!clip) twin(o, T1.set(p.x + (q.x - p.x) * k, 0, p.z + (q.z - p.z) * k), wid / 2, S, (y, c) => f.call(G.fx, p.clone().setY(y), q.clone().setY(y), wid, dur, col, c));
        return o;
      });
    },
    teleMove: (f) => function (o, p, yaw) {
      if (!cur || depth) return f.apply(this, arguments);
      const q = on(p); return real(() => {
        const t = twinOf(o); f.call(G.fx, o, q, yaw); if (t) f.call(G.fx, t, q.clone().setY(cur.hu.ty + 0.02), yaw);
        // (a lane on a high floor, turned: cut to that floor anew)
        const u = o && o.active && yaw !== undefined && S > H.KERB && o.m.material.uniforms; if (!u || !(u.uLane.value > 0.5) || Math.abs(U.wrapAngle(yaw - o.huY)) < 0.1) return;
        o.huY = yaw; const d = V(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(u.uHL.value), c = cut(S, q.clone().sub(d), q.clone().add(d), u.uHW.value);
        if (c) u.uCl.value.set(c[0], c[1], c[2], c[3] || 0); else u.uCl.value.set(0, 0, 0, 0);
      });
    },
    endTelegraph: (f) => function (o) { const t = twinOf(o); if (t && cur) f.call(G.fx, t); return f.apply(this, arguments); },
    endTeleLine: (f) => function (o) { const t = twinOf(o); if (t && cur) f.call(G.fx, t); return f.apply(this, arguments); },
  };
  const FXP = { explosion: 1, dust: 1, smoke: 1, sparks: 1, beam: 2, lightning: 2, ring: 1, flash: 1, decal: 1, debris: 1, shockRing: 1, dmgNum: 1, blood: 1, fireBurst: 1, tracer: 2, strike: 1, steam: 1, iceBurst: 1, ripple: 1, arcBolt: 2 };
  const VXP = { area: 1, pillar: 1, slash: 1, meteor: 2, vortex: 1, rushTrail: 2 };
  const SFX = ['explosion', 'monster', 'magic', 'whoosh', 'attackWind', 'chain', 'zap', 'fire', 'swing', 'impact', 'shieldBreak'];
  // each wrapper is made once for the function it stands before
  const made = new WeakMap();
  const once = (f, mk) => { let g = made.get(f); if (!g) made.set(f, (g = mk(f))); return g; };
  const L = [];
  const put = (o, key, mk) => { if (!o || typeof o[key] !== 'function') return; const f = o[key]; L.push([o, key, f]); o[key] = once(f, mk); };
  const shiftBox = (q) => Object.assign({}, q, { y0: q.y0 - S, y1: q.y1 - S });
  // what it asks of the world (put on once, for good: the world itself is not changed from turn to turn)
  const off = () => !cur || depth || !S;
  { const { los, raycast, boxFree, query } = W0;
    W0.los = function (a, b) { return off() ? los.call(this, a, b) : real(() => los.call(this, up(a), up(b))); };
    W0.raycast = function (o, d, t, opts) { if (off()) return raycast.call(this, o, d, t, opts); const r = real(() => raycast.call(this, up(o), d, t, opts)); return r && r.point ? Object.assign({}, r, { point: r.point.clone().setY(r.point.y - S) }) : r; };
    W0.floorBelow = function (x, y, z, pad) { if (off()) return FB.call(this, x, y, z, pad); const r = real(() => FB.call(this, x, y + S, z, pad)); return r > -50 ? r - S : r; };
    W0.boxFree = function (x0, y0, z0, x1, y1, z1) { return off() ? boxFree.call(this, x0, y0, z0, x1, y1, z1) : real(() => boxFree.call(this, x0, y0 + S, z0, x1, y1 + S, z1)); };
    W0.query = function (x0, y0, z0, x1, y1, z1, out) { if (off()) return query.call(this, x0, y0, z0, x1, y1, z1, out); const r = real(() => query.call(this, x0, y0 + S, z0, x1, y1 + S, z1)), o = out || []; for (const q of r) o.push(shiftBox(q)); return o; };
  }
  const CP = {
    zone: (f) => laid(pts(1, f, on)), explode: (f) => pts(1, f),
    spawnProjectile: (f) => function (o) {
      if (!cur || depth || !o) return f.apply(this, arguments);
      const q = Object.assign({}, o, { pos: up(o.pos) }), b = cur, s = S;
      // (what it does as it ends is told from the same floor: the pool a shot leaves)
      for (const k of ['onEnd', 'onHitPlayer']) if (typeof o[k] === 'function') q[k] = function (p) { const a = arguments; if (cur || !b.hu || b.dead) return; if (p && p.pos) p.pos.y -= s; try { return H.at(b, s, false, () => o[k].apply(this, a)); } finally { if (p && p.pos) p.pos.y += s; } };
      return real(() => f.call(this, q));
    },
    damagePlayer: (f) => function (n, i) { if (!cur || depth) return f.apply(this, arguments); const q = i && i.pos ? Object.assign({}, i, { pos: up(i.pos) }) : i; return real(() => f.call(this, n, q)); },
  };
  const spawnE = (f) => function (def, lv, p, o) { if (!cur || depth) return f.apply(this, arguments); return real(() => f.call(this, def, lv, up(p), o)); };
  // its own two, once for each: a blow of its body, and an after-image of it (its body where it really is)
  function wrapOwn(b) {
    const pr = Object.getPrototypeOf(b), own = (k) => (Object.prototype.hasOwnProperty.call(b, k) ? b[k] : null), h = own('hurtPlayer'), g = own('ghost');
    b.hurtPlayer = function (d, src, p, el) { const f = h || pr.hurtPlayer; return !cur || depth ? f.call(this, d, src, p, el) : real(() => f.call(this, d, src, up(p), el)); };
    if (g || pr.ghost) b.ghost = function () { const f = g || pr.ghost, a = arguments; if (!cur || depth) return f.apply(this, a); const y = H.feet(this); this.root.position.y += y; try { return real(() => f.apply(this, a)); } finally { this.root.position.y -= y; } };
  }
  // fn with floor s for y 0
  H.at = function (b, s, twins, fn) {
    if (cur) return fn();
    const FX = G.fx, VX = G.vfx, n0 = L.length, y0 = H.feet(b), kept = (b.objs || []).filter((o) => o.parent);
    cur = b; S = s; mir = !!twins; depth = 0; fall = !!(b.act && b.hu.as && b.hu.as.a === b.act && b.hu.as.k === 'tgt' && s !== b.hu.fy);
    G.player.pos.y -= s; cam().y -= s; b.pos.y = 0; b.root.position.y -= y0;
    for (const p of b.parts) { if (p.pos) p.pos.y -= y0; if (p.centerRef) p.centerRef.y -= y0; for (const h of p.hitW) if (h.n && h.w) h.w.y -= y0; }
    for (const o of kept) o.position.y -= s;
    for (const k in MADE) put(FX, k, MADE[k]);
    if (s) {
      for (const k in FXP) put(FX, k, (f) => (LAID.has(k) ? laid(pts(FXP[k], f, on)) : pts(FXP[k], f, on)));
      for (const k of ['add', 'norm', 'flame', 'streak', 'drops']) if (FX[k]) put(FX[k], 'spawn', (f) => yat(1, f));
      put(FX, 'flameLick', (f) => yat(1, f));
      for (const k in VXP) put(VX, k, (f) => pts(VXP[k], f, on));
      put(VX, 'spikes', (f) => { const g = pts(1, f, on); return function (l, o) { return cur && !depth && Array.isArray(l) ? g.call(this, l.filter((p) => !beyond(p)), o) : g.apply(this, arguments); }; });
      put(VX, 'nova', (f) => function (c, r, dur, o) { if (!cur || depth) return f.apply(this, arguments); const q = on(c); return real(() => f.call(VX, q, r, dur, q.y > H.KERB && !(o && o.clip) ? Object.assign({}, o, { clip: cut(q.y, q, q, r) }) : o)); });
      put(VX, 'ray', (f) => held(2, f)); put(VX, 'hold', (f) => held(2, f));
      for (const k in CP) put(G.combat, k, CP[k]);
      put(G.enemies, 'spawn', spawnE);
      for (const k of SFX) put(G.sfx, k, (f) => pts(1, f));
    }
    try { return fn(); } finally {
      while (L.length > n0) { const [o, k, f] = L.pop(); o[k] = f; }
      cur = null; S = 0; mir = fall = false; depth = 0;
      G.player.pos.y += s; cam().y += s; const y1 = H.feet(b); b.pos.y = y1; b.root.position.y += y1;
      // (what it has put out itself - a wisp, its shadow, its doubles - stands on the floor of its move)
      for (const o of b.objs || []) if (o.parent) o.position.y += s; else if (kept.includes(o)) o.position.y += s;
      if (b.root.parent) b.updateHits();
    }
  };
  H.really = real;
  // (one more looked at in a move of its own, bosses.js each: they are set in its place where all really is, then looked at from its floor
  // as the one it goes for is)
  H.within = function (fn) {
    if (!cur || !depth) return fn();
    const b = cur, s = S, d = depth; depth = 0; G.player.pos.y -= s; cam().y -= s; b.pos.y = 0;
    try { return fn(); } finally { depth = d; G.player.pos.y += s; cam().y += s; b.pos.y = H.feet(b); }
  };
  // what runs fn on the floor its move is on now, when its turn is over
  H.again = function () { if (!cur) return (fn) => fn(); const b = cur, s = S, m = mir; return (fn) => H.at(b, s, m, fn); };
  // its floor, for a step or a push from outside its own turn (a knock, two eased apart)
  H.onOwn = (b, fn) => (cur || !b.hu || !H.feet(b) ? fn() : H.at(b, H.feet(b), false, fn));

  // ---------------- which of its moves go up to you ----------------
  // aim: thrown at you; tgt: falls on your place, on your floor; leap: carries it to you; the rest are of its body and its floor
  const KIND = { volley: 'aim', pull: 'aim', rain: 'tgt', meteors: 'tgt', chase: 'tgt', storm: 'tgt', trail: 'tgt', leap: 'leap', leapx: 'leap', summon: 'free', blink: 'free', huup: 'free',
    kunai: 'aim', wisps: 'aim', needles: 'aim', balls: 'aim', bolts: 'tgt', pounce: 'leap', dive: 'dive', wind: 'free' };
  // the lowest and the highest your floor may be over its own for a move of its body (m; 'r': as high as it reaches)
  const TOP = { swipe: 'r', charge: 'r', breath: 'r', iai: 'r', clones: 'r', roll: 'r', top: 'r', shadow: 'r', slam: 'r', nova: 1, spiral: 1, beam: 0.9, lines: 1.4, zigzag: 1.4, circle: 1.4, gravity: 1.8, rings: 0.4, shockline: 0.4, crescent: 0.4, spin: 0.4 };
  // laid one after another where you stand: over when you have gone to another floor
  const RUN = new Set(['chase', 'trail', 'bolts']);
  // its body goes along the floor at you: stopped by what stands in between, by the floor's edge
  const DASH = new Set(['charge', 'iai', 'roll', 'top', 'zigzag', 'shadow', 'clones', 'circle']);
  // does the fox's ring close in on you? (bosses7.js foxCircle, its way walked through beforehand: on a narrow floor, at an edge or with a wall by you it is held up on the way in)
  function closes(b) {
    const w = G.world, P = G.player.pos, hu = b.hu, y = hu.fy || 0, R0 = U.clamp(b.playerDistH(), 6, 9), a0 = Math.atan2(b.pos.x - P.x, b.pos.z - P.z), rate = b.rate(), r0 = BS.radiusOf(b);
    let x = b.pos.x, z = b.pos.z;
    for (let t = 0.05; t <= 1.7; t += 0.05) {
      const r = R0 * (1 - 0.92 * U.clamp((t - 0.8) / 0.7, 0, 1)), a = a0 + t * rate * 3.7, tx = P.x + Math.sin(a) * r, tz = P.z + Math.cos(a) * r, d = Math.hypot(tx - x, tz - z), n = Math.ceil(d / 0.5);
      let ok = true;
      for (let i = 1; i <= n && ok; i++) { const px = x + (tx - x) * i / n, pz = z + (tz - z) * i / n; ok = H.inside(b, px, pz); if (ok) { Q.length = 0; for (const c of w.query(px - r0, y + 0.7, pz - r0, px + r0, y + 1.6, pz + r0, Q)) if (!c.navIgnore && !c.dest) { ok = false; break; } } }
      if (ok) { x = tx; z = tz; }
    }
    return Math.hypot(x - P.x, z - P.z) < 1.4;
  }
  function barred(b, id) {
    if (id === 'zigzag') return !!b.hu.fy; // (from side to side of you, 8 m out: no floor but the ground is that wide)
    if (id === 'circle') return !closes(b);
    const w = G.world, P = G.player.pos, hu = b.hu, y = hu.fy || 0, dx = P.x - b.pos.x, dz = P.z - b.pos.z, l = Math.hypot(dx, dz) || 1; if (id === 'clones' && !H.inside(b, P.x - dx / l * 9, P.z - dz / l * 9)) return true; // (they start 9 m off you)
    const n = Math.floor((l - 1.8) / 0.6), r = hu.fy ? Math.max(0.4, BS.radiusOf(b) * 0.9) : 0.4; // (on a wall's walk its whole width has to go by)
    for (let i = 1; i <= n; i++) {
      const x = b.pos.x + dx / l * i * 0.6, z = b.pos.z + dz / l * i * 0.6; if (!H.inside(b, x, z)) return true;
      Q.length = 0; for (const c of w.query(x - r, y + 0.85, z - r, x + r, y + 1.6, z + r, Q)) if (!c.navIgnore && !c.dest) return true;
    }
    return false;
  }
  const idOf = (a) => a.k || a.id || '';
  // a leap of its own with a wall in its way: it would come down before that, not on you (BS.leapTo)
  const HOP = new THREE.Vector3(), HOPS = { pounce: [3.4, 2.4], leap: [7, 4], leapx: [6, 4] };
  const short = (b, a) => H.onOwn(b, () => { const p = G.player.pos, q = HOPS[idOf(a)], c = BS.leapTo(b, HOP.set(p.x, 0, p.z), a.height || q[0]); return Math.hypot(c.x - p.x, c.z - p.z) > (a.r || q[1]) * 0.75; });
  const stuck = (b, a) => (H.kind(a) === 'leap' ? !!HOPS[idOf(a)] && short(b, a) : DASH.has(idOf(a)) && barred(b, idOf(a)));
  H.kind = (a) => (a.k === 'slam' ? (a.at === 'player' ? 'tgt' : 'body') : a.id === 'leap' && a.fn ? 'body' : KIND[a.k] || KIND[a.id] || (a.fn && !a.id ? 'free' : 'body'));
  H.tall = (b) => (b.J && b.J.height) || 2;
  H.reachUp = (b) => U.clamp(H.tall(b) * H.REACH, H.LEV, H.REACH_MAX);
  H.topOf = function (b, a) { const t = (a.k === 'slam' && a.jumpable) || (a.k === 'beam' && a.low) ? Math.min(0.5, (a.top || 0.7) - 0.05) : TOP[idOf(a)]; return t === 'r' ? H.reachUp(b) : t === undefined ? H.LEV : t; };
  // those that stand off and cast do not throw themselves at you; the imp flies
  const CAST = new Set(['warlock', 'lich', 'arbiter', 'cinderpriest', 'stormimp']);
  // (the small ones' blows are written in their moves, bosses7.js: what each does)
  const DMG = { iai: 22, shadow: 26, crescent: 18, clones: 22, pounce: 20, spin: 16, circle: 12, roll: 18, top: 18, leap: 18 };
  // the round a blow from a leap comes down on: about as wide as the blow it stands for
  const roundOf = (a) => U.clamp(a.k === 'swipe' ? a.r * 0.6 + 0.4 : a.r && H.kind(a) !== 'aim' && a.k !== 'breath' ? a.r : 2.4, 2, 3.2);

  // a clear way through the air from p to q (their feet), h over the straight line at its middle: none of its body in anything
  function clear(b, p, q, h) {
    const w = G.world, tall = Math.min(H.tall(b) * 0.7, 1.5), r = 0.35;
    for (let i = 1; i <= 11; i++) {
      const k = i / 12, x = p.x + (q.x - p.x) * k, z = p.z + (q.z - p.z) * k, y = p.y + (q.y - p.y) * k + Math.sin(k * PI) * h;
      Q.length = 0; for (const c of w.query(x - r, y + 0.15, z - r, x + r, y + tall, z + r, Q)) if (!c.navIgnore && !c.dest) return false;
    }
    return true;
  }
  // a shot from about the middle of its body at (x, y: its feet, z) goes by the edge of your floor to you
  const LA = new THREE.Vector3(), LB = new THREE.Vector3();
  const shotTo = (b, x, y, z) => { const P = G.player.pos; return G.world.los(LA.set(x, y + (b.y || 0) + Math.max(0.6, H.tall(b) * 0.55 - 0.3), z), LB.set(P.x, P.y + 0.75, P.z)); };
  // how high it has to go to get from p to q; 0: it cannot
  H.arcTo = function (b, p, q) { if (Math.hypot(q.x - p.x, q.z - p.z) > H.LEAP_FAR) return 0; for (const h of [1.4, 2.4, 3.6, 5.4]) if (clear(b, p, q, h)) return h; return 0; };
  const HERE = new THREE.Vector3(), THERE = new THREE.Vector3();
  const here = (b) => HERE.set(b.pos.x, H.feet(b), b.pos.z);
  // where its leap comes down: your place on your floor
  function aimAt(b) {
    const P = G.player.pos, w = G.world; THERE.set(P.x, b.hu.ty, P.z);
    THERE.x = U.clamp(THERE.x, 1 - (w.xo || 0), w.Wn - (w.xo || 0) - 1); THERE.z = U.clamp(THERE.z, 1 - (w.zo || 0), w.Dn - (w.zo || 0) - 1); return THERE;
  }
  function huup(b, a, h, to) {
    const hops = to ? 0 : a.k === 'leapx' ? (a.hops || 3) - 1 : a.id === 'pounce' ? (b.phase > 1 ? 3 : 2) : 0;
    // (a breath's own number is one lick of it: the weight of its bite or its swing)
    const sw = a.k === 'breath' && b.S.attacks.find((q) => q.k === 'swipe');
    const o = { k: 'huup', t: 0, step: 0, r: roundOf(a), dmg: (sw || a).dmg || DMG[a.id] || 20, wind: Math.max(0.5, a.fn ? 0.5 : a.wind || 0.5), h, to: (to || aimAt(b)).clone(), edge: !!to, elem: a.elem, zone: a.zone, cry: a.cry, more: hops > 0 ? { src: a, n: hops } : null };
    // (your floor as it is this moment: hu.ty comes to a new one 0.12 s late, H.sight, and a leap laid by it came down inside the bank you
    // had just run up)
    if (!to) { const y = floorOf(G.player.pos); if (y !== null && y - o.to.y > H.KERB) { o.h += (y - o.to.y) * 0.5; o.to.y = y; } }
    o.air = H.LEAP_AIR + Math.min(0.5, Math.abs(o.to.y - H.feet(b)) * 0.05) + Math.max(0, Math.hypot(o.to.x - b.pos.x, o.to.z - b.pos.z) - 8) * 0.03;
    // (seen, and 0.3 s later left at a walk: from the middle of the round to its edge)
    const rate = b.atkRate ? b.atkRate() : b.rate ? b.rate() : 1; o.wind = Math.max(o.wind, (0.35 + (o.r + 0.4) / 6.94) * rate - o.air);
    if (b.J.anim) return o;
    o.id = 'huup'; delete o.k; o.fn = function (x, dt) { return BS.atk.huup.call(this, x, dt); }; return o;
  }
  // another floor than its own, or one like it with nothing between the two to walk on (H.between: gap)
  const apart = (hu) => Math.abs(hu.up) > H.LEV || !!hu.gap;
  // is your floor another one for a move that comes down on it? (off the ground each step counts: nothing of it sinks into one)
  const other = (hu) => Math.abs(hu.up) > (hu.fy ? 0.45 : H.LEV) || !!hu.gap;
  const phaseOk = (b, q) => (q.phase || 1) <= b.phase && (!q.upto || b.phase <= q.upto) && (q.diff || 0) <= (BS.diffRank ? BS.diffRank() : 1) && (!q.when || q.when(b));
  // the move it has just begun, and you on another floor: kept where it goes to you, else another of its own that does (or the same blow
  // out of a leap) in its place. as: { a, s: the floor it runs on, air: it goes between the two }
  H.adapt = function (b) {
    const hu = b.hu; let a = b.act; if (!a) { hu.as = null; return; }
    if (hu.as && hu.as.a === a) return;
    const upY = hu.up || 0, k = H.kind(a); hu.as = { a, s: hu.fy, k };
    if (k === 'free') return;
    const bar = stuck(b, a), off = apart(hu) || bar || (k === 'aim' && (hu.fy || hu.ty) && !shotTo(b, b.pos.x, H.feet(b), b.pos.z)); // (a rail between)
    if (!off && k !== 'body' && other(hu)) { const h = k === 'leap' ? H.arcTo(b, here(b), aimAt(b)) : 0; if (k !== 'leap' || h > 0) set(b, a, h); return; }
    if (!off && k === 'dive' && hu.fy) { set(b, a, 0); return; }
    if (!off && (k !== 'body' || upY <= H.topOf(b, a))) return;
    const dh = b.playerDistH(), near = (q) => dh >= (q.min || 0) && dh <= (q.max ?? (q.k === 'swipe' ? (q.r || 5) + 1.5 : 99)), close = (q) => near(q) && dh < (b.S.range || 4) + 3;
    if (!bar && k === 'body' && upY > -H.LEV && upY <= H.topOf(b, a) && (hu.gap ? close(a) : upY > 0 && (!hu.force || near(a)))) return;
    const eye = hu.eye !== false, shot = eye && (!off || shotTo(b, b.pos.x, H.feet(b), b.pos.z)), S1 = b.S, h = H.arcTo(b, here(b), aimAt(b));
    const goes = (q) => { const t = H.kind(q); return t === 'leap' ? h > 0 || (!off && !stuck(b, q)) : t === 'aim' ? shot : t === 'tgt' || t === 'dive' ? eye : t === 'body' && (shot || !(bar && k === 'leap')) && !stuck(b, q) && upY >= -H.LEV && upY <= H.topOf(b, q) && (hu.gap ? close : near)(q); };
    if (goes(a)) { set(b, a, h, bar); return; }
    const L2 = [];
    for (const q of S1.attacks) if ((q.w || 0) > 0 && phaseOk(b, q) && dh <= (q.max ?? 99) + 2 && goes(q)) L2.push([q, q.w || 1]);
    if (off && k === 'body' && h > 0 && !CAST.has(b.def.id)) L2.push([null, a.w || 1]);
    if (!L2.length) {
      // (neither seen nor in reach of a leap: to a place where it is)
      b.act = null; hu.as = null; b.cd = Math.max(b.cd || 0, 0.35); if (apart(hu)) H.perch(b); else hu.goT = 3; return;
    }
    let x = Math.random() * L2.reduce((s, q) => s + q[1], 0), pick = L2[0][0];
    for (const q of L2) { x -= q[1]; if (x <= 0) { pick = q[0]; break; } }
    if (!pick) { b.act = huup(b, a, h); begin(b); return; }
    a = b.act = Object.assign({ t: 0, step: 0 }, pick); if (b.J.anim && BS.fair) BS.fair(a, b);
    if (b.J.anim) b.pose = { n: pick.pose || null, k: 0, head: pick.head };
    set(b, a, h, H.kind(a) === 'leap' && stuck(b, a));
  };
  // (over: what stands between is too high for its own leap: it goes over that and down on you, H.arcTo)
  function set(b, a, h, over) {
    const hu = b.hu, k = H.kind(a), off = other(hu);
    if (k === 'leap' && (off || (over && h > 0))) { b.act = huup(b, a, h); begin(b); return; }
    hu.as = { a, k, s: (k === 'tgt' || k === 'dive') && off ? hu.ty : hu.fy, air: k === 'dive' && (off || (!!hu.fy && barred(b))), y0: hu.fy, x: b.pos.x, z: b.pos.z };
  }
  const begin = (b) => { pose(b, 'leap', 'crouch'); b.hu.as = { a: b.act, s: b.act.to.y, k: 'huup', air: true, y0: b.hu.fy }; };
  const pose = (b, big, small) => { if (b.J.anim) b.pose = { n: big, k: 0 }; else b.pose = b.S.build && b.def.id === 'foxfire' ? small : small === 'crouch' ? 'dodge' : small; };

  // ---------------- the leap itself ----------------
  // up (or down) to your floor and onto your place: the round lies on your floor from the start of its crouch to the blow
  BS.atk.huup = function (a, dt) {
    const P = G.player, hu = this.hu, W = a.wind, big = !!this.J.anim, hop = (v) => { if (big) this.hYbase = v; else this.hY = v; };
    if (!a.c) {
      a.c = a.to.clone().setY(0); a.from = this.pos.clone(); a.y0 = hu.fy; a.y1 = a.to.y; 
      a.tele = G.fx.telegraph(a.c, a.r, W + a.air, 0xff4020); G.sfx.monster(this.pos, a.cry || (big ? 'roar' : this.S.cry || 'snarl'), (this.S.pitch || 0.6) * 1.1, 0.8);
      // (its feet come down beside you, on the side it came from if there is room for them; none on any side: it strikes and goes back)
      const dx = a.from.x - a.c.x, dz = a.from.z - a.c.z, l = Math.hypot(dx, dz) || 1, o = Math.min(l * 0.5, BS.radiusOf(this) + 0.7);
      const room = (x, z) => H.really(() => roomAt(this, a.y1, x, z));
      a.l = a.c.clone(); a.stand = a.edge && room(a.l.x, a.l.z);
      if (!a.edge) for (const t of [0, 0.8, -0.8, 1.6, -1.6, 2.6, -2.6]) { const cs = Math.cos(t), sn = Math.sin(t); a.l.set(a.c.x + (dx * cs - dz * sn) / l * o, 0, a.c.z + (dx * sn + dz * cs) / l * o); if ((a.stand = room(a.l.x, a.l.z))) break; }
      // (it strikes from close by in the air then: from the side it came from, or whichever is not in a bank or a step beside you)
      if (!a.stand && !a.edge) {
        const clear = (x, z) => H.really(() => G.world.boxFree(x - 0.4, a.y1 + 0.35, z - 0.4, x + 0.4, a.y1 + 1.6, z + 0.4));
        let ok = false;
        for (const k of [0.6, 0.3]) for (const t of [0, 0.8, -0.8, 1.6, -1.6, 2.6, -2.6]) { if (ok) break; const cs = Math.cos(t), sn = Math.sin(t), x = a.c.x + (dx * cs - dz * sn) / l * o * k, z = a.c.z + (dx * sn + dz * cs) / l * o * k; if (clear(x, z)) { ok = true; a.l.set(x, 0, z); } }
        if (!ok) a.l.copy(a.c);
      }
    }
    if (a.t < W) { this.face(a.c, dt, 9); if (big) this.hY = -0.4 * (this.pose.k || 0); return false; }
    const f = Math.min(1, (a.t - W) / a.air);
    if (!a.done) {
      if (!a.off) { a.off = true; if (big) this.hY = 0; else pose(this, 'leap', 'leap'); G.sfx.whoosh(0.4, 0.8); H.really(() => G.fx.dust(new THREE.Vector3(a.from.x, a.y0 + 0.1, a.from.z), V(0, 1, 0), 0x8a7a60, 10)); }
      hu.arc = { a: a.from, b: a.l, y0: a.y0, y1: a.y1, h: a.h, f, d: a.stand ? 1 : -1, air: a.air };
      this.pos.lerpVectors(a.from, a.l, f); this.pos.y = 0; hu.airY = a.y0 + (a.y1 - a.y0) * f; hop(Math.sin(f * PI) * a.h);
      if (f < 1) return false;
      a.done = true; hop(0); if (big) this.pose.hit = 1;
      G.fx.explosion(a.c.clone().setY(0.4), a.r * 0.6, 0xffa060, { decal: false, noRing: true }); G.vfx.nova(a.c.clone(), a.r, 0.14, { style: 'shock', dome: false }); G.fx.dust(a.c.clone().setY(0.1), V(0, 1, 0), 0x8a7a60, 12); G.sfx.explosion(a.c, 1.1); P.addShake(0.5);
      this.area(() => { if (Math.hypot(P.pos.x - a.c.x, P.pos.z - a.c.z) < a.r && P.pos.y < H.LEV && P.pos.y > -H.LEV) { this.hurtPlayer(a.dmg, 'aoe', a.c, a.elem); const kd = P.pos.clone().sub(a.c).setY(0); if (kd.lengthSq() > 1e-4) P.vel.addScaledVector(kd.normalize(), 9); P.vel.y = Math.max(P.vel.y, 5); } });
      if (a.zone && a.zone.kind) G.combat.zone(a.c.clone(), a.r * 0.7, a.zone.dur || 5, a.zone.kind, (a.zone.dps || 8) * this.dmgScale, { enemy: true });
      if (a.stand) { hu.fy = Math.abs(a.y1) < 0.3 ? 0 : a.y1; hu.airY = null; hu.lx = a.l.x; hu.lz = a.l.z; }
      a.t1 = a.t;
      return false;
    }
    if (!a.stand && !a.back) {
      // no room to stand there: off it again, the way it came
      const g = Math.min(1, (a.t - a.t1 - 0.12) / (a.air * 0.85)); if (g < 0) return false;
      hu.arc = { a: a.l, b: a.from, y0: a.y1, y1: a.y0, h: a.h * 0.8, f: g, d: 1, air: a.air };
      this.pos.lerpVectors(a.l, a.from, g); this.pos.y = 0; hu.airY = a.y1 + (a.y0 - a.y1) * g; hop(Math.sin(g * PI) * a.h * 0.8);
      if (g < 1) return false;
      a.back = true; hop(0); hu.airY = null; a.t1 = a.t; H.really(() => G.fx.dust(new THREE.Vector3(this.pos.x, a.y0 + 0.1, this.pos.z), V(0, 1, 0), 0x8a7a60, 10)); return false;
    }
    if (!big) this.pose = 'idle';
    if (a.t - a.t1 < (a.more && a.stand ? 0.22 : H.LEAP_REC)) return false;
    // (the first of several leaps: the others on the floor it has come to)
    if (a.more && a.stand) { const s = a.more.src; this.act = Object.assign({ t: 0, step: 0 }, s, s.k === 'leapx' ? { hops: a.more.n } : { k: 1, st: 'wind', t0: 0 }); return false; }
    return true;
  };
  BS.atk.huup.air = true;

  // ---------------- one turn of its own ----------------
  // up0: its update as on the ground (hunt.js BS.update calls this in its place)
  H.turn = function (b, dt, run) {
    const hu = b.hu;
    // (at its place to strike from: one of those that go up to you, whatever its own for this distance)
    hu.force = false;
    if (!b.act && !hu.run && hu.holdT > 0 && b.cd <= dt * 2 && apart(hu)) hu.force = true;
    if (hu.force) b.act = Object.assign({ t: 0, step: 0 }, b.S.attacks.find((q) => (q.w || 0) > 0 && phaseOk(b, q) && H.kind(q) === 'body') || b.S.attacks[0]);
    if (b.act) H.adapt(b);
    const as = b.act && hu.as && hu.as.a === b.act ? hu.as : null, s = as ? as.s : H.feet(b);
    // (you have gone to another floor from what is laid under you one after another)
    if (as && RUN.has(idOf(b.act)) && Math.abs(hu.ty - as.s) > H.LEV) { H.stop(b, 0.4); hu.as = null; return H.turn(b, dt, run); }
    const v0 = hu.v0 || (hu.v0 = new THREE.Vector3()), P = G.player; v0.copy(P.vel); hu.miss = false; hu.s = s;
    const twins = Math.abs(hu.ty - s) > H.KERB && Math.abs(hu.ty - s) <= H.REACH_MAX;
    const go = () => {
      const q = run(); if (as && as.k === 'dive' && as.air) dive(b, as);
      // (right over or under you: its own legs count it as there, and it is to go on to the edge)
      if (hu.going === 1 && hu.run && !b.act && !b.dead && apart(hu)) { const v = (b.S && b.S.speed) || 4; b.walk = (b.walk || 0) + dt * ((b.S && b.S.stride) || 5); b.mv = 1; b.face(P.pos, dt, 8); b.groundMove(hu.run.x, hu.run.z, v, dt, BS.radiusOf(b)); }
      return q;
    };
    const r = !s && !H.feet(b) && !twins ? go() : H.at(b, s, twins, go);
    if (hu.miss) P.vel.copy(v0);
    if (b.act) H.adapt(b); // (one begun just now: before its first moment)
    if (!b.act && !hu.run && !b.dead) follow(b, dt);
    if (!b.dead) over(b);
    return r;
  };
  // the imp's dive to another floor (bosses7.js impDive: from a.fy over its own floor to 0.6 over the one below)
  function dive(b, as) {
    const hu = b.hu, a = as.a; if (b.act !== a) return;
    if (a.down) {
      hu.airY = as.s;
      if (!as.on) { as.on = true; if (Math.abs(as.s) < 0.3 ? inGround(b, a.c.x, a.c.z) : H.onLevel(as.s, a.c.x, a.c.z)) { hu.fy = Math.abs(as.s) < 0.3 ? 0 : as.s; hu.airY = null; hu.lx = a.c.x; hu.lz = a.c.z; as.air = false; } }
    } else if (b.diving && a.fy > 0.7) hu.airY = as.y0 + (as.s - as.y0) * U.clamp((a.fy - b.y) / (a.fy - 0.6), 0, 1);
    if (hu.airY != null) hu.arc = { a: { x: as.x, z: as.z }, b: { x: b.pos.x, z: b.pos.z }, y0: as.y0, y1: hu.airY, h: 0, f: 1, d: -1, air: 0.6 };
  }
  // a blow that would land on you standing under the floor it is struck on, or a beam passing under your feet: it does not
  const hp1 = BS.Boss.prototype.hurtPlayer;
  BS.Boss.prototype.hurtPlayer = function () {
    if (this.hu && !this.dead && live()) { const y = G.player.pos.y - (this.hu.s || 0); if (y < -H.LEV - 0.1 || (this.act && this.act.k === 'beam' && y > 1.6)) { this.hu.miss = true; return; } }
    return hp1.apply(this, arguments);
  };

  // ---------------- up by the way there is ----------------
  // the length of its way on foot to you by the field's routes (world.js ndist, kept for "the player"), or null: none, too long, or too low for it
  H.way = function (b) {
    const w = G.world, hu = b.hu, nd = w.ndist; if (!nd) return null;
    let i = w.navIdx(b.pos.x, b.pos.z, H.feet(b) + 0.3); if (i < 0) return null;
    if (w.nb[i] || !(nd[i] < 1e8)) { let best = -1; const ic = i % w.N, x = ic % w.Wn, z = (ic / w.Wn) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const j = x + dx < 0 || z + dz < 0 || x + dx >= w.Wn || z + dz >= w.Dn ? -1 : w.land(i, (z + dz) * w.Wn + x + dx); if (j >= 0 && !w.nb[j] && nd[j] < 1e8 && (best < 0 || nd[j] < nd[best])) best = j; } if (best < 0) return null; i = best; }
    const left = nd[i], need = U.clamp(H.tall(b) * 0.75, 1.9, 2.6);
    if (!(left < 1e8)) return null;
    // (over what it goes: room for it, looked at step by step down the field)
    let c = i, under = 0;
    for (let n = 0; n < 500 && nd[c] > 0.5; n++) {
      const x = (c % w.N) % w.Wn - (w.xo || 0) + 0.5, z = (((c % w.N) / w.Wn) | 0) - (w.zo || 0) + 0.5;
      // (a step or three under a footbridge it ducks through)
      if (!w.nc || w.nc[c] - w.nf[c] >= need) under = 0; else if (++under > 3) return null;
      if (!w.flowDir(x, z, DIR, w.nf[c] + 0.1, nd)) break;
      const l = Math.max(Math.abs(DIR.x), Math.abs(DIR.z)), nx = x + Math.round(DIR.x / l), nz = z + Math.round(DIR.z / l), cc = (Math.floor(nz) + (w.zo || 0)) * w.Wn + Math.floor(nx) + (w.xo || 0), q = w.land(c, cc);
      if (q < 0 || !(nd[q] < nd[c])) break; c = q;
    }
    return nd[c] > 3 ? null : left;
  };
  // is any of them up and after you? (enemies.js keeps the field's routes to you fresh for them)
  H.byField = () => { if (live()) for (const b of BS.list.length ? BS.list : [BS.active]) if (b && b.hu && b.hu.awake && !b.dead) return true; return false; };
  // does its own piece of the ground (hunt.js H.spots) end more than 4 m short of pos?
  H.cut = function (b, pos) {
    const hu = b.hu, id = hu.cp ? idAt(hu, b.pos.x, b.pos.z) : 0; if (!id) return false;
    if (Math.abs(hu.up) > H.LEV) return true;
    for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) if (idAt(hu, pos.x + x, pos.z + z) === id) return false;
    return true;
  };
  // which way now, by those routes; null: none from here
  H.climb = function (b) { const w = G.world, p = b.pos, y = H.feet(b) + 0.1; return w.flowDir(p.x, p.z, DIR, y) || w.blockedDir(p.x, p.z, y, DIR) || w.rimDir(p.x, p.z, y, DIR); };
  // one step of it, up stairs and down ledges: its feet follow the floor, what stands in the way stops it (a shut door, a wall)
  H.stepUp = function (b, dx, dz, v, dt) {
    const w = G.world, p = b.pos, hu = b.hu, n = Math.max(1, Math.ceil(v * dt / 0.3)), d = v * dt / n, r = 0.3; let hit = null;
    // (the floor it came to a frame ago: its body is still on its way up to that)
    let y = hu.gx === p.x && hu.gz === p.z && Math.abs(hu.gy - hu.fy) < 1.2 ? hu.gy : H.feet(b); hu.gy = y;
    for (let i = 0; i < n; i++) {
      const go = (x, z, out) => {
        const c = w.navIdx(x, z, y + 0.3); if (c < 0) return false;
        const f = w.floorBelow(x, y + (out ? 2 : 0.95), z), g = f > -50 ? f : w.nf[c]; if (!(g > -50) || g - y > (out ? 2 : 1.05) || g - y < -7) return false;
        const m = Math.max(g, y); if (!out && !w.boxFree(x - r, m + 0.95, z - r, x + r, m + 1.7, z + r)) { for (const k of w.query(x - r, m + 0.95, z - r, x + r, m + 1.7, z + r)) H.smash(k, p); return false; }
        p.x = x; p.z = z; hu.gy = y = g; return true;
      };
      if (go(p.x + dx * d, p.z + dz * d) || go(p.x + dx * d, p.z) || go(p.x, p.z + dz * d)) continue;
      // (caught at the side of a narrow stair: towards the middle of the column it is in, then on. Wedged into a slot beside it: out to the nearest free spot)
      hit = p; const out = !w.boxFree(p.x - r, y + 0.95, p.z - r, p.x + r, y + 1.7, p.z + r); let cx = Math.floor(p.x) + 0.5 - p.x, cz = Math.floor(p.z) + 0.5 - p.z;
      if (out) {
        let best = Infinity;
        for (let k = 1; k <= 3 && best === Infinity; k++) for (let j = 0; j < 8; j++) {
          const sx = Math.sin(j * PI / 4) * k * 0.35, sz = Math.cos(j * PI / 4) * k * 0.35, x = p.x + sx, z = p.z + sz, c = w.navIdx(x, z, y + 0.3), g = c < 0 ? -100 : w.floorBelow(x, y + 2, z);
          if (!(g > -50) || g - y > 2 || g - y < -7 || !w.boxFree(x - r, g + 0.95, z - r, x + r, g + 1.7, z + r)) continue;
          const v = -(sx * dx + sz * dz); if (v < best) { best = v; cx = sx; cz = sz; }
        }
      }
      const l = Math.hypot(cx, cz);
      if (l > 0.05) { const e = Math.min(1, d / l); if (!go(p.x + cx * e, p.z + cz * e, out) && !go(p.x + cx * e, p.z, out)) go(p.x, p.z + cz * e, out); }
      break;
    }
    // (up a step at once, down one as a body falls)
    const f0 = hu.fy, g = hu.gy;
    if (g >= f0 - 0.6) { hu.vy = 0; hu.fy = Math.abs(g - f0) < 0.02 ? g : U.damp(f0, g, 24, dt); } else { hu.vy = (hu.vy || 0) + 22 * dt; hu.fy = Math.max(g, f0 - hu.vy * dt); }
    hu.lx = hu.gx = p.x; hu.lz = hu.gz = p.z;
    return hit;
  };
  // from there it can get at you up here: what falls on you where it sees you, a shot that goes by, or a leap
  const FROM = new THREE.Vector3(), has = (b, ks) => b.S.attacks.some((q) => (q.w || 0) > 0 && phaseOk(b, q) && ks.includes(H.kind(q)));
  const sees = (b, x, y, z) => { const P = G.player.pos; return G.world.los(LA.set(x, y + (b.y || 0) + Math.max(1, H.tall(b) * 0.8), z), LB.set(P.x, P.y + 1.2, P.z)); };
  const canFrom = (b, x, y, z, to) => (to.y - y > 0 && to.y - y <= H.reachUp(b) && Math.hypot(to.x - x, to.z - z) < (b.S.range || 4) + 1) || (has(b, ['tgt', 'dive']) && sees(b, x, y, z)) || (has(b, ['aim']) && shotTo(b, x, y, z)) || (!CAST.has(b.def.id) && H.arcTo(b, FROM.set(x, y, z), to) > 0);
  // where on its floor it could get at you from: seen, or with a clear way for a leap. The nearest of them to where it is
  H.perch = function (b) {
    const hu = b.hu, now = G.game.time; if (hu.perchAt > now) return; hu.perchAt = now + 2;
    const P = G.player.pos, fy = hu.fy, id = !fy && hu.cp ? idAt(hu, b.pos.x, b.pos.z) : 0;
    let best = null, bd = Infinity; const q = new THREE.Vector3(), q2 = new THREE.Vector3(), to = aimAt(b).clone();
    for (const r of [3, 5, 7.5, 10.5, 14]) for (let i = 0; i < 14; i++) {
      const an = i / 14 * PI * 2 + r, x = P.x + Math.sin(an) * r, z = P.z + Math.cos(an) * r, d = Math.hypot(x - b.pos.x, z - b.pos.z);
      if (d >= bd || !H.inside(b, x, z) || (id && idAt(hu, x, z) !== id)) continue;
      if (!canFrom(b, x, fy, z, to)) continue;
      bd = d; best = { x, z };
    }
    // (you well in from the edge of a wide floor: up onto that edge first, the one nearest to it, and at you from there)
    if (!best) for (let i = 0; i < 16; i++) {
      const sx = Math.sin(i * PI / 8), sz = Math.cos(i * PI / 8); let e = 0;
      while (e < 28 && H.onLevel(hu.ty, P.x + sx * (e + 1), P.z + sz * (e + 1))) e++;
      let at = 0; for (const k of [0.4, 1.2, 2]) if (e - k > 0 && roomAt(b, hu.ty, P.x + sx * (e - k), P.z + sz * (e - k))) { at = e - k; break; }
      if (!at) continue; q2.set(P.x + sx * at, hu.ty, P.z + sz * at);
      for (const o of [3, 5, 8, 11]) {
        const x = P.x + sx * (e + o), z = P.z + sz * (e + o), d = Math.hypot(x - b.pos.x, z - b.pos.z);
        if (d >= bd || !H.inside(b, x, z) || (id && idAt(hu, x, z) !== id) || !H.arcTo(b, q.set(x, fy, z), q2)) continue;
        bd = d; best = { x, z, to: q2.clone() };
      }
    }
    // (nor that, and it off the ground: down over the nearest edge of its own floor, to yours, else to the ground)
    if (!best && fy) for (let i = 0; i < 16; i++) {
      const sx = Math.sin(i * PI / 8), sz = Math.cos(i * PI / 8); let e = 0;
      while (e < 28 && H.onLevel(fy, b.pos.x + sx * (e + 1), b.pos.z + sz * (e + 1))) e++;
      const l = Math.max(0, e - 0.3); q.set(b.pos.x + sx * l, fy, b.pos.z + sz * l);
      for (const o of [2, 3.5, 5.5, 8]) for (const y of Math.abs(hu.ty) < 0.3 ? [0] : [hu.ty, 0]) {
        const x = b.pos.x + sx * (e + o), z = b.pos.z + sz * (e + o), d = e + Math.hypot(x - P.x, z - P.z) + (y === hu.ty || Math.abs(hu.ty) < 0.3 ? 0 : 6);
        if (d >= bd || !roomAt(b, y, x, z) || !H.arcTo(b, q, q2.set(x, y, z))) continue;
        bd = d; best = { x: q.x, z: q.z, to: q2.clone() };
      }
    }
    hu.perch = best; hu.perchT = 8; hu.none = !best; // (none: by the way on foot, however long)
  };
  // room for its body to stand at (x, z) on the floor at y
  function roomAt(b, y, x, z) {
    const R = Math.max(0.8, BS.radiusOf(b) * 0.8), g = Math.abs(y) < 0.3;
    return (g ? inGround(b, x, z) : [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].every((q) => H.onLevel(y, x + q[0], z + q[1]))) && G.world.boxFree(x - 0.4, y + 0.35, z - 0.4, x + 0.4, y + 1.6, z + 0.4);
  }
  // there: up onto that edge
  function ontoEdge(b, to) {
    const h = H.arcTo(b, here(b), to); if (!h || b.act) return false;
    b.act = huup(b, b.S.attacks.find((q) => q.k === 'swipe') || b.S.attacks.find((q) => (q.w || 0) > 0) || {}, h, to); begin(b); return true;
  }
  const idAt = (hu, x, z) => { const w = G.world, c = (Math.floor(z) + (w.zo || 0)) * w.Wn + Math.floor(x) + (w.xo || 0); return c >= 0 && c < hu.cp.length ? hu.cp[c] : 0; };
  // whether it goes, and where, with you on another floor or itself on one over the ground: b.hu.run, null (it fights), or undefined (as on
  // the ground: hunt.js H.coming goes on)
  H.between = function (b, pos, dt, swap) {
    const hu = b.hu, lev = Math.abs(hu.up) > (hu.run && hu.run.nav ? 0.45 : H.LEV), high = Math.abs(hu.fy) > 0.3 || (hu.nav && !H.inside(b, b.pos.x, b.pos.z)), dh = Math.hypot(pos.x - b.pos.x, pos.z - b.pos.z), rg = (b.S && b.S.range) || 4;
    if (hu.byWay > 0) hu.byWay -= dt;
    // (far off, and its own piece of the ground ends well short of you: by the way every foe walks from the first, however long)
    const long = dh > (hu.run ? Math.max(H.NEAR, rg + H.NEAR_R) : Math.max(H.FAR, rg + H.FAR_R));
    if (!high) { hu.cutT = (hu.cutT || 0) - dt; if (hu.cutT <= 0) { hu.cutT = 0.5; hu.cut = !swap && long && H.cut(b, pos); } if (hu.cut && long) hu.byWay = Math.max(hu.byWay || 0, 0.6); }
    if (hu.penT > 0) hu.byWay = 0;
    if (!lev && !high && !(hu.byWay > 0) && !(hu.penT > 0)) { hu.navT = 0; hu.perch = null; hu.none = hu.gap = false; return undefined; }
    if (hu.giveT > 0) { hu.giveT -= dt; return null; }
    const far = hu.run ? dh > Math.max(H.NEAR, rg + H.NEAR_R) || !hu.eye : dh > Math.max(H.FAR, rg + H.FAR_R) || (hu.blind > H.BLIND && dh > 3) || hu.goT > 0;
    hu.wayT = (hu.wayT || 0) - dt; if (hu.wayT <= 0) { hu.wayT = 0.45; hu.wayL = swap ? null : H.way(b); hu.gap = hu.penT > 0 || !lev && high && dh > rg + 2 && dh < H.LEAP_FAR && !(hu.wayL !== null && hu.wayL < dh * 2 + 8); }
    const w = hu.wayL, off = lev || !!hu.gap;
    if (!off) { hu.navT = 0; hu.perch = null; hu.none = false; }
    if (w != null && !(hu.penT > 0) && (off ? w < H.WAY && !hu.gap || hu.none || hu.byWay > 0 || long : far)) {
      hu.perch = null; const d = H.climb(b);
      if (d) {
        if (off && !hu.none && !long && (hu.navT = (hu.navT || 0) + dt) > H.WAY_T) { hu.navT = 0; hu.giveT = H.GIVE * 0.5; return null; }
        return H.pace(b, d.x, d.z, Math.max(w, dh), dt, true);
      }
    }
    // (no such way: from another place of its floor, if it cannot get at you from here; come to one it stays for its blow)
    if (off && !hu.perch) {
      if (hu.holdT > 0) return null;
      // (far off still: nearer first, as on the ground)
      if (long && !high) return undefined;
      hu.canT = (hu.canT || 0) - dt; if (hu.canT <= 0) { hu.canT = 0.35; hu.can = canFrom(b, b.pos.x, hu.fy, b.pos.z, aimAt(b)); }
      if (long || !hu.can) H.perch(b);
    }
    if (hu.perch) {
      hu.perchT -= dt; const at = hu.perch, dx = at.x - b.pos.x, dz = at.z - b.pos.z, l = Math.hypot(dx, dz);
      if (l < 0.35 && at.to && b.cd > 0.35) { hu.holdT = 0.2; hu.perchT += dt; return null; } // (its next blow is not due yet)
      if (hu.perchT <= 0 || l < 0.35) {
        hu.perch = null; const ok = l < 0.35 && (at.to ? ontoEdge(b, at.to) : canFrom(b, b.pos.x, hu.fy, b.pos.z, aimAt(b)));
        // (not from there after all, or no getting there: the long way round for a while, if there is one)
        if (!ok) { hu.none = true; hu.perchAt = G.game.time + 6; } else if (!at.to) hu.holdT = Math.max(1.6, (b.cd || 0) + 0.6);
        return null;
      }
      const h = high ? null : H.toCell(b, at.x, at.z, dt);
      return h && !h.end ? H.pace(b, h.x, h.z, l, dt) : H.pace(b, dx / l, dz / l, l, dt);
    }
    return high || (off && hu.eye) ? null : undefined;
  };
})();
