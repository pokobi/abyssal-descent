'use strict';
// What the guardians throw at one who stays up in the air, beside the blows of fboss_air.js (which says whose turn it is;
// which of the two comes: which, at the end). A thing of its own, taken up, drawn back, let go in the middle of the swing and followed through; it leaves from where
// it was held, on an arc that leads through where they will be, goes on past them, and breaks, sticks or falls where it meets something solid.
// No mark is laid on them: the body, the thing in its hand and the sounds are the warning.
//  A new one: T.its_id = { hint, dmg, kinds: [names of TH], keys(b, a, s), at(b, a), ... } (the fields: at `run`). A new thing: TH.th_name (at `TH`).
//  The things in the hands are nodes of the guardian's own body, so they go to the other players with it; the shots are told by name, and
//  each page gives them their turning and their end (spawnProjectile, below).
(function () {
  const U = G.U, V = U.V, AIR = G.Air, BS = G.bosses, REG = G.AirBoss, MV = G.FoeMoves, CO = G.combat, PI = Math.PI;
  if (!AIR || !REG || !MV || !CO) return;
  const P = () => G.player, lerp = (a, b, k) => a + (b - a) * k, c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (k) => k * k * (3 - 2 * k);
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), UP = V(0, 1, 0), FWD = V(0, 0, 1);
  const upTo = (a, b) => Math.atan2(b.y - a.y, Math.max(0.5, hd(a, b)));
  const fpos = (b, h) => V(b.pos.x, (b.pos.y || 0) + h, b.pos.z);
  const snd = (n, ...v) => { if (G.sfx[n]) G.sfx[n](...v); };
  const HB = () => G.enemies._.HB;

  // ------------------------------------------------ the things
  // Each is one shape with its colours at its corners (and for a few a second one that shines), made once. r: how near its middle it strikes.
  // turn: how fast it goes over and over (rad/s about its own x, y, z). back: how far it is turned back as the arm is drawn (rad). end: 'break', 'fall'
  // (it drops, bounces and lies there for a while) or 'stick'. deb: what its pieces are made of. say: the sound of its end. fx: what it sheds on its way
  const mats = {};
  const mat = (k) => mats[k] || (mats[k] = make[k]());
  const std = (o, tex) => { const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.85 }, o)), t = tex && G.GFX && G.GFX.tex ? G.GFX.tex(tex) : null; if (t) { m.normalMap = t.normalMap || null; m.roughnessMap = t.orm || null; } return m; };
  const make = {
    wood: () => std({ roughness: 0.9 }, 'wood'), metal: () => std({ roughness: 0.48, metalness: 0.7 }, 'steel'), stone: () => std({ roughness: 0.96 }, 'rock'), bone: () => std({ roughness: 0.7 }, 'bone'),
    cloth: () => std({ roughness: 0.8 }, 'leather'), plastic: () => std({ roughness: 0.42 }),
    glass: () => new THREE.MeshStandardMaterial({ color: 0xe6f0ee, emissive: 0xcfe6e0, emissiveIntensity: 0.9, roughness: 0.25 }),
    gem: () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1, emissive: 0x3a1a66, emissiveIntensity: 0.9, flatShading: true }),
    light: () => new THREE.MeshBasicMaterial({ color: 0xffe9b8 }), hot: () => new THREE.MeshBasicMaterial({ color: 0xff7a1e }),
  };
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, n, open) => new THREE.CylinderGeometry(a, b, h, n || 10, 1, !!open), ball = (r, a, b) => new THREE.SphereGeometry(r, a || 10, b || 7);
  // a piece: its shape, where, how turned, its colour and how blotched that is
  const pc = (g, p, r, c, j, s) => HB().paint(HB().xf(g, p, r || [0, 0, 0], s), HB().hue(c, j === undefined ? 0.2 : j, 5, 11), 1.2);
  const all = (L) => HB().cmerge(L);
  // a broken stone: a ball drawn in and out, cut flat
  const lump = (x, y, z, c, seed, j) => {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, h = (a, b, d) => { const v = Math.sin(a * 2.3 + seed) * Math.cos(b * 1.9 - seed * 1.7) + 0.6 * Math.sin(d * 3.1 + a * 1.3 + seed * 0.6); return v; };
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), d = p.getZ(i), k = 1 + 0.15 * h(a, b, d) - 0.12 * Math.max(0, Math.sin(a * 5 + b * 4 + seed)); p.setXYZ(i, a * k * x, b * k * y, d * k * z); }
    g.computeVertexNormals(); return pc(g, [0, 0, 0], null, c, j === undefined ? 0.45 : j);
  };
  const OAK = [0.36, 0.24, 0.14], RUST = [0.38, 0.2, 0.11], IRON = [0.34, 0.34, 0.35], STEEL = [0.66, 0.68, 0.7], MOSS = [0.24, 0.3, 0.14], PALE = [0.5, 0.48, 0.44];
  const TH = {
    th_basket: { r: 0.62, turn: [7, 1.5, 2], back: 1.1, end: 'fall', deb: 'iron', say: 'metal', make() {
      const L = [], R = [0.62, 0.07, 0.06], W = 0.46, D = 0.32, H = 0.44; L.push(pc(box(0.8, 0.03, 0.54), [0, -H / 2, 0], null, R, 0.1));
      for (const y of [-0.06, 0.1, 0.22]) { for (const s of [-1, 1]) { L.push(pc(box(W * 2, 0.035, 0.03), [0, y, s * D], null, R, 0.1)); L.push(pc(box(0.03, 0.035, D * 2), [s * W, y, 0], null, R, 0.1)); } }
      for (const s of [-1, 1]) { for (let i = -4; i <= 4; i++) L.push(pc(box(0.03, H, 0.02), [i * 0.108, 0, s * (D - 0.01)], [s * 0.06, 0, 0], R, 0.1)); for (let i = -2; i <= 2; i++) L.push(pc(box(0.02, H, 0.03), [s * (W - 0.01), 0, i * 0.13], [0, 0, -s * 0.06], R, 0.1)); L.push(pc(new THREE.TorusGeometry(0.3, 0.016, 5, 14, PI), [0, 0.22, s * 0.1], [s * 0.5, 0, 0], STEEL, 0.1)); }
      L.push(pc(cyl(0.1, 0.1, 0.3, 12), [-0.22, -0.06, 0.05], [0.2, 0, 0.3], [0.2, 0.42, 0.5], 0.1), pc(box(0.3, 0.36, 0.14), [0.14, -0.02, -0.08], [0, 0.4, 0.2], [0.78, 0.62, 0.22], 0.1), pc(cyl(0.07, 0.09, 0.34, 10), [0.2, 0, 0.16], [0.5, 0, -0.4], [0.3, 0.5, 0.24], 0.1));
      return [[all(L), 'plastic']]; } },
    th_pole: { r: 0.6, turn: [9, 0, 0], back: 1.3, end: 'fall', deb: 'iron', say: 'metal', make: () => [[all([pc(cyl(0.045, 0.045, 1.5, 12), [0, 0, 0], [PI / 2, 0, 0], STEEL, 0.1), pc(cyl(0.27, 0.3, 0.07, 20), [0, 0, -0.77], [PI / 2, 0, 0], IRON, 0.2), pc(cyl(0.3, 0.3, 0.02, 20), [0, 0, -0.815], [PI / 2, 0, 0], [0.1, 0.1, 0.1], 0.2), pc(cyl(0.085, 0.085, 0.2, 14), [0, 0, 0.72], [PI / 2, 0, 0], [0.12, 0.12, 0.13], 0.1), pc(ball(0.07), [0, 0, 0.85], null, STEEL, 0.1), pc(box(0.1, 0.012, 0.5), [0.13, 0.02, 0.5], [0.5, 0.2, 0.3], [0.56, 0.07, 0.06], 0.2)]), 'metal']] },
    th_book: { r: 0.58, turn: [5, 3.2, 6], back: 1.2, end: 'fall', deb: 'cloth2', say: 'wood', fx: 'leaf', make() {
      const C = [0.3, 0.09, 0.07], GILT = [0.72, 0.54, 0.22], L = [pc(box(0.7, 0.045, 0.94), [0.02, 0.13, 0], null, C, 0.35), pc(box(0.7, 0.045, 0.94), [0.02, -0.13, 0], null, C, 0.35), pc(cyl(0.145, 0.145, 0.94, 10), [-0.33, 0, 0], [PI / 2, 0, 0], C, 0.35), pc(box(0.64, 0.22, 0.87), [0, 0, 0], null, [0.74, 0.68, 0.52], 0.14)];
      for (const y of [1, -1]) { for (const x of [0.31, -0.22]) for (const z of [-0.41, 0.41]) L.push(pc(box(0.13, 0.014, 0.13), [x, y * 0.157, z], null, GILT, 0.2)); L.push(pc(box(0.24, 0.012, 0.3), [0.05, y * 0.156, 0], [0, 0.785, 0], GILT, 0.2)); }
      for (const z of [-0.3, 0, 0.3]) L.push(pc(cyl(0.16, 0.16, 0.05, 10), [-0.33, 0, z], [PI / 2, 0, 0], GILT, 0.25)); for (const z of [-0.22, 0.22]) L.push(pc(box(0.05, 0.3, 0.07), [0.37, 0, z], null, GILT, 0.2));
      return [[all(L), 'cloth']]; } },
    th_sickle: { r: 0.6, turn: [15, 0, 0], back: 1.5, end: 'stick', bury: 0.3, deb: 'iron', say: 'metal', make() {
      const L = [], n = 14, R = 0.42, at = (t) => [0, Math.sin(t) * R + 0.12, 0.3 - Math.cos(t) * R]; for (let i = 0; i < n; i++) { const t = 0.15 + i / n * 2.9, w = 0.14 * Math.sin(Math.min(1, (1 - i / n) * 1.5) * PI / 2) + 0.012, q = at(t); L.push(pc(box(0.022, 0.1, w), q, [PI / 2 - t, 0, 0], i % 3 ? STEEL : [0.46, 0.36, 0.28], 0.3)); L.push(pc(box(0.008, 0.1, w * 0.4), [0, q[1] - Math.sin(t) * w * 0.55, q[2] + Math.cos(t) * w * 0.55], [PI / 2 - t, 0, 0], [0.84, 0.85, 0.84], 0.1)); }
      L.push(pc(cyl(0.04, 0.05, 0.5, 9), [0, -0.1, -0.15], [0.12, 0, 0], OAK, 0.4), pc(cyl(0.056, 0.056, 0.07, 9), [0, 0.12, -0.12], [0.12, 0, 0], IRON, 0.2), pc(ball(0.06), [0, -0.35, -0.18], null, OAK, 0.3)); return [[all(L), 'metal']]; } },
    th_bone: { r: 0.38, turn: [12, 2, 0], back: 0.5, end: 'break', deb: 'bone', say: 'bones', make: () => [[all([pc(cyl(0.055, 0.075, 0.8, 9), [0, 0, 0], [PI / 2, 0, 0], [0.72, 0.64, 0.46], 0.35), ...[[-0.07, 0.42], [0.07, 0.42]].map(([x, z]) => pc(ball(0.105), [x, 0, z], null, [0.76, 0.68, 0.5], 0.3)), pc(cyl(0.0, 0.07, 0.36, 7), [0.015, 0.01, -0.54], [-PI / 2, 0, 0.3], [0.64, 0.54, 0.36], 0.4), pc(cyl(0.0, 0.04, 0.24, 5), [-0.04, 0.03, -0.44], [-PI / 2 + 0.2, 0, 0], [0.56, 0.46, 0.3], 0.4)]), 'bone']] },
    th_barrel: { r: 0.8, turn: [5, 0.8, 0], back: 0.7, end: 'break', deb: 'wood', say: 'wood', fx: 'wet', make() {
      const pts = [[0, -0.66], [0.38, -0.66], [0.38, -0.6], [0.47, -0.3], [0.5, 0], [0.47, 0.3], [0.38, 0.6], [0.38, 0.66], [0, 0.66]].map((q) => new THREE.Vector2(q[0], q[1])), L = [pc(new THREE.LatheGeometry(pts, 18), [0, 0, 0], null, [0.24, 0.19, 0.12], 0.7)];
      for (const [y, r] of [[-0.5, 0.425], [-0.2, 0.49], [0.2, 0.49], [0.5, 0.425]]) L.push(pc(cyl(r, r, 0.075, 18, true), [0, y, 0], null, RUST, 0.5)); for (let i = 0; i < 9; i++) L.push(pc(box(0.05, 0.4 + 0.3 * Math.abs(Math.sin(i * 2.1)), 0.02), [Math.sin(i * 1.9) * 0.5, 0.25 * Math.sin(i * 3.3), Math.cos(i * 1.9) * 0.5], [0.2 * Math.sin(i), i * 1.9, 0.25 * Math.cos(i * 1.4)], MOSS, 0.5)); return [[all(L), 'wood']]; } },
    th_wet: { r: 0.75, turn: [4, 1, 2], back: 0.6, end: 'break', deb: 'rock', say: 'stone', fx: 'wet', make: () => [[all([lump(0.72, 0.58, 0.66, [0.24, 0.27, 0.26], 2.2), ...[0, 1, 2, 3, 4].map((i) => pc(cyl(0.03, 0.09, 0.07, 7), [Math.sin(i * 2.4) * 0.5, 0.42 - 0.06 * i, Math.cos(i * 2.4) * 0.45], [Math.cos(i * 2.4), 0, -Math.sin(i * 2.4)], [0.66, 0.62, 0.54], 0.2))]), 'stone']] },
    th_rock: { r: 0.8, turn: [4, 0, 3], back: 0.4, end: 'break', deb: 'rock', say: 'stone', fx: 'grit', make: () => [[lump(0.72, 0.64, 0.84, [0.31, 0.28, 0.25], 5.1), 'stone']] },
    th_boulder: { r: 0.72, turn: [4, 0, 1.5], back: 0.5, end: 'break', deb: 'rock', say: 'stone', fx: 'grit', make: () => [[all([lump(0.84, 0.7, 0.78, [0.34, 0.31, 0.28], 8.4), pc(box(0.95, 0.2, 0.8), [0.05, 0.42, 0], [0.1, 0.3, 0.12], [0.4, 0.38, 0.34], 0.4)]), 'stone']] },
    th_beam: { r: 0.6, turn: [7, 0, 0], back: 0.9, end: 'fall', deb: 'wood', say: 'wood', make: () => [[all([pc(box(0.3, 0.26, 1.7), [0, 0, 0], null, OAK, 0.5), ...[-0.55, 0.5].map((z) => pc(box(0.35, 0.31, 0.13), [0, 0, z], null, IRON, 0.35)), ...[0, 1, 2, 3].map((i) => pc(new THREE.ConeGeometry(0.07, 0.3 + i * 0.05, 4), [-0.1 + 0.07 * i, 0.06 * (i % 2 ? 1 : -1), 0.95], [PI / 2, 0, 0], [0.5, 0.36, 0.22], 0.4)), pc(cyl(0.05, 0.05, 0.42, 8), [0, 0, -0.2], [0, 0, PI / 2], IRON, 0.2)]), 'wood']] },
    th_mossy: { r: 0.7, turn: [4.5, 0, 2], back: 0.4, end: 'break', deb: 'rock', say: 'stone', fx: 'grit', make: () => [[all([lump(0.76, 0.6, 0.7, [0.33, 0.33, 0.3], 1.3), HB().xf(lump(0.7, 0.26, 0.64, MOSS, 3.1, 0.6), [0.02, 0.36, 0], [0.1, 0, 0.08])]), 'stone']] },
    th_log: { r: 0.72, turn: [6.5, 0, 0], back: 0.8, end: 'fall', deb: 'wood', say: 'wood', make: () => [[all([pc(cyl(0.2, 0.25, 1.6, 11), [0, 0, 0], [PI / 2, 0, 0], [0.27, 0.22, 0.17], 0.6), pc(cyl(0.19, 0.19, 0.03, 11), [0, 0, 0.805], [PI / 2, 0, 0], [0.52, 0.4, 0.25], 0.3), pc(cyl(0.04, 0.085, 0.55, 7), [0.24, 0.14, 0.15], [0.5, 0, -1.0], [0.25, 0.2, 0.15], 0.5), pc(cyl(0.03, 0.07, 0.4, 7), [-0.2, 0.12, -0.35], [-0.5, 0, 0.9], [0.25, 0.2, 0.15], 0.5), pc(box(0.3, 0.05, 0.7), [0, 0.215, -0.2], null, MOSS, 0.6)]), 'wood']] },
    th_stone: { r: 0.75, turn: [5, 0, 3], back: 0, end: 'break', deb: 'rock', say: 'stone', fx: 'grit', make: () => [[lump(0.6, 0.55, 0.7, PALE, 7.7), 'stone']] },
    th_slab: { r: 0.75, turn: [6, 0, 0.8], back: 0.9, end: 'break', deb: 'rock', say: 'stone', fx: 'grit', make: () => [[all([pc(box(0.72, 0.18, 0.9), [0, 0, -0.1], null, PALE, 0.45), pc(cyl(0.36, 0.36, 0.18, 18), [0, 0, 0.35], null, PALE, 0.45), pc(box(0.07, 0.012, 0.5), [0, 0.092, 0.22], null, [0.13, 0.12, 0.11], 0.1), pc(box(0.3, 0.012, 0.07), [0, 0.092, 0.3], null, [0.13, 0.12, 0.11], 0.1), pc(box(0.44, 0.012, 0.045), [0, 0.092, -0.16], null, [0.16, 0.15, 0.13], 0.1), pc(box(0.36, 0.012, 0.045), [0, 0.092, -0.27], null, [0.16, 0.15, 0.13], 0.1), HB().xf(lump(0.34, 0.16, 0.2, [0.2, 0.15, 0.1], 4, 0.5), [0, 0, -0.55])]), 'stone']] },
    th_bell: { r: 0.6, turn: [8, 0, 1], back: 1.2, end: 'fall', deb: 'brass', say: 'bell', make() {
      const pts = [[0, 0.3], [0.12, 0.29], [0.2, 0.2], [0.23, 0.02], [0.3, -0.18], [0.42, -0.32], [0.44, -0.38], [0.38, -0.38], [0.27, -0.2], [0.19, 0.02], [0.14, 0.2], [0, 0.24]].map((q) => new THREE.Vector2(q[0], q[1])), B = [0.5, 0.36, 0.17];
      return [[all([pc(new THREE.LatheGeometry(pts, 22), [0, 0, 0], null, B, 0.4), pc(new THREE.TorusGeometry(0.33, 0.02, 6, 22), [0, -0.22, 0], [PI / 2, 0, 0], B, 0.2), pc(cyl(0.045, 0.055, 0.42, 9), [0, 0.5, 0], null, OAK, 0.3), pc(ball(0.07), [0, 0.72, 0], null, B, 0.2), pc(cyl(0.02, 0.02, 0.42, 6), [0.03, -0.08, 0], [0, 0, 0.12], IRON, 0.2), pc(ball(0.085), [0.06, -0.32, 0], null, IRON, 0.2)]), 'metal']]; } },
    th_girder: { r: 0.72, turn: [6.5, 0, 0.6], back: 0.7, end: 'fall', deb: 'iron', say: 'metal', make: () => [[all([pc(box(0.34, 0.05, 1.9), [0, 0.17, 0], null, RUST, 0.6), pc(box(0.34, 0.05, 1.9), [0, -0.17, 0], null, RUST, 0.6), pc(box(0.05, 0.32, 1.9), [0, 0, 0], null, RUST, 0.6), pc(box(0.26, 0.24, 0.03), [0.13, 0, 0.6], null, IRON, 0.4), ...[-0.75, -0.6, 0.6, 0.75].flatMap((z) => [-0.1, 0.1].map((x) => pc(cyl(0.035, 0.035, 0.03, 6), [x, 0.205, z], null, IRON, 0.2)))]), 'metal']] },
    th_tube: { r: 0.62, turn: [10, 0, 0], back: 1.2, end: 'break', deb: 'ceramic', say: 'glass', fx: 'arc', make: () => [[new THREE.CylinderGeometry(0.055, 0.055, 1.66, 12).rotateX(PI / 2), 'glass'], [all([-1, 1].flatMap((s) => [pc(cyl(0.064, 0.064, 0.11, 12), [0, 0, s * 0.84], [PI / 2, 0, 0], STEEL, 0.15), pc(cyl(0.01, 0.01, 0.07, 5), [0.025, 0, s * 0.92], [PI / 2, 0, 0], STEEL, 0), pc(cyl(0.01, 0.01, 0.07, 5), [-0.025, 0, s * 0.92], [PI / 2, 0, 0], STEEL, 0)])), 'metal']] },
    th_chair: { r: 0.66, turn: [6, 1.5, 2], back: 1.0, end: 'fall', deb: 'iron', say: 'metal', make() {
      const L = [pc(box(0.62, 0.06, 0.58), [0, 0, 0], null, [0.42, 0.37, 0.2], 0.25), pc(box(0.6, 0.34, 0.05), [0, 0.5, -0.33], [-0.16, 0, 0], [0.42, 0.37, 0.2], 0.25), pc(cyl(0.02, 0.02, 0.56, 7), [0, 0.06 - 0.45, 0.26], [0, 0, PI / 2], STEEL, 0.2), pc(cyl(0.02, 0.02, 0.56, 7), [0, -0.45, -0.28], [0, 0, PI / 2], STEEL, 0.2)];
      for (const s of [-1, 1]) L.push(pc(cyl(0.025, 0.025, 0.72, 7), [s * 0.28, -0.36, 0.27], [-0.05, 0, 0], STEEL, 0.2), pc(cyl(0.025, 0.025, 1.36, 7), [s * 0.28, -0.03, -0.3], [-0.1, 0, 0], STEEL, 0.2)); return [[all(L), 'metal']]; } },
    th_bottle: { r: 0.6, turn: [9, 0, 2], back: 0.9, end: 'burst', deb: 'iron', say: 'metal', fx: 'gas', make: () => [[all([pc(cyl(0.25, 0.25, 0.92, 18), [0, 0, 0], [PI / 2, 0, 0], [0.64, 0.2, 0.09], 0.3), pc(ball(0.25, 16, 10), [0, 0, 0.46], null, [0.64, 0.2, 0.09], 0.3), pc(ball(0.25, 16, 10), [0, 0, -0.46], null, [0.64, 0.2, 0.09], 0.3), pc(cyl(0.258, 0.258, 0.14, 18, true), [0, 0, 0.2], [PI / 2, 0, 0], [0.82, 0.8, 0.72], 0.2), pc(cyl(0.06, 0.08, 0.16, 10), [0, 0, 0.76], [PI / 2, 0, 0], STEEL, 0.2), pc(cyl(0.1, 0.1, 0.03, 10), [0, 0, 0.85], [PI / 2, 0, 0], STEEL, 0.2), pc(cyl(0.27, 0.27, 0.06, 18, true), [0, 0, -0.42], [PI / 2, 0, 0], IRON, 0.3)]), 'metal']] },
    th_gem: { r: 0.5, turn: [0, 0, 5], back: 0, end: 'break', deb: 'ceramic', say: 'glass', fx: 'gem', make: () => [[all([[0, 0, 0, 1.15, 0.17, 0, 0], [0.12, 0.05, -0.15, 0.7, 0.1, 0.25, 0.2], [-0.11, -0.03, -0.2, 0.62, 0.1, -0.2, -0.28], [0.0, 0.13, -0.25, 0.5, 0.08, -0.35, 0]].flatMap(([x, y, z, l, r, a, c]) => [pc(new THREE.ConeGeometry(r, l * 0.5, 6), [x, y, z + l * 0.32], [PI / 2 + a, 0, c], [0.66, 0.48, 0.94], 0.3), pc(cyl(r, r * 0.8, l * 0.5, 6), [x, y, z - l * 0.18], [PI / 2 + a, 0, c], [0.5, 0.32, 0.82], 0.3)])), 'gem']] },
    th_light: { r: 0.48, turn: [0, 0, 9], back: 0, end: 'burst', deb: null, say: 'shing', fx: 'light', make: () => [[HB().cmerge([HB().xf(new THREE.ConeGeometry(0.085, 1.5, 6), [0, 0, 0.75], [PI / 2, 0, 0]), HB().xf(new THREE.ConeGeometry(0.085, 1.0, 6), [0, 0, -0.5], [-PI / 2, 0, 0]), ...[0, 1, 2].map((i) => HB().xf(new THREE.ConeGeometry(0.035, 0.55, 4), [Math.cos(i * 2.09) * 0.14, Math.sin(i * 2.09) * 0.14, 0.1], [PI / 2, 0, 0]))]), 'light']] },
    // (shapes of the shots there are already, with an end of their own here: as: the shot's kind)
    th_slag: { r: 0.75, turn: [3.2, 0.6, 1.4], back: 0.4, end: 'splat', deb: 'rock', say: 'stone', elem: 'fire', fx: 'ember', make: () => {   // (still running within, its skin gone dark in plates)
      const g = new THREE.IcosahedronGeometry(1, 7), q = g.attributes.position, n = V(), S = []; for (let i = 0; i < 13; i++) { const y = 1 - 2 * (i + 0.5) / 13, r = Math.sqrt(1 - y * y), a = i * 2.4 + 0.5 * Math.sin(i * 7.1); S.push(V(Math.cos(a) * r, y + 0.16 * Math.sin(i * 4.3), Math.sin(a) * r).normalize()); }
      for (let i = 0; i < q.count; i++) { n.fromBufferAttribute(q, i).normalize(); let a = 9, b = 9; for (const e of S) { const d = n.distanceTo(e); if (d < a) { b = a; a = d; } else if (d < b) b = d; } const k = 0.74 + 0.22 * c01((b - a - 0.03) / 0.11) + 0.05 * Math.sin(n.x * 5 + n.y * 7) * Math.cos(n.z * 6); q.setXYZ(i, n.x * k, n.y * k * 0.86, n.z * k * 1.06); }
      g.computeVertexNormals(); return [[pc(g, [0, 0, 0], null, [0.15, 0.1, 0.085], 0.4), 'stone'], [HB().xf(ball(0.86, 18, 12), [0, 0, 0], null, [1, 0.86, 1.06]), 'hot']];
    } },
    th_ice: { as: 'icespear', swell: 3.4, r: 0.6, turn: [0, 0, 0], back: 0, end: 'break', nose: true, deb: 'ceramic', say: 'glass' },
    th_spear: { as: 'spear', r: 0.45, turn: [0, 0, 0], back: 0, end: 'stuck', nose: true },
  };
  for (const k in TH) { const D = TH[k]; if (!D.as) MV.shotShape(k, () => D.make().map(([g, m]) => { if (g.userData) g.userData.shared = true; return { g, m: 'iron', own: m }; })); }
  // its own surfaces on it, and the whole of it in a frame of its own to turn in
  function dress(m, k) {
    if (m.userData.th) return m; const D = TH[k]; m.userData.th = k; if (D.as) return m;
    const q = D.make.mats || (D.make.mats = G.GFX.shotGeo(k).map((x) => x.own)), f = new THREE.Group();
    m.children.slice().forEach((c, i) => { m.remove(c); c.material = mat(q[i] || 'stone'); c.castShadow = false; f.add(c); }); m.add(f); m.userData.turn = f; return m;
  }
  const model = (k) => { const D = TH[k], m = CO.shotModel(D.as || k); if (D.as) { m.userData.th = k; m.scale.setScalar(D.swell || 1); return m; } return dress(m, k); };
  for (const k in TH) if (!TH[k].as) MV.WARM.push(() => { const m = model(k); m.scale.setScalar(0.05); return m; });

  // ------------------------------------------------ the shots: their turning, and their end
  const left = [], spare = {}, qx = new THREE.Quaternion(), e0 = new THREE.Euler(), FX = () => G.fx;
  const put = (o, i) => { if (o.m.parent) o.m.parent.remove(o.m); (spare[o.k] = spare[o.k] || []).push(o.m); left.splice(i, 1); };
  const clear = () => { for (let i = left.length - 1; i >= 0; i--) put(left[i], i); };
  function lay(k, pos, quat, turn, v, mode) {
    if (left.length > 11) put(left[0], 0); const m = (spare[k] = spare[k] || []).pop() || model(k); m.visible = true; m.scale.setScalar(TH[k].swell || 1); m.position.copy(pos); m.quaternion.copy(quat); if (m.userData.turn && turn) m.userData.turn.quaternion.copy(turn);
    G.scene.add(m); left.push({ k, m, v, mode, t: 0, n: 0, rest: false, w: V(U.rand(-7, 7), U.rand(-3, 3), U.rand(-7, 7)) });
  }
  const noise = (D, p, soft) => {
    if (D.say === 'bell') snd('ordeal', 'bell', p, soft ? 0.25 : 0.6); else if (D.say === 'bones') snd('bones', p, 0.6); else if (D.say === 'glass') snd('breakObj', p, 'ceramic'); else if (D.say === 'shing') snd('shing', p);
    else if (D.end === 'break' && !soft) snd('breakObj', p, D.say); else snd('impact', p, D.say);
  };
  // met: what it met that is solid ({ normal }), or nothing: one of the players, or a guard
  function over(p, met) {
    const D = TH[p.th], at = p.pos.clone(), n = met ? met.normal : UP, M = G.world && G.world.mats, D0 = D.deb && M ? M[D.deb] || M.rock : null; if (p._over) return; p._over = true; if (D.end === 'stuck') return;
    noise(D, at);
    if (D.end === 'break' || D.end === 'splat') { if (D0) FX().debris(at, D0, 8, D.r * 0.42, 5); FX().dust(at, n, D.deb === 'rock' ? 0x8a8070 : D.deb === 'wood' ? 0x6a5640 : 0xb8b4aa, 7); if (D.say === 'glass') FX().sparks(at, n, 10, 0xdfeaf4, 5); if (D.end === 'splat') FX().sparks(at, n, 18, 0xffa040, 7); if (D.fx === 'wet') FX().sparks(at, n, 8, 0xbfe0e8, 4); return; }
    if (D.end === 'burst') { if (D.fx === 'light') { FX().sparks(at, n, 20, 0xffe0a0, 8); return; } FX().explosion(at, 1.5, 0xffb070, { decal: false }); FX().smoke(at, 8, 1.1, 0xe0e6ea, 1, 1.3); if (D0) FX().debris(at, D0, 6, 0.22, 8); G.sfx.explosion(at, 0.9); return; }
    const t = p.mesh.userData.turn, tq = t ? t.quaternion : null;
    if (D.end === 'stick' && met) { lay(p.th, at.addScaledVector(p.vel.clone().normalize(), -D.bury), p.mesh.quaternion, tq, V(), 'stick'); return; }
    const v = p.vel.clone(), d = v.dot(n); if (met) v.addScaledVector(n, -1.35 * d).multiplyScalar(0.4); else v.multiplyScalar(-0.15).setY(1.5); lay(p.th, at.addScaledVector(n, 0.12), p.mesh.quaternion, tq, v, 'fall');
  }
  // (innermost, so that it is there on every page that is told of the shot)
  const sp0 = CO.spawnProjectile;
  CO.spawnProjectile = function (o) {
    const p = sp0.apply(this, arguments), D = o && o.th && TH[o.th]; if (!D || !p || p.dead || !p.mesh) return p;
    if (!D.as) { dress(p.mesh, o.th); if (p.mesh.userData.turn) p.mesh.userData.turn.quaternion.identity(); }
    const w0 = p.onHitWorld, n0 = p.onEnd; p.onHitWorld = function (h) { over(p, h); if (w0) w0.apply(this, arguments); }; p.onEnd = function () { if (p.life > 0) over(p, null); if (n0) n0.apply(this, arguments); }; return p;
  };
  const shed = {
    grit: (p, a) => FX().norm.spawn(a.x, a.y, a.z, U.rand(-0.3, 0.3), U.rand(-0.1, 0.3), U.rand(-0.3, 0.3), 0.5, 0.08, 0.24, 0.5, 0.46, 0.4, 0.4, 0.2, 1),
    wet: (p, a) => FX().drops.spawn(a.x + U.rand(-0.3, 0.3), a.y + U.rand(-0.3, 0.3), a.z + U.rand(-0.3, 0.3), p.vel.x * 0.3, p.vel.y * 0.3, p.vel.z * 0.3, U.rand(0.3, 0.6), U.rand(0.012, 0.026), 0.5, 0.58, 0.62, 9.8, 0.3, 0.03),
    gas: (p, a) => FX().norm.spawn(a.x, a.y, a.z, p.vel.x * 0.15, p.vel.y * 0.15, p.vel.z * 0.15, 0.5, 0.1, 0.4, 0.86, 0.88, 0.9, 0.4, -0.1, 1),
    arc: (p, a) => { if (Math.random() < 0.4) FX().sparks(a, null, 1, 0xbfe0ff, 2); },
    gem: (p, a) => { if (Math.random() < 0.4) FX().sparks(a, null, 1, 0xc8a8ff, 1.5); },
    light: (p, a) => FX().add.spawn(a.x, a.y, a.z, 0, 0, 0, 0.28, 0.16, 0.02, 0.75, 0.6, 0.35, 0.7, 0, 0),
    ember: (p, a) => { FX().add.spawn(a.x + U.rand(-0.35, 0.35), a.y + U.rand(-0.35, 0.35), a.z + U.rand(-0.35, 0.35), p.vel.x * 0.15, p.vel.y * 0.15, p.vel.z * 0.15, 0.4, 0.16, 0.02, 1, 0.45, 0.12, 0.8, 0, 0); if (Math.random() < 0.25) FX().sparks(a, null, 1, 0xffa040, 2); },
    leaf: (p, a) => { if (Math.random() < 0.15) FX().norm.spawn(a.x, a.y, a.z, U.rand(-1, 1), U.rand(-0.2, 1), U.rand(-1, 1), 1.1, 0.09, 0.07, 0.82, 0.77, 0.62, 0.9, 0.5, 1); },
  };
  const cu0 = CO.update;
  CO.update = function (dt) {
    const r = cu0.apply(this, arguments);
    for (const p of CO.projectiles) { const D = p.th && TH[p.th]; if (!D || p.stuck) continue; const f = p.mesh.userData.turn; if (f) { e0.set(p.t * D.turn[0], p.t * D.turn[1], p.t * D.turn[2]); f.quaternion.setFromEuler(e0); } if (dt > 0 && D.fx && Math.random() < dt * 45) shed[D.fx](p, p.pos); }
    for (let i = left.length - 1; i >= 0; i--) {
      const o = left[i], D = TH[o.k], m = o.m; o.t += dt; if (o.t > 4) { put(o, i); continue; } if (o.t > 3.4) m.scale.setScalar(Math.max(0.01, (4 - o.t) / 0.6)); if (o.mode === 'stick' || o.rest || !(dt > 0)) continue;
      o.v.y -= 16 * dt; const L = o.v.length() * dt, h = L > 1e-4 && G.world.raycast ? G.world.raycast(m.position, o.v.clone().normalize(), L + 0.18) : null;
      if (h) { const d = o.v.dot(h.normal); o.v.addScaledVector(h.normal, -1.35 * d).multiplyScalar(0.6); o.w.multiplyScalar(0.55); if (o.n++ < 2 && -d > 2) noise(D, m.position, true); if (h.normal.y > 0.5 && (o.v.length() < 1.4 || o.n > 6)) { o.rest = true; continue; } }
      m.position.addScaledVector(o.v, dt); const w = o.w.length(); if (w > 0.01) m.quaternion.premultiply(qx.setFromAxisAngle(o.w.clone().multiplyScalar(1 / w), w * dt)); if (G.world.killY !== undefined && m.position.y < G.world.killY - 5) put(o, i);
    }
    return r;
  };
  for (const n of ['purgeHostile', 'purgeWhere']) { const f = CO[n]; if (f) CO[n] = function () { clear(); return f.apply(this, arguments); }; }
  { const f = G.vfx.clear; G.vfx.clear = function () { clear(); return f.apply(this, arguments); }; }

  // ------------------------------------------------ the running of it
  // hint, dmg, reach, ok, eye, gap: as in fboss_air.js. kinds: what it throws, one after another. row: how many. v: how fast it flies (m/s), g: how much it falls (m/s2),
  // flat: of the kinds that go straight. wind / again: s from the beginning to the moment it leaves the hand, of the first and of each after it. rest: s of the way back.
  // at(b, a): where it is held, in the world. keys(b, a, s): the pose, by s: r the thing fetched, w drawn back, t the swing (it leaves the hand at 0.6), o the way back (each 0-1).
  // from: how much of s.r is over before the thing is to be seen (1: only as it is drawn back). grow: it comes to be in the hand. got(b, a) as it is taken, gone(b, a) as it leaves. move(b, a, dt): what its feet do.
  // slow: how long its eye takes to follow a turn (s): who goes straight on is led as ever, who has just turned about is led too little or the wrong way.
  // set: how long before it lets go its mind is made up (s): where they were and how they went then is what it throws by, carried on to when it gets there.
  // sw: how long the swing lasts, for a heavy one. lag: how far the body is behind its pose as it swings (s): that much sooner does it begin. n: how many leave together. off(b, a): all put back, also when it is cut short. own: a node of its own body is the thing in the hand
  const SW = 0.26, REL = 0.6, LEAD = [1, 0.75, 1], who = () => MV.who();
  const live = (a) => { const s = AIR.stateOf(a.who); return s && s.h > AIR.H && a.who === who() && !BS.swapMerc ? s : null; };
  const wind = (sp, a) => Math.max(0.75, a.i ? sp.again || 0.85 : sp.wind || 1.05);
  const mix = (s, a, k) => lerp(lerp(lerp(lerp(a, k[0], s.r), k[1], s.w), k[2], s.t), a, s.o);
  // the numbers of a pose carried from what they are through [fetched, drawn back, thrown] and back again
  const pose = (a, T, K, s) => { const z = a.z || (a.z = {}); for (const k in K) { if (z[k] === undefined) z[k] = T[k] || 0; T[k] = mix(s, z[k], K[k]); } };
  const held = (b, a) => b._th && b._th[a.kind];
  function begin(b, a) {
    const sp = a.sp; a.ts = AIR.clock(); a.ph = 0; a.W = wind(sp, a) + (sp.more ? sp.more(b) : 0) + (a.i ? U.rand(0, 0.18) : 0); a.kind = sp.kinds[(a.i + (b._thK || 0)) % sp.kinds.length]; a.took = a.let = a.swung = false; a.fx = null;
    AIR.room(a.W + 0.5, true); a.at = AIR.chest(); a.s = { r: 0, w: 0, t: 0, o: 0 };
  }
  // how they turn on their way: rad/s, as seen over the last moments (nothing of one who has just turned about)
  function bend(a, dt) {
    const s = AIR.stateOf(a.who); if (!s || !(dt > 0)) return; if (a.sp.slow) { if (!a.sv) a.sv = s.v.clone(); a.sv.lerp(s.v, Math.min(1, dt / a.sp.slow)); } const h = Math.hypot(s.v.x, s.v.z), y = Math.atan2(s.v.x, s.v.z);
    if (h < 3) { a.om = 0; a.vy = undefined; return; } const w = a.vy === undefined ? 0 : U.wrapAngle(y - a.vy) / dt; a.vy = y; a.om = Math.abs(w) > 5 ? 0 : (a.om || 0) + (U.clamp(w, -1.6, 1.6) - (a.om || 0)) * Math.min(1, dt * 7);
  }
  function lead(a, T, k) {
    const f = a.fx, c = f ? f.c.clone() : AIR.chest(), s = AIR.stateOf(a.who); if (!s || !live(a)) return a.at.clone(); if (f) T += AIR.clock() - f.t; const v = f ? f.v : a.sv || s.v, th = ((f ? f.om : a.om) || 0) * (T * 0.5 + (a.sv ? a.sp.slow : 0)), sn = Math.sin(th), cs = Math.cos(th), x = v.x * cs + v.z * sn, z = v.z * cs - v.x * sn;
    const bob = Math.abs(a.my - c.y) < 0.9, p = V(c.x + x * T * k, bob ? a.my : c.y + (f ? f.vy : s.v.y) * T * k * 0.8, c.z + z * T * k); if (s.base !== null) p.y = Math.max(p.y, Math.min(c.y, s.base + 2.2)); return p.distanceToSquared(c) > 0.01 ? AIR.wayTo(c, p, 0) : c;
  }
  // whether an arc is open as far as them
  const clearArc = (p, v, g, T) => { const q = p.clone(), n = V(); for (let i = 1; i <= 7; i++) { const t = T * i / 7; n.copy(p).addScaledVector(v, t); n.y -= 0.5 * g * t * t; if (!AIR.open(q, n)) return false; q.copy(n); } return true; };
  function loose(b, a) {
    const sp = a.sp, D = TH[a.kind], from = (b._thW && a.took ? b._thW : sp.at(b, a)).clone(); a.from = from; let T = AIR.HOLD, at = AIR.chest();
    for (let i = 0; i < 3; i++) {   // (HOLD s till the near side of it is at them)
      const L = from.distanceTo(at); T = U.clamp(L / (sp.v || 24), Math.max(0.34, AIR.HOLD * L / Math.max(1.5, L - D.r - 1.5)), 0.95); at = lead(a, T, LEAD[a.i % 3]); }
    const g0 = sp.g === undefined ? 10 : sp.g, v = V(); let g = g0; for (const k of [1, 0.45, 0]) { g = g0 * k; v.copy(at).sub(from).multiplyScalar(1 / T); v.y += g * T / 2; if (!g || clearArc(from, v, g, T)) break; }
    a.at = at; a.T = T; const n = sp.n || 1, sd = V(-v.z, 0, v.x).normalize(), dmg = AIR.most(sp.dmg, b.dmgScale) * b.dmgScale;
    for (let i = 0; i < n; i++) { const j = i - (n - 1) / 2, w = v.clone().addScaledVector(sd, j * 0.5 / T); if (n > 1) w.y += (i % 2 ? 0.45 : -0.15) / T; AIR.shoot(b.main || b.parts[0], from.clone().addScaledVector(sd, j * 0.3), at, T, { kind: D.as || a.kind, th: a.kind, vel: w, grav: g, dmg, radius: D.r, life: 6, swell: D.swell || 1, elem: D.elem }); }
    G.sfx.whoosh(0.9, sp.pitch || 0.8); if (sp.gone) sp.gone(b, a);
  }
  function run(b, a) {
    const sp = a.sp, now = AIR.clock(), dt = Math.min(0.1, Math.max(0, now - (a.lc === undefined ? now : a.lc))); a.lc = now;
    if (!a.on) {
      if (b._air && b._air !== a) AIR.bossTidy(b); a.on = true; a.i = 0; a.n = sp.row || 5; a.who = who(); b._air = a; AIR.start(b); b.airD = (b.airD || 0) + 1;
      if (b.hint) b.hint.length >= 3 ? b.hint(a, 'airT', '⚠ ' + sp.hint) : b.hint('airT', '⚠ ' + sp.hint); snd('attackWind', fpos(b, 3), true); begin(b, a);
    }
    let t = now - a.ts; const S0 = sp.sw || SW, s = a.s, c = AIR.chest(); bend(a, dt);
    if (a.ph === 0) {
      if (live(a)) a.at = c; a.my = a.my === undefined ? a.at.y : a.my + (a.at.y - a.my) * Math.min(1, dt * 3);
      const W0 = a.W - S0 * REL - (sp.lag || 0); s.r = sm(c01(t / (W0 * 0.42))); s.w = sm(c01((t - W0 * 0.42) / (W0 * 0.4))); s.t = Math.pow(c01((t - W0) / S0), 1.3);
      if (!a.took && (sp.from > 0.99 ? s.w > 0.02 : s.r > (sp.from === undefined ? 0.85 : sp.from))) { a.took = true; if (sp.got) sp.got(b, a); }
      if (!a.swung && s.t > 0) { a.swung = true; G.sfx.whoosh(0.5, (sp.pitch || 0.8) * 0.8); }
      if (sp.set && !a.fx && t >= a.W - sp.set && live(a)) { const q = AIR.stateOf(a.who); if (q) a.fx = { c: c.clone(), v: (a.sv || q.v).clone(), vy: q.v.y, om: a.om || 0, t: now }; }
      if (sp.move) sp.move(b, a, dt); else b.face(a.at, dt, 3.6); sp.keys(b, a, s, dt); if (t < a.W) return false;
      const near = sp.at(b, a).distanceTo(c) < (sp.min || 3); if (near) return true; loose(b, a); a.let = true; a.ph = 1; a.tw = now;
    }
    t = now - a.ts - (a.W - S0 * REL - (sp.lag || 0));
    if (a.ph === 1) { s.t = Math.pow(c01(t / S0), 1.3); sp.keys(b, a, s, dt); if (t < S0 + 0.1) return false; a.ph = 2; a.tr = now; }
    const R = sp.rest || 0.42; s.o = sm(c01((now - a.tr) / R)); sp.keys(b, a, s, dt); if (s.o < 1) return false;
    if (++a.i < a.n && AIR.room(wind(sp, a) + 0.5) && AIR.up() && (!sp.ok || sp.ok(b, AIR.up(), c))) { begin(b, a); return false; }
    b._thK = (b._thK || 0) + a.i; return true;
  }

  // the things in its hand: a node for each it can throw, put where the hand is once the body has been posed
  const bs0 = BS.start;
  BS.start = function (id) {
    const b = bs0.apply(this, arguments), sp = T[id]; if (!b || !sp || b._th) return b; b._th = {};
    if (!sp.own) for (const k of sp.kinds) { const h = new THREE.Group(), m = model(k); if (m.userData.halo) m.userData.halo.visible = true; h.add(m); h.visible = false; b.root.add(h); b._th[k] = h; }
    if (sp.made) sp.made(b); return b;
  };
  const o1 = new THREE.Object3D(), q1 = new THREE.Quaternion();
  function carry(b) {
    const a = b._air && b._air.sp.throws && b.act === b._air && !b.dead ? b._air : null, on = a && a.ph === 0 && a.took && !a.let ? a.kind : null; for (const k in b._th) if (b._th[k].visible && k !== on) b._th[k].visible = false; if (!on) { b._thW = null; return; }
    const sp = a.sp, D = TH[on], h = b._th[on], s = a.s; b.root.updateMatrixWorld(true); const w = sp.at(b, a); b._thW = w; if (!h) return;
    h.visible = true; h.position.copy(b.root.worldToLocal(w.clone())); o1.position.copy(w); const f = D.nose ? -1 : 1; o1.lookAt(w.x + (a.at.x - w.x) * f, w.y + (a.at.y - w.y) * f, w.z + (a.at.z - w.z) * f);
    b.root.getWorldQuaternion(q1).invert(); h.quaternion.copy(q1).multiply(o1.quaternion).multiply(qx.setFromAxisAngle(V(1, 0, 0), -D.back * s.w * c01(1 - s.t / 0.6))); h.scale.setScalar((sp.grow ? Math.max(0.05, s.w) : 1) / (b.root.scale.x || 1));
  }
  const bu0 = BS.update;
  BS.update = function () { const r = bu0.apply(this, arguments), b = BS.active; if (b && b._th) try { carry(b); } catch (e) { console.error(e); } return r; };

  // ------------------------------------------------ who throws what
  const T = (AIR.throws = {}), Gm = () => (G.world && G.world.mats) || {};
  const dust = (p, c, n) => FX().dust(p, UP, c || 0x6a5a48, n || 8), chips = (p, m, n) => { const M = Gm(); if (M[m]) FX().debris(p, M[m], n || 5, 0.16, 3.5); };
  const stepBack = (b, a, dt, L0, v) => { const L = hd(b.pos, a.at) || 1; return L < L0 ? [(b.pos.x - a.at.x) / L, (b.pos.z - a.at.z) / L, v * dt] : null; };
  const overhead = (b, far, k, lo) => { const c = AIR.chest(); return c.y - (b.pos.y || 0) > lo ? 0 : Math.max(0, Math.min(1.6, (far - hd(b.bp || b.pos, c)) / k - 0.9)); };
  // a man's body, the left arm: the thing from (x, y, z in its own measure), drawn back past the ear, thrown with the whole back
  const leftArm = (b, a, s, x, y, z, o) => { const e = upTo(fpos(b, 4), a.at); b.ps.lm = 2; pose(a, b.ps, Object.assign({ pit: [0.12, -0.1 - 0.3 * e, 0.3], yaw: [0.3, 0.62, -0.42], roll: [0.04, -0.1, 0.08], hp: [0, -0.15 - 0.4 * e, -0.3 * e], hy: [-0.08, -0.12, -0.03], lf: [-0.05, -0.34, -0.26], rf: [0.1, 0.34, 0.36], lx2: [x, 0.5, 0.1], ly2: [y, 1.98, 1.72 + 0.25 * e], lz2: [z, -0.42, 0.82] }, o || {}), s); b.pr = s.t > 0 && !s.o ? 30 : 10; };
  const handW = (b) => b.handW().clone();

  // 棺担ぎ: a gravestone off the back of the coffin
  T.fb_grave = { slow: 0.08, hint: '墓石の投げつけ — 切り返せ', dmg: 38, kinds: ['th_slab'], v: 20, g: 12, wind: 1.15, again: 0.95, pitch: 0.6, at: handW, got(b) { const p = handW(b); dust(p, 0x6a5a48, 6); snd('stoneGrind', p, 0.5); }, keys(b, a, s) { leftArm(b, a, s, 0.34, 1.2, -0.34); } };
  // 晩鐘の鐘撞き: one of the hand bells at its belt
  T.fb_dusk = { hint: '手鐘の投げつけ — 切り返せ', dmg: 28, kinds: ['th_bell'], v: 23, g: 11, at: handW, got(b) { snd('ordeal', 'bell', handW(b), 0.3); }, keys(b, a, s) { leftArm(b, a, s, 0.42, 0.95, 0.02); } };
  { const f = T.fb_dusk; f.at = (b) => b.J.arms[1].hand.localToWorld(V(0, -0.12, 0)); f.got = (b) => snd('ordeal', 'bell', f.at(b), 0.3); }
  // 狩りの城伯: the javelins out of his quiver
  T.fb_castle = { slow: 0.05, hint: '投げ槍 — 切り返せ', dmg: 21.6, kinds: ['th_spear'], v: 29, g: 7, wind: 0.95, again: 0.8, row: 6, pitch: 1, own: 1, at: handW, got(b) { b.J.javH.visible = true; }, gone(b) { b.J.javH.visible = false; }, off(b) { b.J.javH.visible = false; }, keys(b, a, s) { leftArm(b, a, s, 0.26, 1.55, -0.28); } };
  // 首無しの騎将: the javelins from the saddle
  T.fb_battlefield = {
    slow: 0.08, hint: '投げ槍 — 切り返せ', dmg: 21.6, kinds: ['th_spear'], v: 29, g: 7, wind: 0.95, again: 0.8, row: 6, pitch: 1, own: 1, at: (b) => b.J.wpn.localToWorld(V(0, 0, 0.05)), got(b) { b.J.jav.visible = true; }, gone(b) { b.J.jav.visible = false; }, off(b) { b.J.jav.visible = false; b.J.lance.visible = b.horseOn; },
    keys(b, a, s) { const e = upTo(fpos(b, b.horseOn ? 4 : 2.6), a.at); b.J.lance.visible = false; b.J.sword.visible = !b.horseOn && !a.took && a.i === 0; pose(a, b.ps, { yaw: [-0.15, -0.55, 0.42], pit: [0.2, -0.2 - 0.3 * e, 0.28], roll: [0.06, -0.14, 0.08], gx: [-0.42, -0.4, -0.1], gy: [0.95, 1.8, 1.75 + 0.2 * e], gz: [0.05, -0.5, 0.72], ry: [0.2, 0, 0], re: [0.5, e, e] }, s); b.pr = s.t > 0 && !s.o ? 30 : 10; },
  };
  // 門破りの巨兵: a block of the floor, or a beam of the gate, taken up on the ram's head and heaved over the shoulder
  T.fb_gate = {
    sw: 0.34, slow: 0.25, set: 0.1, hint: '大岩の投げ上げ — 切り返せ', dmg: 18, kinds: ['th_boulder', 'th_beam'], v: 24, g: 12, wind: 1.25, again: 1.0, pitch: 0.55, from: 0.9, at: (b) => b.headW().add(V(0, 0.55, 0)),
    got(b, a) { const p = b.headW().setY((b.pos.y || 0) + 0.3); dust(p, 0x6a5a48, 12); chips(p, a.kind === 'th_beam' ? 'wood' : 'rock', 6); snd('breakObj', p, a.kind === 'th_beam' ? 'wood' : 'stone'); },
    keys(b, a, s) { pose(a, b.ps, { pit: [0.78, 0.5, -0.28], yaw: [0.1, -0.3, 0.2], hy: [-0.26, -0.24, -0.02], hp: [-0.3, -0.6, -0.35], gx: [-0.2, -0.24, -0.1], gy: [0.92, 1.0, 1.95], gz: [0.24, 0.0, 0.3], ry: [0.1, -0.1, 0.05], re: [-0.82, -0.36, 1.15], lf: [0.34, 0.38, 0.34], rf: [-0.28, -0.34, -0.22] }, s); b.pr = s.t > 0 && !s.o ? 30 : 9; },
  };
  // 畑守りの案山子: the pitchfork put over its back, and the sickles at its belt thrown one after another
  T.fb_hamlet = {
    slow: 0.25, hint: '草刈り鎌の投げつけ — 切り返せ', dmg: 33.6, kinds: ['th_sickle'], v: 27, g: 6, wind: 1.2, again: 0.85, pitch: 1.1, from: 0.9, at: (b) => b.J.arms[1].hand.localToWorld(V(0, -0.16, 0)), got(b) { snd('shing', this.at(b)); },
    made(b) { const n = b.J.fork.clone(); n.visible = false; n.position.set(0.02, 0.34, -0.26); n.quaternion.setFromUnitVectors(FWD, V(0.5, 0.84, -0.1).normalize()); b.J.spine.add(n); b._forkB = n; },
    off(b) { b.J.fork.visible = true; if (b._forkB) b._forkB.visible = false; },
    keys(b, a, s) {
      const e = upTo(fpos(b, 4), a.at), u = a.i ? 1 : sm(c01((s.r - 0.45) / 0.55)), on = a.i > 0 || s.r > 0.42; b.J.fork.visible = !on; if (b._forkB) b._forkB.visible = on;
      pose(a, b.ps, { hy: [-0.1, -0.25, 0], pit: [0.16, -0.15 - 0.3 * e, 0.36], yaw: [0.35, 0.75, -0.5], hp: [0.1, -0.2 - 0.4 * e, -0.3], lf: [0, -0.34, -0.25], rf: [0.12, 0.4, 0.42], fx: [lerp(0.2, 0.4, u), 0.62, 0.1], fy: [lerp(1.85, 0.95, u), 2.1, 1.75 + 0.3 * e], fz: [lerp(-0.3, -0.05, u), -0.5, 0.95], fry: [0, 0, 0], fre: [lerp(1.4, 0.6, u), 1.1, 0.3], sx: [-0.66, -0.7, -0.6], sre: [0.9, 0.6, 0.8] }, s); b.pr = s.t > 0 && !s.o ? 30 : a.i ? 11 : 13;
    },
  };
  // 納骨壁の大百足: a mouthful of the dead out of the floor, spat with a throw of the head
  T.fb_catacombs = {
    slow: 0.25, hint: '骨吐き — 切り返せ', dmg: 11, n: 3, kinds: ['th_bone'], v: 23, g: 6, wind: 1.15, again: 0.9, rest: 0.5, pitch: 1, eye: (b) => V(b.pos.x, Math.max(1.5, b.hy), b.pos.z), ok: (b) => b.hy > 0, at: (b) => b.J.head.localToWorld(V(0, -0.22, 1.25)),
    got(b) { const p = V(b.pos.x, 0.4, b.pos.z); if (b.bones) b.bones(p, 8); snd('bones', p, 0.8); }, gone(b, a) { snd('monster', b.pos.clone(), 'hiss', 0.7, 0.8); dust(a.from, 0xb8a888, 6); },
    keys(b, a, s, dt) { const e = upTo(V(b.pos.x, 5, b.pos.z), a.at); pose(a, b, { hy: [2.4, 4.3, 6.4], hpit: [0.75, 0.35, -0.75 * e], jaw: [1, 0.32, 1] }, s); b.gait += dt * 6 * (1 - s.w); },
  };
  // 水葬の大蛸: what lies sunk about it, in the crook of an arm
  T.fb_flooded = {
    sw: 0.34, hint: '沈み物の投げつけ — 切り返せ', dmg: 24, kinds: ['th_barrel', 'th_wet'], v: 25, g: 13, wind: 1.3, again: 1.1, pitch: 0.55, from: 0.9, ok: (b) => b.freeArms().length > 0 && !b.under, at: (b, a) => (a.arm ? a.arm.P[14].clone().add(V(0, 0.3, 0)) : fpos(b, 7)),
    got(b, a) { const p = this.at(b, a).setY(b.wy); if (G.Water) G.Water.splash(p, 1.4, { column: true }); snd('monster', p, 'groan', 0.4, 0.9); },
    keys(b, a, s) {
      if (!a.arm || a.arm.dead) { if (a.arm && a.arm.busy === a) a.arm.busy = null; a.arm = a.ph ? null : b.pickArm(P().pos); if (!a.arm) return; a.arm.busy = a; a.tip = a.arm.P[14].clone(); }
      const R = b.armRoot(a.arm, V()), d = V(a.at.x - R.x, 0, a.at.z - R.z).normalize(), side = V(-d.z, 0, d.x), q = (f, y, x) => R.clone().addScaledVector(d, f).addScaledVector(side, x || 0).setY(y), v3 = (A, B, C, D) => V(mix(s, A.x, [B.x, C.x, D.x]), mix(s, A.y, [B.y, C.y, D.y]), mix(s, A.z, [B.z, C.z, D.z])), e = upTo(R, a.at);
      const tip = v3(a.tip, q(3.2, b.wy + 0.1, 1.5), q(-3.2, 8.6), q(5.2, 7.4 + 3 * e)); b.setCtl(a.arm, q(0.3 - 0.9 * s.w * (1 - s.t), R.y + 3.6), v3(q(1, 4.5), q(2.4, b.wy + 3.4, 0.8), q(-1.6, 7.6), q(2.2, 7.6 + 1.5 * e)), tip, 0.04, 0, s.t > 0 && !s.o ? 34 : 9, 0.9); b.lean = mix(s, 0, [0.1, -0.2, 0.16]);
    },
    off(b, a) { if (a.arm && a.arm.busy === a) a.arm.busy = null; b.lean = 0; },
  };
  // 鉱滓の王: a fist sunk in its own melt, and what comes up with it slung overhand
  T.fb_foundry = {
    sw: 0.34, lag: 0.08, hint: '溶鉄の投げつけ — 切り返せ', dmg: 26, kinds: ['th_slag'], v: 29, g: 11, wind: 1.2, again: 0.95, pitch: 0.55, from: 0.95, at: (b, a) => b.arms[a.i % 2].fist.localToWorld(V(0, 0.1, 1.9)),
    got(b, a) { const p = b.arms[a.i % 2].fist.getWorldPosition(V()); FX().sparks(p, UP, 18, 0xffa040, 6); snd('monster', b.pos, 'gurgle', 0.6, 0.9); }, gone(b, a) { FX().sparks(a.from, null, 12, 0xffb050, 6); },
    keys(b, a, s) { const i = a.i % 2, sd = i ? 1 : -1; b.armSet(i, 1 - 0.999 * s.o, mix(s, -0.3, [0.38, -1.85, -0.8]), sd * mix(s, 0.1, [0.3, 0.4, -0.18]), mix(s, 0, [0.1, -0.3, 0.05]), s.t > 0 && !s.o ? 44 : 9); b.bodyTilt = mix(s, 0, [0.16, -0.24, 0.16]); b.squat = mix(s, 0, [0.38, 0.1, 0]); b.jawT = mix(s, 0.2, [0.4, 0.8, 1]); },
    off(b) { b.squat = 0; b.bodyTilt = 0; for (const i of [0, 1]) b.armSet(i, 0, 0, 0, 0, 4); },
  };
  // 万年氷の古象: ice grown on the end of its trunk, and whipped off it
  T.fb_frozen = {
    hint: '氷槍 — 切り返せ', dmg: 23, kinds: ['th_ice'], v: 29, g: 5, wind: 1.2, again: 0.95, pitch: 1, from: 1, grow: 1, at: (b) => b.tipW(V()), more: (b) => overhead(b, 11.5, 3.4, 16), min: 2,
    got(b) { snd('ice', b.tipW(V())); }, gone(b, a) { FX().sparks(a.from, null, 10, 0xe0f4ff, 5); },
    move(b, a, dt) { b.mv = 0; const m = stepBack(b, a, dt, 12, 3.4); if (m && a.at.y - (b.pos.y || 0) < 16) { b.groundMove(m[0], m[1], 3.4, dt, b.S.radius); b.mv = 0.8; b.walk -= dt * 3.4 * 0.68 / 2.4; } b.face(a.at, dt, 2.6); if (a.s.w > 0 && Math.random() < dt * 30) FX().sparks(b.tipW(V()), null, 2, 0xe0f4ff, 2); },
    keys(b, a, s) { pose(a, b.ps, { bh: [0.1, 0.5, 0.05], bz: [-0.1, -0.35, 0.1], bp: [-0.05, -0.32, 0.06], nk: [0.25, -0.38, 0.14], hp: [0.25, -0.55, -0.05], tb: [0.1, -2.6, -1.15], tc: [1.2, -1.35, 0.25], jaw: [0.1, 0.4, 0.35], ear: [0.2, 0.9, 0.5], hfz: [0, -0.3, -0.1], ffz: [0, 0.15, 0.22] }, s); b.pr = s.t > 0 && !s.o ? 25 : 7; },
  };
  // 鉱脈の女王: a cluster broken out of the floor with the jaws, and flung off them
  T.fb_mine = {
    slow: 0.25, hint: '結晶の投げつけ — 切り返せ', dmg: 12, n: 3, kinds: ['th_gem'], v: 27, g: 6, wind: 1.15, again: 0.9, pitch: 1.2, from: 0.9, ok: (b) => !(b.hy < 0), at: (b) => b.J.head.localToWorld(V(0, -0.1, 1.75)), got(b) { const p = this.at(b); FX().sparks(p, null, 14, 0xc8a8ff, 5); snd('ice', p); chips(p, 'rock', 5); },
    keys(b, a, s) { const e = upTo(fpos(b, 2.5), a.at); pose(a, b.ps, { by: [-0.2, -0.1, 0.55], bz: [0.25, -0.5, 0.35], bp: [0.26, 0.16, -0.38 - 0.25 * e], hp: [0.4, 0.5, -0.4 - 0.4 * e], jaw: [0.3, 0.25, 1], ely: [0.1, 0.55, 0.3], ant: [0.2, -0.6, 0.3], gl: [1, 3, 1.4], fr: [0, 0.8, 0.3], ap: [0, -0.1, 0.1] }, s); b.pr = s.t > 0 && !s.o ? 30 : 8; },
  };
  // 一号機: a girder in the claw, swung back and slung up underhand
  T.fb_plant = {
    sw: 0.36, lag: 0.13, set: 0.25, hint: '鉄骨の投げ上げ — 切り返せ', dmg: 45, kinds: ['th_girder'], v: 28, g: 12, row: 4, wind: 1.35, again: 1.1, rest: 0.55, pitch: 0.5, from: 0.9, ok: (b) => !b.grab || b.grab.mode === 'dock', at: (b) => b.J.arm.wrist.localToWorld(V(0, -1.15, 0)),
    got(b) { const p = this.at(b); FX().sparks(p, null, 10, 0xffd8a8, 5); snd('impact', p, 'metal'); snd('chain', 0.6, 0.8); }, move(b, a, dt) { b.face(a.at, dt, 2.6); },
    keys(b, a, s) { const e = upTo(fpos(b, 6), a.at); pose(a, b.T, { crouch: [1.25, 0.7, 0.1], lean: [0.3, 0.12, -0.16], twist: [0.1, 0.5, -0.3], aY: [0.2, 0.5, 0.05], aP: [-0.3, 0.6, -1.7 - 0.35 * e], aE: [-0.35, -0.2, -0.12], wrist: [0, 0.2, -0.3], jaw: [0.1, 0.05, 1], headP: [0.25, -0.2, -0.4] }, s); },
  };
  // 天秤の主: the light gathered on the point of its spear, and thrown off it with the whole of the arm
  T.fb_sanctum = {
    hint: '光の槍 — 切り返せ', gap: 5, dmg: 28, kinds: ['th_light'], v: 31, g: 0, wind: 1.25, again: 1.0, rest: 0.5, pitch: 1.3, from: 0.9, grow: 1, eye: (b) => fpos(b, 6), ok: (b, s, c) => fpos(b, 8).distanceTo(c) > 4.9, more: (b) => overhead(b, 10.5, 3.6, 17), min: 2, at: (b) => b.spearTip(V()), got(b, a) { snd('lanceCharge', a.W * 0.6); }, gone(b, a) { snd('shing'); FX().sparks(a.from, null, 16, b.J.v.glow, 8); },
    move(b, a, dt) { b.face(a.at, dt, 3); const m = stepBack(b, a, dt, 11, 3.6); if (m) b.stepMove(m[0], m[1], 3.6, dt); if (a.s.w > 0 && Math.random() < dt * 24) FX().sparks(b.spearTip(V()), null, 2, b.J.v.glow, 4); },
    keys(b, a, s) {
      const Q = b.T, k = s.w * (1 - s.o); Q.roll = Q.beat = Q.headY = 0; pose(a, Q, { crouch: [0.08, 0.14, 0.12], lean: [0.04, -0.24, 0.18], twist: [-0.15, -0.55, 0.4], headP: [-0.1, -0.4, -0.3], wF: [0.4, 0.1, 0.65], wU: [0.2, 0.75, 0.1] }, s);
      const d = [0, 0, 0]; b.aimDir(a.at.clone(), d); const R0 = [0.02, 1, 0.06]; for (let i = 0; i < 3; i++) { Q.rh[i] = mix(s, [-0.27, 0.2, 0.2][i], [[-0.3, 0.34, 0.1][i], [-0.3, 0.62, -0.32][i], [-0.1, 0.74, 0.55][i]]); Q.lh[i] = mix(s, [0.3, 0.16, 0.24][i], [[0.3, 0.3, 0.34][i], [0.28, 0.55, 0.44][i], [0.36, 0.2, -0.05][i]]); Q.rd[i] = lerp(R0[i], d[i], k); } Q.rp[0] = -0.9; Q.rp[1] = 0.2; Q.rp[2] = -0.6;
    },
  };
  // 逆さ吊りの主: a block of the stone grown over its belly, torn off in the feet and slung from them
  T.fb_shaft = {
    lag: 0.07, hint: '岩の投げつけ — 切り返せ', dmg: 30, kinds: ['th_rock'], v: 23, g: 11, wind: 1.3, again: 1.05, rest: 0.5, pitch: 0.55, from: 0.9, eye: (b) => V(b.pos.x, b.alt, b.pos.z), ok: (b) => b.airborne(),
    at: (b) => { const L = b.J.legs, p = L[0].kn.localToWorld(V(0, -0.1, -0.78)); return p.lerp(L[1].kn.localToWorld(V(0, -0.1, -0.78)), 0.5); }, got(b) { const p = this.at(b); dust(p, 0x6a5a48, 10); chips(p, 'rock', 7); snd('breakObj', p, 'stone'); },
    move(b, a, dt) { b.face(a.at, dt, 5); const d = hd(b.pos, a.at); if (d < 9) b.flyTo(b.pos.x * 2 - a.at.x, b.pos.z * 2 - a.at.z, 8, dt); },
    keys(b, a, s) { const e = upTo(V(b.pos.x, b.alt, b.pos.z), a.at); pose(a, b.ps, { bp: [0.35, 0.4, -0.55 - 0.3 * e], hp: [0.95, -0.2, -0.1], jaw: [0.9, 0.3, 0.8], lg: [-1.0, 0.1, -2.1 - 0.3 * e], lift: [0.3, 0.55, 0.15], flap: [0.9, 1, 0.5], fold: [0.05, 0.1, 0] }, s); b.fr = 11; b.pr = s.t > 0 && !s.o ? 26 : 8; },
  };
  // 間借り人: what was left in the rooms: a tube out of the ceiling, a chair
  T.fb_backroom = {
    sw: 0.3, hint: '備品の投げつけ — 切り返せ', gap: 5, dmg: 27, kinds: ['th_tube', 'th_chair'], v: 25, g: 9, wind: 1.15, again: 0.95, pitch: 0.9, from: 0.9, eye: (b) => fpos(b, 6.5), at: (b, a) => b.J.arm[a.i % 2 ? 'r' : 'l'].hand.localToWorld(V(0, -0.2, 0.1)),
    got(b, a) { const p = this.at(b, a); if (a.kind === 'th_tube') { snd('brSnap', p, 0.6); FX().sparks(p, null, 12, 0xbfe0ff, 5); } else snd('impact', p, 'metal'); },
    keys(b, a, s) {
      const k = a.i % 2 ? 'r' : 'l', sd = a.i % 2 ? 1 : -1, up = a.kind === 'th_tube', e = upTo(fpos(b, 7), a.at), Q = b.T, z = a['z' + k] || (a['z' + k] = { x: Q[k + 'x'], y: Q[k + 'y'], z: Q[k + 'z'], p: Q[k + 'p'] || 0 });
      pose(a, Q, { my: [up ? 7.6 : 6.0, 6.7, 7.4], mz: [0.2, -0.5, 0.9], mp: [up ? -0.15 : 0.35, -0.25 * (1 + e), 0.12 - 0.3 * e], mw: [0, sd * 0.6, -sd * 0.5], mr: [0, -sd * 0.15, sd * 0.1], hp: [up ? -0.4 : 0.3, -0.35, -0.3] }, s);
      b.put(k, mix(s, z.x, [sd * 3, sd * 3.1, sd * 0.9]), mix(s, z.y, [up ? 9.6 : 0.9, 8.2, 8.2 + 1.5 * e]), mix(s, z.z, [1.9, -3.1, 5.0]), mix(s, z.p, [up ? 2.6 : 0.3, 2.3, 1.5]), sd * 1.2 * s.w * (1 - s.o), lerp(0.35, 0.05, s.t), 0.6, 0); b.kk = s.t > 0 && !s.o ? 30 : 11;
    },
  };
  // 禁書庫の司書: heavy books out of the cabinet of her breast, a hand for each
  T.fb_library = {
    hint: '本の投げつけ — 切り返せ', dmg: 26, kinds: ['th_book'], v: 24, g: 10, row: 6, wind: 1.15, again: 0.85, rest: 0.36, pitch: 0.8, from: 0.8, eye: (b) => fpos(b, 6), at: (b, a) => b.J.arm[a.i % 2 ? 'r' : 'l'].hand.localToWorld(V(0, -0.25, 0.1)),
    got(b, a) { const p = this.at(b, a); snd('lbRustle', p, 0.5); if (b.scraps) b.scraps(p, 4, 3); }, gone(b, a) { if (b.scraps) b.scraps(a.from, 4, 4); },
    keys(b, a, s) {
      const k = a.i % 2 ? 'r' : 'l', sd = a.i % 2 ? 1 : -1, e = upTo(fpos(b, 6), a.at), Q = b.T, z = a['z' + k] || (a['z' + k] = { x: Q[k + 'x'], y: Q[k + 'y'], z: Q[k + 'z'], p: Q[k + 'p'] || 0 });
      pose(a, Q, { py: [3.75, 3.6, 3.95], pz: [0, -0.3, 0.3], pw: [0, sd * 0.3, -sd * 0.25], cp: [0.3, -0.1 - 0.25 * e, 0.3 - 0.2 * e], cw: [0, sd * 0.45, -sd * 0.4], hp: [0.5, -0.3 * (1 + e), -0.3] }, s); b.look.open = mix(s, 0.36, [1, 0.8, 0.5]); b.look.light = mix(s, 1, [2, 1.6, 1.2]);
      b.put(k, mix(s, z.x, [sd * 0.55, sd * 3.0, sd * 0.7]), mix(s, z.y, [4.7, 7.6, 7.3 + 1.4 * e]), mix(s, z.z, [1.9, -1.5, 4.4]), mix(s, z.p, [1.2, 2.3, 1.5]), sd * 0.9 * s.w * (1 - s.o), lerp(0.8, 0.05, s.t), 0.8, 0.1); b.kk = s.t > 0 && !s.o ? 30 : 12;
    },
  };
  // 迷子係: what it has behind its back: a basket with the shopping still in it, a post of the queue
  T.fb_mall = {
    hint: '売り場の物の投げつけ — 切り返せ', dmg: 25, kinds: ['th_basket', 'th_pole'], v: 23, g: 11, wind: 1.15, again: 0.95, pitch: 0.75, eye: (b) => fpos(b, 6), at: (b) => b.handW[b.phase >= 3 ? 'r' : 'l'].clone().add(V(0, 0.25, 0)), got(b) { snd('maSqueak', this.at(b), 0.6); },
    keys(b, a, s) {
      const r = b.phase >= 3, k = r ? 'r' : 'l', sd = r ? -1 : 1, e = upTo(fpos(b, 6), a.at); pose(a, b.T, { [k + 'x']: [sd * 1.3, sd * 2.7, sd * 0.9], [k + 'y']: [0.5, 4.3, 4.0 + 0.8 * e], [k + 'z']: [-1.4, -1.7, 2.7], twist: [sd * 0.45, sd * 0.6, -sd * 0.45], lean: [0.12, -0.2 - 0.15 * e, 0.26 - 0.2 * e], crouch: [0.5, 0.35, 0], hp: [0.1, -0.35 * (1 + e), -0.25], hr: [sd * 0.35, 0.1, 0], sq: [0.06, 0.1, -0.1] }, s); b.T.kh = s.t > 0 && !s.o ? 34 : 11;
    },
    gone(b) { b.sqv += 2; },
  };
  // 当直長: the pressure bottles of its own rack
  T.fb_station = {
    sw: 0.32, hint: 'ボンベの投げつけ — 切り返せ', dmg: 43, kinds: ['th_bottle'], v: 24, g: 9, wind: 1.3, again: 1.15, rest: 0.5, pitch: 1, own: 1, from: 0.9, eye: (b) => fpos(b, 5), ok: (b) => b.cans.some((q) => q.mode === 'rack' && !(q.back > 0)),
    can(b, a) { if (a.ci !== a.i) { this.free(b, a); a.ci = a.i; a.c = b.cans.find((q) => q.mode === 'rack' && !(q.back > 0)) || null; a.arm = b.nArms() > 2 ? 3 : 1; if (a.c) { a.c.mode = 'held'; a.c.grip = 0; a.c.arm = a.arm; a.c0 = a.c.p.setFromMatrixPosition(a.c.n.matrixWorld).clone(); } } return a.c; },
    free(b, a) { if (a.c) { if (a.c.mode === 'held') { a.c.mode = 'rack'; a.c.grip = 0; } a.c = null; } }, at: (b, a) => (a.c ? a.c.p.clone() : fpos(b, 6)), got(b, a) { if (a.c) a.c.grip = 1; if (G.sfx.mech) G.sfx.mech('boltBack', 0, 1.0); }, gone(b, a) { if (a.c) { b.canBack(a.c); a.c = null; } },
    move(b, a, dt) { b.face(a.at, dt, 2.8); },
    keys(b, a, s) {
      const c = a.ph ? a.c : this.can(b, a), i = a.arm || 1, Q = b.T, e = upTo(fpos(b, 5), a.at); Q.sh = 0.8; if (!a.took && c) { b.armTo(i, c.p.clone().setY(c.p.y - 0.2), -0.3, 0.9, -0.3, 12, -0.2); return; } if (s.o > 0.6) { b.restArm(i); return; }
      const f = (x) => mix(Object.assign({}, s, { o: 0 }), x[0], x); b.arm(i, f([2.6, 4.2, 1.2]), f([3.2, 6.2, 6.8 + 0.8 * e]), f([2.2, -2.4, 5.6]), f([0.2, 0.2, 0]), f([0.3, 0.4, 0.6]), f([-0.9, -0.8, 0.8]), 1, 0.4, 0.2, s.t > 0 && !s.o ? 30 : 11); Q.twist = mix(s, 0, [0.05, 0.5, -0.4]); Q.pitch = mix(s, 0, [0.05, -0.35, -0.1]);
    },
    off(b, a) { this.free(b, a); b.restArm(a.arm || 1); },
  };
  // 枯れ角の大鹿: a stone, or a fallen trunk, got up on the antlers and tossed with the neck
  T.fb_jukai = {
    sw: 0.32, slow: 0.25, hint: '石の跳ね上げ — 切り返せ', dmg: 25, kinds: ['th_mossy', 'th_log'], v: 20, g: 12, wind: 1.35, again: 1.1, rest: 0.55, pitch: 0.7, from: 0.9, eye: (b) => fpos(b, 5), more: (b) => overhead(b, 8.5, 3.4, 15), at(b) { const p = b.partW(b.J.head, 0, 2.5, 0.6); p.y = Math.max(p.y, (b.pos.y || 0) + 0.7); return p; },
    got(b, a) { const p = this.at(b); dust(p, 0x5a5444, 14); snd('stoneGrind', p, 0.9); snd('breakObj', p, a.kind === 'th_log' ? 'wood' : 'stone'); }, gone(b, a) { dust(a.from, 0x5a5444, 8); snd('monster', fpos(b, 4), 'growl', 0.6, 1); },
    move(b, a, dt) { const m = a.s.w < 0.8 && a.at.y - (b.pos.y || 0) < 15 ? stepBack(b, a, dt, 8.5, 3.4) : null; if (m) b.stepMove(m[0], m[1], 3.4, dt); b.face(a.at, dt, 2.8); },
    keys(b, a, s) {
      const Q = b.T, e = s.r * (1 - s.o), sh = s.r > 0.5 && s.r < 1 ? Math.sin(s.r * 50) : 0, k = s.t * (1 - s.o); Q.ny = 0; b.bowed(e); Q.hz = -0.4 * s.w * (1 - s.t) * (1 - s.o); Q.pitch += 0.06 * e; Q.nr = sh * 0.07;
      const up = { n1: -1.2, hp: 0.67, pitch: -0.2, hy: 0.25, hz: 0.25, ear: 1, jaw: 0.5 }; for (const q in up) Q[q] = lerp(Q[q] || 0, up[q], k); b.kP = s.t > 0 && !s.o ? 30 : 9;
    },
  };
  // 柱渡りの大蜥蜴: the stones of its crop, one brought up into the mouth and spat
  T.fb_pillars = {
    hint: '石吐き — 切り返せ', gap: (b) => (AIR.chest().y - b.bp.y > 11 ? 4 : 5), dmg: 24.3, row: 4, kinds: ['th_stone'], v: 25, g: 9, wind: 1.2, again: 0.9, pitch: 0.7, from: 1, eye: (b) => b.J.head.localToWorld(V(0, 0.2, 1.2)), at: (b) => { const p = b.J.head.localToWorld(V(0, -0.05, 0.95)).lerp(b.J.jaw.localToWorld(V(0, 0.05, 1.55)), 0.5), f = G.world.floorBelow(p.x, p.y + 3, p.z); if (f > -50 && p.y < f + 0.9) p.y = f + 0.9; return p; },
    more: (b) => (b.mode !== 'floor' ? 0 : overhead(b, 8.8, 2.4, 10.5 + b.bp.y)), got(b) { snd('monster', b.bp.clone().setY(2), 'groan', 0.8, 0.8); }, gone(b, a) { snd('monster', a.from, 'hiss', 0.8, 0.8); dust(a.from, 0x7a7268, 6); },
    move(b, a, dt) {
      b.lookAt.copy(a.at); if (b.mode !== 'floor') return; b.turnTo(a.at, dt, 3); const L = hd(b.bp, a.at) || 1, dx = (b.bp.x - a.at.x) / L, dz = (b.bp.z - a.at.z) / L, x0 = b.bp.x, z0 = b.bp.z; if (a.bk !== a.i) { a.bk = a.i; a.go = L > 2.5 && a.at.y - b.bp.y < 10.5; } if (L > 8.8 || !a.go) return;
      b.pos.set(x0, 0, z0); b.groundMove(dx, dz, 5, dt, 1.6); if (!b.floorOK(b.pos.x + dx * 1.5, b.pos.z + dz * 1.5, 1.2)) b.pos.set(x0, 0, z0); b.bp.set(b.pos.x, b.floorY(b.pos.x, b.pos.z) ?? 0, b.pos.z);
    },
    keys(b, a, s) { b.lookAt.copy(a.at); b.pz.sac = mix(s, 0, [1, 0.75, 0]); b.pz.mouth = mix(s, 0, [0.05, 0.75, 1]); b.pz.rear = b.mode === 'floor' ? mix(s, 0, [0.35, 0.6, 0.65]) : 0; if (s.t > 0 && !s.o) b.J.head.rotation.x += 0.25 * s.t - 0.15; },
  };

  // (one that threw already has this in the place of that. The others keep both, as ways of fboss_air.js: seven times in ten it throws (T), three it does the other (B, or H
  // over its head), never one of them over and over; where the one will not do, the other. AIR.only: 'T' or 'B', for the checks)
  const ORDER = 'TTBTTBTTBT';
  const fits = (b, sp) => { const c = AIR.chest(); return hd(c, b.pos) <= (sp.reach || 30) && AIR.open(sp.eye ? sp.eye(b) : fpos(b, 3.2), c) && (!sp.ok || !!sp.ok(b, AIR.up(), c)); };
  function which(b) {
    const o = this.hi && AIR.chest().y > this.top ? 'H' : 'B', t = 'T'; if (AIR.only) return AIR.only === 'T' ? t : o;
    if (b.airD === undefined) b.airD = Math.floor(Math.random() * 10); const x = ORDER[b.airD % 10] === 'T' ? [t, o] : [o, t], sp = (k) => (k === 'B' ? this : this.ways[k]); return fits(b, sp(x[0])) || !fits(b, sp(x[1])) ? x[0] : x[1];
  }
  for (const id in T) { const t = T[id], r = REG[id]; t.throws = 1; t.plain = true; t.byThrow = run; if (!r) { REG[id] = t; continue; } t.way = 'T'; r.which = which; r.ways = Object.assign({ T: t }, r.hi ? { H: r.hi } : {}); }
  AIR.things = TH; AIR.thrownLeft = left;
})();
