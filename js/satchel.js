'use strict';
// サッチェルチャージ (ult_satchel), 擲弾兵's first ultimate: a canvas shoulder bag packed with a bundle of charges, thrown to a spot, and
// three seconds later the largest blast there is. What it does, what is seen and heard of it, and the arms - your own and, from outside, a
// mate's. Its numbers are in ultimates.js (r, dmg, fuse), its boons in skillaug.js (x_twin, x_pull, x_fire, x_early).
//
// The pictures (VX.satchelFly, VX.satchelBoom) run by themselves once called and make their own sounds, so that a call with the same
// arguments shows the same on another screen (VX.shared: js/coop/fxsync.js). A bag is known by its name there: the blast takes it away
(function () {
  const SC = G.SkillCast, CH = G.CastHold, CA = G.CastAnim, KIT = CA.KIT, A = G.abilities, C = G.combat, U = G.U, V = U.V, VX = G.vfx, ID = 'ult_satchel';
  const { pOf } = SC.H, { mk, quiet } = CH;
  const P = () => G.player, rnd = (a, b) => a + Math.random() * (b - a), UP = V(0, 1, 0), r2 = (v) => Math.round(v * 100) / 100;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const floorOk = (x, y, z) => { const f = G.world.floorBelow(x, y, z); return f > -50 && f > (G.world.killY === undefined ? -9 : G.world.killY) + 1 ? f : null; };
  const S = (G.Satchel = { REACH: 22, REL: 0.62, K: 1.5, twin: 0.6, fire: { dur: 5, r: 6, dps: 80 }, pull: 1, own: [] });
  VX.shared = VX.shared || []; VX.shared.push('satchelFly', 'satchelBoom');
  A.newCast = A.newCast || {};

  // ================================================================ the bag
  const surf = (k, name, o) => { const X = G.GFX, t = name && X ? (X.tex && X.tex(name)) || (X.itemTex && X.itemTex(name)) : null; return mk('sat_' + k, Object.assign(o, t ? { map: t.map, normalMap: t.normalMap } : {})); };
  const M = {
    canvas: () => surf('canvas', 'wool', { color: 0x9a8f62, roughness: 0.95, metalness: 0 }), flap: () => surf('flap', 'wool', { color: 0x7f774f, roughness: 0.95, metalness: 0 }),
    web: () => surf('web', 'wool', { color: 0x5e5a3c, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }), stick: () => surf('stick', null, { color: 0xa8452c, roughness: 0.78, metalness: 0 }),
    end: () => surf('end', null, { color: 0xd8bd8a, roughness: 0.85, metalness: 0 }), tape: () => surf('tape', null, { color: 0x1c1b19, roughness: 0.6, metalness: 0 }),
    brass: () => surf('brass', null, { color: 0xc09a50, roughness: 0.36, metalness: 0.85 }), box: () => surf('box', 'castIron', { color: 0x8c9080, roughness: 0.6, metalness: 0.5 }),
    face: () => surf('face', null, { color: 0x16181a, roughness: 0.42, metalness: 0.2 }), red: () => surf('red', null, { color: 0xb0281c, roughness: 0.5, metalness: 0 }),
    on: () => mk('sat_on', { color: 0xff6a40, emissive: 0xff2a10, emissiveIntensity: 3.4, roughness: 0.3 }), off: () => mk('sat_off', { color: 0x38100a, roughness: 0.25, metalness: 0 }),
  };
  const GE = {}, geo = (k, f) => GE[k] || (GE[k] = f());
  const cyl = (k, r0, r1, h, n) => geo(k, () => new THREE.CylinderGeometry(r0, r1, h, n || 12));
  // a stuffed shape: a box of half sizes a, b, c with soft edges (e: the smaller, the squarer), sagging and creased as full cloth is
  function pillow(a, b, c, e, sag, uv) {
    const g = new THREE.SphereGeometry(1, 40, 24), p = g.attributes.position, q = (v) => Math.sign(v) * Math.pow(Math.abs(v), e), t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.hypot(x, z) || 1e-6, kr = Math.pow(h, e), X = q(x / h) * kr, Z = q(z / h) * kr, Y = q(y), m = Math.max(Math.abs(X), Math.abs(Z), 1e-6);
      const f = 1 + sag * (-Y) * (1 - Y * Y * 0.5), cr = sag * 0.14 * (Math.sin(X * 9 + Y * 5) * Math.sin(Y * 8 - X * 3) + 0.6 * Math.sin(Z * 11 + Y * 13));
      p.setXYZ(i, X * a * f * (1 + cr * 0.4), Y * b * (1 - sag * 0.12 * m * m), Z * c * (f + cr)); t.setXY(i, t.getX(i) * uv[0], t.getY(i) * uv[1]);
    }
    g.computeVertexNormals(); const n = g.attributes.normal, w = 41; for (let j = 0; j <= 24; j++) { const s = j * w, k = s + 40, x = n.getX(s) + n.getX(k), y = n.getY(s) + n.getY(k), z = n.getZ(s) + n.getZ(k), l = Math.hypot(x, y, z) || 1; n.setXYZ(s, x / l, y / l, z / l); n.setXYZ(k, x / l, y / l, z / l); }
    return g;
  }
  // a flat band along pts, w wide across dir, th thick
  function band(pts, w, th, dir) {
    const cu = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2])), false, 'centripetal'), n = pts.length * 7, pos = [], uv = [], ix = [], ac = V(dir[0], dir[1], dir[2]), q = V(), T = V(), N = V(), L = cu.getLength();
    for (let i = 0; i <= n; i++) {
      cu.getPointAt(i / n, q); cu.getTangentAt(i / n, T); const ax = ac.clone().addScaledVector(T, -ac.dot(T)).normalize(); N.crossVectors(T, ax).normalize();
      for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1], [-1, 1]]) { pos.push(q.x + ax.x * a * w / 2 + N.x * b * th / 2, q.y + ax.y * a * w / 2 + N.y * b * th / 2, q.z + ax.z * a * w / 2 + N.z * b * th / 2); uv.push((a + 1) * w * 2, i / n * L * 5); }
      if (i < n) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 5; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g = g.toNonIndexed ? g.toNonIndexed() : g; g.computeVertexNormals(); return g;
  }
  const wire = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), 18, r, 6);
  // the words stencilled on the pouch
  let sten = null;
  function stencil() {
    if (sten) return sten;
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.clearRect(0, 0, 256, 128); x.fillStyle = 'rgba(232,206,112,0.92)'; x.textAlign = 'center';
    x.font = '700 30px "Arial Narrow",Arial,sans-serif'; x.fillText('CHARGE', 128, 34); x.fillText('DEMOLITION', 128, 68); x.font = '700 22px "Arial Narrow",Arial,sans-serif'; x.fillText('20 LBS  TNT', 128, 102);
    x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { x.globalAlpha = Math.random() * 0.8; x.fillRect(Math.random() * 256, Math.random() * 128, rnd(1, 4), rnd(1, 3)); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (sten = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  // The bag, its foot at the origin, its front to +z, 0.42 m wide: held: hung from its strap drawn up to HANG over the foot; else the strap
  // lies slack about it. userData: lamps (three), top (the large one), ring (the igniter's, pulled)
  const HANG = S.HANG = 0.46;
  function bag(held) {
    const g = new THREE.Group(), put = (ge, m, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(ge, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); g.add(o); return o; };
    put(geo('body', () => pillow(0.205, 0.135, 0.09, 0.42, 0.1, [5, 2.4])), M.canvas(), 0, 0.135, 0);
    put(geo('pouch', () => pillow(0.15, 0.078, 0.032, 0.36, 0.08, [3.4, 1.2])), M.flap(), 0, 0.1, 0.083);
    put(geo('lip', () => pillow(0.2, 0.02, 0.092, 0.45, 0.05, [5, 0.6])), M.flap(), 0, 0.252, 0);
    put(geo('back', () => band([[0, 0.25, -0.085], [0, 0.285, -0.118], [0, 0.22, -0.135], [0, 0.09, -0.122]], 0.34, 0.007, [1, 0, 0])), M.flap());
    put(geo('sten', () => new THREE.PlaneGeometry(0.15, 0.075)), stencil(), 0, 0.083, 0.1165, -0.04);
    // (the charges: two rows of sticks standing out of it, each a little askew, taped together)
    for (let i = 0; i < 9; i++) { const b = i >= 5, x = b ? -0.075 + (i - 5) * 0.05 : -0.1 + i * 0.05, z = b ? -0.03 : 0.018, y = 0.262 + 0.012 * Math.sin(i * 2.7), rx = 0.05 * Math.sin(i * 4.1), rz = 0.05 * Math.sin(i * 1.9 + 1); put(cyl('stk', 0.0235, 0.0235, 0.15, 16), M.stick(), x, y, z, rx, 0, rz); const e = put(cyl('ske', 0.0205, 0.0225, 0.008, 16), M.end(), x - Math.sin(rz) * 0.078, y + 0.078, z + Math.sin(rx) * 0.078, rx, 0, rz); e.renderOrder = 0; }
    put(geo('tape', () => band([[-0.128, 0.3, 0.018], [-0.1, 0.3, 0.0455], [0, 0.3, 0.046], [0.1, 0.3, 0.0455], [0.128, 0.3, 0.018], [0.105, 0.3, -0.052], [0, 0.3, -0.058], [-0.105, 0.3, -0.052], [-0.1285, 0.3, 0.012]], 0.024, 0.003, [0, 1, 0])), M.tape());
    for (const s of [-1, 1]) {
      put(geo('belt' + s, () => band([[s * 0.12, 0.012, 0.085], [s * 0.12, 0.1, 0.118], [s * 0.12, 0.2, 0.101], [s * 0.118, 0.272, 0.078], [s * 0.116, 0.29, 0.02], [s * 0.116, 0.288, -0.07], [s * 0.118, 0.2, -0.143], [s * 0.118, 0.04, -0.1]], 0.03, 0.0055, [1, 0, 0])), M.web());
      const y = 0.162, z = 0.1145; for (const q of [-1, 1]) { put(geo('bkv', () => new THREE.BoxGeometry(0.005, 0.034, 0.006)), M.brass(), s * 0.12 + q * 0.0205, y, z); put(geo('bkh', () => new THREE.BoxGeometry(0.046, 0.005, 0.006)), M.brass(), s * 0.12, y + q * 0.0165, z); } put(geo('bkp', () => new THREE.BoxGeometry(0.004, 0.036, 0.004)), M.brass(), s * 0.12, y, z + 0.004);
    }
    // (the timer on its front: a cast box, three lamps in a row on its face, the large one over it under a wire guard, the igniter at its side)
    const X = G.GFX, rb = (w, h, d, r) => (X && X.rbox ? X.rbox(w, h, d, r) : new THREE.BoxGeometry(w, h, d)), tz = 0.115;
    put(geo('tb', () => rb(0.13, 0.075, 0.05, 0.008)), M.box(), 0, 0.213, tz); put(geo('tf', () => rb(0.108, 0.04, 0.006, 0.002)), M.face(), 0, 0.206, tz + 0.025);
    for (const a of [-1, 1]) for (const b of [-1, 1]) put(geo('scr', () => new THREE.SphereGeometry(0.0045, 8, 6)), M.brass(), a * 0.058, 0.213 + b * 0.031, tz + 0.0245);
    const lamps = [-1, 0, 1].map((i) => { put(cyl('lmr', 0.0135, 0.0145, 0.006, 16), M.brass(), i * 0.034, 0.206, tz + 0.029, Math.PI / 2); return put(geo('lmp', () => new THREE.SphereGeometry(0.0108, 14, 10)), M.off(), i * 0.034, 0.206, tz + 0.033); });
    put(cyl('tpb', 0.02, 0.022, 0.012, 16), M.brass(), 0, 0.256, tz); const top = put(geo('tpl', () => new THREE.SphereGeometry(0.0165, 16, 12)), M.off(), 0, 0.27, tz);
    for (const a of [0, Math.PI / 2]) put(geo('grd', () => new THREE.TorusGeometry(0.0225, 0.0018, 6, 16, Math.PI)), M.brass(), 0, 0.262, tz, 0, a);
    put(cyl('ig', 0.0105, 0.0105, 0.095, 14), M.brass(), -0.095, 0.226, tz - 0.004, 0, 0, Math.PI / 2 - 0.25); put(cyl('igc', 0.0135, 0.0135, 0.02, 14), M.box(), -0.132, 0.2355, tz - 0.004, 0, 0, Math.PI / 2 - 0.25);
    const ring = put(geo('rg', () => new THREE.TorusGeometry(0.0165, 0.0023, 8, 22)), M.brass(), -0.163, 0.2435, tz - 0.004, 0.5, 0.4);
    put(geo('w1', () => wire([[0.055, 0.24, tz], [0.09, 0.29, 0.1], [0.085, 0.345, 0.04], [0.05, 0.346, 0.018]], 0.0032)), M.red()); put(geo('w2', () => wire([[0.045, 0.245, tz], [0.05, 0.31, 0.11], [0.02, 0.352, 0.05], [0, 0.344, 0.018]], 0.0032)), M.tape());
    for (const s of [-1, 1]) put(geo('dr', () => new THREE.TorusGeometry(0.017, 0.0032, 8, 18)), M.brass(), s * 0.212, 0.212, 0, 0, Math.PI / 2);
    if (held) put(geo('strU', () => band([[-0.212, 0.212, 0], [-0.2, 0.3, 0], [-0.11, 0.4, 0], [-0.03, HANG, 0], [0.03, HANG, 0], [0.11, 0.4, 0], [0.2, 0.3, 0], [0.212, 0.212, 0]], 0.036, 0.005, [0, 0, 1])), M.web());
    else put(geo('strD', () => band([[-0.212, 0.212, 0], [-0.262, 0.14, 0.02], [-0.275, 0.03, 0.05], [-0.22, 0.008, 0.16], [-0.06, 0.006, 0.215], [0.1, 0.006, 0.2], [0.235, 0.008, 0.15], [0.285, 0.03, 0.05], [0.262, 0.14, 0.01], [0.212, 0.212, 0]], 0.036, 0.005, [0, 0.55, 0.85])), M.web());
    g.userData = { lamps, top, ring, n: -1, hot: false };
    g.traverse((o) => { if (o.isMesh) { o.raycast = () => {}; o.castShadow = !held; o.receiveShadow = !held; } });
    return g;
  }
  S.bag = bag;
  // n of its three lamps lit; hot: the large one
  const lit = (g, n, hot) => { const u = g.userData; if (u.n !== n) { u.n = n; u.lamps.forEach((o, i) => { o.material = i < n ? M.on() : M.off(); }); } if (u.hot !== hot) { u.hot = hot; u.top.material = hot ? M.on() : M.off(); } };

  // ================================================================ what stands in the world for a while
  const live = [], upd0 = VX.update, clr0 = VX.clear, cnt0 = VX.liveCount, pool = [], rings = [];
  VX.update = function (dt) { upd0.apply(VX, arguments); for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; let ok = false; try { ok = e.update(dt); } catch (err) { console.error(err); } if (!ok) { e.dispose(); live.splice(live.indexOf(e), 1); } } };
  VX.clear = function () { clr0.apply(VX, arguments); for (const e of live) e.dispose(); live.length = 0; S.own.length = 0; };
  VX.liveCount = () => cnt0.call(VX) + live.length;
  // (the ring that closes on the bag as its time runs out)
  const closeMat = () => geo('closeM', () => new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const closing = () => rings.pop() || (() => { const o = new THREE.Mesh(geo('close', () => { const q = new THREE.RingGeometry(0.985, 1, 96); q.rotateX(-Math.PI / 2); return q; }), closeMat().clone()); o.renderOrder = 6; o.raycast = () => {}; return o; })();

  // its flight: where it is at each moment, [t, x, y, z] after one another. From a (the hand) to b (the spot on the floor), over in an arc;
  // what it meets on the way stops it, and it falls to the floor there
  S.path = function (a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), T = clamp(0.36 + d * 0.03, 0.45, 1.05), h = 0.5 + d * 0.085, N = 14, o = [], w = G.world, p = a.clone(), q = V(), dir = V();
    const at = (u, to) => to.set(a.x + (b.x - a.x) * u, a.y + (b.y + 0.02 - a.y) * u + 4 * h * u * (1 - u), a.z + (b.z - a.z) * u);
    o.push(0, r2(a.x), r2(a.y), r2(a.z));
    for (let i = 1; i <= N; i++) {
      at(i / N, q); dir.subVectors(q, p); const l = dir.length(); dir.divideScalar(l || 1);
      const hit = l > 1e-4 && w.raycast(p, dir, l + 0.25);
      if (hit && Math.hypot(hit.point.x - b.x, hit.point.z - b.z) + Math.abs(hit.point.y - b.y) > 0.7) {
        const n = hit.normal, x = hit.point.x + n.x * 0.35, z = hit.point.z + n.z * 0.35, f = floorOk(x, hit.point.y + (n.y > 0.5 ? 0.3 : 0), z);
        if (f !== null) { const t = T * (i - 1 + Math.min(1, hit.t / l)) / N, y = Math.max(f, hit.point.y - 0.2), fall = Math.sqrt(2 * Math.max(0, y - f) / 20); o.push(r2(t), r2(x), r2(y), r2(z)); for (let k = 1; k <= 4 && fall > 0.03; k++) o.push(r2(t + fall * k / 4), r2(x), r2(y - (y - f) * k * k / 16), r2(z)); return o; }
      }
      o.push(r2(T * i / N), r2(q.x), r2(q.y), r2(q.z)); p.copy(q);
    }
    return o;
  };
  const along = (L, t, to) => { const n = L.length / 4; let i = 0; while (i < n - 2 && t > L[(i + 1) * 4]) i++; const a = i * 4, b = a + 4, u = clamp((t - L[a]) / Math.max(1e-4, L[b] - L[a]), 0, 1); return to.set(L[a + 1] + (L[b + 1] - L[a + 1]) * u, L[a + 2] + (L[b + 2] - L[a + 2]) * u, L[a + 3] + (L[b + 3] - L[a + 3]) * u); };
  S.endOf = (L) => ({ t: L[L.length - 4], p: V(L[L.length - 3], L[L.length - 2], L[L.length - 1]) });

  // name: the bag's; L: its flight (S.path); fuse: how long it lies there; r: how far its blast goes
  VX.satchelFly = function (name, L, fuse, r) {
    if (!G.scene || !Array.isArray(L) || L.length < 8) return;
    const end = S.endOf(L), g = pool.pop() || bag(false), yaw = Math.atan2(end.p.x - L[1], end.p.z - L[3]) + Math.PI, lay = 0.1 * Math.sin(name.length + L[1] * 7); let t = 0, down = false, ring = null, close = null, ph = 0, n = 4, hum = 0;
    g.scale.setScalar(S.K); g.visible = true; g.userData.ring.visible = false; lit(g, 3, false); G.scene.add(g);
    G.sfx.make(V(L[1], L[2], L[3]), 0.8, 0.5, (k) => { k.nz({ f: [['bandpass', 420, 0.8, 900, 0.35]], g: 0.7, a: 0.05, d: 0.35 }); k.nz({ f: [['highpass', 3200]], g: 0.12, a: 0.01, d: 0.6 }); });
    live.push({
      name,
      update(dt) {
        t += dt; const u = t - end.t;
        if (u < 0) { along(L, t, g.position); const k = t / end.t; g.rotation.set(-2 * Math.PI * k * (1 - 0.12 * k) * 1.12 + 0.24, yaw, 0.5 * Math.sin(k * 3)); if (Math.random() < dt * 40) G.fx.norm.spawn(g.position.x, g.position.y + 0.3, g.position.z, 0, 0.2, 0, 0.7, 0.07, 0.3, 0.6, 0.58, 0.54, 0.4, -0.1, 0.8); return true; }
        if (!down) {
          down = true; n = Math.ceil(fuse); ring = SC.laidRing ? SC.laidRing(end.p, r) : null; close = closing(); close.position.set(end.p.x, end.p.y + 0.09, end.p.z); G.scene.add(close);
          G.fx.dust(end.p.clone().setY(end.p.y + 0.05), UP, 0x8a8070, 10);
          G.sfx.make(end.p, 0.7, 0.9, (k) => { k.tn({ f0: 120, f1: 48, g: 0.9, a: 0.002, d: 0.16 }); k.nz({ buf: 'brown', f: [['lowpass', 700, 0.7, 200, 0.15]], g: 0.9, a: 0.002, d: 0.16 }); k.nz({ t: k.t + 0.02, f: [['bandpass', 2600, 2]], g: 0.16, a: 0.001, d: 0.05 }); k.nz({ t: k.t + 0.14, buf: 'brown', f: [['lowpass', 420]], g: 0.4, a: 0.002, d: 0.1 }); });
        }
        const left = Math.max(0, fuse - u), b = Math.exp(-u * 9) * Math.abs(Math.cos(u * 17)) * 0.09;
        g.position.set(end.p.x, end.p.y + b, end.p.z); g.rotation.set(-0.16 * Math.exp(-u * 7) * Math.cos(u * 19), yaw, lay + 0.1 * Math.exp(-u * 6) * Math.sin(u * 15));
        // (the large lamp beats faster and faster, and burns on through the last quarter of a second; a small one goes out with each second)
        const hz = 2 + 7 * Math.pow(1 - left / fuse, 2), was = ph; ph += hz * dt; const beat = Math.floor(ph) !== Math.floor(was) || t - dt < end.t, hot = left < 0.28 || ph % 1 < 0.42, m = Math.ceil(left - 1e-4);
        lit(g, m, hot);
        const lx = g.position.x + Math.sin(yaw) * 0.115 * S.K, ly = g.position.y + 0.27 * S.K, lz = g.position.z + Math.cos(yaw) * 0.115 * S.K;
        if (beat) { G.fx.add.spawn(lx, ly, lz, 0, 0, 0, 0.5 / hz + 0.05, 0.9, 0.4, 1.5, 0.3, 0.12, 0.9, 0, 0); const p1 = 1560 + 500 * (1 - left / fuse); G.sfx.make(V(lx, ly, lz), 0.14, 0.34, (k) => { k.tn({ f0: p1, f1: p1, g: 0.5, a: 0.002, d: 0.055, type: 'square' }); k.tn({ f0: p1 * 2, f1: p1 * 2, g: 0.14, a: 0.002, d: 0.04 }); }, 0.15); }
        if (m !== n) { n = m; if (m > 0) { G.fx.ring(V(end.p.x, end.p.y + 0.1, end.p.z), r, 0xff8a40, 0.4); G.sfx.make(V(lx, ly, lz), 0.3, 0.55, (k) => { k.tn({ f0: 940, f1: 930, g: 0.6, a: 0.002, d: 0.16, type: 'triangle' }); k.nz({ f: [['bandpass', 3100, 4]], g: 0.3, a: 0.001, d: 0.02 }); }, 0.3); } }
        if (!hum && left < 0.45 && left > 0) { hum = 1; G.sfx.make(V(lx, ly, lz), 0.5, 0.5, (k) => { k.tn({ f0: 900, f1: 3400, g: 0.35, a: 0.2, d: 0.26, type: 'sawtooth' }); k.nz({ f: [['highpass', 4200]], g: 0.3, a: 0.3, d: 0.15 }); }, 0.2); }
        if (Math.random() < dt * 24) G.fx.norm.spawn(lx - Math.cos(yaw) * 0.2, ly - 0.08, lz + Math.sin(yaw) * 0.2, rnd(-0.1, 0.1), 0.6, rnd(-0.1, 0.1), 0.9, 0.05, 0.3, 0.62, 0.6, 0.56, 0.38, -0.3, 0.9);
        if (ring) ring.set((0.55 + 0.45 * (hot ? 1 : 0)) * Math.min(1, u / 0.15));
        const q = left / fuse; close.visible = q > 0.02; close.scale.set(Math.max(0.01, r * q), 1, Math.max(0.01, r * q)); close.material.opacity = 0.35 + 0.5 * (1 - q);
        return u < fuse + 1;   // (the blast takes it away: satchelBoom; one never told of goes by itself)
      },
      dispose() { if (g.parent) { g.parent.remove(g); pool.push(g); } if (ring) { ring.free(); ring = null; } if (close) { if (close.parent) close.parent.remove(close); rings.push(close); close = null; } },
    });
  };

  // The blast: a white instant, a ball of fire as wide as a house rolling up into soot, a wall of dust running out over the floor to where
  // its reach ends, clods and burning scraps thrown high, and the smoke standing over it. name: the bag it takes away
  VX.satchelBoom = function (name, at, r, k0) {
    for (let i = live.length - 1; i >= 0; i--) if (live[i].name === name) { live[i].dispose(); live.splice(i, 1); }
    if (!at || !(r > 0)) return;
    const x = at.x, y = at.y, z = at.z, s = r / 12, q = k0 || 1, N = G.fx.norm, AD = G.fx.add;
    VX.fireball(V(x, y + 1.4 * s, z), r * 0.5); VX.fireball(V(x + rnd(-1, 1) * s, y + 3.4 * s, z + rnd(-1, 1) * s), r * 0.34);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rnd(0, 1); VX.fireball(V(x + Math.cos(a) * 3 * s, y + 0.9 * s, z + Math.sin(a) * 3 * s), r * 0.24); }
    AD.spawn(x, y + 1.5 * s, z, 0, 0, 0, 0.13, r * 0.9, r * 1.5, 2.4, 2.0, 1.5, 1, 0, 0);
    // (fire torn off the ball, rolling out and up, going to soot)
    for (let i = 0; i < 34 * q; i++) { const a = rnd(0, 6.283), e = Math.pow(Math.random(), 0.7) * 1.4, v = rnd(7, 15) * s, c = Math.cos(e); AD.spawn(x, y + 1 * s, z, Math.cos(a) * c * v, Math.sin(e) * v + 2, Math.sin(a) * c * v, rnd(0.28, 0.6), rnd(1.6, 2.6) * s, rnd(3.2, 5) * s, 1.5, rnd(0.45, 0.75), 0.13, 0.75, -2, 2.6); }
    for (let i = 0; i < 46 * q; i++) { const a = rnd(0, 6.283), h = Math.random(), c = (1 - h * 0.6) * Math.sqrt(Math.random()), k = rnd(0.05, 0.1); N.spawn(x + Math.cos(a) * c * 2.2 * s, y + 0.6 + h * 2 * s, z + Math.sin(a) * c * 2.2 * s, Math.cos(a) * c * rnd(3, 7) * s, (3 + 9 * h) * s, Math.sin(a) * c * rnd(3, 7) * s, rnd(1.4, 2.5), rnd(1.8, 2.6) * s, rnd(3.8, 6) * s, k * 1.15, k, k * 0.86, 0.86, -0.3, 1.9); }
    // (the wall of dust: low, fast, stopping where the reach ends)
    for (let i = 0; i < 60 * q; i++) { const a = i / (60 * q) * 6.283 + rnd(0, 0.11), v = r * rnd(2.5, 3.3), k = rnd(0.3, 0.42); N.spawn(x + Math.cos(a) * 1.4 * s, y + 0.45, z + Math.sin(a) * 1.4 * s, Math.cos(a) * v, rnd(0.2, 1.6), Math.sin(a) * v, rnd(1.0, 1.9), rnd(0.9, 1.3) * s, rnd(2.6, 3.9) * s, k, k * 0.89, k * 0.72, 0.62, -0.06, 3.1); }
    for (let i = 0; i < 40 * q; i++) { const a = rnd(0, 6.283), v = rnd(3, 15) * s; G.fx.drops.spawn(x, y + 0.5, z, Math.cos(a) * v, rnd(8, 20), Math.sin(a) * v, rnd(1.5, 2.6), rnd(0.06, 0.15), 0.12, 0.1, 0.075, 14, 0.1, 0.03); }
    for (let i = 0; i < 34 * q; i++) { const a = rnd(0, 6.283), v = rnd(10, 26) * s; G.fx.streak.spawn(x, y + 0.8, z, Math.cos(a) * v, rnd(4, 20), Math.sin(a) * v, rnd(0.35, 0.95), 0.03, 3.4, 1.6, 0.55, 13, 0.7, 0.05); }
    const W = G.world; if (W && W.mats) G.fx.debris(V(x, y + 0.7, z), W.mats.rock || W.mats.floor, 12, 0.5 * s, 17);
    G.fx.flash(V(x, y + 2 * s, z), 0xffb060, 220, 0.22, r * 4); G.fx.ring(V(x, y + 0.12, z), r, 0xffb070, 0.34); VX.nova(V(x, y, z), r, 0.26, { style: 'shock', dome: false });
    G.fx.decal(V(x, y + 0.025, z), UP, 'crack', r * 0.9, true); G.fx.decal(V(x, y + 0.03, z), UP, 'scorch', r * 1.15, true);
    const me = P(), d = me && me.pos ? me.pos.distanceTo(at) : 99; if (d < 60) me.addShake(1.1 * Math.pow(1 - d / 60, 1.3));
    G.sfx.explosion(V(x, y + 1, z), 2.2);
    G.sfx.make(V(x, y + 1, z), 3.4, 1.3, (k) => {
      k.nz({ f: [['highpass', 1100]], g: 0.9, a: 0.0006, d: 0.035 }); k.smp('explosion_tail', 1, 0.5); k.tn({ f0: k.vr(74, 0.04), f1: 17, g: 1.5, a: 0.002, d: 1.5 }); k.tn({ f0: 150, f1: 38, g: 0.8, a: 0.001, d: 0.34, type: 'triangle' });
      k.nz({ buf: 'brown', f: [['lowpass', 2200, 0.6, 80, 1.5]], g: 1.4, a: 0.002, d: 1.8 }); k.nz({ t: k.t + 0.16, buf: 'brown', f: [['lowpass', 240, 0.7, 60, 2]], g: 0.9, a: 0.12, d: 2.2 });
      for (let i = 0; i < 12; i++) k.nz({ t: k.t + 0.6 + Math.random() * 1.9, buf: i % 2 ? 'white' : 'pink', f: [['bandpass', k.vr(i % 2 ? 2200 : 620, 0.4), 3]], g: 0.06 + Math.random() * 0.07, a: 0.001, d: 0.03 + Math.random() * 0.06 });
    }, 0.85);
  };

  // ================================================================ what it does
  let seq = 0; const tag = Math.random().toString(36).slice(2, 7);
  const blastR = (p) => p.r * (1 + (P().stats.explosionRadius || 0));
  function blow(b) {
    const i = S.own.indexOf(b); if (i >= 0) S.own.splice(i, 1);
    C.explode(V(b.at.x, b.at.y + 0.5, b.at.z), b.r, b.dmg, { src: 'skill', sk: ID, ult: true, noFx: true, knock: 15, shake: 0 });
    VX.satchelBoom(b.name, b.at, b.r * (1 + (P().stats.explosionRadius || 0)), b.k);
    if (b.burn) C.zone(b.at.clone(), S.fire.r, S.fire.dur, 'fire', b.burn);
  }
  // one bag on its way to `to`; o: { dmg, r, fuse, k, burn, pull }
  function toss(from, to, o) {
    const L = S.path(from, to), e = S.endOf(L), area = G.game.area, w = G.world, b = Object.assign({ name: tag + (++seq), at: e.p, t: -e.t, down: false }, o);
    S.own.push(b); VX.satchelFly(b.name, L, o.fuse, blastR({ r: o.r }));
    A.flow((dt) => {
      if (G.game.area !== area || G.world !== w || !S.own.includes(b)) return false;
      b.t += dt; b.down = b.t >= 0;
      if (b.pull && b.down && b.t >= b.fuse - S.pull) { b.pull = false; C.zone(b.at.clone(), b.r, Math.max(0.1, Math.min(S.pull, b.fuse - b.t)), 'drag'); }
      if (b.t < b.fuse) return true;
      blow(b); return false;
    });
  }
  // where a second one is put: beside the first, as seen from you, on a floor in its sight
  function beside(at) {
    const me = P().pos, d = V(at.x - me.x, 0, at.z - me.z); if (d.lengthSq() < 0.01) d.set(0, 0, 1); d.normalize();
    for (const s of [1, -1]) for (const l of [3, 1.8]) { const x = at.x - d.z * s * l, z = at.z + d.x * s * l, f = floorOk(x, at.y + 1, z); if (f !== null && Math.abs(f - at.y) < 1.2 && G.world.los(V(at.x, at.y + 0.6, at.z), V(x, f + 0.6, z))) return V(x, f, z); }
    return at.clone();
  }
  const handAt = () => { const me = P(), f = me.forward ? me.forward() : V(0, 0, -1), e = me.eyePos(); const r = V(-f.z, 0, f.x).normalize(), o = e.clone().addScaledVector(f, 0.55).addScaledVector(r, 0.14); o.y -= 0.3; return G.world.los(e, o) ? o : e; };
  A.newCast[ID] = function (sk, p, m, sc, place) {
    let at = place && place.at ? place.at.clone() : null; if (!at) { const q = SC.aimAt(S.REACH); if (!q.ok) return false; at = q.p; }
    const area = G.game.area, o = { dmg: sc(p.dmg), r: p.r, fuse: p.fuse, k: 1, burn: m.x_fire ? sc(S.fire.dps) : 0, pull: !!m.x_pull }, two = m.x_twin ? beside(at) : null;
    P().satT = G.game.time;
    A.task(() => { if (G.game.area === area) toss(handAt(), at, o); }, S.REL);
    if (two) A.task(() => { if (G.game.area === area) toss(handAt(), two, Object.assign({}, o, { dmg: o.dmg * S.twin, k: 0.6, burn: 0, pull: false })); }, S.REL + 0.3);
    return true;
  };
  const clr = A.clearUltAuras; A.clearUltAuras = function () { for (const b of S.own.slice()) { VX.satchelBoom(b.name); } S.own.length = 0; return clr && clr.apply(this, arguments); };
  // (手動起爆: its key again once one lies there)
  const armed = (sk) => !!A.skm(ID).x_early && S.own.some((b) => b.down && b.t < b.fuse) && !!sk;

  // ================================================================ your arms (castanim.js: the right hand the main one; x to its own side)
  // The bag off the shoulder and held out by its strap, low at the right; the left hand to the igniter's ring and out with it; the bag swung
  // back by the hip and slung forward from under, the arm going on after it
  let prop = null, pulled = null;
  const held = () => { if (!prop) { prop = new THREE.Group(); const b = quiet(bag(true)); b.scale.setScalar(0.6); b.position.y = -HANG * 0.6; prop.add(b); prop.userData.b = b; } return prop; };
  const pin = () => pulled || (pulled = (() => { const g = new THREE.Group(); const r = new THREE.Mesh(geo('rg', () => null), M.brass()), s = new THREE.Mesh(cyl('pn', 0.0022, 0.0022, 0.045, 8), M.brass()); r.scale.setScalar(0.8); s.rotation.z = Math.PI / 2; s.position.x = 0.034; g.add(r, s); g.position.set(-0.012, -0.05, -0.1); return quiet(g); })());
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
  // (it hangs straight down from the fist however that is turned, but for the swing it is given: sw ahead, rl to the side)
  const hang = (c, rig, sw, rl, yw) => { const o = c.prop; if (!o || !rig || !rig.R) return; const root = rig.R.g.parent; root.getWorldQuaternion(_q); rig.R.hand.getWorldQuaternion(_q2).invert(); o.quaternion.copy(_q2.multiply(_q).multiply(_q.setFromEuler(_e.set(sw, yw || 0, rl || 0)))); o.position.set(0.004, -0.046, -0.078); };
  const F = () => (KIT.gripFist ? KIT.gripFist() : 'fist'), EL = [0.42, -0.46, -0.12], LIFT = [0.145, 0.025, -0.47], QH = [0.3, 0.1, 0.12];
  const ready = { p: LIFT, q: QH, el: EL };
  CH.move(ID + '_aim', () => ({ take: 0.34, t2: 0.8, t3: 1.6, both: true, a: Object.assign({ f: F() }, ready), start: { p: [0.3, -0.06, -0.12], q: [0.5, 0.2, 0.5], f: F(), el: [0.5, -0.3, 0.1] }, from: { p: [0.29, 0.0, -0.3], q: [0.4, 0.15, 0.3], f: F(), el: [0.48, -0.34, 0] }, prop: held,
    off: { a: { p: [0.13, -0.27, -0.36], q: [0.35, 0.5, -0.9], f: 'relax', el: [0.4, -0.5, -0.05] } }, sway: 0.005, shake: [0.0006, 0.0006, 0.0006], body: { a: { d: 0.014, f: 0.006 } },
    tick: (c, t, rig) => { if (!c.prop) return; c.prop.visible = t > 0.03; const u = c.prop.userData.b.userData; u.ring.visible = true; lit(c.prop.userData.b, 0, false); hang(c, rig, 0.34 * Math.exp(-t * 3.2) * Math.cos(t * 7) + 0.012 * Math.sin(t * 1.7), 0.3 * Math.exp(-t * 3) * Math.sin(t * 6 + 0.6) + 0.01 * Math.sin(t * 1.2), 0.16); } }));
  const PULL = 0.27;
  CA.move(ID, () => {
    const REL = S.REL, f = F(), K = (t, p, q, e, x) => Object.assign({ t, p, q, f, e: e || 's', el: EL }, x || {});
    return { dur: 1.3, hit: PULL, rel: REL, both: true, side: 'R', prop: held,
      main: [K(0, LIFT, QH), K(0.16, [0.135, 0.03, -0.46], QH, 'o'), K(PULL - 0.03, [0.135, 0.028, -0.46], QH, 's', { s: 0.0008 }), K(PULL + 0.04, [0.155, 0.018, -0.455], QH, 'o'), K(0.45, [0.28, -0.14, -0.24], [-0.35, 0.1, 0.25], 's', { el: [0.5, -0.36, 0.12] }), K(REL, [0.11, 0.0, -0.6], [0.55, 0.05, 0.1], 's', { f: 'release', on: true, el: [0.36, -0.42, -0.22] }),
        K(REL + 0.13, [0.05, 0.06, -0.58], [1.0, 0.1, 0.15], 'o', { f: 'splay', el: [0.34, -0.36, -0.2] }), K(REL + 0.3, [0.1, -0.1, -0.5], [0.6, 0.1, 0], 's', { f: 'relax' }), { t: 1.3, p: 'rest', q: [-0.4, 0.1, 0.5], f: 'rest', e: 's' }],
      off: [{ t: 0, p: [0.13, -0.27, -0.36], q: [0.35, 0.5, -0.9], f: 'relax', el: [0.4, -0.5, -0.05] }, { t: 0.16, p: [0.05, -0.13, -0.35], q: [0.15, 0.3, -1.0], f: 'hold', e: 'o', el: [0.36, -0.44, -0.05] }, { t: PULL - 0.03, p: [0.046, -0.127, -0.355], f: 'claw', e: 's', s: 0.001, el: [0.36, -0.44, -0.05] }, { t: PULL + 0.07, p: [0.25, -0.1, -0.33], q: [0.3, 0.15, -1.1], f: 'claw', e: 'o', on: true, el: [0.46, -0.3, -0.02] },
        { t: 0.5, p: [0.27, -0.16, -0.36], q: [0.3, 0.1, -1.0], f: 'claw', e: 's', el: [0.46, -0.36, -0.02] }, { t: 0.66, p: [0.3, -0.24, -0.34], q: [0.2, 0, -0.8], f: 'splay', e: 's', el: [0.48, -0.42, 0] }, { t: 1.0, p: [0.27, -0.44, -0.26], q: [0, 0.1, -0.3], f: 'relax', e: 'i' }, { t: 1.3, p: 'rest', q: [-0.4, 0.1, 0.5], f: 'rest', e: 's' }],
      body: [{ t: 0, d: 0.014, f: 0.006 }, { t: PULL + 0.04, d: 0.01, r: 0.012, y: -0.008 }, { t: 0.48, d: 0.035, f: -0.03, r: 0.022, y: -0.02, p: 0.006 }, { t: REL + 0.04, d: 0.05, f: 0.06, r: -0.016, y: 0.022, p: -0.016 }, { t: 0.95, d: 0.014, f: 0.01 }, { t: 1.3 }],
      jolt: [[PULL, 0.06], [REL, 0.1]], snd: [[0, 'cl', 1], [0.1, 'cl', 0.7], [0.36, 'sw', 0.22, 0.16], [REL - 0.1, 'sw', 0.55, 0.24], [0.9, 'cl', 0.8]],
      tick: (c, t, rig) => {
        if (c.prop) { c.prop.visible = t < REL; const b = c.prop.userData.b; b.userData.ring.visible = t < PULL; lit(b, t > PULL ? 3 : 0, t > PULL && (t - PULL) % 0.22 < 0.12); hang(c, rig, t < 0.3 ? 0.06 * Math.sin(Math.max(0, t - PULL) * 20) : -0.55 * sm(0.3, 0.45, t) + 1.6 * sm(0.46, REL - 0.03, t), 0.05 * sm(PULL, PULL + 0.05, t), 0.16); }
        if (t >= PULL && !c.popped) { c.popped = true; pop(); }
        const q = pin(), on = t >= PULL && t < 0.66; if (on && q.parent !== rig.L.hand) rig.L.hand.add(q); else if (!on && q.parent) q.parent.remove(q);
      } };
  });
  // (the igniter: the pop of its cap and the fuse taking)
  const pop = () => G.sfx.make(null, 0.7, 0.6, (k) => { k.nz({ f: [['bandpass', 2400, 1.5]], g: 0.8, a: 0.0008, d: 0.03 }); k.tn({ f0: 420, f1: 180, g: 0.4, a: 0.001, d: 0.05, type: 'triangle' }); k.tn({ t: k.t + 0.02, f0: 3100, f1: 3050, g: 0.12, a: 0.001, d: 0.12 }); k.nz({ t: k.t + 0.05, f: [['highpass', 3600]], g: 0.24, a: 0.02, d: 0.5 }); }, 0.1);
  CA.table({ [ID + '_aim']: { m: ID + '_aim', side: 'R' }, [ID]: { m: ID, side: 'R' } });
  SC.set({ [ID]: { k: 'place', again: true, on: armed, rest: () => 0, end: () => { for (const b of S.own) if (b.down) b.fuse = Math.min(b.fuse, b.t); }, say: '投げる場所を指定',
    spot: (sk) => { const q = SC.aimAt(S.REACH), r = blastR(pOf(sk)), o = SC.ringAt(q.p, r); o.ok = q.ok; if (A.skm(ID).x_twin && q.ok) { const b = beside(q.p); o.loops.push({ pts: SC.ringPts(b.x, b.z, 0.5, 16), y: b.y, closed: true, fade: 0, w: 0.08 }); } o.loops.push({ pts: SC.ringPts(q.p.x, q.p.z, 0.5, 16), y: q.p.y, closed: true, fade: 0.2, w: 0.08 }); return o; } } });

  // ================================================================ seen from outside (your own figure: avatar.js; a mate's: js/coop/body.js)
  // w: the one it is. aim: the bag held up by its strap; go: seconds since it was thrown for. (t, the right arm: up, out, elbow; the left; the chest: forward, turned)
  const OUT = [[0, -0.95, 0.12, -0.75, -0.9, 0.1, -1.1, 0.04, 0.05], [0.24, -1.0, 0.1, -0.8, -1.05, -0.3, -1.25, 0.06, 0.0], [0.34, -1.0, 0.12, -0.75, -0.8, 0.45, -1.3, 0.02, 0.08], [0.48, 0.75, 0.16, -0.25, -0.75, 0.3, -0.9, 0.16, -0.34], [0.64, -1.75, 0.05, -0.12, -0.2, 0.3, -0.6, 0.3, 0.36], [0.8, -2.2, -0.05, -0.2, 0.1, 0.3, -0.5, 0.26, 0.3], [1.25, -0.5, 0.1, -0.5, -0.5, 0.1, -0.5, 0.05, 0]];
  const turn = (o, x, y, z, k) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
  S.pose = function (J, w, dt, aim, go) {
    const on = !w.dead && (aim || (go >= 0 && go < 1.25)); let b = J._sat;
    if (!on) { if (b) b.visible = false; return false; }
    const L = J.arms[0], R = J.arms[1], t = aim ? 0 : go; let i = 0; while (i < OUT.length - 2 && t > OUT[i + 1][0]) i++;
    const A0 = OUT[i], B0 = OUT[i + 1], u = sm(A0[0], B0[0], t), m = (j) => A0[j] + (B0[j] - A0[j]) * u, k = Math.min(1, Math.max(0, dt) * (aim ? 14 : 30)) * (aim ? 1 : 1 - sm(1.0, 1.25, t));
    turn(R.sh, m(1), 0, -m(2), k); turn(R.el, m(3), 0, 0, k); turn(L.sh, m(4), 0, m(5), k); turn(L.el, m(6), 0, 0, k); turn(J.chest, m(7), m(8), 0, k);
    const see = aim || t < S.REL; if (see && !b) { b = J._sat = new THREE.Group(); const q = bag(true); q.position.y = -HANG; b.add(q); b.userData.b = q; R.hand.add(b); }
    if (b) { b.visible = !!see; if (see) { lit(b.userData.b, t > PULL ? 3 : 0, t > PULL && (t - PULL) % 0.22 < 0.12); b.position.set(0, -0.07, 0); R.hand.updateWorldMatrix(true, false); R.hand.getWorldQuaternion(_q2).invert(); b.quaternion.copy(_q2.multiply(_q.setFromEuler(_e.set(aim ? 0 : 0.9 * sm(0.34, 0.48, t) - 1.6 * sm(0.5, 0.62, t), (w.yaw || 0) + Math.PI, 0, 'YXZ')))); } }
    return true;
  };
  // (your own: from your own clock)
  S.ownPose = (J, me, dt) => S.pose(J, me, dt, !!(me.castAim && me.castAim.id === ID), me.satT === undefined ? -1 : G.game.time - me.satT);

  // ---------------- made behind the loading screen (VX.warmShow) ----------------
  let warmG = null; const ws0 = VX.warmShow;
  VX.warmShow = function () {
    const back = ws0 ? ws0.apply(VX, arguments) : null;
    try {
      if (!warmG && G.scene) { warmG = new THREE.Group(); const a = bag(false); lit(a, 2, true); warmG.add(a, closing()); warmG.traverse((o) => { o.frustumCulled = false; }); }
      if (warmG && G.scene) { warmG.position.set(0, -500, 0); warmG.visible = true; G.scene.add(warmG); }
    } catch (e) { /* made at its first use */ }
    return () => { if (back) back(); if (warmG) { warmG.visible = false; if (warmG.parent) warmG.parent.remove(warmG); } };
  };

  // ================================================================ the drawing
  const IC = G.Icons;
  if (IC && IC.def && G.SKILL_BY_ID[ID]) {
    const L = (d, c, o) => Object.assign({ d, c }, o || {}), PG = (...a) => 'M' + a.map((v, i) => (i % 2 ? v + (i < a.length - 1 ? 'L' : '') : v + ' ')).join('') + 'Z', R = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`, O = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
    const sticks = []; for (let i = 0; i < 6; i++) { const x = 128 + i * 43, y = 132 + (i % 2) * 12; sticks.push(L(R(x, y, 38, 120), '#b4472c'), L(R(x + 5, y, 9, 120), '#dc7450', { o: 0.7 }), L(PG(x, y, x + 6, y - 14, x + 32, y - 14, x + 38, y), '#e6cd98')); }
    IC.def('item:' + ID, [
      L('M104 262C70 150 150 34 256 34S442 150 408 262L372 254C396 168 340 72 256 72S116 168 140 254Z', '#6f6a46'),
      ...sticks, L(R(122, 176, 268, 24), '#24211e'),
      L('M92 236Q256 206 420 236Q446 330 430 438Q424 470 392 474Q256 488 120 474Q88 470 82 438Q66 330 92 236Z', '#9c9160'), L('M92 236Q256 206 420 236L424 272Q256 244 88 272Z', '#c2b680'), L('M84 400Q256 424 428 400L430 438Q424 470 392 474Q256 488 120 474Q88 470 82 438Z', '#736b44'),
      L(R(132, 226, 30, 250) + R(350, 226, 30, 250), '#575235'), L(R(124, 318, 46, 38) + R(132, 326, 30, 22) + R(342, 318, 46, 38) + R(350, 326, 30, 22), '#d8ac50', { ev: 1 }),
      L('M190 268h132q12 0 12 12v92q0 12 -12 12h-132q-12 0 -12 -12v-92q0 -12 12 -12Z', '#4a5048'), L(R(194, 304, 124, 50), '#15171a'),
      L(O(220, 329, 16) + O(256, 329, 16) + O(292, 329, 16), '#ff4a26'), L(O(216, 325, 5) + O(252, 325, 5) + O(288, 325, 5), '#ffd0b0'), L(O(256, 262, 24), '#ff3a1c'), L(O(249, 255, 8), '#ffd8c0'),
    ], '🎒');
    const u = G.SKILL_BY_ID[ID]; u.icon = IC.ch('item:' + ID, u.icon);
  }
})();
