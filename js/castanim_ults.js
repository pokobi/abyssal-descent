'use strict';
// Which first-person motion each ultimate casts with (castanim.js). The same form as js/castanim_skills.js. An ultimate's effect is
// never held back (no release): its motion plays from the moment it goes off.
//
// An ultimate is the high point of a fight, so each has a move of its own (made here with G.CastAnim.move, every name begun with
// 'u_'): larger, heavier and longer than a skill's, the body and the view going with it more. Each is a thing a man does with his
// arms when he puts his strength into something - a rope hauled, a sledge swung, a fist driven into a palm, both palms slammed on the
// ground - not a sign or a pose. The moments are put to ultimates.js: where its effect comes at once (a ring run out from you, a wave
// risen before you) the blow lands within the first 0.1-0.2 s, the arm coming in from below the view so there is no wind-up to wait
// for; where it comes later (the meteors fall from 1.0 s, the bell tolls at 0, 0.9 and 1.8 s, the blades of 断罪 come down at 2.0 s)
// the wind-up is held and the blow lands at that moment.
//
// Where the hands are kept: low in the view (the wrist some 0.45-0.55 m out, below the eye), the open hand leaning away so it takes no
// more than a quarter of the view's height, clear of the aim. A hand raised high goes up past the view's top corner, its arm coming in
// from the edge; the hands come in from below the view and go back down out of it (or to the gun).
(function () {
  const CA = G.CastAnim; if (!CA || !CA.move) return;
  const RQ = [-0.4, 0.1, 0.5];
  // where the hands start from: down by the body, below the view
  const LOW = [0.2, -0.38, -0.27], LOWQ = [0.6, 0.05, -0.6];
  // a fist held up before the body with its back and knuckles to the eye (castanim.js CA.FIST_Q)
  const FQ = CA.FIST_Q || [1.3, 0.3, -0.2];
  // the turns of the hand used here (written for the right hand, the view's space)
  const Q = {
    // the palm out ahead, the fingers up and leaning away (a hand held up to stop something)
    stop: [0.88, 0.15, 0.12],
    // the palm turned in, the fingers up and leaning away (a palm that takes a blow, a prayer)
    edge: [0.64, 0, -1.57],
    // a fist with its knuckles to the middle, its palm down (its back to the eye)
    knuckInDn: [0.0, 1.37, -0.1],
    // a fist down by the hip, the knuckles ahead and down
    lowFist: [-0.29, 0, -0.74],
    // a fist round an upright handle (a rope, a lever): the thumb up, the forearm rising ahead
    hammer: [0.4, 0, -1.57],
    // the same with the forearm raised high
    hammerUp: [1.5, 0, -1.57],
    // the same with the forearm sloping down ahead (a haft swung down)
    hammerDn: [-0.29, 0, -1.57],
    // an arm raised up and out, the palm open to what is above and ahead
    praise: [1.35, -0.31, -0.54],
    // the palm down, the fingers ahead and out (spread over the ground)
    downOut: [-0.2, -0.37, -0.07],
    // the palm up, the fingers ahead
    palmUp: [0.29, -0.1, -3.13],
    // the palm ahead and a little down, the fingers up: reaching to take hold of something
    grab: [0.93, 0, 0],
    // a fist drawn back to the ribs, its palm up and in
    pullIn: [0.2, 0.29, -2.35],
  };
  const M = CA.move;
  // a key list made of the same places for both hands (main: the left one, off: the right), d: the second hand's lag
  const both = (fn, d) => ({ main: fn(0, 1), off: fn(d || 0, -1) });

  // 不屈の城塞: the left fist cocked and driven into the open right palm before the chest (a pledge, the blow taken and held), then
  // both fists pulled apart and down to the hips, the elbows out, the body set low and square behind them
  M('u_bastion', () => ({ dur: 1.4, hit: 0.13, both: true,
    main: [
      { t: 0, p: LOW, q: [0.3, 0.6, -0.9], f: 'fist' },
      { t: 0.07, p: [0.2, -0.13, -0.38], q: [0.0, 1.0, -0.1], e: 'o', el: [0.36, -0.2, -0.2] },
      { t: 0.13, p: [0.085, -0.185, -0.45], q: Q.knuckInDn, e: 'i', on: true },
      { t: 0.19, p: [0.082, -0.183, -0.449], e: 'b', s: 0.003 },
      { t: 0.45, p: [0.083, -0.183, -0.449], e: 'l', s: 0.0018 },
      { t: 0.68, p: [0.2, -0.165, -0.46], q: Q.lowFist, e: 'o' },
      { t: 1.05, p: [0.202, -0.167, -0.461], e: 'l', s: 0.0016 },
      { t: 1.4, p: 'rest', q: RQ, f: 'rest', e: 's' }],
    off: [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      { t: 0.09, p: [0.045, -0.215, -0.43], q: [0.17, 0.53, -1.65], f: 'relax', e: 'o' },
      { t: 0.13, p: [0.05, -0.213, -0.435], f: 'hold', e: 'i', on: true },
      { t: 0.18, p: [0.055, -0.212, -0.435], e: 'b', s: 0.002 },
      { t: 0.45, p: [0.052, -0.211, -0.435], e: 'l', s: 0.0015 },
      { t: 0.7, p: [0.2, -0.165, -0.46], q: Q.lowFist, f: 'fist', e: 'o' },
      { t: 1.05, p: [0.202, -0.167, -0.461], e: 'l', s: 0.0016 },
      { t: 1.4, p: 'rest', q: RQ, f: 'rest', e: 's' }],
    body: [{ t: 0 }, { t: 0.07, p: 0.006, f: -0.012, y: 0.01 }, { t: 0.15, d: 0.025, p: -0.02, f: 0.025, y: -0.006 }, { t: 0.45, d: 0.025, p: -0.018, f: 0.02 },
      { t: 0.72, d: 0.06, p: -0.012, s: 0.0008 }, { t: 1.05, d: 0.055, p: -0.01, s: 0.0006 }, { t: 1.4 }],
    jolt: [[0.13, 0.14], [0.7, 0.08]], snd: [[0, 'cl', 1.2], [0.05, 'sw', 0.22, 0.14], [0.13, 'cp', 1.3], [0.56, 'cl', 1.1], [0.62, 'sw', 0.16, 0.16]] }));

  // 流星群: both arms reached up and out past the top corners of the view, the head lifted after them, the hands closing on the sky
  // up there and holding it a beat, shaking with the strain - then hauled down hard to the hips with the whole weight of the body as
  // the first rock comes down
  M('u_meteor', () => {
    const k = (d) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      { t: 0.11 + d, p: [0.36, -0.04, -0.1], q: [0.2, 0, 0.3], f: 'splay', e: 'i', el: [0.4, -0.13, 0.07] },
      { t: 0.22 + d, p: [0.27, 0.125, -0.32], q: [-0.6, 0, -0.6], f: 'clawOpen', e: 'o' },
      { t: 0.38 + d, p: [0.272, 0.13, -0.318], e: 's', s: 0.001 },
      { t: 0.5 + d, p: [0.27, 0.128, -0.32], q: [0.3, 0, 0.5], f: 'fist', e: 'i', on: true },
      { t: 0.72, p: [0.272, 0.134, -0.318], e: 's', s: 0.003 },
      { t: 0.88, p: [0.26, 0.03, -0.4], q: FQ, e: 'i' },
      { t: 0.95, p: [0.2, -0.17, -0.45], q: Q.lowFist, e: 'l', on: true },
      { t: 1.02, p: [0.2, -0.175, -0.448], e: 'b', s: 0.003 },
      { t: 1.2, p: [0.202, -0.177, -0.447], e: 'l', s: 0.0015 },
      { t: 1.5, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.5, hit: 0.95, both: true, main: k(0), off: k(0.02),
      body: [{ t: 0 }, { t: 0.3, p: 0.075, d: -0.015 }, { t: 0.72, p: 0.085, d: -0.02, s: 0.0008 }, { t: 0.97, p: -0.09, d: 0.065, f: 0.04 },
        { t: 1.15, p: -0.07, d: 0.055, f: 0.03 }, { t: 1.5 }],
      jolt: [[0.5, 0.05], [0.95, 0.2]], snd: [[0, 'cl', 1], [0.05, 'sw', 0.2, 0.2], [0.48, 'cl', 1.4], [0.8, 'sw', 0.42, 0.22]] };
  });

  // 弔いの鐘: the left hand reaches up and takes the bell's rope above (the gun kept in the right) and hauls it down hard, once for each
  // toll (0, 0.9, 1.8 s); between the tolls the hand goes up with the rope as the bell swings back, the elbow out and the forearm coming
  // in from the edge of the view; let go after the last
  // (as many hauls as the bell tolls, as far apart: ultimates.js sets A.bellPlan as it goes off - 四度目の鐘 a 4th, 早鐘 half the gap; each
  // haul lands as its toll rings, the last one the hardest)
  M('u_bell', () => {
    const T = [0.3, 0.2, -0.26], B = [0.19, -0.12, -0.44], EL = [0.42, -0.02, -0.18];
    const nb = (dy) => [B[0], B[1] + dy, B[2]];
    const pl = (G.abilities && G.abilities.bellPlan) || { n: 3, gap: 0.9 }, n = Math.max(1, pl.n | 0), g = pl.gap || 0.9, s = Math.min(1, g / 0.9);
    const H = []; for (let i = 0; i < n; i++) H.push(Math.max(0.09, i * g));
    const last = H[n - 1], end = last + 0.65;
    const main = [{ t: 0, p: T, q: Q.hammerUp, f: 'fist', el: EL }];
    for (let i = 0; i < n - 1; i++) {
      const t0 = H[i], t1 = H[i + 1] - 0.24 * s;
      main.push({ t: t0, p: B, q: Q.hammer, e: 'i', on: true }, { t: t0 + 0.07 * s, p: nb(-0.008), e: 'b', s: 0.002 }, { t: t0 + 0.26 * s, p: nb(0.012), e: 's' },
        { t: t1, p: T, q: Q.hammerUp, e: 's', el: EL });
    }
    main.push({ t: last, p: B, q: Q.hammer, e: 'i', on: true }, { t: last + 0.08, p: nb(-0.01), e: 'b', s: 0.0025 }, { t: last + 0.28, p: nb(-0.006), f: 'relax', e: 'l', s: 0.0012 },
      { t: end, p: 'grip', f: 'grip', e: 's' });
    const body = [{ t: 0, p: 0.03, d: -0.01 }];
    for (let i = 0; i < n - 1; i++) body.push({ t: H[i] + 0.03 * s, p: -0.03, d: 0.025, f: 0.012 }, { t: H[i + 1] - 0.24 * s, p: 0.03, d: -0.01 });
    body.push({ t: last + 0.03, p: -0.035, d: 0.03, f: 0.014 }, { t: last + 0.3, d: 0.01 }, { t: end });
    const jolt = H.map((h, i) => [h, i === n - 1 ? 0.16 : 0.12]);
    const snd = [[0, 'cl', 1.2], [0.02, 'sw', 0.2, 0.1]];
    for (let i = 1; i < n; i++) snd.push([H[i] - 0.4 * s, 'cl', 0.8], [H[i] - 0.1 * s, 'sw', i === n - 1 ? 0.26 : 0.22, 0.12]);
    return { dur: end, hit: 0.09, both: false, main, body, jolt, snd };
  });

  // 神降ろし: both arms opened out low at the sides, the palms turned up to the light coming down as if into rain, the head raised to it;
  // then the hands drawn in before the chest, the fingers closing, and clenched into fists with the arms shaking - the strength taken in
  M('u_godfall', () => {
    const k = (d) => [
      { t: 0, p: [0.24, -0.34, -0.3], q: [-0.4, -0.3, 3.0], f: 'relax' },
      { t: 0.24 + d, p: [0.27, -0.13, -0.42], q: [-0.2, -0.46, 3.05], f: 'release', e: 'o' },
      { t: 0.32 + d, p: [0.272, -0.126, -0.42], e: 'b' },
      { t: 0.75, p: [0.285, -0.12, -0.44], q: [-0.1, -0.5, 3.0], e: 's', s: 0.001 },
      { t: 1.0 + d, p: [0.2, -0.14, -0.47], q: [-0.2, -0.3, 3.05], f: 'fist', e: 's' },
      { t: 1.2 + d, p: [0.165, -0.1, -0.42], q: FQ, f: 'fist', e: 'i' },
      { t: 1.26 + d, p: [0.165, -0.104, -0.418], e: 'b', s: 0.003 },
      { t: 1.45, p: [0.167, -0.106, -0.418], e: 'l', s: 0.002 },
      { t: 1.8, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.8, hit: 0.24, both: true, main: k(0), off: k(0.015),
      body: [{ t: 0 }, { t: 0.28, p: 0.09, d: -0.02 }, { t: 0.75, p: 0.1, d: -0.025 }, { t: 1.1, p: 0.0, d: 0.02, f: 0.015 }, { t: 1.24, d: 0.035, p: -0.025, s: 0.002 },
        { t: 1.45, d: 0.03, p: -0.02, s: 0.001 }, { t: 1.8 }],
      jolt: [[1.2, 0.12]], snd: [[0, 'cl', 1.1], [0.05, 'sw', 0.14, 0.25], [0.8, 'cl', 0.8], [1.15, 'cl', 1.4]] };
  });

  // 時止め: the left hand thrust out open at the world, the palm to it, as if to stop it (the gun kept in the right); held a beat, then
  // the fingers closed slowly into a fist, the wrist turning in as it shuts - and held there, still, as time stops
  M('u_timestop', () => ({ dur: 1.35, hit: 0.1, both: false,
    main: [
      { t: 0, p: [0.17, -0.34, -0.3], q: [0.9, 0.05, -0.5], f: 'relax' },
      { t: 0.1, p: [0.145, -0.16, -0.53], q: Q.stop, f: 'splay', e: 'o', on: true },
      { t: 0.17, p: [0.147, -0.162, -0.525], e: 'b', s: 0.001 },
      { t: 0.32, p: [0.147, -0.163, -0.523], f: 'clawOpen', e: 's' },
      { t: 0.42, p: [0.145, -0.17, -0.5], q: [0.5, 0.15, -0.35], f: 'fist', e: 'i' },
      { t: 0.49, p: [0.145, -0.172, -0.498], e: 'b', s: 0.0025 },
      { t: 1.0, p: [0.145, -0.173, -0.497], e: 'l', s: 0.0003 },
      { t: 1.35, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.1, f: 0.05, p: -0.01 }, { t: 0.34, f: 0.045, p: -0.008 }, { t: 0.44, f: 0.05, d: 0.012, p: -0.014 }, { t: 1.0, f: 0.045, d: 0.01, p: -0.012 }, { t: 1.35 }],
    jolt: [[0.1, 0.06], [0.42, 0.12]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.25, 0.14], [0.4, 'cl', 1.6]] }));

  // 鬼神化: both fists jerked up before the chest, the forearms upright and the elbows down and in, clenched so hard the arms shake (a man
  // roaring with every muscle set), the body hunched and shaking harder and harder; at last the fists flung down and out as the roar breaks
  M('u_berserk', () => {
    const k = (d) => [
      { t: 0, p: LOW, q: [0.3, 0.4, -0.9], f: 'fist' },
      { t: 0.12 + d, p: [0.17, -0.11, -0.41], q: FQ, e: 'o', el: [0.25, -0.36, -0.2] },
      { t: 0.18 + d, p: [0.168, -0.114, -0.408], e: 'b', s: 0.003 },
      { t: 0.5, p: [0.16, -0.12, -0.4], q: [1.25, 0.4, -0.25], e: 's', s: 0.004 },
      { t: 0.85, p: [0.155, -0.125, -0.395], e: 'l', s: 0.0065, el: [0.24, -0.37, -0.18] },
      { t: 1.0, p: [0.22, -0.2, -0.5], q: Q.lowFist, e: 'o' },
      { t: 1.4, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.4, hit: 0.12, both: true, main: k(0), off: k(0.005),
      body: [{ t: 0 }, { t: 0.12, d: 0.02, p: -0.01, f: 0.02 }, { t: 0.32, d: 0.06, p: -0.04, s: 0.002 }, { t: 0.85, d: 0.07, p: -0.05, s: 0.005 }, { t: 1.0, d: 0.02, p: -0.02, f: 0.05 }, { t: 1.4 }],
      jolt: [[0.12, 0.13], [1.0, 0.15]], snd: [[0, 'cl', 1.1], [0.12, 'cl', 1.4], [0.3, 'cl', 1.2], [0.95, 'sw', 0.3, 0.2]] };
  });

  // 重力崩壊: both hands reach out and take hold of the air before the chest as if of a cloth, side by side, the elbows out, and wring it
  // - the left rolled over and down, the right up and back - harder and harder, a last hard twist, then let go and drawn back apart
  M('u_blackhole', () => {
    const EL = [0.25, -0.2, -0.26];
    const k = (d, w) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      { t: 0.14 + d, p: [0.075, -0.15, -0.46], q: [-0.12, 0.64, 0.07], f: 'clawOpen', e: 'o', el: EL },
      { t: 0.26 + d, p: [0.073, -0.152, -0.458], f: 'fist', e: 's', el: EL },
      { t: 0.6, p: [0.07, -0.155, -0.455], q: w > 0 ? [-0.5, 0.58, 0.0] : [0.35, 0.58, 0.03], e: 's', s: 0.002, el: EL },
      { t: 0.7, p: [0.068, -0.158, -0.45], q: w > 0 ? [-0.79, 0.53, -0.07] : [0.54, 0.52, 0.0], e: 'i', el: EL },
      { t: 0.78, e: 'b', s: 0.004, el: EL },
      { t: 1.0, p: [0.17, -0.2, -0.42], q: [0.2, 0, -0.3], f: 'relax', e: 'o' },
      { t: 1.45, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return Object.assign(both(k, 0.012), { dur: 1.45, hit: 0.14, both: true,
      body: [{ t: 0 }, { t: 0.14, f: 0.03 }, { t: 0.62, f: 0.035, r: -0.02, d: 0.015, s: 0.002 }, { t: 0.72, f: 0.03, r: -0.025, d: 0.028, p: -0.02 }, { t: 1.0, f: -0.01, r: 0 }, { t: 1.45 }],
      jolt: [[0.7, 0.14]], snd: [[0, 'cl', 1], [0.06, 'sw', 0.2, 0.14], [0.35, 'cl', 1.2], [0.68, 'cl', 1.6], [0.95, 'sw', 0.22, 0.18]] });
  });

  // 天罰: the left hand brought up by the shoulder, flat, and chopped straight down at once (the gun kept in the right), the edge of the
  // hand leading, to point at the ground ahead as the storm strikes - the signal given; held there, then let down
  M('u_judgement', () => ({ dur: 1.25, hit: 0.1, both: false,
    main: [
      { t: 0, p: [0.17, -0.34, -0.3], q: [0.3, 0, -1.4], f: 'blade' },
      { t: 0.05, p: [0.23, -0.07, -0.45], q: [0.45, 0, -1.57], f: 'blade', e: 'o' },
      { t: 0.1, p: [0.12, -0.17, -0.55], q: [-0.34, 0, -1.57], e: 'i', on: true },
      { t: 0.16, p: [0.12, -0.176, -0.545], e: 'b', s: 0.002 },
      { t: 0.5, p: [0.121, -0.172, -0.547], e: 'l', s: 0.0012 },
      { t: 0.85, p: [0.14, -0.2, -0.5], q: [-0.2, 0, -1.4], f: 'relax', e: 's', s: 0.0006 },
      { t: 1.25, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.05, p: 0.02, d: -0.01 }, { t: 0.12, p: -0.045, d: 0.03, f: 0.04 }, { t: 0.5, p: -0.04, d: 0.028, f: 0.035 }, { t: 0.9, p: -0.015, d: 0.01, f: 0.01 }, { t: 1.25 }],
    jolt: [[0.1, 0.14]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.32, 0.12], [0.6, 'cl', 0.8]] }));

  // 鳳凰: the forearms crossed tight before the chest, fists clenched, the body hunched over them and shaking; then flung up and out
  // wide like wings, the hands thrown open, the body rising and the head going back
  M('u_phoenix', () => {
    const k = (d, z) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      { t: 0.18 + d, p: [-0.07, -0.16, z], q: [1.57, 0.67, 0.23], f: 'fist', e: 'o' },
      { t: 0.46, p: [-0.065, -0.17, z + 0.015], q: [1.6, 0.72, 0.2], e: 'l', s: 0.003 },
      { t: 0.56 + d, p: [0.2, -0.07, -0.44], q: [1.11, -0.34, 0.03], f: 'splay', e: 'i' },
      { t: 0.62 + d, p: [0.31, -0.06, -0.47], q: [0.79, -0.47, -0.04], e: 'o', on: true },
      { t: 0.7 + d, e: 'b' },
      { t: 1.1, p: [0.315, -0.075, -0.465], f: 'release', e: 'l', s: 0.001 },
      { t: 1.55, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.55, hit: 0.62, both: true, main: k(0, -0.4), off: k(0.01, -0.43),
      body: [{ t: 0 }, { t: 0.18, d: 0.03, p: -0.03 }, { t: 0.46, d: 0.045, p: -0.04, s: 0.002 }, { t: 0.64, d: -0.03, p: 0.07, f: -0.01 }, { t: 1.1, d: -0.02, p: 0.05 }, { t: 1.55 }],
      jolt: [[0.62, 0.13]], snd: [[0, 'cl', 1], [0.16, 'cl', 1.1], [0.5, 'sw', 0.35, 0.3]] };
  });

  // 全弾発射: the left hand leaves the fore-end, slides back along the left side of the gun's receiver, hooks its handle and racks it
  // hard back and home (the ultimate's own bolt sounds come at 0 and 0.15 s), slaps it, and goes back to the fore-end - every place set from the
  // gun in hand (castanim.js 'gun', found from each gun's own model). With no gun in that hand (a hand weapon, the gun lowered), a fist
  // raised and clenched hard instead
  M('u_armory', () => {
    // (the hand's turn on the side of the receiver: the palm to the gun, the fingers ahead and hooked round the handle; flat on it to slap)
    const QG = [0.1, 0, -1.28], QG2 = [-0.1, 0, -0.1];
    if (!CA.gunNow()) return { dur: 0.75, hit: 0.12, both: false,
      main: [
        { t: 0, p: [0.17, -0.34, -0.3], q: [0.9, 0.05, -0.5], f: 'relax' },
        { t: 0.12, p: [0.15, -0.14, -0.44], q: FQ, f: 'fist', e: 'o', on: true },
        { t: 0.2, p: [0.15, -0.13, -0.445], e: 'b', s: 0.003 },
        { t: 0.34, p: [0.152, -0.145, -0.44], e: 'q', s: 0.002 },
        { t: 0.75, p: 'grip', f: 'grip', e: 's' }],
      body: [{ t: 0 }, { t: 0.12, p: 0.02, d: -0.008, s: 0.0015 }, { t: 0.4, p: 0.012 }, { t: 0.75 }],
      jolt: [[0.12, 0.08]], snd: [[0, 'cl', 1.2], [0.1, 'sw', 0.18, 0.12]] };
    return { dur: 0.75, hit: 0.1, both: false,
      main: [
        { t: 0, p: 'grip', f: 'grip' },
        { t: 0.06, p: ['gun', 0.09, -0.07, -0.03], q: QG, f: 'relax', e: 'o', el: [0.22, -0.42, -0.1] },
        { t: 0.1, p: ['gun', 0.085, -0.075, 0.0], q: QG, f: 'hold', e: 'i', el: [0.22, -0.42, -0.1], on: true },
        { t: 0.145, p: ['gun', 0.09, -0.08, 0.025], f: 'hold', e: 'o' },
        { t: 0.19, p: ['gun', 0.085, -0.075, -0.005], f: 'relax', e: 'i' },
        { t: 0.25, p: ['gun', 0.02, 0.035, -0.08], q: QG2, f: 'flat', e: 'o' },
        { t: 0.3, p: ['gun', 0.01, 0.01, -0.075], e: 'i' },
        { t: 0.75, p: 'grip', f: 'grip', e: 's' }],
      body: [{ t: 0 }, { t: 0.06, f: 0.01, p: -0.012 }, { t: 0.145, f: -0.025, p: 0.012, d: 0.01 }, { t: 0.2, f: 0.02, p: -0.014, d: 0.012 }, { t: 0.3, d: 0.01 }, { t: 0.5, f: 0.006 }, { t: 0.75 }],
      jolt: [[0.145, 0.06], [0.19, 0.1], [0.3, 0.04]], snd: [[0, 'cl', 1.2], [0.3, 'cp', 0.8]] };
  });

  // 亡者の軍勢: down on one knee, both hands reached to the ground ahead and the fingers dug into it; turned over under the earth and
  // lifted, palms up, slowly and heavily up before the chest, shaking with the weight, and at the last flung open - the dead raised. The
  // body starts bowed low and rises with them
  M('u_legion', () => {
    const k = (d) => [
      { t: 0, p: [0.2, -0.38, -0.3], q: [0.3, 0, -0.3], f: 'relax' },
      { t: 0.2 + d, p: [0.14, -0.2, -0.5], q: [-0.29, 0, 0], f: 'claw', e: 'i', on: true },
      { t: 0.27 + d, p: [0.141, -0.205, -0.498], e: 'b', s: 0.002 },
      { t: 0.5, p: [0.14, -0.205, -0.495], q: [0.0, 0, -1.8], f: 'hold', e: 's', s: 0.002 },
      { t: 1.0 + d, p: [0.16, -0.1, -0.46], q: Q.palmUp, e: 's', s: 0.004 },
      { t: 1.12 + d, p: [0.165, -0.08, -0.46], q: [0.5, -0.1, -3.1], f: 'splay', e: 'o' },
      { t: 1.25, p: [0.166, -0.078, -0.46], e: 'l' },
      { t: 1.6, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.6, hit: 0.2, both: true, main: k(0), off: k(0.03),
      body: [{ t: 0, d: 0.07, p: -0.08 }, { t: 0.2, d: 0.085, p: -0.09 }, { t: 0.5, d: 0.07, p: -0.06, s: 0.0015 }, { t: 1.0, d: -0.01, p: 0.03, s: 0.0025 }, { t: 1.15, d: -0.015, p: 0.035 }, { t: 1.6 }],
      jolt: [[0.2, 0.08], [1.12, 0.1]], snd: [[0, 'cl', 1], [0.18, 'th', 0.25], [0.6, 'cl', 1.1], [1.08, 'sw', 0.22, 0.2]] };
  });

  // 大津波: crouched low, both hands scooped up from beside the knees and driven out together, palms ahead and the arms near straight, as
  // the wave rises before you (0.18 s); held pushing it out, the whole body lunging after, then let down
  M('u_tsunami', () => {
    const k = (d) => [
      { t: 0, p: [0.24, -0.44, -0.28], q: [-1.01, 0, -3.14], f: 'flat' },
      { t: 0.08 + d, p: [0.2, -0.27, -0.42], q: [0.1, 0, -3.14], e: 'o' },
      { t: 0.18 + d, p: [0.15, -0.12, -0.56], q: Q.grab, f: 'splay', e: 'o', on: true },
      { t: 0.26 + d, p: [0.152, -0.122, -0.555], e: 'b', s: 0.002 },
      { t: 0.5, p: [0.155, -0.115, -0.57], e: 's', s: 0.002 },
      { t: 0.78, p: [0.18, -0.2, -0.5], q: [0.6, 0, -0.4], f: 'relax', e: 's' },
      { t: 1.1, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.1, hit: 0.18, both: true, main: k(0), off: k(0.015),
      body: [{ t: 0, d: 0.06, p: -0.035 }, { t: 0.08, d: 0.055, p: -0.02 }, { t: 0.2, d: 0.0, f: 0.075, p: 0.015 }, { t: 0.5, f: 0.085, p: 0.01 }, { t: 0.78, f: 0.03 }, { t: 1.1 }],
      jolt: [[0.18, 0.16]], snd: [[0, 'cl', 1.1], [0.04, 'sw', 0.42, 0.3], [0.5, 'cl', 0.8]] };
  });

  // 絶対零度: both hands up by the head, brought down flat on the ground ahead with all the weight of the body (the view drops to it),
  // the wrists bent back under it, and held pressed there, shaking, while the frost runs out
  M('u_cryo', () => {
    const k = (d) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      { t: 0.05 + d, p: [0.2, -0.07, -0.4], q: [0.1, 0, 0.1], f: 'splay', e: 'o' },
      { t: 0.12 + d, p: [0.14, -0.19, -0.5], q: [-0.2, 0.05, 0.05], f: 'press', e: 'i', on: true },
      { t: 0.18 + d, p: [0.14, -0.186, -0.498], e: 'b', s: 0.004 },
      { t: 0.4, p: [0.14, -0.188, -0.5], e: 's', s: 0.002 },
      { t: 0.85, p: [0.14, -0.189, -0.5], e: 'l', s: 0.002 },
      { t: 1.2, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.2, hit: 0.12, both: true, main: k(0), off: k(0.008),
      body: [{ t: 0 }, { t: 0.05, p: 0.02, d: -0.015 }, { t: 0.14, d: 0.12, p: -0.13, f: 0.035 }, { t: 0.4, d: 0.1, p: -0.11, f: 0.03 }, { t: 0.85, d: 0.095, p: -0.1, f: 0.028, s: 0.0012 }, { t: 1.2 }],
      jolt: [[0.12, 0.26]], snd: [[0, 'cl', 1.1], [0.03, 'sw', 0.3, 0.12], [0.12, 'th', 0.55], [0.5, 'cl', 1]] };
  });

  // 煉獄: the right fist held low before the body as a flint, the left struck down hard across its knuckles - twice, a spark each time -
  // then both hands flung open down and out to the sides, the fire cast round you on the ground
  M('u_inferno', () => {
    const QS = [0.0, 0.29, -0.45], OUT = [0.26, -0.17, -0.48];
    return { dur: 1.35, hit: 0.15, both: true,
      main: [
        { t: 0, p: LOW, q: LOWQ, f: 'fist' },
        { t: 0.08, p: [0.07, -0.06, -0.42], q: QS, e: 'o' },
        { t: 0.15, p: [0.025, -0.165, -0.45], e: 'i' },
        { t: 0.2, p: [0.03, -0.175, -0.452], e: 'o' },
        { t: 0.27, p: [0.075, -0.06, -0.42], e: 'q' },
        { t: 0.34, p: [0.025, -0.165, -0.45], e: 'i' },
        { t: 0.4, p: [0.03, -0.175, -0.452], e: 'o', s: 0.002 },
        { t: 0.54, p: OUT, q: Q.downOut, f: 'splay', e: 'o' },
        { t: 1.0, p: [0.27, -0.18, -0.475], f: 'release', e: 'l', s: 0.0012 },
        { t: 1.35, p: 'rest', q: RQ, f: 'rest', e: 's' }],
      off: [
        { t: 0, p: LOW, q: LOWQ, f: 'fist' },
        { t: 0.08, p: [-0.04, -0.155, -0.41], q: QS, e: 'o' },
        { t: 0.16, p: [-0.042, -0.163, -0.41], e: 'b', s: 0.002 },
        { t: 0.34, p: [-0.04, -0.156, -0.41], e: 's' },
        { t: 0.37, p: [-0.042, -0.164, -0.41], e: 'b', s: 0.002 },
        { t: 0.56, p: OUT, q: Q.downOut, f: 'splay', e: 'o' },
        { t: 1.0, p: [0.27, -0.18, -0.475], f: 'release', e: 'l', s: 0.0012 },
        { t: 1.35, p: 'rest', q: RQ, f: 'rest', e: 's' }],
      body: [{ t: 0 }, { t: 0.15, d: 0.02, p: -0.02 }, { t: 0.34, d: 0.03, p: -0.028 }, { t: 0.56, d: 0.05, p: -0.05, f: 0.02 }, { t: 1.0, d: 0.04, p: -0.04 }, { t: 1.35 }],
      jolt: [[0.15, 0.06], [0.34, 0.07], [0.54, 0.14]], snd: [[0, 'cl', 1], [0.15, 'cp', 0.9], [0.34, 'cp', 1], [0.45, 'sw', 0.35, 0.25]] };
  });

  // 闇討ち: the left hand held out flat, palm down, and pressed down twice - the signal to get down and keep low (the gun kept in the
  // right) - as the body sinks into a crouch
  M('u_shadow', () => ({ dur: 1.05, hit: 0.1, both: false,
    main: [
      { t: 0, p: [0.17, -0.34, -0.3], q: [0.6, 0.05, -0.5], f: 'relax' },
      { t: 0.1, p: [0.17, -0.15, -0.48], q: [0.15, 0, 0.1], f: 'flat', e: 'o', on: true },
      { t: 0.2, p: [0.17, -0.19, -0.47], q: [-0.05, 0, 0.1], e: 'o' },
      { t: 0.3, p: [0.17, -0.165, -0.48], q: [0.12, 0, 0.1], e: 's' },
      { t: 0.42, p: [0.17, -0.21, -0.46], q: [-0.08, 0, 0.1], e: 'o' },
      { t: 0.7, p: [0.18, -0.25, -0.44], f: 'relax', e: 's' },
      { t: 1.05, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.1, d: 0.01, p: -0.01 }, { t: 0.22, d: 0.03, p: -0.015 }, { t: 0.45, d: 0.06, p: -0.02 }, { t: 0.75, d: 0.06, p: -0.015 }, { t: 1.05 }],
    snd: [[0, 'cl', 0.8], [0.03, 'sw', 0.1, 0.12], [0.36, 'sw', 0.08, 0.14]] }));

  // 衛星砲: the left arm thrust out and the first finger levelled at the point the beam is to burn, beside the aim, not over it (the gun
  // kept in the right), and held there, following it, steady and a little shaking, as the beam comes down
  M('u_orbital', () => ({ dur: 1.55, hit: 0.12, both: false,
    main: [
      { t: 0, p: [0.17, -0.34, -0.3], q: [0.6, 0.05, -0.6], f: 'fist' },
      { t: 0.07, p: [0.15, -0.2, -0.4], q: [0.3, 0.1, -0.65], f: 'point', e: 'o' },
      { t: 0.12, p: [0.1, -0.11, -0.53], q: [0.12, 0.06, -0.65], e: 'i', on: true },
      { t: 0.18, p: [0.101, -0.112, -0.527], e: 'b', s: 0.0012 },
      { t: 0.7, p: [0.095, -0.11, -0.53], q: [0.14, 0.1, -0.65], e: 's', s: 0.001 },
      { t: 1.2, p: [0.103, -0.112, -0.528], q: [0.11, 0.04, -0.65], e: 's', s: 0.001 },
      { t: 1.55, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.13, f: 0.04, p: -0.015, y: 0.01 }, { t: 0.7, f: 0.035, p: -0.012, y: 0.004 }, { t: 1.2, f: 0.035, p: -0.012 }, { t: 1.55 }],
    jolt: [[0.12, 0.07]], snd: [[0, 'cl', 0.9], [0.04, 'sw', 0.2, 0.1]] }));

  // 結界: the palms pressed together before the chest, the head bowed over them; then the hands parted, turned palm down and spread out
  // low over the ground, laying the sanctuary under you
  M('u_sanctuary', () => {
    const k = (d) => [
      { t: 0, p: LOW, q: [0.9, 0.1, -1.2], f: 'relax' },
      { t: 0.14 + d, p: [0.028, -0.195, -0.52], q: [0.75, 0, -1.57], f: 'pray', e: 'o' },
      { t: 0.2 + d, p: [0.028, -0.193, -0.522], e: 'b' },
      { t: 0.55, p: [0.028, -0.19, -0.525], e: 'l', s: 0.0006 },
      { t: 0.75 + d, p: [0.1, -0.17, -0.5], q: [-0.1, -0.2, -0.4], f: 'flat', e: 's' },
      { t: 1.0 + d, p: [0.22, -0.175, -0.5], q: Q.downOut, f: 'splay', e: 's' },
      { t: 1.2, p: [0.25, -0.18, -0.49], e: 'l', s: 0.0006 },
      { t: 1.55, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.55, hit: 0.14, both: true, main: k(0), off: k(0.006),
      body: [{ t: 0 }, { t: 0.14, d: 0.015, p: -0.03 }, { t: 0.55, d: 0.02, p: -0.045 }, { t: 0.88, d: 0.045, p: -0.075 }, { t: 1.2, d: 0.045, p: -0.075 }, { t: 1.55 }],
      jolt: [[0.88, 0.05]], snd: [[0, 'cl', 1], [0.14, 'cp', 0.6], [0.65, 'sw', 0.15, 0.3]] };
  });

  // 血の雨: the hands reach out by turns, open, close on something ahead and tear it back to the ribs, one and then the other - twice
  // each - drawing the blood in; and are clenched together before the chest at the end, shaking
  M('u_bloodstorm', () => {
    const OUT = [0.14, -0.12, -0.53], IN = [0.18, -0.27, -0.4], FIN = [0.13, -0.125, -0.45];
    const k = (d) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      ...(d > 0 ? [{ t: 0.15, p: [0.2, -0.28, -0.38], f: 'relax', e: 'o' }] : []),
      { t: 0.15 + d, p: OUT, q: Q.grab, f: 'clawOpen', e: 'o' },
      { t: 0.22 + d, p: [0.14, -0.125, -0.525], f: 'fist', e: 'i' },
      { t: 0.34 + d, p: IN, q: Q.pullIn, e: 'o' },
      { t: 0.52 + d, p: OUT, q: Q.grab, f: 'clawOpen', e: 'o' },
      { t: 0.59 + d, p: [0.14, -0.125, -0.525], f: 'fist', e: 'i' },
      { t: 0.71 + d, p: IN, q: Q.pullIn, e: 'o' },
      { t: 0.9 + d * 0.4, p: FIN, q: FQ, e: 'o' },
      { t: 0.97 + d * 0.4, p: [0.13, -0.127, -0.448], e: 'b', s: 0.004 },
      { t: 1.1, p: [0.132, -0.129, -0.448], e: 'l', s: 0.003 },
      { t: 1.35, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.35, hit: 0.15, both: true, main: k(0), off: k(0.18),
      body: [{ t: 0 }, { t: 0.15, f: 0.03, y: -0.015 }, { t: 0.34, f: -0.01, y: 0.015 }, { t: 0.52, f: 0.03, y: -0.015 }, { t: 0.72, f: -0.01, y: 0.015 },
        { t: 0.95, f: -0.02, d: 0.03, p: -0.02, s: 0.002 }, { t: 1.1, d: 0.03, p: -0.015, s: 0.003 }, { t: 1.35 }],
      jolt: [[0.34, 0.06], [0.52, 0.06], [0.71, 0.06], [0.95, 0.12]],
      snd: [[0, 'cl', 1], [0.1, 'sw', 0.2, 0.12], [0.22, 'cl', 1], [0.4, 'cl', 1], [0.59, 'cl', 1.2], [0.77, 'cl', 1.2], [0.92, 'cl', 1.5]] };
  });

  // 過充電: the palms pressed together before the chest and rubbed hard and fast, back and forth, faster and harder as the charge
  // builds; then snapped apart and flung down and out, the fingers spread - the charge let go
  M('u_overcharge', () => {
    const B = [0.03, -0.175, -0.5], RUB = [[0.12, 0], [0.18, -0.03], [0.24, 0.022], [0.29, -0.03], [0.34, 0.022], [0.39, -0.032], [0.44, 0.024], [0.49, -0.032], [0.55, 0]];
    const k = (d, w) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      ...RUB.map(([t, dz], i) => ({ t: t + (i ? 0 : d), p: [B[0], B[1], B[2] + dz * w], q: Q.edge, f: 'pray', e: i ? 'q' : 'o', s: 0.0006 + i * 0.0003 })),
      { t: 0.63 + d, p: [0.27, -0.19, -0.49], q: [-0.24, -0.45, -0.16], f: 'splay', e: 'o' },
      { t: 0.7 + d, e: 'b' },
      { t: 0.95, p: [0.28, -0.2, -0.48], f: 'relax', e: 's', s: 0.0015 },
      { t: 1.25, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return Object.assign(both(k, 0.008), { dur: 1.25, hit: 0.12, both: true,
      body: [{ t: 0 }, { t: 0.12, d: 0.01 }, { t: 0.55, d: 0.03, p: -0.02, s: 0.003 }, { t: 0.65, d: -0.01, p: 0.02, f: 0.025 }, { t: 0.95, f: 0.01 }, { t: 1.25 }],
      jolt: [[0.63, 0.16]], snd: [[0, 'cl', 1], [0.12, 'cp', 0.7], [0.2, 'cl', 0.6], [0.32, 'cl', 0.7], [0.44, 'cl', 0.8], [0.58, 'sw', 0.3, 0.2]] });
  });

  // 巨人化: both fists swung up by the head and hammered down, little-finger side first, into the ground ahead (the view thrown down with them),
  // held there; then the body rises, the fists drawn up before the chest, clenched and shaking with the new strength
  M('u_titan', () => {
    const k = (d) => [
      { t: 0, p: [0.32, 0.06, -0.1], q: Q.hammerUp, f: 'fist' },
      { t: 0.08 + d, p: [0.33, 0.12, -0.12], q: [1.2, 0, -1.57], e: 'o' },
      { t: 0.16 + d, p: [0.14, -0.18, -0.48], q: Q.hammerDn, e: 'i', on: true },
      { t: 0.22 + d, p: [0.14, -0.176, -0.478], e: 'b', s: 0.004 },
      { t: 0.45, p: [0.14, -0.178, -0.48], e: 'l', s: 0.0025 },
      { t: 0.8 + d, p: [0.165, -0.11, -0.41], q: FQ, e: 's' },
      { t: 1.1, p: [0.167, -0.112, -0.408], e: 'l', s: 0.0035 },
      { t: 1.45, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.45, hit: 0.16, both: true, main: k(0), off: k(0.006),
      body: [{ t: 0 }, { t: 0.08, p: 0.03, d: -0.02 }, { t: 0.18, d: 0.13, p: -0.14, f: 0.04 }, { t: 0.45, d: 0.11, p: -0.12, f: 0.03 }, { t: 0.8, d: -0.02, p: 0.04 }, { t: 1.1, d: -0.02, p: 0.035, s: 0.002 }, { t: 1.45 }],
      jolt: [[0.16, 0.3], [0.8, 0.08]], snd: [[0, 'cl', 1.2], [0.05, 'sw', 0.3, 0.12], [0.16, 'th', 0.6], [0.7, 'cl', 1.3]] };
  });

  // 剣舞: each flat hand, palm down, swept hard across before the body from the other side out past its own - a backhand clearing
  // stroke, the left and then the right - and both arms laid out wide and low to the sides as the blades go round
  M('u_bladestorm', () => {
    const k = (d) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      { t: Math.max(0.01, d * 0.6), p: [0.12, -0.3, -0.32], q: [0.3, 0.3, 0], f: 'blade', e: 's' },
      { t: d + 0.05, p: [-0.05, -0.14, -0.43], q: [0, 0.54, -0.1], f: 'blade', e: 'i' },
      { t: d + 0.11, p: [0.12, -0.12, -0.48], q: [0, 0, 0], e: 'l', on: true },
      { t: d + 0.19, p: [0.34, -0.12, -0.36], q: [0, -0.54, 0.1], e: 'o' },
      { t: 0.62, p: [0.31, -0.15, -0.4], q: Q.downOut, f: 'flat', e: 's' },
      { t: 0.95, p: [0.32, -0.155, -0.395], e: 'l', s: 0.001 },
      { t: 1.25, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.25, hit: 0.11, both: true, main: k(0), off: k(0.2),
      body: [{ t: 0 }, { t: 0.13, y: -0.04, r: -0.02, f: 0.015 }, { t: 0.33, y: 0.04, r: 0.02, f: 0.015 }, { t: 0.62, f: 0.02, d: 0.015 }, { t: 0.95, d: 0.012 }, { t: 1.25 }],
      jolt: [[0.11, 0.08], [0.31, 0.08]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.3, 0.16], [0.23, 'sw', 0.32, 0.16], [0.55, 'cl', 0.9]] };
  });

  // 断罪: the left hand raised to the shoulder and closed round a lever there (the gun kept in the right), held while the sigils burn under
  // the foes, the arm shaking more and more with the strain, drawn up a last hair - and yanked down hard as the blades of light come
  // down (2.0 s), the body dropping with it
  const EXEC = () => ({ dur: 2.5, hit: 2.0, both: false,
    main: [
      { t: 0, p: [0.17, -0.34, -0.3], q: [0.6, 0.05, -0.6], f: 'relax' },
      { t: 0.22, p: [0.2, -0.06, -0.48], q: Q.hammer, f: 'clawOpen', e: 'o' },
      { t: 0.5, p: [0.2, -0.065, -0.48], f: 'fist', e: 's' },
      { t: 1.0, p: [0.201, -0.06, -0.478], e: 'l', s: 0.0012 },
      { t: 1.82, p: [0.2, -0.04, -0.47], e: 's', s: 0.0028 },
      { t: 2.0, p: [0.19, -0.2, -0.45], q: [0.0, 0, -1.57], e: 'i' },
      { t: 2.07, p: [0.19, -0.205, -0.448], e: 'b', s: 0.003 },
      { t: 2.2, e: 'l' },
      { t: 2.5, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.22, p: 0.02, d: -0.008 }, { t: 1.0, p: 0.025, d: -0.01, s: 0.0005 }, { t: 1.84, p: 0.035, d: -0.015, s: 0.0012 }, { t: 2.03, p: -0.06, d: 0.045, f: 0.03 }, { t: 2.2, p: -0.05, d: 0.035, f: 0.02 }, { t: 2.5 }],
    jolt: [[2.0, 0.18]], snd: [[0, 'cl', 1], [0.05, 'sw', 0.15, 0.16], [0.48, 'cl', 1.2], [1.9, 'sw', 0.38, 0.14]] });
  // (即決, its upgrade: the blades come down at 1.0 s - the hold on the lever before the yank half as long, the rest as it was)
  M('u_execution', () => {
    const mv = EXEC(), q = G.abilities && G.abilities.skm && G.abilities.skm('ult_execution').x_quick;
    if (!q) return mv;
    const H = mv.hit, k = 0.5, tm = (t) => (t <= H ? t * k : t - H * (1 - k));
    const fk = (a) => a.map((o) => Object.assign({}, o, { t: tm(o.t) }));
    return Object.assign(mv, { dur: tm(mv.dur), hit: tm(H), main: fk(mv.main), body: fk(mv.body), jolt: mv.jolt.map((j) => [tm(j[0])].concat(j.slice(1))), snd: mv.snd.map((j) => [tm(j[0])].concat(j.slice(1))) });
  });
  // 二度目の裁き (断罪's upgrade, ultimates.js): the left hand off the gun again, up to the lever, closed on it, a short strain - and
  // yanked down once more as the second blades come down (0.7 s), the body dropping with it
  M('u_execution_again', () => ({ dur: 1.25, hit: 0.7, both: false,
    main: [
      { t: 0, p: [0.17, -0.34, -0.3], q: [0.6, 0.05, -0.6], f: 'relax' },
      { t: 0.2, p: [0.2, -0.06, -0.48], q: Q.hammer, f: 'clawOpen', e: 'o' },
      { t: 0.34, p: [0.2, -0.065, -0.48], f: 'fist', e: 's' },
      { t: 0.6, p: [0.2, -0.045, -0.472], e: 's', s: 0.0028 },
      { t: 0.7, p: [0.19, -0.2, -0.45], q: [0.0, 0, -1.57], e: 'i' },
      { t: 0.77, p: [0.19, -0.205, -0.448], e: 'b', s: 0.003 },
      { t: 0.9, e: 'l' },
      { t: 1.25, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.2, p: 0.02, d: -0.008 }, { t: 0.6, p: 0.035, d: -0.015, s: 0.0012 }, { t: 0.73, p: -0.065, d: 0.05, f: 0.032 }, { t: 0.9, p: -0.05, d: 0.035, f: 0.02 }, { t: 1.25 }],
    jolt: [[0.7, 0.2]], snd: [[0, 'cl', 1], [0.32, 'cl', 1.2], [0.6, 'sw', 0.38, 0.14]] }));

  // ================================================ 支援砲撃・突破・標的指定 (ultimates.js, the block at its end)
  // 支援砲撃: a road flare in the right fist (the gun lowered), its head out above the thumb. Taken up from below and held upright before
  // the chest; the left hand comes over, takes the pull ring on its cap and yanks it off up and away (the flare struck: it flares and
  // spits), and drops out of the view with the cap. Then held out at the right, low, burning (as long as it is held: ultimates.js plays
  // the hold again while it is). Fire: the hand drawn back up by the ear, held there while the button is held, and the flare bowled
  // overhand, let go before the face, the arm following through down across the body; the sights' button: swung down and back and
  // rolled underhand. Put away by its key: the hand lowered out of the view with it
  let flare = null, flareCap = null;
  // (the flare along the fist's grip: its +y (the head) to the thumb's side, -x of the hand; its middle a little toward the thumb)
  const FLARE_AT = [-0.025, -0.038, -0.064];
  function flareProp() {
    if (flare) return flare;
    if (!G.vfx || !G.vfx.flareModel) return null;
    flare = G.vfx.flareModel({ glow: 0.075 });
    flare.rotation.set(0, 0, Math.PI / 2); flare.position.set(FLARE_AT[0], FLARE_AT[1], FLARE_AT[2]);
    return flare;
  }
  CA.flareProp = flareProp;
  // the cap with its cord and ring, in the left fist once it is pulled off (taken out again as the hand goes, or as anything else plays)
  function capProp() {
    if (flareCap) return flareCap;
    const f = flareProp(); if (!f) return null;
    flareCap = f.userData.cap.clone(); flareCap.visible = true;
    flareCap.rotation.set(0, 0, Math.PI / 2 + 0.3); flareCap.position.set(0.1, -0.04, -0.075);
    return flareCap;
  }
  CA.flareCapOff = () => { if (flareCap && flareCap.parent) flareCap.parent.remove(flareCap); };
  // the hold: low at the right, the flare upright and leaning away, the arm at ease (and the drift of a held hand)
  const FH = [0.165, -0.205, -0.43], FHQ = [0.22, 0.12, -1.42];
  const FLARE_LIT = 0.42, TEL = [0.16, -0.46, -0.26];   // (TEL: the left elbow kept low while it takes the cap, the sleeve under the view)
  M('u_flare_take', () => ({ dur: 0.8, hit: FLARE_LIT, both: true, prop: flareProp,
    main: [
      { t: 0, p: [0.2, -0.4, -0.26], q: [0.1, 0.1, -1.5], f: 'hold' },
      { t: 0.17, p: [0.11, -0.2, -0.42], q: [0.3, 0.05, -1.55], e: 'o', el: [0.28, -0.42, -0.2] },
      { t: 0.3, p: [0.112, -0.198, -0.418], e: 's' },
      { t: FLARE_LIT, p: [0.118, -0.21, -0.415], q: [0.26, 0.08, -1.5], e: 'b', s: 0.0015 },
      { t: 0.56, p: [0.13, -0.205, -0.425], e: 's' },
      { t: 0.8, p: FH, q: FHQ, e: 's' }],
    // (the left: written for the right hand, as ever - across to the right is -x here)
    off: [
      { t: 0, p: [0.2, -0.42, -0.25], q: LOWQ, f: 'relax' },
      { t: 0.14, p: [0.12, -0.24, -0.38], q: [0.6, 0, 0.6], f: 'relax', e: 'o' },
      { t: 0.27, p: [-0.06, -0.12, -0.44], q: [0.3, -0.2, 0.9], f: 'clawOpen', e: 'i', el: TEL },
      { t: 0.34, p: [-0.07, -0.115, -0.435], f: 'fist', e: 's', on: true, el: TEL },
      { t: FLARE_LIT, p: [-0.068, -0.112, -0.437], e: 's', el: TEL },
      { t: 0.5, p: [-0.01, -0.085, -0.43], q: [0.5, -0.1, 0.9], e: 'o', el: TEL },
      { t: 0.62, p: [0.1, -0.24, -0.37], q: [0.6, 0, 0.6], f: 'relax', e: 's' },
      { t: 0.8, p: [0.22, -0.4, -0.26], q: LOWQ, f: 'relax', e: 'i' }],
    body: [{ t: 0 }, { t: 0.17, p: -0.012, d: 0.006 }, { t: FLARE_LIT, p: -0.016, d: 0.008, s: 0.0012 }, { t: 0.5, p: -0.008, y: 0.006 }, { t: 0.8 }],
    jolt: [[FLARE_LIT, 0.05]], snd: [[0, 'cl', 1], [0.25, 'cl', 0.8], [0.44, 'sw', 0.18, 0.12]],
    tick: (c, t, rig) => {
      const f = c.prop; if (f && t >= FLARE_LIT && !f.userData.lit) f.userData.light(true);
      const cp = capProp(); if (!cp) return;
      if (t >= FLARE_LIT && t < 0.74) { if (cp.parent !== rig.L.hand) rig.L.hand.add(cp); }
      else if (cp.parent) cp.parent.remove(cp);
    } }));
  M('u_flare_hold', () => {
    const ks = [{ t: 0, p: FH, q: FHQ, f: 'hold' }, { t: 0.22, p: FH, q: FHQ, e: 's' }];
    for (let i = 1; i <= 18; i++) ks.push({ t: 0.22 + i * 1.6, p: [FH[0] + (i % 2 ? 0.004 : -0.002), FH[1] + (i % 2 ? -0.005 : 0.003), FH[2]], q: [FHQ[0] + (i % 2 ? 0.04 : -0.02), FHQ[1], FHQ[2]], e: 's' });
    return { dur: 0.22 + 18 * 1.6, hit: 0, both: false, prop: flareProp, main: ks, body: [{ t: 0 }, { t: 30 }] };
  });
  // drawn back: up by the ear for the overhand throw, the flare over the shoulder; held there, a little shaking, while the button is
  const WU = [0.17, -0.04, -0.33], WUQ = [0.8, -0.15, -1.35], WUE = [0.36, -0.2, -0.06];
  M('u_flare_wind', () => ({ dur: 30, hit: 0.16, both: false, prop: flareProp,
    main: [
      { t: 0, p: FH, q: FHQ, f: 'hold' },
      { t: 0.16, p: WU, q: WUQ, e: 'o', el: WUE },
      { t: 0.5, p: [WU[0], WU[1] - 0.004, WU[2]], e: 's', s: 0.0012, el: WUE },
      { t: 30, p: [WU[0], WU[1] - 0.006, WU[2]], e: 'l', s: 0.0015, el: WUE }],
    body: [{ t: 0 }, { t: 0.16, p: 0.02, y: -0.025, r: -0.012, f: -0.012 }, { t: 30, p: 0.02, y: -0.025, r: -0.012, f: -0.012 }],
    snd: [[0, 'cl', 0.9]] }));
  // swung down and back past the hip for the underhand roll
  const WD = [0.18, -0.27, -0.32], WDQ = [-0.7, 0.1, -1.45];
  M('u_flare_windU', () => ({ dur: 30, hit: 0.16, both: false, prop: flareProp,
    main: [
      { t: 0, p: FH, q: FHQ, f: 'hold' },
      { t: 0.16, p: WD, q: WDQ, e: 'o' },
      { t: 30, p: [WD[0], WD[1] - 0.004, WD[2]], e: 'l', s: 0.001 }],
    body: [{ t: 0 }, { t: 0.16, d: 0.02, p: -0.02, y: -0.012 }, { t: 30, d: 0.02, p: -0.02, y: -0.012 }],
    snd: [[0, 'cl', 0.8]] }));
  // let go: the flare leaves the fist at rel (drawn from there: castanim.js visFrom) and the hand goes on through and down
  const flareGone = (c, t) => { if (c.prop) c.prop.visible = t < c.rel; };
  M('u_flare_throw', () => {
    const r = 0.085;
    return { dur: 0.55, rel: r, hit: r, release: true, relP: [0.13, -0.07, -0.56], prop: flareProp, tick: flareGone,
      main: [
        { t: 0, p: WU, q: WUQ, f: 'hold' },
        { t: 0.045, p: [0.17, -0.05, -0.4], q: [0.25, -0.1, -1.4], e: 'i', el: WUE },
        { t: r, p: 'hand', q: [-0.35, -0.05, -1.45], f: 'release', e: 'l', on: true },
        { t: r + 0.09, p: [0.05, -0.27, -0.5], q: [0.05, 0.25, -1.4], f: 'splay', e: 'o' },
        { t: 0.3, p: [0.02, -0.38, -0.4], q: [-0.2, 0.3, -1.3], f: 'relax', e: 's' },
        { t: 0.55, p: 'rest', q: RQ, f: 'rest', e: 's' }],
      body: [{ t: 0, p: 0.02, y: -0.025, r: -0.012, f: -0.012 }, { t: r + 0.03, p: -0.025, y: 0.02, r: 0.016, f: 0.05, d: 0.01 }, { t: 0.32, f: 0.015, y: 0.005 }, { t: 0.55 }],
      jolt: [[r, 0.04]], snd: [[0, 'sw', 0.32, 0.2]] };
  });
  M('u_flare_throwU', () => {
    const r = 0.1;
    return { dur: 0.55, rel: r, hit: r, release: true, relP: [0.12, -0.22, -0.55], prop: flareProp, tick: flareGone,
      main: [
        { t: 0, p: WD, q: WDQ, f: 'hold' },
        { t: 0.06, p: [0.18, -0.36, -0.36], q: [-0.2, 0.05, -1.5], e: 'i' },
        { t: r, p: 'hand', q: [0.3, 0, -1.5], f: 'release', e: 'l', on: true },
        { t: r + 0.1, p: [0.12, -0.16, -0.56], q: [0.7, 0, -1.45], f: 'splay', e: 'o' },
        { t: 0.3, p: [0.16, -0.26, -0.48], q: [0.4, 0.05, -1.3], f: 'relax', e: 's' },
        { t: 0.55, p: 'rest', q: RQ, f: 'rest', e: 's' }],
      body: [{ t: 0, d: 0.02, p: -0.02, y: -0.012 }, { t: r + 0.03, d: 0.005, p: 0.008, f: 0.03 }, { t: 0.55 }],
      jolt: [[r, 0.025]], snd: [[0, 'sw', 0.22, 0.16]] };
  });
  M('u_flare_away', () => ({ dur: 0.32, hit: 0, both: false, prop: flareProp,
    main: [{ t: 0, p: FH, q: FHQ, f: 'hold' }, { t: 0.32, p: [0.22, -0.46, -0.24], q: [-0.2, 0.1, -1.4], e: 'i' }],
    snd: [[0, 'cl', 0.8]] }));

  // 突破: the weight thrown forward behind the left shoulder - the left forearm brought across low before the chest, the fist knuckles
  // to the middle (a guard, and what meets them), the right fist down by the hip - and held so through the charge (its BH s outlast the
  // longest charge: the end's motion takes over where it ends), the body leaning in and rolled to lead with the shoulder, the arms
  // jarred by the strides; where it ends (ult_breach_end: a hop on, ultimates.js) both fists are swung up over the head as the body
  // rises, held there a moment at the top of the hop, and hammered down, little-finger side first, into the ground ahead as you come
  // down, with the whole weight of the body (the view thrown down with them); held there as the ground splits, then let fall out of the
  // view as the gun comes back up (巨人化's blow, u_titan, from the guard, slower)
  const BG = [-0.02, -0.14, -0.37], BGQ = [0.1, 1.3, -0.15], BGE = [0.26, -0.22, -0.26], BF = [0.2, -0.3, -0.32];
  const BH = 9;
  M('u_breach', () => {
    // (the strides felt in the arms: a small drop and catch every 0.26 s, the guard pressed a little in at each)
    const main = [
      { t: 0, p: LOW, q: [0.3, 0.6, -0.9], f: 'fist' },
      { t: 0.12, p: [0.06, -0.2, -0.36], q: [0.05, 1.1, -0.3], e: 'o', el: BGE },
      { t: 0.2, p: BG, q: BGQ, e: 'i', el: BGE, on: true },
      { t: 0.26, p: [BG[0] - 0.004, BG[1] + 0.003, BG[2] + 0.006], e: 'b', s: 0.002, el: BGE }];
    const off = [
      { t: 0, p: LOW, q: Q.lowFist, f: 'fist' },
      { t: 0.2, p: BF, q: Q.lowFist, e: 'o' }];
    for (let t = 0.4, i = 0; t < BH - 0.2; t += 0.13, i++) {
      const dn = i % 2 === 0, y = dn ? -0.007 : 0.003, z = dn ? 0.006 : 0;
      main.push({ t, p: [BG[0] - 0.005, BG[1] + 0.003 + y, BG[2] + 0.007 + z], e: dn ? 'i' : 's', s: 0.0025, el: BGE });
      off.push({ t, p: [BF[0], BF[1] - 0.004 + y * 1.3, BF[2] + z * 0.5], e: dn ? 'i' : 's', s: 0.0018 });
    }
    main.push({ t: BH, p: [BG[0] - 0.006, BG[1] + 0.004, BG[2] + 0.008], e: 'l', s: 0.003, el: BGE });
    off.push({ t: BH, p: [BF[0], BF[1] - 0.005, BF[2]], e: 'l', s: 0.002 });
    return { dur: BH, hit: 0.2, both: true, main, off,
      body: [{ t: 0 }, { t: 0.14, d: 0.035, p: -0.03, r: 0.02, f: -0.015 }, { t: 0.22, d: 0.03, p: -0.045, r: 0.035, f: 0.045 }, { t: BH, d: 0.03, p: -0.045, r: 0.035, f: 0.045, s: 0.0012 }],
      jolt: [[0.2, 0.07]], snd: [[0, 'cl', 1.2], [0.12, 'cl', 1.3], [0.18, 'sw', 0.3, 0.2]] };
  });
  M('u_breach_end', () => {
    const k = (d) => [
      { t: 0, p: [0.2, -0.16, -0.36], q: Q.lowFist, f: 'fist' },
      { t: 0.26 + d, p: [0.22, 0.04, -0.36], q: [1.2, 0, -1.57], f: 'fist', e: 'o' },
      { t: 0.38 + d, p: [0.23, 0.06, -0.35], q: [1.3, 0, -1.57], e: 's', s: 0.0025 },
      { t: 0.52 + d, p: [0.14, -0.18, -0.48], q: Q.hammerDn, e: 'i', on: true },
      { t: 0.58 + d, p: [0.14, -0.176, -0.478], e: 'b', s: 0.0045 },
      { t: 0.9, p: [0.14, -0.178, -0.48], e: 'l', s: 0.0025 },
      { t: 1.35, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.35, hit: 0.52, both: true, main: k(0), off: k(0.008),
      body: [{ t: 0, d: 0.03, p: -0.045, r: 0.035, f: 0.045 }, { t: 0.26, d: -0.03, p: 0.05, r: 0.01 }, { t: 0.4, d: -0.035, p: 0.06 }, { t: 0.54, d: 0.16, p: -0.16, f: 0.05 }, { t: 0.9, d: 0.11, p: -0.12, f: 0.03 }, { t: 1.35 }],
      jolt: [[0.52, 0.22]], snd: [[0, 'cl', 1.3], [0.2, 'cl', 1.1], [0.4, 'sw', 0.38, 0.16], [0.52, 'th', 0.75]] };
  });
  // 二段叩き (突破's upgrade, ultimates.js): the fists, still down on the ground from the blow, are hauled up again to the chest - not
  // over the head, there is no hop - and hammered down a second time, harder, the body bowed lower with it
  M('u_breach_twice', () => {
    const k = (d) => [
      { t: 0, p: [0.14, -0.178, -0.48], q: Q.hammerDn, f: 'fist' },
      { t: 0.17 + d, p: [0.21, -0.01, -0.38], q: [1.15, 0, -1.57], f: 'fist', e: 'o' },
      { t: 0.22 + d, p: [0.215, 0.0, -0.375], q: [1.22, 0, -1.57], e: 's', s: 0.002 },
      { t: 0.3 + d, p: [0.14, -0.185, -0.49], q: Q.hammerDn, e: 'i', on: true },
      { t: 0.36 + d, p: [0.14, -0.18, -0.486], e: 'b', s: 0.005 },
      { t: 0.62, p: [0.14, -0.182, -0.488], e: 'l', s: 0.0025 },
      { t: 1.0, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.0, hit: 0.3, both: true, main: k(0), off: k(0.008),
      body: [{ t: 0, d: 0.11, p: -0.12, f: 0.03 }, { t: 0.18, d: 0.0, p: 0.04, r: 0.01 }, { t: 0.32, d: 0.19, p: -0.19, f: 0.06 }, { t: 0.62, d: 0.12, p: -0.12, f: 0.03 }, { t: 1.0 }],
      jolt: [[0.3, 0.28]], snd: [[0, 'cl', 1.2], [0.16, 'sw', 0.36, 0.14], [0.3, 'th', 0.8]] };
  });

  // 標的指定: the left hand comes off the fore-end with the first finger out, levelled ahead beside the aim (not over it), and laid on
  // the marks one after another along a short sweep, each a small push of the finger, as they close (0.08 s apart); then back to the
  // fore-end. The gun stays up in the right
  M('u_mark', () => ({ dur: 1.4, hit: 0.14, both: false,
    main: [
      { t: 0, p: [0.17, -0.34, -0.3], q: [0.6, 0.05, -0.6], f: 'fist' },
      { t: 0.07, p: [0.15, -0.2, -0.4], q: [0.3, 0.1, -0.65], f: 'point', e: 'o' },
      { t: 0.14, p: [0.11, -0.115, -0.53], q: [0.12, 0.06, -0.65], e: 'i', on: true },
      { t: 0.2, p: [0.109, -0.118, -0.528], e: 'b', s: 0.001 },
      { t: 0.36, p: [0.085, -0.112, -0.535], q: [0.14, 0.12, -0.65], e: 's' },
      { t: 0.52, p: [0.064, -0.117, -0.535], q: [0.13, 0.18, -0.66], e: 's' },
      { t: 0.7, p: [0.075, -0.112, -0.536], q: [0.15, 0.15, -0.65], e: 's' },
      { t: 0.8, p: [0.074, -0.122, -0.53], e: 'b' },
      { t: 1.05, p: [0.1, -0.15, -0.5], f: 'relax', e: 's' },
      { t: 1.4, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.14, f: 0.03, p: -0.01, y: 0.008 }, { t: 0.52, f: 0.03, p: -0.008, y: -0.004 }, { t: 0.8, f: 0.032, p: -0.012 }, { t: 1.4 }],
    jolt: [[0.14, 0.04]], snd: [[0, 'cl', 0.9], [0.05, 'sw', 0.14, 0.1]] }));

  // 絨毯爆撃 (ultimates.js, its own block): both hands down to the bandolier across the chest (the right low by the hip, the left
  // high at the chest, below the view), the fingers hooked in and closed - a grenade between each two of them, drawn out of its loop and
  // its pin left there - brought up and crossed before the chest, the right wrist over the left, the grenades fanned out under the
  // fists; held a moment, then flung apart: each hand sweeps out to its side, the fingers opening one after another as it passes the
  // lines of the fan (A.BANDOLIER.relAt: each grenade leaves its hand there, its spoon flying), and on down out of the view as the gun
  // comes back up. The grenades in each hand: what A.BANDOLIER.cur says (the kinds, from the middle out); the right hand's are the
  // move's prop, the left's are hung on its hand by the tick
  const BDQ = { grab: [-0.9, 0.2, -0.4], up: [0.5, 0.9, -0.6], cross: [0.15, 1.45, -0.25], rel: [0.1, 0.6, -0.25], out: [-0.15, -0.3, -0.2] };
  // (how they lie in the hand, in its own space: each held by its neck between two fingers, its head in the palm and its body standing
  // up off the back of the fingers. s: their size (the thrown ones' models are drawn large); x / sp: the first one's place across the
  // hand and the space between them; y / z: how far off the back of the hand and out along the fingers their middles are; tilt: how far
  // they lean out toward the finger tips; fan: how far the outer ones are turned out from the middle ones (rad, about the fingers' line))
  const bdSets = { R: null, L: null }, bdPool = {};
  const BDL = (CA.bandolierLay = { s: 0.3, x: -0.004, sp: 0.026, y: 0.02, z: -0.115, tilt: 0.3, fan: 0.75 });
  const _bq = new THREE.Quaternion(), _bq2 = new THREE.Quaternion(), _bx = new THREE.Vector3(1, 0, 0), _bz = new THREE.Vector3(0, 0, 1);
  // a hand's grenades: per of them, slot j from the first finger's side (the middle of the fan) to the little finger's
  function bdSet(side) {
    const BD = G.abilities && G.abilities.BANDOLIER, cur = BD && BD.cur, GF = G.GrenFX; if (!GF) return null;
    const kinds = (cur && cur[side]) || ['g_frag', 'g_frag', 'g_frag', 'g_frag'], per = kinds.length;
    let g = bdSets[side]; if (!g) { g = bdSets[side] = new THREE.Group(); g.userData.slots = []; }
    for (const o of g.userData.slots) { g.remove(o); (bdPool[o.userData.bdKind] = bdPool[o.userData.bdKind] || []).push(o); }
    g.userData.slots = [];
    kinds.forEach((k, j) => {
      const pool = bdPool[k]; let o = pool && pool.length ? pool.pop() : null;
      if (!o) { o = GF.build(k, BDL.s); o.userData.bdKind = k; if (o.userData.pin) o.userData.pin.visible = false; }
      o.scale.setScalar(BDL.s);
      const u = per > 1 ? j / (per - 1) : 0.5, sp = Math.min(BDL.sp, (BDL.sp * 3) / Math.max(1, per - 1)), w = (per - 1) * sp, a = (u - 0.5) * BDL.fan;
      o.position.set(-w / 2 + j * sp + BDL.x + Math.sin(a) * 0.02, BDL.y - 0.006 * Math.abs(u - 0.5) * 2, BDL.z);
      o.quaternion.copy(_bq.setFromAxisAngle(_bz, -a)).multiply(_bq2.setFromAxisAngle(_bx, -BDL.tilt));

      o.visible = false; g.add(o); g.userData.slots.push(o);
    });
    return g;
  }
  // the grenade in slot j of the hand on side (1: the right) while the motion plays (ultimates.js draws a thrown one from it)
  CA.bandolierHeld = (side, j) => { const g = bdSets[side > 0 ? 'R' : 'L']; return g && g.parent && g.userData.slots[j] ? g.userData.slots[j] : null; };
  M('u_bandolier', () => {
    const BD = G.abilities && G.abilities.BANDOLIER, per = (BD && BD.cur && BD.cur.per) || 4;
    const r0 = BD ? BD.relAt(0, per) : 0.79, r1 = BD ? BD.relAt(per - 1, per) : 0.91, TAKE = 0.27;
    const k = (side) => [
      { t: 0, p: LOW, q: LOWQ, f: 'relax' },
      { t: 0.16, p: side > 0 ? [0.15, -0.47, -0.2] : [0.1, -0.4, -0.16], q: BDQ.grab, f: 'clawOpen', e: 'o' },
      { t: TAKE, p: side > 0 ? [0.15, -0.48, -0.21] : [0.1, -0.41, -0.17], f: 'hold', e: 'b', s: 0.002 },
      { t: 0.4, p: side > 0 ? [0.14, -0.22, -0.36] : [0.12, -0.25, -0.34], q: BDQ.up, e: 'o' },
      { t: 0.56, p: side > 0 ? [-0.06, -0.1, -0.42] : [-0.04, -0.145, -0.37], q: BDQ.cross, e: 's' },
      { t: r0 - 0.07, p: side > 0 ? [-0.07, -0.092, -0.415] : [-0.05, -0.137, -0.365], e: 's', s: 0.0015 },
      { t: r0, p: side > 0 ? [0.08, -0.09, -0.45] : [0.08, -0.12, -0.43], q: BDQ.rel, e: 'i' },
      { t: r1, p: side > 0 ? [0.3, -0.08, -0.42] : [0.3, -0.1, -0.41], q: BDQ.out, f: 'splay', e: 'l' },
      { t: r1 + 0.16, p: [0.44, -0.28, -0.22], q: [-0.4, -0.5, -0.3], f: 'relax', e: 'o' },
      { t: 1.5, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    const show = (g, t) => { if (!g) return; const s = g.userData.slots, side = g === bdSets.R ? 1 : -1; for (let j = 0; j < s.length; j++) s[j].visible = t >= TAKE && t < (BD ? BD.relAt(j, s.length) : r0); };
    return { dur: 1.5, hit: TAKE, both: true, prop: () => bdSet('R'),
      main: k(1), off: k(-1),
      body: [{ t: 0 }, { t: 0.16, d: 0.02, p: -0.07, f: -0.01 }, { t: TAKE, d: 0.025, p: -0.075 }, { t: 0.56, p: 0.015, d: 0.005, f: -0.025 }, { t: r0 - 0.04, p: 0.02, f: -0.03 }, { t: r1, p: -0.01, f: 0.045, d: 0.012 }, { t: 1.5 }],
      jolt: [[TAKE, 0.05], [r0 + 0.02, 0.06]], snd: [[0, 'cl', 1.1], [0.14, 'cl', 1.2], [0.42, 'sw', 0.16, 0.14], [0.6, 'cl', 0.9], [r0 - 0.03, 'sw', 0.5, 0.22]],
      tick: (c, t, rig) => {
        const R = c.prop; show(R, t);
        let L = bdSets.L; if (!L || !L.userData.made || L.userData.made !== c) { L = bdSet('L'); if (L) L.userData.made = c; }
        if (L) { if (t < 1.4) { if (L.parent !== rig.L.hand) rig.L.hand.add(L); } else if (L.parent) L.parent.remove(L); show(L, t); }
      } };
  });
  // held (skillcast.js): the first half of it, the fists kept crossed before the chest with the grenades fanned out under them, drawn in
  // tighter and shaking at each step; let go, they are flung apart from there (_go: the second half alone, BD.early s sooner)
  const bdBoth = (c, t, rig, on) => {
    const see = (g) => { if (!g) return; const s = g.userData.slots; for (let j = 0; j < s.length; j++) s[j].visible = on(j, s.length); };
    see(c.prop);
    let L = bdSets.L; if (!L || L.userData.made !== c) { L = bdSet('L'); if (L) L.userData.made = c; }
    if (L) { if (L.parent !== rig.L.hand) rig.L.hand.add(L); see(L); }
  };
  const BDX = [[-0.05, -0.125, -0.45], [-0.035, -0.185, -0.395]];
  // (a hand laid by where its fingers point and which way its back looks. Held, the backs of the fists are to the eye, the fingers up
  // along the line of the forearm, the grenades standing out between the knuckles)
  const lay = (f, b) => { const z = new THREE.Vector3(-f[0], -f[1], -f[2]).normalize(), y = new THREE.Vector3(b[0], b[1], b[2]); y.addScaledVector(z, -y.dot(z)).normalize(); const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); return [e.x, e.y, e.z]; };
  const BDH = lay([-0.62, 0.62, -0.48], [0.05, 0.55, 0.83]);
  M('u_bandolier_ch', () => {
    const TAKE = 0.27, k = (side) => {
      const X = BDX[side > 0 ? 0 : 1], at = (x, y, z) => [X[0] + x, X[1] + y, X[2] + z], ks = [
        { t: 0, p: LOW, q: LOWQ, f: 'relax' },
        { t: 0.16, p: side > 0 ? [0.15, -0.47, -0.2] : [0.1, -0.4, -0.16], q: BDQ.grab, f: 'clawOpen', e: 'o' },
        { t: TAKE, p: side > 0 ? [0.15, -0.48, -0.21] : [0.1, -0.41, -0.17], f: 'hold', e: 'b', s: 0.002 },
        { t: 0.4, p: side > 0 ? [0.14, -0.22, -0.36] : [0.12, -0.25, -0.34], q: BDQ.up, e: 'o' },
        { t: 0.56, p: X, q: BDH, e: 's' },
        { t: 0.66, p: X, e: 's', s: 0.0012 },
        { t: 0.8, p: at(-0.018, 0.012, 0.012), e: 'o', s: 0.002 },
        { t: 1.34, p: at(-0.02, 0.01, 0.014), e: 's', s: 0.002 },
        { t: 1.5, p: at(-0.036, 0.026, 0.026), e: 'o', s: 0.0034 }];
      for (let t = 1.5, i = 0; t < 90; i++) { t += 0.95 + 0.12 * (i % 3); ks.push({ t, p: at(-0.036, 0.026 + (i % 2 ? 0.002 : -0.004), 0.026), e: 's', s: 0.0034 }); }
      return ks;
    };
    return { dur: 90, hit: TAKE, both: true, prop: () => bdSet('R'), main: k(1), off: k(-1),
      body: [{ t: 0 }, { t: 0.16, d: 0.02, p: -0.07, f: -0.01 }, { t: TAKE, d: 0.025, p: -0.075 }, { t: 0.56, p: 0.012, d: 0.006, f: -0.02 }, { t: 0.7, p: 0.012, d: 0.006, f: -0.02 },
        { t: 0.84, d: 0.016, f: -0.028, p: 0.01 }, { t: 1.4, d: 0.016, f: -0.028, p: 0.01 }, { t: 1.56, d: 0.03, f: -0.036, p: 0.006, s: 0.0006 }, { t: 90, d: 0.03, f: -0.036, p: 0.006, s: 0.0006 }],
      jolt: [[TAKE, 0.05]], snd: [[0, 'cl', 1.1], [0.14, 'cl', 1.2], [0.42, 'sw', 0.16, 0.14], [0.6, 'cl', 0.9], [0.72, 'cl', 0.9], [1.42, 'cl', 1.2]],
      tick: (c, t, rig) => bdBoth(c, t, rig, () => t >= TAKE) };
  });
  M('u_bandolier_go', () => {
    const BD = G.abilities && G.abilities.BANDOLIER, per = (BD && BD.cur && BD.cur.per) || 4, off = BD ? BD.early : 0.52;
    const r0 = (BD ? BD.relAt(0, per) : 0.79) - off, r1 = (BD ? BD.relAt(per - 1, per) : 0.91) - off;
    const k = (side) => [
      { t: 0, p: BDX[side > 0 ? 0 : 1], q: BDH, f: 'hold' },
      { t: r0 - 0.09, p: side > 0 ? [-0.1, -0.1, -0.4] : [-0.085, -0.155, -0.355], e: 's', s: 0.002 },
      { t: r0, p: side > 0 ? [0.08, -0.09, -0.45] : [0.08, -0.12, -0.43], q: BDQ.rel, e: 'i' },
      { t: r1, p: side > 0 ? [0.3, -0.08, -0.42] : [0.3, -0.1, -0.41], q: BDQ.out, f: 'splay', e: 'l' },
      { t: r1 + 0.16, p: [0.44, -0.28, -0.22], q: [-0.4, -0.5, -0.3], f: 'relax', e: 'o' },
      { t: 1.0, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 1.0, hit: r0, both: true, prop: () => bdSet('R'), main: k(1), off: k(-1),
      body: [{ t: 0, d: 0.02, f: -0.03, p: 0.01 }, { t: r0 - 0.06, p: 0.024, f: -0.045, d: 0.02 }, { t: r1, p: -0.012, f: 0.055, d: 0.014 }, { t: 1.0 }],
      jolt: [[r0 + 0.02, 0.07]], snd: [[0, 'cl', 1.1], [r0 - 0.03, 'sw', 0.5, 0.22]],
      tick: (c, t, rig) => bdBoth(c, t, rig, (j, n) => t < (BD ? BD.relAt(j, n) - off : r0)) };
  });

  // 剣舞, its last blow: the arms laid out are gathered in over the breast, the hands' edges ahead, and thrust out together at the spot the
  // blades go to; held there a moment, the fingers after them
  M('u_bladestorm_end', () => {
    const k = (d) => [
      { t: 0, p: [0.31, -0.17, -0.38], q: Q.downOut, f: 'flat' },
      { t: 0.08 + d, p: [0.13, -0.2, -0.3], q: [0.35, 0.25, -1.2], f: 'blade', e: 'o' },
      { t: 0.15 + d, p: [0.055, -0.13, -0.56], q: [0.12, 0.04, -1.45], e: 'i', on: true },
      { t: 0.21 + d, p: [0.056, -0.128, -0.565], e: 'b', s: 0.002 },
      { t: 0.46, p: [0.062, -0.13, -0.56], e: 'l', s: 0.0012 },
      { t: 0.62, p: [0.12, -0.24, -0.46], q: [0.2, 0.1, -1.1], f: 'relax', e: 's' },
      { t: 0.9, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 0.9, hit: 0.15, both: true, main: k(0), off: k(0.02),
      body: [{ t: 0 }, { t: 0.08, f: -0.03, p: 0.01 }, { t: 0.18, f: 0.075, p: -0.012, d: 0.01 }, { t: 0.46, f: 0.05, d: 0.008 }, { t: 0.9 }],
      jolt: [[0.15, 0.12]], snd: [[0, 'cl', 1], [0.04, 'sw', 0.4, 0.14], [0.5, 'cl', 0.8]] };
  });
  // 不屈の城塞, its last blow: the braced fists drawn in across the breast, the head put down over them, and struck out and down to both
  // sides, the breast thrown open
  M('u_bastion_end', () => {
    const k = (d, up) => [
      { t: 0, p: [0.2, -0.17, -0.45], q: Q.lowFist, f: 'fist' },
      { t: 0.09 + d, p: [-0.03, -0.15 + up, -0.36], q: [0.35, 1.1, -0.35], e: 'o', s: 0.002 },
      { t: 0.13 + d, p: [-0.045, -0.145 + up, -0.35], e: 's', s: 0.004 },
      { t: 0.2, p: [0.26, -0.13, -0.47], q: [0.1, -0.2, -0.5], e: 'i', on: true },
      { t: 0.27, p: [0.33, -0.2, -0.42], q: [-0.1, -0.35, -0.5], e: 'o', s: 0.003 },
      { t: 0.5, p: [0.32, -0.21, -0.42], e: 'l', s: 0.0014 },
      { t: 0.95, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 0.95, hit: 0.18, both: true, main: k(0, 0.02), off: k(0.012, -0.03),
      body: [{ t: 0, d: 0.02 }, { t: 0.12, d: 0.05, p: -0.03, f: -0.03, s: 0.0014 }, { t: 0.22, d: -0.01, p: 0.02, f: 0.06 }, { t: 0.5, f: 0.03, p: 0.006 }, { t: 0.95 }],
      jolt: [[0.18, 0.2]], snd: [[0, 'cl', 1.2], [0.14, 'sw', 0.5, 0.18], [0.55, 'cl', 0.9]] };
  });
  // (the left hand's grenades taken off it as any other motion starts - one cut short before they were thrown leaves them there)
  {
    const play0 = CA.play;
    CA.play = function (id, opts) { const L = bdSets.L; if (L && L.parent) L.parent.remove(L); return play0.apply(CA, arguments); };
  }

  CA.table({
    ult_bastion: { m: 'u_bastion' },          // 不屈の城塞: fist into the palm, then braced
    ult_meteor: { m: 'u_meteor' },            // 流星群: the sky taken and hauled down
    ult_bell: { m: 'u_bell' },                // 弔いの鐘: the bell's rope hauled down three times
    ult_godfall: { m: 'u_godfall' },          // 神降ろし: palms up to the light, taken in
    ult_timestop: { m: 'u_timestop' },        // 時止め: a hand held up to stop, clenched
    ult_berserk: { m: 'u_berserk' },          // 鬼神化: fists pulled in, straining
    ult_blackhole: { m: 'u_blackhole' },      // 重力崩壊: the air wrung like a cloth
    ult_judgement: { m: 'u_judgement' },      // 天罰: a hand up, chopped down at the ground
    ult_phoenix: { m: 'u_phoenix' },          // 鳳凰: arms crossed, flung up like wings
    ult_armory: { m: 'u_armory' },            // 全弾発射: the gun racked
    ult_legion: { m: 'u_legion' },            // 亡者の軍勢: the dead lifted from the ground
    ult_tsunami: { m: 'u_tsunami' },          // 大津波: scooped up low and pushed out
    ult_cryo: { m: 'u_cryo' },                // 絶対零度: both palms slammed down and held
    ult_inferno: { m: 'u_inferno' },          // 煉獄: flint struck twice, fire cast round
    ult_shadow: { m: 'u_shadow' },            // 闇討ち: the hand signal to get down
    ult_orbital: { m: 'u_orbital' },          // 衛星砲: the target pointed and held
    ult_sanctuary: { m: 'u_sanctuary' },      // 結界: a prayer, laid on the ground
    ult_bloodstorm: { m: 'u_bloodstorm' },    // 血の雨: torn in by turns
    ult_overcharge: { m: 'u_overcharge' },    // 過充電: palms rubbed, flung apart
    ult_titan: { m: 'u_titan' },              // 巨人化: fists into the ground, rising
    ult_bladestorm: { m: 'u_bladestorm' },    // 剣舞: drawn from the hips, arms laid out
    ult_execution: { m: 'u_execution' },      // 断罪: a lever yanked at 2.0 s (即決: 1.0 s)
    ult_execution_again: { m: 'u_execution_again' }, //   二度目の裁き: yanked again
    ult_barrage: { m: 'u_flare_take', side: 'R' },          // 支援砲撃: the flare taken up and struck (then the ones below, ultimates.js)
    ult_barrage_hold: { m: 'u_flare_hold', side: 'R' },     //   held burning, low at the right
    ult_barrage_wind: { m: 'u_flare_wind', side: 'R' },     //   drawn back by the ear
    ult_barrage_windU: { m: 'u_flare_windU', side: 'R' },   //   swung down and back
    ult_barrage_throw: { m: 'u_flare_throw', side: 'R' },   //   bowled overhand
    ult_barrage_throwU: { m: 'u_flare_throwU', side: 'R' }, //   rolled underhand
    ult_barrage_away: { m: 'u_flare_away', side: 'R' },     //   put away, lowered out of the view
    ult_breach: { m: 'u_breach' },            // 突破: the shoulder put down behind a guarding forearm
    ult_breach_end: { m: 'u_breach_end' },    //   its end: both fists hammered into the ground
    ult_breach_twice: { m: 'u_breach_twice' }, //   二段叩き: hauled up and hammered down once more
    ult_mark: { m: 'u_mark' },                // 標的指定: the marks pointed out one by one
    ult_bandolier: { m: 'u_bandolier', side: 'R' },   // 絨毯爆撃: drawn from the bandolier, crossed, flung apart
    ult_bandolier_ch: { m: 'u_bandolier_ch', side: 'R' },   //   held: crossed before the chest, drawn in tighter step by step
    ult_bandolier_go: { m: 'u_bandolier_go', side: 'R' },   //   flung apart from there
    ult_bladestorm_end: { m: 'u_bladestorm_end' },          // 剣舞, its last blow: the blades sent to one spot
    ult_bastion_end: { m: 'u_bastion_end' },                // 不屈の城塞, its last blow: what it stood up to given back
  });
})();
