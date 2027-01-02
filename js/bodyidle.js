'use strict';
// A figure standing about, seen from outside: a team-mate's (coop/body.js) and the class screen's (classes.js). Laid over the pose the
// figure took this frame (BI.apply) and taken off again before the next frame's (BI.undo), so the pose's own easing never sees it.
//   Standing: the breath in the chest and the shoulders, the weight gone from one leg to the other, the head looking about, and now and
//   then a small thing of the class's own. The feet stay where they were set on the ground: a body turned or pushed along steps after.
//   At ease (nothing near, no shot for a while): the weapon let down across the body, both hands on a long one.
//   Looking the weapon over (rp.lk): it is brought up before the face and turned, the head bent to it.
// Figure space: +z ahead, +y up, +x the weapon hand's side (avatar.js AV.stance). Plain numbers as there (AV.QM).
(function () {
  const AV = G.avatar; if (!AV || !AV.QM || !AV.reach2) return;
  const QM = AV.QM, BI = (G.BodyIdle = {}), TAU = Math.PI * 2;
  const EL = { priest: 0.12, mage: 0.16, heavy: 0.34 };   // (how far out the elbows stand: wide sleeves close, plate a little off)
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt)), wrap = (a) => a - Math.round(a / TAU) * TAU, rnd = (r) => r[0] + Math.random() * (r[1] - r[0]);
  // br: how deep and how quick the breath; sw: how far the hips go over (m), st: every so many s; ft: the feet [x, z, how far the toes
  // turn out]; lk: how far the head looks round, lt: how long at a time, ls: how quick; ln: leant forward; tn: the chest turned side on;
  // wv: swayed the while; g: its own small things, gt: every so many s
  const CL = {
    soldier: { br: [1, 1.7], sw: 0.028, st: [5, 9], ft: [[-0.14, 0.1, -0.1], [0.13, -0.07, 0.32]], lk: 0.55, lt: [2.5, 5], ls: 5, ln: 0.02, tn: 0.12, g: ['adjust', 'check', 'scan', 'heft'], gt: [6, 11] },
    assault: { br: [1.1, 2.4], sw: 0.036, st: [2.2, 4.5], ft: [[-0.16, 0.12, -0.12], [0.16, -0.1, 0.4]], lk: 0.6, lt: [1.2, 2.8], ls: 9, ln: 0.08, tn: 0.2, g: ['bounce', 'roll', 'neck', 'heft'], gt: [4, 8] },
    sniper: { br: [0.7, 1.2], sw: 0.014, st: [10, 16], ft: [[-0.1, 0.09, -0.08], [0.11, -0.05, 0.3]], lk: 0.8, lt: [4, 8], ls: 1.6, ln: 0, tn: 0.08, g: ['scan', 'check'], gt: [9, 15] },
    blade: { br: [0.65, 1.1], sw: 0.008, st: [12, 20], ft: [[-0.1, 0.13, 0], [0.11, -0.12, 0.35]], lk: 0.22, lt: [6, 12], ls: 2, ln: 0.01, tn: 0.28, g: ['bow', 'check', 'bow'], gt: [9, 15] },
    heavy: { br: [1.7, 1.3], sw: 0.04, st: [6, 10], ft: [[-0.19, 0.04, -0.28], [0.19, -0.04, 0.28]], lk: 0.4, lt: [3, 6], ls: 2.4, ln: 0.04, tn: 0.04, g: ['shrug', 'neck', 'heft'], gt: [6, 11] },
    mage: { br: [0.9, 1.4], sw: 0.016, st: [7, 12], ft: [[-0.1, 0.06, -0.1], [0.1, -0.04, 0.2]], lk: 0.45, lt: [3, 6], ls: 2.2, ln: 0, tn: 0.1, wv: 0.022, g: ['palm', 'tilt', 'scan'], gt: [7, 12] },
    grenadier: { br: [1.2, 1.8], sw: 0.034, st: [3.5, 7], ft: [[-0.16, 0.07, -0.18], [0.16, -0.05, 0.32]], lk: 0.65, lt: [1.8, 4], ls: 6, ln: 0.05, tn: 0.1, g: ['pat', 'roll', 'neck', 'check'], gt: [5, 9] },
    priest: { br: [0.85, 1.25], sw: 0.014, st: [9, 15], ft: [[-0.11, 0.06, -0.1], [0.11, -0.04, 0.22]], lk: 0.35, lt: [4, 8], ls: 1.9, ln: 0, tn: 0.06, wv: 0.01, g: ['bow', 'palm', 'scan'], gt: [8, 13] },
    engineer: { br: [1.1, 1.6], sw: 0.03, st: [4, 8], ft: [[-0.15, 0.08, -0.15], [0.15, -0.06, 0.34]], lk: 0.55, lt: [2, 4.5], ls: 4.5, ln: 0.05, tn: 0.1, g: ['pat', 'check', 'neck', 'heft'], gt: [5, 9] },
    para: { br: [0.95, 1.6], sw: 0.024, st: [4, 8], ft: [[-0.15, 0.1, -0.12], [0.15, -0.08, 0.36]], lk: 0.65, lt: [2, 4.5], ls: 4, ln: 0.03, tn: 0.14, g: ['scan', 'adjust', 'shrug', 'roll'], gt: [6, 11] },
  };
  BI.CL = CL;
  // How long each small thing lasts and what it does at u (0..1), written into o: the head's and the chest's turns (hx hy hz, cx cy cz),
  // the hands up (up), the hips down (dn), the shoulders' lift and their way round (sl, sr: [up, back]), the left hand somewhere else
  // (l: a place, lw: how far there)
  const bell = (u, a, b) => sm(u / a) * sm((1 - u) / b), LA = [-0.17, 1.79, 0.07], LP = [-0.1, 1.25, 0.34], LB = [-0.25, 1.02, 0.13], LB2 = [-0.29, 1.04, 0.2];
  const DO = {
    check: [2.4, (u, o) => { const e = bell(u, 0.25, 0.3); o.hx = 0.46 * e; o.hy = -0.12 * e; o.up = 0.06 * e; o.cx = 0.06 * e; }],
    heft: [1.6, (u, o) => { const e = u < 0.45 ? sm(u / 0.45) : 1 - sm((u - 0.45) / 0.22); o.up = 0.055 * e - 0.018 * bell(clamp((u - 0.55) / 0.45, 0, 1), 0.25, 0.7); o.dn = 0.012 * bell(clamp((u - 0.55) / 0.45, 0, 1), 0.25, 0.7); o.cx = -0.04 * e; }],
    neck: [2.3, (u, o) => { o.hz = 0.34 * bell(clamp(u / 0.52, 0, 1), 0.45, 0.45) - 0.3 * bell(clamp((u - 0.46) / 0.54, 0, 1), 0.45, 0.45); o.hx = 0.08 * bell(u, 0.3, 0.3); }],
    shrug: [2.2, (u, o) => { const e = u < 0.4 ? sm(u / 0.4) : 1 - sm((u - 0.4) / 0.18); o.sl[0] = o.sr[0] = 0.045 * e; o.cx = -0.07 * e + 0.05 * bell(clamp((u - 0.5) / 0.5, 0, 1), 0.3, 0.6); o.dn = 0.016 * bell(clamp((u - 0.5) / 0.5, 0, 1), 0.25, 0.7); }],
    roll: [2.0, (u, o) => { const a = clamp(u / 0.55, 0, 1), b = clamp((u - 0.4) / 0.6, 0, 1); o.sl[0] = 0.034 * Math.sin(a * Math.PI) * 1; o.sl[1] = 0.04 * Math.sin(a * TAU); o.sr[0] = 0.034 * Math.sin(b * Math.PI); o.sr[1] = 0.04 * Math.sin(b * TAU); o.cy = 0.1 * (Math.sin(b * Math.PI) - Math.sin(a * Math.PI)); }],
    bounce: [1.3, (u, o) => { const s = Math.sin(u * Math.PI * 3); o.dn = 0.026 * s * s * bell(u, 0.1, 0.1); o.up = 0.012 * s * s; }],
    bow: [4.2, (u, o) => { const e = bell(u, 0.3, 0.35); o.hx = 0.34 * e; o.cx = 0.05 * e; o.still = e; }],
    tilt: [2.8, (u, o) => { const e = bell(u, 0.3, 0.35); o.hz = 0.26 * e; o.hy = 0.2 * e; }],
    scan: [3.6, (u, o) => { const e = bell(u, 0.12, 0.15); o.hy = 0.75 * e * Math.sin((u * 1.25 - 0.125) * TAU * 0.8 - 0.6); o.cy = 0.12 * o.hy; o.look = e; }],
    adjust: [2.6, (u, o) => { const e = bell(u, 0.3, 0.32); o.l = LA; o.lw = e; o.hx = 0.12 * e + 0.05 * Math.sin(u * 24) * bell(u, 0.45, 0.45); o.hz = 0.07 * e; }],
    palm: [3.4, (u, o) => { const e = bell(u, 0.25, 0.28); o.l = LP; o.lw = e; o.hx = 0.36 * e; o.hy = -0.26 * e; o.look = e; }],
    pat: [2.0, (u, o) => { const e = bell(u, 0.25, 0.28), s = Math.max(0, Math.sin((u - 0.25) * TAU * 3)) * (u > 0.25 && u < 0.75 ? 1 : 0); o.l = [mix(LB[0], LB2[0], s), mix(LB[1], LB2[1], s), mix(LB[2], LB2[2], s)]; o.lw = e; o.hx = 0.3 * e; o.hy = -0.2 * e; }],
  };
  BI.DO = DO;
  // (what the left hand does by itself: not with a shield on it)
  const LEFT = { adjust: 1, palm: 1, pat: 1 };
  // How it is held at ease, and brought up to be looked at: the weapon hand (g), the way the weapon points (d: a barrel, a blade) and its
  // top or its edge (u); the left hand: how far along it (o), or where (l)
  const N = QM.nrm;
  const GUN = { long: { g: [0.17, 1.08, 0.2], d: N([-0.66, -0.36, 0.66]), u: [0.1, 0.9, 0.42], o: 1 }, short: { g: [0.07, 1.04, 0.28], d: N([-0.14, -0.78, 0.6]), u: [0, 0.6, 0.8], o: 0 }, big: { g: [0.24, 0.95, 0.08], d: N([-0.42, -0.2, 0.88]), u: [0, 1, 0.2], o: 1 }, one: { g: [0.27, 1.0, 0.16], d: N([-0.08, -0.52, 0.85]), u: [0, 0.85, 0.5], o: 0 } };   // (one: in the one hand, the other has something of its own)
  const GUNLOOK = { long: { g: [0.13, 1.27, 0.3], d: N([-0.74, 0.36, 0.56]), u: [0.3, 0.9, 0], o: 1 }, short: { g: [0.05, 1.36, 0.36], d: N([-0.6, 0.52, 0.6]), u: [0.4, 0.8, 0], o: 0 }, big: { g: [0.2, 1.12, 0.22], d: N([-0.7, 0.2, 0.68]), u: [0.2, 0.95, 0], o: 1 } };
  const L0 = [-0.3, 0.94, 0.06], MEL = {
    fist: { g: [0.29, 0.98, 0.14], l: [-0.29, 0.97, 0.12] }, knife: { g: [0.27, 0.99, 0.2], d: N([-0.15, 0.15, 0.97]), l: L0 }, one: { g: [0.3, 0.94, 0.15], d: N([-0.12, -0.36, 0.92]), l: L0 }, two: { g: [0.29, 0.93, 0.13], d: N([-0.08, -0.45, 0.88]), l: L0 },
    haft: { g: [0.21, 0.98, 0.2], d: N([-0.82, 0.46, 0.34]), o: 0.34 }, spear: { g: [0.3, 1.08, 0.18], d: N([-0.06, 0.96, 0.28]), l: L0 }, pole: { g: [0.27, 1.05, 0.2], d: N([-0.3, 0.92, 0.24]), l: L0 },
    shield: { g: [0.3, 0.95, 0.14], d: N([-0.1, -0.3, 0.94]), l: [-0.28, 0.97, 0.13] }, tower: { g: [0.3, 0.95, 0.14], d: N([-0.1, -0.1, 0.98]), l: [-0.35, 0.97, 0.2] },
  };
  const MELLOOK = {
    fist: { g: [0.11, 1.24, 0.34], l: [-0.11, 1.24, 0.34] }, knife: { g: [0.12, 1.28, 0.36], d: N([-0.55, 0.8, 0.2]), o: 0.14 }, one: { g: [0.15, 1.2, 0.34], d: N([-0.5, 0.84, 0.18]), o: 0.3 }, two: { g: [0.15, 1.18, 0.34], d: N([-0.62, 0.76, 0.2]), o: 0.36 },
    haft: { g: [0.2, 1.08, 0.3], d: N([-0.72, 0.66, 0.2]), o: 0.36 }, spear: { g: [0.26, 1.08, 0.28], d: N([-0.72, 0.62, 0.3]), o: 0.4 }, pole: { g: [0.24, 1.06, 0.3], d: N([-0.5, 0.8, 0.32]), o: 0.36 },
    shield: { g: [0.17, 1.16, 0.33], d: N([-0.35, 0.9, 0.25]), l: [-0.25, 1.02, 0.2] }, tower: { g: [0.22, 1.12, 0.3], d: N([-0.2, 0.92, 0.3]), l: [-0.35, 0.98, 0.21] },
  };
  const SHORT = { pistol: 1, revolver: 1, crossbow: 0 }, BIG = { minigun: 1, rocket: 1, flame: 1, harpoon: 1, lmg: 1 };
  BI.gunSize = (d) => (!d ? 'long' : SHORT[d.arch] ? 'short' : BIG[d.arch] ? 'big' : 'long');

  // ---- the figure's joints kept as they were before (st.sv), put back by undo
  const joints = (J) => [J.body, J.chest, J.head, ...J.arms.flatMap((a) => [a.sh, a.el, a.hand]), ...J.legs.flatMap((l) => [l.hip, l.kn])];
  function state(J) {
    if (J.bi) return J.bi;
    const L = joints(J);
    return (J.bi = { L, sv: L.map(() => new THREE.Quaternion()), bp: new THREE.Vector3(), sp: [new THREE.Vector3(), new THREE.Vector3()], on: false, w: 0, r: 0, lk: 0, lt: 0, br: Math.random() * TAU, side: 0, sTo: Math.random() < 0.5 ? -1 : 1, sT: 2 + Math.random() * 3,
      gy: 0, gx: 0, gyTo: 0, gxTo: 0, gT: 1 + Math.random() * 2, act: null, aT: 0, aN: 3 + Math.random() * 4, last: '', ft: null, yaw: 0, px: 0, pz: 0, wv: Math.random() * 9 });
  }
  BI.undo = function (J) {
    const s = J && J.bi; if (!s || !s.on) return; s.on = false;
    for (let i = 0; i < s.L.length; i++) s.L[i].quaternion.copy(s.sv[i]);
    J.body.position.copy(s.bp); J.arms[0].sh.position.copy(s.sp[0]); J.arms[1].sh.position.copy(s.sp[1]);
  };
  // it lies, kneels or falls: nothing of this is on it, nor comes back all at once after
  BI.off = function (J) { const s = J && J.bi; if (s) { s.w = s.r = s.lk = 0; s.ft = s.act = null; } };
  // stood there already, at ease (the class screen: no first step into it)
  BI.settle = function (J, cls) { const s = state(J), C = CL[cls] || CL.soldier; s.w = s.r = 1; s.ft = C.ft.map((f) => ({ x: f[0], z: f[1], a: f[2], x0: 0, z0: 0, a0: 0, u: 1, lift: 0 })); s.yaw = s.px = s.pz = 0; };
  // the small thing it does now, for the tests and the pictures (name, or nothing: which one)
  BI.act = (J, name) => { const s = state(J); if (name) { s.act = name; s.aT = 0; } return s.act; };

  const arr = (q) => [q.x, q.y, q.z, q.w], _Q = new THREE.Quaternion(), O = { sl: [0, 0], sr: [0, 0] };
  const put = (ob, q, k) => { _Q.set(q[0], q[1], q[2], q[3]); if (k >= 1) ob.quaternion.copy(_Q); else ob.quaternion.slerp(_Q, k); };
  // no further round than a wrist goes
  const wristTo = (q, a) => { const w = q[3] < 0 ? -1 : 1, ang = 2 * Math.acos(clamp(q[3] * w, -1, 1)); if (ang <= a) return q; const k = Math.sin(a / 2) / Math.sin(ang / 2); return [q[0] * w * k, q[1] * w * k, q[2] * w * k, Math.cos(a / 2)]; };
  // how far a gun reaches ahead of its grip (its model's -z), measured once
  function reachOf(w) {
    const u = w.userData; if (u.biFront !== undefined) return u.biFront;
    const m = new THREE.Matrix4(), inv = new THREE.Matrix4(), b = new THREE.Box3(), all = new THREE.Box3(); w.updateWorldMatrix(true, true); inv.copy(w.matrixWorld).invert();
    w.traverse((o) => { if (!o.isMesh || !o.geometry || !o.visible) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); all.union(b); });
    return (u.biFront = all.isEmpty() ? 0.4 : clamp(-all.min.z, 0.1, 0.9));
  }

  // o: still (standing on the ground, not a step), calm (the weapon let down, looking about), look (looking the weapon over), cls, w (the
  // weapon in its hand: the group in J.hold), H (a hand weapon's: AV.holdMelee), kind (AV.guardKind of it), size (BI.gunSize), left (the
  // left hand has something of its own; w2: a gun), yaw, x, z, sc (where the figure stands and which way: its feet are kept on the ground by it;
  // none: it stands on a stage), wide (how far round it looks)
  BI.apply = function (J, o, dt) {
    const s = state(J), C = CL[o.cls] || CL.soldier; dt = Math.min(dt, 0.1);
    s.w = clamp(s.w + (o.still ? dt / 0.22 : -dt / 0.12), 0, 1);
    s.r = clamp(s.r + (o.still && o.calm && !o.look ? dt / 0.5 : -dt / (o.look ? 0.4 : 0.14)), 0, 1);
    s.lk = clamp(s.lk + (o.look ? dt / 0.35 : -dt / 0.22), 0, 1); s.lt = s.lk > 0 ? s.lt + dt : 0;
    s.br += dt * C.br[1]; s.wv += dt;
    const w = sm(s.w), r = sm(s.r), lk = sm(s.lk), A = O;
    if (w <= 0 && lk <= 0 && r <= 0) { s.ft = null; s.act = null; return; }
    // ---- what is wanted now
    s.sT -= dt; if (s.sT <= 0) { s.sT = rnd(C.st); s.sTo = s.sTo > 0 ? -1 : 1; if (Math.random() < 0.2) s.sTo *= 0.2; }
    s.side = damp(s.side, o.still ? s.sTo : 0, 2.2, dt);
    A.hx = A.hy = A.hz = A.cx = A.cy = A.cz = A.up = A.dn = A.lw = A.still = A.look = 0; A.l = null; A.sl[0] = A.sl[1] = A.sr[0] = A.sr[1] = 0;
    const easy = o.still && o.calm && !o.look;
    if (!easy) { s.act = null; s.aN = Math.max(s.aN, 1.5); s.gT = 0.6; s.gyTo = s.gxTo = 0; }
    else {
      s.gT -= dt; if (s.gT <= 0) { s.gT = rnd(C.lt); const back = Math.random() < 0.3; s.gyTo = back ? 0 : (Math.random() * 2 - 1) * C.lk; s.gxTo = back ? 0 : (Math.random() - 0.4) * 0.2; }
      if (!s.act) { s.aN -= dt; if (s.aN <= 0) { const L = o.kind === 'shield' || o.kind === 'tower' ? C.g.filter((q) => !LEFT[q]) : C.g; let n, i = 0; do n = L[Math.floor(Math.random() * L.length)] || 'tilt'; while (n === s.last && ++i < 6); s.act = s.last = n; s.aT = 0; } }
      if (s.act) { const D = DO[s.act]; s.aT += dt; const u = s.aT / D[0]; if (u >= 1) { s.act = null; s.aN = rnd(C.gt); } else D[1](u, A); }
    }
    s.gy = damp(s.gy, s.gyTo * (1 - A.still) * (1 - (A.look || 0)), C.ls, dt); s.gx = damp(s.gx, s.gxTo * (1 - A.still), C.ls, dt);
    // ---- kept as it was
    s.on = true; for (let i = 0; i < s.L.length; i++) s.sv[i].copy(s.L[i].quaternion); s.bp.copy(J.body.position); s.sp[0].copy(J.arms[0].sh.position); s.sp[1].copy(J.arms[1].sh.position);
    const K = AV.skel(J), b = Math.sin(s.br), b2 = Math.sin(s.br - 0.5), am = C.br[0] * (0.5 + 0.5 * Math.max(r, w * 0.4)) * (1 - 0.35 * A.still), wide = o.wide === undefined ? 1 : o.wide, ease = Math.max(r, lk);
    // ---- the feet: where the pose has them, then kept on the ground (dy, lx: the turn and the way gone in the figure's space, its x the
    // other way round from the root's - avatar.js buildFigure)
    const qb0 = arr(J.body.quaternion), P0 = [J.body.position.x, J.body.position.y, J.body.position.z];
    if (w > 0) {
      if (!s.ft) {
        s.ft = [0, 1].map((i) => { const h = arr(J.legs[i].hip.quaternion), kn = arr(J.legs[i].kn.quaternion), a = QM.add(K.hip[i], QM.rot(h, QM.add([0, -K.T1, 0], QM.rot(kn, [0, -K.T2, 0])))), p = QM.add(P0, QM.rot(qb0, a)); return { x: p[0], z: p[2], a: 0, x0: 0, z0: 0, a0: 0, u: 1, lift: Math.max(0, p[1] - 0.03) }; });
        s.yaw = o.yaw || 0; s.px = o.x || 0; s.pz = o.z || 0;
      }
      const dy = wrap(s.yaw - (o.yaw || 0)), th = o.yaw || 0, sc = o.sc || 1; let mx = ((o.x || 0) - s.px) / sc, mz = ((o.z || 0) - s.pz) / sc; s.yaw = o.yaw || 0; s.px = o.x || 0; s.pz = o.z || 0;
      if (mx * mx + mz * mz > 0.25 * dt * dt) mx = mz = 0;   // (carried along by the floor: the feet with it)
      const lx = mz * Math.sin(th) - mx * Math.cos(th), lz = mx * Math.sin(th) + mz * Math.cos(th), cd = Math.cos(dy), sd = Math.sin(dy);
      const turnIn = (f, x, z, a) => { const X = f[x], Z = f[z]; f[x] = X * cd - Z * sd - lx; f[z] = X * sd + Z * cd - lz; f[a] = wrap(f[a] - dy); };
      for (let i = 0; i < 2; i++) {
        const f = s.ft[i], q = s.ft[1 - i], T = C.ft[i]; turnIn(f, 'x', 'z', 'a'); if (f.u < 1) turnIn(f, 'x0', 'z0', 'a0');
        const off = Math.hypot(T[0] - f.x, T[1] - f.z), da = Math.abs(wrap(T[2] - f.a));
        if (f.u >= 1 && (q.u >= 1 || q.u > 0.75) && (off > 0.06 || da > 0.4)) { f.u = 0; f.x0 = f.x; f.z0 = f.z; f.a0 = f.a; f.far = Math.min(1, 0.45 + off * 3); }
        if (f.u < 1) { f.u = Math.min(1, f.u + dt / 0.3); const k = sm(f.u); f.x = mix(f.x0, T[0], k); f.z = mix(f.z0, T[1], k); f.a = f.a0 + wrap(T[2] - f.a0) * k; f.lift = 0.05 * f.far * Math.sin(k * Math.PI); } else f.lift = damp(f.lift, 0, 14, dt);
      }
    }
    // ---- the hips and the chest over them
    const wv = C.wv ? Math.sin(s.wv * 0.8) * C.wv : 0, wv2 = C.wv ? Math.sin(s.wv * 0.53 + 1) * C.wv : 0, sd2 = s.side * w;
    const roll = -sd2 * 0.05 * (C.sw / 0.03), tn = C.tn * r;
    J.body.position.x += sd2 * C.sw + wv2 * 0.6 * w; J.body.position.y += (-0.012 - Math.abs(sd2) * 0.007 - A.dn) * w + b * 0.003 * am;
    const qb = QM.mul(QM.eul((C.ln * r + wv * 0.7) * w, 0, roll * w), qb0); put(J.body, qb, 1);
    const qc = QM.mul(arr(J.chest.quaternion), QM.eul(-b * 0.022 * am + A.cx + 0.1 * lk, tn + A.cy + s.gy * wide * 0.16 * r, -roll * 1.35 * w + wv2 * 0.8 * w + A.cz)); put(J.chest, qc, 1);
    J.arms.forEach((a, i) => { const e = i ? A.sr : A.sl; a.sh.position.y += (b * 0.006 * am + e[0]) / K.cs; a.sh.position.z -= e[1] / K.cs; });
    // ---- the legs under them, the feet where they are
    const PB = [J.body.position.x, J.body.position.y, J.body.position.z], qbI = QM.inv(qb);
    if (w > 0) for (let i = 0; i < 2; i++) {
      const f = s.ft[i], R = AV.reach2(K.hip[i], QM.rot(qbI, QM.sub([f.x, 0.03 + f.lift, f.z], PB)), K.T1, K.T2, QM.rot(qbI, [Math.sin(f.a), 0, Math.cos(f.a)]), 1);
      put(J.legs[i].hip, R.q, w); put(J.legs[i].kn, QM.eul(R.x, 0, 0), w);
    }
    // ---- the head: the chest's turn taken out of it, then where it looks
    const hx = b * 0.012 * am + (s.gx * wide + A.hx) * r - A.cx * 0.6 + 0.5 * lk, hy = -tn * 0.9 + (s.gy * wide * 0.84 + A.hy) * r - 0.12 * lk;
    put(J.head, QM.mul(arr(J.head.quaternion), QM.mul(QM.eul(0, hy, 0), QM.eul(hx, 0, A.hz * r + roll * 0.35 * w))), 1);
    // ---- the arms
    if (ease <= 0) return;
    const mel = o.kind !== undefined && o.kind !== null, a = mel ? MEL[o.kind] || MEL.one : o.left ? GUN.one : GUN[o.size] || GUN.long, c = mel ? MELLOOK[o.kind] || MELLOOK.one : GUNLOOK[o.size] || GUNLOOK.long, m = lk / Math.max(r, lk);
    const p3 = (p, q) => [mix(p[0], q[0], m), mix(p[1], q[1], m), mix(p[2], q[2], m)], by = b2 * 0.006 * am + A.up * r;
    const tw = Math.sin(clamp((s.lt - 0.5) / 2.4, 0, 1) * TAU) * lk;   // (looked over: rolled one way, then the other)
    const qbc = QM.mul(qb, qc), qbcI = QM.inv(qbc), toC = (p) => QM.sc(QM.sub(QM.rot(QM.inv(qc), QM.rot(qbI, QM.sub(p, PB))), K.chest), 1 / K.cs);
    const arm = (i, p, k) => {
      const sh = J.arms[i].sh.position, R = AV.reach2([sh.x, sh.y, sh.z], toC(p), K.L1, K.L2, QM.rot(qbcI, [(i ? 1 : -1) * (EL[o.cls] || 0.24), -1, -0.85]), -1);   // (the elbows hang by the sides, a little behind)
      put(J.arms[i].sh, R.q, k); put(J.arms[i].el, QM.eul(R.x, 0, 0), k); return QM.mul(qbc, QM.mul(R.q, QM.eul(R.x, 0, 0)));
    };
    const g = p3(a.g, c.g); g[1] += by; g[0] += sd2 * C.sw * 0.7;
    const q1 = arm(1, g, ease); let d = null, grip = g;
    if (a.d && c.d && o.w) {
      d = N(p3(a.d, c.d)); let u;
      const wq = arr(o.w.quaternion); let W;
      if (mel) {
        if (o.H && o.H.b) { u = [0, 0, 1]; if (Math.abs(QM.dot(u, d)) > 0.9) u = [0, -1, 0]; const eb = N(QM.sub(o.H.e, QM.sc(o.H.b, QM.dot(o.H.e, o.H.b)))), E = N(QM.sub(u, QM.sc(d, QM.dot(u, d)))); W = QM.mul(QM.basis(QM.cross(d, E), d, E), QM.inv(QM.basis(QM.cross(o.H.b, eb), o.H.b, eb))); }
      } else { u = p3(a.u, c.u); u = N(QM.sub(u, QM.sc(d, QM.dot(u, d)))); W = QM.basis(QM.cross(d, u), u, QM.sc(d, -1)); }
      if (W) {
        if (lk > 0) { const h = tw * 0.45 / 2; W = QM.mul([d[0] * Math.sin(h), d[1] * Math.sin(h), d[2] * Math.sin(h), Math.cos(h)], W); }
        const h = wristTo(QM.mul(QM.inv(q1), QM.mul(W, QM.inv(wq))), 1.15); put(J.arms[1].hand, h, ease);
        const qh = QM.mul(q1, h); grip = QM.add(g, QM.rot(qh, QM.sc(K.hold, K.cs))); d = mel ? QM.rot(QM.mul(qh, wq), o.H.b) : QM.rot(QM.mul(qh, wq), [0, 0, -1]);
      }
    }
    // (the left hand: along the weapon, by the pistol's, or on its own)
    let l;
    if (o.left) l = [o.cls === 'heavy' ? -0.29 : -0.26, 0.98 + by, 0.16];
    else if (mel) { const at = (S) => (S.o && d ? QM.add(QM.add(grip, QM.sc(d, S.o)), [0, -0.02, 0]) : QM.add(S.l || L0, [0, by, 0])); l = p3(at(a), at(c)); }
    else if (a.o && d && o.w) l = QM.add(QM.add(grip, QM.sc(d, clamp(reachOf(o.w) * 0.5, 0.12, 0.34))), [0, -0.035, 0]);
    else l = QM.add(g, [-0.075, -0.02, 0.01]);
    if (A.lw > 0 && A.l && !o.left) { const k = A.lw * r; l = [mix(l[0], A.l[0], k), mix(l[1], A.l[1], k), mix(l[2], A.l[2], k)]; }
    const q0 = arm(0, l, ease);
    if (o.w2) { const e = N([0.1, -0.56, 0.82]), u0 = [0, 0.85, 0.5], v = N(QM.sub(u0, QM.sc(e, QM.dot(u0, e)))); put(J.arms[0].hand, wristTo(QM.mul(QM.inv(q0), QM.mul(QM.basis(QM.cross(e, v), v, QM.sc(e, -1)), QM.inv(arr(o.w2.quaternion)))), 1.15), ease); }   // (a gun in that hand too: dualbody.js)
    if (!o.left) put(J.arms[0].hand, [0, 0, 0, 1], ease);
  };
})();
