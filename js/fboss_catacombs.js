'use strict';
// 納骨壁の大百足 (fb_catacombs): the guardian of the catacombs, met there every time (G.Run.FIELD_BOSS.catacombs).
// The bones of the ossuary walls run together into one long body: each segment a lump of vertebrae packed with skulls and long
// bones, a pair of ribs for legs; the head a knot of skulls round one great one, with a pair of curved bone fangs below and a
// light burning inside it - the light is what to shoot. The head picks the way and every segment follows the same path after it
// (a trail of the head's places), so the body coils, rears and goes under the floor where the head went.
//  phase 1 (100-50%): the bite (a lunge down a lane: step out of it - the head then lies open on the floor), the lash (the head
//    runs a tight circle and the body sweeps round after it: jump as it passes, or stand off), bone shards spat in a fan (cover,
//    or sidestep), the dive (under the floor and up under you: leave the mark)
//  phase 2 (50-0%): faster, the light burns another colour; the coil (it rings you round: out through the gap before it closes)
//    and the rain of bones (it rears up into the vault and bones come down on the marks)
// Weak: the light in its head (a crit spot, struck harder while the fangs are open: after a bite, while it spits).
// Everything that moves is a node under the root, so a co-op guest's copy is posed by the host's rows; the lamp's colour and
// flicker are laid out again in updateHits, which a guest's copy runs every frame as well.
(function () {
  const ID = 'fb_catacombs';
  // ---- the numbers in one place (pokobi to look over): the gate tier's guardian (R.TIER_POW.gate: 4400 health, a blow of 22) ----
  const BASE = { hp: 4400 };
  const DM = { bite: 26, lash: 22, shard: 8, dive: 26, coil: 22, graze: 10, rain: 18 };
  const PH = 0.5;                    // phase 2 begins at this fraction of health
  const SPEED = [5.2, 6.4];
  const BODY_K = 0.8, HEAD_K = 1.15, OPEN_K = 1.8;   // damage taken: the body / the head / the head with its fangs open
  const K = 1.95;                    // the whole body's measure
  const RK = 1.5;                    // the reach of its attacks, at that measure (to its size before: 1)
  const NSEG = 12;
  const SC = [1, 1, 1, 1, 1, 1, 1, 1, 0.88, 0.76, 0.64, 0.52];   // each segment's size (the tail tapers)
  const SEGL = 1.22 * K, SEG0 = 1.2 * K;                         // between segments; head to the first
  const BH = 1.0 * K;                // the head's and the body's height over the floor

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _col = new THREE.Color(), _a = V(), _b = V(), _c = V(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();
  const UP = V(0, 1, 0);
  // whole floor here (extra's last hall: its tiles fall away - bosses6.js BS.terrain; any other hall: everywhere)
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const inHall = (w, p, m) => { p.x = U.clamp(p.x, m, w.W - m); p.z = U.clamp(p.z, m, (w.arenaD || w.D) - m); return p; };

  // the colours of each one of a group: 0 old ivory, 1 soot black, 2 grave moss. lamp: the light inside [phase 1, phase 2]
  const VAR = [
    { bone: 0xffffff, lamp: [0xffb050, 0xff4a2a] },
    { bone: 0x6a6c74, lamp: [0xcfe2ff, 0x7a80ff] },
    { bone: 0xa8b88e, lamp: [0x9cff6a, 0xe050ff] },
  ];

  // ================================================================ the shapes (made once, kept)
  // old bone: yellowed ivory to the colour of earth, the hollows and the sockets dark, grave dirt and soot here and there
  const BONE = [0.66, 0.58, 0.44], BONE2 = [0.54, 0.45, 0.32], DARK = [0.05, 0.035, 0.025], TOOTH = [0.72, 0.64, 0.48], SOIL = [0.26, 0.2, 0.14], SOOT = [0.12, 0.1, 0.08];
  const mx = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V(sx ?? 1, sy ?? sx ?? 1, sz ?? sx ?? 1));
  const hash = (x, y, z) => Math.abs(Math.sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.55) % 1;
  // many pieces into one geometry: position, normal, uv and a vertex colour (mottled, darker where it faces in toward the lump's
  // middle and underneath, earth and soot in patches)
  function merge(items, o) {
    o = o || {};
    let n = 0; const ps = [];
    for (const it of items) { let g = it.g.clone(); if (it.m) g.applyMatrix4(it.m); if (g.index) g = g.toNonIndexed(); ps.push([g, it.c, it.flat]); n += g.attributes.position.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
    const cy = o.cy || 0;
    let q = 0;
    for (const [g, c, flat] of ps) {
      const A = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv;
      for (let i = 0; i < A.count; i++, q++) {
        const x = A.getX(i), y = A.getY(i), z = A.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
        pos[q * 3] = x; pos[q * 3 + 1] = y; pos[q * 3 + 2] = z; nor[q * 3] = nx; nor[q * 3 + 1] = ny; nor[q * 3 + 2] = nz;
        uv[q * 2] = T ? T.getX(i) * 1.6 : 0; uv[q * 2 + 1] = T ? T.getY(i) * 1.6 : 0;
        let r = c[0], gg = c[1], b = c[2];
        if (!flat) {
          const h = hash(x, y, z), h2 = hash(Math.round(x * 3), Math.round(y * 3), Math.round(z * 3));
          const l = Math.hypot(x, y - cy, z) || 1, out = (nx * x + ny * (y - cy) + nz * z) / l;
          let k = (0.78 + 0.22 * h) * (0.42 + 0.58 * c01(out * 0.8 + 0.35)) * (ny < -0.4 ? 0.72 : 1);
          if (h2 > 0.8) { const m = (h2 - 0.8) * 4; r = lerp(r, SOIL[0], m); gg = lerp(gg, SOIL[1], m); b = lerp(b, SOIL[2], m); }
          else if (h2 < 0.1) { const m = (0.1 - h2) * 6; r = lerp(r, SOOT[0], m); gg = lerp(gg, SOOT[1], m); b = lerp(b, SOOT[2], m); }
          r *= k; gg *= k; b *= k;
        }
        col[q * 3] = r; col[q * 3 + 1] = gg; col[q * 3 + 2] = b;
      }
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const sph = (w, h) => new THREE.SphereGeometry(1, w, h), S12 = sph(12, 9), S8 = sph(8, 6), S6 = sph(6, 4);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1), cone = new THREE.ConeGeometry(1, 1, 6, 1), box = new THREE.BoxGeometry(1, 1, 1);
    const tube = (pts, r, n) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n || 8, r, 5, false);
    // a skull facing +z, about a unit across, set by the matrix B: a long face, deep sockets, the teeth
    const skull = (L, B, lo) => {
      const S = lo ? S8 : S12, add = (g, m, c, flat) => L.push({ g, m: B.clone().multiply(m), c, flat });
      add(S, mx(0, 0.14, -0.14, 0, 0, 0, 0.86, 0.82, 1), BONE);
      add(lo ? S6 : S, mx(0, -0.3, 0.36, 0, 0, 0, 0.56, 0.42, 0.6), BONE2);
      if (!lo) { add(S6, mx(0.46, -0.12, 0.38, 0, 0, 0, 0.18, 0.16, 0.24), BONE2); add(S6, mx(-0.46, -0.12, 0.38, 0, 0, 0, 0.18, 0.16, 0.24), BONE2); }
      add(S6, mx(0.27, 0.0, 0.66, 0.15, 0.25, 0, 0.21, 0.22, 0.2), DARK, true); add(S6, mx(-0.27, 0.0, 0.66, 0.15, -0.25, 0, 0.21, 0.22, 0.2), DARK, true);
      if (!lo) { add(S6, mx(0, -0.24, 0.84, 0, 0, 0, 0.09, 0.15, 0.09), DARK, true); add(S6, mx(0, -0.56, 0.66, 0, 0, 0, 0.36, 0.08, 0.14), DARK, true); }
      for (let i = 0; i < (lo ? 4 : 7); i++) { const x = (i - (lo ? 1.5 : 3)) * (lo ? 0.13 : 0.085); add(box, mx(x, -0.6, 0.76 - Math.abs(x) * 0.6, 0, 0, 0, 0.06, 0.15, 0.06), TOOTH); }
    };
    const femur = (L, B, len) => {
      L.push({ g: cyl, m: B.clone().multiply(mx(0, 0, 0, 0, 0, 0, 0.07, len, 0.07)), c: BONE2 });
      for (const s of [-1, 1]) L.push({ g: S6, m: B.clone().multiply(mx(0.02 * s, s * len * 0.5, 0, 0, 0, 0, 0.14, 0.1, 0.11)), c: BONE });
    };
    // a rib arching over the lump from side to side
    const rib = (L, z, w, h, tilt) => L.push({ g: tube([V(-w, -0.1, z), V(-w * 0.8, h * 0.7, z + tilt * 0.3), V(0, h, z + tilt), V(w * 0.8, h * 0.7, z + tilt * 0.3), V(w, -0.1, z)], 0.05, 8), c: BONE2 });
    // a segment (forward +z, centred on the vertebra): the ossuary wall gathered into a lump - skulls of many sizes turned every
    // way, long bones jammed through, ribs over it - with the spine running on behind to the next. Three packings, so neighbours differ
    const segG = (v) => {
      const L = [], R = (a) => hash(v * 7.1 + a, a * 1.7, v + 3.3);
      L.push({ g: S8, m: mx(0, 0, 0, 0, 0, 0, 0.5, 0.36, 0.44), c: SOOT });
      L.push({ g: S8, m: mx(0, -0.06, 0.46, 0, 0, 0, 0.3, 0.26, 0.14), c: BONE2 });
      L.push({ g: cone, m: mx(0, 0.62, -0.16, -0.5, 0, 0, 0.12, 0.8, 0.1), c: BONE });
      L.push({ g: cyl, m: mx(0, 0.02, 0, 0, 0, PI / 2, 0.08, 1.55, 0.1), c: BONE2 });
      // the spine on behind: two vertebrae and their spines
      for (const z of [-0.62, -0.9]) { L.push({ g: S6, m: mx(0, -0.02, z, 0, 0, 0, 0.2, 0.18, 0.14), c: BONE2 }); L.push({ g: cone, m: mx(0, 0.18, z - 0.04, -0.6, 0, 0, 0.05, 0.32, 0.04), c: BONE }); L.push({ g: cyl, m: mx(0, -0.02, z, 0, 0, PI / 2, 0.04, 0.55, 0.04), c: BONE2 }); }
      // skulls: a ring of them round the lump, each its own size and way
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * PI * 2 + R(i) * 0.7 + v, rr = 0.42 + R(i + 9) * 0.12, s = 0.2 + R(i + 4) * 0.16;
        const x = Math.cos(a) * rr * 1.05, y = Math.sin(a) * rr * 0.85 + 0.06, z = (R(i + 2) - 0.5) * 0.5;
        if (y < -0.3) continue;
        skull(L, mx(x, y, z, (R(i + 5) - 0.5) * 1.4, Math.atan2(x, z + 0.3) + (R(i + 6) - 0.5) * 1.6, (R(i + 7) - 0.5) * 1.2, s), true);
      }
      skull(L, mx((R(20) - 0.5) * 0.3, 0.5, 0.2, -0.4, (R(21) - 0.5) * 1.2, 0, 0.26), true);
      // long bones jammed through, ribs over
      for (let i = 0; i < 4; i++) femur(L, mx((R(i + 30) - 0.5) * 0.5, 0.25 + R(i + 31) * 0.35, (R(i + 32) - 0.5) * 0.6, (R(i + 33) - 0.5) * 1.2, R(i + 34) * PI, PI / 2 + (R(i + 35) - 0.5) * 1.4), 1.1 + R(i + 36) * 0.5);
      rib(L, 0.22, 0.62, 0.72, 0.1); rib(L, -0.18, 0.6, 0.66, -0.08);
      return merge(L);
    };
    // a rib leg: long, out along +x, a knee, down to a point on the floor (s -1: the other side, turned round)
    const legG = (s) => {
      const pts = [V(0, 0, 0), V(0.55, 0.5, 0.04), V(1.2, 0.42, 0.1), V(1.62, -0.25, 0.14), V(1.78, -1.0, 0.16)];
      const L = [{ g: tube(pts, 0.065, 12), c: BONE2 }];
      L.push({ g: S6, m: mx(1.2, 0.42, 0.1, 0, 0, 0, 0.1), c: BONE }); L.push({ g: S6, m: mx(0.55, 0.5, 0.04, 0, 0, 0, 0.08), c: BONE });
      L.push({ g: cone, m: mx(1.79, -1.24, 0.16, PI, 0, 0, 0.055, 0.5, 0.055), c: TOOTH });
      const g = merge(L); if (s < 0) g.rotateY(PI); return g;
    };
    // the head: skulls fused round a long snout of jaw, a crown of smaller ones, bones swept back off it
    const headG = () => {
      const L = [];
      skull(L, mx(0, 0.28, -0.25, -0.15, 0, 0, 0.72));
      L.push({ g: S12, m: mx(0, 0.0, 0.62, 0, 0, 0, 0.46, 0.2, 0.82), c: BONE2 });
      for (let i = 0; i < 9; i++) { const z = 0.05 + i * 0.16; for (const s of [-1, 1]) L.push({ g: cone, m: mx(s * (0.38 - i * 0.012), -0.2, z, PI, 0, s * 0.12, 0.045, 0.34 - Math.abs(i - 4) * 0.02, 0.045), c: TOOTH }); }
      skull(L, mx(0.55, 0.5, -0.5, 0.2, 0.9, 0.2, 0.38), true); skull(L, mx(-0.58, 0.46, -0.46, 0.2, -1.0, -0.2, 0.36), true);
      skull(L, mx(0.02, 0.86, -0.72, -0.6, 0.1, 0, 0.34), true); skull(L, mx(0.74, 0.0, -0.75, 0, 1.7, 0, 0.32), true); skull(L, mx(-0.72, -0.05, -0.8, 0, -1.6, 0, 0.3), true);
      skull(L, mx(0.4, 0.3, 0.42, 0.3, 1.2, 0, 0.24), true); skull(L, mx(-0.42, 0.28, 0.4, 0.3, -1.2, 0, 0.23), true);
      for (const [x, y, ry, l] of [[0.32, 0.62, 0.35, 1.5], [-0.34, 0.58, -0.35, 1.4], [0, 0.95, 0, 1.7], [0.55, 0.2, 0.7, 1.1], [-0.55, 0.18, -0.7, 1.1]]) L.push({ g: cone, m: mx(x, y, -1.0, -1.25, ry, 0, 0.08, l, 0.06), c: BONE2 });
      return merge(L, { cy: 0.2 });
    };
    // the lower jaw: a long bone shovel set with teeth along its edge (hinged at the back, opens downward)
    const jawG = () => {
      const L = [{ g: S8, m: mx(0, -0.06, 0.6, 0, 0, 0, 0.42, 0.13, 0.82), c: BONE2 }];
      for (let i = 0; i < 8; i++) { const z = 0.1 + i * 0.16; for (const s of [-1, 1]) L.push({ g: cone, m: mx(s * (0.34 - i * 0.012), 0.1, z, 0, 0, -s * 0.12, 0.04, 0.28 - Math.abs(i - 4) * 0.02, 0.04), c: TOOTH }); }
      skull(L, mx(0.36, -0.1, -0.05, 0.4, 1.6, 0, 0.22), true); skull(L, mx(-0.36, -0.1, -0.05, 0.4, -1.6, 0, 0.22), true);
      return merge(L);
    };
    // a mandible: a long bone out from the side of the head, curving in, toothed to a point (s: which side)
    const fangG = (s) => {
      const pts = [V(0, 0, 0), V(0.3 * s, -0.08, 0.6), V(0.2 * s, -0.12, 1.3), V(-0.25 * s, -0.08, 1.8)];
      const L = [{ g: tube(pts, 0.085, 12), c: BONE2 }];
      for (let i = 0; i < 4; i++) { const t = 0.35 + i * 0.17, p = new THREE.CatmullRomCurve3(pts).getPoint(t); L.push({ g: cone, m: mx(p.x - 0.07 * s, p.y, p.z, 0, 0, s * 1.4, 0.035, 0.2, 0.035), c: TOOTH }); }
      L.push({ g: cone, m: mx(-0.36 * s, -0.07, 1.86, PI / 2, 0, s * 1.15, 0.07, 0.42, 0.07), c: TOOTH });
      L.push({ g: S6, m: mx(0, 0, 0, 0, 0, 0, 0.18), c: BONE });
      return merge(L);
    };
    // the tail's end: small vertebrae running out to a spike (along -z)
    const tailG = () => {
      const L = [];
      for (let i = 0; i < 6; i++) { L.push({ g: S8, m: mx(0, 0, -0.3 - i * 0.3, 0, 0, 0, 0.28 - i * 0.03, 0.22 - i * 0.025, 0.18), c: i % 2 ? BONE2 : BONE }); L.push({ g: cone, m: mx(0, 0.18 - i * 0.02, -0.34 - i * 0.3, -0.6, 0, 0, 0.04, 0.3 - i * 0.03, 0.03), c: BONE }); }
      L.push({ g: cone, m: mx(0, 0, -2.4, -PI / 2, 0, 0, 0.12, 1.3, 0.12), c: TOOTH });
      return merge(L);
    };
    GEO = { seg: [segG(0), segG(1), segG(2)], legR: legG(1), legL: legG(-1), head: headG(), jaw: jawG(), fangR: fangG(1), fangL: fangG(-1), tail: tailG(), eye: S8, lamp: S12 };
    return GEO;
  }

  // ================================================================ the body
  function mkMat(list, tex, o) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1 });
    HB().coat(m, tex, o); m.userData.uvk = 1; list.push(m); return m;
  }
  const TINT = [0xffffff, 0xeee2c8, 0xd8c8a8];   // each segment a little apart: three bones' shades
  function build(b) {
    const Gm = geo(), r = b.root, all = [];
    const bm = () => mkMat(all, 'rock', { roughness: 1, metalness: 0, emissive: new THREE.Color(0x0c0a07), emissiveIntensity: 1 });
    const M = b.M = {
      bones: [bm(), bm(), bm()],
      eye: new THREE.MeshBasicMaterial({ color: 0xffb050 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffb050 }),
      glow: new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0xffb050, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    M.bone = M.bones[0];
    all.push(M.eye, M.lamp, M.glow); M.all = all;
    const mesh = (p, g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; p.add(o); return o; };
    const grp = (p, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); p.add(g); return g; };
    const head = grp(r); head.scale.setScalar(K * 1.0);
    mesh(head, Gm.head, M.bone);
    // a pinpoint of the light deep in each socket of the great skull
    for (const s of [-1, 1]) { const e = mesh(head, Gm.eye, M.eye); e.position.set(0.195 * s, 0.28, 0.17); e.scale.setScalar(0.035); e.castShadow = false; }
    const jaw = grp(head, 0, -0.16, 0.0); mesh(jaw, Gm.jaw, M.bones[1]);
    const fangs = [-1, 1].map((s) => { const f = grp(head, 0.52 * s, -0.18, 0.25); mesh(f, s > 0 ? Gm.fangR : Gm.fangL, M.bones[2]); return f; });
    const lamp = mesh(head, Gm.lamp, M.lamp); lamp.position.set(0, -0.12, 0.42); lamp.scale.set(0.26, 0.2, 0.3); lamp.castShadow = false;
    const glow = new THREE.Sprite(M.glow); glow.position.set(0, -0.14, 0.75); glow.scale.setScalar(1.3); head.add(glow);
    const segs = [], legs = [];
    for (let i = 0; i < NSEG; i++) {
      const n = grp(r); n.scale.setScalar(K * SC[i]);
      mesh(n, Gm.seg[i % 3], M.bones[(i * 2) % 3]);
      const L = [];
      for (const z of [0.24, -0.24]) { const lr = grp(n, 0.48, 0.15, z), ll = grp(n, -0.48, 0.15, z); mesh(lr, Gm.legR, M.bones[(i + 1) % 3]); mesh(ll, Gm.legL, M.bones[(i + 1) % 3]); L.push(lr, ll); }
      segs.push(n); legs.push(L);
    }
    const tail = grp(segs[NSEG - 1], 0, 0, -0.35); mesh(tail, Gm.tail, M.bone);
    const J = { head, jaw, fangs, lamp, glow, segs, legs, tail };
    J.hits = segs.map((n, i) => ({ n, r: 0.78 * K * SC[i], part: 'body', o: V(0, 0.1, 0) }));
    J.hits.push({ n: tail, r: 0.35 * K * SC[NSEG - 1], part: 'body', o: V(0, 0, -1.2) });
    return J;
  }

  // ---------------- the trail: the head's places, a step apart, newest at T.h ----------------
  const TRN = 420, STEP = 0.15;
  function trInit(b, x, y, z, dx, dy, dz) {
    const T = b.tr || (b.tr = { x: new Float32Array(TRN), y: new Float32Array(TRN), z: new Float32Array(TRN), h: 0, n: 0 });
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    T.h = TRN - 1; T.n = TRN;
    for (let k = 0; k < TRN; k++) { const i = TRN - 1 - k; T.x[i] = x - dx * k * STEP; T.y[i] = y - dy * k * STEP; T.z[i] = z - dz * k * STEP; }
  }
  function trPush(b, x, y, z) {
    const T = b.tr, lx = T.x[T.h], ly = T.y[T.h], lz = T.z[T.h], d = Math.hypot(x - lx, y - ly, z - lz);
    if (d < STEP) return;
    const n = Math.min(TRN - 1, Math.floor(d / STEP));
    for (let k = 1; k <= n; k++) { const f = (k * STEP) / d; T.h = (T.h + 1) % TRN; T.x[T.h] = lx + (x - lx) * f; T.y[T.h] = ly + (y - ly) * f; T.z[T.h] = lz + (z - lz) * f; }
    T.n = Math.min(TRN, T.n + n);
  }
  // the point s along the body from the head
  function trAt(b, s, out) {
    const T = b.tr, hx = b.pos.x, hy = b.hy, hz = b.pos.z, lx = T.x[T.h], ly = T.y[T.h], lz = T.z[T.h];
    const d0 = Math.hypot(hx - lx, hy - ly, hz - lz);
    if (s <= d0) { const f = d0 > 1e-4 ? s / d0 : 0; return out.set(hx + (lx - hx) * f, hy + (ly - hy) * f, hz + (lz - hz) * f); }
    let k = (s - d0) / STEP, i = Math.floor(k), f = k - i;
    if (i >= T.n - 1) { i = T.n - 2; f = 1; }
    const i0 = (T.h - i + TRN * 2) % TRN, i1 = (i0 - 1 + TRN) % TRN;
    return out.set(T.x[i0] + (T.x[i1] - T.x[i0]) * f, T.y[i0] + (T.y[i1] - T.y[i0]) * f, T.z[i0] + (T.z[i1] - T.z[i0]) * f);
  }

  // ---------------- laying the body out from the trail (the host; a guest is sent the nodes) ----------------
  function lay(b, dt) {
    const J = b.J, r = b.root, hx = b.pos.x, hz = b.pos.z;
    trPush(b, hx, b.hy, hz);
    r.position.set(hx, 0, hz); r.rotation.set(0, 0, 0);
    // the head eases toward its aim
    const e = Math.min(1, dt ? dt * 10 : 1);
    b.hpC += (b.hpit - b.hpC) * e; b.jawC += (b.jaw - b.jawC) * Math.min(1, dt ? dt * 14 : 1);
    J.head.position.set(0, b.hy, 0); J.head.rotation.set(b.hpC + Math.sin(b.t * 1.7) * 0.04, b.yaw, Math.sin(b.t * 1.1) * 0.05, 'YXZ');
    J.head.visible = b.hy > -1.2 * K;
    const op = b.jawC;
    J.fangs[0].rotation.set(0.1 * op, -0.75 * op + Math.sin(b.t * 6) * 0.05, 0); J.fangs[1].rotation.set(0.1 * op, 0.75 * op - Math.sin(b.t * 6) * 0.05, 0);
    J.jaw.rotation.set(0.75 * op + Math.sin(b.t * 2.1) * 0.03, 0, 0);
    let s = SEG0;
    const g = b.gait || 0, mvA = 0.35 + 0.65 * Math.min(1, b.mvK || 0);
    for (let i = 0; i < NSEG; i++) {
      if (i) s += SEGL * (SC[i] + SC[i - 1]) * 0.5;
      trAt(b, s, _a); trAt(b, Math.max(0, s - 0.6), _b);
      const n = J.segs[i];
      n.position.set(_a.x - hx, _a.y, _a.z - hz);
      const dx = _b.x - _a.x, dy = _b.y - _a.y, dz = _b.z - _a.z;
      n.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), Math.sin(g * 0.5 - i * 0.6) * 0.08, 'YXZ');
      n.visible = _a.y > -1.1 * K;
      // the legs: a wave running down the body; flailing when lifted off the floor
      const ph = g - i * 0.75, up = _a.y > BH + 0.8 ? 1 : 0;
      const Lg = J.legs[i];
      for (let j = 0; j < Lg.length; j += 2) {
        const p2 = ph - j * 0.9, sw = Math.sin(p2) * 0.55 * mvA + up * Math.sin(b.t * 9 + i + j) * 0.35, lift = Math.max(0, Math.cos(p2)) * 0.45 * mvA + up * 0.55;
        Lg[j].rotation.set(0, sw, lift); Lg[j + 1].rotation.set(0, -sw, -lift);
      }
    }
    J.tail.rotation.set(0, Math.sin(b.t * 2.3) * 0.35, 0);
  }

  // ================================================================ the guardian
  let Crawler = null;
  function define() {
    const BS = G.bosses;
    Crawler = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.4, speed: SPEED[0], attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = [PH];
        this.bloodColor = 0x4a3a2a;
        this.J = build(this);
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor, undead: true });
        this.main.dmgMul = () => BODY_K;
        this.headP = this.part({ name: def.name, hitW: [{ n: this.J.head, r: 0.85 * K, part: 'head', o: V(0, -0.05, 0.15) }], blood: 0xffd080, undead: true });
        this.headP.dmgMul = () => (this.lampOpen > 0 ? OPEN_K : HEAD_K);
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        // (alone: it comes up where it is seen from the hall's way in - not behind a pillar of it)
        if (world.isBoss && !(G.bosses._mbN > 1) && world.raycast) {
          const c = world.arenaCenter, e = V(c.x, 1.7, (world.ledgeZ || world.arenaD || world.D) - 8);
          for (const [dx, dz] of [[0, 0], [4, 2], [-4, 2], [6, -2], [-6, -2], [0, 5], [8, 3], [-8, 3]]) {
            const x = c.x + dx, z = c.z + dz, t = V(x, 3.5, z), dv = t.clone().sub(e), L = dv.length(); dv.normalize();
            if (!world.raycast(e, dv, L - 2) && floorOK(x, z)) { this.pos.set(x, 0, z); break; }
          }
        }
        this.yaw = 0; this.hy = BH; this.hpit = 0; this.hpC = 0; this.jaw = 0; this.jawC = 0; this.lampOpen = 0; this.gait = 0; this.mvK = 0;
        this.seen = {}; this.speedK = 1; this.vk = 0; this.strafe = 1;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        // laid out straight behind it on the floor; in a hall it waits under the floor, its body down the hole
        if (this.state === 'intro') { this.hy = -3 * K; trInit(this, this.pos.x, this.hy, this.pos.z, 0, -1, 0); }
        else trInit(this, this.pos.x, BH, this.pos.z, 0, 0, 1);
        this.setVariant(BS._mbIdx | 0);
        lay(this, 0); this.updateHits();
      }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k;
        this.M.bones.forEach((m, i) => m.color.setHex(VAR[k].bone).multiply(_col.setHex(TINT[i]))); this.lookPh = -1;
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.hintT > 0 && this.hintS) return this.hintS;
        return this.lampOpen > 0 ? '牙が開いた — 頭の灯を撃て' : '頭の灯が弱点';
      }
      hint(id, text) { this.hintS = text; this.hintT = 1.8; if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      lampW(out) { return this.J.lamp.getWorldPosition(out || V()); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      blast(c, r, dmg, col, spare) { C().explode(c.clone().setY(c.y + 0.4), r, dmg * this.dmgScale, { enemy: true, top: c.y + r * 0.9, attacker: this.main, color: col || 0x9a8a6a, knock: 6, shake: 0.4, spare }); }
      bones(p, n) { G.fx.debris(p, this.M.bone, n || 8, 0.2, 7); G.fx.dust(p.clone().setY(0.2), UP, 0x6a5e4c, n || 8); }
      end(cd) { this.act = null; this.jaw = 0; this.hpit = 0; this.cd = cd ?? [1.5, 1.15][this.phase - 1] / this.speedK; }
      // the head's place moved straight (kept in the hall, off fallen floor)
      headTo(x, z, dry) { _c.set(x, 0, z); inHall(this.world, _c, 2); if (floorOK(_c.x, _c.z) || (this.hy < 0 && !dry)) { this.pos.x = _c.x; this.pos.z = _c.z; } }
      // the head's height eased toward y
      rise(y, dt, k) { this.hy += (y - this.hy) * Math.min(1, dt * (k || 8)); }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        this.mvK = 0;
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt; if (this.hintT > 0) this.hintT -= dt; if (this.lampOpen > 0) this.lampOpen -= dt;
        this.main.invuln = this.headP.invuln = this.state === 'intro';
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (!this.act) {
          if (this.phase < 2 && this.hp / this.maxHp <= PH) this.beginShift();
          else {
            const dh = this.playerDistH(), w = this.world;
            this.rise(BH, dt, 4); this.hpit = 0.08; this.jaw = 0.15;
            let tx = Pp.pos.x, tz = Pp.pos.z;
            if (!floorOK(this.pos.x, this.pos.z)) { tx = w.arenaCenter.x; tz = w.arenaCenter.z; }
            const dx = tx - this.pos.x, dz = tz - this.pos.z, l = Math.hypot(dx, dz) || 1;
            // it closes in weaving; near, it circles you
            let mx2 = dx / l, mz2 = dz / l, sp = SPEED[this.phase - 1] * this.speedK;
            if (dh < 6.5 * RK && floorOK(this.pos.x, this.pos.z)) { mx2 = -dz / l * this.strafe + dx / l * 0.2; mz2 = dx / l * this.strafe + dz / l * 0.2; sp *= 0.6; if (Math.random() < dt * 0.25) this.strafe *= -1; }
            const wv = Math.sin(this.t * 2.4) * 0.45, ux = mx2 - mz2 * wv, uz = mz2 + mx2 * wv, ul = Math.hypot(ux, uz) || 1;
            const want = Math.atan2(ux, uz); this.yaw += U.wrapAngle(want - this.yaw) * Math.min(1, dt * 4);
            this.groundMove(Math.sin(this.yaw) * Math.min(1, ul), Math.cos(this.yaw) * Math.min(1, ul), sp, dt, this.S.radius);
            this.mvK = 1; this.gait += dt * sp * 1.6;
            if (Math.random() < dt * 3) G.sfx.bones && G.sfx.bones(this.pos, 0.25);
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (this.act) this.gait += dt * 6;
        // what is under the floor cannot be shot
        this.headP.untargetable = this.hy < -0.6 * K;
        this.main.untargetable = this.J.segs.every((n) => !n.visible);
        lay(this, dt);
        this.updateHits();
        this.bar();
      }
      choose(dh) {
        const rank = G.bosses.diffRank ? G.bosses.diffRank() : 1, free = !G.bosses.bigFree || G.bosses.bigFree(this);
        const list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (a.diff || 0) <= rank && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.id === this.last ? 0.25 : 1) * (a.heavy && G.bosses.heavyMul ? G.bosses.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last = pick.id;
        const a = Object.assign({ t: 0, step: 0 }, pick); if (pick.winds) a.wind = pick.winds[Math.min(this.phase, pick.winds.length) - 1];
        this.act = G.bosses.fair ? G.bosses.fair(a, this) : a;
      }
      run(dt) {
        const a = this.act; G.fx.teleK = this.atkRate();
        try {
          a.t += dt * this.atkRate();
          const f = this['a_' + a.id];
          if (!f || f.call(this, a, dt * this.atkRate())) this.end();
        } finally { G.fx.teleK = 1; }
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 噛みつき: the head drawn back and up, then flung down a lane at you (step out of the lane); it lies there a moment with its
      // fangs open (the light shows). In phase 2 it comes again, aimed afresh
      a_bite(a, dt) {
        const W = a.wind || 0.95, LU = 0.26, HO = this.phase >= 2 ? 0.75 : 1.05, BK = 0.45, w = this.world;
        if (!a.to) {
          const P = Pl(), aim = P.pos.clone().addScaledVector(P.vel, 0.2).setY(0), dir = aim.clone().sub(this.pos).setY(0);
          const L = U.clamp(dir.length() + 3 * RK, 6 * RK, 13 * RK); dir.normalize(); a.dir = dir; a.yaw = Math.atan2(dir.x, dir.z);
          a.from = this.pos.clone().setY(0); a.back = a.from.clone().addScaledVector(dir, -1.3); inHall(w, a.back, 2);
          a.to = a.from.clone().addScaledVector(dir, L);
          const h = w.raycast ? w.raycast(V(a.from.x, 1, a.from.z), dir, L, { bars: true }) : null; if (h && h.t < L) a.to.copy(a.from).addScaledVector(dir, Math.max(3, h.t - 1.5));
          inHall(w, a.to, 2);
          for (let k = 0; k < 10 && !floorOK(a.to.x, a.to.z) && hd(a.to, a.from) > 3; k++) a.to.addScaledVector(dir, -1.2);
          // (to where its jaws reach, past the head's own middle; the second bite begins part of the way into its wind-up)
          G.fx.teleLine(a.from, a.to.clone().addScaledVector(dir, 1.4 * RK), 2.8 * RK, W - a.t, 0xff4020); G.sfx.attackWind(this.pos, true); this.hint('bite', '⚠ 噛みつき — 線から出ろ');
          G.sfx.monster && G.sfx.monster(this.pos, 'hiss', 0.6, 0.8);
        }
        this.yaw += U.wrapAngle(a.yaw - this.yaw) * Math.min(1, dt * 8);
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.8);
          this.headTo(lerp(a.from.x, a.back.x, k), lerp(a.from.z, a.back.z, k)); this.hy = lerp(BH, 2.8 * K, k); this.hpit = -0.35 * k; this.jaw = k;
          return false;
        }
        if (a.t < W + LU) {
          const k = sm(c01((a.t - W) / LU)), x0 = this.pos.x, z0 = this.pos.z;
          this.headTo(lerp(a.back.x, a.to.x, k), lerp(a.back.z, a.to.z, k)); this.hy = lerp(2.8 * K, 0.7 * K, k); this.hpit = 0.45; this.jaw = k > 0.75 ? 0.2 : 1;
          const P = Pl(), ex = this.pos.x - x0, ez = this.pos.z - z0, el = Math.hypot(ex, ez);
          if (el > 1e-4) this.each(a, 0, { hit: false }, () => {
            if (a.hit) return; const px = P.pos.x - x0, pz = P.pos.z - z0, u = U.clamp((px * ex + pz * ez) / (el * el), 0, 1), d = Math.hypot(px - ex * u, pz - ez * u);
            if (d < 1.7 * RK && (P.pos.x - a.from.x) * a.dir.x + (P.pos.z - a.from.z) * a.dir.z > 0 && P.pos.y < 3.1) { a.hit = true; this.hit(DM.bite, 'melee', this.pos.clone()); P.vel.addScaledVector(a.dir, 10); P.vel.y = Math.max(P.vel.y, 4); }
          });
          if (!a.wh) { a.wh = true; G.sfx.whoosh(0.8, 0.5); }
          return false;
        }
        if (!a.land) { a.land = true; this.bones(this.pos.clone().setY(0.3), 10); G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); Pl().addShake(0.35); this.lampOpen = HO + 0.2; }
        if (a.t < W + LU + HO) { this.hy = 0.7 * K; this.hpit = 0.3; this.jaw = 0.85 + Math.sin(a.t * 20) * 0.1; return false; }
        if (this.phase >= 2 && !a.again) {
          if (this.playerDistH() < 15) { this.act = Object.assign({}, a, { t: W * 0.08, to: null, land: false, hit: false, wh: false, again: true, wind: W }); return false; }
        }
        const k = seg(a.t, W + LU + HO, W + LU + HO + BK); this.hy = lerp(0.7 * K, BH, k); this.hpit = 0.3 * (1 - k); this.jaw = 0.3;
        return a.t > W + LU + HO + BK;
      }
      // 尾の薙ぎ: the head runs a tight circle and the whole body sweeps round after it, low over the floor (jump it as it passes,
      // or get out of its reach)
      a_lash(a, dt) {
        const W = a.wind || 0.95, SP = this.phase >= 2 ? 0.95 : 1.05, R0 = 2.3 * K, RW = 4.36 * K, turns = this.phase >= 2 ? 1.5 : 1, LO = -0.15 * K, fy = this.swingY(a, W); // (RW: as far out as its legs' tips pass, measured: 8.5 m. fy: the floor the body goes over, theirs: bosses.js)
        if (!a.c) {
          a.c = this.pos.clone().addScaledVector(this.fwd(), R0).setY(0); inHall(this.world, a.c, 3);
          a.a0 = Math.atan2(this.pos.x - a.c.x, this.pos.z - a.c.z); a.dir = Math.random() < 0.5 ? 1 : -1; a.pa = null; a.hits = 0;
          a.tele = G.fx.telegraph(a.c, RW, W + 0.2, 0xff5030); this.hint('lash', '⚠ 体の薙ぎ払い — 跳ぶか離れろ'); G.sfx.attackWind(this.pos, true);
        }
        if (a.t < W) { const k = seg(a.t, 0, W); this.hy = lerp(BH, LO + fy, k); this.hpit = 0.25 * k; this.jaw = 0.4; this.gait += dt * 8; return false; }
        const t = a.t - W;
        if (t < SP) {
          const k = sm(t / SP), an = a.a0 + a.dir * k * turns * PI * 2;
          const x0 = this.pos.x, z0 = this.pos.z;
          this.headTo(a.c.x + Math.sin(an) * R0, a.c.z + Math.cos(an) * R0, true); this.hy = LO + fy; // (ploughing half through the floor: its back at about the height it is jumped at)
          this.yaw = Math.atan2(this.pos.x - x0, this.pos.z - z0) || this.yaw;
          // the body passing over where you stand (anywhere in its reach): unless you are in the air
          const P = Pl(), ba = an - a.dir * 0.9;
          this.each(a, 0, { pa: null, hits: 0 }, () => { const d = hd(P.pos, a.c), pa = Math.atan2(P.pos.x - a.c.x, P.pos.z - a.c.z);
          if (a.pa !== null && d < RW) { const was = U.wrapAngle(a.pa - pa), now = U.wrapAngle(ba - pa); if (Math.sign(was) !== Math.sign(now) && Math.abs(now) < 1.2 && this.swept(a, 0.7) && a.hits < 1) { a.hits++; this.hit(DM.lash, 'melee', a.c.clone()); const kd = P.pos.clone().sub(a.c).setY(0).normalize(); P.vel.addScaledVector(kd, 11); P.vel.y = Math.max(P.vel.y, 4.5); } }
          a.pa = ba; });
          a.sq = (a.sq || 0) - dt; if (a.sq <= 0) { a.sq = 0.18; G.sfx.whoosh(0.5, 0.6); }
          if (Math.random() < dt * 30) { const an2 = Math.random() * PI * 2, rr = U.rand(2, RW); G.fx.dust(V(a.c.x + Math.sin(an2) * rr, 0.2, a.c.z + Math.cos(an2) * rr), UP, 0x6a5e4c, 1); }
          this.gait += dt * 14;
          return false;
        }
        const k = seg(t, SP, SP + 0.6); this.hy = lerp(LO + fy, BH, k); this.hpit = 0;
        return t > SP + 0.7;
      }
      // 骨片吐き: reared up, the fangs wide, bone shards spat in fans at you (into cover, or sideways out of the fan)
      a_spit(a, dt) {
        const W = a.wind || 0.85, n = this.phase >= 2 ? 4 : 3, GAP = 0.34;
        this.face(Pl().pos, dt, 3);
        if (!a.tl) {
          a.tl = true; const f0 = this.pos.clone().setY(0), dv = Pl().pos.clone().sub(this.pos).setY(0).normalize();
          G.fx.teleLine(f0, f0.clone().addScaledVector(dv, 18), 4.5, W, 0xff4020); this.hint('spit', '⚠ 骨片 — 物陰か横へ'); G.sfx.attackWind(this.pos, true);
        }
        const k = seg(a.t, 0, W * 0.8);
        this.hy = lerp(BH, 3.2 * K, k); this.hpit = -0.25 * k; this.jaw = k;
        if (a.t < W) return false;
        this.lampOpen = Math.max(this.lampOpen, 0.3);
        while ((a.step || 0) < n && a.t >= W + (a.step || 0) * GAP) {
          a.step = (a.step || 0) + 1;
          const from = this.lampW(), P = Pl(), dir = P.chestPos().sub(from).normalize();
          for (let i = 0; i < 5; i++) { const off = (i - 2) * 0.17 + (a.step % 2 ? 0.085 : 0), d = dir.clone().applyAxisAngle(UP, off); C().spawnProjectile({ kind: 'nail', pos: from.clone(), vel: d.multiplyScalar(22), owner: 'enemy', dmg: DM.shard * this.dmgScale, radius: 0.32, life: 2.4, attacker: this.main }); }
          this.hpit = -0.1; G.sfx.whoosh(0.5, 0.9); G.sfx.bones && G.sfx.bones(from, 0.5); G.fx.dust(from.clone(), UP, 0xb8a888, 4);
        }
        if (a.t > W + n * GAP) { const k2 = seg(a.t, W + n * GAP, W + n * GAP + 0.5); this.hy = lerp(3.2 * K, BH, k2); this.jaw = 1 - k2; }
        return a.t > W + n * GAP + 0.55;
      }
      // 潜り: down through the floor, a trail of dust coming at you under it, then up out of the floor on the mark
      a_dive(a, dt) {
        const DV = 0.75, TR = 1.4, TL = 1.05, BU = 0.32, AR = 0.75, w = this.world, Y0 = -3 * K;
        if (!a.go) {
          a.go = true; a.dir = this.fwd(); a.ent = this.pos.clone().addScaledVector(a.dir, 2.5).setY(0); inHall(w, a.ent, 2);
          this.hint('dive', '⚠ 地中から来る — 印から離れろ'); G.sfx.attackWind(this.pos, true);
        }
        if (a.t < DV) {
          const k1 = seg(a.t, 0, DV * 0.45), k2 = seg(a.t, DV * 0.45, DV);
          this.hy = lerp(BH, 2.6 * K, k1) + (Y0 - 2.6 * K) * k2; this.hpit = lerp(-0.3, 1.2, k2); this.jaw = 0.6;
          if (k2 > 0) this.headTo(lerp(a.ent.x - a.dir.x * 2.5, a.ent.x, k2), lerp(a.ent.z - a.dir.z * 2.5, a.ent.z, k2));
          if (!a.in && this.hy < 0) { a.in = true; this.bones(a.ent.clone().setY(0.3), 14); G.sfx.breakObj && G.sfx.breakObj(a.ent, 'stone'); G.sfx.explosion(a.ent, 0.5); Pl().addShake(0.4); }
          return false;
        }
        const P = Pl(), t = a.t - DV;
        if (t < TR && !a.c) {
          // under the floor, after you
          this.hy = Y0; this.hpit = 0;
          const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, l = Math.hypot(dx, dz) || 1, sp = 13 * dt;
          if (l > 0.5) { this.yaw = Math.atan2(dx, dz); this.headTo(this.pos.x + dx / l * Math.min(l, sp), this.pos.z + dz / l * Math.min(l, sp)); }
          a.dq = (a.dq || 0) - dt; if (a.dq <= 0) { a.dq = 0.07; G.fx.dust(V(this.pos.x, 0.15, this.pos.z), UP, 0x6a5e4c, 3); P.addShake(0.05); }
          if (l < 1.2 && t > 0.5) a.lock = true;
          if (!a.lock && t < TR - dt) return false;
        }
        if (!a.c) {
          a.c = P.pos.clone().setY(0); inHall(w, a.c, 2.5);
          if (!floorOK(a.c.x, a.c.z)) { const q = this.pos.clone(); for (let k = 0; k < 12 && !floorOK(q.x, q.z); k++) q.lerp(w.arenaCenter, 0.25); a.c.set(q.x, 0, q.z); }
          a.ct = a.t; G.fx.telegraph(a.c, 2.7 * RK, TL, 0xff4020); G.sfx.bones && G.sfx.bones(a.c, 0.8);
        }
        const u = a.t - a.ct;
        if (u < TL) {
          this.hy = Y0; const k = c01(u / (TL * 0.6)); this.headTo(lerp(this.pos.x, a.c.x, k), lerp(this.pos.z, a.c.z, k));
          if (Math.random() < dt * 14) G.fx.dust(a.c.clone().setY(0.15).add(V(U.rand(-1.5, 1.5), 0, U.rand(-1.5, 1.5))), UP, 0x6a5e4c, 2);
          return false;
        }
        if (u < TL + BU) {
          const k = sm((u - TL) / BU); this.headTo(a.c.x, a.c.z); this.hy = lerp(Y0, 3.8 * K, k); this.hpit = -1.2 * (1 - k * 0.5); this.jaw = 1;
          if (!a.out && this.hy > 0) {
            a.out = true; this.bones(a.c.clone().setY(0.4), 18); G.sfx.explosion(a.c, 0.9); G.sfx.breakObj && G.sfx.breakObj(a.c, 'stone'); P.addShake(0.6);
            G.fx.decal && G.fx.decal(a.c.clone().setY(0.02), UP, 'scorch', 3.4, true, 0x2a241c);
            this.area(() => { if (hd(P.pos, a.c) < 2.7 * RK && P.pos.y < 5) { this.hit(DM.dive, 'aoe', a.c.clone()); P.vel.y = Math.max(P.vel.y, 8); const kd = P.pos.clone().sub(a.c).setY(0); if (kd.lengthSq() > 1e-4) P.vel.addScaledVector(kd.normalize(), 6); } });
          }
          return false;
        }
        // over and down onto the floor ahead, the body pouring out of the hole after it
        if (!a.fw) { a.fw = this.pos.clone().addScaledVector(V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), 3.5); inHall(w, a.fw, 2.5); }
        const k = seg(u, TL + BU, TL + BU + AR);
        this.headTo(lerp(a.c.x, a.fw.x, k), lerp(a.c.z, a.fw.z, k)); this.hy = lerp(3.8 * K, BH, k); this.hpit = lerp(-0.6, 0.4, k); this.jaw = 1 - k;
        if (Math.random() < dt * 10) G.fx.dust(a.c.clone().setY(0.2), UP, 0x6a5e4c, 2);
        return u > TL + BU + AR + 0.4;
      }
      // 締め付け: it runs a ring round you and closes it (out through the gap before it closes; crossing the body costs a graze)
      a_coil(a, dt) {
        const R = 6.4 * RK, AP = 1.0, CI = 1.45, SQ = 0.55, TI = 0.36, SW = 1.72 * PI, w = this.world, P = Pl(), LEN = (SEG0 + SEGL * (NSEG - 1)) / R; // (LEN: how much of the ring its body covers. TI: how long it takes to draw it tight)
        if (!a.c) {
          a.c = P.pos.clone().setY(0); inHall(w, a.c, R * 0.6);
          const dv = this.pos.clone().sub(a.c).setY(0); if (dv.lengthSq() < 1e-3) dv.set(0, 0, 1); dv.normalize();
          a.a0 = Math.atan2(dv.x, dv.z); a.dir = Math.random() < 0.5 ? 1 : -1; a.p0 = a.c.clone().addScaledVector(dv, R);
          this.hint('coil', '⚠ 締め付け — 輪の切れ目から出ろ'); G.sfx.attackWind(this.pos, true);
        }
        if (!a.ci) {
          // to the ring's start
          const dx = a.p0.x - this.pos.x, dz = a.p0.z - this.pos.z, l = Math.hypot(dx, dz);
          if (l > 0.6 && a.t < AP) { const sp = 18 * dt; this.yaw = Math.atan2(dx, dz); this.headTo(this.pos.x + dx / l * Math.min(l, sp), this.pos.z + dz / l * Math.min(l, sp)); this.hy = BH; this.gait += dt * 10; return false; }
          a.ci = a.t; a.pa = null;
          G.fx.telegraph(a.c, R, CI + SQ, 0xff5030);
          const ga = a.a0 + a.dir * (SW + (2 * PI - SW) * 0.5), gd = V(Math.sin(ga), 0, Math.cos(ga));
          G.fx.teleLine(a.c.clone().addScaledVector(gd, 1), a.c.clone().addScaledVector(gd, R + 2.5), 2.4, CI + SQ, 0x70ff90);
          G.sfx.bones && G.sfx.bones(this.pos, 0.7);
        }
        const t = a.t - a.ci;
        if (t < CI + SQ) {
          // the ring laid, then drawn tight: the squeeze comes as its warning is full, not when the head gets round
          const k = Math.min(1, t / CI), q = c01((t - CI - SQ + TI) / TI), an = a.a0 + a.dir * (SW * k + 4.8 * q), x0 = this.pos.x, z0 = this.pos.z;
          if (t < CI) {
            this.headTo(a.c.x + Math.sin(an) * R, a.c.z + Math.cos(an) * R); this.hy = BH * 0.9; this.jaw = 0.5;
            this.yaw = Math.atan2(this.pos.x - x0, this.pos.z - z0) || this.yaw; this.gait += dt * 16;
          } else if (q > 0) {
            // (the head runs on round and inward, and draws the body after it over all that is in the ring)
            const r = lerp(R, 2.6, q); this.headTo(a.c.x + Math.sin(an) * r, a.c.z + Math.cos(an) * r); this.jaw = 0.2; this.hpit = 0;
            this.yaw = Math.atan2(this.pos.x - x0, this.pos.z - z0) || this.yaw; this.gait += dt * 24;
          } else { this.jaw = 0.2; this.hpit = 0.2 * Math.sin(t * 8); }
          // crossing the laid body (from the head back, as far as the body goes: where the tail has passed the way is open)
          this.each(a, 0, { pa: null, gr: false }, () => { const d = hd(P.pos, a.c), side = d - R, pa = U.wrapAngle(Math.atan2(P.pos.x - a.c.x, P.pos.z - a.c.z) - a.a0) * a.dir;
          const pas = pa < 0 ? pa + 2 * PI : pa;
          if (a.pa !== null && Math.sign(side) !== Math.sign(a.pa) && pas < SW * k && pas > SW * k - LEN + 3 * q && P.pos.y < 1.4 && !a.gr) { a.gr = true; this.hit(DM.graze, 'melee', P.pos.clone()); }
          a.pa = side; });
          return false;
        }
        if (!a.sq) {
          a.sq = true;
          this.each(a, 0, {}, () => { if (hd(P.pos, a.c) < R - 0.3 && P.pos.y < 2.8) { this.hit(DM.coil, 'melee', a.c.clone()); P.st.slow = Math.max(P.st.slow || 0, 1.5); P.vel.y = Math.max(P.vel.y, 3); } });
          for (let i = 0; i < 10; i++) { const an = (i / 10) * PI * 2; G.fx.dust(V(a.c.x + Math.sin(an) * R, 0.3, a.c.z + Math.cos(an) * R), UP, 0x6a5e4c, 3); }
          G.sfx.bones && G.sfx.bones(a.c, 1); G.sfx.breakObj && G.sfx.breakObj(a.c, 'stone'); P.addShake(0.4);
        }
        return true;
      }
      // 骨の雨: reared up into the vault, it shakes the bones loose (leave the marks)
      a_rain(a, dt) {
        const RI = 1.05, TL = 1.1, n = 7, w = this.world, P = Pl();
        this.face(P.pos, dt, 1.5);
        if (a.t < RI) {
          const k = seg(a.t, 0, RI * 0.85); this.hy = lerp(BH, 5 * K, k); this.hpit = -0.9 * k; this.jaw = k * 0.8;
          if (!a.h0) { a.h0 = true; this.hint('rain', '⚠ 骨の雨 — 印から離れろ'); G.sfx.attackWind(this.pos, true); G.sfx.monster && G.sfx.monster(this.pos, 'roar', 0.35, 0.9); }
          return false;
        }
        if (!a.marks) {
          a.marks = []; P.addShake(0.5); G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); this.bones(this.pos.clone().setY(6 * K), 10);
          for (let i = 0, tr = 0; i < n && tr < 60; tr++) {
            const c = i === 0 ? P.pos.clone().addScaledVector(P.vel, 0.4) : P.pos.clone().add(V(Math.cos(i * 2.4 + tr) * U.rand(2.6, 8), 0, Math.sin(i * 2.4 + tr) * U.rand(2.6, 8)));
            c.y = 0; inHall(w, c, 2.5);
            if (a.marks.some((m) => hd(m.c, c) < 2.4 * RK) || !floorOK(c.x, c.z)) continue;
            const T = TL + i * 0.12; c.y = this.landY(c); a.marks.push({ c, T: a.t + T, f: false, done: false }); this.mark(c, 1.8 * RK, T, 0xff4020); i++;
          }
        }
        this.hy = 5 * K + Math.sin(a.t * 18) * 0.12; this.hpit = -0.9; this.gait += dt * 12;
        for (const m of a.marks) {
          if (!m.f && a.t >= m.T - 0.4 * this.atkRate()) { m.f = true; // (it falls for 0.4 real seconds: there as the mark is full)
            C().spawnProjectile({ kind: 'rock', pos: V(m.c.x, m.c.y + 10.6, m.c.z), vel: V(0, -26, 0), owner: 'enemy', dmg: DM.rain * 0.3 * this.dmgScale, radius: 0.35, life: 0.4, attacker: this.main }); }
          if (m.f && !m.done && a.t < m.T) this.downOn(m, m.c, 1.8 * RK, m.c.y + 0.2 + 26 * (m.T - a.t) / this.atkRate(), { up: 1.8 * RK * 0.9, top: 10.6 }, () => this.hit(DM.rain, 'aoe', m.c)); // (and whoever they come down by)
          if (!m.done && a.t >= m.T) { m.done = true; this.blast(m.c, 1.8 * RK, DM.rain, undefined, () => !!m.air); this.bones(m.c.clone().setY(m.c.y + 0.4), 7); G.sfx.bones && G.sfx.bones(m.c, 0.5); }
        }
        if (!a.marks.every((m) => m.done)) return false;
        a.dn = a.dn || a.t;
        const k = seg(a.t, a.dn, a.dn + 0.7); this.hy = lerp(5 * K, BH, k); this.hpit = lerp(-0.9, 0.2, k); this.jaw = 0.3;
        return a.t > a.dn + 0.8;
      }

      // ---------------------------------------------------------------- the change of phase: it rears up and screams, its light
      // changing colour, and bones shower off the vault
      beginShift() {
        this.phase = 2; this.state = 'shift'; this.shT = 0; this.act = null; this.speedK = 1.2;
        G.ui.toast(`💀 ${this.def.name}の灯が色を変えた`, 'warn');
        G.sfx.monster(this.pos, 'roar', 0.42, 0.8); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const t = this.shT, k1 = seg(t, 0, 0.8), k2 = seg(t, 1.7, 2.4);
        this.hy = lerp(BH, 4.2 * K, k1 * (1 - k2)) + (k1 * (1 - k2) > 0.9 ? Math.sin(t * 22) * 0.1 : 0); this.hpit = -0.9 * k1 * (1 - k2); this.jaw = k1 * (1 - k2);
        this.gait += dt * 10;
        if (t > 0.8 && !this.shB) { this.shB = true; this.lampOpen = 0; Pl().addShake(0.5); for (let i = 0; i < 6; i++) { const an = Math.random() * PI * 2, rr = U.rand(3, 10); this.bones(V(this.pos.x + Math.cos(an) * rr, 0.4, this.pos.z + Math.sin(an) * rr), 5); } G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); }
        if (t > 2.5) { this.state = 'fight'; this.shB = false; this.cd = 0.7; }
      }

      // ---------------------------------------------------------------- coming up out of the floor in the middle of the hall
      updIntro(dt) {
        if (!this.introT) trInit(this, this.pos.x, -3 * K, this.pos.z, 0, -1, 0);   // (where the group rule set it: multiboss.js BS.place)
        this.introT += dt; const t = this.introT, Pp = Pl();
        this.face(Pp.pos, dt, 0.8);
        if (t < 1.2) { this.hy = -3 * K; if (Math.random() < dt * 10) this.bones(this.pos.clone().add(V(U.rand(-1.5, 1.5), 0.3, U.rand(-1.5, 1.5))), 3); Pp.addShake(dt * 0.6); }
        if (t > 1.2 && !this.iS1) { this.iS1 = true; this.bones(this.pos.clone().setY(0.4), 20); G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); G.sfx.explosion(this.pos, 0.6); Pp.addShake(0.5); }
        const k1 = seg(t, 1.2, 3.3), k2 = seg(t, 4.3, 5.4);
        if (t >= 1.2 && t < 4.3) { this.hy = lerp(-3 * K, 4.4 * K, k1); this.hpit = -0.8 * k1; this.jaw = k1 > 0.9 ? 0.6 + Math.sin(t * 18) * 0.3 : 0.2; }
        if (t > 1.2 && t < 3.3 && Math.random() < dt * 12) G.fx.dust(this.pos.clone().setY(0.3), UP, 0x6a5e4c, 2);
        if (t > 3.5 && !this.iS2) { this.iS2 = true; G.sfx.monster(this.pos, 'roar', 0.4, 0.9); Pp.addShake(0.5); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t >= 4.3) {
          if (!this.iF) { this.iF = this.pos.clone().addScaledVector(this.fwd(), 4); inHall(this.world, this.iF, 3); this.i0 = this.pos.clone(); }
          this.headTo(lerp(this.i0.x, this.iF.x, k2), lerp(this.i0.z, this.iF.z, k2)); this.hy = lerp(4.4 * K, BH, k2); this.hpit = lerp(-0.8, 0.2, k2); this.jaw = 0.3; this.gait += dt * 8;
        }
        if (t > 5.7) { this.state = 'fight'; this.hy = BH; this.cd = 1.0; }
      }

      // ---------------------------------------------------------------- the fall: the light goes out, the segments come apart and lie
      // in a long heap of bones, which settles into the floor (both sides: from where the nodes stand)
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, J = this.J;
        if (!this.dS) {
          const hs = (i, k) => Math.sin(i * 12.9 + k * 4.1) * 0.5;
          this.dS = J.segs.map((n, i) => {
            _e.setFromQuaternion(n.quaternion, 'YXZ');
            const to = n.position.clone(); to.x += hs(i, 1) * 1.4; to.z += hs(i, 2) * 1.4; to.y = 0.42 * K * SC[i];
            const qt = new THREE.Quaternion().setFromEuler(new THREE.Euler(hs(i, 3) * 0.8, _e.y + hs(i, 4) * 0.9, (i % 2 ? 1 : -1) * (0.9 + hs(i, 5)), 'YXZ'));
            return { p: n.position.clone(), q: n.quaternion.clone(), to, qt };
          });
          _e.setFromQuaternion(J.head.quaternion, 'YXZ');
          this.dH = { p: J.head.position.clone(), q: J.head.quaternion.clone(), to: J.head.position.clone().setY(0.55 * K), qt: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, _e.y, 0.5, 'YXZ')) };
          G.sfx.bones && G.sfx.bones(this.pos, 1);
        }
        this.dS.forEach((d, i) => {
          const k = seg(t, 0.25 + i * 0.07, 1.05 + i * 0.07), n = J.segs[i];
          n.position.lerpVectors(d.p, d.to, k); n.position.y = lerp(d.p.y, d.to.y, k * k); n.quaternion.slerpQuaternions(d.q, d.qt, k);
          n.visible = n.position.y > -1.1 * K || k > 0;
          J.legs[i].forEach((g, j) => g.rotation.set(0, 0.2 * k, lerp(g.rotation.z, j % 2 ? 0.5 : -0.5, k * 0.2)));
          if (k > 0.98 && !d.th) { d.th = true; if (i % 3 === 0) { const p = n.getWorldPosition(V()); G.fx.dust(p.setY(0.2), UP, 0x6a5e4c, 4); } }
        });
        { const k = seg(t, 0, 0.8), h = J.head, d = this.dH; h.visible = true; h.position.lerpVectors(d.p, d.to, k); h.position.y = lerp(d.p.y, d.to.y, k * k); h.quaternion.slerpQuaternions(d.q, d.qt, k); }
        J.fangs[0].rotation.set(0.4, -0.9, 0); J.fangs[1].rotation.set(0.4, 0.9, 0); J.jaw.rotation.set(0.6, 0, 0);
        // the light gutters out
        const lit = t < 1.4 ? (0.6 + 0.4 * Math.sin(t * 40)) * (1 - t / 1.4) : 0;
        J.lamp.visible = lit > 0.05; J.glow.material.opacity = 0.7 * lit; this.M.eye.color.setHex(lit > 0.05 ? VAR[this.vk].lamp[1] : 0x1a1410);
        if (t > 0.8 && !this.dT1) { this.dT1 = true; G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); Pl().addShake(0.3); }
        if (t > 1.8 && !this.dT2) { this.dT2 = true; G.sfx.bones && G.sfx.bones(this.pos, 0.8); }
        this.root.position.y = -1.2 * K * seg(t, 2.8, 4.4);
        if (t > 2.8 && t < 4.4 && Math.random() < dt * 10) { const n = J.segs[Math.floor(Math.random() * NSEG)]; G.fx.dust(n.getWorldPosition(V()).setY(0.2), UP, 0x5a4e3c, 3); }
        if (t > 4.4 && !this.dE) { this.dE = true; G.fx.smoke(this.pos.clone().setY(0.5), 10, 2, 0x3a3026, 0.6, 1.6); G.sfx.bell && G.sfx.bell(); }
        this.root.updateMatrixWorld(true);
        if (t > 4.9) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      // (both sides, every frame)
      updateHits() { this.look(); super.updateHits(); }
      look() {
        const J = this.J; if (!J || this.dead) return;
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        const ph = this.phase >= 2 ? 1 : 0;
        if (this.lookPh !== ph) { this.lookPh = ph; const col = VAR[this.vk].lamp[ph]; this.M.lamp.color.setHex(col); this.M.glow.color.setHex(col); this.M.eye.color.setHex(col); }
        const now = performance.now(), fl = 0.85 + 0.15 * Math.sin(now * 0.021) + 0.06 * Math.sin(now * 0.047), op = J.fangs[1].rotation.y / 0.75;
        J.glow.material.opacity = (0.35 + 0.6 * c01(op)) * fl; J.glow.scale.setScalar((0.9 + 1.6 * c01(op)) * fl);
      }
      // (a guest: the dust over its head going under the floor)
      puppetTick(dt) { const h = this.J.head; if (h.position.y < -0.6 * K && Math.random() < dt * 14) G.fx.dust(V(this.root.position.x + h.position.x, 0.15, this.root.position.z + h.position.z), UP, 0x6a5e4c, 3); }
      extraDispose() { for (const m of (this.M && this.M.all) || []) m.dispose(); }
      attackList() { return ATTACKS.map((a) => a.id); }
      forceAttack(i) { const a = ATTACKS[i]; if (a) { this.act = Object.assign({ t: 0, step: 0 }, a); this.last = a.id; } }
    };
  }

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move); onto, how high a floor it gets to (ontoLow: its warning line; bosses.js)
  const ATTACKS = [
    { id: 'bite', k: 'swipe', max: 14 * RK, w: 3, winds: [0.95], onto: 3 }, // (winds: its wind-up by stage; without one of its own BS.fair gives a blow 0.7)
    { id: 'lash', k: 'whirl', max: 8 * RK, w: 1.8, onto: 2.4 },
    { id: 'spit', k: 'swipe', min: 7 * RK, max: 45, w: 2, winds: [0.85], onto: 99, ontoLow: 20 },
    { id: 'dive', k: 'dive', min: 5 * RK, max: 45, w: 1.6, onto: 4.9 },
    { id: 'coil', k: 'coil', max: 18 * RK, w: 1.6, phase: 2, onto: 2.7 },
    { id: 'rain', k: 'rain', w: 1.4, phase: 2, onto: 99 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '納骨壁の大百足', title: 'THE OSSUARY CRAWLER', icon: '🦴', field: true,
      desc: '納骨壁の骨が寄り集まった長い百足。床の下を這い回り、頭の奥に灯がともる。',
      mech: ['頭の灯が弱点 — 牙が開くと被ダメージ増', '体はダメージ軽減', '体の薙ぎ払いはジャンプ・地中からの奇襲は印から離れる', 'HP50%で灯の色が変わり締め付けと骨の雨が加わる'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Crawler;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['earth', 'fire'];
    // two or three of it may share a hall (extra's nightmare / abyss)
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // its shapes and materials made behind the black of the area's warm-up, not as it climbs out
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_catacombs', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).catacombs = ID; }   // (this field's own guardian, every time: runplan.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossCatacombs = { BASE, DM, VAR, geo };
})();
