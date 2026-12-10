'use strict';
// The lift chamber (昇降機の間): the first area of a run is come into inside a stone room dug behind the gate you came in by, outside
// the area (the area keeps all of its ground). Until a player has
// once stepped out over its threshold that player is out of the fight: nothing hurts it or puts a status on it, no foe sees it or goes
// for it, and it cannot fight (its weapon is held low; guns, blades, skills, the ultimate and throwables are held back). Stepping out is
// one way: from then on that player is in the area like anywhere else, back inside or not. The area's own clock (the speed bonus, the
// frenzy, the anomalies) starts when the first player steps out.
// The doorway holds a veil of the same kind as the shrine's (shrine.js, the trial's veil): amber smoke, seen through. It is passed from
// inside out, always - whoever's body is not wholly outside it walks through, wherever they were put or however they got there, so
// nobody is ever shut in - and never from outside in: a player wholly outside it, and every foe, meets it as a wall. Shots, throws and
// sight stop on it both ways, as on the trial's.
// The protection is a state of the player (GM.run.arrOut not set, standing inside), never the walls: the walls only show the place.
// Held in: while something of this page's player is still to be done in the room (AR.holds: the first boon still to be chosen, meta.js),
// the veil is shut from inside too - drawn as dense ash-grey smoke, met as a wall, a line said where it is touched - and opens (a breath, rings
// across it, its colour back) the moment nothing holds the player any more. Each page holds only its own player.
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
  // what keeps this page's player in the room until it is done: { on: () => still to do, say: the line shown at the veil, touch: () => the
  // veil touched (what is to be done brought up again) }. Never once the player has stepped out
  AR.holds = [];
  AR.held = function () {
    const g = GM(); if (!room() || !g.run || g.run.arrOut) return null;
    for (const h of AR.holds) if (h.on()) return h;
    return null;
  };

  // ---------------- the room ----------------
  // Dug into the wall behind the gate you came in by, outside the area: the gate's opening is its doorway, the veil hangs in it, and
  // nothing of the area is taken by it. The world's maker leaves the wall open there (levelgen.js perimeter, field_castle.js: AR.plan,
  // asked while the world is made - AR.gen); the room itself is built here, after. Where no wall stands behind the gate (the sky's open
  // edge) it is built all the same, a closed house of stone standing out over the drop on a pier of its own.
  //   z: the gate's back (the wall's inner face) at D; the veil from D - VD to D; the front wall D .. D + WT, open across the gate's
  //   width; the inside to zB; the back wall zB .. zB + WT. x: the inside cx +- HX, the side walls out to cx +- (HX + WT)
  const GW = 2.6, GH = 7.2; // half the gate's opening and its height (levelgen.js gateFrame: the piers' inner faces, the corbels' and the lintel's foot)
  const HX = 3.3, WT = 0.6, L = 6.4, HR = 7.2, RT = 0.6, FL = 0.4, VD = 0.6; // half the inside's width, the walls, the inside's depth, its height, the roof, the floor's slab, the veil's depth
  const VH = 7.6; // (the veil's sheet: as high as the arch's crown; what of it stands above the opening is hidden in the frame's stones)
  // the run's first area, a fight, of a run that counts (not the training)
  // (window.ABYSS_NOARR: the room left out - the tests of other things set it on every page, tests/coop/cdp.js, so that their first area
  // is as it was; the room's own tests take it away)
  AR.wanted = (n, kind) => { const g = GM(); return !window.ABYSS_NOARR && n === 1 && kind === 'combat' && !!g.run && !g.run.lobby && !g.tutorial && !(G.Tutorial && G.Tutorial.active); };
  // set by game.js enterArea while the world of an area that is to have the room is made
  AR.gen = false;
  // where the room will stand behind the gate at (cx, D), its floor at fy: what the world's maker must leave open (the box the room's
  // walls, floor and roof fill, x0..x1, y0..y1, z0..z1). Asked once a world (w.arrCove)
  AR.plan = function (w, cx, D, fy) {
    if (w.arrCove) return w.arrCove;
    return (w.arrCove = { cx, D, fy, x0: cx - HX - WT, x1: cx + HX + WT, y0: fy - FL, y1: fy + HR + RT, z0: D - 0.1, z1: D + WT + L + WT });
  };
  // a box less the room's: the pieces of it round the hole ([x0, y0, z0, x1, y1, z1] each), for what a field builds there itself
  AR.cut = function (b, h) {
    const [x0, y0, z0, x1, y1, z1] = b;
    if (!h || h.x0 >= x1 || h.x1 <= x0 || h.y0 >= y1 || h.y1 <= y0 || h.z0 >= z1 || h.z1 <= z0) return [b];
    const out = [], X0 = Math.max(x0, h.x0), X1 = Math.min(x1, h.x1), Y0 = Math.max(y0, h.y0), Y1 = Math.min(y1, h.y1);
    if (y0 < Y0) out.push([x0, y0, z0, x1, Y0, z1]);
    if (Y1 < y1) out.push([x0, Y1, z0, x1, y1, z1]);
    if (x0 < X0) out.push([x0, Y0, z0, X0, Y1, z1]);
    if (X1 < x1) out.push([X1, Y0, z0, x1, Y1, z1]);
    if (z0 < h.z0) out.push([X0, Y0, z0, X1, Y1, h.z0]);
    if (h.z1 < z1) out.push([X0, Y0, h.z1, X1, Y1, z1]);
    return out.filter((q) => q[3] - q[0] > 0.001 && q[4] - q[1] > 0.001 && q[5] - q[2] > 0.001);
  };
  // what stands in the room's inside but the room's own (none, when the world's maker has left it open): for the tests
  AR.foreign = function (w, R) {
    R = R || (w && w.arrival); if (!R) return [];
    return w.query(R.cx - HX + 0.02, R.fy + 0.2, R.zF + 0.02, R.cx + HX - 0.02, R.fy + HR - 0.02, R.zB - 0.02).filter((c) => c.tag !== 'arrival'); // (an unseen box too: none may stand in it)
  };
  // built into the world of the first area (game.js enterArea, before the world is laid out for drawing). The same on every page of a
  // shared game (nothing random, nothing of this page's own: the veil's box is the same on every page, passed by each page's own player)
  AR.build = function (w, n, kind) {
    if (!w || !AR.wanted(n, kind) || !w.spawn) return null;
    const C = w.arrCove;
    if (!C) { w.arrivalNone = true; console.warn('arrival: no place left for the lift chamber in', w.field || w.biome); return null; }
    const s = w.spawn, cx = C.cx, fy = C.fy, D = C.D;
    const zo = D - VD, zF = D, zi = D + WT, zB = zi + L, xa = cx - HX - WT, xb = cx + HX + WT, zE = zB + WT, top = fy + HR;
    const tag = 'arrival', cols = [];
    const solid = (mk, x0, y0, z0, x1, y1, z1, o) => { const c = w.solid(mk, x0, y0, z0, x1, y1, z1, Object.assign({ tag }, o)); if (c) { c.noFire = true; cols.push(c); } return c; };
    const vis = (mk, x0, y0, z0, x1, y1, z1, o) => w.visual(mk, x0, y0, z0, x1, y1, z1, Object.assign({ uv: 1 }, o));
    // ---- the shell: every side closed by what stops you (the gate's piers, corbels and lintel close the front round the doorway)
    // the floor: flagstones from under the veil back to the back wall
    solid('cobble', xa, fy - FL, zo, xb, fy + 0.03, zE, { uv: 2, grad: false });
    // the front wall either side of the opening, the side walls, the back wall
    solid('block', xa, fy - FL, D, cx - GW, top, zi, { uv: 2.5 }); solid('block', cx + GW, fy - FL, D, xb, top, zi, { uv: 2.5 });
    solid('block', xa, fy - FL, zi, cx - HX, top, zB, { uv: 2.5 }); solid('block', cx + HX, fy - FL, zi, xb, top, zB, { uv: 2.5 });
    solid('block', xa, fy - FL, zB, xb, top, zE, { uv: 2.5 });
    // the roof (from the lintel's back: no slit between them), nothing to walk on for the foes' ways
    const roof = solid('block', xa, top, D - 0.1, xb, top + RT, zE, { uv: 3 });
    if (roof) roof.navIgnore = true;
    // ---- dressing (drawn only)
    // the threshold stone under the veil; a plinth course round the inside; a string course; a cornice under the ceiling
    vis('trim', cx - GW, fy + 0.03, zo, cx + GW, fy + 0.07, zi);
    vis('trim', cx - HX, fy, zi, cx - HX + 0.14, fy + 0.4, zB); vis('trim', cx + HX - 0.14, fy, zi, cx + HX, fy + 0.4, zB);
    vis('trim', cx - HX, fy, zB - 0.14, cx + HX, fy + 0.4, zB);
    vis('trim', cx - HX, fy, zi, cx - GW - 0.2, fy + 0.4, zi + 0.14); vis('trim', cx + GW + 0.2, fy, zi, cx + HX, fy + 0.4, zi + 0.14);
    for (const y of [3.6, HR - 0.32]) {
      const d = y > 4 ? 0.22 : 0.1, h = y > 4 ? 0.32 : 0.2;
      vis('trim', cx - HX, fy + y, zi, cx - HX + d, fy + y + h, zB); vis('trim', cx + HX - d, fy + y, zi, cx + HX, fy + y + h, zB);
      vis('trim', cx - HX, fy + y, zB - d, cx + HX, fy + y + h, zB);
      vis('trim', cx - HX, fy + y, zi, cx - GW, fy + y + h, zi + d); vis('trim', cx + GW, fy + y, zi, cx + HX, fy + y + h, zi + d);
    }
    // the opening's back: dressed jambs and a lintel, seen from inside
    for (const sx of [-1, 1]) vis('trim', Math.min(cx + sx * GW, cx + sx * (GW + 0.3)), fy, zi, Math.max(cx + sx * GW, cx + sx * (GW + 0.3)), top, zi + 0.08);
    // beams across the ceiling
    for (let z = zi + 1.1; z < zB - 0.5; z += 2.1) vis('woodDark', cx - HX, top - 0.38, z - 0.16, cx + HX, top, z + 0.16, { uv: 1.5 });
    // ---- the lift that brought you down: its platform against the back wall, its guides up the wall, its chains to the sheave under the
    // ceiling, the shaft it came down closed over with timber
    const pz0 = zB - 3.7, pz1 = zB - 0.12, px = 1.9;
    solid('woodDark', cx - px, fy + 0.03, pz0, cx + px, fy + 0.16, pz1, { uv: 1.2 }); // (a step's height: walked onto)
    vis('iron', cx - px - 0.04, fy + 0.03, pz0 - 0.04, cx + px + 0.04, fy + 0.19, pz0 + 0.08, { grad: false });
    vis('iron', cx - px - 0.04, fy + 0.03, pz0, cx - px + 0.08, fy + 0.19, pz1, { grad: false }); vis('iron', cx + px - 0.08, fy + 0.03, pz0, cx + px + 0.04, fy + 0.19, pz1, { grad: false });
    for (let z = pz0 + 0.6; z < pz1 - 0.3; z += 0.8) vis('iron', cx - px, fy + 0.16, z - 0.03, cx + px, fy + 0.18, z + 0.03, { grad: false });
    for (const sx of [-1, 1]) {
      const gx = cx + sx * (px + 0.25);
      vis('iron', gx - 0.09, fy, zB - 0.16, gx + 0.09, top, zB, { grad: false });
      vis('iron', gx - 0.03, fy, zB - 0.3, gx + 0.03, top, zB - 0.16, { grad: false });
      // (the platform's posts at its back corners, a rail over them; the chains from its corners up to the sheave)
      vis('woodDark', cx + sx * px - (sx > 0 ? 0.16 : 0), fy + 0.16, pz1 - 0.32, cx + sx * px + (sx < 0 ? 0.16 : 0), fy + 1.15, pz1 - 0.16, { uv: 1 });
      if (G.Props && G.Props.chain) G.Props.chain(w, cx + sx * (px - 0.25), fy + 1.15, pz1 - 0.6, HR - 2.6);
    }
    vis('woodDark', cx - px, fy + 1.05, pz1 - 0.32, cx + px, fy + 1.15, pz1 - 0.16, { uv: 1 });
    // the headframe: two beams across under the ceiling, the sheave between them
    const hz = pz1 - 0.6;
    for (const dz of [-0.55, 0.35]) vis('woodDark', cx - HX, top - 1.55, hz + dz, cx + HX, top - 1.25, hz + dz + 0.2, { uv: 1.5 });
    if (w.batch && w.batch.geo) {
      const sheave = new THREE.CylinderGeometry(0.62, 0.62, 0.14, 18), m = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
      for (const sx of [-1, 1]) w.batch.geo('iron', sheave, m.clone().setPosition(cx + sx * (px - 0.25), top - 1.4, hz), { tint: [0.55, 0.5, 0.46] });
      const axle = new THREE.CylinderGeometry(0.07, 0.07, 2 * px, 8);
      w.batch.geo('iron', axle, m.clone().setPosition(cx, top - 1.4, hz), { tint: [0.45, 0.42, 0.4] });
    }
    // the shaft over the platform, boarded over
    for (let x = cx - px; x < cx + px - 0.05; x += 0.42) vis('woodDark', x + 0.02, top - 0.1, pz0 + 0.2, x + 0.4, top - 0.02, pz1 - 0.1, { uv: 1 });
    // light: a brand on each side wall
    const zm = zi + L * 0.42;
    if (G.Props && G.Props.torch) { G.Props.torch(w, cx - HX, fy + 2.4, zm, 'px'); G.Props.torch(w, cx + HX, fy + 2.4, zm, 'nx'); }
    // ---- the outside: a cornice round the roof's edge (seen over a low wall); a pier under it where there is no ground (the void)
    vis('trim', xa - 0.1, top + RT, D - 0.1, xb + 0.1, top + RT + 0.25, zE + 0.1, { uv: 1.5 });
    if (w.mats && w.mats.biome && (w.mats.biome.outdoor === 'sky' || w.noGround)) vis('block', xa + 0.3, fy - 40, D + 0.2, xb - 0.3, fy - FL, zE - 0.3, { uv: 4 });
    // ---- the veil in the gate's opening: its box the doorway's depth at the back of the gate (alive from the start: the foes' ways never
    // come in), passed by this page's player while its body is not wholly outside it (world.js query: w.arrPass, asked as the player moves)
    const veil = w.addCollider(cx - GW, fy - 0.3, zo, cx + GW, fy + GH, zF, { surf: 'veil', noGrapple: true, tag });
    veil.arrVeil = true; veil.noFire = true;
    const R = { cx, fy, hx: HX, zF, zo, zi, zB, veil, mesh: null, mat: null, vt: 0, rip: 0, cols, world: w };
    // its sheet: the shrine's veil, drawn on the doorway's outer face (its own copy of the look: its own rings)
    const SH = G.Shrine;
    if (SH && SH.veilMat && SH.veilGeo) w.deferred.push((grp) => {
      const pts = []; for (let x = cx - GW; x <= cx + GW + 1e-6; x += 0.4) pts.push({ x, z: zo + 0.04, f: fy });
      const mat = SH.veilMat().clone(), u = mat.uniforms;
      u.uRip.value = []; for (let i = 0; i < 8; i++) u.uRip.value.push(new THREE.Vector4(0, -999, 0, -99));
      u.uFogC.value = u.uFogC.value.clone(); u.uH.value = VH; u.uK.value = 1;
      const m = new THREE.Mesh(SH.veilGeo([{ pts }], VH), mat); m.renderOrder = 9;
      grp.add(m); R.mesh = m; R.mat = mat;
    });
    // the spawn: on the lift's platform, facing the doorway
    s.x = cx; s.z = (pz0 + pz1) / 2; s.y = fy + 0.16; s.yaw = 0;
    R.out = { x: cx, y: fy, z: zo - 0.9 }; // (just outside the gate: where a run taken up again comes in)
    // the way out of the gate: ground under it and room for a body (a field that stood something there is said, not mended)
    {
      let ok = !blocked(w, cx - 1.2, fy + 0.35, D - 3.2, cx + 1.2, fy + 2.0, D - 0.05, fy); // (from the threshold out past the gate's frame)
      for (const x of [cx - 1, cx, cx + 1]) for (let z = zo - 0.4; z >= zo - 2.5; z -= 0.7) { const f = w.floorBelow(x, fy + 0.6, z); if (f < fy - 0.35 || f > fy + 0.45) ok = false; }
      if (!ok) console.warn('arrival: the way out of the gate is not clear in', w.field || w.biome);
      const fr = AR.foreign(w, R);
      if (fr.length) console.warn('arrival: something of the field stands in the lift chamber in', w.field || w.biome, fr.map((c) => c.mk || c.surf).join(','));
    }
    // the foes' ways: worked out again about the gate (the veil closes it to them); what they reach is counted from just outside it
    if (w.nf) {
      if ((w.L || 1) === 1 && w.navPatch) w.navPatch(cx - GW - 2, zo - 2, cx + GW + 2, Math.min(w.D, zE));
      else { w.buildNav(); w._vn = null; }
      const si = w.navIdx(R.out.x, R.out.z, fy);
      if (si >= 0 && w.reach) w.reachMask = w.reach(si);
    }
    w.arrival = R;
    w.arrPass = () => { const P = PL(); return !P || (passes(R, P) && !AR.held()); };
    AR.reset();
    // a run that has stepped out already (a run taken up again, the host gone and the run gone on alone): in at the gate, outside
    const run = GM().run;
    if (run && run.arrOut) { s.x = R.out.x; s.z = R.out.z; s.y = fy; }
    return R;
  };
  // how far the bounds of the area let a body at (x, y) go south: the area's edge, or in the room's footprint under its roof, the room's
  // back (its walls are what stop you there; player.js keeps everyone else within the area as ever)
  AR.zMax = function (w, x, y) {
    const R = w && w.arrival;
    return R && R.world === w && Math.abs(x - R.cx) < HX + WT && y > R.fy - 1.5 && y < R.fy + HR ? R.zB + WT : w.D;
  };
  // a run taken up again before its player stepped out (the mid-area save): back in the room, wherever it was kept (a save of the old
  // room, that stood in the area, kept it out in the area)
  AR.settle = function (P) {
    const R = room(), g = GM(), w = G.world; if (!R || !P || !g.run || g.run.arrOut || AR.inside(P.pos)) return;
    P.pos.set(w.spawn.x, w.spawn.y, w.spawn.z); P.vel.set(0, 0, 0); P.yaw = 0;
  };
  AR.HX = HX; AR.HR = HR; AR.GW = GW; AR.GH = GH;
  // what stands in the box (x0..x1, y0..y1, z0..z1) above a floor at fy: anything but the floor itself (a terrain's column only where its
  // drawn surface rises above the floor)
  function blocked(w, x0, y0, z0, x1, y1, z1, fy) {
    for (const c of w.query(x0, y0, z0, x1, y1, z1)) {
      if (c.skyCap || (c.ghost && c.navIgnore) || c.arrVeil) continue;
      if (c.tg) { const t = w.tTop(c, (Math.max(x0, c.x0) + Math.min(x1, c.x1)) / 2, (Math.max(z0, c.z0) + Math.min(z1, c.z1)) / 2); if (t <= fy + 0.12) continue; }
      if (c.y1 <= fy + 0.08) continue;
      return true;
    }
    return false;
  }

  // ---------------- the state ----------------
  const room = () => { const w = G.world, g = GM(); return w && w.arrival && w.arrival.world === w && g.area === 1 && g.stage === 'combat' ? w.arrival : null; };
  AR.room = room;
  // inside the room (a position): from the veil's outer face back to the back wall, between the side walls, under the roof
  AR.inside = function (p) {
    const R = room(); if (!R || !p) return false;
    return p.x > R.cx - R.hx - 0.05 && p.x < R.cx + R.hx + 0.05 && p.z > R.zo && p.z < R.zB + 0.05 && p.y > R.fy - 1.5 && p.y < R.fy + HR + 0.3;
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
    if (Math.abs(P.pos.x - R.cx) > GW + P.hw || P.pos.y > R.fy + GH) return;
    P.pos.z = R.zo; if (P.vel.z > 0) P.vel.z = 0;
  }
  // a ring spread on the sheet at p (the newest takes the oldest's place; two at one spot within a moment are one)
  function ripple(R, p, k) {
    if (!R.mat) return false;
    const Rp = R.mat.uniforms.uRip.value, now = R.vt;
    for (const r of Rp) if (now - r.w < 0.07 && (r.x - p.x) ** 2 + (r.y - p.y) ** 2 + (r.z - p.z) ** 2 < 0.25) return false;
    Rp[R.rip % 8].set(Math.max(R.cx - GW, Math.min(R.cx + GW, p.x)), p.y, R.zo + 0.04, now - (k === 2 ? 0.12 : 0)); R.rip++;
    return true;
  }
  // p on the veil, on either face (a shot or a throw stopped on it: its ring instead of a hole or sparks, shrine.js wrapFx; not the dust
  // of a step on the floor under it)
  AR.onVeil = function (p) {
    const R = room(); if (!R || !p) return false;
    return Math.abs(p.x - R.cx) < GW + 0.05 && p.y > R.fy + 0.12 && p.y < R.fy + GH + 0.05 && ((p.z > R.zo - 0.3 && p.z < R.zo + 0.15) || Math.abs(p.z - R.zF) < 0.12);
  };
  function hitVeil(p) { const R = room(); if (R && ripple(R, p) && G.sfx.ordeal) G.sfx.ordeal('veilHit', p); }
  let hooked = false;
  function tickVeil(R, P, dt) {
    if (!hooked && G.Shrine && G.Shrine.hitters && G.Shrine.wrapFx) { hooked = true; G.Shrine.hitters.push((p) => (AR.onVeil(p) ? (hitVeil(p), true) : false)); }
    if (G.Shrine && G.Shrine.wrapFx) G.Shrine.wrapFx();
    // (walked out through it: a ring where they went, a breath of it heard; the others' the same, seen here)
    const was = R._pz;
    if (was !== undefined && was > R.zo && P.pos.z <= R.zo && Math.abs(P.pos.x - R.cx) < GW + 0.3 && !P.dead) {
      if (ripple(R, V(P.pos.x, P.pos.y + 1.1, R.zo), 2) && G.sfx.ordeal) G.sfx.ordeal('veilPass', P.pos);
    }
    R._pz = P.pos.z;
    const seen = R._oz || (R._oz = new WeakMap());
    for (const p of (G.Shrine && G.Shrine.others ? G.Shrine.others() : [])) {
      const z0 = seen.get(p); if (z0 !== undefined && z0 > R.zo && p.z <= R.zo && Math.abs(p.x - R.cx) < GW + 0.3) ripple(R, V(p.x, p.y + 1.1, R.zo), 2);
      seen.set(p, p.z);
    }
    if (!R.mat) return;
    R.vt += dt;
    const u = R.mat.uniforms;
    u.uT.value = R.vt; u.uK.value = 1;
    u.uIn.value = 1; // (drawn as thick as the trial's is from inside, from either side: a doorway's width of it is little to see)
    shutLook(R, P, dt); // (and thicker still, darker, while it is shut: held in)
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
      const hold = AR.held();
      // (held in and yet found out of the room - nothing that moves the player takes it through the shut veil, but should anything do so:
      // back just inside the doorway, never out into the fight without what was to be done)
      if (!AR.inside(P.pos)) { if (hold) keepIn(R, P); else stepOut(false); }
      else {
        if (!greeted && run.arrHi !== 1) { greeted = true; run.arrHi = 1; setTimeout(() => { if (AR.mine()) G.ui.toastSmall('🛗 昇降機の間 — ここにいる間は、敵に見つからない'); }, 1800); }
        if (hold) touchVeil(R, P, hold);
        // a step from the doorway: what lies past it
        else if (!warned && P.pos.z < R.zF + 1.0) { warned = true; G.ui.toastSmall('⚔️ ここから先は、敵に見つかる'); }
      }
    }
    if (AR.mine()) scrub(P);
    tickVeil(R, P, dt);
  };
  // ---------------- held in ----------------
  // the shut veil touched from inside (the body at its inner face, in the doorway's width): a ring where it was met and its dull sound, the
  // line once a touch (again only after stepping back from it, and not within a few seconds), what is to be done brought up again
  let sayT = 0, said = false;
  function touchVeil(R, P, hold) {
    const at = Math.abs(P.pos.x - R.cx) < GW + 0.3 && P.pos.z - P.hw < R.zF + 0.15;
    if (!at) { if (P.pos.z - P.hw > R.zF + 0.7) said = false; return; }
    const now = performance.now();
    if (now > (R.bumpT || 0)) {
      R.bumpT = now + 650;
      const p = V(P.pos.x, P.pos.y + 1.1, R.zF);
      if (ripple(R, p) && G.sfx.ordeal) G.sfx.ordeal('veilHit', p);
    }
    if (!said && now > sayT) { said = true; sayT = now + 3500; G.ui.toastSmall(hold.say); }
    if (hold.touch) hold.touch();
  }
  function keepIn(R, P) {
    P.pos.set(R.cx + Math.max(-(GW - 0.6), Math.min(GW - 0.6, P.pos.x - R.cx)), R.fy + 0.05, R.zF + P.hw + 0.6); P.vel.set(0, 0, 0);
    if (P.grapple && P.grapple.state !== 'none' && P.detachGrapple) P.detachGrapple(false);
  }
  // the veil's look, shut (k 1) or open (0): ash-grey, dense smoke; eased between, the opening seen and heard once
  const tone = (c) => (G.fx && G.fx.tone ? G.fx.tone(c) : new THREE.Color(c));
  function shutLook(R, P, dt) {
    const u = R.mat.uniforms, want = AR.held() ? 1 : 0;
    if (!R.c1) {
      R.c1 = u.uC1.value.clone(); R.c2 = u.uC2.value.clone(); R.k1 = tone(0x24221f); R.k2 = tone(0x8c867c); // (ash: cold against the room's warm stone and the open veil's amber)
      u.uC1.value = R.c1.clone(); u.uC2.value = R.c2.clone();
      R.shut = want; R.wantWas = want; // (as it is when first drawn: nothing seen to change)
    }
    if (R.wantWas === 1 && want === 0 && R.shut > 0.5) opened(R, P);
    R.wantWas = want;
    R.shut = want ? Math.min(1, R.shut + dt * 3) : Math.max(0, R.shut - dt * 1.4);
    const k = R.shut * R.shut * (3 - 2 * R.shut);
    u.uC1.value.copy(R.c1).lerp(R.k1, k); u.uC2.value.copy(R.c2).lerp(R.k2, k);
    u.uIn.value = 1 + 3.2 * k; // (dense: the area behind it hardly seen)
  }
  function opened(R, P) {
    for (let i = 0; i < 5; i++) ripple(R, V(R.cx + (i - 2) * GW * 0.42, R.fy + 1.2 + (i % 2) * 1.4, R.zo), 2);
    if (G.sfx.ordeal) G.sfx.ordeal('veilPass', P ? P.pos : null);
  }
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
  AR.reset = function () { warned = false; greeted = false; said = false; sayT = 0; };

  // ---------------- no fighting in the room ----------------
  // The inputs of an attack are held back for the frame (game.js update wraps the frame in mask / unmask): the fire and aim buttons, the
  // skills and the ultimate, the throwable's key. Moving, the bag, the items, the map and the menus are left as they are.
  const ATK = ['skill1', 'skill2', 'skill3', 'skill4', 'skill5', 'grenade'];
  // (their keys, made again only when the binding is (input.js applyBinds gives each action a new array): no Set built every frame)
  let atkCodes = null; const atkSrc = [];
  const atkKeys = (B) => {
    if (atkCodes && ATK.every((a, i) => B[a] === atkSrc[i])) return atkCodes;
    ATK.forEach((a, i) => { atkSrc[i] = B[a]; });
    return (atkCodes = new Set(ATK.flatMap((a) => B[a] || [])));
  };
  AR.mask = function () {
    if (!AR.noFight()) return null;
    const I = G.input, codes = atkKeys(G.BIND);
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
