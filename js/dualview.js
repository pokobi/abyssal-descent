'use strict';
// 両手撃ち in the first-person view: a gun in each hand (js/dual.js says when, and what each has just done).
//   The right gun is the one weapons.js made (W.getModel); its left hand is put away while two are held, and it is stood, kicked and
//   worked from here, over what W.animate did with it. The left gun is made here from G.Dual.left(), a left hand on its grip.
//   Each side has its own springs (a shot, the weight of the gun, the sway after the mouse, the step), none of them tuned alike and none
//   in time with the other's, so the two never move as one thing and its mirror.
//   Loaded with one hand, each kind of gun in its own way, and each hand in its own: the right one works at the belt, the left one against
//   the chest. What is heard (audio.js RLPLAN, weapons.js reloadSounds) sets when each step is made.
// Calls: frame(dt), right after W.animate; muzzle(side); eject(side, s, i); leftBusy(): the left hand is wanted for something else.
(function () {
  const G = window.G, W = G.weapons, U = G.U, V3 = THREE.Vector3, QT = THREE.Quaternion;
  if (!W || !U) return;
  const DV = (G.DualView = {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const up = (t, a, b) => sm((t - a) / Math.max(1e-4, b - a));
  const D = () => DV.mock || G.Dual || null;
  const state = () => { const d = D(); return d && d.st ? d.st() : null; };
  const now = () => G.game.time;

  // ------------------------------------------------ how each kind is held
  // x out from the middle, y, z (the eye at the origin), turned: in (the muzzle to the middle), up, out (the top away from the middle);
  // the last: its weight, 0.5 a pistol to 2 a minigun
  const HOLD = (DV.HOLD = {
    pistol: [0.185, -0.15, -0.43, 0.06, 0.02, 0.05, 0.5], revolver: [0.19, -0.155, -0.43, 0.06, 0.02, 0.06, 0.7], smg: [0.2, -0.165, -0.42, 0.05, 0.015, 0.1, 0.7],
    nail: [0.21, -0.17, -0.41, 0.05, 0.015, 0.1, 0.85], carbine: [0.22, -0.18, -0.38, 0.05, 0.01, 0.13, 1], rifle: [0.225, -0.185, -0.37, 0.05, 0.01, 0.14, 1], burst: [0.225, -0.185, -0.37, 0.05, 0.01, 0.14, 1],
    tesla: [0.23, -0.19, -0.37, 0.05, 0.01, 0.12, 1.2], dmr: [0.23, -0.19, -0.35, 0.05, 0.01, 0.15, 1.1], crossbow: [0.305, -0.215, -0.38, -0.05, 0.01, 0.3, 1], shotgun: [0.225, -0.185, -0.36, 0.05, 0.015, 0.14, 1.1],
    autoshotgun: [0.235, -0.195, -0.35, 0.05, 0.01, 0.15, 1.3], sniper: [0.235, -0.2, -0.33, 0.05, 0.01, 0.16, 1.5], harpoon: [0.235, -0.195, -0.36, 0.05, 0.01, 0.14, 1.2], gl: [0.235, -0.2, -0.36, 0.05, 0.015, 0.12, 1.3],
    flame: [0.25, -0.215, -0.35, 0.05, 0.01, 0.12, 1.4], rail: [0.245, -0.21, -0.33, 0.05, 0.01, 0.16, 1.5], lmg: [0.25, -0.225, -0.32, 0.05, 0.01, 0.16, 1.6], minigun: [0.28, -0.26, -0.33, 0.05, 0.01, 0.1, 2], rocket: [0.29, -0.2, -0.3, 0.05, 0.01, 0.1, 1.7],
  });
  for (const k in HOLD) { HOLD[k][1] += 0.04; HOLD[k][2] -= 0.1; }
  // a shot's kick: how far, and how quickly it is over (rad/s)
  const KICK = { pistol: [0.95, 30], revolver: [1.5, 17], smg: [0.5, 36], nail: [0.45, 34], carbine: [1, 22], rifle: [0.62, 31], burst: [0.6, 32], tesla: [0.4, 30], dmr: [1.05, 21], crossbow: [0.8, 20], shotgun: [1.55, 14], autoshotgun: [1.15, 20], sniper: [1.6, 12],
    harpoon: [1.2, 16], gl: [1.25, 16], flame: [0.12, 24], rail: [1.6, 12], lmg: [0.62, 27], minigun: [0.3, 34], rocket: [1.6, 11] };
  // what is not alike in the two arms: the left one a little lower and nearer, softer, slower to settle
  const SIDE = { R: { s: 1, dx: 0, dy: 0, dz: 0, dr: 0, soft: 1, kick: 1, ph: 0, br: 1 }, L: { s: -1, dx: 0.006, dy: -0.011, dz: 0.022, dr: 0.05, soft: 0.84, kick: 1.1, ph: 0.9, br: 1.13 } };

  const mk = (n) => ({ n, s: SIDE[n].s, M: null, w: null, hold: HOLD.rifle, arch: 'rifle', hand: null, k: 0, kv: 0, om: 28, tw: 0, twT: 0, lx: 0, climb: 0, shots: -1, shotAt: -9, sx: 0, sxv: 0, sy: 0, syv: 0, off: new Float64Array(6), vel: new Float64Array(6), rl: null,
    seed: n === 'R' ? 1.7 : 5.3, flash: 0, flashS: 1, spin: 0, slide: 0, land: 0, lv: 0, gw: null, work: 0, workE: 0, pos: new V3(), q: new QT(), wr0: new V3(), E0: new V3(), pend: [] });
  const R = mk('R'), L = mk('L'); DV.sides = { R, L };
  const _v = new V3(), _a = new V3(), _b = new V3(), _q = new QT(), _q1 = new QT(), _e = new THREE.Euler(), ID = new QT();

  // ------------------------------------------------ the left gun
  // kept by what it is made of, the last three: the two hands' guns change places without one being built again
  const kept = new Map(), ids = new WeakMap(); let serial = 0;
  const idOf = (w) => { let i = ids.get(w); if (!i) ids.set(w, (i = ++serial)); return i; };
  const broken = (w) => !!(W.wearK && G.Dur && G.Dur.wears(w) && W.wearK(w) <= 0);
  const keyOf = (w) => { let k = idOf(w) + '|' + w.def.id + '|' + (w.ver || 0) + (broken(w) ? 'x' : ''); const a = w.atts; for (const s in a) { const v = a[s]; if (v) k += '|' + s + (v.id || v); } return k; };
  function buildLeft(w) {
    const key = keyOf(w); let m = kept.get(key);
    if (m) { if (L.M !== m) { kept.delete(key); kept.set(key, m); } return m; }
    m = W.buildGun(w.def, w.atts || {}, false); m.group.visible = false;
    if (G.WearLook && G.Dur && G.Dur.wears(w)) { try { G.WearLook.dress(w, m.group); } catch (e) { console.warn('dualview wear', e); } }
    kept.set(key, m);
    if (kept.size > 3) { const [k0, m0] = kept.entries().next().value; kept.delete(k0); m0.group.removeFromParent(); magsOff(m0); if (G.WearLook) G.WearLook.free(m0.group); }
    return m;
  }
  DV.build = buildLeft;
  // a hand closed on the grip of M, its sleeve to be turned with the elbow
  function handFor(M, right) {
    const X = G.GFX, H = X && X.Hand, m = W.mats; if (!H || !m) return null;
    const a = X.HAND_WRIST, s = right ? 1 : -1; let g = null, arm = null;
    if (right && M.rHand) { g = M.rHand; arm = g.children.find((o) => o.userData.arm) || null; }
    else {
      const hs = H.get('trig', right); g = new THREE.Group(); g.position.copy(M.grip).add(_v.set(0.005 * s, -0.01, 0));
      g.add(new THREE.Mesh(hs.hand, m.glove), new THREE.Mesh(hs.pad, m.gloveDk), new THREE.Mesh(hs.strap, m.gloveDk)); arm = W.armOn(g, right, a.dir, [1, 0.25, 0], undefined, a);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } }); M.group.add(g);
    }
    return { g, arm, p0: g.position.clone(), at: new V3(a.at[0] * s, a.at[1], a.at[2]), d0: new V3(a.dir[0] * s, a.dir[1], a.dir[2]).normalize(), a0: arm ? arm.quaternion.clone() : null };
  }
  const archOf = (d) => (d.base || d).arch || d.arch;
  // a side takes up a gun
  function take(S, M, w) {
    if (S.M === M && S.w === w) return;
    if (S.n === 'L' && S.M && S.M !== M) S.M.group.visible = false;
    dropOff(S); if (S.n === 'R' && S.M && S.M !== M) magsOff(S.M);   // (the right gun is built anew at every change: the old one's magazines go with it)
    S.M = M; S.w = w; S.arch = archOf(w.def); S.hold = HOLD[S.arch] || HOLD.rifle; S.shots = -1; S.k = S.kv = 0; S.slide = 0; S.rl = null; S.flash = 0; S.pend.length = 0; S.cased = undefined; S.shotAt = -9;
    S.off.fill(0); S.vel.fill(0);
    S.hand = M.dvHand || (M.dvHand = handFor(M, S.n === 'R'));
    if (!M.dv) { const mp = M.magBase || (M.mag && M.mag.position); M.dv = { bolt: M.bolt && (M.boltBase || M.bolt.position).clone(), mag: mp && mp.clone(), magR: M.mag && M.mag.rotation.clone(), out: false }; }
    try { if (G.GunLook && G.GunLook.anchors) { G.GunLook.anchors(M, w.def); G.GunLook.baseOf(M); } } catch (e) { /* (measured again at the next) */ }
    S.gw = G.GunWork ? G.GunWork.of(w.def) : null; S.plan = S.gw ? G.GunWork.plan(w.def, 60 / (W.stats(w).rpm || 60)) : null; M.gwP = null;
    if (S.n === 'L' && M.group.parent !== W.vmRoot) W.vmRoot.add(M.group);
    rest(S);
  }
  // where the wrist and the elbow are when the gun is just held: the forearm runs back to the elbow's place from wherever the hand goes
  function rest(S) {
    const h = S.hand; if (!h) return; const c = SIDE[S.n], H = S.hold;
    poseOf(S, S.pos, S.q, null); const sc = S.M.group.scale.x;
    S.wr0.copy(h.p0).add(h.at).multiplyScalar(sc).applyQuaternion(S.q).add(S.pos);
    _v.copy(h.d0).applyQuaternion(S.q); S.E0.copy(S.wr0).addScaledVector(_v, 0.27);
    _a.set(c.s * (H[0] + 0.1), -0.42, 0.02); S.E0.lerp(_a, 0.3);
  }
  const ZERO = new Float64Array(6);
  // the place and turn of a gun held so, off (six numbers, as HOLD's first six) laid over it. Turned about the grip, as a wrist turns it.
  // (a narrow screen: both nearer the middle; a very wide one: a little further out, no further than the eye takes in)
  function poseOf(S, p, q, off) {
    const H = S.hold, c = SIDE[S.n], s = c.s, asp = W.vmCam ? clamp(W.vmCam.aspect / 1.78, 0.72, 1.12) : 1, o = off || ZERO;
    p.set(s * ((H[0] + c.dx) * asp + o[0]), H[1] + c.dy + o[1], H[2] + c.dz + o[2]);
    _e.set(H[4] + o[3], s * (H[3] - o[4]), -s * (H[5] + c.dr + o[5]), 'YXZ'); q.setFromEuler(_e);
    _a.copy(S.M.grip).multiplyScalar(S.M.group.scale.x); _b.copy(_a).applyQuaternion(q); p.add(_a).sub(_b);
  }

  // ------------------------------------------------ loading with one hand
  // the steps of each kind as they are heard: out, in, and the bolt let go (audio.js, weapons.js)
  const MARK = { p: [0.12, 0.62, 0.84], s: [0.12, 0.62, 0.93], r: [0.12, 0.62, 0.84], d: [0.12, 0.62, 0.84], h: [0.14, 0.62, 0.93], b: [0.3, 0.54, 0.8], c: [0.22, 0.45, 0.86], t: [0.06, 0.25, 0.86] };
  const SEQ = { mag: [0.15, 0.6, 0.85], bolt: [0.12, 0.5, 0.85], box: [0.3, 0.65, 0.9], tube: [0.2, 0.7, 0.9], tank: [0.15, 0.6, 0.85], cell: [0.15, 0.55, 0.85], cyl: [0.18, 0.45, 0.9] };
  const WAY = { pistol: 'pistol', revolver: 'cyl', lmg: 'box', minigun: 'box', sniper: 'rifle', crossbow: 'bow', rocket: 'box', gl: 'tube', harpoon: 'tube', flame: 'box', shotgun: 'shells' };
  function marks(S) { const c = G.sfx && G.sfx.reloadInfo && S.w.reloadPlan ? G.sfx.reloadInfo.RLC[S.arch] : null; return (c && MARK[c]) || SEQ[(W.stats(S.w) || {}).reloadSeq] || SEQ.mag; }
  // keys: [t, x out, y, z, up, out (the muzzle), over (the top, away from the middle)]. o, i, r: the steps
  const K = (DV.K = {
    // a magazine. R: rolled over and flicked, it flies out to the middle; the gun down onto the next one, stood in the belt; up, and the
    // bolt let go with a snap of the wrist
    rifleR: (o, i, r) => [[0], [o - 0.045, 0.0, 0.035, 0.03, 0.26, 0.02, 0.5], [o + 0.025, 0.015, 0.0, 0.02, 0.02, 0.05, 0.85], [o + 0.17, 0.03, -0.1, 0.05, 0.42, 0.08, 0.3], [i - 0.1, 0.03, -0.095, 0.05, 0.46, 0.08, 0.12], [i, 0.03, -0.175, 0.045, 0.42, 0.06, 0.1], [i + 0.06, 0.03, -0.155, 0.05, 0.46, 0.06, 0.12], [r - 0.05, 0.0, -0.01, 0.04, 0.34, 0.0, 0.4], [r + 0.03, 0.0, -0.03, -0.015, 0.1, 0.0, 0.22], [1]],
    // L: tipped on its other side, the empty one shaken out and away; the muzzle let down across the body and the gun drawn in onto a
    // magazine that stands out from the chest; the bolt run on the vest's edge
    rifleL: (o, i, r) => [[0], [o - 0.05, 0.02, 0.05, 0.05, 0.42, 0.1, -0.35], [o + 0.03, 0.045, 0.02, 0.0, 0.3, 0.2, -0.75], [o + 0.19, -0.01, -0.06, -0.02, -0.28, -0.12, -0.25], [i - 0.11, -0.03, -0.075, -0.035, -0.5, -0.2, 0.05], [i, -0.035, -0.12, 0.05, -0.56, -0.2, 0.1], [i + 0.07, -0.03, -0.1, 0.04, -0.5, -0.18, 0.1], [r - 0.07, 0.01, -0.06, 0.06, 0.1, 0.06, 0.55], [r + 0.02, 0.015, -0.05, -0.02, 0.16, 0.05, 0.45], [1]],
    pistolR: (o, i, r) => [[0], [o - 0.05, -0.01, 0.045, 0.02, 0.55, 0.0, 0.25], [o + 0.03, 0.0, 0.03, 0.0, 0.3, 0.05, 0.45], [o + 0.17, 0.02, -0.08, 0.05, 0.3, 0.05, 0.15], [i - 0.1, 0.02, -0.075, 0.05, 0.28, 0.05, 0.05], [i, 0.02, -0.14, 0.05, 0.26, 0.05, 0.03], [i + 0.07, 0.02, -0.12, 0.05, 0.34, 0.05, 0.05], [r - 0.06, -0.01, 0.01, 0.03, 0.5, 0.0, 0.1], [r + 0.03, 0, -0.005, -0.03, 0.02, 0, 0.05], [1]],
    pistolL: (o, i, r) => [[0], [o - 0.05, 0.03, 0.03, 0.05, 0.3, 0.15, -0.5], [o + 0.03, 0.05, 0.0, 0.0, 0.2, 0.28, -0.95], [o + 0.19, 0.0, -0.07, 0.02, -0.1, -0.1, -0.4], [i - 0.1, -0.03, -0.065, 0.0, -0.3, -0.25, -0.05], [i, -0.035, -0.115, 0.06, -0.36, -0.25, 0.0], [i + 0.07, -0.03, -0.1, 0.05, -0.3, -0.2, 0.0], [r - 0.07, 0.01, -0.04, 0.06, 0.25, 0.05, 0.5], [r + 0.02, 0.01, -0.03, -0.02, 0.05, 0.05, 0.35], [1]],
    // a cylinder: thrown out to the side, the cases shaken out of it with the muzzle up, turned down over the loader, flicked shut
    cylR: (o, i, r) => [[0], [o - 0.14, 0.0, 0.02, 0.02, 0.2, 0.02, -0.3], [o - 0.06, 0.015, 0.01, -0.04, 0.62, 0.0, 0.1], [o, 0.02, 0.0, -0.09, 0.95, 0.0, 0.15], [o + 0.05, 0.02, -0.03, -0.085, 0.9, 0.0, 0.15], [i - 0.07, 0.02, -0.06, 0.03, -0.35, 0.0, 0.15], [i, 0.02, -0.125, 0.04, -0.55, 0.0, 0.1], [i + 0.15, 0.02, -0.12, 0.045, -0.55, 0.0, 0.1], [r - 0.08, 0.0, -0.01, 0.03, 0.25, -0.02, -0.25], [r + 0.02, 0.01, 0.0, 0.0, 0.1, 0.02, 0.5], [1]],
    cylL: (o, i, r) => [[0], [o - 0.14, 0.02, 0.0, 0.03, 0.1, 0.05, 0.4], [o - 0.05, 0.02, 0.0, -0.03, 0.7, 0.05, 0.3], [o + 0.01, 0.025, 0.0, -0.09, 1.05, 0.05, 0.3], [o + 0.06, 0.025, -0.035, -0.085, 0.98, 0.05, 0.25], [i - 0.06, -0.02, -0.05, 0.02, -0.3, -0.2, 0.1], [i, -0.03, -0.1, 0.06, -0.6, -0.25, 0.1], [i + 0.14, -0.03, -0.095, 0.065, -0.6, -0.25, 0.1], [r - 0.09, 0.02, 0.0, 0.05, 0.2, 0.1, 0.55], [r + 0.02, 0.0, 0.01, 0.01, 0.15, 0.0, -0.35], [1]],
    // a box or a tank: too heavy to flick - the gun let down on its side against the hip and lifted off it; set down on the next with its
    // whole weight, and settled
    boxR: (o, i, r) => [[0], [o - 0.07, 0.01, -0.01, 0.04, 0.16, 0.05, 0.45], [o + 0.03, 0.02, 0.02, 0.03, 0.26, 0.05, 0.6], [o + 0.16, 0.03, -0.06, 0.05, 0.3, 0.08, 0.25], [i - 0.1, 0.03, -0.05, 0.05, 0.32, 0.06, 0.1], [i, 0.03, -0.135, 0.05, 0.26, 0.05, 0.06], [i + 0.05, 0.03, -0.115, 0.05, 0.29, 0.05, 0.08], [i + 0.13, 0.03, -0.13, 0.05, 0.27, 0.05, 0.06], [r - 0.06, 0.0, -0.03, 0.06, 0.24, 0.0, 0.3], [r + 0.02, 0.0, -0.04, -0.01, 0.08, 0.0, 0.2], [1]],
    boxL: (o, i, r) => [[0], [o - 0.07, 0.03, -0.03, 0.05, -0.1, 0.08, -0.25], [o + 0.04, 0.03, 0.01, 0.04, 0.08, 0.12, -0.5], [o + 0.18, 0.0, -0.08, 0.02, -0.15, -0.1, -0.1], [i - 0.1, -0.01, -0.07, 0.0, -0.22, -0.15, 0.05], [i, -0.015, -0.14, 0.05, -0.3, -0.15, 0.1], [i + 0.06, -0.01, -0.12, 0.04, -0.26, -0.15, 0.1], [i + 0.14, -0.01, -0.13, 0.045, -0.28, -0.15, 0.1], [r - 0.06, 0.02, -0.06, 0.06, 0.12, 0.08, 0.4], [r + 0.02, 0.02, -0.06, -0.01, 0.1, 0.05, 0.3], [1]],
    // a tube: let down whole, its muzzle a little lower, onto the round that stands ready at the thigh, pressed home, brought up (tipped no further: the stock would come up into the view)
    tubeR: (o, i, r) => [[0], [o, 0.0, 0.02, 0.02, 0.2, 0.0, 0.15], [i - 0.12, 0.0, -0.09, -0.04, -0.3, -0.05, 0.2], [i - 0.02, 0.0, -0.13, -0.07, -0.44, -0.08, 0.15], [i + 0.03, 0.0, -0.215, -0.09, -0.47, -0.08, 0.12], [i + 0.14, 0.0, -0.195, -0.085, -0.45, -0.08, 0.12], [r - 0.1, 0.0, -0.01, 0.03, 0.22, 0.02, 0.2], [r + 0.02, 0.0, -0.035, -0.01, 0.06, 0.0, 0.1], [1]],
    tubeL: (o, i, r) => [[0], [o, 0.02, 0.0, 0.04, 0.1, 0.05, -0.2], [i - 0.12, -0.01, -0.06, 0.01, -0.28, -0.12, -0.1], [i - 0.01, -0.015, -0.12, -0.06, -0.42, -0.16, 0.0], [i + 0.04, -0.015, -0.205, -0.085, -0.45, -0.16, 0.0], [i + 0.15, -0.015, -0.185, -0.08, -0.43, -0.16, 0.0], [r - 0.08, 0.02, -0.02, 0.05, 0.16, 0.05, 0.35], [r + 0.02, 0.01, -0.04, -0.01, 0.05, 0.02, 0.2], [1]],
    // a crossbow: its nose set on the ground before the foot and the string drawn up with the whole arm, then a bolt taken from the belt
    bowR: (o, i, r) => [[0], [o, 0.0, -0.02, 0.0, -0.45, 0.0, -0.1], [o + 0.12, 0.0, -0.15, -0.12, -0.95, 0.0, -0.2], [i - 0.02, 0.0, -0.05, -0.05, -0.9, 0.0, -0.2], [i + 0.05, 0.0, -0.1, -0.07, -0.7, 0.0, -0.1], [r - 0.1, 0.02, -0.12, 0.05, 0.1, 0.05, 0.2], [r + 0.03, 0.0, -0.04, 0.01, 0.1, 0.0, 0.1], [1]],
    bowL: (o, i, r) => [[0], [o, 0.0, -0.01, 0.02, -0.35, -0.1, 0.1], [o + 0.14, -0.02, -0.135, -0.11, -0.8, -0.25, 0.1], [i, -0.02, -0.035, -0.04, -0.8, -0.25, 0.05], [i + 0.07, -0.02, -0.09, -0.07, -0.6, -0.2, 0.0], [r - 0.08, -0.03, -0.1, 0.06, -0.1, -0.2, 0.2], [r + 0.03, 0.0, -0.03, 0.0, 0.1, 0.0, 0.15], [1]],
  });
  // loaded shell by shell: how it is held all the while, and how it goes down for each (a pump gun's belly to the belt; a side by side
  // broken open, its breeches to the belt)
  const SHELL = (DV.SHELL = { pump: { R: [0.0, -0.075, 0.04, 0.2, 0.02, 0.75], L: [-0.02, -0.07, 0.03, -0.12, -0.14, -0.5] }, break: { R: [0.01, -0.03, 0.03, 0.38, 0.02, 0.15], L: [0.0, -0.045, 0.02, 0.3, -0.08, -0.15] } });
  const kv = new Float64Array(6), _six = new Float64Array(6);
  function keyAt(ks, t, out) {
    let i = 0; while (i < ks.length - 2 && t >= ks[i + 1][0]) i++;
    const a = ks[i], b = ks[i + 1], k = sm((t - a[0]) / Math.max(1e-4, b[0] - a[0]));
    for (let j = 0; j < 6; j++) { const x = a[j + 1] || 0; out[j] = x + ((b[j + 1] || 0) - x) * k; } return out;
  }

  // what falls and what stands ready: the empty magazine in the air, the next one on the belt (they share the magazine's own shapes)
  const _inv = new THREE.Matrix4();
  function copyOf(M) {
    const g = new THREE.Group(); M.group.updateMatrixWorld(true); _inv.copy(M.mag.matrixWorld).invert();
    M.mag.traverse((o) => { if (o.isMesh) { const c = new THREE.Mesh(o.geometry, o.material); c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(_inv, o.matrixWorld); c.frustumCulled = false; g.add(c); } });
    g.visible = false; W.vmRoot.add(g); return g;
  }
  const loose = (S) => !!(S.M.mag && S.rl && S.rl.way !== 'tube' && S.rl.way !== 'bow' && S.rl.way !== 'shells' && S.rl.way !== 'cyl' && !(S.M.mag.userData && S.M.mag.userData.spin));
  const magsOf = (M) => M.dvMags || (M.dvMags = { fall: copyOf(M), next: copyOf(M), v: new V3(), av: new V3(), t: 9 });
  function magsOff(M) { const g = M.dvMags; if (g) { g.fall.removeFromParent(); g.next.removeFromParent(); M.dvMags = null; } }
  function dropOff(S) { const g = S.M && S.M.dvMags; if (g) { g.fall.visible = g.next.visible = false; g.t = 9; } }
  const place = (o, src) => { src.updateWorldMatrix(true, false); src.matrixWorld.decompose(o.position, o.quaternion, o.scale); };   // (vmRoot stands at the origin of the view)

  function jolt(S, a, b, c, d, e, f) { const v = S.vel; v[0] += a; v[1] += b; v[2] += c; v[3] += d; v[4] += e; v[5] += f; }
  // the reload of a side this frame: where it has the gun (into kv), and what leaves it and comes into it. -> is there one
  function loading(S) {
    const w = S.w, M = S.M, rel = w.reloading && w.reloadDur > 0 ? clamp(1 - w.reloadT / w.reloadDur, 0, 1) : -1;
    if (rel < 0) { if (S.rl) { S.rl = null; if (M.dvMags) M.dvMags.next.visible = false; } return false; }
    const way = S.gw === 'pump' || S.gw === 'break' ? 'shells' : WAY[S.arch] || 'rifle';
    let r = S.rl; if (!r || rel < r.last - 0.02) {
      const m = marks(S); if (M.dvMags) M.dvMags.next.visible = false;
      r = S.rl = { last: rel, m, way, empty: w.reloadEmpty, out: rel > m[0] + 0.05, in: rel > m[1], rel: rel > m[2], ks: way === 'shells' ? null : K[way + S.n](m[0], m[1], m[2]), set: false, n: w.reloadIn || 0 };
    }
    const d = w.reloadDur, t = Math.min(1, rel + Math.min(0.06, 0.05 / d)), m = r.m, mg = loose(S) ? magsOf(M) : null, isR = S.n === 'R';
    if (way === 'shells') {
      const P = SHELL[S.gw][S.n], el = d - Math.max(0, w.reloadT), miss = w.reloadMiss || 1, per = w.reloadPer > 0 ? w.reloadPer : d * 0.85 / miss, n = Math.min(miss, Math.floor(el / per + 1e-9)), f = n < miss ? el / per - n : -1;
      const hold = up(el, 0, 0.16) * (f < 0 ? 1 - up(el - miss * per, 0, (d - miss * per) * 0.75) : 1);
      // (down to the belt for the shell, pressed on, and up off it)
      const dip = f < 0 ? 0 : Math.max(up(f, 0.4, 0.95), n > 0 ? 1 - up(f, 0, 0.25) : 0), odd = (n % 2 ? 1 : -1) * 0.02;
      for (let j = 0; j < 6; j++) kv[j] = P[j] * hold; kv[1] -= 0.062 * dip * hold; kv[2] += (isR ? 0.01 : 0.03) * dip * hold; kv[3] += (0.08 * dip + odd) * hold; kv[5] += odd * 2 * hold; kv[0] += odd * 0.3 * hold;
      if ((w.reloadIn || 0) > r.n) { r.n = w.reloadIn || 0; jolt(S, 0, -0.25, 0.1, 0.8, 0, isR ? 0.7 : -0.7); }
      if (S.gw === 'break' && !r.out && el > 0.2) { r.out = true; const s = W.stats(w); for (let i = 0; i < Math.min(2, miss); i++) DV.eject(S.n, s, i); jolt(S, 0, 0.1, 0, 1.4, 0, 0); }
      r.last = rel; return true;
    }
    keyAt(r.ks, t, kv);
    if (rel >= m[0] && !r.out) {
      r.out = true;
      if (mg) {
        // (off it goes, as the wrist threw it: towards the middle out of the right hand, outwards out of the left)
        const heavy = way === 'box' ? 0.4 : 1, rr = Math.random; M.mag.visible = true; place(mg.fall, M.mag); mg.fall.visible = true; mg.t = 0;
        mg.v.set((isR ? -0.34 : -0.3) * heavy, way === 'box' ? -0.2 : 0.16, way === 'box' ? 0.02 : -0.2); mg.av.set(3 + rr() * 3, 0, (isR ? 1 : -1) * (4 + rr() * 4)).multiplyScalar(heavy);
      }
      if (way === 'cyl') for (let i = 0; i < 4; i++) S.pend.push([0.025 * i, i]);
      jolt(S, 0, 0.12, 0.05, 0.7, 0, 0);
    }
    if (rel >= m[1] && !r.in) { r.in = true; if (isR) jolt(S, 0, -0.42, 0.06, 1.1, 0, 0.5); else jolt(S, 0.05, -0.2, 0.42, -0.9, 0.3, 0.5); if (M.dvMags) M.dvMags.next.visible = false; }
    if (rel >= m[2] && !r.rel) { r.rel = true; jolt(S, 0, -0.08, -0.35, -0.9, 0, isR ? -0.8 : 0.9); }
    // the next one stands where the gun will come down on it
    if (mg && r.out && !r.in && !r.set && rel > m[0] + 0.12) {
      r.set = true; const g = M.group, p = g.position.clone(), q = g.quaternion.clone(); keyAt(r.ks, m[1], _six); poseOf(S, g.position, g.quaternion, _six);
      M.mag.position.copy(M.dv.mag); M.mag.rotation.copy(M.dv.magR); g.updateMatrixWorld(true); place(mg.next, M.mag); g.position.copy(p); g.quaternion.copy(q); g.updateMatrixWorld(true); mg.next.visible = true;
    }
    r.last = rel; return true;
  }

  // ------------------------------------------------ its parts
  const LOCKS = { pistol: 1, smg: 1, rifle: 1, burst: 1, autoshotgun: 1, dmr: 1 };   // (held open on an empty magazine)
  function parts(S, dt) {
    const M = S.M, w = S.w, b = M.dv, r = S.rl, GL = G.GunLook, a = S.arch, t = now() - S.shotAt;
    if (M.tips && G.Carbine && G.Carbine.show) G.Carbine.show(M, G.Carbine.seen(w));
    if (M.mag && b.mag) {
      M.mag.position.copy(b.mag); M.mag.rotation.copy(b.magR); const swap = loose(S); M.mag.visible = !(swap && r.out && !r.in);
      if (swap && !r.out) M.mag.position.y -= 0.03 * up(r.last, r.m[0] - 0.03, r.m[0]);
    }
    if (M.barrels) { S.spin += dt * 40 * clamp((w.spin || 0) / (w.def.spinup || 0.7), 0, 1); M.barrels.rotation.z = S.spin; }
    S.work = S.workE = 0;
    if (S.gw) {
      const GW = G.GunWork, P = M.gwP || (M.gwP = S.plan), pt = w.pumpT === undefined ? -1 : now() - w.pumpT, el = w.reloading ? w.reloadDur - Math.max(0, w.reloadT) : 0; let tt = t, open = 0;
      if (S.gw === 'pump' && pt >= 0 && pt < 0.9 && w.pumpT > S.shotAt) tt = pt * (w.pumpK || 1) + P.at;
      if (S.gw === 'break') {
        open = w.reloading ? up(el, 0.03, 0.22) : 0; if (pt >= 0 && pt < 0.5) open = 1 - Math.pow(clamp(pt / (0.1 / (w.pumpK || 1)), 0, 1), 1.7);
        if (M.heads) M.heads.forEach((o, i) => { o.visible = w.reloading ? i < (w.reloadIn || 0) || i >= (w.reloadMiss || 0) || !(r && r.out) : true; });
      }
      if (S.gw === 'bolt' && r) { const A = 0.1 * w.reloadDur, Z = r.m[2] * w.reloadDur, k = clamp(w.reloadDur / 1.6, 0.4, 1), x = el < (A + Z) / 2 ? Math.min((el - A) / k + 0.37, 0.5) : Math.max((el - Z) / k + 0.58, 0.5); tt = Math.max(0, x) * P.u; }
      const SH = GW.shown(M, w.def, Math.max(0, tt), open); S.work = SH.k; S.workE = SH.e;
      if (S.cased === false && SH.k > 0.7) { S.cased = true; DV.eject(S.n, W.stats(w)); }
      return;
    }
    if (!M.bolt || !b.bolt) return;
    if (M.bolt.userData.spin) {
      if (!r && b.out) { b.out = false; if (GL) GL.unwork(M); }
      if (a === 'revolver' && r && GL && GL.PART) {
        const o = r.last, v = 1.32 * up(o, 0.03, 0.1) * (1 - Math.pow(clamp((o - (r.m[2] - 0.05)) / 0.05, 0, 1), 1.7)); GL.unwork(M); if (v > 0.01) GL.PART.crane(M, v); b.out = true;
      } else if (S.n === 'L' || W.stood) M.bolt.rotation.y += S.k * dt * 20;
      return;
    }
    const held = LOCKS[a] && ((r && r.empty && !r.rel) || (!r && w.mag <= 0 && !G.heatGun(w))) ? 1 : 0; S.slide = held ? 1 : U.damp(S.slide, 0, 60, dt);
    M.bolt.position.copy(b.bolt); M.bolt.position.z += Math.max(S.slide, clamp(S.k * 1.1, 0, 1)) * (a === 'pistol' ? 0.032 : 0.026);
  }

  // ------------------------------------------------ a flash for each muzzle
  let fl = null;
  function flashes() {
    if (fl) return fl; const F = W.flashParts && W.flashParts(); if (!F) return null; fl = { src: F };
    for (const n of ['R', 'L']) {
      const a = new THREE.Sprite(F.sprite.material.clone()), b = new THREE.Sprite(F.halo.material.clone()); a.material.map = F.sprite.material.map.clone();
      const jet = new THREE.Group(), inner = new THREE.Group(); jet.add(inner); const leaves = F.jet.userData.leaves.map((m) => { const q = new THREE.Mesh(m.geometry.clone(), m.material); q.frustumCulled = false; inner.add(q); return q; });
      a.visible = b.visible = jet.visible = false; W.vmScene.add(a, b, jet); fl[n] = { a, b, jet, inner, leaves };
    }
    return fl;
  }
  const cell = (f, k) => { const cx = k % 2, cy = Math.floor(k / 2); for (const m of f.leaves) { const uv = m.geometry.attributes.uv; uv.setXY(0, cx * 0.5 + 0.01, cy * 0.5 + 0.49); uv.setXY(1, cx * 0.5 + 0.49, cy * 0.5 + 0.49); uv.setXY(2, cx * 0.5 + 0.01, cy * 0.5 + 0.01); uv.setXY(3, cx * 0.5 + 0.49, cy * 0.5 + 0.01); uv.needsUpdate = true; } };
  const unlit = (f) => { f.a.visible = f.b.visible = f.jet.visible = false; };
  function flash(S, dt) {
    const F = flashes(); if (!F) return false; const f = F[S.n];
    if (!(S.flash > 0)) { unlit(f); return false; }
    S.flash -= dt; const M = S.M, mp = M.group.localToWorld(_v.copy(M.muzzle)), a = S.arch, heavy = a === 'shotgun' || a === 'autoshotgun' || a === 'sniper' || a === 'revolver', k = Math.floor(Math.random() * 4);
    const sz = (heavy ? 0.22 : a === 'smg' || a === 'pistol' ? 0.125 : 0.16) * S.flashS * (S.n === 'L' ? 0.94 : 1);
    f.a.position.copy(mp); f.b.position.copy(mp); f.jet.position.copy(mp); f.a.material.rotation = Math.random() * 6.28; f.a.material.map.offset.set((k % 2) * 0.5, Math.floor(k / 2) * 0.5);
    f.a.scale.setScalar(sz * (1.1 + Math.random() * 0.6)); f.b.scale.setScalar(sz * 2.9); M.group.getWorldQuaternion(f.jet.quaternion); f.inner.rotation.z = Math.random() * 6.28; cell(f, Math.floor(Math.random() * 4));
    f.jet.scale.set(sz * 0.75, sz * 0.75, sz * (heavy ? 3.2 : 2.3) * (0.75 + Math.random() * 0.5)); f.a.visible = f.b.visible = true; f.jet.visible = S.flashS > 0.5;
    F.src.light.position.set(mp.x * 0.3, mp.y + 0.13, mp.z + 0.24); F.src.light.intensity = 3; return true;   // (the light: between the two, on both of them)
  }

  // ------------------------------------------------ a shot
  function shot(S) {
    const a = S.arch, K0 = KICK[a] || KICK.rifle, c = SIDE[S.n], amp = K0[0] * c.kick, om = K0[1] * (S.n === 'L' ? 0.92 : 1), M = S.M, rr = Math.random; S.om = om; S.shotAt = now(); S.cased = S.gw && S.gw !== 'break' ? false : undefined;
    S.kv += amp * om / 0.46 * (0.88 + rr() * 0.24); S.twT = (rr() * 2 - 1) * 0.12 + S.s * -0.03; S.lx += (rr() * 2 - 1) * 0.004; S.climb = Math.min(1, S.climb + 0.09 * amp + 0.02);
    const sil = M.suppressed || S.w.def.trait === 'silent'; S.flash = a === 'flame' || a === 'crossbow' ? 0 : sil ? 0.02 : M.flashHider ? 0.03 : 0.05; S.flashS = sil ? 0.35 : M.flashHider ? 0.6 : 1;
  }
  // looked over (the key of it, gunlook.js), and the small doings of hands that wait: one wrist, then the other, never both at once
  const LOOK = {
    look: [3.6, [[0], [0.14, -0.05, 0.05, 0.05, 0.42, 0.3, -0.75], [0.36, -0.045, 0.055, 0.045, 0.46, 0.36, -0.7], [0.5, -0.03, 0.045, 0.04, 0.55, -0.15, 0.95], [0.68, -0.03, 0.04, 0.04, 0.5, -0.12, 0.9], [0.82, 0, -0.01, 0, 0.04, 0, 0.05], [1]], [[0], [0.24, 0.0, -0.02, 0.02, 0.05, 0, 0.1], [0.42, -0.03, 0.03, 0.05, 0.3, -0.3, 0.85], [0.6, -0.035, 0.035, 0.05, 0.34, -0.34, 0.8], [0.74, -0.04, 0.06, 0.06, 0.62, 0.35, -0.6], [0.88, -0.03, 0.05, 0.05, 0.5, 0.3, -0.55], [1]]],
    rest0: [1.7, [[0], [0.3, 0.005, 0.02, 0.02, 0.24, 0, 0.45], [0.55, 0, -0.008, 0, -0.05, 0, -0.05], [1]], [[0], [0.4, 0, -0.01, 0.01, -0.04, 0, 0], [1]]],
    rest1: [2, [[0], [0.5, 0, -0.006, 0.006, -0.03, 0, 0.04], [1]], [[0], [0.28, -0.01, 0.03, 0.03, 0.3, -0.16, 0.5], [0.52, -0.01, 0.028, 0.03, 0.28, -0.14, 0.42], [0.72, 0, -0.01, 0, -0.04, 0, -0.04], [1]]],
    rest2: [1.5, [[0], [0.25, -0.02, 0.01, 0.02, 0.1, 0.12, 0.1], [0.4, 0.004, 0.004, 0, 0, -0.02, 0], [1]], [[0], [0.3, -0.016, 0.004, 0.02, 0.06, 0.1, 0.1], [0.44, 0.006, 0, 0, 0, -0.02, 0], [1]]],
  };
  let lk = null;
  DV.look = function (rest) { if (lk || !was || R.rl || L.rl) return false; const q = LOOK[rest ? 'rest' + Math.floor(Math.random() * 3) : 'look']; lk = { q, t: 0, k: 1, out: false, rest: !!rest, n: R.shots + L.shots }; G.sfx.mech('grab', 0, rest ? 0.25 : 0.5); return true; };
  DV.looking = () => !!(lk && !lk.rest && !lk.out);
  function lookTick(dt) { if (!lk) return; lk.t += dt; if (!lk.out && (R.shots + L.shots !== lk.n || R.rl || L.rl || (G.GunLook && G.GunLook.why(false)) || (lk.rest && (G.player.speedH || 0) > 0.5))) lk.out = true; if (lk.out) lk.k -= dt / 0.12; if (lk.k <= 0 || lk.t >= lk.q[0]) lk = null; }
  // a second-order spring, in steps short enough for it -> SP
  const SP = { x: 0, v: 0 };
  function spring(x, v, tgt, om, z, dt) { const n = Math.max(1, Math.ceil(om * dt / 0.15)), h = dt / n; for (let i = 0; i < n; i++) { v += (om * om * (tgt - x) - 2 * z * om * v) * h; x += v * h; } SP.x = x; SP.v = v; }

  // ------------------------------------------------ each frame
  const B = { spr: 0, air: 0, fly: 0, sl: 0, gp: 0, ln: 0, la: 0, fire: 0, t: 0 }, o = new Float64Array(6), p0 = new V3(), q0 = new QT();
  let was = false;
  // the left hand is wanted for something: a throw, a thing in use, a skill
  DV.leftBusy = () => !!((G.CastAnim && G.CastAnim.busy && G.CastAnim.busy()) || (G.GrenHold && G.GrenHold.active && G.GrenHold.active()) || (W.anim && W.anim.throwT > 0) || (G.ItemAnim && (G.ItemAnim.busy() || G.ItemAnim.lower > 0.3)));
  DV.on = () => was;
  DV.model = (n) => (was ? (n === 'L' ? L.M : R.M) : null);
  function off() {
    if (L.M) L.M.group.visible = false; dropOff(L); dropOff(R); if (fl) { unlit(fl.R); unlit(fl.L); }
    const M = R.M; if (M && M === W.getModel()) { if (M.lHand && !(G.CastAnim && G.CastAnim.busy && G.CastAnim.busy())) M.lHand.visible = true; const h = R.hand; if (h && h.arm) h.arm.quaternion.copy(h.a0); if (G.GunLook && M.dv && M.dv.out) { M.dv.out = false; G.GunLook.unwork(M); } }
    if (R.M) magsOff(R.M); R.M = R.w = L.M = L.w = null; was = false;
  }
  DV.frame = function (dt) {
    const P = G.player, d = state(), M = W.getModel(), w = P && P.weapon, k = d ? sm(d.k === undefined ? (d.on ? 1 : 0) : d.k) : 0;
    const lw = k > 0.001 && D().left ? D().left() : null;
    if (!(k > 0.001) || !M || !w || !lw || P.meleeMode || W.stood) { if (was) off(); return; }
    dt = dt > 0 ? Math.min(dt, 0.05) : 0; was = true; B.t += dt;   // (no time told: none gone by. One bad frame would stay in every spring)
    take(R, M, w); take(L, buildLeft(lw), lw); L.M.group.visible = true;
    if (M.gw && M.rHand) { const g = M.gw; M.rHand.scale.setScalar(1); M.rHand.position.copy(R.hand.p0); M.rHand.rotation.set(0, 0, 0); if (g.h) g.h.g.visible = false; if (g.shell) g.shell.visible = false; g.on = false; }
    if (M.lHand) { if (k > 0.55) M.lHand.visible = false; else if (!(G.CastAnim && G.CastAnim.one > 0.02)) { M.lHand.visible = true; M.lHand.position.y -= 0.34 * k; } }
    // what the body does
    const firing = now() - R.shotAt < 0.35 || now() - L.shotAt < 0.35 ? 1 : 0, gr = P.grapple && (P.grapple.state === 'attached' || P.grapple.state === 'firing') ? 1 : 0;
    B.fire = U.damp(B.fire, firing, firing ? 22 : 6, dt); B.spr = U.damp(B.spr, P.sprinting || (G.Arrival && G.Arrival.noFight && G.Arrival.noFight()) ? 1 : 0, 9, dt); B.sl = U.damp(B.sl, P.sliding ? 1 : 0, 10, dt);
    B.air = U.damp(B.air, P.grounded ? 0 : clamp((P.vel.y || 0) * 0.01, -0.05, 0.05), 8, dt); B.fly = U.damp(B.fly, P.grounded ? 0 : 1, 6, dt); B.gp = U.damp(B.gp, gr, 10, dt);
    const oneL = (G.CastAnim && G.CastAnim.one > 0.01) || (G.GrenHold && G.GrenHold.active && G.GrenHold.active()) ? 1 : 0; B.la = U.damp(B.la, oneL, oneL ? 16 : 9, dt);
    const low = G.ItemAnim ? G.ItemAnim.lower || 0 : 0, CL = G.Classes, cs = CL && CL.state ? CL.state() : null, pop0 = clamp((cs && cs.dashPop) || 0, 0, 1);
    B.ln = U.damp(B.ln, CL && CL.dash ? CL.dash() * (1 - B.spr * 0.5) : 0, 5, dt);
    p0.copy(M.group.position); q0.copy(M.group.quaternion); lookTick(dt);
    let lit = false;
    for (const S of [R, L]) {
      const c = SIDE[S.n], s = S.s, wt = S.hold[6], st = d[S.n] || ZERO, isL = S.n === 'L', g = S.M.group, n = st.n || 0;
      if (S.shots >= 0 && n > S.shots) shot(S); S.shots = n;
      o.fill(0);
      // the breath and the small play of an arm that holds its gun alone: slow waves of its own
      const bt = B.t * (isL ? 0.83 : 1), b1 = Math.sin(bt * 1.45 * c.br + c.ph), b2 = Math.sin(bt * 0.61 + S.seed), b3 = Math.sin(bt * 2.3 + S.seed * 2);
      o[1] += b1 * 0.0035 + b3 * 0.0006; o[0] += b2 * 0.0025; o[3] += b1 * 0.008 * wt + b3 * 0.003; o[4] += b2 * 0.007; o[5] += b2 * 0.01 + b1 * 0.004;
      // the step: each arm swings against the other
      const bk = P.bobAmt || 0, ph = P.bobPhase + (isL ? Math.PI * 0.82 : 0), run = B.spr * (1 - B.fire), rf = B.spr * B.fire;
      o[0] += Math.cos(ph) * 0.009 * bk; o[1] -= Math.abs(Math.sin(ph + (isL ? 0.3 : 0))) * (isL ? 0.016 : 0.013) * bk; o[2] += Math.sin(ph) * 0.008 * bk; o[5] += Math.cos(ph) * 0.02 * bk * s; o[3] += Math.sin(ph * 2 + S.seed) * 0.008 * bk;
      // at a run: the right gun up by the shoulder, the left one low and out, both going with the arms (a big one low on both sides).
      // Firing at a run (全速射撃): both levelled and pushed on, shaken by it
      const big = clamp((wt - 0.75) / 0.3, 0, 1), sw = Math.sin(ph) * run;
      if (isL) { o[0] += 0.015 * run; o[1] -= (0.055 - 0.045 * big) * run; o[2] += 0.03 * run + 0.05 * sw; o[3] -= (0.34 - 0.26 * big) * run; o[4] -= (0.22 - 0.08 * big) * run; o[5] += 0.12 * run; }
      else { o[0] += (0.02 + 0.01 * big) * run; o[1] -= (0.035 - 0.01 * big) * run; o[2] += 0.05 * run + 0.045 * sw; o[3] += (0.5 - 0.62 * big) * run; o[4] -= (0.05 + 0.13 * big) * run; o[5] += 0.16 * run; }
      o[1] += (Math.sin(ph * 2) * 0.012 - 0.006) * rf; o[3] += Math.sin(ph) * 0.025 * rf; o[5] += Math.cos(ph) * 0.05 * rf; o[2] -= 0.015 * rf;
      // in the air the arms come up and open, the left one more; a landing drives them down, the left a moment later
      o[1] += -B.air * (isL ? 1.25 : 1) + 0.012 * B.fly * (isL ? 1.3 : 0.8); o[0] += 0.014 * B.fly * (isL ? 1.4 : 1); o[3] += 0.05 * B.fly * (isL ? 1.5 : 0.7); o[5] += 0.06 * B.fly * (isL ? 1.6 : 0.8);
      spring(S.land, S.lv, (P.landDip || 0) * 0.17 + (P.eyeOff || 0) * 0.1, isL ? 15 : 22, 0.6, dt); S.land = SP.x; S.lv = SP.v; o[1] += S.land; o[3] += S.land * 1.2;
      // in a slide both lie over to the same side, one high, one low
      o[1] += (isL ? 0.02 : -0.028) * B.sl; o[5] -= s * 0.34 * B.sl * (isL ? 0.8 : 1); o[3] += (isL ? 0.1 : -0.02) * B.sl;
      { const wl = P.wallLean ? P.wallLean() : 0; if (wl > 0) { const j = P.wj; o[0] -= s * j.r * 0.035 * wl; o[1] -= 0.03 * wl; o[2] += j.f * 0.03 * wl; o[5] -= s * j.r * 0.2 * wl; o[3] -= (0.05 - j.f * 0.07) * wl; } }
      // the sway after the mouse, the heavier the later
      const om = 17 / Math.sqrt(wt) * c.soft; spring(S.sx, S.sxv, W.anim ? W.anim.swayX : 0, om, 0.55, dt); S.sx = SP.x; S.sxv = SP.v; spring(S.sy, S.syv, W.anim ? W.anim.swayY : 0, om * 1.1, 0.6, dt); S.sy = SP.x; S.syv = SP.v;
      o[0] += s * S.sx * 1.1; o[1] += S.sy; o[4] -= s * S.sx * 2.2; o[3] += S.sy * 1.2; o[5] += -s * S.sx * 1.2;
      // the line to the hook: the left gun is turned out of its way
      o[0] += 0.03 * B.gp; o[5] += (isL ? 0.34 : 0.14) * B.gp; if (isL) { o[1] -= 0.03 * B.gp; o[3] += 0.12 * B.gp; }
      // 全力疾走: leaning into it as the gauge fills, a jolt in both hands the moment it is full, the right one first
      { const pj = Math.sin((isL ? Math.min(1, pop0 * 1.25) : pop0) * Math.PI) * (pop0 > 0 ? 1 : 0); o[2] -= 0.025 * B.ln + 0.04 * pj; o[1] -= 0.008 * B.ln - 0.014 * pj; o[3] -= 0.04 * B.ln - 0.1 * pj; o[5] += (isL ? 0.07 : 0.04) * pj; o[0] -= 0.008 * B.ln; }
      // the shots: back, the muzzle up, twisted a little, and a slow climb while it goes on
      spring(S.k, S.kv, 0, S.om, 0.66, dt); S.k = clamp(SP.x, -0.25, 1.6); S.kv = SP.x > 1.6 ? Math.min(0, SP.v) : SP.v; S.tw = U.damp(S.tw, S.twT, 60, dt); S.climb = Math.max(0, S.climb - dt * (isL ? 1.5 : 1.9)); S.lx = U.damp(S.lx, 0, 7, dt);
      { const kk = S.k, h = 0.8 + 0.25 * wt, cl = sm(S.climb); o[2] += kk * 0.05; o[1] += kk * 0.009 + cl * 0.007; o[3] += kk * 0.115 * h + cl * 0.045; o[4] += -s * S.tw * kk * 0.5 + cl * (isL ? 0.02 : 0.012); o[5] += -s * S.tw * kk * 1.2 + cl * (isL ? 0.06 : 0.035); o[0] += S.lx + kk * 0.004; }
      // loaded, worked by hand, drawn, put aside: through a spring as heavy as the gun
      const ld = loading(S); if (!ld) kv.fill(0);
      // (a pump or a bolt without a hand for it: the gun thrown up and snapped down, its slide goes by its own weight)
      if (S.workE > 0 || S.work > 0) { const e = S.workE, q = S.work; kv[1] += 0.022 * e - 0.05 * q; kv[3] += (isL ? 0.16 : 0.24) * e - 0.3 * q; kv[2] += 0.02 * q; kv[5] += (S.gw === 'bolt' ? 0.5 : isL ? -0.2 : 0.22) * e; }
      if (lk) { keyAt(lk.q[isL ? 2 : 1], lk.t / lk.q[0], _six); for (let j = 0; j < 6; j++) kv[j] += _six[j] * lk.k; }
      if (isL) { kv[1] -= 0.36 * B.la + 0.4 * (1 - k); kv[3] -= 0.5 * B.la + 0.7 * (1 - k); kv[0] += 0.05 * B.la; kv[2] += 0.06 * (1 - k); }
      const ot = W.anim && W.anim.throwT > 0 ? Math.sin(Math.min(1, W.anim.throwT / 0.4) * Math.PI) : 0; if (ot > 0) { kv[1] -= (isL ? 0.34 : 0.05) * ot; kv[3] -= (isL ? 0.5 : 0.1) * ot; }
      if (low > 0.001) { kv[1] -= (isL ? 0.4 : 0.34) * low; kv[3] -= 0.6 * low; kv[0] += 0.04 * low; }
      if (W.switchT > 0) { const q = Math.min(1, W.switchT / (W.switchMax || 0.35)), e = isL ? sm(Math.min(1, q * 1.35)) : q; kv[1] -= 0.27 * e; kv[3] += (isL ? -0.75 : 0.55) * e; kv[5] += (isL ? 0.3 : 0.5) * e; }
      if (W.anim && W.anim.melee > 0) { const q = Math.sin((1 - W.anim.melee / 0.42) * Math.PI); if (isL) { kv[1] -= 0.04 * q; kv[5] += 0.2 * q; } else { kv[2] -= 0.12 * q; kv[0] -= 0.08 * q; kv[4] -= 0.5 * q; kv[5] -= 0.4 * q; } }
      const om2 = (ld ? 26 : 22) / Math.pow(wt, 0.3) * c.soft; for (let j = 0; j < 6; j++) { spring(S.off[j], S.vel[j], kv[j], om2, 0.72, dt); S.off[j] = SP.x; S.vel[j] = SP.v; o[j] += SP.x; }
      poseOf(S, S.pos, S.q, o);
      if (isL || k > 0.999) { g.position.copy(S.pos); g.quaternion.copy(S.q); } else { g.position.lerpVectors(p0, S.pos, k); g.quaternion.copy(q0).slerp(S.q, k); }
      if (isL || k > 0.4) parts(S, dt);
      g.updateMatrixWorld(true); arm(S, isL ? 1 : k);
      for (let i = S.pend.length - 1; i >= 0; i--) if ((S.pend[i][0] -= dt) <= 0) DV.eject(S.n, CASES, S.pend.splice(i, 1)[0][1]);
      const mg = S.M.dvMags; if (mg && mg.fall.visible) { mg.t += dt; mg.v.y -= 3.4 * dt; mg.fall.position.addScaledVector(mg.v, dt); mg.fall.rotateX(mg.av.x * dt); mg.fall.rotateZ(mg.av.z * dt); if (mg.t > 0.9 || mg.fall.position.y < -0.75) mg.fall.visible = false; }
      if (flash(S, dt)) lit = true;
    }
    if (fl) { const F = fl.src; F.sprite.visible = F.halo.visible = F.jet.visible = false; if (!lit) F.light.intensity = 0; }
  };
  const CASES = { sound: 'case' };
  // the forearm from the cuff to its elbow: the elbow goes some of the way with the hand, and the wrist bends no further than a wrist does
  function arm(S, k) {
    const h = S.hand; if (!h || !h.arm) return; const g = S.M.group; _q.copy(g.quaternion);
    _v.copy(h.p0).add(h.at).multiplyScalar(g.scale.x).applyQuaternion(_q).add(g.position); _a.copy(_v).sub(S.wr0).multiplyScalar(0.55).add(S.E0); _a.x = S.s > 0 ? Math.max(_a.x, 0.16) : Math.min(_a.x, -0.16);
    _a.sub(_v).applyQuaternion(_q.invert()).normalize(); const an = Math.acos(clamp(_a.dot(h.d0), -1, 1)), lim = 1.05; _q1.setFromUnitVectors(h.d0, _a); if (an > lim) _q1.slerp(ID, 1 - lim / an); if (k < 1) _q1.slerp(ID, 1 - k); h.arm.quaternion.copy(_q1).multiply(h.a0);
  }

  // behind the loading (warmup.js): a left hand closed on a trigger and its sleeve, which nothing else makes
  DV.hand = handFor;
  DV.warm = function () { const M = { group: new THREE.Group(), grip: new V3() }; handFor(M, false); return M.group; };

  // ------------------------------------------------ where a round and a case leave
  const _pp = new V3(), _qq = new QT(), _w = new V3(), _w2 = new V3();
  // (from where it is held, not from where the last shot threw it or a reload has it; and never from behind a wall it is pushed up against)
  DV.muzzle = function (n) {
    const S = n === 'L' ? L : R, cam = G.camera; let p;
    if (!was || !S.M) p = new V3(n === 'L' ? -0.2 : 0.2, -0.13, -0.75);
    else { poseOf(S, _pp, _qq, null); p = S.M.muzzle.clone().multiplyScalar(S.M.group.scale.x).applyQuaternion(_qq).add(_pp); p.z *= 0.9; }
    cam.localToWorld(p); cam.getWorldPosition(_w); _w2.copy(p).sub(_w); const l = _w2.length();
    if (G.world && l > 0.01) { _w2.divideScalar(l); const h = G.world.raycast(_w, _w2, l + 0.05); if (h) p.copy(_w).addScaledVector(_w2, Math.max(0.02, h.t - 0.06)); }
    return p;
  };
  // a spent case, up and back past the shoulder on its own side: out of the left gun it goes over the gun, not across the sights
  DV.eject = function (n, s, i) {
    const S = n === 'L' ? L : R, isL = n === 'L'; if (!s || !S.M || s.proj || s.flame || s.sound === 'tesla' || s.sound === 'rail' || s.sound === 'revolver') return; const M = S.M, brk = S.gw === 'break', r = Math.random, a = S.arch;
    const p = new V3().copy(M.ejector).multiplyScalar(M.group.scale.x).applyQuaternion(M.group.quaternion).add(M.group.position); if (brk) p.x += i ? 0.014 : -0.014; G.camera.localToWorld(p);
    const v = new V3(brk || s === CASES ? (r() - 0.5) * 0.6 : isL ? 0.35 + r() * 0.45 : 1.6 + r() * 0.9, s === CASES ? -0.3 : (isL ? 1.9 : 1.4) + r() * 0.7, (isL ? 1.3 : 0.25) + r() * 0.5).applyQuaternion(G.camera.quaternion); if (G.player.vel) v.add(G.player.vel);
    G.fx.casing(p, v, a === 'shotgun' || a === 'autoshotgun' ? 'shell' : a === 'pistol' || a === 'smg' || a === 'revolver' ? 'small' : 'rifle');
  };
  // (weapons.js throws out a case by the hand whose turn it is, js/dual.js; one worked by hand: as its slide comes back, parts())
  const ec = W.ejectCase, side = () => { const d = D(); return d && d.side && d.side() === 'L' ? 'L' : 'R'; };
  W.ejectCase = function (s, i) { if (!was) return ec.apply(W, arguments); const S = DV.sides[side()]; if (!S.gw) DV.eject(S.n, s, i); };
  // (js/dual.js calls frame while two are held; here the way back to one, and the guns put away for a blade)
  const an = W.animate; W.animate = function (dt) { an.apply(W, arguments); if (was && !G.Dual.on()) DV.frame(dt); };
  const rn = W.render; W.render = function () { if (was && (G.player.meleeMode || W.stood || !W.getModel())) off(); return rn.apply(W, arguments); };
})();
