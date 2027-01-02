'use strict';
// Orchestration: renderer, area flow (normal / shop / boss), objectives & waves, shop & chests, buff choices, main loop.
(function () {
  const GM = (G.game = { state: 'loading', time: 0, timeScale: 1, enemyTimeScale: 1, area: 1, seed: 0, run: null, objective: null, chronoT: 0, chronoSlow: 0.4, slows: [] });
  // a slowing of time laid on (skill, ultimate, item, relic): each lasts its own time, and the strongest of those running holds (one laid
  // on over another no longer takes its place). GM.chronoT / GM.chronoSlow follow them - the longest left, the strongest - for what reads them
  GM.slowTime = function (s, dur) {
    if (!(dur > 0)) return;
    const same = GM.slows.find((L) => L.s === s);
    if (same) same.t = Math.max(same.t, dur); else GM.slows.push({ s, t: dur });
    GM.chronoT = Math.max(...GM.slows.map((L) => L.t)); GM.chronoSlow = Math.max(...GM.slows.map((L) => L.s));
  };
  const U = G.U, I = G.input;
  const V = G.U.V;
  const LIGHT_K = 6;
  let renderer, scene, camera, hemi, amb, moon, P;
  let last = performance.now(), fpsAcc = 0, fpsN = 0;
  // how many of a thing that comes `rate` times a second come in a frame of dt (x = rate * dt): its whole part, plus one more with the
  // chance of the rest. Under one a frame it draws as `Math.random() < x` always did; over one (more than one a frame: a slow frame, a low
  // frame rate) the count is not cut down to one a frame.
  const spawnN = (x) => { const f = Math.floor(x); return f + (Math.random() < x - f ? 1 : 0); };

  // ---------------- boot ----------------
  async function boot() {
    const LD = G.Load;
    if (!window.THREE) { document.getElementById('ld-text').textContent = '⚠ Three.js を読み込めませんでした。インターネット接続を確認してください'; return; }
    G.initTmp();
    try { LD.back = !!localStorage.getItem(CTX_RESUME) || !!sessionStorage.getItem(CTX_RESUME) || !!sessionStorage.getItem(CTX_RESUME + '.lost') || LD.ways.some((f) => f()); } catch (e) { LD.back = false; } // (the page reloaded under a run, or for a lost picture: back into it soonest)
    await LD.step('tex', 0);
    const MC = window.G_MOBILE ? GM.MOBILE_CAP : null;
    try { GM.gfxSafe = Math.max(0, Math.min(2, +localStorage.getItem(CTX_SAFE) || 0)); } catch (e) { GM.gfxSafe = 0; }
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: MC ? 'default' : 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.autoClear = false;
    document.getElementById('canvas-wrap').appendChild(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', onCtxLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onCtxRestored, false);
    G.renderer = renderer;
    if (G.AutoQ) G.AutoQ.boot(renderer); // (a first visit: the graphics card's name read, autoq.js)
    // (the programs of the frame's passes (post.js) and of the surfaces baked on the GPU (gfx.js) asked for first: the drivers make them while
    // the pictures are drawn here)
    if (G.GFX && MC) G.GFX.maxPx = MC.tex;
    if (G.Post) { try { G.Post.init(renderer); G.Post.ask(); } catch (e) { G.Post.failed = true; } }
    if (G.GFX) { try { G.GFX.kick(renderer); } catch (e) { /* made as they are baked */ } }
    await G.Tex.init((k) => LD.at('tex', k));
    G.Props.init();
    await LD.step('gpu', 0);
    // the finer surfaces baked
    if (G.GFX) G.GFX.upgradeTextures(renderer, MC ? MC.tex : G.save.data.settings.quality === 'high' ? 1024 : 512);
    scene = G.scene = new THREE.Scene();
    // (before each draw three.js works out where every part of the scene is, the unseen as well: over half of them lie unseen in the pools
    // of effects. One of a pool - userData.pool, set by who keeps it - is passed by until it shows, and is worked out at that very draw)
    scene.updateMatrixWorld = function () {
      this.updateMatrix(); this.matrixWorld.copy(this.matrix); this.matrixWorldNeedsUpdate = false;
      for (const c of this.children) if (c.visible || !c.userData.pool) c.updateMatrixWorld(true);
    };
    camera = G.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 400);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    hemi = new THREE.HemisphereLight(0x8080a0, 0x302018, 0.55); scene.add(hemi);
    amb = new THREE.AmbientLight(0x504840, 0.35); scene.add(amb);
    moon = new THREE.DirectionalLight(0xa8b8d8, 1.0);
    moon.castShadow = true; moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.04;
    scene.add(moon, moon.target);
    G.LightPool.init(scene);
    G.envTex = G.Tex.makeEnv(renderer);
    scene.environment = G.envTex;
    scene.fog = new THREE.FogExp2(0x15110e, 0.02);
    GM.lights = { hemi, amb, moon };
    P = G.player = new G.Player();
    G.fx.init(scene, camera);
    G.vfx.init(scene); // (meshes and shaders: areas, waves, domes, pillars, slashes, spikes, fireballs)
    G.weapons.init(renderer); G.weapons.setEnv(G.envTex);
    G.avatar.init(scene);
    G.combat.init(); G.Elem.init(); G.enemies.init(); G.Areas.init(); G.Depth.init(); G.Rooms2.init(); G.MidSave.init(); Object.assign(G.Areas.TYPES, G.Rooms2.TYPES); G.abilities.init(); G.bosses.init(); G.ui.init(); G.bindBuffs(); G.Dev && G.Dev.init();
    GM.hookFpsCapSetting();
    I.el = renderer.domElement;
    renderer.domElement.addEventListener('click', () => { if (GM.state === 'playing' && !I.locked && !I.free) I.requestLock(); }); // (I.free: the pointer let out by a held Alt, freeptr.js - a click on nothing does nothing)
    G.on('lockchange', onLock);
    G.on('lockerror', () => { if (GM.debug) return; if (GM.state === 'paused' || GM.state === 'resuming' || GM.state === 'playing') { GM.state = 'paused'; G.ui.clickToResume(); } });
    window.addEventListener('resize', onResize); onResize();
    // browsers keep audio muted until the page has been clicked / a key pressed: start the sound with the very first of those, wherever it lands (title screen included)
    { const wake = () => { if (!LD.done) { LD.woken = wake; return; } G.sfx.init(); window.removeEventListener('pointerdown', wake, true); window.removeEventListener('keydown', wake, true); }; window.addEventListener('pointerdown', wake, true); window.addEventListener('keydown', wake, true); }
    document.addEventListener('visibilitychange', () => { if (document.hidden && GM.state === 'playing') pause(); if (document.hidden) G.sfx.suspend(); else G.sfx.resume(); });
    // back in view (another app, a locked screen, the page restored from the browser's back-forward cache): the next frame counts its
    // time from now, not from before it was hidden, and the frame cap starts again (dt is held to 0.05 s all the same)
    const backInView = () => { last = performance.now(); capGate.reset(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) backInView(); });
    window.addEventListener('pageshow', (e) => { if (!e.persisted) return; backInView(); if (GM.state === 'playing') pause(); G.sfx.resume(); });
    window.addEventListener('keydown', (e) => {
      // Tab and B open the same screen: gear, bag, weapons + attachments and the full status sheet side by side
      // (also right after closing it: the "click to resume" wait must not swallow the key)
      const invReady = () => !(G.player && G.player.duelLock) && GM.state === 'playing' || GM.state === 'resuming' || (GM.state === 'paused' && !!document.querySelector('#screens .clicklock'));
      // (a boon's cards put aside: the bag's second key brings them back)
      if (!e.repeat && G.BIND[GM.boonKey()].includes(e.code) && invReady() && !(G.InvUI && G.InvUI.isOpen()) && GM.boonBack()) { e.preventDefault(); return; }
      if ((G.BIND.status.includes(e.code) || G.BIND.inventory.includes(e.code)) && invReady()) { e.preventDefault(); if (!e.repeat && G.InvUI && !G.InvUI.isOpen()) { if (GM.state !== 'playing') { GM.state = 'playing'; G.ui.clearScreen(); } G.InvUI.open(null); } return; }
      if (e.code === 'Escape' && (GM.state === 'buff')) e.preventDefault();
      // Esc in play: the pause menu. With Esc held by the keyboard lock (fullscreen, input.js I.fullscreen) the browser no longer lets the
      // pointer go at the tap, so the game does it here; out of fullscreen the browser lets it go first and onLock pauses (state paused by then).
      // A screen over the play that keeps its own Esc (the bag, the chat's box) has had it already
      if (e.code === 'Escape' && !e.repeat && GM.state === 'playing' && I.locked && !(e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) && !(G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())) { e.preventDefault(); pause(); return; } // (return: the same Esc would press 再開 below)
      // Esc on a menu that can simply be left (a choice / shop / event panel, or the pause menu) goes back to the game
      // (a boon pick is a forced choice and stays as it is; the key-binding screen keeps Esc for cancelling a key capture)
      if (e.code === 'Escape' && !e.repeat && GM.state !== 'playing' && GM.state !== 'resuming' && GM.state !== 'buff' && !document.querySelector('#screens .kc-btn.wait')) {
        // every screen has one button that leaves it (cancel / back / end the deal / resume): Esc presses it
        const cancel = document.querySelector('#screens :is(#c-cancel, #pw-close, #alch-close, #cx-back, #h-back, #s-back, #rs-back, #rs-no, #kc-back, #df-back, #p-resume)') || document.querySelector('#dv-close');
        if (cancel) { e.preventDefault(); GM.escCloseT = performance.now(); cancel.click(); }
      }
      // I = pause menu toggle (Esc sometimes gets swallowed by the browser while the pointer is locked)
      // (not while a box is typed in; a slider or a tick box touched last does not hold the key back)
      if (e.code === 'KeyI' && !e.repeat && !I.typing(e.target)) {
        if (GM.state === 'playing') { e.preventDefault(); GM.state = 'paused'; I.exitLock(); G.ui.statusOverlay(false); G.ui.pause(); }
        else if (GM.state === 'paused') { e.preventDefault(); GM.resume(); }
      }
    });
    GM.applyQuality();
    GM.toTitle();
    await LD.step('gpu', 0.6);
    if (G.Post && G.Post.active) { G.Post.resize(); G.Post.warm(); }
    LD.soundAhead();
    if (G.Warm) { if (G.Warm.bootAsync) await G.Warm.bootAsync(); else G.Warm.boot(); } // title world + every enemy kind, viewmodel, previews: behind the loading screen, without blocking the page
    // (and all that a run would otherwise make on its way: preload.js)
    await LD.screens(); await LD.fields(); await LD.sound();
    if (G.Warm && G.Warm.keep) G.Warm.keep();
    // (the faces of the text, asked for at the start: ui.js. Waited for here a while, so that they do not arrive in the middle of play)
    if (G.ui.fontsReady) { LD.at('font', 0); await Promise.race([G.ui.fontsReady, new Promise((r) => setTimeout(r, 6000))]); }
    LD.end(); if (LD.woken) LD.woken(); // (touched while it loaded: the sound from here)
    setTimeout(() => document.getElementById('loading').classList.add('done'), 300);
    requestAnimationFrame(frame);
    ctxAfterBoot();
  }

  // ---------------- the GPU taken away (webglcontextlost) ----------------
  // A phone short of memory (or a GPU driver that resets) takes the page's WebGL context away, and the canvas shows nothing (white).
  // What the GPU made for the game goes with it - the baked surfaces and sprites (gfx.js), the sky's noise, the environment map, the
  // post pass's patterns - and all of it cannot be made again in place with any certainty. So the frames stop (nothing is updated or
  // drawn: no time passes in the run), the run is saved where it stands (midsave.js), a notice covers the screen, and the page is
  // reloaded: once the context is back (webglcontextrestored), or after CTX_WAIT ms without it. After the reload the run goes on by
  // itself from that save - the same area, where it stood (a guardian's area: before its gate, as a resumed save always does).
  // Two such reloads within CTX_SPAN ms start the next page one graphics step lower (and once at the lowest, with fewer pixels).
  const CTX_LOG = 'abyss_ctxloss', CTX_RESUME = 'abyss_ctxresume', CTX_SAFE = 'abyss_gfxsafe', CTX_WAIT = 5000, CTX_SPAN = 60000;
  GM.ctxLost = false;
  let ctxTimer = 0;
  // the notice over the screen (a plain element of its own: the screens of ui.js may be what is broken)
  GM.ctxNotice = function (text) {
    let el = document.getElementById('ctx-notice');
    if (!text) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'ctx-notice';
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:#0b0908;color:#d8cfc2;font:600 18px/1.6 system-ui,sans-serif;letter-spacing:.06em;text-align:center;padding:16px;pointer-events:auto';
      document.body.appendChild(el);
    }
    el.textContent = text;
  };
  function onCtxLost(e) {
    e.preventDefault(); // (without it the context is never given back)
    if (GM.ctxLost) return;
    GM.ctxLost = true; GM.ctxLostAt = performance.now();
    // (what draws outside the frame - the shader warm-ups that run in pieces after an area is made, a late bake - draws nothing now:
    // on a lost context Three's shader checks read null and throw, and the page is about to be reloaded anyway)
    for (const k of ['render', 'compile', 'compileAsync', 'initTexture', 'readRenderTargetPixels', 'copyFramebufferToTexture']) if (typeof renderer[k] === 'function') renderer[k] = k === 'compileAsync' ? () => Promise.resolve() : () => {};
    try { G.MidSave.tick(true); } catch (er) { /* (the save every 3 s stands) */ }
    try { G.sfx.suspend(); } catch (er) { /* no sound yet */ }
    GM.ctxNotice('描画を復旧しています…');
    clearTimeout(ctxTimer); ctxTimer = setTimeout(ctxReload, CTX_WAIT);
  }
  function onCtxRestored() { clearTimeout(ctxTimer); ctxTimer = setTimeout(ctxReload, 200); }
  GM.ctxReload = ctxReload;
  function ctxReload() {
    clearTimeout(ctxTimer);
    const now = Date.now();
    try {
      let log = JSON.parse(localStorage.getItem(CTX_LOG) || '[]').filter((t) => now - t < CTX_SPAN);
      log.push(now);
      if (log.length >= 2) {
        // twice within the minute: one step lower (high -> med -> low, then low with fewer pixels)
        const S = G.save.data.settings, steps = ['high', 'med', 'low'], i = steps.indexOf(S.quality);
        if (i >= 0 && i < steps.length - 1) S.quality = steps[i + 1];
        else localStorage.setItem(CTX_SAFE, String(Math.min(2, (+localStorage.getItem(CTX_SAFE) || 0) + 1)));
        G.save.write();
        sessionStorage.setItem(CTX_RESUME + '.lowered', '1');
        log = [];
      }
      localStorage.setItem(CTX_LOG, JSON.stringify(log));
    } catch (er) { /* storage unavailable: reloaded all the same */ }
    if (G.Load && !G.Load.done) G.Load.tooMuch();
    try { sessionStorage.setItem(CTX_RESUME + '.lost', '1'); } catch (er) { /* (then the minute counts the reload too) */ }
    // (ctxSkip: a run with others in it comes back by a way of its own)
    try { if (GM.ctxSkip && GM.ctxSkip()) { /* that way */ } else if (GM.run && GM.slot && GM.loadRun()) sessionStorage.setItem(CTX_RESUME, JSON.stringify({ slot: GM.slot, t: now })); else if (G.Lobby && G.Lobby.active) sessionStorage.setItem(CTX_RESUME, JSON.stringify({ lobby: 1, t: now })); } catch (er) { /* then the title */ }
    GM.ctxNotice('描画を復旧しています…（再読み込み中）');
    GM.debug = true; // (the "leave this page?" question, input.js, is for a player closing the tab, not for this)
    location.reload();
  }
  // after a reload of that kind: the run goes on by itself
  function ctxAfterBoot() {
    let r = null, lowered = false;
    try { r = JSON.parse(sessionStorage.getItem(CTX_RESUME) || 'null'); sessionStorage.removeItem(CTX_RESUME); lowered = sessionStorage.getItem(CTX_RESUME + '.lowered') === '1'; sessionStorage.removeItem(CTX_RESUME + '.lowered'); } catch (e) { r = null; }
    // The minute of CTX_SPAN is a minute of play: the reload and the boot (long on a slow phone, half a minute or more) are not in it.
    // The loss that brought this page is dated from now, the page being back; two losses a minute apart in play still count as twice.
    try {
      if (sessionStorage.getItem(CTX_RESUME + '.lost') === '1') {
        sessionStorage.removeItem(CTX_RESUME + '.lost');
        const log = JSON.parse(localStorage.getItem(CTX_LOG) || '[]');
        if (log.length) { log[log.length - 1] = Date.now(); localStorage.setItem(CTX_LOG, JSON.stringify(log)); }
      }
    } catch (e) { /* storage unavailable */ }
    // The player is told once they can see it. A toast lasts 3 s, and a resumed run is still being made behind the fade (and the shader
    // warm-up) for longer than that, then waits on the pause menu: told then, it was never seen. So it comes when play is under way
    // again (the area up, the pause menu left), or at the title when nothing was resumed.
    let armed = false;
    const note = () => {
      if (!lowered) return;
      const iv = setInterval(() => {
        const ld = document.getElementById('loading'); if (ld && !ld.classList.contains('done')) return;
        if (!((GM.state === 'title' && !GM.run) || (armed && GM.state === 'playing' && !GM.transitioning && !GM._warming))) return;
        clearInterval(iv); G.ui.toast('⚠ 画質を1段階下げた', 'warn');
      }, 250);
    };
    // (in the hall of descent when it went: back in it, on the pause menu)
    if (r && r.lobby && Date.now() - r.t < 5 * 60000 && G.Lobby) { setTimeout(() => { if (GM.state === 'title') { try { G.Lobby.enter({ paused: true, noAsk: true }); } catch (e) { /* the title then */ } } note(); armed = true; }, 400); return; }
    if (!r || !(Date.now() - r.t < 5 * 60000) || !GM.loadRun(r.slot)) { note(); return; }
    // (it waits on the pause menu: the player was not looking at the screen while it came back, and takes it up when ready)
    setTimeout(() => { if (GM.state !== 'title') return; try { GM.continueRun(r.slot); } catch (e) { /* the title then */ } note(); setTimeout(() => { if (GM.state === 'playing' && !GM.transitioning) pause(); armed = true; }, 1200); }, 400);
  }
  // graphics settings. High is the full look and is never touched; medium and low trade looks for speed in earnest:
  // render scale, shadows, number of live lights, particle amount, normal maps, draw distance (with the fog thickened to hide it)
  const QP = {
    low: { pr: 0.6, far: 110, fogK: 1.45, lights: 3, keep: 0.25, shadow: false, nm: false, post: false },
    med: { pr: 1.0, far: 220, fogK: 1.12, lights: 5, keep: 0.6, shadow: true, size: 1024, soft: false, nm: true, post: true, msaa: 2 },
    high: { pr: 1.5, far: 400, fogK: 1, lights: 8, keep: 1, shadow: true, size: 2048, soft: true, nm: true, post: true, msaa: 4 },
    // (post: the frame goes through post.js - contact shadow, glow, grade; msaa: its samples, the screen's own smoothing does not reach it)
  };
  GM.QP = QP;
  // Phones (window.G_MOBILE; a PC never reads this). What makes a phone fail is GPU memory: Android's Chrome takes the page's WebGL
  // context away (the screen goes white) or ends the tab when it runs short, and the longer the play the nearer it is. So on a phone,
  // whatever quality is chosen, these caps hold. Each says what it costs the look; set one to null to lift it.
  GM.MOBILE_CAP = {
    tex: 256,    // the baked surfaces (gfx.js bake: walls, floors, gear), px across; PC 512 / 1024 on high. Finer grain softer up close (the phone's few pixels hide most of it) - about 100 MB less
    pr: 1.0,     // the most render pixels per screen pixel (medium / high; low is 0.6 on every machine); PC high 1.5. Edges a little softer on high
    shadow: 1024, // the moon's shadow map, px across; PC high 2048. Shadow edges a little softer - 12 MB less
    msaa: 2,     // the post pass's smoothing samples (medium / high); PC high 4. Edges a little more stepped on high
  };
  // after the GPU was taken away twice in a minute (see ctxReload), fewer pixels again: one step, two steps
  const SAFE_PR = [1, 0.8, 0.65];
  // normal maps off on low (set aside so high / medium bring them back). What is written on the material's userData is only the
  // texture's id, never the texture: Material.clone() copies userData through JSON, so a texture kept there came out of a clone made
  // on low as a plain object (and its picture was drawn to a data URL on the way, on every clone). Put back as the normal map on
  // high, that object has no matrix and the renderer threw on every frame the clone was drawn. A clone finds the texture by the id.
  const NM_OFF = new Map();   // texture id -> the texture (held weakly: the material that set it aside keeps it alive, _nmKeep)
  const nmPut = (t) => { if (NM_OFF.size > 400) for (const [k, r] of NM_OFF) if (!r.deref()) NM_OFF.delete(k); NM_OFF.set(t.uuid, typeof WeakRef === 'function' ? new WeakRef(t) : { deref: () => t }); };
  const nmGet = (id) => { const r = typeof id === 'string' ? NM_OFF.get(id) : null; return (r && r.deref()) || null; };
  GM.qualityMaterials = function () {
    const q = QP[G.save.data.settings.quality] || QP.high;
    const pass = (root) => root && root.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m.isMeshStandardMaterial) continue;
        if (m.normalMap && !m.normalMap.isTexture) { m.normalMap = null; m.needsUpdate = true; }   // (never a thing the renderer cannot read)
        if (!q.nm && m.normalMap) { nmPut(m.normalMap); m._nmKeep = m.normalMap; m.userData._nm = m.normalMap.uuid; m.normalMap = null; m.needsUpdate = true; }
        else if (q.nm && !m.normalMap && m.userData._nm) { const t = m._nmKeep || nmGet(m.userData._nm); m._nmKeep = null; m.userData._nm = null; if (t && t.isTexture) { m.normalMap = t; m.needsUpdate = true; } }
      }
    });
    pass(scene); pass(G.weapons && G.weapons.vmScene);
  };
  // the brightness setting: a share of the screen's exposure (the same number reaches the post pass, post.js: exposure)
  GM.applyBright = function () { renderer.toneMappingExposure = 1.05 * (+G.save.data.settings.bright || 1); };
  GM.applyQuality = function () {
    const key = G.save.data.settings.quality, q = QP[key] || QP.high;
    GM.applyBright();
    const MC = window.G_MOBILE ? GM.MOBILE_CAP : null;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, (MC && MC.pr ? Math.min(q.pr, MC.pr) : q.pr) * SAFE_PR[GM.gfxSafe || 0]));
    renderer.shadowMap.enabled = q.shadow;
    renderer.shadowMap.type = q.soft === false ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    moon.castShadow = q.shadow;
    const sz = MC && MC.shadow ? Math.min(q.size || 1024, MC.shadow) : q.size || 1024;
    if (moon.shadow.mapSize.x !== sz) { moon.shadow.mapSize.set(sz, sz); if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; } }
    camera.far = q.far; camera.updateProjectionMatrix();
    if (GM._fogBase !== undefined) { scene.fog.density = GM._fogBase * q.fogK; G.fx.setFog(scene.fog.color.getStyle(), scene.fog.density); }
    G.LightPool.active = q.lights; G.LightPool.sync();
    G.fx.keep = q.keep;
    if (G.Post) { G.Post.active = !!q.post && !G.Post.failed; G.Post.msaa = MC && MC.msaa != null ? Math.min(q.msaa || 0, MC.msaa) : q.msaa || 0; if (!G.Post.active) renderer.setRenderTarget(null); }
    GM.qualityMaterials();
    scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => m.needsUpdate = true); } });
    onResize();
  };
  function onResize() {
    if (!renderer) return;
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    G.weapons.resize(camera.aspect);
  }

  // ---------------- world setup ----------------
  function setWorld(w) {
    if (G.Haul) G.Haul.settle(); // (what the fallen carried, still on its way, is put away before the world goes: haul.js)
    GM.dawn = null; GM.deathFrozen = false; liftHint = false; GM.search = null; if (G.InvUI) G.InvUI.close(); G.Inv.reset();
    if (G.abilities.leaveAuras) G.abilities.leaveAuras();
    if (G.world && G.world.lobby && G.Lobby && G.Lobby.left) G.Lobby.left(G.world); // (what the hall's code still knows of it, let go: it stayed in memory through the whole run)
    if (G.world) G.world.dispose(scene);
    G.GroundLook.leave();
    G.combat.clear(); G.enemies.clear(); G.bosses.clear(); G.fx.clear();
    G.LightPool.reset();
    G.world = w;
    document.body.classList.toggle('in-lobby', !!w.lobby); // (the hall of descent: no coins and no run clock on the HUD, lobby.js)
    w.finalize(scene, G.save.data.settings.quality);
    G.Strata.build(w);
    G.Graves.build(w);
    if (G.Gim) G.Gim.build(w); // (the field's own device: the chapel bell, the cracked pillars, ... gimmick.js)
    if (G.Water) G.Water.build(w); // (its water: ripples, splashes, the current, the sound of it: water.js)
    document.querySelectorAll('.exit-mark').forEach((e) => e.remove()); // the last area's gate markers
    const B0 = w.envOverride ? Object.assign({}, w.mats.biome, w.envOverride) : w.mats.biome;
    // the area's sky (skyvary.js): a mood of the field drawn from the run's seed, laid over its light and fog; what falls from it
    // also counts in the fight (weather.js). A guardian's hall always has the field's own sky.
    const sv = G.Sky && !w.indoor && GM.stage && GM.stage !== 'title' ? G.Sky.choose(w, GM.area, GM.stage) : null; w.sky = sv;
    const B = G.Sky ? G.Sky.env(B0, sv) : B0;
    GM._fogBase = B.fogD; const qk = (QP[G.save.data.settings.quality] || QP.high);
    scene.fog.color.set(B.fog); scene.fog.density = B.fogD * qk.fogK;
    scene.background = new THREE.Color(B.fog);
    G.fx.setFog(B.fog, B.fogD * qk.fogK);
    G.fx.setLit(Math.min(1, Math.max(0.38, 0.22 + (B.amb || 0.6) * 0.8)));   // (dust and smoke are seen by the light of the place)
    GM.qualityMaterials();
    hemi.color.set(B.hemiS); hemi.groundColor.set(B.hemiG); hemi.intensity = (0.75 + B.amb * 0.6) * (B.hemiI || 1);
    amb.color.set(B.hemiS); amb.intensity = B.amb * 1.3;
    moon.color.set(B.moon); moon.intensity = 1.1 * B.moonI;
    const cx = w.W / 2, cz = w.D / 2, R = Math.max(w.W * 0.62, w.D * 0.62, w.arrival ? w.arrival.zB - cz + 3 : 0); // (and the lift chamber behind the entrance gate, arrival.js)
    if (B.sunDir) moon.position.set(cx + B.sunDir[0] * 70, Math.max(25, B.sunDir[1] * 70), cz + B.sunDir[2] * 70);
    else moon.position.set(cx + 18, 60, cz + 26);
    moon.target.position.set(cx, 0, cz); moon.target.updateMatrixWorld();
    setSky(B);
    if (G.Sky) G.Sky.start(scene, sv);
    if (G.Weather) G.Weather.reset();
    const sc = moon.shadow.camera; sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 10; sc.far = 140; sc.updateProjectionMatrix();
    G.abilities.rebuildVisuals();
  }

  GM.setWorld = setWorld;

  // ---------------- the sky of the open-air fields (dungeons keep the fogged void) ----------------
  // One dome, drawn at infinity (the draw distance never cuts it) after everything solid, so that only the sky that shows is shaded.
  // Along each line of sight d it lays down, in this order:
  //  - the air: the field's three colours (zenith, middle, horizon) as scattered light lies - the horizon brighter and warmer toward a
  //    low sun or moon and cooler and duller on the far side, a haze and a tighter aureole round the body; a low sun's far side gets the
  //    earth's shadow, a dull band on the horizon under a band of rose
  //  - stars of many brightnesses (few bright, a great many faint), each its own hue, twinkling (more near the horizon), lost in the haze
  //    low down and under a bright sky or near the moon; a faint band of the galaxy across them
  //  - the moon (a disc with dark seas, lit highlands and a phase; the blood moon dark copper as in an eclipse) or the sun (a hot disc
  //    darkening to its limb, in its glare)
  //  - high streaks of cirrus, then the clouds: one layer seen from below (the line of sight meets a flat sheet, so they crowd toward the
  //    horizon), from a noise baked once into a texture and drifting with the wind; lit on the side of the body with a bright rim against
  //    it, dark under where thick, faded into the horizon's colour far off; under a rain deck, ragged scud running faster beneath it
  //  - a lightning flash lights the clouds from inside; the ground fog veils it all, more the lower one looks (a sky seen through a fog
  //    lying some metres deep over the field: in a thick mist, only a pale dome is left above); under the horizon, the fog's colour.
  // Low quality: the colours and the glow only (uDetail 0); medium: no cirrus and no galaxy (uDetail 1). The field's colours stay the
  // field's: what is added is drawn out of them.
  let skyDome = null, skyMesh = null, skyNoise = null, skyGen = 0;
  // the clouds' noise, baked once on the GPU (tiles both ways): r heaps of cloud (a soft noise with rounded billows), g the finer
  // billows that eat at their edges, b long fibres for cirrus (stretched where they are read), a ragged rolls for scud
  const SKY_BAKE = `precision highp float; varying vec2 vUv;
    float hs(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec2 gr(vec2 i, float P, float s){ float a = hs(mod(i, P) + s * 17.31) * 6.2831853; return vec2(cos(a), sin(a)); }
    float pn(vec2 x, float P, float s){ vec2 i = floor(x), f = fract(x), u = f * f * f * (f * (f * 6. - 15.) + 10.);
      return mix(mix(dot(gr(i, P, s), f), dot(gr(i + vec2(1., 0.), P, s), f - vec2(1., 0.)), u.x), mix(dot(gr(i + vec2(0., 1.), P, s), f - vec2(0., 1.)), dot(gr(i + 1., P, s), f - 1.), u.x), u.y); }
    float fb(vec2 uv, float P, float s, int n){ float a = 0., w = .5, t = 0.; for (int k = 0; k < 8; k++) { if (k >= n) break; a += w * pn(uv * P, P, s + float(k)); t += w; w *= .5; P *= 2.; } return a / t; }
    float wo(vec2 uv, float P, float s){ vec2 x = uv * P, i = floor(x), f = fract(x); float d = 9.;
      for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec2 o = vec2(float(z), float(y)), c = mod(i + o, P); d = min(d, length(o + .15 + .7 * vec2(hs(c + s), hs(c + s + 7.7)) - f)); } return d; }
    void main(){
      vec2 uv = vUv, wp = vec2(fb(uv, 3., 41., 4), fb(uv, 3., 43., 4));   // (the place bent by a slow noise: swirls, not round blobs)
      vec2 u2 = uv + wp * .09;
      float n = clamp(fb(u2, 4., 1., 7) * 1.25 + .5, 0., 1.);
      float wf = (1. - wo(u2, 6., 3.)) * .625 + (1. - wo(u2, 12., 5.)) * .25 + (1. - wo(u2, 24., 9.)) * .125;
      float r = clamp(((n - (wf - 1.)) / (2. - wf) - .23) / .74, 0., 1.);
      float g = clamp((1. - abs(fb(uv + wp * .05, 12., 51., 5)) * 2.4) * .35 + (1. - wo(uv + wp * .03, 16., 13.)) * .4 + (1. - wo(uv, 32., 17.)) * .25, 0., 1.);
      float b = clamp(1. - abs(fb(uv + wp * .14, 8., 23., 6)) * 1.8, 0., 1.); b *= b;
      float a = clamp(fb(uv, 6., 31., 6) * 1.3 + .5, 0., 1.);
      gl_FragColor = vec4(r, g, b, a);
    }`;
  function skyNoiseTex() {
    if (skyNoise) return skyNoise;
    const rt = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    rt.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const m = new THREE.ShaderMaterial({ name: 'sky-bake', vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: SKY_BAKE, depthTest: false, depthWrite: false });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q);
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(prev);
    m.dispose(); q.geometry.dispose();
    GM.skyNoiseRT = rt; // (development: the baked noise can be read back, docs/tools/sky_shots.js)
    return (skyNoise = rt.texture);
  }
  const SKY_VS = `varying vec3 vD;
    void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`;
  const SKY_FS = `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 sun; uniform vec3 fogc; uniform vec3 sunc;
    uniform float uT; uniform float uDetail; uniform float uPix; uniform float uStars; uniform float uHaze; uniform float uFogD;
    uniform vec4 uCl; uniform vec4 uCl2; uniform vec4 uBody; uniform vec4 uBody2; uniform vec4 uFlash; uniform vec4 uUnder;
    uniform sampler2D tN; varying vec3 vD;
    float lum(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
    vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    void main(){
      vec3 d = normalize(vD), s = normalize(sun);
      float h = d.y, hp = max(h, 0.), mu = dot(d, s), m0 = max(mu, 0.);
      vec2 dh = normalize(d.xz + vec2(1e-5, 0.)), sh = normalize(s.xz + vec2(1e-5, 0.));
      float az = dot(dh, sh), low = 1. - smoothstep(.05, .6, s.y), isSun = step(.5, uBody.x) * step(uBody.x, 1.5);
      vec3 hue = sunc / max(.001, max(sunc.r, max(sunc.g, sunc.b)));
      vec3 bc = vec3(0.); float bA = 0.;   // (the banks of cloud on the horizon: their colour and cover, laid on last)
      // (the angle round the horizon, 0..1, from whichever of two wraps is smooth here: the texture's level of detail does not jump
      // where the angle wraps round, which drew a thin upright line)
      float az1 = atan(d.z, d.x) / 6.2831853, az2 = fract(az1 + 1.), azS = fwidth(az1) <= fwidth(az2) ? az1 : az2;
      // ---- the air
      float wS = smoothstep(-.4, 1., az);
      vec3 Hs = hor * mix(vec3(1.), .55 + .6 * hue, .45 * low) * (1. + .3 * low);
      vec3 Ha = mix(hor, mid, .3) * (1. - .25 * low);
      vec3 H = mix(Ha, Hs, wS);
      vec3 col = mix(H, mid, 1. - exp(-hp * 6.));
      col = mix(col, top, smoothstep(.12, .95, hp));
      // (the colour is strongest in the low band toward the sun or moon; higher up and on the far side the sky is greyer, as it is)
      // (by day and at dusk the high sky goes to a grey blue: the field's violets and pinks stay low, toward the sun)
      float sat0 = mix(.5, .3, isSun);
      col = mix(vec3(lum(col)) * mix(vec3(1.), vec3(.93, .98, 1.1), isSun), col, sat0 + (1. - sat0) * exp(-hp * 6.) * (.3 + .7 * wS));
      // the earth's shadow on the far side of a low sun: a dull band on the horizon, a band of rose over it
      float bv = (1. - wS) * low * isSun;
      col = mix(col, mix(mid, top, .4) * .8, bv * .45 * (1. - smoothstep(.0, .07, hp)));
      col += hor * hue * bv * .22 * smoothstep(.03, .08, hp) * (1. - smoothstep(.1, .22, hp));
      // the glow of the air round the body, and the haze low down toward it
      vec3 glow = sunc * (pow(m0, 5.) * .04 + pow(m0, 32.) * (.09 - .04 * step(1.5, uBody.x)) + pow(m0, 350.) * .3) * uHaze * (1. - .5 * uBody2.y);
      glow += sunc * hor * exp(-hp * 8.) * pow(max(az, 0.), 3.) * low * .45;
      glow += isSun * sunc * hue * (pow(m0, 40.) * .42 + pow(m0, 9.) * .08) * (.35 + .9 * low) * uHaze;   // (a sun's glare through the haze, wider and warmer the lower it is)
      col += glow;
      if (uDetail < .5) {
        col += sunc * pow(m0, 1800.) * 1.5;   // (low quality: no clouds, no stars, a small disc - and no tone mapping to soften a big one)
      } else {
        vec3 base = col;
        // ---- stars (on the faces of a cube round the eye: a cell, maybe a star in it, at a place and of a brightness of its own)
        if (uStars > 0.) {
          vec3 a = abs(d); vec2 fu; float fc, am;
          if (a.x >= a.y && a.x >= a.z) { fu = d.yz / a.x; fc = d.x > 0. ? 1. : 2.; am = a.x; }
          else if (a.y >= a.z) { fu = d.xz / a.y; fc = d.y > 0. ? 3. : 4.; am = a.y; }
          else { fu = d.xy / a.z; fc = d.z > 0. ? 5. : 6.; am = a.z; }
          vec3 mwn = normalize(vec3(.42, .38, .82));
          float mb = dot(d, mwn), band = exp(-mb * mb / .022);
          vec2 g = fu * 130., ci = floor(g), f = g - ci;
          vec3 r = h3(vec3(ci, fc * 31.7)), r2 = h3(vec3(ci + 71.3, fc * 7.1));
          float pres = step(r.x, .028 * (1. + 2.2 * band));
          float I = .018 * pow(max(r.y, .0015), -.84);
          float pw = uPix * 130. / (am * am);
          float sg = max(pw * .6, .006) * (1. + .1 * log(1. + I * 4.));
          vec2 q = (f - .2 - .6 * r2.xy) / sg;
          float st = exp(-dot(q, q)) * pres * I;
          st *= 1. + (.2 + .45 * (1. - smoothstep(.12, .55, hp))) * sin(uT * (2.6 + 5. * r2.z) + r.z * 40.) * sin(uT * (1.1 + 2. * r.z) + r2.x * 30.);
          vec3 sc = mix(mix(vec3(.74, .84, 1.12), vec3(1.), smoothstep(.0, .45, r.z)), vec3(1.12, .93, .74), smoothstep(.72, 1., r.z));
          // the galaxy's band: a faint glow, torn by dark lanes
          vec3 mw = vec3(0.);
          if (uDetail > 1.5) {   // (medium quality: no galaxy)
            vec2 mq = vec2(atan(dot(d, normalize(cross(mwn, vec3(0., 1., 0.)))), dot(d, normalize(cross(mwn, cross(mwn, vec3(0., 1., 0.)))))) * 1.3, mb * 4.);
            float mt = texture2D(tN, mq * .35).r, ml = texture2D(tN, mq * .9 + .5).a;
            mw = vec3(1., .96, .9) * band * (.4 + .9 * mt) * (1. - .7 * smoothstep(.5, .7, ml) * smoothstep(.25, .0, abs(mb))) * .0035;
          }
          float sky = lum(base), ext = smoothstep(.0, .3, h);
          col += (sc * max(st - sky * 4., 0.) + mw * max(0., 1. - sky * 60.)) * ext * uStars;
        }
        // ---- the sun or the moon
        vec3 up = abs(s.y) > .99 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), bR = normalize(cross(s, up)), bU = cross(bR, s);
        vec2 bq = vec2(dot(d, bR), dot(d, bU)) / uBody.y;
        float br = length(bq), aa = uPix / uBody.y * 1.3, disc = (1. - smoothstep(1. - aa, 1. + aa, br)) * step(0., mu);
        if (uBody.x > .5 && uBody.x < 1.5) {
          float ld = sqrt(max(0., 1. - br * br));
          float ex = smoothstep(.02, .5, s.y);   // (low down, through more air: dimmer, redder - a disc one can look at)
          col += sunc * mix(vec3(1., .55, .28), vec3(1.), ex) * (uBody.w * mix(.5, 1., ex) * disc * (.45 + .55 * ld) + pow(m0, 600.) * 2.2 + pow(m0, 90.) * .35 * uHaze);
        } else if (uBody.x > 1.5) {
          vec3 n = vec3(bq, sqrt(max(0., 1. - dot(bq, bq))));
          float ph = uBody.z, nl = dot(n, vec3(sin(ph) * .8, -sin(ph) * .6, cos(ph)));
          float lit = smoothstep(-.04, .1, nl) * (.82 + .18 * nl);
          float mar = texture2D(tN, bq * .16 + vec2(.37, .61)).a, cr = texture2D(tN, bq * .7 + vec2(.13, .29)).g;
          float alb = 1. - .42 * smoothstep(.5, .62, mar) - .16 * (cr - .5);
          lit *= mix(1., .55 + .45 * smoothstep(-.9, .9, dot(bq, vec2(.7, .7))), uBody2.y);
          vec3 mc = mix(vec3(lum(sunc)) * vec3(1.03, .99, .92), sunc, uBody2.x);
          col += mc * uBody.w * disc * alb * (lit + .02);
        }
        // ---- the clouds' shade and light: the shade lit by the sky overhead, greyer and cooler than the sky's own colours, against
        // the warm of the sun on them; the light as bright beside the sky as sun- or moonlit cloud is (the moon's is the night's whole light)
        vec3 amb = mix(mix(mid, top, .4), H, .25) * .85; amb = mix(vec3(lum(amb)), amb, .55) * mix(vec3(1.), top / max(.0001, lum(top)), .12);
        float skyL = lum(top) * .3 + lum(mid) * .5 + lum(H) * .2;
        vec3 litC = sunc * mix(vec3(1.), hue, low * isSun) * skyL * (isSun > .5 ? 2.4 : 3.2) * (.6 + .4 * m0);
        litC *= mix(vec3(1.), H / max(.0001, max(H.r, max(H.g, H.b))), .3);   // (the light that reaches them has come through the same air)
        vec2 wv = uCl2.xy * (uT * uCl2.z);
        // ---- far cumulus standing on the horizon beyond the hills, as such clouds look from tens of kilometres: hazed and pale, hardly
        // brighter or darker than the sky behind them; only the lit edges of their heads read, their bases are lost in the haze. A
        // section of cloud standing upright: a noise read round the horizon (azimuth) and up it (elevation) at one scale, cloud where it
        // passes a threshold that rises with height, so the outline is the noise's own (no line, no arc). Where banks stand and how high
        // they reach comes from a much slower noise round the horizon. Over the false sky's sea of cloud they rise out of it.
        if (uBody2.z > .001 && h > -.07 && h < .16) {
          // (their foot: some two degrees under the horizon, behind the far hills - from a tower or a bridge too there is no line
          // where they stand - or down in the sea of cloud)
          float base = uBody2.w > .5 ? -.05 : -.035;
          // (on some third to a half of the horizon: read from a blurred level of the noise, so that a bank tapers away over many
          // degrees - read sharp, it ended in an upright edge)
          float pres = smoothstep(.38, .62, texture2D(tN, dh * .4 + vec2(.13, .71), 3.).a);
          float Hm = (uBody2.w > .5 ? .03 : .05) + .08 * pow(texture2D(tN, dh * .8 + vec2(.52, .27), 2.).r, 1.5);   // (two to six degrees over the horizon, now and then eight)
          float e = h - base;
          if (pres > .01 && e < Hm * 1.2) {
            // (24 times round, the finer octaves 3 and 6 times that: whole numbers, so the noise meets itself where the angle wraps round)
            vec2 q = vec2(azS * 24., e * 3.82) + wv * .004;   // (the same scale up as across)
            float n = texture2D(tN, q).r * .62 + texture2D(tN, q * 3. + .31).g * .26 + texture2D(tN, q * 6. + .57).g * .12;
            float nu = texture2D(tN, q + vec2(0., .02)).r * .62 + texture2D(tN, q * 3. + .31 + vec2(0., .06)).g * .26 + texture2D(tN, q * 6. + .57).g * .12;
            // (solid low down, more and more broken toward the tops; toward the ends of a bank the cloud thins out by the noise, not
            // along a line: no slopes like a hill's)
            float k = clamp(e / (Hm * (.15 + .85 * pres)), 0., 1.2), thr = .1 + .66 * pow(k, 2.5) + (1. - pres) * .25;
            float den = smoothstep(thr, thr + .1, n);
            // light: the tops (where the cloud thins upward) and the side toward the sun or moon brighter, lower down greyer
            float lit = clamp((n - nu) * 9. + .35, 0., 1.) * (.55 + .45 * pow(max(az, 0.) * .5 + .5, 2.)) * smoothstep(.0, .7, k);
            vec3 cl = mix(vec3(lum(amb)) * .9, amb, .5) + litC * (.15 + .45 * lit);   // (far off: hardly brighter than the sky behind)
            vec3 air = mix(fogc, H + glow, smoothstep(-.01, .03, h));
            bc = mix(cl, air, .84 - .08 * k);   // (most of the way into the colour of the air)
            bA = den * smoothstep(.0, .6, k) * smoothstep(.01, .3, pres) * uBody2.z;   // (the foot lost in the haze altogether, slowly)
          }
        }
        // ---- clouds
        float ca = 0., cs = 0.;
        if (uCl.x > .001) {
          float hh = hp + .045;
          vec2 cp = d.xz / hh, uv = cp * uCl2.w + wv;
          float far = 1. - exp(-.07 / hh);
          // the sky's broad reaches: some clearer, some more clouded
          vec4 nl = texture2D(tN, uv * .23 + wv * .3 + .61);
          float cov = clamp(uCl.x + (nl.a - .5) * .7 * (1. - uCl.x * uCl.x), 0., 1.);
          // a heavy deck ends somewhere: low toward a low sun, its edge, and the light coming in under it - and nowhere else
          float gap = .9 * low * isSun * pow(max(az, 0.), 2.) * (1. - smoothstep(.03, .32, hp)) * smoothstep(.6, .9, uCl.x);
          cov = clamp(cov - gap, 0., 1.);
          // high cirrus: fibres drawn out along the wind, in patches, catching the light
          if (uCl.z > .001 && uDetail > 1.5) {   // (medium quality: no cirrus)
            vec2 cq = cp * .4, rq = vec2(dot(cq, uCl2.xy), dot(cq, vec2(-uCl2.y, uCl2.x)));
            vec2 cw = texture2D(tN, vec2(rq.x * .035, rq.y * .12) + wv * .3 + .17).ga - .5;   // (a slow bend along the streaks, here and there a hook)
            rq.y += cw.x * .18 + cw.y * abs(cw.y) * .5;
            // (a smooth noise drawn out a dozen times along the wind: fine streaks side by side, long and short - not the closed
            // loops a ridged noise makes)
            float fi = texture2D(tN, vec2(rq.x * .16, rq.y * 2.) + wv * .9 + .41).a;
            // (along each fibre: where it breaks off, thickens and thins; across: finer threads fraying off it)
            // (each fibre its own: where it breaks, how thick and how dense, read at its own place across the streaks)
            float brk = texture2D(tN, vec2(rq.x * 2.6, rq.y * 7.) + .23).r, fr = texture2D(tN, vec2(rq.x * 1.1, rq.y * 11.) + .67).g;
            float wdt = .8 - .22 * brk;
            float cia = smoothstep(wdt - .08, wdt + .05, fi + (fr - .5) * .1) * smoothstep(.2, .55, brk) * (.3 + .7 * fr * fr)
              * (.35 + .65 * smoothstep(-.2, .3, cw.y)) * smoothstep(.5, .8, nl.r) * uCl.z * smoothstep(.0, .14, h) * (1. - far * .85);
            col = mix(col, amb + litC * (.55 + 1.5 * pow(m0, 6.)), cia * .5);
          }
          float gd = texture2D(tN, uv * 3.3 + wv * .45 + .37).g;
          float t0 = .72 - .84 * pow(cov, 1.4), sf = .05 + .22 * uCl.y;   // (from a few heaps to a deck closed from horizon to horizon)
          t0 = mix(t0, -.7, smoothstep(.85, .97, uCl.x) * (1. - smoothstep(.0, .25, gap)));   // (a closed deck: no stray hole in it)
          vec2 uw = uv + (nl.gb - .5) * .05;   // (the heaps bent a little by the broad noise: no two alike)
          float xr = texture2D(tN, uw).r, x = xr - (1. - gd) * .45 * (1. - xr);   // (the fine billows eat at the thin edges, hardly at the cores)
          // how deep into the cloud this is (its edge thin and bright against the light, its core and base in its own shade), and how
          // much cloud lies between here and the body (a step toward it in the layer)
          float den = smoothstep(t0, t0 + sf, x), thick = smoothstep(t0, t0 + .28, x);
          float xr2 = texture2D(tN, uw + sh * .028).r, x2 = xr2 - (1. - gd) * .45 * (1. - xr2);
          float sunL = exp(-smoothstep(t0, t0 + .28, x2) * (1.3 + 2.4 * uCl.y));
          float sil = pow(m0, 5.) * den * (1. - thick) * 2.2;
          float oc = smoothstep(.6, 1., cov);   // (a closed deck: lit from below by the light of the land and the air, never black)
          vec3 cb = max(amb, fogc * mix(1.6, .8, smoothstep(.02, .15, lum(fogc))) * oc);
          vec3 cc = cb * (.85 - (.35 + .35 * uCl.y) * thick * (1. - .5 * oc)) + litC * (sunL * (.5 + .45 * (1. - uCl.y)) + sil);
          // a closed deck is not one grey: its underside sags and rolls, darker where it hangs lowest; round the hidden body it glows through
          cc *= mix(1., .35 + 1.3 * (1. - smoothstep(.15, .9, x)), max(uCl.y, .5) * oc);
          cc += litC * pow(m0, 14.) * .7 * thick * uCl.y;
          cc = mix(cc, vec3(lum(cc)), .3 * uBody2.x);   // (under a blood-red moon the clouds stay greyer than the sky's own red)
          cc += uUnder.rgb * uUnder.a * thick * exp(-hp * 4.);
          cc = mix(cc, H + glow, far * .8);
          ca = den * smoothstep(-.005, .05, h) * (1. - far * .5 * (1. - oc));
          cs = thick * (.75 + .25 * gd) * (.25 + .75 * smoothstep(.25, .95, xr) * smoothstep(.2, .8, nl.r));   // (what a flash inside lights up: the bulk of the cloud, in great uneven masses)
          // (the cloud layer passes in front of the banks; low down it is so drawn out toward the horizon that it would cut them in
          // upright strips: there, only as much as it shows itself)
          col = mix(col, cc, ca); bA *= 1. - ca * (1. - far);
          // scud under a rain deck: ragged rolls, lower and faster, darker
          if (uCl.w > .001) {
            float sd = texture2D(tN, d.xz / (hp + .03) * uCl2.w * 1.7 + wv * 2.6).a;
            float sa = smoothstep(.5, .8, sd) * uCl.w * smoothstep(.0, .05, h) * (1. - far * .5);
            col = mix(col, col * .78 + amb * .04, sa * .7); ca = max(ca, sa); cs = mix(cs, cs * .85, sa);   // (in a flash: lit as the deck behind it)
          }
        }
        // ---- a lightning flash: the clouds lit from inside round where it is, the whole sky a little
        if (uFlash.w > 0.) col += vec3(.75, .82, 1.) * uFlash.w * (exp(-(1. - dot(d, normalize(uFlash.xyz))) * 6.) * (.05 + ca * (.06 + .75 * cs)) + .02 * ca) * smoothstep(-.02, .1, h);
      }
      // ---- the ground fog seen through (a layer some metres deep: the longer the way through it, the more it veils), and under the horizon
      float fl = 7. / max(h, .02), tr = exp(-uFogD * uFogD * fl * fl), fv = tr * smoothstep(-.01, .03, h);
      col = mix(fogc, col, fv);
      if (bA > 0.) col = mix(col, mix(fogc, bc, max(fv, .8)), bA);
      col += vec3(.75, .82, 1.) * uFlash.w * .05 * (1. - fv) * step(.5, uDetail);   // (a flash lights the low murk too)
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`;
  // the field's clouds (from its sky mood): cover, darkness of the deck, cirrus, scud, wind speed (1: some 0.006 layer heights a second),
  // the scale of the heaps and the banks on the horizon; under: a glow from below (fires on the ground)
  const SKY_CL = [0.3, 0.3, 0.3, 0, 1, 1, 0];   // (the seventh: how much of the horizon has banks of cloud standing on it)
  function skyBody(B) {
    if (B.outdoor === 'void') return 0; // (the last guardian's void: the eclipse is a thing of its own, levelgen.js)
    return (B.body || ((B.night || B.stars) ? 'moon' : 'sun')) === 'moon' ? 2 : 1;
  }
  // The dome and its material are made once and kept; each area only sets their values. (A material thrown away takes its shader
  // with it, and the next open-air area had to compile that again, all at once, in the middle of the change of area.)
  function skyMake() {
    if (skyMesh) return skyMesh;
    const C = () => new THREE.Color(), V4 = (x, y, z, w) => new THREE.Vector4(x || 0, y || 0, z || 0, w || 0);
    const mat = new THREE.ShaderMaterial({
      name: 'sky', side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      uniforms: {
        top: { value: C() }, mid: { value: C() }, hor: { value: C() }, sun: { value: new THREE.Vector3(0, 1, 0) }, fogc: { value: C() }, sunc: { value: new THREE.Vector3(1, 0.85, 0.6) },
        tN: { value: skyNoiseTex() }, uT: { value: 0 }, uDetail: { value: 2 }, uPix: { value: 0.0015 }, uStars: { value: 0 }, uHaze: { value: 1 }, uFogD: { value: 0 },
        uCl: { value: V4() }, uCl2: { value: V4(1) }, uBody: { value: V4(1, 0.013, 0, 40) }, uBody2: { value: V4() }, uFlash: { value: V4(0, 1) }, uUnder: { value: V4() },
      },
      vertexShader: SKY_VS, fragmentShader: SKY_FS, extensions: { derivatives: true },
    });
    skyMesh = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), mat);
    skyMesh.renderOrder = 50; skyMesh.frustumCulled = false;   // (after the solid world: only the sky that shows is shaded)
    return skyMesh;
  }
  function setSky(B) {
    if (skyDome) { scene.remove(skyDome); skyDome = null; }
    skyGen++;
    if (!B.outdoor && !(B.sky && B.sunDir)) return; // (the great shaft is roofless: its night sky shows through the opening)
    const m = skyMake(), u = m.material.uniforms;
    const cl = Object.assign([], SKY_CL, B.cl || []), body = skyBody(B), key = B.name || '';
    // the wind's way and the moon's phase: fixed for the field (from its name: no dice of the area are thrown here)
    const hk = (U.hashStr ? U.hashStr('sky:' + key) : 7) >>> 0, wa = (hk % 6283) / 1000, sunc = u.sunc.value.set(...(B.sunCol || [1.0, 0.85, 0.6]));
    const tint = body === 2 && Math.max(sunc.x, sunc.y, sunc.z) / Math.max(0.001, Math.min(sunc.x, sunc.y, sunc.z)) > 2.5 ? 0.9 : 0.25;  // (a blood-red moon keeps its colour; a pale one is near white)
    const phase = B.phase ?? (tint > 0.5 ? 0 : 0.25 + ((hk >>> 8) % 1000) / 1000 * 1.1);
    u.top.value.set(B.sky[0]); u.mid.value.set(B.sky[1]); u.hor.value.set(B.sky[2]); u.fogc.value.set(B.fog); u.sun.value.set(...B.sunDir).normalize();
    u.uT.value = GM.time % 3600; u.uStars.value = B.stars ? 1 : 0; u.uHaze.value = B.haze || 1; u.uFogD.value = scene.fog.density;
    u.uCl.value.set(cl[0], cl[1], cl[2], cl[3]); u.uCl2.value.set(Math.cos(wa), Math.sin(wa), cl[4] * 0.006 * cl[5] * 0.12, cl[5] * 0.12);
    u.uBody.value.set(body, body === 2 ? 0.023 : 0.013, phase, body === 2 ? (tint > 0.5 ? 0.4 : 1.9) : 40); u.uBody2.value.set(tint, tint > 0.5 ? 1 : 0, cl[6], 0);
    u.uFlash.value.set(0, 1, 0, 0);
    if (B.under) { const ug = new THREE.Color(B.under[0]); u.uUnder.value.set(ug.r, ug.g, ug.b, B.under[1]); } else u.uUnder.value.set(0, 0, 0, 0);
    u.uBody2.value.w = B.outdoor === 'sky' ? 1 : 0;   // (an island in the air: under the horizon is more sky, a sea of cloud)
    m.visible = true; skyDome = m; scene.add(m);
    scene.background = new THREE.Color(B.sky[2]);
    skyTick();
  }
  // behind the loading screen (warmup.js): the dome's shader and the clouds' noise made now, not with the first open-air area. The dome
  // is put in the scene for the shaders to be compiled with it; what is returned takes it out again (if the area has no sky)
  GM.skyWarm = function () { const m = skyMake(); if (m.parent) return null; scene.add(m); return () => { if (m !== skyDome && m.parent) m.parent.remove(m); }; };
  // every frame: the sky's clock, the size of a pixel (the stars stay points when the view zooms), quality, lightning, the fog's thickness
  const skyPx = new THREE.Vector2();
  function skyTick() {
    if (!skyDome) return;
    const u = skyDome.material.uniforms, q = G.save.data.settings.quality, S = G.Sky;
    u.uT.value = GM.time % 3600;
    u.uDetail.value = q === 'low' ? 0 : q === 'med' ? 1 : 2;
    renderer.getDrawingBufferSize(skyPx);
    u.uPix.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, skyPx.y);
    u.uFogD.value = scene.fog.density;
    const fa = S && S.flashA ? S.flashA : 0; u.uFlash.value.w = fa;
    if (fa > 0 && S.flashDir) u.uFlash.value.set(S.flashDir[0], S.flashDir[1], S.flashDir[2], fa);
  }
  GM.skyTick = skyTick;

  // ---------------- stage mood: special areas tint the whole scene ----------------
  const MOODS = {
    cursed: { c: '#7a1aa0', k: 0.5, fog: 1.4, amb: 0.75, vig: 'rgba(80,10,110,0.75)', p: [0.6, 0.25, 0.9] },
    elite: { c: '#9a1a10', k: 0.32, fog: 1.15, amb: 0.9, vig: 'rgba(110,10,0,0.55)', p: [1, 0.35, 0.2] },
    vault: { c: '#c8962a', k: 0.3, fog: 1.0, amb: 1.05, vig: 'rgba(120,80,10,0.4)', p: [1, 0.85, 0.4] },
    trial: { c: '#2a78b8', k: 0.28, fog: 0.9, amb: 1.05, vig: 'rgba(10,50,100,0.4)', p: [0.5, 0.8, 1] },
    shrine: { c: '#2aa898', k: 0.32, fog: 0.85, amb: 1.1, vig: 'rgba(10,80,70,0.35)', p: [0.5, 1, 0.9] },
    event: { c: '#7048b0', k: 0.25, fog: 1.0, amb: 0.95, vig: 'rgba(50,20,90,0.4)', p: [0.75, 0.6, 1] },
    forge: { c: '#d05010', k: 0.32, fog: 1.05, amb: 1.0, vig: 'rgba(120,40,0,0.45)', p: [1, 0.5, 0.15] },
    alchemy: { c: '#28a868', k: 0.28, fog: 0.95, amb: 1.05, vig: 'rgba(10,75,45,0.4)', p: [0.4, 1, 0.7] },
    dojo: { c: '#a07a40', k: 0.18, fog: 1.0, amb: 1.0, vig: 'rgba(80,55,20,0.35)', p: [1, 0.85, 0.55] },
    arsenal: { c: '#6a7480', k: 0.16, fog: 1.0, amb: 0.95, vig: 'rgba(30,34,40,0.4)', p: [0.85, 0.85, 0.8] },
  };
  // (a field that keeps its one colour whatever the area is says so in its biome, mood: {c, vig, p, dread, moon, edge}; how thick the
  // fog is and how dim the light stay as they are for the kind of area)
  GM.applyMood = function (kind) {
    GM.sceneTint = null; GM._skyBase = null;
    const own = G.world && G.world.mats && G.world.mats.biome.mood, m = GM.mood = MOODS[kind] ? (own ? Object.assign({}, MOODS[kind], own) : MOODS[kind]) : null;
    GM.stopDread(); GM.dreadLifted = false; GM._flashK = 0; GM._pulse = 0;
    GM.dread = 0; GM._dreadT = 4; GM.gateDrop = 0;
    const base = GM.moodBase = { fog: scene.fog.color.clone(), fogD: scene.fog.density, hemi: hemi.color.clone(), hemiI: hemi.intensity, amb: amb.intensity, moon: moon.color.clone(), moonI: moon.intensity, bg: scene.background && scene.background.isColor ? scene.background.clone() : null };
    let vig = document.getElementById('mood-vig');
    if (!vig) { vig = document.createElement('div'); vig.id = 'mood-vig'; document.body.appendChild(vig); }
    if (!m) { vig.style.opacity = 0; vig.style.boxShadow = ''; return; }
    const c = new THREE.Color(m.c);
    scene.fog.color.lerp(c, m.k); scene.fog.density = base.fogD * m.fog;
    if (scene.background && scene.background.isColor) scene.background.lerp(c, m.k);
    hemi.color.lerp(c, m.k * 0.8); amb.intensity = base.amb * m.amb; moon.color.lerp(c, m.k * 0.5);
    G.fx.setFog(scene.fog.color, scene.fog.density);
    if (skyDome) for (const u of ['top', 'mid', 'hor']) skyDome.material.uniforms[u].value.lerp(c, m.k * 0.6);
    vig.style.boxShadow = `inset 0 0 260px 70px ${m.vig}`; vig.style.opacity = 1;
  };
  // boss road: the nearer the fortress, the darker, redder and louder the world gets
  const DREAD = new THREE.Color('#3a0608'), DREAD_F = new THREE.Color('#1c0830'), tmpC = new THREE.Color(), tmpD = new THREE.Color();
  function restoreMood() {
    GM.sceneTint = null;
    if (GM._skyBase && skyDome) { ['top', 'mid', 'hor'].forEach((u, i) => skyDome.material.uniforms[u].value.copy(GM._skyBase[i])); GM._skyBase = null; }
    const b = GM.moodBase; if (!b) return;
    hemi.color.copy(b.hemi);
    scene.fog.color.copy(b.fog); scene.fog.density = b.fogD;
    if (scene.background && scene.background.isColor && b.bg) scene.background.copy(b.bg);
    hemi.intensity = b.hemiI; amb.intensity = b.amb; moon.intensity = b.moonI; moon.color.copy(b.moon);
    G.fx.setFog(scene.fog.color, scene.fog.density);
    const vig = document.getElementById('mood-vig'); if (vig) vig.style.opacity = 0;
    if (GM.drone) { GM.drone.stop(); GM.drone = null; }
  }
  // final boss: push the whole scene toward a colour (fog, sky, ambient). restoreMood() undoes it when the area is cleared
  // (the boss-road dread recomputes the scene every frame, so the tint is stored and layered on top of it there)
  GM.tintScene = function (col, k) {
    const c = new THREE.Color(col);
    if (!GM.sceneTint) GM.sceneTint = { c: c.clone(), k: 0 };
    GM.sceneTint.c.lerp(c, k / Math.max(0.01, GM.sceneTint.k + k)); GM.sceneTint.k = Math.min(0.85, GM.sceneTint.k + k);
    if (skyDome) { if (!GM._skyBase) GM._skyBase = ['top', 'mid', 'hor'].map((u) => skyDome.material.uniforms[u].value.clone()); for (const u of ['top', 'mid', 'hor']) skyDome.material.uniforms[u].value.lerp(c, k); }
    hemi.color.lerp(c, k * 0.8);
  };
  // the last guardian's sky stage: k 0..1 turns the whole scene into deep space (black sky, almost no fog, cold light); the guardian's own
  // star sphere does the stars (bosses6.js). Reset when a new area starts.
  GM.setSpace = function (k) { GM.spaceK = k; };
  const SPACE = { fog: new THREE.Color('#06030c'), bg: new THREE.Color('#020106'), hemi: new THREE.Color('#9a86d0'), moon: new THREE.Color('#d8c8ff') };
  function applySpace() {
    const k = GM.spaceK || 0;
    if (skyDome) skyDome.visible = k < 0.85;
    if (k <= 0) return;
    scene.fog.color.lerp(SPACE.fog, k); scene.fog.density = U.lerp(scene.fog.density, 0.0028, k);
    if (scene.background && scene.background.isColor) scene.background.lerp(SPACE.bg, k);
    hemi.color.lerp(SPACE.hemi, k * 0.8); hemi.intensity = U.lerp(hemi.intensity, 0.85, k);
    moon.color.lerp(SPACE.moon, k); moon.intensity = U.lerp(moon.intensity, 1.6, k); amb.intensity = U.lerp(amb.intensity, 0.55, k);
  }
  function applySceneTint() {
    const T = GM.sceneTint; if (!T) return;
    // colour, not darkness: the fight must stay readable
    scene.fog.color.lerp(T.c, T.k); scene.fog.density *= 1 + T.k * 0.1;
    if (scene.background && scene.background.isColor) scene.background.lerp(T.c, T.k);
    moon.color.lerp(T.c, T.k * 0.6); moon.intensity *= 1 + T.k * 0.4; hemi.intensity *= 1 + T.k * 0.3;
  }
  // anomaly "darkness": kill the image-based light, dim torches and the sky; restored when the area ends
  // (the reflections are made black, not taken away: textures.js nightEnv)
  GM.setDarkness = function (on) {
    if (on) {
      if (GM._dark) return;
      GM._dark = { dome: skyGen, env: scene.environment, lk: G.LIGHT_K, sky: skyDome ? ['top', 'mid', 'hor', 'fogc'].map((u) => skyDome.material.uniforms[u].value.clone()) : null, sunc: skyDome ? skyDome.material.uniforms.sunc.value.clone() : null, starsVis: skyDome ? skyDome.material.uniforms.uStars.value : null };
      const night = (e) => (e ? G.Tex.nightEnv(renderer, e) : null); scene.environment = night(scene.environment); G.LIGHT_K = LIGHT_K * 0.22;
      // the hands / weapon have their own lights: dim those too (the lamp still catches them a little)
      const vs = G.weapons.vmScene;
      if (vs) { GM._dark.vmEnv = vs.environment; vs.environment = night(vs.environment); GM._dark.vmL = []; vs.traverse((o) => { if (o.isLight && o.intensity > 0) { GM._dark.vmL.push([o, o.intensity]); o.intensity *= 0.4; } }); }
      if (skyDome) { for (const u of ['top', 'mid', 'hor', 'fogc']) skyDome.material.uniforms[u].value.multiplyScalar(0.05); skyDome.material.uniforms.sunc.value.multiplyScalar(0.05); skyDome.material.uniforms.uStars.value = 0; }
    } else {
      const d = GM._dark; if (!d) return;
      scene.environment = d.env; G.LIGHT_K = d.lk;
      const vs = G.weapons.vmScene;
      if (vs) { if (d.vmEnv !== undefined) vs.environment = d.vmEnv; for (const [o, i] of d.vmL || []) o.intensity = i; }
      if (skyDome && d.sky && d.dome === skyGen) { ['top', 'mid', 'hor', 'fogc'].forEach((u, i) => skyDome.material.uniforms[u].value.copy(d.sky[i])); skyDome.material.uniforms.sunc.value.copy(d.sunc); if (d.starsVis !== null) skyDome.material.uniforms.uStars.value = d.starsVis; }
      GM._dark = null;
    }
  };
  GM.stopDread = function () { if (GM.drone) { GM.drone.stop(); GM.drone = null; } };
  // ---------------- the last field: elevator, the void that kills, and the dawn after the king falls ----------------
  let liftHint = false;
  function updateFinalField(dt) {
    const w = G.world; if (!w) return;
    const E = w.elevator;
    if (E && E.mesh) {
      const inXZ = P.pos.x > E.x0 - 0.1 && P.pos.x < E.x1 + 0.1 && P.pos.z > E.z0 - 0.1 && P.pos.z < E.z1 + 0.1;
      const on = inXZ && Math.abs(P.pos.y - E.y) < 0.45;
      if (!liftHint && E.state === 'idle' && Math.hypot(P.pos.x - (E.x0 + E.x1) / 2, P.pos.z - (E.z0 + E.z1) / 2) < 10) { liftHint = true; G.ui.toastSmall('🛗 昇降台に乗ると玉座の間へ昇る'); }
      if (E.state === 'idle') {
        if (on && P.grounded) { E.ride += dt; if (E.ride > 0.6) { E.state = 'up'; G.sfx.stoneGrind && G.sfx.stoneGrind(P.pos, 2); G.sfx.magic(P.pos, 'dark'); G.sfx.rumble && G.sfx.rumble(5, 0.6); } }
        else E.ride = 0;
        if (Math.random() < dt * 8) G.fx.add.spawn(U.rand(E.x0, E.x1), E.y + 0.05, U.rand(E.z0, E.z1), 0, U.rand(1, 3), 0, 1, 0.08, 0.01, 0.75, 0.45, 1, 0.9, -0.3, 0.4);
      } else if (E.state === 'up') {
        const ny = Math.min(E.y1, E.y + dt * 3.2), dy = ny - E.y;
        E.y = ny; E.col.y1 = ny; E.col.y0 = ny - 0.7; E.mesh.position.y = ny;
        if (inXZ && P.pos.y > ny - dy - 0.9 && P.pos.y < ny + 0.6) { P.pos.y = Math.max(P.pos.y, ny); if (P.vel.y < 0) P.vel.y = 0; P.grounded = true; }
        P.addShake(dt * 0.25);
        for (let n = spawnN(dt * 30); n > 0; n--) G.fx.add.spawn(U.rand(E.x0, E.x1), ny - 0.4, U.rand(E.z0, E.z1), U.rand(-0.5, 0.5), -U.rand(1, 3), U.rand(-0.5, 0.5), 0.8, 0.12, 0.02, 0.8, 0.5, 1, 0.9, 2, 0.5);
        if (ny >= E.y1) { E.state = 'top'; G.sfx.bell && G.sfx.bell(); G.fx.ring(V((E.x0 + E.x1) / 2, ny + 0.05, (E.z0 + E.z1) / 2), 4, 0xb070ff, 0.6); }
      }
    }
    // the last field: falling into the void is death — no damage reduction, no fairy, no second wind; only a soul lantern brings you back
    if (w.finalArena && !P.dead && GM.state === 'playing' && P.pos.y < -4 && P.pos.z < w.arenaD + 3) {
      GM.lastCause = '奈落';
      P.hp = 0; P.os = 0; P.dead = true; P.deathT = 0; P.vel.set(0, 0, 0);
      if (P.slideLoop) { P.slideLoop.stop(); P.slideLoop = null; }
      G.ui.toast('🕳️ 奈落に呑まれた…', 'warn'); G.ui.fadeFlash && G.ui.fadeFlash();
      GM.playerDied();
    }
    if (GM.dawn) updateDawn(dt);
  }
  // the king falls: the eclipse burns away, the void turns to dawn
  GM.startDawn = function () {
    const w = G.world;
    GM.dawn = { t: 0, from: { fog: scene.fog.color.clone(), fogD: scene.fog.density, bg: scene.background && scene.background.isColor ? scene.background.clone() : new THREE.Color('#000'), hemi: hemi.color.clone(), hemiI: hemi.intensity, amb: amb.intensity, moon: moon.color.clone(), moonI: moon.intensity, sky: skyDome ? ['top', 'mid', 'hor'].map((u) => skyDome.material.uniforms[u].value.clone()) : null } };
    const c = w.arenaCenter;
    G.ui.banner('夜明け', '— 深淵の王は滅び、世界に光が戻る —', true);
    G.sfx.ultCast && G.sfx.ultCast(); setTimeout(() => G.sfx.bell && G.sfx.bell(), 600); setTimeout(() => G.sfx.ultReady && G.sfx.ultReady(), 1400);
    // a pillar of light from the throne into the sky, waves of light across the island
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.4, 260, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe8b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false }));
    beam.position.set(c.x, 128, c.z); w.group.add(beam); GM.dawn.beam = beam;
    for (let i = 0; i < 6; i++) setTimeout(() => { G.fx.ring(c.clone().setY(0.1), 6 + i * 6, 0xffe8a0, 1.2); P.addShake(0.15); }, i * 380);
  };
  const DAWN = { fog: new THREE.Color('#b8906a'), bg: new THREE.Color('#e8b888'), hemi: new THREE.Color('#ffe8c8'), moon: new THREE.Color('#ffd898'), sky: [new THREE.Color('#4f9ae6'), new THREE.Color('#ffc58a'), new THREE.Color('#fff0d8')] };
  function updateDawn(dt) {
    const D = GM.dawn, F = D.from, w = G.world;
    D.t += dt;
    const k = U.smoothstep ? U.smoothstep(0, 7, D.t) : Math.min(1, D.t / 7);
    scene.fog.color.copy(F.fog).lerp(DAWN.fog, k); scene.fog.density = U.lerp(F.fogD, 0.0016, k);
    if (scene.background && scene.background.isColor) scene.background.copy(F.bg).lerp(DAWN.bg, k);
    hemi.color.copy(F.hemi).lerp(DAWN.hemi, k); hemi.intensity = U.lerp(F.hemiI, 1.2, k);
    amb.intensity = U.lerp(F.amb, 0.9, k);
    moon.color.copy(F.moon).lerp(DAWN.moon, k); moon.intensity = U.lerp(F.moonI, 2.4, k);
    if (skyDome && F.sky) { ['top', 'mid', 'hor'].forEach((u, i) => skyDome.material.uniforms[u].value.copy(F.sky[i]).lerp(DAWN.sky[i], k)); if (k > 0.5) skyDome.material.uniforms.uStars.value = 0; }
    G.fx.setFog(scene.fog.color, scene.fog.density);
    // the eclipse burns into a rising sun
    if (w.eclipse) { w.eclipse.children.forEach((ch) => { if (ch.material && ch.material.color) ch.material.color.lerp(new THREE.Color(ch.material.blending === THREE.AdditiveBlending ? '#ffe0a0' : '#fff6d0'), 1 - Math.exp(-dt * 1.5)); }); w.eclipse.position.y += dt * 4 * (1 - k); }
    if (D.beam) { D.beam.material.opacity = Math.min(0.35, D.t * 0.25) * (D.t > 8 ? Math.max(0, 1 - (D.t - 8) / 4) : 1); D.beam.rotation.y += dt * 0.3; }
    // golden motes rise from the whole island for a while
    if (D.t < 14) for (let n = spawnN(dt * 60); n > 0; n--) { const c = w.arenaCenter, a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 26; G.fx.add.spawn(c.x + Math.cos(a) * r, 0.2, c.z + Math.sin(a) * r, 0, U.rand(1, 3), 0, U.rand(2, 4), U.rand(0.08, 0.16), 0.02, 1.2, 1.0, 0.6, 1, -0.3, 0.2); }
  }
  function updateDread(dt) {
    const w = G.world, b = GM.moodBase;
    if (!w.road || !b) return;
    // guardian slain: lift the whole atmosphere at once
    if (GM.areaCleared) { if (!GM.dreadLifted) { GM.dreadLifted = true; GM.dread = 0; restoreMood(); } return; }
    const raw = GM.bossEngaged ? 0.8 : U.clamp((w.road.z1 - P.pos.z) / (w.road.z1 - w.road.z0), 0, 1);
    GM.dread = U.damp(GM.dread || 0, raw, 2, dt);
    const k = GM.dread;
    const t = GM.time;
    // fog only tints slightly (keep the road readable); darkness and colour do the work
    const own = w.mats.biome.mood || null, last = !own && !!(GM.bossDef && GM.bossDef.final), lv = own && own.live, quiet = own && !lv, // (live: a field of one colour that still burns and stirs, in that colour)
       DC = last ? DREAD_F : own ? tmpD.set(own.dread) : DREAD;
    scene.fog.color.copy(b.fog).lerp(DC, k * 0.45);
    scene.fog.density = b.fogD * (1 + k * 0.45) * (GM.bossEngaged && w.fogK ? w.fogK : 1);
    if (scene.background && scene.background.isColor && b.bg) scene.background.copy(b.bg).lerp(DC, k * 0.55);
    // lightning flash brightens everything for a moment
    GM._flashK = Math.max(0, (GM._flashK || 0) - dt * 3.5);
    const fl = GM._flashK;
    hemi.intensity = b.hemiI * (1 - k * 0.3) + fl * 1.2; amb.intensity = b.amb * (1 - k * 0.3) + fl * 0.8;
    moon.intensity = b.moonI * (1 - k * 0.35) + fl * 4; moon.color.copy(b.moon).lerp(tmpC.set(last ? '#b060ff' : own ? own.moon : '#ff5038'), Math.min(1, k * 0.55 + fl));
    applySceneTint();
    applySpace();
    G.fx.setFog(scene.fog.color, scene.fog.density);
    // pulsing blood-red vignette (beats with the heart near the gate)
    const vig = document.getElementById('mood-vig');
    GM._pulse = Math.max(0, (GM._pulse || 0) - dt * 2.2);
    if (vig) { const a = 0.22 + k * 0.45 + GM._pulse * 0.25; vig.style.boxShadow = `inset 0 0 ${180 + k * 120 + GM._pulse * 60}px ${30 + k * 60}px rgba(${last ? '40,0,70' : own ? own.edge : '60,0,0'},${a.toFixed(2)})`; vig.style.opacity = k > 0.02 ? 1 : 0; }
    // the drone swells as you approach
    if (!GM.drone && k > 0.05) GM.drone = G.sfx.drone ? G.sfx.drone() : null;
    if (GM.drone) GM.drone.set(GM.bossEngaged ? 0.35 : k);
    const cp = camera.position;
    // falling ash, embers, dark wisps creeping up from the ground (a field of one colour: dust alone, and nothing looks out of its walls)
    for (let n = spawnN(dt * (4 + k * 30)); n > 0; n--) G.fx.norm.spawn(cp.x + U.rand(-12, 12), cp.y + U.rand(3, 8), cp.z + U.rand(-14, 6), U.rand(-0.3, 0.3), -U.rand(0.4, 0.9), U.rand(-0.3, 0.3), 7, 0.05, 0.05, 0.25, 0.22, 0.2, 0.8, 0, 0);
    if (!quiet && k > 0.25 && Math.random() < dt * k * 22) G.fx.add.spawn(cp.x + U.rand(-10, 10), cp.y + U.rand(-1.5, 1), cp.z + U.rand(-12, 4), U.rand(-0.3, 0.3), U.rand(0.5, 1.4), U.rand(-0.3, 0.3), 2.2, 0.06, 0.01, lv ? lv[0] : 1, lv ? lv[1] : 0.35, lv ? lv[2] : 0.1, 0.9, 0, 0);
    if (!quiet && k > 0.35 && Math.random() < dt * k * 14) G.fx.norm.spawn(cp.x + U.rand(-8, 8), P.pos.y + 0.05, cp.z + U.rand(-10, 3), U.rand(-0.1, 0.1), U.rand(0.3, 0.7), U.rand(-0.1, 0.1), 2.5, 0.35, 1.2, lv ? 0.03 : 0.06, lv ? 0.03 : 0, lv ? 0.03 : 0.05, 0.55, -0.1, 1);
    if (!GM.bossEngaged) {
      // eyes watching from the canyon walls
      GM._eyeT = (GM._eyeT ?? 3) - dt;
      if (!quiet && GM._eyeT <= 0 && k > 0.3) {
        GM._eyeT = U.rand(2.5, 6) * (1.3 - k * 0.6);
        const side = Math.random() < 0.5 ? -1 : 1;
        const ez = P.pos.z - U.rand(4, 16), ex = w.W / 2 + side * U.rand(7.2, 8.8), ey = U.rand(2.5, 7);
        for (const o of [-0.13, 0.13]) G.fx.add.spawn(ex, ey, ez + o, 0, 0, 0, U.rand(0.9, 1.6), 0.07, 0.07, lv ? lv[0] : 1, lv ? lv[1] : 0.08, lv ? lv[2] : 0.05, 1, 0, 0);
        if (Math.random() < 0.5) G.sfx.whisper && G.sfx.whisper(V(ex, ey, ez));
      }
      // red lightning over the fortress towers
      GM._boltT = (GM._boltT ?? 6) - dt;
      if (GM._boltT <= 0 && k > 0.35 && !w.ceilingRoad) {
        GM._boltT = U.rand(5, 11) * (1.3 - k * 0.6);
        const tx = w.W / 2 + (Math.random() < 0.5 ? -1 : 1) * U.rand(5, 11), tz = w.arenaD + U.rand(1, 6);
        const top = V(tx + U.rand(-6, 6), 46, tz - U.rand(4, 14)), hit = V(tx, 23, tz);
        G.fx.lightning(top, hit, lv ? own.bolt : 0xff6050); G.fx.lightning(top, hit, lv ? own.bolt2 : 0xffd0c0);
        G.fx.flash(hit, lv ? own.bolt : 0xff5040, 90, 0.25, 40);
        GM._flashK = 1; GM._pulse = 1;
        G.sfx.thunder && G.sfx.thunder(U.rand(0.3, 0.9));
      }
      // distant roars, rumbles and toll
      GM._dreadT = (GM._dreadT || 4) - dt;
      if (GM._dreadT <= 0 && k > 0.15) {
        GM._dreadT = U.rand(6, 12) * (1.2 - k * 0.7);
        const r = Math.random();
        if (r < 0.4) G.sfx.monster(V(w.W / 2, 4, w.arenaD * 0.5), 'roar', 0.45, 0.4 + k * 0.6);
        else if (r < 0.7) { G.sfx.rumble(0.4 + k * 0.5, 1.2); P.addShake(0.08 + k * 0.15); }
        else if (r < 0.85) G.sfx.bell && G.sfx.bell();
        else G.sfx.whisper && G.sfx.whisper(V(cp.x + U.rand(-3, 3), cp.y, cp.z + U.rand(-3, 3)));
      }
      if (k > 0.7) { GM._hbT = (GM._hbT || 0) - dt; if (GM._hbT <= 0) { GM._hbT = 1.15 - (k - 0.7) * 1.3; G.sfx.heartbeat(0.4 + (k - 0.7) * 2); GM._pulse = Math.max(GM._pulse, 0.6 + (k - 0.7)); } }
      // crossing the gate: the portcullis slams shut and the guardian awakens
      // (the last field: the fight starts once you step off the entrance ledge onto the tiles, and the ledge is sealed behind you)
      if (P.pos.z < (w.ledgeZ ? w.ledgeZ - 1.5 : w.arenaD - 3) && !P.dead && (!w.ledgeZ || P.grounded)) GM.engage();
    }
    if (GM.gateDrop > 0 && w.bossGate.pc) { GM.gateDrop = Math.min(1, GM.gateDrop + dt * 4); w.bossGate.pc.position.y = 5.8 * (1 - GM.gateDrop * GM.gateDrop); if (GM.gateDrop >= 1) { GM.gateDrop = 0; w.bossGate.pc.position.y = 0; G.fx.dust(V(w.bossGate.x, 0.2, w.bossGate.z1), V(0, 1, 0), 0x6a5a48, 14); } }
  }
  GM.updateDread = updateDread;
  // a place just inside the guardian's hall, on real floor with nothing in the way (the road runs far below some arenas: moved only sideways,
  // one would stand inside the ground)
  GM.hallSpot = function (w) {
    const x0 = w.arenaCenter.x, z0 = (w.ledgeZ ? w.ledgeZ : w.arenaD) - 4;
    for (let d = 0; d < 24; d += 2) for (const dx of [0, -2, 2, -4, 4]) {
      const x = x0 + dx, z = z0 - d, y = w.floorBelow(x, 3, z);
      if (y > -1.5 && w.boxFree(x - 0.6, y + 0.05, z - 0.6, x + 0.6, y + 2, z + 0.6)) return V(x, y, z);
    }
    return V(x0, 0.2, z0);
  };
  // the way in shut behind you, the guardian to come
  GM.engage = function () {
    const w = G.world; if (GM.bossEngaged || GM.stage !== 'boss' || !w || !w.bossGate) return;
    GM.bossEngaged = true;
    if (P.grounded) P.lastSafe.copy(P.pos); // (the place to come back to is in here from now on, not one on the road)
    if (w.ledgeZ) G.bosses.terrain.seal(w);
    const g = w.bossGate;
    w.addCollider(g.x - g.w / 2, 0, g.z0, g.x + g.w / 2, 7, g.z1 + 0.2, { surf: 'metal' });   // (the portcullis: iron, it holds the hook)
    GM.gateDrop = 0.0001;
    G.sfx.mech('boltFwd', 0, 1.6); G.sfx.explosion(V(g.x, 1, g.z1), 0.5); P.addShake(0.5);
    GM.objective = { icon: '👑', text: () => '守護者を討伐せよ', progress: () => { const L = G.bosses.all(); if (!L.length) return 1; let h = 0, m = 0; for (const b of L) { h += Math.max(0, b.hp); m += b.maxHp; } return m > 0 ? 1 - h / m : 1; } };
    GM.bossStartT = 1.8;
  };

  // ---------------- run flow ----------------
  // The world behind the title screens. The standard ones: a field of the surface, the entrance or the middle depths - never a deep one,
  // whatever was played last. The hidden extra mode on the difficulty screen (deep): one of the fields its segments draw (runplan.js
  // drawPool: its last, the deep), in the blue of the deep segments (world.js G.Blue).
  function titleGen(deep) {
    const R = G.Run, keepCur = R.cur, keepField = R.field, ok = (f) => R.ready(f) && !(R.RETIRED && R.RETIRED.has(f));
    let pool = [];
    if (deep) { for (const f of R.drawPool('ruin', R.DIFFS.extra, R.DIFFS.extra.segs.length - 1)) if (ok(f)) for (let i = R.drawWeight ? R.drawWeight('ruin', f) : 1; i > 0; i--) pool.push(f); }
    else pool = [...new Set(R.TIERS.slice(0, 3).flat())].filter((f) => ok(f) || R.TIERS.some((t) => t[0] === f));
    const f = pool[Math.floor(Math.random() * pool.length)] || (deep ? 'foundry' : 'grave');
    R.cur = deep ? { id: 'extra', lv: 1 } : { id: 'normal', lv: 0 }; R.field = () => f; R._blueGen = !!deep;
    try { return G.LevelGen.generate(deep ? 13 : 1 + Math.floor(Math.random() * 21), (Math.random() * 1e9) >>> 0); }
    finally { R.cur = keepCur; R.field = keepField; R._blueGen = false; }
  }
  GM.titleWorld = function (deep) {
    if (G.world && G.world.lobby) return; // (the hall of descent stays behind its screens: lobby.js)
    setWorld(titleGen(deep));
    GM.titleT = 0;
  };
  // Behind the loading screen (preload.js): an area of field f, laid out, dressed and drawn once as the run does it behind its fade - its
  // ground and props, its water, its device, what is parked for later with every area - so that the run finds all of it made. kind: an
  // area's, 'boss' (the field's guardian's hall) or a room's. GM.bootAreaEnd puts the title's own world back
  GM.bootArea = async function (f, kind) {
    const R = G.Run, W = G.Warm, keepField = R.field, st0 = GM.stage, ids0 = GM.bossIds, deep = R.TIERS[R.TIERS.length - 1].includes(f), n = kind === 'boss' ? R.CYCLE : 3, seed = 7001; let w;
    R.field = () => f; R._blueGen = deep;
    try {
      if (kind === 'boss') GM.bossIds = G.bosses.setFor(n);
      w = kind === 'shop' ? G.LevelGen.shop(n, seed, 3) : kind === 'boss' ? G.LevelGen.boss(n, seed, GM.bossIds) : G.Areas.ROOMS.includes(kind) ? G.LevelGen.room(n, seed, kind, 3) : G.LevelGen.generate(n, seed, { gates: 3, kind });
      setWorld(w);
    } finally { R.field = keepField; R._blueGen = false; }
    GM._warming = true; if (kind === 'boss') GM.stage = 'boss'; // (the guardian's own body comes with the kit of its hall)
    try {
      const kit = W.kit ? W.kit() : null; if (kit) scene.add(kit);
      let p = null; try { p = W.worldAsync(20000); } finally { if (kit) scene.remove(kit); }
      await p; W.kitGone(kit);
    } finally { if (!GM.run) { GM._warming = false; GM.stage = st0; GM.bossIds = ids0; } }
  };
  GM.bootAreaEnd = function () { setWorld(G.Lobby ? G.Lobby.build() : titleGen(false)); GM.titleT = 0; };
  // the screen looks of a run (invulnerability, buffs, statuses, low HP, the trial clock ...) are driven by the update while you play:
  // on the way out of a run they are put out, or they would stay frozen over the title / clear screen
  GM.clearScreenFx = function () {
    if (G.PStatus && G.PStatus.clearFx) G.PStatus.clearFx();
    if (G.HudX && G.HudX.clearFx) G.HudX.clearFx();
    if (G.HpGuide) G.HpGuide.clear();
    G.ui.gainClear();
    for (const h of G.ui.dirHits.splice(0)) h.el.remove();
    for (const id of ['lowhp', 'dmg-flash', 'status-tint', 'trial-vig', 'mood-vig']) { const el = document.getElementById(id); if (el) { el.style.opacity = 0; delete el._s; } }
    G.ui.tintT = 0;
  };
  // ゲーム終了 (the title screen, the hall's pause menu): the save written, then the window closed where the browser lets its page close it
  // (the game put in as an app from the address bar or the home screen, a window a script opened). A plain tab cannot be closed by its
  // page: there the pointer, the fullscreen and the keyboard lock are let go, the sound stops, and a closing screen stands until the tab
  // is closed - or 戻る, back to the screen it was asked from (back)
  GM.quitGame = function (back) {
    try { G.save.write(); } catch (e) { console.warn('quit: save', e); }
    GM.quitting = true; // (until the closing screen is up: a window closing here closes unasked, input.js beforeunload)
    try { window.close(); } catch (e) { /* not a window this page may close */ }
    setTimeout(() => {
      GM.quitting = false;
      if (window.closed) return;
      I.exitLock();
      if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      G.sfx.suspend();
      G.ui.quitScreen(() => { G.sfx.resume(); G.sfx.ui('click'); if (back) back(); else G.ui.title(); });
    }, 250);
  };
  GM.toTitle = function () {
    GM.clearScreenFx();
    if (G.Guide) G.Guide.clear();
    G.Rift.clear();
    GM.state = 'title';
    GM.mood = null; GM.stage = 'title'; GM.stopDread(); G.Depth.endArea(); if (G.Sky) G.Sky.stop(); const mv = document.getElementById('mood-vig'); if (mv) mv.style.opacity = 0;
    I.exitLock();
    G.ui.showHud(false);
    G.ui.bossBar(null);
    const w = G.Lobby ? G.Lobby.build() : titleGen(false); // (behind the title: the hall of descent itself, lobby.js)
    setWorld(w);
    if (G.Haul) G.Haul.newArea(); // (the box by the gates of the area left is no box of the hall's: haul.js)
    GM.titleT = 0;
    G.weapons.hidden(true);
    G.ui.title();
  };
  // back from a run (the result screens): standing in the hall of descent (lobby.js); without it, the title
  GM.toLobby = function () { if (G.Lobby) G.Lobby.home(); else GM.toTitle(); };
  // every way out of a run under way that the player chose (given up, put aside): into the hall of descent, as after the result screens.
  // The title is for the page's start only (a shared run wraps this: js/coop/core.js)
  GM.leaveRun = function () { GM.toLobby(); };
  // the run put aside last, gone on with straight from the title - not through the hall (ui.js UI.title's 続きから)
  GM.resumeFromTitle = function (s) {
    if (GM.state !== 'title' || GM.transitioning || !GM.loadRun(s) || (G.Tabs && G.Tabs.busy(s))) return false;
    if (G.Tabs) G.Tabs.look(); // (asked again while it goes dark: taken up in another tab a moment ago)
    const fade = document.getElementById('fade');
    GM.transitioning = true; fade.classList.add('on');
    I.requestLock(); // (asked while the press still counts)
    setTimeout(() => {
      GM.transitioning = false;
      if (GM.state !== 'title' || !GM.loadRun(s) || (G.Tabs && G.Tabs.busy(s))) { fade.classList.remove('on'); if (GM.state === 'title') { I.exitLock(); G.ui.title(); } return; }
      GM.continueRun(s);
      GM.transitioning = true;
      (GM._warmP || Promise.resolve()).then(() => { GM.transitioning = false; fade.classList.remove('on'); });
    }, 450);
    return true;
  };
  // Each run has a number of its own (run.rid), kept with it: taken up again - alone, or by everyone of a shared game, on any day - it is
  // the same run still, and what it has paid already is known by it (meta.js M.award)
  GM.newRid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  // slot: 1..3 = save there (the old run in that slot is replaced by the first checkpoint); null = no saving (dev); undefined = the slot in use
  GM.startRun = function (diff, slot) {
    G.sfx.init();
    // whatever was under way as the last place was left (an item in the hands, a throwable held, a reload, a swing, a search; the time
    // slowed) is put down first: it does not take effect in the new run (from the hall of descent: lobby.js)
    if (P.stopActions) P.stopActions('run');
    // (and what a foe that fell after the last run's end let go of - burnt out over the death screen - is not carried into this one: haul.js)
    if (G.Haul) G.Haul.newArea();
    GM.chronoT = 0; GM.slows.length = 0; GM.enemyTimeScale = 1;
    // (again after a run's end: the same record, unless a run begun in another tab since then has taken it)
    const free = GM.slot && !(G.Tabs && !G.Tabs.mine(GM.slot) && GM.loadRun(GM.slot));
    GM.slot = slot === undefined ? (free ? GM.slot : GM.firstEmptySlot()) : slot; // (none of its own and none empty: 0, nothing saved - never over another run unasked)
    if (GM.slot && G.save.data.settings) G.save.data.settings.hallSlot = GM.slot; // (the run the hall's lift goes on with, while it is under way: lobby.js)
    if (G.Dev && !G.Dev.keep && G.Dev.on()) G.Dev.disable();
    if (diff) G.Run.set(diff.id, diff.lv);
    // every run is generated at random; this key only lets a reloaded / restarted area be rebuilt exactly as it was (never shown, never chosen)
    const seed = (Math.random() * 999999999) >>> 0;
    GM.seed = seed;
    GM.rng = new G.RNG(seed);
    GM.time = 0; GM.clock = GM.newRid();
    GM.run = { rid: GM.newRid(), coins: 0, coinsTotal: 0, kills: 0, headshots: 0, combo: 0, lastKillT: -10, multi: 0, multiT: -10, dmgTaken: 0, destroyed: 0, startT: 0, areasCleared: 0, shopVisits: 0 };
    GM.run.diff = Object.assign({}, G.Run.cur); GM.won = false;
    G.Run.legacy = !!G.Run._nextLegacy; G.Run._nextLegacy = false; if (!G.Run.legacy) GM.run.fd = 1; // (fd: this run draws its fields; see runplan.js)
    // the fields of this run, drawn now and kept with it: the fields you went into in your last game are passed over (save lastFields,
    // any difficulty); a shared game takes the host's (G.Run.nextFields). From here the fields this game goes into are counted anew.
    { const nf = G.Run.nextFields; G.Run.nextFields = null;
      if (!G.Run.legacy && G.Run.drawOn()) { GM.run.fields = nf ? nf.slice() : G.Run.fieldsFor(seed, G.Run.cur, G.save.data.lastFields || []); G.save.data.lastFields = []; } }
    G.save.data.records.runs++; G.save.write();
    // what was carried in the hall of descent goes down as it was seen there, its counts, rounds and wear those of a fresh kit; the class's
    // kit is dealt anew once back (hallkit.js). Not for a developer's run (no slot)
    const HK = GM.slot !== null ? G.HallKit : null;
    if (HK) HK.keep();
    P.cls = G.Classes ? G.Classes.last() : 'soldier'; GM.run.cls = P.cls;
    P.resetRun();
    if (HK) HK.carry(P);
    // the skills' slots and the guns' keys as they were set out in the hall of descent for this class (lobby.js L.applyOrder)
    if (G.Lobby && G.Lobby.applyOrder) G.Lobby.applyOrder(P);
    G.abilities.clearUltAuras && G.abilities.clearUltAuras();
    G.weapons.dirty = true;
    GM.area = 1;
    G.ui.clearScreen();
    I.requestLock();
    if (G.save.data.settings.fullscreen) I.fullscreen();
    GM.route = []; GM.rewardPending = null;
    GM.enterArea(1, 'combat');
    if (G.Warm && !GM._uiWarmed) { GM._uiWarmed = true; G.Warm.ui(); }
    const run0 = GM.run; // (left before they are told: not in the hall, nor in the next run)
    setTimeout(() => { if (GM.run !== run0 || GM.stage === 'title') return; if (G.Flask) G.ui.itemCard(G.Flask.card(), `[${G.K('flask')} で飲む]`, { noBanner: true }); G.ui.itemCard(G.ITEM_BY_ID.g_frag, `[${G.K('grenade')} で構え→${document.documentElement.classList.contains('m') ? '射撃' : 'クリック'}で投擲]`, { noBanner: true }); G.ui.toastSmall(`💡 ${G.K('status')}：インベントリ・装備・ステータス`); }, 3200);
  };
  // ---------------- attachments: stash & moving between weapons ----------------
  // A part taken off a weapon (by hand, a weapon traded in or given up): into the bag as it is, never fitted onto another weapon by
  // itself (IV.autoAtt is for parts picked up); at your feet when the bag is full (IV.give says so). true when it went into the bag
  GM.attOff = function (id) { const was = G.Inv.noAuto; G.Inv.noAuto = true; try { return G.Inv.give(P, 'att', id, 1); } finally { G.Inv.noAuto = was; } };
  // the same with a toast when it went into the bag (at your feet IV.give tells)
  GM.attOffNote = function (id, delay) { const a = G.ATT_BY_ID[id]; if (!a || !GM.attOff(id)) return false; setTimeout(() => G.ui.toastSmall(`🗃️ 外した ${a.icon} ${a.name} はインベントリへ`), delay || 0); return true; };
  GM.stashAtts = function (w) { if (!w) return; const ids = Object.values(w.atts).filter(Boolean); w.atts = {}; w.ver++; for (const id of ids) GM.attOff(id); };
  // move attachment `id` from `from` (weapon or 'stash') to `to` (weapon or 'stash')
  GM.moveAtt = function (id, from, to) {
    // moving parts around by hand must never trigger the "auto equip on pickup" of the parts it sets down
    const was = G.Inv.noAuto; G.Inv.noAuto = true;
    try { return moveAtt0(id, from, to); } finally { G.Inv.noAuto = was; }
  };
  // one place of a weapon in hand filled with a part, or emptied (id null): nothing goes into the bag or comes out of it (pawn.js: the table)
  GM.setPart = function (w, slot, id) {
    if (id) w.atts[slot] = id; else delete w.atts[slot];
    w.ver++; G.weapons.dirty = true; GM.capMag(w);
    if (!P.meleeMode && w === P.weapon) G.weapons.equip(true);
    if (w === P.melee) G.weapons.melee.rebuild();
    G.ui.refreshWeapon(); G.Inv.noteAll(P);
  };
  // a gun bought comes into the hands wherever it stands by then (another may have been sold while the hand was on its way to the rack)
  GM._toHand = function (w) { const i = P.weapons.indexOf(w); if (i >= 0) G.weapons.switchTo(i); };
  // a gun that holds fewer rounds than are in it now holds no more than it can (its part taken off, sold, or gone into the cauldron)
  GM.capMag = function (w) { if (!w || w === 'stash' || w === P.melee || !w.def || !(w.mag > 0)) return; const cap = G.weapons.stats(w).mag; if (w.mag > cap) w.mag = cap; };
  function moveAtt0(id, from, to) {
    const a = G.ATT_BY_ID[id]; if (!a || from === to) return false;
    if (to !== 'stash' && !G.attOk(a, to)) return false;
    if (from === 'stash') { const i = P.attStash.indexOf(id); if (i < 0) return false; P.attStash.splice(i, 1); }
    else { delete from.atts[a.slot]; from.ver++; }
    if (to === 'stash') P.attStash.push(id);
    else {
      const prev = to.atts[a.slot];
      to.atts[a.slot] = id; to.ver++;
      if (prev) {
        // the displaced part goes back where the new one came from if it fits there, else to the stash
        if (from !== 'stash' && G.attOk(G.ATT_BY_ID[prev], from) && !from.atts[a.slot]) { from.atts[a.slot] = prev; from.ver++; }
        else P.attStash.push(prev);
      }
    }
    G.weapons.dirty = true;
    // a gun that holds fewer rounds now (a drum or an extended magazine taken off) keeps no more than it holds
    for (const x of [from, to]) GM.capMag(x);
    if (!P.meleeMode && (from === P.weapon || to === P.weapon)) G.weapons.equip(true);
    if (from === P.melee || to === P.melee) G.weapons.melee.rebuild(); // (the element skin of the blade)
    G.ui.refreshWeapon(); G.Inv.noteAll(P);
    return true;
  }

  // ---------------- run checkpoint (saved on every area entry; resume restarts that area) ----------------
  // three save slots for the run in progress (slot 1 keeps the old key, so an existing save is simply slot 1). GM.slot = the slot of the run being played (null: no saving, e.g. the hall of descent)
  GM.SLOTS = 3; GM.slot = null;
  GM.runKey = (s) => ((s || GM.slot) === 1 ? 'abyss_run_v1' : 'abyss_run_v1_s' + (s || GM.slot));
  GM.firstEmptySlot = () => { for (let i = 1; i <= GM.SLOTS; i++) if (!GM.loadRun(i)) return i; return 0; };
  GM.slotsUsed = () => { let n = 0; for (let i = 1; i <= GM.SLOTS; i++) if (GM.loadRun(i)) n++; return n; };
  // (clk: the clock the moments in it are of - its mark, GM.clock, new each time the clock starts at 0, and its time as this is written.
  // lg: when 踏みとどまり / 不死身 last held. skillCd, grappleCd, pileCd: what is left of the waits, abilities.js A.cdBack)
  GM.playerSnap = function () {
    return {
      cls: P.cls, perks: (P.perks || []).slice(), hp: P.hp, os: P.os || 0, ts: (P.tShields || []).map((s) => ({ left: s.left, t: s.t })), revives: P.revives, permMaxHp: P.permMaxHp || 0, phoenixUsed: !!P.phoenixUsed, miserArea: P.miserArea,
      buffs: [...P.buffs], buffState: P.buffState,
      weapons: P.weapons.map((w) => ({ id: w.id, rar: G.armRar(w), atts: w.atts, mag: w.mag, kills: w.kills || 0, el: w.el || undefined, kit: w.kit ? 1 : undefined, soul: w.soul || undefined, soulArea: w.soul ? w.soulArea : undefined, glg: w.glg ? 1 : undefined, dur: G.Dur.keep(w) })), wIdx: P.wIdx,
      wOrder: G.weapons.order().map((t) => (t === 'm' ? 'm' : t ? P.weapons.indexOf(t) : null)),
      melee: { id: P.melee.id, rar: G.armRar(P.melee), dur: G.Dur.keep(P.melee), kit: P.melee.kit ? 1 : undefined, atts: P.melee.atts && P.melee.atts.core ? { core: P.melee.atts.core } : undefined },
      skills: P.skills.map((s) => (s ? s.id : null)), skillLv: P.skills.map((s) => (s ? s.lv || 0 : 0)), skillKit: P.skills.map((s) => (s && s.kit ? 1 : 0)), pileTome: P.pileTome || 0,
      grenadeSel: P.grenadeSel, isel: P.isel, invGrid: G.Inv.snap(P), flask: P.flask, kits: P.kits, healSel: P.healSel,
      cs: G.Classes ? G.Classes.keep() : undefined,
      clk: [GM.clock, GM.time], lg: P.lastGuardT, skillCd: G.abilities.cdKeep(), grappleCd: P.grappleCd || 0, pileCd: P.pileCd || 0,
    };
  };
  GM.saveRun = function (n, kind) {
    if (!GM.slot || (GM.run && GM.run.dev) || (G.Dev && G.Dev.on())) return;
    if (G.Tabs) G.Tabs.hold(GM.slot); // (played here now: another tab leaves this record alone)
    try {
      const d = Object.assign({ v: 1, t: Date.now(), seed: GM.seed, area: n, kind, route: GM.route || [], run: GM.run }, GM.playerSnap());
      if (GM.rewardPending) d.rp = GM.rewardPending; // (a boon carried through the gate into this area: enterArea)
      if (kind === 'boss') d.bossIds = G.bosses.setFor(n).slice(); // (resumed, the hall holds the same guardians: runplan.js R.keepBoss)
      localStorage.setItem(GM.runKey(), JSON.stringify(U.plain(d, 'save'))); G.save.runRefused = false;
    } catch (e) { console.error('saveRun', e); G.save.failed(true); /* storage unavailable: the run simply can't be resumed */ }
  };
  // (2026-12-20: the boons and rounds that went when the statuses came to ride on the elements: a run saved before reads them as
  // those that took their places - the ids, wherever they stand in the save, as values or as keys)
  GM.RENAMED = { h_burn: 'h_high', h_frost: 'h_lone', h_shock: 'h_crouch', s_elemChance_1: 's_dotDmg_1', s_elemChance_2: 's_dotDmg_2', s_elemChance_3: 's_dotDmg_3',
    sa_fire: 'sa_second', sa_frost: 'sa_store', a_fire: 'a_reduced', a_cryo: 'a_match', a_shock: 'a_sabot' };
  GM.renameOld = function rn(o) {
    const R = GM.RENAMED;
    if (typeof o === 'string') return Object.prototype.hasOwnProperty.call(R, o) ? R[o] : o;
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) o[i] = rn(o[i]); return o; }
    if (o && typeof o === 'object') for (const k of Object.keys(o)) { const v = rn(o[k]), k2 = Object.prototype.hasOwnProperty.call(R, k) ? R[k] : k; if (k2 !== k) delete o[k]; o[k2] = v; }
    return o;
  };
  GM.loadRun = function (s) { if (!(s || GM.slot)) return null; try { const d = JSON.parse(localStorage.getItem(GM.runKey(s)) || 'null'); return d && d.v === 1 ? GM.renameOld(d) : null; } catch (e) { return null; } };
  GM.clearRun = function (s) { if (!(s || GM.slot)) return; if (G.Tabs) G.Tabs.free(s || GM.slot); try { localStorage.removeItem(GM.runKey(s)); } catch (e) { /* ignore */ } if (!s || s === GM.slot) G.save.runRefused = false; }; // (over: nothing of it is left to be kept)
  GM.continueRun = function (s) {
    const d = GM.loadRun(s); if (!d) return;
    // (as startRun: what was under way in the hall - an item in the hands, a throwable held, the time slowed - is put down first)
    if (P.stopActions) P.stopActions('run');
    GM.chronoT = 0; GM.slows.length = 0; GM.enemyTimeScale = 1;
    if (G.abilities.clearUltAuras) G.abilities.clearUltAuras(); // (an ultimate still running in the hall does not come along)
    GM.slot = s || GM.slot;
    if (GM.slot && G.save.data.settings && G.save.data.settings.hallSlot !== GM.slot) { G.save.data.settings.hallSlot = GM.slot; G.save.write(); }
    G.sfx.init();
    GM.seed = d.seed; GM.rng = new G.RNG((d.seed ^ U.hashStr('resume' + d.area)) >>> 0);
    GM.time = 0; GM.clock = GM.newRid();
    GM.run = Object.assign({ coins: 0, coinsTotal: 0, kills: 0, headshots: 0, combo: 0, lastKillT: -10, multi: 0, multiT: -10, dmgTaken: 0, destroyed: 0, startT: 0, areasCleared: 0, shopVisits: 0 }, d.run, { combo: 0, lastKillT: -10, multiT: -10, startT: 0 });
    if (!GM.run.rid) GM.run.rid = GM.newRid(); // (a run saved before they had one)
    G.Run.set((d.run && d.run.diff && d.run.diff.id) || 'normal', d.run && d.run.diff && d.run.diff.lv);
    G.Run.legacy = !(d.run && d.run.fd); // (a run saved before the field draw keeps its old fields)
    GM.applyPlayerSnap(d);
    if (!d.fallen) G.abilities.cdBack(d); // (the waits as the area was come into - before its checkpoint is written anew, enterArea. After a lantern: fresh, as GM.revive has them)
    if (G.HallKit && GM.slot) G.HallKit.spend(P.cls); // (the run has its own things; back from it, the class's kit in the hall is dealt anew: hallkit.js)
    G.weapons.dirty = true;
    GM.area = d.area;
    GM.route = (d.route || []).slice(0, -1);
    G.ui.clearScreen();
    I.requestLock();
    if (G.save.data.settings.fullscreen) I.fullscreen();
    const mid = d.mid && d.mid.area === d.area && d.mid.kind === d.kind ? d.mid : null;
    GM.rewardPending = mid ? null : d.rp || null; // (the boon carried in at the entrance; a mid-area save has its own: MidSave.apply)
    G.Run.resumeBoss(d);
    GM.enterArea(d.area, d.kind);
    // enterArea re-ran the area-start effects; put HP back to the checkpoint value
    P.hp = Math.min(P.stats.maxHp, Math.max(P.hp, d.hp || 0));
    if (d.fallen) { // (closed on the soul lantern's prompt: it was spent, the area begins again - GM.saveFallen)
      P.hp = P.stats.maxHp; P.invulnT = 3; G.Classes.fresh();
      GM.toastSeen(`🪔 魂の灯火が燃え尽きた — エリア ${d.area} の入口から再開（残り ${P.revives}灯）`, 'good');
    } else if (mid) {
      G.MidSave.apply(mid);
      G.MidSave.tick();
      GM.toastSeen(d.kind === 'boss' && !mid.cleared ? `💾 エリア ${d.area} — 守護者の間の手前から再開` : `💾 エリア ${d.area} — 中断した所から再開`, 'good');
    } else GM.toastSeen(`💾 エリア ${d.area} の入口から再開`, 'good');
  };
  // a note for the area just entered, shown once its warm-up's black screen has lifted (a toast lasts 3.1 s: put up behind the black, it
  // was gone before the area showed on a slow machine)
  GM.toastSeen = (text, cls) => { if (GM._warming && GM._warmP) GM._warmP.then(() => G.ui.toast(text, cls)); else G.ui.toast(text, cls); };
  // (a run taken up mid-area is read twice - its checkpoint, then the mid-area save, whose coins take the place of the first's: only what
  // the last reading paid back is told, so each reading calls off the notes of the one before)
  let payT = [];
  const payNote = (msg, ms) => payT.push(setTimeout(() => GM.toastSeen(msg, 'good'), ms));
  // (gone: the seconds the run went on for since it was written, a shared one its player was cut off from: core.js takeMine)
  GM.applyPlayerSnap = function (d, gone) {
    for (const t of payT) clearTimeout(t);
    payT = [];
    P.cls = d.cls || (GM.run && GM.run.cls) || 'soldier';
    P.resetRun();
    P.buffs = new Map((d.buffs || []).filter(([id]) => G.BUFF_BY_ID[id]));
    // boons taken out of the game (鋸刃 with bleeding, 回避; 再生 I-III, 漁り屋, 生命の泉 with the healing that came of itself; 磁力 I): a run saved with them is paid back in coins
    { const RET = { h_bleed: 150, s_dodge_1: 150, s_dodge_2: 250, s_dodge_3: 400, s_hpRegen_1: 150, s_hpRegen_2: 250, s_hpRegen_3: 400, o_scavenger: 150, d_spring: 250, s_pickupRange_1: 150 }; const gone = (d.buffs || []).reduce((n, [id, c]) => n + (RET[id] ? RET[id] * (c || 1) : 0), 0); if (gone && GM.run) { GM.run.coins += gone; payNote(`🪙 失われた加護を ${gone} コインに換金`, 1500); } }
    P.buffState = d.buffState || {};
    // (the clock begins again with the page: the moment a boon with a wait last went off - 命綱, 緊急障壁 - is moved to the clock of now, as
    // long ago as it was when this was written; so is 踏みとどまり's. Written by this very clock - a soul lantern's restart - they stand as
    // they are. A save from before clk has no telling: a moment later than now is of the time before it, and is let go)
    const mv = Array.isArray(d.clk) && d.clk[0] !== GM.clock && Number.isFinite(d.clk[1]) ? GM.time - d.clk[1] - (gone || 0) : null;
    if (mv !== null) P.lastGuardT = typeof d.lg === 'number' ? d.lg + mv : undefined;
    for (const s of Object.values(P.buffState)) if (s) {
      if (mv !== null && typeof s.last === 'number') s.last += mv; else if (s.last > GM.time) delete s.last;
      if (s.until > GM.time) delete s.until;
    }
    P.permMaxHp = d.permMaxHp || 0;
    P.perks = (d.perks || []).filter((id) => G.Classes && G.Classes.PERK[id]);
    P.recalc();
    P.phoenixUsed = !!d.phoenixUsed;
    P.weapons = (d.weapons || []).filter((x) => G.WEAPON_BY_ID[x.id]).map((x) => { const w = G.weapons.make(x.id, x.rar); w.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a])); w.kills = x.kills || 0; if (x.el) w.el = x.el; if (x.kit) w.kit = true; w.ver++; w.mag = x.mag ?? w.mag; if (w.def.one) w.mag = Math.min(1, w.mag); if (x.soul) { w.soul = x.soul; w.soulArea = x.soulArea; } if (x.glg) w.glg = true; if (x.dur !== undefined) w.dur = x.dur; return w; }); // (an old save's forge levels, x.lv / x.forge, are left behind: there is no forging any more)
    const coresBack = []; for (const w of P.weapons) for (const [slot, id] of Object.entries(w.atts)) if (!G.attOk(G.ATT_BY_ID[id], w)) { coresBack.push(id); delete w.atts[slot]; w.ver++; } // (a core on a gun with an element of its own, a scope on a gun that takes dot sights only)
    if (!P.weapons.length && !Array.isArray(d.weapons)) P.weapons = [G.weapons.make('starter')]; // (a run saved with every gun put away keeps none)
    P.wIdx = Math.max(0, Math.min(d.wIdx || 0, P.weapons.length - 1));
    P.wOrder = (d.wOrder || []).map((t) => (t === 'm' ? 'm' : t === null ? null : P.weapons[t] || null));
    if (d.melee && G.MELEE_BY_ID[d.melee.id]) { P.melee = G.weapons.makeMelee(d.melee.id, d.melee.rar); if (d.melee.kit) P.melee.kit = true; if (d.melee.dur !== undefined) P.melee.dur = d.melee.dur; const c = d.melee.atts && d.melee.atts.core; if (c && G.ATT_BY_ID[c]) { if (G.attOk(G.ATT_BY_ID[c], P.melee)) P.melee.atts.core = c; else coresBack.push(c); } }
    // (every slot the player has, and an older save of fewer slots comes back with the rest empty)
    P.skills = Array.from({ length: Math.max(1 + P.maxSkills(), Array.isArray(d.skills) ? Math.min(5, d.skills.length) : 0) }, (_, i) => { if (!(d.skills && d.skills[i] && G.SKILL_BY_ID[d.skills[i]])) return null; const s = G.abilities.makeSlot(d.skills[i]); s.lv = Math.min(G.abilities.MAXLV, (d.skillLv && d.skillLv[i]) || 0); if (d.skillKit && d.skillKit[i]) s.kit = true; return s; });
    P.pileTome = d.pileTome || 0;
    if (P.skills[0] && !P.skills[0].def.ult) { const s = P.skills[0]; const free = P.freeSkill(); if (free) P.skills[free] = s; P.skills[0] = null; }
    if (!P.skills[0]) { P.skills[0] = G.abilities.makeSlot(G.Classes ? G.Classes.of(P.cls).ult : G.DEFAULT_ULT); P.skills[0].kit = true; }
    P.retiredCoins = 0; P.soldCoins = 0; P.partCoins = 0;
    if (d.invGrid) G.Inv.load(P, d.invGrid);
    else {
      // older saves: rebuild the bag from the item counts
      G.Inv.setupPlayer(P);
      P.grenades = Object.fromEntries(Object.entries(d.grenades || {}).filter(([id]) => G.ITEM_BY_ID[id])); // (retired ones are dropped)
      const inv = {};
      if (d.inv) for (const [id, n] of Object.entries(d.inv)) { if (G.ITEM_BY_ID[id] && n > 0) inv[id] = n; }
      else for (const u of d.utils || []) if (u && G.ITEM_BY_ID[u.id]) inv[u.id] = (inv[u.id] || 0) + u.n;
      P.inv = inv;
      P.attStash = (d.attStash || []).filter((a) => G.ATT_BY_ID[a]);
    }
    if (P.retiredCoins > 0 && GM.run) { const rc = P.retiredCoins; GM.run.coins += rc; payNote(`🪙 失われた消耗品を ${rc} コインに換金`, 1500); }
    P.retiredCoins = 0;
    // (what the bag had no room for from a pocket that is no more, sold: inventory.js IV.load)
    if (P.soldCoins > 0 && GM.run) { const sc = P.soldCoins; GM.run.coins += sc; payNote(`🪙 インベントリからあふれた消耗品を ${sc} コインで売却`, 1700); }
    P.soldCoins = 0;
    if (P.partCoins > 0 && GM.run) { const pc = P.partCoins; GM.run.coins += pc; payNote(`武器の部品を売却 +${pc}🪙`, 1900); }
    P.partCoins = 0;
    P.grenadeSel = d.grenadeSel || Object.keys(P.grenades)[0] || 'g_frag';
    P.isel = { c1: d.isel && d.isel.c1 !== undefined ? d.isel.c1 : null };
    // the flask's draughts left (a save from before the flask: full)
    P.flask = G.Flask ? G.Flask.load(d.flask) : 3;
    // the kits left (js/flask.js G.Medkit; none in a save from before them), and which of the two the key uses
    P.kits = G.Medkit ? G.Medkit.load(d.kits) : 0; G.Inv.kitSeat(P); P.healSel = d.healSel === 'kit' && P.kits > 0 ? 'kit' : G.Brew && G.Brew.is(d.healSel) ? d.healSel : 'flask';
    P.revives = d.revives ?? 3;
    G.buffs.emit('onRestore', {}); // (what a boon keeps on you, before your health is held to its top)
    P.recalc();
    P.hp = Math.min(P.stats.maxHp, d.hp || P.stats.maxHp); P.os = d.os || 0; P.tShields = (d.ts || []).map((s) => ({ left: +s.left || 0, t: +s.t || 0 }));
    P.miserArea = d.miserArea;
    if (G.Classes) G.Classes.back(d.cs, gone); // (不屈's wait, the shield: classes.js)
    for (const it of P.bag ? P.bag.items : []) { // (the guns put away too)
      const g = it.type === 'gun' && it.gun, def = g && G.WEAPON_BY_ID[it.id]; if (!def || !g.atts) continue;
      for (const [slot, id] of Object.entries(g.atts)) if (G.ATT_BY_ID[id] && !G.attOk(G.ATT_BY_ID[id], { def, el: g.el })) { coresBack.push(id); delete g.atts[slot]; }
    }
    // (a save from before the kit's parts were a kind of their own, G.kitAtt: the first of each it still has is the kit's)
    for (const id of d.kitAtts || []) {
      const a = G.ATT_BY_ID[id], w = a && [...P.weapons, P.melee].find((x) => x && x.atts && x.atts[a.slot] === id);
      if (w) { w.atts[a.slot] = G.kitAtt(id); w.ver++; continue; }
      const L = P.bag ? P.bag.items : [], it = a && (L.find((o) => o.type === 'att' && o.id === id) || L.find((o) => o.gun && o.gun.atts && o.gun.atts[a.slot] === id));
      if (it) { if (it.type === 'att') it.id = G.kitAtt(id); else it.gun.atts[a.slot] = G.kitAtt(id); }
    }
    for (const id of coresBack) P.attStash.push(id); // (what a weapon cannot take goes to the stash: a core on one with an element of its own, a part a launcher has no use for)
    G.weapons.dirty = true;
  };
  GM.enterArea = function (n, kind) {
    if (G.Haul) G.Haul.settle(); // (what is still on its way to you is yours before the area's checkpoint is written: haul.js)
    if (G.Pawn) G.Pawn.back(); // (and what lies on the buyer's table, not sold, is back with you)
    G.Inv.noteAll(P); // (a run gone on with, too: what an older version did not write down)
    if (G.AutoQ) G.AutoQ.onArea(); // (a graphics step picked for the machine is made here, behind the fade, before the world is built: autoq.js)
    if (G.RunClock) G.RunClock.enter(n, kind); // (the time of the area left behind; the new one's begins: runclock.js)
    if (G.Chest) G.Chest.enter(n); // (what has been used the most so far: its chests go by it, chest.js)
    GM.saveRun(n, kind);
    if (G.Elem) G.Elem.clear();
    GM.area = n;
    GM.stage = kind;
    GM._swapOpen = false;
    GM.spaceK = 0;
    GM.route = GM.route || []; GM.route.push(kind);
    const gates = G.Run.isBoss(n + 1) || G.Run.isPrep(n + 1) ? 1 : 3;
    const seed = (GM.seed ^ U.hashStr('area' + n + kind)) >>> 0;
    let w;
    // the deep segments burn cold (runplan.js R.blue): the world made now carries w.blue from its first line (world.js G.Blue)
    G.Run._blueGen = !!(G.Run.blue && G.Run.blue(n));
    if (G.Arrival) G.Arrival.gen = G.Arrival.wanted(n, kind); // (the lift chamber to come: the wall behind the entrance gate left open for it, arrival.js AR.plan)
    try {
      if (kind === 'shop') w = G.LevelGen.shop(n, seed, gates);
      else if (kind === 'boss') w = G.LevelGen.boss(n, seed, G.bosses.setFor(n)); // (every guardian of the hall: one, or a group - multiboss.js)
      else if (G.Areas.ROOMS.includes(kind) || kind === 'trial') w = G.LevelGen.room(n, seed, kind, gates, kind === 'event' ? G.Areas.folkN() : 0);
      else w = G.LevelGen.generate(n, seed, { extraChests: P.stats.extraChests, gates, kind });
    } finally { G.Run._blueGen = false; if (G.Arrival) G.Arrival.gen = false; }
    if (G.Arrival) G.Arrival.build(w, n, kind); // (the run's first area: the lift chamber round the spawn, arrival.js)
    if (G.Shrine) G.Shrine.setup(w, n, kind); // (a shrine of trial in this area: built now, before the area is laid out for drawing; shrine.js)
    setWorld(w);
    if (w.field) G.save.mark('items', 'stage_' + w.field);
    if (G.Run.drawOn()) { const f = G.Run.field(n), L = G.save.data.lastFields || (G.save.data.lastFields = []); if (f && !L.includes(f)) { L.push(f); G.save.write(); } } // (a field this game went into: passed over in the next game, runplan.js)
    P.spawnAt(w);
    w.warmAir(); // (the flyers' ways, worked out now: from where you come in)
    G.weapons.equip(true);
    G.weapons.hidden(false);
    GM.areaCleared = false; GM.areaDamage = 0; GM.areaStartT = GM.time; GM.areaKills = 0; GM.enrageReset();
    GM.bossEngaged = false; // (a guardian's fight is over with its area: left on, a guest took no word of the host's on the fights after it - its panel stood at 0, a rite's circles still)
    if (G.Haul) G.Haul.newArea();
    GM.objective = null; GM.waves = null; GM.shop = null; GM.clearMarkers(); GM.clearSweep = false; { const fmk = document.getElementById('free-markers'); if (fmk) fmk.innerHTML = ''; } GM.mimic = null; GM.mimicT = -1; GM.ambushReward = false;
    GM.areaMods = { hp: G.Run.hpMul(n), dmg: G.Run.dmgMul(n) };
    GM.yieldK = 1; // (the share of a foe's coins and things: below 1 where a fight brings many more foes - arena2.js A2.yieldOf)
    GM.arng = new G.RNG(seed ^ 0x51ed);
    G.ui.showHud(true);
    const B = w.mats.biome;
    const T = G.Areas.TYPES[kind];
    G.ui.setArea(`AREA ${n}<small class="ar-of"> / ${G.Run.areas()}</small>`, `${T.icon} ${T.name} — ${B.name}${w.layout ? ' · ' + layoutName(w.layout) : ''}${w.sky && w.sky.name && w.sky.w < 4 ? ' · ' + w.sky.name + (w.sky.el && G.Elem ? G.Elem.BY[w.sky.el].icon : '') + (w.sky.bolt ? '⚡' : '') : ''}`);
    if (kind === 'shop') {
      GM.setupShop(w);
      GM.objective = { icon: '🛒', text: () => '買い物を終えたら次の門を選べ', done: true };
      G.Areas.openGates(true); GM.areaCleared = true;
      G.ui.banner('ショップ', '— 次なる試練に備えよ —');
    } else if (kind === 'boss') {
      const ids = G.bosses.setFor(n), bid = ids[0];
      GM.bossIds = ids;
      const bd0 = G.BOSS_BY_ID[bid], cyc = G.bosses.cycleOf(n);
      const bd = cyc > 0 ? Object.assign({}, bd0, { name: G.bosses.cyclePrefix(cyc) + bd0.name }) : bd0;
      GM.bossDef = bd; GM.bossStartT = 0;
      const RT = w.roadText || { sub: '— 回廊の奥へ —', icon: '🚪', obj: '回廊の奥へ進め' }; // (each field's approach, fieldgen.js F.SHELL)
      G.ui.banner(`AREA ${n}`, RT.sub);
      GM.objective = { icon: RT.icon, text: () => RT.obj, done: false };
      G.Rooms2.setupRoadMerchant();
    } else if (G.Areas.ROOMS.includes(kind)) {
      if (kind === 'event') { G.Areas.setupEvents(); GM.objective = { icon: '❓', text: () => `${G.KDo('interact', '人影に話しかけろ')} ／ 準備ができたら門へ`, done: true }; }
      if (kind === 'shrine') { G.Areas.setupShrine(); GM.objective = { icon: '⛩️', text: () => G.KDo('interact', '祠で祈れ'), done: true }; }
      if (G.Rooms2.KINDS.includes(kind)) G.Rooms2.setup(kind);
      if (G.Rooms3 && G.Rooms3.KINDS.includes(kind)) G.Rooms3.setup(kind);
      if (G.Arsenal && G.Arsenal.KINDS.includes(kind)) G.Arsenal.setup(kind);
      if (kind === 'forge') { G.Areas.setupForge(); GM.objective = { icon: '⚒️', text: () => G.KDo('interact', '金床でエンチャントのリロール・修理'), done: true }; }
      if (kind === 'alchemy') { G.Areas.setupAlchemy(); GM.objective = { icon: '⚗️', text: () => { const cz = G.world && G.world.interactables.find((i) => i.type === 'cauldron'), left = Math.max(0, 2 - (cz && cz.used || 0)); return left > 0 ? `${G.KDo('interact', '練成の釜で装備・アイテムを練成しろ')}（残り${left}回）` : '練成を終えたら次の門へ進め'; }, done: true }; }
      G.Areas.openGates(true); GM.areaCleared = true;
      G.ui.banner(T.name, `— ${T.hint} —`);
    } else if (kind === 'trial') {
      G.Areas.setupTrial();
      G.ui.banner(T.name, '— 浮遊する的を撃ち抜け —');
    } else {
      if (kind === 'cursed') GM.areaMods = { hp: 1.75 * G.Run.hpMul(n), dmg: 1.45 * G.Run.dmgMul(n), cursed: true };
      if (G.Arena2 && G.Arena2.KINDS.includes(kind)) G.Arena2.setup(n, kind); else GM.setupObjective(n, kind); // (防衛 / 狂宴: arena2.js)
      if (kind === 'vault') G.Areas.setupVault();
      G.ui.banner(`AREA ${n}`, `${T.icon} ${T.name}${GM.objective.title === T.name ? '' : ` — ${GM.objective.title}`}`);
    }
    GM.applyMood(kind);
    G.Depth.startArea(n, kind);
    setTimeout(() => { if (GM.run && GM.run.merc) G.Rooms2.spawnMerc(); }, 300); // (looked at then: a player back after a lost line is given its own just after this)
    if (n === 26 || n === 51) setTimeout(() => G.ui.banner(n === 26 ? '深 層' : '奈 落', n === 26 ? '— 敵は変異し、異変が日常となる —' : '— ここから先、帰った者はいない —', true), 2600);
    else if (n > 51 && (n - 1) % 50 === 0) setTimeout(() => G.ui.banner(`第${G.bosses.cycleOf(n) + 1}巡`, '— 見知った魔物たちがより深い色に染まっている —', true), 2600);
    G.world.baseChests = G.world.interactables.filter((i) => i.type === 'chest').length;
    // walked through the gate before the boon screen came up: the reward follows you into the new area instead of being lost
    // (one already up as the area changed is taken down, and comes up again here)
    if (GM.state === 'buff') G.ui.clearScreen();
    const carried = GM.rewardPending; GM.rewardPending = null;
    if (carried && GM.run) { GM.rewardPending = carried; GM.rewardIn(1400, carried); }
    boonAgain();
    G.buffs.emit('onAreaStart', {});
    GM.state = 'playing';
    G.ui.refreshWeapon(); G.ui.refreshItems(); GM.prepHeld();
    G.sfx.setAmbience(kind === 'boss' || kind === 'cursed' ? 1.4 : 1);
    // shaders + textures of the finished area, compiled in parallel behind a black screen (nothing runs or draws until it is ready)
    if (G.Warm && G.Warm.worldAsync) {
      const Wm = G.Warm; // (kept to its end)
      const fade = document.getElementById('fade'), had = fade.classList.contains('on');
      fade.classList.add('on', 'ld'); GM._warming = true;
      // (how far it is, told on the black once it lasts: css #fade-ld)
      const say = document.getElementById('fade-pct'), pct = (k) => { if (say) { say.textContent = Math.floor(k * 100) + '%'; say.parentNode.style.setProperty('--k', k.toFixed(3)); } }; let from = 0, kit = null, ready = null; const t0 = performance.now();
      pct(0); Wm.tell = (k) => pct(from + (1 - from) * k);
      // (what turns up later in the area, as samples: their shaders made now with the rest; the compile is started at once, so they leave at once)
      const shaders = () => {
        if (G.world !== w) return GM._warmR === ready ? null : GM._warmR; // (another area entered meanwhile: its own black, waited for)
        // (whatever fails is made in play: the samples - one of every foe - never stay in the area, and the black always lifts)
        try { kit = Wm.kit ? Wm.kit() : null; if (kit) G.scene.add(kit); return Wm.worldAsync(Math.max(6000, t0 + 15000 - performance.now())); } catch (e) { console.error(e); return null; } finally { if (kit) G.scene.remove(kit); }
      };
      // (first what the start left for later and this area may need: the bodies of the field's foes, and in a run's first area some more. warmup.js W.later)
      const left = Wm.later ? Wm.later.area(w, (k) => { from = 0.45 * k; pct(from); }) : null;
      ready = GM._warmR = left ? left.then(shaders) : shaders();
      // (and, while the drivers compile, where the gates' signs will hang and their faces: areas.js prepClear - they held the clear's frame)
      const prep = G.Areas.prepClear ? G.Areas.prepClear(w) : null;
      // (waited for to its end - 15 s at most - and not begun with some of it left for the fight: the first area of a field makes the most)
      GM._warmP = Promise.all([ready, prep, G.AutoQ ? G.AutoQ.warm() : null]).catch((e) => console.error(e)).then(() => { /* (whatever failed is made in play: never left black) */ if (G.world === w) firstFrameAhead(); GM._warming = false; Wm.tell = null; fade.classList.remove('ld'); if (!had) fade.classList.remove('on'); if (kit) Wm.kitGone(kit); });
    } else { if (G.Warm) G.Warm.world(); if (G.Areas.prepClear) G.Areas.prepClear(w); }
  };
  // What the first frame after an area's fade did for the first time, done while it is still black (the end of enterArea's warm-up):
  // the sound set for the new place (indoors / out: audio.js applySet, with the guns' shots readied for it - the first sound of the area
  // did it, in that frame), and the HUD written and laid out once (ui.js update / layoutCenter: the first frame read the layout of the
  // whole HUD, built while it was black, and waited on it). The first frame of play held the page some 0.15 - 0.3 s with them.
  function firstFrameAhead() {
    try { if (G.sfx && G.sfx.applySet) G.sfx.applySet(); } catch (e) { /* readied at the first sound */ }
    try { if (GM.run && P.weapons && G.ui.update) { G.ui.update(0); if (G.ui.layoutCenter) G.ui.layoutCenter(); void document.body.offsetHeight; } } catch (e) { /* laid out in the first frame */ }
    // (stopped before its first frame, the pointer let go in the black: the eye and the gun are put in their places, or the stopped picture is the last place's eye with the gun in its face)
    try { if (GM.run && P.weapons && (GM.state === 'paused' || GM.state === 'resuming')) { P.update(1 / 240); G.weapons.update(1 / 240); } } catch (e) { /* put there in the first frame */ }
  }
  function layoutName(l) { return { courtyard: '中庭', halls: '大回廊', chasm: '大裂谷', terrace: '段丘', crypt: '納骨堂' }[l] || '遺構'; }

  // ---------------- objectives ----------------
  GM.setupObjective = function (n, variant) {
    const r = GM.arng;
    GM.clearMarkers();
    // a little tougher than the plain numbers, to make up for gear and buffs
    const tough = Math.min(1.3, 1.14 + n * 0.006), harsh = Math.min(1.18, 1.06 + n * 0.005);
    // the elite hunt: no waves, its few great foes wait about the area from the start (hunt.js)
    if (variant === 'elite') { GM.areaMods.hp *= tough; GM.areaMods.dmg *= harsh; GM.mimicT = -1; G.Hunt.setup(n); return; }
    let pick = n === 1 ? 'exterminate' : r.weighted(['exterminate', 'survive', 'hunt', 'ritual'], () => 1);
    if (variant === 'cursed' || variant === 'vault') pick = 'exterminate';
    // ---- wave plan: at most 3 waves; the number of foes follows a total-HP budget (see wavePlan) ----
    const waves = GM.wavePlan(n, variant, pick);
    const total = waves.reduce((s, w) => s + w.n, 0);
    const O = GM.objective = { kind: pick, killed: 0, total, spawned: 0, waves, wave: 0, waveT: 1.2, waveAlive: 0 };
    GM.areaMods.hp *= tough * (1 + (waves.overflow || 0) * 0.07);
    GM.areaMods.dmg *= harsh;
    GM.spawnT = 0.5;
    // display: a main line (what to do + overall count), a small sub-line (wave / hints) and a segmented gauge.
    // the gauge always shows progress toward CLEARING the area, so it is full exactly when the area clears.
    const wavePips = () => O.waves.length > 1 ? `<span class="wv">第${Math.max(1, O.wave)}波/${O.waves.length}</span>` : '';
    const waveSegs = () => O.waves.map((wv, i) => ({ w: wv.n, k: i < O.wave - 1 ? 1 : i === O.wave - 1 ? (O.waveSize ? O.waveKilled / O.waveSize : 0) : 0, cur: i === O.wave - 1 }));
    const waveLeft = () => Math.max(0, (O.waveSize || 0) - (O.waveKilled || 0));
    if (pick === 'exterminate') {
      O.title = variant === 'vault' ? '宝物庫の守護者' : variant === 'cursed' ? '呪われた殲滅戦' : '殲滅'; O.icon = variant === 'cursed' ? '☠️' : '⚔️';
      O.text = () => `全ての敵を倒せ — 撃破 <b>${Math.min(O.killed, O.total)}/${O.total}</b>`;
      O.sub = () => O.wave === 0 ? '敵が現れる…' : O.waves.length <= 1 ? `残り <b>${waveLeft()}</b>体` : waveLeft() === 0 && O.wave < O.waves.length ? `${wavePips()} 次の波が来る…` : `${wavePips()} この波の残り <b>${waveLeft()}</b>体${O.wave < O.waves.length ? '・全滅させると次の波' : '・最後の波'}`;
      O.segs = waveSegs;
      O.progress = () => Math.min(1, O.killed / Math.max(1, O.total));
    } else if (pick === 'survive') {
      O.title = '生存'; O.icon = '⏳'; O.dur = 30 + Math.min(15, n * 0.8); O.t = 0;
      O.text = () => `生き延びろ — 残り <b>${Math.ceil(Math.max(0, O.dur - O.t))}</b>秒`;
      O.sub = () => `${wavePips()} 敵は倒さなくてもよい`;
      O.progress = () => Math.min(1, O.t / O.dur);
    } else if (pick === 'hunt') {
      O.title = '狩猟'; O.icon = '🎯';
      O.targets = waves.reduce((s, w) => s + (w.target || 0), 0); O.marked = 0; O.markKilled = 0;
      const mk = () => '★標的';
      O.text = () => `${mk()}を倒せ — <b>${O.markKilled}/${O.targets}</b>`;
      O.sub = () => {
        const alive = G.enemies.list.filter((e) => e.alive && e.marked).length;
        const nextT = O.waves.findIndex((wv, i) => i >= O.wave && wv.target);
        const hint = alive ? `${mk()}が出現中（頭上に★）` : nextT >= 0 ? `${mk()}は第${nextT + 1}波で現れる・まず今の波を倒せ` : '';
        return `${wavePips()} ${hint}${alive || nextT < 0 ? '・ほかの敵は倒さなくてもよい' : ''}`;
      };
      // one segment per target; a living target fills as its HP drops
      O.segs = () => {
        const live = G.enemies.list.filter((e) => e.alive && e.marked);
        return Array.from({ length: O.targets }, (_, i) => {
          if (i < O.markKilled) return { w: 1, k: 1 };
          const e = live[i - O.markKilled];
          return { w: 1, k: e ? U.clamp(1 - e.hp / Math.max(1, e.maxHp), 0, 0.99) : 0, cur: !!e };
        });
      };
      O.progress = () => O.markKilled / Math.max(1, O.targets);
    } else {
      O.title = '儀式'; O.icon = '🕯️'; O.altars = [];
      const w = G.world;
      for (let i = 0; i < 3; i++) {
        const c = w.randomOpenCell(r, (x, z, idx) => w.reachMask && w.reachMask[idx] && Math.hypot(x - w.spawn.x, z - w.spawn.z) > 14 && O.altars.every((a) => Math.hypot(a.x - x, a.z - z) > 14));
        if (!c) continue;
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.0, 48), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(c.x, c.y + 0.05, c.z); w.group.add(ring);
        const fill = new THREE.Mesh(new THREE.CircleGeometry(2.6, 48), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        fill.rotation.x = -Math.PI / 2; fill.position.set(c.x, c.y + 0.04, c.z); fill.scale.setScalar(0.01); w.group.add(fill);
        for (const k of [1 / 3, 2 / 3]) { const t = new THREE.Mesh(new THREE.RingGeometry(2.6 * k - 0.06, 2.6 * k + 0.06, 48), new THREE.MeshBasicMaterial({ color: 0xffd090, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); t.rotation.x = -Math.PI / 2; t.position.set(c.x, c.y + 0.045, c.z); w.group.add(t); (ring.userData.ticks || (ring.userData.ticks = [])).push(t); }
        const light = { pos: V(c.x, c.y + 1, c.z), color: '#ffa040', intensity: 8, range: 10, flame: 0, emit: false, ph: 0, prio: 1.3, steady: true };
        w.lightSources.push(light);
        // a pillar of light that can be seen from anywhere in the area while the altar is unfinished
        const beam = new THREE.Group(); beam.position.set(c.x, c.y, c.z);
        const bm = (r0, r1, op) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, 36, 24, 1, true), G.fx.shaftMat(0xffb050)); m.material.opacity = op; return m; };
        const b1 = bm(0.5, 1.6, 0.1), b2 = bm(0.18, 0.5, 0.22); b1.position.y = b2.position.y = 18; beam.add(b1); beam.add(b2); w.group.add(beam);
        O.altars.push({ x: c.x, y: c.y, z: c.z, p: 0, done: false, ring, fill, beam, light });
      }
      O.text = () => `祭壇で詠唱せよ — <b>${O.altars.filter((a) => a.done).length}/${O.altars.length}</b>`;
      O.sub = () => '光の柱の円に立ち続けろ・敵は無視してよい';
      O.segs = () => O.altars.map((a) => ({ w: 1, k: a.done ? 1 : a.p, cur: !a.done && a.p > 0, ticks: 3, lock: a.done ? 1 : a.lock || 0 }));
      O.progress = () => O.altars.reduce((s, a) => s + (a.done ? 1 : a.p), 0) / Math.max(1, O.altars.length);
    }
    // golden mimic bonus
    if (n >= 2 && r.chance(0.14)) GM.mimicT = r.range(8, 25); else GM.mimicT = -1;
  };
  // Each entry: { n: foes in the wave, target: marked/champion foes among them }
  // Area size: see GM.CAP_BY_STAGE (3 foes in stage 1, rising to 10 from stage 10 on).
  // The number of waves follows the count and the objective (a small fight is a single wave).
  // total foes per area by stage (5 areas each): 1→3, 2-3→4, 4-5→5, 6→6, 7→7, 8→8, 9→9, 10+→10
  GM.CAP_BY_STAGE = [3, 4, 4, 5, 5, 6, 7, 8, 9, 10];
  GM.enemyCap = (n) => G.Run.cap(n);
  const splitN = (total, k) => { const out = []; let left = total; for (let i = 0; i < k; i++) { const v = Math.round(left / (k - i)); out.push(v); left -= v; } return out.sort((a, b) => a - b); };
  // How many foes an area brings is limited by their combined toughness, not by a head count: the budget is a number of "average foes
  // of this depth" (x1.8 the old head count), and every foe drawn costs its own HP (a hound 0.55, an ogre 2.6, an abyss golem 8).
  // Weak packs therefore come in bigger numbers, heavy hitters in small ones, and the area never gets more HP to chew through than planned.
  GM.FOE_MAX = 18; // hard ceiling per area (performance)
  GM.foeWeight = (def) => def.hp / 100;
  // the budget of an area of depth n, in average foes' weights (GM.foeWeight): what the waves are drawn against, and what the elite
  // hunt's great foes share between them (hunt.js)
  GM.foeBudget = function (n, pool) {
    pool = pool || enemyPool(n);
    const cap = GM.enemyCap(n);
    const avgW = pool.reduce((s, p) => s + GM.foeWeight(p[0]) * p[1], 0) / Math.max(1e-6, pool.reduce((s, p) => s + p[1], 0));
    const mulE = 1 + G.Toll.stat('extraEnemies'); // curses / blessings that change how many foes come
    return { budget: cap * avgW * 1.8 * Math.max(0.4, mulE), cap, avgW, mulE };
  };
  // (what one player more adds to an area's foes, as a share of them: 0 alone - a shared game sets it, coop/host.js)
  GM.partyHp = () => 1;
  GM.wavePlan = function (n, variant, pick) {
    const r = GM.arng, pool = enemyPool(n), B = GM.foeBudget(n, pool), cap = B.cap, avgW = B.avgW, mulE = B.mulE;
    let budget = B.budget;
    const minN = Math.max(2, Math.round(cap * Math.max(0.5, Math.min(1, mulE))));
    const defs = []; let used = 0;
    while (defs.length < GM.FOE_MAX) {
      const d = r.weighted(pool, (p) => p[1])[0], w = GM.foeWeight(d);
      if (defs.length >= minN && used + w > budget) break;
      defs.push(d); used += w;
    }
    let overflow = 0; // what the ceiling kept out becomes extra toughness for the foes that did come
    if (defs.length >= GM.FOE_MAX && budget - used > avgW) overflow = Math.round((budget - used) / avgW);
    if (variant === 'cursed') for (let i = 0; i < 2 && defs.length < GM.FOE_MAX + 2; i++) defs.push(r.weighted(pool, (p) => p[1])[0]); // the cursed arena always brings more
    const total = defs.length;
    let plan;
    if (pick === 'ritual') plan = splitN(Math.max(3, total), 3).map((v) => ({ n: Math.max(1, v) }));
    else if (pick === 'survive') plan = splitN(total, total <= 6 ? 2 : 3).map((v) => ({ n: Math.max(1, v) }));
    else if (pick === 'hunt') {
      const targets = total >= 9 ? 2 : 1;
      const k = total <= 7 ? 2 : 3;
      plan = splitN(total, k).map((v) => ({ n: Math.max(1, v) }));
      // targets arrive with the later waves
      const last = plan[plan.length - 1]; last.target = targets; last.n = Math.max(last.n, targets);
    } else {
      const k = variant === 'cursed' ? 3 : total <= 4 ? 1 : total <= 9 ? 2 : 3;
      plan = splitN(total, k).map((v) => ({ n: Math.max(1, v) }));
    }
    // hand the drawn kinds out wave by wave (the marked foes of a hunt take the toughest ones left)
    let at = 0;
    for (const wv of plan) { wv.defs = []; for (let i = 0; i < wv.n; i++) wv.defs.push(defs[at++ % defs.length]); }
    plan.overflow = overflow;
    return plan;
  };
  GM.startWave = function () {
    const O = GM.objective; if (!O || !O.waves) return;
    const wv = O.waves[O.wave]; if (!wv) return;
    O.wave++;
    O.waveSize = 0; O.waveKilled = 0;
    let tg = wv.target || 0;
    for (let i = 0; i < wv.n; i++) {
      const isT = tg > 0;
      const e = GM.spawnEnemy({ wave: true, elite: isT, mark: isT, def: wv.defs && wv.defs[i] });
      // (no ground for a target just now: owed, set down as soon as there is some - updateObjective. Let go, the hunt could never be finished)
      if (!e && isT) { tg--; (O.owed || (O.owed = [])).push((wv.defs && wv.defs[i] && wv.defs[i].id) || ''); }
      if (!e) continue;
      e.waveFoe = true; e.waveNo = O.wave; O.spawned++; O.waveSize++;
      if (isT) { tg--; O.marked++; GM.targetCue(false, e.def.name); }
    }
    if (O.wave > 1) G.buffs.emit('onWave', { wave: O.wave });
    GM.waveCue(O.kind, O.wave, O.waves.length);
  };
  // what a wave's coming says and sounds like (also played on a screen that does not run the waves itself)
  GM.waveCue = function (kind, wave, count) {
    if (kind === 'ritual') { if (wave > 1) { G.ui.feed('🕯️ 儀式に呼応して魔物が這い出た', 'big'); G.ui.banner(`第${wave}波`, '— 儀式に呼応して魔物が這い出る —'); } }
    else if (count > 1) { G.ui.feed(`⚔️ 第${wave}波/${count}`, 'big'); if (wave > 1) G.ui.banner(`第${wave}波/${count}`, wave === count ? '— 最後の波 —' : '— 次の波が現れた —'); }
    // (a survival fight begins with a heading and a cue of its own: its clock, not its foes, ends it - survclock.js)
    const O = GM.objective;
    if (kind === 'survive' && wave === 1 && G.SurvClock && O && O.dur > 0) { G.SurvClock.start(O.dur); return; }
    G.sfx.bell && G.sfx.bell();
  };
  GM.targetCue = function (champion, name) { G.ui.toast(`${champion ? '👑' : '🎯'} 標的出現：${name}`, 'warn'); };
  function enemyPool(n, biomeKey) {
    const B = biomeKey || G.world.biome;
    const fav = { grave: ['skeleton', 'hound', 'bat', 'wraith', 'gargoyle'], gate: ['skeleton', 'imp', 'spider', 'shaman', 'gargoyle'], halls: ['golem', 'mantis', 'brute', 'shaman', 'spider'], ruin: ['wraith', 'golem', 'worm', 'mantis', 'brute'], spire: ['wraith', 'gargoyle', 'skeleton', 'mantis', 'bat'], plant: ['golem', 'beetle', 'spider', 'brute', 'bat'], abyss: ['wraith', 'shaman', 'golem', 'mantis'], catacombs: ['skeleton', 'spider', 'wraith', 'slime', 'bat'], flooded: ['slime', 'worm', 'spider', 'mushroom', 'wraith'], forge: ['imp', 'golem', 'brute'], frozen: ['wraith', 'gargoyle', 'golem', 'mantis', 'skeleton'], temple: ['spider', 'mantis', 'mushroom'], ruins: ['brute', 'mantis', 'skeleton', 'worm'], sky: ['gargoyle', 'bat', 'wraith', 'golem'], void: ['wraith', 'gargoyle', 'imp', 'slime'], bloodmoon: ['skeleton', 'bat', 'brute', 'wraith'], hamlet: ['hound', 'skeleton', 'bat', 'slime', 'wraith'], battlefield: ['skeleton', 'hound', 'brute', 'wraith', 'bat'], shaft: ['bat', 'gargoyle', 'skeleton', 'spider', 'wraith'], mine: ['worm', 'spider', 'golem', 'bat', 'beetle'], pillars: ['wraith', 'gargoyle', 'mantis', 'shaman', 'bat'], dusk: ['gargoyle', 'imp', 'bat', 'beetle', 'skeleton'], castle: ['skeleton', 'gargoyle', 'brute', 'shaman', 'hound'], foundry: ['golem', 'imp', 'brute', 'beetle', 'gargoyle'], sanctum: ['gargoyle', 'wraith', 'shaman', 'mantis', 'bat'], mall: ['skeleton', 'hound', 'spider', 'slime', 'brute'], backroom: ['mushroom', 'wraith', 'slime', 'spider', 'mantis'] }[B] || [];
    fav.fightpit = ['skeleton', 'hound', 'brute', 'gargoyle', 'mantis'];
    fav.library = ['wraith', 'skeleton', 'spider', 'gargoyle', 'bat'];
    const vfav = { frozen: 'frost', foundry: 'fire', flooded: 'tide', castle: 'shadow', sanctum: 'storm' }[B]; // (the new fields lean on one kind of the 10 variants)
    const k = Math.floor((Math.max(1, G.Run.depthArea(n)) - 1) / 5); // which foes have appeared by this depth
    const roof = G.Run.FOE_H[B]; // (a ceiling close overhead: none that flies, none too tall to stand under it)
    const dn = Math.max(1, G.Run.depthArea(n));
    // (a field's own foes, fieldfoes.js, come only in that field, and often: FIELD_SHARE below - and from the first area the field is
    // drawn at, in any difficulty: the depth a kind waits for, unlockK, is not asked of them, or a field met shallow would have none.
    // Their variants, fieldvars.js, do wait for theirs)
    const pool = G.ENEMIES.filter((e) => !e.special && (!e.fields || e.fields.includes(B)) && !(roof && !e.fields && (e.flyer || e.h > roof)) && ((e.fields && !e.base) || (e.unlockK ?? 0) <= k) && !(e.fromArea > dn)).map((e) => [e, (e.variant === 'normal' || e.variant === 'field' ? 3 : e.variant === 'abyss' ? 0.5 : 1.4) * (fav.includes(e.plan) ? 2 : 1) * (vfav && e.variant === vfav ? 1.8 : 1) * ((e.unlockK ?? 0) === k && k > 0 ? 1.5 : 1)]);
    // The field's own foes are a set part of what comes, at any depth: both of its two there, two in five; only one of them there
    // yet, one in four. (Their weight alone thinned out as the depth brought more kinds in - a third of the foes on the surface,
    // a few in a hundred further down.) Between the two, and among the others, the weights above stand as they are.
    // (One foe and its variants count as one here: they share out among themselves the weight the plain one has alone.)
    const own = pool.filter((q) => q[0].fields), rest = pool.length - own.length, kin = new Map(), kinOf = (q) => q[0].base || q[0].id;
    for (const q of own) { const s = kin.get(kinOf(q)) || { one: 0, all: 0 }; s.all += q[1]; if (!q[0].base) s.one = q[1]; kin.set(kinOf(q), s); }
    for (const q of own) { const s = kin.get(kinOf(q)); q[1] *= s.one / s.all; }
    if (own.length && rest) {
      const share = kin.size > 1 ? FIELD_SHARE[1] : FIELD_SHARE[0], so = own.reduce((a, q) => a + q[1], 0), sr = pool.reduce((a, q) => a + q[1], 0) - so;
      const mul = (share / (1 - share)) * sr / so;
      for (const q of own) q[1] *= mul;
    }
    return pool;
  }
  const FIELD_SHARE = [0.25, 0.4]; // (one of the field's own foes there / both)
  GM.enemyPool = function (n, biomeKey) { return enemyPool(n, biomeKey);
  }
  // where one gets to on foot now, from where you come in and from where anyone who is up stands (world.js waysFrom): asked once for all that
  // come in at one moment
  let wyW = null, wyT = -1, wyM = null;
  function waysNow(w) {
    if (!w.nf || !w.waysFrom) return null;
    if (wyW !== w || wyT !== GM.time) { wyW = w; wyT = GM.time; wyM = w.waysFrom(G.Unstuck ? G.Unstuck.standing().map((q) => q.pos) : [P.pos]); }
    return wyM;
  }
  GM.spawnEnemy = function (opts) {
    opts = opts || {};
    const w = G.world, r = GM.arng, n = GM.area;
    const pool = enemyPool(n);
    const def = opts.def || r.weighted(pool, (p) => p[1])[0];
    // opts.at: a fixed spot (a spawn grave) instead of a random open cell
    // (a walker: only where one gets to on foot as the ground is at this moment, whatever the area's own word for it, reachMask, says)
    const ways = def.flyer || opts.at ? null : waysNow(w);
    const open = (x, z, idx) => (!w.reachMask || w.reachMask[idx]) && (!ways || ways.some((r) => r[idx])) && !(G.Arrival && G.Arrival.near(x, z, 8)) && Math.hypot(x - P.pos.x, z - P.pos.z) > (opts.near ? 10 : opts.wave ? 13 : 17) && Math.hypot(x - P.pos.x, z - P.pos.z) < (opts.wave ? 40 : 60);
    const fit = G.enemies.fits(def, opts.scale); // (a tall one: where its whole height fits; nowhere such, anywhere open)
    const c = opts.at ? { x: opts.at.x, y: opts.at.y, z: opts.at.z } : (fit && w.randomOpenCell(r, (x, z, idx) => open(x, z, idx) && fit(x, z, idx))) || w.randomOpenCell(r, open);
    if (!c) return null;
    const pos = V(c.x, c.y + (def.flyer ? (opts.at ? 1.4 : 3) : 0), c.z);
    const mods = GM.areaMods || { hp: 1, dmg: 1 };
    // (opts.lv / hpMul / scale / dmgMul: a foe made to measure - the elite hunt's, hunt.js - not rolled as an elite)
    const elite = !opts.lv && (opts.elite || r.chance(Math.min(0.24, Math.max(0, n - 2) * 0.016) + (GM.stage === 'cursed' ? 0.3 : 0)));
    const lvl = opts.lv || G.Run.enemyLv(n) + r.int(0, 1) + (elite ? 2 : 0);
    const cyc = G.bosses.cycleOf(n);
    const e = G.enemies.spawn(def, lvl, pos, { elite, hpMul: opts.hpMul || mods.hp, scale: (opts.scale || 1) * (1 + 0.08 * Math.min(3, cyc)) });
    if (cyc > 0) GM.applyCycleVariant(e, cyc);
    e.dmg *= mods.dmg * (opts.dmgMul || 1);
    // curse-empowered foes (cursed arena / curses that strengthen enemies) wear a violet aura
    if (mods.cursed || G.Toll.stat('enemyDmg') > 0 || G.Toll.stat('enemyHp') > 0) { e.cursed = true; e.makeCurseRing(0x9a30ff); }
    if (mods.cursed && GM.stage === 'cursed') e.speed *= 1.12; // the arena's curse also quickens them
    if (opts.mark) { e.marked = true; e.markTarget && e.markTarget(false); }
    if (opts.grave) { e.graveSpawn = true; e.ignoreCount = true; } // raised by a spawn grave: outside the cap, the waves and the kill target
    G.Depth.onSpawn(e, opts);
    // shock resistance vs. the pile driver: appears from area 16, with levels I–III deeper down
    const dn = G.Run.depthArea(n);
    if (dn >= 16 && !opts.noMut && Math.random() < Math.min(0.7, (dn - 15) * 0.028)) {
      e.pileRes = 1 + (dn >= 28 && Math.random() < 0.55 ? 1 : 0); if (e.pileRes === 2 && dn >= 42 && Math.random() < 0.5) e.pileRes = 3;
      G.save.mark('items', 'mut_pileres');
    }
    return e;
  };
  // after area 50 the same monsters return in deeper colours with new names
  GM.applyCycleVariant = function (e, cyc) {
    e.def = Object.assign({}, e.def, { name: G.bosses.cyclePrefix(cyc) + e.def.name });
    e.cycle = cyc;
    const hue = G.bosses.cycleHue(cyc), M = e.model && e.model.M;
    if (!M) return;
    for (const m of M.all) {
      if (m === M.eye) { m.emissive.setHSL(hue, 1, 0.55); continue; }
      if (m.color) m.color.offsetHSL(hue, 0.06, -0.03);
      if (m.emissive && m.emissive.getHex()) m.emissive.offsetHSL(hue, 0.1, 0);
    }
  };
  // split-offs belong to their parent's wave: they extend that wave's gauge (but not the area kill target)
  GM.onChildSpawn = function (parent, child) {
    const O = GM.objective;
    if (!O || !parent.waveNo) return;
    child.waveNo = parent.waveNo;
    if (parent.waveNo === O.wave) O.waveSize = (O.waveSize || 0) + 1;
  };
  GM.onEnemyKilled = function (e) {
    if (e.boss || e.graveSpawn) return;
    GM.areaKills++;
    const O = GM.objective;
    if (e.def.id === 'mimic_gold') {
      const v = Math.round(G.Run.income(160 + GM.area * 25));
      G.combat.coins(v, e.centerPos());
      G.ui.feed(`💰 黄金のミミック撃破！ +${v}`, 'big');
      if (Math.random() < 0.6) { const it = U.pick(G.ITEMS.filter((i) => i.rarity !== 'legendary' && i.rarity !== 'mythic')); if (P.addItem(it.id, 1)) { G.ui.toast(`${it.icon} ${it.name} を入手`, 'good'); G.ui.gain(it); } }
      return;
    }
    if (!O || GM.areaCleared) return;
    if (O.onKill) O.onKill(e); // (arena2.js: the clock and the count)
    if (O.kind === 'exterminate' && e.waveFoe) O.killed++;
    if (e.waveNo && e.waveNo === O.wave) O.waveKilled = (O.waveKilled || 0) + 1;
    if (O.kind === 'hunt' && e.marked) O.markKilled++;
  };
  // after a clear, anything hostile that is still (or again) standing fades away
  // ---- fights that drag on (hard / extra): hit-and-run chipping is not a way to win ----
  // after a grace period (longer for more foes, longer still for a guardian) the foes grow frantic: every `step` seconds the
  // "frenzy" level rises (max 10): +15% damage and +3% speed (cooldowns, attack tempo, projectiles) per level.
  GM.enrage = { lv: 0, t: 0, grace: 0, step: 20, dmg: 1, tm: 1, warned: false, on: false };
  GM.enrageReset = function () { Object.assign(GM.enrage, { lv: 0, t: 0, grace: 0, dmg: 1, tm: 1, warned: false, on: false }); };
  GM.updateEnrage = function (dt) {
    const E = GM.enrage, id = G.Run.cur.id, O = GM.objective;
    let on = false, grace = 0, step = 20;
    if ((id === 'hard' || id === 'extra') && !GM.areaCleared && GM.state === 'playing') {
      // combat areas only (guardian fights are not timed); the grace grows with the number of foes
      if (['combat', 'elite', 'cursed', 'vault'].includes(GM.stage) && O && O.waves && O.wave > 0) { on = true; grace = (150 + 15 * (O.foes || O.total || 6)) * (id === 'extra' ? 0.85 : 1); step = 25; }
    }
    if (on && G.Arrival && G.Arrival.holding()) on = false; // (nobody out of the lift chamber yet: the fight has not begun, arrival.js)
    E.on = on;
    if (!on) { if (E.lv && GM.areaCleared) GM.enrageReset(); return; }
    E.t += dt; E.grace = grace; E.step = step;
    const lv = E.t > grace ? Math.min(10, 1 + Math.floor((E.t - grace) / step)) : 0;
    if (lv > E.lv) {
      E.lv = lv; E.dmg = 1 + 0.15 * lv; E.tm = 1 + 0.03 * lv;
      GM.enrageCue(lv);
    } else GM.enrageWarn(lv);
  };
  // what the frenzy says: when it rises, and once, 20 s before it first does (also on a screen whose clock is kept elsewhere)
  GM.enrageCue = function (lv) {
    G.ui.toast(`🔥 戦いが長引いている — 敵が激化した（激化 Lv${lv}：被ダメージ+${Math.round(0.15 * lv * 100)}% 敵の動き+${Math.round(0.03 * lv * 100)}%）`, 'warn');
    G.sfx.heartbeat && G.sfx.heartbeat(1);
  };
  GM.enrageWarn = function (lv) {
    const E = GM.enrage;
    if (!E.warned && E.t > E.grace - 20 && !(lv === undefined ? E.lv : lv)) { E.warned = true; G.ui.toastSmall('⏳ 戦いが長引くと敵が激化する'); }
  };
  function sweepCleared() {
    if (!GM.clearSweep || !GM.areaCleared) return;
    for (const e of G.enemies.list) {
      if (!e.alive || e.custom || e.ally || e.isTarget || e.graveSpawn || e.ordeal || e.def.id === 'mimic_gold' || e.def.id === 'mimic_trap') continue; // a mimic that bit after the clear is a fight you chose
      G.fx.smoke(e.centerPos(), 6, 1, 0x1a1412, 1, 1);
      e.noReward = true; e.alive = false; e.dying = false; e.remove && e.remove();
    }
  }
  // boss arenas: standing on anything high (pillar tops, walls, towers) is standing in fire
  // standing in fire raises the burn level every 0.5s with no cap (damage grows with it); stepping off cools it fast
  // (its name on screen, apart from the burning status: one string)
  const HIGH_FIRE = '熱気';
  let fireT = 0, fireTick = 0, fireWarnT = 0, fireLv = 0, fireCool = 0, fireEl = null;
  function updateHighFire(dt) {
    const w = G.world;
    let on = false;
    if (w && !P.dead && (w.fireY || (w.fireRects && w.fireRects.length)) && P.grounded) {
      if (w.isBoss && w.fireY && P.pos.y >= w.fireY && P.pos.z < w.fireZ) on = true;
      else if (w.fireRects) for (const r of w.fireRects) if (P.pos.x > r.x0 - 0.3 && P.pos.x < r.x1 + 0.3 && P.pos.z > r.z0 - 0.3 && P.pos.z < r.z1 + 0.3 && Math.abs(P.pos.y - r.y) < 0.6) { on = true; break; }
    }
    if (!fireEl) { fireEl = document.createElement('div'); fireEl.id = 'fire-lv'; document.body.appendChild(fireEl); }
    if (!on) {
      fireT = 0;
      if (fireLv > 0) { fireCool -= dt; if (fireCool <= 0) { fireCool = 0.35; fireLv--; } }
      fireEl.classList.toggle('on', fireLv > 0); if (fireLv > 0) fireEl.textContent = `🔥 ${HIGH_FIRE} ${['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ'][fireLv] || 'Lv' + fireLv}`;
      return;
    }
    fireT += dt; fireTick -= dt; fireWarnT -= dt; fireCool = 0.35;
    for (let n = spawnN(dt * (30 + fireLv * 6)); n > 0; n--) G.fx.flameLick(P.pos.x + U.rand(-0.5, 0.5), P.pos.y + 0.05, P.pos.z + U.rand(-0.5, 0.5), 1.2 + fireLv * 0.08);
    if (fireT < 0.25) return;
    if (fireWarnT <= 0) { fireWarnT = 4; G.ui.toast('🔥 高所は炎に包まれている！ 降りろ！', 'warn'); }
    if (fireTick <= 0) { fireTick = 0.5; fireLv++; G.combat.damagePlayer((4 + GM.area * 0.25) * (1 + (fireLv - 1) * 0.5), { src: 'aoe', elem: 'fire', pos: P.pos.clone(), cause: HIGH_FIRE, tick: true }); }
    fireEl.classList.add('on'); fireEl.textContent = `🔥 ${HIGH_FIRE} ${['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ'][fireLv] || 'Lv' + fireLv}`;
    fireEl.style.setProperty('--h', Math.max(0, 40 - fireLv * 4));
  }
  // small reminder under the crosshair while a double jump is available in mid-air (needs the 二段ジャンプ perk)
  let airJumpEl = null, airJumpT = 0, airJumpKey = null;
  function updateAirJumpHint(dt) {
    const can = P.stats.maxJumps > 1 && !P.dead && GM.state === 'playing' && !P.grounded && P.coyote <= 0 && P.jumps < P.stats.maxJumps && P.grapple.state !== 'attached' && !P.pileState && !P.mantle && !(P.dragT > 0);
    airJumpT = can ? airJumpT + dt : 0;
    const on = airJumpT > (P.jumps >= 1 ? 0.04 : 0.25); // right after a jump of your own; a little later when you merely step off a ledge
    if (!airJumpEl) { if (!on) return; airJumpEl = document.createElement('div'); airJumpEl.id = 'airjump-hint'; (G.ui.el && G.ui.el.hud || document.body).appendChild(airJumpEl); }
    const key = G.K('jump');
    if (key !== airJumpKey) { airJumpKey = key; airJumpEl.innerHTML = `<kbd>${U.esc(key)}</kbd>で二段ジャンプ`; }
    airJumpEl.classList.toggle('on', on);
  }
  const WAVE_STAGES = new Set(['combat', 'elite', 'cursed', 'vault']); // (the stages with foes to beat: updateObjective - all in waves but the elite hunt's)
  function updateObjective(dt) {
    sweepCleared();
    const O = GM.objective;
    if (O && O.tick) return O.tick(dt); // (a fight that runs itself: arena2.js)
    if (O && O.tutorial) return G.Tutorial.update(dt); // (an objective run from elsewhere: its update is put in G.Tutorial - guide.js)
    if (!O || GM.areaCleared || !WAVE_STAGES.has(GM.stage)) return;
    const n = GM.area;
    const alive = G.enemies.aliveCount();
    GM.spawnT -= dt;
    // wave flow: the next wave arrives once the current one is down (survival waves also arrive on a timer)
    let hostile = 0; for (const e of G.enemies.list) if (e.alive && !e.boss && !e.ignoreCount && e.def.id !== 'mimic_gold') hostile++; // (counted, no list made)
    const moreWaves = O.wave < O.waves.length;
    if (moreWaves) {
      const due = O.kind === 'ritual' ? O.wave === 0 || O.altars.filter((a) => a.done).length >= O.wave
        : hostile === 0 || (O.kind === 'survive' && O.wave > 0 && O.t > O.dur * O.wave / O.waves.length);
      if (due) {
        O.waveT -= dt;
        if (O.waveT <= 0) { GM.startWave(); O.waveT = 1.6; }
      } else O.waveT = Math.max(O.waveT, O.wave === 0 ? 0.6 : O.kind === 'ritual' ? 0.8 : 1.6);
    }
    if (O.kind === 'exterminate') {
      if (!moreWaves && hostile === 0 && O.wave > 0) clearArea();
    } else if (O.kind === 'survive') {
      O.t += dt;
      // besides the waves, foes keep pouring in on a steady beat regardless of the area cap (only a hard safety ceiling for performance);
      // the clear stops it and wipes them all
      if (O.wave > 0 && O.t < O.dur - 0.5) {
        O.tickT = (O.tickT ?? 2.5) - dt;
        if (O.tickT <= 0) {
          O.tickT = Math.max(1.6, 3.6 - n * 0.03);
          if (hostile < 28) { const e = GM.spawnEnemy({ wave: true }); if (e) { e.waveFoe = true; O.spawned++; } }
        }
      }
      if (O.t >= O.dur) clearArea();
    } else if (O.kind === 'hunt') {
      const w0 = O.owed;
      if (w0 && w0.length && (O.owedT = (O.owedT || 0) + dt) > 1) {
        O.owedT = 0;
        const e = GM.spawnEnemy({ wave: true, elite: true, mark: true, def: G.ENEMY_BY_ID[w0[0]] });
        if (e) { w0.shift(); e.waveFoe = true; e.waveNo = O.wave; O.spawned++; O.waveSize++; O.marked++; GM.targetCue(false, e.def.name); }
      }
      // (every target set down and none of them left, one gone some other way than by a kill that was counted: the hunt is over all the same)
      if (!moreWaves && !(w0 && w0.length) && O.markKilled < O.targets && !G.enemies.list.some((e) => e.alive && e.marked)) { if ((O.goneT = (O.goneT || 0) + dt) > 5) O.markKilled = O.targets; } else O.goneT = 0;
      if (O.markKilled >= O.targets && !moreWaves) clearArea();
    } else if (O.kind === 'elite') {
      if (O.down >= O.placed && (O.placed > 0 || (G.Hunt.plan && G.Hunt.plan.done))) clearArea(); // (no ground for any of them: not an area without an end)
    } else if (O.kind === 'ritual') {
      const DUR = 8;
      let inAltar = null;
      for (const a of O.altars) {
        if (a.done) continue;
        // (self: this page's player stands in the circle, up - one who is down chants nothing. GM.altarOthers: someone besides stands in it,
        // a hook filled in from elsewhere - none in a game alone. The circle fills, sparks, glows and chants for anyone in it; the centre
        // ring with the time left and the chimes are only for the one who stands there)
        const self = !P.dead && Math.hypot(P.pos.x - a.x, P.pos.z - a.z) < 2.8 && Math.abs(P.pos.y - a.y) < 2;
        const inside = self || !!(GM.altarOthers && GM.altarOthers(a));
        if (inside) {
          if (self) inAltar = a;
          a.p = Math.min(1, a.p + dt / DUR);
          const lk = Math.floor(a.p * 3 + 1e-6) / 3;
          if (lk > (a.lock || 0) && a.p < 1) { a.lock = lk; if (self) G.sfx.ui('level'); G.fx.ring(V(a.x, a.y, a.z), 2.8 * lk, 0xffd080, 0.5); }
          for (let n = spawnN(dt * (20 + a.p * 40)); n > 0; n--) { const an = Math.random() * 6.28; G.fx.add.spawn(a.x + Math.cos(an) * 2.7, a.y + 0.1, a.z + Math.sin(an) * 2.7, 0, 2 + a.p * 3, 0, 0.8, 0.15, 0.02, 1.4, 0.8, 0.3, 1, -0.5, 0.5); }
          // chanting that speeds up and climbs as the rite nears completion
          a.chT = (a.chT || 0) - dt;
          if (a.chT <= 0) { a.chT = 0.55 - a.p * 0.33; G.sfx.chant ? G.sfx.chant(a.p, V(a.x, a.y + 1, a.z)) : G.sfx.crackle(P.pos); }
          if (self && a.p > 0.85 && !a.nearCue) { a.nearCue = true; G.sfx.ui('level'); }
        } else { a.lock = Math.max(a.lock || 0, Math.floor(a.p * 3 + 1e-6) / 3); a.p = Math.max(a.lock, a.p - dt / 30); if (a.p < 0.8) a.nearCue = false; }
        a.fill.scale.setScalar(Math.max(0.01, a.p));
        a.ring.material.opacity = 0.45 + Math.sin(GM.time * (4 + a.p * 8)) * 0.2 + (inside ? 0.3 : 0);
        if (a.beam) { const k = 0.75 + Math.sin(GM.time * 3 + a.x) * 0.25 + (inside ? 0.5 : 0); a.beam.children[0].material.opacity = 0.08 * k; a.beam.children[1].material.opacity = 0.18 * k; a.beam.rotation.y += dt * 0.4; }
        if (a.p >= 1) { GM.altarDone(a); G.sfx.ritualDone ? G.sfx.ritualDone(V(a.x, a.y + 1, a.z)) : G.sfx.bell(); G.ui.feed(`🕯️ 祭壇の儀式完了（${O.altars.filter((x) => x.done).length}/${O.altars.length}）`, 'big'); G.fx.ring(V(a.x, a.y, a.z), 4, 0xffd080, 0.8); G.fx.flash && G.fx.flash(V(a.x, a.y + 1.5, a.z), 0xffd080, 40, 0.3, 16); }
      }
      // centre gauge with the time left while standing in a circle
      if (inAltar) G.ui.holdRing(inAltar.p, 'pry', { center: `${((1 - inAltar.p) * DUR).toFixed(1)}s`, label: '詠唱中…', cls: 'ritual' });
      GM.ritualMarkers(O);
      if (O.altars.length && O.altars.every((a) => a.done)) clearArea();
      if (!O.altars.length) clearArea();
    }
    // golden mimic
    if (GM.mimicT > 0) {
      GM.mimicT -= dt;
      if (GM.mimicT <= 0) {
        const m = GM.spawnEnemy({ def: G.ENEMY_BY_ID.mimic_gold, near: true });
        if (m) { m.noReward = true; m.escapeT = 30; GM.mimic = m; G.ui.toast('💰 黄金のミミックが現れた！ 逃げられる前に倒せ！', 'good'); G.sfx.coins(6); }
      }
    }
    if (GM.mimic) {
      const m = GM.mimic;
      if (!m.alive) GM.mimic = null;
      else { m.escapeT -= dt; if (m.escapeT <= 0) { G.fx.smoke(m.centerPos(), 12, 1.2, 0x8a7a40, 1, 1); m.alive = false; m.remove(); GM.mimic = null; G.ui.toast('ミミックは逃げてしまった…', 'warn'); } }
    }
  }
  // a finished altar steps back: no pillar, dim green ring, weak light — clearly "done" at a glance
  GM.altarOthers = null; // (fn(altar) -> someone besides this page's player stands in that circle: see updateObjective)
  GM.altarDone = function (a) {
    a.done = true; a.p = 1;
    a.ring.material.color.set(0x70c080); a.ring.material.opacity = 0.22;
    a.fill.material.color.set(0x60a070); a.fill.material.opacity = 0.07; a.fill.scale.setScalar(1);
    if (a.beam) { a.beam.parent && a.beam.parent.remove(a.beam); a.beam = null; }
    for (const t of a.ring.userData.ticks || []) t.visible = false;
    if (a.light) { a.light.intensity = 1.5; a.light.color = '#80d090'; }
  };
  // on-screen markers pointing at unfinished altars (clamped to the screen edge when off-screen)
  GM.ritualMarkers = function (O) {
    let host = document.getElementById('obj-markers');
    if (!host) { host = document.createElement('div'); host.id = 'obj-markers'; G.ui.el.hud.appendChild(host); }
    const W = window.innerWidth, H = window.innerHeight, v = new THREE.Vector3();
    O.altars.forEach((a, i) => {
      let el = host.children[i];
      if (!el) { el = document.createElement('div'); el.className = 'om'; host.appendChild(el); }
      if (a.done || GM.areaCleared) { el.style.display = 'none'; return; }
      v.set(a.x, a.y + 2.2, a.z).project(camera);
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      const behind = v.z > 1;
      if (behind) { x = W - x; y = H - 40; }
      let off = behind || x < 30 || x > W - 30 || y < 60 || y > H - 60;
      if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 26, 20, null, el); x = c[0]; y = c[1]; off = off || c[2]; } // (clear of the HUD's columns and band)
      else { x = U.clamp(x, 30, W - 30); y = U.clamp(y, 60, H - 60); }
      const d = Math.round(Math.hypot(P.pos.x - a.x, P.pos.z - a.z));
      el.style.display = ''; el.style.transform = `translate(${x}px, ${y}px)`;
      el.classList.toggle('off', !!off); el.classList.toggle('prog', a.p > 0);
      const html = `<span>🕯️</span><b>${d}m</b>${a.p > 0 ? `<i style="width:${Math.round(a.p * 100)}%"></i>` : ''}`;
      if (el._h !== html) { el.innerHTML = html; el._h = html; }
    });
  };
  GM.clearMarkers = function () { const h = document.getElementById('obj-markers'); if (h) h.innerHTML = ''; };
  function clearArea(opts) {
    if (GM.areaCleared) return;
    if (opts === true) opts = { boss: true };
    opts = opts || {};
    const stage = GM.stage, bossKill = !!opts.boss;
    // (opts.noPay: the area stands cleared - its gates open, what is left of its foes gone - but nothing of the clear is paid, nor a boon
    // offered: for one coming into an area already cleared, who had its pay with the clear or was not there for it)
    const pay = !opts.noPay;
    GM.areaCleared = true; GM.clearSweep = true;
    const words = G.LastBlow && stage !== 'trial' ? G.LastBlow.clear(opts) : 0, w0 = G.world; // (the last foe's fall plays: the words come after it)
    G.Depth.liftDarkness();
    GM.clearMarkers();
    if (pay) {
    GM.run.areasCleared++;
    // the abyss hardens the survivor: a little permanent max HP per cleared area
    P.permMaxHp = (P.permMaxHp || 0) + 4; P.recalc();
    G.Rooms2.onAreaClear();
    }
    // what the fallen carried comes in now (haul.js): flying in, packed into the bag; what does not fit waits in a box by the gates
    if (G.Haul) { if (pay) G.Haul.pay(); else G.Haul.forfeit(); }
    // a guardian's fall teaches every skill and ultimate you carry: +1 level (the normal level, not mastery; Lv 15 is the cap)
    if (bossKill && pay) {
      const A = G.abilities, up = [];
      for (const s of P.skills) if (s && (s.lv || 0) < A.MAXLV) { s.lv = (s.lv || 0) + 1; s.maxCd = A.cdOf(s); up.push(s); }
      if (P.buffState.d_secondwind) P.buffState.d_secondwind.used = 0; // 不屈 (the boon): spent, it comes back with a guardian's fall
      if (up.length) setTimeout(() => { G.sfx.magic(P.pos, 'holy'); G.ui.toast(`📘 守護者の力でスキル・アルティメットが全て Lv+1（${up.map((s) => s.def.name + ' ' + A.lvText(s)).join('・')}）`, 'good'); }, 1000);
      // and the flask is full again, the HP with it (one who is down is not: js/flask.js)
      if (G.Flask) G.Flask.refill();
    }
    if (bossKill && pay && G.Run.revivesAllowed()) { P.revives++; setTimeout(() => G.ui.toast(`🪔 魂の灯火が1つ灯った（${P.revives}灯）`, 'good'), 1200); }
    const O = GM.objective; if (O) O.done = true;
    for (const e of G.enemies.list) if (e.alive && !e.boss && !e.isTarget && !e.ordeal && e.def.id !== 'mimic_gold' && e.def.id !== 'mimic_trap') { G.fx.smoke(e.centerPos(), 6, 1, 0x1a1412, 1, 1); e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0); }
    G.combat.collectAllPickups();
    const n = GM.area;
    const t = GM.time - GM.areaStartT;
    if (pay && !opts.noBase) {
      let base = bossKill ? 420 + n * 45 : 110 + n * 18;
      if (stage === 'cursed') base *= 2;
      if (stage === 'elite') base *= 1.4;
      G.combat.coins(Math.round(G.Run.income(base)), null, 'エリアクリア');
    }
    const par = 45 + (O && O.total ? O.total * 3 : 40);
    if (pay && !bossKill && stage !== 'trial' && t < par && !(O && O.noRush)) { const b = Math.round(G.Run.income((60 + n * 8) * (P.has('e_speedrun') ? 2 : 1))); setTimeout(() => { G.combat.coins(b, null, '速攻'); G.ui.feed(`⏱ 速攻ボーナス +${G.combat.coinsOf(b)}`, 'big'); }, 500); }
    const flawless = GM.areaDamage <= 0;
    if (pay && flawless && stage !== 'trial') { const b = Math.round(G.Run.income((80 + n * 10) * (P.has('e_flawless') ? 2 : 1))); setTimeout(() => { G.combat.coins(b, null, '無傷'); G.ui.feed(`🏅 無傷ボーナス +${G.combat.coinsOf(b)}`, 'big'); }, 900); }
    if (pay) G.buffs.emit('onAreaClear', { flawless, time: t });
    const say = () => {
      if (stage !== 'trial') G.ui.banner(bossKill && G.Run.isLast(GM.area) ? 'FALLEN' : 'AREA CLEAR', bossKill ? (G.Run.isLast(GM.area) ? '— 最後の守護者は倒れた —' : '— 守護者は倒れた —') : '— 次の道を選べ —');
      if (G.Areas.later) G.Areas.later(2, () => G.sfx.ui('clear')); else G.sfx.ui('clear'); // (a frame of its own: its first making took 20 ms of the clear's frame)
    };
    if (words) setTimeout(() => { if (G.world === w0 && !GM.transitioning) say(); }, words); else say();
    if (!(bossKill && G.Run.isLast(GM.area))) G.Areas.openGates(); // the last guardian ends the run: no road onward
    // (no mid-area save in the stall's 600 ms: one taken there came back to a cleared area with no stall - see GM.boonSoon)
    if (stage !== 'boss') { GM._shopDue = performance.now() + 2000; setTimeout(() => { G.Areas.spawnMiniShop(); GM._shopDue = 0; }, 600); }
    if (G.save.data.records.bestArea < n) G.save.data.records.bestArea = n;
    { const R = G.save.data.records, k = P.cls || 'soldier'; R.byClass = R.byClass || {}; const c = R.byClass[k] || (R.byClass[k] = { bestArea: 0, clears: {} }); if (c.bestArea < n) c.bestArea = n; } // the best per class too
    G.save.write();
    if (!pay) return;
    const sp = O && O.spoils ? O.spoils() : null; // (how many boons a fight of its own gives: arena2.js)
    const reward = opts.reward || (sp ? sp.reward : bossKill || stage === 'elite' ? 'boost' : stage === 'cursed' ? 'double' : stage === 'vault' ? 'none' : 'buff');
    if (reward === 'none') return;
    if (bossKill && G.Run.isLast(n)) return; // the run is over: the rift of light leads to the clear screen
    // a guardian's fall drops the 秘伝の書 where it fell (tome.js): its 秘伝 is chosen when it is picked up, apart from the boon below
    if (bossKill && G.Tome) { G.Tome.drop(GM._bossAt); GM._bossAt = null; }
    GM.rewardPending = { reward, boss: bossKill, n, k: sp ? sp.k : undefined, a: n }; // (a: the area it was won in - only there can its cards be put aside, GM.boonAway)
    GM.rewardIn(1000 + words); // (a second: long enough to see the gauge run down - ui.js UI.waits)
  }
  // the boon screen comes up of itself ms from now (rp: the reward it is for; none - the one pending then). The wait is shown under the
  // middle's card (ui.js UI.waits): the soonest it can come up - giveReward waits on a held banner too
  GM.rewardIn = function (ms, rp) {
    const now = performance.now();
    GM._rwDue = { rp: rp || GM.rewardPending, t0: now, at: now + ms };
    setTimeout(() => GM.giveReward(rp || GM.rewardPending), ms);
  };
  G.ui.waits.push(() => {
    const d = GM._rwDue, rp = GM.rewardPending;
    if (!rp || !d || d.rp !== rp || GM.transitioning || GM.boonAside(rp)) return null;
    const at = Math.max(d.at, G.ui.bannerHold || 0);
    return { key: 'boon', label: '加護の選択まで', at, total: at - d.t0 };
  });
  // a boon paid for at an event or a shrine, its screen up as the area changed (the others went on through the gate, co-op): the same cards again
  function boonAgain() {
    const up = GM._boonUp; if (!up) return;
    if (up.run !== GM.run) { GM._boonUp = null; return; }
    const go = () => {
      if (GM._boonUp !== up || up.run !== GM.run) return;
      if (GM.state !== 'playing' || GM.transitioning || (GM.rewardPending && !GM.boonAside(GM.rewardPending)) || P.dead || performance.now() < (G.ui.bannerHold || 0)) { setTimeout(go, 300); return; }
      up.show();
    };
    setTimeout(go, 1400);
  }
  GM.giveReward = function (rp) {
    if (!rp || GM.rewardPending !== rp && !GM._forceReward || GM.boonAside(rp)) return;
    // (the next of several comes up as the first one's screen closes, the pointer not caught again yet)
    if (!(GM.state === 'playing' || (rp.got && GM.state === 'resuming')) || GM.transitioning || performance.now() < (G.ui.bannerHold || 0)) { setTimeout(() => GM.giveReward(rp), 300); return; }
    // (a guardian's 秘伝 is no longer offered here: it is in the scroll it dropped, chosen when that is picked up - tome.js)
    // A reward of more than one boon (a cursed area's two, a feast's) keeps how many have been chosen, rp.got: what is left of it is the
    // reward still owed, so it goes along through a gate and into a save as one not opened yet does
    const { reward } = rp, nB = reward === 'double' ? 2 : reward === 'many' ? Math.max(1, rp.k | 0) : 1, i = (rp.got | 0) + 1;
    GM.offerBuffs(reward === 'boost' || (reward === 'double' && i === 2), {
      title: reward === 'double' ? `CURSED SPOILS (${i}/2)` : nB > 1 ? `SPOILS (${i}/${nB})` : undefined, head: reward === 'double' ? '呪いの地の報酬' : undefined, step: [i, nB],
      rp, rest: i < nB ? Object.assign({}, rp, { got: i, ar: undefined, sq: undefined, rolls: undefined }) : null,
    });
  };
  GM.clearArea = clearArea;
  GM.victory = function () {
    if (GM.won || P.dead) return;
    GM.won = true;
    if (G.Haul) G.Haul.settle();
    const R = G.Run, first = GM.run.dev ? false : R.markClear();
    if (G.Meta) G.Meta.award({ end: 'clear', first }); // 功績 (meta.js): shown on the clear screen
    const unlock = first && R.cur.id === 'hard' ? R.label({ id: 'extra', lv: 1 }) : first && R.cur.id === 'extra' && R.cur.lv < R.XMAX ? R.label({ id: 'extra', lv: R.cur.lv + 1 }) : null; // (the next one's own name: nightmare 1 after extra 5)
    GM.clearRun(); recordRun();
    GM.state = 'modal'; I.exitLock(); G.ui.showHud(false); G.ui.bossBar(null); GM.clearScreenFx();
    G.sfx.bell && G.sfx.bell(); G.sfx.ui('rare');
    G.ui.victory({ first, unlock });
  };
  GM.onBossDefeated = function (boss) {
    GM._bossAt = boss && boss.pos ? boss.pos.clone() : null; // (where it fell: its 秘伝の書 falls there, tome.js)
    if (G.Run.isLast(GM.area)) {
      // the run ends through the rift of light that opens now (rift.js), not by itself
      const spot = boss && boss.riftSpot ? boss.riftSpot() : G.world.arenaCenter.clone().setY(0);
      // (one lying down with the others still up - co-op - is got up again and leaves by it too)
      // (this hall's only: fallen with it and got up by a lantern, alone, you stand before the guardian again)
      const w0 = G.world;
      setTimeout(() => { if (G.world === w0 && GM.stage === 'boss' && (!P.dead || (GM.fallenWaits && GM.fallenWaits()))) G.Rift.open(spot, !!(boss && boss.def.id === 'sovereign')); }, 1800);
    }
    const c = G.world.arenaCenter, lastOne = G.Run.isLast(GM.area); // the last guardian ends the run: no chest, no road onward
    if (!lastOne) G.Props.chest(G.world, c.x, c.z, 0, 0, 3);
    if (boss && boss.baseDef && G.BOSS_BY_ID[boss.baseDef.id] && G.BOSS_BY_ID[boss.baseDef.id].final) {
      // the Abyss King: a hoard worthy of the deepest throne
      G.Props.chest(G.world, c.x - 5, c.z + 2, 0, 0.4, 3); G.Props.chest(G.world, c.x + 5, c.z + 2, 0, -0.4, 3);
      // (the two lanterns of the king: not where the run's lanterns do not grow - the extra depths, runplan.js revivesAllowed)
      const kingLanterns = G.Run.revivesAllowed();
      if (kingLanterns) P.revives += 2;
      G.combat.coins(3000 + GM.area * 60, c.clone().setY(1.5), '深淵の王');
      GM.run.kingsSlain = (GM.run.kingsSlain || 0) + 1;
      GM.startDawn();
      setTimeout(() => { if (kingLanterns) G.ui.toast('🪔🪔 魂の灯火が2つ灯った', 'good'); G.ui.banner(`第${GM.run.kingsSlain}の深淵を踏破`, '— だが、深淵はさらに深く続いている —'); }, 2500);
    }
    G.world.flushDeferred();
    if (!lastOne) G.ui.toast('🏆 守護者の秘宝箱が現れた！', 'good');
    clearArea({ boss: true });
  };
  // where a chest set down for the player goes: on the floor in front of them and in plain sight, the nearest to the middle of the view.
  // What they stand before - a merchant, the chest wheel, a wall - is often in the way straight ahead: then beside it, on their side of it,
  // never past it. Its front is turned to them. null: no such floor
  GM.chestSpot = function (tier) {
    const w = G.world, o = P.pos, yaw = P.yaw;
    const eye = V(o.x, o.y + 1.5, o.z), knee = V(o.x, o.y + 0.5, o.z), L = [];
    for (let k = 0; k <= 8; k++) for (const s of k ? [1, -1] : [1]) for (const d of [2.2, 1.9, 1.6, 2.6, 3, 3.5, 4]) L.push([yaw + s * k * 0.17, d, k * 0.2 + (d > 2.2 ? d - 2.2 : (2.2 - d) * 0.6)]);
    // (how far off the thing straight ahead is: a place beside it, but further from you than its face, is the worse the further)
    const ahead = V(-Math.sin(yaw), 0, -Math.cos(yaw)), D = Math.min(4, ...[0.5, 1, 1.5].map((y) => { const q = w.raycast(V(o.x, o.y + y, o.z), ahead, 4); return q ? q.t : 4; }));
    let best = null, bs = 1e9;
    for (const [a, d, c0] of L) {
      if (c0 >= bs) continue;
      const sx = -Math.sin(a), sz = -Math.cos(a), x = o.x + sx * d, z = o.z + sz * d, g = w.groundAt(V(x, o.y + 0.5, z), 0.4, 2);
      if (!(g > -Infinity)) continue;
      // (on a slope the ground beside it may stand a little above its foot: taken, but only for want of a level place)
      const ry = Math.atan2(o.x - x, o.z - z), q = G.Props.chestHalf(tier, ry), hx = q.x + 0.05, hz = q.z + 0.05, top = g + q.h, flat = w.boxFree(x - hx, g + 0.05, z - hz, x + hx, top, z + hz), c = c0 + Math.abs(g - o.y) * 0.5 + (flat ? 0 : 1) + Math.max(0, Math.cos(a - yaw) * d - D) * 0.4;
      if (c >= bs || (!flat && !w.boxFree(x - hx, g + 0.3, z - hz, x + hx, top, z + hz))) continue;
      if (!w.los(knee, V(x, g + 0.5, z)) || [-0.45, 0, 0.45].some((q) => !w.los(eye, V(x - sz * q, g + 0.7, z + sx * q)))) continue;
      // (no gap on the way to it)
      if ([0.35, 0.7].some((q) => !(w.groundAt(V(o.x + sx * d * q, Math.max(o.y, g) + 0.5, o.z + sz * d * q), 0.3, 2.5) > -Infinity))) continue;
      best = { x, y: g, z, ry }; bs = c;
    }
    return best;
  };
  // (at: { pos, yaw } - set down there, a little before it, instead of before you; deal: it comes of a deal in an encounter, areas.js - whoever
  // made it has the chest)
  GM.spawnChestNear = function (tier, at, deal) {
    const put = (...a) => { const c = G.Props.chest(...a); if (c && deal) c.deal = 1; };
    const w = G.world, o = at ? at.pos : P.pos, yaw = at ? at.yaw : P.yaw + Math.PI;
    const s = at ? null : GM.chestSpot(tier), room = (x, g, z, ry) => { const q = G.Props.chestHalf(tier, ry), hx = q.x + 0.05, hz = q.z + 0.05; return w.boxFree(x - hx, g + 0.05, z - hz, x + hx, g + q.h, z + hz); };
    if (s) { put(w, s.x, s.z, s.y, s.ry, tier); w.flushDeferred(); G.fx.smoke(V(s.x, s.y, s.z), 8, 1, 0x8a7a50, 0.5, 1); G.sfx.coins(4); return true; }
    const f = V(Math.sin(yaw), 0, Math.cos(yaw));
    for (let d = 0; at && d < 6; d += 0.5) {
      const pt = o.clone().addScaledVector(f, d);
      const g = w.groundAt(V(pt.x, pt.y + 0.5, pt.z), 0.4, 2);
      if (g > -Infinity && room(pt.x, g, pt.z, yaw)) { put(w, pt.x, pt.z, g, yaw, tier); w.flushDeferred(); G.fx.smoke(pt, 8, 1, 0x8a7a50, 0.5, 1); G.sfx.coins(4); return true; }
    }
    // (no room there - up to a wall, over a pit: the nearest floor all round that can be walked to, in sight of whoever it is for)
    const eye = V(o.x, o.y + 1.5, o.z), ref = at ? 0 : o.y;
    for (let r = 1; r <= (at ? 24 : 6); r += 1) for (let k = 0; k < 16; k++) {
      const a = yaw + (k / 16) * Math.PI * 2, pt = V(o.x + Math.sin(a) * r, ref, o.z + Math.cos(a) * r), g = w.groundAt(V(pt.x, ref + 0.5, pt.z), 0.4, 2);
      if (!(g > -Infinity) || !room(pt.x, g, pt.z, at ? a : a + Math.PI)) continue;
      const i = w.navIdx ? w.navIdx(pt.x, pt.z, g + 0.5) : -1;
      if (i < 0 || (w.nb && w.nb[i]) || (w.reachMask && !w.reachMask[i]) || (!at && !w.los(eye, V(pt.x, g + 0.8, pt.z)))) continue;
      pt.y = g; put(w, pt.x, pt.z, g, at ? a : a + Math.PI, tier); w.flushDeferred(); G.fx.smoke(pt, 8, 1, 0x8a7a50, 0.5, 1); G.sfx.coins(4); return true;
    }
    G.combat.coins(Math.round(G.Run.income(150 + GM.area * 20)), null, '宝'); return false;
  };
  // a weapon handed over for free (the peddler's mystery box, an auction won): it never pushes out a weapon you hold.
  // with every gun slot taken (or a melee weapon already in hand) it goes into the bag, and with the bag full it is set down at your feet.
  const keepNew = (it, d) => {
    if (G.Inv.stow(P, it) > 0) { G.Inv.dropToGround(it, P.pos.clone().add(V(0, 0.4, 0)).addScaledVector(P.forward().setY(0).normalize(), 0.9)); G.ui.toast(`🎒 インベントリに空きがない — ${d.icon} ${d.name} を足元に置いた`, 'warn'); }
    else G.ui.toast(`🎒 武器枠が満杯 — ${d.icon} ${d.name} をインベントリへ`, 'good');
  };
  // (what is in the hands may be put down at any moment: what it looks like on the ground is made ready behind the game, a little a frame)
  GM.prepHeld = () => G.GroundLook.prep(P.weapons.filter(Boolean).map(GM.gunItem).concat(P.melee && P.melee.id !== (G.BARE_MELEE || 'fists') ? [GM.meleeItem(P.melee)] : []));
  GM.giveWeapon = function (id) {
    const wd = G.WEAPON_BY_ID[id];
    if (P.weapons.length < P.stats.weaponSlots) { P.weapons.push(G.weapons.make(id)); G.weapons.switchTo(P.weapons.length - 1); }
    else keepNew(GM.gunItem(G.weapons.make(id)), wd);
    G.ui.itemCard(wd, '[武器]'); G.ui.refreshWeapon(); GM.prepHeld();
  };
  GM.giveMelee = function (id) {
    const md = G.MELEE_BY_ID[id];
    if (!P.melee || P.melee.id === (G.BARE_MELEE || 'fists')) { P.melee = G.weapons.makeMelee(id); if (P.meleeMode) G.weapons.melee.equip(false); }
    else keepNew(GM.meleeItem(G.weapons.makeMelee(id)), md);
    G.ui.itemCard(md, `[近接：${G.K('w3')}]`); G.ui.refreshWeapon(); P.recalc(); GM.prepHeld();
  };
  // a gun thrown away from the inventory screen becomes a pickup on the ground that keeps its upgrades, parts and ammo
  // a gun out of your hands as an inventory thing (attachments, level, ammo and kills ride along)
  GM.gunItem = (w) => G.Inv.make('gun', w.id, 1, { gun: { rar: G.armRar(w), atts: Object.assign({}, w.atts), mag: w.mag, kills: w.kills || 0, el: w.el || undefined, kit: w.kit ? 1 : undefined, soul: w.soul || undefined, soulArea: w.soul ? w.soulArea : undefined, glg: w.glg ? 1 : undefined, dur: G.Dur.keep(w), ht: G.weapons.heatKeep(w) } }); // (its own element, the kit mark, 魂喰らい's count, a launcher's gift given - weapons.js glGift -, its wear and 無尽's heat ride along)
  GM.meleeItem = (m) => G.Inv.make('melee', m.id, 1, { gun: { rar: G.armRar(m), kit: m.kit ? 1 : undefined, atts: m.atts && m.atts.core ? { core: m.atts.core } : undefined, dur: G.Dur.keep(m) } }); // (its 属性コア and its wear ride along)
  // take a gun out of your hands (every gun can go: with none left you fight with the melee weapon / fists)
  GM.releaseGun = function (w) {
    if (!w || !P.weapons.includes(w)) return null;
    const cur = P.weapons[P.wIdx];
    G.weapons.order(); // makes sure the key layout refers to guns that still exist
    P.weapons.splice(P.weapons.indexOf(w), 1);
    P.wOrder = (P.wOrder || []).map((t) => (t === w ? null : t));
    if (w.reloading && G.sfx.reloadStop) G.sfx.reloadStop(); // (a reload under way: its sound goes with the gun)
    w.reloading = false;
    if (!P.weapons.length) { P.wIdx = 0; if (!P.meleeMode) G.weapons.setMelee(); }
    else if (cur === w) { P.wIdx = 0; G.weapons.equip(false); } else P.wIdx = P.weapons.indexOf(cur);
    G.weapons.order(); G.ui.refreshWeapon(); P.recalc();
    return GM.gunItem(w);
  };
  GM.dropGun = function (w) {
    const it = GM.releaseGun(w); if (!it) return false;
    G.Inv.toss(it);
    return true;
  };
  // into the bag (at a given cell when it was dragged there); false when there is no room
  GM.stowGun = function (w, c, x, y, rot) {
    if (!w) return false;
    const probe = GM.gunItem(w);
    const spot = c ? (fitAt(c, probe, x, y, rot) ? { x, y, rot: rot & 3 } : null) : G.Inv.findSpot(P.bag, probe);
    if (!spot) return false;
    const it = GM.releaseGun(w);
    Object.assign(it, spot); (c || P.bag).items.push(it); G.Inv.changed(c || P.bag);
    return true;
  };
  GM.stowMelee = function (c, x, y, rot) {
    const m = P.melee; if (!m || m.id === (G.BARE_MELEE || 'fists')) return false;
    const it = GM.meleeItem(m);
    const spot = c ? (fitAt(c, it, x, y, rot) ? { x, y, rot: rot & 3 } : null) : G.Inv.findSpot(P.bag, it);
    if (!spot) return false;
    Object.assign(it, spot); (c || P.bag).items.push(it); G.Inv.changed(c || P.bag);
    P.melee = G.weapons.makeMelee(G.BARE_MELEE || 'fists');
    if (P.meleeMode) G.weapons.melee.equip(false);
    G.ui.refreshWeapon(); P.recalc();
    return true;
  };
  // a weapon in a bag / box into your hands; when the hands are full the one it replaces goes where it lay (the current gun / melee weapon)
  GM.equipArm = function (it, from, slotGun) {
    const IV = G.Inv;
    if (!IV.isArm(it) || !from || !from.items.includes(it)) return false;
    const at = { x: it.x, y: it.y };
    if (it.type === 'gun') {
      let out = null;
      if (P.weapons.length >= P.stats.weaponSlots) out = slotGun || (!P.meleeMode && P.weapon) || G.weapons.gunsInOrder()[0];
      IV.remove(from, it);
      if (out) {
        const back = GM.gunItem(out), s = spotAt(from, back, at);
        if (!s) { IV.put(from, Object.assign(it, at)); G.ui.toastSmall('🎒 インベントリに空きがなく切り替えられない'); return false; }
        GM.releaseGun(out); Object.assign(back, s); from.items.push(back); // its key is left empty, and the new gun takes it
      }
      GM.takeGun(it, true);
      IV.changed(from); G.ui.refreshWeapon();
      return true;
    }
    const prev = P.melee;
    IV.remove(from, it);
    if (prev && prev.id !== (G.BARE_MELEE || 'fists')) {
      const back = GM.meleeItem(prev), s = spotAt(from, back, at);
      if (!s) { IV.put(from, Object.assign(it, at)); G.ui.toastSmall('🎒 インベントリに空きがなく切り替えられない'); return false; }
      Object.assign(back, s); from.items.push(back);
      P.melee = G.weapons.makeMelee(G.BARE_MELEE || 'fists'); // (already put away: takeMelee must not drop it as well)
    }
    GM.takeMelee(it, true);
    IV.changed(from);
    return true;
  };
  // where a swapped-out weapon goes: the cell the new one came from when it fits there, else any free cell
  const spotAt = (c, it, at) => { const rot = G.Inv.turns(it, 0).find((r) => G.Inv.fitsAt(c, it, at.x, at.y, r)); return rot !== undefined ? { x: at.x, y: at.y, rot } : G.Inv.findSpot(c, it); };
  const fitAt = (c, it, x, y, rot) => G.Inv.fitsAt(c, it, x, y, rot);
  // (stay: the gun in your hands stays there - one that came in by itself only fills the open slot)
  GM.takeGun = function (it, quiet, stay) {
    if (P.weapons.length >= P.stats.weaponSlots) return false;
    const x = it.gun || {}, w = G.weapons.make(it.id, x.rar);
    w.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a])); w.kills = x.kills || 0; if (x.el) w.el = x.el; if (x.kit) w.kit = true; w.ver++; w.mag = x.mag ?? w.mag; if (w.def.one) w.mag = Math.min(1, w.mag); if (x.soul) { w.soul = x.soul; w.soulArea = x.soulArea; } if (x.glg) w.glg = true; if (x.dur !== undefined) w.dur = x.dur; if (x.ht) G.weapons.heatBack(w, x.ht);
    for (const [slot, id] of Object.entries(w.atts)) if (!G.attOk(G.ATT_BY_ID[id], w)) { P.attStash.push(id); delete w.atts[slot]; } // (a part it cannot take is kept aside: a 属性コア on a gun with an element of its own, a scope on a gun for dot sights only)
    P.weapons.push(w); if (!stay || P.weapons.length === 1) G.weapons.switchTo(P.weapons.length - 1); G.ui.refreshWeapon(); P.recalc();
    const d = G.WEAPON_BY_ID[it.id]; G.ui.toastSmall(`${d.icon} ${d.name} を${quiet ? '装備した' : '拾った'}`);
    return true;
  };
  GM.dropMelee = function () {
    const m = P.melee;
    if (!m || m.id === (G.BARE_MELEE || 'fists')) return false;
    const it = GM.meleeItem(m);
    G.Inv.toss(it);
    P.melee = G.weapons.makeMelee(G.BARE_MELEE || 'fists');
    if (P.meleeMode) G.weapons.melee.equip(false);
    G.ui.refreshWeapon(); P.recalc();
    return true;
  };
  GM.takeMelee = function (it, quiet) {
    const prev = P.melee;
    if (prev && prev.id !== (G.BARE_MELEE || 'fists')) {
      const old = GM.meleeItem(prev);
      G.Inv.dropToGround(old, P.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
    }
    const m = G.weapons.makeMelee(it.id, it.gun && it.gun.rar);
    if (it.gun && it.gun.kit) m.kit = true;
    if (it.gun && it.gun.dur !== undefined) m.dur = it.gun.dur;
    const core = it.gun && it.gun.atts && it.gun.atts.core; if (core && G.ATT_BY_ID[core]) { if (G.attOk(G.ATT_BY_ID[core], m)) m.atts.core = core; else P.attStash.push(core); }
    P.melee = m;
    if (P.meleeMode) G.weapons.melee.equip(false);
    G.ui.refreshWeapon(); P.recalc();
    const d = G.MELEE_BY_ID[it.id]; G.ui.toastSmall(`${d.icon} ${d.name} を${quiet ? '装備した' : '拾った'}`);
    return true;
  };
  // a skill (or an ultimate) given - an event's gift, a box's contents. Into a free slot as it comes; with every slot full (an ultimate
  // already held) the choice of which to give up, or none (GM.skillSwap). o: { onKeep (turned down: nothing taken), onTaken(i), keepSub, owed }.
  // Returns true when it went in at once, false when the choice is up
  GM.giveSkill = function (id, o) {
    o = o || {};
    const def = G.SKILL_BY_ID[id]; if (!def) return true;
    const card = (i) => { G.ui.itemCard(def, def.ult ? `[${G.input.skillKey(0)} アルティメット]` : `[${G.input.skillKey(i)}]`); if (G.ui.buildAbilityRow) G.ui.buildAbilityRow(); G.ui.refreshItems(); if (o.onTaken) o.onTaken(i); };
    const free = def.ult ? (P.skills[0] ? undefined : 0) : P.freeSkill();
    if (free !== undefined) { P.skills[free] = G.abilities.makeSlot(id); card(free); return true; }
    GM.skillSwap(id, { trade: !def.ult, onPick: (i) => card(i), onKeep: o.onKeep, keepSub: o.keepSub, owed: o.owed });
    return false;
  };
  // ---------------- a skill with no room for it ----------------
  // One screen for every way a skill or an ultimate comes with every slot full (a shelf, a 刻石, an event's gift): the new one beside the
  // ones held, effects and levels shown; one pressed gives its slot up, or none (the gift is then not taken - what that means is the
  // caller's: onKeep). Time stands as for the shop's choices (state 'modal'). o: { title, why, keepLabel, keepSub, trade (the one given
  // up is taken in for coins, G.Pawn), onPick(i, old) (the slot holds the new one now), onKeep(), owed (what brought it stands in the book of
  // the run, paid and still to be chosen: areas.js, the peddler's box) }
  GM.skillSwap = function (id, o) {
    o = o || {};
    const def = G.SKILL_BY_ID[id]; if (!def) return;
    const ult = !!def.ult, slots = ult ? [0] : P.skills.map((s, i) => i).filter((i) => i > 0 && P.skills[i]);
    const cur = ult && P.skills[0];
    // (no mid-area save while it is up: what brought it - a box, a shelf - is often paid for already, and a page closed on it would keep
    // the price and lose the skill; closed, the area comes back from before it: midsave.js canSave. One owed is saved as it is: it comes up again)
    GM.state = 'modal'; GM._swapOpen = o.owed ? 'owed' : true; GM._boonDue = 0; I.exitLock(); G.ui.showInteract(null);
    const end = (fn) => { GM._swapOpen = false; if (fn) fn(); if (GM._keepModal) { GM._keepModal = false; return; } GM.resume(); };
    G.ui.skillSwap({ def, nw: G.abilities.makeSlot(id), slots,
      title: o.title || (ult ? '🌟 アルティメットを入れ替える？' : '🔮 スキル枠が満杯'),
      why: o.why || (ult ? `${def.icon} <b>${def.name}</b> を使うには今の ${cur.def.icon} <b>${cur.def.name}</b> を手放します。手放したアルティメットは戻りません${cur.lv ? '。強化したレベルも失われます' : ''}。`
        : `${def.icon} <b>${def.name}</b> を覚えるにはスキルを1つ手放します。`),
      keepLabel: o.keepLabel, keepSub: o.keepSub, trade: !!o.trade,
      pick: (i) => end(() => {
        const old = P.skills[i];
        if (o.trade && old && G.Pawn) G.Pawn.tradeInSkill(old);
        P.skills[i] = G.abilities.makeSlot(id);
        if (G.ui.buildAbilityRow) G.ui.buildAbilityRow();
        if (o.onPick) o.onPick(i, old);
      }),
      keep: () => end(o.onKeep) });
  };

  // ---------------- buff choices ----------------
  // the boons a draw could still bring (the altar counts them before it takes coins)
  GM.buffPool = function (filter, exclude) {
    const owned = new Set(P.skills.filter(Boolean).map((s) => s.id));
    const elOk = !G.Elem || G.Elem.hasSource(P); // (the element boons only once you have a way to leave an element)
    return G.BUFFS.filter((b) => b.cat !== 'curse' && (P.buffs.get(b.id) || 0) < b.max && (!b.skill || owned.has(b.skill)) && G.buffNeedOk(b) && !(exclude && exclude.has(b.id)) && (elOk || !G.Elem.isElementBoon(b)) && (filter ? filter(b) : b.cat !== 'relic'));
  };
  // (rnd: the draw's own random - a boon screen's, offerBuffs: the same cards again after a reload)
  GM.rollBuffs = function (n, boost, filter, exclude, rnd) {
    const luck = P.stats.luck + (boost ? 1.2 : 0);
    const pool = GM.buffPool(filter, exclude);
    const out = [];
    const r = rnd || Math.random;
    for (let i = 0; i < n && pool.length; i++) {
      // (one boon of a skill to a screen, as long as there is anything else to lay beside it)
      const left = pool.filter((b) => !out.includes(b)), rest = out.some((b) => b.skill) ? left.filter((b) => !b.skill) : left, open = rest.length ? rest : left;
      const rar = U.weighted(G.RARITY_ORDER.filter((k) => open.some((b) => b.rarity === k)), (k) => G.rarityWeight(k, GM.area, luck) * (boost && G.RARITY[k].tier < 2 ? 0.25 : 1), r);
      const cands = open.filter((b) => b.rarity === rar);
      if (!cands.length) continue;
      // prefer mechanics over plain stats a bit
      const b = U.weighted(cands, (b) => (b.skill ? 5 : b.cat === 'stat' ? 0.7 : 1.2) * (G.Classes ? G.Classes.boonW(b) : 1), r); // (boons that suit the class: x1.3 - x2)
      out.push(b);
    }
    // keep survivability on the table: most offers include at least one defence boon
    if (!filter && out.length >= 2 && !out.some((b) => b.cat === 'defense') && r() < 0.6) {
      const dp = pool.filter((b) => b.cat === 'defense' && !out.includes(b));
      if (dp.length) out[out.length - 1] = U.weighted(dp, (b) => G.rarityWeight(b.rarity, GM.area, luck), r);
    }
    return out;
  };
  // a boon screen comes up in a moment (paid for, or the second of two): no mid-area save is written in between, or one taken with the
  // price paid and no boon yet would be what a page closed on that screen comes back to (midsave.js canSave)
  GM._boonDue = 0;
  GM.boonSoon = function () { GM._boonDue = performance.now() + 2000; };
  GM._shopDue = 0; // (the same for the stall that comes up after a clear)
  // ---- a boon's cards put aside and brought back (the stall and the chests looked over before one is chosen) ----
  // Only once the area is quiet, and only in the area they came up in: the button under the cards, or the key of the second bag key, puts
  // them away; the same key anywhere (a phone: its button) brings the same cards back. The gates open them of themselves: none goes on
  // without having chosen. One of the area's own and one paid for can lie aside at once, the last one put away coming back first.
  const aside = [];
  let gateT = -1e9;
  GM.boonAway = () => aside.filter((q) => q.run === GM.run && q.w === G.world && (q.rp ? GM.rewardPending === q.rp : GM._boonUp === q.up));
  GM.boonAside = (rp) => aside.length > 0 && GM.boonAway().some((q) => q.rp === rp);
  // (the key it is on: the bag's second one - with none there, the bag's own)
  GM.boonKey = () => (G.BIND.inventory.some(Boolean) ? 'inventory' : 'status');
  GM.boonBack = function () {
    const q = GM.bout || P.dead || GM.transitioning ? null : GM.boonAway().pop();
    if (!q) return false;
    aside.splice(aside.indexOf(q), 1); G.sfx.ui('open'); q.show();
    return true;
  };
  // stepped into a gate with one put aside: kept back before it, the cards up
  GM.boonGate = function () {
    if (!aside.length || !GM.boonAway().length) return false;
    const now = performance.now();
    if (G.Tome && G.Tome.back) G.Tome.back();
    if (now - gateT > 1000 && GM.state === 'playing') { gateT = now; GM.boonBack(); }
    return true;
  };
  // rerolls: 1 free reroll per screen (2 with Fate Redeal), then doubling coin price: 200, 400, 800...
  // The cards are drawn from the run's seed and how many boon screens it has had (GM.run.boonN, counted when one is picked), each reroll
  // from that and its number: a page closed on the screen comes back to the same cards, not a free draw again
  // (o.rp: the reward these are for, o.rest: what is left of it after this one - giveReward. o.own: whoever asks for it brings it up again
  // by itself - meta.js)
  GM.offerBuffs = function (boost, o) {
    o = o || {};
    GM.state = 'buff'; GM._boonDue = 0;
    // (a reward's own draw is kept with it, o.rp: put aside, saved or gone through a gate with it, the cards are the same ones)
    const rp = o.rp, seq = (rp && rp.sq != null ? rp.sq : o.seq != null ? o.seq : GM.run && GM.run.boonN) | 0, ar = rp && rp.ar || GM.area, had = GM.boonAway().find((q) => q.up);
    if (rp) { rp.sq = seq; rp.ar = ar; }
    const rndOf = (k) => { const g = new G.RNG((GM.seed ^ U.hashStr('boon' + ar + ':' + seq + ':' + k)) >>> 0); return () => g.next(); };
    let last = null;
    const show = () => { GM.state = 'buff'; GM._boonDue = 0; I.exitLock(); render(still()); };
    const up = o.rp || o.own ? null : (GM._boonUp = { run: GM.run, paid: o.paid, rolls: 0, seq, show });
    // (one bought at the stall meanwhile, or of a skill given up, is not among the cards any more: another in its place)
    let swaps = 0;
    const still = () => {
      const ok = new Set(GM.buffPool(null, null)); let out = last;
      last.forEach((b, i) => {
        if (ok.has(b)) return;
        const n = GM.rollBuffs(1, boost, o.filter, seen, rndOf('s' + rolls + ':' + swaps++))[0];
        if (n) seen.add(n.id);
        out = out.map((x, k) => (k === i ? n || null : x));
      });
      out = out.filter(Boolean);
      return out.length ? out : GM.rollBuffs(3, boost, null, null, rndOf('any' + swaps++));
    };
    // put aside: not with foes about, not one carried in from another area, not a second one paid for
    const canAside = () => (rp ? rp.a === GM.area : !!(up && up.paid && !had && ar === GM.area)) && GM.areaCleared && !GM.bout && G.enemies.aliveCount() === 0;
    const putAside = () => {
      if (!canAside()) { G.sfx.ui('deny'); return; }
      // (its draw is spoken for: another boon's screen meanwhile draws the next)
      if (GM.run) GM.run.boonN = Math.max(GM.run.boonN | 0, seq + 1);
      for (let i = aside.length; i--;) if (aside[i].w !== G.world || aside[i].run !== GM.run) aside.splice(i, 1);
      aside.push({ run: GM.run, w: G.world, rp, up, show });
      GM._rwDue = null; gateT = performance.now();
      GM.resume();
    };
    // free the cursor so the cards can be clicked; held movement keys survive the unlock (see input.js)
    I.exitLock();
    const seen = new Set(); // what this screen has already shown: a reroll never brings it back
    // (a boon of an event's leaves a reward still owed as it is)
    const done = () => {
      if (GM.run) GM.run.boonN = Math.max(GM.run.boonN | 0, seq + 1);
      if (up && GM._boonUp === up) GM._boonUp = had ? had.up : null;
      if (o.rp) GM.rewardPending = o.rest || null;
      GM.resume();
      if (o.rest) { GM.boonSoon(); setTimeout(() => GM.giveReward(o.rest), 300); }
      if (o.after) o.after();
    };
    let rolls = 0;
    const getReroll = () => {
      const freeMax = (P.has('e_reroll') ? 2 : 1) + (G.Classes ? G.Classes.freeRerolls() : 0), free = Math.max(0, freeMax - rolls); // (目利き of the 兵士: one more)
      const cost = GM.price(200 * Math.pow(2, Math.max(0, rolls - freeMax))); // priced like the shop (discounts, depth)
      return { free, cost, afford: free > 0 || GM.run.coins >= cost };
    };
    const render = (choices) => {
      for (const b of choices) seen.add(b.id);
      last = choices;
      const ri = getReroll();
      G.ui.buffSelect(choices, {
        title: o.title || (boost ? 'ROYAL BOON' : 'CHOOSE A BOON'), head: o.head, step: o.step, sub: o.sub || (boost ? '強大な加護 — 1つを選べ' : undefined),
        reroll: { free: ri.free, cost: ri.cost, afford: ri.afford }, onAway: canAside() ? putAside : null,
        onPick: (b) => { P.addBuff(b.id); if (o.onPicked) o.onPicked(b); G.ui.toast(`${b.icon} ${b.name} を入手`, 'good'); done(); },
        onReroll: () => {
          const state = getReroll();
          if (!state.afford) { G.sfx.ui('deny'); return; }
          const next = GM.rollBuffs(Math.max(2, P.stats.buffChoices), boost, o.filter, seen, rndOf(rolls + 1));
          if (!next.length) { G.sfx.ui('deny'); G.ui.toastSmall('🎲 候補がもうない'); return; }
          if (state.free <= 0) {
            GM.run.coins -= state.cost;
            G.sfx.coins(3);
          }
          rolls++; if (up) up.rolls = rolls; if (rp) rp.rolls = rolls;
          render(next);
        },
      });
    };
    let first = GM.rollBuffs(Math.max(2, P.stats.buffChoices), boost, o.filter, null, rndOf(0));
    if (!first.length) first = GM.rollBuffs(3, boost, null, null, rndOf('any'));
    // (brought up again as it stood: the cards already passed over, passed over again)
    for (let i = (rp ? rp.rolls : o.rolls) | 0; i > 0; i--) {
      for (const b of first) seen.add(b.id);
      const next = GM.rollBuffs(Math.max(2, P.stats.buffChoices), boost, o.filter, seen, rndOf(rolls + 1)); if (!next.length) break;
      rolls++; if (up) up.rolls = rolls; first = next;
    }
    render(first);
  };
  // the boons one pays for (areas.js, rooms2.js), by what is paid for: royal or not, which cards, what the screen says
  const TIER = (b) => (G.RARITY[b.rarity] ? G.RARITY[b.rarity].tier : 0), offering = (filter) => [true, { filter, title: 'OFFERING', head: '献納の加護', sub: '捧げた分の加護 — 1つを選べ', onPicked: (b) => G.ui.itemCard(b, '[献納]', { now: true }) }];
  const PAID = GM.PAID_BOONS = {
    boost: [true, {}],
    pile: [false, { filter: (b) => G.isTech(b), title: 'SKILL TRAINING', head: 'スキルの強化', sub: 'スキル・アルティメットの強化を1つ選べ' }],
    high: offering((b) => TIER(b) >= 3 && TIER(b) <= 4 && b.cat !== 'relic'),
    leg: offering((b) => b.rarity === 'legendary' && b.cat !== 'relic'),
    myth: offering((b) => b.rarity === 'mythic' && b.cat !== 'relic' && !b.skill),
  };
  GM.offerPaid = function (k, after, rolls, seq) { const q = PAID[k]; if (q) GM.offerBuffs(q[0], Object.assign({ paid: k, after, rolls, seq }, q[1])); };
  // one paid for and not chosen yet, in plain words, for whoever keeps what you carry; and brought up again from them
  GM.paidDue = () => { const u = GM._boonUp; return u && u.run === GM.run && u.paid ? { k: u.paid, n: u.rolls, s: u.seq } : null; };
  GM.paidBack = function (d) {
    if (!d || !PAID[d.k]) return;
    GM._boonUp = { run: GM.run, paid: d.k, rolls: d.n | 0, seq: d.s, show: () => GM.offerPaid(d.k, null, d.n, d.s) };
    boonAgain();
  };

  // ---------------- shop ----------------
  const BUFF_PRICE = { common: 300, uncommon: 480, rare: 800, epic: 1300, legendary: 2200, mythic: 4000 };
  // prices creep up with depth (income does too) so late coins don't pile up unspent
  // noVisits: weapons skip the +5% per shop visit (with the per-area rise on top it priced them out of reach deep down)
  GM.price = function (base, noVisits) { return Math.max(0, Math.round(base * Math.max(0.3, 1 - P.stats.shopDiscount) * (noVisits ? 1 : 1 + GM.run.shopVisits * 0.05) * (1 + 0.03 * Math.max(0, (GM.area || 1) - 1)) / 10) * 10); };
  // while a shop is being stocked its rarity is judged a few areas deeper (easy / normal, the early fields: see Run.shopRarityBonus); drops and chests are not
  GM._rb = 0;
  function rollRarity(r, luck) { return GM._rb ? r.weighted(G.RARITY_ORDER, (k) => G.rarityWeightD(k, G.Run.depthArea(GM.area) + GM._rb, luck)) : r.weighted(G.RARITY_ORDER, (k) => G.rarityWeight(k, GM.area, luck)); }
  function pickBy(r, arr, luck) {
    const rar = rollRarity(r, luck);
    let c = arr.filter((o) => o.rarity === rar);
    if (!c.length) c = arr;
    return G.thinFairy(() => (G.Classes ? G.Classes.pick(r, c) : r.pick(c))); // (a class's favourites turn up x1.3)
  }
  // things carried (consumables, grenades): the rarity is rolled among the rarities the list has - see inventory.js rollOf. Nothing of a
  // rarity is not made up for from the whole list
  function pickItem(r, arr, luck) {
    const order = G.RARITY_ORDER.filter((k) => arr.some((o) => o.rarity === k));
    const w0 = GM._rb ? (k) => G.rarityWeightD(k, G.Run.depthArea(GM.area) + GM._rb, luck) : (k) => G.rarityWeight(k, GM.area, luck);
    const wf = (k) => w0(k) * (k === 'legendary' ? G.Inv.LEG_ITEM_W : 1); // (a legendary one: half as often - inventory.js)
    if (!(order.reduce((t, k) => t + wf(k), 0) > 0)) return pickBy(r, arr, luck);
    const rar = r.weighted(order, wf); let c = arr.filter((o) => o.rarity === rar);
    if (rar === 'mythic') { // (the whetstone or the fairy bottle: data_items.js)
      c = G.mythPool(c, r.next());
      const lower = order.filter((k) => k !== 'mythic' && wf(k) > 0);
      if (lower.length && c.some((o) => o.id === 'h_fairy') && r.next() >= G.FAIRY_SHOP) { const k = r.weighted(lower, wf); c = arr.filter((o) => o.rarity === k); }
    }
    return G.Classes ? G.Classes.pick(r, c) : r.pick(c);
  }
  // the armour shelf is where gear is bought: epic at the least (pokobi 2026-12-04), a little less of the legendary in the first few areas
  function pickArmor(r, luck) {
    const ramp = 0.45 + 0.55 * Math.min(1, (GM.area || 1) / 8), lk = 1 + Math.max(0, luck) * 0.5;
    const deep = Math.max(0, Math.min(1, ((G.Run ? G.Run.depthArea(GM.area || 1) : GM.area || 1) - 30) / 20)); // ミシック: from depth 30, fully at 50
    const W = { epic: 38 * lk, legendary: 22 * ramp * lk, mythic: 4 * deep * lk };
    const rar = r.weighted(G.RARITY_ORDER.filter((k) => W[k] !== undefined), (k) => W[k]);
    const c = G.ARMOR.filter((o) => o.rarity === rar);
    return G.Classes ? G.Classes.pick(r, c.length ? c : G.ARMOR) : r.pick(c.length ? c : G.ARMOR); // (the heavy's favourites: x1.3)
  }
  GM.pickOffer = function (k, used, r) {
    r = r || new G.RNG((Math.random() * 1e9) >>> 0);
    const luck = P.stats.luck;
    for (let t = 0; t < 14; t++) {
      let c;
      if (k === 'melee') c = pickBy(r, G.MELEE.filter((x) => !G.isDefaultMelee(x.id) && x.id !== P.melee.id), luck);
      else if (k === 'weapon') c = pickBy(r, G.WEAPONS.filter((x) => x.id !== 'starter' && !P.weapons.some((pw) => pw.id === x.id)), luck);
      else if (k === 'mythic' || k === 'mythicGun') { const pool = [...G.WEAPONS.filter((x) => x.mythic && !P.weapons.some((pw) => pw.id === x.id)), ...(k === 'mythic' ? G.MELEE.filter((x) => x.mythic && x.id !== P.melee.id) : []),
          // (every other kind of ミシック: attachments, skills, ultimates, relics, armour)
          ...G.ATTACHMENTS.filter((x) => x.rarity === 'mythic'), ...G.SKILLS.filter((x) => x.rarity === 'mythic' && !P.skills.some((s) => s && s.id === x.id)), ...(G.ULTS || []).filter((x) => x.rarity === 'mythic' && !x.only && !(P.skills[0] && P.skills[0].id === x.id)),
          ...G.BUFFS.filter((b) => b.relic && b.rarity === 'mythic' && !P.has(b.id)), ...(r.next() < 0.3 ? G.ARMOR.filter((x) => x.rarity === 'mythic') : [])]; c = pool.length ? r.pick(pool) : null; }
      else if (k === 'relic') { const pool = G.BUFFS.filter((b) => b.cat === 'relic' && !P.has(b.id)); c = pool.length ? r.pick(pool) : null; }
      else if (k === 'forge') c = GM.SVC_FORGE;
      else if (k === 'tome') c = P.skills.some((s) => s && (s.lv || 0) < G.abilities.MAXLV) ? GM.SVC_TOME : null;
      else if (k === 'skill') c = pickBy(r, G.SKILLS.filter((x) => !x.own && !P.skills.some((s) => s && s.id === x.id)), luck);
      else if (k === 'attachment') { const comp = G.ATTACHMENTS.filter((a) => [...P.weapons, P.melee].some((pw) => G.attOk(a, pw))); c = pickBy(r, comp.length ? comp : G.ATTACHMENTS, luck); }
      else if (k === 'grenade') c = pickItem(r, G.ITEMS.filter((x) => x.cat === 'grenade'), luck);
      else if (k === 'armor') c = pickArmor(r, luck);
      else if (k === 'util') c = pickItem(r, G.ITEMS.filter((x) => x.cat !== 'grenade'), luck);
      else if (k === 'item') c = pickItem(r, G.ITEMS, luck);
      else if (k === 'pile' || k === 'tech') c = GM.rollBuffs(1, false, G.isTech)[0];
      else if (k === 'ult') c = pickBy(r, G.ULTS.filter((x) => (!x.only || x.only === P.cls) && !(P.skills[0] && P.skills[0].id === x.id)), luck);
      else c = GM.rollBuffs(1, false, used && [...used].some((id) => (G.BUFF_BY_ID[id] || {}).skill) ? (b) => !b.skill && b.cat !== 'relic' : null)[0]; // (one of a skill's on the shelf, as on a screen)
      if (c && !(used && used.has(c.id))) return c;
    }
    return null;
  };
  GM.REVIVE = { id: 'revive_ticket', name: '封魂の灯籠', icon: '🪔', rarity: 'legendary', kind: 'revive', desc: '魂の灯火が1つ増える。倒れた時に灯火を1つ使ってエリアに入った時の状態から再開する。' };
  GM.revivePrice = () => GM.price(4200 + GM.area * 160);
  GM.SVC_FORGE = { id: 'svc_forge', name: 'エンチャントのリロール', icon: '⚒️', rarity: 'rare', desc: '防具のメインかエンチャント枠を1つ選んでリロールする（1回）。' };
  GM.SVC_TOME = { id: 'svc_tome', name: 'スキル強化の書', icon: '📘', rarity: 'epic', desc: '所持スキルを1つ選んでレベル+1（効果量UP・クールタイム-2%）。' };
  // what the tome can raise right now, each with its own price (the same rule as the dojo: 1500 x 1.25^that skill's Lv, AR.skillLvCost)
  GM.tomeTargets = function () {
    const MAXLV = G.abilities.MAXLV, out = [], AR = G.Areas;
    if (P.pileLevel() < MAXLV) out.push({ pile: true, lv: P.pileLevel(), cost: AR.skillLvCost(P.pileLevel()) });
    P.skills.forEach((s, i) => { if (s && (s.lv || 0) < MAXLV) out.push({ s, i, lv: s.lv || 0, cost: AR.skillLvCost(s.lv || 0) }); });
    return out;
  };
  // (the tome on a stall's stand - the travelling merchant's: the merchant's hall's price, 1.5 times the training hall's; GM.wsTomeTargets)
  GM.tomeRange = function () { const c = GM.wsTomeTargets().map((x) => x.cost); return c.length ? [Math.min(...c), Math.max(...c)] : [0, 0]; };
  GM.tomePrice = () => GM.tomeRange()[0];
  // ---- the merchant's hall's workshops (levelgen.js LG.shop, w.workshop): the enchantment re-roll, the skill tome and the weapons' bench
  // (arms: durability.js, its prices its own). Always there, as often as you like; the first two at 1.5 times the price of the room that
  // does the same (the armour workshop: forge.js FG.rerollCost; the training hall: areas.js AR.skillLvCost); what each time adds on is
  // that room's own (a piece re-rolled again x1.5, a level x1.25)
  GM.WS_MUL = 1.5;
  GM.wsTomeTargets = () => GM.tomeTargets().map((x) => Object.assign({}, x, { cost: GM.price(G.Areas.SKILL_BASE * Math.pow(1.25, x.lv) * GM.WS_MUL) }));
  GM.WS = [['forge', '⚒️', '#ffb47a'], ['arms', '🔧', '#f0d8a8'], ['tome', '📘', '#a8c4ff']];
  GM.wsRange = (k) => { if (k === 'arms') return G.Dur.benchRange(); const c = k === 'forge' ? GM.forgeTargets().map((it) => G.Forge.rerollCost(it, GM.WS_MUL)) : GM.wsTomeTargets().map((x) => x.cost); return c.length ? [Math.min(...c), Math.max(...c)] : [0, 0]; };
  GM.wsLabel = (k) => {
    if (k === 'forge' && !GM.forgeTargets().length) return '—';
    if (k === 'forge' && G.Meta && G.Meta.free('forge')) return '無料！';
    const [a, b] = GM.wsRange(k); return !b ? '—' : a === b ? U.fmt(a) : `${U.fmt(a)}~${U.fmt(b)}`;
  };
  GM.useWorkshop = function (k) {
    const run = GM.run;
    if (k === 'arms') return G.Dur.bench();
    if (k === 'forge') {
      if (!GM.forgeTargets().length) return deny('✦ 防具がない');
      return G.Forge.open('ench', null, { mul: GM.WS_MUL });
    }
    const list = GM.wsTomeTargets();
    if (!list.length) return deny('全て最大レベル');
    return modal('📘 どのスキルを強化する？', 'レベル+1（スキル・アルティメット：効果量UP・クールタイム-2%／パイルドライバー：威力+60%）', list.map((x) => {
      const d = x.pile ? { icon: '🔨', name: 'パイルドライバー', key: G.input.keyName('crouch') } : { icon: x.s.def.icon, name: x.s.def.name, key: G.input.skillKey(x.i) };
      return { icon: d.icon, label: `[${d.key}]${!x.pile && x.s.def.ult ? ' アルティメット' : ''} ${d.name} Lv${x.lv + 1} → Lv${x.lv + 2}（${U.fmt(x.cost)}🪙）`, disabled: run.coins < x.cost, onPick: () => {
        if (run.coins < x.cost) return deny('🪙 コインが足りない');
        run.coins -= x.cost; GM.quietUntil = performance.now() + 1200; G.sfx.ui('buy');
        if (x.pile) { P.pileTome = (P.pileTome || 0) + 1; G.sfx.ui('rare'); }
        else { x.s.lv = x.lv + 1; x.s.maxCd = G.abilities.cdOf(x.s); G.sfx.magic(P.pos, 'holy'); }
        G.ui.toast(`📘 ${d.icon} ${d.name} Lv${x.lv + 2}`, 'good'); G.ui.refreshWeapon(); G.ui.buildAbilityRow && G.ui.buildAbilityRow();
        const a = G.world && G.world.workshop && G.world.workshop.tome; if (a) G.fx.sparks(a.clone().setY(a.y + 0.3), V(0, 1, 0), 18, 0x80a0ff, 4);
      } };
    }).concat([{ icon: '↩', label: 'キャンセル', out: true, onPick: () => {} }]), { pick: true, raise: list, again: () => (GM.wsTomeTargets().length ? GM.useWorkshop('tome') : GM.resume()) });
  };
  // the price tags over the workshops (as a stand's: written again when what you carry changed). The bench's own sign turns red, bigger and
  // bobbing, while a weapon in your hands is below half its wear
  function buildWsTags(w) {
    const S = GM.shop; S.wsTags = [];
    if (!w.workshop) return;
    for (const [k, icon, col] of GM.WS) {
      const at = w.workshop[k]; if (!at) continue;
      const g = new THREE.Group(); g.position.set(at.x, at.y + 1.45, at.z);
      const ic = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.iconTex(icon, col), transparent: true, depthWrite: false })); ic.scale.setScalar(0.72); g.add(ic);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: priceTex('🪙—', '#f1d79b'), transparent: true, depthWrite: false })); tag.scale.set(1.75, 0.43, 1); tag.position.y = 0.62; g.add(tag);
      w.group.add(g);
      S.wsTags.push({ k, tag, ic, icon, col, y: ic.position.y, lab: null, mark: false, t: -9 });
    }
    retagWs(true);
  }
  function retagWs(now) {
    const S = GM.shop; if (!S || !S.wsTags) return;
    for (const q of S.wsTags) {
      if (q.mark) q.ic.position.y = q.y + Math.abs(Math.sin(GM.time * 3)) * 0.14;
      if (!now && GM.time - q.t < 0.3) continue;
      if (q.k === 'arms' && G.Dur.benchMark() !== q.mark) { q.mark = !q.mark; q.ic.material.map = G.Tex.iconTex(q.icon, q.mark ? '#ff5a48' : q.col); q.ic.material.needsUpdate = true; q.ic.scale.setScalar(q.mark ? 0.95 : 0.72); q.ic.position.y = q.y; }
      q.t = GM.time; const lab = GM.wsLabel(q.k); if (lab === q.lab) continue;
      q.lab = lab; q.tag.material.map = lab === '無料！' ? priceTex(lab, '#8f8') : priceTex('🪙' + lab, '#f1d79b'); q.tag.material.needsUpdate = true;
    }
  }
  // relics are capped at 3: a 4th one asks which owned relic to give up for it
  GM.relicSwap = function (ob, o) {
    o = o || {};
    const owned = [...P.buffs.keys()].filter((id) => G.BUFF_BY_ID[id] && G.BUFF_BY_ID[id].cat === 'relic');
    const giveUp = (id) => { const r = G.BUFF_BY_ID[id];
      P.buffs.delete(id); P.recalc();
      P.addBuff(ob.id); G.ui.toast(`🏺 ${r.icon} ${r.name} → ${ob.icon} ${ob.name} に入れ替えた`, 'good'); G.ui.gain(Object.assign({ kind: 'buff' }, ob));
      if (o.onDone) o.onDone();
    };
    if (G.NuPick) {
      GM.state = 'modal'; I.exitLock();
      const end = (fn) => { if (fn) fn(); if (GM._keepModal) { GM._keepModal = false; return; } GM.resume(); };
      G.NuPick.relicSwap({ nw: ob, owned: owned.map((id) => G.BUFF_BY_ID[id]), take: (k) => end(() => giveUp(owned[k])), out: { label: o.cancelLabel || 'キャンセル', sub: o.cancelSub || '', fn: () => end(o.onCancel) }, back: o.onBack });
      return;
    }
    const opts = owned.map((id) => { const r = G.BUFF_BY_ID[id]; return { icon: r.icon, label: `${r.name} を手放す`, sub: r.desc, onPick: () => giveUp(id) }; });
    opts.push({ icon: '✖', label: o.cancelLabel || 'キャンセル', sub: o.cancelSub || '', out: true, onPick: () => { if (o.onCancel) o.onCancel(); } });
    modal('🏺 遺物が満杯 — 入れ替える遺物を選ぶ', `${ob.icon} <b>${ob.name}</b>：${ob.desc}`, opts, { pick: true, note: o.cancelSub });
    // (o.onBack: the button at the foot, and Esc, go back to where the relic was chosen, nothing lost; only the row above turns it down. A
    // phone's one button is that row)
    const foot = o.onBack && !window.G_MOBILE && document.querySelector('#screens #c-cancel');
    if (foot) foot.onclick = () => { G.sfx.ui('click'); o.onBack(); };
  };
  GM.relicCount = () => [...P.buffs.keys()].filter((id) => G.BUFF_BY_ID[id] && G.BUFF_BY_ID[id].cat === 'relic').length;
  // the stand of kind 'forge': one re-roll of an armour enchantment (forge.js), at the armour workshop's price for the piece chosen;
  // from the cheapest piece to the dearest
  GM.forgeTargets = () => G.Forge.rerollTargets();
  GM.forgeRange = function () { const c = GM.forgeTargets().map((it) => G.Forge.rerollCost(it)); return c.length ? [Math.min(...c), Math.max(...c)] : [0, 0]; };
  GM.priceLabel = (o) => (o.free || (o.kind === 'forge' && G.Meta && G.Meta.free('forge')) ? '無料！' : o.kind === 'forge' || o.kind === 'tome' ? (() => { const [a, b] = o.kind === 'forge' ? GM.forgeRange() : GM.tomeRange(); return !b ? '—' : a === b ? U.fmt(a) : `${U.fmt(a)}~${U.fmt(b)}`; })() : U.fmt(o.price));
  GM.offerPrice = function (kind, obj) {
    if (kind === 'forge') return GM.forgeRange()[0];
    if (kind === 'tome') return GM.tomePrice();
    if (kind === 'weapon' || kind === 'melee') return GM.price(obj.price, true); // (ミシック too: no per-visit rise; weapons come unforged, as they are)
    return GM.price(kind === 'buff' ? BUFF_PRICE[obj.rarity] * (G.isTech(obj) ? 1.2 : 1) : obj.price);
  };
  GM.setupShop = function (w) {
    GM.run.shopVisits++;
    const S = GM.shop = { offers: [], rerolls: 0, w };
    GM.fillShop();
    S.lines = ['ほう…生きてここまで来たか。', '金さえあれば、何でも揃うさ。', '深淵の底には何があるか、知りたいかね？', 'この先の守護者は手強いぞ。', '武器は高いが、命よりは安い。', '良い品を選ぶといい。次はないかもしれん。'];
    S.talkT = 2;
    G.Pawn.setup(w);
    buildWsTags(w);
    // 常連客: the free offer is named 2.4 s in, looked up then on the shelves as they are: "continue" restores the mid-area save after this
    // (other shelves, the free one already bought or rerolled away), and the offer stocked here would be named again for nothing
    if (P.has('e_free')) setTimeout(() => { const fr = GM.shop === S ? S.offers.find((o) => o.free && !o.sold) : null; if (fr) { G.ui.toast(`🎁 常連客特典：${fr.obj.icon} ${fr.obj.name} が無料！ 緑に光る台を探せ`, 'good'); G.sfx.ui('rare'); } }, 2400);
  };
  GM.fillShop = function () { GM._rb = G.Run.shopRarityBonus(GM.area); try { fillShopBody(); } finally { GM._rb = 0; } };
  function fillShopBody() {
    const S = GM.shop, w = S.w;
    // (run.shopOwn: set in a run shared with others, a word of this player's own kept with the run - each one's hall is stocked by a draw of
    // its own, and the same again for one who comes back into it)
    const r = new G.RNG((GM.seed ^ U.hashStr('shop' + GM.area + ':' + S.rerolls + (GM.run && GM.run.shopOwn ? '/' + GM.run.shopOwn : ''))) >>> 0);
    const luck = P.stats.luck;
    for (const o of S.offers) if (o.mesh) w.group.remove(o.mesh);
    if (S.offers.length) w.lightSources = w.lightSources.filter((l) => !l.offer); // (the lights of the wares taken away go with them)
    // six stalls (slot order = the hall's, levelgen.js LG.SHOP_STALLS): weapons (3) / skills (5, the first always an ultimate) / attachments (3) /
    // consumables (3) / armour (5) / boons (5). (The enchantment re-roll and the skill tome are the hall's workshops: always there, as
    // often as you like, not stocked - GM.useWorkshop)
    const kinds = ['arms', 'arms', 'arms',
      'ult', 'skill', 'skill', 'skill', 'skill',
      'attachment', 'attachment', 'attachment',
      'item', 'item', 'item',
      'armor', 'armor', 'armor', 'armor', 'armor',
      'buff', 'buff', 'buff', 'buff', 'tech'];
    const item0 = kinds.indexOf('item');
    if (GM.area >= 8) kinds[kinds.length - 1] = 'relic';
    // ミシック (from area 15, 60%): one of any kind, set out on the stall of its own kind - a gun / melee weapon on the weapons island,
    // armour among the armour, a skill among the skills ... (it used to always take the first weapon pedestal, whatever it was)
    let mythAt = -1, mythObj = null;
    if (GM.area >= 15 && r.chance(0.6)) {
      mythObj = GM.pickOffer('mythic', new Set(), r);
      if (mythObj) {
        const mk = mythObj.relic ? 'relic' : ['attachment', 'skill', 'ult', 'armor'].includes(mythObj.kind) ? mythObj.kind : 'arms';
        mythAt = mk === 'relic' ? kinds.lastIndexOf('relic') : kinds.indexOf(mk);
        if (mythAt < 0) mythObj = null;
      }
    }
    const used = new Set();
    const offers = [];
    let meleeN = mythObj && mythObj.kind === 'melee' ? 1 : 0; // never two melee weapons on the shelves (a class of blades: up to two, classes.js)
    kinds.forEach((k, i) => {
      if (i === mythAt) k = 'mythic';
      // weapon pedestals are fully random between guns and melee, but never more than one melee weapon
      if (k === 'arms') { const ms = G.Classes && G.Classes.meleeShelf ? G.Classes.meleeShelf() : null; k = meleeN < (ms ? ms[1] : 1) && r.chance(ms ? ms[0] : G.MELEE.length / (G.MELEE.length + G.WEAPONS.length) * 1.3) ? 'melee' : 'weapon'; if (k === 'melee') meleeN++; }
      let obj = k === 'mythic' ? mythObj : GM.pickOffer(k === 'item' ? (i === item0 ? 'grenade' : 'util') : k, used, r);
      if (!obj && (k === 'mythic' || k === 'relic' || k === 'tome')) { k = k === 'mythic' ? 'weapon' : k === 'tome' ? 'skill' : 'buff'; obj = GM.pickOffer(k, used, r); }
      if (!obj) return;
      used.add(obj.id);
      const kind = k === 'pile' || k === 'tech' ? 'buff' : k === 'mythic' ? (obj.relic ? 'relic' : obj.kind === 'melee' || obj.kind === 'attachment' || obj.kind === 'skill' || obj.kind === 'ult' || obj.kind === 'armor' ? obj.kind : 'weapon') : k;
      const inst = kind === 'armor' ? G.Inv.makeArmor(obj.id, () => r.next()) : null; // armour: enchantments are rolled when the shelf is stocked
      offers.push({ kind, obj, inst, price: Math.round(GM.offerPrice(kind, obj) * (inst ? G.Inv.enchMul(inst) : 1) / 10) * 10, sold: false, slot: w.shopSlots[i] });
    });
    // (the forge and the tome only count while there is something they can raise)
    if (P.has('e_free') && GM.run.freeArea !== GM.area) { const g = offers.filter((o) => o.kind !== 'buff' && !(o.kind === 'forge' && !GM.forgeTargets().length) && !(o.kind === 'tome' && !GM.tomeTargets().length)); if (g.length) { const f = r.pick(g); f.price = 0; f.free = true; GM.run.freeArea = GM.area; } }
    // rare: a revive charm for a fortune
    if (G.Run.revivesAllowed() && r.chance(0.16 + Math.min(0.1, GM.area * 0.004))) { const o = offers.find((x) => x.kind === 'buff' && x.obj.cat !== 'pile'); if (o) { o.kind = 'revive'; o.obj = GM.REVIVE; o.price = GM.revivePrice(); o.free = false; } }
    S.offers = offers;
    for (const o of offers) buildPedestal(o, w);
  }
  GM.buildPedestal = buildPedestal;
  // a stand's price tag: one texture per text and colour, shared. Made anew each time, they were never let go - a world's dispose keeps
  // materials and textures, and the warm-up builds every kind of stand each area (warmup.js) - and the GPU memory grew by some 3 MB an
  // area. Past PRICE_MAX the oldest is disposed: a stand still showing it only has it sent to the GPU again.
  const priceTexes = new Map(), PRICE_MAX = 64;
  function priceTex(text, color) {
    const k = text + '|' + color; let t = priceTexes.get(k);
    if (t) { priceTexes.delete(k); priceTexes.set(k, t); return t; }
    t = G.Tex.textTex(text, { color, size: 30 }); priceTexes.set(k, t);
    if (priceTexes.size > PRICE_MAX) { const [k0, t0] = priceTexes.entries().next().value; priceTexes.delete(k0); t0.dispose(); }
    return t;
  }
  // the price over a stand that is a range (the travelling smith, the tome: from the cheapest to the dearest of what you carry) is
  // written again when what you carry changed - a weapon sold, bought, forged, a skill learnt (it was written once, as the stand was made)
  function retag(o) {
    if (o.free || !o.tag || (o.kind !== 'forge' && o.kind !== 'tome') || GM.time - (o._labT || -9) < 0.3) return;
    o._labT = GM.time;
    const lab = GM.priceLabel(o); if (lab === o._lab) return;
    o._lab = lab; o.tag.material.map = lab === '無料！' ? priceTex(lab, '#8f8') : priceTex('🪙' + lab, '#f1d79b'); o.tag.material.needsUpdate = true;
  }
  // what a dummy of the merchant's hall holds a pair of gauntlets or boots with (forgeroom.js fg_rest_*), on the place's vertex-coloured
  // materials (none of its own). Kept on the world
  function restParts(w, slot) {
    const C = w._rest || (w._rest = {}); if (C[slot]) return C[slot];
    const parts = (slot === 'hands' || slot === 'feet') && G.GFX && G.GFX.propGeo ? G.GFX.propGeo('fg_rest_' + slot) : null, vc = w.mats.vc || {};
    return (C[slot] = (parts || []).map((q) => {
      const g = q.g.clone(), n = g.attributes.position.count, t = q.tint || [1, 1, 1], a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(t, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return { g, mat: vc[q.m] || w.mats[q.m] || vc.wall };
    }));
  }
  function buildPedestal(o, w) {
    const g = new THREE.Group();
    const s = o.slot;
    g.position.set(s.x, s.y, s.z);
    // (the merchant's hall: the weapons lie across the pegs of a wall rack, the armour is worn by a dummy - both turned with their stall,
    // and still. levelgen.js LG.shop)
    const onRack = !!(s.rack && (o.kind === 'weapon' || o.kind === 'melee') && G.Arsenal && G.Arsenal.rackDisplay), onStand = !!(s.stand && o.kind === 'armor');
    if ((onRack || onStand) && s.ry !== undefined) g.rotation.y = s.ry;
    const rc = G.ui.R(o.obj.rarity);
    let disp;
    if (onRack) {
      disp = G.Arsenal.rackDisplay(o.kind, o.obj); disp.position.y = -disp.userData.lo + 0.015; disp.userData.still = true;
    } else if (o.kind === 'weapon' || o.kind === 'melee') {
      disp = o.kind === 'melee' ? G.weapons.meleeDisplayModel(o.obj) : G.weapons.displayModel(o.obj);
      const box = new THREE.Box3().setFromObject(disp); const c = box.getCenter(V()); disp.position.sub(c);
      const wrap = new THREE.Group(); wrap.add(disp); { const L = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z), cap = s.big ? 2.1 : 1.42; let k = s.big ? 1.75 : 1.3; if (L * k > cap) k = cap / L; wrap.scale.setScalar(k); } disp = wrap;   // (a long gun is shown a little smaller: it must not hide the ware on the next stand)
      disp.position.y = s.big ? 0.55 : 0.45; // the weapon island shows its guns larger
    } else {
      disp = new THREE.Group();
      const PG = G.Props.PG;
      const col = new THREE.Color(rc);
      const m = new THREE.MeshStandardMaterial({ color: col, emissive: col.clone().multiplyScalar(0.35), metalness: 0.6, roughness: 0.3 });
      // (what stands on a shop's stands, shaped in gfx.js wareGeo: an anvil, a tome, a scroll, a breastplate, a medal, a lantern, a
      // sight, a flask, a rune stone. The part that tells the rarity takes its colour; the rest is iron, hide, glass)
      const WG = G.GFX && G.GFX.wareGeo, WM2 = G.weapons.mats, mk = (c, o2) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7 }, o2 || {}));
      const MM = { rc: m, iron: WM2.gun, steel: WM2.steel, wood: w.mats.woodDark, page: w.mats.candle, leather: mk(0x3a2216), gold: mk(0x9c7a36, { metalness: 0.9, roughness: 0.4 }), glass: mk(0xa8c0c8, { transparent: true, opacity: 0.28, roughness: 0.05 }), stone: mk(0x4a4844, { roughness: 0.95 }), wax: mk(0x6e1414, { roughness: 0.45 }) };
      const ware = (name) => { const d = WG ? WG(name) : null; if (!d) return false; for (const q of d) disp.add(new THREE.Mesh(q.g, MM[q.m] || WM2.gun)); return true; };
      // (an attachment, or a piece of armour off a dummy: the very thing it is, as it lies on the floor - groundlook.js)
      const itself = (type, name) => { const GL = G.GroundLook, id = o.obj.id; if (GL && GL.has(type, id)) disp.add(GL.stand({ type, id, n: 1 }, !!o.free, () => ware(name))); else ware(name); };
      const glow = (c, sz, op) => { const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.setScalar(sz); disp.add(gl); };
      if (o.kind === 'forge') { ware('forge'); glow(0xc9a0ff, 0.5, 0.3); }   // (the anvil of the armour re-roll, a violet light over it as the enchantments')
      else if (o.kind === 'tome') { ware('tome'); glow(0x80a0ff, 0.5, 0.3); }
      else if (o.kind === 'armor') {
        const A = G.ARMOR_MAT_BY_ID[o.obj.mat]; MM.plate = new THREE.MeshStandardMaterial({ color: new THREE.Color(A.col).multiplyScalar(onStand ? 0.7 : 1), metalness: o.obj.mat === 'plate' || o.obj.mat === 'chain' ? 0.8 : 0.1, roughness: 0.5 });
        // (on a dummy it is worn, the very piece it is on a fighter; gauntlets hang from a bar through its shoulders, boots stand on a
        // board on its cross foot)
        const GL = G.GroundLook;
        if (onStand && GL && GL.has('armor', o.obj.id)) {
          for (const q of restParts(w, o.obj.slot)) disp.add(new THREE.Mesh(q.g, q.mat));
          disp.add(GL.wear({ type: 'armor', id: o.obj.id, n: 1 }, !!o.free)); disp.userData.worn = true;
        }
        else if (onStand) ware('armor'); else itself('armor', 'armor');
      }
      else if (o.kind === 'relic') { ware('relic'); glow(0xffb040, 0.6, 0.35); }
      else if (o.kind === 'revive') {   // (the soul lantern: an iron lantern about a pale flame)
        ware('revive');
        const flame = new THREE.Mesh(PG.sph, new THREE.MeshBasicMaterial({ color: 0xc8e4ff })); flame.scale.set(0.04, 0.07, 0.04); disp.add(flame);
        glow(0x80c8ff, 0.45, 0.7);
      }
      else if (o.kind === 'skill') ware('skill');
      else if (o.kind === 'attachment') itself('att', 'attachment');
      else if (o.kind === 'item') {   // (a consumable as the thing it is - a roll of gauze, a kit, a flask - itemanim.js display; a flask where it has no shape)
        if (o.obj.cat === 'grenade' && G.GrenFX) disp.add(G.GrenFX.build(o.obj.id, 1.25));
        else { const sh = G.ItemAnim && G.ItemAnim.display ? G.ItemAnim.display(o.obj.id, { fit: 0.3 }) : null; if (sh) disp.add(sh); else ware('potion'); }
      }
      else ware('buff');
      disp.position.y = 0.45; disp.scale.setScalar(1.5);
      if (onStand) { const body = !!disp.userData.worn; disp.position.set(0, body ? 0 : 0.62, body ? 0 : 0.07); disp.scale.setScalar(body ? 1 : 1.05); disp.userData.still = true; }
    }
    g.add(disp);
    // (the icon and the price over the ware: over a rack's bay under its cornice, over a dummy's head)
    const iy = onRack ? 0.74 : onStand ? 2.18 : 1.15, ty = onRack ? 1.06 : onStand ? 2.52 : 1.55;
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.iconTex(o.obj.icon, rc), transparent: true, depthWrite: false }));
    icon.scale.setScalar(0.55); icon.position.y = iy; g.add(icon);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: GM.priceLabel(o) === '無料！' ? priceTex('無料！', '#8f8') : priceTex('🪙' + GM.priceLabel(o), '#f1d79b'), transparent: true, depthWrite: false }));
    tag.scale.set(0.9, 0.22, 1); tag.position.y = ty; g.add(tag);
    // the rarity: a ring on the floor under it; on the rack a line of it on the board under the bay
    const ring = new THREE.Mesh(onRack ? new THREE.PlaneGeometry(0.62, 0.035) : new THREE.RingGeometry(0.42, 0.5, 32), new THREE.MeshBasicMaterial({ color: rc, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    if (onRack) ring.position.set(0, -0.27, -0.3); else { ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; }
    g.add(ring);
    g.userData.shopPiece = true; // (a stall's own, not the room's: tests/geom_audit.js 'mini')
    w.group.add(g);
    o.mesh = g; o.disp = disp; o.tag = tag;
    if (o.free) buildFreeHighlight(o, g, disp);
    o.pos = onRack ? V(s.x, s.y + 0.12, s.z) : onStand ? V(s.x, s.y + 1.3, s.z) : V(s.x, s.y + 0.6, s.z);
    const lp = onRack ? V(s.x + (s.nx || 0) * 0.8, s.y + 0.9, s.z + (s.nz || 0) * 0.8) : onStand ? V(s.x + (s.nx || 0) * 1.3, s.y + 2.3, s.z + (s.nz || 0) * 1.3) : V(s.x, s.y + 1.2, s.z);
    w.lightSources.push({ pos: lp, color: rc, intensity: (G.RARITY[o.obj.rarity].tier >= 3 ? 4 : 2.5) * (onStand ? 0.55 : 1), range: 4.5, flame: 0, emit: false, ph: Math.random() * 9, prio: 0.6, steady: true, offer: o });
  }

  // a free item must not be missed: glowing outline on the item, a light pillar and halo visible through walls,
  // a big bouncing "free" tag, sparkles and an on-screen pointer (removed with the pedestal once taken)
  function buildFreeHighlight(o, g, disp) {
    const COL = 0x7dff8a;
    const hull = disp.clone(true);
    const om = new THREE.MeshBasicMaterial({ color: COL, side: THREE.BackSide, transparent: true, opacity: 0.9, depthWrite: false });
    hull.traverse((m) => { if (m.isMesh) m.material = om; else if (m.isSprite) m.visible = false; });
    hull.scale.multiplyScalar(1.12);
    g.add(hull);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: COL, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    glow.scale.set(2.2, 2.2, 1); glow.position.y = 0.6; glow.renderOrder = 6; g.add(glow);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.55, 9, 20, 1, true), G.fx.shaftMat(COL));
    beam.position.y = 4.5; g.add(beam);
    const rings = [0.62, 0.82].map((r) => { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.07, 40), new THREE.MeshBasicMaterial({ color: COL, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; g.add(m); return m; });
    const big = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.textTex('🎁 無料！', { color: '#9f9', size: 40 }), transparent: true, depthWrite: false, depthTest: false }));
    big.scale.set(1.5, 0.38, 1); big.position.y = 2.05; big.renderOrder = 7; g.add(big);
    o.freeFx = { hull, om, glow, beam, rings, big };
  }
  // The armour to put on (おすすめ: autowear.js IV.recs, one a part, the bag's own counted in) is marked where it stands: a gold star and the
  // word over a dummy of the hall, drawn over whatever is between and larger from afar, so that it is told from across the hall (right before
  // it the panel says it, and the word would lie over the next one's price); a star over a piece on the ground. Looked at again now and
  // then: what you wear, carry and have taken changes it
  let recMats = null;
  function recMat() {
    if (recMats) return recMats;
    const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
    const gl = g.createRadialGradient(n / 2, n / 2, 8, n / 2, n / 2, n / 2); gl.addColorStop(0, 'rgba(255,214,90,0.6)'); gl.addColorStop(0.55, 'rgba(255,190,60,0.22)'); gl.addColorStop(1, 'rgba(255,180,50,0)'); g.fillStyle = gl; g.fillRect(0, 0, n, n);
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 19 : 44; g[i ? 'lineTo' : 'moveTo'](n / 2 + Math.cos(a) * r, n / 2 + 2 + Math.sin(a) * r); } g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 11; g.strokeStyle = '#2a1704'; g.stroke();
    const f = g.createLinearGradient(0, 20, 0, 108); f.addColorStop(0, '#fff6c8'); f.addColorStop(0.45, '#ffd84a'); f.addColorStop(1, '#f09a1c'); g.fillStyle = f; g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.sign = 1;
    const mk = (map) => new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, fog: false });
    const w = G.Tex.textTex('おすすめ', { color: '#ffdc66', size: 40 }); w.userData.own = false;
    return (recMats = { star: mk(t), word: mk(w), near: new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }) });
  }
  function recMark(o) {
    const M = recMat(), g = new THREE.Group(), word = new THREE.Sprite(M.word), star = new THREE.Sprite(M.star), y = o.tag.position.y;
    word.scale.set(1.1, 0.275, 1); word.position.y = y + 0.25; star.center.set(0.5, 0.2); star.position.y = y + 0.4; word.renderOrder = star.renderOrder = 7;
    g.add(word, star); o.mesh.add(g); return (o.recFx = { g, star, word });
  }
  let recT = 0;
  function updateRecs(dt) {
    const IV = G.Inv, S = GM.stage === 'shop' ? GM.shop : null;
    recT -= dt;
    if (recT <= 0) {
      recT = 0.4;
      const L = S ? S.offers.filter((o) => o.kind === 'armor' && !o.sold && o.inst && o.mesh) : [], bag = IV.bagArmor(P);
      if (L.length) { const R = IV.recs(bag.concat(L.map((o) => o.inst)), P); for (const o of L) { o.rec = R.has(o.inst); if (o.rec && !o.recFx) recMark(o); if (o.recFx) o.recFx.g.visible = o.rec; } }
      const D = IV.ground.filter((q) => q.it && q.it.type === 'armor' && q.tag);
      if (D.length) {
        const R = IV.recs(bag.concat(D.map((q) => q.it)), P);
        for (const q of D) { q.rec = R.has(q.it); if (q.rec && !q.star) { q.star = new THREE.Sprite(recMat().near); q.star.scale.setScalar(0.5); q.star.position.y = q.tag.position.y + 0.38; q.g.add(q.star); } if (q.star) q.star.visible = q.rec; }
      }
    }
    if (S) for (const o of S.offers) if (o.rec && o.recFx && !o.sold) { const s = o.slot, d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); o.recFx.word.visible = d > 3.4; o.recFx.star.scale.setScalar((0.62 + 0.03 * Math.sin(GM.time * 3)) * Math.max(1, Math.min(2.4, d / 7))); }
  }
  function updateFreeOffers(dt) {
    const S = GM.shop; let host = document.getElementById('free-markers');
    const list = S ? S.offers.filter((o) => o.free && !o.sold && o.freeFx) : [];
    if (!list.length) { if (host) host.innerHTML = ''; return; }
    if (!host) { host = document.createElement('div'); host.id = 'free-markers'; G.ui.el.hud.appendChild(host); }
    const t = GM.time, Wd = window.innerWidth, Hd = window.innerHeight, v = V();
    list.forEach((o, i) => {
      const f = o.freeFx, p = 0.5 + 0.5 * Math.sin(t * 4);
      f.om.opacity = 0.55 + 0.4 * p; f.glow.material.opacity = 0.35 + 0.3 * p; f.beam.material.opacity = 0.12 + 0.1 * p; f.beam.rotation.y += dt;
      f.rings.forEach((r, k) => { r.scale.setScalar(1 + 0.12 * Math.sin(t * 3 + k * 1.5)); r.material.opacity = 0.5 + 0.4 * Math.sin(t * 3 + k * 1.5); });
      f.big.position.y = 2.05 + Math.abs(Math.sin(t * 3)) * 0.18;
      f.hull.rotation.y = o.disp.rotation.y; f.hull.position.y = o.disp.position.y;
      if (Math.random() < dt * 12) { const a = Math.random() * 6.28; G.fx.add.spawn(o.pos.x + Math.cos(a) * 0.6, o.pos.y - 0.3, o.pos.z + Math.sin(a) * 0.6, 0, U.rand(0.8, 1.6), 0, 1.0, 0.07, 0.01, 0.5, 1, 0.55, 0.9, 0, 0); }
      // screen pointer (clamped to the edge when off-screen)
      let el = host.children[i]; if (!el) { el = document.createElement('div'); el.className = 'fm'; host.appendChild(el); }
      v.copy(o.pos).setY(o.pos.y + 1.8).project(camera);
      let x = (v.x * 0.5 + 0.5) * Wd, y = (-v.y * 0.5 + 0.5) * Hd; const behind = v.z > 1;
      if (behind) { x = Wd - x; y = Hd - 60; }
      let off = behind || x < 40 || x > Wd - 40 || y < 70 || y > Hd - 70;
      if (G.ui.markClamp) { const c = G.ui.markClamp(x, y, 30, 22, null, el); x = c[0]; y = c[1]; off = off || c[2]; } else { x = U.clamp(x, 40, Wd - 40); y = U.clamp(y, 70, Hd - 70); }
      el.style.transform = `translate(${x}px, ${y}px)`; el.classList.toggle('off', off);
      const html = `<span>🎁</span><b>無料 ${Math.round(Math.hypot(P.pos.x - o.pos.x, P.pos.z - o.pos.z))}m</b>`;
      if (el._h !== html) { el.innerHTML = html; el._h = html; }
    });
    while (host.children.length > list.length) host.lastChild.remove();
  }
  GM.updateFreeOffers = updateFreeOffers;

  // ---------------- interaction ----------------
  let lookTarget = null;
  let cTo = null;
  // Is there no wall and no floor between the eye and a chest? Any one of a few points of it in sight will do. The chest itself, what can be
  // broken and what stands no higher than the hip on the same floor (one reaches over it) are not in the way
  GM.chestSeen = function (it, eye) {
    const w = G.world, own = it.own || [], y0 = it.pos.y - 0.5, top = (own.length ? own[0].y1 : y0 + 0.7) + 0.1, p = cTo2 || (cTo2 = new THREE.Vector3()), d = cDir || (cDir = new THREE.Vector3());
    const opts = { filter: (c) => !c.dest && !own.includes(c) && !(c.y0 <= y0 + 0.3 && c.y1 > y0 + 0.05 && c.y1 < y0 + 1.1) };
    for (const q of CHEST_PTS) {
      d.subVectors(p.set(it.pos.x + q[0], q[2] ? it.pos.y : top, it.pos.z + q[1]), eye); const L = d.length(); if (L < 0.1) return true;
      if (!w.raycast(eye, d.divideScalar(L), L - 0.05, opts)) return true;
    }
    return false;
  };
  const CHEST_PTS = [[0, 0, 0], [0, 0, 1], [0.35, 0, 0], [-0.35, 0, 0], [0, 0.35, 0], [0, -0.35, 0]];
  let cTo2 = null, cDir = null;
  function updateInteraction(dt) {
    const w = G.world;
    cTo = cTo || new THREE.Vector3();
    const eye = camera.position, f = P.forward();
    let best = null, bd = 1e9;
    const consider = (pos, r, data, maxDist) => {
      const to = cTo.copy(pos).sub(eye); const d = to.length(); // (a vector kept, not one made per thing looked at)
      if (d > (maxDist || 3.4)) return;
      const t = to.dot(f); if (t < 0) return;
      const perp = Math.sqrt(Math.max(0, d * d - t * t));
      if (perp < r && d < bd) { bd = d; best = data; }
    };
    if (G.Rift.active()) { const q = G.Rift.reach(); consider(G.Rift.target(), q.r, { type: 'rift' }, q.d); }
    if (G.Tome) G.Tome.consider(consider); // (a guardian's 秘伝の書 on the floor)
    if (G.Rooms2.considerBasin) G.Rooms2.considerBasin(consider); // (the healing basin by a guardian's road: rooms2.js)
    if (G.Haul) G.Haul.consider(consider); // (the box of what did not fit in the bag, by the gates: haul.js)
    if (G.SkillStone) G.SkillStone.consider(consider); // (a skill stone on the floor, the stones of a shrine of trial: skillstone.js, shrine.js)
    if (G.Prologue) G.Prologue.consider(consider); // (the box of the prologue, prologue.js)
    if (G.Lobby) G.Lobby.consider(consider); // (the stations of the hall of descent, lobby.js)
    if (G.Arsenal) G.Arsenal.consider(consider); // (the three plinths of the armoury, arsenal.js)
    if (G.Casino) G.Casino.consider(consider); // (the casino's machines, casino.js)
    if (G.Engineer) G.Engineer.consider(consider); // (a machine of your own: engineer.js)
    if (G.Arena2) G.Arena2.consider(consider); // (a beacon of a defense to mend, arena2.js)
    if (GM.shop) {
      for (const o of GM.shop.offers) if (!o.sold) { consider(o.pos, 0.6, { type: 'offer', o }); retag(o); }
      if (GM.stage === 'shop') {
        consider(w.rerollPos.clone().setY(1.0), 0.8, { type: 'reroll' });
        if (w.fountainPos) consider(w.fountainPos.clone().setY(1.0), 1.5, { type: 'fountain' }, 4);
        if (w.workshop) { retagWs(); for (const [k] of GM.WS) if (w.workshop[k]) consider(w.workshop[k], 0.9, { type: 'workshop', k }, 3.8); }
      }
      if (!GM.shop.mini && w.sellPos) consider(w.sellPos, 1.3, { type: 'sell' }, 3.6);
    }
    for (const g of G.Inv.ground) consider(g.pos, 0.6, { type: 'loot', g }, 3.2);
    for (const it of w.interactables) {
      if (it.type === 'chest') {
        const left = it.opened && it.cont && it.cont.items.length;
        if ((left || !it.opened) && it.pos.distanceTo(eye) <= 3.2 && GM.chestSeen(it, P.eyePos())) consider(it.pos, 0.9, { type: left ? 'chestOpen' : 'chest', it }, 3.2);
      }
      else if (it.type === 'npc' && !it.used) consider(it.pos, 1.0, { type: 'npc', it }, 4);
      else if (it.type === 'shrine' && !it.used) consider(it.pos, 1.2, { type: 'shrine', it }, 4);
      else if (it.type === 'anvil') consider(it.pos, 1.2, { type: 'anvil', it }, 4);
      else if (it.type === 'cauldron') consider(it.pos, 1.3, { type: 'cauldron', it }, 4);
      else if (it.type === 'celldoor' && it.door.state !== 'broken') consider(it.pos, 1.0, { type: 'celldoor', it }, 3.4);
      else if (it.type === 'gimmick' && (!it.gim.used || (G.Gim.K[it.gim.kind] || {}).cd)) consider(it.pos, it.r, { type: 'gimmick', it }, it.reach); // (one gathering itself again tells you how long)
    }
    lookTarget = best;
    G.ui.holdRing(-1); // shown again below while a device is being worked
    updateSearch(dt);
    if (!best) { G.ui.showInteract(null); return; }
    const coins = GM.run.coins;
    if (best.type === 'offer') {
      const o = best.o, ob = o.obj;
      // (the panel's key first: the same as shown, the panel is left as it is and the offer is not described again - it was, every frame)
      const ikey = 'o' + ob.id + coins + P.wIdx + (o.rec ? 'r' : '') + ((o.kind === 'forge' || o.kind === 'tome') && !o.free ? GM.priceLabel(o) : '');
      if (G.ui._ikey !== ikey) {
        const info = describeOffer(o);
        G.ui.showInteract({ key: ikey, offer: o, own: GM.shopNote ? GM.shopNote('offer') : '', icon: o.kind === 'armor' ? G.armorIcon(ob) : ob.icon, kc: o.kind === 'item' && G.InvUI.kindCls ? G.InvUI.kindCls({ type: 'item', id: ob.id }) : '', el: G.Elem.tagOf(ob), name: ob.name, rc: G.ui.R(ob.rarity), cat: info.cat, desc: window.G_MOBILE && o.kind === 'armor' && !ob.mythic ? '' : U.esc(o.kind === 'skill' ? G.abilities.saysOf(ob) : ob.desc), stats: info.stats, note: withShopNote(info.note, 'offer'), price: (o.kind === 'forge' || o.kind === 'tome') && !o.free ? GM.priceLabel(o) : o.price, afford: coins >= ((o.kind === 'forge' || o.kind === 'tome') && !o.free ? (o.kind === 'forge' ? GM.forgeRange()[0] : GM.tomeRange()[0]) : o.price), action: info.action || '購入' });
      }
    } else if (best.type === 'fountain') {
      const F = GM.FOUNTAIN, used = !!GM.shop.fountUsed, cost = GM.fountainCost(), full = P.hp >= P.stats.maxHp;
      G.ui.showInteract({ key: 'fount' + coins + Math.round(P.hp) + (used ? 'u' : full ? 'f' : ''), icon: '⛲', name: '癒しの泉', rc: '#a8e8ff', cat: used ? 'もう涸れている' : `最大HPの${Math.round(F.frac * 100)}%（${Math.round(GM.fountainHeal())}）回復する`,
        desc: used ? '' : `1回のみ · ${full ? 'HPは最大' : `現在 HP ${Math.ceil(P.hp)} / ${P.stats.maxHp}`}`, price: used ? undefined : cost, afford: coins >= cost, action: used || full ? null : '飲む' });
    } else if (best.type === 'sell') {
      G.ui.showInteract({ key: 'sell' + coins, icon: '⚖️', name: '買取屋', rc: '#e0c070', cat: `アイテムを売却（武器は買値の${G.Pawn.armPct()}%、ほかは${Math.round(G.Pawn.RATE * 100)}%）`, desc: '', action: '売る' });
    } else if (best.type === 'workshop') {
      const k = best.k, lab = GM.wsLabel(k), lo = GM.wsRange(k)[0];
      if (k === 'forge') {
        const n = GM.forgeTargets().length;
        G.ui.showInteract({ ws: 'forge', key: 'wsf' + coins + lab + n, icon: '⚒️', name: 'エンチャントのリロール', rc: '#ffa860', cat: '工房・何度でも使える', desc: '防具のメインかエンチャント枠を1つ選んでリロールする。', note: n ? `防具 ${n}点・リロールのたびに値上がり` : '防具がない', price: lab, afford: n > 0 && (lab === '無料！' || coins >= lo), action: '使う' });
      } else if (k === 'arms') {
        const L = P.weapons.concat(P.melee || []).filter((x) => G.Dur.wears(x)), nt = L.map((x) => `${x.def.icon} ${G.weapons.durInfo(x).pct}%`).join('　');
        G.ui.showInteract({ ws: 'arms', key: 'wsa' + coins + lab + nt, icon: '🔧', name: '修理台', rc: '#f0d8a8', cat: '工房・何度でも使える', desc: '武器の耐久を全回復するか、レアリティを1段階上げる。', note: L.length ? `耐久　${nt}` : '', price: lab, afford: lo > 0 && coins >= lo, action: '使う' });
      } else {
        const list = GM.wsTomeTargets();
        G.ui.showInteract({ ws: 'tome', key: 'wst' + coins + lab, icon: '📘', name: 'スキル強化', rc: '#a8c4ff', cat: '工房・何度でも使える', desc: '所持スキルを1つ選んでレベル+1（効果量UP・クールタイム-2%）。', note: list.length ? '価格はスキルの Lv で変わる：' + P.skills.filter((s) => s).map((s) => `${s.def.icon}Lv${(s.lv || 0) + 1}`).join(' ') : '全て最大レベル', price: lab, afford: list.length > 0 && coins >= lo, action: '使う' });
      }
    } else if (best.type === 'reroll') {
      const cost = GM.rerollCost();
      G.ui.showInteract({ key: 'reroll' + coins, icon: '🎲', name: '運命の祭壇', cat: 'ショップの品揃えを入れ替える', desc: '使うたびに価格が上がる。', note: withShopNote('', 'reroll'), price: cost, afford: coins >= cost, action: 'リロール' });
    } else if (best.type === 'npc') {
      const ev = best.it.ev, no = G.Areas.folkNote(best.it); // (no: why they cannot be spoken to just now - someone else is, or one's deals are made)
      G.ui.showInteract({ key: 'npc' + ev.id + no, icon: ev.icon, name: ev.npc, rc: ev.rc || '#b080e0', cat: no ? U.esc(no) : ev.cat || '話しかける', desc: no ? '' : ev.desc || '何か用があるようだ…', action: no ? null : ev.act || '話す' }); // (a thing rather than a person - the training hall's stele - says so: ev.cat / desc / act)
    } else if (best.type === 'shrine') {
      G.ui.showInteract({ key: 'shrine', icon: '⛩️', name: '祈りの祠', rc: '#60d0c0', cat: '全回復・防具の修理＋強化を1つ', desc: '1回のみ', action: '祈る' });
    } else if (best.type === 'anvil') {
      G.ui.showInteract({ key: 'anvil' + coins, icon: '⚒️', name: '工房の金床', rc: '#e08040', cat: '防具工房', desc: 'メインとエンチャントのリロール・防具の修理', action: '使う' });
    } else if (best.type === 'cauldron') {
      const left = Math.max(0, 2 - (best.it.used || 0));
      if (left <= 0) G.ui.showInteract({ key: 'cauldron0', icon: '⚗️', name: '練成の釜', rc: '#7a8480', cat: '練成終了（残り 0 / 2回）', desc: '「釜の火は消え去った。深淵の恵みはここまでだ…」', action: null });
      else G.ui.showInteract({ key: 'cauldron' + left, icon: '⚗️', name: '練成の釜', rc: '#58d898', cat: `防具・武器・アタッチメント・消耗品・金品の練成（残り ${left} / 2回）`, desc: '同種・同レアリティのアイテム2つを1段階上のレアリティに練成する。', action: '練成する' });
    } else if (best.type === 'rift') {
      G.ui.showInteract({ key: 'rift', icon: '✨', name: '光の裂け目', rc: '#ffe6a8', cat: 'この先に深淵の外の光が見える', desc: '', action: '入る' });
    } else if (best.type === 'loot') {
      const g = best.g, d = G.Inv.def(g.it);
      // (a kit, js/flask.js G.Medkit: one carrying the most is told so before trying)
      const MK = G.Medkit, full = !!(MK && MK.isKit(g.it) && MK.count() >= MK.MAX);
      G.ui.showInteract(Object.assign({ it: g.it, key: 'loot' + g.it.uid + (full ? 'f' : ''), icon: d.icon, kc: G.InvUI.kindCls ? G.InvUI.kindCls(g.it) : '', el: G.Elem.itemTag(g.it), name: d.name + (g.it.n > 1 ? ` ×${g.it.n}` : ''), rc: G.ui.R(d.rarity), cat: '', desc: '', action: '拾う' }, full ? { note: `これ以上持てない（${MK.MAX}個まで）` } : {}));
      if (I.hit('interact')) G.Inv.pickUp(g);
      return;
    } else if (best.type === 'chestOpen') {
      const it = best.it;
      G.ui.showInteract({ key: 'chesto' + it.cont.items.length, icon: it.icon, name: GM.CHEST_NAMES[it.tier], rc: ['#b8b2a7', '#4d9be6', '#f0a030', '#ff68d8'][it.tier], cat: `中身 ${it.cont.items.length}個`, desc: '', action: '開く' });
      // (what was left in it)
      if (I.hit('interact') && GM.mayOpen(it)) G.InvUI.open(it.cont, it);
      return;
    } else if (best.type === 'chest') {
      const it = best.it, own = GM.chestOf(it);
      G.ui.showInteract({ key: 'chest' + it.tier + own, icon: it.icon, name: own ? `${own} の宝箱` : GM.CHEST_NAMES[it.tier], rc: ['#b8b2a7', '#4d9be6', '#f0a030', '#ff68d8'][it.tier], cat: own ? '🔒 ' + GM.CHEST_NAMES[it.tier] : '宝箱', desc: '', action: own ? null : '開ける' });
      if (I.hit('interact') && GM.mayOpen(it)) { G.sfx.chestUnlock && G.sfx.chestUnlock(it.pos); doInteract(best); }
      return;
    } else if (best.type === 'celldoor') {
      // a prison cell's iron gate (strata fields): one press opens it, or shuts an open one (only when nobody stands in the doorway)
      const it = best.it, closing = it.door.state === 'open';
      if (closing) {
        G.ui.showInteract({ key: 'cdoorc', icon: '🔒', name: '鉄格子の扉', rc: '#9aa4b0', cat: '閉める', desc: '', action: '閉める' });
        if (I.hit('interact') && GM.mayOpen(it) && !G.Strata.closeDoor(it.door)) G.ui.toastSmall('🚪 扉の前に誰かいて閉められない');
        return;
      }
      G.ui.showInteract({ key: 'cdoor', icon: '🔓', name: '鉄格子の扉', rc: '#9aa4b0', cat: '開ける', desc: '', action: '開ける' });
      if (I.hit('interact') && GM.mayOpen(it)) G.Strata.openDoor(it.door);
      return;
    } else if (best.type === 'gimmick') {
      // the field's device (gimmick.js): worked with the key (one press, keep looking at it), or only named when it is set off by shooting it
      G.Gim.prompt(best.it, I);
      return;
    } else if (best.type === 'tome') {
      // the 秘伝の書 (tome.js): picked up and read
      G.Tome.prompt(best, I);
      return;
    } else if (best.prompt) {
      // a thing that says and does its own (skillstone.js, shrine.js)
      best.prompt(best, I);
      return;
    }
    if (I.hit('interact')) doInteract(best);
  }
  GM.CHEST_NAMES = ['古びた宝箱', '上等な宝箱', '装飾された宝箱', '守護者の秘宝箱'];
  // whether a chest, a body or a cell's gate opens on the key now (one press: nothing to hold). Not with the hands taken (the pile
  // driver's slam); a hook may hold one back (returns false)
  GM.mayOpen = (it) => !P.handsBlocked() || !!(G.EngRobot && G.EngRobot.mayOpen(it)); // (作業用ロボット: a door, no more)
  // (a chest that is someone else's: their name, else nothing - a shared game's: coop/sync.js)
  GM.chestOf = () => '';
  // ---------------- timed use (the fields' devices, gimmick.js): one press, keep looking at it ----------------
  GM.search = null;
  GM.startSearch = function (it, pos, base, icon, onDone, label) {
    if (P.handsBlocked()) { if (G.EngRobot) G.EngRobot.mayOpen(); return; } // (both hands go into it: not in the pile driver's slam; a reload, an item ... are put down, player.js stopActions)
    P.beginHands('search');
    GM.search = { it, pos: pos.clone(), t: 0, dur: base, icon, onDone, label: label || '探索中…', pryT: 0 };
    G.sfx.mech('boltBack', 0, 0.8);
  };
  GM.cancelSearch = function (why) {
    const S = GM.search; if (!S) return;
    GM.search = null;
    if (why) { G.sfx.ui('deny'); G.ui.toastSmall(why); }
  };
  function updateSearch(dt) {
    const S = GM.search; if (!S) return;
    if (P.dead || GM.state !== 'playing') { GM.cancelSearch(); return; }
    const eye = camera.position, f = P.forward();
    const to = S.pos.clone().sub(eye);
    if (to.length() > 4.4) { GM.cancelSearch('離れたため探索を中断'); return; }
    if (to.normalize().dot(f) < 0.72) { GM.cancelSearch('目を離したため探索を中断'); return; } // ~44° off the target resets
    S.t += dt;
    const k = Math.min(1, S.t / S.dur);
    S.pryT -= dt;
    if (S.pryT <= 0) { S.pryT = 0.3 - 0.18 * k; G.sfx.chestPry ? G.sfx.chestPry(k, S.pos, true) : G.sfx.mech('click'); } // (worked by hand)
    G.ui.holdRing(k, 'pry', { center: S.icon, label: S.label, cls: 'search' });
    if (k >= 1) { GM.search = null; G.ui.holdRing(1, 'done'); S.onDone(); }
  }
  GM.describeOffer = (o) => describeOffer(o);
  function describeOffer(o) {
    const ob = o.obj;
    let stats = '', note = '', cat = '', action = '購入';
    if (o.kind === 'armor') {
      const d = ob, S = G.ARMOR_SLOT_BY_ID[d.slot], cur = P.equip[d.slot] && G.ARMOR_BY_ID[P.equip[d.slot].id];
      cat = `🛡️ 防具（${S.name}・${G.ARMOR_MAT_BY_ID[d.mat].name}） · ${G.RARITY[d.rarity].name}`;
      stats = (o.rec ? '<div class="ip-rec">★ おすすめ</div>' : '') + `<div>🛡️ 防御力 <b>${d.def}</b>${cur ? ` (${cur.def})` : ''}　⚖️ 重さ <b>${d.weight || 'なし'}</b></div>` + (o.inst && o.inst.main ? `<div style="color:#ffd890;font-weight:900;font-size:1.12em">◆ ${G.mainText(o.inst)}</div>` : '') + (o.inst ? o.inst.ench.map((e) => `<div style="color:#c9a0ff">✦ ${G.enchantText(e)}</div>`).join('') : '');
      note = cur ? `装備中：${cur.name} · 購入品はインベントリへ` : '購入品はインベントリへ';
      return { cat, stats, note, action };
    }
    if (o.kind === 'weapon') {
      cat = `🔫 ${ob.cat} · ${G.RARITY[ob.rarity].name}`;
      const cur = P.weapon ? G.weapons.gunView(P.weapon) : { shot: 0, rpm: 0, dps: 0, mag: 0, reload: 0, spread: 0 }; // no gun in hand: everything is a gain
      const cmp = (label, a, b, fmt, better) => { const up = better === 'low' ? a < b : a > b; const cls = Math.abs(a - b) < 1e-6 ? '' : up ? 'up' : 'down'; return `<div>${label} <b class="${cls}">${fmt(a)}</b> <span style="opacity:.6">(${fmt(b)})</span></div>`; };
      // the gun on the shelf as you would hold it: your own stats on it, the same as the one in your hand (not its bare numbers)
      // (the numbers come from weapons.js gunView, the same as the inventory and status screens)
      const sh = G.weapons.gunView({ id: ob.id, def: ob, atts: {}, ver: 0 });
      stats = cmp('💥ダメージ', sh.shot, cur.shot, (v) => Math.round(v)) + cmp('🔁連射', sh.rpm, cur.rpm, (v) => Math.round(v)) + cmp('📊DPS', sh.dps, cur.dps, (v) => Math.round(v)) + (G.heatGun(ob) ? `<div>🔥過熱まで <b>${G.weapons.heatText().fill}</b> · 過熱で停止 <b>${G.weapons.heatText().lock}</b></div>` : G.heatGun(P.weapon) ? `<div>📦装弾数 <b>${sh.mag}</b></div><div>♻️リロード <b>${sh.reload.toFixed(1)}s</b></div>` : cmp('📦装弾数', sh.mag, cur.mag, (v) => v) + cmp('♻️リロード', sh.reload, cur.reload, (v) => v.toFixed(1) + 's', 'low')) + cmp('🎯拡散', sh.spread, cur.spread, (v) => v.toFixed(1) + '°', 'low');
      note += G.armSays(ob).map((t) => t + '　').join('');
      if (P.weapons.length >= P.stats.weaponSlots) note += '⚠ 武器枠が満杯：購入時に交換する武器を選択・旧武器は下取り';
    } else if (o.kind === 'melee') {
      cat = `🗡️ 近接武器（${ob.cat}） · ${G.RARITY[ob.rarity].name}`;
      // both as you would swing them: your own stats on them
      // (the numbers come from weapons.js meleeView, the same as the inventory and status screens)
      const curD = P.melee.def, cur = G.weapons.meleeView(P.melee), sm = G.weapons.meleeView({ id: ob.id, def: ob, atts: {} });
      const cmp = (label, a, b, fmt, better) => { const up = better === 'low' ? a < b : a > b; const cls = Math.abs(a - b) < 1e-6 ? '' : up ? 'up' : 'down'; return `<div>${label} <b class="${cls}">${fmt(a)}</b> <span style="opacity:.6">(${fmt(b)})</span></div>`; };
      stats = cmp('💥ダメージ', sm.dmg, cur.dmg, (v) => Math.round(v)) + cmp('⚡攻撃間隔', sm.swing, cur.swing, (v) => v.toFixed(2) + 's', 'low') + cmp('📊DPS', sm.dps, cur.dps, (v) => Math.round(v)) + cmp('📏リーチ', sm.range, cur.range, (v) => +v.toFixed(1) + 'm') + cmp('🔨重撃', sm.heavyDmg, cur.heavyDmg, (v) => Math.round(v)) + cmp('👟移動', sm.moveMul, cur.moveMul, (v) => '×' + v.toFixed(2));
      note += G.armSays(ob).map((t) => t + '　').join('');
      { const tv = G.Pawn.tradeValue(P.melee, true); if (tv > 0) note += `♻️ 今の${P.melee.def.name}は下取り +${U.fmt(tv)}🪙　`; }
      note += `⚠ 現在の ${curD.icon}${curD.name} と交換`;
    } else if (o.kind === 'forge') {
      { const n = GM.forgeTargets().length; cat = '✦ エンチャントのリロール（1回）'; note = n ? `購入時に防具と枠を選択（防具 ${n}点）` : '防具がない'; }
    } else if (o.kind === 'tome') {
      cat = '📘 スキル強化'; note = '購入時に強化するスキルを選択・価格はスキルの Lv で変わる：' + P.skills.filter((s) => s).map((s) => `${s.def.icon}Lv${(s.lv || 0) + 1}`).join(' ');
    } else if (o.kind === 'relic') {
      cat = '🏺 遺物（常時効果・最大3つ）'; note = `所持遺物 ${GM.relicCount()}/3` + (GM.relicCount() >= 3 ? '　⚠ 購入時に手持ちの遺物と入れ替え' : '');
    } else if (o.kind === 'revive') {
      cat = '🪔 魂の灯火 · レジェンダリー'; note = `灯火 ${P.revives} → ${P.revives + 1}`;
    } else if (o.kind === 'attachment') {
      cat = `${G.ATT_SLOTS[ob.slot].icon} アタッチメント（${G.ATT_SLOTS[ob.slot].name}）`;
      // (the same weapons as the purchase asks among, doInteract: a 属性コア fits the melee weapon too; one it is on already keeps its own)
      const ok = P.weapons.concat(ob.slot === 'core' && P.melee ? [P.melee] : []).filter((pw) => G.attOk(ob, pw)), on = ok.length === 1 && ok[0].atts[ob.slot];
      if (!ok.length) note = '⚠ 今の武器には装着できない · インベントリへ';
      else if (on && G.attBase(on) === ob.id) note = `装着中：${ok[0].def.icon} ${ok[0].def.name} · 購入品はインベントリへ`;
      else if (ok.length === 1) { note = `装着先：${ok[0].def.icon} ${ok[0].def.name}`; if (on) note += ` — ${G.ATT_BY_ID[on].name} と交換・外したアタッチメントはインベントリへ`; }
      else note = '購入時に装着する武器を選択';
    } else if (o.kind === 'item') {
      cat = `${G.ITEM_CAT[ob.cat].icon} ${G.ITEM_CAT[ob.cat].name}`;
      if (!P.canAddItem(ob.id)) note = '⚠ インベントリに空きがない';
      const have = ob.cat === 'grenade' ? P.grenades[ob.id] || 0 : P.itemCount(ob.id);
      if (ob.slot === 'c') cat += `　[${G.K('item1')}キー: 消耗品]`; else if (ob.slot === 'heal') cat += `　[${G.K('flask')}キー: 回復]`; else if (ob.passive) cat += '　[常時発動]'; else if (ob.kit) cat += `　[${G.Inv.kitHint(ob)}]`;
      if (have) note += ` 所持 ×${have}`;
    } else if (o.kind === 'ult') {
      cat = `🌟 アルティメット [${G.input.skillKey(0)}] · クールタイム ${ob.cd}秒`;
      const cur = P.skills[0]; note = cur && cur.id === ob.id ? '習得済み' : cur ? `⚠ 現在の ${cur.def.icon} ${cur.def.name} と入れ替え` : `${G.input.skillKey(0)}に装備`;
    } else if (o.kind === 'skill') {
      cat = `🔮 スキル [${G.input.skillKeys().join('/')}] · ${ob.own ? `消費 ${G.ownCost(ob)}` : `クールタイム ${Math.round(ob.cd * G.abilities.SKILL_CD_MUL)}秒`}`;
      const free = P.freeSkill();
      if (P.skills.some((s) => s && s.id === ob.id)) note = '習得済み';
      else if (!free) note = '⚠ スキル枠が満杯：購入時に交換する枠を選択';
      else note = `空き枠 ${G.input.skillKey(free)} に装備`;
    } else {
      const n = P.buffs.get(ob.id) || 0;
      cat = `🌟 加護 · ${ob.cat === 'trade' || ob.cat === 'curse' ? `<b class="cat-warn">${G.BUFF_CAT[ob.cat].name}</b>` : G.BUFF_CAT[ob.cat].name}${ob.skill ? ` · ${G.SKILL_BY_ID[ob.skill].icon} ${G.SKILL_BY_ID[ob.skill].ult ? 'アルティメット' : 'スキル'}「${G.SKILL_BY_ID[ob.skill].name}」専用` : ob.cat === 'pile' ? ' · 🔨 パイルドライバー専用' : ''}`;
      if (n) note = `所持 ${n} → ${n + 1}`;
    }
    if (o.free) note = '🎁 常連客特典：無料！ ' + note;
    return { stats, note, cat, action };
  }
  GM.rerollCost = () => GM.price(250 * Math.pow(1.6, GM.shop.rerolls));
  // the merchant hall's fountain: one draught a visit (GM.shop.fountUsed, kept in a run's save: midsave.js), this share of the max HP,
  // for coins. It used to heal in full, as often as it was paid, and sold max HP besides: taken out with the rest of the healing that
  // is bought (2026-12-05), and let back this far the same day
  GM.FOUNTAIN = { frac: 0.3, base: 120, perArea: 8 }; // (2026-12-11: the base 80 -> 120 - early on a draught cost what a grenade does)
  GM.fountainCost = () => GM.price(GM.FOUNTAIN.base + GM.area * GM.FOUNTAIN.perArea);
  GM.fountainHeal = () => P.stats.maxHp * GM.FOUNTAIN.frac * Math.max(0, 1 + (P.stats.healMul || 0)); // (what the draught comes to, as combat.js heal counts it)
  // a line more under a shelf's card or the reroll altar's, when something wants one said there (kind: 'offer' / 'reroll'; returns html or nothing)
  GM.shopNote = null;
  const withShopNote = (note, kind) => { const x = GM.shopNote ? GM.shopNote(kind) : ''; return x ? (note ? note + '<br>' : '') + x : note; };
  function deny(msg) { G.sfx.ui('error'); G.ui.shakeInteract(); if (msg) G.ui.toastSmall(msg); }
  // a purchase at a stand can be held back by a hook (returns true: held; it is made later with GM.buyOffer, or not at all)
  GM.offerGate = null;
  GM.buyOffer = (o) => doInteract({ type: 'offer', o, gated: true });
  function doInteract(t) {
    const run = GM.run;
    if (t.type === 'rift') return G.Rift.enter();
    if (t.type === 'chest') { if (t.it.trap) { t.it.opened = true; G.ui.showInteract(null); return G.Areas.springTrap(t.it); } return openChest(t.it); }
    if (t.type === 'npc') return G.Areas.runEvent(t.it);
    if (t.type === 'shrine') return G.Areas.useShrine(t.it);
    if (t.type === 'anvil') return G.Areas.useForge(t.it);
    if (t.type === 'cauldron') return G.Areas.useAlchemy(t.it);
    if (t.type === 'workshop') return GM.useWorkshop(t.k);
    if (t.type === 'fountain') {
      const c = GM.fountainCost();
      if (GM.shop.fountUsed) return deny('⛲ 泉はもう涸れている');
      if (P.hp >= P.stats.maxHp) return deny('❤️ HPは最大');
      if (run.coins < c) return deny('🪙 コインが足りない');
      run.coins -= c; GM.shop.fountUsed = true; G.combat.heal(P.stats.maxHp * GM.FOUNTAIN.frac); G.sfx.heal(); G.sfx.ui('buy'); G.ui._ikey = null; return;
    }
    if (t.type === 'sell') { G.Pawn._top = {}; return G.Pawn.open(); } // (a new visit to the counter: every tab at the top of its list)
    if (t.type === 'reroll') {
      const c = GM.rerollCost(); if (run.coins < c) return deny('🪙 コインが足りない');
      // asks first: it throws away everything still on the shelves
      return modal('🔄 品揃えを入れ替えますか？', `入れ替えるたびに価格が上がります。`, [
        { icon: '🔄', label: `入れ替える（${U.fmt(c)}🪙）`, onPick: () => { const c2 = GM.rerollCost(); if (run.coins < c2) return deny('🪙 コインが足りない'); run.coins -= c2; GM.shop.rerolls++; GM.fillShop(); G.sfx.ui('rare'); G.sfx.magic(P.pos); G.ui.showInteract(null); } },
        { icon: '↩', label: 'キャンセル', onPick: () => {} },
      ]);
    }
    if (t.type === 'offer') {
      if (GM.offerGate && !t.gated && GM.offerGate(t.o)) return;
      GM._buying = true; setTimeout(() => { GM._buying = false; }, 0);
      const o = t.o, ob = o.obj;
      if (!o.free) { if (o.kind === 'forge') o.price = GM.forgeRange()[0]; if (o.kind === 'tome') o.price = GM.tomeRange()[0]; } // (a free one stays free)
      if (run.coins < o.price) return deny('🪙 コインが足りない');
      const rack = !!(o.slot && o.slot.rack && (o.kind === 'weapon' || o.kind === 'melee') && G.Arsenal && G.Arsenal.rackTake);
      const done = () => { run.coins -= o.price; o.sold = true; if (GM.shop && GM.shop.keeper) GM.shop.keeper.act('deal'); GM.quietUntil = performance.now() + 1200; G.sfx.ui('buy'); if (rack) { for (const c of o.mesh.children) if (c !== o.disp) c.visible = false; } else { G.fx.sparks(o.pos, null, 20, 0xffd070, 4); G.fx.ring(o.pos.clone().setY(o.slot.y), 0.8, 0xffd070, 0.5); o.mesh.visible = false; } G.ui.showInteract(null); G.ui.toast(`${ob.icon} ${ob.name} を購入`, 'good'); if (o.kind !== 'item' && o.kind !== 'forge' && o.kind !== 'tome') G.ui.itemCard(ob, o.kind === 'skill' ? '[スキル]' : o.kind === 'ult' ? `[${G.input.skillKey(0)} アルティメット]` : o.kind === 'weapon' ? '[武器]' : o.kind === 'melee' ? `[近接：${G.K('w3')}]` : o.kind === 'revive' ? '[魂の灯火]' : o.kind === 'attachment' ? '[装着]' : '[加護]'); G.ui.refreshWeapon(); G.ui.refreshItems(); if (o.kind !== 'revive' && o.kind !== 'forge' && o.kind !== 'tome') G.save.mark(o.kind === 'buff' ? 'buffs' : 'items', ob.id); };
      if ((o.kind === 'skill' || o.kind === 'ult') && P.skills.some((s) => s && s.id === ob.id)) return deny(`${ob.icon} ${ob.name} は習得済み`);
      if ((o.kind === 'buff' || o.kind === 'relic') && (P.buffs.get(ob.id) || 0) >= ob.max) return deny(`${ob.icon} ${ob.name} はこれ以上入手できない`);
      if (o.kind === 'buff') { P.addBuff(ob.id); return done(); }
      if (o.kind === 'armor') { G.Inv.give(P, 'armor', ob.id, 1, { ench: (o.inst && o.inst.ench) || [], main: o.inst && o.inst.main }); return done(); }
      if (o.kind === 'revive') { P.revives++; G.sfx.ui('rare'); return done(); }
      if (o.kind === 'relic') { if (GM.relicCount() >= 3) return GM.relicSwap(ob, { onDone: done, cancelLabel: 'キャンセル' }); P.addBuff(ob.id); return done(); }
      if (o.kind === 'forge') return G.Forge.standReroll(o, done);
      if (o.kind === 'tome') {
        const list = GM.wsTomeTargets();
        if (!list.length) return deny('全て最大レベル');
        return modal('📘 どのスキルを強化する？', 'レベル+1（スキル・アルティメット：効果量UP・クールタイム-2%／パイルドライバー：威力+60%）', list.map((x) => {
          const d = x.pile ? { icon: '🔨', name: 'パイルドライバー', key: G.input.keyName('crouch') } : { icon: x.s.def.icon, name: x.s.def.name, key: G.input.skillKey(x.i) };
          const cost = o.free ? 0 : x.cost;
          return { icon: d.icon, label: `[${d.key}]${!x.pile && x.s.def.ult ? ' アルティメット' : ''} ${d.name} Lv${x.lv + 1} → Lv${x.lv + 2}（${o.free ? '無料' : U.fmt(cost) + '🪙'}）`, disabled: run.coins < cost, onPick: () => {
            if (run.coins < cost) return deny('🪙 コインが足りない');
            o.price = cost;
            if (x.pile) { P.pileTome = (P.pileTome || 0) + 1; G.sfx.ui('rare'); done(); }
            else { x.s.lv = x.lv + 1; x.s.maxCd = G.abilities.cdOf(x.s); done(); G.sfx.magic(P.pos, 'holy'); }
          } };
        }), { pick: true, raise: o.free ? list.map((x) => Object.assign({}, x, { cost: 0 })) : list });
      }
      // (off the rack: the right hand reaches for it and takes it; the weapon comes into your hands when the move is done - arsenal.js)
      const fin = (eq) => { if (rack) G.Arsenal.rackTake(o.kind, ob, o.mesh, eq); else eq(); };
      if (o.kind === 'melee') { const oldCore = P.melee && P.melee.atts && P.melee.atts.core; if (oldCore) { delete P.melee.atts.core; P.melee.ver++; GM.attOffNote(oldCore, 400); } G.Pawn.tradeIn(P.melee, true); P.melee = G.weapons.makeMelee(ob.id); done(); fin(() => { if (P.meleeMode) G.weapons.melee.equip(false); else G.weapons.setMelee(); }); return; }
      if (o.kind === 'item') { if (!P.canAddItem(ob.id)) return deny('インベントリに空きがない'); P.addItem(ob.id, 1); return done(); }
      if (o.kind === 'weapon') {
        const mkW = () => { const nw = G.weapons.make(ob.id); nw.ver++; nw.mag = G.weapons.stats(nw).mag; return nw; };
        if (P.weapons.length < P.stats.weaponSlots) { const nw = mkW(); P.weapons.push(nw); done(); fin(() => GM._toHand(nw)); return; }
        return modal('交換する武器を選択', G.NuShop ? `${ob.icon} <b>${ob.name}</b>　手放す武器は買値の${G.Pawn.armPct()}%で下取り` : `${ob.icon} <b>${ob.name}</b> 　手放す武器は<b>下取り</b>されます（買値の${G.Pawn.armPct()}%）。`, G.weapons.gunsInOrder().map((pw) => [pw, P.weapons.indexOf(pw)]).map(([pw, i]) => ({ icon: pw.def.icon, arm: pw, label: `${G.weapons.keyLabel(pw)}${pw.def.name}　→ 下取り +${U.fmt(G.Pawn.tradeValue(pw))}🪙`, sub: G.RARITY[pw.def.rarity].name + (Object.keys(pw.atts).length ? ' · アタッチメント' + Object.keys(pw.atts).length + '個はインベントリへ' : ''), brief: G.RARITY[pw.def.rarity].name + (Object.keys(pw.atts).length ? '　アタッチメント' + Object.keys(pw.atts).length + '個' : ''), terms: Object.keys(pw.atts).length ? 'アタッチメントは外してインベントリへ' : '', onPick: () => { G.Pawn.tradeIn(pw); GM.stashAtts(pw); P.weapons[i] = mkW(); P.wIdx = i; done(); fin(() => G.weapons.equip(false)); } })), { pick: true });
      }
      if (o.kind === 'ult') {
        const give = () => { P.skills[0] = G.abilities.makeSlot(ob.id); P.skills[0].cd = 20; G.ui.buildAbilityRow && G.ui.buildAbilityRow(); done(); };
        const cur = P.skills[0]; if (!cur) return give();
        // (there is one ultimate slot: what you have goes for good - asked first, not swapped on one press; turned down, nothing is bought)
        const price = o.free ? '無料' : U.fmt(o.price) + '🪙';
        return GM.skillSwap(ob.id, { keepLabel: 'キャンセル', keepSub: `${cur.def.icon} ${cur.def.name} のまま`, why: `${ob.icon} <b>${ob.name}</b>（${price}）を使うには今の ${cur.def.icon} <b>${cur.def.name}</b> を手放します。手放したアルティメットは戻りません${cur.lv ? '。強化したレベルも失われます' : ''}。`,
          onPick: () => { P.skills[0].cd = 20; done(); } });
      }
      if (o.kind === 'skill') {
        const free = P.freeSkill();
        if (free) { P.skills[free] = G.abilities.makeSlot(ob.id); return done(); }
        return GM.skillSwap(ob.id, { trade: true, keepLabel: 'キャンセル', keepSub: '', why: `${ob.icon} <b>${ob.name}</b>（${o.free ? '無料' : U.fmt(o.price) + '🪙'}）を覚えるにはスキルを1つ手放します。手放したスキルは換金されます。`, onPick: () => done() });
      }
      if (o.kind === 'attachment') {
        const ok = G.weapons.gunsInOrder().concat(ob.slot === 'core' && P.melee ? [P.melee] : []).map((pw) => [pw, P.weapons.indexOf(pw)]).filter(([pw]) => G.attOk(ob, pw)); // (a 属性コア fits the melee weapon too)
        if (!ok.length) { P.attStash.push(ob.id); done(); G.ui.toastSmall('🔩 インベントリへ入れた'); return; }
        const apply = (pw) => { const prev = pw.atts[ob.slot]; if (prev && G.attBase(prev) === ob.id) { GM.attOff(ob.id); done(); setTimeout(() => G.ui.toastSmall('🔩 インベントリへ入れた'), 400); return; } pw.atts[ob.slot] = ob.id; if (prev) GM.attOffNote(prev, 400); pw.ver++; G.weapons.dirty = true; if (pw === P.weapon) G.weapons.equip(true); if (pw === P.melee) G.weapons.melee.rebuild(); G.Inv.noteAll(P); done(); };
        if (ok.length === 1) return apply(ok[0][0]);
        return modal('装着する武器を選択', `${ob.icon} <b>${ob.name}</b>（${G.ATT_SLOTS[ob.slot].name}）`, ok.map(([pw]) => ({ icon: pw.def.icon, arm: pw, label: G.weapons.keyLabel(pw) + pw.def.name, sub: pw.atts[ob.slot] ? '交換：' + G.ATT_BY_ID[pw.atts[ob.slot]].name + '・外したアタッチメントはインベントリへ' : '空き枠', brief: pw.atts[ob.slot] ? G.ATT_BY_ID[pw.atts[ob.slot]].name + 'と入れ替え' : '空き枠', terms: pw.atts[ob.slot] ? '外したアタッチメントはインベントリへ' : '', onPick: () => apply(pw) })));
      }
    }
  }
  GM.modal = (t, d, o, opt) => modal(t, d, o, opt);
  function modal(title, desc, options, opt) {
    GM.state = 'modal';
    I.exitLock();
    // (which skill is to be raised: a PC has a screen for it, nuishop.js)
    if (opt && opt.raise && G.NuShop) return G.NuShop.raise(opt.raise, (k) => { options[k].onPick(); if (opt.again) opt.again(); else GM.resume(); }, { title: opt.head, sub: opt.again ? '' : '1回のみ', leave: opt.leave });
    const wrap = options.map((o) => Object.assign({}, o, { onPick: () => { o.onPick(); if (GM._keepModal) { GM._keepModal = false; return; } GM.resume(); } }));
    G.ui.choice(title, desc, wrap, () => GM.resume(), Object.assign({ play: true }, opt));
  }
  function openChest(it) {
    it.opened = true;
    const tier = it.tier;
    G.sfx.mech('boltBack'); G.sfx.stoneGrind(it.pos, 0.4);
    const n = GM.area;
    // (what opening it brings besides its things: with them, once it is known whose they are - GM.spillChest)
    it.pay = GM.chestPay(tier, n, it.pos);
    GM.fillChest(it);
    it.openAnim = 0;
    G.ui.showInteract(null);
    GM.spillChest(it);
  }
  // the coins (as its opener's luck with chests stands now) and drops of healing a chest of this tier, met in area n, gives at `at`: the giving
  GM.chestPay = function (tier, n, at) {
    const coins = Math.round(G.Run.income((40 + n * 9) * (G.Chest.COIN[tier] || 3) * (1 + P.stats.chestBonus)));
    return () => {
      G.combat.coins(coins, at.clone().add(V(0, 0.6, 0)));
      G.fx.sparks(at.clone().add(V(0, 0.6, 0)), V(0, 1, 0), 30, tier >= 3 ? 0xff78e8 : 0xffd070, 6);
      G.fx.flash(at, tier >= 3 ? 0xff78e8 : 0xffd070, 40, 0.4, 8);
      G.sfx.coins(8);
      G.buffs.emit('onChest', {});
      GM.healDrops(tier, at.clone().add(V(0, 0.7, 0)));
    };
  };
  // Drops of healing out of an opened chest: by its tier, the chance of any and how many (each GM.HEAL_DROP_K of your max HP, combat.js
  // 'orb'). One with your health full is left lying.
  GM.HEAL_DROP = [[0.25, 1], [0.35, 1], [0.5, 1], [1, 2]];
  GM.HEAL_DROP_K = 0.06;
  GM.healDropCount = (tier, rnd) => { const d = GM.HEAL_DROP[tier] || GM.HEAL_DROP[0]; return (rnd || Math.random)() < d[0] ? d[1] : 0; };
  GM.healDrops = function (tier, pos) {
    const out = [];
    for (let i = GM.healDropCount(tier); i > 0; i--) { const p = G.combat.spawnPickup('orb', pos.clone().add(V(U.rand(-0.3, 0.3), 0, U.rand(-0.3, 0.3))), GM.HEAL_DROP_K); if (p) out.push(p); }
    return out;
  };
  // what a chest holds is fixed by the run seed, the area and the chest's place: restarting the area (a soul lantern) opens the same contents
  GM.fillChest = function (it) { it.cont = G.Chest.fill(it); };
  // What is in a chest is shown beside the bag (invui.js): the same key again takes all of it (chest.js), what is left stays in it.
  // A shared game: coop/sync.js (the host says who opened it first; the others may take what that one leaves).
  GM.spillChest = function (it) {
    if (it.pay) { const w = G.world, f = it.pay; it.pay = null; setTimeout(() => { if (G.world === w) f(); }, 120); }
    if (it.cont && it.cont.items.length && GM.state === 'playing') G.InvUI.open(it.cont, it);
  };

  // ---------------- transitions ----------------
  function checkTriggers() {
    const w = G.world;
    if (GM.transitioning || !w.exits || GM.state !== 'playing') return;
    for (const t of w.triggers) {
      if (t.kind === 'exit' && t.exit && t.exit.open && P.pos.x > t.x0 && P.pos.x < t.x1 && P.pos.z > t.z0 && P.pos.z < t.z1) {
        if (GM.boonGate()) return;
        if (G.Tome && G.Tome.gate(t)) return; // (your 秘伝の書 still lies here: held at the gate and told where it is, tome.js)
        GM.transitioning = true;
        try { if (G.Haul) G.Haul.settle(); } catch (e) { G.fault('戦利品', e); } // (what is still on its way to you comes in now: haul.js. A fault of it does not keep you at the gate)
        G.sfx.whoosh(0.8, 0.8); G.sfx.rumble(1, 0.6);
        document.getElementById('fade').classList.add('on');
        const next = t.exit.type || 'combat';
        setTimeout(() => {
          // (fallen in that moment - poison, a shot still in the air: it is a fall like any other, and the gate is not gone through)
          if (GM.state === 'dead') { GM.transitioning = false; document.getElementById('fade').classList.remove('on'); return; }
          // (the run put aside or given up from the pause menu in that moment: the gate is not gone through from where you are now)
          if (G.world !== w || !GM.run || GM.run._quit) { (GM._warmP || Promise.resolve()).then(() => { GM.transitioning = false; document.getElementById('fade').classList.remove('on'); }); return; }
          // (paused in it: still paused beyond the gate)
          const held = GM.state === 'paused';
          GM.enterArea(GM.area + 1, next);
          if (held) GM.state = 'paused';
          // stay dark until the new area's shaders are ready (enterArea started that job)
          (GM._warmP || Promise.resolve()).then(() => { GM.transitioning = false; document.getElementById('fade').classList.remove('on'); });
        }, 650);
        return;
      }
    }
  }

  // ---------------- pause / lock ----------------
  function onLock(locked) {
    // the pointer let out by a held Alt (freeptr.js): the game goes on, unpaused
    if (!locked && I.free) return;
    // (the lock let go for a screen that is shut again already: it is asked for anew - input.js I.leaving)
    if (!locked && I.relocks()) return;
    if (locked) {
      if (GM.state === 'paused' || GM.state === 'resuming' || GM.state === 'buff' || GM.state === 'modal') { GM.state = 'playing'; G.ui.clearScreen(); G.sfx.resume(); }
    } else if ((GM.state === 'playing' || GM.state === 'resuming') && performance.now() - (GM.escCloseT || -1e9) < 900) {
      // Esc closed a screen and the browser dropped the lock again together with fullscreen: take the lock back instead of showing the pause menu
      GM.escCloseT = 0; setTimeout(() => { if ((GM.state === 'playing' || GM.state === 'resuming') && !I.locked) I.requestLock(); }, 120);
    } else if (GM.state === 'playing') pause();
  }
  GM.debug = /debug/.test(location.search);
  // test hook: advance the simulation deterministically without rAF
  GM.step = function (dt, n) { for (let i = 0; i < (n || 1); i++) { update(dt); I.endFrame(); } render(); };
  function pause() {
    if (GM.state !== 'playing' || GM.debug) return;
    GM.state = 'paused';
    I.exitLock();
    G.ui.statusOverlay(false);
    G.ui.pause();
  }
  let resumeN = 0;
  GM.resume = function () {
    GM._swapOpen = false; // (its screen goes with this, whoever asks for it)
    // (fallen in the third of a second between a boon's being taken and here, the pointer caught again and the foes awake: the fall goes on.
    // Put back to play, its prompt never came up, and you lay there for good)
    if (GM.state === 'dead' && P.dead) return;
    G.GrenHold.ease(); G.abilities.flareEase(); // (one drawn back when the game was stopped is not thrown by the button's being forgotten)
    const out = I.leaving(); // (still on its way out: held only in name)
    if (I.locked && !out) { GM.state = 'playing'; G.ui.clearScreen(); I.softClear(); return; }
    GM.state = 'resuming';
    G.ui.clearScreen();
    I.softClear();
    I.requestLock();
    // fall back to an explicit click prompt if the browser refuses the lock
    // (of the last time asked alone: the bag shut, opened and shut again quickly has the wait of the first still running)
    const my = (resumeN += 1);
    setTimeout(() => { if (my === resumeN && GM.state === 'resuming' && (!I.locked || I.leaving())) G.ui.clickToResume(); }, out ? 800 : 400);
  };
  // giving the run up (the pause menu): its end written as a fall's is - the saved place gone, the record, its 功績 paid (meta.js) - then the
  // result screen, the world standing still behind it as behind the clear's (ui.js UI.retreat; its buttons go back to the hall or again)
  GM.abandon = function () {
    const run = GM.run; if (!run || run._quit) return;
    run._quit = 1;
    GM.clearRun(); const rec = recordRun(); if (G.Meta) G.Meta.award({ end: 'quit', shown: 1 });
    GM.state = 'modal'; I.exitLock(); G.ui.statusOverlay(false); if (G.InvUI && G.InvUI.isOpen()) G.InvUI.close();
    G.ui.showHud(false); G.ui.bossBar(null); GM.clearScreenFx();
    G.ui.retreat({ newRecord: rec });
  };
  // leave for the hall and keep the run: the slot keeps it, and the mid-area snapshot (taken right now) lets 続きから pick up where you stood
  GM.canSuspend = () => !!(GM.run && GM.slot && !GM.run.dev && !(G.Dev && G.Dev.on()) && GM.loadRun());
  GM.suspend = function () {
    if (!GM.canSuspend()) return;
    G.MidSave.tick();
    GM.leaveRun();
  };
  GM.playerDied = function () {
    if (G.Haul) G.Haul.settle(); // (what was on its way to you is put away as you fall: haul.js)
    if (G.SkillCast) G.SkillCast.putAway(); if (G.WallAim) G.WallAim.putAway(); G.abilities.flareAway(); // (a skill in hand, and what it showed on the floor; a flare burning in it)
    // (a wheel held open as you fall, the items' or the rites': it would stay up under the lantern's prompt)
    { const A = G.abilities; if (A.press) { if (A.press.wheel) G.ui.itemWheelClose(); A.press = null; } if (G.Priest) G.Priest.letGo(); if (G.Engineer) G.Engineer.letGo(); }
    GM.state = 'dead';
    // (felled with the bag open by something off the world's own beat - a body going off: it would stay up under the lantern's prompt)
    if (G.InvUI && G.InvUI.isOpen()) G.InvUI.close();
    G.sfx.death();
    let rec = null, settled = false;
    const settle = () => { if (settled) return; settled = true; GM.clearRun(); rec = recordRun(); if (G.Meta) G.Meta.award({ end: 'death' }); };
    const final = () => { settle(); I.exitLock(); G.ui.showHud(false); G.ui.bossBar(null); G.ui.death({ cause: GM.lastCause, newRecord: rec }); };
    const left = GM.revivesLeft();
    // the fall is written down at once: a page closed (or reloaded) before the prompt or the death screen does not undo it
    if (left > 0) GM.saveFallen(left - 1); else settle();
    setTimeout(() => {
      if (GM.state !== 'dead') return;
      GM.deathFrozen = true; // the prompt / death screen: the world behind it stands completely still
      if (left > 0) { I.exitLock(); G.ui.revivePrompt(left, GM.lastCause, () => GM.revive(), final); }
      else final();
    }, 1600);
  };
  // the lanterns a fall can spend: those held as the area was entered (one bought or won in it goes back with the area's coins and all)
  GM.revivesLeft = function () {
    const d = GM.loadRun();
    if (!d || d.area !== GM.area) return P.revives;
    if (d.fallen) return d.revives + 1; // (already written for this fall)
    return Math.min(P.revives, d.revives ?? P.revives);
  };
  // fallen with a lantern to spend: the checkpoint becomes the restart it leads to (the area's entrance, one lantern fewer), so a page
  // closed on the prompt is taken up there (continueRun), never from the moment before the fall
  GM.saveFallen = function (left) {
    if (!GM.slot || (GM.run && GM.run.dev) || (G.Dev && G.Dev.on())) return;
    try {
      const d = GM.loadRun(); if (!d || d.area !== GM.area || d.fallen) return;
      delete d.mid;
      d.revives = left; d.fallen = 1;
      if (d.clk && d.clk[0] === GM.clock) { d.clk[1] = GM.time; d.lg = P.lastGuardT; } // (the boons' waits ran on to here, as a restart without closing the page has them)
      d.run = Object.assign({}, d.run, { playT: GM.run.playT || 0, selfT: GM.run.selfT || 0, dmgDealt: GM.run.dmgDealt || 0, log: GM.run.log, lanterns: (GM.run.lanterns || 0) + 1 });
      localStorage.setItem(GM.runKey(), JSON.stringify(d));
    } catch (e) { /* storage unavailable */ }
  };
  // A soul lantern restarts the area from the beginning: you, your gear, buffs, coins and the foes are exactly as they were when you walked in
  // (the checkpoint written on entry), cooldowns are fresh and HP is full. The lantern itself is spent.
  GM.revive = function () {
    const d = GM.loadRun();
    GM.deathFrozen = false;
    const left = d && d.area === GM.area ? (d.fallen ? d.revives : Math.min(P.revives, d.revives ?? P.revives) - 1) : P.revives - 1;
    if (!d || d.area !== GM.area) { // no checkpoint for this area (should not happen): fall back to rising where you fell
      P.revives = left; P.dead = false; P.deathT = 0;
      P.pos.copy(P.lastSafe); P.pos.y += 0.05; P.vel.set(0, 0, 0); G.world.depenetrate(P.pos, P.hw, P.height);
      P.hp = P.stats.maxHp; P.invulnT = 3; P.st = {}; P.grapple.state = 'none'; P.pileState = null;
      G.sfx.heal(); G.ui.showHud(true); GM.resume(); return;
    }
    G.combat.clear(); G.enemies.clear(); G.bosses.clear(); G.fx.clear();
    G.ui.bossBar(null);
    // everything timed or half-done from the life that ended
    GM.chronoT = 0; GM.slows.length = 0; GM.enemyTimeScale = 1;
    if (G.abilities.clearUltAuras) G.abilities.clearUltAuras();
    if (G.GrenHold) G.GrenHold.putAway(true);
    if (G.ItemAnim && G.ItemAnim.abort) G.ItemAnim.abort();
    for (const k of ['wardT', 'bladesT', 'invisT', 'smokeT', 'healZoneT', 'dragT', 'pullT', 'gravFreeAt', 'pileLandT']) P[k] = 0;
    P.healGauge = null; P.sprintToggle = false; P.sprinting = false; P._spCancel = false;
    { const keepT = GM.run.playT || 0, keepS = GM.run.selfT || 0, keepD = GM.run.dmgDealt || 0, keepG = GM.run.log, keepL = (GM.run.lanterns || 0) + 1; // time and damage dealt are totals of the whole run: a restart of the area does not take them back (nor the lanterns spent: 功績, meta.js)
      GM.run = Object.assign({ coins: 0, coinsTotal: 0, kills: 0, headshots: 0, combo: 0, lastKillT: -10, multi: 0, multiT: -10, dmgTaken: 0, destroyed: 0, startT: 0, areasCleared: 0, shopVisits: 0 }, d.run, { combo: 0, lastKillT: -10, multiT: -10, playT: keepT, selfT: keepS, dmgDealt: keepD, log: keepG, lanterns: keepL }); }
    if (G.Haul) G.Haul.newArea(); // (what the life that ended still had on its way is gone with it: the bag is the checkpoint's)
    GM.applyPlayerSnap(d);
    P.revives = left; G.Classes.fresh();
    P.dead = false; P.deathT = 0; P.st = {}; P.temps = new Map(); G.buffs.emit('onRestore', {});
    for (const sk of P.skills) if (sk) { sk.cd = 0; if (sk.maxCharges) sk.charges = sk.maxCharges; }
    G.weapons.dirty = true;
    GM.area = d.area;
    GM.route = (d.route || []).slice(0, -1);
    GM.rewardPending = d.rp || null; // (a boon carried in through the gate is owed again)
    G.Run.resumeBoss(d);
    GM.enterArea(d.area, d.kind);
    P.hp = P.stats.maxHp; P.invulnT = 3;
    G.sfx.heal();
    GM.toastSeen(`🪔 魂の灯火が燃え尽きた — エリア ${d.area} の入口から再開（残り ${P.revives}灯）`, 'good');
    G.ui.showHud(true);
    GM.resume();
  };
  function recordRun() {
    const R = G.save.data.records; let nr = false;
    G.Inv.noteAll(P);
    if (G.RunClock) G.RunClock.end(GM.won ? 'clear' : P.dead || GM.state === 'dead' ? 'death' : 'quit'); // (the run's time, once: runclock.js)
    if (GM.run && GM.run.dev) return false; // debug runs leave no records
    if (GM.area > R.bestArea) { R.bestArea = GM.area; nr = true; }
    if (GM.area > 0) { const k = P.cls || 'soldier', B = R.byClass || (R.byClass = {}), c = B[k] || (B[k] = { bestArea: 0, clears: {} }); if (c.bestArea < GM.area) c.bestArea = GM.area; } // (the class's own: the area reached, as the whole game's is)
    if (GM.run.kills > R.bestKills) { R.bestKills = GM.run.kills; nr = true; }
    if (GM.run.coinsTotal > R.bestCoins) R.bestCoins = GM.run.coinsTotal;
    G.save.write();
    return nr;
  }
  // (a run that ends some other way than these - a shared game's - is written down the same way)
  GM.recordRun = recordRun;

  // ---------------- world ambience ----------------
  const flameAcc = new WeakMap(); // (by the light itself: a Map kept the last areas' lights, and their worlds with them)
  const FIRE_COL = [0xff4a10, 0xff6a18, 0xff8a28, 0xffb040];
  // (a bed of a deep segment burns in the run's own colour, world.js G.Blue.T: its tongues, their heart and its sparks as its licks)
  const FIRE_K = { tongue: [1.8, 0.55, 0.12], body: [1.0, 0.35, 0.04], spark: [1.7, 0.6, 0.15] };
  function updateFireBeds(w, cp, dt) {
    if (!w.fireRects || !w.fireRects.length) return;
    // budget the flames: the nearest beds burn densest, long beams only burn around the camera
    const jobs = []; let want = 0;
    for (const r of w.fireRects) {
      const dx = Math.max(r.x0 - cp.x, 0, cp.x - r.x1), dz = Math.max(r.z0 - cp.z, 0, cp.z - r.z1), d = Math.hypot(dx, dz, r.y - cp.y);
      if (d > 60) continue;
      const sx0 = Math.max(r.x0, cp.x - 22), sx1 = Math.min(r.x1, cp.x + 22), sz0 = Math.max(r.z0, cp.z - 22), sz1 = Math.min(r.z1, cp.z + 22);
      if (sx1 <= sx0 || sz1 <= sz0) continue;
      const rate = Math.max(10, (sx1 - sx0) * (sz1 - sz0) * 28) * (d < 18 ? 1 : d < 35 ? 0.7 : 0.45);
      jobs.push([r, sx0, sx1, sz0, sz1, rate]); want += rate;
    }
    const k = Math.min(1, 1600 / Math.max(1, want));
    for (const [r, sx0, sx1, sz0, sz1, rate] of jobs) {
      r.acc += rate * k * dt;
      while (r.acc >= 1) {
        r.acc -= 1;
        const x = U.rand(sx0, sx1), z = U.rand(sz0, sz1), s = r.low ? U.rand(1.5, 2.3) : U.rand(2.2, 3.6);
        const cold = (r.blue || G.world.blue) ? G.Blue.T : null, { tongue: tg, body: bd, spark: sk } = cold || FIRE_K;
        G.fx.flameLick(x, r.y + 0.1, z, s, (cold ? cold.fire : FIRE_COL)[(Math.random() * 4) | 0]);
        // long walkways / beams burn low and clean (they run across the view); short perches roar
        if (r.low) { if (Math.random() < 0.3) G.fx.flame.spawn(x, r.y + 0.2, z, U.rand(-0.2, 0.2), U.rand(1.6, 2.8), U.rand(-0.2, 0.2), U.rand(0.35, 0.55), U.rand(0.6, 0.9), 0.1, tg[0], tg[1], tg[2], 1, -1, 1.2); if (Math.random() < 0.3) G.fx.norm.spawn(x, r.y + 0.2, z, 0, U.rand(1.2, 2), 0, 0.4, 0.5, 0.1, bd[0], bd[1], bd[2], 0.85, -0.8, 1); continue; }
        // tall roaring tongues (well above the rim, so they show from the ground), embers and black smoke
        if (Math.random() < 0.75) G.fx.flame.spawn(x, r.y + 0.3, z, U.rand(-0.35, 0.35), U.rand(3.5, 6.5), U.rand(-0.35, 0.35), U.rand(0.45, 0.8), U.rand(0.9, 1.6), 0.15, tg[0], cold ? tg[1] : U.rand(0.45, 0.75), cold ? tg[2] : 0.1, 1, -2, 1.1);
        if (Math.random() < 0.18) G.fx.add.spawn(x, r.y + 0.3, z, U.rand(-1, 1), U.rand(2, 5.5), U.rand(-1, 1), U.rand(0.8, 1.7), 0.05, 0.01, sk[0], sk[1], sk[2], 1, -0.4, 0.4);
        // solid (non-additive) flame bodies so the fire still reads as deep orange-red against a bright sky
        if (Math.random() < 0.5) G.fx.norm.spawn(x, r.y + 0.25, z, U.rand(-0.3, 0.3), U.rand(2.2, 4.2), U.rand(-0.3, 0.3), U.rand(0.35, 0.6), U.rand(0.6, 1.0), 0.12, bd[0], cold ? bd[1] : U.rand(0.25, 0.45), bd[2], 0.85, -1.2, 1);
        // (the smoke off the bed: grey, climbing and spreading thin as it goes - not a black lump in a grey sky. Far off and in a thick fog it
        // takes the fog's colour and is fainter)
        if (Math.random() < 0.16) { const fg = scene.fog, fd = Math.hypot(x - cp.x, z - cp.z), fk = Math.min(0.6, fg.density * 7 + fd / 160), fa = (1 - 0.5 * Math.min(1, fd / 70)) * (1 - 0.4 * Math.min(1, fg.density * 18)), c0 = 0.17, c1 = 0.3; G.fx.norm.spawn(x, r.y + 1.8, z, U.rand(-0.3, 0.3), U.rand(1.0, 1.8), U.rand(-0.3, 0.3), U.rand(3.2, 4.6), 0.7, 3.6, c0 + (fg.color.r - c0) * fk, c0 * 0.95 + (fg.color.g - c0 * 0.95) * fk, c0 * 0.9 + (fg.color.b - c0 * 0.9) * fk, 0.55 * fa, -0.25, 0.35, c1 + (fg.color.r - c1) * Math.min(1, fk + 0.3), c1 + (fg.color.g - c1) * Math.min(1, fk + 0.3), c1 + (fg.color.b - c1) * Math.min(1, fk + 0.3)); }
      }
    }
  }
  function updateWorldFx(dt) {
    if (G.Pawn && G.Pawn.update) G.Pawn.update(dt);
    const w = G.world; if (!w) return;
    const cp = camera.position;
    updateFireBeds(w, cp, dt);
    for (const s of w.lightSources) {
      if (!s.emit || !s.flame) continue;
      const d2 = s.pos.distanceToSquared(cp);
      if (d2 > 45 * 45) continue;
      let a = (flameAcc.get(s) || 0) + dt * Math.max(9, 16 * Math.min(2.5, s.flame)) * (d2 > 25 * 25 ? 0.4 : 1);   // (a small flame too is whole: never fewer than nine tongues a second)
      const fp = s.fp || s.pos;   // (fp: where the flame is, when the light it gives is set apart from it)
      while (a >= 1) { a -= 1; G.fx.flameLick(fp.x, fp.y, fp.z, s.flame, w.mats.biome.flame); }
      flameAcc.set(s, a);
    }
    if (w.hum) { // (rooms lit by tubes, field_backroom.js: their hum, and now and then something far off behind the walls)
      G.sfx.tubes(w.hum);
      GM._yonT = (GM._yonT ?? U.rand(12, 25)) - dt;
      if (GM._yonT <= 0) { GM._yonT = U.rand(22, 55); if (!w.indoor && !GM.bossEngaged) { const a = U.rand(0, 6.283), d = U.rand(24, 38); G.sfx.yonder(V(cp.x + Math.cos(a) * d, cp.y, cp.z + Math.sin(a) * d)); } }
    }
    GM._ambT = (GM._ambT || 0) - dt;
    if (GM._ambT <= 0) {
      GM._ambT = U.rand(0.6, 2.2);
      if (Math.random() < 0.5 && !w.mats.biome.outdoor && !w.indoor && !w.hum && !w.dry) G.sfx.drip(V(cp.x + U.rand(-15, 15), 2, cp.z + U.rand(-15, 15)));
      if (w.mats.biome.outdoor && !w.indoor && Math.random() < 0.5) G.sfx.wind && G.sfx.wind(w.mats.biome.outdoor === 'sky' ? 1 : 0.6);
      let near = null, nd = 1e9; for (const s of w.lightSources) if (s.flame > 0.8) { const d = (s.fp || s.pos).distanceToSquared(cp); if (d < nd) { nd = d; near = s; } }   // (a fire is heard from where it burns, not from where its light is set)
      if (near && nd < 64) G.sfx.crackle(near.fp || near.pos);
      if (w.lavaZones.length && Math.random() < 0.5) { const z = U.pick(w.lavaZones); G.sfx.lava(V((z.x0 + z.x1) / 2, z.y || 0, (z.z0 + z.z1) / 2)); }
    }
    if (skyDome) { skyDome.position.copy(cp); skyTick(); }
    updateFinalField(dt);
    if (GM.stage === 'boss') updateDread(dt);
    else if (GM.mood && Math.random() < dt * 10) { const c = GM.mood.p; G.fx.add.spawn(cp.x + U.rand(-12, 12), cp.y + U.rand(-1.5, 4), cp.z + U.rand(-12, 12), U.rand(-0.2, 0.2), U.rand(0.1, 0.5), U.rand(-0.2, 0.2), 3, 0.05, 0.01, c[0], c[1], c[2], 0.7, 0, 0); }
    const OUT = w.indoor ? null : w.mats.biome.outdoor;
    if (OUT === 'ruins' && Math.random() < dt * 6) G.fx.norm.spawn(cp.x + U.rand(-14, 14), cp.y + U.rand(5, 9), cp.z + U.rand(-14, 14), U.rand(-0.6, 0.6), -U.rand(0.6, 1.1), U.rand(-0.6, 0.6), 9, 0.07, 0.07, 0.75, 0.5, 0.18, 0.9, 0, 0);
    if (OUT === 'sky' && Math.random() < dt * 8) G.fx.norm.spawn(cp.x + U.rand(-14, 14), cp.y + U.rand(-1, 6), cp.z + U.rand(-14, 14), U.rand(0.6, 1.4), U.rand(-0.05, 0.1), U.rand(-0.2, 0.2), 7, 0.05, 0.05, 1, 0.97, 0.85, 0.7, 0, 0);
    for (const a of w.animated) {
      if (a.kind === 'cloud') { a.m.position.x += a.sp * dt; if (a.m.position.x > w.W / 2 + 330) a.m.position.x -= 660; }
      else if (a.kind === 'islet') a.m.position.y = a.y0 + Math.sin(GM.time * 0.3 + a.ph) * 1.5;
      else if (a.kind === 'spin') a.m.rotation[a.axis || 'y'] += dt * a.sp;
      else if (a.kind === 'uvflow') { // (flowing water: the surface's ripples drift; the material gets its own copy of the texture first)
        const m = a.mat; if (m && m.normalMap) { if (!m._flow) { m.normalMap = G.GFX.retile(m.normalMap); m._flow = true; } m.normalMap.offset.x += a.sp[0] * dt; m.normalMap.offset.y += a.sp[1] * dt; }
      }
    }
    if (w.icicles && G.FieldGen && G.FieldGen.tickIcicles) G.FieldGen.tickIcicles(w, dt); // (the frozen mausoleum's falling icicles)
    if (w.pillars && G.FieldGen && G.FieldGen.tickPillars) G.FieldGen.tickPillars(w, dt); // (the sea of pillars: the ones that sink and rise)
    if (w.movers && G.FieldGen && G.FieldGen.tickMovers) G.FieldGen.tickMovers(w, dt); // (the foundry's machines: carriages, lifts, belts)
    if (w.iceTiles && G.FieldGen && G.FieldGen.tickIce) G.FieldGen.tickIce(w, dt); // (the frozen lake: broken ice freezes over again)
    // ambient dust motes
    if (!OUT && Math.random() < dt * 20) G.fx.norm.spawn(cp.x + U.rand(-12, 12), cp.y + U.rand(-2, 5), cp.z + U.rand(-12, 12), U.rand(-0.1, 0.1), U.rand(-0.05, 0.05), U.rand(-0.1, 0.1), 6, 0.03, 0.03, 0.9, 0.85, 0.75, 0.5, 0, 0);
    for (const a of w.animated) if (a.kind === 'banner') { a.m.rotation.x = Math.sin(GM.time * 1.3 + a.ph) * 0.06; a.m.rotation.z = Math.sin(GM.time * 0.9 + a.ph) * 0.02; }
    // exit portcullis
    for (const ex of w.exits || []) {
      if (ex.open && ex.portcullis && ex.openT < 2) { ex.openT += dt; ex.portcullis.position.y = Math.min(1, ex.openT / 2) * 5.6; }
      if (ex.glow && ex.open) ex.glow.material.opacity = Math.min(0.85, (ex.openT || 0) * 0.4) * (0.8 + Math.sin(GM.time * 2 + ex.idx) * 0.2);
    }
    // chests
    for (const it of w.interactables) if (it.type === 'chest' && it.opened && it.lid && it.openAnim < 1) G.Props.chestTick(it, dt); // (thrown open on its hinges, a little past and settling: at rest after 0.42 s; the hasp, the guardians' lock and chains after it - props.js chestPose)
    updateAirJumpHint(dt);
    // once the area is cleared, unopened chests get a pulsing glow and beam (visible through walls) so they aren't forgotten. (No rings
    // on the floor: they were made and drawn every frame at no opacity - a see-through two-sided material, drawn twice - and are not made now)
    for (const it of w.interactables) {
      if (it.type !== 'chest' || !it.mesh) continue;
      const want = GM.areaCleared && !it.opened && !w.quiet; // (quiet: the prologue's own chest is come to in its turn)
      if (want && !it.hl) {
        const col = it.tier >= 3 ? 0xd06a40 : it.tier >= 2 ? 0xe0a848 : it.tier ? 0xa8b4c0 : 0xd8c098;   // (old gold leaking from it; its worth in the tint: pale, steel, gold, copper-red)
        const g = new THREE.Group(); g.position.copy(it.pos).setY(it.pos.y - 0.5);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
        glow.scale.set(3.6, 2.4, 1); glow.position.y = 0.5; glow.renderOrder = 5; g.add(glow);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 9, 20, 1, true), G.fx.shaftMat(col, true));
        beam.position.y = 5.5; beam.renderOrder = 5; g.add(beam);
        w.group.add(g); it.hl = { g, glow, beam, k: 0 };
      }
      if (it.hl) {
        const h = it.hl;
        h.k = U.damp(h.k, want ? 1 : 0, want ? 1.5 : 6, dt);
        const pulse = 0.7 + 0.3 * Math.sin(GM.time * 3.2 + it.pos.x);
        h.glow.material.opacity = 0.4 * h.k * pulse; h.glow.scale.set(2.4, 1.6, 1);
        h.beam.material.opacity = 0.07 * h.k * pulse;   // (a thin pale shaft over it, still found from afar)
        if (want && Math.random() < dt * 6) G.fx.add.spawn(it.pos.x + (Math.random() - 0.5) * 0.6, it.pos.y - 0.1, it.pos.z + (Math.random() - 0.5) * 0.6, 0, 0.3 + Math.random() * 0.3, 0, 1.2, 0.04, 0.015, 0.8, 0.62, 0.32, 0.85, -0.05, 0.4);
        h.beam.rotation.y += dt * 0.5;
        if (!want && h.k < 0.01) { w.group.remove(h.g); h.beam.geometry.dispose(); it.hl = null; }
      }
    }
    // spike traps
    for (const h of w.hazards) {
      if (h.kind !== 'spikes' || !h.mesh) continue;
      const prevUp = h.up;
      h.t += dt; const ph = h.t % h.period;
      h.up = ph > h.period - 1.1 ? 1 : 0;
      const target = h.up ? 0 : -0.62;
      h.mesh.position.y = U.damp(h.mesh.position.y, target, h.up ? 30 : 6, dt);
      if (h.up && !prevUp) {
        G.sfx.mech('boltFwd', 0, 1.2);
        const inside = (p) => Math.abs(p.x - h.x) < h.s / 2 && Math.abs(p.z - h.z) < h.s / 2;
        if (inside(P.pos) && P.pos.y < h.y + 0.6) { G.combat.damagePlayer(12 + GM.area * 1.5, { src: 'aoe', pos: V(h.x, h.y, h.z), cause: '剣山' }); P.vel.y = 6; }
        for (const e of G.enemies.inRadius(V(h.x, h.y, h.z), h.s * 0.7)) if (!e.flyer && Math.abs(e.pos.y - h.y) < 0.6) G.combat.damageEnemy(e, G.combat.scale(40), { src: 'skill', proc: true, noMarker: true });
      }
    }
    // shop merchant idle
    if (GM.shop && GM.stage === 'shop') {
      const S = GM.shop;
      for (const o of S.offers) if (!o.sold && o.disp && !o.disp.userData.still) { o.disp.rotation.y += dt * 0.8; o.disp.position.y = 0.45 + Math.sin(GM.time * 2 + o.slot.z) * 0.04; }
      updateFreeOffers(dt);
    }
    updateRecs(dt);
  }

  // ---------------- frame-rate cap ----------------
  // The setting fpsCap: 0 = as often as the screen refreshes (the browser's requestAnimationFrame, as it always was), otherwise
  // the most frames a second. The browser still calls every refresh; a call that comes before the next capped frame is due does
  // nothing at all (no update, no drawing, no input read), and the frame that does run gets the real time since the last one that ran.
  // When the cap does not divide the screen's rate (60 on 144 Hz), the due time is accumulated (+ 1/cap each frame run, never
  // reset from the clock while it keeps up), so the count per second is exact and the refresh nearest each due time is the one
  // taken: the intervals alternate between the two nearest whole numbers of refreshes (2 and 3 at 144 / 60) and no error piles up.
  const FPS_CAPS = [30, 60, 90, 120, 144, 165, 240];
  GM.FPS_CAPS = FPS_CAPS;
  GM.makeFrameCap = function () {
    let due = 0;
    return {
      // true = leave this refresh out. refMs: the screen's refresh interval (half of it is the leeway: the refresh nearest the due time runs)
      skip(now, cap, refMs) {
        if (!(cap > 0)) { due = 0; return false; }
        const T = 1000 / cap, slack = Math.min(T, refMs > 0 ? refMs : 4) * 0.5;
        if (due && now < due - slack) return true;
        // (fallen more than a whole interval behind - a stall, a hidden tab, a machine slower than the cap: start again from now)
        due = due && now - due < T ? due + T : now + T;
        return false;
      },
      reset() { due = 0; },
    };
  };
  const capGate = GM.makeFrameCap();
  // the screen's refresh rate: the median interval between the browser's calls (every call, those left out included), measured
  // all the time; the shortest median seen is kept (a heavy scene slows the calls down, it never makes the screen slower)
  const hzIv = new Float64Array(90);
  let hzN = 0, hzLast = 0, hzMs = 0;
  function measureHz(now) {
    const d = now - hzLast; hzLast = now;
    if (!(d > 0.5 && d < 200)) return;
    hzIv[hzN % hzIv.length] = d; hzN++;
    if (hzN >= 30 && hzN % 30 === 0) {
      const a = Array.from(hzIv.subarray(0, Math.min(hzN, hzIv.length))).sort((x, y) => x - y), med = a[a.length >> 1];
      if (!hzMs || med < hzMs) hzMs = med;
    }
  }
  // measured refresh rate in Hz (0 = not known yet)
  GM.screenHz = () => (hzMs ? 1000 / hzMs : 0);
  GM.fpsCap = () => +(G.save.data.settings.fpsCap || 0);
  // the setting, added to the settings screen next to the graphics quality (same row parts as the others)
  function fpsCapRow() {
    const S = G.save.data.settings, q = document.querySelector('#screens #s-quality');
    if (!q || document.getElementById('s-fpsCap')) return;
    const hz = GM.screenHz(), cur = GM.fpsCap();
    const caps = FPS_CAPS.filter((c) => !hz || c <= hz * 1.03 || c === cur);
    const opts = [`<option value="0">画面に合わせる${hz ? `（${Math.round(hz)}）` : ''}</option>`].concat(caps.map((c) => `<option value="${c}">${c}</option>`)).join('');
    q.closest('.set-row').insertAdjacentHTML('afterend', `<div class="set-row"><span>フレームレートの上限</span><select id="s-fpsCap">${opts}</select><span></span></div>`);
    const sel = document.getElementById('s-fpsCap');
    sel.value = String(caps.includes(cur) ? cur : 0);
    sel.onchange = () => { S.fpsCap = +sel.value; G.save.write(); capGate.reset(); };
  }
  GM.hookFpsCapSetting = function () {
    const settings0 = G.ui.settings;
    if (!settings0 || settings0._fpsCap) return;
    G.ui.settings = function (back) { settings0.call(G.ui, back); fpsCapRow(); };
    G.ui.settings._fpsCap = true;
  };

  // ---------------- main loop ----------------
  // (the frame's own steps that live in this file, called through this table: the same functions, so nothing changes in play - the
  // performance monitor, perfmon.js, puts its timers round them while it is on and gives them back when it is turned off)
  const FS = GM._steps = { updateObjective, updateHighFire, updateInteraction, checkTriggers, updateWorldFx, render };
  // the movement actions' keys wherever they are bound (the bag and the boon choice leave only these live); made again only when the bindings change
  const MOVE_ACTS = ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch'], mvRefs = [];
  let mvSet = null;
  const moveKeys = () => {
    let same = !!mvSet;
    for (let i = 0; i < MOVE_ACTS.length; i++) if (mvRefs[i] !== G.BIND[MOVE_ACTS[i]]) { same = false; mvRefs[i] = G.BIND[MOVE_ACTS[i]]; }
    if (!same) mvSet = new Set(MOVE_ACTS.flatMap((a) => G.BIND[a] || []));
    return mvSet;
  };
  function frame(now) {
    requestAnimationFrame(frame);
    // the GPU taken away: nothing is updated or drawn until the page is reloaded (ctxReload). (The context is lost at once, its event comes a
    // little later: a frame between the two would draw on a lost context, and Three's shader checks throw there)
    if (!GM.ctxLost && renderer.getContext().isContextLost()) onCtxLost({ preventDefault() {} });
    if (GM.ctxLost) { last = now; return; }
    measureHz(now);
    // (a cap at the screen's own rate or within 3% under it caps nothing: left to the screen, so that a 144 Hz screen that really
    // refreshes at 144.1 does not drop a frame every few seconds)
    const cap = GM.fpsCap();
    if (capGate.skip(now, hzMs && cap * hzMs >= 970 ? 0 : cap, hzMs)) return;
    GM.frameN = (GM.frameN || 0) + 1;
    // (what fails here or below stops only itself, util.js G.fault: the rest of the frame goes on, and it is drawn)
    try { if (G.ui.markPre) G.ui.markPre(); if (G.GuideCard) G.GuideCard.pre(now); } catch (e) { G.fault('目印', e); } // (the edge marks' reads of the middle's boxes, before the frame writes anything: ui.js; the guide's card: what it keeps clear of, guidecard.js)
    const PF = G.Perf; if (PF && PF.on) PF.begin(now);
    const real = (now - last) / 1000;
    let dt = Math.min(0.05, real);
    last = now;
    if (GM._warming) { I.endFrame(); if (PF && PF.on) PF.end(); return; } // the new area's shaders are compiling: run and draw nothing
    fpsAcc += real > 0 && real < 1 ? real : dt; fpsN++;
    if (fpsAcc > 0.5) { G.ui.fps(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    try {
      const spdDt = GM.state === 'playing' || GM.state === 'inv' || GM.state === 'buff' ? dt : 0;   // (you move in these: the speed shown, ui.js speedTick)
      if (GM.state === 'playing' || GM.state === 'dead') update(dt);
      else if (GM.state === 'inv') {
        // inventory / looting: the world keeps going, you don't move or shoot
        // movement keys stay live (the cursor is free, so no looking around); everything else is the UI's
        const mv = moveKeys();
        for (const k in I.keys) if (!mv.has(k)) I.keys[k] = false;
        for (const k in I.pressed) if (!mv.has(k)) delete I.pressed[k];
        I.mouse = [false, false, false, false, false]; I.mpressed = [false, false, false, false, false]; I.wheel = 0;
        update(dt);
        if (G.InvUI.tick) G.InvUI.tick();
      }
      else if (GM.state === 'buff') {
        // the boon choice is an overlay: the world keeps running and WASD still moves while the cursor picks a card;
        // number keys do nothing here (cards are picked with the mouse / wheel + Enter) and E/skills/items stay idle: of the keys pressed,
        // only the movement actions' are left (wherever they are bound - a skill or the flask moved to another key stays idle too)
        const api = G.InvUI.isOpen() || G.ui.over ? null : G.ui._buffApi; // looking at the inventory, or asked something over the cards (ui.js UI.over): the cards behind it don't react
        if (api) {
          if (I.wheel) api.move(Math.sign(I.wheel));
          // (a phone's finger on another card is a press of the mouse too, and there the button under the cards is what takes one)
          if (I.pressed.Enter || (I.locked && I.mpressed[0] && !window.G_MOBILE)) api.confirm();
          if (I.hit('reload')) api.reroll(); // (the reroll is on the reload's key, wherever it is bound - the screen names that key)
        }
        const mv = moveKeys();
        for (const k in I.pressed) if (!mv.has(k)) delete I.pressed[k];
        I.mouse = [false, false, false, false, false]; I.mpressed = [false, false, false, false, false]; I.wheel = 0;
        update(dt);
      }
      else if (GM.state === 'title') titleUpdate(dt);
      else if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { if (G.Rewind && G.Rewind.active()) G.Rewind.finish(true); G.fx.update(0, camera, renderer); if (G.ui.coinSync) G.ui.coinSync(); if (GM._guideHold && G.Guide) G.Guide.heldTick(dt); } // (a screen opened: 巻き戻し's way back ends at once - rewind.js; time stood still by the guide: its pages, guide.js)
      G.ui.speedTick(spdDt);
      if (G.ui.layoutCenter) G.ui.layoutCenter();
    } catch (e) { G.fault('更新', e); }
    try {
      // (the GPU's time for the frame, on a first visit only: autoq.js)
      const AQ = G.AutoQ;
      if (AQ) AQ.pre(now);
      FS.render();
      if (AQ) AQ.post();
      if (G.Warm && G.Warm.keepNew) G.Warm.keepNew(); // (a shader made in play is made once: warmup.js)
      if (G.Warm && G.Warm.later) G.Warm.later.tick(); // (on the title and in the hall: what the start left for later, warmup.js)
    } catch (e) { G.fault('描画', e); }
    I.endFrame();
    if (PF && PF.on) PF.end();
  }
  // The parts of a frame, in their order. Each by itself: one that throws is said and left (util.js G.fault), and the others go on - a fault in
  // one place must not hold up the exits, the menus or the picture. (gdt: the world's time of the frame, dt: the frame's own)
  const PARTS = [
    ['プレイヤー', (gdt) => { if (G.world) G.world.pp = true; try { P.update(gdt); } finally { if (G.world) G.world.pp = false; } }], // (your own movement does not see monster-only colliders: the tightrope)
    ['到着', (gdt) => { if (G.Arrival) G.Arrival.tick(gdt); }],
    ['武器', (gdt) => { G.weapons.update(gdt); }],
    ['スキル', (gdt) => { G.abilities.update(gdt); }],
    ['敵', (gdt) => { G.fx.foeClk = true; try { G.enemies.update(gdt); } finally { G.fx.foeClk = false; G.fx.foeWho = null; } }], // (the warnings they lay now fill on their clock: fx.js)
    ['守護者', (gdt) => { G.fx.foeClk = true; try { G.bosses.tick(gdt * GM.enemyTimeScale); } finally { G.fx.foeClk = false; G.fx.foeWho = null; } }], // (time slowing / stopping works on guardians too: enemyTimeScale already carries the enrage factor)
    ['守護者の部位', (gdt) => { for (const b of G.bosses.all()) for (const p of b.parts) if (p.alive && !p.removed) G.combat.updateStatus(p, gdt); }],
    ['戦闘', (gdt) => { G.combat.update(gdt); }],
    ['加護', (gdt) => { G.buffs.emit('tick', gdt); }],
    ['クラス', (gdt) => { if (G.Classes) G.Classes.tick(gdt); }],
    ['防具セット', (gdt) => { if (G.ArmorSet) G.ArmorSet.tick(gdt); }],
    ['目標', (gdt) => { FS.updateObjective(gdt); }],
    ['激化', (gdt) => { GM.updateEnrage(gdt); }],
    ['上位の炎', (gdt) => { FS.updateHighFire(gdt); }],
    ['フィールド', (gdt) => { G.Fields.update(gdt); }],
    ['天候', (gdt) => { if (G.Weather) G.Weather.update(gdt); }], // (rain, snow, embers keep their element on everyone; lightning: weather.js)
    ['地層', (gdt) => { G.Strata.update(gdt); }],
    ['仕掛け', (gdt) => { if (G.Gim) G.Gim.update(gdt); }],
    ['水', (gdt) => { if (G.Water) G.Water.update(gdt); }],
    ['溶岩', (gdt) => { G.Tex.lavaT.value = GM.time; }],
    ['墓標', (gdt) => { G.Graves.update(gdt); }],
    ['エリア', (gdt) => { G.Areas.update(gdt); }],
    ['異変', (gdt) => { G.Depth.update(gdt); }],
    ['反射', (gdt) => { G.Depth.mirFrame(gdt); }], // (the 反射 shells: depth.js)
    ['状態異常', (gdt) => { G.PStatus.update(gdt); }],
    ['HUD', (gdt) => { G.HudX.update(gdt); }],
    ['残り時間', (gdt) => { if (G.SurvClock) G.SurvClock.update(gdt); }], // (the big clock of a survival fight)
    ['HPの目安', (gdt) => { G.HpGuide.update(gdt); }],
    ['裂け目', (gdt) => { G.Rift.update(gdt); }],
    ['スキルの石', (gdt) => { if (G.SkillStone) G.SkillStone.tick(gdt); }], // (skill stones, foes' skills, the shrine of trial: skillstone.js, foeskill.js, shrine.js)
    ['カジノ', (gdt) => { if (G.Casino) G.Casino.tick(gdt); }], // (the casino's machines and what they owe, casino.js)
    ['序章', (gdt) => { if (G.Prologue) G.Prologue.tick(gdt); }], // (the first minutes of the game, prologue.js)
    ['拠点', (gdt) => { if (G.Lobby) G.Lobby.tick(gdt); }], // (the hall of descent: its lift and its rules, lobby.js)
    ['案内', (gdt) => { if (G.Guide) G.Guide.tick(gdt); }], // (the guide: the hall's goals, the first run's notes - guide.js)
    ['守護者の登場', (gdt) => { if (GM.stage === 'boss' && GM.bossStartT > 0) { GM.bossStartT -= gdt; if (GM.bossStartT <= 0) G.bosses.startArea(GM.area, G.world); } }],
    ['操作', (gdt) => { FS.updateInteraction(gdt); }],
    ['持ち物', (gdt) => { G.Inv.tick(gdt); if (G.Haul) G.Haul.tick(gdt); }],
    ['扉', (gdt) => { if (G.FieldGen) G.FieldGen.tickDoor(gdt); }],
    ['出口', (gdt) => { FS.checkTriggers(); }],
    ['進路', (gdt) => { if (G.Unstuck) G.Unstuck.tick(gdt); }], // (a way on where a run stands still: unstuck.js)
    ['景色', (gdt) => { FS.updateWorldFx(gdt); }],
    ['床の物', (gdt) => { G.ItemPhys.update(gdt); }], // (the things on the ground: after what moves under them)
    ['回復の目印', (gdt) => { if (G.HealMark) G.HealMark.update(gdt); }], // (low on health: the places that still heal shown, healmark.js - before the lights are given out)
    ['明かり', (gdt) => { G.LightPool.update(gdt, G.world, camera.position, GM.time); }],
    ['ミシック', (gdt, dt) => { if (G.MythicStage) G.MythicStage.tick(gdt, dt); }], // (the mythic weapons' presentation: mythic_stage.js)
    ['エフェクト', (gdt) => { G.fx.update(gdt, camera, renderer); }],
    ['空', (gdt) => { if (G.Sky) G.Sky.update(gdt, camera); }],
    ['画面', (gdt) => { G.ui.update(gdt); }],
  ];
  // (in the lift chamber the inputs of an attack are held back for the frame: arrival.js)
  function update(dt) {
    const ar = G.Arrival ? G.Arrival.mask() : null;
    try { update0(dt); } finally { if (ar) G.Arrival.unmask(ar); }
  }
  function update0(dt) {
    const S = G.save.data.settings;
    GM.timeScale = (GM.bout ? GM.boutTime || 1 : P.has('x_slowtime') && G.weapons.adsT > 0.5 ? 0.75 : 1) * (G.Duel ? G.Duel.timeK() : 1) * (G.MythicStage ? G.MythicStage.timeK() : 1); const lbK = G.LastBlow ? G.LastBlow.timeK() : 1; GM.timeScale *= lbK; // a parry slows the world for a moment (duel.js); so does a mythic taken (mythic_stage.js)
    const gdt = dt * GM.timeScale * (GM.dev ? GM.dev.speed : 1);
    GM.time += gdt;
    if (G.RunClock) G.RunClock.tick(dt * (GM.dev ? GM.dev.speed : 1)); // the run's time, GM.run.playT: the frame's own length, not slowed with the world (runclock.js)
    let timeSlow = 0;
    if (GM.slows.length) {
      let s = 0, t = 0;
      for (let i = GM.slows.length - 1; i >= 0; i--) { const L = GM.slows[i]; L.t -= gdt; if (L.t <= 0) GM.slows.splice(i, 1); else { s = Math.max(s, L.s); t = Math.max(t, L.t); } }
      GM.chronoT = t; if (t > 0) { GM.chronoSlow = s; timeSlow = s; }
    } else if (GM.chronoT > 0) { GM.chronoT -= gdt; timeSlow = GM.chronoSlow; }
    // the item wheel slows the foes while it is open (no effects: it is a selection aid, not a time skill, and it never touches chronoT / chronoSlow)
    GM.enemyTimeScale = 1 - Math.max(timeSlow, G.abilities.wheelOpen && G.abilities.wheelOpen() ? 0.65 : 0);
    // how strongly time is being bent (skill, ultimate, item, relic, perk) drives the screen / sound effects
    // (not the fall of an area's last foe: that has a look and a sound of its own, lastblow.js)
    G.ui.timeFx(Math.max(timeSlow, 1 - GM.timeScale / lbK), dt);
    if (G.LastBlow) G.LastBlow.watch();
    GM.enemyTimeScale *= GM.enrage.tm;
    if (GM.dev) { if (GM.dev.freeze) GM.enemyTimeScale = 0; if (GM.dev.noCd) { for (const s of P.skills) if (s) { s.cd = 0; if (s.maxCharges) s.charges = s.maxCharges; } P.pileCd = 0; P.grappleCd = 0; } }
    if (GM.state === 'dead') { if (GM.deathFrozen) return; P.update(gdt); G.enemies.update(gdt); G.bosses.tick(gdt); G.combat.update(gdt); G.ItemPhys.update(gdt); G.fx.update(gdt, camera, renderer); G.LightPool.update(gdt, G.world, camera.position, GM.time); return; }
    for (const [k, f] of PARTS) try { f(gdt, dt); } catch (e) { G.fault(k, e); }
    if (I.wheel === 0 && I.hit('status')) {}
  }
  function titleUpdate(dt) {
    GM.titleT += dt;
    GM.time += dt;
    const w = G.world;
    if (w.titleCam) w.titleCam(camera, GM.titleT); // (a world with a way of its own to be looked at: the hall of descent, lobby.js)
    else {
      const t = GM.titleT * 0.05;
      const cx = w.W / 2, cz = w.D / 2, R = Math.min(w.W, w.D) * 0.32;
      camera.position.set(cx + Math.cos(t) * R, 7 + Math.sin(t * 2) * 1.5, cz + Math.sin(t) * R);
      camera.lookAt(cx, 2.5, cz);
    }
    camera.fov = 70; camera.updateProjectionMatrix();
    G.sfx.listener.x = camera.position.x; G.sfx.listener.y = camera.position.y; G.sfx.listener.z = camera.position.z;
    FS.updateWorldFx(dt);
    G.LightPool.update(dt, w, camera.position, GM.time);
    G.fx.update(dt, camera, renderer);
  }
  const drawHeld = (r) => G.weapons.render(r);
  function render() {
    if (G.NuPlace && G.NuPlace.held()) return; // (the end of a run on a PC: a still picture stands over all of it, nuiplace.js)
    const soft = !!(G.Post && G.Post.softOk && G.InvUI && G.InvUI.soft()); // (the inventory of a PC is open: the frame small and blurred, the ground it lies on)
    if (G.Post && G.Post.active && !GM.camHook) {
      const held = GM.state !== 'title' && GM.state !== 'dead';
      try { G.Post.frame(scene, camera, held ? drawHeld : null, GM.time, held && G.weapons.pipOn(), soft); return; }
      catch (e) { G.Post.active = false; G.Post.failed = true; renderer.setRenderTarget(null); console.warn('post: off', e); } // (a GPU that will not: the plain frame from here on)
    }
    renderer.clear();
    if (GM.camHook) { GM.camHook(camera); renderer.render(scene, camera); if (soft) G.Post.softPlain(); return; } // (development: a camera placed by hand, to look at effects from any side)
    renderer.render(scene, camera);
    if (GM.state !== 'title' && GM.state !== 'dead') G.weapons.render(renderer);
    if (soft) G.Post.softPlain();
  }
  G.LIGHT_K = LIGHT_K;
  // (a start that breaks off - no WebGL, a fault on the way: said on the loading screen, which would stand there for ever without a word)
  window.addEventListener('load', () => boot().catch((e) => {
    const gl = /webgl/i.test(String((e && e.message) || e)), t = document.getElementById('ld-text');
    if (t) t.textContent = gl ? '⚠ WebGLを使えません。ブラウザのハードウェア アクセラレーションをオンにしてください' : '⚠ 起動に失敗しました。ページを読み込み直してください';
    throw e;
  }));
})();
