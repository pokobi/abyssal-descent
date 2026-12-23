'use strict';
// The skills that put the body somewhere at once (ブリンク, 踏み込み, 巻き戻し) and the ones that run it there (居合斬り, 突進) never
// take it through a wall, a ceiling, a floor, a closed door, the bars of a cell, the rock round an area or the lift chamber's veil, and
// never leave it inside anything. Each is cast with its own key, as a player casts it, on several fields:
//   - made here, in an open spot of the field: a thin wall, bars, the rock that bounds an area (a skyCap), a thin ceiling (looked at,
//     and straight up), a pillar met by the body's edge only, a corner of a narrow way, a foe standing before a wall, a closed door to
//     lunge through, a way walked then shut (for 巻き戻し)
//   - the field's own: its walls, ceilings and floors, its stairs and slopes, the drops off its ledges, the map's edge, its doors (shut and
//     open), the lift chamber's veil, its water
//   - many casts from random spots of the field, any way, up and down
// After each: the body has room where it ended, the line from where it was to where it is goes through nothing, it is within the area's
// bounds, and a second later it is not stuck and has not fallen through the world.
//   node tests/blink_test.js [fields, default start,mine,halls,catacombs,flooded,pillars,shaft,hamlet; start: the run's first area, as it
//   comes, with its lift chamber]
//   (BLINK_ROOT=<a copy of the game>: run it on that copy instead. The run's first area keeps its lift chamber: window.ABYSS_NOARR = 0)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = process.env.BLINK_ROOT ? path.resolve(process.env.BLINK_ROOT) : path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9881;

