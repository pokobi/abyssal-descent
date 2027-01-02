'use strict';
// Weapons: stats pipeline, procedural first-person models (+attachments, hands), ADS, recoil, firing, reload, melee.
(function () {
  const W = (G.weapons = { adsT: 0, dirty: true, ver: 0, curStats: null });
  const U = G.U, I = G.input;
  const V = G.U.V;
  let vmScene, vmCam, vmRoot, vmLight, flashSprite, flashSprite2, flashJet, mats, P;
  let model = null; // current viewmodel {group, muzzle, sightY, mag, bolt, ...}

  // ---------------- stats ----------------
  const ELEM_OF = {}; // a status trait's [status, chance] (猛毒), from its row in data_weapons.js (the same numbers its text tells)
  for (const k in G.WEAPON_TRAITS) { const t = G.WEAPON_TRAITS[k]; if (t.st) ELEM_OF[k] = [t.st, t.p]; }
  // rar: the rarity the gun was raised to by the whetstone (data_weapons.js G.armAt), kept with it in saves and in the bag; none as found
  W.make = function (id, rar) {
    const def = G.armAt(G.WEAPON_BY_ID[id], rar);
    const w = { id, def, atts: {}, mag: 0, reloading: false, reloadT: 0, bloom: 0, magAcc: 0, ver: 0, ramp: 0, burstQ: 0, charge: 0, spin: 0, kills: 0 };
    w.mag = W.stats(w).mag;
    G.save.mark('items', id);
    return w;
  };
  // [fraction of the range with full damage, damage multiplier at the range]; arms not listed (dmr / sniper / crossbow / rail ...) do not fall off
  W.FALLOFF = { pistol: [0.4, 0.7], revolver: [0.5, 0.78], smg: [0.3, 0.55], rifle: [0.55, 0.8], burst: [0.55, 0.8], lmg: [0.5, 0.75], minigun: [0.4, 0.6], shotgun: [0.2, 0.35], autoshotgun: [0.2, 0.3], nail: [0.5, 0.75], tesla: [0.4, 0.7] };
  W.stats = function (w) {
    // (a change of your stats marks W.dirty; it used to be picked up only by W.update, i.e. not while the game is paused / in a menu)
    if (W.dirty) { W.ver++; W.dirty = false; }
    const dyn = (G.player.dynFireRate || 0) + (G.Classes ? G.Classes.fireAdd() : 0) + (G.ArmorSet ? G.ArmorSet.fireAdd() : 0); // 連射狂, four of 鎖: changes shot by shot without a recalc
    const rld = G.Classes && G.Classes.reloadAdd ? G.Classes.reloadAdd() : 0; // (全力疾走 of the 突撃兵: the same, for the reload)
    const brk = W.broken(w); // (worn to nothing: half its damage, durability.js)
    const qa = G.Classes && G.Classes.adsAdd ? G.Classes.adsAdd(w.def) : 0; // (the 狙撃手's rifles come up faster)
    const du = !!G.Dual && G.Dual.cuts(); // (両手撃ち of the 突撃兵, js/dual.js: a gun in each hand, each weaker and wider)
    if (w._sc && w._sc.ver === w.ver && w._sc.gv === W.ver && w._sc.dyn === dyn && w._sc.rld === rld && w._sc.brk === brk && w._sc.qa === qa && w._sc.du === du) return w._sc.s;
    const d = w.def, st = G.player.stats, pl = G.player;
    const s = Object.assign({}, d);
    s.shieldMul = d.shieldMul || 1; s.critChance = 0; s.pierce = d.pierce || 0; s.ricochet = 0; s.explo = 0; s.moveSpread = 0; s.crouchRecoil = 0; s.critMul = 0; s.melee = 0; s.ammoSave = 0; s.eliteDmg = 0;
    s.elem = d.element || null; s.elemChance = d.elemChance || (d.element ? 0.25 : 0);
    const tp = d.tp || {}; // (the trait's numbers, this gun's own: data_weapons.js TP / TP_OF)
    if (d.trait && ELEM_OF[d.trait]) { s.elem = ELEM_OF[d.trait][0]; s.elemChance = Math.max(s.elemChance, tp.p || ELEM_OF[d.trait][1]); }
    if (d.trait === 'shock') s.shieldMul *= tp.sh || 1.5;
    // burn: its hits set foes alight (combat.js C.damageEnemy: a flamethrower's at C.BURN_K_FLAME of what it deals, the 焼夷 guns' at
    // C.BURN_K); iceSlow: the slow of the ice it lays (冷気: element.js EL.slowOf)
    { const T = d.trait && G.WEAPON_TRAITS[d.trait]; s.burn = d.flame ? 0.25 : !!(T && T.burn); s.iceSlow = (T && T.slow) || 0; }
    s.ricoN = 2; if (d.trait === 'ricochet') { s.ricochet += tp.p; s.ricoN = tp.n; }
    for (const slot in w.atts) {
      const a = G.ATT_BY_ID[w.atts[slot]]; if (!a) continue;
      for (const k in a.mods) {
        const v = a.mods[k];
        if (k === 'elem') { s.elem = v; continue; }
        if (k === 'el') continue; // (属性コア: read at the shot, see G.Elem.wEl)
        if (k === 'magnify') { s.zoom = v; continue; } // (a scope: the magnification while aiming is its own, whatever the gun)
        if (k.endsWith('+')) { const kk = k.slice(0, -1); s[kk] = (s[kk] || 0) + v; continue; }
        if (k === 'critChance') { s.critChance += v; continue; }
        s[k] = (s[k] === undefined ? 1 : s[k]) * v;
      }
    }
    if (s.vario) { s.near = s.zoom; if (w.farSight) s.zoom = s.vario; } // (可変スコープ: the nearer of its two powers until it is switched, W.varioFlip)
    if (s.slug && (s.pellets || 1) > 1) { s.dmg *= s.pellets * 0.75; s.pellets = 1; s.spread *= 0.15; s.adsSpread = 0.08; s.range *= 2.5; }
    if (s.auto) s.auto = true;
    if (s.explodeR && s.proj && s.proj.explode) s.proj = Object.assign({}, s.proj, { explode: s.proj.explode + s.explodeR });
    // player stats
    s.rpm *= Math.max(0.2, 1 + st.fireRate + dyn);
    s.mag = d.one ? 1 : Math.max(1, Math.round(s.mag * Math.max(0.2, 1 + st.magSize))); // (a rocket launcher: one round, whatever you carry)
    s.reload = s.reload / Math.max(0.3, 1 + st.reloadSpeed + rld);
    s.spread *= Math.max(0.15, 1 + st.spread); s.adsSpread *= Math.max(0.15, 1 + st.spread);
    s.recoil *= Math.max(0.1, 1 + st.recoil);
    s.crouchRecoil = Math.min(0.9, s.crouchRecoil + (st.crouchRecoil || 0)); // (しゃがみ撃ち, on top of a bipod's)
    s.adsTime = s.adsTime / Math.max(0.3, 1 + st.adsSpeed + qa);
    s.range *= 1 + st.range;
    s.headMul = s.headMul + st.headMul;
    s.pierce += st.pierce;
    s.ricochet += st.ricochet;
    s.ammoSave += st.ammoSave;
    s.critChance += 0;
    s.doubleShot = (st.doubleShot || 0) + (d.trait === 'double' ? tp.p : 0);
    s.sprintFire = !!s.sprintFire;
    // 無尽 (eternal): no magazine and no reload - its heat holds it in check (W.HEAT)
    if (d.trait === 'eternal') { s.heat = true; s.noReload = true; }
    // 羽根の銃床: the gun is carried as lightly as the plain knife (GALE_MOVE, m_basic's moveMul), whatever its weight - a faster gun keeps its own
    if (s.galeFire) s.moveMul = Math.max(s.moveMul || 1, W.GALE_MOVE);
    // (no forge levels: a gun is as strong as its rarity makes it, data_weapons.js / nums.js)
    if (brk) s.dmg *= G.Dur.BROKEN;
    if (du) { s.dmg *= G.Dual.DMG; s.spread *= G.Dual.SPR; }
    w._sc = { ver: w.ver, gv: W.ver, dyn, rld, brk, qa, du, s };
    return s;
  };
  W.dps = function (s) { return s.dmg * (s.pellets || 1) * s.rpm / 60; };
  // the DPS every screen shows (status, inventory): the gun's own numbers x 与ダメージ; a melee weapon also takes 近接ダメージ
  W.dmgMul = () => Math.max(0.1, 1 + (G.player.stats.dmg || 0));
  W.meleeDmgMul = () => { const st = G.player.stats; return Math.max(0.1, 1 + (st.dmg || 0) + (st.meleeDmg || 0) + (G.ArmorSet ? G.ArmorSet.meleeAdd() : 0)); };
  // The shown numbers of a weapon, as it hits in your hands (its parts, your stats, 与ダメージ / 近接ダメージ).
  // Every screen that shows a weapon's damage or DPS (shop, forge, inventory, status) takes them from here, so they can never disagree.
  W.gunView = (w) => {
    const s = W.stats(w), hit = s.dmg * W.dmgMul(), pellets = s.pellets || 1, shot = hit * pellets;
    return { s, hit, pellets, shot, rpm: s.rpm, dps: shot * s.rpm / 60, mag: s.mag, reload: s.reload, spread: s.spread };
  };
  W.meleeView = (m) => {
    const s = W.meleeStats(m), dmg = s.dmg * W.meleeDmgMul();
    return { s, dmg, heavy: s.heavy[0], heavyDmg: dmg * s.heavy[0], swing: s.swing, dps: dmg / s.swing, range: s.range, moveMul: s.moveMul };
  };
  W.gunDps = (w) => W.gunView(w).dps;
  W.meleeDps = (m) => W.meleeView(m).dps;

  // ---------------- scope lens ----------------
  // No second render of the world: the screen is rendered once (zoomed a little), and the central square of that finished frame is copied
  // into a texture which the scope's rear lens shows magnified further (plus vignette, a touch of colour fringing and the reticle).
  let pip = null;
  // the lens covers this much of the screen height while aiming (0.92 once: it took most of the view): each scope
  // has its own, more the stronger it is (optics.js O.LENS_Q; 0.6 for one that names none). The reticle keeps its size on the screen as it
  // was drawn for 0.92 (q = g * uRK), so its marks keep their meaning in the magnified picture
  const LENS_Q = 0.6, LENS_QMAX = 0.8, lensQ = () => Math.min(LENS_QMAX, (model && model.lensQ) || LENS_Q);
  const VM_T = Math.tan(25 * Math.PI / 180); // (the view model's camera is 50° tall while aiming)
  const PIP_FRAG = `
    uniform sampler2D tMap; uniform float uLive; uniform float uCrop; uniform float uKind; uniform float uRK; uniform float uVk; varying vec2 vUv;
    float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
    float ln(float d, float w, float aa) { return smoothstep(w + aa, w, d); }
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p);
      // the glass ends here; outside it, a thin lip of the eyepiece's metal. The magnification does not depend on it (p, not g, reads the picture)
      const float RIM = 0.966;
      vec2 g = p / RIM; float rg = r / RIM;
      vec2 q = g * uRK; float rq = rg * uRK; // (the reticle's own units: its size on the screen as with the lens at 0.92)
      float aa = fwidth(q.x) * 1.2;
      int k = int(uKind + 0.5);
      vec3 col;
      if (uLive > 0.5) {
        // the world as it is (no tint, no darkened edge, no fringes): only the reticle is drawn over it, small and fine (about 1.5 px lines,
        // 4-5 px lit dots on a 900 px screen) so a far head is not covered by it
        col = texture2D(tMap, p * 0.5 * uCrop + 0.5).rgb;
        float blk = 0.0, li = 0.0; vec3 lit = vec3(0.0);
        float h = abs(q.y), v = abs(q.x);
        float R0 = uRK; // (the edge of the glass in the reticle's units)
        if (k == 0) { // 2x: an amber chevron, a short stem under it with three marks for the drop
          li = ln(seg(vec2(v, q.y), vec2(0.0), vec2(0.036, -0.034)), 0.0032, aa); lit = vec3(1.0, 0.6, 0.1);
          blk = ln(seg(q, vec2(0.0, -0.075), vec2(0.0, -0.33)), 0.0015, aa);
          for (int i = 0; i < 3; i++) { float yy = -0.13 - float(i) * 0.08; blk = max(blk, ln(seg(vec2(v, q.y), vec2(0.0, yy), vec2(0.036 - float(i) * 0.008, yy)), 0.0015, aa)); }
        } else if (k == 1) { // 2.5x: a red circle, open at its four sides, and its dot; short posts at the edge of the glass on three sides
          li = max(ln(abs(rq - 0.17), 0.0026, aa) * smoothstep(0.022, 0.03, min(h, v)) * 0.95, ln(rq, 0.0062, aa)); lit = vec3(1.0, 0.12, 0.06);
          blk = max(ln(h, 0.004, aa) * step(R0 * 0.74, v), ln(v, 0.004, aa) * step(R0 * 0.74, -q.y));
        } else if (k == 2) { // marksman 3x: a level line with its marks, a ladder for the drop under a green dot; nothing over it
          float mk = abs(mod(v + 0.045, 0.09) - 0.045);
          blk = max(ln(h, 0.0015, aa) * step(0.045, v) * step(v, 0.46), ln(mk, 0.0014, aa) * step(h, 0.011) * step(0.06, v) * step(v, 0.46));
          blk = max(blk, ln(v, 0.0014, aa) * step(0.045, -q.y) * step(-q.y, 0.4));
          for (int i = 0; i < 4; i++) { float yy = -0.1 - float(i) * 0.09, w2 = 0.03 + float(i) * 0.012; blk = max(blk, ln(seg(vec2(v, q.y), vec2(0.0, yy), vec2(w2, yy)), 0.0014, aa)); }
          blk = max(blk, ln(h, 0.004, aa) * step(R0 * 0.76, v));
          li = ln(rq, 0.0062, aa); lit = vec3(0.3, 1.0, 0.4);
        } else if (k == 4) { // 2x to 6x (uVk 0..1): the marks grow with the power - near, a small bright ring and its dot; far, the ring stands wide round a fine cross with its marks and a ladder for the drop
          float e = exp(1.0986 * uVk), f = smoothstep(0.35, 1.0, uVk), Rr = 0.1 * e, gp = min(h, v) / e;
          li = max(ln(abs(rq - Rr), mix(0.0044, 0.0024, uVk), aa) * smoothstep(0.009, 0.014, gp) * 0.95, ln(rq, 0.0062, aa)); lit = vec3(1.0, 0.16, 0.05);
          float mk = abs(mod(v + 0.0375, 0.075) - 0.0375), in1 = step(v, Rr * 0.88);
          blk = max(ln(h, 0.0015, aa) * step(0.045, v), ln(mk, 0.0014, aa) * step(h, 0.011) * step(0.06, v)) * in1;
          blk = max(blk, ln(v, 0.0015, aa) * step(0.045, -q.y) * step(-q.y, 0.47));
          for (int i = 0; i < 5; i++) { float yy = -0.11 - float(i) * 0.085, w2 = 0.028 + float(i) * 0.011; blk = max(blk, ln(seg(vec2(v, q.y), vec2(0.0, yy), vec2(w2, yy)), 0.0015, aa)); }
          blk = max(blk * f, max(ln(h, 0.0046, aa) * step(R0 * 0.76, v), ln(v, 0.0046, aa) * step(R0 * 0.76, -q.y)));
        } else { // 4x: a fine cross, a mark every tenth, thickening to posts near the rim on three sides; its heart lit red
          float mv = abs(mod(v + 0.05, 0.1) - 0.05), mh = abs(mod(h + 0.05, 0.1) - 0.05), up = step(q.y, 0.42);
          blk = max(ln(h, 0.0014, aa) * step(0.03, v), ln(v, 0.0014, aa) * step(0.03, h) * up);
          blk = max(blk, max(ln(mv, 0.0014, aa) * step(h, 0.012) * step(0.05, v) * step(v, R0 * 0.7), ln(mh, 0.0014, aa) * step(v, 0.012) * step(0.05, h) * step(h, R0 * 0.7) * up));
          blk = max(blk, max(ln(h, 0.0048, aa) * step(R0 * 0.7, v), ln(v, 0.0048, aa) * step(R0 * 0.7, -q.y)));
          li = max(ln(rq, 0.0052, aa), ln(min(seg(vec2(v, h), vec2(0.014, 0.0), vec2(0.03, 0.0)), seg(vec2(v, q.y), vec2(0.0, -0.014), vec2(0.0, -0.03))), 0.0017, aa)); lit = vec3(1.0, 0.13, 0.07);
        }
        // a fine black line cannot be read on a dark ground: there the lines turn a quiet pale grey (the ground
        // judged from four points round the centre of the picture)
        vec2 o1 = vec2(0.15 * uCrop, 0.0), o2 = vec2(0.0, 0.15 * uCrop);
        vec3 bgS = texture2D(tMap, vec2(0.5) + o1).rgb + texture2D(tMap, vec2(0.5) - o1).rgb + texture2D(tMap, vec2(0.5) + o2).rgb + texture2D(tMap, vec2(0.5) - o2).rgb;
        float ill = smoothstep(0.2, 0.08, dot(bgS * 0.25, vec3(0.3, 0.59, 0.11)));
        col = mix(col, vec3(0.23, 0.255, 0.265) * ill, blk * step(rg, 1.0) * 0.9);
        col = mix(col, lit * 1.5, li);
      } else {
        col = vec3(0.1, 0.12, 0.16) * 0.2 + vec3(0.2, 0.26, 0.34) * smoothstep(1.0, 0.0, length(g - vec2(-0.45, 0.5))) * 0.5;
      }
      // the edge of the glass sinks into the tube's own shade; the rim: dark turned metal, a lip that catches the light from above
      col *= 1.0 - 0.55 * smoothstep(RIM - 0.045, RIM, r);
      float up2 = 0.5 + 0.5 * dot(p / max(r, 1e-4), vec2(-0.37, 0.93));
      vec3 rimc = vec3(0.012, 0.013, 0.015) + vec3(0.2, 0.21, 0.225) * exp(-abs(r - RIM - 0.008) * 260.0) * (0.12 + 0.88 * up2 * up2);
      col = mix(col, rimc, smoothstep(RIM - 0.003, RIM + 0.003, r));
      gl_FragColor = vec4(col, 1.0);
    }`;
  W.pipMaterial = function () {
    if (!pip) {
      pip = { tex: null, size: 0, on: false, crop: 0.2, v2: new THREE.Vector2(), v2b: new THREE.Vector2(),
        mat: new THREE.ShaderMaterial({ uniforms: { tMap: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }, uLive: { value: 0 }, uCrop: { value: 0.2 }, uKind: { value: 3 }, uRK: { value: LENS_Q / 0.92 }, uVk: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: PIP_FRAG, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }) };
      pip.mat.uniforms.tMap.value.needsUpdate = true;
    }
    return pip.mat;
  };
  // how much the whole screen zooms while aiming: all of the sight's power, with a scope as with any other sight - the lens is a window
  // onto the same picture (it magnified further than the world round it once, and the two did not fit together)
  W.camZoom = function () { return W.adsZoom(); };
  // the middle of the frame kept for the lens: as many pixels as the largest lens covers, so that it shows them one to one (post.js too)
  W.pipSize = (w, h) => Math.max(64, Math.min(w | 0, h | 0, Math.ceil(LENS_QMAX * h) + 2));

  // ---------------- viewmodel ----------------
  W.init = function (renderer) {
    P = G.player;
    vmScene = new THREE.Scene();
    vmCam = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.01, 10);
    vmRoot = new THREE.Group(); vmScene.add(vmRoot);
    const hemi = new THREE.HemisphereLight(0xb0a8b0, 0x3a2a20, 1.5); vmScene.add(hemi);
    const key = new THREE.DirectionalLight(0xffd8b0, 2.4); key.position.set(1, 2, 1); vmScene.add(key);
    const rim = new THREE.DirectionalLight(0x8090c0, 1.0); rim.position.set(-1, 0.5, -1); vmScene.add(rim);
    VL.hemi = hemi; VL.key = key; VL.rim = rim;
    vmLight = new THREE.PointLight(0xffb060, 0, 3, 2); vmLight.position.set(0.1, -0.05, -0.8); vmScene.add(vmLight);
    W.vmScene = vmScene; W.vmCam = vmCam; W.vmKey = key; W.vmRoot = vmRoot;
    W.getModel = () => model;
    const t = G.Tex.tex;
    const mk = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = 2.2; return m; };
    // (the finer surfaces of gfx.js where there is a GPU to make them: colour, normal, and occlusion / roughness in one)
    const sx = (name) => { const s = G.GFX && G.GFX.tex ? G.GFX.tex(name) : null; return s ? { map: s.map, normalMap: s.normalMap, roughnessMap: s.orm, aoMap: s.orm } : null; };
    // (the colours of those: drawn once, small)
    const etched = (kind) => {
      const pn = G.Tex.pn, mix = (a, b, k) => a + (b - a) * k, HEAT = [[0, 0.33, 0.34, 0.36], [0.18, 0.29, 0.33, 0.41], [0.36, 0.33, 0.31, 0.36], [0.5, 0.41, 0.33, 0.28], [0.68, 0.51, 0.44, 0.34], [0.86, 0.48, 0.47, 0.44], [1, 0.46, 0.46, 0.47]];
      const t = G.Tex.pixTex(kind === 'burn' ? 64 : 192, kind === 'burn' ? (u, v, o) => {
        const k = Math.max(0, Math.min(1, v + (pn.fb(Math.cos(u * 6.283) * 1.5 + 4, Math.sin(u * 6.283) * 1.5 + v * 2, 31, 3) - 0.5) * 0.16)); let i = 0; while (i < HEAT.length - 2 && k > HEAT[i + 1][0]) i++;
        const a = HEAT[i], b = HEAT[i + 1], q = pn.ss(a[0], b[0], k); for (let c = 0; c < 3; c++) o[c] = mix(a[c + 1], b[c + 1], q); o[3] = 1;
      } : kind === 'dam' ? (u, v, o) => {
        const w0 = (a, b, h) => Math.sin((u * a + v * b) * 6.2832 + h), f = v * 9 + w0(2, 1, 0) * 0.55 + w0(3, -2, 1) * 0.42 + w0(5, 3, 2) * 0.2 + w0(1, -4, 4) * 0.3 + w0(8, -5, 3) * 0.08, w = Math.abs(f - Math.floor(f) - 0.5) * 2, c = mix(0.25, 0.37, pn.ss(0.2, 0.8, w)) * (0.92 + 0.16 * pn.vn(u * 40, v * 40, 44)); o[0] = c; o[1] = c * 0.99; o[2] = c * 0.98; o[3] = 1;
      } : (u, v, o) => {
        // (plates grown through one another in three directions, each with a bright edge)
        let best = -1, c = 0.3; for (let d = 0; d < 3; d++) { const a = 0.35 + d * 1.047, p = (u * Math.cos(a) + v * Math.sin(a)) * 15 + 40, s = (v * Math.cos(a) - u * Math.sin(a)) * 3.1 + 40, i = Math.floor(p), h0 = pn.h2(i, d, 51), j = Math.floor(s + h0 * 7), h = pn.h2(i, j, 52 + d), e = Math.min(p - i, 1 - p + i), n = Math.min(s + h0 * 7 - j, 1 - s - h0 * 7 + j); if (h > best && h > 0.25 && n > 0.03) { best = h; c = e < 0.07 ? 0.42 : mix(0.27, 0.36, pn.h2(i, j, 57)); } }
        c *= 0.92 + 0.16 * pn.vn(u * 50, v * 50, 58); o[0] = c * 0.99; o[1] = c; o[2] = c * 1.03; o[3] = 1;
      });
      t.wrapS = THREE.RepeatWrapping; t.wrapT = kind === 'burn' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = 4; return t;
    };
    mats = {
      gun: mk(Object.assign({ color: 0x4a4d54, metalness: 0.5, roughness: 0.6 }, sx('gunmetal') || { roughness: 0.42, metalness: 0.45, normalMap: t.metal.normalMap, map: t.metal.map })),
      steel: mk(Object.assign({ color: 0x9a9da3, metalness: 0.7, roughness: 0.4 }, sx('steel') || { roughness: 0.3, normalMap: t.metal.normalMap })),
      poly: mk(Object.assign({ color: 0x2a2b2e, metalness: 0.05, roughness: 0.8 }, sx('polymer') || { roughness: 0.72, normalMap: t.skin.normalMap })),
      wood: mk(Object.assign({ color: 0x6e4428, metalness: 0, roughness: 1 }, sx('walnut') || { color: 0x8a5a34, roughness: 0.55, map: t.planks.map, normalMap: t.planks.normalMap })),
      brass: mk({ color: 0xc89a50, metalness: 1, roughness: 0.3 }),
      // (what barrels, silencers and stocks are made of besides: steel blacked in salts; steel the heat has coloured, the hottest end of
      // it first; hammered steel, its folds etched out; meteor iron, etched too; ceramic; steel left bare and blasted dull; rubber)
      blk: mk(Object.assign({ color: 0x34363a, metalness: 0.45, roughness: 0.72 }, sx('gunmetal') || {})),
      burn: mk(Object.assign({ color: 0xffffff, metalness: 0.75, roughness: 0.42 }, sx('steel') || {}, { map: etched('burn') })),
      dam: mk(Object.assign({ color: 0xffffff, metalness: 0.65, roughness: 0.5 }, sx('steel') || {}, { map: etched('dam') })),
      star: mk(Object.assign({ color: 0xffffff, metalness: 0.75, roughness: 0.42 }, sx('steel') || {}, { map: etched('star') })),
      cera: mk(Object.assign({ color: 0x42454b, metalness: 0, roughness: 0.75 }, sx('polymer') || {})),
      sat: mk(Object.assign({ color: 0x6c6b69, metalness: 0.7, roughness: 0.55 }, sx('steel') || {})),
      rub: mk(Object.assign({ color: 0x17181a, metalness: 0, roughness: 1 }, sx('polymer') || {})),
      // (the gloves' leather: light tanned hide, ochre, a little sheen on it - its grain, seams, stitches, creases and wear drawn on the
      // hand by hand.js (H.dress); the straps at their wrists a darker, oiled leather; the sleeves' wool; the bracers' old leather and
      // the iron of their buckles)
      glove: mk({ color: 0x7a5f3a, metalness: 0, roughness: 0.64 }),
      gloveDk: mk(Object.assign({ color: 0x5e3f28, metalness: 0, roughness: 0.9 }, sx('glove') || { color: 0x4a3220, roughness: 0.8, normalMap: t.skin.normalMap })),
      sleeve: mk(Object.assign({ color: 0x4a443b, metalness: 0, roughness: 1 }, sx('wool') || { color: 0x3a3a34, roughness: 0.95, map: t.cloth.map, normalMap: t.cloth.normalMap })),
      bracer: mk(Object.assign({ color: 0x3e2c1e, metalness: 0, roughness: 1 }, sx('leather') || { color: 0x2a1e14, roughness: 0.85, normalMap: t.skin.normalMap })),
      iron: mk(Object.assign({ color: 0x5e5a52, metalness: 0.8, roughness: 0.75 }, sx('steel') || { roughness: 0.6 })),
      lens: mk({ color: 0x8aa0b0, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.08, depthWrite: false }),
      glow: new THREE.MeshBasicMaterial({ color: 0xff3020 }),
      coil: mk({ color: 0xb08040, metalness: 1, roughness: 0.35, emissive: 0x302010 }),
      railGlow: mk({ color: 0x404850, emissive: 0x6080a0, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 }),
      tank: mk({ color: 0x6a2a1a, metalness: 0.6, roughness: 0.5 }),
    };
    if (G.GFX && G.GFX.Hand && G.GFX.Hand.dress) { G.GFX.Hand.dress(mats.glove, 'glove'); G.GFX.Hand.dress(mats.gloveDk, 'strap'); }
    mats.poly.normalScale.setScalar(0.45); // (its stipple, seen along a stock in the flash of a shot, glinted all over)
    W.mats = mats;
    // The flash at the muzzle. Seen from behind the gun it is a burst of flame thrown out to all sides, never twice the same: four
    // pictures of it, of which each frame of a shot is one, turned any way. Before the muzzle a jet of flame stands out along the
    // barrel (two leaves crossed, so that it has a length from any side). Around both, a faint glow - not a disc of orange.
    const pn = G.Tex.pn, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const fl = G.Tex.pixTex(256, (u, v, o) => {
      const cx = u < 0.5 ? 0 : 1, cy = v < 0.5 ? 0 : 1, k = cx + cy * 2, x = (u * 2 - cx) * 2 - 1, y = (v * 2 - cy) * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x);
      let I = Math.exp(-r * r / 0.022) * 1.15;                                       // the white heart
      const n = 5 + (k % 3);
      for (let i = 0; i < n; i++) {                                                 // tongues: thick where they leave it, drawn to a point, of unequal length
        const c0 = i / n * 6.283 + (pn.h2(i, k, 81) - 0.5) * 0.9, len = 0.36 + pn.h2(i, k, 82) * 0.58, wd = 0.1 + pn.h2(i, k, 83) * 0.13;
        const da = wrap(a - c0 + (pn.vn(r * 4, i + k * 7, 84) - 0.5) * 0.5 * r), along = r * Math.cos(da), t = along / len;
        if (along > 0 && t < 1) { const w = wd * Math.pow(1 - t, 0.7), e = 1 - Math.abs(r * Math.sin(da)) / w; if (e > 0) I = Math.max(I, Math.pow(e, 0.8) * (1 - t * t * t)); }
      }
      I = Math.min(1, I * (0.7 + 0.6 * pn.fb(x * 5 + k * 3, y * 5 - k, 85, 3))) * pn.ss(0.98, 0.8, r);
      o[0] = 1; o[1] = 0.4 + 0.58 * pn.ss(0.15, 0.75, I); o[2] = 0.08 + 0.8 * pn.ss(0.5, 1, I); o[3] = Math.pow(I, 1.2);
    }, false);
    fl.repeat.set(0.5, 0.5);
    const halo = G.Tex.pixTex(64, (u, v, o) => { const r = Math.hypot(u * 2 - 1, v * 2 - 1); o[0] = o[1] = o[2] = 1; o[3] = Math.exp(-r * r * 4.5) * pn.ss(1, 0.6, r) * 0.45; }, false);
    flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: fl, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    flashSprite2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xff9440, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    {
      // (the jet: a tongue of the flames' own picture, its root at the muzzle, its tip a length before it)
      const jm = new THREE.MeshBasicMaterial({ map: G.Tex.spr.flameCol || G.Tex.spr.flame, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide, fog: false });
      flashJet = new THREE.Group(); const inner = new THREE.Group(); flashJet.add(inner); flashJet.userData.inner = inner; flashJet.userData.leaves = [];
      for (let i = 0; i < 2; i++) {
        const pg = new THREE.PlaneGeometry(1, 1); pg.translate(0, -0.5, 0); pg.rotateX(Math.PI / 2); if (i) pg.rotateZ(Math.PI / 2);
        const m = new THREE.Mesh(pg, jm); m.frustumCulled = false; inner.add(m); flashJet.userData.leaves.push(m);
      }
      flashJet.userData.cell = (k) => { for (const m of flashJet.userData.leaves) { const uv = m.geometry.attributes.uv, cx = k % 2, cy = Math.floor(k / 2); uv.setXY(0, cx * 0.5 + 0.01, cy * 0.5 + 0.49); uv.setXY(1, cx * 0.5 + 0.49, cy * 0.5 + 0.49); uv.setXY(2, cx * 0.5 + 0.01, cy * 0.5 + 0.01); uv.setXY(3, cx * 0.5 + 0.49, cy * 0.5 + 0.01); uv.needsUpdate = true; } };
      flashJet.userData.cell(0);
    }
    flashSprite.visible = flashSprite2.visible = flashJet.visible = false;
    vmScene.add(flashSprite, flashSprite2, flashJet);
  };
  W.setEnv = function (env) { if (vmScene) vmScene.environment = env; };
  W.resize = function (a) { if (vmCam) { vmCam.aspect = a; vmCam.updateProjectionMatrix(); } };

  const FIN = { black: [0x45484e, 0x2a2b2e], tan: [0x45484e, 0x8a7a5a], steel: [0x9a9da2, 0x333333], wood: [0x45484e, null], brass: [0xa88850, 0x5a3a24], gold: [0xffcf40, 0x2c1016], olive: [0x4c5052, 0x565c3c], bone: [0xc8bca0, 0x3a3028], rust: [0x6a4a36, 0x3a2a20] };
  // The iron sights as they are looked through: the top of the front post, the middle of the rear sight's hole (or, where it is a
  // notch, the top of its ears) and the eye lie in one line, and that line goes through the middle of the screen. The guns were
  // reshaped and their sights no longer stood where the old numbers said: so the line is taken from the shapes themselves. The rear
  // sight is moved up or down to the height of the front one, and the gun is held with the post's top just under the point of aim.
  function alignIrons(g, M) {
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), t = new THREE.Vector3(), P3 = [];
    for (const o of M.irons) { if (!o || !o.geometry) continue; const ps = o.geometry.attributes.position; for (let i = 0; i < ps.count; i++) { t.fromBufferAttribute(ps, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); P3.push([t.x, t.y, t.z, o, i]); } }
    if (!P3.length) return;
    let z0 = 1e9, z1 = -1e9; for (const q of P3) { if (q[2] < z0) z0 = q[2]; if (q[2] > z1) z1 = q[2]; }
    // (the post's top: the highest point of the front sight on the gun's centre line - the ears that guard it stand higher, to either side)
    const F = P3.filter((q) => q[2] < z0 + 0.03); let yF = -1e9, fw = 0; for (const q of F) fw = Math.max(fw, Math.abs(q[0]));
    for (const q of F) if (Math.abs(q[0]) < Math.max(0.0022, fw * 0.25) && q[1] > yF) yF = q[1];
    if (yF < -1e8) for (const q of F) if (q[1] > yF) yF = q[1];
    if (z1 - z0 > 0.06) {
      const R = P3.filter((q) => q[2] > z1 - 0.03); let xw = 0, yTop = -1e9; for (const q of R) { xw = Math.max(xw, Math.abs(q[0])); if (q[1] > yTop) yTop = q[1]; }
      const ys = R.filter((q) => Math.abs(q[0]) < Math.max(0.002, xw * 0.2)).map((q) => q[1]).sort((a, b) => a - b);
      let gap = 0, mid = yTop; for (let i = 0; i + 1 < ys.length; i++) if (ys[i + 1] - ys[i] > gap) { gap = ys[i + 1] - ys[i]; mid = (ys[i + 1] + ys[i]) / 2; }
      const dy = yF - (gap > 0.004 ? mid : yTop);   // (a hole in it: its middle; a notch: the top of its ears)
      if (Math.abs(dy) > 0.0004 && Math.abs(dy) < 0.04) {
        const byMesh = new Map(); for (const q of R) { let a = byMesh.get(q[3]); if (!a) byMesh.set(q[3], a = []); a.push(q[4]); }
        for (const [o, idx] of byMesh) {
          if (idx.length === o.geometry.attributes.position.count) { o.position.y += dy; continue; }   // (the whole of this part is the rear sight)
          const key = 'al' + dy.toFixed(4), src = o.geometry; let ng = src.userData[key];              // (front and rear in one piece: a copy of it with the rear lifted, made once)
          if (!ng) { ng = src.clone(); const ps = ng.attributes.position; for (const i of idx) ps.setY(i, ps.getY(i) + dy); ps.needsUpdate = true; ng.computeBoundingSphere(); ng.computeBoundingBox(); src.userData[key] = ng; }
          o.geometry = ng;
        }
      }
    }
    M.sightY = yF; M.ironY = yF; M.ironsAligned = true;
  }
  // ---- where a part meets the gun. The guns were given new shapes, and the places their parts are fitted to were still numbers taken
  // from the old ones: a grip hung in the air under the fore-end, a butt pad stood behind the stock, bands ran round a magazine that was
  // not there. So such a place is read from the shape itself, once for each shape, and kept (SEAT). reach: how far the triangles of these
  // meshes go along an axis (ax: 0 x, 1 y, 2 z; dir: 1 or -1) inside the window from the corner lo to the corner hi, in the gun's own
  // measure; null where there is nothing of them ----
  const SEAT = new Map(), ID4 = new THREE.Matrix4(), CLP = [new Float64Array(36), new Float64Array(36)];
  const seatOf = (key, f) => { let v = SEAT.get(key); if (v === undefined) SEAT.set(key, v = f()); return v; };
  function reach(list, lo, hi, ax, dir) {
    let best = null;
    for (const o of list) {
      const geo = o.geometry, ps = geo && geo.attributes.position; if (!ps) continue;
      const a = ps.array, ix = geo.index && geo.index.array, n = ix ? geo.index.count : ps.count, e = o.matrixWorld.elements;
      for (let i = 0; i + 2 < n; i += 3) {
        let P = CLP[0], Q = CLP[1], c = 3;
        for (let j = 0; j < 3; j++) { const q = (ix ? ix[i + j] : i + j) * 3, x = a[q], y = a[q + 1], z = a[q + 2]; for (let k = 0; k < 3; k++) P[j * 3 + k] = e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k]; }
        for (let k = 0; k < 3 && c; k++) if ((P[k] < lo[k] && P[3 + k] < lo[k] && P[6 + k] < lo[k]) || (P[k] > hi[k] && P[3 + k] > hi[k] && P[6 + k] > hi[k])) c = 0;
        if (!c || (best !== null && Math.max(P[ax] * dir, P[3 + ax] * dir, P[6 + ax] * dir) <= best * dir)) continue;
        for (let f = 0; f < 6 && c; f++) {
          // (cut to the window, one face of it after another)
          const k = f >> 1, s = f & 1 ? -1 : 1, w = (f & 1 ? hi[k] : lo[k]) * s; let m = 0;
          for (let j = 0; j < c; j++) {
            const p = j * 3, q = ((j + 1) % c) * 3, u = P[p + k] * s - w, v = P[q + k] * s - w;
            if (u >= 0) { for (let r = 0; r < 3; r++) Q[m * 3 + r] = P[p + r]; m++; }
            if ((u >= 0) !== (v >= 0)) { const t = u / (u - v); for (let r = 0; r < 3; r++) Q[m * 3 + r] = P[p + r] + (P[q + r] - P[p + r]) * t; m++; }
          }
          const T = P; P = Q; Q = T; c = m;
        }
        for (let j = 0; j < c; j++) { const v = P[j * 3 + ax]; if (best === null || (v - best) * dir > 0) best = v; }
      }
    }
    return best;
  }
  function buildGun(def, atts, showHands) {
    const g = new THREE.Group();
    const isLeg = (def.base || def).rarity === 'legendary' || def.rarity === 'mythic' || !!def.mythic; // (a gun raised by the whetstone keeps its own look)
    const fin = FIN[def.finish] || FIN.black;
    const metal = mats.gun.clone(); metal.color.setHex(fin[0]);
    const poly = fin[1] === null ? mats.wood : mats.poly.clone(); if (fin[1] !== null) poly.color.setHex(fin[1]);
    if (def.finish === 'gold' || isLeg) {
      metal.metalness = 0.9; metal.roughness = 0.42;   // (old gilt, worn: the steel's own grain under it, no light of its own to speak of)
      if (def.id === 'y_maw') { metal.color.setHex(0x241a2a); metal.emissive.setHex(0x120618); metal.emissiveIntensity = 0.2; poly.color.setHex(0x8c7036); }
      else if (def.id === 'y_storm') { metal.color.setHex(0xb8c4cc); metal.emissive.setHex(0x16303e); metal.emissiveIntensity = 0.2; poly.color.setHex(0x8c7036); }
      else if (def.id === 'd_borer') { metal.color.setHex(0x4c4a48); metal.metalness = 0.85; metal.roughness = 0.55; poly.color.setHex(0x3a2a1c); } // 対物ライフル: dull dark iron and an old dark stock, no gilt
      else if (def.id === 'm_hell') { metal.color.setHex(0x9a6428); metal.emissive.setHex(0x2c0e02); metal.emissiveIntensity = 0.22; poly.color.setHex(0x220c0a); }
      else { metal.color.setHex(0x86693a); metal.emissive.setHex(0x120a02); metal.emissiveIntensity = 0.12; poly.color.setHex(0x2a1014); poly.emissive.setHex(0x0a0204); poly.emissiveIntensity = 0.1; }
    }
    const woodOr = isLeg ? poly : (def.finish === 'wood' || def.arch === 'shotgun' || def.arch === 'crossbow' || def.arch === 'dmr' ? mats.wood : poly);
    const PG = G.Props.PG;
    // (a part is a box cut to its size with its edges rounded a little: light catches the edges, as on a thing that was machined)
    const box = (w, h, d, x, y, z, m, rx, ry, rz, parent) => { const rg = G.GFX ? G.GFX.rbox(w, h, d, Math.min(0.0035, Math.min(Math.abs(w), Math.abs(h), Math.abs(d)) * 0.2)) : null; const o = new THREE.Mesh(rg || PG.box, m || metal); if (!rg) o.scale.set(w, h, d); o.userData.box = [w, h, d]; o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); (parent || g).add(o); return o; };
    const cyl = (r, len, x, y, z, m, seg, parent) => { const o = new THREE.Mesh(seg === 8 ? PG.cyl8 : PG.cyl, m || metal); o.scale.set(r, len, r); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); (parent || g).add(o); return o; };
    const M = { muzzle: V(0, 0.03, -0.4), sightY: 0.08, mag: null, bolt: null, fore: V(0, -0.02, -0.25), grip: V(0, -0.05, 0.06), ejector: V(0.03, 0.05, 0), opticY: 0.075, opticZ: 0, railY: 0.07, ironY: 0.08, extra: [] };
    let barrels = null;
    // (the guns shaped in gfx.js as lists of parts: each is given its material here; a part may be the bolt or the magazine, ride on one of
    // them, turn with the barrels, or be the cylinder that turns)
    const GP = G.GFX && G.GFX.gunParts ? G.GFX.gunParts(def.parts || def.arch) : null;
    const putParts = () => {
      const MM = { metal, poly, steel: mats.steel, wood: mats.wood, brass: mats.brass, tank: mats.tank, coil: mats.coil, glow: mats.railGlow }, kids = [];
      for (const q of GP.parts) {
        const o = new THREE.Mesh(q.g, MM[q.m] || metal); o.position.set(q.at[0], q.at[1], q.at[2]);
        if (q.role === 'nose') { g.add(o); (M.noses = M.noses || []).push(o); } else if (q.role === 'bolt') { M.bolt = o; g.add(o); } else if (q.role === 'mag') { M.mag = o; if (q.tank) o.userData.tank = q.tank; g.add(o); } else if (q.role === 'irons') { g.add(o); (M.irons = M.irons || []).push(o); } else if (q.role === 'spin' && barrels) barrels.add(o);
        else if (q.role === 'extra') { g.add(o); M.extra.push(o); } else if (q.role === 'onbolt' || q.role === 'onmag') kids.push([q.role, o]); else if (q.role === 'tip') { g.add(o); (M.tips = M.tips || []).push(M.tip = o); } else if (q.role === 'boltTip' || q.role === 'magTip') { kids.push([q.role === 'boltTip' ? 'onbolt' : 'onmag', o]); const k = q.role === 'boltTip' ? 'tips' : 'rnds'; (M[k] = M[k] || []).push(o); } else { if (q.role === 'string') M.string = o; g.add(o); }
      }
      for (const [r, o] of kids) { const par = r === 'onbolt' ? M.bolt : M.mag; if (par) { o.position.sub(par.position); par.add(o); } else g.add(o); }
      if (GP.aim) M.aimY = GP.aim;
      if (GP.drum) { const d = new THREE.Group(); d.position.set(GP.drum.at[0], GP.drum.at[1], GP.drum.at[2]); d.rotation.x = Math.PI / 2; for (const q of GP.drum.parts) d.add(new THREE.Mesh(q.g, MM[q.m] || metal)); d.userData.spin = true; g.add(d); M.bolt = d; }
    };
    switch (GP && GP.hold ? 'own' : def.arch) {
      // (an ability's own arm that is of no kind sold: it says itself where it is held and where it fires from)
      case 'own': { putParts(); const H = GP.hold; for (const k of ['muzzle', 'fore', 'grip', 'ejector']) M[k].set(...H[k]); M.sightY = M.ironY = H.y; M.railY = H.y - 0.01; break; }
      case 'pistol': {
        // (the pistol with a shaped slide and a frame cut from one outline: gfx.js. Muzzle, grip, rail and sight line where they were)
        const PP = G.GFX && G.GFX.pistolParts ? G.GFX.pistolParts() : null;
        if (PP) {
          const part = (geo, m, parent) => { const o = new THREE.Mesh(geo, m); (parent || g).add(o); return o; };
          const sl = new THREE.Group(); sl.position.set(0, 0.035, -0.02); g.add(sl); part(PP.slide, metal, sl); part(PP.slideSteel, mats.steel, sl); if (PP.slideIrons) M.irons = [part(PP.slideIrons, metal, sl)]; M.bolt = sl;
          part(PP.frame, poly); part(PP.steel, mats.steel);
          M.mag = part(PP.mag, metal); M.mag.position.set(0, -0.07, 0.0515); M.mag.rotation.x = -0.27;   // (it stands in the grip, which leans back: along the grip's own middle)
          M.muzzle.set(0, 0.035, -0.13); M.sightY = 0.06; M.ironY = 0.06; M.railY = 0.054; M.opticZ = 0.02; M.fore.set(0, -0.06, 0.04); M.grip.set(0, -0.05, 0.05); M.ejector.set(0.02, 0.045, -0.01);
          break;
        }
        const slide = box(0.032, 0.036, 0.19, 0, 0.035, -0.02); M.bolt = slide;
        box(0.03, 0.026, 0.17, 0, 0.007, -0.015, poly);
        box(0.03, 0.1, 0.045, 0, -0.055, 0.045, poly, 0.22);
        box(0.008, 0.02, 0.03, 0, -0.013, -0.01, metal);
        cyl(0.007, 0.02, 0, 0.035, -0.12, mats.steel);
        box(0.006, 0.01, 0.006, 0, 0.058, -0.105); box(0.006, 0.012, 0.008, -0.008, 0.058, 0.065); box(0.006, 0.012, 0.008, 0.008, 0.058, 0.065);
        M.mag = box(0.026, 0.07, 0.035, 0, -0.07, 0.048, metal, 0.22);
        for (let i = 0; i < 6; i++) box(0.034, 0.03, 0.003, 0, 0.036, 0.04 + i * 0.008, mats.poly);
        box(0.002, 0.012, 0.03, 0.0165, 0.042, -0.04, mats.poly);
        box(0.031, 0.006, 0.05, 0, -0.004, -0.065, mats.poly);
        box(0.006, 0.014, 0.008, 0, 0.02, 0.078, metal, -0.4);
        M.muzzle.set(0, 0.035, -0.13); M.sightY = 0.06; M.ironY = 0.06; M.railY = 0.054; M.opticZ = 0.02; M.fore.set(0, -0.06, 0.04); M.grip.set(0, -0.05, 0.05); M.ejector.set(0.02, 0.045, -0.01);
        break;
      }
      case 'revolver': {
        // (the revolver with a frame cut from one outline, a fluted cylinder that turns, a wooden grip cut round: gfx.js)
        const RV = G.GFX && G.GFX.revolverParts ? G.GFX.revolverParts() : null;
        if (RV) {
          const part = (geo, m, parent) => { const o = new THREE.Mesh(geo, m); (parent || g).add(o); return o; };
          part(RV.metal, metal); part(RV.steel, mats.steel); part(RV.wood, mats.wood); part(RV.brass, mats.brass); if (RV.irons) M.irons = [part(RV.irons, metal)];
          const drum = new THREE.Group(); drum.position.set(0, 0.03, 0); drum.rotation.x = Math.PI / 2; g.add(drum); part(RV.drum, mats.steel, drum); part(RV.drumBrass, mats.brass, drum);
          M.bolt = drum; drum.userData.spin = true;
          M.muzzle.set(0, 0.04, -0.24); M.sightY = 0.07; M.ironY = 0.07; M.railY = 0.064; M.fore.set(0, -0.06, 0.06); M.grip.set(0, -0.05, 0.08); M.opticZ = -0.06;
          break;
        }
        cyl(0.013, 0.2, 0, 0.04, -0.13, metal); box(0.012, 0.012, 0.2, 0, 0.058, -0.13);
        const drum = cyl(0.032, 0.05, 0, 0.03, 0.0, mats.steel); M.bolt = drum; drum.userData.spin = true;
        box(0.03, 0.05, 0.09, 0, 0.03, 0.03);
        box(0.032, 0.11, 0.05, 0, -0.05, 0.075, mats.wood, 0.4);
        box(0.008, 0.02, 0.012, 0, 0.068, 0.06);
        M.muzzle.set(0, 0.04, -0.24); M.sightY = 0.07; M.ironY = 0.07; M.railY = 0.064; M.fore.set(0, -0.06, 0.06); M.grip.set(0, -0.05, 0.08); M.opticZ = -0.06;
        break;
      }
      case 'smg': {
        const AS = G.GFX && G.GFX.rifleParts ? G.GFX.rifleParts('smg') : null; // (the short make of the rifle: gfx.js; its muzzle, grip, rail and sight line where they were)
        if (AS) {
          const part = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
          part(AS.metal, metal); part(AS.poly, poly); part(AS.steel, mats.steel); if (AS.irons) M.irons = [part(AS.irons, metal)];
          M.bolt = box(0.01, 0.015, 0.05, 0.026, 0.035, 0.0, mats.steel);
          M.mag = part(AS.mag, metal); M.mag.position.set(AS.magAt[0], AS.magAt[1], AS.magAt[2]);
          M.muzzle.set(0, AS.muzzleY, AS.muzzleZ); M.sightY = 0.075; M.ironY = 0.075; M.railY = 0.06; M.fore.set(0, -0.03, -0.2); M.grip.set(0, -0.05, 0.07);
          break;
        }
        box(0.045, 0.06, 0.28, 0, 0.02, -0.02); M.bolt = box(0.01, 0.015, 0.05, 0.026, 0.035, 0.0, mats.steel);
        box(0.05, 0.045, 0.14, 0, 0.015, -0.21, poly); cyl(0.012, 0.08, 0, 0.02, -0.31);
        box(0.032, 0.1, 0.045, 0, -0.06, 0.07, poly, 0.25);
        M.mag = box(0.025, 0.14, 0.035, 0, -0.08, -0.07, metal, -0.05);
        box(0.015, 0.015, 0.2, 0, 0.0, 0.2, metal); box(0.03, 0.06, 0.02, 0, -0.02, 0.3, poly);
        box(0.03, 0.01, 0.26, 0, 0.055, -0.04, metal);
        M.muzzle.set(0, 0.02, -0.36); M.sightY = 0.075; M.ironY = 0.075; M.railY = 0.06; M.fore.set(0, -0.03, -0.2); M.grip.set(0, -0.05, 0.07);
        break;
      }
      case 'rifle': case 'burst': case 'dmr': {
        const long = def.arch === 'dmr';
        // (the rifle built from outlines, a rail of real teeth, a slotted handguard, flip-up sights: gfx.js. The muzzle, grip, rail and
        // sight line are where they were, so what is fitted to it and how it is held and aimed are unchanged)
        const AR = G.GFX && G.GFX.rifleParts ? G.GFX.rifleParts(def.arch) : null;
        if (AR) {
          const part = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
          part(AR.metal, metal); part(AR.poly, long ? mats.wood : poly); part(AR.steel, mats.steel); if (AR.irons) M.irons = [part(AR.irons, metal)];
          M.bolt = box(0.012, 0.018, 0.06, 0.03, 0.035, 0.02, mats.steel);
          M.mag = part(AR.mag, metal); M.mag.position.set(AR.magAt[0], AR.magAt[1], AR.magAt[2]);
          M.muzzle.set(0, AR.muzzleY, AR.muzzleZ); M.sightY = 0.088; M.ironY = 0.088; M.railY = 0.068; M.fore.set(0, -0.02, -0.28); M.grip.set(0, -0.06, 0.1);
          break;
        }
        box(0.05, 0.07, 0.34, 0, 0.02, 0.0);
        M.bolt = box(0.012, 0.018, 0.06, 0.03, 0.035, 0.02, mats.steel);
        box(0.056, 0.058, 0.26, 0, 0.018, -0.28, long ? mats.wood : poly);
        cyl(0.011, long ? 0.34 : 0.22, 0, 0.022, long ? -0.55 : -0.5);
        cyl(0.017, 0.05, 0, 0.022, long ? -0.71 : -0.6, metal);
        box(0.034, 0.1, 0.045, 0, -0.065, 0.1, poly, 0.3);
        M.mag = box(0.028, 0.15, 0.06, 0, -0.09, -0.06, metal, -0.15);
        box(0.042, 0.075, 0.24, 0, 0.0, 0.3, long ? mats.wood : poly); box(0.044, 0.1, 0.03, 0, -0.01, 0.42, mats.poly);
        box(0.03, 0.012, 0.36, 0, 0.062, -0.08, metal);
        box(0.008, 0.035, 0.01, 0, 0.08, -0.37); box(0.006, 0.024, 0.02, -0.01, 0.076, 0.11); box(0.006, 0.024, 0.02, 0.01, 0.076, 0.11);
        box(0.002, 0.03, 0.07, 0.026, 0.035, -0.02, mats.poly); box(0.012, 0.012, 0.025, -0.03, 0.045, 0.1, mats.steel);
        for (let i = 0; i < 5; i++) box(0.058, 0.004, 0.012, 0, 0.048, -0.2 - i * 0.045, mats.poly);
        box(0.04, 0.03, 0.05, 0, -0.035, -0.06, metal);
        if (def.arch === 'burst') { box(0.06, 0.03, 0.1, 0, -0.025, -0.15, metal); }
        M.muzzle.set(0, 0.022, long ? -0.75 : -0.64); M.sightY = 0.088; M.ironY = 0.088; M.railY = 0.068; M.fore.set(0, -0.02, -0.28); M.grip.set(0, -0.06, 0.1);
        break;
      }
      case 'sniper': {
        // (the bolt-action rifle with a stock in one piece, a round action, a tapered barrel, a bolt handle with its knob: gfx.js)
        const SN = G.GFX && G.GFX.sniperParts ? G.GFX.sniperParts() : null;
        if (SN) {
          const part = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
          part(SN.metal, metal); part(SN.steel, mats.steel); part(SN.wood, woodOr);
          M.bolt = part(SN.bolt, mats.steel); M.bolt.position.set(0.035, 0.04, 0.08);
          M.mag = part(SN.mag, metal); M.mag.position.set(0, -0.06, -0.02);
          cyl(0.017, 0.022, 0, 0.025, -0.7, metal);
          M.irons = [part(SN.irons, metal)]; M.aimY = SN.aim;
          M.muzzle.set(0, 0.025, -0.81); M.sightY = 0.088; M.ironY = 0.088; M.railY = 0.066; M.fore.set(0, -0.04, -0.28); M.grip.set(0, -0.06, 0.12);
          break;
        }
        box(0.05, 0.065, 0.3, 0, 0.02, 0.0); cyl(0.013, 0.6, 0, 0.025, -0.45); cyl(0.02, 0.06, 0, 0.025, -0.77, metal);
        box(0.06, 0.06, 0.4, 0, -0.005, -0.15, woodOr); box(0.045, 0.09, 0.3, 0, -0.01, 0.3, woodOr);
        box(0.03, 0.09, 0.04, 0, -0.07, 0.12, woodOr, 0.35);
        M.bolt = box(0.05, 0.012, 0.012, 0.035, 0.04, 0.08, mats.steel);
        M.mag = box(0.03, 0.06, 0.07, 0, -0.06, -0.02, metal);
        box(0.03, 0.012, 0.25, 0, 0.06, -0.04, metal);
        // iron sights (no scope comes with it: a scope is an attachment like on any gun): a hooded post on the barrel, a notched leaf on the receiver
        cyl(0.017, 0.022, 0, 0.025, -0.7, metal);
        M.irons = [box(0.006, 0.05, 0.008, 0, 0.062, -0.7), box(0.026, 0.006, 0.03, 0, 0.09, -0.7, metal),
          box(0.007, 0.026, 0.016, -0.01, 0.079, 0.06), box(0.007, 0.026, 0.016, 0.01, 0.079, 0.06), box(0.03, 0.008, 0.02, 0, 0.068, 0.06, metal)];
        M.muzzle.set(0, 0.025, -0.81); M.sightY = 0.088; M.ironY = 0.088; M.railY = 0.066; M.fore.set(0, -0.04, -0.28); M.grip.set(0, -0.06, 0.12);
        break;
      }
      case 'shotgun': case 'autoshotgun': {
        const auto = def.arch === 'autoshotgun';
        // (the side by side: its barrels hang on a pin and break open, gunwork.js; heads: the brass of the shell in each chamber)
        if (def.sxs && G.GFX && G.GFX.doubleParts) {
          const SD = G.GFX.doubleParts(), pin = G.GFX.SXS_PIN, bk = (M.brk = new THREE.Group()), on = (geo, m, par) => { const o = new THREE.Mesh(geo, m); (par || g).add(o); return o; };
          on(SD.metal, metal); on(SD.steel, mats.steel); on(SD.wood, woodOr);
          bk.position.set(0, pin[0], pin[1]); g.add(bk); on(SD.brkMetal, metal, bk); on(SD.brkSteel, mats.steel, bk); on(SD.brkWood, woodOr, bk);
          M.irons = [on(SD.brass, mats.brass, bk), on(SD.irons, metal, bk)]; M.aimY = SD.aim; M.heads = SD.heads.map((q) => on(q, mats.brass, bk));
          M.muzzle.set(0, 0.04, -0.625); M.sightY = 0.065; M.ironY = 0.065; M.railY = 0.058; M.fore.set(0, -0.03, -0.27); M.grip.set(0, -0.06, 0.1);
          break;
        }
        // (the shotgun with a shaped receiver, a ribbed barrel over its tube, a sliding fore-end, a one-piece stock: gfx.js)
        const SG = G.GFX && G.GFX.shotgunParts ? G.GFX.shotgunParts(auto) : null;
        if (SG) {
          const part = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
          part(SG.metal, metal); part(SG.steel, mats.steel); part(SG.wood, woodOr); M.irons = [part(SG.brass, mats.brass), part(SG.irons, metal)]; M.aimY = SG.aim;   // (the bead, the notch)
          if (!auto) { M.bolt = part(SG.pump, woodOr); M.bolt.position.set(0, 0.0, -0.28); }
          else { box(0.056, 0.06, 0.24, 0, 0.02, -0.25, poly); M.mag = cyl(0.06, 0.07, 0, -0.07, -0.08, metal); M.mag.rotation.set(0, 0, Math.PI / 2); }
          M.muzzle.set(0, 0.04, -0.63); M.sightY = 0.065; M.ironY = 0.065; M.railY = 0.058; M.fore.set(0, -0.03, -0.28); M.grip.set(0, -0.06, 0.1);
          break;
        }
        box(0.05, 0.07, 0.24, 0, 0.02, 0.0);
        cyl(0.017, 0.52, 0, 0.04, -0.36);
        if (!auto) { cyl(0.014, 0.42, 0, 0.0, -0.32, mats.steel); M.bolt = box(0.055, 0.05, 0.14, 0, 0.0, -0.28, woodOr); }
        else { box(0.056, 0.06, 0.24, 0, 0.02, -0.25, poly); M.mag = cyl(0.06, 0.07, 0, -0.07, -0.08, metal); M.mag.rotation.set(0, 0, Math.PI / 2); }
        box(0.034, 0.1, 0.045, 0, -0.065, 0.1, woodOr, 0.3);
        box(0.045, 0.08, 0.26, 0, -0.005, 0.28, woodOr);
        box(0.008, 0.012, 0.008, 0, 0.062, -0.6, mats.brass);
        M.muzzle.set(0, 0.04, -0.63); M.sightY = 0.065; M.ironY = 0.065; M.railY = 0.058; M.fore.set(0, -0.03, -0.28); M.grip.set(0, -0.06, 0.1);
        break;
      }
      case 'lmg': {
        // (the machine gun with a shaped receiver, a rail on its feed cover, a slotted guard, a bipod, the box with its belt: gfx.js)
        const LM = G.GFX && G.GFX.lmgParts ? G.GFX.lmgParts() : null;
        if (LM) {
          const part = (geo, m, parent) => { const o = new THREE.Mesh(geo, m); (parent || g).add(o); return o; };
          part(LM.metal, metal); part(LM.poly, poly); part(LM.steel, mats.steel); if (LM.irons) M.irons = [part(LM.irons, metal)];
          M.mag = part(LM.mag, metal); M.mag.position.set(0.03, -0.07, -0.04); part(LM.belt, mats.brass, M.mag);
          M.bolt = box(0.012, 0.02, 0.04, 0.04, 0.04, 0.02, mats.steel);
          M.muzzle.set(0, 0.025, -0.82); M.opticZ = -0.1; M.sightY = 0.107; M.ironY = 0.107; M.railY = 0.092; M.fore.set(0, -0.03, -0.3); M.grip.set(0, -0.06, 0.12);
          break;
        }
        box(0.07, 0.09, 0.36, 0, 0.02, 0.0); box(0.06, 0.07, 0.3, 0, 0.02, -0.32, poly);
        cyl(0.014, 0.3, 0, 0.025, -0.6); cyl(0.022, 0.06, 0, 0.025, -0.78);
        M.mag = box(0.09, 0.1, 0.1, 0.03, -0.07, -0.04, metal);
        box(0.036, 0.1, 0.05, 0, -0.07, 0.12, poly, 0.3);
        box(0.05, 0.09, 0.26, 0, 0.0, 0.32, poly);
        box(0.012, 0.05, 0.12, 0, 0.1, -0.1, metal);
        box(0.008, 0.12, 0.008, 0.02, -0.07, -0.55, metal, 0.6); box(0.008, 0.12, 0.008, -0.02, -0.07, -0.55, metal, 0.6);
        M.bolt = box(0.012, 0.02, 0.04, 0.04, 0.04, 0.02, mats.steel);
        M.muzzle.set(0, 0.025, -0.82); M.opticZ = -0.1; M.sightY = 0.135; M.ironY = 0.135; M.railY = 0.13; M.fore.set(0, -0.03, -0.3); M.grip.set(0, -0.06, 0.12);
        break;
      }
      case 'minigun': {
        barrels = new THREE.Group(); barrels.position.set(0, 0, -0.35); g.add(barrels);
        if (GP) { putParts(); M.muzzle.set(0, 0.0, -0.74); M.opticZ = 0.05; M.sightY = 0.2; M.ironY = 0.2; M.railY = 0.18; M.fore.set(0, 0.17, 0.05); M.grip.set(0, -0.05, 0.3); break; }
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cyl(0.011, 0.55, Math.cos(a) * 0.035, Math.sin(a) * 0.035, -0.1, mats.steel, 8, barrels); }
        cyl(0.055, 0.03, 0, 0, -0.32, metal, 16, barrels); cyl(0.055, 0.03, 0, 0, 0.1, metal, 16, barrels);
        cyl(0.07, 0.24, 0, 0, 0.12, metal); box(0.14, 0.12, 0.18, 0, -0.02, 0.28, poly);
        box(0.02, 0.1, 0.02, 0, 0.12, 0.05, metal); box(0.02, 0.02, 0.15, 0, 0.17, 0.05, poly);
        M.mag = box(0.12, 0.14, 0.12, 0.1, -0.12, 0.25, metal);
        cyl(0.06, 0.2, 0, 0, -0.1, metal); // the housing reaches the barrel cluster (there used to be a gap between them)
        M.muzzle.set(0, 0.0, -0.74); M.opticZ = 0.05; M.sightY = 0.2; M.ironY = 0.2; M.railY = 0.18; M.fore.set(0, 0.17, 0.05); M.grip.set(0, -0.05, 0.3);
        break;
      }
      case 'crossbow': {
        if (GP) { putParts(); M.muzzle.set(0, 0.045, -0.5); M.sightY = 0.08; M.ironY = 0.08; M.railY = 0.04; M.fore.set(0, -0.03, -0.2); M.grip.set(0, -0.06, 0.08); break; }
        box(0.04, 0.05, 0.6, 0, 0.0, -0.1, mats.wood);
        box(0.6, 0.02, 0.03, 0, 0.02, -0.38, metal, 0, 0, 0);
        const limbL = box(0.32, 0.018, 0.025, -0.16, 0.02, -0.36, metal, 0, -0.25); const limbR = box(0.32, 0.018, 0.025, 0.16, 0.02, -0.36, metal, 0, 0.25);
        box(0.6, 0.004, 0.004, 0, 0.03, -0.27, mats.poly);
        M.bolt = box(0.012, 0.012, 0.5, 0, 0.045, -0.2, mats.wood); box(0.02, 0.02, 0.06, 0, 0.045, -0.47, mats.steel);
        box(0.034, 0.1, 0.045, 0, -0.06, 0.08, mats.wood, 0.3); box(0.045, 0.08, 0.2, 0, -0.01, 0.28, mats.wood);
        M.muzzle.set(0, 0.045, -0.5); M.sightY = 0.08; M.ironY = 0.08; M.railY = 0.04; M.fore.set(0, -0.03, -0.2); M.grip.set(0, -0.06, 0.08);
        break;
      }
      case 'rocket': {
        if (GP) { putParts(); M.muzzle.set(0, def.parts ? 0.04 : 0.03, def.parts ? -0.54 : -0.7); M.sightY = 0.11; M.ironY = 0.11; M.railY = 0.1; M.fore.set(0, -0.06, -0.25); M.grip.set(0, -0.06, 0.0); break; }
        cyl(0.062, 0.95, 0, 0.03, -0.15, poly); cyl(0.07, 0.06, 0, 0.03, -0.6, metal); cyl(0.07, 0.06, 0, 0.03, 0.3, metal);
        box(0.03, 0.1, 0.045, 0, -0.08, 0.0, poly, 0.3); box(0.03, 0.1, 0.045, 0, -0.08, -0.25, poly, 0.1);
        box(0.03, 0.05, 0.06, -0.075, 0.08, -0.1, metal);
        M.bolt = new THREE.Mesh(PG.cone, metal); M.bolt.scale.set(0.05, 0.12, 0.05); M.bolt.rotation.x = -Math.PI / 2; M.bolt.position.set(0, 0.03, -0.66); g.add(M.bolt);
        M.muzzle.set(0, 0.03, -0.7); M.sightY = 0.11; M.ironY = 0.11; M.railY = 0.1; M.fore.set(0, -0.06, -0.25); M.grip.set(0, -0.06, 0.0);
        break;
      }
      case 'gl': {
        if (GP) { putParts(); M.muzzle.set(0, 0.03, -0.39); M.sightY = 0.1; M.ironY = 0.1; M.railY = 0.075; M.fore.set(0, -0.06, -0.2); M.grip.set(0, -0.07, 0.12); break; }
        cyl(0.03, 0.26, 0, 0.03, -0.25); const drum = cyl(0.07, 0.12, 0, 0.0, -0.03, metal); M.bolt = drum; drum.userData.spin = true;
        box(0.05, 0.06, 0.2, 0, 0.04, 0.05); box(0.034, 0.1, 0.045, 0, -0.08, 0.12, poly, 0.3); box(0.04, 0.07, 0.2, 0, 0.0, 0.3, poly);
        M.muzzle.set(0, 0.03, -0.39); M.sightY = 0.1; M.ironY = 0.1; M.railY = 0.075; M.fore.set(0, -0.06, -0.2); M.grip.set(0, -0.07, 0.12);
        break;
      }
      case 'carbine': putParts(); M.muzzle.set(0, 0.03, -0.47); M.sightY = 0.1055; M.ironY = 0.1055; M.railY = 0.0725; M.fore.set(0, -0.024, -0.255); M.grip.set(0, -0.065, 0.09); break; // (js/carbine.js)
      case 'flame': {
        if (GP) { putParts(); M.muzzle.set(0, 0.03, -0.56); M.sightY = 0.09; M.ironY = 0.09; M.railY = 0.06; M.fore.set(0, -0.05, -0.28); M.grip.set(0, -0.06, 0.12); { const pilot = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.flame1 || G.Tex.spr.flame, color: 0x7aaaff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); pilot.scale.setScalar(0.04); pilot.position.set(0, 0.0, -0.57); g.add(pilot); M.extra.push(pilot); } break; }
        box(0.05, 0.07, 0.3, 0, 0.02, 0); cyl(0.02, 0.36, 0, 0.03, -0.33, metal); cyl(0.03, 0.05, 0, 0.03, -0.52, mats.brass);
        M.mag = cyl(0.05, 0.3, 0, -0.07, -0.12, mats.tank);
        box(0.034, 0.1, 0.045, 0, -0.08, 0.12, poly, 0.3); box(0.04, 0.07, 0.2, 0, 0.0, 0.3, poly);
        M.muzzle.set(0, 0.03, -0.56); M.sightY = 0.09; M.ironY = 0.09; M.railY = 0.06; M.fore.set(0, -0.05, -0.28); M.grip.set(0, -0.06, 0.12);
        const pilot = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.flame1 || G.Tex.spr.flame, color: 0x7aaaff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        pilot.scale.setScalar(0.04); pilot.position.set(0, 0.0, -0.57); g.add(pilot); M.extra.push(pilot);
        break;
      }
      case 'rail': {
        if (GP) { putParts(); M.muzzle.set(0, 0.02, -0.78); M.sightY = 0.1; M.ironY = 0.1; M.railY = 0.065; M.fore.set(0, -0.04, -0.3); M.grip.set(0, -0.07, 0.1); break; }
        box(0.07, 0.08, 0.5, 0, 0.02, -0.1); for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(PG.torus, mats.coil); r.scale.set(0.045, 0.045, 0.06); r.position.set(0, 0.02, -0.25 - i * 0.08); g.add(r); }
        box(0.02, 0.02, 0.5, 0.025, 0.02, -0.5, mats.railGlow); box(0.02, 0.02, 0.5, -0.025, 0.02, -0.5, mats.railGlow);
        box(0.034, 0.1, 0.045, 0, -0.08, 0.1, poly, 0.3); box(0.045, 0.09, 0.22, 0, 0.0, 0.3, poly);
        M.mag = box(0.04, 0.06, 0.08, 0, -0.06, -0.05, mats.railGlow);
        M.muzzle.set(0, 0.02, -0.78); M.sightY = 0.1; M.ironY = 0.1; M.railY = 0.065; M.fore.set(0, -0.04, -0.3); M.grip.set(0, -0.07, 0.1);
        break;
      }
      case 'nail': {
        if (GP) { putParts(); M.muzzle.set(0, 0.03, -0.34); M.sightY = 0.1; M.ironY = 0.1; M.railY = 0.085; M.fore.set(0, 0.07, -0.12); M.grip.set(0, -0.07, 0.12); break; }
        box(0.06, 0.1, 0.28, 0, 0.02, 0); cyl(0.012, 0.18, 0, 0.03, -0.24); M.mag = cyl(0.05, 0.03, 0, 0.0, -0.05, metal); M.mag.rotation.set(0, 0, Math.PI / 2);
        box(0.034, 0.1, 0.045, 0, -0.08, 0.12, poly, 0.3); box(0.03, 0.03, 0.2, 0, 0.07, -0.05, metal);
        M.muzzle.set(0, 0.03, -0.34); M.sightY = 0.1; M.ironY = 0.1; M.railY = 0.085; M.fore.set(0, 0.07, -0.12); M.grip.set(0, -0.07, 0.12);
        break;
      }
      case 'harpoon': {
        if (GP) { putParts(); M.muzzle.set(0, 0.03, -0.7); M.sightY = 0.08; M.ironY = 0.08; M.railY = 0.06; M.fore.set(0, -0.03, -0.3); M.grip.set(0, -0.06, 0.08); break; }
        cyl(0.03, 0.5, 0, 0.03, -0.2, metal); M.bolt = box(0.012, 0.012, 0.5, 0, 0.03, -0.42, mats.steel);
        const tip = new THREE.Mesh(PG.cone, mats.steel); tip.scale.set(0.025, 0.08, 0.025); tip.rotation.x = -Math.PI / 2; tip.position.set(0, 0.03, -0.71); g.add(tip); M.extra.push(tip);
        box(0.034, 0.1, 0.045, 0, -0.07, 0.08, mats.wood, 0.3); box(0.045, 0.08, 0.24, 0, 0.0, 0.25, mats.wood);
        M.muzzle.set(0, 0.03, -0.7); M.sightY = 0.08; M.ironY = 0.08; M.railY = 0.06; M.fore.set(0, -0.03, -0.3); M.grip.set(0, -0.06, 0.08);
        break;
      }
      case 'tesla': {
        if (GP) { putParts(); M.muzzle.set(0, 0.03, -0.48); M.sightY = 0.09; M.ironY = 0.09; M.railY = 0.065; M.fore.set(0, -0.05, -0.25); M.grip.set(0, -0.07, 0.12); break; }
        box(0.06, 0.08, 0.3, 0, 0.02, 0); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(PG.torus, mats.coil); r.scale.set(0.04, 0.04, 0.08); r.position.set(0, 0.03, -0.2 - i * 0.07); g.add(r); }
        cyl(0.012, 0.3, 0, 0.03, -0.3, mats.brass); const ball = new THREE.Mesh(PG.sph, mats.railGlow); ball.scale.setScalar(0.025); ball.position.set(0, 0.03, -0.46); g.add(ball);
        M.mag = cyl(0.03, 0.12, 0.05, 0.0, 0.02, mats.brass);
        box(0.034, 0.1, 0.045, 0, -0.08, 0.12, poly, 0.3); box(0.04, 0.07, 0.2, 0, 0.0, 0.3, poly);
        M.muzzle.set(0, 0.03, -0.48); M.sightY = 0.09; M.ironY = 0.09; M.railY = 0.065; M.fore.set(0, -0.05, -0.25); M.grip.set(0, -0.07, 0.12);
        break;
      }
    }
    let legN0 = 1e9; if (isLeg) {
      legN0 = g.children.length;
      const gBright = new THREE.MeshStandardMaterial({ color: 0x8e7238, metalness: 0.95, roughness: 0.46, emissive: 0x140c02, emissiveIntensity: 0.15 });
      const gRoyal = new THREE.MeshStandardMaterial({ color: 0x64502a, metalness: 0.95, roughness: 0.52, emissive: 0x0e0802, emissiveIntensity: 0.12 });
      const cHex = def.id === 'y_maw' ? 0xe830ff : def.id === 'y_echo' ? 0x58f8ff : (def.id === 'y_storm' || def.trait === 'shock' || def.trait === 'chainHit') ? 0x50e4ff : (def.trait === 'incendiary' || def.trait === 'explosiveRounds' || def.trait === 'cluster') ? 0xff4014 : def.trait === 'lifesteal' ? 0xff1840 : def.id === 'c_sylv' ? 0x40ff88 : 0xff2818;
      const dull = (c, sat, lit) => { const k = new THREE.Color(c), h = {}; k.getHSL(h, THREE.SRGBColorSpace); return k.setHSL(h.h, Math.min(h.s, sat), Math.min(h.l, lit), THREE.SRGBColorSpace); };   // (as the eye sees them, not in the light's own measure)
      const gCore = new THREE.MeshStandardMaterial({ color: dull(cHex, 0.55, 0.14), metalness: 0.3, roughness: 0.36, emissive: new THREE.Color(cHex).multiplyScalar(0.3), emissiveIntensity: 0.03 });   // (enamel let into the gilt: dark, its colour only where the light catches it)
      const crest = (x, y, z, sc) => {
        const bz = new THREE.Mesh(PG.oct, gBright); bz.scale.set(0.018 * sc, 0.008 * sc, 0.018 * sc); bz.rotation.z = Math.PI / 2; bz.position.set(x, y, z); g.add(bz);
        const gm = new THREE.Mesh(PG.oct3, gCore); gm.scale.set(0.010 * sc, 0.013 * sc, 0.013 * sc); gm.position.set(x, y, z); g.add(gm);
      };
      const fang = (x, y, z, r, len, rx, ry, rz, m) => { const c = new THREE.Mesh(PG.cone, m || gBright); c.scale.set(r, len, r); c.position.set(x, y, z); c.rotation.set(rx || 0, ry || 0, rz || 0); g.add(c); return c; };
      switch (def.arch) {
        case 'pistol': {
          box(0.036, 0.014, 0.18, 0, 0.014, -0.025, gBright);
          box(0.028, 0.024, 0.075, 0, 0.008, -0.105, gRoyal);
          for (const sx of [-1, 1]) {
            box(0.007, 0.012, 0.16, sx * 0.019, 0.034, -0.025, gBright, 0, sx * 0.06, 0);
            box(0.006, 0.010, 0.06, sx * 0.018, 0.010, -0.10, gCore);
            crest(sx * 0.017, -0.05, 0.045, 0.85);
          }
          break;
        }
        case 'revolver': {
          box(0.026, 0.032, 0.21, 0, 0.024, -0.13, gRoyal);
          box(0.018, 0.014, 0.22, 0, 0.060, -0.12, gBright);
          for (const sx of [-1, 1]) {
            box(0.008, 0.016, 0.19, sx * 0.016, 0.038, -0.13, gBright, 0, sx * 0.06, 0);
            box(0.006, 0.010, 0.15, sx * 0.016, 0.022, -0.13, gCore);
            crest(sx * 0.018, 0.03, 0.035, def.mythic ? 1.15 : 0.9);
          }
          for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; cyl(0.007, 0.054, Math.cos(a) * 0.028, 0.03 + Math.sin(a) * 0.028, 0, gBright, 8, M.bolt ? M.bolt.parent : g); }
          if (def.id === 'y_midas') {
            fang(0, 0.012, -0.25, 0.010, 0.055, -Math.PI / 2, 0, 0, gBright);
            for (const sx of [-1, 1]) for (const z of [-0.08, -0.15, -0.21]) box(0.010, 0.012, 0.018, sx * 0.018, 0.048, z, gBright, -0.35, 0, -sx * 0.35);
          }
          break;
        }
        case 'smg': {
          for (const sx of [-1, 1]) {
            box(0.012, 0.032, 0.28, sx * 0.028, 0.024, -0.08, gBright, 0, sx * 0.08, 0);
            box(0.14, 0.012, 0.036, sx * 0.075, 0.045, -0.04, gBright, 0.15, sx * 0.38, sx * 0.28);
            box(0.11, 0.008, 0.022, sx * 0.09, 0.052, -0.01, gCore, 0.18, sx * 0.45, sx * 0.32);
            box(0.008, 0.014, 0.18, sx * 0.030, 0.018, -0.14, gCore);
            crest(sx * 0.026, 0.018, 0.02, 1.05);
          }
          box(0.036, 0.028, 0.18, 0, -0.016, -0.21, gBright, 0.15, 0, 0);
          fang(0, 0.02, -0.37, 0.016, 0.08, -Math.PI / 2, 0, 0, gCore);
          fang(0, -0.01, -0.35, 0.012, 0.08, -Math.PI / 2, 0, 0, gBright);
          break;
        }
        case 'rifle': case 'burst': case 'dmr': {
          const long = def.arch === 'dmr';
          for (const sx of [-1, 1]) {
            box(0.014, 0.034, 0.38, sx * 0.030, 0.022, -0.12, gBright, 0, sx * 0.06, 0);
            box(0.012, 0.022, 0.30, sx * 0.036, 0.048, -0.10, gRoyal, 0.12, sx * 0.14, sx * 0.38);
            box(0.010, 0.016, 0.28, sx * 0.033, 0.018, -0.24, gCore);
            crest(sx * 0.030, 0.016, 0.02, 1.25);
          }
          box(0.038, 0.032, 0.24, 0, -0.022, -0.26, gRoyal, 0.14, 0, 0);
          box(0.050, 0.026, 0.22, 0, 0.022, 0.30, gBright, -0.08, 0, 0);
          box(0.048, 0.024, 0.20, 0, -0.022, 0.30, gRoyal);
          if (def.id === 'a_oath') {
            // Sword of the Oath: winged golden crossguard & broad luminous sword-bayonet beneath the barrel
            box(0.14, 0.018, 0.026, 0, -0.010, -0.38, gBright);
            box(0.010, 0.032, 0.32, 0, -0.018, -0.52, new THREE.MeshStandardMaterial({ color: 0xfff8e0, metalness: 0.45, roughness: 0.10, emissive: 0xffdf80, emissiveIntensity: 1.1 }));
            fang(0, -0.018, -0.71, 0.016, 0.09, -Math.PI / 2, 0, 0, gBright);
          } else if (def.id === 'b_tempest') {
            // Tempest: crackling storm-coils & swept thunder-fins
            for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(PG.torus, i % 2 ? gCore : gBright); r.scale.set(0.046, 0.046, 0.06); r.position.set(0, 0.020, -0.28 - i * 0.085); g.add(r); }
            for (const sx of [-1, 1]) box(0.18, 0.014, 0.034, sx * 0.09, 0.032, -0.26, gCore, 0, sx * 0.38, sx * 0.18);
          } else if (def.id === 'd_saint') {
            // Saint's Judgement: floating golden cathedral halo & seraph wings
            const halo = new THREE.Mesh(PG.torus, gBright); halo.scale.set(0.052, 0.052, 0.065); halo.position.set(0, 0.012, -0.28); g.add(halo);
            for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(PG.torus, i === 1 ? gCore : gBright); r.scale.set(0.032, 0.032, 0.05); r.position.set(0, 0.018, -0.42 - i * 0.11); g.add(r); }
            for (const sx of [-1, 1]) box(0.20, 0.016, 0.036, sx * 0.10, 0.034, -0.22, gBright, 0, sx * 0.34, sx * 0.22);
          } else if (def.id === 'y_echo') {
            // Mythic Aria of Echoes: twin cantilevered golden tuning-fork blades & spectral harmonic rings
            for (const sx of [-1, 1]) {
              box(0.014, 0.014, 0.40, sx * 0.024, 0.046, -0.40, gBright);   // (all of it stops short of the muzzle)
              box(0.010, 0.010, 0.36, sx * 0.020, 0.040, -0.41, gCore);
            }
            box(0.022, 0.014, 0.40, 0, -0.020, -0.40, gBright);
            for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(PG.torus, gCore); r.scale.set(0.044, 0.044, 0.055); r.position.set(0, 0.016, -0.34 - i * 0.115); g.add(r); }
          }
          break;
        }
        case 'sniper': {
          for (const sx of [-1, 1]) {
            box(0.014, 0.034, 0.46, sx * 0.032, 0.014, -0.14, gBright, 0, sx * 0.05, 0);
            box(0.012, 0.022, 0.34, sx * 0.038, 0.038, -0.12, gRoyal, 0.10, sx * 0.12, sx * 0.35);
            box(0.010, 0.016, 0.36, sx * 0.035, 0.014, -0.22, gCore);
            crest(sx * 0.034, 0.008, 0.0, 1.3);
          }
          box(0.042, 0.030, 0.28, 0, -0.028, -0.24, gRoyal, 0.12, 0, 0);
          box(0.052, 0.028, 0.24, 0, 0.020, 0.30, gBright, -0.08, 0, 0);
          for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(PG.torus, i % 2 ? gCore : gBright); r.scale.set(0.032, 0.032, 0.045); r.position.set(0, 0.025, -0.38 - i * 0.095); g.add(r); }
          if (def.id === 'y_storm') {
            for (const sx of [-1, 1]) {
              box(0.34, 0.020, 0.038, sx * 0.17, 0.022, -0.34, gBright, 0, sx * 0.32, sx * 0.14);
              box(0.26, 0.014, 0.024, sx * 0.26, 0.036, -0.28, gCore, 0, sx * 0.48, sx * 0.20);
              box(0.30, 0.007, 0.007, sx * 0.18, 0.025, -0.16, gCore, 0, -sx * 0.38, 0);
            }
          } else {
            for (const sx of [-1, 1]) fang(sx * 0.028, 0.025, -0.78, 0.014, 0.11, -Math.PI / 2, sx * 0.22, 0, gBright);
            fang(0, -0.005, -0.76, 0.014, 0.12, -Math.PI / 2, 0, 0, gCore);
          }
          break;
        }
        case 'shotgun': case 'autoshotgun': {
          for (const sx of [-1, 1]) {
            box(0.014, 0.034, 0.40, sx * 0.030, 0.024, -0.16, gBright, 0, sx * 0.05, 0);
            box(0.012, 0.022, 0.32, sx * 0.036, 0.046, -0.14, gRoyal, 0.12, sx * 0.14, sx * 0.36);
            box(0.010, 0.016, 0.30, sx * 0.033, 0.020, -0.22, gCore);
            crest(sx * 0.032, 0.018, 0.0, 1.25);
          }
          box(0.050, 0.026, 0.22, 0, 0.020, 0.28, gBright, -0.08, 0, 0);
          if (def.id === 'y_maw') {
            const ring = new THREE.Mesh(PG.torus, gCore); ring.scale.set(0.038, 0.038, 0.06); ring.position.set(0, 0.020, -0.56); g.add(ring);
            for (let i = 0; i < 6; i++) {
              const a = i / 6 * Math.PI * 2 + Math.PI / 6;
              fang(Math.cos(a) * 0.042, 0.022 + Math.sin(a) * 0.038, -0.62, 0.014, 0.12, -Math.PI / 2 + Math.sin(a) * 0.24, -Math.cos(a) * 0.24, 0, gBright);
            }
            for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) fang(sx * 0.028, 0.052, -0.10 - i * 0.11, 0.011, 0.052, -0.50, 0, -sx * 0.42, gCore);
          } else {
            for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(PG.torus, gCore); r.scale.set(0.036, 0.036, 0.055); r.position.set(0, 0.025, -0.34 - i * 0.095); g.add(r); }
            for (const sx of [-1, 1]) fang(sx * 0.026, 0.01, -0.62, 0.013, 0.10, -Math.PI / 2, sx * 0.12, 0, gBright);
          }
          break;
        }
        case 'lmg': {
          for (const sx of [-1, 1]) {
            box(0.016, 0.038, 0.42, sx * 0.038, 0.026, -0.18, gBright, 0, sx * 0.06, 0);
            box(0.012, 0.020, 0.32, sx * 0.042, 0.026, -0.24, gCore);
            box(0.24, 0.018, 0.038, sx * 0.12, 0.028, -0.44, gBright, 0, sx * 0.35, sx * 0.12);
            box(0.20, 0.012, 0.022, sx * 0.16, 0.038, -0.40, gCore, 0, sx * 0.45, sx * 0.18);
            crest(sx * 0.040, 0.02, 0.02, 1.35);
          }
          box(0.054, 0.028, 0.22, 0, 0.025, 0.32, gBright, -0.08, 0, 0);
          break;
        }
        case 'minigun': {
          for (const z of [-0.28, -0.14, 0.0]) {
            const c = new THREE.Mesh(PG.torus, gCore); c.scale.set(0.066, 0.066, 0.09); c.position.set(0, 0, z); (barrels || g).add(c);
          }
          const sh = new THREE.Mesh(PG.oct, gBright); sh.scale.set(0.086, 0.20, 0.086); sh.rotation.x = Math.PI / 2; sh.position.set(0, 0, 0.02); g.add(sh);
          for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2;
            fang(Math.cos(a) * 0.078, Math.sin(a) * 0.078, -0.09, 0.015, 0.10, -Math.PI / 2, 0, 0, gBright);
          }
          break;
        }
        case 'crossbow': {
          for (const sx of [-1, 1]) {
            box(0.40, 0.024, 0.038, sx * 0.19, 0.026, -0.35, gBright, 0, sx * 0.28, sx * 0.10);
            box(0.32, 0.016, 0.026, sx * 0.24, 0.038, -0.29, gCore, 0, sx * 0.38, sx * 0.16);
            crest(sx * 0.026, 0.01, -0.08, 1.2);
          }
          box(0.022, 0.016, 0.54, 0, 0.034, -0.15, gCore);
          box(0.048, 0.024, 0.20, 0, 0.018, 0.28, gBright);
          break;
        }
        case 'rocket': {
          for (const z of [-0.52, -0.30, -0.05, 0.20]) {
            const r = new THREE.Mesh(PG.torus, z === -0.30 ? gCore : gBright); r.scale.set(0.076, 0.076, 0.09); r.position.set(0, 0.03, z); g.add(r);
          }
          for (let i = 0; i < 4; i++) {
            const a = i / 4 * Math.PI * 2 + Math.PI / 4;
            box(0.014, 0.052, 0.30, Math.cos(a) * 0.074, 0.03 + Math.sin(a) * 0.074, -0.42, gBright, 0, 0, -a);
          }
          if (M.bolt) M.bolt.material = gCore;
          break;
        }
        case 'gl': {
          for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2;
            cyl(0.016, 0.13, Math.cos(a) * 0.060, Math.sin(a) * 0.060, -0.03, i % 2 ? gBright : gCore);
          }
          const cRing = new THREE.Mesh(PG.torus, gBright); cRing.scale.set(0.076, 0.076, 0.08); cRing.position.set(0, 0, -0.03); g.add(cRing);
          for (const z of [-0.22, -0.35]) { const r = new THREE.Mesh(PG.torus, z === -0.35 ? gCore : gBright); r.scale.set(0.042, 0.042, 0.06); r.position.set(0, 0.03, z); g.add(r); }
          for (const sx of [-1, 1]) {
            box(0.014, 0.032, 0.26, sx * 0.036, 0.032, -0.24, gBright);
            crest(sx * 0.030, 0.04, 0.06, 1.25);
          }
          box(0.046, 0.026, 0.18, 0, 0.020, 0.30, gBright, -0.08, 0, 0);
          break;
        }
        case 'carbine': {
          // (y_hasso, the leap from boat to boat: the tube is a hull. Its strakes of gilt lie along each flank over red lacquer and rise past the
          // mouth to two prows; the body is plated with the same lacquer in a gilt edge, eight studs along it; gilt on the magazine's foot and the stock)
          const lac = new THREE.MeshStandardMaterial({ color: 0x5e1712, metalness: 0.25, roughness: 0.34, emissive: 0x200402, emissiveIntensity: 0.12 });
          for (const sx of [-1, 1]) {
            box(0.006, 0.034, 0.262, sx * 0.0405, 0.028, -0.292, lac);
            for (let i = 0; i < 4; i++) box(0.0075, 0.0085, 0.3 + i * 0.012, sx * (0.0405 + Math.sin(i * 0.8) * 0.0045), 0.008 + i * 0.0132, -0.302 - i * 0.004, i % 2 ? gRoyal : gBright, 0, 0, sx * (0.3 - i * 0.2));
            for (let i = 0; i < 4; i++) fang(sx * (0.0435 - i * 0.0012), 0.047 + i * i * 0.0052, -0.452 - i * 0.021, 0.0125 - i * 0.0018, 0.075, -Math.PI / 2 + 0.24 + i * 0.27, 0, 0, i === 3 ? gBright : i % 2 ? gRoyal : gBright);
            box(0.0032, 0.047, 0.076, sx * 0.0296, 0.03, 0.078, lac); for (const h of [0.0555, 0.0045]) box(0.0048, 0.005, 0.25, sx * 0.0298, h, -0.012, gBright);
            for (let i = 0; i < 8; i++) { const q = new THREE.Mesh(PG.sph, i % 2 ? gCore : gBright); q.scale.set(0.004, 0.0062, 0.0062); q.position.set(sx * 0.0452, 0.028, -0.175 - i * 0.033); g.add(q); }
            if (sx > 0) crest(0.0325, 0.031, 0.078, 1.5); // (the near flank carries two rockets there)
          }
          for (const [z, r0, m] of [[-0.168, 0.0415, gBright], [-0.4, 0.043, gBright], [-0.472, 0.0455, gBright]]) { const r = new THREE.Mesh(PG.torus, m); r.scale.set(r0, r0, 0.07); r.position.set(0, 0.03, z); g.add(r); }
          if (!atts || !atts.stock) for (const h of [0.022, -0.05]) box(0.0425, 0.007, 0.15, 0, h, 0.245, gBright, h > 0 ? 0.02 : 0.03, 0, 0);
          break;
        }
        case 'flame': {
          // (a wing folded back along each side: long feathers of gilt, one over the other, from a shoulder behind the nozzle, enamel between them)
          for (const sx of [-1, 1]) {
            const quill = (len, wd, up, out, y, m) => {
              const f = new THREE.Mesh(PG.cone, m), d = V(sx * out, up, 1).normalize(); f.scale.set(wd, len, 0.0035);
              f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0).addScaledVector(d, -d.y).normalize(), d, V(0, 1, 0).addScaledVector(d, -d.y).normalize().cross(d)));
              f.position.set(sx * 0.031, y, -0.27).addScaledVector(d, len / 2); g.add(f);
            };
            for (let i = 0; i < 5; i++) quill(0.33 - i * 0.045, 0.0125 - i * 0.0008, -0.02 + i * 0.062, 0.05 + i * 0.022, 0.018 + i * 0.006, i % 2 ? gRoyal : gBright);
            for (let i = 0; i < 4; i++) quill(0.22 - i * 0.03, 0.008, 0.012 + i * 0.062, 0.075 + i * 0.022, 0.021 + i * 0.006, gCore);
            const sh = new THREE.Mesh(PG.oct, gBright); sh.scale.set(0.012, 0.026, 0.036); sh.position.set(sx * 0.032, 0.03, -0.262); g.add(sh);
            crest(sx * 0.044, 0.03, -0.262, 0.9);
          }
          for (const z of [-0.22, -0.12, -0.02]) {
            const r = new THREE.Mesh(PG.torus, z === -0.12 ? gCore : gBright); r.scale.set(0.056, 0.056, 0.08); r.position.set(0, -0.07, z); g.add(r);
          }
          fang(0, 0.056, -0.54, 0.018, 0.09, -Math.PI / 2 + 0.2, 0, 0, gBright);
          break;
        }
        case 'rail': case 'tesla': {
          for (const sx of [-1, 1]) {
            box(0.016, 0.034, 0.40, sx * 0.040, 0.026, -0.18, gBright, 0, sx * 0.08, 0);
            box(0.012, 0.020, 0.34, sx * 0.046, 0.042, -0.16, gRoyal, 0.12, sx * 0.14, sx * 0.35);
            box(0.010, 0.016, 0.34, sx * 0.044, 0.024, -0.22, gCore);
            crest(sx * 0.038, 0.02, 0.02, 1.25);
          }
          for (let i = 0; i < 4; i++) {
            const r = new THREE.Mesh(PG.torus, i % 2 ? gCore : gBright); r.scale.set(0.056, 0.056, 0.08); r.position.set(0, 0.025, -0.22 - i * 0.09); g.add(r);
          }
          break;
        }
      }
      // (what the gilders hung on it: none of it a lamp. Each gun's own pieces - a blade, wings, a stone - were lights of white, cyan and
      // magenta; they are dulled to enamel and worn metal, with the faintest light of their colour left, and their square edges are softened)
      const seenM = new Set();
      for (let i = legN0; i < g.children.length; i++) g.children[i].traverse((o) => {
        if (!o.isMesh) return;
        if (o.geometry === PG.box && PG.rbox) o.geometry = PG.rbox;
        const m = o.material; if (!m || seenM.has(m) || !m.isMeshStandardMaterial) return; seenM.add(m);
        if (m.emissiveIntensity > 0.25) { m.color.copy(dull(m.color, 0.3, 0.3)); m.emissive.multiplyScalar(0.35); m.emissiveIntensity = 0.03; m.roughness = Math.max(m.roughness, 0.32); if (m.transparent && m.opacity < 0.9) m.opacity = Math.min(1, m.opacity + 0.3); }
      });
    }
    // ---- per-gun mount points: [y, z] of the rear of the body (stock), whether the gun has a stock of its own, half-width of the receiver,
    // barrel radius, and [y, z] of the under-barrel rail ----
    const MNT = {
      pistol: { fwd: true, rear: [0.03, 0.082], stock: false, rw: 0.017, br: 0.0095, under: [0.0, -0.088] },
      revolver: { rear: [0.03, 0.105], stock: false, rw: 0.017, br: 0.013, under: [0.02, -0.15] },
      smg: { rear: [0.0, 0.31], stock: true, rw: 0.024, br: 0.012, under: [-0.01, -0.2] },
      rifle: { rear: [0.0, 0.43], stock: true, rw: 0.026, br: 0.011, under: [-0.011, -0.28] },
      sniper: { rear: [0.0, 0.46], stock: true, rw: 0.026, br: 0.013, under: [-0.035, -0.2] },
      shotgun: { rear: [0.0, 0.41], stock: true, rw: 0.026, br: 0.017, under: [-0.025, -0.5] },
      lmg: { rear: [0.0, 0.45], stock: true, rw: 0.036, br: 0.014, under: [-0.015, -0.36] },
      minigun: { rear: [0.03, 0.37], stock: false, rw: 0.07, br: 0.011, nk: 0.046, under: [-0.07, 0.03] },
      crossbow: { rear: [0.0, 0.38], stock: true, rw: 0.02, br: 0.01, nl: 0.11, under: [-0.025, -0.25] },
      rocket: { rear: [0.03, 0.33], stock: false, rw: 0.062, br: 0.06, under: [-0.032, -0.45] },
      gl: { rear: [0.0, 0.4], stock: true, rw: 0.026, br: 0.03, under: [0.0, -0.29] },
      carbine: { rear: [-0.012, 0.325], stock: true, rw: 0.0285, br: 0.0345, under: [-0.024, -0.25] },
      flame: { rear: [0.0, 0.4], stock: true, rw: 0.026, br: 0.02, under: [0.0, -0.38] },
      rail: { rear: [0.0, 0.41], stock: true, rw: 0.036, br: 0.02, nk: 0.034, under: [-0.015, -0.29] },
      nail: { rear: [0.02, 0.14], stock: false, rw: 0.03, br: 0.012, under: [0.018, -0.2] },
      harpoon: { rear: [0.0, 0.37], stock: true, rw: 0.015, br: 0.03, under: [0.0, -0.3] },
      tesla: { rear: [0.0, 0.4], stock: true, rw: 0.03, br: 0.012, under: [-0.02, -0.1] },
    };
    // (a pump gun's goes on the fore-end that slides, a side by side's under the one that tips with the barrels)
    MNT.dmr = MNT.rifle; MNT.autoshotgun = MNT.shotgun; MNT.shotgun = Object.assign({}, MNT.shotgun, { under: [-0.024, -0.28] }); MNT.sxs = Object.assign({}, MNT.shotgun, { br: 0.0285, under: [-0.014, -0.26] }); MNT.burst = Object.assign({}, MNT.rifle, { under: [-0.011, -0.365] });
    // where the trigger of each gun is: [its width, y0, y1, z0, z1] (those not here have none to be seen)
    const TRG = { carbine: [0.006, -0.0425, -0.013, 0.035, 0.049], pistol: [0.006, -0.034, -0.012, -0.036, -0.021], revolver: [0.006, -0.032, -0.012, -0.004, 0.009], smg: [0.0072, -0.0583, -0.0312, -0.0183, -0.0064], rifle: [0.0083, -0.0678, -0.0368, -0.0008, 0.0128], sniper: [0.006, -0.06, -0.04, 0.04, 0.05], shotgun: [0.006, -0.042, -0.022, -0.006, 0.007], lmg: [0.006, -0.05, -0.03, 0.055, 0.064], crossbow: [0.006, -0.056, -0.03, 0.014, 0.03], rocket: [0.006, -0.058, -0.034, -0.036, -0.021], gl: [0.006, -0.062, -0.04, 0.075, 0.085], harpoon: [0.006, -0.06, -0.034, 0.014, 0.03] };
    TRG.burst = TRG.dmr = TRG.rifle; TRG.autoshotgun = TRG.shotgun;   // (it has a grip of its own under the fore-end: a part goes before that)
    // (where the shapes say themselves how high the line along their sights is, that is it; else it is read off them)
    if (M.irons && M.aimY) { M.sightY = M.ironY = M.aimY; M.ironsAligned = true; } else if (M.irons && M.irons.length) alignIrons(g, M);
    // (the gun as it is without its parts, for reading where they go: own() is what of it is to be seen, the magazine left out; more: other
    // things to count in)
    const nOwn = g.children.length, SK = isLeg ? def.id : def.sxs ? 'sxs' : def.arch, mag0 = M.mag;
    const own = (more, but) => {
      g.updateMatrixWorld(true); const l = [], walk = (o) => { if (!o.visible || o === mag0 || o === but) return; if (o.isMesh) l.push(o); for (const c of o.children) walk(c); };
      for (let i = 0; i < nOwn; i++) walk(g.children[i]);
      if (more) for (const o of more) walk(o);
      return l;
    };
    // ---- attachments ----
    const atop = (id) => G.ATT_BY_ID[id] && G.ATT_BY_ID[id].visual;
    if (atts.optic && G.Optics) {
      // the iron sights fold away under a sight: the thin posts standing above the rail on the gun's centre line
      for (const o of g.children) { const b = o.isMesh && o.userData.box; if (b && b[0] <= 0.012 && b[1] >= 0.015 && Math.abs(o.position.x) <= 0.015 && o.position.y + b[1] / 2 > M.railY + 0.004) o.visible = false; }
      G.Optics.build({ g, M, metal, y: M.railY, z: M.opticZ, pipMat: W.pipMaterial() }, atop(atts.optic));
      if (M.irons) for (const o of M.irons) o.visible = false; // (the iron sights fold away under a sight)
      // (and what the front one stands on - a ramp, a foot - comes off: it would stand in the sight's window)
      if (G.GFX && G.GFX.cut) g.traverse((o) => { if (o.isMesh && !(M.irons && M.irons.includes(o))) { const c = G.GFX.cut(o.geometry, ['fs']); if (c) o.geometry = c; else o.visible = false; } });
    }
    // barrel, muzzle, magazine, under-barrel, stock, trigger and ammo: each sits on the mount point of the gun it is fitted to (MNT), is built from its own
    // little parts and stays a few shades off the gun's finish so it reads as a separate piece
    const MP = MNT[def.sxs ? 'sxs' : def.arch] || MNT.rifle, bR = MP.br;
    const AM = W._attMats || (W._attMats = {
      steel2: new THREE.MeshStandardMaterial({ color: 0x7c8088, metalness: 0.75, roughness: 0.32 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x17181b, metalness: 0.5, roughness: 0.5 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd0a850, metalness: 1, roughness: 0.26 }),
      ceramic: new THREE.MeshStandardMaterial({ color: 0xe8e2d4, metalness: 0.1, roughness: 0.28 }),
      glows: {},
    });
    const glowM = (hex) => AM.glows[hex] || (AM.glows[hex] = new THREE.MeshBasicMaterial({ color: hex }));
    if (atts.optic && G.Optics) {
      // (a riser where the top of the gun is lower than the place a sight stands at, as long as the sight's foot is)
      const ry = M.railY, F = seatOf(SK + '|o|' + atop(atts.optic), () => {
        g.updateMatrixWorld(true); const s = [], lo = [-0.05, ry - 0.001, -1], hi = [0.05, ry + 0.002, 1]; for (const c of g.children.slice(nOwn)) c.traverse((o) => { if (o.isMesh) s.push(o); });
        const z0 = reach(s, lo, hi, 2, -1), z1 = reach(s, lo, hi, 2, 1); if (z0 === null) return [null];
        return [reach(own(), [-0.006, ry - 0.03, z0], [0.006, ry + 0.004, z1], 1, 1), z0, z1];
      });
      if (F[0] !== null && ry - F[0] > 0.0002) box(0.022, ry - F[0] + 0.005, F[2] - F[1] - 0.002, 0, (ry + F[0] - 0.003) / 2, (F[1] + F[2]) / 2, AM.dark);
    }
    const rod = (a, b, r, m, parent) => {
      const d = new THREE.Vector3().subVectors(b, a), len = d.length(), o = new THREE.Mesh(PG.cyl8, m || AM.steel2);
      o.scale.set(r, len, r); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); (parent || g).add(o); return o;
    };
    // (shaped in gfx.js attGeo: turned muzzle pieces with their ports, grips with swells, clamps. The boxes and rods they were stay as the fallback)
    const AGf = G.GFX && G.GFX.attGeo, attPut = (name, at, MM, r, parent) => { const d = AGf ? AGf(name, r) : null; if (!d) return false; for (const q of d) { const o = new THREE.Mesh(q.g, MM[q.m] || AM.dark); o.position.set(at.x, at.y, at.z); (parent || g).add(o); } return true; };
    // ---- barrel and muzzle: the gun's own barrel, and what is on the end of it, come off, and others made to its measure take their
    // place (gfx.js outfit). What stands near the end - a front sight, a flash hider when nothing else is put on - goes with it ----
    const nBar = g.children.length, OF = G.GFX && G.GFX.outfit ? G.GFX.outfit(def.sxs ? 'sxs' : def.arch, atts.barrel, atts.muzzle) : null;
    if (OF) {
      const GX = G.GFX, own1 = [], swap = [], rp = def.arch === 'smg' || def.arch === 'rifle' || def.arch === 'burst' || def.arch === 'dmr'; for (const c of g.children.slice(0, nOwn)) c.traverse((o) => { if (o.isMesh) own1.push(o); });
      if (OF.short && rp && GX.rifleParts) swap.push([GX.rifleParts(def.arch).metal, GX.rifleParts(def.arch, true).metal]);
      if (OF.short && def.arch === 'pistol' && GX.pistolParts) { const a = GX.pistolParts(), b = GX.pistolParts(true); for (const k of ['frame', 'steel', 'slide']) swap.push([a[k], b[k]]); }
      const go = Object.keys(OF.go).filter((k) => !OF.cut.includes(k)), marks = OF.cut.concat(go);
      for (const o of own1) {
        for (const q of swap) if (o.geometry === q[0]) o.geometry = q[1];
        const src = o.geometry, rest = GX.cut(src, marks); if (rest === src) continue;
        const l = go.map((k) => [k, GX.cut(src, [k], true)]).filter((q) => q[1]);
        if (!rest && l.length === 1 && l[0][1].attributes.position.count === src.attributes.position.count) { o.position.z -= OF.go[l[0][0]]; continue; }
        for (const [k, q] of l) { const n = new THREE.Mesh(q, o.material); n.position.copy(o.position); n.position.z -= OF.go[k]; n.visible = o.visible; o.parent.add(n); if (M.irons && M.irons.includes(o)) M.irons.push(n); }
        if (rest) o.geometry = rest; else o.visible = false;
      }
      // (what a gun of legend wears along a barrel that is a short one now is no longer than that)
      if (atts.barrel === 'b_short' && (def.arch === 'pistol' || def.arch === 'revolver' || def.arch === 'gl' || def.arch === 'carbine')) for (let i = legN0; i < nOwn; i++) {
        const o = g.children[i], q = o.userData.box, e = -OF.f1 + 0.006; if (!q) { if (o.position.z < e) o.visible = false; continue; } const f = o.position.z - q[2] / 2, b = o.position.z + q[2] / 2; if (f >= e) continue;
        if (b - e < 0.012) o.visible = false; else { o.scale.z *= (b - e) / q[2]; o.position.z = (b + e) / 2; }
      }
      if (def.arch === 'sniper' && atts.barrel) for (const o of g.children.slice(0, nOwn)) if (o.geometry === PG.cyl && o.position.z === -0.7) o.position.z -= OF.go.fs;   // (the band its front sight stands on)
      const MMb = { metal, poly: mats.poly, steel: mats.sat, brass: mats.brass, blk: mats.blk, burn: mats.burn, star: mats.star, dam: mats.dam, cera: mats.cera, glow: mats.railGlow, dark: AM.dark }, par = OF.ring && barrels ? barrels : g;
      for (const q of OF.list) { const o = new THREE.Mesh(q.g, MMb[q.m] || AM.dark); o.position.y = OF.y; par.add(o); }
      M.muzzle = V(M.muzzle.x, M.muzzle.y, -OF.mz); if (M.tip && OF.f1) M.tip.position.z -= OF.f1 - 0.47; // (the rocket carbine's nose, at the mouth of whatever barrel is on it)
      if (atts.muzzle) { const v = atop(atts.muzzle); if (v === 'supp' || v === 'supp2') M.suppressed = true; else if (v === 'flash') M.flashHider = true; }
      if (def.arch === 'flame' && M.extra[0] && M.extra[0].isSprite) M.extra[0].position.set(0, -0.0182, -0.6);   // (its pilot light goes under the nozzle, to the lip)
      if (atts.barrel === 'b_short') { if (def.arch === 'revolver') MP.under = [0.02, -0.092]; else if (def.arch === 'pistol') MP.under = [0, -0.066]; }
    }
    const barParts = g.children.slice(nBar);
    // ---- magazine: rebuilt as one group so every part travels with it in the reload animation (shaped in gfx.js magParts) ----
    const matOf = (n) => (n === 'metal' ? metal : W.partMat(n)), hang = (list, parent) => { for (const q of list) { const o = new THREE.Mesh(q.g, matOf(q.m)); if (q.m === 'glass') o.renderOrder = 2; (parent || g).add(o); } };
    const idOf = (id) => (id ? G.attBase(id) : null), amId = idOf(atts.ammo), mgV = atts.mag ? (idOf(atts.mag) === 'g_eternal' ? 'eternal' : atop(atts.mag)) : null;
    let magOn = [];
    if ((mgV || amId) && G.GFX && G.GFX.magParts) {
      const mm = M.mag, L = G.GFX.magParts(def.sxs ? 'sxs' : def.arch, mgV, amId, mm ? [mm.position.x, mm.position.y, mm.position.z] : [0, 0, 0], isLeg && !def.sxs);
      if (L) {
        if (L.mag.length && mm) { const sg = new THREE.Group(); sg.position.copy(mm.position); if (def.arch === 'pistol') sg.rotation.copy(mm.rotation); g.add(sg); mm.visible = false; hang(L.mag, sg); M.mag = sg; }
        if (L.drum.length && M.bolt) { for (const c of M.bolt.children) c.visible = false; const t = new THREE.Group(); t.rotation.x = -Math.PI / 2; M.bolt.add(t); hang(L.drum, t); }
        const nGun = g.children.length; hang(L.gun); magOn = g.children.slice(nGun);
        if (L.port.length) hang(L.port, def.arch === 'pistol' && M.bolt ? M.bolt : g);
        if (L.head.length) {
          const h = new THREE.Group(); hang(L.head, h);
          if (def.arch === 'harpoon' && M.extra[0]) { h.position.set(0, 0.03, -0.668); g.add(h); M.extra[0].visible = false; M.extra[0] = h; } else if (def.arch === 'crossbow' && M.bolt) { for (const c of M.bolt.children) if (c.material === mats.steel) c.visible = false; h.position.set(0, 0, -0.248); M.bolt.add(h); }
        }
      }
    }
    // ---- under-barrel ----
    const nUnder = g.children.length;
    if (atts.under) {
      // (the clamp's upper face goes 2 mm into the underside of the gun there: the lowest of it, or of the barrel's part, over the middle of
      // the clamp's length)
      const id = idOf(atts.under), v = id === 'u_twin' ? 'twin' : atop(id), ux = 0, uz = MP.under[1], uH = ({ handstop: 0.062, laser: 0.066, agrip: def.arch === 'pistol' ? 0.058 : 0.092, bipod: 0.052 }[v] || 0.058) * 0.4;
      const uy = seatOf(SK + '|u|' + uH + '|' + (atts.barrel || ''), () => { const y = reach(own(barParts), [-0.012, MP.under[0] - 0.07, uz - uH], [0.012, MP.under[0] + 0.07, uz + uH], 1, -1); return y === null ? MP.under[0] : y; });
      const UA = V(ux, uy, uz), MMu = { dark: W.partMat('blk'), steel: W.partMat('stl'), poly, rub: W.partMat('rub'), glow: W.partMat(v === 'twin' ? '#86703a,.5,.5' : 'brass') };
      if (v === 'twin') UA.z += { pistol: -0.006, gl: -0.014, burst: -0.014 }[def.arch] || 0;   // (clear of a trigger guard or a grip close behind it)
      attPut(v === 'gyro' ? 'gyrob' : v, UA, MMu);
      const uk = v === 'twin' && (def.arch === 'pistol' || def.arch === 'revolver') ? 0.8 : v === 'agrip' && def.arch === 'pistol' ? 0.64 : 1;   // (short of the guard on a small gun)
      if (uk !== 1) for (const o of g.children.slice(nUnder)) o.scale.setScalar(uk);
      // (where the underside rises off the clamp, a foot from it up to there at either end; none up to a pistol's slide)
      if (def.arch !== 'pistol') for (const q of [-0.75, 0.75]) { const z = UA.z + q * uH * uk, b = seatOf(SK + '|r|' + z.toFixed(3) + '|' + (atts.barrel || ''), () => reach(own(barParts), [-0.007, uy - 0.002, z - 0.006], [0.007, uy + 0.045, z + 0.006], 1, -1)); if (b !== null && b - uy > 0.0025) { box(0.015, b - uy + 0.003, 0.013, ux, (b + uy) / 2 + 0.001, z, MMu.dark); box(0.0166, 0.0022, 0.0146, ux, uy + 0.0028, z, MMu.dark); } }
      if (v === 'gyro') {
        // (its wheel turns by itself behind the windows)
        const wh = new THREE.Group(); wh.position.set(ux, uy - 0.036, uz - 0.05); g.add(wh); attPut('gyrow', V(0, 0, 0), MMu, undefined, wh);
        for (const o of wh.children) o.onBeforeRender = function () { this.rotation.x = -(performance.now() * 0.011) % (Math.PI * 2); this.updateMatrix(); this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); };
      }
      if (v === 'vgrip' || v === 'gyro') M.fore = V(ux, uy - 0.1, uz);
      else if (v === 'agrip') M.fore = V(ux, uy - 0.06 * uk, uz - 0.02 * uk);
      else if (v === 'laser') { const l = new THREE.Mesh(PG.sph, mats.glow); l.scale.setScalar(0.0045); l.position.set(ux, uy - 0.02, uz - 0.0475); g.add(l); M.laser = V(ux, uy - 0.02, uz - 0.058); }
    }
    // (on a pump gun it is fixed to the fore-end and slides with it, and the hand on it: gunwork.js)
    if (M.bolt && def.arch === 'shotgun') { g.updateMatrixWorld(true); for (const o of g.children.slice(nUnder)) M.bolt.attach(o); }
    // ---- stock: the gun's own comes off and another goes on in its place, on its own tube or on a plate at its back (gfx.js butt) ----
    let stockUp = g.children.length; const kd = def.sxs ? 'sxs' : def.arch, BU = atts.stock && G.GFX && G.GFX.butt ? G.GFX.butt(kd, atts.stock) : null;
    if (BU) {
      const GX = G.GFX, l = []; let mOwn = poly, most = 0; for (const c of g.children.slice(0, nOwn)) c.traverse((o) => { if (o.isMesh) l.push(o); });
      for (const o of l) {
        const src = o.geometry, b = GX.cut(src, ['butt'], true), rest = GX.cut(src, BU.cut); if (b && b.attributes.position.count > most) { most = b.attributes.position.count; mOwn = o.material; }
        if (rest === src) continue; if (rest) o.geometry = rest; else o.visible = false;
      }
      // (what a gun of legend wears on its stock goes with that)
      if (MP.stock) for (let i = legN0; i < nOwn; i++) { const o = g.children[i]; if (o.position.z > 0.15) o.visible = false; }
      const MMk = { metal, poly: poly === mats.wood || mOwn !== poly ? mats.poly : poly, own: mOwn, rub: mats.rub, steel: mats.sat, brass: mats.brass, blk: mats.blk, burn: mats.burn, dam: mats.dam, star: mats.star, cera: mats.cera, glow: mats.railGlow, dark: AM.dark };
      const put = (L) => { for (const q of L) { const o = new THREE.Mesh(q.g, MMk[q.m] || AM.dark); o.position.set(0, BU.y, BU.z); g.add(o); if (L === BU.up && BU.sink) o.userData.sink = BU.sink; } };
      if (BU.all) stockUp = g.children.length; put(BU.list); if (!BU.all) stockUp = g.children.length; put(BU.up);
    }
    M.stockParts = g.children.slice(stockUp); // what of it stands above the gun's own, or behind a gun that has none, reaches back past the eye: it is hidden while aiming down the sights (a comb of the stock's own is let down into it)
    // ---- trigger group ----
    // (where on the gun's side what belongs to its trigger goes, and the core of an element: [y, z, size, stood on end], on the left and - where it
    // is another place there - on the right; cf: where it goes when both are taken by rounds; cb: y0, y1, z0, z1 of the small parts on the left
    // the core takes the place of)
    const SPOT = {
      carbine: { t: [-0.002, 0.1, 0.9], c: [0.03, 0.1, 0.86, 1], cr: [0.026, 0.1, 0.86, 1] },
      pistol: { t: [0.007, 0.018, 0.68], c: [0.007, -0.07, 0.68] }, revolver: { t: [0.024, 0.045, 0.74], c: [0.028, -0.078, 0.8], cf: [0.028, -0.172, 0.8] },
      smg: { t: [-0.012, 0.043, 0.9], lv: 1, c: [0.014, -0.003, 0.92, 1], cr: [-0.008, -0.088, 0.95] }, rifle: { t: [-0.012, 0.043, 0.9], lv: 1, cb: [-0.0156, 0.042, -0.0336, -0.004], c: [0.014, -0.003, 0.92, 1], cr: [-0.008, -0.088, 0.95] },
      sniper: { t: [-0.011, 0.052, 0.9], c: [-0.0125, -0.04, 0.74, 1] }, shotgun: { t: [-0.001, 0.1, 0.92], c: [0.014, -0.098, 0.95, 1] }, sxs: { t: [0.0, 0.054, 0.95], c: [0.004, 0.004, 0.86, 1], cf: [0.0, 0.094, 0.72, 1] },
      lmg: { t: [0.0, 0.1, 1], c: [0.02, -0.07, 1.15, 1], cr: [0.002, 0.045, 0.9, 1] }, crossbow: { t: [-0.003, 0.035, 0.95], c: [-0.003, -0.026, 0.76, 1], cf: [-0.002, 0.118, 0.76, 1] }, gl: { t: [-0.002, 0.078, 0.95], b: -0.004, c: [0.042, 0.095, 1, 1], cf: [0.028, -0.152, 0.95] },
      rail: { t: [0.012, 0.072, 1], c: [0.022, -0.06, 1.1, 1] }, nail: { t: [0.008, 0.075, 1], c: [0.018, -0.05, 1.05, 1] }, harpoon: { t: [-0.013, 0.016, 0.85], c: [0.03, -0.055, 1], cf: [0.03, 0.026, 0.88] }, minigun: { t: [0.0, 0.085, 1.2], c: [0.01, -0.05, 1.4] }, tesla: { t: [0.008, 0.075, 1], c: [0.018, -0.05, 1.05, 1] },
    }, SPB = SPOT[def.sxs ? 'sxs' : { burst: 'rifle', dmr: 'rifle', autoshotgun: 'shotgun' }[def.arch] || def.arch] || { t: [0, 0.05, 1], c: [0.01, -0.05, 1] };
    // (the guns with plates of their own along the side: on the flat between or on them. a name: as that one)
    const PLATED = {
      s_swarm: { cb: [-0.0125, 0.026, -0.046, -0.03], c: [-0.0075, -0.03, 0.8], cr: [-0.012, -0.08, 0.95] }, y_hive: 's_swarm', a_oath: { t: [-0.0165, 0.041, 0.9], c: [-0.0095, -0.019, 0.86], cr: [-0.012, -0.092, 0.95] }, d_saint: 'a_oath', d_borer: 'a_oath', b_tempest: 'a_oath', y_echo: 'a_oath', y_crown: 'a_oath',
      g_doom: { c: [0.002, 0.07, 0.86, 1], cf: [0.0215, -0.178, 0.8] }, y_maw: 'g_doom', l_wrath: { c: [0.024, -0.07, 1.1], cr: [0.0, 0.06, 0.9, 1] }, y_eternal: 'l_wrath', v_judgement: { c: [-0.002, -0.058, 0.88] }, n_dragon: { t: [-0.019, 0.05, 0.8], c: [-0.0125, -0.04, 0.8] }, y_storm: { t: [-0.019, 0.05, 0.8], c: [-0.0125, -0.006, 0.8] },
      q_pandemonium: { orn: [0.04, 0.06] }, p_twin: { t: [0.012, 0.016, 0.68], c: [0.01, -0.07, 0.68] }, y_moon: 'p_twin', r_sun: { orn: [0.03, 0.035], t: [0.0005, 0.034, 0.56], c: [0.048, -0.082, 0.76], cf: [0.048, -0.15, 0.76] }, y_midas: 'r_sun',
    }, PL = PLATED[def.id], SPA = Object.assign({}, SPB, typeof PL === 'string' ? PLATED[PL] : PL);
    const face = (y, z, s) => seatOf(SK + '|f|' + y.toFixed(3) + '|' + z.toFixed(3) + '|' + s, () => { const l = own(); let x = null; for (const h of [0.004, 0.012]) { x = reach(l, s > 0 ? [0.004, y - h, z - h] : [-0.15, y - h, z - h], s > 0 ? [0.15, y + h, z + h] : [-0.004, y + h, z + h], 0, s); if (x !== null) break; } return x === null ? s * MP.rw : x; });
    // (not where rounds or a spare magazine hang on that side)
    const taken = (p, s, L0, H0) => { if (!magOn.length) return false; const [L, H] = p[3] ? [H0, L0] : [L0, H0], x = face(p[0], p[1], s), a = [x - 0.001, x + s * 0.04]; g.updateMatrixWorld(true); return reach(magOn, [Math.min(...a), p[0] - H * p[2], p[1] - L * p[2]], [Math.max(...a), p[0] + H * p[2], p[1] + L * p[2]], 0, 1) !== null; };
    const onSide = (list, p, s, mat) => { if (!list) return; for (const q of s > 0 ? list : G.GFX.flipX(list)) { const o = new THREE.Mesh(q.g, mat && mat[q.m] || matOf(q.m)); o.position.set(face(p[0], p[1], s), p[0], p[1]); o.scale.setScalar(p[2]); if (p[3]) o.rotation.x = Math.PI / 2; if (q.m === 'glass') o.renderOrder = 2; g.add(o); } };
    // what of the gun's own lies within a box goes (n: which box)
    const cut = (n, lo, hi) => { g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), mm = new THREE.Matrix4(); for (const o of own()) { const c = seatOf(SK + '|x|' + n + o.geometry.uuid + o.position.y.toFixed(4) + o.position.z.toFixed(4), () => [G.GFX.cutBox(o.geometry, mm.multiplyMatrices(inv, o.matrixWorld), lo, hi)])[0]; if (c) o.geometry = c; } };
    // (an ornament goes where rounds or a clock are set over it)
    if (SPA.orn && magOn.length) for (const s of [-1, 1]) {
      const [y, z] = SPA.orn, q = [s * 0.012, s * 0.09].sort((u, v) => u - v); g.updateMatrixWorld(true); if (reach(magOn, [q[0], y - 0.015, z - 0.015], [q[1], y + 0.015, z + 0.015], 0, 1) === null) continue;
      const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), b = new THREE.Box3(), c = new THREE.Vector3(), d = new THREE.Vector3();
      for (const o of own()) { b.setFromObject(o).applyMatrix4(inv); b.getCenter(c); b.getSize(d); if (c.x * s > 0.012 && Math.abs(c.y - y) < 0.006 && Math.abs(c.z - z) < 0.006 && Math.max(d.x, d.y, d.z) < 0.058) o.visible = false; }
    }
    if (atts.trigger && G.GFX && G.GFX.trigParts) {
      const id = idOf(atts.trigger), tz0 = M.grip.z - 0.052;
      // (T: the trigger itself; a gun with none to be seen gets one under its body)
      const T0 = TRG[def.arch], T = T0 && { shotgun: 1, autoshotgun: 1 }[def.arch] ? [T0[0], T0[1] - 0.004, T0[2], T0[3], T0[4]] : T0 || seatOf(SK + '|t', () => { const y = reach(own(), [-0.003, -0.15, tz0 - 0.004], [0.003, 0.1, tz0 + 0.004], 1, -1) || M.grip.y + 0.032; return [0.006, y - 0.024, y + 0.003, tz0 - 0.0065, tz0 + 0.0065]; });
      if (id === 't_bolt') {
        if (def.arch === 'revolver') { box(0.014, 0.0035, 0.018, 0, 0.0625, 0.078, AM.steel2, -0.1); for (let i = 0; i < 4; i++) box(0.0145, 0.001, 0.0016, 0, 0.0638 + i * 0.00045, 0.071 + i * 0.0045, AM.dark); }   // (a revolver has no bolt: a wide target spur, its top cut across, on the hammer - under the rear notch)
        else if (def.arch === 'shotgun' && M.bolt && M.bolt.isMesh) { const pg = M.bolt.geometry; if (!pg.boundingBox) pg.computeBoundingBox(); const bb = pg.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()); for (const k of [-0.36, 0.36]) box(sz.x + 0.003, sz.y + 0.003, 0.008, c.x, c.y, c.z + k * sz.z, AM.steel2, 0, 0, 0, M.bolt); }   // (a pump gun has no bolt: steel ferrules round the fore-end, a slicker, stiffer slide - they ride with it)
        else {
          // (a turned handle, its knob cut in rings: over the knob that is there, going with the bolt; else out of the gun's right side)
          const own1 = def.arch === 'sniper' && M.bolt && M.bolt.isMesh;
          const K = own1 ? seatOf(SK + '|b', () => { g.updateMatrixWorld(true); const l = [M.bolt], x = reach(l, [0, -1, -1], [0.2, 1, 1], 0, 1); if (x === null) return null; const lo = [x - 0.012, -1, -1], hi = [x, 1, 1], q = [1, 2].map((k) => [reach(l, lo, hi, k, -1), reach(l, lo, hi, k, 1)]); return [x, (q[0][0] + q[0][1]) / 2, (q[1][0] + q[1][1]) / 2]; }) : null;
          const h = new THREE.Group(), p = SPA.t, y = SPA.b === undefined ? p[0] + 0.03 * p[2] : SPA.b, s = K ? 1.05 : 0.95; h.rotation.z = -0.3;
          if (K) h.position.set(K[0] - 0.043, K[1] + 0.013, K[2]); else h.position.set(face(y, p[1], 1) - 0.002, y, p[1]);
          hang(G.GFX.boltGrip(s), h); g.add(h); if (K) { g.updateMatrixWorld(true); M.bolt.attach(h); }
        }
      } else {
        // (its own trigger goes, the other in its place)
        const b = G.GFX.trigParts(id, T);
        if (b) {
          // (a side by side has two, one behind the other)
          const two = def.sxs && id !== 't_hair';
          cut(0, [-T[0] * 0.5 - (def.sxs ? 0.0065 : 0.0025), T[1] - 0.004, T[3] - 0.006], [T[0] * 0.5 + (def.sxs ? 0.0065 : 0.0025), T[2] + 0.014, T[4] + (def.sxs ? 0.024 : 0.006)]);
          // (and the switch on either side, where another goes)
          if (SPA.lv && id !== 't_charge' && id !== 't_spin') for (const s of [-1, 1]) cut(s, [s > 0 ? 0.0185 : -0.09, SPB.t[0] - 0.012, SPB.t[1] - 0.034], [s > 0 ? 0.09 : -0.0185, SPB.t[0] + 0.013, SPB.t[1] + 0.034]);
          for (let i = 0; i < (two ? 2 : 1); i++) { const h = new THREE.Group(); h.position.set(two ? (i ? -0.0035 : 0.0035) : 0, 0, i * 0.02); hang(b, h); g.add(h); }
        }
        const sd = G.GFX.trigSide(id);
        if (sd) for (const s of id === 't_charge' || id === 't_spin' ? [1] : [1, -1].filter((q) => !taken(SPA.t, q, 0.02, 0.01))) onSide(sd, SPA.t, s);
      }
    }
    // ---- the core of an element: set in the gun's side, on the left where the one who holds it looks on it ----
    if (atts.core && G.GFX && G.GFX.coreParts) { const el = idOf(atts.core).slice(2), cm = W.coreMats(el), at = (s) => s > 0 && SPA.cr || SPA.c, put = (p, s) => onSide(G.GFX.coreParts(el, 0.005), p, s, cm); if (SPA.cb) cut('c', [-0.09, SPA.cb[0], SPA.cb[2]], [-0.0185, SPA.cb[1], SPA.cb[3]]); for (const s of [-1, 1]) if (!taken(at(s), s, 0.025, 0.012)) put(at(s), s); else if (SPA.cf) put(SPA.cf, s); }
    // (a side by side: whatever sits on its barrels or its fore-end tips with them)
    if (M.brk) { g.updateMatrixWorld(true); const bx = new THREE.Box3(), c = new THREE.Vector3(); for (const o of g.children.slice(nOwn)) { bx.setFromObject(o); if (!bx.isEmpty() && bx.getCenter(c).z < M.brk.position.z) M.brk.attach(o); } }
    // ---- hands ----
    if (showHands !== false) {
      const hand = (p, right, cup) => {
        const hg = new THREE.Group(); hg.position.copy(p);
        // (a gloved hand closed on the grip - its fingers jointed, the hard leather over its knuckles, the strap at its wrist: hand.js;
        // the sleeve back from the glove's cuff along the forearm, a bracer over it: W.armOn. cup: the left hand closed round the
        // right one on a handgun's grip)
        const hs = G.GFX && G.GFX.hand ? G.GFX.hand(right, cup) : null;
        if (hs) { hg.add(new THREE.Mesh(hs.hand, mats.glove), new THREE.Mesh(hs.pad, mats.gloveDk), new THREE.Mesh(hs.strap, mats.gloveDk)); }
        else {
          const palm = new THREE.Mesh(PG.box, mats.glove); palm.scale.set(0.05, 0.075, 0.075); hg.add(palm);
          const fing = new THREE.Mesh(PG.box, mats.glove); fing.scale.set(0.055, 0.035, 0.06); fing.position.set(right ? -0.022 : 0.022, 0.0, -0.01); hg.add(fing);
          const thumb = new THREE.Mesh(PG.box, mats.glove); thumb.scale.set(0.02, 0.02, 0.05); thumb.position.set(right ? 0.02 : -0.02, 0.035, -0.02); thumb.rotation.y = right ? -0.3 : 0.3; hg.add(thumb);
        }
        const wr = G.GFX && (right || cup ? G.GFX.HAND_WRIST : G.GFX.HAND_WRIST_FORE);
        if (!W.armOn(hg, right, wr ? wr.dir : right ? W.ARM_R : W.ARM_L, [1, 0.25, 0], undefined, wr)) { const arm = new THREE.Mesh(PG.cyl8, mats.sleeve); arm.scale.set(0.038, 0.42, 0.038); arm.rotation.x = Math.PI / 2 - 0.35; arm.rotation.z = right ? 0.25 : -0.45; arm.position.set(right ? 0.06 : -0.08, -0.08, 0.2); hg.add(arm); }
        g.add(hg);
        return hg;
      };
      M.rHand = hand(M.grip.clone().add(V(0.005, -0.01, 0.0)), true);
      const pistol = def.arch === 'pistol' || def.arch === 'revolver';
      if (pistol) { M.lHand = hand(M.rHand.position.clone().add(V(-0.032, -0.008, -0.01)), false, true); M.lHand.rotation.y = -0.25; M.lCup = true; }
      else {
        // the left hand (hand.js fore: the underside of what it holds 3 cm over it) set against the underside of the fore-end over it
        // (the underside: the first of the gun met going up from well under the fore-end, along its middle)
        const lp = M.fore.clone().add(V(-0.01, -0.03, 0.0)), parts = []; let lo = Infinity;
        g.updateMatrixWorld(true);
        g.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.position) parts.push(o); });
        const rc = new THREE.Raycaster(), up = new THREE.Vector3(0, 1, 0).transformDirection(g.matrixWorld), inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
        rc.set(V(M.fore.x, M.fore.y - 0.2, M.fore.z).applyMatrix4(g.matrixWorld), up); rc.far = 0.35;
        const hit = rc.intersectObjects(parts, false).filter((h) => { let p = h.object; while (p && p !== M.rHand) p = p.parent; return !p; })[0];
        if (hit) lo = hit.point.applyMatrix4(inv).y;
        if (lo < M.fore.y + 0.12) lp.y = lo - 0.03;
        M.lHand = hand(lp, false);
      }
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    if (def.arch === 'pistol' || def.arch === 'revolver') { g.scale.setScalar(1.3); M.sightY *= 1.3; for (const k of ['winH', 'winZ', 'lensZ', 'lensR']) if (M[k] !== undefined) M[k] *= 1.3; }
    M.group = g; M.barrels = barrels;
    return M;
  }
  // what glows in the core of an element (gfx.js coreParts), low, in that element's colour; in the one of all of them it goes slowly from
  // one to the next
  const coreMt = {};
  W.coreMats = function (el) {
    if (coreMt[el]) return coreMt[el]; const B = G.Elem.BY, m = W.mats.railGlow.clone(), hex = (B[el] || B.fire).hex; m.color.set(hex).multiplyScalar(0.35); m.emissive.set(hex); m.emissiveIntensity = 0.5; m.metalness = 0.1; m.roughness = 0.35;
    if (el === 'chaos') { const L = ['fire', 'water', 'ice', 'volt', 'wind', 'earth'].map((k) => new THREE.Color(B[k].hex)); m.onBeforeRender = function () { const t = performance.now() / 2600, i = Math.floor(t) % 6, f = t % 1; m.emissive.lerpColors(L[i], L[(i + 1) % 6], f * f * (3 - 2 * f)); m.color.copy(m.emissive).multiplyScalar(0.35); }; }
    return (coreMt[el] = { core: m });
  };
  // the stuffs the parts of gfx.js name: some of the gun's own, the rest its steels blacked, brassed or painted; '#colour,metalness,
  // roughness': a steel so tinted
  let partM = null;
  W.partMat = function (n) {
    const mats = W.mats, tint = (m, c, me, ro) => { const q = m.clone(); q.color.set(c); if (me !== undefined) q.metalness = me; if (ro !== undefined) q.roughness = ro; return q; };
    if (!partM || partM.of !== mats) partM = { of: mats, K: { blk: tint(mats.gun, 0x2a2c31, 0.6), stl: tint(mats.steel, 0x7d8086), brass: tint(mats.steel, 0x8f6c38, 0.95, 0.4), od: tint(mats.gun, 0x474c3a, 0.3, 0.8), rub: tint(mats.poly, 0x1b1c1e, 0, 0.95), void: tint(mats.poly, 0x060607, 0, 1), alu: tint(mats.steel, 0x9b9c9d, 0.85, 0.42), poly: mats.poly, steel: mats.steel, glass: mats.lens, wood: mats.wood, strap: mats.bracer, lit: mats.railGlow, tank: tint(mats.steel, 0x6a2a1c, 0.35, 0.55) } };
    const K = partM.K; return K[n] || (K[n] = n[0] === '#' ? ((q) => tint(mats.steel, q[0], +q[1], +q[2]))(n.split(',')) : K.blk);
  };
  W.buildGun = buildGun;
  // the way each forearm runs back from the glove's cuff on a gun (the hand's own space; the left one is mirrored in x)
  W.ARM_R = [0.3, -0.45, 0.85]; W.ARM_L = [0.6, -0.45, 0.66];
  // a sleeve on a hand's forearm (gfx.js sleeve: the wool, a bracer of leather over it, the iron of its buckles), from the cuff of the
  // glove (hand.js HAND_WRIST, or the cuff given as wr; mirrored for the left hand) along dir, its back (where the buckles are) turned
  // towards back. null where there are no such shapes
  const SLV_M = { cloth: 'sleeve', bracer: 'bracer', strap: 'gloveDk', iron: 'iron' };
  W.armOn = function (hg, right, dir, back, len, wr) {
    const X = G.GFX; if (!X || !X.sleeve || !X.HAND_WRIST || !mats) return null;
    const s = right ? 1 : -1, at = (wr || X.HAND_WRIST).at, a = new THREE.Group();
    for (const q of X.sleeve(len)) a.add(new THREE.Mesh(q.g, mats[SLV_M[q.m]]));
    const z = new THREE.Vector3(dir[0] * s, dir[1], dir[2]).normalize(), y = new THREE.Vector3(back[0] * s, back[1], back[2]), x = new THREE.Vector3();
    y.addScaledVector(z, -y.dot(z)).normalize(); x.crossVectors(y, z);
    a.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); a.position.set(at[0] * s, at[1], at[2]);
    a.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    a.userData.arm = true; hg.add(a); return a;
  };
  // the hand weapons' arms (melee.js) are plain bars of sleeve (userData.sleeve): each is given the sleeve's shape, from the glove's cuff
  // to where the bar ended; the hard leather and the strap of their gloves are given the leather of the guns' gloves
  W.dressHands = function (root) {
    const X = G.GFX, cyl8 = G.Props && G.Props.PG && G.Props.PG.cyl8; if (!root || !mats || !X || !X.hand || !X.sleeve || !cyl8) return root;
    const parts = new Set();
    for (const r of [true, false]) { const h = X.hand(r, true); parts.add(h.pad); parts.add(h.strap); }
    const bars = [];
    root.traverse((o) => { if (!o.isMesh) return; if (o.userData.sleeve && o.geometry === cyl8) bars.push(o); else if (parts.has(o.geometry) && (o.material === mats.poly || o.material === mats.sleeve)) o.material = mats.gloveDk; });
    // (bare hands: each closed tight on nothing - X.hand's fist is closed round a grip)
    const bare = G.player && G.player.meleeMode && G.player.melee && G.player.melee.def && G.player.melee.def.model === 'fists';
    if (bare && X.fistBare) for (const r of [true, false]) { const hg = X.hand(r, true).hand, fb = X.fistBare(r).hand; root.traverse((o) => { if (o.isMesh && o.geometry === hg) o.geometry = fb; }); }
    for (const b of bars) {
      const hg = b.parent, right = b.position.x >= 0, s = right ? 1 : -1, at = X.HAND_WRIST.at, ax = new THREE.Vector3(0, 1, 0).applyQuaternion(b.quaternion);
      const d = b.position.clone().addScaledVector(ax, b.scale.y / 2).sub(new THREE.Vector3(at[0] * s, at[1], at[2])), len = Math.min(0.45, Math.max(0.24, d.length()));
      d.normalize(); hg.remove(b);
      const a = W.armOn(hg, right, [d.x * s, d.y, d.z], [1, 0.25, 0], len); if (a) a.userData.sleeve = true;
    }
    return root;
  };
  // display model for shop / codex (no hands)
  W.dbgModel = () => model;   // (the gun in hand, for the tools that measure it: docs/tools)
  // (W.modelOf: the parts of a gun shown so, for one who works it - coop's body.js)
  const shownM = new WeakMap(); W.modelOf = (g) => shownM.get(g) || null;
  W.displayModel = function (def, atts) { if (!mats) return new THREE.Group(); const m = buildGun(def, atts || {}, false); shownM.set(m.group, m); m.group.rotation.order = 'ZXY'; m.group.rotation.set(0.18, Math.PI * 0.56, 0.38); return m.group; };

  // The flame's roar and the barrels' whir go on only while the gun is being run (W.update): you fall, or the game stops for a screen, and
  // nothing runs it any more - then they stop within a moment of themselves. Still held as play goes on, they start again
  let runAt = 0, loopTm = 0;
  W.stopLoops = function () { for (const k of ['flameLoop', 'spinLoop']) if (W[k]) { W[k].stop(); W[k] = null; } };
  const loopWatch = () => { loopTm = 0; if (!W.flameLoop && !W.spinLoop && !(G.Dual && G.Dual.loops())) return; if (performance.now() - runAt > 250) W.stopLoops(); else loopTm = setTimeout(loopWatch, 120); };
  const loopOn = (kind) => { if (!loopTm) loopTm = setTimeout(loopWatch, 120); return G.sfx.loop(kind); };
  // the flash at the muzzle put out at once (the gun put away for the melee weapon: W.animate, which ends it, is not run then)
  W.flashParts = () => (flashSprite ? { sprite: flashSprite, halo: flashSprite2, jet: flashJet, light: vmLight } : null);   // (dualview.js: one for each hand)
  W.flashOff = function () { if (!flashSprite || !(anim.flash > 0 || flashSprite.visible)) return; anim.flash = 0; flashSprite.visible = flashSprite2.visible = flashJet.visible = false; vmLight.intensity = 0; };
  W.equip = function (immediate) {
    const w = P.weapon;
    if (G.GunWork) G.GunWork.drop();
    const own = W.standGun(); // (an ability's own arm, W.standIns)
    if (!w && !P.meleeMode) P.meleeMode = true; // no gun at all: the melee weapon (or bare fists) it is
    if (P.meleeMode) { if (model) model.group.visible = false; W.melee.equip(immediate); return; }
    // (早替え of the 兵士: the gun in the hands is swept away as the next comes up - W.flingTick - and the next comes up its own way: W.animate)
    const quick = !immediate && !!(G.Classes && G.Classes.quickDraw && G.Classes.quickDraw());
    if (G.GunLook) G.GunLook.stop();   // (the one being looked over goes away as it is carried, in its own hands)
    if (model) { if (quick && model.group.visible && vmRoot.visible) W.flingOut(model.group); else vmRoot.remove(model.group); }
    W.qsDraw = quick;
    model = own ? buildGun(own, {}, true) : buildGun(w.def, w.atts, true); W.stood = own;
    if (G.GunWork) G.GunWork.fit(model, own || w.def);   // (one worked by hand: gunwork.js)
    vmRoot.add(model.group);
    if (!own) W.wearShow(w, model.group);
    if (G.sfx.gunPrep) G.sfx.gunPrep(); // (the shots of the guns now in hand made ahead, in spare time: audio.js)
    if (model.pip) { const u = W.pipMaterial().uniforms; u.uKind.value = model.pipKind || 0; u.uRK.value = lensQ() / 0.92; } // (the reticle of this scope, at this scope's size on the screen)
    if (W.melee) W.melee.show(false);
    // (how long the new one takes to come up: a skill may make it quicker, フルバースト's 持ち替え無用 - ultimates.js W.switchK)
    W.switchMax = own && own.draw ? own.draw : 0.35 * (W.switchK ? W.switchK() : 1);
    W.switchT = immediate ? 0 : W.switchMax;
    W.adsT = 0;
    W.dirty = true;
    if (w.reloading && G.sfx.reloadStop) G.sfx.reloadStop(); // (a reload left under way: its sound stops with it)
    w.reloading = false;
    if (W.flameLoop) { W.flameLoop.stop(); W.flameLoop = null; }
    if (W.spinLoop) { W.spinLoop.stop(); W.spinLoop = null; }
    G.ui.refreshWeapon();
  };
  // a change of weapon made (from: the gun that was in the hands, or 'm' the melee weapon): the class's 早替え (classes.js CL.onSwap)
  const swapped = (from) => { if (G.Classes && G.Classes.onSwap) G.Classes.onSwap(from); };
  W.swapped = swapped;
  W.switchTo = function (i) {
    if (G.player && G.player.duelLock) return; // a duel (duel.js) keeps the melee weapon in hand
    // (nor is an ability's own arm let go of, but for one that is over with that. With the melee weapon out it is not in the hands: the gun's key takes it up)
    { const g = W.standGun(); if (g && !P.meleeMode) { if (!g.quit) return; g.quit(); } }
    const wasM = !!P.meleeMode;
    if (P.meleeMode && P.weapons[i]) { P.beginHands('switch'); P.meleeMode = false; if (W.melee) W.melee.show(false); if (i === P.wIdx) { G.sfx.mech('switch'); W.equip(false); swapped('m'); return; } }
    if (i === P.wIdx || !P.weapons[i]) return;
    P.beginHands('switch');   // (a reload, an item, a throwable, a search ... are put down: player.js stopActions)
    const old = P.weapon; if (old) { W.interruptReload(old); old.charge = 0; old.spin = 0; old.burstQ = 0; old.ramp = 0; }
    P.wIdx = i;
    G.sfx.mech('switch');
    W.equip(false);
    swapped(wasM ? 'm' : old);
  };
  // ---- 早替え's motion: the gun that was in the hands thrown down and out to the right, rolling over, as the next is drawn (FLING s).
  // Its own group is moved on from where it was (the next gun is a new one); a gun put away for the melee weapon is the one gun model,
  // shown again for the throw and hidden at its end
  const FLING = 0.15, flung = [];
  W.flingOut = function (g) {
    if (!g || flung.some((f) => f.g === g)) return;
    g.visible = true;
    flung.push({ g, t: 0, p: g.position.clone(), r: g.rotation.clone() });
  };
  W.flingTick = function (dt) {
    for (let i = flung.length - 1; i >= 0; i--) {
      const f = flung[i]; f.t += dt;
      const u = Math.min(1, f.t / FLING), e = u * u;
      f.g.position.set(f.p.x + 0.17 * e, f.p.y - 0.3 * e, f.p.z + 0.05 * e);
      f.g.rotation.set(f.r.x - 0.55 * e, f.r.y + 0.35 * e, f.r.z - 1.5 * e);
      if (u < 1) continue;
      flung.splice(i, 1);
      if (model && f.g === model.group) { f.g.visible = !P.meleeMode; f.g.position.copy(f.p); f.g.rotation.copy(f.r); } else vmRoot.remove(f.g);
    }
  };
  W.flinging = () => flung.length;
  // 可変スコープ: from the one power to the other (the gun in hand; its own key, or the sprint's while aiming: W.varioTick; a phone's button)
  W.varioFlip = function () {
    const w = P.weapon, s = w && W.stats(w); if (!s || !s.vario || P.meleeMode || P.dead) return false;
    w.farSight = !w.farSight; w.ver++; W.varioT = G.game.time; G.sfx.mech('click', 0, 0.55, true, 1.25); G.sfx.mech('grab', 0, 0.7); G.sfx.mech('click', 0.15, 0.8, true, 0.9);
    return true;
  };
  // The power goes over in VARIO_S s, the same share of it each moment; varioK 0..1: the near one..the far one. The sprint's key turns the ring
  // as well while aiming (nobody runs then) - not on a phone, where that key is the stick pushed right up
  const VARIO_S = 0.18; let varioK = 0, varioOf = null;
  W.varioTick = function (w, s, dt) {
    if (!s.vario) { varioOf = null; return; }
    if (I.hit('zoom') || (W._wantAds && W.adsT > 0.3 && I.hit('sprint') && !document.documentElement.classList.contains('m'))) W.varioFlip();
    if (varioOf !== w) { varioOf = w; varioK = w.farSight ? 1 : 0; } else varioK = U.clamp(varioK + (w.farSight ? dt : -dt) / VARIO_S, 0, 1);
    const e = easeInOut(varioK); if (model && model.varioRing) G.Optics.turnRing(model, e); W.pipMaterial().uniforms.uVk.value = e;
  };
  const powerOf = (s) => (s.vario && s.near ? s.near * Math.pow(s.vario / s.near, easeInOut(varioK)) : s.zoom);
  W.adsZoom = function () { const s = W.curStats; if (!s) return 1; return 1 + ((W.stood && !P.meleeMode ? (W.stood.aim || { zoom: 1 }).zoom : powerOf(s)) - 1) * W.adsT; };
  // how much of the gun's visible kick and the view's shake is left while looking through a scope (a lens or the 8x): 1/power at full
  // aim (2x a half, 8x an eighth), eased in with the aim. Irons, dot sights and the hip: 1. The view's climb is not touched (W.recoilShot)
  W.scopeHold = function () { const s = W.curStats; if (!s || !model || !model.scopeOptic || !(s.zoom > 1)) return 1; return 1 - easeInOut(W.adsT) * (1 - 1 / powerOf(s)); };
  // how much of what the body's own moves do to the gun and the view (a jump, a landing, a slide, a sidestep) is left while aiming:
  // k of it taken away with irons and dot sights, kl of it (all, if not given) with a scope
  W.aimStill = function (k, kl) { return 1 - easeInOut(W.adsT) * (model && model.scopeOptic ? (kl === undefined ? 1 : kl) : k); };
  W.reloadBlocksSprint = function () { if (G.Dual && G.Dual.on()) return G.Dual.reloadHolds(); const w = P.weapon; return !!(w && w.reloading && !P.has('m_sprintreload')); };

  // ---------------- update / firing ----------------
  const anim = { kick: 0, kv: 0, kw: 30, kickR: 0, swayX: 0, swayY: 0, reload: 0, melee: 0, throwT: 0, inspect: 0, flash: 0, spinA: 0 };
  W.anim = anim;
  // ---- recoil: each kind of gun's own (degrees, from the hip, standing; aimed down the sights it is 0.7 of this) ----
  // (built anew 2026-12-27, on request: the view used to be moved up shot by shot, in one straight line to the end of the magazine, and
  // half of it stayed. Now it is a pull on top of the aim: player.js addRecoil)
  // The climb: v per shot, first: the first shot of a string (x). Around shot `top` it levels off (over tw shots) to lo of that. The view
  // is pushed there at w (1/s: there at 2.4 / w s, settled by twice that); w: 0, by the gun's rate of fire, settled as the next shot goes.
  // The side: hb per shot, turning over a string at hw (radians a shot), sg times as much more once the climb has levelled off: the gun's
  // own path, the same each time (which side it starts to is the gun's own); hr: the wander either way on top of it.
  // The return, all of it: at retK (1/s, critically damped), delay s after the last shot.
  // The gun in the hands: vk its visible kick, vt the pace of it (s)
  const RP = (o) => Object.assign({ v: 1, first: 1, top: 99, tw: 1.6, lo: 1, hb: 0.1, hw: 0.3, sg: 0, hr: 0.2, w: 0, retK: 9, delay: 0.05, vk: 0.5, vt: 0.025 }, o);
  W.RECOIL = {
    pistol: RP({ v: 2.54, first: 1.1, top: 7, lo: 0.5, hb: 0.08, hw: 0.5, sg: 1, hr: 0.26, w: 62, retK: 17, delay: 0.03, vk: 0.6, vt: 0.018 }),   // sharp, and straight back down
    revolver: RP({ v: 5.7, hb: 0.3, hw: 0.4, hr: 0.55, w: 48, retK: 10, delay: 0.04, vk: 1.15, vt: 0.03 }),   // one big heave
    smg: RP({ v: 1.36, top: 11, tw: 2, lo: 0.14, hb: 0.17, hw: 0.42, sg: 2.2, hr: 0.3, retK: 11, delay: 0.08, vk: 0.38, vt: 0.015 }),   // small, quick, side to side
    rifle: RP({ v: 1.92, top: 8.5, lo: 0.13, hb: 0.26, hw: 0.3, sg: 2.4, hr: 0.24, retK: 9.5, delay: 0.1, vk: 0.48, vt: 0.022 }),   // straight up over the first shots, then side to side
    burst: RP({ v: 1.05, top: 8, lo: 0.3, hb: 0.12, hw: 0.4, sg: 1.5, hr: 0.13, retK: 10, delay: 0.07, vk: 0.48, vt: 0.02 }),   // (of three rounds; one pull of the trigger is felt as one shot: a little over a DMR's)
    dmr: RP({ v: 2.4, top: 7, lo: 0.5, hb: 0.15, hw: 0.4, sg: 1, hr: 0.3, w: 56, retK: 13, delay: 0.04, vk: 0.8, vt: 0.03 }),
    sniper: RP({ v: 6.5, hb: 0.36, hr: 0.7, w: 40, retK: 6.5, delay: 0.05, vk: 1.4, vt: 0.05 }),   // one big kick, slow to come back
    shotgun: RP({ v: 6.59, hb: 0.32, hr: 0.8, w: 42, retK: 7.5, delay: 0.04, vk: 1.4, vt: 0.045 }),
    autoshotgun: RP({ v: 6.4, first: 1.1, top: 4, tw: 1, lo: 0.3, hb: 0.5, hw: 0.5, sg: 1, hr: 0.8, w: 40, retK: 7, delay: 0.17, vk: 0.9, vt: 0.035 }),
    lmg: RP({ v: 2.25, first: 1.1, top: 9, tw: 2, lo: 0.05, hb: 0.24, hw: 0.18, sg: 1.8, hr: 0.26, retK: 7.5, delay: 0.12, vk: 0.55, vt: 0.03 }),   // heavy: bucks at first, settles
    minigun: RP({ v: 0.86, first: 1.5, top: 18, tw: 4, lo: 0.05, hb: 0.1, hw: 0.09, sg: 1.8, hr: 0.12, retK: 6.5, delay: 0.12, vk: 0.2, vt: 0.035 }),
    crossbow: RP({ v: 2.45, hb: 0.1, hr: 0.26, w: 44, retK: 8, delay: 0.04, vk: 0.7, vt: 0.04 }),
    rocket: RP({ v: 6.85, hb: 0.28, hr: 0.7, w: 34, retK: 5.5, delay: 0.06, vk: 1.4, vt: 0.06 }),
    carbine: RP({ v: 2.7, first: 1.1, top: 5, tw: 1.5, lo: 0.45, hb: 0.2, hw: 0.45, sg: 1.1, hr: 0.34, w: 44, retK: 8, delay: 0.07, vk: 0.78, vt: 0.036 }),   // a round every 0.4 s: each a shove of its own, most of it back before the next
    gl: RP({ v: 4.09, hb: 0.18, hr: 0.5, w: 42, retK: 7, delay: 0.05, vk: 1.0, vt: 0.045 }),
    flame: RP({ v: 0.105, top: 22, tw: 4, lo: 0.1, hb: 0, hw: 1, hr: 0.07, retK: 6, delay: 0.15, vk: 0.05, vt: 0.04 }),   // the push of the jet
    rail: RP({ v: 8.63, hb: 0.28, hr: 0.8, w: 36, retK: 5.5, delay: 0.06, vk: 1.5, vt: 0.055 }),
    nail: RP({ v: 0.9, top: 11, tw: 2, lo: 0.16, hb: 0.12, hw: 0.36, sg: 2, hr: 0.16, retK: 11, delay: 0.09, vk: 0.32, vt: 0.018 }),
    harpoon: RP({ v: 3.47, hb: 0.1, hr: 0.34, w: 44, retK: 8, delay: 0.04, vk: 0.9, vt: 0.04 }),
    tesla: RP({ v: 0.88, top: 8, tw: 2, lo: 0.2, hb: 0.08, hw: 0.7, sg: 2, hr: 0.26, retK: 11, delay: 0.13, vk: 0.28, vt: 0.015 }),
  };
  W.RECOIL_FLOOR = { v: 0.25, h: 0.25 };   // however many parts reduce it, the climb and the sway never go under this share of the gun's own
  W.TOUCH_RECOIL = 0.6;   // a phone: a finger pulls the aim back down less well than a mouse
  // how the way you stand takes the recoil: aimed down the sights 0.7, crouched 0.8 (a bipod takes off its share more, and standing still
  // too: s.stillRecoil), on the move up to +25%, in the air +35%, sliding +10% (none of the three with a gyro: s.steady)
  const still = () => P.grounded && !P.crouching && !P.sliding && (P.speedH || 0) < 0.5;
  W.recoilStance = function (s) {
    let k = 1 - W.adsT * 0.3;
    if (!P.grounded) k *= s.steady ? 1 : 1.35;
    else if (P.sliding) k *= s.steady ? 1 : 1.1;
    else {
      if (P.crouching) k *= 0.8 * (1 - (s.crouchRecoil || 0)); else if (s.stillRecoil && still()) k *= 1 - s.stillRecoil;
      if (!s.steady) k *= 1 + 0.25 * Math.min(1, (P.speedH || 0) / 6);
    }
    return k;
  };
  // the view's kick of one shot (and the gun's visible kick with it). The attachments each work on their own part of it: s.recV the climb,
  // s.recH the sway, s.recFirst the first shots of a string, s.recStack how it builds over a long string, s.recSettle how it dies down over one (a share a shot, up to 65%), s.recRet how fast it comes back,
  // s.recKick the gun's visible kick; s.recoil (the gun's make, 安定, gear) on all of it
  W.recoilShot = function (w, s) {
    const d = w.def, pr = W.RECOIL[d.arch] || W.RECOIL.rifle, t = G.game.time;
    const since = t - (w.rcT === undefined ? -99 : w.rcT);
    // how far into a string of fire this shot is (a string: one shot after the other at the gun's own rate, however slow that is)
    const h = (w.rcH || 0) * Math.exp(-Math.max(0, since - (d.one ? 0.5 : Math.max(pr.delay, 72 / s.rpm))) * 6);
    w.rcH = h + 1; w.rcT = t;
    const gen = s.recoil / ((G.WEAPON_ARCH[d.arch] || d).recoil || s.recoil || 1), st = W.recoilStance(s);
    const stack = 1 - (1 - (s.recStack || 1)) * Math.min(1, h / 6), firstAtt = 1 - (1 - (s.recFirst || 1)) * Math.max(0, 1 - h / 3);
    // (late: 0 while the climb goes on, 1 once it has levelled off)
    const late = 1 / (1 + Math.exp((pr.top - h) / pr.tw)), first = h < 0.5 ? pr.first : 1;
    const touch = window.G_MOBILE ? W.TOUCH_RECOIL : 1, rad = THREE.MathUtils.degToRad(st * touch);
    const setl = 1 - Math.min(0.65, (s.recSettle || 0) * h);
    const mV = Math.max(W.RECOIL_FLOOR.v, setl * gen * (s.recV || 1) * stack * firstAtt), mH = Math.max(W.RECOIL_FLOOR.h, setl * gen * (s.recH || 1) * stack);
    const v = pr.v * (1 - late * (1 - pr.lo)) * first * mV * (0.92 + Math.random() * 0.16);
    w.rcN = (w.rcN || 0) * 0.5 + (Math.random() * 2 - 1) * 0.87;
    if (w.rcSide === undefined) { let hs = 0; for (const c of d.id) hs = (hs * 31 + c.charCodeAt(0)) | 0; w.rcSide = hs & 1 ? 1 : -1; }
    const hz = (pr.hb * w.rcSide * Math.cos(h * pr.hw) * (1 + pr.sg * late) + pr.hr * w.rcN) * mH;
    const w0 = pr.w || THREE.MathUtils.clamp(s.rpm / 60 * 4.7, 34, 90), bl = s.burst > 3 ? Math.sqrt(3 / s.burst) : 1; // (bl: of a longer burst each round a little less)
    P.addRecoil(v * bl * rad, -hz * bl * rad, { w: w0, k: pr.retK * (s.recRet || 1), delay: pr.delay });
    // the gun itself: thrown back and up at its own pace, home a little slower than it went
    const J = pr.vk * st * (s.recKick || 1) * Math.sqrt(Math.max(0.3, gen * (s.recV || 1))) * (h < 0.5 ? 1.1 : 1);
    anim.kw = 0.75 / pr.vt; anim.kv += J * anim.kw / 0.46;
    if (anim.kick > 1.6) anim.kick = 1.6;
    // (twisted in the hands to one side or the other, most often to the side the view goes. light: 1 for the guns that fire on and on, whose
    // each round moves them little - W.animate shows more of it - down to 0 for the heavy single shots, which throw the gun far already)
    anim.kickR = THREE.MathUtils.clamp(-hz * 0.5 + (Math.random() * 2 - 1), -1, 1) * 0.075 * Math.min(1, 0.5 / pr.vk);
    anim.light = THREE.MathUtils.clamp((1.1 - pr.vk) / 0.6, 0, 1);
  };
  // ---- 無尽 (eternal): no magazine and no reload; it heats as it fires instead ----
  // FILL: seconds of unbroken fire from cold to overheated (about 125 rounds at its rate); COOL: seconds from full heat to cold once it
  // stops firing; LOCK: seconds an overheated gun will not fire, its heat running down to nothing over them. Each gun keeps its own heat,
  // and it cools in the holster too (W.heatTick). Not kept in saves: a gun taken up again from a save is cold.
  const HEAT = (W.HEAT = { FILL: 10, COOL: 4, LOCK: 3 });
  W.isHeat = (w) => !!(w && w.def) && G.heatGun(w);
  // what the screens show in place of the magazine and the reload (status, codex, shop, the cards)
  W.heatText = () => ({ fill: HEAT.FILL + '秒', lock: HEAT.LOCK + '秒' });
  // a round fired: the heat of the time it takes to fire (60 / rpm) over FILL, so ten seconds of fire fill it at any rate of fire.
  // save: a round the magazine would not have lost (無限弾薬, 弾を消費しない) adds none
  W.heatShot = function (w, s, save) {
    const iv = 60 / s.rpm / W.fireK(w, s); w.heatIv = iv; w.heatShotT = G.game.time;
    if (save) return;
    w.heat = Math.min(1, (w.heat || 0) + iv / HEAT.FILL); w.heatHi = Math.max(w.heatHi || 0, w.heat);
    if (w.heat >= 1 - 1e-9) W.overheat(w);
  };
  // overheated: what running dry is to a gun with a magazine (the boons that go off on an empty reload go off here; the cooled gun is a
  // reload done: heatTick)
  W.overheat = function (w) {
    w.heat = 1; w.overheat = HEAT.LOCK; w.burstQ = 0; w.heatHi = 1;
    w.ovModel = w === P.weapon ? model : null; // (its motion, W.animate: in these hands only - put away and taken up again, it is not played again)
    G.buffs.emit('onReload', { weapon: w, empty: true });
    if (G.MythicStage && G.MythicStage.heatEvent) G.MythicStage.heatEvent(w, 'over');
  };
  // the heat taken off (the boons that put rounds back in a magazine: combat.js C.refill / refillN); none while it is overheated
  W.heatVent = function (w, frac) { if (!W.isHeat(w) || w.overheat > 0 || !(frac > 0)) return; w.heat = Math.max(0, (w.heat || 0) - frac); };
  // the heat of a gun put down or into the bag (game.js gunItem), and taken up again (takeGun): cooled by the time between, as in the holster.
  // [heat, s of the lock left, when]. A clock that has started over (a save taken up again) finds it cold
  W.heatKeep = (w) => (W.isHeat(w) && w.heat > 0 ? [+w.heat.toFixed(3), +(w.overheat || 0).toFixed(2), +G.game.time.toFixed(2)] : undefined);
  W.heatBack = function (w, h) {
    const s = Array.isArray(h) && W.isHeat(w) ? G.game.time - h[2] : -1; if (!(s >= 0)) return;
    if (h[1] > 0) { w.overheat = Math.max(0, h[1] - s); w.heat = w.overheat / HEAT.LOCK; w.ovModel = null; } else w.heat = Math.max(0, h[0] - s / HEAT.COOL);
    w.heatHi = w.heat;
  };
  W.heatOfRounds = (w, n) => n * 60 / W.stats(w).rpm / HEAT.FILL;
  W.heatTick = function (dt) {
    const t = G.game.time;
    for (const w of G.Dual ? G.Dual.all() : P.weapons) {
      if (!W.isHeat(w)) continue;
      const mag = W.stats(w).mag; if (w.mag !== mag) w.mag = mag; // (it never runs dry: what else reads the count finds it full)
      const inHand = (w === P.weapon || (!!G.Dual && G.Dual.isLeft(w))) && !P.meleeMode;
      if (w.overheat > 0) {
        w.overheat = Math.max(0, w.overheat - dt); w.heat = w.overheat / HEAT.LOCK;
        if (w.overheat <= 0) {
          w.heat = 0; w.heatHi = 0;
          if (inHand) G.buffs.emit('onReloadEnd', { weapon: w });
          if (G.MythicStage && G.MythicStage.heatEvent) G.MythicStage.heatEvent(w, 'ready', inHand);
        }
        continue;
      }
      if (w.heat > 0 && t - (w.heatShotT ?? -99) > (w.heatIv || 0.1) + 0.05) {
        w.heat = Math.max(0, w.heat - dt / HEAT.COOL);
        if (w.heat <= 0) { if ((w.heatHi || 0) >= 0.5 && G.MythicStage && G.MythicStage.heatEvent) G.MythicStage.heatEvent(w, 'cool', inHand); w.heatHi = 0; }
      }
    }
  };
  // a pull on an overheated gun: it will not fire - the trigger's dry click, and the hot metal hissing (not more than a few a second)
  W.heatDeny = function (w) {
    G.sfx.mech('empty');
    const t = G.game.time; if (t - (w.heatDenyT ?? -9) < 0.25) return; w.heatDenyT = t;
    if (G.MythicStage && G.MythicStage.heatEvent) G.MythicStage.heatEvent(w, 'deny', true);
  };
  // ---- the ミシック guns' lasting effects ----
  // 蜂群 (hive): each bee sits on a foe and every 3 s hops to the nearest other foe within 10 m and stings it
  W.bees = [];
  W.traitTick = function (dt) {
    for (let i = W.bees.length - 1; i >= 0; i--) {
      const b = W.bees[i];
      if (b.area !== G.game.area) { W.bees.splice(i, 1); continue; }
      b.t -= dt;
      if (b.e && b.e.alive) b.pos = b.e.centerPos();
      if (b.t > 0 && b.e && b.e.alive) continue;
      let best = null, bd = 10;
      for (const e of G.enemies.inRadius(b.pos, 10)) { if (!e.alive || e.ally || e === b.e) continue; const d = e.centerPos().distanceTo(b.pos); if (d < bd) { bd = d; best = e; } }
      if (!best) { if (b.e && b.e.alive) b.t = 1; else W.bees.splice(i, 1); continue; }
      const to = best.centerPos();
      G.fx.tracer(b.pos, to, 0xffd23a, 0.03, 0.18); G.fx.sparks(to, null, 4, 0xffd23a, 2);
      G.combat.damageEnemy(best, b.dmg, { src: 'bullet', weapon: b.w, proc: true, noMarker: true });
      b.e = best; b.pos = to; b.t = 3;
    }
  };
  // a mark of the gun's own (+60%): 死刑宣告's lighter one on it becomes as heavy; what is left of that one's time and kill reset is let be
  W.markPlain = function (e, s) {
    const st = e.st; if (!(st.mark > 0)) { st.markMul = 1.6; st.markKillReset = false; } else st.markMul = Math.max(st.markMul || 1.6, 1.6);
    G.combat.status(e, 'mark', s);
  };
  // 王権 (crown): a crowned foe takes more damage for CROWN_T s, and can be crowned again once that has run out; when it falls the crown
  // jumps to every foe within 10 m that never wore it
  const CROWN_T = 10;
  W.crown = function (e) {
    if (!e || !e.alive || (e._crown && (e._crownT || 0) > G.game.time)) return;
    e._crown = true; e._crownT = G.game.time + CROWN_T; W.markPlain(e, CROWN_T);
    const c = e.centerPos(); G.fx.ring(c.clone().add(V(0, 0.8, 0)), 0.6, 0xffd040, 0.5); G.fx.sparks(c, null, 8, 0xffd040, 3);
  };
  W.onKillTrait = function (e, info) {
    if (G.MythicStage) G.MythicStage.kill(e, info); // (a foe killed with a mythic dies its own way: mythic_stage.js)
    const w = info && info.weapon;
    if (w && w.def && w.def.trait === 'killReload' && w.reloading && G.sfx.reloadStop) G.sfx.reloadStop(); // (the kill loads it at once, combat.js killEnemy: a reload under way stops, and its sound with it)
    if (w && w.def && w.def.kind !== 'melee' && (info.src === 'bullet' || info.src === 'explosion' || info.chainK)) {
      const s = W.stats(w), t = G.game.time;
      if (s.soulAmmo) w.soul = Math.min(SOUL.max, soulOf(w) + SOUL.step);
      if (s.chainKill && e) W.chainOn(w, e, s.chainKill);
      // 底なしマガジン: a share of the magazine back
      if (s.killMag && !s.heat && w.mag < s.mag) { w.mag = Math.min(s.mag, w.mag + Math.max(1, Math.round(s.mag * s.killMag))); if (w === P.weapon && !P.meleeMode && !w.reloading) G.sfx.mech('magIn', 0, 0.22); }
      // 暗殺者の消音器: out of sight for a moment, once every HUSH.cd s
      if (s.hush && !(t - (W._hushT ?? -99) >= 0 && t - (W._hushT ?? -99) < HUSH.cd)) { W._hushT = t; G.combat.temp('hush', HUSH.t, { invis: 1 }, '👻', '透明'); }
    }
    if (!e || !e._crown) return;
    const c = e.centerPos();
    for (const o of G.enemies.inRadius(c, 10)) if (o.alive && !o.ally && !o._crown) { G.fx.beam(c, o.centerPos(), 0xffd040, 0.06, 0.3); W.crown(o); }
  };
  const SOUL = { step: 0.015, max: 0.6 }, HUSH = { t: 2, cd: 6 };
  // 連鎖弾: k of what the fallen one had in all jumps to the nearest three within CHAIN.r m, a moment later; one it fells sends it on. That
  // share itself, whatever your own damage is worth (what C.damageEnemy would add of yours is taken off beforehand)
  const CHAIN = { r: 12, n: 3, t: 70 };
  W.chainOn = function (w, e, k) {
    const c = e.centerPos().clone(), amt = (e.maxHp || 0) * k, area = G.game.area; if (!(amt > 0)) return;
    setTimeout(() => {
      if (!G.game || G.game.area !== area || P.dead) return;
      const l = G.enemies.inRadius(c, CHAIN.r).filter((o) => o.alive && !o.ally && o !== e).map((o) => [o.centerPos().distanceTo(c), o]).filter((x) => x[0] < CHAIN.r).sort((a, b) => a[0] - b[0]).slice(0, CHAIN.n);
      if (!l.length) return;
      G.fx.sparks(c, null, 8, 0xffd890, 5);
      for (const [, o] of l) {
        const to = o.centerPos(), st = P.stats, add = st.dmg + (o.boss ? st.bossDmg : 0) + (o.elite || o.boss ? st.eliteDmg : 0) + (G.Classes ? G.Classes.dmgAdd(P, P.pos.distanceTo(o.pos), 'buff') : 0);
        G.fx.beam(c, to, 0xffc870, 0.035, 0.22); G.fx.sparks(to, null, 7, 0xffd890, 6);
        G.combat.damageEnemy(o, amt / Math.max(0.1, 1 + add), { src: 'buff', weapon: w, chainK: true, fixed: true, proc: true, noBuffs: true, noMarker: true, noWear: true });
      }
      G.sfx.chain(0.35, 0.3);
    }, CHAIN.t);
  };
  // 給弾ベルト: rounds go back into a gun that is put away
  W.stowTick = function (dt) {
    for (const w of P.weapons) {
      if (!w || !w.def || (w === P.weapon && !P.meleeMode) || (G.Dual && G.Dual.isLeft(w))) continue;
      const s = W.stats(w); if (!s.stowMag || s.heat || s.noReload || w.def.one || w.mag >= s.mag) { w.stowAcc = 0; continue; }
      w.stowAcc = (w.stowAcc || 0) + s.mag * s.stowMag * dt; const n = Math.floor(w.stowAcc); if (n < 1) continue;
      w.stowAcc -= n; w.mag = Math.min(s.mag, w.mag + n); w.reloading = false; w.reloadT = 0;
      if (w.mag >= s.mag) { w.stowAcc = 0; if (G.ui.qsFill) G.ui.qsFill(w); G.sfx.mech('magIn', 0, 0.3); }
    }
  };
  // what a gun's own fire does to its rate, on top of its stats (those are not worked out anew shot by shot for it): the traits that wind up,
  // 競技用トリガー for RUSH_T s after a head, 水冷ジャケット the longer it fires (W.warmTick)
  const RUSH_T = 2, WARM_UP = 3, WARM_DOWN = 0.7;
  W.fireK = function (w, s) {
    let k = w.def.trait === 'rampUp' || s.trait === 'rampUp' ? 1 + Math.min(w.def.tp ? w.def.tp.max : 0.6, w.ramp) : 1;
    if (s.headRush) { const d = G.game.time - (w.rushT ?? -99); if (d >= 0 && d < RUSH_T) k *= 1 + s.headRush; }
    if (s.warm) k *= 1 + s.warm * (w.warm || 0);
    return k;
  };
  W.warmTick = function (w, s, dt) {
    if (!s.warm) return;
    const t = G.game.time, fired = t - (w.rcT ?? -99), on = fired >= 0 && fired < Math.max(0.15, 90 / s.rpm);
    if (Math.abs(t - (w.warmT ?? -99)) > 0.5) w.warm = 0; // (it was put away)
    w.warmT = t; w.warm = U.clamp((w.warm || 0) + (on ? dt / WARM_UP : -dt / WARM_DOWN), 0, 1);
    // (the water in the jacket: a thread of steam while it is hot, a breath of it let out as the firing stops)
    const let0 = w.warmOn && !on; w.warmOn = on; if (w.warm < 0.5) return;
    w.steamT = (w.steamT || 0) - dt; if (!let0 && w.steamT > 0) return; w.steamT = 0.22;
    const m = W.muzzleWorld(), f = G.camera.getWorldDirection(new THREE.Vector3()); m.addScaledVector(f, -0.12);
    for (let i = 0; i < (let0 ? 7 : 1); i++) G.fx.norm.spawn(m.x + U.rand(-0.03, 0.03), m.y + 0.02, m.z + U.rand(-0.03, 0.03), U.rand(-0.12, 0.12), U.rand(0.25, 0.6), U.rand(-0.12, 0.12), U.rand(0.4, 0.8), 0.025, U.rand(0.1, 0.18), 0.62, 0.64, 0.66, let0 ? 0.3 : 0.2, -0.2, 1.4); if (let0) G.sfx.hiss(null, 0.35 + 0.5 * w.warm);
  };
  // 破砕弾, 削岩弾: how many steps one shot of a gun counts for - one of a slow gun as many as a fast one fires in that time, up to 5
  W.slowStep = (s) => U.clamp(630 / s.rpm, 1, 5);
  // 強装マガジン: whether the round about to go is one of the last quarter of the magazine (those that turn the counter red: ui.js)
  W.lastRounds = (w, s) => !s.heat && !s.noReload && !(P.stats.infAmmo > 0) && w.mag <= Math.max(1, Math.floor(s.mag * 0.25 + 1e-9));
  let xrMat = null, gxMat = null, xrOn = false, gxOn = false;
  const sightOff = (e) => { for (const x of e._xr || []) x.removeFromParent(); if (e._gx) e._gx.removeFromParent(); e._xr = e._gx = null; };
  W.sightFx = function (s) {
    const ads = P.adsActive && !P.meleeMode;
    const xr = !!(ads && s && s.xray), gx = !!(ads && s && s.godEye);
    if (!xr && !xrOn && !gx && !gxOn) return;
    if (!xrMat) xrMat = new THREE.MeshBasicMaterial({ color: 0xff6a3a, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false });
    if (!gxMat) gxMat = new THREE.SpriteMaterial({ color: 0xffd860, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
    for (const e of G.enemies.list) {
      // (one that fell while you looked: the glow comes off its body, or it would stay lit through walls, aiming or not)
      if (!e.alive) { sightOff(e); continue; }
      if (!e.model || !e.model.group) continue;
      const near = e.pos.distanceTo(P.pos) < 70;
      if (xr && near && !e._xr) { e._xr = []; const ms = []; e.model.group.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.tgtHull && !o.userData.xr && o.visible) ms.push(o); }); for (const o of ms) { const x = new THREE.Mesh(o.geometry, xrMat); x.userData.xr = true; x.renderOrder = 998; x.raycast = () => {}; o.add(x); e._xr.push(x); } } // (collected first: adding while walking the tree would walk into the new ones)
      if (e._xr) for (const x of e._xr) x.visible = xr && near;
      if (gx && near && !e._gx) { const hd = (e.hitW || []).find((h) => h.part === 'head'); if (hd && hd.n) { const sp = new THREE.Sprite(gxMat); sp.scale.setScalar(0.45); sp.renderOrder = 999; sp.raycast = () => {}; hd.n.add(sp); e._gx = sp; } }
      if (e._gx) e._gx.visible = gx && near;
    }
    xrOn = xr; gxOn = gx;
  };
  W.update = function (dt) {
    runAt = performance.now();
    // (the hand weapons' arms dressed whenever one is taken up: W.dressHands)
    if (W.melee && !W.melee.dressed) { const eq = W.melee.equip; W.melee.equip = function (im) { eq.call(this, im); W.dressHands(W.vmRoot); }; W.melee.dressed = true; W.dressHands(W.vmRoot); }
    G.ItemAnim.update(dt);
    if (G.CastAnim) G.CastAnim.update(dt);   // (a skill's motion of the arms: castanim.js)
    if (G.GunLook) G.GunLook.update(dt);     // (the weapon looked over, idle hands: gunlook.js)
    W.traitTick(dt); if (W.spearTick) W.spearTick(dt);
    W.heatTick(dt); // (無尽's heat: every one carried, in hand or not)
    W.stowTick(dt);
    if (flung.length) W.flingTick(dt); // (早替え: the gun thrown aside)
    W.glGiftTick(dt); // (a grenade launcher's throwables, the first time it is yours)
    if (W.dirty) { W.ver++; W.dirty = false; }
    if (P.weapon && !P.meleeMode && W.standGun() !== W.stood) W.equip(false);
    const w = P.weapon;
    if (w) {
      const s0 = W.stats(w);
      W.sightFx(s0);
      // 永久マガジン: no reloads; the rounds come back by themselves
      if (s0.noReload && w.mag < s0.mag) { w.regenAcc = (w.regenAcc || 0) + s0.mag * 0.35 * dt; while (w.regenAcc >= 1 && w.mag < s0.mag) { w.mag++; w.regenAcc -= 1; } }
    } else W.sightFx(null);
    if (!w) { // every gun put away: melee only (1 / 2 / the wheel have nothing else to switch to)
      if (!P.meleeMode) W.setMelee();
      W.handleSwitch();
      return W.updateMeleeMode(dt);
    }
    const s = W.curStats = W.stats(w);
    const t = G.game.time;
    // switching: 1/2 = guns, 3 = melee, wheel cycles through everything (incl. a holstered 3rd gun)
    if (W.handleSwitch()) return;
    if (P.meleeMode) return W.updateMeleeMode(dt);
    if (W.gd && W.gd.k) W.hideGuardUI();
    if (W.switchT > 0) { W.switchT -= dt; }
    // ADS
    // (not while an item is in the hands or something is being searched: both hands are busy - nor while the gun is being loaded: the
    // sights come down as a reload begins, and up again by themselves at its end if the button is still held)
    const own = W.standGun(), aim = own && own.aim; // (an ability's own arm: aimed where it has sights, aim: { zoom, time })
    const dual = !!G.Dual && G.Dual.on(); // (a gun in each hand: the sights' button fires the left one)
    const wantAds = !dual && I.mouse[2] && (!own || !!aim) && !w.reloading && !G.GrenHold.active() && !(G.abilities.flareHeld && G.abilities.flareHeld()) && W.switchT <= 0 && anim.melee <= 0 && !P.mantle && !G.ItemAnim.busy() && !G.game.search;
    // the sights come up: a small sound of the grip, not again within 0.25 s (aiming in and out quickly)
    if (wantAds && !W._wantAds && W.adsT < 0.5 && G.game.time - (W._adsSndT === undefined ? -9 : W._adsSndT) > 0.25) { W._adsSndT = G.game.time; G.sfx.mech('grab'); }
    W._wantAds = wantAds;
    if (wantAds && P.sprinting) P.sprintToggle = false;
    const adsRate = 1 / Math.max(0.05, aim ? aim.time : s.adsTime);
    W.adsT = U.clamp(W.adsT + (wantAds ? 1 : -1.4) * adsRate * dt, 0, 1);
    P.adsActive = W.adsT > 0.6;
    if (dual) G.Dual.run(w, s, dt); else W.gunTick(w, s, dt, own);
    W.animate(dt, s);
    if (dual) G.Dual.drawn(dt);
  };
  // One gun, this frame: its reload and its fire, by I.mouse[0]. What goes with the hand that holds it: W.cool, W.trigBuf, the loops, the
  // kick and the flash (W.anim), and its model (js/dual.js runs it once for each hand, with that hand's own)
  W.gunTick = function (w, s, dt, own) {
    const t = G.game.time;
    // bloom recovery
    w.bloom = Math.max(0, w.bloom - dt * 3.5);
    W.warmTick(w, s, dt); if (!own) W.varioTick(w, s, dt);
    // reload
    if (I.hit('reload') && !w.reloading && w.mag < s.mag && !s.flame || I.hit('reload') && s.flame && !w.reloading && w.mag < s.mag) W.startReload(w, s);
    if (w.reloading) {
      w.reloadT -= dt;
      if (s.reloadSeq === 'shells') W.shellsIn(w, s);
      W.reloadSounds(w, s);
      if (w.reloadT <= 0) {
        w.reloading = false; w.mag = s.mag; w.flipped = !!w.flipNow; w.flipNow = false;
        if (w.def.one) W.cool = 0; // (a round in it: ready, however soon that is)
        G.buffs.emit('onReloadEnd', { weapon: w });
      }
    }
    // firing
    const rapid = W.rapidLeft(); if (W.stood === SNAP && model && model.noses) { const n = RP0 ? RP0.n : 0; model.noses.forEach((o, i) => { o.visible = i < n; }); }
    if (rapid && w.reloading && (I.mouse[0] || I.mpressed[0])) W.interruptReload(w); // (its rounds need none of the magazine's)
    const busy = W.switchT > 0 || snapEnd() || w.reloading || anim.melee > 0 || anim.throwT > 0 || P.mantle || P.pileState || G.ItemAnim.busy() || G.GrenHold.active() || G.abilities.wheelOpen() || !!(G.Arena2 && G.Arena2.mending()); // (mending a beacon: arena2.js)
    const trig = I.mouse[0], press = I.mpressed[0];
    if (press) W.trigBuf = 0.12; else W.trigBuf = Math.max(0, (W.trigBuf || 0) - dt);
    // The wait between shots. A shot that falls due inside a frame goes off in it, and the part of the frame after that moment counts
    // towards the next wait (due()): every frame rate then fires at the gun's own rate (a 30 Hz screen no longer loses up to a frame a
    // shot). Only a wait that ran out in this frame carries anything: a gun that was ready already (a fresh pull, a shot that waited on
    // a reload) starts its next wait from this frame, never early. (A wait within a float crumb of nothing is spent: COOL_EPS)
    const cool0 = W.cool || 0;
    W.cool = Math.max(-0.05, (W.cool || 0) - dt);
    const due = () => (cool0 > COOL_EPS ? Math.max(W.cool, -dt) : 0);
    if ((trig || W.trigBuf > 0) && P.sprinting && !(G.Dual && G.Dual.runFire())) { P.lastShotT = t; P.sprinting = false; }
    if (rapid && RP0 && RP0.all && !rapid.pod && I.mpressed[2]) RP0.rush = true; // (撃ち切り)
    if (rapid && !busy) { W.rapidRun(w, s, trig, due); return; }
    // minigun spin / rail charge
    if (s.spinup) {
      if (trig && !busy) { w.spin = Math.min(s.spinup, w.spin + dt); if (!W.spinLoop) W.spinLoop = loopOn('spin'); }
      else { w.spin = Math.max(0, w.spin - dt * 0.8); if (W.spinLoop && w.spin <= 0) { W.spinLoop.stop(); W.spinLoop = null; } }
      if (W.spinLoop) W.spinLoop.set(0.5 + w.spin / s.spinup, 200 + 400 * w.spin / s.spinup);
      anim.spinA += dt * 40 * (w.spin / s.spinup);
    }
    if (busy) { w.burstQ = 0; if (W.flameLoop) { W.flameLoop.stop(); W.flameLoop = null; } return; }
    // 無尽 overheated: it will not fire until the lock is over (W.heatTick)
    if (w.overheat > 0) {
      if (press) W.heatDeny(w);
      W.trigBuf = 0;
      return;
    }
    if (w.mag <= 0) {
      if (press) { G.sfx.mech('empty'); }
      if ((trig || press) && !w.reloading) W.startReload(w, s);
      if (W.flameLoop) { W.flameLoop.stop(); W.flameLoop = null; }
      return;
    }
    // a grenade launcher fires the throwable chosen with T (W.glLoad): with none to hand it clicks and fires nothing
    if (w.def.arch === 'gl' && !G.abilities.grenPick()) {
      if (press) { G.sfx.mech('empty'); if (t - (W.glNoneT ?? -9) > 1.5) { W.glNoneT = t; G.ui.toastSmall('💣 投擲物がない'); } }
      W.trigBuf = 0;
      return;
    }
    const interval = 60 / s.rpm / W.fireK(w, s);
    if (w.def.trait === 'rampUp') { if (trig) w.ramp += dt * w.def.tp.up; else w.ramp = Math.max(0, w.ramp - dt); }
    if (s.flame) {
      if (trig) { if (!W.flameLoop) W.flameLoop = loopOn('flame'); if (W.cool <= COOL_EPS) { W.cool = due() + interval; W.fireFlame(w, s); } }
      else if (W.flameLoop) { W.flameLoop.stop(); W.flameLoop = null; }
    } else if (s.charge) {
      if (trig) {
        w.charge += dt;
        if (Math.random() < 0.5) { const mp = W.muzzleWorld(); G.fx.add.spawn(mp.x, mp.y, mp.z, U.rand(-0.3, 0.3), U.rand(-0.3, 0.3), U.rand(-0.3, 0.3), 0.15, 0.05, 0.01, 0.6, 0.8, 1, 0.8, 0, 0); }
        // it fires the moment both the charge and the wait are done: the later of the two, if it came in this frame, and what of the
        // frame was left after it goes on into the next wait and the next charge
        if (w.charge >= s.charge && W.cool <= COOL_EPS) {
          const oc = w.charge - s.charge < dt ? w.charge - s.charge : Infinity, ow = cool0 > COOL_EPS ? -W.cool : Infinity, o = Math.min(oc, ow), k = o < Infinity ? U.clamp(o, 0, dt) : 0;
          W.cool = wait144(interval) - k; w.charge = k; W.shoot(w, s);
        }
      } else w.charge = Math.max(0, w.charge - dt * 2);
    } else if (s.burst) {
      if ((press || W.trigBuf > 0) && w.burstQ <= 0 && W.cool <= COOL_EPS) { w.burstQ = s.burst; W.trigBuf = 0; W.burstHits = 0; }
      // (a burst's first shot used to carry a whole frame when the gun was already ready - a fresh pull - so every burst after it came a
      // frame early, and at 120 Hz the rounding put a shot either side of a second's mark: due() carries only a wait that ran out now)
      if (w.burstQ > 0 && W.cool <= COOL_EPS) { w.burstQ--; W.cool = due() + interval; W.shoot(w, s); if (w.burstQ <= 0) W.cool += s.burstDelay; if (w.mag <= 0) w.burstQ = 0; }
    } else if (s.auto) {
      if (trig && W.cool <= COOL_EPS && (!s.spinup || w.spin >= s.spinup)) { W.cool = due() + interval; W.shoot(w, s); }
    } else {
      if (W.trigBuf > 0 && W.cool <= COOL_EPS) { W.trigBuf = 0; W.cool = due() + wait144(interval); W.shoot(w, s); }
    }
    if (W.cool < 0 && !trig) W.cool = 0;
  };

  // The wait a 144 Hz screen gave a gun that fires a shot a pull (and the charged one), the screen the game's feel was set on: it
  // started the wait afresh at each shot and counted whole frames until it was spent, so the wait was the gun's interval made up to a
  // whole number of 1/144 s frames (and where it was a whole number already, often one more: the floating point leaves a crumb - 0.75 s
  // was 109 frames). Every frame rate now waits that, carrying the rest of a frame: the rate a 144 Hz screen fired at.
  // (The guns that fire while held always carried the rest of the frame: their rate was the interval's own, and stays so.)
  const COOL_EPS = 1e-9, H144 = 1 / 144, w144 = new Map();
  function wait144(iv) {
    let r = w144.get(iv); if (r !== undefined) return r;
    let t = iv, n = 0; while (t > 0 && n < 100000) { t -= H144; n++; }
    r = n * H144; if (w144.size > 512) w144.clear(); w144.set(iv, r); return r;
  }
  // a reload that would do nothing now: rounds are not being spent (フルバースト and the like) and one is still in the gun, or the gun has none
  // to reload (無尽, 永久マガジン). The R key does nothing then and the phone's button is drawn dim (mobile.js)
  W.reloadIdle = function (w, s) { return !!w && !!s && (!!s.noReload || (G.player.stats.infAmmo > 0 && w.mag > 0)); };
  W.startReload = function (w, s) {
    if (w.reloading || w.mag >= s.mag || s.noReload) return; // (永久マガジン: never)
    if (G.Dual && G.Dual.waits(w)) return; // (a gun in each hand: one is loaded at a time)
    if (W.reloadIdle(w, s)) return; // (rounds that are not spent: nothing to reload while one is left)
    if (P.handsBlocked()) return;
    P.beginHands('reload');   // (an item, a throwable, a search ... are put down: player.js stopActions)
    let dur = s.reload;
    if (w.mag === 0 && P.has('s_tactical')) dur *= 0.6;
    if (w.mag === 0 && s.emptyLoad) dur *= 1 - s.emptyLoad; // (スピードローダー)
    // デュアルマガジン: the two are taped together - every other time the empty one is only turned over
    w.flipNow = !!s.flip && !w.flipped; if (w.flipNow) dur *= 1 - s.flip;
    const miss = Math.max(0, s.mag - w.mag);
    // Shell by shell: the reload stat is the time to fill it from empty; a shell takes 85% of it / the magazine and the pump the
    // other 15%, so a gun short of 1 shell is done far sooner than one short of 5 (every shell in at the same pace: see shellsIn).
    w.reloadPer = 0; w.reloadPump = false;
    if (s.reloadSeq === 'shells' && s.mag > 0) { w.reloadPer = dur * SHELL_PART / s.mag; dur = w.reloadPer * miss + dur * (1 - SHELL_PART); }
    w.reloading = true; w.reloadT = dur; w.reloadDur = dur; w.reloadEvents = 0;
    w.reloadBase = w.mag; w.reloadMiss = miss; w.reloadIn = 0; // (shell by shell: see shellsIn)
    w.pumpT = undefined; w.reloadOut = undefined; w.breaks = !!G.GunWork && G.GunWork.of(w.def) === 'break'; if (w.breaks) G.sfx.reloadPart ? G.sfx.reloadPart('rl_c_open', 'cylinder', 0.84) : G.sfx.mech('cylinder'); // (broken open: gunwork.js)
    // (its sounds: the recorded steps of its kind, from empty (a round to chamber) or not - audio.js reloadPlan; null: the synthesized ones)
    w.reloadEmpty = w.mag === 0; w.reloadPlan = G.sfx.reloadPlan ? G.sfx.reloadPlan(w.def.arch, s.reloadSeq, w.reloadEmpty, dur) : null;
    w.burstQ = 0; w.charge = 0;
    // (from empty: told once for each magazine run dry, not again when the reload is cut short and begun anew)
    const dry = w.mag === 0 && !w._dry; if (dry) w._dry = true;
    G.buffs.emit('onReload', { weapon: w, empty: dry });
  };
  // A gun loaded shell by shell: the shells it was short go in one at a time, one every reloadPer seconds whatever the count (the
  // reload is as long as the shells it needs: startReload), then the pump. Each one is in the magazine - and on the ammo counter -
  // the moment it goes in, with its own click.
  const SHELL_PART = 0.85;
  W.shellsIn = function (w, s, quiet) {
    if (!(w.reloadDur > 0) || w.reloadBase == null) return;
    const el = w.reloadDur - Math.max(0, w.reloadT), miss = w.reloadMiss || 0, per = w.reloadPer > 0 ? w.reloadPer : w.reloadDur * SHELL_PART / Math.max(1, miss);
    const n = Math.min(miss, Math.floor(el / per + 1e-9));
    while ((w.reloadIn || 0) < n) { w.reloadIn = (w.reloadIn || 0) + 1; w.mag = Math.min(s.mag, w.mag + 1); if (!quiet) G.sfx.reloadPart ? G.sfx.reloadPart('rl_g_shell', 'shell') : G.sfx.mech('shell'); }
    // the pump: worked when the hand is back from the last shell (its sound is 0.3 s to the slide home, in the closing part: faster in a
    // short one) - only from empty, or with the last shot's shell still in it: else one is in the chamber already (the reload is as long as before). pumpT, pumpK: when and how much
    // faster, for the hands (gunwork.js). A side by side is snapped shut then, whatever was in it
    const close = w.reloadDur - miss * per;
    if (!quiet && !w.reloadPump && n >= miss && w.reloadT <= close * 0.72) {
      w.reloadPump = true;
      if (w.breaks || w.reloadBase === 0 || w.spent) {
        w.spent = false;
        w.pumpT = G.game.time; w.pumpK = Math.max(1, (w.breaks ? 0.1 : 0.3) / (close * 0.72 + 0.04)); w.pumpOut = !w.breaks;
        const sn = w.breaks ? ['rl_c_close', 'boltFwd', 0.8] : ['rl_g_pump', 'pump', w.pumpK]; G.sfx.reloadPart ? G.sfx.reloadPart(sn[0], sn[1], sn[2]) : G.sfx.mech(sn[1]);
      }
    }
  };
  // A reload cut short (another action began, the gun was put away): it starts over the next time. A gun loaded shell by shell keeps
  // the shells already in.
  W.interruptReload = function (w) {
    if (!w || !w.reloading) return;
    const s = W.stats(w);
    if (s.reloadSeq === 'shells') W.shellsIn(w, s, true);
    w.reloading = false; w.reloadT = 0;
    if (G.sfx.reloadStop) G.sfx.reloadStop();   // (what of its sound is still going stops with it)
  };
  W.reloadSounds = function (w, s) {
    const k = 1 - w.reloadT / w.reloadDur;
    const seqs = {
      mag: [[0.15, 'magOut'], [0.6, 'magIn'], [0.85, 'boltFwd']],
      cyl: [[0.1, 'cylinder'], [0.45, 'shell'], [0.75, 'magIn'], [0.9, 'click']],
      bolt: [[0.12, 'boltBack'], [0.5, 'magIn'], [0.85, 'boltFwd']],
      shells: [], // (the shells' own clicks and the pump: shellsIn)
      box: [[0.1, 'boltBack'], [0.3, 'magOut'], [0.65, 'magIn'], [0.9, 'boltFwd']],
      tube: [[0.2, 'magOut'], [0.7, 'magIn'], [0.9, 'click']],
      tank: [[0.15, 'magOut'], [0.6, 'cell'], [0.85, 'click']],
      cell: [[0.15, 'magOut'], [0.55, 'cell'], [0.85, 'click']],
    }[s.reloadSeq] || [];
    // (the recorded steps where its kind has them (startReload: w.reloadPlan), each one a thing to play; the synthesized ones by name)
    const plan = w.reloadPlan || seqs;
    while (w.reloadEvents < plan.length && k >= plan[w.reloadEvents][0]) { const e = plan[w.reloadEvents][1]; if (typeof e === 'function') e(); else G.sfx.mech(e); w.reloadEvents++; }
  };

  // the model the shots come out of, for as long as the other hand's gun has its turn (js/dual.js). Returns the one before
  W.useModel = (m) => { const o = model; model = m; return o; };
  W.muzzleWorld = function () {
    { const m = G.Dual && G.Dual.muzzle(); if (m) return m; }
    if (!model) return G.camera.position.clone();
    // map viewmodel-camera space point into world via the main camera (same orientation)
    const p = model.muzzle.clone();
    model.group.updateMatrixWorld(true);
    // (looked over as it goes off: from where it is carried, not from where it has been turned to - gunlook.js)
    const c = G.GunLook ? G.GunLook.carried(model.group) : null;
    const wp = c ? p.multiply(model.group.scale).applyQuaternion(c.q).add(c.p) : model.group.localToWorld(p); // in vm camera space (vmCam at origin, identity)
    wp.z *= 0.9;
    return G.camera.localToWorld(wp);
  };

  const tmpO = V(), tmpDir = V();
  // 羽根の銃床: the plain knife's moveMul (the top weight tier, 1.00; data_weapons.js MOVE)
  W.GALE_MOVE = (G.MELEE_BY_ID && G.MELEE_BY_ID.m_basic && G.MELEE_BY_ID.m_basic.moveMul) || 1;
  W.currentSpread = function (s) {
    if (W.rapidLeft()) return 0;
    const st = P.stats;
    const ads = W.adsT;
    let sp = U.lerp(s.spread * Math.max(0.2, 1 + st.hipSpread), s.adsSpread, ads);
    // (羽根の銃床: moving and being in the air add nothing to the spread)
    const mv = s.galeFire ? 0 : Math.min(1.5, P.speedH / 8);
    sp *= 1 + mv * 0.8 * (1 + (s.moveSpread || 0)) * (1 - ads * 0.6);
    if (!P.grounded && !s.galeFire) sp *= 1.6;
    if (P.crouching && P.grounded) sp *= 0.75;
    if (P.has('h_still') && P.speedH < 0.5) sp *= 0.7;
    const cm = G.Classes ? G.Classes.spreadMul(ads) : 1; // (狙撃手: from the hip it scatters; 突撃兵: less with 全力疾走 - the bloom too)
    sp *= cm;
    sp += P.weapon.bloom * (1 - ads * 0.5) * Math.min(1, cm);
    return sp;
  };
  // how far a gun is into its last rounds, those that turn the ammo counter red (ui.js): 0 before them, more with each, 1 at the very last.
  // Its shot thins out by it (audio.js A.thin). None while no round is spent, for a gun of heat or of one or two rounds, or for one whose
  // rounds come back by themselves (永久マガジン: it would fire on at its last one)
  W.lowK = function (w, s) {
    if (P.stats.infAmmo > 0 || s.heat || s.noReload || !(s.mag >= 3)) return 0;
    const n = Math.floor(Math.max(1, s.mag * 0.25)), m = Math.max(0, w.mag); return m > n ? 0 : (n - m + 1) / (n + 1);
  };
  W.shoot = function (w, s) {
    if (G.CastAnim) G.CastAnim.cut('fire');   // (a shot cuts a skill's motion short at once)
    if (G.game.search) G.game.cancelSearch('射撃で探索を中断');
    const st = P.stats, t = G.game.time;
    // ammo (無尽: no magazine - the round heats it instead, W.heatShot)
    const save = st.infAmmo > 0 || Math.random() < s.ammoSave;
    if (s.lastK && W.lastRounds(w, s)) s = Object.assign({}, s, { dmg: s.dmg * (1 + s.lastK), hot: true });
    if (s.heat) W.heatShot(w, s, save); else if (!save) w.mag--;
    if (w.def.one && save && !(st.infAmmo > 0)) W.cool = Math.min(W.cool, 1.1); // (a rocket that was not spent is ready at once, 弾薬庫)
    w._dry = false; // (W.startReload)
    // a grenade launcher's round is one of your throwables, the one chosen with T: one is used a shot (W.glLoad), none by a shot that costs no round
    if (w.def.arch === 'gl') {
      const gid = G.abilities.grenPick();
      if (gid) { if (!save) G.abilities.grenSpend(gid); s = Object.assign({}, s, { glRound: gid }); G.buffs.emit('onGrenade', { id: gid, gl: true }); G.ui.refreshItems(); }
    }
    P.lastShotT = t;
    const o = G.camera.position.clone();
    const fwd = P.look();
    const spreadDeg = W.currentSpread(s);
    if (G.Classes) s = G.Classes.shot(s); // 一点集中 (狙撃手): the gauge makes this shot hit harder; it pierces one
    const pellets = s.pellets || 1;
    const muzzle = W.muzzleWorld();
    const doubled = Math.random() < s.doubleShot;
    // 黄金律: load coins into the round
    if (w.def.trait === 'goldrush') { const run = G.game.run; if (run.coins >= 3) { run.coins -= 3; s = Object.assign({}, s, { dmg: s.dmg * 2.2, goldShot: true }); } }
    // 月影 (moon): every 6th round is a sure crit that pierces two and lays ice
    if (w.def.trait === 'moon') { w.moonN = (w.moonN || 0) + 1; if (w.moonN >= 6) { w.moonN = 0; s = Object.assign({}, s, { pierce: (s.pierce || 0) + 2, moonShot: true, elOv: 'ice' }); G.fx.flash(muzzle, 0xbfd8ff, 60, 0.12, 14); } }
    // 魔弾のトリガー: a crit leaves the next shot a sure crit
    if (s.critChain && w.critNext) { w.critNext = false; s = Object.assign({}, s, { forceCrit: true }); }
    if (s.critChain) s = Object.assign({}, s, { crTok: { hit: false } }); // (this shot's: its hits count once among them, critRun)
    s = Object.assign({}, s, { tok: {} }); // (this shot's mark, info.tok: every pellet, every foe it goes through, its blasts and its bounces carry it, for the boons that count a shot once)
    { const m = W.cloakMark(); if (m) s = Object.assign({}, s, { ck: m }); }
    // 蒼海 (tide): aimed at a foe with water on it, every pellet goes to the centre
    let tideLock = false;
    if (w.def.trait === 'tide') { const th = G.enemies.raycast(o, fwd, 45, 0.3); if (th && G.Elem.auraOf(th.e) === 'water') tideLock = true; }
    const sets = doubled ? 2 : 1, fan = W.fanOf(s), tok2 = {}; // (tok2: 時計仕掛けのトリガー's second shot has a mark of its own)
    for (let k = 0; k < sets; k++) for (let i = 0; i < pellets; i++) {
      const dir = tideLock ? coneDir(fwd, THREE.MathUtils.degToRad(0.4)) : coneDir(fwd, THREE.MathUtils.degToRad(spreadDeg + (k ? 0.6 : 0)), pellets > 1 && s.duck);
      if (s.proj) W.fireProjectile(w, s, muzzle, o, dir);
      else W.traceShot(w, s, o, dir, muzzle, pellets);
      if (fan) W.fanRounds(w, fan, o, dir, muzzle, pellets); // (弾幕)
      // 時計仕掛けのトリガー: the same round again along the same line, 0.5 s later
      if (s.echoShot) { const o2 = o.clone(), d2 = dir.clone(), m2 = muzzle.clone(), s2 = Object.assign({}, s, { dmg: s.dmg * 0.6, echoShot: 0, critChain: 0, ck: null, tok: tok2 }), area = G.game.area; setTimeout(() => { if (!G.game || G.game.area !== area || P.dead) return; if (s2.proj) W.fireProjectile(w, s2, m2, o2, d2); else W.traceShot(w, s2, o2, d2, m2, pellets); G.fx.flash(m2, 0xb0a0ff, 20, 0.06, 6); }, 500); }
    }
    // 副砲: every 10th shot, a small grenade goes out towards the aim point
    if (s.underGL) {
      w.ugN = (w.ugN || 0) + 1;
      if (w.ugN >= 10) {
        w.ugN = 0;
        const v = fwd.clone().multiplyScalar(30); v.y += 3;
        G.combat.spawnProjectile({ kind: 'grenade', pos: muzzle.clone(), vel: v, grav: 14, owner: 'player', dmg: Math.max(40, s.dmg * 2.2), radius: 0.1, explode: 3.2, life: 3, weapon: w, onHitEnemyExplode: true, info: { src: 'explosion', weapon: w } });
        G.sfx.launcher && G.sfx.launcher('gl'); G.fx.flash(muzzle, 0xffb060, 30, 0.08, 8);
      }
    }
    // feedback
    const silent = model && model.suppressed || w.def.trait === 'silent' || !!s.hush;
    // (a pump, a bolt: worked by hand after it, in the time there is - gunwork.js; heard then too)
    const byHand = G.GunWork ? G.GunWork.of(w.def) : null, two = !!G.Dual && G.Dual.on(), work = byHand ? (two ? G.GunWork.plan(w.def, W.cool > 0.05 ? W.cool : 60 / s.rpm) : G.GunWork.shot(w, model, W.cool > 0.05 ? W.cool : 60 / s.rpm)) : null;
    const bang = () => { if (s.proj && s.sound !== 'nail') G.sfx.launcher(s.sound); else if (s.sound === 'tesla') { G.sfx.zap(null); G.sfx.gun('nail', { vol: 0.5, suppressed: silent }); } else if (s.sound === 'rail') { if (silent) G.sfx.gun('rail', { suppressed: true, id: w.def.id, trait: w.def.trait, rar: (w.def.base || w.def).rarity }); else G.sfx.launcher('rail'); } else G.sfx.gun(s.sound, { suppressed: silent, auto: s.auto || s.autoShot, id: w.def.id, trait: w.def.trait, rar: (w.def.base || w.def).rarity, work }); }, low = s.hot ? 0 : W.lowK(w, s);
    if (low && G.sfx.thin) G.sfx.thin(low, bang); else bang();
    if (s.hot && !silent) G.sfx.hotRound();
    // the foes round about hear it (enemies.js E.heardShot): how far goes by the kind of gun, a quarter of it suppressed
    if (G.enemies.heardShot) G.enemies.heardShot(muzzle, w.def.arch, s.mute ? 2 : silent);
    const hider = model && model.flashHider ? 0.4 : 1; // (フラッシュハイダー: a smaller muzzle flash)
    if (!silent) G.fx.flash(muzzle, 0xffb060, (s.sound === 'shotgun' ? 45 : 25) * hider * (s.hot ? 1.8 : 1), 0.06, hider < 1 ? 7 : 10);
    if (s.hot) G.fx.sparks(muzzle.clone().addScaledVector(fwd, 0.1), fwd, 6, 0xffa050, 9); // (強装マガジン's last rounds: more powder behind each)
    anim.flash = silent ? 0.02 : hider < 1 ? 0.03 : 0.05; anim.flashS = silent ? 0.35 : hider < 1 ? 0.6 : 1;   // (a suppressor: a spark of it; a flash hider: a small one without its jet)
    // (the spread a string of fire builds and the jolt of the screen go by the gun's recoil number as they always have: s.bloomRec keeps
    // the part of it the recoil attachments took off before they each got a kind of recoil of their own; the view's kick: W.recoilShot)
    const crouchRec = P.crouching && P.grounded ? 1 - (s.crouchRecoil || 0) : s.stillRecoil && still() ? 1 - s.stillRecoil : 1;
    const rec = s.recoil * (s.bloomRec || 1) * crouchRec * (1 - W.adsT * 0.35);
    W.recoilShot(w, s);
    w.bloom = Math.min(6, w.bloom + rec * 0.12);
    P.addShake(Math.min(0.2, rec * 0.06));   // (through a scope the whole shake is less by its power: player.js postMove)
    // shell ejection
    // (one worked by hand: as it is worked)
    if (!byHand && Math.random() < 0.8) W.ejectCase(s);
    G.buffs.emit('onShoot', { weapon: w });
    if (G.abilities.shadows) G.abilities.shadowCopy(s.dmg * (s.pellets || 1), false, s.proj || s.noFall ? null : (d) => W.fallAt(w, s, d)); // (影分身: the shadows fire with you)
    // 残響: every 4th shot, phantom rounds chase nearby foes
    if (w.def.trait === 'echo') {
      w.echoN = (w.echoN || 0) + 1;
      if (w.echoN % 4 === 0) {
        const tg = G.enemies.list.filter((e) => e.alive && !e.ally && e.centerPos().distanceTo(o) < 40).sort((a, b) => a.centerPos().distanceTo(o) - b.centerPos().distanceTo(o)).slice(0, 3);
        for (const e of tg) { G.fx.tracer(muzzle, e.centerPos(), 0xb0d8ff, 0.03, 0.25); G.combat.damageEnemy(e, s.dmg * 0.9, { src: 'bullet', weapon: w, proc: true, noMarker: true }); }
      }
    }
    G.WearLook.shot(w, muzzle, fwd);
    if (G.MythicStage && w.def.mythic) G.MythicStage.shot(w, s, muzzle, fwd, tideLock); // (a mythic's own muzzle, trail and sound: mythic_stage.js)
  };
  // ---- 連続射撃 (abilities.js 'sk_rapid'): while it lasts and rounds are left, the trigger of the gun in hand fires the skill's own rounds
  // (out of an arm of its own, SNAP, in the hands for as long: fired from the hip, never aimed. all: the sights' button lets go what is left, one
  // right after another)
  // (o: n, dmg, pierce, iv s between them, last: the last one's damage x, back: a kill gives one). They are no rounds of the gun: none
  // from the magazine, none of its trait, falloff, spread, bolt or charge; your boons and crits, and the element it carries, go with them
  let RP0 = null, snapT = -9;   // (snapT: when its last round went off; the gun stays up a moment for its kick)
  const snapEnd = () => !(RP0 && RP0.n > 0) && G.game.time < snapT && W.stood === SNAP;
  const SNAP = (G.WEAPON_BY_ID.sk_snap = { id: 'sk_snap', name: '速射カービン', arch: 'rifle', parts: 'snap', rarity: 'common', finish: 'dark', own: true, draw: 0.2, quit: () => W.rapidStop() });
  W.RUSH = 0.05;
  W.rapidStop = () => { RP0 = null; snapT = -9; if (P && P.temps.has('sk_rapid')) G.combat.untemp('sk_rapid'); };
  W.rapidStart = function (o) {
    let i = P.wIdx; if (!P.weapons[i]) i = P.weapons.findIndex((x) => x);
    if (i < 0 || !P.weapons[i]) return false;
    if (P.meleeMode || i !== P.wIdx) W.switchTo(i);
    const w = P.weapons[i]; W.interruptReload(w); w.burstQ = 0; w.charge = 0; w.spin = 0;
    for (const k of ['flameLoop', 'spinLoop']) if (W[k]) { W[k].stop(); W[k] = null; }
    snapT = -9; RP0 = Object.assign({ max: o.n }, o); W.cool = Math.min(W.cool || 0, 0.2);
    return true;
  };
  // An ability that fires something of its own in place of the weapon carried stands in the weapon's place in every HUD for as long as it
  // lasts (nuihud.js, mobilehud.js, ui.js). Each puts itself on this list: { id, on, name, icon, art (a drawing of it, in bone), n, max (what
  // it has left; n null: nothing to count; no n: without end), slots (what stands where the other weapons do), gun (its own arm, the def
  // of it while it is in the hands, else null: taken up in place of the gun carried, here and on every other screen, by G.WEAPON_BY_ID) }.
  // tests/standin_check.js
  W.standIns = [{ id: 'rapid', on: () => { const r = W.rapidLeft(); return !!(r && !r.pod) || (snapEnd() && !!P.weapon && !P.meleeMode); }, name: () => SNAP.name, icon: () => G.SKILL_BY_ID.sk_rapid.icon,
    art: () => '<svg class="nh-si" viewBox="0 0 264 104" fill="#F4EFE4"><path d="M8 38h6v-5h8v5h5v-5h8v5h5v-5h8v5h34v-4h6v4h5v-4h6v4h5v-4h6v4h5v-4h6v4h8v-9h76l10 7 42 4 12 2v42h-10l-34-26h-16l10 38h-22l-14-36h-48v8h-34v26h-14V62H56V50H8z"/></svg>',
    n: () => (RP0 ? RP0.n : 0), max: () => (RP0 ? RP0.max : ''), gun: () => SNAP, rack: () => { const t = RP0 && RP0.n > 0 ? P.temps.get('sk_rapid') : null; return t ? { n: RP0.n, max: RP0.max, t: t.t, T: t.max } : null; },
    get slots() { return RP0 && RP0.all ? '<div class="wslot rb-sl"><b>右クリック</b><span class="nh-none">撃ち切り</span></div>' : ''; } }];
  W.standIn = () => W.standIns.find((q) => q.on()) || null;
  W.standGun = () => { const q = W.standIn(); return (q && q.gun && P && P.weapon && q.gun()) || null; };
  W.stood = null;   // (the one the hands were last given: another wanted, they are given that)
  // (the id of the gun seen in your hands)
  W.handId = () => { const d = W.standGun(); return d ? d.id : P && P.weapon ? P.weapon.id : ''; };
  // (jolted by a shot of its own: back in the hands, no climb of the view)
  W.standKick = (k) => { if (!W.stood) return; anim.kw = 14; anim.kv += k * anim.kw / 0.46; anim.flash = 0.05; anim.flashS = 1.1; };
  // what is left of it ({ n, max }), a gun in hand; null: it is not on
  W.rapidLeft = () => (RP0 && RP0.n > 0 && P && P.temps.has('sk_rapid') && P.weapon && !P.meleeMode ? RP0 : null);
  // (for a save, plain: js/midsave.js. Nothing kept of it, as in a save from before it was: it is over)
  W.rapidKeep = () => (RP0 && RP0.n > 0 && P.temps.has('sk_rapid') ? Object.assign({}, RP0) : undefined);
  W.rapidBack = function (o) { RP0 = o && o.n > 0 && P.temps.has('sk_rapid') ? Object.assign({}, o) : null; if (!RP0) P.temps.delete('sk_rapid'); };
  W.rapidRun = function (w, s, trig, due) {
    const rush = RP0.rush; if (rush) W.cool = Math.min(W.cool, W.RUSH);
    if (!(trig || rush || W.trigBuf > 0)) { if (W.cool < 0) W.cool = 0; return; }
    if (W.cool > COOL_EPS) return;
    W.trigBuf = 0; W.cool = due() + (rush ? W.RUSH : RP0.iv);
    W.rapidShot(w, s);
    if (RP0.n <= 0) { snapT = G.game.time + 0.28; G.combat.untemp('sk_rapid'); W.cool = Math.max(W.cool, 0.25); }
  };
  W.rapidShot = function (w, s) {
    const R = RP0, lastOne = R.n === 1; R.n--;
    if (G.CastAnim) G.CastAnim.cut('fire');
    if (G.game.search) G.game.cancelSearch('射撃で探索を中断');
    P.lastShotT = G.game.time;
    const o = G.camera.position.clone(), fwd = P.look(), muzzle = W.muzzleWorld(), d = w.def;
    const own = Object.assign(Object.create(w), { def: Object.assign({}, d, { trait: null, tp: {}, mythic: false, pull: 0 }) }); // (the gun without its trait)
    const dmg = R.dmg * (lastOne ? R.last : 1), one = {};
    const r = { dmg, headMul: 2 + (P.stats.headMul || 0), pierce: R.pierce + (P.stats.pierce || 0), ricochet: P.stats.ricochet || 0, critChance: 0, shieldMul: 1, noFall: true, range: 300, sound: 'dmr', tok: {}, sk: 'sk_rapid',
      onHit: (e, info) => {
        if (info.head && !one.head) { one.head = true; if (G.Classes) G.Classes.focusAdd(0.2); }
        if (R.back && R === RP0 && !e.lobbyDummy && G.combat.felled(e)) { R.n++; R.max = Math.max(R.max, R.n); }
      } };
    { const m = W.cloakMark(); if (m) r.ck = m; }
    W.traceShot(own, r, o, fwd, muzzle, 1);
    G.fx.tracer(muzzle, o.clone().addScaledVector(fwd, 60), 0x9cc8f0, lastOne ? 0.05 : 0.03, 0.07);
    const silent = !!(model && model.suppressed) || d.trait === 'silent' || !!s.hush;
    G.sfx.gun('dmr', { id: 'sk_rapid', suppressed: silent, vol: lastOne ? 1 : 0.85 }); G.sfx.mech('boltFwd', 0.05, 0.4);
    if (G.enemies.heardShot) G.enemies.heardShot(muzzle, d.arch, s.mute ? 2 : silent);
    if (!silent) G.fx.flash(muzzle, 0xa8ccff, 25, 0.06, 10);
    anim.flash = silent ? 0.02 : 0.05; anim.flashS = silent ? 0.35 : 1; if (W.stood === SNAP) { anim.kw = 14; anim.kv += 0.55 * anim.kw / 0.46; }
    // (a small even kick whatever the gun: its own profile, brought to about the same climb)
    W.recoilShot(w, { recoil: ((G.WEAPON_ARCH[d.arch] || d).recoil || 1) * 1.6 / (W.RECOIL[d.arch] || W.RECOIL.rifle).v, rpm: 60 / R.iv });
    P.addShake(0.03); W.ejectCase(s);
    G.buffs.emit('onShoot', { weapon: w });
    if (G.abilities.shadows) G.abilities.shadowCopy(dmg, false, null);
  };
  // 弾幕 (abilities.js A.FAN): the rounds that go out to the sides of each round of a shot while it lasts. They are rounds of the shot
  // as a ricochet's are (s copied, its damage cut: what a hit sets off, a boon, an element, a burst, goes off as for the shot) and cost
  // nothing from the magazine; turned about the view's up (without the shake's roll), so they spread left and right of where you look; their tracer thinner, amber
  W.fanOf = function (s) {
    const st = P.stats, n = Math.round(st.fanN || 0); if (!(n > 0) || !(st.fanK > 0)) return null;
    const F = G.abilities.FAN;
    return { n, s: Object.assign({}, s, { dmg: s.dmg * st.fanK, fan: true, echoShot: 0 }), up: V(Math.sin(P.yaw) * Math.sin(P.pitch), Math.cos(P.pitch), Math.cos(P.yaw) * Math.sin(P.pitch)), deg: [F.deg, F.deg2] };
  };
  W.fanRounds = function (w, f, o, dir, muzzle, pellets) {
    for (let j = 0; j < f.n; j++) for (const sg of [-1, 1]) {
      const d = dir.clone().applyAxisAngle(f.up, sg * THREE.MathUtils.degToRad(f.deg[Math.min(j, f.deg.length - 1)]));
      if (f.s.proj) W.fireProjectile(w, f.s, muzzle, o, d); else W.traceShot(w, f.s, o, d, muzzle, pellets);
    }
  };
  // (duck: [across, up] - ダックビルチョーク lays the cone flat: so much of it to the sides, so little up and down)
  W.DUCK = [2, 0.5];
  function coneDir(fwd, ang, duck) {
    if (ang <= 0) return fwd.clone();
    const r = Math.sqrt(Math.random()) * Math.tan(ang * 0.5);
    const th = Math.random() * Math.PI * 2;
    const up = Math.abs(fwd.y) > 0.99 ? V(1, 0, 0) : V(0, 1, 0);
    const right = V().crossVectors(fwd, up).normalize();
    const u2 = V().crossVectors(right, fwd).normalize();
    const kx = duck ? W.DUCK[0] : 1, ky = duck ? W.DUCK[1] : 1;
    return fwd.clone().addScaledVector(right, Math.cos(th) * r * kx).addScaledVector(u2, Math.sin(th) * r * ky).normalize();
  }
  W.coneDir = coneDir;
  // a round that bursts where it strikes (s.hitBlast: { r, k } - k of the round's damage within r; s.burst is a burst rifle's number of rounds; フルバースト's 爆ぜる弾, ultimates.js)
  const burstAt = (pt, s, fall) => G.combat.explode(pt, s.hitBlast.r, s.dmg * s.hitBlast.k * (fall || 1), { src: 'explosion', small: true, proc: true, color: 0xff9a40 });
  // 魂喰らいの弾: what this arm has taken so far (half of it carries into a new area)
  const soulOf = (w) => { if (w.soulArea !== G.game.area) { w.soul = (w.soul || 0) / 2; w.soulArea = G.game.area; } return w.soul || 0; };
  // 透明化: the first attack made under it that lands is a sure crit, with its own share on the multiplier (add), and ends it. The whole of
  // that attack is: every pellet, every foe a swing goes through, a rocket or a grenade and what it scatters. An attack made under it
  // carries its mark (W.cloakMark: s.ck of a shot, info.ck of a blow); the first of them to land takes it (W.cloakHit, told by combat.js
  // damageEnemy), and one made before or after it has no part in it
  let ck = null, ckN = 0;
  W.cloakOn = function (add) { ck = { add, by: 0 }; };
  W.cloakKeep = () => (ck && !ck.by && P.temps.has('cloak') ? ck.add : undefined); // (for a save, as W.rapidKeep)
  W.cloakBack = function (add) { ck = null; if (typeof add === 'number' && P.temps.has('cloak')) W.cloakOn(add); };
  W.cloakMark = () => (ck && !ck.by && P.temps.has('cloak') ? { c: ck, n: ++ckN } : null);
  W.cloakHit = function (info) {
    const m = info.ck, c = m.c; if (c.by && c.by !== m.n) return;
    if (!c.by) { c.by = m.n; if (c === ck) G.combat.untemp('cloak'); }
    info.forceCrit = true; info.cloakAdd = c.add;
  };
  // a sure crit, whatever kind of round it is: 月影 / 魔弾のトリガー, 神の眼 (aimed, on the head), 急所撃ち (透明化's: above)
  const sureCrit = (s, info, ads) => {
    if (s.moonShot || s.forceCrit || (s.godEye && ads && info.head) || (G.Classes && G.Classes.sureCrit(s, info))) { info.forceCrit = true; info.cloakMul = info.cloakMul || 1; }
  };
  // 魔弾のトリガー: a crit leaves the next shot a sure crit, for as many in a row as it allows. A shot counts once, however many of its
  // rounds hit (a doubled shot, pellets, a round through two): it is a crit if one of them was, and further hits of it change nothing
  // the crit chance a round takes with it: the gun's, and that of its sight while you look through it (猟師の照準器, 千里眼)
  const critOf = (s, ads) => s.critChance + (ads ? s.adsCrit || 0 : 0);
  const critRun = (w, s, info) => { const tk = s.crTok; if (tk && tk.hit) return; if (info.wasCrit) { if (tk) tk.hit = true; w.critRun = (w.critRun || 0) + 1; if (w.critRun <= s.critChain) w.critNext = true; else { w.critRun = 0; w.critNext = false; } } else if (!s.forceCrit) w.critRun = 0; };

  // distance falloff: full damage up close, fading towards the weapon's range (long-range arms such as snipers / marksman rifles keep full damage)
  W.fallAt = function (w, s, dist) {
    const f = dist > s.range ? Math.max(0.45, 1 - (dist - s.range) / s.range * 0.55) : 1, FP = W.FALLOFF[w.def.arch];
    return FP ? Math.min(f, 1 - (1 - FP[1]) * U.clamp((dist / s.range - FP[0]) / (1 - FP[0]), 0, 1)) : f;
  };
  W.traceShot = function (w, s, o, dir, muzzle, pellets, depth, exclude) {
    depth = depth || 0;
    const maxD = 300;
    const wh = G.world.raycast(o, dir, maxD);
    const limit = wh ? wh.t : maxD;
    const hits = G.enemies.raycastAll(o, dir, limit, exclude, s.beam || 0); // (一閃 of the 狙撃手: a shaft of light 0.8 m across)
    // 追尾弾: a round that hits no foe turns, 0.4 s later, towards the nearest one within 20 m (70%)
    if (!hits.length && depth === 0 && !s.guided && P.has('h_myth')) seekLate(w, s, wh ? wh.point.clone() : o.clone().addScaledVector(dir, 40));
    let pierce = s.pierce || 0;
    let end = wh ? wh.point : o.clone().addScaledVector(dir, maxD);
    let stopped = false;
    const pmul = pellets > 1 ? 1 : 1;
    for (const h of hits) {
      const hp = o.clone().addScaledVector(dir, h.t);
      const dist = h.t;
      let fall = W.fallAt(w, s, dist);
      if (h.e.noFalloff || s.noFall) fall = 1; // the last guardian stands across the void: every gun has to reach it (隕鉄のバレル: always)
      const info = {
        src: 'bullet', head: h.part === 'head', part: h.part, headMul: s.headMul, weapon: w, dir: dir.clone(), pos: hp,
        elem: s.elem, elemChance: s.elemChance, el: s.elOv || G.Elem.wEl(w), elBonus: G.Elem.coreDmg(w), burn: s.burn, iceSlow: s.iceSlow, shieldMul: s.shieldMul, critBonus: critOf(s, P.adsActive), critMulAdd: s.critMul || 0, eliteBonus: s.eliteDmg || 0,
        knock: (s.trait === 'knockback' || w.def.trait === 'knockback' ? 8 : 0) + (P.stats.knock ? 3 : 0) + (pellets > 1 ? 0.6 : 0.3),
        lowHit: hp.y < h.e.pos.y + h.e.height * 0.35, tok: s.tok,
      };
      if (s.sk) info.sk = s.sk;
      if (w.def.trait === 'execute' && !h.e.boss && !h.e.elite && h.e.hp < h.e.maxHp * w.def.tp.hp) info.forceExecute = true; // (処刑: not on guardians nor elites)
      // 暗殺者の消音器: while you are not to be seen (invisible, in smoke), and a foe that is not on to you (cannot see you, or a decoy has it), takes more
      if (s.hush && (P.stats.invis > 0 || P.smokeT > 0 || h.e.hasLOS === false || G.combat.luredBy(h.e))) info.hushMul = 1 + s.hush;
      let dmg = s.dmg * fall * pmul * (info.hushMul || 1) * (1 + (s.soulAmmo ? soulOf(w) : 0)); // (魂喰らい: what the arm has taken so far)
      if (info.forceExecute) dmg = h.e.hp + h.e.shield + 1;
      if (s.ck) info.ck = s.ck;
      sureCrit(s, info, P.adsActive); // (月影 / 魔弾のトリガー, 神の眼, 急所撃ち)
      G.combat.damageEnemy(h.e, dmg, info);
      if (s.onHit) s.onHit(h.e, info);
      if (s.focusShot && G.Classes) G.Classes.focusHit(h.e, info, s); // the gauge back on a head, 一発入魂's rounds (狙撃手)
      if (s.beam) { G.fx.sparks(hp, null, 12, 0x9fd4ff, 8); G.fx.flash(hp, 0x9fd4ff, 30, 0.12, 6); }
      if (s.hitBlast) burstAt(hp, s, fall); // (a round of フルバースト's 爆ぜる弾: ultimates.js)
      if (s.explo || w.def.trait === 'explosiveRounds') G.combat.explode(hp, w.def.trait === 'explosiveRounds' ? Math.max(1.6, w.def.tp.r) : 1.6, s.dmg * (w.def.trait === 'explosiveRounds' ? Math.max(0.6, w.def.tp.k) : s.explo) * fall, { src: 'explosion', small: true, proc: true });
      if (w.def.trait === 'chainHit' && Math.random() < w.def.tp.p) { G.combat.chain(h.e, w.def.tp.n, s.dmg * w.def.tp.k, 9, { src: 'bullet', proc: true }); G.fx.strike(h.e.centerPos()); }
      if (s.chain) { G.combat.chain(h.e, s.chain, s.dmg * 0.6, 8, { src: 'bullet', proc: true, icdKey: 'w:' + w.def.id }); if (Math.random() < 0.35) G.fx.strike(h.e.centerPos()); }
      if (w.def.trait === 'shock' && Math.random() < 0.2) G.fx.strike(h.e.centerPos());
      if (w.def.trait === 'headhunter' && info.head && (w._hhN = (w._hhN || 0) + 1) >= 3) { w._hhN = 0; G.combat.refillN(2); } // (every third: at two for each one a big head was shot at without end, never a reload)
      if (w.def.trait === 'voidmaw' && h.e.alive && !G.combat.unmoved(h.e)) { const to = P.pos.clone().sub(h.e.pos).setY(0); if (to.lengthSq() > 4) h.e.knockback(to.normalize(), 3.5); W.markPlain(h.e, 3); }
      if (w.def.trait === 'hive' && W.bees.length < 12 && h.e.alive) W.bees.push({ e: h.e, pos: hp.clone(), t: 3, dmg: s.dmg * 0.6, w, area: G.game.area });
      if (w.def.trait === 'crown' && info.head) W.crown(h.e);
      if (w.def.trait === 'moon' && info.wasCrit && G.combat.felled(h.e)) w.moonN = Math.min(5, (w.moonN || 0) + 2);
      if (s.critChain) critRun(w, s, info);
      if (s.headRush && info.head) w.rushT = G.game.time; // (競技用トリガー)
      if (w.def.trait === 'stormcall' && info.head) { G.fx.strike(hp, 0xd0e0ff, true); G.combat.chain(h.e, 5, s.dmg * 1.2, 14, { src: 'bullet', proc: true }); G.sfx.zap(hp); }
      if (G.MythicStage && w.def.mythic) G.MythicStage.hit(w, h.e, hp, info, s);
      if (w.def.pull || s.pull) { /* projectile only */ }
      // ricochet to another enemy
      if (depth < (s.ricoN || 2) && (Math.random() < s.ricochet || P.temps.has('ricostorm'))) {
        const ex = new Set(exclude || []); ex.add(h.e); // (on to one it has not been through yet: past those it would fly, and strike nobody)
        const t2 = G.enemies.nearest(hp, 16, ex);
        if (t2) {
          const d2 = t2.centerPos().sub(hp).normalize();
          G.fx.tracer(hp, t2.centerPos(), 0xffe0a0, 0.02, 0.08);
          W.traceShot(w, Object.assign({}, s, { pierce: 0, dmg: s.dmg * (P.temps.has('ricostorm') ? (W._ricoMul || 1) : 1) }), hp.clone().addScaledVector(d2, 0.2), d2, hp, 1, depth + 1, ex);
          G.sfx.ricochet(hp);
        }
      }
      end = hp;
      if (pierce-- <= 0) { stopped = true; break; }
    }
    if (G.Strata.doors.length) for (const [dr] of G.Strata.doorsOnRay(o, dir, o.distanceTo(end))) G.Strata.hitDoor(dr, s.dmg, 'bullet');
    // tracer
    if (s.fan && muzzle) { // (a round of 弾幕: thinner than the shot's, amber)
      if (pellets <= 1 || Math.random() < 0.35) G.fx.tracer(muzzle, end, 0xffbe46, pellets > 1 ? 0.008 : 0.013, 0.05);
    } else if (s.beam && muzzle && depth === 0) { // 一閃: the shaft of light from the muzzle to the wall it stops at
      const bEnd = wh ? wh.point : o.clone().addScaledVector(dir, 120);
      if (G.vfx.focusBeam) G.vfx.focusBeam(muzzle, bEnd, 0x6ab8ff);
      G.fx.flash(muzzle, 0x9fd4ff, 70, 0.14, 10);
      if (G.sfx.focusBeam) G.sfx.focusBeam();
    } else if (muzzle && (pellets <= 1 || Math.random() < 0.35)) {
      const wel = G.Elem.wEl(w);
      const col = s.goldShot ? 0xffd040 : s.hitBlast ? 0xff9a40 : s.elOv ? G.Elem.BY[s.elOv].hex : wel ? G.Elem.BY[wel].hex : s.sound === 'tesla' ? 0xe0e8ff : s.elem === 'poison' ? 0xb0e070 : 0xffd8a0;
      if (s.sound === 'tesla') G.fx.lightning(muzzle, end, 0xd8e4ff);
      else if (s.sound === 'rail') { G.fx.beam(muzzle, end, 0xa0c8ff, 0.06, 0.4); G.fx.beam(muzzle, end, 0xffffff, 0.02, 0.25); }
      else { G.fx.tracer(muzzle, end, col, pellets > 1 ? 0.012 : 0.02, 0.05); if (wel) G.fx.tracer(muzzle, end, col, pellets > 1 ? 0.03 : 0.05, 0.08); } // (an element: a wider glow of its colour around the shot)
    }
    if (!stopped && wh) {
      const surf = wh.c.surf;
      G.ItemPhys.shot(o, dir, wh.t);
      if (s.hitBlast && depth === 0) burstAt(wh.point.clone().addScaledVector(wh.normal, 0.15), s, 1);
      if (wh.c.dest) G.combat.damageDestructible(wh.c.dest, s.dmg, wh.point);
      if (wh.c.gim && G.Gim) G.Gim.hit(wh.c.gim, s.dmg, 'bullet', wh.point, dir);
      for (const b of G.bosses.all()) if (b.onWorldHit) b.onWorldHit(wh);
      if (G.Water && G.Water.shot(wh.point)) { /* (a splash: water.js) */ }
      else if (surf === 'metal') { G.fx.sparks(wh.point, wh.normal, 8, 0xffd090, 6); }
      else if (surf === 'wood') { G.fx.dust(wh.point, wh.normal, 0x6a4a30, 3); }
      else { G.fx.dust(wh.point, wh.normal, 0x8a8070, 3); if (Math.random() < 0.5) G.fx.sparks(wh.point, wh.normal, 3, 0xffc080, 4); }
      G.fx.decal(wh.point, wh.normal, surf === 'metal' ? 'holeM' : surf === 'wood' ? 'holeW' : 'hole', (s.sound === 'shotgun' ? 0.1 : s.sound === 'sniper' || s.sound === 'dmr' ? 0.2 : 0.15) * (0.85 + Math.random() * 0.3));
      if (Math.random() < 0.5 || pellets === 1) G.sfx.impact(wh.point, surf);
      if (depth < 1 && P.has('o_ricochetwall') && Math.random() < 0.3) {
        const t2 = G.enemies.nearest(wh.point, 18);
        if (t2 && G.world.los(wh.point.clone().addScaledVector(wh.normal, 0.1), t2.centerPos())) {
          const d2 = t2.centerPos().sub(wh.point).normalize();
          G.fx.tracer(wh.point, t2.centerPos(), 0xffe0a0, 0.02, 0.08);
          W.traceShot(w, Object.assign({}, s, { pierce: 0 }), wh.point.clone().addScaledVector(wh.normal, 0.1), d2, null, 1, depth + 1);
          G.sfx.ricochet(wh.point);
        }
      }
    }
  };

  // 追尾弾, 0.4 s after a round has met no foe: from where it ended to the nearest one within 20 m
  function seekLate(w, s, end0) {
    const area = G.game.area, dd = s.dmg * 0.7;
    setTimeout(() => {
      if (G.game.area !== area || P.dead) return;
      let best = null, bd = 20; for (const e of G.enemies.inRadius(end0, 20)) { if (!e.alive || e.ally) continue; const d = e.centerPos().distanceTo(end0); if (d < bd) { bd = d; best = e; } }
      if (!best) return;
      G.fx.tracer(end0, best.centerPos(), 0xa0e0ff, 0.025, 0.2); G.combat.damageEnemy(best, dd, { src: 'bullet', weapon: w, proc: true, noMarker: true });
    }, 400);
  }

  W.projSpeed = (w, s) => s.proj.speed * (w.def.range > 0 ? s.range / w.def.range : 1);
  // (rc: one that has bounced off a foe or a wall, below: how many times, whom it has been through, what it was fired with)
  W.fireProjectile = function (w, s, muzzle, o, dir, rc) {
    const pj = s.proj;
    // what it was fired with, for the boons that ask when it lands (it may be a second and a half later): aimed or not, the rounds left, 撃ち始め
    const fired = rc ? rc.fired : { ads: !!P.adsActive, mag: w.mag, first: P.has('h_firstb') && !!G.combat.firstRounds(w).on };
    // aim correction: aim the projectile from the muzzle toward the crosshair target point
    const wh = G.world.raycast(o, dir, 200);
    const target = wh ? wh.point : o.clone().addScaledVector(dir, 200);
    const d = target.clone().sub(muzzle).normalize();
    if (wh && wh.t < 2) d.copy(dir);
    // (its range has no say in where it ends or how hard it lands: what is added to the gun's range makes it fly that much faster)
    const speed = W.projSpeed(w, s) * (1 + (s.glRound ? P.stats.throwPow || 0 : 0)); // (a launcher's throwable flies faster with what throws farther: 投擲の名手)
    const base = {
      kind: pj.kind, pos: muzzle.clone(), vel: d.multiplyScalar(speed), grav: pj.grav, owner: 'player', dmg: s.dmg * (1 + (s.soulAmmo ? soulOf(w) : 0)), radius: pj.kind === 'rocket' ? 0.25 : pj.kind === 'minirocket' ? 0.15 : 0.12, weapon: w,
      headMul: s.headMul, pierce: s.pierce || 0, life: 6,
      info: { src: 'bullet', weapon: w, elem: s.elem, elemChance: s.elemChance, el: G.Elem.wEl(w), elBonus: G.Elem.coreDmg(w), burn: s.burn, iceSlow: s.iceSlow, shieldMul: s.shieldMul, critBonus: critOf(s, fired.ads), critMulAdd: s.critMul || 0, headMul: s.headMul, eliteBonus: s.eliteDmg || 0, fired },
    };
    if (pj.explode) { base.explode = pj.explode; base.info = { src: 'explosion', weapon: w, elem: s.elem, elemChance: s.elemChance, el: G.Elem.wEl(w), elBonus: G.Elem.coreDmg(w), burn: s.burn, iceSlow: s.iceSlow, icd: 2.5, icdKey: 'w:' + w.def.id, shieldMul: s.shieldMul, critBonus: critOf(s, fired.ads), critMulAdd: s.critMul || 0, eliteBonus: s.eliteDmg || 0, shot: true, fired }; if (w.def.trait === 'cluster') { base.cluster = w.def.tp.n; base.clusterK = w.def.tp.k; } }
    // (a small rocket: all of it to the foe it strikes, a share to those round it. js/carbine.js; one that has gone on from a foe: 八艘)
    if (pj.rim && base.explode) {
      base.info.rim = pj.rim; base.info.shake = 0.32; base.info.knock = 3;
      if (rc && rc.ex) { base.hit = new Set(rc.ex); base.life = 1; base.seek = Math.PI * 2; base.target = rc.to; }
      if (w.def.trait === 'hop' && G.Carbine) base.onBlown = G.Carbine.hop(w, s, rc, fired);
    }
    if (s.ck) base.info.ck = s.ck; // (透明化)
    base.info.tok = s.tok;
    // 魔弾のトリガー on one: a sure crit when the last was one, and its own blasts told of (those it scatters are rounds of the same shot)
    if (pj.explode && s.forceCrit) { base.info.forceCrit = true; base.info.cloakMul = 1; }
    if (pj.explode && s.critChain) base.info.onBlast = (x) => critRun(w, s, x);
    // (a grenade launcher's or a rocket launcher's round throws you too when it goes off near you: combat.js C.selfKnock)
    if (pj.explode && (w.def.arch === 'gl' || w.def.arch === 'rocket')) base.info.launcher = true;
    if (pj.fuse) { base.fuse = pj.fuse; base.bounce = !!pj.bounce; }
    if (s.glRound && pj.explode) W.glLoad(w, s, base);
    // 着発信管 (擲弾兵): the launcher's round bursts on whatever it meets first - the floor at your feet, a wall, a foe - instead of bouncing
    // (or sticking) on to its fuse; one that meets nothing still bursts when the fuse runs out (classes.js CL.glImpact). The picture of
    // it on a friend's screen goes the same way: bounce and sticky are sent with it (coop/fxsync.js)
    if (w.def.arch === 'gl' && base.explode && G.Classes && G.Classes.glImpact && G.Classes.glImpact()) { base.bounce = false; base.sticky = false; }
    // 感圧信管 (擲弾兵): the round that strikes nobody is laid where it comes to rest (combat.js C.LAID), told by its number
    if (w.def.arch === 'gl' && base.explode && base.fuse !== undefined && G.Classes && G.Classes.glLay && G.Classes.glLay()) base.lay = ++W.layN;
    // 追尾: after the foe nearest the crosshair - within 15 degrees of it, in plain sight - turning by up to half a turn a second, at its own
    // speed and without falling (combat.js seekTurn). None there: it flies as any other. (One that has bounced goes straight at its foe)
    if (w.def.trait === 'homing' && !rc) { const e = G.combat.seekFoe(o, dir, 15, 90); if (e) { base.seek = Math.PI; base.target = e; base.grav = 0; } }
    // 終末 (ruin): the blast leaves a black hole for 3 s, which goes off again at the end
    if (w.def.trait === 'ruin' && base.explode) {
      const inf = base.info;
      base.onDetonate = (p) => {
        G.combat.explode(p.pos, p.explode, p.dmg, inf);
        const fl = G.world.floorBelow(p.pos.x, p.pos.y + 0.3, p.pos.z), g = V(p.pos.x, fl > -50 ? fl : p.pos.y, p.pos.z);
        G.combat.zone(g, 4.5, 3, 'gravity', 0, { onEnd: () => G.combat.explode(g.clone().add(V(0, 1, 0)), 4, p.dmg * 0.8, Object.assign({}, inf, { color: 0xa070ff })) });
        G.sfx.magic(p.pos, 'dark'); G.fx.ring(g.clone().add(V(0, 0.1, 0)), 4.5, 0xa070ff, 0.6);
        if (G.MythicStage) G.MythicStage.proc('ruin', g);
      };
    }
    if (s.prox && pj.explode) base.prox = s.prox; // (近接信管: combat.js proxFuse)
    if (pj.kind === 'grenade') base.onHitEnemyExplode = true;
    // what a round does to the foe it strikes (a bolt, a nail, a harpoon; a blast has none of these: its crits are drawn in C.explode)
    const hits = [];
    if (s.pull || w.def.pull) hits.push((e) => { if (!G.combat.ccBoss(e)) { const toMe = P.pos.clone().sub(e.pos).setY(0); e.knockback(toMe.normalize(), Math.min(22, toMe.length() * 2.2)); G.combat.stun(e, 0.8); } G.sfx.chain(0.4, 0.4); });
    if (!pj.explode) {
      const ads = P.adsActive;
      base.preHitEnemy = (e, info) => sureCrit(s, info, ads); // (魔弾のトリガー, 神の眼, 急所撃ち)
      if (w.def.trait === 'chainHit') hits.push((e) => { if (Math.random() < w.def.tp.p) { G.combat.chain(e, w.def.tp.n, s.dmg * w.def.tp.k, 9, { src: 'bullet', proc: true }); G.fx.strike(e.centerPos()); } }); // 連鎖雷 (雷撃クロスボウ)
      if (s.critChain) hits.push((e, hp, info) => critRun(w, s, info)); // 魔弾のトリガー
      if (s.headRush) hits.push((e, hp, info) => { if (info.head) w.rushT = G.game.time; }); // 競技用トリガー
      if (s.focusShot && G.Classes) hits.push((e, hp, info) => G.Classes.focusHit(e, info, s)); // 狙撃手: the gauge back on a head
      if (s.hitBlast) hits.push((e, hp) => burstAt(hp, s, 1)); // (フルバースト's 爆ぜる弾)
      // 跳弾, 乱反射: off the foe it struck to the next one within 16 m, 壁跳ね: off a wall to one within 18 m, 追尾弾: one that met no
      // foe at all, 重い弾丸: how hard it pushes - as often and as hard as a round of any other gun (W.traceShot)
      base.info.knock = (s.trait === 'knockback' || w.def.trait === 'knockback' ? 8 : 0) + (P.stats.knock ? 3 : 0) + 0.3;
      const n = rc ? rc.n : 0;
      if (rc) { base.hit = new Set(rc.ex); base.grav = 0; base.life = 1; base.pierce = 0; }
      hits.push((e, hp) => {
        const storm = P.temps.has('ricostorm'); if (n >= (s.ricoN || 2) || !(storm || Math.random() < s.ricochet)) return;
        const ex = new Set(rc ? rc.ex : []); ex.add(e); const t2 = G.enemies.nearest(hp, 16, ex); if (!t2) return;
        const d2 = t2.centerPos().sub(hp).normalize(), from = hp.clone().addScaledVector(d2, 0.2);
        G.fx.sparks(hp, d2, 5, 0xffe0a0, 6); G.sfx.ricochet(hp);
        W.fireProjectile(w, Object.assign({}, s, { pierce: 0, dmg: s.dmg * (storm ? W._ricoMul || 1 : 1) }), from, from, d2, { n: n + 1, ex, fired });
      });
      base.onHitWorld = (wh2) => {
        const p = base.self, met = p && p.hit ? p.hit.size - (rc ? rc.ex.size : 0) : 0;
        if (n === 0 && !met && !s.guided && P.has('h_myth')) seekLate(w, s, wh2.point.clone());
        if (n > 0 || !P.has('o_ricochetwall') || Math.random() >= 0.3) return;
        const from = wh2.point.clone().addScaledVector(wh2.normal, 0.1), t2 = G.enemies.nearest(wh2.point, 18); if (!t2 || !G.world.los(from, t2.centerPos())) return;
        G.fx.sparks(from, wh2.normal, 5, 0xffe0a0, 6); G.sfx.ricochet(wh2.point);
        W.fireProjectile(w, Object.assign({}, s, { pierce: 0 }), from, from, t2.centerPos().sub(from).normalize(), { n: 1, ex: new Set(), fired });
      };
    }
    if (hits.length) base.onHitEnemy = (e, hp, info) => { for (const f of hits) f(e, hp, info); };
    const p = base.self = G.combat.spawnProjectile(base);
    if (s.beam && !rc) { if (G.vfx.focusStreak) G.vfx.focusStreak(p, 0x6ab8ff); G.fx.flash(muzzle, 0x9fd4ff, 70, 0.14, 10); if (G.sfx.focusBeam) G.sfx.focusBeam(); } // 一閃
    // GL rounds explode on enemy contact
    if (pj.kind === 'grenade') { p.onHitEnemy = null; }
  };

  // ---------------- a grenade launcher's round: the throwable it was loaded with (W.shoot, s.glRound) ----------------
  // Strength: the launcher's damage (its rarity in it) times the kind's own against a fragmentation grenade's 120, grown with the area as a
  // thrown one's is (combat.js C.scale: a round costs a throwable, so it is not to fall behind the hand's). Blast radius: the launcher's (4 m and what adds to it) times the kind's against a fragmentation
  // grenade's (both as they really are: data_items.js makes every throwable's blast 1.6 times the number written there, 8 m for the
  // fragmentation grenade). Fuse: the launcher's 1.6 s times the kind's against the fragmentation grenade's. It flies as the launcher's
  // rounds do (bounces, bursts on a foe; a sticky one sticks; with 着発信管 it bursts on what it meets first). Going off, it does what the throwable does (abilities.js grenadeEffect),
  // its lasting fire or gas as strong against the launcher's damage as a thrown one's is against its own. 霜嵐 puts its cold on
  // whatever it fires; パンデモニウム scatters its 4 little blasts whatever it fires
  W.layN = 0;
  W.glLoad = function (w, s, base) {
    const gid = s.glRound, it = G.ITEM_BY_ID[gid]; if (!it) return;
    const gd = it.data, pj = s.proj, d0 = G.combat.scale(base.dmg), plain = base.info, fr = G.ITEM_BY_ID.g_frag.data;
    base.dmg = d0 * gd.dmg / fr.dmg;
    base.explode = pj.explode * (gd.r || fr.r) / fr.r;
    base.fuse = (pj.fuse || 1.6) * (gd.fuse || fr.fuse) / fr.fuse;
    if (gd.sticky) { base.sticky = true; base.bounce = false; }
    base.look = 'gl_' + gid; base.lookS = 1;
    base.cluster = 0;
    const wel = G.Elem.wEl(w), gel = G.Elem.GREN[gid] || null;
    const xi = { weapon: w, gid, noSelf: true, shieldMul: (gd.shieldMul || 1) * (s.shieldMul || 1), eliteBonus: s.eliteDmg || 0, elBonus: G.Elem.coreDmg(w) };
    if (!gd.elem && s.elem) { xi.elem = s.elem; xi.elemChance = s.elemChance; }
    if (!gel && wel) { xi.el = wel; xi.icd = 2.5; xi.icdKey = 'w:' + w.def.id; }
    for (const k of ['shot', 'fired', 'critBonus', 'critMulAdd', 'forceCrit', 'cloakMul', 'ck', 'tok', 'onBlast']) if (plain[k] !== undefined) xi[k] = plain[k]; // (a round of the gun's all the same)
    if (s.iceSlow) xi.iceSlow = s.iceSlow;
    if (!gel && s.burn) xi.burn = s.burn;
    const el2 = gel && s.iceSlow && wel === 'ice' && gel !== 'ice' ? 'ice' : null; // (霜嵐's ice on a kind that has an element of its own, laid before its blast)
    base.info = Object.assign({ src: 'explosion', grenade: true }, plain, xi);
    const kz = d0 / fr.dmg, pand = w.def.trait === 'cluster';
    base.onDetonate = (p) => {
      const at = p.pos.clone();
      G.abilities.grenadeEffect(gid, at, p.dmg, { r: p.explode, k: kz, info: xi, el2, iceSlow: s.iceSlow });
      if (pand) for (let i = 0; i < w.def.tp.n; i++) G.combat.spawnProjectile({ kind: 'grenade', pos: at.clone().add(V(0, 0.4, 0)), vel: V(U.rand(-6, 6), U.rand(5, 9), U.rand(-6, 6)), grav: 18, owner: 'player', dmg: d0 * w.def.tp.k, explode: pj.explode * 0.6, fuse: U.rand(0.5, 1.0), bounce: true, info: Object.assign({}, plain, { small: true, isCluster: true }) });
    };
  };
  // ---- a grenade launcher brings throwables the first time it is yours (data_weapons.js G.GL_GIFT), however it came (the start, a
  // chest, the shop, a foe, a friend): once a gun, marked on it (glg; kept in saves and with it in the bag: game.js gunItem / takeGun).
  // The guns in hand and in the bag are looked over 4 times a second. A 擲弾兵's fragmentation grenades never run out: none are given
  // to it (the gun is left unmarked, for whoever has it next) ----
  let glT = 0;
  W.glGiftTick = function (dt) {
    if ((glT -= dt) > 0) return; glT = 0.25;
    if (!P || P.dead || !P.bag || !G.GL_GIFT || G.game.state !== 'playing') return;
    const give = (o, id) => {
      const g = G.GL_GIFT[id]; if (!g) return;
      if (G.abilities.grenInf(g[0])) return;
      o.glg = true;
      const it = G.ITEM_BY_ID[g[0]], d = G.WEAPON_BY_ID[id]; if (!it) return;
      G.Inv.give(P, 'item', g[0], g[1]);
      if (!(G.abilities.grenHave(P.grenadeSel) > 0)) { P.grenadeSel = g[0]; G.GrenHold.refresh(); }
      G.ui.toast(`${it.icon} ${d ? d.name + 'に付いていた' : ''}${it.name} ×${g[1]} を入手`);
      G.sfx.pickup(); G.ui.refreshItems();
    };
    for (const w of P.weapons) if (w && w.def && w.def.arch === 'gl' && !w.glg) give(w, w.def.id);
    for (const o of P.bag.items) if (o.type === 'gun' && !(o.gun && o.gun.glg)) { const d = G.WEAPON_BY_ID[o.id]; if (d && d.arch === 'gl') give(o.gun || (o.gun = {}), o.id); }
  };
  // the HUD's word for what the launcher in hand fires next: [throwable id, how many (Infinity: never runs out)], or null
  W.glNext = function () {
    const w = P.weapon; if (!w || P.meleeMode || !w.def || w.def.arch !== 'gl') return null;
    const A = G.abilities, id = A.grenHave(P.grenadeSel) > 0 ? P.grenadeSel : A.grenOwned()[0] || P.grenadeSel;
    return [id, id ? A.grenHave(id) : 0];
  };

  // a spent case: out to the right and up, a little back, with the speed the shooter has. i: out of an open breech (gunwork.js: the
  // side by side's, 0 the left chamber, 1 the right), back over the hand
  W.ejectCase = function (s, i) {
    if (s.proj || s.flame || s.sound === 'tesla' || s.sound === 'rail' || s.sound === 'revolver') return;
    const br = i !== undefined; if (!br && G.Dual && G.Dual.eject(s)) return;
    const ej = G.camera.localToWorld(br ? V(0.09 + 0.03 * i, -0.13, -0.42) : V(0.17, -0.11, -0.36)), q = G.camera.quaternion, ev = V(1, 0, 0).applyQuaternion(q).multiplyScalar(br ? 0.25 + 0.5 * i + Math.random() * 0.3 : 1.7 + Math.random() * 0.9);
    ev.addScaledVector(V(0, 1, 0), (br ? 1.5 : 1.4) + Math.random() * 0.8).addScaledVector(V(0, 0, 1).applyQuaternion(q), (br ? 0.9 : 0.2) + Math.random() * 0.5); if (P.vel) ev.add(P.vel);
    G.fx.casing(ej, ev, s.sound === 'shotgun' ? 'shell' : s.sound === 'pistol' || s.sound === 'smg' ? 'small' : 'rifle');
  };

  // flamethrower: cone damage tick
  W.fireFlame = function (w, s) {
    if (G.CastAnim) G.CastAnim.cut('fire');   // (a shot cuts a skill's motion short at once)
    if (G.game.search) G.game.cancelSearch('射撃で探索を中断');
    if (!(P.stats.infAmmo > 0) && Math.random() >= s.ammoSave) w.mag--;
    w._dry = false;
    P.lastShotT = G.game.time;
    const o = G.camera.position.clone(), f = P.look();
    const mz = W.muzzleWorld();
    for (let i = 0; i < 3; i++) {
      const d = coneDir(f, THREE.MathUtils.degToRad(s.spread * 1.2));
      const sp = U.rand(10, 15);
      G.fx.flame.spawn(mz.x, mz.y, mz.z, d.x * sp + P.vel.x * 0.5, d.y * sp + 0.5, d.z * sp + P.vel.z * 0.5, s.range / sp * U.rand(0.7, 1.1), 0.12, 1.4, 1.5, 1.0, 0.5, 0.9, -1.5, 1.2, 1.2, 0.35, 0.1);
    }
    if (Math.random() < 0.3) G.fx.norm.spawn(mz.x + f.x * s.range * 0.8, mz.y + 0.5, mz.z + f.z * s.range * 0.8, 0, 1, 0, 1.5, 0.6, 2, 0.15, 0.14, 0.13, 0.4, -0.3, 1);
    const wh = G.world.raycast(o, f, s.range);
    const reach = wh ? wh.t : s.range;
    const ck = W.cloakMark(), aimed = new Set(G.enemies.raycastAll(o, f, reach, null, 0.3).map((h) => h.e)); // (透明化: this whole breath of it; and who stands on the line itself)
    for (const e of G.enemies.inRadius(o, reach + 1.5)) {
      const to = e.centerPos().sub(o); const dist = to.length(); to.divideScalar(dist);
      if (to.dot(f) < 0.88 - (1 - dist / reach) * 0.15) continue;
      if (!aimed.has(e) && !G.combat.openTo(o, e)) continue; // (behind a wall or a pillar beside the line)
      G.combat.damageEnemy(e, s.dmg, { src: 'bullet', weapon: w, burn: s.burn || 0.25, el: G.Elem.wEl(w), elBonus: G.Elem.coreDmg(w), iceSlow: s.iceSlow, critMulAdd: s.critMul || 0, noMarker: Math.random() < 0.7, shieldMul: s.shieldMul * 1.2, ck });
    }
    for (const d of G.world.destructibles) if (d.alive && d.pos.distanceTo(o) < reach) { const to = d.pos.clone().sub(o).normalize(); if (to.dot(f) > 0.85) G.combat.damageDestructible(d, s.dmg, d.pos); }
    if (G.Strata.doors.length) for (const dr of G.Strata.doorsNear(o, reach, f, 0.85)) G.Strata.hitDoor(dr, s.dmg, 'bullet');
    if (G.Gim && G.Gim.list.length) G.Gim.swing(o, reach, f, 0.85, 'flame');
    if (wh && Math.random() < 0.2) G.fx.decal(wh.point, wh.normal, 'scorch', 0.6);
    if (G.enemies.heardShot) G.enemies.heardShot(mz, w.def.arch, s.mute ? 2 : model && model.suppressed || w.def.trait === 'silent' || !!s.hush); // (heard as any gun is, as far as E.HEAR says)
    G.WearLook.shot(w, mz, f);
    W.recoilShot(w, s);
    G.buffs.emit('onShoot', { weapon: w });
    if (G.abilities.shadows) G.abilities.shadowCopy(s.dmg, false, null, reach); // (影分身: the shadows breathe it with you, no farther than you)
    if (W.flameLoop && W.flameLoop.thin) W.flameLoop.thin(W.lowK(w, s)); // (the tank running out, heard in the fire: audio.js)
  };

  // melee weapon logic lives in melee.js (slot 3)

  // ---------------- viewmodel animation ----------------
  const _held = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  const hipPos = V(0.15, -0.15, -0.46), _adsPos = V(), _vmPos = V(); // (the two kept and set afresh each frame: W.animate makes none)
  W.animate = function (dt, s) {
    if (!model) return;
    const g = model.group;
    const ads = easeInOut(W.adsT);
    // sway from mouse
    anim.swayX = U.damp(anim.swayX, U.clamp(-I.mx * 0.0006, -0.05, 0.05), 10, dt);
    anim.swayY = U.damp(anim.swayY, U.clamp(I.my * 0.0006, -0.05, 0.05), 10, dt);
    // the gun's kick: a spring a little short of critical damping, at the pace of the view's kick (W.recoilShot): back, the muzzle up,
    // and home with a hint of a settle
    { const k = anim.kw || 30, T = Math.min(dt, 0.05), n = Math.max(1, Math.ceil(k * T / 0.12)), h = T / n; for (let i = 0; i < n; i++) { anim.kv += (-k * k * anim.kick - 2 * 0.68 * k * anim.kv) * h; anim.kick += anim.kv * h; } if (anim.kick < -0.25) { anim.kick = -0.25; anim.kv = Math.max(0, anim.kv); } if (anim.kick > 1.6) { anim.kick = 1.6; anim.kv = Math.min(0, anim.kv); } }
    const sightY = model.sightY;
    const adsZ = model.lensZ !== undefined ? -(model.lensR || 0.028) / (VM_T * (model.lensQ || LENS_Q)) - model.lensZ : model.winZ !== undefined ? -model.winH / (model.dotT || G.Optics.DOT_T) - model.winZ : -0.44;
    const adsPos = _adsPos.set(0, -sightY - (model.dotSight || model.scopeOptic ? 0 : model.ironsAligned ? 0.0012 : 0.012), adsZ);   // (the post's top a hair under the point of aim)
    const p = _vmPos.copy(hipPos).lerp(adsPos, ads);
    let rx = 0, ry = 0, rz = 0;
    // how much of the gun's own play (the bob, the breathing, the sway after the mouse) is left while aiming: a share of it with irons
    // and dot sights; none through a lens scope. Its reticle is drawn on the lens and the shot goes to the middle of the screen, so a
    // lens that trails the view carries the reticle off the point of aim and swings it back late - the more it magnifies, the more it shows
    const lens = !!model.scopeOptic, loose = (k) => 1 - ads * (lens ? 1 : k);
    // bob
    const bobK = P.bobAmt * loose(0.85);
    p.x += Math.cos(P.bobPhase) * 0.012 * bobK;
    p.y += -Math.abs(Math.sin(P.bobPhase)) * 0.014 * bobK;
    // the breath (gunlook.js): the hands' rise and fall, the muzzle after them; while aiming nothing of it turns the gun
    const tt = G.game.time;
    if (G.GunLook) { const b = G.GunLook.breath(dt, model.wt || (model.wt = G.GunLook.wtOf(W.stood || P.weapon.def)), ads), k = loose(0.8); p.x += b.x * k; p.y += b.y * k; p.z += b.z * k; rx += b.rx * k; ry += b.ry * k; rz += b.rz * k; }
    // sway
    { const sk = loose(0.7); p.x += anim.swayX * sk; p.y += anim.swayY * sk; ry += anim.swayX * 2 * sk; }
    // sprint pose
    const spr = W._spr = U.damp(W._spr || 0, P.sprinting || (G.Arrival && G.Arrival.noFight()) ? 1 : 0, 10, dt); // (held low as in a sprint in the lift chamber too: arrival.js)
    p.x += 0.04 * spr; p.y -= 0.05 * spr; rx -= 0.25 * spr; ry += 0.6 * spr; rz += 0.15 * spr;
    // slide / air (aiming: far less of them, and none through a scope - see loose above. A jump moved the lens by its own radius
    // and a slide laid it over, while the shot went to the middle of the screen as ever)
    const still = W.aimStill(0.7);
    const sl = W._sl = U.damp(W._sl || 0, P.sliding ? 1 : 0, 10, dt);
    rz += 0.35 * sl * still; p.y -= 0.02 * sl * still;
    p.y += (P.landDip * 0.15 + P.eyeOff * 0.1) * still;
    const air = W._air = U.damp(W._air || 0, P.grounded ? 0 : U.clamp(P.vel.y * 0.01, -0.03, 0.03), 8, dt);
    p.y -= air * still;
    // (pushed off a wall, 壁ジャンプ: the gun left behind the body - toward the wall and down - and tipped over with it)
    { const k = P.wallLean ? P.wallLean() * still : 0; if (k > 0) { const j = P.wj; p.x -= j.r * 0.035 * k; p.y -= 0.03 * k; p.z += j.f * 0.03 * k; rz += j.r * 0.2 * k; rx -= (0.05 - j.f * 0.07) * k; ry += j.r * 0.06 * k; } }
    // recoil
    const hold = W.scopeHold();
    // (aimed as well: the gun driven back at the shoulder, the muzzle up, twisted a little; through a lens scope as little as before)
    { const k = anim.kick * hold, li = lens ? 0 : anim.light || 0; anim.tw = U.damp(anim.tw || 0, anim.kickR, 70, dt);
      p.z += k * (0.045 + 0.02 * li) * (1 - ads * (0.4 - 0.4 * li)); p.y += k * 0.007 * li; p.x += anim.tw * k * 0.05;
      rx += k * (0.09 + 0.03 * li) * (1 - ads * (0.5 - 0.2 * li)); ry += anim.tw * k * 0.35; rz += anim.tw * k; }
    // reload
    const w = P.weapon;
    let rl = 0;
    if (w.reloading) { const k = 1 - w.reloadT / w.reloadDur; rl = Math.sin(Math.min(1, k) * Math.PI); }
    W._rl = U.damp(W._rl || 0, rl, 12, dt);
    const GWk = G.GunWork && model.gw ? G.GunWork : null, held = _held;
    if (!(GWk && GWk.held(model, w, dt, held))) { held.x = held.z = held.ry = 0; held.y = -0.06 * W._rl; held.rx = 0.35 * W._rl; held.rz = 0.5 * W._rl; }
    p.x += held.x; p.y += held.y; p.z += held.z; rx += held.rx; ry += held.ry; rz += held.rz;
    if (GWk) { const o = GWk.body(model, w, ads, lens); p.x += o.x; p.y += o.y; p.z += o.z; rx += o.rx; ry += o.ry; rz += o.rz; }
    // 無尽 overheated (W.HEAT.LOCK s): the gun let down and turned a little on its side, its action thrown open to let the heat out, the
    // left hand off the fore-end fanning the barrel; at the end the action shut and the gun brought up again. Cut short with the gun put
    // away (the heat's clock runs on: W.heatTick)
    let ov = 0, fan = 0, ovE = 0, bOpen = 0;
    if (w.overheat > 0 && w.ovModel === model) {
      ovE = HEAT.LOCK - w.overheat;
      ov = smooth01(ovE / 0.35) * smooth01(w.overheat / 0.45) * (1 - ads * 0.6);
      fan = smooth01((ovE - 0.4) / 0.3) * smooth01((w.overheat - 0.5) / 0.3);
      bOpen = smooth01((ovE - 0.18) / 0.12) * smooth01(w.overheat / 0.08);
    }
    if (ov > 0) { p.y -= 0.035 * ov; p.x -= 0.01 * ov; p.z += 0.02 * ov; rx -= 0.1 * ov; ry -= 0.06 * ov; rz += 0.32 * ov + Math.sin(ovE * 2.1) * 0.03 * fan; }
    let lOff = 0; if (model.tips) G.Carbine.show(model, G.Carbine.seen(w));
    if (model.mag) {
      if (!model.magBase) model.magBase = model.mag.position.clone();
      const k = w.reloading ? 1 - w.reloadT / w.reloadDur : 1;
      const off = w.reloading && k > 0.12 && k < 0.62 ? (k < 0.3 ? (k - 0.12) / 0.18 : k > 0.5 ? (0.62 - k) / 0.12 : 1) : 0;
      model.mag.position.set(model.magBase.x, model.magBase.y - off * 0.25, model.magBase.z + off * 0.05);
      model.mag.visible = off < 0.95;
      lOff = off;
    }
    // the left hand: down with the magazine in a reload; and, aiming, let down a little under the fore-end, so that the fingers round
    // its far side and the thumb on the near one stay below its top and out of the sight's picture (the palm is hidden by the fore-end
    // then). Not the handgun's left hand, closed round the right one
    if (model.lHand) model.lHand.position.y = (model.lHandBaseY ??= model.lHand.position.y) - lOff * 0.2 - (model.lCup ? 0 : 0.04 * ads);
    // (無尽 overheated: the left hand off the fore-end, up beside the barrel and fanning it, its wrist turning with each wave)
    if (model.lHand && (fan > 0 || model.lHandFan)) {
      const L = model.lHand, b = (model.lHandB ??= { x: L.position.x, z: L.position.z, rx: L.rotation.x, ry: L.rotation.y, rz: L.rotation.z });
      const wv = Math.sin(ovE * 14) * fan, up = smooth01(fan * 1.4);
      L.position.x = b.x - 0.06 * up + 0.028 * wv; L.position.y += 0.1 * up + 0.006 * Math.abs(wv); L.position.z = b.z + 0.12 * up;
      L.rotation.set(b.rx + 0.5 * up, b.ry - 0.35 * up + 0.3 * wv, b.rz - 0.9 * up + 0.4 * wv);
      model.lHandFan = fan > 0;
    }
    if (model.bolt) {
      if (model.bolt.userData.spin) model.bolt.rotation.y += anim.kick * dt * 20;
      else { if (!model.boltBase) model.boltBase = model.bolt.position.clone(); model.bolt.position.z = model.boltBase.z + (GWk ? 0 : anim.kick * 0.025) + bOpen * 0.045; }
    }
    if (GWk) GWk.parts(model, w, dt);
    if (model.barrels) model.barrels.rotation.z = anim.spinA;
    // switch
    if (W.switchT > 0) {
      const k = Math.min(1, W.switchT / (W.switchMax || 0.35));
      if (W.qsDraw) {
        // 早替え: while the last is thrown aside the next is still low; then whipped up from the lower left, rolled on its side and turning
        // upright as it comes, fast at first and easing in; at the end its muzzle tips up a touch and settles
        const v = Math.max(0, Math.min(1, (1 - k - 0.22) / 0.78)), off = Math.pow(1 - v, 3), tip = Math.sin(Math.max(0, Math.min(1, (v - 0.55) / 0.45)) * Math.PI);
        p.x -= 0.12 * off; p.y -= 0.32 * off; p.z += 0.04 * off; rx -= 0.8 * off + -0.06 * tip; ry += 0.25 * off; rz += 1.25 * off - 0.05 * tip;
      } else { p.y -= 0.25 * k; rx -= 0.6 * k; }
    } else W.qsDraw = false; // (a gun raised again after an item or a throw comes up the plain way)
    // melee
    if (anim.melee > 0) { const k = Math.sin((1 - anim.melee / 0.42) * Math.PI); p.z -= 0.12 * k; p.x -= 0.08 * k; ry += 0.5 * k; rz -= 0.4 * k; }
    // item in use: weapon dips out of the way
    if (G.ItemAnim.lower > 0.001) { const k = G.ItemAnim.lower; p.y -= 0.34 * k; p.x += 0.06 * k; rx -= 0.6 * k; }
    // a skill's motion of the left hand alone: the gun held in the right hand only, its weight letting it sag and roll out a little
    if (G.CastAnim && G.CastAnim.one > 0.001) { const k = G.CastAnim.one; p.x += 0.025 * k; p.y -= 0.02 * k; p.z += 0.015 * k; rx -= 0.06 * k; ry -= 0.05 * k; rz -= 0.14 * k; }
    // grenade throw
    if (anim.throwT > 0) { anim.throwT -= dt; const k = Math.sin(Math.min(1, anim.throwT / 0.4) * Math.PI); p.y -= 0.2 * k; rx -= 0.4 * k; }
    // grapple: gun tilts aside
    const gpl = W._gp = U.damp(W._gp || 0, P.grapple.state === 'attached' || P.grapple.state === 'firing' ? 1 : 0, 10, dt);
    p.x += 0.03 * gpl; rz -= 0.25 * gpl;
    // 全力疾走 (突撃兵): leaning into it as the gauge fills (the gun pushed on and a little down), a jolt in the hands the moment it is full
    // (classes.js)
    if (G.Classes && G.Classes.dashFull) {
      const CLs = G.Classes, ln = (W._dl = U.damp(W._dl || 0, CLs.dash() * (1 - spr * 0.5), 5, dt)) * W.aimStill(0.8), pop = (CLs.state().dashPop || 0) * W.aimStill(0.6);
      const jl = Math.sin(pop * Math.PI); p.z -= 0.025 * ln + 0.04 * jl; p.y -= 0.008 * ln - 0.012 * jl; rx -= 0.04 * ln - 0.09 * jl; rz -= 0.05 * jl;
    }
    g.position.copy(p);
    g.rotation.set(rx, ry, rz);
    if (G.MythicStage) G.MythicStage.vmPose(g, model, dt); // (a mythic's draw and inspect motions: mythic_stage.js)
    if (G.GunLook) G.GunLook.vmPose(g, model, dt);
    // muzzle flash
    if (anim.flash > 0) {
      anim.flash -= dt;
      g.updateMatrixWorld(true);
      const mp = g.localToWorld(model.muzzle.clone());
      flashSprite.position.copy(mp); flashSprite2.position.copy(mp); flashJet.position.copy(mp);
      const fk = Math.floor(Math.random() * 4);
      flashSprite.material.rotation = Math.random() * 6.28; flashSprite.material.map.offset.set((fk % 2) * 0.5, Math.floor(fk / 2) * 0.5);
      const heavy = s.sound === 'shotgun' || s.sound === 'sniper' || s.sound === 'revolver';
      const sz = (heavy ? 0.24 : s.sound === 'smg' || s.sound === 'pistol' ? 0.13 : 0.17) * (1 - W.adsT * 0.6) * (anim.flashS || 1);
      flashSprite.scale.setScalar(sz * (1.1 + Math.random() * 0.6)); flashSprite2.scale.setScalar(sz * 2.9);
      g.getWorldQuaternion(flashJet.quaternion); flashJet.userData.inner.rotation.z = Math.random() * 6.28; flashJet.userData.cell(Math.floor(Math.random() * 4));
      flashJet.scale.set(sz * 0.75, sz * 0.75, sz * (heavy ? 3.2 : 2.3) * (0.75 + Math.random() * 0.5));
      flashSprite.visible = flashSprite2.visible = true; flashJet.visible = (anim.flashS || 1) > 0.5;
      // (its light under the bore while aiming: level with the top of the gun, it caught the grain of the stock before the eye)
      vmLight.position.copy(mp); vmLight.position.y -= 0.16 * W.adsT; vmLight.intensity = 6;
    } else { flashSprite.visible = flashSprite2.visible = flashJet.visible = false; vmLight.intensity = 0; }
    if (model.stockParts && model.stockParts.length) { const sv = W.adsT < 0.35; for (const o of model.stockParts) { if (o.userData.sink) o.position.y = sv ? 0 : -o.userData.sink; else o.visible = sv; } }
    // scope overlay
    const scoped = !!model.scopeOptic && !model.pip && W.adsT > 0.9;
    const lensOn = !!model.pip && W.adsT > 0.5;
    W.isScoped = scoped || lensOn;
    W.dotAds = !!model.dotSight && W.adsT > 0.6;
    vmRoot.visible = !scoped && G.game.state !== 'dead' && !G.player.dead && G.avatar.tpK < (G.avatar.returning ? 0.55 : 0.3);
    G.ui.scope(scoped, model.scopeKind);
    if (G.Optics) G.Optics.tick(model, dt, G.game.time);
    if (scoped && model.scopeKind === 'x8') { // the 8x's rangefinder: the distance to what is under the centre, red on a foe
      W._rngT = (W._rngT || 0) - dt;
      if (W._rngT <= 0) {
        W._rngT = 0.1; const o = G.camera.getWorldPosition(W._rv1 || (W._rv1 = new THREE.Vector3())), d = G.camera.getWorldDirection(W._rv2 || (W._rv2 = new THREE.Vector3()));
        const wh = G.world ? G.world.raycast(o, d, 600) : null, eh = G.enemies.raycast(o, d, wh ? wh.t : 600);
        const t = eh ? eh.t : wh ? wh.t : null;
        G.ui.scopeRange(t === null ? '--- m' : Math.round(t) + ' m', !!eh);
      }
    }
    if (pip) { pip.on = lensOn && vmRoot.visible; pip.mat.uniforms.uLive.value = pip.on ? 1 : 0; }
  };
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function smooth01(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }

  // ---------------- the view model's light, taken from the place ----------------
  // The hands and the gun are drawn in a scene of their own (vmScene) with lights of their own; those lights follow the world's at the
  // player. The hemisphere takes the world's sky / ground light (its hemisphere and ambient as they are now: the field, the sky's mood,
  // the dawn, the dark of the deep). The key takes the sun where nothing stands between the camera and it, and the near lamps
  // (LightPool) as the world draws them, with their colour and, in part, their direction as seen from the camera. The rim and the
  // reflections (the materials' envMapIntensity) go with the sky light. A floor keeps the hand, the gun and the sight readable where the
  // world is black. The world is read a few times a second and the lights follow it smoothly (a new area: at once).
  // All this is laid over the lights only while vmScene is drawn and put back after, so what other code sets on them (pstatus.js: the
  // key's colour; game.js setDarkness: their strength) still holds, as a share of the defaults. Only strengths, colours and the key's
  // direction change: no light is added or taken away (no new shader variants).
  const VL = (W.vl = { on: true, hemi: null, key: null, rim: null, w: null, t: 0, last: 0, snap: true, stamp: 0, out: null });
  const VL_H0 = 1.5, VL_K0 = 2.4, VL_R0 = 1.0, VL_KC0 = new THREE.Color(0xffd8b0), VL_RC0 = new THREE.Color(0x8090c0), VL_KP0 = new THREE.Vector3(1, 2, 1).normalize();
  // the gains on the world's sky light and direct light (below 1: the hand is near, lit all over, with no shade of the place on it, and
  // the leather is paler than the stone; at 1 it stood out of every dark field); the floor (the luminance of the light on a hand facing
  // the camera: the sky's and half the key's); the caps; the sky light at which the rim and the reflections are as they were made
  // (and their bounds: the reflections were 2.2 of the world's 0.35); how far the key turns toward where the light comes from; how much
  // of the colour of the sky light and of the lamps is taken off (a torch on the ochre leather is otherwise orange); the least share of
  // the sky light that comes from the key's side (the hand's shape where nothing else lights it)
  const VK = (VL.k = { ga: 0.55, gd: 0.38, floor: 0.28, capA: 1.4, capD: 2.5, aref: 0.75, envMin: 0.3, envMax: 0.6, dirMix: 0.65, desA: 0.3, desD: 0.45, keyMin: 0.4 });
  const vlT = { dir: new THREE.Color(), dv: new THREE.Vector3() };
  const vlC = { sky: new THREE.Color(), gnd: new THREE.Color(), dir: new THREE.Color(), dv: new THREE.Vector3() };
  const vlS = { c: new THREE.Color(), t: new THREE.Color(), v: new THREE.Vector3(), o: new THREE.Vector3(), q: new THREE.Quaternion(), mats: [], base: [], hc: new THREE.Color(), hg: new THREE.Color(), kc: new THREE.Color(), rc: new THREE.Color(), kp: new THREE.Vector3(), sv: { hI: 0, hc: new THREE.Color(), hg: new THREE.Color(), kI: 0, kc: new THREE.Color(), kp: new THREE.Vector3(), rI: 0, rc: new THREE.Color() } };
  const vlLum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const vlDesat = (c, k) => { const l = vlLum(c); c.r += (l - c.r) * k; c.g += (l - c.g) * k; c.b += (l - c.b) * k; return c; };
  const vlSkip = { filter: (c) => !c.skyCap };
  function vlTarget() {
    const L = G.game && G.game.lights, w = G.world;
    if (!L || !L.hemi || !w || !G.camera) return false;
    const m = L.moon, c = vlS.c, cam = G.camera.getWorldPosition(vlS.o);
    vlT.dir.setRGB(0, 0, 0); vlT.dv.set(0, 0, 0);
    // the sun (or the moon), where the way to it is open
    if (m && m.intensity > 0 && m.target) {
      const d = vlS.v.copy(m.position).sub(m.target.position).normalize();
      if (!w.raycast(cam, d, 90, vlSkip)) { c.copy(m.color).multiplyScalar(m.intensity); vlT.dir.add(c); vlT.dv.addScaledVector(d, vlLum(c)); }
    }
    // the near lamps, as the world lights itself with them (a point light of decay 2 and its range's window)
    const LP = G.LightPool;
    if (LP && LP.lights) for (const l of LP.lights) {
      if (!l.visible || !(l.intensity > 0)) continue;
      const d = vlS.v.copy(l.position).sub(cam), r = Math.max(0.35, d.length());
      const win = l.distance > 0 ? Math.pow(Math.max(0, 1 - Math.pow(r / l.distance, 4)), 2) : 1;
      if (win <= 0) continue;
      c.copy(l.color).multiplyScalar(l.intensity * win / (r * r)); vlT.dir.add(c); vlT.dv.addScaledVector(d, vlLum(c) / r);
    }
    return true;
  }
  // the place's sky light as it is this frame (the world's own changes at once: a flash of lightning, the dark of the deep)
  function vlSky() {
    const L = G.game && G.game.lights; if (!L || !L.hemi) return false;
    const h = L.hemi, a = L.amb, c = vlS.c;
    vlC.sky.copy(h.color).multiplyScalar(h.intensity); vlC.gnd.copy(h.groundColor).multiplyScalar(h.intensity);
    if (a) { c.copy(a.color).multiplyScalar(a.intensity); vlC.sky.add(c); vlC.gnd.add(c); }
    return true;
  }
  // set the lights (and the materials' reflections) for this draw; false: leave them as they are
  function vlApply() {
    if (!VL.on || !VL.hemi || !G.camera) return false;
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - (VL.last || now)) / 1000)); VL.last = now;
    if (VL.w !== G.world) { VL.w = G.world; VL.snap = true; VL.t = 0; }
    VL.t -= dt;
    if (VL.t <= 0 || VL.snap) {
      VL.t = 0.12;
      if (!vlTarget()) return false;
      if (VL.snap) { VL.snap = false; vlC.dir.copy(vlT.dir); vlC.dv.copy(vlT.dv); }
    }
    if (!vlSky()) return false;
    // the light of where you stand follows in some 0.25 s: a step into a doorway or past a lamp is not a jump
    const k = 1 - Math.exp(-dt * 4);
    vlC.dir.lerp(vlT.dir, k); vlC.dv.lerp(vlT.dv, k);
    const S = vlS, hc = vlDesat(S.hc.copy(vlC.sky), VK.desA).multiplyScalar(VK.ga), hg = vlDesat(S.hg.copy(vlC.gnd), VK.desA).multiplyScalar(VK.ga), kc = vlDesat(S.kc.copy(vlC.dir), VK.desD).multiplyScalar(VK.gd);
    let la = vlLum(hc), ld = vlLum(kc);
    if (la > VK.capA) { hg.multiplyScalar(VK.capA / la); hc.multiplyScalar(VK.capA / la); la = VK.capA; }
    if (ld > VK.capD) { kc.multiplyScalar(VK.capD / ld); ld = VK.capD; }
    // where the place has no direct light, a share of its sky light comes from the key's own side, so the hand keeps its shape
    const ldw = ld;
    if (ld < VK.keyMin * la && la > 1e-4) {
      const part = VK.keyMin * la - ld; kc.add(S.c.copy(hc).multiplyScalar(part / la)); ld += part;
      const f = Math.max(0.3, 1 - 0.5 * part / la); hc.multiplyScalar(f); hg.multiplyScalar(f); la *= f;
    }
    // the floor, in the colour of the place's sky light as it is (its colour not taken off: in the dark, the floor is most of what
    // lights the hand, and it carries the place's hue - the blue of the depths, the red of a blood moon); a cool grey where there is none
    const tot = la + ld * 0.5;
    if (tot < VK.floor) {
      const l0 = vlLum(vlC.sky), t = l0 > 1e-4 ? S.t.copy(vlC.sky).multiplyScalar(1 / l0) : S.t.setRGB(0.92, 0.96, 1.1), add = VK.floor - tot;
      hc.add(S.c.copy(t).multiplyScalar(add)); hg.add(S.c.copy(t).multiplyScalar(add * 0.35)); la = vlLum(hc);
    }
    const sv = S.sv, H = VL.hemi, K = VL.key, R = VL.rim;
    VL.saved = true; sv.hI = H.intensity; sv.hc.copy(H.color); sv.hg.copy(H.groundColor); sv.kI = K.intensity; sv.kc.copy(K.color); sv.kp.copy(K.position); sv.rI = R.intensity; sv.rc.copy(R.color);
    // hemisphere (its strength as a share of the default: setDarkness)
    const hm = Math.max(1e-4, hc.r, hc.g, hc.b, hg.r, hg.g, hg.b);
    H.color.copy(hc).multiplyScalar(1 / hm); H.groundColor.copy(hg).multiplyScalar(1 / hm); H.intensity = hm * (sv.hI / VL_H0);
    // key: the place's direct light; its colour over pstatus.js's tint (the key's colour against the default), turned part way to it
    const km = Math.max(kc.r, kc.g, kc.b);
    if (km > 1e-4) K.color.copy(kc).multiplyScalar(1 / km).multiply(S.c.setRGB(sv.kc.r / VL_KC0.r, sv.kc.g / VL_KC0.g, sv.kc.b / VL_KC0.b));
    K.intensity = km * (sv.kI / VL_K0);
    const dl = vlC.dv.length();
    if (dl > 1e-5) {
      G.camera.getWorldQuaternion(S.q).invert();
      const dv = S.v.copy(vlC.dv).multiplyScalar(1 / dl).applyQuaternion(S.q);
      const mx = VK.dirMix * (ld > 1e-5 ? ldw / ld : 0);
      S.kp.copy(VL_KP0).multiplyScalar(1 - mx).addScaledVector(dv, mx);
      if (S.kp.lengthSq() < 1e-4) S.kp.copy(VL_KP0);
      K.position.copy(S.kp.normalize());
    }
    // rim and reflections: with the sky light
    const ka = la / VK.aref;
    R.intensity = VL_R0 * Math.min(1.2, Math.max(0.25, ka)) * (sv.rI / VL_R0);
    if (la > 1e-4) { S.t.copy(hc).multiplyScalar(1 / la); R.color.copy(VL_RC0).multiply(S.c.setRGB(0.5 + 0.5 * S.t.r, 0.5 + 0.5 * S.t.g, 0.5 + 0.5 * S.t.b)); }
    const ke = Math.min(VK.envMax, Math.max(VK.envMin, ka)), st = ++VL.stamp;
    S.mats.length = 0; S.base.length = 0;
    vmScene.traverse((o) => {
      const ms = o.material; if (!ms) return;
      for (const m of Array.isArray(ms) ? ms : [ms]) {
        if (!m || m._vlS === st || typeof m.envMapIntensity !== 'number') continue;
        m._vlS = st; S.mats.push(m); S.base.push(m.envMapIntensity); m.envMapIntensity *= ke;
      }
    });
    VL.out = { la, ld, ke, dir: vlLum(vlT.dir) };
    return true;
  }
  function vlRestore() {
    if (!VL.saved) return; VL.saved = false;
    const S = vlS, sv = S.sv, H = VL.hemi, K = VL.key, R = VL.rim;
    H.intensity = sv.hI; H.color.copy(sv.hc); H.groundColor.copy(sv.hg); K.intensity = sv.kI; K.color.copy(sv.kc); K.position.copy(sv.kp); R.intensity = sv.rI; R.color.copy(sv.rc);
    for (let i = 0; i < S.mats.length; i++) S.mats[i].envMapIntensity = S.base[i];
    S.mats.length = 0; S.base.length = 0;
  }

  W.render = function (renderer) {
    if (!vmScene) return;
    if (G.GunLook) G.GunLook.guard();
    if (pip && pip.on) {
      const sz = renderer.getDrawingBufferSize(pip.v2), size = W.pipSize(sz.x, sz.y);
      // (with the frame's passes on, post.js hands over the middle of the world's picture; else it is copied off the screen here)
      const pt = G.Post && G.Post.active ? G.Post.pipTexture() : null;
      if (pt) pip.mat.uniforms.tMap.value = pt;
      else {
        if (!pip.tex || pip.size !== size) {
          if (pip.tex) pip.tex.dispose();
          pip.tex = new THREE.FramebufferTexture(size, size); pip.tex.minFilter = pip.tex.magFilter = THREE.LinearFilter; pip.size = size;
        }
        pip.mat.uniforms.tMap.value = pip.tex;
        renderer.copyFramebufferToTexture(pip.v2b.set(Math.floor((sz.x - size) / 2), Math.floor((sz.y - size) / 2)), pip.tex);
      }
      // what part of the kept middle the lens shows: just what is behind it on the screen (the screen itself carries the scope's power: camZoom)
      pip.mat.uniforms.uCrop.value = Math.min(1, Math.max(0.04, lensQ() * sz.y / size));
    }
    vmCam.fov = 58 - W.adsT * 8;
    vmCam.updateProjectionMatrix();
    // (with the frame's passes on: where the lens is on the screen and what part of the world it shows, so that post.js lays the shade and
    // the glow of the air on it as on the world round it)
    if (pip && pip.on && G.Post && G.Post.active && G.Post.lens && model && model.pipLens) {
      const L = model.pipLens, a = pip.v3a || (pip.v3a = new THREE.Vector3()), b = pip.v3b || (pip.v3b = new THREE.Vector3());
      L.updateWorldMatrix(true, false); vmCam.updateMatrixWorld();
      a.setFromMatrixPosition(L.matrixWorld).project(vmCam); b.set(0, model.lensR || 0.028, 0).applyMatrix4(L.matrixWorld).project(vmCam);
      const sz = pip.v2, size = W.pipSize(sz.x, sz.y), asp = sz.x / Math.max(1, sz.y), k = 0.5 * pip.mat.uniforms.uCrop.value * size;
      const PL = G.Post.lens; PL.on = true; PL.x = a.x * 0.5 + 0.5; PL.y = a.y * 0.5 + 0.5; PL.r = Math.max(1e-4, Math.hypot((b.x - a.x) * 0.5 * asp, (b.y - a.y) * 0.5));
      PL.kx = k / Math.max(1, sz.x); PL.ky = k / Math.max(1, sz.y);
    }
    renderer.clearDepth();
    try { vlApply(); } catch (e) { VL.on = false; console.warn('view-model lights', e); }   // (should it ever fail, the lights as they were made, from then on)
    try { renderer.render(vmScene, vmCam); } finally { vlRestore(); }
  };
  W.pipOn = function () { return !!(pip && pip.on); };
  W.hidden = function (h) { if (vmRoot) vmRoot.visible = !h; };
})();
