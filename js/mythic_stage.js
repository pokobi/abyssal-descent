'use strict';
// The mythic weapons' presentation (G.MythicStage). The ten mythic guns and four mythic melee weapons stand out by how they are shown,
// not by their numbers: nothing here changes what any of them does. What it adds, weapon by weapon (the table D below):
//  - found: a mythic lying on the ground, in an opened chest, on a shop stand or among the auction's lots has a shaft of dull light over
//    it, an engraved ring at its foot and dust rising in it; the arm itself floats and turns over it. A low hum near it, a struck note
//    the first time it is seen
//  - taken: the first time a run gets one, time slows for a moment (not in co-op: hooks.slow), its name is shown large, a sound of its own
//  - held: motes of its own (dust, ash, smoke, embers, mist, drops ...) cling to the gun or the blade in the hands' scene; the weapon's
//    name on the HUD gets a frame of its own
//  - fired / swung: a muzzle light, a trail and a sound of its own, over the gun's usual ones
//  - its own effect (the trait): each of the fourteen made one step plainer on the screen and in the sound
//  - a kill: the foe dies in a way of its own (gilded, frosted, charred, kneeling, cut, sinking ...)
//  - in the hands: a draw motion when it is taken up, and an inspect motion (after it is taken, and when you stand idle with it)
//  - the codex and the bag: a frame of its own
// The look is dark stone, iron and old gold: no bright glow, no vivid purple / pink / cyan, no sparkles. What makes it showy is the
// motion, the weight, the sound and the screen's reaction. Hooks (one line each): weapons.js W.shoot / traceShot / onDetonate (終末) /
// onKillTrait / animate, melee.js animateMelee, game.js update (tick, timeK), codex.js (the frame), js/coop (the friend's shots and arms)
(function () {
  const MS = (G.MythicStage = {});
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const _c = new THREE.Color();
  // hooks set from outside: slow (the pickup slows time; co-op turns it off: js/coop/fxsync.js)
  MS.hooks = { slow: true };

  // ---------------------------------------------------------------- the fourteen
  // col: its colour (dark, old); hi: a lighter shade of it; held: the motes that cling to it; tr: its trail [colour, width, life, alpha]
  // draw / insp: the motions in the hands (see POSE); kill: how a foe killed with it goes
  const D = {
    y_midas: { col: 0xb8862a, hi: 0xd8b468, held: 'dust', kill: 'gilt', draw: 'roll' },
    y_echo: { col: 0xa8a49a, hi: 0xd0ccc2, held: 'ash', kill: 'after', draw: 'listen' },
    y_maw: { col: 0x6a1e14, hi: 0x8a3020, held: 'drip', kill: 'implode', draw: 'pump' },
    y_hive: { col: 0xc08a28, hi: 0xd8a848, held: 'swarm', kill: 'scatter', draw: 'jitter' },
    y_ruin: { col: 0x9a3a14, hi: 0xb85a24, held: 'ember', kill: 'ashen', draw: 'heave' },
    y_hasso: { col: 0xb08a3a, hi: 0xd8bc78, held: 'ember', kill: 'scatter', draw: 'flat' },
    y_eternal: { col: 0xc0662a, hi: 0xd88a48, held: 'heat', kill: 'shred', draw: 'feed' },
    y_moon: { col: 0x9aa4ac, hi: 0xc4ccd2, held: 'frost', kill: 'frost', draw: 'flat' },
    y_crown: { col: 0xc09a40, hi: 0xdcbc6a, held: 'orbit', kill: 'kneel', draw: 'offer', acc: 0x7a1a1a },
    y_tide: { col: 0x4a6a72, hi: 0x7a949a, held: 'drops', kill: 'splash', draw: 'wave' },
    y_storm: { col: 0xb8c0cc, hi: 0xdde2ea, held: 'static', kill: 'char', draw: 'sight' },
    m_devour: { col: 0x5a5c60, hi: 0x8a8c90, held: 'mist', kill: 'soul', draw: 'reap', tr: [0x1c1c20, 0.09, 0.16, 0.5] },
    m_midas: { col: 0x8a7444, hi: 0xc8dcff, held: 'fiststatic', kill: 'char', draw: 'clench' },
    m_kusanagi: { col: 0x8a929a, hi: 0xc8ccd0, held: 'blademist', kill: 'cut', draw: 'sheath', tr: [0xc4c8cc, 0.05, 0.22, 0.34] },
    m_abyss: { col: 0x2a2030, hi: 0x4a3c50, held: 'fall', kill: 'sink', draw: 'plant', tr: [0x140f18, 0.07, 0.14, 0.5] },
  };
  MS.D = D;
  MS.ids = Object.keys(D);
  const isMyth = (id) => !!D[id];
  const defOf = (id) => (G.WEAPON_BY_ID && G.WEAPON_BY_ID[id]) || (G.MELEE_BY_ID && G.MELEE_BY_ID[id]) || null;
  const snd = (kind, pos, o) => { try { if (G.sfx && G.sfx.mythic) G.sfx.mythic(kind, pos || null, o || {}); } catch (e) { /* a sound that cannot play is no error */ } };

  // what happened, for the test and the tools (MS.state)
  const ST = { beacons: 0, reveals: 0, pickups: 0, lastPickup: null, shots: {}, procs: {}, kills: {}, swings: {}, draws: {}, inspects: {}, remote: 0, motes: 0, heatEv: { over: 0, ready: 0, cool: 0, deny: 0 } };
  const bump = (o, id) => { o[id] = (o[id] || 0) + 1; };

  // ---------------------------------------------------------------- shaders
  const SHAFT_VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`;
  // a shaft of dull light: brightest at its foot, gone at its top; dimmest where it is seen edge-on; a slow drift of dust in it
  const SHAFT_FS = `uniform vec3 uC; uniform float uA; uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
    float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
    void main() {
      float face = abs(dot(normalize(vN), normalize(vV)));
      float up = pow(1.0 - vUv.y, 1.7) * smoothstep(0.0, 0.05, vUv.y);
      float drift = 0.62 + 0.38 * n1(vUv.y * 14.0 - uT * 0.5 + sin(vUv.x * 6.2831853) * 1.7);
      float a = uA * pow(face, 1.6) * up * drift;
      gl_FragColor = vec4(uC, a);
      #include <colorspace_fragment>
    }`;
  const RING_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  // an engraved ring: one line at uR, a second inside it, short strokes between them (uTicks of them), and a faint floor of light
  const RING_FS = `uniform vec3 uC; uniform float uA; uniform float uR; uniform float uW; uniform float uTicks; uniform float uRot; uniform float uFill; varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p);
      float a = smoothstep(uW, 0.0, abs(r - uR));
      if (uTicks > 0.5) {
        float r2 = uR * 0.9;
        a = max(a, 0.55 * smoothstep(uW * 0.7, 0.0, abs(r - r2)));
        float ang = atan(p.y, p.x) + uRot;
        float s = abs(fract(ang / 6.2831853 * uTicks) - 0.5);
        float band = step(r2, r) * step(r, uR);
        a = max(a, 0.55 * band * smoothstep(0.035, 0.01, s));
      }
      a += uFill * (1.0 - smoothstep(0.0, uR, r)) * step(r, uR);
      gl_FragColor = vec4(uC, a * uA);
      #include <colorspace_fragment>
    }`;
  // the hands' scene motes: a soft round point; additive (dust of light) or plain (smoke, mist, drops)
  const VP_VS = `attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vC;
    void main() { vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(aSize * uScale / max(0.02, -mv.z), uScale * 0.03); }`;
  const VP_FS_ADD = `varying vec4 vC; void main() { vec2 d = gl_PointCoord * 2.0 - 1.0; float r = dot(d, d); if (r > 1.0) discard; float k = 1.0 - r; gl_FragColor = vec4(vC.rgb, vC.a * k * k);
    #include <colorspace_fragment>
    }`;
  const VP_FS_NORM = `varying vec4 vC; void main() { vec2 d = gl_PointCoord * 2.0 - 1.0; float r = dot(d, d); if (r > 1.0) discard; float k = 1.0 - r; gl_FragColor = vec4(vC.rgb, vC.a * pow(k, 1.6));
    #include <colorspace_fragment>
    }`;

  let shaftGeo = null, ringGeo = null;
  const shaftMat = (col) => new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: 0 }, uT: { value: 0 } }, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const ringMat = (col, ticks) => new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(col) }, uA: { value: 0 }, uR: { value: 0.8 }, uW: { value: 0.03 }, uTicks: { value: ticks || 0 }, uRot: { value: 0 }, uFill: { value: 0 } }, vertexShader: RING_VS, fragmentShader: RING_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  function geos() {
    if (!shaftGeo) { shaftGeo = new THREE.CylinderGeometry(0.34, 0.46, 16, 18, 1, true); shaftGeo.translate(0, 8, 0); }
    if (!ringGeo) { ringGeo = new THREE.PlaneGeometry(2, 2); ringGeo.rotateX(-Math.PI / 2); }
  }

  // ---------------------------------------------------------------- small helpers for the world's particles (fx.js)
  function addP(p, vx, vy, vz, life, s0, s1, hex, a, grav, drag) { _c.set(hex); G.fx.add.spawn(p.x, p.y, p.z, vx, vy, vz, life, s0, s1, _c.r, _c.g, _c.b, a, grav || 0, drag || 0); }
  function normP(p, vx, vy, vz, life, s0, s1, hex, a, grav, drag) { _c.set(hex); G.fx.norm.spawn(p.x, p.y, p.z, vx, vy, vz, life, s0, s1, _c.r, _c.g, _c.b, a, grav || 0, drag || 0); }
  function dropP(p, vx, vy, vz, life, w, hex, grav, drag, len) { _c.set(hex); G.fx.drops.spawn(p.x, p.y, p.z, vx, vy, vz, life, w, _c.r, _c.g, _c.b, grav, drag, len); }
  function streakP(p, vx, vy, vz, life, w, hex, grav, drag, len) { _c.set(hex); G.fx.streak.spawn(p.x, p.y, p.z, vx, vy, vz, life, w, _c.r * 1.6, _c.g * 1.5, _c.b * 1.4, grav, drag, len); }
  const after = (ms, fn) => { const area = G.game && G.game.area; const f = () => { if (!G.game || G.game.area !== area) return; try { fn(); } catch (e) { console.warn('mythic', e); } }; if (G.vfx && G.vfx.after) G.vfx.after(f, ms); else setTimeout(f, ms); };
  const P = () => G.player;
  const shake = (k) => { const p = P(); if (p && p.addShake) p.addShake(k); };
  // where the shot ends: the first foe or wall along the aim
  function endPoint(f, max) {
    const o = G.camera.position, wh = G.world.raycast(o, f, max || 120), L = wh ? wh.t : max || 120;
    const eh = G.enemies.raycast ? G.enemies.raycast(o, f, L, 0.3) : null;
    return o.clone().addScaledVector(f, eh ? eh.t : L);
  }
  const headOf = (e) => { const hd = (e.hitW || []).find((h) => h.part === 'head'); return hd && hd.w ? hd.w.clone() : e.centerPos().add(V(0, (e.height || 1.6) * 0.4, 0)); };

  // ---------------------------------------------------------------- rings in the world (marks, circlets, ripples): a small pool
  const rings = [];
  function ringFx(o) {
    geos();
    let r = rings.find((x) => !x.on);
    if (!r) { if (rings.length >= 16) r = rings.reduce((a, b) => (a.t0 < b.t0 ? a : b)); else { r = { m: new THREE.Mesh(ringGeo, ringMat(0xffffff, 0)) }; r.m.renderOrder = 4; r.m.frustumCulled = false; rings.push(r); } }
    if (r.m.parent !== G.scene) G.scene.add(r.m);
    Object.assign(r, { on: true, t: 0, t0: performance.now(), dur: o.dur || 0.6, r0: o.r0 ?? 1, r1: o.r1 ?? 1, a: o.a ?? 1, follow: o.follow || null, off: o.off || 0, pos: (o.pos || V()).clone(), ticks: o.ticks || 0, spin: o.spin || 0, w: o.w || 0.05, fade: o.fade || 'out', life: o.life || null });
    r.m.material.uniforms.uC.value.set(o.col || 0xffffff); r.m.material.uniforms.uTicks.value = r.ticks; r.m.material.uniforms.uFill.value = o.fill || 0;
    r.m.visible = true; ringStep(r, 0);
    return r;
  }
  function ringStep(r, dt) {
    r.t += dt;
    if (r.life && !r.life()) { r.on = false; r.m.visible = false; return; }
    const k = r.dur === Infinity ? 0 : Math.min(1, r.t / r.dur);
    if (r.follow) r.pos.copy(r.follow());
    const R = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2));
    r.m.position.set(r.pos.x, r.pos.y + r.off, r.pos.z); r.m.scale.setScalar(Math.max(0.01, R / 0.8));
    const u = r.m.material.uniforms;
    u.uA.value = r.a * (r.fade === 'out' ? 1 - k * k : r.fade === 'in' ? Math.sin(k * Math.PI) : 1);
    u.uW.value = r.w; u.uRot.value += dt * r.spin;
    if (k >= 1 && r.dur !== Infinity) { r.on = false; r.m.visible = false; }
  }

  // ---------------------------------------------------------------- the screen: a tinted edge, a white flash, a moment without colour
  let dom = null;
  const CSS = `
#myth-get{position:fixed;left:0;right:0;top:57%;text-align:center;pointer-events:none;z-index:61;opacity:0;}
#myth-get .mg-cap{font-family:var(--display,serif);font-size:13px;letter-spacing:.7em;color:#9a8058;text-shadow:0 1px 0 #000;margin-left:.7em}
#myth-get .mg-rule{width:min(560px,80vw);height:11px;margin:8px auto;background:
 linear-gradient(90deg,rgba(150,112,52,0),rgba(190,148,78,.85) 30%,rgba(190,148,78,.85) 70%,rgba(150,112,52,0)) center/100% 1px no-repeat,
 radial-gradient(circle,rgba(205,165,90,.95) 0 2.5px,rgba(0,0,0,0) 3px) center/11px 11px no-repeat}
#myth-get .mg-name{font-family:var(--display,serif);font-size:clamp(28px,5.2vw,54px);font-weight:700;letter-spacing:.06em;line-height:1.15;
 background:linear-gradient(180deg,#efdcae 0%,#c9a45c 46%,#7c5a26 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
 filter:drop-shadow(0 2px 0 rgba(0,0,0,.95)) drop-shadow(0 0 22px rgba(0,0,0,.85))}
