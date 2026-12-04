'use strict';
// The lift chamber (昇降機の間): the first area of a run is come into inside a small stone room set round the spawn. Until a player has
// once stepped out over its threshold that player is out of the fight: nothing hurts it or puts a status on it, no foe sees it or goes
// for it, and it cannot fight (its weapon is held low; guns, blades, skills, the ultimate and throwables are held back). Stepping out is
// one way: from then on that player is in the area like anywhere else, back inside or not. The area's own clock (the speed bonus, the
// frenzy, the anomalies) starts when the first player steps out.
// The doorway holds a veil of the same kind as the shrine's (shrine.js, the trial's veil): amber smoke, seen through. It is passed from
// inside out, always - whoever's body is not wholly outside it walks through, wherever they were put or however they got there, so
// nobody is ever shut in - and never from outside in: a player wholly outside it, and every foe, meets it as a wall. Shots, throws and
// sight stop on it both ways, as on the trial's.
// The protection is a state of the player (GM.run.arrOut not set, standing inside), never the walls: the walls only show the place.
// State, kept with the run (midsave.js and the run's checkpoint carry GM.run as it is):
//   GM.run.arrOut  this page's player has stepped out
//   GM.run.arrGo   someone has stepped out: the area's clock runs
// (an older save may still carry arrShut, the iron grate that once dropped here: nothing reads it now)
// The shared game fills AR.hooks from js/coop (nothing of it is written here).
(function () {
  const AR = (G.Arrival = {});
  const V = G.U.V;
  const GM = () => G.game, PL = () => G.player;
  // who: () => true / false for the one a foe is acting on just now (another player), undefined for this page's own
  // onOut: () => this page's player has just stepped out
  AR.hooks = { who: null, onOut: null };

  // ---------------- the room ----------------
  const WT = 0.6, H = 3.6, RT = 0.4, OW = 1.2, OH = 3.0; // wall thickness, wall height, roof thickness, half the doorway's width, its height
  // the back of the room: the inner faces of the piers of the gate you came in by (levelgen.js gateFrame: z D-1.3; the spawn is at D-4.5)
  const BACK = 3.2;
  // the run's first area, a fight, of a run that counts (not the training)
  // (window.ABYSS_NOARR: the room left out - the tests of other things set it on every page, tests/coop/cdp.js, so that their first area
  // is as it was; the room's own tests take it away)
  AR.wanted = (n, kind) => { const g = GM(); return !window.ABYSS_NOARR && n === 1 && kind === 'combat' && !!g.run && !g.run.lobby && !g.tutorial && !(G.Tutorial && G.Tutorial.active); };
  // what stands in the box (x0..x1, y0..y1, z0..z1) above a floor at fy: anything but the floor itself (a terrain's column only where its
  // drawn surface rises above the floor)
  function blocked(w, x0, y0, z0, x1, y1, z1, fy) {
    for (const c of w.query(x0, y0, z0, x1, y1, z1)) {
      if (c.skyCap || (c.ghost && c.navIgnore)) continue;
      if (c.tg) { const t = w.tTop(c, (Math.max(x0, c.x0) + Math.min(x1, c.x1)) / 2, (Math.max(z0, c.z0) + Math.min(z1, c.z1)) / 2); if (t <= fy + 0.12) continue; }
      if (c.y1 <= fy + 0.08) continue;
      return true;
    }
    return false;
  }
  // where the room can stand: hx (half the inside's width) and zF (the inner face of the front wall), or null
  function fit(w, s, fy) {
    const cx = s.x, zB = s.z + BACK;
    for (const hx of [3.3, 2.7]) {
      for (let zF = s.z - 3.5; zF <= s.z - 0.6 + 1e-6; zF += 0.25) {
        // nothing inside
        // (up to a hair short of the gate's piers, whose faces stand at zB)
        if (blocked(w, cx - hx, fy + 0.08, zF, cx + hx, fy + H, zB - 0.05, fy)) continue;
        // the floor inside: nothing standing up out of it; a gap here and there is covered by the room's own floor
        let low = 0, n = 0, high = false;
        for (let x = cx - hx + 0.3; x <= cx + hx - 0.3 + 1e-6; x += 0.75) for (let z = zF + 0.3; z <= zB - 0.2 + 1e-6; z += 0.75) {
          const f = w.floorBelow(x, fy + 0.6, z); n++;
          if (f > fy + 0.12) high = true; else if (f < fy - 0.5) low++;
        }
        if (high || low > n * 0.25) continue;
        // the way out: clear for a body, on a floor at about the same height - the whole doorway's width for the first 1.2 m beyond it,
        // then on one side or the other at least as far as 2.5 m (a rock face standing in half of it further on is no wall in the way)
        const zo = zF - WT;
        const way = (x0, x1, za, zb) => {
          if (blocked(w, x0, fy + 0.35, za, x1, fy + 2.0, zb, fy)) return false;
          for (const x of [x0 + 0.25, (x0 + x1) / 2, x1 - 0.25]) for (let z = zb - 0.3; z >= za; z -= 0.6) { const f = w.floorBelow(x, fy + 0.6, z); if (f < fy - 0.35 || f > fy + 0.45) return false; }
          return true;
        };
        if (!way(cx - OW, cx + OW, zo - 1.2, zo)) continue;
        if (!way(cx - OW, cx + 0.1, zo - 2.5, zo - 1.2) && !way(cx - 0.1, cx + OW, zo - 2.5, zo - 1.2)) continue;
        return { hx, zF };
      }
    }
    return null;
  }
  // built into the world of the first area (game.js enterArea, before the world is laid out for drawing). The same on every page of a
  // shared game (nothing random, nothing of this page's own: the veil's box is the same on every page, passed by each page's own player)
  AR.build = function (w, n, kind) {
    if (!w || !AR.wanted(n, kind) || !w.spawn) return null;
    const s = w.spawn;
    let fy = s.y;
    { const g = w.groundAt(V(s.x, s.y + 0.5, s.z), 0.3, 2); if (g > -Infinity) fy = g; }
    const f = fit(w, s, fy);
    if (!f) { w.arrivalNone = true; console.warn('arrival: no room for the lift chamber in', w.field || w.biome); return null; }
    const cx = s.x, hx = f.hx, zF = f.zF, zB = s.z + BACK, zo = zF - WT, xa = cx - hx - WT, xb = cx + hx + WT;
    const tag = 'arrival', cols = [];
    const solid = (mk, x0, y0, z0, x1, y1, z1, o) => { const c = w.solid(mk, x0, y0, z0, x1, y1, z1, Object.assign({ tag }, o)); if (c) { c.noFire = true; cols.push(c); } return c; };
    // the floor: flagstones a little over the ground (a gap under it, a terrain's ripple, all covered), a threshold stone in the doorway
    solid('cobble', cx - hx, fy - 0.3, zo, cx + hx, fy + 0.03, zB, { uv: 2, grad: false }); // (cobbles, not the field's floor: out of doors that is grass)
    w.visual('trim', cx - OW, fy + 0.03, zo, cx + OW, fy + 0.07, zF, { uv: 1 });
    // the side walls, back to the piers of the gate you came in by (the gate itself is the back of the room)
    solid('block', xa, fy, zo, cx - hx, fy + H, zB, { uv: 2.5 });
    solid('block', cx + hx, fy, zo, xb, fy + H, zB, { uv: 2.5 });
    // the front wall, its doorway, the lintel over it
    solid('block', xa, fy, zo, cx - OW, fy + H, zF, { uv: 2.5 });
    solid('block', cx + OW, fy, zo, xb, fy + H, zF, { uv: 2.5 });
    solid('block', cx - OW, fy + OH, zo, cx + OW, fy + H, zF, { uv: 2 });
    // the roof (a slab, nothing to walk on for the foes' ways: navIgnore)
    const roof = solid('block', xa, fy + H, zo, xb, fy + H + RT, zB, { uv: 3 });
    if (roof) roof.navIgnore = true;
    // dressing (drawn only): a plinth course inside, a cornice round the top, the doorway framed in dressed stone and iron straps
    w.visual('trim', cx - hx, fy, zF, cx - hx + 0.12, fy + 0.35, zB, { uv: 1 }); w.visual('trim', cx + hx - 0.12, fy, zF, cx + hx, fy + 0.35, zB, { uv: 1 });
    w.visual('trim', cx - hx, fy, zF, cx - OW - 0.25, fy + 0.35, zF + 0.12, { uv: 1 }); w.visual('trim', cx + OW + 0.25, fy, zF, cx + hx, fy + 0.35, zF + 0.12, { uv: 1 });
    w.visual('trim', xa - 0.12, fy + H, zo - 0.12, xb + 0.12, fy + H + 0.22, zo + 0.3, { uv: 1 });
    w.visual('trim', xa - 0.12, fy + H, zo, xa + 0.3, fy + H + 0.22, zB, { uv: 1 }); w.visual('trim', xb - 0.3, fy + H, zo, xb + 0.12, fy + H + 0.22, zB, { uv: 1 });
    for (const sx of [-1, 1]) {
      const j = cx + sx * OW;
      w.visual('trim', Math.min(j, j + sx * 0.32), fy, zo - 0.1, Math.max(j, j + sx * 0.32), fy + OH + 0.3, zo + 0.02, { uv: 1 });
      for (const y of [0.7, 2.2]) w.visual('iron', Math.min(j, j + sx * 0.36), fy + y, zo - 0.13, Math.max(j, j + sx * 0.36), fy + y + 0.09, zo - 0.08, { uv: 1, grad: false });
    }
    w.visual('trim', cx - OW - 0.32, fy + OH, zo - 0.1, cx + OW + 0.32, fy + OH + 0.3, zo + 0.02, { uv: 1 });
    // light: a brand on each side wall, a little low
    const zm = (zF + zB) / 2;
    if (G.Props && G.Props.torch) { G.Props.torch(w, cx - hx, fy + 2.0, zm, 'px'); G.Props.torch(w, cx + hx, fy + 2.0, zm, 'nx'); }
    // the veil in the doorway: its box, the doorway's whole depth (alive from the start: the foes' ways go round the room, never into
    // it), passed by this page's player while its body is not wholly outside it (world.js query: w.arrPass, asked as the player moves)
    const veil = w.addCollider(cx - OW, fy - 0.3, zo, cx + OW, fy + OH, zF, { surf: 'veil', noGrapple: true, tag });
    veil.arrVeil = true; veil.noFire = true;
    const R = { cx, fy, hx, zF, zo, zB, veil, mesh: null, mat: null, vt: 0, rip: 0, cols, world: w };
    // its sheet: the shrine's veil, drawn on the doorway's outer face, as high as the doorway (its own copy of the look: its own rings)
    const SH = G.Shrine;
    if (SH && SH.veilMat && SH.veilGeo) w.deferred.push((grp) => {
      const pts = []; for (let x = cx - OW; x <= cx + OW + 1e-6; x += 0.4) pts.push({ x, z: zo + 0.04, f: fy });
      const mat = SH.veilMat().clone(), u = mat.uniforms;
      u.uRip.value = []; for (let i = 0; i < 8; i++) u.uRip.value.push(new THREE.Vector4(0, -999, 0, -99));
      u.uFogC.value = u.uFogC.value.clone(); u.uH.value = OH; u.uK.value = 1;
      const m = new THREE.Mesh(SH.veilGeo([{ pts }], OH), mat); m.renderOrder = 9;
      grp.add(m); R.mesh = m; R.mat = mat;
    });
    // the spawn: in the room, a step back from the doorway
    if (s.z < zF + 1.2) s.z = (zF + zB) / 2;
    s.y = fy + 0.03; s.yaw = 0;
    R.out = { x: cx, y: fy, z: zo - 0.9 }; // (just outside the doorway, in the strip fit() found clear: where a run taken up again comes in)
    // the foes' ways: worked out again round it (the veil closes the doorway to them); what they reach is counted from just outside it
    if (w.nf) {
      if ((w.L || 1) === 1 && w.navPatch) w.navPatch(xa - 1, zo - 1, xb + 1, zB + 1);
      else { w.buildNav(); w._vn = null; }
      const si = w.navIdx(R.out.x, R.out.z, fy);
      if (si >= 0 && w.reach) w.reachMask = w.reach(si);
    }
    w.arrival = R;
    w.arrPass = () => { const P = PL(); return !P || passes(R, P); };
    AR.reset();
    // a run that has stepped out already (a run taken up again, the host gone and the run gone on alone): in at the doorway, outside
    const run = GM().run;
    if (run && run.arrOut) { s.x = R.out.x; s.z = R.out.z; s.y = fy; }
    return R;
  };

  // ---------------- the state ----------------
  const room = () => { const w = G.world, g = GM(); return w && w.arrival && w.arrival.world === w && g.area === 1 && g.stage === 'combat' ? w.arrival : null; };
  AR.room = room;
  // inside the room (a position): from the doorway's outer face back to the gate, between the side walls, under the roof
  AR.inside = function (p) {
    const R = room(); if (!R || !p) return false;
    return p.x > R.cx - R.hx - 0.05 && p.x < R.cx + R.hx + 0.05 && p.z > R.zo && p.z < R.zB + 1.4 && p.y > R.fy - 1.5 && p.y < R.fy + H + 0.3;
  };
  // this page's player is sheltered: in the room and has never stepped out of it
  AR.mine = function () {
    const g = GM(), P = PL();
    if (!g || !g.run || g.run.arrOut || g.areaCleared || !P || P.dead) return false;
    return AR.inside(P.pos);
  };
  // the one the game is acting on now is sheltered (in a shared game a foe may be acting on another player: hooks.who)
  AR.safe = function () {
    const h = AR.hooks.who ? AR.hooks.who() : undefined;
    return h === undefined ? AR.mine() : !!h;
  };
  // no fighting from this page: the weapon is held low, attacks held back
  AR.noFight = () => AR.mine();
  // the area's clock is held: the room is there and nobody has stepped out yet
  AR.holding = function () { const g = GM(); return !!(room() && g.run && !g.run.arrGo && !g.areaCleared); };
  // for the spawning of foes: a point near the room (r metres round it)
  AR.near = function (x, z, r) { const R = room(); if (!R) return false; return x > R.cx - R.hx - r && x < R.cx + R.hx + r && z > R.zo - r && z < R.zB + r; };

  // stepping out (once, one way)
  let warned = false, greeted = false, refuseT = 0;
  function stepOut(quiet) {
    const g = GM(); if (!g.run || g.run.arrOut) return;
    g.run.arrOut = 1;
    AR.go();
    if (!quiet && !warned) G.ui.toastSmall('⚔️ ここから先は、敵に見つかる');
    warned = true;
    if (AR.hooks.onOut) AR.hooks.onOut();
  }
  AR.stepOut = stepOut;
  // the area's clock starts (the first one out, here or on another page)
  AR.go = function () { const g = GM(); if (!g.run || g.run.arrGo) return; g.run.arrGo = 1; g.areaStartT = g.time; };
  // ---------------- the veil ----------------
  // passed by this page's player while its body is not wholly outside it (wholly outside: its front at most at the veil's outer face).
  // Judged from where the player stood as the frame began (R.z0, AR.tick: game.js moves the player just before it), not from where a
  // step has just put it - world.js moveBox moves first and asks after, and sets one found in a wall back on that wall's far side: a
  // step out judged from where it ended would be one into the veil, and set back inside the room. From anywhere inside, whatever put
  // the player there, the way out is open
  const passes = (R, P) => (R.z0 != null ? R.z0 : P.pos.z) + P.hw > R.zo + 0.001;
  // one out already and half through the veil still (its middle past the outer face, its body in the veil's box, which it passes) goes
  // no further in than that: held at the outer face as it steps back (only ever inward: the way out stays open). Held by the veil's box
  // instead, it would be set back on whichever side of it world.js moveBox chose, not always the outer one
  function holdOut(R, P) {
    const g = GM();
    // (a step, not a jump: one put back into the room - risen there again after a fall - is left where it was put, and walks out)
    if (!g || !g.run || !g.run.arrOut || P.dead || R.z0 == null || R.z0 > R.zo || R.z0 < R.zo - P.hw - 0.05 || P.pos.z <= R.zo || P.pos.z > R.zo + 0.6) return;
    if (Math.abs(P.pos.x - R.cx) > OW + P.hw || P.pos.y > R.fy + OH) return;
    P.pos.z = R.zo; if (P.vel.z > 0) P.vel.z = 0;
  }
  // a ring spread on the sheet at p (the newest takes the oldest's place; two at one spot within a moment are one)
  function ripple(R, p, k) {
    if (!R.mat) return false;
    const Rp = R.mat.uniforms.uRip.value, now = R.vt;
    for (const r of Rp) if (now - r.w < 0.07 && (r.x - p.x) ** 2 + (r.y - p.y) ** 2 + (r.z - p.z) ** 2 < 0.25) return false;
    Rp[R.rip % 8].set(Math.max(R.cx - OW, Math.min(R.cx + OW, p.x)), p.y, R.zo + 0.04, now - (k === 2 ? 0.12 : 0)); R.rip++;
    return true;
  }
  // p on the veil, on either face (a shot or a throw stopped on it: its ring instead of a hole or sparks, shrine.js wrapFx; not the dust
  // of a step on the floor under it)
  AR.onVeil = function (p) {
    const R = room(); if (!R || !p) return false;
    return Math.abs(p.x - R.cx) < OW + 0.05 && p.y > R.fy + 0.12 && p.y < R.fy + OH + 0.05 && ((p.z > R.zo - 0.3 && p.z < R.zo + 0.15) || Math.abs(p.z - R.zF) < 0.12);
  };
  function hitVeil(p) { const R = room(); if (R && ripple(R, p) && G.sfx.ordeal) G.sfx.ordeal('veilHit', p); }
  let hooked = false;
  function tickVeil(R, P, dt) {
    if (!hooked && G.Shrine && G.Shrine.hitters && G.Shrine.wrapFx) { hooked = true; G.Shrine.hitters.push((p) => (AR.onVeil(p) ? (hitVeil(p), true) : false)); }
    if (G.Shrine && G.Shrine.wrapFx) G.Shrine.wrapFx();
    // (walked out through it: a ring where they went, a breath of it heard; the others' the same, seen here)
    const was = R._pz;
    if (was !== undefined && was > R.zo && P.pos.z <= R.zo && Math.abs(P.pos.x - R.cx) < OW + 0.3 && !P.dead) {
      if (ripple(R, V(P.pos.x, P.pos.y + 1.1, R.zo), 2) && G.sfx.ordeal) G.sfx.ordeal('veilPass', P.pos);
    }
    R._pz = P.pos.z;
    const seen = R._oz || (R._oz = new WeakMap());
    for (const p of (G.Shrine && G.Shrine.others ? G.Shrine.others() : [])) {
      const z0 = seen.get(p); if (z0 !== undefined && z0 > R.zo && p.z <= R.zo && Math.abs(p.x - R.cx) < OW + 0.3) ripple(R, V(p.x, p.y + 1.1, R.zo), 2);
      seen.set(p, p.z);
    }
    if (!R.mat) return;
    R.vt += dt;
    const u = R.mat.uniforms;
    u.uT.value = R.vt; u.uK.value = 1;
    u.uIn.value = 1; // (drawn as thick as the trial's is from inside, from either side: a doorway's width of it is little to see)
    const fg = G.scene && G.scene.fog; if (fg) { u.uFogC.value.copy(fg.color); u.uFogD.value = fg.isFogExp2 ? fg.density : 0; }
  }
  // every frame of play (game.js update)
  AR.tick = function (dt) {
    { const w = G.world, P = PL(); if (w && w.arrival && P) { holdOut(w.arrival, P); w.arrival.z0 = P.pos.z; } } // (where the next frame's movement starts: passes)
    const R = room(); if (!R) return;
    const g = GM(), P = PL(), run = g.run; if (!run) return;
    // the clock held: the area counts from the first step out (the speed bonus, the guide's notes: game.js areaStartT; the frenzy and the anomalies look at AR.holding)
    if (!run.arrGo) g.areaStartT = g.time;
    if (!P.dead && !run.arrOut) {
      if (!AR.inside(P.pos)) stepOut(false);
      else {
        if (!greeted && run.arrHi !== 1) { greeted = true; run.arrHi = 1; setTimeout(() => { if (AR.mine()) G.ui.toastSmall('🛗 昇降機の間 — ここにいる間は、敵に見つからない'); }, 1800); }
        // a step from the doorway: what lies past it
        if (!warned && P.pos.z < R.zF + 1.0) { warned = true; G.ui.toastSmall('⚔️ ここから先は、敵に見つかる'); }
      }
    }
    if (AR.mine()) scrub(P);
    tickVeil(R, P, dt);
  };
  // what a foe or the place might have left on a sheltered player in spite of everything (a cloud drifting in, the sky's element, a pull
  // begun the frame it came in): gone at once
  function scrub(P) {
    const st = P.st;
    for (const k of ['burn', 'poison', 'slow', 'shock', 'shellSlow']) if (st[k] > 0) st[k] = 0;
    if (P.elFrozen > 0) { if (G.Elem && G.Elem.thawPlayer) G.Elem.thawPlayer(true); P.elFrozen = 0; }
    P.elBrittle = 0; if (P.au) P.au = null;
    P.pullT = 0; P.dragT = 0; P.joltT = 0; if (P.liftVy != null) P.liftVy = null; P.liftLock = false;
  }
  // the room built again (a new run, the area started over): its notes may come again
  AR.reset = function () { warned = false; greeted = false; };

  // ---------------- no fighting in the room ----------------
  // The inputs of an attack are held back for the frame (game.js update wraps the frame in mask / unmask): the fire and aim buttons, the
  // skills and the ultimate, the throwable's key. Moving, the bag, the items, the map and the menus are left as they are.
  const ATK = ['skill1', 'skill2', 'skill3', 'skill4', 'skill5', 'grenade'];
  AR.mask = function () {
    if (!AR.noFight()) return null;
    const I = G.input, B = G.BIND, codes = new Set(ATK.flatMap((a) => B[a] || []));
    let tried = !!(I.mpressed[0] || I.mpressed[2]);
    const saved = { m0: I.mouse[0], m2: I.mouse[2], keys: {} };
    I.mouse[0] = false; I.mouse[2] = false; I.mpressed[0] = false; I.mpressed[2] = false;
    for (const c of codes) {
      if (I.pressed[c]) { tried = true; delete I.pressed[c]; }
      if (I.keys[c]) { saved.keys[c] = true; I.keys[c] = false; }
    }
    if (tried && performance.now() > refuseT) { refuseT = performance.now() + 1800; G.ui.toastSmall('🛗 昇降機の間では、武器を構えられない'); }
    return saved;
  };
  AR.unmask = function (saved) {
    if (!saved) return;
    const I = G.input;
    if (saved.m0) I.mouse[0] = true;
    if (saved.m2) I.mouse[2] = true;
    for (const c in saved.keys) if (I.keys[c] === false) I.keys[c] = true;
  };
})();
