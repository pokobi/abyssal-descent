'use strict';
// First-person item-use animations (throwing grenades, drinking, eating, slotting plates, using gadgets).
// The item's effect is applied at a specific moment of its animation; the weapon is lowered meanwhile.
(function () {
  const IA = (G.ItemAnim = { lower: 0 });
  const U = G.U;
  const V3 = THREE.Vector3, QT = THREE.Quaternion, HX = Math.PI / 2;
  let root = null, cur = null, M = null;

  // which animation each item uses (its length and the moment its effect lands come from this)
  const KIND = {
    h_water: 'drink', u_spirit: 'drink', u_rage: 'drink', u_focus: 'drink', u_invis: 'drink', h_fairy: 'drink',
    h_brew: 'drink', h_snake: 'drink', h_dragon: 'drink',   // (the slow draughts, js/flask.js G.Brew)
    h_troll: 'eat', h_herb: 'eat', u_berserk: 'eat',
    u_plate: 'plate',
    u_gunoil: 'oil',
    flask: 'drink',   // (the flask, js/flask.js)
    h_medkit: 'inject',   // (the kit, js/flask.js G.Medkit: the medkit's dose of before the flask)
  };
  // what is seen, where it is not the kind's own (the timing stays the kind's)
  const LOOK = {};
  IA.kindOf = (id) => KIND[id] || 'device';
  // ---- how long a use takes. DUR: each kind's length in seconds; DUR_ID: an item with a length of its own. The length is multiplied by IA.useMul (never below MUL_MIN); the grenade's throw is not
  const DUR = { throw: 0.5, drink: 1.55, eat: 1.7, plate: 1.95, device: 1.3, oil: 1.2 };
  const DUR_ID = { h_medkit: 2.6 };
  const MUL_MIN = 0.5;
  // what a use's length is multiplied by - the one place for anything that makes using quicker (a perk adds a line here)
  IA.useMul = function (id, kind) {
    const p = G.player; let m = 1;
    // (手際 / 衛生兵: their shares add up - 1 - 0.15 x stacks - 0.25)
    if (p && p.stats && p.stats.useFast > 0) m *= 1 - p.stats.useFast;
    return m;
  };
  // (the flask's draught: its own multiplier, js/flask.js F.timeMul - no floor under it)
  IA.durOf = (id, kind) => { kind = kind || IA.kindOf(id); const d = DUR_ID[id] || DUR[kind] || 1; return kind === 'throw' ? d : id === 'flask' || id === 'h_medkit' ? d * (G.Flask ? G.Flask.timeMul() : 1) : d * Math.max(MUL_MIN, IA.useMul(id, kind)); };
  // ---- the stages of each motion: where each begins, as a fraction of the motion, and apply: where the effect lands. Every motion
  // below is placed by these numbers alone, so a shorter use shortens every stage alike (none is skipped). IA.stages(id) gives them
  // in seconds: the sounds of a use are laid on the same moments
  const PLAN = {
    throw: { apply: 0.42, at: [['draw', 0], ['release', 0.42]] },
    // the kit (hanging from the other fist) brought up; the hand to its flap; the stud undone; the flap thrown back; into it and the
    // syrette out; brought over the arm; the needle in; the tube squeezed flat; out; the hand away with it; the arm down
    kit: { apply: 0.77, fore: [0.08, 0.86], at: [['draw', 0], ['reach', 0.07], ['unclasp', 0.15], ['open', 0.21], ['takeOut', 0.32], ['ready', 0.46], ['jab', 0.56], ['squeeze', 0.6], ['out', 0.74], ['away', 0.79], ['lower', 0.86]] },
    // the vessel up; the other hand to its cork, twisting it, the cork out (pop), the hand away with it; to the mouth; three
    // swallows, the vessel tipped further each time; down
    drink: { apply: 0.84, at: [['draw', 0], ['reach', 0.16], ['twist', 0.25], ['pop', 0.36], ['away', 0.41], ['raise', 0.46], ['gulp1', 0.58], ['gulp2', 0.67], ['gulp3', 0.76], ['lower', 0.86]] },
    // up; to the mouth; three bites (each the moment the teeth go in; the hand pulls away, tearing, and holds it while it is chewed); down
    eat: { apply: 0.8, at: [['draw', 0], ['raise', 0.14], ['bite1', 0.3], ['bite2', 0.48], ['bite3', 0.66], ['lower', 0.84]] },
    // up; turned over and looked at; to the chest; its edge into the vest; pushed down twice; home (seat); two pats on it (each the
    // moment the hand meets it); down
    plate: { apply: 0.72, at: [['draw', 0], ['look', 0.12], ['insert', 0.3], ['slip', 0.42], ['push1', 0.48], ['push2', 0.6], ['seat', 0.7], ['pat1', 0.81], ['pat2', 0.89], ['lower', 0.93]] },
    // the weapon laid across before you, the can in the left hand and the rag in the right up over it; the can tipped, its oil run along
    // it (pour); the can drawn off as the rag comes down on it: three strokes along it; both away
    oil: { apply: 0.8, at: [['draw', 0], ['pour', 0.2], ['off', 0.4], ['rub1', 0.46], ['rub2', 0.57], ['rub3', 0.68], ['lower', 0.82]] },
    device: { apply: 0.7, at: [['draw', 0], ['use', 0.22], ['lower', 0.78]] },
  };
  for (const k in PLAN) PLAN[k].a = Object.fromEntries(PLAN[k].at);
  const planOf = (id, kind) => (kind === 'inject' ? 'kit' : PLAN[kind] ? kind : 'device');
  // an item's use in seconds: { dur, apply, stages: [[name, s], ...] } (with the multiplier, as it would be used now)
  IA.stages = function (id) {
    const kind = IA.kindOf(id), pl = PLAN[planOf(id, kind)], d = IA.durOf(id, kind), r = (v) => Math.round(v * 1000) / 1000;
    return { plan: planOf(id, kind), dur: r(d), apply: r(pl.apply * d), stages: pl.at.map(([n, f]) => [n, r(f * d)]) };
  };
  // what each draught or dose looks like in its glass: [colour, how much of the light it lets through]. Muted; nothing glows
  const LIQ = { h_water: [0xb4c0b8, 0.32], u_rage: [0x5e2010, 0.86], h_brew: [0x6a3a12, 0.9], u_focus: [0x26344e, 0.82], u_invis: [0xc0c8cc, 0.3], h_fairy: [0xd4d0c4, 0.62], flask: [0x76121a, 0.9] };

  function mats() {
    if (M) return M;
    const W = G.weapons.mats, X = G.GFX || {};
    const mk = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = 2; return m; };
    // (a surface of gfx.js laid on: colour, normal, and occlusion / roughness in one - the material's roughness scales what it gives)
    const sf = (t) => (t ? { map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, aoMap: t.orm } : {});
    const it = (n) => (X.itemTex ? X.itemTex(n) : null), ex = (n) => (X.tex ? X.tex(n) : null);
    const steelT = ex('steel'), weave = ex('weave'), hide = ex('leather'), rock = ex('rock'), poly = ex('polymer');
    M = {
      glove: W.glove, sleeve: W.sleeve, steel: W.steel, gun: W.gun, brass: W.brass, wood: W.wood, poly: W.poly,
      // gauze, the end of its roll, a forearm's skin, a label of paper (gfx.js itemTex)
      linen: mk(Object.assign({ color: 0xd8d0c0, roughness: 1, side: THREE.DoubleSide }, sf(it('linen')))),
      rollEnd: mk(Object.assign({ color: 0xd8d0c0, roughness: 1 }, sf(it('rollEnd')))),
      linenV: mk(Object.assign({ color: 0xd8d0c0, roughness: 1, side: THREE.DoubleSide, vertexColors: true }, sf(it('linen')))),
      skin: mk(Object.assign({ color: 0xcfc2b6, roughness: 1 }, sf(it('skin')))),
      label: mk(Object.assign({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide }, sf(it('label')))),
      // canvas, its piping and a cross painted on it; leather; metals worn dull (nickel, old brass, tin, pewter)
      canvas: mk(Object.assign({ color: 0x8a7c5c, roughness: 1, side: THREE.DoubleSide }, sf(weave))),
      canvasDk: mk(Object.assign({ color: 0x5e5038, roughness: 1 }, sf(weave))),
      cross: mk(Object.assign({ color: 0x582820, roughness: 1 }, sf(weave))),
      leather: mk(Object.assign({ color: 0x4a3222, roughness: 1, side: THREE.DoubleSide }, sf(hide))),
      nickel: mk(Object.assign({ color: 0xc4c2b8, metalness: 0.9, roughness: 0.55 }, sf(steelT))),
      brassOld: mk(Object.assign({ color: 0xa0844a, metalness: 0.9, roughness: 0.65 }, sf(steelT))),
      tin: mk(Object.assign({ color: 0x9c9a90, metalness: 0.85, roughness: 0.75 }, sf(steelT))),
      pewter: mk(Object.assign({ color: 0x8a8880, metalness: 0.8, roughness: 0.85 }, sf(steelT))),
      // glass (thick: its inner face is drawn too, what it holds is drawn first), black rubber, ink, the dark inside of a pouch
      glass: mk({ color: 0x3e4842, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false }),
      glassBrown: mk({ color: 0x3a200c, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.6, depthWrite: false }),
      // the flask's: old bottle glass, near black, olive where the light comes through it (what is in it shows only as a darker level)
      glassDark: mk({ color: 0x232619, roughness: 0.07, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false }),
      rubber: mk({ color: 0x1e1b18, roughness: 0.75 }), ink: mk({ color: 0x14110e, roughness: 0.6 }), dark: mk({ color: 0x0c0a08, roughness: 1 }),
      // stoneware glazed and bare, cork, sealing wax, string
      glaze: mk(Object.assign({ color: 0xffffff, roughness: 1, metalness: 0 }, sf(it('saltGlaze')))),   // (salt glaze: mottled, its skin like orange peel)
      glazeBk: mk(Object.assign({ color: 0x15110e, roughness: 0.22, metalness: 0 }, poly ? { normalMap: poly.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) } : {})),   // (the spirit's bottle: near black)
      glazeDk: mk(Object.assign({ color: 0x2c1a10, roughness: 0.26, metalness: 0 }, poly ? { normalMap: poly.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) } : {})),
      clay: mk(Object.assign({ color: 0xa4856a, roughness: 1 }, sf(rock))),
      cork: mk(Object.assign({ color: 0x8e6c48, roughness: 1 }, sf(hide))),
      wax: mk({ color: 0x40120e, roughness: 0.55 }),
      cord: mk(Object.assign({ color: 0x7a6a4a, roughness: 1 }, sf(weave))),
      // the golden apple's skin, stalk and leaf; the troll's heart - its flesh, its vessels, their bores, the fat on it
      appleSkin: mk(Object.assign({ color: 0xffffff, roughness: 1 }, sf(it('appleSkin')))), stalk: mk(Object.assign({ color: 0x3e2a1a, roughness: 1 }, sf(hide))),
      leaf: mk({ color: 0x4a5430, roughness: 0.7, side: THREE.DoubleSide }),
      flesh: mk(Object.assign({ color: 0xe0d0d0, roughness: 1.3 }, sf(it('flesh')))), vessel: mk({ color: 0x3a1018, roughness: 0.34 }), fat: mk({ color: 0x6a5a3a, roughness: 0.5 }), lumen: mk({ color: 0x160606, roughness: 0.6 }),
      // forged steel, a darker leather (the plate, the tool roll)
      plateSteel: mk(Object.assign({ color: 0x86888a, metalness: 0.85, roughness: 0.8 }, sf(steelT))),
      leatherDk: mk(Object.assign({ color: 0x2e1e14, roughness: 1, side: THREE.DoubleSide }, sf(hide))),
      // the gun oil's can under its paint, a rag where it is soaked
      oilRun: mk({ color: 0x7a5a1a, roughness: 0.08, transparent: true, opacity: 0.75 }), oilPaint: mk(Object.assign({ color: 0x3c4a3e, metalness: 0.35, roughness: 0.8 }, sf(steelT))), linenOil: mk(Object.assign({ color: 0x5a4c34, roughness: 0.55 }, sf(it('linen')))),
      // the whetstone's two grits, the wet on its face
      hone: mk(Object.assign({ color: 0x3e4244, roughness: 1 }, sf(rock))), honeFine: mk(Object.assign({ color: 0x9a948a, roughness: 0.8 }, sf(rock))), slurry: mk({ color: 0x4a4a46, roughness: 0.12, transparent: true, opacity: 0.55 }),
      // (the rest, as they were)
      cloth: mk({ color: 0xf0ece0, roughness: 0.95 }),
      gold: mk({ color: 0xb08a3a, metalness: 0.9, roughness: 0.32 }), stone: mk({ color: 0x5a5a58, roughness: 1 }),
      paper: mk({ color: 0xd8c8a0, roughness: 0.9, side: THREE.DoubleSide }),
      red: mk({ color: 0x7a1c1c, roughness: 0.5 }), green: mk({ color: 0x3a5a2a, roughness: 0.85, side: THREE.DoubleSide }),
      heart: mk({ color: 0x4a0c12, roughness: 0.35 }),
      shroom: mk({ color: 0x74322a, roughness: 0.7 }), stem: mk({ color: 0xb8ab8e, roughness: 0.85 }),
      plate: mk({ color: 0x8a8e96, metalness: 0.8, roughness: 0.35 }), cell: mk({ color: 0x3060a0, emissive: 0x2050c0, emissiveIntensity: 1.2 }),
      glow: new THREE.MeshBasicMaterial({ color: 0xfff0c0 }),
    };
    return M;
  }
  const liqC = {};
  const liqMat = (id) => liqC[id] || (liqC[id] = (() => { const L = LIQ[id] || [0x5a6a40, 0.8], m = new THREE.MeshStandardMaterial({ color: L[0], roughness: 0.12, metalness: 0, transparent: true, opacity: L[1], depthWrite: false }); m.envMapIntensity = 1.5; return m; })());
  const PGg = () => G.Props.PG;
  function box(p, m, sx, sy, sz, x, y, z, rx, ry, rz) { const o = new THREE.Mesh(PGg().box, m); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); p.add(o); return o; }
  function cyl(p, m, r, h, x, y, z, rx, ry, rz) { const o = new THREE.Mesh(PGg().cyl8, m); o.scale.set(r, h, r); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); p.add(o); return o; }
  function sph(p, m, sx, sy, sz, x, y, z) { const o = new THREE.Mesh(PGg().sph, m); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); p.add(o); return o; }
  // the parts of one of gfx.js's shapes (itemGeo) as meshes under p; what is tagged is handed back by its tag. What is in a glass is
  // drawn before the glass. null when there is no such shape
  function putG(p, name, id) {
    const d = G.GFX && G.GFX.itemGeo ? G.GFX.itemGeo(name) : null; if (!d || !d.length) return null;
    const tags = {};
    for (const q of d) {
      const mat = q.m === 'liq' ? liqMat(id) : M[q.m] || M.gun, o = new THREE.Mesh(q.g, mat);
      if (q.at) o.position.set(q.at[0], q.at[1], q.at[2]);
      if (mat.transparent) o.renderOrder = q.m === 'liq' ? 1 : 2;
      p.add(o); if (q.tag) { tags[q.tag] = o; o.userData.part = q; }
      (tags['m:' + q.m] = tags['m:' + q.m] || []).push(o);   // (and every part by its material, in order: the cork of a vessel, the kit's flap)
    }
    return tags;
  }
  // where the glove's cuff ends on a right hand closed on a grip and the way the forearm runs back from it (hand.js HAND_WRIST; the left:
  // the same in a mirror). The numbers are those of the hand of old, for when hand.js is missing
  const WR = new V3(0.046, -0.066, 0.08), DR = new V3(0.016, -0.036, 0.052).normalize(), ZV = new V3(0, 0, 1);
  const wrOf = () => { const hw = G.GFX && G.GFX.HAND_WRIST; return hw ? { at: new V3().fromArray(hw.at), dir: new V3().fromArray(hw.dir).normalize(), back: new V3().fromArray(hw.back) } : { at: WR.clone(), dir: DR.clone(), back: new V3(1, 0, 0) }; };
  // the sleeve's parts (gfx.js sleeve: the wool, a bracer of leather, its straps and buckles) as meshes under g; false where there are none
  function sleeveParts(g, len) {
    const X = G.GFX, W = G.weapons.mats; if (!X || !X.sleeve || !W.bracer) return false;
    const MS = { cloth: M.sleeve, bracer: W.bracer, strap: W.gloveDk, iron: W.iron };
    for (const q of X.sleeve(len)) { const o = new THREE.Mesh(q.g, MS[q.m] || M.sleeve); o.frustumCulled = false; g.add(o); }
    return true;
  }
  // a sleeve back from the cuff of a hand, along its forearm (weapons.js armOn: the sleeve of the guns' hands; gfx.js sleeveArm, or a
  // plain bar, where it is missing)
  function sleeveOn(g, right) {
    const X = G.GFX, Wp = G.weapons;
    if (Wp.armOn && X && X.HAND_WRIST) { const a = Wp.armOn(g, right, X.HAND_WRIST.dir, [1, 0.25, 0], 0.3); if (a) return a; }
    const s = new THREE.Group(); g.add(s);
    if (!putG(s, 'sleeveArm')) { const a = cyl(s, M.sleeve, 0.038, 0.42, 0, 0, 0.2); a.rotation.x = HX; }
    s.position.set(right ? WR.x : -WR.x, WR.y, WR.z); s.quaternion.setFromUnitVectors(ZV, new V3(right ? DR.x : -DR.x, DR.y, DR.z));
    return s;
  }
  // ---- a hand that holds something, posed each frame by aim(): hand.js openHand closed as X.hand's fist closes on a grip (what it holds
  // along y through the origin, the palm on its +x side), or opened round something thicker (fit: { r, sph, y } - a bar or a ball of
  // radius r, the ball's middle at y: the hand set out to it and its fingers closed until they meet it); its wrist bent, as far as a
  // wrist goes, so that the forearm runs back to where the elbow is (the shoulder below and behind the eye, as castanim.js has it; the
  // elbow hanging low and out); the sleeve along the forearm from the glove's cuff
  const UPPER = 0.3, FORE = 0.29, SLV_LEN = 0.26;
  const shoulderOf = (right) => { const a = (G.CastAnim && G.CastAnim.ARM && G.CastAnim.ARM.shoulder) || [0.175, -0.265, 0.075]; return new V3(right ? a[0] : -a[0], a[1], a[2]); };
  // (the hand open, cupped a little: what a fit closes from towards the fist)
  const OPEN_F = [[0.1, 0.18, 0.1, -0.1], [0.1, 0.18, 0.1, 0], [0.1, 0.2, 0.1, 0.05], [0.12, 0.2, 0.1, 0.12]], OPEN_T = [0.0, 0.05, 0.08, 0.3];
  const FITS = {};
  function fitOf(fit) {
    const H = G.GFX.Hand, GF = H.GRIP.fist;
    if (!fit) return { f: GF.f, t: GF.t, sx: 0, c: 1 };
    const key = (fit.sph ? 's' : 'c') + fit.r.toFixed(4) + ':' + (fit.y || 0).toFixed(3); if (FITS[key]) return FITS[key];
    const M = H.mesh(), n = M.n, op = new Float32Array(n * 3), on = new Float32Array(n * 3), pl = H.placement(GF), v = new V3();
    // which bone moves each corner most: the palm's (the metacarpals) and the fingers' and the thumb's (the bones past them)
    const top = new Uint8Array(n); for (let i = 0; i < n; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (M.bw[i * 4 + k] > w) { w = M.bw[i * 4 + k]; b = M.bi[i * 4 + k]; } top[i] = b; }
    // (each finger and the thumb close on their own, each as far as it can before its last two bones meet the thing)
    const isP = (b) => b === 1 || (b >= 4 && ((b - 4) & 3) === 0), digit = (b) => (b === 2 || b === 3 ? 4 : b >= 4 && ((b - 4) & 3) >= 2 ? (b - 4) >> 2 : -1);
    const at = (c) => ({ f: GF.f.map((q, i) => q.map((x, j) => OPEN_F[i][j] + (x - OPEN_F[i][j]) * c[i])), t: GF.t.map((x, j) => OPEN_T[j] + (x - OPEN_T[j]) * c[4]) });
    const dist = new Float32Array(5);
    const measure = (c, sx) => {
      const P = at(c); H.solve(P.f, P.t, GF.w); H.place(); H.skin(op, on); dist.fill(1e9); let palm = 1e9;
      for (let i = 0; i < n; i++) {
        const b = top[i], dg = digit(b), p = isP(b); if (dg < 0 && !p) continue;
        v.fromArray(op, i * 3).applyQuaternion(pl.q).add(pl.t); v.x += sx; const d = fit.sph ? Math.hypot(v.x, v.y - (fit.y || 0), v.z) : Math.hypot(v.x, v.z);
        if (dg >= 0) dist[dg] = Math.min(dist[dg], d); else palm = Math.min(palm, d);
      }
      return palm;
    };
    const sx = Math.max(0, fit.r - measure([1, 1, 1, 1, 1], 0));
    const lo = [0, 0, 0, 0, 0], hi = [1, 1, 1, 1, 1], c = [1, 1, 1, 1, 1];
    measure(c, sx); for (let k = 0; k < 5; k++) if (dist[k] >= fit.r * 0.98) lo[k] = hi[k] = 1;
    for (let it = 0; it < 9; it++) {
      for (let k = 0; k < 5; k++) c[k] = (lo[k] + hi[k]) / 2;
      measure(c, sx); for (let k = 0; k < 5; k++) if (lo[k] < 1) { if (dist[k] >= fit.r * 0.98) lo[k] = c[k]; else hi[k] = c[k]; }
    }
    // (the thumb, round the near side of something thick, is in it already as it opens: it goes round it as far as the first finger does)
    lo[4] = Math.max(lo[4], 0.85 * lo[0]);
    const P = at(lo);
    return (FITS[key] = { f: P.f, t: P.t, sx, c: lo });
  }
  // how thick a thing is where a hand at height hy (in the space of g, which holds both) closes round it: the furthest its surface
  // stands from the hand's line (y) between the little finger and the first. null where none of it is there
  const _fv = new V3(), _fm = new THREE.Matrix4();
  function fitAround(obj, g, hy) {
    g.updateMatrixWorld(true); const gi = new THREE.Matrix4().copy(g.matrixWorld).invert(); let r = 0;
    obj.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position || (o.material && o.material.transparent && o.material.opacity < 0.5 && o.material !== M.glass)) return;
      const p = o.geometry.attributes.position; _fm.multiplyMatrices(gi, o.matrixWorld);
      for (let i = 0; i < p.count; i++) { _fv.fromBufferAttribute(p, i).applyMatrix4(_fm); if (_fv.y > hy - 0.045 && _fv.y < hy + 0.025) r = Math.max(r, Math.hypot(_fv.x, _fv.z)); }
    });
    return r > 0.004 ? { r } : null;
  }
  IA.fitAround = fitAround; IA.fitOf = (fit) => fitOf(fit);   // (for the tools that look at a grip: docs/tools)
  const live = new Set(), UPG = {};
  // opt.grip 'bare': a fist closed on nothing (hand.js bare). opt.roll: the hand turned about the grip's line (y) each frame, so its
  // forearm runs towards the elbow (a hilt that turns in the hand's frame: melee.js)
  function holdHand(p, right, fit, opt) {
    const X = G.GFX, H = X && X.Hand, W = G.weapons.mats;
    const g = new THREE.Group(); p.add(g);
    const mr = new THREE.Group(); mr.scale.x = right ? 1 : -1; g.add(mr);   // (the left hand: the right one in a mirror)
    const bare = opt && opt.grip === 'bare';
    const F = bare ? { f: H.GRIP.bare.f, t: H.GRIP.bare.t, sx: 0 } : fitOf(fit), pl = H.placement(H.GRIP.fist), hq = new THREE.Group(); hq.quaternion.copy(pl.q); hq.position.copy(pl.t); hq.position.x += F.sx; mr.add(hq);
    // (opt.tilt: the hilt laid across the palm, from the root of the first finger to the heel of the hand - the hand turned that far
    // about the line through the back of the hand, the grip's x - so that what it holds can run on from the forearm: a thrusting sword)
    if (opt && opt.tilt) { const q = new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), opt.tilt); hq.quaternion.premultiply(q); hq.position.applyQuaternion(q); }
    const w = [H.GRIP.fist.w[0], H.GRIP.fist.w[1]], oh = X.openHand(F.f, F.t, w);
    hq.add(new THREE.Mesh(oh.hand, M.glove), new THREE.Mesh(oh.pad, W.gloveDk || M.glove), new THREE.Mesh(oh.strap, W.gloveDk || M.glove));
    const arm = new THREE.Group(); mr.add(arm);
    if (!sleeveParts(arm, SLV_LEN)) { const a = cyl(arm, M.sleeve, 0.038, SLV_LEN, 0, 0, SLV_LEN / 2); a.rotation.x = HX; }
    // (the upper arm: from the sleeve's end, over the elbow, to the shoulder - where a hand is held far out the elbow comes into view)
    if (!UPG.c) { UPG.c = new THREE.CylinderGeometry(0.047, 0.056, 1, 20, 1, true); UPG.e = new THREE.SphereGeometry(0.049, 18, 12); }
    const up = new THREE.Mesh(UPG.c, M.sleeve), el = new THREE.Mesh(UPG.e, M.sleeve); g.add(up, el); up.visible = el.visible = false;   // (shown once laid: aim)
    g.userData.hold = { oh, hq, mr, arm, right, f: F.f, t: F.t, w, sh: shoulderOf(right), roll: !!(opt && opt.roll), up, el,
      // (rollTo's state, numbers from the start (ps: posed yet): a field once null holds each new number in a box of its own, made anew
      // at every write)
      phi: 0.5, th: 0.5, ps: 0, lt: 0.5, wt: 0.5, wdt: 0.5, fx: 0.5, lc: 0.5, gk: 0, tp: 0.5, tt: 0.5 };
    g.userData.arm = arm;
    g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    placeSleeve(g.userData.hold);
    live.add(g);
    return g;
  }
  const _wj = new V3(), _S = new V3(), _E = new V3(), _ax = new V3(), _n = new V3(), _D = new V3(), _mi = new THREE.Matrix4(), _cat = new V3(), _cdir = new V3(), _cbk = new V3(), _cx = new V3(), _bm = new THREE.Matrix4();
  // the upper arm from the end of the forearm's sleeve to the shoulder, in g's space (g may be scaled with what it holds)
  const _ue = new V3(), _us = new V3(), _ud = new V3(), _um = new THREE.Matrix4(), _uy = new V3(0, 1, 0);
  function placeUpper(g, h) {
    if (!h.up) return;
    h.arm.updateWorldMatrix(true, false); _ue.set(0, 0, SLV_LEN - 0.012).applyMatrix4(h.arm.matrixWorld);
    _um.copy(g.matrixWorld).invert(); _ue.applyMatrix4(_um); _us.copy(h.sh).applyMatrix4(_um);
    const k = 1 / (g.matrixWorld.getMaxScaleOnAxis() || 1);
    _ud.subVectors(_ue, _us); const len = _ud.length(); if (len < 1e-4) return;
    h.up.position.addVectors(_ue, _us).multiplyScalar(0.5); h.up.quaternion.setFromUnitVectors(_uy, _ud.divideScalar(len)); h.up.scale.set(k, len, k);
    h.el.position.copy(_ue); h.el.scale.setScalar(k);
    h.up.visible = h.el.visible = true;
  }
  function placeSleeve(h) {
    const H = G.GFX.Hand;
    h.oh.cuff(_cat, _cdir); _cbk.set(0, 1, 0).applyQuaternion(H.BQ[0]);   // (cuff() has just placed the bones as this hand is posed)
    _cat.applyQuaternion(h.hq.quaternion).add(h.hq.position); _cdir.applyQuaternion(h.hq.quaternion).normalize(); _cbk.applyQuaternion(h.hq.quaternion);
    _cbk.addScaledVector(_cdir, -_cbk.dot(_cdir)).normalize(); _cx.crossVectors(_cbk, _cdir);
    h.arm.quaternion.setFromRotationMatrix(_bm.makeBasis(_cx, _cbk, _cdir)); h.arm.position.copy(_cat);
  }
  // where the elbow is for a wrist at wj (the view's space), the shoulder at sh: the arm straight towards the shoulder if it cannot
  // reach, else on the circle the elbow can lie on, where it hangs lowest and a little out
  function elbowAt(wj, sh, right, out) {
    let d = sh.distanceTo(wj); _ax.subVectors(sh, wj).divideScalar(d || 1);
    if (d >= UPPER + FORE - 0.002) return out.copy(wj).addScaledVector(_ax, FORE);
    d = Math.max(d, 0.05); const a = (FORE * FORE - UPPER * UPPER + d * d) / (2 * d), r = Math.sqrt(Math.max(0, FORE * FORE - a * a));
    _n.set(right ? 0.55 : -0.55, -1, 0.15); _n.addScaledVector(_ax, -_n.dot(_ax)).normalize();
    return out.copy(wj).addScaledVector(_ax, a).addScaledVector(_n, r);
  }
  // the wrist of a holding hand bent towards its elbow (each frame, once the hand is where it is going to be drawn)
  // the hand turned about the grip's line (y), and its elbow chosen round the circle it can lie on (shoulder and wrist fixed), so that
  // the forearm runs from the wrist to the elbow with the wrist bent no further than it can, and as little from its rest as may be: the
  // pose of least cost (poseCost) over every turn and the elbow's circle (bestPose), eased over frames. Where no pose gives a forearm the
  // wrist can bend to (a pose no arm can take: the hilt run back along the forearm), and co is given (what the hand holds, a sibling of
  // g's parent), the hilt is turned - the hand and the thing in it together - the least that brings it into the hand's reach (fix:
  // about the line square to both the forearm asked for and the nearest the wrist gives), and the pose is looked for again
  const _gi = new THREE.Matrix4(), _rp = new V3(), _n1 = new V3(), _n2 = new V3(), _cE = new V3(), TAU = Math.PI * 2;
  const _fq = new THREE.Quaternion(), _fr = new THREE.Quaternion(), _fi = new THREE.Quaternion();
  // how far into the view the open end of the sleeve (from the wrist S towards the elbow E) would be: 0 off the screen (no upper arm
  // is drawn past it, so where it shows, the arm ends in the air)
  const _se = new V3();
  // (the view's half-widths, read once a look (viewAt) - not in each weighing)
  const _cv = { ok: 0, tx: 0.5, ty: 0.5 };
  function viewAt() {
    const cam = G.weapons.vmCam; _cv.ok = cam ? 1 : 0; if (!cam) return;
    _cv.ty = Math.tan(cam.fov * Math.PI / 360); _cv.tx = _cv.ty * cam.aspect;
  }
  // (into _rw.sn)
  function seen(S, E) {
    _rw.sn = 0; if (!_cv.ok) return;
    _se.subVectors(E, S).setLength(SLV_LEN).add(S); if (_se.z > -0.03) return;
    const m = Math.max(Math.abs(_se.x) / (-_se.z * _cv.tx), Math.abs(_se.y) / (-_se.z * _cv.ty));
    if (m < 1.05) _rw.sn = 0.8 * (1.05 - m) + 0.1;   // (mild: the upper arm is drawn on past it, placeUpper)
  }
  // the cost of one pose of a holding hand: turned phi about the hilt, its elbow at th round the circle the elbow can lie on (shoulder
  // and wrist fixed; th 0 low and out). The wrist's bend that lays the hand's forearm onto the way to that elbow (as aim bends it) is
  // weighed by how far it is from the bend at rest and how far past the wrist's reach (kept a little inside its ends, RCH_IN); then the
  // elbow's height, the turn and the elbow moved from the last frame's, the open sleeve in view. Leaves _wj, _S, _cE, _D (the forearm's
  // way, in g's space) and _pv.fx (how far the hilt is out of the reach of any bend: FIX_IN past it is left as the motion has it).
  // Every turn is weighed with the wrist where that turn puts it: the turn is not carried from frame to frame as an iteration (it was:
  // where turning the hand moved the wrist so that the forearm's way swung on further than the turn, each frame overshot the last, and
  // a hilt held out of reach - the run's tilted blade - shook between two turns at the frame rate)
  // The hand may take the hilt turned any way round it (a sword held across, on guard, is gripped from below), but a wrist bent far
  // from its rest costs more than a turn of the hand (bent to its end, on guard, it looked broken). What the wrist cannot reach is
  // answered by turning the hilt, the hand on it, the least that brings the forearm into the wrist's reach (FIX_IN short of it is
  // left); and the elbow is kept out of the view (the upper arm, drawn to it, covered the screen after a heavy blow).
  const _hv = new V3(), _hc = new V3(), RCH_IN = 0.08, PHI_MAX = Math.PI, FIX_IN = 0.06;
  // (_pv.fx, _pv.past: kept on an object, not in a let of the module - a number written there is boxed anew at every write)
  const _pv = { fx: 0.5, past: 0.5 };
  // (into _rw.iv)
  function inView(p, k) {
    _rw.iv = 0; if (!_cv.ok || p.z > -0.02) return;
    const m = Math.max(Math.abs(p.x) / (-p.z * _cv.tx), Math.abs(p.y) / (-p.z * _cv.ty));
    if (m < 1.15) _rw.iv = k * (1.15 - m);
  }
  // (the weighing in two parts: what a turn phi gives, the same wherever round its circle the elbow lies (rowAt), then the elbow's
  // place th (costAt) - the spread weighs a whole row of places on one turn's part. Round the circle the elbow is C0 + N1 cos th +
  // N2 sin th, and the forearm's way in the closed hand's frame B0 + B1 cos th + B2 sin th, made a unit: the turn, the mirror and
  // the hand's own turn are each the same linear map on every part)
  // (the numbers go between these on the fields of _rw and _wk, not as arguments or as what a function gives back: a number handed
  // across a call that is not folded into its caller is boxed anew, and these run some hundreds of times a frame)
  const _rw = { cp: 0.5, c: 0.5, s: 0.5, phi: 0.5, th: 0.5, ct: 0.5, st: 0.5, v: 0.5, sn: 0.5, iv: 0.5 };
  const _C0 = new V3(), _N1 = new V3(), _N2 = new V3(), _B0 = new V3(), _B1 = new V3(), _B2 = new V3(), _gi3 = new THREE.Matrix3();
  function toHand(out, h) {
    const c = _rw.c, s = _rw.s;
    out.applyMatrix3(_gi3); const x = out.x * c - out.z * s, z = out.x * s + out.z * c;
    out.x = h.right ? x : -x; out.z = z; out.applyQuaternion(h.hqi);
  }
  function rowAt(h, g) {
    const phi = _rw.phi, c = Math.cos(phi), s = Math.sin(phi); _rw.c = c; _rw.s = s;
    _wj.set(_rp.x * c + _rp.z * s, _rp.y, -_rp.x * s + _rp.z * c); _S.copy(_wj).applyMatrix4(g.matrixWorld);
    let d = h.sh.distanceTo(_S); _ax.subVectors(h.sh, _S).divideScalar(d || 1);
    const reach = d >= UPPER + FORE - 0.002; d = Math.max(d, 0.05);
    const a = reach ? FORE : (FORE * FORE - UPPER * UPPER + d * d) / (2 * d), r = reach ? 0 : Math.sqrt(Math.max(0, FORE * FORE - a * a));
    _n1.set(h.right ? 0.55 : -0.55, -1, 0.15); _n1.addScaledVector(_ax, -_n1.dot(_ax)).normalize(); _n2.crossVectors(_ax, _n1);
    _C0.copy(_S).addScaledVector(_ax, a); _N1.copy(_n1).multiplyScalar(r); _N2.copy(_n2).multiplyScalar(r);
    toHand(_B0.copy(_ax).multiplyScalar(a), h); toHand(_B1.copy(_N1), h); toHand(_B2.copy(_N2), h);
    let dp = 0; if (h.ps) { dp = phi - h.phi; dp -= Math.round(dp / TAU) * TAU; }
    _rw.cp = 0.3 * (1 - c) + 0.1 * dp * dp;
  }
  // one weighing at (_rw.phi, _rw.th), into _rw.v
  function poseCost(h, g, co) { rowAt(h, g); const th = _rw.th; _rw.ct = Math.cos(th); _rw.st = Math.sin(th); costAt(h, co); }
  function costAt(h, co) {
    const th = _rw.th, ct = _rw.ct, st = _rw.st;
    _cE.copy(_C0).addScaledVector(_N1, ct).addScaledVector(_N2, st);
    // (the forearm's way in the hand's space: turned back by phi, mirrored for the left hand, into the frame of the closed hand)
    _hv.copy(_B0).addScaledVector(_B1, ct).addScaledVector(_B2, st).normalize();
    const fl = Math.atan2(-_hv.y, Math.max(0.05, _hv.z)), dv = Math.asin(U.clamp(_hv.x, -1, 1)), L = h.lim, w0 = h.w0;
    // (the way the wrist can give nearest the one asked for - hand.js B[0]: (sin dev, -cos dev sin flex, cos dev cos flex) - and the
    // angle it falls short by)
    const cF = U.clamp(fl, L[0], L[1]), cD = U.clamp(dv, L[2], L[3]), cc = Math.cos(cD);
    _hc.set(Math.sin(cD), -cc * Math.sin(cF), cc * Math.cos(cF));
    const past = Math.acos(U.clamp(_hc.dot(_hv), -1, 1)); _pv.past = past; _pv.fx = co ? Math.max(0, past - FIX_IN) : 0;
    let dt = 0;
    if (h.ps) { dt = th - h.th; dt -= Math.round(dt / TAU) * TAU; }
    _rw.v = 0.35 * ((cF - w0[0]) * (cF - w0[0]) + (cD - w0[1]) * (cD - w0[1])) + 3 * past * past
      + 1.1 * (1 - ct) + _rw.cp + 0.3 * dt * dt;
    seen(_S, _cE); inView(_cE, 2); _rw.v += _rw.sn + _rw.iv;
  }
  // the least-cost pose (bestPose): leaves the pose's values as poseCost does, the result in _pt
  const _pt = { phi: 0.5, th: 0.5, c: 0.5 }, _wk = { phi: 0.5, th: 0.5, c: 0.5, sp: 0.5, st: 0.5, lo: 0.5 };
  // (the eight ways round, the diagonals too: the bottom is often a long valley across both - turning the hand and moving the elbow
  // trade against each other - and a walk along the axes alone stops anywhere along it, a little elsewhere each frame)
  // (walked down to 1e-5 rad: stopped at 3e-4, on a lattice laid from wherever the walk began, the answer stepped between neighbouring
  // points from frame to frame, and a still hand trembled sideways by a few hundredths of a millimetre, every frame)
  // (from _wk's phi, th and c (the cost there), its steps sp, st down to lo; the bottom back in _wk)
  function walk(h, g, co) {
    let bp = _wk.phi, bt = _wk.th, best = _wk.c, sp = _wk.sp, st = _wk.st;
    const end = _wk.lo;
    for (let it = 0; it < 140 && sp > end; it++) {
      let moved = false;
      for (let j = 0; j < 8; j++) {
        const dj = j < 4 ? j : j + 1, phi = bp + ((dj % 3) - 1) * sp, th = bt + (((dj / 3) | 0) - 1) * st;
        _rw.phi = phi; _rw.th = th; poseCost(h, g, co); const v = _rw.v;
        if (v < best - 1e-12) { best = v; bp = phi; bt = th; moved = true; }
      }
      if (!moved) { sp *= 0.5; st *= 0.5; }
    }
    _wk.phi = bp; _wk.th = bt; _wk.c = best;
  }
  // Walked down from where the hand was (p0, t0); where full is given, the whole spread of turns by the elbow's circle is looked over
  // too, its lowest walked down, and taken only where clearly lower: a hand at rest stays where it was, and a far better pose is still
  // taken. (Each weighing on its own, with the walks to their ends, it cost 1300 weighings and 0.8 ms a frame: 2026-11-30)
  // (near a smooth bottom, Newton's steps on the cost's slope and curve, read from five weighings round the point: three or four steps
  // reach the bottom to well under 1e-5 rad, with no lattice to step between, in a fifth of the walk's weighings. Where the curve is
  // not a bowl - a wrist at its end, a kink of the cost - or a step does not go down, the walk takes over: 0 back)
  const NW_E = 1e-3, GCT = new Float64Array(16), GST = new Float64Array(16);
  for (let k = 0; k < 16; k++) { GCT[k] = Math.cos(k * TAU / 16); GST[k] = Math.sin(k * TAU / 16); }
  // (from _wk's phi, th and c; the bottom back in _wk)
  function newton(h, g, co) {
    let bp = _wk.phi, bt = _wk.th, best = _wk.c;
    for (let it = 0; it < 12; it++) {
      // (the three on bp share one turn's part)
      _rw.phi = bp; rowAt(h, g);
      _rw.th = bt + NW_E; _rw.ct = Math.cos(_rw.th); _rw.st = Math.sin(_rw.th); costAt(h, co); const fpy = _rw.v;
      _rw.th = bt - NW_E; _rw.ct = Math.cos(_rw.th); _rw.st = Math.sin(_rw.th); costAt(h, co); const fmy = _rw.v;
      _rw.phi = bp - NW_E; _rw.th = bt; poseCost(h, g, co); const fmx = _rw.v;
      _rw.phi = bp + NW_E; rowAt(h, g); costAt(h, co); const fpx = _rw.v;
      _rw.th = bt + NW_E; _rw.ct = Math.cos(_rw.th); _rw.st = Math.sin(_rw.th); costAt(h, co); const fxy = _rw.v;
      const gx = (fpx - fmx) / (2 * NW_E), gy = (fpy - fmy) / (2 * NW_E), e2 = NW_E * NW_E;
      const hxx = (fpx - 2 * best + fmx) / e2, hyy = (fpy - 2 * best + fmy) / e2, hxy = (fxy - fpx - fpy + best) / e2;
      const det = hxx * hyy - hxy * hxy; if (!(hxx > 0) || !(det > 0)) return 0;
      let dx = -(hyy * gx - hxy * gy) / det, dy = -(hxx * gy - hxy * gx) / det;
      const l = Math.sqrt(dx * dx + dy * dy); if (l > 0.05) { dx *= 0.05 / l; dy *= 0.05 / l; }
      // (on to a step under 1e-7: stopped at 1e-4, where it stopped differed a little from frame to frame, and a hand at the end of its
      // stride shook sideways by thousandths of a millimetre. A longer step must go down)
      _rw.phi = bp + dx; _rw.th = bt + dy; poseCost(h, g, co); const v = _rw.v;
      if (l < 1e-7) { if (v <= best + 1e-12) { bp += dx; bt += dy; best = v; } break; }
      if (!(v <= best)) return 0;
      bp += dx; bt += dy; best = v;
    }
    _wk.phi = bp; _wk.th = bt; _wk.c = best; return 1;
  }
  // (from _pt's phi and th; the answer back in _pt)
  function bestPose(h, g, co, full) {
    const NP = 16, NT = 16, p0 = _pt.phi, t0 = _pt.th;
    _rw.phi = p0; _rw.th = t0; poseCost(h, g, co); _wk.phi = p0; _wk.th = t0; _wk.c = _rw.v;
    // (a newton that gives up leaves _wk as it found it)
    if (!newton(h, g, co)) { _wk.sp = 0.02; _wk.st = 0.02; _wk.lo = 1e-5; walk(h, g, co); }
    let bp = _wk.phi, bt = _wk.th, best = _wk.c;
    // (full 2: the spread only where the bottom near the hand has risen since the last frame's - the motion has moved on, and a far
    // better pose may have opened)
    if (full === 1 || (full === 2 && best > h.lc + 0.02)) {
      let gp = 0, gt = 0, gb = Infinity;
      for (let i = 0; i < NP; i++) {
        _rw.phi = -PHI_MAX + (i + 0.5) * 2 * PHI_MAX / NP; rowAt(h, g);
        for (let k = 0; k < NT; k++) {
          _rw.th = k * TAU / NT; _rw.ct = GCT[k]; _rw.st = GST[k]; costAt(h, co);
          if (_rw.v < gb) { gb = _rw.v; gp = _rw.phi; gt = _rw.th; }
        }
      }
      // (walked down coarsely, then Newton's steps - or the walk on to its end - from there)
      _wk.phi = gp; _wk.th = gt; _wk.c = gb; _wk.sp = PHI_MAX / (NP - 1); _wk.st = TAU / NT / 2; _wk.lo = 0.03; walk(h, g, co);
      if (!newton(h, g, co)) { _wk.sp = 0.03; _wk.st = 0.03; _wk.lo = 1e-5; walk(h, g, co); }
      if (_wk.c < best - 1e-4) { bp = _wk.phi; bt = _wk.th; best = _wk.c; }
    }
    _rw.phi = bp; _rw.th = bt; poseCost(h, g, co); _pt.phi = bp; _pt.th = bt - Math.round(bt / TAU) * TAU; _pt.c = best;
  }
  const _ha = new V3(), _hq2 = new THREE.Quaternion(), _hy = new THREE.Quaternion();
  function rollTo(g, h, co) {
    if (!h.hqi) {
      const L = G.GFX.Hand.LIM.wrist, mF = (L[0][1] - L[0][0]) * RCH_IN, mD = (L[1][1] - L[1][0]) * RCH_IN;
      h.hqi = h.hq.quaternion.clone().invert(); h.lim = [L[0][0] + mF, L[0][1] - mF, L[1][0] + mD, L[1][1] - mD]; h.w0 = G.GFX.Hand.GRIP.fist.w;
    }
    _rp.copy(h.hq.position); if (!h.right) _rp.x = -_rp.x; viewAt();
    // (looked for from the last frame's answer (tp, tt), not from the eased pose: a far better pose the spread found is kept to on the
    // frames between, while the hand eases over to it)
    let phi = h.ps ? h.tp : 0, bestT = h.ps ? h.tt : 0, fixA = 0;
    if (!h.E) h.E = new V3();
    for (let pass = 0; pass < 2; pass++) {
      g.updateWorldMatrix(true, false); _gi.copy(g.matrixWorld).invert(); _gi3.setFromMatrix4(_gi);
      // (the second look, after the hilt is turned into reach, starts from the first's answer, near it: no spread)
      // (the spread on every other frame, and on any frame where the bottom near the hand has risen: rollTo cost 0.3 ms a frame with it
      // every frame)
      _pt.phi = phi; _pt.th = bestT;
      if (pass === 0) { h.gk ^= 1; bestPose(h, g, co, !h.ps || h.gk ? 1 : 2); h.lc = _pt.c; } else bestPose(h, g, co, 0);
      phi = _pt.phi; bestT = _pt.th; fixA = _pv.fx;
      // (the hilt turned into the hand's reach, with what is in it: in the hand's frame, the turn that takes the way the wrist can
      // give onto the way asked for; then into the frame of g's parent - the hand's frame there is turned phi about y, mirrored in x
      // for the left hand, and the closed hand's own turn - and eased from the last frame's where it would jump far)
      if (pass === 1 || !co) break;
      _ha.crossVectors(_hc, _hv); if (_ha.lengthSq() < 1e-10) fixA = 0;
      if (fixA) {
        _fq.setFromAxisAngle(_ha.normalize(), Math.min(1, fixA));
        _fq.premultiply(h.hq.quaternion).multiply(h.hqi);
        if (!h.right) { _fq.y = -_fq.y; _fq.z = -_fq.z; }
        _hy.setFromAxisAngle(_uy, phi); _fq.premultiply(_hy).multiply(_hq2.copy(_hy).invert());
      } else _fq.identity();
      if (!h.fq) h.fq = new THREE.Quaternion();
      if (h.fq.angleTo(_fq) > 0.5) h.fq.slerp(_fq, 0.5); else h.fq.copy(_fq);   // (a lag here would swing the blade against the blow)
      h.fx = 2 * Math.acos(Math.min(1, Math.abs(h.fq.w)));
      if (h.fx < 0.005) break;
      const p = g.parent;
      _fr.copy(p.quaternion).multiply(h.fq).multiply(_fi.copy(p.quaternion).invert());
      p.quaternion.multiply(h.fq); for (let i = 0; i < co.length; i++) if (co[i]) co[i].quaternion.premultiply(_fr);
    }
    // (the turn and the elbow follow what was found over about 1/30 s of the game's time, the same at any frame rate: where the wrist
    // is bent to its end the best turn is only loosely held, and taken bare each frame it trembled by a degree or so)
    // (the turn and the elbow's place round its circle eased, not the elbow's point: a point left behind while the wrist swept on in a
    // blow bent the wrist away from the forearm)
    const now = G.game ? G.game.time : 0, fdt = h.ps ? now - h.lt : -1; h.lt = now;
    h.tp = phi - Math.round(phi / TAU) * TAU; h.tt = bestT;
    if (!h.ps || fdt < 0 || fdt > 0.25) { h.phi = phi; h.th = bestT; h.ps = 1; }
    else {
      const k = 1 - Math.exp(-fdt / 0.03);
      let d = bestT - h.th; d -= Math.round(d / TAU) * TAU; h.th += d * k;
      d = phi - h.phi; d -= Math.round(d / TAU) * TAU; h.phi += d * (1 - Math.exp(-fdt / (h.slow || 0.05)));   // (slow: gunlook.js)
    }
    h.th -= Math.round(h.th / TAU) * TAU; h.phi -= Math.round(h.phi / TAU) * TAU;
    _rw.phi = h.phi; _rw.th = h.th; poseCost(h, g, co); h.E.copy(_cE);
    h.mr.rotation.y = h.phi;
  }
  // (co: what the hand holds, to be turned with it where the hilt has to be brought into the hand's reach: rollTo)
  function aim(g, co) {
    const h = g && g.userData.hold; if (!h || !g.parent) return;
    const LIM = G.GFX.Hand.LIM.wrist;
    if (h.roll) rollTo(g, h, co);
    h.hq.updateWorldMatrix(true, false);
    _wj.setFromMatrixPosition(h.hq.matrixWorld);
    if (h.roll && h.E) _E.copy(h.E); else elbowAt(_wj, h.sh, h.right, _E);
    _D.subVectors(_E, _wj); _mi.copy(h.hq.matrixWorld).invert(); _D.transformDirection(_mi);
    // (the forearm's way in the hand's space is (sin dev, -cos dev sin flex, cos dev cos flex): hand.js B[0])
    const wf = U.clamp(Math.atan2(-_D.y, Math.max(0.05, _D.z)), LIM[0][0], LIM[0][1]), wd = U.clamp(Math.asin(U.clamp(_D.x, -1, 1)), LIM[1][0], LIM[1][1]);
    // (a turning hand's bend moves at most 18 rad a second (0.3 a frame at 60): where the forearm runs nearly across the hand, out of
    // the wrist's reach, the bend it asks for flips from one end to the other in a frame, and the hand snapped over by 100 degrees)
    // (measured from the last frame's bend, by the game's time: a hand aimed twice in a frame moves no further)
    if (h.roll) {
      const now = G.game ? G.game.time : 0;
      if (!h.wp) { h.wp = [h.w[0], h.w[1]]; h.wdt = -1; h.wt = now; }
      else if (h.wt !== now) { h.wp[0] = h.w[0]; h.wp[1] = h.w[1]; h.wdt = now - h.wt; h.wt = now; }
      if (h.wdt > 0 && h.wdt <= 0.25) { const m = 18 * h.wdt; h.w[0] = h.wp[0] + U.clamp(wf - h.wp[0], -m, m); h.w[1] = h.wp[1] + U.clamp(wd - h.wp[1], -m, m); }
      else { h.w[0] = wf; h.w[1] = wd; }
    } else { h.w[0] = wf; h.w[1] = wd; }
    h.oh.pose(h.f, h.t, h.w); placeSleeve(h); placeUpper(g, h);
  }
  IA.aim = aim;
  // every holding hand of a use, bent to its elbow (IA.update: after this frame's motion is set). The hands of others (grenhold.js,
  // melee.js) are bent by their own (IA.aim, once their motion is set)
  function aimAll() { for (const g of live) { let o = g; while (o && o !== root) o = o.parent; if (o) aim(g); else live.delete(g); } }
  function hand(p, right, fit, opt) {
    if (G.GFX && G.GFX.openHand && G.GFX.Hand && G.GFX.Hand.GRIP && G.GFX.Hand.placement) return holdHand(p, right, fit, opt);
    const g = new THREE.Group(); p.add(g);
    // (a gloved hand closed round what it holds - jointed fingers, the panel sewn on its back, the strap at its wrist: gfx.js. Then the
    // sleeve back from its cuff, a bracer over it)
    const hs = G.GFX && G.GFX.hand ? G.GFX.hand(right, true) : null, W = G.weapons.mats;
    if (hs) g.add(new THREE.Mesh(hs.hand, M.glove), new THREE.Mesh(hs.pad, W.gloveDk || W.poly || M.gun));
    else { box(g, M.glove, 0.05, 0.075, 0.075); box(g, M.glove, 0.055, 0.035, 0.06, right ? -0.022 : 0.022, 0, -0.01); }
    g.userData.arm = sleeveOn(g, right);
    if (hs) g.add(new THREE.Mesh(hs.strap, W.gloveDk || M.sleeve));
    return g;
  }
  // a hand alone (its sleeve is laid by the caller)
  function bareHand(p, right) {
    const g = new THREE.Group(); p.add(g);
    const hs = G.GFX && G.GFX.hand ? G.GFX.hand(right, true) : null;
    if (hs) { const W = G.weapons.mats; g.add(new THREE.Mesh(hs.hand, M.glove), new THREE.Mesh(hs.pad, W.gloveDk || W.poly || M.gun), new THREE.Mesh(hs.strap, W.gloveDk || M.sleeve)); }
    else box(g, M.glove, 0.05, 0.075, 0.075);
    return g;
  }
  // a sleeve that runs from the cuff of hand h to its elbow, E from the cuff (in root's space), stretched to reach it
  const _w = new V3(), _d = new V3();
  function sleeveTo(sl, h, E) {
    h.updateWorldMatrix(true, false); _w.copy(WR).applyMatrix4(h.matrixWorld);
    sl.position.copy(_w); _d.copy(E); const len = _d.length();
    sl.quaternion.setFromUnitVectors(ZV, _d.normalize()); sl.scale.set(1, 1, Math.max(0.3, len / 0.3));
  }
  // set group F from its wrist w to its elbow e (its +z), the back of it towards up
  function place(F, w, e, up) {
    const z = new V3().subVectors(e, w).normalize(), x = new V3().crossVectors(up, z).normalize(), y = new V3().crossVectors(z, x);
    F.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); F.position.copy(w); F.userData.base = w.clone();
  }
  // the other forearm, bare and held out to be seen to (gfx.js forearm: the wrist at the origin, along +z to the elbow), the left fist on
  // its wrist turned by twist about the arm; set from its wrist w to its elbow e in the viewmodel's space
  function foreArm(p, w, e, up, twist) {
    const F = new THREE.Group(); p.add(F);
    if (!putG(F, 'forearm')) cyl(F, M.sleeve, 0.04, 0.34, 0, 0, 0.17, HX, 0, 0);
    const h = bareHand(F, false), R = wrOf(), GH = G.GFX && G.GFX.Hand;
    // (the left fist's cuff - the right one's in a mirror - onto the bare wrist: the way its forearm runs back along the arm (+z), the
    // back of the hand up (+y) turned by twist about the arm, its wrist joint at the arm's wrist (the origin), the arm's skin inside the cuff)
    const at = new V3(-R.at.x, R.at.y, R.at.z), dir = new V3(-R.dir.x, R.dir.y, R.dir.z), bk = new V3(-R.back.x, R.back.y, R.back.z);
    bk.addScaledVector(dir, -bk.dot(dir)).normalize();
    h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(bk, dir), bk, dir)).invert().premultiply(new QT().setFromAxisAngle(ZV, twist || 0));
    const wj = GH && GH.placement && GH.GRIP ? GH.placement(GH.GRIP.fist).t : at.clone().addScaledVector(dir, -0.063); wj.x = -Math.abs(wj.x);
    h.position.copy(at).applyQuaternion(h.quaternion).negate().add(new V3(0, 0, at.clone().sub(wj).dot(dir)));
    F.userData.hand = h;
    place(F, w, e, up);
    return F;
  }

  // ------------------------------------------------ item models (vm space, ~ real size)
  function buildItem(kind, id) {
    mats();
    const g = new THREE.Group();
    if (kind === 'throw') {
      const gid = id || 'g_frag';
      if (G.GrenFX && G.ITEM_BY_ID[gid]) g.add(G.GrenFX.build(gid, 0.42)); // the same model as the one that flies
      else if (gid === 'g_dyna') { for (let i = 0; i < 3; i++) cyl(g, M.red, 0.016, 0.14, (i - 1) * 0.034, 0); }
      else { sph(g, M.gun, 0.035, 0.045, 0.035); cyl(g, M.steel, 0.012, 0.03, 0, 0.045); box(g, M.steel, 0.006, 0.05, 0.012, 0.02, 0.03, 0, 0, 0, -0.3); }
    } else if (kind === 'drink') {
      const vs = (G.GFX && G.GFX.VESSEL && G.GFX.VESSEL[id]) || 'phial', tg = putG(g, vs, id);
      if (tg) { g.userData.liq = tg.liq || null; g.userData.cork = (tg['m:cork'] || []).concat(tg['m:wax'] || [], tg.cap ? [tg.cap] : []); }
      // the flask: filled to the draughts left in it (a share for each it holds); the three swallows of a draught take one share down
      if (id === 'flask' && g.userData.liq && G.Flask) { const mx = Math.max(1, G.Flask.max()), n = Math.max(0, Math.min(mx, G.Flask.count())), lq = g.userData.liq; lq.userData.base = n / mx; lq.scale.y = Math.max(0.001, lq.userData.base); lq.visible = n > 0; g.userData.gulp = n > 0 ? 1 / (3 * n) : 0; }
      // (a draught with no shape in gfx.js: a plain bottle)
      else if (!tg) { const lm = liqMat(id); cyl(g, M.glass, 0.028, 0.11); g.userData.liq = cyl(g, lm, 0.024, 0.08, 0, -0.012); g.userData.liq.userData.base = 0.08; cyl(g, M.glass, 0.012, 0.04, 0, 0.07); cyl(g, M.cork, 0.013, 0.018, 0, 0.095); }
    } else if (kind === 'inject') {
      // the kit's syrette, held in the fist, the needle out past the thumb (the shape is drawn needle down: turned over; short, it stands
      // well out of the fist)
      const s = new THREE.Group(), sy = 0.042; g.add(s); s.rotation.x = Math.PI; s.position.y = sy; g.userData.tip = sy + 0.0544;
      const tg = putG(s, 'syrette'); if (tg) g.userData.squeeze = tg.squeeze;
    } else if (kind === 'eat') {
      const FG = G.GFX && G.GFX.foeGeo;
      if (id === 'h_troll') { if (!putG(g, 'heart')) { sph(g, M.heart, 0.05, 0.06, 0.045); cyl(g, M.heart, 0.012, 0.04, 0.015, 0.05); } }
      else if (id === 'u_berserk') {
        if (FG && FG('cap')) { const c = new THREE.Mesh(FG('cap'), M.shroom); c.scale.set(0.05, 0.045, 0.05); c.position.y = 0.035; g.add(c); const st = new THREE.Mesh(FG('stem'), M.stem); st.scale.set(0.014, 0.055, 0.014); st.position.y = -0.008; g.add(st); g.userData.cap = c; }
        else { const c = sph(g, M.shroom, 0.05, 0.03, 0.05, 0, 0.03); cyl(g, M.stem, 0.016, 0.05, 0, -0.005); g.userData.cap = c; }
      }
      else if (!putG(g, 'herb')) { for (let i = 0; i < 5; i++) { const lf = new THREE.Mesh(PGg().plane, M.green); lf.scale.set(0.03, 0.08, 1); lf.position.set(U.rand(-0.015, 0.015), 0.03, 0); lf.rotation.set(0, i, U.rand(-0.6, 0.6)); g.add(lf); } }
    } else if (kind === 'oil') {
      if (!putG(g, 'oilcan')) { cyl(g, M.tin, 0.026, 0.07); cyl(g, M.tin, 0.004, 0.06, 0, 0.06); }
    } else if (kind === 'plate') {
      if (!putG(g, 'plate')) { box(g, M.plate, 0.14, 0.16, 0.012); box(g, M.steel, 0.15, 0.015, 0.014, 0, 0.07); }
    } else {
      // gadgets (shaped in gfx.js: a map, a scroll, a feather, an hourglass, a case of cartridges, a lantern, a whetstone; a coin)
      if (id === 'u_lucky') { const cg = G.GFX && G.GFX.wareGeo ? G.GFX.wareGeo('coin') : null; if (cg) { const c = new THREE.Mesh(cg[0].g, M.gold); c.scale.setScalar(0.3); g.add(c); } else cyl(g, M.gold, 0.025, 0.006, 0, 0, 0, HX); }
      else if (!putG(g, { u_map: 1, u_wind: 1, u_feather: 1, u_sand: 1, u_ammo: 1, u_lantern: 1, u_whet: 1 }[id] ? id : 'device')) { box(g, M.gun, 0.08, 0.06, 0.06); box(g, M.brass, 0.03, 0.02, 0.065, 0, 0.02); }
      if (id === 'u_lantern') sph(g, new THREE.MeshBasicMaterial({ color: 0xc8e4ff }), 0.014, 0.022, 0.014);
      const gl = sph(g, M.glow, 0.001, 0.001, 0.001); g.userData.flash = gl;
    }
    g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    return g;
  }

  // ------------------------------------------------ playback
  IA.busy = () => !!cur;
  // what is still left of the current motion: [seconds until the effect lands (0 once applied), seconds until the motion ends]
  IA.left = (id) => (cur && (!id || cur.id === id) ? [cur.applied ? 0 : Math.max(0, cur.apply * cur.dur - cur.t), Math.max(0, cur.dur - cur.t)] : null);
  IA.build = (kind, id) => { mats(); return buildItem(kind, id); };
  // the materials the things of a use are made of, by name (js/groundlook.js: the same things on the ground)
  IA.mats = () => mats();
  // a hand closed on a thing (fit: IA.fitAround), its forearm in its sleeve; one of hand.js's is bent to its elbow by IA.aim
  IA.hand = (p, right, fit, opt) => { mats(); return hand(p, right, fit, opt); };
  // the holding hands in o, which is out of the view for good: given back to hand.js for the next to take
  IA.release = function (o) {
    const L = []; if (o) o.traverse((g) => { if (g.userData.hold) L.push(g); });
    for (const g of L) { const h = g.userData.hold; g.userData.hold = null; live.delete(g); for (const m of h.hq.children.slice()) h.hq.remove(m); G.GFX.giveHand(h.oh); }
  };
  // one of gfx.js's item shapes, made of these materials (to show a thing as it lies, apart from its use)
  IA.shape = (name, id) => { mats(); const g = new THREE.Group(); putG(g, name, id); return g; };
  // an item as it is shown in the world - on a shop's stand, lying on the ground - rather than in the hand: its own shape (the tools
  // have shapes of their own here), grown from its true size by k (between min and max across) or fitted to fit across, its
  // middle at the origin; lie: laid down on its side if it stands taller than it is wide, its foot at y = 0. null for what has none
  // (the kit, js/flask.js G.Medkit, is no item of the list: it lies on the ground as its pouch, the one hung from the fist when it is used)
  const SHOWN = { u_repair: 'toolRoll', u_chisel: 'whetstone', u_toolbox: 'toolbox', h_medkit: 'kit', u_gunoil: 'gunoil' };
  IA.display = function (id, o) {
    mats(); o = o || {};
    const it = G.ITEM_BY_ID[id]; if (!it && !SHOWN[id]) return null;
    let m = null;
    try {
      if (it && it.cat === 'grenade') m = G.GrenFX ? G.GrenFX.build(id, 0.42) : null;
      else if (SHOWN[id]) { m = new THREE.Group(); if (!putG(m, SHOWN[id], id)) m = null; }
      else { const k = LOOK[id] || IA.kindOf(id); if (k !== 'device') m = buildItem(k, id); }
    } catch (e) { m = null; }
    if (!m) return null;
    const wrap = new THREE.Group(), inner = new THREE.Group(); wrap.add(inner); inner.add(m);
    const box = new THREE.Box3().setFromObject(m), sz = box.getSize(new V3()), L = Math.max(sz.x, sz.y, sz.z) || 0.1;
    m.position.sub(box.getCenter(new V3()));
    const s = o.fit ? o.fit / L : Math.min(o.max || 9, Math.max(o.min || 0, L * (o.k || 1))) / L; inner.scale.setScalar(s);
    if (o.lie) {
      if (sz.y > Math.max(sz.x, sz.z) * 1.15) inner.rotation.z = Math.PI / 2;
      inner.rotation.y = o.yaw || 0; wrap.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(inner); inner.position.y -= b2.min.y;
    }
    wrap.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.frustumCulled = true; } });
    return wrap;
  };
  // every item's model once, and the arms they are used with (warmup.js: their shapes and surfaces made behind the loading screen)
  IA.warm = function (p) {
    mats();
    for (const it of G.ITEMS || []) { try { p.add(buildItem(it.cat === 'grenade' ? 'throw' : LOOK[it.id] || IA.kindOf(it.id), it.id)); } catch (e) { /* made when used */ } }
    { const g = new THREE.Group(); p.add(g); putG(g, 'rag'); }
    try { p.add(buildItem('drink', 'flask')); } catch (e) { /* made when used */ }
    try { p.add(buildItem('inject', 'h_medkit')); const F = foreArm(p, new V3(0, 0, -1), new V3(0, 0, -0.7), new V3(0, 1, 0), 0); putG(F.userData.hand, 'kit'); } catch (e) { /* made when used */ }   // (the kit's syrette, the kit on its arm)
    try { if (G.GFX && G.GFX.openHand && G.GFX.sleeve) p.add(tendPair().g, mendPair().g); } catch (e) { /* made when used */ }   // (the two hands of IA.tend, of a beacon's mend)
    // (a turning hand's grip (rollTo) worked through in many ways once: its code compiled here, not on the first frame a melee weapon
    // is held, which took 3 ms more)
    try {
      // (in a holder of its own, with a stand-in for what it holds: the hilt's turn into reach turns the holder and that, as a blade's)
      const k = new THREE.Group(), c = new THREE.Group(); p.add(k); k.add(c);
      const g = hand(k, true, null, { roll: true }), co = [c];
      if (g.userData.hold) for (let i = 0; i < 240; i++) { k.rotation.set(Math.sin(i * 0.7) * 1.2, i * 0.37, Math.cos(i * 0.9) * 0.8); k.position.set(0.2, -0.2, -0.4); k.updateMatrixWorld(true); aim(g, co); }
      p.remove(k); IA.release(k);
    } catch (e) { /* compiled when used */ }
  };
  // the shapes of the kit's flap (Wk wide, Dk deep), made once
  let FLG = null;
  function flapGeo(Wk, Dk) {
    if (FLG) return FLG;
    const RB = G.GFX && G.GFX.makeRbox, slab = (w, h, d, r) => (RB ? RB(w, h, d, r, 1) : new THREE.BoxGeometry(w, h, d));
    return (FLG = { top: slab(Wk * 0.98, 0.0032, Dk + 0.006, 0.0014), drop: slab(Wk * 0.96, 0.026, 0.0032, 0.0014), edge: slab(Wk * 0.97, 0.0024, 0.0036, 0.001), stud: new THREE.CylinderGeometry(0.0042, 0.0046, 0.003, 12).rotateX(HX) });
  }
  // the dose: the left forearm held out (the kit hanging by its strap from the fist, for the kit's syrette), the right hand brings the
  // needle in from above and puts it in the top of the forearm (see jabAt)
  function playInject(c) {
    // (held low enough that the other arm, coming over it, passes under the middle of the view; the kit's arm higher, so that the kit
    // hanging from its fist is seen over the HUD's rows at the foot of the screen)
    const ku = c.id === 'h_medkit' ? 0.08 : 0;
    const F = foreArm(root, new V3(-0.08, -0.165 + ku, -0.46), new V3(-0.33, -0.32 + ku, -0.2), new V3(-0.15, 1, 0.3), c.id === 'h_medkit' ? -1.2 : -0.4);
    if (c.id === 'h_medkit') {
      const pouch = new THREE.Group(); F.userData.hand.add(pouch); const tg = putG(pouch, 'kit') || {};
      // (it hangs straight down from the fist, its face to the eye; a little lower on its strap than gfx.js draws it, so that the
      // other hand has room at its mouth under the fist: the strap let out to match)
      F.updateMatrixWorld(true); const hq = new QT(); F.userData.hand.getWorldQuaternion(hq);
      const want = new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(0.94, 0, -0.34), new V3(0, 1, 0), new V3(0.34, 0, 0.94)));
      const hqi = hq.clone().invert(); pouch.quaternion.copy(hqi).multiply(want);
      const dk = 0.05; pouch.position.copy(new V3(0, -dk, 0).applyQuaternion(hqi));
      const strap = (tg['m:leather'] || [])[0]; if (strap) { const s = 1 + dk / 0.085; strap.scale.y = s; strap.position.y = -0.056 + 0.056 * s; }
      // its flap closed over its mouth to begin with (gfx.js draws it thrown back: that one is hidden): a panel over the top hinged at
      // its back edge, a drop down its face hinged at the front edge, a brass stud at the foot of the drop; what is in it hidden until
      // the flap is back
      const Wk = 0.1, Dk = 0.036, y0 = -0.05, cv = tg['m:canvas'] || [];
      if (cv[1]) cv[1].visible = false;
      const flap = new THREE.Group(); flap.position.set(0, y0 + 0.004, -Dk / 2 - 0.001); pouch.add(flap);
      const fg = flapGeo(Wk, Dk), top = new THREE.Mesh(fg.top, M.canvas); top.position.set(0, 0.0026, Dk / 2 + 0.003); flap.add(top);
      const hinge2 = new THREE.Group(); hinge2.position.set(0, 0.0026, Dk + 0.0056); flap.add(hinge2);
      const drop = new THREE.Mesh(fg.drop, M.canvas); drop.position.set(0, -0.012, 0.0004); hinge2.add(drop);
      const edge = new THREE.Mesh(fg.edge, M.canvasDk); edge.position.set(0, -0.0246, 0.0004); hinge2.add(edge);
      const stud = new THREE.Mesh(fg.stud, M.brassOld); stud.position.set(0, -0.0196, 0.0026); hinge2.add(stud);
      const tab = new THREE.Object3D(); tab.position.set(0, -0.022, 0.006); hinge2.add(tab);
      const inside = []; for (const k of ['linen', 'rollEnd', 'glassBrown', 'cork', 'steel', 'label', 'dark']) for (const o of tg['m:' + k] || []) inside.push(o);
      // (where the hand goes into it: the middle of its mouth, a little towards the eye)
      c.kit = { pouch, flap, hinge2, tab, inside, mouth: new V3(0.012, y0 + 0.004, 0.004) };
    }
    F.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = false; } });
    c.fore = F;
    // where the needle goes in: the top of the forearm, a third of the way to the elbow; it comes into it from the right, a little
    // from above (low: the fist that holds it stands well back from the skin, and the view's middle is kept clear)
    const z = 0.085, a = HX - 0.2, r = G.GFX && G.GFX.armR ? G.GFX.armR(z, a) : 0.03;
    c.j = { T: new V3(Math.cos(a) * r, Math.sin(a) * r, z), D: new V3(-0.88, -0.36, -0.3).normalize() };
  }
  // the drink: the other (right) hand comes to the vessel's cork, twists it and draws it, and goes with it (see drinkStep)
  function playDrink(c) {
    const ud = c.item.userData, cork = (ud.cork || []).filter((o) => o.isMesh);
    if (!cork.length) return;
    c.item.updateMatrixWorld(true); c.g.updateMatrixWorld(true);
    const bx = new THREE.Box3(); for (const o of cork) bx.expandByObject(o);
    const inv = new THREE.Matrix4().copy(c.g.matrixWorld).invert(), C = bx.getCenter(new V3()).applyMatrix4(inv);
    const rh = hand(c.g, true); if (!rh.userData.hold) rh.userData.arm.scale.z = 0.7; rh.visible = false;
    c.dr = { rh, cork, C, base: cork.map((o) => o.position.clone()), top: bx.max.clone().applyMatrix4(inv).y - C.y };
  }
  // the oil: the rag in a right hand of its own, and the weapon in your hands - its own shape, as worn as it is (weapons.js) - laid
  // across, its muzzle or its point to the left; long ones no longer than the view is wide
  function playOil(c) {
    const W = G.weapons, w = G.Dur && G.Dur.held();
    const r = new THREE.Group(), rag = new THREE.Group(); r.add(rag); if (!putG(rag, 'rag')) box(rag, M.linen, 0.07, 0.014, 0.05);
    rag.position.set(-0.004, -0.02, -0.012); r.userData.hand = hand(r, true, { r: 0.016 }); r.userData.hand.position.set(0.012, 0.012, 0.01); r.userData.hand.rotation.set(0.25, 0, 1.3);   // (palm down on it)
    const lay = new THREE.Group(); let m = null;
    try { m = w ? (w.def.kind === 'melee' || w === G.player.melee ? W.meleeDisplayModel(w.def) : W.displayModel(w.def, w.atts)) : null; } catch (e) { m = null; }
    if (m) {
      G.WearLook.dress(w, m, w === G.player.melee && m.children[0] ? m.children[0].children[0] : null); c.arm = m;
      // (stood in the display's own turn: taken back to straight, then its longest side along x)
      if (m.rotation.order === 'ZXY') m.rotation.set(0, 0, 0); else for (const q of m.children) for (const o of q.children) if (o.rotation.order === 'ZXY') o.rotation.set(0, 0, 0);
      const turn = new THREE.Group(); turn.add(m); let bx = new THREE.Box3().setFromObject(m), s = bx.getSize(new V3());
      if (s.z >= s.x && s.z >= s.y) turn.rotation.y = HX; else if (s.y > s.x) turn.rotation.z = HX;
      turn.updateMatrixWorld(true); bx = new THREE.Box3().setFromObject(turn); s = bx.getSize(new V3()); turn.position.sub(bx.getCenter(new V3()));
      lay.add(turn); lay.scale.setScalar(Math.min(1, 0.52 / Math.max(0.05, s.x))); c.half = s.x * 0.5 * lay.scale.x;
      c.top = Math.min(0.03, Math.min(s.y, s.z) * 0.5 * lay.scale.x); c.roll = s.y < s.z ? HX : 0;   // (its flat side up)
    } else { c.top = 0; c.half = 0.2; c.roll = 0; }
    root.add(r, lay); c.rag = r; c.lay = lay;
    // (the run of oil: a thread of it from the spout)
    c.run = cyl(root, M.oilRun, 0.0017, 1); c.run.visible = false;
    for (const g of [r, lay, c.run]) g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  }
  IA.play = function (kind, id, onApply, onDone) {
    if (cur || !G.weapons.vmRoot) return false;
    mats();
    if (!root) { root = new THREE.Group(); G.weapons.vmScene.add(root); }
    const vis = LOOK[id] || kind, plan = planOf(id, kind);
    const g = new THREE.Group(); root.add(g);
    const item = buildItem(vis, id); g.add(item);
    // (how much larger than its true size a thing is shown in the hand: a little, so that it reads; the hand of hand.js is a man's
    // hand at its true size, and a thing much larger than it would not fit in it. The hand of old was larger: so were they)
    const newHand = !!(G.GFX && G.GFX.openHand && G.GFX.Hand);
    const BS = newHand ? 1.1 : vis === 'throw' ? 1.3 : vis === 'inject' ? 1.35 : 1.5; item.scale.setScalar(BS); item.userData.bs = BS;
    const rightHanded = vis === 'throw' || vis === 'inject' || vis === 'device';
    if (vis === 'plate') item.position.y = 0.05 * BS;   // (held by its lower edge, not over its face)
    // (closed round what it holds, as thick as it is where the hand is: IA.fitAround)
    const hy = vis === 'inject' ? 0 : -0.04, h = hand(g, rightHanded, newHand && vis !== 'inject' ? fitAround(item, g, hy) : null);
    if (newHand) h.position.set(0, hy, 0); else h.position.set(rightHanded ? 0.005 : -0.005, -0.04, 0.02);
    if (vis === 'inject') { h.position.set(0, 0, 0); item.position.set(0, 0, 0); }
    if (h && !h.userData.hold && (vis === 'drink' || vis === 'eat')) h.userData.arm.scale.z = 0.4;
    const pl = PLAN[plan];
    cur = { kind, vis, plan, id, t: 0, dur: IA.durOf(id, kind), apply: pl.apply, A: pl.a, applied: false, onApply, onDone, g, item, hand: h, fore: null, rel: [] };
    if (vis === 'inject') playInject(cur);
    if (vis === 'drink') playDrink(cur);
    if (vis === 'oil') playOil(cur);
    if (plan === 'kit') item.visible = false;   // (the syrette is in the kit until it is taken out)
    // what is let go of on the way: [what, at, from when it falls, its speed then] (taken into the room where it was at that moment)
    if (plan === 'plate') cur.rel.push({ obj: item, k: pl.a.seat, fall: 9, v: new V3() });
    g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    // the sounds of the use, laid on the stages of its motion (audio.js useBegin; the old set of sounds keeps its two of old)
    cur.snd = G.sfx.useBegin ? G.sfx.useBegin(id, IA.stages(id)) : null;
    if (!cur.snd) {
      if (vis === 'drink') G.sfx.mech('click', 0, 0.6);
      if (vis === 'plate') G.sfx.mech('magOut', 0, 0.8);
    }
    return true;
  };
  const P = () => G.player;
  const L = (a, b, k) => a + (b - a) * k;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  // easings of a stretch of motion: in and out (a hand's own pace: it gathers speed and settles), out (sets off fast and settles:
  // a reach that arrives), in (gathers: a push, a jab), smoother in and out
  const EASE = { q: ease, o: (t) => 1 - Math.pow(1 - t, 3), i: (t) => t * t * t, s: (t) => t * t * t * (t * (t * 6 - 15) + 10), l: (t) => t };
  const seg = (k, a, b) => U.clamp((k - a) / Math.max(1e-4, b - a), 0, 1);
  function path(keys, k) {
    // keys: [[t, x, y, z, rx, ry, rz, easing to this key (EASE; q when left out)], ...]
    let i = 0; while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], u = EASE[b[7] || 'q'](U.clamp((k - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1));
    return [1, 2, 3, 4, 5, 6].map((j) => L(a[j], b[j], u));
  }
  // a hand never stands quite still: the slow drift of a held arm (breath, the weight of it), millimetres, set by the use's own clock
  const _life = new V3();
  const life = (c, a) => _life.set(Math.sin(c.t * 1.9 + 0.3) * a, Math.sin(c.t * 2.6 + 1.1) * a * 0.8 + Math.sin(c.t * 0.9) * a * 0.5, Math.sin(c.t * 1.4 + 2.2) * a * 0.5);
  // the vessel's, the food's and the plate's ways, by the stages of PLAN (the throw's as it was)
  function keysFor(plan) {
    const a = PLAN[plan] && PLAN[plan].a;
    if (plan === 'throw') return [[0, 0.2, -0.21, -0.3, 0, 0, 0], [0.3, 0.2, 0.03, -0.26, 0.9, 0, -0.2], [0.45, 0.04, 0.0, -0.6, -0.6, 0, 0.1], [1, 0.14, -0.36, -0.5, -0.8, 0, 0]];
    if (plan === 'drink') return [
      [0, -0.17, -0.4, -0.33, 0.55, 0.1, 0.25], [a.reach - 0.01, -0.095, -0.095, -0.36, 0.1, 0.35, -0.04, 'o'],   // (up from the belt, turned to the eye: over the HUD's rows)
      [a.raise, -0.088, -0.093, -0.355, 0.12, 0.42, -0.03, 's'],
      [a.gulp1 - 0.01, -0.03, -0.098, -0.215, 1.08, 0.12, -0.14, 'q'],   // (the lip at the mouth, below the eye: tipped)
      [a.gulp2 - 0.01, -0.03, -0.092, -0.212, 1.3, 0.12, -0.14, 's'], [a.gulp3 - 0.01, -0.03, -0.086, -0.209, 1.52, 0.12, -0.14, 's'],
      [a.lower - 0.005, -0.03, -0.08, -0.206, 1.78, 0.12, -0.14, 's'], [1, -0.16, -0.4, -0.3, 0.3, 0, 0.18, 'i']];
    if (plan === 'eat') return [
      [0, -0.16, -0.42, -0.36, 0.4, 0, 0.1], [a.raise - 0.01, -0.1, -0.15, -0.37, 0.12, 0.2, 0, 'o'],
      [a.bite1 - 0.06, -0.05, -0.125, -0.29, 0.3, 0.25, -0.05, 'q'], [a.lower, -0.05, -0.125, -0.29, 0.28, 0.25, -0.05, 'l'], [1, -0.15, -0.44, -0.33, 0, 0, 0, 'i']];
    if (plan === 'plate') return [
      [0, -0.22, -0.46, -0.4, 0.3, 0.3, 0], [a.look, -0.125, -0.175, -0.42, 0, 0.25, 0, 'o'],
      [a.look + 0.09, -0.115, -0.165, -0.41, 0.08, -1.05, 0.06, 'q'], [a.insert, -0.1, -0.17, -0.41, 0, 0.05, 0, 'q'],   // (turned over: its lining looked at, and back)
      [a.slip, -0.02, -0.14, -0.27, -1.0, 0, 0, 'q'], [a.push1, -0.008, -0.15, -0.25, -1.15, 0, 0, 'q'],   // (to the chest; its edge into the vest)
      [a.push1 + 0.06, -0.008, -0.19, -0.238, -1.2, 0, 0, 'i'], [a.push2, -0.008, -0.185, -0.239, -1.2, 0, 0, 'o'],
      [a.push2 + 0.06, -0.008, -0.232, -0.228, -1.22, 0, 0, 'i'], [a.seat + 0.02, -0.008, -0.229, -0.229, -1.22, 0, 0, 'o'],
      [a.pat1 - 0.04, -0.025, -0.1, -0.24, -0.55, 0.1, 0, 'q'], [a.pat1, -0.012, -0.142, -0.226, -0.62, 0.1, 0, 'i'],   // (the hand up off it, and down on it: two pats)
      [a.pat2 - 0.04, -0.025, -0.104, -0.24, -0.55, 0.1, 0, 'o'], [a.pat2, -0.012, -0.142, -0.226, -0.62, 0.1, 0, 'i'],
      [a.lower, -0.03, -0.125, -0.24, -0.5, 0.1, 0, 'o'], [1, -0.17, -0.46, -0.3, -0.3, 0, 0, 'i']];
    if (plan === 'oil') return [
      [0, -0.2, -0.42, -0.36, 0, 0.2, 0.2], [a.pour - 0.03, -0.15, -0.055, -0.4, 0, 0.1, -0.35, 'o'], [a.pour + 0.05, -0.15, -0.035, -0.4, 0.05, 0.1, -1.2, 'q'],   // (over it, and tipped to its spout)
      [a.off - 0.02, -0.08, -0.038, -0.4, 0.05, 0.1, -1.28, 's'], [a.off + 0.07, -0.165, -0.075, -0.4, 0, 0.15, -0.2, 'q'],   // (along it; upright again and off)
      [a.lower, -0.195, -0.12, -0.4, 0, 0.2, 0, 's'], [1, -0.22, -0.46, -0.34, 0, 0.2, 0.2, 'i']];
    return [[0, 0.14, -0.26, -0.35, 0, 0, 0], [a.use, 0.04, -0.06, -0.36, 0.2, 0.5, 0, 'o'], [a.use + 0.2, 0.03, -0.055, -0.36, 0.25, 1.4, 0, 'q'], [a.lower, 0.03, -0.06, -0.36, 0.2, 2.2, 0, 'q'], [1, 0.14, -0.31, -0.35, 0, 0, 0, 'i']];
  }
  // ---- the dose. The hand's turn for a needle along Y (its +y), its forearm running back, down and out to the right (towards where
  // the shoulder is)
  const _Tw = new V3(), _Dw = new V3(), _pIn = new V3(), _pNear = new V3(), _qIn = new QT(), _qRest = new QT().setFromEuler(new THREE.Euler(0.5, 0.6, -0.9)), _pRest = new V3(0.26, -0.34, -0.3), SLV_R = new V3(0.85, -0.45, 0.3).normalize();
  function qAlong(Y, out) {
    Y = Y.clone().normalize(); const Wv = SLV_R.clone().addScaledVector(Y, 0.55), Zw = Wv.addScaledVector(Y, -Wv.dot(Y)).normalize(), Xw = new V3().crossVectors(Y, Zw);
    return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xw, Y, Zw));
  }
  // where the hand stands with its needle just short of the skin (near) and in it (in)
  function jabAt(c) {
    const J = c.j, F = c.fore; F.updateMatrixWorld(true);
    _Tw.copy(J.T).applyMatrix4(F.matrixWorld); _Dw.copy(J.D); qAlong(_Dw, _qIn);
    const tip = (c.item.userData.tip || 0.12) * c.item.userData.bs;
    _pIn.copy(_Tw).addScaledVector(_Dw, 0.006 - tip); _pNear.copy(_pIn).addScaledVector(_Dw, -0.07);
  }
  // a way through the room for the hand: [[at, place (V3), turn (QT), easing], ...]
  const _pa = new V3(), _qa = new QT();
  function handWay(c, keys, k) {
    let i = 0; while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], u = EASE[b[3] || 'q'](U.clamp((k - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1));
    c.g.position.lerpVectors(a[1], b[1], u); c.g.quaternion.slerpQuaternions(a[2], b[2], u);
  }
  // the kit's syrette (PLAN.kit): the hand to the flap's stud, undoes it, throws the flap back; into the kit, the syrette out; over the
  // arm, in, the tube squeezed flat, out; away with it
  const _tabW = new V3(), _mouthW = new V3(), _qKit = new QT(), _qKit2 = new QT(), _pA = new V3(), _pB = new V3(), _pC = new V3(), _pD = new V3(), _pE = new V3();
  function kitStep(c, k) {
    const A = c.A, K = c.kit, ud = c.item.userData; jabAt(c);
    // the flap: lifted off its stud, then over and back (the drop flopping down behind once it is past the top)
    const u1 = seg(k, A.unclasp + 0.02, A.open), u2 = seg(k, A.open, A.takeOut - 0.03);
    K.flap.rotation.x = -0.32 * EASE.o(u1) - 2.42 * EASE.q(u2); K.hinge2.rotation.x = 2.3 * EASE.i(seg(u2, 0.35, 1));
    const inOpen = K.flap.rotation.x < -0.9; for (const o of K.inside) o.visible = inOpen;
    K.tab.getWorldPosition(_tabW); K.pouch.localToWorld(_mouthW.copy(K.mouth));
    qAlong(new V3(-0.35, 0.82, -0.45), _qKit); qAlong(new V3(-0.1, 0.78, -0.62), _qKit2);
    // (at the flap: the fist just in front of and below its edge. Into the kit from in front of it, leaning in, the heel of the hand to
    // its mouth, clear of the fist that holds it)
    const reachO = new V3(0.012, -0.032, 0.03), lift = new V3(0.0, 0.012, 0.012);
    _pA.copy(_tabW).add(reachO); _pB.copy(_pA).add(lift);
    _pC.copy(_mouthW).add(new V3(0.024, 0.03, 0.085)); _pD.copy(_mouthW).add(new V3(0.01, 0.012, 0.056)); _pE.copy(_pC).add(new V3(0.035, 0.02, 0.03));
    const follow = _pB.clone().add(new V3(0.006, 0.008, 0.03));   // (the flap flicked over: the hand comes back off it, towards the eye)
    handWay(c, [[0, _pRest, _qRest], [A.reach, _pRest, _qRest, 'l'], [A.unclasp, _pA, _qKit, 'o'], [A.open, _pB, _qKit, 'i'], [A.open + 0.06, follow, _qKit, 'q'],
      [A.takeOut - 0.01, _pC, _qKit2, 'q'], [A.takeOut + 0.06, _pD, _qKit2, 'i'], [A.takeOut + 0.08, _pD, _qKit2, 'l'], [A.ready, _pE, _qKit2, 'o'],
      [A.jab - 0.02, _pNear, _qIn, 'q'], [A.squeeze, _pIn, _qIn, 'i'], [A.out, _pIn, _qIn, 'l'], [A.away, _pNear, _qIn, 'o'], [1, _pRest, _qRest, 'q']], k);
    c.item.visible = k >= A.takeOut + 0.07;   // (it comes out of the kit in the hand)
    if (ud.squeeze) ud.squeeze.scale.z = 1 - EASE.o(seg(k, A.squeeze + 0.01, A.out - 0.02)) * 0.72;
  }
  // the drink (PLAN.drink): the vessel's way (keysFor), the swallows, the cork drawn by the other hand
  const _o = new V3(), OFF = new V3(0.27, -0.3, 0.13), OFF2 = new V3(0.24, -0.34, 0.2);
  function drinkStep(c, k) {
    const A = c.A, g = c.g, ud = c.item.userData;
    let lv = 0;
    for (const n of ['gulp1', 'gulp2', 'gulp3']) {
      const a = A[n], u = seg(k, a - 0.01, a + 0.075);
      if (u > 0 && u < 1) { const b = Math.sin(Math.PI * u); g.rotation.x += 0.08 * b; g.position.z += 0.005 * b; g.position.y += 0.003 * b; }   // (tipped up into the mouth and eased back: one swallow)
      lv += EASE.s(seg(k, a + 0.005, a + 0.06));
    }
    const up = seg(k, A.pop, A.away); if (up > 0.55 && up < 1) g.position.y -= 0.006 * Math.sin(Math.PI * (up - 0.55) / 0.45);   // (the jolt as the cork gives)
    if (ud.liq && k > A.gulp1 - 0.02) ud.liq.scale.y = Math.max(0.001, (ud.liq.userData.base || 1) * Math.max(ud.gulp !== undefined ? 0 : 0.04, 1 - lv * (ud.gulp !== undefined ? ud.gulp : 0.3)));
    const D = c.dr; if (!D) return;
    // (the right hand: in to the cork; holds it and twists it, back and forth; draws it - slowly, then it gives; away with it)
    if (k < A.reach) _o.copy(OFF); else if (k < A.twist) _o.copy(OFF).multiplyScalar(1 - EASE.o(seg(k, A.reach, A.twist)));
    else if (k < A.pop) _o.set(0, 0, 0);
    else if (k < A.away) _o.set(0, 0.034 * EASE.i(seg(k, A.pop, A.away)), 0.004 * seg(k, A.pop, A.away));
    else _o.set(0, 0.034, 0.004).lerp(OFF2, EASE.q(seg(k, A.away, A.raise + 0.05)));
    const tw = k > A.twist && k < A.pop ? Math.sin(Math.PI * 4 * seg(k, A.twist, A.pop)) * 0.32 : 0;
    D.rh.visible = k >= A.reach && k < A.raise + 0.05;
    D.rh.position.copy(D.C).add(_o).add(new V3(0.004, 0.006, 0.006)); D.rh.rotation.set(0.15, -0.5 + tw, 0.18);
    const bs = ud.bs || 1;
    D.cork.forEach((o, i) => { o.visible = k < A.raise + 0.05; o.position.copy(D.base[i]).addScaledVector(_o, k >= A.pop ? 1 / bs : 0); o.rotation.y = tw * 1.3; });
  }
  // the bites (PLAN.eat): in to the mouth, the teeth in (the bite), pulled away tearing, held while it is chewed; it grows less each time
  function eatStep(c, k) {
    const A = c.A, g = c.g; let n = 0, sc = 1;
    for (const b of [A.bite1, A.bite2, A.bite3]) {
      const ua = seg(k, b - 0.045, b), ut = seg(k, b, b + 0.055), uc = seg(k, b + 0.055, b + 0.15);
      if (ua > 0 && ut < 1) { const push = ut > 0 ? 1 - EASE.o(ut) : EASE.i(ua); g.position.z += 0.05 * push; g.position.y -= 0.05 * push; g.rotation.x += 0.25 * push; }
      if (ut > 0 && ut < 1) { g.rotation.z += 0.16 * Math.sin(Math.PI * ut); g.rotation.x -= 0.1 * Math.sin(Math.PI * ut); }
      if (uc > 0 && uc < 1) g.position.y += -0.004 * Math.sin(Math.PI * uc) + 0.0025 * Math.sin(Math.PI * 6 * uc) * (1 - uc);   // (held a little lower, the jaw working)
      if (k >= b) { n++; sc -= 0.13 * Math.min(1, (k - b) / 0.01); }
    }
    c.item.scale.setScalar(sc * c.item.userData.bs);
  }
  // ------------------------------------------------ working a field device by hand (gimmick.js): both hands go into it in front of you, in a loop
  // (the gun is lowered meanwhile). Each hand reaches in open, its fingers spread; presses down; closes, raking back what is there, the
  // wrist turning; lifts and opens again - each finger a little after the one before, the two hands out of step. Faster as the search
  // nears its end; the hands sink in and out smoothly.
  let rum = null, DIG = null;   // (DIG: the two hands, made once and kept)
  // one hand, palm down, with its forearm in its sleeve (gfx.js openHand: bent at its joints each frame; the left one is the right one
  // seen in a mirror). Where there is no such hand: a plain one of boxes, as of old
  function digHand(p, side) {
    const g = new THREE.Group(); p.add(g);
    const X = G.GFX, W = G.weapons.mats;
    if (X && X.openHand && X.sleeve) {
      g.scale.x = side;   // (the left hand: the right in a mirror)
      const wr = new THREE.Group(); wr.position.z = 0.05; g.add(wr);   // (the wrist: the hand turns about it, the forearm stays)
      const oh = X.openHand();
      wr.add(new THREE.Mesh(oh.hand, M.glove), new THREE.Mesh(oh.pad, W.gloveDk || M.glove), new THREE.Mesh(oh.strap, W.gloveDk || M.glove));
      const arm = new THREE.Group(); arm.position.set(0, 0, 0.05 + 0.0625); arm.rotation.x = -0.06; g.add(arm); sleeveParts(arm, 0.34);
      g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
      return { g, wr, oh };
    }
    const fore = cyl(g, M.sleeve, 0.03, 0.34, 0, 0, 0.215, Math.PI / 2, 0, 0);
    cyl(g, M.glove, 0.034, 0.05, 0, 0, 0.06, Math.PI / 2, 0, 0);
    box(g, M.glove, 0.084, 0.03, 0.09, 0, 0, 0);
    const fingers = new THREE.Group(); fingers.position.set(0, -0.002, -0.044); g.add(fingers);
    for (let i = 0; i < 4; i++) { const f = box(fingers, M.glove, 0.017, 0.02, 0.058, -0.03 + i * 0.02, 0, -0.027); f.scale.z = i === 0 || i === 3 ? 0.05 : 0.058; }
    box(g, M.glove, 0.02, 0.022, 0.05, -side * 0.048, -0.006, -0.012, 0, -side * 0.6, 0);
    return { g, fingers, fore };
  }
  const sm01 = (v) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
  // how closed the hand is at a moment a of its loop (0 open, reaching in; 1 closed, raking back)
  const closed = (a) => sm01((0.5 - 0.5 * Math.cos(a)) * 1.25 - 0.12);
  const _DF = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], _DT = [0, 0, 0, 0];
  function rummage(dt, on) {
    if (!G.weapons.vmRoot) return;
    if (on && !rum) {
      mats();
      if (!root) { root = new THREE.Group(); G.weapons.vmScene.add(root); }
      if (!DIG) { const g = new THREE.Group(); DIG = { g, l: digHand(g, -1), r: digHand(g, 1) }; }
      root.add(DIG.g);
      rum = { g: DIG.g, l: DIG.l, r: DIG.r, t: 0, k: 0 };
    }
    if (!rum) return;
    rum.k = U.damp(rum.k, on ? 1 : 0, on ? 9 : 10, dt);
    // (no search under way while the hands are out: at a steady pace)
    const S = G.game.search, prog = S ? Math.min(1, S.t / Math.max(0.01, S.dur)) : on ? 0.35 : 1;
    rum.t += dt * (7 + prog * 5);
    const t = rum.t, sink = (1 - rum.k) * 0.42;
    const pose = (H, side, ph) => {
      const a = t + ph, s = Math.sin(a), c = Math.cos(a), h = H.g;
      if (!H.oh) {
        // (the hand of boxes: forward / back strokes with a scoop at the bottom)
        h.position.set(side * (0.105 + c * 0.015), -0.08 - sink + Math.max(0, s) * 0.035, -0.44 + c * 0.05);
        h.rotation.set(0.32 + Math.max(0, -s) * 0.3, side * 0.18 + c * 0.06, side * (-0.12 + s * 0.08));
        H.fingers.rotation.x = 0.12 + Math.max(0, -s) * 0.7;
        return;
      }
      const k = closed(a);
      // the hand: in and down while open, back and a little up while it closes; the forearm turning (the palm towards the middle as it rakes)
      h.position.set(side * (0.1 + 0.008 * Math.sin(a * 0.5 + side)), -0.1 - sink + 0.022 * s - 0.012 * k, -0.43 + 0.045 * c);
      h.rotation.set(0.42 + 0.12 * k + 0.04 * Math.sin(a * 2), side * (0.16 + 0.05 * c), side * (-0.16 + 0.2 * k - 0.05 * s));
      // the wrist: bent down as the fingers rake, a little from side to side as they feel about
      H.wr.rotation.set(-0.1 + 0.38 * k, 0.07 * Math.sin(a * 2 + 0.6), 0.05 * Math.sin(a * 1.5));
      // the fingers, each a little after the one before (the first leads); while open they spread and feel about
      for (let f = 0; f < 4; f++) {
        const kf = closed(a - f * 0.2), q = _DF[f], feel = (1 - kf) * 0.08 * Math.sin(a * 3.1 + f * 1.7);
        q[0] = -0.08 + 1.12 * kf + feel; q[1] = 0.12 + 1.35 * kf + feel * 1.5; q[2] = 0.08 + 0.95 * kf; q[3] = (1 - kf) * 0.09 * (f - 1.5);
      }
      const kt = closed(a - 0.3); _DT[0] = 0.1 + 0.14 * kt; _DT[1] = 0.15 + 0.32 * kt; _DT[2] = 0.18 + 0.48 * kt; _DT[3] = 0.12 - 0.2 * kt;
      H.oh.pose(_DF, _DT);
    };
    pose(rum.l, -1, 0); pose(rum.r, 1, Math.PI);
    rum.g.position.set(0, 0, 0);
    if (on && Math.sin(t) > 0.97 && Math.random() < 0.5) G.sfx.whoosh && G.sfx.whoosh(0.08, 0.6 + Math.random() * 0.3, true);
    if (!on && rum.k < 0.02) { root.remove(rum.g); rum = null; }
  }
  // ------------------------------------------------ both hands at someone (or something) lying low in front of you, for some seconds.
  // Whoever drives it sets IA.tend = { k, beat, n } each frame: k how far it has gone (0-1), beat the seconds since the last press (each
  // press lands on a beat), n the frames it is held without being set again (it lapses by itself after them: whatever happens to the
  // one driving it, the hands are never left out). The body bends down over it (IA.bend and IA.dip, read by player.js for the eye), the
  // gun is let down; the hands come up into view open and settle one on the other on the middle of it (k 0-0.2); press down at each
  // beat with the weight of the body, the arms straight (0.2-0.8); part, take hold at both sides (0.8-0.9) and pull it up towards you
  // (0.9-1). Let go of at any moment: the hands go down out of view from where they were, the eye comes back up, the gun comes back.
  IA.tend = null; IA.bend = 0; IA.dip = 0;
  let td = null, TND = null;
  // the keys of each hand: [k, x (out from the middle), y, z, turn x, turn y (out), turn z (out), wrist bent to the palm, to the little
  // finger, how far the fingers close]. The left hand lies under the right on the middle, the right's fingers laid over its back
  const TK = {
    l: [[0, 0.16, -0.38, -0.4, 0.95, 0.3, -0.2, 0.2, 0, 0.35], [0.09, 0.1, -0.13, -0.47, 0.55, 0.28, -0.1, 0.12, 0, 0.12],
      [0.19, 0.006, -0.088, -0.45, 0.42, 0.25, 0.04, -0.05, 0, 0.04], [0.79, 0.006, -0.088, -0.45, 0.42, 0.25, 0.04, -0.05, 0, 0.04],
      [0.86, 0.19, -0.085, -0.52, 0.5, 0.15, 0.2, 0.1, 0, 0.1], [0.9, 0.185, -0.097, -0.51, 0.55, 0.15, 0.22, 0.25, 0, 0.6],
      [1, 0.175, -0.065, -0.44, 0.4, 0.15, 0.22, 0.35, 0, 0.68]],
    r: [[0, 0.16, -0.4, -0.4, 0.95, 0.3, -0.2, 0.2, 0, 0.35], [0.09, 0.1, -0.14, -0.47, 0.55, 0.28, -0.1, 0.12, 0, 0.12],
      [0.19, 0.012, -0.066, -0.452, 0.42, 0.25, -0.04, -0.1, 0, 0.55], [0.79, 0.012, -0.066, -0.452, 0.42, 0.25, -0.04, -0.1, 0, 0.55],
      [0.86, 0.19, -0.085, -0.52, 0.5, 0.15, 0.2, 0.1, 0, 0.1], [0.9, 0.185, -0.097, -0.51, 0.55, 0.15, 0.22, 0.25, 0, 0.6],
      [1, 0.175, -0.065, -0.44, 0.4, 0.15, 0.22, 0.35, 0, 0.68]],
  };
  IA.TEND_KEYS = TK;   // (for the tools that pose it: docs/tools)
  const _TP = new Array(10).fill(0), _TF = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], _TT = [0, 0, 0, 0], _TW = [0, 0];
  function tendAt(keys, k) {
    let i = 0; while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], u = EASE.s(seg(k, a[0], b[0]));
    for (let j = 1; j < 10; j++) _TP[j] = a[j] + (b[j] - a[j]) * u;
    return _TP;
  }
  // how far down the hands are pushed at a moment of the beat: quickly down, slower back up, still between
  const pressOf = (b) => (b < 0 ? 0 : b < 0.12 ? sm01(b / 0.12) : 1 - sm01((b - 0.12) / 0.3));
  function tendPair() {
    if (!TND) { const g = new THREE.Group(); TND = { g, l: digHand(g, -1), r: digHand(g, 1) }; }
    return TND;
  }
  function tending(dt) {
    const T = IA.tend;
    if (T && !(T.n-- > 0)) IA.tend = null;
    const on = !!IA.tend, k = on ? U.clamp(+T.k || 0, 0, 1) : td ? td.k : 0;
    // the body: down over it as the hands go out (and a little up again as it is pulled up), back up when let go
    const bendTo = on ? sm01(k / 0.09) * (1 - 0.35 * seg(k, 0.88, 1)) : 0;
    IA.bend = U.damp(IA.bend, bendTo, on ? 7 : 9, dt);
    // the press: its weight through the arms, the eye going with it a little (a centimetre or two: nothing to be sick from)
    const wp = on ? seg(k, 0.19, 0.23) * (1 - seg(k, 0.77, 0.8)) : 0, p = wp * pressOf(on ? +T.beat : -1);
    IA.dip = -0.016 * p;
    if (!G.weapons.vmRoot || !(G.GFX && G.GFX.openHand && G.GFX.sleeve)) return;
    if (on && !td) {
      mats();
      if (!root) { root = new THREE.Group(); G.weapons.vmScene.add(root); }
      const H = tendPair(); root.add(H.g);
      td = { g: H.g, l: H.l, r: H.r, out: 1, k: 0, t: 0 };
    }
    if (!td) return;
    td.k = k; td.t += dt;
    td.out = U.damp(td.out, on ? 0 : 1, on ? 8 : 7, dt);
    const sink = td.out * td.out, t = td.t;
    const put = (H, side, keys, ph) => {
      const q = tendAt(keys, k), h = H.g;
      // (the arm never quite still: breath, the weight of it)
      const dx = 0.0015 * Math.sin(t * 1.7 + ph), dy = 0.0015 * Math.sin(t * 2.3 + ph * 2);
      h.position.set(side * q[1] + dx, q[2] - 0.026 * p - sink * 0.36 + dy, q[3] - 0.018 * p + sink * 0.04);
      h.rotation.set(q[4] + 0.04 * p + sink * 0.5, side * q[5], side * q[6]);
      _TW[0] = q[7] - 0.14 * p; _TW[1] = q[8];
      // the fingers, each a little after the one before; open, they lie a little apart
      for (let f = 0; f < 4; f++) {
        const c = U.clamp(q[9] - f * 0.03 * (1 - q[9]), 0, 1), z = _TF[f];
        z[0] = -0.12 + 1.15 * c; z[1] = 0.06 + 1.3 * c; z[2] = 0.05 + 0.9 * c; z[3] = (1 - c) * 0.07 * (f - 1.5);
      }
      const c = q[9]; _TT[0] = 0.12 + 0.3 * c; _TT[1] = 0.12 + 0.4 * c; _TT[2] = 0.15 + 0.5 * c; _TT[3] = 0.1 + 0.35 * c;
      H.oh.pose(_TF, _TT, _TW);
    };
    if (td.l.oh) put(td.l, -1, TK.l, 0);
    if (td.r.oh) put(td.r, 1, TK.r, 1.3);
    if (!on && td.out > 0.97) { root.remove(td.g); td = null; IA.dip = 0; }
  }
  // ------------------------------------------------ mending a beacon of the defence (arena2.js A2.mending): both hands up at its brazier.
  // They come up into view as the gun goes down; the left takes hold of a bar of the basket and steadies it, now and then letting go a
  // little to take a better hold; the right works at it, one work after another and never the same one twice running, each a little
  // elsewhere on the basket and at its own pace: a clamp turned tight in two turns, the heel of the fist knocking a bent bar back, the
  // flat of the hand pushing the basket true. Struck meanwhile, the hands jerk back and come in again. It ends three ways: the beacon
  // whole (a last two pats of the flat hand, then down), let go or out of reach (straight down), struck as it ends (snatched back, down).
  // The gun comes back up only as the hands are nearly gone (IA.update)
  // (each pose: [x out from the middle, y, z, turn x, turn y (out), turn z (out), wrist bent to the palm, to the little finger, how far
  // the fingers close]; the left hand's are the right's in a mirror)
  const MP = {
    rest: [0.18, -0.15, -0.42, 0.42, 0.25, -0.5, 0.05, 0, 0.42],
    hold: [0.2, -0.1, -0.5, 0.5, 0.12, -1.25, 0.15, 0, 0.84],
    reach: [0.168, -0.098, -0.52, 0.5, 0.06, -1.1, 0.08, 0, 0.12],
    grip: [0.168, -0.1, -0.515, 0.5, 0.06, -1.1, 0.2, 0, 0.9],
    turn: [0.17, -0.096, -0.512, 0.48, 0.04, -0.35, 0.04, 0.28, 0.92],
    open: [0.172, -0.093, -0.51, 0.48, 0.04, -0.4, 0, 0.2, 0.18],
    palm: [0.16, -0.142, -0.47, 0.82, 0.02, -0.3, -0.18, 0, 0.06],
    press: [0.155, -0.13, -0.545, 0.8, 0.02, -0.3, -0.28, 0, 0.04],
    cock: [0.185, -0.13, -0.45, 0.45, 0.14, -1.15, 0.12, 0, 0.97],
    knock: [0.17, -0.105, -0.535, 0.5, 0.11, -1.15, -0.06, 0, 0.97],
  };
  // the right hand's works: [s, pose] from rest to rest (a key of '!' strikes: the jolt of it goes through both hands)
  const MW = {
    turn: [[0, 'rest'], [0.24, 'reach'], [0.34, 'grip'], [0.62, 'turn'], [0.7, 'open'], [0.84, 'grip'], [1.1, 'turn'], [1.2, 'open'], [1.5, 'rest']],
    knock: [[0, 'rest'], [0.24, 'cock'], [0.31, 'knock', 1], [0.46, 'cock'], [0.53, 'knock', 1], [0.7, 'cock'], [0.77, 'knock', 1], [1.15, 'rest']],
    push: [[0, 'rest'], [0.3, 'palm'], [0.46, 'press', 0.5], [0.66, 'press'], [0.78, 'palm'], [0.9, 'press', 0.5], [1.3, 'rest']],
    pat: [[0, 'now'], [0.13, 'palm'], [0.2, 'press', 0.4], [0.3, 'palm'], [0.37, 'press', 0.4], [0.5, 'palm']],
  };
  IA.MEND_POSES = MP; IA.MEND_WORKS = MW;   // (for the tools that pose it: docs/tools)
  const WORKS = ['turn', 'knock', 'push'];
  let mn = null, MND = null;
  const _MR = new Array(9).fill(0), _ML = new Array(9).fill(0), _MNOW = new Array(9).fill(0);
  const _MF = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], _MT = [0, 0, 0, 0], _MW2 = [0, 0];
  function mendPair() {
    if (!MND) { const g = new THREE.Group(); MND = { g, l: digHand(g, -1), r: digHand(g, 1) }; }
    return MND;
  }
  function nextWork(c) {
    let w = WORKS[(Math.random() * WORKS.length) | 0];
    if (w === c.work) w = WORKS[(WORKS.indexOf(w) + 1 + ((Math.random() * 2) | 0)) % WORKS.length];
    c.work = w; c.wt = 0; c.wi = 0; c.pace = 0.88 + Math.random() * 0.26;
    c.jx = (Math.random() - 0.5) * 0.024; c.jy = (Math.random() - 0.5) * 0.022;
    // (the left takes a better hold as the flat of the hand comes to push, now and then)
    if (w === 'push' || Math.random() < 0.25) { c.rg = 0; c.ly0 = c.ly; c.lx0 = c.lx; c.ly1 = (Math.random() - 0.5) * 0.022; c.lx1 = (Math.random() - 0.5) * 0.012; }
  }
  // the right hand's pose at t s into its work (into out)
  function workAt(c, out) {
    const keys = MW[c.work], t = c.wt;
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], u = EASE.s(seg(t, a[0], b[0]));
    const A = a[1] === 'now' ? _MNOW : MP[a[1]], B = b[1] === 'now' ? _MNOW : MP[b[1]];
    for (let j = 0; j < 9; j++) out[j] = A[j] + (B[j] - A[j]) * u;
    // (a strike as it lands: its jolt)
    if (i !== c.wi) { c.wi = i; if (a[2]) c.imp = Math.max(c.imp, a[2]); }
    // (each work a little elsewhere on it: none at rest)
    const away = Math.min(seg(t, 0, 0.22), 1 - seg(t, keys[keys.length - 1][0] - 0.22, keys[keys.length - 1][0]));
    out[0] += c.jx * away; out[1] += c.jy * away;
    return t >= keys[keys.length - 1][0];
  }
  function mendHands(dt, on) {
    if (!G.weapons.vmRoot || !(G.GFX && G.GFX.openHand && G.GFX.sleeve)) return;
    const A2 = G.Arena2, Pl = P();
    if (on && mn && mn.exit) { mn.exit = null; mn.et = 0; }
    if (on && !mn) {
      mats();
      if (!root) { root = new THREE.Group(); G.weapons.vmScene.add(root); }
      const H = mendPair(); root.add(H.g);
      mn = { g: H.g, l: H.l, r: H.r, out: 1, t: 0, wt: 0, wi: 0, work: '', pace: 1, jx: 0, jy: 0, imp: 0, fl: 0, hurt: Pl.lastHurtT, rg: 1, ly: 0, lx: 0, ly0: 0, lx0: 0, ly1: 0, lx1: 0, exit: null, et: 0, b: null, wait: 0.22 };
    }
    if (!mn) return;
    const c = mn;
    c.t += dt;
    if (on) c.b = A2 && A2.mendOf ? A2.mendOf() : null;
    // (struck: the hands jerk back)
    if (Pl.lastHurtT !== c.hurt) { c.hurt = Pl.lastHurtT; c.fl = 1; }
    c.fl = Math.max(0, c.fl - dt * 5); c.imp = Math.max(0, c.imp - dt * 9);
    // how it ends, once: whole, struck, or let go
    if (!on && !c.exit) {
      c.et = 0;
      if (c.fl > 0.6) c.exit = 'hit';
      else if (c.b && c.b.alive && c.b.hp >= c.b.max - 0.5) { c.exit = 'full'; for (let j = 0; j < 9; j++) _MNOW[j] = _MR[j]; c.work = 'pat'; c.wt = 0; c.wi = 0; c.pace = 1; c.jx = c.jy = 0; }
      else c.exit = 'down';
    }
    if (c.exit) c.et += dt;
    const leave = c.exit === 'full' ? c.et > 0.42 : !!c.exit;
    c.out = U.damp(c.out, leave ? 1 : 0, leave ? (c.exit === 'hit' ? 13 : c.exit === 'full' ? 7 : 9) : 8, dt);
    // the right hand: its works one after another (after a moment to come up), the pats at the end
    if (c.wait > 0 && on) { c.wait -= dt; for (let j = 0; j < 9; j++) _MR[j] = MP.rest[j]; }
    else {
      if (!c.work) nextWork(c);
      c.wt += dt * c.pace * (c.exit === 'full' ? 1 : 0.9 + 0.25 * (c.b ? c.b.hp / Math.max(1, c.b.max) : 0.5));
      const done = workAt(c, _MR);
      if (done && c.work !== 'pat') nextWork(c);
      else if (done) c.wt = MW.pat[MW.pat.length - 1][0];
    }
    // the left hand: on its bar, the grip tightening as the right turns or strikes; a better hold now and then (open, moved, closed)
    for (let j = 0; j < 9; j++) _ML[j] = MP.hold[j];
    if (c.rg < 1) {
      c.rg = Math.min(1, c.rg + dt / 0.55);
      const op = Math.sin(c.rg * Math.PI), mv = EASE.s(seg(c.rg, 0.25, 0.75));
      c.ly = L(c.ly0, c.ly1, mv); c.lx = L(c.lx0, c.lx1, mv);
      _ML[8] -= 0.62 * op; _ML[7] += 0.12 * op; _ML[2] += 0.012 * op;
    }
    _ML[0] += c.lx; _ML[1] += c.ly;
    if (c.work === 'turn' && _MR[8] > 0.7) { _ML[8] += 0.08; _ML[2] -= 0.005; }
    // (it comes up open and takes hold as it arrives; at the end it lets go before going down)
    const grab = sm01((0.55 - c.out) / 0.4) * (c.exit === 'full' ? 1 - sm01((c.et - 0.12) / 0.2) : c.exit ? 1 - sm01(c.et / 0.12) : 1);
    _ML[8] = L(0.18, _ML[8], grab); _ML[6] = L(0, _ML[6], grab);
    const sink = c.out * c.out, t = c.t, fl = c.fl * c.fl, im = c.imp;
    const snatch = c.exit === 'hit' ? sm01(c.et / 0.08) * (1 - 0.5 * sm01((c.et - 0.15) / 0.3)) : 0;
    const put = (H, side, q, ph) => {
      // (the arm never quite still: breath, the weight of it)
      const dx = 0.0018 * Math.sin(t * 1.6 + ph), dy = 0.0018 * Math.sin(t * 2.2 + ph * 2);
      const jo = im * 0.006 * Math.sin(t * 70 + ph);
      H.g.position.set(side * (q[0] + 0.02 * snatch) + dx, q[1] - sink * 0.38 - 0.03 * fl - 0.04 * snatch + dy + jo, q[2] + sink * 0.05 + 0.06 * fl + 0.09 * snatch);
      H.g.rotation.set(q[3] + sink * 0.55 + 0.3 * fl + 0.4 * snatch, side * q[4], side * q[5]);
      _MW2[0] = q[6]; _MW2[1] = q[7];
      const cl = U.clamp(q[8] + 0.25 * fl, 0, 1);
      for (let f = 0; f < 4; f++) {
        const k = U.clamp(cl - f * 0.03 * (1 - cl) + (cl > 0.8 ? f * 0.015 : 0), 0, 1), z = _MF[f];
        z[0] = -0.1 + 1.2 * k; z[1] = 0.06 + 1.35 * k; z[2] = 0.05 + 0.95 * k; z[3] = (1 - k) * 0.07 * (f - 1.5);
      }
      _MT[0] = 0.12 + 0.32 * cl; _MT[1] = 0.12 + 0.42 * cl; _MT[2] = 0.15 + 0.55 * cl; _MT[3] = 0.1 + 0.38 * cl;
      H.oh.pose(_MF, _MT, _MW2);
    };
    if (c.l.oh) put(c.l, -1, _ML, 0);
    if (c.r.oh) put(c.r, 1, _MR, 1.7);
    if (!on && c.out > 0.97) { root.remove(c.g); mn = null; }
  }
  IA.mendUp = () => !!mn && mn.out < 0.8;   // (the hands of a mend still up: the gun stays down)
  // the oil's other hand and the weapon under them, at moment k: the weapon up from below and down again; the rag beside it while the oil
  // runs, down on it, three strokes along it (each the other way), away
  const _tip = new V3();
  function oilStep(c, k) {
    const A = c.A, up = k < A.pour ? EASE.o(seg(k, 0, A.pour)) : 1 - EASE.i(seg(k, A.lower, 1)), y0 = -0.155, z0 = -0.41;
    c.lay.position.set(0.01, y0 - 0.3 * (1 - up), z0); c.lay.rotation.set(c.roll - 1, 0, 0.04);   // (on its side, its face up and towards you)
    const w = c.half * 0.55, on = EASE.s(seg(k, A.off, A.rub1)) * (1 - EASE.s(seg(k, A.lower - 0.03, A.lower + 0.05)));
    let x = 0.05; for (const [a, b, from, to] of [[A.rub1, A.rub2, 0.05, -w], [A.rub2, A.rub3, -w, w], [A.rub3, A.lower, w, -w * 0.4]]) if (k >= a) x = L(from, to, EASE.s(seg(k, a, b)));
    c.rag.position.set(L(0.15, x + 0.01, on), L(-0.12, y0 + c.top + 0.024, on) - 0.34 * (1 - up), z0 + L(0.03, 0.012, on));
    c.rag.rotation.set(0.5 * on, L(0.2, 0, on), 0.04);
    c.lay.position.y -= 0.004 * on * Math.abs(Math.sin((k - A.rub1) * 28));   // (it gives a little under the hand)
    const pour = k > A.pour + 0.04 && k < A.off - 0.01; c.run.visible = pour;
    if (pour) {
      const t = (G.GFX && G.GFX.OIL_TIP) || [0.04, 0.098, 0]; c.g.updateMatrixWorld(true); _tip.fromArray(t).applyMatrix4(c.item.matrixWorld); root.worldToLocal(_tip);
      const len = Math.max(0.004, _tip.y - (y0 + c.top)); c.run.scale.y = len; c.run.position.set(_tip.x, _tip.y - len / 2, _tip.z);
    }
  }
  function drop(c) { root.remove(c.g); IA.release(c.g); if (c.rag) { root.remove(c.rag, c.lay, c.run); IA.release(c.rag); if (c.arm) G.WearLook.free(c.arm); } if (c.fore) root.remove(c.fore); for (const r of c.rel) if (r.obj.parent === root) root.remove(r.obj); }
  // the whole pose of a use at moment k of it (a function of k alone: a use can be set to any moment of it)
  function pose(c, k) {
    const v = c.vis, pl = c.plan;
    // the other arm, where a motion has it, comes up into view and goes down again
    if (c.fore) {
      const fr = PLAN[pl].fore || [0.15, 0.86], fk = k < fr[0] ? EASE.s(k / fr[0]) : k > fr[1] ? EASE.s(Math.max(0, (1 - k) / (1 - fr[1]))) : 1, b = c.fore.userData.base;
      // (the kit held higher while it is opened and gone into: lowered to the dose)
      const up = pl === 'kit' ? 0.045 * (1 - EASE.s(seg(k, c.A.ready - 0.05, c.A.jab - 0.03))) : 0;
      c.fore.position.set(b.x, b.y - (1 - fk) * 0.32 + up, b.z + (1 - fk) * 0.05);
    }
    if (pl === 'kit') kitStep(c, k);
    else { const p = path(c.keys, k); c.g.position.set(p[0], p[1], p[2]); c.g.rotation.set(p[3], p[4], p[5]); }
    if (v === 'drink') drinkStep(c, k);
    if (v === 'eat') eatStep(c, k);
    if (v === 'oil') oilStep(c, k);
    if (v === 'device' && c.item.userData.flash) { const fk = Math.max(0, 1 - Math.abs(k - (c.A.use + 0.25)) * 8); c.item.userData.flash.scale.setScalar(0.001 + fk * 0.05); }
    if (v === 'throw' && k > 0.45) c.item.visible = false;
  }
  IA.update = function (dt) {
    const holding = G.GrenHold && G.GrenHold.active();
    const searching = !!(G.game && G.game.search) && !cur;
    // (mending a beacon of the defence, arena2.js: mendHands; the gun stays down until its hands are nearly gone)
    const mending = !cur && !!(G.Arena2 && G.Arena2.mending && G.Arena2.mending());
    const casting = !!(G.CastAnim && G.CastAnim.lowerWant);   // (a skill's motion that needs the weapon out of the way: castanim.js)
    const low = !!(G.player && G.player.handsLow) || !!IA.tend; // (both hands at something: the weapon let down)
    const down = cur || holding || searching || mending || IA.mendUp() || casting || low;
    IA.lower = U.damp(IA.lower, down ? 1 : 0, down ? 14 : 8, dt);
    rummage(dt, searching);
    tending(dt);
    mendHands(dt, mending);
    if (!cur) return;
    const c = cur;
    c.t += dt;
    if (c.snd) G.sfx.useTick(c.snd, c.t, dt);
    const k = Math.min(1, c.t / c.dur);
    if (!c.keys) c.keys = keysFor(c.plan);
    // what is let go of: posed at the moment it leaves the hand, taken into the room there; it falls from its own moment on
    for (const r of c.rel) {
      if (!r.p0 && k >= r.k) { pose(c, r.k); root.updateMatrixWorld(true); root.attach(r.obj); r.p0 = r.obj.position.clone(); r.e0 = r.obj.rotation.clone(); }
    }
    pose(c, k);
    // (a held arm drifts a little, never quite still: both arms together where both are in it)
    const lf = life(c, 0.0016); c.g.position.add(lf); if (c.fore) c.fore.position.add(lf);
    aimAll();
    for (const r of c.rel) {
      if (!r.p0) continue;
      const t = Math.max(0, (k - r.fall) * c.dur); r.obj.visible = t < 0.6;
      r.obj.position.copy(r.p0).addScaledVector(r.v, t); r.obj.position.y -= 4.9 * t * t;
      if (r.spin) r.obj.rotation.set(r.e0.x + r.spin.x * t, r.e0.y + r.spin.y * t, r.e0.z + r.spin.z * t);
    }
    if (!c.applied && k >= c.apply) {
      c.applied = true;
      const v = c.vis;
      if (!c.snd) {
        if (v === 'drink') G.sfx.drink && G.sfx.drink();
        if (v === 'eat') G.sfx.melee && G.sfx.melee(false);
        if (v === 'plate') G.sfx.mech('magIn', 0, 1);
        if (v === 'inject') G.sfx.mech('click', 0, 1);
      }
      try { c.onApply && c.onApply(); } catch (e) { console.error(e); }
    }
    if (k >= 1) {
      if (c.snd) G.sfx.useEnd(c.snd, false);
      drop(c);
      cur = null;
      c.onDone && c.onDone();
    }
  };
  // drop whatever is being used WITHOUT applying it (a revive puts the inventory back as it was)
  // (either way the sounds of the use are cut off: audio.js useEnd)
  IA.abort = function () { if (!cur) return; if (cur.snd) G.sfx.useEnd(cur.snd, true); drop(cur); cur = null; };
  IA.cancel = function () { if (!cur) return; if (!cur.applied && cur.onApply) { try { cur.onApply(); } catch (e) { console.error(e); } } if (cur.snd) G.sfx.useEnd(cur.snd, true); drop(cur); cur = null; };
})();
