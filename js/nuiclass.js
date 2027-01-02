'use strict';
// The PC's class screens (a phone keeps classes.js' and meta.js' own): the choice of a class, and - the switch at the top - what its
// branch gives it at the start of a run. Made of G.NUI's parts; the looks: css/nui_class.css (every name there starts with nc-).
//   NC.select(onPick, back, opts)   in the place of CL.select
//   NC.show(cls, host, o)           a class standing in host, lit as here (the end of a run and others may have it too). o.move: doing
//                                   that move of js/moves.js on a floor of its own; NC.move(id): another one
(function () {
  const N = G.NUI; if (!N || !N.on) return;
  const NC = (G.NuClass = {}), U = G.U, CL = G.Classes, esc = N.esc, UI = G.ui;

  // ---------------- the stage: the class in its clothes, breathing, in the light of a doorway ----------------
  // One scene for the session, drawn by the game's renderer into a target of its own and read back without waiting for the GPU (as
  // statusui.js SU.view does; here the picture is opaque - the light behind it is in it -, so its bytes go to the canvas as they are,
  // upside down, and the canvas is turned over by its css). BOX: where it stands on the 1920 x 1080 page, in design pixels.
  const BOX = [320, 0, 1120, 1080], PPB = 0x88EB, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const S = { sc: null, env: null, rt: null, cv: null, ctx: null, fig: null, cls: null, raf: 0, yaw: 0, drag: null, at: 0, last: 0, rd: null, ahead: new Map() };
  NC._stage = S;
  const live = () => { const R = G.renderer; return R && !R.getContext().isContextLost() ? R : null; };
  const lend = (fn) => G.StatusUI.lend((R) => {
    const m = R.shadowMap, e = m.enabled, a = m.autoUpdate;
    try { m.enabled = true; m.autoUpdate = true; return fn(R); } finally { m.enabled = e; m.autoUpdate = a; }
  });
  // what the metal mirrors: a dark vault, the warm doorway behind at the right, a lamp up left in front, a cold pane at the left
  function envMap() {
    if (S.env || !live()) return;
    try {
      const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(G.renderer);
      const pane = (w, h, c, at, k) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); o.material.color.multiplyScalar(k); o.position.set(at[0], at[1], at[2]); o.lookAt(0, 0, 0); s.add(o); };
      s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ color: 0x24201b, side: THREE.BackSide })));
      pane(3, 9, 0xffd8ac, [7, 2, -5], 1.7); pane(4, 4, 0xffe6c4, [4, 7, 5], 2.4); pane(2, 7, 0x9fb8e0, [-8, 2, -2], 1.3); pane(7, 1.6, 0xd8c8b0, [-2, 0, 8], 0.55);
      G.StatusUI.lend((r) => { r.toneMapping = THREE.NoToneMapping; S.env = pm.fromScene(s, 0.03).texture; }); pm.dispose();
      s.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    } catch (e) { S.env = null; }
    if (S.sc) S.sc.environment = S.env;
  }
  function scene() {
    if (S.sc) return;
    const sc = (S.sc = new THREE.Scene()); sc.background = new THREE.Color(0x000000); sc.environment = S.env;
    S.cam = new THREE.PerspectiveCamera(24, BOX[2] / BOX[3], 0.3, 40); S.cam.position.set(0, 1.27, 3.72); S.cam.lookAt(0, 1.27, 0); sc.add(S.cam);
    sc.add(new THREE.HemisphereLight(0xc4c6cc, 0x4a3e34, 0.62));
    const key = (S.key = new THREE.SpotLight(0xffdcb4, 6.4, 0, 0.3, 0.9, 0)); key.position.set(1.5, 3.2, 3.5); key.target.position.set(0, 1.3, 0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 1; key.shadow.camera.far = 9; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 5;
    const dir = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); l.target.position.set(0, 1, 0); sc.add(l, l.target); return l; };
    S.warm = dir(0xffcf9a, 2.6, 2.9, 1.9, -2.6); S.cold = dir(0xa9c0ea, 2.6, -2.8, 2.3, -2.4); S.fill = dir(0xc2c8d2, 0.9, -3, 1.4, 3);
    S.front = dir(0xfff1e2, 1.5, 0.1, 1.75, 4); // (from where you stand: a face under a hood keeps its features)
    sc.add(key, key.target);
    // the doorway's light: a blade of it leaning 12 degrees, sharp at its right, gone in the dark to its left and before the ground
    S.back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q = vec2((position.x * .5 + .5) * 1120., (.5 - position.y * .5) * 1080.); gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `uniform float k; varying vec2 q; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ float d = (992. - q.y * .2126 - q.x) * .978, up = q.y / 1080.;
          float a = smoothstep(-.8, .8, d) * (.72 * exp(-max(d, 0.) / 118.) + .28 * exp(-max(d, 0.) / 330.)) * (1. - smoothstep(.34, .84, up)) * mix(.86, 1., smoothstep(0., .2, up));
          float haze = .055 * exp(-length((q - vec2(560., 470.)) / vec2(430., 520.)) * 1.6);
          vec3 c = vec3(.94, .74, .45) * a * .86 * k + vec3(.62, .5, .38) * haze + vec3(.018, .016, .015);
          gl_FragColor = vec4(c + (h(gl_FragCoord.xy) - .5) / 200., 1.); }` }));
    S.back.frustumCulled = false; S.back.renderOrder = -10; sc.add(S.back);
  }
  // the canvas and the target it is copied from. Its picture is never larger than 1.25 of the design (4K takes it a little soft)
  function open() {
    if (!live() || !G.StatusUI || !G.StatusUI.lend || !G.avatar || !CL.figure) return false;
    envMap(); scene();
    const k = Math.min(1.25, N.u() * Math.min(1.5, window.devicePixelRatio || 1)), w = Math.round(BOX[2] * k), h = Math.round(BOX[3] * k);
    if (!S.cv) { S.cv = document.createElement('canvas'); S.cv.className = 'nc-cv'; }
    if (!S.rt || S.w !== w || S.h !== h) {
      stopRead(); if (S.rt) S.rt.dispose();
      const gl2 = G.renderer.capabilities.isWebGL2; S.w = w; S.h = h;
      S.rt = new THREE.WebGLRenderTarget(w, h, { samples: gl2 ? 4 : 0, colorSpace: THREE.SRGBColorSpace }); if (gl2) S.rt.texture.internalFormat = 'RGBA8'; S.rt.isXRRenderTarget = true;
      S.cv.width = w; S.cv.height = h; S.ctx = S.cv.getContext('2d'); S.img = new ImageData(w, h); S.bytes = new Uint8Array(S.img.data.buffer);
    }
    return true;
  }
  function stopRead() { const d = S.rd; S.rd = null; if (!d) return; try { const gl = G.renderer.getContext(); if (d.fence) gl.deleteSync(d.fence); gl.deleteBuffer(d.pbo); } catch (e) { /* gone with the context */ } }
  // the screen gone: everything of a size let go; the scene and its reflections stay for the next time
  function drop() {
    if (S.fig) S.sc.remove(S.fig.root); if (S.move) { G.Moves.off(S); S.move = null; }
    stopRead(); if (S.rt) S.rt.dispose(); if (S.key && S.key.shadow.map) { S.key.shadow.map.dispose(); S.key.shadow.map = null; }
    S.rt = S.cv = S.ctx = S.img = S.bytes = S.fig = S.cls = S.drag = null; S.w = S.h = 0;
  }
  function take() {
    const R = live(), gl = R.getContext(), d = S.rd; if (!d || !d.fence) return true;
    if (gl.getSyncParameter(d.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(d.fence); d.fence = null;
    gl.bindBuffer(PPB, d.pbo); gl.getBufferSubData(PPB, 0, S.bytes); gl.bindBuffer(PPB, null);
    S.ctx.putImageData(S.img, 0, 0); if (S.on) { S.cv.classList.add('on'); }
    return true;
  }
  const paint = (R) => { S.rt.viewport.set(0, 0, S.w, S.h); R.setRenderTarget(S.rt); R.clear(); R.render(S.sc, S.cam); };
  // now: drawn and waited for (where a picture cannot be fetched later: WebGL 1)
  function draw(now) {
    const R = live(); if (!R || !S.rt || !S.fig) return;
    if (now || !R.capabilities.isWebGL2) { stopRead(); lend((r) => { paint(r); r.readRenderTargetPixels(S.rt, 0, 0, S.w, S.h, S.bytes); }); S.ctx.putImageData(S.img, 0, 0); S.cv.classList.add('on'); return; }
    if (!take()) return;
    const gl = R.getContext();
    if (!S.rd) { const pbo = gl.createBuffer(); gl.bindBuffer(PPB, pbo); gl.bufferData(PPB, S.w * S.h * 4, gl.STREAM_READ); gl.bindBuffer(PPB, null); S.rd = { pbo, fence: null }; }
    lend((r) => {
      paint(r); r.state.bindFramebuffer(gl.FRAMEBUFFER, r.properties.get(S.rt).__webglFramebuffer);
      gl.bindBuffer(PPB, S.rd.pbo); gl.readPixels(0, 0, S.w, S.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(PPB, null);
    });
    S.rd.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); S.on = true;
  }
  // how each stands to its picture: the way it faces, and how high the eye is (the tall ones a little further off)
  // (and how strong the lamp in front is: dark cloth takes more of it)
  const LOOK = { soldier: [-0.3, 0, 1], assault: [-0.36, 0, 1.1], sniper: [-0.26, 0, 1.1], blade: [-0.3, 0, 1], heavy: [-0.16, 0.16, 1], mage: [-0.12, 0.05, 1.2], grenadier: [-0.26, 0, 1.1], priest: [-0.24, 0, 0.8], para: [-0.44, 0.06, 1.1], engineer: [-0.42, 0.06, 1.1], rider: [-0.26, 0, 1.1] };
  function pose(t, dt) {
    const F = S.fig, l = LOOK[S.cls.id] || [0, 0, 1]; S.key.intensity = 6.4 * l[2]; S.back.material.uniforms.k.value = S.move ? 0.4 : 1; S.key.angle = S.move ? 0.42 : 0.3; S.key.target.position.y = S.move ? 0.95 : 1.3;
    if (S.move) { G.Moves.step(S, dt); return; }
    F.root.rotation.y = l[0] + S.yaw + (S.drag ? 0 : Math.sin(S.at * 0.22) * 0.07);
    S.cam.position.set(0, 1.27 + l[1] * 0.25, 3.72 + l[1]);
    if (G.BodyIdle) { G.BodyIdle.undo(F.J); G.BodyIdle.apply(F.J, F.st, dt); }
    if (F.J.orbs) { const a = S.cls.atts; G.avatar.orbTick(F.J, dt, a && a.core ? G.ATT_BY_ID[a.core].mods.el : null); }
  }
  const making = () => { const R = live(); return !!R && performance.now() - S.hold < 10000 && (R.info.programs || []).some((p) => p && p.isReady && !p.isReady()); };
  function loop(t) {
    if (!S.cv || !S.cv.isConnected) { S.raf = 0; drop(); return; }
    S.raf = requestAnimationFrame(loop);
    if (S.hold) { if (making()) { S.cv.classList.remove('on'); return; } S.hold = 0; }
    // (some thirty pictures a second standing; every frame while it is turned)
    if (!S.drag && t - S.last < 26) { if (S.rd && S.rd.fence && live()) take(); return; }
    const dt = Math.min(0.1, Math.max(0, (t - (S.last || t)) / 1000)); S.last = t; S.at += dt;
    pose(t, dt); draw(false);
  }
  NC.move = (id) => { if (S.fig && S.move) { S.move = id; S.yaw = 0; G.Moves.on(S, id); } };
  NC.show = function (cls, host, o) {
    const c = CL.of(cls); if (!open()) { host.innerHTML = `<div class="nc-noview">${N.icon(c.icon, 'l')}</div>`; return false; }
    if (S.cv.parentNode !== host) { host.innerHTML = ''; host.appendChild(S.cv); }
    if (S.fig) S.sc.remove(S.fig.root);
    S.fig = CL.figure(Object.assign({}, c, NC.kit ? NC.kit(c) : null)); S.cls = c; S.yaw = 0; S.at = 0; S.sc.add(S.fig.root);
    S.fig.root.traverse((o) => { if (o.isMesh) { o.castShadow = !(o.material && o.material.transparent); o.receiveShadow = true; } });
    if (S.move) G.Moves.off(S); S.move = (G.Moves && o && o.move) || null; if (S.move) G.Moves.on(S, S.move); else if (G.BodyIdle) G.BodyIdle.settle(S.fig.J, c.id);
    // (not waited for: the page stood still until the drivers had made its shaders - 0.7 s, opened before the warm-up came to it - and the GPU
    // had drawn it. The class before it stays in the picture for the frame or two it takes)
    pose(0, 1 / 60); S.last = 0; S.hold = performance.now();
    lend((r) => { r.setRenderTarget(S.rt); r.compile(S.sc, S.cam); });
    if (!S.raf) S.raf = requestAnimationFrame(loop);
    return true;
  };
  // the figure turned by the hand (once for a place)
  NC.turn = function (el) {
    if (el._turn) return; el._turn = 1;
    el.addEventListener('pointerdown', (e) => { if (e.button || (e.target.closest && e.target.closest('button'))) return; S.drag = { x: e.clientX, y: S.yaw }; try { el.setPointerCapture(e.pointerId); } catch (er) { /* fine without */ } });
    el.addEventListener('pointermove', (e) => { if (S.drag) S.yaw = S.drag.y + (e.clientX - S.drag.x) * 0.0095; });
    const up = () => { S.drag = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  // behind the loading and in the hall (warmup.js, by classes.js): the reflections, then every figure's shaders, drawn once when they are made
  NC.warmEnv = () => { try { envMap(); scene(); } catch (e) { /* made at the first opening */ } };
  NC.warm = (figs) => new Promise((ok) => {
    try {
      if (S.cv || !open()) return ok();
      const g = new THREE.Group(); for (const f of figs) if (f && f.root) { f.root.traverse((o) => { if (o.isMesh) { o.castShadow = !(o.material && o.material.transparent); o.receiveShadow = true; } }); g.add(f.root); }
      S.sc.add(g); lend((R) => { R.setRenderTarget(S.rt); R.compile(S.sc, S.cam); }); S.sc.remove(g); drop();
      const R = G.renderer, t0 = performance.now(), tick = () => {
        for (const p of R.info.programs || []) if (p && p.isReady && !p.isReady() && performance.now() - t0 < 10000) { setTimeout(tick, 50); return; }
        if (S.cv || !open()) return ok();
        try { S.sc.add(g); lend((r) => paint(r)); } catch (e) { /* drawn at the first opening */ }
        S.sc.remove(g); drop(); NC.ahead(); ok();
      };
      setTimeout(tick, 50);
    } catch (e) { ok(); }
  });

  // ---------------- what a class is, in words ----------------
  const kitOf = (c) => (G.Meta && G.Meta.kitOf ? G.Meta.kitOf(c.id) : c);
  const wDef = (id) => G.WEAPON_BY_ID[id] || G.MELEE_BY_ID[id], skDef = (id) => G.SKILL_BY_ID[id] || (G.ULTS || []).find((u) => u.id === id);
  // (the figure holds what its branch gives it)
  NC.kit = (c) => { const k = kitOf(c); return { gun: k.gun, atts: k.atts, melee: k.melee }; };
  const parts = (id, st) => { const SU = G.StatusUI; try { SU._parts = null; SU.previewSkill(id, st); return SU._parts; } catch (e) { return null; } };
  // a number as it is, without what it was before it: (…) stands in the older card only
  const plain = (h) => String(h || '').replace(/<span class="sd[^"]*">\([\s\S]*?\)<\/span>/g, '').replace(/<b class="sv[^"]*">/g, '<b class="cd-n">');
  const num = (n) => String(+(+n).toFixed(1));
  NC.words = (h) => plain(h);
  function facts(id, st) {
    const d = skDef(id), q = parts(id, st) || { desc: esc(G.abilities.saysOf(d)), rows: '', cd: d.cd * (d.ult ? 1 : G.abilities.SKILL_CD_MUL) };
    return { d, desc: plain(q.desc), cd: d.own ? G.ownCost(d) : num(q.cd) + '秒', rows: plain(q.rows).replace(/<span><label>/g, '<div class="nc-tr"><span>').replace(/<\/label>/g, '</span>').replace(/<\/span>(?=<div|$)/g, '</div>') };
  }
  const skillTip = (id, st) => {
    const f = facts(id, st), d = f.d, w = G.SkillCast && G.SkillCast.way(id), el = G.Elem && G.Elem.tagOf(d), E = el && G.Elem.BY[el];
    return N.tip(d.name, `${N.rarName(d.rarity)}・${d.ult ? 'アルティメット' : 'スキル'}${E ? `・${E.name}属性` : ''}${G.Labels.html(d)}`, `${f.desc}${w ? `<div class="nc-tw"><b>${esc(w[0])}</b>${esc(w[1])}</div>` : ''}<div class="nc-trs"><div class="nc-tr"><span>${d.own ? '消費' : 'クールタイム'}</span><b>${d.own ? G.ownCost(d) : f.cd}</b></div>${f.rows}</div>`, d.rarity);
  };
  // (what it does in a line: its first sentence, of a long one what stands before its last pause that fits)
  const wide = (t) => [...t].reduce((n, c) => n + (c < '\u0080' ? 0.5 : 1), 0);
  const firstOf = (d) => {
    let t = String(G.abilities.saysOf(d)); { const i = t.indexOf('。'); if (i > 0) t = t.slice(0, i); }
    if (wide(t) > 21) { let k = -1; for (let i = 0; i < t.length; i++) if (/[・、]/.test(t[i]) && wide(t.slice(0, i)) <= 21) k = i; if (k > 0 && wide(t.slice(0, k)) >= 8) t = t.slice(0, k); }
    return U.descHTML(t);
  };
  function skillRow(id, st, lv, key) {
    const f = facts(id, st), d = f.d;
    return `<div class="nc-sk" ${skillTip(id, st)}>${N.cell({ r: d.rarity, icon: d.icon, size: 52 })}<div><p class="nc-sk-h"><b class="nu-m22">${esc(d.name)}</b>${lv ? `<span>Lv${lv + 1}</span>` : ''}<span>${d.own ? G.ownCost(d) : f.cd}</span>${N.key(key)}</p><p class="nc-say">${f.desc}</p></div></div>`;
  }
  // what a class is good at and what it pays for it: a green tag and a red one, the numbers in the same colour
  NC.pm = (c) => { const w = (s) => esc(s).split('・').map((t) => `<span>${t.replace(/[+-]\d+(%|枚|回)/g, '<b>$&</b>')}</span>`).join(''), row = (k, n, s) => `<div class="nc-pm-r ${k}${s === 'なし' ? ' no' : ''}"><span><u class="nu-tri${k === 'dn' ? ' d' : ''}"></u>${n}</span><p>${w(s)}</p></div>`; return `<div class="nc-pm">${row('up', '長所', c.plus)}${row('dn', '短所', c.minus)}</div>`; };
  NC.arm = (d, w, h, atts, ax) => (G.BodyView && G.BodyView.gunHTML && G.BodyView.gunHTML({ kind: G.MELEE_BY_ID[d.id] ? 'melee' : 'gun', id: d.id, rar: d.rarity, atts: atts || {}, view: 'side', w: w * N.u(), h: h * N.u(), ax: ax || 0, ay: ax ? 0.5 : 1 })) || `<i class="nc-armi">${N.icon(d.icon, 'l')}</i>`;
  // the weapons' pictures under el drawn (bodyview.js does them a little each frame, quicker while it is told a page is open)
  let picT = 0;
  NC.pics = function (el) {
    const B = G.BodyView; if (!B || !B.fill || !B.ok()) return; B.fill(el); B.run(true);
    if (!picT) picT = setInterval(() => { if (document.querySelector('#screens .bv-gun') || (G.InvUI && G.InvUI.isOpen())) return; clearInterval(picT); picT = 0; B.run(false); }, 400);
  };
  // (what each class starts with, drawn before it is looked at)
  NC.ahead = function () {
    const B = G.BodyView; if (NC._ahead || !B || !B.fill || !B.ok()) return; NC._ahead = 1;
    const d = document.createElement('div'); d.innerHTML = CL.LIST.map((c) => { const k = kitOf(c); return NC.arm(wDef(k.gun), 224, 64, k.atts) + NC.arm(wDef(k.melee), 176, 64); }).join(''); B.fill(d);
  };
  // (a shield is no blade: what its kind is called here)
  const catOf = (d) => (d.model === 'buckler' || d.model === 'tower' ? '盾' : d.cat || '');
  const PLAIN = { hp: 100, move: 100, grapple: 18 };
  const tri = (v, b, low) => (Math.abs(v - b) < 1e-6 ? '' : `<em class="nu-em${(low ? v < b : v > b) ? '' : ' dn'}"><u class="nu-tri${v > b ? '' : ' d'}"></u></em>`);
  // the bag of a class as its drawing (inventory.js), and how many squares
  function bagRow(c) {
    const m = G.Inv && G.Inv.bagShape && G.Inv.bagShape(c.id); if (!m) return '';
    const M = m.mask, k = 9; let r = '', n = 0; M.forEach((l, y) => [...l].forEach((q, x) => { if (q === 'X') { n++; r += `<rect x="${x * k + 1}" y="${y * k + 1}" width="${k - 2}" height="${k - 2}"/>`; } }));
    return `<div class="nc-kv"><span class="nu-l16">インベントリ</span><div class="nc-bag"><svg viewBox="0 0 ${M[0].length * k} ${M.length * k}" preserveAspectRatio="xMinYMid meet">${r}</svg><b>${n}</b>マス${m.g ? `<span class="nu-l16">投擲物の枠 ${m.g}</span>` : ''}</div></div>`;
  }
  // 合う能力 (classes.js stars) stands under the list of classes on a PC, where there is room for it, and on a page with the rest on a phone
  NC.detailHTML = function (c) {
    const k = kitOf(c), n = CL.numbers(c), st = CL.stats(c), g = G.armAt(wDef(k.gun), k.gunRar), m = G.armAt(wDef(k.melee), k.meleeRar), atts = Object.values(k.atts || {}).map((id) => G.ATT_BY_ID[id]).filter(Boolean), P = CL.PERKS[c.id] || [], key = (a) => (G.input && G.input.keyName ? G.input.keyName(a) : '');
    const pasTip = (p) => N.tip(p.name, '固有効果', `${esc(p.short)}<div class="nc-trs">${p.rows.map((r) => `<div class="nc-tr"><span>${esc(r[0])}</span><b${r[2] ? ' class="dn"' : ''}>${esc(r[1])}</b></div>`).join('')}</div>${p.notes.map((t) => `<div class="nc-tn">${N.esc(t)}</div>`).join('')}`);
    const arm = (d, w, sub, tip, a, two) => `<div class="nc-arm ${N.r(d.rarity)}" style="--w:${w}" ${tip}>${NC.arm(d, w - 6, 64, a)}<p><b class="nu-m22">${esc(d.name)}${two || ''}</b>${a ? atts.map((x) => `<i class="nc-att" ${G.ui.tipAttr ? G.ui.tipAttr(x) : ''}>${N.icon(x.icon)}</i>`).join('') : ''}</p><span class="nu-l16">${sub}</span></div>`;
    return `<h2 class="nc-name nu-m60">${esc(c.name)}</h2>
      <div class="nc-nums"><p><span class="nu-l16">HP</span><b class="nu-n30">${n.hp}</b>${tri(n.hp, PLAIN.hp)}</p><p><span class="nu-l16">移動速度</span><b class="nu-n30">${n.move}<small>%</small></b>${tri(n.move, PLAIN.move)}</p><p><span class="nu-l16">グラップル</span><b class="nu-n30">${n.grapple}<small>秒</small></b>${tri(n.grapple, PLAIN.grapple, true)}</p></div>
      ${NC.pm(c)}
      <div class="nc-arms">${arm(g, 230, esc(g.cat || ''), G.ui.tipAttr ? G.ui.tipAttr(g) : '', k.atts, CL.pair(c))}${arm(m, 182, esc(catOf(m)), G.ui.tipAttr ? G.ui.tipAttr(m) : '')}</div>
      <div class="nc-sks">${skillRow(k.skill, st, k.lv | 0, key('skill2'))}${skillRow(k.ult, st, k.ulv | 0, key('skill1'))}
        ${CL.pasOf(c).map((p) => `<div class="nc-sk" ${pasTip(p)}>${N.cell({ r: 'common', icon: p.icon, size: 52 })}<div><p class="nc-sk-h"><b class="nu-m22">${esc(p.name)}</b><span>固有</span></p><p class="nc-say">${U.descHTML(p.short)}</p></div></div>`).join('')}</div>
      <div class="nc-kvs"><div class="nc-kv"><span class="nu-l16">秘伝</span><div class="nc-pk">${P.map((pair, t) => `<span>${pair.map((pk) => N.cell({ r: 'common', icon: pk.icon, size: 40, tip: N.tip(pk.name, `秘伝 ${CL.TIER[t]}`, G.NuPick ? G.NuPick.words(pk.desc) : esc(pk.desc)) })).join('')}</span>`).join('')}</div></div>${bagRow(c)}
        <div class="nc-kv nc-fv"><span class="nu-l16">出やすい</span><p class="nc-fav">${esc(c.favName).split('、').map((t) => `<span>${t.replace(/・/g, '$&<wbr>')}</span>`).join('')}</p></div>
        <div class="nc-kv nc-fit"><span class="nu-l16">合う能力</span><p>${c.stars.map((id) => `<span>${esc((G.Inv.starKinds().find((k) => k.id === id) || {}).name || '')}</span>`).join('')}</p></div></div>`;
  };
  // how far this class has been, and what it has cleared
  function record(c) {
    const r = G.save && G.save.data.records.byClass && G.save.data.records.byClass[c.id], R = G.Run; if (!r) return N.chip('最深エリア', '—');
    const cl = r.clears || {}, x = R.topExtra(cl), l = ['easy', 'normal', 'hard'].filter((d) => R.cleared(d, cl)).map((d) => R.DIFFS[d].name).concat(x ? [R.label({ id: 'extra', lv: x })] : []);
    return N.chip('最深エリア', r.bestArea) + (l.length ? N.chip('クリア', esc(l[l.length - 1]), 'nc-clr') : '');
  }
  // (one page of two tabs at the bench: one name, so that the heading, the tabs and the seven stay as they are - ui.js UI.screen)
  const TABS = [['select', 'クラスの選択'], ['tree', 'クラスの強化']];
  NC.tabs = (on) => N.tabs(TABS.map(([id, label]) => ({ id: 'hs-' + id, label, on: id === on })), { keys: ['Q', 'E'] });
  // the seven at the left. note(c): a word at the right of a class's row
  NC.list = (cur, note) => `<div class="nc-list">${CL.LIST.map((c) => N.row({ icon: c.icon, name: c.name, sub: esc(c.role), big: true, on: c.id === cur, i: c.id, val: note ? note(c) : '' })).join('')}</div>`;
  const back = (b) => N.btn({ label: G.Lobby && G.Lobby.active && G.HallUI ? G.HallUI.leaveWord(b) : '戻る', key: 'Esc', id: 'cls-back', tip: 'data-esc' });

  // ---------------- the choice ----------------
  // (opts: as CL.select's - tabs: the bench's two, extra: a further button, cur: the class shown first, goText: what taking it is called)
  NC.select = function (onPick, onBack, opts) {
    opts = opts || {}; const T = G.Lobby && G.Lobby.active && opts.tabs; let cur = (opts.cur && CL.of(opts.cur) && opts.cur) || CL.last();
    const s = UI.screen(N.page({ id: T ? 'nc-bench' : 'nc-select', cls: 'nc-page', title: T ? '' : 'クラスを選択', chips: '<span class="nc-rec"></span>',
      body: `<div class="nc-model"><div class="nc-host"></div></div>${T ? `<div class="nc-tabs">${NC.tabs('select')}</div>` : ''}${NC.list(cur)}<div class="nc-detail"></div>
        <div class="nc-back">${back(onBack)}</div><div class="nu-ops nc-ops">${opts.extra ? N.btn({ label: opts.extra.label, id: 'cls-extra' }) : ''}${N.go({ label: opts.goText ? '決定' : '始める', key: 'Enter', id: 'cls-go' })}</div>`,
      foot: [['W・S・クリック', '選択'], ['ドラッグ', '回す'], ['カーソルを合わせる', 'スキルと秘伝の詳細']] }), 'nu-scr dim');
    const gen = s._gen, list = s.querySelector('.nc-list'), det = s.querySelector('.nc-detail'), host = s.querySelector('.nc-host'), rec = s.querySelector('.nc-rec');
    const show = () => {
      const c = CL.of(cur);
      list.querySelectorAll('.nu-row').forEach((b) => b.classList.toggle('on', b.dataset.i === cur));
      UI.put(det, NC.detailHTML(c)); det.classList.remove('tight', 'low', 'lower', 'least'); if (det.offsetHeight > 822 * N.u()) det.classList.add('tight'); if (det.offsetHeight > 822 * N.u()) det.classList.add('low'); if (det.offsetHeight > 822 * N.u()) det.classList.add('lower'); if (det.offsetHeight > 822 * N.u()) det.classList.add('least'); // (more than stands over the buttons: set closer, then closer still)
      UI.put(rec, record(c)); NC.pics(det); NC.ahead();
      NC.show(cur, host);
    };
    const done = () => window.removeEventListener('keydown', onKey, true);
    const go = () => { done(); CL.remember(cur); G.sfx.ui('select'); onPick(cur); };
    const pick = (id) => { if (id === cur) return; cur = id; G.sfx.ui('click'); show(); };
    const tab = (id) => { if (!T) return; done(); G.sfx.ui('click'); T.go(id, cur); };
    function onKey(e) {
      if (UI.gone(s, gen)) { done(); return; }
      if (e.ctrlKey || e.altKey || e.metaKey || (G.InvUI && G.InvUI.isOpen())) return;
      const ids = CL.LIST.map((c) => c.id), i = ids.indexOf(cur), n = ids.length;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') pick(ids[(i + 1) % n]);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') pick(ids[(i + n - 1) % n]);
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (!e.repeat) go(); }
      else if (T && (e.code === 'KeyQ' || e.code === 'KeyE')) { if (!e.repeat) tab('tree'); }
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }
    window.addEventListener('keydown', onKey, true);
    list.querySelectorAll('.nu-row').forEach((b) => { b.onclick = () => pick(b.dataset.i); b.ondblclick = go; });
    s.querySelectorAll('.nc-tabs .nu-tab').forEach((b) => { b.onclick = () => { if (!b.classList.contains('on')) tab(b.dataset.tab.slice(3)); }; });
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    NC.turn(s.querySelector('.nc-model'));
    s.querySelector('#cls-go').onclick = go;
    s.querySelector('#cls-back').onclick = () => { done(); G.sfx.ui('back'); if (onBack) onBack(); };
    { const x = s.querySelector('#cls-extra'); if (x) x.onclick = () => { done(); G.sfx.ui('open'); opts.extra.onClick(cur); }; }
    show();
    return s;
  };

  // ---------------- a class's branch: what it starts a run with, bought with 功績 (meta.js holds the rules and the prices) ----------------
  const M = () => G.Meta, W = { icon: '🎖️' };
  const RNAME = (r) => (G.RARITY[r] || {}).name || '';
  NC.pts = (n) => `<i class="nc-pt">${N.icon(W.icon, 'm')}</i>${U.fmt(n)}`;
  // a price to press: red where it cannot be paid (pressed all the same: it answers with a sound)
  NC.price = (n, at) => `<button class="nu-btn nc-buy${M().data().pts >= n ? '' : ' poor'}" ${at} data-price="${n}" tabindex="-1">${NC.pts(n)}</button>`;
  NC.undo = (at, t) => `<button class="nu-btn nc-undo" ${at} tabindex="-1">${t || '払い戻す'}</button>`;
  NC.purse = () => { const m = M().data(); return N.chip('功績', NC.pts(m.pts)) + N.chip('累計', U.fmt(m.got)); };

  // Three things stand side by side: the seven, what the one chosen starts with (its slots), and of the slot chosen its steps, the price of
  // the next and the kinds to take it in. The words and the numbers are the chosen slot's only. The parts are the 功績の台's (nuitable.js
  // NT.ladder / NT.deal, css/nui_table.css nb-).
  // o.tabs: the second tab of the hall's bench; o.table: the second page of the 功績の台, back out of it as from the first
  let slotAt = 'gun', had = null; // (the slot chosen, kept from class to class; the steps as last drawn, so that one just bought is seen to light up)
  const SLOT = { gun: ['銃', 'g', '使う銃'], melee: ['近接', 'm', '使う近接武器'], skill: ['スキル', 'lv', '使うスキル'], ult: ['アルティメット', 'u', '使うアルティメット'], armor: ['防具', 'a', ''], optic: ['照準器', '', '装着する照準器'], core: ['属性コア', '', '装着する属性コア'], gren: ['投擲物', '', '持って行く投擲物'] };
  const GP = { g: 'gun', m: 'melee', lv: 'lv', u: 'ult', a: 'armor' };
  NC.tree = function (cls, onBack, o) {
    if (!onBack) { onBack = () => M().openTable(); onBack.mtTable = null; }
    o = o || {}; const MT = M(), HU = G.HallUI, T = HU && G.Lobby && G.Lobby.active && o.tabs, NT = G.NuTable, P2 = !!o.table, c = CL.of(cls);
    const again = () => NC.tree(c.id, onBack, o);
    const m = MT.data(), s0 = m.cls[c.id] || {}, own = s0.k || {}, kit = MT.kitOf(c.id), list = MT.kindList(c.id), TR = MT.TREE[c.id] || MT.TREE.soldier;
    const gun = (id) => G.WEAPON_BY_ID[id], mel = (id) => G.MELEE_BY_ID[id], used = MT.spent({ buy: {}, cls: { [c.id]: s0 } }), st = CL.stats(c);
    const g = MT.baseGrade(c.id, 'gun') + (s0.g | 0), mg = MT.baseGrade(c.id, 'melee') + (s0.m | 0), RN = MT.RAR.map(RNAME);
    const kinds = (t) => list.filter((x) => x.t === t), slots = Object.keys(SLOT).filter((t) => t === 'armor' || kinds(t).length > (/^(optic|core|gren)$/.test(t) ? 1 : 0));
    if (!slots.includes(slotAt)) slotAt = slots[0];

    // the grades: k (as meta.js keeps them): names, their rarities, how many are reached, how many of those come with the class, their prices
    const grade = (k) => { const b = k === 'g' ? MT.baseGrade(c.id, 'gun') : k === 'm' ? MT.baseGrade(c.id, 'melee') : 0, p = MT.PRICE[GP[k]];
      return { k, names: k === 'lv' || k === 'u' ? ['Lv1', 'Lv2', 'Lv3'] : k === 'a' ? ['なし', RNAME('common'), RNAME('uncommon')] : RN, cls: k === 'lv' || k === 'u' ? [] : (k === 'a' ? ['common', 'common', 'uncommon'] : MT.RAR).map(N.r), free: b + 1, n: b + 1 + Math.min(MT.gradeMax(c.id, k), s0[k] | 0), price: (i) => p[Math.min(p.length - 1, i - 1)], next: MT.nextGrade(c.id, k) }; };
    const can = (q) => !!(q && q.next && m.pts >= q.next.price);
    const now = { id: c.id }; for (const k of Object.keys(GP)) now[k] = s0[k] | 0;
    const up = had && had.id === c.id && document.querySelector('#screens .nc-tree') ? Object.keys(GP).find((k) => now[k] > had[k]) : ''; had = now;

    // one kind of a sort: is it mine, the one carried, can it be carried at this grade
    const isOn = (x) => (x.t === 'gun' ? (x.base ? !kit.gunKind || kit.gunKind === x.key : kit.gunKind === x.key) : x.t === 'melee' ? (x.base ? !kit.meleeKind || kit.meleeKind === x.key : kit.meleeKind === x.key) : x.t === 'skill' ? kit.skill === x.id : x.t === 'ult' ? kit.ult === x.id : x.t === 'core' ? kit.atts.core === x.id : x.t === 'gren' ? (x.id ? !!kit.gren && kit.gren.id === x.id : !kit.gren) : (kit.atts.optic || null) === (x.id || null));
    const isMine = (x) => !!(x.base || x.free || own[x.key]);
    // what a kind is now: d (null: none), name, sub, tip; able: it can be carried, need: what it waits for
    const NONE = { optic: '照準器なし', core: 'なし', gren: '追加なし' };
    const what = (x) => {
      if (x.t === 'gun' || x.t === 'melee') { const gg = x.t === 'gun' ? g : mg, by = x.t === 'gun' ? gun : mel, id = MT.pieceAt(x, gg), d0 = by(id || x.r.find(Boolean)), d = id ? G.armAt(d0, MT.raised(d0, gg)) : d0; return { d, name: d.name, sub: esc(x.name), able: !!id, need: id ? '' : `${RNAME(MT.RAR[x.r.findIndex(Boolean)])}以上`, tip: UI.tipAttr ? UI.tipAttr(d) : '' }; }
      if (x.t === 'skill' || x.t === 'ult') { const d = skDef(x.id); return { d, name: d.name, sub: firstOf(d), able: true, need: '', tip: skillTip(x.id, st) }; }
      const d = x.id ? (x.t === 'gren' ? G.ITEM_BY_ID : G.ATT_BY_ID)[x.id] : null, fit = x.t !== 'optic' || !x.id || G.attOk(d, gun(kit.gun));
      return { d, name: d ? d.name : NONE[x.t], sub: '', able: true, no: !fit, need: fit ? '' : '今の銃には装着不可', tip: d && UI.tipAttr ? UI.tipAttr(d) : '' };
    };
    const pic = (t, d, w, h, atts) => (d && (t === 'gun' || t === 'melee') ? NC.arm(d, w, h, atts || {}, 0.5) : N.cell({ r: d ? d.rarity : 'common', html: d ? null : '<u class="nc-none"></u>', icon: d && d.icon, size: Math.min(h, 96) >= 96 ? 96 : 52 }));

    // ---- the slots: what is carried in each, its steps ----
    const kg = G.armAt(gun(kit.gun), kit.gunRar), km = G.armAt(mel(kit.melee), kit.meleeRar), ar = MT.ARMOR_R[s0.a | 0], mat = G.ARMOR_MAT_BY_ID[TR.armor].name;
    const at = (t) => kinds(t).find(isOn) || kinds(t)[0];
    const carried = (t) => {
      if (t === 'gun') return { d: kg, name: kg.name, n: c.two ? 2 : 0, sub: kg.cat || '' }; if (t === 'melee') return { d: km, name: km.name, sub: catOf(km) };
      if (t === 'armor') { const d = G.ARMOR_BY_ID[kit.armor[1] || kit.armor[0]]; return { d: d || null, name: ar ? `${mat}の防具一式` : 'なし', sub: '' }; }
      const x = at(t), w = what(x); return { x, d: w.d, name: w.name, n: t === 'gren' && x.id ? kit.gren.n : 0, sub: '' };
    };
    const slot = (t) => { const w = carried(t), k = SLOT[t][1], q = k && grade(k);
      return `<button class="nb-sl${t === slotAt ? ' on' : ''}${can(q) ? ' can' : ''}${w.d ? '' : ' none'}" data-sl="${t}" tabindex="-1">${N.LAMP}<span class="nb-slp">${pic(t, w.d, 104, 56)}</span><span class="nb-slw"><small>${SLOT[t][0]}</small><b>${esc(w.name)}${t === 'gun' ? CL.pair(c) : ''}</b>${q ? `<span class="nb-tk">${q.names.map((x, i) => `<s class="${i < q.n ? 'on' : i === q.n ? 'nx' : ''}${i === q.n - 1 && up === k ? ' lit' : ''}"></s>`).join('')}</span>` : ''}</span></button>`; };

    // ---- the slot chosen ----
    const t = slotAt, w = carried(t), q = SLOT[t][1] && grade(SLOT[t][1]), f = (t === 'skill' || t === 'ult') && facts(w.d.id, st);
    const say = f ? `<p class="nb-say">${f.desc}</p><p class="nb-cd"><span>${w.d.own ? '消費' : 'クールタイム'}</span><b>${w.d.own ? G.ownCost(w.d) : f.cd}</b></p>` : t === 'armor' || !w.d ? '' : w.sub ? `<p class="nb-say">${esc(w.sub)}</p>` : `<p class="nb-say">${U.descHTML(w.d.desc || '')}</p>`;
    // the kinds to take: a press on one that is mine takes it
    const kind = (x) => { const y = what(x), mine = isMine(x), on = isOn(x), arm = x.t === 'gun' || x.t === 'melee', big = arm || (!f && kinds(x.t).length <= 4);
      return `<div class="nb-kd k-${x.t}${big ? ' arm' : ''}${on ? ' on' : mine && y.able ? ' can' : ''}${mine ? '' : ' shut'}${y.able && !y.no ? '' : ' off'} ${N.r(y.d ? y.d.rarity : 'common')}"${mine && y.able && !on ? ` data-pick="${x.t}" data-k="${x.key || ''}"` : ''} ${y.tip}>${N.LAMP}<div class="nb-kp">${arm ? pic(x.t, y.d, 290, 92) : pic(x.t, y.d, 0, big ? 96 : 52)}</div><div class="nb-kw"><b>${esc(y.name)}${x.t === 'gun' ? CL.pair(c) : ''}</b>${y.sub ? `<p>${y.sub}</p>` : ''}</div>
        <div class="nb-ka">${on ? '<b class="nu-gold">使用中</b>' : mine && y.able && !y.no ? '<b class="nb-use">使う</b>' : ''}${mine ? '' : NC.price(MT.kindPrice(c.id, x.key), `data-buyk="${x.key}"`)}${y.need ? `<span class="nc-need">${y.need}</span>` : ''}${!x.base && own[x.key] ? NC.undo(`data-refk="${x.key}"`) : ''}</div></div>`; };
    const l = t === 'armor' ? [] : kinds(t), pieces = t === 'armor' ? G.ARMOR_SLOTS.map((z) => G.ARMOR_BY_ID[`ar_${z.id}_${TR.armor}_${ar || 'common'}`]).filter(Boolean) : [];
    const under = l.length > 1 || /^(gun|melee)$/.test(t) ? `<div class="nb-ks"><div class="nu-hd">${SLOT[t][2]}</div><div class="nb-kg n${l.length > 4 ? 4 : l.length === 1 ? 3 : l.length}${l.length > 4 ? ' two' : ''}" data-t="${t}">${l.map(kind).join('')}</div></div>`
      : pieces.length ? `<div class="nb-ks"><div class="nu-hd">${mat}の防具一式</div><div class="nb-kg n5">${pieces.map((d) => `<div class="nb-kd k-armor${ar ? '' : ' shut'} ${N.r(d.rarity)}" ${UI.tipAttr ? UI.tipAttr(d) : ''}><div class="nb-kp">${N.cell({ r: d.rarity, icon: d.icon, size: 96 })}</div><div class="nb-kw"><b>${esc(d.name)}</b><p>${esc(G.ARMOR_SLOT_BY_ID[d.slot].name)}</p></div></div>`).join('')}</div></div>` : '';
    const one = `<div class="nb-one cls${q ? '' : ' flat'}" data-id="${t}"><div class="nb-nm">${t === 'armor' && !ar ? '防具なし' : esc(w.name)}${w.n ? `<small>×${w.n}</small>` : ''}</div>${say}
        ${q ? NT.ladder(Object.assign({ lit: up === q.k, undo: `data-gr="${q.k}"` }, q, { names: q.names.map((x) => `<u>${esc(x)}</u>`) })) + NT.deal({ price: q.next && q.next.price, buy: `data-g="${q.k}"` }) : ''}${under}</div>`;
    const icon = t === 'armor' ? (w.d || pieces[0] || {}).icon : w.d && w.d.icon;
    const art = `<div class="nb-art cls${w.d ? ' own on' : ''}${icon ? '' : ' bare'} ${N.r(w.d ? w.d.rarity : 'common')}" style="--hc:var(--rc);--k:${w.d ? 0.6 : 0}"><u class="nb-glow"></u>${t === 'gun' || t === 'melee' ? `<div class="nb-big">${NC.arm(w.d, 400, 190, t === 'gun' ? kit.atts : {}, 0.5)}</div>` : !icon ? '' : f ? N.emblem(icon, { size: 224, tone: 'gold' }) : `<i class="nb-th">${N.icon(icon, '')}</i>`}<u class="nb-floor"></u></div>`;
    const word = (x) => { const n = MT.spent({ buy: {}, cls: { [x.id]: m.cls[x.id] || {} } }); return n ? NC.pts(n) : ''; };
    const s = UI.screen(N.page({ id: T ? 'nc-bench' : 'nc-tree', cls: 'nc-page nc-tree nb-top', title: T ? '' : P2 ? '功績の台' : 'クラスの強化', chips: NC.purse(),
      body: `${T ? `<div class="nc-tabs">${NC.tabs('tree')}</div>` : P2 ? NT.tabs('cls') : ''}${NC.list(c.id, word)}<div class="nb-slots">${slots.map(slot).join('')}</div>${art}${one}
        <div class="nc-back">${N.btn({ label: HU ? HU.leaveWord(onBack) : '戻る', key: 'Esc', id: 'mc-back', tip: 'data-esc' })}</div>
        <div class="nu-ops nc-ops">${N.btn({ label: `${c.name}の強化を払い戻す`, id: 'mc-all', off: !used })}${P2 ? '' : N.btn({ label: '功績の台', id: 'mc-table' })}</div>`,
      foot: [['W・S', 'クラス'], ['A・D', '項目'], ['カーソルを合わせる', '詳細']] }), 'nu-scr dim');
    N.bake(s);
    const gen = s._gen, sfx = (k) => G.sfx.ui(k), done = () => window.removeEventListener('keydown', onKey, true);
    const on1 = (q, f) => s.querySelectorAll(q).forEach((b) => { b.onclick = (e) => { e.stopPropagation(); f(b); }; });
    const buy = (b, w) => { if (MT.buy(w)) { sfx('buy'); again(); } else { sfx('deny'); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); } };
    on1('[data-pick]', (b) => { MT.choose(c.id, b.dataset.pick, b.dataset.k || null); sfx('select'); again(); });
    on1('[data-g]', (b) => buy(b, { cls: c.id, grade: b.dataset.g }));
    on1('[data-buyk]', (b) => buy(b, { cls: c.id, kind: b.dataset.buyk }));
    on1('[data-gr]', (b) => { if (MT.refund({ cls: c.id, grade: b.dataset.gr })) sfx('click'); again(); });
    on1('[data-refk]', (b) => { if (MT.refund({ cls: c.id, kind: b.dataset.refk })) sfx('click'); again(); });
    const slotTo = (k) => { if (!k || k === slotAt) return; slotAt = k; sfx('select'); again(); };
    on1('[data-sl]', (b) => slotTo(b.dataset.sl));
    const go = (id) => { if (id === c.id) return; done(); sfx('click'); NC.tree(id, onBack, o); }, ids = CL.LIST.map((x) => x.id);
    s.querySelectorAll('.nc-list .nu-row').forEach((b) => { b.onclick = () => go(b.dataset.i); });
    const tab = () => { if (T) { done(); sfx('click'); T.go('select', c.id); } };
    s.querySelectorAll('.nc-tabs .nu-tab').forEach((b) => { b.onclick = () => { if (!b.classList.contains('on')) tab(); }; });
    function onKey(e) {
      if (UI.gone(s, gen)) { done(); return; }
      if (e.ctrlKey || e.altKey || e.metaKey) return; const i = ids.indexOf(c.id), n = ids.length;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') go(ids[(i + 1) % n]); else if (e.code === 'ArrowUp' || e.code === 'KeyW') go(ids[(i + n - 1) % n]);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'ArrowLeft' || e.code === 'KeyA') { const z = slots.length, d = /Right|D$/.test(e.code) ? 1 : z - 1; slotTo(slots[(slots.indexOf(slotAt) + d) % z]); }
      else if (T && !e.repeat && (e.code === 'KeyQ' || e.code === 'KeyE')) tab(); else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }
    window.addEventListener('keydown', onKey, true);
    s.onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
    s.querySelector('#mc-all').onclick = () => { sfx('click'); done(); UI.choice(`${c.name}の強化を払い戻しますか？`, '功績は全額戻ります。', [{ icon: '↺', label: '払い戻す', onPick: () => { MT.refundAll(c.id); sfx('click'); again(); } }, { icon: '↩', label: 'キャンセル', onPick: () => again() }], () => again()); };
    NT.cls = c.id;
    if (P2) { NT.wireTabs(s, () => { sfx('click'); done(); MT.openTable(onBack); }); } else s.querySelector('#mc-table').onclick = () => { sfx('click'); done(); if ('mtTable' in onBack) onBack(); else MT.openTable(onBack); };
    s.querySelector('#mc-back').onclick = () => { sfx('back'); done(); onBack(); };
    if (up) { const a = s.querySelector('.nb-art'); a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop'); }
    NC.pics(s);
    if (MT.onChange) try { MT.onChange(c.id); } catch (e) { console.error(e); }
    return s;
  };
})();