#myth-get .mg-sub{font-family:var(--serif,serif);font-size:14px;color:#b4a68a;text-shadow:0 1px 0 #000,0 0 10px #000;margin-top:2px}
#myth-get .mg-bar{width:min(380px,60vw);height:3px;margin:10px auto 0;background:linear-gradient(90deg,rgba(0,0,0,0),var(--mgc,#b8862a),rgba(0,0,0,0));opacity:.75}
#myth-vig{position:fixed;inset:0;pointer-events:none;z-index:58;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 42%,rgba(var(--mvc,184,134,42),.28) 74%,rgba(0,0,0,.72) 100%)}
#myth-flash{position:fixed;inset:0;pointer-events:none;z-index:59;opacity:0;background:#e8ecf0}
#myth-desat{position:fixed;inset:0;pointer-events:none;z-index:57;opacity:0;background:#7a7a7a;mix-blend-mode:saturation}
#weapon-info.myth{position:relative;box-shadow:0 3px 14px rgba(0,0,0,.5),inset 0 0 0 1px rgba(var(--mc,184,134,42),.42),inset 0 0 22px rgba(var(--mc,184,134,42),.14);
 background-color:rgba(14,11,8,.55)}
#weapon-info.myth::before,#weapon-info.myth::after{content:"";position:absolute;width:12px;height:12px;pointer-events:none;border-color:rgba(214,176,104,.9);border-style:solid}
#weapon-info.myth::before{left:-3px;top:-3px;border-width:2px 0 0 2px}
#weapon-info.myth::after{right:-3px;bottom:-3px;border-width:0 2px 2px 0}
#weapon-info.myth #weapon-name{font-family:var(--display,serif);letter-spacing:.04em}
#weapon-info.myth #weapon-name>span:first-child{color:#d6b06a!important;text-shadow:0 1px 0 #000,0 0 12px rgba(var(--mc,184,134,42),.55)}
#weapon-info.myth .myth-line{position:absolute;left:10%;right:10%;bottom:-1px;height:2px;pointer-events:none;
 background:linear-gradient(90deg,rgba(0,0,0,0),rgba(var(--mc,184,134,42),.9),rgba(0,0,0,0));animation:mythLine 3.2s ease-in-out infinite}
