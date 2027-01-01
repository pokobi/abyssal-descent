'use strict';
// How each kind of gun is looked over (GL.guns) and what idle hands do with it (GL.restG): the tables gunlook.js plays. What the keys
// mean is told at its head. A: the measures of the gun in hand (its magazine's box, where its surface is met from a side), so a hand
// finds the gun whatever is fitted to it.
(function () {
  const GL = G.GunLook; if (!GL) return;
  const L = GL.guns, R = GL.restG;
  const gr = (t, f, e) => ({ t, grip: true, f, e });
  // the trigger hand with its first finger laid along the frame / its fingers opened a little, all but the thumb and the first
  const along = () => { const a = GL.gripOf('trig').F.slice(); a[0] = -0.05; a[1] = 0.14; a[2] = 0.06; a[3] = -0.02; return a; };
  const eased = () => { const a = along(); for (const i of [4, 8, 12]) { a[i] -= 0.34 + i * 0.012; a[i + 1] -= 0.5; a[i + 2] -= 0.2; } return a; };
  // the left hand on its way off the fore-end and back onto it goes round the gun, not through it
  const OUT = [-0.05, -0.035, 0.01];
  // (the tips of the first two fingers in the shape 'stroke')
  const TIPS = [-0.01, -0.05, -0.158];
  const box = (b, d) => b || { lo: [d[0] - 0.015, d[1] - 0.05, d[2] - 0.03], hi: [d[0] + 0.015, d[1] + 0.05, d[2] + 0.03], c: d };
  const magOf = (A, d) => box(A.mag, d || [0, -0.1, -0.08]);

  // ------------------------------------------------ handguns
  // turned out to show its left side; the slide drawn back a finger's breadth over the chamber, let go; its right side on the way home
  L.pistol = (A) => {
    const s = A.bolt, at = [0, s ? s.hi[1] - 0.012 : A.T(-0.03) - 0.012, s ? s.lo[2] + 0.04 : -0.09];
    return { dur: 3.3, pv: [0, 0.01, 0.0],
      gun: [[0], [0.5, [0.05, -0.075, -0.40], [0.98, 0.2, -0.22], 'q'], [1.0, [0.045, -0.07, -0.40], [1.04, 0.24, -0.26]], [1.42, [0.035, -0.085, -0.46], [0.66, 0.36, 0.34], 'q'], [2.02, [0.03, -0.08, -0.455], [0.66, 0.4, 0.4]], [2.55, [0.07, -0.08, -0.42], [0.32, 0.42, 1.2], 'q'], [2.85, [0.07, -0.08, -0.42], [0.3, 0.44, 1.26]], [3.3, null, null, 's']],
      L: [gr(0), gr(0.85), { t: 1.38, at, pt: 'pinch', d: [0.3, 0.35, -0.9], n: [0.15, 0.95, 0.3], f: 'pinch', on: 'bolt', arc: [-0.03, -0.05, 0], e: 'q' }, { t: 2.08 }, { t: 2.24, at: [at[0] - 0.01, at[1] - 0.04, at[2]], f: 'relax', on: null, e: 'o' }, { t: 2.65, grip: true, arc: [-0.02, -0.03, 0.02] }],
      R: [gr(0), gr(0.3, along()), gr(2.6, along()), gr(3.1)],
      parts: { slide: [[1.5, 0], [1.68, 0.017, 'q'], [2.08, 0.0175], [2.13, 0, 'i']] },
      hits: [[1.62, 'bk', 0.5], [2.13, 'fw', 0.9]], snd: [[0.12, 'sw', 0.18, 0.16], [1.55, 'boltBack', 0.32], [2.11, 'rl_p_rel', 0.42], [2.4, 'sw', 0.14, 0.14]] };
  };
  // the cylinder pushed out to the left, given a turn with the thumb, watched, and pressed shut with the palm
  L.revolver = (A) => ({ dur: 4.0, pv: [0, 0.0, 0.02],
    gun: [[0], [0.55, [0.035, -0.07, -0.40], [0.42, 0.5, -0.12]], [0.95, [0.03, -0.065, -0.385], [0.36, 0.62, -0.2]], [2.35, [0.03, -0.06, -0.38], [0.34, 0.68, -0.24]], [2.72, [0.04, -0.075, -0.40], [0.3, 0.4, 0.12]], [3.2, [0.05, -0.08, -0.41], [0.85, 0.2, -0.3]], [3.5, [0.05, -0.08, -0.41], [0.9, 0.2, -0.32]], [4.0, null, null, 's']],
    L: [gr(0), gr(0.3), { t: 0.72, at: [-0.036, 0.028, 0.0], d: [0.25, 0.55, -0.75], n: [1, 0.15, 0.2], f: 'stroke', on: 'drum', arc: OUT }, { t: 1.1, at: [-0.03, 0.002, 0.004], d: [0.42, 0.62, -0.6], n: [0.82, 0.5, 0.2], f: 'mag', on: 'drum' }, { t: 1.24, f: 'pat' }, { t: 1.4, at: [-0.036, -0.004, 0.006], f: 'mag' }, { t: 2.25 }, { t: 2.45, at: [-0.04, 0.03, 0.0], d: [0.2, 0.7, -0.6], n: [1, 0, 0.1], f: 'pat' }, { t: 2.78 }, { t: 3.2, grip: true, arc: [-0.04, -0.02, 0.02] }],
    R: [gr(0), gr(0.4, along()), gr(3.4, along()), gr(3.8)],
    parts: { crane: [[0.68, 0], [0.98, 1.32, 'o'], [2.45, 1.32], [2.66, 0, 'i']], turn: [[1.2, 0], [2.2, 9.42, 'o']] },
    hits: [[0.92, 'tw', 0.5], [2.66, 'tw', 1.1]], snd: [[0.6, 'rl_c_open', 0.42], [1.22, 'cylinder', 0.32], [1.6, 'click', 0.14], [2.62, 'rl_c_close', 0.46], [3.0, 'sw', 0.14, 0.16]] });

  // ------------------------------------------------ guns with a magazine
  // the magazine drawn half out and looked at, pushed home, and struck with the heel of the hand
  L.smg = (A) => {
    const m = magOf(A), x = m.lo[0], y = m.lo[1] + 0.05, z = m.c[2];
    return { dur: 3.1, pv: [0, -0.01, -0.06],
      gun: [[0], [0.48, [0.045, -0.015, -0.43], [0.72, 0.26, -0.34]], [0.95, [0.04, 0.0, -0.42], [0.64, 0.36, -0.42]], [1.5, [0.04, 0.005, -0.415], [0.62, 0.38, -0.44]], [1.95, [0.045, -0.015, -0.43], [0.68, 0.28, -0.32]], [2.45, [0.085, -0.075, -0.43], [-0.12, 0.2, 0.66]], [2.65, [0.085, -0.075, -0.43], [-0.14, 0.2, 0.7]], [3.1, null, null, 's']],
      L: [gr(0), gr(0.15), { t: 0.62, at: [x, y, z], d: [0.3, 0.16, -0.94], n: [0.95, 0.05, 0.3], f: 'mag', on: 'mag', arc: OUT }, { t: 1.58 }, { t: 1.78, at: [0, m.lo[1] - 0.035, z], d: [0.5, 0.2, -0.8], n: [0, 1, 0.1], f: 'pat', on: null }, { t: 1.9, at: [0, m.lo[1] - 0.003, z], e: 'i' }, { t: 2.05, at: [0, m.lo[1] - 0.03, z], e: 'o' }, { t: 2.5, grip: true, arc: [-0.03, -0.03, 0] }],
      R: [gr(0), gr(0.3, along()), gr(2.6, along()), gr(2.95)],
      parts: { mag: [[0.72, 0], [0.92, 0.062, 'o'], [1.36, 0.064], [1.55, 0, 'i']] },
      hits: [[0.74, 'dn', 0.5], [1.55, 'up', 0.8], [1.9, 'up', 1]], snd: [[0.1, 'sw', 0.16, 0.16], [0.7, 'rl_s_out', 0.4], [1.5, 'rl_s_in', 0.42], [1.89, 'click', 0.3], [2.2, 'sw', 0.12, 0.14]] };
  };
  // its left side up, the magazine patted twice from below, over to the other side to look into the port, a tug at the handle
  L.rifle = (A) => {
    const m = magOf(A), z = m.c[2] + 0.01, b = box(A.bolt, [0.03, 0.035, 0.02]), up = Math.min(0.08, Math.max(0, -0.235 - m.lo[1]));   // (up: a longer magazine)
    return { dur: 3.8, pv: [0, 0.0, -0.08],
      gun: [[0], [0.55, [0.045, 0.005 + up, -0.48], [0.85, 0.16, -0.46]], [1.55, [0.04, 0.012 + up, -0.475], [0.9, 0.2, -0.52]], [2.1, [0.06, -0.07, -0.52], [0.12, 0.2, 0.6]], [2.95, [0.055, -0.065, -0.515], [0.1, 0.24, 0.68]], [3.8, null, null, 's']],
      L: [gr(0), gr(0.45), { t: 0.88, at: [0, m.lo[1] - 0.045, z], d: [0.55, 0.15, -0.8], n: [0, 1, 0.12], f: 'pat', arc: OUT }, { t: 0.99, at: [0, m.lo[1] - 0.002, z], e: 'i' }, { t: 1.16, at: [0, m.lo[1] - 0.04, z], e: 'o' }, { t: 1.29, at: [0, m.lo[1] - 0.002, z], e: 'i' }, { t: 1.45, at: [-0.02, m.lo[1] - 0.04, z], e: 'o' }, { t: 1.9, grip: true, arc: [-0.03, -0.03, 0] }, gr(2.1)],
      R: [gr(0), gr(0.35, along()), gr(1.75, along()), { t: 2.3, at: [b.hi[0] + 0.004, b.c[1], b.c[2] - 0.004], pt: 'pinch', d: [-0.4, 0.3, -0.87], n: [-0.8, -0.58, 0.1], f: 'pinch', on: 'bolt', arc: [0.05, 0.0, 0.02] }, { t: 2.78 }, { t: 2.92, at: [b.hi[0] + 0.03, b.c[1] - 0.01, b.c[2] + 0.02], on: null, e: 'o' }, { t: 3.3, grip: true, arc: [0.04, 0, 0.01] }],
      parts: { slide: [[2.48, 0], [2.64, 0.032, 'q'], [2.78, 0.033], [2.84, 0, 'i']] },
      hits: [[0.99, 'up', 0.9], [1.29, 'up', 1.1], [2.62, 'bk', 0.4], [2.84, 'fw', 0.9]], snd: [[0.12, 'sw', 0.18, 0.18], [0.98, 'click', 0.26], [1.28, 'click', 0.32], [1.85, 'sw', 0.14, 0.16], [2.5, 'boltBack', 0.32], [2.83, 'rl_r_rel', 0.4]] };
  };
  // brought up level under the eyes, looked along from above; the selector thumbed over and back; a slap on the magazine's side
  L.burst = (A) => {
    const m = magOf(A), x = A.L(m.c[1] - 0.02, m.c[2]);
    return { dur: 3.5, pv: [0, 0.02, -0.04],
      gun: [[0], [0.5, [0.035, -0.085, -0.36], [0.28, -0.1, -0.12]], [1.1, [0.03, -0.08, -0.35], [0.22, -0.12, -0.1]], [1.55, [0.045, -0.015, -0.43], [0.8, 0.12, -0.38]], [2.5, [0.04, -0.008, -0.425], [0.86, 0.16, -0.44]], [3.5, null, null, 's']],
      L: [gr(0), gr(1.35), { t: 1.72, at: [x - 0.045, m.c[1] - 0.02, m.c[2]], d: [0.1, 0.35, -0.95], n: [1, 0, 0.1], f: 'pat', on: null, arc: [-0.05, -0.02, 0.02] }, { t: 1.84, at: [x, m.c[1] - 0.02, m.c[2]], e: 'i' }, { t: 2.05, f: 'mag', on: 'mag' }, { t: 2.3 }, { t: 2.75, grip: true, arc: [-0.04, -0.02, 0] }],
      R: [gr(0), gr(0.35, along()), gr(0.72, along()), { t: 0.86, grip: true, f: (() => { const a = along(); a[16] += 0.35; a[17] += 0.25; return a; })() }, gr(1.05, along()), { t: 1.2, grip: true, f: (() => { const a = along(); a[16] += 0.35; a[17] += 0.25; return a; })() }, gr(1.4, along()), gr(2.9, along()), gr(3.3)],
      parts: { magTip: [[2.05, 0], [2.14, 0.035, 'o'], [2.26, -0.02], [2.36, 0]] },
      hits: [[0.86, 'tw', 0.25], [1.2, 'tw', -0.25], [1.84, 'tw', 0.8], [2.14, 'dn', 0.4]], snd: [[0.12, 'sw', 0.16, 0.18], [0.85, 'switch', 0.3], [1.19, 'switch', 0.26], [1.83, 'click', 0.26], [2.12, 'rl_t_lock', 0.24]] };
  };
  // held across the chest, the hand drawn along its side; then levelled under the eyes, the dust swept off its top and its sights
  L.dmr = (A) => {
    const sx = (z) => A.L(0.0, z) - 0.002, y = Math.max(A.T(-0.02), A.T(-0.1), A.T(-0.16)) + 0.003, h = Math.max(0, y - 0.085);   // (h: a scope on it)
    return { dur: 4.0, pv: [0, 0.01, -0.1],
      gun: [[0], [0.6, [0.03, -0.06, -0.44], [1.02, 0.3, -0.35]], [1.6, [0.02, -0.05, -0.43], [1.08, 0.34, -0.42]], [2.2, [0.06, -0.135 - h, -0.5], [0.36, 0.06, 0.2]], [3.2, [0.055, -0.125 - h, -0.49], [0.32, 0.03, 0.16]], [4.0, null, null, 's']],
      L: [gr(0), gr(0.4), { t: 0.78, at: [sx(-0.24), 0.0, -0.24], d: [0.1, 0.5, -0.86], n: [1, 0.05, 0.1], f: 'stroke', arc: [-0.03, 0.0, 0] }, { t: 1.62, at: [sx(-0.09), 0.0, -0.09], e: 'q' }, { t: 1.95, grip: true, arc: [-0.05, -0.02, 0] }, gr(2.1), { t: 2.5, at: [0, y, -0.15], d: [0.55, 0.2, -0.8], n: [0.1, -1, -0.1], f: 'pat', arc: [-0.07, 0.06, 0] }, { t: 2.75, at: [0.0, y, -0.03] }, { t: 2.87, at: [-0.01, y + 0.02, -0.05], e: 'o' }, { t: 3.02, at: [0, y, -0.14] }, { t: 3.2, at: [0.01, y + 0.012, -0.03] }, { t: 3.6, grip: true, arc: [-0.07, 0.04, 0] }],
      R: [gr(0), gr(0.4, along()), gr(3.4, along()), gr(3.8)],
      hits: [[3.72, 'dn', 0.6]], snd: [[0.14, 'sw', 0.18, 0.2], [0.85, 'sw', 0.12, 0.5], [2.52, 'sw', 0.14, 0.24], [3.0, 'sw', 0.14, 0.2], [3.7, 'grab', 0.2]] };
  };
  // the bolt: the right hand off the grip to its knob, turned up and drawn back, the empty chamber looked into, pushed home and down
  L.sniper = (A) => {
    const kn = A.knob || [0.058, 0.03, 0.085];
    return { dur: 4.3, pv: [0, 0.0, -0.1],
      gun: [[0], [0.6, [0.02, -0.105, -0.62], [0.35, 0.16, 0.2]], [1.5, [0.01, -0.095, -0.63], [0.28, 0.2, 0.36]], [2.5, [0.005, -0.09, -0.625], [0.26, 0.23, 0.42]], [3.2, [0.02, -0.1, -0.61], [0.34, 0.16, 0.18]], [3.55, [0.05, -0.09, -0.5], [0.6, 0.12, -0.2]], [4.3, null, null, 's']],
      R: [gr(0), gr(0.35), { t: 0.82, at: kn, pt: 'pinch', d: [-0.36, 0.42, -0.84], n: [-0.85, -0.5, 0.1], f: 'pinch', on: 'knob', arc: [0.05, 0.0, 0.03] }, { t: 1.2, d: [-0.42, 0.24, -0.86], n: [-0.7, -0.7, 0.1] }, { t: 2.75 }, { t: 3.1, d: [-0.36, 0.42, -0.84], n: [-0.85, -0.5, 0.1] }, { t: 3.2 }, { t: 3.6, grip: true, arc: [0.05, 0.02, 0.02] }],
      parts: { lift: [[0.92, 0], [1.18, 0.95, 'q'], [2.8, 0.95], [3.02, 0, 'q']], slide: [[1.24, 0], [1.6, 0.06, 'q'], [2.4, 0.06], [2.72, 0, 'q']] },
      hits: [[1.16, 'tw', 0.5], [1.58, 'bk', 0.7], [2.72, 'fw', 0.7], [3.02, 'tw', -0.6]], snd: [[0.14, 'sw', 0.18, 0.2], [0.98, 'rl_b_open', 0.42], [2.5, 'rl_b_close', 0.42], [3.5, 'sw', 0.12, 0.16]] };
  };

  // ------------------------------------------------ guns of their own kinds
  // turned belly up to the light: the thumb set in the loading gate; righted, and the pump drawn half back over the chamber
  L.shotgun = (A) => {
    const y = A.B(-0.06) - 0.001;
    return { dur: 3.9, pv: [0, 0.0, -0.08],
      gun: [[0], [0.68, [0.03, -0.05, -0.42], [0.7, 0.5, -1.15]], [1.6, [0.02, -0.045, -0.41], [0.66, 0.56, -1.3]], [2.15, [0.05, -0.035, -0.46], [0.74, 0.12, -0.02]], [3.05, [0.045, -0.03, -0.455], [0.78, 0.15, 0.04]], [3.9, null, null, 's']],
      L: [gr(0), gr(0.1), { t: 0.78, at: [-0.01, y - 0.03, -0.05], pt: 'tip', d: [0.55, 0.62, -0.55], n: [0.5, 0.35, 0.8], f: 'poke', arc: [-0.05, -0.07, 0.02] }, { t: 1.06, at: [0.0, y + 0.006, -0.055], e: 'i' }, { t: 1.3 }, { t: 1.55, at: [0.0, y - 0.03, -0.05], e: 'o' }, { t: 2.12, grip: true, arc: [-0.03, -0.05, 0] }, { t: 2.3, grip: true, on: 'bolt' }, { t: 3.2, grip: true, on: 'bolt' }],
      R: [gr(0), gr(0.35, along()), gr(3.3, along()), gr(3.7)],
      parts: { slide: [[2.35, 0], [2.58, 0.05, 'q'], [2.92, 0.052], [3.05, 0, 'i']] },
      hits: [[1.06, 'dn', 0.5], [2.58, 'bk', 0.9], [3.05, 'fw', 1.2]], snd: [[0.14, 'sw', 0.18, 0.2], [1.04, 'rl_g_shell', 0.32], [1.95, 'sw', 0.14, 0.18], [2.4, 'boltBack', 0.4], [3.02, 'boltFwd', 0.42]] };
  };
  // a side by side: broken open under the eyes, the two heads of brass looked at; snapped shut with the barrels
  L.sxs = (A) => ({ dur: 3.6, pv: [0, 0.02, -0.08],
    gun: [[0], [0.55, [0.06, -0.09, -0.44], [0.26, 0.3, 0.1]], [1.05, [0.05, -0.085, -0.42], [0.24, 0.52, 0.14]], [2.1, [0.045, -0.08, -0.41], [0.2, 0.56, 0.02]], [2.5, [0.06, -0.09, -0.44], [0.28, 0.2, 0.06]], [2.85, [0.065, -0.095, -0.445], [0.3, 0.16, 0.05]], [3.6, null, null, 's']],
    L: [gr(0), gr(3.4)], R: [gr(0), gr(0.35, along()), gr(3.0, along()), gr(3.4)],
    parts: { brk: [[0.62, 0], [0.95, 0.5, 'o'], [2.25, 0.5], [2.4, 0, 'i']] },
    hits: [[0.9, 'dn', 0.6], [2.4, 'up', 1.1]], snd: [[0.12, 'sw', 0.18, 0.2], [0.6, 'rl_c_open', 0.42, 0.84], [2.32, 'rl_c_close', 0.46, 0.8]] });
  // the drum taken in the hand and shaken: the shells knock in it; a slap to seat it
  L.autoshotgun = (A) => {
    const c = A.mag && A.mag.hi[0] > A.mag.lo[0] && A.mag.hi[1] < 0.2 ? A.mag : { lo: [-0.05, -0.135, -0.14], hi: [0.05, -0.01, -0.02], c: [0, -0.072, -0.08] }, x = c.lo[0];
    return { dur: 3.4, pv: [0, -0.02, -0.08],
      gun: [[0], [0.55, [0.045, -0.02, -0.47], [0.72, 0.2, -0.38]], [1.85, [0.035, -0.01, -0.46], [0.76, 0.26, -0.46]], [2.4, [0.07, -0.08, -0.48], [0.1, 0.2, 0.5]], [2.65, [0.07, -0.08, -0.48], [0.08, 0.2, 0.54]], [3.4, null, null, 's']],
      L: [gr(0), gr(0.3), { t: 0.78, at: [x + 0.006, c.c[1] - 0.012, c.c[2]], d: [0.45, 0.35, -0.82], n: [0.86, 0.45, 0.25], f: 'claw', on: 'mag', arc: OUT }, { t: 1.6 }, { t: 1.8, at: [0, c.lo[1] - 0.04, c.c[2]], d: [0.5, 0.2, -0.8], n: [0, 1, 0.1], f: 'pat', on: null }, { t: 1.92, at: [0, c.lo[1] - 0.002, c.c[2]], e: 'i' }, { t: 2.08, at: [0, c.lo[1] - 0.035, c.c[2]], e: 'o' }, { t: 2.55, grip: true, arc: [-0.03, -0.03, 0] }],
      R: [gr(0), gr(0.3, along()), gr(2.8, along()), gr(3.2)],
      parts: { magRoll: [[0.95, 0], [1.05, 0.05], [1.17, -0.05], [1.29, 0.045], [1.41, -0.035], [1.52, 0]] },
      hits: [[1.0, 'tw', 0.6], [1.12, 'tw', -0.7], [1.24, 'tw', 0.6], [1.36, 'tw', -0.4], [1.92, 'up', 1.1]], snd: [[0.12, 'sw', 0.18, 0.2], [0.76, 'grab', 0.24], [1.02, 'rl_g_shell', 0.24, 0.8], [1.2, 'rl_g_shell', 0.26, 0.9], [1.36, 'rl_g_shell', 0.2, 0.84], [1.9, 'rl_d_in', 0.4]] };
  };
  // heaved up and the box on its side struck twice; tipped over, the belt lifted on the fingers and let run back into the box
  L.lmg = (A) => {
    const m = magOf(A), x = m.lo[0], bx = 0.066, by = 0.012, bz = m.c[2];
    return { dur: 4.28, pv: [0, 0.0, -0.06],
      gun: [[0], [0.35, [0.15, -0.155, -0.52], [0.05, -0.08, 0.02]], [0.95, [0.05, -0.02, -0.50], [0.68, 0.16, -0.26]], [1.75, [0.045, -0.015, -0.495], [0.72, 0.2, -0.32]], [2.35, [0.04, -0.075, -0.60], [0.2, 0.2, 0.66]], [3.3, [0.035, -0.07, -0.595], [0.18, 0.24, 0.74]], [3.8, [0.13, -0.125, -0.53], [0.1, 0.1, 0.05]], [4.28, null, null, 's']],
      L: [gr(0), gr(0.8), { t: 1.15, at: [x - 0.045, m.c[1] - 0.02, bz], d: [0.15, 0.4, -0.9], n: [1, 0, 0.12], f: 'pat', arc: OUT }, { t: 1.27, at: [x - 0.001, m.c[1] - 0.02, bz], e: 'i' }, { t: 1.42, at: [x - 0.04, m.c[1] - 0.02, bz], e: 'o' }, { t: 1.55, at: [x - 0.001, m.c[1] - 0.02, bz], e: 'i' }, { t: 1.7, at: [x - 0.03, m.c[1] - 0.03, bz], e: 'o' }, { t: 2.1, grip: true, arc: [-0.03, -0.03, 0] }],
      R: [gr(0), gr(0.5, along()), gr(2.05, along()), { t: 2.55, at: [bx + 0.012, by - 0.02, bz + 0.01], pt: 'tip', d: [-0.42, 0.42, -0.8], n: [-0.5, 0.75, 0.42], f: 'stroke', on: 'mag', arc: [0.06, -0.01, 0.03] }, { t: 2.72, at: [bx, by, bz] }, { t: 3.12 }, { t: 3.28, at: [bx + 0.04, by - 0.03, bz + 0.02], on: null, e: 'o' }, { t: 3.75, grip: true, arc: [0.04, 0, 0.02] }],
      parts: { mag: [[2.72, 0], [2.92, -0.009, 'q'], [3.12, -0.0095], [3.2, 0, 'i']], magRoll: [[2.72, 0], [2.92, 0.03, 'q'], [3.12, 0.032], [3.22, -0.008, 'i'], [3.3, 0]] },
      hits: [[0.38, 'dn', 0.9], [1.27, 'tw', 0.7], [1.55, 'tw', 0.9], [3.2, 'dn', 0.4], [3.85, 'dn', 1.3]], snd: [[0.3, 'sw', 0.24, 0.26], [1.26, 'rl_t_lock', 0.34], [1.54, 'rl_t_lock', 0.38, 0.94], [2.74, 'shell', 0.26], [2.92, 'shell', 0.22], [3.18, 'rl_d_in', 0.28, 1.2], [3.82, 'grab', 0.3]] };
  };
  // its cluster of barrels pushed round by hand and left to run down
  L.minigun = (A) => {
    const y = 0.052, z = -0.13;
    return { dur: 4.28, pv: [0, 0.06, 0.05],
      gun: [[0], [0.4, [0.155, -0.115, -0.42], [0.03, -0.06, 0.03]], [1.0, [0.07, -0.075, -0.36], [0.44, 0.1, -0.12]], [2.9, [0.06, -0.065, -0.355], [0.48, 0.13, -0.16]], [3.55, [0.14, -0.1, -0.42], [0.08, 0.05, 0.06]], [4.28, null, null, 's']],
      L: [gr(0), gr(0.75), { t: 1.18, at: [-0.03, y - 0.004, z], d: [0.6, 0.05, -0.8], n: [0.45, -0.88, 0.1], f: 'stroke', arc: [-0.1, 0.02, 0.02] }, { t: 1.42, at: [-0.055, y - 0.052, z], n: [0.95, -0.2, 0.1], e: 'i' }, { t: 1.68, at: [-0.075, y - 0.03, z + 0.03], e: 'o' }, { t: 1.86, at: [-0.03, y - 0.004, z], n: [0.45, -0.88, 0.1] }, { t: 2.06, at: [-0.058, y - 0.055, z], n: [0.95, -0.2, 0.1], e: 'i' }, { t: 2.4, at: [-0.1, y - 0.03, z + 0.05], f: 'relax', e: 'o' }, { t: 3.3, grip: true, arc: [-0.06, 0.04, 0.02] }],
      parts: { barrels: [[1.2, 0], [1.42, 0.9, 'i'], [1.86, 1.9, 'o'], [2.06, 3.0, 'i'], [3.9, 7.33, 'o']] },
      hits: [[0.42, 'dn', 1], [1.4, 'tw', 0.4], [2.05, 'tw', 0.5], [3.6, 'dn', 1.1]], snd: [[0.35, 'sw', 0.24, 0.28], [1.36, 'cylinder', 0.34], [2.02, 'cylinder', 0.4], [2.6, 'click', 0.16], [3.0, 'click', 0.12], [3.55, 'grab', 0.3]] };
  };
  // the string pressed down with two fingers and let sing; a finger run along the bolt to its head
  L.crossbow = (A) => ({ dur: 3.8, pv: [0, 0.0, -0.06],
    gun: [[0], [0.55, [0.07, -0.13, -0.49], [0.34, 0.02, -0.2]], [1.35, [0.065, -0.125, -0.485], [0.3, 0.0, -0.16]], [1.9, [0.06, -0.12, -0.5], [0.16, -0.08, 0.06]], [2.75, [0.05, -0.115, -0.48], [0.1, -0.1, 0.12]], [3.1, [0.06, -0.09, -0.47], [0.6, 0.12, -0.3]], [3.8, null, null, 's']],
    L: [gr(0), gr(0.4), { t: 0.88, at: [-0.05, 0.034, -0.05], pt: TIPS, d: [0.62, 0.16, -0.76], n: [0.1, -0.98, -0.1], f: 'stroke', on: 'string', arc: [-0.08, 0.04, 0.02] }, { t: 1.24 }, { t: 1.36, at: [-0.075, 0.07, -0.03], on: null, e: 'o' }, { t: 1.9, at: [-0.002, 0.055, -0.04], d: [0.5, 0.2, -0.84] }, { t: 2.6, at: [-0.002, 0.052, -0.3], e: 'q' }, { t: 2.78, at: [-0.05, 0.075, -0.29], f: 'relax', e: 'o' }, { t: 3.25, grip: true, arc: [-0.05, -0.02, 0] }],
    R: [gr(0), gr(0.35, along()), gr(3.2, along()), gr(3.6)],
    parts: { string: [[0.92, 0], [1.2, 0.016, 'q'], [1.26, 0.016], [1.29, -0.004, 'o'], [1.34, 0.003], [1.4, 0]] },
    hits: [[1.28, 'fw', 0.5]], snd: [[0.14, 'sw', 0.16, 0.2], [1.27, 'switch', 0.3], [1.95, 'sw', 0.1, 0.4], [2.62, 'click', 0.14]] });
  // laid across the body: the warhead turned a hair in its seat, knocked with the knuckles
  L.rocket = (A) => ({ dur: 4.3, pv: [0, 0.02, -0.18],
    gun: [[0], [0.4, [0.15, -0.155, -0.66], [0.04, -0.07, 0.03]], [1.0, [0.03, -0.06, -0.50], [1.12, 0.14, -0.2]], [2.9, [0.02, -0.05, -0.49], [1.18, 0.2, -0.28]], [3.6, [0.13, -0.12, -0.63], [0.1, 0.06, 0.05]], [4.3, null, null, 's']],
    L: [gr(0), gr(0.7), { t: 1.25, at: [-0.046, 0.03, -0.665], d: [0.35, 0.62, -0.5], n: [0.96, -0.1, 0.2], f: 'claw', on: 'bolt', arc: [-0.09, -0.02, 0.0] }, { t: 1.95 }, { t: 2.12, at: [-0.095, 0.05, -0.65], d: [0.3, 0.75, -0.4], n: [0.4, 0.2, 0.9], f: 'shut', on: null, e: 'o' }, { t: 2.26, at: [-0.062, 0.045, -0.655], e: 'i' }, { t: 2.42, at: [-0.095, 0.05, -0.65], e: 'o' }, { t: 2.55, at: [-0.062, 0.045, -0.655], e: 'i' }, { t: 2.75, at: [-0.1, 0.04, -0.63], f: 'relax', e: 'o' }, { t: 3.35, grip: true, arc: [-0.07, -0.05, 0] }],
    R: [gr(0), gr(0.5, along()), gr(3.6, along()), gr(4.0)],
    parts: { tipTurn: [[1.3, 0], [1.6, -0.5, 'q'], [1.7, -0.5], [1.93, 0, 'q']] },
    hits: [[0.42, 'dn', 1], [2.26, 'tw', 0.35], [2.55, 'tw', 0.4], [3.65, 'dn', 1.2]], snd: [[0.35, 'sw', 0.24, 0.28], [1.4, 'cell', 0.26], [1.9, 'rl_t_lock', 0.3], [2.25, 'click', 0.26], [2.54, 'click', 0.24], [3.6, 'grab', 0.28]] });
  // the cylinder of the launcher turned chamber by chamber with the thumb, the six of them looked at
  L.gl = (A) => ({ dur: 3.9, pv: [0, 0.0, -0.04],
    gun: [[0], [0.4, [0.15, -0.155, -0.5], [0.04, -0.07, 0.03]], [0.95, [0.045, -0.06, -0.42], [0.72, 0.3, -0.36]], [2.55, [0.035, -0.05, -0.41], [0.78, 0.36, -0.44]], [3.15, [0.09, -0.09, -0.46], [0.05, 0.1, 0.3]], [3.9, null, null, 's']],
    L: [gr(0), gr(0.6), { t: 1.05, at: [-0.066, 0.01, -0.03], d: [0.1, 0.72, -0.66], n: [1, 0.0, 0.1], f: 'stroke', arc: OUT }, { t: 1.24, at: [-0.06, 0.042, -0.03], n: [0.85, -0.5, 0.1], e: 'i' }, { t: 1.42, at: [-0.075, 0.0, -0.03], n: [1, 0.1, 0.1] }, { t: 1.6, at: [-0.06, 0.042, -0.03], n: [0.85, -0.5, 0.1], e: 'i' }, { t: 1.78, at: [-0.075, 0.0, -0.03], n: [1, 0.1, 0.1] }, { t: 1.96, at: [-0.06, 0.042, -0.03], n: [0.85, -0.5, 0.1], e: 'i' }, { t: 2.3, at: [-0.085, 0.0, -0.05], n: [1, 0.1, 0.1], f: 'relax' }, { t: 2.8, grip: true, arc: [-0.04, -0.03, 0] }],
    R: [gr(0), gr(0.5, along()), gr(3.1, along()), gr(3.6)],
    parts: { turn: [[1.06, 0], [1.24, 1.0472, 'i'], [1.42, 1.0472], [1.6, 2.0944, 'i'], [1.78, 2.0944], [1.96, 3.1416, 'i']] },
    hits: [[0.42, 'dn', 0.8], [1.24, 'tw', 0.35], [1.6, 'tw', 0.35], [1.96, 'tw', 0.45]], snd: [[0.35, 'sw', 0.2, 0.24], [1.22, 'cylinder', 0.32], [1.58, 'cylinder', 0.32], [1.94, 'rl_c_close', 0.34]] });
  // the tank knocked on to hear what is in it; then the muzzle brought round and its pilot looked at
  L.flame = (A) => {
    const m = magOf(A, [0, -0.07, -0.13]), x = m.lo[0], y = m.c[1], z = m.c[2];
    return { dur: 3.9, pv: [0, 0.0, -0.12],
      gun: [[0], [0.55, [0.05, -0.055, -0.46], [0.74, 0.26, -0.42]], [1.6, [0.045, -0.05, -0.455], [0.78, 0.3, -0.48]], [2.2, [0.03, -0.075, -0.42], [1.3, 0.42, 0.05]], [2.95, [0.02, -0.07, -0.415], [1.36, 0.46, 0.1]], [3.9, null, null, 's']],
      L: [gr(0), gr(0.4), { t: 0.86, at: [x - 0.04, y, z], d: [0.25, 0.65, -0.7], n: [0.35, 0.3, 0.9], f: 'shut', arc: OUT }, { t: 0.98, at: [x - 0.012, y, z], e: 'i' }, { t: 1.12, at: [x - 0.04, y, z], e: 'o' }, { t: 1.24, at: [x - 0.012, y, z], e: 'i' }, { t: 1.4, at: [x - 0.04, y, z], e: 'o' }, { t: 1.85, grip: true, arc: [-0.04, -0.03, 0] }],
      R: [gr(0), gr(0.35, along()), gr(3.2, along()), gr(3.7)],
      hits: [[0.98, 'tw', 0.45], [1.24, 'tw', 0.55]], snd: [[0.14, 'sw', 0.2, 0.22], [0.97, 'rl_d_out', 0.3, 1.25], [1.23, 'rl_d_out', 0.32, 1.2], [1.95, 'sw', 0.16, 0.2]] };
  };
  // the hand drawn along its coils; the cell eased out till its contacts part, pushed home
  L.rail = (A) => {
    const m = magOf(A, [0, -0.06, -0.05]);
    return { dur: 4.1, pv: [0, 0.0, -0.12],
      gun: [[0], [0.6, [0.03, -0.07, -0.46], [0.94, 0.16, -0.26]], [1.55, [0.02, -0.065, -0.455], [1.0, 0.2, -0.3]], [2.05, [0.05, -0.05, -0.44], [0.62, 0.38, -0.5]], [3.0, [0.045, -0.045, -0.435], [0.6, 0.42, -0.54]], [4.1, null, null, 's']],
      L: [gr(0), gr(0.45), { t: 0.85, at: [-0.05, 0.022, -0.5], d: [0.2, 0.6, -0.76], n: [1, -0.1, 0.1], f: 'stroke', arc: [-0.06, 0, 0] }, { t: 1.5, at: [-0.05, 0.022, -0.28], e: 'q' }, { t: 2.05, at: [m.lo[0] - 0.001, m.lo[1] + 0.018, m.c[2]], d: [0.35, 0.2, -0.9], n: [0.95, 0.1, 0.3], f: 'mag', on: 'mag', arc: [-0.05, -0.05, 0] }, { t: 2.82 }, { t: 2.96, at: [0, m.lo[1] - 0.03, m.c[2]], d: [0.5, 0.2, -0.8], n: [0, 1, 0.1], f: 'pat', on: null, e: 'o' }, { t: 3.06, at: [0, m.lo[1] - 0.001, m.c[2]], e: 'i' }, { t: 3.2, at: [0, m.lo[1] - 0.03, m.c[2]], e: 'o' }, { t: 3.6, grip: true, arc: [-0.03, -0.03, 0] }],
      R: [gr(0), gr(0.4, along()), gr(3.4, along()), gr(3.9)],
      parts: { mag: [[2.12, 0], [2.32, 0.034, 'o'], [2.62, 0.035], [2.78, 0, 'i']] },
      hits: [[2.14, 'dn', 0.4], [2.78, 'up', 0.7], [3.06, 'up', 0.9]], snd: [[0.14, 'sw', 0.2, 0.24], [0.9, 'sw', 0.1, 0.45], [2.1, 'rl_t_lock', 0.28], [2.76, 'rl_t_in', 0.38], [3.05, 'rl_t_lock', 0.32]] };
  };
  // the hand drawn along the windows of the fore-end; the magazine let down till its first rocket shows, looked at, pushed home and struck
  L.carbine = (A) => { const o = L.rail(A); o.L = o.L.map((k) => (k.t === 0.85 ? Object.assign({}, k, { at: [-0.036, 0.024, -0.34] }) : k.t === 1.5 ? Object.assign({}, k, { at: [-0.036, 0.024, -0.19] }) : k)); return o; };
  // its flank slapped twice to settle the nails in it; shaken, to hear how many there are
  L.nail = (A) => {
    const x = A.L(0.0, -0.05), at = (o) => [x - o, 0.0, -0.05];
    return { dur: 3.2, pv: [0, -0.01, -0.03],
      gun: [[0], [0.5, [0.045, -0.045, -0.42], [0.85, 0.22, -0.2]], [1.3, [0.04, -0.04, -0.415], [0.9, 0.26, -0.26]], [1.7, [0.05, -0.05, -0.42], [0.62, 0.3, 0.1]], [1.84, [0.05, -0.035, -0.42], [0.62, 0.3, 0.3], 'l'], [1.98, [0.05, -0.055, -0.42], [0.62, 0.28, 0.02], 'l'], [2.12, [0.05, -0.035, -0.42], [0.62, 0.3, 0.3], 'l'], [2.26, [0.05, -0.055, -0.42], [0.62, 0.28, 0.02], 'l'], [2.55, [0.055, -0.05, -0.42], [0.6, 0.3, 0.12]], [3.2, null, null, 's']],
      L: [gr(0), gr(0.45), { t: 0.78, at: at(0.045), d: [0.1, 0.55, -0.83], n: [1, 0, 0.1], f: 'pat', arc: OUT }, { t: 0.9, at: at(0.001), e: 'i' }, { t: 1.04, at: at(0.04), e: 'o' }, { t: 1.17, at: at(0.001), e: 'i' }, { t: 1.32, at: at(0.03), e: 'o' }, { t: 1.62, grip: true, arc: [-0.03, -0.02, 0] }],
      R: [gr(0), gr(0.35, along()), gr(2.6, along()), gr(3.0)],
      hits: [[0.9, 'tw', 0.6], [1.17, 'tw', 0.75]], snd: [[0.12, 'sw', 0.16, 0.18], [0.89, 'click', 0.28], [1.16, 'rl_t_lock', 0.3], [1.86, 'shell', 0.2], [2.0, 'shell', 0.16], [2.14, 'shell', 0.2], [2.28, 'shell', 0.14]] };
  };
  // the point: brought back within reach, tried with a finger tip, the shaft turned to see its barbs
  L.harpoon = (A) => ({ dur: 3.9, pv: [0, 0.01, -0.3],
    gun: [[0], [0.65, [-0.02, -0.055, -0.46], [1.28, 0.16, -0.12]], [2.75, [-0.03, -0.045, -0.45], [1.34, 0.22, -0.2]], [3.9, null, null, 's']],
    L: [gr(0), gr(0.4), { t: 0.95, at: [-0.02, 0.034, -0.64], pt: 'pinch', d: [0.25, 0.62, -0.7], n: [0.9, 0.1, 0.4], f: 'pinch', arc: [-0.06, -0.03, 0] }, { t: 1.25, at: [-0.008, 0.032, -0.625] }, { t: 1.95 }, { t: 2.2, at: [-0.012, 0.036, -0.745], pt: 'tip', d: [0.5, 0.45, -0.3], n: [0.7, -0.2, 0.6], f: 'poke' }, { t: 2.42, at: [-0.004, 0.034, -0.752], e: 'q' }, { t: 2.6, at: [-0.05, 0.03, -0.75], e: 'o' }, { t: 3.2, grip: true, arc: [-0.05, -0.04, 0] }],
    R: [gr(0), gr(0.4, along()), gr(3.2, along()), gr(3.7)],
    parts: { tipTurn: [[1.3, 0], [1.6, 0.6, 'q'], [1.9, -0.25, 'q'], [2.05, 0]] },
    hits: [[2.42, 'tw', 0.2]], snd: [[0.14, 'sw', 0.18, 0.24], [1.3, 'grab', 0.2], [1.62, 'click', 0.14], [2.6, 'sw', 0.1, 0.1]] });
  // the brass bottle on its side flicked with a nail; the head brought up and looked into
  L.tesla = (A) => {
    const m = magOf(A, [0.05, 0, 0.013]);
    return { dur: 3.8, pv: [0, 0.02, -0.08],
      gun: [[0], [0.55, [0.05, -0.085, -0.39], [-0.22, 0.12, 0.62]], [1.5, [0.045, -0.08, -0.385], [-0.26, 0.16, 0.7]], [2.05, [0.03, -0.075, -0.42], [1.18, 0.34, -0.1]], [2.9, [0.025, -0.07, -0.415], [1.24, 0.38, -0.14]], [3.8, null, null, 's']],
      L: [gr(0), gr(0.4), { t: 0.9, at: [m.c[0] - 0.005, m.hi[1] + 0.03, m.c[2] - 0.01], pt: 'tip', d: [0.8, -0.5, -0.3], n: [-0.1, -0.7, 0.7], f: 'poke', arc: [-0.06, 0.08, 0.02] }, { t: 1.02, at: [m.c[0], m.hi[1] + 0.001, m.c[2] - 0.01], e: 'i' }, { t: 1.16, at: [m.c[0] - 0.005, m.hi[1] + 0.03, m.c[2] - 0.01], e: 'o' }, { t: 1.28, at: [m.c[0], m.hi[1] + 0.001, m.c[2] - 0.01], e: 'i' }, { t: 1.44, at: [m.c[0] - 0.02, m.hi[1] + 0.045, m.c[2] - 0.01], e: 'o' }, { t: 1.95, grip: true, arc: [-0.06, 0.05, 0] }],
      R: [gr(0), gr(0.35, along()), gr(3.2, along()), gr(3.6)],
      hits: [[1.02, 'tw', -0.2], [1.28, 'tw', -0.25]], snd: [[0.14, 'sw', 0.18, 0.2], [1.01, 'shell', 0.26], [1.27, 'shell', 0.28], [1.9, 'sw', 0.14, 0.2]] };
  };

  // ------------------------------------------------ idle hands
  // Small, quiet, 1-2.4 s; each kind of gun has its own set. off: the gun's place and turn away from its carried one
  const at = (A, o, r) => { const p = [HIPX + o[0], HIPY + o[1], HIPZ + o[2]]; return [p, r]; };
  const HIPX = 0.15, HIPY = -0.15, HIPZ = -0.46;
  const mv = (A, keys, pv) => keys.map(([t, o, r, e]) => (o ? [t, [HIPX + pv[0] * A.M.group.scale.x + o[0], HIPY + pv[1] * A.M.group.scale.x + o[1], HIPZ + pv[2] * A.M.group.scale.x + o[2]], r, e] : [t, null, null, e]));
  const PV = [0, 0, 0];
  // the left hand let off its hold, its fingers stretched, and set again
  const regrip = (A) => ({ dur: 1.9, pv: PV, gun: mv(A, [[0], [0.5, [-0.004, -0.008, 0.006], [0.05, -0.03, 0.05]], [1.1, [-0.002, -0.004, 0.004], [0.03, 0.02, -0.03]], [1.9, null, null, 's']], PV),
    L: [gr(0), { t: 0.35, grip: true, f: 'relax', at: [-0.004, -0.012, 0.01] }, { t: 0.72, grip: true, f: 'wide', at: [-0.012, -0.022, 0.016] }, { t: 1.1, grip: true, f: 'relax', at: [-0.002, -0.006, 0.0] }, gr(1.35)], hits: [[1.32, 'up', 0.4]], snd: [[0.2, 'sw', 0.09, 0.2], [1.3, 'grab', 0.08]] });
  // the shoulders let down: the gun sinks, its muzzle dips to one side, and comes up again
  const settle = (A) => ({ dur: 2.4, pv: PV, gun: mv(A, [[0], [0.9, [0.012, -0.026, 0.012], [0.16, -0.12, 0.1]], [1.4, [0.013, -0.028, 0.013], [0.17, -0.13, 0.11]], [2.4, null, null, 's']], PV), snd: [[0.15, 'sw', 0.09, 0.3], [1.5, 'sw', 0.07, 0.24]] });
  // the fingers of the trigger hand opened one after another and closed again
  const flex = (A) => ({ dur: 1.7, pv: PV, gun: mv(A, [[0], [0.5, [-0.012, 0.01, 0.006], [0.2, 0.05, -0.24]], [1.1, [-0.012, 0.012, 0.006], [0.22, 0.07, -0.26]], [1.7, null, null, 's']], PV), R: [gr(0), gr(0.45, eased()), gr(0.8, along()), gr(1.1, eased()), gr(1.5)], snd: [[0.2, 'sw', 0.08, 0.16]] });
  // the first finger laid along the frame, tapping it
  const tap = (A) => { const up = along(); up[0] = -0.24; const dn = along(); dn[0] = 0.06; return { dur: 1.6, pv: PV, gun: mv(A, [[0], [0.4, [-0.02, 0.014, 0.01], [-0.04, 0.07, 0.36]], [1.2, [-0.02, 0.015, 0.01], [-0.05, 0.08, 0.38]], [1.6, null, null, 's']], PV), R: [gr(0), gr(0.3, along()), gr(0.44, up), gr(0.52, dn, 'i'), gr(0.66, up), gr(0.74, dn, 'i'), gr(0.98, up), gr(1.06, dn, 'i'), gr(1.4)], snd: [[0.52, 'click', 0.05], [0.74, 'click', 0.05], [1.06, 'click', 0.05]] }; };
  // tipped over to glance at one side of it
  const glanceL = (A) => ({ dur: 2.1, pv: PV, gun: mv(A, [[0], [0.6, [-0.03, 0.018, 0.02], [0.3, 0.05, -0.4]], [1.2, [-0.031, 0.02, 0.021], [0.33, 0.07, -0.44]], [2.1, null, null, 's']], PV), snd: [[0.1, 'sw', 0.09, 0.2], [1.3, 'sw', 0.07, 0.18]] });
  const glanceR = (A) => ({ dur: 2.0, pv: PV, gun: mv(A, [[0], [0.55, [-0.03, 0.02, 0.018], [-0.14, 0.06, 0.52]], [1.15, [-0.031, 0.022, 0.019], [-0.16, 0.08, 0.56]], [2.0, null, null, 's']], PV), snd: [[0.1, 'sw', 0.09, 0.2], [1.25, 'sw', 0.07, 0.18]] });
  // dust brushed off its top with the finger tips (z: from, to)
  const dust = (z0, z1) => (A) => { const y0 = A.T(z0) + 0.004, y1 = A.T(z1) + 0.004, y = Math.max(y0, y1); if (y > 0.115) return glanceR(A); return { dur: 2.3, pv: PV, gun: mv(A, [[0], [0.55, [-0.02, 0.008, 0.012], [0.16, 0.02, 0.12]], [1.4, [-0.02, 0.008, 0.012], [0.18, 0.04, 0.14]], [2.3, null, null, 's']], PV),
    L: [gr(0), { t: 0.55, at: [0, y, z0], d: [0.8, -0.12, -0.55], n: [0.05, -1, 0.05], f: 'pat', arc: [-0.07, 0.07, 0.01] }, { t: 0.85, at: [0, y, z1], e: 'q' }, { t: 1.02, at: [-0.01, y + 0.02, z0] }, { t: 1.3, at: [0, y, z1] }, { t: 1.45, at: [-0.02, y + 0.03, z1], e: 'o' }, { t: 1.95, grip: true, arc: [-0.07, 0.05, 0] }], snd: [[0.6, 'sw', 0.12, 0.22], [1.05, 'sw', 0.12, 0.22]] }; };
  // the bottom of the magazine pressed up with the palm
  const seat = (A) => { const m = magOf(A); return { dur: 1.9, pv: PV, gun: mv(A, [[0], [0.5, [-0.015, 0.012, 0.012], [0.12, 0.06, -0.14]], [1.1, [-0.015, 0.014, 0.012], [0.12, 0.08, -0.16]], [1.9, null, null, 's']], PV),
    L: [gr(0), { t: 0.5, at: [0, m.lo[1] - 0.03, m.c[2]], d: [0.5, 0.2, -0.8], n: [0, 1, 0.1], f: 'pat', arc: OUT }, { t: 0.68, at: [0, m.lo[1] - 0.001, m.c[2]], e: 'q' }, { t: 0.95 }, { t: 1.1, at: [-0.01, m.lo[1] - 0.03, m.c[2]] }, { t: 1.55, grip: true, arc: [-0.03, -0.03, 0] }], parts: { mag: [[0.68, 0], [0.76, -0.0015], [0.95, -0.0015], [1.0, 0]] }, hits: [[0.72, 'up', 0.4]], snd: [[0.72, 'click', 0.07]] }; };
  // a heavy one shrugged higher
  const heave = (A) => ({ dur: 1.9, pv: PV, gun: mv(A, [[0], [0.42, [0.004, -0.02, 0.004], [0.02, -0.06, 0.03]], [0.78, [0.0, 0.024, 0.006], [0.01, 0.05, -0.04]], [1.2, [0.002, -0.004, 0], [0, -0.01, 0.01]], [1.9, null, null, 's']], PV), L: [gr(0), gr(0.4), { t: 0.7, grip: true, f: 'relax', at: [0, -0.008, 0.006] }, gr(0.95)], hits: [[1.0, 'dn', 0.8]], snd: [[0.4, 'sw', 0.12, 0.24], [0.98, 'grab', 0.09]] });
  // the wrist rolled with a light one in it
  const roll = (A) => ({ dur: 1.9, pv: PV, gun: mv(A, [[0], [0.4, [-0.012, 0.012, 0.008], [0.12, 0.14, -0.32]], [0.85, [-0.004, 0.016, 0.004], [-0.1, 0.1, 0.3]], [1.25, [-0.004, 0.004, 0.002], [0.03, 0.02, -0.06]], [1.9, null, null, 's']], PV), L: [gr(0), { t: 0.3, grip: true, f: 'relax', at: [-0.03, -0.04, 0.02] }, { t: 1.0, grip: true, f: 'relax', at: [-0.03, -0.045, 0.02] }, gr(1.45)], snd: [[0.12, 'sw', 0.1, 0.16], [0.6, 'sw', 0.08, 0.16]] });
  // the muzzle brought up and in, looked over from near
  const rear = (A) => ({ dur: 2.3, pv: PV, gun: mv(A, [[0], [0.65, [-0.02, 0.01, 0.03], [0.24, 0.26, -0.1]], [1.3, [-0.021, 0.012, 0.032], [0.27, 0.29, -0.13]], [2.3, null, null, 's']], PV), snd: [[0.12, 'sw', 0.1, 0.22], [1.45, 'sw', 0.07, 0.2]] });

  R.pistol = [roll, tap, glanceR, flex]; R.revolver = [tap, roll, glanceL, flex]; R.smg = [seat, glanceR, tap, regrip];
  R.nail = [glanceL, dust(0.02, -0.12), flex, regrip];
  R.rifle = [seat, glanceR, regrip, dust(0.02, -0.12), tap]; R.burst = [glanceL, seat, flex, regrip]; R.dmr = [dust(-0.04, -0.2), glanceR, settle, tap];
  R.sniper = [settle, regrip, glanceR, flex]; R.shotgun = [regrip, dust(0.02, -0.12), glanceL, settle]; R.autoshotgun = [heave, glanceL, regrip, tap];
  R.lmg = [heave, settle, regrip, glanceL]; R.minigun = [heave, settle, flex]; R.crossbow = [glanceL, regrip, rear, flex];
  R.rocket = [heave, settle, regrip]; R.gl = [heave, glanceL, regrip, flex]; R.flame = [settle, heave, glanceL];
  R.carbine = [seat, glanceL, regrip, heave];
  R.rail = [dust(0.06, -0.1), settle, regrip, glanceL]; R.harpoon = [rear, regrip, settle, flex]; R.tesla = [glanceR, rear, regrip, flex];
})();
