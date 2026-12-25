// The page half of tests/shader_test.js (put in with p.eval).
//  SW: every new shader program (three's WebGLProgram) as the draw that made it: which scene (world / vm / class / other), the
//      script's step (SW.ctx), whether in a warm-up (G.game._warming, inside compile), what uses it, its key against the nearest one.
//  WP: the script's helpers (a foe brought out, a gun given, fired, a skill cast...).
(() => {
  if (window.SW) return 1;
  const R = G.renderer, GM = G.game;
  const S = (window.SW = { ctx: 'start', hits: [], warmN: 0, depth: 0, texUp: [] });
  let known = new Set(R.info.programs.map((p) => p.id));
  const known0 = known;
  let lastLen = R.info.programs.length, lastId = lastLen ? R.info.programs[lastLen - 1].id : -1;
  const scTag = (sc) => {
    if (sc === G.scene) return 'world';
    if (G.weapons && sc === G.weapons.vmScene) return 'vm';
    try { if ((G.Classes && G.Classes._pv && sc === G.Classes._pv.scene) || (G.NuClass && sc === G.NuClass._stage.sc)) return 'class'; } catch (e) { /* none */ }
    if (sc && sc.isScene) { let lights = 0; sc.traverse((o) => { if (o.isLight) lights++; }); return 'scene(' + sc.children.length + 'ch,' + lights + 'L' + (sc.fog ? ',fog' : '') + (sc.environment ? ',env' : '') + ')'; }
    return (sc && sc.type) || '?';
  };
  const geoSig = (g) => (g ? Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize + (g.attributes[k].normalized ? 'n' : '') + (g.attributes[k].array ? g.attributes[k].array.constructor.name[0] : '')).join('/') + (g.morphAttributes && Object.keys(g.morphAttributes).length ? ' morph' : '') : '');
  const md = (m) => {
    const f = [];
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'envMap', 'lightMap', 'displacementMap']) if (m[k]) f.push(k.replace('Map', ''));
    if (m.transparent) f.push('transp'); if (m.side) f.push('side' + m.side); if (m.blending !== 1) f.push('blend' + m.blending);
    if (m.vertexColors) f.push('vcol'); if (m.alphaTest) f.push('aTest'); if (m.fog === false) f.push('nofog'); if (m.toneMapped === false) f.push('notm');
    if (m.flatShading) f.push('flat'); if (m.depthTest === false) f.push('noDT'); if (m.wireframe) f.push('wire'); if (m.sizeAttenuation === false) f.push('noSA');
    if (m.onBeforeCompile && String(m.onBeforeCompile).length > 30) f.push('obc'); if (m.defines && Object.keys(m.defines).length) f.push('def{' + Object.keys(m.defines).join(',') + '}');
    if (m.isShaderMaterial) f.push('u{' + Object.keys(m.uniforms || {}).slice(0, 6).join(',') + '}');
    return m.type + (m.name ? '"' + m.name + '"' : '') + (m.color ? '#' + m.color.getHexString() : '') + (m.roughness !== undefined ? ' r' + m.roughness : '') + '[' + f.join(' ') + ']';
  };
  const pathOf = (o) => { const a = []; for (let q = o, i = 0; q && i < 5; q = q.parent, i++) a.push(q.name || q.type); return a.join('<'); };
  const who = (fresh, roots) => {
    const set = new Set(fresh), out = [];
    for (const root of roots) if (root && root.traverse) root.traverse((o) => {
      if (out.length >= 6 || !o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        const pr = R.properties.get(m);
        if (pr && (set.has(pr.currentProgram) || (pr.programs && [...pr.programs.values()].some((q) => set.has(q))))) out.push(o.type + (o.isInstancedMesh && o.instanceColor ? '+ic' : '') + (o.castShadow ? '+cs' : '') + ' ' + md(m) + ' geo[' + geoSig(o.geometry) + '] @' + pathOf(o) + (pr.programs && pr.programs.size > 1 ? ' (material had ' + pr.programs.size + ' programs)' : ''));
      }
    });
    return [...new Set(out)];
  };
  // the parameters of a built-in material's program key, named from its end (three r158 WebGLPrograms.getProgramCacheKey)
  const TAIL = ['custom', 'outCS', 'mask2', 'mask1', 'depthPacking', 'clipIntersect', 'clipPlanes', 'toneMapping', 'shadowMapType', 'lightProbes', 'spotShadowMaps', 'spotShadows', 'pointShadows', 'dirShadows', 'rectArea', 'hemi', 'spotMaps', 'spot', 'point', 'dir', 'morphAttr', 'morphN', 'sizeAtt', 'fogExp2', 'combine'];
  const nearest = (p) => {
    const A = String(p.cacheKey || '').split(','); let best = null, bd = 1e9;
    for (const q of R.info.programs) { if (q === p || !known.has(q.id) || q.id >= p.id) continue; const B = String(q.cacheKey || '').split(','); if (B.length !== A.length || B[0] !== A[0]) continue; let d = 0; for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) d++; if (d < bd) { bd = d; best = B; } }
    if (!best) return 'new:' + A[0] + '/' + A.length;
    const ds = []; for (let i = 0; i < A.length; i++) if (A[i] !== best[i]) { const t = A.length - 1 - i; ds.push((TAIL[t] || 'p' + i) + ':' + String(best[i]).slice(0, 24) + '>' + String(A[i]).slice(0, 24)); }
    return ds.join(' ');
  };
  const scan = (sc, ms, how) => {
    const ps = R.info.programs, fresh = [];
    for (let i = 0; i < ps.length; i++) { const p = ps[i]; if (!known.has(p.id)) fresh.push(p); }
    lastLen = ps.length; lastId = ps.length ? ps[ps.length - 1].id : -1;
    if (GM && GM._warming) S.mark = new THREE.Object3D().id;
    if (!fresh.length) return;
    const warm = S.depth > 0 || !!(GM && GM._warming);
    const roots = [sc]; if (sc !== G.scene) roots.push(G.scene); if (G.weapons && sc !== G.weapons.vmScene) roots.push(G.weapons.vmScene);
    const row = { ctx: S.ctx, how, scene: scTag(sc), ms: Math.round(ms), n: fresh.length, warm, st: GM ? GM.state : '', at: Math.round(performance.now()), progs: fresh.map((p) => p.type + (p.name ? ':' + p.name : '') + '#' + p.id), why: fresh.map(nearest), who: who(fresh, roots) };
    // (a shadow's shader made in play: the shapes that cast one and were made since the area's fade, by the kind of shadow they make)
    if (!warm && fresh.some((p) => p.type === 'MeshDepthMaterial')) {
      const cs = new Map(), mk = S.mark || 0;
      G.scene.traverse((o) => { if (!o.isMesh || !o.castShadow || o.isInstancedMesh || o.id <= mk) return; let v = true; for (let x = o; x; x = x.parent) if (!x.visible) v = false; if (!v) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m) continue; const k = 'side' + m.side + (m.map ? ' map' : '') + (m.alphaMap ? ' amap' : '') + (m.alphaTest ? ' at' : '') + (m.displacementMap ? ' disp' : '') + (o.isSkinnedMesh ? ' skin' : '') + ' ' + md(m) + ' @' + pathOf(o); cs.set(k, (cs.get(k) || 0) + 1); } });
      row.since = [...cs].slice(0, 12).map(([k, n]) => k + ' x' + n);
      // (and its key against the nearest plain shadow's - the same instancing - by name)
      for (const p of fresh) if (p.type === 'MeshDepthMaterial') {
        const A = String(p.cacheKey || '').split(','), mi = A.length - 1 - TAIL.indexOf('mask1'); let best = null, bd = 1e9;
        for (const q of R.info.programs) { if (q === p || q.type !== p.type) continue; const B = String(q.cacheKey || '').split(','); if (B.length !== A.length || B[mi] !== A[mi]) continue; let d = 0; for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) d++; if (d < bd) { bd = d; best = B; } }
        const ds = []; if (best) for (let i = 0; i < A.length; i++) if (A[i] !== best[i]) { const t = A.length - 1 - i; ds.push((TAIL[t] || 'p' + i) + ':' + String(best[i]).slice(0, 40) + '>' + String(A[i]).slice(0, 40)); }
        row.plainWhy = best ? ds.join(' ') : 'no plain shadow shader at all'; row.key = A.join(',');
      }
    }
    for (const p of fresh) known.add(p.id);
    if (warm) S.warmN += fresh.length;
    S.hits.push(row);
  };
  const ro = R.render;
  R.render = function (sc, cam) {
    const t = performance.now();
    try { return ro.apply(this, arguments); } finally { const ps = R.info.programs, n = ps.length; if (n !== lastLen || (n && ps[n - 1].id !== lastId)) scan(sc, performance.now() - t, 'render'); }
  };
  const rc = R.compile;
  R.compile = function (sc) { S.depth++; const t = performance.now(); try { return rc.apply(this, arguments); } finally { scan(sc, performance.now() - t, 'compile'); S.depth--; } };
  // (an area is built behind the black of its fade: what is made while enterArea itself runs - a surface baked for its walls - holds nobody)
  const ea = GM && GM.enterArea;
  if (ea) GM.enterArea = function () { S.depth++; try { return ea.apply(this, arguments); } finally { S.depth--; } };
  // (texture uploads made in a draw: a big picture sent the first time it is drawn holds that frame too)
  S.play = () => S.hits.filter((h) => !h.warm);
  S.sum = (ctxRe) => { const re = ctxRe ? new RegExp(ctxRe) : null; const by = {}; for (const h of S.play()) { if (re && !re.test(h.ctx)) continue; by[h.ctx] = (by[h.ctx] || 0) + h.n; } return by; };
  S.count = () => R.info.programs.length;
  // frames: the longest gap between two frames since mark()
  S.gapMx = 0; S.gapOn = false; let lt = performance.now();
  const tick = () => { const t = performance.now(); if (S.gapOn) S.gapMx = Math.max(S.gapMx, t - lt); lt = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  return 1;
})();

