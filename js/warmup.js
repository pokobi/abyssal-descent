'use strict';
// ---------------------------------------------------------------------------------------------------------------------------
// Warm-up: everything the GPU / browser would otherwise do for the first time in the middle of play.
//  * G.Warm.world()  - right after a new area is built (it runs behind the black fade): compile every shader the area uses and
//    upload its textures, so the first visible frame does not stall for 0.3 - 2 seconds.
//  * G.Warm.boot()   - once, behind the loading screen: the same for the title scene, the first-person weapon scene, the hands /
//    item models, the inventory's 3D weapon previews and the inventory screen's first layout.
// Nothing here changes what is drawn; it only moves work to a moment where nobody is looking.
// ---------------------------------------------------------------------------------------------------------------------------
(function () {
  // (with post.js on, the frame is drawn to its own target: shaders must be compiled for that, or each compiles again at its first draw)
  const CMP = (r, sc, cam) => (G.Post ? G.Post.withTarget(() => r.compile(sc, cam)) : r.compile(sc, cam));
  // (and drawn once into that target, small: see Post.drawWarm)
  const DRAW = (sc, cam, held) => { if (G.Post && G.Post.drawWarm) G.Post.drawWarm(sc, cam, held); };
  const fxWarm = (fn) => { if (G.fx && G.fx.withWarm) G.fx.withWarm(fn); else fn(); };
  const W = (G.Warm = { log: false });
  // (what the loading screen says of it: preload.js)
  const step = (id, k) => (G.Load ? G.Load.step(id, k) : Promise.resolve());
  const tally = (root) => { if (G.Load && G.Load.tally) G.Load.tally(root); };
  // A shader made once stays made. three.js lets one go with the last material drawn by it - an area's surfaces as the area is left, an
  // effect's as it ends - and the next to want it made it again, in the middle of a fight if that is where it came. Each is counted as in
  // use once more here, so none is let go for as long as the page lives (not on a phone: its memory)
  W.kept = 0;
  W.keep = function () {
    if (window.G_MOBILE) return;
    const ps = (G.renderer && G.renderer.info.programs) || [];
    for (const p of ps) if (!p._kept) { p._kept = true; p.usedTimes++; W.kept++; }
  };
  // (after each frame: what that frame made is kept as well, looked for only when the list has changed)
  let keptN = -1, keptLast = null;
  W.keepNew = function () {
    const ps = (G.renderer && G.renderer.info.programs) || [], n = ps.length, last = n ? ps[n - 1] : null;
    if (n === keptN && last === keptLast) return;
    keptN = n; keptLast = last; W.keep();
  };
  // three.js knows a shader of our own (a ShaderMaterial's) by a number it gives the code, and forgets the number with the last material of
  // that code: the program above was still there, and the next effect of the kind asked for another under a new number. So the first
  // material let go of each code is held on to, and its number with it
  if (!window.G_MOBILE && window.THREE && THREE.ShaderMaterial) {
    const SP = THREE.ShaderMaterial.prototype, dispose = SP.dispose, codes = new Map();
    W.codes = codes;
    SP.dispose = function () {
      let of = codes.get(this.fragmentShader); if (!of) codes.set(this.fragmentShader, (of = new Map()));
      const had = of.get(this.vertexShader);
      if (!had) { of.set(this.vertexShader, this); return undefined; }
      return had === this ? undefined : dispose.apply(this, arguments);
    };
  }
  // One field's shaders: every surface of it on a small box, parked far under the world, made without holding the page
  W.field = async function (f, o) {
    const w = new G.World(4, 4, f), holder = new THREE.Group(); let i = 0;
    try {
      for (const k of Object.keys(w.mats.vc || {})) { if (k === 'tuft') continue; const x = (i % 8) * 0.5, z = Math.floor(i / 8) * 0.5; w.batch.box(k, x, 0, z, x + 0.3, 0.3, z + 0.3, { uv: 1 }); i++; }
      holder.position.set(0, -800, 0);
      w.finalize(holder, G.save.data.settings.quality);
      G.scene.add(holder);
      await W.worldAsync((o && o.limit) || 4000, o && o.noDraw ? { noDraw: true } : null);
      W.keep();
    } finally { G.scene.remove(holder); try { w.dispose(holder); } catch (e) { /* its boxes stay to the next world */ } }
  };
  const TEXKEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap'];
  const now = () => performance.now();

  function uploadTextures(root, renderer) {
    const seen = new Set();
    root.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) for (const k of TEXKEYS) { const t = m[k]; if (t && t.isTexture && !seen.has(t) && t.image) { seen.add(t); try { renderer.initTexture(t); } catch (e) { /* ignore */ } } }
      if (o.isMesh && o.material && o.material.uniforms) for (const u of Object.values(o.material.uniforms)) { const t = u && u.value; if (t && t.isTexture && !seen.has(t) && t.image) { seen.add(t); try { renderer.initTexture(t); } catch (e) { /* ignore */ } } }
    });
    return seen.size;
  }

  W.world = function () {
    const r = G.renderer, sc = G.scene, cam = G.camera;
    if (!r || !sc || !cam) return;
    const t0 = now();
    try {
      sc.updateMatrixWorld(true);
      fxWarm(() => { CMP(r, sc, cam); DRAW(sc, cam); });
      const n = uploadTextures(sc, r);
      if (W.log) console.log('[warm] world', (now() - t0).toFixed(0) + 'ms', n + ' textures');
    } catch (e) { console.warn('warm world failed', e); }
  };

  // The same, but WITHOUT blocking the page: the driver compiles in parallel (KHR_parallel_shader_compile) and we just wait.
  // Never waits longer than `limit` ms; resolves either way.
  // o.every: how long between two looks at them, in ms (each look asks the drivers after every one not made yet); o.hold: none before this
  // promise is kept
  // o.noDraw: the shaders made only, not drawn once after (the hall's warm-up of the run's fields, lobby.js: that first draw is where
  // the driver finishes each shader, and in the hall the GPU stopped the frames 0.3 - 2 s for it, the player standing there. The
  // first area's own warm-up draws them behind its fade)
  W.worldAsync = function (limit, o) {
    const r = G.renderer, sc = G.scene, cam = G.camera;
    if (!r || !sc || !cam) return Promise.resolve();
    const t0 = now(); tally(sc);
    try { sc.updateMatrixWorld(true); if (G.fx && G.fx.withWarm) G.fx.withWarm(() => CMP(r, sc, cam)); else CMP(r, sc, cam); uploadTextures(sc, r); } catch (e) { console.warn('warm world failed', e); return Promise.resolve(); }
    const tc = now() - t0;
    // (and the choosing screens' type, laid out once while the driver compiles: ui.js warmLayout)
    if (G.ui && G.ui.warmLayout && G.game && G.game.run) setTimeout(() => { try { G.ui.warmLayout(); } catch (e) { /* ignore */ } }, 0);
    // compile() only starts the links; the page used to block on them at the first draw. Wait for the drivers here instead (polling, not blocking).
    return new Promise((resolve) => {
      const deadline = now() + (limit || 3500); let most = 0;
      const tick = () => {
        let left = 0;
        const ps = r.info.programs || [];
        for (let i = 0; i < ps.length; i++) { const p = ps[i]; if (p && p.isReady && !p.isReady()) left++; }
        const pending = left > 0; most = Math.max(most, left);
        if (W.tell) W.tell(most ? 1 - left / most : 1);
        if (!pending || now() > deadline) { if (!(o && o.noDraw)) try { fxWarm(() => DRAW(sc, cam)); } catch (e) { /* ignore */ } W.keep(); if (G.Perf && G.Perf.note) G.Perf.note(`シェーダー準備 ${Math.round(now() - t0)}ms（呼び出し ${Math.round(tc)}ms）${pending ? ' 時間切れ' : ''}`); resolve(); }
        else setTimeout(tick, (o && o.every) || 8);
      };
      if (o && o.hold) o.hold.then(tick); else tick();
    });
  };
  // (the drivers have been through all they were told so far. Asked before that how far a shader is, they held the page until they had: a
  // second or two at the first start, in which the page can do something else)
  W.through = () => new Promise((ok) => {
    const gl = G.renderer && G.renderer.getContext(); if (!gl || !gl.fenceSync) return ok();
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), end = now() + 20000; gl.flush(); if (!s) return ok();
    const look = () => { if (gl.isContextLost() || now() > end || gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(s); ok(); } else setTimeout(look, 30); };
    setTimeout(look, 30);
  });
  // (every shader asked for so far is made, or ms have gone by. say: how much of it, 0 - 1)
  W.ready = (ms, say, every) => new Promise((ok) => {
    const r = G.renderer, end = now() + ms; let most = 0;
    const tick = () => {
      let left = 0; for (const p of (r && r.info.programs) || []) if (p && p.isReady && !p.isReady()) left++;
      most = Math.max(most, left); if (say) say(most ? 1 - left / most : 1);
      if (!left || now() > end) ok(); else setTimeout(tick, every || 16);
    };
    tick();
  });
  // one model of every enemy kind, parked far below the world, so every shader they need exists before the first fight
  // (as stand-ins: standIns below. Built once a session, and the same group is parked in every area's late kit)
  W.enemyModels = function () {
    const sc = G.scene; if (!sc) return null;
    if (!W._enemies) { const g = enemyGroup(); W._enemies = g ? standIns(g) : null; }
    const tmp = W._enemies; if (!tmp) return null;
    tmp.position.set(0, -800, 0); sc.add(tmp);
    return tmp;
  };
  // The samples cut down to what the warm-up needs of them. A shader is made for a material, the kind of object (mesh, sprite,
  // line, instanced) and what its geometry carries (attributes and their sizes, morph targets) - the area's lights, fog and shadows
  // being the same for all. So one stand-in per such set (sharing the part's geometry and material) makes every shader the full
  // models made: about 1,300 objects instead of some 14,500 parts, held for the whole session and drawn once at every area's
  // warm-up. (A stand-in is drawn by the warm-up if any part it stands for would be: compile makes the hidden ones as well)
  function standIns(src) {
    const out = new THREE.Group(), seen = new Map();
    const shown = (o) => { for (let p = o; p && p !== src; p = p.parent) if (!p.visible) return false; return true; };
    const geoSig = (g) => {
      if (!g) return '';
      const a = Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize).join(',');
      const m = Object.keys(g.morphAttributes || {}).sort().map((k) => k + g.morphAttributes[k].length).join(',');
      return a + '/' + m + (g.morphTargetsRelative ? 'r' : '');
    };
    // (made bare, not cloned: a clone copies the part's userData through JSON, and some parts keep references there)
    const make = (o) => {
      // (one of it, its place all noughts: a chain not hung yet has none to draw, and what is not drawn is not finished)
      if (o.isInstancedMesh) { const c = new THREE.InstancedMesh(o.geometry, o.material, 1); if (o.instanceColor) c.setColorAt(0, new THREE.Color(1, 1, 1)); c.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); c.frustumCulled = false; return c; }
      if (o.isSkinnedMesh) return o.clone(false);
      if (o.isSprite) return new THREE.Sprite(o.material);
      if (o.isLineSegments) return new THREE.LineSegments(o.geometry, o.material);
      if (o.isLineLoop) return new THREE.LineLoop(o.geometry, o.material);
      if (o.isLine) return new THREE.Line(o.geometry, o.material);
      if (o.isPoints) return new THREE.Points(o.geometry, o.material);
      if (o.isMesh) return new THREE.Mesh(o.geometry, o.material);
      return null;
    };
    src.traverse((o) => {
      if (!o.material || o === src) return;
      try {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        const key = ms.map((m) => m.uuid).join(',') + '|' + o.type + (o.isInstancedMesh ? 'i' : '') + (o.instanceColor ? 'c' : '') + (o.receiveShadow ? 'R' : '') + (o.castShadow ? 'C' : '') + '|' + geoSig(o.geometry);
        const v = shown(o), had = seen.get(key);
        if (had) { if (v) had.visible = true; return; }
        const c = make(o); if (!c) return;
        c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1); c.visible = v; c.receiveShadow = o.receiveShadow; c.castShadow = o.castShadow;
        seen.set(key, c); out.add(c);
      } catch (e) { /* (that part's shader is made when it first comes) */ }
    });
    return out;
  }
  // (for the warm-ups added below this file's first part)
  W.standIns = standIns;
  function enemyGroup() {
    if (!G.enemies || !G.enemies.buildModel || !G.ENEMIES) return null;
    const tmp = new THREE.Group(); tmp.position.set(0, -800, 0);
    const seen = new Set();
    // (raw: a body left in its blocks. Its melting, and the bodies of the fields' own foes, are cut later: W.later, the end of this file)
    for (const d of G.ENEMIES) { const k = d.plan + '|' + d.variant; if (d.fieldFoe || seen.has(k)) continue; seen.add(k); try { tmp.add(G.enemies.buildModel(d, { scale: 1, raw: true }).group); } catch (e) { /* ignore */ } }
    // (and what a foe may turn into once it is out - unseen, elite, marked, cursed: enemies.js warmSamples)
    if (G.enemies.warmSamples) { try { tmp.add(G.enemies.warmSamples()); } catch (e) { /* ignore */ } }
    if (G.GrenFX) for (const it of G.ITEMS || []) if (it.cat === 'grenade') { try { tmp.add(G.GrenFX.build(it.id)); } catch (e) { /* ignore */ } } // every throwable's materials, so the first throw doesn't stall
    // (the ring round a landed flare: vfx.js flareKit)
    if (G.vfx && G.vfx.flareKit) { try { tmp.add(G.vfx.flareKit()); } catch (e) { /* made with the first flare */ } }
    // (what the field foes' strikes show: a spear, a lantern, a cage, a ball and chain - fieldfoes_a.js)
    if (G.FieldFoesA && G.FieldFoesA.warmKit) { try { tmp.add(G.FieldFoesA.warmKit()); } catch (e) { /* made with the first strike */ } }
    // (and what the other moves of the foes show: foemoves_*.js)
    if (G.FoeMoves) tmp.add(G.FoeMoves.warmKit());
    return tmp;
  }

  // What only turns up later in an area, as samples parked far below the world while the area's shaders are made (game.js enterArea):
  // the highlight on a searchable body / chest, the shop's stands with each kind of ware (and a gun of each kind, a melee weapon of each
  // kind), one model of every enemy kind. Without them the first of each to appear in play made the
  // page wait for its shader on the spot (0.1 - 0.5 s here, up to a second on a machine whose driver compiles slowly: the first
  // foe searched, the first mini shop). The enemies are built once a session; the rest each area (it uses the area's own materials).
  // The kit as an area asks for it, and that kit let go once its shaders are made: the shapes cut for it alone are taken off the GPU (they
  // stayed there, some fifty more with every area). A shape made before it, or shared, is another's and stays; one a cache keeps is only
  // sent up again when it is next drawn
  W.kit = function () {
    const g0 = new THREE.BufferGeometry().id, kit = W.lateKit ? W.lateKit() : null; if (kit) kit.userData.g0 = g0;
    return kit;
  };
  W.kitGone = function (kit) {
    if (!kit || kit.userData.g0 == null) return;
    const g0 = kit.userData.g0, keep = W._enemies; if (keep && keep.parent === kit) kit.remove(keep);
    kit.traverse((o) => { const g = o.geometry; if (g && g.id > g0 && !g.userData.shared) g.dispose(); });
  };
  W.lateKit = function () {
    const w = G.world, GM = G.game; if (!w || !w.mats || !GM) return null;
    const kit = new THREE.Group(); kit.name = 'warmKit'; kit.position.set(0, -800, 0);
    const add = (fn) => { try { const o = fn(); if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit', e); } };
    if (!W._enemies) W._enemies = enemyGroup();
    if (W._enemies) { W._enemies.position.set(0, 0, 0); kit.add(W._enemies); }
    if (G.Inv && G.Inv.lookSample) add(() => G.Inv.lookSample());
    // the shop's own stands, built into a stand-in world (no colliders, no lights or pointers left in the real one)
    if (GM.buildPedestal) {
      const fake = { group: new THREE.Group(), mats: w.mats, lightSources: [] }, slot = { x: 0, y: 0, z: 0 };
      const stand = (kind, obj) => { if (!obj || !obj.rarity) return; try { GM.buildPedestal({ kind, obj, price: 100, slot, lv: 0 }, fake); } catch (e) { if (W.log) console.warn('warm stand', kind, e); } };
      const one = (list, key) => { const seen = new Set(), out = []; for (const x of list || []) { const k = x[key]; if (k == null || seen.has(k)) continue; seen.add(k); out.push(x); } return out; };
      for (const d of one((G.WEAPONS || []).filter((x) => x.id !== 'starter'), 'arch')) stand('weapon', d);
      for (const d of one(G.MELEE, 'mcat')) stand('melee', d);
      stand('armor', (G.ARMOR || [])[0]);
      // (the merchant's hall: a piece on a dummy - a helmet as a great helm - and a gun on the weapons' rack)
      { const st = (d, extra) => { if (!d) return; try { GM.buildPedestal({ kind: 'armor', obj: d, price: 100, slot: Object.assign({ x: 0, y: 0, z: 0, ry: 0 }, extra), lv: 0 }, fake); } catch (e) { if (W.log) console.warn('warm stand', e); } };
        st((G.ARMOR || []).find((a) => a.slot === 'head'), { stand: true }); st((G.ARMOR || []).find((a) => a.slot === 'chest'), { stand: true });
        const gd = (G.WEAPONS || []).find((x) => x.id !== 'starter'); if (gd) try { GM.buildPedestal({ kind: 'weapon', obj: gd, price: 100, slot: { x: 0, y: 0, z: 0, ry: 0, rack: true }, lv: 0 }, fake); } catch (e) { /* ignore */ } } stand('relic', (G.BUFFS || []).find((b) => b.cat === 'relic'));
      stand('revive', GM.REVIVE); stand('skill', (G.SKILLS || [])[0]); stand('ult', (G.ULTS || [])[0]);
      stand('attachment', (G.ATTACHMENTS || [])[0]); stand('forge', GM.SVC_FORGE); stand('tome', GM.SVC_TOME);
      stand('item', (G.ITEMS || []).find((x) => x.cat === 'grenade')); stand('item', (G.ITEMS || []).find((x) => x.cat !== 'grenade'));
      stand('buff', (G.BUFFS || []).find((b) => b.cat !== 'relic' && b.cat !== 'curse' && b.cat !== 'pact'));
      kit.add(fake.group);
    }
    // a chest left closed when the area is cleared: its beam, ring and ripple (game.js, seen through walls; a see-through two-sided
    // material is drawn back then front: two shaders each)
    add(() => {
      const g = new THREE.Group(), c = 0xd8c098, base = { color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide };
      g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.6, 11, 12, 1, true), new THREE.MeshBasicMaterial(Object.assign({ fog: false }, base))));
      g.add(new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 32), new THREE.MeshBasicMaterial(Object.assign({}, base))));
      return g;
    });
    // the shots that are things (an arrow's shaft, head and flights, a harpoon, a boulder: combat.js projMesh over gfx.js shotGeo): plain
    // shapes in the area's own materials, some of which nothing else in the area may wear until the first one flies
    add(() => {
      const g = new THREE.Group(), geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
      for (const k of ['iron', 'brass', 'woodDark', 'cloth2', 'rock']) { const mt = w.mats[k]; if (!mt || !mt.isMaterial) continue; const o = new THREE.Mesh(geo, mt); o.castShadow = true; g.add(o); }
      return g;
    });
    // the see-through cloth, two-sided, of a great foe that fades from sight (bosses2.js, bosses3.js: a cape): its body is made only at its
    // gate, and a cloth of the kind is drawn back then front, two shaders
    add(() => {
      if (!W._veil) { W._veil = new THREE.Mesh(G.Props.PG.box, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, transparent: true })); W._veil.castShadow = W._veil.receiveShadow = true; }
      return W._veil;
    });
    // the things that lie on the ground and fly from the fallen: one chip of each kind of surface they have (groundlook.js)
    add(() => G.GroundLook.warm());
    // the band on the ground of a guard (avatar.js guardArc): coloured by its points, see-through, two-sided
    add(() => {
      const geo = new THREE.BufferGeometry(); for (const k of ['position', 'color']) geo.setAttribute(k, new THREE.Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 0, 0.1], 3));
      return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    });
    return kit;
  };
  // the shapes the title and the hall need at once (the rest of what is carved: W.later, the end of this file), a breath between each
  async function warmShapes() {
    const breath = () => new Promise((r) => setTimeout(r, 0));
    // (the hands: the open one that searches is carved and given its bones here, not with the first body searched: gfx.js warmHands)
    if (G.GFX && G.GFX.warmHands) { try { G.GFX.warmHands(); } catch (e) { /* made when first searched */ } await breath(); }
    // (your own class's clothes over the common figure: melted here, so that the first frame in the hall does not stop to do it)
    await step('shape', 0.2);
    if (W.later && G.Classes) for (const k of ['head ', 'clothes ']) { W.later.now(k + G.Classes.last()); await breath(); }
    // (the hall of descent's carved stele, the dummies' sack, the cuirass, the bell: lobby_look.js)
    await step('shape', 0.6);
    if (G.LobbyLook && G.LobbyLook.warm) { try { await G.LobbyLook.warm(); } catch (e) { /* made when the hall is first built */ } }
  }
  W.bootAsync = async function () {
    const r = G.renderer; if (!r) return;
    const t0 = now();
    // the boon / perk screens and the clear's banner, drawn once (ui.js warmChoice), with the faces of the text loaded as they will be
    // drawn. Begun first and waited for last: it mostly waits for the frames to come quickly again, which they do once the rest is done
    const choice = (async () => { try { if (G.ui && G.ui.warmChoice) { if (G.ui.fontsReady) await Promise.race([G.ui.fontsReady, new Promise((ok) => setTimeout(ok, 6000))]); await G.ui.warmChoice(); } } catch (e) { /* drawn by the first one shown */ } })();
    // What draws a picture on the GPU or reads one back comes first - the surfaces of the foes and of what is held, the noise of the clouds,
    // the class screen's reflections, the faces of the stones -: the drivers do as they are told in order, and once the shaders below are
    // asked for each of these waited for them. Then every shader at once - the hall's, the foes', the hands', the previews' -, made on
    // threads of the drivers' own while the shapes are cut here; they are waited for, and drawn once, after that
    await step('foe', 0);
    try { if (G.Classes && G.Classes.warmEnv) G.Classes.warmEnv(); } catch (e) { /* made at the first opening */ }
    const tmp = W.enemyModels();
    // (the open-air sky: its shader and its clouds' noise, here and not with the first open-air area - game.js skyWarm)
    let skyOff = null; try { if (G.game && G.game.skyWarm) skyOff = G.game.skyWarm(); } catch (e) { /* made with the first sky */ }
    await step('foe', 0.35);
    const hands = await viewmodelKit(r).catch(() => null);
    await step('foe', 0.7);
    // (the skill stones, the sign over a skilled foe, the shrine of trial's bell and relief: skillstone.js)
    try { if (G.SkillStone && G.SkillStone.warm) G.SkillStone.warm(r); } catch (e) { /* made at the first one */ }
    try { if (G.Tome && G.Tome.warm) G.Tome.warm(r); } catch (e) { /* made at its first fall */ }   // (the 秘伝の書: its pictures and its shaders in the world, tome.js)
    await step('foe', 0.9);
    const draws = [], ask = (f) => { try { const d = f(); if (typeof d === 'function') draws.push(d); } catch (e) { /* made when first drawn */ } };
    let go = null; const hold = new Promise((ok) => { go = ok; });
    const world = W.worldAsync(G.Load && G.Load.full() ? 40000 : 8000, { every: 60, hold }).catch(() => {}).then(() => { if (tmp) G.scene.remove(tmp); if (skyOff) skyOff(); });
    if (hands) ask(() => { hands.ask(); return hands.draw; });
    ask(() => G.StatusUI && G.StatusUI.warm && G.StatusUI.warm(true));
    // (the arms of the skills' motions: their own open hands and sleeves, made and posed once - castanim.js warm)
    ask(() => G.CastAnim && G.CastAnim.warm && G.CastAnim.warm(true));
    let going = true, part = 0; W.through().then(go);
    const made = hold.then(() => W.ready(40000, (k) => { part = k; }, 60)).then(() => { going = false; });
    await step('shape', 0);
    try { await warmShapes(); } catch (e) { /* ignore */ }
    // (and while some of the shaders are still being made, of what was to wait: W.later)
    await step('shd', 0);
    if (W.later) await W.later.during(() => going, () => { if (G.Load) G.Load.at('shd', part * 0.8); });
    await world; await made;
    await step('shd', 0.8);
    for (const d of draws) { try { d(); } catch (e) { /* drawn when first seen */ } }
    await step('ui', 0);
    try { if (G.Icons && G.Icons.warm) G.Icons.warm(); } catch (e) { /* ignore */ }
    try { if (G.PStatus && G.PStatus.warm) G.PStatus.warm(); } catch (e) { /* ignore */ }
    try { const b = document.getElementById('buff-vig'); if (b && !b.className) { b.className = 'shield inv'; b.style.setProperty('--lc', '200,140,90'); b.style.opacity = 0.02; setTimeout(() => { if (b.className === 'shield inv') b.className = 'ult'; setTimeout(() => { if (b.className === 'ult') { b.className = ''; b.style.opacity = 0; } }, 250); }, 250); } } catch (e) { /* ignore */ }   // (the screen-edge looks drawn once, faintly, behind the loading screen: their first painting costs here, not on the first invulnerability)
    await step('ui', 0.2);
    await choice;
    try { G.GroundLook.prepReps(); } catch (e) { /* made with the first one */ }   // (one of each kind of thing that flies from the fallen, made behind the title: groundlook.js)
    if (W.log) console.log('[warm] bootAsync', (now() - t0).toFixed(0) + 'ms');
  };

  // the first-person scene: current gun, hands, and one of each item model (they share materials, so a few are enough)
  // (made here; ask: its shaders asked for; draw: drawn once, to be called when they are made)
  async function viewmodelKit(r) {
    const Wp = G.weapons;
    if (!Wp || !Wp.vmScene || !Wp.vmCam) return null;
    const tmp = new THREE.Group(), breath = () => new Promise((ok) => setTimeout(ok, 0));
    try {
      const guns = Object.values(G.WEAPON_ARCH || {}).length ? [G.WEAPON_BY_ID.starter, G.WEAPON_BY_ID.a_ranger, G.WEAPON_BY_ID.g_breacher, G.WEAPON_BY_ID.n_longbow, G.WEAPON_BY_ID.k_bastion, G.WEAPON_BY_ID.f_scorch] : [];
      for (const d of guns) if (d) { try { tmp.add(Wp.displayModel(d, { optic: 'o_4x', muzzle: 'm_supp', under: 'u_laser' })); } catch (e) { /* ignore */ } }
      await breath();
      // every sight once (their glass, their glowing stones, the open hoods seen from inside are shaders of their own)
      if (G.WEAPON_BY_ID.n_scout) for (const a of G.ATTACHMENTS || []) if (a.slot === 'optic') { try { tmp.add(Wp.displayModel(G.WEAPON_BY_ID.n_scout, { optic: a.id })); } catch (e) { /* ignore */ } }
      await breath();
      // (a melee weapon of each model: their blades differ in what they are made of, and the ember blade's coloured steel made its shader on the spot)
      if (G.MELEE) { const seenM = new Set(); for (const d of G.MELEE) { if (!d || seenM.has(d.model)) continue; seenM.add(d.model); try { tmp.add(Wp.meleeDisplayModel(d)); } catch (e) { /* ignore */ } } }
      await breath();
      if (G.ItemAnim) { if (G.ItemAnim.warm) { try { G.ItemAnim.warm(tmp); } catch (e) { /* ignore */ } } else for (const k of ['throw', 'drink', 'eat', 'plate', 'device']) { try { tmp.add(G.ItemAnim.build(k, null)); } catch (e) { /* ignore */ } } }
      if (G.GrenFX) for (const it of G.ITEMS || []) if (it.cat === 'grenade') { try { tmp.add(G.GrenFX.build(it.id, 0.42)); } catch (e) { /* ignore */ } }
      if (G.ItemAnim) { try { const h = new THREE.Group(); G.ItemAnim.hand(h, true); tmp.add(h); } catch (e) { /* ignore */ } }
      await breath();
      // (one stand-in for each surface on each kind of shape held, kept: an area in the darkness of the depths makes their shaders again
      // without the reflections, behind its fade - see the end of this file)
      let vmSet = null; try { vmSet = W._vmSet = standIns(tmp); } catch (e) { /* ignore */ }
      // see-through hands and gun (闇討ち, the invisibility draught: pstatus.js ghostMesh): their shader variants, once
      // (one arm of every kind, not one arm: their sights and fittings differ in what they are made of, and the first turn unseen
      // with a rifle in hand made a shader on the spot)
      if (G.PStatus && G.PStatus.ghostWarm && Wp.buildGun && G.WEAPONS) { const seen = new Set(); for (const d of G.WEAPONS) { if (!d || seen.has(d.arch)) continue; seen.add(d.arch); try { const gm = Wp.buildGun(d, {}, true).group; G.PStatus.ghostWarm(gm); tmp.add(gm); } catch (e) { /* ignore */ } } }
      // (and the glowing points of a sight - plain colour that the tone mapping leaves alone: no arm built bare carries one, and the first
      // turn unseen with a sight fitted made that shader on the spot)
      if (G.PStatus && G.PStatus.ghostWarm) { try { const gg = new THREE.Group(); for (const tm of [true, false]) gg.add(new THREE.Mesh(G.Props.PG.cyl, new THREE.MeshBasicMaterial({ color: 0xffa020, toneMapped: tm }))); G.PStatus.ghostWarm(gg); tmp.add(gg); } catch (e) { /* ignore */ } }
      // (and see-through copies of all else made above - the items and their arms, the melee weapons, the sights - one for each surface on
      // each kind of shape: a two-sided cloth, label or hood turned see-through is drawn in two passes, its back first, and the first drink
      // of the invisibility draught made that back's shader on the spot. The copies are pstatus.js's own, kept for its materials)
      if (G.PStatus && G.PStatus.ghostWarm && vmSet) { try { const gg = standIns(vmSet); G.PStatus.ghostWarm(gg); tmp.add(gg); } catch (e) { /* ignore */ } }
    } catch (e) { console.warn('warm viewmodel failed', e); }
    const held = (f) => { Wp.vmScene.add(tmp); try { Wp.vmScene.updateMatrixWorld(true); f(); } catch (e) { console.warn('warm viewmodel failed', e); } finally { Wp.vmScene.remove(tmp); } };
    return {
      ask: () => held(() => { tally(Wp.vmScene); CMP(r, Wp.vmScene, Wp.vmCam); uploadTextures(Wp.vmScene, r); }),
      draw: () => held(() => DRAW(Wp.vmScene, Wp.vmCam, true)),
    };
  }

  W.boot = function () {
    const r = G.renderer; if (!r) return;
    const t0 = now();
    let skyOff = null; try { if (G.game && G.game.skyWarm) skyOff = G.game.skyWarm(); } catch (e) { /* made with the first sky */ }
    try { W.world(); } catch (e) { /* ignore */ }
    if (skyOff) skyOff();
    viewmodelKit(r).then((k) => { if (k) { k.ask(); k.draw(); } }).catch(() => {});
    try { if (G.Icons && G.Icons.warm) G.Icons.warm(); } catch (e) { /* ignore */ }
    try { if (G.PStatus && G.PStatus.warm) G.PStatus.warm(); } catch (e) { /* ignore */ }
    try { if (G.StatusUI && G.StatusUI.warm) G.StatusUI.warm(); } catch (e) { /* ignore */ }
    if (W.log) console.log('[warm] boot', (now() - t0).toFixed(0) + 'ms');
  };

  // the inventory screen: build it once, off-screen and silent, so the first real opening has its styles / fonts / layout ready
  W.ui = function () {
    const UIV = G.InvUI; if (!UIV || !UIV.warm) return;
    try { UIV.warm(); } catch (e) { console.warn('warm ui failed', e); }
  };
})();

