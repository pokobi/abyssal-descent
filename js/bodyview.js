'use strict';
// The body in the bag (PC, js/invui.js): the figure of your class in what is worn, its gun in its hands and the other on its back, seen
// large from the belt up, and the guns' stills on the bag's squares. Both are drawn by the game's own renderer into targets of their own
// (no WebGL context, no light and no thing in the game's scene) and read back through a pixel buffer onto plain 2D canvases.
// A picture is a sum: the same view drawn over and over, the lights and the lens moved a little each time (soft shadows, the dark of the
// folds, clean edges), a few passes a frame. It is drawn again only when what is worn or held has changed.
//   BV.ok()  BV.mount(box)  BV.sync({ u })  BV.run(on)  BV.stageUp()  BV.early(ms)  BV.prepare()  BV.ease()  BV.gunHTML(o)  BV.fill(root)  BV.info()  BV.kitOf(P)  BV.dispose()
//   BV.onPut(key), BV.wear(w): null, or a function given from outside. None of them throws: what fails is told once, and ok() turns false
(function () {
  const BV = (G.BodyView = { onPut: null, wear: null });
  const D = Math.PI / 180, PPB = 0x88EB, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const ksm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // the box on the page (design px), the part of it that is drawn, where the eyes and the belt come to stand in it
  const BOX = [790, 1080], TOP = 134, END = 1006, EYES = [275, 271], BELT = [302, 961];
  // passes a picture is made of, and after which of them it is put on the page
  const PASSES = 32, SHOW = [8, 32], GUN_PASSES = 8;

  // ---- whether it can draw at all ----
  let lost = false, fails = 0, told = false, hooked = null;
  const fail = (what, e) => { fails++; if (!told) { told = true; console.warn('bodyview: ' + what, e); } };
  function live() {
    const R = G.renderer; if (!R || !G.StatusUI || !G.StatusUI.lend) return null;
    if (hooked !== R) {
      hooked = R; lost = false;
      R.domElement.addEventListener('webglcontextlost', () => { lost = true; try { forget(); } catch (e) { /* gone with the context */ } });
      R.domElement.addEventListener('webglcontextrestored', () => { lost = false; });
    }
    return lost || R.getContext().isContextLost() ? null : R;
  }
  BV.ok = () => { try { return (!window.G_MOBILE || !!G.SP) && fails < 3 && !!live() && !!(G.avatar && G.avatar.buildFigure && G.weapons && G.weapons.mats && G.renderer.capabilities.isWebGL2); } catch (e) { return false; } };

  // ---- what is worn and held ----
  // (a part of the class's own kit, '~k', looks as the one it is made after: data_weapons.js)
  const clean = (a) => { const o = {}; for (const k of Object.keys(a || {}).sort()) if (a[k]) o[k] = String(a[k]).replace(/~k$/, ''); return o; };
  const tag = (a) => { let s = ''; for (const k in a) s += (s ? ',' : '') + k + ':' + a[k]; return s; };
  const wearOf = (w) => { if (!w || typeof BV.wear !== 'function') return 0; let v = null; try { v = BV.wear(w); } catch (e) { v = null; } return typeof v === 'number' && v > 0 ? Math.round(Math.min(1, v) * 8) : 0; };
  const SHIELD = { buckler: 1, tower: 1, mace: 1, flange: 1, mstar: 1, silvermace: 1, crozier: 1 };
  BV.kitOf = (P) => {
    const one = (w) => (w && w.def ? { id: w.def.id, atts: clean(w.atts), wear: wearOf(w) } : null);
    const L = (P && P.weapons) || [], h = (P && P.weapon) || L.find(Boolean) || null, b = L.find((w) => w && w !== h) || null, m = P && P.melee && P.melee.def, s = !!(m && SHIELD[m.model]);
    const l = h && G.Dual && G.Dual.can(P) && P === G.player && G.Dual.cuts() ? G.Dual.left() : null, b2 = l && !l.twinOf ? L.find((w) => w && w !== h && w !== l) || null : b;   // (突撃兵: a gun in each hand)
    return { cls: (P && P.cls) || 'soldier', code: G.ArmorLook ? G.ArmorLook.code(P && P.equip) : '-----', hand: one(h), two: one(l), back: one(l ? b2 : b), shield: s ? m.id : null, blade: !h && m && !s ? m.id : null };
  };
  const gunTag = (g) => (g ? g.id + '(' + tag(g.atts) + ')' + (g.wear ? 'w' + g.wear : '') : '-');
  const kitTag = (k) => [k.cls, k.code, gunTag(k.hand) + (k.two ? '&' + gunTag(k.two) : ''), gunTag(k.back), k.shield || '-', k.blade || '-'].join('|');

  // ---- materials: what belongs to the game is never coloured, a copy is. One copy for each look there is: the same parts of two guns share
  // it, and their number comes to an end (none is let go: a shader no material uses any more would have to be made again) ----
  const POOL = new Map(), id = (t) => (t ? t.uuid : '');
  const plainHook = THREE.Material.prototype.onBeforeCompile;
  function own(m, how, tune) {
    if (!m || !m.color || m.isShaderMaterial) return m;
    const dress = m.userData && m.userData.handDress, hook = !dress && m.onBeforeCompile !== plainHook;
    const k = [how, m.type, m.color.getHex(), m.roughness, m.metalness, id(m.map), id(m.normalMap), id(m.roughnessMap), id(m.metalnessMap), m.emissive ? m.emissive.getHex() + ':' + m.emissiveIntensity : '', m.transparent ? m.opacity : 1, m.side, m.vertexColors, m.normalScale ? m.normalScale.x : '', m.envMapIntensity, m.blending, m.depthWrite, dress || '', hook ? m.uuid : ''].join('|');
    let c = POOL.get(k);
    if (!c) {
      const ud = m.userData; m.userData = {}; try { c = m.clone(); } finally { m.userData = ud; }
      // (the seams and stitches of a glove are drawn by its shader, which a copy does not take over: hand.js)
      if (dress && G.GFX.Hand && G.GFX.Hand.dress) G.GFX.Hand.dress(c, dress);
      else if (hook) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; }
      if (tune) tune(c); POOL.set(k, c);
    }
    return c;
  }
  // (a weapon used up: its metal dull and dark, rust in its colour)
  const RUST = new THREE.Color(0x4a3426);
  const worn = (n) => (c) => { const t = n / 8; if (c.metalness > 0.2) { c.color.lerp(RUST, 0.55 * t); c.roughness = Math.min(1, c.roughness + 0.35 * t); c.metalness *= 1 - 0.4 * t; } else c.color.multiplyScalar(1 - 0.3 * t); };

  // ---- the stage: its own scene and lights, and the targets ----
  // a warm lamp up left in front, a cold edge behind right with a weak warm one behind left, the round dim light of a vault whose way changes
  // each pass. All three throw shadows. The guns' stills stand in the same lights at other strengths, so that no shader is made twice
  const LIT = {
    body: { hemi: 0.12, up: 0xc8ccd4, dn: 0x4a3a2a, key: { c: 0xffd9ae, i: 9.6, at: [-1.9, 4.2, 2.4], r: 0.45, angle: 17.5, to: [0, 1.4, 0] }, rim: { c: 0x9dbcf0, i: 18, at: [2.6, 2.5, -2.9], r: 0.3 }, rim2: { c: 0xffc890, i: 7, at: [-2.8, 2.2, -2.6], r: 0.3 }, sky: { up: 0xbfc4cc, dn: 0x6a5138, i: 1.8 }, mid: [0, 1.25, 0], half: 0.95, E: 1, S: 0.88 },
    gun: { hemi: 1.7, up: 0xd8d4cc, dn: 0x3a342c, key: { c: 0xffe8d0, i: 3.4, at: [2.6, 3.9, 3.9], r: 0.5, angle: 24, to: [0, 0, 0] }, rim: { c: 0x9fb4e8, i: 2.4, at: [-3, 1.5, -2.5], r: 0.4 }, sky: { up: 0xffffff, dn: 0xffffff, i: 0.9, at: [0, 0.5, 4], r: 0.8 }, mid: [0, 0, 0], half: 0.7, E: 1.15, S: 1 },
  };
  LIT.melee = Object.assign({}, LIT.gun, { E: 0.85 });
  let ST = null, ENV = null, usedAt = 0;
  // what the metal mirrors: a dark warm vault, a lamp up left, a cold pane behind right
  function envMap(R) {
    if (ENV) return ENV;
    const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(R);
    const pane = (w, h, c, at, k) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); o.material.color.multiplyScalar(k); o.position.set(at[0], at[1], at[2]); o.lookAt(0, 0, 0); s.add(o); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), new THREE.MeshBasicMaterial({ color: 0x3a352e, side: THREE.BackSide })));
    pane(5, 5, 0xffe6c4, [-5, 6, 5], 3); pane(3, 7, 0xa8c0e8, [7, 3, -5], 2.2); pane(6, 2, 0xd8c8b0, [3, 0, 8], 0.7);
    G.StatusUI.lend((r) => { r.toneMapping = THREE.NoToneMapping; ENV = pm.fromScene(s, 0.03).texture; }); pm.dispose();
    s.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return ENV;
  }
  const SEE = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  // the film: the sum divided by its passes, ACES' curve, then the picture's own light and its melting edges (body) or the clear light
  // of a thing laid out to be looked at (gun). Written top row first and not multiplied by its alpha, as a canvas takes it
  const FILM = `uniform sampler2D t; uniform float n, E, S, brow; uniform vec4 box; uniform vec2 eye; uniform vec2 px; uniform int kind; varying vec2 vU;
    float ac(float x){ x = max(0., x); return pow(min(1., (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)), .4545); }
    float al(vec2 p){ return (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) ? 0. : min(1., texture2D(t, p).a / n); }
    float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float edge(vec2 p, vec2 d){ float s = 0.; for (int i = 0; i < 4; i++) { vec2 o = px * (vec2(float(i - (i / 2) * 2), float(i / 2)) * 1.4 - .7); s += clamp(al(p + o) - al(p + o - d), 0., 1.); } return s * .25; }
    void main(){
      vec2 p = vec2(vU.x, 1. - vU.y); vec4 c = texture2D(t, p) / n; float a = min(1., c.a); if (a < .002) { gl_FragColor = vec4(0.); return; }
      vec3 v = c.rgb / a * E; float l = dot(v, vec3(.2126, .7152, .0722)); v = l + (v - l) * S; v = vec3(ac(v.r), ac(v.g), ac(v.b));
      if (kind == 0) {
        vec2 q = box.xy + vec2(vU.x, vU.y) * box.zw;
        v = (v * 1.2 - .5) * 1.04 + .5;
        vec2 f = q - eye, e = (f + vec2(3., 5.)) / vec2(108., 124.); float m = 1. - smoothstep(.68, 1., length(e)); m *= smoothstep(-80., -14., f.y) * mix(1., .94, smoothstep(-19., 21., f.y)) * (1. - smoothstep(21., 108., f.y));
        v *= 1. - brow * m;
        a *= mix(.06, 1., clamp(q.x / 120., 0., 1.)) * (1. - smoothstep(730., 788., q.x));
        a *= q.y < 962. ? mix(1., .72, clamp((q.y - 850.) / 112., 0., 1.)) : q.y < 976. ? mix(.72, .24, (q.y - 962.) / 14.) : mix(.24, 0., clamp((q.y - 976.) / 30., 0., 1.));
      } else {
        v = pow(clamp(v, 0., 1.), vec3(.8)); l = dot(v, vec3(.3, .59, .11)); v = l + (v - l) * .74; v = (v - .42) * 1.12 + .42;
        v = mix(v, .71 + (v - .71) * .45, step(.71, v));
        v += edge(p, vec2(1., -1.) * px * 1.2) * vec3(1., .8, .52) * .6 + edge(p, vec2(-1., -.5) * px * 1.2) * vec3(.55, .62, .75) * .18;
      }
      gl_FragColor = vec4(clamp(v + (h21(gl_FragCoord.xy) - .5) / 255., 0., 1.), a);
    }`;
  function stage() {
    const R = live(); if (!R) throw new Error('no renderer');
    if (!ST) {
      const sc = new THREE.Scene(), turn = new THREE.Group(), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
      const sun = () => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.5; l.shadow.camera.far = 8; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.012; sc.add(l, l.target); return l; };
      const key = new THREE.SpotLight(0xffffff, 1, 0, 0.3, 1, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 1; key.shadow.camera.far = 9; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012;
      sc.add(turn, hemi, key, key.target);
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
      const add = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: SEE, fragmentShader: 'uniform sampler2D t; varying vec2 vU; void main(){ vec4 c = texture2D(t, vU); gl_FragColor = vec4(min(c.rgb, vec3(12.)), c.a); }', depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
      const film = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, n: { value: 1 }, E: { value: 1 }, S: { value: 1 }, brow: { value: 0 }, box: { value: new THREE.Vector4(0, 0, 1, 1) }, eye: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2(1, 1) }, kind: { value: 0 } }, vertexShader: SEE, fragmentShader: FILM, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
      const gcam = new THREE.PerspectiveCamera(16, 1, 0.5, 20); gcam.position.set(0, 0, 4.2); gcam.lookAt(0, 0, 0);
      ST = { gcam, sc, turn, hemi, key, rim: sun(), sky: sun(), quad, qs, qc, add, film, cam: new THREE.PerspectiveCamera(24, 1, 0.1, 30), rts: {} };
    }
    ST.sc.environment = envMap(R);
    return ST;
  }
  // the targets of a view w x h: what one pass is drawn into, the sum (float: a half float has no room for so many), the finished film
  function targets(name, w, h) {
    let T = ST.rts[name]; if (T && T.w === w && T.h === h) return T;
    if (T) freeRT(T);
    const gl = G.renderer.getContext(), fl = !!gl.getExtension('EXT_float_blend') && !!gl.getExtension('EXT_color_buffer_float'), mk = (type, depthBuffer) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    T = ST.rts[name] = { w, h, one: mk(THREE.HalfFloatType, true), sum: mk(fl ? THREE.FloatType : THREE.HalfFloatType, false), out: mk(THREE.UnsignedByteType, false) };
    return T;
  }
  const freeRT = (T) => { T.one.dispose(); T.sum.dispose(); T.out.dispose(); };
  // the targets and the shadow maps let go (not used for a while)
  function free() {
    if (!ST) return; for (const k in ST.rts) freeRT(ST.rts[k]); ST.rts = {};
    for (const l of [ST.key, ST.rim, ST.sky]) if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; }
  }
  const h2 = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const _p = V(), _x = V(), _y = V(), _z = V();
  // a light moved about on a disc across its way, for pass i
  function jog(l, o, i, mid) {
    const a = h2(i, 2) * 6.2832, r = Math.sqrt(h2(i, 3)) * o.r; _p.set(o.at[0], o.at[1], o.at[2]); _z.copy(_p).normalize(); _x.set(0, 1, 0).cross(_z).normalize(); _y.crossVectors(_z, _x);
    l.position.copy(_p).addScaledVector(_x, Math.cos(a) * r).addScaledVector(_y, Math.sin(a) * r); l.target.position.set(mid[0], mid[1], mid[2]);
  }
  function light(L, i) {
    const { hemi, key, rim, sky } = ST; hemi.color.set(L.up); hemi.groundColor.set(L.dn); hemi.intensity = L.hemi;
    jog(key, L.key, i, L.key.to); key.color.set(L.key.c); key.intensity = L.key.i; key.angle = L.key.angle * D;
    const r = L.rim2 && i % 2 === 0 ? L.rim2 : L.rim; jog(rim, r, i, [0, 1, 0]); rim.color.set(r.c); rim.intensity = r.i;
    if (L.sky.at) { jog(sky, L.sky, i, L.mid); sky.color.set(L.sky.up); }
    else { const y = -0.45 + 1.4 * h2(i, 5), a = h2(i, 7) * 6.2832, q = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))); sky.position.set(Math.cos(a) * q * 4, L.mid[1] + y * 4, Math.sin(a) * q * 4); sky.target.position.set(L.mid[0], L.mid[1], L.mid[2]); sky.color.set(L.sky.dn).lerp(_up.set(L.sky.up), clamp((y + 0.35) / 0.8, 0, 1)); }
    sky.intensity = L.sky.i; if (L.sky.at) rim.target.position.set(0, 0, 0);
    for (const l of [rim, sky]) { const c = l.shadow.camera; if (c.right !== L.half) { c.left = c.bottom = -L.half; c.right = c.top = L.half; c.updateProjectionMatrix(); } }
  }
  const _up = new THREE.Color();
  // the renderer lent, its shadows on (whatever the game has set is put back; the kind of its shadow maps is left as it is)
  const lend = (fn) => G.StatusUI.lend((R) => {
    const sm = R.shadowMap, e = sm.enabled, a = sm.autoUpdate;
    try { sm.enabled = true; sm.autoUpdate = true; R.toneMapping = THREE.NoToneMapping; return fn(R); } finally { sm.enabled = e; sm.autoUpdate = a; }
  });
  // one more pass of a view: { T, L, cam, full: [w, h], off: [x, y] } (the whole picture's size and which part of it is drawn), i from 1
  function pass(vw, i) {
    const S = ST, T = vw.T, c = vw.cam; light(vw.L, i);
    c.setViewOffset(vw.full[0], vw.full[1], vw.off[0] + h2(i, 2) - 0.5, vw.off[1] + h2(i, 3) - 0.5, T.w, T.h);
    lend((R) => {
      R.autoClear = false; if (i === 1) { R.setRenderTarget(T.sum); R.clear(); }
      R.setRenderTarget(T.one); R.clear(); R.render(S.sc, c);
      S.quad.material = S.add; S.add.uniforms.t.value = T.one.texture; R.setRenderTarget(T.sum); R.render(S.qs, S.qc);
    });
    usedAt = performance.now();
  }
  function develop(vw, n) {
    const S = ST, T = vw.T, u = S.film.uniforms; u.t.value = T.sum.texture; u.n.value = n; u.E.value = vw.L.E; u.S.value = vw.L.S; u.kind.value = vw.L.sky.at ? 1 : 0; u.brow.value = vw.brow || 0; u.px.value.set(1 / T.w, 1 / T.h);
    u.box.value.set(0, TOP, BOX[0], END - TOP); if (vw.eye) u.eye.value.set(vw.eye[0], vw.eye[1]);
    lend((R) => { R.autoClear = false; S.quad.material = S.film; R.setRenderTarget(T.out); R.render(S.qs, S.qc); });
  }
  // ---- the film read back without waiting for the GPU: copied into a pixel buffer, taken from it once a fence says it is there ----
  const READS = [];
  function read(vw, done) {
    const T = vw.T, R = G.renderer, gl = R.getContext(), n = T.w * T.h * 4;
    lend((R2) => {
      R2.setRenderTarget(T.out); R2.state.bindFramebuffer(gl.FRAMEBUFFER, R2.properties.get(T.out).__webglFramebuffer);
      const pbo = gl.createBuffer(); gl.bindBuffer(PPB, pbo); gl.bufferData(PPB, n, gl.STREAM_READ); gl.readPixels(0, 0, T.w, T.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(PPB, null);
      READS.push({ pbo, fence: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), w: T.w, h: T.h, done }); gl.flush();
    });
  }
  function reads() {
    const gl = G.renderer.getContext();
    while (READS.length && gl.getSyncParameter(READS[0].fence, gl.SYNC_STATUS) === gl.SIGNALED) {
      const q = READS.shift(), im = new ImageData(q.w, q.h); gl.deleteSync(q.fence);
      gl.bindBuffer(PPB, q.pbo); gl.getBufferSubData(PPB, 0, new Uint8Array(im.data.buffer)); gl.bindBuffer(PPB, null); gl.deleteBuffer(q.pbo); q.done(im);
    }
  }
  function dropReads() { const l = READS.splice(0); if (!live()) return; const gl = G.renderer.getContext(); for (const q of l) { gl.deleteSync(q.fence); gl.deleteBuffer(q.pbo); } }
  // the shaders of what stands on the stage made ahead of its first pass, on the driver's own threads: true once they are there
  function compile(vw) { light(vw.L, 1); lend((R) => { R.setRenderTarget(vw.T.one); R.compile(ST.sc, vw.cam); }); }
  // (its own only: behind an area's black the area's are being made at the same time, hundreds of them)
  const linked = (root) => {
    const R = G.renderer; let ok = true;
    root.traverse((o) => { if (!ok || !o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const p = m && R.properties.get(m).currentProgram; if (p && p.isReady && !p.isReady()) ok = false; } });
    return ok;
  };

  // ---- the head: the man of the class (avatar.js MEN), carved finely for the close view ----
  const manOf = (cls) => G.avatar.Men.of(cls);
  // how much light a face is given on top of the lamps', [bare, in a helm or a hood, under a brim]: it falls from one side (the lamp's: -x), the far
  // side sinks away; under a brim all from the forehead to the top of the cheeks lies in shade, and only the near cheek, the bridge of the
  // nose and the chin come out of it
  const shade = (x, y, nx, ny, nq, P) => {
    const t = -0.74 * nx + 0.36 * ny + 0.57 * nq, far = ksm(-0.012, 0.05, x), up = ksm(0.1, 0.127, y) * (1 - 0.6 * ksm(0.0085, 0.004, Math.abs(x)) * ksm(0.136, 0.124, y)), near = ksm(0.02, -0.014, x), q = P.lit, w = Math.min(1, 1 / q);
    return [(0.22 * q + 0.62 * ksm(-0.15, 0.85, t)) * (1 - 0.4 * w * far) * q, (0.09 * q + 0.91 * ksm(0.05, 0.8, t)) * (0.22 * q + 0.78 * near) * (1 - 0.86 * w * up) * q, (0.13 * q + 0.67 * ksm(-0.05, 0.85, t)) * (0.5 + 0.5 * near) * (1 - 0.6 * w * up) * q];
  };
  // the heads carved so far, one for each class: the face finely, the rest of the head coarser (a breath between, while it is made)
  const HEADS = {};
  function* carve(cls) {
    if (HEADS[cls]) return HEADS[cls];
    const M = G.avatar.Men, P = manOf(cls), S = G.GFX && G.GFX.S; if (!S || !S.meshG) return (HEADS[cls] = { none: true });
    const geos = yield* M.carve(cls, [P.long ? [[-0.064, -0.104, 0.034], [0.064, 0.16, 0.17], 0.0016] : [[-0.066, 0.02, 0.045], [0.066, 0.16, 0.136], 0.0013], [[-0.105, -0.15, -0.125], [0.105, 0.25, P.long ? 0.17 : 0.114], P.sty ? 0.0024 : 0.0034]], shade);
    return (HEADS[cls] = { geos, eyes: M.eyesGeo(P, 34, 40, [[0.6, 0.8], [0.16, 0.5], [0.36, 0.75]]) });
  }

  // ---- the figure: one, of the class you are; the armour put on it as it is worn. Its materials are its own (avatar.js), changed freely ----
  let FIG = null;
  const seen = (g) => g.traverse((o) => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  function dropFig() {
    const F = FIG; FIG = null; if (!F) return; if (F.root.parent) F.root.parent.remove(F.root); clear(F);
    const J = F.J; if (G.ArmorLook) G.ArmorLook.strip(J);
    for (const set of [J.M, J.mc, J.alMats, { a: J.kaTC, b: J.kaSkin }]) for (const k in set || {}) if (set[k] && set[k].dispose) set[k].dispose();
  }
  const clear = (F) => { for (const o of F.extra) if (o.parent) o.parent.remove(o); F.extra = []; if (F.open) { G.GFX.giveHand(F.open); F.open = null; } };
  // the head put on
  function faceOn(F, H) {
    const J = F.J, cls = F.cls, helm = F.code[0] !== '-';
    if (F.face && F.face.parent) F.face.parent.remove(F.face); F.face = null;
    if ((!helm && cls === 'heavy') || H.none) return;
    const M = G.avatar.Men, P = manOf(cls), g = new THREE.Group(); g.scale.set(P.gs[0] / M.HEAD[0], P.gs[1] / M.HEAD[1], P.gs[2] / M.HEAD[2]);
    if (!SKIN) { SKIN = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, envMapIntensity: 0.7 }); BALL = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.22, envMapIntensity: 0.5 }); }
    // (deep in a hood, where no lamp comes, the skin takes more of the light all round)
    const deep = helm || cls === 'mage', dk = deep ? 1 : /soldier|grenadier|sniper/.test(cls) ? 2 : 0; for (const q of [...H.geos, H.eyes]) q.setAttribute('color', q.userData.sh[dk]); SKIN.envMapIntensity = !deep ? 0.6 : helm ? 0.8 : 2.2; if (cls === 'mage' && !helm) SKIN.color.setRGB(0.9, 0.79, 0.7); else if (deep) SKIN.color.setRGB(1.12, 0.95, 0.82); else SKIN.color.setRGB(1, 1, 1); BALL.envMapIntensity = !deep ? 0.5 : helm ? 0.8 : 1.6; SKIN.roughness = P.gloss; { const map = P.sty ? M.hairMap() : null; if (SKIN.map !== map) { SKIN.map = map; SKIN.needsUpdate = true; } }
    for (const q of H.geos) g.add(new THREE.Mesh(helm ? G.avatar.hairDown(cls, q) : q, SKIN)); g.add(new THREE.Mesh(H.eyes, BALL));
    seen(g); J.head.add(g); F.face = g;
  }
  let SKIN = null, BALL = null;
  function* dress(kit) {
    const AV = G.avatar, AL = G.ArmorLook, cls = kit.cls;
    if (FIG && FIG.cls !== cls) dropFig();
    const H = yield* carve(cls); yield;
    if (!FIG) {
      const F = AV.buildFigure(true); yield; F.J.near = NEAR; AV.dress(F.J, cls); FIG = Object.assign(F, { cls, code: '', extra: [], p0: F.J.arms.map((a) => a.sh.position.clone()) }); yield;
      if (F.J.orbs) F.J.orbs.visible = false;
    }
    const F = FIG;
    if (F.code !== kit.code && AL) {
      // (each piece cut by itself, a breath between: none are cut any more once the game has made them - AL.pieces)
      for (const p of AL.decode(kit.code)) if (p) { if (!AL.fitted || !AL.fitted(p.slot, p.mat, p.broken, cls)) AL.built(p.slot, p.mat, p.broken); yield; }
      AL.sync(F.J, kit.code); F.code = kit.code; seen(F.root); if (F.J.orbs) F.J.orbs.visible = false;
      // (the wool under the armour dark and without a grain of its own; what is below the knee is never seen)
      for (const k in F.J.alMats || {}) { const m = F.J.alMats[k]; if (/^under/.test(k) && !m.userData.bv) { m.userData.bv = 1; m.color.multiplyScalar(0.35); m.normalScale.setScalar(0.35); m.envMapIntensity = 0.3; } }
      for (const l of F.J.legs) l.kn.visible = false;
      yield;
    }
    faceOn(F, H); yield; return F;
  }

  // (small sums for cloth, leather and straps: a soft step, noise from a table of 32 x 32 x 32 numbers)
  const TL = (() => {
    const TAU = Math.PI * 2, mix = (a, b, k) => a + (b - a) * k, cl = (v, a, b) => Math.min(b, Math.max(a, v)), ks = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const LAT = new Float32Array(32768); { let s = 48271; for (let i = 0; i < 32768; i++) { s = (s * 16807) % 2147483647; LAT[i] = s / 2147483647 * 2 - 1; } }
    const nz = (x, y, z) => { const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), u = x - a, v = y - b, w = z - c, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), r = w * w * (3 - 2 * w), i0 = a & 31, i1 = (a + 1) & 31, j0 = (b & 31) << 5, j1 = ((b + 1) & 31) << 5, k0 = (c & 31) << 10, k1 = ((c + 1) & 31) << 10, q = (i, j, k) => LAT[i | j | k]; return mix(mix(mix(q(i0, j0, k0), q(i1, j0, k0), s), mix(q(i0, j1, k0), q(i1, j1, k0), s), t), mix(mix(q(i0, j0, k1), q(i1, j0, k1), s), mix(q(i0, j1, k1), q(i1, j1, k1), s), t), r); };
    return { TAU, cl, ks, nz };
  })();

  // ---- what avatar.js asks for when it dresses a figure to be seen from close by (J.near): its small things
  // with bevelled edges, bent to the body, straps in one piece ----
  const PLATES = new Map();
  // (kaT: a shade for each corner, taken up as the parts of a class are put together - avatar.js mergeA)
  const shapeOf = (P, I, T) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (T) g.setAttribute('kaT', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const NEAR = {
    // the cloth seen from close by, its picture 25 cm to a side: uneven threads both ways (none of them in step, or they would beat against
    // the pixels), worn soft, crumpled finely
    weave() {
      const X = G.GFX; if (!X.EXSRC.bv_cloth) X.EXSRC.bv_cloth = [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float a = vnA(uv * vec2(230., 40.), vec2(230., 40.), 1.), b = vnA(uv * vec2(40., 230.), vec2(40., 230.), 2.), n1 = fbm(uv, 5., 3.), n2 = fbm(uv, 26., 4.), t = a + b - 1.;
  float cr = smoothstep(.62, .95, ridge(uv, 7., 5.)) * smoothstep(.35, .65, fbm(uv, 4., 7.)), slub = smoothstep(.86, .97, max(a, b));
  h = .5 + t * .07 + (n2 - .5) * .2 + cr * .16 + slub * .03;
  col = S(vec3(.72 + t * .055 + (n1 - .5) * .14 + (n2 - .5) * .1 + cr * .05 + slub * .03));
  rough = 1.; metal = 0.;
}`];
      return X.tex('bv_cloth');
    },
    // leather, rubber and painted things: pores, scuffs, scratches, old stains; and a drum with its edges broken, for whatever is round
    hide() {
      const X = G.GFX; if (!X.EXSRC.bv_hide) X.EXSRC.bv_hide = [512, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 6., 21.), n2 = fbm(uv, 34., 22.), n3 = vnoise(uv * 190., 190., 23.), wear = smoothstep(.5, .8, fbm(uv, 11., 24.) + (n2 - .5) * .5);
  float sc = smoothstep(.86, .99, ridge(uv, 13., 25.)) * smoothstep(.45, .7, fbm(uv, 7., 26.)), cr = smoothstep(.72, .98, ridge(uv, 21., 27.)) * .6, st = smoothstep(.52, .8, fbm(uv, 5., 28.));
  h = .5 + (n3 - .5) * .12 + (n2 - .5) * .14 - cr * .14 - sc * .1;
  col = S(vec3(.7 + (n1 - .5) * .26 + (n2 - .5) * .16 + wear * .2 + sc * .16 - cr * .1 - st * .16));
  rough = .8 + (n2 - .5) * .3 - wear * .18; metal = 0.;
}`];
      return X.tex('bv_hide');
    },
    // (the glass of goggles)
    glass: () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.16, metalness: 0.6 }),
    drum() { if (!PLATES.has('drum')) { const g = new THREE.LatheGeometry([[0, -0.5], [0.9, -0.5], [0.97, -0.47], [1, -0.42], [1, 0.42], [0.97, 0.47], [0.9, 0.5], [0, 0.5]].map((q) => new THREE.Vector2(q[0], q[1])), 26), c = g.attributes.position, T = new Float32Array(c.count); for (let i = 0; i < c.count; i++) { const y = Math.abs(c.getY(i)), r = Math.hypot(c.getX(i), c.getZ(i)); T[i] = y > 0.44 && r > 0.85 ? 1.25 : 1; } g.setAttribute('kaT', new THREE.BufferAttribute(T, 1)); PLATES.set('drum', g); } return PLATES.get('drum'); },
    cut: () => false,   // (no class has a coat of its own here: what it wears is what it wears everywhere, AV.DRESS)
    crimp: (u, v, sd) => TL.nz(u, v, sd),
    // a flat or boxy thing of its true size: soft (cloth: filled out a little, uneven) or hard, r: the round of the body it lies on
    slab(w, h, t, soft, r) {
      const key = [w, h, t].map((v) => v.toFixed(4)).join() + (soft ? 's' : 'h') + (r || 0); let g = PLATES.get(key); if (g) return g;
      const b = Math.min(soft ? 0.003 : 0.0018, w * 0.3, h * 0.3, t * 0.6), sd = PLATES.size * 1.7, ax = (l) => { const n = l > 0.03 ? 6 : 2, a = [[-l / 2, 0], [-l / 2, 1], [-l / 2 + b * 0.35, 2], [-l / 2 + b, 3]]; for (let i = 1; i < n; i++) a.push([-l / 2 + b + (l - 2 * b) * i / n, 4]); return a.concat([[l / 2 - b, 3], [l / 2 - b * 0.35, 2], [l / 2, 1], [l / 2, 0]]); };
      const X = ax(w), Y = ax(h), Z = [-t / 2, t / 2 - b, t / 2 - b * 0.35, t / 2, t / 2], P = [], I = [], T = [], nx = X.length, fill = soft ? Math.min(0.005, 0.07 * Math.min(w, h)) : 0;
      const bend = (x) => (r ? -(x * x) / (2 * r) : 0), at = (x, y) => (1 - (2 * x / w) ** 2) * (1 - (2 * y / h) ** 2);
      for (const [y, ly] of Y) for (const [x, lx] of X) { const l = Math.min(lx, ly), c = Math.min(lx, ly) < 3 && lx < 3 && ly < 3 ? b * 0.4 : 0; P.push(x - Math.sign(x) * c, y - Math.sign(y) * c, Z[l] + (l > 2 ? fill * at(x, y) + (soft ? 0.0009 * TL.nz(x * 70 + sd, y * 70, sd) : 0) : 0) + bend(x)); T.push([0.6, 0.85, 1.35, 1.12, 1][l] * (1 + 0.22 * TL.nz(x * 60 + sd, y * 60, sd + 3) + 0.12 * TL.nz(x * 190, y * 190 + sd, sd + 5))); }
      for (let j = 0; j + 1 < Y.length; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i; I.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx); }
      const o = P.length / 3; for (let i = 0; i <= 4; i++) for (const y of [-h / 2, h / 2]) P.push(-w / 2 + w * i / 4, y, -t / 2 + bend(-w / 2 + w * i / 4)), T.push(0.5); for (let i = 0; i < 4; i++) { const a = o + i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      g = shapeOf(P, I, T); PLATES.set(key, g); return g;
    },
    // a strap along points of a surface ({ p, n }): width w, thickness t, its underside o - t / 2 off the surface; its edges rounded, a stitched groove beside each
    ribbon(pts, w, t, o) {
      const X = [[-0.5, -0.5], [-0.5, 0.15], [-0.47, 0.5], [-0.36, 0.5], [-0.345, 0.26], [-0.33, 0.5], [0, 0.55], [0.33, 0.5], [0.345, 0.26], [0.36, 0.5], [0.47, 0.5], [0.5, 0.15], [0.5, -0.5]], n = X.length, P = [], I = [], T = [], K = [0.6, 0.9, 1.4, 1.1, 0.42, 1.08, 1, 1.08, 0.42, 1.1, 1.4, 0.9, 0.6], L = [], cr = (a, b, c, d, s) => 0.5 * (2 * b + (c - a) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (3 * b - a - 3 * c + d) * s * s * s), Q = (i) => pts[clamp(i, 0, pts.length - 1)];
      for (let i = 0; i + 1 < pts.length; i++) { const m = Math.max(1, Math.round(pts[i].p.distanceTo(pts[i + 1].p) / 0.008)); for (let k = 0; k < m || (k === m && i + 2 === pts.length); k++) { const s = k / m, v = (f) => V(cr(Q(i - 1)[f].x, Q(i)[f].x, Q(i + 1)[f].x, Q(i + 2)[f].x, s), cr(Q(i - 1)[f].y, Q(i)[f].y, Q(i + 1)[f].y, Q(i + 2)[f].y, s), cr(Q(i - 1)[f].z, Q(i)[f].z, Q(i + 1)[f].z, Q(i + 2)[f].z, s)); L.push([v('p'), v('n').normalize()]); } }
      L.forEach(([p, m], j) => { const d = L[Math.min(L.length - 1, j + 1)][0].clone().sub(L[Math.max(0, j - 1)][0]).normalize(), x = d.clone().cross(m).normalize(), wav = 0.0012 * TL.nz(j * 0.22, w * 300, 4); for (let e = 0; e < n; e++) { const [a, b] = X[e]; T.push(K[e] * (1 + 0.24 * TL.nz(j * 0.45, a * 2.5, w * 900) + 0.16 * TL.nz(j * 1.3, a * 7, w * 700))); const q = p.clone().addScaledVector(x, a * w + wav).addScaledVector(m, o + b * t + 0.0007 * TL.nz(j * 0.35, a * 3, 9)); P.push(q.x, q.y, q.z); } });
      for (let j = 0; j + 1 < L.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i; I.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
      return shapeOf(P, I, T);
    },
  };
  // ---- how it stands: degrees; g: where the grip is (m, the figure's space), az el roll: the way the gun points ----
  const STAND = {
    // both hands on a gun held low across the body
    gun: { px: -0.035, body: [0, 0, -4], chest: [3, -6, 5], head: [14, -12, 4], neck: [0, 0.008, 0.006], sh: [[-0.004, -0.008, 0.01], [0.004, -0.004, 0.012]], feet: [[-0.13, 0.05, -12], [0.112, 0.125, 10]], yaw: 30, gun: { g: [-0.15, 1.24, 0.19], az: 10, el: -44, roll: 25, wrist: 3 } },
    // a shield on the left arm, the gun in the right hand by the hip
    shield: { px: -0.03, body: [0, 0, -3], chest: [2, -4, 3], head: [6, -10, 2], neck: [0, 0.004, 0.004], feet: [[-0.14, 0.05, -14], [0.135, 0.13, 18]], yaw: 26, gun: { one: 1, g: [-0.22, 1.16, 0.25], az: -4, el: -42, roll: 14, wrist: 2, tuck: 0.42, free: [0.05, 0.05, 0.05, 0.12, 0.12, 0.2] }, arm: { 1: [[-8, 0, 20], [-50, 0, 0]] }, shield: { t: [-4, 48, 0], off: [0.03, 0, 0.08] } },
    // no gun: a hand weapon held before the body, the left arm down
    blade: { px: -0.035, body: [0, 0, -4], chest: [3, -6, 5], head: [10, -14, 4], neck: [0, 0.008, 0.006], feet: [[-0.13, 0.05, -12], [0.112, 0.125, 10]], yaw: 30, gun: { one: 1, g: [-0.17, 1.06, 0.27], az: -12, el: -14, roll: -52, wrist: 3, tuck: 0.38 }, arm: { 1: [[6, 0, 9], [-16, 0, 0]] } },
  };
  // (a gun of another build is held elsewhere: what differs from the above, by the build)
  const SIDE = { one: 1, g: [-0.2, 1.15, 0.26], az: 14, el: -32, roll: 8, wrist: 2, tuck: 0.42, free: [0.05, 0.05, 0.05, 0.14, 0.12, 0.2] };
  const ARCH = { pistol: SIDE, revolver: SIDE };
  // (one in each hand: the left one held a little higher and more across, not as the other in a mirror; long ones let down further)
  const TWO = (arch, left) => { const sh = /pistol|revolver|smg/.test(arch) ? 0 : 1; return Object.assign({}, SIDE, left ? { g: [0.13, 1.25 - 0.02 * sh, 0.27], az: -40, el: -30 - 18 * sh, roll: -16, tuck: 0.34 } : { g: [-0.22, 1.1 - 0.02 * sh, 0.24], az: 8, el: -38 - 18 * sh, roll: 8 }); };
  const TWIST = { armour: [-125, 80], own: [0, 0] };
  const QM = () => G.avatar.QM, A3 = (v) => [v.x, v.y, v.z], dirOf = (az, el) => V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const gunQ = (d, roll) => { const up = V(0, 1, 0).addScaledVector(d, -d.y).normalize().applyAxisAngle(d, roll || 0), x = d.clone().cross(up).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, d.clone().negate())); };
  // two bones reaching for a point (avatar.js reach2)
  function reach(S, T, L1, L2, pole, bend) {
    const Q = QM(), v = Q.sub(T, S), d0 = Q.len(v), t = d0 > 1e-6 ? Q.sc(v, 1 / d0) : [0, -1, 0], d = clamp(d0, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
    const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)); let p = Q.sub(pole, Q.sc(t, Q.dot(pole, t))); if (Q.len(p) < 1e-6) p = Q.cross(t, [1, 0, 0]); p = Q.nrm(p);
    const u = Q.add(Q.sc(t, Math.cos(a)), Q.sc(p, Math.sin(a))), E = Q.add(S, Q.sc(u, L1)), f = Q.nrm(Q.sub(Q.add(S, Q.sc(t, d)), E));
    let z = Q.sub(f, Q.sc(u, Q.dot(f, u))); z = Q.len(z) > 1e-6 ? Q.nrm(z) : Q.sc(p, -1); if (bend > 0) z = Q.sc(z, -1);
    const Y = Q.sc(u, -1), q = Q.basis(Q.cross(Y, z), Y, z); return { q, x: bend * Math.acos(clamp(Q.dot(u, f), -1, 1)) };
  }
  const deg = (o, r) => o.rotation.set((r[0] || 0) * D, (r[1] || 0) * D, (r[2] || 0) * D);
  function stand(F, P) {
    const J = F.J; clear(F); if (F.root.parent) F.root.parent.remove(F.root);
    F.root.position.set(0, 0, 0); F.root.rotation.set(0, 0, 0);
    J.arms.forEach((a, i) => { const m = (P.sh && P.sh[i]) || [0, 0, 0], r = P.arm && P.arm[i]; a.sh.position.copy(F.p0[i]).add(_p.set(m[0], m[1], m[2])); deg(a.sh, r ? r[0] : [0, 0, 0]); deg(a.el, r ? r[1] : [0, 0, 0]); deg(a.hand, [0, 0, 0]); a.hand.visible = true; });
    deg(J.body, P.body); deg(J.chest, P.chest); deg(J.head, P.head); J.chest.scale.setScalar(1); if (!F.h0) F.h0 = J.head.position.clone(); J.head.position.copy(F.h0).add(_p.set(P.neck[0], P.neck[1], P.neck[2]));
    J.body.position.set(P.px, 0.95, 0); F.root.updateMatrixWorld(true);
    // the legs: the right one bears, nearly straight; the other as it falls
    const T1 = 0.43, T2 = 0.447, h = J.legs[0].hip.getWorldPosition(V()), r = (T1 + T2) * 0.998; J.body.position.y += Math.sqrt(Math.max(0.01, r * r - (h.x - P.feet[0][0]) ** 2 - (h.z - P.feet[0][1]) ** 2)) - h.y; F.root.updateMatrixWorld(true);
    const inv = J.body.matrixWorld.clone().invert(), qi = J.body.getWorldQuaternion(new THREE.Quaternion()).invert();
    J.legs.forEach((l, i) => { const f = P.feet[i], R = reach(A3(l.hip.position), A3(V(f[0], 0, f[1]).applyMatrix4(inv)), T1, T2, A3(V(Math.sin(f[2] * D), 0, Math.cos(f[2] * D)).applyQuaternion(qi)), 1); l.hip.quaternion.set(R.q[0], R.q[1], R.q[2], R.q[3]); l.kn.rotation.set(R.x, 0, 0); });
    F.root.updateMatrixWorld(true);
  }

  // ---- the gloves on a gun: the jointed hands of the first-person view, in what the figure wears on its own ----
  // [colour, roughness, metalness] of the hand and of the hard piece over its knuckles, by what the hands wear
  const GLOVES = { cloth: [[0x43392c, 0.95, 0], [0x32291f, 0.9, 0]], leather: [[0x37261a, 0.8, 0], [0x2a1c12, 0.76, 0]], scale: [[0x261d17, 0.82, 0], [0x3f5044, 0.5, 0.55]], chain: [[0x34302b, 0.7, 0.1], [0x5c6066, 0.5, 0.7]], plate: [[0x261e18, 0.82, 0], [0x72777d, 0.46, 0.85]] };
  const GM = new Map();
  function gloves(F, hg) {
    const W = G.weapons.mats, AL = G.ArmorLook, p = AL ? AL.decode(F.code)[3] : null, T = p && GLOVES[p.mat], kids = hg.children.filter((c) => c.isMesh);
    kids.forEach((o, i) => {
      const pad = i > 0, key = (T ? p.mat + '|' + p.rar + '|' + !!p.broken : F.cls) + '|' + Math.min(i, 2); let m = GM.get(key);
      if (!m) {
        const src = pad ? W.gloveDk : W.glove, ud = src.userData; src.userData = {}; try { m = src.clone(); } finally { src.userData = ud; }
        if (ud.handDress && G.GFX.Hand && G.GFX.Hand.dress) G.GFX.Hand.dress(m, ud.handDress);
        const t = T ? T[i === 1 ? 1 : 0] : null; if (t) { m.color.setHex(t[0]); m.roughness = t[1]; m.metalness = t[2]; if (i === 2) m.color.multiplyScalar(0.7); if (i === 1) m.color.multiply(AL.tintOf(p.mat === 'plate' ? 'steel' : p.mat === 'scale' ? 'scale' : 'lea', p.rar, p.broken)); }
        else { m.color.copy(F.J.M.glove.color).multiplyScalar(pad ? 0.75 : 1.2); m.roughness = 0.76; m.metalness = 0; }
        m.envMapIntensity = 1; GM.set(key, m);
      }
      o.material = m;
    });
  }
  const wrist = (hg, right, fore) => { const X = G.GFX, w = fore ? X.HAND_WRIST_FORE : X.HAND_WRIST, s = right ? 1 : -1; for (const c of hg.children) if (c.userData.arm) c.visible = false; const at = V(w.at[0] * s, w.at[1], w.at[2]).applyMatrix4(hg.matrixWorld), dir = V(w.dir[0] * s, w.dir[1], w.dir[2]).transformDirection(hg.matrixWorld); return { at: at.addScaledVector(dir, -0.045), dir }; };
  // a weapon to hold: { h (its group, the grip at its origin, the muzzle to -z), HR, HL: the wrists }, a gun in two hands or one, or a hand weapon in a fist
  function magIn(root) {
    root.traverse((g) => {
      const b = g.children.find((o) => o.isMesh && Math.abs(o.scale.y - 1.5) < 1e-6 && o.scale.x === 1); if (!b) return; const P = b.geometry.attributes.position, I = b.geometry.index ? b.geometry.index.array : Array.from({ length: P.count }, (_, i) => i); b.geometry.computeBoundingBox(); const lo = b.geometry.boundingBox.min.y * 1.5 + b.position.y;
      for (const o of g.children) {
        if (!o.isMesh || o === b) continue; o.geometry.computeBoundingBox(); const z = o.geometry.boundingBox.getSize(V()).multiply(o.scale); if (z.y > 0.02) continue; const foot = z.y > 0.006, y = foot ? lo + 0.004 : o.position.y, m = [9, -9, 9, -9];
        for (let i = 0; i < I.length; i += 3) for (let e = 0; e < 3; e++) { const p = I[i + e], q = I[i + (e + 1) % 3], yp = P.getY(p) * 1.5 + b.position.y - y, yq = P.getY(q) * 1.5 + b.position.y - y; if (yp * yq > 0 || yp === yq) continue; const t = yp / (yp - yq), x = P.getX(p) + (P.getX(q) - P.getX(p)) * t + b.position.x, w = P.getZ(p) + (P.getZ(q) - P.getZ(p)) * t + b.position.z; m[0] = Math.min(m[0], x); m[1] = Math.max(m[1], x); m[2] = Math.min(m[2], w); m[3] = Math.max(m[3], w); }
        if (m[0] > m[1]) { o.visible = false; continue; } const k = foot ? 0.004 : 0.0012; o.position.set((m[0] + m[1]) / 2, foot ? lo - z.y / 2 : y, (m[2] + m[3]) / 2); o.scale.x *= (m[1] - m[0] + k) / z.x; o.scale.z *= (m[3] - m[2] + k) / z.z;
      }
    });
  }
  const FINE = (n) => (c) => { if (c.normalScale) c.normalScale.multiplyScalar(0.4); if (c.metalness > 0.3 && c.color.r > 0.35) c.color.multiplyScalar(0.6); if (n) worn(n)(c); };
  function gunIn(F, it, one, left) {
    const W = G.weapons, M = W.buildGun(G.WEAPON_BY_ID[it.id], it.atts || {}, true), gg = M.group; magIn(gg); gg.position.set(0, 0, 0); gg.rotation.set(0, 0, 0); if (left) { const h = G.DualView.hand(M, false); gg.remove(M.rHand); M.rHand = h.g; } gg.updateMatrixWorld(true);
    const piv = M.grip.clone().multiplyScalar(gg.scale.x), HR = wrist(M.rHand, !left, false), HL = one ? null : wrist(M.lHand, false, !M.lCup); if (one) gg.remove(M.lHand); HR.at.sub(piv); if (HL) HL.at.sub(piv);
    const hands = [M.rHand, M.lHand], inHand = (o) => { for (let q = o; q; q = q.parent) if (hands.indexOf(q) >= 0) return true; return false; }, box = new THREE.Box3(), b = new THREE.Box3();
    gg.traverse((o) => { if (!o.isMesh || !o.visible || inHand(o)) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); o.material = own(o.material, 'gun' + it.wear, FINE(it.wear)); });
    if (M.mag && M.mag.traverse) M.mag.traverse((o) => { if (o.isMesh && o.material.metalness > 0.3 && o.material.color.r > 0.12) o.material = own(o.material, 'mag', (c) => c.color.multiplyScalar(0.2)); });
    gloves(F, M.rHand); if (HL) gloves(F, M.lHand);
    const h = new THREE.Group(); gg.position.copy(piv).negate(); h.add(gg);
    const y = piv.y; return { h, HR: left ? null : HR, HL: left ? HR : HL, ends: [V(piv.x, y + 0.06, box.max.z), V(piv.x, y + 0.02, box.max.z), V(piv.x, y + 0.05, piv.z + 0.1), piv.clone(), V(piv.x, y - 0.1, piv.z - 0.12), V(piv.x, y + 0.06, piv.z - 0.2), V(piv.x, y + 0.06, box.min.z)].map((v) => v.sub(piv)) };
  }
  function bladeIn(F, it) {
    const W = G.weapons, g = W.meleeDisplayModel(G.MELEE_BY_ID[it.id]), wg = g.children[0] && g.children[0].children[0]; if (!wg) return null;
    wg.parent.remove(wg); wg.rotation.set(0, 0, 0); wg.position.set(0, 0, 0); const h = new THREE.Group(), hs = G.GFX.hand(true, true), hg = new THREE.Group();
    wg.traverse((o) => { if (o.isMesh) o.material = own(o.material, 'melee' + it.wear, worn(it.wear)); });
    for (const k of ['hand', 'pad', 'strap']) hg.add(new THREE.Mesh(hs[k], G.weapons.mats.glove)); gloves(F, hg); h.add(wg, hg); h.updateMatrixWorld(true);
    // (how far it stands out of the fist: a pole slides back through it, so that its head is seen)
    const low = V(0, -1e-3, 0), pts = []; let far = 0; wg.traverse((o) => { const q = o.isMesh && o.visible && o.geometry.attributes.position; if (q) for (let i = 0; i < q.count; i += 3) pts.push(V().fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld)); });
    for (const p of pts) if (p.y < 0 && p.length() > far) { far = p.length(); low.copy(p); }
    const ax = low.normalize().negate(); let up = 0; for (const p of pts) up = Math.max(up, p.dot(ax)); if (/spear|scythe/.test(G.MELEE_BY_ID[it.id].model) && up > 0.5) { wg.position.addScaledVector(ax, 0.5 - up); up = 0.5; }
    return { h, HR: wrist(hg, true, false), HL: null, ends: [], up, far };
  }
  // where it is held: near where it is asked for, moved to where the forearms run into the cuffs with the least of a bend at the wrists, clear
  // of the body (some thousand tries, a few hundred a frame; found once for each weapon)
  const HELD = new Map();
  function* hold(F, P, w, key) {
    const J = F.J, q = P.gun, { HR, HL, ends, h } = w, L = 0.3;
    F.root.updateMatrixWorld(true); const CM = J.chest.matrixWorld.clone(), CI = CM.clone().invert(), S = J.arms.map((a) => a.sh.position.clone().applyMatrix4(CM));
    const elbow = (S0, at, dir) => { const v = at.clone().sub(S0), d0 = v.length(), d = clamp(d0, 0.05, 0.598), t = v.multiplyScalar(1 / d0), a = Math.acos(clamp(d / (2 * L), -1, 1)), p = at.clone().addScaledVector(dir, L).sub(S0); p.addScaledVector(t, -p.dot(t)).normalize(); return { E: S0.clone().addScaledVector(t, Math.cos(a) * L).addScaledVector(p, Math.sin(a) * L), over: d0 - d }; };
    const x0 = [q.g[0], q.g[1], q.g[2], q.az * D, q.el * D, (q.roll || 0) * D], sc = q.free || [0.05, 0.05, 0.04, 0.16, 0.12, 0.25], pairs = [[0, HR], [1, HL]];
    const cost = (x) => {
      const Q = gunQ(dirOf(x[3], x[4]), x[5]), g = V(x[0], x[1], x[2]); let c = 0; for (let i = 0; i < 6; i++) c += ((x[i] - x0[i]) / sc[i]) ** 2 * 0.12;
      for (const [i, H] of pairs) {
        if (!H) continue; const at = H.at.clone().applyQuaternion(Q).add(g), dd = H.dir.clone().applyQuaternion(Q), e = elbow(S[i], at, dd), an = Math.acos(clamp(e.E.clone().sub(at).normalize().dot(dd), -1, 1));
        c += an * an * (q.wrist || 6) + Math.max(0, an - 0.5) ** 2 * 60 + Math.max(0, e.over) ** 2 * 60000; const l = e.E.applyMatrix4(CI), k = (l.x / 0.27) ** 2 + (l.z / 0.19) ** 2; if (k < 1 && l.y < 0.4) c += (1 - k) * 10; c += Math.max(0, Math.abs(l.x) - (q.tuck || 0.33)) ** 2 * 400;
      }
      for (const e of ends) { const l = e.clone().applyQuaternion(Q).add(g).applyMatrix4(CI), k = (l.x / 0.2) ** 2 + (l.z / (q.depth || 0.21)) ** 2; if (k < 1 && l.y < 0.5 && l.y > -0.3) c += (1 - k) * 40; }
      return c;
    };
    let b = HELD.get(key);
    if (!b) {
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1, N = 5000; b = x0.slice(); let bc = cost(b);
      for (let n = 0; n < N; n++) { const s = 0.9 * (1 - n / N) ** 2 + 0.01, x = b.map((v, i) => v + rnd() * sc[i] * s * 2), c = cost(x); if (c < bc) { b = x; bc = c; } if (n % 250 === 249) yield; }
      b.cost = bc; if (HELD.size > 60) HELD.clear(); HELD.set(key, b);
    }
    const Q = gunQ(dirOf(b[3], b[4]), b[5]); h.quaternion.copy(Q); h.position.set(b[0], b[1], b[2]); seen(h); F.root.add(h); F.extra.push(h); F.cost = b.cost;
    const tw = F.code[1] === '-' && F.code[3] === '-' ? TWIST.own : TWIST.armour;
    for (const [i, H] of pairs) {
      if (!H) continue; const a = J.arms[i], at = H.at.clone().applyQuaternion(Q).add(h.position), e = elbow(S[i], at, H.dir.clone().applyQuaternion(Q));
      const R = reach(A3(a.sh.position), A3(at.clone().applyMatrix4(CI)), L, L, A3(e.E.clone().sub(S[i]).transformDirection(CI)), -1); a.sh.quaternion.set(R.q[0], R.q[1], R.q[2], R.q[3]); a.el.rotation.set(R.x, tw[i] * D, 0); a.hand.visible = false;
    }
  }
  // the other gun slung across the back, its butt no higher than the ears
  function sling(F, it) {
    const g = G.weapons.displayModel(G.WEAPON_BY_ID[it.id], it.atts || {}); magIn(g); g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); g.updateMatrixWorld(true); const h = new THREE.Group(), bx = new THREE.Box3().setFromObject(g), c = bx.getCenter(V()), half = (bx.max.z - bx.min.z) / 2; g.position.copy(c).negate(); h.add(g);
    const d = V(0.42, -0.9, 0).normalize(), xx = V(0, 0, -1), z = d.clone().negate(); h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, z.clone().cross(xx), z));
    h.position.set(-0.03, Math.min(0.33, 0.66 - half * 0.906), F.code[1] === '-' ? -0.21 : -0.2); g.traverse((o) => { if (o.isMesh) o.material = own(o.material, 'back' + it.wear, (m) => { m.color.multiplyScalar(0.42); FINE(it.wear)(m); }); }); seen(h); F.J.chest.add(h); F.extra.push(h);
  }
  function shieldOn(F, id, P) {
    const W = G.weapons, a = F.J.arms[1], def = G.MELEE_BY_ID[id], g = W.shieldOnHand ? W.shieldOnHand(W.meleeDisplayModel(def), a.hand, def.model) : null; if (!g) return;
    F.root.updateMatrixWorld(true); const t = P.shield.t, sg = g.children[0], qh = a.hand.getWorldQuaternion(new THREE.Quaternion()).invert(), ts = new THREE.Quaternion().setFromEuler(new THREE.Euler(t[0] * D, t[1] * D, t[2] * D, 'YXZ')).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)));
    g.quaternion.copy(qh.clone().multiply(ts).multiply(sg.quaternion.clone().invert())); g.position.copy(V(P.shield.off[0], P.shield.off[1], P.shield.off[2]).applyQuaternion(qh)); seen(g); F.extra.push(g);
  }
  // the whole of it made ready to be drawn, a breath between its steps: the view of it
  function* makeBody(kit, px) {
    const F = yield* dress(kit), kind = kit.shield ? 'shield' : kit.hand || !kit.blade ? 'gun' : 'blade', arch = kit.hand && G.WEAPON_BY_ID[kit.hand.id].arch, P0 = STAND[kind], P = Object.assign({}, P0, { gun: Object.assign({}, P0.gun, kind !== 'blade' && (kit.two ? TWO(arch) : ARCH[arch])) });
    if (/blade|mage/.test(kit.cls) && kit.code[2] === '-') P.feet = [[-0.105, 0, -5], [0.1, 0.02, 6]];
    if (P.gun.one && kind === 'gun') P.arm = STAND.blade.arm;
    if (!kit.hand && !kit.blade) P.arm = Object.assign({ 0: [[8, 0, -9], [-14, 0, 0]], 1: [[6, 0, 9], [-16, 0, 0]] }, P.arm);
    stand(F, P); yield;
    if (kit.shield) { shieldOn(F, kit.shield, P); yield; }
    if (kit.back) { sling(F, kit.back); yield; }
    const w = kit.hand ? gunIn(F, kit.hand, P.gun.one) : kit.blade ? bladeIn(F, { id: kit.blade, wear: 0 }) : null; yield;
    if (w && w.up > 0.5) P.gun.roll = w.up > 0.8 ? -26 : -36;
    if (w) yield* hold(F, P, w, F.cls + '|' + kind + '|' + (kit.hand ? kit.hand.id + tag(kit.hand.atts) : kit.blade));
    if (kit.two) { const a2 = G.WEAPON_BY_ID[kit.two.id].arch; yield* hold(F, { gun: TWO(a2, true) }, gunIn(F, kit.two, true, true), F.cls + '|left|' + kit.two.id + tag(kit.two.atts)); yield; }
    F.yaw = P.yaw; return bodyView(F, kit, px);
  }
  // the whole view in design px (1.5 m of the figure's plane), so that eyes and belt come where the page has them (EYES, BELT)
  const SPAN = 1270;
  function bodyView(F, kit, px) {
    const S = stage(), s = px / BOX[0], w = Math.round(px), h = Math.round((END - TOP) * s), T = targets('body', w, h), c = S.cam;
    place(F); c.fov = 24; c.aspect = 1; c.near = 1; c.far = 8; c.clearViewOffset(); c.position.set(0.16, 1.25, 0.75 / Math.tan(12 * D)); c.lookAt(0.16, 1.245, 0); c.updateMatrixWorld(true); c.updateProjectionMatrix();
    const at = (o, x, y, z) => { const p = V(x, y, z).applyMatrix4(o.matrixWorld).project(c); return [(p.x + 1) / 2, (1 - p.y) / 2]; }, e = at(F.J.head, 0, 0.125, 0.1), b = at(F.J.body, 0, 0.02, 0.12);
    let top = 1; F.J.head.traverseVisible((o) => { const g = o.isMesh && o.geometry, q = g && g.attributes.position; if (!q || !(g.index ? g.index.count : q.count)) return; const st = Math.max(1, Math.floor(q.count / 300)); for (let i = 0; i < q.count; i += st) top = Math.min(top, (1 - _p.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld).project(c).y) / 2); });
    const k = Math.min(1, (BELT[1] - TOP - 7) / ((b[1] - top) * SPAN)), N = Math.round(SPAN * s * k), bx = EYES[0] + (b[0] - e[0]) * SPAN;
    F.marks = { eyes: e, belt: b, fit: (BELT[1] - EYES[1]) / (b[1] - e[1]), k };
    F.face0 = [bx + (e[0] - b[0]) * SPAN * k, BELT[1] + (e[1] - b[1]) * SPAN * k];
    return { T, L: LIT.body, cam: c, full: [N, N], eye: F.face0, off: [b[0] * N - bx * s, b[1] * N - (BELT[1] - TOP) * s], brow: F.code[0] === '-' && F.cls !== 'heavy' ? (F.cls === 'mage' ? 0 : 0.2) : 0.34, s };
  }
  // the figure stood on the stage, all else off it
  function place(F) { const t = ST.turn; if (F.root.parent !== t || t.children.length > 1) { while (t.children.length) t.remove(t.children[0]); t.add(F.root); } t.rotation.set(0, F.yaw * D, 0); t.updateMatrixWorld(true); }

  // ---- the stills of the weapons: one picture for each weapon as it is made up and each way of looking at it, cut to its edges ----
  const VIEW = { side: { ry: -Math.PI / 2, tilt: 0, w: 440, h: 300 }, big: { ry: -Math.PI / 2 + 0.55, tilt: 0.16, w: 912, h: 500 }, melee: { ry: -0.6, tilt: 0 } };
  const STILL = new Map(), QUEUE = new Map(), KEEP = 24;
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  function* makeStill(o) {
    const W = G.weapons, gun = o.kind === 'gun', def = gun ? G.WEAPON_BY_ID[o.id] : G.MELEE_BY_ID[o.id], vw = VIEW[o.view], at = gun ? vw : VIEW.melee, S = stage();
    const g = gun ? W.displayModel(def, o.atts) : W.meleeDisplayModel(def, o.atts); if (gun) { magIn(g); g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); } const small = gun && /pistol|revolver/.test(def.arch);
    g.traverse((m) => { if (m.isMesh) m.material = own(m.material, (small ? 'stills' : 'still') + o.wear, small ? (c) => { if (c.normalScale) c.normalScale.multiplyScalar(0.35); worn(o.wear)(c); } : worn(o.wear)); }); seen(g); yield;
    const H = new THREE.Group(), inn = new THREE.Group(); inn.add(g); H.add(inn); H.rotation.set(at.tilt, at.ry, 0); H.updateMatrixWorld(true);
    // (its size and middle by its own corners, so that every weapon stands in the light alike)
    const bx = new THREE.Box3(), b = new THREE.Box3(), pts = []; g.traverseVisible((m) => { if (!m.isMesh || !m.geometry.attributes.position) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bx.union(b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); const ps = m.geometry.attributes.position, st = Math.max(1, Math.floor(ps.count / 400)); for (let i = 0; i < ps.count; i += st) pts.push(V().fromBufferAttribute(ps, i).applyMatrix4(m.matrixWorld)); });
    const c = bx.getCenter(V()), z = bx.getSize(V()), k = 1 / Math.max(z.x, z.y, z.z * 0.7, 1e-3); H.scale.setScalar(k); H.position.copy(c).multiplyScalar(-k);
    const s = dpr(), T = targets(o.view, Math.round(vw.w * s), Math.round(vw.h * s)), cam = S.gcam; cam.clearViewOffset(); cam.updateMatrixWorld(true);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { p.multiplyScalar(k).add(H.position).project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    // (the lens looks at a square of N pixels; the target is the part of it the weapon fills)
    const N = Math.round(Math.min((T.w - 10) / (x1 - x0), (T.h - 10) / (y1 - y0)) * 2), v = { T, L: gun ? LIT.gun : LIT.melee, cam, full: [N, N], off: [((x0 + x1) / 2 + 1) / 2 * N - T.w / 2, (1 - (y0 + y1) / 2) / 2 * N - T.h / 2], put: () => { const t = ST.turn; while (t.children.length) t.remove(t.children[0]); t.rotation.set(0, 0, 0); t.add(H); t.updateMatrixWorld(true); } };
    v.put(); compile(v); yield H;
    v.put(); for (let i = 1; i <= GUN_PASSES; i++) { pass(v, i); if (!quick) yield; } develop(v, GUN_PASSES);
    read(v, (im) => { STILL.set(o.key, trim(im)); while (STILL.size > KEEP) STILL.delete(STILL.keys().next().value); const l = QUEUE.get(o.key); QUEUE.delete(o.key); for (const cv of l ? l.who : []) if (keyOf(cv) === o.key) paint(cv); });
    while (ST && ST.turn.children.length) ST.turn.remove(ST.turn.children[0]);
  }
  // a picture as a canvas, cut to what is drawn on it
  function trim(im) {
    const w = im.width, h = im.height, d = im.data; let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const cv = document.createElement('canvas'); if (x1 < 0) { cv.width = cv.height = 1; return cv; } cv.width = x1 - x0 + 1; cv.height = y1 - y0 + 1; cv.getContext('2d').putImageData(im, -x0, -y0); return cv;
  }
  // data-bv: the weapon's key, then how the picture lies in its canvas (@ax,ay,turn)
  const keyOf = (cv) => (cv.dataset.bv || '').split('@')[0];
  // (a canvas made larger or smaller, as with the window, comes out of it empty)
  const sizeOf = (cv) => cv.width + 'x' + cv.height;
  function paint(cv) {
    const key = keyOf(cv), raw = STILL.get(key); if (!raw) return false; lay(cv, raw); STILL.delete(key); STILL.set(key, raw); return true;
  }
  function lay(cv, raw) {
    const [ax, ay, turn] = cv.dataset.bv.split('@')[1].split(',').map(Number), a = turn * D, C = Math.abs(Math.cos(a)), S = Math.abs(Math.sin(a)), bw = C * raw.width + S * raw.height, bh = S * raw.width + C * raw.height, k = Math.min(cv.width / bw, cv.height / bh);
    const q = cv.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, cv.width, cv.height); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high';
    q.translate((cv.width - bw * k) * ax + bw * k / 2, (cv.height - bh * k) * ay + bh * k / 2); q.rotate(a); q.scale(k, k); q.drawImage(raw, -raw.width / 2, -raw.height / 2); q.setTransform(1, 0, 0, 1, 0, 0);
    cv._bv = cv.dataset.bv; cv._bs = sizeOf(cv);
  }
  const WANTS = new Map();
  BV.gunHTML = (o) => {
    try {
      const gun = o && o.kind !== 'melee', def = o && (gun ? G.WEAPON_BY_ID[o.id] : G.MELEE_BY_ID[o.id]); if (!def || !(o.w > 0) || !(o.h > 0) || !BV.ok()) return '';
      const atts = clean(gun ? o.atts : o.atts && o.atts.core ? { core: o.atts.core } : {}), view = o.view === 'big' ? 'big' : 'side', wear = o.of ? wearOf(o.of) : 0, key = [gun ? 'gun' : 'melee', def.id, tag(atts), view, wear].join('|'), s = dpr();
      if (!WANTS.has(key)) { if (WANTS.size > 200) WANTS.clear(); WANTS.set(key, { kind: gun ? 'gun' : 'melee', id: def.id, atts, view, wear, key }); }
      const n = (v, d) => (typeof v === 'number' && isFinite(v) ? +v.toFixed(3) : d);
      return `<canvas class="bv-gun" data-bv="${key}@${n(o.ax, 0.5)},${n(o.ay, 0.5)},${n(o.turn, 0)}" width="${Math.max(1, Math.round(o.w * s))}" height="${Math.max(1, Math.round(o.h * s))}" style="width:${+o.w.toFixed(2)}px;height:${+o.h.toFixed(2)}px"></canvas>`;
    } catch (e) { fail('a weapon', e); return ''; }
  };
  BV.fill = (root) => {
    let left = 0; if (!root || !root.querySelectorAll) return 0;
    try {
      const l = [...root.querySelectorAll('canvas.bv-gun')]; if (root.matches && root.matches('canvas.bv-gun')) l.push(root);
      for (const cv of l) {
        if ((cv._bv === cv.dataset.bv && cv._bs === sizeOf(cv)) || paint(cv)) continue; left++; if (cv._bv) { cv._bv = null; cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); }
        const key = keyOf(cv); let q = QUEUE.get(key); if (!q) { const o = WANTS.get(key); if (!o || !BV.ok()) continue; QUEUE.set(key, (q = { o, who: new Set() })); } q.who.add(cv);
      }
      if (left) wake();
    } catch (e) { fail('the weapons', e); }
    return left;
  };

  // ---- the body's picture on the page ----
  let BOXEL = null, FIGC = null, DIMC = null, key = '', want = '', job = null, U = 1, spent = 0, doneMs = 0;
  const PICS = new Map();
  BV.mount = (box) => {
    if (!box || !box.appendChild) return false; if (BOXEL === box && FIGC && FIGC.parentNode === box) return true;
    const mk = (c) => { const o = document.createElement('canvas'); o.className = c; o.width = o.height = 1; box.appendChild(o); return o; };
    BOXEL = box; DIMC = box.querySelector('.bv-dim') || mk('bv-dim'); FIGC = box.querySelector('.bv-fig') || mk('bv-fig'); key = ''; return true;
  };
  function show(pic, k) {
    if (!FIGC) return; put(pic, FIGC, DIMC);
    key = k; if (typeof BV.onPut === 'function') try { BV.onPut(k); } catch (e) { /* the page's own */ }
  }
  function put(pic, FIGC, DIMC) {
    const w = pic.width, s = w / BOX[0], h = Math.round(BOX[1] * s); if (FIGC.width !== w || FIGC.height !== h) { FIGC.width = w; FIGC.height = h; }
    const q = FIGC.getContext('2d'); q.clearRect(0, 0, w, h); q.drawImage(pic, 0, Math.round(TOP * s));
    // (the dim one is blurred: half the pixels are enough)
    const w2 = Math.round(w / 2), h2 = Math.round(h / 2), d = DIMC.getContext('2d'); if (DIMC.width !== w2 || DIMC.height !== h2) { DIMC.width = w2; DIMC.height = h2; } d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, w2, h2);
    d.filter = `brightness(.5) saturate(.7) blur(${(1.5 * s).toFixed(2)}px)`; const cx = 270 * s / 2, cy = 968 * s / 2; d.setTransform(0.9, 0, 0, 0.9, cx * 0.1, cy * 0.1); d.drawImage(FIGC, 0, 0, w2, h2); d.setTransform(1, 0, 0, 1, 0, 0); d.filter = 'none';
  }
  const picOf = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').putImageData(im, 0, 0); return c; };
  function start(kit, px, k) {
    const J = (job = { k, kit, px, gen: null, vw: null, n: 0, of: PASSES, linked: false, t0: performance.now() }); J.gen = AHEAD && AHEAD.g && AHEAD.k === k ? AHEAD.g : makeBody(kit, px); AHEAD = { g: null }; spent = 0; wake();
  }
  // a step of the body: a part of it made, its shaders asked for, a pass, or its film. True while there is more
  function step(J) {
    if (!J.vw) { const r = J.gen.next(); if (r.done) { J.vw = r.value; place(FIG); compile(J.vw); J.wait = performance.now(); } return true; }
    if (!J.linked) { if (!linked(FIG.root) && performance.now() - J.wait < 4000) return false; J.linked = true; }
    if (J.n >= J.of) return false;
    place(FIG); pass(J.vw, ++J.n);
    if (SHOW.indexOf(J.n) >= 0 || J.n === J.of) {
      const last = J.n === J.of; develop(J.vw, J.n);
      read(J.vw, (im) => { if (job !== J && want !== J.k) return; const pic = picOf(im); if (last) { PICS.delete(J.k); PICS.set(J.k, pic); while (PICS.size > 4) PICS.delete(PICS.keys().next().value); doneMs = performance.now() - J.t0; if (job === J) job = null; } if (want === J.k || !want) show(pic, J.k); });
    }
    return J.n < J.of;
  }
  BV.sync = (o) => {
    try {
      if (!BV.ok()) return 'off'; if (o && o.u > 0) U = o.u;
      const kit = BV.kitOf(G.player), px = Math.round(BOX[0] * Math.min(1.5, U * (window.devicePixelRatio || 1))), k = kitTag(kit) + '|' + px;
      if (k === key && (!job || job.k === k) && PICS.has(k)) { want = k; if (job && job.k !== k) job = null; return 'same'; }
      if (k === want && job) return 'wait'; want = k;
      const pic = PICS.get(k); if (pic) { job = null; PICS.delete(k); PICS.set(k, pic); show(pic, k); return 'same'; }
      // (never another class's figure in the meantime: nothing until its own can be seen)
      if (key && key.split('|')[0] !== kit.cls) { key = ''; for (const c of [FIGC, DIMC]) if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); }
      start(kit, px, k); return 'wait';
    } catch (e) { fail('the body', e); job = null; return BV.ok() ? 'wait' : 'off'; }
  };

  // ---- the work, a little each frame: open, up to 4 ms of it; shut, one step every other frame and only while the game keeps its pace ----
  // In a hurry (BV.prepare, behind an area's black) as fast as it goes, until the body can be seen and the weapons are done. Shut and a shot
  // just fired or taken: nothing at all
  let open = false, quick = false, raf = 0, last = 0, pace = 16.7, odd = 0, still = null, idle = 0, rush = null, did = 0;
  const hot = () => { const P = G.player, t = G.game && G.game.time; return !!P && t - Math.max(P.lastShotT || 0, P.lastHurtT || 0) < 1.2; };
  const calm = () => { const l = rush; rush = null; if (l) for (const f of l) f(); };
  // (a page of its own up - the shop, the codex, a friend's things - with weapons on it still to be drawn: they are waited for as the bag's are)
  const page = () => document.documentElement.classList.contains('nu-up') && [...QUEUE.values()].some((q) => [...q.who].some((c) => c.isConnected));
  const busy = () => !!(job || still || QUEUE.size || READS.length);
  // (in a hurry not by the frames: behind the black there are few of them, and most of the time is spent waiting for the drivers)
  const next = () => { raf = rush && job ? setTimeout(tick, 0) : requestAnimationFrame(tick); };
  function wake() { if (!raf && busy()) { last = performance.now(); next(); } }
  function work(all) {
    const t0 = performance.now(), gap = t0 - last; last = t0; if (gap > 4 && gap < 60) pace += (gap - pace) * (gap < pace ? 0.2 : 0.02);
    if (!BV.ok()) { job = still = null; QUEUE.clear(); calm(); return; }
    reads(); if (rush && !still && !QUEUE.size && (!job || key === want)) calm();
    quick = open || page();
    // (a frame that came late is left alone, but not for ever: a busy machine has few that do not)
    if (!quick && !all && !rush && ((odd ^= 1) || hot() || (gap > pace * 1.3 + 1 && t0 - did < (gap > 60 ? 800 : 120)))) return;
    did = t0;
    // (open, and what is worn now not to be seen yet: a little more of each frame)
    const late = quick && job && key !== want, most = all || (rush ? 3 : !quick ? 1 : gap > 20 ? 1 : job && job.px > 1000 ? 1 : 2), ms = all ? 24 : rush ? 40 : late ? 8 : quick ? 4 : 2;
    // (the body is waited for by the bag alone: while another page is up - a friend's things, the shop, the codex - its weapons go first)
    const bag = !!(G.InvUI && G.InvUI.isOpen());
    // (the body until it can be seen, then the weapons one at a time, then the rest of the body's passes; in a hurry the weapons first, the
    // body's cutting going on while their shaders are made)
    if (!still && QUEUE.size && (rush || !bag || !job || key === want)) {
      // (what is on the page before what is only drawn ahead)
      let q = null; for (const x of QUEUE.values()) { if (x.on) continue; q = q || x; if ([...x.who].some((c) => c.isConnected)) { q = x; break; } }
      if (q) { q.on = true; still = { q, g: makeStill(q.o), t: 0 }; }
    }
    if (still) {
      for (let n = 0; n < (quick || all || rush ? 3 : 1); n++) { if (still.link) { if (!linked(still.link) && t0 - still.t < 4000) break; still.link = null; } const r = still.g.next(); if (r.done) { still = null; break; } if (r.value) { still.link = r.value; still.t = t0; break; } }
      if (!all && !(rush && still && still.link && job && !job.vw)) { spent += performance.now() - t0; return; }
    }
    for (let i = 0; job && i < (job.linked ? most : 400); i++) { const was = job.linked; if (!step(job) || (job && (job.linked !== was || (still && job.vw)))) break; if (performance.now() - t0 > ms) break; }
    spent += performance.now() - t0;
  }
  function tick() {
    raf = 0; try { work(0); } catch (e) { fail('drawing', e); if (still) { QUEUE.delete(still.q.o.key); still = null; } job = null; calm(); }
    if (busy()) next(); else { clearTimeout(idle); idle = setTimeout(rest, 10000); }
  }
  // nothing to draw for ten seconds: the targets let go
  function rest() { if (!busy() && performance.now() - usedAt > 9000) try { free(); } catch (e) { fail('letting go', e); } }
  BV.run = (on) => { open = !!on; wake(); };

  // ---- ahead of its being looked at ----
  // The stage itself, once at the start before any shader is asked for there (warmup.js: a draw waits for all the drivers were told before
  // it): what the metal mirrors, the lamps' shadows, the sum, the film and the way back to the page, gone through with a plain block
  // (the shadows a second time: three.js has one material for all of them, and its shader is asked for anew where what is drawn goes from
  // one of many in one draw to one alone, for the lamps as they were a draw ago and with a picture on it or not - a body looked at for the
  // first time stopped the game on that. Both are made here)
  BV.stageUp = () => {
    try {
      if (ST || !BV.ok()) return;
      const S = stage(), o = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial()), w = 64, h = 64; o.position.y = 1.25; o.updateMatrixWorld(true); seen(o); S.turn.add(o);
      const vw = { T: targets('body', w, h), L: LIT.body, cam: S.cam, full: [w, h], off: [0, 0] }; pass(vw, 1);
      const g = new THREE.Group(), one = (m, many) => { const q = many ? new THREE.InstancedMesh(o.geometry, m, 1) : new THREE.Mesh(o.geometry, m); if (many) q.setMatrixAt(0, new THREE.Matrix4()); g.add(q); };
      const px = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), bare = new THREE.MeshBasicMaterial(), pic = new THREE.MeshBasicMaterial({ map: px }); px.needsUpdate = true;
      one(bare, true); one(pic); one(bare, true); one(bare); g.position.y = 1.25; g.updateMatrixWorld(true); g.children.forEach((q) => { if (q.isInstancedMesh) q.computeBoundingSphere(); }); seen(g); S.turn.add(g);
      pass(vw, 1); develop(vw, 1); read(vw, () => {});
      g.children.forEach((q) => { if (q.isInstancedMesh) q.dispose(); }); S.turn.remove(o, g); o.geometry.dispose(); for (const m of [o.material, bare, pic, px]) m.dispose(); wake();
    } catch (e) { fail('the stage', e); }
  };
  // Then, while the loading screen waits for the drivers' shaders and a little a frame on the title (warmup.js): the body of the class you
  // were last, in what it starts a run with, made up to where it could be drawn, its shaders asked for. What is cut for it is kept (HEADS,
  // FIG, HELD, ARMS): the first black has next to nothing left to do. ms: for how long now; true while there is more of it
  let AHEAD = null;
  BV.early = (ms) => {
    try {
      if (job || want || !ST || !BV.ok() || (AHEAD && !AHEAD.g)) return false;
      const c = G.Classes.last(), t0 = performance.now();
      if (!AHEAD || AHEAD.c !== c) {
        const k = G.Meta.kitOf(c), m = G.MELEE_BY_ID[k.melee], s = !!(m && SHIELD[m.model]), px = Math.round(BOX[0] * Math.min(1.5, U * (window.devicePixelRatio || 1)));
        const kit = { cls: k.cls, code: G.ArmorLook ? G.ArmorLook.kitCode(k.cls) : '-----', hand: k.gun ? { id: k.gun, atts: clean(k.atts), wear: 0 } : null, two: k.gun && k.cls === 'assault' && G.DualView ? { id: k.gun, atts: clean(k.atts), wear: 0 } : null, back: null, shield: s ? k.melee : null, blade: !k.gun && m && !s ? k.melee : null };
        AHEAD = { c, k: kitTag(kit) + '|' + px, g: makeBody(kit, px) };
      }
      do { const q = AHEAD.g.next(); if (q.done) { place(FIG); compile(q.value); AHEAD.g = null; return false; } } while (performance.now() - t0 < ms);
      return true;
    } catch (e) { AHEAD = { g: null }; fail('ahead of the first area', e); return false; }
  };
  // The body in what is worn now and the weapons carried, made behind an area's black (warmup.js): kept once they can be seen, at once if
  // they already can. The rest of the body's passes come in the play, a little at a time. BV.ease(): the black goes, no more hurry
  BV.prepare = () => {
    try { if (!BV.ok() || !FIGC || !want) return Promise.resolve(); BV.sync(); arms(G.player); } catch (e) { return Promise.resolve(); }
    return new Promise((ok) => { if (key === want && !still && !QUEUE.size) return ok(); (rush = rush || []).push(ok); wake(); });
  };
  BV.ease = () => calm();
  // In the play: a piece put on, taken off or broken is drawn anew before the screen is next opened; another weapon in the hands only once
  // it has stayed there a while and no shot has fallen for as long (they are changed with every fight). Until then the picture before it stands
  const HOLD = 5000; let was = '', since = 0;
  // (and the pictures of the weapons in the hands and in the bag, as the screen shows them: invui.js pcWeapons, the cells)
  function arms(P) {
    const l = G.weapons.gunSlots().filter(Boolean).map((w) => ({ kind: 'gun', id: w.def.id, atts: w.atts })), m = P.melee && P.melee.def; if (m && m.id !== (G.BARE_MELEE || 'fists')) l.push({ kind: 'melee', id: m.id });
    for (const it of (P.bag && P.bag.items) || []) if (it.type === 'gun' || it.type === 'melee') l.push({ kind: it.type, id: it.id, atts: it.gun && it.gun.atts });
    for (const o of l) { const h = BV.gunHTML(Object.assign({ view: 'side', w: 1, h: 1 }, o)), key = h && h.split('data-bv="')[1].split('@')[0]; if (key && !STILL.has(key) && !QUEUE.has(key)) { QUEUE.set(key, { o: WANTS.get(key), who: new Set() }); wake(); } }
  }
  setInterval(() => {
    try {
      const GM = G.game, P = G.player; if (open || !want || !FIGC || !GM || !/^(playing|paused|modal)$/.test(GM.state) || !GM.run || GM.transitioning || GM._warming || !P || P.dead || document.hidden || !BV.ok()) return;
      const k = kitTag(BV.kitOf(P)), t = performance.now(), worn = (s) => s.split('|').slice(0, 2).join('|'); if (k !== was) { was = k; since = t; }
      // (another class, chosen in the hall: a figure of its own, begun at once, a little at a time, and ready before the bag is first opened)
      if (k.split('|')[0] !== want.split('|')[0]) { BV.sync(); return; }
      const kept = t - since >= HOLD && G.game.time - Math.max(P.lastShotT || 0, P.lastHurtT || 0) > HOLD / 1000; if (!want.startsWith(k + '|') && (kept || worn(k) !== worn(want))) BV.sync(); else if (kept && !job) arms(P);
    } catch (e) { fail('looking after it', e); }
  }, 400);

  // How the pictures are laid on the page, gone through once in an unseen box (invui.js ghost, behind the loading screen): the browser makes
  // a way of drawing on the GPU for each - the blur, a weapon drawn larger or smaller than it was taken, straight or turned - the first time
  // it is used, and the first opening of the screen waited on it. u: the page's design px. Gives back what takes the box away
  BV.rehearse = (into, u) => {
    const box = document.createElement('div'), mk = (w, h) => { const c = document.createElement('canvas'); c.width = w || 1; c.height = h || 1; c.style.cssText = 'position:absolute;left:0;top:0;width:300px'; box.appendChild(c); return c; };
    box.style.cssText = 'position:absolute;left:0;top:0;width:300px;height:300px;overflow:hidden';
    try {
      const px = Math.round(BOX[0] * Math.min(1.5, (u || 1) * (window.devicePixelRatio || 1))), pic = (w, h) => { const im = new ImageData(w, h); for (let k = 0; k < im.data.length; k += 4) { im.data[k] = im.data[k + 1] = im.data[k + 2] = k >> 6 & 255; im.data[k + 3] = k >> 9 & 255; } return picOf(im); };
      put(pic(px, Math.round((END - TOP) * px / BOX[0])), mk(), mk());
      for (const raw of [pic(120, 44), pic(640, 260)]) for (const turn of [0, -32]) { const c = mk(236, 118); c.dataset.bv = `-@0.5,0.5,${turn}`; lay(c, raw); }
      into.appendChild(box);
    } catch (e) { /* drawn as the screen first opens */ }
    return () => box.remove();
  };

  // what the context took with it, and what is let go when asked
  function forget() { READS.length = 0; job = still = null; QUEUE.clear(); if (ENV) { ENV = null; } if (ST) { ST.rts = {}; for (const l of [ST.key, ST.rim, ST.sky]) l.shadow.map = null; } key = want = ''; }
  BV.dispose = () => { try { job = null; dropReads(); if (live()) free(); } catch (e) { fail('letting go', e); } };
  BV.info = () => ({ key, want, pass: job ? job.n : key ? PASSES : 0, of: PASSES, ms: Math.round(doneMs), px: FIGC ? [FIGC.width, FIGC.height] : [0, 0], figs: FIG ? 1 : 0, guns: STILL.size, spent: +spent.toFixed(1), left: QUEUE.size + (still ? 1 : 0) });
})();
