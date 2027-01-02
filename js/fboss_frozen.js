'use strict';
// 万年氷の古象 (fb_frozen): the guardian of the ice caverns, met there every time (G.Run.FIELD_BOSS.frozen).
// A long-haired elephant of the old cold, frozen into the cavern's ice for ages and walking again: a shag of red-brown hair hung
// to the knee and rimed white on the back, plates of old ice grown over the shoulders, back and haunches (stepped, cracked), a row
// of ice shards along the spine, two great curved tusks (the right one broken off short), a trunk whose every joint is held in a
// collar of ice, and behind a window of clear ice in its chest the heart, frozen and still beating.
//  phase 1 (100-65%): the tusks swept low across its front (jump them), the tusks driven up (step aside), the trunk brought down
//    on a mark (step out; the floor stays frozen and slows you), rearing and stamping (lanes of ice spikes run out - leave them; the
//    shock at its feet - jump it), the charge (step aside; brought up against a wall or a pillar it is knocked senseless)
//  phase 2 (65-30%): two plates of its ice burst off and the hall's floor freezes over in fields; the blizzard breath (behind a
//    pillar, or round behind it), the vault's icicles called down (leave the marks)
//  phase 3 (30-0%): its ice shatters, the hide tears open: a beast of bone and frozen hair, the heart bare in its ribs, faster; the
//    heart's pulse (rings of frost - jump each), the charge twice over
// Weak: the ice over the heart (a mark of its own: broken, the beast goes down and the heart lies open a while), the heart itself
// (a crit, harder still), the eyes.
// Everything that moves is a node under the root, so a co-op guest's copy is posed by the host's rows; what follows from those
// (colours, glows, the breath's flicker) is laid out again in look(), which a guest's copy runs every frame (updateHits).
(function () {
  const ID = 'fb_frozen';
  // ---- the numbers in one place (pokobi to look over). Its depth is the middle one (R.TIER_POW.halls: 4550 health, a blow of 23) ----
  const BASE = { hp: 4550 };
  const DM = { sweep: 24, gore: 28, trunk: 26, lane: 21, quake: 15, charge: 32, breath: 5, icicle: 19, pulse: 16 };
  const PH = [2 / 3, 1 / 3];             // phase 2 / 3 begin at these fractions of health
  const CHEST = 0.05;                 // the ice over the heart: its own health, of the guardian's
  const STUN = 2.6, OPEN = 6;         // broken: down for STUN seconds, the heart open for OPEN seconds, then frozen over again
  const CRASH = 2.6;                  // a charge into a wall or a pillar: down this long (and the chest ice broken)
  const HEART_K = 1.2, DOWN_K = 1.15;  // damage to the bare heart; to everything while it is down
  const SPEED = [3.0, 3.3, 4.2];
  const BY = 3.3;                     // the body's middle above the floor (in its own measure; KS times that in the world)
  const KS = 1.25;                    // its size: the whole beast drawn this much bigger than it was built

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _u = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const UP = V(0, 1, 0), ZF = V(0, 0, 1);
  // whole floor here (extra's last hall: its tiles fall away - bosses6.js BS.terrain; any other hall: everywhere)
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const inHall = (w, x, z, m) => x > m && x < w.W - m && z > m && z < (w.arenaD || w.D) - m;

  // the colours of each one of a group (extra's nightmare / abyss: the same guardian two or three times): 0 red-brown hair and pale
  // blue ice, 1 soot-black hair and deep blue ice with a violet light, 2 pale straw hair and old amber-grey ice with an orange light
  const VAR = [
    { fur: 0xffffff, hide: 0xffffff, ice: 0xffffff, bone: 0xffffff, tusk: 0xffffff, glow: 0x8fe6ff, rim: 0x5a8cb0 },
    { fur: 0x5c5c66, hide: 0x6a6a76, ice: 0x8c9cff, bone: 0xc8ccd8, tusk: 0xd8dce8, glow: 0xc0a8ff, rim: 0x6a5cb8 },
    { fur: 0xffe2a8, hide: 0xd8c4a0, ice: 0xffd8a0, bone: 0xfff0d0, tusk: 0xfff0c8, glow: 0xffb060, rim: 0xb07a40 },
  ];

  // ================================================================ the shapes (made once, kept)
  const FUR = [0.46, 0.31, 0.2], FURD = [0.3, 0.2, 0.13], HIDE = [0.52, 0.45, 0.4], RIME = [0.82, 0.88, 0.94], BONE = [0.8, 0.76, 0.68], IVORY = [0.86, 0.8, 0.66];
  const ICE0 = [0.34, 0.55, 0.72], ICE1 = [0.8, 0.92, 0.98];
  // a hash of a lattice point, 0..1
  const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // the nearest and second nearest of the jittered points of a lattice (cells of ice): o[0] f1, o[1] f2, o[2] the nearest one's hash
  const VO = [0, 0, 0];
  function vor(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let f1 = 9, f2 = 9, id = 0;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = xi + i, b = yi + j, c = zi + k, px = a + hsh(a, b, c), py = b + hsh(b, c, a), pz = c + hsh(c, a, b);
      const d = Math.hypot(px - x, py - y, pz - z);
      if (d < f1) { f2 = f1; f1 = d; id = hsh(a + 7, b, c); } else if (d < f2) f2 = d;
    }
    VO[0] = f1; VO[1] = f2; VO[2] = id; return VO;
  }
  // an irregular many-sided lump about c of about radius R (a chunk of ice): the planes drawn once per seed
  const PLANES = {};
  function planes(seed, n) {
    const k = seed + ':' + n; if (PLANES[k]) return PLANES[k];
    const out = []; let s = seed * 9.13 + 1;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < n; i++) { const u = rnd() * 2 - 1, a = rnd() * PI * 2, r = Math.sqrt(1 - u * u); out.push([r * Math.cos(a), u, r * Math.sin(a), 0.78 + rnd() * 0.34]); }
    return (PLANES[k] = out);
  }
  function lump(x, y, z, cx, cy, cz, R, seed, n) {
    let d = -9; const L = planes(seed, n || 11);
    for (const p of L) d = Math.max(d, (x - cx) * p[0] + (y - cy) * p[1] + (z - cz) * p[2] - R * p[3]);
    return d;
  }
  // a six-sided shard of ice from a along d (unit), len long, r across, its last third coming to a point
  function shardFn(a, d, len, r) {
    const u = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [0, d[2], -d[1]], ul = Math.hypot(...u); u[0] /= ul; u[1] /= ul; u[2] /= ul;
    const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    return (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2], h = px * d[0] + py * d[1] + pz * d[2];
      const qx = px - d[0] * h, qy = py - d[1] * h, qz = pz - d[2] * h, qu = qx * u[0] + qy * u[1] + qz * u[2], qw = qx * w[0] + qy * w[1] + qz * w[2];
      const hx = Math.max(Math.abs(qu), Math.abs(qu * 0.5 + qw * 0.866), Math.abs(qu * 0.5 - qw * 0.866));
      const rr = r * Math.min(1, (len - h) / (len * 0.38));
      return Math.max(hx - rr, -h, h - len);
    };
  }
  // the trunk's measure: N joints, each L long, the radius at each joint
  const TN = 9, TL = 0.4, TR = (i) => lerp(0.44, 0.15, i / TN);
  // the legs: front and hind, the two bones' lengths, where each hip sits in the body
  const LEG = { f: { L1: 1.45, L2: 1.25, hip: [1.08, -0.55, 1.7], st: [1.12, 1.8] }, h: { L1: 1.38, L2: 1.2, hip: [1.0, -0.62, -2.0], st: [1.06, -2.05] } };
  const FOOT_Y = 0.16; // the ankle above the floor
  // the tusks' line (head space): down and out from the sockets, forward, then up and in
  const TUSK = [[0.46, -0.78, 0.88], [0.78, -1.45, 1.38], [1.06, -1.78, 2.15], [1.04, -1.42, 2.92], [0.68, -0.68, 3.35], [0.32, -0.1, 3.3]];

  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, sheet, hue, fbm, vn } = H, Gm = {};
    const sculpt = (fn, b0, b1, cell, col, uvk) => H.sculpt(fn, b0, b1, cell * 1.18, col, uvk);   // (one measure for the whole: about 75k triangles shown)
    const rime = (ny, n, k) => c01((ny - 0.42) * 2.4 + (n - 0.5) * 1.4) * (k ?? 1);
    // ---- the trunk of the body (body space: its middle at BY over the floor, +z forward): high over the shoulders, sloping to low hips
    const tb = (x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.15, 0.1, 1.68, 1.52, 2.7);
      d = S.smin(d, S.ell(x, y, z, 0.06, 1.12, 1.05, 1.32, 1.05, 1.5), 0.6);
      d = S.smin(d, S.ell(x, y, z, 0, -0.15, -2.0, 1.45, 1.3, 1.25), 0.6);
      d = S.smin(d, S.ell(x, y, z, 0, 0.55, 2.45, 1.12, 1.18, 0.95), 0.5);
      d = S.smin(d, S.ell(x, y, z, 0, -0.72, 0.6, 1.38, 0.92, 1.9), 0.5);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 1.12, 0.45, 1.4, 0.55, 0.9, 0.8), 0.3);
      return d;
    };
    const shag = (x, y, z) => { const n = fbm(x * 1.6 + 3, y * 0.7, z * 1.6); return 0.08 * (n - 0.5) - 0.05 * Math.abs(Math.sin(x * 5.3 + z * 1.7 + n * 5)) * c01(0.4 - y) - 0.02 * Math.abs(Math.sin(y * 9 + n * 4)); };
    const HOLE = [0, -0.45, 2.62];
    const furCol = (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 2.2 + 5, y * 2.2, z * 2.2), st = vn(x * 9, y * 2.5, z * 9), low = c01(-(y + 0.4) * 0.8);
      for (let i = 0; i < 3; i++) o[i] = lerp(FUR[i], FURD[i], low * 0.7 + (st > 0.62 ? 0.25 : 0)) * (0.85 + (n - 0.5) * 0.5);
      const r = rime(ny, n); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RIME[i], r * 0.85);
    };
    Gm.torso = sculpt((x, y, z) => { let d = tb(x, y, z) + shag(x, y, z); d = S.smax(d, -S.sph(x, y, z, HOLE[0], HOLE[1], HOLE[2], 0.62), 0.12); return d; },
      [-2.05, -1.9, -3.55], [2.05, 2.45, 3.6], 0.13, furCol, 1.2);
    // torn open (the last phase): a hollow shell, the chest and belly gone from under the spine
    Gm.torn = sculpt((x, y, z) => {
      const t = tb(x, y, z);
      let d = S.smax(t + shag(x, y, z), -(t + 0.28), 0.04);
      const cut = S.ell(x, y, z, 0, -0.62, 0.35, 1.95, 1.32, 1.95) + 0.16 * (fbm(x * 2.5, y * 2.5, z * 2.5) - 0.5);
      return S.smax(d, -cut, 0.05);
    }, [-2.05, -1.9, -3.55], [2.05, 2.45, 3.6], 0.13, (x, y, z, nx, ny, nz, o) => {
      if (tb(x, y, z) < -0.14) { const n = fbm(x * 4, y * 4, z * 4); o[0] = 0.3 + n * 0.1; o[1] = 0.27 + n * 0.08; o[2] = 0.33 + n * 0.1; return; }
      furCol(x, y, z, nx, ny, nz, o);
    }, 1.2);
    // the long hair hung from each flank to the knee, ragged at the hem
    Gm.skirtL = paint(sheet((u, v, o) => {
      const z = lerp(2.25, -2.55, u), top = -0.25 + 0.3 * Math.sin(u * PI), len = 1.3 + 0.35 * Math.sin(u * PI) + 0.4 * (vn(u * 9, 2.1, 0.5) - 0.5) - 0.32 * Math.pow(Math.abs(Math.sin(u * 61)), 3) - 0.2 * Math.max(0, Math.sin(u * 23 + 1));
      const side = 1.5 + 0.12 * Math.sin(u * PI) - 0.2 * Math.pow(Math.abs(u - 0.45) * 2, 3);
      o[0] = side + 0.2 * v + 0.07 * Math.sin(u * 47) * v + 0.06 * (vn(u * 14, v * 3, 1.3) - 0.5); o[1] = top - len * v; o[2] = z + 0.06 * Math.sin(v * 3 + u * 11) * v;
    }, 48, 6, 0.06), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 3, y * 3, z * 3), st = vn(z * 14, y * 2, 0.3); for (let i = 0; i < 3; i++) o[i] = lerp(FUR[i], FURD[i], 0.5 + (st > 0.6 ? 0.3 : 0)) * (0.85 + (n - 0.5) * 0.4); const tip = c01(-(y + 1.2)); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RIME[i] * 0.8, tip * 0.45); }, 1.5);
    Gm.skirtR = H.flipX(Gm.skirtL);
    // the plates of ice over the hide: blocks of old ice, each its own thickness, cracked between them, a lump's facets at the rim
    const CR = [[1.0, 1.15, 1.05, 1.12, 3], [-1.05, 1.02, 1.25, 1.0, 5], [0.12, 1.42, -0.55, 1.22, 7], [1.22, 0.18, -2.1, 0.92, 11], [-1.2, 0.48, -1.82, 1.02, 13], [1.5, -0.3, 0.15, 0.82, 17]];
    const iceCol = (x, y, z, nx, ny, nz, o, th, gr) => {
      const n = fbm(x * 3, y * 3, z * 3), k = c01(th * 4.5 + (n - 0.5) * 0.6);
      for (let i = 0; i < 3; i++) o[i] = lerp(ICE0[i], ICE1[i], k) * (1 - 0.5 * gr);
      const f = c01((ny - 0.5) * 2 + (n - 0.5)); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], 0.95, f * 0.4);
    };
    Gm.crust = CR.map(([cx, cy, cz, R, sd]) => {
      const fn = (x, y, z) => {
        const t = tb(x, y, z), c = vor(x * 1.7 + sd, y * 1.7, z * 1.7), th = 0.12 + 0.13 * c[2], gr = 1 - c01((c[1] - c[0]) * 7);
        return Math.max(t - th + 0.07 * gr, -(t + 0.05), lump(x, y, z, cx, cy, cz, R, sd));
      };
      return sculpt(fn, [cx - R * 1.2 - 0.3, cy - R * 1.2 - 0.3, cz - R * 1.2 - 0.3], [cx + R * 1.2 + 0.3, cy + R * 1.2 + 0.3, cz + R * 1.2 + 0.3], 0.075, (x, y, z, nx, ny, nz, o) => {
        const c = vor(x * 1.7 + sd, y * 1.7, z * 1.7); iceCol(x, y, z, nx, ny, nz, o, 0.12 + 0.13 * c[2], 1 - c01((c[1] - c[0]) * 7));
      }, 2);
    });
    // the ice over the heart: a lump grown in the hole of the chest, hollow where the heart beats
    Gm.chest = sculpt((x, y, z) => {
      let d = Math.max(lump(x, y, z, HOLE[0], HOLE[1], HOLE[2] + 0.05, 0.82, 23, 13), tb(x, y, z) - 0.2);
      return S.smax(d, -S.ell(x, y, z, 0, -0.45, 2.05, 0.46, 0.58, 0.5), 0.03);
    }, [-1.0, -1.4, 1.7], [1.0, 0.5, 3.2], 0.05, (x, y, z, nx, ny, nz, o) => { const c = vor(x * 3, y * 3, z * 3); iceCol(x, y, z, nx, ny, nz, o, 0.2, 1 - c01((c[1] - c[0]) * 6)); }, 2.5);
    // the heart: a lump of red gone white with frost, its vessels standing out
    Gm.heart = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0, 0, 0.36, 0.48, 0.38);
      d = S.smin(d, S.ell(x, y, z, 0.1, 0.36, -0.05, 0.16, 0.2, 0.15), 0.08);
      d = S.smin(d, S.cap(x, y, z, -0.08, 0.3, 0, -0.14, 0.62, -0.08, 0.09), 0.06);
      d += 0.025 * Math.abs(Math.sin(x * 14 + y * 9)) * 0 - 0.02 * (fbm(x * 7, y * 7, z * 7) - 0.5);
      return d;
    }, [-0.5, -0.6, -0.5], [0.5, 0.8, 0.5], 0.04, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9, y * 9, z * 9); o[0] = 0.85 + n * 0.15; o[1] = 0.92 + n * 0.08; o[2] = 1; }, 3);
    // the ice along the spine: shards set unevenly, the tallest over the shoulders, two broken; a few more on the right shoulder
    {
      const L = [[1.75, 1.3, 0.24, -0.1, 0.05], [1.3, 1.9, 0.27, 0.08, -0.12], [0.85, 2.3, 0.3, -0.05, 0.1], [0.35, 1.5, 0.25, 0.1, 0.0], [-0.1, 1.05, 0.22, -0.12, 0.08],
        [-0.6, 1.65, 0.25, 0.06, -0.06], [-1.05, 0.85, 0.2, -0.1, 0.12], [-1.45, 1.2, 0.2, 0.12, 0.0], [-1.9, 0.7, 0.17, 0.0, -0.1], [-2.3, 0.55, 0.15, -0.08, 0.06]];
      const fns = L.map(([z, len, r, tx, tz]) => { const top = z > 0.2 ? 2.05 - Math.max(0, z - 1.0) * 0.4 : lerp(1.55, 1.12, c01(-z / 2.3)); const d = [tx, 1, -0.32 + tz], l = Math.hypot(...d); return shardFn([tx * 0.4, top - 0.25, z], d.map((v) => v / l), len, r); });
      for (const [x, y, z, dx, dy, dz, len, r] of [[-1.15, 1.25, 1.35, -0.6, 1, 0.1, 0.9, 0.16], [-1.3, 0.95, 1.05, -0.9, 0.7, -0.1, 0.6, 0.13], [-0.95, 1.45, 0.75, -0.4, 1, -0.3, 0.7, 0.14], [1.3, 0.05, -2.2, 0.9, 0.5, -0.2, 0.55, 0.12]]) { const l = Math.hypot(dx, dy, dz); fns.push(shardFn([x, y, z], [dx / l, dy / l, dz / l], len, r)); }
      Gm.spikes = sculpt((x, y, z) => { let d = 9; for (const f of fns) d = Math.min(d, f(x, y, z)); return d; }, [-2.0, 0.2, -2.8], [1.9, 4.4, 2.3], 0.055, (x, y, z, nx, ny, nz, o) => { const k = c01((y - 1.4) / 2.4), n = fbm(x * 4, y * 4, z * 4); for (let i = 0; i < 3; i++) o[i] = lerp(ICE0[i] * 0.8, ICE1[i], k + (n - 0.5) * 0.3); }, 2);
    }
    // the bones bared in the last phase: the spine with its knobs, the ribs down to the breastbone, the hip bone
    {
      const pts = [], ribs = [];
      for (let i = 0; i <= 10; i++) { const z = lerp(2.6, -2.5, i / 10); pts.push([0, z > 1 ? 1.75 - (z - 1) * 0.35 : lerp(1.75, 1.05, c01(-(z - 1) / 3.5)), z]); }
      for (let k = 0; k < 8; k++) {
        const z = 1.95 - k * 0.5, ty = (z > 1 ? 1.75 - (z - 1) * 0.35 : lerp(1.75, 1.05, c01(-(z - 1) / 3.5))) - 0.15, w = 1.5 - Math.max(0, k - 4) * 0.12, low = k < 5;
        for (const s of [-1, 1]) ribs.push([[s * 0.15, ty, z], [s * w * 0.85, ty - 0.55, z - 0.08], [s * w, -0.25, z - 0.2], [s * w * 0.8, low ? -1.1 : -0.7, z - 0.3], [s * (low ? 0.25 : w * 0.55), low ? -1.42 : -0.95, z - 0.32]]);
      }
      Gm.ribs = sculpt((x, y, z) => {
        let d = S.chain(x, y, z, pts, 0.2, 0.15, 0.05, 1.3);
        for (let i = 1; i < pts.length - 1; i++) d = S.smin(d, S.cap(x, y, z, pts[i][0], pts[i][1], pts[i][2], 0, pts[i][1] + 0.32, pts[i][2] - 0.12, 0.06), 0.04);
        for (const r of ribs) d = S.smin(d, S.chain(x, y, z, r, 0.085, 0.06, 0.03, 0), 0.05);
        d = S.smin(d, S.cap(x, y, z, 0, -1.45, 2.0, 0, -1.4, 0.0, 0.1), 0.06);
        return d + 0.012 * (fbm(x * 8, y * 8, z * 8) - 0.5);
      }, [-1.75, -1.65, -2.7], [1.75, 2.15, 2.85], 0.045, (x, y, z, nx, ny, nz, o) => { hue(BONE, 0.25, 6, 31)(x, y, z, nx, ny, nz, o); const r = rime(ny, 0.5); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RIME[i], r * 0.5); }, 3);
    }
    // ---- the head (its own space: the middle of the skull; +z forward): a high dome, the brow, small sunk eyes, the trunk's root,
    // the sockets of the tusks
    const hf = (x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.3, -0.05, 0.92, 1.1, 0.98);
      d = S.smin(d, S.ell(x, y, z, 0, 1.0, -0.25, 0.62, 0.5, 0.62), 0.35);
      d = S.smin(d, S.ell(x, y, z, 0, -0.35, 0.5, 0.78, 0.92, 0.72), 0.3);
      d = S.smin(d, S.cone(x, y, z, 0, -0.6, 0.85, 0, -1.1, 1.25, 0.55, 0.45), 0.25);
      for (const s of [-1, 1]) { d = S.smin(d, S.ell(x, y, z, s * 0.48, -0.75, 0.8, 0.3, 0.42, 0.36), 0.15); d = S.smin(d, S.ell(x, y, z, s * 0.62, -0.15, 0.25, 0.35, 0.5, 0.5), 0.2); d = S.smin(d, S.ell(x, y, z, s * 0.48, 0.16, 0.58, 0.3, 0.12, 0.2), 0.08); }
      return d;
    };
    Gm.head = sculpt((x, y, z) => {
      let d = hf(x, y, z) + 0.03 * (fbm(x * 3, y * 3, z * 3) - 0.5) + 0.012 * Math.sin(y * 28 + z * 5) * c01((0.9 - z) * -2 + 1) * c01(-y - 0.3);
      for (const s of [-1, 1]) d = S.smax(d, -S.sph(x, y, z, s * 0.67, -0.02, 0.52, 0.14), 0.05);
      d = S.smax(d, -S.box(x, y, z, 0, -1.0, 0.25, 0.32, 0.18, 0.45, 0.08), 0.06);
      return d;
    }, [-1.2, -1.5, -1.2], [1.2, 1.6, 1.6], 0.065, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 4, y * 4, z * 4); for (let i = 0; i < 3; i++) o[i] = HIDE[i] * (0.85 + (n - 0.5) * 0.5); const r = rime(ny, n, 0.8); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RIME[i], r); }, 1.5);
    // the hair on the dome and down the back of the head (it goes in the last phase, the skull's cap under it)
    const above = (y, z) => y - (-0.15 + 0.55 * z);
    Gm.headFur = sculpt((x, y, z) => {
      const h = S.smin(S.ell(x, y, z, 0, 0.3, -0.05, 0.92, 1.1, 0.98), S.ell(x, y, z, 0, 1.0, -0.25, 0.62, 0.5, 0.62), 0.35);
      let d = S.smax(h - 0.1 - 0.06 * fbm(x * 3, y * 2, z * 3) + 0.04 * Math.abs(Math.sin(x * 7 + z * 3)), -above(y, z), 0.1);
      d = S.smin(d, S.cone(x, y, z, 0.05, 1.35, -0.3, 0.12, 1.8, -0.55, 0.28, 0.05), 0.12);
      return d;
    }, [-1.2, -0.9, -1.3], [1.2, 1.95, 1.0], 0.065, furCol, 1.5);
    Gm.skull = sculpt((x, y, z) => {
      const h = S.smin(S.ell(x, y, z, 0, 0.3, -0.05, 0.92, 1.1, 0.98), S.ell(x, y, z, 0, 1.0, -0.25, 0.62, 0.5, 0.62), 0.35);
      return S.smax(h - 0.035 + 0.02 * (vn(x * 9, y * 9, z * 9) - 0.5), -(above(y, z) - 0.2), 0.08);
    }, [-1.05, -0.6, -1.15], [1.05, 1.6, 0.9], 0.065, hue(BONE, 0.3, 8, 41), 2);
    Gm.ear = sculpt((x, y, z) => S.ell(x, y, z, 0, 0, 0, 0.09, 0.4, 0.3) - 0.04 * fbm(x * 6, y * 6, z * 6) + 0.03 * Math.max(0, Math.sin(y * 13)) * c01(-y * 3), [-0.2, -0.5, -0.4], [0.2, 0.5, 0.4], 0.04, furCol, 2);
    Gm.jaw = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, -0.1, 0.2, 0.34, 0.17, 0.42); d = S.smin(d, S.ell(x, y, z, 0, -0.02, 0.55, 0.2, 0.1, 0.12), 0.06); return d + 0.01 * (fbm(x * 8, y * 8, z * 8) - 0.5); }, [-0.45, -0.35, -0.3], [0.45, 0.15, 0.75], 0.045, hue(HIDE, 0.25, 6, 43), 2);
    Gm.eye = new THREE.SphereGeometry(0.085, 10, 8);
    // the tusks: ivory, ringed with growth, the right one broken off with a jagged end; frost on their upper sides, a cake of ice
    // grown on the left one's middle
    const tusk = (side, cut) => {
      const pts = TUSK.map(([x, y, z]) => [x * side, y, z]), n = cut ? 4 : pts.length - 1;
      const use = pts.slice(0, n + 1);
      if (cut) { const a = pts[3], b = pts[4]; use[4] = [lerp(a[0], b[0], 0.35), lerp(a[1], b[1], 0.35), lerp(a[2], b[2], 0.35)]; }
      const ice = side > 0 ? lump : null;
      return sculpt((x, y, z) => {
        let d = S.chain(x, y, z, use, 0.25, cut ? 0.15 : 0.06, 0.04, 0) - 0.006 * Math.abs(Math.sin((y * 0.5 + z) * 22));
        if (cut) { const e = use[4]; d = S.smax(d, -S.sph(x, y, z, e[0] + 0.04 * side, e[1] + 0.12, e[2] + 0.1, 0.16), 0.02); }
        if (ice) d = S.smin(d, lump(x, y, z, pts[2][0] + 0.05, pts[2][1] + 0.18, pts[2][2], 0.34, 29, 9), 0.05);
        return d;
      }, [Math.min(0, side * 1.4) - 0.1, -2.15, 0.5], [Math.max(0, side * 1.4) + 0.1, 0.25, 3.7], 0.045, (x, y, z, nx, ny, nz, o) => {
        const n = fbm(x * 6, y * 6, z * 6);
        if (ice && lump(x, y, z, pts[2][0] + 0.05, pts[2][1] + 0.18, pts[2][2], 0.34, 29, 9) < 0.03) { iceCol(x, y, z, nx, ny, nz, o, 0.25, 0); return; }
        for (let i = 0; i < 3; i++) o[i] = IVORY[i] * (0.82 + (n - 0.5) * 0.3) * (Math.abs(Math.sin((y * 0.5 + z) * 22)) < 0.15 ? 0.85 : 1);
        if (z < 1.1) for (let i = 0; i < 3; i++) o[i] *= 0.75;
        const r = rime(ny, n, 0.6); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RIME[i], r);
      }, 2);
    };
    Gm.tuskL = tusk(1, false); Gm.tuskR = tusk(-1, true);
    // the trunk: one piece for each joint (wrinkled rings, a paler underside), and the collar of ice at each joint
    Gm.tseg = []; Gm.tring = [];
    for (let i = 0; i < TN; i++) {
      const r0 = TR(i), r1 = TR(i + 1), last = i === TN - 1;
      Gm.tseg.push(sculpt((x, y, z) => {
        let d = S.cone(x, y, z, 0, 0.05, 0, 0, -TL, 0, r0, r1) + 0.014 * Math.sin(y * 48) + 0.01 * (fbm(x * 8, y * 8, z * 8) - 0.5);
        if (last) { d = S.smin(d, S.ell(x, y, z, 0, -TL - 0.04, 0.05, r1 * 1.05, 0.1, r1 * 0.9), 0.05); d = S.smax(d, -S.ell(x, y, z, 0, -TL - 0.13, 0.02, r1 * 0.5, 0.08, r1 * 0.4), 0.02); }
        return d;
      }, [-r0 - 0.08, -TL - 0.2, -r0 - 0.08], [r0 + 0.08, 0.12, r0 + 0.08], 0.04, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 6, y * 6, z * 6), k = 0.85 + (n - 0.5) * 0.4 + (nz < -0.3 ? 0.18 : 0); for (let c = 0; c < 3; c++) o[c] = HIDE[c] * k; const r = rime(-nz * 0.6 + ny * 0.4, n, 0.5); for (let c = 0; c < 3; c++) o[c] = lerp(o[c], RIME[c], r); }, 3));
      const rr = r1 + 0.01;
      Gm.tring.push(i % 2 ? null : sculpt((x, y, z) => Math.max(S.tor(x, y, z, 0, -TL + 0.04, 0, 0, 1, 0, rr, 0.05 + 0.015 * (i % 3)) - 0.02 * vor(x * 8 + i, y * 8, z * 8)[2], lump(x, y, z, 0.1, -TL + 0.04, 0.05, rr + 0.02, 51 + i, 9)),
        [-rr - 0.1, -TL - 0.1, -rr - 0.1], [rr + 0.1, -TL + 0.14, rr + 0.1], 0.03, (x, y, z, nx, ny, nz, o) => iceCol(x, y, z, nx, ny, nz, o, 0.05, 0), 3));
    }
    // the legs (each bone hangs down its -y from its joint): thick and shaggy above, wrinkled hide below with a fringe of hair over
    // it and a band of rime at the ankle; the foot a round pad with its nails and cakes of ice
    const upper = (L1) => sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0.35, 0, 0, -L1, 0, 0.66, 0.47);
      d = S.smin(d, S.ell(x, y, z, 0, 0.2, -0.05, 0.68, 0.6, 0.72), 0.3);
      const n = fbm(x * 2.2 + 9, y * 1.2, z * 2.2);
      return d + 0.07 * (n - 0.5) - 0.05 * Math.abs(Math.sin(x * 6 + z * 4 + n * 5)) * c01(-y * 0.8) + 0.06 * c01(-z * 2) * c01(-(y + L1 * 0.5));
    }, [-0.85, -L1 - 0.3, -0.85], [0.85, 0.95, 0.85], 0.09, furCol, 1.5);
    const lower = (L2) => sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0.1, 0, 0, -L2 + 0.05, 0, 0.47, 0.43);
      d = S.smin(d, S.cone(x, y, z, 0, -L2 + 0.35, 0, 0, -L2 + 0.02, 0, 0.44, 0.5), 0.15);
      d += 0.012 * Math.sin(y * 26 + 0.4 * Math.sin(x * 5)) + 0.015 * (fbm(x * 5, y * 5, z * 5) - 0.5);
      const fr = S.cone(x, y, z, 0, 0.15, 0, 0, -L2 * 0.45, 0, 0.56, 0.5) + 0.05 * Math.abs(Math.sin(Math.atan2(x, z) * 9 + y * 3)) - 0.03 * fbm(x * 4, y * 2, z * 4);
      return S.smin(d, fr, 0.05);
    }, [-0.7, -L2 - 0.1, -0.7], [0.7, 0.35, 0.7], 0.075, (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 4, y * 4, z * 4), r = Math.hypot(x, z);
      if (y > -L2 * 0.5 && r > 0.47) { furCol(x, y, z, nx, ny, nz, o); return; }
      for (let i = 0; i < 3; i++) o[i] = HIDE[i] * (0.8 + (n - 0.5) * 0.4);
      const band = c01(1 - Math.abs(y + L2 - 0.22) * 5) * c01(0.4 + (n - 0.5) * 2); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RIME[i], band * 0.8);
    }, 2);
    Gm.upF = upper(LEG.f.L1); Gm.upH = upper(LEG.h.L1); Gm.loF = lower(LEG.f.L2); Gm.loH = lower(LEG.h.L2);
    Gm.foot = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0.1, 0, 0, -FOOT_Y + 0.04, 0.03, 0.5, 0.56) - 0.03;
      d = S.smax(d, -(y + FOOT_Y), 0.02);
      for (let k = 0; k < 4; k++) { const a = (k - 1.5) * 0.42; d = S.smin(d, S.ell(x, y, z, Math.sin(a) * 0.52, -FOOT_Y + 0.07, 0.05 + Math.cos(a) * 0.52, 0.11, 0.08, 0.09), 0.03); }
      for (const [x0, z0, s] of [[0.42, -0.25, 61], [-0.35, 0.3, 63]]) d = S.smin(d, lump(x, y, z, x0, -FOOT_Y + 0.12, z0, 0.16, s, 9), 0.03);
      return d;
    }, [-0.75, -FOOT_Y - 0.05, -0.75], [0.75, 0.25, 0.8], 0.055, (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 5, y * 5, z * 5), nail = Math.hypot(x, z) > 0.5 && z > -0.1 && y < -0.02;
      for (let i = 0; i < 3; i++) o[i] = (nail ? BONE[i] * 0.85 : HIDE[i] * 0.75) * (0.85 + (n - 0.5) * 0.3);
      const r = rime(ny, n); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RIME[i], r * 0.7);
    }, 2);
    Gm.tail = [0, 1, 2].map((i) => sculpt((x, y, z) => S.cone(x, y, z, 0, 0.04, 0, 0, -0.36, 0, 0.15 - i * 0.03, 0.12 - i * 0.03) + 0.02 * (fbm(x * 6, y * 6, z * 6) - 0.5) - (i === 2 ? Math.max(0, 0.1 - Math.hypot(x, z + 0.0)) * 0 : 0), [-0.25, -0.45, -0.25], [0.25, 0.1, 0.25], 0.04, furCol, 2));
    Gm.tuft = sculpt((x, y, z) => S.ell(x, y, z, 0, -0.25, 0, 0.12, 0.3, 0.1) - 0.05 * Math.abs(Math.sin(x * 20 + z * 13)) * c01(-y * 2), [-0.25, -0.65, -0.25], [0.25, 0.1, 0.25], 0.04, (x, y, z, nx, ny, nz, o) => { for (let i = 0; i < 3; i++) o[i] = FURD[i] * 0.9; }, 2);
    // the block of the cavern's ice it stands frozen in before the fight (its own space: the floor under the body's middle)
    Gm.block = sculpt((x, y, z) => {
      const d = lump(x / 1.1, (y - 3.6) / 1.15, z / 1.5, 0, 0, 0, 4.3, 71, 15) * 1.1;
      const c = vor(x * 0.45, y * 0.45, z * 0.45);
      return d + 0.12 * (1 - c01((c[1] - c[0]) * 3)) + 0.04 * c[2];
    }, [-6.6, -0.3, -8.6], [6.6, 10.4, 8.6], 0.16, (x, y, z, nx, ny, nz, o) => { const c = vor(x * 0.45, y * 0.45, z * 0.45), k = 0.75 + 0.25 * c[2]; o[0] = 0.7 * k; o[1] = 0.86 * k; o[2] = 0.98 * k; }, 0.6);
    // a falling icicle (from the vault): the cavern's own, or a cone of six sides
    {
      const pg = G.GFX.propGeo && G.GFX.propGeo('icicle');
      Gm.icicle = pg && pg[0] && pg[0].g ? pg[0].g : new THREE.ConeGeometry(1, 1, 6);   // (a cone one in radius and one high about its middle, point up)
    }
    // the breath: a cone from its apex (the origin) out along +z to radius 0.38 at 1, bright at the mouth and fading out
    Gm.breath = (() => {
      const g = new THREE.CylinderGeometry(0.38, 0.03, 1, 28, 8, true); g.rotateX(PI / 2); g.translate(0, 0, 0.5);
      const p = g.attributes.position, col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i), a = Math.atan2(p.getY(i), p.getX(i)), k = Math.pow(1 - z, 1.4) * (0.75 + 0.25 * Math.sin(a * 5 + z * 9)); col[i * 3] = 0.75 * k; col[i * 3 + 1] = 0.88 * k; col[i * 3 + 2] = 1 * k; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
    })();
    return (GEO = Gm);
  }

  // ================================================================ the body
  // its rim lit cold (a guardian of the dark ice must not sink into it): the light grazing its edges, its colour the variant's
  function rimOf(m, uni) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = uni;
      sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  totalEmissiveRadiance += uRim * 0.7 * pow(1.0 - abs(dot(geometryNormal, geometryViewDir)), 3.0);');
    };
    m.customProgramCacheKey = () => 'fbFrozenRim';
    return m;
  }
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint;
    const all = [], rim = { value: new THREE.Color(0x5a8cb0) };
    const mk = (tex, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.92 }); H.coat(m, tex, o); m.userData.uvk = 1; rimOf(m, rim); all.push(m); return m; };
    const M = b.M = {
      fur: mk('fur', { roughness: 1 }), hide: mk('leather', { roughness: 0.8 }), bone: mk('rock', { roughness: 0.75 }), tusk: mk('skin', { roughness: 0.45 }),
      ice: mk('ice', { roughness: 0.16, metalness: 0.05 }), chest: mk('ice', { roughness: 0.12, metalness: 0.05 }),
      heart: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, emissive: 0x8fe6ff, emissiveIntensity: 1.2 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x8fe6ff }),
      block: new THREE.MeshStandardMaterial({ color: 0xbfe6ff, vertexColors: true, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, emissive: 0x2a5a78, emissiveIntensity: 0.7 }),
      wave: new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      breath: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      glow: new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0x8fe6ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
      eyeGlow: new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0x8fe6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    M.chest.emissive.setHex(0x3fa8d8); M.chest.emissiveIntensity = 0.35;
    M.ice.emissive.setHex(0x0c2030); M.ice.emissiveIntensity = 1;
    M.all = all.concat([M.heart, M.eye, M.block, M.breath, M.glow, M.eyeGlow]); M.rim = rim;
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(KS);
    const body = joint(rk, 0, BY, 0);
    const torso = put(body, Gm.torso, M.fur), torn = put(body, Gm.torn, M.fur); torn.visible = false;
    const skL = joint(body, 0, 0, 0), skR = joint(body, 0, 0, 0); put(skL, Gm.skirtL, M.fur); put(skR, Gm.skirtR, M.fur);
    const crust = Gm.crust.map((g) => put(body, g, M.ice));
    const spikes = put(body, Gm.spikes, M.ice);
    const ribs = put(body, Gm.ribs, M.bone); ribs.visible = false;
    const chest = put(body, Gm.chest, M.chest);
    const heart = joint(body, 0, -0.45, 2.05); put(heart, Gm.heart, M.heart);
    const hGlow = new THREE.Sprite(M.glow); hGlow.scale.setScalar(2.2); hGlow.position.set(0, 0, 0.55); heart.add(hGlow);
    // neck, head, jaw, ears, tusks, trunk
    const neck = joint(body, 0, 0.55, 2.7), head = joint(neck, 0, 0.08, 0.85);
    put(head, Gm.head, M.hide); const hFur = put(head, Gm.headFur, M.fur); const skull = put(head, Gm.skull, M.bone); skull.visible = false;
    const jaw = joint(head, 0, -0.95, 0.3); put(jaw, Gm.jaw, M.hide);
    const ears = [-1, 1].map((s) => { const e = joint(head, s * 0.9, 0.05, -0.3); e.rotation.set(0.1, s * 0.35, s * 0.2); put(e, Gm.ear, M.fur); return e; });
    const eyes = [-1, 1].map((s) => { const e = put(head, Gm.eye, M.eye, s * 0.64, -0.02, 0.55); e.castShadow = false; const g = new THREE.Sprite(M.eyeGlow); g.scale.setScalar(0.55); e.add(g); return e; });
    put(head, Gm.tuskL, M.tusk); put(head, Gm.tuskR, M.tusk);
    const tr = []; { let p = joint(head, 0, -1.08, 1.25); for (let i = 0; i < TN; i++) { const j = i ? joint(tr[i - 1], 0, -TL, 0) : p; put(j, Gm.tseg[i], M.hide); if (Gm.tring[i]) put(j, Gm.tring[i], M.ice); tr.push(j); } }
    const tip = joint(tr[TN - 1], 0, -TL - 0.1, 0);
    // legs: [front left, front right, hind left, hind right] (left = +x)
    const legs = [];
    for (const [k, s] of [['f', 1], ['f', -1], ['h', 1], ['h', -1]]) {
      const D = LEG[k], hip = joint(body, s * D.hip[0], D.hip[1], D.hip[2]); hip.rotation.order = 'ZXY';
      put(hip, k === 'f' ? Gm.upF : Gm.upH, M.fur);
      const kn = joint(hip, 0, -D.L1, 0); put(kn, k === 'f' ? Gm.loF : Gm.loH, M.fur);
      const an = joint(kn, 0, -D.L2, 0); put(an, Gm.foot, M.hide);
      legs.push({ k, s, D, hip, kn, an, hp: V(s * D.hip[0], D.hip[1], D.hip[2]), ph: 0, down: true });
    }
    const tail = []; { let p = joint(body, 0, 0.35, -3.25); for (let i = 0; i < 3; i++) { const j = i ? joint(tail[i - 1], 0, -0.36, 0) : p; put(j, Gm.tail[i], M.fur); tail.push(j); } put(tail[2], Gm.tuft, M.fur, 0, -0.32, 0); }
    // what is set in the world, kept under the root so a guest's copy is shown them where the host's are: the block of ice of the
    // opening, three rings of frost, ten icicles, the breath
    const block = joint(r, 0, 0, 0); block.scale.setScalar(KS); { const m = new THREE.Mesh(Gm.block, M.block); m.renderOrder = 2; block.add(m); } block.visible = false;
    const waves = [0, 1, 2].map(() => { const n = joint(r, 0, 0, 0); n.visible = false; return n; });
    const icic = []; for (let i = 0; i < 10; i++) { const n = joint(r, 0, 0, 0), m = new THREE.Mesh(Gm.icicle, M.ice); m.scale.set(0.34, 2.8, 0.34); m.rotation.x = PI; m.position.y = 1.4; m.castShadow = true; m.frustumCulled = false; n.add(m); n.visible = false; icic.push(n); }
    const breath = new THREE.Mesh(Gm.breath, M.breath); breath.visible = false; breath.frustumCulled = false; breath.renderOrder = 8; r.add(breath);
    const J = { rk, body, torso, torn, skL, skR, crust, spikes, ribs, chest, heart, hGlow, neck, head, hFur, skull, jaw, ears, eyes, tr, tip, legs, tail, block, waves, icic, breath };
    J.hits = [
      { n: body, r: 1.75, part: 'body', o: V(0, 0.25, -1.45) },
      { n: body, r: 1.45, part: 'body', o: V(0, 0.1, 0.35) },
      { n: body, r: 1.25, part: 'body', o: V(0, 1.2, 0.95) },
      { n: neck, r: 0.95, part: 'body', o: V(0, 0.15, 0.1) },
      { n: head, r: 1.05, part: 'body', o: V(0, 0.25, 0.05) },
      { n: head, r: 0.6, part: 'body', o: V(0, -0.75, 0.85) },
      { n: tr[3], r: 0.36, part: 'body', o: V(0, -0.2, 0) }, { n: tr[6], r: 0.28, part: 'body', o: V(0, -0.2, 0) },
      { n: eyes[0], r: 0.24, part: 'head' }, { n: eyes[1], r: 0.24, part: 'head' },
    ];
    for (const l of legs) J.hits.push({ n: l.hip, r: 0.62, part: 'body', o: V(0, -l.D.L1 * 0.45, 0) }, { n: l.kn, r: 0.5, part: 'body', o: V(0, -l.D.L2 * 0.5, 0) });
    for (const h of J.hits) h.r *= KS;
    return J;
  }

  // ---------------- posing ----------------
  // the pose aimed at this frame (the stance, overridden by what it does) and the one shown, eased toward it
  //  bh, bz: the body raised / forward; bp, br, byw: its pitch (+ nose down), roll, twist; nk, nyw: the neck down / turned; hp, hr: the
  //  head down / rolled; jaw: open; tb: the trunk's root (- forward), tc: its curl along (+ under), tw: swung aside; ear: spread;
  //  fl: the front feet lifted (rearing), ffz / hfz: the front / hind feet forward; hrt: the heart's flare
  const POSE0 = { bh: 0, bz: 0, bp: 0.04, br: 0, byw: 0, nk: 0.18, nyw: 0, hp: 0.12, hr: 0, jaw: 0.04, tb: -0.12, tc: 0.95, tw: 0, ear: 0, fl: 0, ffz: 0, hfz: 0, hrt: 0, tail: 0 };
  const ANG = { byw: 1, nyw: 1 };
  function anim(b, dt) {
    const J = b.J, s = b.ps, c = b.pc, rate = b.pr || 6;
    for (const k in s) {
      if (typeof s[k] !== 'number') continue;
      if (c[k] === undefined || !dt) { c[k] = s[k]; continue; }
      const d = ANG[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k];
      c[k] += d * Math.min(1, dt * rate);
    }
    const t = b.t, mv = Math.min(1, b.mv || 0), run = b.run || 0, breath = Math.sin(t * 1.1) * 0.03;
    // the gait: a walk on four feet in turn (hind left, fore left, hind right, fore right), each foot a quarter behind the last
    const S = lerp(2.4, 3.6, run), duty = lerp(0.68, 0.5, run);
    const lift = 0.5 * mv, bob = mv * (0.06 + 0.06 * run) * Math.cos((b.walk || 0) * PI * 4);
    J.body.position.set(0, BY + c.bh + bob + breath * 0.5, c.bz);
    J.body.rotation.set(c.bp + breath * 0.3 + Math.sin((b.walk || 0) * PI * 2) * 0.02 * mv, c.byw, c.br + Math.sin((b.walk || 0) * PI * 2) * 0.035 * mv);
    J.neck.rotation.set(c.nk + breath * 0.6, c.nyw, 0);
    J.head.rotation.set(c.hp + Math.sin(t * 0.7) * 0.02, Math.sin(t * 0.43) * 0.05 * (1 - mv) * (b.act ? 0 : 1), c.hr);
    J.jaw.rotation.x = c.jaw;
    J.ears.forEach((e, i) => { const sd = i ? 1 : -1; e.rotation.set(0.1, sd * (0.35 + c.ear + 0.05 * Math.sin(t * 0.8 + i)), sd * 0.2); });
    for (let i = 0; i < TN; i++) {
      const sw = Math.sin(t * 1.25 - i * 0.55) * (0.05 + 0.04 * mv);
      J.tr[i].rotation.set(i === 0 ? c.tb : c.tc / (TN - 1) + sw * 0.6, (i === 0 ? c.tw : c.tw * 0.25) + Math.sin(t * 0.9 - i * 0.5) * 0.05, 0);
    }
    J.tail.forEach((j, i) => j.rotation.set(0.35 + i * 0.12 + c.tail, Math.sin(t * 1.6 + i) * 0.18, 0));
    J.skL.rotation.set(0, 0, -0.04 - Math.sin(t * 1.3) * 0.015 + mv * 0.03 * Math.sin((b.walk || 0) * PI * 4));
    J.skR.rotation.set(0, 0, 0.04 + Math.sin(t * 1.3 + 1) * 0.015 - mv * 0.03 * Math.sin((b.walk || 0) * PI * 4 + 1));
    { const k = 1 + 0.06 * Math.sin(t * (b.phase >= 3 ? 7 : 4.5)) + 0.35 * c.hrt; J.heart.scale.setScalar(k); }
    // the feet: where each stands (the root's space), lifted on its swing; the front ones drawn up when it rears
    J.rk.updateMatrixWorld(true);
    const ph0 = [0.25, 0.75, 0, 0.5];
    for (let i = 0; i < 4; i++) {
      const l = J.legs[i], D = l.D, front = l.k === 'f';
      let p = ((b.walk || 0) + ph0[i]) % 1, fz = 0, fy = 0;
      if (p < duty) fz = S * (0.5 - p / duty); else { const u = (p - duty) / (1 - duty); fz = S * (-0.5 + sm(u)); fy = Math.sin(u * PI) * lift; }
      const down = p < duty;
      if (down && !l.down && mv > 0.3 && dt) b.footfall(l);
      l.down = down;
      _v.set(l.s * D.st[0], FOOT_Y + fy, D.st[1] + fz * mv + (front ? c.ffz : c.hfz));
      if (front && c.fl > 0.01) {
        _w.copy(l.hp); J.body.localToWorld(_w); J.rk.worldToLocal(_w);
        _u.set(_w.x, _w.y - 1.55, _w.z + 0.75); _v.lerp(_u, c.fl);
      }
      J.rk.localToWorld(_v); J.body.worldToLocal(_v); _v.sub(l.hp);
      const rz = Math.atan2(_v.x, -_v.y), vy = -Math.hypot(_v.x, _v.y), vz = _v.z;
      const L1 = D.L1, L2 = D.L2, d = Math.min(L1 + L2 - 0.02, Math.max(0.3, Math.hypot(vy, vz)));
      const phi = Math.atan2(-vz, -vy), a = Math.acos(c01((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))), kb = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
      l.hip.rotation.set(phi - a, 0, rz); l.kn.rotation.x = PI - kb; l.an.rotation.x = -(phi - a) - (PI - kb) - J.body.rotation.x;
    }
  }

  // ================================================================ the guardian
  let Beast = null;
  function define() {
    const BS = G.bosses;
    Beast = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 3.6, speed: SPEED[0], stride: 2.4, attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = PH;
        this.bloodColor = 0x9fd8f0;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 6;
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor, radius: 3, height: 5 });
        this.main.dmgMul = () => (this.state === 'stunned' ? DOWN_K : 1);
        // the ice over the heart: a mark with health of its own (what it takes is taken off the guardian as well, update)
        const ch = Math.round(this.maxHp * CHEST);
        this.chestP = this.part({ name: '胸の氷', shared: false, hp: ch, maxHp: ch, hitW: [{ n: this.J.body, r: 0.72 * KS, part: 'head', o: V(0, -0.45, 2.72) }], radius: 0.7, height: 1.2, blood: 0xbfe8ff });
        this.chestP.die = () => false; this.chHp = ch;
        // the heart: open only while its ice is broken (and for good in the last phase)
        this.heartP = this.part({ name: '心臓', hitW: [{ n: this.J.heart, r: 0.6 * KS, part: 'head' }], radius: 0.6, height: 1.0, blood: 0xbfe8ff });
        this.heartP.dmgMul = () => HEART_K * (this.state === 'stunned' ? DOWN_K : 1);
        this.heartP.untargetable = true;
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        this.yaw = 0; this.yOff = 0; this.seen = {}; this.speedK = 1; this.vk = 0; this.walk = 0; this.run = 0; this.openT = 0; this.stunT = 0;
        this.patches = []; this.areas = []; this.falls = []; this.rings = []; this.flinchT = 0; this.hpSeen = this.hp; this.dropped = 0;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      anim0() { this.mv = 0; anim(this, 0); this.updateHits(); }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.fur.color.setHex(v.fur); M.hide.color.setHex(v.hide); M.ice.color.setHex(v.ice); M.chest.color.setHex(v.ice); M.bone.color.setHex(v.bone); M.tusk.color.setHex(v.tusk);
        M.heart.emissive.setHex(v.glow); M.eye.color.setHex(v.glow); M.glow.color.setHex(v.glow); M.eyeGlow.color.setHex(v.glow); M.chest.emissive.setHex(v.glow);
        M.rim.value.setHex(v.rim); M.block.color.setHex(v.ice);
        this.lookPh = -1;
      }
      // the line under its bar: while it winds up a move, how to get out of it (a guest is sent this line as well)
      phaseText() {
        if (this.state === 'intro' || this.dead) return '';
        if (this.act && this.act.say) return this.act.say;
        if (this.state === 'stunned') return '💫 倒れた — 心臓を撃て';
        if (this.chestOut || this.phase >= 3) return '❄ 心臓が露出 — 撃て';
        return '❄ 胸の氷と目が弱点';
      }
      // a hint the first time each move is seen (and the line under the bar for its length)
      hint(a, id, text) { a.say = text; if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      tipW(out) { return this.J.tip.getWorldPosition(out || V()); }
      headW(out) { return this.J.head.localToWorld((out || V()).set(0, -0.4, 1.0)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos, 'ice'); }
      end(cd) { this.act = null; this.run = 0; this.cd = cd ?? [1.2, 1.0, 0.75][this.phase - 1] / this.speedK; }
      footfall(l) {
        if (this._pup) return;
        const p = l.an.getWorldPosition(_u); p.y = 0.1;
        G.fx.dust(p.clone(), UP, 0xc8d8e4, this.run ? 4 : 2); if (Math.random() < 0.3) G.sfx.frostCrack(0.2);
        G.sfx.rumble(0.18, this.run ? 0.35 : 0.22); if (this.run) Pl().addShake(0.06);
      }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        Object.assign(this.ps, POSE0); this.pr = 6; this.mv = 0;
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt;
        // what the chest's ice took is taken off the guardian too; broken, it goes down and the heart lies open
        const ch = this.chestP;
        if (this.chMx !== ch.maxHp) { this.chMx = ch.maxHp; this.chHp = ch.hp; } // (its health set anew from outside: made harder for more players after it was built)
        if (ch.hp < this.chHp) { const dd = this.chHp - Math.max(0, ch.hp); this.chHp = Math.max(0, ch.hp); if (this.state !== 'intro') this.hp = this.toGate(Math.max(1, this.hp - dd)); }
        if (ch.hp <= 0 && this.phase < 3 && !this.chestOut && this.state !== 'intro' && this.state !== 'shift') this.breakChest(STUN, 'shot');
        if (this.openT > 0) this.openT -= dt;
        if (this.chestOut && this.phase < 3 && !(this.openT > 0) && this.state === 'fight') this.refreeze();
        this.J.chest.visible = this.phase < 3 && !this.chestOut;
        const open = this.phase >= 3 || this.chestOut;
        this.main.invuln = this.state === 'intro'; ch.invuln = this.state === 'intro' || open; ch.untargetable = open;
        this.heartP.untargetable = !open; this.heartP.invuln = this.state === 'intro';
        // a heavy blow taken shakes it (a flinch of the head and body, the move goes on)
        if (this.hp < this.hpSeen) { this.dropped += this.hpSeen - this.hp; if (this.dropped > this.maxHp * 0.035) { this.dropped = 0; this.flinchT = 0.4; } }
        this.hpSeen = this.hp; this.dropped = Math.max(0, this.dropped - this.maxHp * 0.02 * dt);
        this.tickFalls(dt); this.tickRings(dt); this.tickPatches(dt);
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stunned') this.updStun(dt);
        else if (!this.act) {
          if (this.phase < 3 && this.hp / this.maxHp <= PH[this.phase - 1]) this.beginShift(this.phase + 1);
          else {
            const dh = this.playerDistH(), y0 = this.yaw;
            this.face(Pp.pos, dt, 1.6);
            if (dh > 6) { const l = dh || 1; this.groundMove((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, SPEED[this.phase - 1] * this.speedK, dt, this.S.radius); this.mv = 1; this.walk += dt * SPEED[this.phase - 1] * this.speedK * 0.68 / 2.4; }
            else { const tr = Math.abs(U.wrapAngle(this.yaw - y0)) / Math.max(dt, 1e-4); if (tr > 0.25) { this.mv = 0.35; this.walk += dt * 0.6; } }
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.runAct(dt);
        if (this.flinchT > 0) { this.flinchT -= dt; const k = Math.sin(c01(this.flinchT / 0.4) * PI); this.ps.hp -= 0.3 * k; this.ps.nk -= 0.15 * k; this.ps.br += 0.06 * k; this.ps.ear += 0.4 * k; this.pr = Math.max(this.pr, 9); }
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.updateHits();
        this.bar();
      }
      choose(dh) {
        const rank = G.bosses.diffRank ? G.bosses.diffRank() : 1, free = !G.bosses.bigFree || G.bosses.bigFree(this);
        let list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
        if (!list.length && free && G.bosses.standY() > 0.5) list = ATTACKS.filter((a) => a.id === 'icicles'); // (on a ledge its tusks and trunk do not get to, before its breath wakes: the ice is brought down on them)
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.id === this.last ? 0.2 : 1) * (a.id === this.last2 ? 0.6 : 1) * (a.heavy && G.bosses.heavyMul ? G.bosses.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last2 = this.last; this.last = pick.id;
        const a = Object.assign({ t: 0, step: 0 }, pick); if (pick.winds) a.wind = pick.winds[Math.min(this.phase, pick.winds.length) - 1];
        this.act = G.bosses.fair ? G.bosses.fair(a, this) : a;
      }
      runAct(dt) {
        const a = this.act; G.fx.teleK = this.atkRate();
        try {
          a.t += dt * this.atkRate();
          const f = this['a_' + a.id];
          if (!f || f.call(this, a, dt)) this.end();
        } finally { G.fx.teleK = 1; }
      }
      attackList() { return ATTACKS.map((a) => a.id); }
      forceAttack(i) { const a = ATTACKS[i]; if (!a) return; this.act = Object.assign({ t: 0, step: 0 }, a); }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 牙の薙ぎ払い: the head swung out to one side and low, the tusks dragged across its front at the height of your knees (jump);
      // in the last phase it comes back the other way
      a_sweep(a, dt) {
        const s = this.ps, W = a.wind || (this.phase >= 3 ? 0.8 : 0.95), SW = 0.5, dir = a.rev ? -1 : 1, fy = this.swingY(a, W), R = fy > 0.5 ? 8 : 7; // (fy: the floor the tusks go over, theirs: bosses.js; R: as far as they get - farther with the head held up to a ledge)
        // (its warning: the sector the tusks go through, about it, turning with it)
        if (!a.tele) { a.tele = G.fx.telegraph(this.pos, R, W - a.t, 0xff5030, [this.yaw, 1.6]); G.sfx.attackWind(this.pos, true); this.hint(a, 'sweep', '⚠ 牙の薙ぎ払い — 跳べ'); } else if (a.t < W) G.fx.teleMove(a.tele, this.pos, this.yaw);
        if (a.t < W) {
          this.face(Pl().pos, dt, 2.5);
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { bh: (-0.35 + fy * BU) * k, bp: 0.12 * k, br: 0.08 * k * dir, byw: 0.3 * k * dir, nk: lerp(0.18, 0.5 - fy * NU, k), nyw: 0.75 * k * dir, hp: lerp(0.12, 0.35, k), hr: 0.25 * k * dir, tc: 1.5, tb: 0.1, ear: 0.3 * k, ffz: 0.4 * k, hfz: -0.2 * k });
          this.pr = 5; return false;
        }
        const k = sm(c01((a.t - W) / SW)), ang = lerp(0.75, -0.85, k) * dir;
        Object.assign(s, { bh: -0.45 + fy * BU, bp: 0.16, br: -0.08 * dir * (k * 2 - 1), byw: lerp(0.3, -0.35, k) * dir, nk: 0.55 - fy * NU, nyw: ang, hp: 0.4, hr: lerp(0.25, -0.3, k) * dir, tc: 1.6, tb: 0.15, ear: 0.5, ffz: 0.4, hfz: -0.2 });
        this.pr = 26;
        const g = this.J.head.localToWorld(V(0, -1.6, 0.9)), tp = this.J.head.localToWorld(V(0, -1.5, 3.3));
        this.each(a, 0, { hitP: false, _sw: null }, () => { if (!a.hitP && a.t < W + SW + 0.06 && this.swung(a, g, tp, 1.9) && this.swept(a, 0.55)) { // (the tusks, both of them; they take 0.15 s to go by, and the heavy one's low jump lasts it)
          a.hitP = true; const P = Pl(), f = this.fwd(); this.hit(DM.sweep, 'melee', this.pos.clone()); P.vel.x += -f.z * 10 * dir; P.vel.z += f.x * 10 * dir; P.vel.y = Math.max(P.vel.y, 4); } });
        if (!a.done && k > 0.45) {
          a.done = true;
          const f = this.fwd();
          G.sfx.whoosh(0.8, 0.6); G.sfx.monster(this.pos, 'roar', 0.5, 0.5);
          G.vfx.slash(this.pos.clone().setY(fy + 0.5), f, R, 2.8, 0xd8f0ff, { tilt: 0.05 * dir, dur: 0.2, r0: 3, cw: dir < 0 });
          for (let i = 0; i < 6; i++) { const an = this.yaw + lerp(-1.3, 1.3, i / 5); G.fx.dust(V(this.pos.x + Math.sin(an) * 5, 0.3, this.pos.z + Math.cos(an) * 5), UP, 0xd8e8f0, 3); }
        }
        if (a.t > W + SW && this.phase >= 3 && !a.rev) { this.act = Object.assign({}, a, { t: W - 0.45, wind: W, rev: true, done: false, hitP: false, _sw: null, tele: null, fy: undefined }); return false; }
        return a.t > W + SW + 0.75;
      }
      // 牙の突き上げ: head down, tusks levelled, a lunge and a heave up - straight ahead of it, a narrow lane (step aside)
      a_gore(a, dt) {
        const s = this.ps, W = a.wind || 0.85, TH = 0.28;
        if (!a.dir) { a.dir = this.fwd(); a.from = this.pos.clone(); G.fx.teleLine(this.pos.clone().setY(0), this.pos.clone().addScaledVector(a.dir, 10).setY(0), 3.6, W, 0xff4020); G.sfx.attackWind(this.pos, true); this.hint(a, 'gore', '⚠ 牙の突き上げ — 横へ'); }
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.85);
          Object.assign(s, { bh: -0.5 * k, bz: -0.5 * k, bp: 0.2 * k, nk: lerp(0.18, 0.7, k), hp: lerp(0.12, 0.45, k), tc: 1.8, tb: 0.35, ear: 0.5 * k, ffz: 0.3, hfz: -0.4 * k, tail: 0.3 * k });
          this.pr = 5; return false;
        }
        const k = seg(a.t, W, W + TH), k2 = seg(a.t, W + TH, W + TH + 0.5);
        if (a.t < W + TH) { this.pos.addScaledVector(a.dir, dt * this.atkRate() * 6); }
        Object.assign(s, { bh: lerp(-0.5, 0.35, k) - 0.35 * k2, bz: lerp(-0.5, 0.9, k) - 0.9 * k2, bp: lerp(0.2, -0.28, k) + 0.28 * k2, nk: lerp(0.7, -0.35, k) + 0.5 * k2, hp: lerp(0.45, -0.5, k) + 0.6 * k2, tc: lerp(1.8, 0.4, k), tb: lerp(0.35, -0.6, k), jaw: 0.3 * k, ear: 0.6, ffz: 0.3 + 0.6 * k, hfz: -0.2, tail: 0.3 });
        this.pr = a.t < W + TH ? 22 : 7;
        if (!a.done && k > 0.6) {
          a.done = true; const P = Pl();
          G.sfx.whoosh(0.5, 0.9); G.sfx.monster(this.pos, 'roar', 0.55, 0.6); Pl().addShake(0.25);
          this.each(a, 0, {}, () => { const v = P.pos.clone().sub(a.from).setY(0), along = v.dot(a.dir), side = Math.abs(v.x * a.dir.z - v.z * a.dir.x); if (along > 0 && along < 10 && side < 1.8 && P.pos.y < 3.6) { this.hit(DM.gore, 'melee', this.pos.clone()); P.vel.addScaledVector(a.dir, 7); P.vel.y = Math.max(P.vel.y, 9); } });
          G.fx.dust(this.pos.clone().addScaledVector(a.dir, 6).setY(0.3), UP, 0xd8e8f0, 8);
        }
        return a.t > W + TH + 0.65;
      }
      // 鼻の叩きつけ: the trunk reared up and back over the head, then brought down where you stand; the floor freezes there (step
      // out of the mark, then keep off the ice)
      a_trunk(a, dt) {
        const s = this.ps, W = a.wind || 1.0, DN = 0.18;
        if (!a.c) {
          const P = Pl(); a.c = V(); this.aimTrunk(a.c, P.pos);
          a.tele = G.fx.telegraph(a.c, 2.6, W, 0xff4020); G.sfx.attackWind(this.pos, true); this.hint(a, 'trunk', '⚠ 鼻の叩きつけ — 印から出ろ');
        }
        if (a.t < W) {
          if (a.t < W * 0.6) { this.face(Pl().pos, dt, 2.4); this.aimTrunk(a.c, Pl().pos); G.fx.teleMove(a.tele, a.c); }
          else a.ty = this.floorOf(); // (ty: what it comes down on)
          const k = seg(a.t, 0, W * 0.85);
          Object.assign(s, { bh: 0.2 * k, bp: -0.1 * k, nk: lerp(0.18, -0.35, k), hp: lerp(0.12, -0.45, k), tb: lerp(-0.12, -2.6, k), tc: lerp(0.95, -1.6, k), jaw: 0.35 * k, ear: 0.6 * k, hfz: -0.3 * k });
          this.pr = 5; return false;
        }
        const k = c01((a.t - W) / DN), back = seg(a.t, W + DN + 0.45, W + DN + 1.0);
        Object.assign(s, { bh: lerp(0.2, -0.3 + (a.ty || 0) * BU * 0.6, k) + 0.3 * back, bp: lerp(-0.1, 0.2, k) - 0.2 * back, nk: lerp(-0.35, 0.65 - (a.ty || 0) * TU, k) - 0.45 * back, hp: lerp(-0.45, 0.5, k) - 0.35 * back, tb: lerp(-2.6, -0.9, k) + 0.75 * back, tc: lerp(-1.6, 0.2, k) + 0.75 * back, jaw: 0.1, ffz: 0.3 * k, hfz: -0.3 });
        this.pr = k < 1 ? 40 : 8;
        if (k >= 1 && !a.done) {
          a.done = true; const P = Pl(), c = a.c.clone(); c.y = this.landY(c);
          G.fx.explosion(c.clone().setY(c.y + 0.3), 2, 0xbfe8ff, { decal: false, noRing: true }); G.fx.sparks(c.clone().setY(c.y + 0.4), UP, 16, 0xe0f4ff, 6);
          G.vfx.spikes(G.vfx.ringPts(c.clone(), 1.8, 7), { kind: 'ice', r: 0.5, h: 1.0, n: 1, dur: 0.9 });
          G.sfx.ice(c); G.sfx.explosion(c, 0.8); P.addShake(0.45);
          this.area(() => { if (hd(P.pos, c) < 2.6 && this.over() < 2.5) { this.hit(DM.trunk, 'aoe', c); P.vel.y = Math.max(P.vel.y, 5); } });
          this.freezeAt(c, 2.6, this.phase >= 2 ? 9 : 6.5);
        }
        return a.t > W + DN + 1.05;
      }
      // where the trunk can reach: toward p, the beast's own reach at most (it leans in for the rest)
      aimTrunk(out, p) {
        const f = this.fwd(), d = Math.min(9, Math.max(4, hd(p, this.pos)));
        const dx = p.x - this.pos.x, dz = p.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
        out.set(this.pos.x + (dx / l * 0.6 + f.x * 0.4) * d, 0, this.pos.z + (dz / l * 0.6 + f.z * 0.4) * d);
        if (l < 9) { out.x = p.x; out.z = p.z; }
        const w = this.world; out.x = U.clamp(out.x, 2, w.W - 2); out.z = U.clamp(out.z, 2, (w.arenaD || w.D) - 2);
        return out;
      }
      // 踏み鳴らし: up on the hind legs, a trumpet, and down with all its weight: lanes of ice spikes run out from its feet toward
      // you (leave them) and a shock goes round its feet (jump it). The last phase stamps twice
      a_stomp(a, dt) {
        const s = this.ps, W = a.wind || 1.15, DN = 0.22, n = this.phase >= 2 ? 5 : 3, L = 24;
        if (!a.lanes) {
          const P = Pl(), base = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), w = this.world;
          a.lanes = []; a.lh = false; a.qc = this.pos.clone().addScaledVector(this.fwd(), 1.8).setY(0); G.fx.telegraph(a.qc, 3.2, W + DN - a.t, 0xff4020); // (under the feet as they come down)
          for (let i = 0; i < n; i++) {
            const an = base + (i - (n - 1) / 2) * (n > 3 ? 0.32 : 0.42), d = V(Math.sin(an), 0, Math.cos(an)), from = this.pos.clone().addScaledVector(d, 3).setY(0);
            let len = L; for (let q = 1; q <= L; q += 1.5) { const x = from.x + d.x * q, z = from.z + d.z * q; if (!inHall(w, x, z, 1.5) || !floorOK(x, z)) { len = q - 1.5; break; } }
            const to = from.clone().addScaledVector(d, Math.max(2, len));
            G.fx.teleLine(from, to, 2.4, W + DN - a.t, 0xff4020);
            a.lanes.push({ from, d, len: Math.max(2, len), front: 0, sp: 0 });
          }
          G.sfx.attackWind(this.pos, true); this.hint(a, 'stomp', '⚠ 踏み鳴らし — 列から出ろ・足元は跳べ');
        }
        if (a.t < W) {
          this.face(Pl().pos, dt, 1.2);
          const k = seg(a.t, 0, W * 0.75);
          Object.assign(s, { bh: 0.9 * k, bz: -0.4 * k, bp: -0.5 * k, nk: lerp(0.18, -0.3, k), hp: lerp(0.12, -0.5, k), tb: lerp(-0.12, -2.3, k), tc: lerp(0.95, -0.8, k), jaw: 0.5 * k, ear: 0.9 * k, fl: k, hfz: 0.35 * k, tail: 0.4 * k });
          if (!a.call && a.t > W * 0.55) { a.call = true; this.trumpet(); }
          this.pr = 4; return false;
        }
        const k = c01((a.t - W) / DN), back = seg(a.t, W + DN + 0.5, W + DN + 1.1);
        Object.assign(s, { bh: lerp(0.9, -0.45, k) + 0.45 * back, bz: lerp(-0.4, 0.3, k) - 0.3 * back, bp: lerp(-0.5, 0.18, k) - 0.18 * back, nk: lerp(-0.3, 0.6, k) - 0.4 * back, hp: lerp(-0.5, 0.4, k) - 0.3 * back, tb: -0.6, tc: 0.4, jaw: 0.2, fl: 1 - k, hfz: 0.35 - 0.35 * back });
        this.pr = k < 1 ? 30 : 8;
        if (k >= 1 && !a.down) {
          a.down = true; a.t0 = a.t; const P = Pl(), c = a.qc;
          G.fx.explosion(c.clone().setY(0.3), 2.4, 0xbfe8ff, { decal: false, noRing: true }); G.fx.dust(c.clone().setY(0.3), UP, 0xd8e8f0, 20);
          G.sfx.explosion(c, 1.3); G.sfx.frostBreak(); P.addShake(0.7);
          // (a jump goes over it. One stamp, one blow: it threw you up, and the ring and the rows came under you as you fell)
          this.ringFrom(c, 9, 14, DM.quake, 0); const w = this.rings[0];
          this.area(() => { if (hd(P.pos, c) < 3.2 && this.over() < 0.7) { w.hit = a.lh = true; this.hit(DM.quake, 'aoe', c); P.vel.y = Math.max(P.vel.y, 5); } }, w, 0, { hit: false }, 0.7, a, { lh: false });
        }
        if (a.down) {
          const T = (a.t - a.t0), P = Pl();
          for (const l of a.lanes) {
            const f = Math.min(l.len, T * 17);
            while (l.sp < f) { const q = l.sp; l.sp += 1.6; const p = l.from.clone().addScaledVector(l.d, q); p.y = this.landY(p); G.vfx.spikes([p], { kind: 'ice', r: 0.9, h: 2.2, n: 2, dur: 1.4 }); if (Math.random() < 0.35) G.fx.sparks(p.clone().setY(p.y + 0.6), UP, 3, 0xe0f4ff, 4); }
            const w = this.rings[0]; this.area(() => { if (a.lh || w.hit || !(this.over() < 1.6)) return; // (one of the rows, once: side by side near its feet they lie over one another)
              const v = P.pos.clone().sub(l.from), al = v.x * l.d.x + v.z * l.d.z, sd = Math.abs(v.x * l.d.z - v.z * l.d.x); if (al > 0 && al < f && al > f - 3 && sd < 1.4) { a.lh = w.hit = true; this.hit(DM.lane, 'aoe', P.pos.clone()); P.vel.y = Math.max(P.vel.y, 7); } }, w, 0, { hit: false }, undefined, a, { lh: false });
          }
          if (!a.ice && T > 0.1) { a.ice = true; G.sfx.ice(this.pos); }
          if (this.phase >= 3 && !a.again && T > 1.1) { this.act = Object.assign({}, a, { t: W * 0.55, again: true, lanes: null, down: false, call: true, ice: false, say: a.say }); return false; }
        }
        return a.down && a.t - a.t0 > Math.max(1.5, L / 17 + 0.3);
      }
      // 突進: the head down, a forefoot scraping, then the whole weight at you along a line. Stopped by a wall or a pillar, it is
      // knocked senseless and the ice over its heart breaks. In the last phase, a second charge
      a_charge(a, dt) {
        const s = this.ps, W = a.wind || 1.05, SP = 15.5, w = this.world;
        if (!a.dir) {
          const P = Pl(); a.dir = P.pos.clone().sub(this.pos).setY(0); a.dir.normalize();
          let L = Math.min(40, hd(P.pos, this.pos) + 10);
          const h = w.raycast ? w.raycast(V(this.pos.x, 1.6, this.pos.z), a.dir, L + 3, { bars: true }) : null; a.wall = !!(h && h.t < L + 3); if (h && h.t < L + 3) L = Math.max(4, h.t - this.S.radius + 0.6);
          for (let q = 3; q < L; q += 1) { const x = this.pos.x + a.dir.x * q, z = this.pos.z + a.dir.z * q; if (!floorOK(x, z) || !inHall(w, x, z, this.S.radius)) { L = Math.max(3, q - 2); a.wall = false; break; } }
          a.L = L; a.from = this.pos.clone(); a.yaw = Math.atan2(a.dir.x, a.dir.z);
          G.fx.teleLine(this.pos.clone().setY(0), this.pos.clone().addScaledVector(a.dir, L + 3).setY(0), 4.8, W - a.t, 0xff4020); // (the second run begins part of the way into its wind-up)
          G.sfx.attackWind(this.pos, true); this.hint(a, 'charge', '⚠ 突進 — 横へ・壁や柱に当てろ');
        }
        this.yaw += U.wrapAngle(a.yaw - this.yaw) * Math.min(1, dt * 6);
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.6), sc = Math.sin(a.t * 16) * seg(a.t, W * 0.3, W * 0.9);
          Object.assign(s, { bh: -0.4 * k, bz: -0.35 * k, bp: 0.22 * k, nk: lerp(0.18, 0.6, k), hp: lerp(0.12, 0.3, k), tc: 1.9, tb: 0.4, ear: 0.9 * k, ffz: 0.5 * k + 0.35 * sc * (sc > 0 ? 1 : 0), hfz: -0.45 * k, tail: 0.6 * k });
          if (!a.call && a.t > W * 0.4) { a.call = true; this.trumpet(); }
          if (Math.random() < dt * 8 && a.t > W * 0.3) G.fx.dust(this.pos.clone().addScaledVector(this.fwd(), 2).setY(0.2), UP, 0xd8e8f0, 2);
          this.pr = 6; return false;
        }
        if (!a.stop) {
          const go = Math.min(SP * dt * this.atkRate(), a.L - hd(this.pos, a.from));
          const x0 = this.pos.x, z0 = this.pos.z, blocked = go > 0 ? this.groundMove(a.dir.x, a.dir.z, go / dt, dt, this.S.radius) : null;
          if (go > 0 && dt > 0) a.held = Math.hypot(this.pos.x - x0, this.pos.z - z0) < go * 0.3 ? (a.held || 0) + dt : 0; // (against the hall's own edge, which nothing calls a wall: the run ends there)
          this.mv = 1; this.run = 1; this.walk += dt * SP * 0.5 / 3.6;
          Object.assign(s, { bh: -0.25, bp: 0.14, nk: 0.55, hp: 0.25, tc: 1.9, tb: 0.45, ear: 1, tail: 0.6 });
          this.pr = 8;
          this.each(a, 0, { hitP: false }, () => { const P = Pl(), v = P.pos.clone().sub(this.pos).setY(0), al = v.dot(a.dir), sd = Math.abs(v.x * a.dir.z - v.z * a.dir.x);
          if (!a.hitP && al > -1 && al < 6.5 && (P.pos.x - a.from.x) * a.dir.x + (P.pos.z - a.from.z) * a.dir.z < a.L + 3.4 && sd < 2.4 && P.pos.y < 3.3) { // (not past the lane's end)
            a.hitP = true; this.hit(DM.charge, 'melee', this.pos.clone()); const sg = (v.x * a.dir.z - v.z * a.dir.x) > 0 ? 1 : -1; P.vel.x += a.dir.z * 11 * sg + a.dir.x * 8; P.vel.z += -a.dir.x * 11 * sg + a.dir.z * 8; P.vel.y = Math.max(P.vel.y, 6); } });
          if (Math.random() < dt * 10) G.fx.dust(this.pos.clone().setY(0.2), UP, 0xd8e8f0, 3);
          if (blocked || a.held > 0.12 || hd(this.pos, a.from) >= a.L - 0.05) {
            a.stop = a.t;
            if (blocked || (a.wall && hd(this.pos, a.from) >= a.L - 0.2)) { this.crash(); return false; }
          }
          return false;
        }
        // run out: the feet skid, the head comes up
        const k = seg(a.t, a.stop, a.stop + 0.6);
        Object.assign(s, { bh: -0.25 + 0.25 * k, bp: 0.14 - 0.2 * k * (1 - k) * 4, nk: lerp(0.55, 0.1, k), hp: 0.1, tc: 1.2, tb: 0, ear: 0.6, ffz: 0.6 * (1 - k) });
        if (a.t - a.stop < 0.3 && Math.random() < dt * 20) G.fx.dust(this.pos.clone().addScaledVector(a.dir, 2).setY(0.2), UP, 0xd8e8f0, 3);
        if (this.phase >= 3 && !a.again && a.t > a.stop + 0.45) { this.act = { id: 'charge', k: 'charge', onto: a.onto, t: W * 0.35, step: 0, again: true, call: true, say: a.say }; return false; }
        return a.t > a.stop + 0.7;
      }
      // 吹雪の息: the beast draws in the cold, the frost sucked into its trunk, then breathes it out along a cone that follows you
      // slowly (get behind a pillar, or round behind it)
      a_breath(a, dt) {
        const s = this.ps, W = a.wind || 1.45, DUR = this.phase >= 3 ? 2.6 : 2.1, R = 16, HALF = 0.36, AIM = 0.15, J = this.J; // (AIM: where it will blow is set, and shown, this early)
        if (!a.go) { a.go = true; a.aim = this.yaw; G.sfx.attackWind(this.pos, true); this.hint(a, 'breath', '⚠ 吹雪の息 — 柱の陰か背後へ'); G.sfx.hiss && G.sfx.hiss(this.pos, W); }
        if (a.t < W) {
          if (a.t < AIM) { this.face(Pl().pos, dt, 2); a.aim = this.yaw; }
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { bh: 0.25 * k, bp: -0.14 * k, nk: lerp(0.18, -0.15, k), hp: lerp(0.12, -0.25, k), tb: lerp(-0.12, -1.25, k), tc: lerp(0.95, -0.4, k), jaw: 0.25 * k, ear: 0.7 * k, hrt: 0.5 * k });
          if (Math.random() < dt * 14) { const tp = this.tipW(), off = V(U.rand(-3, 3), U.rand(0, 2), U.rand(-3, 3)); G.fx.dust(tp.clone().add(off), off.clone().negate().normalize(), 0xe8f4ff, 1); }
          if (!a.fan && a.t >= AIM) { a.fan = true; G.vfx.fan(this.pos.clone().setY(0), this.fwd(), R, HALF, (W - AIM) * 0.5 / this.atkRate(), {}); } // (run out to its reach well before it blows)
          this.pr = 5; return false;
        }
        const t = a.t - W;
        if (t < DUR) {
          // the cone turns after you, slowly
          const P = Pl(), want = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), dy = U.wrapAngle(want - a.aim);
          a.aim += Math.sign(dy) * Math.min(Math.abs(dy), dt * 0.55 * this.atkRate()); this.yaw += U.wrapAngle(a.aim - this.yaw) * Math.min(1, dt * 4);
          Object.assign(s, { bh: 0.1, bp: -0.05, nk: 0.05, hp: 0.0, tb: -1.45, tc: -0.25, jaw: 0.4, ear: 1, hrt: 0.6 + 0.2 * Math.sin(t * 20) });
          this.pr = 7;
          const from = this.tipW(_w), b2 = J.breath; this.root.updateMatrixWorld(true);
          const dir = V(Math.sin(a.aim), -0.12, Math.cos(a.aim)).normalize();
          b2.visible = true; _v.copy(from); this.root.worldToLocal(_v); b2.position.copy(_v);
          _u.copy(from).add(dir); this.root.worldToLocal(_u); _u.sub(_v).normalize(); _q.setFromUnitVectors(ZF, _u); b2.quaternion.copy(_q); const RT = Math.max(4, R + 0.5 - hd(from, this.pos)); b2.scale.setScalar(RT * Math.min(1, t * 5)); // (RT: from the trunk's end to the edge of the fan shown, no further)
          a.sq = (a.sq || 0) - dt; if (a.sq <= 0) { a.sq = 0.12; const d = U.rand(2, RT), p = from.clone().addScaledVector(dir, d); G.fx.smoke(p, 3, 1.2 + d * 0.2, 0xe8f4ff, 0.2, 0.9); }
          a.tk = (a.tk || 0) - dt; if (a.tk <= 0) {
            a.tk = 0.25; G.sfx.foeSkill && G.sfx.foeSkill('wind', from, 'ice');
            this.area(() => { const P2 = Pl(), c = P2.chestPos(), v = c.clone().sub(from), dl = v.length(), fx = Math.sin(a.aim), fz = Math.cos(a.aim);
            const bx = c.x - this.pos.x, bz = c.z - this.pos.z, cosA = (bx * fx + bz * fz) / (Math.hypot(bx, bz) || 1); // (in the fan shown, which opens from its body: measured from the trunk's end, one straight before it was missed)
            if (hd(c, this.pos) < R + 0.5 && cosA > Math.cos(HALF + 0.03) && v.y < dl * Math.sin(HALF - 0.09)) { // (nor over it: it blows a little downward)
              const h = G.world.raycast ? G.world.raycast(from, v.clone().normalize(), dl) : null;
              if (!(h && h.t < dl - 0.5)) { this.hit(DM.breath, 'aoe', P2.pos.clone()); P2.st.slow = Math.max(P2.st.slow || 0, 1.2); }
            }
            });
          }
          return false;
        }
        J.breath.visible = false;
        const k = seg(t, DUR, DUR + 0.6);
        Object.assign(s, { tb: lerp(-1.45, -0.12, k), tc: lerp(-0.25, 0.95, k), jaw: 0.4 * (1 - k), hrt: 0 });
        return t > DUR + 0.7;
      }
      // 氷柱落とし: the beast throws up its trunk and trumpets at the vault; icicles break from it on marks round you (leave them)
      a_icicles(a, dt) {
        const s = this.ps, W = a.wind || 0.95;
        if (!a.go) { a.go = true; G.sfx.attackWind(this.pos, true); this.hint(a, 'icicles', '⚠ 氷柱落とし — 印から離れろ'); }
        const k = seg(a.t, 0, W * 0.7);
        Object.assign(s, { bh: 0.4 * k, bp: -0.22 * k, nk: lerp(0.18, -0.4, k), hp: lerp(0.12, -0.55, k), tb: lerp(-0.12, -2.9, k), tc: lerp(0.95, -0.3, k), jaw: 0.55 * k, ear: 1 * k, fl: 0.25 * k });
        if (!a.call && a.t > W * 0.5) { a.call = true; this.trumpet(); Pl().addShake(0.3); G.sfx.rumble(1.2, 0.5); }
        if (a.t >= W && !a.sent) {
          a.sent = true;
          const P = Pl(), n = this.phase >= 3 ? 8 : 6, lead = P.pos.clone().addScaledVector(P.vel, 0.6);
          const pts = [lead];
          for (let i = 0; i < n - 1; i++) { const an = i / (n - 1) * PI * 2 + Math.random() * 0.5, d = U.rand(2.8, 5.2); pts.push(V(lead.x + Math.cos(an) * d, 0, lead.z + Math.sin(an) * d)); }
          pts.forEach((p, i) => this.dropIcicle(p, 1.15 + i * 0.12));
        }
        return a.t > W + 2.2;
      }
      // 心臓の脈動 (the last phase): the bare heart flares and pulses out three rings of frost across the floor (jump each)
      a_pulse(a, dt) {
        const s = this.ps, W = a.wind || 0.95, GAP = 1.05; // (GAP: longer than a jump lasts, or the third ring came under one who had jumped the second)
        if (!a.go) { a.go = true; G.sfx.attackWind(this.pos, true); this.hint(a, 'pulse', '⚠ 心臓の脈動 — 輪を跳べ'); G.fx.telegraph(this.pos.clone().setY(0), 7, W, 0xff5030); }
        const k = seg(a.t, 0, W * 0.7);
        Object.assign(s, { bh: -0.35 * k, bp: 0.05, nk: 0.4 * k, hp: 0.3 * k, tc: 1.6, tb: 0.2, ear: 0.6, ffz: 0.25 * k, hfz: -0.25 * k, hrt: 0.4 * k + 0.6 * Math.max(0, Math.sin(a.t * 9)) * seg(a.t, W * 0.6, W) });
        this.pr = 6;
        while ((a.n || 0) < 3 && a.t >= W + (a.n || 0) * GAP) {
          a.n = (a.n || 0) + 1; const c = this.pos.clone().setY(0);
          this.ringFrom(c, 11, 26, DM.pulse, a.n - 1);
          G.fx.flash(this.J.heart.getWorldPosition(V()), VAR[this.vk].glow, 6, 0.3, 12); G.sfx.heartbeat && G.sfx.heartbeat(1, this.pos); G.sfx.ice(this.pos); Pl().addShake(0.3);
          this.ps.hrt = 1;
        }
        return (a.n || 0) >= 3 && a.t > W + 2 * GAP + 1.0;
      }

      // ---------------------------------------------------------------- what its moves leave behind
      // the trumpet: its own roar pitched down, with the keening of the cold through it
      trumpet() { G.sfx.monster(this.pos, 'roar', 0.55, 1.1); G.sfx.monster(this.pos, 'wail', 0.42, 0.7); this.ps.jaw = 0.6; }
      // a patch of frozen floor (slows whoever stands on it)
      freezeAt(c, r, dur) {
        if (!floorOK(c.x, c.z)) return;
        const [q, r2] = G.bosses.poolAt(c, r), h = G.vfx.area ? G.vfx.area(V(q.x, q.y + 0.02, q.z), r2, 'frost', dur, {}) : null;
        this.patches.push({ x: q.x, y: q.y, z: q.z, r: r2, t: dur, h });
      }
      tickPatches(dt) {
        if (!this.patches.length) return;
        const P = Pl();
        for (const p of this.patches) { p.t -= dt; if (p.t > 0 && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < p.r && Math.abs(P.pos.y - p.y) < 0.5) P.st.slow = Math.max(P.st.slow || 0, 0.3); }
        this.patches = this.patches.filter((p) => p.t > 0 && floorOK(p.x, p.z));
      }
      // rings of frost along the floor (a node each: a guest's copy is shown them)
      ringFrom(c, sp, rmax, dmg, i) { this.rings[i % 3] = { c: c.clone(), r: 1.2, sp, rmax, dmg, hit: false, live: true }; }
      tickRings(dt) {
        const P = Pl();
        for (let i = 0; i < 3; i++) {
          const w = this.rings[i]; if (!w || !w.live) continue;
          w.r += w.sp * dt * this.atkRate();
          this.runs(w, w.c, w.r, w.sp * this.atkRate(), w.rmax, VAR[this.vk].glow, 1.6);
          this.area(() => { if (!w.hit && Math.abs(hd(P.pos, w.c) - w.r) < 0.8 && this.over(1.6) < 0.6) { w.hit = true; this.hit(w.dmg, 'aoe', P.pos.clone()); P.vel.y = Math.max(P.vel.y, 4); } }, w, 0, { hit: false }, 0.6);
          if (Math.random() < 0.5) { const an = Math.random() * PI * 2; G.fx.dust(V(w.c.x + Math.cos(an) * w.r, 0.2, w.c.z + Math.sin(an) * w.r), UP, 0xe0f0ff, 1); }
          if (w.r >= w.rmax) w.live = false;
        }
      }
      // an icicle off the vault onto p: a mark, then the fall
      dropIcicle(p, T) {
        const w = this.world; p.x = U.clamp(p.x, 2, w.W - 2); p.z = U.clamp(p.z, 2, (w.arenaD || w.D) - 2); p.y = this.landY(p);
        if (!floorOK(p.x, p.z)) return;
        const slot = this.falls.length < 10 ? this.falls.length : this.falls.findIndex((f) => !f.live); if (slot < 0) return;
        G.bosses.loose(this.mark(p.clone(), 1.6, T, 0xff5030, 3));
        this.falls[slot] = { p: p.clone(), t: 0, T, live: true, i: slot };
      }
      putAway() { for (const f of this.falls) if (f) f.live = false; for (const w of this.rings) if (w) w.live = false; }
      tickFalls(dt) {
        const P = Pl(), top = 20;
        for (const f of this.falls) {
          if (!f || !f.live) continue;
          f.t += dt * this.atkRate();
          f.y = f.t < f.T - 0.45 ? top : lerp(top, f.p.y + 0.2, Math.pow(c01((f.t - (f.T - 0.45)) / 0.45), 2));
          if (f.y < top) this.downOn(f, f.p, 1.6, f.y, { up: 3 }, () => this.hit(DM.icicle, 'aoe', f.p.clone())); // (and whoever it comes down by)
          if (f.t >= f.T) {
            f.live = false; const c = f.p;
            G.fx.sparks(c.clone().setY(c.y + 0.4), UP, 18, 0xd8f0ff, 6); G.fx.debris(c.clone().setY(c.y + 0.6), this.M.ice, 6, 0.35, 6);
            G.vfx.spikes([c.clone()], { kind: 'ice', r: 0.6, h: 1.5, n: 2, dur: 0.8 }); G.sfx.ice(c);
            this.area(() => { if (!f.air && hd(P.pos, c) < 1.6 && this.felt(c, 1.6, 3)) this.hit(DM.icicle, 'aoe', c.clone()); }, f, 0, { air: false });
          }
        }
      }
      // ---------------------------------------------------------------- the chest's ice
      breakChest(t, why) {
        const p = this.J.body.localToWorld(V(0, -0.45, 2.75));
        G.fx.explosion(p, 1.6, VAR[this.vk].glow, { decal: false }); G.fx.debris(p, this.M.ice, 12, 0.3, 7); G.fx.sparks(p, null, 16, 0xe0f4ff, 7); G.sfx.frostBreak();
        G.bosses.callOff(this);
        this.J.breath.visible = false;
        this.act = null; this.run = 0; this.state = 'stunned'; this.stunT = 0; this.stunLen = t; this.openT = OPEN; this.chestOut = true; this.chestP.hp = 0; this.chHp = 0;
        G.ui.toast(why === 'crash' ? `💫 ${this.def.name}が壁に激突した！ 胸の氷が割れた` : `💫 ${this.def.name}の胸の氷が砕けた！ 心臓を撃て`, 'good'); G.sfx.monster(this.pos, 'roar', 0.5, 0.9);
      }
      crash() {
        const p = this.pos.clone().addScaledVector(this.fwd(), 3.2).setY(2.5);
        G.fx.explosion(p, 2.5, 0xbfe8ff, { decal: false }); G.fx.debris(p, this.M.ice, 14, 0.4, 8); G.fx.dust(p.clone().setY(0.5), UP, 0xd8e8f0, 16);
        G.sfx.explosion(p, 1.4); Pl().addShake(0.8);
        if (this.phase < 3) this.breakChest(CRASH, 'crash');
        else { G.bosses.callOff(this); this.act = null; this.run = 0; this.state = 'stunned'; this.stunT = 0; this.stunLen = CRASH; G.ui.toast(`💫 ${this.def.name}が壁に激突した！`, 'good'); }
      }
      refreeze() { const ch = this.chestP; ch.maxHp = Math.round(this.maxHp * CHEST); ch.hp = ch.maxHp; this.chHp = ch.hp; this.chMx = ch.maxHp; this.openT = 0; this.chestOut = false; G.sfx.ice(this.pos); const p = this.J.body.localToWorld(V(0, -0.45, 2.75)); G.fx.sparks(p, null, 10, 0xe0f4ff, 3); }
      // down: the forelegs give, the head on the floor, then it heaves itself up
      updStun(dt) {
        this.stunT += dt; const s = this.ps, T = this.stunLen || STUN, k = seg(this.stunT, 0, 0.5), up = seg(this.stunT, T - 0.7, T);
        Object.assign(s, { bh: -1.0 * k * (1 - up), bp: 0.32 * k * (1 - up), br: 0.08 * k * (1 - up), nk: lerp(0.18, 0.75, k * (1 - up)), hp: lerp(0.12, 0.3, k * (1 - up)), tb: 0.3, tc: 0.4, jaw: 0.25, ear: -0.1, ffz: 0.5 * k * (1 - up), hfz: -0.2, hrt: 0.3 });
        this.pr = 5;
        if (Math.random() < dt * 5) G.fx.sparks(this.J.head.localToWorld(V(0, 1.4, 0)), null, 2, 0xfff0a0, 2);
        if (this.atGate()) this.state = 'fight'; // (it changes at once)
        else if (this.stunT >= T) { this.state = 'fight'; this.recover(1.0); }
      }

      // ---------------------------------------------------------------- the change of phase: it rears and trumpets. 65%: two plates of
      // its ice burst off, the floor freezes over in fields and the vault drops its first icicles. 30%: all its ice shatters, the hide
      // tears, the bones and the heart are bare
      beginShift(ph) {
        this.phase = ph; this.state = 'shift'; this.shT = 0; this.act = null; this.run = 0; this.J.breath.visible = false;
        this.speedK = ph >= 3 ? 1.22 : 1.06;
        G.ui.toast(ph >= 3 ? `❄ ${this.def.name}の氷が砕け散った` : `❄ ${this.def.name}の氷が剥がれ落ちる`, 'warn');
        G.sfx.monster(this.pos, 'roar', 0.48, 1.3); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT;
        const k1 = seg(t, 0, 0.8), k2 = seg(t, 1.3, 1.55), k3 = seg(t, 2.2, 2.9);
        Object.assign(s, { bh: 0.9 * k1 * (1 - k2) - 0.4 * k2 * (1 - k3), bp: -0.5 * k1 * (1 - k2) + 0.15 * k2 * (1 - k3), nk: lerp(0.18, -0.4, k1) + 0.8 * k2 * (1 - k3), hp: lerp(0.12, -0.6, k1) + 0.7 * k2 * (1 - k3), tb: lerp(-0.12, -2.8, k1) + 2.5 * k2, tc: lerp(0.95, -0.6, k1) + 1.4 * k2, jaw: 0.6 * k1 * (1 - k2), ear: 1, fl: k1 * (1 - k2), hrt: k2 * (1 - k3) });
        this.pr = t > 1.3 && t < 1.55 ? 28 : 5;
        if (!this.shCall && t > 0.5) { this.shCall = true; this.trumpet(); }
        if (!this.shHit && t > 1.55) {
          this.shHit = true; const c = this.pos.clone().addScaledVector(this.fwd(), 1.8).setY(0);
          G.fx.explosion(c.clone().setY(0.3), 2.6, 0xbfe8ff, { decal: false, noRing: true }); G.sfx.explosion(c, 1.3); G.sfx.frostBreak(); Pl().addShake(0.8); G.fx.ring(c.clone().setY(0.2), 12, 0xbfe8ff, 0.6);
          const J = this.J, burst = (n) => { n.visible = false; const g = n.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const p = J.body.localToWorld(g.boundingSphere.center.clone()); G.fx.debris(p, this.M.ice, 10, 0.4, 9); G.fx.sparks(p, null, 10, 0xe0f4ff, 6); G.sfx.ice(p); };
          if (this.phase === 2) { burst(J.crust[1]); burst(J.crust[3]); }
          else {
            for (const n of J.crust) if (n.visible) burst(n);
            burst(J.chest); J.torso.visible = false; J.skL.visible = false; J.skR.visible = false; J.torn.visible = true; J.ribs.visible = true; J.hFur.visible = false; J.skull.visible = true; J.ears.forEach((e) => { e.visible = false; });
            G.fx.flash(J.heart.getWorldPosition(V()), VAR[this.vk].glow, 10, 0.7, 18); G.fx.smoke(this.pos.clone().setY(3), 12, 3, 0xe8f4ff, 0.5, 2);
            this.openT = 0; this.chestOut = true; this.chestP.hp = 0; this.chHp = 0;
          }
        }
        // the hall freezes (phase 2) / the vault lets go (both)
        if (!this.shArea && t > 1.8) {
          this.shArea = true; const w = this.world, c = w.arenaCenter;
          if (this.phase === 2) for (let i = 0; i < 6; i++) { const an = i / 6 * PI * 2 + Math.random() * 0.6, d = U.rand(8, 20), p = V(c.x + Math.cos(an) * d, 0, c.z + Math.sin(an) * d); if (inHall(w, p.x, p.z, 4)) this.freezeAt(p, U.rand(3, 4.5), 26); }
          const P = Pl(); for (let i = 0; i < 5; i++) { const an = Math.random() * PI * 2, d = U.rand(0, 7); this.dropIcicle(V(P.pos.x + Math.cos(an) * d, 0, P.pos.z + Math.sin(an) * d), 1.0 + i * 0.25); }
        }
        if (t > 3.2) { this.state = 'fight'; this.shHit = false; this.shCall = false; this.shArea = false; this.cd = 0.8; }
      }

      // ---------------------------------------------------------------- the opening: frozen in a block of the cavern's ice in the middle
      // of the hall; the block cracks, the eyes light, and it breaks out
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, Pp = Pl(), J = this.J;
        J.block.visible = t < 2.9;
        const sh = seg(t, 1.0, 2.8) * (t < 2.9 ? 1 : 0); J.block.position.set(Math.sin(t * 47) * 0.05 * sh, 0, Math.cos(t * 39) * 0.05 * sh);
        if (t > 1.0 && t < 2.8 && Math.random() < dt * (3 + 8 * sh)) { const a = Math.random() * PI * 2, p = this.pos.clone().add(V(Math.cos(a) * 4, U.rand(0.5, 7), Math.sin(a) * 5)); G.fx.sparks(p, null, 4, 0xe0f4ff, 3); G.sfx.frostCrack(sh); Pp.addShake(0.05 + 0.1 * sh); }
        Object.assign(s, { bh: -0.1, nk: 0.3 - 0.4 * seg(t, 2.9, 3.4), hp: 0.2 - 0.6 * seg(t, 3.0, 3.6) + 0.4 * seg(t, 4.2, 4.8), tb: -0.2 - 2.4 * seg(t, 3.0, 3.6) + 2.2 * seg(t, 4.2, 4.8), tc: 0.95 - 1.2 * seg(t, 3.0, 3.6) + 1.2 * seg(t, 4.2, 4.8), jaw: 0.6 * seg(t, 3.0, 3.4) * (1 - seg(t, 4.3, 4.7)), ear: seg(t, 2.9, 3.3), fl: 0.6 * seg(t, 2.9, 3.3) * (1 - seg(t, 3.6, 4.0)), bp: -0.25 * seg(t, 2.9, 3.3) * (1 - seg(t, 3.6, 4.0)), ffz: 0.6 * seg(t, 3.6, 4.0) });
        this.pr = t < 2.9 ? 20 : 6;
        if (t > 2.9 && !this.iS1) {
          this.iS1 = true; const c = this.pos.clone().setY(3.5);
          G.fx.explosion(c, 4, 0xbfe8ff, { decal: false }); G.fx.debris(c, this.M.ice, 24, 0.6, 12); G.fx.smoke(c, 14, 3.5, 0xe8f4ff, 0.3, 2.2); G.fx.sparks(c, null, 30, 0xe0f4ff, 9);
          G.sfx.frostBreak(); G.sfx.explosion(c, 1.5); Pp.addShake(0.8);
        }
        if (t > 3.2 && !this.iS2) { this.iS2 = true; this.trumpet(); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 3.9 && !this.iS3) { this.iS3 = true; G.sfx.rumble(0.4, 0.5); G.fx.dust(this.pos.clone().addScaledVector(this.fwd(), 2).setY(0.2), UP, 0xd8e8f0, 12); }
        if (t > 5.0) { this.state = 'fight'; this.cd = 1.0; }
      }

      // ---------------------------------------------------------------- the fall: it staggers, the forelegs give, it goes over on its
      // side; the ice and hair go white and dull, and it breaks up and sinks into the frost, the heart the last to go out
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, s = this.ps, J = this.J;
        Object.assign(s, POSE0);
        const k1 = seg(t, 0.3, 1.4), k2 = seg(t, 1.6, 3.0);
        Object.assign(s, { bh: -0.9 * k1 - 0.4 * k2, bp: 0.3 * k1 - 0.2 * k2, nk: lerp(0.18, 0.7, k1), hp: 0.3 * k1, tb: 0.4, tc: lerp(0.95, 0.2, k1), jaw: 0.4 * k1, ear: -0.2, ffz: 0.6 * k1, hrt: 0 });
        if (t < 0.6) { s.br = Math.sin(t * 9) * 0.08; s.nyw = Math.sin(t * 7) * 0.2; }
        this.pr = 5; this.mv = 0;
        J.rk.rotation.z = -1.3 * k2; J.rk.position.y = 0.6 * k2 - 3.2 * seg(t, 3.6, 5.2);
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        J.breath.visible = false; for (const m of J.icic) m.visible = false; for (const m of J.waves) m.visible = false;
        this.updateHits();
        if (t > 0.1 && !this.dA) { this.dA = true; G.sfx.monster(this.pos, 'roar', 0.4, 1.0); G.sfx.monster(this.pos, 'wail', 0.35, 0.6); }
        if (t > 2.6 && !this.dB) { this.dB = true; G.sfx.explosion(this.pos, 1.1); Pl().addShake(0.6); G.fx.dust(this.pos.clone().setY(0.4), UP, 0xd8e8f0, 24); }
        if (t > 3.0 && t < 5.2 && Math.random() < dt * 9) { const p = this.pos.clone().add(V(U.rand(-3, 3), U.rand(0.5, 3), U.rand(-3, 3))); G.fx.debris(p, this.M.ice, 3, 0.35, 4); G.fx.sparks(p, null, 3, 0xe0f4ff, 3); if (Math.random() < 0.3) G.sfx.frostCrack(0.6); }
        if (t > 4.0 && !this.dC) { this.dC = true; G.sfx.frostBreak(); G.fx.smoke(this.pos.clone().setY(1.5), 14, 3.5, 0xe8f4ff, 0.3, 2.2); }
        if (t > 5.6) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      // (both sides, every frame: what is laid out from the nodes)
      updateHits() {
        this.layout();
        this.look();
        super.updateHits();
      }
      // the rings, the icicles: where the host's numbers put them (a guest's copy is sent the nodes themselves)
      layout() {
        if (this._pup) return;
        const r = this.root, J = this.J; r.updateMatrixWorld(true);
        for (let i = 0; i < 3; i++) {
          const w = this.rings[i], m = J.waves[i]; m.visible = !!(w && w.live && !this.dead);
          if (m.visible) { _v.copy(w.c).setY(0.12); r.worldToLocal(_v); m.position.copy(_v); m.rotation.set(0, 0, 0); m.scale.setScalar(w.r); }
        }
        for (let i = 0; i < 10; i++) {
          const f = this.falls[i], m = J.icic[i]; m.visible = !!(f && f.live && !this.dead);
          if (m.visible) { _v.set(f.p.x, f.y, f.p.z); r.worldToLocal(_v); m.position.copy(_v); m.rotation.set(0, i * 1.3, 0); }
        }
        if (this.state === 'intro') { J.block.rotation.set(0, 0, 0); }
      }
      look() {
        const J = this.J; if (!J) return;
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        J.waves.forEach((n, i) => this.ringAt(i, n, n.visible ? n.scale.x : 0, VAR[this.vk].glow, 0.8, 26));
        const M = this.M, now = performance.now() * 0.001, ph = this.phase, dead = this.dead ? seg(this.deathT || 0, 1.8, 4.2) : 0;
        // the heart: brighter when bare, a beat in it; the eyes come alight in the opening
        const bare = !J.chest.visible || ph >= 3, beat = 0.5 + 0.5 * Math.sin(now * (ph >= 3 ? 7 : 4.5));
        const hs = J.heart.scale.x;
        M.heart.emissiveIntensity = (bare ? 1.6 : 0.9) * (0.75 + 0.35 * beat) * (1 - dead) + (hs - 1) * 2;
        J.hGlow.material.opacity = (bare ? 0.8 : 0.45) * (0.7 + 0.3 * beat) * (1 - dead);
        const lit = this.state === 'intro' && !this._pup ? seg(this.introT, 1.8, 3.0) : J.block.visible ? 0.3 : 1;
        M.eye.color.setHex(VAR[this.vk].glow); M.eye.color.multiplyScalar(Math.max(0.05, lit * (1 - dead)));
        M.eyeGlow.opacity = 0.55 * lit * (1 - dead) * (ph >= 3 ? 1.4 : 1);
        M.chest.emissiveIntensity = 0.3 + 0.25 * beat;
        // the breath's own flicker
        if (J.breath.visible) M.breath.opacity = 0.3 + 0.1 * Math.sin(now * 23) + 0.06 * Math.sin(now * 37);
        // the fall: hair and ice go white and dull
        if (dead > 0) { const v = VAR[this.vk]; for (const [m, c] of [[M.fur, v.fur], [M.hide, v.hide], [M.ice, v.ice], [M.bone, v.bone], [M.tusk, v.tusk]]) { m.color.setHex(c).lerp(_wc.setHex(0xf2f6fa), dead * 0.8); } M.rim.value.setHex(VAR[this.vk].rim).multiplyScalar(1 - dead); }
      }
      // a guest's copy: the host's line under the bar is its hint as well (once each)
      puppetTick(dt) {
        this._pup = true; this.t += dt;
        const ph = this._ph || '';
        if (ph !== this._phLast) { this._phLast = ph; if (ph.startsWith('⚠') && !this.seen[ph]) { this.seen[ph] = 1; G.ui.toastSmall(ph); } }
        if (this.state === 'intro') { this.introT += dt; if (this.introT > 5.2) this.state = 'fight'; }
      }
      kill() {
        super.kill(); this.J.breath.visible = false; this.act = null;
        for (const p of this.patches) if (p.h && p.h.end) p.h.end(0.6);
        this.patches = []; this.falls.forEach((f) => { if (f) f.live = false; }); this.rings.forEach((w) => { if (w) w.live = false; });
      }
      extraDispose() { for (const p of this.patches) if (p.h && p.h.end) p.h.end(0.2); this.patches = []; for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }
  const _wc = new THREE.Color();

  const BU = 0.45, NU = 0.3, TU = 0.22; // (over a floor 1 m up: the body so much higher and the neck so much lifted for the tusks' sweep, both, less, for the trunk's blow)

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move); onto, how high a floor it gets to (bosses.js)
  const ATTACKS = [
    { id: 'sweep', k: 'swipe', max: 6.4, w: 2.6, winds: [0.95, 0.95, 0.8], onto: 2.4 }, // (winds: its wind-up by stage; without one of its own BS.fair gives a blow 0.7)
    { id: 'gore', k: 'swipe', max: 10, w: 2.2, winds: [0.85], onto: 3.5 },
    { id: 'trunk', k: 'trunk', min: 3.5, max: 15, w: 2.2, onto: 3.2 },
    { id: 'stomp', k: 'stomp', w: 1.6, onto: 1.6 },
    { id: 'charge', k: 'charge', min: 8, w: 2.0, winds: [1.05], onto: 3.3 },
    { id: 'breath', k: 'blizzard', min: 3, max: 16, w: 1.7, phase: 2, onto: 99 },
    { id: 'icicles', k: 'icicles', w: 1.5, phase: 2, onto: 99 },
    { id: 'pulse', k: 'pulse', w: 1.6, phase: 3, onto: 1.6 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '万年氷の古象', title: 'THE ICEBOUND ANCIENT', icon: '🦣', field: true,
      desc: '氷窟の万年氷に閉じ込められていた古い象。毛皮と骨に氷を纏って歩き出した。胸の氷の奥で凍った心臓が脈打つ。',
      mech: ['胸の氷が弱点 — 割ると倒れて心臓が露出', '突進を壁や柱に当てるとスタン', '牙の薙ぎ払いは跳ぶ・吹雪の息は柱の陰へ', 'HP65%で床が凍る・HP30%で氷が砕けて骨の獣になる'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Beast;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['ice', 'fire'];
    // two or three of it may share a hall (extra's nightmare / abyss)
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // its shapes and materials made behind the black of the area's warm-up, not as it breaks out
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } } } catch (e) { if (W.log) console.warn('warm kit fb_frozen', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).frozen = ID; }   // (this field's own guardian, every time: runplan.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossFrozen = { BASE, DM, VAR, geo, POSE0, ATK: ATTACKS, anim: (b, dt) => anim(b, dt) };
})();
