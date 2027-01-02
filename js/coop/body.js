'use strict';
// Co-op: the body of another player. The solo game only has one avatar (shown in grapple moments), so this builds the same figure again with its joints at hand,
// and poses it from what the player sends: walking, running, crouching, the weapon in hand (aiming, reloading, swinging, guarding), the pile driver and the grapple.
(function () {
  const K = G.Coop;
  const U = G.U;
  const V = G.U.V;
  const rot = (o, x, y, z, k) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };

  // Where another player's grapple line ends on this screen. Once their hook holds, they say what it is in (core.js: rp.ha, the collider's
  // number and the point in it): the line goes to that point of this screen's own copy of it, so it moves with a moving plate, a sliding
  // door or a falling pillar here (the point they send would be where it was on their screen a moment ago). The thing gone here (broken,
  // fallen away), the line goes too. Flying, or a thing not found the same here (a box added since), the point they send.
  const _he = new THREE.Vector3();
  K.hookEnd = function (rp) {
    if (!rp.hk) return null;
    const hk = V(rp.hk[0], rp.hk[1], rp.hk[2]), a = rp.ha, w = G.world;
    if (!a || !w) return hk;
    const c = w.colliders[a[0]]; if (!c) return hk;
    if (a[1]) {
      const o = (c.follow && c.follow()) || (c.gim && c.gim.root) || null;
      if (!o) return hk;
      if (!o.parent) return null;
      o.updateMatrixWorld(true); _he.set(a[2], a[3], a[4]).applyMatrix4(o.matrixWorld);
    } else {
      if (c.alive === false) return null;
      _he.set(c.x0 + a[2], c.y0 + a[3], c.z0 + a[4]);
    }
    // (a number that names another thing here: too far from where they say it is)
    return _he.distanceTo(hk) < 15 ? _he.clone() : hk;
  };

  K.buildBody = function (name, col, cls) {
    const j = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
    // the same figure as your own (avatar.js), with materials of its own
    const F = G.avatar.buildFigure(), root = F.root, J = F.J;
    J.hold = j(J.arms[1].hand, 0, -0.02, 0.06);
    const c = document.createElement('canvas'); c.width = 256; c.height = 48;
    const x = c.getContext('2d'); x.font = '700 28px sans-serif'; x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = '#000'; x.strokeText(name, 128, 34); x.fillStyle = col || '#ffe2a0'; x.fillText(name, 128, 34);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    tag.material.map.userData.sign = 2; tag.scale.set(1.6, 0.3, 1); tag.position.y = 2.1; tag.renderOrder = 6; root.add(tag);
    // the effects running on them (icons of the ultimate / skill buffs), a soft glow while any is up
    const bc = document.createElement('canvas'); bc.width = 256; bc.height = 48;
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthTest: false }));
    badge.scale.set(1.6, 0.3, 1); badge.position.y = 2.38; badge.renderOrder = 6; badge.visible = false; root.add(badge);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(1.35, 1.95, 1); glow.position.y = 1.08; root.add(glow);
    // (and the light of it on the ground about the feet: the glow itself ends above the ground, which would cut it in a line)
    const pool = new THREE.Mesh(G.Props.PG.plane, new THREE.MeshBasicMaterial({ map: G.Tex.spr.soft, color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.04; pool.scale.set(1.7, 1.7, 1); pool.visible = false; pool.userData.pool = true; root.add(pool);
    // a small health bar under the name
    const mk = (c, o) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, transparent: true, opacity: o, depthTest: false })); s.position.y = 1.93; s.renderOrder = 7; root.add(s); return s; };
    const hpBg = mk(0x000000, 0.65), hpFg = mk(0x6fd06f, 1); hpBg.scale.set(0.84, 0.075, 1); hpFg.scale.set(0.8, 0.045, 1);
    if (cls && G.avatar.dress) G.avatar.dress(J, cls);
    if (cls && G.Warm && G.Warm.later) G.Warm.later.want('face ' + cls); // (its face under a helm: ready by the next area)
    root.traverse((o) => { o.frustumCulled = false; });
    return { root, J, cls, ph: 0, sw: 0, swT: 9, holdKey: '', holdFit: '', hold: null, tag, badge, bc, glow, pool, tbKey: null, hpFg, hpBg };
  };

  // a body taken away for good: what was made for it alone - its name's and its badge's canvases and its five sprites' materials - let
  // go. Not the glow's map (G.Tex.spr.soft, shared), the figure's meshes and materials, what is in its hand, the frost or the red shell
  // (shared shapes and materials)
  K.freeBody = function (B) {
    if (!B || B.freed) return;
    B.freed = true; edgeOff(B); K.shadesOff(B);
    for (const s of [B.tag, B.badge]) if (s && s.material.map) s.material.map.dispose();
    for (const s of [B.tag, B.badge, B.glow, B.pool, B.hpBg, B.hpFg]) if (s) s.material.dispose();
    if (B.J.sootUndo) { try { B.J.sootUndo(); } catch (e) { /* as it is */ } B.J.sootUndo = null; } else if (B.J.drape) B.J.drape.sk.dispose(); // (its clothes' bones: pictures of its own)
  };

  // (the parts of the gun in a hand, by what holdModel hangs there: not on the group itself, which 影分身 copies)
  const GUN = new WeakMap();
  // what is in the hand: the same display model the shop uses, turned so the barrel (or the blade) points where the figure looks
  function holdModel(B, rp) {
    const key = (rp.mm ? 'm:' : 'g:') + rp.w, fit = rp.gx || '';
    if (B.holdKey === key && B.holdFit === fit) { if (G.DualBody) G.DualBody.keep(B, rp, K.attsOf); return; }
    edgeOff(B); // (the model taken out of the hand may be shown elsewhere: nothing of the edge stays on it)
    if (B.holdKey && B.holdKey !== key) B.swapT = 0; // (a change of weapon: the arm drops and brings the next up, swapArm. Something fitted to it or taken off: it stays up)
    B.holdKey = key; B.holdFit = fit; if (G.DualBody) G.DualBody.drop(B);
    if (B.shieldG) { if (B.shieldG.parent) B.shieldG.parent.remove(B.shieldG); B.shieldG = null; }
    if (B.hold) { B.J.hold.remove(B.hold); B.hold.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) { /* shared geometry stays */ } }); B.hold = null; }
    B.gH = null;
    if (rp.mm) {
      // (a hand weapon, and a shield on the other hand, held as your own body holds them: avatar.js - the guard's stance lays them on)
      const d = G.MELEE_BY_ID[rp.w], H = d ? G.avatar.holdMelee(B.J, d, K.attsOf(fit)) : null;
      if (!H) return;
      B.hold = H.w; B.shieldG = H.sg; B.gH = H;
      if (G.MythicStage) G.MythicStage.dressHeld(H.w, d);
      return;
    }
    const W = G.weapons;
    let g = null;
    try {
      const d = G.WEAPON_BY_ID[rp.w]; if (d) g = W.displayModel(d, d.own ? {} : K.attsOf(fit)); // (with what is fitted to it)
    } catch (e) { g = null; }
    if (!g) return;
    const w = new THREE.Group();
    g.rotation.set(0, 0, 0); g.position.set(0, 0, 0);
    w.add(g); G.avatar.unturn(w); GUN.set(w, W.modelOf ? W.modelOf(g) : null);
    // the hand's -y runs along the forearm and its +z is the back of the hand: the barrel (the model's -z) lies along the forearm, the top of the gun upwards
    w.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0)));
    // (its grip in the palm: the model's own middle is ahead of it)
    const M = GUN.get(w); if (M && M.grip) w.position.set(0, -0.045, 0.005).sub(B.J.hold.position).sub(M.grip.clone().multiplyScalar(g.scale.x).multiply(w.scale).applyQuaternion(w.quaternion));
    B.hold = w; B.J.hold.add(w);
    if (G.MythicStage) G.MythicStage.dressHeld(w, G.WEAPON_BY_ID[rp.w]); // (a mythic in a friend's hand carries its motes)
    if (G.DualBody) G.DualBody.keep(B, rp, K.attsOf); // (突撃兵: the other hand's gun)
  }

  // 影分身 of another player: as many as it says it has (core.js rp.sd), stood up from this screen's own figure of it - its clothes, its
  // armour, what is in its hand - and beside it as they are beside it there (abilities.js A.shadowGo). Pictures only: what they hit is
  // worked out where they were made. Made again when what it holds changes
  K.shadesOff = function (B, puff) {
    const S = B && B.shades; if (!S) return;
    for (const g of S.list) { if (g.parent) g.parent.remove(g); if (puff) G.fx.smoke(g.position, 6, 0.8, 0x1c1a1e, 0.5, 1); }
    B.shades = null;
  };
  function shades(B, rp, dt) {
    const A = G.abilities, n = rp.dead ? 0 : Math.min(3, rp.sd || 0);
    if (!n) { if (B.shades) K.shadesOff(B, true); return; }
    if (B.inv || B.frz) { /* (its figure is not all there to be copied: those that stand go on) */ } else if (!B.shades || B.shades.list.length !== n || B.shades.key !== B.holdKey + B.holdFit) {
      const was = B.shades ? B.shades.list : [];
      const list = []; for (let i = 0; i < n; i++) { const g = G.avatar.shadeOf(B.root, B.J, A.shadowMat()); if (was[i]) { g.position.copy(was[i].position); g._at = true; } G.scene.add(g); list.push(g); }
      K.shadesOff(B); B.shades = { list, key: B.holdKey + B.holdFit };
    }
    if (B.shades) B.shades.list.forEach((g, i) => { if (g.parent !== G.scene) G.scene.add(g); A.shadowGo(g, rp.pos, rp.yaw, i, n, dt, !!rp.mm); });
  }
  // they fired or struck: which of them, and where each round went (fxsync.js 'sd')
  K.shadeActs = function (m) {
    const rp = m && K.players.get(m.w), S = rp && rp.body && rp.body.shades; if (!S || !Array.isArray(m.a)) return;
    for (const a of m.a) { const g = Array.isArray(a) && S.list[a[0]], pt = g && K.v3(a[1]); if (pt) G.abilities.shadowAct(g, !!m.m, pt, rp.w); }
  };

  let bladeM = null;
  const BLADE = () => bladeM || (bladeM = new THREE.MeshStandardMaterial({ color: 0xd8e0ff, metalness: 1, roughness: 0.2, emissive: 0x404a70 }));
  const PSC = [[1, 0xff7a20], [2, 0x6ad040], [4, 0xffe060], [8, 0x70b0ff], [32, 0xd0b0ff]];
  function effects(B, rp, dt) {
    const hk = Math.max(0.001, Math.min(1, rp.hp / (rp.maxHp || 1)));
    B.hpFg.scale.x = 0.8 * hk; B.hpFg.center.x = 0.5 / hk; /* (it empties from the right: its left end stays where the full bar's is) */ B.hpFg.material.color.setHex(hk < 0.3 ? 0xff5a40 : hk < 0.6 ? 0xffc040 : 0x6fd06f); B.hpFg.visible = B.hpBg.visible = !rp.dead;
    // the grapple line
    const end = K.hookEnd(rp);
    if (end) G.fx.seg(V(rp.pos.x, rp.pos.y + 1.2, rp.pos.z), end, 0xc0b090, 0.03, 0.05);
    // orbiting blades
    if ((rp.bl || 0) !== (B.blN || 0)) {
      for (const m of B.blades || []) B.root.remove(m);
      B.blades = []; B.blN = rp.bl || 0;
      for (let i = 0; i < B.blN; i++) { const m = new THREE.Mesh(G.Props.PG.box, BLADE()); m.scale.set(0.06, 0.04, 0.7); B.root.add(m); B.blades.push(m); }
    }
    if (B.blades) B.blades.forEach((m, i) => { const a = G.game.time * 3 + i / B.blades.length * 6.283; m.position.set(Math.cos(a) * 1.4, 1.1, Math.sin(a) * 1.4); m.rotation.y = -a; });
    const key = rp.tb || '';
    if (B.tbKey !== key) {
      B.tbKey = key;
      const x = B.bc.getContext('2d'); x.clearRect(0, 0, 256, 48); x.font = '30px sans-serif'; x.textAlign = 'center';
      if (key) x.fillText(key, 128, 36);
      B.badge.material.map.needsUpdate = true; B.badge.visible = !!key;
    }
    let col = 0, k = 0;
    for (const [bit, c] of PSC) if (rp.ps & bit) { col = c; k = 0.1; }
    if (rp.tb) { col = col || rp.gl || 0xffd27a; k = Math.max(k, 0.1); }
    if (rp.sf) { col = col || 0xff7a50; k = Math.max(k, 0.08); } // 全力疾走 full (突撃兵): a faint red-orange glow, and on the move a wisp at the heels (below)
    B.gk = (B.gk || 0) + ((rp.dead ? 0 : k) - (B.gk || 0)) * Math.min(1, dt * 6);
    B.glow.material.opacity = B.gk * (0.88 + 0.12 * Math.sin(G.game.time * 3)); B.pool.material.opacity = B.gk * 0.9; B.glow.visible = B.pool.visible = B.gk > 0.004;
    if (col) { B.glow.material.color.setHex(col); B.pool.material.color.setHex(col); }
    const p = rp.pos, R = Math.random;
    if ((rp.ps & 1) && R() < dt * 14) G.fx.flameLick(p.x + U.rand(-0.3, 0.3), p.y + U.rand(0.2, 1.6), p.z + U.rand(-0.3, 0.3), 0.8);
    if ((rp.ps & 2) && R() < dt * 6) G.fx.norm.spawn(p.x, p.y + 1.2, p.z, U.rand(-0.3, 0.3), -0.5, U.rand(-0.3, 0.3), 0.8, 0.12, 0.3, 0.4, 0.8, 0.1, 0.7, 0, 0);
    if ((rp.ps & 4) && R() < dt * 8) G.fx.sparks(V(p.x, p.y + 1.1, p.z), null, 2, 0xfff0a0, 3);
    if (rp.sf && !rp.dead && Math.hypot(rp.vel.x, rp.vel.z) > 3 && R() < dt * 10) G.fx.norm.spawn(p.x + U.rand(-0.2, 0.2), p.y + U.rand(0.1, 0.5), p.z + U.rand(-0.2, 0.2), -rp.vel.x * 0.15, 0.3, -rp.vel.z * 0.15, 0.35, 0.15, 0.04, 1, 0.55, 0.35, 0.4, 0, 1);
    const inv = !!(rp.ps & 16);
    // (only what was shown when it began blinks, and only that is shown again: a hood, the clothes under armour, the face under a helm stay hidden)
    if (inv && !B.inv) { B.invL = []; B.root.traverse((o) => { if (o.isMesh && o.visible) B.invL.push(o); }); }
    if (B.invL) { const on = !inv || ((G.game.time * 6) % 1) < 0.35; for (const o of B.invL) o.visible = on; }
    if (!inv) B.invL = null;
    B.inv = inv;
  }

  // frozen solid (凍結 on their own screen, ps & 64): shut in ice - a rime over every part of them and what they hold (the foes' own,
  // avatar.js AV.ice, your own body's too), a rough lump of clear ice round the whole body, the pose held as it was. When it goes
  // it breaks off in chips and a cold puff
  function frozenLook(B, rp, on) {
    if (on === !!B.frz) return;
    B.frz = on; G.avatar.ice(B.root, on);
    if (on) G.fx.iceBurst(V(rp.pos.x, rp.pos.y + 1.1, rp.pos.z), 12, 2.4, 1.1);
    else if (!rp.dead) G.fx.iceBurst(V(rp.pos.x, rp.pos.y + 1.1, rp.pos.z), 26, 4.2, 1.5);
  }
  // ---------------- one who is down, seen through walls ----------------
  // Each part of the figure gets shells of its own shape (as the frost's above), lit by how far each point is turned from you. Where
  // something else stands between - a wall, a tree, a rise of the ground - the figure is drawn filled red with a bright edge, through
  // whatever is in the way, so where a teammate lies stands out from anywhere on the screen. Where it is in sight only a thin red edge is
  // drawn over it: the figure itself still shows as it is. Its own parts never count as in the way (a limb behind the body, the body under
  // its armour): the first shell marks on the screen (the stencil) where any of the figure shows, and the filled red is kept off there.
  // The materials are kept for good and drawn once as the first figure is made: the first fall does not stall the frame on their making
  // (one program for all three: the depth and stencil tests are the difference)
  const XR_VS = 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  const XR_FS = 'uniform vec3 uC; uniform float uA; uniform float uFill; uniform float uRim; uniform float uP; varying vec3 vN; varying vec3 vV; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = pow(f, uP); float a = (uFill + uRim * rim) * uA; gl_FragColor = vec4(uC * (0.75 + 0.6 * rim), a); }';
  let xrMats = null, xrWarm = 0;
  const xrUA = { value: 1 }; // (the pulse, shared)
  // (each pulled a hair forward, so the figure's own surface in sight is never behind its shell)
  const XR_OFF = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, blending: THREE.AdditiveBlending };
  const xrU = (fill, rim, p) => ({ uC: { value: new THREE.Color(0xff3220) }, uA: xrUA, uFill: { value: fill }, uRim: { value: rim }, uP: { value: p } });
  // [renderOrder, material]: drawn in this order, after everything solid and before anything see-through (a sheet of mist or a pane that
  // writes its depth would otherwise count as something in the way)
  const xrM = () => xrMats || (xrMats = [
    // where the figure shows: marked (stencil 1), nothing drawn
    [-30, new THREE.ShaderMaterial(Object.assign({ vertexShader: XR_VS, fragmentShader: XR_FS, uniforms: xrU(0, 0, 1), colorWrite: false, depthTest: true,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }, XR_OFF))],
    // hidden: behind something drawn there, and not where the figure itself shows
    [-29, new THREE.ShaderMaterial(Object.assign({ vertexShader: XR_VS, fragmentShader: XR_FS, uniforms: xrU(0.32, 1.0, 1.3), depthTest: true, depthFunc: THREE.GreaterDepth,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.KeepStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp }, XR_OFF))],
    // in sight: a thin edge
    [-28, new THREE.ShaderMaterial(Object.assign({ vertexShader: XR_VS, fragmentShader: XR_FS, uniforms: xrU(0, 0.9, 3.0), depthTest: true }, XR_OFF))],
  ]);
  // ---------------- the one you are up against in a bout (versus.js): a bright edge round the whole figure ----------------
  // Each solid part is drawn again in one plain colour, eight times, every time moved a few pixels to another side: after the world (a wall
  // or a rock in front hides it as it hides the figure: nothing shows through) and before the figure itself, which then covers all of it
  // but what juts out round it. Then once more for its depth alone, so that water or mist behind it is not laid over it. As wide on the
  // screen at any distance. (By the order they are drawn in, not by the stencil: the target
  // the world is drawn into has none, post.js)
  const EDGE_N = 8, EDGE_VS = 'uniform float uW; uniform float uB; void main() { vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec2 o = instanceMatrix[3].xy * 1.0e4 * uW; o.x *= projectionMatrix[0][0] / projectionMatrix[1][1]; '
    + 'c.xy += o * c.w; c.z += projectionMatrix[3][2] * uB / max(c.w, 0.2); gl_Position = c; }'; // (uB: how much nearer than the part itself, m)
  const EDGE_FS = 'uniform vec3 uC; void main() { gl_FragColor = vec4(uC, 1.0); }';
  // (cloth that hangs on bones of its own, avatar.js Cloth: bent first, then moved to each side - the ways an attribute of the shape, for a
  // mesh on bones cannot be an InstancedMesh)
  const EDGE_VB = '#include <common>\n#include <skinning_pars_vertex>\nuniform float uW; uniform float uB; attribute vec2 way; void main() { vec3 transformed = position;\n#include <skinbase_vertex>\n#include <skinning_vertex>\n'
    + 'vec4 c = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0); vec2 o = way * uW; o.x *= projectionMatrix[0][0] / projectionMatrix[1][1]; c.xy += o * c.w; c.z += projectionMatrix[3][2] * uB / max(c.w, 0.2); gl_Position = c; }';
  let edgeM = null, edgeZ = null, edgeI = null, edgeS = null, edgeMB = null, edgeZB = null, edgeW = null;
  const edgeG = new WeakMap(), EDGE_ID = new THREE.Matrix4();
  function edgeGeo(geo) {
    let g = edgeG.get(geo); if (g) return g;
    g = new THREE.InstancedBufferGeometry(); g.instanceCount = EDGE_N; if (geo.index) g.setIndex(geo.index);
    for (const k of ['position', 'skinIndex', 'skinWeight']) g.setAttribute(k, geo.attributes[k]);
    g.setAttribute('way', edgeW); edgeG.set(geo, g); return g;
  }
  function edgeMesh(geo, z, sk) {
    if (!edgeM) {
      // (uW: half the screen's height is 1; the ways are kept a ten-thousandth long, so that drawn with another material they stay put)
      // (the colour 3 cm nearer, so that the floor under the feet does not eat it; the depth 5 cm further, behind what glows on the figure)
      const mk = (b, o, vs) => new THREE.ShaderMaterial(Object.assign({ vertexShader: vs || EDGE_VS, fragmentShader: EDGE_FS, uniforms: { uC: { value: new THREE.Color(0xff2436) }, uW: { value: 0.0052 }, uB: { value: b } }, side: THREE.DoubleSide }, o));
      edgeM = mk(0.03, { depthWrite: false }); edgeZ = mk(-0.05, { colorWrite: false });
      edgeMB = mk(0.03, { depthWrite: false }, EDGE_VB); edgeZB = mk(-0.05, { colorWrite: false }, EDGE_VB);
      edgeW = new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: EDGE_N * 2 }, (_, i) => Math[i % 2 ? 'sin' : 'cos']((i >> 1) / EDGE_N * Math.PI * 2))), 2);
      const a = new Float32Array(EDGE_N * 16), m = new THREE.Matrix4();
      for (let i = 0; i < EDGE_N; i++) { const w = i / EDGE_N * Math.PI * 2; m.makeTranslation(Math.cos(w) * 1e-4, Math.sin(w) * 1e-4, 0).toArray(a, i * 16); }
      edgeI = new THREE.InstancedBufferAttribute(a, 16); edgeS = new THREE.Sphere(new THREE.Vector3(), 1);
    }
    const q = sk ? new THREE.SkinnedMesh(edgeGeo(geo), z ? edgeZB : edgeMB) : new THREE.InstancedMesh(geo, z ? edgeZ : edgeM, EDGE_N);
    if (sk) { q.bindMode = 'detached'; q.bind(sk, EDGE_ID); } else q.instanceMatrix = edgeI;
    q._of = geo; q.boundingSphere = edgeS; q.raycast = () => {}; q.frustumCulled = false; q.castShadow = q.receiveShadow = false; q.renderOrder = z ? 3 : 1;
    q.userData.edge = q.userData.rime = true; // (rime: passed over by what lays a coat over every part - the frost, the red of one who is down)
    return q;
  }
  // (a part's own: [the part, its two shells, the order it was drawn in before])
  const edgeGone = ([o, q, z, ro]) => { o.remove(q); o.remove(z); o.renderOrder = ro; };
  function edgeOff(B) {
    if (!B || !B.edge) return;
    for (const e of B.edge) edgeGone(e);
    B.edge = null;
  }
  K.edge = function (B, on) {
    if (!B) return;
    if (!on) { edgeOff(B); return; }
    const t = performance.now(); if (B.edge && t < B.edgeT) return;
    B.edgeT = t + 250;
    const L = [], had = new Map((B.edge || []).map((e) => [e[0], e])), list = [];
    B.root.traverse((o) => { if (o.isMesh && o.geometry && !o.userData.rime && !o.userData.xr && !(o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) L.push(o); });
    for (const o of L) {
      const e = had.get(o);
      if (e && e[1]._of === o.geometry) { list.push(e); had.delete(o); continue; }
      if (e) { edgeGone(e); had.delete(o); }
      const sk = o.isSkinnedMesh ? o.skeleton : null, q = edgeMesh(o.geometry, false, sk), z = edgeMesh(o.geometry, true, sk); list.push([o, q, z, o.renderOrder]); o.renderOrder = 2; o.add(q); o.add(z);
    }
    for (const e of had.values()) edgeGone(e);
    B.edge = list;
  };
  function warmXr() {
    if (xrWarm) return; xrWarm = 1;
    const g = new THREE.SphereGeometry(0.001, 4, 3), ms = xrM().map(([ro, mt]) => { const m = new THREE.Mesh(g, mt); m.renderOrder = ro; m.frustumCulled = false; m.position.set(0, -500, 0); G.scene.add(m); return m; });
    const gb = g.clone(), n = gb.attributes.position.count, sk = new THREE.Skeleton([new THREE.Bone()]);
    gb.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4), 4)); gb.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
    for (const z of [false, true]) for (const q of [edgeMesh(g, z), edgeMesh(gb, z, sk)]) { q.position.set(0, -500, 0); G.scene.add(q); ms.push(q); }
    setTimeout(() => { for (const m of ms) G.scene.remove(m); g.dispose(); gb.dispose(); sk.dispose(); }, 1500);
  }
  function xrayLook(B, on) {
    if (on === !!B.xr) return;
    if (on) {
      B.xr = [];
      const list = [];
      B.root.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.attributes.normal && !o.userData.rime && !o.userData.xr && !(o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) list.push(o); });
      for (const o of list) for (const [ro, mt] of xrM()) { const m = new THREE.Mesh(o.geometry, mt); m.userData.xr = true; m.raycast = () => {}; m.castShadow = false; m.frustumCulled = false; m.renderOrder = ro; o.add(m); B.xr.push(m); }
    } else {
      for (const m of B.xr) if (m.parent) m.parent.remove(m);
      B.xr = null;
    }
  }
  K.animBody = function (B, rp, dt) {
    if (G.BodyIdle) { G.BodyIdle.undo(B.J); if (rp.dead || rp.rvg || rp.pl) G.BodyIdle.off(B.J); }
    if (B.gu && (rp.dead || rp.rvg || rp.pl)) B.gu.w = 0;
    gunUndo(B); swapUndo(B, B.J); workUndo(B, B.J);
    warmXr();
    xrayLook(B, !!rp.dead);
    if (B.xr) xrUA.value = 0.8 + 0.2 * Math.sin(G.game.time * 5);
    if (B.J.orbs) G.avatar.orbTick(B.J, dt, null); // (a mage's orbs keep turning)
    effects(B, rp, dt);
    const J = B.J, k = Math.min(1, dt * 12), t = G.game.time;
    const sp = Math.hypot(rp.vel.x, rp.vel.z), amp = Math.min(1, sp / 5.5), air = !rp.gnd && Math.abs(rp.vel.y) > 0.5;
    holdModel(B, rp); if (B.hold && !rp.mm) { const M = GUN.get(B.hold); if (M && M.tips) G.Carbine.show(M, 2 - (rp.em || 0)); } // (the rocket carbine run dry: none in its mouth)
    // (石壁 in the hands: the gun put away while they are out, wallArms)
    // (down, or both hands on one down: the gun out of the hands too)
    if (B.hold) B.hold.visible = !(rp.dead || (G.PriestFx && G.PriestFx.kneeling(rp)) || (rp.rvg && !rp.dead) || rp.mb || rp.ch === 7 || rp.ub === 2 || rp.wa === 1 || (B.waT !== undefined && B.waT < WS_T));
    if (B.shieldG) B.shieldG.visible = !!(B.hold && B.hold.visible);
    if (B.hold2) B.hold2.visible = !!(B.hold && B.hold.visible) && !(B.chK > 0.05 || rp.hk);
    shades(B, rp, dt);
    frozenLook(B, rp, !!(rp.ps & 64) && !rp.dead);
    // (the armour they wear: put on again only when it changed, armorlook.js - frozen or not)
    if (B.edge && B.edgeA !== rp.ar) edgeOff(B); B.edgeA = rp.ar; // (its parts are about to be made anew)
    if (G.ArmorLook) G.ArmorLook.sync(J, rp.ar || '');
    if (B.frz) { gunKeep(B); return; } // (frozen: held in the pose it had)
    if (rp.sw && B.sw !== rp.sw) {   // (a mace's three blows run on from one another: rp.sw is 2, 3, 4 in turn, core.js)
      B.sw = rp.sw; B.swT = 0;
      // the swing itself: the trail one's own swing leaves (melee.js), along a short arc in front of them
      if (G.weapons.remoteSwingTrail) G.weapons.remoteSwingTrail(rp.pos, rp.yaw, rp.w);
    } else if (!rp.sw) B.sw = 0;
    B.swT += dt;
    B.ph += dt * (2.2 + sp * 1.15) * (rp.cr ? 0.7 : 1);
    const pitch = U.clamp(rp.pitch || 0, -1.2, 1.2);
    const root = B.root;
    root.rotation.order = 'YXZ';
    if (rp.dead) { lie(B, rp, J, k); return; }
    root.rotation.x = 0; root.rotation.z = 0;
    if (rp.pl === 1) {
      B.spin = (B.spin || 0) + dt * 14;
      rot(J.body, B.spin, 0, 0, 1); rot(J.chest, 0.5, 0, 0, k);
      for (const a of J.arms) { rot(a.sh, -0.6, 0, 0, k); rot(a.el, -1.6, 0, 0, k); }
      for (const l of J.legs) { rot(l.hip, -1.7, 0, 0, k); rot(l.kn, 2.2, 0, 0, k); }
      return;
    }
    B.spin = 0;
    if (rp.pl === 2) {
      rot(J.body, 0.15, 0, 0, k); rot(J.chest, 0.3, 0, 0, k);
      J.arms.forEach((a, i) => { rot(a.sh, -2.9, 0, (i ? -1 : 1) * 0.25, k); rot(a.el, -0.4, 0, 0, k); });
      J.legs.forEach((l, i) => { rot(l.hip, -0.2 - i * 0.3, 0, 0, k); rot(l.kn, 0.4 + i * 0.6, 0, 0, k); });
      return;
    }
    if (G.EngRobot && G.EngRobot.other(rp, B, J, dt)) return;   // (作業用ロボット: sat in it - engrobot.js)
    if (G.BikeFx && G.BikeFx.other(rp, B, J, dt)) return;   // (二輪兵: on the machine - bikefx.js, coop/bikesync.js)
    if (rp.rvg && !rp.dead) { kneel(B, rp, dt, J, k, t); return; }
    B.rvYaw = null;
    // (祈り: down on one knee where they are, nothing else laid on it - priestfx.js)
    const PX = G.PriestFx; if (PX && rp.praying) { PX.pose(J, rp, dt); return; }
    // (up from kneeling at one down: back to where they stand, the hands to the gun again)
    if (B.kOff && B.kOff.lengthSq() > 1e-6) { B.kOff.multiplyScalar(Math.max(0, 1 - dt * 7)); root.position.add(B.kOff); }
    if (B.hRot) { for (const a of J.arms) rot(a.hand, 0, 0, 0, k); if (Math.abs(J.arms[0].hand.rotation.x) < 0.01) { for (const a of J.arms) a.hand.rotation.set(0, 0, 0); B.hRot = false; } }
    // body height and legs: standing, crouching, running, in the air
    const wa = rp.wa === 1 && !rp.cr && !rp.sp && !air;   // (石壁 readied: let down a little at the knees, leaning over the hands)
    const bodyY = rp.cr ? 0.7 : wa ? 0.86 : 0.95;
    J.body.position.y += (bodyY - J.body.position.y) * k;
    const lean = rp.sp ? 0.38 : rp.cr ? 0.15 : wa ? 0.3 : 0.04 + amp * 0.05;
    rot(J.body, lean, 0, 0, k);
    rot(J.chest, rp.sp ? 0.1 : 0, 0, 0, k);
    const s0 = Math.sin(B.ph), s1 = Math.sin(B.ph + Math.PI), a = amp * (rp.sp ? 1.0 : 0.7);
    if (air && rp.wj) {
      // (off a wall: the leg on its side thrust out straight at it, the other drawn up, the body leaning away)
      const [i, x0, z0, x1, z1] = WALL_LEGS[rp.wj] || WALL_LEGS[3];
      rot(J.legs[i].hip, x0, 0, z0, k); rot(J.legs[i].kn, 0.12, 0, 0, k);
      rot(J.legs[1 - i].hip, -0.75, 0, 0, k); rot(J.legs[1 - i].kn, 1.25, 0, 0, k);
      rot(J.body, x1, 0, z1, k);
    } else if (air) {
      rot(J.legs[0].hip, -0.5, 0, 0, k); rot(J.legs[0].kn, 0.9, 0, 0, k);
      rot(J.legs[1].hip, 0.1, 0, 0, k); rot(J.legs[1].kn, 0.5, 0, 0, k);
    } else {
      const base = rp.cr ? -0.9 : wa ? -0.45 : 0, flex = rp.cr ? 1.6 : wa ? 0.75 : 0.12;
      rot(J.legs[0].hip, base + s0 * 0.75 * a, 0, 0, k); rot(J.legs[0].kn, flex + Math.max(0, -Math.sin(B.ph - 0.9)) * 1.1 * a, 0, 0, k);
      rot(J.legs[1].hip, base + s1 * 0.75 * a, 0, 0, k); rot(J.legs[1].kn, flex + Math.max(0, -Math.sin(B.ph + Math.PI - 0.9)) * 1.1 * a, 0, 0, k);
    }
    if (G.ParaFx) G.ParaFx.pose(J, rp, dt); // (ジェットパック: parafx.js)
    // arms
    const R = J.arms[1], L = J.arms[0]; let up = false;
    if (wallArms(B, rp, dt, J, R, L, k, t)) { /* (石壁 in the hands, or hauled up) */ } else if (rp.mb) {
      G.avatar.mendArms(J, t, k);   // (mending a beacon of the defence: core.js rp.mb)
    } else if (rp.gr) {
      rot(L.sh, -2.6, 0, 0.2, k); rot(L.el, 0, 0, 0, k);
      rot(R.sh, -1.2, 0, -0.3, k); rot(R.el, -0.9, 0, 0, k);
    } else if (rp.mm) {
      // a melee weapon: held low and ready, a swing when it comes, the free arm up as a guard
      let sh = -0.7 + Math.sin(t * 1.6) * 0.03, el = -1.1;
      if (rp.sw && B.swT < 0.42) { const u = B.swT / 0.42; sh = u < 0.3 ? -0.7 - u / 0.3 * 1.9 : -2.6 + (u - 0.3) / 0.7 * 3.0; el = u < 0.3 ? -1.2 : -0.2; }
      rot(R.sh, sh, 0, rp.sw === 3 ? 0.45 : rp.sw === 4 ? 0 : rp.sw ? -0.25 : 0, rp.sw ? 0.5 : k); rot(R.el, el, 0, 0, k);
      if (rp.gd) { rot(L.sh, -1.4, 0, 0.35, k); rot(L.el, -1.3, 0, 0, k); }
      else if (B.gH && B.gH.kind === 'tower') { rot(L.sh, s1 * 0.08 * a - 0.28, 0, -0.1, k); rot(L.el, -0.8, 0, 0, k); }
      else { rot(L.sh, s1 * 0.5 * a - 0.15, 0, 0.05, k); rot(L.el, -0.25, 0, 0, k); }
    } else if (rp.rl) {
      up = true;
      rot(R.sh, -0.95, 0, -0.1, k); rot(R.el, -0.9, 0, 0, k);
      rot(L.sh, -1.05 + Math.sin(t * 9) * 0.12, 0, 0.5, k); rot(L.el, -1.5, 0, 0, k);
    } else if (rp.sp) {
      up = true;
      rot(R.sh, -0.85, 0, -0.1, k); rot(R.el, -1.1, 0, 0, k);
      rot(L.sh, -0.9, 0, 0.45, k); rot(L.el, -1.2, 0, 0, k);
    } else {
      // gun up: the aim follows the pitch, a steadier and higher hold while aiming down the sights
      const x = -1.5 - pitch * 0.85 - (rp.ads || 0) * 0.07; up = true;
      rot(R.sh, x, 0, -0.08 - (rp.ads || 0) * 0.06, k); rot(R.el, -0.18 - (rp.ads || 0) * 0.15, 0, 0, k);
      rot(L.sh, x + 0.12, 0, 0.42 + (rp.ads || 0) * 0.08, k); rot(L.el, -0.75, 0, 0, k);
      rot(J.chest, (rp.ads || 0) * 0.08, (rp.ads || 0) * -0.18, 0, k);
    }
    swapArm(B, dt, J, R, L); workArm(B, rp, dt, J, R, L);
    castArms(B, rp, dt, J, R, L); bandolierArms(B, rp, dt, J, R, L);
    // (サッチェルチャージ: satchel.js)
    if (rp.ub === 2) B.saT = B.saOn ? B.saT + Math.max(0, dt) : 0; B.saOn = rp.ub === 2; if (G.Satchel && G.Satchel.pose(J, rp, dt, rp.ch === 7, B.saOn ? B.saT : -1)) up = false;
    rot(J.head, rp.sp ? -0.2 : -pitch * 0.5, 0, 0, k);
    if (PX && PX.acting(rp)) { PX.pose(J, rp, dt); up = false; }   // (神官's rites)
    if (G.EngFx && G.EngFx.acting(rp)) { G.EngFx.pose(J, rp, dt); up = false; }   // (技師: a machine set down, made better)
    gunUp(B, rp, dt, J, up, pitch);
    standing(B, rp, dt, sp, air);
    turnRound(B, rp, dt);
    // the guard: the stance your own body takes in third person (avatar.js), laid over the pose
    if (rp.mm && B.gH && G.Mace) G.Mace.glow(B.gH.w.children[0], (rp.mc || 0) / 9);
    if (rp.mm) G.avatar.carryShield(J, B.gH);
    if (rp.mm || J.gk) G.avatar.guardLayer(J, B.gH, { on: !!(rp.mm && rp.gd), sw: rp.mm && rp.sw > 1 && B.swT < 0.5 ? { n: rp.sw - 1, k: B.swT / 0.5 } : null, kind: rp.mm ? G.avatar.guardKind(G.MELEE_BY_ID[rp.w]) : 'fist', sp: amp, pitch, low: rp.cr, slide: rp.cr && !air && sp > 6.5, air }, dt);
  };
  // standing about (bodyidle.js): on its two feet and not a step; at ease - the weapon let down, the head looking round - once it has stood
  // so a while with no shot, no wound and nothing alive near (at once where nothing comes for anyone), not in a bout; looking the weapon
  // over while its player does (rp.lk)
  // 壁ジャンプ, by where the wall is (core.js rp.wj: at the left, at the right, ahead, behind): which leg meets it, how its thigh and the body turn
  // (in the figure's space: its right leg, legs[1], at +x)
  const WALL_LEGS = { 1: [0, -0.1, -1.1, 0.05, -0.32], 2: [1, -0.1, 1.1, 0.05, 0.32], 3: [0, -1.35, 0, -0.3, 0], 4: [0, 0.95, 0, 0.4, 0] };
  const IDLE = { still: false, calm: false, look: false, cls: '', w: null, H: null, kind: null, size: 'long', left: false, yaw: 0, x: 0, z: 0, sc: 1, wide: 0.6 };
  function standing(B, rp, dt, sp, air) {
    const I = G.BodyIdle; if (!I) return;
    const o = IDLE, GL = G.GunLook, T = G.game.time, busy = air || rp.cr || rp.sp || rp.gr || rp.mb || rp.wa || rp.ch || rp.ub || (G.PriestFx && G.PriestFx.acting(rp)) || (rp.mm && rp.gd) || (B.waT !== undefined && B.waT < WS_T);
    o.still = !busy && sp < 0.35;
    if (!o.still || rp.sw || rp.rl || rp.ads > 0.05 || rp.hp < B.idHp - 0.5 || T - (rp.shT || -9) < 0.3) B.idT = 0; else B.idT = (B.idT || 0) + dt;
    B.idHp = rp.hp;
    if (!(B.idN > T) || B.idN > T + 1) { B.idN = T + 0.5; B.idSafe = !!(GL && GL.safe()); B.idQ = !(GL && !GL.quiet(rp.pos)) && !K.boutOn(); }
    o.calm = !!B.idQ && B.idT > (B.idSafe ? 0.8 : 3) && !(B.swapT < SWAP);
    o.look = rp.lk === 1 && !busy && !rp.rl && !rp.sw && rp.ads < 0.05;
    o.cls = rp.cls || B.cls; o.w = B.hold; o.w2 = B.hold2 && B.hold2.visible ? B.hold2 : null; o.left = !!o.w2; o.H = rp.mm ? B.gH : null; o.kind = rp.mm ? G.avatar.guardKind(G.MELEE_BY_ID[rp.w]) : null; o.size = rp.mm ? 'long' : I.gunSize(G.WEAPON_BY_ID[rp.w]);
    const r = B.root; o.yaw = r.rotation.y; o.x = r.position.x; o.z = r.position.z; o.sc = r.scale.x || 1;
    I.apply(B.J, o, dt);
  }
  // the hand weapon turned once in the hand while its player turns it (rp.lk 2; gunlook.js): the turn goes on to its end by this clock, so
  // that it is whole however the messages come
  function turnRound(B, rp, dt) {
    const GL = G.GunLook, H = rp.mm ? B.gH : null, d = H && G.MELEE_BY_ID[rp.w]; if (!GL || !GL.turnHeld || !H) { B.tnT = undefined; return; }
    const m = H.w.children[0] && H.w.children[0].children[0], wg = m && m.children[0], l = d.model === 'twin' && H.w.children[0].children[1], k2 = l && l.userData.knife; if (!wg) return;
    if (!H.tn) H.tn = [wg, k2].map((o) => o && { p: o.position.clone(), q: o.quaternion.clone() });
    const back = (o, r) => { if (o && r) { o.position.copy(r.p); o.quaternion.copy(r.q); } };
    if (B.tnT === undefined) { if (!(rp.lk >= 2)) { B.tnX = 0; return; } if (B.tnX > 0 && rp.lk === B.tnL) { B.tnX -= dt; return; } B.tnT = 0; B.tnL = rp.lk; B.tnM = 0; B.tnW = null; }   // (tnX: the last word of one just over does not begin another)
    const S = GL.turnSpec(d), dur = S ? S.dur : 0;
    // (another round follows: from where this one comes round, or at once if it is past that)
    if (rp.lk >= 2 && rp.lk !== B.tnL) { B.tnL = rp.lk; B.tnM = 1; }
    const t0 = B.tnT; B.tnT += Math.max(0, dt) * (B.tnM ? 1.4 : B.tnW ? 1.2 : 1); if (B.tnW) B.tnW.wr += dt;
    if (S && B.tnM && B.tnT >= S.b) { B.tnM = 0; B.tnW = { a: S.a, wf: Math.max(t0, S.b), wr: 0 }; B.tnT = S.a; }
    back(wg, H.tn[0]); back(k2, H.tn[1]);
    if (rp.gd || (!(rp.lk >= 2) && B.tnT < dur - 0.2) || B.tnT >= dur) { B.tnT = undefined; B.tnX = 0.25; return; }
    GL.turnHeld(d, B.tnT, wg, 1, B.tnW); if (k2) GL.turnHeld(d, B.tnT, k2, -1, B.tnW);
  }
  // ---------------- a gun up, held in both hands ----------------
  // The butt in the shoulder and the chest turned a little side on, the right hand at the grip, the left on the fore-end as far along as
  // the arm goes (with it, as a pump is worked), a pistol in both hands before the face, a launcher on the shoulder, a minigun low by its
  // handle. The barrel points where its player looks. Laid over the pose the arms have (gunUp) and taken off before the next frame's
  // (gunUndo); let go of for anything else the arms do - a change of weapon, both fists crossed, the left hand's part of a skill (the right keeps the gun
  // where it was) - and while the gun is let down. At a run it is
  // carried across the chest in both hands; loaded, it is tipped up close and the left hand goes between its magazine and the belt.
  //   g: the grip from the middle of the shoulders, at the hip and down the sights; tn: the chest's turn; off: the left hand's way of
  //   holding (0 from below, 1 from the side, 2 from above)
  const AIM = {
    long: { g: [0.11, -0.12, -0.05], a: [0.06, 0.01, -0.03], tn: 0.62, off: 0, butt: 1 },
    short: { g: [0.05, -0.08, 0.43], a: [0.01, 0.03, 0.44], tn: 0.12, off: 1 },
    rocket: { g: [0.24, 0.05, 0.27], a: [0.235, 0.06, 0.27], tn: 0.4, off: 0 },
    minigun: { g: [0.2, -0.5, 0.12], a: [0.2, -0.46, 0.14], tn: 0.4, off: 2, low: 1 },
  };
  // (at a run: where the grip is, the way the barrel points)
  const CARRY = { long: [[0.17, -0.3, 0.2], [-0.62, -0.3, 0.72]], short: [[0.08, -0.24, 0.3], [-0.25, -0.35, 0.9]], low: [[0.2, -0.5, 0.12], [-0.3, -0.12, 0.95]] };
  const _gq = new THREE.Quaternion(), _gm = new THREE.Matrix4();
  const aimJoints = (J) => [J.chest, J.head, J.arms[0].sh, J.arms[0].el, J.arms[0].hand, J.arms[1].sh, J.arms[1].el, J.arms[1].hand];
  function gunUndo(B) {
    const s = B.gu; if (!s || !s.on) return; s.on = false;
    for (let i = 0; i < s.L.length; i++) { s.now[i].copy(s.L[i].quaternion); s.L[i].quaternion.copy(s.was[i]); }
    s.L[2].position.z -= s.fw; s.fw = 0;
  }
  // (held in ice: the pose it had)
  function gunKeep(B) { const s = B.gu; if (!s || !(s.w > 0)) return; for (let i = 0; i < s.L.length; i++) { s.was[i].copy(s.L[i].quaternion); s.L[i].quaternion.copy(s.now[i]); } s.on = true; }
  // the same for your own figure in the air (parafx.js own). B: what is remembered of it; rp: what is held, as a mate's says it (w, gx, rl, ads, shT).
  // up: the gun is up. gunOff: before the figure takes its pose of this frame
  G.avatar.gunOff = (B) => gunUndo(B); G.avatar.attCode = (a) => K.attCode(a) || '';
  G.avatar.gunOn = function (B, J, rp, dt, up, pitch, still) {
    if (B.J !== J) { if (B.hold && B.hold.parent) B.hold.parent.remove(B.hold); if (G.DualBody) G.DualBody.drop(B); for (const k in B) delete B[k]; B.J = J; }
    if (up) { holdModel(B, rp); const M = B.hold && GUN.get(B.hold); if (M && M.tips) G.Carbine.show(M, 2 - (rp.em || 0)); }
    gunUp(B, rp, dt, J, up && !still, pitch); if (B.hold) B.hold.visible = up; return up && !!B.hold;
  };
  function gunUp(B, rp, dt, J, up, pitch) {
    const AV = G.avatar, QM = AV.QM, M = !rp.mm && B.hold && GUN.get(B.hold), g = M && B.hold.children[0], d = Math.max(0, dt), bi = J.bi;
    const s = B.gu || (B.gu = { L: aimJoints(J), was: aimJoints(J).map(() => new THREE.Quaternion()), now: aimJoints(J).map(() => new THREE.Quaternion()), w: 0, p: pitch, a: 0, r: 0, l: 0, lt: 0, fw: 0, on: false });
    const on = up && M && !(B.swapT < SWAP) && !(B.chK > 0 && B.chN === 5) && !(B.ubT !== undefined && B.ubT < 1.5);
    s.w = Math.max(0, Math.min(1, s.w + (on ? d / 0.2 : -d / 0.12))); s.p = U.damp(s.p, pitch, 20, d); s.a = U.damp(s.a, rp.sp || rp.rl ? 0 : rp.ads || 0, 16, d);
    s.r = U.damp(s.r, rp.sp && !rp.rl ? 1 : 0, 11, d); s.l = U.damp(s.l, rp.rl ? 1 : 0, 12, d); s.lt = rp.rl ? s.lt + d : s.l > 0.02 ? s.lt : 0;
    if (!M) s.w = 0;
    const sm = (x) => x * x * (3 - 2 * x), w = sm(s.w) * (1 - (bi ? sm(Math.max(bi.r || 0, bi.lk || 0)) : 0)); if (!(w > 0.001)) return;
    const arch = (G.WEAPON_BY_ID[rp.w] || {}).arch, A = AIM[arch] || (arch === 'pistol' || arch === 'revolver' ? AIM.short : AIM.long), k = g.scale.x, a = s.a, off = M.fore.y > 0.05 ? 2 : A.off;   // (a handle on top: from above)
    s.on = true; for (let i = 0; i < s.L.length; i++) s.was[i].copy(s.L[i].quaternion);
    if (B.hold2) { G.DualBody.two(B, s, rp, d, w, J, M, w * (1 - sm(Math.min(1, B.chK || 0))) * (rp.hk ? 0 : 1)); return; } // (a gun in each hand)
    const lw = w * (1 - sm(Math.min(1, B.chK || 0))), arr = (q) => [q.x, q.y, q.z, q.w], put = (o, q, n) => { _gq.set(q[0], q[1], q[2], q[3]); o.quaternion.slerp(_gq, n === undefined ? w : n); };
    const S = AV.skel(J), qb = arr(J.body.quaternion), PB = J.body.position.toArray(), qc0 = arr(J.chest.quaternion), sp = A.low ? s.p * 0.6 : s.p;
    // (the blow of a shot: back into the shoulder, the muzzle up)
    const t = G.game.time - (rp.shT === undefined ? -9 : rp.shT), kick = t >= 0 && t < 0.4 ? Math.exp(-t * 16) : 0;
    // (a hand put out over a spot: the chest square behind it)
    const qc = QM.eul(0.03 + 0.05 * a - sp * 0.25 * (1 - s.r) + 0.07 * s.r, A.tn * (1 - 0.6 * s.r) * (1 - (B.chN === 4 ? 1.15 * sm(Math.min(1, B.chK || 0)) : 0)), 0), qbc = QM.mul(qb, qc), qbcI = QM.inv(qbc);
    const root = (p) => QM.add(PB, QM.rot(qb, QM.add(S.chest, QM.rot(qc, QM.sc(p, S.cs))))), toC = (p) => QM.sc(QM.sub(QM.rot(QM.inv(qc), QM.rot(QM.inv(qb), QM.sub(p, PB))), S.chest), 1 / S.cs);
    const mid = root([0, 0.48, 0]), tip = A.low ? 0.1 : A.butt ? 0.32 : 0.5, C = CARRY[A.low ? 'low' : A === AIM.short ? 'short' : 'long'], mix = (p, q, m) => QM.add(QM.sc(p, 1 - m), QM.sc(q, m));
    const aim = QM.eul(-sp * (1 - 0.5 * s.l) - kick * 0.04 - tip * s.l, 0, 0), along = QM.nrm(mix(QM.rot(aim, [0, 0, 1]), C[1], s.r)), up0 = QM.rot(QM.eul(0, 0, 0.3 * s.l), [0, 1, 0]), side0 = QM.nrm(QM.cross(up0, along)), over = QM.cross(along, side0);
    // the grip: from the shoulders, a long gun's as far ahead as its stock is long (one without: clear of the chest)
    const at = (v) => [-v.x * k, v.y * k, v.z * k], grip = at(M.grip), fore = at(M.fore);
    if (s.g !== g) { s.g = g; const box = new THREE.Box3(); g.updateWorldMatrix(true, true); _gm.copy(g.matrixWorld).invert(); g.traverse((o) => { if (o.isMesh && o.geometry && o.visible) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld.clone().premultiply(_gm))); } }); s.back = box.isEmpty() ? 0.27 : U.clamp(box.max.z * k - grip[2], 0.24, 0.34); }
    const v = [0, 1, 2].map((i) => A.g[i] + (A.a[i] - A.g[i]) * a); if (A.butt) v[2] += s.back; v[2] -= kick * 0.022;
    v[1] -= 0.05 * s.l; v[2] -= (A.butt ? 0.02 : A.low ? 0 : 0.12) * s.l;
    const gp = QM.add(mid, mix(QM.rot(aim, v), C[0], s.r));
    // (the model looks along its -z: how it lies in the figure's space, and the hand that holds it so)
    const QG = QM.basis(QM.sc(side0, -1), over, QM.sc(along, -1)), QH = QM.mul(QG, QM.inv(arr(B.hold.quaternion))), P0 = QM.sub(gp, QM.rot(QG, grip));
    const wrist = QM.sub(P0, QM.rot(QH, QM.sc(QM.add(S.hold, B.hold.position.toArray()), S.cs)));
    put(J.chest, qc);
    const qh = QM.mul(QM.inv(qc), QM.mul(qc0, arr(J.head.quaternion))); put(J.head, QM.mul(qh, QM.eul(0.16 * a, 0, -0.2 * a * (A.butt ? 1 : 0.2))));
    const arm = (i, p, pole, Q) => {
      const c = S.sh[i].slice(), n = i ? w : lw; if (!i) c[2] += s.fw;
      const R = AV.reach2(c, toC(p), S.L1, S.L2, QM.rot(qbcI, pole), -1), ex = QM.eul(R.x, 0, 0); put(J.arms[i].sh, R.q, n); put(J.arms[i].el, ex, n); put(J.arms[i].hand, QM.mul(QM.inv(QM.mul(qbc, QM.mul(R.q, ex))), Q), n);
    };
    arm(1, wrist, [0.38, -1, -0.3], QH);
    // the left: the fore-end, or as far towards it as the arm goes, the shoulder brought along a little
    if (M.gw0 && M.bolt && G.GunWork.of(G.WEAPON_BY_ID[rp.w]) === 'pump') fore[2] += (M.bolt.position.z - M.gw0.z) * k;
    s.fw = 0.05 * lw; J.arms[0].sh.position.z += s.fw;
    const side = QM.sc(side0, -1), hold = off === 1 ? QM.add(QM.sc(along, -0.045), QM.sc(side, 0.05)) : QM.add(QM.sc(along, -0.04), QM.sc(over, off ? 0.02 : -0.018));
    let F = QM.add(QM.add(P0, QM.rot(QG, fore)), hold);
    // (loading: from the magazine down to the belt and back with the next, for as long as it takes)
    if (s.l > 0.01) {
      const m = M.mag ? at(M.mag.position) : [0, -0.05, -0.02], c = (s.lt % 1.15) / 1.15, b = c < 0.18 ? 0 : c < 0.45 ? sm((c - 0.18) / 0.27) : c < 0.8 ? 1 - sm((c - 0.45) / 0.35) : 0;
      const T = mix(QM.add(QM.add(P0, QM.rot(QG, m)), QM.add(QM.sc(over, A.butt ? -0.06 : -0.03), QM.sc(along, -0.03))), QM.add(mid, [-0.2, -0.44, 0.17]), b); F = mix(F, T, s.l);
    }
    const N = off || s.l > 0.01 ? F : QM.add(QM.add(P0, QM.rot(QG, [fore[0], fore[1], grip[2] - 0.15])), hold);
    const c = S.sh[0].slice(); c[2] += 0.05; const from = root(c), D = QM.sub(F, N), O = QM.sub(N, from), L = (S.L1 + S.L2) * S.cs - 0.012, aa = QM.dot(D, D), bb = QM.dot(D, O), cc = QM.dot(O, O) - L * L, q = bb * bb - aa * cc;
    const u = aa < 1e-8 || QM.len(QM.sub(F, from)) <= L ? 1 : q > 0 ? U.clamp((-bb + Math.sqrt(q)) / aa, 0, 1) : 0;
    const Z = off === 1 ? side : off ? over : QM.sc(over, -1), Y = QM.sc(along, -1);
    arm(0, QM.add(N, QM.sc(D, u)), [-0.3, -1, -0.2], QM.basis(QM.cross(Y, Z), Y, Z));
  }
  // a change of weapon (holdModel): the right arm dropped to the hip with what it held and swung up again with the next, the left off
  // the gun meanwhile, a turn of the chest with it, over SWAP s. Laid over the pose as it is drawn and taken off again before the next
  // frame's pose (swapUndo), so the pose's own easing never sees it
  const SWAP = 0.32;
  function swapUndo(B, J) {
    const o = B.swOff; if (!o) return;
    const R = J.arms[1], L = J.arms[0];
    R.sh.rotation.x -= o[0]; R.sh.rotation.z -= o[1]; R.el.rotation.x -= o[2]; L.sh.rotation.x -= o[3]; L.sh.rotation.z -= o[4]; J.chest.rotation.y -= o[5];
    if (o[7] && o[7].parent) o[7].rotation.z -= o[6];
    B.swOff = null;
  }
  // a gun worked by hand after its shot (gunwork.js): the fore-end drawn back and run home by the left arm, the bolt with a tip of the
  // gun, a side by side broken open while it is loaded. Laid over the pose and taken off as the change of weapon is
  function workUndo(B, J) { const o = B.wkOff; if (!o) return; J.arms[0].sh.rotation.x -= o[0]; J.arms[0].sh.rotation.z -= o[1]; J.arms[0].el.rotation.x -= o[2]; J.arms[1].sh.rotation.x -= o[3]; J.chest.rotation.y -= o[4]; B.wkOff = null; }
  function workArm(B, rp, dt, J, R, L) {
    const GW = G.GunWork, M = !rp.mm && B.hold && GUN.get(B.hold); if (!GW || !M) return;
    const d = G.WEAPON_BY_ID[rp.w], kind = GW.of(d); if (!kind || B.hold2) return;
    B.wkOpen = U.damp(B.wkOpen || 0, rp.rl ? 1 : 0, rp.rl ? 9 : 20, dt); if (B.wkOpen < 0.002) B.wkOpen = 0;
    const t = G.game.time - (rp.shT === undefined ? -9 : rp.shT), q = GW.shown(M, d, t < 0 || rp.rl ? 9 : t, B.wkOpen), k = q.k, e = q.e; if (!(e > 0.001)) return;
    // (the left hand out along the barrel to the fore-end, and with it as it is drawn back and run home; for a bolt the gun tipped a little)
    const o = (B.wkOff = kind === 'pump' ? [e * (-0.2 + 0.4 * k), e * (0.03 + 0.17 * k), e * (0.45 - 0.65 * k), 0.04 * k, 0.05 * k] : [0, 0, 0, 0.03 * e + 0.05 * k, -0.04 * e]);
    L.sh.rotation.x += o[0]; L.sh.rotation.z += o[1]; L.el.rotation.x += o[2]; R.sh.rotation.x += o[3]; J.chest.rotation.y += o[4];
  }
  function swapArm(B, dt, J, R, L) {
    if (B.swapT === undefined || B.swapT >= SWAP) return;
    B.swapT += dt;
    const u = Math.min(1, B.swapT / SWAP), d = Math.sin(u * Math.PI);
    const o = (B.swOff = [1.0 * d, -0.25 * d, -0.5 * d, 0.5 * d, 0.15 * d, -0.2 * d, 0.9 * d * (1 - u), B.hold]);
    R.sh.rotation.x += o[0]; R.sh.rotation.z += o[1]; R.el.rotation.x += o[2]; L.sh.rotation.x += o[3]; L.sh.rotation.z += o[4]; J.chest.rotation.y += o[5];
    if (B.hold) B.hold.rotation.z += o[6];
  }
  // ---------------- one who is down: how the body lies ----------------
  // On its back, fallen backwards from where it stood, its hips where it stood. Laid on the ground under it, not on the one height of
  // its feet: the ground is looked at under its head, chest, hips, knees and feet, and the body lies along a line over all of them - up
  // or down a slope, along the nosings of a flight of steps, the head out over a drop where there is nothing under it. A wall, or a step
  // up taller than a body is thick, where its head would be: it lies the other way round, or across. In deep water it floats at the top.
  // Every screen works it out alike from where it fell and which way it faced then (the facing kept from the fall: one down who looks
  // about does not turn the body), so one getting it up kneels at the same chest everywhere (K.layOf, K.kneelSpot).
  const LAY = new Map(), _lv = new THREE.Vector3(), _le = new THREE.Euler(0, 0, 0, 'YXZ');
  const SS = [-0.85, -0.45, 0, 0.5, 0.95];   // (along the body from the hips: the head, the chest, the hips, the knees, the feet)
  const BACK = 0.14;   // (from the line of the joints to the back: the hips and the ribs lie on the ground)
  // the top of the ground at (x, z), between y - down and y + up (a terrain's drawn surface; walls, veils and what only foes stand on
  // are not ground); -Infinity: none
  function topAt(w, x, z, y, up, down) {
    const a = w.query(x - 0.01, y - down, z - 0.01, x + 0.01, y + up + 0.01, z + 0.01);
    let b = -Infinity;
    for (const c of a) { if (c.enemyOnly || c.veil || c.arrVeil) continue; const h = c.tg ? w.tTop(c, x, z) : c.y1; if (h <= y + up && h >= y - down && h > b) b = h; }
    return b;
  }
  // something standing up out of the ground at (x, z) higher than a step there (a wall, a pillar, a crate)
  function wallAt(w, x, z, h) {
    for (const c of w.query(x - 0.04, h + 0.05, z - 0.04, x + 0.04, h + 0.5, z + 0.04)) { if (c.enemyOnly || c.veil || c.arrVeil) continue; if ((c.tg ? w.tTop(c, x, z) : c.y1) > h + 0.3) return true; }
    return false;
  }
  function layOut(w, p, yaw) {
    const dw = w.deepWater && w.deepWater.find((d) => p.x > d.x0 && p.x < d.x1 && p.z > d.z0 && p.z < d.z1 && p.y < d.y + 0.3);
    let best = null;
    for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const yw = yaw + turn, fx = -Math.sin(yw), fz = -Math.cos(yw), hs = [];
      let bad = 0;
      for (const s of SS) {
        const x = p.x + fx * s, z = p.z + fz * s, h = dw ? dw.y - 0.1 : topAt(w, x, z, p.y, 0.6, 1.5);
        hs.push(h);
        if (h > -Infinity && !dw && wallAt(w, x, z, h)) bad++;
      }
      if (!best || bad < best.bad) best = { bad, yw, fx, fz, hs };
      if (!bad) break;
    }
    // the line it lies along: the lean of the ground under it, then raised until nothing of the ground is above it
    const { yw, fx, fz, hs } = best;
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    SS.forEach((s, i) => { const h = hs[i]; if (h === -Infinity) return; n++; sx += s; sy += h; sxx += s * s; sxy += s * h; });
    let b = 0, a = p.y;
    if (n >= 2) { const den = n * sxx - sx * sx; b = den > 1e-6 ? U.clamp((n * sxy - sx * sy) / den, -0.6, 0.6) : 0; }
    if (n) { a = -Infinity; SS.forEach((s, i) => { if (hs[i] > -Infinity) a = Math.max(a, hs[i] - b * s); }); }
    const th = Math.atan(-b), rx = -Math.PI / 2 + th, ry = yw + Math.PI;
    _le.set(rx, ry, 0, 'YXZ');
    const root = new THREE.Vector3(p.x, a + BACK / Math.cos(th), p.z).sub(_lv.set(0, 0.95, 0).applyEuler(_le));
    const st = new THREE.Vector3(0, 1.39, 0.135).applyEuler(_le).add(root);   // (the middle of the chest, on its front)
    const up = new THREE.Vector3(0, 0, 1).applyEuler(_le);
    // (top: the chest as this screen draws it - raised by what that one wears on its back, lie)
    return { root, rx, ry, f: new THREE.Vector3(fx, 0, fz), st, up, fl: a + b * -0.45, lift: 0, top: st.clone() };
  }
  // o: a teammate (K.players) or yourself (G.player), down
  K.layOf = function (o) {
    const w = G.world; if (!w || !o || !o.pos) return null;
    const key = o === G.player ? 'me' : o.id, now = G.game.time, p = o.pos;
    let c = LAY.get(key);
    // (not looked at for a moment: up again since, and down anew - the facing of this fall)
    if (!c || !(now - c.t < 0.5) || c.w !== w) { c = { yaw: o.yaw || 0, x: NaN, y: 0, z: 0, w, L: null }; LAY.set(key, c); }
    c.t = now;
    if (!(Math.abs(c.x - p.x) + Math.abs(c.y - p.y) + Math.abs(c.z - p.z) < 0.02)) { c.x = p.x; c.y = p.y; c.z = p.z; c.L = layOut(w, p, c.yaw); }
    return c.L;
  };
  // where one getting them up kneels: beside the chest, on the side they come from (the other side if that one is walled or has no
  // ground at about the same height), facing it. null: neither side will do
  const KD = 0.48;
  K.kneelSpot = function (L, from) {
    const w = G.world; if (!w || !L) return null;
    const st = L.st, nx = -L.f.z, nz = L.f.x;
    const side = (from && Math.sign((from.x - st.x) * nx + (from.z - st.z) * nz)) || 1;
    for (const sd of [side, -side]) {
      const x = st.x + nx * sd * KD, z = st.z + nz * sd * KD, f = topAt(w, x, z, L.fl, 0.45, 0.8);
      if (f === -Infinity || !w.boxFree(x - 0.16, f + 0.14, z - 0.16, x + 0.16, f + 1.1, z + 0.16)) continue;
      return { x, y: f, z, yaw: Math.atan2(st.x - x, st.z - z) };
    }
    return null;
  };
  // How far behind the back what a body wears reaches past BACK - a pack, a cloak, plates - over the trunk (not what hangs below the
  // hips, nor the orbs that go round a mage): it lies on that. Measured once for each class and armour worn
  const _bv = new THREE.Vector3(), _bm = new THREE.Matrix4();
  function backLift(B, rp) {
    const key = (B.cls || '') + '|' + (rp.ar || '');
    if (B.backKey === key) return B.backLift;
    const J = B.J, skip = new Set([J.head, J.orbs, ...J.arms.map((a) => a.sh), ...J.legs.map((l) => l.hip)]);
    let mn = 0;
    B.root.updateMatrixWorld(true);
    for (const [jt, y0, y1] of [[J.chest, -0.1, 0.62], [J.body, -0.2, 0.15]]) {
      _bm.copy(jt.matrixWorld).invert();
      const walk = (o) => {
        if (o !== jt && (skip.has(o) || (jt === J.body && o === J.chest))) return;
        if (o.isMesh && o.geometry && o.geometry.attributes.position && !o.userData.xr && !o.userData.rime && !(o.material && o.material.transparent)) {
          const ps = o.geometry.attributes.position;
          for (let i = 0; i < ps.count; i++) { _bv.fromBufferAttribute(ps, i).applyMatrix4(o.matrixWorld).applyMatrix4(_bm); if (_bv.y > y0 && _bv.y < y1 && _bv.z < mn) mn = _bv.z; }
        }
        for (const c of o.children) walk(c);
      };
      walk(jt);
    }
    B.backKey = key; B.backLift = Math.max(0, -mn - BACK);
    return B.backLift;
  }
  // the pose of one lying there: the arms by the sides and a little out, one knee drawn up a little, the head fallen to one side
  function lie(B, rp, J, k) {
    const L = K.layOf(rp), root = B.root;
    B.rvYaw = null; if (B.kOff) B.kOff.set(0, 0, 0);
    if (L) {
      const lift = backLift(B, rp);
      if (L.lift !== lift) { L.lift = lift; L.top.copy(L.st).addScaledVector(L.up, lift); }
      root.position.copy(L.root).addScaledVector(L.up, lift); root.rotation.set(L.rx, L.ry, 0, 'YXZ');
    } else root.rotation.set(-Math.PI / 2, root.rotation.y, 0, 'YXZ');
    J.body.position.y += (0.95 - J.body.position.y) * k;
    // (on a pack the chest lies high: the legs, the arms and the head hang down from it to the ground)
    const up = L ? Math.min(0.4, L.lift || 0) : 0, lg = Math.asin(up / 0.86), am = Math.asin(up / 0.62) * 0.85;
    rot(J.body, 0, 0, 0, k); rot(J.chest, 0, 0, 0, k); rot(J.head, -0.05 - Math.min(0.5, up * 2), 0.5, 0.1, k);
    J.arms.forEach((a, i) => { rot(a.sh, 0.2 + am, 0, (i ? 1 : -1) * 0.2, k); rot(a.el, -0.12, 0, 0, k); rot(a.hand, 0, 0, 0, k); });
    rot(J.legs[0].hip, lg - 0.3, 0, 0.05, k); rot(J.legs[0].kn, 0.55, 0, 0, k);
    rot(J.legs[1].hip, lg - 0.04, 0, -0.08, k); rot(J.legs[1].kn, 0.06, 0, 0, k);
  }
  // an arm put so that its hand is at a point of the world (the hand's joint): the shoulder turned forward / out and the elbow bent as
  // much as the distance needs (the upper arm and the forearm 0.3 each; out of reach, straight towards it)
  const _ra = new THREE.Vector3();
  function reach(B, arm, tgt, k) {
    _ra.copy(tgt); B.J.chest.worldToLocal(_ra); _ra.sub(arm.sh.position);
    let m = _ra.length(); if (m < 1e-4) return;
    const dx = _ra.x / m, dy = _ra.y / m, dz = _ra.z / m;
    m = U.clamp(m, 0.2, 0.598);
    const be = 2 * Math.acos(m / 0.6), c = 1 + Math.cos(be), s = Math.sin(be), q = m / 0.3;
    const ga = Math.asin(U.clamp(dx * q / c, -1, 1)), al = Math.atan2(dz * q, dy * q) - Math.atan2(s, -c * Math.cos(ga));
    rot(arm.sh, al - Math.round(al / (Math.PI * 2)) * Math.PI * 2, 0, ga, k); rot(arm.el, -be, 0, 0, k);
  }
  // Getting a teammate who is down back up (core.js rp.rvg): drawn kneeling at the chest of the one down nearest them (K.kneelSpot -
  // moved there from where they stand, and back again after), on both knees, leant over it, the arms straight down and the hands one
  // on the other on the middle of the chest (wherever it lies, however high), the weight put through them in time (a press each 0.6 s,
  // as the one doing it feels it)
  const KN = { y: 0.56, lean: 0.62, chest: 0.4, thigh: 0.37 };
  const _kw = new THREE.Vector3(), _kh = new THREE.Vector3();
  function kneel(B, rp, dt, J, k, t) {
    let tg = null, best = 3.4;
    const P = G.player;
    if (P && P.dead) { const d = Math.hypot(P.pos.x - rp.pos.x, P.pos.z - rp.pos.z); if (d < best) { best = d; tg = P; } }
    for (const o of K.players.values()) if (o !== rp && o.id !== K.id && o.dead) { const d = Math.hypot(o.pos.x - rp.pos.x, o.pos.z - rp.pos.z); if (d < best) { best = d; tg = o; } }
    const L = tg ? K.layOf(tg) : null, S = L ? K.kneelSpot(L, rp.pos) : null;
    const off = B.kOff || (B.kOff = new THREE.Vector3());
    if (S) _kw.set(S.x - rp.pos.x, S.y - rp.pos.y, S.z - rp.pos.z); else _kw.set(0, 0, 0);
    off.lerp(_kw, Math.min(1, dt * 7)); B.root.position.add(off);
    const at = B.root.position, want = S ? S.yaw : L ? Math.atan2(L.st.x - at.x, L.st.z - at.z) : B.root.rotation.y;
    if (B.rvYaw == null) B.rvYaw = B.root.rotation.y;
    let dy = want - B.rvYaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
    B.rvYaw += dy * Math.min(1, dt * 8); B.root.rotation.y = B.rvYaw;
    const b = t % 0.6, p = b < 0.12 ? b / 0.12 : Math.max(0, 1 - (b - 0.12) / 0.3), pp = p * p * (3 - 2 * p);
    J.body.position.y += (KN.y - 0.02 * pp - J.body.position.y) * k;
    rot(J.body, KN.lean + 0.03 * pp, 0, 0, k); rot(J.chest, KN.chest + 0.04 * pp, 0, 0, k);
    // both knees down a little apart, the thighs leaning forward, the shins along the ground behind
    for (let i = 0; i < 2; i++) { rot(J.legs[i].hip, -KN.thigh - KN.lean, 0, (i ? -1 : 1) * 0.12, k); rot(J.legs[i].kn, Math.PI / 2 + 0.12 + KN.thigh, 0, 0, k); }
    rot(J.head, 0.35, 0, 0, k);
    // the hands on the chest, the right over the left, pressed down a little at each beat
    if (L) {
      B.root.updateMatrixWorld(true);
      J.arms.forEach((a, i) => { _kh.copy(L.top).addScaledVector(L.up, (i ? 0.085 : 0.05) - 0.02 * pp); reach(B, a, _kh, k); rot(a.hand, -1.15, 0, 0, k); });
      B.hRot = true;
    } else J.arms.forEach((a, i) => { rot(a.sh, -0.85, 0, (i ? -1 : 1) * 0.24, k); rot(a.el, -0.26, 0, 0, k); });
  }
  // 石壁 (wallaim.js; core.js rp.wa): readied (1), both arms put out low before the body, nearly straight, the hands over the ground the
  // wall will rise from, breathing; set down (2 comes on), WS_T s of the hands dipping to the ground and hauling the slab up to the chest,
  // then back to what they were doing. Nothing is left of it once the message says 0 (one who joins, another area, a lost line: the next
  // message is 0, and the haul runs out on its own)
  // (each key: [t, upper arm raised ahead, elbow bent, chest leaned])
  const WS = [[0, -0.95, -0.3, 0.12], [0.12, -0.72, -0.18, 0.2], [0.4, -1.75, -1.55, -0.02], [0.58, -1.6, -1.35, 0], [0.85, -1.3, -0.7, 0]], WS_T = 0.85;
  function wallArms(B, rp, dt, J, R, L, k, t) {
    if (rp.wa === 2 && B.waOn !== 2) B.waT = 0;
    B.waOn = rp.wa;
    if (rp.wa === 1) {
      const br = Math.sin(t * 2.1) * 0.025;
      rot(R.sh, -0.95 + br, 0, -0.14, k); rot(R.el, -0.3, 0, 0, k);
      rot(L.sh, -0.95 + br, 0, 0.14, k); rot(L.el, -0.3, 0, 0, k);
      rot(J.chest, 0.12, 0, 0, k);
      return true;
    }
    if (B.waT === undefined || B.waT >= WS_T) return false;
    B.waT += dt;
    const u = Math.min(WS_T, B.waT); let i = 0; while (i < WS.length - 2 && u > WS[i + 1][0]) i++;
    const a = WS[i], b = WS[i + 1], s0 = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0]))), s = s0 * s0 * (3 - 2 * s0), m = (x) => a[x] + (b[x] - a[x]) * s;
    const kk = Math.min(1, dt * 30);
    rot(R.sh, m(1), 0, -0.14, kk); rot(R.el, m(2), 0, 0, kk);
    rot(L.sh, m(1), 0, 0.14, kk); rot(L.el, m(2), 0, 0, kk);
    rot(J.chest, m(3), 0, 0, kk);
    return true;
  }
  // 絨毯爆撃 (ultimates.js): from the moment rp.ub comes on, 1.5 s of both arms - down to the bandolier across the chest, the
  // grenades drawn, the forearms crossed before the chest, flung apart and out to the sides (the grenades leave the hands there: the
  // thrown ones are seen by fxsync.js), then back to the gun. Laid over whatever the arms were doing
  const UB = [[0, -0.2, -0.3, 0.1], [0.16, -0.35, -1.9, 0.35], [0.3, -0.4, -1.9, 0.3], [0.45, -1.2, -1.5, 0.6], [0.62, -1.35, -1.2, 0.95],
    [0.76, -1.4, -1.25, 1.0], [0.84, -1.5, -0.35, -0.6], [0.95, -1.35, -0.1, -1.25], [1.15, -0.9, -0.3, -0.7], [1.5, -1.5, -0.4, 0.2]];
  // a skill in hand (skillcast.js; rp.ch: 1 - 3 the step it has gathered to, 4 aimed at a spot on the floor, 5 絨毯爆撃's fists held crossed,
  // 6 a fourth step, もう一息's):
  // the left hand off the gun, drawn up beside the shoulder, higher and further back at each step, the body sunk and turned after it; or
  // put out ahead over the ground; or both fists before the chest. Laid over what the arms were doing, eased in and out
  function castArms(B, rp, dt, J, R, L) {
    // (dt can be below 0 on a frame, the clocks apart: easing out by it would ease in, with no hold to show yet - the arm lost for good)
    const c = rp.ch === 7 ? 0 : rp.ch | 0, d = Math.max(0, dt); if (c) B.chN = c;
    B.chK = Math.max(0, Math.min(1, (B.chK || 0) + (c ? d : -d) / 0.16)); if (!B.chK || !B.chN) return;
    const n = B.chN === 6 ? 3.5 : B.chN, kk = B.chK * B.chK * (3 - 2 * B.chK), tr = n === 3 || n === 3.5 ? Math.sin(performance.now() * 0.05) * (n > 3 ? 0.036 : 0.02) : 0;
    if (n === 5) { rot(R.sh, -1.35, 0, -0.95, kk); rot(R.el, -1.2, 0, 0, kk); rot(L.sh, -1.27, 0, 0.95, kk); rot(L.el, -1.2, 0, 0, kk); rot(J.chest, 0.08, 0, 0, kk); return; }
    if (n === 4) { rot(L.sh, -1.3, 0, 0.16, kk); rot(L.el, -0.18, 0, 0, kk); rot(J.chest, 0.08, 0.1, 0, kk); return; }
    const q = (B.chS = B.chK < 0.2 && c ? n : (B.chS || n) + (n - (B.chS || n)) * Math.min(1, d * 14));   // (from one step to the next by itself: the pose is reached whole, at any number of frames a second)
    rot(L.sh, -0.95 - 0.22 * q + tr, 0, -0.35 - 0.12 * q, kk); rot(L.el, -1.35 - 0.12 * q + tr, 0, 0, kk); rot(J.chest, 0.03 * q, 0.12 * q, 0, kk);
  }
  function bandolierArms(B, rp, dt, J, R, L) {
    // (held crossed first: the draw is done, it goes on from there)
    if (rp.ub === 1 && !B.ubOn) { B.ubOn = 1; B.ubT = B.chK > 0 && B.chN === 5 ? 0.62 : 0; } else if (rp.ub !== 1 && B.ubT >= 1.5) B.ubOn = 0;
    if (B.ubT === undefined || B.ubT >= 1.5) return;
    B.ubT += dt;
    const t = Math.min(1.5, B.ubT); let i = 0; while (i < UB.length - 2 && t > UB[i + 1][0]) i++;
    const a = UB[i], b = UB[i + 1], u0 = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), u = u0 * u0 * (3 - 2 * u0), m = (x) => a[x] + (b[x] - a[x]) * u;
    const kk = Math.min(1, dt * 30);
    // (sh: the upper arm raised ahead; el: the elbow bent; z: the arm brought across the body (+) or out to its side (-))
    rot(R.sh, m(1), 0, -m(3), kk); rot(R.el, m(2), 0, 0, kk);
    rot(L.sh, m(1) + 0.08, 0, m(3), kk); rot(L.el, m(2), 0, 0, kk);
    rot(J.chest, t > 0.76 && t < 1.0 ? -0.08 : 0.06, 0, 0, kk);
  }
})();
