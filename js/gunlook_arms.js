'use strict';
// How each kind of hand weapon is looked over (GL.arms) and what idle hands do with it (GL.restM); gunlook.js tells the rest.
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
    const up = [SR[0] + 0.2, SR[1] + 0.13, SR[2] - 0.06, 0.05, 0.25, 0.08], k0 = key([0.19, -0.13, -0.4, -0.6, 0.72, -0.35, -0.7, -0.65, 0]), k1 = key([0.12, -0.15, -0.42, -0.95, 0.12, -0.28, -0.15, -0.98, 0]);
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
  R.buckler = [hitch, knock, both]; R.tower = [hitch, both, heft]; R.fists = [wrists, bump, loose];

  // ------------------------------------------------ in play
  const wtOf = (m) => { const t = GL.WTM; return m === 'fists' ? t.fists : m === 'twin' ? t.twin : /knife/.test(m) || m === 'kukri' ? t.knife : m === 'rapier' ? t.rapier : m === 'axe' ? t.axe : m === 'hammer' || m === 'thunder' ? t.hammer : m === 'spear' ? t.spear : m === 'scythe' ? t.scythe : m === 'buckler' || m === 'tower' ? t.shield : t.blade; };
  GL.wtArm = (def) => wtOf(def.model);
  let lastRest = -1;
  GL.startArm = function (kind, i) {
    const mm = W.meleeVM(), kit = G.CastAnim && G.CastAnim.kit; if (!mm || !kit || !kit.rig()) return false;
    const m = mm.def.model, C = W.meleeRest(mm.def), T = mm.tipY || 0.4;
    let f, name = m;
    if (kind === 'look') f = D[m] || D.machete;
    else { const L = R[m] || R.machete; if (i === undefined) { do i = Math.floor(Math.random() * L.length); while (L.length > 1 && i === lastRest); } lastRest = i; f = L[i % L.length]; name = m + i; }
    return GL.beginArm(kind, name, f(T, C.R, C.L), mm, wtOf(m));
  };
})();
