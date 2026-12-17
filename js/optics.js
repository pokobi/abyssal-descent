'use strict';
// Optics: what each sight looks like on the gun and through it (built from weapons.js buildGun).
// - Dot sights (no magnification): a big window brought close to the eye while aiming (it covers DOT_Q of the screen's height), the reticle drawn
//   on the glass. The red dot is square, the holographic sight round; the epic and better ones have a shape of their own, kept plain so the view stays clear (pokobi: sight first).
// - Scopes 2x to 4x: a lens that shows the world magnified (picture in picture, weapons.js) inside a thick rim, each with its own reticle and its own
//   body; the world around the lens stays in view.
// - The 8x (sniper rifles only): the one sight that blacks the screen out around a full eyepiece, with a rangefinder (the SVG here, ui.js scope).
(function () {
  const O = (G.Optics = {});
  // (0.4 once: the frame took too much of the view (pokobi, 2026-12-01). The marks on the glass keep their size on the screen, RET_K below)
  const DOT_Q = 0.26;
  const RET_K = (DOT_Q / 0.4).toFixed(4); // the reticle's units: drawn as they were with the window at 0.4
  O.DOT_T = Math.tan((DOT_Q * 50) / 2 * Math.PI / 180); // (the view model's camera is 50° tall while aiming, weapons.js render)
  O.PIPK = { x2: 0, x25: 1, x3: 2, x4: 3 }; // the reticle each scope's lens draws (weapons.js PIP_FRAG)
  // how much of the screen's height each scope's lens takes while aiming: more the stronger the scope, the world still seen around it
  // (the 8x alone blacks the screen out, at 0.88: css #scope-overlay)
  O.LENS_Q = { x2: 0.64, x25: 0.68, x3: 0.72, x4: 0.78 };
  const DOTK = { reddot: 0, reflex: 1, holo: 2, hunter: 3, seer: 4, god: 5 };
  O.isDot = (v) => DOTK[v] !== undefined;

  let geo = null, mats = null;
  const GEO = () => {
    if (geo) return geo;
    const PG = G.Props.PG;
    geo = {
      box: PG.box, cyl: new THREE.CylinderGeometry(1, 1, 1, 40),
      tube: new THREE.CylinderGeometry(1, 1, 1, 40, 1, true),
      torThin: new THREE.TorusGeometry(1, 0.06, 8, 56), torHair: new THREE.TorusGeometry(1, 0.022, 6, 72), torMid: new THREE.TorusGeometry(1, 0.13, 10, 48), torFat: new THREE.TorusGeometry(1, 0.2, 10, 48),
      cone: new THREE.ConeGeometry(1, 1, 12), oct: new THREE.OctahedronGeometry(1, 0),
      circle: new THREE.CircleGeometry(1, 56), plane: new THREE.PlaneGeometry(1, 1),
    };
    for (const k in geo) geo[k].userData.shared = true;
    return geo;
  };
  // an open tube that widens toward its front: the rear (+Y, turned to face the eye) 1 across, the front f; four flat walls or round
  const taper = (f, round) => {
    const Gm = GEO(), k = (round ? 'tapR' : 'tapS') + f.toFixed(3);
    if (Gm[k]) return Gm[k];
    let g = new THREE.CylinderGeometry(1, f, 1, round ? 48 : 4, 1, true);
    if (!round) { g.rotateY(Math.PI / 4); g.scale(Math.SQRT2, 1, Math.SQRT2); g = g.toNonIndexed(); g.computeVertexNormals(); }
    g.userData.shared = true; Gm[k] = g; return g;
  };
  const MATS = () => {
    if (mats) return mats;
    const ms = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = 2.2; return m; };
    const mb = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    const DS = THREE.DoubleSide;
    mats = {
      tube: ms({ color: 0x25272b, metalness: 0.65, roughness: 0.42 }), tubeIn: ms({ color: 0x1a1b1e, metalness: 0.5, roughness: 0.6, side: DS }),
      ring: ms({ color: 0x6c7078, metalness: 0.8, roughness: 0.32 }), rubber: ms({ color: 0x121214, metalness: 0, roughness: 0.9 }),
      tan: ms({ color: 0x8c7852, metalness: 0.2, roughness: 0.62 }), white: ms({ color: 0xe8e8e0, metalness: 0, roughness: 0.5 }),
      gold: ms({ color: 0xffc94a, metalness: 1, roughness: 0.22, emissive: 0x5a3a06, emissiveIntensity: 0.5 }),
      goldIn: ms({ color: 0xfff0c0, metalness: 0.6, roughness: 0.3, emissive: 0x806020, emissiveIntensity: 0.4, side: DS }),
      bone: ms({ color: 0xd6c9a8, metalness: 0.05, roughness: 0.6 }), horn: ms({ color: 0x2e2018, metalness: 0.1, roughness: 0.45, side: DS }),
      leather: ms({ color: 0x5a3820, metalness: 0, roughness: 0.85 }), bevel: ms({ color: 0x4a4d54, metalness: 0.85, roughness: 0.38 }),
      navy: ms({ color: 0x1a2440, metalness: 0.6, roughness: 0.35, side: DS }), brass: ms({ color: 0xc89a50, metalness: 1, roughness: 0.3 }),
      glassDark: ms({ color: 0x10203a, metalness: 0.4, roughness: 0.04, emissive: 0x04101c }),
      coat: ms({ color: 0x2a1a40, metalness: 0.5, roughness: 0.05, emissive: 0x24103a, emissiveIntensity: 0.7 }),
      red: mb(0xff3020), amber: mb(0xffa020), orange: mb(0xff7a20), green: mb(0x50ff80), cyan: mb(0x60f0ff), cyanDim: mb(0x2aa0c8), rune: mb(0x2a6c80), halo: mb(0xfff0c0), gem: mb(0xffe890),
    };
    return mats;
  };

  // ---- the glass of a dot sight: a very faint tint, a touch more at its edge, and the reticle. The glass is sized to the lines of sight at its depth,
  // so one unit here (the window's half height) is the same on the screen for every dot sight: DOT_Q / 2 of the screen's height. The marks are
  // drawn in units of 20% of the screen's height (180 px of 900, the window's half height when it was 0.4): p is scaled by RET_K.
  // The marks are small and fine (pokobi: the dot was too big; a head 25 m off must stay in view beside it): the dots about 4-5 px across, the lines
  // about 1.5 px, a hot core in each dot so it reads on a bright sky, and almost no halo (a wide glow would only make them look big again).
  const GLASS_V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const GLASS_F = `
    uniform float uTime; uniform float uKind; uniform float uRound; uniform vec2 uAsp; uniform vec3 uTint; varying vec2 vUv;
    float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
    float ln(float d, float w, float aa) { return smoothstep(w + aa, w, d); }
    void main() {
      vec2 u = vUv * 2.0 - 1.0; vec2 p = u * uAsp * ${RET_K}; float r = length(p), an = atan(p.y, p.x);
      float aa = fwidth(p.y) * 1.1;
      int k = int(uKind + 0.5);
      float ret = 0.0, glow = 0.0, core = 0.0; vec3 rc = vec3(1.0, 0.04, 0.02);
      if (k == 0) { // red dot
        ret = ln(r, 0.0125, aa); core = ln(r, 0.005, aa); glow = exp(-r * 120.0) * 0.3;
      } else if (k == 1) { // reflex: an amber dot inside four short fine ticks
        rc = vec3(1.0, 0.45, 0.04);
        float tk = min(min(seg(p, vec2(0.075, 0.0), vec2(0.13, 0.0)), seg(p, vec2(-0.075, 0.0), vec2(-0.13, 0.0))), min(seg(p, vec2(0.0, 0.075), vec2(0.0, 0.13)), seg(p, vec2(0.0, -0.075), vec2(0.0, -0.13))));
        ret = max(ln(r, 0.011, aa), ln(tk, 0.0032, aa) * 0.9); core = ln(r, 0.0045, aa); glow = exp(-r * 120.0) * 0.25;
      } else if (k == 2) { // holographic: the ring, its four ticks outside it, and the dot
        rc = vec3(1.0, 0.12, 0.06);
        float tk = min(min(seg(p, vec2(0.0, 0.345), vec2(0.0, 0.4)), seg(p, vec2(0.0, -0.345), vec2(0.0, -0.4))), min(seg(p, vec2(0.345, 0.0), vec2(0.4, 0.0)), seg(p, vec2(-0.345, 0.0), vec2(-0.4, 0.0))));
        ret = max(max(ln(r, 0.011, aa), ln(abs(r - 0.34), 0.0038, aa) * 0.9), ln(tk, 0.0034, aa) * 0.9);
        core = ln(r, 0.0045, aa); glow = exp(-r * 120.0) * 0.25;
      } else if (k == 3) { // 猟師の照準器: a beast's slit pupil, breathing, in one thin ring, a pin of light at its middle
        rc = vec3(1.0, 0.55, 0.06);
        float bw = 0.022 + 0.004 * sin(uTime * 2.2);
        float e = length(vec2(p.x / bw, p.y / 0.11));
        float slit = ln(abs((e - 1.0) * bw), 0.0032, aa);
        ret = clamp(max(max(slit, ln(abs(r - 0.42), 0.0028, aa) * 0.75), ln(r, 0.0075, aa)), 0.0, 1.0);
        core = ln(r, 0.0035, aa); glow = exp(-r * 120.0) * 0.2;
      } else if (k == 4) { // 千里眼: a small diamond in a thin ring, four short ticks turning inside it
        rc = vec3(0.3, 0.92, 1.0);
        float dia = ln(abs(p.x) + abs(p.y), 0.015, aa);
        float r1 = ln(abs(r - 0.38), 0.0028, aa) * 0.75;
        float a1 = an + uTime * 0.4; float f1 = fract(a1 * 4.0 / 6.2832);
        float tick = ln(abs(f1 - 0.5) * r * 1.571, 0.0032, aa) * smoothstep(0.295, 0.305, r) * smoothstep(0.355, 0.345, r);
        ret = clamp(max(max(dia, r1), tick * 0.85), 0.0, 1.0);
        core = ln(abs(p.x) + abs(p.y), 0.006, aa); glow = exp(-r * 120.0) * 0.2;
      } else { // 神の眼: a small four-pointed star in a thin ring, its light breathing
        rc = vec3(1.0, 0.82, 0.36);
        float s1 = (abs(p.x) / 0.042 + abs(p.y) / 0.0085 - 1.0) * 0.0085, s2 = (abs(p.x) / 0.0085 + abs(p.y) / 0.042 - 1.0) * 0.0085;
        float star = ln(min(s1, s2), 0.0, aa);
        float ring = ln(abs(r - 0.36), 0.0028, aa) * 0.75;
        ret = clamp(max(star, ring), 0.0, 1.0);
        core = ln(r, 0.005, aa); glow = exp(-r * 110.0) * (0.22 + 0.08 * sin(uTime * 2.0));
      }
      float edge = mix(max(abs(u.x), abs(u.y)), length(u), uRound);
      float ga = 0.006 + 0.018 * smoothstep(0.8, 1.0, edge); // (barely there: on a dark ground any more reads as a haze over the view)
      vec3 lit = mix(rc, vec3(1.0, 0.72, 0.6), core * 0.3);
      vec3 col = mix(uTint, lit, clamp(ret, 0.0, 1.0)) + rc * glow;
      gl_FragColor = vec4(col, clamp(max(ga, max(ret, glow * 0.8)), 0.0, 1.0));
    }`;
  const glassMats = {};
  const TINT = { reddot: 0x8ab4d0, reflex: 0xd8a868, holo: 0x88c8c0, hunter: 0xd09040, seer: 0x60c8e8, god: 0xf0d080 };
  O.glassMat = function (v, asp, round) {
    const key = v + ':' + asp.toFixed(2);
    if (!glassMats[key]) {
      glassMats[key] = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uKind: { value: DOTK[v] }, uRound: { value: round ? 1 : 0 }, uAsp: { value: new THREE.Vector2(asp, 1) }, uTint: { value: new THREE.Color(TINT[v]) } },
        vertexShader: GLASS_V, fragmentShader: GLASS_F, transparent: true, depthWrite: false, toneMapped: false,
      });
    }
    return glassMats[key];
  };

  // ---- building one on a gun: ctx = { g, M, metal (the gun's own finish), y (the rail's top), z (along the gun), pipMat }
  O.build = function (ctx, v) {
    const { g, M } = ctx, y = ctx.y, z = ctx.z, Gm = GEO(), K = MATS(), metal = ctx.metal;
    const add = (gg, m, sx, sy, sz, x, yy, zz, rx, ry, rz, parent) => { const o = new THREE.Mesh(gg, m); o.scale.set(sx, sy, sz); o.position.set(x, yy, zz); o.rotation.set(rx || 0, ry || 0, rz || 0); (parent || g).add(o); return o; };
    const bx = (w, h, d, x, yy, zz, m, rx, ry, rz, parent) => add(Gm.box, m || metal, w, h, d, x, yy, zz, rx, ry, rz, parent);
    const cz = (r, len, x, yy, zz, m, parent) => add(Gm.cyl, m || metal, r, len, r, x, yy, zz, Math.PI / 2, 0, 0, parent); // along the gun
    const cx = (r, len, x, yy, zz, m, parent) => add(Gm.cyl, m || metal, r, len, r, x, yy, zz, 0, 0, Math.PI / 2, parent); // across
    const cyv = (r, len, x, yy, zz, m, parent) => add(Gm.cyl, m || metal, r, len, r, x, yy, zz, 0, 0, 0, parent); // upright
    const hood = (rx, ry, len, x, yy, zz, m) => add(Gm.tube, m, rx, len, ry, x, yy, zz, Math.PI / 2, 0, 0); // an open tube along the gun (seen from inside too)
    const ring = (gg, rx, ry, x, yy, zz, m, parent) => add(gg, m, rx, ry, (rx + ry) / 2, x, yy, zz, 0, 0, 0, parent); // a torus facing along the gun
    const glass = (round, w, h, x, yy, zz, kind) => add(round ? Gm.circle : Gm.plane, O.glassMat(kind, w / h, round), round ? w / 2 : w, round ? h / 2 : h, 1, x, yy, zz);
    M.spin = []; M.pulse = []; M.optic = v;
    const metalDS = () => { const m = metal.clone(); m.side = THREE.DoubleSide; return m; };
    const dot = (cy, winH, winZ) => { M.sightY = cy; M.dotSight = true; M.winH = winH; M.winZ = winZ; };
    // Thin frames (pokobi: the frames were too thick, they hid the world round the window). Every dot sight's hood widens toward its front just
    // as the lines of sight through its window do while aiming (O.DOT_T), so its walls are seen exactly edge on and only the thin lip at its back
    // shows round the window; seen from the side it reads as a hood with a slight flare, as many are. The window (winH, its back at winZ), the
    // line of sight (cy) and so the aim and the gun's place while aiming are as before; only the frame is thinner and the hood shorter.
    //   hw x hh: the window's half sizes at its back (hh = winH); zr: its back; D: the hood's depth; t: the wall (and the lip round the window)
    const flare = (D, hh) => 1 + D * O.DOT_T / hh;
    const hoodT = (round, hw, hh, D, t, cy, zr, m, mIn) => {
      const f = flare(D, hh), tg = taper(f, round), zc = zr - D / 2;
      add(tg, m, hw + t, D, hh + t, 0, cy, zc, Math.PI / 2, 0, 0); // the outside
      add(tg, mIn, hw, D, hh, 0, cy, zc, Math.PI / 2, 0, 0); // the inside, matte and dark (seen only from the side)
      return f;
    };
    // the lip round the window at the back (what the eye sees of the frame), and the same at the front for the look from outside
    // (at the back, a narrow chamfer of brighter bare metal along the window's edge, as a machined frame has)
    const lipSq = (hw, hh, t, cy, zz, m, bev) => {
      const d = 0.0012;
      bx(2 * (hw + t), t, d, 0, cy + hh + t / 2, zz, m); bx(2 * (hw + t), t, d, 0, cy - hh - t / 2, zz, m);
      bx(t, 2 * hh, d, -(hw + t / 2), cy, zz, m); bx(t, 2 * hh, d, hw + t / 2, cy, zz, m);
      if (bev) { const c = t * 0.3, zb = zz + d / 2 + 0.0001; bx(2 * hw + 2 * c, c, 0.0002, 0, cy + hh + c / 2, zb, K.bevel); bx(2 * hw + 2 * c, c, 0.0002, 0, cy - hh - c / 2, zb, K.bevel); bx(c, 2 * hh, 0.0002, -(hw + c / 2), cy, zb, K.bevel); bx(c, 2 * hh, 0.0002, hw + c / 2, cy, zb, K.bevel); }
    };
    // (an ellipse with an elliptic hole, so the lip is equally thin all round even on the almond window)
    const ringE = (hw, hh, t) => { const sh = new THREE.Shape(); sh.absellipse(0, 0, hw + t, hh + t, 0, Math.PI * 2, false); const ho = new THREE.Path(); ho.absellipse(0, 0, hw, hh, 0, Math.PI * 2, true); sh.holes.push(ho); return new THREE.ShapeGeometry(sh, 64); };
    const lipRd = (hw, hh, t, cy, zz, m, back, bev) => {
      const o = new THREE.Mesh(ringE(hw, hh, t), m); o.position.set(0, cy, zz); if (back) o.rotation.y = Math.PI; g.add(o);
      if (bev) { const b = new THREE.Mesh(ringE(hw, hh, 0.3 * t), bev); b.position.set(0, cy, zz + 0.0001); g.add(b); }
      return o;
    };
    // the glass at depth dz inside the hood, sized to the hood there, so its edge never shows and its marks are the same size on any sight
    const glassAt = (round, hw, hh, dz, cy, zr, kind) => { const fg = flare(dz, hh); return glass(round, 2 * hw * fg, 2 * hh * fg, 0, cy, zr - dz, kind); };

    if (v === 'reddot') {
      // square, like the boxed sights: a hood round a square window, the battery on the right, two buttons on the left, the screws of the lip
      const W = 0.038, H = 0.034, D = 0.024, t = 0.0016, cy = y + 0.0165 + H / 2, zr = z + 0.015, hw = W / 2, hh = H / 2;
      bx(0.03, 0.012, 0.046, 0, y + 0.006, z + 0.002); // the mount
      const f = hoodT(false, hw, hh, D, t, cy, zr, metal, K.tubeIn);
      lipSq(hw, hh, t, cy, zr - 0.0006, metal, true); lipSq(hw * f, hh * f, t * f, cy, zr - D + 0.0006, metal);
      { const sl = Math.atan(O.DOT_T), yb = cy - (hh + t) * flare(D / 2, hh) - 0.0022; bx(0.03, 0.004, D, 0, yb, zr - D / 2, metal, -sl, 0, 0); } // the foot under the hood, along its floor (kept out of the window)
      const sx = (hw + t) * flare(0.012, hh);
      cx(0.0058, 0.008, sx + 0.0035, cy - 0.0085, zr - 0.012); cx(0.0043, 0.0018, sx + 0.0082, cy - 0.0085, zr - 0.012, K.ring); // the battery and its cap (under the line of the eye)
      for (const dz of [0.006, 0.016]) bx(0.0026, 0.0055, 0.0055, -((hw + t) * flare(dz, hh) + 0.0012), cy - 0.004, zr - dz, K.rubber); // the buttons
      for (const s of [-1, 1]) cx(0.0011, 0.0012, s * (hw + t + 0.0005), cy + hh * 0.6, zr - 0.003, K.ring); // the screws that hold the lip
      glassAt(false, hw, hh, D * 0.6, cy, zr, 'reddot');
      dot(cy, hh, zr);
    } else if (v === 'reflex') {
      // wide and low: a thin frame round a wide pane, the amber light at the back (no plate over it any more: any hood above the frame shows
      // over the window while aiming)
      const W = 0.052, H = 0.03, D = 0.009, t = 0.0015, cy = y + 0.0135 + H / 2, zr = z + 0.006, hw = W / 2, hh = H / 2;
      bx(0.036, 0.01, 0.042, 0, y + 0.005, z);
      const f = hoodT(false, hw, hh, D, t, cy, zr, metal, K.tubeIn);
      lipSq(hw, hh, t, cy, zr - 0.0006, metal, true); lipSq(hw * f, hh * f, t * f, cy, zr - D + 0.0006, metal);
      bx(0.0022, 0.0045, 0.0045, (hw + t) * f + 0.0012, cy - hh + 0.004, zr - 0.004, K.orange);
      glassAt(false, hw, hh, D * 0.6, cy, zr, 'reflex');
      dot(cy, hh, zr);
    } else if (v === 'holo') {
      // round: a short tube on a block, a thin lip at either end, the buttons on the side
      const R = 0.021, D = 0.026, t = 0.0016, cy = y + 0.018 + R, zr = z + 0.016;
      bx(0.032, 0.015, 0.044, 0, y + 0.0075, z + 0.003);
      const f = hoodT(true, R, R, D, t, cy, zr, metal, K.tubeIn);
      lipRd(R, R, t, cy, zr - 0.0004, metal, false, K.bevel); lipRd(R * f, R * f, t * f, cy, zr - D + 0.0004, metal, true);
      bx(0.004, 0.006, 0.006, -0.018, y + 0.008, z - 0.008, K.rubber); bx(0.004, 0.006, 0.006, -0.018, y + 0.008, z + 0.004, K.rubber);
      glassAt(true, R, R, D * 0.6, cy, zr, 'holo');
      dot(cy, R, zr);
    } else if (v === 'hunter') {
      // 猟師の照準器 (epic): an eye of horn and bone, the window almond-shaped, one fang over it, an amber stone that throbs
      const Rx = 0.03, Ry = 0.016, D = 0.022, t = 0.0016, cy = y + 0.022 + Ry, zr = z + 0.015;
      bx(0.03, 0.016, 0.05, 0, y + 0.008, z);
      for (const s of [-1, 1]) bx(0.006, 0.012, 0.012, s * 0.02, y + 0.013, z, K.bone, 0, 0, -s * 0.5); // the bone claws that hold it (under the window's corners)
      const f = hoodT(true, Rx, Ry, D, t, cy, zr, K.horn, K.horn);
      lipRd(Rx, Ry, t, cy, zr - 0.0004, K.horn); lipRd(Rx * f, Ry * f, t * f, cy, zr - D + 0.0004, K.horn, true);
      ring(Gm.torHair, (Rx + t) * f + 0.0006, (Ry + t) * f + 0.0006, 0, cy, zr - D, K.bone); // the bone rim round its front (fine: a thick one framed the window again)
      add(Gm.cone, K.bone, 0.0026, 0.01, 0.0026, 0, cy + (Ry + t) * f + 0.006, zr - D + 0.001, -0.3, 0, 0); // one fang over the eye
      const gem = add(Gm.oct, K.amber, 0.0045, 0.007, 0.0045, (Rx + t) * f + 0.006, cy + 0.007, zr - D * 0.7);
      M.pulse.push({ o: gem, s: 1, k: 0.22, w: 2.2 });
      glassAt(true, Rx, Ry, D * 0.6, cy, zr, 'hunter');
      dot(cy, Ry, zr);
    } else if (v === 'seer') {
      // 千里眼 (legendary): a navy and brass tube, a thin ring of four runes turning on its front, a small crystal floating above
      const R = 0.022, D = 0.022, t = 0.0016, cy = y + 0.02 + R, zr = z + 0.015;
      bx(0.03, 0.016, 0.05, 0, y + 0.008, z, K.brass);
      const f = hoodT(true, R, R, D, t, cy, zr, K.navy, K.navy);
      lipRd(R, R, t, cy, zr - 0.0004, K.brass); lipRd(R * f, R * f, t * f, cy, zr - D + 0.0004, K.brass, true);
      const r1 = new THREE.Group(); r1.position.set(0, cy, zr - D - 0.002); g.add(r1);
      const rr = (R + t) * f + 0.003;
      ring(Gm.torHair, rr, rr, 0, 0, 0, K.rune, r1);
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.785; bx(0.0016, 0.0036, 0.0016, Math.cos(a) * rr, Math.sin(a) * rr, 0, K.cyanDim, 0, 0, a, r1); }
      M.spin.push({ o: r1, w: 0.5 });
      cyv(0.0016, 0.006, 0, cy + (R + t) * f + 0.002, zr - D * 0.8, K.brass);
      const cr = add(Gm.oct, K.cyanDim, 0.0032, 0.006, 0.0032, 0, cy + (R + t) * f + 0.0105, zr - D * 0.8);
      M.pulse.push({ o: cr, s: 1, k: 0.12, w: 1.6, bob: 0.0015, y0: cr.position.y, spin: 1.2 });
      glassAt(true, R, R, D * 0.6, cy, zr, 'seer');
      dot(cy, R, zr);
    } else if (v === 'god') {
      // 神の眼 (mythic): a gold tube with three short rays round its front and a gem that breathes light over it
      const R = 0.023, D = 0.022, t = 0.0016, cy = y + 0.022 + R, zr = z + 0.015;
      bx(0.032, 0.018, 0.052, 0, y + 0.009, z, K.gold);
      for (const s of [-1, 1]) bx(0.006, 0.008, 0.03, s * 0.017, y + 0.021, z, K.gold, 0, 0, s * 0.3);
      const f = hoodT(true, R, R, D, t, cy, zr, K.gold, K.goldIn);
      lipRd(R, R, t, cy, zr - 0.0004, K.gold); lipRd(R * f, R * f, t * f, cy, zr - D + 0.0004, K.gold, true);
      ring(Gm.torHair, (R + t) * f + 0.0005, (R + t) * f + 0.0005, 0, cy, zr - D, K.gold);
      for (const a of [Math.PI / 2, Math.PI / 6, Math.PI * 5 / 6]) { // three short rays: up, and up to either side
        const L = a === Math.PI / 2 ? 0.011 : 0.007, rr = (R + t) * f + 0.003 + L / 2;
        add(Gm.cone, K.gold, 0.0024, L, 0.0024, Math.cos(a) * rr, cy + Math.sin(a) * rr, zr - D + 0.001, 0, 0, a - Math.PI / 2);
      }
      const gem = add(Gm.oct, K.gem, 0.0034, 0.0058, 0.0034, 0, cy + (R + t) * f + 0.0165, zr - D - 0.002);
      M.pulse.push({ o: gem, s: 1, k: 0.25, w: 1.8, spin: 0.8 });
      glassAt(true, R, R, D * 0.6, cy, zr, 'god');
      dot(cy, R, zr);
    } else if (O.PIPK[v] !== undefined) {
      buildScope(ctx, v, { add, bx, cz, cx, cyv, ring, Gm, K });
    } else if (v === 'x8') {
      buildX8(ctx, { add, bx, cz, cx, cyv, ring, Gm, K });
    }
  };

  // rings on the rail for a tube: a base, the ring, the bolts
  const rings = (h, r, cy, zs, m) => {
    const { bx, cz } = h, K = h.K;
    for (const zz of zs) {
      bx(0.034, 0.012, 0.03, 0, h.y + 0.006, zz, m || K.tube);
      bx(0.012, cy - r - h.y - 0.008, 0.024, 0, (cy - r + h.y + 0.012) / 2, zz, m || K.tube);
      cz(r * 1.2, 0.024, 0, cy, zz, K.ring);
      for (const sx of [-1, 1]) bx(0.006, 0.014, 0.014, sx * r * 1.28, cy - r * 0.55, zz, m || K.tube);
    }
  };
  const lensAt = (ctx, M, r, cy, zz) => {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(r, 48), ctx.pipMat);
    lens.position.set(0, cy, zz); lens.renderOrder = 5; ctx.g.add(lens);
    M.pipLens = lens; M.lensZ = zz; M.lensR = r; M.sightY = cy; M.pip = true; M.scopeOptic = true;
  };

  function buildScope(ctx, v, h) {
    const { M } = ctx, y = ctx.y, z = ctx.z, { bx, cz, cx, cyv, add, Gm, K } = h; h.y = y;
    M.scopeKind = v; M.pipKind = O.PIPK[v]; M.lensQ = O.LENS_Q[v];
    if (v === 'x2') {
      // 2x (common): a compact prism sight: a squared body on its own mount, a short hood in front, an amber fibre along the top
      const H = 0.04, L = 0.1, cy = y + 0.012 + H / 2, ly = cy + 0.002;
      bx(0.034, 0.012, 0.08, 0, y + 0.006, z, K.tube);
      bx(0.04, H, L, 0, cy, z, K.tube);
      bx(0.03, 0.01, L * 0.94, 0, cy + H / 2 + 0.004, z, K.tube);
      for (const s of [-1, 1]) bx(0.008, 0.008, L * 0.94, s * 0.017, cy + H / 2 - 0.001, z, K.tube, 0, 0, s * 0.8);
      cz(0.0028, L * 0.72, 0, cy + H / 2 + 0.0105, z, K.amber);
      cz(0.019, 0.026, 0, ly, z - L / 2 - 0.012, K.tube); cz(0.0175, 0.003, 0, ly, z - L / 2 - 0.022, K.glassDark);
      cz(0.0162, 0.024, 0, ly, z + L / 2 + 0.011, K.tube); cz(0.0168, 0.01, 0, ly, z + L / 2 + 0.026, K.rubber); // (the eyecup a thin ring round the lens while aiming)
      bx(0.006, 0.012, 0.016, 0.023, cy + 0.006, z - 0.01, K.ring); // the windage cap
      lensAt(ctx, M, 0.0155, ly, z + L / 2 + 0.0325);
    } else if (v === 'x25') {
      // 2.5x (uncommon): a slim tube with a red illumination knob on the left
      const r = 0.0155, len = 0.16, cy = y + 0.022 + r;
      rings(h, r, cy, [z - len * 0.22, z + len * 0.22]);
      cz(r, len, 0, cy, z, K.tube);
      cz(r * 1.42, 0.05, 0, cy, z - len / 2 - 0.02, K.tube); cz(r * 1.5, 0.008, 0, cy, z - len / 2 - 0.048, K.ring); cz(r * 1.35, 0.003, 0, cy, z - len / 2 - 0.046, K.glassDark);
      cz(r * 1.3, 0.04, 0, cy, z + len / 2 + 0.014, K.tube); cz(r * 1.36, 0.016, 0, cy, z + len / 2 + 0.04, K.rubber); // (the eyecup a thin ring round the lens while aiming)
      cx(r * 0.75, 0.014, -(r + 0.007), cy, z + len * 0.12); cx(r * 0.45, 0.003, -(r + 0.0145), cy, z + len * 0.12, K.red);
      cyv(r * 0.5, 0.014, 0, cy + r + 0.006, z - len * 0.06, K.ring); cyv(r * 0.42, 0.006, 0, cy + r + 0.016, z - len * 0.06, K.rubber);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; bx(0.0035, 0.0035, 0.026, Math.cos(a) * r * 1.13, cy + Math.sin(a) * r * 1.13, z + len * 0.32, K.rubber, 0, 0, a); }
      lensAt(ctx, M, r * 1.25, cy, z + len / 2 + 0.05);
    } else if (v === 'x3') {
      // マークスマンスコープ 3x (rare): a sand-coloured tube, a tall turret marked for the drop, a flip cap standing open, a throw lever
      const r = 0.019, len = 0.21, cy = y + 0.022 + r;
      rings(h, r, cy, [z - len * 0.2, z + len * 0.2]);
      cz(r, len, 0, cy, z, K.tan);
      cz(r * 1.5, 0.07, 0, cy, z - len / 2 - 0.025, K.tan); cz(r * 1.58, 0.01, 0, cy, z - len / 2 - 0.058, K.tube); cz(r * 1.42, 0.003, 0, cy, z - len / 2 - 0.056, K.glassDark);
      cz(r * 1.5, 0.004, 0, cy + r * 1.5 * 2 + 0.003, z - len / 2 - 0.066, K.tube); bx(0.006, r * 1.5 + 0.004, 0.004, 0, cy + r * 1.5 + 0.002, z - len / 2 - 0.066, K.tube);
      cyv(r * 0.62, 0.012, 0, cy + r + 0.004, z - len * 0.05, K.tube); cyv(r * 0.55, 0.03, 0, cy + r + 0.024, z - len * 0.05, K.tan);
      for (let i = 0; i < 3; i++) cyv(r * 0.57, 0.0018, 0, cy + r + 0.014 + i * 0.008, z - len * 0.05, K.white);
      cyv(r * 0.5, 0.005, 0, cy + r + 0.041, z - len * 0.05, K.tube);
      cx(r * 0.5, 0.02, r + 0.01, cy, z - len * 0.05, K.tan);
      cz(r * 1.3, 0.05, 0, cy, z + len / 2 + 0.02, K.tan); cz(r * 1.38, 0.016, 0, cy, z + len / 2 + 0.05, K.rubber); // (the eyecup a thin ring round the lens while aiming)
      bx(0.004, 0.024, 0.006, r * 1.3 + 0.004, cy + 0.01, z + len * 0.36, K.tube, 0, 0, -0.3);
      lensAt(ctx, M, r * 1.25, cy, z + len / 2 + 0.062);
    } else {
      // 4x (rare): the classic long black tube: ring mounts, bells front and back, the magnification ring, turrets and a parallax knob
      const len = 0.27, r = 0.021, cy = y + 0.02 + r;
      rings(h, r, cy, [z - len * 0.2, z + len * 0.2]);
      cz(r, len, 0, cy, z, K.tube);
      cz(r * 1.55, 0.08, 0, cy, z - len / 2 - 0.02, K.tube); cz(r * 1.64, 0.014, 0, cy, z - len / 2 - 0.066, K.ring);
      cz(r * 1.5, 0.05, 0, cy, z - len / 2 - 0.1, K.rubber); cz(r * 1.42, 0.004, 0, cy, z - len / 2 - 0.058, K.glassDark);
      cz(r * 1.3, 0.052, 0, cy, z + len / 2 + 0.016, K.tube); cz(r * 1.45, 0.02, 0, cy, z + len / 2 + 0.048, K.rubber);
      cz(r * 1.14, 0.05, 0, cy, z + len * 0.3, K.ring);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; bx(0.004, 0.004, 0.034, Math.cos(a) * r * 1.15, cy + Math.sin(a) * r * 1.15, z + len * 0.3, K.rubber, 0, 0, a); }
      cyv(r * 0.62, 0.012, 0, cy + r + 0.004, z - len * 0.06, K.ring); cyv(r * 0.5, 0.022, 0, cy + r + 0.017, z - len * 0.06, K.tube); cyv(r * 0.52, 0.006, 0, cy + r + 0.03, z - len * 0.06, K.rubber);
      cx(r * 0.6, 0.012, r + 0.004, cy, z - len * 0.06, K.ring); cx(r * 0.48, 0.022, r + 0.017, cy, z - len * 0.06, K.tube);
      cx(r * 0.5, 0.012, -(r * 1.5) - 0.004, cy, z - len / 2 - 0.02, K.tube); cx(r * 0.42, 0.02, -(r * 1.5) - 0.014, cy, z - len / 2 - 0.02, K.rubber);
      lensAt(ctx, M, r * 1.3, cy, z + len / 2 + 0.066);
    }
  }

  function buildX8(ctx, h) {
    // 8x (epic, sniper rifles only): a long heavy scope on a cantilever mount: a big coated objective under a long shade, gold bands, a large focus
    // wheel, an illumination dial that glows, a bubble level, tall turrets with a gold cap. Through it the screen goes black round the eyepiece (ui.js).
    const { M } = ctx, y = ctx.y, z = ctx.z, { bx, cz, cx, cyv, Gm, K, add } = h; h.y = y;
    const r = 0.026, len = 0.36, cy = y + 0.026 + r;
    M.scopeKind = 'x8'; M.scopeOptic = true; M.pip = false;
    bx(0.036, 0.014, 0.16, 0, y + 0.007, z + 0.03, K.tube); bx(0.03, 0.006, 0.05, 0, y + 0.017, z - 0.07, K.ring);
    rings(h, r, cy, [z - len * 0.16, z + len * 0.2]);
    for (const zz of [z - len * 0.16, z + len * 0.2]) cz(r * 1.24, 0.006, 0, cy, zz, K.gold);
    cz(r, len, 0, cy, z, K.tube);
    cz(r * 1.62, 0.09, 0, cy, z - len / 2 - 0.03, K.tube); cz(r * 1.7, 0.012, 0, cy, z - len / 2 - 0.074, K.gold);
    cz(r * 1.58, 0.08, 0, cy, z - len / 2 - 0.12, K.rubber); cz(r * 1.66, 0.006, 0, cy, z - len / 2 - 0.16, K.gold);
    cz(r * 1.5, 0.003, 0, cy, z - len / 2 - 0.077, K.coat);
    for (const dz of [-0.35, 0.36]) cz(r * 1.03, 0.006, 0, cy, z + len * dz, K.gold);
    cz(r * 1.14, 0.05, 0, cy, z + len * 0.3, K.ring);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; bx(0.004, 0.004, 0.034, Math.cos(a) * r * 1.15, cy + Math.sin(a) * r * 1.15, z + len * 0.3, K.rubber, 0, 0, a); }
    bx(0.002, 0.008, 0.006, 0, cy + r * 1.16 + 0.003, z + len * 0.3 - 0.012, K.white);
    // turrets: elevation (tall, gold cap, marks), windage
    const tz = z - len * 0.04;
    cyv(r * 0.72, 0.012, 0, cy + r + 0.004, tz, K.ring); cyv(r * 0.62, 0.03, 0, cy + r + 0.024, tz, K.tube);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; bx(0.0018, 0.008, 0.0018, Math.cos(a) * r * 0.63, cy + r + 0.026, tz + Math.sin(a) * r * 0.63, K.white, 0, -a, 0); }
    cyv(r * 0.64, 0.008, 0, cy + r + 0.043, tz, K.gold);
    cx(r * 0.62, 0.012, r + 0.004, cy, tz, K.ring); cx(r * 0.52, 0.026, r + 0.021, cy, tz, K.tube); cx(r * 0.54, 0.006, r + 0.036, cy, tz, K.gold);
    // the big focus wheel on the left, ribbed, a gold hub
    cx(r * 0.4, 0.014, -(r + 0.006), cy, tz, K.tube); cx(r * 1.3, 0.008, -(r + 0.016), cy, tz, K.tube);
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; bx(0.01, 0.003, 0.003, -(r + 0.016), cy + Math.sin(a) * r * 1.3, tz + Math.cos(a) * r * 1.3, K.rubber, a, 0, 0); }
    cx(r * 0.45, 0.004, -(r + 0.022), cy, tz, K.gold);
    // the illumination dial (glowing red) behind it, a bubble level at the back
    cx(r * 0.55, 0.012, -(r + 0.006), cy, z + len * 0.16, K.tube); cx(r * 0.28, 0.002, -(r + 0.0128), cy, z + len * 0.16, K.red);
    cz(0.0032, 0.012, r * 1.4, cy - r * 0.7, z + len * 0.2 + 0.018, K.green);
    // the eyepiece
    cz(r * 1.35, 0.06, 0, cy, z + len / 2 + 0.02, K.tube); cz(r * 1.5, 0.024, 0, cy, z + len / 2 + 0.06, K.rubber);
    add(Gm.circle, K.glassDark, r * 1.3, r * 1.3, 1, 0, cy, z + len / 2 + 0.073);
    M.lensZ = z + len / 2 + 0.074; M.lensR = r * 1.3; M.sightY = cy;
  }

  // the moving parts (the turning rings, the throbbing stones) and the reticles that live
  O.tick = function (model, dt, t) {
    for (const k in glassMats) glassMats[k].uniforms.uTime.value = t;
    if (!model) return;
    if (model.spin) for (const s of model.spin) s.o.rotation.z += s.w * dt;
    if (model.pulse) for (const p of model.pulse) {
      p.o.scale.x = p.o.scale.x / (p.cur || 1); p.o.scale.y = p.o.scale.y / (p.cur || 1); p.o.scale.z = p.o.scale.z / (p.cur || 1);
      p.cur = 1 + p.k * Math.sin(t * p.w); p.o.scale.multiplyScalar(p.cur);
      if (p.bob) p.o.position.y = p.y0 + Math.sin(t * p.w) * p.bob;
      if (p.spin) p.o.rotation.y += p.spin * dt;
    }
  };

  // ---- the 8x eyepiece (ui.js scope): the reticle only (a fine cross thickening into posts, a few mil dots, a lit centre) and the rangefinder's
  // small readout under it; nothing else on the glass
  O.x8Svg = function () {
    const dots = [];
    // (one unit is about 4 px on a 900 px screen: posts about 5 px, the fine cross 1 px, mil dots and the lit centre about 4 px across)
    for (let i = 1; i <= 3; i++) { const d = i * 10; for (const [x, yy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) dots.push(`<circle cx="${x}" cy="${yy}" r="0.5"/>`); }
    return `<svg viewBox="-100 -100 200 200" xmlns="http://www.w3.org/2000/svg">
<g fill="#050505" stroke="none">
<rect x="-100" y="-0.65" width="58" height="1.3"/><rect x="42" y="-0.65" width="58" height="1.3"/><rect x="-0.65" y="42" width="1.3" height="58"/><rect x="-0.65" y="-100" width="1.3" height="58"/>
${dots.join('')}
</g>
<g stroke="#050505" stroke-width="0.26"><line x1="-42" y1="0" x2="42" y2="0"/><line x1="0" y1="-42" x2="0" y2="42"/></g>
<circle r="0.5" fill="#ff2a18"/>
<text class="x8rng" x="0" y="70" text-anchor="middle" font-family="monospace" font-size="5.5" fill="#ffb040" fill-opacity="0.8">--- m</text>
</svg>`;
  };
})();
