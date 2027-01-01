'use strict';
// 鉱滓の王 (fb_foundry): the foundry's own guardian. Iron that ran over out of the furnaces and half set: a heap with no fixed shape,
// a crust of black slag floating on it in plates, the molten iron showing white to orange through its splits. It heaves, sags and
// runs; it pulls itself up into arms and a jaw and lets them sink back. Moulds, chains, a ladle and girders it swallowed stand out of it.
//
// The fight turns on heat. Hot, it is soft and quick and spends its heat on its moves (iron spat, run along the floor, thrown out in a
// wave); spent, it sets hard: its blows slow, the crust takes half of every hit, and three splits open on it where the heat still
// shows. Break all three and the crust bursts: it reels with its heart bare. Left alone, it sinks into the floor and wells up hot again.
// Water and ice cool it sooner. At 65% it learns to sink and rise under you; at 30% the hall's furnaces pour into it.
//
// Co-op: the host runs it; a guest's copy is a puppet posed node by node (coop/host.js, client.js). Everything the body shows that is
// not a node's place - its heat, its flattening, the waves' radii - is written into the places of a few empty nodes of its own (sn),
// and read back where it is drawn (the body's onBeforeRender runs on every screen). Its pools are zones (C.zone, sent on), its shots
// and blasts the game's own (sent on as well), its warnings the game's warnings.
//
// This file is read before bosses.js (index.html keeps the field guardians together after fieldbody_g.js): it hooks itself in once the
// page's scripts are all read.
(function () {
  const ID = 'fb_foundry', FIELD = 'foundry';
  // ---------------------------------------------------------------- the numbers (pokobi to look over: one place)
  // base health and blows at the deep tier's level (runplan.js R.TIER_POW.ruin: 6500, 30); the depth, the difficulty and the party
  // scale them as for every guardian (bosses.js Boss hpScale / dmgScale)
  const NUM = {
    hp: 6500,
    dmg: { slam: 34, sweep: 28, spit: 22, throw: 32, wave: 28, erupt: 38, geyser: 24 },
    dps: { spitPool: 12, river: 14, pour: 14, erupt: 12 },
    cooledTake: 0.5, // the set crust: damage taken x this
    crackMul: 2.0, // a split while it is set
    heartMul: 2.5, // the bare heart (the jaw open, or the crust burst)
    crackHp: 0.03, // a split breaks after this share of max health taken through it
    phases: [2 / 3, 1 / 3],
    cooledT: [11, 9, 7], // how long it stays set, by phase
    staggerT: 4.5,
  };
  const PAL = [
    // 0 cast iron: a black crust, orange melt; 1 rust: a red-brown crust, a deep cherry red; 2 white heat: ash-pale crust, white-yellow
    { crust: [1, 1, 1], ga: [1.0, 0.2, 0.025], gb: [1.0, 0.5, 0.12], light: '#ff6a20', gk: 1.0 },
    { crust: [1.35, 0.78, 0.55], ga: [0.8, 0.06, 0.02], gb: [1.0, 0.24, 0.06], light: '#ff3a18', gk: 1.1 },
    { crust: [1.9, 1.85, 1.75], ga: [1.0, 0.5, 0.14], gb: [1.0, 0.85, 0.55], light: '#ffc880', gk: 0.85 },
  ];

  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const U = G.U, V = U.V, { mat, mesh, joint } = BS.h;
    const PG = () => G.Props.PG;
    const HB = () => G.enemies && G.enemies._ && G.enemies._.HB;
    const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k);
    const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
    const Pl = () => G.player;
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const H = 6.2; // the body's height at rest

    // ---------------------------------------------------------------- shapes (made once, kept)
    const GEO = {};
    const gk = (k, f) => GEO[k] || (GEO[k] = f());
    const vn = (x, y, z) => HB().vn(x, y, z), fbm = (x, y, z) => HB().fbm(x, y, z);
    const S = () => G.GFX.S;
    // the heap's shape: a mound run out over the floor, a heave on it, a head-mass over a hollow (the mouth), shoulders the arms come out
    // of, a hump behind; lumps, ropes of set flow running down, drips hanging from what overhangs
    const DRIPS = [[-1.6, 4.4, 1.9, 0.9], [1.3, 4.3, 2.1, 0.8], [-3.3, 2.6, 1.4, 0.7], [3.5, 2.3, 1.3, 0.6], [0.2, 2.6, 3.4, 0.5], [-2.2, 3.6, -2.6, 0.7], [2.6, 3.0, -2.2, 0.6],
      [-3.7, 5.0, 0.9, 1.2], [-3.2, 4.6, -1.2, 1.0], [-1.9, 6.0, 1.0, 0.8], [4.1, 2.3, 2.3, 0.7]];
    const CROWN = [[0.2, 1.5, 0.42], [0.95, 1.05, 0.36], [1.7, 1.3, 0.4], [2.5, 0.8, 0.33], [3.3, 1.2, 0.38], [4.1, 0.9, 0.34], [4.9, 1.6, 0.44], [5.6, 1.0, 0.36]];
    function bodyF(x, y, z) {
      const s = S();
      let d = s.ell(x, y, z, 0, 2.0, -0.3, 3.9, 2.5, 3.5);
      d = s.smin(d, s.ell(x, y, z, 0.3, 3.8, 0.1, 2.5, 1.9, 2.3), 1.0);
      d = s.smin(d, s.ell(x, y, z, 0, 4.15, 1.45, 1.95, 1.4, 1.5), 0.8);
      d = s.smin(d, s.ell(x, y, z, -2.55, 2.7, 0.8, 1.45, 1.6, 1.35), 0.8);
      // (the left side heaved up high into a shoulder, the right run down and out over the floor)
      d = s.smin(d, s.ell(x, y, z, -1.6, 4.1, -0.4, 2.2, 2.3, 2.0), 1.0);
      d = s.smin(d, s.ell(x, y, z, -2.6, 5.4, 0.2, 1.55, 1.7, 1.45), 0.9);
      d = s.smin(d, s.ell(x, y, z, 4.7, 0.3, -1.3, 2.7, 0.55, 1.7), 0.9);
      d = s.smin(d, s.ell(x, y, z, 5.6, 0.18, 1.7, 1.9, 0.34, 1.2), 0.7);
      d = s.smin(d, s.ell(x, y, z, -3.1, 0.2, 4.4, 1.25, 0.32, 2.0), 0.7);
      d = s.smin(d, s.ell(x, y, z, -1.2, 0.2, -5.2, 1.7, 0.3, 1.9), 0.7);
      d = s.smin(d, s.ell(x, y, z, 3.3, 1.6, 1.9, 1.3, 1.0, 1.4), 0.8);
      // the slag set hard over its crown: broken spurs standing round the top of the heap, uneven, leaning out
      for (const [a, h, r0] of CROWN) { const cx = -0.9 + Math.sin(a) * 1.75, cz = 0.4 + Math.cos(a) * 1.55, cy = 5.15 + Math.cos(a) * 0.35 - Math.sin(a) * 0.45; d = s.smin(d, s.cone(x, y, z, cx, cy - 0.5, cz, cx + Math.sin(a) * 0.45 * h, cy + h, cz + Math.cos(a) * 0.4 * h, r0, 0.05), 0.22); }
      d = s.smin(d, s.ell(x, y, z, 2.6, 2.45, 0.7, 1.5, 1.5, 1.4), 0.8);
      d = s.smin(d, s.ell(x, y, z, 2.9, 1.4, -1.6, 1.5, 1.3, 1.6), 0.9);
      d = s.smin(d, s.ell(x, y, z, -0.7, 3.35, -2.3, 2.0, 1.7, 1.6), 0.9);
      d = s.smin(d, s.ell(x, y, z, 0, 0.12, 0.2, 5.1, 0.72, 4.9), 1.4);
      d = s.smax(d, -s.ell(x, y, z, 0, 3.3, 2.55, 1.3, 0.95, 1.25), 0.35);
      d += (vn(x * 0.7 + 3, y * 0.7, z * 0.7) - 0.5) * 0.55 + (vn(x * 1.9, y * 1.9 + 5, z * 1.9) - 0.5) * 0.22 + (vn(x * 5.3, y * 5.3, z * 5.3) - 0.5) * 0.05;
      d += 0.045 * Math.sin(y * 5 + 2.4 * vn(x * 0.8, y * 0.8, z * 0.8) + x * 0.6) * c01(1 - y / 6.5);
      for (const [dx, dy, dz, l] of DRIPS) d = s.smin(d, s.cone(x, y, z, dx, dy, dz, dx * 1.02, dy - l, dz * 1.02, 0.32, 0.12), 0.35);
      return Math.max(d, -y - 0.28);
    }
    const SLAG = [0.2, 0.19, 0.18], ASH = [0.52, 0.5, 0.46], OX = [0.32, 0.16, 0.08], SCO = [0.42, 0.16, 0.06];
    const crustCol = (seed, ashK) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 0.9 + seed, y * 0.9, z * 0.9), m = 0.72 + 0.55 * n, pore = vn(x * 9 + seed, y * 9, z * 9) > 0.76 ? 0.55 : 1;
      const ash = c01((ny - 0.3) * 1.7) * (0.35 + 0.65 * vn(x * 1.7, y * 1.7 + seed, z * 1.7)) * ashK;
      const ox = c01((vn(x * 0.6 + seed, y * 0.6, z * 0.6) - 0.55) * 3) * 0.6, low = c01(1 - y / 1.1) * 0.55;
      for (let i = 0; i < 3; i++) o[i] = lerp(lerp(lerp(SLAG[i] * m, OX[i], ox), ASH[i], ash), SCO[i], low) * pore;
    };
    const bodyGeo = () => gk('body', () => HB().sculpt(bodyF, [-6.3, -0.32, -7.4], [7.8, 8.2, 6.6], 0.165, crustCol(1, 1), 0.6));
    // where the surface lies from the middle of the heap, by direction (a table made once: the plates and the things stuck in it sit on it)
    const MID = [0, 2.3, 0], NY = 24, NP = 12;
    const surfTab = () => gk('surf', () => {
      const t = new Float32Array(NY * NP);
      for (let i = 0; i < NY; i++) for (let j = 0; j < NP; j++) {
        const yw = (i / NY) * Math.PI * 2, pt = -0.5 + (j / (NP - 1)) * 1.9, dx = Math.sin(yw) * Math.cos(pt), dy = Math.sin(pt), dz = Math.cos(yw) * Math.cos(pt);
        let a = 0.2, b = 7.5;
        for (let k = 0; k < 22; k++) { const m = (a + b) / 2; if (bodyF(MID[0] + dx * m, MID[1] + dy * m, MID[2] + dz * m) < 0) a = m; else b = m; }
        t[i * NP + j] = (a + b) / 2;
      }
      return t;
    });
    function surfR(yaw, pitch) {
      const t = surfTab(), fy = ((yaw / (Math.PI * 2)) % 1 + 1) % 1 * NY, fp = c01((pitch + 0.5) / 1.9) * (NP - 1);
      const i0 = Math.floor(fy) % NY, i1 = (i0 + 1) % NY, j0 = Math.min(NP - 2, Math.floor(fp)), ky = fy - Math.floor(fy), kp = fp - j0;
      return lerp(lerp(t[i0 * NP + j0], t[i1 * NP + j0], ky), lerp(t[i0 * NP + j0 + 1], t[i1 * NP + j0 + 1], ky), kp);
    }
    const dirOf = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    // a plate of crust: a slab broken off at the edges, glassy, pitted, ash on its outer face
    const plateGeo = (k) => gk('plate' + k, () => HB().sculpt((x, y, z) => {
      const s = S(); let d = s.box(x, y, z, 0, 0, 0, 0.75 - k * 0.08, 0.55 + k * 0.07, 0.13, 0.08);
      d += (vn(x * 2.6 + k * 7, y * 2.6, z * 2.6) - 0.5) * 0.28 + (vn(x * 7, y * 7 + k, z * 7) - 0.5) * 0.06;
      return d;
    }, [-1.05, -0.9, -0.42], [1.05, 0.9, 0.42], 0.055, (x, y, z, nx, ny, nz, o) => { crustCol(k * 3 + 2, 0)(x, y, z, nx, ny, nz, o); const a = c01(nz * 1.4) * 0.5 * vn(x * 3, y * 3, k); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], ASH[i], a); }, 1.2));
    // a piece of an arm: a lump drawn out from z 0 to z L, thinning
    const LIMB = 2.0;
    const limbGeo = (k) => gk('limb' + k, () => HB().sculpt((x, y, z) => {
      const s = S(), r0 = 0.95 - k * 0.12, r1 = 0.78 - k * 0.12;
      let d = s.cone(x, y, z, 0, 0, -0.25, 0, 0, LIMB + 0.25, r0, r1);
      d = s.smin(d, s.ell(x, y, z, 0.15, 0.1, LIMB * 0.55, r0 * 0.9, r0 * 0.8, 0.8), 0.3);
      d += (vn(x * 1.8 + k, y * 1.8, z * 1.8) - 0.5) * 0.3 + (vn(x * 5, y * 5, z * 5 + k) - 0.5) * 0.06;
      return d;
    }, [-1.4, -1.4, -0.9], [1.4, 1.4, LIMB + 0.9], 0.09, crustCol(4 + k, 0.6), 1.2));
    // the end of an arm: a club of slag, knuckled with lumps
    const fistGeo = () => gk('fist', () => HB().sculpt((x, y, z) => {
      const s = S();
      let d = s.ell(x, y, z, 0, 0, 0.7, 1.2, 1.0, 1.35);
      for (let i = 0; i < 4; i++) d = s.smin(d, s.sph(x, y, z, (i - 1.5) * 0.55, -0.35 + (i % 2) * 0.15, 1.75, 0.42), 0.3);
      d += (vn(x * 1.6, y * 1.6, z * 1.6) - 0.5) * 0.35 + (vn(x * 4.6, y * 4.6, z * 4.6) - 0.5) * 0.07;
      return d;
    }, [-1.8, -1.6, -0.9], [1.8, 1.6, 2.6], 0.08, crustCol(9, 0.5), 1.2));
    // the lower jaw: a thick lip of slag, rough teeth of set drips along its edge
    const jawGeo = () => gk('jaw', () => HB().sculpt((x, y, z) => {
      const s = S();
      let d = s.ell(x, y, z, 0, -0.1, 0.55, 1.3, 0.48, 0.95);
      d = s.smax(d, -s.ell(x, y, z, 0, 0.3, 0.45, 1.0, 0.35, 0.75), 0.18);
      for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.36, tx = Math.sin(a) * 0.95, tz = 0.5 + Math.cos(a) * 0.85; d = s.smin(d, s.cone(x, y, z, tx, 0.1, tz, tx * 0.92, 0.5 + (i % 2) * 0.12, tz * 0.95, 0.15, 0.03), 0.06); }
      d += (vn(x * 3, y * 3, z * 3) - 0.5) * 0.12;
      return d;
    }, [-1.6, -0.8, -0.6], [1.6, 0.9, 1.8], 0.06, crustCol(11, 0.2), 1.2));
    // the teeth along the head-mass's brow over the mouth (the upper ones)
    const browGeo = () => gk('brow', () => HB().sculpt((x, y, z) => {
      const s = S(); let d = 1e9;
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.3, tx = Math.sin(a) * 1.05, tz = Math.cos(a) * 0.95; d = s.smin(d, s.cone(x, y, z, tx, 0, tz, tx * 0.95, -0.55 - (i % 2) * 0.2, tz * 0.95, 0.17, 0.03), 0.05); }
      d = s.smin(d, s.tor(x, y, z, 0, 0.05, 0, 0, 1, 0, 1.0, 0.16), 0.12);
      d = s.smax(d, -(z + 0.1), 0.05);
      return d + (vn(x * 4, y * 4, z * 4) - 0.5) * 0.06;
    }, [-1.4, -1.0, -0.4], [1.4, 0.4, 1.4], 0.05, crustCol(13, 0.1), 1.2));
    // what is left: a heap of black iron
    const heapGeo = () => gk('heap', () => HB().sculpt((x, y, z) => {
      const s = S();
      let d = s.ell(x, y, z, 0, 0.6, 0, 4.6, 1.9, 4.3);
      d = s.smin(d, s.ell(x, y, z, 0.6, 1.9, -0.4, 2.6, 1.6, 2.2), 0.8);
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, r = 2.4 + (i % 3) * 0.7; d = s.smin(d, s.box(x, y, z, Math.sin(a) * r, 1.0 + (i % 2) * 0.6, Math.cos(a) * r, 0.7, 0.5, 0.6, 0.12), 0.4); }
      d += (vn(x * 0.9, y * 0.9, z * 0.9) - 0.5) * 0.6 + (vn(x * 3.1, y * 3.1, z * 3.1) - 0.5) * 0.14;
      return Math.max(d, -y - 0.1);
    }, [-5.6, -0.15, -5.3], [5.6, 4.2, 5.3], 0.16, (x, y, z, nx, ny, nz, o) => { crustCol(17, 0.6)(x, y, z, nx, ny, nz, o); for (let i = 0; i < 3; i++) o[i] *= 0.75; }, 0.6));
    // a wave's crest: a ring round the unit circle; aOff = how far out of the ring (m), y its height (the radius is the shader's)
    const waveGeo = () => gk('wave', () => {
      const N = 96, PR = [[-0.95, 0.0], [-0.6, 0.18], [-0.15, 0.42], [0.2, 0.55], [0.48, 0.45], [0.7, 0.22], [0.85, 0.0]]; // (on the band that burns, a_wave; low enough to be jumped)
      const pos = [], off = [], idx = [], nor = [];
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2, cx = Math.sin(a), cz = Math.cos(a);
        for (let j = 0; j < PR.length; j++) {
          pos.push(cx, PR[j][1], cz); off.push(PR[j][0]);
          const jp = PR[Math.max(0, j - 1)], jn = PR[Math.min(PR.length - 1, j + 1)], tx = jn[0] - jp[0], ty = jn[1] - jp[1], l = Math.hypot(tx, ty) || 1;
          nor.push(cx * (ty / l), -tx / l, cz * (ty / l));
        }
      }
      const M = PR.length;
      for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 1)); g.setIndex(idx);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40);
      return g;
    });
    const linkGeo = () => gk('link', () => new THREE.TorusGeometry(1, 0.26, 6, 12));

    // ---------------------------------------------------------------- the melt's look (one shader, a few uses)
    // the body's crust floats on a running melt: splits open along the middle of a noise that drifts down the body; the hotter, the
    // wider they open and the brighter, and soft patches of bare melt show between the plates. The body heaves (a few slow waves along
    // its normals), is drawn out where an arm comes from, leans the way it moves, flattens into a sheet and sinks into the floor.
    const NOISE = `
      float fbHs(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float fbN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(fbHs(i), fbHs(i + vec3(1.0, 0.0, 0.0)), f.x), mix(fbHs(i + vec3(0.0, 1.0, 0.0)), fbHs(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                   mix(mix(fbHs(i + vec3(0.0, 0.0, 1.0)), fbHs(i + vec3(1.0, 0.0, 1.0)), f.x), mix(fbHs(i + vec3(0.0, 1.0, 1.0)), fbHs(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
      vec3 fbH3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
      // the plates: x = how far to the nearest seam between two cells, y = the cell's own number (0..1)
      vec2 fbVor(vec3 x) {
        vec3 n = floor(x), f = fract(x), mg = vec3(0.0), mr = vec3(0.0); float md = 8.0;
        for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec3 g = vec3(float(i), float(j), float(k)), r = g + 0.08 + fbH3(n + g) * 0.84 - f; float d = dot(r, r);
          if (d < md) { md = d; mr = r; mg = g; } }
        md = 8.0;
        for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec3 g = mg + vec3(float(i), float(j), float(k)), r = g + 0.08 + fbH3(n + g) * 0.84 - f;
          if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
        return vec2(md, fbH3(n + mg + 3.1).x);
      }
      vec2 fbVor2(vec2 x) {
        vec2 n = floor(x), f = fract(x), mg = vec2(0.0), mr = vec2(0.0); float md = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j)), r = g + 0.08 + fbH3(vec3(n + g, 1.7)).xy * 0.84 - f; float d = dot(r, r);
          if (d < md) { md = d; mr = r; mg = g; } }
        md = 8.0;
        for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
          vec2 g = mg + vec2(float(i), float(j)), r = g + 0.08 + fbH3(vec3(n + g, 1.7)).xy * 0.84 - f;
          if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
        return vec2(md, fbH3(vec3(n + mg, 4.2)).x);
      }
      // a bumped normal from a height given in metres (three's perturbNormalArb)
      vec3 fbBump(vec3 pos, vec3 nrm, float h, float fd) {
        vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, nrm), r2 = cross(nrm, sx);
        float det = dot(sx, r1) * fd; vec3 gr = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
        return normalize(abs(det) * nrm - gr);
      }
    `;
    const U_DECL = 'uniform float uT, uHeat, uFlat, uSink, uWob, uH, uGK, uDead, uR, uShat; uniform vec2 uLean; uniform vec4 uB0, uB1; uniform vec3 uGA, uGB; varying vec3 vFbO;\n';
    function meltUniforms() {
      return { uT: { value: 0 }, uHeat: { value: 1 }, uFlat: { value: 0 }, uSink: { value: 0 }, uWob: { value: 0.12 }, uH: { value: H }, uGK: { value: 1 }, uDead: { value: 0 }, uR: { value: 0 }, uShat: { value: 0 },
        uLean: { value: new THREE.Vector2() }, uB0: { value: new THREE.Vector4(0, 0, 0, 0) }, uB1: { value: new THREE.Vector4(0, 0, 0, 0) }, uGA: { value: new THREE.Vector3(1, 0.2, 0.025) }, uGB: { value: new THREE.Vector3(1, 0.5, 0.12) } };
    }
    // kind: 'body' (heaves, bulges, flattens, sinks), 'limb' (heaves), 'wave' (a crest at radius uR)
    function meltMat(kind) {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
      if (kind !== 'wave') HB().coat(m, 'rock', { roughness: 0.92 }); else { m.color.setRGB(0.09, 0.07, 0.06); const t = G.GFX.tex && G.GFX.tex('rock'); if (t) { m.map = t.map; m.normalMap = t.normalMap; } }
      const u = meltUniforms(); m.userData.u = u; m.userData.fbKind = kind;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        let vs = sh.vertexShader, fs = sh.fragmentShader;
        vs = vs.replace('#include <common>', '#include <common>\n' + U_DECL + (kind === 'wave' ? 'attribute float aOff;\n' : ''));
        let body = '';
        if (kind === 'wave') {
          body = `
            vec2 fbD = normalize(position.xz + vec2(1e-5));
            float fbA = atan(fbD.x, fbD.y);
            transformed.xz = fbD * (uR + aOff);
            transformed.y = position.y * (0.85 + 0.3 * sin(fbA * 9.0 + uT * 3.0) + 0.15 * sin(fbA * 23.0 - uT * 5.0));
            vFbO = transformed * 0.6;`;
        } else {
          body = `
            vec3 fbO = transformed; vFbO = fbO;
            float fbh = clamp(fbO.y / uH, 0.0, 1.0);
            float fbw = sin(fbO.x * 0.9 + uT * 1.3) * sin(fbO.z * 0.8 - uT * 1.05) + 0.6 * sin(fbO.y * 1.3 - uT * 0.85 + fbO.x * 0.4) + 0.35 * sin((fbO.x + fbO.z) * 2.1 + uT * 2.2);
            transformed += objectNormal * fbw * uWob * (0.35 + 0.65 * fbh);` + (kind === 'body' ? `
            vec3 fbd0 = fbO - uB0.xyz, fbd1 = fbO - uB1.xyz;
            transformed += objectNormal * (uB0.w * exp(-dot(fbd0, fbd0) / 2.6) + uB1.w * exp(-dot(fbd1, fbd1) / 2.6));
            transformed.xz += uLean * fbh * fbh;
            transformed.y *= 1.0 - 0.84 * uFlat; transformed.xz *= 1.0 + uFlat * (0.8 - 0.4 * fbh);
            transformed.y -= uSink * (uH + 0.8); transformed.xz *= 1.0 + uSink * 0.4;` : '');
        }
        vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + body);
        fs = fs.replace('#include <common>', '#include <common>\n' + U_DECL + NOISE);
        // the crust is plates of black slag riding the melt: a seam between each two, narrow here, gaping there, opening as it heats and as
        // the plates drift apart and close again; in a seam the melt runs white-yellow in its middle, orange, then dark red to the crust's
        // scorched lip. A wide gape shows the melt's wet face, a darker skin sliding over it. The plates stand a little proud (a bumped
        // normal), rough and dull, pitted and split finely; the melt is glossy
        fs = fs.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          vec3 fbW3 = vec3(fbN(vFbO * 0.45 + vec3(0.0, uT * 0.05, 0.0)), fbN(vFbO * 0.45 + vec3(5.2, 1.3, uT * 0.04)), fbN(vFbO * 0.45 + vec3(2.1, 7.7, 0.0))) - 0.5;
          vec3 fbQ = vFbO * 0.95 + vec3(0.0, uT * 0.045, 0.0) + fbW3 * 1.5;
          vec2 fbV = fbVor(fbQ);
          float fbE = max(0.0, fbV.x / 0.95 + (fbN(vFbO * 2.6 + 1.3) - 0.5) * 0.05 + (fbN(vFbO * 7.5) - 0.5) * 0.015);
          float fbGape = fbN(vFbO * 0.32 + vec3(uT * 0.03, -uT * 0.05, 1.7));
          float fbWd = (0.006 + 0.022 * uHeat + 0.12 * uShat) * (0.25 + 1.5 * fbV.y * fbV.y) * (0.4 + 2.0 * smoothstep(0.4, 0.85, fbGape)) + (0.2 * uHeat + 0.25 * uShat) * smoothstep(0.76, 0.92, fbGape);
          fbWd *= 0.75 + 0.5 * (0.5 + 0.5 * sin(uT * 0.7 + fbV.y * 6.283));
          float fbT = fbE / max(fbWd, 1e-3);
          float fbMol = 1.0 - smoothstep(0.82, 1.0, fbT);
          float fbRim = (1.0 - smoothstep(1.0, 2.8, fbT)) * (1.0 - fbMol);
          float fbMc = fbN(vFbO * 3.6 + fbV.y * 9.0), fbMicro = (1.0 - smoothstep(0.0, 0.018, abs(fbMc - 0.5))) * (1.0 - fbMol) * smoothstep(0.35, 0.6, fbN(vFbO * 1.3 + 7.0));
          float fbHt = smoothstep(0.9, 2.4, fbT) * 0.06 + (fbN(vFbO * 7.0) - 0.5) * 0.02 * (1.0 - fbMol) - fbMicro * 0.012;
          roughnessFactor = mix(min(1.0, roughnessFactor + 0.05), 0.16, fbMol);`);
        fs = fs.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = fbBump(-vViewPosition, normal, fbHt * 2.5, faceDirection);`);
        fs = fs.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float fbCore = (1.0 - smoothstep(0.0, 0.55, fbT)) * smoothstep(0.02, 0.12, fbWd);
          vec3 fbHot = mix(uGB, vec3(1.0, 0.93, 0.74), 0.5);
          vec3 fbCol = mix(uGA * 0.85, fbHot * 1.7, fbCore * fbCore);
          float fbFlow = fbN(vFbO * 2.1 + vec3(0.0, uT * 0.32, uT * 0.08));
          float fbSkin = smoothstep(0.5, 0.75, fbFlow) * smoothstep(0.12, 0.35, fbWd);
          vec3 fbEm = fbCol * fbMol * (1.0 - 0.6 * fbSkin) + vec3(0.42, 0.035, 0.008) * uGA.r * fbRim * (0.3 + 0.7 * uHeat);
          fbEm += vec3(0.3, 0.025, 0.0) * fbMicro * uHeat * 0.5;
          totalEmissiveRadiance += fbEm * uGK * (0.2 + 1.15 * uHeat + 1.1 * uShat) * (0.92 + 0.08 * sin(uT * 5.0 + fbV.y * 20.0)) * (1.0 - uDead);
          diffuseColor.rgb = mix(diffuseColor.rgb * 0.72 * (1.0 - fbRim * 0.45) * (1.0 - fbMicro * 0.3), vec3(0.07, 0.028, 0.012), fbMol);`);
        sh.vertexShader = vs; sh.fragmentShader = fs;
      };
      m.customProgramCacheKey = () => 'fbmelt2_' + kind;
      return m;
    }
    // the pools on the floor (the zones of kind 'fbmelt', and what is only shown: the trail, the first pour): drawn together as one
    // set of discs. Each disc's heat runs from bright melt with black crust floating on it to black iron with its seams dying
    const POOLN = 140;
    function poolMesh() {
      const g = new THREE.CircleGeometry(1, 30); g.rotateX(-Math.PI / 2);
      g.setAttribute('aHeat', new THREE.InstancedBufferAttribute(new Float32Array(POOLN), 1));
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(POOLN), 1));
      const m = new THREE.MeshStandardMaterial({ color: 0x141110, roughness: 0.85, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const u = { uT: { value: 0 }, uGA: { value: new THREE.Vector3(1, 0.2, 0.025) }, uGB: { value: new THREE.Vector3(1, 0.5, 0.12) } };
      m.userData.u = u;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat, aSeed; varying float vHt, vSd; varying vec3 vWp; varying vec2 vLc;\n')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHt = aHeat; vSd = aSeed; vLc = position.xz;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvWp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform vec3 uGA, uGB; varying float vHt, vSd; varying vec3 vWp; varying vec2 vLc;\n' + NOISE)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            float fbR = length(vLc);
            float fbE = fbN(vec3(vWp.xz * 1.3, vSd * 7.0)) * 0.28 + fbN(vec3(vWp.xz * 3.7, vSd)) * 0.08;
            if (fbR > 0.97 - fbE) discard;`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            float fbLim = 0.97 - fbE, fbRr = fbR / fbLim;
            float fbLh = vHt * (1.0 - smoothstep(0.45, 1.0, fbRr)); // (its edge runs thin and is black first)
            vec2 fbWp = vWp.xz * 1.15 + vec2(uT * 0.03, uT * 0.02) + (vec2(fbN(vec3(vWp.xz * 0.6, vSd * 3.0)), fbN(vec3(vWp.xz * 0.6 + 4.0, vSd))) - 0.5) * 0.8;
            vec2 fbV = fbVor2(fbWp);
            float fbWd = (0.015 + 0.85 * fbLh * fbLh) * (0.35 + 1.3 * fbV.y);
            float fbT = (fbV.x / 1.15) / max(fbWd, 1e-3);
            float fbMol = (1.0 - smoothstep(0.8, 1.0, fbT)) * step(0.02, fbLh);
            float fbRim = (1.0 - smoothstep(1.0, 2.5, fbT)) * (1.0 - fbMol) * smoothstep(0.0, 0.3, fbLh);
            float fbHt = smoothstep(0.9, 2.2, fbT) * 0.03 * (1.0 - fbMol) + (fbN(vec3(vWp.xz * 6.0, vSd)) - 0.5) * 0.01;
            roughnessFactor = mix(0.92, 0.18, fbMol);`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            normal = fbBump(-vViewPosition, normal, fbHt * 2.5, faceDirection);`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float fbCore = (1.0 - smoothstep(0.0, 0.6, fbT)) * smoothstep(0.15, 0.5, fbWd);
            vec3 fbCol = mix(uGA * 0.8, mix(uGB, vec3(1.0, 0.9, 0.66), 0.35) * 1.3, fbCore * fbLh);
            float fbSkin = smoothstep(0.5, 0.78, fbN(vec3(vWp.xz * 1.8 + vec2(uT * 0.2, uT * 0.12), vSd * 5.0))) * smoothstep(0.15, 0.4, fbWd);
            vec3 fbEm = fbCol * fbMol * (1.0 - 0.55 * fbSkin) * (0.25 + 1.1 * fbLh) + vec3(0.4, 0.035, 0.008) * fbRim * fbLh;
            totalEmissiveRadiance += fbEm * (0.92 + 0.08 * sin(uT * 5.0 + vSd * 9.0 + fbV.y * 20.0));
            diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - fbRim * 0.4), vec3(0.06, 0.025, 0.012), fbMol);`);
      };
      m.customProgramCacheKey = () => 'fbpool2';
      const im = new THREE.InstancedMesh(g, m, POOLN);
      im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.name = 'fbPools';
      return im;
    }
    // one set of pools for each area (any guardian of a group draws them, once a frame)
    const _pm = new THREE.Matrix4(), _q0 = new THREE.Quaternion(), _ps = new THREE.Vector3(), _pp = new THREE.Vector3();
    function poolsOf(w) {
      if (w._fbPools) return w._fbPools;
      const im = poolMesh(), cos = [];
      w.group.add(im);
      const P = (w._fbPools = { im, cos, last: 0 });
      P.add = (x, z, r, dur, heat0) => { if (cos.length > 60) cos.shift(); cos.push({ x, z, r, dur, t: 0, h0: heat0 === undefined ? 1 : heat0, sd: Math.random() }); };
      P.tick = function (now) {
        if (now - P.last < 4) return;
        const dt = Math.min(0.1, (now - P.last) / 1000); P.last = now;
        im.material.userData.u.uT.value = (now / 1000) % 1000;
        let n = 0; const ah = im.geometry.attributes.aHeat, as = im.geometry.attributes.aSeed;
        const put = (x, z, r, heat, sd, lift) => { if (n >= POOLN) return; _ps.set(r, 1, r); _pp.set(x, 0.035 + lift, z); _pm.compose(_pp, _q0, _ps); im.setMatrixAt(n, _pm); ah.array[n] = heat; as.array[n] = sd; n++; };
        for (let i = cos.length - 1; i >= 0; i--) { const c = cos[i]; c.t += dt; if (c.t >= c.dur) { cos.splice(i, 1); continue; } }
        for (const c of cos) { const k = c.t / c.dur; put(c.x, c.z, c.r * (0.55 + 0.45 * Math.min(1, c.t * 3)), c.h0 * (1 - k * k), c.sd, 0); }
        for (const z of G.combat.zones) {
          if (z.kind !== 'fbmelt' || !z.pos) continue;
          if (z.fbSd === undefined) z.fbSd = (Math.abs(Math.sin(z.pos.x * 12.9 + z.pos.z * 78.2)) * 43758.5) % 1;
          const k = c01(z.t / z.dur), grow = Math.min(1, z.t * 4);
          put(z.pos.x, z.pos.z, z.r * (0.45 + 0.55 * grow) * 1.05, Math.max(0.04, 1 - Math.pow(k, 1.6)), z.fbSd, z.pos.y + 0.004);
        }
        im.count = n; im.instanceMatrix.needsUpdate = true; ah.needsUpdate = true; as.needsUpdate = true;
      };
      im.onBeforeRender = () => P.tick(performance.now());
      return P;
    }

    // ---------------------------------------------------------------- the body
    const ARM_SH = [[-2.7, 4.3, 0.9], [2.5, 2.9, 0.95]];
    // how high a floor each attack gets to (bosses.js; what the melt runs over stays on the hall's own)
    const UP = { slam: 1.9, swipe: 2.4, spit: 99, river: 0, wave: 1.6, throw: 99, sink: 4.7, geyser: 99 };
    const PLATES = 14;
    const CRACK_AT = [[-0.55, 0.55], [0.6, 0.5], [2.0, 0.35], [-2.1, 0.3], [3.05, 0.4], [-0.15, 1.15]]; // (yaw, pitch) where a split may open
    class MoltenMass extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = NUM.phases;
        this.bloodColor = 0x3a1a08;
        this.S = { radius: 4.4, speed: 2.2, stride: 1 }; // (how big it stands for a group, multiboss.js; never a spec of attacks)
        this.vk = 0;
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z - 6);
        this.yaw = 0;
        this.heat = 1; this.cool = 0; this.flat = 0; this.sink = 0; this.jaw = 0; this.shat = 0; this.wr = [0, 0]; this.slick = 0; this.introK = 0;
        this.lean = new THREE.Vector2();
        this.mvT = 0; this.moveK = 0;
        this.state = 'fight'; this.cooled = false; this.coolT = 0; this.stagT = 0;
        this.cds = {}; this.last = [];
        this.pourT = 9;
        const r = this.root;
        // (empty nodes: what is drawn but is no node's place, carried in their places so a guest's copy reads it too)
        this.sn = [joint(r), joint(r), joint(r), joint(r)];
        const body = (this.bodyJ = joint(r, 0, 0, 0));
        this.mats = { body: meltMat('body'), limb: meltMat('limb'), wave: meltMat('wave') };
        const iron = mat('#2e2a28', { metalness: 0.75, roughness: 0.55 }), rust = mat('#5a3420', { metalness: 0.35, roughness: 0.85 });
        const hotIron = mat('#3a2016', { metalness: 0.6, roughness: 0.5, emissive: 0xff5a18, emissiveIntensity: 0.55 });
        { const t = G.GFX.tex && G.GFX.tex('rock'); if (t) { rust.map = t.map; rust.normalMap = t.normalMap; } }
        this.ironM = iron; this.hotIronM = hotIron;
        const bm = (this.bodyM = mesh(body, bodyGeo(), this.mats.body, 1, 1, 1));
        bm.frustumCulled = false; bm.receiveShadow = true;
        bm.onBeforeRender = () => this.fxTick();
        // what rides on it (sinks with it, flattens with it)
        const orn = (this.orn = joint(body));
        // the mouth: brow teeth over it, a jaw under it, the heart inside
        const head = (this.headJ = joint(orn, 0, 3.75, 2.0));
        mesh(head, browGeo(), this.mats.limb, 1, 1, 1, 0, 0, 0.0);
        const jh = (this.jawJ = joint(orn, 0, 2.95, 2.15));
        mesh(jh, jawGeo(), this.mats.limb, 1, 1, 1);
        const hj = (this.heartJ = joint(orn, 0, 3.35, 2.05));
        this.heartM = mat('#ffcf80', { emissive: 0xffa040, emissiveIntensity: 2.4, roughness: 0.3 });
        mesh(hj, PG().sph, this.heartM, 0.62, 0.62, 0.62);
        this.heartShell = mesh(hj, PG().ico, this.mats.limb, 0.82, 0.78, 0.8);
        // the crust's plates, each on a pivot at the heap's middle: they drift over it
        this.plates = [];
        for (let i = 0; i < PLATES; i++) {
          const pv = joint(orn, MID[0], MID[1], MID[2]); pv.rotation.order = 'YXZ';
          const yaw0 = i * 2.39996 + 0.3, pit0 = -0.25 + ((i * 0.618) % 1) * 1.15;
          const pm = mesh(pv, plateGeo(i % 3), this.plateMat || (this.plateMat = HB().coat(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 'rock')), 1, 1, 1, 0, 0, 3);
          pm.rotation.z = i * 1.3;
          this.plates.push({ pv, pm, yaw: yaw0, pit0, pit: pit0, w: (i % 2 ? 1 : -1) * (0.04 + (i % 5) * 0.012), out: 0 });
        }
        // what it swallowed and still shows: girders, a ladle, a mould, rods, chains
        const at = (yaw, pit, inset) => { const d = dirOf(yaw, pit, V()), r0 = surfR(yaw, pit) - (inset || 0); return { p: V(MID[0] + d.x * r0, MID[1] + d.y * r0, MID[2] + d.z * r0), d }; };
        // (each stands out of the surface along its own +z: set by the outward way there, then tipped)
        const stick = (yaw, pit, inset, tx, ty, spin) => { const a = at(yaw, pit, inset), j = joint(orn, a.p.x, a.p.y, a.p.z); j.lookAt(a.p.x + a.d.x, a.p.y + a.d.y, a.p.z + a.d.z); j.rotateX(tx || 0); j.rotateY(ty || 0); j.rotateZ(spin || 0); return j; };
        const girder = (parent, len, m) => {
          const g = joint(parent);
          mesh(g, PG().box, m, 0.42, 0.05, len, 0, 0.2, len / 2); mesh(g, PG().box, m, 0.42, 0.05, len, 0, -0.2, len / 2); mesh(g, PG().box, m, 0.05, 0.4, len, 0, 0, len / 2);
          for (let k = 1; k < len / 1.2; k++) mesh(g, PG().box, m, 0.44, 0.44, 0.04, 0, 0, k * 1.2);
          mesh(g, PG().box, hotIron, 0.5, 0.5, 0.35, 0, 0, 0.12);
          return g;
        };
        // (the back girder is the one it throws: it grows back)
        this.backG = stick(Math.PI + 0.35, 0.7, 1.3, -0.55, 0.15, 0.3); this.backGir = girder(this.backG, 7.2, rust);
        { const j = stick(-2.15, 0.35, 1.2, -0.35, 0.45, 0.5); girder(j, 5.2, iron); }
        // the ladle: a bowl on a long handle out of the right shoulder, iron set in the bowl
        { const j = stick(1.6, 0.5, 0.7, -0.55, -0.2, 0); mesh(j, PG().cyl8, iron, 0.13, 4.6, 0.13, 0, 0, 2.3, Math.PI / 2); const bw = joint(j, 0, 0.3, 4.7); bw.rotation.x = 0.5; mesh(bw, PG().bowl, rust, 1.35, 1.3, 1.35); mesh(bw, PG().cyl, hotIron, 0.8, 0.05, 0.8, 0, 0.55, 0); }
        // a casting mould: a box frame, half in, at the front left
        { const j = stick(-0.95, -0.05, 0.55, 0, 0.3, 0.15); for (const [sx, sy, sz, x, y, z] of [[1.9, 0.18, 0.18, 0, 0.7, 0], [1.9, 0.18, 0.18, 0, -0.7, 0], [0.18, 1.6, 0.18, 0.86, 0, 0], [0.18, 1.6, 0.18, -0.86, 0, 0], [1.9, 1.6, 0.1, 0, 0, -0.5]]) mesh(j, PG().box, iron, sx, sy, sz, x, y, z + 0.3); }
        // rods
        for (const [yw, pt, tx, l] of [[0.95, 0.9, -0.4, 2.2], [-2.6, 0.75, 0.3, 1.8], [2.75, 0.2, -0.2, 1.6]]) { const j = stick(yw, pt, 0.3, tx, 0.2, 0); mesh(j, PG().cyl8, iron, 0.07, l, 0.07, 0, 0, l / 2, Math.PI / 2); mesh(j, PG().cyl8, hotIron, 0.12, 0.35, 0.12, 0, 0, 0.1, Math.PI / 2); }
        // chains: hung from the left shoulder and from the hump, swinging
        this.chains = [];
        for (const [yw, pt, n] of [[-1.45, 0.75, 7], [-2.85, 1.05, 6], [2.2, 0.85, 5]]) {
          const a = at(yw, pt, 0.15); let p = joint(orn, a.p.x, a.p.y, a.p.z); const links = [];
          for (let k = 0; k < n; k++) { const lj = joint(p, 0, k ? -0.46 : 0, 0); mesh(lj, linkGeo(), iron, 0.3, 0.3, 0.3, 0, -0.22, 0, 0, k % 2 ? Math.PI / 2 : 0, 0); links.push(lj); p = lj; }
          this.chains.push({ links, ph: yw * 3 });
        }
        // the arms: five pieces from a shoulder to a club, each grown out of the one before
        this.arms = ARM_SH.map((s, i) => {
          const sh = joint(orn, s[0], s[1], s[2]); sh.rotation.order = 'YXZ';
          const segs = []; let p = sh;
          for (let k = 0; k < 5; k++) { const j = joint(p, 0, 0, k ? LIMB : 0); mesh(j, limbGeo(k % 2), this.mats.limb, 1, 1, 1, 0, 0, 0, 0, 0, k * 1.7 + i); segs.push(j); p = j; }
          const fist = joint(p, 0, 0, LIMB);
          mesh(fist, fistGeo(), this.mats.limb, 1, 1, 1, 0, 0, 0, 0, 0, i * 2.1);
          // (an iron block set in the club: a mould's corner on one, a pig of iron on the other)
          mesh(fist, PG().box, i ? rust : iron, 0.9, 0.6, 0.7, 0.3 * (i ? -1 : 1), 0.55, 0.9, 0.3, 0.4, 0.2);
          const held = joint(fist, 0, 0.2, 1.0); held.visible = false;
          if (i === 1) { const hg = girder(held, 5.2, rust); hg.rotation.x = -Math.PI / 2; hg.position.set(0, -1.2, 0); }
          return { sh, segs, fist, held, g: 0, rx: 0, ry: 0, cu: 0, tg: { g: 0, rx: 0.4, ry: 0, cu: 0, k: 6 }, side: i ? 1 : -1, prevY: 9 };
        });
        // the slam's crack on the floor, a wave's crests, the slick it moves as under the floor, the girder in flight: all under the root
        this.waves = [0, 1].map(() => { const m = mesh(r, waveGeo(), this.mats.wave, 1, 1, 1); m.visible = false; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; return m; });
        this.slickJ = joint(r, 0, 0, 0); this.slickJ.visible = false;
        { const s = mesh(this.slickJ, PG().sph, this.mats.limb, 3.2, 0.45, 3.2, 0, -0.1, 0); s.castShadow = false; }
        this.flyJ = joint(r, 0, 0, 0); this.flyJ.visible = false;
        { const fg = girder(this.flyJ, 5.2, rust); fg.position.z = -2.6; }
        // where a shot hits
        const B = (x, y, z, rr) => ({ n: body, r: rr, part: 'body', o: V(x, y, z) });
        this.body = this.part({ name: def.name, hitW: [B(0, 2.1, -0.2, 3.0), B(0, 4.2, 0.4, 2.1), B(0, 4.5, 1.3, 1.3), B(-2.5, 2.6, 0.8, 1.6), B(-2.2, 5.0, -0.1, 1.8), B(2.6, 2.3, 0.7, 1.6), B(2.8, 1.4, -1.6, 1.5), B(-0.6, 3.4, -2.2, 1.8), B(0, 0.8, 2.6, 1.6),
          { n: this.arms[0].fist, r: 1.3, part: 'body', o: V(0, 0, 0.8) }, { n: this.arms[1].fist, r: 1.3, part: 'body', o: V(0, 0, 0.8) }], radius: 3.6, height: 6 });
        this.body.dmgMul = () => (this.cooled ? NUM.cooledTake : 1);
        this.heart = this.part({ name: '溶けた芯', hitW: [{ n: hj, r: 1.0, part: 'body' }], radius: 1, height: 1.2 });
        this.heart.dmgMul = () => NUM.heartMul;
        this.body.struck = this.heart.struck = (info) => this.chill(info);
        this.heart.untargetable = true;
        this.cracks = CRACK_AT.map(([yw, pt], i) => {
          const a = at(yw, pt, 0.05), j = joint(orn, a.p.x, a.p.y, a.p.z);
          j.lookAt(a.p.x + a.d.x, a.p.y + a.d.y, a.p.z + a.d.z);
          const g = joint(j); g.visible = false;
          // (a star of glowing slits, the crust's broken lips about it)
          for (let k = 0; k < 6; k++) { const s = mesh(g, PG().box, this.heartM, 0.09, 0.9 + (k % 3) * 0.35, 0.12, 0, 0, 0.05, 0, 0, k * 1.05 + i); s.position.set(Math.cos(k * 1.05 + i) * 0.35, Math.sin(k * 1.05 + i) * 0.35, 0.05); s.castShadow = false; }
          for (let k = 0; k < 4; k++) mesh(g, PG().dode, this.plateMat, 0.32, 0.22, 0.2, Math.cos(k * 1.6) * 0.7, Math.sin(k * 1.6) * 0.7, 0.12, k, k * 0.7, 0);
          const p = this.part({ name: '割れ目', shared: false, hitW: [{ n: j, r: 0.95, part: 'body', o: V(0, 0, 0.35) }], radius: 0.9, height: 1 });
          Object.defineProperty(p, 'hp', { get: () => this.hp, set: (v) => { const d = this.hp - v; this.hp = this.toGate(v); if (d > 0) this.crackHit(c, d); } });
          Object.defineProperty(p, 'maxHp', { get: () => this.maxHp });
          p.dmgMul = () => NUM.crackMul;
          p.struck = (info) => this.chill(info);
          p.untargetable = true;
          const c = { j, g, p, open: false, taken: 0, k: 0 };
          return c;
        });
        // its glow on the hall
        this.light = { pos: V(), color: PAL[0].light, intensity: 26, range: 22, flame: 0.25, emit: false, ph: 0, prio: 5 };
        if (world.lightSources) world.lightSources.push(this.light);
        // the hall's furnace mouths (fieldgen_t3.js furnace: a little zone of melt at each mouth)
        this.mouths = [];
        for (const z of world.lavaZones || []) if (z.decor && z.y === 1 && (z.z1 || 0) < (world.arenaD || world.D)) this.mouths.push(V((z.x0 + z.x1) / 2, 0, (z.z0 + z.z1) / 2));
        // (a hall without furnaces - extra's last field, bossabyss.js - : the melt wells up out of the floor either side of the middle instead)
        if (!this.mouths.length) { const c = world.arenaCenter || V((world.W || 76) / 2, 0, (world.arenaD || world.D || 76) / 2), r = 0.36 * Math.min(world.W || 76, world.arenaD || world.D || 76); this.mouths.push(V(c.x - r, 0, c.z - r * 0.25), V(c.x + r, 0, c.z + r * 0.25)); }
        // its first coming: out of the furnaces (only in a hall: the codex's model stands as it is)
        if (world === G.world && world.isBoss) { this.state = 'intro'; this.introT = 0; this.sink = 1; this.cd = 99; }
        this.setVariant(0);
        this.pose(0, true);
        this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
      }

      // ---------------------------------------------------------------- colours of one of a group
      setVariant(k) {
        k = Math.max(0, Math.min(PAL.length - 1, k | 0)); this.vk = k; this._vkSet = k;
        const p = PAL[k];
        for (const m of [this.mats.body, this.mats.limb, this.mats.wave]) { const u = m.userData.u; u.uGA.value.set(...p.ga); u.uGB.value.set(...p.gb); u.uGK.value = p.gk; }
        for (const m of [this.mats.body, this.mats.limb, this.plateMat]) if (m) m.color.setRGB(p.crust[0], p.crust[1], p.crust[2]);
        this.heartM.emissive.setRGB(p.gb[0], p.gb[1] * 0.85, p.gb[2] * 0.7); this.heartM.color.setRGB(p.gb[0], p.gb[1], p.gb[2]);
        this.hotIronM.emissive.setRGB(p.ga[0], p.ga[1], p.ga[2]);
        this.light.color = p.light;
      }

      // ---------------------------------------------------------------- heat
      rate() { return BS.tempo() * (1 + 0.08 * (this.phase - 1)) * (this.cooled ? 0.78 : 1); }
      // a wind-up is worked out in real seconds, shortened by its speed there; a.t runs at that speed too, so it is turned into a.t's own seconds
      // (else it was shortened twice, and its floor - 0.95 s for a slam - was no floor)
      clk() { return Math.max(1, this.rate()); }
      spend(v) { if (!this.cooled) this.heat = Math.max(0, this.heat - v); }
      chill(info) {
        if (!info || this.dead) return;
        const el = G.Elem && G.Elem.hitEl ? G.Elem.hitEl(info, info.src || 'bullet') : null;
        if ((el === 'water' || el === 'ice') && !this.cooled && G.game.time - (this._chT || 0) > 0.12) { this._chT = G.game.time; this.heat = Math.max(0, this.heat - 0.035); this._chFx = (this._chFx || 0) + 1; }
      }
      setCooled() {
        this.cooled = true; this.coolT = NUM.cooledT[this.phase - 1] || 9; this.heat = 0;
        this.act = null; this.cd = Math.max(this.cd, 1.6);
        for (const a of this.arms) a.tg.g = 0;
        // three splits open, none of them where the last ones were
        const idx = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5).slice(0, 3);
        for (const c of this.cracks) { c.open = false; c.taken = 0; }
        for (const i of idx) this.cracks[i].open = true;
        G.sfx.hiss && G.sfx.hiss(this.pos, 1.6); G.sfx.stoneGrind(this.pos, 1.2);
      }
      crackHit(c, d) {
        if (!c.open || !this.cooled) return;
        c.taken += d;
        if (c.taken < this.maxHp * NUM.crackHp) return;
        c.open = false; c._burst = true;
        G.fx.explosion(c.p.centerRef.clone(), 2.2, 0xff8a30, { decal: false, noRing: true }); G.sfx.shieldBreak && G.sfx.shieldBreak(c.p.centerRef);
        if (!this.cracks.some((q) => q.open)) this.shatter();
      }
      shatter() {
        this.cancelAct();
        this.cooled = false; this.state = 'stagger'; this.stagT = NUM.staggerT; this.heat = 0.25; this.shatK = 1;
        for (const pl of this.plates) pl.out = 2.6;
        G.sfx.explosion(this.pos, 2); G.sfx.monster(this.pos, 'gurgle', 0.55, 1.3); Pl().addShake(0.5);
        G.ui.feed && G.ui.feed('💥 殻が砕けた', 'big');
      }
      reheat() { this.cooled = false; this.heat = 1; for (const c of this.cracks) c.open = false; }
      phaseText() {
        if (this.state === 'stagger') return '💥 芯が露出';
        if (this.cooled) return `⬛ 冷え固まり 被ダメージ-50%　割れ目 ${this.cracks.filter((c) => c.open).length}`;
        return this.phase >= 3 ? '🔥 炉とつながった' : '';
      }

      // ---------------------------------------------------------------- the loop
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const P = Pl(), w = this.world;
        // phases
        const f = this.hp / this.maxHp;
        if (this.state !== 'intro' && this.phase < 3 && f <= NUM.phases[this.phase - 1]) { this.phase++; this.cancelAct(); this.state = 'phase'; this.phT = 0; this.cooled = false; for (const c of this.cracks) c.open = false; }
        if (this.state === 'intro') this.doIntro(dt);
        else if (this.state === 'phase') this.doPhase(dt);
        else if (this.state === 'stagger') {
          this.stagT -= dt; this.shatK = Math.max(0, this.shatK - dt * 0.35);
          if (this.stagT <= 0) { this.state = 'fight'; this.heat = 0.85; this.cd = 1.2; this.recover(1.2); }
        } else {
          const r = this.rate();
          if (!this.cooled) {
            this.heat = Math.max(0, this.heat - dt * 0.012 * (this.phase >= 3 ? 0.6 : 1));
            if (this.phase >= 3) this.heat = Math.min(1, this.heat + dt * 0.006);
            if (this.heat <= 0.08 && !this.act) this.setCooled();
          } else if (!this.act) {
            this.coolT -= dt;
            if (this.coolT <= 0) this.act = { k: 'sink', t: 0, onto: UP.sink, reheat: true };
          }
          for (const k in this.cds) this.cds[k] -= dt * r;
          if (!this.act) {
            this.moveAbout(dt, r);
            this.cd -= dt * r;
            if (this.cd <= 0) this.choose();
          } else {
            const a = this.act; a.t += dt * r; G.fx.teleK = r; // (its warnings fill on its own clock: full as the blow comes)
            let done = false;
            try { done = this['a_' + a.k](a, dt * r, dt); } catch (e) { console.error(e); done = true; } finally { G.fx.teleK = 1; }
            if (done) this.endAct(a);
          }
          if (this.phase >= 3) this.pours(dt);
        }
        // never inside it: a player pressed against the heap is eased out
        if (this.sink < 0.5 && this.flat < 0.5) {
          const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, l = Math.hypot(dx, dz), R = 4.1;
          if (l < R && P.pos.y < 5.5) { const k = l > 0.01 ? (R - l) / l : 0; P.carry(V(dx * k, 0, dz * k)); }
        }
        this.pose(dt);
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw;
        this.updateHits();
        this.bar();
      }
      endAct(a) {
        this.act = null; this.last.unshift(a.k); this.last.length = Math.min(this.last.length, 3);
        this.cd = (this.cooled ? U.rand(1.6, 2.4) : U.rand(1.0, 1.7)) / (1 + 0.12 * (this.phase - 1));
        for (const arm of this.arms) { arm.tg.g = 0; arm.tg.k = 5; arm.held.visible = false; }
        this.jawT = 0; this.bodyTilt = 0;
        if (a.tele) G.fx.endTelegraph(a.tele);
      }
      // an attack cut short (a phase passed, the crust burst): nothing of it is left standing
      cancelAct() {
        const a = this.act; if (a) this.endAct(a); BS.callOff(this);
        this.body.untargetable = false; this.sinkT = 0; this.flatT = 0; this.slickK = 0; this.wr[0] = this.wr[1] = 0; this.squat = 0; this.heave = 0;
        if (!this.flyStuck) this.flyJ.visible = false;
        if (!this.backGir.visible && !(this.regrowT > 0)) this.regrowT = 5;
      }
      // it moves as a heap moves: the melt runs ahead and the rest pours after it, a slow surge rather than steps
      moveAbout(dt, r) {
        const P = Pl(), dh = this.playerDistH();
        const want = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
        this.yaw += U.clamp(U.wrapAngle(want - this.yaw), -1, 1) * Math.min(1, dt * (this.cooled ? 0.9 : 1.6));
        let mv = 0;
        if (dh > (this.cooled ? 8 : 11)) mv = 1;
        else if (dh < 5.5 && !this.cooled) mv = -0.5;
        this.moveK = U.damp(this.moveK, mv, 2.5, dt);
        if (Math.abs(this.moveK) > 0.02) {
          this.mvT += dt * (1.2 + Math.abs(this.moveK));
          const surge = 0.65 + 0.35 * Math.sin(this.mvT * 2.4);
          const sp = (this.cooled ? 1.1 : 2.5 + 0.3 * this.phase) * this.moveK * surge * Math.min(1.25, r);
          const l = dh || 1;
          this.groundMove((P.pos.x - this.pos.x) / l, (P.pos.z - this.pos.z) / l, sp, dt, 4.0);
        }
      }
      choose() {
        const P = Pl(), dh = this.playerDistH(), ph = this.phase, cool = this.cooled;
        const big = BS.bigFree ? BS.bigFree(this) : true;
        const c = [];
        const s = BS.standY(), hi = s > 1.6; // (up on something: only what gets up there, the throws from nearer too)
        const add = (k, wgt, ok) => { if (!ok || (this.cds[k] || 0) > 0 || (s > 0.5 && UP[k] < s + 0.3)) return; if (this.last[0] === k) wgt *= 0.15; else if (this.last[1] === k) wgt *= 0.5; c.push([k, wgt]); };
        add('swipe', 3, dh < 10.5);
        if (big) {
          add('slam', 3, dh < 12.8);
          add('throw', cool ? 3 : 1.2, (dh > 7 || hi) && (cool || ph >= 2));
          if (!cool) {
            add('spit', 2.2, dh > 6 || hi);
            add('river', 2, true);
            add('wave', 1.6, dh < 26);
            add('sink', 1.4, ph >= 2 && dh > 9);
            add('geyser', 2, ph >= 3);
          }
        }
        if (!c.length) { this.cd = 0.4; return; }
        const k = U.weighted(c, (q) => q[1])[0];
        this.act = { k, t: 0, onto: UP[k] };
        this.cds[k] = { slam: 2, swipe: 2.5, spit: 5, river: 7, wave: 9, throw: 6, sink: 13, geyser: 9 }[k] || 3;
      }

      // ---------------------------------------------------------------- attacks
      // (each runs with a.t on its own clock, dt likewise; returns true when it is over)
      armSet(i, g, rx, ry, cu, k) { const t = this.arms[i].tg; t.g = g; t.rx = rx; t.ry = ry; t.cu = cu; t.k = k || 8; }
      armSnap(i) { const a = this.arms[i], t = a.tg; a.g = t.g; a.rx = t.rx; a.ry = t.ry; a.cu = t.cu; }
      // the shoulder's place and the arm's way out on the floor, in the world
      shoulderW(i) { const s = ARM_SH[i], c = Math.cos(this.yaw), sn = Math.sin(this.yaw); return V(this.pos.x + s[0] * c + s[2] * sn, s[1], this.pos.z - s[0] * sn + s[2] * c); }
      // 1) an arm drawn up out of the heap, raised high, brought down along the floor: step out of its lane
      a_slam(a, dt) {
        const P = Pl();
        if (!a.init) {
          a.init = true;
          const ang = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), rel = U.wrapAngle(ang - this.yaw);
          a.i = rel > 0 ? 1 : 0; a.wind = BS.slow(Math.max(0.95, 1.25 / Math.max(1, this.rate() * 0.9))) * (this.cooled ? 1.2 : 1) * this.clk();
          this.armSet(a.i, 1, -1.55, a.i ? -0.35 : 0.35, 0.1, 5);
          G.sfx.monster(this.pos, 'slosh', 0.7, 1); G.sfx.attackWind(this.pos, true);
        }
        const i = a.i, arm = this.arms[i];
        if (a.t < a.wind) {
          this.face(Pl().pos, dt, 2.4);
          this.bodyTilt = -0.12 * seg(a.t, 0, a.wind);
          if (a.t > a.wind * 0.45 && !a.lane) {
            const sw = this.shoulderW(i), dir = V(P.pos.x - sw.x, 0, P.pos.z - sw.z); const l = dir.length() || 1; dir.divideScalar(l);
            a.o = V(sw.x, 0, sw.z).addScaledVector(dir, 1.5); a.dir = dir; a.len = 11.2;
            a.lane = G.fx.teleLine(a.o, a.o.clone().addScaledVector(dir, a.len), 3.4, a.wind * 0.55, 0xff6a20); a.ly = this.floorOf(); // (ly: what the arm comes down on)
            const ry = Math.atan2(dir.x, dir.z) - this.yaw; this.armSet(i, 1, -1.75, U.wrapAngle(ry), 0.2, 6);
          }
          return false;
        }
        if (!a.hit) {
          const k = c01((a.t - a.wind) / 0.2);
          arm.tg.rx = lerp(-1.75, 0.24 - a.ly / 11, k); arm.tg.cu = lerp(0.2, 0.02, k); arm.tg.k = 40;
          this.bodyTilt = 0.18 * k;
          if (k >= 1) {
            a.hit = true;
            this.each(a, 0, {}, () => { const rel = P.pos.clone().sub(a.o), along = rel.x * a.dir.x + rel.z * a.dir.z, across = Math.abs(rel.x * a.dir.z - rel.z * a.dir.x);
            if (along > -0.6 && along < a.len && across < 1.7 && this.over() < 2.2) { this.hurtPlayer(NUM.dmg.slam, 'melee', a.o.clone().addScaledVector(a.dir, along)); P.vel.y = Math.max(P.vel.y, 5); P.vel.x += a.dir.x * 6; P.vel.z += a.dir.z * 6; } });
            const tip = a.o.clone().addScaledVector(a.dir, a.len - 1);
            if (this.phase >= 2) G.combat.zone(tip, 1.9, 3.5, 'fbmelt', NUM.dps.spitPool * this.dmgScale, { enemy: true, elem: 'fire', flat: true });
            this.spend(0.05);
          }
          return false;
        }
        // (it lies along the floor a moment: the club is open to shots)
        return a.t > a.wind + 0.2 + 0.85;
      }
      // 2) an arm swept low round the front, at the height of your shins: jump it
      a_swipe(a, dt) {
        const P = Pl();
        if (!a.init) {
          a.init = true;
          const rel = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw);
          a.i = rel > 0 ? 0 : 1; a.s = a.i ? -1 : 1; // (the left arm sweeps left to right)
          a.wind = BS.slow(Math.max(0.8, 1.0 / this.rate())) * (this.cooled ? 1.15 : 1) * this.clk();
          a.a0 = -a.s * 2.0; a.a1 = a.s * 1.7;
          this.armSet(a.i, 1, 0.3, a.a0, 0.02, 5);
          a.tele = G.fx.telegraph(this.pos.clone().setY(0), 14, a.wind, 0xff8a30, [this.yaw, 2.35]);
          G.sfx.attackWind(this.pos, true);
        }
        const arm = this.arms[a.i], fy = this.swingY(a, a.wind); // (fy: the floor it goes over, theirs)
        arm.tg.rx = 0.3 - fy / 11;
        if (a.t < a.wind) { this.bodyTilt = -0.05; this.twist = -a.s * 0.25 * seg(a.t, 0, a.wind); return false; }
        const D = 0.55, k = c01((a.t - a.wind) / D), ang = lerp(a.a0, a.a1, sm(k));
        arm.tg.ry = ang; arm.tg.k = 50; this.twist = a.s * 0.3 * (k * 2 - 1);
        if (!a.sw) { a.sw = true; G.sfx.whoosh(0.6, 1.2); }
        // the arm itself passing you
        if (k > 0 && a.t < a.wind + D + 0.1) {
          const g = this.shoulderW(a.i), tp = arm.fist.localToWorld(V(0, 0, 0.8));
          this.each(a, 0, { hit: false, _sw: null }, () => {
            if (a.hit || !this.swung(a, g, tp, 2)) return;
            a.hit = true;
            if (this.swept(a, 0.7)) { this.hurtPlayer(NUM.dmg.sweep, 'melee', P.pos.clone()); P.vel.x += Math.cos(this.yaw) * a.s * 9; P.vel.z -= Math.sin(this.yaw) * a.s * 9; P.vel.y = Math.max(P.vel.y, 4); }
          });
        }
        if (k >= 1 && !a.done) { a.done = true; this.spend(0.04); }
        return a.t > a.wind + D + 0.45;
      }
      // 3) the jaw opens on the heart; iron is spat up and comes down where you stand, and lies there in pools: keep away
      a_spit(a) {
        const P = Pl();
        if (!a.init) { a.init = true; a.n = this.phase >= 2 ? 3 : 1; a.wind = BS.slow(0.85 / Math.max(1, this.rate() * 0.85)) * this.clk(); a.i = 0; G.sfx.monster(this.pos, 'gurgle', 0.8, 1.1); }
        this.jawT = 1;
        if (a.t < a.wind) { this.bodyTilt = -0.16 * seg(a.t, 0, a.wind); return false; }
        const gap = 0.42;
        while (a.i < a.n && a.t >= a.wind + a.i * gap) {
          const from = this.heart.centerRef.clone().add(V(Math.sin(this.yaw) * 1.2, 0.4, Math.cos(this.yaw) * 1.2));
          const lead = a.i ? V(P.vel.x, 0, P.vel.z).multiplyScalar(0.6) : V();
          const to = P.pos.clone().setY(0).add(lead).add(a.i ? V(U.rand(-3, 3), 0, U.rand(-3, 3)) : V());
          { const w = this.world; to.x = U.clamp(to.x, 3, w.W - 3); to.z = U.clamp(to.z, 3, (w.arenaD || w.D) - 3); to.y = this.landY(to); }
          const T = 1.05 + a.i * 0.08, g = 16, vel = to.clone().sub(from).divideScalar(T); vel.y += 0.5 * g * T;
          BS.loose(this.mark(to, 2.5, T * (G.fx.teleK || 1), 0xff6a20)); // (a shot flies in real seconds)
          const me = this;
          G.combat.spawnProjectile({ kind: 'bigfire', pos: from, vel, grav: g, owner: 'enemy', dmg: NUM.dmg.spit * this.dmgScale, radius: 0.6, explode: 2.5, attacker: this.body, life: 4, elem: 'fire',
            onEnd(p) { if (me.dead) return; const [c, r] = BS.poolAt(p.pos, 2.4); G.combat.zone(c, r, 6, 'fbmelt', NUM.dps.spitPool * me.dmgScale, { enemy: true, elem: 'fire', flat: true }); } });
          this.bodyTilt = 0.14; this.spitK = 1;
          a.i++; this.spend(0.04);
        }
        if (this.spitK) this.spitK = Math.max(0, this.spitK - 0.08);
        return a.t > a.wind + (a.n - 1) * gap + 1.3;
      }
      // 4) it settles and lets the melt run out along the floor in lanes, the middle one at you: stand between them; they burn till they set
      a_river(a) {
        const P = Pl();
        if (!a.init) {
          a.init = true; a.wind = BS.slow(Math.max(0.95, 1.1 / this.rate())) * this.clk();
          const n = this.phase >= 2 ? 5 : 3, base = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), spr = this.phase >= 2 ? 0.42 : 0.55;
          a.lanes = [];
          for (let i = 0; i < n; i++) {
            const ang = base + (i - (n - 1) / 2) * spr, d = V(Math.sin(ang), 0, Math.cos(ang)), o = this.pos.clone().setY(0).addScaledVector(d, 4.2);
            const len = this.clampLen(o, d, 26);
            a.lanes.push({ o, d, len, s: 0 });
            G.fx.teleLine(o, o.clone().addScaledVector(d, len), 2.6, a.wind, 0xff5a20);
          }
          G.sfx.monster(this.pos, 'slosh', 0.6, 1.2); G.sfx.rumble(0.8, 0.6);
        }
        this.squat = seg(a.t, 0, a.wind * 0.7) * (1 - seg(a.t, a.wind + 1.6, a.wind + 2.4));
        if (a.t < a.wind) return false;
        const run = (a.t - a.wind) * 13, STEP = 2.0, dur = this.phase >= 3 ? 6.5 : 5.5;
        for (const L of a.lanes) {
          while (L.s * STEP <= Math.min(run, L.len)) {
            const p = L.o.clone().addScaledVector(L.d, L.s * STEP);
            G.combat.zone(p, 1.35, dur - L.s * 0.08, 'fbmelt', NUM.dps.river * this.dmgScale, { enemy: true, elem: 'fire', flat: true });
            L.s++;
          }
        }
        if (!a.sp) { a.sp = true; this.spend(0.15); G.sfx.lava && G.sfx.lava(this.pos); }
        return a.t > a.wind + 26 / 13 + 0.4;
      }
      // the length of a lane from o along d inside the hall
      clampLen(o, d, len) {
        const w = this.world, x0 = 2, x1 = w.W - 2, z0 = 2, z1 = (w.arenaD || w.D) - 2; let l = len;
        if (d.x > 1e-4) l = Math.min(l, (x1 - o.x) / d.x); else if (d.x < -1e-4) l = Math.min(l, (x0 - o.x) / d.x);
        if (d.z > 1e-4) l = Math.min(l, (z1 - o.z) / d.z); else if (d.z < -1e-4) l = Math.min(l, (z0 - o.z) / d.z);
        return Math.max(2, l);
      }
      // 5) it flattens into a sheet and throws itself out across the hall as a ring: jump the crest (two in the later phases)
      a_wave(a) {
        const P = Pl();
        if (!a.init) {
          a.init = true; a.wind = BS.slow(Math.max(0.95, 1.15 / this.rate())) * this.clk(); a.n = this.phase >= 2 ? 2 : 1; a.gap = 1.7; a.on = [{}, {}]; a.o = this.pos.clone().setY(0);
          a.tele = G.fx.telegraph(a.o, 6.5, a.wind, 0xff7a30); G.sfx.monster(this.pos, 'gurgle', 0.6, 1.2);
        }
        this.flatT = seg(a.t, 0, a.wind);
        const SPEED = 11.5, R0 = 4.5, RMAX = 34;
        let live = false;
        for (let i = 0; i < a.n; i++) {
          const t0 = a.wind + i * a.gap; if (a.t < t0) { live = true; continue; }
          const r = R0 + (a.t - t0) * SPEED;
          if (r > RMAX) { this.wr[i] = 0; continue; }
          live = true; this.wr[i] = r; this.runs(a.on[i], a.o, r, SPEED * (G.fx.teleK || 1), RMAX, 0xff8a40, undefined, 1.0);
          const w = a.on[i]; this.area(() => { if (!w.hit && Math.abs(hd(P.pos, a.o) - r) < 1.0 && this.over() < 0.5) { w.hit = true; this.hurtPlayer(NUM.dmg.wave, 'aoe', P.pos.clone().setY(0), 'fire'); P.vel.y = Math.max(P.vel.y, 6); const d = P.pos.clone().sub(a.o).setY(0).normalize(); P.vel.addScaledVector(d, 7); } }, w, 0, { hit: false }, 0.5);
        }
        if (!a.sp && a.t >= a.wind) { a.sp = true; this.spend(0.2); }
        if (!live || a.t > a.wind + (a.n - 1) * a.gap + 1.2) this.flatT = 1 - seg(a.t, a.wind + (a.n - 1) * a.gap + 0.6, a.wind + (a.n - 1) * a.gap + 1.8);
        if (!live && this.flatT <= 0.01) { this.wr[0] = this.wr[1] = 0; return true; }
        return false;
      }
      // 6) a girder pulled out of its back and hurled: get out of the circle where it comes down
      a_throw(a, dt) {
        const P = Pl();
        if (!a.init) {
          a.init = true; a.wind = BS.slow(Math.max(1.0, 1.2 / this.rate())) * (this.cooled ? 1.1 : 1) * this.clk();
          this.armSet(1, 1, -2.7, 0.6, -0.25, 5);
          G.sfx.stoneGrind(this.pos, 0.8);
        }
        const arm = this.arms[1];
        if (a.t < a.wind) {
          this.face(P.pos, dt, 2);
          if (a.t > a.wind * 0.35 && this.backGir.visible) { this.backGir.visible = false; arm.held.visible = true; G.sfx.clang && G.sfx.clang(this.pos); }
          this.bodyTilt = -0.15 * seg(a.t, 0, a.wind);
          return false;
        }
        if (!a.rel) {
          const k = c01((a.t - a.wind) / 0.25);
          arm.tg.rx = lerp(-2.7, -0.9, k); arm.tg.ry = lerp(0.6, -0.1, k); arm.tg.k = 40; this.bodyTilt = 0.15 * k;
          if (k < 1) return false;
          a.rel = true; arm.held.visible = false; G.sfx.whoosh(0.7, 0.9);
          const from = arm.fist.getWorldPosition(V()), lead = V(P.vel.x, 0, P.vel.z).multiplyScalar(0.5), to = P.pos.clone().setY(0).add(lead);
          { const w = this.world; to.x = U.clamp(to.x, 3, w.W - 3); to.z = U.clamp(to.z, 3, (w.arenaD || w.D) - 3); to.y = this.landY(to); }
          a.T = Math.max(1.15, this.rate()); a.g = 18 * (1.15 / a.T) * (1.15 / a.T); a.from = from; // (a whole second in the air, however fast it has grown; the same arc)
          a.to = to; a.vel = to.clone().sub(from).divideScalar(a.T); a.vel.y += 0.5 * a.g * a.T; a.ft = 0;
          a.tele = this.mark(to, 3.4, a.T, 0xff6a20);
          this.flyJ.visible = true;
        }
        if (!a.land) {
          a.ft = Math.min(a.T, a.t - a.wind - 0.25);
          const p = a.from.clone().addScaledVector(a.vel, a.ft); p.y -= 0.5 * a.g * a.ft * a.ft;
          this.flyAt(p, a.vel.clone().setY(a.vel.y - a.g * a.ft), a.ft * 9);
          const S = a.S || (a.S = {});
          if (a.ft < a.T && a.vel.y < a.g * a.ft) this.downOn(S, V(p.x, a.to.y, p.z), 1.6, p.y - 0.6, { up: 3.8, arc: true }, () => this.hurtPlayer(NUM.dmg.throw, 'aoe', a.to.clone(), 'fire')); // (and whoever it comes down by)
          if (a.ft >= a.T) {
            a.land = true; a.landT = a.t;
            G.combat.explode(a.to.clone().setY(a.to.y + 0.3), 3.4, NUM.dmg.throw * this.dmgScale, { enemy: true, spare: () => !!S.air, attacker: this.body, elem: 'fire', color: 0xff8a40 });
            this.flyAt(a.to.clone().setY(a.to.y + 1.4), V(a.vel.x * 0.2, -10, a.vel.z * 0.2), 0, true);
          }
          return false;
        }
        // (it stands in the floor a while, then sinks back into the melt; the one on its back grows again)
        if (a.t - a.landT > 0.3 && !a.regrow) { a.regrow = true; this.regrowT = 6; }
        return a.t - a.landT > 0.5;
      }
      // the girder in flight, by its place in the world (it hangs under the root, so the root's turn is taken off)
      flyAt(p, v, spin, stuck) {
        const r = this.root; r.updateMatrixWorld(true);
        const lp = r.worldToLocal(p.clone()); this.flyJ.position.copy(lp);
        const d = v.clone().normalize(), yawW = Math.atan2(d.x, d.z) - this.yaw, pit = Math.asin(U.clamp(d.y, -1, 1));
        this.flyJ.rotation.set(-pit, yawW, stuck ? 0 : spin, 'YXZ');
        if (stuck) this.flyStuck = { t: 4.5, p: p.clone() };
      }
      // 7) it sinks into the floor and runs under it toward you as a bright slick; where it stops it wells up: get out of the circle
      a_sink(a, dt) {
        const P = Pl();
        if (!a.init) { a.init = true; a.down = BS.slow(0.8); a.run = a.reheat ? 0.9 : 1.2; a.warn = Math.max(1.0, 0.92 * this.rate()); G.sfx.monster(this.pos, 'slosh', 0.5, 1.2); this.body.untargetable = false; }
        if (a.t < a.down) { this.sinkT = seg(a.t, 0, a.down); return false; }
        // (under the floor until it wells up again: no more once it is up, or its body would stay out of reach for good)
        if (!a.up) { this.sinkT = 1; this.slickK = 1; this.body.untargetable = true; }
        if (a.t < a.down + a.run) {
          const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, l = Math.hypot(dx, dz);
          if (l > 0.5) { const st = Math.min(l, 9.5 * dt); this.pos.x += dx / l * st; this.pos.z += dz / l * st; }
          const w = this.world; this.pos.x = U.clamp(this.pos.x, 5, w.W - 5); this.pos.z = U.clamp(this.pos.z, 5, (w.arenaD || w.D) - 5);
          return false;
        }
        if (!a.tele) { a.at = this.pos.clone().setY(0); a.tele = G.fx.telegraph(a.at, 4.8, a.warn, 0xff6a20); G.sfx.rumble(1, 0.7); }
        if (a.t < a.down + a.run + a.warn) return false;
        if (!a.up) {
          a.up = true; this.slickK = 0; this.body.untargetable = false;
          // (from the height of the floor they stand on, one the melt gets to: from the hall's, one on low cover was out of the blast's sight, though the melt closed over them)
          G.combat.explode(a.at.clone().setY(this.floorOf(UP.sink) + 0.5), 4.8, NUM.dmg.erupt * this.dmgScale, { enemy: true, attacker: this.body, elem: 'fire', color: 0xff9a40 });
          if (hd(P.pos, a.at) < 5.2 && P.pos.y < 5.2) P.vel.y = Math.max(P.vel.y, 7.5);
          G.combat.zone(a.at.clone(), 3.6, 5, 'fbmelt', NUM.dps.erupt * this.dmgScale, { enemy: true, elem: 'fire', flat: true });
          if (a.reheat) this.reheat(); else this.heat = Math.min(1, this.heat + 0.35);
          G.sfx.monster(this.pos, 'roar', 0.5, 1.2);
        }
        this.sinkT = 1 - seg(a.t, a.down + a.run + a.warn, a.down + a.run + a.warn + 0.45);
        return a.t > a.down + a.run + a.warn + 1.0;
      }
      // 8) (fed by the furnaces) it heaves and the floor spits melt up after you, one burst after another: keep moving
      a_geyser(a) {
        const P = Pl();
        if (!a.init) { a.init = true; a.n = 7; a.i = 0; a.gap = 0.42; a.fuse = Math.max(0.9, 0.8 * this.rate()); a.list = []; G.sfx.monster(this.pos, 'roar', 0.6, 1.1); }
        this.heave = seg(a.t, 0, 0.5) * (1 - seg(a.t, a.n * a.gap + a.fuse - 0.3, a.n * a.gap + a.fuse + 0.4));
        while (a.i < a.n && a.t >= 0.5 + a.i * a.gap) {
          const lead = V(P.vel.x, 0, P.vel.z).multiplyScalar(0.35), at = P.pos.clone().setY(0).add(lead); at.y = this.landY(at);
          a.list.push({ at, t: a.t + a.fuse, done: false }); this.mark(at, 2.3, a.fuse, 0xff6a20); a.i++;
        }
        for (const g of a.list) if (!g.done && a.t >= g.t) {
          g.done = true;
          G.combat.explode(g.at.clone().setY(g.at.y + 0.4), 2.3, NUM.dmg.geyser * this.dmgScale, { enemy: true, attacker: this.body, elem: 'fire', color: 0xffa040 });
          { const [c, r] = BS.poolAt(g.at, 1.6); G.combat.zone(c, r, 2.5, 'fbmelt', NUM.dps.spitPool * this.dmgScale, { enemy: true, elem: 'fire', flat: true }); }
          if (hd(P.pos, g.at) < 2.5 && this.felt(g.at, 2.3, 2.5)) P.vel.y = Math.max(P.vel.y, 6);
        }
        if (!a.sp) { a.sp = true; this.spend(0.12); }
        return a.i >= a.n && a.list.every((g) => g.done) && a.t > a.n * a.gap + 1.4;
      }
      // (from 30%) the furnaces pour into the hall now and then: a lane of melt from each mouth toward the heap
      pours(dt) {
        this.pourT -= dt; if (this.pourT > 0 || !this.mouths.length) return;
        this.pourT = U.rand(12, 15);
        for (const m of this.mouths) {
          const d = V(this.pos.x - m.x, 0, this.pos.z - m.z); const l = d.length() || 1; d.divideScalar(l);
          const o = m.clone().addScaledVector(d, 1.2), len = Math.min(l - 4, 28);
          if (len < 4) continue;
          BS.quiet(() => BS.loose(G.fx.teleLine(o, o.clone().addScaledVector(d, len), 2.4, 1.3, 0xff5a20))); // (it runs on the hall's floor, whatever move it is in)
          (this.pq = this.pq || []).push({ o, d, len, s: 0, t: -1.3 });
        }
      }
      putAway() { this.pq = null; }
      tickPours(dt) {
        if (!this.pq) return;
        for (let i = this.pq.length - 1; i >= 0; i--) {
          const q = this.pq[i]; q.t += dt; if (q.t < 0) continue;
          while (q.s * 2.0 <= Math.min(q.t * 10, q.len)) { G.combat.zone(q.o.clone().addScaledVector(q.d, q.s * 2.0), 1.3, 6, 'fbmelt', NUM.dps.pour * this.dmgScale, { enemy: true, elem: 'fire', flat: true }); q.s++; }
          if (q.s * 2.0 > q.len) this.pq.splice(i, 1);
        }
      }

      // ---------------------------------------------------------------- set pieces
      // it comes out of the furnaces: melt runs from their mouths to its place and it heaves up out of the pool
      doIntro(dt) {
        this.introT += dt; const T = 4.4, k = this.introT / T;
        this.introK = k;
        this.sinkT = 1 - seg(k, 0.42, 0.92);
        this.body.untargetable = k < 0.5; this.heart.untargetable = true;
        this.face(Pl().pos, dt, 1.2);
        if (k >= 1) { this.state = 'fight'; this.introK = 0; this.cd = 1.4; this.body.untargetable = false; }
      }
      // a phase passed: it heaves up, boils over (melt bursts round it), and comes on hotter
      doPhase(dt) {
        this.phT += dt; const T = 2.4;
        this.heave = seg(this.phT, 0, 0.6) * (1 - seg(this.phT, T - 0.6, T));
        this.heat = Math.min(1, this.heat + dt * 0.8);
        if (!this._phSaid) { this._phSaid = true; G.sfx.monster(this.pos, 'roar', 0.45, 1.4); Pl().addShake(0.6); }
        if (this.phT > 0.6 && !this._phBurst) {
          this._phBurst = true;
          for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + this.t, p = this.pos.clone().setY(0).add(V(Math.sin(a) * 7, 0, Math.cos(a) * 7)); G.combat.zone(p, 1.8, 4, 'fbmelt', NUM.dps.spitPool * this.dmgScale, { enemy: true, elem: 'fire', flat: true }); }
          if (this.phase >= 3) { this.pourT = 2.5; G.ui.feed && G.ui.feed('🔥 炉の溶鉄が流れ込む', 'big'); }
        }
        if (this.phT >= T) { this.state = 'fight'; this._phSaid = false; this._phBurst = false; this.heat = 1; this.cd = 0.8; }
      }

      // ---------------------------------------------------------------- the pose (every frame; the host's, a guest's copy is posed from it)
      pose(dt, snap) {
        const t = this.t, d = snap ? 1 : 1 - Math.exp(-dt * 6);
        // what the shader reads, carried by the empty nodes
        const flatTo = this.flatT || 0, sinkTo = this.sinkT || 0;
        this.flat = snap ? flatTo : lerp(this.flat, flatTo, 1 - Math.exp(-dt * 10));
        this.sink = snap ? sinkTo : lerp(this.sink, sinkTo, 1 - Math.exp(-dt * 12));
        this.cool = snap ? (this.cooled ? 1 : 0) : U.damp(this.cool, this.cooled ? 1 : 0, 3, dt);
        this.jaw = U.damp(this.jaw, this.jawT || (this.state === 'stagger' ? 1 : 0), 7, dt || 1);
        this.shat = this.state === 'stagger' ? Math.max(this.shatK || 0, 0.25) : U.damp(this.shat, 0, 2, dt || 1);
        if (this.state !== 'stagger') this.shatK = 0;
        const mv = this.moveK || 0;
        this.lean.set(U.damp(this.lean.x, Math.sin(this.mvT * 2.4) * 0.25 * Math.abs(mv) + 0.35 * mv, 3, dt || 1), 0);
        this.sn[0].position.set(this.heat, this.flat, this.sink);
        this.sn[1].position.set(this.jaw, this.wr[0], this.wr[1]);
        this.sn[2].position.set(this.cool, this.shat, this.introK > 0 ? Math.min(0.99, this.introK) : 0);
        this.sn[3].position.set(this.vk, this.slickK ? 1 : 0, 0);
        // the heap breathes, heaves, leans into its moves
        const bj = this.bodyJ, heave = this.heave || 0, sq = this.squat || 0;
        const br = 1 + (Math.sin(t * 0.8) * 0.026 + Math.sin(t * 1.9) * 0.008) * (1 - this.cool * 0.7) + heave * 0.08 - sq * 0.05;
        bj.scale.setScalar(br);
        bj.rotation.x = U.damp(bj.rotation.x, (this.bodyTilt || 0) + (this.state === 'stagger' ? 0.22 : 0) + this.lean.x * 0.15, 6, dt || 1);
        bj.rotation.z = U.damp(bj.rotation.z, Math.sin(t * 0.7) * 0.03 + (this.twist || 0) * 0.3, 4, dt || 1);
        bj.rotation.y = U.damp(bj.rotation.y, (this.twist || 0), 6, dt || 1);
        bj.position.y = U.damp(bj.position.y, (this.state === 'stagger' ? -0.5 : 0) + heave * 0.5 - sq * 0.4, 5, dt || 1);
        if (!this.act || (this.act.k !== 'swipe')) this.twist = U.damp(this.twist || 0, 0, 4, dt || 1);
        // what rides on it sinks and flattens with it
        this.orn.position.y = -this.flat * 3.4 - this.sink * (H + 1.2);
        this.orn.visible = this.sink < 0.92;
        // the plates drift over the heap; set hard they close up and grow over it; burst, they are thrown off and fall back
        for (let i = 0; i < this.plates.length; i++) {
          const pl = this.plates[i];
          pl.yaw += pl.w * (dt || 0) * (this.cooled ? 0.15 : 1);
          pl.pit = pl.pit0 + Math.sin(t * 0.23 + i * 1.7) * 0.18;
          pl.out = Math.max(0, pl.out - (dt || 0) * 1.6);
          const r = surfR(pl.yaw, pl.pit + 0.0) + 0.04 - (1 - this.cool) * 0.12 + pl.out;
          pl.pv.rotation.set(-pl.pit, pl.yaw, 0);
          pl.pm.position.z = r;
          pl.pm.scale.setScalar(lerp(0.85, 1.4, this.cool) * (1 + 0.04 * Math.sin(t * 0.8 + i)));
        }
        // the chains swing with its heaving
        for (const c of this.chains) c.links.forEach((l, k) => { l.rotation.z = Math.sin(t * 1.3 + c.ph + k * 0.5) * (0.12 + this.lean.x * 0.2); l.rotation.x = Math.sin(t * 0.9 + c.ph * 1.3 + k * 0.4) * 0.15 + (this.bodyTilt || 0) * 0.5; });
        // the jaw, the heart
        this.jawJ.rotation.x = lerp(-0.42, 0.62, Math.max(this.jaw, (0.16 + 0.08 * Math.sin(t * 0.8)) * (1 - this.cool))) + Math.sin(t * 2.1) * 0.03;
        this.heartJ.scale.setScalar(1 + Math.sin(t * 3.2) * 0.06 + (this.spitK || 0) * 0.2);
        this.heartShell.visible = this.shat < 0.3;
        this.heart.untargetable = !(this.jaw > 0.5 || this.state === 'stagger') || this.sink > 0.3;
        // the splits
        for (const c of this.cracks) {
          c.k = U.damp(c.k, c.open ? 1 : 0, 6, dt || 1); c.g.visible = c.k > 0.04; c.g.scale.setScalar(Math.max(0.05, c.k));
          c.p.untargetable = !c.open || this.sink > 0.3;
        }
        // the arms
        for (let i = 0; i < 2; i++) {
          const a = this.arms[i], tg = a.tg, k = snap ? 1 : 1 - Math.exp(-(dt || 0) * tg.k);
          // (no blow to give: the arms stay half drawn out, two stumps of melt propping it on the floor, rocking as it breathes)
          const rest = tg.g === 0 && !this.dead && this.state !== 'intro' && this.sink < 0.3 && this.flat < 0.3;
          if (rest) {
            const sw = Math.sin(t * 0.9 + i * 2.1), side = Math.sign(ARM_SH[i][0]) || 1;
            a.g = lerp(a.g, (i ? 0.56 : 0.66) + 0.04 * sw - this.cool * 0.06, k); a.rx = lerp(a.rx, (i ? 0.5 : 0.62) + 0.07 * sw + (this.lean.x || 0) * 0.3, k);
            a.ry = lerp(a.ry, side * ((i ? 1.15 : 0.9) + 0.07 * Math.sin(t * 0.6 + i)), k); a.cu = lerp(a.cu, 0.17, k);
          } else {
            a.g = lerp(a.g, tg.g, k); a.rx = lerp(a.rx, tg.rx, k); a.ry = lerp(a.ry, tg.ry, k); a.cu = lerp(a.cu, tg.cu, k);
            if (tg.g === 0 && a.g < 0.2) { a.rx = lerp(a.rx, 0.4, k); }
          }
          a.sh.rotation.set(a.rx, a.ry, 0);
          a.segs.forEach((s, j) => { const sc = U.clamp(a.g * 6 - j, 0.05, 1); s.scale.setScalar(sc); s.visible = sc > 0.07; s.rotation.x = a.cu + Math.sin(t * 2 + j + i) * 0.04 * a.g; s.rotation.y = Math.sin(t * 1.4 + j * 0.8) * 0.05 * a.g; });
          a.fist.visible = a.g > 0.75;
        }
        // the girder on its back grows again
        if (this.regrowT > 0) { this.regrowT -= dt || 0; if (this.regrowT <= 0) this.backGir.visible = true; }
        // a thrown girder stands in the floor a while, then sinks
        if (this.flyStuck) {
          const s = this.flyStuck; s.t -= dt || 0;
          if (s.t < 1.5) this.flyJ.position.y -= (dt || 0) * 1.6;
          if (s.t <= 0) { this.flyStuck = null; this.flyJ.visible = false; }
        }
        if (this.act && this.act.k !== 'throw' && !this.flyStuck) this.flyJ.visible = false;
        // the waves' crests, the slick under the floor
        this.slickJ.visible = !!this.slickK;
        this.slickJ.scale.setScalar(1 + Math.sin(t * 6) * 0.06);
        this.tickPours(dt || 0);
        this.jawT = this.act && this.act.k === 'spit' ? this.jawT : 0;
        if (!this.act) { this.flatT = Math.max(0, (this.flatT || 0) - (dt || 0) * 2); if (this.state === 'fight') { this.sinkT = 0; this.body.untargetable = false; } this.heave = this.state === 'phase' ? this.heave : 0; this.squat = 0; this.bodyTilt = 0; this.slickK = 0; }
      }

      // ---------------------------------------------------------------- what is only seen (every screen, from the nodes)
      fxTick() {
        const now = performance.now(); if (this._fxN && now - this._fxN < 4) return;
        const dt = this._fxN ? Math.min(0.1, (now - this._fxN) / 1000) : 0; this._fxN = now;
        const w = G.world; if (!w || this.root.parent !== G.scene) return;
        const s0 = this.sn[0].position, s1 = this.sn[1].position, s2 = this.sn[2].position, s3 = this.sn[3].position;
        const heat = c01(s0.x), flat = c01(s0.y), sink = c01(s0.z), jaw = c01(s1.x), cool = c01(s2.x), shat = c01(s2.y), intro = c01(s2.z);
        const vk = Math.max(0, Math.min(2, Math.round(s3.x))), slick = s3.y > 0.5;
        if (this._vkSet !== vk) this.setVariant(vk);
        const T = (now / 1000) % 1000, dead = this.dead ? c01((this.deathT || 0) / 2.2) : 0;
        for (const m of [this.mats.body, this.mats.limb]) {
          const u = m.userData.u; u.uT.value = T; u.uHeat.value = Math.max(0.05, heat) * (1 - cool * 0.85) * (1 - dead); u.uShat.value = shat; u.uDead.value = dead;
          u.uWob.value = (0.05 + 0.13 * heat) * (1 - cool * 0.8) * (1 - dead);
        }
        { const u = this.mats.body.userData.u; u.uFlat.value = flat; u.uSink.value = sink; u.uLean.value.set(0, this.lean ? this.lean.x * 0.9 : 0);
          const ab = (i, v) => { const a = this.arms[i], s = ARM_SH[i]; v.set(s[0], s[1], s[2] + 0.3, a.sh.children.length && a.segs[0].scale.x > 0.07 ? 0.55 * c01(a.segs[0].scale.x) : 0); };
          ab(0, u.uB0.value); ab(1, u.uB1.value); }
        { const u = this.mats.wave.userData.u; u.uT.value = T; u.uHeat.value = 1; }
        // (each on the shock it is; a guest's by the widths as they are sent: the node that carries them is eased)
        const kn = this._kPose && this._kNodes, sent = kn ? this._kPose[this._ix1 ?? (this._ix1 = kn.indexOf(this.sn[1]))] : null;
        const wr = this.waves.map((m, i) => this.ringAt(i, m, sent ? sent[2 + i] : i ? s1.z : s1.y, 0xff8a40, 1.0, 34));
        this.waves[0].visible = wr[0] > 0.5; this.waves[1].visible = wr[1] > 0.5;
        if (this.waves[0].visible) this.waves[0].material.userData.u.uR.value = wr[0];
        // (two crests share a material: the second is drawn through its own copy of the radius)
        if (this.waves[1].visible) { if (!this._w2) { this._w2 = meltMat('wave'); this._w2.userData.u.uGA.value.copy(this.mats.wave.userData.u.uGA.value); this._w2.userData.u.uGB.value.copy(this.mats.wave.userData.u.uGB.value); this.waves[1].material = this._w2; } const u = this._w2.userData.u; u.uT.value = T; u.uHeat.value = 1; u.uR.value = wr[1]; }
        this.heartM.emissiveIntensity = (1.6 + Math.sin(T * 3.2) * 0.5 + shat * 1.5) * (1 - dead) * (0.4 + 0.6 * Math.max(heat, shat, 1 - cool));
        // its light on the hall, from the heart, by its heat
        if (this.light) {
          // (out in front of the mouth and over it: inside, it burnt the hollow white)
          const ry = this.root.rotation.y; this.light.pos.set(this.root.position.x + Math.sin(ry) * 4.2, Math.max(1.2, 5.2 - sink * 4), this.root.position.z + Math.cos(ry) * 4.2);
          this.light.intensity = (6 + 16 * Math.max(heat, shat * 0.8) * (1 - cool * 0.6)) * (1 - dead) * (sink > 0.8 && !slick ? 0.3 : 1);
          if (slick) { this.light.pos.set(this.root.position.x, 0.8, this.root.position.z); this.light.intensity = 18; }
        }
        if (!dt) return;
        const pos = this.root.position, R = Math.random, FX = G.fx;
        const pools = poolsOf(w); pools.tick(now);
        for (const u of [pools.im.material.userData.u]) { u.uGA.value.set(...PAL[this.vk].ga); u.uGB.value.set(...PAL[this.vk].gb); }
        // drips: iron running off it and falling in drops (hot), and the steam off its top
        if (sink < 0.5 && !this.dead) {
          if (R() < dt * (2 + 7 * heat) * (1 - cool * 0.8)) {
            const a = R() * Math.PI * 2, rr = 2.8 + R() * 1.6, y = 1.5 + R() * 3;
            const x = pos.x + Math.sin(a + this.yaw) * rr, z = pos.z + Math.cos(a + this.yaw) * rr, c = PAL[this.vk].gb;
            FX.add.spawn(x, y, z, Math.sin(a) * 0.6, -0.5, Math.cos(a) * 0.6, 0.9, 0.12, 0.05, c[0] * 2.2, c[1] * 1.6, c[2] * 1.2, 1, 9, 0.2, 1.4, 0.3, 0.05);
            if (R() < 0.25 && pools.cos.length < 50) pools.add(x, z, 0.5 + R() * 0.6, 5, 0.7);
          }
          if (R() < dt * (1.2 + 3 * cool)) FX.steam(V(pos.x + (R() - 0.5) * 4, 4.5 + R() * 1.5 - flat * 3, pos.z + (R() - 0.5) * 4), cool > 0.5 ? 3 : 1, 1.4);
        }
        // the trail it leaves as it moves: pools that set black behind it
        if (sink < 0.5 && flat < 0.5 && !this.dead) {
          const lp = this._lp || (this._lp = pos.clone());
          if (hd(lp, pos) > 1.6) { lp.copy(pos); pools.add(pos.x + (R() - 0.5) * 3, pos.z + (R() - 0.5) * 3, 2.6 + R() * 1.4, 9, 0.75 * (1 - cool)); }
        }
        // the slick under the floor: bubbling, smoking
        if (slick) { if (R() < dt * 14) { const a = R() * 6.28, d = R() * 3; FX.add.spawn(pos.x + Math.cos(a) * d, 0.15, pos.z + Math.sin(a) * d, 0, 2 + R() * 2, 0, 0.5, 0.15, 0.06, 2.2, 1.0, 0.3, 1, 8, 0.2, 1.4, 0.3, 0.05); } if (R() < dt * 4) G.sfx.lavaPop && G.sfx.lavaPop(pos); if (R() < dt * 5) pools.add(pos.x + (R() - 0.5) * 2, pos.z + (R() - 0.5) * 2, 2.2, 4, 1); }
        // the first pour: out of each furnace mouth to where it rises
        if (intro > 0 && intro < 0.6) {
          this._ip = this._ip || this.mouths.map((m) => ({ m, s: 0 }));
          for (const q of this._ip) {
            const d = V(pos.x - q.m.x, 0, pos.z - q.m.z), l = d.length() || 1; d.divideScalar(l);
            while (q.s * 1.8 < Math.min(l - 2, intro / 0.42 * l)) { const p = q.m.clone().addScaledVector(d, 1.2 + q.s * 1.8); pools.add(p.x, p.z, 1.1 + R() * 0.3, 6 + R(), 1); q.s++; if (R() < 0.3) G.sfx.lavaPop && G.sfx.lavaPop(p); }
          }
          if (intro > 0.3 && !this._ipPool) { this._ipPool = true; pools.add(pos.x, pos.z, 5.5, 9, 1); G.sfx.lava && G.sfx.lava(pos); }
        }
        if (intro > 0.75 && !this._ipRoar) { this._ipRoar = true; G.sfx.monster(pos, 'roar', 0.4, 1.4); G.sfx.bell && G.sfx.bell(); Pl().addShake(0.6); }
        if (intro > 0.45 && intro < 0.95 && R() < dt * 20) FX.add.spawn(pos.x + (R() - 0.5) * 7, 0.2, pos.z + (R() - 0.5) * 7, 0, 3 + R() * 3, 0, 0.6, 0.18, 0.06, 2.2, 1.0, 0.3, 1, 9, 0.2, 1.4, 0.3, 0.05);
        // the arms' clubs coming down on the floor
        for (const a of this.arms) {
          if (!a.fist.visible) { a.prevY = 9; continue; }
          const fp = a.fist.getWorldPosition(V());
          if (fp.y < 1.4 && a.prevY >= 1.4) {
            FX.dust(fp.clone().setY(0.2), V(0, 1, 0), 0x6a5040, 22); FX.sparks(fp.clone().setY(0.5), V(0, 1, 0), 18, 0xffa040, 9);
            G.sfx.bodySlam ? G.sfx.bodySlam(fp) : G.sfx.explosion(fp, 1.2); G.sfx.explosion(fp, 0.9);
            if (hd(fp, Pl().pos) < 18) Pl().addShake(0.6);
            FX.decal(fp.clone().setY(0.03), V(0, 1, 0), 'crack', 5, true);
            pools.add(fp.x, fp.z, 1.8, 4, 0.9);
          }
          a.prevY = fp.y;
        }
        // a wave set off
        if (s1.y > 0.5 && !(this._wv0 > 0.5)) { G.sfx.explosion(pos, 1.6); G.sfx.monster(pos, 'slosh', 0.45, 1.3); if (hd(pos, Pl().pos) < 30) Pl().addShake(0.45); FX.decal(pos.clone().setY(0.03), V(0, 1, 0), 'scorch', 12, true); }
        this._wv0 = s1.y;
        for (const wi of [0, 1]) { const r = wi ? s1.z : s1.y; if (r > 0.5 && R() < dt * 30) { const a = R() * 6.28; FX.add.spawn(pos.x + Math.sin(a) * r, 0.6, pos.z + Math.cos(a) * r, Math.sin(a) * 3, 2.5, Math.cos(a) * 3, 0.5, 0.18, 0.06, 2.2, 1.0, 0.3, 1, 9, 0.2, 1.4, 0.3, 0.05); } }
        // setting hard: a burst of steam and a hiss; the crust bursting
        if (cool > 0.5 && !(this._cl > 0.5)) { FX.steam(pos.clone().setY(3), 24, 2.4); G.sfx.hiss && G.sfx.hiss(pos, 1.4); }
        this._cl = cool;
        if (shat > 0.6 && !(this._sh > 0.6)) { FX.explosion(pos.clone().setY(3), 4, 0xffa040, { decal: false }); FX.debris(pos.clone().setY(3), this.plateMat, 10, 0.5, 9); Pl().addShake(0.5); }
        this._sh = shat;
        // a cooling hit of water or ice: hiss and steam where it lands
        if (this._chFx) { this._chFx = 0; FX.steam(this.body.centerRef.clone(), 4, 1.2); }
        // sinking in, welling up
        if (sink > 0.5 && !(this._sk > 0.5)) { FX.smoke(pos.clone().setY(0.5), 10, 2, 0x2a2018, 1, 1.5); G.sfx.lava && G.sfx.lava(pos); }
        if (sink < 0.5 && this._sk > 0.5 && !intro) { FX.explosion(pos.clone().setY(1), 4, 0xffa040, { decal: false }); G.sfx.explosion(pos, 1.6); }
        this._sk = sink;
        if (this.flyJ.visible && this.flyStuck && !this._fs) { this._fs = true; const p = this.flyStuck.p; FX.dust(p.clone().setY(0.2), V(0, 1, 0), 0x6a5040, 18); G.sfx.clang && G.sfx.clang(p); }
        if (!this.flyStuck) this._fs = false;
      }

      // ---------------------------------------------------------------- the fall: it cools, cracks through, slumps and breaks into a heap of black iron
      kill() {
        super.kill();
        this.wr[0] = this.wr[1] = 0; this.flatT = 0; this.sinkT = 0; this.slickK = 0; this.state = 'dying'; this.pq = null; this.act = null;
        for (const a of this.arms) a.tg.g = 0;
      }
      updateDeath(dt) {
        this.ownBlast = true;
        this.deathT += dt; const t = this.deathT, P = Pl();
        if (t < 2.0) this.pose(dt);
        // (the shader reads the death off deathT, on every screen)
        this.heat = Math.max(0, 1 - t / 1.6); this.cooled = true;
        this.sink = U.damp(this.sink, 0, 4, dt); this.flat = U.damp(this.flat, 0, 4, dt); this.sinkT = 0; this.flatT = 0;
        this.sn[0].position.set(this.heat, this.flat, this.sink); this.sn[1].position.set(0, 0, 0); this.sn[2].position.set(1, 0, 0); this.sn[3].position.set(this.vk, 0, 0);
        for (const a of this.arms) { a.tg.g = 0; }
        this.moveK = 0;
        const bj = this.bodyJ;
        if (t < 2.0) { bj.rotation.x = U.damp(bj.rotation.x, 0.05, 2, dt); if (Math.random() < dt * 6) G.fx.steam(this.pos.clone().add(V(U.rand(-3, 3), U.rand(2, 5), U.rand(-3, 3))), 6, 1.6); if (!this._dh) { this._dh = true; G.sfx.hiss && G.sfx.hiss(this.pos, 2.2); G.sfx.monster(this.pos, 'gurgle', 0.4, 1.2); } }
        else if (t < 3.6) {
          // the cracks run through it: a last white flash in each, the plates sliding off
          const k = seg(t, 2.0, 3.6);
          bj.scale.set(1 + k * 0.12, 1 - k * 0.38, 1 + k * 0.12);
          for (const pl of this.plates) { pl.pm.position.z += dt * 0.6; pl.pv.rotation.x += dt * 0.25; }
          if (Math.random() < dt * 8) { const p = this.pos.clone().add(V(U.rand(-3.5, 3.5), U.rand(0.5, 3.5), U.rand(-3.5, 3.5))); G.fx.debris(p, this.plateMat, 2, 0.4, 5); G.sfx.stoneGrind(p, 0.3); }
          P.addShake(dt * 0.8);
        } else if (!this._heap) {
          this._heap = true;
          BS.leaves(this.world, { k: ID, x: r2(this.pos.x), z: r2(this.pos.z), yaw: r2(this.yaw), v: this.vk });
          G.fx.explosion(this.pos.clone().add(V(0, 2, 0)), 6, 0xff8a40, { decal: false });
          G.fx.debris(this.pos.clone().add(V(0, 3, 0)), this.plateMat, 16, 0.7, 11);
          G.fx.dust(this.pos.clone().setY(0.4), V(0, 1, 0), 0x3a3028, 40);
          G.sfx.explosion(this.pos, 2.2); G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); G.sfx.bell();
          P.addShake(0.8);
          this.root.visible = false;
          if (this.light) this.light.intensity = 0;
        }
        this.updateHits();
        if (t > 4.4) {
          this.dispose();
          BS.active = null;
          BS.defeated(this);
          return true;
        }
        this.fxTick();
        return false;
      }
      extraDispose() { if (this.light) { this.light.intensity = 0; const L = this.world.lightSources, i = L ? L.indexOf(this.light) : -1; if (i >= 0) L.splice(i, 1); this.light = null; } }
    }
    // the heap it leaves: black iron, its last seams dying out (it stays in the hall: bosses.js BS.leaves). cold: it has lain there a while
    const r2 = (v) => Math.round(v * 100) / 100;
    BS.LEFT[ID] = function (w, q, cold) {
      const hm = meltMat('limb'), pal = PAL[q.v] || PAL[0]; hm.userData.u.uWob.value = 0; hm.color.setRGB(...pal.crust); hm.userData.u.uGA.value.set(...pal.ga); hm.userData.u.uGB.value.set(...pal.gb);
      const heap = new THREE.Mesh(heapGeo(), hm); heap.name = 'fbFoundryHeap'; heap.position.set(q.x, 0, q.z); heap.rotation.y = q.yaw; heap.castShadow = true; heap.receiveShadow = true;
      const t0 = performance.now() - (cold ? 25000 : 0);
      heap.onBeforeRender = () => { const s = (performance.now() - t0) / 1000, u = hm.userData.u; u.uT.value = (performance.now() / 1000) % 1000; u.uHeat.value = Math.max(0, 0.35 * (1 - s / 25)); };
      (w && w.group ? w.group : G.scene).add(heap);
    };
    // (a girder's flight, the waves: the rest of the shapes made before the fight, in the warm-up: no stall at its start)
    // (every attack in turn, for the tests: tests/fboss_test.js)
    const MOVES = ['slam', 'swipe', 'spit', 'river', 'wave', 'throw', 'sink', 'geyser'];
    MoltenMass.prototype.attackList = function () { return MOVES.slice(); };
    MoltenMass.prototype.forceAttack = function (i) { const k = MOVES[i]; if (!k || this.dead) return false; if (this.act) this.cancelAct(); if (this.state !== 'fight') this.state = 'fight'; this.act = { k, t: 0, onto: UP[k] }; return true; };
    // where a shot hits follows the body as the shader draws it: flattened into a sheet (lower, wider), sunk into the floor (H above)
    MoltenMass.prototype.updateHits = function () {
      const s0 = this.sn && this.sn[0].position, f = s0 ? U.clamp(s0.y, 0, 1) : 0, s = s0 ? U.clamp(s0.z, 0, 1) : 0;
      for (const h of this.body ? this.body.hitW : []) {
        if (h.n !== this.bodyJ) continue;
        if (!h.o0) { h.o0 = h.o.clone(); h.r0 = h.r; }
        const k = (1 + f * (0.8 - 0.4 * U.clamp(h.o0.y / H, 0, 1))) * (1 + 0.4 * s);
        h.o.set(h.o0.x * k, h.o0.y * (1 - 0.84 * f) - s * (H + 0.8), h.o0.z * k); h.r = h.r0 * (1 - 0.45 * f);
      }
      return BS.Boss.prototype.updateHits.call(this);
    };
    MoltenMass.prototype.recover = function (t) { this.act = null; this.cd = Math.max(this.cd || 0, t); this.graceT = t; };

    // ---------------------------------------------------------------- in the game
    BS.CLS[ID] = MoltenMass;
    const DEF = {
      id: ID, name: '鉱滓の王', title: 'THE SLAG KING', icon: '🌋', field: true,
      desc: '炉の底で煮えたぎる鉄。浮いた鉱滓を冠に纏い、腕を伸ばしては床に沈める。冷えれば殻が割れ、白く焼けた芯がのぞく。',
      mech: ['冷え固まると被ダメージ-50%・割れ目が弱点', '割れ目を全て壊すと殻が砕けて芯が露出', '口を開けた時は芯が弱点', '溶鉄の波はジャンプでかわせる', '水・氷の攻撃で早く冷える', 'HP30%で炉の溶鉄が流れ込む'],
    };
    if (!G.BOSS_BY_ID[ID]) { G.BOSSES.push(DEF); G.BOSS_BY_ID[ID] = DEF; }
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['fire', 'water'];
    if (G.Run && G.Run.BOSS_HOME) G.Run.BOSS_HOME[ID] = 'ruin';
    // the warm-up of an area whose guardian this is: its whole body (and the floor's pools) made and drawn once behind the black
    const W = G.Warm, wa = W && W.worldAsync;
    if (wa) {
      W.worldAsync = function () {
        const GM = G.game, ids = GM && GM.stage === 'boss' && GM._warming ? GM.bossIds || [] : [];
        let stand = null;
        if (ids.includes(ID) && G.scene) {
          try {
            const m = BS.buildModelOnly(ID, GM.area || 10);
            if (m) {
              stand = new THREE.Group(); stand.position.set(0, -400, 0); stand.add(m.root);
              for (const wv of m.boss.waves) { wv.visible = true; wv.material.userData.u.uR.value = 8; }
              const pm = poolMesh(); pm.count = 1; pm.setMatrixAt(0, new THREE.Matrix4()); stand.add(pm);
              m.boss.slickJ.visible = true; m.boss.flyJ.visible = true;
              G.scene.add(stand);
            }
          } catch (e) { console.error(e); stand = null; }
        }
        const p = wa.apply(this, arguments);
        if (!stand) return p;
        const off = () => { if (stand.parent) stand.parent.remove(stand); };
        return Promise.resolve(p).then((v) => { off(); return v; }, (e) => { off(); throw e; });
      };
    }
  }
  // its field's hall always holds it (runplan.js keeps what is registered before it)
  const R0 = (G.Run = G.Run || {}); (R0.FIELD_BOSS = R0.FIELD_BOSS || {})[FIELD] = ID;
  // (the rest once every file is in: the warm-up, the element table and the run's plan load after this one)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
})();
