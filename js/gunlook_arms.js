'use strict';
// How each kind of hand weapon is looked over (GL.arms), what idle hands do with it (GL.restM), and how it is turned once in the hand on the
// move (GL.turns: by a weapon's id, or by its model); gunlook.js tells the rest.
//   R: [[t, pose, ease]] - the weapon hand: melee.js key([the grip's place x, y, z, the way the blade points, the way its edge looks]) in
//     the view's space (x right, y up, z back); [t]: as it is carried. Lp: the left hand's own weapon (a shield, the other fang, a fist),
//     the same way. The two go through a drag as heavy as the weapon.
//   L (both hands of the fists: L and R2): the free hand, keyed as on a gun (gunlook.js) in the weapon's space - its blade runs up +y,
//     its edge looks along -z, its flats to the sides - or with on: 'view' in the view's. It comes from under the view and goes back there.
(function () {
  const GL = G.GunLook, W = G.weapons; if (!GL || !W || !W.meleeTool) return;
  const V3 = THREE.Vector3, QT = THREE.Quaternion;
  const { key, mirror, blend6 } = W.meleeTool, FING = GL.FING;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const off = (t) => ({ t, on: 'view', at: [-0.2, -0.5, -0.3], d: [0.3, 0.6, -0.74], n: [0.75, 0.1, 0.3], f: 'relax' });
  const D = GL.arms, R = GL.restM;

  // ------------------------------------------------ the looks (T: how long the blade is from the grip, REST: how it is carried)
  // a knife: laid flat to the eye, the thumb tried on its edge; then sighted along from the hilt
  D.knife = (T) => ({ dur: 3.1,
    R: [[0], [0.42, key([0.1, -0.13, -0.42, -0.74, 0.62, -0.25, -0.62, -0.75, 0.1])], [1.35, key([0.095, -0.125, -0.415, -0.78, 0.58, -0.25, -0.58, -0.78, 0.1])], [1.85, key([0.12, -0.13, -0.4, -0.5, 0.6, -0.62, 0.75, 0.62, 0.0])], [2.4, key([0.115, -0.125, -0.395, -0.46, 0.6, -0.65, 0.78, 0.6, 0.0])], [3.1]],
    L: [off(0), off(0.25), { t: 0.62, on: null, at: [-0.004, T * 0.4, -0.012], pt: 'pinch', d: [0.35, -0.35, 0.85], n: [0.9, 0.1, -0.3], f: 'pinch' }, { t: 0.78 }, { t: 1.2, at: [-0.004, T * 0.82, -0.008] }, { t: 1.34, at: [-0.03, T * 0.8, -0.06], f: 'relax', e: 'o' }, off(1.75)],
    snd: [[0.12, 'sw', 0.16, 0.18], [0.8, 'sw', 0.08, 0.4], [1.5, 'sw', 0.12, 0.18]] });
  // a heavier one: held up on its flat and flicked with a nail to hear it ring, then weighed at the point of balance
  D.kukri = (T) => ({ dur: 3.2,
    R: [[0], [0.42, key([0.13, -0.17, -0.42, -0.42, 0.9, -0.1, -0.88, -0.42, 0.1])], [1.35, key([0.125, -0.165, -0.42, -0.44, 0.89, -0.1, -0.88, -0.42, 0.1])], [1.85, key([0.15, -0.14, -0.42, -0.96, 0.05, -0.2, 0.05, -0.98, -0.1])], [2.5, key([0.145, -0.135, -0.42, -0.96, 0.08, -0.2, 0.08, -0.98, -0.1])], [3.2]],
    L: [off(0), off(0.3), { t: 0.72, on: null, at: [-0.03, T * 0.62, 0.0], pt: 'tip', d: [0.6, 0.5, 0.55], n: [0.7, -0.2, -0.5], f: 'poke' }, { t: 0.86, at: [-0.007, T * 0.62, 0.0], e: 'i' }, { t: 1.0, at: [-0.035, T * 0.62, 0.01], e: 'o' }, { t: 1.12, at: [-0.007, T * 0.62, 0.0], e: 'i' }, { t: 1.28, at: [-0.05, T * 0.62, 0.02], f: 'relax', e: 'o' }, off(1.7)],
    hits: [[0.86, 'tw', 0.3], [1.12, 'tw', 0.35], [2.0, 'dn', 0.5], [2.25, 'dn', 0.4]], snd: [[0.12, 'sw', 0.16, 0.18], [0.85, 'shell', 0.24, 1.2], [1.11, 'shell', 0.26, 1.2], [1.5, 'sw', 0.12, 0.2]] });
  // the big one: its flat wiped with the palm, from the hilt out; turned over
  D.machete = (T) => ({ dur: 3.3,
    R: [[0], [0.45, key([0.14, -0.15, -0.43, -0.86, 0.42, -0.2, -0.42, -0.88, 0.1])], [1.5, key([0.135, -0.145, -0.43, -0.88, 0.38, -0.2, -0.38, -0.9, 0.1])], [2.05, key([0.17, -0.17, -0.42, -0.3, 0.9, -0.2, 0.9, 0.3, 0.05])], [2.65, key([0.165, -0.165, -0.42, -0.26, 0.92, -0.2, 0.92, 0.26, 0.05])], [3.3]],
    L: [off(0), off(0.3), { t: 0.7, on: null, at: [-0.008, T * 0.3, 0.0], d: [0.1, -0.25, 0.95], n: [1, 0, 0], f: 'pat' }, { t: 0.8 }, { t: 1.4, at: [-0.008, T * 0.9, 0.0] }, { t: 1.55, at: [-0.05, T * 1.02, 0.02], e: 'o' }, off(1.95)],
    snd: [[0.12, 'sw', 0.18, 0.2], [0.85, 'sw', 0.14, 0.5], [1.65, 'sw', 0.14, 0.2]] });
  // the pair: crossed before the eyes and one drawn slowly down the other's edge, then both opened out
  D.twin = () => {
    const a = key([0.13, -0.17, -0.42, -0.62, 0.78, -0.1, -0.78, -0.62, 0.1]), b = key([0.1, -0.2, -0.4, -0.6, 0.78, -0.1, -0.78, -0.6, 0.1]);
    return { dur: 3.0,
      R: [[0], [0.42, a], [0.6, a], [1.15, key([0.2, -0.09, -0.43, -0.62, 0.78, -0.1, -0.78, -0.62, 0.1])], [1.65, key([0.19, -0.13, -0.4, 0.28, 0.93, -0.2, -0.9, 0.28, -0.2])], [2.3, key([0.19, -0.125, -0.395, 0.34, 0.92, -0.2, -0.88, 0.34, -0.2])], [3.0]],
      Lp: [[0], [0.42, mirror(b)], [0.6, mirror(b)], [1.15, mirror(key([0.1, -0.21, -0.4, -0.56, 0.8, -0.1, -0.8, -0.56, 0.1]))], [1.65, mirror(key([0.19, -0.13, -0.4, 0.28, 0.93, -0.2, -0.9, 0.28, -0.2]))], [2.3, mirror(key([0.19, -0.125, -0.395, 0.34, 0.92, -0.2, -0.88, 0.34, -0.2]))], [3.0]],
      snd: [[0.12, 'sw', 0.18, 0.18], [0.62, 'boltBack', 0.14, 1.3], [1.12, 'shell', 0.2, 1.3], [1.3, 'sw', 0.14, 0.18]] };
  };
  // the long curved blade raised on its spine, two fingers drawn up it from the guard; turned to look down its line
  D.katana = (T) => ({ dur: 3.9,
    R: [[0], [0.6, key([0.16, -0.2, -0.46, -0.72, 0.68, -0.12, -0.68, -0.72, 0.05])], [1.95, key([0.15, -0.19, -0.455, -0.75, 0.65, -0.12, -0.65, -0.75, 0.05])], [2.55, key([0.17, -0.17, -0.4, -0.45, 0.62, -0.66, -0.55, -0.75, -0.35])], [3.15, key([0.165, -0.165, -0.395, -0.42, 0.63, -0.67, -0.6, -0.72, -0.35])], [3.9]],
    L: [off(0), off(0.4), { t: 0.88, on: null, at: [-0.008, T * 0.16, 0.012], pt: [-0.01, -0.05, -0.158], d: [0.3, 0.1, 0.95], n: [0.95, 0, -0.2], f: 'stroke' }, { t: 1.0 }, { t: 1.85, at: [-0.008, T * 0.72, 0.006] }, { t: 2.0, at: [-0.05, T * 0.8, 0.03], f: 'relax', e: 'o' }, off(2.4)],
    snd: [[0.14, 'sw', 0.18, 0.24], [1.0, 'sw', 0.1, 0.8], [2.1, 'sw', 0.16, 0.24]] });
  // the burning one: the palm held over the flat of the blade, not on it, and moved up it in its heat
  D.emberblade = (T) => ({ dur: 3.8,
    R: [[0], [0.6, key([0.18, -0.19, -0.46, -0.9, 0.34, -0.12, -0.34, -0.93, 0.05])], [2.0, key([0.17, -0.18, -0.455, -0.91, 0.32, -0.12, -0.32, -0.94, 0.05])], [2.6, key([0.17, -0.2, -0.42, -0.12, 0.96, -0.15, -0.3, -0.18, -0.93])], [3.1, key([0.165, -0.195, -0.415, -0.1, 0.97, -0.15, 0.1, -0.18, -0.97])], [3.8]],
    L: [off(0), off(0.4), { t: 0.9, on: null, at: [-0.075, T * 0.25, 0.0], d: [0.15, -0.2, 0.96], n: [1, 0, 0], f: 'relax' }, { t: 1.05 }, { t: 1.75, at: [-0.065, T * 0.62, 0.0] }, { t: 1.95, at: [-0.14, T * 0.66, 0.05], f: 'wide', e: 'o' }, off(2.4)],
    snd: [[0.14, 'sw', 0.18, 0.24], [2.15, 'sw', 0.16, 0.24]] });
  // the straight sword: upright before the face, then its point let down to the left hand and laid across the palm
  D.holy = (T) => ({ dur: 4.0,
    R: [[0], [0.65, key([0.1, -0.21, -0.42, -0.08, 0.99, -0.08, -0.97, -0.08, -0.2])], [1.25, key([0.095, -0.2, -0.415, -0.06, 0.99, -0.06, -0.97, -0.06, -0.2])], [1.85, key([0.2, -0.15, -0.44, -0.96, -0.06, -0.26, 0.06, -0.98, 0.1])], [2.95, key([0.195, -0.14, -0.435, -0.965, -0.02, -0.24, 0.02, -0.98, 0.1])], [4.0]],
    L: [off(0), off(1.35), { t: 1.95, on: null, at: [0.0, T * 0.46, -0.05], d: [0.12, 0.62, 0.78], n: [0.0, -0.2, 0.98], f: 'stroke' }, { t: 2.15, at: [0.0, T * 0.46, -0.042] }, { t: 2.8, at: [0.0, T * 0.36, -0.042] }, { t: 2.95, at: [-0.02, T * 0.34, -0.09], f: 'relax', e: 'o' }, off(3.4)],
    snd: [[0.14, 'sw', 0.2, 0.26], [1.45, 'sw', 0.18, 0.26], [2.13, 'grab', 0.14]] });
  // the thin one: brought up to the salute, let down before the eye, its point turned in a small round
  D.rapier = () => ({ dur: 3.4,
    R: [[0], [0.5, key([0.09, -0.16, -0.4, -0.04, 0.99, -0.1, 0.97, 0.04, 0.2])], [1.05, key([0.088, -0.155, -0.395, -0.03, 0.99, -0.12, 0.97, 0.04, 0.2])], [1.55, key([0.13, -0.13, -0.42, -0.3, 0.12, -1.4, 1, 0, 0])], [1.8, key([0.13, -0.13, -0.42, -0.2, 0.22, -1.4, 1, 0, 0]), 'l'], [2.0, key([0.13, -0.13, -0.42, -0.1, 0.12, -1.4, 1, 0, 0]), 'l'], [2.2, key([0.13, -0.13, -0.42, -0.2, 0.02, -1.4, 1, 0, 0]), 'l'], [2.42, key([0.13, -0.13, -0.42, -0.3, 0.12, -1.4, 1, 0, 0]), 'l'], [2.7, key([0.135, -0.14, -0.42, -0.2, 0.16, -1.4, 1, 0, 0])], [3.4]],
    snd: [[0.14, 'sw', 0.16, 0.18], [1.2, 'sw', 0.2, 0.16], [1.7, 'sw', 0.1, 0.3]] });
  // the head let down into the left hand, the thumb laid along the bit
  D.axe = (T) => ({ dur: 3.6,
    R: [[0], [0.6, key([0.21, -0.2, -0.42, -0.9, 0.4, -0.12, -0.38, -0.9, -0.1])], [2.1, key([0.205, -0.19, -0.415, -0.91, 0.38, -0.12, -0.34, -0.92, -0.05])], [2.75, key([0.19, -0.18, -0.41, -0.25, 0.95, -0.15, -0.95, -0.25, 0.1])], [3.6]],
    L: [off(0), off(0.35), { t: 0.78, on: null, at: [-0.03, T * 0.7, -0.05], d: [0.12, -0.45, 0.88], n: [0.95, 0.25, 0.0], f: 'pat' }, { t: 0.95, at: [-0.02, T * 0.84, -0.03] }, { t: 1.2, at: [-0.02, T * 0.88, -0.105], pt: 'pinch', d: [0.2, -0.55, 0.8], n: [0.9, 0.3, 0.1], f: 'pinch' }, { t: 1.75, at: [-0.02, T * 0.72, -0.12] }, { t: 1.95, at: [-0.06, T * 0.72, -0.14], f: 'relax', e: 'o' }, off(2.4)],
    hits: [[0.8, 'dn', 0.6]], snd: [[0.14, 'sw', 0.2, 0.24], [0.8, 'grab', 0.2], [1.25, 'sw', 0.08, 0.4], [2.2, 'sw', 0.16, 0.22]] });
  // its head dropped twice into the left palm; shouldered up again
  D.hammer = (T) => {
    const lo = key([0.2, -0.22, -0.43, -0.84, 0.42, -0.2, -0.42, -0.88, -0.05]), hi = key([0.2, -0.2, -0.43, -0.7, 0.66, -0.2, -0.66, -0.72, -0.05]);
    const palm = (t, y, x) => ({ t, on: 'view', at: [x || -0.27, y, -0.52], d: [0.5, 0.25, -0.82], n: [0.15, 0.97, 0.15], f: 'relax', pt: 'palm' });
    return { dur: 3.7,
      R: [[0], [0.55, hi], [0.85, lo, 'i'], [1.15, hi, 'o'], [1.3, hi], [1.55, lo, 'i'], [2.1, key([0.2, -0.225, -0.43, -0.86, 0.38, -0.2, -0.38, -0.9, -0.05])], [2.75, key([0.2, -0.17, -0.4, -0.1, 0.97, 0.12, -0.6, -0.1, -0.78])], [3.7]],
      L: [off(0), off(0.2), palm(0.62, -0.1), palm(0.85, -0.1), palm(0.95, -0.125), palm(1.25, -0.1), palm(1.55, -0.1), palm(1.66, -0.13), palm(2.1, -0.115), off(2.6)],
      hits: [[0.86, 'dn', 1.1], [1.56, 'dn', 1.3]], snd: [[0.14, 'sw', 0.22, 0.24], [0.85, 'grab', 0.32], [1.55, 'grab', 0.36], [2.25, 'sw', 0.2, 0.24]] };
  };
  // the shaft laid over the left hand and run back through it, then the point brought round before the eyes
  D.spear = (T) => ({ dur: 3.8,
    R: [[0], [0.6, key([0.24, -0.2, -0.36, -0.9, 0.28, -0.34, 0.28, 0.95, 0])], [1.5, key([0.33, -0.21, -0.32, -0.9, 0.28, -0.34, 0.28, 0.95, 0])], [2.05, key([0.37, -0.19, -0.3, -0.83, 0.17, -0.54, 0.2, 0.96, 0])], [2.6, key([0.365, -0.185, -0.305, -0.83, 0.21, -0.53, 0.24, 0.95, 0])], [3.8]],
    L: [off(0), off(0.3), { t: 0.72, on: null, at: [0.006, T * 0.34, 0.018], d: [0.62, -0.12, -0.78], n: [-0.6, 0.0, -0.8], f: 'loose' }, { t: 0.85 }, { t: 1.5, at: [0.006, T * 0.46, 0.018] }, { t: 2.55 }, { t: 2.75, at: [0.0, T * 0.44, 0.07], f: 'relax', e: 'o' }, off(3.15)],
    hits: [[0.78, 'dn', 0.6]], snd: [[0.14, 'sw', 0.2, 0.26], [0.78, 'grab', 0.2], [0.95, 'sw', 0.1, 0.5], [2.6, 'sw', 0.18, 0.26]] });
  // the crescent swung round before the eyes and its inner edge looked along, point to heel
  D.scythe = (T) => ({ dur: 3.8,
    R: [[0], [0.7, key([0.23, -0.23, -0.42, -0.5, 0.55, -0.65, -0.6, -0.75, 0])], [1.5, key([0.225, -0.22, -0.415, -0.53, 0.53, -0.65, -0.55, -0.8, 0])], [2.3, key([0.22, -0.2, -0.41, 0.02, 0.42, -0.9, -1, 0.05, 0])], [2.85, key([0.215, -0.195, -0.405, 0.04, 0.4, -0.9, -1, 0.1, 0])], [3.8]],
    L: [off(0), off(0.3), { t: 0.78, on: null, at: [-0.006, T * 0.34, -0.02], d: [-0.62, -0.12, 0.78], n: [0.6, 0, 0.8], f: 'loose' }, { t: 0.9 }, { t: 1.5 }, { t: 1.7, at: [-0.01, T * 0.3, -0.08], f: 'relax', e: 'o' }, off(2.1)],
    snd: [[0.14, 'sw', 0.24, 0.28], [1.65, 'sw', 0.2, 0.3], [2.95, 'sw', 0.18, 0.28]] });
  // the shield brought up across and its rim rapped twice with the weapon
  D.buckler = (T, REST, SR) => {
    const mc = SR[1] > -0.48, up = mc ? [SR[0] + 0.1, SR[1] - 0.005, SR[2] - 0.1, 0.05, 0.3, 0.08] : [SR[0] + 0.2, SR[1] + 0.13, SR[2] - 0.06, 0.05, 0.25, 0.08], k0 = key([0.19, -0.13, -0.4, -0.6, 0.72, -0.35, -0.7, -0.65, 0]), k1 = key([0.12, -0.15, -0.42, -0.95, 0.12, -0.28, -0.15, -0.98, 0]);
    return { dur: 3.4, R: [[0], [0.55, k0], [0.75, k1, 'i'], [0.98, k0, 'o'], [1.18, k1, 'i'], [1.45, k0, 'o'], [2.4, key([0.2, -0.17, -0.4, -0.3, 0.9, -0.3, -0.7, -0.3, -0.6])], [3.4]],
      Lp: [[0], [0.5, up], [1.35, up], [1.9, [up[0] - 0.02, up[1] + 0.03, up[2], -0.28, 0.5, 0.02]], [2.5, [up[0] - 0.02, up[1] + 0.035, up[2], -0.32, 0.56, 0.0]], [3.4]],
      hits: [[0.75, 'tw', 0.8], [1.18, 'tw', 0.9]], snd: [[0.14, 'sw', 0.2, 0.24], [0.74, 'rl_t_lock', 0.32], [1.17, 'rl_t_lock', 0.36, 0.95], [1.6, 'sw', 0.16, 0.24]] };
  };
  // the tall one hitched up on the arm and set down again, its edge looked over
  D.tower = (T, REST, SR) => {
    const up = [SR[0] + 0.12, SR[1] + 0.17, SR[2] - 0.04, 0.0, 0.42, 0.06];
    return { dur: 3.5, R: [[0], [0.6, key([0.22, -0.24, -0.4, 0.1, 0.95, -0.35, -0.6, 0, -0.8])], [2.2, key([0.215, -0.235, -0.4, 0.05, 0.95, -0.35, -0.8, 0, -0.6])], [3.5]],
      Lp: [[0], [0.35, [SR[0], SR[1] - 0.05, SR[2], SR[3], SR[4], SR[5]]], [0.75, up], [0.95, [up[0], up[1] - 0.02, up[2], 0, up[4], up[5]]], [1.6, [up[0] + 0.03, up[1] - 0.01, up[2], -0.1, 0.75, -0.04]], [2.3, [up[0] + 0.03, up[1] - 0.005, up[2], -0.12, 0.8, -0.06]], [3.5]],
      hits: [[0.9, 'dn', 1.1], [3.2, 'dn', 0.8]], snd: [[0.3, 'sw', 0.24, 0.26], [0.9, 'grab', 0.34], [1.15, 'sw', 0.14, 0.24], [3.15, 'grab', 0.28]] };
  };
  // bare hands: opened and turned over, closed again, the knuckles pressed into the other palm one after the other
  D.fists = () => {
    const h = (t, x, y, z, d, n, f, e) => ({ t, on: 'view', at: [x, y, z], d, n, f, pt: 'palm', e });
    const lowR = (t) => h(t, 0.2, -0.52, -0.32, [-0.2, 0.6, -0.76], [0.1, 0.7, 0.6], 'relax'), lowL = (t) => h(t, -0.2, -0.52, -0.32, [0.2, 0.6, -0.76], [-0.1, 0.7, 0.6], 'relax');
    const side = (s, a) => [a[0] * s, a[1], a[2]];
    const open = (s) => (t, f, e) => h(t, 0.105 * s, -0.14, -0.4, side(s, [-0.28, 0.66, -0.7]), side(s, [0.05, 0.72, 0.68]), f, e);
    const back = (s) => (t, f, e) => h(t, 0.11 * s, -0.12, -0.4, side(s, [-0.35, 0.72, -0.6]), side(s, [-0.25, -0.62, -0.72]), f, e);
    const oR = open(1), oL = open(-1), bR = back(1), bL = back(-1);
    const press = (t, x, f, s) => h(t, x, -0.14, -0.4, side(s, [-0.72, 0.42, -0.54]), side(s, [-0.62, -0.35, 0.7]), f);
    return { dur: 3.8, low: [[0, 0], [0.2, 1], [3.42, 1], [3.76, 0]],
      R2: [lowR(0), lowR(0.08), oR(0.5, 'relax'), oR(0.95, 'wide'), oR(1.15, 'relax'), bR(1.6, 'shut'), bR(1.85, 'shut'), { t: 2.25, on: 'view', at: [0.045, -0.12, -0.4], d: [-0.86, 0.3, -0.4], n: [0.05, -0.75, 0.66], f: 'shut', pt: [0.0, -0.02, -0.085] }, { t: 2.42, at: [0.025, -0.122, -0.402] }, { t: 2.75, at: [0.03, -0.12, -0.4], d: [-0.8, 0.42, -0.42] }, bR(3.05, 'relax'), lowR(3.5)],
      L: [lowL(0), lowL(0.12), oL(0.56, 'relax'), oL(1.0, 'wide'), oL(1.25, 'relax'), bL(1.7, 'shut'), bL(1.9, 'relax'), { t: 2.25, on: 'view', at: [-0.03, -0.125, -0.41], d: [0.45, 0.72, -0.52], n: [0.86, -0.2, 0.46], f: 'flat', pt: 'palm' }, { t: 2.42, at: [-0.012, -0.125, -0.41], f: 'claw' }, { t: 2.75, at: [-0.01, -0.12, -0.408] }, bL(3.05, 'relax'), lowL(3.5)],
      snd: [[0.1, 'sw', 0.14, 0.22], [1.45, 'sw', 0.1, 0.2], [2.4, 'click', 0.22], [2.52, 'click', 0.16], [2.7, 'click', 0.2], [3.2, 'sw', 0.12, 0.22]] };
  };
  const MACES = ['mace', 'flange', 'mstar', 'silvermace', 'crozier']; for (const m of MACES) D[m] = D.buckler;
  // (a big wrench: laid in the left palm, the thumb run over its jaws - then weighed and swung up again, as the hammer is)
  const WREN = ['wrench', 'monkey', 'chainwrench', 'hydwrench', 'spanner']; for (const m of WREN) D[m] = m === 'wrench' || m === 'spanner' || m === 'hydwrench' ? D.hammer : D.axe;
  D.sknife = D.frostknife = D.knife; D.thunder = D.hammer;

  // ------------------------------------------------ idle hands (o: away from how it is carried - x, y, z, and its three turns)
  const add = (A, o) => A.map((v, i) => v + (o[i] || 0));
  const seq = (dur, ks, more) => (T, REST) => Object.assign({ dur, R: ks.map(([t, o, e]) => (o ? [t, add(REST, o), e] : [t, null, e])), snd: [[0.12, 'sw', 0.09, 0.2]] }, more || {});
  // the wrist turned over and back / the arm let down / the blade tilted to the light / the hilt taken afresh / leaned on the shoulder
  const roll = seq(1.9, [[0], [0.42, [-0.01, 0.012, 0, 0, -0.55, 0.12]], [0.9, [-0.01, 0.014, 0, 0, 0.4, -0.08]], [1.9]]);
  const sink = seq(2.4, [[0], [0.9, [0.02, -0.055, 0.02, -0.22, 0, -0.18]], [1.45, [0.021, -0.058, 0.021, -0.24, 0, -0.2]], [2.4]]);
  const light = seq(2.2, [[0], [0.6, [-0.05, 0.03, -0.01, -0.05, 0.75, 0.32]], [1.25, [-0.052, 0.033, -0.01, -0.06, 0.95, 0.36]], [2.2]]);
  const heft = seq(1.8, [[0], [0.3, [0, -0.02, 0, -0.1, 0, 0]], [0.6, [0, 0.022, 0, 0.12, 0.1, 0]], [0.95, [0, -0.008, 0, -0.04, 0, 0]], [1.8]], { hits: [[0.85, 'dn', 0.7]], snd: [[0.12, 'sw', 0.1, 0.2], [0.84, 'grab', 0.08]] });
  const lean = seq(2.6, [[0], [0.75, [0.0, 0.01, 0.05, 0.62, 0.1, -0.25]], [1.6, [0.0, 0.012, 0.052, 0.66, 0.1, -0.28]], [2.6]], { hits: [[0.72, 'dn', 0.4]], snd: [[0.12, 'sw', 0.12, 0.24], [0.74, 'grab', 0.06]] });
  const dip = seq(2.0, [[0], [0.55, [0.0, 0.004, -0.03, -0.1, 0, 0.1]], [0.9, [0.0, 0.01, -0.04, 0.08, 0, 0.02]], [1.25, [0, 0, -0.02, -0.03, 0, 0]], [2.0]]);
  // (the shaft stood up on its butt for a while)
  const plant = (T) => ({ dur: 2.5, R: [[0], [0.7, key([0.23, -0.2, -0.46, -0.1, 0.93, -0.38, -0.48, -0.36, -0.79])], [0.95, key([0.23, -0.225, -0.46, -0.08, 0.94, -0.36, -0.48, -0.36, -0.79]), 'i'], [1.6, key([0.232, -0.224, -0.46, -0.05, 0.94, -0.35, -0.48, -0.36, -0.79])], [2.5]], hits: [[0.95, 'dn', 0.6]], snd: [[0.12, 'sw', 0.12, 0.26], [0.95, 'grab', 0.1], [1.7, 'sw', 0.09, 0.24]] });
  const turn = seq(2.2, [[0], [0.7, [-0.01, 0.01, 0, 0.02, -1.1, 0.04]], [1.3, [-0.01, 0.012, 0, 0.02, -1.2, 0.05]], [2.2]]);
  // with a shield: it is hitched up on the arm / knocked with the hilt / both let down
  const hitch = (T, REST, SR) => ({ dur: 1.9, Lp: [[0], [0.35, add(SR, [0, -0.04, 0, 0, 0, 0])], [0.7, add(SR, [0.02, 0.05, 0, -0.06, 0.05, 0.03])], [1.05, add(SR, [0, -0.01, 0, 0, 0, 0])], [1.9]], hits: [[0.95, 'dn', 0.5]], snd: [[0.2, 'sw', 0.1, 0.2], [0.95, 'grab', 0.08]] });
  const knock = (T, REST, SR) => ({ dur: 1.9, R: [[0], [0.4, key([0.16, -0.14, -0.4, -0.6, 0.72, -0.35, -0.7, -0.65, 0])], [0.62, key([0.11, -0.17, -0.42, -0.93, 0.2, -0.28, -0.2, -0.95, 0]), 'i'], [0.9, key([0.16, -0.15, -0.4, -0.6, 0.72, -0.35, -0.7, -0.65, 0]), 'o'], [1.9]], Lp: [[0], [0.4, add(SR, [0.14, 0.09, -0.04, 0, -0.1, 0.04])], [1.0, add(SR, [0.14, 0.09, -0.04, 0, -0.1, 0.04])], [1.9]], hits: [[0.62, 'tw', 0.5]], snd: [[0.12, 'sw', 0.1, 0.2], [0.61, 'click', 0.1]] });
  const both = (T, REST, SR) => ({ dur: 2.4, R: [[0], [0.9, add(REST, [0.02, -0.05, 0.02, -0.2, 0, -0.15])], [1.4, add(REST, [0.02, -0.053, 0.02, -0.22, 0, -0.16])], [2.4]], Lp: [[0], [1.0, add(SR, [-0.02, -0.05, 0.01, 0, 0.12, -0.03])], [1.5, add(SR, [-0.02, -0.053, 0.01, 0, 0.13, -0.03])], [2.4]], snd: [[0.12, 'sw', 0.1, 0.28]] });
  // the two of a pair
  const two = (f) => (T, REST, SR) => { const a = f(T, REST); a.Lp = a.R.map(([t, k, e]) => [t + (t > 0 && t < a.dur ? 0.12 : 0), k ? mirror(k) : null, e]); return a; };
  // bare fists: the wrists rolled / knocked together / dropped and shaken loose
  const fr = (REST, o) => add(REST, o), fl = (SR, o) => add(SR, [-o[0], o[1], o[2], o[3], -o[4], -o[5]]);
  const fseq = (dur, ks, more) => (T, REST, SR) => Object.assign({ dur, raw: true, R: ks.map(([t, o, e]) => [t, o ? fr(REST, o) : null, e]), Lp: ks.map(([t, o, e]) => [t + (t > 0 && t < dur ? 0.06 : 0), o ? fl(SR, o) : null, e]), snd: [[0.12, 'sw', 0.08, 0.18]] }, more || {});
  const wrists = fseq(1.9, [[0], [0.35, [-0.01, 0.012, 0, 0.15, 0.15, 0.4]], [0.75, [-0.01, 0.0, 0, -0.15, -0.1, 0.1]], [1.15, [0, 0.006, 0, 0.08, 0.05, -0.3]], [1.9]]);
  const bump = fseq(1.7, [[0], [0.4, [-0.04, 0.02, -0.05, 0, 0.1, 0.05]], [0.55, [-0.145, 0.02, -0.06, 0, 0.12, 0.05], 'i'], [0.63, [-0.145, 0.02, -0.06, 0, 0.12, 0.05]], [0.9, [-0.05, 0.02, -0.05, 0, 0.1, 0.05], 'o'], [1.7]], { hits: [[0.6, 'tw', 0.4]], snd: [[0.12, 'sw', 0.08, 0.18], [0.6, 'grab', 0.1]] });
  const loose = fseq(2.2, [[0], [0.5, [0.02, -0.1, 0.02, -0.3, 0, 0.1]], [0.7, [0.02, -0.085, 0.02, -0.15, 0, 0.3], 'l'], [0.85, [0.02, -0.1, 0.02, -0.35, 0, -0.05], 'l'], [1.0, [0.02, -0.085, 0.02, -0.15, 0, 0.25], 'l'], [1.3, [0.02, -0.095, 0.02, -0.28, 0, 0.1]], [2.2]]);

  R.knife = R.sknife = R.frostknife = [roll, light, sink, turn]; R.kukri = [heft, roll, light]; R.machete = [light, sink, turn, heft];
  R.twin = [two(roll), two(light), two(sink)]; R.katana = R.emberblade = [light, sink, turn]; R.holy = [light, lean, sink, turn];
  R.rapier = [dip, roll, sink]; R.axe = [lean, heft, turn, sink]; R.hammer = R.thunder = [lean, heft, sink]; R.spear = [plant, dip, sink]; R.scythe = [lean, turn, sink];
  R.buckler = [hitch, knock, both]; R.tower = [hitch, both, heft]; R.fists = [wrists, bump, loose]; for (const m of MACES) R[m] = [hitch, knock, both, heft]; for (const m of WREN) R[m] = [lean, heft, turn, sink];

  // ------------------------------------------------ one turn of it, on the move
  // turn.by: [axis in the weapon's space, how far up the blade it turns about, [[t, turns, ease]]]. FL: end over end, the edge leading (-1:
  // over forwards); FA: round in the plane its flats look out of (a wheel before you); LG: about its own length. open: how far the hand
  // lets go while it goes round
  const FL = [1, 0, 0], FA = [0, 0, 1], LG = [0, 1, 0], S = (GL.turns = {});
  const once = (ax, at, a, b, n) => [ax, at, [[a, 0], [b, n, 'w']]];
  const letgo = (a, b, v) => [[0, 0], [a, 0], [a + 0.08, v], [b - 0.07, v], [b, 0]];
  // (a long haft let slip through the hand by d m before it is swung, so that it turns about a point nearer its head, and run out again
  // after: v, the way it points meanwhile)
  const slip = (v, d, a, b, e) => { const l = d / Math.hypot(v[0], v[1], v[2]), o = [-v[0] * l, -v[1] * l, -v[2] * l]; return [[0, [0, 0, 0]], [a, [0, 0, 0]], [b, o], [e, o], [e + 0.24, [0, 0, 0]]]; };
  // the plain knife: over forwards round the first finger
  S.sknife = () => ({ dur: 0.95, R: [[0], [0.18, key([0.15, -0.13, -0.42, -0.15, 0.96, -0.2, -0.75, 0, -0.66])], [0.62, key([0.14, -0.115, -0.43, -0.2, 0.96, -0.2, -0.75, 0, -0.66])], [0.95]],
    turn: { by: [once(FL, 0.0, 0.14, 0.58, -1)] }, open: letgo(0.12, 0.6, 1), snd: [[0.16, 'sw', 0.2, 0.16], [0.57, 'grab', 0.14]] });
  // the soldier's: thrown up a little, once end over end, caught by the hilt
  S.knife = (T) => ({ dur: 1.05, R: [[0], [0.16, key([0.14, -0.19, -0.43, -0.2, 0.96, -0.2, -0.8, 0, -0.6])], [0.26, key([0.14, -0.13, -0.44, -0.2, 0.96, -0.2, -0.8, 0, -0.6]), 'o'], [0.5, key([0.14, -0.15, -0.44, -0.2, 0.96, -0.2, -0.8, 0, -0.6])], [0.72, key([0.14, -0.14, -0.44, -0.2, 0.96, -0.2, -0.8, 0, -0.6])], [1.05]],
    turn: { by: [once(FL, T * 0.4, 0.22, 0.7, -1)], off: [[0, [0, 0, 0]], [0.2, [0, 0, 0]], [0.45, [-0.01, 0.13, -0.03], 'o'], [0.7, [0, 0, 0], 'i']] }, open: letgo(0.2, 0.72, 1), hits: [[0.7, 'dn', 0.7]], snd: [[0.2, 'sw', 0.18, 0.18], [0.69, 'grab', 0.22]] });
  // the blade of ice: a small wheel before you, away from the thumb
  S.frostknife = () => ({ dur: 0.95, R: [[0], [0.18, key([0.13, -0.13, -0.44, 0.1, 0.98, -0.1, -0.1, 0, -1])], [0.62, key([0.12, -0.12, -0.44, 0.05, 0.98, -0.1, -0.1, 0, -1])], [0.95]],
    turn: { by: [once(FA, 0.0, 0.14, 0.58, -1)] }, open: letgo(0.12, 0.6, 1), snd: [[0.15, 'sw', 0.18, 0.14], [0.57, 'grab', 0.12]] });
  // heavy at the point: let fall back over the hand and carried up again by its weight
  S.kukri = () => ({ dur: 1.0, R: [[0], [0.18, key([0.16, -0.16, -0.42, -0.2, 0.94, -0.25, -0.7, 0, -0.7])], [0.4, key([0.155, -0.12, -0.44, -0.2, 0.94, -0.25, -0.7, 0, -0.7])], [0.66, key([0.16, -0.15, -0.43, -0.2, 0.94, -0.25, -0.7, 0, -0.7])], [1.0]],
    turn: { by: [once(FL, 0.0, 0.14, 0.62, 1)] }, open: letgo(0.12, 0.64, 0.9), hits: [[0.62, 'dn', 0.5]], snd: [[0.18, 'sw', 0.22, 0.2], [0.62, 'grab', 0.18]] });
  // the big one: a wide wheel from the wrist, as brush is cleared
  S.machete = () => ({ dur: 1.1, R: [[0], [0.2, key([0.17, -0.12, -0.46, 0.35, 0.92, -0.15, -0.15, 0, -1])], [0.45, key([0.12, -0.15, -0.48, 0.0, 0.98, -0.15, -0.1, 0, -1])], [0.72, key([0.17, -0.14, -0.46, 0.1, 0.98, -0.15, -0.15, 0, -1])], [1.1]],
    turn: { by: [once(FA, 0.0, 0.16, 0.68, 1)] }, open: letgo(0.14, 0.7, 0.6), snd: [[0.2, 'sw', 0.26, 0.24], [0.68, 'grab', 0.14]] });
  // the long curved one: round beside you, the edge leading, and its end flicked down and out as it stops
  S.katana = () => ({ dur: 1.35, R: [[0], [0.2, key([0.22, -0.13, -0.5, -0.1, 0.94, -0.3, -0.3, 0, -0.95])], [0.66, key([0.21, -0.12, -0.5, -0.12, 0.94, -0.3, -0.3, 0, -0.95])], [0.84, key([0.17, -0.16, -0.48, -0.86, 0.0, -0.5, 0, -0.45, -0.9]), 'i'], [1.0, key([0.17, -0.16, -0.48, -0.86, 0.02, -0.5, 0, -0.45, -0.9]), 'o'], [1.35]],
    turn: { by: [once(FL, 0.0, 0.16, 0.66, -1)] }, open: letgo(0.14, 0.68, 0.7), snd: [[0.2, 'sw', 0.26, 0.26], [0.74, 'sw', 0.24, 0.16]] });
  // the burning one: a ring drawn with it before you
  S.emberblade = () => ({ dur: 1.15, R: [[0], [0.2, key([0.16, -0.13, -0.54, 0.25, 0.95, -0.12, -0.05, 0, -1])], [0.72, key([0.13, -0.12, -0.55, 0.1, 0.98, -0.12, -0.05, 0, -1])], [1.15]],
    turn: { by: [once(FA, 0.0, 0.16, 0.7, -1)] }, open: letgo(0.14, 0.72, 0.7), snd: [[0.2, 'sw', 0.28, 0.28], [0.7, 'grab', 0.12]] });
  // the straight sword: raised upright before you and turned about its own length, the cross of its guard going round
  S.holy = () => ({ dur: 1.2, R: [[0], [0.28, key([0.1, -0.16, -0.48, -0.04, 0.99, -0.06, -0.98, 0, -0.15])], [0.8, key([0.1, -0.13, -0.48, -0.04, 0.99, -0.06, -0.98, 0, -0.15])], [1.2]],
    turn: { by: [once(LG, 0.0, 0.24, 0.78, 1)] }, open: letgo(0.22, 0.8, 1), hits: [[0.78, 'tw', 0.4]], snd: [[0.16, 'sw', 0.2, 0.26], [0.42, 'sw', 0.14, 0.16], [0.78, 'grab', 0.16]] });
  // the thin one: a quick round of the wrist across you, back onto its line
  S.rapier = () => ({ dur: 0.95, R: [[0], [0.18, key([0.13, -0.13, -0.5, -0.25, 0.75, -0.6, 0.95, 0.2, 0])], [0.58, key([0.13, -0.12, -0.52, -0.2, 0.6, -0.78, 0.95, 0.2, 0])], [0.95]],
    turn: { by: [once(FL, 0.0, 0.12, 0.54, -1)] }, open: letgo(0.1, 0.56, 0.6), snd: [[0.14, 'sw', 0.22, 0.13], [0.42, 'sw', 0.12, 0.1]] });
  // tossed so that it goes over its head's weight, and its haft smacks back into the palm
  S.axe = (T) => ({ dur: 1.25, R: [[0], [0.2, key([0.17, -0.27, -0.5, -0.1, 0.96, -0.25, -0.5, 0, -0.87])], [0.32, key([0.16, -0.21, -0.54, -0.1, 0.96, -0.25, -0.5, 0, -0.87]), 'o'], [0.62, key([0.16, -0.25, -0.54, -0.1, 0.96, -0.25, -0.5, 0, -0.87])], [0.84, key([0.16, -0.23, -0.54, -0.1, 0.96, -0.25, -0.5, 0, -0.87])], [1.25]],
    turn: { by: [once(FL, T * 0.6, 0.28, 0.82, -1)], off: [[0, [0, 0, 0]], [0.26, [0, 0, 0]], [0.55, [-0.03, 0.06, -0.2], 'o'], [0.82, [0, 0, 0], 'i']] }, open: letgo(0.25, 0.84, 1), hits: [[0.82, 'dn', 1.3]], snd: [[0.26, 'sw', 0.26, 0.26], [0.81, 'grab', 0.34]] });
  // the haft rolled round in the palm, the heavy head going about
  S.hammer = () => ({ dur: 1.2, R: [[0], [0.24, key([0.18, -0.19, -0.46, -0.15, 0.93, -0.35, -0.6, 0, -0.8])], [0.78, key([0.175, -0.16, -0.47, -0.15, 0.93, -0.35, -0.6, 0, -0.8])], [1.2]],
    turn: { by: [once(LG, 0.0, 0.2, 0.78, 1)] }, open: letgo(0.18, 0.8, 1), hits: [[0.78, 'tw', 0.9]], snd: [[0.24, 'sw', 0.24, 0.26], [0.78, 'grab', 0.28]] });
  // (the wrenches: the light ones tossed over once by the handle, the great ones rolled round in the palm)
  for (const m of WREN) S[m] = m === 'spanner' || m === 'hydwrench' ? S.hammer : S.axe;
  // the hammer of thunder: whirled round before you by the end of its haft
  S.thunder = () => ({ dur: 1.2, R: [[0], [0.22, key([0.17, -0.12, -0.54, 0.3, 0.94, -0.1, -0.05, 0, -1])], [0.5, key([0.13, -0.15, -0.55, 0.0, 0.98, -0.1, -0.05, 0, -1])], [0.78, key([0.16, -0.14, -0.54, 0.1, 0.98, -0.1, -0.05, 0, -1])], [1.2]],
    turn: { by: [once(FA, 0.0, 0.18, 0.74, 1)] }, open: letgo(0.16, 0.76, 0.5), hits: [[0.74, 'dn', 1.0]], snd: [[0.2, 'sw', 0.34, 0.3], [0.74, 'grab', 0.26]] });
  // the ram: slow and heavy, swung round beside you and stopped dead
  S.m_ram = () => ({ dur: 1.5, R: [[0], [0.28, key([0.24, -0.11, -0.48, -0.05, 0.95, -0.3, -0.25, 0, -0.97])], [0.6, key([0.23, -0.17, -0.5, -0.05, 0.95, -0.3, -0.25, 0, -0.97])], [0.98, key([0.23, -0.14, -0.48, -0.05, 0.95, -0.3, -0.25, 0, -0.97])], [1.5]],
    turn: { by: [once(FL, 0.0, 0.22, 0.96, -1)] }, open: letgo(0.2, 0.98, 0.4), hits: [[0.96, 'dn', 1.7]], snd: [[0.28, 'sw', 0.34, 0.4], [0.96, 'grab', 0.36]] });
  // the shaft wheeled round across you
  S.spear = () => ({ dur: 1.25, R: [[0], [0.24, key([0.12, -0.14, -0.58, -0.45, 0.88, -0.12, -0.05, 0, -1])], [0.82, key([0.11, -0.13, -0.58, -0.45, 0.88, -0.12, -0.05, 0, -1])], [1.25]],
    turn: { by: [once(FA, 0.0, 0.2, 0.8, -1)] }, open: letgo(0.18, 0.82, 1), snd: [[0.24, 'sw', 0.3, 0.3], [0.8, 'grab', 0.2]] });
  // the one that is thrown: wheeled beside you, ready to be let fly
  S.m_abyss = () => ({ dur: 1.2, R: [[0], [0.22, key([0.27, -0.12, -0.5, -0.1, 0.55, -0.83, -0.4, 0, -0.9])], [0.76, key([0.26, -0.11, -0.52, -0.1, 0.35, -0.93, -0.4, 0, -0.9])], [1.2]],
    turn: { by: [once(FL, 0.0, 0.18, 0.74, 1)] }, open: letgo(0.16, 0.76, 1), snd: [[0.2, 'sw', 0.3, 0.26], [0.74, 'grab', 0.22]] });
  // the great crescent swept all the way round before you
  S.scythe = (T) => {
    const v = [0.1, 0.96, -0.26], p = key([0.16, -0.12, -0.62, v[0], v[1], v[2], -0.1, 0, -1]);
    return { dur: 1.5, R: [[0], [0.28, p], [1.0, p], [1.5]],
      turn: { by: [once(FA, T * 0.5, 0.28, 0.98, 1)], off: slip(v, T * 0.5, 0.06, 0.3, 0.98) }, open: letgo(0.2, 1.0, 0.7), snd: [[0.1, 'sw', 0.1, 0.2], [0.34, 'sw', 0.32, 0.36], [0.98, 'grab', 0.2], [1.1, 'sw', 0.1, 0.2]] };
  };
  // the devourer: the other way about, its crescent turning over on the haft as it goes
  S.m_devour = (T) => {
    const v = [-0.05, 0.96, -0.26], p = key([0.14, -0.12, -0.63, v[0], v[1], v[2], -0.1, 0, -1]);
    return { dur: 1.55, R: [[0], [0.28, p], [1.06, p], [1.55]],
      turn: { by: [once(FA, T * 0.5, 0.28, 1.04, -1), once(LG, 0.0, 0.38, 0.94, 1)], off: slip(v, T * 0.5, 0.06, 0.3, 1.04) }, open: letgo(0.2, 1.06, 0.8), snd: [[0.1, 'sw', 0.1, 0.2], [0.34, 'sw', 0.34, 0.4], [1.04, 'grab', 0.22], [1.16, 'sw', 0.1, 0.2]] };
  };
  // the sword that parted the clouds: back over the wrist and up again in one long round
  S.m_kusanagi = () => ({ dur: 1.2, R: [[0], [0.2, key([0.23, -0.12, -0.52, -0.1, 0.94, -0.3, -0.3, 0, -0.95])], [0.5, key([0.21, -0.12, -0.54, -0.1, 0.94, -0.3, -0.3, 0, -0.95])], [0.76, key([0.2, -0.13, -0.52, -0.12, 0.94, -0.3, -0.3, 0, -0.95])], [1.2]],
    turn: { by: [once(FL, 0.0, 0.16, 0.74, 1)] }, open: letgo(0.14, 0.76, 0.8), snd: [[0.18, 'sw', 0.28, 0.3], [0.74, 'grab', 0.12]] });
  // the pair: both at once, over forwards, the one the other's mirror
  S.twin = () => {
    const a = key([0.17, -0.14, -0.43, -0.1, 0.96, -0.2, -0.5, 0, -0.85]), b = key([0.165, -0.125, -0.44, -0.1, 0.96, -0.2, -0.5, 0, -0.85]);
    return { dur: 1.0, R: [[0], [0.18, a], [0.62, b], [1.0]], Lp: [[0], [0.18, mirror(a)], [0.62, mirror(b)], [1.0]], turn: { by: [once(FL, 0.0, 0.14, 0.6, -1)] }, open: letgo(0.12, 0.62, 1), snd: [[0.15, 'sw', 0.2, 0.15], [0.22, 'sw', 0.16, 0.14], [0.59, 'grab', 0.14]] };
  };
  // the round shield let go to ahead, once over top over foot, the sword going round with it
  S.buckler = (T, REST, SR) => ({ dur: 1.35, R: [[0], [0.24, key([0.24, -0.15, -0.46, 0.05, 0.96, -0.25, -0.3, 0, -0.95])], [0.8, key([0.24, -0.14, -0.46, 0.0, 0.96, -0.25, -0.3, 0, -0.95])], [1.35]],
    Lp: [[0], [0.26, [SR[0] + 0.2, SR[1] + 0.22, SR[2] - 0.16, 0, -0.1, 0]], [0.84, [SR[0] + 0.2, SR[1] + 0.23, SR[2] - 0.16, 0, -0.1, 0]], [1.35]],
    turn: { by: [once(FL, 0.0, 0.3, 0.78, -1)] }, face: { by: [once(FL, 0.0, 0.3, 0.84, -1)], off: [[0, [0, 0, 0]], [0.24, [0, 0, 0]], [0.56, [0.02, 0.05, -0.52], 'o'], [0.84, [0, 0, 0], 'i']] }, open: letgo(0.28, 0.8, 0.8), hits: [[0.84, 'tw', 0.6]], snd: [[0.22, 'sw', 0.26, 0.28], [0.34, 'sw', 0.16, 0.2], [0.84, 'grab', 0.24]] });
  // a mace: tossed once over by its haft and caught, the shield hitched up on the arm meanwhile (the bishop's is only rolled in the hand)
  S.mace = S.flange = S.mstar = S.silvermace = (T, REST, SR) => ({ dur: 1.3, R: [[0], [0.24, key([0.24, -0.15, -0.46, 0.05, 0.96, -0.25, -0.3, 0, -0.95])], [0.8, key([0.24, -0.14, -0.46, 0.0, 0.96, -0.25, -0.3, 0, -0.95])], [1.3]],
    Lp: [[0], [0.3, [SR[0], SR[1] - 0.03, SR[2], SR[3], SR[4], SR[5]]], [0.66, [SR[0] + 0.02, SR[1] + 0.05, SR[2], SR[3] - 0.05, SR[4], SR[5] + 0.03]], [1.3]],
    turn: { by: [once(FL, 0.1, 0.24, 0.76, -1)] }, open: letgo(0.22, 0.78, 0.8), hits: [[0.78, 'dn', 0.8]], snd: [[0.22, 'sw', 0.26, 0.28], [0.77, 'grab', 0.24]] });
  S.crozier = (T, REST, SR) => Object.assign(S.mace(T, REST, SR), { turn: { by: [once(LG, 0, 0.26, 0.76, 1)] } });
  // the one of planks: let go to ahead, once about like a door, and caught by its grip
  S.m_woodshield = (T, REST, SR) => ({ dur: 1.35, R: [[0], [0.4, [REST[0] + 0.03, REST[1] - 0.05, REST[2] + 0.02, REST[3], REST[4], REST[5]]], [0.85, [REST[0] + 0.03, REST[1] - 0.05, REST[2] + 0.02, REST[3], REST[4], REST[5]]], [1.35]],
    Lp: [[0], [0.22, [SR[0] + 0.16, SR[1] + 0.14, SR[2] - 0.04, 0, 0, 0]], [0.34, [SR[0] + 0.18, SR[1] + 0.2, SR[2] - 0.14, 0, -0.1, 0], 'o'], [0.88, [SR[0] + 0.18, SR[1] + 0.19, SR[2] - 0.14, 0, -0.1, 0]], [1.35]],
    face: { by: [once(LG, 0.0, 0.3, 0.86, 1)], off: [[0, [0, 0, 0]], [0.26, [0, 0, 0]], [0.56, [0.02, 0.05, -0.5], 'o'], [0.86, [0, 0, 0], 'i']] }, hits: [[0.86, 'dn', 1.0]], snd: [[0.28, 'sw', 0.26, 0.28], [0.86, 'grab', 0.32]] });
  // the wall: set on its foot ahead, sent once round, and taken up again
  S.tower = (T, REST, SR) => ({ dur: 1.7, R: [[0], [0.4, [REST[0] + 0.03, REST[1] - 0.05, REST[2] + 0.02, REST[3], REST[4], REST[5]]], [1.0, [REST[0] + 0.03, REST[1] - 0.05, REST[2] + 0.02, REST[3], REST[4], REST[5]]], [1.7]],
    Lp: [[0], [0.3, [SR[0] + 0.2, SR[1] + 0.27, SR[2] - 0.14, 0, 0, 0]], [1.08, [SR[0] + 0.2, SR[1] + 0.27, SR[2] - 0.14, 0, 0, 0]], [1.7]],
    face: { by: [once(LG, 0.0, 0.34, 1.02, 1)], off: [[0, [0, 0, 0]], [0.26, [0, 0, 0]], [0.44, [0.02, -0.03, -0.5], 'o'], [0.88, [0.02, -0.03, -0.5]], [1.06, [0, 0, 0], 'i']] }, hits: [[0.42, 'dn', 0.8], [1.06, 'dn', 1.5]], snd: [[0.28, 'sw', 0.26, 0.3], [0.42, 'grab', 0.24], [0.6, 'sw', 0.3, 0.4], [1.06, 'grab', 0.38]] });
  // (when, 0-1, that much of the way round is gone)
  const whenAt = (v) => { const C = curve(FEEL.fists); let i = 1; while (i < NC && C[i] < v) i++; return (i - 1 + (v - C[i - 1]) / (C[i] - C[i - 1])) / NC; };
  // bare fists: wound once round each other, and set again
  const wind = (n, r, z) => (T, REST, SR) => {
    const R = [[0]], Lp = [[0]], a0 = 0.2, a1 = 0.78, N = 20, c = [0.045, -0.13, z];
    for (let i = 0; i <= N; i++) {
      const w = (i / N) * Math.PI * 2 * n, t = a0 + (a1 - a0) * whenAt(i / N), e = i ? 'l' : 'q';
      R.push([t, [c[0] + 0.012 * Math.sin(w), c[1] + r * Math.cos(w), c[2] - r * 1.25 * Math.sin(w), 0.7 + 0.22 * Math.sin(w + 0.5), 0.75, 0.55 + 0.1 * Math.cos(w)], e]); Lp.push([t, [-c[0] + 0.012 * Math.sin(w), c[1] - r * Math.cos(w), c[2] + r * 1.25 * Math.sin(w), 0.7 - 0.22 * Math.sin(w + 0.5), -0.75, -0.55 + 0.1 * Math.cos(w)], e]);
    }
    return { dur: 1.2, R: R.concat([[1.2]]), Lp: Lp.concat([[1.2]]), snd: [[0.2, 'sw', 0.18, 0.2], [0.48, 'sw', 0.16, 0.18]] };
  };
  S.fists = wind(1, 0.06, -0.42);
  // the gauntlets of thunder: the same, wider, and the two brought together on it
  S.m_midas = (T, REST, SR) => { const a = wind(1, 0.075, -0.44)(T, REST, SR), hit = [0.06, -0.12, -0.46, 0.5, 0.95, 0.35], m = (o) => [-o[0], o[1], o[2], o[3], -o[4], -o[5]], out = [0.13, -0.12, -0.42, 0.5, 0.7, 0.35];
    a.R.splice(-1, 1, [0.88, out], [0.97, hit, 'i'], [1.05, hit], [1.45]); a.Lp.splice(-1, 1, [0.88, m(out)], [0.97, m(hit), 'i'], [1.05, m(hit)], [1.45]); a.dur = 1.45; a.hits = [[0.98, 'fw', 1.2]]; a.snd.push([0.97, 'rl_t_lock', 0.3, 0.8]); return a; };
  // The turns above are written at an easy pace, to be read; they are played at this one: what comes before the weapon goes round (from a
  // to b) is nearly gone, so that the key is answered at once, and it goes round and is set back quicker
  const IN = 0.25, ROUND = 0.58, OUT = 0.6;
  const quick = (s) => {
    const by = [].concat(s.turn ? s.turn.by : [], s.face ? s.face.by : []).map((b) => b[2]), a = by.length ? Math.min(...by.map((k) => k[0][0])) : 0.2, b = by.length ? Math.max(...by.map((k) => k[k.length - 1][0])) : 0.78;
    const f = (t) => (t < a ? t * IN : a * IN + (Math.min(t, b) - a) * ROUND + Math.max(0, t - b) * OUT), at = (L) => L && L.map((k) => [f(k[0])].concat(k.slice(1)));
    const th = (o) => o && Object.assign({}, o, { by: o.by.map(([ax, y, k]) => [ax, y, at(k)]) }, o.off ? { off: at(o.off) } : null);
    const q = Object.assign({}, s, { dur: f(s.dur), a: a * IN, b: a * IN + (b - a) * ROUND }); for (const n of ['R', 'Lp', 'open', 'hits', 'snd']) if (s[n]) q[n] = at(s[n]); if (s.turn) q.turn = th(s.turn); if (s.face) q.face = th(s.face);
    return q;
  };
  GL.turnFor = (def) => { const f = S[def.id] || S[def.model] || S.machete; return (...o) => alive(quick(f(...o)), def); };
  // How it goes round, by what it weighs. Not at one speed on a drawn circle: flicked off by the wrist (p: how hard, c0: when the most), carried up at
  // its slowest (f), its own weight bringing it down into the hand (g), a little past its place and back (ov, in turns; om, la: how quick
  // that is and how soon still). lean: how far out of its plane it leans on the way (in turns), dr: how far it wanders in the fingers (m)
  // The hand (gunlook.js handOf): wr, how far the wrist goes ahead of it (rad); up, the lift that sends it off (m); pull, how far it draws the
  // hand out after its point (m); sink, how far the hand gives as it comes down in it (m), sk: how long till the lowest of that (s)
  const FEEL = {
    light: { p: 2.2, c0: 0.12, f: 0.55, g: 1.3, ov: 0.03, om: 36, la: 15, lean: 0.035, dr: 0.006, wr: 0.38, up: 0.014, pull: 0.012, sink: 0.012, sk: 0.035 },
    blade: { p: 1.9, c0: 0.18, f: 0.5, g: 1.5, ov: 0.035, om: 26, la: 13, lean: 0.04, dr: 0.008, wr: 0.42, up: 0.018, pull: 0.026, sink: 0.018, sk: 0.045 },
    long: { p: 1.6, c0: 0.25, f: 0.6, g: 1.3, ov: 0.035, om: 20, la: 11, lean: 0.04, dr: 0.012, wr: 0.3, up: 0.02, pull: 0.045, sink: 0.022, sk: 0.06 },
    heavy: { p: 1.7, c0: 0.28, f: 0.45, g: 2.4, ov: 0.045, om: 18, la: 10, lean: 0.03, dr: 0.01, wr: 0.3, up: 0.03, pull: 0.04, sink: 0.045, sk: 0.075 },
    fists: { p: 1.7, c0: 0.2, f: 0.6, g: 1.2, wr: 0, up: 0, pull: 0, sink: 0.022, sk: 0.045 },
  };
  const FEEL_OF = { sknife: 'light', knife: 'light', frostknife: 'light', twin: 'light', kukri: 'light', rapier: 'light', axe: 'heavy', hammer: 'heavy', thunder: 'heavy', mace: 'heavy', flange: 'heavy', mstar: 'heavy', silvermace: 'heavy', crozier: 'heavy', wrench: 'heavy', monkey: 'heavy', chainwrench: 'heavy', hydwrench: 'heavy', spanner: 'heavy', spear: 'long', scythe: 'long', fists: 'fists' };
  // (how far round at u of the way, 0-1)
  const NC = 32, curve = (F) => { if (F.c) return F.c; const c = [0]; for (let i = 1; i <= NC; i++) { const u = (i - 0.5) / NC; c.push(c[i - 1] + Math.min(1, 0.4 + u / 0.08) * (F.f + (F.p - F.f) * Math.exp(-Math.pow((u - F.c0) / 0.3, 2)) + F.g * Math.pow(u, 9))); } return (F.c = c.map((v) => v / c[NC])); };
  // one plain turn (from a to b, n of them) made such a one
  const swung = (F, ks, dur, ov) => {
    const a = ks[0][0], b = ks[ks.length - 1][0], n = ks[ks.length - 1][1], C = curve(F), out = C.map((v, i) => [a + (b - a) * (i / NC), v * n, 'l']);
    const end = dur - 0.015, N = 12; for (let i = 1; i < N && ov; i++) { const h = ((end - b) * i) / N; out.push([b + h, n * (1 + ov * Math.sin(F.om * h) * Math.exp(-F.la * h) * (1 - (i / N) * (i / N))), 'l']); }
    if (ov) out.push([end, n, 'l']); return out;
  };
  const hump = (a, b, v, two) => { const out = [[0, 0]]; for (let i = 0; i <= 12; i++) { const u = i / 12; out.push([a + (b - a) * u, v * Math.sin(Math.PI * u) * (two ? Math.cos(Math.PI * u) * 2 : 1), 'l']); } return out; };
  const alive = (s, def) => {
    const m = def.model, F = FEEL[def.id === 'm_ram' ? 'heavy' : FEEL_OF[m] || 'blade'];
    const go = (o, big) => {
      if (!o) return null; const M = o.by[0], a = M[2][0][0], b = M[2][M[2].length - 1][0], n = Math.sign(M[2][M[2].length - 1][1]), oth = M[0] === FL ? [FA, LG] : M[0] === FA ? [FL, LG] : [FL, FA];
      return { a, b, ax: M[0], n, T: Object.assign({}, o, { by: [[oth[0], 0, hump(a, b, F.lean * n * big)], [oth[1], 0, hump(a, b, F.lean * 0.7 * big, true)]].concat(o.by.map(([ax, y, k], i) => [ax, y, swung(F, k, s.dur, F.ov * (i ? 0.4 : 1) * big)])), drift: hump(a, b, 1, true).map(([t, v]) => [t, [F.dr * v, F.dr * 0.6 * Math.abs(v), 0], 'l']) }) };
    };
    const t = go(s.turn, 1), f = go(s.face, m === 'tower' ? 0.5 : 0.8);
    if (t) s.turn = t.T; if (f) s.face = f.T;
    s.feel = Object.assign({ a: s.a, b: s.b, ax: null, n: 0 }, F, t ? { a: t.a, b: t.b, ax: t.ax, n: t.n } : {}, s.turn || m === 'fists' ? {} : { sink: 0, wr: 0, up: 0 });
    if (f) s.feelL = { a: f.a, b: f.b, ax: null, n: 0, wr: 0, up: 0.02, pull: 0, sink: m === 'tower' ? 0.045 : 0.03, sk: 0.06 };
    return s;
  };
  // (what a figure's weapon needs of it: made once a weapon)
  const TS = new Map();
  GL.turnSpec = (def) => { if (!def || def.model === 'fists') return null; let s = TS.get(def.id); if (!s) { const C = W.meleeRest(def); TS.set(def.id, (s = GL.turnFor(def)(0.4, C.R, C.L, def))); } return s; };

  // ------------------------------------------------ in play
  const wtOf = (m) => { const t = GL.WTM; return m === 'fists' ? t.fists : m === 'twin' ? t.twin : /knife/.test(m) || m === 'kukri' ? t.knife : m === 'rapier' ? t.rapier : m === 'axe' ? t.axe : m === 'hammer' || m === 'thunder' || WREN.includes(m) ? t.hammer : m === 'spear' ? t.spear : m === 'scythe' ? t.scythe : W.isShield(m) ? t.shield : t.blade; };
  GL.wtArm = (def) => wtOf(def.model);
  let lastRest = -1;
  GL.startArm = function (kind, i) {
    const mm = W.meleeVM(), kit = G.CastAnim && G.CastAnim.kit; if (!mm || (kind !== 'turn' && (!kit || !kit.rig()))) return false;
    const m = mm.def.model, C = W.meleeRest(mm.def), T = mm.tipY || 0.4;
    let f, name = m;
    if (kind === 'look') f = D[m] || D.machete; else if (kind === 'turn') f = GL.turnFor(mm.def);
    else { const L = R[m] || R.machete; if (i === undefined) { do i = Math.floor(Math.random() * L.length); while (L.length > 1 && i === lastRest); } lastRest = i; f = L[i % L.length]; name = m + i; }
    return GL.beginArm(kind, name, f(T, C.R, C.L), mm, wtOf(m));
  };
})();
