'use strict';
// Effects made of meshes and shaders, for what point particles alone cannot show: ground areas drawn to the exact radius their
// hit test uses (a bright rim right on it), a curling wave that travels, domes that swell out to a radius, pillars of light,
// sweeping slashes, spikes that burst from the floor, boiling fireballs.
// Every effect runs on game time (FX.update's dt), so a hit timed from the same numbers lands exactly when the picture says it does.
// The one-shot effects (wave, nova, pillar, slash, spikes, ...) take only positions, directions and numbers: co-op replays them by name
// on the other screens (coop/fxsync.js). Areas belong to zones / auras, which every screen already builds on its own.
(function () {
  const VX = (G.vfx = {});
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  let scene = null;
  const live = [];                 // running effects: { update(dt) -> false when finished, dispose() }
  const TIME = { value: 0 };       // one clock (game time) shared by every material made here
  const FOG = { d: { value: 0.02 }, c: { value: new THREE.Color(0) } };
  const warmMeshes = [];           // one mesh per material kind, shown for a moment while the shaders compile

  // ---------------- GLSL ----------------
  const NOISE = `
    float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return v; }
    float fbm3(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.11 + vec2(1.3, 7.7); a *= 0.5; } return v; }
  `;
  const FOG_U = 'uniform float uFogD; uniform vec3 uFogC; varying float vDepth;';
  const fogAdd = 'float fogv = exp(-uFogD * uFogD * vDepth * vDepth);';
  function mk(vs, fs, uni, o) {
    return new THREE.ShaderMaterial(Object.assign({
      uniforms: Object.assign({ uT: TIME, uFogD: FOG.d, uFogC: FOG.c }, uni),
      vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false,
    }, o || {}));
  }
  const col3 = (c) => new THREE.Color(c);
  const LIT = { value: 1 };        // how light the place is (FX.setLit): what dust, frost, water and smoke are seen by
  const tone = (c, out) => (G.fx && G.fx.tone ? G.fx.tone(c, out) : (out || new THREE.Color()).set(c));
  // (premultiplied: matter hides what is behind it by its alpha, light is added)
  const premul = (m) => { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation; return m; };

  // ================================================================ ground areas
  // kinds: the pattern inside. The rim's outer edge is exactly r.
  const AREA_K = { fire: 0, poison: 1, smoke: 2, heal: 3, holy: 4, frost: 5, gravity: 6, whirl: 7, grasp: 8, arrowrain: 9, acid: 10, web: 11, blood: 12, shock: 13, dark: 14, water: 15, mark: 16 };
  // the colours a caller may change (o.col: [inside, edge]): they tint the edge and the faint light of a kind, never its matter
  const AREA_COL = { // [inside, edge]
    fire: [0xff6a10, 0xffa040], poison: [0x6a7a28, 0x8a9a40], smoke: [0x6a6a6a, 0xa0a0a0], heal: [0xffe0a0, 0xffe8c0], holy: [0xffe0a0, 0xfff0d0],
    frost: [0xc8dcec, 0xe8f2fa], gravity: [0x5a5048, 0x8a8070], whirl: [0x4a6670, 0xb0c8d0], grasp: [0x30202a, 0x6a4a50], arrowrain: [0xd8c8a0, 0xe8dcc0],
    acid: [0x8a9a20, 0xb0b850], web: [0xe0e0d8, 0xffffff], blood: [0x900818, 0xc03030], shock: [0x9ab8e0, 0xe0ecff], dark: [0x302830, 0x7a6a78], water: [0x4a6670, 0xb0c8d0], mark: [0x9a2a1a, 0xc04030],
  };
  const AREA_VS = `uniform float uS; varying vec2 vP; ${FOG_U.replace('uniform float uFogD; uniform vec3 uFogC; ', '')}
    void main() { vP = position.xz * uS; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  // Each kind is a thing lying on the floor, not a disc of colour: burning ground, a pool of gas or sludge, hoarfrost, churning water,
  // black ooze, blood, a pool of warm light. Drawn premultiplied: the matter hides the floor by its alpha, what glows is added.
  // Its edge reads where the hit test's radius is: the matter ends there, a little ragged, with an edge of its own (a wet lip, frost
  // crystals, a line of embers), never outside r.
  const AREA_FS = `uniform float uT; uniform float uR; uniform float uA; uniform float uK; uniform float uSeed; uniform float uFlash; uniform float uLit;
    uniform vec3 uC1; uniform vec3 uC2; ${FOG_U} varying vec2 vP;
    ${NOISE}
    float glint(vec2 p, float t) { return smoothstep(0.8, 0.95, vnoise(p * 3.0 + t * 0.3)) * smoothstep(0.62, 0.92, vnoise(p * 7.3 - t * 0.21)); }
    void main() {
      float d = length(vP);
      if (d > uR + 0.3) discard;
      float t = uT + uSeed * 37.0;
      vec2 q = vP + uSeed * 13.0;
      float ang = atan(vP.y, vP.x);
      float e = clamp(d / max(uR, 0.01), 0.0, 1.0);
      float rag = vnoise(vec2(ang * max(uR, 0.5) * 1.7 + uSeed * 9.0, 1.3)) * 0.06 + vnoise(vec2(ang * max(uR, 0.5) * 5.0, 7.0)) * 0.03;   // (at most 0.15 m inside r)
      float inside = 1.0 - smoothstep(uR - 0.06 - rag, uR - 0.005, d);            // (the matter ends a little ragged, inside r)
      float ex = (d - (uR - 0.08 - rag * 0.6)) / 0.06, edge = exp(-ex * ex);       // (its own edge, just inside where it ends)
      vec3 body = vec3(0.0), em = vec3(0.0); float ba = 0.0;
      int k = int(uK + 0.5);
      if (k == 0) {                    // fire: the ground burning - scorched black, embers along its cracks, a ragged burning edge
        float n = fbm(q * 0.55 + vec2(0.0, -t * 0.2)), cr = abs(fbm(q * 1.25) - 0.5), crack = 1.0 - smoothstep(0.0, 0.045, cr);
        float heat = clamp(n * 1.35 - 0.38 + crack * 0.5, 0.0, 1.2) * (0.65 + 0.35 * sin(t * 3.1 + n * 11.0));
        body = vec3(0.028, 0.02, 0.015); ba = inside * (0.5 + 0.3 * n);
        vec3 ember = mix(vec3(0.45, 0.05, 0.0), vec3(1.0, 0.42, 0.07), smoothstep(0.35, 0.95, heat));
        em = ember * (crack * 0.7 + smoothstep(0.6, 1.0, heat) * 0.5) * inside + mix(uC2, vec3(1.0, 0.45, 0.1), 0.5) * edge * 0.55 * (0.4 + 0.8 * n);
      } else if (k == 1 || k == 10) {  // poison: a murk of gas lying low, slowly turning; acid: a pool of sludge that fizzes
        float n = fbm(q * 0.45 + t * vec2(0.11, 0.07)), n2 = fbm(q * 1.3 - t * vec2(0.05, 0.09));
        float b = vnoise(q * 2.4 + vec2(0.0, t * 0.6)), bub = smoothstep(0.8, 0.86, b) * (1.0 - smoothstep(0.88, 0.93, b));
        if (k == 1) { body = mix(vec3(0.15, 0.155, 0.07), vec3(0.3, 0.3, 0.14), n) * uLit; ba = inside * (0.1 + 0.42 * smoothstep(0.42, 0.8, n2) * smoothstep(0.25, 0.6, n)) + edge * 0.18 * inside; body = mix(body, vec3(0.07, 0.08, 0.03) * uLit, edge * 0.5); }
        else { body = mix(vec3(0.09, 0.09, 0.03), vec3(0.19, 0.18, 0.07), n) * uLit; body = mix(body, vec3(0.04, 0.04, 0.015) * uLit, bub + edge * 0.6); ba = inside * (0.72 + 0.15 * n); em = vec3(0.55, 0.56, 0.36) * glint(q, t) * 0.45 * uLit * inside; }
      } else if (k == 2) {             // smoke: a grey murk on the floor
        float n = fbm(q * 0.35 + vec2(t * 0.1, -t * 0.07)), n2 = fbm(q * 1.1 - t * 0.12);
        body = mix(vec3(0.32), vec3(0.5), n) * uLit; ba = inside * (0.22 + 0.3 * n + 0.12 * n2);
      } else if (k == 3 || k == 4) {   // heal / holy: a pool of warm pale-gold light on the floor, mottled as light through drifting dust,
        // brightest along its edge in one unbroken line (where to stand reads at a glance, and nothing like the danger's red or murk)
        float m = fbm(q * 0.6 + vec2(t * 0.07, -t * 0.05)) * 0.6 + fbm(q * 2.1 + t * 0.1) * 0.4;
        float px = max(fwidth(d), 0.003), rw = max(0.06, px * 1.8), rx2 = (d - (uR - 0.07)) / rw;
        float rimL = exp(-rx2 * rx2) * (0.85 + 0.15 * m);
        float pool = (k == 3 ? 0.13 : 0.19) * (0.7 + 0.3 * smoothstep(0.2, 0.8, m)) * (1.0 - 0.25 * e * e);
        float halo = exp(min(d - uR, 0.0) / 0.4) * (k == 3 ? 0.12 : 0.16);
        em = mix(uC1, vec3(1.0, 0.86, 0.58), 0.5) * ((pool + halo) * inside + rimL * (k == 3 ? 0.55 : 0.7));
      } else if (k == 5) {             // frost: hoarfrost, feathery and grainy, thicker in its middle, crystals at its edge, a few glints
        float f = 1.0 - abs(fbm(q * 2.1) * 2.0 - 1.0), f2 = fbm(q * 6.5), f3 = 1.0 - abs(fbm(q * 9.0 + 3.0) * 2.0 - 1.0);
        float dens = smoothstep(0.58, 1.05, f * 0.55 + f2 * 0.35 + f3 * 0.3 + (1.0 - e) * 0.22) * smoothstep(0.3, 0.6, fbm(q * 0.7 + 4.0));
        body = vec3(0.6, 0.64, 0.68) * uLit * (0.75 + 0.4 * f2); ba = inside * (0.04 + 0.5 * dens) + edge * inside * 0.16 * f3;
        em = vec3(0.7, 0.78, 0.86) * step(0.985, h21(floor(q * 38.0))) * 0.5 * uLit * inside;
      } else if (k == 6) {             // gravity: grit and dust dragged in, curling toward a dark pit in the middle
        float s = sin(ang * 3.0 + log(d + 0.6) * 5.5 + t * 4.0 + fbm(q * 0.8) * 2.0), streak = smoothstep(0.35, 1.0, s) * smoothstep(0.08, 0.45, e);
        float pit = 1.0 - smoothstep(0.0, max(0.6, uR * 0.22), d);
        body = mix(vec3(0.33, 0.31, 0.28) * uLit * (0.7 + 0.5 * fbm(q * 2.0)), vec3(0.008), pit);
        ba = inside * max(0.12 + 0.42 * streak * (0.5 + 0.6 * fbm(q * 1.6 - t * 0.3)), pit * 0.88);
      } else if (k == 7 || k == 15) {  // whirl / water: dark churned water, foam in streaks, glints
        float spin = k == 7 ? 1.0 : 0.15;
        float s = sin(ang * 4.0 + d * 0.9 * spin - t * 4.0 * spin + fbm(q * 0.6) * 3.0), n = fbm(q * 0.7 + vec2(t * 0.3, 0.0));
        float foam = smoothstep(0.78, 1.05, s * 0.5 + n * 0.75) * smoothstep(0.35, 0.8, fbm(q * 3.0 - t));
        body = mix(mix(vec3(0.035, 0.05, 0.055), vec3(0.08, 0.1, 0.105), n) * (0.6 + 0.5 * uLit), vec3(0.55, 0.58, 0.58) * uLit, foam);
        ba = inside * (0.72 + 0.2 * foam) * (k == 15 ? (0.6 + 0.4 * (1.0 - e)) : 1.0) + edge * inside * 0.2;
        em = vec3(0.5, 0.56, 0.58) * glint(q, t) * 0.4 * uLit * inside;
      } else if (k == 8 || k == 14) {  // grasp / dark: black ooze, heaving, with a dull sheen on its ridges
        float n = fbm(q * 0.7 + vec2(t * 0.08, -t * 0.05)), ten = smoothstep(0.55, 0.8, fbm(vec2(ang * 3.0, d * 0.7 - t * 0.6)));
        body = vec3(0.012, 0.01, 0.012) + vec3(0.06, 0.055, 0.058) * ten * uLit; ba = inside * (0.62 + 0.22 * n + 0.1 * ten);
        em = uC2 * (ten * 0.05 + edge * 0.12) * inside;
      } else if (k == 9) {             // arrow rain: the ground scuffed and dusty where the arrows fall, a faint mark at its edge
        float n = fbm(q * 0.9);
        body = vec3(0.42, 0.39, 0.34) * uLit; ba = inside * 0.12 * (0.4 + n) + edge * inside * 0.25;
        em = uC2 * edge * 0.08;
      } else if (k == 11) {            // web: grey strands, sagging and broken in places
        float rad = smoothstep(0.975, 1.0, abs(cos(ang * 7.0 + vnoise(vec2(d * 1.3, 0.0)) * 0.7)));
        float circ = smoothstep(0.93, 1.0, abs(sin(d * 2.4 + vnoise(vec2(ang * 4.0, 0.0)) * 1.2)));
        body = vec3(0.55, 0.54, 0.52) * uLit; ba = inside * 0.6 * max(rad, circ) * smoothstep(0.2, 0.55, vnoise(q * 1.7));
      } else if (k == 12) {            // blood: a pool, dark, thick, with a wet sheen and a darker lip
        float n = fbm(q * 0.5 + vec2(t * 0.03, 0.0)), sw = 0.5 + 0.5 * sin(ang * 2.0 - t * 1.2 + d * 0.5 + fbm(q * 0.5) * 4.0);
        body = mix(vec3(0.022, 0.0015, 0.0015), vec3(0.055, 0.004, 0.003), n * (0.6 + 0.4 * sw)) * (0.55 + 0.45 * uLit);
        body = mix(body, vec3(0.012, 0.001, 0.001), edge * 0.7); ba = inside * (0.82 + 0.1 * n);
        em = vec3(0.5, 0.18, 0.16) * glint(q, t) * 0.4 * uLit * inside;
      } else if (k == 16) {            // mark: a ring daubed on the ground under its mark in red earth, smeared, a little wet (not a light)
        float n = fbm(q * 1.4), br = fbm(vec2(ang * max(uR, 0.5) * 2.5, d * 6.0) + uSeed * 5.0);
        float band = smoothstep(uR * 0.62, uR * 0.74, d + (n - 0.5) * 0.12) * (1.0 - smoothstep(uR * 0.86, uR * 0.98, d + (n - 0.5) * 0.12));
        float dab = band * smoothstep(0.32, 0.6, br) + inside * 0.08 * smoothstep(0.55, 0.8, n);
        body = mix(vec3(0.16, 0.025, 0.015), vec3(0.3, 0.05, 0.03), n) * (0.55 + 0.45 * uLit); ba = clamp(dab, 0.0, 1.0) * 0.85;
        em = mix(uC1, vec3(0.8, 0.12, 0.06), 0.5) * dab * 0.12;
      } else if (k == 13) {            // shock: thin arcs crawling over the floor, scorching it
        float f1 = abs(fbm(q * 1.2 + vec2(t * 3.0, -t * 2.0)) - 0.5), f2 = abs(fbm(q * 2.3 - vec2(t * 4.0, t * 1.0)) - 0.5);
        float arcs = (1.0 - smoothstep(0.0, 0.01, f1)) + (1.0 - smoothstep(0.0, 0.007, f2)) * 0.6;
        float on = step(0.35, fract(sin(floor(t * 14.0) * 12.9898 + uSeed * 7.0) * 43758.5453));
        body = vec3(0.025, 0.022, 0.02); ba = inside * 0.16 * (0.6 + fbm(q));
        em = mix(uC1, vec3(1.0), 0.65) * arcs * on * 1.3 * inside + uC2 * edge * 0.1;
      }
      // its edge, readable from afar on any floor: what it is made of gathers along where it ends - a settled lip (sediment, tar,
      // congealed blood, thick rime, a ridge of grit, a line of foam, a scorched ring), never thinner than two pixels; wet kinds catch
      // the light in a thin sheen just inside it. A warm light rim is only for the grounds that help (heal, holy).
      float pxa = max(fwidth(d), 0.003), lw = max(k == 1 ? 0.16 : 0.09, pxa * (k == 1 ? 4.0 : 2.5)), lx = (d - (uR - lw * 0.9 - rag * 0.5)) / lw;
      float lip = exp(-lx * lx) * inside * (0.75 + 0.25 * vnoise(vec2(ang * max(uR, 0.5) * 3.0, 9.0 + uSeed)));
      float sx = (d - (uR - lw * 2.3 - rag * 0.5)) / max(lw * 0.45, pxa * 1.2), sheen = exp(-sx * sx) * inside;
      vec3 lc = body, le = vec3(0.0); float la = 0.0, ls = 0.0;
      if (k == 1) { lc = vec3(0.075, 0.08, 0.025) * (0.6 + 0.6 * uLit); la = 0.8; ls = 0.5; }            // poison: a dark sediment where the murk settles
      else if (k == 10) { lc = vec3(0.035, 0.035, 0.01); la = 0.88; ls = 0.8; }                          // acid: a dark wet lip
      else if (k == 2) { lc = vec3(0.1) * uLit; la = 0.55; }                                              // smoke: a ring of soot
      else if (k == 5) { lc = vec3(0.8, 0.84, 0.88) * uLit; la = 0.75; }                                   // frost: rime thickest at its rim
      else if (k == 6) { lc = vec3(0.09, 0.085, 0.075); la = 0.8; }                                       // gravity: a ridge of grit dragged up
      else if (k == 7 || k == 15) { lc = vec3(0.62, 0.65, 0.65) * uLit; la = 0.65; }                       // water: a line of foam
      else if (k == 8 || k == 14) { lc = vec3(0.008); la = 0.88; ls = 1.0; le = uC2 * 0.12; }            // dark: a lip of tar, a dull sheen
      else if (k == 9) { lc = vec3(0.14, 0.125, 0.11) * uLit; la = 0.6; }                                // arrow rain: the ground scuffed dark
      else if (k == 11) { lc = vec3(0.6, 0.59, 0.56) * uLit; la = 0.75; }                                 // web: its anchor strands
      else if (k == 12) { lc = vec3(0.012, 0.001, 0.001); la = 0.92; ls = 0.7; }                          // blood: a congealed lip
      else if (k == 13) { lc = vec3(0.02); la = 0.8; le = mix(uC1, vec3(1.0), 0.5) * 0.07; ls = 0.5; }            // shock: a scorched ring
      else if (k == 0) { la = 0.0; }
      if (la > 0.0) { body = mix(body, lc, lip); ba = max(ba, lip * la); em += le * lip + vec3(0.5, 0.5, 0.46) * ls * sheen * 0.16 * (0.35 + uLit); }
      // (poison: a dried lip that comes and goes, nearer and further from the edge, as the edge of a spill)
      if (k == 1) { float bk = vnoise(vec2(ang * max(uR, 0.5) * 1.1 + uSeed * 5.0, 2.0)), bk2 = vnoise(vec2(ang * max(uR, 0.5) * 3.7 - uSeed * 3.0, 6.0));
        float cw = max(lw * (0.2 + 0.8 * bk2), pxa * 1.4), cx2 = (d - (uR - lw * (1.6 + 1.6 * bk) - rag * 0.5)) / cw, crust = exp(-cx2 * cx2) * inside * smoothstep(0.38, 0.62, bk) * (0.4 + 0.6 * bk2);
        body = mix(body, vec3(0.3, 0.29, 0.18) * (0.45 + 0.6 * uLit), crust); ba = max(ba, crust * 0.6); }
      em += uC2 * edge * uFlash * 0.4 * inside;
      ${fogAdd}
      float a = clamp(ba, 0.0, 0.92) * uA;
      em *= uA * fogv;
      if (a < 0.004 && dot(em, vec3(1.0)) < 0.004) discard;
      gl_FragColor = vec4(em + mix(uFogC, body, fogv) * a, a);
    }`;
  let areaGeo = null;
  function areaMat(kind) {
    const c = AREA_COL[kind] || AREA_COL.fire;
    return premul(mk(AREA_VS, AREA_FS, {
      uS: { value: 1 }, uR: { value: 1 }, uA: { value: 0 }, uK: { value: AREA_K[kind] ?? 0 }, uSeed: { value: Math.random() }, uFlash: { value: 1 }, uLit: LIT,
      uC1: { value: tone(c[0]) }, uC2: { value: tone(c[1]) },
    }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  // a ground area: r is the hit radius. o: { follow: an object with a .pos / a Vector3 to stay on, col: [inside, rim], fadeIn, lift }
  // returns a handle: .pos (move it), .r (change it), .end(fade) to let it go
  VX.area = function (c, r, kind, dur, o) {
    o = o || {};
    const m = new THREE.Mesh(areaGeo, areaMat(kind)); m.frustumCulled = false; m.renderOrder = 3;
    if (o.col) { tone(o.col[0], m.material.uniforms.uC1.value); tone(o.col[1] ?? o.col[0], m.material.uniforms.uC2.value); }
    scene.add(m);
    const h = { pos: c.clone(), r, t: 0, dur: dur ?? Infinity, fade: 0.35, dead: false, m, lift: o.lift ?? 0.05, follow: o.follow || null, a0: o.alpha ?? 1, fadeIn: o.fadeIn ?? 0.15, grow: o.grow || 0, lease: o.lease || 0,
      end(f) { if (this.dur > this.t + (f ?? 0.35)) { this.dur = this.t + (f ?? 0.35); this.fade = f ?? 0.35; } },
      touch() { this.seen = this.t; },
      update(dt) {
        this.t += dt;
        if (this.lease && this.t - (this.seen || 0) > this.lease) this.end(0.2); // (held by a zone / an aura: gone soon after they stop holding it)
        if (this.follow) { const p = this.follow.pos || this.follow; this.pos.set(p.x, p.y, p.z); }
        const R = this.grow ? this.r * ease(Math.min(1, this.t / this.grow)) : this.r; // (grow: it spreads with a nova's front, on the same curve)
        const S = R + 0.3, u = m.material.uniforms;
        m.scale.set(S, 1, S); m.position.set(this.pos.x, this.pos.y + this.lift, this.pos.z);
        u.uS.value = S; u.uR.value = Math.max(0.01, R);
        const left = this.dur - this.t;
        u.uA.value = this.a0 * Math.min(1, this.t / this.fadeIn) * Math.min(1, left / this.fade);
        u.uFlash.value = Math.max(0, 1 - this.t / 0.35);
        return left > 0;
      },
      dispose() { scene.remove(m); m.material.dispose(); this.dead = true; },
    };
    h.update(0);
    live.push(h);
    return h;
  };

  // ================================================================ shells: domes, bubbles, funnels (fresnel + noise bands)
  const SHELL_VS = `varying vec3 vN; varying vec3 vV; varying vec3 vO; varying float vDepth;
    void main() { vO = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const SHELL_FS = `uniform float uT; uniform float uA; uniform vec3 uC; uniform vec3 uC2; uniform float uStyle; uniform float uSeed; ${FOG_U}
    varying vec3 vN; varying vec3 vV; varying vec3 vO;
    ${NOISE}
    void main() {
      float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
      float ang = atan(vO.z, vO.x), h = vO.y;
      int s = int(uStyle + 0.5);
      float pat = 0.0;
      if (s == 0) pat = fbm(vec2(ang * 3.0, h * 4.0 - uT * 2.0) + uSeed * 9.0);                                   // plain energy
      else if (s == 1) { float c = abs(fbm(vec2(ang * 5.0, h * 6.0) + uSeed * 9.0) - 0.5); pat = 1.0 - smoothstep(0.0, 0.05, c); } // ice: facets / cracks
      else if (s == 2) { float c = abs(fbm(vec2(ang * 6.0 + uT * 4.0, h * 8.0 - uT * 6.0)) - 0.5); pat = 1.0 - smoothstep(0.0, 0.03, c); } // electric arcs
      else if (s == 3) pat = pow(abs(sin(ang * 10.0 + uT * 0.6)), 6.0) * (1.0 - h);                                // holy rays
      else if (s == 4) pat = fbm(vec2(ang * 2.0 + uT * 2.5, h * 3.0 - uT * 1.5));                                  // fire / blood churn
      else if (s == 5) { pat = sin(ang * 3.0 + h * 9.0 - uT * 6.0) * 0.5 + 0.5; }                                  // spiral bands (vortex funnel)
      else if (s == 6) pat = 0.0;                                                                                     // a ward: its rim only
      vec3 col = mix(uC, uC2, clamp(pat, 0.0, 1.0));
      float ward = 0.0;
      if (s == 6) {   // (a ward: no outline - patches of bent light drifting over it, strongest a little inside its silhouette, gone at it)
        float face = 1.0 - smoothstep(0.5, 0.88, f);   // (over its whole face, gone before its silhouette: no ring to read as a ball)
        float blot = smoothstep(0.5, 0.82, fbm(vec2(ang * 4.2 + uT * 0.6 + uSeed * 9.0, h * 5.0 - uT * 0.9)));
        float film = fbm(vec2(ang * 1.5 - uT * 0.22 + uSeed * 4.0, h * 2.0 + uT * 0.16));   // (a thin film flowing slowly over all of it)
        ward = face * (blot * 0.42 + smoothstep(0.4, 0.8, film) * 0.12);
      }
      float a = (s == 6 ? ward : s == 0 ? pow(f, 1.6) * 0.4 + pat * 0.35 * (0.3 + f) : f * 0.85 + pat * 0.45 * (0.3 + f)) * uA;   // (plain energy: a soft haze, no hard bright rim)
      ${fogAdd}
      col *= fogv;
      if (a < 0.01) discard;
      gl_FragColor = vec4(col * (1.0 + f * 0.6), clamp(a, 0.0, 1.0));
    }`;
  const SHELL_STYLE = { energy: 0, ice: 1, emp: 2, holy: 3, fire: 4, blood: 4, spiral: 5, rim: 6 };
  const SMOKEBALL_VS = `uniform float uT; uniform float uSeed; varying vec3 vN; varying vec3 vV; varying vec3 vO; varying float vDepth;
    ${NOISE}
    void main() {
      vO = position;
      float n = vnoise(position.xy * 2.3 + vec2(uT * 1.7, uSeed * 7.0)) + vnoise(position.zy * 2.1 - vec2(uT * 1.3, uSeed * 3.0));
      vec3 p = position * (0.9 + (n - 0.8) * 0.3);   // (folds of smoke standing out past a round ball, rolling)
      vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const SMOKEBALL_FS = `uniform float uT; uniform float uA; uniform vec3 uC; uniform vec3 uC2; uniform float uSeed; uniform float uLit; ${FOG_U}
    varying vec3 vN; varying vec3 vV; varying vec3 vO;
    ${NOISE}
    void main() {
      float face = abs(dot(normalize(vN), normalize(vV)));
      vec3 q = vO * 2.4 + vec3(uSeed * 7.0, -uT * 1.3, uT * 0.7);   // (from the ball's own surface, no seam round it)
      float n = fbm(q.xy) * 0.55 + fbm(q.zy + 3.1) * 0.45, n2 = fbm(q.xz * 2.2 - uT * 1.9) * 0.5 + fbm(q.yz * 2.1 + 5.3) * 0.5;
      float a = smoothstep(0.0, 0.3, face + (n - 0.5) * 0.35) * (0.8 + 0.2 * n2) * uA;   // (dense to its edge: the light it carries shows only as a fringe round it)
      float ember = smoothstep(0.6, 0.82, n2) * smoothstep(0.3, 0.8, face) * (1.0 - smoothstep(0.35, 0.6, n));
      vec3 smoke = mix(vec3(0.004, 0.0035, 0.004), vec3(0.085, 0.077, 0.078), smoothstep(0.3, 0.78, n)) * (0.5 + 0.5 * uLit);   // (folds of it: lit crowns, near-black between)
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(uFogC, smoke, fogv) * a + vec3(0.55, 0.16, 0.05) * ember * 0.6 * a * fogv, a);
    }`;
  // (the shot it is the body of - a group marked with its kind, combat.js - carries a glow of its own beside it; a ball of smoke does
  // not shine, so at its first drawing that glow is taken down to an ember's - else it shows as a lit ring round the dark ball)
  function smokeBallMat() {
    const m = premul(mk(SMOKEBALL_VS, SMOKEBALL_FS, { uA: { value: 1 }, uC: { value: col3(0x202020) }, uC2: { value: col3(0x404040) }, uSeed: { value: Math.random() }, uLit: LIT }, {}));
    m.onBeforeRender = function (r, sc, cam, geo, obj) { const g = obj && obj.parent; if (!g || g.isScene || !g.userData.kind || g.userData.smokeDim) return; g.userData.smokeDim = true; for (const ch of g.children) if (ch.isSprite && ch.material) { ch.material.opacity *= 0.2; ch.scale.multiplyScalar(0.8); } };
    return m;
  }
  let domeGeo = null, sphGeo = null, cylGeo = null, coneGeo = null;
  function shellMat(c1, c2, style) {
    return mk(SHELL_VS, SHELL_FS, { uA: { value: 1 }, uC: { value: col3(c1) }, uC2: { value: col3(c2 ?? 0xffffff) }, uStyle: { value: SHELL_STYLE[style] ?? 0 }, uSeed: { value: Math.random() } },
      { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }

  // ================================================================ nova: a dome and a ground shock that swell out to r
  // the radius grows as r * (1 - (1 - k)^2): VX.novaTime gives the moment it reaches a distance (abilities time their hits by it)
  const ease = (k) => 1 - (1 - k) * (1 - k);
  VX.novaTime = (d, r, dur) => dur * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, Math.max(0, d) / r))));
  // each kind of wave: the band on the floor (ground: the colour of its hot middle line, shockRing) and what its front throws up (med)
  const NOVA_STYLE = {
    ice: { ground: 0xcfe4f0, hk: 0.45, med: 'frost', flash: 0xd8e8f4 },
    holy: { ground: 0xffe0a8, hk: 0.55, med: 'light', flash: 0xffe2b0 },
    emp: { ground: 0xb8ccec, hk: 0.6, med: 'arc', flash: 0xc8d8f0 },
    shock: { ground: 0xffd8a8, hk: 0.3, med: 'dust' },
    fire: { ground: 0xff9a40, hk: 0.45, med: 'fire', flash: 0xff9a50 },
    dark: { ground: 0x6a5a68, hk: 0.5, med: 'soot' },
    blood: { ground: 0xb02020, hk: 0.45, med: 'blood' },
    gold: { ground: 0xffd890, hk: 0.6, med: 'dust', warm: 1 },
    water: { ground: 0xb0c8d0, hk: 0.35, med: 'spray' },
    shout: { ground: 0xffc890, hk: 0.4, med: 'dust' },
    time: { ground: 0xc8d0dc, hk: 0.3, med: 'haze' },
    heal: { ground: 0xffe0a8, hk: 0.4, med: 'warm' },
  };
  // what a wave's front throws up at a point on it (x, y, z on the floor; ox, oz the way out; v its speed out; s how big)
  const MED = {
    dust(x, y, z, ox, oz, v, s, S) { const c = S.warm ? [0.6, 0.52, 0.42] : [0.5, 0.47, 0.43]; G.fx.norm.spawn(x, y + 0.15, z, ox * v * rnd(0.5, 0.9), rnd(0.3, 1.2), oz * v * rnd(0.5, 0.9), rnd(0.9, 1.5), 0.6 * s, rnd(1.7, 2.5) * s, c[0], c[1], c[2], 0.2, -0.2, 2.6); },   // (wide and thin: dust, not tufts)
    haze(x, y, z, ox, oz, v, s) { G.fx.norm.spawn(x, y + 0.3, z, ox * v * 0.4, rnd(0.1, 0.5), oz * v * 0.4, rnd(1.0, 1.6), 0.6 * s, 1.8 * s, 0.62, 0.64, 0.68, 0.14, -0.05, 2); },
    warm(x, y, z, ox, oz, v, s) { G.fx.norm.spawn(x, y + 0.2, z, ox * v * 0.4, rnd(0.3, 0.8), oz * v * 0.4, rnd(0.9, 1.4), 0.4 * s, 1.4 * s, 0.68, 0.6, 0.46, 0.16, -0.1, 2); if (Math.random() < 0.3) G.fx.add.spawn(x, y + rnd(0.2, 1.2), z, ox * 0.3, rnd(0.2, 0.6), oz * 0.3, rnd(0.6, 1.1), 0.05, 0.02, 0.5, 0.42, 0.26, 0.8, -0.1, 0.8); },
    light(x, y, z, ox, oz, v, s) { G.fx.norm.spawn(x, y + 0.2, z, ox * v * 0.6, rnd(0.4, 1.4), oz * v * 0.6, rnd(0.9, 1.4), 0.4 * s, 1.5 * s, 0.74, 0.66, 0.52, 0.24, -0.15, 2.4); if (Math.random() < 0.4) G.fx.add.spawn(x, y + rnd(0.2, 1.6), z, ox * v * 0.2, rnd(0.3, 0.9), oz * v * 0.2, rnd(0.6, 1.2), 0.05, 0.02, 0.7, 0.58, 0.36, 0.85, -0.1, 0.8); },
    frost(x, y, z, ox, oz, v, s) { G.fx.norm.spawn(x, y + 0.12, z, ox * v * rnd(0.4, 0.8), rnd(0.05, 0.5), oz * v * rnd(0.4, 0.8), rnd(1.0, 1.7), 0.4 * s, 1.5 * s, 0.78, 0.83, 0.88, 0.36, 0.05, 2.2); if (Math.random() < 0.5) G.fx.drops.spawn(x, y + 0.2, z, ox * v * rnd(0.3, 0.7) + rnd(-0.6, 0.6), rnd(1, 3), oz * v * rnd(0.3, 0.7) + rnd(-0.6, 0.6), rnd(0.4, 0.7), rnd(0.006, 0.012), 0.86, 0.9, 0.94, 9.8, 0.6, 0.012); },
    fire(x, y, z, ox, oz, v, s) { const S2 = 0.62 * s; G.fx.flame.spawn(x, y + S2 * 0.5, z, ox * v * 0.35, rnd(0.6, 1.4), oz * v * 0.35, rnd(0.28, 0.42), S2 * rnd(1.0, 1.4), S2 * 0.6, 1.0 * 3.2, 0.42 * 3.2, 0.12 * 3.2, 0.9, -0.5, 1.5, 1.2, 0.4, 0.1); if (Math.random() < 0.35) G.fx.norm.spawn(x, y + 0.6, z, ox * 0.4, rnd(0.6, 1.2), oz * 0.4, rnd(1.2, 1.8), 0.4 * s, 1.6 * s, 0.1, 0.09, 0.08, 0.35, -0.3, 1.2); },
    soot(x, y, z, ox, oz, v, s) { G.fx.norm.spawn(x, y + 0.2, z, ox * v * rnd(0.4, 0.8), rnd(0.2, 1.0), oz * v * rnd(0.4, 0.8), rnd(1.0, 1.6), 0.45 * s, 1.7 * s, 0.06, 0.055, 0.06, 0.5, -0.12, 2.4); },
    blood(x, y, z, ox, oz, v, s) { G.fx.norm.spawn(x, y + 0.3, z, ox * v * 0.6, rnd(0.2, 0.9), oz * v * 0.6, rnd(0.6, 1.0), 0.3 * s, 1.1 * s, 0.32, 0.03, 0.03, 0.34, 0.2, 2.6); if (Math.random() < 0.6) G.fx.drops.spawn(x, y + 0.4, z, ox * v * rnd(0.3, 0.8), rnd(1.5, 3.5), oz * v * rnd(0.3, 0.8), rnd(0.35, 0.6), rnd(0.008, 0.016), 0.28, 0.02, 0.02, 9.8, 0.5, 0.02); },
    spray(x, y, z, ox, oz, v, s) { G.fx.norm.spawn(x, y + 0.25, z, ox * v * rnd(0.5, 0.9), rnd(0.8, 2.2), oz * v * rnd(0.5, 0.9), rnd(0.6, 1.0), 0.3 * s, 1.2 * s, 0.7, 0.74, 0.76, 0.34, 3, 2); if (Math.random() < 0.6) G.fx.drops.spawn(x, y + 0.3, z, ox * v * rnd(0.4, 0.9), rnd(2, 4.5), oz * v * rnd(0.4, 0.9), rnd(0.4, 0.7), rnd(0.008, 0.014), 0.62, 0.68, 0.72, 9.8, 0.4, 0.02); },
    arc(x, y, z, ox, oz, v, s) { if (Math.random() < 0.5) { const tx = -oz, tz = ox, L = rnd(0.5, 1.2) * s; G.fx.arcBolt(V(x - tx * L * 0.5, y + 0.06, z - tz * L * 0.5), V(x + tx * L * 0.5 + ox * rnd(-0.3, 0.3), y + rnd(0.05, 0.5), z + tz * L * 0.5 + oz * rnd(-0.3, 0.3)), { col: 0xc8d8f0, w: 0.04, life: rnd(0.05, 0.1), branches: 0, minSeg: 0.1 }); } else G.fx.norm.spawn(x, y + 0.1, z, ox * v * 0.4, rnd(0.2, 0.7), oz * v * 0.4, rnd(0.6, 1.0), 0.3 * s, 1.0 * s, 0.46, 0.45, 0.44, 0.22, -0.1, 2.4); },
  };
  // c: centre (on the floor), r: radius (the hit radius), dur: time to reach it. o: { style, hk (how high the throw reaches / r),
  // lin (it runs out at an even pace, as the rings you jump do), clip [x, z, r] (only its part within r of (x, z): over a plinth's top) or [x, z, hx, hz] (in that box), at (it has been running this long already) }
  // walls: h - it stops at the first wall each way, as the blow it shows does (looked at from h over the floor: FX.wallsAt), and so does all it throws up
  // jump: it hurts as it passes and is to be jumped over (every lin one is, unless jump is false): drawn plainly, as FX.shockRing's own
  // are; hw, half the width of what hurts, when it is not the band's own; tall: it hurts, and no jump clears it - a wall that high
  // Not a glowing dome: a blow running out over the floor. Its band on the floor sits exactly on the radius it has reached (the hit
  // uses the same curve); along its front, what it throws up (dust, frost, flame, arcs, soot, blood, spray), more where it is wider,
  // a fixed number in all however wide it goes.
  VX.nova = function (c, r, dur, o) {
    o = o || {};
    const S = NOVA_STYLE[o.style] || NOVA_STYLE.shock, med = MED[S.med] || MED.dust;
    const pos = c.clone(), W = o.walls ? G.fx.wallsAt(pos, o.walls, r) : null, far = (a) => (W ? W.at(a) : 1e3);
    const ring = G.fx.shockRing(pos, o.ground ?? S.ground, o.hw || Math.max(0.35, Math.min(0.85, r * 0.06)), r + 2, o.clip, !(o.jump ?? o.lin), o.tall, W), cl = o.clip;
    const life = dur + 0.45, total = Math.min(90, 14 + r * 9), sz = Math.min(1.8, Math.max(0.55, r / 5)), spd = r / Math.max(0.05, dur);
    if (S.flash && !cl) G.fx.flash(V(pos.x, pos.y + 1, pos.z), S.flash, 22 + r * 3, Math.min(0.4, dur + 0.1), r * 2 + 4);
    let t = o.at || 0, done = Math.round(total * (o.lin ? Math.min(1, t / dur) : ease(Math.min(1, t / dur))) ** 2);
    live.push({
      update(dt) {
        t += o.foe ? foeDt(dt) : dt;
        const k = Math.min(1, t / dur), R = r * (o.lin ? k : ease(k));
        const fade = t < dur ? 1 : Math.max(0, 1 - (t - dur) / 0.45);
        ring.set(R, fade);
        // (the throw follows the area swept: as many as its share of the disc it has crossed this frame)
        const want = Math.round(total * (R * R) / (r * r)) - done;
        for (let i = 0; i < want && done < total; i++, done++) { const an = Math.random() * 6.283, ox = Math.cos(an), oz = Math.sin(an), rr = R * rnd(0.9, 1.02), lm = far(an); if (rr > lm) continue; if (cl && (cl[3] ? Math.abs(pos.x + ox * rr - cl[0]) > cl[2] || Math.abs(pos.z + oz * rr - cl[1]) > cl[3] : Math.hypot(pos.x + ox * rr - cl[0], pos.z + oz * rr - cl[1]) > cl[2])) continue; med(pos.x + ox * rr, pos.y, pos.z + oz * rr, ox, oz, spd * (1 - k * 0.8) * 0.25 * Math.min(1, lm - rr), sz, S); }
        return t < life;
      },
      dispose() { ring.dispose(); },
    });
    // style extras
    if (o.style === 'ice') VX.spikes(ringPts(pos, r * 0.92, Math.min(40, Math.round(r * 2.2))).filter((p) => far(Math.atan2(p.z - pos.z, p.x - pos.x)) > r * 0.92), { kind: 'ice', r: 0.5, h: Math.min(2.2, 0.6 + r * 0.09), n: 2, dur: 1.4, delay: dur * 0.85, foe: o.foe });
    // (the holy one: its light on the ground and in the dust it throws; no columns of light)
    if (o.style === 'emp') for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; setGameTimeout(() => { const R2 = Math.min(r * 0.8, far(a)), hk = o.hk ?? S.hk; G.fx.lightning(V(pos.x, pos.y + r * hk * 0.5, pos.z), V(pos.x + Math.cos(a) * R2, pos.y + 0.1, pos.z + Math.sin(a) * R2), 0xc8d8f0); }, Math.random() * dur); }
    return { pos, r, dur };
  };
  function ringPts(c, r, n) { const out = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + Math.random() * 0.2; out.push(V(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r)); } return out; }
  VX.ringPts = ringPts;

  // ================================================================ pillars / beams of light
  const BEAM_VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vAx; varying float vDepth;
    void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vAx = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const BEAM_FS = `uniform float uT; uniform float uA; uniform vec3 uC; uniform vec3 uC2; uniform float uSeed; uniform float uSpeed; uniform float uEnds; ${FOG_U}
    varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vAx;
    ${NOISE}
    void main() {
      vec3 vw = normalize(vV); float along = 0.0;
      if (uEnds > 1.5) { vec3 ax = normalize(vAx); along = abs(dot(vw, ax)); vw = normalize(vw - ax * dot(vw, ax) + vec3(1e-5)); }   // (a shaft looked along, from its own beginning: bright through its middle all the same)
      float facing = abs(dot(normalize(vN), vw));
      float core = pow(facing, 3.0);                                  // bright through the middle, thin at the edges
      float streak = fbm(vec2(vUv.x * 8.0 + uSeed * 5.0, vUv.y * 3.0 - uT * uSpeed));
      float ends = uEnds > 0.5 ? smoothstep(0.0, 0.1, vUv.y) * (1.0 - smoothstep(0.9, 1.0, vUv.y)) : smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
      vec3 col = mix(uC, uC2, core * 0.45 + streak * 0.15);
      float a = (core * 0.45 + facing * 0.1 + streak * 0.36 * facing) * ends * uA * (1.0 - 0.4 * smoothstep(0.9, 1.0, along));   // (light in dusty air: the dust in it shows, drifting)
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(col * fogv, clamp(a, 0.0, 1.0));
    }`;
  function beamMat(c1, c2, speed) {
    return mk(BEAM_VS, BEAM_FS, { uA: { value: 1 }, uC: { value: tone(c1) }, uC2: { value: tone(c2 ?? 0xffffff) }, uSeed: { value: Math.random() }, uSpeed: { value: speed ?? 2 }, uEnds: { value: 0 } },
      { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }
  // a column of light standing on c: r = its radius (the hit radius when it hurts), h = its height. o: { delay, follow, ground (a glow on the floor), c2, grow }
  // returns a handle: .pos to move it, .end() to let it go
  VX.pillar = function (c, r, h, col, dur, o) {
    o = o || {};
    const m = new THREE.Mesh(cylGeo, beamMat(tone(col), tone(o.c2 ?? 0xffffff), o.speed ?? 3)); m.frustumCulled = false; m.renderOrder = 8; m.visible = false; scene.add(m);
    const inner = new THREE.Mesh(cylGeo, beamMat(0xffffff, 0xffffff, (o.speed ?? 3) * 1.5)); inner.frustumCulled = false; inner.renderOrder = 8; inner.visible = false; scene.add(inner);
    const ground = o.ground === false ? null : VX.area(c, r, o.groundKind || 'holy', Infinity, { col: [col, o.c2 ?? 0xffffff], alpha: 0.7, follow: null });
    if (ground) ground.m.visible = false;
    const h0 = { pos: c.clone(), r, t: -(o.delay || 0), dur, dead: false, lease: o.lease || 0, seen: -(o.delay || 0),
      end(f) { this.dur = Math.min(this.dur, Math.max(0, this.t) + (f ?? 0.25)); },
      touch() { this.seen = this.t; },
      update(dt) {
        this.t += dt;
        if (this.lease && this.t - this.seen > this.lease) this.end(0.2);
        if (this.t < 0) return true;
        if (o.follow) this.pos.copy(o.follow.pos || o.follow);
        const left = this.dur - this.t, k = Math.min(1, this.t / 0.12), fade = Math.min(1, left / 0.25);
        const grow = o.grow === false ? 1 : 0.4 + 0.6 * k;
        m.visible = inner.visible = true;
        m.scale.set(this.r * grow, h, this.r * grow); m.position.set(this.pos.x, this.pos.y + h / 2, this.pos.z);
        inner.scale.set(this.r * 0.35 * grow, h, this.r * 0.35 * grow); inner.position.copy(m.position);
        m.material.uniforms.uA.value = fade * (o.soft ? 0.22 : 0.5) * (0.94 + 0.06 * Math.sin(this.t * 17)); inner.material.uniforms.uA.value = fade * (o.soft ? 0.04 : 0.18); // (a shaft of light in dusty air: soft, not a lit tube)
        if (ground) { ground.pos.copy(this.pos); ground.r = this.r; ground.m.visible = true; ground.dur = this.dur; ground.t = this.t; }
        return left > 0;
      },
      dispose() { scene.remove(m); scene.remove(inner); m.material.dispose(); inner.material.dispose(); if (ground) ground.end(0.01); this.dead = true; },
    };
    live.push(h0);
    return h0;
  };

  // ================================================================ slashes: a crescent that sweeps around a point
  const SLASH_VS = `attribute float aU; attribute float aV; varying float vU; varying float vV2; varying float vDepth;
    void main() { vU = aU; vV2 = aV; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const SLASH_FS = `uniform float uT; uniform float uP; uniform float uA; uniform vec3 uC; uniform float uTail; ${FOG_U}
    varying float vU; varying float vV2;
    ${NOISE}
    void main() {
      float behind = uP - vU;                     // how far behind the leading edge this point is (0..1 of the arc)
      if (behind < 0.0 || behind > uTail) discard;
      float k = 1.0 - behind / uTail;
      float edge = smoothstep(0.0, 0.3, vV2) * (1.0 - smoothstep(0.92, 1.0, vV2));
      float glint = pow(vV2, 14.0);                // the blade's own path: a thin bright line of steel catching the light
      float n = vnoise(vec2(vU * 30.0, vV2 * 4.0 - uT * 3.0));
      vec3 col = mix(uC, vec3(1.0, 0.97, 0.92), glint * 0.8);
      float a = (k * k * (0.12 + 0.88 * glint) + n * 0.06 * k) * edge * uA;
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(col * fogv * 1.15, clamp(a, 0.0, 1.0));
    }`;
  function arcGeo(r0, r1, arc, segs) {
    const g = new THREE.BufferGeometry(), pos = [], au = [], av = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, a = -arc / 2 + arc * u;
      for (let j = 0; j <= 1; j++) { const r = j ? r1 : r0; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); au.push(u); av.push(j); }
      if (i < segs) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1)); g.setAttribute('aV', new THREE.Float32BufferAttribute(av, 1));
    g.setIndex(idx); return g;
  }
  // c: the pivot, dir: the middle of the sweep, r: its reach (the hit reach), arc: its full angle. o: { tilt (radians about the sweep's axis), r0, tail, dur, cw }
  VX.slash = function (c, dir, r, arc, col, o) {
    o = o || {};
    const g = arcGeo(o.r0 ?? r * 0.45, r, arc, 28);
    const mat = mk(SLASH_VS, SLASH_FS, { uP: { value: 0 }, uA: { value: 1 }, uC: { value: tone(col) }, uTail: { value: o.tail ?? 0.6 } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 8;
    m.position.copy(c); m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(dir.x, dir.z); m.rotation.z = o.tilt || 0;
    if (o.cw) m.scale.x = -1;
    scene.add(m);
    const dur = o.dur ?? 0.18; let t = 0;
    live.push({
      update(dt) { t += dt; const k = t / dur; mat.uniforms.uP.value = Math.min(1 + (o.tail ?? 0.6), k * (1 + (o.tail ?? 0.6))); mat.uniforms.uA.value = 1; return k < 1; },
      dispose() { scene.remove(m); g.dispose(); mat.dispose(); },
    });
  };

  // ================================================================ spikes that burst from the floor (rock / ice / bone / blood)
  const SPIKE_MAX = 600;
  const spk = {};          // kind -> { mesh, list }
  // the shape of one spike, base at y = 0 (radius about 1), tip at y = 1: rings of `sides` points, each pushed in or out a little (by a
  // hash of where it is, the same every time), narrowing by `prof` up to a tip that leans by `bend`; faceted (flat faces) or smooth
  function shardGeo(sides, rows, o) {
    const hh = (i, j, k) => { const n = Math.sin(i * 12.9898 + j * 78.233 + k * 37.719 + (o.seed || 0) * 4.1) * 43758.5453; return n - Math.floor(n); };
    const pos = [], idx = [];
    for (let i = 0; i < rows; i++) {
      const h = i / rows, r = o.radius ? o.radius(h) : Math.pow(1 - h, o.prof || 1);
      for (let j = 0; j < sides; j++) {
        const an = (j + (hh(i, j, 1) - 0.5) * (o.twist || 0.4)) / sides * Math.PI * 2, rj = r * (1 - (o.jit || 0.25) + hh(i, j, 2) * (o.jit || 0.25) * 2);
        pos.push(Math.cos(an) * rj + (o.bend || 0) * h * h, h * (1 + (hh(i, j, 3) - 0.5) * (o.hj || 0) / rows), Math.sin(an) * rj);
      }
    }
    pos.push((o.bend || 0) + (o.tipx || 0), 1, 0);
    const tip = rows * sides;
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides; idx.push(a, c, b, b, c, d); }
    for (let j = 0; j < sides; j++) idx.push((rows - 1) * sides + j, tip, (rows - 1) * sides + (j + 1) % sides);
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    if (o.flat) g = g.toNonIndexed();
    g.computeVertexNormals();
    return g;
  }
  const SPIKE_KIND = {
    // (rock: a broken slab, its faces flat and uneven, a little bent)
    rock: () => [shardGeo(6, 4, { prof: 1.05, jit: 0.32, bend: 0.14, hj: 0.6, flat: true, seed: 1 }), new THREE.MeshStandardMaterial({ color: 0x766a5c, roughness: 0.95, flatShading: true })],
    // (ice: a six-sided crystal with a pointed end, clear, frosted pale)
    ice: () => [shardGeo(6, 3, { radius: (h) => (h < 0.5 ? 0.62 - h * 0.08 : 0.58 - (h - 0.5) * 0.9), jit: 0.06, twist: 0.05, bend: 0.04, flat: true, seed: 2 }), new THREE.MeshStandardMaterial({ color: 0xd8e3ea, emissive: 0x0b1216, roughness: 0.14, metalness: 0, flatShading: true, transparent: true, opacity: 0.82 })],
    // (bone: a horn, curving, smooth)
    bone: () => [shardGeo(7, 8, { radius: (h) => Math.pow(1 - h, 0.75) * (0.85 + 0.22 * Math.sin(h * 11.0) * (1 - h)), jit: 0.18, twist: 0.3, bend: 0.32, hj: 0.4, seed: 3 }), new THREE.MeshStandardMaterial({ color: 0xbfb194, roughness: 0.78 })],   // (a splintered bone: knobbed, uneven, bent)
    // (blood: a thick dark run of it, set, wet on its skin)
    blood: () => [shardGeo(7, 5, { prof: 1.5, jit: 0.16, bend: 0.2, seed: 4 }), new THREE.MeshStandardMaterial({ color: 0x2c0305, roughness: 0.22 })],
    // (dark: black glassy shards, sharp-faced)
    dark: () => [shardGeo(5, 4, { prof: 1.15, jit: 0.3, bend: 0.1, hj: 0.4, flat: true, seed: 5 }), new THREE.MeshStandardMaterial({ color: 0x100e11, roughness: 0.32, metalness: 0.15, flatShading: true })],
  };
  function spikeKind(kind) {
    if (spk[kind]) return spk[kind];
    const [geo, mat] = (SPIKE_KIND[kind] || SPIKE_KIND.rock)();
    const mesh = new THREE.InstancedMesh(geo, mat, SPIKE_MAX); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = kind !== 'ice';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return (spk[kind] = { mesh, list: [] });
  }
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V(), _p = V();
  // points: where they burst (each point gets a cluster within r). o: { kind, r, h, n, dur, delay, step (a delay added per point, in order), rise,
  // foe (a foe's: each waits for its turn on the foes' clock) }
  VX.spikes = function (points, o) {
    o = o || {};
    const S = spikeKind(o.kind || 'rock');
    const r = o.r ?? 1, h = o.h ?? 1.6, n = o.n ?? 3;
    points.forEach((p, i) => {
      for (let k = 0; k < n; k++) {
        if (S.list.length >= SPIKE_MAX) return;
        const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r * 0.75;
        const hh = h * rnd(0.55, 1) * (k === 0 ? 1 : 0.8);
        S.list.push({ x: p.x + Math.cos(a) * d, y: p.y, z: p.z + Math.sin(a) * d, w: hh * rnd(0.16, 0.26), h: hh, tx: rnd(-0.35, 0.35), tz: rnd(-0.35, 0.35), ry: Math.random() * 6.28,
          t: -((o.delay || 0) + (o.step || 0) * i + Math.random() * 0.03), dur: o.dur ?? 1.2, rise: o.rise ?? 0.09, dust: k === 0 && o.kind !== 'ice', foe: !!o.foe });
      }
    });
  };
  function updateSpikes(dt) {
    for (const kind in spk) {
      const S = spk[kind]; let n = 0;
      for (let i = S.list.length - 1; i >= 0; i--) {
        const s = S.list[i]; const was = s.t; s.t += s.foe && was < 0 ? foeDt(dt) : dt;
        if (s.t >= s.dur + 0.3) { S.list.splice(i, 1); continue; }
        if (s.t < 0) continue;
        if (was < 0 && s.dust) G.fx.dust(V(s.x, s.y + 0.1, s.z), V(0, 1, 0), 0x7a6a50, 2);
        const up = Math.min(1, s.t / s.rise), down = s.t > s.dur ? 1 - (s.t - s.dur) / 0.3 : 1;
        const k = Math.max(0.001, up * down);
        _e.set(s.tx, s.ry, s.tz); _q.setFromEuler(_e); _p.set(s.x, s.y - (1 - k) * s.h * 0.3, s.z); _s.set(s.w, s.h * k, s.w);
        S.mesh.setMatrixAt(n++, _m4.compose(_p, _q, _s));
      }
      S.mesh.count = n; S.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ================================================================ water: a curling wave that travels
  const WAVE_VS = `attribute float aU; uniform float uHalf; varying float vU; varying float vX; varying vec3 vN; varying vec3 vV; varying float vK; varying float vDepth;
    uniform float uT;
    void main() {
      vU = aU; vX = position.x;
      float k = smoothstep(0.0, 0.22, 1.0 - abs(position.x) / uHalf);      // the two ends of the wave lean back and sink a little
      vK = k;
      vec3 p = position;
      p.y *= 0.55 + 0.45 * k;
      p.z -= (1.0 - k) * 1.2;
      p.y += sin(position.x * 0.7 + uT * 3.0) * 0.12 * aU + sin(position.x * 1.9 - uT * 4.0) * 0.06 * aU;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const WAVE_FS = `uniform float uT; uniform float uA; ${FOG_U} varying float vU; varying float vX; varying vec3 vN; varying vec3 vV; varying float vK;
    ${NOISE}
    void main() {
      vec3 deep = vec3(0.01, 0.035, 0.045), mid = vec3(0.04, 0.1, 0.11), light = vec3(0.14, 0.24, 0.24);
      vec3 col = mix(deep, mid, smoothstep(0.0, 0.5, vU));
      col = mix(col, light, smoothstep(0.5, 0.78, vU) * 0.8);
      float streak = smoothstep(0.6, 0.88, fbm(vec2(vX * 1.1, vU * 8.0 - uT * 4.0)));
      col += streak * 0.16 * vec3(0.6, 0.9, 1.0);
      float fn = fbm(vec2(vX * 0.4, vU * 3.0 - uT * 2.4));
      float foam = smoothstep(0.8, 0.92, vU + (fn - 0.5) * 0.3);
      float lace = smoothstep(0.55, 0.75, vU) * smoothstep(0.7, 0.86, fbm(vec2(vX * 2.2, vU * 14.0 - uT * 5.0))) * 0.45;
      col = mix(col, vec3(0.94, 0.98, 1.0), max(foam, lace));
      float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
      col += fres * 0.16 * vec3(0.55, 0.62, 0.64);
      float a = (0.74 + 0.26 * max(foam, lace)) * uA * (0.6 + 0.4 * vK) * smoothstep(0.0, 0.08, vU);
      ${fogAdd}
      col = mix(uFogC, col, fogv);
      gl_FragColor = vec4(col, a);
    }`;
  function waveGeo(w, H) {
    // the cross-section (forward = +z): the back slope, the crest at z = 0, a lip curling forward and down
    const cur = new THREE.CatmullRomCurve3([V(0, 0, -H * 1.5), V(0, H * 0.22, -H * 0.85), V(0, H * 0.7, -H * 0.3), V(0, H, 0), V(0, H * 0.97, H * 0.22), V(0, H * 0.78, H * 0.36), V(0, H * 0.55, H * 0.3)]);
    const NU = 22, NX = Math.max(12, Math.round(w * 2.2)), prof = cur.getPoints(NU);
    const pos = [], au = [], idx = [];
    for (let j = 0; j <= NX; j++) {
      const x = -w / 2 + w * j / NX;
      for (let i = 0; i <= NU; i++) { pos.push(x, prof[i].y, prof[i].z); au.push(i / NU); }
    }
    for (let j = 0; j < NX; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // the churned water a wave leaves behind it: foam right behind the crest, thinning out a few metres back, then draining away
  const SHEET_VS = `varying vec2 vP; varying float vDepth;
    void main() { vP = vec2(position.x, position.z); vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const SHEET_FS = `uniform float uT; uniform float uA; uniform float uFront; uniform float uHalf; ${FOG_U} varying vec2 vP;
    ${NOISE}
    void main() {
      float back = uFront - vP.y;                       // metres behind the leading edge
      if (back < 0.0) discard;
      float side = 1.0 - smoothstep(uHalf * 0.82, uHalf, abs(vP.x));
      float n = fbm(vec2(vP.x * 0.5, vP.y * 0.35 - uT * 1.6)), f2 = fbm(vec2(vP.x * 1.4 + uT, vP.y * 1.2 - uT * 3.0));
      float foam = smoothstep(0.55, 0.85, n * 0.6 + f2 * 0.6) * exp(-back * 0.12);
      vec3 col = mix(vec3(0.02, 0.045, 0.05), vec3(0.08, 0.15, 0.16), n);
      col = mix(col, vec3(0.92, 0.97, 1.0), foam);
      float a = side * (0.62 * exp(-back * 0.06) + foam * 0.35) * uA;
      ${fogAdd}
      col = mix(uFogC, col, fogv);
      if (a < 0.01) discard;
      gl_FragColor = vec4(col, a);
    }`;
  // a wave that rises at a + f * start and rolls forward along f to a + f * len at `speed`, `w` wide (centred on the lane).
  // VX.waveFront(t, start, speed) = how far along the lane its leading edge is at time t (the hit uses the same)
  VX.WAVE_H = 5.2;
  VX.waveLead = (H) => (H || VX.WAVE_H) * 0.36;
  VX.waveFront = (t, start, speed, len, H) => Math.min(len, start + speed * t) + VX.waveLead(H);
  VX.wave = function (a, f, len, w, speed, o) {
    o = o || {};
    const H = o.h || VX.WAVE_H, start = o.start ?? 1.5, dir = V(f.x, 0, f.z).normalize();
    const g = waveGeo(w, H), mat = mk(WAVE_VS, WAVE_FS, { uA: { value: 0 }, uHalf: { value: w / 2 } }, { side: THREE.DoubleSide });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 9;
    m.rotation.y = Math.atan2(dir.x, dir.z); scene.add(m);
    const side = V(dir.z, 0, -dir.x);
    const travel = Math.max(0.01, (len - start) / speed);
    // the sheet: a plane laid along the lane from the caster to the end (its own coordinates: x across, z along)
    const sg = new THREE.PlaneGeometry(w, len + 2, 1, 1); sg.rotateX(-Math.PI / 2); sg.translate(0, 0, (len + 2) / 2 - 1);
    const smat = mk(SHEET_VS, SHEET_FS, { uA: { value: 1 }, uFront: { value: 0 }, uHalf: { value: w / 2 } }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const sheet = new THREE.Mesh(sg, smat); sheet.frustumCulled = false; sheet.renderOrder = 3; sheet.rotation.y = m.rotation.y;
    { const fl = G.world ? G.world.floorBelow(a.x, a.y + 1, a.z) : a.y; sheet.position.set(a.x, (fl > -50 ? fl : a.y) + 0.06, a.z); }
    scene.add(sheet);
    let t = 0;
    live.push({
      update(dt) {
        t += dt;
        const s = Math.min(len, start + speed * t), crash = Math.max(0, t - travel) / 0.4;
        const rise = Math.min(1, t / 0.18), sink = 1 - Math.min(1, crash);
        const fl = G.world ? G.world.floorBelow(a.x + dir.x * s, a.y + 2, a.z + dir.z * s) : a.y;
        m.position.set(a.x + dir.x * s, (fl > -50 ? fl : a.y) - 0.15, a.z + dir.z * s);
        m.scale.set(1, Math.max(0.01, rise * (0.35 + 0.65 * sink)), 1 + crash * 0.4);
        mat.uniforms.uA.value = Math.min(1, rise * 1.5) * sink;
        smat.uniforms.uFront.value = s; smat.uniforms.uA.value = Math.min(1, t / 0.2) * Math.max(0, 1 - Math.max(0, t - travel - 0.2) / 0.8);
        // spray off the crest, churned water at the foot, a wake behind
        const cx = m.position.x, cy = m.position.y, cz = m.position.z;
        if (sink > 0.05) {
          const n = Math.round(w * 1.2 * dt * 60 * 0.25);
          for (let i = 0; i < n; i++) {
            const u = rnd(-0.5, 0.5) * w * 0.92, hk = 1 - Math.pow(Math.abs(u) / (w / 2), 4) * 0.45;
            const px = cx + side.x * u, pz = cz + side.z * u, py = cy + H * hk * m.scale.y;
            G.fx.norm.spawn(px + dir.x * H * 0.2, py, pz + dir.z * H * 0.2, dir.x * rnd(3, 8) + rnd(-1, 1), rnd(1, 5), dir.z * rnd(3, 8) + rnd(-1, 1), rnd(0.5, 0.9), 0.35, 1.3, 0.85, 0.94, 1.0, 0.75, 6, 1.2);
            if (Math.random() < 0.5) G.fx.norm.spawn(px - dir.x * H * 1.2, cy + 0.3, pz - dir.z * H * 1.2, -dir.x * rnd(0, 2), rnd(0.2, 1.2), -dir.z * rnd(0, 2), rnd(0.8, 1.4), 0.8, 2.4, 0.55, 0.78, 0.92, 0.5, -0.2, 1.5);
          }
        }
        if (crash > 0 && !this.crashed) {
          this.crashed = true;
          for (let i = 0; i < w * 3; i++) { const u = rnd(-0.5, 0.5) * w; G.fx.norm.spawn(cx + side.x * u + dir.x * 1.5, cy + rnd(0.5, H), cz + side.z * u + dir.z * 1.5, dir.x * rnd(2, 7) + rnd(-2, 2), rnd(2, 7), dir.z * rnd(2, 7) + rnd(-2, 2), rnd(0.7, 1.2), 0.5, 2.2, 0.85, 0.94, 1.0, 0.8, 9, 1); }
        }
        return t < travel + 1.0;
      },
      dispose() { scene.remove(m); g.dispose(); mat.dispose(); scene.remove(sheet); sg.dispose(); smat.dispose(); },
    });
    return { travel, start, H };
  };

  // ================================================================ fireballs: a boiling ball of flame (explosions, fire projectiles, meteors)
  const FIRE_VS = `uniform float uT; uniform float uSeed; varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vDepth;
    ${NOISE}
    void main() {
      vO = position;
      float n = vnoise(position.xy * 2.5 + vec2(uT * 2.0, uSeed * 7.0)) + vnoise(position.zy * 2.5 - vec2(uT * 1.6, 0.0));
      vec3 p = position * (1.0 + (n - 1.0) * 0.18);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const FIRE_FS = `uniform float uT; uniform float uA; uniform float uHeat; uniform float uSeed; uniform vec3 uTint; ${FOG_U} varying vec3 vO; varying vec3 vN; varying vec3 vV;
    ${NOISE}
    void main() {
      float facing = abs(dot(normalize(vN), normalize(vV)));
      float n = fbm(vO.xy * 2.2 + vec2(uSeed * 5.0, -uT * 2.2)) * 0.6 + fbm(vO.zy * 2.6 + vec2(uT * 1.4, uSeed)) * 0.6;
      float heat = clamp(n * 0.9 + facing * 0.55 * uHeat - (1.0 - uHeat) * 0.5, 0.0, 1.2);
      vec3 col = mix(vec3(0.12, 0.03, 0.01), vec3(0.95, 0.3, 0.04), smoothstep(0.2, 0.55, heat));
      col = mix(col, vec3(1.0, 0.75, 0.3), smoothstep(0.55, 0.85, heat));
      col = mix(col, vec3(1.0, 0.97, 0.85), smoothstep(0.85, 1.1, heat));
      col *= uTint;
      float a = smoothstep(0.05, 0.35, heat) * (0.35 + 0.65 * facing) * uA;
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(col * fogv * 1.6, clamp(a, 0.0, 1.0));
    }`;
  function fireMat(tint) { return mk(FIRE_VS, FIRE_FS, { uA: { value: 1 }, uHeat: { value: 1 }, uSeed: { value: Math.random() }, uTint: { value: col3(tint ?? 0xffffff) } }, { blending: THREE.AdditiveBlending }); }
  // ---- a flame as it looks held or thrown: vec4 flame(p, t, heat), p from -1.8 to 1.8 across and up to 2.6 along the way it licks, premultiplied
  VX.FLAME = `
    float fh21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float fvn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh21(i), fh21(i + vec2(1.0, 0.0)), f.x), mix(fh21(i + vec2(0.0, 1.0)), fh21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float ffbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * fvn(p); p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return v; }
    vec4 flame(vec2 p, float t, float heat) {
      float up = smoothstep(-0.5, 1.7, p.y);
      float big = ffbm(p * vec2(1.5, 1.05) + vec2(1.7, -t * 2.1)), fine = ffbm(p * vec2(3.4, 2.1) + vec2(big * 2.2, -t * 4.3));
      p.x += (big - 0.47) * (0.35 + 1.5 * up); p.y += 0.1;
      float r = length(vec2(p.x * (1.0 + 0.55 * max(p.y, 0.0)), p.y < 0.0 ? p.y * 1.08 : p.y * 0.6));
      float d = 1.0 - r + (fine - 0.47) * (0.35 + 1.15 * up), a = smoothstep(0.02, 0.3, d);
      if (a < 0.01) return vec4(0.0);
      float h = smoothstep(0.05, 0.85, d) * (0.72 + 0.28 * heat) + (big - 0.47) * 0.35;
      vec3 c = mix(vec3(0.34, 0.055, 0.01), vec3(1.0, 0.33, 0.05), smoothstep(0.02, 0.34, h));
      c = mix(c, vec3(1.35, 0.8, 0.3), smoothstep(0.3, 0.62, h)); c = mix(c, vec3(1.7, 1.45, 1.05), smoothstep(0.6, 0.95, h));
      return vec4(c * a, a * (0.35 + 0.5 * smoothstep(0.1, 0.6, h)));
    }`;
  // a ball of fire in flight, 1 across from its middle: turned to you wherever it is seen from, its flames drawn out behind it (+z is its way)
  const FLY_VS = `varying vec2 vP; varying float vDepth;
    void main() {
      vP = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = max(1e-4, length(modelMatrix[0].xyz));
      vec2 b = (viewMatrix * vec4(-modelMatrix[2].xyz, 0.0)).xy / s + vec2(0.0, 0.3); float l = length(b); vec2 u = l > 1e-3 ? b / l : vec2(0.0, 1.0);
      c.xy += (vec2(u.y, -u.x) * position.x + u * position.y * (0.75 + 0.5 * min(l, 1.0))) * s; vDepth = -c.z; gl_Position = projectionMatrix * c;
    }`;
  const FLY_FS = `uniform float uT; uniform float uSeed; uniform float uFogD; varying vec2 vP; varying float vDepth; ${VX.FLAME}
    void main() { vec4 c = flame(vP, uT * 1.5 + uSeed * 9.0, 0.8) * exp(-uFogD * uFogD * vDepth * vDepth * 0.6); if (c.a < 0.004) discard; gl_FragColor = c; }`;
  let flyG = null;
  VX.flameBall = function () {
    if (!flyG) flyG = new THREE.PlaneGeometry(3.6, 4.2).translate(0, 0.5, 0);
    const m = new THREE.Mesh(flyG, premul(mk(FLY_VS, FLY_FS, { uSeed: { value: Math.random() } }, { side: THREE.DoubleSide }))); m.frustumCulled = false; m.renderOrder = 8; m.raycast = () => {}; return m;
  };
  VX.fireMat = fireMat; VX.shellMat = (c1, c2, style) => (style === 'spiral' ? smokeBallMat() : shellMat(tone(c1), tone(c2 ?? 0xffffff), style));
  // ---- the body of a blast. Not a glowing ball: a mass of puffs, round swells with sharp creases between them, that rolls upward as
  // it is seen. All of it burns white at first; then the crowns of the puffs go to soot while fire still shows in the creases, and at
  // the end it is black smoke that is eaten away in holes. It hides what is behind it (it is not added to the picture as light is).
  const BLAST_N = `
    float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
    float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                 mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
    float bil(float n) { float x = 2.0 * n - 1.0; return sqrt(x * x + 0.012); }
    float puff(vec3 p) { float v = 0.0, a = 0.56; for (int i = 0; i < 3; i++) { v += a * bil(vn3(p)); p = p * 2.13 + vec3(7.1, 3.3, 5.7); a *= 0.38; } return v; }
  `;
  const BLAST_VS = `uniform float uT; uniform float uSeed; uniform float uBoil; uniform float uRoll;
    varying vec3 vN; varying vec3 vV; varying vec3 vD; varying float vH; varying float vDepth;
    ${BLAST_N}
    float hgt(vec3 d) { return puff(d * 1.9 + vec3(uSeed * 13.0, uSeed * 5.0 - uRoll, uSeed * 3.0)); }
    vec3 at(vec3 d, out float h) { h = hgt(d); return d * (1.0 + (h - 0.4) * uBoil); }
    void main() {
      vec3 d = normalize(position);
      vec3 t1 = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), t2 = cross(d, t1);
      float h, h1, h2;
      vec3 p0 = at(d, h), p1 = at(normalize(d + t1 * 0.05), h1), p2 = at(normalize(d + t2 * 0.05), h2);
      vec3 n = normalize(cross(p1 - p0, p2 - p0));
      vD = d; vH = h;
      vec4 mv = modelViewMatrix * vec4(p0, 1.0);
      vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz); vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  const BLAST_FS = `uniform float uT; uniform float uA; uniform float uCool; uniform float uSeed; uniform float uRoll; uniform vec3 uTint; ${FOG_U}
    varying vec3 vN; varying vec3 vV; varying vec3 vD; varying float vH;
    ${BLAST_N}
    void main() {
      vec3 N = normalize(vN), V = normalize(vV);
      float facing = clamp(dot(N, V), 0.0, 1.0);
      float fine = vn3(vD * 5.5 + vec3(uSeed * 9.0, -uRoll * 2.4, 1.7)) * 0.62 + vn3(vD * 12.0 + vec3(3.1, -uRoll * 3.6, uSeed * 4.0)) * 0.38;
      float hh = clamp(vH * 1.25, 0.0, 1.0), deep = (1.0 - hh) * (1.0 - hh);
      // how hot: all of it at first; the crowns of the puffs cool in a third of a second, the creases stay alight three times as long
      float temp = 1.5 * (1.0 - uCool / (0.4 + deep * 2.0)) - hh * 0.62 + (fine - 0.5) * 0.7 - (1.0 - facing) * (1.0 - facing) * 0.95;
      vec3 fire = mix(vec3(0.3, 0.02, 0.004), vec3(1.5, 0.3, 0.03), smoothstep(0.1, 0.42, temp));
      fire = mix(fire, vec3(2.5, 1.05, 0.2), smoothstep(0.42, 0.8, temp));
      fire = mix(fire, vec3(2.7, 1.9, 0.9), smoothstep(0.95, 1.7, temp));
      fire *= uTint;
      // soot: nearly black; lit from the fire in the creases beside it, and a little from above
      vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      float sky = dot(N, up) * 0.5 + 0.5, lit = clamp(1.0 - uCool / 1.9, 0.0, 1.0);
      vec3 soot = vec3(0.03, 0.027, 0.025) * (0.25 + 1.3 * sky * sky) * (0.55 + 0.9 * fine) * (0.7 + 0.6 * hh);
      soot += vec3(0.3, 0.06, 0.008) * uTint * lit * (0.06 + 0.94 * deep * deep) * (0.4 + 0.6 * (1.0 - sky));
      float f = smoothstep(-0.04, 0.24, temp);
      vec3 col = mix(soot, fire, f);
      // eaten away as it thins, in holes; soft at its outline
      float th = 1.0 - uA, q = fine * 0.55 + vH * 0.6;
      float dis = smoothstep(th * 1.35 - 0.3, th * 1.35 - 0.04, q);
      float a = smoothstep(0.02, 0.46, facing + (fine - 0.5) * 0.3) * mix(0.93, 1.0, f) * dis * min(1.0, uA * 2.5);
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(uFogC, col, fogv), clamp(a, 0.0, 1.0));
    }`;
  function blastMat() { return mk(BLAST_VS, BLAST_FS, { uA: { value: 1 }, uCool: { value: 0 }, uSeed: { value: Math.random() }, uBoil: { value: 0.4 }, uRoll: { value: 0 }, uTint: { value: col3(0xffffff) } }, {}); }
  let blastGeo = null;
  // a fireball for a blast: swells to about 0.85 r (the blast hurts out to r), then cools, rises and thins to smoke. tint: a colour the flame is multiplied by (white = plain fire)
  const fbPool = [];
  VX.fireball = function (p, r, tint, quick) { // (quick: so many times as fast, for what goes off again and again before the eye)
    // (nowhere to put it: nothing is lit. One switched on without a place stopped every effect's update from then on, 2026-12-18)
    if (!p || !isFinite(p.x + p.y + p.z)) { if (!VX._fbBad) { VX._fbBad = 1; console.error('fireball without a place', new Error().stack); } return null; }
    let o = fbPool.find((x) => !x.on);
    if (!o) { if (fbPool.length >= 14) o = fbPool[0]; else { const m = new THREE.Mesh(blastGeo, blastMat()); m.frustumCulled = false; m.renderOrder = 9; scene.add(m); o = { m }; fbPool.push(o); } }
    o.on = true; o.t = 0; o.r = r; o.pos = (o.pos || new THREE.Vector3()).set(p.x, p.y, p.z); o.m.visible = true; o.spin = Math.random() * 6.283;
    o.m.material.uniforms.uTint.value.set(tint ?? 0xffffff); o.m.material.uniforms.uSeed.value = Math.random(); o.m.rotation.y = o.spin; o.hold = null; o.q = quick || 1;
    return o;
  };
  // a burst of light for a blast that is not fire (purple, blue, green ...): a glowing shell that swells to r and fades
  const bsPool = [];
  // a burst that is not fire (a blink, a pull, a decoy, a blast of another colour): what it is made of, thrown out from p to about r -
  // cold air and a crackle of arcs (blue), soot and grit (violet, dark), a sick murk (green), dust (grey and the rest) - with a
  // short flash of its light. Not a glowing ball.
  const _hb = { h: 0, s: 0, l: 0 };
  VX.burst = function (p, r, col) {
    const c0 = col3(col ?? 0xa070ff); c0.getHSL(_hb, THREE.SRGBColorSpace);
    const h = _hb.h, sat = _hb.s, c = tone(col ?? 0xa070ff), F = G.fx, n = Math.round(8 + r * 6);
    F.flash(p, c.getHex(), 5 + r * 3, 0.12, r * 3 + 3);
    const puff = (cr, cg, cb, a, rise, k) => { for (let i = 0; i < n; i++) { const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.4, 1) * 0.7, rnd(-1, 1)).normalize(), sp = r * rnd(2.2, 3.6); F.norm.spawn(p.x, p.y, p.z, d.x * sp, d.y * sp + rise, d.z * sp, rnd(0.7, 1.2) * k, 0.25 * r, rnd(0.9, 1.4) * r, cr, cg, cb, a, -rise * 0.3, 3.2); } };
    if (sat > 0.2 && h > 0.5 && h < 0.7) { puff(0.74, 0.78, 0.82, 0.3, 0.2, 1); F.arcsOn(p, r * 0.6, r * 0.8, 3, c.getHex()); }
    else if (sat > 0.2 && h >= 0.7 && h < 0.95) { puff(0.08, 0.075, 0.08, 0.55, 0.3, 1.1); F.sparks(p, null, 4, 0xffd0a0, 4); }
    else if (sat > 0.2 && h > 0.18 && h <= 0.5) F.gas(p, n, r * 0.8);
    else puff(0.5, 0.47, 0.43, 0.38, 0.3, 1);
  };
  function updateFireballs(dt) {
    for (const o of bsPool) {
      if (!o.on) continue;
      o.t += dt; const k = Math.min(1, o.t / 0.16), f = Math.max(0, 1 - Math.max(0, o.t - 0.1) / 0.3);
      o.m.scale.setScalar(Math.max(0.05, o.r * (0.2 + 0.8 * (1 - Math.pow(1 - k, 3)))));
      o.m.material.uniforms.uA.value = f * 1.4;
      if (f <= 0) { o.on = false; o.m.visible = false; }
    }
    for (const o of fbPool) {
      if (!o.on) continue;
      o.t += dt * o.q; if (o.hold != null) o.t = o.hold;   // (hold: for looking at one moment of it)
      // (out in a tenth of a second; the crowns of the puffs are soot in a third of one and the creases burn for most of one; then smoke, going up)
      const k = o.t, grow = Math.min(1, k / 0.13), cool = Math.max(0, (k - 0.07) / 0.5), fade = Math.max(0, (k - 0.55) / 0.85), u = o.m.material.uniforms;
      const late = Math.min(2.6, cool), R = o.r * (0.2 + 0.5 * (1 - Math.pow(1 - grow, 3))) * (1 + late * 0.08);
      o.m.scale.set(Math.max(0.05, R), Math.max(0.05, R * (1 + late * 0.12)), Math.max(0.05, R));
      o.m.position.set(o.pos.x, o.pos.y + late * o.r * 0.2, o.pos.z);
      u.uCool.value = cool; u.uA.value = Math.max(0, 1 - fade);
      u.uBoil.value = 0.22 + 0.24 * Math.min(1, k / 0.3);                     // (smooth as it bursts out, lumpier as it slows)
      u.uRoll.value = k * 0.55 + Math.min(1, k / 0.2) * 0.25;                // (the puffs roll upward)
      if (fade >= 1) { o.on = false; o.m.visible = false; }
    }
  }

  // ================================================================ a wall of light standing on a circle (the rim of a holy ground, a barrier)
  const WALL_VS = `varying vec2 vUv; varying float vDepth;
    void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const WALL_FS = `uniform float uT; uniform float uA; uniform vec3 uC; ${FOG_U} varying vec2 vUv;
    ${NOISE}
    void main() {
      float up = 1.0 - vUv.y;
      float streak = fbm(vec2(vUv.x * 40.0, vUv.y * 2.0 - uT * 1.2));
      float a = up * up * (0.35 + 0.65 * streak) * uA;
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(uC, vec3(1.0, 0.95, 0.85), up * 0.25) * fogv * 0.7, clamp(a, 0.0, 1.0));   // (light standing in dusty air at the rim, not a lit curtain)
    }`;
  VX.wall = function (c, r, h, col, dur, o) {
    o = o || {};
    const m = new THREE.Mesh(cylGeo, mk(WALL_VS, WALL_FS, { uA: { value: 0 }, uC: { value: tone(col) } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
    const hd = { pos: c.clone(), r, t: 0, dur: dur ?? Infinity, fade: 0.35, follow: o.follow || null, a0: o.alpha ?? 0.8, lease: o.lease || 0,
      end(f) { if (this.dur > this.t + (f ?? 0.35)) { this.dur = this.t + (f ?? 0.35); this.fade = f ?? 0.35; } },
      touch() { this.seen = this.t; },
      update(dt) {
        this.t += dt;
        if (this.lease && this.t - (this.seen || 0) > this.lease) this.end(0.2);
        if (this.follow) this.pos.copy(this.follow.pos || this.follow);
        m.scale.set(this.r, h, this.r); m.position.set(this.pos.x, this.pos.y + h / 2, this.pos.z);
        m.material.uniforms.uA.value = this.a0 * Math.min(1, this.t / 0.25) * Math.min(1, (this.dur - this.t) / this.fade);
        return this.t < this.dur;
      },
      dispose() { scene.remove(m); m.material.dispose(); this.dead = true; },
    };
    hd.update(0); live.push(hd); return hd;
  };

  // ================================================================ a shell that stays around something (a barrier on you, a ward)
  VX.shield = function (follow, r, col, dur, o) {
    o = o || {};
    const m = new THREE.Mesh(sphGeo, shellMat(tone(col), tone(o.c2 ?? 0xffffff), 'rim')); m.frustumCulled = false; m.renderOrder = 7; scene.add(m);   // (a ward held: a faint shimmer at its rim, the outline of what it guards; no glass ball)
    const hd = { t: 0, dur: dur ?? Infinity, r, dead: false,
      end(f) { this.dur = Math.min(this.dur, this.t + (f ?? 0.3)); },
      update(dt) {
        this.t += dt;
        const p = follow.pos || follow, k = Math.min(1, this.t / 0.2), left = this.dur - this.t;
        m.position.set(p.x, p.y + (o.lift ?? 1), p.z);
        m.scale.setScalar(this.r * (0.6 + 0.4 * k) * (1 + 0.025 * Math.sin(this.t * 6)));
        // (from afar its rim is a thin line on the screen: a little more of it past 6 m, so a ward held 15 m off still reads)
        const cam = G.camera, far = cam ? Math.min(1, Math.max(0, (cam.position.distanceTo(m.position) - 6) / 9)) : 0;
        m.material.uniforms.uA.value = (o.alpha ?? 0.45) * 0.42 * k * Math.min(1, left / 0.3) * (1 + (this.t < 0.3 ? (0.3 - this.t) * 4 : 0)) * (1 + 0.45 * far);
        return left > 0;
      },
      dispose() { scene.remove(m); m.material.dispose(); this.dead = true; },
    };
    live.push(hd); return hd;
  };

  // ================================================================ a meteor falling from `from` to `to` in exactly dur seconds (its blast is the caller's, at the same moment)
  VX.meteor = function (from, to, dur, size) {
    const s = size || 1.2, g = new THREE.Group();
    const rock = new THREE.Mesh(G.Props.PG.dode, new THREE.MeshStandardMaterial({ color: 0x2a1a12, emissive: 0x801800, emissiveIntensity: 0.9, roughness: 0.9, flatShading: true }));
    rock.scale.setScalar(s * 0.7); g.add(rock);
    const fire = new THREE.Mesh(sphGeo, fireMat()); fire.scale.setScalar(s * 1.15); g.add(fire);
    g.position.copy(from); scene.add(g);
    const d = to.clone().sub(from); let t = 0;
    live.push({
      update(dt) {
        t += dt; const k = Math.min(1, t / dur);
        g.position.copy(from).addScaledVector(d, k);
        rock.rotation.x += dt * 4; rock.rotation.z += dt * 3;
        const n = Math.round(60 * dt * 4);
        for (let i = 0; i < n; i++) {
          G.fx.flame.spawn(g.position.x + rnd(-0.5, 0.5) * s, g.position.y + rnd(-0.5, 0.5) * s, g.position.z + rnd(-0.5, 0.5) * s, -d.x / dur * 0.15 + rnd(-1, 1), -d.y / dur * 0.15 + rnd(0, 1.5), -d.z / dur * 0.15 + rnd(-1, 1), rnd(0.3, 0.6), s * 0.9, s * 0.25, 1.6, 1.0, 0.45, 1, -1, 1.5, 1.0, 0.25, 0.05);
          if (Math.random() < 0.5) G.fx.norm.spawn(g.position.x, g.position.y, g.position.z, rnd(-0.6, 0.6), rnd(0, 1), rnd(-0.6, 0.6), rnd(1.2, 2.2), s * 0.6, s * 2.2, 0.12, 0.1, 0.09, 0.55, -0.3, 1);
        }
        return k < 1;
      },
      dispose() { scene.remove(g); rock.material.dispose(); fire.material.dispose(); },
    });
  };

  // ================================================================ a spectral bell hanging above you (弔いの鐘): it swings and flares at each toll
  // (called again over the same one while it still hangs there: it tolls again, and hangs for `dur` from then)
  let bellGeo = null; const bells = [];
  VX.bell = function (follow, dur, tolls) {
    const on = bells.find((b) => b.follow === follow); if (on) return on.again(dur, tolls || []);
    if (!bellGeo) { const pts = []; for (let i = 0; i <= 16; i++) { const y = i / 16; pts.push(new THREE.Vector2(0.2 + 0.8 * Math.pow(1 - y, 2.2) + (y < 0.06 ? 0.08 : 0), y)); } pts.push(new THREE.Vector2(0.001, 1.02)); bellGeo = new THREE.LatheGeometry(pts, 32); } // (wide mouth at the bottom, a closed crown on top)
    const m = new THREE.Mesh(bellGeo, VX.bellMat); m.frustumCulled = false; scene.add(m);   // (one material for every bell: bronze, kept)
    const tolled = new Set();
    let t = 0;
    const me = { follow, again(d, L) { dur = t + d; tolls = (tolls || []).concat(L.map((x) => t + x)); } }; bells.push(me);
    live.push({
      update(dt) {
        t += dt;
        const p = follow.pos || follow, k = Math.min(1, t / 0.4), left = dur - t;
        let flare = 0; for (const tt of tolls || []) { const x = t - tt; if (x >= 0 && x < 0.5) flare = Math.max(flare, 1 - x / 0.5); }
        m.position.set(p.x, p.y + 6.5, p.z); m.scale.setScalar(2.2 * (0.7 + 0.3 * k) * (1 + flare * 0.12));
        m.rotation.z = Math.sin(t * 3.2) * 0.22; m.rotation.y += dt * 0.4;
        m.visible = left > 0.05;
        for (const tt of tolls || []) if (t >= tt && !tolled.has(tt)) { tolled.add(tt); const q = m.position; for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = rnd(0.6, 2.2); G.fx.norm.spawn(q.x + Math.cos(a) * d, q.y + rnd(-0.5, 1.5), q.z + Math.sin(a) * d, Math.cos(a) * 0.4, rnd(-1.5, -0.4), Math.sin(a) * 0.4, rnd(1.2, 2), 0.3, 1.2, 0.5, 0.47, 0.42, 0.35, 1.5, 0.8); } }
        return left > 0;
      },
      dispose() { scene.remove(m); const i = bells.indexOf(me); if (i >= 0) bells.splice(i, 1); },
    });
  };

  // ================================================================ the heart of a gravity well: what it drags in, seen
  // No ball and no ring: dust and grit dragged over the floor in a curl toward the middle, faster the closer they come, and a dark
  // column of dust standing and turning over the middle, thinning as it rises (the floor's own dark pit is the gravity area's)
  VX.vortex = function (c, r, dur, o) {
    o = o || {};
    const hd = { pos: c.clone(), r, t: 0, dur: dur ?? Infinity, dead: false, lease: o.lease || 0,
      end(f) { this.dur = Math.min(this.dur, this.t + (f ?? 0.3)); },
      touch() { this.seen = this.t; },
      update(dt) {
        this.t += dt;
        if (this.lease && this.t - (this.seen || 0) > this.lease) this.end(0.2);
        const left = this.dur - this.t, k = Math.min(1, this.t / 0.4) * Math.min(1, left / 0.3), R = this.r, p = this.pos;
        // (dust swept in along the floor: from the edge, with a turn to it)
        for (let n = 0, m = Math.min(6, R * dt * 14 * k); n < m || Math.random() < m - n; n++) {
          if (n > 6) break;
          const a = Math.random() * 6.28, d = R * rnd(0.55, 1), sp = rnd(2.5, 4.5) * Math.min(1.6, R / 5);
          G.fx.norm.spawn(p.x + Math.cos(a) * d, p.y + 0.15, p.z + Math.sin(a) * d, -Math.cos(a) * sp - Math.sin(a) * sp * 0.8, rnd(0.05, 0.4), -Math.sin(a) * sp + Math.cos(a) * sp * 0.8, d / sp * 0.9, 0.5, 0.9, 0.42, 0.39, 0.35, 0.3 * k, -0.05, 0.4);
          if (Math.random() < 0.5) G.fx.drops.spawn(p.x + Math.cos(a) * d, p.y + 0.1, p.z + Math.sin(a) * d, -Math.cos(a) * sp * 1.2 - Math.sin(a) * sp, rnd(0.5, 2), -Math.sin(a) * sp * 1.2 + Math.cos(a) * sp, d / sp * 0.7, rnd(0.01, 0.02), 0.22, 0.2, 0.18, 2, 0.3, 0.03);
        }
        // (the column over the middle: dark dust going up and round)
        if (Math.random() < dt * 22 * k) { const a = this.t * 4 + Math.random() * 6.28, d = rnd(0.2, 0.7) * Math.min(2, R * 0.15); G.fx.norm.spawn(p.x + Math.cos(a) * d, p.y + rnd(0.1, 0.6), p.z + Math.sin(a) * d, -Math.sin(a) * 2.2, rnd(1.4, 2.6), Math.cos(a) * 2.2, rnd(1.0, 1.5), 0.5, rnd(1.6, 2.4), 0.07, 0.065, 0.065, 0.42 * k, -0.4, 0.8); }
        return left > 0;
      },
      dispose() { this.dead = true; },
    };
    live.push(hd); return hd;
  };

  // ================================================================ the band swept by orbiting blades: bright just behind each blade
  const SPIN_VS = `uniform float uS; varying vec2 vP; varying float vDepth;
    void main() { vP = position.xz * uS; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const SPIN_FS = `uniform float uR; uniform float uHW; uniform float uN; uniform float uPh; uniform float uA; uniform vec3 uC; ${FOG_U} varying vec2 vP;
    void main() {
      float d = length(vP), e = abs(d - uR);
      if (e > uHW) discard;
      float ang = atan(vP.y, vP.x);
      float step = 6.2832 / uN;
      float behind = mod(uPh - ang, step);          // how far this point lies behind the blade ahead of it
      float trail = exp(-behind * 3.2);
      float band = 1.0 - smoothstep(uHW * 0.55, uHW, e);
      float edge = 1.0 - smoothstep(0.0, uHW * 0.3, e);
      float a = trail * trail * trail * edge * uA;   // (only just behind each blade, along its edge: the glint of its passing)
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(uC, vec3(1.0), edge * trail * 0.5) * fogv * 0.45, clamp(a, 0.0, 1.0));
    }`;
  // the ring of blades (回転刃 / 剣舞 / the blade boon): r = their radius, hw = how far either side of it they cut (the hit reach)
  VX.spinRing = function () {
    const m = new THREE.Mesh(areaGeo, mk(SPIN_VS, SPIN_FS, { uS: { value: 1 }, uR: { value: 3 }, uHW: { value: 1.2 }, uN: { value: 6 }, uPh: { value: 0 }, uA: { value: 0 }, uC: { value: tone(0xc8dcff) } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 6; m.visible = false; scene.add(m);
    return {
      m,
      set(pos, y, r, hw, n, ph, a, col) {
        m.visible = a > 0.01; if (!m.visible) return;
        const S = r + hw + 0.2; m.scale.set(S, 1, S); m.position.set(pos.x, y, pos.z);
        const u = m.material.uniforms; u.uS.value = S; u.uR.value = r; u.uHW.value = hw; u.uN.value = n; u.uPh.value = ph; u.uA.value = a * 0.18; if (col !== undefined) tone(col, u.uC.value);   // (the air the blades cut: a faint glint behind each, not a lit band)
      },
    };
  };

  // ================================================================ zones and ultimate auras: one look, on every screen
  const ZONE_AREA = { fire: 'fire', poison: 'poison', heal: 'heal', holy: 'holy', frost: 'frost', gravity: 'gravity', drag: 'gravity', whirl: 'whirl', grasp: 'grasp', arrowrain: 'arrowrain', acid: 'acid', web: 'web' };
  VX.zoneTick = function (z, dt) {
    if (z.noLook) return;   // (one drawn already by another: a teammate's smoke on the host's screen, coop/fxsync.js)
    const p = z.pos, r = z.kind === 'gravity' ? z.r * G.combat.WELL : z.r, left = z.dur - z.t, k = Math.min(1, left * 2), R = Math.random;
    const kind = ZONE_AREA[z.kind];
    if (kind && (!z.vx || z.vx.dead)) z.vx = VX.area(p, r, kind, Infinity, { alpha: z.enemy ? 0.92 : 1, lease: 0.3 });
    if (z.vx) { z.vx.touch(); z.vx.pos.copy(p); z.vx.r = r; if (left < 0.35) z.vx.end(Math.max(0.05, left)); }
    if (z.kind === 'smoke') {
      if (!z.cloud || z.cloud.dead) z.cloud = VX.smokeCloud(p, r, z.dur, { can: !!z.can, t: z.t, lease: 0.3 });
      z.cloud.touch(z.t, z.dur);
    }
    if ((z.kind === 'gravity' || z.kind === 'drag') && r >= 3 && !z.noCore && (!z.vxCore || z.vxCore.dead)) z.vxCore = VX.vortex(p, r, Infinity, { lease: 0.3 });
    if (z.vxCore) { z.vxCore.touch(); z.vxCore.pos.copy(p); if (left < 0.35) z.vxCore.end(Math.max(0.05, left)); }
    const rp = () => { const a = R() * 6.28, d = Math.sqrt(R()) * r; return [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]; };
    switch (z.kind) {
      case 'fire': for (let n = 0; n < r * r * dt * 2.4 * k; n++) { const [x, zz] = rp(); G.fx.flameLick(x, p.y + 0.05, zz, 1.3 + R()); } break;
      case 'poison': case 'acid': if (z.kind === 'poison') for (let n = 0, m = dt * r * 4 * k; n < m || R() < m - n; n++) { if (n > 4) break; const a = R() * 6.283, d = r * (0.84 + R() * 0.1); G.fx.norm.spawn(p.x + Math.cos(a) * d, p.y + 0.18, p.z + Math.sin(a) * d, -Math.cos(a) * 0.12, 0.05, -Math.sin(a) * 0.12, 2.4, 0.5, 1.2, 0.28, 0.29, 0.14, 0.4, 0, 0.6); } // (the murk banks up along its edge)
        if (R() < dt * r * (z.kind === 'poison' ? 5 : 3)) { const [x, zz] = rp(); if (z.kind === 'poison') { G.fx.norm.spawn(x, p.y + 0.3, zz, R() * 0.4 - 0.2, 0.12, R() * 0.4 - 0.2, 3.0, 1.0, 3.4, 0.32, 0.33, 0.17, 0.36 * k, -0.02, 0.5); if (R() < 0.5) { const [x2, z2] = rp(); G.fx.norm.spawn(x2, p.y + 0.1, z2, 0, 0.05, 0, 2.2, 0.6, 2.2, 0.3, 0.31, 0.16, 0.28 * k, 0, 0.5); } } else G.fx.norm.spawn(x, p.y + 0.12, zz, 0, 0.35, 0, 1.0, 0.25, 0.9, 0.4, 0.4, 0.22, 0.22 * k, -0.08, 0.5); } break; // (poison: a murk that hangs low and spreads; acid: fumes off its fizzing)
      case 'heal': case 'holy': for (let n = 0, m = dt * (6 + r * 4); n < m || R() < m - n; n++) { if (n > 5) break; const [x, zz] = rp(); const c = z.kind === 'heal' ? 0.9 : 1.15; G.fx.add.spawn(x, p.y + 0.05 + R() * 0.4, zz, R() * 0.16 - 0.08, 0.45 + R() * 0.55, R() * 0.16 - 0.08, 1.5 + R() * 0.6, 0.07, 0.035, c, c * 0.8, c * 0.5, 0.85, -0.05, 0.4); } break; // (motes of light rising out of it: where it helps, seen from afar)
      case 'frost': if (R() < dt * r * 3) { const [x, zz] = rp(); G.fx.norm.spawn(x, p.y + 0.1, zz, R() * 0.3 - 0.15, 0.08, R() * 0.3 - 0.15, 2.0, 0.5, 1.8, 0.78, 0.82, 0.86, 0.22 * k, 0.02, 0.5); } break; // (cold air: a low mist that creeps out)
      case 'arrowrain': if (R() < dt * 30) { const [x, zz] = rp(); G.fx.tracer(V(x + 1, p.y + 10, zz), V(x, p.y, zz), 0xcfc0a0, 0.02, 0.12); if (R() < 0.3) G.fx.dust(V(x, p.y, zz), V(0, 1, 0), 0x8a8070, 1); } break;
      case 'grasp': if (R() < dt * 8) { const [x, zz] = rp(); G.fx.norm.spawn(x, p.y + 0.1, zz, 0, 1.2, 0, 0.9, 0.3, 0.6, 0.03, 0.028, 0.03, 0.6, 0, 1); } if (R() < dt * 5 * k) { const [x, zz] = rp(); VX.spikes([V(x, p.y, zz)], { kind: 'dark', r: 0.6, h: 1.1, n: 2, dur: 0.45, rise: 0.12 }); } break; // (dark hands clutch up out of it)
      case 'whirl': for (let n = 0; n < 2; n++) { const a = z.t * 5 + n * 3.1 + R() * 0.5, d = r * (0.3 + R() * 0.7); G.fx.norm.spawn(p.x + Math.cos(a) * d, p.y + 0.2 + R() * 0.5, p.z + Math.sin(a) * d, -Math.sin(a) * 3, 0.6, Math.cos(a) * 3, 0.5, 0.25, 0.6, 0.66, 0.7, 0.72, 0.5 * k, 2, 1); } break;
      default: break;
    }
  };
  VX.zoneEnd = function (z) { if (z.vx) { z.vx.end(0.3); z.vx = null; } if (z.vxCore) { z.vxCore.end(0.3); z.vxCore = null; } z.cloud = null; };   // (a cloud thins out on its own, by its time)
  // ================================================================ smoke (発煙弾, 煙幕): a cloud that pours out and stands
  // A smoke zone's look: billows of smoke (camera-facing sheets with fx.js's pictures of smoke on them, each its own size, turning
  // slowly) that pour out of where it starts - a can lying on its side jetting, or the feet of one who vanished - and spread to the
  // zone's radius in about a second, stand thick for its time, then rise a little, swell and thin away over its last 1.6 s. They fade
  // where they meet the floor (no hard line along it) and where they come close to the eye: from inside, a haze over the whole view
  // (thinner than the cloud seen from outside, so a foe's shape still shows) takes their place. One curve, VX.smokeReach, says how far
  // it has spread: combat.js blinds foes and hides you out to that radius, no farther.
  VX.smokeReach = (t) => { const k = Math.min(1, Math.max(0, t) / 1.1); return 0.1 + 0.9 * (1 - Math.pow(1 - k, 2.5)); };
  const SMK_VS = `attribute vec4 iP; attribute vec4 iD; uniform float uFogD; varying float vDepth; varying vec2 vUv; varying float vA; varying float vWY; varying float vG; varying vec3 vRot;
    void main() {
      vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      vec3 w = iP.xyz + (rt * position.x + up * position.y) * iD.x;
      vUv = position.xy; vA = iD.y; vWY = w.y; vG = iP.w; vRot = vec3(cos(iD.z), sin(iD.z), iD.w);
      vec4 mv = viewMatrix * vec4(w, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`;
  const SMK_FS = `uniform sampler2D map; uniform float uLit; uniform vec3 uC; ${FOG_U} varying vec2 vUv; varying float vA; varying float vWY; varying float vG; varying vec3 vRot;
    void main() {
      vec2 q = vec2(vUv.x * vRot.x - vUv.y * vRot.y, vUv.x * vRot.y + vUv.y * vRot.x) + 0.5;
      q = clamp(q, 0.015, 0.985); float c = floor(vRot.z + 0.5);
      vec4 t = texture2D(map, (vec2(mod(c, 2.0), floor(c * 0.5)) + q) * 0.5);
      float a = smoothstep(0.0, 0.72, t.a) * vA * smoothstep(vG - 0.04, vG + 0.3, vWY) * smoothstep(0.6, 2.8, vDepth);   // (its body fuller, its edge soft; soft into the floor; gone right at the eye)
      if (a < 0.004) discard;
      float h = clamp((vWY - vG) / 3.2, 0.0, 1.0);
      float sh = clamp((t.r - 0.58) / 0.42, 0.0, 1.0);   // (the light side of each swell, as the picture has it)
      vec3 col = uC * mix(0.5, 1.2, sh) * (0.55 + 0.6 * h) * (0.2 + 0.8 * uLit);   // (its crowns lit from above, its foot and its folds in its own shadow)
      ${fogAdd}
      gl_FragColor = vec4(mix(uFogC, col, fogv) * a, a);
    }`;
  // the haze over the view from inside a cloud: drawn over the whole screen (not the hands: they are drawn after), a slow mottle in it
  const HAZE_VS = `varying vec2 vS; void main() { vS = position.xy; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
  const HAZE_FS = `uniform float uT; uniform float uA; uniform float uLit; uniform vec3 uC; varying vec2 vS;
    ${NOISE}
    void main() {
      float n = fbm3(vS * vec2(3.2, 2.0) + vec2(uT * 0.07, -uT * 0.05)) * 0.6 + fbm3(vS * 6.0 - vec2(uT * 0.11, 0.0)) * 0.4;
      float a = uA * (0.78 + 0.4 * n) * (0.9 + 0.2 * smoothstep(0.1, 0.75, length(vS)));   // (a little thicker to the sides)
      gl_FragColor = vec4(uC * (0.3 + 0.7 * uLit) * (0.8 + 0.3 * n) * a, a);
    }`;
  const SMK_C = 0x6a6863, HAZE_A = 0.36;   // (the smoke's colour; how thick the haze is, deep inside)
  const smoothstepJ = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  let smkMat = null, hazeM = null;
  const smokeClouds = [];
  VX.smokeCount = () => smokeClouds.length;   // (how many clouds stand: tests/smoke_test.js)
  function smokeMat() {
    if (smkMat) return smkMat;
    smkMat = premul(mk(SMK_VS, SMK_FS, { map: { value: null }, uLit: LIT, uC: { value: tone(SMK_C) } }, {}));
    return smkMat;
  }
  function hazeMesh() {
    if (hazeM) return hazeM;
    hazeM = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), premul(mk(HAZE_VS, HAZE_FS, { uA: { value: 0 }, uLit: LIT, uC: { value: tone(SMK_C) } }, { depthTest: false })));
    hazeM.frustumCulled = false; hazeM.renderOrder = 40; hazeM.visible = false;
    return hazeM;
  }
  // one sheet of the cloud: where it goes (a, d of r, its height), how big, how thick, when it leaves the can, how it turns
  function smokePuffs(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const d = Math.sqrt((i + Math.random()) / n);   // (spread evenly over the ground it covers, from the middle out)
      const low = i % 3 === 0, wisp = i % 5 === 4;   // (a third of them low and wide along the floor; a few small and thin on its crown, so its outline is ragged)
      out.push({ a: Math.random() * Math.PI * 2, d: wisp ? 0.12 + 0.5 * d : 0.08 + 0.76 * d, h: low ? rnd(0.35, 0.6) : wisp ? rnd(1.7, 2.4) : rnd(0.7, 1.5) + (1 - d) * rnd(0.2, 1.1),
        s: (low ? rnd(2.8, 3.6) : wisp ? rnd(1.4, 2.1) : rnd(2.4, 3.4)) * (1.12 - 0.2 * d), al: wisp ? rnd(0.4, 0.6) : rnd(0.7, 0.9),
        delay: (i / n) * 0.38 + Math.random() * 0.06, rot: Math.random() * 6.283, spin: rnd(-0.12, 0.12), cell: Math.floor(Math.random() * 4), seed: Math.random() * 6.283 });
    }
    return out;
  }
  // c: the ground at its middle; r: its full radius; dur: how long it stands; o: { can (a can lies there, jetting), t (time already gone: a
  // late start), lease }
  VX.smokeCloud = function (c, r, dur, o) {
    o = o || {};
    const n = Math.max(12, Math.min(44, Math.round(r * r * 1.75)));
    const g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1);
    g.index = pl.index; g.setAttribute('position', pl.attributes.position);
    const iP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), iD = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    iP.setUsage(THREE.DynamicDrawUsage); iD.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', iP); g.setAttribute('iD', iD);
    g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const m = new THREE.Mesh(g, smokeMat()); m.frustumCulled = false; m.renderOrder = 9;
    if (!smkMat.uniforms.map.value && G.Tex && G.Tex.spr) smkMat.uniforms.map.value = G.Tex.spr.smoke;
    scene.add(m);
    const hz = hazeMesh(); if (!hz.parent) scene.add(hz);
    const puffs = smokePuffs(n), order = puffs.map((p, i) => i), dist = new Float32Array(n), cp = new THREE.Vector3();
    let can = null; const ax = new THREE.Vector3(0, 1, 0);
    if (o.can && G.GrenFX) { can = G.GrenFX.build('g_smoke'); can.rotation.set(0, Math.random() * 6.283, Math.PI / 2); can.position.set(c.x, c.y + 0.042, c.z); scene.add(can); ax.applyEuler(can.rotation); }   // (ax: the way its mouth points)
    const h = { pos: c.clone(), r, t: o.t || 0, dur, dead: false, lease: o.lease || 0, seen: o.t || 0, inside: 0, jet: 0,
      end(f) { if (this.dur > this.t + (f ?? 0.4)) this.dur = this.t + (f ?? 0.4); },
      touch(t, d) { if (t !== undefined) this.t = t; if (d !== undefined) this.dur = d; this.seen = this.t; },
      update(dt) {
        this.t += dt;
        if (this.lease && this.t - this.seen > this.lease) this.end(0.3);
        const t = this.t, left = this.dur - t, fade = Math.max(0, Math.min(1, left / 1.6)), gone = 1 - fade, P = this.pos;
        const cam = G.camera; if (cam) cp.setFromMatrixPosition(cam.matrixWorld);
        // the sheets: out from the middle (each a little after the one before), up as they thin; back to front for the blending
        for (let i = 0; i < n; i++) {
          const q = puffs[i], k = Math.min(1, Math.max(0, t - q.delay) / 1.0), e = 1 - Math.pow(1 - k, 2.6);
          const dd = q.d * r * e + Math.sin(t * 0.35 + q.seed) * 0.25 * e, ang = q.a + Math.sin(t * 0.2 + q.seed) * 0.05;
          const x = P.x + Math.cos(ang) * dd, z = P.z + Math.sin(ang) * dd, y = P.y + 0.3 + (q.h - 0.3) * Math.min(1, e * 1.4) + t * 0.035 + gone * (0.6 + q.h * 0.3);
          const s = q.s * (0.25 + 0.75 * Math.min(1, e * 1.25)) * (1 + 0.3 * gone), a = q.al * Math.min(1, Math.max(0, t - q.delay) / 0.18) * Math.pow(fade, 1.5);
          q.x = x; q.y = y; q.z = z; q.sz = s; q.aa = a; q.rr = q.rot + q.spin * t;
          dist[i] = (x - cp.x) * (x - cp.x) + (y - cp.y) * (y - cp.y) + (z - cp.z) * (z - cp.z);
        }
        order.sort((a, b) => dist[b] - dist[a]);
        const pa = iP.array, da = iD.array;
        for (let j = 0; j < n; j++) { const q = puffs[order[j]], j4 = j * 4; pa[j4] = q.x; pa[j4 + 1] = q.y; pa[j4 + 2] = q.z; pa[j4 + 3] = P.y; da[j4] = q.sz; da[j4 + 1] = q.aa; da[j4 + 2] = q.rr; da[j4 + 3] = q.cell; }
        iP.needsUpdate = true; iD.needsUpdate = true;
        // the jet: hard out of the can's mouth (or round the feet) at first, dying down over 3 s; the can trembles while it pours
        const jr = t < 0.25 ? 60 : t < 3 ? 34 * (1 - (t - 0.25) / 2.75) + 4 : 0;
        this.jet += jr * dt;
        if (can) {
          if (t < 3) { can.position.y = P.y + 0.042 + Math.sin(t * 90) * 0.002 * (1 - t / 3); }
          if (left < 0.05) can.visible = false;
        }
        while (this.jet >= 1) {
          this.jet -= 1;
          let ox = 0, oz = 0, vx, vz;
          if (can) { ox = ax.x * 0.1; oz = ax.z * 0.1; const sp = rnd(3, 6.5); vx = ax.x * sp + rnd(-0.8, 0.8); vz = ax.z * sp + rnd(-0.8, 0.8); }
          else { const a = Math.random() * 6.283, sp = rnd(2, 4.5); vx = Math.cos(a) * sp; vz = Math.sin(a) * sp; }
          G.fx.norm.spawn(P.x + ox, P.y + 0.12, P.z + oz, vx, rnd(0.6, 1.6), vz, rnd(0.7, 1.1), 0.25, rnd(1.2, 1.8), 0.25, 0.245, 0.235, 0.55, -0.3, 2.2);   // (the same grey as the cloud it feeds)
        }
        // how far into the cloud the eye is (for the haze): its spread so far, its height, how thick it still is
        const R = r * VX.smokeReach(t), dx = Math.hypot(cp.x - P.x, cp.z - P.z), hy = cp.y - P.y;
        this.inside = (1 - smoothstepJ(R * 0.62, R * 1.0, dx)) * (1 - smoothstepJ(2.6, 3.6, hy)) * smoothstepJ(-1.5, -0.6, hy) * fade * Math.min(1, t / 0.5);
        this.post = [P.x, P.y + 1.2, P.z, R * 0.95 + 0.4, 1.8, 0.5 * Math.pow(fade, 1.5) * Math.min(1, t / 0.4)];
        let hk = 0; for (const s of smokeClouds) hk = Math.max(hk, s.inside);
        hz.visible = hk > 0.003; hz.material.uniforms.uA.value = HAZE_A * hk;
        if (G.Post) G.Post.smoke = smokeClouds.map((s) => s.post).filter(Boolean);
        return left > 0;
      },
      dispose() {
        scene.remove(m); g.dispose(); if (can) scene.remove(can); this.dead = true; this.inside = 0;
        const i = smokeClouds.indexOf(this); if (i >= 0) smokeClouds.splice(i, 1);
        let hk = 0; for (const s of smokeClouds) hk = Math.max(hk, s.inside);
        hz.visible = hk > 0.003; hz.material.uniforms.uA.value = HAZE_A * hk;
        if (G.Post) G.Post.smoke = smokeClouds.map((s) => s.post).filter(Boolean);
      },
    };
    smokeClouds.push(h);
    h.update(0);
    live.push(h);
    return h;
  };
  // an ultimate's aura centred on c (the caster / a fixed spot / the orbital beam's point)
  VX.auraTick = function (a, c, dt) {
    const k = a.kind || a.k, R = Math.random;
    if (!a.vx || a.vx.dead) {
      if (k === 'fire') a.vx = VX.area(c, a.r, 'fire', Infinity, { lease: 0.3 });
      else if (k === 'drain') a.vx = VX.area(c, a.r, 'blood', Infinity, { lease: 0.3 });
      else if (k === 'holy') { a.vx = VX.area(c, a.r, 'holy', Infinity, { lease: 0.3 }); a.vx2 = VX.wall(c, a.r, 2.6, 0xffe8a0, Infinity, { alpha: 0.55, lease: 0.3 }); }
      else if (k === 'beam') a.vx = VX.pillar(c, a.r, 45, 0xffe8b0, Infinity, { c2: 0xffffff, groundKind: 'fire', speed: 5, lease: 0.3 });
    }
    if (a.vx) { a.vx.touch && a.vx.touch(); a.vx.pos.copy(c); }
    if (a.vx2) { a.vx2.touch && a.vx2.touch(); a.vx2.pos.copy(c); }
    if (k === 'fire' && R() < dt * 24) { const an = R() * 6.28, d = Math.sqrt(R()) * a.r; G.fx.flameLick(c.x + Math.cos(an) * d, c.y + 0.1, c.z + Math.sin(an) * d, 1.8, a.col); }
    else if (k === 'drain' && R() < dt * 22) { const an = R() * 6.28, d = a.r * (0.5 + R() * 0.5); G.fx.norm.spawn(c.x + Math.cos(an) * d, c.y + 0.3, c.z + Math.sin(an) * d, -Math.cos(an) * d * 0.9, rnd(1, 2.5), -Math.sin(an) * d * 0.9, 0.9, 0.16, 0.05, 0.36, 0.03, 0.03, 0.8, 0, 0.6); }
    else if (k === 'holy' && R() < dt * 16) G.fx.add.spawn(c.x + rnd(-a.r, a.r) * 0.7, c.y + R() * 2, c.z + rnd(-a.r, a.r) * 0.7, rnd(-0.1, 0.1), 0.3 + R() * 0.3, rnd(-0.1, 0.1), 1.4, 0.04, 0.03, 0.66, 0.56, 0.38, 0.8, -0.05, 0.6);
    else if (k === 'beam') for (let i = 0; i < 2; i++) { const an = R() * 6.28, d = Math.sqrt(R()) * a.r; G.fx.flame.spawn(c.x + Math.cos(an) * d, c.y + 0.1, c.z + Math.sin(an) * d, rnd(-0.5, 0.5), rnd(2, 6), rnd(-0.5, 0.5), rnd(0.3, 0.6), 0.5, 0.1, 1.6, 1.3, 0.8, 1, -1, 1, 1.0, 0.5, 0.1); }
  };
  VX.auraEnd = function (a) { if (a.vx) { a.vx.end(0.4); a.vx = null; } if (a.vx2) { a.vx2.end(0.4); a.vx2 = null; } };

  // ================================================================ motes that rise around someone for a while (a buff you can see on yourself)
  // returns { end() }: gone at once. aura: they came with an ultimate that goes on round him, and go when it is ended before its time (on a
  // friend's screen by VX.motesEnd: js/coop/fxsync.js)
  const auraMotes = [];
  VX.motesEnd = (follow) => { for (const m of auraMotes) if (m.follow === follow) m.end(); };
  VX.motes = function (follow, col, dur, rate, aura) {
    const c = tone(col); let t = 0;
    const me = {
      follow, end() { dur = 0; },
      update(dt) {
        t += dt; const p = follow.pos || follow, n = (rate || 30) * dt * 0.6;
        for (let i = 0; i < n || Math.random() < n - i; i++) {
          const a = Math.random() * 6.28, d = rnd(0.5, 1.1);
          G.fx.add.spawn(p.x + Math.cos(a) * d, p.y + rnd(0, 1.8), p.z + Math.sin(a) * d, -Math.cos(a) * 0.25, rnd(0.6, 1.6), -Math.sin(a) * 0.25, rnd(0.5, 0.9), 0.045, 0.015, c.r * 0.8, c.g * 0.8, c.b * 0.8, 0.85, -0.2, 0.6);
          if (i > 6) break;
        }
        return t < dur;
      },
      dispose() { const i = auraMotes.indexOf(me); if (i >= 0) auraMotes.splice(i, 1); },
    };
    if (aura) auraMotes.push(me);
    live.push(me); return me;
  };

  // ================================================================ a tube of light between two points (a dimensional tear, a dash's streak): r = its reach
  VX.tube = function (a, b, r, col, dur, o) {
    o = o || {};
    const m = new THREE.Mesh(cylGeo, beamMat(col, o.c2 ?? 0xffffff, o.speed ?? 3)); m.frustumCulled = false; m.renderOrder = 8; scene.add(m);
    m.material.uniforms.uEnds.value = 1;
    const inner = o.core === false ? null : new THREE.Mesh(cylGeo, beamMat(o.c2 ?? 0xffffff, 0xffffff, (o.speed ?? 3) * 1.6));
    if (inner) { inner.frustumCulled = false; inner.renderOrder = 8; inner.material.uniforms.uEnds.value = 1; scene.add(inner); }
    const d = b.clone().sub(a), len = d.length() || 0.01, q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    let t = 0;
    live.push({
      update(dt) {
        t += dt; const k = Math.min(1, t / 0.08), f = Math.min(1, (dur - t) / Math.min(0.3, dur * 0.5));
        m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.copy(q); m.scale.set(r * (0.5 + 0.5 * k), len, r * (0.5 + 0.5 * k));
        m.material.uniforms.uA.value = f * (o.alpha ?? 1) * (0.85 + 0.15 * Math.sin(t * 37));
        if (inner) { inner.position.copy(m.position); inner.quaternion.copy(q); inner.scale.set(r * 0.22, len, r * 0.22); inner.material.uniforms.uA.value = f * 0.8; }
        return t < dur;
      },
      dispose() { scene.remove(m); m.material.dispose(); if (inner) { scene.remove(inner); inner.material.dispose(); } },
    });
  };

  // ================================================================ a beam held from frame to frame (a sweeping laser, a wall of force)
  // set(a, b, r, rv) every frame: r is its radius, the reach of its hit test; rv (optional) a flatter height for a low beam you jump over.
  // It fades away a moment after it stops being set.
  const UP = V(0, 1, 0), _bx = V(), _bz = V(), _bm = new THREE.Matrix4();
  // ('chain' for its colour: links of iron from a to b instead - r half a link's width, rv how far it hangs in the middle; hide, from: not drawn on
  // this screen, or from elsewhere than what the others are told. All there are at once are one mesh)
  const CHAIN_MAX = 2000, CHAIN_P = 2.3; let chains = null;
  function chainMesh() {
    if (chains) return chains;
    const g = new THREE.TorusGeometry(1, 0.28, 4, 9); g.scale(1.6, 1, 1);
    chains = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 0.5, metalness: 0.7 }), CHAIN_MAX);
    chains.count = 0; chains.frustumCulled = false; chains.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(chains); return chains;
  }
  const _cp = V(), _cd = V(), _cn = V(), _cs = V();
  function layChain(h) {
    const M = chainMesh(), A = h.from || h.a, L = A.distanceTo(h.b), n = Math.min(CHAIN_MAX - M.count, Math.ceil(L / (h.r * CHAIN_P))); if (!(L > 0.05) || n < 1) return;
    _cd.subVectors(h.b, A);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n; _cp.copy(A).addScaledVector(_cd, u); _cp.y -= 4 * u * (1 - u) * h.sag;
      _bx.copy(_cd); _bx.y -= 4 * (1 - 2 * u) * h.sag; _bx.normalize(); _cn.crossVectors(_bx, UP); if (_cn.lengthSq() < 1e-4) _cn.set(1, 0, 0); _cn.normalize(); _bz.crossVectors(_bx, _cn);
      if (i & 1) { _cs.copy(_cn); _cn.copy(_bz); _bz.copy(_cs).negate(); }
      _bm.makeBasis(_bx, _cn, _bz).scale(_cs.setScalar(h.r)).setPosition(_cp); M.setMatrixAt(M.count++, _bm);
    }
  }
  function chainRay() {
    const h = { t: 0, seen: -9, gone: false, a: V(), b: V(), r: 0.045, sag: 0,
      set(a, b, r, sag) { this.a.copy(a); this.b.copy(b); this.r = r || 0.045; this.sag = sag || 0; this.seen = this.t; },
      update(dt) { this.t += dt; if (this.t - Math.max(0, this.seen) > 0.12) return false; if (this.seen >= 0 && !this.hide) layChain(this); return true; },
      dispose() { this.gone = true; } };
    live.push(h); return h;
  }
  VX.ray = function (col, c2, alpha) { // (alpha: fainter, for a wake that marks where something passed)
    if (col === 'chain') return chainRay();
    const m = new THREE.Mesh(cylGeo, beamMat(col, c2 ?? 0xffffff, 7)); m.frustumCulled = false; m.renderOrder = 8; m.material.uniforms.uEnds.value = 1; scene.add(m);
    const inner = new THREE.Mesh(cylGeo, beamMat(c2 ?? 0xffffff, 0xffffff, 9)); inner.frustumCulled = false; inner.renderOrder = 8; inner.material.uniforms.uEnds.value = 1; scene.add(inner);
    const h = { t: 0, seen: 0, gone: false, al: alpha ?? 1,
      set(a, b, r, rv) {
        const d = b.clone().sub(a), len = d.length() || 0.01; d.divideScalar(len);
        m.position.copy(a).addScaledVector(d, len * 0.5);
        _bx.crossVectors(d, UP);
        if (rv == null || _bx.lengthSq() < 1e-4) { m.quaternion.setFromUnitVectors(UP, d); rv = r; }
        else { _bx.normalize(); _bz.crossVectors(_bx, d); m.quaternion.setFromRotationMatrix(_bm.makeBasis(_bx, d, _bz)); } // (x across, level; z upright)
        m.scale.set(r, len, rv);
        inner.position.copy(m.position); inner.quaternion.copy(m.quaternion); inner.scale.set(r * 0.28, len, rv * 0.28);
        this.seen = this.t;
      },
      update(dt) {
        this.t += dt; const age = this.t - this.seen, f = age < 0.07 ? 1 : Math.max(0, 1 - (age - 0.07) / 0.2);
        m.material.uniforms.uA.value = f * this.al * (0.85 + 0.15 * Math.sin(this.t * 41)); inner.material.uniforms.uA.value = f * this.al * 0.85;
        return f > 0;
      },
      dispose() { scene.remove(m); scene.remove(inner); m.material.dispose(); inner.material.dispose(); this.gone = true; },
    };
    live.push(h); return h;
  };
  // (a held beam: make one the first time, or again once the last one has faded)
  VX.hold = (h, col, c2) => (h && !h.gone ? h : VX.ray(col, c2));

  // ================================================================ a held upright sheet of light (the blade under a sweeping beam)
  // set(a, b, ha, hb) every frame: a, b = its foot on the floor, ha, hb = its height above a and above b. Bright along the floor and the top edge.
  const CURT_VS = `varying vec2 vUv; varying float vDepth;
    void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const CURT_FS = `uniform float uT; uniform float uA; uniform vec3 uC; uniform float uLen; ${FOG_U} varying vec2 vUv;
    ${NOISE}
    void main() {
      float y = vUv.y, foot = pow(1.0 - y, 5.0), top = pow(y, 8.0);
      float streak = fbm(vec2(vUv.x * uLen * 0.6, y * 2.5 - uT * 2.2));
      float ends = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.9, 1.0, vUv.x));
      float a = (0.1 + 0.75 * foot + 0.5 * top) * (0.45 + 0.75 * streak) * ends * uA;
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(mix(uC, vec3(1.0), foot * 0.45 + top * 0.3) * fogv, clamp(a, 0.0, 1.0));
    }`;
  function curtMat(col) { return mk(CURT_VS, CURT_FS, { uA: { value: 1 }, uC: { value: tone(col) }, uLen: { value: 10 } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); }
  VX.curtain = function (col) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Mesh(g, curtMat(col)); m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
    const h = { t: 0, seen: 0, gone: false,
      set(a, b, ha, hb) {
        const p = g.attributes.position.array;
        p[0] = a.x; p[1] = a.y; p[2] = a.z; p[3] = b.x; p[4] = b.y; p[5] = b.z;
        p[6] = b.x; p[7] = b.y + hb; p[8] = b.z; p[9] = a.x; p[10] = a.y + ha; p[11] = a.z;
        g.attributes.position.needsUpdate = true; m.material.uniforms.uLen.value = Math.max(1, a.distanceTo(b));
        this.seen = this.t;
      },
      update(dt) {
        this.t += dt; const age = this.t - this.seen, f = age < 0.07 ? 1 : Math.max(0, 1 - (age - 0.07) / 0.2);
        m.material.uniforms.uA.value = f * (0.85 + 0.15 * Math.sin(this.t * 33));
        return f > 0;
      },
      dispose() { scene.remove(m); g.dispose(); m.material.dispose(); this.gone = true; },
    };
    live.push(h); return h;
  };
  VX.holdCurtain = (h, col) => (h && !h.gone ? h : VX.curtain(col));

  // ================================================================ a fan-shaped shock running out over the floor (a cone attack): the band is the front, the fan its reach
  const FAN_VS = `uniform float uS; varying vec2 vP; varying float vDepth;
    void main() { vP = position.xz * uS; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const FAN_FS = `uniform float uLit; uniform float uT; uniform float uR; uniform float uRmax; uniform float uHalf; uniform float uDir; uniform float uNear; uniform float uA; uniform vec3 uC; ${FOG_U} varying vec2 vP;
    ${NOISE} ${G.fx.WALLS_GL}
    void main() {
      float d = length(vP);
      if (d > uRmax + 0.05 || behindWall(vP)) discard;
      float ang = atan(vP.y, vP.x), da = abs(mod(ang - uDir + 3.14159265, 6.2831853) - 3.14159265);
      float inFan = 1.0 - smoothstep(uHalf - 0.05, uHalf + 0.02, da);
      float near = 1.0 - smoothstep(uNear - 0.1, uNear, d);
      float m = max(inFan, near);
      if (m < 0.01) discard;
      float e = abs(d - uR);
      float band = exp(-e * 2.6) * (d <= uR + 0.6 ? 1.0 : 0.0);
      float trail = d < uR ? exp(-(uR - d) * 0.35) * 0.45 : 0.0;
      float edge = inFan * (1.0 - smoothstep(0.0, 0.08, abs(da - uHalf))) * (d < uR ? 0.5 : 0.0); // the two sides of the fan, lit where the front has been
      float n = fbm(vP * 0.6 + uT * 0.5), n2 = fbm(vP * 1.7 - uT * 0.8);
      // (dust: the front is a band of it thrown up, more of it settling behind; the front's foot lit a little by the blow; the sides of
      // the fan only where the dust has been)
      float dust = clamp((band * 0.75 + trail * 0.8 + edge * 0.5) * smoothstep(0.2, 0.75, n * 0.6 + n2 * 0.55), 0.0, 0.75) * m * uA;
      float core = exp(-e * e * 14.0) * (d <= uR + 0.3 ? 1.0 : 0.0) * m * uA;
      ${fogAdd}
      if (dust < 0.01 && core < 0.01) discard;
      gl_FragColor = vec4(uC * core * 0.12 * fogv + mix(uFogC, vec3(0.4, 0.37, 0.33) * uLit, fogv) * dust, dust);
    }`;
  // c: the apex on the floor, f: the middle of the fan, r: its reach, half: its half angle (radians), dur: the time its front takes to reach r
  // (the same curve as a nova: abilities time the hits with VX.novaTime). o: { near: a full circle of this radius around the apex that is hit too, col,
  // walls: h, as a nova's: it stops at the first wall each way }
  VX.fan = function (c, f, r, half, dur, o) {
    o = o || {};
    const mid = Math.atan2(f.z, f.x), W = o.walls ? G.fx.wallsAt(c, o.walls, r, mid, half + 0.06) : null;
    const m = new THREE.Mesh(areaGeo, premul(mk(FAN_VS, FAN_FS, { ...G.fx.wallsU(W), uS: { value: r + 1 }, uR: { value: 0 }, uRmax: { value: r }, uHalf: { value: half }, uDir: { value: mid }, uNear: { value: o.near || 0 }, uA: { value: 1 }, uC: { value: tone(o.col ?? 0xe0d0b0) }, uLit: LIT },
      { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    m.frustumCulled = false; m.renderOrder = 4; m.scale.set(r + 1, 1, r + 1); m.position.set(c.x, c.y + 0.06, c.z); scene.add(m);
    const life = dur + 0.4; let t = 0;
    live.push({
      update(dt) {
        t += dt; const k = Math.min(1, t / dur), u = m.material.uniforms;
        u.uR.value = r * ease(k); u.uA.value = t < dur ? 1 : Math.max(0, 1 - (t - dur) / 0.4);
        return t < life;
      },
      dispose() { scene.remove(m); m.material.dispose(); },
    });
    // dust thrown out along the fan
    for (let i = 0; i < 24; i++) { const a = mid + (Math.random() * 2 - 1) * half, k = W ? Math.min(1, W.at(a) / r) : 1, s = rnd(0.6, 1) * r / dur * 0.85 * k, d0 = 1.6 * k; G.fx.norm.spawn(c.x + Math.cos(a) * d0, c.y + 0.15, c.z + Math.sin(a) * d0, Math.cos(a) * s, rnd(0.2, 1.2), Math.sin(a) * s, dur * 1.1, 0.25, 1.0, 0.72, 0.68, 0.62, 0.4, 0, 1.5); } // (low, and starting clear of the caster's eyes)
  };

  // ================================================================ a breath of fire: a stream of it blown over a fan (the fire blower's, fieldfoes.js K.flame)
  // A stream, not things thrown: it goes with the pipe as that turns, so every puff of it is kept as a place in the fan (how far along its way, how far to a
  // side) and set in the world anew each frame. Narrow and white at the mouth, wide, red and ragged at the end of its reach; where a wall stands in its way it
  // spreads over it. All the breaths there are at once are one mesh. Under it the floor is scorched, as far as it burns and no farther.
  const BR_MAX = 260, BR_T = 0.5, BR_N = 96, brJets = [], brPuffs = [], brSpare = [];
  let brGeo = null, brMat = null, brNoiseT = null, brRun = null;
  // (its noise: one small sheet that repeats, two kinds of it - made here, not worked out for every pixel)
  function brNoise() {
    if (brNoiseT) return brNoiseT;
    const S = 128, d = new Uint8Array(S * S * 4), h = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
    const lat = [8, 16, 32, 64].map((p, k) => { const L = new Float32Array(p * p * 2); for (let i = 0; i < p * p; i++) { L[i * 2] = h(i % p, (i / p) | 0, k * 3 + 1); L[i * 2 + 1] = h(i % p, (i / p) | 0, k * 3 + 2); } return [p, L]; });
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = [0, 0]; let a = 0.52, sum = 0;
      for (const [p, L] of lat) {
        const u = x / S * p, w = y / S * p, xi = u | 0, yi = w | 0, fx = u - xi, fy = w - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), x1 = (xi + 1) % p, y1 = (yi + 1) % p;
        for (let c = 0; c < 2; c++) { const q = (X, Y) => L[(Y * p + X) * 2 + c], t = q(xi, yi) + (q(x1, yi) - q(xi, yi)) * sx, b = q(xi, y1) + (q(x1, y1) - q(xi, y1)) * sx; v[c] += a * (t + (b - t) * sy); }
        sum += a; a *= 0.5;
      }
      const o = (y * S + x) * 4; for (let c = 0; c < 2; c++) d[o + c] = Math.max(0, Math.min(255, Math.round(((v[c] / sum - 0.5) * 1.7 + 0.5) * 255))); d[o + 2] = 0; d[o + 3] = 255;
    }
    const t = brNoiseT = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }
  // iP: where, how big; iD: how hot, how thick, its own number, how far gone; iV: the way it goes (as long as it is drawn out along it), the floor under it
  const BR_VS = `attribute vec4 iP; attribute vec4 iD; attribute vec4 iV; varying vec2 vQ; varying vec4 vD; varying float vY; varying float vDepth; varying float vNear;
    void main() {
      vec4 c = modelViewMatrix * vec4(iP.xyz, 1.0);
      vec2 w = (viewMatrix * vec4(iV.xyz, 0.0)).xy + vec2(0.0, 0.42); float l = max(length(w), 0.3); vec2 u = w / l;
      vec2 o = (vec2(u.y, -u.x) * position.x + u * position.y * (1.0 + l)) * iP.w;
      c.xy += o; vQ = position.xy * 2.0; vD = iD; vDepth = -c.z; vNear = smoothstep(0.2, 0.3 + 1.1 * iP.w, vDepth); vY = iP.y + dot(viewMatrix[1].xy, o) - iV.w;
      gl_Position = projectionMatrix * c;
    }`;
  const BR_FIRE = `
    vec3 fireCol(float h) {
      vec3 c = mix(vec3(0.09, 0.012, 0.004), vec3(1.15, 0.17, 0.016), smoothstep(0.04, 0.36, h));
      c = mix(c, vec3(1.85, 0.56, 0.06), smoothstep(0.32, 0.72, h)); return mix(c, vec3(2.8, 1.5, 0.42), smoothstep(0.78, 1.25, h));
    }`;
  const BR_FS = `uniform sampler2D map; uniform float uT; uniform float uFogD; varying vec2 vQ; varying vec4 vD; varying float vY; varying float vDepth; varying float vNear; ${BR_FIRE}
    void main() {
      float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
      vec2 p = vQ * vec2(0.27, 0.11) + vD.z * vec2(7.31, 3.17);
      float n1 = texture2D(map, p + vec2(0.0, -uT * 0.42)).r, n2 = texture2D(map, p * 2.7 + vec2(n1 * 0.2, -uT * 1.3)).g, n3 = texture2D(map, p * 6.3 + vec2(n2 * 0.22, -uT * 2.3)).r, th = 1.0 - abs(n2 * 2.0 - 1.0);
      float f = (1.0 - r2) * 1.05 + (n1 - 0.5) * 1.7 + (n2 - 0.5) * 1.2 + (n3 - 0.5) * 0.55 - 0.18 - vD.w * 1.15 - 1.9 * smoothstep(0.45, 1.0, r2) - 0.95 * (1.0 - vNear);
      float a = smoothstep(0.0, 0.24, f) * vD.y * smoothstep(-0.03, 0.22, vY) * smoothstep(0.0, 0.35, vNear) * (0.36 + 0.64 * smoothstep(1.6, 6.0, vDepth));
      if (a < 0.008) discard;
      float h = vD.x + (min(f, 1.0) - 0.7) * 0.42 + (th - 0.72) * 0.62 + (n3 - 0.5) * 0.4 + (n1 - 0.5) * 0.3, fv = exp(-uFogD * uFogD * vDepth * vDepth * 0.6);
      gl_FragColor = vec4(fireCol(h) * a * fv, a * (0.5 + 0.4 * smoothstep(0.0, 0.5, h)));
    }`;
  // the floor under it: black, embers in its cracks, licked by the light of what burns over it
  const BRF_VS = `uniform float uS; varying vec2 vP; varying float vDepth; void main() { vP = position.xz * uS; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const brFloorFS = () => `uniform sampler2D map; uniform float uT; uniform float uR; uniform float uA; uniform float uHalf; uniform float uDir; uniform float uFogD; uniform float uSeed; varying vec2 vP; varying float vDepth; ${G.fx.WALLS_GL} ${BR_FIRE}
    void main() {
      float d = length(vP); if (d > uR || behindWall(vP)) discard;
      vec2 q = vP * 0.11 + uSeed; float n = texture2D(map, q).r, n2 = texture2D(map, q * 3.1).g, sa = mod(atan(vP.y, vP.x) - uDir + 3.14159265, 6.2831853) - 3.14159265, lick = texture2D(map, vec2(sa * 0.55 + uSeed, d * 0.1 - uT * 0.85)).g;
      float da = abs(sa), rag = (n2 - 0.5) * 0.3;
      float in1 = (1.0 - smoothstep(-0.3, 0.0, (da - uHalf) * max(d, 0.8) + rag)) * (1.0 - smoothstep(uR - 0.7, uR, d + rag)) * smoothstep(0.3, 1.4, d);
      float crack = 1.0 - smoothstep(0.0, 0.07, abs(n - 0.5)), heat = clamp(crack * 0.12 + (lick - 0.4) * 1.5, 0.0, 1.0) * uA;
      float a = in1 * (0.5 + 0.35 * n2) * uA, fv = exp(-uFogD * uFogD * vDepth * vDepth);
      if (a < 0.01) discard;
      gl_FragColor = vec4(fireCol(heat * 0.62) * in1 * heat * 0.8 * fv, a * 0.72);
    }`;
  const brFloorMat = () => premul(mk(BRF_VS, brFloorFS(), { ...G.fx.wallsU(), map: { value: brNoise() }, uS: { value: 1 }, uR: { value: 0 }, uA: { value: 0 }, uHalf: { value: 0.4 }, uDir: { value: 0 }, uSeed: { value: Math.random() } }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  function brMesh() {
    if (!brGeo) {
      const pl = new THREE.PlaneGeometry(1, 1), ia = () => new THREE.InstancedBufferAttribute(new Float32Array(BR_MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
      brGeo = new THREE.InstancedBufferGeometry(); brGeo.index = pl.index; brGeo.setAttribute('position', pl.attributes.position);
      for (const k of ['iP', 'iD', 'iV']) brGeo.setAttribute(k, ia()); brGeo.instanceCount = 1; brGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      brMat = premul(mk(BR_VS, BR_FS, { map: { value: brNoise() } }, {}));
    }
    const m = new THREE.Mesh(brGeo, brMat); m.frustumCulled = false; m.renderOrder = 10; return m;
  }
  function brJet() {
    const j = { gone: false, on: false, seen: 9, rd: 9, k: 0, lv: 0, t: 0, acc: 0, q: Math.random(), p: Math.random(), sm: 0, sp: 0, ch: 0, m: V(), o: V(), yaw: 0, yl: 0, half: 0.4, R: 1, W: null, n: 0, w: G.world, fl: null,
      light: { pos: V(), color: '#ff8a38', intensity: 0, range: 12, flame: 0, emit: false, ph: 0, prio: 4, steady: true, breath: true } };
    if (j.w && j.w.lightSources) j.w.lightSources.push(j.light);
    brJets.push(j);
    if (!brRun) { const m = brMesh(); scene.add(m); brRun = { m, update: (dt) => brStep(dt), dispose() { for (const q of brJets) brDrop(q); brJets.length = 0; for (const p of brPuffs) brSpare.push(p); brPuffs.length = 0; brGeo.instanceCount = 0; scene.remove(m); brRun = null; } }; live.push(brRun); }
    return j;
  }
  function brDrop(j) {
    j.gone = true; const L = j.w && j.w.lightSources, i = L ? L.indexOf(j.light) : -1; j.light.intensity = 0; if (i >= 0) L.splice(i, 1);
    if (j.fl) { scene.remove(j.fl); j.fl.material.dispose(); j.fl = null; }
  }
  const brDir = (yaw) => Math.atan2(Math.cos(yaw), Math.sin(yaw));
  // a frame of it (h: what it gave the time before, or nothing): m the mouth, o the point of the fan on the floor, yaw the way it goes (a foe's), half the
  // fan's half angle, R how far it burns, W where walls stop it (FX.wallsAt from o). It dies down by itself once it is no longer blown
  VX.breath = function (h, m, o, yaw, half, R, W) {
    const j = h && !h.gone ? h : brJet();
    if (!j.on || j.seen > 0.3) { j.yl = yaw; j.t = 0; j.acc = 1; }
    j.m.copy(m); j.o.copy(o); j.yaw = yaw; j.half = half; j.R = R; j.W = W; j.on = true; j.seen = 0; return j;
  };
  // before it, while it is drawn (k 0..1): a pilot flame at the mouth that grows, the air drawn in to it
  VX.breathReady = function (h, m, yaw, k, dt) {
    const j = h && !h.gone ? h : brJet(), fx = Math.sin(yaw), fz = Math.cos(yaw), FX = G.fx; j.m.copy(m); j.yaw = yaw; j.k = k; j.rd = 0;
    for (let n = Math.floor(dt * (46 + 40 * k) + Math.random()); n > 0; n--) { const s = 0.09 + 0.15 * k * k; FX.flame.spawn(m.x + fx * 0.02 + rnd(-0.012, 0.012), m.y + s * 0.42, m.z + fz * 0.02 + rnd(-0.012, 0.012), fx * 0.35, 0.3, fz * 0.35, rnd(0.09, 0.16), s, s * 0.6, 3.2, 1.5, 0.5, 0.95, 0, 0, 1.3, 0.35, 0.08); }
    if (Math.random() < dt * 40) FX.add.spawn(m.x + fx * 0.03, m.y + 0.03, m.z + fz * 0.03, 0, 0, 0, 0.09, 0.2 + 0.4 * k, 0.12 + 0.25 * k, 0.9, 0.36, 0.1, 0.7, 0, 0);
    if (Math.random() < dt * 60 * k) { const a = rnd(-1.2, 1.2) + yaw, u = rnd(-0.5, 0.6), l = rnd(0.5, 1.0), T = rnd(0.16, 0.28), x = Math.sin(a) * l, z = Math.cos(a) * l, y = u * l; FX.norm.spawn(m.x + x, m.y + y, m.z + z, -x / T, -y / T, -z / T, T, 0.2, 0.05, 0.42, 0.38, 0.34, 0.16, 0, 0); if (Math.random() < 0.6) FX.streak.spawn(m.x + x, m.y + y, m.z + z, -x / T, -y / T, -z / T, T, 0.007, 1.5, 0.55, 0.14, 0, 0, 0.05); }
    return j;
  };
  VX.breathCount = () => brPuffs.length;
  function brStep(dt) {
    const ft = foeDt(dt), FX = G.fx, cam = G.camera, cx = cam.matrixWorld.elements[12], cy = cam.matrixWorld.elements[13], cz = cam.matrixWorld.elements[14], keep = Math.max(0.5, FX.keep === undefined ? 1 : FX.keep);
    for (let i = brJets.length - 1; i >= 0; i--) {
      const j = brJets[i], lit = j.on && j.seen < 0.06, m = j.m;
      j.seen += ft; j.rd += ft; j.t += ft; j.lv = lit ? Math.min(1, j.lv + ft / 0.06) : Math.max(0, j.lv - ft / 0.3); j.yl += (j.yaw - j.yl) * Math.min(1, ft * 14);
      const s = Math.sin(j.yaw), c = Math.cos(j.yaw), y0 = j.o.y, far = Math.hypot(m.x - cx, m.y - cy, m.z - cz), lod = keep * (far > 45 ? 0.45 : far > 26 ? 0.7 : 1);
      // the light of it: over the middle of what burns, unsteady
      const fk = 0.82 + 0.12 * Math.sin(j.t * 31 + i * 2) + 0.1 * Math.sin(j.t * 53 + i) + rnd(-0.06, 0.06);
      if (j.lv > 0) { const L = Math.min(j.R * 0.45, j.W ? Math.max(0.6, j.W.at(brDir(j.yaw)) - 0.7) : 99); j.light.pos.set(j.o.x + s * L, y0 + 1.15, j.o.z + c * L); j.light.intensity = 30 * j.lv * fk; j.light.range = 12; }
      else if (j.rd < 0.06) { j.light.pos.set(m.x + s * 0.25, m.y - 0.1, m.z + c * 0.25); j.light.intensity = (1.5 + 4 * j.k * j.k) * fk; j.light.range = 6; }
      else j.light.intensity = 0;
      if (lit && ft > 0) {
        // (set off evenly in time, whatever the frame's length: the stream has no gaps in it)
        const step = 1 / (BR_N * lod); j.acc += ft; let q = Math.floor(j.acc / step); j.acc -= q * step;
        for (; q > 0 && brPuffs.length < BR_MAX; q--) {
          const p = brSpare.pop() || {}; brPuffs.push(p); p.j = j; p.T = BR_T * rnd(0.85, 1.1); p.t = j.acc + (q - 1) * step; j.q = (j.q + 0.61803) % 1; p.a = (j.q * 2 - 1) * rnd(0.9, 1); p.f = rnd(0.8, 1); j.p = (j.p + 0.7549) % 1; p.h = j.p * 1.65 + 0.4; p.s = rnd(0.85, 1.2) * (lod < 0.8 ? 1.25 : 1); p.n = Math.random(); p.side = Math.random() < 0.5 ? -1 : 1; j.n++;
        }
        // its sparks, its smoke, the scorched floor
        const inFan = (r0, r1) => { const r = rnd(r0, r1) * j.R, a = brDir(j.yaw + rnd(-0.94, 0.94) * j.half * Math.min(1, 0.25 + r / 3)), w = j.W ? j.W.at(a) : 99; return [Math.cos(a), Math.sin(a), Math.min(r, w - 0.25), w]; };
        for (j.sp += ft * 34 * lod; j.sp >= 1; j.sp--) { const [x, z, r] = inFan(0.02, 0.7), v = rnd(4, 10); FX.streak.spawn(j.o.x + x * r, m.y + rnd(-0.35, 0.4), j.o.z + z * r, x * v + rnd(-1, 1), rnd(0.3, 2.6), z * v + rnd(-1, 1), rnd(0.25, 0.6), rnd(0.006, 0.012), 2.8, 1.2, 0.3, 3, 1.6, 0.045); }
        for (j.sm += ft * 18 * lod; j.sm >= 1; j.sm--) { const [x, z, r] = inFan(0.6, 1); FX.norm.spawn(j.o.x + x * r, y0 + rnd(1.1, 1.9), j.o.z + z * r, x * 1.2, rnd(0.8, 1.5), z * 1.2, rnd(0.9, 1.5), 0.5, rnd(1.4, 2.1), 0.085, 0.074, 0.066, 0.45, -0.4, 0.8); }
        if ((j.ch -= ft) <= 0) { j.ch = 0.45; const [x, z, r] = inFan(0.25, 0.85), X = j.o.x + x * r, Z = j.o.z + z * r, f = G.world.floorBelow(X, y0 + 0.6, Z); if (Math.abs(f - y0) < 1.2) FX.decal(V(X, f + 0.01, Z), V(0, 1, 0), 'scorch', rnd(1.3, 2.1), true); }
        FX.add.spawn(m.x + s * 0.1, m.y, m.z + c * 0.1, s * 2, 0, c * 2, 0.06, rnd(0.24, 0.36), 0.2, 1.4, 0.62, 0.18, 0.6, 0, 0);
      }
      // (it is let off: a last cough of smoke at the mouth)
      if (j.on && !lit) { j.on = false; for (let k = 0; k < 5; k++) FX.norm.spawn(m.x + s * 0.1, m.y, m.z + c * 0.1, s * rnd(0.3, 1.4), rnd(0.4, 1), c * rnd(0.3, 1.4), rnd(0.6, 1.1), 0.12, rnd(0.5, 0.8), 0.08, 0.07, 0.065, 0.45, -0.3, 1.4); }
      // the floor
      if (j.lv > 0 && !j.fl && j.W) { j.fl = new THREE.Mesh(areaGeo, brFloorMat()); j.fl.frustumCulled = false; j.fl.renderOrder = 4; scene.add(j.fl); }
      if (j.fl) { const u = j.fl.material.uniforms, S = j.R + 0.2; j.fl.scale.set(S, 1, S); j.fl.position.set(j.o.x, y0 + 0.05, j.o.z); u.uS.value = S; u.uR.value = j.R * Math.min(1, j.t / 0.2); u.uA.value = j.lv; u.uHalf.value = j.half; u.uDir.value = brDir(j.yaw); if (j.W) { u.uW.value = j.W.d; u.uWs.value.set(j.W.hf, j.W.m); } }
      if (!lit && j.lv <= 0 && j.n <= 0 && j.rd > 0.12) { brDrop(j); brJets.splice(i, 1); }
    }
    // the puffs: each where it is by now
    for (let i = brPuffs.length - 1; i >= 0; i--) {
      const p = brPuffs[i], j = p.j; p.t += ft * (j.on ? 1 : 1.5);
      if (p.t >= p.T) { j.n--; brPuffs[i] = brPuffs[brPuffs.length - 1]; brPuffs.pop(); p.j = null; brSpare.push(p); continue; }
      const k = p.t / p.T, e = 1 - Math.pow(1 - k, 1.75), S = (0.13 + 1.6 * Math.pow(e, 0.72)) * p.s, rr = e * (j.R - 0.42 * S) * p.f;
      const ang = p.a * Math.max(0, j.half - 0.3 * S / Math.max(rr, 0.9)) * Math.min(1, 0.35 + e * 1.3), dir = brDir(j.yaw - (j.yaw - j.yl) * e * 0.6 + ang), x = Math.cos(dir), z = Math.sin(dir), w = j.W ? j.W.at(dir) - 0.3 * S : 99, b = (1 - e) * (1 - e);
      let r = rr, up = 0, sd = 0; if (r > w) { const ov = r - w; r = Math.max(0, w); up = Math.min(1.1, ov * 0.42); sd = p.side * Math.min(0.55, ov * 0.3); }
      p.x = j.o.x + x * r - z * sd + (j.m.x - j.o.x) * b; p.z = j.o.z + z * r + x * sd + (j.m.z - j.o.z) * b; p.y = j.m.y + (j.o.y + p.h - j.m.y) * Math.pow(e, 0.55) * Math.min(1, 0.12 + e * 4.2) + 0.9 * e * b + 0.3 * k * k + up;
      p.S = S; const st = (1.9 - 1.5 * e) * (up > 0 ? 0.3 : 1); p.vx = x * st; p.vz = z * st; p.vy = (j.o.y + p.h - j.m.y) / j.R * st + 0.25 * k; p.k = k; p.e = e;
      const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz; p.d = dx * dx + dy * dy + dz * dz;
    }
    brPuffs.sort((a, b) => b.d - a.d);
    const P = brGeo.attributes.iP, D = brGeo.attributes.iD, W = brGeo.attributes.iV, n = brPuffs.length;
    for (let i = 0; i < n; i++) {
      const p = brPuffs[i], o = i * 4, k = p.k;
      P.array[o] = p.x; P.array[o + 1] = p.y; P.array[o + 2] = p.z; P.array[o + 3] = p.S; D.array[o] = 1.12 - 0.95 * p.e; D.array[o + 1] = Math.min(1, k / 0.05) * 0.95; D.array[o + 2] = p.n; D.array[o + 3] = Math.pow(k, 2.2) * 0.85 - 0.25 * (1 - p.e);
      W.array[o] = p.vx; W.array[o + 1] = p.vy; W.array[o + 2] = p.vz; W.array[o + 3] = p.j.o.y;
    }
    brGeo.instanceCount = n; for (const a of [P, D, W]) { a.updateRange.offset = 0; a.updateRange.count = Math.max(4, n * 4); a.needsUpdate = true; }
    return brJets.length > 0 || n > 0;
  }

  // ================================================================ something that rises out of the floor (a stone wall): its mesh grows to full height
  VX.rise = function (mesh, h, y0, dur) {
    let t = 0; const sx = mesh.scale.x, sz = mesh.scale.z;
    live.push({ update(dt) { t += dt; const k = Math.min(1, t / (dur || 0.18)), e = 1 - (1 - k) * (1 - k); mesh.scale.set(sx, Math.max(0.02, h * e), sz); mesh.position.y = y0 + h * e / 2; return k < 1; }, dispose() {} });
  };

  // ================================================================ timing on game time (for the effects' own steps)
  const timers = [];
  // foe: on the foes' clock - slowed, stopped or hurried as they are (game.js enemyTimeScale) - for what a blow of theirs shows step by step
  // while the blow itself goes by that clock
  function foeDt(dt) { return dt * (G.game.enemyTimeScale ?? 1); }
  function setGameTimeout(fn, ms, foe) { timers.push({ t: (ms || 0) / 1000, fn, foe: !!foe }); }
  VX.after = setGameTimeout;

  // ================================================================ the hit view (development): the shapes the hit tests use, drawn for a moment
  VX.debug = false;
  const dbg = [];
  VX.dbgCircle = function (c, r, col) {
    if (!VX.debug || !scene) return;
    const pts = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; pts.push(V(c.x + Math.cos(a) * r, c.y + 0.12, c.z + Math.sin(a) * r)); }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col ?? 0xff00ff, depthTest: false, transparent: true }));
    l.renderOrder = 99; scene.add(l); dbg.push({ o: l, t: 0.8 });
  };
  VX.dbgLane = function (a, f, len, w, col) {
    if (!VX.debug || !scene) return;
    const d = V(f.x, 0, f.z).normalize(), s = V(d.z, 0, -d.x).multiplyScalar(w / 2), b = a.clone().addScaledVector(d, len);
    const pts = [a.clone().add(s), b.clone().add(s), b.clone().sub(s), a.clone().sub(s), a.clone().add(s)].map((p) => p.setY(p.y + 0.12));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col ?? 0xff00ff, depthTest: false, transparent: true }));
    l.renderOrder = 99; scene.add(l); dbg.push({ o: l, t: 1.2 });
  };

  // ================================================================ set-up, warm-up, update
  VX.init = function (sc) {
    scene = sc;
    areaGeo = new THREE.PlaneGeometry(2, 2, 1, 1); areaGeo.rotateX(-Math.PI / 2);
    domeGeo = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    sphGeo = new THREE.SphereGeometry(1, 28, 18);
    blastGeo = new THREE.IcosahedronGeometry(1, 14);
    cylGeo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true);
    coneGeo = new THREE.ConeGeometry(1, 1, 28, 1, true);
    VX.geo = { area: areaGeo, dome: domeGeo, sph: sphGeo, cyl: cylGeo, cone: coneGeo };
    // one of each kind of material, for the shader warm-up
    const add = (m) => { m.visible = false; m.frustumCulled = false; scene.add(m); warmMeshes.push(m); };
    add(new THREE.Mesh(areaGeo, areaMat('fire'))); add(new THREE.Mesh(areaGeo, areaMat('poison')));
    add(new THREE.Mesh(domeGeo, shellMat(0xffffff, 0xffffff, 'energy')));
    add(new THREE.Mesh(cylGeo, beamMat(0xffffff))); add(new THREE.Mesh(areaGeo, curtMat(0xffffff)));
    add(new THREE.Mesh(sphGeo, fireMat())); add(VX.flameBall()); add(new THREE.Mesh(blastGeo, blastMat()));
    add(new THREE.Mesh(arcGeo(0.5, 1, 1, 4), mk(SLASH_VS, SLASH_FS, { uP: { value: 0 }, uA: { value: 0 }, uC: { value: col3(0xffffff) }, uTail: { value: 0.5 } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
    add(new THREE.Mesh(waveGeo(4, 2), mk(WAVE_VS, WAVE_FS, { uA: { value: 0 }, uHalf: { value: 2 } }, { side: THREE.DoubleSide })));
    add(new THREE.Mesh(arcGeo(0.5, 1, 1, 4), crescentMat(0xffffff)));
    add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mk(SHEET_VS, SHEET_FS, { uA: { value: 0 }, uFront: { value: 0 }, uHalf: { value: 1 } }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); // (the great wave's sheet of water on the ground: 大津波)
    for (const k of ['rock', 'ice', 'bone', 'blood', 'dark']) spikeKind(k);
    chainMesh();
    // the rime over a frozen foe (enemies.js rime) and the crystal a reaction drops (element.js): made here, so that they are warm
    // (coats over a foe's body, enemies.js coat: frost settling on what faces up - shoulders, head, the top of a blade - and a sick
    // green-brown murk in blotches with a wet sheen. Drawn over its parts, a little proud of them; the pattern sticks to each part)
    const COAT_VS = `varying vec3 vL; varying vec3 vN; varying float vDepth;
      void main() { vL = position; vN = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
    const COAT_FS = `uniform float uKind; uniform float uT; uniform float uLit; ${FOG_U} varying vec3 vL; varying vec3 vN;
      ${NOISE}
      void main() {
        vec3 p = vL * (uKind < 0.5 ? 7.0 : 3.6);
        float n = fbm(p.xy + p.z * 0.37) * 0.5 + fbm(p.zy * 1.13 + 3.7) * 0.5, n2 = fbm(p.xz * 2.3 + 1.1);
        vec3 col; float a;
        if (uKind < 0.5) { float up = smoothstep(-0.2, 0.75, vN.y); a = smoothstep(0.52, 0.66, n * 0.75 + n2 * 0.25 + up * 0.3) * 0.9; col = vec3(0.74, 0.78, 0.82) * (0.55 + 0.6 * uLit) * (0.8 + 0.35 * n2); }
        else { a = smoothstep(0.38, 0.5, n) * 0.92; col = mix(vec3(0.06, 0.075, 0.012), vec3(0.17, 0.19, 0.04), n2) * (0.55 + 0.6 * uLit) + vec3(0.12, 0.13, 0.05) * smoothstep(0.78, 0.92, n2) * uLit; }
        ${fogAdd}
        if (a < 0.02) discard;
        gl_FragColor = vec4(mix(uFogC, col, fogv), a);
      }`;
    VX.coatMat = { frost: mk(COAT_VS, COAT_FS, { uKind: { value: 0 }, uLit: LIT }, {}), poison: mk(COAT_VS, COAT_FS, { uKind: { value: 1 }, uLit: LIT }, {}) };
    add(new THREE.Mesh(sphGeo, VX.coatMat.frost)); add(new THREE.Mesh(sphGeo, VX.coatMat.poison));
    if (G.enemies && G.enemies.daubMat) { const sp = new THREE.Sprite(G.enemies.daubMat()); add(sp); }   // (the mark daubed on a marked foe)
    VX.bellMat = new THREE.MeshStandardMaterial({ color: 0x5c4a30, metalness: 0.85, roughness: 0.48, side: THREE.DoubleSide });
    add(new THREE.Mesh(sphGeo, VX.bellMat));
    add(new THREE.Mesh(sphGeo, smokeBallMat()));   // (a shot of darkness: VX.shellMat('spiral'))
    { const g = new THREE.InstancedBufferGeometry(), pl = new THREE.PlaneGeometry(1, 1); g.index = pl.index; g.setAttribute('position', pl.attributes.position);
      g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array([0, -500, 0, -501]), 4)); g.setAttribute('iD', new THREE.InstancedBufferAttribute(new Float32Array([0.01, 0, 0, 0]), 4)); g.instanceCount = 1;
      add(new THREE.Mesh(g, smokeMat())); const hz = new THREE.Mesh(hazeMesh().geometry, hazeMesh().material); add(hz); }   // (the smoke cloud's sheets and its haze: VX.smokeCloud)
    VX.rimeMat = new THREE.MeshStandardMaterial({ color: 0xd0dae2, emissive: 0x0c1216, roughness: 0.45, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false });
    VX.crystalMat = new THREE.MeshStandardMaterial({ color: 0xb0a890, emissive: 0x2a2620, roughness: 0.35, metalness: 0, flatShading: true, vertexColors: true });
    add(new THREE.Mesh(sphGeo, VX.rimeMat)); add(new THREE.Mesh(sphGeo, VX.crystalMat));
    add(brMesh()); add(new THREE.Mesh(areaGeo, brFloorMat()));   // (a breath of fire: its puffs, and the floor under it)
    // (the fan of a cone attack, the wall of light round a holy ground, the band under orbiting blades: made at their first use before)
    add(new THREE.Mesh(areaGeo, premul(mk(FAN_VS, FAN_FS, { ...G.fx.wallsU(), uS: { value: 1 }, uR: { value: 0 }, uRmax: { value: 1 }, uHalf: { value: 1 }, uDir: { value: 0 }, uNear: { value: 0 }, uA: { value: 0 }, uC: { value: col3(0xffffff) }, uLit: LIT }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))));
    add(new THREE.Mesh(cylGeo, mk(WALL_VS, WALL_FS, { uA: { value: 0 }, uC: { value: col3(0xffffff) } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
    add(new THREE.Mesh(areaGeo, mk(SPIN_VS, SPIN_FS, { uS: { value: 1 }, uR: { value: 1 }, uHW: { value: 1 }, uN: { value: 6 }, uPh: { value: 0 }, uA: { value: 0 }, uC: { value: col3(0xffffff) } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide })));
  };
  // shown (far below the world) while the renderer compiles: the first use never stalls
  VX.warmShow = function () { const saved = warmMeshes.map((m) => [m, m.visible]); for (const m of warmMeshes) { m.visible = true; m.position.set(0, -500, 0); } return () => { for (const [m, v] of saved) m.visible = v; }; };
  VX.setFog = function (color, density) { FOG.c.value.set(color); FOG.d.value = density; };
  VX.setLit = function (k) { LIT.value = k; };
  // ================================================================ 秘伝 (classes.js): 飛燕's flying crescent, 一閃's shaft of light
  // a crescent of a blade's edge: thick in the middle, tapering to two points, its leading (outer) edge white-hot, shimmering as it flies
  const CRES_FS = `uniform float uT; uniform float uA; uniform vec3 uC; uniform float uSeed; ${FOG_U}
    varying float vU; varying float vV2;
    ${NOISE}
    void main() {
      float th = sin(3.14159 * vU);                // 0 at the two points, 1 in the middle
      float inner = 1.0 - th;                     // the inner edge comes out to meet the outer one towards the points
      if (vV2 < inner) discard;
      float w = (vV2 - inner) / max(1.0 - inner, 0.001);
      float hot = pow(w, 9.0);
      float n = vnoise(vec2(vU * 26.0 - uT * 9.0 + uSeed * 7.0, w * 3.0));
      vec3 col = mix(uC, vec3(1.0, 0.97, 0.92), hot * 0.8);
      float a = (0.1 + 0.9 * pow(w, 3.0)) * smoothstep(0.0, 0.18, th) * (0.8 + 0.4 * n) * uA;
      ${fogAdd}
      if (a < 0.01) discard;
      gl_FragColor = vec4(col * fogv * 1.5, clamp(a, 0.0, 1.0));
    }`;
  const crescentMat = (col) => mk(SLASH_VS, CRES_FS, { uA: { value: 1 }, uC: { value: tone(col) }, uSeed: { value: Math.random() } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  let cresGeo = null, cresGlowGeo = null, scarGeo = null;
  const cresGeos = () => { if (cresGeo) return; cresGeo = arcGeo(0.86, 1.25, 2.4, 36); cresGlowGeo = arcGeo(0.6, 1.5, 2.7, 36); scarGeo = new THREE.PlaneGeometry(1, 1); scarGeo.rotateX(-Math.PI / 2); };
  // 飛燕: from a along dir for len (the caller stops it short of a wall: broke = 1, it shatters there) at speed m/s, tilted about its line of
  // flight. Its edge in three thin layers (some body to it) inside a wide glow; afterimages left behind it; a shallow glowing cut and
  // sparks on the floor under it (when the floor is near); at a wall it bursts into splinters of light. The hits are classes.js's own.
  VX.skySlash = function (a, dir, len, speed, col, broke, tilt) {
    cresGeos();
    const d = dir.clone().normalize(), g = new THREE.Group(), UPV = V(0, 1, 0);
    g.rotation.order = 'YXZ';
    g.rotation.set(-Math.asin(Math.max(-1, Math.min(1, d.y))), Math.atan2(d.x, d.z), tilt || 0);
    const mats = [];
    const layer = (geo, alpha, y) => { const mt = crescentMat(col); mt.uniforms.uA.value = alpha; const m = new THREE.Mesh(geo, mt); m.position.y = y; m.frustumCulled = false; m.renderOrder = 9; g.add(m); mats.push([mt, alpha]); };
    layer(cresGlowGeo, 0.35, 0);
    for (const y of [-0.05, 0, 0.05]) layer(cresGeo, y ? 0.55 : 1, y);
    scene.add(g);
    const ghosts = [], scar = { dark: new THREE.MeshBasicMaterial({ color: 0x140c08, transparent: true, opacity: 0.55, depthWrite: false }), glow: new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), parts: [] };
    let s = 0, t = 0, ghostT = 0, scarS = 0, sparkT = 0, endT = -1;
    const posAt = (k) => a.clone().addScaledVector(d, k);
    const place = (k) => { g.position.copy(posAt(k)).addScaledVector(d, -1.05); }; // (the middle of its edge at k)
    place(0);
    live.push({
      update(dt) {
        t += dt;
        if (endT < 0) {
          s = Math.min(len, s + speed * dt);
          place(s);
          ghostT -= dt;
          if (ghostT <= 0) { ghostT = 0.022; const m = new THREE.Mesh(cresGeo, crescentMat(col)); m.frustumCulled = false; m.renderOrder = 8; m.rotation.copy(g.rotation); m.position.copy(g.position); scene.add(m); ghosts.push({ m, t: 0 }); }
          const p = posAt(s), fl = G.world.floorBelow(p.x, p.y + 0.2, p.z);
          if (fl > -50 && p.y - fl < 1.9) {
            while (scarS + 0.35 <= s) {
              const q = posAt(scarS + 0.175), f2 = G.world.floorBelow(q.x, q.y + 0.2, q.z); scarS += 0.35;
              if (f2 < -50 || q.y - f2 > 1.9) continue;
              for (const [mt, w, up] of [[scar.dark, 0.09, 0.015], [scar.glow, 0.025, 0.02]]) { const m = new THREE.Mesh(scarGeo, mt); m.position.set(q.x, f2 + up, q.z); m.rotation.y = Math.atan2(d.x, d.z); m.scale.set(w, 1, 0.38); m.renderOrder = 7; scene.add(m); scar.parts.push(m); }
            }
            sparkT -= dt; if (sparkT <= 0) { sparkT = 0.05; G.fx.sparks(V(p.x, fl + 0.05, p.z), UPV, 2, col, 4); }
          } else scarS = s;
          if (s >= len) {
            endT = 0;
            if (broke) { // shattered on the wall: splinters of its light fly back off it
              const e = posAt(len), back = d.clone().negate();
              G.fx.sparks(e, back, 26, col, 9); G.fx.sparks(e, back, 10, 0xffffff, 6); G.fx.flash(e, col, 45, 0.18, 8); G.fx.dust(e, back, 0x8a8070, 5);
              for (let i = 0; i < 5; i++) {
                const m = new THREE.Mesh(cresGeo, crescentMat(col)); m.frustumCulled = false; m.renderOrder = 9; m.position.copy(e); m.rotation.set(rnd(-1, 1), rnd(0, 6.3), rnd(-1, 1)); m.scale.setScalar(rnd(0.18, 0.32)); scene.add(m);
                ghosts.push({ m, t: 0, life: 0.32, v: V(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(3, 6)).addScaledVector(d, -2) });
              }
            }
          }
        } else {
          endT += dt;
          const k = Math.max(0, 1 - endT / (broke ? 0.06 : 0.14));
          for (const [mt, al] of mats) mt.uniforms.uA.value = al * k;
          if (!broke) { place(len + endT * speed * 0.5); g.scale.setScalar(1 + endT * 1.5); } // (out of reach it spreads and fades)
          if (k <= 0) g.visible = false;
        }
        for (let i = ghosts.length - 1; i >= 0; i--) {
          const gh = ghosts[i]; gh.t += dt; const k = 1 - gh.t / (gh.life || 0.16);
          if (gh.v) gh.m.position.addScaledVector(gh.v, dt);
          gh.m.material.uniforms.uA.value = Math.max(0, k) * (gh.v ? 0.9 : 0.42);
          if (k <= 0) { scene.remove(gh.m); gh.m.material.dispose(); ghosts.splice(i, 1); }
        }
        scar.dark.opacity = 0.55 * Math.min(1, Math.max(0, 1 - t / 2.6) * 1.6); scar.glow.opacity = 0.9 * Math.max(0, 1 - t / 0.7); // (the cut's glow dies first, the cut itself in 2.6 s)
        return t < 2.6 || ghosts.length > 0;
      },
      dispose() { scene.remove(g); for (const [mt] of mats) mt.dispose(); for (const gh of ghosts) { scene.remove(gh.m); gh.m.material.dispose(); } for (const m of scar.parts) scene.remove(m); scar.dark.dispose(); scar.glow.dispose(); },
    });
  };
  // 一閃: a thick shaft of light from a to b (0.8 m across, the width its hit test uses), there at once, held a moment with a wide halo
  // round it, then thinning to a thread and gone in half a second
  VX.focusBeam = function (a, b, col) {
    const d = b.clone().sub(a), len = d.length() || 0.01, q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    const outer = new THREE.Mesh(cylGeo, beamMat(col, 0xdff0ff, 6)), core = new THREE.Mesh(cylGeo, beamMat(0xffffff, 0xffffff, 10)), halo = new THREE.Mesh(cylGeo, beamMat(col, col, 3));
    for (const m of [halo, outer, core]) { m.frustumCulled = false; m.renderOrder = 8; m.material.uniforms.uEnds.value = 2; m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.copy(q); scene.add(m); }
    const R = 0.4, HOLD = 0.07, DUR = 0.5; let t = 0;
    live.push({
      update(dt) {
        t += dt;
        const k = t < HOLD ? 1 : Math.max(0, 1 - (t - HOLD) / (DUR - HOLD)), thin = Math.max(0.06, Math.pow(k, 1.8)), pulse = t < HOLD ? 1.15 : 1;
        outer.scale.set(R * thin * pulse, len, R * thin * pulse); outer.material.uniforms.uA.value = Math.min(1, k * 1.3);
        core.scale.set(R * 0.3 * Math.max(0.1, thin), len, R * 0.3 * Math.max(0.1, thin)); core.material.uniforms.uA.value = k;
        const hs = R * 2.4 * (1 + t * 2); halo.scale.set(hs, len, hs); halo.material.uniforms.uA.value = 0.22 * Math.max(0, 1 - t / 0.2);
        return t < DUR;
      },
      dispose() { for (const m of [outer, core, halo]) { scene.remove(m); m.material.dispose(); } },
    });
  };
  // 一閃 from what throws a bolt (a crossbow, a nail, a harpoon): the light goes with the bolt, a shaft drawn out behind it for as long as it
  // flies, and thins away where it ends
  VX.focusStreak = function (p, col) {
    const from = p.pos.clone(), tail = from.clone(), head = from.clone(), d = V(0, 0, 0), up = V(0, 1, 0), LEN = 9, OUT = 0.35; let t = 0, end = 0;
    const outer = new THREE.Mesh(cylGeo, beamMat(col, 0xdff0ff, 6)), core = new THREE.Mesh(cylGeo, beamMat(0xffffff, 0xffffff, 10));
    for (const m of [outer, core]) { m.frustumCulled = false; m.renderOrder = 8; m.material.uniforms.uEnds.value = 2; m.visible = false; scene.add(m); }
    live.push({
      update(dt) {
        t += dt; if (p.dead || p.stuck || !G.combat.projectiles.includes(p)) end += dt; else head.copy(p.pos);
        d.copy(head).sub(tail); const L = d.length(), keep = end ? LEN * Math.max(0, 1 - end / OUT) : LEN;
        if (L > keep) tail.addScaledVector(d, 1 - keep / L);
        d.copy(head).sub(tail); const len = d.length(), k = Math.max(0, 1 - end / OUT);
        for (const m of [outer, core]) m.visible = len > 0.05;
        if (len > 0.05) {
          const r = 0.13 * (0.35 + 0.65 * k); outer.scale.set(r, len, r); core.scale.set(r * 0.3, len, r * 0.3); d.multiplyScalar(1 / len);
          for (const m of [outer, core]) { m.position.copy(tail).addScaledVector(d, len / 2); m.quaternion.setFromUnitVectors(up, d); }
          outer.material.uniforms.uA.value = 0.9 * k; core.material.uniforms.uA.value = k;
        }
        return end < OUT && t < 8;
      },
      dispose() { for (const m of [outer, core]) { scene.remove(m); m.material.dispose(); } },
    });
  };
  VX.clear = function () {
    for (const e of live) e.dispose(); live.length = 0;
    for (const o of fbPool) { o.on = false; o.m.visible = false; }
    for (const o of bsPool) { o.on = false; o.m.visible = false; }
    for (const k in spk) { spk[k].list.length = 0; spk[k].mesh.count = 0; }
    if (chains) chains.count = 0;
    timers.length = 0;
    for (const d of dbg) scene.remove(d.o); dbg.length = 0;
  };
  VX.update = function (dt) {
    if (!scene) return;
    TIME.value += dt;
    for (let i = timers.length - 1; i >= 0; i--) { const t = timers[i]; t.t -= t.foe ? foeDt(dt) : dt; if (t.t <= 0) { timers.splice(i, 1); try { t.fn(); } catch (e) { console.error(e); } } }
    if (chains) chains.count = 0;
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; let ok = false; try { ok = e.update(dt); } catch (err) { console.error(err); } if (!ok) { e.dispose(); live.splice(i, 1); } }
    if (chains && chains.count) chains.instanceMatrix.needsUpdate = true;
    updateSpikes(dt); updateFireballs(dt);
    for (let i = dbg.length - 1; i >= 0; i--) { const d = dbg[i]; d.t -= dt; if (d.t <= 0) { scene.remove(d.o); d.o.geometry.dispose(); dbg.splice(i, 1); } }
  };
  VX.liveCount = () => live.length;
  // ================================================================ 居合斬り (abilities.js A.rushCut)
  // Both are drawn with the slash's and the crescent's shaders (warmed in VX.init): no program of their own.
  // The wake: the air torn along the run, laid frame by frame from a to b (the blade's height): two thin sheets crossed along the way
  // (one level, one upright, so that it reads from any side), a line of steel bright down the middle of each, fading out w to either
  // side. Each piece fades on its own, the oldest first, over dur. o: { w, dur, a (its strength) }
  VX.rushTrail = function (a, b, col, o) {
    o = o || {};
    const d = V(b.x - a.x, b.y - a.y, b.z - a.z), L = d.length(); if (L < 0.02 || !scene) return;
    d.divideScalar(L);
    const w = o.w ?? 0.3, dur = o.dur ?? 0.45;
    const s = V(-d.z, 0, d.x); if (s.lengthSq() < 0.04) s.set(1, 0, 0); s.normalize();
    const up = V().crossVectors(s, d).normalize();
    const pos = [], au = [], av = [], idx = [], N = Math.max(1, Math.ceil(L / 0.5));
    let base = 0;
    for (const [sd, ww] of [[s, w], [up, w * 0.55]]) {
      for (let i = 0; i <= N; i++) {
        const k = i / N, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k;
        pos.push(x - sd.x * ww, y - sd.y * ww, z - sd.z * ww, x, y, z, x + sd.x * ww, y + sd.y * ww, z + sd.z * ww);
        au.push(0.5, 0.5, 0.5); av.push(0, 0.95, 0);
        if (i < N) { const r = base + i * 3; idx.push(r, r + 1, r + 3, r + 1, r + 4, r + 3, r + 1, r + 2, r + 4, r + 2, r + 5, r + 4); }
      }
      base += (N + 1) * 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1)); g.setAttribute('aV', new THREE.Float32BufferAttribute(av, 1)); g.setIndex(idx);
    // (uP runs 0.5 -> 1.5 over dur: every point of the piece is at 0.5 along, so all of it fades together)
    const mat = mk(SLASH_VS, SLASH_FS, { uP: { value: 0.5 }, uA: { value: o.a ?? 1 }, uC: { value: tone(col) }, uTail: { value: 1 } }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 8;
    scene.add(m);
    let t = 0;
    live.push({
      update(dt) { t += dt; mat.uniforms.uP.value = 0.5 + Math.min(1, t / dur); return t < dur; },
      dispose() { scene.remove(m); g.dispose(); mat.dispose(); },
    });
  };
  // A foe cut as the run goes through it (c its middle, dir the run's way, r its size): the blade's line laid across it at once, faint
  // (it has been cut and has not felt it yet); at delay s the cut opens: a crescent of the edge flares across it, spreads and is gone
  let rushLineGeo = null;
  VX.rushMark = function (c, dir, col, r, delay) {
    if (!scene) return;
    cresGeos();
    if (!rushLineGeo) rushLineGeo = arcGeo(1.0, 1.05, 2.3, 30);
    const d = V(dir.x, 0, dir.z); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); d.normalize();
    const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.rotation.set(rnd(-0.06, 0.06), Math.atan2(d.x, d.z), rnd(-0.2, 0.2));
    const S = r || 0.9; g.scale.setScalar(S);
    g.position.set(c.x - d.x * 1.04 * S, c.y, c.z - d.z * 1.04 * S); // (the middle of its edge on the foe's middle)
    const lay = (geo, al, y) => { const mt = crescentMat(col); mt.uniforms.uA.value = 0; const m = new THREE.Mesh(geo, mt); m.position.y = y || 0; m.frustumCulled = false; m.renderOrder = 9; g.add(m); return [mt, al]; };
    const line = lay(rushLineGeo, 0.5), flare = [lay(cresGlowGeo, 0.3), lay(cresGeo, 1), lay(cresGeo, 0.5, 0.03), lay(cresGeo, 0.5, -0.03)];
    scene.add(g);
    const D = delay || 0.1, F = 0.22;
    let t = 0;
    live.push({
      update(dt) {
        t += dt;
        line[0].uniforms.uA.value = line[1] * (t < D ? Math.min(1, t / 0.03) * (0.85 + 0.15 * Math.sin(t * 90)) : Math.max(0, 1 - (t - D) / 0.06));
        const f = t < D ? 0 : (t - D) / F, k = f <= 0 ? 0 : f < 0.12 ? f / 0.12 : Math.max(0, 1 - (f - 0.12) / 0.88);
        for (const [mt, al] of flare) mt.uniforms.uA.value = al * k * k;
        if (f > 0) g.scale.setScalar(S * (1 + 0.35 * Math.min(1, f)));
        return t < D + F;
      },
      dispose() { scene.remove(g); line[0].dispose(); for (const [mt] of flare) mt.dispose(); },
    });
  };
})();

// ================================================================ 支援砲撃・突破・標的指定 (ultimates.js)
// 支援砲撃: the flare (in the hand, thrown, lying where it fell with its coloured smoke blown off by the wind), each shell coming in (its
// shadow on the ground and the warning ring, the shell falling - through the ceiling where there is one) and the earth it throws up;
// 突破: the ground scraped by the charge and broken where it stops; 標的指定: the marks on the targets (a thin diamond that closes on
// each, their outlines seen through walls). They keep a list of their own (VX.update and VX.clear run it too). Each takes positions,
// numbers and, for a mark, the foe (or its number in co-op): coop/fxsync.js replays them by name on the other screens.
(function () {
  const VX = G.vfx; if (!VX) return;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const tone = (c) => (G.fx && G.fx.tone ? G.fx.tone(c, new THREE.Color()) : new THREE.Color(c));
  const live = [];
  const put = (o) => { if (G.scene) G.scene.add(o); return o; };
  const drop = (o) => { if (o && o.parent) o.parent.remove(o); };

  // ---------------- the flare: a tube of rolled card with tin ends, 24 cm, its paint a faded oxide red worn through to the card at the
  // ends and where hands held it, a black stencilled band and an ochre ring; a tin cap over the striker with a short cord and a pull ring
  let FM = null, FG = null;
  function flareMats() {
    if (FM) return FM;
    const tex = G.Tex.canvasTex(256, (g, s) => {
      // (round the tube across, along it down: its top at the top)
      g.fillStyle = '#6a2618'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 2200; i++) { const k = Math.random(); g.fillStyle = k < 0.5 ? `rgba(40,12,8,${0.08 + Math.random() * 0.12})` : `rgba(150,70,48,${0.05 + Math.random() * 0.1})`; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 2); }
      g.fillStyle = '#17110d'; g.fillRect(0, s * 0.14, s, s * 0.11);
      g.fillStyle = 'rgba(205,180,120,0.85)';
      for (let x = 8; x < s - 8;) { const w = 3 + Math.floor(Math.random() * 9); if (Math.random() < 0.78) g.fillRect(x, s * 0.165, w, s * 0.05); x += w + 3 + Math.floor(Math.random() * 6); }
      g.fillStyle = '#9a7a3a'; g.fillRect(0, s * 0.8, s, s * 0.045);
      const wear = (x, y, r) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(120,108,92,0.85)'); gr.addColorStop(0.6, 'rgba(110,98,84,0.4)'); gr.addColorStop(1, 'rgba(110,98,84,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 1.6, r, 0, 0, 6.283); g.fill(); };
      for (let i = 0; i < 14; i++) wear(Math.random() * s, Math.random() < 0.5 ? rnd(0, s * 0.08) : rnd(s * 0.9, s), rnd(4, 12));
      for (let i = 0; i < 6; i++) wear(Math.random() * s, rnd(s * 0.3, s * 0.75), rnd(3, 8));
      g.strokeStyle = 'rgba(170,150,125,0.5)'; g.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const x = Math.random() * s, y = Math.random() * s, a = rnd(-0.4, 0.4) + (Math.random() < 0.5 ? 0 : Math.PI / 2), L = rnd(4, 22); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
      const gv = g.createLinearGradient(0, 0, 0, s); gv.addColorStop(0, 'rgba(20,14,10,0.55)'); gv.addColorStop(0.1, 'rgba(20,14,10,0)'); gv.addColorStop(0.88, 'rgba(20,14,10,0)'); gv.addColorStop(1, 'rgba(20,14,10,0.6)'); g.fillStyle = gv; g.fillRect(0, 0, s, s);
    });
    tex.wrapS = THREE.RepeatWrapping;
    FM = {
      body: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0.04 }),
      tin: new THREE.MeshStandardMaterial({ color: 0x4a443c, roughness: 0.5, metalness: 0.75 }),
      burnt: new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 1, metalness: 0, emissive: 0xff5a20, emissiveIntensity: 0 }),
      cord: new THREE.MeshStandardMaterial({ color: 0x7c6c50, roughness: 0.95, metalness: 0 }),
      glow: new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: tone(0xff6a2a), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    };
    return FM;
  }
  const flareGeo = () => FG || (FG = {
    body: new THREE.CylinderGeometry(0.019, 0.019, 0.2, 18, 1, false), end: new THREE.CylinderGeometry(0.0205, 0.0205, 0.014, 18),
    head: new THREE.CylinderGeometry(0.0172, 0.019, 0.012, 18), cap: new THREE.CylinderGeometry(0.0212, 0.0212, 0.034, 18),
    cord: new THREE.CylinderGeometry(0.0013, 0.0013, 1, 5), ring: new THREE.TorusGeometry(0.011, 0.0017, 6, 18), flame: new THREE.SphereGeometry(1, 12, 8),
  });
  // the flare along +y, its middle at the origin. o: { lit, glow (the glow's size, m) }. userData: light(on) (the cap off, burning),
  // burn(dt, k) (the flicker, called each frame while lit; k its strength 0..1), head (the burning end, in the model's space), dispose()
  VX.flareModel = function (o) {
    o = o || {};
    const M = flareMats(), Gm = flareGeo(), g = new THREE.Group();
    const part = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || g).add(m); return m; };
    part(Gm.body, M.body, 0, -0.01, 0);
    part(Gm.end, M.tin, 0, -0.113, 0);
    const burnt = M.burnt.clone();
    part(Gm.head, burnt, 0, 0.094, 0);
    const cap = new THREE.Group(); g.add(cap);
    part(Gm.cap, M.tin, 0, 0.105, 0, cap);
    const cord = part(Gm.cord, M.cord, 0.003, 0.132, 0, cap); cord.scale.set(1, 0.022, 1); cord.rotation.z = -0.25;
    const ring = part(Gm.ring, M.tin, 0.008, 0.152, 0, cap); ring.rotation.set(0, 0.5, 0.2);
    // (the glow and the fire are always drawn, out (nothing to see) while it is not lit: so their shaders are made with the rest of it
    // behind the loading screen - castanim.js warmProps, VX.warmShow - and not at the moment it is first struck)
    const glow = new THREE.Sprite(M.glow.clone()); glow.position.set(0, 0.112, 0); glow.scale.setScalar(o.glow || 0.09); g.add(glow);
    const flame = new THREE.Mesh(Gm.flame, VX.fireMat(0xffa060)); flame.position.set(0, 0.124, 0); g.add(flame);
    g.traverse((m) => { if (m.isMesh || m.isSprite) { m.castShadow = false; m.frustumCulled = false; } });
    const ud = g.userData;
    ud.cap = cap; ud.head = V(0, 0.112, 0); ud.lit = false; ud.t = Math.random() * 10;
    ud.burn = (dt, k) => {
      ud.t += dt; const t = ud.t, kk = ud.lit ? (k === undefined ? 1 : k) : 0, f = 0.78 + 0.22 * Math.sin(t * 37) * Math.sin(t * 23 + 1) + rnd(-0.08, 0.08);
      glow.material.opacity = Math.min(1, 0.9 * f * kk); glow.scale.setScalar(Math.max(1e-5, (o.glow || 0.09) * (0.85 + 0.3 * f) * (0.3 + 0.7 * kk) * (kk > 0 ? 1 : 0)));
      flame.scale.set(Math.max(1e-5, 0.014 * kk), Math.max(1e-5, 0.032 * (0.75 + 0.45 * f) * kk), Math.max(1e-5, 0.014 * kk)); burnt.emissiveIntensity = 1.3 * f * kk;
    };
    ud.light = (on) => { ud.lit = !!on; cap.visible = !on; ud.burn(0, 1); };
    ud.light(false);
    ud.dispose = () => { burnt.dispose(); glow.material.dispose(); flame.material.dispose(); };
    if (o.lit) ud.light(true);
    return g;
  };
  // what a lit flare gives off where it is in the world (p: its head, d: the way it points): short bright tongues of fire blown out of
  // its head, sparks, and its smoke - a dull red, thick, rising and drifting off with the wind (under a ceiling it rises less and spreads).
  // o: { k (how hard it burns), smoke (how much), s (size), wind: [x, z] (m/s), room (m up to a ceiling) }
  VX.flareFire = function (p, d, dt, o) {
    o = o || {};
    const k = o.k === undefined ? 1 : o.k, sm = o.smoke === undefined ? 1 : o.smoke, s = o.s || 1, wx = o.wind ? o.wind[0] : 0, wz = o.wind ? o.wind[1] : 0, hk = Math.max(0.25, Math.min(1, (o.room === undefined ? 30 : o.room) / 9));
    for (let n = Math.round(dt * 70 * k + Math.random() * 0.5); n > 0; n--) G.fx.flame.spawn(p.x + rnd(-0.01, 0.01), p.y + rnd(-0.01, 0.01), p.z + rnd(-0.01, 0.01), d.x * rnd(0.6, 1.4) + rnd(-0.2, 0.2), d.y * rnd(0.6, 1.4) + rnd(0.2, 0.6), d.z * rnd(0.6, 1.4) + rnd(-0.2, 0.2), rnd(0.1, 0.18), 0.1 * s, 0.035 * s, 3.2, 1.35, 0.55, 0.95, -1.5, 1.5, 1.3, 0.3, 0.08);
    // (the sparks as small as the fire: the one in the hand, drawn just before the eye, throws them a hand's breadth, not across the sky)
    if (Math.random() < dt * 14 * k) G.fx.streak.spawn(p.x, p.y, p.z, (d.x * 2 + rnd(-1.5, 1.5)) * s, (d.y * 2 + rnd(0, 2)) * s, (d.z * 2 + rnd(-1.5, 1.5)) * s, rnd(0.2, 0.45), 0.008 * Math.min(1, s * 1.5), 2.6, 1.4, 0.6, 8, 1.2 * s, 0.04);
    // (plume: the one lying on the ground - a thick column of red smoke that stands out at a distance, puffs bigger and slower to go)
    const pl = o.plume ? 1 : 0;
    for (let n = Math.floor(22 * sm * dt + Math.random()); n > 0; n--) {
      const life = rnd(2.6, 4.2) * (0.4 + 0.6 * hk) * (1 + 0.7 * pl);
      G.fx.norm.spawn(p.x + rnd(-0.04, 0.04), p.y + 0.04, p.z + rnd(-0.04, 0.04), wx * rnd(0.6, 1.2) + rnd(-0.25, 0.25), rnd(0.9, 1.7) * hk + 0.2 + 0.5 * pl, wz * rnd(0.6, 1.2) + rnd(-0.25, 0.25), life, 0.12 * s, rnd(1.4, 2.4) * s * (1.5 - 0.5 * hk) * (1 + 0.6 * pl), 0.62 + 0.08 * pl, 0.24 - 0.04 * pl, 0.15 - 0.03 * pl, 0.62 + 0.18 * pl, -0.5 * hk, 0.22);
    }
  };
  // a thrown flare (combat.js projMesh 'flare'): the model in a group of its own, so it can tumble inside the way the flight turns it
  VX.flareProj = function () { const g = new THREE.Group(), f = VX.flareModel({ lit: true, glow: 0.16 }); g.add(f); g.userData.flare = f; return g; };
  const _hp = V(), _hd = V();
  VX.flareTrail = function (p, dt) {
    const f = p.mesh && p.mesh.userData.flare; if (!f) return;
    f.rotation.x += dt * 12; f.rotation.z += dt * 4;   // (end over end as it flies)
    f.userData.burn(dt, 1);
    f.updateMatrixWorld(); f.localToWorld(_hp.copy(f.userData.head)); _hd.set(0, 1, 0).transformDirection(f.matrixWorld);
    VX.flareFire(_hp, _hd, dt, { k: 1, smoke: 0.6, s: 0.7 });
  };
  // the ground the guns will cover, r m round c: a thin line at its edge and a band of dashes just inside it, each point of them laid on
  // the floor under it (sampled once, as it lands: a step, a slope, a ramp are followed), drawn glowing over whatever is there
  // (flat: every point at c's height - a ring that moves over the floor, 移動弾幕, is lifted as a whole to the floor under its middle)
  function areaRing(c, r, flat) {
    const N = Math.max(48, Math.round(r * 14)), pos = [], idx = [];
    const yAt = (x, z) => { if (flat) return c.y + 0.08; const f = G.world.floorBelow(x, c.y + 2.5, z); return (f > -50 && Math.abs(f - c.y) < 4 ? f : c.y) + 0.06; };
    const ang = [], ys = [];
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; ang.push(a); ys.push(i === N ? ys[0] : yAt(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r)); }
    const quad = (i, r1, r2) => {
      const b = pos.length / 3;
      for (const j of [i, i + 1]) for (const rr of [r1, r2]) pos.push(c.x + Math.cos(ang[j]) * rr, ys[j], c.z + Math.sin(ang[j]) * rr);
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    };
    for (let i = 0; i < N; i++) {
      quad(i, r - 0.06, r + 0.05);                      // the edge
      if (i % 3 !== 2) quad(i, r - 0.46, r - 0.22);     // the dashes (two steps on, one off)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, ringMat()); o.renderOrder = 5;
    return put(o);
  }
  const ringMat = () => new THREE.MeshBasicMaterial({ color: tone(0xff6a2c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // the ring's look on a scrap of shape, for the warm-ups (warmup.js enemyGroup): its shader is one no other effect has, and the first
  // flare to land made it on the spot (and the GPU then stopped the frames, drawing with it for the first time)
  VX.flareKit = () => new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 8), ringMat());
  // the flare lying where it came to rest, burning for dur s and then going out; wind: the way its smoke is blown (rad); room: how high
  // the smoke can rise before a ceiling (m); ring: the ground the guns will cover round it (m), shown as long as it burns.
  // creep (移動弾幕): { v: m/s, t0: s before it starts, live: the spot itself, where the shells are called } - the ring goes after the foes over
  // the floor (the shells follow it: ultimates.js), the flare stays where it lies
  // VX.chase: the spot q of a ring r wide, on its way to the nearest foe within 12 m of the ring's edge - not into a wall, nor over a drop or
  // onto a floor more than 2.5 m off y0, the height it began at
  VX.chase = function (q, r, v, dt, y0) {
    if (!(dt > 0) || !G.world) return;
    let best = null, bd = 1e9;
    for (const e of G.enemies.inRadius(q, r + 12)) { if (!e.alive || e.ally) continue; const d = Math.hypot(e.pos.x - q.x, e.pos.z - q.z); if (d < bd) { bd = d; best = e; } }
    if (!best || bd < 0.3) return;
    const to = V((best.pos.x - q.x) / bd, 0, (best.pos.z - q.z) / bd), step = Math.min(bd, v * dt);
    if (G.world.raycast(V(q.x, q.y + 1, q.z), to, step + 1)) return;
    const f = G.world.floorBelow(q.x + to.x * step, q.y + 2.5, q.z + to.z * step);
    if (f < -50 || Math.abs(f - y0) > 2.5) return;
    q.set(q.x + to.x * step, f, q.z + to.z * step);
  };
  VX.flareSmoke = function (pos, dur, wind, room, ring, creep) {
    const g = put(VX.flareModel({ lit: true, glow: 0.24 }));
    g.position.set(pos.x, pos.y + 0.021, pos.z); g.rotation.set(0, Math.random() * 6.283, Math.PI / 2 - 0.08);
    const wv = [Math.cos(wind || 0) * 1.1, Math.sin(wind || 0) * 1.1];
    // (a picture of someone else's thrown flare that came to rest here: this one takes its place)
    const C = G.combat; if (C && C.projectiles) for (const p of C.projectiles) if (p.kind === 'flare' && p.owner !== 'player' && p.pos.distanceTo(pos) < 2.5) p.fuse = 0;
    let t = 0, fl = 0;
    const hp = V(), hd = V(), rg = ring > 0 ? areaRing(pos, ring, !!creep) : null;
    let ry = 0; const at = creep ? creep.live || pos.clone() : null;
    live.push({
      update(dt) {
        t += dt;
        const k = t < dur ? 1 : Math.max(0, 1 - (t - dur) / 1.2);
        g.userData.burn(dt, k);
        if (rg) rg.material.opacity = 0.42 * Math.min(1, t / 0.35) * k * (0.78 + 0.22 * Math.sin(t * 2.6));
        if (rg && creep) {
          if (!creep.live && t > creep.t0) VX.chase(at, ring, creep.v, dt, pos.y);
          ry += (at.y - pos.y - ry) * Math.min(1, dt * 8);
          rg.position.set(at.x - pos.x, ry, at.z - pos.z);
        }
        g.updateMatrixWorld(); g.localToWorld(hp.copy(g.userData.head)); hd.set(0, 1, 0).transformDirection(g.matrixWorld);
        if (k > 0) VX.flareFire(hp, hd, dt, { k, smoke: (t < 0.6 ? 3 : 1.6) * k, wind: wv, room, s: 1, plume: true });
        // (its red light flickering on the ground and the walls round it)
        fl -= dt; if (fl <= 0 && k > 0.2) { fl = rnd(0.22, 0.34); G.fx.flash(V(hp.x, hp.y + 0.45, hp.z), 0xff4a1c, rnd(5, 9) * k, fl + 0.06, 9); }
        return t < dur + 1.3;
      },
      dispose() { drop(g); g.userData.dispose(); if (rg) { drop(rg); rg.geometry.dispose(); rg.material.dispose(); } },
    });
  };

  // ---------------- a shell coming in at pt: the warning ring (its blast's r), its shadow drawn in small and dark as it comes, and over
  // its last moments the shell itself falling from high above, a little off the vertical - or from the ceiling right above it
  // (ceilY), which bursts and drops stones and dust as it comes through. lead: s until it lands; size: the shell's (1: the ultimate's)
  let SHT = null, SHG = null, SHM = null, SHP = null;
  const shadowTex = () => SHT || (SHT = G.Tex.canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }));
  function shellParts() {
    if (SHG) return;
    // (a field gun's shell: a long ogive nose, a straight body, a copper driving band near its base)
    const pts = [[0, 0.62], [0.03, 0.6], [0.055, 0.52], [0.072, 0.42], [0.077, 0.32], [0.077, 0.06], [0.08, 0.05], [0.08, 0.02], [0.074, 0.01], [0.07, 0]].map(([x, y]) => new THREE.Vector2(x, y - 0.31));
    SHG = new THREE.LatheGeometry(pts, 14);
    SHM = new THREE.MeshStandardMaterial({ color: 0x3c3e34, roughness: 0.55, metalness: 0.6 });
    SHP = new THREE.PlaneGeometry(1, 1); SHP.rotateX(-Math.PI / 2);
  }
  VX.shellIn = function (pt, r, lead, ceilY, size) {
    shellParts();
    G.fx.telegraph(V(pt.x, pt.y + 0.02, pt.z), r, lead, 0xb4461c);
    const sm = new THREE.MeshBasicMaterial({ map: shadowTex(), color: 0x000000, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
    const sh = put(new THREE.Mesh(SHP, sm)); sh.position.set(pt.x, pt.y + 0.03, pt.z); sh.renderOrder = 3;
    const FALL = Math.min(0.3, lead * 0.5), roof = ceilY !== null && ceilY !== undefined && ceilY > pt.y + 1;
    const top = roof ? V(pt.x, ceilY - 0.05, pt.z) : V(pt.x + rnd(-9, 9), pt.y + 85, pt.z + rnd(-9, 9));
    const dir = pt.clone().sub(top).normalize(), sp = top.distanceTo(pt) / FALL;
    const shell = put(new THREE.Mesh(SHG, SHM)); shell.visible = false; shell.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().negate()); shell.frustumCulled = false;
    const sz = size > 0 ? size : 1; if (sz !== 1) shell.scale.setScalar(sz);
    let t = 0, broke = false;
    live.push({
      update(dt) {
        t += dt;
        const k = Math.min(1, t / lead), s = r * (1.5 - 1.05 * k * k);
        sh.scale.set(s, 1, s); sm.opacity = 0.06 + 0.5 * k * k;
        const u = (t - (lead - FALL)) / FALL;
        if (u >= 0) {
          shell.visible = true; shell.position.lerpVectors(top, pt, Math.min(1, u));
          const q = shell.position;
          G.fx.streak.spawn(q.x, q.y, q.z, dir.x * sp, dir.y * sp, dir.z * sp, 0.045 * sz, 0.035, 0.55, 0.5, 0.44, 0, 0, 0.022 * sz);
          if (Math.random() < 0.7 * sz) G.fx.norm.spawn(q.x, q.y, q.z, rnd(-0.3, 0.3), rnd(0, 0.4), rnd(-0.3, 0.3), rnd(0.5, 0.9), 0.1, 0.6, 0.42, 0.4, 0.38, 0.3, -0.1, 1.5);
          if (roof && !broke) { broke = true; ceilBreak(top); }
        }
        return t < lead;
      },
      dispose() { drop(sh); sm.dispose(); drop(shell); },
    });
  };
  // a ceiling broken through from above: stones and a burst of dust falling, grit running after it
  function ceilBreak(p) {
    const W = G.world; if (W && W.mats) G.fx.debris(p, W.mats.rock || W.mats.wall, 10, 0.26, 3);
    for (let i = 0; i < 16; i++) G.fx.norm.spawn(p.x + rnd(-0.6, 0.6), p.y - 0.2, p.z + rnd(-0.6, 0.6), rnd(-2.5, 2.5), rnd(-4, -1), rnd(-2.5, 2.5), rnd(1.2, 2.0), 0.4, rnd(1.6, 2.6), 0.44, 0.4, 0.34, 0.5, 1.2, 1.4);
    VX.ceilSand(p, 1.2, 1.6);
  }
  // grit and sand running down from a ceiling (y at p) over r m round p for dur s: a few thin streams, puffs where they start
  VX.ceilSand = function (p, r, dur) {
    const spots = []; for (let i = 0; i < 4; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; spots.push([p.x + Math.cos(a) * d, p.z + Math.sin(a) * d, rnd(0.4, 1)]); }
    let t = 0;
    for (const [x, z] of spots) G.fx.norm.spawn(x, p.y - 0.1, z, rnd(-0.2, 0.2), -0.3, rnd(-0.2, 0.2), rnd(1.0, 1.6), 0.15, 0.9, 0.5, 0.46, 0.4, 0.4, 0.6, 1.5);
    live.push({
      update(dt) {
        t += dt; const k = 1 - t / dur;
        for (const [x, z, w] of spots) if (Math.random() < dt * 40 * w * k) G.fx.drops.spawn(x + rnd(-0.03, 0.03), p.y - 0.05, z + rnd(-0.03, 0.03), 0, -rnd(0.5, 1.5), 0, rnd(0.8, 1.4), rnd(0.006, 0.012), 0.46, 0.42, 0.36, 9.8, 0.2, 0.03);
        return t < dur;
      },
      dispose() {},
    });
  };
  // the shell landing at pt (the blast itself, its ball and its ring, is combat.js explode's): a column of earth thrown straight up and
  // falling back, clods and stones flung out on their arcs, a skirt of dust rolling out low, and the ground cracked under it.
  // lite: half of each (追加砲撃's small shells, one a kill: many of them together do not bury the screen)
  VX.shellBlast = function (pt, r, lite) {
    const x = pt.x, y = pt.y, z = pt.z, s = r / 4, ss = Math.sqrt(s), h = lite ? 0.5 : 1;
    for (let i = 0; i < 34 * h; i++) { const a = Math.random() * 6.283, sp = rnd(0, 1.6) * s; G.fx.norm.spawn(x + Math.cos(a) * 0.3 * s, y + 0.2, z + Math.sin(a) * 0.3 * s, Math.cos(a) * sp, rnd(6, 15) * ss, Math.sin(a) * sp, rnd(1.2, 2.2), 0.5 * s, rnd(1.8, 3.0) * s, 0.3, 0.25, 0.19, 0.8, 7, 1.6); }
    for (let i = 0; i < 28 * h; i++) { const a = Math.random() * 6.283, sp = rnd(2, 7) * s; G.fx.drops.spawn(x, y + 0.3, z, Math.cos(a) * sp, rnd(5, 13) * ss, Math.sin(a) * sp, rnd(0.8, 1.5), rnd(0.02, 0.045), 0.17, 0.14, 0.1, 14, 0.2, 0.02); }
    const W = G.world; if (W && W.mats) G.fx.debris(V(x, y + 0.4, z), W.mats.rock || W.mats.floor, lite ? 4 : 9, 0.22 * s, 9);
    for (let i = 0; i < 18 * h; i++) { const a = i / (18 * h) * 6.283 + rnd(0, 0.3), v = rnd(4, 8) * s; G.fx.norm.spawn(x, y + 0.25, z, Math.cos(a) * v, rnd(0.2, 0.8), Math.sin(a) * v, rnd(1.6, 2.6), 0.6 * s, rnd(2.2, 3.4) * s, 0.42, 0.38, 0.32, 0.42, -0.1, 2.2); }
    G.fx.decal(V(x, y + 0.02, z), V(0, 1, 0), 'crack', r * 1.1, true);
  };

  // ---------------- 突破 ----------------
  // the ground scraped up under the charge at p (the feet), dir its way: dirt and grit kicked out to both sides and back
  VX.scrape = function (p, dir) {
    const sx = -dir.z, sz = dir.x;
    for (let i = 0; i < 6; i++) { const sd = i % 2 ? 1 : -1, v = rnd(1.5, 3.5); G.fx.norm.spawn(p.x + sx * sd * 0.3, p.y + 0.12, p.z + sz * sd * 0.3, sx * sd * v - dir.x * rnd(1, 3), rnd(0.4, 1.4), sz * sd * v - dir.z * rnd(1, 3), rnd(0.7, 1.2), 0.3, rnd(0.9, 1.5), 0.46, 0.42, 0.36, 0.42, 0.6, 2.4); }
    for (let i = 0; i < 5; i++) G.fx.drops.spawn(p.x, p.y + 0.1, p.z, rnd(-2.5, 2.5) - dir.x * 2, rnd(1.5, 3.5), rnd(-2.5, 2.5) - dir.z * 2, rnd(0.35, 0.6), rnd(0.012, 0.022), 0.3, 0.27, 0.22, 14, 0.3, 0.02);
    if (Math.random() < 0.55) G.fx.decal(V(p.x, p.y + 0.02, p.z), V(0, 1, 0), 'crack', rnd(0.8, 1.2), true);
  };
  // where the charge stops (c, on the floor; dir its way): the ground split in cracks running out from it, stones heaved up along them
  // one after another, the shock running out over the floor to r, dust thrown up and shaken down from above
  const QT = [];
  function quakeTex(i) {
    if (QT[i]) return QT[i];
    return (QT[i] = G.Tex.canvasTex(512, (g, s) => {
      const c = s / 2;
      const crack = (x, y, a, len, w, depth) => {
        let px = x, py = y;
        const n = Math.max(3, Math.round(len / 14));
        for (let j = 0; j < n; j++) {
          a += rnd(-0.45, 0.45); const L = len / n, nx = px + Math.cos(a) * L, ny = py + Math.sin(a) * L, ww = w * (1 - j / n * 0.8);
          g.strokeStyle = 'rgba(150,135,110,0.35)'; g.lineWidth = ww + 2; g.beginPath(); g.moveTo(px + 1, py + 1); g.lineTo(nx + 1, ny + 1); g.stroke();
          g.strokeStyle = 'rgba(6,4,3,0.92)'; g.lineWidth = ww; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
          if (depth < 2 && Math.random() < 0.22) crack(nx, ny, a + rnd(0.5, 1.0) * (Math.random() < 0.5 ? -1 : 1), len * rnd(0.25, 0.45), ww * 0.6, depth + 1);
          px = nx; py = ny;
        }
      };
      g.lineCap = 'round'; g.lineJoin = 'round';
      const n = 7 + Math.floor(Math.random() * 3);
      for (let j = 0; j < n; j++) crack(c + rnd(-6, 6), c + rnd(-6, 6), j / n * 6.283 + rnd(-0.25, 0.25), rnd(150, 235), rnd(5, 8), 0);
      const gr = g.createRadialGradient(c, c, 0, c, c, 70); gr.addColorStop(0, 'rgba(10,8,6,0.75)'); gr.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }));
  }
  let QP = null;
  VX.quake = function (c, r, dir) {
    if (!QP) { QP = new THREE.PlaneGeometry(1, 1); QP.rotateX(-Math.PI / 2); }
    const mat = new THREE.MeshBasicMaterial({ map: quakeTex(Math.floor(Math.random() * 3)), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const m = put(new THREE.Mesh(QP, mat)); m.position.set(c.x, c.y + 0.025, c.z); m.rotation.y = Math.random() * 6.283; m.renderOrder = 3;
    const S = r * 1.5; m.scale.set(0.2, 1, 0.2);
    // stones heaved up along the cracks, nearest first
    const pts = []; for (let j = 0; j < 7; j++) { const a = j / 7 * 6.283 + rnd(-0.2, 0.2); for (let d = 1.2; d < r * 0.7; d += rnd(1.0, 1.5)) { const fl = G.world ? G.world.floorBelow(c.x + Math.cos(a) * d, c.y + 1, c.z + Math.sin(a) * d) : c.y; if (Math.abs(fl - c.y) < 1) pts.push(V(c.x + Math.cos(a) * d, fl, c.z + Math.sin(a) * d)); } }
    pts.sort((a, b) => a.distanceToSquared(c) - b.distanceToSquared(c));
    VX.spikes(pts, { kind: 'rock', r: 0.45, h: 0.7, n: 2, dur: 1.1, step: 0.012 });
    VX.nova(c, r, 0.35, { style: 'shock', dome: false });
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * 0.8; G.fx.norm.spawn(c.x + Math.cos(a) * d, c.y + 0.2, c.z + Math.sin(a) * d, Math.cos(a) * rnd(0.5, 2), rnd(1, 3), Math.sin(a) * rnd(0.5, 2), rnd(1.2, 2.2), 0.5, rnd(1.6, 2.8), 0.48, 0.44, 0.38, 0.45, 0.3, 1.6); }
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; G.fx.norm.spawn(c.x + Math.cos(a) * d, c.y + rnd(3.5, 5), c.z + Math.sin(a) * d, rnd(-0.2, 0.2), -rnd(0.3, 1), rnd(-0.2, 0.2), rnd(1.6, 2.4), 0.3, rnd(1.2, 2), 0.5, 0.47, 0.42, 0.3, 0.8, 1.2); }
    let t = 0;
    live.push({
      update(dt) {
        t += dt;
        const k = Math.min(1, t / 0.16), e = 1 - Math.pow(1 - k, 3); m.scale.set(S * (0.3 + 0.7 * e), 1, S * (0.3 + 0.7 * e));
        mat.opacity = Math.min(1, t / 0.05) * (t < 5 ? 1 : Math.max(0, 1 - (t - 5) / 1.5));
        return t < 6.5;
      },
      dispose() { drop(m); mat.dispose(); },
    });
  };

  // ---------------- 標的指定: the mark on a target ----------------
  // A bold vermilion diamond with a dark edge that closes on the foe from three times its size in a fifth of a second, turning a quarter as
  // it closes, and stays on it at one size on the screen, seen through walls; a line under it runs down with the time left. In its last
  // second it flickers; at the end it opens a little and is gone; on a foe that falls it snaps shut. The foe itself: where it is hidden,
  // filled with the same vermilion (its shape seen through walls); where it is in sight, an edge of it round its outline.
  // ref: the foe, or its number in co-op (e._nid, the same foe on every screen). delay: s before it closes on it. dur: s it lasts.
  // The foe is marked (e._tmarkUntil) while it lasts: every hit on it a crit, at the usual crit multiplier (combat.js damageEnemy). Set
  // here, as the mark closes, so that the foe is marked on every screen it is drawn on (a teammate's shots crit on it too)
  let MK = null;
  // the fill seen through walls: its depth drawn up to 1.2 m nearer than it is (where it is on the screen unchanged), so the foe's own
  // limbs and body in front of one another do not show it - only a wall or a rock well in front of the foe
  function silFix(m) {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 tq = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + min(1.2, max(0.0, -mvPosition.z - 0.4)), 1.0); gl_Position.z = tq.z / tq.w * gl_Position.w; }');
    };
    m.customProgramCacheKey = () => 'tmk-sil';
    return m;
  }
  function markLook() {
    if (MK) return MK;
    // the diamond, its corners left open, short ticks out from them, a dot in the middle: once wide and dark for its edge, once in white
    // over it (the material's colour is laid on: vermilion). n: the number it will be marked in, in place of the dot
    const draw = (n) => (g, s) => {
      const c = s / 2, R = s * 0.34, gap = 0.14;
      g.lineJoin = 'miter'; g.lineCap = 'butt';
      for (const [w, col, o] of [[11, 'rgba(12,5,3,0.85)', 2.5], [5.5, 'rgba(255,255,255,1)', 0]]) {
        g.strokeStyle = g.fillStyle = col; g.lineWidth = w;
        for (let i = 0; i < 4; i++) {
          const a0 = i * Math.PI / 2, a1 = a0 + Math.PI / 2, p0 = [c + Math.cos(a0) * R, c + Math.sin(a0) * R], p1 = [c + Math.cos(a1) * R, c + Math.sin(a1) * R], k = gap - o / 100;
          g.beginPath(); g.moveTo(p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k); g.lineTo(p0[0] + (p1[0] - p0[0]) * (1 - k), p0[1] + (p1[1] - p0[1]) * (1 - k)); g.stroke();
          if (!n) { g.beginPath(); g.moveTo(c + Math.cos(a0) * (R + 5 - o), c + Math.sin(a0) * (R + 5 - o)); g.lineTo(c + Math.cos(a0) * (R + 16 + o), c + Math.sin(a0) * (R + 16 + o)); g.stroke(); }
        }
        if (n) { g.font = "700 42px 'Saira Condensed', 'Arial Narrow', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; if (o) { g.lineWidth = 9; g.lineJoin = 'round'; g.strokeText(n, c, c + 3); g.lineJoin = 'miter'; } else g.fillText(n, c, c + 3); }
        else { g.beginPath(); g.arc(c, c, 3.4 + o, 0, 6.283); g.fill(); }
      }
    };
    const tex = G.Tex.canvasTex(128, draw(''));
    const bar = G.Tex.canvasTex(64, (g, s) => { g.fillStyle = 'rgba(12,5,3,0.85)'; g.fillRect(0, s * 0.12, s, s * 0.76); g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(0, s * 0.28, s, s * 0.44); });
    const nums = [];
    MK = {
      tex, bar, col: tone(0xff5a30), S: 0.0975, num: (n) => nums[n] || (nums[n] = G.Tex.canvasTex(128, draw(String(n)))),
      sil: silFix(new THREE.MeshBasicMaterial({ color: tone(0xff5a30), transparent: true, opacity: 0, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })),
      rim: new THREE.MeshBasicMaterial({ color: tone(0xff7a4a), side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    };
    return MK;
  }
  const findFoe = (ref) => (ref && typeof ref === 'object' ? ref : G.enemies && G.enemies.list.find((e) => e._nid === ref)) || null;
  const _mc = V();
  // (a sprite of one size on the screen is drawn larger by as much as the view is drawn in: held to its size through a scope too)
  const zoomK = () => { const c = G.camera, b = G.player && G.player.baseV; return b > c.fov ? Math.tan(c.fov * Math.PI / 360) / Math.tan(b * Math.PI / 360) : 1; };
  const MKL = [];   // the marks drawn now: { e, add(s) }
  // a mark on the foe made s longer (狩りの時間: ultimates.js); the line under it grows back with it
  VX.foeMarkMore = function (ref, s) { const e = findFoe(ref); if (!e) return; for (const m of MKL) if (m.e === e) m.add(s); };
  // The number each foe looked at will be marked in, on it, seen through walls (skillcast_t.js markTrack: asked for again every frame the
  // key is held; not asked for any more, they are gone)
  let NM = null;
  VX.markNums = function (list) {
    if (!NM) {
      if (!list.length) return;
      const L = markLook(), S = [], me = NM = { list, left: 2 };
      live.push({
        update() {
          if (--me.left < 0) return false;
          for (let i = 0; i < Math.max(S.length, me.list.length); i++) {
            const e = me.list[i];
            if (e && !S[i]) { const s = S[i] = put(new THREE.Sprite(new THREE.SpriteMaterial({ map: L.num(i + 1), color: L.col, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }))); s.renderOrder = 999; s.raycast = () => {}; s.scale.set(L.S * 1.15, L.S * 1.15, 1); }
            if (S[i]) { S[i].visible = !!e && e.alive; if (e) { S[i].position.copy(e.centerPos(_mc)); const z = L.S * 1.15 * zoomK(); S[i].scale.set(z, z, 1); } }
          }
          return true;
        },
        dispose() { for (const s of S) { drop(s); s.material.dispose(); } if (NM === me) NM = null; },
      });
    }
    NM.list = list; NM.left = 2;
  };
  VX.foeMark = function (ref, delay, dur) {
    const e = findFoe(ref); if (!e || !e.alive || !e.model || !e.model.group) return;
    const L = markLook();
    const spr = (map) => { const m = new THREE.SpriteMaterial({ map, color: L.col, transparent: true, opacity: 0, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }); const s = put(new THREE.Sprite(m)); s.renderOrder = 999; s.visible = false; s.raycast = () => {}; return s; };
    const ds = spr(L.tex), bs = spr(L.bar);
    const sil = silFix(L.sil.clone()), rim = L.rim.clone(), parts = [];
    let t = -(delay || 0), on = false, dead = 0;
    const ent = { e, add(s) { dur += s; if (on && G.game && e._tmarkUntil > G.game.time) e._tmarkUntil = Math.max(e._tmarkUntil, G.game.time + dur - t); } };
    MKL.push(ent);
    // (each part drawn again for the fill, and for the outline on a foe of few parts: the small ones - teeth, claws, buckles - left out,
    // they add nothing to the shape seen through a wall and each would be one more draw)
    const big = (o) => { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); o.updateWorldMatrix(true, false); return g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 0.07; };
    const attach = () => {
      const list = [];
      e.model.group.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.visible || (o.userData && (o.userData.tgtHull || o.userData.rime || o.userData.xr || o.userData.tmk)) || (o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending)) || !big(o)) return; list.push(o); });
      for (const o of list) {
        const a = new THREE.Mesh(o.geometry, sil); a.userData.tmk = true; a.raycast = () => {}; a.castShadow = false; a.renderOrder = 7; o.add(a); parts.push(a);
        if (list.length <= 24) { const b = new THREE.Mesh(o.geometry, rim); b.userData.tmk = true; b.raycast = () => {}; b.castShadow = false; b.scale.setScalar(1.06); o.add(b); parts.push(b); }
      }
    };
    live.push({
      update(dt) {
        t += dt; if (t < 0) return true;
        if (!on) {
          on = true; attach(); ds.visible = bs.visible = true;
          if (G.game) { const now = G.game.time, was = (e._tmarkUntil || 0) > now; e._tmarkUntil = Math.max(was ? e._tmarkUntil : 0, now + dur - t); }
        }
        if (!e.alive || !e.model.group.parent) dead += dt;
        const c = dead > 0 && !e.model.group.parent ? ds.position : e.centerPos(_mc);
        if (c !== ds.position) { ds.position.copy(c); bs.position.copy(c); }
        const kL = Math.min(1, t / 0.18), eL = 1 - Math.pow(1 - kL, 3), left = dur - t;
        const S0 = L.S * zoomK(); let s = S0 * (3 - 2 * eL), a = Math.min(1, t / 0.08), fk = 1;
        if (dead > 0) { const u = Math.min(1, dead / 0.2); s *= 1 - 0.6 * u; a *= 1 - u; fk = 1 - u; }
        else if (left < 0) { const u = Math.min(1, -left / 0.25); s *= 1 + 0.4 * u; a *= 1 - u; fk = 1 - u; }
        else if (left < 1.2 && Math.sin(t * 38) < -0.2) a *= 0.3;
        ds.scale.set(s, s, 1); ds.material.rotation = (1 - eL) * Math.PI / 2; ds.material.opacity = a;
        // (just closed: a moment brighter)
        ds.material.color.copy(L.col).multiplyScalar(1 + 0.8 * Math.max(0, 1 - Math.abs(t - 0.2) / 0.1));
        const fr = Math.max(0, Math.min(1, left / dur)), W0 = S0 * 0.8, bw = Math.max(1e-4, W0 * fr), bh = S0 * 0.13;
        bs.scale.set(bw, bh, 1); bs.center.set(W0 / (2 * bw), (S0 * 0.62) / bh + 0.5); bs.material.opacity = a * eL;
        sil.opacity = 0.55 * eL * fk; rim.opacity = 0.9 * eL * fk;
        return !(dead > 0.2 || left < -0.25);
      },
      dispose() { const i = MKL.indexOf(ent); if (i >= 0) MKL.splice(i, 1); drop(ds); drop(bs); ds.material.dispose(); bs.material.dispose(); for (const p of parts) drop(p); sil.dispose(); rim.dispose(); },
    });
  };

  // ---------------- running them, clearing them, and their shaders made behind the loading screen ----------------
  const up0 = VX.update;
  VX.update = function (dt) {
    up0.call(VX, dt);
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; let ok = false; try { ok = e.update(dt); } catch (err) { console.error(err); } if (!ok) { e.dispose(); live.splice(i, 1); } }
  };
  const clr0 = VX.clear;
  VX.clear = function () { clr0.call(VX); for (const e of live) e.dispose(); live.length = 0; };
  const lc0 = VX.liveCount;
  VX.liveCount = () => lc0() + live.length;
  let warmG = null;
  const ws0 = VX.warmShow;
  VX.warmShow = function () {
    const back = ws0.call(VX);
    try {
      if (!warmG && G.scene) {
        warmG = new THREE.Group(); shellParts(); const L = markLook();
        warmG.add(VX.flareModel({ lit: true }));
        warmG.add(new THREE.Mesh(SHG, SHM), new THREE.Mesh(SHP, new THREE.MeshBasicMaterial({ map: shadowTex(), color: 0, transparent: true, depthWrite: false, polygonOffset: true, fog: false })));
        warmG.add(new THREE.Mesh(SHP, new THREE.MeshBasicMaterial({ map: quakeTex(0), transparent: true, depthWrite: false, polygonOffset: true })));
        for (const map of [L.tex, L.bar]) warmG.add(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false })));
        warmG.add(new THREE.Mesh(VX.geo.sph, L.sil), new THREE.Mesh(VX.geo.sph, L.rim));
        warmG.traverse((o) => { o.frustumCulled = false; });
      }
      if (warmG && G.scene) { warmG.position.set(0, -500, 0); warmG.visible = true; G.scene.add(warmG); }
    } catch (e) { /* made at their first use */ }
    return () => { back(); if (warmG) { warmG.visible = false; drop(warmG); } };
  };
})();
