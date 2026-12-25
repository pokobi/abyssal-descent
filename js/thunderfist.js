'use strict';
// 神器「雷鳴の拳」(the mythic fist m_midas, trait 'stormfist'): every blow of it that lands brands the foe, a light blow 1, a heavy one 2.
// The fifth brand spends them all on a bolt of lightning: the branded foe takes 10x the fist's blow, every other foe within 5 m 5x, all
// of it 雷 (volt); whatever is not a guardian is stunned 0.6 s (C.stun: its resistance as for any stun; the elite hunt's guardians are
// stunned as a foe is, C.ccBoss). A brand fades 6 s after the last blow that put one on.
//  - the count is kept where the world is run (solo, the co-op host). A guest's blow is sent up (hooks.up) and counted there; the bolt is
//    shown on every screen (hooks.show); its damage is worked out by whoever struck the fifth blow, with that one's build (hooks.strikeFor)
//  - the brands are plain fields on the foe (e._tfN, e._tfT): nothing of it is saved
//  - on the foe: a ring at its chest with a bolt lit on it for each brand (1-4), the fourth flickering hard
//  - the bolt: from the sky (from the roof, under one; a burst where the foe stands, under a low one), a white core in a blue channel
//    that forks, a flash, a scorch, discharges running over the ground out to the 5 m ring the hit test uses, the screen whitened and
//    shaken for a moment, a clap of thunder
// Hooks (one line each): melee.js doHit (TF.onHit), mythic_stage.js (the hands; MS.tick wrapped below), js/coop/fxsync.js (the wire)
(function () {
  const TF = (G.Thunderfist = {});
  TF.MAX = 5; TF.LIFE = 6; TF.CORE = 10; TF.SPLASH = 5; TF.R = 5; TF.STUN = 0.6;
  TF.hooks = { up: null, show: null, strikeFor: null, marks: null };
  TF.stats = { marks: 0, fires: 0, shows: 0, strikes: 0 };
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const now = () => (G.game ? G.game.time : 0);
  const BLUE = 0x8fb8ff, PALE = 0xdce8ff;
  const marked = new Set();
  TF.count = (e) => (e && e.alive && e._tfN > 0 && e._tfT > now() ? e._tfN : 0);

  // a blow of the fist landed on e (melee.js doHit): n brands; base: the fist's blow as it was swung (its dmg, before 与ダメージ and crits)
  TF.onHit = function (e, n, base) {
    if (!e || !e.alive || e.ally) return;
    // (a guest: counted by the host, shown here at once - the host's word comes back in a moment)
    if (TF.hooks.up && TF.hooks.up(e, n, base)) { e._tfN = Math.min(TF.MAX - 1, TF.count(e) + n); e._tfT = now() + TF.LIFE; e._tfMine = performance.now(); e._tfPop = 1; marked.add(e); return; }
    TF.add(e, n, base, null);
  };
  // the count itself (solo, the host). by: who struck it (null: here; a guest's id)
  TF.add = function (e, n, base, by) {
    if (!e || !e.alive) return;
    TF.stats.marks++;
    const c = TF.count(e) + n;
    TF.dirty = true;
    if (c >= TF.MAX) { e._tfN = 0; e._tfT = 0; marked.delete(e); TF.fire(e, base, by); return; }
    e._tfN = c; e._tfT = now() + TF.LIFE; e._tfPop = 1; marked.add(e);
  };
  // where the bolt comes down: on the ground under the foe
  const groundAt = (e) => { const p = e.pos.clone(), fl = G.world.floorBelow(p.x, p.y + 0.5, p.z); if (fl > -50 && p.y - fl < 6) p.y = fl; return p; };
  TF.fire = function (e, base, by) {
    TF.stats.fires++;
    const at = groundAt(e), c = e.centerPos();
    TF.show(at, c);
    if (TF.hooks.show) TF.hooks.show(at, c, e);
    if (by == null) TF.strike(e, at, base); else if (TF.hooks.strikeFor) TF.hooks.strikeFor(by, e, at, base);
  };
  // the damage (whoever struck the fifth blow): the branded foe 10x, the rest within the ring 5x; stunned, but a guardian
  TF.strike = function (e, at, base) {
    const C = G.combat; if (!C || !(base > 0)) return;
    TF.stats.strikes++;
    const hit = (x, k) => { if (!x || !x.alive || x.ally) return; const c = x.centerPos(); C.damageEnemy(x, base * k, { src: 'melee', proc: true, el: 'volt', pos: c, dir: V(0, -1, 0), knock: 0 }); if (x.alive) C.stun(x, TF.STUN); };
    if (e && e.alive) hit(e, TF.CORE);
    for (const x of G.enemies.inRadius(at.clone().add(V(0, 1, 0)), TF.R + 3)) {
      if (x === e || !x.alive || x.ally) continue;
      const c = x.centerRef || x.pos, dx = c.x - at.x, dz = c.z - at.z;
      if (Math.hypot(dx, dz) > TF.R + (x.radius || 0.5) * 0.5 || Math.abs(c.y - at.y) > 5) continue; // (the ring on the ground is the reach)
      hit(x, TF.SPLASH);
    }
  };

  // ---------------------------------------------------------------- the brand on the foe
  let marks = null; // { tex: [], pool: [] }
  function markTex(n) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d'), R = 46;
    g.translate(64, 64);
    g.lineWidth = 9; g.strokeStyle = 'rgba(110,150,255,0.28)'; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.6; g.strokeStyle = 'rgba(214,228,255,0.92)'; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
    // four bolts round the ring, lit from the top clockwise
    const bolt = [[4, -15], [-9, 2], [-1, 2], [-5, 15], [9, -3], [1, -3]];
    for (let i = 0; i < 4; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 2, on = i < n;
      g.save(); g.translate(Math.cos(a) * R, Math.sin(a) * R);
      g.beginPath(); bolt.forEach(([x, y], k) => (k ? g.lineTo(x * 1.15, y * 1.15) : g.moveTo(x * 1.15, y * 1.15))); g.closePath();
      if (on) { g.shadowColor = '#6f9dff'; g.shadowBlur = 14; g.fillStyle = '#f6f9ff'; g.fill(); g.shadowBlur = 0; g.lineWidth = 1.5; g.strokeStyle = '#9cc0ff'; g.stroke(); } else { g.fillStyle = 'rgba(20,26,40,0.75)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(150,175,225,0.55)'; g.stroke(); }
      g.restore();
    }
    const t = new THREE.CanvasTexture(cv); if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function markInit() {
    if (marks) return marks;
    marks = { tex: [null, markTex(1), markTex(2), markTex(3), markTex(4)], pool: [] };
    return marks;
  }
  function markSprite(i) {
    const M = markInit();
    while (M.pool.length <= i) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.tex[1], transparent: true, depthWrite: false, fog: false, toneMapped: false })); s.renderOrder = 6; s.visible = false; G.scene.add(s); M.pool.push(s); }
    const s = M.pool[i]; if (s.parent !== G.scene) G.scene.add(s); return s;
  }
  const _c = V(), _d = V();
  function tickMarks(dt) {
    let i = 0;
    const cam = G.camera, t = now();
    for (const e of marked) {
      const n = TF.count(e);
      if (!n) { marked.delete(e); if (e.alive) { e._tfN = 0; TF.dirty = true; } continue; }
      if (i >= 24) continue;
      const s = markSprite(i++), left = e._tfT - t;
      if (s.material.map !== marks.tex[Math.min(4, n)]) { s.material.map = marks.tex[Math.min(4, n)]; s.material.needsUpdate = true; }
      const c = e.centerRef || e.centerPos(), r = e.radius || 0.5;
      _d.copy(cam.position).sub(c); const dl = _d.length(); _d.divideScalar(Math.max(0.001, dl));
      _c.copy(c).addScaledVector(_d, Math.min(dl * 0.5, r * 0.9 + 0.12));
      s.position.copy(_c);
      e._tfPop = Math.max(0, (e._tfPop || 0) - dt * 6);
      let k = clamp(0.42 + r * 0.42, 0.5, 1.5) * (1 + 0.35 * e._tfPop), op = 0.95;
      if (n >= 4) { k *= 1 + 0.07 * Math.sin(t * 38); op = 0.55 + 0.45 * Math.abs(Math.sin(t * 23 + Math.sin(t * 61))); }
      if (left < 1.2) op *= 0.35 + 0.65 * (Math.sin(left * 18) > 0 ? 1 : 0.3);
      s.scale.set(k, k, 1); s.material.opacity = op; s.visible = true;
    }
    if (marks) for (let j = i; j < marks.pool.length; j++) marks.pool[j].visible = false;
  }
  // the host's word on the brands (co-op): [[nid, n, seconds left]]; a brand put on here a moment ago and not yet echoed is kept
  TF.applyMarks = function (list, find) {
    const seen = new Set(), pn = performance.now(), t = now();
    for (const [id, n, left] of list) { const e = find(id); if (!e) continue; seen.add(e); if (e._tfMine > pn - 600 && TF.count(e) > n) continue; if (n > TF.count(e)) e._tfPop = 1; e._tfN = n; e._tfT = t + left; marked.add(e); }
    for (const e of marked) if (!seen.has(e) && !(e._tfMine > pn - 600)) { e._tfN = 0; e._tfT = 0; }
  };
  TF.list = () => { const out = []; for (const e of marked) { const n = TF.count(e); if (n && e._nid) out.push([e._nid, n, +(e._tfT - now()).toFixed(1)]); } return out; };

  // ---------------------------------------------------------------- the bolt
  // the ring on the ground at the 5 m the hit test uses (a few, used in turn)
  let rings = null;
  function ringInit() {
    if (rings) return rings;
    const geo = new THREE.RingGeometry(TF.R - 0.16, TF.R, 72, 1).rotateX(-Math.PI / 2), fill = new THREE.CircleGeometry(TF.R, 48).rotateX(-Math.PI / 2);
    rings = [0, 1, 2].map(() => {
      const g = new THREE.Group();
      const a = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: PALE, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      const b = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color: 0x4a6cc0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      g.add(a, b); g.visible = false; g.userData = { a, b, t: 0 }; return g;
    });
    return rings;
  }
  let ringI = 0;
  function ringAt(p) {
    const g = ringInit()[ringI++ % 3];
    if (g.parent !== G.scene) G.scene.add(g);
    g.position.set(p.x, p.y + 0.06, p.z); g.userData.t = 0.7; g.visible = true; g.scale.setScalar(0.75);
  }
  function tickRings(dt) {
    if (!rings) return;
    for (const g of rings) {
      const u = g.userData; if (!g.visible) continue;
      u.t -= dt; if (u.t <= 0) { g.visible = false; continue; }
      const k = 1 - u.t / 0.7;   // (snaps out to the edge, then holds there fading)
      g.scale.setScalar(Math.min(1, 0.75 + k * 3));
      u.a.material.opacity = 0.95 * (1 - k * k); u.b.material.opacity = 0.16 * (1 - k);
    }
  }
  const after = (ms, fn) => { const area = G.game && G.game.area; const f = () => { if (!G.game || G.game.area !== area) return; try { fn(); } catch (e) { console.warn('thunderfist', e); } }; if (G.vfx && G.vfx.after) G.vfx.after(f, ms); else setTimeout(f, ms); };
  const _white = new THREE.Color();
  // the picture and the sound (every screen): at the ground under the foe, c its chest
  TF.show = function (at, c) {
    const FX = G.fx; if (!FX || !G.world) return;
    TF.stats.shows++;
    const up = V(0, 1, 0);
    c = c || at.clone().add(V(0, 1, 0));
    const roof = G.world.raycast(at.clone().add(V(0, 0.4, 0)), up, 45), H = roof ? roof.t + 0.4 : 45;
    FX.tone && FX.tone(0xffffff, _white);
    const core = (pts, w, life) => { if (pts && FX.arc) for (let i = 0; i < pts.length - 1; i++) FX.arc.spawn(pts[i], pts[i + 1], w, life, _white, 1.6, 0); };
    if (H > 3.4) {
      // from the sky - or from the roof over it, where it strikes the stone and throws grit down
      const top = at.clone().add(V(rnd(-1.2, 1.2), H - (roof ? 0.15 : 0), rnd(-1.2, 1.2)));
      core(FX.arcBolt(top, c, { col: BLUE, w: 0.75, life: 0.36, rough: 0.15, branches: 7, down: true, minSeg: 0.45, restrike: 0.12 }), 0.22, 0.32);
      after(80, () => FX.arcBolt(top.clone().add(V(rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6))), c, { col: BLUE, w: 0.4, life: 0.2, rough: 0.2, branches: 3, down: true, minSeg: 0.45, restrike: 0 }));
      if (roof) { FX.flash(top.clone().add(V(0, -0.5, 0)), 0xb8d0ff, 60, 0.22, 14); FX.sparks(top, V(0, -1, 0), 16, 0xe4eeff, 6); FX.dust(top, V(0, -1, 0), 0x5a5650, 6); }
    } else {
      // under a low roof: the charge bursts where the foe stands and arcs out all round
      for (let i = 0; i < 9; i++) { const d = V(rnd(-1, 1), rnd(-0.3, 0.8), rnd(-1, 1)).normalize(); FX.arcBolt(c, c.clone().addScaledVector(d, rnd(1.6, 3.2)), { col: BLUE, w: 0.3, life: 0.28, rough: 0.28, branches: 2, restrike: 0.08 }); }
      core(FX.arcBolt(c.clone().add(V(0, 0.9, 0)), c, { col: BLUE, w: 0.5, life: 0.3, rough: 0.2, branches: 0 }), 0.18, 0.26);
    }
    // down into the ground, and running out over it to the ring
    core(FX.arcBolt(c, at.clone().add(V(0, 0.05, 0)), { col: BLUE, w: 0.45, life: 0.3, rough: 0.25, branches: 1 }), 0.14, 0.24);
    for (let i = 0; i < 10; i++) {
      const a = (i + Math.random() * 0.7) / 10 * Math.PI * 2, r = rnd(2.4, TF.R), q = V(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r);
      const fl = G.world.floorBelow(q.x, at.y + 1.2, q.z); if (fl > -50 && Math.abs(fl - at.y) < 1.5) q.y = fl;
      FX.arcBolt(at.clone().add(V(0, 0.12, 0)), q.add(V(0, 0.08, 0)), { col: BLUE, w: rnd(0.06, 0.11), life: rnd(0.22, 0.4), rough: 0.4, branches: 1, minSeg: 0.3 });
    }
    ringAt(at);
    FX.ring(at, TF.R, BLUE, 0.4);
    FX.flash(c, 0xc8dcff, 220, 0.34, 30);
    FX.decal(V(at.x, at.y + 0.02, at.z), up, 'scorch', 3.4, true);
    FX.sparks(at.clone().add(V(0, 0.2, 0)), up, 26, 0xe8f0ff, 10);
    FX.dust(at, up, 0x5a5650, 12);
    // the screen: whitened and shaken, by how near it fell
    const cam = G.camera, d = cam ? cam.position.distanceTo(c) : 0, k = clamp(1 - d / 45, 0, 1);
    if (k > 0) { if (G.MythicStage && G.MythicStage.flashScreen) G.MythicStage.flashScreen(0.55 * k + 0.1, 0.24); if (G.player && G.player.addShake) G.player.addShake(0.55 * k); }
    if (G.sfx) { if (G.sfx.mythic) G.sfx.mythic('proc', c, { id: 'm_midas' }); if (G.sfx.thunder && k > 0.2) G.sfx.thunder(0.3); }
  };

  // ---------------------------------------------------------------- the hands (mythic_stage.js reads it)
  // the brands on the foe the fists are aimed at, within their reach (0: none)
  TF.aimed = function () {
    const P = G.player; if (!P || !P.meleeMode || !P.eyePos || !G.enemies) return 0;
    const h = G.enemies.raycast(P.eyePos(), P.forward(), 3.4, 0.45);
    return h && h.e ? TF.count(h.e) : 0;
  };

  let syncT = 0;
  TF.tick = function (dt) {
    if (!G.game || !G.scene || !G.camera) return;
    if (marked.size || (marks && marks.pool.some((s) => s.visible))) tickMarks(dt);
    tickRings(dt);
    // (co-op host: the brands go out when they change, and every half second while any is on)
    if (TF.hooks.marks && ((syncT -= dt) <= 0 || TF.dirty) && (marked.size || TF.dirty)) { syncT = 0.5; TF.dirty = false; TF.hooks.marks(TF.list()); }
    else if (!TF.hooks.marks) TF.dirty = false;
  };
  // for the test: foes branded, brands drawn, rings on the ground
  TF.state = () => ({ marked: marked.size, drawn: marks ? marks.pool.filter((s) => s.visible).length : 0, rings: rings ? rings.filter((g) => g.visible).length : 0, stats: Object.assign({}, TF.stats) });
  // a new area: no brand carries over
  TF.reset = function () { for (const e of marked) { e._tfN = 0; e._tfT = 0; } marked.clear(); if (marks) for (const s of marks.pool) s.visible = false; if (rings) for (const g of rings) g.visible = false; };

  // ticked with the mythic weapons' presentation (game.js update)
  const MS = G.MythicStage;
  if (MS && MS.tick) { const t0 = MS.tick; MS.tick = function (dt) { const r = t0.apply(this, arguments); try { TF.tick(dt); } catch (e) { if (!TF._err) { TF._err = true; console.warn('thunderfist', e); } } return r; }; }
  // its sprite and rings drawn once with each area's late kit, so the first brand does not stall a frame (warmup.js)
  const W = G.Warm, lk = W && W.lateKit;
  if (lk) W.lateKit = function () {
    const kit = lk.apply(this, arguments);
    try { if (kit && kit.add) { const M = markInit(), g = new THREE.Group(); g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: M.tex[4], transparent: true, depthWrite: false, fog: false, toneMapped: false }))); for (const r of ringInit()) { const c = r.clone(); c.visible = true; g.add(c); } kit.add(g); } } catch (e) { if (W.log) console.warn('warm kit thunderfist', e); }
    return kit;
  };
})();