// the skill stones (one dropped, another player's faint one, its floor light, the sign over a skilled foe: skillstone.js) parked with
// each area's late kit: warmed only at boot, under the title's lights, the first stone of an area was made again where it fell
(function () {
  const W = G.Warm, lk = W && W.lateKit; if (!lk) return;
  W.lateKit = function () {
    const kit = lk.apply(this, arguments);
    try { const o = kit && G.SkillStone && G.SkillStone.kitObj ? G.SkillStone.kitObj() : null; if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit stone', e); }
    return kit;
  };
})();

// an area in the darkness of the depths (depth.js start_darkness, before the area's fade: game.js enterArea): the reflections are taken
// from the world and from the hands' scene (game.js setDarkness). What the hands hold - the gun, the hands, each item, throwable, melee
// weapon and sight - is then drawn without them, shaders made nowhere else: at the first frame some 1.6 s, at each kind of thing
// first held there some more. And at the clear the darkness lifts (depth.js liftDarkness): the world gets its reflections back, and
// each of the area's surfaces needed its shader as it is drawn with them. Both made here, behind the area's fade, only for such an area
(function () {
  const W = G.Warm, wa = W && W.worldAsync; if (!wa) return;
  const cmp = (r, sc, cam) => (G.Post && G.Post.withTarget ? G.Post.withTarget(() => r.compile(sc, cam)) : r.compile(sc, cam));
  W.worldAsync = function () {
    const GM = G.game, r = G.renderer, Wp = G.weapons, d = GM && GM._dark;
    if (d && GM._warming && r) {
      try {
        const vs = Wp && Wp.vmScene, set = W._vmSet;
        if (vs && Wp.vmCam && !vs.environment) {
          // (taken out again whatever happens: left there, every item there is would hang in the hands for the rest of the visit)
          if (set) vs.add(set);
          try {
            vs.updateMatrixWorld(true); cmp(r, vs, Wp.vmCam);
            if (G.Post && G.Post.drawWarm) G.Post.drawWarm(vs, Wp.vmCam, true);
          } finally { if (set) vs.remove(set); }
        }
      } catch (e) { if (W.log) console.warn('warm dark hands', e); }
      try {
        const sc = G.scene, cam = G.camera, was = sc && sc.environment;
        if (sc && cam && d.env && was !== d.env) {
          sc.environment = d.env;
          try { sc.updateMatrixWorld(true); if (G.fx && G.fx.withWarm) G.fx.withWarm(() => cmp(r, sc, cam)); else cmp(r, sc, cam); } finally { sc.environment = was; }
        }
      } catch (e) { if (W.log) console.warn('warm lifted world', e); }
    }
    return wa.apply(this, arguments);
  };
})();

// more of each area's late kit (game.js enterArea, under the area's own lights):
//  - the 秘伝の書 as it falls (tome.js kitObj): warmed only at boot, under the title's lights, the first to fall in an area of other
//    lights made its shaders again there
//  - what of the area lies hidden until it is wanted and casts a shadow then (the shrine's fence, rising round its trial): the shader
//    of its shadow is made as it is drawn, and the warm-up draws only what is shown - one shown stand-in for each such surface and shape
//  - a plain shape that casts a shadow: an area whose own shapes cast none had no shader for the shadow of a plain one (a guardian's
//    body made it at the start of the fight)
(function () {
  const W = G.Warm, lk = W && W.lateKit; if (!lk) return;
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  // (made again for each area - the shrine's fence is the area's own - and those of the area before let go: an instanced one holds a
  // buffer of its own on the GPU. The plain shape is kept, by the field's material)
  let prev = [];
  const boxes = new WeakMap();
  let kindsG = null;
  function kinds() {
    if (kindsG) return kindsG;
    kindsG = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1), tex = G.Tex && G.Tex.spr && G.Tex.spr.soft;
    const add = (side, map, cut) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side, map, alphaTest: cut, transparent: false })); m.castShadow = true; kindsG.add(m); };
    // (in this order: one shadow material serves every shape without a cut-out map, and three picks its shader again only when the
    // material changes - a cut-out turned on or off - not for another side or map. Each without a cut-out comes after one with, so
    // each kind gets its shader: in the order of the side, the map, then the cut, the plain ones never did)
    add(THREE.FrontSide, null, 0.5);
    for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) {
      add(side, null, 0); add(side, null, 0.5);
      if (tex) { add(side, tex, 0); add(side, tex, 0.5); add(side, null, 0.5); }
    }
    // (and of an instanced shape - a chain - and of one on bones - an arm of the flooded field's guardian: their shadows' shaders are
    // their own. A plain one between each two: three picks the shader again where the kind of shape changes, not where only the map does)
    const bg = geo.clone(), n = bg.attributes.position.count, sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1;
    bg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); bg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const inst = (m) => new THREE.InstancedMesh(geo, m, 1);
    const boned = (m) => { const b = new THREE.Bone(), o = new THREE.SkinnedMesh(bg, m); o.add(b); o.updateMatrixWorld(true); o.bind(new THREE.Skeleton([b])); return o; };
    for (const make of [inst, boned]) for (const map of tex ? [null, tex] : [null]) { const o = make(new THREE.MeshBasicMaterial({ map })); o.castShadow = true; kindsG.add(o); add(THREE.FrontSide, null, 0); }
    return kindsG;
  }
  function hiddenCasters(w) {
    for (const c of prev) c.dispose(); prev = [];
    const g = new THREE.Group(), seen = new Set(), dk = new Set(); g.name = 'warmCasters';
    // (the shadow of a plain shape drawn with what the scene draws only as instanced ones - a piece knocked off a prop: its shader is
    // the instanced one's but for the instancing. One plain shape for each kind of shadow they make: three's shadow takes the side, the
    // map, the alpha map, the cut-out and the displacement of what casts it)
    const dkey = (m) => (m.shadowSide != null ? 's' + m.shadowSide : 'm' + m.side) + (m.map ? '|m' + m.map.channel : '') + (m.alphaMap ? '|a' + m.alphaMap.channel : '') + (m.alphaTest > 0 ? '|t' : '') + (m.displacementMap ? '|d' : '');
    // (one for every kind, whether a plain shape of it is shown or not: a shown one is not always drawn into the shadow - another layer,
    // a material set not to be seen - and a kind made only by what comes later, a foe's gear or a piece knocked off, is still one the
    // area's instanced shapes have)
    const casts = (o) => o.castShadow && o.isMesh && !o.isSkinnedMesh && o.material && o.geometry && !o.geometry.morphAttributes.position;
    const each = (o) => {
      if (!casts(o)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || m.visible === false) continue;
        const k = dkey(m); if (dk.has(k)) continue; dk.add(k);
        const c = new THREE.Mesh(o.geometry, m); c.castShadow = true; g.add(c);
      }
    };
    const sc = G.scene || w.group;
    sc.traverse(each);
    if (w.group && w.group !== sc) w.group.traverse(each);
    // (and every kind of plain shadow whatever is in the area: a foe's body casts its shadow only once it stands in the world, and the
    // first of a kind no shape of the area had made its shader in the fight - once a session, in whichever area came first. The kind is
    // the side, a map, a cut-out: drawn by the plainest material with them, its own shader the smallest)
    g.add(kinds());
    if (w.group) w.group.traverse((o) => {
      if (!o.castShadow || !o.isMesh || o.isSkinnedMesh || !o.material || Array.isArray(o.material) || !o.geometry || shown(o)) return;
      const k = o.material.uuid + '|' + (o.isInstancedMesh ? 'i' + (o.instanceColor ? 'c' : '') : '') + Object.keys(o.geometry.attributes).sort().join();
      if (seen.has(k)) return; seen.add(k);
      let c;
      if (o.isInstancedMesh) { c = new THREE.InstancedMesh(o.geometry, o.material, 1); if (o.instanceColor) c.setColorAt(0, new THREE.Color(1, 1, 1)); prev.push(c); } else c = new THREE.Mesh(o.geometry, o.material);
      c.castShadow = true; g.add(c);
    });
    const PG = G.Props && G.Props.PG, m = w.mats && (w.mats.stone || w.mats.wall);
    if (PG && PG.box && m) { let b = boxes.get(m); if (!b) { b = new THREE.Mesh(PG.box, m); b.castShadow = true; boxes.set(m, b); } g.add(b); }
    return g;
  }
  // (a melee weapon of each model, as the shop's stand or the floor shows one: the stands above are one of each kind, and a blade of a
  // kind's other model - the thunder hammer's old copper - made its shader as the shop came up at the clear. Built once, parked again)
  let melees = null;
  function meleeAll() {
    if (melees) return melees;
    melees = new THREE.Group();
    const Wp = G.weapons, seen = new Set();
    if (Wp && Wp.meleeDisplayModel && G.MELEE) for (const d of G.MELEE) { if (!d || seen.has(d.model)) continue; seen.add(d.model); try { melees.add(Wp.meleeDisplayModel(d)); } catch (e) { /* made when first shown */ } }
    return melees;
  }
  // every class's body, dressed as a teammate's is (js/coop/body.js) and your own seen from outside: the clothes, the plate, the faces
  // and the mage's glowing eyes and orbs have materials of their own. Made once (and kept: up to 20 ms a class), drawn with each area's
  // shaders - not when a teammate first walks in or changes class (0.7 - 1 s held for the heavy's and the mage's)
  let bodies = null;
  const bodyAll = () => {
    if (bodies) return bodies;
    const A = G.avatar, CL = G.Classes; if (!A || !A.buildFigure || !A.dress || !CL || !CL.LIST) return null;
    bodies = new THREE.Group(); bodies.name = 'warmBodies';
    for (const c of CL.LIST) { try { const F = A.buildFigure(); A.dress(F.J, c.id); F.root.traverse((o) => { o.frustumCulled = false; }); bodies.add(F.root); } catch (e) { if (W.log) console.warn('warm body', c.id, e); } }
    // (and in armour: armorlook.js)
    try { if (G.ArmorLook && G.ArmorLook.warmBodies) bodies.add(G.ArmorLook.warmBodies()); } catch (e) { if (W.log) console.warn('warm armour', e); }
    return bodies;
  };
  W.lateKit = function () {
    const kit = lk.apply(this, arguments);
    if (!kit) return kit;
    try { const o = G.Tome && G.Tome.kitObj ? G.Tome.kitObj() : null; if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit tome', e); }
    try { const o = bodyAll(); if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit bodies', e); }
    try { const o = G.Rift && G.Rift.kitObj ? G.Rift.kitObj() : null; if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit rift', e); }
    try { const o = G.WallAim && G.WallAim.kitObj ? G.WallAim.kitObj() : null; if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit wall preview', e); }   // (石壁's preview: wallaim.js)
    try { const o = G.SkillCast && G.SkillCast.kitObj ? G.SkillCast.kitObj() : null; if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit skill cast', e); }   // (what a skill shows on the floor before it goes off: skillcast.js)
    try { kit.add(meleeAll()); } catch (e) { if (W.log) console.warn('warm kit melee', e); }
    try { const w = G.world; if (w) kit.add(hiddenCasters(w)); } catch (e) { if (W.log) console.warn('warm kit casters', e); }
    return kit;
  };
})();

// the late kit is in the area's scene only while its shaders are asked for (game.js enterArea: compile() is called, the kit taken out
// at once). The draw that makes what only a draw makes - every shadow's shader - comes once the drivers are done, and the kit was gone
// by then: the shadows of its casters (hiddenCasters above) were made only in an area with no new shader at all, the first plain shadow
// of a kind made in a fight instead (a foe's body, once a session in whichever field). Those casters put back for that one draw, where
// the kit stood, and returned to it (only they: the whole kit drawn there held the first area's fade some seconds longer)
(function () {
  const W = G.Warm, wa = W && W.worldAsync, P = G.Post, dw = P && P.drawWarm; if (!wa || !dw) return;
  let held = null;
  P.drawWarm = function (sc) {
    const k = held;
    if (!k || sc !== G.scene) return dw.apply(this, arguments);
    held = null;
    const c = k.children.find((o) => o.name === 'warmCasters');
    if (k.parent || !c) return dw.apply(this, arguments);
    const h = new THREE.Group(); h.position.copy(k.position); h.add(c); sc.add(h);
    try { return dw.apply(this, arguments); } finally { sc.remove(h); k.add(c); }
  };
  W.worldAsync = function () {
    const GM = G.game, sc = G.scene;
    const k = GM && GM._warming && sc ? sc.children.find((o) => o.name === 'warmKit') || null : null;
    held = k;
    const p = wa.apply(this, arguments);
    if (k) { const clear = () => { if (held === k) held = null; }; p.then(clear, clear); }
    return p;
  };
})();

// the Tab screen drawn once behind the first area's black of a page (invui.js ghost), while the drivers make the area's shaders: the
// black lifts when both are done
(function () {
  const W = G.Warm, wa = W && W.worldAsync; if (!wa) return;
  W.worldAsync = function () {
    const p = wa.apply(this, arguments), GM = G.game, IU = G.InvUI;
    if (!GM || !GM._warming || !GM.run || !IU || !IU.ghost || IU._ghost) return p;
    let g; try { g = IU.ghost(); } catch (e) { g = null; }
    return g ? Promise.all([p, g.catch(() => {})]).then(() => undefined) : p;
  };
})();

// the duel's screen drawn once behind the black of the first area of a page whose guardian duels (duel.js warm): the black lifts
// when it is done too
(function () {
  const W = G.Warm, wa = W && W.worldAsync; if (!wa) return;
  W.worldAsync = function () {
    const p = wa.apply(this, arguments), GM = G.game, D = G.Duel, ids = GM && (GM.bossIds || (GM.bossDef ? [GM.bossDef.id] : [])), did = D && D.has && (ids || []).find((id) => D.has(id)), bd = did && G.BOSS_BY_ID[did];
    if (!GM || !GM._warming || GM.stage !== 'boss' || !bd || !D || !D.warm) return p; // (a group: the first of it that duels)
    let g; try { g = D.warm(bd.name); } catch (e) { g = null; }
    return g ? Promise.all([p, g.catch(() => {})]).then(() => undefined) : p;
  };
})();

// what the hands' scene shows only now and then, made for the darkness of the depths too (the dark wrapper above draws W._vmSet there,
// without the reflections):
//  - the see-through hands and what they hold (the invisibility draught, 闇討ち: pstatus.js ghostMesh): the first drink in the dark,
//    and a throw while still unseen, made their shaders on the spot
//  - the things some moves hold in the hand (castanim.js warmProps: the shield of シールドラッシュ): its first cast in the dark made one
// A stand-in of each, caught as the warm-up at the start makes them and added to W._vmSet before the first dark area draws it
(function () {
  const W = G.Warm, wa = W && W.worldAsync, si = W && W.standIns; if (!wa || !si) return;
  let props = null, done = false;
  const CA = G.CastAnim;
  if (CA && CA.warm) {
    const cw = CA.warm;
    CA.warm = function () {
      const vs = G.weapons && G.weapons.vmScene; if (!vs || props) return cw.apply(this, arguments);
      const rm = vs.remove, own = Object.prototype.hasOwnProperty.call(vs, 'remove');
      vs.remove = function (o) { if (!props && o && o.isGroup && o.children.length) { try { props = si(o); } catch (e) { props = null; } } return rm.apply(this, arguments); };
      try { return cw.apply(this, arguments); } finally { if (own) vs.remove = rm; else delete vs.remove; }
    };
  }
  W.worldAsync = function () {
    const GM = G.game, set = W._vmSet;
    if (!done && set && GM && GM._dark && GM._warming) {
      done = true;
      try { if (props) set.add(props); } catch (e) { if (W.log) console.warn('warm dark props', e); }
      try { if (G.PStatus && G.PStatus.ghostWarm) { const gg = si(set); G.PStatus.ghostWarm(gg); set.add(gg); } } catch (e) { if (W.log) console.warn('warm dark ghost', e); }
    }
    return wa.apply(this, arguments);
  };
})();

// the mythic weapons' presentation (mythic_stage.js): its shaft of light, engraved ring and the coats laid over a body killed with one,
// parked with each area's late kit; and the motes in the hands' scene, drawn once with the warm-up at the start
(function () {
  const W = G.Warm, lk = W && W.lateKit, ba = W && W.bootAsync; if (!lk) return;
  W.lateKit = function () {
    const kit = lk.apply(this, arguments);
    try { const o = kit && G.MythicStage && G.MythicStage.kitObj ? G.MythicStage.kitObj() : null; if (o) kit.add(o); } catch (e) { if (W.log) console.warn('warm kit mythic', e); }
    return kit;
  };
  if (ba) W.bootAsync = async function () {
    const r = await ba.apply(this, arguments);
    try { if (G.MythicStage && G.MythicStage.warmVm) G.MythicStage.warmVm(G.renderer); } catch (e) { if (W.log) console.warn('warm vm mythic', e); }
    return r;
  };
})();

// the HUD of play, drawn once at 0.2 % over the loading screen (as ui.js warmChoice draws the choosing screens): its rings of the
// cooldowns, its gradients, shadows and glows are each painted by a program of the browser's own, made on the GPU the first time it is
// drawn - and the first frame in the hall (the HUD shown, the guide's card under the objective) stopped for 0.3 - 1 s making them.
// Filled as for play (the area's name, the weapon, the abilities' tiles mid-cooldown), shown for a few frames, then hidden again
(function () {
  const W = G.Warm, ba = W && W.bootAsync; if (!ba) return;
  const now = () => performance.now();
  async function warmHud() {
    const UI = G.ui, hud = UI && UI.el && UI.el.hud;
    if (!hud || !hud.classList.contains('hidden') || !document.body) return;
    const t0 = now(), frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    const keep = hud.style.cssText, made = [], prop = [];
    const tl = document.getElementById('hud-tl');
    try {
      hud.style.opacity = '0.002'; hud.style.zIndex = '2147483646';
      const call = (f) => { try { f(); } catch (e) { /* that part is drawn as it first comes */ } };
      call(() => UI.setArea('降下口', '—'));
      call(() => UI.buildAbilityRow());
      call(() => UI.refreshWeapon());
      call(() => UI.refreshItems());
      call(() => UI.update(0));
      // (each ring of a cooldown part-way round: a full or empty one is painted as a plain fill, not by the ring's own program)
      for (const el of hud.querySelectorAll('.ab .cd')) { el.style.setProperty('--p', '40%'); prop.push(el); }
      // (the ultimate's tile ready, glowing in and out; and the guards by the HP bar - a soul lantern ready, its glow a shadow that
      // grows and shrinks, each size of it blurred by a program of its own: hudextra.js)
      const ult = hud.querySelector('#ability-row .ab.ult'); let ultWas = null;
      if (ult) { ultWas = ult.className; ult.classList.add('ready'); }
      if (!document.getElementById('pguard')) { const hb = document.getElementById('hp-wrap'); if (hb && hb.parentNode) { const g = document.createElement('div'); g.id = 'pguard'; g.innerHTML = '<div class="pg revive ready"><span class="pg-tag">復活</span><span class="pg-ic">🪔</span><b class="pg-n">1</b><div class="pg-bar"><div style="width:100%"></div></div></div><div class="pg endure wait"><span class="pg-tag">耐える</span><span class="pg-ic">💢</span><i class="pg-cd">9</i><div class="pg-bar"><div style="width:40%"></div></div></div>'; hb.parentNode.insertBefore(g, hb); made.push(g); } }
      // (the guide's card and its mark: guide.js, the first thing shown in the hall on a new save - made here and taken away after)
      if (tl) { const c = document.createElement('div'); c.id = 'guide'; c.className = 'on pop'; c.innerHTML = '<div class="gd-h"><span>手引き</span><b>1 / 9</b></div><div class="gd-t">—</div><div class="gd-p ok">—</div><div class="gd-p">— <kbd>W</kbd></div><div class="gd-s">—</div><div class="gd-f"><span class="gd-k"><kbd>⌫</kbd> —<i style="--p:40%"></i></span></div>'; tl.appendChild(c); made.push(c); }
      // (the box of the keys over a throwable or a flare in the hand: grenhold.js, ultimates.js - its first showing, with the flare of
      // 支援砲撃 lit in the hand, stopped the frames for as long again)
      { const h = document.createElement('div'); h.id = 'gren-hint'; h.className = 'on'; h.innerHTML = '<b>🎆 —</b><span><kbd>—</kbd>—</span><span><kbd>Q</kbd>—</span>'; hud.appendChild(h); made.push(h); }
      { const m = document.createElement('div'); m.id = 'guide-mk'; m.className = 'on'; m.style.left = '50%'; m.style.top = '50%'; m.innerHTML = '<i></i><b>—</b>'; hud.appendChild(m); made.push(m); }
      // (an icon as a bitmap, as icons.js puts them in once made in idle time - at the start they are still drawings, and the bitmap's
      // shadow is made by programs of its own: one in each kind of place the HUD shows them)
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = 64;
        const g = cv.getContext('2d'); g.fillStyle = '#d8c090'; g.beginPath(); g.arc(32, 32, 22, 0, Math.PI * 2); g.fill();
        const src = cv.toDataURL('image/png'), im = new Image(); im.src = src; await im.decode();
        for (const host of [hud.querySelector('#ability-row .ab .ic'), hud.querySelector('#item-row .ab .ic'), hud.querySelector('#gren-hint b'), hud.querySelector('#guide .gd-t'), document.getElementById('hud-tl'), document.getElementById('hud-tr')]) {
          if (!host) continue;
          const i = document.createElement('i'); i.className = 'gx'; i.innerHTML = `<img src="${src}" alt="" draggable="false">`; host.appendChild(i); made.push(i);
        }
      } catch (e) { /* the first bitmap shown makes them */ }
      hud.classList.remove('hidden');
      // (and the hall's banner as it comes in, moving: drawn scaled and spaced out over its first half second, its shadow blurred by
      // other sizes than the still one ui.js warmChoice draws)
      call(() => UI.banner('降 下 口', '— 深淵へ降りる縦穴の縁 —'));
      // (drawn until the frames come quickly again - the GPU has made what it needed - at least through the banner's coming in, at
      // most 3 s)
      for (let i = 0, quick = 0, last = 0, tf = 0; i < 6 || quick < 3 || now() - tf < 900; i++) { await frame(); const t = now(); if (!tf) tf = t; quick = last && t - last < 30 ? quick + 1 : 0; last = t; if (i >= 5 && t - tf > 3000) break; }
      if (ult && ultWas !== null) ult.className = ultWas;
    } catch (e) { if (W.log) console.warn('warm hud', e); }
    hud.classList.add('hidden');
    try { const b = UI.el.banner; b.classList.remove('show'); b.innerHTML = ''; UI.bannerUntil = 0; } catch (e) { /* ignore */ }
    for (const el of made) el.remove();
    for (const el of prop) el.style.removeProperty('--p');
    hud.style.cssText = keep;
    W.hudMs = Math.round(now() - t0);
    if (W.log) console.log('[warm] hud drawn', W.hudMs + 'ms');
  }
  W.bootAsync = async function () {
    const r = await ba.apply(this, arguments);
    if (G.Load) await G.Load.step('ui', 0.4);
    // (the duel's screen beside it, made of the HUD's own parts: what both take is mostly the wait for the frames to come quickly again)
    const hud = warmHud().catch(() => {}), D = G.Duel;
    if (G.Load && G.Load.full() && D && D.warm) { try { await Promise.race([D.warm(''), new Promise((ok) => setTimeout(ok, 6000))]); } catch (e) { console.warn('warm duel', e); } }
    await hud;
    W.keep();
    return r;
  };
})();

// What a start leaves for later (pokobi, 2026-12-23: a start takes too long, let it be spread over the run's beginning and the areas): the
// other classes' clothes and the class screen's figures, the common foes' bodies melted, those of the fields' own foes, the armour, the
// carved props. Each a piece of work of its own, done once, gone through
//   W.later.during(going, say)  while the drivers still make the start's shaders: the time is waited out anyway
//   W.later.tick()              on the title and in the hall, now and then: one that a frame would show only on the title, or in the hall
//                               while a screen is open or you stand still
//   W.later.area(w, say)        behind an area's black, all that is left of what it may need: nothing of it is left for the play. null if
//                               there is nothing
// A piece asked for before its turn (the foes' page, the developer's panel) is made there and then, as any was before there was a start
(function () {
  const W = G.Warm; if (!W || !G.enemies) return;
  const LT = (W.later = {}), now = () => performance.now();
  // { k: what, ms: about how long it takes, of: the fields whose areas want it (none told: every area; an empty list: only one asked for
  // by name, LT.want), run }, what is likely wanted first before the rest
  let list = null, fresh = [], speed = 1; const wanted = new Set();
  function all() {
    if (list) return list;
    list = []; const E = G.enemies, seen = new Set(), A = G.avatar, CL = G.Classes;
    // (your own class first)
    const own = CL && CL.last ? CL.last() : '', cls = A && A.buildFigure && CL && CL.LIST ? CL.LIST.slice().sort((a, b) => (b.id === own) - (a.id === own)) : [];
    for (const c of cls) { list.push({ k: 'head ' + c.id, ms: 110, run: () => A.faceAhead(c.id) }); list.push({ k: 'clothes ' + c.id, ms: 110, run: () => A.dress(A.buildFigure().J, c.id) }); }
    const worn = G.ArmorLook && G.ArmorLook.pieces ? G.ArmorLook.pieces() : [];
    list.push(...worn.filter((j) => j.k.startsWith('armour ')));
    if (CL && CL.warmView) { for (const c of cls) list.push({ k: 'figure ' + c.id, ms: 50, of: [], run: () => CL.warmFigure(c) }); list.push({ k: 'class screen', ms: 40, of: [], run: () => { CL.warmView(); } }); }
    for (const d of G.ENEMIES || []) {
      // (a foe of its own kind is asked for by id: its samples join those every area's late kit parks, for the shaders only it has)
      // (its variants wear stuffs of the same kinds and the marks every common variant has: no shader more, so nothing more to make)
      if (d.base) continue;
      if (d.fieldFoe) { list.push({ k: 'foe ' + d.id, ms: 120, of: d.fields || null, run: () => sample(E.buildModel(d, { scale: 1 }).group) }); continue; }
      if (seen.has(d.plan)) continue; seen.add(d.plan);
      list.push({ k: 'body ' + d.plan, ms: 60, run: () => E.buildModel(d, { scale: 1 }) });
    }
    list.push(...worn.filter((j) => !j.k.startsWith('armour ')));
    // (carved statues, chests, shelves: a field's world makes those it is built with itself)
    const GP = G.GFX && G.GFX.propGeo;
    if (GP) for (const n of ['statue0', 'statue1', 'statue2', 'statue3', 'tuft', 'crate', 'shelf', 'book', 'rack', 'cage', 'wellhead', 'brazier', 'sconce', 'chandelier', 'fg_anvil', 'fg_hearth']) list.push({ k: 'prop ' + n, ms: /^(statue|fg_)/.test(n) ? 90 : 12, run: () => GP(n) });
    return list;
  }
  function sample(g) { if (!W._enemies) return; for (const o of W.standIns(g).children.slice()) { W._enemies.add(o); fresh.push(o); } }
  function run(j) {
    const i = list.indexOf(j); if (i < 0) return; list.splice(i, 1);
    const t = now(); try { j.run(); } catch (e) { console.warn('warm later: ' + j.k, e); }
    const ms = now() - t; LT.log.push([j.k, Math.round(ms), Math.round(t)]); if (j.ms >= 20) speed += (Math.max(0.2, Math.min(5, ms / j.ms)) - speed) * 0.3;
  }
  LT.log = []; // (what was made, how long each took and when: the tests)
  LT.left = () => all().map((j) => j.k);
  const breath = () => new Promise((ok) => setTimeout(ok, 0));
  const frame = () => new Promise((ok) => { let d = false; const f = () => { if (!d) { d = true; ok(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 80); });
  // the fields of a run's first segment, as the depth chosen draws them: theirs first (lobby.js makes their surfaces' shaders)
  LT.first = function () {
    const R = G.Run, D = R.def(), base = D.segs[0][0];
    try { return R.drawPool(base, D, 0).filter((f) => f === base || R.isField(f)); } catch (e) { return [base]; }
  };
  // (the foes of the fields further on after all the rest; a phone, short of memory, leaves them to those fields)
  const soonest = () => { const F = new Set(LT.first()), far = (j) => (j.of && j.of.length && !j.of.some((f) => F.has(f)) ? 1 : 0); return G.Load.phone() ? all().filter((j) => !far(j)) : all().slice().sort((a, b) => far(a) - far(b)); };
  LT.want = (k) => { wanted.add(k); };
  LT.now = (k) => { const j = all().find((x) => x.k === k); if (j) run(j); };

  LT.during = async function (going, say) {
    for (let j; going() && (j = soonest()[0]);) { run(j); if (say) say(); await breath(); }
  };

  LT.area = function (w, say) {
    if (G.player) LT.want('face ' + G.player.cls);
    const B = w && w.biome, must = all().filter((j) => !j.of || j.of.includes(B) || wanted.has(j.k)); if (!must.length) return null;
    must.sort((a, b) => (a.of ? 0 : 1) - (b.of ? 0 : 1)); // (its own foes first: on a machine so slow that it does not end, the rest waits for the next area)
    return (async () => {
      const t0 = now(); let last = 0;
      for (let i = 0; i < must.length; i++) {
        // (the black drawn first, and how far it is now and then)
        if (now() - last > 60) { await frame(); last = now(); }
        if (G.world !== w || now() - t0 > 9000) return;
        run(must[i]); if (say) say((i + 1) / must.length);
      }
    })();
  };

  // each frame drawn (game.js): only on the title and in the hall
  let next = 0, still = 0, was = [0, 0, 0, 0, 0], asking = false;
  LT.tick = function () {
    const GM = G.game, P = G.player, t = now(); if (t < next || (list && !list.length && !fresh.length) || !G.Load || !G.Load.done) return;
    const hall = !!(GM.run && GM.run.lobby); if (GM.run ? !hall : GM.state !== 'title') return;
    let free = !hall || GM.state !== 'playing';
    if (!free && P && P.pos) {
      // (nothing done for a while: not a step, a look round, a key or a button - the hall has a range to shoot at)
      const I = G.input, at = [P.pos.x, P.pos.y, P.pos.z, P.yaw, P.pitch];
      if (at.some((v, i) => Math.abs(v - was[i]) > 0.002) || I.mouse.some(Boolean) || Object.values(I.keys).some(Boolean)) still = t;
      was = at; free = t - still > 1500;
    }
    const most = !hall ? 100 : free ? 60 : 9, j = soonest().find((x) => x.ms * speed < most); // (a longer one waits for the black)
    if (j) { run(j); next = now() + Math.max(90, (now() - t) * (hall ? 3 : 2)); return; }
    next = t + 250;
    // (and their own shaders, asked for as the hall's fields' are: not drawn, the drivers at it on threads of their own)
    if (free && fresh.length && !asking && W._enemies) {
      asking = true; const g = new THREE.Group(); g.position.set(0, -800, 0); for (const o of fresh) g.add(o); G.scene.add(g);
      let p = null; try { p = W.worldAsync(4000, { noDraw: true, every: 60 }); } catch (e) { if (W.log) console.warn('warm later', e); } finally { G.scene.remove(g); for (const o of fresh) W._enemies.add(o); fresh = []; }
      Promise.resolve(p).catch(() => {}).then(() => { W.keep(); asking = false; });
    }
  };
  // (an area's kit has them all: nothing of them is left to ask for)
  const wk = W.kit; W.kit = function () { fresh = []; return wk.apply(this, arguments); };
})();

// the mercenaries (mercfigs.js): their shapes are cut behind the black of an area where one of them will be seen for the first time, and
// what they are drawn with comes with every area's late kit - one may be hired at any post
(function () {
  const W = G.Warm, MF = G.MercFigs, lk = W && W.lateKit, wa = W && W.worldAsync; if (!lk || !wa || !MF) return;
  W.lateKit = function () {
    const kit = lk.apply(this, arguments);
    try { if (kit) kit.add(MF.warmKit()); } catch (e) { if (W.log) console.warn('warm kit merc', e); }
    return kit;
  };
  W.worldAsync = function () {
    const p = wa.apply(this, arguments), GM = G.game;
    const more = !GM || !GM._warming ? [] : [MF.needed().length ? MF.warm() : null, G.KeepFigs && G.KeepFigs.needed().length ? G.KeepFigs.warm() : null].filter(Boolean); // (and the people of the rooms: keepfigs.js)
    return more.length ? Promise.all([p, ...more]).then((r) => r[0]) : p;
  };
})();
