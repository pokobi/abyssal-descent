'use strict';
// The hands at rest, and the weapon looked over in them (first person). Three things:
//   - the look (G.BIND inspect, Y): the weapon in hand is turned over and tried, each kind of gun and of hand weapon in its own way
//     (gunlook_guns.js, gunlook_arms.js: the tables of the motions). A mythic's look is its own (mythic_stage.js POSE); the arms here
//     hold it through it;
//   - on the move the same key gives a hand weapon one turn in the hand (GL.turns, gunlook_arms.js), each in its own way; at a run too;
//   - the small doings of idle hands (rests): after a while of nothing - no shot, no step, no look round, no blow taken, no foe near -
//     one short motion, never the same twice running;
//   - the breath (GL.breath): the weapon rises as you breathe in and sinks as you breathe out, its muzzle a little behind the hands,
//     slower and further the heavier it is, quicker for a while after a run.
// It is a picture only: no round leaves the magazine or comes into it, nothing of a reload is told to anyone, the point of aim and the
// way a shot goes are as they were. Whatever the hands are wanted for cuts it at once (why): the shot goes off in that same frame, and
// the weapon is back in its place over CUT_T s.
//
// A motion (spec) is a function of the gun's own measures (anchors) giving
//   { dur, pv, gun: [gun keys], L: [hand keys], R: [hand keys], parts: { name: [[t, v, ease]] }, hits: [[t, how, strength]], snd: [...] }
//   gun keys: [t, [x, y, z], [yaw, pitch, roll], ease] - where the point pv of the gun is held in the view (the eye at the origin, -z
//     ahead) and how it is turned: yaw + the muzzle to the left, pitch + the muzzle up, roll + its top to the left. [t]: as it is
//     carried. The way between them goes through a spring as heavy as the gun, so it swings and settles, and is laid over the gun's
//     carried place: the bob of a step and the sway after the mouse go on through it.
//   hand keys: { t, grip: true } - where it holds the gun; { t, at, d, n, f, pt, on, e, arc } - a point of the hand (pt: 'palm',
//     'tip', 'pinch' or a point of the hand's own space) on a point of the gun (at), the fingers along d, the palm looking along n (all
//     in the gun's space, as it is seen: the left hand is mirrored here, not in the tables), its fingers f; on: a part it goes with
//     ('mag', 'bolt', 'knob': a bolt turned under it, 'drum', 'string', 'barrels'), or 'view' (at, d and n in the view's space); arc: how far out of the straight it
//     goes on its way there. What is left out is as in the key before. No L or R: that hand stays on the gun.
//   parts: how far a part of the gun is worked (PART below). hits: the gun knocked ('dn', 'up', 'bk', 'fw', 'tw'). snd: [t, kind, vol, rate].
// The arms are castanim.js's (from the shoulder over the elbow to the glove): they take the place of the gun's own two hands while a
// motion is on, so a gun turned over does not swing its forearms round with it.
(function () {
  const GL = (G.GunLook = { guns: {}, arms: {}, restG: {}, restM: {} });
  const V3 = THREE.Vector3, QT = THREE.Quaternion;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const CUT_T = 0.12, CUT_FIRE = 0.08;
  // how heavy each kind of gun is in the hands (1: a rifle): its breath, its spring
  const WT = { pistol: 0.5, revolver: 0.7, smg: 0.7, nail: 0.85, rifle: 1, burst: 1, crossbow: 1, shotgun: 1.1, dmr: 1.1, harpoon: 1.2, tesla: 1.2, autoshotgun: 1.3, sniper: 1.35, flame: 1.4, gl: 1.4, carbine: 1.15, rail: 1.5, rocket: 1.8, lmg: 1.8, minigun: 2.4 };
  const WTM = { fists: 0.4, knife: 0.4, twin: 0.45, blade: 0.8, rapier: 0.6, axe: 1.3, hammer: 1.8, spear: 1.1, scythe: 1.4, shield: 1.6 };
  GL.wtOf = (def) => WT[(def.base || def).arch || def.arch] || 1;
  GL.WTM = WTM;
  // where a gun is carried (weapons.js hipPos): the tables' places are measured from it
  const HIP = new V3(0.15, -0.15, -0.46);

  // ------------------------------------------------ the breath
  // One breath: in over IN of it, held a moment, out quicker at first and dying away, then still. The turn of the muzzle runs LAG of a
  // breath behind the rise of the hands (the arm carries the weapon up, its weight follows)
  const IN = 0.4, HOLD = 0.46, OUT = 0.88, LAG = 0.09;
  const wave = (u) => { u -= Math.floor(u); return u < IN ? smooth(0, IN, u) : u < HOLD ? 1 : u < OUT ? 1 - (1 - Math.pow(1 - (u - HOLD) / (OUT - HOLD), 2.2)) : 0; };
  const br = (GL.br = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, u: 0, ex: 0, wt: 1 });
  // each frame, from weapons.js and melee.js: the breath's offsets (m, rad) for a weapon of weight wt. ads 0-1: aiming, the rise of the
  // hands is no more than it was with any gun, and nothing turns (the sights stay on their point)
  GL.breath = function (dt, wt, ads) {
    const P = G.player;
    br.ex = clamp(br.ex + (P && P.sprinting ? dt / 5 : -dt / 7), 0, 1);
    br.wt += (wt - br.wt) * Math.min(1, dt * 6);
    br.u += dt / ((3.3 + 0.55 * br.wt) * (1 - 0.42 * br.ex)); if (br.u > 1e4) br.u -= 1e4;
    const b = wave(br.u) - 0.42, l = wave(br.u - LAG) - 0.42, k = (0.0016 + 0.0014 * br.wt) * (1 + 0.7 * br.ex), t = G.game.time, a = ads || 0;
    const s1 = Math.sin(t * 0.47 + 0.6), s2 = Math.sin(t * 0.31 + 2.1);
    br.y = b * 2 * (k + (0.0017 - k) * a);
    br.x = (s1 * 0.0011 * br.wt) * (1 - a); br.z = -b * 0.0025 * br.wt * (1 - a);
    br.rx = (l * 0.011 * (0.5 + 0.5 * br.wt) + s2 * 0.002) * (1 - a); br.ry = s1 * 0.0035 * (1 - a); br.rz = (l * 0.006 + s2 * 0.004) * br.wt * (1 - a);
    return br;
  };

  // ------------------------------------------------ when the hands are free
  // what the hands are wanted for now (null: nothing). melee: with a hand weapon. A look is not begun, and does not go on, while there
  // is anything
  // (run: a turn on the move goes on at a run)
  GL.why = function (melee, run) {
    const P = G.player, W = G.weapons, I = G.input, A = G.abilities, GM = G.game;
    if (!P || P.dead || !GM || GM.state !== 'playing') return 'state';
    if (I.mouse[0] || I.mpressed[0]) return 'fire';
    if (I.mouse[2] || I.mpressed[2] || (W.adsT || 0) > 0.03) return 'ads';
    if (W.switchT > 0) return 'switch';
    if (P.sprinting && !run) return 'sprint';
    if (P.sliding || P.mantle || P.pileState || P.swimming || P.liftLock || P.duelLock || P.handsLow || (P.grapple && P.grapple.state !== 'none')) return 'body';
    if ((G.ItemAnim && (G.ItemAnim.busy() || G.ItemAnim.lower > 0.02 || G.ItemAnim.tend)) || (G.GrenHold && G.GrenHold.active && G.GrenHold.active())) return 'item';
    if (W.anim && W.anim.throwT > 0 || GM.search) return 'item';
    if (G.CastAnim && G.CastAnim.busy()) return 'skill';
    if (A && ((A.flareHeld && A.flareHeld()) || (A.wheelOpen && A.wheelOpen()) || (A.breaching && A.breaching()))) return 'skill';
    if (G.avatar && G.avatar.tpK > 0.05) return 'view';
    if (G.Arrival && G.Arrival.noFight && G.Arrival.noFight()) return 'lift';
    if (G.Arena2 && G.Arena2.mending && G.Arena2.mending()) return 'item';
    if (I.frozen && I.frozen()) return 'body';
    if (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen()) return 'screen';
    if (melee) {
      if (!P.meleeMode || !W.meleeVM || !W.meleeVM()) return 'switch';
      if (W.meleePhase && W.meleePhase() !== 'idle') return 'fire';
      if (W.ms && W.ms.draw) return 'switch';
      if ((W.guarding && W.guarding()) || (W.gd && W.gd.k > 0.02)) return 'guard';
    } else {
      const w = P.weapon; if (P.meleeMode || !w) return 'switch';
      if (w.reloading) return 'reload';
      if (w.overheat > 0 || w.spin > 0.05 || w.charge > 0.02) return 'fire';
    }
    return null;
  };

  // ------------------------------------------------ the gun's measures
  // the box round a part, in the gun's own space
  const _v = new V3(), _m4 = new THREE.Matrix4(), _m5 = new THREE.Matrix4();
  function boxOf(o, inv) {
    if (!o) return null;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    o.traverse((q) => {
      if (!q.isMesh || !q.geometry || !q.geometry.attributes.position) return;
      const p = q.geometry.attributes.position; _m5.multiplyMatrices(inv, q.matrixWorld);
      for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(_m5); lo[0] = Math.min(lo[0], _v.x); lo[1] = Math.min(lo[1], _v.y); lo[2] = Math.min(lo[2], _v.z); hi[0] = Math.max(hi[0], _v.x); hi[1] = Math.max(hi[1], _v.y); hi[2] = Math.max(hi[2], _v.z); }
    });
    return hi[0] < lo[0] ? null : { lo, hi, c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] };
  }
  // what the tables measure the gun in hand by (made once a gun): the boxes of its parts, and where its surface is met from the left,
  // the right, above and below - whatever is fitted to it is met too, so a hand laid on it lies on that
  function anchors(M, def) {
    if (M.lookA) return M.lookA;
    const g = M.group; g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), solid = [], rc = new THREE.Raycaster();
    const inHand = (o) => { for (; o && o !== g; o = o.parent) if (o === M.lHand || o === M.rHand) return true; return false; };
    g.traverse((o) => { if (o.isMesh && o.visible && o.geometry && o.geometry.attributes.position && !(o.material && o.material.transparent) && !inHand(o)) solid.push(o); });
    const from = (x, y, z, dx, dy, dz, miss) => {
      const p = new V3(x, y, z).applyMatrix4(g.matrixWorld), d = new V3(dx, dy, dz).transformDirection(g.matrixWorld);
      rc.set(p, d); rc.far = 0.6 * g.scale.x; const h = rc.intersectObjects(solid, false)[0]; if (!h) return miss;
      h.point.applyMatrix4(inv); return dx ? h.point.x : h.point.y;
    };
    const w = G.player && G.player.weapon, bolt = boxOf(M.bolt, inv);
    // (the knob of a bolt that is turned: the middle of what stands furthest out to its right)
    let knob = null;
    if (bolt && M.bolt.isMesh) {
      const p = M.bolt.geometry.attributes.position, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; _m5.multiplyMatrices(inv, M.bolt.matrixWorld);
      for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(_m5); if (_v.x > bolt.hi[0] - 0.012) for (const [j, c] of [[0, _v.x], [1, _v.y], [2, _v.z]]) { lo[j] = Math.min(lo[j], c); hi[j] = Math.max(hi[j], c); } }
      knob = [0, 1, 2].map((j) => (lo[j] + hi[j]) / 2);
    }
    return (M.lookA = {
      M, def, arch: (def.base || def).arch || def.arch, atts: (w && w.atts) || {}, mag: boxOf(M.mag, inv), bolt, knob, string: boxOf(M.string, inv),
      L: (y, z) => from(-0.35, y, z, 1, 0, 0, -0.025), R: (y, z) => from(0.35, y, z, -1, 0, 0, 0.025), T: (z, x) => from(x || 0, 0.45, z, 0, -1, 0, 0.06), B: (z, x) => from(x || 0, -0.45, z, 0, 1, 0, -0.03),
      grip: M.grip.toArray(), fore: M.fore.toArray(), muz: M.muzzle.toArray(),
    });
  }
  GL.anchors = anchors;

  // ------------------------------------------------ the parts that are worked
  // Each: (the gun's model, how far). weapons.js puts the magazine's and the bolt's place afresh each frame; what else is touched is put
  // back by unwork, before the next frame's and at the end
  const _a = new V3();
  const baseOf = (M) => M.lookB || (M.lookB = { bolt: M.bolt && { p: M.bolt.position.clone(), r: M.bolt.rotation.clone() }, mag: M.mag && { p: M.mag.position.clone(), r: M.mag.rotation.clone() }, string: M.string && { p: M.string.position.clone(), s: M.string.scale.clone() }, turn: 0 });
  // the cylinder of a revolver goes out to the left about the crane's pin, low in front of it (rad)
  const CRANE = [-0.013, -0.002];
  const PART = {
    slide: (M, v) => { M.bolt.position.z += v; },
    mag: (M, v) => { M.mag.position.add(_a.set(0, -v, 0).applyQuaternion(M.mag.quaternion)); },
    magTip: (M, v) => { M.mag.rotation.x += v; },
    magRoll: (M, v) => { M.mag.rotation.z += v; },
    lift: (M, v) => { const b = M.lookB.bolt, c = Math.cos(v), s = Math.sin(v), x = b.p.x, y = b.p.y - 0.025; M.bolt.position.x = x * c - y * s; M.bolt.position.y = 0.025 + x * s + y * c; M.bolt.rotation.z = b.r.z + v; },
    turn: (M, v) => { M.bolt.rotation.y += v; M.lookB.turn += v; },
    tipTurn: (M, v) => { M.bolt.rotation.z = M.lookB.bolt.r.z + v; if (M.lookA.arch === 'harpoon' && M.extra[0]) M.extra[0].rotation.z = v; },   // (the harpoon's head is a part of its own)
    crane: (M, v) => { const b = M.lookB.bolt, c = Math.cos(v), s = Math.sin(v), x = b.p.x - CRANE[0], y = b.p.y - CRANE[1]; M.bolt.position.x = CRANE[0] + x * c - y * s; M.bolt.position.y = CRANE[1] + x * s + y * c; M.bolt.rotation.y += v; M.lookB.turn += v; yoke(M, v); },
    barrels: (M, v) => { M.barrels.rotation.z += v; },
    brk: (M, v) => { if (G.GunWork) G.GunWork.tip(M, v); },   // (a side by side broken open: gunwork.js puts it shut afresh each frame)
    string: (M, v) => { const b = M.lookB.string, e = b.p.z - M.lookA.string.c[2] + M.lookA.string.lo[2], k = 1 + v / Math.max(0.05, M.lookA.string.hi[2] - M.lookA.string.lo[2]); M.string.scale.z = b.s.z * k; M.string.position.z = e + (b.p.z - e) * k; },
  };
  const NEED = { slide: 'bolt', lift: 'bolt', turn: 'bolt', tipTurn: 'bolt', crane: 'bolt', mag: 'mag', magTip: 'mag', magRoll: 'mag', barrels: 'barrels', brk: 'brk', string: 'string' };
  function unwork(M) {
    const b = M.lookB; if (!b) return;
    if (b.bolt) { M.bolt.position.x = b.bolt.p.x; M.bolt.position.y = b.bolt.p.y; if (M.bolt.userData.spin) { M.bolt.rotation.y -= b.turn; b.turn = 0; } else M.bolt.rotation.copy(b.bolt.r); }
    if (b.mag) M.mag.rotation.copy(b.mag.r);
    if (M.lookA && M.lookA.arch === 'harpoon' && M.extra[0]) M.extra[0].rotation.z = 0;
    if (b.string) { M.string.position.copy(b.string.p); M.string.scale.copy(b.string.s); }
    if (M.lookY) M.lookY.visible = false;
  }
  GL.PART = PART; GL.baseOf = baseOf; GL.unwork = unwork;   // (dualview.js: a gun worked with one hand)
  // (the crane the cylinder hangs on, and the rod through it: seen only while it is out)
  function yoke(M, v) {
    const PG = G.Props.PG, st = G.weapons.mats.steel;
    if (!M.lookY) {
      const y = (M.lookY = new THREE.Group()), bar = (r, l) => { const o = new THREE.Mesh(PG.cyl8, st); o.scale.set(r, l, r); o.frustumCulled = false; y.add(o); return o; };
      const rod = bar(0.0042, 0.03), pin = bar(0.0045, 0.014), arm = bar(0.0052, 1); rod.rotation.x = pin.rotation.x = Math.PI / 2; y.userData = { rod, pin, arm };
      M.group.add(y);
    }
    const d = M.lookY.userData, p = M.bolt.position, dx = p.x - CRANE[0], dy = p.y - CRANE[1], l = Math.hypot(dx, dy);
    M.lookY.visible = Math.abs(v) > 0.03;
    d.rod.position.set(p.x, p.y, -0.04); d.pin.position.set(CRANE[0], CRANE[1], -0.032);
    d.arm.position.set(p.x - dx / 2, p.y - dy / 2, -0.032); d.arm.scale.y = l; d.arm.rotation.z = Math.atan2(-dx, dy);
  }

  // ------------------------------------------------ keys made whole
  const EASE = { q: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), o: (t) => 1 - Math.pow(1 - t, 3), i: (t) => t * t * t, s: (t) => t * t * t * (t * (t * 6 - 15) + 10), l: (t) => t,
    // (under way from its first frame: a turn asked for on the move)
    w: (t) => 0.5 * t + 0.5 * (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    b: (t) => { const u = t - 1; return 1 + 2.3 * u * u * u + 1.3 * u * u; } };
  // points of the hand's own space (hand.js: the wrist at the origin, the palm to -y, the fingers to -z, the thumb to -x): the middle
  // of the palm, the tip of the first finger held out, where the thumb and the first finger meet (FING.pinch)
  const PT = { palm: [0.003, -0.024, -0.062], tip: [-0.021, -0.038, -0.165], pinch: [-0.02, -0.077, -0.099], wrist: [0, 0, 0], heel: [0.01, -0.022, -0.02] };
  GL.PT = PT;
  // shapes of the hand besides castanim.js's FING: [knuckle, middle joint, last joint, spread] of each finger; the thumb [root, first
  // joint, second joint, spread]
  const hf = (i, m, r, l, t) => ({ f: [i, m, r, l], t });
  const FING = (GL.FING = {
    // the thumb and the first two fingers brought together on a small thing, the others curled out of the way
    pinch: hf([0.81, 0.88, 0.29, 0.08], [0.8, 0.95, 0.4, 0], [0.98, 1.1, 0.5, 0.05], [1.06, 1.15, 0.55, 0.1], [0.55, 0.28, 0.19, 0.43]),
    // laid over the top of a slide or a cover, the finger tips down its far side, the thumb down the near one
    over: hf([0.52, 0.78, 0.36, -0.06], [0.56, 0.84, 0.4, 0], [0.6, 0.84, 0.4, 0.05], [0.66, 0.82, 0.4, 0.13], [0.24, 0.3, 0.28, 0.62]),
    // round a magazine: the fingers round its far side, the thumb along the near one
    mag: hf([0.62, 0.92, 0.4, -0.05], [0.66, 0.98, 0.44, 0], [0.7, 0.98, 0.44, 0.05], [0.74, 0.94, 0.42, 0.12], [0.34, 0.16, 0.24, 0.6]),
    // a palm to pat with: open, a little cupped, the thumb by it
    pat: hf([0.12, 0.2, 0.12, -0.05], [0.14, 0.22, 0.13, 0], [0.18, 0.26, 0.15, 0.05], [0.24, 0.3, 0.17, 0.12], [0.16, 0.14, 0.18, 0.2]),
    // the finger tips drawn lightly along something
    stroke: hf([0.3, 0.3, 0.16, -0.06], [0.34, 0.36, 0.2, 0], [0.42, 0.46, 0.24, 0.04], [0.52, 0.56, 0.3, 0.1], [0.3, 0.26, 0.26, 0.34]),
    // two fingers hooked round a cord or a handle, the thumb against them
    hook: hf([0.62, 1.2, 0.7, 0], [0.66, 1.26, 0.74, 0], [1.05, 1.4, 0.85, 0], [1.2, 1.5, 0.9, 0], [0.42, 0.42, 0.4, 0.55]),
    // the first finger out to push or tap with, the others half closed
    poke: hf([0.16, 0.22, 0.12, -0.02], [0.9, 1.15, 0.62, 0], [1.05, 1.3, 0.7, 0], [1.15, 1.35, 0.75, 0], [0.5, 0.45, 0.4, 0.5]),
    // the thumb out along to push with, the fingers closed
    thumb: hf([0.95, 1.2, 0.7, 0], [1.05, 1.3, 0.75, 0], [1.12, 1.36, 0.8, 0], [1.18, 1.4, 0.8, 0], [0.02, 0.05, 0.04, 0.28]),
    // round a haft or a hilt, loosely
    loose: hf([0.7, 0.95, 0.45, -0.02], [0.74, 1.0, 0.48, 0], [0.8, 1.02, 0.5, 0.03], [0.86, 1.0, 0.5, 0.08], [0.4, 0.35, 0.3, 0.6]),
    wide: hf([-0.16, 0.0, 0.02, -0.3], [-0.14, 0.0, 0.02, -0.06], [-0.12, 0.02, 0.02, 0.12], [-0.1, 0.05, 0.03, 0.32], [-0.2, 0.0, 0.0, 0.45]),
    shut: hf([1.2, 1.45, 0.8, 0], [1.26, 1.52, 0.84, 0], [1.3, 1.55, 0.86, 0], [1.34, 1.58, 0.88, 0], [0.7, 0.5, 0.45, 0.7]),
  });
  const fingers = (f) => (Array.isArray(f) ? f : typeof f === 'string' && FING[f] ? FING[f].f.flat().concat(FING[f].t) : f && f.f ? f.f.flat().concat(f.t) : G.CastAnim.kit.fing(f));
  const _x = new V3(), _y = new V3(), _z = new V3(), _mb = new THREE.Matrix4();
  // a hand key made whole, for the hand of side s (1 right, -1 left): the wrist (P) and the hand's turn (Q) in the gun's space (for the
  // left hand: seen in a mirror, as castanim.js has its left arm)
  function handKeys(keys, s, sc) {
    const out = []; let at = [0, 0, 0], d = [0, 0, -1], n = [0, -1, 0], pt = 'palm', f = null, on = null;
    for (const k of keys) {
      if (k.f !== undefined) f = k.f; if (k.grip) { out.push({ t: k.t, grip: true, e: k.e || 'q', F: k.f !== undefined ? fingers(k.f) : null, arc: null, on: k.on || null, dP: k.at ? new V3(k.at[0] * s, k.at[1], k.at[2]) : null }); continue; }
      if (k.at) at = k.at; if (k.d) d = k.d; if (k.n) n = k.n; if (k.pt) pt = k.pt; if (k.on !== undefined) on = k.on;
      _z.set(-d[0] * s, -d[1], -d[2]).normalize(); _y.set(-n[0] * s, -n[1], -n[2]); _y.addScaledVector(_z, -_y.dot(_z)).normalize(); _x.crossVectors(_y, _z);
      const Q = new QT().setFromRotationMatrix(_mb.makeBasis(_x, _y, _z)), p = Array.isArray(pt) ? pt : PT[pt] || PT.palm;
      const P = new V3(p[0], p[1], p[2]).applyQuaternion(Q).negate(); P.x += at[0] * s; P.y += at[1]; P.z += at[2];
      if (on === 'view') P.divideScalar(sc);
      out.push({ t: k.t, P, Q, at: new V3(at[0] * s, at[1], at[2]), F: fingers(f || 'relax'), e: k.e || 'q', on, arc: k.arc ? new V3(k.arc[0] * s, k.arc[1], k.arc[2]) : null });
    }
    return out;
  }
  // a gun key: how far from its carried place its point pv is, and its turn as a turning vector (yaw, then pitch, then roll)
  const _q = new QT(), _eu = new THREE.Euler();
  const logQ = (q, out) => { if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const l = Math.hypot(q.x, q.y, q.z); if (l < 1e-6) return out.set(0, 0, 0); return out.set(q.x, q.y, q.z).multiplyScalar(2 * Math.atan2(l, q.w) / l); };
  function gunKeys(keys, pv, sc) {
    const rest = new V3(pv[0], pv[1], pv[2]).multiplyScalar(sc).add(HIP);
    return keys.map((k) => ({ t: k[0], e: k[3] || 'q', P: k[1] ? new V3(k[1][0], k[1][1], k[1][2]).sub(rest) : new V3(), R: k[2] ? logQ(_q.setFromEuler(_eu.set(k[2][1], k[2][0], k[2][2], 'YXZ')), new V3()) : new V3() }));
  }
  GL.build = function (spec, sc) {
    const pv = spec.pv || [0, 0.02, -0.06], end = spec.dur;
    const K = { dur: end + 0.22, pv: new V3(pv[0], pv[1], pv[2]).multiplyScalar(sc), gun: gunKeys(spec.gun || [[0], [end]], pv, sc), L: spec.L ? handKeys(spec.L, -1, sc) : null, R: spec.R ? handKeys(spec.R, 1, sc) : null, parts: [], hits: spec.hits || [], snd: (spec.snd || []).slice().sort((a, b) => a[0] - b[0]) };
    for (const n in spec.parts || {}) if (PART[n]) K.parts.push([n, spec.parts[n]]);
    return K;
  };
  // where a number's keys [[t, v, ease]] are at t
  function valAt(ks, t) {
    if (t <= ks[0][0]) return ks[0][1];
    for (let i = 1; i < ks.length; i++) if (t < ks[i][0]) { const a = ks[i - 1], b = ks[i]; return a[1] + (b[1] - a[1]) * (EASE[b[2]] || EASE.q)((t - a[0]) / Math.max(1e-4, b[0] - a[0])); }
    return ks[ks.length - 1][1];
  }
  GL.valAt = valAt;

  // ------------------------------------------------ a motion in play
  let st = null, lastIn = 0, turning = false;
  GL.now = () => (st ? { kind: st.kind, name: st.name, t: st.t, dur: st.K ? st.K.dur : 0, cut: st.cut, melee: st.melee } : null);
  GL.on = () => !!st;
  // (for those who see you from outside: coop's 'p' message)
  GL.looking = () => { if (G.DualView && G.DualView.looking()) return true; if (st) return st.kind === 'turn' ? (st.cut ? 0 : 2 + (st.n & 1)) : st.kind !== 'rest' && !st.cut; const MS = G.MythicStage, p = MS && MS.poseNow && MS.poseNow(); return !!(p && p.kind === 'insp'); };
  // the gun in hand looked over / one small doing of idle hands (name: which; for the tools, too)
  function begin(kind, name, spec, model, melee, sc) {
    if (st) stop();
    const K = GL.build(spec, sc);
    st = { kind, name, K, model, melee, sc, t: 0, cut: null, ck: 1, si: 0, arms: false, lent: false, P: new V3(), R: new V3(), vP: new V3(), vR: new V3(), wt: 1, shot: G.player.lastShotT };
    return true;
  }
  // (on the move with a hand weapon: one turn of it. Asked for again in one, it goes round once more (again); during a look, it follows)
  const MOVING = 1.2;
  let next = false;
  function turn() {
    if (GL.why(true, true)) return false;
    const MS = G.MythicStage; if (MS && MS.poseNow && MS.poseNow()) { if (MS.poseCut) MS.poseCut(); next = true; return true; }
    if (st && st.kind === 'turn' && !st.cut) { st.more = 1; return true; }
    if (st) { if (!st.cut) GL.cut('move'); next = true; return true; }
    return GL.startArm ? GL.startArm('turn') : false;
  }
  GL.start = function () {
    const P = G.player; if (!P) return false;
    if (P.meleeMode && (P.speedH || 0) > MOVING) return turn();
    if (st && (st.kind === 'look' || st.kind === 'turn') && !st.cut) return false;
    const melee = !!P.meleeMode, W = G.weapons;
    if (GL.why(melee)) return false;
    if (!melee && G.DualView && G.DualView.on()) return G.DualView.look();   // (a gun in each hand)
    if (G.MythicStage && G.MythicStage.inspect && G.MythicStage.heldMyth && G.MythicStage.heldMyth()) { if (G.MythicStage.poseNow()) return false; if (st) stop(); return G.MythicStage.inspect(); }
    if (melee) return GL.startArm ? GL.startArm('look') : false;
    const M = W.dbgModel(), def = P.weapon.def; if (!M || !G.CastAnim || !G.CastAnim.kit || !G.CastAnim.kit.rig()) return false;
    const A = anchors(M, def), fn = GL.guns[M.brk ? 'sxs' : A.arch] || GL.guns.rifle; if (!fn) return false;
    begin('look', A.arch, fn(A), M, false, M.group.scale.x); st.wt = GL.wtOf(def);
    return true;
  };
  // one of the small doings (i: which)
  let lastRest = -1;
  GL.rest = function (i) {
    const P = G.player; if (!P || st) return false;
    if (!P.meleeMode && G.DualView && G.DualView.on()) return G.DualView.look(true);
    if (P.meleeMode) return GL.startArm ? GL.startArm('rest', i) : false;
    const M = G.weapons.dbgModel(), def = P.weapon && P.weapon.def; if (!M || !def || !G.CastAnim || !G.CastAnim.kit || !G.CastAnim.kit.rig()) return false;
    const A = anchors(M, def), L = GL.restG[A.arch] || GL.restG.rifle; if (!L || !L.length) return false;
    if (i === undefined) { do i = Math.floor(Math.random() * L.length); while (L.length > 1 && i === lastRest); }
    lastRest = i; begin('rest', A.arch + i, L[i % L.length](A), M, false, M.group.scale.x); st.wt = GL.wtOf(def);
    return true;
  };
  function armsOff() {
    if (!st || !st.arms) return; st.arms = false;
    const kit = G.CastAnim.kit, rig = kit.rig();
    if (kit.free() || st.lent) for (const A of [rig.L, rig.R]) { if (kit.free()) A.g.visible = false; A.g.scale.set(A.side, 1, 1); A.heldN = 0; }
    if (st.model && !st.melee) { if (st.model.lHand) st.model.lHand.visible = true; if (st.model.rHand) st.model.rHand.visible = true; }
  }
  function stop() {
    if (!st) return; armsOff(); turning = false;
    if (st.faced) { st.faced.position.copy(st.faced.userData.rest.p); st.faced.quaternion.copy(st.faced.userData.rest.q); }
    if (st.melee) { for (const h of st.grips) { h.slow = 0; h.back = false; if (h.f0) { h.f = h.f0; h.t = h.t0; h.f0 = null; } } } else if (st.model) unwork(st.model);
    st = null;
  }
  GL.stop = stop;
  // cut short (why): the shot, the reload ... goes on in this same frame; the weapon goes back over CUT_T s
  GL.cut = function (why) {
    if (!st || st.cut) return; st.cut = why || 'cut'; st.cutT = why === 'fire' ? CUT_FIRE : CUT_T;
    if (why === 'fire') st.ck = 0.62;
    if (why === 'switch' || why === 'state' || why === 'view') stop();
  };
  // a skill's motion of the arms begins (castanim.js CA.play): the arms are its own from here; it is told where they are now, and the gun
  // goes back to its place without them
  GL.lend = function () {
    if (!st) return null; if (!st.arms) { GL.cut('skill'); return null; }
    const o = {}, rig = G.CastAnim.kit.rig(), s = st.sc;
    for (const A of [rig.L, rig.R]) if (A.fk && A.g.visible) o[A.side] = { P: A.sol.W.clone().multiplyScalar(s), Q: A.hand.quaternion.clone(), F: A.fk.slice(0, 20), E: A.sol.E.clone().multiplyScalar(s) };
    st.lent = true; armsOff(); for (const A of [rig.L, rig.R]) A.g.visible = false;
    if (st.model && !st.melee && st.hp) { st.model.group.position.copy(st.hp); st.model.group.quaternion.copy(st.hq); }
    GL.cut('skill'); return o;
  };
  // where the gun is carried, when it is not there (weapons.js muzzleWorld: a shot sets off from where the gun is carried): its place and
  // turn, or null
  const _hipR = { p: null, q: null };
  GL.carried = function (g) { if (!st || st.melee || !st.hp || !st.model || st.model.group !== g) return null; _hipR.p = st.hp; _hipR.q = st.hq; return _hipR; };

  // ---- each frame, before the weapon is drawn (weapons.js update): whether it goes on, the key, idle hands
  let idleT = 0, idleAt = 9, yaw0 = 0, pit0 = 0;
  const foesNear = (at) => { const p = at || G.player.pos, L = G.enemies && G.enemies.list; if (!L) return false; for (const e of L) if (e && !e.dead && e.alive !== false && e.hp > 0 && !e.ally && e.pos && e.pos.distanceToSquared(p) < 900) return true; return false; };
  // (the hall of descent and the merchants' halls: nothing there comes for you)
  const safe = () => !!(G.world && G.world.lobby) || (G.game && G.game.stage === 'shop');
  GL.quiet = (at) => safe() || !foesNear(at);
  GL.safe = safe;
  function idle(dt) {
    const P = G.player, T = G.game.time, MS = G.MythicStage;
    const myth = MS && MS.poseNow && MS.poseNow();
    const moved = Math.abs((P.yaw || 0) - yaw0) + Math.abs((P.pitch || 0) - pit0) > 0.0025; yaw0 = P.yaw || 0; pit0 = P.pitch || 0;
    if (st || myth || moved || (P.speedH || 0) > 0.35 || !P.grounded || P.crouching !== idle.cr || T - (P.lastShotT || 0) < 1.5 || T - (P.lastHurtT || -9) < 3 || GL.why(!!P.meleeMode)) { idle.cr = P.crouching; idleT = 0; return; }
    idleT += dt; if (idleT < idleAt) return;
    // (a mythic is looked at once by itself, mythic_stage.js tickIdle: not over that, nor in its place)
    if (MS && MS.idleDue && MS.idleDue()) return;
    if (!GL.quiet()) { idleT = idleAt - 1; return; }
    idleT = 0; idleAt = 7 + Math.random() * 5; GL.rest();
  }
  GL.idleIn = (s) => { if (s !== undefined) { idleT = Math.max(0, idleAt - s); } return idleAt - idleT; };   // (for the tests)
  GL.update = function (dt) {
    lastIn = performance.now();
    const I = G.input, P = G.player;
    if (I.hit('inspect') && !document.documentElement.classList.contains('m')) GL.start();
    const MS = G.MythicStage, mp = MS && MS.poseNow && MS.poseNow();
    if (mp && mp.kind === 'insp' && MS.poseCut && GL.why(!!P.meleeMode)) MS.poseCut();
    if (st && st.kind !== 'myth') {
      const w = GL.why(st.melee, st.kind === 'turn') || (P.lastShotT !== st.shot ? 'fire' : null) || (st.kind === 'rest' && ((P.speedH || 0) > 0.5 || P.lastHurtT > st.hurt) ? 'move' : null);
      if (w) GL.cut(w);
    }
    if (st) st.hurt = st.hurt === undefined ? P.lastHurtT : st.hurt;
    if (next && !st && !(MS && MS.poseNow && MS.poseNow())) { next = false; if (P.meleeMode) turn(); }
    if (next && GL.why(!!P.meleeMode, true)) next = false;
    idle(dt);
  };
  // (drawn though nothing runs it any more - you fell, the arm was put away: weapons.js render)
  GL.guard = function () { if (st && (G.player.dead || (performance.now() - lastIn > 400 && G.game.state === 'dead'))) stop(); };

  // ------------------------------------------------ the gun's place, its parts and the hands on it
  const _t = new V3(), _tR = new V3(), _o = new V3(), _dq = new QT(), _pw = new V3(), _u = { i: 0, k: 0 };
  function seg(ks, t) { let i = 0; while (i < ks.length - 2 && t >= ks[i + 1].t) i++; const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)]; _u.i = i; _u.k = b === a ? 1 : (EASE[b.e] || EASE.q)(clamp((t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1)); return b === a; }
  const KNOCK = { dn: [0, -0.007, 0, -0.03, 0, 0], up: [0, 0.007, 0, 0.035, 0, 0], bk: [0, 0, 0.009, 0.02, 0, 0], fw: [0, -0.002, -0.009, -0.02, 0, 0], tw: [0.001, 0, 0, 0, 0.012, 0.05] };
  // the spring the turn of the gun goes through: stiffer the lighter it is; a hair short of critical, so it settles
  function drive(s, dt) {
    const ks = s.K.gun, t = s.t; seg(ks, t); const a = ks[_u.i], b = ks[Math.min(_u.i + 1, ks.length - 1)], k = _u.k;
    _t.lerpVectors(a.P, b.P, k); _tR.lerpVectors(a.R, b.R, k);
    const w = 25 / (0.62 + 0.38 * s.wt), n = Math.max(1, Math.ceil(w * dt / 0.15)), h = dt / n;
    for (let i = 0; i < n; i++) {
      s.vP.addScaledVector(_o.subVectors(_t, s.P), w * w * h).multiplyScalar(1 / (1 + 1.76 * w * h)); s.P.addScaledVector(s.vP, h);
      s.vR.addScaledVector(_o.subVectors(_tR, s.R), w * w * h).multiplyScalar(1 / (1 + 1.76 * w * h)); s.R.addScaledVector(s.vR, h);
    }
  }
  const turnOf = (r, k, out) => { const l = r.length() * k; if (l < 1e-6) return out.identity(); _o.copy(r).normalize(); return out.setFromAxisAngle(_o, l); };
  // (0-1: how much of the motion is laid on: all, but as it is cut and over its last moments)
  const share = (s) => { const c = EASE.q(clamp(s.ck, 0, 1)); return s.K ? c * (1 - smooth(s.K.dur - 0.2, s.K.dur, s.t)) : c; };
  GL.share = share;
  // (a mythic handgun turned flat by its own motion: the hand under it lets go meanwhile)
  let LETGO = null;
  const letGo = () => ({ L: handKeys([{ t: 0, grip: true }, { t: 1.62, grip: true }, { t: 1.92, on: 'view', at: [-0.07, -0.25, -0.4], d: [0.55, 0.35, -0.75], n: [0.35, 0.9, 0.2], f: 'relax' }, { t: 2.62 }, { t: 2.95, grip: true }], -1, 1.3), R: null });
  // what is turned round and round (a cylinder, a drum, the barrels: all of six alike) goes back from the nearest sixth of a turn once the
  // motion is let go of (k < 1): from the whole of it, it was seen to whirl back a turn and a half in the last 0.2 s
  const SIXTH = Math.PI / 3, ROUND = { turn: 1, barrels: 1 };
  const homeward = (n, v, k) => (k < 1 && ROUND[n] ? v - SIXTH * Math.round(v / SIXTH) : v);
  GL.vmPose = function (g, model, dt) {
    const MS = G.MythicStage, mp = MS && MS.poseNow && MS.poseNow();
    // (a mythic looked at by its own motion: these arms hold it)
    if (!st && mp && mp.kind === 'insp' && G.CastAnim && G.CastAnim.kit && G.CastAnim.kit.free() && G.CastAnim.kit.rig()) st = { kind: 'myth', name: 'myth', K: model.lCup ? (LETGO || (LETGO = letGo())) : null, model, melee: false, sc: g.scale.x, t: 0, cut: null, ck: 1, si: 0, arms: false, wt: 1, out: 0 };
    if (!st || st.melee) return;
    if (st.model !== model) { stop(); return; }
    const s = st; unwork(model);
    if (s.kind === 'myth') {
      s.t = mp ? mp.t : s.t + dt; if (!mp || mp.kind !== 'insp') s.out += dt / 0.16; else s.ck = mp.w;
      if (s.out >= 1) { stop(); return; }
      g.updateMatrixWorld(true); hands(s, model, dt, smooth(0, 0.25, s.t) * (1 - clamp(s.out, 0, 1)) * clamp(s.ck, 0, 1)); return;
    }
    if (s.cut) { s.ck -= dt / s.cutT; if (s.ck <= 0) { stop(); return; } } else { s.t += dt; if (s.t >= s.K.dur) { stop(); return; } }
    if (!s.hp) { s.hp = new V3(); s.hq = new QT(); }
    s.hp.copy(g.position); s.hq.copy(g.quaternion);
    if (!s.cut) drive(s, dt);
    const k = share(s);
    // about the point pv of the gun, laid over where it is carried
    _pw.copy(s.K.pv).applyQuaternion(s.hq).add(s.hp).addScaledVector(s.P, k);
    g.quaternion.copy(s.hq).premultiply(turnOf(s.R, k, _dq));
    g.position.copy(s.K.pv).applyQuaternion(g.quaternion).negate().add(_pw);
    for (const [t0, how, a] of s.K.hits) {
      const tt = s.t - t0; if (tt < 0 || tt > 0.6) continue; const q = KNOCK[how] || KNOCK.dn, e = Math.exp(-tt * 11) * Math.sin(tt * 34) * (a || 1) * k;
      g.position.x += q[0] * e; g.position.y += q[1] * e; g.position.z += q[2] * e; g.rotateX(q[3] * e); g.rotateY(q[4] * e); g.rotateZ(q[5] * e);
    }
    baseOf(model);
    for (let i = 0; i < s.K.parts.length; i++) { const n = s.K.parts[i][0]; if (!model[NEED[n]]) continue; const v = homeward(n, valAt(s.K.parts[i][1], s.t), k) * k; if (v) PART[n](model, v); }
    g.updateMatrixWorld(true);
    if (!s.lent) hands(s, model, dt, smooth(0, 0.22, s.t) * smooth(0, 0.25, s.K.dur - s.t) * clamp(s.ck, 0, 1));
    sounds(s);
  };
  function sounds(s) {
    if (s.cut) return; const X = G.sfx;
    while (s.si < s.K.snd.length && s.K.snd[s.si][0] <= s.t) {
      const [, kind, v, rate] = s.K.snd[s.si++];
      try { if (kind.startsWith('rl_')) X.reloadPart(kind, FB[kind] || 'click', rate || 1, v === undefined ? 0.5 : v); else if (kind === 'sw') X.whoosh(rate || 0.18, v || 0.3); else X.mech(kind, 0, v === undefined ? 0.4 : v); } catch (e) { /* a sound is never worth a motion */ }
    }
  }
  GL.sounds = sounds;
  // (a recorded step not in yet: the synthesized one that stands for it)
  const FB = { rl_p_out: 'magOut', rl_p_in: 'magIn', rl_p_rel: 'boltFwd', rl_s_out: 'magOut', rl_s_in: 'magIn', rl_s_cock: 'boltBack', rl_r_out: 'magOut', rl_r_in: 'magIn', rl_r_rel: 'boltFwd', rl_d_out: 'magOut', rl_d_in: 'magIn', rl_h_charge: 'boltBack',
    rl_b_open: 'boltBack', rl_b_close: 'boltFwd', rl_b_round: 'shell', rl_g_shell: 'shell', rl_g_pump: 'pump', rl_c_open: 'cylinder', rl_c_in: 'shell', rl_c_close: 'click', rl_t_in: 'magIn', rl_t_lock: 'click' };

  // ---- the arms on it
  // the gun as the arm of each side sees it (the left: in a mirror), in the arm's own measure (a handgun and its hands are drawn 1.3 times
  // their size: the arm with them)
  const sideOf = () => ({ gP: new V3(), gQ: new QT(), P: new V3(), Q: new QT(), F: new Float32Array(20), yr: new V3(), oP: new V3(), oQ: new QT(), oF: new Float32Array(20), aP: new V3(), aQ: new QT(), aF: new Float32Array(20), cP: new V3(), cQ: new QT(), pP: new V3(), pQ: new QT() });
  const SD = { L: sideOf(), R: sideOf() };
  const _gp = new V3(), _gq = new QT(), _gs = new V3(), _hp = new V3(), _hq = new QT(), _bq = new QT();
  const GRP = {};
  // the grip a gun's own hand is made in (hand.js GRIP), its wrist and turn in that hand's space
  const gripOf = (key) => { if (GRP[key]) return GRP[key]; const H = G.GFX.Hand, P = H.GRIP[key], pl = H.placement(P); return (GRP[key] = { t: pl.t, q: pl.q, F: P.f.flat().concat(P.t), w: P.w }); };
  // how far a part has been moved from where it sits (the gun's space; for the arm of side s): into D.pP, D.pQ, as a turn about its own
  // place and a move
  function partMove(model, k, s, D, P, Q) {
    const on = k.on === 'knob' ? 'bolt' : k.on, b = model.lookB, o = on === 'mag' ? model.mag : on === 'string' ? model.string : on === 'barrels' ? null : model.bolt, r = b && b[on === 'drum' ? 'bolt' : on]; if (!o || !r) return;
    if (on === 'string') { P.z += (o.position.z - r.p.z) + (model.lookA.string.hi[2] - model.lookA.string.c[2]) * (o.scale.z / r.s.z - 1); return; }
    if (on !== 'drum') {
      _bq.setFromEuler(r.r).invert(); D.pQ.copy(o.quaternion).multiply(_bq); if (s < 0) { D.pQ.y = -D.pQ.y; D.pQ.z = -D.pQ.z; }
      D.pP.set(r.p.x * s, r.p.y, r.p.z);
      if (on !== k.on && k.at) {   // (its point stays on the knob; the hand turns with it only a little)
        P.sub(k.at); D.cP.copy(k.at).sub(D.pP).applyQuaternion(D.pQ).add(D.pP); D.cQ.identity().slerp(D.pQ, 0.3); P.applyQuaternion(D.cQ).add(D.cP); Q.premultiply(D.cQ);
      } else { P.sub(D.pP).applyQuaternion(D.pQ).add(D.pP); Q.premultiply(D.pQ); }
    }
    P.x += (o.position.x - r.p.x) * s; P.y += o.position.y - r.p.y; P.z += o.position.z - r.p.z;
  }
  // where the hand is at a key k: into P, Q, F (the arm's space)
  function keyAt(k, D, s, model, gr, hand, P, Q, F, sc) {
    if (k.on === 'view') { P.copy(k.P); Q.copy(k.Q); for (let i = 0; i < 20; i++) F[i] = k.F[i]; return; }
    if (k.grip) {
      // (the gun's own hand: where it is now - a reload and the sights move it)
      _hp.set(hand.position.x * s, hand.position.y, hand.position.z); _hq.copy(hand.quaternion); if (s < 0) { _hq.y = -_hq.y; _hq.z = -_hq.z; }
      P.copy(gr.t).applyQuaternion(_hq).add(_hp); Q.copy(_hq).multiply(gr.q); if (k.dP) P.add(k.dP);
      const f = k.F || gr.F; for (let i = 0; i < 20; i++) F[i] = f[i];
    } else { P.copy(k.P); Q.copy(k.Q); for (let i = 0; i < 20; i++) F[i] = k.F[i]; }
    if (k.on) partMove(model, k, s, D, P, Q);
    P.applyQuaternion(D.gQ).add(D.gP); Q.premultiply(D.gQ);
  }
  const GRIPKEY = [{ t: 0, grip: true, e: 'q', F: null, on: null, dP: null }];
  function hands(s, model, dt, k) {
    const kit = G.CastAnim.kit; if (!kit.free() || !model.lHand || !model.rHand) { armsOff(); return; }
    const rig = kit.rig(); if (!rig) return;
    model.group.matrixWorld.decompose(_gp, _gq, _gs); const sc = _gs.x;
    if (!s.arms) { s.arms = true; for (const A of [rig.L, rig.R]) { A.heldN = 0; A.g.visible = true; } }
    model.lHand.visible = model.rHand.visible = false;
    const root = kit.root(); root.visible = !!(G.weapons.vmRoot && G.weapons.vmRoot.visible);
    for (const n of ['R', 'L']) {
      const A = rig[n], sd = A.side, D = SD[n], hand = sd < 0 ? model.lHand : model.rHand, gr = gripOf(sd < 0 ? (model.lCup ? 'fist' : 'fore') : 'trig');
      A.g.scale.set(sd * sc, sc, sc); A.g.visible = true;
      D.gP.set(_gp.x * sd, _gp.y, _gp.z).divideScalar(sc); D.gQ.copy(_gq); if (sd < 0) { D.gQ.y = -D.gQ.y; D.gQ.z = -D.gQ.z; }
      const ks = (s.K && s.K[n]) || GRIPKEY, one = ks.length < 2 || seg(ks, s.t);
      const a = ks[one ? 0 : _u.i], b = one ? a : ks[_u.i + 1], u = one ? 1 : _u.k;
      keyAt(b, D, sd, model, gr, hand, D.P, D.Q, D.F, sc);
      let atGrip = b.grip ? 1 : 0;
      if (u < 1 && a !== b) {
        keyAt(a, D, sd, model, gr, hand, D.aP, D.aQ, D.aF, sc); atGrip = (a.grip ? 1 - u : 0) + (b.grip ? u : 0);
        D.P.lerpVectors(D.aP, D.P, u); D.cQ.copy(D.aQ).slerp(D.Q, u); D.Q.copy(D.cQ);
        for (let i = 0; i < 20; i++) D.F[i] = D.aF[i] + (D.F[i] - D.aF[i]) * u;
        if (b.arc) { _hp.copy(b.arc).applyQuaternion(b.on === 'view' ? _hq.identity() : D.gQ); D.P.addScaledVector(_hp, Math.sin(Math.PI * u)); }
      }
      if (s.cut) {   // (cut: from where it was, onto the gun)
        const c = 1 - EASE.q(clamp(s.ck, 0, 1)); keyAt(GRIPKEY[0], D, sd, model, gr, hand, D.aP, D.aQ, D.aF, sc);
        D.P.lerp(D.aP, c); D.Q.slerp(D.aQ, c); for (let i = 0; i < 20; i++) D.F[i] += (D.aF[i] - D.F[i]) * c; atGrip = Math.max(atGrip, c);
      }
      // (the back of the forearm: on the gun, as the gun's own hand has it)
      D.yr.set(1, 0.25, 0).applyQuaternion(_hq.copy(hand.quaternion)); if (sd < 0) { D.yr.set(1, 0.25, 0); _hq.y = -_hq.y; _hq.z = -_hq.z; D.yr.applyQuaternion(_hq); } D.yr.applyQuaternion(D.gQ);
      kit.hold(A, D.P, D.Q, D.F, gr.w, D.yr, k * (sd < 0 ? 1 : 1), dt);
    }
  }
  GL.gripOf = gripOf;

  // ------------------------------------------------ a hand weapon (melee.js animateMelee; the motions: gunlook_arms.js)
  // where the keys [[t, pose, ease]] have it at t; a key with no pose: as it is carried (base). raw: the turns blended each by itself (a fist)
  function poseAt(ks, t, base, raw) {
    const T = G.weapons.meleeTool; let i = 0; while (i < ks.length - 2 && t >= ks[i + 1][0]) i++;
    const a = ks[i], b = ks[i + 1] || a, k = b === a ? 1 : (EASE[b[2]] || EASE.q)(clamp((t - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1));
    return mix6(a[1] || base, b[1] || base, k, raw, T);
  }
  const mix6 = (A, B, k, raw, T) => (raw ? A.map((v, i) => v + (B[i] - v) * k) : (T || G.weapons.meleeTool).blend6(A, B, k));
  // (the hand goes round the hilt to where its wrist is best off (itemanim.js rollTo): here slower than in a blow)
  const gripsOf = (mm) => [mm.rh, mm.lh].map((g) => g && g.userData.hold).filter((h) => h && h.roll);
  GL.beginArm = function (kind, name, spec, mm, wt) {
    if (st) stop();
    const K = { dur: spec.dur, Rk: spec.R || null, Lk: spec.Lp || null, raw: mm.def.model === 'fists', L: spec.L ? handKeys(spec.L, -1, 1) : null, R: spec.R2 ? handKeys(spec.R2, 1, 1) : null, low: spec.low || null, turn: spec.turn || null, face: spec.face || null, open: spec.open || null, a: spec.a, b: spec.b, feel: spec.feel || null, feelL: spec.feelL || null, hits: spec.hits || [], snd: (spec.snd || []).slice().sort((a, b) => a[0] - b[0]) };
    st = { kind, name, K, model: null, mm, melee: true, sc: 1, t: 0, cut: null, ck: 1, si: 0, arms: false, lent: false, wt, shot: G.player.lastShotT, cR: null, cL: null, grips: gripsOf(mm), n: 0, more: 0, rate: 1, a: spec.a, wf: undefined, wr: 0 };
    for (const h of st.grips) { h.slow = 0.1; h.p0 = h.ps ? h.tp : null; h.q0 = h.tt; }
    return true;
  };
  // Pressed again and again: from where the weapon comes round into the hand - or from where it is being set back - straight into the next round,
  // each a little quicker than the one before, and set back once, after the last. n: the rounds gone before this one; wf, wr: where the
  // round before was left and how long ago, what is left of its pose dying away over the first moments of this (carry)
  const QUICK = 0.14, QUICK_MAX = 0.42, FADE = 0.045;
  function again(s, dt) {
    const K = s.K, on = s.more || s.t < K.b; s.rate += ((on ? 1 + Math.min(QUICK_MAX, QUICK * s.n) : 1) - s.rate) * (1 - Math.exp(-dt / 0.05));
    const t0 = s.t; s.t += dt * s.rate; if (s.n) s.wr += dt;
    if (!s.more || s.t < K.b) return;
    s.more = 0; s.n++; s.wr = 0; s.wf = Math.max(t0, K.b); s.t = t0 < K.b ? K.a + (s.t - K.b) : K.a;
    for (s.si = 0; s.si < K.snd.length && K.snd[s.si][0] < K.a - 0.02; s.si++);
  }
  const carry = (s, f) => (s && s.wf !== undefined && s.wr < 0.4 ? (f(s.wf) - f(s.a)) * Math.exp(-s.wr / FADE) : 0);
  // the hands' places for this frame, given as they are carried (R, Lp: changed in place). A swing sets off from where the hand is
  // (melee.js fromR), so from its first frame on nothing of the motion is laid over it
  GL.meleePose = function (dt, R, Lp, mm) {
    const s = st; if (!s || !s.melee) return;
    if (s.mm !== mm) { stop(); return; }
    if (s.cut) { s.ck -= dt / s.cutT; if (s.ck <= 0) { stop(); return; } } else { if (s.kind === 'turn') again(s, dt); else s.t += dt; if (s.t >= s.K.dur) { stop(); return; } }
    if (G.weapons.meleePhase() !== 'idle') { if (!s.cut) GL.cut('fire'); s.swung = true; for (const h of s.grips) h.back = false; }
    if (s.swung) return;
    // (set back, or cut short, the hand goes for the hold it had before: it is slow to leave the one it is in, and turned far round it
    // stayed in a worse one for good, the weapon askew)
    if (s.cut || s.t > s.K.dur - 0.18) { for (const h of s.grips) if (h.p0 !== null && h.p0 !== undefined) { h.back = true; h.tp = h.p0; h.tt = h.q0; } }
    const K = s.K, k = share(s) + carry(s, (t) => 1 - smooth(K.dur - 0.2, K.dur, t)) * EASE.q(clamp(s.ck, 0, 1)), f = 1 - Math.exp(-dt / (0.03 + 0.03 * s.wt)), raw = K.raw, shield = !raw && mm.def.model !== 'twin';
    let kx = 0, ky = 0, kz = 0, ka = 0;
    for (const [t0, how, a] of K.hits) { const tt = s.t - t0; if (tt < 0 || tt > 0.6) continue; const q = KNOCK[how] || KNOCK.dn, e = Math.exp(-tt * 11) * Math.sin(tt * 34) * (a || 1) * 1.6 * k; kx += q[0] * e; ky += q[1] * e; kz += q[2] * e; ka += (q[3] + q[5]) * e; }
    // (in a round that follows another the hand stays out where the weapon goes round, and does not come from its rest)
    const hold = (ks) => (s.n ? Math.max(s.t, ks[1][0]) : s.t);
    if (K.Rk) { const q = poseAt(K.Rk, hold(K.Rk), R, raw); s.cR = s.cR ? mix6(s.cR, q, s.cut ? 0 : f, raw) : mix6(R, q, f, raw); const o = mix6(R, s.cR, k, raw); for (let i = 0; i < 6; i++) R[i] = o[i]; }
    if (K.Lk) { const q = poseAt(K.Lk, hold(K.Lk), Lp, raw || shield); s.cL = s.cL ? mix6(s.cL, q, s.cut ? 0 : f, raw || shield) : mix6(Lp, q, f, raw || shield); const o = mix6(Lp, s.cL, k, raw || shield); for (let i = 0; i < 6; i++) Lp[i] = o[i]; }
    R[0] += kx; R[1] += ky; R[2] += kz; R[3] += ka; if (K.Lk) { Lp[1] += ky; Lp[2] += kz; }
    if (K.low) { const d = valAt(K.low, s.t) * k * 0.36; R[1] -= d; Lp[1] -= d; }
    sounds(s);
  };
  // ---- a weapon turned in the hand (kind 'turn'). turn: { by: [[axis, how far up the blade it turns about, [[t, turns, ease]]]], off: [[t, [x, y,
  // z]]] } - turns laid over how the hand holds it, in the weapon's own space (its blade up +y, its edge along -z), a whole number of them by
  // the end; off: where it is let go to, in the view's space. face: the same for a shield. k (0-1): how much of it; cut short, it goes the
  // near way home
  const _ta = new V3(), _tb = new V3(), _tq = new QT(), _ts = new QT();
  function offAt(ks, t, out) { let i = 0; while (i < ks.length - 2 && t >= ks[i + 1][0]) i++; const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)], k = b === a ? 1 : (EASE[b[2]] || EASE.q)(clamp((t - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1)); return out.set(a[1][0] + (b[1][0] - a[1][0]) * k, a[1][1] + (b[1][1] - a[1][1]) * k, a[1][2] + (b[1][2] - a[1][2]) * k); }
  // o: the thing turned, set for this frame as it is held; side -1: the left hand's, in a mirror. True while it is out of its place
  function turnThing(T, t, k, o, side, W) {
    let on = false; const s = side || 1; _ts.identity(); _tb.set(0, 0, 0);
    for (const [ax, at, ks] of T.by) {
      let v = valAt(ks, t); if (W && W.wf !== undefined) { const d = valAt(ks, W.wf) - valAt(ks, W.a); if (W.wr < 0.4) v += (d - Math.round(d)) * Math.exp(-W.wr / FADE); } v -= Math.round(v) * (k < 1 ? 1 : 0); v *= k; if (Math.abs(v - Math.round(v)) < 1e-4) continue; on = true;
      _tq.setFromAxisAngle(_ta.set(ax[0], ax[1] * s, ax[2] * s).normalize(), v * Math.PI * 2);
      // (about the point `at` of it: that point stays where it was)
      _ta.set(0, at, 0).applyQuaternion(_tq).negate(); _ta.y += at; _tb.add(_ta.applyQuaternion(_ts)); _ts.multiply(_tq);
    }
    if (on) { o.position.add(_tb.multiplyScalar(1).applyQuaternion(o.quaternion)); o.quaternion.multiply(_ts); }
    if (T.drift) { offAt(T.drift, t, _ta).multiplyScalar(k); _ta.x *= s; o.position.add(_ta); }
    if (T.off) { offAt(T.off, t, _ta).multiplyScalar(k); if (_ta.lengthSq() > 1e-8) { on = true; _ta.x *= s; o.position.add(_ta); } }
    return on;
  }
  // (0-1: from every joint as the hand closes on the hilt to half let go; the grip itself is shared by every hand: a copy is opened)
  function openHands(s) {
    const v = (valAt(s.K.open, s.t) + carry(s, (t) => valAt(s.K.open, t))) * clamp(s.ck, 0, 1);
    for (const h of s.grips) {
      if (!h.f0) { h.f0 = h.f; h.t0 = h.t; h.f = h.f0.map((q) => q.slice()); h.t = h.t0.slice(); }
      for (let i = 0; i < h.f.length; i++) for (let j = 0; j < 3; j++) h.f[i][j] = h.f0[i][j] * (1 - v * (i === 0 ? 0.2 : 0.42));
      for (let j = 0; j < 3; j++) h.t[j] = h.t0[j] * (1 - v * 0.35);
    }
  }
  // The hand's own part in a turn, laid over where it is (h: the group of the hand and what it holds, o: the weapon in it): the wrist goes
  // first and the weapon after it, the point draws the hand out as it flies round, and the hand gives under it as it comes down. F: gunlook_arms.js
  const WRIST = [[0, 0], [0.13, 1], [0.5, -0.3], [0.88, -0.42], [1, -0.3]];
  const giveAt = (F, dur, t, w) => {
    const u = (t - F.a) / (F.b - F.a); if (u <= 0) return 0;
    if (u < 1) return w ? valAt(WRIST, u) : F.up * (smooth(0, 0.16, u) - smooth(0.2, 0.62, u));
    const l = t - F.b, q = l / F.sk, e = q * Math.exp(1 - q), fade = 1 - smooth(dur - 0.09, dur - 0.01, t);
    return (w ? -0.3 * Math.exp(-l * 26) + 0.55 * e : -F.sink * e) * fade;
  };
  function handOf(F, s, k, h, o, side) {
    const t = s.t, D = s.K.dur, u = (t - F.a) / (F.b - F.a), y = giveAt(F, D, t) + carry(s, (q) => giveAt(F, D, q)), w = giveAt(F, D, t, 1) + carry(s, (q) => giveAt(F, D, q, 1));
    h.position.y += y * k; if (F.sink) h.position.z -= y * 0.3 * k;
    if (!o || !F.ax) return;
    // (its axis, as it lies in the view)
    _ta.set(F.ax[0], F.ax[1] * side, F.ax[2] * side).applyQuaternion(o.quaternion).normalize();
    if (F.pull && u > 0 && u < 1) {
      const v = valAt(s.K.turn.by[2][2], t) + 0.1 * F.n, e = Math.sin(Math.PI * u) * F.pull * k;
      _tb.set(0, 1, 0).applyQuaternion(o.quaternion); const x = _tb.x, y0 = _tb.y, z = _tb.z; _tb.applyQuaternion(_tq.setFromAxisAngle(_ta, v * Math.PI * 2));
      h.position.x += (_tb.x - x) * e; h.position.y += (_tb.y - y0) * e * 0.8; h.position.z += (_tb.z - z) * e * 0.7;
    }
    h.quaternion.premultiply(_tq.setFromAxisAngle(_ta, F.n * F.wr * w * k));
  }
  // (melee.js: is it being swung round now - it leaves a faint trail, and is not fitted to the wrist)
  GL.turning = () => turning;
  // called once the hands and what they hold are set for the frame (melee.js animateMelee)
  GL.meleeTurn = function (mm) {
    turning = false; const s = st; if (!s || s.kind !== 'turn' || s.mm !== mm) return;
    const k = clamp(s.ck, 0, 1); if (s.K.open) openHands(s);
    if (s.K.feel) handOf(s.K.feel, s, k, mm.r, s.K.turn ? mm.wg : null, 1);
    if (s.K.feelL) handOf(s.K.feelL, s, k, mm.l, null, 1); else if (s.K.raw) handOf(s.K.feel, s, k, mm.l, null, -1); else if (mm.def.model === 'twin') handOf(s.K.feel, s, k, mm.l, mm.l.userData.knife, -1);
    if (s.K.turn) {
      turning = turnThing(s.K.turn, s.t, k, mm.wg, 1, s);
      const l = mm.def.model === 'twin' && mm.l.userData.knife; if (l) turnThing(s.K.turn, s.t, k, l, -1, s);
    }
    const sg = mm.l.userData.shield;
    if (s.K.face && sg) { const r = sg.userData.rest || (sg.userData.rest = { p: sg.position.clone(), q: sg.quaternion.clone() }); sg.position.copy(r.p); sg.quaternion.copy(r.q); turnThing(s.K.face, s.t, k, sg, 1, s); s.faced = sg; }
  };
  // (for a figure that is not yours - coop/body.js: the weapon in its hand, set as it is held, turned as its player turns it. How long it takes; W: as in again)
  GL.turnHeld = function (def, t, o, side, W) { const S = GL.turnSpec && GL.turnSpec(def); if (!S || !S.turn) return 0; if (t < S.dur) turnThing({ by: S.turn.by }, t, 1, o, side, W); return S.dur; };
  // the free hand (of the fists, both) on it, once the weapon is where it will be drawn
  const AWAY = {};
  const awayOf = (n) => AWAY[n] || (AWAY[n] = handKeys([{ t: 0, on: 'view', at: [-0.22, -0.55, -0.28], d: [0.3, 0.6, -0.74], n: [0.75, 0.1, 0.3], f: 'relax' }], n === 'L' ? -1 : 1, 1)[0]);
  GL.meleeHands = function (mm, dt) {
    const s = st; if (!s || !s.melee || s.lent || !(s.K.L || s.K.R)) return;
    const kit = G.CastAnim.kit, rig = kit.free() ? kit.rig() : null; if (!rig) { armsOff(); return; }
    if (!s.arms) { s.arms = true; rig.L.heldN = rig.R.heldN = 0; }
    kit.root().visible = !!(G.weapons.vmRoot && G.weapons.vmRoot.visible);
    mm.group.updateMatrixWorld(true); mm.wg.matrixWorld.decompose(_gp, _gq, _gs);
    for (const n of ['R', 'L']) {
      const A = rig[n], sd = A.side, D = SD[n], ks = s.K[n]; if (!ks) { A.g.visible = false; continue; }
      A.g.visible = true; A.g.scale.set(sd, 1, 1);
      D.gP.set(_gp.x * sd, _gp.y, _gp.z); D.gQ.copy(_gq); if (sd < 0) { D.gQ.y = -D.gQ.y; D.gQ.z = -D.gQ.z; }
      seg(ks, s.t); const a = ks[_u.i], b = ks[Math.min(_u.i + 1, ks.length - 1)], u = _u.k;
      keyAt(b, D, sd, null, null, null, D.P, D.Q, D.F, 1);
      if (u < 1) {
        keyAt(a, D, sd, null, null, null, D.aP, D.aQ, D.aF, 1); D.P.lerpVectors(D.aP, D.P, u); D.cQ.copy(D.aQ).slerp(D.Q, u); D.Q.copy(D.cQ);
        for (let i = 0; i < 20; i++) D.F[i] = D.aF[i] + (D.F[i] - D.aF[i]) * u;
      }
      if (s.cut) { const o = awayOf(n), c = EASE.i(1 - clamp(s.ck, 0, 1)); D.P.lerp(o.P, c); D.Q.slerp(o.Q, c); for (let i = 0; i < 20; i++) D.F[i] += (o.F[i] - D.F[i]) * c; }
      kit.hold(A, D.P, D.Q, D.F, null, null, 1, dt);
    }
  };
  GL.dbg = { SD, st: () => st, begin, anchors, valAt };
})();
