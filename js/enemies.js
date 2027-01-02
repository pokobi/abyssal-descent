'use strict';
// Monsters: procedural models (15 body plans + variant ornaments), procedural animation, AI & attacks, health bars.
(function () {
  const E = (G.enemies = { list: [] });
  const U = G.U;
  const w0 = () => G.world;
  const V = G.U.V;
  const STEP_IN = [0.1, 0.55]; // (how far in over a step's edge its floor is looked for: Enemy.stepTop)
  let P, C, PG;
  const MV = () => G.FoeMoves; // (what a blow shows as it lands goes by its seen / mirror: every screen has it, foemoves.js)
  // The game's feel was set on a 144 Hz screen. A share a that was taken once a frame there (a chance to act, how far it turns toward
  // where it looks) is, for a frame of dt, 1 − (1 − a)^(144·dt): the same per second at every frame rate, and a itself at 144 Hz
  const H144 = 1 / 144;
  const per144 = (a, dt) => (dt === H144 ? a : 1 - Math.pow(Math.max(0, 1 - a), dt / H144)); // (a itself on a 1/144 s frame, to the last bit)
  // a shove dies away as e^(−6t). On a 144 Hz screen it moved with its speed already died for the frame: that carried it this share
  // of the exact distance (about 98%) - its exact path, so scaled, is that screen's at any rate (physics)
  const KB_K = 6, KB_Q = H144 / (Math.exp(KB_K * H144) - 1);

  // ---------------- materials ----------------
  const PLANCOL = {
    hound: { skin: '#5a4636', sec: '#2a201a', rough: 0.85, blood: 0x6a0c0c, tex: 'skin' },
    imp: { skin: '#6e2e24', sec: '#2a1612', rough: 0.6, blood: 0x5a0a0a, tex: 'scales' },
    skeleton: { skin: '#d6cab0', sec: '#5a4a3a', rough: 0.7, blood: 0x6a6050, tex: 'skin' },
    slime: { skin: '#5aa040', sec: '#2a5a20', rough: 0.15, blood: 0x4a8a20, tex: 'skin', trans: 0.82 },
    bat: { skin: '#3a2c2a', sec: '#1a1212', rough: 0.9, blood: 0x5a0a0a, tex: 'skin' },
    spider: { skin: '#2c2622', sec: '#7a1a10', rough: 0.55, blood: 0x4a6a20, tex: 'scales' },
    brute: { skin: '#6a7650', sec: '#4a3020', rough: 0.8, blood: 0x6a0c0c, tex: 'skin' },
    gargoyle: { skin: '#6e6a64', sec: '#3c3834', rough: 0.95, blood: 0x5a5650, tex: 'rock' },
    beetle: { skin: '#26384a', sec: '#141a20', rough: 0.25, metal: 0.3, blood: 0x6a8a20, tex: 'scales' },
    wraith: { skin: '#2a2a36', sec: '#0e0e14', rough: 0.95, blood: 0x30304a, tex: 'skin', trans: 0.85 },
    mushroom: { skin: '#74402c', sec: '#b8ab8e', rough: 0.7, blood: 0x8aa040, tex: 'skin' },
    golem: { skin: '#7a7066', sec: '#4a4440', rough: 0.95, blood: 0x6a6056, tex: 'rock' },
    shaman: { skin: '#32283a', sec: '#d8ccb0', rough: 0.9, blood: 0x6a0c0c, tex: 'skin' },
    mantis: { skin: '#48562f', sec: '#252d18', rough: 0.45, blood: 0x6a9a20, tex: 'scales' },
    worm: { skin: '#74524a', sec: '#3a2a20', rough: 0.5, blood: 0x7a3010, tex: 'scales' },
    mimic: { skin: '#5a4632', sec: '#6a6a68', rough: 0.62, blood: 0x6a0c0c, tex: 'planks' },
  };
  // (a coat of its own kind for each, where gfx.js can make it: a pelt, a shell, a hide, a cloth)
  const XTEX = { golem: 'rock', gargoyle: 'rock', hound: 'fur', bat: 'fur', spider: 'chitin', beetle: 'chitin', mantis: 'chitin', brute: 'leather', imp: 'leather', worm: 'leather', mushroom: 'leather', wraith: 'weave', shaman: 'weave',
    villager: 'leather', scarecrow: 'weave', knight: 'steel', archer: 'bone', drowned: 'bone', leech: 'leather', smith: 'leather', seraph: 'bone' };
  // what a variant's marks are made of (addOrnaments; fieldvars.js)
  function ornMat(kind) {
    let orn = null;
    switch (kind) {
      case 'horns': orn = new THREE.MeshStandardMaterial({ color: 0x3a3028, roughness: 0.5 }); break;
      case 'ember': orn = new THREE.MeshStandardMaterial({ color: 0x2a1008, emissive: 0xff5a18, emissiveIntensity: 1.3 }); break;
      case 'ice': orn = new THREE.MeshStandardMaterial({ color: 0x6e8a9c, roughness: 0.16, metalness: 0.1, transparent: true, opacity: 0.88, emissive: 0x0a1822, flatShading: true }); break;
      case 'spikes': orn = new THREE.MeshStandardMaterial({ color: 0x464e28, emissive: 0x0c1200, roughness: 0.55 }); break;
      case 'sparks': orn = new THREE.MeshStandardMaterial({ color: 0x202020, emissive: 0xffe070, emissiveIntensity: 1.3 }); break;
      case 'wisps': orn = new THREE.MeshStandardMaterial({ color: 0x0a0810, emissive: 0x3a2060, emissiveIntensity: 0.7 }); break;
      case 'bones': orn = new THREE.MeshStandardMaterial({ color: 0xa89e88, roughness: 0.7 }); break;
      case 'crystal': orn = new THREE.MeshStandardMaterial({ color: 0x48648c, emissive: 0x122c54, emissiveIntensity: 0.5, roughness: 0.12, metalness: 0.3, flatShading: true }); break;
      case 'abyss': orn = new THREE.MeshStandardMaterial({ color: 0x0a0408, emissive: 0x5a0610, emissiveIntensity: 0.5, roughness: 0.4 }); break;
    }
    return orn;
  }
  // born with an element (def.auFix): its colour runs along the edges of the body, down in the cracks and folds of its surface, and burns in
  // the small things on it (crystals, claws, bubbles); over the broad parts only faintly, by their own pattern and by which way they face.
  // The hollow of a hood, bone and moss stay as they are. (Laid alike over everything, it made one flat colour of the whole body in the dark.)
  // By body: over the broad parts, at the edges, in the cracks, how dark of its surface is a crack
  const EL_K = E.elK = { wraith: new THREE.Vector4(0.10, 0.75, 0.35, 0.5), slime: new THREE.Vector4(0.06, 0.7, 0, 0), golem: new THREE.Vector4(0.05, 0.4, 0.8, 0.45) };
  const EL_GLSL = '#include <aomap_fragment>\n  { vec3 elA = diffuseColor.rgb / max(diffuse, vec3(0.02)); float elL = clamp(dot(elA, vec3(0.3333)), 0.0, 1.2);\n'
    + '    float elN = clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0), elC = uElK.w > 0.0 ? 1.0 - smoothstep(uElK.w * 0.55, uElK.w, elL) : 0.0;\n'
    + '    totalEmissiveRadiance += uEl * (uElK.x * elL * (0.25 + 0.75 * elN) * (0.7 + 0.5 * geometryNormal.y) + uElK.y * pow(1.0 - elN, 3.0) + uElK.z * elC); }';
  function elLook(M, def) {
    const L = G.Elem && G.Elem.BY[def.auFix]; if (!L) return;
    const col = { value: new THREE.Color(L.hex) }, k = { value: EL_K[def.plan] || EL_K.wraith };
    M.skin.onBeforeCompile = (sh) => { sh.uniforms.uEl = col; sh.uniforms.uElK = k; sh.fragmentShader = 'uniform vec3 uEl; uniform vec4 uElK;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', EL_GLSL); };
    M.skin.customProgramCacheKey = () => 'foeEl';
    M.sec.emissive.copy(col.value).multiplyScalar(0.3);
    if (M.orn) { M.orn.color.copy(col.value).multiplyScalar(0.55); M.orn.emissive.copy(col.value); }
  }
  function mkMats(def, opts) {
    const pc = PLANCOL[def.plan];
    const t = G.Tex.tex;
    const bt = def.plan === 'skeleton' && G.GFX && G.GFX.tex ? G.GFX.tex('bone') : null; // (old bone: gfx.js)
    const tx = bt || (pc.tex === 'rock' ? t.rock : t[pc.tex] || t.skin);
    const col = opts && opts.ally ? '#7a9ab0' : def.color || pc.skin;
    const skin = new THREE.MeshStandardMaterial({ color: col, roughness: pc.rough, metalness: pc.metal || 0, map: tx.map, normalMap: tx.normalMap });
    if (bt) { skin.roughnessMap = bt.orm; skin.aoMap = bt.orm; skin.roughness = 0.95; }
    const xt = !bt && XTEX[def.plan] && G.GFX && G.GFX.tex ? G.GFX.tex(XTEX[def.plan]) : null;
    if (xt) { skin.map = xt.map; skin.normalMap = xt.normalMap; skin.roughnessMap = xt.orm; skin.aoMap = xt.orm; skin.roughness = Math.min(1, pc.rough + 0.35); skin.color.multiplyScalar(1.25); } // (these surfaces are pale, to be tinted: a little brighter under them)
    if (pc.trans) { skin.transparent = true; skin.opacity = pc.trans; }
    if (def.plan === 'slime') { skin.color.multiplyScalar(0.2); skin.emissive = new THREE.Color(col).multiplyScalar(0.025); skin.roughness = 0.1; skin.map = null; skin.normalScale = new THREE.Vector2(0.3, 0.3); skin.opacity = 0.8; } // (wet, and without the pattern of a hide: a jelly)
    const sec = new THREE.MeshStandardMaterial({ color: pc.sec, roughness: 0.7, map: t.smooth.map });
    if (def.plan === 'mimic') { sec.metalness = 0.9; sec.roughness = 0.3; sec.map = null; }   // (its steel, as the chest's: props.js)
    if (bt) { sec.map = t.metal.map; sec.normalMap = t.metal.normalMap; sec.metalness = 0.6; sec.roughness = 0.85; sec.color.set('#c2b6a4'); } // (a skeleton's iron: helmet, sword, shield)
    const eyeCol = opts && opts.ally ? '#80d0ff' : def.eye || (def.plan === 'skeleton' ? '#ff9040' : '#ffcc40');
    const eye = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: eyeCol, emissiveIntensity: 2.2 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 0.8 });
    const tooth = new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.4 });
    const orn = ornMat(def.orn);
    const M = { skin, sec, eye, dark, tooth, orn, all: [skin, sec, eye, dark, tooth].concat(orn ? [orn] : []) };
    if (def.auFix && !(opts && opts.ally)) elLook(M, def);
    return M;
  }

  // ---------------- model builders ----------------
  function mesh(parent, geo, mat, sx, sy, sz, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh((geo === PG.box && PG.rbox) || geo, mat); m.scale.set(sx, sy, sz); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); // (a body's boxes have their edges softened)
    m.castShadow = true; parent.add(m); return m;
  }
  function joint(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; }
  function leg(parent, M, x, y, z, len, thick, mat, knee) {
    const hip = joint(parent, x, y, z);
    mesh(hip, PG.box, mat || M.skin, thick, len * 0.5, thick, 0, -len * 0.25, 0);
    const kn = joint(hip, 0, -len * 0.5, 0);
    mesh(kn, PG.box, mat || M.skin, thick * 0.85, len * 0.5, thick * 0.85, 0, -len * 0.25, knee || 0);
    mesh(kn, PG.box, M.sec, thick * 1.1, thick * 0.5, thick * 1.4, 0, -len * 0.5, thick * 0.2);
    return { hip, kn };
  }
  const B = {};
  // the hound: a lean, deep-chested beast. Its parts are laid down as balls, rods and wedges where the masses of such a body are - the
  // ribs, the tucked belly, the haunches, the shoulders' hump, the neck; the skull, the cheeks, a long muzzle - and melted into one hide
  // joint by joint (gfx.js). The joints, what moves them and what a shot hits are as they were.
  B.hound = function (root, M) {
    const body = joint(root, 0, 0.78, 0);
    mesh(body, PG.sph, M.skin, 0.235, 0.29, 0.35, 0, -0.03, 0.2);           // ribs
    mesh(body, PG.sph, M.skin, 0.17, 0.185, 0.3, 0, 0.045, -0.16);          // the belly, tucked up
    mesh(body, PG.sph, M.skin, 0.215, 0.235, 0.23, 0, 0.02, -0.4);          // haunches
    mesh(body, PG.sph, M.skin, 0.17, 0.17, 0.2, 0, 0.17, 0.33);             // the hump of the shoulders
    mesh(body, PG.sph, M.skin, 0.135, 0.16, 0.2, 0, 0.14, 0.5, -0.5);       // the neck's root
    for (const s of [-1, 1]) { mesh(body, PG.sph, M.skin, 0.09, 0.2, 0.15, s * 0.17, -0.02, 0.32); mesh(body, PG.sph, M.skin, 0.1, 0.21, 0.17, s * 0.15, 0.0, -0.38); } // shoulder blades, thighs' tops
    const neck = joint(body, 0, 0.12, 0.48);
    mesh(neck, PG.sph, M.skin, 0.115, 0.13, 0.17, 0, 0.05, 0.05, -0.4);
    const head = joint(neck, 0, 0.06, 0.12);
    mesh(head, PG.sph, M.skin, 0.125, 0.115, 0.16, 0, 0.02, 0.03);          // skull
    mesh(head, PG.box, M.skin, 0.2, 0.05, 0.1, 0, 0.075, 0.11, 0.25);       // brow
    for (const s of [-1, 1]) mesh(head, PG.sph, M.skin, 0.075, 0.075, 0.1, s * 0.075, -0.035, 0.07); // cheeks
    mesh(head, PG.box, M.skin, 0.115, 0.085, 0.2, 0, -0.01, 0.22);          // muzzle
    mesh(head, PG.box, M.skin, 0.085, 0.07, 0.12, 0, -0.005, 0.33);         // its end
    mesh(head, PG.sph, M.dark, 0.036, 0.03, 0.03, 0, 0.012, 0.392);         // nose
    const jaw = joint(head, 0, -0.07, 0.1);
    mesh(jaw, PG.box, M.skin, 0.095, 0.045, 0.26, 0, 0, 0.12);
    mesh(jaw, PG.box, M.dark, 0.07, 0.01, 0.2, 0, 0.024, 0.13);             // the dark of the mouth
    for (const s of [-1, 1]) {
      mesh(head, PG.sph, M.eye, 0.026, 0.02, 0.016, s * 0.07, 0.045, 0.155);
      mesh(head, PG.cone, M.skin, 0.045, 0.15, 0.028, s * 0.085, 0.14, -0.045, -0.55, 0, -s * 0.2);   // ears, laid back
      for (let i = 0; i < 3; i++) mesh(head, PG.cone, M.tooth, 0.011, i === 2 ? 0.065 : 0.04, 0.011, s * 0.043, -0.062, 0.2 + i * 0.07, Math.PI);
      mesh(jaw, PG.cone, M.tooth, 0.01, 0.05, 0.01, s * 0.036, 0.045, 0.235);
    }
    // a leg: thigh, a thin shank, a paw with its claws (the two joints the gait works are the hip and the hock)
    const hleg = (x, z, rear) => {
      const len = 0.72, hip = joint(body, x, -0.05, z);
      mesh(hip, PG.sph, M.skin, rear ? 0.08 : 0.065, 0.21, rear ? 0.125 : 0.09, 0, -len * 0.23, rear ? -0.02 : 0);
      const kn = joint(hip, 0, -len * 0.5, 0);
      mesh(kn, PG.cyl8, M.skin, 0.04, len * 0.46, 0.046, 0, -len * 0.23, rear ? 0.02 : 0, rear ? -0.12 : 0.04);
      mesh(kn, PG.sph, M.skin, 0.05, 0.1, 0.06, 0, -0.06, rear ? -0.01 : 0);   // (the swell of the forearm under the joint)
      mesh(kn, PG.sph, M.skin, 0.055, 0.04, 0.085, 0, -len * 0.5 + 0.035, 0.035);
      for (const cx of [-0.03, 0, 0.03]) mesh(kn, PG.cone, M.dark, 0.011, 0.04, 0.011, cx, -len * 0.5 + 0.02, 0.115, Math.PI / 2 + 0.3);
      return { hip, kn };
    };
    const L = [hleg(-0.15, 0.35, false), hleg(0.15, 0.35, false), hleg(-0.15, -0.35, true), hleg(0.15, -0.35, true)];
    const tail = joint(body, 0, 0.08, -0.48);
    mesh(tail, PG.cone, M.skin, 0.055, 0.5, 0.055, 0, 0, -0.22, -Math.PI / 2 - 0.4);
    mesh(tail, PG.sph, M.skin, 0.06, 0.06, 0.1, 0, 0.02, -0.06);
    return {
      J: { body, head, jaw, tail, L }, h: 1.15, r: 0.5,
      hits: [{ n: head, r: 0.2, part: 'head', o: V(0, 0, 0.1) }, { n: body, r: 0.32, part: 'body', o: V(0, 0, 0.25) }, { n: body, r: 0.3, part: 'body', o: V(0, 0, -0.25) }],
      orn: { head, back: body, backZ: [-0.3, 0.4], backY: 0.22 },
      animate(a) {
        const w = a.walk;
        L[0].hip.rotation.x = Math.sin(w) * 0.7 * a.mv; L[3].hip.rotation.x = Math.sin(w) * 0.7 * a.mv;
        L[1].hip.rotation.x = Math.sin(w + Math.PI) * 0.7 * a.mv; L[2].hip.rotation.x = Math.sin(w + Math.PI) * 0.7 * a.mv;
        for (const l of L) l.kn.rotation.x = Math.max(0, -l.hip.rotation.x) * 0.9;
        body.position.y = 0.78 + Math.abs(Math.sin(w)) * 0.05 * a.mv - a.wind * 0.18;
        body.rotation.x = a.wind * 0.25 - a.atk * 0.3;
        jaw.rotation.x = 0.1 + a.atk * 0.7 + a.wind * 0.3 + Math.sin(a.t * 3) * 0.05;
        head.rotation.x = -a.flinch * 0.5 + a.wind * 0.3;
        tail.rotation.y = Math.sin(a.t * 6) * 0.4; tail.rotation.x = -0.2;
      },
    };
  };
  // the imp: a gaunt, pot-bellied devil - a cage of ribs over a small round belly, a hunched back, a big head with a jutting brow, a
  // pointed chin and a wide mouth of small teeth, long ears, two horns swept back; thin arms to clawed hands, a goat's legs, a tail with
  // a barb. Laid down as masses and melted into one hide joint by joint (gfx.js); joints, gait and what a shot hits as before.
  B.imp = function (root, M) {
    const hips = joint(root, 0, 0.55, 0);
    mesh(hips, PG.sph, M.skin, 0.12, 0.09, 0.1);
    const torso = joint(hips, 0, 0.05, 0);
    mesh(torso, PG.sph, M.skin, 0.165, 0.19, 0.13, 0, 0.26, 0);              // ribs
    mesh(torso, PG.sph, M.skin, 0.13, 0.13, 0.13, 0, 0.08, 0.035);           // belly
    mesh(torso, PG.sph, M.skin, 0.13, 0.12, 0.1, 0, 0.36, -0.07);            // the hunch
    mesh(torso, PG.sph, M.skin, 0.06, 0.08, 0.06, 0, 0.44, 0.01);            // neck
    for (const s of [-1, 1]) mesh(torso, PG.sph, M.skin, 0.07, 0.06, 0.065, s * 0.17, 0.35, 0);   // shoulders
    const head = joint(torso, 0, 0.5, 0.02);
    mesh(head, PG.sph, M.skin, 0.155, 0.145, 0.15);
    mesh(head, PG.box, M.skin, 0.25, 0.045, 0.08, 0, 0.055, 0.115, 0.3);     // brow
    mesh(head, PG.cone, M.skin, 0.085, 0.14, 0.08, 0, -0.14, 0.055, Math.PI); // chin
    mesh(head, PG.sph, M.skin, 0.03, 0.04, 0.045, 0, -0.01, 0.15);           // nose
    mesh(head, PG.box, M.dark, 0.13, 0.016, 0.03, 0, -0.07, 0.125);          // mouth
    for (let i = 0; i < 5; i++) mesh(head, PG.cone, M.tooth, 0.008, 0.026, 0.008, (i - 2) * 0.026, -0.068 - (i % 2) * 0.012, 0.143, i % 2 ? 0 : Math.PI);
    for (const s of [-1, 1]) {
      mesh(head, PG.sph, M.eye, 0.03, 0.022, 0.016, s * 0.068, 0.012, 0.128);
      mesh(head, PG.cone, M.sec, 0.036, 0.14, 0.036, s * 0.085, 0.15, -0.01, -0.5, 0, s * 0.35);                    // horns: a root,
      mesh(head, PG.cone, M.sec, 0.024, 0.13, 0.024, s * 0.108, 0.205, -0.07, -1.05, 0, s * 0.3);                  // and the sweep back
      mesh(head, PG.cone, M.skin, 0.032, 0.15, 0.016, s * 0.2, 0.035, -0.01, 0, 0, -s * 1.15);                      // ears
    }
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = joint(torso, s * 0.2, 0.32, 0);
      mesh(sh, PG.sph, M.skin, 0.04, 0.1, 0.045, 0, -0.08, 0);
      mesh(sh, PG.cyl8, M.skin, 0.026, 0.18, 0.028, 0, -0.22, 0.005);
      const hand = joint(sh, 0, -0.32, 0);
      mesh(hand, PG.sph, M.skin, 0.042, 0.04, 0.048);
      for (let i = 0; i < 3; i++) mesh(hand, PG.cone, M.dark, 0.011, 0.06, 0.011, (i - 1) * 0.03, -0.05, 0.03, Math.PI - 0.5);
      arms.push({ sh, hand });
    }
    const ileg = (x) => {
      const len = 0.55, hip = joint(hips, x, 0, 0);
      mesh(hip, PG.sph, M.skin, 0.058, 0.155, 0.075, 0, -len * 0.24, 0.01);
      const kn = joint(hip, 0, -len * 0.5, 0);
      mesh(kn, PG.cyl8, M.skin, 0.028, len * 0.44, 0.032, 0, -len * 0.23, -0.015, -0.12);
      mesh(kn, PG.sph, M.sec, 0.04, 0.035, 0.065, 0, -len * 0.5 + 0.03, 0.02);                                       // a cloven foot
      return { hip, kn };
    };
    const L = [ileg(-0.1), ileg(0.1)];
    const tail = joint(hips, 0, 0, -0.12);
    mesh(tail, PG.cone, M.skin, 0.025, 0.4, 0.025, 0, -0.1, -0.15, -2.2);
    mesh(tail, PG.cone, M.sec, 0.04, 0.09, 0.012, 0, -0.245, -0.345, -2.2);                                          // the barb
    const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xff8030, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    orb.scale.setScalar(0.001); arms[1].hand.add(orb);
    return {
      J: { torso, head, L, arms, orb }, h: 1.15, r: 0.32,
      hits: [{ n: head, r: 0.17, part: 'head' }, { n: torso, r: 0.25, part: 'body', o: V(0, 0.18, 0) }, { n: hips, r: 0.2, part: 'body', o: V(0, -0.25, 0) }],
      orn: { head, back: torso, backZ: [0, 0], backY: 0.3 },
      animate(a) {
        const w = a.walk;
        L[0].hip.rotation.x = Math.sin(w) * 0.8 * a.mv; L[1].hip.rotation.x = -Math.sin(w) * 0.8 * a.mv;
        L[0].kn.rotation.x = Math.max(0, Math.sin(w)) * 0.8 * a.mv; L[1].kn.rotation.x = Math.max(0, -Math.sin(w)) * 0.8 * a.mv;
        arms[0].sh.rotation.x = -Math.sin(w) * 0.6 * a.mv; arms[1].sh.rotation.x = Math.sin(w) * 0.6 * a.mv - a.wind * 2.6 + a.atk * 3.2;
        orb.scale.setScalar(0.001 + a.wind * 0.5);
        torso.rotation.x = 0.15 - a.flinch * 0.4; head.rotation.z = Math.sin(a.t * 2) * 0.1;
        hips.position.y = 0.55 + Math.abs(Math.sin(w)) * 0.04;
      },
    };
  };
  B.skeleton = function (root, M, opts) {
    const hips = joint(root, 0, 0.95, 0);
    mesh(hips, PG.box, M.skin, 0.32, 0.12, 0.16);
    const spine = joint(hips, 0, 0.06, 0);
    mesh(spine, PG.box, M.skin, 0.05, 0.5, 0.05, 0, 0.25, -0.05);
    for (let i = 0; i < 4; i++) mesh(spine, PG.torus, M.skin, 0.17 - i * 0.012, 0.12, 0.06, 0, 0.22 + i * 0.09, 0.02, Math.PI / 2);
    const head = joint(spine, 0, 0.66, 0);
    mesh(head, PG.sph, M.skin, 0.13, 0.14, 0.15, 0, 0.06, 0);
    mesh(head, PG.box, M.skin, 0.13, 0.06, 0.1, 0, -0.05, 0.06);
    for (const s of [-1, 1]) mesh(head, PG.sph, M.eye, 0.03, 0.03, 0.02, s * 0.05, 0.06, 0.12);
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = joint(spine, s * 0.22, 0.55, 0);
      mesh(sh, PG.sph, M.skin, 0.07, 0.06, 0.07);
      mesh(sh, PG.box, M.skin, 0.04, 0.3, 0.04, 0, -0.15, 0);
      const el = joint(sh, 0, -0.3, 0); mesh(el, PG.box, M.skin, 0.035, 0.28, 0.035, 0, -0.14, 0);
      const hand = joint(el, 0, -0.3, 0);
      arms.push({ sh, el, hand });
    }
    // rusty sword + optional shield
    const blade = mesh(arms[1].hand, PG.box, M.sec, 0.03, 0.06, 0.75, 0, 0, 0.35);
    mesh(arms[1].hand, PG.box, M.sec, 0.16, 0.03, 0.03, 0, 0, 0.0);
    if (opts.shield || opts.kit & 2) mesh(arms[0].hand, PG.cyl, M.sec, 0.25, 0.04, 0.25, 0, 0, 0.05, Math.PI / 2); // (an ally's: 亡者の軍勢's 盾持ち)
    const L = [leg(hips, M, -0.12, -0.04, 0, 0.92, 0.06), leg(hips, M, 0.12, -0.04, 0, 0.92, 0.06)];
    return {
      J: { spine, head, arms, L }, h: 1.85, r: 0.38,
      hits: [{ n: head, r: 0.15, part: 'head', o: V(0, 0.04, 0) }, { n: spine, r: 0.26, part: 'body', o: V(0, 0.38, 0) }, { n: hips, r: 0.22, part: 'body', o: V(0, -0.3, 0) }],
      orn: { head, back: spine, backZ: [0, 0], backY: 0.45 },
      animate(a) {
        const w = a.walk;
        L[0].hip.rotation.x = Math.sin(w) * 0.6 * a.mv; L[1].hip.rotation.x = -Math.sin(w) * 0.6 * a.mv;
        L[0].kn.rotation.x = Math.max(0, Math.sin(w)) * 0.7 * a.mv; L[1].kn.rotation.x = Math.max(0, -Math.sin(w)) * 0.7 * a.mv;
        arms[0].sh.rotation.x = -0.4 - Math.sin(w) * 0.3 * a.mv;
        arms[1].sh.rotation.x = -0.5 + Math.sin(w) * 0.3 * a.mv - a.wind * 2.0 + a.atk * 2.8;
        arms[1].el.rotation.x = -0.6 - a.wind * 0.5;
        spine.rotation.x = 0.1 + a.wind * -0.2 + a.atk * 0.35 - a.flinch * 0.4;
        spine.rotation.y = a.atk * 0.6 - a.wind * 0.4;
        head.rotation.y = Math.sin(a.t * 1.3) * 0.15;
        hips.position.y = 0.95 + Math.abs(Math.sin(w)) * 0.03;
      },
    };
  };
  // The skeleton as bones (gfx.js): the same joints, and so the same walk and swing and the same places to be hit; only what hangs on
  // the joints is changed - a skull with its jaw, ribs, a spine, the long bones, a helmet on some, a sword, a shield on some.
  const skeletonPlain = B.skeleton;
  B.skeleton = function (root, M, opts) {
    const R = skeletonPlain(root, M, opts), K = G.GFX && G.GFX.bones ? G.GFX.bones() : null;
    if (!K) return R;
    const J = R.J, hips = J.spine.parent, arms = J.arms, L = J.L, shield = arms[0].hand.children.some((c) => c.isMesh);
    for (const n of [hips, J.spine, J.head, arms[0].sh, arms[0].el, arms[0].hand, arms[1].sh, arms[1].el, arms[1].hand, L[0].hip, L[0].kn, L[1].hip, L[1].kn]) for (let i = n.children.length - 1; i >= 0; i--) if (n.children[i].isMesh) n.remove(n.children[i]);
    const put = (parent, geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; parent.add(m); return m; };
    put(hips, K.pelvis, M.skin, 0, -0.01, 0);
    put(J.spine, K.lumbar, M.skin, 0, 0.0, -0.05); put(J.spine, K.chest, M.skin, 0, 0.2, 0.01); put(J.spine, K.neck, M.skin, 0, 0.535, -0.05);
    put(J.head, K.skull, M.skin, 0, -0.02, 0);
    const jaw = joint(J.head, 0, -0.008, 0); put(jaw, K.jaw, M.skin);
    for (const s of [-1, 1]) mesh(J.head, PG.sph, M.eye, 0.007, 0.007, 0.007, s * 0.031, 0.038, 0.054);
    if (opts.kit & 1) put(J.head, K.helmet, M.sec, 0, 0.048, -0.012, -0.08, 0, 0.04);
    for (let i = 0; i < 2; i++) { const a = arms[i], pos = i === 1; put(a.sh, pos ? K.humP : K.humN, M.skin); put(a.el, K.forearm, M.skin); put(a.hand, K.hand, M.skin, 0, 0, 0, 0, pos ? 0 : Math.PI, 0); }
    put(arms[1].hand, K.sword, M.sec, 0, -0.07, 0.03);
    if (shield) put(arms[0].hand, K.shield, M.sec, 0, -0.02, 0.06);
    for (let i = 0; i < 2; i++) { const l = L[i], pos = i === 1; put(l.hip, pos ? K.femP : K.femN, M.skin); put(l.kn, pos ? K.shinP : K.shinN, M.skin); put(l.kn, K.foot, M.skin, 0, -0.372, 0); }
    const an = R.animate;
    R.animate = function (a) { an(a); jaw.rotation.x = 0.05 + Math.max(0, a.atk || 0) * 0.4 + (a.wind || 0) * 0.25 + Math.max(0, Math.sin((a.t || 0) * 7.3) * Math.sin((a.t || 0) * 1.1) - 0.5) * 0.3; };
    return R;
  };
  // the slime: a heap of dark jelly that sags onto the floor and creeps - what it has taken still inside it (a skull, a few bones),
  // bubbles rising through it, a core that glows where a heart would be, a wet trail under it. No face. It squashes and stretches as
  // it did.
  B.slime = function (root, M) {
    const body = joint(root, 0, 0, 0);
    const FG = G.GFX && G.GFX.foeGeo, PP = G.Props.PG;
    const blob = mesh(body, (FG && FG('slime')) || PG.sph, M.skin, 0.62, 0.55, 0.62, 0, 0.55, 0);
    mesh(body, PG.sph, M.skin, 0.8, 0.03, 0.76, 0.05, 0.015, -0.03);                                                   // what it leaves on the floor
    for (const [x, z, r] of [[0.66, 0.32, 0.15], [-0.6, -0.42, 0.12], [-0.22, 0.74, 0.1], [0.3, -0.7, 0.08]]) mesh(body, PG.sph, M.skin, r, 0.025, r, x, 0.015, z);
    if (PP.skullB) { mesh(body, PP.skullB, M.tooth, 1.2, 1.2, 1.2, 0.13, 0.2, 0.2, -0.5, 0.7, 0.35); mesh(body, PP.skullD, M.dark, 1.2, 1.2, 1.2, 0.13, 0.2, 0.2, -0.5, 0.7, 0.35); }
    for (const [x, y, z, l, rx, rz] of [[-0.22, 0.3, 0.1, 0.36, 0.5, 1.1], [0.05, 0.62, -0.2, 0.3, -0.7, 0.4], [-0.12, 0.2, -0.25, 0.26, 1.3, -0.5], [0.25, 0.45, -0.05, 0.2, 0.2, -1.2]]) {
      const b = joint(body, x, y, z); b.rotation.set(rx, 0, rz);
      mesh(b, PG.cyl8, M.tooth, 0.014, l, 0.014); mesh(b, PG.sph, M.tooth, 0.026, 0.022, 0.026, 0, l / 2, 0); mesh(b, PG.sph, M.tooth, 0.024, 0.02, 0.024, 0, -l / 2, 0);
    }
    for (const [x, y, z, r] of [[0.2, 0.35, 0.15, 0.05], [-0.25, 0.6, -0.1, 0.04], [0.05, 0.8, -0.2, 0.035], [-0.1, 0.3, 0.3, 0.03], [0.3, 0.7, 0.1, 0.025], [-0.32, 0.4, 0.22, 0.02]]) mesh(body, PG.sph, M.sec, r, r, r, x, y, z);
    const core = mesh(body, PG.sph, M.eye, 0.055, 0.055, 0.055, 0, 0.5, 0);
    const face = joint(body, 0, 0.62, 0.45);
    return {
      J: { body, blob, face }, h: 1.1, r: 0.6,
      hits: [{ n: body, r: 0.25, part: 'head', o: V(0, 0.75, 0.25) }, { n: body, r: 0.55, part: 'body', o: V(0, 0.5, 0) }],
      orn: { head: face, back: body, backZ: [0, 0], backY: 0.95 },
      animate(a) {
        const s = Math.sin(a.walk * 0.9);
        const sq = 1 + s * 0.12 * a.mv + a.wind * 0.3 - a.atk * 0.2;
        blob.scale.set(0.62 / Math.sqrt(sq), 0.55 * sq, 0.62 / Math.sqrt(sq));
        blob.position.y = 0.55 * sq;
        core.position.y = 0.45 * sq + Math.sin(a.t * 2) * 0.05;
        face.position.y = 0.62 * sq;
        body.rotation.z = Math.sin(a.t * 2.2) * 0.05;
      },
    };
  };
  // the bat: a furred body with a ruff at the neck, a pug face with a folded nose and great ears; each wing an arm and three long
  // fingers with the skin stretched between them and scalloped at its edge. The wing's two joints are as they were.
  B.bat = function (root, M) {
    const body = joint(root, 0, 0, 0);
    mesh(body, PG.sph, M.skin, 0.17, 0.19, 0.27, 0, 0, -0.02);
    mesh(body, PG.sph, M.skin, 0.19, 0.17, 0.15, 0, 0.03, 0.14);             // chest
    mesh(body, PG.sph, M.skin, 0.15, 0.13, 0.11, 0, 0.09, 0.23);             // the ruff
    const head = joint(body, 0, 0.12, 0.26);
    mesh(head, PG.sph, M.skin, 0.115, 0.105, 0.115);
    mesh(head, PG.sph, M.skin, 0.06, 0.05, 0.06, 0, -0.03, 0.09);            // muzzle
    mesh(head, PG.sph, M.dark, 0.03, 0.035, 0.02, 0, 0.0, 0.14);             // the nose's leaf
    mesh(head, PG.box, M.dark, 0.07, 0.012, 0.03, 0, -0.065, 0.1);           // mouth
    for (const s of [-1, 1]) {
      mesh(head, PG.cone, M.skin, 0.055, 0.2, 0.022, s * 0.075, 0.15, -0.02, -0.15, 0, -s * 0.3);    // ears
      mesh(head, PG.cone, M.dark, 0.032, 0.14, 0.008, s * 0.075, 0.14, -0.005, -0.15, 0, -s * 0.3);  // their hollows
      mesh(head, PG.sph, M.eye, 0.02, 0.02, 0.016, s * 0.05, 0.03, 0.1);
      mesh(head, PG.cone, M.tooth, 0.008, 0.04, 0.008, s * 0.022, -0.08, 0.105, Math.PI);
    }
    const wings = [];
    for (const s of [-1, 1]) {
      const sh = joint(body, s * 0.15, 0.06, 0);
      mesh(sh, PG.cyl8, M.skin, 0.02, 0.46, 0.02, s * 0.23, 0, 0.1, 0, 0, Math.PI / 2);                 // the arm, along the wing's leading edge
      mesh(sh, PG.box, M.sec, 0.45, 0.01, 0.34, s * 0.24, 0, -0.07);                                    // the skin from arm to flank
      for (let i = 0; i < 3; i++) mesh(sh, PG.cone, M.sec, 0.075, 0.1, 0.006, s * (0.1 + i * 0.15), 0, -0.275, Math.PI / 2);   // its scalloped edge
      const tip = joint(sh, s * 0.46, 0, 0);
      mesh(tip, PG.sph, M.skin, 0.028, 0.028, 0.028);                                                   // the wrist, and its hooked thumb
      mesh(tip, PG.cone, M.dark, 0.012, 0.06, 0.012, 0, 0.01, 0.045, Math.PI / 2 - 0.4);
      for (let i = 0; i < 3; i++) {                                                                     // three fingers fanned out, skin between
        const a = 0.12 + i * 0.5, len = 0.46 - i * 0.07, dx = Math.cos(a) * len, dz = -Math.sin(a) * len + (i === 0 ? 0.05 : 0);
        mesh(tip, PG.cyl8, M.skin, 0.011, len, 0.011, s * dx / 2, 0, dz / 2 + (i === 0 ? 0.05 : 0), Math.PI / 2, 0, -s * (Math.PI / 2 - Math.atan2(-dz, dx)));
      }
      mesh(tip, PG.box, M.sec, 0.43, 0.008, 0.3, s * 0.215, 0, -0.1);
      for (let i = 0; i < 3; i++) mesh(tip, PG.cone, M.sec, 0.07, 0.09, 0.005, s * (0.08 + i * 0.14), 0, -0.285, Math.PI / 2);
      wings.push({ sh, tip, s });
    }
    const L = [leg(body, M, -0.08, -0.15, -0.1, 0.25, 0.03), leg(body, M, 0.08, -0.15, -0.1, 0.25, 0.03)];
    return {
      J: { body, head, wings }, h: 0.8, r: 0.45, fly: true,
      hits: [{ n: head, r: 0.14, part: 'head' }, { n: body, r: 0.27, part: 'body' }, { n: wings[0].sh, r: 0.25, part: 'body', o: V(-0.3, 0, 0) }, { n: wings[1].sh, r: 0.25, part: 'body', o: V(0.3, 0, 0) }],
      orn: { head, back: body, backZ: [0, 0], backY: 0.18 },
      animate(a) {
        const f = Math.sin(a.t * (a.atk > 0 ? 10 : 16));
        for (const wg of wings) { wg.sh.rotation.z = wg.s * (f * 0.8 - 0.1) * (1 - a.atk * 0.7); wg.tip.rotation.z = wg.s * f * 0.5; }
        body.rotation.x = 0.3 + a.atk * 0.6 - a.flinch * 0.5;
        body.position.y = Math.sin(a.t * 16) * 0.04;
      },
    };
  };
  // the spider: a great hunting spider - a swollen abdomen with its mark and spinnerets, a low shield of a fore-body, eight eyes in two
  // rows, heavy jaws that carry the fangs, two feelers; each leg a hip-ball, a thick thigh, a knee, a thin shin tapering to a claw.
  // The legs' joints (hip, thigh, knee) and the gait are as they were.
  B.spider = function (root, M) {
    const body = joint(root, 0, 0.5, 0);
    const abd = mesh(body, PG.sph, M.skin, 0.36, 0.3, 0.46, 0, 0.14, -0.47);
    mesh(body, PG.sph, M.sec, 0.1, 0.03, 0.2, 0, 0.42, -0.5);                 // its mark: an hourglass, two lobes
    mesh(body, PG.sph, M.sec, 0.07, 0.03, 0.1, 0, 0.4, -0.3);
    for (const s of [-1, 1]) mesh(body, PG.cone, M.skin, 0.035, 0.1, 0.035, s * 0.05, 0.05, -0.92, -Math.PI / 2 - 0.3);   // spinnerets
    mesh(body, PG.sph, M.skin, 0.1, 0.09, 0.1, 0, 0.06, -0.08);               // the waist
    const head = joint(body, 0, 0.05, 0.15);
    mesh(head, PG.sph, M.skin, 0.24, 0.15, 0.27, 0, 0.0, -0.02);              // the fore-body's shield
    mesh(head, PG.sph, M.skin, 0.15, 0.11, 0.13, 0, 0.05, 0.15);              // the face
    for (let i = 0; i < 8; i++) { const row = i < 4 ? 0 : 1, k = (i % 4) - 1.5; mesh(head, PG.sph, M.eye, row ? 0.014 : 0.021, row ? 0.014 : 0.021, 0.014, k * (row ? 0.075 : 0.055), 0.1 + row * 0.045, 0.255 - row * 0.05 - Math.abs(k) * 0.012); }
    const fangs = [];
    for (const s of [-1, 1]) {
      const f = joint(head, s * 0.07, -0.08, 0.2);
      mesh(f, PG.sph, M.skin, 0.05, 0.075, 0.055, 0, 0.0, 0.03);              // the jaw
      mesh(f, PG.cone, M.dark, 0.025, 0.13, 0.025, 0, -0.1, 0.035, Math.PI - 0.25);
      fangs.push(f);
      mesh(head, PG.cyl8, M.skin, 0.022, 0.2, 0.022, s * 0.15, -0.03, 0.27, 1.1, 0, -s * 0.25);   // feelers
    }
    const legs = [];
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const hip = joint(body, s * 0.18, 0.02, 0.2 - i * 0.14);
      hip.rotation.y = s * (0.6 - i * 0.4) + (s < 0 ? Math.PI : 0);
      mesh(hip, PG.sph, M.skin, 0.05, 0.05, 0.05);
      const up = joint(hip, 0, 0, 0); up.rotation.z = 0.7;
      mesh(up, PG.cyl8, M.skin, 0.036, 0.55, 0.036, 0.27, 0, 0, 0, 0, Math.PI / 2);
      mesh(up, PG.sph, M.skin, 0.045, 0.045, 0.045, 0.1, 0, 0);
      const kn = joint(up, 0.55, 0, 0); kn.rotation.z = -1.9;
      mesh(kn, PG.sph, M.skin, 0.042, 0.042, 0.042);
      mesh(kn, PG.cyl8, M.skin, 0.024, 0.5, 0.024, 0.25, 0, 0, 0, 0, Math.PI / 2);
      mesh(kn, PG.cone, M.dark, 0.022, 0.17, 0.022, 0.57, 0, 0, 0, 0, -Math.PI / 2);     // the foot's claw
      for (const b of [0.14, 0.3, 0.42]) mesh(kn, PG.cone, M.dark, 0.006, 0.05, 0.006, b, 0.03, 0, 0, 0, -0.5);   // bristles
      legs.push({ hip, up, kn, ph: i * 1.3 + (s > 0 ? Math.PI : 0) });
    }
    return {
      J: { body, head, legs, fangs }, h: 0.8, r: 0.6,
      hits: [{ n: head, r: 0.22, part: 'head' }, { n: body, r: 0.4, part: 'body', o: V(0, 0.12, -0.45) }],
      orn: { head, back: body, backZ: [-0.6, -0.3], backY: 0.42 },
      animate(a) {
        for (const l of legs) { const s = Math.sin(a.walk * 1.6 + l.ph); l.up.rotation.z = 0.7 + Math.max(0, s) * 0.35 * a.mv; l.hip.rotation.x = s * 0.25 * a.mv; }
        body.position.y = 0.5 - a.wind * 0.2 + Math.sin(a.walk * 3.2) * 0.02;
        body.rotation.x = -a.wind * 0.3 + a.atk * 0.3;
        fangs[0].rotation.z = 0.3 + Math.sin(a.t * 8) * 0.2 + a.atk * 0.5; fangs[1].rotation.z = -0.3 - Math.sin(a.t * 8) * 0.2 - a.atk * 0.5;
        abd.position.y = 0.12 + Math.sin(a.t * 3) * 0.02;
      },
    };
  };
  // the brute: a great stooping ogre - a barrel of ribs over a gut, slabs of chest and back, a neck sunk between heaped shoulders, a
  // heavy brow and an undershot jaw with tusks, long arms thick at the forearm, big hands and feet with their toes. A loincloth of hide
  // with a belt; a club that is a tree's limb, bound with iron. Laid down as masses and melted into one hide joint by joint (gfx.js).
  B.brute = function (root, M) {
    const hips = joint(root, 0, 1.25, 0);
    mesh(hips, PG.sph, M.skin, 0.47, 0.34, 0.39);
    mesh(hips, PG.sph, M.skin, 0.4, 0.3, 0.3, 0, 0.12, 0.2);                 // the gut hanging over the belt
    mesh(hips, PG.cyl, M.sec, 0.5, 0.11, 0.43, 0, 0.0, 0.02);                // belt
    mesh(hips, PG.box, M.sec, 0.42, 0.5, 0.05, 0, -0.3, 0.36, -0.12); mesh(hips, PG.box, M.sec, 0.5, 0.42, 0.05, 0, -0.26, -0.36, 0.1);   // the hide, front and back
    mesh(hips, PG.box, M.dark, 0.12, 0.13, 0.04, 0, 0.0, 0.445);             // buckle
    const torso = joint(hips, 0, 0.2, 0);
    mesh(torso, PG.sph, M.skin, 0.56, 0.5, 0.44, 0, 0.42, 0.04);             // ribs
    mesh(torso, PG.sph, M.skin, 0.43, 0.36, 0.4, 0, 0.08, 0.17);             // belly
    for (const s of [-1, 1]) { mesh(torso, PG.sph, M.skin, 0.27, 0.2, 0.17, s * 0.24, 0.6, 0.33); mesh(torso, PG.sph, M.skin, 0.3, 0.3, 0.2, s * 0.27, 0.62, -0.26); mesh(torso, PG.sph, M.skin, 0.3, 0.22, 0.27, s * 0.38, 0.86, -0.04); } // chest, back, the heap of the shoulder
    mesh(torso, PG.sph, M.skin, 0.2, 0.2, 0.2, 0, 0.9, 0.14);                // neck
    const head = joint(torso, 0, 1.0, 0.25);
    mesh(head, PG.sph, M.skin, 0.215, 0.2, 0.235, 0, 0.02, -0.01);           // skull
    mesh(head, PG.box, M.skin, 0.34, 0.075, 0.13, 0, 0.065, 0.17, 0.3);      // brow
    mesh(head, PG.sph, M.skin, 0.075, 0.07, 0.085, 0, -0.025, 0.225);        // nose
    mesh(head, PG.box, M.skin, 0.3, 0.14, 0.22, 0, -0.145, 0.09);            // jaw
    mesh(head, PG.box, M.skin, 0.22, 0.07, 0.1, 0, -0.165, 0.2);             // chin, thrust out
    mesh(head, PG.box, M.dark, 0.17, 0.014, 0.03, 0, -0.085, 0.212);         // the line of the mouth
    for (const s of [-1, 1]) {
      mesh(head, PG.sph, M.eye, 0.026, 0.02, 0.016, s * 0.09, 0.022, 0.2);
      mesh(head, PG.cone, M.tooth, 0.034, 0.15, 0.034, s * 0.105, -0.045, 0.2, 0.2, 0, s * 0.12);   // tusks
      mesh(head, PG.sph, M.skin, 0.045, 0.085, 0.03, s * 0.215, 0.0, -0.01, 0, 0, s * 0.25);        // ears
    }
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = joint(torso, s * 0.62, 0.7, 0);
      mesh(sh, PG.sph, M.skin, 0.24, 0.25, 0.25);
      mesh(sh, PG.sph, M.skin, 0.155, 0.36, 0.165, 0, -0.33, 0);             // upper arm
      const el = joint(sh, 0, -0.68, 0);
      mesh(el, PG.sph, M.skin, 0.15, 0.2, 0.16, 0, -0.14, 0.01);             // the swell of the forearm
      mesh(el, PG.cyl8, M.skin, 0.1, 0.5, 0.105, 0, -0.38, 0);
      mesh(el, PG.cyl, M.sec, 0.118, 0.13, 0.122, 0, -0.52, 0);              // a bracer of hide
      const hand = joint(el, 0, -0.66, 0);
      mesh(hand, PG.sph, M.skin, 0.14, 0.12, 0.155);
      for (let i = 0; i < 4; i++) mesh(hand, PG.sph, M.skin, 0.042, 0.075, 0.048, (i - 1.5) * 0.068, -0.1, 0.07);    // knuckles and fingers, curled
      mesh(hand, PG.sph, M.skin, 0.045, 0.06, 0.07, -s * 0.13, -0.03, 0.08);                                        // thumb
      arms.push({ sh, el, hand });
    }
    const club = joint(arms[1].hand, 0, 0, 0);
    mesh(club, PG.cyl, M.sec, 0.055, 0.9, 0.06, 0, 0, 0.4, Math.PI / 2);
    mesh(club, PG.cyl, M.sec, 0.15, 0.5, 0.17, 0, 0, 0.85, Math.PI / 2);
    mesh(club, PG.sph, M.sec, 0.16, 0.14, 0.17, 0, 0, 1.1); mesh(club, PG.sph, M.sec, 0.07, 0.06, 0.07, 0, 0, -0.06);       // its knotted head, the butt
    for (const z of [0.66, 1.02]) mesh(club, PG.cyl, M.dark, 0.165, 0.045, 0.185, 0, 0, z, Math.PI / 2);                 // iron bands
    for (let i = 0; i < 6; i++) mesh(club, PG.cone, M.dark, 0.035, 0.13, 0.035, Math.cos(i * 1.047) * 0.17, Math.sin(i * 1.047) * 0.17, 0.78 + (i % 2) * 0.16, 0, 0, i * 1.047 - Math.PI / 2);
    // a leg: a heavy thigh, a calf, a broad foot with its toes (the joints the walk works are the hip and the knee, as before)
    const bleg = (x) => {
      const len = 1.1, hip = joint(hips, x, -0.2, 0);
      mesh(hip, PG.sph, M.skin, 0.2, 0.36, 0.22, 0, -len * 0.24, 0.0);
      const kn = joint(hip, 0, -len * 0.5, 0);
      mesh(kn, PG.sph, M.skin, 0.15, 0.24, 0.17, 0, -0.18, -0.03);           // calf
      mesh(kn, PG.cyl8, M.skin, 0.1, len * 0.42, 0.11, 0, -len * 0.27, 0);
      mesh(kn, PG.sph, M.skin, 0.15, 0.085, 0.24, 0, -len * 0.5 + 0.07, 0.09);   // foot
      for (let i = 0; i < 3; i++) mesh(kn, PG.sph, M.skin, 0.05, 0.05, 0.07, (i - 1) * 0.085, -len * 0.5 + 0.05, 0.31);
      return { hip, kn };
    };
    const L = [bleg(-0.3), bleg(0.3)];
    return {
      J: { hips, torso, head, arms, L, club }, h: 3.0, r: 0.95,
      hits: [{ n: head, r: 0.28, part: 'head' }, { n: torso, r: 0.62, part: 'body', o: V(0, 0.4, 0.05) }, { n: hips, r: 0.48, part: 'body' }, { n: L[0].hip, r: 0.25, part: 'body', o: V(0, -0.5, 0) }, { n: L[1].hip, r: 0.25, part: 'body', o: V(0, -0.5, 0) }],
      orn: { head, back: torso, backZ: [-0.3, -0.2], backY: 0.9 },
      animate(a) {
        const w = a.walk * 0.8;
        L[0].hip.rotation.x = Math.sin(w) * 0.5 * a.mv; L[1].hip.rotation.x = -Math.sin(w) * 0.5 * a.mv;
        L[0].kn.rotation.x = Math.max(0, Math.sin(w)) * 0.6 * a.mv; L[1].kn.rotation.x = Math.max(0, -Math.sin(w)) * 0.6 * a.mv;
        arms[0].sh.rotation.x = -Math.sin(w) * 0.4 * a.mv - a.wind * 2.5 + a.atk * 3;
        arms[1].sh.rotation.x = Math.sin(w) * 0.4 * a.mv - a.wind * 2.8 + a.atk * 3.4;
        arms[0].sh.rotation.z = 0.15; arms[1].sh.rotation.z = -0.15;
        torso.rotation.x = 0.15 - a.wind * 0.35 + a.atk * 0.6 - a.flinch * 0.2;
        torso.rotation.z = Math.sin(w) * 0.06 * a.mv;
        hips.position.y = 1.25 + Math.abs(Math.sin(w)) * 0.06 - a.atk * 0.25;
      },
    };
  };
  // gargoyle: a crouching stone fiend held aloft by heavy wings; it picks up a stone and throws it
  // the gargoyle: a carved beast of stone, crouched forward - a deep chest and a hollow belly, a hound's skull with a heavy brow, a
  // beaked snout, two ribbed horns; a wing of three stone fingers with the web between them; arms with talons, bent haunches, a tail
  // of joints ending in a barb. Its edges stay those of cut stone. Joints, flight and what a shot hits as before.
  B.gargoyle = function (root, M) {
    const body = joint(root, 0, 0.2, 0);
    mesh(body, PG.sph, M.skin, 0.25, 0.27, 0.22, 0, 0.2, 0.06, 0.35);        // chest
    mesh(body, PG.sph, M.skin, 0.19, 0.2, 0.18, 0, -0.03, -0.05, 0.35);      // belly
    mesh(body, PG.box, M.skin, 0.36, 0.1, 0.24, 0, 0.36, 0.0, 0.35);         // the yoke of the shoulders
    for (let i = 0; i < 4; i++) mesh(body, PG.box, M.sec, 0.06, 0.07, 0.07, 0, 0.36 - i * 0.12, -0.2 + i * 0.03, 0.35 + 0.78);   // the spine's knobs
    mesh(body, PG.box, M.sec, 0.4, 0.07, 0.3, 0, -0.14, 0.02, 0.35);         // a girdle
    const head = joint(body, 0, 0.42, 0.2);
    mesh(head, PG.sph, M.skin, 0.15, 0.14, 0.17, 0, 0.0, -0.02);
    mesh(head, PG.box, M.skin, 0.27, 0.07, 0.12, 0, 0.07, 0.1, 0.35);        // brow
    mesh(head, PG.box, M.skin, 0.15, 0.1, 0.2, 0, -0.04, 0.17);              // snout
    mesh(head, PG.cone, M.skin, 0.06, 0.12, 0.05, 0, -0.03, 0.31, Math.PI / 2 + 0.5);   // its hooked end
    mesh(head, PG.box, M.skin, 0.13, 0.05, 0.18, 0, -0.12, 0.13);            // jaw
    mesh(head, PG.box, M.dark, 0.1, 0.012, 0.15, 0, -0.092, 0.15);
    for (const s of [-1, 1]) {
      mesh(head, PG.cone, M.sec, 0.05, 0.2, 0.05, s * 0.11, 0.18, -0.04, -0.5, 0, s * 0.35);
      mesh(head, PG.cone, M.sec, 0.03, 0.16, 0.03, s * 0.155, 0.3, -0.13, -1.1, 0, s * 0.3);
      mesh(head, PG.box, M.eye, 0.05, 0.022, 0.016, s * 0.07, 0.03, 0.16);
      mesh(head, PG.cone, M.skin, 0.04, 0.13, 0.02, s * 0.17, 0.06, -0.03, 0, 0, -s * 1.1);     // ears
      mesh(head, PG.cone, M.tooth, 0.012, 0.045, 0.012, s * 0.045, -0.085, 0.24, Math.PI);
    }
    const wings = [];
    for (const s of [-1, 1]) {
      const sh = joint(body, s * 0.22, 0.25, -0.15);
      mesh(sh, PG.box, M.skin, 0.65, 0.06, 0.07, s * 0.32, 0, 0);            // the arm of the wing
      mesh(sh, PG.sph, M.skin, 0.07, 0.07, 0.07, 0, 0, 0);
      mesh(sh, PG.box, M.sec, 0.6, 0.016, 0.46, s * 0.32, -0.01, -0.25);
      for (let i = 0; i < 3; i++) mesh(sh, PG.cone, M.sec, 0.1, 0.13, 0.008, s * (0.14 + i * 0.2), -0.01, -0.5, Math.PI / 2);
      const tip = joint(sh, s * 0.64, 0, 0);
      mesh(tip, PG.sph, M.skin, 0.055, 0.055, 0.055);
      mesh(tip, PG.cone, M.dark, 0.02, 0.1, 0.02, 0, 0.03, 0.07, Math.PI / 2 - 0.5);            // the thumb's hook
      for (let i = 0; i < 3; i++) { const a = 0.1 + i * 0.42, len = 0.56 - i * 0.07; mesh(tip, PG.box, M.skin, len, 0.035, 0.035, s * Math.cos(a) * len / 2, 0, -Math.sin(a) * len / 2, 0, s * a, 0); }
      mesh(tip, PG.box, M.sec, 0.52, 0.014, 0.42, s * 0.26, -0.01, -0.22);
      for (let i = 0; i < 3; i++) mesh(tip, PG.cone, M.sec, 0.09, 0.12, 0.007, s * (0.1 + i * 0.17), -0.01, -0.45, Math.PI / 2);
      wings.push({ sh, tip, s });
    }
    const arms = [];
    for (const s of [-1, 1]) {
      const a = joint(body, s * 0.28, 0.2, 0.15);
      mesh(a, PG.sph, M.skin, 0.075, 0.075, 0.075);
      mesh(a, PG.box, M.skin, 0.09, 0.22, 0.1, 0, -0.1, 0.02, 0.4); mesh(a, PG.box, M.skin, 0.075, 0.2, 0.08, 0, -0.27, 0.1, 0.1);
      mesh(a, PG.sph, M.skin, 0.06, 0.05, 0.07, 0, -0.38, 0.12);
      for (let i = 0; i < 3; i++) mesh(a, PG.cone, M.dark, 0.014, 0.07, 0.014, (i - 1) * 0.035, -0.43, 0.16, Math.PI - 0.6);
      arms.push(a);
    }
    // the stone in its right hand: the very model the thrown one uses (same scale, so what you see is what hits)
    const rock = mesh(arms[1], PG.dode, G.world.mats.rock, 0.26, 0.26, 0.26, 0, -0.42, 0.1); rock.visible = false;
    let relT = null; // when the throw was released (the arm swings through from there)
    const gleg = (x) => {
      const len = 0.35, hip = joint(body, x, -0.2, 0);
      mesh(hip, PG.sph, M.skin, 0.08, 0.12, 0.1, 0, -len * 0.2, 0.02);       // haunch
      const kn = joint(hip, 0, -len * 0.5, 0);
      mesh(kn, PG.box, M.skin, 0.055, len * 0.5, 0.06, 0, -len * 0.25, -0.01);
      mesh(kn, PG.box, M.skin, 0.085, 0.04, 0.13, 0, -len * 0.5 + 0.02, 0.035);
      for (let i = 0; i < 3; i++) mesh(kn, PG.cone, M.dark, 0.012, 0.06, 0.012, (i - 1) * 0.03, -len * 0.5 + 0.015, 0.12, Math.PI / 2 + 0.4);
      return { hip, kn };
    };
    const L = [gleg(-0.14), gleg(0.14)];
    const tail = joint(body, 0, -0.1, -0.25);
    for (let i = 0; i < 4; i++) mesh(tail, PG.box, M.sec, 0.055 - i * 0.008, 0.055 - i * 0.008, 0.2, 0, -i * 0.05, -0.1 - i * 0.18, 0.3);
    mesh(tail, PG.cone, M.sec, 0.06, 0.12, 0.016, 0, -0.22, -0.84, -Math.PI / 2 - 0.3);          // the barb
    return {
      J: { body, head, wings, rock }, h: 1.4, r: 0.6, fly: true,
      hits: [{ n: head, r: 0.2, part: 'head' }, { n: body, r: 0.38, part: 'body', o: V(0, 0.1, 0) }, { n: wings[0].sh, r: 0.25, part: 'body', o: V(-0.4, 0, -0.2) }, { n: wings[1].sh, r: 0.25, part: 'body', o: V(0.4, 0, -0.2) }],
      orn: { head, back: body, backZ: [-0.2, 0.1], backY: 0.35 },
      animate(a) {
        const f = Math.sin(a.t * (a.wind > 0 ? 4 : 7));
        for (const wg of wings) { wg.sh.rotation.z = wg.s * (f * 0.7 + 0.15); wg.tip.rotation.z = wg.s * f * 0.45; }
        head.rotation.x = -a.wind * 0.4 + a.flinch * 0.5;
        arms.forEach((ar, i) => { ar.rotation.x = -0.3 - a.atk * 0.8 + Math.sin(a.t * 3 + i) * 0.1; });
        // the right arm cocks the stone back over its shoulder while it winds up, then whips it forward at the release
        if (a.wind > 0.02) { rock.visible = true; rock.scale.setScalar(0.26 * Math.min(1, a.wind * 3)); arms[1].rotation.x = -0.3 - Math.min(1, a.wind * 1.15) * 3.0; relT = null; }
        else { rock.visible = false; if (a.atk >= 1 && relT === null) relT = a.t; if (a.atk <= 0) relT = null; if (relT !== null) arms[1].rotation.x = -3.3 + Math.min(1, (a.t - relT) / 0.12) * 2.9; }
        body.position.y = 0.2 + Math.sin(a.t * 3.5) * 0.08;
      },
    };
  };
  B.eye = function (root, M) {
    const body = joint(root, 0, 0, 0);
    const FG = G.GFX && G.GFX.foeGeo; // (a finely turned ball, a ring round the iris, tentacles that taper with a knuckle at each joint: gfx.js)
    const ball = mesh(body, (FG && FG('ball')) || PG.sph, M.skin, 0.62, 0.6, 0.6);
    if (FG) mesh(body, PG.torus, M.dark, 0.31, 0.31, 0.12, 0, 0, 0.555);
    const iris = mesh(body, PG.sph, M.sec, 0.32, 0.32, 0.12, 0, 0, 0.53);
    const pupil = mesh(body, PG.sph, M.eye, 0.13, 0.15, 0.06, 0, 0, 0.63);
    const lidT = joint(body, 0, 0, 0); mesh(lidT, PG.sph, M.sec, 0.65, 0.35, 0.62, 0, 0.32, -0.03);
    const tent = [];
    for (let i = 0; i < 6; i++) {
      const a0 = i / 6 * Math.PI * 2;
      let j = joint(body, Math.cos(a0) * 0.35, -0.45, Math.sin(a0) * 0.35);
      const segs = [];
      for (let k = 0; k < 4; k++) { const tr = 0.06 - k * 0.012; mesh(j, (FG && FG('taper')) || PG.cyl8, M.sec, tr, 0.28, tr, 0, -0.14, 0); if (FG) mesh(j, PG.sph, M.sec, tr, tr, tr); segs.push(j); j = joint(j, 0, -0.27, 0); }
      tent.push({ segs, ph: i });
    }
    return {
      J: { body, iris, pupil, lidT, tent }, h: 1.2, r: 0.62, fly: true,
      hits: [{ n: body, r: 0.24, part: 'head', o: V(0, 0, 0.5) }, { n: body, r: 0.6, part: 'body' }],
      orn: { head: body, back: body, backZ: [-0.3, 0], backY: 0.5 },
      animate(a) {
        for (const t of tent) t.segs.forEach((s, k) => { s.rotation.x = Math.sin(a.t * 2.5 + t.ph + k * 0.8) * 0.35; s.rotation.z = Math.cos(a.t * 2 + t.ph + k) * 0.3; });
        pupil.scale.set(0.13 * (1 - a.wind * 0.6), 0.15 * (1 + a.wind * 0.3), 0.06);
        lidT.rotation.x = -0.2 + Math.max(0, Math.sin(a.t * 0.7) > 0.98 ? 0.6 : 0) - a.wind * 0.3 + a.flinch * 0.6;
        body.position.y = Math.sin(a.t * 1.5) * 0.08;
      },
    };
  };
  B.beetle = function (root, M) {
    const body = joint(root, 0, 0.6, 0);
    // (two ribbed wing-cases with the seam between them, a broad shield before them, a flat belly; a small head under a curved horn,
    // heavy jaws, feelers; six legs of three joints with spurs)
    mesh(body, PG.sph, M.skin, 0.68, 0.44, 0.84, 0, 0.1, -0.2);
    mesh(body, PG.sph, M.skin, 0.58, 0.36, 0.42, 0, 0.1, 0.52);                                                         // the shield
    mesh(body, PG.sph, M.dark, 0.6, 0.16, 0.95, 0, -0.14, -0.05);                                                       // belly
    mesh(body, PG.box, M.dark, 0.022, 0.1, 1.3, 0, 0.5, -0.25); mesh(body, PG.box, M.dark, 1.0, 0.1, 0.03, 0, 0.42, 0.24);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) mesh(body, PG.sph, M.dark, 0.018, 0.02, 0.6 - i * 0.07, s * (0.16 + i * 0.16), 0.455 - i * i * 0.04, -0.22, -0.02 - i * 0.012);   // ribs of the wing-cases
    const head = joint(body, 0, 0.0, 0.85);
    mesh(head, PG.sph, M.skin, 0.34, 0.24, 0.3);
    mesh(head, PG.cone, M.sec, 0.12, 0.4, 0.12, 0, 0.22, 0.22, 0.6); mesh(head, PG.cone, M.sec, 0.075, 0.34, 0.075, 0, 0.5, 0.36, -0.15);   // the horn, bent back at its end
    for (const s of [-1, 1]) mesh(head, PG.cyl8, M.dark, 0.014, 0.34, 0.014, s * 0.2, 0.06, 0.38, 1.2, 0, -s * 0.5);    // feelers
    const mand = [];
    for (const s of [-1, 1]) { const m = joint(head, s * 0.22, -0.1, 0.25); mesh(m, PG.cone, M.dark, 0.06, 0.32, 0.06, s * 0.05, 0, 0.12, Math.PI / 2, 0, s * 0.4); mand.push(m); mesh(head, PG.sph, M.eye, 0.05, 0.05, 0.04, s * 0.24, 0.08, 0.2); }
    const legs = [];
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const hip = joint(body, s * 0.55, -0.1, 0.35 - i * 0.4); hip.rotation.y = s < 0 ? Math.PI : 0;
      const up = joint(hip, 0, 0, 0); up.rotation.z = 0.5;
      mesh(up, PG.sph, M.dark, 0.07, 0.07, 0.07); mesh(up, PG.sph, M.dark, 0.24, 0.055, 0.06, 0.22, 0, 0);
      const kn = joint(up, 0.45, 0, 0); kn.rotation.z = -1.6;
      mesh(kn, PG.sph, M.dark, 0.055, 0.055, 0.055); mesh(kn, PG.cyl8, M.dark, 0.03, 0.5, 0.03, 0.25, 0, 0, 0, 0, Math.PI / 2);
      for (const b of [0.2, 0.36]) mesh(kn, PG.cone, M.dark, 0.012, 0.07, 0.012, b, 0.035, 0, 0, 0, -0.5);
      mesh(kn, PG.cone, M.dark, 0.026, 0.14, 0.026, 0.56, 0, 0, 0, 0, -Math.PI / 2);
      legs.push({ up, hip, ph: i * 2 + (s > 0 ? Math.PI : 0) });
    }
    return {
      J: { body, head, mand, legs }, h: 1.3, r: 0.95,
      hits: [{ n: head, r: 0.3, part: 'head' }, { n: body, r: 0.7, part: 'body', o: V(0, 0.1, -0.1) }, { n: body, r: 0.5, part: 'body', o: V(0, 0.1, -0.75) }],
      orn: { head, back: body, backZ: [-0.6, 0.3], backY: 0.5 },
      animate(a) {
        for (const l of legs) { const s = Math.sin(a.walk * 1.4 + l.ph); l.up.rotation.z = 0.5 + Math.max(0, s) * 0.3 * a.mv; l.hip.rotation.x = s * 0.3 * a.mv; }
        mand[0].rotation.y = 0.3 + Math.sin(a.t * 6) * 0.15 + a.atk * 0.5; mand[1].rotation.y = -mand[0].rotation.y;
        body.rotation.x = -a.wind * 0.15 + (a.stunned ? 0.3 : 0);
        head.rotation.x = a.wind * 0.3;
        body.position.y = 0.6 + Math.sin(a.walk * 2.8) * 0.02;
      },
    };
  };
  B.wraith = function (root, M) {
    const body = joint(root, 0, 1.2, 0);
    // (a shroud hanging in folds from stooped shoulders, a deep hood with a skull far back in it, two points of light for eyes)
    const FGw = G.GFX && G.GFX.foeGeo, PPw = G.Props.PG;
    const robe = mesh(body, (FGw && FGw('robe')) || PG.cone, M.skin, 0.5, 1.5, 0.45, 0, -0.35, 0);
    mesh(body, PG.sph, M.skin, 0.4, 0.2, 0.24, 0, 0.32, -0.03); mesh(body, PG.sph, M.skin, 0.26, 0.24, 0.24, 0, 0.42, -0.14);     // shoulders, the hood's fall
    const head = joint(body, 0, 0.55, 0.05);
    mesh(head, PG.sph, M.skin, 0.25, 0.27, 0.26, 0, 0.0, -0.03);
    mesh(head, PG.cone, M.skin, 0.17, 0.3, 0.17, 0, 0.24, -0.14, -0.8);
    mesh(head, PG.sph, M.dark, 0.18, 0.21, 0.12, 0, -0.03, 0.15);
    if (PPw.skullB) { mesh(head, PPw.skullB, M.tooth, 1.25, 1.25, 1.1, 0, -0.17, 0.04); mesh(head, PPw.skullD, M.dark, 1.25, 1.25, 1.1, 0, -0.17, 0.04); }
    for (const s of [-1, 1]) mesh(head, PG.sph, M.eye, 0.016, 0.016, 0.014, s * 0.045, -0.047, 0.165);
    const rags = [];
    for (let i = 0; i < 8; i++) { const a0 = i / 8 * Math.PI * 2; const r = joint(body, Math.cos(a0) * 0.42, -1.0, Math.sin(a0) * 0.38); mesh(r, PG.box, M.skin, 0.15, 0.6, 0.02, 0, -0.25, 0, 0, -a0); rags.push(r); }
    const arms = [];
    for (const s of [-1, 1]) { const sh = joint(body, s * 0.35, 0.25, 0.05); mesh(sh, PG.cone, M.skin, 0.12, 0.6, 0.12, 0, -0.25, 0); const hand = joint(sh, 0, -0.55, 0.05); for (let k = 0; k < 4; k++) mesh(hand, PG.box, M.sec, 0.012, 0.15, 0.012, (k - 1.5) * 0.025, -0.06, 0, 0.2); arms.push({ sh, hand }); }
    return {
      J: { body, head, rags, arms }, h: 2.1, r: 0.45, hover: true,
      hits: [{ n: head, r: 0.22, part: 'head' }, { n: body, r: 0.42, part: 'body', o: V(0, -0.15, 0) }, { n: body, r: 0.35, part: 'body', o: V(0, -0.8, 0) }],
      orn: { head, back: body, backZ: [-0.2, -0.2], backY: 0.3 },
      animate(a) {
        body.position.y = 1.2 + Math.sin(a.t * 1.8) * 0.12;
        rags.forEach((r, i) => { r.rotation.x = Math.sin(a.t * 3 + i) * 0.3 - a.mv * 0.4; });
        arms[0].sh.rotation.x = -0.3 - a.wind * 1.8 + a.atk * 2; arms[1].sh.rotation.x = -0.3 - a.wind * 1.8 + a.atk * 2;
        arms[0].sh.rotation.z = 0.2 + a.wind * 0.5; arms[1].sh.rotation.z = -0.2 - a.wind * 0.5;
        body.rotation.x = a.mv * 0.25 - a.flinch * 0.4;
        robe.scale.y = 1.5 + Math.sin(a.t * 2) * 0.05;
      },
    };
  };
  // the mushroom: a grave-fungus as tall as a man - a domed cap with its rim rolled under and gills beneath, warts over it, a stalk
  // swollen at the foot with a torn ring; a face sunk into the stalk under the cap's shadow. The cap still swells and flattens as it did.
  B.mushroom = function (root, M) {
    const FG = G.GFX && G.GFX.foeGeo;
    const body = joint(root, 0, 0, 0);
    const stem = joint(body, 0, 0.3, 0);
    mesh(stem, (FG && FG('stem')) || PG.cyl, M.sec, 0.25, 0.9, 0.25, 0, 0.45, 0);
    const cap = joint(stem, 0, 0.95, 0);
    const capM = mesh(cap, (FG && FG('cap')) || PG.sph, M.skin, 0.75, 0.42, 0.75, 0, 0.1, 0);
    if (!FG) mesh(cap, PG.cyl, M.sec, 0.68, 0.04, 0.68, 0, -0.05, 0);
    for (let i = 0; i < 11; i++) { const a0 = i * 2.3, rr = 0.16 + (i % 4) * 0.13, sz = 0.035 + (i % 3) * 0.018; mesh(cap, PG.sph, M.tooth, sz, sz * 0.45, sz, Math.cos(a0) * rr, 0.36 - rr * rr * 0.42, Math.sin(a0) * rr, -Math.sin(a0) * rr, 0, Math.cos(a0) * rr); }
    for (const s of [-1, 1]) { mesh(stem, PG.sph, M.dark, 0.05, 0.055, 0.03, s * 0.09, 0.7, 0.19); mesh(stem, PG.sph, M.eye, 0.022, 0.026, 0.018, s * 0.09, 0.695, 0.205); }   // eyes, deep in their hollows
    mesh(stem, PG.box, M.dark, 0.15, 0.035, 0.03, 0, 0.56, 0.2); for (let i = 0; i < 4; i++) mesh(stem, PG.cone, M.tooth, 0.012, 0.035, 0.012, (i - 1.5) * 0.035, 0.565, 0.215, i % 2 ? 0 : Math.PI);
    const roots = [];
    for (let i = 0; i < 4; i++) { const r = joint(body, Math.cos(i * 1.57 + 0.78) * 0.22, 0.3, Math.sin(i * 1.57 + 0.78) * 0.22); mesh(r, PG.cone, M.sec, 0.07, 0.35, 0.07, 0, -0.15, 0, Math.PI); roots.push(r); }
    return {
      J: { stem, cap, capM, roots }, h: 1.6, r: 0.6,
      hits: [{ n: cap, r: 0.55, part: 'head', o: V(0, 0.1, 0) }, { n: stem, r: 0.3, part: 'body', o: V(0, 0.45, 0) }],
      orn: { head: cap, back: cap, backZ: [0, 0], backY: 0.35 },
      animate(a) {
        roots.forEach((r, i) => { r.rotation.x = Math.sin(a.walk + i * 1.6) * 0.5 * a.mv; });
        stem.rotation.z = Math.sin(a.walk * 0.5) * 0.08 * a.mv;
        const sw = 1 + a.wind * 0.35 - a.atk * 0.2;
        capM.scale.set(0.75 * sw, 0.42 * (2 - sw), 0.75 * sw);
        stem.position.y = 0.3 + Math.abs(Math.sin(a.walk)) * 0.05 * a.mv;
      },
    };
  };
  // the golem: a giant of piled rock - a breast of two great stones with a cleft between them and a light in the cleft, a belly stone,
  // boulders for shoulders, a small head sunk between them with a brow and two slits of light; arms of three stones ending in fists
  // with knuckles, legs like pillars on broad feet; moss where the rain reaches (not on one that keeps a gate in the dry). Joints, the
  // heart's pulse and what a shot hits as before.
  B.golem = function (root, M, opts, def) {
    const D = PG.dode, I = PG.ico || PG.dode;
    const hips = joint(root, 0, 1.3, 0);
    mesh(hips, D, M.skin, 0.5, 0.35, 0.4); mesh(hips, I, M.skin, 0.3, 0.26, 0.3, 0, -0.1, 0.08, 0.4, 0.7, 0);
    const torso = joint(hips, 0, 0.3, 0);
    mesh(torso, D, M.skin, 0.46, 0.4, 0.42, 0, 0.18, 0.02, 0.5, 1.1, 0.3);                                               // belly
    for (const s of [-1, 1]) mesh(torso, D, M.skin, 0.37, 0.44, 0.4, s * 0.39, 0.58, 0.06, 0.2 + s * 0.2, s * 0.5, s * 0.15);   // the two stones of the breast
    mesh(torso, D, M.skin, 0.62, 0.5, 0.36, 0, 0.56, -0.2, 0.3, 0.2, 0);                                                 // back
    mesh(torso, I, M.skin, 0.3, 0.2, 0.28, 0, 0.92, -0.05, 0.2, 0.5, 0);                                                 // the yoke under the head
    mesh(torso, D, M.skin, 0.5, 0.4, 0.4, 0.4, 0.95, -0.1); mesh(torso, D, M.skin, 0.45, 0.35, 0.4, -0.45, 0.9, -0.05);
    mesh(torso, PG.sph, M.dark, 0.16, 0.3, 0.1, 0, 0.54, 0.2);                                                           // the cleft
    const glow = mesh(torso, PG.sph, M.eye, 0.085, 0.085, 0.085, 0, 0.5, 0.27);
    const head = joint(torso, 0, 1.05, 0.12);
    mesh(head, D, M.skin, 0.24, 0.2, 0.22, 0, 0, 0, 0.3, 0.6, 0); mesh(head, I, M.skin, 0.22, 0.09, 0.14, 0, 0.1, 0.12, 0.25, 0, 0);
    mesh(head, I, M.skin, 0.15, 0.1, 0.14, 0, -0.13, 0.08, 0, 0.5, 0);
    for (const s of [-1, 1]) mesh(head, PG.box, M.eye, 0.075, 0.022, 0.02, s * 0.09, 0.02, 0.19, 0, 0, -s * 0.2);
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = joint(torso, s * 0.75, 0.75, 0);
      mesh(sh, D, M.skin, 0.32, 0.3, 0.32, 0, 0, 0, 0.3, s * 0.4, 0);
      mesh(sh, D, M.skin, 0.25, 0.38, 0.25, 0, -0.45, 0, 0, 0.6, 0);
      const el = joint(sh, 0, -0.8, 0);
      mesh(el, I, M.skin, 0.2, 0.18, 0.2);
      mesh(el, D, M.skin, 0.24, 0.36, 0.24, 0, -0.3, 0, 0, 1.0, 0.1);
      mesh(el, D, M.skin, 0.35, 0.3, 0.35, 0, -0.75, 0.05, 0.4, 0.3, 0);
      for (let k = 0; k < 3; k++) mesh(el, I, M.skin, 0.12, 0.13, 0.12, (k - 1) * 0.2, -0.93, 0.2, 0.3, k, 0);            // knuckles
      arms.push({ sh, el });
    }
    const gleg = (x) => {
      const hip = joint(hips, x, -0.15, 0);
      mesh(hip, D, M.skin, 0.27, 0.36, 0.27, 0, -0.26, 0, 0.2, x * 2, 0);
      const kn = joint(hip, 0, -0.575, 0);
      mesh(kn, I, M.skin, 0.2, 0.17, 0.21, 0, 0, 0.04);
      mesh(kn, D, M.skin, 0.23, 0.3, 0.23, 0, -0.28, 0, 0, 0.8, 0.1);
      mesh(kn, D, M.skin, 0.3, 0.15, 0.38, 0, -0.5, 0.06, 0, 0.3, 0);                                                    // foot
      return { hip, kn };
    };
    const L = [gleg(-0.32), gleg(0.32)];
    if (!(def && def.fieldFoe)) {
      const moss = new THREE.MeshStandardMaterial({ color: 0x343f1e, roughness: 1 }); M.all.push(moss);
      for (const [j, x, y, z, r, rx, rz] of [[torso, 0.42, 1.24, -0.12, 0.27, 0, -0.25], [torso, -0.5, 1.16, -0.04, 0.23, 0.1, 0.3], [torso, 0.05, 1.0, -0.4, 0.3, -0.6, 0], [head, -0.05, 0.17, -0.03, 0.15, -0.2, 0.1], [arms[0].sh, -0.08, 0.24, 0, 0.2, 0, 0.4]]) mesh(j, PG.sph, moss, r, r * 0.2, r * 0.85, x, y, z, rx, 0, rz);
    }
    return {
      J: { torso, head, arms, L, glow }, h: 3.2, r: 1.0,
      hits: [{ n: head, r: 0.28, part: 'head' }, { n: torso, r: 0.7, part: 'body', o: V(0, 0.45, 0) }, { n: hips, r: 0.45, part: 'body' }, { n: arms[0].el, r: 0.3, part: 'body', o: V(0, -0.6, 0) }, { n: arms[1].el, r: 0.3, part: 'body', o: V(0, -0.6, 0) }],
      orn: { head, back: torso, backZ: [-0.35, -0.35], backY: 1.0 },
      animate(a) {
        const w = a.walk * 0.7;
        L[0].hip.rotation.x = Math.sin(w) * 0.45 * a.mv; L[1].hip.rotation.x = -Math.sin(w) * 0.45 * a.mv;
        L[0].kn.rotation.x = Math.max(0, Math.sin(w)) * 0.5 * a.mv; L[1].kn.rotation.x = Math.max(0, -Math.sin(w)) * 0.5 * a.mv;
        arms[0].sh.rotation.x = -Math.sin(w) * 0.3 * a.mv - a.wind * 2.6 + a.atk * 3.0;
        arms[1].sh.rotation.x = Math.sin(w) * 0.3 * a.mv - a.wind * (a.throwing ? 3.0 : 2.6) + a.atk * 3.2;
        torso.rotation.x = 0.1 - a.wind * 0.3 + a.atk * 0.5 - a.flinch * 0.15;
        hips.position.y = 1.3 + Math.abs(Math.sin(w)) * 0.06;
        glow.scale.setScalar(0.085 * (1 + Math.sin(a.t * 3) * 0.15));
      },
    };
  };
  // the shaman: a hooded shaman in a robe to the ground, hanging in folds - a mask of bone under the hood with horns through it, wide
  // sleeves and thin hands, a rope at the waist with charms on it; a crooked staff with a skull bound to its head, a light in the skull.
  B.shaman = function (root, M) {
    const FG = G.GFX && G.GFX.foeGeo, PP = G.Props.PG;
    const hips = joint(root, 0, 0.9, 0);
    const robe = mesh(hips, (FG && FG('robe')) || PG.cone, M.skin, 0.45, 1.1, 0.4, 0, -0.35, 0);
    mesh(hips, PG.torus, M.sec, 0.2, 0.2, 0.3, 0, 0.12, 0, Math.PI / 2);                              // the rope
    for (let i = 0; i < 3; i++) mesh(hips, PG.sph, M.tooth, 0.025, 0.04, 0.02, -0.1 + i * 0.07, 0.0 - i * 0.03, 0.2);   // charms of bone
    const torso = joint(hips, 0, 0.1, 0);
    mesh(torso, PG.sph, M.skin, 0.26, 0.36, 0.2, 0, 0.3, 0);
    mesh(torso, PG.sph, M.skin, 0.3, 0.16, 0.2, 0, 0.56, -0.02);                                      // shoulders under the cloth
    mesh(torso, PG.sph, M.skin, 0.2, 0.2, 0.19, 0, 0.66, -0.07);                                      // the hood's fall behind
    const head = joint(torso, 0, 0.78, 0.03);
    mesh(head, PG.sph, M.skin, 0.2, 0.22, 0.2, 0, 0.01, -0.02);                                       // the hood
    mesh(head, PG.cone, M.skin, 0.13, 0.22, 0.13, 0, 0.2, -0.09, -0.7);                               // its peak
    mesh(head, PG.sph, M.dark, 0.14, 0.17, 0.08, 0, -0.01, 0.13);                                     // the dark inside it
    mesh(head, PG.sph, M.sec, 0.105, 0.14, 0.05, 0, -0.01, 0.17);                                     // the mask
    mesh(head, PG.box, M.sec, 0.07, 0.07, 0.04, 0, -0.14, 0.165);                                     // its long chin
    for (const s of [-1, 1]) {
      mesh(head, PG.sph, M.dark, 0.032, 0.026, 0.02, s * 0.045, 0.025, 0.205); mesh(head, PG.sph, M.eye, 0.014, 0.012, 0.012, s * 0.045, 0.025, 0.21);
      mesh(head, PG.cone, M.sec, 0.03, 0.2, 0.03, s * 0.12, 0.22, 0.0, -0.2, 0, s * 0.4); mesh(head, PG.cone, M.sec, 0.018, 0.14, 0.018, s * 0.175, 0.37, -0.03, -0.5, 0, s * 0.1);
    }
    for (let i = 0; i < 3; i++) mesh(head, PG.box, M.dark, 0.008, 0.05, 0.01, (i - 1) * 0.03, -0.09, 0.212);   // the mask's teeth, scored
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = joint(torso, s * 0.3, 0.55, 0);
      mesh(sh, PG.cone, M.skin, 0.11, 0.55, 0.12, 0, -0.25, 0, Math.PI);                              // a wide sleeve, open at the wrist
      mesh(sh, PG.sph, M.skin, 0.09, 0.1, 0.1, 0, -0.02, 0);
      const hand = joint(sh, 0, -0.5, 0.05);
      mesh(hand, PG.sph, M.sec, 0.04, 0.05, 0.045); for (let i = 0; i < 3; i++) mesh(hand, PG.cone, M.sec, 0.01, 0.07, 0.01, (i - 1) * 0.025, -0.06, 0.02, Math.PI - 0.4);
      arms.push({ sh, hand });
    }
    const staff = joint(arms[1].hand, 0, 0, 0);
    mesh(staff, PG.cyl8, M.sec, 0.025, 1.0, 0.027, 0, -0.15, 0); mesh(staff, PG.cyl8, M.sec, 0.022, 0.95, 0.025, 0.02, 0.8, 0, 0, 0, -0.045);   // crooked: two lengths, not quite in line
    mesh(staff, PG.sph, M.sec, 0.04, 0.04, 0.04, 0.005, 0.34, 0);
    if (PP.skullB) { mesh(staff, PP.skullB, M.tooth, 1.05, 1.05, 1.05, 0.045, 1.2, 0); mesh(staff, PP.skullD, M.dark, 1.05, 1.05, 1.05, 0.045, 1.2, 0); }
    mesh(staff, PG.sph, M.eye, 0.035, 0.035, 0.035, 0.045, 1.31, 0.04);
    for (const a of [0.6, 2.4, 4.4]) mesh(staff, PG.box, M.dark, 0.006, 0.16, 0.01, 0.045 + Math.cos(a) * 0.05, 1.14, Math.sin(a) * 0.05);   // cords it hangs by
    const orbs = [];
    for (let i = 0; i < 3; i++) { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0x8fd0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); o.scale.setScalar(0.25); torso.add(o); orbs.push(o); }
    return {
      J: { torso, head, arms, staff, orbs }, h: 2.0, r: 0.42,
      hits: [{ n: head, r: 0.19, part: 'head' }, { n: torso, r: 0.32, part: 'body', o: V(0, 0.3, 0) }, { n: hips, r: 0.35, part: 'body', o: V(0, -0.45, 0) }],
      orn: { head, back: torso, backZ: [-0.15, -0.15], backY: 0.5 },
      animate(a) {
        hips.position.y = 0.9 + Math.abs(Math.sin(a.walk)) * 0.04;
        robe.rotation.x = -a.mv * 0.15;
        arms[1].sh.rotation.x = -0.4 - a.wind * 1.8 + a.atk * 1.5; arms[0].sh.rotation.x = -0.2 - a.wind * 1.2;
        orbs.forEach((o, i) => { const an = a.t * 2 + i * 2.1; o.position.set(Math.cos(an) * 0.6, 0.6 + Math.sin(a.t * 3 + i) * 0.15, Math.sin(an) * 0.6); });
        head.rotation.y = Math.sin(a.t) * 0.3;
      },
    };
  };
  B.mantis = function (root, M) {
    const abd = joint(root, 0, 1.0, 0);
    // (a ringed abdomen under folded wing-cases, a long neck of a thorax, a three-cornered head with great eyes, jaws and feelers; the
    // raptorial arms: a stout haunch, a broad toothed blade, a hooked claw; thin legs with knees and feet)
    for (let i = 0; i < 5; i++) mesh(abd, PG.sph, M.skin, 0.22 - i * 0.03, 0.2 - i * 0.027, 0.17, 0, -0.035 + i * 0.07, -0.12 - i * 0.2, 0.3);
    for (const s of [-1, 1]) mesh(abd, PG.sph, M.sec, 0.12, 0.035, 0.55, s * 0.08, 0.2, -0.5, 0.3, 0, s * 0.25);     // wing-cases
    mesh(abd, PG.cone, M.skin, 0.05, 0.16, 0.04, 0, 0.36, -1.08, -Math.PI / 2 + 0.3);
    const thorax = joint(abd, 0, 0.05, 0.05);
    mesh(thorax, PG.cyl8, M.skin, 0.075, 0.9, 0.085, 0, 0.45, 0.05, 0.25);
    mesh(thorax, PG.sph, M.skin, 0.12, 0.13, 0.12, 0, 0.82, 0.16); mesh(thorax, PG.sph, M.skin, 0.11, 0.1, 0.12, 0, 0.06, -0.03);
    const head = joint(thorax, 0, 0.98, 0.25);
    mesh(head, PG.sph, M.skin, 0.15, 0.085, 0.1, 0, 0.03, 0.0);
    mesh(head, PG.cone, M.skin, 0.1, 0.2, 0.08, 0, -0.03, 0.1, Math.PI / 2 + 0.75);
    for (const s of [-1, 1]) {
      mesh(head, PG.sph, M.dark, 0.075, 0.085, 0.065, s * 0.14, 0.05, 0.0); mesh(head, PG.sph, M.eye, 0.022, 0.03, 0.02, s * 0.165, 0.055, 0.045);
      mesh(head, PG.cone, M.dark, 0.018, 0.09, 0.018, s * 0.03, -0.11, 0.2, Math.PI / 2 + 1.0, 0, s * 0.4);            // jaws
      mesh(head, PG.cyl8, M.sec, 0.006, 0.5, 0.006, s * 0.09, 0.27, 0.1, 0.35, 0, -s * 0.3);                             // feelers
    }
    const arms = [];
    for (const s of [-1, 1]) {
      const sh = joint(thorax, s * 0.12, 0.75, 0.2);
      mesh(sh, PG.sph, M.skin, 0.06, 0.06, 0.06); mesh(sh, PG.sph, M.skin, 0.055, 0.28, 0.07, 0, -0.26, 0.05);
      const el = joint(sh, 0, -0.52, 0.05);
      mesh(el, PG.sph, M.skin, 0.05, 0.05, 0.05);
      mesh(el, PG.sph, M.sec, 0.022, 0.36, 0.075, 0, 0.32, 0.02);
      for (let k = 0; k < 7; k++) mesh(el, PG.cone, M.tooth, 0.012, 0.05 + (k % 2) * 0.025, 0.012, 0, 0.08 + k * 0.085, 0.085, Math.PI / 2);
      mesh(el, PG.cone, M.dark, 0.02, 0.17, 0.02, 0, 0.72, 0.07, 0.75);                                               // the claw
      arms.push({ sh, el });
    }
    const legs = [];
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) {
      const hip = joint(abd, s * 0.12, 0, 0.1 - i * 0.35);
      const up = joint(hip, 0, 0, 0); up.rotation.z = s * -0.9;
      mesh(up, PG.cyl8, M.skin, 0.024, 0.7, 0.024, 0, -0.35, 0); mesh(up, PG.sph, M.skin, 0.04, 0.04, 0.04);
      const kn = joint(up, 0, -0.7, 0); kn.rotation.z = s * 1.3;
      mesh(kn, PG.sph, M.skin, 0.034, 0.034, 0.034); mesh(kn, PG.cyl8, M.skin, 0.017, 0.72, 0.017, 0, -0.36, 0);
      mesh(kn, PG.cone, M.dark, 0.016, 0.09, 0.016, 0, -0.76, 0, Math.PI);
      legs.push({ hip, ph: i * Math.PI + (s > 0 ? Math.PI / 2 : 0) });
    }
    return {
      J: { abd, thorax, head, arms, legs }, h: 2.4, r: 0.55,
      hits: [{ n: head, r: 0.18, part: 'head' }, { n: thorax, r: 0.24, part: 'body', o: V(0, 0.5, 0.1) }, { n: abd, r: 0.3, part: 'body', o: V(0, 0, -0.4) }],
      orn: { head, back: abd, backZ: [-0.6, -0.3], backY: 0.2 },
      animate(a) {
        for (const l of legs) l.hip.rotation.x = Math.sin(a.walk * 1.5 + l.ph) * 0.45 * a.mv;
        for (const ar of arms) { ar.sh.rotation.x = -0.9 - a.wind * 1.2 + a.atk * 2.4; ar.el.rotation.x = -2.4 + a.wind * 0.6 + a.atk * 1.8; }
        thorax.rotation.x = -0.1 - a.wind * 0.2 + a.atk * 0.5 - a.flinch * 0.3;
        head.rotation.z = Math.sin(a.t * 2.5) * 0.25; head.rotation.y = Math.sin(a.t * 1.1) * 0.2;
        abd.position.y = 1.0 + Math.sin(a.walk * 3) * 0.03 * a.mv;
      },
    };
  };
  // the worm: a blind borer - a head of plates over a round mouth, a lip of flesh, three rings of teeth leaning in, four hooked jaws
  // that open with it; behind it ring after ring, each under a plate of its own, bristles along the flanks, a spike at the tail.
  B.worm = function (root, M) {
    const head = joint(root, 0, 0.8, 0);
    mesh(head, PG.sph, M.skin, 0.55, 0.5, 0.52, 0, 0, -0.05);
    mesh(head, PG.sph, M.sec, 0.58, 0.3, 0.5, 0, 0.25, -0.1); mesh(head, PG.sph, M.sec, 0.4, 0.14, 0.3, 0, 0.36, 0.2, 0.35);                 // a carapace over the crown, its brow
    const mouth = joint(head, 0, 0, 0.45);
    for (let i = 0; i < 12; i++) { const a0 = i / 12 * Math.PI * 2; mesh(mouth, PG.sph, M.sec, 0.078, 0.078, 0.06, Math.cos(a0) * 0.33, Math.sin(a0) * 0.33, 0.05); }   // the lip, in lobes
    mesh(mouth, PG.sph, M.dark, 0.31, 0.31, 0.08, 0, 0, 0.03); mesh(mouth, PG.sph, M.dark, 0.15, 0.15, 0.2, 0, 0, -0.05);
    for (let k = 0; k < 3; k++) { const n = 14 - k * 4, rr = 0.27 - k * 0.075; for (let i = 0; i < n; i++) { const a0 = (i + k * 0.5) / n * Math.PI * 2; mesh(mouth, PG.cone, M.tooth, 0.03 - k * 0.006, 0.17 - k * 0.04, 0.03 - k * 0.006, Math.cos(a0) * rr, Math.sin(a0) * rr, 0.09 - k * 0.03, Math.PI / 2 + Math.sin(a0) * 0.5, 0, -Math.cos(a0) * 0.5); } }
    for (let i = 0; i < 4; i++) {   // (the jaws: out from the lip, forward, and hooked back in)
      const a0 = i * Math.PI / 2 + Math.PI / 4, j = joint(mouth, Math.cos(a0) * 0.37, Math.sin(a0) * 0.37, 0.04); j.rotation.z = a0 - Math.PI / 2;
      mesh(j, PG.sph, M.sec, 0.07, 0.07, 0.07); mesh(j, PG.cone, M.dark, 0.06, 0.3, 0.05, 0, 0.07, 0.12, 1.0); mesh(j, PG.cone, M.tooth, 0.032, 0.2, 0.032, 0, 0.07, 0.33, 2.3);
    }
    for (let i = 0; i < 4; i++) mesh(head, PG.sph, M.eye, 0.025, 0.025, 0.02, Math.cos(i * 1.57) * 0.43, Math.sin(i * 1.57) * 0.4, 0.34);
    const segs = [];
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Group();
      const r = 0.5 - i * 0.035;
      mesh(s, PG.sph, M.skin, r, r * 0.92, 0.4);
      mesh(s, PG.sph, M.sec, r * 0.8, r * 0.24, 0.42, 0, r * 0.72, -0.04, -0.14);                                          // its plate
      for (const sd of [-1, 1]) { mesh(s, PG.sph, M.dark, 0.03, 0.04, 0.03, sd * r * 0.96, r * 0.12, 0); for (const dz of [-0.1, 0.1]) mesh(s, PG.cone, M.dark, 0.018, 0.2, 0.018, sd * r * 0.98, -r * 0.3, dz, 0, 0, sd * 2.1); }
      if (i === 8) mesh(s, PG.cone, M.sec, 0.11, 0.5, 0.11, 0, 0.02, -0.38, -Math.PI / 2);
      s.position.set(0, 0.8 - (i + 1) * 0.06, -(i + 1) * 0.55);       // (laid out behind the head until it moves: animateWorm puts them on its trail)
      root.add(s); segs.push(s);
    }
    return {
      J: { head, mouth, segs }, h: 2.2, r: 0.6, worm: true,
      hits: [{ n: head, r: 0.5, part: 'head' }].concat(segs.slice(0, 5).map((s) => ({ n: s, r: 0.45, part: 'body' }))),
      orn: { head, back: head, backZ: [-0.2, -0.2], backY: 0.45 },
      animate(a) {
        mouth.scale.setScalar(1 + a.atk * 0.4 + a.wind * 0.2 + Math.sin(a.t * 5) * 0.05);
      },
    };
  };
  // the mimic: the travelling trunk of these halls itself (props.js, the fine chest: its own shapes) - until the lid lifts: a roof of raw flesh, fangs
  // of all sizes above and below, a thick tongue, eyes far back in the dark, coins it has swallowed; four jointed legs folded under
  // it. What moved moves as before.
  let MIMG = null;
  B.mimic = function (root, M) {
    const PP = G.Props.PG, bx = PP.cbox || PG.box;
    if (!MIMG) MIMG = new THREE.CylinderGeometry(1, 1, 1, 18, 1, false, 0, Math.PI);      // (half a drum: turned on its side, the upper half)
    const flesh = new THREE.MeshStandardMaterial({ color: 0x5a1418, roughness: 0.32 }), roof = new THREE.MeshStandardMaterial({ color: 0x4a1014, roughness: 0.32, side: THREE.BackSide }), gold = new THREE.MeshStandardMaterial({ color: 0x8c7036, metalness: 0.8, roughness: 0.45 });
    const tongueM = new THREE.MeshStandardMaterial({ color: 0x6a1c24, roughness: 0.28 }); M.all.push(flesh, roof, gold, tongueM);
    const CH = G.Props.chestShapes(1).parts, CL = G.ChestLook, wear = { wood: CL.mat('wood').clone(), iron: CL.mat('iron').clone() }, chest = (at, part) => { for (const k in wear) if (CH[part][k]) mesh(at, CH[part][k], wear[k], 1.038, 1.17, 1.08); }; M.all.push(wear.wood, wear.iron);   // (its own copies: a blow makes them flash)
    const body = joint(root, 0, 0.35, 0);
    chest(body, 'body');
    mesh(body, bx, flesh, 1.05, 0.04, 0.6, 0, 0.525, 0);                                                                           // the floor of the mouth
    for (let i = 0; i < 9; i++) mesh(body, PG.cyl, gold, 0.036, 0.008, 0.036, -0.3 + (i % 5) * 0.13 + (i > 4 ? 0.06 : 0), 0.562 + (i % 2) * 0.006, -0.12 + (i > 4 ? 0.1 : 0) + (i % 3) * 0.02, (i % 3) * 0.2, 0, (i % 2) * 0.25);
    const lid = joint(body, 0, 0.55, -0.35);
    chest(lid, 'lid'); mesh(lid, MIMG, roof, 0.205, 1.05, 0.3, 0, 0, 0.35, 0, 0, Math.PI / 2);
    for (let i = 0; i < 9; i++) { const h = 0.09 + (i * 7 % 3) * 0.04; mesh(lid, PG.cone, M.tooth, 0.028, h, 0.028, -0.44 + i * 0.11, -h / 2 + 0.012, 0.665, Math.PI); }
    for (let i = 0; i < 8; i++) { const h = 0.07 + ((i * 5 + 1) % 3) * 0.035; mesh(body, PG.cone, M.tooth, 0.026, h, 0.026, -0.4 + i * 0.115, 0.55 + h / 2, 0.305); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { mesh(lid, PG.cone, M.tooth, 0.022, 0.07 + k * 0.015, 0.022, s * 0.5, -0.03, 0.22 + k * 0.16, Math.PI); mesh(body, PG.cone, M.tooth, 0.02, 0.06, 0.02, s * 0.5, 0.58, 0.02 - k * 0.15 + 0.2); }
    const tongue = joint(body, 0, 0.565, 0.02);
    for (let k = 0; k < 5; k++) mesh(tongue, PG.sph, tongueM, 0.115 - k * 0.014, 0.036, 0.1, Math.sin(k * 1.3) * 0.02, 0.012 + k * 0.004, 0.06 + k * 0.135);
    for (const s of [-1, 1]) { mesh(lid, PG.sph, M.eye, 0.034, 0.028, 0.02, s * 0.15, 0.1, 0.13); mesh(lid, PG.sph, M.eye, 0.018, 0.016, 0.012, s * 0.31, 0.07, 0.18); }
    const mleg = (x, z) => {
      const s = Math.sign(x), hip = joint(body, x, 0.04, z);
      mesh(hip, PG.sph, M.dark, 0.07, 0.07, 0.07, 0, 0.04, 0); mesh(hip, PG.cyl8, M.dark, 0.036, 0.26, 0.036, s * 0.1, 0.065, 0, 0, 0, -s * 1.0);
      const kn = joint(hip, s * 0.2, 0.13, 0);
      mesh(kn, PG.sph, M.dark, 0.046, 0.046, 0.046); mesh(kn, PG.cyl8, M.dark, 0.024, 0.46, 0.024, s * 0.045, -0.22, 0, 0, 0, s * 0.2); mesh(kn, PG.cone, M.dark, 0.022, 0.1, 0.022, s * 0.1, -0.49, 0, Math.PI, 0, s * 0.2);
      return { hip, kn };
    };
    const L = [];
    for (const [x, z] of [[-0.42, 0.25], [0.42, 0.25], [-0.42, -0.25], [0.42, -0.25]]) L.push(mleg(x, z));
    // coin glint
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xffd060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); gl.scale.setScalar(0.6); gl.position.set(0, 0.5, 0.2); body.add(gl);
    return {
      J: { body, lid, L, tongue }, h: 1.0, r: 0.6,
      hits: [{ n: lid, r: 0.3, part: 'head', o: V(0, 0.2, 0.5) }, { n: body, r: 0.55, part: 'body', o: V(0, 0.27, 0) }],
      orn: { head: lid, back: body, backZ: [0, 0], backY: 0.6 },
      animate(a) {
        const w = a.walk * 1.5;
        L[0].hip.rotation.x = Math.sin(w) * 0.8; L[3].hip.rotation.x = Math.sin(w) * 0.8; L[1].hip.rotation.x = -Math.sin(w) * 0.8; L[2].hip.rotation.x = -Math.sin(w) * 0.8;
        lid.rotation.x = -0.25 - Math.abs(Math.sin(a.t * 6)) * 0.35;
        body.position.y = 0.35 + Math.abs(Math.sin(w)) * 0.08;
        tongue.rotation.x = Math.sin(a.t * 9) * 0.3;
      },
    };
  };

  function addOrnaments(m, def, M) {
    if (!M.orn) return;
    const o = m.orn, head = o.head, back = o.back;
    const z0 = o.backZ[0], z1 = o.backZ[1];
    // (what marks a variant: grown out of the body, not stuck on it - horns in two lengths that curve, embers sunk in cracks, ice and
    // crystal in six-sided spikes of unequal height, a ridge of spines, bones lashed to the back, thorns of the dark. The dice are
    // thrown as often as before)
    const GP = G.GFX && G.GFX.propGeo, crys = GP && GP('crystal') ? GP('crystal')[0].g : PG.oct3, lb = GP && GP('longbone') ? GP('longbone')[0].g : null;
    switch (def.orn) {
      case 'horns': for (const s of [-1, 1]) { mesh(head, PG.cone, M.orn, 0.06, 0.28, 0.06, s * 0.14, 0.15, -0.045, -0.4, 0, -s * 0.7); mesh(head, PG.cone, M.orn, 0.036, 0.26, 0.036, s * 0.215, 0.31, -0.105, -0.55, 0, -s * 0.12); } break;
      case 'ember': for (let i = 0; i < 6; i++) { const x = U.rand(-0.15, 0.15), z = U.lerp(z0, z1, i / 5); mesh(back, PG.sph, M.dark, 0.11, 0.03, 0.09, x, o.backY - 0.004, z, 0, i, 0); mesh(back, PG.sph, M.orn, 0.07, 0.03, 0.045, x, o.backY, z, 0, i, 0); } break;
      case 'ice': for (let i = 0; i < 5; i++) { const x = U.rand(-0.12, 0.12), rx = U.rand(-0.5, 0.5), rz = U.rand(-0.5, 0.5), z = U.lerp(z0, z1, i / 4), h = 0.2 + (i % 3) * 0.09; mesh(back, crys, M.orn, 0.055, h * 0.55, 0.055, x, o.backY + h * 0.3, z, rx, i, rz); mesh(back, crys, M.orn, 0.035, h * 0.3, 0.035, x + 0.06, o.backY + h * 0.12, z + 0.04, rx + 0.5, i * 2, rz - 0.4); } break;
      case 'spikes': for (let i = 0; i < 6; i++) { const z = U.lerp(z0, z1, i / 5), h = 0.2 + Math.sin(i * 0.9 + 0.6) * 0.09; mesh(back, PG.cone, M.orn, 0.045, h, 0.06, 0, o.backY + h * 0.4, z, -0.5); for (const s of [-1, 1]) mesh(back, PG.cone, M.orn, 0.028, h * 0.6, 0.035, s * 0.09, o.backY + h * 0.2, z + 0.03, -0.5, 0, -s * 0.5); } break;
      case 'sparks': for (let i = 0; i < 4; i++) { const x = U.rand(-0.2, 0.2), y = o.backY + U.rand(0, 0.1), z = U.lerp(z0, z1, i / 3); mesh(back, PG.sph, M.dark, 0.05, 0.03, 0.05, x, y - 0.01, z); mesh(back, PG.sph, M.orn, 0.03, 0.03, 0.03, x, y + 0.012, z); } break;
      case 'wisps': for (let i = 0; i < 3; i++) { const x = U.rand(-0.15, 0.15), z = U.lerp(z0, z1, i / 2), rx = -0.8 + U.rand(-0.3, 0.3); mesh(back, PG.cone, M.orn, 0.07, 0.34, 0.05, x, o.backY + 0.12, z, rx); mesh(back, PG.cone, M.orn, 0.035, 0.2, 0.03, x + 0.07, o.backY + 0.08, z - 0.03, rx - 0.3, 0, -0.5); } break;
      case 'bones':
        for (let i = 0; i < 4; i++) { const z = U.lerp(z0, z1, i / 3); if (lb) mesh(back, lb, M.orn, 0.02, 0.36 - (i % 2) * 0.05, 0.02, 0, o.backY + 0.06, z, 0, 0.12 * (i % 2 ? 1 : -1), Math.PI / 2); else mesh(back, PG.box, M.orn, 0.3, 0.04, 0.08, 0, o.backY + 0.02, z); }
        if (lb) { mesh(back, PG.box, M.dark, 0.02, 0.012, Math.abs(z1 - z0) + 0.12, 0.07, o.backY + 0.085, (z0 + z1) / 2); mesh(back, PG.box, M.dark, 0.02, 0.012, Math.abs(z1 - z0) + 0.12, -0.07, o.backY + 0.085, (z0 + z1) / 2); }   // (the cords they are lashed with)
        mesh(head, PG.sph, M.orn, 0.08, 0.02, 0.07, 0, 0.125, 0.045, 0.2); for (const s of [-1, 1]) mesh(head, PG.cone, M.orn, 0.02, 0.09, 0.02, s * 0.07, 0.2, 0.0, -0.3, 0, -s * 0.3); break;
      case 'crystal': for (let i = 0; i < 6; i++) { const h = 0.24 + (i * 7 % 4) * 0.07; mesh(back, crys, M.orn, 0.06, h * 0.55, 0.06, U.rand(-0.18, 0.18), o.backY + h * 0.35, U.lerp(z0, z1, i / 5), U.rand(-0.6, 0.6), i, U.rand(-0.6, 0.6)); } break;
      case 'abyss': for (let i = 0; i < 7; i++) { const h = 0.22 + (i % 3) * 0.08; mesh(back, PG.cone, M.orn, 0.045, h, 0.032, U.rand(-0.2, 0.2), o.backY + h * 0.3, U.lerp(z0, z1, i / 6), -0.6 + U.rand(-0.4, 0.4), 0, U.rand(-0.4, 0.4)); } for (const s of [-1, 1]) { mesh(head, PG.cone, M.orn, 0.05, 0.22, 0.05, s * 0.12, 0.16, -0.04, -0.5, 0, -s * 0.8); mesh(head, PG.cone, M.orn, 0.035, 0.26, 0.035, s * 0.215, 0.34, -0.11, -0.6, 0, -s * 0.1); } break;
    }
  }

  // (kit: what a skeleton has on, 1 a helmet, 2 a shield; drawn by lot when not given. A guest's copy is given the host's)
  E.buildModel = function (def, opts) {
    opts = opts || {};
    if (def.plan === 'skeleton' && !opts.ally && opts.kit === undefined) opts = Object.assign({}, opts, { kit: Math.floor(Math.random() * 4) });
    const M = mkMats(def, opts);
    const root = new THREE.Group();
    const inner = new THREE.Group(); root.add(inner);
    const m = B[def.plan](inner, M, opts, def);
    // (the blocks hung on each joint melted into one surface: gfx.js. Only with the full look on: it costs a moment at a body's first making)
    // (the kind named: a second body of it takes the first one's melting as it was found, gfx.js recipes)
    // (raw: left in its blocks - a sample for the warm-up, asked only for its materials: warmup.js)
    if (!opts.raw && G.GFX && G.GFX.fuse && G.Post && G.Post.active) { try { G.GFX.fuse(inner, m, M, def.plan, { recipe: (def.base || def.id || def.plan) + (opts.ally ? '|ally' : '') + (opts.shield ? '|shield' : '') }); } catch (e) { /* the body stays as it was built */ } }
    addOrnaments(m, def, M);
    const s = def.size * (opts.scale || 1);
    inner.scale.setScalar(s);
    m.group = root; m.inner = inner; m.M = M; m.scale = s; m.kit = opts.kit | 0;
    // guaranteed core hitbox so no visual body region is left without collision
    // (noCore: a body whose own spots cover all of it, where a ball the size of its reach would stand out of it)
    if (!m.worm && !m.fly && !m.noCore) m.hits.push({ n: inner, r: Math.max(m.r * 0.6, m.h * 0.2), part: 'body', o: V(0, m.h * 0.5, 0) });
    m.h *= s; m.r *= s;
    for (const h of m.hits) { h.r *= s * 1.15; h.w = V(); h.o = h.o || V(); }
    inner.traverse((o) => { if (o.isMesh) { o.castShadow = o.scale.x * o.scale.y * o.scale.z * s * s * s > 0.004; o.receiveShadow = false; } });
    if (opts.ally) m.animate = ((f) => (st) => f({ walk: st.walk, mv: st.moving ? 1 : 0, atk: st.atk, wind: 0, flinch: 0, t: st.t }))(m.animate);
    return m;
  };

  // the size a foe was made with over its kind's own and an elite's: what to give spawn's scale for another of the same size (a save, a
  // co-op guest's copy). With the kind's own left in it, every big kind came back bigger still and every small one smaller
  E.sizeOf = (e) => Math.round((e.model && e.model.scale || 1) / ((e.def.size || 1) * (e.elite ? 1.15 : 1)) * 1000) / 1000;

  // ---------------- enemy entity ----------------
  const TINT = new THREE.Color(), FLASH = new THREE.Color(), AURA_C = new THREE.Color(), MUTC = new THREE.Color();
  // the mark a marked foe bears: two strokes of red paint crossed, ragged, run a little (one material for all, kept)
  let _daubM = null;
  const daubMat = () => {
    if (_daubM) return _daubM;
    const T = G.Tex, fb = T.pn.fb;
    const tex = T.pixTex(64, (u, v, o) => {
      const x = u * 2 - 1, y = v * 2 - 1, n = fb(u * 6, v * 6, 81, 3), n2 = fb(u * 14, v * 3, 83, 2);
      const d1 = Math.abs(x - y) / 1.414, d2 = Math.abs(x + y) / 1.414, w = 0.11 + 0.06 * (n - 0.5);
      const along = Math.max(Math.abs(x + y), Math.abs(x - y)) / 1.414;
      let a = Math.max(1 - Math.min(1, d1 / w), 1 - Math.min(1, d2 / w)) * (along < 0.75 + 0.15 * n ? 1 : 0) * (0.75 + 0.5 * n2);
      if (y > 0.1 && Math.abs(x - 0.18 * Math.sin(u * 9)) < 0.03 && y < 0.55 + 0.3 * n) a = Math.max(a, 0.7); // (a run down from it)
      o[0] = 0.55; o[1] = 0.05; o[2] = 0.03; o[3] = Math.min(1, Math.max(0, a * 1.4 - 0.1));
    });
    return (_daubM = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  };
  E.daubMat = () => daubMat();
  // the materials a foe is given beside its body, made in one place: the foe's own (below) and the warm-up's samples (E.warmSamples)
  // are then the same, and so need the same shaders
  const MGEO = {}, markGeo = (k, f) => MGEO[k] || (MGEO[k] = f()); // (their shapes: one each for every foe, a ring's scaled to its size)
  const eliteRingMat = () => new THREE.MeshBasicMaterial({ color: G.fx.tone ? G.fx.tone(0xc89a40).multiplyScalar(0.55) : 0x8a6a2a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); // (a dull band of old gold, not a lit hoop)
  const hullMat = (col) => new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide, fog: false });
  const beamMat = (col) => G.fx.shaftMat(col, true);
  // (the shape of one of the elite hunt, seen through walls: hunt.js)
  E.huntMat = () => new THREE.MeshBasicMaterial({ color: 0xd8a840, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false });
  const curseRingMat = () => new THREE.MeshBasicMaterial({ color: 0x140c10, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }); // (a scorched ring on the floor, not a lit hexagon)
  // What a foe can turn into after it is built, as samples for the warm-up (warmup.js) to keep alive for good: a foe that goes unseen
  // (its materials all made see-through: another shader for each), the elite's band, a marked foe's outline and beam, the curse ring.
  // A shader no living material uses any more is thrown away: without these, every unseen mantis made its own again as it came
  // (a third of a second the first time, some 20 ms after), and the first marked target of a session made one.
  E.warmSamples = function () {
    const g = new THREE.Group(), seen = new Set();
    for (const d of G.ENEMIES || []) {
      if (!d.cloak) continue;
      const k = d.plan + '|' + d.variant; if (seen.has(k)) continue; seen.add(k);
      try { const m = E.buildModel(d, { scale: 1, raw: true }); for (const x of m.M.all) x.transparent = true; g.add(m.group); } catch (e) { /* made when it first comes */ }
    }
    const PGl = G.Props.PG;
    for (const mat of [eliteRingMat(), hullMat(0xd04a24), beamMat(0xd04a24), curseRingMat(), E.huntMat()]) g.add(new THREE.Mesh(PGl.box, mat));
    return g;
  };
  const ELITE_MODS = [
    { id: 'fast', name: '俊足', icon: '💨' }, { id: 'bomb', name: '爆死', icon: '💥' },
    { id: 'vamp', name: '吸血', icon: '🩸' }, { id: 'armored', name: '装甲', icon: '🛡️' }, { id: 'rage', name: '狂暴', icon: '😡' },
  ];
  // whether 不屈の城塞 draws e: yours (taunted), anybody's (tauntAny: coop/host.js)
  E.TAUNT = 15;
  E.taunted = (e) => !P.dead && !!P.temps && P.temps.has('ult_bastion') && e.pos.distanceTo(P.pos) < E.TAUNT;
  E.tauntAny = (e) => E.taunted(e);
  class Enemy {
    constructor(def, level, pos, opts) {
      opts = opts || {};
      this.isEnemy = true;
      this.def = def; this.level = level;
      this.noLoot = !!opts.noLoot; // minions called by a guardian leave nothing to search
      this.elite = !!opts.elite;
      this.eliteMod = null; // (the old elite traits are mutations now: an elite always carries one, see depth.js)
      // elements (element.js): what its blows carry, what it was born with, what it resists
      this.elAtk = def.el || def.auFix || null; this.auFix = def.auFix || null; this.elRes = def.elRes ? Object.assign({}, def.elRes) : null;
      const L = level - 1;
      const hpScale = G.Nums.foeHp(L) * Math.max(0.3, 1 + G.Toll.stat('enemyHp')) * (opts.hpMul || 1);
      this.maxHp = Math.round(def.hp * hpScale * (this.elite ? 2.6 : 1));
      this.hp = this.maxHp;
      const ease = G.game.area <= 2 ? 0.7 : G.game.area <= 4 ? 0.82 : G.game.area <= 7 ? 0.92 : 1;
      this.dmg = ease * def.dmg * G.Nums.foeDmg(L) * (this.elite ? 1.35 : 1) * (this.eliteMod && this.eliteMod.id === 'rage' ? 1.4 : 1);
      this.speed = def.speed * (this.elite ? 1.08 : 1) * (this.eliteMod && this.eliteMod.id === 'fast' ? 1.35 : 1) * (opts.speedMul || 1);
      let sh = def.shield;
      if (this.elite) sh += 0.35;
      if (this.eliteMod && this.eliteMod.id === 'armored') sh += 0.6;
      this.maxShield = Math.round(this.maxHp * sh); this.shield = this.maxShield;
      this.pos = pos.clone(); this.vel = V(); this.yaw = Math.random() * 6.28;
      this.model = E.buildModel(def, { scale: (this.elite ? 1.15 : 1) * (opts.scale || 1), kit: opts.kit });
      this.radius = this.model.r; this.height = this.model.h;
      this.big = def.big; this.flyer = def.flyer;
      this.model.group.position.copy(this.pos);
      G.scene.add(this.model.group);
      this.state = 'spawn'; this.stateT = 0.9; this.spawnT = 0.9;
      this.atkCd = U.rand(0.8, 2.0); this.atk = 0; this.wind = 0;
      this.flinch = 0; this.walk = 0; this.mv = 0;
      this.st = {};
      this.alive = true; this.dying = false;
      this.flankAng = U.rand(-1.2, 1.2);
      this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = U.rand(1, 3);
      this.losT = Math.random() * 0.3; this.hasLOS = false;
      this.aware = true;
      this.bloodColor = PLANCOL[def.plan].blood;
      this.centerRef = V(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z);   // (as centerPos has it until the first updateHits: a foe come this frame is not at the origin to E.inRadius)
      this.grounded = true;
      this.alt = this.flyer ? U.rand(2.5, 4.5) : 0;
      this.revived = false;
      this.noReward = !!opts.noReward;
      this.burrowed = def.plan === 'worm';
      this.cloaked = def.cloak;
      this.split = opts.noSplit ? false : def.split;
      this.dodgeCd = 0;
      this.lastHitT = -10;
      this.hitW = this.model.hits;
      if (def.cloak) for (const m of this.model.M.all) m.transparent = true;
      if (this.elite) {
        const ring = new THREE.Mesh(markGeo('elite', () => new THREE.RingGeometry(1.12, 1.3, 48)), eliteRingMat()); ring.scale.set(this.radius, this.radius, 1);
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; this.model.group.add(ring); this.ring = ring;
        for (const m of this.model.M.all) if (m.emissive && m !== this.model.M.eye) { m.emissive.add(new THREE.Color(0x2a1a00)); }
      }
      // (the abyss's aura, where it hurts: a dark murk on the floor about it to its reach, its edge a dull red - vfx.js area, held while
      // it lives: animate touches it)
      if (def.aura && G.vfx && G.vfx.area) this.auraArea = G.vfx.area(this.pos.clone(), 3.5, 'dark', Infinity, { follow: this, col: [0x4a1010, 0x9a2a20], alpha: 0.8, lease: 0.3 });
      // spawn effect
      G.fx.ring(this.pos, this.radius * 2.2, 0x9a2a1a, 0.8);
      G.fx.smoke(this.pos.clone().setY(this.pos.y + 0.3), 10, 1.2, 0x1a1012, 1.2, 1.2);
      G.save.mark('enemies', def.id);
    }
    centerPos() { return this._hitInit ? this.centerRef.clone() : V(this.pos.x, this.pos.y + this.height * 0.55, this.pos.z); }
    knockback(dir, f) {
      if (this.def.plan === 'golem' || this.boss) f *= 0.3;
      else if (this.big) f *= 0.5;
      this.vel.x += dir.x * f; this.vel.z += dir.z * f;
      if (!this.flyer) this.vel.y = Math.max(this.vel.y, Math.min(4, f * 0.25));
      this.kbT = 0.5; // (thrown by your blow: for a moment it may go over an edge into the void, see physics)
    }
    die(info) {
      if (!this.alive) return false;
      const cleared = !!(info && info.src === 'clear');
      // an elemental core bursts: its element on every foe within 5 m
      if (this.def.coreBurst && !cleared && G.Elem) { for (const o of E.inRadius(this.pos, 5)) if (o !== this) G.Elem.give(o, this.auFix); if (G.fx.ring) G.fx.ring(this.pos.clone(), 5, G.Elem.BY[this.auFix].hex, 0.5); }
      // bone variant revives once
      if (this.def.revive && !this.revived && !cleared && !(info && info.src === 'explosion')) {
        this.revived = true;
        this.hp = 1; this.state = 'revive'; this.stateT = 3.5; this.dyingVisual = true;
        G.sfx.monster(this.pos, 'groan', this.def.pitch, 0.8);
        G.ui.feed('☠ 屍骨は再び立ち上がる…');
        return false;
      }
      if (this.mut && !cleared && !G.Depth.onDie(this, info)) return false;
      this.alive = false; this.dying = true; this.deathT = 0; this.getUp = null;
      this.state = 'dead';
      if (!cleared && !this.ally && G.LastBlow) G.LastBlow.fell(this);
      if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } // (the blow it was gathering will not come: its ring goes with it)
      // the body stays and can be searched (not for wiped-out leftovers, guardians or bodies that leave nothing)
      if (!cleared && !this.noReward && !this.custom && !this.boss && !this.noLoot && G.Inv) G.Inv.addCorpse(this);
      if (this.mut && !cleared) G.Depth.onDeath(this);
      G.sfx.monsterDie(this.pos, this.def.sound, this.def.pitch);
      if (this.def.plan === 'skeleton' && G.sfx.bones) G.sfx.bones(this.pos); // (its bones coming apart)
      G.fx.blood(this.centerPos(), null, this.bloodColor, 18);
      if (this.eliteMod && this.eliteMod.id === 'bomb' && !cleared) { G.abilities.task(() => C.explode(this.centerPos(), 4.5, this.dmg * 1.5, { enemy: true, src: 'explosion', blW: this.def.name, blA: '死に際の爆発' }), 0.4, null); G.fx.onReal(() => G.fx.telegraph(this.pos, 4.5, 0.4, 0xff6020)); }
      if (this.def.plan === 'mushroom' && !cleared) { C.zone(this.pos.clone(), 3.5, 5, 'acid', this.dmg * 0.6, { enemy: true, blW: this.def.name, blA: '毒胞子' }); G.fx.smoke(this.centerPos(), 14, 1.5, 0x6a8a2a, 0.5, 1.5); }
      if (this.split && !cleared) {
        for (let i = 0; i < 2; i++) {
          const p = this.pos.clone().add(V(U.rand(-0.8, 0.8), 0.2, U.rand(-0.8, 0.8)));
          const e = E.spawn(this.def, this.level, p, { scale: 0.55, hpMul: 0.3, noSplit: true, noReward: false });
          e.state = 'chase'; e.stateT = 0; e.vel.set(U.rand(-4, 4), 5, U.rand(-4, 4));
          G.game.onChildSpawn(this, e);
        }
      }
      if (this.ring) this.ring.visible = false;
      if (this.auraRing) this.auraRing.visible = false;
      if (this.auraArea) { this.auraArea.end(0.5); this.auraArea = null; }
      if (this._coatK) this.coat(null); // (a frozen foe's rime cracks off as it falls; any coat goes with the body)
      this.unpose(); if (this._daub) { G.scene.remove(this._daub); this._daub = null; }
      if (this.bar) { this.bar.el.style.display = 'none'; this.bar.used = false; this.bar = null; }
      return true;
    }
    // ---------------- per-frame ----------------
    update(dt) {
      if (this.dying) return this.updateDeath(dt);
      const def = this.def;
      C.updateStatus(this, dt);
      if (!this.alive) return;
      const sdt = dt * G.game.enemyTimeScale;
      this._fdt = sdt; // (this frame's length, for the chances its choices take: tryAttack)
      if (this.hasteT > 0) this.hasteT -= sdt;
      if (this.mut) G.Depth.tickEnemy(this, sdt);
      this.flinch = Math.max(0, this.flinch - sdt * 3);
      this.atkCd -= sdt; this.dodgeCd -= sdt; this.stateT -= sdt;

      // spawn rise
      if (this.state === 'spawn') {
        const k = 1 - Math.max(0, this.stateT) / this.spawnT;
        this.model.inner.position.y = (k - 1) * this.height * (this.flyer ? 0 : 1);
        this.model.group.scale.setScalar(this.flyer ? k : 1);
        if (this.stateT <= 0) { this.state = 'chase'; this.model.inner.position.y = 0; this.model.group.scale.setScalar(1); if (Math.random() < 0.6) G.sfx.monster(this.pos, def.sound, def.pitch, 0.7); }
        this.animate(dt);
        this.updateHits();
        return;
      }
      if (this.state === 'undying') {
        G.Depth.undyingTick(this, sdt);
        this.physics(sdt, 0, 0, 0);
        this.updateHits();
        return;
      }
      if (this.state === 'revive') {
        E.riseShow(this, sdt, this.stateT, 3.5, 0.45);
        if (this.stateT <= 0) { this.hp = this.maxHp * 0.45; this.state = 'chase'; E.riseEnd(this); this.dyingVisual = false; G.fx.smoke(this.pos, 8, 1, 0x3a5a4a, 1, 1); G.sfx.monster(this.pos, 'roar', def.pitch * 1.3, 0.6); }
        this.physics(sdt, 0, 0, 0);
        this.updateHits();
        return;
      }
      // perception
      this.losT -= dt; if (this.repoT > 0) this.repoT -= dt; if (this.spotT > 0) this.spotT -= dt;
      let tgt = this.target();
      // a shot heard (or taken) while it cannot see you, or while a decoy holds it: it goes to look where the shot came from (E.probe)
      // instead. It does not know where you are: the place is only where the shot was. (While it sees you this is never used.)
      const iv = this.inv && G.game.time < this.inv.end ? this.inv : null;
      const probe = iv && ((tgt.isPlayer && tgt.invisible) || (tgt.decoy && iv.hit)) ? iv : null;
      this.lured = tgt.decoy && !probe ? tgt.decoy : null; // (the decoy that has it: C.luredBy, and the ways it takes, below)
      if (probe) {
        if (this.attackState) { this.attackState = null; this.atk = 0; this.wind = 0; if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } } // (a blow at the decoy is let go: it turns to the shot)
        const g = probe.goal; tgt = { pos: g, eye: V(g.x, g.y + 1.4, g.z), vel: V(), invisible: false, isPlayer: false, probe: true };
      }
      const toT = tgt.pos.clone().sub(this.pos);
      const distH = Math.hypot(toT.x, toT.z);
      if (this.losT <= 0) { this.losT = 0.2 + Math.random() * 0.1; this.hasLOS = G.world.los(V(this.pos.x, this.pos.y + (this.eyeUp || this.height * 0.7), this.pos.z), tgt.eye); } // (eyeUp: a giant in a room made for lesser ones sees from under its ceiling, hunt.js)
      const blind = this.blindT > 0 || tgt.invisible; if (this.blindT > 0) this.blindT -= dt;
      const sm = C.speedMul(this);
      // status: feared, stunned
      let mx = 0, mz = 0, speed = this.speed * sm;
      const st = this.st;
      if (st.stun > 0 || st.frozen > 0 || st.root > 0) { this.wind = 0; if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } if (this.attackState) { this.attackState = null; this.atk = 0; } } // (held in any way, the blow is over: gone on with once it is free, it would come unseen)
      else if (st.fear > 0) { const l = distH || 1; mx = -toT.x / l; mz = -toT.z / l; speed *= 1.1; this.attackState = null; this.wind = 0; if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } }
      else if (this.attackState) { const r = this.updateAttack(sdt, tgt, toT, distH); if (r) { mx = r.x; mz = r.z; speed = r.speed ?? speed; } }
      else if (probe) { const r = this.probeMove(probe, toT, distH, sdt); mx = r.x; mz = r.z; speed *= r.k; }
      else if (blind) { this.wanderT = (this.wanderT || 0) - dt; if (this.wanderT <= 0) { this.wanderT = 1.6 + Math.random() * 1.6; this.wanderA = Math.random() * 6.28; } if (this.wanderT > 0.9) { mx = Math.cos(this.wanderA); mz = Math.sin(this.wanderA); speed *= 0.4; } } // (it cannot see you: a few steps one way, then it stops and looks about, see the facing below)
      else {
        const mv = this.decideMove(tgt, toT, distH, sdt);
        mx = mv.x; mz = mv.z; if (mv.speed !== undefined) speed = mv.speed * sm;
        this.tryAttack(tgt, toT, distH);
      }
      // dodge when aimed at
      if ((def.dodge) && this.dodgeCd <= 0 && !this.attackState && st.stun <= 0 && this.hasLOS && distH < 30) {
        const f = P.forward(); const to = this.centerPos().sub(G.camera.position).normalize();
        if (f.dot(to) > 0.995 && Math.random() < per144(0.5, sdt)) {
          this.dodgeCd = 2.2;
          const side = V(-to.z, 0, to.x).multiplyScalar(Math.random() < 0.5 ? -1 : 1);
          if (def.blink || def.variant === 'shadow') this.blink(side, 5);
          else { this.vel.x += side.x * 10; this.vel.z += side.z * 10; G.sfx.whoosh(0.2, 0.3); }
        }
      }
      // aura damage (abyss)
      if (def.aura) E.all(this, tgt, (t) => {
        const own = t === tgt, d = own ? distH : Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z), y = own ? toT.y : t.pos.y - this.pos.y; if (!(d < 3.5 && Math.abs(y) < 2.5 && t.isPlayer)) return;
        const S = E.per(this, t); S.auraT = (S.auraT || 0) - dt; if (S.auraT <= 0 && E.reaches(this, t)) { S.auraT = 1; C.damagePlayer(this.dmg * 0.25, { src: 'aoe', attacker: this, pos: this.pos, blA: '瘴気' }); }
      }, { r: 3.5 });
      // face movement or target
      // (while it cannot see you - you are unseen, or it is blinded - it never faces where you really are: it looks the way it wanders,
      // and where it stops it turns its head left and right. A blow already begun, a shot it goes to look into, and fear keep their own facing)
      const seek = blind && !this.attackState && !probe && !(st.fear > 0);
      const faceT = !seek && (this.attackState || (!(this._sky > 0) && (distH < 12 || def.ai === 'ranged'))); // (up after one in the air it looks where it flies: skyhunt.js)
      const wantYaw = seek ? Math.atan2(Math.cos(this.wanderA || 0), Math.sin(this.wanderA || 0)) + (this.wanderT <= 0.9 ? Math.sin(G.game.time * 5 + (this.wanderA || 0)) * 0.9 : 0)
        : faceT && !(st.fear > 0) ? Math.atan2(toT.x, toT.z) : (mx || mz) ? Math.atan2(mx, mz) : this.yaw;
      if (!(st.stun > 0 || st.frozen > 0) && !(this.attackState && this.attackState.lockYaw)) this.yaw += U.wrapAngle(wantYaw - this.yaw) * per144(Math.min(1, H144 * (this.big ? 4 : 8)), dt);
      this.physics(sdt, mx, mz, speed);
      // anti-stuck: wanted to move for a while but barely did -> sidestep / hop
      this._stT = (this._stT || 0) + dt;
      if (this._stT > 1.5) {
        // (no foe is ever moved to you: an area stays clearable because none can get where you cannot reach it, see E.walkOk / E.airOk)
        const bashing = this.bashAt && G.game.time - this.bashAt < 1.2; // battering a cell gate is not being stuck
        if (!bashing && this._stP && this.mv > 0.5 && !this.attackState && this._stP.distanceTo(this.pos) < 0.4 && distH > 4) {
          const a = Math.random() * Math.PI * 2; this.vel.x += Math.cos(a) * 6; this.vel.z += Math.sin(a) * 6;
          if (!this.flyer && this.grounded) this.vel.y = 5;
        }
        this._stT = 0; this._stP = (this._stP || V()).copy(this.pos);
      }
      this.animate(dt);
      this.updateHits();
    }
    target() {
      // a player in the lift chamber who has never stepped out of it (arrival.js): not there for the foes - it looks about where it is,
      // and what it had begun against you is let go
      if (G.Arrival && G.Arrival.safe()) {
        if (this.attackState) { this.attackState = null; this.atk = 0; this.wind = 0; if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } }
        this.spotT = 0;
        return { pos: P.pos, eye: P.chestPos(), vel: P.vel, invisible: true, isPlayer: true, sheltered: true };
      }
      // 不屈の城塞 draws every foe within E.TAUNT m to you, over all else that draws one: a beacon, shots that gave somebody away, a decoy,
      // the mercenary, a machine (engineer.js), however unseen you are
      if (E.taunted(this)) { this.aggroM = false; return { pos: P.pos, eye: P.chestPos(), vel: P.vel, invisible: false, isPlayer: true, taunted: true }; }
      // a beacon of a defense it goes for (arena2.js A2.aim: the nearest standing, unless you shot it a moment ago or stand at its side)
      { const ab = E.aimAt ? E.aimAt(this) : null; if (ab) return ab; }
      // given away (E.heardShot: shots from one place, again and again): it goes for you for a few seconds, invisible or not, decoy or not
      if (this.spotT > 0 && !P.dead) { if (C.decoys.length) C.decoyDrop(this); return { pos: P.pos, eye: P.chestPos(), vel: P.vel, invisible: false, isPlayer: true, spotted: true }; }
      const d = C.decoyFor(this, true);
      if (d) return { pos: d.pos, eye: V(d.pos.x, d.pos.y + 1.4, d.pos.z), vel: V(), invisible: false, isPlayer: false, decoy: d };
      // a summoned ally that draws the foes round it (亡者の軍勢's 盾持ち: ultimates.js C.tauntOf)
      { const tn = C.tauntOf ? C.tauntOf(this) : null; if (tn) return tn; }
      // the mercenary draws aggro like you do: every foe goes for whichever of you is nearer
      // (a little hysteresis so it doesn't flip back and forth between two equally distant targets)
      const mc = G.Rooms2 && G.Rooms2.mercAlly;
      if (mc && !mc.dead && mc.targetable && mc.targetable() && !this.stalker) {
        const dm = mc.ent.pos.distanceTo(this.pos), dp = this.pos.distanceTo(P.pos);
        const pInvis = P.stats.invis > 0 || P.smokeT > 0;
        const wantM = (mc.taunt && dm < mc.taunt) || (pInvis ? dm < 30 : this.aggroM ? dm < dp * 1.2 : dm < dp * 0.85); // a shield bearer pulls every foe within its taunt range
        this.aggroM = wantM;
        if (wantM) return { pos: mc.ent.pos, eye: V(mc.ent.pos.x, mc.ent.pos.y + 1.3, mc.ent.pos.z), vel: V(), invisible: false, isPlayer: false, ally: mc };
      } else this.aggroM = false;
      return { pos: P.pos, eye: P.chestPos(), vel: P.vel, invisible: P.stats.invis > 0 || P.smokeT > 0, isPlayer: true };
    }
    // going to look where a shot came from (E.probe): there at a walk, then round the place for a few seconds, then it gives up
    probeMove(iv, toT, distH, dt) {
      const o = { x: 0, z: 0, k: 0.8 }, sp = iv.p, now = G.game.time;
      if (!iv.at && Math.hypot(sp.x - this.pos.x, sp.z - this.pos.z) < 2.2) { iv.at = true; iv.end = Math.min(iv.end, now + E.SEARCH); iv.gT = 0; }
      if (iv.at) {
        iv.gT -= dt; o.k = 0.45;
        if (iv.gT <= 0 || distH < 0.7) { iv.gT = 1.2 + Math.random(); const a = Math.random() * 6.283, r = 1 + Math.random() * 2.5; iv.goal.set(sp.x + Math.cos(a) * r, sp.y, sp.z + Math.sin(a) * r); }
      }
      if (distH < 0.6) return o;
      // the way there: the ground routes lead to you, so they are only taken while you are by the place it goes to
      // (else they would lead it to where you have gone); otherwise straight, as a foe that cannot see you wanders
      const w = G.world, ft = P.pos;
      let f = null;
      if (!this.flyer && !this.hasLOS && Math.hypot(ft.x - iv.goal.x, ft.z - iv.goal.z) < 6) f = w.flowDir(this.pos.x, this.pos.z, o, this.pos.y) || w.blockedDir(this.pos.x, this.pos.z, this.pos.y, o);
      if (!f) { const l = distH || 1; o.x = toT.x / l; o.z = toT.z / l; }
      return o;
    }
    // prison bars / a shut gate / a rail or a fence between this walker and its target (looked up a few times a second)
    barredFrom(tgt) {
      const w = G.world;
      if (this.flyer || !w.barsBetween) return false;
      if (!this._barC || G.game.time - this._barC.t > 0.15) this._barC = { t: G.game.time, v: ((w.nbk || w.nfe || (w.doors && w.doors.length)) && w.barsBetween(this.pos, tgt.pos)) || (!!w.railBetween && w.railBetween(this.pos, tgt.pos)) };
      return this._barC.v;
    }
    // (one that flies: a grille or a high fence between it and you, over the low rails)
    netted(tgt) {
      const w = G.world; if (!this.flyer || !w.railBetween) return false;
      if (!this._netC || G.game.time - this._netC.t > 0.15) this._netC = { t: G.game.time, v: w.railBetween(this.pos, tgt.pos, 0.5, 1.5) };
      return this._netC.v;
    }
    decideMove(tgt, toT, distH, dt) {
      const def = this.def, ai = def.ai, w = G.world;
      const out = { x: 0, z: 0 };
      // (risen for a dive that was cut short - a stun, ice: back down to where it hovers. The crow stayed 7 m up, out of its own pecks' reach)
      if (this.flyer && this.alt > 5) this.alt = Math.max(5, this.alt - dt * 3);
      const sees = this.hasLOS && !this.netted(tgt), flow = (o) => {
        // strata fields: flyers follow the air routes (open air across the chasm, between the slabs of the storeys)
        if (this.flyer && w.navLayers > 1) {
          const band = this._band || (this._band = { lo: 0, hi: 0 });
          // (a field of gaps you see over: straight at you it came to the end of the air it may be in, and stayed there. Held up so, it goes by
          // the routes for a while - from off them, back first to where it last was on one)
          let way = !sees;
          if (w.updraft) {
            const q = this._gap || (this._gap = { x: this.pos.x, z: this.pos.z, t: 0, on: 0, bx: null, bz: 0 }); q.t += dt; q.on -= dt;
            if (q.t > 1) { if (distH > 8 && Math.hypot(this.pos.x - q.x, this.pos.z - q.z) < 0.7 && !this.attackState) q.on = 6; q.x = this.pos.x; q.z = this.pos.z; q.t = 0; }
            if (w.airDir(this.pos.x, this.pos.z, this.pos.y, o)) { q.bx = this.pos.x; q.bz = this.pos.z; } else if (q.on > 0 && q.bx !== null) { const ex = q.bx - this.pos.x, ez = q.bz - this.pos.z, l = Math.hypot(ex, ez) || 1; o.x = ex / l; o.z = ez / l; this.airOn = false; return o; }
            if (q.on > 0) way = true;
          }
          if (way && w.airDir(this.pos.x, this.pos.z, this.pos.y, o)) { band.lo = o.lo; band.hi = o.hi; this.airOn = true; this._airLast = { x: o.x, z: o.z, t: G.game.time };
            // the next stretch of air is lower / higher than where we hover (a gap in a slab, then a storey under it): first change height in the open, don't fly into the slab edge
            if (this.pos.y > o.hi + 0.2 || this.pos.y < o.lo - 0.6) { o.x *= 0.12; o.z *= 0.12; }
            return o; }
          // no route known for this cell right now (the field is only refreshed a few times a second): keep the last heading instead of turning round
          if (!sees && this._airLast && G.game.time - this._airLast.t < 0.7) { o.x = this._airLast.x * 0.5; o.z = this._airLast.z * 0.5; this.airOn = !!w.airBand(this.pos.x, this.pos.z, this.pos.y, band); return o; }
          const l = distH || 1; o.x = toT.x / l; o.z = toT.z / l; this.airOn = !!w.airBand(this.pos.x, this.pos.z, this.pos.y, band);
          return o;
        }
        // flyers go straight while they can see you; otherwise they follow the ground flow field around walls
        if (this.flyer && (sees || !w.flowDir(this.pos.x, this.pos.z, o, this.pos.y))) { const l = distH || 1; o.x = toT.x / l; o.z = toT.z / l; return o; }
        if (this.flyer) return o;
        // on the rim of a slab the grid doesn't hold: off it first, and on the way it began to fall (the first moment off the rim, the route
        // of the surface below would turn it straight back onto it)
        const rim = (this.grounded || G.game.time - (this._rimT || -9) < 0.4) && w.rimDir(this.pos.x, this.pos.z, this.pos.y, o);
        if (rim && this.grounded) this._rimT = G.game.time;
        const f = rim || w.flowDir(this.pos.x, this.pos.z, o, this.pos.y) || w.blockedDir(this.pos.x, this.pos.z, this.pos.y, o);
        if (!f || (this.hasLOS && distH < 7 && Math.abs(toT.y) < 2.5 && !this.barredFrom(tgt))) { const l = distH || 1; o.x = toT.x / l; o.z = toT.z / l; } // in sight and on the same level: straight at you (unless prison bars are in the way: then round through the doorway)
        return o;
      };
      if (ai === 'flee') {
        // run away along the flow field gradient (maximise distance)
        const i = w.navIdx(this.pos.x, this.pos.z, this.pos.y);
        if (i >= 0 && w.ndist[i] < Infinity) {
          const W = w.Wn, ic = i % w.N; const ix = ic % W, iz = (ic / W) | 0; let best = w.ndist[i], bx = 0, bz = 0;
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (ix + dx < 0 || iz + dz < 0 || ix + dx >= W || iz + dz >= w.Dn) continue; const a = w.land(i, (iz + dz) * W + ix + dx); if (a >= 0 && !w.nb[a] && w.ndist[a] < Infinity && w.ndist[a] > best) { best = w.ndist[a]; bx = dx; bz = dz; } }
          const l = Math.hypot(bx, bz) || 1; out.x = bx / l; out.z = bz / l;
        }
        if (Math.random() < 0.02) G.sfx.monster(this.pos, 'chitter', 1.3, 0.5);
        return out;
      }
      if (ai === 'burrow') return this.burrowMove(tgt, toT, distH, dt, out);
      if (ai === 'ranged' || ai === 'support') {
        const pref = Math.min(def.range * 0.75, 18), near = pref * 0.5;
        if (!this.hasLOS || distH > pref) return flow(out);
        if (distH < near) { const l = distH || 1; out.x = -toT.x / l; out.z = -toT.z / l; return out; }
        this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = U.rand(1.2, 3); this.strafeDir *= -1; }
        const l = distH || 1; out.x = -toT.z / l * this.strafeDir; out.z = toT.x / l * this.strafeDir; out.speed = this.speed * 0.6;
        return out;
      }
      if (ai === 'flyer') {
        if (!sees || this.repoT > 0) return flow(out); // (going round to a better place after a dive that could not reach you)
        const l = distH || 1;
        if (distH > 6) { out.x = toT.x / l; out.z = toT.z / l; }
        else { out.x = -toT.z / l; out.z = toT.x / l; out.speed = this.speed * 0.6; }
        // (right over your head: outward, or it hung there, too near for its dive and too high to peck)
        if (distH < 2.5) { const k = distH > 0.05 ? 1 / l : 0; out.x = out.x * 0.5 - toT.x * k; out.z = out.z * 0.5 - (k ? toT.z * k : 1); }
        return out;
      }
      // melee / flank
      if (this.cloaked && distH > 10) this.setCloak(true);
      // (it goes round to its side of you, the flank ring, and once on that ring it closes in. It flanked down to 3 m, inside the 3.5 m
      // ring: with its side angle small it came to rest on the ring at 3.5 * cos of it, 3.1 - 3.5 m, and stayed there for good - a
      // wild dog (ff_dog), whose bite reaches 2.3 m, never bit a player standing still, about one dog in two)
      const FLANK_R = 3.5;
      if (ai === 'flank' && distH < 14 && distH > FLANK_R && Math.abs(toT.y) < 1.8 && this.hasLOS && !this.barredFrom(tgt) && !(w.updraft && w.ndist[w.navIdx(this.pos.x, this.pos.z, this.pos.y)] > distH * 1.3 + 4)) { // (over a gap from it, a long way round: the way round first) (you well over or under it: the way up or down first. It went round and round beneath you)
        const ang = Math.atan2(-toT.x, -toT.z) + this.flankAng;
        const gx = tgt.pos.x + Math.sin(ang) * FLANK_R, gz = tgt.pos.z + Math.cos(ang) * FLANK_R;
        const dx = gx - this.pos.x, dz = gz - this.pos.z, l = Math.hypot(dx, dz) || 1;
        out.x = dx / l; out.z = dz / l;
        return out;
      }
      if (distH < def.range * 0.7 && (this._deep ? toT.y < 0.3 : Math.abs(toT.y) < 1.2) && this.hasLOS && !this.barredFrom(tgt)) return out; // (close, but well above or below it: it keeps going the way up / down, the nav's; in deep water with you above it, it climbs out first)
      return flow(out);
    }
    tryAttack(tgt, toT, distH) {
      const def = this.def;
      if (this.atkCd > 0 || this.state === 'spawn') return;
      const dy = toT.y;
      const atkRange = def.range * (def.attack === 'slam' || def.attack === 'slash' ? 1 : 1);
      const k = def.attack;
      const begin = (wind, data) => { this.attackState = Object.assign({ kind: k, t: 0, wind }, data || {}); this.wind = 0; };
      if (!this.hasLOS && !['burrow', 'support'].includes(k)) return;
      if (this._deep && dy > 0.3 && ['lunge', 'pounce', 'slash', 'slam', 'bounce', 'dashslash', 'charge', 'boulder'].includes(k)) return; // (in deep water with you above it: no blow from the water, it climbs out first)
      if (['lunge', 'pounce', 'slash', 'slam', 'bounce', 'dashslash', 'charge'].includes(k) && this.barredFrom(tgt)) return; // no melee through prison bars
      switch (k) {
        case 'lunge': if (distH < 6.5 && Math.abs(dy) < 2.5) begin(0.35); break;
        case 'pounce': if (distH < def.range && Math.abs(dy) < 3) begin(0.4); else if (distH < 18 && Math.random() < per144(0.02, this._fdt || H144)) begin(0.4, { web: true }); break; // (its web: a 2% chance a frame of a 144 Hz screen, about one every 0.35 s it waits, at any rate)
        case 'slash': if (distH < E.ARM.slash(this) - 0.05 && Math.abs(dy) < 2) begin(0.45); break;
        case 'slam': if (distH < atkRange + this.radius * 0.5 && Math.abs(dy) < 2.5) begin(0.9); break;
        case 'bounce': if (distH < 6 && Math.abs(dy) < 2.5) begin(0.45); break;
        case 'swoop': if (distH < 13 && !(this.repoT > 0)) begin(0.35); break;
        case 'throw': if (distH < def.range) begin(0.55); break;
        case 'orb': if (distH < def.range) begin(0.6); break;
        case 'spore': if (distH < def.range) begin(0.8); break;
        case 'rockthrow': if (distH < def.range) begin(1.0, { lockYaw: false }); break;
        case 'charge': if (distH > 4 && distH < def.range && Math.abs(dy) < 1.5) begin(0.75, { lockYaw: true }); else if (distH < E.ARM.bite(this) - 0.1) begin(0.4, { bite: true }); break;
        case 'boulder': if (distH > 7 && distH < def.range) begin(0.9, { throwing: true }); else if (distH < 4.2 + this.radius * 0.5 && Math.abs(dy) < 2.5) begin(0.9, { slam: true }); break;
        case 'dashslash': if (distH < def.range) { this.setCloak(false); begin(0.35); } break;
        case 'support': begin(0.8); break;
      }
      if (this.attackState) G.sfx.attackWind(this.pos, this.big);
    }
    // returns movement override {x,z,speed} during attacks
    updateAttack(dt, tgt, toT, distH) {
      const A = this.attackState, def = this.def;
      A.t += dt;
      const l = distH || 1;
      const dirx = toT.x / l, dirz = toT.z / l;
      const end = (cd) => { this.attackState = null; this.atk = 0; this.wind = 0; this.atkCd = (cd ?? def.cd) * (this.eliteMod && this.eliteMod.id === 'rage' ? 0.7 : 1) * U.rand(0.85, 1.2); if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } };
      const hitPlayer = (dmg, src, to) => { const t = to || tgt; if (t.decoy) { t.decoy.t -= 1; return; } if (t.ally) { t.ally.hurt(dmg, def.elem); return; } const dealtP = C.damagePlayer(dmg, { src: src || 'melee', attacker: this, pos: this.pos.clone(), elem: def.elem }); if (this.mut && dealtP > 0) G.Depth.onPlayerHit(this, dealtP); if (this.eliteMod && this.eliteMod.id === 'vamp') this.hp = Math.min(this.maxHp, this.hp + dmg * 0.35); }; // (茨の鎧 strikes back once, for all alike: combat.js damagePlayer)
      const inWind = A.t < A.wind;
      this.wind = inWind ? A.t / A.wind : 0;
      switch (A.kind) {
        case 'lunge': case 'pounce': {
          if (A.web) {
            if (!inWind && !A.done) { A.done = true; this.spit('web', tgt, 22, 0.6); end(2.5); }
            return { x: 0, z: 0 };
          }
          if (inWind) return { x: 0, z: 0 };
          if (!A.leapt) { A.leapt = true; const sp = A.kind === 'pounce' ? 13 : 12; const lead = Math.min(1, distH / sp); this.vel.x = (toT.x + tgt.vel.x * lead * 0.5) / Math.max(l, 1) * sp; this.vel.z = (toT.z + tgt.vel.z * lead * 0.5) / Math.max(l, 1) * sp; this.leapUp(5.5); G.sfx.monster(this.pos, def.sound, def.pitch, 0.8); }
          this.atk = Math.min(1, (A.t - A.wind) * 4);
          if (!A.hit && this.centerPos().distanceTo(tgt.eye) < this.radius + 1.0 && E.reaches(this, tgt)) { A.hit = true; hitPlayer(this.dmg); MV().mirror(() => G.vfx.slash(this.centerPos(), V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), this.radius + 1.0, 1.7, 0xff7060, { tilt: 1.0, dur: 0.1, r0: this.radius * 0.5 })); }
          if (A.t - A.wind > 0.25 && this.grounded || A.t > 2) end();
          return { x: 0, z: 0, speed: 0 };
        }
        case 'slash': {
          if (inWind) return { x: dirx, z: dirz, speed: this.speed * 0.2 };
          this.atk = Math.min(1, (A.t - A.wind) / 0.18);
          if (!A.hit && A.t - A.wind > 0.1) { A.hit = true; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), L = E.ARM.slash(this); MV().mirror(() => G.vfx.slash(this.pos.clone().setY(this.pos.y + this.height * 0.5), V(fx, 0, fz), L, 2 * Math.acos(0.3), this.elite ? 0xffb080 : 0xffe8d8, { tilt: (Math.random() - 0.5) * 0.8, dur: 0.12, r0: this.radius * 0.6, cw: Math.random() < 0.5 })); E.all(this, tgt, (t) => { const x = t.pos.x - this.pos.x, z = t.pos.z - this.pos.z, r = Math.hypot(x, z); if (r < L && (fx * (x / (r || 1)) + fz * (z / (r || 1))) > 0.3 && Math.abs(t.pos.y - this.pos.y) < 2 && E.reaches(this, t)) hitPlayer(this.dmg, undefined, t); }); MV().seen('swung', this.pos); }
          if (A.t - A.wind > 0.45) end();
          return { x: 0, z: 0 };
        }
        case 'slam': {
          const reach = def.attack === 'boulder' ? 4.2 : def.range; // (a golem's range is how far it throws its boulder, not how far its fists shake the ground)
          if (inWind && (!this.tele || !A.c)) { if (this.tele) G.fx.endTelegraph(this.tele); const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); A.c = V(this.pos.x + fx * this.radius * 1.2, this.pos.y, this.pos.z + fz * this.radius * 1.2); this.tele = G.fx.telegraph(A.c, reach, A.wind); }
          if (inWind) return { x: 0, z: 0 };
          this.atk = Math.min(1, (A.t - A.wind) / 0.15);
          if (!A.hit) {
            A.hit = true; this.tele = null;
            MV().seen('slam', A.c, reach);
            E.all(this, tgt, (t) => { if (Math.hypot(t.pos.x - A.c.x, t.pos.z - A.c.z) < reach && t.pos.y - A.c.y < 0.9 && t.pos.y - A.c.y > -1.5 && E.reaches(this, t)) hitPlayer(this.dmg, 'aoe', t); }, { low: () => A.c.y + 0.9 });
          }
          if (A.t - A.wind > 0.8) end();
          return { x: 0, z: 0 };
        }
        case 'bounce': {
          if (inWind) return { x: 0, z: 0 };
          if (!A.leapt) { A.leapt = true; const t = 0.7; this.vel.x = toT.x / t; this.vel.z = toT.z / t; this.leapUp(7); G.sfx.monster(this.pos, 'slosh', def.pitch, 0.8); }
          this.atk = 0.5;
          if (A.t - A.wind > 0.2 && this.grounded && !A.hit) { A.hit = true; MV().seen('splat', this.pos, 2.4 + this.radius); G.sfx.monster(this.pos, 'slosh', def.pitch * 0.8, 1); E.all(this, tgt, (t) => { if (Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < 2.4 + this.radius && Math.abs(t.pos.y - this.pos.y) < 1.5 && E.reaches(this, t)) hitPlayer(this.dmg, 'aoe', t); }); }
          if (A.hit || A.t > 2.5) end();
          return { x: 0, z: 0, speed: 0 };
        }
        case 'swoop': {
          // the dive: at where you will be when it gets there (your speed taken into it), only with a clear way for its body (else it
          // breaks off and flies round to you instead of diving into a wall or at the air where you stood); it bends after you a little on
          // the way, a wall stops it, and two misses in a row send it round to a better place first (no diving at nothing again and again)
          if (inWind) { if (this._sky > 0) return E.skyAlong(this, tgt, dt); this.alt += dt * 2; return { x: -dirx, z: -dirz, speed: 3 }; }
          const SW = this._sky > 0 ? E.SWOOP_UP : E.SWOOP, c = this.centerPos();
          if (!A.dir) {
            const d0 = c.distanceTo(tgt.eye), aim = tgt.eye.clone().addScaledVector(tgt.vel || V(), Math.min(0.8, d0 / SW.speed) * SW.lead);
            if (aim.distanceTo(c) > SW.speed * SW.dur * 0.95 || !this.flyClear(c, aim)) { end(SW.retry); this.repoT = SW.repo; return { x: 0, z: 0, speed: 0 }; }
            A.dir = aim.sub(c).normalize(); G.sfx.monster(this.pos, 'screech', def.pitch, 0.8);
          } else if (!A.hit) {
            const want = tgt.eye.clone().sub(c); if (want.dot(A.dir) > 0) A.dir.lerp(want.normalize(), Math.min(1, SW.turn * dt)).normalize();
          }
          this.atk = 1;
          this.pos.addScaledVector(A.dir, (this._sky > 0 ? E.skyDive(this, A.t - A.wind) : SW.speed) * dt);
          if (!A.hit && this.centerPos().distanceTo(tgt.eye) < 1.3 && E.reaches(this, tgt)) { A.hit = true; hitPlayer(this.dmg); }
          const wall = this.hitWallFlag && A.t - A.wind > 0.08;
          if (A.t - A.wind > SW.dur || A.hit && A.t - A.wind > 0.3 || (A.groundT || 0) > 0.15 || wall) {
            const air = this._sky > 0, d = A.dir; end(); if (air) E.skyOut(this, d); else this.alt = U.rand(3, 5);
            if (A.hit) this.swoopMiss = 0; else if ((this.swoopMiss = (this.swoopMiss || 0) + 1) >= 2) { this.swoopMiss = 0; this.repoT = SW.repo * 1.6; } else if (wall) this.repoT = SW.repo;
          }
          return { x: 0, z: 0, speed: 0, fly: true };
        }
        case 'throw': case 'orb': case 'spore': {
          if (inWind) return { x: 0, z: 0 };
          if (!A.done) {
            A.done = true; this.atk = 1;
            if (A.kind === 'throw') this.spit(def.elem === 'frost' ? 'frostorb' : 'fireball', tgt, 20, 0.5, { explode: 1.6 });
            else if (A.kind === 'orb') this.spit(def.elem === 'frost' ? 'frostorb' : 'orb', tgt, 10, 0, { homing: 1.6, life: 5 });
            else this.spit('spore', tgt, 13, 0.7, { zone: true });
          }
          if (A.t - A.wind > 0.3) end();
          return { x: 0, z: 0 };
        }
        case 'rockthrow': {
          // it lifts a stone (shown in its hand, growing), cocks the arm back and throws it: a plain arcing shot you can sidestep
          if (inWind) {
            if (Math.random() < dt * 14) { const h = this.model.J.rock.getWorldPosition(V()); G.fx.dust(h, V(0, -1, 0), 0x8a8070, 1); }
            if (this._sky > 0) return E.skyAlong(this, tgt, dt);
            return { x: 0, z: 0 };
          }
          if (!A.done) {
            A.done = true; this.atk = 1;
            this.spit('rock', tgt, this._sky > 0 ? 30 : 21, this._sky > 0 ? 0.9 : 0.45, { dmgMul: 1.2, life: 4, from: this.model.J.rock.getWorldPosition(V()) });
          }
          if (A.t - A.wind > 0.45) end();
          return { x: 0, z: 0 };
        }
        case 'charge': {
          if (A.bite) { if (inWind) return { x: 0, z: 0 }; if (!A.hit) { A.hit = true; this.atk = 1; if (distH < E.ARM.bite(this) && Math.sin(this.yaw) * dirx + Math.cos(this.yaw) * dirz > 0.7 && Math.abs(toT.y) < 2 && E.reaches(this, tgt)) hitPlayer(this.dmg * 0.7); } if (A.t - A.wind > 0.3) end(1.2); return { x: 0, z: 0 }; }
          if (inWind) { if (!A.dir) { this.yaw = Math.atan2(toT.x, toT.z); } if (Math.random() < 0.3) G.fx.dust(this.pos, V(0, 1, 0), 0x7a6a50, 1); A.dir = V(dirx, 0, dirz); this.yaw = Math.atan2(dirx, dirz); return { x: 0, z: 0 }; }
          if (!A.roar) { A.roar = true; G.sfx.monster(this.pos, 'roar', def.pitch * 1.2, 0.8); }
          this.atk = 0.5;
          E.all(this, tgt, (t) => { if (!E.had(A, t) && Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < this.radius + 1.2 && Math.abs(t.pos.y - this.pos.y) < 1.8 && E.reaches(this, t)) { E.got(A, t); hitPlayer(this.dmg * 1.3, undefined, t); if (t.isPlayer) { P.vel.x += A.dir.x * 12; P.vel.z += A.dir.z * 12; P.vel.y = 5; } } }, { A, r: this.radius + 1.2 });
          if (this.hitWallFlag && A.t - A.wind > 0.15) { MV().seen('crash', this.pos, this.centerPos()); this.st.stun = 1.8; end(2.5); return null; }
          if (A.t - A.wind > 1.4) end();
          return { x: A.dir.x, z: A.dir.z, speed: 17 * C.speedMul(this) };
        }
        case 'boulder': {
          if (A.slam) { A.kind = 'slam'; return null; }
          if (inWind) return { x: 0, z: 0 };
          if (!A.done) { A.done = true; this.atk = 1; this.spit('boulder', tgt, 20, 0.6, { explode: 2.6, dmgMul: 1.2 }); }
          if (A.t - A.wind > 0.5) end();
          return { x: 0, z: 0 };
        }
        case 'dashslash': {
          if (inWind) return { x: 0, z: 0 };
          if (!A.dir) { A.dir = V(dirx, 0, dirz); G.sfx.monster(this.pos, 'hiss', def.pitch, 0.9); G.sfx.whoosh(0.25, 0.6); }
          this.atk = Math.min(1, (A.t - A.wind) * 4);
          E.all(this, tgt, (t) => { if (!E.had(A, t) && Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < E.ARM.dash(this) && Math.abs(t.pos.y - this.pos.y) < 1.8 && E.reaches(this, t)) { E.got(A, t); hitPlayer(this.dmg, undefined, t); MV().mirror(() => G.vfx.slash(this.centerPos(), A.dir, E.ARM.dash(this), 2.2, 0xd0b0ff, { tilt: -0.6, dur: 0.1 })); } }, { A, r: E.ARM.dash(this) });
          if (A.hit || A.t - A.wind > 0.5) end();
          return { x: A.dir.x, z: A.dir.z, speed: 19 };
        }
        case 'support': {
          if (inWind) return { x: 0, z: 0 };
          if (!A.done) {
            A.done = true; this.atk = 1;
            let best = null, bk = 1;
            for (const o of E.list) { if (o === this || !o.alive || o.boss || o.pos.distanceTo(this.pos) > 15) continue; const k = o.hp / o.maxHp - (o.shield > 0 ? 0.3 : 0); if (k < bk) { bk = k; best = o; } }
            if (best) {
              const hurt = best.hp < best.maxHp * 0.95;
              MV().seen('mend', this.centerPos(), best.centerPos(), hurt ? 0 : best.radius * 1.6);
              if (hurt) best.hp = Math.min(best.maxHp, best.hp + best.maxHp * 0.1);
              else { best.maxShield = Math.max(best.maxShield, best.maxHp * 0.2); best.shield = Math.min(best.maxShield, best.shield + best.maxHp * 0.15); }
              G.sfx.magic(this.pos);
            } else if (this.hasLOS) this.spit('orb', tgt, 10, 0, { homing: 1.4, life: 5 });
          }
          if (A.t - A.wind > 0.4) end();
          return { x: 0, z: 0 };
        }
      }
      end();
      return null;
    }
    spit(kind, tgt, speed, arc, o) {
      o = o || {};
      const from = o.from || this.centerPos(); if (!o.from) from.y += this.height * 0.15;
      const to = tgt.eye.clone();
      const dist = from.distanceTo(to);
      const t = dist / speed;
      to.addScaledVector(tgt.vel, t * 0.6 * Math.random());
      const grav = arc ? 9 * arc : 0;
      const vel = to.clone().sub(from).divideScalar(t); vel.y += 0.5 * grav * t;
      const pr = { kind, pos: from, vel, grav, owner: 'enemy', dmg: this.dmg * (o.dmgMul || 1), radius: kind === 'boulder' ? 0.6 : kind === 'rock' ? 0.26 : 0.25, life: o.life || 6, attacker: this, elem: this.def.elem || (kind === 'web' ? 'web' : kind === 'spore' ? 'poison' : null) };
      if (o.explode) { pr.explode = o.explode; pr.info = { elem: pr.elem }; }
      if (o.homing && tgt.isPlayer) pr.homing = o.homing; // (it bends after you: one loosed at a beacon, a decoy or an ally goes straight at it)
      if (kind === 'web') pr.slow = 3;
      if (kind === 'rock' || kind === 'web') { pr.lands = kind; E.landing(pr); }
      if (o.zone) pr.onEnd = (p) => { if (p.life > 0 || true) C.zone(V(p.pos.x, G.world.floorBelow(p.pos.x, p.pos.y + 0.5, p.pos.z), p.pos.z), 3, 5, 'acid', this.dmg * 0.6, { enemy: true, elem: 'poison' }); };
      C.spawnProjectile(pr);
      if (kind === 'rock') G.sfx.whoosh(0.22, 0.9); else if (kind === 'fireball' || kind === 'bigfire') G.sfx.fire(from); else if (kind === 'orb' || kind === 'frostorb') G.sfx.magic(from, 'dark'); else G.sfx.spit(from);
    }
    blink(dir, d) {
      const np = this.pos.clone().addScaledVector(dir, d);
      const i = G.world.navIdx(np.x, np.z, this.pos.y);
      if (i < 0 || G.world.nb[i] || G.world.nf[i] === -Infinity || Math.abs(G.world.nf[i] - this.pos.y) > 2.5) return;
      if (this.flyer ? !E.airOk(np.x, np.z) : !E.walkOk(np.x, np.z, this.pos.y)) return; // (a sidestep, never on to a place you cannot reach)
      const puff = () => MV().mirror(() => G.fx.smoke(this.centerPos(), 8, 0.8, 0x1a1020, 0.5, 0.8));
      puff();
      this.pos.x = np.x; this.pos.z = np.z; if (!this.flyer && !this.def.hover) this.pos.y = G.world.nf[i];
      puff();
      G.sfx.magic(this.pos, 'dark');
    }
    // (quiet: without the puff it comes out in - on a friend's screen that comes with the host's effects, coop/client.js)
    setCloak(on, quiet) {
      if (this.cloakOn === on) return;
      this.cloakOn = on;
      for (const m of this.model.M.all) m.opacity = on ? 0.12 : 1;
      if (!on && !quiet) MV().mirror(() => G.fx.smoke(this.centerPos(), 6, 0.8, 0x2a3a1a, 0.4, 0.6));
    }
    burrowMove(tgt, toT, distH, dt, out) {
      const l = distH || 1;
      if (this.burrowed) {
        // underground: approach, then telegraph and erupt beneath the target
        this.model.group.visible = false;
        if (Math.random() < dt * 12) G.fx.dust(V(this.pos.x, G.world.navFloor(this.pos.x, this.pos.z, this.pos.y) + 0.05, this.pos.z), V(0, 1, 0), 0x6a5a48, 2);
        this._rumble = (this._rumble || 0) - dt; if (this._rumble <= 0 && distH < 20) { this._rumble = 0.8; G.sfx.monster(this.pos, 'rumble', 1.4, 0.5); }
        // (it lost you, or was held, while the ring ran on or went: it does not come up later out of the bare floor there)
        if (this.erupt && (!this.tele || G.game.time - this.erupt.last > 0.25)) { this.erupt = null; this.atkCd = 0.5; if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } }
        if (!this.erupt && distH < 4 && Math.abs(toT.y) < 2.5 && this.atkCd <= 0) { this.erupt = { t: 0, c: tgt.pos.clone() }; this.erupt.c.y = G.world.navFloor(tgt.pos.x, tgt.pos.z, tgt.pos.y); if (!isFinite(this.erupt.c.y)) this.erupt.c.y = tgt.pos.y; this.tele = G.fx.telegraph(this.erupt.c, 2.6, 0.85, 0xb06020); }
        if (this.erupt) {
          this.erupt.t += dt; this.erupt.last = G.game.time;
          if (this.erupt.t > 0.85) {
            this.pos.x = this.erupt.c.x; this.pos.z = this.erupt.c.z; this.pos.y = this.erupt.c.y;
            this.burrowed = false; this.model.group.visible = true; this.emergeT = 0; this.surfaceT = U.rand(3, 4.5);
            this.leapUp(9, this.pos);
            MV().seen('upburst', this.pos);
            E.all(this, tgt, (t) => { if (Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) < 2.6 && t.isPlayer && Math.abs(t.pos.y - this.pos.y) < 1.5 && E.reaches(this, t)) { C.damagePlayer(this.dmg * 1.3, { src: 'melee', attacker: this, blA: '地中からの突き上げ', pos: this.pos.clone(), elem: this.def.elem }); P.vel.y = 7; } });
            if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; }
            this.erupt = null; this.atkCd = this.def.cd;
          }
          return out;
        }
        const f = G.world.flowDir(this.pos.x, this.pos.z, out, this.pos.y);
        if (!f) { out.x = toT.x / l; out.z = toT.z / l; }
        out.speed = this.speed * 1.4;
        return out;
      }
      this.surfaceT -= dt;
      if (this.surfaceT <= 0) { this.burrowed = true; MV().mirror(() => G.fx.dust(this.pos, V(0, 1, 0), 0x7a6a50, 12)); G.sfx.monster(this.pos, 'rumble', 1.2, 0.7); this.atkCd = 1.5; return out; }
      // above ground: chase & bite
      if (distH < E.ARM.worm(this) && (Math.sin(this.yaw) * toT.x + Math.cos(this.yaw) * toT.z) / l > 0.5 && Math.abs(toT.y) < 2 && this.atkCd <= 0 && !this.vel.y && E.reaches(this, tgt)) {
        this.atkCd = 1.2; this.atk = 1; G.sfx.monster(this.pos, 'snarl', 0.7, 0.8);
        if (tgt.isPlayer) C.damagePlayer(this.dmg * 0.8, { src: 'melee', attacker: this, blA: '噛みつき', pos: this.pos.clone(), elem: this.def.elem });
        else if (tgt.decoy) tgt.decoy.t -= 1;
        else if (tgt.ally) tgt.ally.hurt(this.dmg * 0.8, this.def.elem);
      }
      out.x = toT.x / l; out.z = toT.z / l; out.speed = this.speed * 0.7;
      return out;
    }
    physics(dt, mx, mz, speed) {
      const w = G.world;
      if (w.updraft && !this.flyer && !this.custom && w.updraft.foe(this, dt)) return; // (the wind takes it back up onto firm ground: field_twister.js)
      const fly = this.flyer || (this.attackState && this.attackState.kind === 'swoop');
      // knockback decay: what the shove (vel, a blow, a leap, a dodge) carries it this frame is its exact path over the frame, in the
      // share of it a 144 Hz screen gave (KB_Q); at 144 Hz that is the speed already died for the frame, as it always was
      const kd = Math.exp(-KB_K * dt), kq = dt > 1e-6 && dt !== H144 ? (1 - kd) * KB_Q / dt : kd;
      const kvx = this.vel.x * kq, kvz = this.vel.z * kq;
      this.vel.x *= kd; this.vel.z *= kd;
      if (this.kbT > 0) this.kbT -= dt;
      let dx = mx * speed + kvx, dz = mz * speed + kvz;
      // separation
      for (const o of E.list) {
        if (o === this || !o.alive || o.custom) continue;
        const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z; const d2 = ox * ox + oz * oz;
        const rr = this.radius + o.radius;
        if (d2 < rr * rr && d2 > 0.0001) { const d = Math.sqrt(d2); const push = (rr - d) / rr * 6; dx += ox / d * push; dz += oz / d * push; }
        // (on the very same spot there is no way apart: the one first in the list steps back along its facing, the other forward along its own)
        else if (d2 <= 0.0001) { const k = E.list.indexOf(this) < E.list.indexOf(o) ? -6 : 6; dx += Math.sin(this.yaw) * k; dz += Math.cos(this.yaw) * k; }
      }
      // keep out of the player's body
      const px = this.pos.x - P.pos.x, pz = this.pos.z - P.pos.z, pd = Math.hypot(px, pz), pr = this.radius + 0.45;
      if (pd < pr && pd > 0.001 && Math.abs(this.pos.y - P.pos.y) < 1.8) { dx += px / pd * (pr - pd) * 10; dz += pz / pd * (pr - pd) * 10; }
      // (right on the player's spot there is no way out to push it: it steps back along its facing - else it stays there, its blows never meeting)
      else if (pd <= 0.001 && Math.abs(this.pos.y - P.pos.y) < 1.8) { dx -= Math.sin(this.yaw) * pr * 10; dz -= Math.cos(this.yaw) * pr * 10; }
      this.mv = U.damp(this.mv, Math.min(1, Math.hypot(mx, mz) * speed / Math.max(1, this.speed)), 8, dt);
      this.walk += Math.hypot(dx, dz) * dt * (3.2 / Math.max(0.6, this.model.scale));
      if (this.burrowed) {
        if (!w.trench && dx && !w.edgeSafe(this.pos, this.pos.x + dx * dt, this.pos.z)) dx = 0; // (never tunnels out under the void)
        if (!w.trench && dz && !w.edgeSafe(this.pos, this.pos.x, this.pos.z + dz * dt)) dz = 0;
        if (dx && E.walkOk(this.pos.x, this.pos.z, this.pos.y) && !E.walkOk(this.pos.x + dx * dt, this.pos.z, this.pos.y)) dx = 0; // (nor comes up where you cannot reach it)
        if (dz && E.walkOk(this.pos.x, this.pos.z, this.pos.y) && !E.walkOk(this.pos.x, this.pos.z + dz * dt, this.pos.y)) dz = 0;
        this.pos.x += dx * dt; this.pos.z += dz * dt; const f = w.navFloor(this.pos.x, this.pos.z, this.pos.y); if (isFinite(f)) this.pos.y = f; this.clampBounds(); return;
      }
      if (fly) {
        // 3D: maintain altitude above floor
        const fl = w.navFloor(this.pos.x, this.pos.z, this.pos.y);
        // pressed against a wall: climb over it
        this.climb = this.hitWallFlag ? Math.min(7, (this.climb || 0) + dt * 6) : Math.max(0, (this.climb || 0) - dt * 1.5);
        // (an attack may bring it down to a height of its own for as long as it lasts: low)
        const dip = this.attackState && this.attackState.low;
        let ty = (typeof dip === 'number' ? dip : Math.max(isFinite(fl) ? fl : 0, P.pos.y) + (this.def.hover ? 0.2 : this.alt)) + this.climb;
        if (this.airOn && w.navLayers > 1) { const b = this._band; ty = U.clamp(P.pos.y + (this.def.hover ? 0.2 : this.alt) + this.climb, b.lo, Math.max(b.lo, b.hi - this.height)); } // stay in the air band we are in: never through a slab
        // a roof, a ceiling, the rock over a tunnel: the underside of whatever is over it caps how high it goes (climbing over a wall or
        // following you up never takes it into them)
        const ceil = this.ceilAbove(Math.max(ty, this.pos.y));
        if (ceil < Infinity) ty = Math.min(ty, ceil - this.height - 0.1);
        // (pulled down by a chain to who hauls it, C.reel, and held there for as long as it is stunned)
        const low = this.reelY !== undefined; if (low) { if (this.reeled || this.st.stun > 0) ty = Math.min(ty, this.reelY); else this.reelY = undefined; }
        const diving = this.attackState && this.attackState.kind === 'swoop' && this.attackState.t >= this.attackState.wind;
        const yWas = this.pos.y;
        if (!diving) this.pos.y = U.damp(this.pos.y, ty, low ? 6 : 2.5, dt);
        // sinking, it stops on what it is over. (The walls push a body out sideways from 0.2 over its feet: one that sank that far into the
        // roof it was on was thrown off the roof's side, metres at a time)
        if (!diving && !this.def.hover && this.pos.y < yWas) { const fb = this.floorUnder(yWas); if (fb > -50 && this.pos.y < fb + 0.35) this.pos.y = Math.min(yWas, fb + 0.35); }
        if (ceil < Infinity && this.pos.y + this.height > ceil - 0.05) this.pos.y = ceil - this.height - 0.05;
        // nor up past the top of a roof it is beside (climbing a building's eave): it stays at the height it had
        if (this.pos.y > yWas && this.overRoof(this.pos.x, this.pos.z) && !this.overRoof(this.pos.x, this.pos.z, yWas)) this.pos.y = yWas;
        // the air it may be in (E.airOk): a move that would take it out of it (a chase, a dive, a shove, sliding along a wall) is cut short
        // where it would leave, keeping what slides along the border
        const near = this._apw === w && Math.abs(this._apx - this.pos.x) < 3 && Math.abs(this._apz - this.pos.z) < 3; // (where the last frame left it, in this area: a dive moves it before this; a teleport is not a move)
        const px = near ? this._apx : this.pos.x, pz = near ? this._apz : this.pos.z;
        this.hitWallFlag = this.pushOut(dx * dt, dz * dt, this.pos.y + 0.2, this.pos.y + this.height);
        // ...and (a one-storey field) never on over a roof: the hall under it is yours to walk, the top of it no place for a flyer
        const free = (x, z) => E.airOk(x, z) && !this.overRoof(x, z);
        // (never back into a wall: pushed out of one over the border, a dive's way along it was half given back to it, and it hung in there)
        if (!free(this.pos.x, this.pos.z) && free(px, pz)) {
          if (free(this.pos.x, pz) && !this.inWall(this.pos.x, pz)) this.pos.z = pz; else if (free(px, this.pos.z) && !this.inWall(px, this.pos.z)) this.pos.x = px; else { this.pos.x = px; this.pos.z = pz; }
          this.vel.x = 0; this.vel.z = 0;
          if (diving) this.hitWallFlag = true; // (a dive that meets the border ends there, as at a wall)
        }
        if (this.hitWallFlag && G.Strata.doors.length && !this.boss) G.Strata.bash(this, dt);
        if (!this.def.hover) {
          const fb = this.floorUnder(near && this._apy !== undefined ? this._apy : this.pos.y);
          if (fb > -50 && this.pos.y < fb + 0.35) {
            this.pos.y = fb + 0.35;
            const A = this.attackState;
            if (diving && A.dir && A.dir.y < 0) { A.dir.y = 0; if (A.dir.lengthSq() > 1e-4) A.dir.normalize(); A.groundT = (A.groundT || 0) + dt; }
          }
        }
        this.clampBounds();
        this._apx = this.pos.x; this._apz = this.pos.z; this._apy = this.pos.y; this._apw = w;
        this.grounded = false;
        return;
      }
      // strata: walkers never step out over the lava trench; one that lands in it anyway is thrown back out, like off a trampoline
      if (w.trench) {
        if (this.tramp) { dx = this.tramp.vx; dz = this.tramp.vz; this.tramp.t -= dt; if (this.tramp.t <= 0 || (this.grounded && this.tramp.t < 0.9)) this.tramp = null; }
        else {
          const r = Math.min(this.radius, 0.6) + 0.15;
          if (dx && !w.walkerSafe(this.pos, this.pos.x + dx * dt + Math.sign(dx) * r, this.pos.z)) { dx = 0; this.vel.x = 0; }
          if (dz && !w.walkerSafe(this.pos, this.pos.x, this.pos.z + dz * dt + Math.sign(dz) * r)) { dz = 0; this.vel.z = 0; }
        }
      }
      // the void (chasms, the gaps between the sky islands): a walker never steps, leaps or is jostled out over an edge on its own;
      // only a blow of yours (knockback) can throw it off
      const edge = !w.trench && !(this.kbT > 0), air = !this.grounded, sx = this.pos.x, sz = this.pos.z;
      // (each test looks at the ground where the body's front would be; a frame that moves it further than about its own radius - a long
      // frame on a slow PC, a leap - is looked at all along the way, never only at its end: else a leap could clear a gap on paper and
      // leave the body over it)
      const er = Math.min(this.radius, 0.6) + 0.15;
      if (edge) {
        const r = er;
        if (dx && !this.edgeWay(w, this.pos, dx * dt, 0, Math.sign(dx) * r, 0, er, air)) { dx = 0; this.vel.x = 0; }
        if (dz && !this.edgeWay(w, this.pos, 0, dz * dt, 0, Math.sign(dz) * r, er, air)) { dz = 0; this.vel.z = 0; }
        if (dx && dz && !this.edgeWay(w, this.pos, dx * dt, dz * dt, Math.sign(dx) * r * 0.7, Math.sign(dz) * r * 0.7, er, air)) { if (Math.abs(dx) < Math.abs(dz)) dx = 0; else dz = 0; } // (round an outer corner of the edge)
      }
      // (off its feet for a frame is still walking: a crack in the floor before a step dropped a small foe for one frame, the step was a wall
      // to it in that frame, and it was thrown back from it again and again)
      if (this.grounded) this._gT = G.game.time;
      const afoot = !this.boss && (this.grounded || this.vel.y <= 0 && G.game.time - (this._gT ?? -9) < 0.15);
      this.hitWallFlag = this.pushOut(dx * dt, dz * dt, this.pos.y + 0.6, this.pos.y + this.height, afoot);
      // (nor is it shoved out over the edge by a wall it slid along: a railing's end, a pillar by the brink)
      if (edge && (this.pos.x !== sx || this.pos.z !== sz) && !this.edgeWay(w, (this._eq || (this._eq = V())).set(sx, this.pos.y, sz), this.pos.x - sx, this.pos.z - sz, 0, 0, er, air)) { this.pos.x = sx; this.pos.z = sz; }
      // nor ever on to floor you cannot walk to (a ledge a blow lifts it on to, a pit it is shoved down into, a wall's top): whatever moves
      // it (its own steps, a shove, a blow), it stops where that floor begins. Over the void a blow still throws it off (a fall).
      if ((this.pos.x !== sx || this.pos.z !== sz) && !this.boss && E.walkOk(sx, sz, this.pos.y) && !E.walkOk(this.pos.x, this.pos.z, this.pos.y)) {
        if (E.walkOk(this.pos.x, sz, this.pos.y)) this.pos.z = sz; else if (E.walkOk(sx, this.pos.z, this.pos.y)) this.pos.x = sx; else { this.pos.x = sx; this.pos.z = sz; }
        this.vel.x = 0; this.vel.z = 0;
      }
      if (this.hitWallFlag && G.Strata.doors.length && !this.boss) G.Strata.bash(this, dt);
      // deep water (the drowned town): a walker pressed against a ledge (a wall's top, a step out of it) rises slowly up the water, to the
      // surface at most, and so climbs out onto it (the nav lets it head there: world.js canStep). Once it rises it keeps rising a moment
      // even when it stops pressing (a shove, a turn); this._deep: under the surface, for its choices (decideMove, tryAttack)
      const deepQ = w.deepWater && !this.boss ? w.deepWater.find((q) => this.pos.x > q.x0 && this.pos.x < q.x1 && this.pos.z > q.z0 && this.pos.z < q.z1 && this.pos.y < q.y - 0.05) : null;
      this._deep = !!deepQ;
      // (what it pressed against at the surface may be nothing it can get on to: the side of a bridge a metre over the water, which it walks
      // under on the bed. Its lunge lifted it into that, it rose, and it hung there pressing at the bridge's side for good. A foe that has
      // been at the surface a while and is still afloat lets go, sinks to the bed and stays down a few seconds)
      if (this.grounded) this._surfT = 0;
      if (this._sinkT > 0) this._sinkT -= dt;
      if (this._surfHold > 0) { this._surfHold -= dt; this._surfT = (this._surfT || 0) + dt; }
      if (deepQ) {
        if (this.hitWallFlag && (dx || dz) && !(this._sinkT > 0)) this.swimUpT = E.SWIM_KEEP;
        if (this.swimUpT > 0) {
          this.swimUpT -= dt; this.vel.y = Math.max(this.vel.y, E.SWIM_RISE + 22 * dt);
          if (this.pos.y > deepQ.y - 0.3) this._surfHold = 0.3;
          if (this._surfT > E.SWIM_GIVEUP) { this._surfT = 0; this._surfHold = 0; this.swimUpT = 0; this._sinkT = E.SWIM_SINK; }
        }
      } else this.swimUpT = 0;
      // vertical / ground
      // (a leap kept low under a roof falls slower until it is down, or until something else throws it: leapUp)
      if (this.arcT > 0) { this.arcT -= dt; if (this.grounded || deepQ || this.vel.y > this.arcV + 0.01) this.arcT = 0; }
      const grav = this.arcT > 0 ? this.arcG : 22 * G.gravK();
      this.vel.y -= grav * dt; this.arcV = this.vel.y;
      if (deepQ && deepQ.open && this.vel.y < -E.SINK_OPEN) this.vel.y = -E.SINK_OPEN; // (water with no bed, the frozen lake: a body sinks through it, it does not fall)
      // (in the air out of the water it rises and falls as it did on a 144 Hz screen, at any rate: by the speed after this frame's gravity,
      // and 22·dt·(dt − 1/144)/2 more - nothing at 144 Hz. A leap so goes as high and as far, and lands when it did, on any screen)
      let ny = this.pos.y + this.vel.y * dt + (deepQ || this.grounded ? 0 : grav / 2 * dt * (dt - H144));
      // rising (a blow, a leap): the head stops under what is over it. Without this the wall test (pushOut) found the body's centre inside
      // the slab the head had entered and threw it sideways to the slab's edge: a tall foe struck in a low room, out through its wall
      if (this.vel.y > 0 && !this.boss && !this.tramp && !deepQ) {
        const h0 = this.pos.y + this.height, hq = E._hdQ || (E._hdQ = []); hq.length = 0;
        w.query(this.pos.x - 0.05, h0, this.pos.z - 0.05, this.pos.x + 0.05, ny + this.height + 0.02, this.pos.z + 0.05, hq);
        let cl = Infinity; for (const c of hq) if (c.y0 >= h0 && c.y0 < cl) cl = c.y0;
        hq.length = 0;
        if (ny + this.height > cl - 0.02) { ny = cl - this.height - 0.02; this.vel.y = 0; }
      }
      // (what it stands on is looked for half its width about it - but while it makes its way off a rim, down into the cell the route is in
      // (rimDir), no wider than that cell: over a body wider than two metres the floor beside held it up in the middle of it for good, at
      // the sides of stairs above all, turning to and fro. The elite hunt's great foes never wider than a cell: on a stair they stood a metre over
      // the step under their middle, which read as a rim again, up and down for good; where the steps are a wall to their breadth they draw
      // it in, hunt.js)
      // (kept narrow all the way down, until it lands lower: back to its breadth in the middle of the fall, it was lifted up again)
      if (this.grounded && this._rimY !== undefined && this.pos.y < this._rimY - 0.3) this._rimY = undefined;
      const offRim = G.game.time - (this._rimT || -9) < 0.1; if (offRim) this._rimY = this.pos.y;
      const ft = Math.min(this.radius * 0.5, offRim || G.game.time - (this._rimT || -9) < 0.7 && this._rimY !== undefined ? 0.1 : 9);
      const a = w.query(this.pos.x - ft, ny - 0.05, this.pos.z - ft, this.pos.x + ft, this.pos.y + 0.85, this.pos.z + ft);
      let top = -Infinity; for (const c of a) if (c.y1 <= this.pos.y + 0.86 && c.y1 > top) top = c.y1;
      if (top > -Infinity && ny <= top) { this.pos.y = U.damp(this.pos.y, top, 18, dt); if (top - this.pos.y < 0.02) this.pos.y = top; if (this.vel.y < 0) this.vel.y = 0; this.grounded = true; }
      else { this.pos.y = ny; this.grounded = false; }
      if (this.grounded) this._lastGY = this.pos.y;
      if (this.pos.y < w.killY) {
        // thrown into the void: it dies, and its body is laid out on the nearest ground by the edge (so it can still be searched)
        const g = !this.boss && !this.custom && w.nearestGround(this.pos.x, this._lastGY ?? 0, this.pos.z);
        if (g) { this.pos.copy(g); this.vel.set(0, 0, 0); G.fx.smoke(this.pos.clone().setY(g.y + 0.4), 8, 1, 0x1a1412, 0.8, 1); }
        this.hp = 0; C.killEnemy(this, { src: 'fall' }, 0);
      }
      if (w.trench && this.grounded && !this.tramp && this.pos.y < w.trench.y + 0.6 && this.pos.z > w.trench.zN && this.pos.z < w.trench.zS && this.pos.x > w.trench.w[U.clamp(Math.floor(this.pos.z), 0, w.trench.w.length - 1)] && this.pos.x < w.trench.e[U.clamp(Math.floor(this.pos.z), 0, w.trench.w.length - 1)]) {
        const T = w.trench, zi = U.clamp(Math.floor(this.pos.z), 0, T.w.length - 1), wl = T.w[zi], er = T.e[zi];
        // the nearest way out: the west bank, the east bank, or round the north / south end
        const dW = this.pos.x - wl, dE = er - this.pos.x, dN = this.pos.z - T.zN, dS = T.zS - this.pos.z, m = Math.min(dW, dE, dN, dS);
        const tx = m === dW ? wl - 1.8 : m === dE ? er + 1.8 : this.pos.x, tz = m === dN ? T.zN - 1.8 : m === dS ? T.zS + 1.8 : this.pos.z;
        this.vel.y = 12.5; this.grounded = false;
        this.tramp = { vx: (tx - this.pos.x) / 1.05, vz: (tz - this.pos.z) / 1.05, t: 1.25 };
        G.fx.flash(this.pos.clone().setY(this.pos.y + 0.3), T.blue ? G.Blue.T.col : 0xff7a30, 30, 0.25, 6);
        for (let k = 0; k < 6; k++) G.fx.flameLick(this.pos.x + U.rand(-0.6, 0.6), this.pos.y + 0.05, this.pos.z + U.rand(-0.6, 0.6), U.rand(1.2, 2), T.blue ? G.Blue.T.col : undefined);
        G.sfx.bounce(this.pos, 9); G.sfx.lava(this.pos);
      }
      this.clampBounds();
    }
    // dragged towards `to` along the floor, `most` m at the most (a chain of yours, combat.js C.reel): in pieces shorter than it is wide, each as a step of
    // its own - a wall stops it, up a step it would walk up it goes, and where the floor ends, or none it may stand on begins, it stays. Returns how far it got
    dragTo(to, most) {
      const w = G.world, p = this.pos, x0 = p.x, z0 = p.z, l = Math.hypot(to.x - x0, to.z - z0); if (!(l > 1e-3) || !(most > 0)) return 0;
      const n = Math.max(1, Math.ceil(most / U.clamp(this.radius * 0.5, 0.1, 0.3))), er = Math.min(this.radius, 0.6) + 0.15, ax = (to.x - x0) / l, az = (to.z - z0) / l, ux = ax * most / n, uz = az * most / n;
      const free = (x, z) => E.airOk(x, z) && !this.overRoof(x, z), out = [];
      for (let i = 0; i < n; i++) {
        const sx = p.x, sz = p.z, sy = p.y;
        if (this.flyer) { this.pushOut(ux, uz, sy + 0.2, sy + this.height); if (free(p.x, p.z) || !free(sx, sz)) continue; p.x = sx; p.z = sz; break; }
        if (w.trench ? !w.walkerSafe(p, sx + ux + ax * er, sz + uz + az * er) : !this.edgeWay(w, p, ux, uz, ax * er, az * er, er, !this.grounded)) break;
        if (this.burrowed) { p.x += ux; p.z += uz; } else this.pushOut(ux, uz, sy + 0.6, sy + this.height, true);
        if (E.walkOk(sx, sz, sy) && !E.walkOk(p.x, p.z, sy)) { p.x = sx; p.z = sz; break; }
        const ft = Math.min(this.radius * 0.5, 0.4); out.length = 0; w.query(p.x - ft, sy, p.z - ft, p.x + ft, sy + 0.85, p.z + ft, out);
        for (const c of out) if (c.y1 <= sy + 0.86 && c.y1 > p.y) p.y = c.y1;
      }
      return Math.hypot(p.x - x0, p.z - z0);
    }
    // world.edgeSafe all along a move from p by (ex, ez), the point looked at (ox, oz) ahead of the body's centre: in pieces no longer
    // than step (one piece - the end alone, as before - for a move shorter than that, as nearly every move of a frame at 60 Hz and up is)
    edgeWay(w, p, ex, ez, ox, oz, step, air) {
      const n = Math.max(1, Math.ceil(Math.hypot(ex, ez) / step - 1e-9));
      for (let k = n; k >= 1; k--) if (!w.edgeSafe(p, p.x + ex * k / n + ox, p.z + ez * k / n + oz, air)) return false;
      return true;
    }
    clampBounds() { const w = G.world; this.pos.z = U.clamp(this.pos.z, 0.5, w.D - 0.5); if (w.nooks) { const [lo, hi] = w.xLimits(this.pos.z, this.pos.y, 0.5); this.pos.x = U.clamp(this.pos.x, lo, hi); } else this.pos.x = U.clamp(this.pos.x, 0.5, w.W - 0.5); }
    // would this body, at (x, z) at its height, be over a roof (something whose underside is over the head room of the floor there and
    // whose top is under the body)? One-storey fields only: in the storeyed ones the slabs between storeys are what it flies over
    overRoof(x, z, y) {
      const w = G.world; if ((w.L || 1) > 1) return false;
      const i = w.navIdx(x, z); if (i < 0) return false;
      const fl = w.nf[i]; if (!(fl > -50)) return false;
      const yy = y === undefined ? this.pos.y : y, out = E._roofQ || (E._roofQ = []); out.length = 0;
      // (a top up to 0.2 over the feet counts: pushOut walls the body only from 0.2 up, so a roof whose top is a little over the feet would
      // neither stop it nor count, and the floor under it would then lift it on to that roof)
      w.query(x - 0.1, fl + 2.2, z - 0.1, x + 0.1, yy + 0.2, z + 0.1, out);
      let roof = false; for (const c of out) if (c.y0 > fl + 2.2 && c.y1 <= yy + 0.2 && !c.navIgnore && !c.dest) { roof = true; break; }
      out.length = 0; return roof;
    }
    // the underside of the lowest solid thing over this body, up to yTo + its height (Infinity: open sky)
    // the floor under a flyer: the highest top up to 1.2 over its feet (the ground a dive took it into, a floor it sank to). What was over
    // it a moment ago is left out (yWas: its feet then): a slab whose underside was above them is a ceiling, and taking its top for the
    // floor lifted the body up through it (from under a room's ceiling into the roof over it, which then threw it out sideways)
    floorUnder(yWas) {
      const w = G.world, x = this.pos.x, z = this.pos.z, y = this.pos.y + 1.2, out = E._flQ || (E._flQ = []); out.length = 0;
      w.query(x - 0.01, -60, z - 0.01, x + 0.01, y + 0.01, z + 0.01, out);
      let best = -100; for (const c of out) if (c.y1 <= y + 0.02 && c.y1 > best && c.y0 < yWas + 0.2) best = c.y1;
      out.length = 0; return best;
    }
    // off its feet at vy, to come down at `to` (the end of its run along the floor when not given) T s later: as high as that takes it
    // under the open sky; lower under a roof, and lighter for as long as it lasts, so that it is down there at the same moment
    leapUp(vy, to, T) {
      const w = G.world, q = this.vel; T = T || vy / 11;
      const far = (1 - Math.exp(-KB_K * T)) / KB_K, b = to || V(this.pos.x + q.x * far, this.pos.y, this.pos.z + q.z * far), h0 = 2.75 * T * T;
      const h = w && w.arcRoom ? w.arcRoom(this.pos, b, h0, this.height, this.radius * 0.5) : h0;
      q.y = vy; this.arcT = 0; this.grounded = false;
      if (h < h0) { const h1 = Math.max(h, 0.04); q.y = (b.y - this.pos.y + 4 * h1) / T; this.arcG = 8 * h1 / (T * T); this.arcT = T + 0.05; this.arcV = q.y; }
      else if (G.gravK() !== 1) { this.arcG = 22; this.arcT = T + 0.05; this.arcV = q.y; } // (where things weigh less: down at the moment its ring says)
    }
    ceilAbove(yTo) {
      const w = G.world, r = this.radius * 0.6, y0 = this.pos.y + 0.2, out = E._ceilQ || (E._ceilQ = []); // (from just over the feet: a slab it has begun to rise or dive into is a ceiling too, never a wall to be shoved sideways out of)
      out.length = 0;
      w.query(this.pos.x - r, y0, this.pos.z - r, this.pos.x + r, Math.max(yTo, this.pos.y) + this.height + 0.6, this.pos.z + r, out);
      let best = Infinity;
      for (const c of out) if (c.y0 >= y0 && c.y0 < best && !c.navIgnore && !c.dest) best = c.y0;
      out.length = 0;
      return best;
    }
    // the middle of a flyer's body, moved to (x, z), inside a wall (as pushOut has it: one only its head is in is a ceiling)
    inWall(x, z) {
      const y0 = this.pos.y + 0.2, y1 = this.pos.y + this.height, out = E._inQ || (E._inQ = []); out.length = 0;
      G.world.query(x - 0.01, y0, z - 0.01, x + 0.01, y1, z + 0.01, out);
      let hit = false; for (const c of out) if (!c.navIgnore && !c.dest && c.y1 > y0 && c.y0 < y1 - 0.5) { hit = true; break; }
      out.length = 0; return hit;
    }
    // circle vs AABB push-out within a vertical band; returns true if blocked
    flyClear(a, b) {
      const w = { los: (p, q) => { const v = q.clone().sub(p), l = v.length(); return l < 0.01 || !G.world.raycast(p, v.divideScalar(l), l - 0.05, { bars: true }); } }; if (!w.los(a, b)) return false;   // (a body's way: no grille lets it through)
      const d = b.clone().sub(a); d.y = 0; const L = d.length(); if (L < 0.01) return true;
      const sx = -d.z / L * this.radius * 0.7, sz = d.x / L * this.radius * 0.7;
      return w.los(V(a.x + sx, a.y, a.z + sz), V(b.x + sx, b.y, b.z + sz)) && w.los(V(a.x - sx, a.y, a.z - sz), V(b.x - sx, b.y, b.z - sz));
    }
    // a step of 0.6 to 0.8 m: the ways take a walker up it (world.js canStep) and the ground test lifts it there (tick), but the walls of its
    // body begin 0.6 m over its feet, so it was held off the step's face and pressed at it for good. True for a top the ways walk on
    stepTop(c, cx, cz) {
      if (c.dest || c.navIgnore || c.y1 > this.pos.y + 0.82) return false;
      const w = G.world; if (!w.nf) return false;
      const ux = cx - this.pos.x, uz = cz - this.pos.z, l = Math.hypot(ux, uz) || 1;
      for (const q of STEP_IN) {
        const i = w.navIdx(cx + ux / l * q, cz + uz / l * q, c.y1);
        if (i >= 0 && !w.nb[i] && Math.abs(w.nf[i] - c.y1) < 0.06) return true;
      }
      return false;
    }
    pushOut(dx, dz, y0, y1, climb) {
      // (thrown, or charging, it goes further in one frame than half its width: in one piece it came to stand more than half way through a wall
      // 0.3 m thick, and that let it out on the far side. So in pieces, as dragTo has it)
      const l = Math.hypot(dx, dz), most = U.clamp(this.radius * 0.5, 0.08, 0.25);
      if (l > most) { const n = Math.ceil(l / most); let hit = false; for (let i = 0; i < n; i++) if (this.pushOut(dx / n, dz / n, y0, y1, climb)) hit = true; return hit; }
      const w = G.world, r = this.radius * 0.8;
      this.pos.x += dx; this.pos.z += dz;
      let blocked = false;
      // (the top of the step it is at. What stands on that top and is no more than 0.6 m high - a porch's low rails - is no wall to it up
      // there, so not on the way up either: a brute, wider than the way between two rails, stood before such a step for good. A step is
      // looked for from just over the feet: from half way up, the last one is a low one, no wall itself, and its rails still were)
      const yq = climb ? Math.min(y0, this.pos.y + 0.2) : y0, a = w.query(this.pos.x - r, yq, this.pos.z - r, this.pos.x + r, y1, this.pos.z + r);
      let up = -Infinity;
      if (climb) for (const c of a) {
        if (!(c.y1 > up) || c.y1 > this.pos.y + 0.82) continue;
        const cx = U.clamp(this.pos.x, c.x0, c.x1), cz = U.clamp(this.pos.z, c.z0, c.z1);
        if (Math.hypot(this.pos.x - cx, this.pos.z - cz) < r && this.stepTop(c, cx, cz)) up = c.y1;
      }
      for (const c of a) {
        const cx = U.clamp(this.pos.x, c.x0, c.x1), cz = U.clamp(this.pos.z, c.z0, c.z1);
        let ox = this.pos.x - cx, oz = this.pos.z - cz; let d = Math.hypot(ox, oz);
        if (d >= r || c.y1 <= y0 || c.y1 <= up || c.y0 >= up - 0.1 && c.y1 <= up + 0.6) continue;
        // (headsPass: a field of pieces that hang in the air. The ground plan leads a walker under whatever leaves it 1.9 m, and a tall one's
        // head, held from the side by a piece of wall over the way, wedged it there for good: nothing that high is a wall to it)
        if (w.headsPass && !this.flyer && c.y0 >= this.pos.y + 1.9) continue;
        if (d < 1e-4) { // center inside: push along least penetration
          // only the head is in it (a ceiling the body rose into): that is settled up and down, never by a throw to the slab's far edge
          // (nor, to a walker, is what hangs over the 1.9 m the ground plan asks for, world.js nb, a wall: an elder ogre in a low house was thrown out through its wall)
          if (c.y0 >= (this.flyer ? y1 - 0.5 : Math.min(y1 - 0.5, this.pos.y + 1.9))) continue;
          const pen = [[this.pos.x - c.x0, -1, 0], [c.x1 - this.pos.x, 1, 0], [this.pos.z - c.z0, 0, -1], [c.z1 - this.pos.z, 0, 1]].sort((p, q) => p[0] - q[0])[0];
          this.pos.x += pen[1] * (pen[0] + r); this.pos.z += pen[2] * (pen[0] + r);
        } else { this.pos.x += ox / d * (r - d); this.pos.z += oz / d * (r - d); }
        blocked = true;
      }
      return blocked;
    }
    animate(dt) {
      const m = this.model;
      m.group.position.copy(this.pos);
      m.group.rotation.y = this.yaw;
      const stunned = this.st.stun > 0 || this.st.frozen > 0;
      if (!(this.animT >= 0)) this.animT = 0; // (never leave it unset: a foe stunned before its first frame fed NaN into every pose and its corpse box)
      if (!stunned || !(this.st.frozen > 0)) this.animT += dt * (this.st.frozen > 0 ? 0 : 1);
      const fin = (v) => (Number.isFinite(v) ? v : 0);
      // (what pose() laid over it last frame, taken back first: a body that sets its frame afresh in its own pose had it taken off twice, and showed none of it)
      { const I = m.inner, o = this._po; if (I && o) { I.rotation.x -= o[0]; I.rotation.z -= o[1]; I.position.x -= o[2]; I.position.z -= o[3]; I.position.y -= o[4]; o[0] = o[1] = o[2] = o[3] = o[4] = 0; } }
      if (m.J && !m.worm) m.animate({ walk: fin(this.walk), mv: fin(this.mv), atk: fin(this.atk), wind: fin(this.wind), flinch: fin(this.flinch), t: this.animT, stunned, throwing: this.attackState && this.attackState.throwing });
      if (m.worm) this.animateWorm(dt);
      this.pose(dt);
      if (this.atk > 0 && !this.attackState) this.atk = Math.max(0, this.atk - dt * 3);
      this.condLook(dt);
      // ornament particles
      const def = this.def;
      if (def.orn === 'ember' && Math.random() < dt * 6) G.fx.flameLick(this.pos.x + U.rand(-0.3, 0.3), this.pos.y + this.height * 0.7, this.pos.z + U.rand(-0.3, 0.3), 0.6);
      if (def.orn === 'wisps' && Math.random() < dt * 8) G.fx.norm.spawn(this.pos.x, this.pos.y + this.height * 0.7, this.pos.z, U.rand(-0.3, 0.3), 0.5, U.rand(-0.3, 0.3), 1, 0.2, 0.6, 0.05, 0.02, 0.08, 0.6, -0.2, 1);
      if (def.orn === 'sparks' && Math.random() < dt * 4) G.fx.arcsOn(this.centerPos(), this.radius * 0.7, this.height * 0.6, 1);
      if (def.orn === 'ice' && Math.random() < dt * 3) G.fx.norm.spawn(this.pos.x, this.pos.y + this.height * 0.5, this.pos.z, 0, -0.3, 0, 1, 0.15, 0.5, 0.78, 0.82, 0.86, 0.36, 0.05, 1);
      if (this.auraRing) this.auraRing.rotation.z += dt;
      if (this.auraArea) this.auraArea.touch();
      if (this.ring) this.ring.rotation.z -= dt * 2;
    }
    // how its body shows the conditions on it: recoloured, coated, and what rises off it (the hall's targets too: lobby.js)
    condLook(dt) {
      const m = this.model;
      // hit flash & status tint: every condition recolours the body so it reads at a glance
      const flash = Math.max(0, 1 - (G.game.time - this.lastHitT) * 8);
      const S = this.st, gt = G.game.time, ph = this.phase || (this.phase = Math.random() * 6);
      const pulse = 0.65 + 0.35 * Math.sin(gt * 7 + ph);
      const tint = TINT.setRGB(0, 0, 0);
      let aura = null, auraK = 0;
      const addT = (r, g, b, k) => { tint.r += r * k; tint.g += g * k; tint.b += b * k; };
      const want = (c, k) => { if (k > auraK) { aura = c; auraK = k; } };
      // (each condition shows on the body as what it is: smouldering, sick, rimed, blackened. No halo of colour: what rises off it and
      // runs over it is in updateAura)
      const flick = 0.55 + 0.25 * Math.sin(gt * 9.3 + ph) + 0.2 * Math.sin(gt * 23.1 + ph * 3);
      if (this.cursed) { addT(-0.1, -0.1, -0.09, 1); want(0x1a141a, 0.55); }
      if (this.mut) { if (G.fx.tone) G.fx.tone(this.mutCol, MUTC); else MUTC.set(this.mutCol); addT(MUTC.r * 0.12, MUTC.g * 0.12, MUTC.b * 0.12, 0.7 + 0.3 * Math.sin(gt * 4 + ph)); want(this.mutCol, 0.6); }
      if (this.stalker) { addT(-0.2, -0.2, -0.2, 1); want(0x300008, 0.95); }
      if (this.champion) { addT(0.16, 0.035, 0.0, 0.8); want(0xff3018, 0.6); }
      if (this.tgtFx) { const k = 0.6 + 0.4 * Math.sin(gt * 6 + ph); this.tgtFx.om.color.setHex(this.tgtFx.col).multiplyScalar(0.7 + 0.6 * k); this.tgtFx.beam.material.opacity = 0.22 + 0.25 * k; }
      if (S.burn > 0) { addT(0.34, 0.085, 0.0, flick); want(0xff6a10, 0.9); }
      if (S.poison > 0) { addT(0.07, 0.085, 0.0, Math.min(1, 0.5 + (S.poisonStacks || 1) * 0.12)); want(0x70e020, 0.8); }
      if (S.frozen > 0) { addT(0.16, 0.19, 0.22, 1); want(0xa0e0ff, 1); }
      // (ice laid on it slows it: a light frosting - element.js EL.slowOf)
      const iced = !!(G.Elem && G.Elem.slowOf(this) > 0);
      if (!(S.frozen > 0) && iced) { addT(0.05, 0.065, 0.085, 0.6); want(0x80c8ff, 0.7); }
      if (S.stun > 0 && !(S.frozen > 0)) want(0xffe040, 0.7);
      if (S.slow > 0 || S.shellSlow > 0) addT(0.0, 0.02, 0.05, 1);
      if (S.mark > 0) { addT(0.3, 0.035, 0.02, pulse); want(0xff4040, 0.5); }
      if (S.bane > 0) { addT(0.014, 0.009, -0.045, 1); want(0x221c04, 0.6); }   // (強酸: stained a dull yellow)
      if (S.fear > 0) { addT(0.11, 0.115, 0.13, 0.7 + 0.3 * Math.sin(gt * 13 + ph)); want(0x8040c0, 0.6); }   // (blanched)
      { const ck = S.frozen > 0 ? 'rime' : S.poison > 0 ? 'poison' : iced ? 'frost' : null; if (ck !== (this._coatK || null)) this.coat(ck); }
      for (const mat of m.M.all) {
        if (mat === m.M.eye || !mat.emissive) continue;
        if (!mat.userData.base) mat.userData.base = mat.emissive.clone();
        mat.emissive.copy(mat.userData.base).add(tint);
        if (flash > 0) mat.emissive.add(FLASH.setRGB(flash * 0.6, flash * 0.5, flash * 0.45));
      }
      this.updateAura(dt, aura, auraK);
    }
    // what shows about a body in each condition, read from six metres without the bar's marks (col / k, the strongest condition's
    // colour, are no longer drawn as a halo: each condition is the thing it is, in its shape, its movement and how much of it there is).
    // Burning: flames on it (combat.js). Poisoned: a murk in blotches on it (coat), drips and a murk at its feet (combat.js). Shocked:
    // arcs running over it (combat.js). Frozen: rimed over (coat). Chilled: frost settling on what faces up (coat), cold air pouring off it.
    updateAura(dt, col, k) {
      const S = this.st, gt = G.game.time, p = this.pos, h = this.height, r = this.radius, R = Math.random;
      if (this.auraSpr) this.auraSpr.visible = false;
      if (this.cloaked) return;
      const rx = () => (R() - 0.5) * r * 1.3, ry = () => p.y + h * (0.25 + R() * 0.65);
      if (S.frozen > 0 && R() < dt * 9) G.fx.norm.spawn(p.x + rx(), ry(), p.z + rx(), 0, -0.25, 0, 1.4, 0.2, 0.8, 0.8, 0.84, 0.88, 0.34, 0.15, 1.5);
      if (S.frozen > 0 && R() < dt * 4) G.fx.add.spawn(p.x + rx(), ry(), p.z + rx(), 0, 0, 0, 0.22, 0.05, 0.02, 0.75, 0.8, 0.86, 0.9, 0, 0);
      else if (G.Elem && G.Elem.slowOf(this) > 0 && R() < dt * 8) G.fx.norm.spawn(p.x + rx() * 0.7, p.y + h * (0.55 + R() * 0.4), p.z + rx() * 0.7, 0, -0.35, 0, 1.3, 0.15, 0.75, 0.8, 0.84, 0.88, 0.36, 0.2, 1.2);
      // stunned: no stars. Dust shaken off it hangs and drifts round its head; at its feet, a ring of dust where it sagged
      if (S.stun > 0 && !(S.frozen > 0)) {
        if (R() < dt * 20) { const a = gt * 2.2 + R() * 6.283, rr = Math.max(0.3, r * 0.75); G.fx.norm.spawn(p.x + Math.cos(a) * rr, p.y + h * (0.88 + R() * 0.18), p.z + Math.sin(a) * rr, -Math.sin(a) * 0.7, -0.05, Math.cos(a) * 0.7, 1.1, 0.16, 0.42, 0.52, 0.49, 0.44, 0.42, 0.05, 0.6); }
        if (R() < dt * 12) { const a = R() * 6.283, rr = r * (0.9 + R() * 0.4); G.fx.norm.spawn(p.x + Math.cos(a) * rr, p.y + 0.08, p.z + Math.sin(a) * rr, Math.cos(a) * 0.5, 0.15, Math.sin(a) * 0.5, 1.2, 0.25, 0.7, 0.5, 0.47, 0.42, 0.4, 0.1, 1.5); }
      }
      // cursed: black smoke pouring up off it; a champion: embers going up off it
      if (this.cursed && R() < dt * 16) G.fx.norm.spawn(p.x + rx(), p.y + R() * h * 0.8, p.z + rx(), 0, 0.7 + R() * 0.7, 0, 1.3, 0.35, 1.15, 0.13, 0.12, 0.125, 0.8, -0.2, 1); // (grey-black: black alone is lost against a dark ground)
      if (this.champion && R() < dt * 6) G.fx.add.spawn(p.x + rx(), p.y + R() * h, p.z + rx(), 0, 1 + R(), 0, 0.6, 0.05, 0.02, 1.0, 0.4, 0.1, 0.9, -0.2, 0.3);
      // marked: a cross daubed in red on its chest (always the side toward the eye: it is painted on it, front and back)
      if (S.mark > 0) {
        if (!this._daub) { this._daub = new THREE.Sprite(daubMat()); this._daub.renderOrder = 6; G.scene.add(this._daub); }
        const c = this.centerPos(), cam = G.camera.position, dx = cam.x - c.x, dz = cam.z - c.z, l = Math.hypot(dx, dz) || 1, sz = Math.max(0.3, Math.min(0.7, r * 0.75));
        this._daub.position.set(c.x + dx / l * r * 0.75, p.y + h * 0.66, c.z + dz / l * r * 0.75); this._daub.scale.set(sz, sz, 1); this._daub.visible = true;
      } else if (this._daub) this._daub.visible = false;
      // marked: blood running down it; afraid: it is pale, and its breath comes fast in grey puffs
      if (S.mark > 0 && R() < dt * 9) G.fx.drops.spawn(p.x + rx() * 0.5, p.y + h * (0.45 + R() * 0.4), p.z + rx() * 0.5, 0, -0.3, 0, 0.6, 0.028, 0.34, 0.02, 0.015, 9.8, 0.3, 0.06);
      // 強酸: the acid running off it from its shoulders down, and a pale fume where it eats
      if (S.bane > 0 && R() < dt * 11) G.fx.drops.spawn(p.x + rx() * 0.6, p.y + h * (0.55 + R() * 0.4), p.z + rx() * 0.6, 0, -0.2, 0, 0.8, 0.03, 0.46, 0.38, 0.07, 7, 0.55, 0.06);
      if (S.bane > 0 && R() < dt * 7) G.fx.norm.spawn(p.x + rx() * 0.7, p.y + h * (0.4 + R() * 0.55), p.z + rx() * 0.7, 0, 0.5, 0, 1.1, 0.08, 0.42, 0.66, 0.64, 0.48, 0.28, -0.15, 1);
      if (S.fear > 0 && R() < dt * 12) { const f = this.yaw || 0; G.fx.norm.spawn(p.x + Math.sin(f) * r * 0.6, p.y + h * 0.88, p.z + Math.cos(f) * r * 0.6, Math.sin(f) * 1.2 + (R() - 0.5) * 0.4, 0.2, Math.cos(f) * 1.2 + (R() - 0.5) * 0.4, 0.9, 0.18, 0.75, 0.74, 0.76, 0.78, 0.6, -0.15, 2); }
      if (this.cursedRing) { this.cursedRing.rotation.z -= dt * 0.8; this.cursedRing.material.opacity = 0.35 + 0.15 * Math.sin(gt * 3 + (this.phase || 0)); }
    }
    // how it stands, seen: stunned, the body sags forward and sways in a slow circle; afraid, it shrinks back from you, low, and
    // trembles. Laid over its own pose by adding to its inner frame and taking the same back (whatever else turns that frame keeps
    // its own); the hit spots ride on the body as they always do. Nothing of how it moves, aims or strikes changes.
    // (model.sag: the body does all this itself)
    pose(dt) {
      const I = this.model && this.model.inner; if (!I || this.model.worm) return;
      const S = this.st, gt = G.game.time, ph = this.phase || 0;
      const free = this.state !== 'revive' && this.state !== 'spawn' && !this.dyingVisual && !this.model.sag;
      const ws = free && S.stun > 0 && !(S.frozen > 0) ? 1 : 0, wf = free && S.fear > 0 && !(S.frozen > 0) ? 1 : 0;
      this._sk = (this._sk || 0) + (ws - (this._sk || 0)) * Math.min(1, dt * 5); this._fk = (this._fk || 0) + (wf - (this._fk || 0)) * Math.min(1, dt * 6);
      const sk = this._sk, fk = this._fk, h = this.height || 1.6;
      const rx = sk * (0.2 + 0.06 * Math.sin(gt * 2.2 + ph)) - fk * 0.14;
      const rz = sk * 0.08 * Math.cos(gt * 2.2 + ph) + fk * 0.03 * Math.sin(gt * 47 + ph * 3);
      const px = fk * 0.014 * Math.sin(gt * 53 + ph), pz = -fk * 0.12, py = -fk * 0.07 * h;
      const o = this._po || (this._po = [0, 0, 0, 0, 0]);
      I.rotation.x += rx - o[0]; I.rotation.z += rz - o[1]; I.position.x += px - o[2]; I.position.z += pz - o[3]; I.position.y += py - o[4];
      o[0] = rx; o[1] = rz; o[2] = px; o[3] = pz; o[4] = py;
    }
    // (the pose laid over it, taken back: when it falls)
    unpose() { const I = this.model && this.model.inner, o = this._po; if (!I || !o) return; I.rotation.x -= o[0]; I.rotation.z -= o[1]; I.position.x -= o[2]; I.position.z -= o[3]; I.position.y -= o[4]; this._po = null; this._sk = this._fk = 0; }
    // a coat over every part of it while a condition holds: 'rime' (frozen: a pale, rough, half-clear skin of ice), 'frost' (chilled:
    // frost on what faces up), 'poison' (a sick murk in blotches). A thing over its surface, a little proud of it; when the rime goes
    // it cracks off in chips
    coat(kind) {
      const m = this.model, was = this._coatK;
      for (const hm of this._coat || []) if (hm.parent) hm.parent.remove(hm);
      if (was === 'rime' && (this._coat || []).length) G.fx.iceBurst(this.centerPos(), 10, 2.5);
      this._coat = null; this._coatK = kind || null;
      const V = G.vfx, mat = !kind || !V ? null : kind === 'rime' ? V.rimeMat : V.coatMat && V.coatMat[kind];
      if (!mat) return;
      const list = [];
      m.group.traverse((o) => { if (!o.isMesh || !o.geometry || o.userData.tgtHull || o.userData.rime || (o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) return; list.push(o); });
      const sc = kind === 'rime' ? 1.045 : 1.03;
      this._coat = list.map((o) => { const hm = new THREE.Mesh(o.geometry, mat); hm.userData.rime = true; hm.raycast = () => {}; hm.scale.setScalar(sc); hm.castShadow = false; o.add(hm); return hm; });
    }
    // hunt targets / champions: a bright silhouette outline, a sky beam seen through walls, a big nameplate (see updateBars)
    markTarget(champ) {
      if (this.tgtFx) return;
      const col = champ ? 0xd04a24 : 0xd8a840;   // (an ember red, an old gold: still plain at a distance, not a neon)
      const om = hullMat(col);
      const hulls = [];
      this.model.group.traverse((o) => {
        if (!o.isMesh || o.userData.tgtHull || !o.geometry || (o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) return;
        hulls.push(o);
      });
      for (const o of hulls) {
        const h = new THREE.Mesh(o.geometry, om); h.userData.tgtHull = true; h.raycast = () => {};
        h.scale.setScalar(1.12); h.castShadow = false; h.renderOrder = -1; o.add(h);
      }
      const top = this.height + 0.6;
      const beam = new THREE.Mesh(markGeo('beam', () => new THREE.CylinderGeometry(0.12, 0.45, 40, 10, 1, true)), beamMat(col));
      beam.position.y = top + 20; beam.renderOrder = 6; beam.raycast = () => {}; this.model.group.add(beam);
      this.tgtFx = { om, beam, col };
    }
    // the hunt / champion highlight (outline, sky beam, curse ring) goes out once the body has been searched
    clearTarget() {
      const f = this.tgtFx;
      if (f) {
        const hulls = []; this.model.group.traverse((o) => { if (o.userData && o.userData.tgtHull) hulls.push(o); });
        for (const h of hulls) if (h.parent) h.parent.remove(h);
        if (f.beam && f.beam.parent) f.beam.parent.remove(f.beam);
        if (f.beam) f.beam.material.dispose();
        if (f.om) f.om.dispose();
        this.tgtFx = null;
      }
      if (this.cursedRing && this.cursedRing.parent) { this.cursedRing.parent.remove(this.cursedRing); this.cursedRing = null; }
      this.marked = false; this.champion = false;
    }
    makeCurseRing(col) {
      if (this.cursedRing) return;
      const r = this.radius;
      const ring = new THREE.Mesh(markGeo('curse', () => new THREE.RingGeometry(1.2, 1.65, 48)), curseRingMat()); ring.scale.set(r, r, 1); // (col no longer drawn)
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; this.model.group.add(ring); this.cursedRing = ring;
    }
    animateWorm(dt) {
      // segments follow a recorded head trail
      const m = this.model;
      if (!this.trail) this.trail = [];
      const hp = V(this.pos.x, this.pos.y + 0.8 * m.scale + Math.max(0, this.vel.y * 0.05), this.pos.z);
      this.trail.unshift(hp);
      if (this.trail.length > 120) this.trail.length = 120;
      m.group.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(m.inner.matrixWorld).invert();
      let k = 0, acc = 0;
      const spacing = 0.55 * m.scale;
      for (let i = 0; i < m.J.segs.length; i++) {
        const need = (i + 1) * spacing;
        while (k < this.trail.length - 1 && acc < need) { acc += this.trail[k].distanceTo(this.trail[k + 1]); k++; }
        const wp = this.trail[Math.min(k, this.trail.length - 1)].clone();
        wp.y -= (i + 1) * 0.06 * m.scale;
        const lp = wp.applyMatrix4(inv);
        m.J.segs[i].position.copy(lp);
        const pv = i ? m.J.segs[i - 1].position : m.J.head.position, dx = pv.x - lp.x, dz = pv.z - lp.z;
        if (dx * dx + dz * dz > 0.0004) m.J.segs[i].rotation.y = Math.atan2(dx, dz);
      }
      m.animate({ atk: this.atk, wind: 0, t: G.game.time });
    }
    updateHits() {
      const m = this.model;
      m.group.updateMatrixWorld(true);
      let main = null;
      for (const h of this.hitW) { h.w.copy(h.o).applyMatrix4(h.n.matrixWorld); if (h.mid || (h.part === 'body' && !(main && (main.mid || h.r <= main.r)))) main = h; }
      this.centerRef.copy(main ? main.w : this.hitW[0].w);
      this._hitInit = true;
    }
    updateDeath(dt) {
      this.deathT += dt;
      const m = this.model;
      const k = Math.min(1, this.deathT / 0.6);
      m.inner.rotation.z = k * 1.45 * (this.yaw > 0 ? 1 : -1);
      m.inner.position.y = -k * this.radius * 0.4;
      if (!this.boss && !this.custom) this.settleBody(dt);
      else if (this.flyer && this.pos.y > G.world.navFloor(this.pos.x, this.pos.z, this.pos.y) + 0.3) this.pos.y -= dt * 8;
      m.group.position.copy(this.pos);
      if (this.deathT > 1.6 && !this.corpse) {
        const s = Math.max(0.001, 1 - (this.deathT - 1.6) * 2.5);
        m.inner.scale.setScalar(m.scale * s);
        if (Math.random() < 0.3) G.fx.smoke(this.centerPos(), 1, 0.6, 0x1a1412, 0.6, 0.8);
      }
      if (this.deathT > 2.0 && !this.corpse) { this.remove(); }
    }
    // A body never hangs in the air: it drops on to the floor below it. One that died out over the void (thrown off an edge, a flyer
    // shot down over a chasm) is laid out on the nearest ground instead, where it can still be searched.
    settleBody(dt) {
      const w = G.world;
      if (!this._bodyChk) {
        this._bodyChk = true;
        if (w.voidBelow(this.pos.x, this.pos.y, this.pos.z)) {
          const g = w.nearestGround(this.pos.x, this._lastGY ?? this.pos.y, this.pos.z);
          if (g) {
            G.fx.smoke(this.centerPos(), 6, 1, 0x1a1412, 0.8, 1);
            this.pos.copy(g); if (this.flyer) this.pos.y += 1.2;
            G.fx.smoke(this.pos.clone().setY(g.y + 0.4), 8, 1, 0x1a1412, 0.8, 1);
            if (this.corpse && this.corpse.pos) this.corpse.pos.copy(g);
          }
        }
        this._bodyFl = w.floorBelow(this.pos.x, this.pos.y + 0.3, this.pos.z) + (this.flyer ? 0.3 : 0);
      }
      if (this._bodyFl > -50 && this.pos.y > this._bodyFl + 0.01) this.pos.y = Math.max(this._bodyFl, this.pos.y - dt * 8);
    }
    remove() {
      this.removed = true;
      G.scene.remove(this.model.group);
      if (this._daub) { G.scene.remove(this._daub); this._daub = null; } // (the daub is the scene's, not the body's: it goes with it)
      if (this.auraArea) { this.auraArea.end(0.2); this.auraArea = null; }
      for (const m of this.model.M.all) m.dispose();
      if (this.bar) { this.bar.el.style.display = 'none'; this.bar.used = false; this.bar = null; }
      if (this.tele) G.fx.endTelegraph(this.tele);
    }
  }
  E.Enemy = Enemy;
  // (the new fields' foes, fieldfoes.js, build their bodies with the same parts and colours)
  E._ = { B, PLANCOL, mesh, joint, leg, ornMat };

  // ---------------- manager ----------------
  E.init = function () { P = G.player; C = G.combat; PG = G.Props.PG; E.bars = []; E.barRoot = document.getElementById('worldui'); };
  E.spawn = function (def, level, pos, opts) {
    const e = new Enemy(def, level, pos, opts);
    // a flyer comes in under the lowest thing over the floor of its spot (a storey's floor, a roof, an eave, a beam), never inside it or
    // on top of it (inside: the wall push-out shoved it out sideways, metres at a time, the moment it came to life; on top: over a roof)
    if (e.flyer && !e.custom && G.world && G.world.query && G.world.nf) {
      const w = G.world, r = e.radius * 0.6, i = w.navIdx(e.pos.x, e.pos.z, e.pos.y - 2.5);
      let fl = i >= 0 && w.nf[i] > -50 ? w.nf[i] : w.floorBelow(e.pos.x, e.pos.y, e.pos.z);
      if (fl > -50) fl = Math.max(fl, w.floorBelow(e.pos.x, fl + 0.9, e.pos.z)); // (a low step the ground plan leaves out - a gate's - is the floor there: it came in half in it)
      if (fl > -50) {
        const over = w.query(e.pos.x - r, fl + 0.2, e.pos.z - r, e.pos.x + r, e.pos.y + e.height, e.pos.z + r).filter((c) => !c.navIgnore && !c.dest && c.y0 > fl + 0.2);
        if (over.length) { const low = Math.min(...over.map((c) => c.y0)); e.pos.y = Math.max(fl + 0.35, Math.min(e.pos.y, low - e.height - 0.1)); }
      }
    }
    // anything that appears while a boss is alive (its summons, splits, adds) is worth no coins: no farming the boss
    if (G.bosses && G.bosses.active && G.bosses.active.alive !== false) e.bossSpawn = true;
    E.list.push(e);
    return e;
  };
  E.add = function (ent) { E.list.push(ent); return ent; };
  // A foe down that will get up again (a bone foe's revive; 不屈, depth.js undyingTick): it falls in 0.5 s and gets up in the last 0.7 s;
  // all the time it lies there dull gold streaks of light run in to the body, quicker and thicker as the rise nears, and its bar stays,
  // a gold one filling from empty to the health it gets up with (e.getUp, read by updateBars). A foe that is really dead has none of it.
  // left: s to the rise; T: the whole of it; hpK: the share of max HP it gets up with. A guest's copy runs it from the host's word
  // (coop/host.js, client.js)
  E.riseShow = function (e, dt, left, T, hpK) {
    const t = T - left, mi = e.model.inner, side = e.yaw > 0 ? 1 : -1;
    const fall = Math.min(1, t / 0.5), up = U.clamp((t - (T - 0.7)) / 0.7, 0, 1);
    const k = fall * (1 - up * up * (3 - 2 * up));
    mi.rotation.z = k * 1.45 * side; mi.position.y = -k * e.radius * 0.4;
    e.getUp = { k: U.clamp(t / T, 0, 1), hp: hpK, left: Math.max(0, left), T };
    if (up > 0 || !(dt > 0)) return;
    const c = e.centerPos(), q = U.clamp(t / T, 0, 1), n = dt * (14 + 34 * q);
    for (let i = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i > 0; i--) {
      const a = Math.random() * Math.PI * 2, r = 0.9 + e.radius + Math.random() * 1.5;
      const x = c.x + Math.cos(a) * r, y = c.y + U.rand(-0.5, 1.8), z = c.z + Math.sin(a) * r;
      const ty = c.y + U.rand(-0.15, 0.15) - k * e.radius * 0.3, dx = c.x - x, dy = ty - y, dz = c.z - z, d = Math.hypot(dx, dy, dz) || 1, sp = 3.5 + 4.5 * q;
      G.fx.streak.spawn(x, y, z, dx / d * sp, dy / d * sp, dz / d * sp, d / sp, 0.016 + 0.008 * Math.min(2, e.radius), 1.15, 0.82, 0.38, 0, 0, 0.07);
    }
  };
  E.riseEnd = function (e) { e.getUp = null; e.model.inner.rotation.z = 0; e.model.inner.position.y = 0; const o = e._po; if (o) o[1] = o[4] = 0; };   // (o: what pose() had added to these two is gone with them)
  E.ELITE_MODS = ELITE_MODS;
  E.clear = function () {
    for (const e of E.list) { if (e.custom) { if (e.remove) e.remove(); } else if (!e.removed) e.remove(); }
    E.list.length = 0;
    for (const b of E.bars) { b.el.style.display = 'none'; b.used = false; }
  };
  E.aliveCount = function () { let n = 0; for (const e of E.list) if (e.alive && !e.ally && !e.ignoreCount) n++; return n; };
  const SHIELD_K = 1.6; // the shield bubble is drawn at this many body radii
  E.shieldK = SHIELD_K;
  E.inRadius = function (pos, r) {
    const out = [];
    for (const e of E.list) {
      if (!e.alive || e.burrowed || e.untargetable) continue;
      if (e.hitW && e.multiPart) { if (e.hitW.some((h) => h.w.distanceTo(pos) < r + h.r)) out.push(e); continue; }
      const c = e.centerRef || e.pos;
      if (c.distanceTo(pos) < r + e.radius * (e.shield > 0 && !e.rival ? SHIELD_K : 1)) out.push(e);
    }
    return out;
  };
  // (excl: a foe, or a Set of them, passed over)
  E.nearest = function (pos, r, excl) {
    let best = null, bd = r; const not = excl instanceof Set ? excl : null;
    for (const e of E.list) { if (!e.alive || e === excl || (not && not.has(e)) || e.burrowed || e.untargetable || e.unseen) continue; const d = (e.centerRef || e.pos).distanceTo(pos); if (d < bd) { bd = d; best = e; } }
    return best;
  };
  function raySphere(o, d, c, r) {
    const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
    const b = ox * d.x + oy * d.y + oz * d.z;
    const cc = ox * ox + oy * oy + oz * oz - r * r;
    const h = b * b - cc;
    if (h < 0) return -1;
    const t = -b - Math.sqrt(h);
    return t >= 0 ? t : (cc < 0 ? 0 : -1);
  }
  E.raycastAll = function (o, d, maxT, excl, pad) {
    const out = [];
    pad = pad || 0;
    for (const e of E.list) {
      if (!e.alive || e.burrowed || e.untargetable || (excl && excl.has && excl.has(e))) continue;
      if (e.spawning) continue;
      let best = Infinity, part = null;
      for (const h of e.hitW) {
        const t = raySphere(o, d, h.w, h.r + pad);
        if (t >= 0 && t < best) { best = t; part = h.part; }
      }
      // a foe wearing a shield is hit all over the bubble (the size the bubble is drawn at, see combat.js) and has no weak spot until it breaks
      if (e.shield > 0 && e.radius && !e.rival) {
        const c = e.centerRef || e.pos, t = raySphere(o, d, c, e.radius * SHIELD_K + pad);
        if (t >= 0 && t < best) best = t;
        if (best < Infinity) part = 'body';
      }
      if (best < maxT) out.push({ e, t: best, part, key: best + (e.isInvuln && e.isInvuln({}) ? 1.6 : 0) });
    }
    out.sort((a, b) => a.key - b.key);
    return out;
  };
  E.raycast = function (o, d, maxT, pad, excl) {
    const a = E.raycastAll(o, d, maxT, excl, pad);
    return a.length ? a[0] : null;
  };
  // What a stone or a web thrown does as it strikes (pr.lands: which of them). It goes on the shot where it is made, and once more on the copy of it that
  // flies on another page: what is sent over carries no functions
  const LANDS = {
    rock(pr) { // shatters on whatever it hits
      const crumble = (p) => { G.fx.debris(p, G.world.mats.rock, 7, 0.07, 6); G.fx.dust(p, V(0, 1, 0), 0x8a8070, 5); G.sfx.breakObj(p, 'stone'); };
      pr.onHitPlayer = (q) => crumble(q); pr.onHitWorld = (wh) => crumble(wh.point);
    },
    web(pr) { pr.onHitPlayer = () => G.ui.tint('web', 1.5); },
  };
  E.landing = (pr) => { const f = LANDS[pr.lands]; if (f) f(pr); return pr; };
  // ---------------- a foe's blow stops at a wall ----------------
  // Whoever stands behind a wall or a pillar is not caught, however near: asked last of the one a blow would catch, its reach, its time and its mark
  // on the floor being its own. What is low enough to see over stops nothing, nor do cell bars (world.js los). In one place for every kind of foe:
  // the attacks here, fieldfoes*.js, foemoves*.js and foeskill.js
  // E.open: whether t (a target: see target()) stands in the open to p, his chest or his waist (over where its eye is, not its pos: a beacon's is just
  // off its side, its pos the middle of the stone)
  E.open = (p, t) => { const w = G.world, q = t.eye, y = t.pos.y, up = Math.max(0.4, q.y - y); return w.los(p, V(q.x, y + up, q.z)) || w.los(p, V(q.x, y + up * 0.65, q.z)); };
  // E.reaches: to the body of e, for a blow of its own - from its middle, though never so low that a step or a ledge is in the way, nor so high
  // that a lintel is (a flyer's: just its middle). E.openAt: to what bursts on the floor at c
  E.bodyAt = (e) => (e.flyer ? e.centerPos() : V(e.pos.x, e.pos.y + U.clamp(e.height * 0.5, 1.1, 1.6), e.pos.z));
  E.reaches = (e, t) => E.open(E.bodyAt(e), t);
  E.openAt = (c, t) => E.open(V(c.x, c.y + 1.1, c.z), t);
  // ---------------- what comes down out of the air ----------------
  // An arrow, a stone, a shaft of light strikes whoever is under it, however high they are: the blow where it lands takes those at the floor, and
  // these take the ones over that, as it goes by them.
  // E.roofOver: whether something - a roof, a ledge - lies over the head of one at p that what comes down on c would have to come through (top: how
  // high over c it begins; left out: out of the sky). In a hall it comes out of the ceiling over c: what lies under that counts.
  // The ceiling: the first thing of any breadth up there; where there is none (laid in pieces), the first thing at all
  const SKY = 60, UPW = V(0, 1, 0);
  E.roofOver = (p, c, top) => {
    const w = G.world; if (!w || !w.raycast) return false;
    const t = Math.min(top === undefined ? SKY : top, SKY), hall = w.indoor || !(w.mats && w.mats.biome && w.mats.biome.outdoor), up = (o) => w.raycast(V(c.x + 0.013, c.y + 0.5, c.z + 0.017), UPW, t - 0.5, o);
    const r = hall && t > 0.5 ? up({ filter: (k) => k.x1 - k.x0 > 10 && k.z1 - k.z0 > 10 }) || up() : null;
    const y = (r ? r.point.y : c.y + t) - 0.6, head = p.y + 1.75; // (0.6: a beam under that ceiling is a piece of it)
    return y - head > 0.05 && !!w.raycast(V(p.x + 0.013, head, p.z + 0.017), UPW, y - head, { filter: (k) => !(k.x1 - k.x0 >= w.W * 0.8 && k.z1 - k.z0 >= Math.min(w.D, w.arenaD || w.D) * 0.8) }); // (a lid over the whole place is its sky)
  };
  // E.inFall: whether one whose feet are at p is met by what comes down on c within r. o: lo, hi - the piece of its way it has come since it was last
  // looked at (heights in the world; left out: all its way, as for lightning); up - how far over c the blow where it lands reaches: lower than that
  // they are that blow's (left out: there is none beside this); top - as above
  E.inFall = (p, c, r, o) => {
    o = o || {}; if (!(Math.hypot(p.x - c.x, p.z - c.z) < r) || p.y - c.y < (o.up === undefined ? -2.5 : o.up)) return false;
    const hi = o.hi !== undefined ? o.hi : o.top === undefined ? Infinity : c.y + o.top;
    return p.y < hi && !(o.lo !== undefined && p.y + 1.7 <= o.lo) && !E.roofOver(p, c, o.top);
  };
  // (S: the book of one thing that falls. The piece of its way down to y since the last look. o.top: how high over c it begins; o.arc: it is thrown - from
  // where it is at the first look; neither: out of the sky)
  E.fallTo = (S, c, y, o) => {
    if (S.fy === undefined) { S.ft = o.arc ? y - c.y : o.top; S.fy = S.ft === undefined ? Infinity : c.y + S.ft; }
    const q = { lo: y, hi: S.fy, up: o.up, top: S.ft }; S.fy = y; return q;
  };
  // E.downOn: a foe's, looked at every frame while it falls (y: how high its foot is now): fn(t) for whoever it goes by, once each. o: up, top, arc as
  // above; each: MV.each, for a move of foemoves.js. The blow where it lands leaves out whom this has had (E.had(S, t), or MV.once(S, t) for a move's)
  E.downOn = (e, tgt, S, c, r, y, o, fn) => {
    const q = E.fallTo(S, c, y, o), at = V(c.x, c.y, c.z);
    if (o.each) o.each(tgt, (t) => { if (E.inFall(t.pos, at, r, q) && G.FoeMoves.once(S, t)) fn(t); });
    else E.all(e, tgt, (t) => { if (!E.had(S, t) && E.inFall(t.pos, at, r, q)) { E.got(S, t); fn(t); } }, { A: S, at, r: r + 1 });
  };
  // how far each blow struck with its own arm or jaws goes, from its middle to yours: to where the end of the blade or the jaws comes to as
  // it strikes (measured on the bodies, and as big as they are) and half of you
  E.ARM = { slash: (e) => 1.7 * e.model.scale + 0.35, bite: (e) => e.radius + 1.1, dash: (e) => e.radius + 0.85, worm: (e) => e.radius + 1.3 };
  // E.clearTo: how far along d from a (on the floor) it is clear, up to L, at h over the floor
  E.clearTo = (a, d, L, h) => { const r = G.world.raycast(V(a.x, a.y + (h || 1), a.z), d, L, { bars: true }); return r ? r.t : L; };
  // Whom a blow gets that takes a piece of the floor, an arc or the way it goes: fn(t) looks whether t stands in it, by its own shape, and strikes.
  // Alone, only the one it goes for is looked at (you, or a mercenary, a decoy). In a shared game (its host.js puts its own here) that one first, then
  // every other player by where they stand. (A bite, a hold, a shot at someone: theirs only, not by way of this.) o:
  //   A, k      the blow's state, and its mark there (E.had): who has had it is not looked at again
  //   r, at     for one that lasts: nobody farther than r from at (the foe, if not given) is looked at
  //   low(t)    how high the feet of t are to be for it to be jumped
  E.all = (e, tgt, fn, o) => fn(tgt);
  E.many = () => false;
  // what a blow (or a foe) keeps of each of them apart: alone, it is kept on the blow itself. had / got: whether t has had it (k: 'hit', if not given)
  E.per = (o, t) => o;
  E.had = (A, t, k) => !!E.per(A, t)[k || 'hit'];
  E.got = (A, t, k) => { E.per(A, t)[k || 'hit'] = true; };
  E.onDamaged = function (e, info) {
    e.aware = true; if (e.cloaked && e.cloakOn) e.setCloak(false);
    // hurt by you (not by a burn, a chain, a lasting zone, an ally): it turns to where the blow came from and goes to look there, even
    // while you are invisible or a decoy holds it. A round or a blast: from where the last shot was fired; anything else: where you stand.
    const src = info && info.src || 'bullet';
    if (info && info.proc) return;
    if (src !== 'bullet' && src !== 'explosion' && src !== 'melee' && src !== 'skill') return;
    const ls = E.lastShot, from = (src === 'bullet' || src === 'explosion') && ls && G.game.time - ls.t < 3 && G.game.time >= ls.t ? ls.p : P.pos;
    E.probe(e, from, true);
    if (src === 'melee') { E.noise(P.pos, E.MELEE_R); e.spotT = Math.max(e.spotT || 0, E.SPOT.dur); } // (a blow and the cry it brings out: heard close by only.
    // The one struck knows who struck it - it goes for you for E.SPOT.dur, invisible or not, as one given away by shots does)
  };

  // ---------------- gunfire heard ----------------
  // Invisible, in smoke, or with a decoy out, foes do not know where you are - but they hear your shots. A shot is heard within a reach
  // that goes by the kind of gun (E.HEAR, m), a quarter of it with a suppressor or a silent gun (E.QUIET); a foe that hears it goes to
  // look where it was fired from (E.probe), and one that is hit always does. This does not make it go for you: it only knows the place.
  // Firing again and again from about one place gives you away (E.SPOT: the 3rd shot within 6 s from within 4 m - shots closer together
  // than 0.4 s, a burst, count as one): the foes that hear it go for you for 4 s, invisible or not. A foe a decoy holds only turns from
  // it when it is hit (and then is given away like the rest, while it looks). While a foe can see you none of this changes what it does.
  E.HEAR = { pistol: 30, revolver: 35, smg: 30, rifle: 40, burst: 40, dmr: 40, sniper: 50, shotgun: 50, autoshotgun: 50, lmg: 50, minigun: 50, rocket: 55, gl: 55, carbine: 50, rail: 50, flame: 20, nail: 20, tesla: 25, harpoon: 15, crossbow: 12 };
  E.QUIET = 0.25; E.MELEE_R = 6; E.SEARCH = 4; E.PROBE_T = 12;
  E.SPOT = { n: 3, t: 6, r: 4, gap: 0.4, dur: 4 };
  const shotLog = [];
  E.probe = function (e, at, hit) {
    if (!e || !e.alive || e.custom || e.boss || e.ally || e.def.ai === 'flee') return; // (one that runs from you does not come looking)
    const now = G.game.time, iv = e.inv || (e.inv = { p: V(), goal: V(), end: 0, at: false, hit: false, gT: 0 });
    iv.hit = !!hit || (iv.hit && now < iv.end);
    iv.p.copy(at); iv.goal.copy(at); iv.at = false; iv.gT = 0; iv.end = now + E.PROBE_T;
  };
  // a sound at pos heard within r (no giving away)
  E.noise = function (pos, r) {
    for (const e of E.list) if (e.alive && !e.custom && !e.boss && !e.ally && e.pos.distanceTo(pos) < r) E.probe(e, P.pos, false);
  };
  // how much of its reach a shot keeps: a suppressor's (true), one that no foe hears (2)
  E.quietK = (q) => (q === 2 ? 0 : q ? E.QUIET : 1);
  // your shot (weapons.js W.fire): from the muzzle at pos, by a gun of the kind arch, quiet with a suppressor / a silent gun
  E.heardShot = function (pos, arch, quiet) {
    const now = G.game.time, r = (E.HEAR[arch] || 40) * E.quietK(quiet), S = E.SPOT, h = P.pos;
    E.lastShot = { p: h.clone(), t: now };
    while (shotLog.length && (now - shotLog[0].t > S.t || shotLog[0].t > now)) shotLog.shift(); // (the clock starts again with a new run)
    const last = shotLog[shotLog.length - 1];
    if (!last || now - last.t >= S.gap) shotLog.push({ x: h.x, y: h.y, z: h.z, t: now });
    let n = 0; for (const s of shotLog) if (Math.hypot(s.x - h.x, s.y - h.y, s.z - h.z) < S.r) n++;
    const given = n >= S.n;
    for (const e of E.list) {
      if (!e.alive || e.custom || e.boss || e.ally || e.pos.distanceTo(pos) > r) continue;
      const d = C.decoyFor(e), held = d && e.inv && e.inv.hit && now < e.inv.end; // (one a decoy holds that is already looking for you)
      E.probe(e, h, held);
      if (given && (!d || held)) e.spotT = S.dur;
    }
  };
  E.groundMove = function (ent, dx, dz, speed, dt) {
    const w = G.world, r = 0.35;
    ent.pos.x += dx * speed * dt; ent.pos.z += dz * speed * dt;
    const a = w.query(ent.pos.x - r, ent.pos.y + 0.6, ent.pos.z - r, ent.pos.x + r, ent.pos.y + 1.8, ent.pos.z + r);
    for (const c of a) { const cx = U.clamp(ent.pos.x, c.x0, c.x1), cz = U.clamp(ent.pos.z, c.z0, c.z1); const ox = ent.pos.x - cx, oz = ent.pos.z - cz; const d = Math.hypot(ox, oz); if (d < r && d > 1e-4) { ent.pos.x += ox / d * (r - d); ent.pos.z += oz / d * (r - d); } }
    const f = w.groundAt(V(ent.pos.x, ent.pos.y + 0.8, ent.pos.z), 0.2, 3);
    if (f > -Infinity && !(ent.falls && ent.pos.y - f > 0.9 && G.gravK() !== 1)) ent.pos.y = f; // (ent.falls: a mercenary falls by itself, slowly where things weigh less)
  };

  // the ways to a decoy, for those it has drawn (the player's own lead to the player): its own field, as a beacon's (arena2.js). air: where
  // the flyers it has drawn are. Returns whether it worked one out (one a frame)
  function wayTo(d, air) {
    const w = G.world, now = G.game.time, nd = w && w.ndist; if (!nd || !w.updateFlow) return false;
    if (!(d.wayAt > now)) {
      d.wayAt = now + 1.2;
      if (!d.field || d.field.length !== nd.length) d.field = new nd.constructor(nd.length).fill(Infinity);
      const to = w.flowTarget; w.ndist = d.field;
      try { w.updateFlow(d.pos.x, d.pos.z, d.pos.y); } finally { w.ndist = nd; w.flowTarget = to; }
      return true;
    }
    if (air.length && !(d.airAt > now)) {
      d.airAt = now + 0.3;
      if (!w.aadj) w.warmAir();
      const na = w.ndistA; if (!na) return false;
      if (!d.air || d.air.length !== na.length) d.air = new na.constructor(na.length).fill(Infinity);
      w.ndistA = d.air;
      try { w.updateAirFlow(d.pos.x, d.pos.z, d.pos.y, air); } finally { w.ndistA = na; }
      return true;
    }
    return false;
  }
  function decoyWays() {
    const w = G.world; if (!w) return;
    for (const d of C.decoys) {
      if (!(d.t > 0)) continue;
      let any = false; const air = [];
      for (const e of E.list) {
        if (!e.alive || e.lured !== d) continue;
        any = true;
        if (e.flyer && !e.custom && w.navLayers > 1) { const n = w.navIdx(e.pos.x, e.pos.z, e.pos.y); if (n >= 0) air.push(n); }
      }
      if (any && wayTo(d, air)) break;
    }
  }
  const upd0 = Enemy.prototype.update;
  Enemy.prototype.update = function (dt) {
    const d = this.lured, w = G.world;
    if (!d || !(d.t > 0) || !d.field || !w || !w.ndist || d.field.length !== w.ndist.length) return upd0.call(this, dt);
    const nd = w.ndist, na = w.ndistA; w.ndist = d.field; if (d.air) w.ndistA = d.air;
    try { return upd0.call(this, dt); } finally { w.ndist = nd; if (d.air) w.ndistA = na; }
  };

  let flowT = 0;
  E.update = function (dt) {
    flowT -= dt;
    // (the field is read only by a living foe of this list's own kind - Enemy.update returns before it moves when the foe is dead, and
    // guardians, targets and other custom entries never read it. A cleared area keeps its searchable bodies in the list: the whole-area
    // field is not made again for them. flowT is left run out, so the first frame a reader is there again makes it at once)
    let flowUse = false;
    if (flowT <= 0) for (const e of E.list) if (e.alive && !e.custom) { flowUse = true; break; }
    // (the elite hunt's great foes come by it too, with no other foe left: huntup.js)
    if (flowT <= 0 && !flowUse && G.Hunt && G.Hunt.byField && G.Hunt.byField()) flowUse = true;
    if (flowUse) {
      flowT = 0.3;
      const tp = P.pos;
      G.world.updateFlow(tp.x, tp.z, tp.y);
      if (G.world.navLayers > 1) {
        const wanted = []; for (const e of E.list) if (e.alive && e.flyer && !e.custom) { const n = G.world.navIdx(e.pos.x, e.pos.z, e.pos.y); if (n >= 0) wanted.push(n); }
        if (wanted.length) G.world.updateAirFlow(tp.x, tp.z, tp.y, wanted);
      }
    } else if (C.decoys.length) decoyWays(); // (never in the same frame as the player's)
    // (a foe leaving the list gives its health bar back here: updateBars only walks the list, so a bar left behind would stay on screen)
    const drop = (i) => { const e = E.list[i]; if (e.bar) { e.bar.el.style.display = 'none'; if (e.bar.el._s) e.bar.el._s.display = 'none'; e.bar.used = false; e.bar = null; } E.list.splice(i, 1); };
    for (let i = E.list.length - 1; i >= 0; i--) {
      const e = G.fx.foeWho = E.list[i];
      // (one that throws stands where it is and can still be shot: the others go on. _bad: how many frames in a row it has - one that stands
      // where no blow lands, under the ground, does not hold the area up for good: unstuck.js)
      try { e.update(dt); e._bad = 0; } catch (er) { e._bad = (e._bad || 0) + 1; G.fault('敵 ' + ((e.def && e.def.id) || ''), er); }
      if (e.removed) drop(i);
    }
    G.fx.foeWho = null;
    E.updateBars();
  };

  // ---------------- the last foes: pointed at, and brought in (an area must never hang on one foe nobody can find) ----------------
  // In a fight (a combat area not cleared yet), once two or fewer foes are left, or nobody has hit a foe or been hurt for 20 s, every
  // foe left is pointed at: from the screen's edge when it is off the screen, where it stands (through walls) when it is in front but
  // out of sight. None is ever moved to you (pokobi: no warping): a foe can never be where you cannot get at it (E.walkOk, E.airOk), so
  // the marks are all it takes. Guardians, the gold mimic and what does not count for the area are left out.
  // the swoop of the bats and crows: speed (m/s) and longest dive (s); how fast it bends after you (per s); how long it goes round to a
  // better place after a dive that could not reach you; how soon it tries again when it broke one off
  E.SWIM_RISE = 1.4; E.SWIM_KEEP = 0.5; // m/s: a foe rising up the deep water to climb out onto a ledge; s it keeps rising after it stops pressing
  E.SWIM_GIVEUP = 1.5; E.SWIM_SINK = 3; // s afloat at the surface, still not out, before it lets go and sinks; s it then stays down
  E.SINK_OPEN = 5; // m/s: the fastest a foe sinks in water with no bed under it (the frozen lake)
  // ---- the air a flyer may be in, worked out once for each area's ground plan: over the floor you can walk to from where you came in (or
  // from where you stand), and a little beyond it: 2 m over a wall, a pillar or the rock beside it, 6 m out over the void beside it. A
  // flyer never moves out of it (physics, fly): not into the rock round a mine's tunnels, not over the wall round a field, not out over the
  // sky round the islands. (Not a pull back: a move that would take it out simply does not happen.)
  E.AIR_WALL = 2; E.AIR_VOID = 6;
  E.airMask = function () {
    const w = G.world; if (!w || !w.nf || !w.reach) return null;
    if (w._air && w._air.nf === w.nf) return w._air.ok ? w._air : null;
    const W = w.Wn, D = w.Dn, N = w.N, L = w.L || 1;
    const col = new Uint8Array(N); let any = 0;
    const seed = (x, z, y) => {
      let i = w.navIdx(x, z, y);
      if (i >= 0 && w.nb[i]) { i = -1; for (let r = 1; r <= 2 && i < 0; r++) for (let dz = -r; dz <= r && i < 0; dz++) for (let dx = -r; dx <= r; dx++) { const j = w.navIdx(x + dx, z + dz, y); if (j >= 0 && !w.nb[j]) { i = j; break; } } }
      if (i < 0 || col[i % N]) return;
      const r = w.reach(i); for (let n = 0; n < r.length; n++) if (r[n]) { col[n % N] = 1; any++; }
    };
    if (w.reachMask && w.reachMask.length === N * L) for (let n = 0; n < w.reachMask.length; n++) if (w.reachMask[n]) { col[n % N] = 1; any++; } // (the level's own check: reached from where you come in)
    if (w.spawn) seed(w.spawn.x, w.spawn.z, w.spawn.y);
    if (P && P.pos) seed(P.pos.x, P.pos.z, P.pos.y);
    if (!any) { w._air = { nf: w.nf, ok: null }; return null; } // (no ground plan to go by: no limit beyond the area's own bounds)
    const dist = new Uint8Array(N).fill(255), q = new Int32Array(N); let qh = 0, qt = 0;
    for (let i = 0; i < N; i++) if (col[i]) { dist[i] = 0; q[qt++] = i; }
    while (qh < qt) {
      const i = q[qh++], d = dist[i]; if (d >= E.AIR_VOID) continue;
      const x = i % W, z = (i / W) | 0;
      if (x + 1 < W && dist[i + 1] > d + 1) { dist[i + 1] = d + 1; q[qt++] = i + 1; }
      if (x > 0 && dist[i - 1] > d + 1) { dist[i - 1] = d + 1; q[qt++] = i - 1; }
      if (z + 1 < D && dist[i + W] > d + 1) { dist[i + W] = d + 1; q[qt++] = i + W; }
      if (z > 0 && dist[i - W] > d + 1) { dist[i - W] = d + 1; q[qt++] = i - W; }
    }
    const ok = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      let ground = false; for (let k = 0; k < L; k++) if (w.nf[k * N + i] > -Infinity) { ground = true; break; }
      ok[i] = dist[i] <= (ground ? E.AIR_WALL : E.AIR_VOID) ? 1 : 0;
    }
    w._air = { nf: w.nf, ok, W, D, xo: w.xo, zo: w.zo };
    return w._air;
  };
  E.airOk = function (x, z) {
    const a = E.airMask(); if (!a) return true;
    const xi = Math.floor(x) + a.xo, zi = Math.floor(z) + a.zo;
    if (xi < 0 || zi < 0 || xi >= a.W || zi >= a.D) return false;
    return a.ok[zi * a.W + xi] === 1;
  };
  // a pull (a whirl, a grasp: combat.js zones) moves a foe only where it may stand (E.walkOk / E.airOk), never off on to a statue's top or into a pit
  E.pullTo = function (e, d, step) {
    const nx = e.pos.x + d.x * step, nz = e.pos.z + d.z * step;
    const ok = (x, z) => (e.flyer ? E.airOk(x, z) : E.walkOk(x, z, e.pos.y));
    if (ok(e.pos.x, e.pos.z) && !ok(nx, nz)) return false;
    e.pos.x = nx; e.pos.z = nz; return true;
  };
  E.SWOOP_UP = { speed: 22, dur: 0.9, turn: 0.9, lead: 0.95, repo: 0.6, retry: 0.35 }; // (at one up in the air: skyhunt.js)
  E.SWOOP = { speed: 17, dur: 0.9, turn: 0.8, lead: 0.5, repo: 1.2, retry: 0.7 }; // (lead: how much of your speed it allows for: half, a dodge still works)
  E.REST = { n: 2, quiet: 20 };
  // may a walker stand at (x, z) at height y? Floor you can walk to from where you come in (the level's own check, w.reachMask), a wall
  // (its cell is shut: pushOut keeps the body off it), or no floor at all (the void: a fall). Not a ledge, a pit or a wall top you cannot reach
  E.walkOk = function (x, z, y) {
    const w = G.world, m = w && w.reachMask; if (!m || !w.nf || m.length !== w.nf.length) return true; // (a ground plan made anew since: no word to go by)
    const i = w.navIdx(x, z, y); if (i < 0) return true;
    if (!(w.nf[i] > -Infinity)) return true;
    if (w.nf[i] > y + 1.0) return true; // (the body is down beside something tall here, a statue on its plinth: that is a wall to it, not a floor it stands on)
    return m[i] === 1 || m[i] === true || w.nb[i] === 1;
  };
  // the cells a walker of this kind can come in on and stand upright, an elite's size and the depth's reckoned in (scale: made bigger still):
  // nothing within its height over the cell's middle, above the 1.9 m the ground plan asks for. In a low house its head stood in the roof, and
  // out by the door it could not; nor where it can stand but is shut in by doors lower than it is (tallWay). Null: low enough, or a flyer -
  // any open cell will do
  E.fits = function (def, scale) {
    const w = G.world, h = def.flyer ? 0 : def.h * 1.15 * (scale || 1) * (1 + 0.08 * Math.min(3, G.bosses.cycleOf(G.game.area)));
    if (!(h > 1.9)) return null;
    const out = E.tallWay(h);
    return (x, z, i) => w.boxFree(x - 0.3, w.nf[i] + 1.9, z - 0.3, x + 0.3, w.nf[i] + h, z + 0.3) && (!out || out(i));
  };
  // can a walker h tall go from cell i to where you come in, upright all the way (under every lintel between two cells too)? Looked for from
  // each cell asked about, towards the way in first, and kept: in the open it is there or on ground known to lead there in some steps, and a
  // house it cannot leave is a few cells. Null: no way in to go by. h in steps of 0.2 m, for foes of about one height to share what is known;
  // the head room of each step (up: from a cell, the way q goes) is measured once for them all
  E.tallWay = function (h) {
    const w = G.world, R = w.arrival && w.arrival.out, s = R ? w.navIdx(R.x, R.z, w.arrival.fy) : w.spawn ? w.navIdx(w.spawn.x, w.spawn.z, w.spawn.y) : -1;
    if (s < 0 || w.nb[s]) return null;
    const T = w._tall && w._tall.nf === w.nf ? w._tall : (w._tall = { nf: w.nf, m: {}, up: new Float32Array(w.nf.length * 4), q: [] }), k = Math.ceil(h * 5 - 1e-6), H = k / 5, m = T.m[k] || (T.m[k] = new Uint8Array(w.nf.length));
    const W = w.Wn, D = w.Dn, N = w.N, X = (i) => (i % N) % W, Z = (i) => ((i % N) / W) | 0, sx = X(s), sz = Z(s);
    m[s] = 1; // (1: leads out, 2: shut in)
    const room = (a, b, q) => {
      const n = a * 4 + q; if (T.up[n]) return T.up[n];
      const y = Math.max(w.nf[a], w.nf[b]), ax = X(a) - w.xo + 0.5, az = Z(a) - w.zo + 0.5, bx = X(b) - w.xo + 0.5, bz = Z(b) - w.zo + 0.5, L = T.q; let up = 9;
      L.length = 0; w.query(Math.min(ax, bx) - 0.3, y + 1.9, Math.min(az, bz) - 0.3, Math.max(ax, bx) + 0.3, y + 8, Math.max(az, bz) + 0.3, L);
      for (const c of L) up = Math.min(up, Math.max(1.9, c.y0 - y));
      return (T.up[n] = up);
    };
    return (i) => {
      if (m[i]) return m[i] === 1;
      const from = new Map([[i, -1]]), near = [i], far = [];
      while (near.length || far.length) {
        const a = near.length ? near.pop() : far.pop(), x = X(a), z = Z(a), d = Math.abs(x - sx) + Math.abs(z - sz);
        for (let q = 0; q < 4; q++) {
          const bx = x + (q === 0 ? 1 : q === 1 ? -1 : 0), bz = z + (q === 2 ? 1 : q === 3 ? -1 : 0); if (bx < 0 || bz < 0 || bx >= W || bz >= D) continue;
          const b = w.land(a, bz * W + bx); if (b < 0 || from.has(b) || m[b] === 2 || !w.canStep(a, b) || room(a, b, q) < H) continue;
          from.set(b, a);
          if (m[b] === 1) { for (let c = a; c >= 0; c = from.get(c)) m[c] = 1; return true; }
          (Math.abs(bx - sx) + Math.abs(bz - sz) < d ? near : far).push(b);
        }
      }
      for (const c of from.keys()) m[c] = 2;
      return false;
    };
  };
  let restAt = -1, restS = null;
  // (anyState: asked whatever screen is up here - for players elsewhere still in the fight; not kept for the frame)
  E.restSet = function (anyState) {
    const GM = G.game, O = GM.objective;
    if (!anyState && GM.time === restAt) return restS;
    if (!anyState) { restAt = GM.time; restS = null; }
    if (!O || O.tutorial || GM.areaCleared || (!anyState && GM.state !== 'playing') || !['combat', 'elite', 'cursed', 'vault'].includes(GM.stage)) return null;
    const left = E.restLeft();
    if (!left.length) return null;
    let fight = Math.max(P.lastHurtT || -99, GM.areaStartT || 0);
    for (const e of left) if (e.lastHitT > fight) fight = e.lastHitT;
    if (left.length > E.REST.n && GM.time - fight < E.REST.quiet) return null;
    const s = new Set(left);
    if (!anyState) restS = s;
    return s;
  };
  // the foes the area still waits on (what the clear counts)
  E.restLeft = () => E.list.filter((e) => e.alive && e.isEnemy && !e.ally && !e.custom && !e.boss && !e.ignoreCount && e.def.id !== 'mimic_gold');

  // ---------------- health bars (DOM, pooled) ----------------
  // 防御ダウン on the foe (combat.js C.defDownOf): a small shield split by a crack, beside the trait chips while it lasts. No number (pokobi
  // 2026-11-19). The two halves of worn iron sit a hair apart; the old gilt rim is broken along the crack. (The guardian's bar uses it too.)
  E.DD_ICON = '<svg viewBox="0 0 12 14" width="14" height="16" aria-label="防御ダウン">'
    + '<path d="M6.3 0.9L1 2.4V6.6C1 10 3.4 12.2 6 13.1L5.3 9.5L7 6.6L5.1 4.4Z" fill="#7a7268" stroke="#c2a670" stroke-width="0.8" stroke-linejoin="round"/>'
    + '<path d="M6.3 0.9L11 2.4V6.6C11 10 8.6 12.2 6 13.1L5.3 9.5L7 6.6L5.1 4.4Z" transform="translate(0.9 0.45)" fill="#4a443e" stroke="#9a8458" stroke-width="0.8" stroke-linejoin="round"/>'
    + '<path d="M6.3 0.9L5.1 4.4L7 6.6L5.3 9.5L6 13.1" transform="translate(0.45 0.2)" stroke="#0c0a08" stroke-width="1.1" fill="none" stroke-linejoin="round"/>'
    + '<path d="M2.4 3.4L5.2 2.6M2.3 5.2L2.6 9" stroke="#a39888" stroke-width="0.5" fill="none" opacity="0.7"/></svg>';
  // 反射 (depth.js): a faceted plate, over the name while the stance is on (blinking through the warning)
  E.MIR_ICON = '<svg viewBox="0 0 14 14" width="13" height="13"><path d="M7 1L12.2 4V10L7 13L1.8 10V4Z" fill="#12161c" stroke="#eef4ff" stroke-width="1.3"/>'
    + '<path d="M7 1V13M1.8 4L12.2 10M12.2 4L1.8 10" stroke="#eef4ff" stroke-width="0.6" opacity="0.55"/></svg>';
  function getBar() {
    let b = E.bars.find((x) => !x.used);
    if (!b) {
      const el = document.createElement('div'); el.className = 'ebar';
      // name row (rank by colour + a small 精鋭 tag), then: element badge | health | trait chips, the shield, the full trait names (the foe you aim at), statuses
      el.innerHTML = '<div class="mr">' + E.MIR_ICON + '<b>反射</b></div><div class="en"><span class="rk">精鋭</span><span class="lv"></span><span class="nw"><span class="nm"></span><span class="lbs"></span></span></div><div class="hrow"><span class="eb"></span><div class="hb"><div class="tr"></div><div class="fl"></div></div><span class="ch"></span><span class="dd" style="display:none;flex:none;width:14px;height:16px;margin-left:-6px;line-height:0;filter:drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000)">' + E.DD_ICON + '</span></div><div class="sb"><div class="fl"></div></div><div class="xn"></div><div class="st"></div>';
      E.barRoot.appendChild(el);
      b = { el, lv: el.querySelector('.lv'), nm: el.querySelector('.nm'), lb: el.querySelector('.lbs'), rk: el.querySelector('.rk'), tr: el.querySelector('.hb .tr'), fl: el.querySelector('.hb .fl'), sb: el.querySelector('.sb'), sfl: el.querySelector('.sb .fl'), st: el.querySelector('.st'), eb: el.querySelector('.eb'), ch: el.querySelector('.ch'), xn: el.querySelector('.xn'), dd: el.querySelector('.dd'), used: false };
      E.bars.push(b);
    }
    b.used = true; b.key = null; b.el.style.display = ''; if (b.el._s) b.el._s.display = '';
    return b;
  }
  const scr = {};
  const _hpv = new THREE.Vector3();
  // change-only style writes (no DOM work, no string garbage when nothing moved)
  const sty = (el, k, v) => { const c = el._s || (el._s = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } };
  // What the foe you aim at counts as (アンデッド, 飛行 ...) stands to the right of its name, and gives way to the names round it: with another
  // foe's name there the words are not shown. Looked at as it becomes the one you aim at, then eight times a second, before the frame's own
  // writes, and only with another bar as near as that on the screen (b.x, b.y: where each was put)
  let aimed = null, lbAt = 0;
  function labelRoom() {
    const b = aimed, now = performance.now(); if (!b || !b.used || now < lbAt || !b.lb.firstChild) return;
    lbAt = now + 125; let hit = false, r = null; const m = b.lbOff ? 6 : 1; // (once away it comes back with a little more room than that)
    for (const o of E.bars) {
      if (hit) break; if (o === b || !o.used || Math.abs(o.x - b.x) > 440 || Math.abs(o.y - b.y) > 70) continue;
      r = r || b.lb.getBoundingClientRect(); const q = o.nm.getBoundingClientRect(); if (!r.width || !q.width) continue; // (far off: no name shown)
      const l = (o.ke ? o.rk : o.lv).getBoundingClientRect().left || q.left;
      hit = r.left < q.right + m && r.right > l - m && r.top < q.bottom + m && r.bottom > q.top - m;
    }
    b.lbOff = hit; sty(b.lb, 'visibility', hit ? 'hidden' : '');
  }
  E.updateBars = function () {
    labelRoom();
    const cam = G.camera;
    let aimBar = null, aimD2 = 70 * 70;
    const sharp = P.has('o_sharp');
    const rest = E.restSet();
    for (const e of E.list) {
      if (e.noBar && !e.barToo || e.boss && !e.showBar) { continue; } // (barToo: a bar over it, but no mark on the compass)
      // (in sight of this screen's player: hasLOS is toward the foe's own target, which is you unless something else measured barLOS for it)
      const seen = e.barLOS === undefined ? e.hasLOS : e.barLOS;
      const show = e.alive && !e.burrowed && !(e.cloakOn) && e.state !== 'spawn' && (!e.untargetable || e.getUp) && (e.marked || (seen || G.game.time - e.lastHitT < 3 || e.showBar) && e.pos.distanceTo(P.pos) < (sharp ? 90 : 55));
      // (a fallen target's body stays in the list, still marked: its mark was made here and taken away below in the same frame, every frame)
      if (e.marked && e.alive) E.edgeMark(e, show);
      else if (e.hunt && e.alive) E.edgeMark(e, show, 'hunt');
      else if (rest && rest.has(e)) E.edgeMark(e, show, 'rest');
      else if (E.marks.has(e)) E.marks.get(e).style.display = 'none';
      if (!show) { if (e.bar) { e.bar.el.style.display = 'none'; e.bar.used = false; e.bar = null; } continue; }
      const hp = _hpv.set(e.pos.x, e.pos.y + e.height + 0.35, e.pos.z);
      if (e.barPos) hp.copy(e.barPos());
      if (!G.fx.project(hp, scr)) { if (e.bar) { e.bar.el.style.display = 'none'; e.bar.used = false; e.bar = null; } continue; }
      if (!e.bar) e.bar = getBar();
      const b = e.bar; b.x = scr.x; b.y = scr.y;
      sty(b.el, 'left', Math.round(scr.x * 2) / 2 + 'px'); sty(b.el, 'top', Math.round(scr.y * 2) / 2 + 'px');
      const ke = !!e.elite, kc = !!e.cursed, km = !!e.marked;
      const kg = !!e.graveSpawn;
      // the foe nearest the crosshair (within ~70px) shows its traits by name
      { const dx = scr.x - innerWidth / 2, dy = scr.y - innerHeight / 2, d2 = dx * dx + dy * dy; if (d2 < aimD2 && seen !== false) { aimD2 = d2; aimBar = b; } }
      if (b.kl !== e.level || b.kn !== e.def.name || b.ke !== ke || b.kc !== kc || b.kmi !== (e.mutIcons || e.mutView) || b.kp !== e.pileRes || b.km !== km || b.kg !== kg || b.kh !== (e.hunt || 0) || b.kd !== e.def || b.key === null) {
        b.kl = e.level; b.kn = e.def.name; b.ke = ke; b.kc = kc; b.kmi = e.mutIcons || e.mutView; b.kp = e.pileRes; b.km = km; b.kg = kg; b.kh = e.hunt || 0; b.kd = e.def; b.key = 1;
        b.el.classList.toggle('hunt', !!e.hunt); // (a guardian of the elite hunt: framed in gold, hunt.js)
        b.el.classList.toggle('grave', kg); b.el.classList.toggle('cursed', kc && !kg);
        b.lv.textContent = !e.boss ? 'Lv' + e.level : e.hunt ? 'Lv' + G.ui.bossLv(e.level) : ''; // (a great foe of an elite area: the level it has as a guardian)
        b.nm.textContent = e.def.name; b.lb.innerHTML = G.Labels.html(G.Labels.foe(e)); // (what it counts as: seen on the one you aim at)
        // traits as chips: mutations, a champion's trait, shock resistance against the pile driver (at most 4, then "+n")
        const chips = [], names = [];
        for (const id of e.mut ? Object.keys(e.mut) : e.mutView || []) { const m = G.Depth.MUT_BY_ID[id]; if (m) { chips.push([m.ch || m.name[0], '#' + m.col.toString(16).padStart(6, '0')]); names.push(m.name); } }
        if (e.eliteMod2) { chips.push([e.eliteMod2.id === 'fast' ? '俊' : e.eliteMod2.id === 'rage' ? '狂' : '再', '#ff6040']); names.push(e.eliteMod2.id === 'fast' ? '俊足' : e.eliteMod2.id === 'rage' ? '狂暴' : '再生'); }
        if (e.pileRes) { chips.push(['衝' + ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'][e.pileRes], '#b0a090']); names.push('衝撃耐性' + ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'][e.pileRes]); }
        // (a skill it uses, and drops when it falls: the first chip, foeskill.js)
        if (e.fsk && G.FoeSkill) { const c = G.FoeSkill.chip(e); if (c) { chips.unshift([c[0], c[1]]); names.unshift(c[2]); } }
        const shown = chips.slice(0, 4).map(([t, c]) => `<i style="--c:${c}">${t}</i>`).join('') + (chips.length > 4 ? `<i class="more">+${chips.length - 4}</i>` : '');
        b.ch.innerHTML = shown; b.xn.textContent = names.join('・');
        // (rank: colour of the name + the 精鋭 tag; no emoji prefixes)
        b.el.classList.toggle('elite', !!e.elite);
        b.el.classList.toggle('target', !!e.marked); b.el.classList.toggle('champ', !!(e.marked && e.champion));
        let tg = b.el.querySelector('.tg');
        if (e.marked) { if (!tg) { tg = document.createElement('div'); tg.className = 'tg'; b.el.prepend(tg); } tg.textContent = e.champion ? '👑 覇者 — 討伐対象' : '🎯 標的 — 討伐対象'; } else if (tg) tg.remove();
      }
      // (down, to get up again: E.riseShow - the bar gold, filling to the health it gets up with)
      { const gu = e.getUp, hw = ((gu ? gu.k * gu.hp : Math.max(0, e.hp) / e.maxHp) * 100).toFixed(1) + '%'; sty(b.fl, 'width', hw); sty(b.tr, 'width', hw); if (b.gu !== !!gu) { b.gu = !!gu; b.el.classList.toggle('getup', !!gu); } }
      sty(b.sb, 'display', e.maxShield > 0 ? '' : 'none');
      sty(b.dd, 'display', C.defDownOf && C.defDownOf(e) > 0 ? '' : 'none'); // 防御ダウン: the cracked shield while it lasts
      { const mk = e.mirOn > 0 ? 2 : e.mirWarn > 0 ? 1 : 0; if (b.mk !== mk) { b.mk = mk; b.el.classList.toggle('mirw', mk === 1); b.el.classList.toggle('miron', mk === 2); } } // 反射: its mark
      if (e.maxShield > 0) sty(b.sfl, 'width', (e.shield / e.maxShield * 100).toFixed(1) + '%');
      const s = e.st, R = (n) => ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ', 'XIII'][Math.min(13, Math.max(1, n || 1))] || 'Ⅰ'; let icons = C.luredBy(e) ? '🎭' : ''; // (a decoy has it)
      if (s.burn > 0) icons += '🔥' + (s.burnLv || 1) + ' '; if (s.frozen > 0) icons += '🧊 '; if (s.poison > 0) icons += '☠️' + R(s.poisonStacks || 1) + ' '; if (s.stun > 0) icons += '💫'; if (!e.boss && G.game.time < (e.stunImmuneUntil || 0)) icons += '🛡️'; if (s.slow > 0 || s.shellSlow > 0 || (G.Elem && G.Elem.slowOf(e) > 0)) icons += '🐌'; if (s.mark > 0) icons += '🎯'; if (s.bane > 0) icons += '🥀'; if (s.fear > 0) icons += '😱'; if (s.swirlDn > 0 && s.swirlEl && G.Elem) { const d = G.Elem.BY[G.Elem.IDS[s.swirlEl - 1]]; if (d) icons += '🌀' + d.icon + '↓'; }
      if (b.icons !== icons) { b.icons = icons; b.st.textContent = icons; }
      { const nt = e.barNote || ''; if ((b.nt || '') !== nt) { b.nt = nt; if (!b.bn) { b.bn = document.createElement('div'); b.bn.className = 'bn'; b.el.prepend(b.bn); } b.bn.textContent = nt; b.bn.style.display = nt ? '' : 'none'; } } // (what you deal a target of the hall)
      // the element on it (element.js): an icon with a ring for the time left; one it was born with gets a double ring and colours the bar's frame
      { const EL = G.Elem, au = EL && EL.auraOf(e); const key = au ? au + (e.auFix ? '!' : '') : '';
        if (b.ek !== key) { b.ek = key; b.eb.textContent = au ? EL.BY[au].icon : ''; b.eb.className = 'eb' + (au ? ' on' : '') + (e.auFix ? ' fix' : ''); b.el.style.setProperty('--ec', au ? EL.BY[au].col : 'transparent'); b.el.classList.toggle('elfix', !!e.auFix); }
        if (au && !e.auFix) { const pv = Math.round(EL.auraLeft(e) / EL.AURA_T * 20) * 5 + '%'; if (b.ep !== pv) { b.ep = pv; b.eb.style.setProperty('--p', pv); } } }
      const dist = e.pos.distanceTo(P.pos);
      b.el.classList.toggle('far', dist > 40 && !e.marked);
      sty(b.el, 'opacity', dist > 40 && !e.marked ? 0.6 : 1);
    }
    for (const b of E.bars) if (b.used) b.el.classList.toggle('aim', b === aimBar);
    if (aimed !== aimBar) { aimed = aimBar; lbAt = 0; if (aimed) { aimed.lbOff = true; sty(aimed.lb, 'visibility', 'hidden'); } } // (until labelRoom has looked, the next frame)
    for (const [e, m] of E.marks) if (!e.alive || !E.list.includes(e)) { m.remove(); E.marks.delete(e); }
    spread();
  };
  // off-screen pointer at the screen edge toward a living hunt target
  // the marks over foes in view but out of sight, of this frame: two of them on one spot of the screen hid each other's distance. The nearest
  // foe's stays where the foe is, one farther off goes up until it is clear of those nearer (a mark: its picture and the distance under it)
  const inView = [];
  function spread() {
    if (inView.length > 1) {
      const N = G.NUI, k = N && N.hud && N.hud.el ? N.u() : 1, w = 40 * k, h = 50 * k;
      inView.sort((a, b) => a.d - b.d);
      for (let i = 1; i < inView.length; i++) {
        const q = inView[i], y0 = q.y;
        for (let pass = 0; pass < i; pass++) { let hit = null; for (let j = 0; j < i; j++) { const o = inView[j]; if (Math.abs(o.x - q.x) < w && Math.abs(o.y - q.y) < h) { hit = o; break; } } if (!hit) break; q.y = hit.y - h; }
        if (q.y !== y0) q.m.style.top = q.y + 'px';
      }
    }
    inView.length = 0;
  }
  E.marks = new Map();
  // (kind 'hunt': one of the elite hunt, pointed at from the first to the last; in front of you past its bar's reach, shown where it stands)
  // (kind 'rest': one of the last foes (E.restSet): a paler mark; in front of you but out of sight, it is shown where the foe stands)
  E.edgeMark = function (e, onScreenOk, kind) {
    const k = kind || 'tgt';
    let m = E.marks.get(e);
    if (m && m._k !== k) { m.remove(); E.marks.delete(e); m = null; }
    if (!m) { m = document.createElement('div'); m._k = k; m.className = 'tgt-edge' + (k === 'rest' ? ' rest' : e.champion ? ' champ' : ''); m.innerHTML = `<i></i><span>${k === 'rest' ? '💀' : e.champion || k === 'hunt' ? '👑' : '🎯'}</span><b></b>`; E.barRoot.appendChild(m); E.marks.set(e, m); }
    const p = V(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z);
    const proj = G.fx.project(p, scr);
    if (proj && onScreenOk) { m.style.display = 'none'; return; }
    const to = e.pos.clone().sub(P.pos);
    if (proj && k !== 'tgt') {
      m.style.display = ''; m.style.left = scr.x + 'px'; m.style.top = scr.y + 'px';
      m.querySelector('i').style.display = 'none';
      m.querySelector('b').textContent = Math.round(to.length()) + 'm';
      inView.push({ m, x: scr.x, y: scr.y, d: to.length() });
      return;
    }
    m.querySelector('i').style.display = '';
    const q = E.edgeAt(to, edgeOut);
    let mx = q.x, my = q.y;
    // (a phone: kept in the HUD's free room like the other edge marks, off its columns and the buttons - ui.js markClamp)
    // (put just past the room's edge along its way, so that it is taken as pinned to the edge and slides past the middle's cards)
    if ((document.documentElement.classList.contains('m') || (G.NUI && G.NUI.hud && G.NUI.hud.el)) && G.ui.markClamp) {
      const W = innerWidth, cx = W / 2, cy = innerHeight / 2, sx = q.sx, sy = q.sy;
      const B = G.HudLay && G.HudLay.box;
      if (B) { let t = Infinity; if (sx > 0.001) t = Math.min(t, (B.r - 30 - cx) / sx); if (sx < -0.001) t = Math.min(t, (B.l + 30 - cx) / sx); if (sy > 0.001) t = Math.min(t, (B.b - 22 - cy) / sy); if (sy < -0.001) t = Math.min(t, (B.t + 22 - cy) / sy); if (t > 0 && isFinite(t)) { mx = cx + sx * (t + 40); my = cy + sy * (t + 40); } }
      const c = G.ui.markClamp(mx, my, 30, 22, m); mx = c[0]; my = c[1];
      // (and left of the buttons on the right below the top row: the room's right side reaches over the nearest of them)
      if (G.mBtnBoxes) { let rl = Infinity; for (const bb of G.mBtnBoxes()) if (bb.left > W / 2 && bb.top > 70 && bb.top < my + 24 && bb.bottom > my - 24) rl = Math.min(rl, bb.left); if (mx > rl - 24) mx = rl - 24; }
    }
    m.style.display = ''; m.style.left = mx + 'px'; m.style.top = my + 'px';
    m.querySelector('i').style.transform = `rotate(${q.ang}rad)`;
    m.querySelector('b').textContent = Math.round(to.length()) + 'm';
  };
  // where an edge mark stands for something lying along `to` (from you to it): its direction relative to the view (ang, turning the
  // arrow), and the point where that direction meets a frame inset pad[0] px from the sides and pad[1] px from the top and bottom
  // (x, y; sx, sy: the direction on the screen; kk: how far from the middle). Shared with the low-health marks (healmark.js)
  const edgeOut = {};
  E.edgeAt = function (to, out, pad) {
    const ang = Math.atan2(to.x, -to.z) + P.yaw;
    const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, sx = Math.sin(ang), sy = -Math.cos(ang);
    const kk = Math.min((cx - (pad ? pad[0] : 50)) / Math.max(0.001, Math.abs(sx)), (cy - (pad ? pad[1] : 60)) / Math.max(0.001, Math.abs(sy)));
    out.ang = ang; out.sx = sx; out.sy = sy; out.kk = kk; out.x = cx + sx * kk; out.y = cy + sy * kk;
    return out;
  };
})();