(() => {
  if (window.WP) return 1;
  const GM = G.game, W = G.weapons, I = G.input, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const P = () => G.player;
  const WP = (window.WP = {});
  const fwd = () => { const p = P(); return V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); };
  WP.fwd = fwd;
  WP.play = () => { G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.debug = true; return 1; };
  // (the depths' anomalies only where asked for (WP.anoms): the probe's areas are deep, and a darkness rolled at random in another group
  // was counted there)
  WP.anoms = false;
  { const D = G.Depth, sa = D.startArea; D.startArea = function () { const dA = G.Run.depthArea; if (!WP.anoms) G.Run.depthArea = () => 0; try { return sa.apply(this, arguments); } finally { G.Run.depthArea = dA; } }; }
  WP.reset = () => {
    const p = P();
    try { G.CastAnim && G.CastAnim.stop && G.CastAnim.stop(); } catch (e) { /* none */ }
    try { if (G.GrenHold.active()) G.GrenHold.putAway(true); } catch (e) { /* none */ }
    try { G.ItemAnim.abort(); } catch (e) { /* none */ }
    try { G.enemies.clear(); } catch (e) { /* none */ }
    try { G.combat.clear(); } catch (e) { /* none */ }
    p.hp = p.stats.maxHp; p.invulnT = 0; p.dead = false; for (const s of p.skills || []) if (s) s.cd = 0;
    I.mouse[0] = I.mouse[2] = false;
    WP.play(); return 1;
  };
  WP.wait = (ms) => new Promise((ok) => setTimeout(() => ok(1), ms));
  // where a foe stands: ahead on open floor if the floor is there, else nearer
  WP.ahead = (d) => { const p = P(), w = G.world; for (const k of [d, d * 0.7, d * 0.45, 3]) { const q = p.pos.clone().addScaledVector(fwd(), k); try { if (!w.isOpen || w.isOpen(q.x, q.z)) return q; } catch (e) { return q; } } return p.pos.clone().addScaledVector(fwd(), 3); };
  WP.foe = (id, dist, o) => {
    const def = G.ENEMY_BY_ID[id] || G.ENEMIES.find((e) => e.plan === id); if (!def) return null;
    return G.enemies.spawn(def, 5, WP.ahead(dist || 7), Object.assign({ noSplit: true }, o || {}));
  };
  WP.inert = (e) => { if (!e) return e; e.update = () => {}; e.state = 'chase'; e.spawnT = 0; e.speed = 0; e.atkCd = 99; e.shield = e.maxShield = 0; e.maxHp = e.hp = 1e5; return e; };
  WP.killAll = (src, el) => { for (const e of G.enemies.list.slice()) if (e.alive) { e.hp = 0; try { G.combat.killEnemy(e, { src: src || 'bullet', el }); } catch (x) { /* gone */ } } return 1; };
  WP.gun = (id, atts) => { const p = P(), w = W.make(id); Object.assign(w.atts, atts || {}); w.ver = (w.ver || 0) + 1; p.weapons[0] = w; p.wIdx = 0; p.meleeMode = false; W.equip(true); return w; };
  WP.hold = (btn, ms) => new Promise((ok) => { I.mouse[btn] = true; I.mpressed[btn] = true; setTimeout(() => { I.mouse[btn] = false; ok(1); }, ms); });
  WP.key = (code, ms) => new Promise((ok) => { I.keys[code] = true; I.pressed[code] = true; setTimeout(() => { I.keys[code] = false; ok(1); }, ms || 60); });
  WP.cast = (id) => {
    const p = P(), ult = !!(G.ULTS || []).find((u) => u.id === id), slot = ult ? 0 : 1;
    p.skills[slot] = G.abilities.makeSlot(id); p.skills[slot].cd = 0;
    try { G.abilities.cast(p.skills[slot]); } catch (e) { return 'ERR ' + e.message; }
    return id;
  };
  return 1;
})();
1;