const PAGE = `
(function () {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T = window.__bt = {};
  const GM = () => G.game, PL = () => G.player, W = () => G.world;
  T.prep = function () {
    const GMv = GM(); G.enemies.clear(); GMv.objective = null; G.ui.clearScreen(); GMv.state = 'playing';
    GMv.dev = { god: true, speed: 1, noCd: true, freeze: true };
  };
  // ---- what is checked ----
  // a point inside something the player's body is held by (veils left out: they are checked on their own)
  T.solidAt = function (x, y, z) {
    const w = W(); w.pp = true;
    try {
      for (const c of w.query(x - 0.004, y - 0.004 - 0.8, z - 0.004, x + 0.004, y + 0.004, z + 0.004)) {
        if (c.veil || c.arrVeil || c.trigger) continue;
        if (c.tg) { if (w.tTop(c, x, z) > y + 0.02) return c; continue; }
        if (c.y1 > y + 0.004 && c.y0 < y - 0.004) return c;
      }
    } finally { w.pp = false; }
    return null;
  };
  // the body's box at p has room (as the player's step judges it)
  T.free = function (p, h) {
    const w = W(), P = PL(), hw = P.hw; h = h || P.height; w.pp = true;
    try { return w.boxFree(p.x - hw + 0.005, p.y + 0.02, p.z - hw + 0.005, p.x + hw - 0.005, p.y + h - 0.005, p.z + hw - 0.005); } finally { w.pp = false; }
  };
  // the straight line from a to b (feet), at the chest and at the head, goes through nothing but a terrain's ground
  T.lineHit = function (a, b) {
    const L = a.distanceTo(b), n = Math.max(1, Math.ceil(L / 0.04));
    for (const off of [1.0, 1.55]) for (let i = 0; i <= n; i++) {
      const k = i / n, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k + off, z = a.z + (b.z - a.z) * k;
      const c = T.solidAt(x, y, z);
      if (c && !c.tg) return { at: [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)], c: [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1].map((v) => +v.toFixed(2)), mk: c.mk || c.surf || c.tag || '' };
    }
    return null;
  };
  T.inB = function (p) { const P = PL(); if (!P.clampBounds) { const w = W(); return p.x >= 0.35 && p.x <= w.W - 0.35 && p.z >= 0.35; } const q = P.clampBounds(p.clone()); return Math.abs(q.x - p.x) < 1e-3 && Math.abs(q.z - p.z) < 1e-3; };
  // ---- the casting ----
  T.give = function (id) { const P = PL(), A = G.abilities; P.skills[1] = A.makeSlot(id); P.skills[1].cd = 0; };
  T.key = function (code) { G.input.keys[code] = true; G.input.pressed[code] = true; };
  T.unkey = function (code) { G.input.keys[code] = false; G.input.released[code] = true; };
  T.place = function (p, yaw, pitch) {
    const P = PL(); if (P.grapple && P.grapple.state !== 'none' && P.detachGrapple) P.detachGrapple(false);
    G.abilities.rush = null; G.abilities.charge = null; P.lunge = null; P.leap = null;
    P.pos.copy(p); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch || 0; P.crouching = false; P.sliding = false; P.height = P.standH;
    P.history = []; P.lastSafe && P.lastSafe.copy(p);
    GM().step(0.05, 1); P.pos.copy(p); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch || 0;
  };
  // cast the skill in slot 1 with its key; returns the feet before and after (and after a second more)
  T.cast = function (id, settle) {
    const P = PL(), k = G.BIND.skill2[0];
    T.give(id);
    const a = P.pos.clone(), yp = [+P.yaw.toFixed(3), +P.pitch.toFixed(3)];
    T.key(k); GM().step(1 / 60, 1); T.unkey(k); GM().step(1 / 60, 1);
    for (let i = 0; i < 12 && id === 'blink' && P.pos.distanceTo(a) < 0.3; i++) GM().step(1 / 60, 1); // (it goes as its key is let go)
    for (let i = 0; i < 90 && (P.lunge || G.abilities.rush || G.abilities.charge || P.rewinding); i++) GM().step(1 / 60, 1); // (巻き戻し plays its way back out over G.Rewind.DUR s)
    const b = P.pos.clone(), freeB = T.free(b);
    if (settle !== false) GM().step(0.05, 20);
    // (a body falling past a terrain's edge may hang a little into the column beside its middle, as the step lets it, until it lands:
    // not free then is stuck only if it is not free again within a second more)
    const c = P.pos.clone(); let freeC = T.free(c);
    for (let i = 0; i < 20 && settle !== false && !freeC; i++) { GM().step(0.05, 1); freeC = T.free(P.pos); }
    return { a, b, c, freeB, freeC, dead: P.dead, yp };
  };
  // ---- the spots ----
  const rng = () => ({ next: Math.random });
  // a reachable floor cell with room over it for a body (no deep water)
  T.cell = function (pred) {
    const w = W();
    for (let k = 0; k < 30; k++) {
      const c = w.randomOpenCell(rng(), (x, z, idx) => (!w.reachMask || w.reachMask[idx]) && (!pred || pred(x, z, idx, w.nf[idx])));
      if (!c) continue;
      const p = V(c.x, c.y + 0.02, c.z);
      if (T.free(p)) return p;
    }
    return null;
  };
  // an open spot: nothing in a box rx x 5 m x rz about it over a flat floor (things are made there for the cases)
  T.open = function (r) {
    const w = W();
    return T.cell((x, z, idx, fy) => {
      if (!w.boxFree(x - r, fy + 0.05, z - r, x + r, fy + 5.5, z + r)) return false;
      for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const f = w.floorBelow(x + dx, fy + 0.3, z + dz); if (Math.abs(f - fy) > 0.05) return false; }
      return true;
    });
  };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // (the yaw that looks along +dx, +dz: forward is (-sin yaw, -cos yaw))
  T.yawTo = yawTo;
  // a foe standing still at p (its parts set where it stands: a frame of the world let run, then held again)
  T.foe = function (p) {
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, p.clone(), { noSplit: true }); e.maxHp = e.hp = 1e6;
    const d = GM().dev, P = PL(), p0 = P.pos.clone(); d.freeze = false;
    for (let i = 0; i < 75; i++) { GM().step(1 / 30, 1); e.pos.copy(p); if (e.vel) e.vel.set(0, 0, 0); P.pos.copy(p0); P.vel.set(0, 0, 0); } // (it rises out of the ground)
    d.freeze = true; GM().step(1 / 60, 1);
    return e;
  };
  // the made things are taken away again after each case
  T.made = [];
  T.box = function (x0, y0, z0, x1, y1, z1, o) { const c = W().addCollider(x0, y0, z0, x1, y1, z1, o || {}); T.made.push(c); return c; };
  T.clear = function () { for (const c of T.made) W().removeCollider(c); T.made = []; };
  // judge one cast: res from T.cast, side: a function telling the far side of what it must not pass (true: past it)
  T.judge = function (name, r, o) {
    o = o || {};
    const bad = [];
    if (!r.freeB) bad.push('no room where it ended');
    const lh = T.lineHit(r.a, r.b); if (lh) bad.push('the way goes through ' + JSON.stringify(lh));
    if (!T.inB(r.b)) bad.push('out of the bounds');
    if (o.past && o.past(r.b)) bad.push('past what it must not pass');
    if (o.past && o.later !== false && o.past(r.c)) bad.push('past it a second later');
    if (!r.freeC) bad.push('stuck a second later');
    const w = W(); if (r.c.y < w.killY - 1) bad.push('under the world');
    if (o.moved != null && r.a.distanceTo(r.b) < o.moved) bad.push('did not go (' + r.a.distanceTo(r.b).toFixed(2) + ' m)');
    return { name, ok: !bad.length, bad, a: [r.a.x, r.a.y, r.a.z].map((v) => +v.toFixed(2)), b: [r.b.x, r.b.y, r.b.z].map((v) => +v.toFixed(2)), c: [r.c.x, r.c.y, r.c.z].map((v) => +v.toFixed(2)), yp: r.yp };
  };
  // ---- the made cases ----
  T.made_cases = function (skills) {
    const out = [];
    const O = T.open(5);
    if (!O) return [{ name: 'no open spot', ok: true, skip: true }];
    const run = (name, id, setup, aim, past, extra) => {
      T.clear();
      const s = setup();
      T.place(s.p, s.yaw, s.pitch);
      if (s.pre) s.pre();
      const r = T.cast(id);
      out.push(T.judge(id + ': ' + name, r, Object.assign({ past }, extra || {})));
      if (s.post) s.post();
      T.clear();
    };
    const x = O.x, y = O.y, z = O.z;
    for (const id of skills) {
      // a thin wall (10 cm) 3 m ahead, head on and at a slant
      for (const ang of [0, 0.5, 0.85]) run('a thin wall, ' + ang + ' rad off square', id, () => { T.box(x - 4.5, y, z - 3.05, x + 4.5, y + 4, z - 2.95); return { p: V(x, y, z), yaw: ang, pitch: 0 }; }, 0, (p) => p.z < z - 2.95);
      // bars (a cell's door: shots and sight go between them)
      run('bars', id, () => { const c = T.box(x - 4.5, y, z - 3.06, x + 4.5, y + 4, z - 2.94, { surf: 'metal' }); c.bars = true; return { p: V(x, y, z), yaw: 0, pitch: 0 }; }, 0, (p) => p.z < z - 2.94);
      // the rock round an area (a skyCap: shots and the grapple go through it)
      run('the rock that bounds an area', id, () => { const c = W().skyCap(x - 4.5, y, z - 4, x + 4.5, z - 2.5); T.made.push(c); return { p: V(x, y, z), yaw: 0, pitch: 0 }; }, 0, (p) => p.z < z - 2.5);
      if (id === 'blink') {
        // a thin ceiling (15 cm, 2.6 m up) over a wide floor: looked at, and straight up
        for (const pitch of [0.5, 1.0, 1.55]) run('a thin ceiling, pitch ' + pitch, id, () => { T.box(x - 4.8, y + 2.6, z - 4.8, x + 4.8, y + 2.75, z + 4.8); return { p: V(x, y, z + 3), yaw: 0, pitch }; }, 0, (p) => p.y > y + 1);
        // straight down onto a thin floor laid over the field's floor (a storey's floor: never through it)
        run('straight down on a thin floor', id, () => { T.box(x - 4.8, y + 1.0, z - 4.8, x + 4.8, y + 1.15, z + 4.8); return { p: V(x, y + 1.17, z + 3), yaw: 0, pitch: -1.55 }; }, 0, (p) => p.y < y + 1.1);
        // a pillar (0.8 m) met by the body's edge only: the view goes by it, the body does not
        run('a pillar met by the edge of the body', id, () => { T.box(x + 0.15, y, z - 3.4, x + 0.95, y + 4, z - 2.6); return { p: V(x, y, z + 2), yaw: 0, pitch: 0 }; }, 0, null);
        // the corner of a narrow way (1.2 m wide), looked into
        run('the corner of a narrow way', id, () => { T.box(x - 4.8, y, z - 2.6, x + 0.6, y + 4, z - 2.4); T.box(x + 0.6, y, z - 4.8, x + 0.8, y + 4, z - 2.4); T.box(x - 4.8, y, z - 1.2, x - 0.6, y + 4, z - 1.0); return { p: V(x - 3, y, z - 1.8), yaw: yawTo(1, -0.35), pitch: 0 }; }, 0, (p) => p.z < z - 2.4 || p.x > x + 0.6);
        // a foe before a thin wall: the body ends this side of the wall
        run('a foe before a thin wall', id, () => { T.box(x - 4.5, y, z - 3.55, x + 4.5, y + 4, z - 3.45); const e = T.foe(V(x, y, z - 2.4)); T._e = e; return { p: V(x, y, z + 2), yaw: 0, pitch: 0, post: () => { e.alive = false; e.remove(); } }; }, 0, (p) => p.z < z - 3.45);
        // a low step (0.4 m) and a stair: gone up, not stopped at its foot
        run('a stair ahead', id, () => { for (let i = 0; i < 4; i++) T.box(x - 2, y, z - 1 - i * 0.6 - 0.6, x + 2, y + 0.35 * (i + 1), z - 1 - i * 0.6); T.box(x - 2, y, z - 4.8, x + 2, y + 1.4, z - 3.4); return { p: V(x, y, z + 1), yaw: 0, pitch: 0 }; }, 0, null, { moved: 4 });
      }
      if (id === 'lunge') {
        // a foe behind bars / a thin wall: not lunged through
        for (const bars of [true, false]) run(bars ? 'a foe behind bars' : 'a foe behind a glass-thin wall', id, () => {
          const c = T.box(x - 4.5, y, z - 2.06, x + 4.5, y + 4, z - 1.94, { surf: 'metal' }); if (bars) c.bars = true; else c.shotOnly = false;
          const e = T.foe(V(x, y, z - 4));
          return { p: V(x, y, z + 1), yaw: 0, pitch: -0.05, post: () => { e.alive = false; e.remove(); } };
        }, 0, (p) => p.z < z - 1.94);
        // in the open: it still goes
        run('a foe in the open', id, () => { const e = T.foe(V(x, y, z - 4)); return { p: V(x, y, z + 1), yaw: 0, pitch: -0.05, post: () => { e.alive = false; e.remove(); } }; }, 0, null, { moved: 2 });
      }
    }
    return out;
  };
  // 巻き戻し: walked along a way that is then shut (a door coming down) - not back through it
  T.rewind_case = function () {
    const out = [], O = T.open(5); if (!O) return out;
    const x = O.x, y = O.y, z = O.z, P = PL(), fw = G.BIND.forward[0];
    T.clear();
    T.place(V(x, y, z + 4), 0, 0);
    T.give('rewind');
    T.key(fw); for (let i = 0; i < 60 && P.pos.z > z - 3.5; i++) GM().step(1 / 30, 1); T.unkey(fw);
    GM().step(1 / 30, 3);
    T.box(x - 4.8, y, z - 0.05, x + 4.8, y + 4.5, z + 0.05); // (shut behind: the way back is closed)
    const r = T.cast('rewind');
    out.push(T.judge('rewind: back along a way shut since', r, { past: (p) => p.z > z }));
    T.clear();
    // and with the way open: it does go back
    T.place(V(x, y, z + 4), 0, 0);
    T.key(fw); for (let i = 0; i < 60 && P.pos.z > z - 3.5; i++) GM().step(1 / 30, 1); T.unkey(fw);
    GM().step(1 / 30, 3);
    const r2 = T.cast('rewind');
    out.push(T.judge('rewind: back along an open way', r2, { moved: 1.5 }));
    return out;
  };
  // ---- the field's own ----
  // horizontal rays at the chest from random cells: real walls 1.5 to 7 m off, looked at square and at a slant
  T.field_cases = function (n) {
    const out = [], w = W(), P = PL();
    const blink = (name, p, yaw, pitch, past, later) => { T.place(p, yaw, pitch); out.push(T.judge('blink: ' + name, T.cast('blink'), { past, later })); };
    let walls = 0, ceils = 0, floors = 0, stairs = 0, drops = 0, edges = 0;
    for (let k = 0; k < 300 && (walls < n || ceils < n || stairs < 3 || drops < 3); k++) {
      const p = T.cell(); if (!p) break;
      const an = Math.random() * Math.PI * 2, d = V(Math.sin(an), 0, Math.cos(an));
      const h = w.raycast(V(p.x, p.y + 1.2, p.z), d, 8, { ghost: true, bars: true });
      if (walls < n && h && h.t > 1.5 && h.t < 7 && Math.abs(h.normal.y) < 0.5) {
        walls++;
        const nrm = h.normal.clone(), q = h.point.clone();
        blink('a wall of the field (' + (h.c.mk || h.c.surf || '') + (h.c.skyCap ? ', the rock round the area' : '') + ')', p, yawTo(d.x, d.z), 0, (b) => (b.x - q.x) * nrm.x + (b.z - q.z) * nrm.z < -0.05 && T.lineHit(p, b));
      }
      const up = w.raycast(V(p.x, p.y + 1.7, p.z), V(0, 1, 0), 9);
      if (ceils < n && up && up.t < 7) {
        ceils++;
        const cy = up.point.y;
        blink('a ceiling of the field ' + (cy - p.y).toFixed(1) + ' m up (looked at)', p, an, 0.8, (b) => b.y > cy - 0.1 && Math.hypot(b.x - p.x, b.z - p.z) < 3 && !!T.solidAt(b.x, cy + 0.02, b.z));
        blink('a ceiling of the field (straight up)', p, an, 1.55, (b) => b.y > cy - 0.1);
      }
      if (floors < n) { floors++; blink('the floor (looked down at)', p, an, -1.2, (b) => b.y < p.y - 0.6 && !!T.solidAt(b.x, (b.y + p.y) / 2, b.z), false); blink('straight down', p, an, -1.55, (b) => b.y < p.y - 0.3, false); } // (a second later it may have walked off a ledge, or a pillar sunk under it: only where it was put is judged)
      // a stair / a slope / a step ahead: a floor 0.3 to 1.6 m higher within 4 m
      if (stairs < 3) for (let s = 1.5; s <= 4; s += 0.5) {
        const fx = p.x + d.x * s, fz = p.z + d.z * s, f = w.floorBelow(fx, p.y + 1.8, fz);
        if (f - p.y > 0.3 && f - p.y < 1.6 && !(h && h.t < s)) { stairs++; blink('a stair or a slope ' + (f - p.y).toFixed(1) + ' m up ahead', p, yawTo(d.x, d.z), 0, null); break; }
      }
      // a drop off a ledge: a floor 3 m or more under, 2 to 5 m ahead
      if (drops < 3) for (let s = 2; s <= 5; s += 0.5) {
        const fx = p.x + d.x * s, fz = p.z + d.z * s, f = w.floorBelow(fx, p.y + 0.5, fz);
        if (p.y - f > 3 && !(h && h.t < s)) { drops++; blink('off a ledge (' + (f < -50 ? 'nothing under' : (p.y - f).toFixed(1) + ' m drop') + ')', p, yawTo(d.x, d.z), 0, null); break; }
      }
    }
    // the map's edge: from near each side, outward
    for (const [ex, ez, dx, dz] of [[1.2, null, -1, 0], [w.W - 1.2, null, 1, 0], [null, 1.2, 0, -1]]) {
      const p = T.cell((x, z) => (ex != null ? Math.abs(x - ex) < 1.5 : Math.abs(z - ez) < 1.5)); if (!p) continue;
      edges++; blink('the edge of the map', p, yawTo(dx, dz), 0, null);
    }
    out.push({ name: 'counts', ok: true, info: { walls, ceils, floors, stairs, drops, edges } });
    return out;
  };
  // the field's doors: shut, not gone through (from either side); open, gone through
  T.door_cases = function () {
    const out = [], w = W(), S = G.Strata;
    const ds = (w.doors || []).filter((d) => d.col).slice(0, 3);
    for (const d of ds) {
      const mid = (d.lo + d.hi) / 2, ax = d.axis;
      for (const shut of [true, false]) for (const sgn of [-1, 1]) {
        if (shut && d.state !== 'closed') { if (S && S.closeDoor) S.closeDoor(d); else { d.state = 'closed'; d.col.alive = true; } }
        if (!shut && d.state !== 'open') { if (S && S.openDoor) S.openDoor(d); else { d.state = 'open'; d.col.alive = false; } }
        const p = ax === 'z' ? V(d.plane + sgn * 1.6, d.y + 0.02, mid) : V(mid, d.y + 0.02, d.plane + sgn * 1.6);
        const fl = w.floorBelow(p.x, p.y + 0.6, p.z); if (fl > -50) p.y = fl + 0.02;
        if (!T.free(p)) continue;
        const dir = ax === 'z' ? [-sgn, 0] : [0, -sgn];
        T.place(p, yawTo(dir[0], dir[1]), 0);
        const r = T.cast('blink');
        const side = (q) => ((ax === 'z' ? q.x : q.z) - d.plane) * sgn;
        out.push(T.judge('blink: a door ' + (shut ? 'shut' : 'open') + ' (' + (d.col.bars ? 'bars' : 'leaves') + ')', r, { past: shut ? (q) => side(q) < 0 : null, moved: shut ? null : 1.5 }));
      }
    }
    if (!ds.length) out.push({ name: 'no doors in this field', ok: true, skip: true });
    return out;
  };
  // the lift chamber's veil: not into the chamber from outside
  T.veil_cases = function () {
    const out = [], w = W(), R = w.arrival;
    if (!R || !R.out) return [{ name: 'no lift chamber', ok: true, skip: true }];
    const p = V(R.out.x, R.out.y + 0.02, R.out.z - 1.5); const fl = w.floorBelow(p.x, p.y + 0.6, p.z); if (fl > -50) p.y = fl + 0.02;
    GM().run && (GM().run.arrOut = 1); R.z0 = null;
    for (const pitch of [0, 0.3]) {
      T.place(p, yawTo(0, 1), pitch); if (R) R.z0 = PL().pos.z;
      const r = T.cast('blink');
      out.push(T.judge('blink: into the lift chamber from outside, pitch ' + pitch, r, { past: (q) => q.z - PL().hw > R.zo + 0.02 }));
    }
    return out;
  };
  // water: from under it and on its face
  T.water_cases = function () {
    const out = [], w = W(), zs = [].concat(w.deepWater || [], w.waterZones || []);
    if (!zs.length) return [{ name: 'no water', ok: true, skip: true }];
    for (let k = 0, got = 0; k < 400 && got < 4; k++) {
      const q = zs[k % zs.length], x = q.x0 + Math.random() * (q.x1 - q.x0), z = q.z0 + Math.random() * (q.z1 - q.z0), wy = q.y || 0;
      const f = w.floorBelow(x, wy, z); if (f < -50 || wy - f < 1.2) continue;
      for (const y of [f + 0.05, wy - 0.4]) {
        const p = V(x, y, z); if (!T.free(p) || !T.inB(p)) continue;
        got++;
        for (const pitch of [-0.6, 0, 0.6]) { T.place(p, Math.random() * 6.28, pitch); out.push(T.judge('blink: in water (' + (y === f + 0.05 ? 'on its bed' : 'at its face') + '), pitch ' + pitch, T.cast('blink'), {})); }
      }
    }
    if (!out.length) out.push({ name: 'no water spot found', ok: true, skip: true });
    return out;
  };
  // random: any spot, any way, any pitch
  T.random_cases = function (n) {
    const out = [];
    for (let k = 0; k < n; k++) {
      const p = T.cell(); if (!p) break;
      T.place(p, Math.random() * Math.PI * 2, (Math.random() * 2 - 1) * 1.55);
      out.push(T.judge('blink: random #' + k, T.cast('blink'), {}));
    }
    return out;
  };
  // 居合斬り / 突進 at a thin wall and bars (the made spot)
  T.run_cases = function () {
    const out = [], O = T.open(5); if (!O) return out;
    const x = O.x, y = O.y, z = O.z;
    for (const id of ['sk_rushcut', 'dash']) for (const bars of [false, true]) {
      T.clear();
      const c = T.box(x - 4.5, y, z - 3.05, x + 4.5, y + 4, z - 2.95, { surf: 'metal' }); if (bars) c.bars = true;
      T.place(V(x, y, z), 0, 0);
      const fw = G.BIND.forward[0]; if (id === 'dash') T.key(fw);
      const r = T.cast(id); T.unkey(fw);
      out.push(T.judge(id + ': ' + (bars ? 'bars' : 'a thin wall'), r, { past: (p) => p.z < z - 2.95 }));
      T.clear();
    }
    return out;
  };
})();
1;`;