@keyframes mythLine{0%,100%{opacity:.45}50%{opacity:1}}
.cx-item.myth{border-color:rgba(196,150,74,.6)!important;background:linear-gradient(90deg,rgba(110,62,22,.26),rgba(0,0,0,0) 75%)!important;box-shadow:inset 3px 0 0 #a8782e,inset 0 0 0 1px rgba(196,150,74,.25)}
.cx-item.myth .cn{font-family:var(--display,serif);color:#d8b46a}
.cd-myth{position:relative;padding:12px 12px 10px;border:1px solid rgba(190,146,74,.55);
 background:radial-gradient(ellipse at 50% 0%,rgba(120,72,26,.22),rgba(0,0,0,0) 70%),linear-gradient(180deg,rgba(20,15,10,.6),rgba(10,8,6,.2));
 box-shadow:inset 0 0 0 3px rgba(10,8,6,.8),inset 0 0 0 4px rgba(190,146,74,.22)}
.cd-myth::before,.cd-myth::after{content:"";position:absolute;width:16px;height:16px;border-color:#c9a45c;border-style:solid;pointer-events:none}
.cd-myth::before{left:-2px;top:-2px;border-width:2px 0 0 2px}
.cd-myth::after{right:-2px;bottom:-2px;border-width:0 2px 2px 0}
.cd-myth .cd-name{font-family:var(--display,serif);background:linear-gradient(180deg,#efdcae,#c9a45c 50%,#86622c);-webkit-background-clip:text;background-clip:text;color:transparent!important}
.iv-it.myth{box-shadow:inset 0 0 0 1px rgba(206,160,80,.75),inset 0 0 16px rgba(150,86,28,.38)!important}
.iv-it.myth::after{content:"";position:absolute;left:2px;top:2px;width:7px;height:7px;border-left:2px solid #c9a45c;border-top:2px solid #c9a45c;pointer-events:none}
`;
  function ensureDom() {
    if (dom) return dom;
    const st = document.createElement('style'); st.id = 'myth-css'; st.textContent = CSS; document.head.appendChild(st);
    const mk = (id, html) => { const d = document.createElement('div'); d.id = id; if (html) d.innerHTML = html; document.body.appendChild(d); return d; };
    dom = {
      get: mk('myth-get', '<div class="mg-cap">神 器</div><div class="mg-rule"></div><div class="mg-name"></div><div class="mg-sub"></div><div class="mg-bar"></div>'),
      vig: mk('myth-vig'), flash: mk('myth-flash'), desat: mk('myth-desat'),
      fx: { get: 0, vig: 0, flash: 0, desat: 0 }, vigDur: 1, flashDur: 0.2, desatDur: 0.3, getT: -1,
    };
    return dom;
  }
  // (the colour as written, for the page's styles)
  const rgbHex = (hex) => `${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255}`;
  function vig(hex, peak, dur) { const d = ensureDom(); d.vig.style.setProperty('--mvc', rgbHex(new THREE.Color(hex).multiplyScalar(0.55).getHex())); d.fx.vig = Math.max(d.fx.vig, peak); d.vigDur = dur || 0.8; d.vigPeak = Math.max(d.fx.vig, peak); }
  function flash(peak, dur) { const d = ensureDom(); d.fx.flash = Math.max(d.fx.flash, peak); d.flashDur = dur || 0.18; d.flashPeak = d.fx.flash; }
  MS.flashScreen = flash; // (雷鳴の拳's bolt: thunderfist.js)
  function desat(peak, dur) { const d = ensureDom(); d.fx.desat = Math.max(d.fx.desat, peak); d.desatDur = dur || 0.3; d.desatPeak = d.fx.desat; }
  function domTick(rdt) {
    if (!dom) return;
    const f = dom.fx;
    if (f.vig > 0) { f.vig = Math.max(0, f.vig - rdt * (dom.vigPeak || 1) / dom.vigDur); dom.vig.style.opacity = f.vig.toFixed(3); }
    if (f.flash > 0) { f.flash = Math.max(0, f.flash - rdt * (dom.flashPeak || 1) / dom.flashDur); dom.flash.style.opacity = f.flash.toFixed(3); }
    if (f.desat > 0) { f.desat = Math.max(0, f.desat - rdt * (dom.desatPeak || 1) / dom.desatDur); dom.desat.style.opacity = f.desat.toFixed(3); }
    if (dom.getT >= 0) {
      dom.getT += rdt; const t = dom.getT;
      const a = t < 0.25 ? sm(t / 0.25) : t < 2.3 ? 1 : 1 - sm((t - 2.3) / 0.7);
      const s = 1.12 - 0.12 * sm(t / 0.5);
      dom.get.style.opacity = a.toFixed(3); dom.get.style.transform = `scale(${s.toFixed(4)})`;
      const nm = dom.get.querySelector('.mg-name'); if (nm) nm.style.letterSpacing = (0.06 + 0.3 * (1 - sm(t / 0.7))).toFixed(3) + 'em';
      if (t > 3) { dom.getT = -1; dom.get.style.opacity = 0; }
    }
  }

  // ---------------------------------------------------------------- found: beacons
  let beacons = new Map(), bWorld = null, scanT = 0;
  function display(def, size) {
    const W = G.weapons; let m;
    try { m = def.kind === 'melee' || (G.MELEE_BY_ID && G.MELEE_BY_ID[def.id] === def) ? W.meleeDisplayModel(def) : W.displayModel(def); } catch (e) { return null; }
    if (!m) return null;
    const box = new THREE.Box3().setFromObject(m), c = box.getCenter(V()); m.position.sub(c);
    const L = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) || 1;
    const wrap = new THREE.Group(); wrap.add(m); wrap.scale.setScalar(Math.min(1.3, (size || 1.15) / L));
    return wrap;
  }
  function makeBeacon(key, id, base, opt) {
    geos();
    const d = D[id], def = defOf(id), w = G.world, g = new THREE.Group();
    g.position.copy(base);
    // (the shaft is old gold with the arm's own colour in it: one family of light for all of them, each a little different)
    const sc = new THREE.Color(0xa8823e).lerp(new THREE.Color(d.col), 0.4), hc = new THREE.Color(0xc8a868).lerp(new THREE.Color(d.hi), 0.3);
    const shaft = new THREE.Mesh(shaftGeo, shaftMat(sc)); shaft.renderOrder = 6; shaft.frustumCulled = false; g.add(shaft);
    const core = new THREE.Mesh(shaftGeo, shaftMat(hc)); core.scale.set(0.3, 1, 0.3); core.renderOrder = 6; core.frustumCulled = false; g.add(core);
    // (under a roof it stops at the ceiling: it must not run up through the stone)
    const roof = w.raycast ? w.raycast(base.clone().add(V(0, 0.3, 0)), V(0, 1, 0), 16) : null;
    if (roof && roof.t < 15.95) { const k = Math.max(0.12, (roof.t + 0.3) / 16); shaft.scale.y = k; core.scale.y = k; }
    const ring = new THREE.Mesh(ringGeo, ringMat(sc, 12)); ring.position.y = 0.03; ring.scale.setScalar(1.15); ring.renderOrder = 4; g.add(ring);
    ring.material.uniforms.uR.value = 0.8; ring.material.uniforms.uW.value = 0.016; ring.material.uniforms.uFill.value = 0.12;
    let disp = null;
    if (opt.float && def) { disp = display(def, opt.size); if (disp) { disp.position.y = opt.floatY || 1.05; g.add(disp); } }
    (opt.parent || w.group).add(g);
    if (opt.parent) g.position.set(0, 0, 0);
    // (a light of its own colour from the pool: world.js LightPool picks the nearest few each quarter second)
    const ls = { pos: base.clone().add(V(0, 1.1, 0)), color: '#' + new THREE.Color(d.hi).getHexString(), intensity: 3.2, range: 6, flame: 0, emit: false, ph: 0, prio: 1.5, steady: true };
    if (w.lightSources) w.lightSources.push(ls);
    const b = { key, id, g, shaft, core, ring, disp, ls, base: base.clone(), t: Math.random() * 5, revealed: false, humT: rnd(0.5, 2), alive: true, pulse: 0, src: opt.src || '' };
    if (opt.hide) for (const o of opt.hide) if (o) o.visible = false;
    b.hidden = opt.hide || null;
    ST.beacons++;
    return b;
  }
  function dropBeacon(b) {
    b.alive = false;
    if (b.g.parent) b.g.parent.remove(b.g);
    b.shaft.material.dispose(); b.core.material.dispose(); b.ring.material.dispose();
    const w = G.world; if (w && w.lightSources) { b.ls.on = false; const i = w.lightSources.indexOf(b.ls); if (i >= 0) w.lightSources.splice(i, 1); }
    if (b.hidden) for (const o of b.hidden) if (o) o.visible = true;
  }
  const armDefOf = (it) => (!it ? null : it.type === 'gun' ? G.WEAPON_BY_ID[it.id] : it.type === 'melee' ? G.MELEE_BY_ID[it.id] : null);
  function scanBeacons() {
    const w = G.world, GM = G.game; if (!w || !w.group) return;
    if (bWorld !== w) { for (const b of beacons.values()) b.alive = false; beacons = new Map(); bWorld = w; }
    const want = new Map();
    // on the ground (inventory.js IV.ground), once it has come to rest: what lies there hidden, the arm itself floating
    if (G.Inv && G.Inv.ground) for (const gr of G.Inv.ground) { const d = gr.b && gr.b.awake ? null : armDefOf(gr.it); if (d && isMyth(d.id)) want.set(gr, { id: d.id, base: gr.g.position.clone(), opt: { float: true, parent: gr.g, floatY: 1.0, hide: [gr.g.children[0], gr.g.children[1], gr.tag], src: 'ground' } }); }
    // a shop's stand (game.js buildPedestal): the arm is shown on it already
    if (GM && GM.shop && GM.shop.offers) for (const o of GM.shop.offers) if ((o.kind === 'weapon' || o.kind === 'melee') && o.obj && isMyth(o.obj.id) && !o.sold && o.slot) want.set(o, { id: o.obj.id, base: V(o.slot.x, o.slot.y, o.slot.z), opt: { src: 'shop' } });
    // the auction (rooms2.js): its lots are words on the auctioneer's list; the first mythic among them is shown over his table
    if (w.interactables && G.Rooms2 && G.Rooms2.lots) {
      const an = w.interactables.find((it) => it.type === 'npc' && it.ev && it.ev.id === 'auction');
      const lot = an && G.Rooms2.lots.find((l) => !l.sold && (l.kind === 'weapon' || l.kind === 'melee') && l.obj && isMyth(l.obj.id));
      if (lot) { const fl = w.floorBelow(an.pos.x, an.pos.y, an.pos.z + 2.5); want.set(lot, { id: lot.obj.id, base: V(an.pos.x, (fl > -50 ? fl : an.pos.y - 1.4) + 0.86, an.pos.z + 2.5), opt: { float: true, floatY: 0.55, size: 1.0, src: 'auction' } }); }
    }
    // an opened chest with one inside: it rises over the open lid
    if (w.interactables) for (const it of w.interactables) {
      if (it.type !== 'chest' || !it.opened || !it.cont || !it.cont.items) continue;
      const m = it.cont.items.find((x) => { const d = armDefOf(x); return d && isMyth(d.id); }); if (!m) continue;
      const fl = w.floorBelow(it.pos.x, it.pos.y + 0.5, it.pos.z);
      want.set(it, { id: armDefOf(m).id, base: V(it.pos.x, fl > -50 ? fl : it.pos.y - 0.4, it.pos.z), opt: { float: true, floatY: 1.25, size: 1.0, src: 'chest' } });
    }
    for (const [k, b] of beacons) { const ww = want.get(k); if (!ww || ww.id !== b.id) { dropBeacon(b); beacons.delete(k); } }
    for (const [k, ww] of want) if (!beacons.has(k)) beacons.set(k, makeBeacon(k, ww.id, ww.base, ww.opt));
  }
  function tickBeacons(dt) {
    if (!beacons.size) return;
    const cam = G.camera, cp = cam.position, fw = V(0, 0, -1).applyQuaternion(cam.quaternion);
    for (const b of beacons.values()) {
      if (!b.alive) continue;
      b.t += dt; b.pulse = Math.max(0, b.pulse - dt * 0.8);
      const wp = b.g.getWorldPosition(V());
      const dist = wp.distanceTo(cp);
      // (a shaft that fills the view when you stand in it is dimmed: it is for finding the thing, not for blinding you)
      const near = clamp((dist - 1.5) / 5, 0.25, 1), far = 1 + clamp((dist - 20) / 40, 0, 1) * 0.6;
      const breathe = 0.85 + 0.15 * Math.sin(b.t * 1.3);
      b.shaft.material.uniforms.uA.value = 0.17 * near * far * breathe * (1 + b.pulse * 1.5);
      b.core.material.uniforms.uA.value = 0.1 * near * far * breathe * (1 + b.pulse * 2);
      b.shaft.material.uniforms.uT.value = b.core.material.uniforms.uT.value = b.t;
      const ru = b.ring.material.uniforms; ru.uA.value = 0.5 * (0.8 + 0.2 * Math.sin(b.t * 2.1)) + b.pulse * 0.5; ru.uRot.value = b.t * 0.12;
      if (b.disp) { b.disp.rotation.y = b.t * 0.55; b.disp.position.y = (b.disp.userData.y0 ??= b.disp.position.y) + Math.sin(b.t * 1.4) * 0.05; }
      // dust rising in it
      if (Math.random() < dt * 5) { const a = Math.random() * 6.28, r = rnd(0.1, 0.4); addP(V(wp.x + Math.cos(a) * r, wp.y + rnd(0.1, 0.5), wp.z + Math.sin(a) * r), rnd(-0.05, 0.05), rnd(0.35, 0.7), rnd(-0.05, 0.05), rnd(2, 3.4), 0.035, 0.012, D[b.id].hi, 0.55, -0.02, 0.2); }
      if (Math.random() < dt * 1.5) normP(V(wp.x + rnd(-0.3, 0.3), wp.y + 0.1, wp.z + rnd(-0.3, 0.3)), rnd(-0.1, 0.1), rnd(0.2, 0.4), rnd(-0.1, 0.1), 2.2, 0.3, 0.9, 0x2a2622, 0.18, -0.02, 0.6);
      // the first time it is seen: a struck note, and the shaft swells
      if (!b.revealed && dist < 50 && fw.dot(wp.clone().sub(cp).normalize()) > 0.55 && G.world.los(cp, wp.clone().add(V(0, 1.2, 0)))) { b.revealed = true; b.pulse = 1; ST.reveals++; snd('reveal', wp, { id: b.id }); }
      if (dist < 20 && (b.humT -= dt) <= 0) { b.humT = rnd(2.6, 3.4); snd('hum', wp, { id: b.id }); }
    }
  }

  // ---------------------------------------------------------------- taken: the fanfare (the first time a run has it)
  let seenRun = null, seen = new Set(), ownT = 0;
  let slowT = -1;
  MS.timeK = function () {
    if (slowT < 0 || !MS.hooks.slow) return 1;
    const t = slowT;   // (seconds of real frames since the pickup, counted in MS.tick)
    if (t > 1.25) { slowT = -1; return 1; }
    return t < 0.12 ? 1 - 0.75 * sm(t / 0.12) : t < 0.7 ? 0.25 : 0.25 + 0.75 * sm((t - 0.7) / 0.55);
  };
  function ownedIds() {
    const p = P(), out = [];
    if (!p) return out;
    for (const w of p.weapons || []) if (w && w.def && isMyth(w.def.id)) out.push(w.def.id);
    if (p.melee && p.melee.def && isMyth(p.melee.def.id)) out.push(p.melee.def.id);
    if (p.bag && p.bag.items) for (const o of p.bag.items) if ((o.type === 'gun' || o.type === 'melee') && isMyth(o.id)) out.push(o.id);
    return out;
  }
  function checkOwned() {
    const run = G.game && G.game.run; if (!run) return;
    const ids = ownedIds();
    if (run !== seenRun) { seenRun = run; seen = new Set(ids); return; }
    for (const id of ids) if (!seen.has(id)) { seen.add(id); fanfare(id); }
  }
  // (tools: count these as already had this run, so that putting one in the hands shows no fanfare)
  MS.markSeen = (ids) => { checkOwned(); for (const id of ids || MS.ids) seen.add(id); };
  function fanfare(id) {
    const d = D[id], def = defOf(id); if (!d || !def) return;
    ST.pickups++; ST.lastPickup = id;
    if (MS.hooks.slow) slowT = 0;
    const dm = ensureDom();
    dm.get.querySelector('.mg-name').textContent = def.name;
    const tr = G.WEAPON_TRAITS && G.WEAPON_TRAITS[def.trait];
    const sub = G.WEAPON_BY_ID[id] ? (tr ? tr.desc : '') : String(def.desc || '').split('。')[0];
    dm.get.querySelector('.mg-sub').textContent = sub || '';
    dm.get.style.setProperty('--mgc', '#' + new THREE.Color(d.col).getHexString());
    dm.getT = 0;
    vig(d.col, 0.85, 1.6);
    snd('pickup', null, { id });
    const p = P();
    if (p) {
      const at = p.pos.clone();
      ringFx({ pos: at, r0: 0.4, r1: 3.2, dur: 1.1, col: d.hi, a: 0.9, w: 0.025, ticks: 16, spin: 0.6 });
      ringFx({ pos: at, r0: 0.2, r1: 1.6, dur: 0.8, col: d.col, a: 0.8, w: 0.05 });
      for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28; addP(V(at.x + Math.cos(a) * 0.6, at.y + 0.1, at.z + Math.sin(a) * 0.6), Math.cos(a) * 1.2, rnd(0.6, 1.6), Math.sin(a) * 1.2, rnd(1, 1.6), 0.05, 0.015, d.hi, 0.6, -0.1, 1.6); }
      shake(0.18);
    }
    // the one in hand: turned over and looked at
    after(500, () => { if (heldId() === id) MS.inspect(); });
  }

  // ---------------------------------------------------------------- held: motes in the hands' scene
  const VN = 72;
  let vm = null;
  function vmInit() {
    const Wp = G.weapons; if (vm || !Wp || !Wp.vmRoot) return vm;
    const mkSys = (add) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(VN * 3), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(VN * 4), 4).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(VN), 1).setUsage(THREE.DynamicDrawUsage));
      geo.setDrawRange(0, 0);
      const mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 600 } }, vertexShader: VP_VS, fragmentShader: add ? VP_FS_ADD : VP_FS_NORM, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
      const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = add ? 7 : 6; pts.visible = false;
      Wp.vmRoot.add(pts);
      return { pts, geo, mat, list: [], k: add ? 2.3 : 1.7 };
    };
    // (the heat of 無尽's barrel: a soft glow at the muzzle)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0xc0662a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(0.06); glow.visible = false; glow.renderOrder = 7; Wp.vmRoot.add(glow);
    // (each one's own faint warmth on the metal, breathing slowly)
    const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    lamp.visible = false; lamp.renderOrder = 7; Wp.vmRoot.add(lamp);
    // (無尽's barrel glowing along its length as it heats, behind the muzzle's glow)
    const barrel = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0xc0662a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); s.visible = false; s.renderOrder = 7; Wp.vmRoot.add(s); return s; });
    vm = { add: mkSys(true), norm: mkSys(false), glow, lamp, barrel, lampT: 0, heat: 0, over: false, emitT: 0, orbitA: 0, burstT: 0 };
    return vm;
  }
  // a mote in the hands' scene; p: in vmRoot space
  function vEmit(add, p, v, life, s0, s1, hex, a, grav, drag, jit) {
    const S = add ? vm.add : vm.norm; if (S.list.length >= VN) S.list.shift(); ST.motes++;
    _c.set(hex);
    S.list.push({ p: p.clone(), v: v.clone(), t: 0, life, s0, s1, r: _c.r, g: _c.g, b: _c.b, a, grav: grav || 0, drag: drag || 0, jit: jit || 0 });
  }
  function vSim(S, dt, fade) {
    const L = S.list; let n = 0;
    const pa = S.geo.attributes.position.array, ca = S.geo.attributes.aCol.array, sa = S.geo.attributes.aSize.array;
    for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; q.t += dt; if (q.t >= q.life) L.splice(i, 1); }
    for (const q of L) {
      const k = q.t / q.life;
      if (q.jit) { q.v.x += rnd(-1, 1) * q.jit * dt; q.v.y += rnd(-1, 1) * q.jit * dt; q.v.z += rnd(-1, 1) * q.jit * dt; }
      q.v.y -= q.grav * dt; if (q.drag) q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
      q.p.addScaledVector(q.v, dt);
      pa[n * 3] = q.p.x; pa[n * 3 + 1] = q.p.y; pa[n * 3 + 2] = q.p.z;
      const al = q.a * Math.min(1, k * 6) * (1 - k) * fade;
      ca[n * 4] = q.r; ca[n * 4 + 1] = q.g; ca[n * 4 + 2] = q.b; ca[n * 4 + 3] = al;
      sa[n] = (q.s0 + (q.s1 - q.s0) * k) * S.k; n++;
    }
    S.geo.setDrawRange(0, n); S.pts.visible = n > 0;
    S.geo.attributes.position.needsUpdate = true; S.geo.attributes.aCol.needsUpdate = true; S.geo.attributes.aSize.needsUpdate = true;
  }
  // how thick the barrel is just behind the muzzle, and how far back the gun goes (measured once per model)
  const girthC = new WeakMap();
  function girth(m) {
    let g = girthC.get(m.group); if (g) return g;
    const inv = new THREE.Matrix4().copy(m.group.matrixWorld).invert(), bb = new THREE.Box3(), tmp = new THREE.Box3(), mz = m.muzzle;
    let r = 0.02, zMax = mz.z + 0.3;
    m.group.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(_m4.multiplyMatrices(inv, o.matrixWorld));
      bb.union(tmp);
      // (only what sits round the front of the barrel counts for its thickness)
      if (tmp.min.z < mz.z + 0.12 && tmp.max.z > mz.z - 0.02) r = Math.max(r, Math.min(0.1, tmp.max.y - mz.y, Math.abs(tmp.max.x - mz.x), Math.abs(mz.x - tmp.min.x)));
    });
    if (!bb.isEmpty()) zMax = bb.max.z;
    g = { r: Math.min(0.1, r + 0.006), len: clamp((zMax - mz.z) * 0.7, 0.15, 0.7) };
    girthC.set(m.group, g); return g;
  }
  // points on the arm in hand, in vmRoot space: t along the barrel (0 the muzzle) or the blade (1 the point)
  const _a = V(), _m4 = new THREE.Matrix4();
  function anchor(kind, t, out, rad) {
    const Wp = G.weapons, root = Wp.vmRoot; out = out || V();
    const p = P(), ra = Math.random() * 6.2832, rr = rad || 0;
    if (p.meleeMode) {
      const mm = MS._mm; if (!mm) return null;
      if (kind === 'fistR' || kind === 'fistL' || (mm.def && mm.def.model === 'fists')) { const h = kind === 'fistL' ? mm.l : mm.r; h.updateMatrixWorld(true); out.copy(h.localToWorld(_a.set(Math.cos(ra) * rr, Math.sin(ra) * rr, -0.05))); return root.worldToLocal(out); }
      mm.wg.updateMatrixWorld(true); out.copy(mm.wg.localToWorld(_a.set(Math.cos(ra) * rr, mm.tipY * (0.3 + 0.7 * t), Math.sin(ra) * rr))); return root.worldToLocal(out);
    }
    const m = Wp.getModel(); if (!m || !m.group || !m.muzzle) return null;
    m.group.updateMatrixWorld(true);
    const b = girth(m), gr = b.r;
    _a.copy(m.muzzle); _a.z += t * b.len; if (kind === 'under') _a.y -= gr; if (kind === 'top') _a.y += gr + 0.005;
    const rad2 = kind === 'gun' ? gr * 0.9 + rr * 0.4 : rr;
    _a.x += Math.cos(ra) * rad2; _a.y += Math.sin(ra) * rad2;
    out.copy(m.group.localToWorld(_a)); return root.worldToLocal(out);
  }
  function heldId() {
    const p = P(); if (!p) return null;
    if (p.meleeMode) return p.melee && p.melee.def && isMyth(p.melee.def.id) ? p.melee.def.id : null;
    return p.weapon && p.weapon.def && isMyth(p.weapon.def.id) ? p.weapon.def.id : null;
  }
  MS.heldId = heldId;
  const _p = V(), _v = V();
  const at = (kind, t, rad) => anchor(kind, t, _p, rad);
  // what clings to each, a few motes a second (placed round the arm, not inside it: the gun's own body would hide them)
  const HELD = {
    dust: (dt) => { if (Math.random() < dt * 12 && at('gun', Math.random() * 0.9, 0.035)) vEmit(true, _p, _v.set(rnd(-0.004, 0.004), -0.02, 0), rnd(1.0, 1.6), 0.006, 0.002, 0xc8983a, 0.85, 0.01, 0.2); },
    ash: (dt) => { if (Math.random() < dt * 7 && at('gun', rnd(0.15, 0.6), 0.01)) vEmit(false, _p, _v.set(rnd(-0.006, 0.006), rnd(0.025, 0.045), rnd(-0.006, 0.006)), rnd(1.2, 1.8), 0.01, 0.04, 0xa8a49a, 0.3, -0.004, 0.4); },
    drip: (dt) => { if (Math.random() < dt * 6 && at('gun', Math.random() * 0.3, 0.01)) vEmit(false, _p, _v.set(rnd(-0.004, 0.004), -0.02, 0), rnd(1.0, 1.4), 0.008, 0.012, 0x4a0e08, 0.9, 0.1, 0.6); if (Math.random() < dt * 4 && at('gun', Math.random() * 0.4, 0.02)) vEmit(true, _p, _v.set(rnd(-0.004, 0.004), -0.015, 0), rnd(0.8, 1.2), 0.006, 0.003, 0xa83a20, 1, 0.08, 0.6); },
    swarm: (dt) => { if (vm.add.list.length < 8 && Math.random() < dt * 5 && at('gun', Math.random() * 0.8, 0.05)) vEmit(true, _p, _v.set(0, 0, 0), rnd(1.4, 2.2), 0.0055, 0.0045, 0xc08a28, 0.9, 0, 2.5, 1.6); },
    ember: (dt) => { if (Math.random() < dt * 6 && at('top', Math.random() * 0.5, 0.02)) vEmit(true, _p, _v.set(rnd(-0.008, 0.008), rnd(0.03, 0.05), 0), rnd(0.8, 1.3), 0.005, 0.0015, 0xb0481a, 0.95, -0.01, 0.3, 0.05); if (Math.random() < dt * 3 && at('top', Math.random() * 0.6, 0.02)) vEmit(false, _p, _v.set(rnd(-0.005, 0.005), rnd(0.02, 0.035), 0), rnd(1.2, 1.8), 0.012, 0.035, 0x2a2624, 0.32, -0.003, 0.4); },
    // 無尽: smoke off the barrel, more the hotter it is; hot, a shimmer of the air rising off it; overheated, steam pouring off it
    heat: (dt) => {
      const k = vm.heat;
      if (Math.random() < dt * (1.5 + k * k * 14) && at('top', Math.random() * 0.5, 0.01)) vEmit(false, _p, _v.set(rnd(-0.004, 0.004), rnd(0.04, 0.07), 0), rnd(0.6, 1.0), 0.008, 0.035, 0x8a8682, 0.12 + k * 0.28, -0.01, 0.5);
      if (k > 0.55 && Math.random() < dt * (k - 0.55) * 40 && at('top', Math.random() * 0.6, 0.006)) vEmit(false, _p, _v.set(rnd(-0.006, 0.006), rnd(0.08, 0.12), rnd(-0.004, 0.004)), rnd(0.35, 0.55), 0.03, 0.05, 0xe0d8cc, 0.07, -0.02, 0.2, 0.35);
      if (vm.over && Math.random() < dt * 30 && at('top', Math.random() * 0.55, 0.012)) vEmit(false, _p, _v.set(rnd(-0.01, 0.01), rnd(0.07, 0.12), rnd(-0.01, 0.01)), rnd(0.7, 1.1), 0.014, 0.07, 0xbab4ac, 0.34, -0.015, 0.9, 0.08);
    },
    frost: (dt) => { if (Math.random() < dt * 7 && at('under', Math.random() * 0.7, 0.02)) vEmit(false, _p, _v.set(rnd(-0.004, 0.004), -0.018, rnd(-0.004, 0.004)), rnd(1.3, 1.9), 0.012, 0.04, 0xa8b0b8, 0.3, 0.004, 0.7); if (Math.random() < dt * 3 && at('gun', Math.random() * 0.7, 0.03)) vEmit(true, _p, _v.set(0, -0.006, 0), rnd(0.8, 1.3), 0.004, 0.003, 0xb8c2ca, 0.8, 0.004, 0.5); },
    orbit: (dt) => { vm.orbitA += dt * 1.3; if ((vm.emitT -= dt) <= 0) { vm.emitT = 0.06; for (let i = 0; i < 3; i++) { const a = vm.orbitA + i * 2.094; if (!at('top', 0.45 + Math.sin(a) * 0.4, 0)) return; _p.y += 0.03 + Math.cos(a) * 0.015; vEmit(true, _p, _v.set(0, 0, 0), 0.34, 0.006, 0.004, 0xc8a048, 0.9); } } },
    drops: (dt) => { if (Math.random() < dt * 7 && at('gun', Math.random() * 0.7, 0.008)) vEmit(false, _p, _v.set(0, -0.01, 0), rnd(0.5, 0.7), 0.006, 0.005, 0x6a8a92, 0.85, 0.5, 0); if (Math.random() < dt * 3 && at('gun', Math.random() * 0.6, 0.01)) vEmit(true, _p, _v.set(0, -0.004, 0), rnd(0.6, 0.9), 0.004, 0.003, 0x8aa4aa, 0.7, 0.2, 0.3); },
    static: (dt) => { if ((vm.burstT -= dt) <= 0) { vm.burstT = rnd(0.4, 1.1); const t0 = Math.random() * 0.7; for (let i = 0; i < 5; i++) { if (!at(i % 2 ? 'top' : 'under', t0 + i * 0.035, 0.006)) return; vEmit(true, _p, _v.set(0, 0, 0), rnd(0.05, 0.09), 0.006, 0.004, 0xd0d6e0, 1); } } },
    mist: (dt) => { if (Math.random() < dt * 9 && at('blade', rnd(0.05, 0.7), 0.04)) vEmit(false, _p, _v.set(rnd(-0.01, 0.01), rnd(0.01, 0.025), rnd(-0.01, 0.01)), rnd(1.1, 1.6), 0.025, 0.07, 0x1e1e22, 0.5, -0.004, 0.5); if (Math.random() < dt * 4 && at('blade', rnd(0.1, 0.8), 0.03)) vEmit(true, _p, _v.set(rnd(-0.006, 0.006), rnd(0.015, 0.03), rnd(-0.006, 0.006)), rnd(1.2, 1.8), 0.007, 0.004, 0x8a8c90, 0.55, -0.004, 0.4, 0.04); },
    // 雷鳴の拳: a crackle over one gauntlet or the other now and then, a blue speck rising off them
    fiststatic: (dt) => {
      if ((vm.burstT -= dt) <= 0) { vm.burstT = rnd(0.25, 0.9); const k = Math.random() < 0.5 ? 'fistR' : 'fistL'; for (let i = 0; i < 4; i++) { if (!at(k, 0, 0.032 + i * 0.005)) return; vEmit(true, _p, _v.set(rnd(-0.01, 0.01), rnd(-0.01, 0.02), rnd(-0.01, 0.01)), rnd(0.05, 0.1), 0.005, 0.002, 0xd8e6ff, 1); } }
      if (Math.random() < dt * 4 && at(Math.random() < 0.5 ? 'fistR' : 'fistL', 0, 0.05)) vEmit(true, _p, _v.set(0, 0.012, 0), rnd(0.4, 0.7), 0.004, 0.0015, 0x9cc0ff, 0.8, 0, 0.3);
    },
    blademist: (dt) => { if (Math.random() < dt * 8) { const t = rnd(0, 0.7); if (!at('blade', t, 0.02)) return; const q = anchor('blade', t + 0.2, V()); if (!q) return; vEmit(false, _p, q.sub(_p).multiplyScalar(0.18).add(V(0, 0.004, 0)), rnd(1.0, 1.4), 0.016, 0.045, 0xa0a6ac, 0.3, 0, 0.3); } },
    fall: (dt) => { if (Math.random() < dt * 9 && at('blade', rnd(0.6, 1), 0.03)) vEmit(false, _p, _v.set(0, -0.01, 0), rnd(0.9, 1.3), 0.01, 0.007, 0x0a080c, 0.8, 0.16, 0.4); if (Math.random() < dt * 4 && at('blade', rnd(0.2, 1), 0.02)) vEmit(true, _p, _v.set(0, -0.012, 0), rnd(0.7, 1.1), 0.006, 0.003, 0x6a5e70, 0.8, 0.02, 0.4); },
  };
  // a burst in the hands' scene (an effect going off at the muzzle or the blade)
  function vBurst(kind, id) {
    if (!vm) return;
    const d = D[id];
    if (kind === 'coins') { for (let i = 0; i < 3; i++) { anchor('top', 0.55, _p); vEmit(true, _p, _v.set(rnd(0.06, 0.12), rnd(0.12, 0.2), rnd(-0.03, 0.03)), 0.5, 0.007, 0.006, 0xd8b060, 1, 0.6, 0.2); } for (let i = 0; i < 6; i++) { anchor('top', 0.5, _p); vEmit(true, _p, _v.set(rnd(-0.04, 0.08), rnd(0.02, 0.1), rnd(-0.03, 0.03)), 0.6, 0.004, 0.001, 0xc8983a, 0.9, 0.1, 1); } }
    if (kind === 'steam') { for (let i = 0; i < 10; i++) { anchor('top', Math.random() * 0.4, _p); vEmit(false, _p, _v.set(rnd(-0.02, 0.02), rnd(0.06, 0.12), rnd(-0.02, 0.02)), rnd(0.6, 1.0), 0.01, 0.05, 0x9a9690, 0.4, -0.02, 1.2); } }
    if (kind === 'frost') { for (let i = 0; i < 9; i++) { anchor('gun', Math.random() * 0.35, _p); vEmit(false, _p, _v.set(rnd(-0.03, 0.03), rnd(-0.02, 0.03), rnd(-0.03, 0.01)), rnd(0.8, 1.2), 0.01, 0.045, 0xa8b2ba, 0.32, 0.01, 1.4); } for (let i = 0; i < 5; i++) { anchor('gun', Math.random() * 0.2, _p); vEmit(true, _p, _v.set(rnd(-0.02, 0.02), rnd(-0.01, 0.02), rnd(-0.02, 0)), rnd(0.4, 0.7), 0.004, 0.002, 0xc4ccd2, 0.9, 0.05, 1); } }
    if (kind === 'muzzle') { for (let i = 0; i < 5; i++) { anchor('gun', 0, _p); vEmit(true, _p, _v.set(rnd(-0.03, 0.03), rnd(-0.02, 0.04), rnd(-0.08, -0.02)), rnd(0.12, 0.25), 0.006, 0.002, d.hi, 0.9, 0, 2); } }
    if (kind === 'blade') { for (let i = 0; i < 10; i++) { anchor('blade', Math.random(), _p); vEmit(d.held === 'fall' || d.held === 'mist' ? false : true, _p, _v.set(rnd(-0.03, 0.03), rnd(-0.03, 0.03), rnd(-0.03, 0.03)), rnd(0.4, 0.8), 0.012, 0.03, d.held === 'fall' ? 0x0a080c : d.held === 'mist' ? 0x26262a : d.hi, 0.6, 0, 1); } }
    if (kind === 'fists') { for (let i = 0; i < 14; i++) { anchor(i % 2 ? 'fistR' : 'fistL', 0, _p); vEmit(true, _p, _v.set(rnd(-0.06, 0.06), rnd(-0.02, 0.08), rnd(-0.06, 0.02)), rnd(0.25, 0.45), 0.005, 0.0015, 0xd8e6ff, 1, 0, 1.6); } }
  }
  let heldPrev = null, heatW = null;
  function tickHeld(dt) {
    if (!vmInit()) return;
    const id = heldId(), p = P();
    const Wp = G.weapons;
    // (aiming, they thin out: nothing may cloud the sight)
    const fade = p.meleeMode ? 1 : 1 - (Wp.adsT || 0) * 0.85;
    if (id && !(G.avatar && G.avatar.tpK > 0.3) && G.game.state === 'playing') {
      const d = D[id];
      if (d.held === 'heat') {
        // (the gun's own heat: weapons.js W.HEAT)
        const w = p.weapon, target = w && Wp.isHeat && Wp.isHeat(w) ? clamp(w.heat || 0, 0, 1) : 0;
        vm.heat += (target - vm.heat) * Math.min(1, dt * 10);
        vm.over = !!(w && w.overheat > 0);
        heatW = w;
      } else { vm.heat = Math.max(0, vm.heat - dt); vm.over = false; }
      const f = HELD[d.held]; if (f) f(dt * (0.4 + 0.6 * fade));
    } else { vm.heat = Math.max(0, vm.heat - dt); vm.over = false; }
    if (id !== heldPrev) { if (heldPrev) { vm.add.list.length = 0; vm.norm.list.length = 0; } heldPrev = id; hudSet(id); }
    // the barrel of 無尽 hot under sustained fire: a dull red at first, brighter and redder as it heats, white-hot overheated
    heatGlow(id === 'y_eternal' ? vm.heat : 0, vm.over, fade);
    vm.lampT += dt;
    const lk = id && id !== 'y_eternal' && id !== 'm_midas' && !(G.avatar && G.avatar.tpK > 0.3) ? (p.meleeMode ? anchor('blade', 0.35, _p) : anchor('top', 0.4, _p)) : null;
    if (lk) { const d = D[id]; vm.lamp.position.copy(_p); vm.lamp.material.color.set(d.hi); vm.lamp.material.opacity = (0.07 + 0.035 * Math.sin(vm.lampT * 1.7)) * fade; vm.lamp.scale.setScalar(p.meleeMode ? 0.16 : 0.12); vm.lamp.visible = true; } else vm.lamp.visible = false;
    const r = G.renderer, cam = Wp.vmCam;
    if (r && cam) { const h = r.domElement.height || window.innerHeight; const k = h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)); vm.add.mat.uniforms.uScale.value = k; vm.norm.mat.uniforms.uScale.value = k; }
    vSim(vm.add, dt, fade); vSim(vm.norm, dt, fade);
  }
  // the colour of hot metal by its heat (0..1): dull red, red, orange-red; white-hot at the top and while it is overheated
  const HOT = [[0, 0.42, 0.12, 0.05], [0.5, 0.78, 0.2, 0.06], [0.85, 1, 0.34, 0.1], [1, 1, 0.62, 0.34]];
  function hotCol(k, over, out) {
    if (over) return out.setRGB(1, 0.86, 0.7);
    for (let i = 1; i < HOT.length; i++) { const a = HOT[i - 1], b = HOT[i]; if (k <= b[0]) { const f = (k - a[0]) / (b[0] - a[0]); return out.setRGB(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f); } }
    return out.setRGB(1, 0.62, 0.34);
  }
  function heatGlow(k, over, fade) {
    const on = k > 0.01 && anchor('top', 0.05, _p);
    if (on) { vm.glow.position.copy(_p); hotCol(k, over, vm.glow.material.color); vm.glow.material.opacity = Math.min(0.85, k * 0.6 + (over ? 0.25 : 0)) * fade; vm.glow.scale.setScalar(0.045 + k * 0.06); vm.glow.visible = true; } else vm.glow.visible = false;
    for (let i = 0; i < vm.barrel.length; i++) {
      const s = vm.barrel[i], kk = (k - 0.25 - i * 0.12) / 0.6;
      if (on && kk > 0 && anchor('top', 0.12 + i * 0.15, _p)) { _p.y -= 0.012; s.position.copy(_p); hotCol(k, over, s.material.color); s.material.opacity = Math.min(1, kk) * (0.45 - i * 0.08) * fade; s.scale.setScalar(0.05 + k * 0.035); s.visible = true; } else s.visible = false;
    }
  }
  // 無尽's heat (weapons.js W.HEAT): 'over' the moment it overheats - steam bursting off the barrel, a flash of white heat, the screen's
  // edge hot; 'ready' its lock over; 'cool' let go and gone cold; 'deny' a pull while it is locked (a puff off the barrel). Each with its
  // sound (audio.js mythic 'heat'). inHand: it is the gun in the hands (one cooling in the holster is not heard)
  MS.heatEvent = function (w, kind, inHand) {
    if (!w || !w.def || ST.heatEv[kind] === undefined) return;
    const id = w.def.id;
    if (kind === 'over') {
      ST.heatEv.over++; bump(ST.procs, id);
      snd('heat', null, { id, stage: 'over' });
      const m = G.weapons.muzzleWorld();
      if (vmInit()) { vm.heat = 1; vm.over = true; vBurst('steam', id); }
      G.fx.steam(m, 14, 1.0); G.fx.flash(m, 0xffd0a0, 34, 0.25, 7); vig(0xc0662a, 0.45, 0.9);
      return;
    }
    if (!inHand) return;
    ST.heatEv[kind]++;
    snd('heat', null, { id, stage: kind });
    if (kind === 'deny' && vm) for (let i = 0; i < 3; i++) if (anchor('top', Math.random() * 0.3, _p)) vEmit(false, _p, _v.set(rnd(-0.01, 0.01), rnd(0.05, 0.09), 0), rnd(0.4, 0.6), 0.012, 0.045, 0xb0aca6, 0.3, -0.02, 1);
  };
  // the weapon's name on the HUD: a frame of its own
  let hudId = undefined;
  function hudSet(id) {
    const el = document.getElementById('weapon-info'); if (!el || hudId === id) return;
    hudId = id; ensureDom();
    el.classList.toggle('myth', !!id);
    let ln = el.querySelector('.myth-line');
    if (id) { el.style.setProperty('--mc', rgbHex(D[id].col)); if (!ln) { ln = document.createElement('div'); ln.className = 'myth-line'; el.appendChild(ln); } }
    else if (ln) ln.remove();
  }
  MS.hudSet = hudSet;
  MS.hudOn = () => { const el = document.getElementById('weapon-info'); return !!(el && el.classList.contains('myth')); };

  // ---------------------------------------------------------------- fired: each gun's own muzzle, trail and sound; its effect made plain
  const wst = new WeakMap();
  const wS = (w) => { let s = wst.get(w); if (!s) { s = {}; wst.set(w, s); } return s; };
  function proc(id, pos, o) { bump(ST.procs, id); snd('proc', pos, Object.assign({ id }, o || {})); }
  MS.shot = function (w, s, muzzle, fwd, tideLock) {
    if (!w || !w.def || !isMyth(w.def.id) || !muzzle) return;
    const id = w.def.id, d = D[id]; bump(ST.shots, id);
    const end = endPoint(fwd), m = muzzle;
    const f = fwd;
    snd('shot', m, { id, heat: vm ? vm.heat : 0 });
    if (vm && Math.random() < 0.6) vBurst('muzzle', id);
    switch (id) {
      case 'y_midas': {
        for (let i = 0; i < 3; i++) addP(m, f.x * 2 + rnd(-0.6, 0.6), f.y * 2 + rnd(0, 0.8), f.z * 2 + rnd(-0.6, 0.6), rnd(0.3, 0.6), 0.025, 0.006, d.hi, 0.8, 2, 1.5);
        if (s.goldShot) {
          // 黄金律: three coins thrown from the chamber, a heavy ring of gold, the screen's edge gilt
          proc(id, m); vBurst('coins', id); vig(0xb8862a, 0.35, 0.45);
          for (let i = 0; i < 3; i++) dropP(m, rnd(-1, 1.5), rnd(2, 3.5), rnd(-1, 1), rnd(0.5, 0.8), 0.022, 0xd8b060, 9.8, 0.4, 0.02);
          G.fx.flash(m, 0xc89a40, 22, 0.08, 7);
          G.fx.tracer(m, end, 0xb8862a, 0.04, 0.12);
        }
        break;
      }
      case 'y_echo': {
        const a = m.clone(), b = end.clone();
        after(90, () => G.fx.tracer(a, b, 0xa8a49a, 0.018, 0.14));
        after(130, () => G.fx.flash(a, 0xa8a49a, 10, 0.1, 5));
        if (w.echoN % 4 === 0) {
          // 残響: the phantom rounds land a second time, pale, and the air rings
          proc(id, m); vig(0xa8a49a, 0.3, 0.6);
          const tg = G.enemies.list.filter((e) => e.alive && !e.ally && e.centerPos().distanceTo(G.camera.position) < 40).sort((x, y) => x.centerPos().distanceTo(m) - y.centerPos().distanceTo(m)).slice(0, 3);
          for (const e of tg) { const c = e.centerPos(); after(110, () => G.fx.tracer(m, c, 0xd0ccc2, 0.03, 0.2)); ringFx({ follow: () => e.centerPos(), r0: 0.3, r1: 1.4, dur: 0.6, col: 0xa8a49a, a: 0.8, w: 0.03 }); for (let i = 0; i < 6; i++) normP(c, rnd(-1, 1), rnd(0, 1), rnd(-1, 1), 0.9, 0.2, 0.8, 0xb8b4aa, 0.25, -0.2, 2); }
        }
        break;
      }
      case 'y_maw': {
        // a ring of black smoke from the muzzle, dull red embers in it
        const up = Math.abs(f.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0), rt = V().crossVectors(f, up).normalize(), u2 = V().crossVectors(rt, f);
        for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, dir = rt.clone().multiplyScalar(Math.cos(a)).addScaledVector(u2, Math.sin(a)); normP(m.clone().addScaledVector(f, 0.3), dir.x * 1.2 + f.x * 1.5, dir.y * 1.2 + f.y * 1.5, dir.z * 1.2 + f.z * 1.5, 0.7, 0.08, 0.3, 0x0e0c0c, 0.5, -0.1, 3); }
        for (let i = 0; i < 3; i++) addP(m, f.x * 3 + rnd(-1, 1), f.y * 3 + rnd(-0.5, 1), f.z * 3 + rnd(-1, 1), rnd(0.3, 0.6), 0.02, 0.005, 0x8a2a18, 0.9, 1, 1);
        break;
      }
      case 'y_hive': {
        for (let i = 0; i < 3; i++) addP(m, f.x * 2 + rnd(-1, 1), f.y * 2 + rnd(-1, 1), f.z * 2 + rnd(-1, 1), rnd(0.25, 0.45), 0.018, 0.008, d.col, 0.9, 0, 3);
        break;
      }
      case 'y_ruin': {
        G.fx.smoke(m.clone().addScaledVector(f, 0.4), 5, 0.8, 0x1a1614, 0.5, 2.2);
        for (let i = 0; i < 6; i++) addP(m, f.x * 4 + rnd(-1.5, 1.5), f.y * 4 + rnd(-0.5, 1.5), f.z * 4 + rnd(-1.5, 1.5), rnd(0.4, 0.9), 0.025, 0.006, 0xb0481a, 0.9, 1.5, 1.2);
        shake(0.12);
        break;
      }
      case 'y_hasso': {
        for (let i = 0; i < 4; i++) addP(m, f.x * 3 + rnd(-1.2, 1.2), f.y * 3 + rnd(-0.4, 1.2), f.z * 3 + rnd(-1.2, 1.2), rnd(0.25, 0.5), 0.02, 0.006, d.hi, 0.9, 1.5, 1.6);
        break;
      }
      case 'y_eternal': {
        // the hot barrel smokes off each round, more the hotter it is (its overheating: MS.heatEvent)
        const h = w.heat || 0;
        if (h > 0.3 && Math.random() < h * 0.6) normP(m.clone().add(V(0, 0.05, 0)), rnd(-0.2, 0.2), rnd(0.6, 1.2), rnd(-0.2, 0.2), 0.8, 0.06, 0.35, 0x9a9690, 0.15 + h * 0.2, -0.4, 1);
        break;
      }
      case 'y_moon': {
        G.fx.flash(m, 0x9aa4ac, 8, 0.06, 5);
        for (let i = 0; i < 2; i++) normP(m, rnd(-0.3, 0.3), rnd(-0.4, 0), rnd(-0.3, 0.3), 1, 0.05, 0.3, 0xb0b8c0, 0.2, 0.2, 1.5);
        if (s.moonShot) {
          // 月影: frost over the muzzle, a pale crescent along the round, a bell's cold note
          proc(id, m); vBurst('frost', id); vig(0x9aa4ac, 0.35, 0.6);
          G.fx.tracer(m, end, 0xc4ccd2, 0.05, 0.2);
          const L = m.distanceTo(end), n = Math.min(24, Math.ceil(L / 1.2)), up = V(0, 1, 0), rt = V().crossVectors(f, up).normalize();
          for (let i = 0; i < n; i++) { const k = i / n, bow = Math.sin(k * Math.PI) * Math.min(1.4, L * 0.05); const q = m.clone().lerp(end, k).addScaledVector(rt, bow); addP(q, 0, -0.1, 0, 0.5 + k * 0.3, 0.06, 0.02, 0xb8c0c8, 0.55, 0, 0); }
          G.fx.iceBurst(end, 8, 3, 0.8);
        }
        break;
      }
      case 'y_crown': {
        G.fx.flash(m, 0xc09a40, 12, 0.06, 6);
        addP(m, f.x, f.y + 0.3, f.z, 0.5, 0.03, 0.01, d.hi, 0.7, -0.2, 1);
        break;
      }
      case 'y_tide': {
        for (let i = 0; i < 6; i++) dropP(m, f.x * 6 + rnd(-1.5, 1.5), f.y * 6 + rnd(-0.5, 1.5), f.z * 6 + rnd(-1.5, 1.5), rnd(0.25, 0.45), 0.012, 0x7a949a, 9.8, 0.5, 0.03);
        if (tideLock) {
          // 蒼海: a swirl of water at the muzzle, every pellet drawn into one column on the mark
          proc(id, m);
          const L = m.distanceTo(end), n = Math.min(20, Math.ceil(L / 0.8));
          for (let i = 0; i < n; i++) { const k = i / n, q = m.clone().lerp(end, k), sp = (1 - k) * 1.2, a = k * 12; dropP(q.clone().add(V(Math.cos(a) * sp * 0.4, Math.sin(a) * sp * 0.4, 0)), -Math.cos(a) * sp, -Math.sin(a) * sp, rnd(-0.5, 0.5), 0.35, 0.014, 0x7a949a, 2, 1, 0.04); }
          G.fx.tracer(m, end, 0x7a949a, 0.06, 0.16);
          ringFx({ pos: end.clone(), r0: 0.1, r1: 1.2, dur: 0.5, col: 0x4a6a72, a: 0.9, w: 0.04 });
          for (let i = 0; i < 10; i++) dropP(end, rnd(-2, 2), rnd(1, 4), rnd(-2, 2), rnd(0.4, 0.7), 0.016, 0x8aa4aa, 9.8, 0.3, 0.03);
        }
        break;
      }
      case 'y_storm': {
        if (G.fx.arcBolt) G.fx.arcBolt(m, m.clone().lerp(end, Math.min(1, 6 / Math.max(1, m.distanceTo(end)))), { col: 0xb8c0cc, w: 0.03, life: 0.09, rough: 0.18, branches: 1, k: 0.8 });
        G.fx.flash(m, 0xb8c0cc, 14, 0.06, 6);
        break;
      }
    }
  };
  // a round that struck a foe (traceShot): 虚喰らい's pull, 王権's crown, 天雷's bolt
  MS.hit = function (w, e, hp, info, s) {
    if (!w || !w.def || !e) return;
    const id = w.def.id, d = D[id]; if (!d) return;
    if (id === 'y_maw' && !G.combat.unmoved(e)) {
      const es = wS(e), now = performance.now();
      if (now - (es.maw || 0) > 200) {
        es.maw = now; proc(id, hp);
        // a dark drag from the foe towards you, a dull red mark closing round it
        const to = P().chestPos().sub(hp), L = Math.min(4, to.length()); to.normalize();
        for (let i = 0; i < 7; i++) { const q = hp.clone().addScaledVector(to, L * i / 7); normP(q, to.x * 3, to.y * 3 + 0.2, to.z * 3, 0.5, 0.15, 0.4, 0x0e0c0c, 0.5, 0, 2); }
        ringFx({ follow: () => e.centerPos().add(V(0, -(e.height || 1.6) * 0.4, 0)), r0: 1.8, r1: 0.6, dur: 0.6, col: 0x7a2414, a: 1, w: 0.05, ticks: 8, spin: -2 });
        G.fx.flash(hp, 0x6a1e14, 18, 0.1, 5);
      }
    }
    if (id === 'y_crown' && crowned(e) && !wS(e).crowned) crownOn(e);
    if (id === 'y_storm' && info && info.head) {
      // 天雷: the sky splits - a white flash over the screen, thunder rolling after the strike, arcs crawling on the body
      proc(id, hp); flash(0.28, 0.2); vig(0xb8c0cc, 0.3, 0.5);
      if (G.sfx.thunder) G.sfx.thunder(0.12);
      for (let i = 0; i < 3; i++) after(60 + i * 140, () => { if (e.model && G.fx.arcsOn) G.fx.arcsOn(e.centerPos(), (e.radius || 0.5) * 1.2, e.height || 1.6, 2, 0xc8d0dc); });
      shake(0.25);
    }
  };
  // 王権: a circlet of old gold over the crowned head, as long as it holds (weapons.js W.crown: CROWN_T s; put on again, it is there again)
  const crowned = (e) => !!e._crown && (e._crownT || 0) > G.game.time;
  function crownOn(e) {
    wS(e).crowned = true; proc('y_crown', e.centerPos(), { crown: 1 });
    const h = () => headOf(e).add(V(0, 0.32, 0));
    ringFx({ follow: h, r0: 0.26, r1: 0.26, dur: Infinity, col: 0xc09a40, a: 1, w: 0.08, ticks: 8, spin: 1.1, fade: 'none', life: () => e.alive && !e.removed && crowned(e) && G.enemies.list.includes(e) });
    ringFx({ follow: h, r0: 0.9, r1: 0.26, dur: 0.4, col: 0xdcbc6a, a: 1, w: 0.05 });
    for (let i = 0; i < 8; i++) addP(headOf(e), rnd(-1, 1), rnd(0.5, 1.5), rnd(-1, 1), 0.8, 0.04, 0.01, 0xdcbc6a, 0.7, 0.5, 1.5);
  }
  // 終末: the black hole's pull made plain - dust swept round into it, a slow rumble, the last blast shaking the ground
  MS.proc = function (kind, at, dir) {
    // (八艘: a round leaping on from the foe it struck - gilt sparks thrown the way it goes, a thin ring where it left)
    if (kind === 'hop' && at && dir) { proc('y_hasso', at); ringFx({ pos: at.clone(), r0: 0.15, r1: 0.9, dur: 0.28, col: 0xd8bc78, a: 0.7, w: 0.04 }); for (let i = 0; i < 6; i++) addP(at, dir.x * 9 + rnd(-1.5, 1.5), dir.y * 9 + rnd(-0.5, 1.8), dir.z * 9 + rnd(-1.5, 1.5), rnd(0.2, 0.4), 0.03, 0.006, 0xd8bc78, 0.9, 2, 1.5); return; }
    if (kind !== 'ruin' || !at) return;
    proc('y_ruin', at);
    ringFx({ pos: at.clone(), r0: 4.6, r1: 0.4, dur: 3, col: 0x9a3a14, a: 0.85, w: 0.03, ticks: 12, spin: 2.4, fade: 'in' });
    let n = 0;
    const swirl = () => { if (++n > 14) return; for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, r = rnd(2, 4.5); const q = at.clone().add(V(Math.cos(a) * r, rnd(0.2, 1.6), Math.sin(a) * r)); normP(q, -Math.cos(a) * r * 0.9 - Math.sin(a) * 2.5, rnd(0.5, 1.2), -Math.sin(a) * r * 0.9 + Math.cos(a) * 2.5, 0.9, 0.25, 0.7, 0x161210, 0.45, 0, 1.2); } addP(at.clone().add(V(0, 0.6, 0)), rnd(-0.5, 0.5), rnd(0.5, 1.5), rnd(-0.5, 0.5), 0.8, 0.05, 0.01, 0xb0481a, 0.8, -0.2, 1); after(200, swirl); };
    swirl();
    after(3000, () => { shake(0.55); vig(0x9a3a14, 0.35, 0.6); snd('proc', at, { id: 'y_ruin', end: 1 }); for (let i = 0; i < 16; i++) addP(at.clone().add(V(0, 1, 0)), rnd(-5, 5), rnd(2, 6), rnd(-5, 5), rnd(0.6, 1.2), 0.05, 0.01, 0xb0481a, 0.9, 6, 0.6); });
  };

  // ---------------------------------------------------------------- the bees (蜂群): they cling to their foe; a hop leaves a zigzag
  const beeSeen = new Map();
  function tickBees(dt) {
    const bees = G.weapons && G.weapons.bees; if (!bees) return;
    for (const b of bees) {
      const s = beeSeen.get(b);
      if (!s) { beeSeen.set(b, { e: b.e, p: b.pos.clone() }); continue; }
      if (s.e !== b.e) {
        // a hop: amber zigzag from the old foe to the new one, a small swarm round it, a buzz
        bump(ST.procs, 'y_hive'); snd('proc', b.pos, { id: 'y_hive' });
        const a = s.p, c = b.pos, n = 5; let prev = a.clone();
        for (let i = 1; i <= n; i++) { const q = a.clone().lerp(c, i / n); if (i < n) q.add(V(rnd(-0.4, 0.4), rnd(-0.3, 0.3), rnd(-0.4, 0.4))); G.fx.tracer(prev, q, 0xc08a28, 0.02, 0.22, true); prev = q; }
        for (let i = 0; i < 8; i++) addP(c, rnd(-1.5, 1.5), rnd(-0.5, 1.5), rnd(-1.5, 1.5), rnd(0.5, 0.9), 0.025, 0.012, 0xc08a28, 0.9, 0, 3);
        s.e = b.e;
      }
      s.p.copy(b.pos);
      if (b.e && b.e.alive && Math.random() < dt * 6) { const c = b.pos; addP(V(c.x + rnd(-0.35, 0.35), c.y + rnd(-0.3, 0.4), c.z + rnd(-0.35, 0.35)), rnd(-0.6, 0.6), rnd(-0.4, 0.4), rnd(-0.6, 0.6), rnd(0.3, 0.5), 0.02, 0.016, 0xc08a28, 0.85, 0, 2); }
    }
    if (beeSeen.size > 40) for (const k of beeSeen.keys()) if (!bees.includes(k)) beeSeen.delete(k);
  }
  // a crown spread by a kill (a foe crowned by any means): the circlets come with it
  function tickCrowns() {
    for (const e of G.enemies.list) if (e._crown && e.alive) { if (!crowned(e)) wS(e).crowned = false; else if (!wS(e).crowned) crownOn(e); }
  }

  // ---------------------------------------------------------------- killed: each one's way of dying
  const kills = [];
  const COAT = {};
  function coatMat(kind) {
    if (!COAT[kind]) {
      COAT[kind] = kind === 'gilt' ? new THREE.MeshStandardMaterial({ color: 0xa8802e, metalness: 1, roughness: 0.34, transparent: true, opacity: 0 })
        : kind === 'frost' ? new THREE.MeshStandardMaterial({ color: 0xc4ccd4, metalness: 0.1, roughness: 0.3, transparent: true, opacity: 0 })
          : kind === 'char' ? new THREE.MeshStandardMaterial({ color: 0x141010, metalness: 0, roughness: 1, transparent: true, opacity: 0 })
            : new THREE.MeshBasicMaterial({ color: 0xa8a49a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    }
    return COAT[kind];
  }
  function coat(e, kind) {
    const m = e.model; if (!m || !m.group) return null;
    const mat = coatMat(kind).clone(), list = [];
    m.group.traverse((o) => { if (!o.isMesh || !o.geometry || o.userData.rime || o.userData.tgtHull || o.userData.myth || (o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) return; list.push(o); });
    const out = list.slice(0, 60).map((o) => { const h = new THREE.Mesh(o.geometry, mat); h.userData.myth = true; h.raycast = () => {}; h.scale.setScalar(1.025); h.castShadow = false; o.add(h); return h; });
    return { mat, out };
  }
  // an afterimage: the body's shape, pale, left standing and rising as it falls
  function ghost(e) {
    const m = e.model; if (!m || !m.group) return null;
    m.group.updateMatrixWorld(true);
    const mat = coatMat('ghost').clone(), g = new THREE.Group(), list = [];
    m.group.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.myth && !(o.material && o.material.transparent)) list.push(o); });
    for (const o of list.slice(0, 60)) { const h = new THREE.Mesh(o.geometry, mat); h.matrixAutoUpdate = false; h.matrix.copy(o.matrixWorld); h.raycast = () => {}; g.add(h); }
    G.scene.add(g);
    return { g, mat };
  }
  MS.kill = function (e, info) {
    if (!e) return;
    if (e._crown) { snd('proc', e.centerPos(), { id: 'y_crown', spread: 1 }); bump(ST.procs, 'y_crown'); ringFx({ pos: e.pos.clone(), r0: 0.4, r1: 10, dur: 0.9, col: 0xc09a40, a: 0.7, w: 0.03, ticks: 24 }); }
    let id = null;
    const w = info && info.weapon;
    if (w && w.def && isMyth(w.def.id)) id = w.def.id;
    else if (info && info.src === 'melee') { const p = P(); if (p && p.meleeMode && p.melee && p.melee.def && isMyth(p.melee.def.id)) id = p.melee.def.id; }
    if (!id) return;
    bump(ST.kills, id);
    const d = D[id], c = e.centerPos(), k = { e, id, kind: d.kill, t: 0, x0: e.model && e.model.inner ? e.model.inner.rotation.x : 0, sign: e.yaw > 0 ? 1 : -1, pose: !e.boss && !e.custom && !!(e.model && e.model.inner) };
    if (id === 'm_devour') lastSoul = c.clone();
    snd('kill', c, { id });
    if (d.kill === 'gilt' || d.kill === 'cut' || d.kill === 'after' || d.kill === 'kneel' || d.kill === 'sink') e._fall = null; // (these lay it down their own way, tickKills)
    switch (d.kill) {
      case 'gilt': k.coat = coat(e, 'gilt'); k.dur = 3.2; k.hold = 0.4; for (let i = 0; i < 10; i++) addP(c, rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1), rnd(0.6, 1.2), 0.04, 0.01, 0xc89a3a, 0.8, 2, 1); G.fx.flash(c, 0xb8862a, 20, 0.2, 6); break;
      case 'after': k.ghost = ghost(e); k.dur = 1.6; for (let i = 0; i < 6; i++) normP(c, rnd(-0.5, 0.5), rnd(0.3, 1), rnd(-0.5, 0.5), 1.4, 0.3, 0.9, 0xb8b4aa, 0.25, -0.2, 1); break;
      case 'implode': {
        k.dur = 0.8;
        for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, r = rnd(1, 1.8), q = c.clone().add(V(Math.cos(a) * r, rnd(-0.6, 0.8), Math.sin(a) * r)); normP(q, -Math.cos(a) * r * 3, rnd(-0.3, 0.3), -Math.sin(a) * r * 3, 0.35, 0.5, 0.1, 0x0a0808, 0.6, 0, 1); }
        after(320, () => { normP(c, 0, 0.5, 0, 1.2, 0.3, 1.4, 0x0c0a0a, 0.55, -0.2, 1); for (let i = 0; i < 6; i++) addP(c, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), 0.6, 0.03, 0.01, 0x8a2a18, 0.9, 2, 1); G.fx.flash(c, 0x6a1e14, 25, 0.12, 6); });
        break;
      }
      case 'scatter': k.dur = 0.6; for (let i = 0; i < 16; i++) addP(c, rnd(-3, 3), rnd(-1, 3), rnd(-3, 3), rnd(0.6, 1.1), 0.03, 0.015, 0xc08a28, 0.9, 0, 1.2); break;
      case 'ashen': k.coat = coat(e, 'char'); k.dur = 2.6; for (let i = 0; i < 12; i++) normP(c, rnd(-0.6, 0.6), rnd(0.6, 1.6), rnd(-0.6, 0.6), rnd(1.4, 2.2), 0.15, 0.5, 0x2a2624, 0.45, -0.2, 0.6); for (let i = 0; i < 8; i++) addP(c, rnd(-1, 1), rnd(0.5, 2), rnd(-1, 1), rnd(0.8, 1.4), 0.03, 0.006, 0xb0481a, 0.9, -0.3, 0.6); break;
      case 'shred': k.dur = 0.5; G.fx.sparks(c, null, 14, 0xd0a060, 7); for (let i = 0; i < 6; i++) dropP(c, rnd(-3, 3), rnd(1, 4), rnd(-3, 3), rnd(0.5, 0.9), 0.012, 0xc89a50, 9.8, 0.3, 0.025); for (let i = 0; i < 4; i++) after(i * 50, () => G.fx.flash(c.clone().add(V(rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3))), 0xc0662a, 12, 0.05, 4)); break;
      case 'frost': k.coat = coat(e, 'frost'); k.dur = 0.7; k.shatter = true; for (let i = 0; i < 6; i++) normP(c, rnd(-0.4, 0.4), rnd(-0.2, 0.2), rnd(-0.4, 0.4), 1.2, 0.2, 0.7, 0xb0b8c0, 0.35, 0.2, 1); break;
      case 'kneel': k.dur = 1.3; ringFx({ pos: e.pos.clone(), r0: 0.3, r1: 3.5, dur: 1.0, col: 0xc09a40, a: 0.8, w: 0.03, ticks: 12 }); after(150, () => ringFx({ pos: e.pos.clone(), r0: 0.2, r1: 2.2, dur: 0.9, col: 0x7a1a1a, a: 0.6, w: 0.025 })); break;
      case 'splash': k.dur = 0.5; for (let i = 0; i < 18; i++) dropP(c, rnd(-3, 3), rnd(1, 5), rnd(-3, 3), rnd(0.4, 0.8), 0.018, 0x7a949a, 9.8, 0.3, 0.035); ringFx({ pos: e.pos.clone(), r0: 0.3, r1: 2.4, dur: 0.8, col: 0x4a6a72, a: 0.9, w: 0.04 }); G.fx.decal(e.pos.clone().add(V(0, 0.02, 0)), V(0, 1, 0), 'splat', 1.4, true, 0x1c2a30); break;
      case 'char': k.coat = coat(e, 'char'); k.dur = 2.4; G.fx.smoke(c, 6, 0.6, 0x1a1816, 0.8, 1.6); for (let i = 0; i < 3; i++) after(i * 220, () => { if (G.fx.arcsOn) G.fx.arcsOn(e.centerPos(), (e.radius || 0.5), (e.height || 1.6) * 0.8, 2, 0xc8d0dc); }); break;
      case 'soul': {
        k.dur = 1.2;
        const to = P().chestPos();
        for (let i = 0; i < 10; i++) { const q = c.clone().add(V(rnd(-0.4, 0.4), rnd(-0.3, 0.6), rnd(-0.4, 0.4))), v = to.clone().sub(q); normP(q, v.x * 0.9, v.y * 0.9 + 0.6, v.z * 0.9, rnd(0.8, 1.2), 0.2, 0.5, 0x2a2a2e, 0.5, 0.4, 0.6); }
        // (the pale of it, drawn out of the body and into the blade)
        for (let i = 0; i < 9; i++) { const q = c.clone().add(V(rnd(-0.3, 0.3), rnd(-0.2, 0.5), rnd(-0.3, 0.3))), v = to.clone().sub(q); addP(q, v.x * 1.1, v.y * 1.1 + 0.4, v.z * 1.1, rnd(0.7, 0.95), 0.07, 0.02, 0x9a9ca2, 0.75, 0.3, 0.4); }
        G.fx.flash(c, 0x5a5c60, 14, 0.15, 5);
        after(700, () => { if (heldId() === 'm_devour') { vBurst('blade', 'm_devour'); vig(0x5a5c60, 0.3, 0.5); } });
        break;
      }
      case 'cut': {
        k.dur = 1.1; k.hold = 0.45;
        const f = P().forward(); f.y = 0; f.normalize(); const rt = V(-f.z, 0, f.x), tilt = rnd(-0.35, 0.35), r = (e.radius || 0.5) + 0.5;
        const a = c.clone().addScaledVector(rt, -r).add(V(0, tilt, 0)), b = c.clone().addScaledVector(rt, r).add(V(0, -tilt, 0));
        G.fx.tracer(a, b, 0xe4e6e8, 0.02, 0.45, true);
        after(450, () => { G.fx.tracer(a, b, 0xc8ccd0, 0.05, 0.2, true); G.fx.blood(c, null, e.bloodColor || 0x5a0a0a, 12); snd('kill', c, { id, late: 1 }); });
        break;
      }
      case 'sink': {
        k.dur = Infinity; k.sinkD = (e.height || 1.6) * 0.32;
        G.fx.decal(e.pos.clone().add(V(0, 0.02, 0)), V(0, 1, 0), 'splat', 1.6, true, 0x0c080e);
        for (let i = 0; i < 10; i++) normP(e.pos.clone().add(V(rnd(-0.6, 0.6), 0.1, rnd(-0.6, 0.6))), 0, rnd(-0.1, 0.2), 0, 1.6, 0.4, 0.9, 0x0a080c, 0.5, 0, 1);
        break;
      }
    }
    kills.push(k);
    // (a body sunk by the abyss spear stays sunk as long as it lies there; the rest are over in a few seconds)
    if (kills.length > 48) { const j = kills.findIndex((x) => x.kind !== 'sink'); endKill(kills.splice(j >= 0 ? j : 0, 1)[0]); }
  };
  let lastSoul = null;
  function endKill(k) {
    if (k.coat) { for (const h of k.coat.out) if (h.parent) h.parent.remove(h); k.coat.mat.dispose(); k.coat = null; }
    if (k.ghost) { G.scene.remove(k.ghost.g); k.ghost.mat.dispose(); k.ghost = null; }
    k.done = true;
  }
  function tickKills(dt) {
    for (let i = kills.length - 1; i >= 0; i--) {
      const k = kills[i], e = k.e; k.t += dt;
      const inner = e.model && e.model.inner, gone = !e.model || e.removed || !G.enemies.list.includes(e);
      if (gone && k.kind !== 'after') { endKill(k); kills.splice(i, 1); continue; }
      const t = k.t;
      // the coats: in at once, held, faded
      if (k.coat) { const op = k.kind === 'frost' ? Math.min(0.9, t * 6) : t < 0.25 ? t / 0.25 : 1 - sm((t - (k.dur - 1.4)) / 1.4); k.coat.mat.opacity = clamp(op, 0, 1) * (k.kind === 'gilt' ? 0.92 : 0.8); }
      if (k.ghost) { k.ghost.g.position.y = t * 0.9; k.ghost.mat.opacity = 0.32 * (1 - sm(t / k.dur)); }
      if (k.shatter && t >= 0.55) { k.shatter = false; if (G.fx.iceBurst) G.fx.iceBurst(e.centerPos(), 16, 4, 1.2); snd('kill', e.centerPos(), { id: k.id, late: 1 }); if (k.coat) { endKill(k); } }
      // the pose over the usual fall (enemies.js updateDeath), ending where that ends
      if (k.pose && inner && e.dying) {
        const R = e.radius || 0.5, sg = k.sign;
        if (k.kind === 'gilt' || k.kind === 'cut') {
          // upright for a moment (a statue; a body not yet aware it is cut), then down hard
          const te = Math.max(0, t - k.hold), kk = Math.min(1, te / 0.4), q = kk * kk;
          if (kk < 1) { inner.rotation.z = q * 1.45 * sg; inner.position.y = -q * R * 0.4; }
          if (kk >= 1 && !k.thud) { k.thud = true; shake(0.12); G.fx.dust(e.pos.clone(), V(0, 1, 0), k.kind === 'gilt' ? 0x8a7040 : 0x6a6458, 8); if (k.kind === 'gilt') for (let j = 0; j < 8; j++) addP(e.pos.clone().add(V(0, 0.3, 0)), rnd(-1.5, 1.5), rnd(0.5, 2), rnd(-1.5, 1.5), 0.9, 0.04, 0.01, 0xc89a3a, 0.8, 3, 1); }
        } else if (k.kind === 'after') {
          const kk = sm(Math.min(1, t / 1.3)); inner.rotation.z = kk * 1.45 * sg; inner.position.y = -kk * R * 0.4;
        } else if (k.kind === 'kneel') {
          if (t < 0.7) { const q = sm(t / 0.35); inner.rotation.z = 0; inner.rotation.x = k.x0 + 0.32 * q; inner.position.y = -R * 0.5 * q; }
          else if (t < 1.15) { const q = sm((t - 0.7) / 0.45); inner.rotation.z = q * 1.45 * sg; inner.rotation.x = k.x0 + 0.32 * (1 - q); inner.position.y = -R * (0.5 - 0.1 * q); }
          else if (!k.knelt) { k.knelt = true; inner.rotation.x = k.x0; }
        } else if (k.kind === 'sink') {
          inner.position.y -= k.sinkD * sm(t / 1.6);
          if (t < 1.6 && Math.random() < dt * 8) normP(e.pos.clone().add(V(rnd(-0.5, 0.5), 0.05, rnd(-0.5, 0.5))), 0, -0.2, 0, 1, 0.3, 0.6, 0x0a080c, 0.45, 0, 1);
        }
      }
      if (t >= k.dur) { endKill(k); kills.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- in the hands: the draw and the inspect
  // keys: [time (s), dx, dy, dz, rx, ry, rz]: offsets laid over the hands' pose, smooth between keys, ending at zero
  const POSE = {
    roll: [[0, 0, 0, 0, 0, 0, 0], [0.22, -0.03, 0.02, 0, 0.1, 0.25, -1.15], [0.55, -0.03, 0.02, 0, 0.1, 0.3, -1.25], [0.78, 0, 0, 0, -0.05, 0, 0.15], [0.95, 0, 0, 0, 0, 0, 0]],
    listen: [[0, 0, 0, 0, 0, 0, 0], [0.25, -0.06, 0.07, 0.04, 0.35, -0.45, 0.55], [0.7, -0.065, 0.075, 0.045, 0.38, -0.5, 0.6], [1.0, 0, 0, 0, 0, 0, 0]],
    pump: [[0, 0, 0, 0, 0, 0, 0], [0.12, 0, -0.03, 0.05, 0.22, 0, 0.05], [0.28, 0, 0.005, -0.01, -0.04, 0, 0], [0.42, 0, -0.035, 0.06, 0.26, 0, -0.06], [0.6, 0, 0.005, -0.01, -0.05, 0, 0], [0.8, 0, 0, 0, 0, 0, 0]],
    jitter: [[0, 0, 0, 0, 0, 0, 0], [0.4, 0, 0.01, 0, 0.05, 0, 0], [0.55, 0.05, 0.02, -0.02, 0.1, 0.65, -0.35], [0.75, 0.05, 0.02, -0.02, 0.1, 0.7, -0.38], [0.95, 0, 0, 0, 0, 0, 0]],
    heave: [[0, 0, 0, 0, 0, 0, 0], [0.25, 0.02, -0.09, 0.05, -0.32, 0.1, 0.1], [0.5, 0, 0.045, -0.02, 0.14, 0, -0.04], [0.68, 0, -0.015, 0.01, -0.03, 0, 0], [0.9, 0, 0, 0, 0, 0, 0]],
    feed: [[0, 0, 0, 0, 0, 0, 0], [0.35, 0.03, 0.02, 0, 0.05, -0.2, 0.95], [0.75, 0.03, 0.025, 0, 0.05, -0.22, 1.0], [1.05, 0, 0, 0, 0, 0, 0]],
    flat: [[0, 0, 0, 0, 0, 0, 0], [0.3, -0.04, 0.04, -0.02, 0.05, 0.1, -1.5], [0.8, -0.04, 0.045, -0.02, 0.06, 0.12, -1.55], [1.05, 0, 0, 0, 0, 0, 0]],
    offer: [[0, 0, 0, 0, 0, 0, 0], [0.3, -0.04, 0.11, -0.04, 0.95, 0, 0], [0.75, -0.04, 0.115, -0.045, 1.0, 0, 0], [1.05, 0, 0, 0, 0, 0, 0]],
    wave: [[0, 0, 0, 0, 0, 0, 0], [0.18, 0.025, 0.01, 0, 0, 0.12, 0.3], [0.38, -0.025, -0.005, 0, 0, -0.12, -0.3], [0.58, 0.015, 0.005, 0, 0, 0.06, 0.16], [0.76, -0.008, 0, 0, 0, -0.03, -0.08], [0.92, 0, 0, 0, 0, 0, 0]],
    sight: [[0, 0, 0, 0, 0, 0, 0], [0.3, -0.12, 0.08, 0.03, 0.02, 0.12, 0], [0.75, -0.125, 0.082, 0.03, 0.02, 0.13, 0], [1.0, 0, 0, 0, 0, 0, 0]],
    // melee: the weapon group's turn (rx ry rz) over the hand's place (dx dy dz)
    reap: [[0, 0, 0, 0, 0, 0, 0], [0.3, -0.05, 0.13, 0.02, 0.5, 0, 1.6], [0.6, -0.04, 0.12, 0.02, 0.4, 0, 4.4], [0.95, 0, 0, 0, 0, 0, 6.2832], [1.0, 0, 0, 0, 0, 0, 6.2832]],
    clench: [[0, 0, 0, 0, 0, 0, 0], [0.25, -0.06, 0.05, -0.03, 0.2, 0, 0.45], [0.4, -0.06, 0.04, -0.07, 0.25, 0, 0.5], [0.55, -0.06, 0.05, -0.03, 0.2, 0, 0.45], [0.85, 0, 0, 0, 0, 0, 0]],
    sheath: [[0, 0, 0, 0, 0, 0, 0], [0.3, -0.03, 0.06, -0.02, -0.25, 0, 1.4], [0.75, -0.03, 0.065, -0.02, -0.28, 0, 1.45], [0.92, -0.1, -0.13, 0.04, 0.5, 0, 0.2], [1.12, 0, 0, 0, 0, 0, 0]],
    plant: [[0, 0, 0, 0, 0, 0, 0], [0.18, 0, -0.2, -0.05, 0.6, 0, 0], [0.55, 0, -0.205, -0.05, 0.62, 0, 0], [0.85, 0, 0.04, 0, -0.1, 0, 0], [1.05, 0, 0, 0, 0, 0, 0]],
  };
  // the inspect: the arm turned over to show its side, held, then its own motion
  const TURN_G = [[0, 0, 0, 0, 0, 0, 0], [0.5, -0.07, 0.035, 0.02, 0.15, 0.85, -0.35], [1.3, -0.075, 0.04, 0.02, 0.17, 0.9, -0.4], [1.7, 0, 0, 0, 0, 0, 0]];
  const TURN_M = [[0, 0, 0, 0, 0, 0, 0], [0.5, -0.05, 0.06, -0.02, 0.3, 0.7, 0.2], [1.3, -0.05, 0.065, -0.02, 0.32, 0.75, 0.22], [1.7, 0, 0, 0, 0, 0, 0]];
  function inspectKeys(id) {
    const own = POSE[D[id].draw], turn = G.MELEE_BY_ID[id] ? TURN_M : TURN_G, T = turn[turn.length - 1][0];
    return turn.slice(0, -1).concat(own.map((k) => [k[0] * 1.25 + T].concat(k.slice(1))));
  }
  const _o = [0, 0, 0, 0, 0, 0];
  function sample(keys, t) {
    for (let j = 0; j < 6; j++) _o[j] = 0;
    if (t <= 0 || !keys) return _o;
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (t <= b[0]) { const k = sm((t - a[0]) / Math.max(1e-4, b[0] - a[0])); for (let j = 0; j < 6; j++) _o[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * k; return _o; }
    }
    const L = keys[keys.length - 1]; for (let j = 0; j < 6; j++) _o[j] = L[j + 1]; return _o;
  }
  let pose = null, lastModel = null, lastMM = null, idleT = 0, idleDone = false;
  function startPose(id, kind, delay) {
    const keys = kind === 'insp' ? inspectKeys(id) : POSE[D[id].draw];
    const p = P();
    pose = { id, kind, keys, t: -(delay || 0), end: keys[keys.length - 1][0], w: 1, cut: false, shotT: p.lastShotT, melee: !!p.meleeMode };
    bump(kind === 'insp' ? ST.inspects : ST.draws, id);
    snd(kind === 'insp' ? 'inspect' : 'draw', null, { id });
  }
  MS.inspect = function () { const id = heldId(); if (!id) return false; startPose(id, 'insp', 0); return true; };
  MS.poseNow = () => (pose ? { id: pose.id, kind: pose.kind, t: pose.t, w: pose.w } : null);
  MS.heldMyth = () => heldId() || null;
  // put down (gunlook.js: what cuts a look at any other weapon short cuts this one)
  MS.poseCut = () => { if (pose && pose.kind === 'insp') pose.cut = true; };
  // about to be looked at by itself (tickIdle): idle hands do nothing else over the last few seconds before it
  MS.idleDue = () => !!heldId() && !idleDone && idleT > 4;
  // (cut short by anything the hands are wanted for: a shot, a swing, aiming, a reload, a sprint)
  function poseBusy() {
    const p = P(), Wp = G.weapons;
    if (p.lastShotT !== pose.shotT || p.sprinting || (Wp.adsT || 0) > 0.05) return true;
    if (pose.melee) return !p.meleeMode || (Wp.ms && Wp.ms.ph !== 'idle');
    return p.meleeMode || !!(p.weapon && p.weapon.reloading) || (Wp.switchT || 0) > 0.001 && pose.t > 0;
  }
  function poseStep(dt) {
    if (!pose) return null;
    pose.t += dt;
    if (!pose.cut && poseBusy()) pose.cut = true;
    if (pose.cut) pose.w -= dt / 0.12;
    if (pose.w <= 0 || pose.t > pose.end + 0.05) { pose = null; return null; }
    return sample(pose.keys, pose.t);
  }
  // after W.animate set the gun's place for this frame
  MS.vmPose = function (g, model, dt) {
    if (model !== lastModel) {
      lastModel = model; idleT = 0; idleDone = false;
      const id = heldId();
      // (only a real switch: an arm rebuilt in place - a part fitted, a save loaded - is not drawn again)
      if (id && !P().meleeMode && (G.weapons.switchT || 0) > 0) startPose(id, 'draw', G.weapons.switchT); else if (pose && !pose.melee) pose = null;
    }
    if (!pose || pose.melee) return;
    const o = poseStep(dt); if (!o) return;
    const w = Math.max(0, pose.w);
    g.position.x += o[0] * w; g.position.y += o[1] * w; g.position.z += o[2] * w;
    g.rotation.x += o[3] * w; g.rotation.y += o[4] * w; g.rotation.z += o[5] * w;
  };
  // 雷鳴の拳 in the hands: the lightning lines of the gauntlets flicker; aimed at a foe one blow short of the bolt (four brands, three for a
  // heavy blow being wound up) the fists tremble and the charge gathers into them, the heavy blow drawn further back; the blow that calls
  // the bolt down is driven on through
  const storm = { prime: 0, kick: 0, side: 1, t: 0, armed: false };
  function stormPose(mm, ms, dt) {
    const TF = G.Thunderfist, ln = G.weapons.stormLine; storm.t += dt;
    const n = TF ? TF.aimed() : 0, armed = n >= (ms.ph === 'hwind' ? 3 : 4);
    storm.armed = armed;
    storm.prime += ((armed ? 1 : n >= 3 ? 0.35 : 0) - storm.prime) * Math.min(1, dt * 10);
    const pr = storm.prime;
    if (ln) ln.emissiveIntensity = 0.6 + 0.5 * Math.abs(Math.sin(storm.t * 2.3 + Math.sin(storm.t * 7.1))) + (Math.random() < dt * 3 ? 1.6 : 0) + pr * (2 + Math.random() * 1.6) + storm.kick * 4;
    if (vm && pr > 0.3 && !(G.avatar && G.avatar.tpK > 0.3)) for (const k of ['fistR', 'fistL']) {
      if (Math.random() > dt * 45 * pr || !anchor(k, 0, _p)) continue;
      const off = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.05, 0.11)), q = _p.clone().add(off);
      vEmit(true, q, off.multiplyScalar(-1 / 0.13), 0.13, 0.0045, 0.0015, 0xdce8ff, 1, 0, 0);
    }
    if (pr > 0.05) { const j = 0.003 * pr; mm.r.position.x += rnd(-j, j); mm.r.position.y += rnd(-j, j); mm.l.position.x += rnd(-j, j); mm.l.position.y += rnd(-j, j); }
    if (ms.ph === 'hwind' && pr > 0.3) { const k = clamp(ms.t / Math.max(0.01, ms.dur), 0, 1) * pr; mm.r.position.z += 0.05 * k; mm.r.position.y -= 0.015 * k; mm.r.rotation.x += 0.15 * k; }
    if (storm.kick > 0) { const h = storm.side > 0 ? mm.r : mm.l, k = Math.sin(Math.min(1, storm.kick) * Math.PI * 0.5); h.position.z -= 0.07 * k; h.position.y += 0.015 * k; h.rotation.x -= 0.12 * k; storm.kick = Math.max(0, storm.kick - dt * 5); }
  }
  // the melee weapon in hand (melee.js animateMelee, before the wrists are aimed and the trail drawn)
  let mPrev = { ph: 'idle', hitDone: true, draw: null, coins: 0, devour: 0, spear: null };
  MS.meleePose = function (mm, ms, dt, striking) {
    MS._mm = mm;
    const p = P(), def = mm && mm.def, id = def && isMyth(def.id) ? def.id : null;
    if (mm !== lastMM) { lastMM = mm; idleT = 0; idleDone = false; if (pose && pose.melee) pose = null; mPrev.pending = !!id && !!ms.draw; }
    if (id) meleeEvents(id, mm, ms, striking);
    if (id === 'm_midas') stormPose(mm, ms, dt);
    if (mPrev.pending && !ms.draw) { mPrev.pending = false; if (id && ms.ph === 'idle') startPose(id, 'draw', 0); }
    mPrev.ph = ms.ph; mPrev.hitDone = ms.hitDone; mPrev.draw = ms.draw;
    if (!pose || !pose.melee) return;
    const o = poseStep(dt); if (!o) return;
    const w = Math.max(0, pose.w);
    mm.r.position.x += o[0] * w; mm.r.position.y += o[1] * w; mm.r.position.z += o[2] * w;
    if (def.model === 'fists') {
      mm.r.rotation.x += o[3] * w; mm.r.rotation.y += o[4] * w; mm.r.rotation.z += o[5] * w;
      mm.l.position.x -= o[0] * w; mm.l.position.y += o[1] * w; mm.l.position.z += o[2] * w;
      mm.l.rotation.x += o[3] * w; mm.l.rotation.y -= o[4] * w; mm.l.rotation.z -= o[5] * w;
    } else {
      mm.wg.rotation.x += o[3] * w; mm.wg.rotation.y += o[4] * w; mm.wg.rotation.z += o[5] * w;
      if (mm.hf) { mm.hf.rotation.x += o[3] * w; mm.hf.rotation.y += o[4] * w; mm.hf.rotation.z += o[5] * w; }
    }
  };
  // a swing's start, a blow landing, the trail, and each one's own effect (polled: melee.js is left as it is)
  const tipW = (mm) => { mm.group.updateMatrixWorld(true); const q = mm.wg.localToWorld(V(0, mm.tipY * 0.82, 0)); q.z *= 0.9; return G.camera.localToWorld(q); };
  let trailOn = false;
  function meleeEvents(id, mm, ms, striking) {
    const p = P(), W = G.weapons, d = D[id], GM = G.game;
    if (ms.ph !== mPrev.ph && (ms.ph === 'light' || ms.ph === 'hrec')) { bump(ST.swings, id); snd('swing', null, { id, heavy: ms.ph === 'hrec' ? 1 : 0 }); if (ms.ph === 'hrec' && mm.def.model !== 'fists') vBurst('blade', id); }
    const landed = ms.hitDone && !mPrev.hitDone && (ms.ph === 'light' || ms.ph === 'hrec');
    if (landed) {
      const heavy = ms.ph === 'hrec', f = p.forward(), at = G.camera.position.clone().addScaledVector(f, 1.4);
      if (id === 'm_midas') {
        for (let i = 0; i < (heavy ? 8 : 4); i++) addP(at, rnd(-1.5, 1.5), rnd(-0.5, 1.5), rnd(-1.5, 1.5), rnd(0.12, 0.25), 0.03, 0.006, 0xd8e6ff, 1, 0, 3);
        // 雷鳴の拳: the blow that calls the bolt down - the charge leaves the fist (the bolt itself: thunderfist.js)
        if (storm.armed) { bump(ST.procs, id); vBurst('fists', id); vig(0x5a7ad0, 0.4, 0.5); storm.kick = 1; storm.side = heavy ? 1 : ms.side; }
      }
      if (id === 'm_kusanagi' && heavy) {
        // 居合: a white line left hanging in the air; 0.6 s later every cut lands at once, the world loses its colour for a breath
        proc(id, at, { stage: 0 });
        const o = G.camera.position.clone(), wh = G.world.raycast(o, f, 20), L = wh ? wh.t : 20, a = o.clone().addScaledVector(f, 0.8), b = o.clone().addScaledVector(f, L);
        G.fx.tracer(a, b, 0xe8eaec, 0.012, 0.65, true);
        for (let i = 0; i < 12; i++) normP(a.clone().lerp(b, i / 12), 0, 0.1, 0, 0.9, 0.08, 0.3, 0xc8ccd0, 0.25, 0, 1);
        after(600, () => { desat(0.85, 0.45); flash(0.12, 0.15); G.fx.tracer(a, b, 0xffffff, 0.05, 0.12, true); snd('proc', null, { id, stage: 1 }); shake(0.2); });
      }
      if (heavy && d.held !== 'fistdust') shake(0.06);
    }
    // 喰魂: a soul taken - grey streams from the body into the blade, a pulse of life
    if ((W.devour || 0) !== mPrev.devour) {
      if ((W.devour || 0) > mPrev.devour && id === 'm_devour') {
        proc(id, lastSoul); vBurst('blade', id); vig(0x5a5c60, 0.4, 0.7);
        const from = lastSoul || G.camera.position.clone().addScaledVector(p.forward(), 2), to = tipW(mm);
        for (let i = 0; i < 16; i++) { const q = from.clone().add(V(rnd(-0.3, 0.3), rnd(-0.2, 0.5), rnd(-0.3, 0.3))), v = to.clone().sub(q); normP(q, v.x * 1.6, v.y * 1.6 + 0.4, v.z * 1.6, rnd(0.5, 0.7), 0.15, 0.05, 0x2a2a2e, 0.55, 0.6, 0.2); }
      }
      mPrev.devour = W.devour || 0;
    }
    // 深淵の槍: thrown (a dark wake to where it stuck, black grit sinking round it) and called back (chains)
    if (W.spear !== mPrev.spear) {
      if (id === 'm_abyss') {
        if (W.spear && W.spear.pos) {
          proc(id, W.spear.pos, { stage: 0 }); const a = G.camera.position.clone(), b = W.spear.pos.clone();
          for (let i = 0; i < 14; i++) normP(a.clone().lerp(b, i / 14), rnd(-0.2, 0.2), rnd(-0.4, 0), rnd(-0.2, 0.2), 0.8, 0.15, 0.5, 0x0c0a0e, 0.5, 0.3, 1);
          ringFx({ pos: b.clone().setY(G.world.floorBelow(b.x, b.y + 0.3, b.z) > -50 ? G.world.floorBelow(b.x, b.y + 0.3, b.z) : b.y), r0: 4.5, r1: 0.6, dur: 6, col: 0x4a3c50, a: 0.7, w: 0.02, ticks: 10, spin: -1.2, fade: 'in' });
          for (let i = 0; i < 14; i++) dropP(b.clone().add(V(rnd(-1.5, 1.5), rnd(0.5, 2.5), rnd(-1.5, 1.5))), 0, -1, 0, rnd(0.6, 1.0), 0.012, 0x1a141e, 4, 0.5, 0.02);
        } else if (mPrev.spear && mPrev.spear.pos) {
          proc(id, mPrev.spear.pos, { stage: 1 }); vBurst('blade', id); shake(0.25);
          const a = mPrev.spear.pos.clone(), b = G.camera.position.clone();
          for (let i = 0; i < 16; i++) normP(a.clone().lerp(b, i / 16), 0, 0, 0, 0.6, 0.2, 0.4, 0x0c0a0e, 0.55, 0, 1);
        }
      }
      mPrev.spear = W.spear;
    }
    // the trail of its own, laid with the usual one
    const fist = mm.def.model === 'fists';
    if (striking && !fist && d.tr) { trailOn = true; G.fx.bladeTrail('myth', tipW(mm), d.tr[0], d.tr[1] * (ms.ph === 'hrec' ? 1.3 : 1), d.tr[2], d.tr[3], 0); if (id === 'm_abyss' && Math.random() < 0.5) normP(tipW(mm), 0, -0.4, 0, 0.6, 0.06, 0.12, 0x0a080c, 0.6, 1, 1); }
    else if (trailOn) { trailOn = false; G.fx.bladeCut('myth'); }
    if (striking && fist && Math.random() < 0.6) { const q = G.camera.position.clone().addScaledVector(p.forward(), 0.9); addP(q, rnd(-0.4, 0.4), rnd(-0.2, 0.4), rnd(-0.4, 0.4), 0.4, 0.02, 0.006, 0xc89a3a, 0.8, 1, 1); }
  }
  // standing idle with it in hand (no shot, no swing, not moving) for 9 s: it is looked at once
  function tickIdle(dt) {
    const id = heldId(), p = P(), Wp = G.weapons;
    const busy = !id || (!p.meleeMode && G.DualView && G.DualView.on()) || p.speedH > 0.4 || (Wp.adsT || 0) > 0.05 || G.game.time - (p.lastShotT || 0) < 1 || (p.meleeMode && Wp.ms && Wp.ms.ph !== 'idle') || pose;
    if (busy) { if (!pose) idleT = 0; if (p.speedH > 0.4 || G.game.time - (p.lastShotT || 0) < 1) idleDone = false; return; }
    idleT += dt;
    if (idleT > 9 && !idleDone) { idleDone = true; MS.inspect(); }
  }

  // ---------------------------------------------------------------- co-op: a friend's mythic, as the other screens see it
  // (js/coop/core.js: a friend's shot is drawn with its own trail; js/coop/body.js: the arm in a friend's hand carries its motes)
  MS.remoteShot = function (gi, a, b) {
    if (!isMyth(gi) || !a || !b) return false;
    const d = D[gi]; ST.remote++;
    G.fx.tracer(a, b, d.hi, 0.035, 0.1);
    if (gi === 'y_echo') { const a2 = a.clone(), b2 = b.clone(); after(90, () => G.fx.tracer(a2, b2, 0xa8a49a, 0.02, 0.14)); }
    if (gi === 'y_storm' && G.fx.arcBolt) G.fx.arcBolt(a, a.clone().lerp(b, 0.15), { col: 0xb8c0cc, w: 0.03, life: 0.09, branches: 1, k: 0.7 });
    if (gi === 'y_maw' || gi === 'y_ruin') normP(a, 0, 0.3, 0, 0.8, 0.15, 0.5, 0x0e0c0c, 0.45, -0.2, 1);
    for (let i = 0; i < 2; i++) addP(a, rnd(-0.5, 0.5), rnd(0, 0.6), rnd(-0.5, 0.5), 0.4, 0.03, 0.01, d.hi, 0.7, 0, 2);
    return true;
  };
  const remoteHeld = [];
  MS.dressHeld = function (g, def) {
    if (!g || !def || !isMyth(def.id)) return;
    for (let i = remoteHeld.length - 1; i >= 0; i--) if (!remoteHeld[i].g.parent) remoteHeld.splice(i, 1);
    remoteHeld.push({ g, id: def.id });
  };
  function tickRemote(dt) {
    for (let i = remoteHeld.length - 1; i >= 0; i--) {
      const r = remoteHeld[i];
      if (!r.g.parent) { remoteHeld.splice(i, 1); continue; }
      let vis = true; for (let o = r.g; o; o = o.parent) if (!o.visible) { vis = false; break; }
      if (!vis || Math.random() > dt * 5) continue;
      const q = r.g.getWorldPosition(V()), d = D[r.id];
      if (d.held === 'drip' || d.held === 'mist' || d.held === 'fall' || d.held === 'ash' || d.held === 'frost' || d.held === 'blademist') normP(q, rnd(-0.1, 0.1), d.held === 'fall' || d.held === 'drip' || d.held === 'frost' ? -0.25 : 0.25, rnd(-0.1, 0.1), 1, 0.06, 0.2, d.held === 'ash' || d.held === 'frost' || d.held === 'blademist' ? 0xa8a49a : 0x0e0c0e, 0.35, 0, 0.5);
      else addP(q.add(V(rnd(-0.15, 0.15), rnd(-0.1, 0.1), rnd(-0.15, 0.15))), rnd(-0.1, 0.1), d.held === 'ember' || d.held === 'heat' ? 0.3 : -0.1, rnd(-0.1, 0.1), 0.9, 0.03, 0.01, d.hi, 0.7, 0, 0.5);
    }
  }
  // a friend's swing (melee.js W.remoteSwingTrail): the mythic's own trail over it
  function wrapRemoteSwing() {
    const W = G.weapons; if (!W || !W.remoteSwingTrail || W.remoteSwingTrail._myth) return;
    const f0 = W.remoteSwingTrail;
    W.remoteSwingTrail = function (pos, yaw, id) {
      const r = f0.apply(this, arguments);
      const d = D[id];
      if (d && d.tr && pos) { const fx = -Math.sin(yaw), fz = -Math.cos(yaw), path = []; for (let i = 0; i <= 10; i++) { const a = 0.95 - i * 0.19; path.push(V(pos.x + (fx * Math.cos(a) - fz * Math.sin(a)) * 1.25, pos.y + 1.45 - i * 0.045, pos.z + (fz * Math.cos(a) + fx * Math.sin(a)) * 1.25)); } G.fx.bladeSweep(path, d.tr[0], d.tr[1] * 1.6, d.tr[2] * 1.3, d.tr[3], 0.14); ST.remote++; }
      return r;
    };
    W.remoteSwingTrail._myth = true;
  }
  // the bag's cards (invui.js UIV.kindCls): a frame of its own
  function wrapBag() {
    const U = G.InvUI; if (!U || !U.kindCls || U.kindCls._myth) return;
    const k0 = U.kindCls;
    U.kindCls = function (it) { const c = k0.apply(this, arguments); return it && (it.type === 'gun' || it.type === 'melee') && isMyth(it.id) ? (c ? c + ' myth' : 'myth') : c; };
    U.kindCls._myth = true;
  }

  // ---------------------------------------------------------------- the frame's work (game.js update)
  let inited = false;
  MS.tick = function (dt, rdt) {
    if (!G.game || !G.player || !G.world) return;
    if (!inited) { inited = true; ensureDom(); wrapRemoteSwing(); wrapBag(); }
    rdt = rdt || dt;
    if (slowT >= 0) slowT += Math.min(rdt, 0.1);
    try {
      if ((ownT -= dt) <= 0) { ownT = 0.1; checkOwned(); }
      if ((scanT -= dt) <= 0) { scanT = 0.25; scanBeacons(); }
      tickBeacons(dt);
      tickHeld(dt);
      tickBees(dt);
      if (Math.random() < 0.2) tickCrowns();
      tickKills(dt);
      tickIdle(dt);
      tickRemote(dt);
      for (const r of rings) if (r.on) ringStep(r, dt);
      domTick(rdt);
    } catch (e) { if (!MS._err) { MS._err = true; console.warn('mythic stage', e); } }
  };
  // for the test and the tools
  MS._vm = () => vm;
  MS.state = function () {
    const b = [...beacons.values()].filter((x) => x.alive);
    return Object.assign({}, ST, {
      beaconsNow: b.length, beaconIds: b.map((x) => x.id), beaconSrc: b.map((x) => x.src), beaconDisp: b.filter((x) => !!x.disp).length,
      held: heldId(), heldN: vm ? vm.add.list.length + vm.norm.list.length : 0, heat: vm ? vm.heat : 0, hud: MS.hudOn(), timeK: MS.timeK(),
      pose: MS.poseNow(), killsNow: kills.length, ringsOn: rings.filter((r) => r.on).length,
      banner: !!(dom && dom.getT >= 0), vig: dom ? dom.fx.vig : 0,
    });
  };

  // ---------------------------------------------------------------- warm-up (warmup.js): the shaders made before they are first wanted
  // one of each thing in the world: the shaft, the ring, the coats over a body, the afterimage
  MS.kitObj = function () {
    geos();
    const g = new THREE.Group();
    const s = new THREE.Mesh(shaftGeo, shaftMat(0xb8862a)); g.add(s);
    const r = new THREE.Mesh(ringGeo, ringMat(0xb8862a, 16)); g.add(r);
    const box = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    for (const k of ['gilt', 'frost', 'char', 'ghost']) { const m = coatMat(k).clone(); m.opacity = 0.01; g.add(new THREE.Mesh(box, m)); }
    return g;
  };
  // the hands' scene's motes: shown once while the hands' scene is warmed
  MS.warmVm = function (r) {
    if (!vmInit() || !r) return;
    const Wp = G.weapons;
    for (const S of [vm.add, vm.norm]) { S.geo.setDrawRange(0, 1); S.pts.visible = true; }
    vm.glow.visible = true;
    // (made for the target the hands are drawn into (post.js), and drawn there once: compiled for the screen itself, the program made was
    // not the one the frame uses, and the first motes of 黄金律 / 残響のアリア in the hands made their shaders on the spot)
    try {
      Wp.vmScene.updateMatrixWorld(true);
      const cmp = () => r.compile(Wp.vmScene, Wp.vmCam);
      if (G.Post && G.Post.withTarget) G.Post.withTarget(cmp); else cmp();
      if (G.Post && G.Post.drawWarm) G.Post.drawWarm(Wp.vmScene, Wp.vmCam, true);
    } catch (e) { /* made when first shown */ }
    for (const S of [vm.add, vm.norm]) { S.geo.setDrawRange(0, 0); S.pts.visible = false; }
    vm.glow.visible = false;
  };
})();
