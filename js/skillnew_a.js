'use strict';
// ワイヤートラップ (sk_wire), 迫撃砲 (sk_mortar) and the ultimate 列車砲 (ult_train): what they do, what is seen and heard of them, and the arms.
// All three are set at several spots one after another before they go off (skillcast.js, an entry's pts). Their numbers are in data_items.js
// and ultimates.js; A.newCast below is asked by castSkill / castUlt for the ids it has.
//
// The pictures (VX.mortarGun, VX.wireSet, VX.wireHit, VX.wireSnap, VX.wireBind, VX.trainCall, VX.trainBlast) run by themselves once called and
// make their own sounds where they are, so that a call with the same arguments shows the same on another screen (VX.shared names them)
(function () {
  const SC = G.SkillCast, CH = G.CastHold, CA = G.CastAnim, KIT = CA.KIT, A = G.abilities, C = G.combat, U = G.U, V = U.V, VX = G.vfx;
  const { pOf, level } = SC.H, { mk, quiet } = CH;
  const P = () => G.player, rnd = (a, b) => a + Math.random() * (b - a), UP = V(0, 1, 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ceilAbove = (p, max) => { const h = G.world.raycast(V(p.x, p.y + 0.3, p.z), UP, max); return h ? h.point.y : null; };
  const floorOk = (x, y, z) => { const f = G.world.floorBelow(x, y, z); return f > -50 && f > (G.world.killY === undefined ? -9 : G.world.killY) + 1 ? f : null; };
  const blastK = () => 1 + (P().stats.explosionRadius || 0);
  A.newCast = A.newCast || {};
  VX.shared = VX.shared || [];
  VX.shared.push('mortarGun', 'wireSet', 'wireHit', 'wireSnap', 'wireBind', 'trainCall', 'trainBlast');

  // ---------------- what stands in the world for a while ----------------
  const live = [];
  const put = (o) => { if (G.scene) G.scene.add(o); return o; };
  const drop = (o) => { if (o && o.parent) o.parent.remove(o); };
  const upd0 = VX.update, clr0 = VX.clear, cnt0 = VX.liveCount;
  VX.update = function (dt) {
    upd0.apply(VX, arguments);
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; let ok = false; try { ok = e.update(dt); } catch (err) { console.error(err); } if (!ok) { if (e.dispose) e.dispose(); live.splice(i, 1); } }
  };
  VX.clear = function () { clr0.apply(VX, arguments); for (const e of live) if (e.dispose) e.dispose(); live.length = 0; wires.length = 0; strung.clear(); };
  VX.liveCount = () => cnt0.call(VX) + live.length;
  const wires = [], strung = new Map();   // (your own wires as they cut; every wire drawn here, by its name)

  // the metals of what stands in the world (made once; none of the area's own)
  const WM = {};
  const wm = (k, o, tex) => {
    if (WM[k]) return WM[k];
    const X = G.GFX, t = tex && X && X.itemTex ? X.itemTex(tex) : null;
    return (WM[k] = new THREE.MeshStandardMaterial(Object.assign({}, o, t ? { map: t.map, normalMap: t.normalMap, roughnessMap: t.orm } : {})));
  };
  const M = {
    olive: () => wm('olive', { color: 0x6a6c50, roughness: 0.85, metalness: 0.35 }, 'castIron'),
    iron: () => wm('iron', { color: 0x8a8880, roughness: 0.8, metalness: 0.7 }, 'castIron'),
    steel: () => wm('steel', { color: 0x9aa0a4, roughness: 0.42, metalness: 0.85 }),
    dark: () => wm('dark', { color: 0x101010, roughness: 1, metalness: 0.1 }),
  };
  const GE = {};
  const geo = (k, f) => GE[k] || (GE[k] = f());
  const part = (g, ge, m, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(ge, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); g.add(o); return o; };
  // a round bar between two points
  const bar = (g, m, a, b, r, r1, n) => {
    const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), o = new THREE.Mesh(new THREE.CylinderGeometry(r1 === undefined ? r : r1, r, l, n || 10), m);
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); o.quaternion.setFromUnitVectors(UP, d.divideScalar(l || 1)); g.add(o); return o;
  };
  const shade = (g) => { g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.raycast = () => {}; } }); return g; };

  // ================================================ 迫撃砲
  // A mortar bomb: 23 cm, its nose up at +y, the middle of its body at the origin: a drab body swelling out of a finned tail, a brass fuse
  function bombGeo() {
    return geo('bomb', () => {
      const L = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 18);
      return { body: L([[0.009, -0.06], [0.014, -0.05], [0.022, -0.026], [0.0272, 0.0], [0.0272, 0.02], [0.0265, 0.026], [0.0265, 0.031], [0.0272, 0.034], [0.024, 0.052], [0.0165, 0.074], [0.0135, 0.08]]),
        fuse: L([[0.0135, 0.08], [0.0138, 0.086], [0.0115, 0.089], [0.0105, 0.1], [0.006, 0.107], [0, 0.108]]), tail: L([[0, -0.118], [0.0085, -0.118], [0.0095, -0.112], [0.0085, -0.1], [0.0085, -0.062], [0.0095, -0.058]]),
        fin: new THREE.BoxGeometry(0.0165, 0.034, 0.0016), ring: new THREE.CylinderGeometry(0.0278, 0.0278, 0.0045, 18, 1, true) };
    });
  }
  function bomb(body, brass, steel) {
    const g = new THREE.Group(), B = bombGeo();
    part(g, B.body, body); part(g, B.fuse, brass); part(g, B.tail, steel); part(g, B.ring, brass, 0, 0.028, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; part(g, B.fin, steel, Math.cos(a) * 0.0165, -0.097, Math.sin(a) * 0.0165, 0, -a, 0); }
    return g;
  }
  // The mortar, its foot at the origin, laid towards -z: a ribbed round base plate, the tube on its ball, a collar with the two legs of its
  // stand, the traversing screw across them and the elevating one, a sight on the left. userData: tube (it slides back into its foot as it
  // fires), lay(e): set to an elevation e (rad), free(): its legs' own shapes let go
  const TUBE = 0.98;
  function mortarModel() {
    const g = new THREE.Group(), ol = M.olive(), ir = M.iron(), st = M.steel(), dk = M.dark();
    part(g, geo('mPlate', () => new THREE.CylinderGeometry(0.19, 0.205, 0.022, 24)), ir, 0, 0.016, 0.02);
    for (let i = 0; i < 3; i++) part(g, geo('mRib', () => new THREE.BoxGeometry(0.36, 0.02, 0.018)), ir, 0, 0.034, 0.02, 0, i * Math.PI / 3, 0);
    part(g, geo('mCup', () => new THREE.CylinderGeometry(0.045, 0.07, 0.05, 16)), ir, 0, 0.05, 0);
    const aim = new THREE.Group(); aim.position.set(0, 0.07, 0); g.add(aim);
    const tube = new THREE.Group(); aim.add(tube);
    const T = geo('mTube', () => new THREE.LatheGeometry([[0, -0.03], [0.022, -0.026], [0.03, -0.01], [0.032, 0.0], [0.043, 0.02], [0.043, 0.13], [0.0385, 0.14], [0.0385, 0.62], [0.041, 0.625], [0.041, 0.69], [0.0385, 0.695], [0.0385, TUBE - 0.05], [0.0425, TUBE - 0.045], [0.0425, TUBE - 0.008], [0.041, TUBE], [0.034, TUBE], [0.0325, TUBE - 0.02], [0.0325, TUBE - 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 22));
    part(tube, T, ol); part(tube, geo('mBore', () => new THREE.CircleGeometry(0.0325, 18)), dk, 0, TUBE - 0.16, 0, -Math.PI / 2, 0, 0);
    const col = new THREE.Group(); aim.add(col);
    part(col, geo('mCollar', () => new THREE.CylinderGeometry(0.05, 0.05, 0.045, 18)), ir, 0, 0.655, 0);
    part(col, geo('mCross', () => new THREE.CylinderGeometry(0.011, 0.011, 0.24, 10)), st, 0, 0.655, -0.062, 0, 0, Math.PI / 2);
    part(col, geo('mKnob', () => new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12)), ir, 0.13, 0.655, -0.062, 0, 0, Math.PI / 2);
    part(col, geo('mSight', () => new THREE.BoxGeometry(0.03, 0.055, 0.045)), dk, -0.1, 0.7, -0.05); part(col, geo('mEye', () => new THREE.CylinderGeometry(0.01, 0.01, 0.06, 10)), ir, -0.1, 0.735, -0.05, Math.PI / 2 - 0.5, 0, 0);
    const legs = new THREE.Group(); g.add(legs);
    const ud = g.userData; ud.tube = tube; ud.free = () => { for (const o of legs.children) if (o.geometry !== GE.mShoe) o.geometry.dispose(); };
    ud.lay = (e) => {
      aim.rotation.x = -(Math.PI / 2 - e); ud.free(); legs.clear();
      const c = V(0, 0.655, -0.062).applyEuler(aim.rotation).add(aim.position), y = c.y, z = c.z;
      bar(legs, ir, [0, y, z], [0, y * 0.52, z - 0.045], 0.017); bar(legs, st, [0, y * 0.56, z - 0.04], [0, y * 0.36, z - 0.06], 0.009);
      for (const s of [-1, 1]) {
        bar(legs, ol, [s * 0.018, y * 0.6, z - 0.04], [s * 0.23, 0.02, z - 0.15], 0.0145, 0.018); part(legs, geo('mShoe', () => new THREE.CylinderGeometry(0.035, 0.04, 0.014, 12)), ir, s * 0.234, 0.012, z - 0.152);
        bar(legs, st, [s * 0.1, y * 0.4, z - 0.09], [0, y * 0.4, z - 0.055], 0.007);
      }
      shade(legs);
    };
    ud.lay(1.2); return shade(g);
  }
  // its place by your feet: ahead at the left, nearer where something stands there; null over a drop
  function mortarPlace(f) {
    const p = P().pos, l = V(f.z, 0, -f.x), w = G.world;
    for (const [a, b] of [[1.3, 0.34], [1.05, 0.34], [0.8, 0.36], [0.55, 0.5], [0.1, 0.62], [0.35, -0.55], [0, 0]]) {
      const x = p.x + f.x * a + l.x * b, z = p.z + f.z * a + l.z * b, y = floorOk(x, p.y + 0.5, z);
      if (y === null || p.y - y > 6) continue;
      if (!a && !b) return V(x, y, z);
      if (Math.abs(y - p.y) < 0.7 && w.boxFree(x - 0.16, y + 0.08, z - 0.16, x + 0.16, y + 1.0, z + 0.16) && w.los(P().chestPos(), V(x, y + 0.7, z))) return V(x, y, z);
    }
    return null;
  }
  const POP = 0.2, EVERY = 0.4, FIRST = 1.0;   // (s after it goes off: the first bomb out of the tube; one after another; the first one landing)
  const elevOf = (d) => 1.36 - 0.42 * clamp(d / 40, 0, 1);
  // the mortar set down at c, laid along yaw at elevation e, sending n bombs up one after another (each let into the tube by the hand a
  // moment before), a wisp from its muzzle after; then taken down
  VX.mortarGun = function (c, yaw, e, n) {
    const g = put(mortarModel()), ud = g.userData, end = POP + EVERY * (n - 1) + 1.5; ud.lay(e); g.position.copy(c); g.rotation.y = yaw; g.visible = true;
    const dir = V(-Math.sin(yaw) * Math.cos(e), Math.sin(e), -Math.cos(yaw) * Math.cos(e)), mouth = V(c.x, c.y + 0.07, c.z).addScaledVector(dir, TUBE);
    const top = G.world.raycast(mouth, dir, 60), flying = [];
    let t = 0, shot = 0, kick = 0, down = false;
    G.sfx.make(c, 0.4, 0.8, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 420, 0.8]], g: 1, a: 0.002, d: 0.1, t: k.t + 0.07 }); for (const [f, v] of [[610, 0.16], [1480, 0.1], [2350, 0.05]]) k.tn({ t: k.t + 0.07, f0: k.vr(f, 0.03), f1: f * 0.98, g: v, a: 0.001, d: 0.12 }); k.nz({ f: [['bandpass', 2600, 4]], g: 0.3, a: 0.001, d: 0.03 }); });
    live.push({
      update(dt) {
        t += dt; kick = Math.max(0, kick - dt * 5);
        const in0 = Math.min(1, t / 0.09), out = clamp((t - end) / 0.22, 0, 1);
        g.position.y = c.y + 0.34 * (1 - in0) * (1 - in0); g.scale.setScalar(Math.max(0.001, 1 - out * out));
        if (!down && in0 >= 1) { down = true; G.fx.dust(V(c.x, c.y + 0.06, c.z), UP, 0x7a7060, 5); }
        if (!g.userData.gone && out > 0) { g.userData.gone = 1; G.fx.dust(V(c.x, c.y + 0.2, c.z), UP, 0x7a7060, 6); G.sfx.make(c, 0.25, 0.4, (k) => { k.nz({ f: [['bandpass', 1500, 3]], g: 0.5, a: 0.002, d: 0.05 }); k.tn({ f0: 540, f1: 500, g: 0.15, a: 0.001, d: 0.09 }); }); }
        ud.tube.position.y = -0.055 * kick * kick;
        g.rotation.z = 0.02 * Math.sin(t * 60) * kick;
        while (shot < n && t >= POP + EVERY * shot) { shot++; kick = 1; pop(); }
        if (shot && out <= 0 && Math.random() < dt * 14) G.fx.norm.spawn(mouth.x, mouth.y, mouth.z, rnd(-0.1, 0.1), rnd(0.3, 0.7), rnd(-0.1, 0.1), rnd(0.8, 1.4), 0.05, rnd(0.25, 0.4), 0.55, 0.53, 0.5, 0.2, -0.1, 0.8);
        for (const b of flying) {
          if (b.t < 0) continue; b.t += dt; b.d += 46 * dt; b.m.position.copy(mouth).addScaledVector(dir, b.d); b.m.rotation.y += dt * 9;
          const lim = top ? top.t : 26;
          if (b.d >= lim) { b.t = -1; b.m.visible = false; if (top) { VX.ceilSand(top.point, 0.8, 0.9); G.fx.dust(top.point, V(0, -1, 0), 0x7a7060, 6); } continue; }
          G.fx.norm.spawn(b.m.position.x, b.m.position.y, b.m.position.z, rnd(-0.15, 0.15), rnd(-0.1, 0.3), rnd(-0.15, 0.15), rnd(0.5, 0.9), 0.05, 0.3, 0.6, 0.58, 0.55, 0.22, -0.1, 1.2);
        }
        return out < 1;
      },
      dispose() { drop(g); for (const b of flying) drop(b.m); ud.free(); },
    });
    function pop() {
      const m = put(bomb(M.olive(), M.steel(), M.steel())); m.quaternion.setFromUnitVectors(UP, dir); m.position.copy(mouth); flying.push({ m, t: 0, d: 0 });
      G.fx.flash(mouth, 0xffb060, 26, 0.07, 7);
      for (let i = 0; i < 6; i++) G.fx.flame.spawn(mouth.x, mouth.y, mouth.z, dir.x * rnd(2, 6) + rnd(-0.7, 0.7), dir.y * rnd(2, 6), dir.z * rnd(2, 6) + rnd(-0.7, 0.7), rnd(0.05, 0.1), 0.1, 0.04, 3, 1.5, 0.6, 0.9, 0, 0);
      for (let i = 0; i < 14; i++) { const v = rnd(0.8, 5); G.fx.norm.spawn(mouth.x, mouth.y, mouth.z, dir.x * v + rnd(-0.8, 0.8), dir.y * v * 0.8, dir.z * v + rnd(-0.8, 0.8), rnd(0.7, 1.5), 0.12, rnd(0.6, 1.1), 0.62, 0.6, 0.56, 0.34, -0.12, 2.6); }
      for (let i = 0; i < 5; i++) { const a = rnd(0, 6.283); G.fx.norm.spawn(c.x + Math.cos(a) * 0.2, c.y + 0.05, c.z + Math.sin(a) * 0.2, Math.cos(a) * 1.6, 0.25, Math.sin(a) * 1.6, rnd(0.5, 0.9), 0.1, 0.55, 0.48, 0.44, 0.38, 0.32, -0.05, 2.6); }
      // (the bomb down the tube, a short scrape; then the hollow thump of the charge, the tube ringing dully after)
      G.sfx.make(mouth.clone(), 0.7, 0.95, (k) => {
        k.tn({ f0: k.vr(150, 0.05), f1: 52, g: 1, a: 0.002, d: 0.17 }); k.tn({ f0: k.vr(330, 0.04), f1: 210, g: 0.4, a: 0.002, d: 0.12, type: 'triangle' });
        k.nz({ buf: 'pink', f: [['bandpass', 420, 1.6, 230, 0.16]], g: 1.1, a: 0.002, d: 0.16 }); k.nz({ f: [['highpass', 1700]], g: 0.35, a: 0.001, d: 0.02 });
        k.nz({ buf: 'pink', f: [['bandpass', 900, 0.9, 380, 0.4]], g: 0.22, a: 0.03, d: 0.4 }); k.tn({ f0: k.vr(870, 0.02), f1: 860, g: 0.05, a: 0.002, d: 0.3 });
      }, 0.45);
    }
  };
  // (what the hand's motion goes by: how many it lets into the tube, and where its muzzle is)
  let feed = { n: 1, mouth: null };
  A.newCast.sk_mortar = function (sk, p, m, sc, place) {
    let at = (Array.isArray(place) ? place : place ? [place] : []).map((q) => q.at || q).slice(0, p.n);
    if (!at.length) { const a = SC.aimAt(MRANGE); if (!a.ok) return false; at = [a.p]; }
    const n = at.length, me = P(), mid = at.reduce((s, q) => s.add(q), V()).divideScalar(n), to = V(mid.x - me.pos.x, 0, mid.z - me.pos.z), f = to.lengthSq() > 1 ? to.clone().normalize() : level();
    const c = mortarPlace(level()), dmg = sc(p.dmg), rV = p.r * blastK(), area = G.game.area;
    feed = { n, mouth: null };
    if (c) { const e = elevOf(to.length()), yaw = Math.atan2(-f.x, -f.z); VX.mortarGun(c, yaw, e, n); feed.mouth = V(c.x, c.y + 0.07, c.z).addScaledVector(V(f.x * Math.cos(e), Math.sin(e), f.z * Math.cos(e)), TUBE); }
    for (let i = 0; i < n; i++) A.task(() => { if (!me.dead) me.addShake(0.12); }, POP + EVERY * i);
    // (each spot is marked from the first bomb on; what falls there comes through a roof, as 支援砲撃's shells do)
    at.forEach((q, i) => {
      const hit = FIRST + EVERY * i, cy = ceilAbove(q, 60), pt = q.clone();
      A.task(() => VX.shellIn(pt, rV, hit - POP, cy, 0.55), POP);
      A.task(() => { if (G.sfx.shellWhistle) G.sfx.shellWhistle(pt.clone(), 0.62, 0.55); }, hit - 0.62);
      if (cy !== null && cy > pt.y + 1) A.task(() => G.sfx.breakObj && G.sfx.breakObj(V(pt.x, cy, pt.z), 'stone'), hit - 0.28);
      A.task(() => { if (G.game.area !== area) return; C.explode(V(pt.x, pt.y + 0.4, pt.z), p.r, dmg, { src: 'skill', sk: 'sk_mortar', color: 0xff8a40, knock: 7, shake: 0.5 }); VX.shellBlast(pt, rV); }, hit);
    });
    return true;
  };
  const MRANGE = 40;
  const mortarSpot = (sk) => { const q = SC.aimAt(MRANGE), o = SC.ringAt(q.p, pOf(sk).r * blastK()); o.ok = q.ok; return o; };
  const mortarMark = (q, i, s) => {
    const r = pOf(s.sk).r * blastK(), y = P().yaw, rx = Math.cos(y), rz = -Math.sin(y), L = [{ pts: SC.ringPts(q.x, q.z, r, 36), y: q.y, closed: true, fade: Math.min(1, r * 0.4), k: 0.7 }];
    for (let j = 0; j <= i; j++) { const o = (j - i / 2) * 0.3, x = q.x + rx * o, z = q.z + rz * o; L.push({ pts: [[x + rz * 0.34, z - rx * 0.34], [x - rz * 0.34, z + rx * 0.34]], y: q.y, fade: 0, w: 0.09 }); }
    return L;
  };

  // ---------------- its arms ----------------
  // The bomb upright in the left fist, held by its body, its nose out over the thumb; nodded at each spot as it is told; then let into the
  // muzzle tail first, the hand snatched away as it goes, down for the next one and back over the muzzle, as many times as there are spots
  let handBomb = null;
  function heldBomb() {
    if (handBomb) return handBomb;
    const g = new THREE.Group(), b = bomb(mk('mbody', { color: 0x4c4e38, roughness: 0.62, metalness: 0.25 }), mk('mbrass', { color: 0xa88648, roughness: 0.38, metalness: 0.8 }), mk('msteel', { color: 0x777a78, roughness: 0.42, metalness: 0.75 }));
    b.rotation.z = Math.PI / 2; b.position.set(0.0, -0.05, -0.074); g.add(b); g.userData.b = b;
    return (handBomb = quiet(g));
  }
  const grip = (p, b, el) => ({ p, q: KIT.qHeld(b, [el[0] - p[0], el[1] - p[1], el[2] - p[2]], false), el });
  const BH = () => grip([0.175, -0.235, -0.47], [-0.1, 0.97, -0.2], [0.33, -0.42, -0.2]);
  const bombBack = (c) => { if (c.prop && c.prop.userData.b) { c.prop.visible = true; c.prop.userData.b.position.x = 0; } };
  CH.move('sk_mortar_aim', () => { const a = Object.assign(BH(), { f: 'hold' }); return { take: 0.26, a, start: { p: [0.24, -0.5, -0.26], q: a.q, f: 'hold', el: [0.4, -0.55, 0] }, from: { p: [0.2, -0.33, -0.4], q: a.q, f: 'hold', el: [0.36, -0.48, -0.12] }, prop: heldBomb, sway: 0.005, shake: [0.0006, 0.0006, 0.0006], tick: bombBack, body: { a: { d: 0.02, f: 0.008, p: -0.006 } } }; });
  // (a motion that comes back to the hold it began in, the last of its keys, and is held there breathing for as long as it takes)
  const heldOn = (mv, sw) => {
    const e = mv.main[mv.main.length - 1], b = mv.body[mv.body.length - 1]; mv.dur = 90;
    for (let t = e.t, i = 0; t < 90; i++) { t += 0.9 + 0.13 * (i % 3); const d = i % 2 ? sw * 0.4 : -sw; mv.main.push(Object.assign({}, e, { t, p: [e.p[0] + d * 0.4, e.p[1] + d, e.p[2]], e: 's', s: 0.0006 })); }
    mv.body.push(Object.assign({}, b, { t: 90 })); return mv;
  };
  CA.move('sk_mortar_put', () => {
    const a = BH(), b = grip([0.15, -0.205, -0.54], [-0.04, 0.72, -0.7], [0.32, -0.4, -0.22]);
    return heldOn({ hit: 0.09, prop: heldBomb, tick: bombBack, main: [Object.assign({ t: 0, f: 'hold' }, a), Object.assign({ t: 0.09, e: 'o' }, b), Object.assign({ t: 0.14, e: 'b' }, b), Object.assign({ t: 0.3, e: 's' }, a)],
      body: [{ t: 0, d: 0.02, f: 0.008, p: -0.006 }, { t: 0.09, d: 0.026, f: 0.02, p: -0.014 }, { t: 0.3, d: 0.02, f: 0.008, p: -0.006 }], jolt: [], snd: [[0, 'cl', 0.6]] }, 0.005);
  });
  // (where a point of the world stands before the hands' own camera, d m off)
  function inView(w, d) {
    const cam = G.camera, vc = G.weapons.vmCam; cam.updateMatrixWorld();
    const n = w.clone().project(cam), h = Math.tan(vc.fov * Math.PI / 360) * d; if (n.z > 1) return null;
    return [n.x * h * vc.aspect, n.y * h, -d];
  }
  const DROP = POP - 0.05;
  CA.move('sk_mortar', () => {
    const n = feed.n, v = feed.mouth ? inView(feed.mouth, 0.56) : null;
    // (the wrist beside and behind the muzzle on the screen; kept where the arm goes with ease when it is out of the view)
    const W = v ? [clamp(-v[0] + 0.062, 0.08, 0.25), clamp(v[1] + 0.105, -0.27, -0.03), -0.49] : [0.17, -0.18, -0.49], el = [W[0] + 0.17, W[1] - 0.18, -0.2];
    const over = grip(W, [-0.04, 0.99, -0.12], el), low = grip([W[0], W[1] - 0.04, W[2] - 0.005], [-0.04, 0.99, -0.12], el), off = { p: [W[0] + 0.085, W[1] - 0.03, W[2] + 0.07], q: [0.35, 0.1, -1.5], el: [W[0] + 0.2, W[1] - 0.2, -0.16] };
    const ks = [Object.assign({ t: 0, f: 'hold' }, BH())];
    for (let i = 0; i < n; i++) {
      const t = DROP + EVERY * i;
      if (i) ks.push(Object.assign({ t: t - 0.2, f: 'hold' }, grip([0.25, -0.47, -0.27], [-0.1, 0.97, 0.1], [0.4, -0.55, 0])));
      ks.push(Object.assign({ t: t - 0.045, f: 'hold', e: 'o' }, over), Object.assign({ t, f: 'hold', e: 'i' }, low), Object.assign({ t: t + 0.035, f: 'release', e: 'l' }, low), Object.assign({ t: t + 0.11, f: 'relax', e: 'o' }, off));
    }
    const t1 = DROP + EVERY * (n - 1);
    ks.push(Object.assign({ t: t1 + 0.3, f: 'relax', e: 's', s: 0.0008 }, off, { p: [off.p[0] + 0.005, off.p[1] - 0.02, off.p[2] + 0.01] }), { t: t1 + 0.44, p: [0.25, -0.38, -0.3], q: [0.4, 0.1, -1.4], f: 'relax', e: 'i' }, { t: t1 + 0.62, p: 'grip', f: 'grip', e: 's' });
    const body = [{ t: 0, d: 0.02, f: 0.008, p: -0.006 }], jolt = [], snd = [[0, 'cl', 0.8]];
    for (let i = 0; i < n; i++) { const t = POP + EVERY * i; body.push({ t: t - 0.05, d: 0.03, f: 0.016, p: -0.014 }, { t: t + 0.05, d: 0.045, f: 0.0, p: -0.004, r: 0.008 }, { t: t + 0.2, d: 0.024, f: 0.008, p: -0.006 }); jolt.push([t, 0.05]); if (i) snd.push([t - 0.25, 'cl', 0.7]); }
    body.push({ t: t1 + 0.62 });
    return { dur: t1 + 0.62, hit: DROP, prop: heldBomb, main: ks, body, jolt, snd, tick: (c, t) => {
      const b = c.prop && c.prop.userData.b; if (!b) return;
      // (in the hand up to where it is let go, sliding down out of it, then the next one from below the view)
      const i = clamp(Math.floor((t - DROP + EVERY - 0.12) / EVERY), 0, n - 1), u = t - (DROP + EVERY * i);
      b.position.x = u > 0 ? Math.min(0.2, u * 3.2) : 0; c.prop.visible = u < 0.03;
    } };
  });

  // ================================================ ワイヤートラップ
  // Two iron stakes with two thin steel wires strung between them, one across the shins, one across the ribs. What walks into it is cut and
  // held by the legs; each cut leaves it slacker, and at the last one it parts where it was struck, both ends whipping back
  const WH = [0.27, 1.02], STAKE = 1.2, WREACH = 20, WSET = 0.26, WSAME = 3, WMOST = 3;
  function stakeModel(o) {
    o = o || {};
    const g = new THREE.Group(), ir = o.iron || M.iron(), st = o.steel || M.steel();
    part(g, geo('sBar', () => new THREE.LatheGeometry([[0, -0.2], [0.006, -0.15], [0.0135, -0.04], [0.0145, 0.2], [0.0145, STAKE - 0.05], [0.0165, STAKE - 0.035], [0.024, STAKE - 0.018], [0.0255, STAKE - 0.006], [0.021, STAKE], [0, STAKE + 0.003]].map(([x, y]) => new THREE.Vector2(x, y)), 10)), ir);
    for (const y of WH) {
      part(g, geo('sEye', () => new THREE.TorusGeometry(0.021, 0.0055, 8, 16)), ir, 0, y, -0.026, Math.PI / 2, 0, 0);
      for (let i = 0; i < 4; i++) part(g, geo('sWrap', () => new THREE.TorusGeometry(0.0172, 0.0026, 6, 16)), st, 0, y + 0.02 - i * 0.0062, 0, Math.PI / 2 + 0.12, 0, 0);
    }
    return g;
  }
  // a stake thrown to c from where the hand is, upright by the time it is there, driven in; at once there where it stands already
  let first = null;   // (the one set at the first spot while the second is chosen: only you see it)
  const FLY = 0.13;
  function thrown(g, from, c, yaw, t, lean) {
    const u = clamp(t / FLY, 0, 1), y = c.y + (u < 1 ? 0 : 0.05 * Math.max(0, 1 - (t - FLY) / 0.05));
    g.position.set(from.x + (c.x - from.x) * u, from.y + (y - from.y) * u + Math.sin(u * Math.PI) * 0.35, from.z + (c.z - from.z) * u);
    g.rotation.set(0, yaw, 0); g.rotateX(lean + (1 - u) * -1.3); g.visible = t > 0;
  }
  const knock = (c, v) => { G.fx.dust(V(c.x, c.y + 0.05, c.z), UP, 0x7a7060, 5); for (let i = 0; i < 4; i++) G.fx.streak.spawn(c.x, c.y + 0.08, c.z, rnd(-1.6, 1.6), rnd(0.8, 2.4), rnd(-1.6, 1.6), rnd(0.12, 0.25), 0.007, 2, 1.4, 0.7, 12, 1, 0.03);
    G.sfx.make(c.clone(), 0.5, 0.75 * (v || 1), (k) => { k.nz({ buf: 'brown', f: [['lowpass', 700, 0.8]], g: 0.9, a: 0.001, d: 0.06 }); for (const [f, a, d] of [[1240, 0.2, 0.22], [2910, 0.13, 0.17], [4630, 0.06, 0.1]]) k.tn({ f0: k.vr(f, 0.03), f1: f * 0.995, g: a, a: 0.001, d }); k.nz({ f: [['highpass', 2500]], g: 0.4, a: 0.001, d: 0.012 }); }); };
  const lineMat = () => WM.line || (WM.line = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  // a thin line drawn as a band turned to the eye, never thinner than a screen can show: n + 1 points, at(i, out) each, lit(i) its brightness
  function lineOf(n) {
    const g = new THREE.BufferGeometry(), ps = new Float32Array((n + 1) * 6), cs = new Float32Array((n + 1) * 6), ix = [];
    g.setAttribute('position', new THREE.BufferAttribute(ps, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(cs, 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); g.setIndex(ix);
    const m = new THREE.Mesh(g, lineMat()); m.frustumCulled = false; m.raycast = () => {};
    const p = V(), q = V(), d = V(), e = V(), s = V(), eye = V();
    return { m, draw(at, lit, w0) {
      eye.setFromMatrixPosition(G.camera.matrixWorld);
      for (let i = 0; i <= n; i++) {
        at(i, p); at(i < n ? i + 1 : i - 1, q); d.subVectors(q, p); if (i === n) d.negate(); e.subVectors(p, eye); const l = e.length(); s.crossVectors(d, e); const sl = s.length();
        const w = clamp(l * 0.00085, w0 || 0.0032, 0.02); if (sl > 1e-7) s.multiplyScalar(w / sl);
        ps[i * 6] = p.x - s.x; ps[i * 6 + 1] = p.y - s.y; ps[i * 6 + 2] = p.z - s.z; ps[i * 6 + 3] = p.x + s.x; ps[i * 6 + 4] = p.y + s.y; ps[i * 6 + 5] = p.z + s.z;
        const k = lit(i, p, e, l); for (let j = 0; j < 2; j++) { cs[i * 6 + j * 3] = k; cs[i * 6 + j * 3 + 1] = k * 1.04; cs[i * 6 + j * 3 + 2] = k * 1.09; }
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    }, dispose() { drop(m); g.dispose(); } };
  }
  const NSEG = 28;
  // name: what the later calls know it by; who: whose it is (thrown from there); a, b: the feet of the stakes; dur: s it stands
  VX.wireSet = function (name, who, a, b, dur) {
    const old = strung.get(name); if (old) old.end();
    const own = first && first.c.distanceTo(a) < 0.05 ? first : null; if (own) { first = null; own.gone = true; }
    const me = who === G.player, from = me ? P().handPos() : who && who.pos && who.pos.y > -500 ? V(who.pos.x, who.pos.y + 1.25, who.pos.z) : V(a.x, a.y + 1.2, a.z);
    const ga = put(shade(stakeModel())), gb = put(shade(stakeModel())), L = Math.hypot(b.x - a.x, b.z - a.z) || 1, yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)), lean = 0.07;   // (each leaning back from the pull of the other)
    const lines = WH.map(() => lineOf(NSEG)); for (const l of lines) { l.m.visible = false; put(l.m); }
    const ta0 = own ? 9 : 0, dir = V((b.x - a.x) / L, 0, (b.z - a.z) / L), side = V(-dir.z, 0, dir.x);
    let t = 0, ha = !!own, hb = false, taut = false, cuts = 0, vib = 0, vu = 0.5, vt = 0, cut = null, quiet_ = false, gone = false;
    const top = (s, h) => (s ? V(b.x, b.y + h, b.z).addScaledVector(dir, h * lean) : V(a.x, a.y + h, a.z).addScaledVector(dir, -h * lean));
    const ends = WH.map((h) => [top(0, h), top(1, h)]);
    const it = {
      hit(u, n) { cuts = n; vib = 1; vu = u; vt = 0; },
      snap(u) { if (cut || quiet_) return; if (u < 0) { quiet_ = true; cut = { t: 0, u: 0.5 }; } else cut = { t: 0, u: clamp(u, 0.06, 0.94) }; },
      end() { gone = true; },
      update(dt) {
        t += dt; if (gone) return false;
        if (!cut && t >= dur) it.snap(-1);
        thrown(ga, from, a, yaw, own ? 9 : t, -lean); thrown(gb, from, b, yaw, t, lean);
        if (!ha && t >= FLY) { ha = true; knock(a); } if (!hb && t >= FLY) { hb = true; knock(b, 0.9); }
        // (run out from the first to the second, then pulled taut)
        const run = clamp((t - FLY) / 0.09, 0, 1); for (const l of lines) l.m.visible = run > 0;
        if (!taut && t >= WSET - 0.03) { taut = true; vib = 0.7; vu = 0.5; vt = 0; twang(V((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.8, (a.z + b.z) / 2), 1); }
        vib = Math.max(0, vib - dt * 1.9); vt += dt;
        let out = 0;
        if (cut) { cut.t += dt; out = clamp((cut.t - (quiet_ ? 0.45 : 0.75)) / 0.35, 0, 1); }
        for (let k = 0; k < 2; k++) {
          const [A0, B0] = ends[k], l = lines[k], sag = 0.012 * L * (taut ? 0.12 + cuts * 0.16 : 1 + (1 - run) * 2) + (quiet_ ? 1.6 * Math.min(1, cut.t / 0.3) : 0);
          const amp = 0.05 * vib * vib * (k ? 1 : 0.8), w1 = 74 + k * 13, ph = (u) => Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(Math.PI * 3 * u));
          const at = (i, o) => {
            let u = i / NSEG;
            if (cut && !quiet_) {
              // (two halves: each end springs back to its stake, curling, and drops)
              const A1 = i * 2 <= NSEG, h = A1 ? cut.u : 1 - cut.u, r = A1 ? i / (NSEG / 2) : (NSEG - i) / (NSEG / 2), E = A1 ? A0 : B0, F = A1 ? B0 : A0, pull = Math.max(0.16, 1 - cut.t * 5.5), q = r * h * pull, cu = Math.min(1, cut.t * 6) * r;
              o.lerpVectors(E, F, q); const w = 0.26 * cu * (1 - Math.min(0.7, cut.t)); o.x += side.x * Math.sin(r * 7 + cut.t * 38) * w; o.z += side.z * Math.sin(r * 7 + cut.t * 38) * w;
              o.y += Math.cos(r * 6 + cut.t * 31) * w * 0.7; const fl = (A1 ? a.y : b.y) + 0.02, fall = Math.min(1, Math.max(0, cut.t - 0.1) * 2.6) * r; o.y = Math.max(fl, o.y + (fl - o.y) * fall); return o;
            }
            u *= run; o.lerpVectors(A0, B0, u); const y0 = a.y + (b.y - a.y) * u + 0.015;
            o.y = Math.max(y0, o.y - sag * 4 * u * (1 - u)) + Math.sin(vt * w1) * amp * ph(u); const lx = Math.cos(vt * w1 * 0.93) * amp * 0.8 * ph(u); o.x += side.x * lx; o.z += side.z * lx; return o;
          };
          // (steel in the dark: a dull grey, with a glint where it turns the light to the eye, sliding along it as you move)
          const g0 = G.game.time * 0.6 + k * 1.7;
          l.draw(at, (i, p, e, ln) => { const c = (e.x * dir.x + e.z * dir.z) / (ln || 1), gl = Math.pow(Math.max(0, Math.cos(c * 9 + i * 0.55 + g0)), 26); return (0.17 + 0.75 * gl + 0.5 * vib * vib) * (1 - out); });
          if (out >= 1) l.m.visible = false;
        }
        if (out > 0) { for (const g of [ga, gb]) { g.rotateX((g === ga ? -1 : 1) * out * 0.9); g.scale.setScalar(Math.max(0.001, 1 - out * out * out)); } }
        return out < 1;
      },
      dispose() { drop(ga); drop(gb); for (const l of lines) l.dispose(); if (strung.get(name) === it) strung.delete(name); },
      who, mid: (u, k) => ends[k][0].clone().lerp(ends[k][1], u),
    };
    strung.set(name, it); live.push(it);
  };
  const twang = (p, v) => G.sfx.make(p, 0.8, 0.55 * v, (k) => {
    for (const [f, g, d] of [[212, 0.5, 0.5], [425, 0.3, 0.38], [641, 0.18, 0.3], [1285, 0.1, 0.2], [2590, 0.05, 0.12]]) k.tn({ f0: k.vr(f, 0.02) * 1.03, f1: f, g, a: 0.002, d, type: f < 500 ? 'triangle' : 'sine' });
    k.nz({ f: [['bandpass', 3800, 2]], g: 0.35, a: 0.001, d: 0.025 });
  }, 0.3);
  // struck at u of its way (0 at the first stake) and by how many so far
  VX.wireHit = function (name, u, n) {
    const it = strung.get(name); if (!it) return; it.hit(u, n);
    const p = it.mid(u, 1); G.fx.sparks(p, null, 5, 0xd8d0c0, 3.5);
    G.sfx.make(p, 0.7, 0.8, (k) => { k.nz({ f: [['bandpass', k.vr(5200, 0.1), 3, 2600, 0.09]], g: 0.8, a: 0.002, d: 0.1 }); k.tn({ f0: k.vr(3150, 0.04), f1: 2350, g: 0.12, a: 0.002, d: 0.24 }); k.nz({ buf: 'pink', f: [['lowpass', 1100, 0.8]], g: 0.8, a: 0.003, d: 0.09, t: k.t + 0.012 }); k.tn({ f0: 196, f1: 188, g: 0.3, a: 0.003, d: 0.35, type: 'triangle' }); }, 0.25);
  };
  // parted at u; u below 0: slackened and let drop (its time over, or taken up for a newer one)
  VX.wireSnap = function (name, u) {
    const it = strung.get(name); if (!it) return; it.snap(u); if (u < 0) return;
    const p = it.mid(clamp(u, 0, 1), 1); G.fx.sparks(p, null, 12, 0xffe0b0, 6);
    G.sfx.make(p, 0.9, 1, (k) => { k.nz({ f: [['highpass', 1800]], g: 1, a: 0.001, d: 0.02 }); k.tn({ f0: 1750, f1: 420, g: 0.35, a: 0.001, d: 0.2, type: 'triangle' }); k.nz({ f: [['bandpass', 4200, 2.4, 1100, 0.28]], g: 0.6, a: 0.004, d: 0.28 }); for (const [f, g] of [[980, 0.14], [2230, 0.09], [3540, 0.05]]) k.tn({ t: k.t + 0.03, f0: k.vr(f, 0.03), f1: f * 0.99, g, a: 0.002, d: 0.5 }); }, 0.35);
  };
  // the wire wound round the legs of a foe it holds, s long. ref: the foe, or its number in co-op
  const foeOf = (ref) => (ref && typeof ref === 'object' ? (ref.centerPos ? ref : null) : G.enemies.list.find((e) => e._nid === ref)) || null;
  VX.wireBind = function (ref, s) {
    const e = foeOf(ref); if (!e || !e.alive) return;
    for (const o of live) if (o.bind === e) o.over = true;
    const g = put(new THREE.Group()), R = clamp((e.radius || 0.5) * 0.62, 0.2, 1.1), n = 34, ls = [lineOf(n)], H = Math.min(0.62, (e.height || 1.7) * 0.36); for (const l of ls) g.add(l.m);
    let t = 0; const o = { bind: e, over: false, update(dt) {
      t += dt; if (o.over || !e.alive || t > s + 0.12) return false;
      const c = e.pos, on = clamp(t / 0.12, 0, 1), off = clamp((t - s) / 0.12, 0, 1), tug = 0.012 * Math.sin(t * 34) * Math.max(0, 1 - t / (s * 0.8));
      ls[0].draw((i, p) => { const u = i / n, a = u * 6.283 * 2.6 + 0.7, r = R * (1.7 - 0.7 * on + off * 0.6) * (1 + 0.07 * Math.sin(u * 23)); return p.set(c.x + Math.cos(a) * r + tug, c.y + 0.1 + H * u * (1 - off) + 0.05 * Math.sin(a + 1), c.z + Math.sin(a) * r + tug); },
        (i) => 0.2 + 0.7 * Math.pow(Math.max(0, Math.cos(i * 0.9 + G.game.time * 3)), 14), 0.0045);
      return true;
    }, dispose() { drop(g); for (const l of ls) l.dispose(); } };
    live.push(o);
  };
  // (what cuts goes with every flow that is dropped; what is seen of it with it, and on the others' screens it drops: called as the skill
  // calls it, for it to be passed on to them)
  const cua = A.clearUltAuras;
  A.clearUltAuras = function () { for (const w of wires) { w.off = true; A.withSk('sk_wire', () => VX.wireSnap(w.name, -1))(); const it = strung.get(w.name); if (it) it.end(); } wires.length = 0; return cua.apply(this, arguments); };
  // here(who): is the one it belongs to still in the game (js/coop/fxsync.js, each frame)
  VX.ownersHere = function (here) { for (const it of strung.values()) if (it.who && !here(it.who)) it.end(); };

  // does a foe touch the wire (its body across the line, no higher and no lower than the two wires)? -> how far along it is, or -1
  function wireAt(w, e) {
    const dx = w.b.x - w.a.x, dz = w.b.z - w.a.z, l2 = dx * dx + dz * dz || 1;
    const near = (x, z, r, y0, y1) => { const u = clamp(((x - w.a.x) * dx + (z - w.a.z) * dz) / l2, 0, 1), y = w.a.y + (w.b.y - w.a.y) * u; return Math.hypot(x - w.a.x - dx * u, z - w.a.z - dz * u) <= r + 0.06 && y0 < y + WH[1] + 0.1 && y1 > y + WH[0] - 0.1 ? u : -1; };
    if (e.hitW && e.multiPart) { for (const h of e.hitW) { const u = near(h.w.x, h.w.z, h.r, h.w.y - h.r, h.w.y + h.r); if (u >= 0) return u; } return -1; }
    return near(e.pos.x, e.pos.z, e.radius || 0.5, e.pos.y, e.pos.y + (e.height || 1.7));
  }
  const HOLD = 2, HOLD_E = 1;   // (s a foe is held, an elite one; a boss, and a great one of an elite area, is only cut)
  const wireOff = (w, u) => { if (w.off) return; w.off = true; VX.wireSnap(w.name, u); const i = wires.indexOf(w); if (i >= 0) wires.splice(i, 1); };
  A.wires = () => wires.map((w) => ({ t: w.t, dur: w.dur, left: w.left, a: w.a.clone(), b: w.b.clone() }));
  A.newCast.sk_wire = function (sk, p, m, sc, place) {
    let [a, b] = Array.isArray(place) ? place : [];
    if (!a || !b) { const q = SC.aimAt(WREACH), f = level(), h = Math.min(p.len, 6) / 2; if (!q.ok) return false; a = floorPt(q.p.x + f.z * h, q.p.y, q.p.z - f.x * h); b = floorPt(q.p.x - f.z * h, q.p.y, q.p.z + f.x * h); if (!a || !b || !wireRoom(a, b)) return false; }
    while (wires.length >= WMOST) wireOff(wires[0], -1);
    const w = { name: 'w' + Math.random().toString(36).slice(2, 9), a: a.clone(), b: b.clone(), t: 0, dur: p.dur, left: p.n, seen: new Map(), area: G.game.area, off: false }, mid = a.clone().add(b).multiplyScalar(0.5).add(V(0, 0.7, 0)), half = a.distanceTo(b) / 2, dmg = sc(p.dmg);
    VX.wireSet(w.name, P(), a, b, p.dur); wires.push(w);
    A.flow((dt) => {
      if (w.off || G.game.area !== w.area) return false;
      w.t += dt; if (w.t >= w.dur) { w.off = true; const i = wires.indexOf(w); if (i >= 0) wires.splice(i, 1); return false; }   // (its picture ends of itself then)
      if (w.t < WSET) return true;
      for (const e of G.enemies.inRadius(mid, half + 1.5)) {
        if (e.ally || e.dying || w.t - (w.seen.has(e) ? w.seen.get(e) : -9) < WSAME) continue;
        const u = wireAt(w, e); if (u < 0) continue;
        w.seen.set(e, w.t); w.left--;
        const at = w.a.clone().lerp(w.b, u).add(V(0, WH[1], 0)), d = V(e.vel ? -e.vel.x : 0, 0, e.vel ? -e.vel.z : 0); if (d.lengthSq() < 0.01) d.copy(at).sub(e.pos); d.setY(0); if (d.lengthSq() < 1e-4) d.set(1, 0, 0); d.normalize();
        C.damageEnemy(e, dmg, { src: 'skill', sk: 'sk_wire', pos: at, dir: d, knock: 0 });
        if (e.alive && !C.unmoved(e)) { const s = e.elite ? HOLD_E : HOLD; C.status(e, 'root', Math.max(s, e.st.root || 0)); if (e.st.root > 0) VX.wireBind(e._nid || e, s); }
        VX.wireHit(w.name, u, p.n - w.left);
        if (w.left <= 0) { wireOff(w, u); return false; }
      }
      return true;
    }, 'sk_wire');
    return true;
  };

  // ---------------- where it can go ----------------
  function floorPt(x, y, z) { const f = floorOk(x, y + 0.6, z); return f === null ? null : V(x, f, z); }
  // room for a wire from a to b: nothing solid across it at the shins or the ribs, the floor under it no more than a step off its line
  function wireRoom(a, b) {
    const w = G.world, L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 1.2 || Math.abs(b.y - a.y) > Math.max(0.9, L * 0.4)) return false;
    for (const h of [0.35, 1.05]) if (!w.los(V(a.x, a.y + h, a.z), V(b.x, b.y + h, b.z)) || !w.los(V(b.x, b.y + h, b.z), V(a.x, a.y + h, a.z))) return false;
    for (let d = 0.5; d < L; d += 0.5) { const u = d / L, y = a.y + (b.y - a.y) * u, f = w.floorBelow(a.x + (b.x - a.x) * u, y + 0.75, a.z + (b.z - a.z) * u); if (Math.abs(f - y) > 0.75) return false; }
    return true;
  }
  function wireSpot(sk, s) {
    const me = P().pos, a = SC.aimAt(WREACH + 3), q = a.p.clone(), len = pOf(sk).len, A0 = s.pts && s.pts[0];
    const pull = (c, r) => { const dx = q.x - c.x, dz = q.z - c.z, l = Math.hypot(dx, dz); if (l > r) { q.x = c.x + dx / l * r; q.z = c.z + dz / l * r; return true; } return false; };
    // (a wall aimed at: the stake stands just off its foot)
    const wh = a.a.e ? null : a.a.wh; if (wh && wh.normal && Math.abs(wh.normal.y) < 0.5) { q.x += wh.normal.x * 0.16; q.z += wh.normal.z * 0.16; }
    let cut = pull(me, WREACH), ok = a.ok;
    if (A0 && pull(A0, len)) cut = true;
    if (cut) { const f = floorPt(q.x, Math.max(q.y, A0 ? A0.y : me.y) + 0.8, q.z); if (f) q.y = f.y; else ok = false; }
    const o = { ok, at: q, r: 0.4, noCross: true, loops: [{ pts: SC.ringPts(q.x, q.z, 0.4, 18), y: q.y, closed: true, fade: 0.3 }] };
    if (ok && !G.world.boxFree(q.x - 0.06, q.y + 0.1, q.z - 0.06, q.x + 0.06, q.y + 1.15, q.z + 0.06)) o.ok = false;
    if (A0) {
      o.ok = o.ok && Math.hypot(q.x - me.x, q.z - me.z) <= WREACH + 0.05 && wireRoom(A0, q); o.yaw = Math.atan2(-(q.x - A0.x), -(q.z - A0.z));
      const L = Math.hypot(q.x - A0.x, q.z - A0.z), n = Math.max(2, Math.round(L / 0.5)), pts = []; for (let i = 0; i <= n; i++) pts.push([A0.x + (q.x - A0.x) * i / n, A0.z + (q.z - A0.z) * i / n]);
      o.loops.push({ pts, y: A0.y, fade: 0.28, fill: 0, w: 0.07 }, { pts: pts.slice().reverse(), y: q.y, fade: 0.28, fill: 0, w: 0.07 });
    }
    return o;
  }
  const wireMark = (q) => [{ pts: SC.ringPts(q.x, q.z, 0.4, 18), y: q.y, closed: true, fade: 0.3 }];
  // the first stake thrown and standing while the second is chosen
  function firstStake(s, n) {
    if (n !== 1) return;
    if (first) first.gone = true;
    const c = s.pts[0].clone(), g = put(shade(stakeModel())), from = P().handPos(); let t = 0, hit = false;
    const me = (first = { c, gone: false }), yaw = P().yaw;
    live.push({ update(dt) { t += dt; if (me.gone) return false; thrown(g, from, c, yaw, t, 0); if (!hit && t >= FLY) { hit = true; knock(c); } return true; }, dispose() { drop(g); if (first === me) first = null; } });
  }
  const firstOff = () => { if (first) first.gone = true; };

  // ---------------- its arms ----------------
  let handStake = null;
  function heldStake() {
    if (handStake) return handStake;
    const g = new THREE.Group(), s = stakeModel({ iron: mk('wiron', { color: 0x6c6a64, roughness: 0.55, metalness: 0.7 }), steel: mk('wsteel', { color: 0xaeb4b8, roughness: 0.3, metalness: 0.85 }) });
    // (a coil of the wire hung on it by the fist)
    const co = new THREE.Group(); for (let i = 0; i < 9; i++) part(co, geo('sCoil', () => new THREE.TorusGeometry(0.05, 0.0013, 5, 30)), mk('wsteel', {}), rnd(-0.003, 0.003), rnd(-0.004, 0.004), (i - 4) * 0.0026, rnd(-0.05, 0.05), rnd(-0.05, 0.05), 0);
    co.position.set(0, 0.885, -0.045); co.rotation.x = 1.2; s.add(co);
    s.rotation.z = Math.PI / 2; s.position.set(0.59, -0.05, -0.074); s.scale.setScalar(0.72); g.add(s); g.userData.s = s;
    return (handStake = quiet(g));
  }
  const SH = () => grip([0.185, -0.235, -0.47], [0.24, 0.95, -0.16], [0.34, -0.42, -0.2]);
  const stakeOn = (c) => { if (c.prop) c.prop.visible = true; };
  CH.move('sk_wire_aim', () => { const a = Object.assign(SH(), { f: 'hold' }); return { take: 0.28, a, start: { p: [0.26, -0.55, -0.26], q: a.q, f: 'hold', el: [0.42, -0.58, 0] }, from: { p: [0.21, -0.36, -0.4], q: a.q, f: 'hold', el: [0.37, -0.5, -0.12] }, prop: heldStake, sway: 0.005, shake: [0.0006, 0.0006, 0.0006], tick: stakeOn, body: { a: { d: 0.02, f: 0.006, y: 0.012 } } }; });
  const TH = 0.05;
  const throwKeys = () => {
    const a = SH(), b = grip([0.235, -0.17, -0.37], [0.14, 0.62, 0.77], [0.44, -0.32, -0.16]), r = grip([0.125, -0.15, -0.57], [0.1, 0.62, 0.78], [0.38, -0.3, -0.34]);
    return [Object.assign({ t: 0, f: 'hold' }, a), Object.assign({ t: 0.02, e: 'l' }, b), Object.assign({ t: TH, f: 'release', e: 'i', on: true }, r), Object.assign({ t: TH + 0.07, f: 'splay', e: 'o' }, r, { p: [0.11, -0.18, -0.58] })];
  };
  CA.move('sk_wire_put', () => heldOn({ hit: TH, prop: heldStake, tick: (c, t) => { if (c.prop) c.prop.visible = t < TH || t > 0.24; },
    main: [...throwKeys(), Object.assign({ t: 0.24, f: 'hold', e: 'i' }, grip([0.27, -0.52, -0.26], [0.2, 0.96, 0.1], [0.42, -0.56, 0])), Object.assign({ t: 0.44, f: 'hold', e: 'o' }, SH())],
    body: [{ t: 0, d: 0.02, f: 0.006, y: 0.012 }, { t: 0.02, y: 0.035, f: -0.008 }, { t: TH + 0.03, f: 0.05, y: -0.02, p: -0.014, d: 0.012 }, { t: 0.24, d: 0.01 }, { t: 0.44, d: 0.02, f: 0.006, y: 0.012 }], jolt: [[TH, 0.03]], snd: [[0, 'sw', 0.26, 0.14], [0.22, 'cl', 0.8]] }, 0.005));
  // the second one thrown, then the wire drawn tight: the hand closed on its end and hauled back to the hip
  CA.move('sk_wire', () => ({ dur: 0.86, hit: TH, prop: heldStake, tick: (c, t) => { if (c.prop) c.prop.visible = t < TH; },
    main: [...throwKeys(), { t: 0.18, p: [0.12, -0.17, -0.57], q: [0.25, 0.15, -1.35], f: 'fist', e: 's', el: [0.36, -0.36, -0.28] }, { t: WSET, p: [0.225, -0.215, -0.37], q: [0.3, 0.1, -1.45], f: 'fist', e: 'i', el: [0.42, -0.4, -0.08] }, { t: 0.34, p: [0.22, -0.21, -0.385], e: 'b', s: 0.0014 },
      { t: 0.5, p: [0.222, -0.215, -0.38], e: 's', s: 0.0008 }, { t: 0.64, p: [0.24, -0.33, -0.34], q: [0.4, 0.1, -1.4], f: 'relax', e: 'i' }, { t: 0.86, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0, d: 0.02, f: 0.006, y: 0.012 }, { t: 0.02, y: 0.035, f: -0.008 }, { t: TH + 0.03, f: 0.05, y: -0.02, p: -0.014, d: 0.012 }, { t: 0.18, f: 0.03, d: 0.02 }, { t: WSET + 0.02, f: -0.03, y: 0.035, d: 0.03, r: -0.012 }, { t: 0.5, f: -0.01, y: 0.015, d: 0.015 }, { t: 0.86 }], jolt: [[TH, 0.03], [WSET, 0.05]], snd: [[0, 'sw', 0.26, 0.14], [0.16, 'cl', 0.9], [0.2, 'sw', 0.18, 0.1]] }));

  // ================================================ 列車砲
  // A line of six shells from a gun on rails far off: heard firing, then coming in one after another
  const TREACH = 60, THIT = 1.5, TSTEP = 0.35;
  // the guns, a long way behind you: six dull blows, each rolling away over the hills
  VX.trainCall = function (n) {
    for (let i = 0; i < n; i++) G.sfx.make(null, 2.4, 0.5, (k) => {
      const t = k.t + 0.12 + i * TSTEP; k.tn({ t, f0: k.vr(46, 0.06), f1: 21, g: 1.1, a: 0.012, d: 1.0 }); k.nz({ t, buf: 'brown', f: [['lowpass', 340, 0.6, 70, 1.4]], g: 1, a: 0.03, d: 1.5 });
      if (i % 2 === 0) k.nz({ t: t + 0.4, buf: 'brown', f: [['lowpass', 190, 0.7]], g: 0.4, a: 0.35, d: 1.5 });
    }, 0.9);
  };
  // (a blast that digs: little of its fire is seen, low down and gone at once; what stands there is the ground itself, a dark column driven
  // straight up out of a crown of jets, clods and stones falling back out of it, the dust of it rolling out along the floor)
  VX.trainBlast = function (pt, r) {
    const x = pt.x, y = pt.y, z = pt.z, s = r / 6, N = G.fx.norm;
    VX.fireball(V(x, y + 0.2 * s, z), r * 0.34); VX.shellBlast(pt, r * 0.8, true); G.sfx.explosion(V(x, y + 0.5, z), 1.6);
    // (thick from the first: the whole foot of it leaves the ground at once, the middle fastest)
    for (let i = 0; i < 90; i++) {
      const a = rnd(0, 6.283), c = Math.sqrt(Math.random()), q = Math.random(), w = 1.9 * c * s, h = (4 + 19 * q) * (1.15 - 0.5 * c) + 2, k = 0.055 + 0.075 * q * Math.random();
      N.spawn(x + Math.cos(a) * w, y + 0.2 + 1.2 * q, z + Math.sin(a) * w, Math.cos(a) * c * rnd(0.6, 2.2) * s, h, Math.sin(a) * c * rnd(0.6, 2.2) * s, rnd(1.5, 2.5), rnd(1.7, 2.4) * s, rnd(3.0, 4.4) * s, k * 1.18, k, k * 0.78, 0.97, 9, 0.9);
    }
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * 6.283 + rnd(-0.2, 0.2), e = rnd(0.85, 1.25), c = Math.cos(e), u = Math.sin(e), v = rnd(13, 21);
      for (let k = 0; k < 6; k++) { const w = v * (0.4 + 0.12 * k); N.spawn(x + Math.cos(a) * 0.5 * s, y + 0.3, z + Math.sin(a) * 0.5 * s, Math.cos(a) * c * w * s, u * w, Math.sin(a) * c * w * s, rnd(0.9, 1.5), (1.0 - 0.09 * k) * s, (2.1 - 0.15 * k) * s, 0.085, 0.07, 0.052, 0.94, 13, 0.7); }
    }
    for (let i = 0; i < 9; i++) N.spawn(x + rnd(-1.4, 1.4) * s, y + rnd(0.6, 3.5), z + rnd(-1.4, 1.4) * s, rnd(-0.4, 0.4), rnd(1.2, 2.6), rnd(-0.4, 0.4), rnd(2.6, 4.0), 1.6 * s, rnd(3.4, 5.0) * s, 0.09, 0.085, 0.08, 0.55, -0.12, 0.7);
    for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283 + rnd(0, 0.24), v = rnd(9, 16) * s; N.spawn(x + Math.cos(a) * s, y + 0.35, z + Math.sin(a) * s, Math.cos(a) * v, rnd(0.3, 1.2), Math.sin(a) * v, rnd(1.6, 2.6), 0.9 * s, rnd(2.8, 4.2) * s, 0.3, 0.265, 0.21, 0.55, -0.08, 2.1); }
    for (let i = 0; i < 26; i++) { const a = rnd(0, 6.283), v = rnd(2, 10) * s; G.fx.drops.spawn(x, y + 0.5, z, Math.cos(a) * v, rnd(8, 21), Math.sin(a) * v, rnd(1.6, 2.8), rnd(0.05, 0.12), 0.11, 0.09, 0.065, 13, 0.1, 0.03); }
    for (let i = 0; i < 18; i++) { const a = rnd(0, 6.283), v = rnd(8, 20); G.fx.streak.spawn(x, y + 0.5, z, Math.cos(a) * v, rnd(4, 16), Math.sin(a) * v, rnd(0.3, 0.7), 0.02, 3, 1.5, 0.6, 12, 0.8, 0.05); }
    const W = G.world; if (W && W.mats) G.fx.debris(V(x, y + 0.6, z), W.mats.rock || W.mats.floor, 8, 0.45 * s, 15);
    G.fx.flash(V(x, y + 1.5, z), 0xffa050, 150, 0.15, r * 5); G.fx.ring(V(x, y + 0.1, z), r, 0xffa060, 0.35);
    VX.nova(V(x, y, z), r, 0.22, { style: 'shock', dome: false }); G.fx.decal(V(x, y + 0.025, z), UP, 'crack', r * 1.5, true); G.fx.decal(V(x, y + 0.03, z), UP, 'scorch', r * 1.1, true);
    G.sfx.make(V(x, y + 1, z), 2.6, 1.15, (k) => {
      k.smp('explosion_tail', 0.8, 0.62); k.tn({ f0: k.vr(66, 0.06), f1: 19, g: 1.3, a: 0.003, d: 1.1 }); k.tn({ f0: 132, f1: 40, g: 0.6, a: 0.002, d: 0.3, type: 'triangle' });
      k.nz({ buf: 'brown', f: [['lowpass', 1500, 0.6, 90, 1.0]], g: 1.2, a: 0.003, d: 1.2 }); k.nz({ f: [['highpass', 1500]], g: 0.5, a: 0.001, d: 0.03 });
      for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.5 + Math.random() * 1.4, buf: i % 2 ? 'white' : 'pink', f: [['bandpass', k.vr(i % 2 ? 2400 : 700, 0.4), 3]], g: 0.07 + Math.random() * 0.06, a: 0.001, d: 0.03 + Math.random() * 0.05 });
    }, 0.8);
  };
  // the points of the line from a along d: each on its floor, walked to step by step (up and down a slope, on past a wall); null where there is
  // no floor, or outside the area
  function trainPts(a, d, p) {
    const out = [], n = p.n, st = p.len / n, me = P(); let h = a.y, l = 0;
    for (let i = 0; i < n; i++) {
      const to = st * (i + 0.5);
      for (; l < to - 1e-6;) { l = Math.min(to, l + 0.75); const f = G.world.floorBelow(a.x + d.x * l, h + 1.0, a.z + d.z * l); if (f > -50 && f > h - 4) h = f; }
      const x = a.x + d.x * to, z = a.z + d.z * to, f = floorOk(x, h + 1.0, z);
      out.push(f !== null && (!me.inBounds || me.inBounds(x, f, z)) ? V(x, f, z) : null);
    }
    return out;
  }
  A.trainPts = trainPts;
  A.newCast.ult_train = function (sk, p, m, sc, place) {
    let [a, b] = Array.isArray(place) ? place : [], d;
    if (!a) { const q = SC.aimAt(TREACH); if (!q.ok) return false; a = q.p; }
    d = b && b.dir ? b.dir.clone() : level();
    const L = trainPts(a, d, p), dmg = sc(p.dmg), rV = p.r * blastK(), area = G.game.area, me = P(); if (!L.some(Boolean)) return false;
    VX.trainCall(p.n);
    L.forEach((pt, i) => {
      if (!pt) return;
      const hit = THIT + TSTEP * i, cy = ceilAbove(pt, 60), roof = cy !== null && cy > pt.y + 1;
      A.task(() => VX.shellIn(pt, rV, hit - 0.05, cy, 4), 0.05);
      A.task(() => { if (G.sfx.shellWhistle) G.sfx.shellWhistle(pt.clone(), 0.95, 1.3); }, hit - 0.95);
      if (roof) { A.task(() => VX.ceilSand(V(pt.x, cy, pt.z), 2.5, 1.0), Math.max(0.1, hit - 1)); A.task(() => G.sfx.breakObj && G.sfx.breakObj(V(pt.x, cy, pt.z), 'stone'), hit - 0.28); }
      A.task(() => {
        if (G.game.area !== area) return;
        C.explode(V(pt.x, pt.y + 0.5, pt.z), p.r, dmg, { src: 'skill', sk: 'ult_train', ult: true, noFx: true, knock: 13, shake: 0.85 }); VX.trainBlast(pt, rV);
        const far = me.pos.distanceTo(pt); if (far < 45) me.addShake(0.16 * (1 - far / 45));
      }, hit);
    });
    return true;
  };
  const trainLoops = (a, d, p, k) => {
    const L = trainPts(a, d, p), r = p.r * blastK(), pts = [], n = Math.round(p.len / 1.5), o = [];
    for (let i = 0; i <= n; i++) pts.push([a.x + d.x * p.len * i / n, a.z + d.z * p.len * i / n]);
    o.push({ pts, y: a.y, fade: 0, w: 0.12, k });
    for (const c of L) if (c) o.push({ pts: SC.ringPts(c.x, c.z, r, 30), y: c.y, closed: true, fade: 0, w: 0.08, k: k * 0.85 }, { pts: SC.ringPts(c.x, c.z, 0.3, 8), y: c.y, closed: true, fade: 0, w: 0.08, k });
    // (its way: a head at the far end)
    const e = [a.x + d.x * p.len, a.z + d.z * p.len], q = (s) => [e[0] - d.x * 1.4 - d.z * s, e[1] - d.z * 1.4 + d.x * s]; o.push({ pts: [q(-1), e, q(1)], y: (L[L.length - 1] || a).y, fade: 0, w: 0.12, k });
    return { loops: o, any: L.some(Boolean) };
  };
  function trainSpot(sk, s) {
    const p = pOf(sk), q = SC.aimAt(TREACH), a = s.pts && s.pts[0], f = level();
    if (!a) { const t = trainLoops(q.p, f, p, 0.45); return { ok: q.ok && t.any, at: q.p, r: 0.9, loops: [{ pts: SC.ringPts(q.p.x, q.p.z, 0.9, 22), y: q.p.y, closed: true, fade: 0.4 }, ...t.loops] }; }
    // (from the start to where you look; looking at the start itself, the way you face)
    const d = V(q.p.x - a.x, 0, q.p.z - a.z); if (d.lengthSq() < 2.2) d.copy(s.dir || f); else d.normalize();
    s.dir = d; const t = trainLoops(a, d, p, 1);
    return { ok: t.any, at: a, r: 0.9, noCross: true, loops: t.loops, pt: { at: a.clone(), dir: d.clone() } };
  }
  const trainMark = (q) => [{ pts: SC.ringPts(q.x, q.z, 0.9, 22), y: q.y, closed: true, fade: 0.4 }];

  // ---------------- its arms ----------------
  // A field radio's handset: a drab box as long as a hand is wide twice over, a stub of an aerial, a grille, the key under the thumb, a small
  // lamp that burns while it is pressed. Held low at the left while the line is laid, its key pressed as the start is told; then brought up
  // before the mouth and spoken into, and the right hand put out along the line and dropped
  let radio = null;
  function heldRadio() {
    if (radio) return radio;
    const g = new THREE.Group(), r = new THREE.Group(), bd = mk('rbody', { color: 0x3e4232, roughness: 0.68, metalness: 0.15 }), bk = mk('rblack', { color: 0x141513, roughness: 0.75, metalness: 0.1 }), mt = mk('rmetal', { color: 0x8a8880, roughness: 0.4, metalness: 0.8 });
    const X = G.GFX, box = (w, h, d, rr) => (X && X.rbox ? X.rbox(w, h, d, rr) : new THREE.BoxGeometry(w, h, d));
    part(r, box(0.05, 0.19, 0.034, 0.006), bd); part(r, box(0.044, 0.05, 0.037, 0.004), bk, 0, 0.055, 0);
    for (let i = 0; i < 6; i++) part(r, geo('rSlit', () => new THREE.BoxGeometry(0.033, 0.0022, 0.0015)), mt, 0, 0.037 + i * 0.0072, 0.0188);
    part(r, geo('rBand', () => new THREE.BoxGeometry(0.0515, 0.004, 0.0355)), mt, 0, 0.026, 0); part(r, geo('rBand', () => null), mt, 0, -0.082, 0);
    part(r, geo('rBase', () => new THREE.CylinderGeometry(0.0085, 0.01, 0.018, 12)), mt, -0.014, 0.104, 0); part(r, geo('rAer', () => new THREE.CylinderGeometry(0.0038, 0.0062, 0.15, 10)), bk, -0.014, 0.187, 0); part(r, geo('rTip', () => new THREE.SphereGeometry(0.0055, 10, 8)), bk, -0.014, 0.262, 0);
    part(r, geo('rKnob', () => new THREE.CylinderGeometry(0.009, 0.0095, 0.014, 12)), bk, 0.013, 0.102, 0);
    const key = part(r, geo('rKey', () => new THREE.BoxGeometry(0.006, 0.042, 0.02)), bk, 0.0275, 0.012, 0); part(r, geo('rPlate', () => new THREE.BoxGeometry(0.03, 0.022, 0.001)), mt, 0, -0.045, 0.0176);
    const lamp = part(r, geo('rLamp', () => new THREE.SphereGeometry(0.0032, 8, 6)), Object.assign(new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff3018, emissiveIntensity: 0 }), {}), 0.017, 0.086, 0.0165);
    r.rotation.z = Math.PI / 2; r.rotation.x = 0; r.position.set(0.0, -0.052, -0.074); g.add(r); g.userData = { r, key, lamp };
    return (radio = quiet(g));
  }
  const press = (c, on) => { const u = c.prop && c.prop.userData; if (!u || !u.lamp) return; c.prop.visible = true; u.lamp.material.emissiveIntensity = on ? 2.4 : 0; u.key.position.x = on ? 0.0255 : 0.0275; };
  const RH = () => grip([0.185, -0.225, -0.45], [-0.12, 0.95, -0.28], [0.34, -0.42, -0.18]);
  CH.move('ult_train_aim', () => { const a = Object.assign(RH(), { f: 'hold' }); return { take: 0.28, t2: 0.7, t3: 1.4, a, start: { p: [0.26, -0.5, -0.24], q: a.q, f: 'hold', el: [0.4, -0.55, 0] }, from: { p: [0.21, -0.33, -0.38], q: a.q, f: 'hold', el: [0.36, -0.48, -0.1] }, prop: heldRadio, sway: 0.005, shake: [0.0006, 0.0006, 0.0006], tick: (c) => press(c, false), body: { a: { d: 0.012, f: 0.008, p: -0.004 } } }; });
  CA.move('ult_train_put', () => { const a = RH(), b = grip([0.165, -0.2, -0.47], [-0.06, 0.93, -0.36], [0.33, -0.4, -0.2]); return heldOn({ hit: 0.1, prop: heldRadio, tick: (c, t) => press(c, t > 0.08 && t < 0.3), main: [Object.assign({ t: 0, f: 'hold' }, a), Object.assign({ t: 0.1, e: 'o' }, b), Object.assign({ t: 0.26, e: 's' }, b), Object.assign({ t: 0.42, e: 's' }, a)], body: [{ t: 0, d: 0.012, f: 0.008, p: -0.004 }, { t: 0.1, d: 0.016, f: 0.014, p: -0.01 }, { t: 0.42, d: 0.012, f: 0.008, p: -0.004 }], jolt: [], snd: [[0, 'cl', 0.6]] }, 0.005); });
  CA.move('ult_train', () => {
    const a = RH(), m = grip([0.085, -0.17, -0.31], [-0.3, 0.9, -0.3], [0.33, -0.36, -0.2]), m2 = grip([0.088, -0.175, -0.312], [-0.32, 0.9, -0.28], [0.33, -0.36, -0.2]);
    const LOWR = { p: [0.22, -0.46, -0.26], q: [0.4, 0.1, -1.4], f: 'relax' };
    return { dur: 1.5, hit: 0.2, both: true, prop: heldRadio, tick: (c, t) => press(c, t > 0.16 && t < 0.95),
      main: [Object.assign({ t: 0, f: 'hold' }, a), Object.assign({ t: 0.18, e: 'o' }, m), Object.assign({ t: 0.5, e: 's', s: 0.001 }, m2), Object.assign({ t: 0.92, e: 's', s: 0.001 }, m), Object.assign({ t: 1.16, e: 'i' }, grip([0.2, -0.36, -0.32], [-0.1, 0.95, -0.2], [0.36, -0.5, -0.1])), { t: 1.34, p: [0.26, -0.46, -0.26], q: [0.4, 0.1, -1.4], f: 'relax', e: 'l' }, { t: 1.5, p: 'rest', q: [-0.4, 0.1, 0.5], f: 'rest', e: 's' }],
      // (the right: up beside the head, the hand flat, then put out along the line and held there, and dropped)
      off: [Object.assign({ t: 0 }, LOWR), { t: 0.2, p: [0.25, -0.06, -0.34], q: [0.5, 0.05, -1.35], f: 'blade', e: 'o', el: [0.38, -0.24, -0.12] }, { t: 0.42, p: [0.25, -0.055, -0.335], e: 's', el: [0.38, -0.24, -0.12] }, { t: 0.54, p: [0.15, -0.14, -0.58], q: [0.06, 0.1, -1.45], f: 'blade', e: 'i', on: true, el: [0.34, -0.32, -0.3] },
        { t: 0.6, p: [0.15, -0.15, -0.575], e: 'b', s: 0.0008, el: [0.34, -0.32, -0.3] }, { t: 0.95, p: [0.152, -0.155, -0.57], e: 's', s: 0.0008, el: [0.34, -0.32, -0.3] }, { t: 1.2, p: [0.22, -0.34, -0.4], q: [0.3, 0.1, -1.35], f: 'relax', e: 'i' }, { t: 1.5, p: 'rest', q: [-0.4, 0.1, 0.5], f: 'rest', e: 's' }],
      body: [{ t: 0, d: 0.012, f: 0.008, p: -0.004 }, { t: 0.2, d: 0.018, p: -0.01, y: 0.012 }, { t: 0.42, d: 0.012, f: -0.006, y: 0.016 }, { t: 0.56, d: 0.02, f: 0.045, y: -0.014, p: -0.012 }, { t: 0.95, d: 0.012, f: 0.03, y: -0.01 }, { t: 1.5 }], jolt: [[0.54, 0.05]], snd: [[0, 'cl', 0.9], [0.46, 'sw', 0.26, 0.12], [1.0, 'cl', 0.8]] };
  });
  // (the click of its key and a breath of noise from it, as it is told)
  const squelch = (v) => G.sfx.make(null, 0.35, 0.4 * (v || 1), (k) => { k.nz({ f: [['bandpass', 1900, 1.2]], g: 0.6, a: 0.002, d: 0.05 }); k.nz({ t: k.t + 0.05, f: [['bandpass', 2300, 0.9]], g: 0.28, a: 0.01, d: 0.17 }); k.tn({ f0: 1250, f1: 1240, g: 0.07, a: 0.004, d: 0.05, type: 'triangle' }); }, 0.05);

  // ================================================ what each is, how it is set
  SC.set({
    sk_mortar: { k: 'place', pts: { min: 1, max: 3, idle: 2.5, mark: mortarMark, words: ['1か所目', '2か所目', '3か所目'] }, spot: mortarSpot, say: '最大3か所を指定' },
    sk_wire: { k: 'place', pts: { min: 2, max: 2, mark: wireMark, put: firstStake, back: firstOff }, off: firstOff, spot: wireSpot, ghost: () => stakeModel(), say: '2か所を指定' },
    ult_train: { k: 'place', pts: { min: 2, max: 2, mark: trainMark, words: ['始点', '発動'], put: () => squelch(), back: () => squelch(0.6) }, spot: trainSpot, say: '始点と向きを指定' },
  });
  CA.table({ sk_mortar_aim: { m: 'sk_mortar_aim' }, sk_mortar_put: { m: 'sk_mortar_put' }, sk_mortar: { m: 'sk_mortar' }, sk_wire_aim: { m: 'sk_wire_aim' }, sk_wire_put: { m: 'sk_wire_put' }, sk_wire: { m: 'sk_wire' },
    ult_train_aim: { m: 'ult_train_aim' }, ult_train_put: { m: 'ult_train_put' }, ult_train: { m: 'ult_train' } });

  // ---------------- made behind the loading screen (VX.warmShow) ----------------
  let warmG = null; const ws0 = VX.warmShow;
  VX.warmShow = function () {
    const back = ws0.apply(VX, arguments);
    try {
      if (!warmG && G.scene) { warmG = new THREE.Group(); const ln = lineOf(2); ln.draw((i, o) => o.set(i, 0, 0), () => 0.2); warmG.add(mortarModel(), bomb(M.olive(), M.steel(), M.steel()), stakeModel(), ln.m); warmG.traverse((o) => { o.frustumCulled = false; }); }
      if (warmG && G.scene) { warmG.position.set(0, -500, 0); warmG.visible = true; G.scene.add(warmG); }
    } catch (e) { /* made at their first use */ }
    return () => { back(); if (warmG) { warmG.visible = false; drop(warmG); } };
  };
})();