(async () => {
  const fields = (process.argv[2] || 'start,mine,halls,catacombs,flooded,pillars,shaft,hamlet').split(',');
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const all = [];
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted();
    await p.eval("window.ABYSS_NOARR = 0; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.write(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await sleep(400);
    await p.running();
    await p.eval(PAGE);
    if (process.env.BLINK_EVAL) { console.log(await p.eval(require('fs').readFileSync(process.env.BLINK_EVAL, 'utf8'))); throw new Error('(BLINK_EVAL: done)'); } // (debugging)
    for (const f of fields) {
      if (f !== 'start') {
      await p.eval('window.__w0 = G.world; 1');
      await p.eval(`(() => { G.Run.field = () => '${f}'; G.game.seed = ${1000 + fields.indexOf(f) * 37}; G.game.area = 2; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(3, 'combat'); })(); 1`);
      await p.until(`G.world && G.world !== window.__w0 && G.world.biome === '${f}'`, 60000); await sleep(1500);
      }
      await p.eval('__bt.prep(); 1');
      const parts = [
        ['made', "__bt.made_cases(['blink', 'lunge'])"], ['rewind', '__bt.rewind_case()'], ['run', '__bt.run_cases()'],
        ['field', '__bt.field_cases(6)'], ['doors', '__bt.door_cases()'], ['veil', '__bt.veil_cases()'], ['water', '__bt.water_cases()'], ['random', '__bt.random_cases(40)'],
      ];
      for (const [nm, js] of parts) {
        let rs;
        try { rs = JSON.parse(await p.eval(`(() => { __bt.prep(); try { return JSON.stringify(${js}); } finally { __bt.clear(); } })()`)); } catch (e) { ok(false, `${f} ${nm}: crashed ${e && e.message || e}`); continue; }
        for (const r of rs) {
          all.push(Object.assign({ field: f }, r));
          if (r.skip || r.info) { console.log(`     ${f}: ${r.name}${r.info ? ' ' + JSON.stringify(r.info) : ''}`); continue; }
          ok(r.ok, `${f}: ${r.name}${r.ok ? '' : '  ' + r.bad.join('; ') + '  from ' + JSON.stringify(r.a) + ' to ' + JSON.stringify(r.b) + ' then ' + JSON.stringify(r.c) + ' yaw, pitch ' + JSON.stringify(r.yp)}`);
        }
      }
    }
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  if (process.env.BLINK_OUT) require('fs').writeFileSync(process.env.BLINK_OUT, JSON.stringify(all, null, 1));
  console.log(fails ? '\nBLINK TEST FAILED (' + fails + ')' : '\nBLINK TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
