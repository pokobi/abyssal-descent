'use strict';
// Low on health: the places in this area that would heal you now stand out - the merchant hall's fountain (game.js GM.FOUNTAIN), a
// guardian road's basin (rooms2.js R2.buildBasin), a rest room's shrine (areas.js AR.setupShrine). As strong as the screen's red edge
// (ui.js UI.lowK: from half health down, stronger the lower) and beating with the heart (ui.js UI.beatAt): a lamp over it and its water
// brighter, a pale column of light standing up from it, and while it is out of view a mark at the screen's edge pointing to it (drawn
// as the hunted foes' marks are, placed by the same reckoning: enemies.js E.edgeAt).
// Only one that would take you now: not used, the HP short of full, the price in hand; never while you are down, nor from the guardian's
// gate falling shut behind you until it is dead (its road's basin is out of reach then - pokobi, 2026-12-23). Each screen by its own
// player: the HP, the coins, the fountain's draught (GM.shop, made on each screen), the basin's (GM.run.treated) and the shrine's prayer
// (it.used, not sent between screens) are each player's own, and are what the use itself checks - so a guest's screen shows what that
// guest could use, and nothing is sent.
// Nothing is made in play: one set of meshes a kind, made at the first frame, moved into the area's group when wanted there (their
// geometry marked shared, kept when an area is thrown away: world.js dispose); the shaders are compiled with the field devices' while
// an area loads (gimmick.js Gm.warmMats); a lamp put in the area's lights at strength 0 the first time it is wanted there (the light
// pool passes over a light at 0: world.js LightPool). The edge marks: one element a kind, made once, only moved and faded after.
(function () {
  const HM = (G.HealMark = {});
  // everything of its look, to be set against the pictures
  const CFG = (HM.CFG = {
    color: '#8fe6d8',                 // the column, the light on the water, the lamp, the edge mark
    colH: 12, colR: 0.6, colA: 0.85, // the column: height and radius (m), its strength at full
    poolA: 0.75,                      // the light on the water (on the shrine's dais) at full; its radius is the kind's (KINDS)
    lamp: 5, lampRange: 7, lampPrio: 2.2, // the lamp over it at full: strength, reach (m), how it is put before others in the light pool
    base: 0.55, beat: 0.45,           // of the strength: what is held between beats / what each beat brings
    beatDecay: 5.5, dubGap: 0.2, dubK: 0.55, // a beat dies away at this rate (/s); a second, softer one (dubK) this long after it (s)
    fadeIn: 1.5, fadeOut: 2.5,        // how fast it comes and goes (of full strength, a second)
    basinWater: 2.5, basinLight: 1.6, // the basin's own water glow and light raised by these shares at full (rooms2.js poseBasin)
    markMin: 0.55,                    // the edge mark's opacity between beats (1 on a beat)
    markPad: [70, 60], markPadK: 0.21, // the edge mark from the screen's sides / its top and bottom: px, and for top and bottom a share of the
                                       // screen's height where that is more (clear of the skill bar on a tall screen, still at the edge on a low one)
    markBox: [30, 40],                // half the edge mark's size (px): on a phone it is kept off the buttons and the panels
  });
  // each kind, its heights from the point it stands on: poolY / poolR the light on its water, colY where the column starts, lampY the lamp
  const KINDS = {
    fount: { icon: '⛲', poolY: 0.935, poolR: 0.98, colY: 0.95, lampY: 1.8 },
    basin: { icon: '⛲', poolY: 0.875, poolR: 0.56, colY: 0.9, lampY: 1.5 },
    shrine: { icon: '⛩️', poolY: -0.88, poolR: 1.9, colY: 0.05, lampY: 1.0 },
  };

  // ---------------- what would take you now (the point it stands on, or null) ----------------
  function where(kind, w, coins) {
    const GM = G.game;
    if (GM.stage === 'boss' && GM.bossEngaged && !GM.areaCleared) return null;
    if (kind === 'fount') { const S = GM.shop; return w.fountainPos && GM.stage === 'shop' && S && S.w === w && !S.fountUsed && coins >= GM.fountainCost() ? w.fountainPos : null; }
    if (kind === 'basin') { const B = w.basin; return B && !G.Rooms2.basinUsed() && coins >= GM.fountainCost() ? B.pos : null; }
    if (!w.altarPos) return null; // (the shrine: only a rest room has an altar)
    for (const it of w.interactables) if (it.type === 'shrine') return it.used ? null : it.pos;
    return null;
  }

  // ---------------- the look: a column of light, the light on the water ----------------
  const Gm = G.Gim;
  const COL_VS = `varying vec2 vUv; varying float vFace; ${Gm.FOG_VS}
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vFace = abs(dot(normalize(mat3(modelMatrix) * normal), normalize(cameraPosition - wp.xyz)));
      vec4 mv = viewMatrix * wp; vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`;
  // (thickest at its foot and fading out upward, soft at its sides, a slow unevenness drifting up it)
  const COL_FS = `uniform float uT; uniform float uA; uniform vec3 uC; ${Gm.FOG_FS} varying vec2 vUv; varying float vFace;
    ${Gm.NOISE}
    void main() {
      float y = vUv.y;
      float fall = pow(1.0 - y, 1.8) * smoothstep(0.0, 0.05, y);
      float core = pow(vFace, 2.5);
      float drift = 0.7 + 0.3 * vnoise(vec2(y * 5.0 - uT * 0.45, 3.1));
      ${Gm.fogv}
      gl_FragColor = vec4(uC, clamp(uA * fall * core * drift * fogv, 0.0, 1.0));
    }`;
  const POOL_VS = `varying vec2 vUv; ${Gm.FOG_VS}
    void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  // (brightest in the middle, a faint ring near its edge breathing slowly)
  const POOL_FS = `uniform float uT; uniform float uA; uniform vec3 uC; ${Gm.FOG_FS} varying vec2 vUv;
    void main() {
      float d = length(vUv - 0.5) * 2.0;
      if (d > 1.0) discard;
      float a = pow(1.0 - d, 1.6) * 0.8 + 0.35 * exp(-pow((d - 0.78) * 6.0, 2.0)) * (0.75 + 0.25 * sin(uT * 1.3));
      a *= smoothstep(1.0, 0.92, d);
      ${Gm.fogv}
      gl_FragColor = vec4(uC, clamp(uA * a * fogv, 0.0, 1.0));
    }`;
  const colMat = () => Gm.mat(COL_VS, COL_FS, { uA: { value: 0 }, uC: { value: new THREE.Color(CFG.color) } }, { blending: THREE.AdditiveBlending });
  const poolMat = () => Gm.mat(POOL_VS, POOL_FS, { uA: { value: 0 }, uC: { value: new THREE.Color(CFG.color) } }, { blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 });
  Gm.warmMats.push(colMat, poolMat);

  const slots = Object.keys(KINDS).map((kind) => ({ kind, K: KINDS[kind], k: 0, w: null, pos: null, lamp: null, col: null, pool: null, mark: null }));
  let made = false;
  function make() {
    made = true;
    const gc = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); gc.translate(0, 0.5, 0);
    const gp = new THREE.CircleGeometry(1, 40); gp.rotateX(-Math.PI / 2);
    gc.userData.shared = gp.userData.shared = true; // (kept when an area is thrown away: world.js dispose)
    for (const sl of slots) {
      sl.col = new THREE.Mesh(gc, colMat()); sl.pool = new THREE.Mesh(gp, poolMat());
      for (const m of [sl.col, sl.pool]) { m.visible = false; m.renderOrder = 2; m.userData.noAudit = true; m.userData.healMark = sl.kind; }
    }
  }

  // ---------------- the beat ----------------
  // (0..1 a moment after each heartbeat heard: ui.js UI.beatAt)
  function beatNow() {
    const s = G.game.time - (G.ui.beatAt === undefined ? -99 : G.ui.beatAt);
    if (s < 0) return 0;
    return Math.min(1, Math.exp(-s * CFG.beatDecay) + (s > CFG.dubGap ? CFG.dubK * Math.exp(-(s - CFG.dubGap) * CFG.beatDecay) : 0));
  }

  // ---------------- the edge mark ----------------
  const phone = () => document.documentElement.classList.contains('m');
  const scr = { x: 0, y: 0 }, eo = {}, padNow = [0, 0], ctr = new THREE.Vector3(), to = new THREE.Vector3();
  // on a phone: the buttons, the HUD's panels, a guardian's bar and the phone's other top buttons (.m-avoid, as lobby_bar.js
  // keeps off them) - looked up at most twice a second, and at once when a row more over health makes that block taller (hudlay.js HL.footN)
  let boxes = [], boxT = -1e9, footN = 0;
  function keepOut() {
    const t = performance.now(), n = (G.HudLay && G.HudLay.footN) || 0; if (t - boxT < 500 && n === footN) return boxes;
    boxT = t; footN = n; boxes = G.mBtnBoxes ? G.mBtnBoxes() : [];
    for (const el of document.querySelectorAll('#hud-tl, #hud-tr, #hud-br, #hud-bl, #bossbar, .m-avoid')) { const r = el.getBoundingClientRect(); if (r.width > 2 && r.height > 2) boxes.push(r); }
    return boxes;
  }
  const blocked = (x, y) => { const hx = CFG.markBox[0], hy = CFG.markBox[1]; for (const r of keepOut()) if (x + hx > r.left && x - hx < r.right && y + hy > r.top && y - hy < r.bottom) return true; return false; };
  const sty = (el, k, v) => { const c = el._s || (el._s = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } };
  function hideMark(sl) { if (sl.mark && sl.mark._on) { sl.mark._on = false; sty(sl.mark, 'display', 'none'); } }
  function mark(sl, op) {
    const root = G.enemies && G.enemies.barRoot; if (!root) return;
    let m = sl.mark;
    if (!m) {
      m = sl.mark = document.createElement('div'); m.className = 'tgt-edge heal'; m.dataset.kind = sl.kind; m.style.setProperty('--hc', CFG.color);
      m.innerHTML = `<i></i><span>${sl.K.icon}</span><b></b>`; m._i = m.firstChild; m._b = m.lastChild; m._on = true; m._s = {};
    }
    if (m.parentNode !== root) root.appendChild(m);
    const P = G.player, p = sl.pos, W = innerWidth, H = innerHeight;
    // (in view - the column's lower part on the screen - it needs no mark)
    ctr.set(p.x, p.y + sl.K.colY + 1.2, p.z);
    if (G.fx.project(ctr, scr) && scr.x > 0 && scr.x < W && scr.y > 0 && scr.y < H) return hideMark(sl);
    to.set(p.x - P.pos.x, 0, p.z - P.pos.z);
    padNow[0] = CFG.markPad[0]; padNow[1] = Math.max(CFG.markPad[1], innerHeight * CFG.markPadK);
    const q = G.enemies.edgeAt(to, eo, padNow);
    let x = q.x, y = q.y;
    if (phone()) { // (slid in toward the middle, off whatever is there)
      let kk = q.kk;
      for (let n = 0; n < 16 && blocked(W / 2 + q.sx * kk, H / 2 + q.sy * kk); n++) kk -= q.kk * 0.05;
      x = W / 2 + q.sx * kk; y = H / 2 + q.sy * kk;
    }
    m._on = true; sty(m, 'display', '');
    sty(m, 'left', Math.round(x) + 'px'); sty(m, 'top', Math.round(y) + 'px');
    sty(m._i, 'transform', `rotate(${q.ang.toFixed(2)}rad)`);
    sty(m, 'opacity', op.toFixed(2));
    const d = Math.round(to.length()) + 'm'; if (m._d !== d) { m._d = d; m._b.textContent = d; }
  }

  // ---------------- each frame (game.js, in play) ----------------
  function leave(sl, w) {
    sl.w = w; sl.k = 0; sl.pos = null; sl.lamp = null;
    if (sl.col) { sl.col.visible = sl.pool.visible = false; }
    hideMark(sl);
  }
  function show(sl, w, a, op) {
    const K = sl.K, p = sl.pos;
    if (sl.col.parent !== w.group) w.group.add(sl.col, sl.pool);
    sl.col.visible = sl.pool.visible = true;
    sl.col.position.set(p.x, p.y + K.colY, p.z); sl.col.scale.set(CFG.colR, CFG.colH, CFG.colR);
    sl.pool.position.set(p.x, p.y + K.poolY, p.z); sl.pool.scale.setScalar(K.poolR);
    sl.col.material.uniforms.uA.value = CFG.colA * a; sl.pool.material.uniforms.uA.value = CFG.poolA * a;
    if (!sl.lamp) { sl.lamp = { pos: new THREE.Vector3(), color: CFG.color, intensity: 0, range: CFG.lampRange, flame: 0, emit: false, ph: 0, prio: CFG.lampPrio, steady: true, healMark: true }; w.lightSources.push(sl.lamp); }
    sl.lamp.pos.set(p.x, p.y + K.lampY, p.z); sl.lamp.intensity = CFG.lamp * a;
    if (sl.kind === 'basin' && w.basin) { w.basin.hlW = CFG.basinWater * a; w.basin.hlL = CFG.basinLight * a; }
    mark(sl, op);
  }
  function hide(sl, w) {
    if (sl.col && sl.col.visible) sl.col.visible = sl.pool.visible = false;
    if (sl.lamp) sl.lamp.intensity = 0;
    if (sl.kind === 'basin' && w.basin) w.basin.hlW = w.basin.hlL = 0;
    hideMark(sl);
  }
  HM.update = function (dt) {
    if (!made) make();
    const w = G.world, P = G.player, GM = G.game;
    if (!w || !P || !P.stats || !w.group) return;
    const st = P.stats, coins = GM.run ? GM.run.coins : 0;
    const on = !P.dead && GM.state === 'playing' && !GM.transitioning && P.hp < st.maxHp;
    const low = on ? G.ui.lowK(Math.max(0, P.hp) / st.maxHp) : 0;
    const b = beatNow(), pulse = CFG.base + CFG.beat * b;
    for (const sl of slots) {
      if (sl.w !== w) leave(sl, w);
      const at = low > 0 ? where(sl.kind, w, coins) : null;
      const want = at ? low : 0;
      if (at) sl.pos = at;
      if (P.dead) sl.k = 0;
      else sl.k = want > sl.k ? Math.min(want, sl.k + dt * CFG.fadeIn) : Math.max(want, sl.k - dt * CFG.fadeOut);
      if (sl.k > 0.002 && sl.pos) show(sl, w, sl.k * pulse, Math.min(1, sl.k * 2.5) * (CFG.markMin + (1 - CFG.markMin) * b));
      else { sl.k = 0; hide(sl, w); }
    }
  };
  // (tests: how each kind stands this frame)
  HM.state = () => slots.map((sl) => ({ kind: sl.kind, k: +sl.k.toFixed(3), shown: !!(sl.col && sl.col.visible && sl.col.parent === (G.world && G.world.group)), lamp: sl.lamp ? +sl.lamp.intensity.toFixed(2) : 0,
    mark: !!(sl.mark && sl.mark._on && sl.mark.parentNode), at: sl.pos ? [+sl.pos.x.toFixed(2), +sl.pos.y.toFixed(2), +sl.pos.z.toFixed(2)] : null }));
})();
