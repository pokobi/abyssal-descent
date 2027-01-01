'use strict';
// Surfaces and shapes for the finer look.
//  * The world's textures (textures.js makes them on the CPU, colour and normal) are baked again here on the GPU, at a finer grain and
//    with a third texture - occlusion and roughness - and written back into the same texture objects, so every material that already
//    holds one picks it up.
//  * rbox: a box with its edges rounded, cut to the size asked for (a unit box stretched to size cannot be rounded evenly).
(function () {
  const X = G.GFX = {};
  X.stats = { tex: 0, hand: 0, surf: 0 }; // (ms spent making things, for the record)
  // tileable noise (GLSL): every function takes a period, so a texture built from them repeats without a seam
  X.NOISE = /* glsl */`
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p, float per, float seed){
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 s = vec2(seed * 13.7, seed * 5.3);
  float a = hash12(mod(i, per) + s), b = hash12(mod(i + vec2(1., 0.), per) + s), c = hash12(mod(i + vec2(0., 1.), per) + s), d = hash12(mod(i + vec2(1., 1.), per) + s);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 uv, float per, float seed){ float a = .5, s = 0., n = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(uv * per, per, seed + float(i) * 7.); n += a; a *= .5; per *= 2.; } return s / n; }
float fbm3(vec2 uv, float per, float seed){ float a = .5, s = 0., n = 0.; for (int i = 0; i < 3; i++) { s += a * vnoise(uv * per, per, seed + float(i) * 7.); n += a; a *= .5; per *= 2.; } return s / n; }
float vnA(vec2 p, vec2 per, float seed){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 s = vec2(seed * 13.7, seed * 5.3);
  float a = hash12(mod(i, per) + s), b = hash12(mod(i + vec2(1., 0.), per) + s), c = hash12(mod(i + vec2(0., 1.), per) + s), d = hash12(mod(i + vec2(1., 1.), per) + s);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbmA(vec2 uv, vec2 per, float seed){ float a = .5, s = 0., n = 0.; for (int i = 0; i < 5; i++) { s += a * vnA(uv * per, per, seed + float(i) * 7.); n += a; a *= .5; per *= 2.; } return s / n; }
float ridge(vec2 uv, float per, float seed){ float a = .5, s = 0., n = 0.; for (int i = 0; i < 4; i++) { float v = 1. - abs(vnoise(uv * per, per, seed + float(i) * 3.) * 2. - 1.); s += a * v * v; n += a; a *= .5; per *= 2.; } return s / n; }
vec3 voro(vec2 uv, float per, float seed){
  vec2 p = uv * per, i = floor(p), f = fract(p); float d1 = 9., d2 = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), o = hash22(c + seed * 13.), r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash12(c + seed * 5. + .7); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
// coursed stone: rows of blocks, each row with its own count of blocks and its joints shifted a little.
// d: distance to the nearest joint (as a part of the texture's width), id: a number per block, lp: place within the block (0..1)
void ashlar(vec2 uv, float rows, float colsBase, float seed, out float d, out float id, out vec2 lp){
  float y = uv.y * rows, r = floor(y), fy = y - r; r = mod(r, rows);
  float cols = colsBase + floor(hash12(vec2(r, seed)) * 3.) - 1.;
  float x = uv.x * cols + hash12(vec2(r, seed + 3.)) * cols;
  float k = floor(x);
  float b0 = k + (hash12(vec2(mod(k, cols), r) + seed) - .5) * .4;
  if (x < b0) { k -= 1.; b0 = k + (hash12(vec2(mod(k, cols), r) + seed) - .5) * .4; }
  float b1 = k + 1. + (hash12(vec2(mod(k + 1., cols), r) + seed) - .5) * .4;
  if (x > b1) { k += 1.; b0 = b1; b1 = k + 1. + (hash12(vec2(mod(k + 1., cols), r) + seed) - .5) * .4; }
  float dx = min(x - b0, b1 - x) / cols, dy = min(fy, 1. - fy) / rows;
  d = min(dx, dy); id = hash12(vec2(mod(k, cols), r) + seed * 3.1 + 11.); lp = vec2((x - b0) / (b1 - b0), fy);
}
vec3 S(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }   // a colour thought of as on the screen, to linear
`;
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const FS = (body) => `precision highp float; varying vec2 vUv; uniform int mode;
${X.NOISE}
${body}
void main(){ float h, r, m; vec3 c; mat(vUv, h, c, r, m); if (mode == 0) gl_FragColor = vec4(c, 1.); else gl_FragColor = vec4(h, r, m, 1.); }`;
  // from the height (r of tH; g roughness, b metalness): the normal, or occlusion / roughness / metalness and, in alpha, the height
  // itself (nothing reads it yet: kept for a material that would sink the joints by it)
  const FS2 = `precision highp float; varying vec2 vUv; uniform sampler2D tH; uniform int mode; uniform float texel; uniform float nStr; uniform float aoStr;
void main(){
  vec4 s = texture2D(tH, vUv); float h = s.r;
  if (mode == 0) {
    float hx = texture2D(tH, vUv + vec2(texel, 0.)).r, hx0 = texture2D(tH, vUv - vec2(texel, 0.)).r, hy = texture2D(tH, vUv + vec2(0., texel)).r, hy0 = texture2D(tH, vUv - vec2(0., texel)).r;
    vec3 n = normalize(vec3((hx0 - hx) * nStr, (hy0 - hy) * nStr, 1.));
    gl_FragColor = vec4(n * .5 + .5, 1.); return;
  }
  float acc = 0.;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, rr = texel * (2. + float(i) * 1.6); acc += max(0., texture2D(tH, vUv + vec2(cos(a), sin(a)) * rr).r - h); }
  gl_FragColor = vec4(clamp(1. - acc / 12. * aoStr, 0., 1.), clamp(s.g, 0.03, 1.), clamp(s.b, 0., 1.), clamp(h, 0., 1.));
}`;
  let quad, cam, scene, mat2;
  // (pic: the surface is worked from a picture of its own as well, its uniform tR - given to it as it is baked)
  const surfMat = (body, pic) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS(body), depthTest: false, depthWrite: false, uniforms: pic ? { mode: { value: 0 }, tR: { value: null } } : { mode: { value: 0 } } });
  function ready() {
    if (quad) return;
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); scene = new THREE.Scene(); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
    mat2 = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS2, depthTest: false, depthWrite: false, uniforms: { tH: { value: null }, mode: { value: 0 }, texel: { value: 1 }, nStr: { value: 1 }, aoStr: { value: 3 } } });
  }
  // start the making of every surface's program at once: the driver builds them side by side while the first ones are being used
  // (one after another they took four seconds; this way, about one)
  // (asked twice: when the renderer is made (game.js boot), and by upgradeTextures for what has been added to the lists since)
  const pending = {}, kicked = new Set();
  X.kick = function (renderer) {
    ready();
    const tmp = new THREE.Scene(), add = (m) => { const q = new THREE.Mesh(quad.geometry, m); q.frustumCulled = false; tmp.add(q); };
    const one = (k, mk) => { if (kicked.has(k)) return; kicked.add(k); add(pending[k] = mk()); };
    for (const k in SRC) one('w:' + k, () => surfMat(SRC[k][1]));
    if (X.EXSRC) for (const k in X.EXSRC) one('x:' + k, () => surfMat(X.EXSRC[k][2], X.EXSRC[k][3]));
    if (X.ISRC) for (const k in X.ISRC) one('i:' + k, () => surfMat(X.ISRC[k][2]));
    for (const k in SPR) one('s:' + k, () => sprMat(SPR[k][1]));
    if (!tmp.children.length) return;
    add(mat2);
    // (made as they will be drawn: into a target of their own - linear colour out, no tone mapping - not as to the screen, or each was
    // made again at its bake: the world's at the loading screen, one after another, and a field's own ones as the field was first built)
    const rt0 = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), prev = renderer.getRenderTarget();
    try { renderer.setRenderTarget(rt0); renderer.compile(tmp, cam); } catch (e) { /* (each is then made when first used) */ } finally { renderer.setRenderTarget(prev); rt0.dispose(); }
  };
  X.pendingMat = (key) => { const m = pending[key]; delete pending[key]; return m; };
  // bake one surface: three square targets (colour in sRGB, normal, occlusion / roughness / metalness)
  X.maxPx = 0; // (when set, the most pixels across any baked surface: phones, game.js MOBILE_CAP.tex)
  X.bake = function (renderer, px, body, o) {
    o = o || {}; ready();
    if (X.maxPx > 0) px = Math.min(px, X.maxPx);
    const mat = o.mat || surfMat(body, o.pic), pic = o.pic ? (mat.uniforms.tR.value = o.pic()) : null;
    const rt = (srgb) => { const t = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8 }); if (srgb) t.texture.colorSpace = THREE.SRGBColorSpace; return t; };
    const hgt = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false, type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const out = [rt(true), rt(false), rt(false)], prev = renderer.getRenderTarget(), ac = renderer.autoClear;
    renderer.autoClear = true;
    quad.material = mat; mat.uniforms.mode.value = 0; renderer.setRenderTarget(out[0]); renderer.render(scene, cam);
    mat.uniforms.mode.value = 1; renderer.setRenderTarget(hgt); renderer.render(scene, cam);
    quad.material = mat2; const u = mat2.uniforms; u.tH.value = hgt.texture; u.texel.value = 1 / px; u.nStr.value = (o.normal === undefined ? 1 : o.normal) * px / 64; u.aoStr.value = o.ao === undefined ? 3 : o.ao;
    u.mode.value = 0; renderer.setRenderTarget(out[1]); renderer.render(scene, cam);
    u.mode.value = 1; renderer.setRenderTarget(out[2]); renderer.render(scene, cam);
    renderer.setRenderTarget(prev); renderer.autoClear = ac; mat.dispose(); hgt.dispose(); if (pic) pic.dispose();
    for (const t of out) RT_OF.set(t.texture, t);
    return out;
  };
  // ---- a baked surface lives in the GPU memory of the renderer that baked it (the game's). Another renderer - the class screen's
  // figure, the weapon cards - has its own WebGL context, cannot see that texture, and samples it as black (colour, normal and
  // roughness / occlusion all zero: cloth, leather and gun metal come out as black shapes). X.portable gives such a renderer a copy:
  // each baked texture read back from the game's renderer once (cached), the materials of a model swapped for clones that use the
  // copies (cached per renderer and material; the game's own materials are left as they are)
  const RT_OF = new WeakMap(), PORT_T = new Map(), PORT_M = new WeakMap();
  // a texture of its own laying (repeat, offset) over the same picture. A baked one is drawn into a render target and has no picture to
  // send again: a plain clone of it uploads an empty one (WebGL throws in texSubImage2D, the surface is left plain). Its copy is given
  // the same texture of the GPU instead
  X.retile = function (t) {
    if (!t) return t;
    const c = t.clone(), rt = RT_OF.get(t);
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    if (rt || t.isRenderTargetTexture) {
      const R = G.renderer, p = R && R.properties.get(t);
      if (!p || !p.__webglTexture) return t;
      const q = R.properties.get(c); q.__webglTexture = p.__webglTexture; q.__webglInit = true;
      c.isRenderTargetTexture = true; c.version = 0; if (rt) RT_OF.set(c, rt);
    } else c.needsUpdate = true;
    return c;
  };
  const PORT_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap', 'anisotropyMap'];
  function portTex(t) {
    if (PORT_T.has(t)) return PORT_T.get(t);
    const rt = RT_OF.get(t), main = G.renderer; let d = null;
    if (rt && main) {
      try {
        const w = rt.width, h = rt.height, b = new Uint8Array(w * h * 4);
        main.readRenderTargetPixels(rt, 0, 0, w, h, b);   // (the rows as the target holds them: sampled the same way, flipY off)
        d = new THREE.DataTexture(b, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
        d.colorSpace = t.colorSpace; d.wrapS = t.wrapS; d.wrapT = t.wrapT; d.anisotropy = t.anisotropy || 1;
        d.generateMipmaps = true; d.minFilter = THREE.LinearMipmapLinearFilter; d.magFilter = THREE.LinearFilter;
        d.repeat.copy(t.repeat); d.offset.copy(t.offset); d.center.copy(t.center); d.rotation = t.rotation; d.matrixAutoUpdate = t.matrixAutoUpdate; d.matrix.copy(t.matrix); d.channel = t.channel;
        d.needsUpdate = true;
      } catch (e) { d = null; }
    }
    PORT_T.set(t, d); return d;
  }
  function portMat(m, mm) {
    if (!m) return m;
    const had = mm.get(m); if (had) return had;
    let c = null;
    for (const k of PORT_SLOTS) {
      const t = m[k]; if (!t || !RT_OF.has(t)) continue;
      const d = portTex(t); if (!d) continue;
      if (!c) { c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; }
      c[k] = d;
    }
    mm.set(m, c || m); if (c) mm.set(c, c);
    return c || m;
  }
  X.portable = function (root, renderer) {
    if (!root || !renderer || renderer === G.renderer) return root;
    let mm = PORT_M.get(renderer); if (!mm) PORT_M.set(renderer, (mm = new WeakMap()));
    root.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => portMat(m, mm)) : portMat(o.material, mm); });
    return root;
  };
  // the baked surfaces of a model read back now, ahead of its preview (behind the loading screen): how many were read, in what time
  X.portRead = function (root) {
    const t0 = performance.now(); let n = 0;
    if (root) root.traverse((o) => { const ms = !o.material ? [] : Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) for (const k of PORT_SLOTS) { const t = m && m[k]; if (t && RT_OF.has(t) && !PORT_T.has(t)) { portTex(t); n++; } } });
    return { n, ms: Math.round(performance.now() - t0) };
  };

  // ---- the world's surfaces. Each keeps the layout of the one it replaces (rows and columns of stone, the way the planks run, the
  // emblem on the cloth) and its lightness, because the colour of a place is laid over it. [normal strength, GLSL] ----
  // Masonry is built as a mason builds it: every stone its own block, with its own length, colour, tilt and wear; its arris rounded and
  // knocked off in places; the joint between stones a recess of mortar (lighter lime, eroded deeper here, smeared over a worn edge
  // there, dirt and moss gathered in it) - never a ruled black line. The courses stay where world.js expects them (rows per repeat:
  // bricks 8, ashlar 4): their bed joints lie on uv.y * rows = whole numbers, bent by a few millimetres at most.
  const MASON = `
float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float jit(float j, float n, float r, float sd, float sp){ return (hash12(vec2(mod(j, n), r) + sd) - .5) * sp; }
// a head joint left out (two stones taken as one long one): never two running, so a stone spans two places at most
float gone(float j, float n, float r, float sd, float mg){ return step(hash12(vec2(mod(j, n), r) + sd + 17.), mg) * step(mg, hash12(vec2(mod(j - 1., n), r) + sd + 17.)); }
// a coursed wall: R courses per repeat, about C stones to a course (one more or one less, course by course), the head joints spread
// unevenly by sp and now and then left out (mg). lc: the place within the stone from its middle, hs: its half size (both in uv)
void units(vec2 uv, float R, float C, float sp, float mg, float sd, out vec2 lc, out vec2 hs, out float id){
  float y = uv.y * R, r = floor(y), fy = y - r; r = mod(r, R);
  float n = max(1., C + floor(hash12(vec2(r, sd)) * 3.) - 1.);
  float x = uv.x * n + hash12(vec2(r, sd + 3.)) * n, k = floor(x);
  float b0 = k + jit(k, n, r, sd, sp); if (x < b0) { k -= 1.; b0 = k + jit(k, n, r, sd, sp); }
  float b1 = k + 1. + jit(k + 1., n, r, sd, sp); if (x > b1) { k += 1.; b0 = b1; b1 = k + 1. + jit(k + 1., n, r, sd, sp); }
  if (gone(k + 1., n, r, sd, mg) > .5) b1 = k + 2. + jit(k + 2., n, r, sd, sp);
  else if (gone(k, n, r, sd, mg) > .5) { k -= 1.; b0 = k + jit(k, n, r, sd, sp); }
  lc = vec2((x - (b0 + b1) * .5) / n, (fy - .5) / R); hs = vec2((b1 - b0) * .5 / n, .5 / R);
  id = hash12(vec2(mod(k, n), r) + sd * 3.1 + 11.);
}
// one stone laid in its mortar. ed: how far in from the joint (uv), the stone's numbers i (0..1 each), its face height (before the
// arris), the arris width bev, the chips' reach cw and how often (cf); hm: the mortar's height. Out: height, and how much is mortar
float lay(float ed, float face, float bev, float chip, float cw, float hm, out float isM){
  float t = clamp(ed / bev, 0., 1.), prof = 1. - (1. - t) * (1. - t);
  float sh = hm - .1 + (face - hm + .1) * prof;
  float c = chip * smoothstep(cw, cw * .25, ed); sh = mix(sh, hm - .06 + (face - hm + .06) * clamp(ed / cw, 0., 1.) * .8, c);
  sh = ed < 0. ? -1. : sh;
  float m = hm - max(ed, 0.) * 36.;
  isM = step(sh, m); return max(sh, m);
}
// water and dirt run down a wall in streaks (v is up on a wall): in some stretches only, of uneven width
float streak(vec2 uv, float per, float sd){
  float s = vnA(vec2(uv.x * per, uv.y * 2.), vec2(per, 2.), sd) * .6 + vnA(vec2(uv.x * per * 3., uv.y * 4.), vec2(per * 3., 4.), sd + 1.) * .4;
  return smoothstep(.56, .8, s) * smoothstep(.45, .7, fbm3(uv, 3., sd + 2.));
}
// broken faces: each cell a plane of its own slant (sl) and height, blended with its neighbour over bw next to the border (narrow: a
// sharp fresh break, wide: a worn one), so the surface stays whole - creases and small steps, never a crack
float facets(vec2 uv, float per, float sd, float sl, float bw){
  vec2 p = uv * per, i = floor(p), f = fract(p); float d1 = 9., d2 = 9., h1 = 0., h2 = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), r = g + hash22(c + sd) - f; float d = dot(r, r);
    float hp = (hash12(c + sd + 3.) - .5) * .5 + dot((hash22(c + sd + 7.) - .5) * sl, -r);
    if (d < d1) { d2 = d1; h2 = h1; d1 = d; h1 = hp; } else if (d < d2) { d2 = d; h2 = hp; }
  }
  return mix(h1, h2, .5 * smoothstep(bw, 0., sqrt(d2) - sqrt(d1)));
}
// pits where softer grains have weathered out: few, of every size
float pits(vec2 uv, float per, float sd, float k){ vec3 v = voro(uv, per, sd); float r = .08 + .2 * hash12(vec2(v.z * 17., sd)); return smoothstep(r, r * .3, v.x) * step(1. - k, v.z); }
`;
  const SRC = X.SRC = {};
  // (small dressed stones in courses, a quarter to a third of a metre high and of every length: rough, pillowed faces, broken arrises,
  // wide lime joints that the weather has eaten into)
  SRC.bricks = [1.25, MASON + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = uv + (vec2(fbm3(uv, 7., 1.), fbm3(uv, 7., 2.)) - .5) * .005;
  vec2 lc, hs; float id; units(w, 8., 4., .74, .17, 11., lc, hs, id);
  float i1 = hash12(vec2(id * 41.7, 1.)), i2 = hash12(vec2(id * 13.3, 2.)), i3 = hash12(vec2(id * 7.1, 3.)), i4 = hash12(vec2(id * 3.7, 4.)), i5 = hash12(vec2(id * 29.9, 5.));
  float e1 = fbm3(uv, 30., 5.), e2 = vnoise(uv * 150., 150., 6.);
  float d = -sdRB(lc, hs, .004 + i1 * .018) + (e1 - .5) * .011 + (e2 - .5) * .0026;
  float mw = .0022 + .0018 * fbm3(uv, 11., 8.), ed = d - mw;
  vec2 q = lc / hs;
  float mid = fbm(uv + id * .73, 9., 4.), fine = fbm(uv, 40., 5.), grit = vnoise(uv * 480., 480., 7.);
  // the face: pillowed and pitched by the hammer into small broken planes (a rough-dressed stone), a little out of true; pits where
  // the softer grains weathered out
  float pil = (1. - q.x * q.x * q.x * q.x) * (1. - q.y * q.y) * (.08 + i2 * .16);
  float pf = facets(uv + id * .19, 30., 13., 1.4, .14 + i3 * .12);
  float face = .56 + (i3 - .5) * .08 + pil + pf * (.04 + i4 * .04) + q.x * (i4 - .5) * .07 + q.y * (i5 - .5) * .06 + (mid - .5) * .12 + (fine - .5) * .06 + (grit - .5) * .025;
  float pt = pits(uv + id * .31, 46., 8., .1 * step(.5, i1)); face -= pt * .035;
  float ero = fbm3(uv, 13., 21.), hm = .38 + (grit - .5) * .05 - smoothstep(.45, .75, ero) * .16, isM;
  float chip = smoothstep(.58, .64, fbm3(uv + id, 16., 9.));
  h = lay(ed, face, .0025 + i2 * .004, chip, .006 + i3 * .008, hm, isM);
  // colour: each stone from its own bed (a little warmer or greyer, lighter or darker), mottled, a fresh break pale, grime toward the
  // joints; the mortar a dirty lime about as dark as the stone, darker where it is eaten back and earth has settled in it, green in
  // the damp
  float v = .62 + (i1 - .5) * .18 + (i5 > .9 ? -.1 : 0.) + (i4 > .94 ? .08 : 0.);
  vec3 tone = mix(vec3(1., .96, .915), vec3(.965, .965, .965), i2); tone = mix(tone, vec3(1., .93, .84), step(.9, i3) * .5);
  vec3 stone = tone * v * (1. + (mid - .5) * .24 + (fine - .5) * .14 + (grit - .5) * .1 + pf * .05);
  float brk = clamp(1. - ed / (.006 + i3 * .008), 0., 1.) * chip;
  stone *= 1. + brk * .1 - pt * .12 - smoothstep(.012, .0, ed) * (1. - brk) * .1;
  stone *= 1. - streak(uv, 16., 31.) * .16 - smoothstep(.3, -.6, q.y) * (1. - q.x * q.x) * .05;
  float dirt = smoothstep(.34, .24, hm), moss = smoothstep(.62, .8, fbm3(uv, 6., 12.)) * dirt;
  vec3 mort = vec3(.56, .545, .51) * (.8 + grit * .25 + (fine - .5) * .3 + (mid - .5) * .2);
  mort = mix(mort, vec3(.3, .27, .23) * (.8 + fine * .4), dirt * .8); mort = mix(mort, vec3(.33, .38, .24), moss * .6);
  float damp = smoothstep(.5, .76, fbm3(uv, 3., 3.) + (mid - .5) * .25);
  vec3 c = mix(stone, mort, isM) * mix(vec3(1.), vec3(.8, .82, .76), damp * .75);
  col = S(c * 1.26);
  rough = mix(.9 - brk * .08 + (fine - .5) * .1, .98, isM) - damp * .14; metal = 0.;
}`];
  // (big dressed blocks, four courses to a repeat: tight lime joints, a smoothed margin round each face and the field within it pecked
  // by the point, arrises a little worn and knocked, now and then a skin scaled away or a hairline crack wandering across a block)
  SRC.ashlar = [1.0, MASON + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = uv + (vec2(fbm3(uv, 5., 1.), fbm3(uv, 5., 2.)) - .5) * .003;
  vec2 lc, hs; float id; units(w, 4., 2., .55, .1, 23., lc, hs, id);
  float i1 = hash12(vec2(id * 41.7, 1.)), i2 = hash12(vec2(id * 13.3, 2.)), i3 = hash12(vec2(id * 7.1, 3.)), i4 = hash12(vec2(id * 3.7, 4.)), i5 = hash12(vec2(id * 29.9, 5.));
  float e1 = fbm3(uv, 28., 5.), e2 = vnoise(uv * 170., 170., 6.);
  float d = -sdRB(lc, hs, .0015 + i1 * .005) + (e1 - .5) * .0026 + (e2 - .5) * .001;
  float mw = .0013 + .0011 * fbm3(uv, 9., 8.), ed = d - mw;
  vec2 q = lc / hs;
  float mid = fbm(uv + id * .73, 10., 4.), fine = fbm(uv, 48., 5.), grit = vnoise(uv * 520., 520., 7.);
  float marg = smoothstep(.007, .01, ed + (e1 - .5) * .002), peck = vnoise(uv * 330. + id * 31., 330., 12.);
  float sug = vnoise(vec2(uv.x * 2. + uv.y, uv.y * 2. - uv.x) * 230., 230., 15.);
  float face = .6 + (i3 - .5) * .04 + q.x * (i4 - .5) * .03 + q.y * (i5 - .5) * .03 + (mid - .5) * .085 + (fine - .5) * .04 + (grit - .5) * .012 + marg * (peck - .5) * .02 + (sug - .5) * .02 * (.4 + i2);
  // (a skin scaled away in small patches, most about the corners and low on the block: a crisp edge, the break rough)
  float scl = smoothstep(.72, .75, fbm3(uv + id * 1.37, 26., 14.) + abs(q.x * q.y) * .14 - q.y * .04 + (i3 - .5) * .16) * step(.6, i2);
  face -= scl * (.032 + (fine - .5) * .025 + (grit - .5) * .02);
  // (a hairline crack in one block in eight: up from a bed joint, leaning, wandering, dying out part way)
  float ca = 1.5708 + (i4 - .5) * 1.1; vec2 cdir = vec2(cos(ca), sin(ca)), cn = vec2(-cdir.y, cdir.x);
  float al = dot(lc, cdir), ac = dot(lc, cn) - (i2 - .5) * hs.x + (vnoise(vec2(al * 300., id * 50.), 999., 41.) - .5) * .003 + (vnoise(vec2(al * 60., id * 50.), 999., 42.) - .5) * .014;
  float cr = step(.875, i5) * smoothstep(.0016, .0004, abs(ac)) * smoothstep(-hs.y + (.5 + i3) * hs.y, -hs.y + (.3 + i3) * hs.y, al);
  face -= cr * .06;
  float ero = fbm3(uv, 11., 21.), hm = .4 + (grit - .5) * .03 - smoothstep(.5, .78, ero) * .14, isM;
  float chip = smoothstep(.62, .67, fbm3(uv + id, 14., 9.));
  h = lay(ed, face, .0012 + i2 * .002, chip, .004 + i3 * .006, hm, isM);
  float v = .74 + (i1 - .5) * .36 + (i4 > .93 ? .09 : 0.) + (i4 < .06 ? -.13 : 0.);
  vec3 tone = mix(vec3(1., .955, .9), vec3(.955, .96, .965), i2); tone = mix(tone, vec3(1., .93, .83), step(.88, i3) * .55);
  vec3 stone = tone * v * (1. + (mid - .5) * .3 + (fine - .5) * .15 + (grit - .5) * .06 + marg * (peck - .5) * .035 + (sug - .5) * .05);
  float brk = clamp(1. - ed / (.004 + i3 * .006), 0., 1.) * chip;
  stone *= 1. + brk * .1 + scl * .03 - cr * .35 - smoothstep(.008, .0, ed) * (1. - brk) * .06;
  stone = mix(stone, stone * vec3(1.04, .98, .92), scl * .55);
  stone *= (1. - streak(uv, 12., 31.) * .14 - smoothstep(.1, -.9, q.y) * .08 * (.5 + i2)) * (1.03 - marg * .03);
  float dirt = smoothstep(.4, .33, hm);
  vec3 mort = vec3(.7, .68, .64) * (.84 + grit * .28 + (fine - .5) * .2);
  mort = mix(mort, vec3(.34, .31, .27) * (.8 + fine * .4), dirt * .75);
  // (the damp and grime of the wall itself, in broad patches that do not stop at the joints)
  float damp = smoothstep(.5, .76, fbm3(uv, 3., 3.) + (mid - .5) * .25), grime = smoothstep(.52, .8, fbm3(uv, 8., 44.)) * (.6 + .4 * i3);
  vec3 c = mix(stone, mort, isM) * mix(vec3(1.), vec3(.74, .77, .7), damp * .9) * (1. - grime * .22);
  c = mix(c, c * vec3(.8, .88, .72), smoothstep(.62, .84, fbm3(uv, 5., 45.)) * damp * .7);
  col = S(c * 1.135);
  rough = mix(.86 - brk * .06 + scl * .08 + (fine - .5) * .1, .97, isM) - damp * .14; metal = 0.;
}`];
  // (a floor of laid slabs, four courses to a repeat as before: each slab its own stone and its own wear - dished where feet went,
  // some sunk or tilted a little, one in five cracked across with the parts not quite level, corners broken; tight joints filled
  // with packed earth and grit, the damp lying in the hollows. No dark lines drawn across a slab)
  SRC.flag = [1.15, MASON + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = uv + (vec2(fbm3(uv, 6., 1.), fbm3(uv, 6., 2.)) - .5) * .006;
  vec2 lc, hs; float id; units(w, 4., 3., .7, .1, 37., lc, hs, id);
  float i1 = hash12(vec2(id * 41.7, 1.)), i2 = hash12(vec2(id * 13.3, 2.)), i3 = hash12(vec2(id * 7.1, 3.)), i4 = hash12(vec2(id * 3.7, 4.)), i5 = hash12(vec2(id * 29.9, 5.));
  float e1 = fbm3(uv, 24., 5.), e2 = vnoise(uv * 140., 140., 6.);
  float d = -sdRB(lc, hs, .004 + i1 * .012) + (e1 - .5) * .008 + (e2 - .5) * .002;
  float mw = .0016 + .0016 * fbm3(uv, 9., 8.), ed = d - mw;
  vec2 q = lc / hs;
  float mid = fbm(uv + id * .73, 8., 4.), fine = fbm(uv, 40., 5.), grit = vnoise(vec2(uv.x * 2. + uv.y, uv.y * 2. - uv.x) * 200., 200., 7.);
  float sink = (i3 - .5) * .05 + q.x * (i4 - .5) * .025 + q.y * (i5 - .5) * .025;
  float dish = (1. - q.x * q.x) * (1. - q.y * q.y) * (.02 + i2 * .05);
  // the crack: a wandering line across the slab, the part beyond it a little higher or lower
  float ca = i4 * 3.1416; vec2 cdir = vec2(cos(ca), sin(ca)), cn = vec2(-cdir.y, cdir.x);
  float cd = dot(lc - hs * (vec2(i2, i5) - .5) * .8, cn) + (vnoise(vec2(dot(lc, cdir) * 160., id * 40.), 9973., 43.) - .5) * .004 + (vnoise(vec2(dot(lc, cdir) * 30., id * 40.), 9973., 44.) - .5) * .012;
  float crk = step(.8, i1), cr = crk * smoothstep(.0016, .0004, abs(cd));
  float face = .58 + sink - dish + crk * step(0., cd) * (i3 - .5) * .05 + (mid - .5) * .07 + (fine - .5) * .035 + (grit - .5) * .015;
  float pt = pits(uv + id * .3, 50., 8., .06); face -= pt * .03 + cr * .08;
  float hm = .34 + (grit - .5) * .04, isM;
  float chip = smoothstep(.58, .64, fbm3(uv + id, 14., 9.));
  float cw = step(.45, hash12(vec2(id * 7. + sign(q.x), sign(q.y) + 3.)));
  chip = max(chip, smoothstep(.62, .92, min(abs(q.x), abs(q.y))) * cw);
  h = lay(ed, face, .002 + i2 * .003, chip, .006 + i3 * .01, hm, isM);
  // colour: each slab its own (warmer, greyer, now and then a much paler or darker one: a replacement); the worn ones paler and
  // smoother in their dish; grime toward the joints; damp in the hollows; earth and grit in the joints, moss here and there
  float v = .66 + (i1 - .5) * .22 + (i5 > .92 ? .1 : 0.) + (i5 < .07 ? -.12 : 0.);
  vec3 tone = mix(vec3(1., .96, .915), vec3(.955, .96, .965), i2); tone = mix(tone, vec3(1., .93, .84), step(.88, i3) * .5);
  float worn = smoothstep(.4, .8, i4) * dish / (.02 + i2 * .05);
  vec3 stone = tone * v * (1. + (mid - .5) * .2 + (fine - .5) * .12 + (grit - .5) * .07);
  stone *= 1. + worn * .08 - smoothstep(.02, .0, ed) * .1 - pt * .1 - cr * .45;
  float damp = smoothstep(.55, .8, fbm3(uv, 3., 31.) + dish * 3. - sink * 2.);
  stone *= 1. - damp * .2;
  vec3 mort = vec3(.32, .28, .23) * (.75 + fine * .5 + (grit - .5) * .25);
  mort = mix(mort, vec3(.27, .31, .19), smoothstep(.62, .8, fbm3(uv, 6., 12.)) * .5);
  col = S(mix(stone, mort, isM) * 1.19);
  rough = mix(.92 - worn * .2 - damp * .3 + (fine - .5) * .08, 1., isM); metal = 0.;
}`];
  // (a paving of broken flags as the old road was laid: big flat stones of every shape, their tops nearly level and only a little rounded
  // at the edge; narrow joints, one to two and a half centimetres, sunk and packed with earth, grit and moss; each stone its own colour,
  // the ones where feet go worn smoother and paler. No white rims, no honeycomb of dark lines)
  SRC.cobble = [1.25, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = uv + (vec2(fbm3(uv, 6., 1.), fbm3(uv, 6., 2.)) - .5) * .03 + (vec2(fbm3(uv, 19., 3.), fbm3(uv, 19., 4.)) - .5) * .006;
  vec3 v = voro(w, 7., 41.); float e = v.y - v.x;
  float i1 = hash12(vec2(v.z * 41.7, 1.)), i2 = hash12(vec2(v.z * 13.3, 2.)), i3 = hash12(vec2(v.z * 7.1, 3.)), i4 = hash12(vec2(v.z * 3.7, 4.));
  float mid = fbm(uv, 12., 4.), fine = fbm(uv, 48., 5.), grit = vnoise(vec2(uv.x * 2. + uv.y, uv.y * 2. - uv.x) * 220., 220., 6.);
  // (the joint: e is about twice the distance to it in cells of a seventh of the repeat; ragged along its length)
  float ew = e + (fine - .5) * .025 + (grit - .5) * .01;
  float gw = .035 + .045 * fbm3(uv, 7., 9.);
  float st = smoothstep(gw, gw + .02, ew);
  float edge = smoothstep(gw, gw + .16, ew);
  // (a flat top, tilted or sunk a little stone by stone, its edge rounded over a short way, never domed)
  float top = .56 + (i3 - .5) * .07 + (i2 - .5) * .03 * (v.x * 3.) + (mid - .5) * .06 + (fine - .5) * .05 + (grit - .5) * .02 - (1. - edge) * .05;
  float gap = .4 + fbm3(uv, 30., 7.) * .06 + (grit - .5) * .03;
  h = mix(gap, top, st);
  float worn = smoothstep(.45, .85, fbm3(uv, 2., 22.)) * (.5 + i4 * .5);
  float val = .62 + (i1 - .5) * .24 + (i3 > .93 ? .07 : 0.) + (i3 < .08 ? -.08 : 0.);
  vec3 tone = mix(vec3(1., .96, .91), vec3(.95, .96, .97), i2); tone = mix(tone, vec3(1., .92, .82), step(.82, i4) * .4);
  vec3 c = tone * val * (1. + (mid - .5) * .24 + (fine - .5) * .16 + (grit - .5) * .08);
  c *= (1. + worn * .1) * (.86 + .14 * edge);
  float moss = smoothstep(.55, .75, fbm3(uv, 4., 21.)) * (1. - st);
  vec3 ga = mix(vec3(.31, .27, .22), vec3(.26, .31, .18), moss) * (.7 + fine * .5);
  col = S(mix(ga, c, st) * 1.37);
  rough = mix(1., .88 - worn * .22 + (fine - .5) * .1, st); metal = 0.;
}`];
  // (fine dressed limestone - cornices, copings, posts: a soft cloud of tone, a fine grit, a few small hollows weathered out of every
  // size, a faint wandering vein, the skin flaked in a patch here and there, grime in broad stains. No ruled lines, no rows of dots)
  SRC.smooth = [0.6, MASON + `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float big = fbm3(uv, 3., 53.), mid = fbm(uv, 12., 4.), fine = fbm(uv, 48., 5.), grit = vnoise(vec2(uv.x * 2. + uv.y, uv.y * 2. - uv.x) * 260., 260., 6.);
  float pt = pits(uv, 26., 8., .07) * (.5 + .5 * smoothstep(.4, .7, big));
  float vr = 1. - abs(fbm(uv + vec2(fbm3(uv, 2., 7.), fbm3(uv, 2., 8.)) * .2, 3., 9.) * 2. - 1.);
  float vein = smoothstep(.955, .99, vr) * smoothstep(.45, .65, fbm3(uv, 4., 10.));
  float scl = smoothstep(.69, .71, fbm3(uv, 10., 14.) + (fine - .5) * .08);
  h = .6 + (mid - .5) * .12 + (fine - .5) * .06 + (grit - .5) * .03 - pt * .06 - scl * (.025 + (grit - .5) * .02) - vein * .01;
  vec3 c = vec3(.86) * (.86 + mid * .2 + (fine - .5) * .1 + (grit - .5) * .06);
  c = mix(c, c * vec3(.8, .8, .78), smoothstep(.55, .78, big) * .55);
  c *= 1. - pt * .14 - vein * .1;
  c = mix(c, c * vec3(1.03, .99, .94), scl * .5);
  c *= 1. - streak(uv, 10., 15.) * .12;
  col = S(c);
  rough = .9 + (fine - .5) * .14 - smoothstep(.5, .7, big) * .12 + scl * .05; metal = 0.;
}`];
  // (living rock, as a cliff or the wall of a working shows it: one whole face. Beds of uneven thickness run across it, bent by the
  // broad lie of the rock; each bed a gentle scoop between two lips, the lip of the one below standing out over a short steep face,
  // and finer beds within them; joints across the beds, here and there, as steps. Creases where the rock was folded, grains, pits.
  // Some beds paler, some darker; damp and rust run down from the lips; the beds open along a lip in places, with earth in the gap.
  // No cells and no network of lines: the eye reads beds and breaks, as in a quarry face)
  SRC.rock = [2.1, MASON + `
float scoop(float t, float p){ float x = fract(t); return pow(x, p) - x; }
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w1 = vec2(fbm3(uv, 3., 1.), fbm3(uv, 3., 2.)) - .5, q = uv + w1 * .08;
  float big = fbm(q, 3., 61.), mid = fbm(q, 9., 4.), fine = fbm(uv, 36., 5.), grit = vnoise(vec2(uv.x * 2. + uv.y, uv.y * 2. - uv.x) * 190., 190., 6.);
  // the beds: a measure up the face, bent; five to a repeat, and finer ones within them
  float bc = q.y * 5. + (big - .5) * 2.6 + sin(q.x * 6.2831853 + big * 3.) * .5 + (mid - .5) * .4, bi = floor(bc), bf = fract(bc), b0 = mod(bi, 5.);
  float pw = 3. + hash12(vec2(b0, 81.)) * 4.;
  float beds = scoop(bc, pw) * (.22 + hash12(vec2(b0, 82.)) * .2) + scoop(bc * 3. + (fine - .5) * .3, 3.) * .06;
  // the joints across the beds: a step now and then, not through every bed
  float jc = q.x * 4. + (mid - .5) * .9 + (fine - .5) * .15 + hash12(vec2(b0, 83.)) * 4.;
  float jm = step(.4, hash12(vec2(mod(floor(jc), 4.), b0) + 84.));
  float joints = scoop(jc, 7.) * .16 * jm;
  // folds: soft creases running with the beds
  float cr = 1. - abs(fbmA(vec2(q.x, q.y + (big - .5) * .2), vec2(4., 12.), 85.) * 2. - 1.);
  float ff = facets(uv, 70., 90., 1.4, .06), hc = smoothstep(.955, .985, ridge(uv, 22., 91.)) * smoothstep(.5, .68, fbm3(uv, 6., 92.));
  float face = .62 + beds + joints + cr * cr * .06 + (big - .5) * .1 + (mid - .5) * .06 + (fine - .5) * .03 + (grit - .5) * .012 + ff * .025 - hc * .015;
  float pt = pits(uv, 52., 73., .07); face -= pt * .025;
  // a bed open along its lip in stretches: a slot with earth in it
  float open = smoothstep(.55, .7, fbm3(vec2(q.x, b0 * .17), 5., 86.)) * smoothstep(.9, .975, bf + (fine - .5) * .015);
  h = mix(face, .12 + (fine - .5) * .05, open);
  // colour: a tone per bed (now and then one markedly paler or darker), mottled; the lips worn paler, the steep faces under them
  // darker; mineral grains; rust and damp running down from the lips; earth in the open beds
  float v = .6 + (hash12(vec2(b0, 87.)) - .5) * .16 + (hash12(vec2(b0, 88.)) > .8 ? .08 : 0.);
  vec3 tone = mix(vec3(1., .965, .925), vec3(.965, .965, .965), hash12(vec2(b0, 89.))); tone = mix(tone, vec3(1., .94, .86), step(.78, hash12(vec2(b0, 90.))) * .6);
  vec3 c = tone * v * (1. + (big - .5) * .26 + (mid - .5) * .18 + (fine - .5) * .12 + (grit - .5) * .05);
  float lip = smoothstep(.75, .97, bf), under = smoothstep(.55, .9, bf) * (1. - lip);
  c *= (1. + lip * .08 + ff * .04) * (1. - under * .12) * (1. - pt * .06 - hc * .15) * (1. - smoothstep(.88, .99, fract(jc)) * jm * .1);
  c *= 1. + step(.94, grit) * .06 - step(grit, .05) * .1;
  float run = streak(uv, 14., 77.) * smoothstep(.2, .95, bf);
  c = mix(c, c * vec3(1.05, .87, .7), smoothstep(.6, .8, fbm3(uv, 7., 76.)) * run * .7);
  c *= 1. - run * .18;
  vec3 earth = vec3(.3, .27, .23) * (.8 + fine * .5);
  col = S(mix(c, earth, open * .85) * 1.2);
  rough = mix(.92 - lip * .05 - run * .12 + (fine - .5) * .08, 1., open); metal = 0.;
}`];
  // (old boards, five to a repeat as before, made of colour more than of lines: each board its own tone; long soft bands of lighter and
  // darker running down it, uneven in width and depth; a plain-sawn board shows one or two flame-shaped figures where only now and then a
  // ring is dark enough to read as a line, a quarter-sawn one a few straight streaks; knots; the weather greying it in patches and at its
  // ends; checks near the ends along the grain; nails with rust run out round them. The relief is the fibres raised by the weather, the
  // checks and a little cupping of the board - not the grain drawn as lines. Narrow shallow gaps)
  SRC.planks = [0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n = 5., px = uv.x * n, k = floor(px), pid = mod(k, n), fx = px - k;
  float pr = hash12(vec2(pid, 71.)), pr2 = hash12(vec2(pid, 8.)), pr3 = hash12(vec2(pid, 9.)), pr4 = hash12(vec2(pid, 10.));
  float pv = fract(uv.y + pr), seg = floor(pv * 2.), fy = fract(pv * 2.);
  float sd = hash12(vec2(pid * 7. + seg, 13.)), sd2 = hash12(vec2(pid * 7. + seg, 14.)), sd3 = hash12(vec2(pid * 7. + seg, 15.)), sd4 = hash12(vec2(pid * 7. + seg, 16.));
  float gx = min(fx, 1. - fx) / n, gy = min(fy, 1. - fy) * .5;
  float edge = min(gx, gy) + (vnoise(uv * vec2(40., 160.), 9973., 3.) - .5) * .001;
  float gap = smoothstep(.0003, .0013, edge), arr = smoothstep(.0, .005, edge);
  // the long bands of the grain: soft, of every width, the board's own
  float band = vnA(vec2(fx * 7. + pid * 3.1, pv * 1.5), vec2(999., 1.5), pid + 20.) * .6 + vnA(vec2(fx * 19. + pid, pv * 3.), vec2(999., 3.), pid + 21.) * .4;
  // the figure: plain-sawn (flame-shaped arches about a centre line) or quarter-sawn (straight), a ring dark enough to read only now and then
  float plain = step(.45, sd4), cx = .3 + .4 * sd, py = sd2 * 1.4 - .2;
  float arch = abs(fx - cx) * 2.6 + max(0., py - fy) * (1.2 + sd3) - max(0., fy - py) * .05;
  float t = mix(fx * (5. + pr * 4.) + (band - .5) * .5, arch * (4. + pr * 3.) - fy * .2, plain) + (vnA(vec2(fx * 4., pv * 8.), vec2(999., 8.), pid + 30.) - .5) * .6;
  float rid = floor(t), rf = fract(t), dark = step(.62, hash12(vec2(rid, pid + seg * 7. + 31.)));
  float line = smoothstep(.0, .12, rf) * (1. - smoothstep(.2, .45, rf)) * dark;
  float soft = smoothstep(.0, .5, rf) * (1. - smoothstep(.5, 1., rf));
  // knots, one length in three
  vec2 kd = vec2((fx - (.25 + .5 * sd3)) / n, (fy - (.25 + .5 * sd)) * .5);
  float kr = length(kd * vec2(1., .45)), kn = step(.5, sd2) * smoothstep(.006, .002, kr), kh = step(.5, sd2) * smoothstep(.02, .004, kr);
  // the weather: greyed in patches, more toward the ends of a length and on the soft wood
  float wth = clamp(pr2 * .5 + fbm3(uv, 3., 60.) * .6 + smoothstep(.2, .0, gy * 2.) * .25 - .2, 0., 1.);
  // checks: short splits along the grain, near the ends of a length
  float cxp = hash12(vec2(pid, 50. + seg)), end = smoothstep(.22, .0, min(fy, 1. - fy));
  float chk = step(.35, hash12(vec2(pid, 51. + seg))) * smoothstep(.0012, .0003, abs(fx - cxp + (vnoise(vec2(pv * 30., pid), 9973., 52.) - .5) * .05) / n) * end;
  float fib = vnA(vec2(fx * 90. + (band - .5) * 3., pv * 3.), vec2(999., 3.), pid + 40.), fib2 = vnA(vec2(fx * 220. + (band - .5) * 6., pv * 6.), vec2(999., 6.), pid + 41.);
  float fib3 = vnA(vec2(fx * 46. + pid * 7., pv * 1.5), vec2(999., 1.5), pid + 44.);
  float cup = (1. - (2. * fx - 1.) * (2. * fx - 1.)) * (pr4 - .5) * .05;
  h = .55 + cup + ((fib - .5) * .06 + (fib2 - .5) * .035 + (fib3 - .5) * .03) * (.5 + wth) - chk * .12 - kh * .03 + line * .006;
  h = mix(.3, h * (.94 + .06 * arr), gap);
  vec3 base = mix(vec3(.6, .47, .35), vec3(.5, .4, .32), pr) * (.8 + pr2 * .34);
  vec3 wood = base * (1. + (band - .5) * .34 + (soft - .5) * .08 - line * .16 + (fib - .5) * .09 + (fib2 - .5) * .06 + (fib3 - .5) * .12 - kh * .1);
  wood = mix(wood, vec3(.3, .22, .16), kn * .8);
  vec3 grey = vec3(.57, .55, .52) * (.86 + (band - .5) * .12 + (fib - .5) * .1);
  wood = mix(wood, grey, wth * .65);
  float na = step(.5, fx), nb = step(.5, fy);
  vec2 nd = vec2((fx - (.28 + .44 * na)) / n, (fy - (.055 + .89 * nb)) * .5), nr = nd * vec2(1., .35);
  float nail = smoothstep(.0032, .002, length(nd));
  float rust = exp(-dot(nr, nr) / .00003) * step(.3, hash12(vec2(pid + na, seg + nb + 60.)));
  wood = mix(wood, wood * vec3(.72, .52, .38), rust * .6);
  wood = mix(wood, vec3(.16, .13, .11), nail);
  wood *= (1. - chk * .5) * mix(.7, 1., arr);
  col = S(mix(vec3(.24, .2, .16), wood, gap) * 1.42);
  rough = mix(1., .84 + wth * .1 + rust * .06 - nail * .2, gap); metal = 0.;
}`];
  SRC.metal = [0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 5., 83.), n2 = fbm(uv, 28., 2.), n3 = fbm(uv, 120., 3.);
  vec3 v = voro(uv, 14., 3.);                                                    // hammer marks
  float rust = smoothstep(.56, .72, fbm(uv, 4., 88.) + (n2 - .5) * .35);
  float scr = smoothstep(.82, .94, ridge(uv, 6., 4.)) * (1. - rust);
  h = .5 + (v.x - .4) * .14 + (n2 - .5) * .12 + (n3 - .5) * .07 + rust * (n3 - .3) * .2 - scr * .05;
  float c = .34 + n1 * .12 + (n2 - .5) * .1 + scr * .2;
  vec3 steel = vec3(c, c, c * 1.05);
  col = S(mix(steel, vec3(.42, .25, .13) * (.8 + n3 * .5), rust));
  rough = mix(.7 + (n3 - .5) * .3 - scr * .2, 1., rust); metal = 0.;
}`];
  SRC.cloth = [1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n = 64.; vec2 p = uv * n; float wa = sin(p.x * 6.2831853) * .5 + .5, we = sin(p.y * 6.2831853) * .5 + .5;
  float over = step(.5, fract((floor(p.x) + floor(p.y)) * .5)), weave = mix(wa, we, over);
  float n1 = fbm(uv, 6., 91.), n2 = fbm(uv, 40., 5.);
  // the emblem (a ring, a bar and a chevron) and the borders, stitched on in gold thread
  float dx = uv.x - .5, dy = uv.y - .42, r = length(vec2(dx, dy * .8)), emb = 0.;
  emb = max(emb, step(.17, r) * step(r, .2));
  emb = max(emb, step(abs(dx), .03) * step(abs(dy), .15));
  emb = max(emb, step(abs(abs(dx) - (dy + .1) * .6), .025) * step(-.1, dy) * step(dy, .12));
  emb = max(emb, step(uv.x, .05) + step(.95, uv.x));
  float tear = step(.9 + fbm(vec2(uv.x, 0.), 12., 92.) * .1, uv.y);
  float c = .76 + n1 * .22 + (weave - .5) * .1;
  vec3 thread = vec3(.85, .7, .4) * (.82 + n2 * .3 + sin((uv.x + uv.y) * 6.2831853 * 90.) * .08);
  col = S(mix(vec3(c), thread, emb) * (1. - tear));
  h = .4 + weave * .22 + (n2 - .5) * .2 + emb * .25;
  rough = mix(1., .62, emb); metal = 0.;
}`];
  const hide = (n, seed) => `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = uv + (vec2(fbm3(uv, 6., 1.), fbm3(uv, 6., 2.)) - .5) * .03;
  vec3 v = voro(w, ${n}., ${seed}.); float e = v.y - v.x;
  float n1 = fbm(uv, 8., ${seed}. + 1.), n2 = fbm(uv, 48., 5.);
  vec3 v2 = voro(uv, ${n}. * 4., 7.); float fine = smoothstep(.0, .12, v2.y - v2.x);    // the fine grain of the hide between the folds
  float hh = min(1., e * 2.5) * .6 + n1 * .3 + fine * .1;
  h = hh;
  float c = .56 + hh * .38 + (n1 - .5) * .2 + (v.z - .5) * .06;
  col = S(vec3(c));
  rough = .92 - smoothstep(.2, .7, e) * .2 + (n2 - .5) * .12; metal = 0.;
}`;
  SRC.skin = [1.1, hide(10, 101)];
  SRC.scales = [1.3, hide(18, 107)];
  // (rough pasture as seen from standing height: what reads is the variation over a third of a metre to a couple of metres - clumps of
  // denser, darker grass and thinner, paler ones between, patches gone to straw, bare earth showing in ragged spots, a trodden way
  // flattened and worn. The single tufts are only a faint grain within that, their lean every way, not a pebbly surface; nothing in it
  // catches a light as a point)
  SRC.grass = [0.35, `
vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// one tuft to each cell of the sward, leaning its own way; its blades a few thin strokes along the lean, fading toward its rim
float sward(vec2 uv, float per, float sd, vec2 fr, out float cid){
  vec2 p = uv * per, i = floor(p), f = fract(p); float best = 9., v = 0.; cid = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, per), r = g + hash22(c + sd) - f; float d = dot(r, r);
    if (d < best) { best = d; cid = hash12(c + sd + 3.); vec2 q = rot2(r, cid * 6.2831853); float n = vnoise(q * fr + cid * 37., 9973., sd + 1.); v = (1. - abs(n * 2. - 1.)) * smoothstep(.95, .2, length(r)); }
  }
  return v;
}
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float c1; float bl = sward(uv, 90., 3., vec2(3.2, .6), c1);
  float fine = fbm3(uv, 60., 5.), grit = vnoise(vec2(uv.x * 2. + uv.y, uv.y * 2. - uv.x) * 300., 300., 6.);
  // (the middle scales: clumps (a third of a metre), patches (a metre or two), and the broad drifts)
  float clump = fbm(uv, 11., 170.), patchy = fbm3(uv, 4., 171.), drift = fbm3(uv, 2., 131.);
  float dense = smoothstep(.4, .68, clump);
  float dry = smoothstep(.46, .7, drift * .55 + patchy * .45 + (1. - dense) * .12);
  float bn = fbm3(uv, 7., 140.) * .7 + fbm3(uv, 23., 142.) * .3;
  float bare = smoothstep(.62, .7, bn + (1. - dense) * .06), thin = smoothstep(.5, .64, bn) * (1. - bare);
  // a trodden way: long, narrow, wandering across the turf
  float path = smoothstep(.62, .72, fbmA(vec2(uv.x + fbm3(uv, 3., 172.) * .3, uv.y), vec2(9., 2.), 173.)) * (1. - bare);
  float moss = smoothstep(.62, .82, fbm3(uv, 9., 150.)) * (1. - dry);
  vec3 live = mix(vec3(.28, .31, .17), vec3(.36, .38, .21), patchy);
  vec3 hay = mix(vec3(.5, .45, .3), vec3(.42, .37, .26), clump);
  vec3 g = mix(live, hay, dry);
  g = mix(g, vec3(.25, .29, .16), moss * .45);
  g *= .84 + dense * .1 - (1. - dense) * .04;
  g = mix(g, g * vec3(1.05, 1., .86), path * .5);
  vec3 soil = vec3(.34, .29, .22) * (.74 + fine * .4 + (grit - .5) * .2);
  // between the tufts a little shade and earth; the grain of the tufts is faint
  float cover = clamp(.78 + dense * .2 - thin * .5 - path * .35 + (bl - .5) * .14, 0., 1.);
  vec3 c = mix(soil * .78, g * (.96 + (bl - .5) * .12 + (c1 - .5) * .06 + (fine - .5) * .08), cover);
  c = mix(c, soil, bare);
  col = S(c * vec3(1.83, 1.92, 1.9));
  h = .34 + dense * .22 + patchy * .06 - path * .1 + (bl - .5) * .05 * cover - bare * .14 + (fine - .5) * .03;
  rough = 1.; metal = 0.;
}`];
  // (marble blocks, two by two to a repeat as before: the veins run with the bed of the stone - each block cut its own way - in two
  // orders, folded, coming and going; a cloud of tone; polished faces and patches the weather has made dull and sugary; a fine joint
  // with a little shade, not a drawn frame)
  SRC.marble = [0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 t = fract(uv * 2.); float id = hash12(floor(uv * 2.) + 141.);
  float seam = min(min(t.x, 1. - t.x), min(t.y, 1. - t.y)) * .5 + (vnoise(uv * 36., 36., 3.) - .5) * .0005;
  float joint = smoothstep(.0008, .0024, seam), arr = smoothstep(.0, .005, seam);
  float a = (id - .5) * 1.4 + .6; vec2 dir = vec2(cos(a), sin(a)), nrm = vec2(-dir.y, dir.x);
  vec2 w = t + (vec2(fbm3(uv, 3., 1.), fbm3(uv, 3., 2.)) - .5) * .35 + id * 3.7;
  float s = dot(w, nrm) * 3. + (fbm3(uv, 4., 5.) - .5) * 1.4 + sin(dot(w, dir) * 4. + id * 9.) * .25;
  float wd = .012 + .022 * fbm3(uv, 5., 6.);
  s += (fbm3(uv, 14., 12.) - .5) * .35;
  float v1 = smoothstep(wd, wd * .3, abs(fract(s) - .5)) * smoothstep(.35, .65, fbm3(uv + id, 4., 7.));
  float s2 = dot(w, nrm + dir * .4) * 11. + (fbm3(uv, 9., 8.) - .5) * 2.5;
  float v2 = smoothstep(.014, .004, abs(fract(s2) - .5)) * smoothstep(.45, .7, fbm3(uv + id * 2., 7., 9.));
  float cloud = fbm(w, 4., 3.), fine = fbm(uv, 80., 6.), grit = vnoise(vec2(uv.x * 2. + uv.y, uv.y * 2. - uv.x) * 300., 300., 10.);
  float wz = smoothstep(.56, .74, fbm3(uv, 3., 17.) + (fine - .5) * .15);
  float halo = smoothstep(wd * 6., 0., abs(fract(s) - .5)) * smoothstep(.35, .65, fbm3(uv + id, 4., 7.));
  float c = .87 + cloud * .1 - v1 * .17 - halo * .05 - v2 * .08 + (grit - .5) * .03 * wz;
  vec3 m = vec3(c * .99, c * .98, c) * mix(vec3(1.), vec3(1., .97, .92), smoothstep(.5, .8, fbm3(w, 2., 11.)) * .5);
  m = mix(m, m * vec3(.97, .95, .9), wz * .5);
  col = S(mix(vec3(.6, .58, .54) * (.8 + fine * .4), m, joint) * mix(.75, 1., arr));
  h = mix(.3, .52 + (fine - .5) * .02 - v1 * .03 + (grit - .5) * .03 * wz, joint);
  rough = mix(1., .78 + v1 * .1 + wz * .2 + (fine - .5) * .08, joint); metal = 0.;
}`];

  // bake the lot and write each into the texture objects textures.js made (same objects: whatever already points at them follows)
  X.upgradeTextures = function (renderer, px) {
    const T = G.Tex; if (!T || !T.tex || !renderer) return false;
    const t0 = performance.now();
    try {
      X.kick(renderer);
      for (const k in SRC) {
        const t = T.tex[k]; if (!t || !t.map) continue;
        const small = k === 'metal' || k === 'cloth' || k === 'skin' || k === 'scales', size = small ? Math.max(256, px >> 1) : px;
        const rts = X.bake(renderer, size, SRC[k][1], { normal: SRC[k][0], ao: 3, mat: pending['w:' + k] }); delete pending['w:' + k];
        // (the baked targets are the textures themselves from here on - nothing holds the old ones yet, every user asks G.Tex.tex when it
        // makes its material. Reading them back and sending them up again cost the loading screen three seconds)
        t.map.dispose(); t.normalMap.dispose();
        t.map = rts[0].texture; t.normalMap = rts[1].texture; t.orm = rts[2].texture; t.stub = false;
      }
      X.upgradeSprites(renderer);
      X.upgraded = true; X.stats.tex = Math.round(performance.now() - t0);
    } catch (e) { console.warn('gfx: textures made on the CPU instead', e); if (T.cpuFill) for (const k in T.tex) T.cpuFill(k); return false; }
    return true;
  };

  // ---- shapes ----
  const stops = (len, r, n) => { const L = len / 2, out = []; for (let i = 0; i <= n; i++) out.push(-L + r * i / n); for (let i = n; i >= 0; i--) out.push(L - r * i / n); return out; };
  // a box w x h x d with its edges and corners rounded to radius r (n steps across the round)
  X.makeRbox = function (w, h, d, r, n) {
    r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5); n = n || 1;
    if (!(r > 1e-5)) return new THREE.BoxGeometry(w, h, d);
    const dims = [w, h, d], pos = [], nor = [], uv = [], idx = [], st = [stops(w, r, n), stops(h, r, n), stops(d, r, n)];
    const face = (ax, sign) => {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, su = st[u], sv = st[v], base = pos.length / 3, p = [0, 0, 0], c = [0, 0, 0];
      for (let j = 0; j < sv.length; j++) for (let i = 0; i < su.length; i++) {
        p[ax] = sign * dims[ax] / 2; p[u] = su[i]; p[v] = sv[j];
        for (let k = 0; k < 3; k++) c[k] = Math.max(-dims[k] / 2 + r, Math.min(dims[k] / 2 - r, p[k]));
        let nx = p[0] - c[0], ny = p[1] - c[1], nz = p[2] - c[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        pos.push(c[0] + nx * r, c[1] + ny * r, c[2] + nz * r); nor.push(nx, ny, nz); uv.push(su[i] / dims[u] + 0.5, sv[j] / dims[v] + 0.5);
      }
      const Wn = su.length;
      for (let j = 0; j < sv.length - 1; j++) for (let i = 0; i < Wn - 1; i++) { const a = base + j * Wn + i, b = a + 1, c2 = a + Wn, d2 = c2 + 1; if (sign > 0) idx.push(a, b, d2, a, d2, c2); else idx.push(a, d2, b, a, c2, d2); }
    };
    for (let ax = 0; ax < 3; ax++) { face(ax, 1); face(ax, -1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  };
  // the same box drawn with fewer faces, for what is set down by the hundred (the furniture of the halls): each face's flat, one strip
  // across each rounded edge, one triangle at each corner. The corners carry the same normals as makeRbox(.., 1) gives them, so the round
  // of the edges is lit the same; the edge's middle lies a third of r inside the round (a millimetre or two) - 44 triangles, not 108
  X.makeCbox = function (w, h, d, r) {
    r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5, d / 2 - 1e-5);
    if (!(r > 1e-5)) return new THREE.BoxGeometry(w, h, d);
    const D = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [], idx = [], at = {};
    // the corner (sx, sy, sz) of the face looking along axis ax: its own vertex, normal the face's
    const vtx = (ax, sx, sy, sz) => {
      const key = ax + ',' + sx + ',' + sy + ',' + sz; if (at[key] !== undefined) return at[key];
      const s = [sx, sy, sz], p = [0, 0, 0], n = [0, 0, 0];
      for (let k = 0; k < 3; k++) p[k] = k === ax ? s[k] * D[k] : s[k] * (D[k] - r);
      n[ax] = s[ax]; const u = (ax + 1) % 3, v = (ax + 2) % 3;
      pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(p[u] / (2 * D[u]) + 0.5, p[v] / (2 * D[v]) + 0.5);
      return (at[key] = pos.length / 3 - 1);
    };
    // a triangle wound to look outward (the box is about the origin and convex)
    const tri = (a, b, c) => {
      const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], A = P(a), B = P(b), C = P(c);
      const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const cx = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0];
      if (cx * (A[0] + B[0] + C[0]) + cy * (A[1] + B[1] + C[1]) + cz * (A[2] + B[2] + C[2]) >= 0) idx.push(a, b, c); else idx.push(a, c, b);
    };
    const quad = (a, b, c, d2) => { tri(a, b, c); tri(a, c, d2); };
    const S = (ax, s, t, sa, sb) => { const o = [0, 0, 0]; o[ax] = s; o[(ax + 1) % 3] = sa; o[(ax + 2) % 3] = sb; return vtx(ax, o[0], o[1], o[2]); };
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) quad(S(ax, s, 0, -1, -1), S(ax, s, 0, 1, -1), S(ax, s, 0, 1, 1), S(ax, s, 0, -1, 1));   // the flats
    for (let a = 0; a < 3; a++) {   // the edges: between the face along a and the face along b, running along c
      const b = (a + 1) % 3, c = (a + 2) % 3;
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        const v = (ax, sc) => { const o = [0, 0, 0]; o[a] = sa; o[b] = sb; o[c] = sc; return vtx(ax, o[0], o[1], o[2]); };
        quad(v(a, -1), v(a, 1), v(b, 1), v(b, -1));
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) tri(vtx(0, sx, sy, sz), vtx(1, sx, sy, sz), vtx(2, sx, sy, sz));   // the corners
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  };
  // the same, kept: boxes of one size share one geometry (sizes are rounded to the millimetre / to a hundredth for big ones)
  const cache = new Map();
  X.rbox = function (w, h, d, r, n) {
    const q = (v) => Math.round(Math.abs(v) * 2000) / 2000; w = q(w); h = q(h); d = q(d);
    if (!(w > 0 && h > 0 && d > 0)) return null;
    const m = Math.min(w, h, d); r = r === undefined ? Math.min(0.012, m * 0.22) : Math.min(r, m * 0.45);
    const key = w + '|' + h + '|' + d + '|' + Math.round(r * 5000) + '|' + (n || 1);
    let g = cache.get(key); if (!g) { g = X.makeRbox(w, h, d, r, n || 1); g.userData.shared = true; cache.set(key, g); }
    return g;
  };
  X.rboxCount = () => cache.size;

  // ---- the small pictures the effects are drawn with were repainted here over the plain gradients textures.js made. They are now
  // painted whole in textures.js (smoke and flame as sheets of four, the marks by what was struck), so nothing is repainted: a
  // picture named here would be painted over the one textures.js made. ----
  const SPR = {};
  const sprMat = (body) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + X.NOISE + body + '\nvoid main(){ gl_FragColor = spr(vUv); }', depthTest: false, depthWrite: false });
  X.upgradeSprites = function (renderer) {
    const spr = G.Tex && G.Tex.spr; if (!spr) return;
    ready();
    const prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = true;
    for (const k in SPR) {
      const tex = spr[k]; if (!tex || !tex.image || !tex.image.getContext) continue;
      const px = SPR[k][0], rt = new THREE.WebGLRenderTarget(px, px, { depthBuffer: false }), m = X.pendingMat('s:' + k) || sprMat(SPR[k][1]);
      quad.material = m; renderer.setRenderTarget(rt); renderer.render(scene, cam);
      const b = new Uint8Array(px * px * 4); renderer.readRenderTargetPixels(rt, 0, 0, px, px, b); rt.dispose(); m.dispose();
      const img = new ImageData(px, px);   // (the target's rows run upward, a canvas's downward)
      for (let y = 0; y < px; y++) img.data.set(b.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4);
      const cv = tex.image; cv.width = cv.height = px; cv.getContext('2d').putImageData(img, 0, 0); tex.needsUpdate = true;
    }
    renderer.setRenderTarget(prev); renderer.autoClear = ac;
  };
})();
// ---- rounded, organic shapes: distance fields (smooth unions and cuts of simple solids) turned into a mesh by surface nets, with
// normals taken from the field; the surfaces of what is held in the hands; the hands themselves ----
(function () {
  const X = G.GFX, S = X.S = {};
  // (asked some millions of times while the shapes are made: a plain root, several times as fast as Math.hypot)
  const sqrt = Math.sqrt, H2 = (a, b) => sqrt(a * a + b * b), H3 = (a, b, c) => sqrt(a * a + b * b + c * c);
  S.sph = (x, y, z, cx, cy, cz, r) => H3(x - cx, y - cy, z - cz) - r;
  S.ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = H3(a, b, c), k1 = H3(a / rx, b / ry, c / rz); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
  S.cap = (x, y, z, ax, ay, az, bx, by, bz, r) => {
    const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
    let h = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1); h = h < 0 ? 0 : h > 1 ? 1 : h;
    return H3(px - dx * h, py - dy * h, pz - dz * h) - r;
  };
  S.cone = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => {
    const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
    let h = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1); h = h < 0 ? 0 : h > 1 ? 1 : h;
    return H3(px - dx * h, py - dy * h, pz - dz * h) - (r1 + (r2 - r1) * h);
  };
  S.box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => {
    const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r;
    const q = qx > qy ? (qx > qz ? qx : qz) : qy > qz ? qy : qz; return q <= 0 ? q - r : H3(qx > 0 ? qx : 0, qy > 0 ? qy : 0, qz > 0 ? qz : 0) - r;
  };
  S.tor = (x, y, z, cx, cy, cz, nx, ny, nz, R, r) => { const px = x - cx, py = y - cy, pz = z - cz, h = px * nx + py * ny + pz * nz, q = H3(px - nx * h, py - ny * h, pz - nz * h) - R; return H2(q, h) - r; };
  S.smin = (a, b, k) => { const m = a < b ? a : b, e = a < b ? b - a : a - b; if (e >= k) return m; const h = (k - e) / k; return m - h * h * k * 0.25; };
  S.smax = (a, b, k) => { const m = a > b ? a : b, e = a > b ? a - b : b - a; if (e >= k) return m; const h = (k - e) / k; return m + h * h * k * 0.25; };
  S.cut = (a, b, k) => S.smax(a, -b, k);
  // a chain of tapering capsules through the points (a finger, a limb), its joints a little swollen
  S.chain = (x, y, z, pts, r0, r1, k, knob) => {
    let d = 1e9; const n = pts.length - 1;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[i + 1]; d = S.smin(d, S.cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n), k || 0.0035); }
    if (knob) for (let i = 1; i < n; i++) { const a = pts[i]; d = S.smin(d, S.sph(x, y, z, a[0], a[1], a[2], (r0 + (r1 - r0) * i / n) * knob), 0.003); }
    return d;
  };
  // fn(x, y, z) -> distance; b0 / b1: the box to look in; cell: the size of one step. Returns a geometry (position, normal, uv)
  // (S.meshG: the same, a breath between the layers, for what is carved behind the game: groundlook.js)
  S.mesh = function (fn, b0, b1, cell) { const q = S.meshG(fn, b0, b1, cell); let r; do r = q.next(); while (!r.done); return r.value; };
  // (true: a field that is very nearly the distance itself, more of it is filled in unasked)
  S.meshG = function* (fn, b0, b1, cell, near) {
    const sk0 = near ? 0.88 : 0.6, sk1 = near ? 1.2 : 2;
    const nx = Math.ceil((b1[0] - b0[0]) / cell) + 1, ny = Math.ceil((b1[1] - b0[1]) / cell) + 1, nz = Math.ceil((b1[2] - b0[2]) / cell) + 1;
    const val = new Float32Array(nx * ny * nz);
    // (the field is asked only near the surface: far from it, some of the steps it says it is away are filled in unasked)
    for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++, o += nx) {
      if (!j && k) yield;
      const y = b0[1] + j * cell, z = b0[2] + k * cell;
      for (let i = 0; i < nx;) {
        const v = fn(b0[0] + i * cell, y, z); val[o + i] = v; i++;
        for (let sk = Math.floor((Math.abs(v) * sk0 - cell * sk1) / cell); sk > 0 && i < nx; sk--, i++) val[o + i] = v;
      }
    }
    const cx = nx - 1, cy = ny - 1, cz = nz - 1, vid = new Int32Array(cx * cy * cz).fill(-1), pos = [], idx = [];
    // (a row wholly outside or wholly inside, beside others like it, has no surface: 1 all out, 2 all in, 3 both)
    const row = new Uint8Array(ny * nz);
    for (let r = 0, o = 0; r < row.length; r++) { let f = 0; for (const e = o + nx; o < e; o++) f |= val[o] < 0 ? 2 : 1; row[r] = f; }
    const EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7], c = new Float32Array(8), nxy = nx * ny;
    for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) {
      const r = k * ny + j, f = row[r] | row[r + 1] | row[r + ny] | row[r + ny + 1]; if (f !== 3) continue;
      for (let i = 0, o = r * nx; i < cx; i++, o++) {
        c[0] = val[o]; c[1] = val[o + 1]; c[2] = val[o + nx]; c[3] = val[o + nx + 1]; c[4] = val[o + nxy]; c[5] = val[o + nxy + 1]; c[6] = val[o + nxy + nx]; c[7] = val[o + nxy + nx + 1];
        const mask = (c[0] < 0 ? 1 : 0) | (c[1] < 0 ? 2 : 0) | (c[2] < 0 ? 4 : 0) | (c[3] < 0 ? 8 : 0) | (c[4] < 0 ? 16 : 0) | (c[5] < 0 ? 32 : 0) | (c[6] < 0 ? 64 : 0) | (c[7] < 0 ? 128 : 0);
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let q = 0; q < 12; q++) {
          const a = EA[q], b = EB[q];
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const t = c[a] / (c[a] - c[b]);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
        }
        vid[(k * cy + j) * cx + i] = pos.length / 3;
        pos.push(b0[0] + (i + sx / n) * cell, b0[1] + (j + sy / n) * cell, b0[2] + (k + sz / n) * cell);
      }
    }
    const V = (i, j, k) => vid[(k * cy + j) * cx + i];
    const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (!flip) idx.push(a, c2, b, a, d, c2); else idx.push(a, b, c2, a, c2, d); };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
      const r = k * ny + j; if ((row[r] | (j < cy ? row[r + 1] : 0) | (k < cz ? row[r + ny] : 0)) !== 3) continue;
      for (let i = 0, o = r * nx; i < nx; i++, o++) {
        const in0 = val[o] < 0;
        if (i < cx && j > 0 && k > 0 && j < cy && k < cz && in0 !== (val[o + 1] < 0)) quad(V(i, j - 1, k - 1), V(i, j, k - 1), V(i, j, k), V(i, j - 1, k), in0);
        if (j < cy && i > 0 && k > 0 && i < cx && k < cz && in0 !== (val[o + nx] < 0)) quad(V(i - 1, j, k - 1), V(i, j, k - 1), V(i, j, k), V(i - 1, j, k), !in0);
        if (k < cz && i > 0 && j > 0 && i < cx && j < cy && in0 !== (val[o + nxy] < 0)) quad(V(i - 1, j - 1, k), V(i, j - 1, k), V(i, j, k), V(i - 1, j, k), in0);
      }
    }
    const nor = new Float32Array(pos.length), uv = new Float32Array(pos.length / 3 * 2), e = cell * 0.5, sc = 1 / Math.max(b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]);
    for (let i = 0, u = 0; i < pos.length; i += 3, u += 2) {
      if (i % 900 === 0) yield;
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      let gx, gy, gz;
      // (near: from the four corners of a small tetrahedron, as good there and a third less to ask)
      if (near) { const h = e * 0.7, a = fn(x + h, y - h, z - h), b = fn(x - h, y - h, z + h), c3 = fn(x - h, y + h, z - h), d = fn(x + h, y + h, z + h); gx = a - b - c3 + d; gy = c3 - a - b + d; gz = b - a - c3 + d; }
      else { gx = fn(x + e, y, z) - fn(x - e, y, z); gy = fn(x, y + e, z) - fn(x, y - e, z); gz = fn(x, y, z + e) - fn(x, y, z - e); }
      const l = H3(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; nor[i] = gx; nor[i + 1] = gy; nor[i + 2] = gz;
      // (a plain wrap for the texture: laid on from the side the surface faces most)
      const ax = Math.abs(gx), ay = Math.abs(gy), az = Math.abs(gz);
      if (ax >= ay && ax >= az) { uv[u] = z * sc * 3; uv[u + 1] = y * sc * 3; } else if (ay >= az) { uv[u] = x * sc * 3; uv[u + 1] = z * sc * 3; } else { uv[u] = x * sc * 3; uv[u + 1] = y * sc * 3; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  };

  // ---- surfaces of what is held: pale, to be tinted by the material's colour ----
  const EX = {
    gunmetal: [512, 0.45, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 40., 2.), n3 = vnoise(uv * 96., 96., 3.), n4 = vnoise(uv * 48., 48., 9.);
  float scr = smoothstep(.80, .93, ridge(uv, 5., 4.)) * smoothstep(.45, .7, fbm(uv, 3., 11.));
  h = .5 + (n3 - .5) * .035 + (n4 - .5) * .03 - scr * .06;
  col = S(vec3(.46 + (n1 - .5) * .12 + (n2 - .5) * .06) + scr * .3);
  rough = .78 + (n2 - .5) * .22 + (n1 - .5) * .16 - scr * .3; metal = 0.;
}`],
    polymer: [512, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec3 v = voro(uv, 56., 1.); float n1 = fbm(uv, 4., 2.), n2 = vnoise(uv * 200., 200., 5.);
  h = .5 + (v.x - .45) * .17 + (n2 - .5) * .05;
  col = S(vec3(.8 + (n1 - .5) * .16 + (v.z - .5) * .06));
  rough = .9 + (n1 - .5) * .2 + (v.x - .4) * .12; metal = 0.;
}`],
    steel: [512, 0.4, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 48., 2.), br = vnA(vec2(uv.x * 8., uv.y * 400.), vec2(8., 400.), 3.);
  h = .5 + (br - .5) * .16 + (n2 - .5) * .05;
  col = S(vec3(.84 + (n1 - .5) * .14 + (br - .5) * .06));
  rough = .8 + (br - .5) * .3 + (n1 - .5) * .2; metal = 0.;
}`],
    leather: [512, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec3 v = voro(uv, 30., 1.); vec3 v2 = voro(uv, 90., 2.); float n1 = fbm(uv, 5., 2.);
  float cr = smoothstep(.0, .06, v.y - v.x), cr2 = smoothstep(.0, .09, v2.y - v2.x);
  h = .35 + cr * .4 + cr2 * .16 + (n1 - .5) * .1;
  col = S(vec3(.72 + (n1 - .5) * .22) * (.74 + cr * .26));
  rough = .86 + (n1 - .5) * .2 - cr * .1; metal = 0.;
}`],
    // (a stock's wood: the grain runs along the piece, the rings cut lengthwise, open pores; no boards, no joints)
    walnut: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float warp = fbm(uv, 3., 1.), n1 = fbm(uv, 4., 7.);
  float g1 = vnA(vec2(uv.x * 4., uv.y * 48.), vec2(4., 48.), 2.);
  float g2 = vnA(vec2(uv.x * 10., uv.y * 300.), vec2(10., 300.), 3.);
  float ring = sin((uv.y * 14. + warp * 2.2 + g1 * 1.6) * 6.2831853) * .5 + .5;
  float pore = smoothstep(.7, .9, vnA(vec2(uv.x * 36., uv.y * 420.), vec2(36., 420.), 5.));
  h = .5 + (g2 - .5) * .09 - pore * .12 + (ring - .5) * .03;
  vec3 c = mix(vec3(.6, .5, .42), vec3(.97, .9, .8), smoothstep(.15, .85, ring * .6 + g1 * .4));
  c *= .9 + (g2 - .5) * .22; c *= 1. - pore * .32; c *= .92 + (n1 - .5) * .18;
  col = S(c); rough = .55 + (g2 - .5) * .2 + pore * .3 + (n1 - .5) * .12; metal = 0.;
}`],
    // (the coats of what is fought: a pelt combed one way, the plates of a shell with their pits)
    fur: [512, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = fbm(uv, 3., 4.), cl = fbm(uv, 5., 7.);
  float s1 = vnA(vec2(uv.x * 192., uv.y * 20.), vec2(192., 20.), 1.), s2 = vnA(vec2(uv.x * 448., uv.y * 40.), vec2(448., 40.), 2.);   // (fine short hairs, not planks)
  h = .5 + (s1 - .5) * .32 + (s2 - .5) * .26 + (cl - .5) * .3;
  col = S(vec3(.66 + (s1 - .5) * .12 + (cl - .5) * .3 + (s2 - .5) * .08 + (w - .5) * .16));
  rough = .9 + (s1 - .5) * .15; metal = 0.;
}`],
    chitin: [512, 0.6, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec3 v = voro(uv, 5., 3.); float pl = smoothstep(.0, .05, v.y - v.x), n1 = fbm(uv, 6., 2.), pit = smoothstep(.72, .9, vnoise(uv * 120., 120., 5.));
  h = .5 + pl * .25 - pit * .12 + (n1 - .5) * .08;
  col = S(vec3(.8 + (n1 - .5) * .2) * (.68 + pl * .32));
  rough = .36 + (n1 - .5) * .2 + pit * .3 + (1. - pl) * .3; metal = 0.;
}`],
    // (living rock: broad lumps, cracks that wander between them, finer cracks, a grain, pits)
    rock: [512, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 12., 2.), n3 = fbm(uv, 48., 3.), g = vnoise(uv * 160., 160., 4.);
  vec3 v = voro(uv + (vec2(fbm(uv, 6., 8.), fbm(uv, 6., 9.)) - .5) * .12, 6., 5.);
  float cr = 1. - smoothstep(.0, .035, v.y - v.x);
  float ck = smoothstep(.78, .9, ridge(uv, 9., 6.)) * .6;
  float pit = smoothstep(.74, .9, vnoise(uv * 64., 64., 7.));
  h = .5 + (n1 - .5) * .5 + (n2 - .5) * .22 + (n3 - .5) * .1 + (g - .5) * .04 - cr * .3 - ck * .14 - pit * .07;
  col = S(vec3(.7 + (n1 - .5) * .22 + (n2 - .5) * .16 + (n3 - .5) * .08) * (1. - cr * .45) * (1. - ck * .25));
  rough = .92 + (n3 - .5) * .12; metal = 0.;
}`],
    // (old ice: deep and blue-grey, long cracks through it and hairlines, bubbles caught in it, rime lying on it in patches)
    ice: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 14., 2.), fine = fbm(uv, 80., 3.);
  vec3 v = voro(uv + (vec2(fbm(uv, 5., 8.), fbm(uv, 5., 9.)) - .5) * .2, 4., 5.);
  float crack = 1. - smoothstep(.0, .012, v.y - v.x);
  float hair = smoothstep(.86, .95, ridge(uv, 12., 6.)) * .6;
  vec3 b = voro(uv, 46., 11.); float bub = smoothstep(.12, .0, b.x) * step(.55, b.z);
  float frost = smoothstep(.55, .8, fbm(uv, 7., 14.) + (fine - .5) * .3);
  vec3 deep = mix(vec3(.30, .44, .56), vec3(.52, .68, .78), n1 * .6 + n2 * .4);
  vec3 c = deep + (crack * .5 + hair * .35 + bub * .4) * vec3(.5, .5, .48);
  c = mix(c, vec3(.9, .94, .97), frost * .55);
  col = S(c);
  h = .5 + (n2 - .5) * .12 - crack * .1 + frost * .06 + (fine - .5) * .04;
  rough = .12 + frost * .6 + crack * .2; metal = 0.;
}`],
    weave: [512, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n = 40.; vec2 p = uv * n; float wa = sin(p.x * 6.2831853) * .5 + .5, we = sin(p.y * 6.2831853) * .5 + .5;
  float over = step(.5, fract((floor(p.x) + floor(p.y)) * .5)), w = mix(wa, we, over);
  float n1 = fbm(uv, 6., 2.), n2 = vnoise(uv * 160., 160., 5.), fold = fbm(uv, 3., 9.);
  h = .4 + w * .32 + (n2 - .5) * .1 + (fold - .5) * .5;
  col = S(vec3(.72 + (n1 - .5) * .2 + (w - .5) * .16));
  rough = 1.; metal = 0.;
}`],
    // a glove's leather: a fine grain of pores, softer creases between patches of it, worn smoother and paler in places, a scratch or two
    glove: [512, 0.75, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec3 g = voro(uv, 150., 1.); float pore = smoothstep(.0, .05, g.y - g.x);
  vec3 v = voro(uv, 22., 3.); float cr = smoothstep(.0, .03, v.y - v.x);
  float n1 = fbm(uv, 4., 2.), n2 = fbm(uv, 16., 5.), wear = smoothstep(.55, .8, fbm(uv, 3., 7.));
  float sc = smoothstep(.8, .95, ridge(uv, 6., 6.)) * smoothstep(.55, .8, fbm(uv, 3., 8.));
  h = .5 + pore * .1 * (1. - wear * .6) + cr * .09 + (n2 - .5) * .06 - sc * .07;
  col = S(vec3(.66 + (n1 - .5) * .2 + (n2 - .5) * .07 + wear * .1) * (.88 + cr * .12) + sc * .1);
  rough = .66 + (n1 - .5) * .16 - wear * .16 + sc * .12 - pore * .04; metal = 0.;
}`],
    // wool cloth: a two-and-two twill of uneven threads, fuzzed, mottled, a few slubs
    wool: [512, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n = 170.; vec2 p = uv * n;
  float wa = sin(p.x * 6.2831853) * .5 + .5, we = sin(p.y * 6.2831853) * .5 + .5, over = step(.5, fract((floor(p.x) - floor(p.y)) * .25));
  float w = mix(wa, we, over), th = vnA(vec2(uv.x * n, uv.y * 7.), vec2(n, 7.), 4.), tv = vnA(vec2(uv.x * 7., uv.y * n), vec2(7., n), 5.);
  float n1 = fbm(uv, 5., 2.), n2 = vnoise(uv * 220., 220., 6.), slub = smoothstep(.82, .96, mix(th, tv, over));
  float dirt = smoothstep(.45, .8, fbm(uv, 3., 9.)), fade = fbm(uv, 2., 11.);
  h = .5 + w * .12 + (n2 - .5) * .08 + slub * .08 + (n1 - .5) * .12;
  col = S(vec3(.66 + (n1 - .5) * .1 + (n2 - .5) * .05 + (w - .5) * .05 + (mix(th, tv, over) - .5) * .08 + slub * .05 + (fade - .5) * .05) * (1. - dirt * .12));
  rough = 1.; metal = 0.;
}`],
  };
  const texCache = {};
  // (molten iron and the blue fire of the ruins, as an emissive picture: a skin of cooled crust broken into plates of every size, a
  // little drawn out along the flow (x), dark and dull, a faint glow where a plate is thin; between them the cracks, narrow, bright at
  // their hearts, now and then a wider seam. In grey: the material's emissive colour gives the hue)
  EX.lava = [512, 1.2, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 P = vec2(6., 9.), w = uv * P + (vec2(fbm3(uv, 4., 1.), fbm3(uv, 4., 2.)) - .5) * vec2(1.4, 1.8) + (vec2(fbm3(uv, 16., 3.), fbm3(uv, 16., 4.)) - .5) * .35;
  vec2 i = floor(w), f = fract(w); float d1 = 9., d2 = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = mod(i + g, P), r = (g + hash22(c + 77.) - f) * vec2(.75, 1.); float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash12(c + 78.); } else if (d < d2) d2 = d;
  }
  float e = sqrt(d2) - sqrt(d1) + (fbm3(uv, 40., 5.) - .5) * .06;
  float wide = .03 + .07 * smoothstep(.6, .9, fbm3(uv, 3., 6.));
  float crack = smoothstep(wide, .0, e), core = smoothstep(wide * .35, .0, e);
  float thin = smoothstep(.55, .85, fbm3(uv, 6., 7.) + (id - .5) * .3);
  float grain = fbm3(uv * vec2(1., 1.), 30., 8.);
  float I = mix(.03 + thin * .12 + (grain - .5) * .04, 1., crack * .7 + core * .3);
  col = S(vec3(I));
  h = .6 - crack * .4 + (id - .5) * .08 + (grain - .5) * .08;
  rough = .9; metal = 0.;
}`];
  X.EXSRC = EX;
  X.mirror = (g) => mirror(g);
  // a surface by name: { map, normalMap, orm } (made at first asking; null where there is no GPU to make it)
  X.tex = function (name) {
    if (texCache[name] !== undefined) return texCache[name];
    const src = EX[name], renderer = G.renderer; texCache[name] = null;
    if (!src || !renderer) return null;
    const t0 = performance.now();
    try {
      const size = src[0], rts = X.bake(renderer, size, src[2], { normal: src[1], ao: 2.5, mat: X.pendingMat('x:' + name), pic: src[3] });
      texCache[name] = { map: rts[0].texture, normalMap: rts[1].texture, orm: rts[2].texture }; X.stats.surf += Math.round(performance.now() - t0);
    } catch (e) { console.warn('gfx: no surface', name, e); }
    return texCache[name];
  };

  // ---- the hands: js/hand.js (a hand mesh drawn by a person, on bones). Here, what the sleeve below and X.mirror still use
  const HV = THREE.Vector3;
  // the same shape seen in a mirror (x turned over, and with it the way each face winds)
  function mirror(g) {
    const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, ix = m.index;
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
    for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
    return m;
  }

  // ---- the sleeve over a forearm, from the glove's cuff (the origin) back along +z to the elbow at len. The forearm under it is an
  // oval (wide across the back of the hand, +y), swelling towards the elbow; the wool hangs loose on it, gathered into the glove's cuff,
  // pushed up in rings of folds above the wrist, in long slanting folds higher up, sagging under the arm, a seam along its underside.
  // Over it, a bracer of hard leather with rolled edges, laced shut by two straps round it, each through an iron buckle on the outer
  // side of the arm. Parts: [{ g, m: 'cloth' | 'bracer' | 'strap' | 'iron' }] ----
  const slvC = {};
  const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const armOval = (z, a) => { const t = Math.min(1, Math.max(0, z / 0.26)), w = 0.0262 + 0.0145 * Math.pow(Math.sin(Math.min(1, t * 1.2) * Math.PI / 2), 1.3), h = 0.02 + 0.0125 * Math.pow(Math.sin(Math.min(1, t * 1.25) * Math.PI / 2), 1.2), c = Math.cos(a), s = Math.sin(a); return 1 / Math.sqrt(c * c / (w * w) + s * s / (h * h)); };
  function tube(z0, z1, nz, nr, rf, tile, warp) {   // (warp: where each step falls along it, 0..1 to 0..1 - closer where the shape changes faster)
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= nz; i++) { const z = z0 + (z1 - z0) * (warp ? warp(i / nz) : i / nz); let arc = 0, px = 0, py = 0; for (let j = 0; j <= nr; j++) { const a = j / nr * Math.PI * 2 - Math.PI / 2, r = rf(z, a), x = Math.cos(a) * r, y = Math.sin(a) * r; if (j) arc += Math.hypot(x - px, y - py); px = x; py = y; pos.push(x, y, z); uv.push(arc / tile, z / tile); } }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nr; j++) { const a0 = i * (nr + 1) + j, b = a0 + 1, c = a0 + nr + 1, d = c + 1; idx.push(a0, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const nm = g.attributes.normal; for (let i = 0; i <= nz; i++) { const a0 = i * (nr + 1), b = a0 + nr, x = nm.getX(a0) + nm.getX(b), y = nm.getY(a0) + nm.getY(b), z = nm.getZ(a0) + nm.getZ(b), l = Math.hypot(x, y, z) || 1; nm.setXYZ(a0, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l); }
    return g;
  }
  X.sleeve = function (len) {
    len = Math.round((len || 0.34) * 100) / 100; if (slvC[len]) return slvC[len];
    const SEAM = -Math.PI / 2 - 0.55, BR0 = 0.088, BR1 = 0.205, STR = [0.116, 0.178], BUCK = Math.PI / 2 + 0.75;
    const under = (z) => smooth(BR0 - 0.012, BR0 + 0.002, z) * smooth(BR1 + 0.012, BR1 - 0.002, z);   // (pressed flat under the bracer)
    const cloth = (z, a) => {
      const bunch = smooth(0.1, 0.006, z), ph = z * Math.PI * 2 / 0.019 + 0.9 * Math.sin(z * 95) + 1.6 * Math.sin(a * 2 + 0.7) + 0.8 * Math.sin(a * 3 - 1) + 0.35 * Math.sin(a * 5 + z * 40), ring = Math.pow(0.5 + 0.5 * Math.sin(ph), 1.6) * (0.5 + 0.5 * Math.sin(a * 1.3 + z * 70 + 0.4));   // (the folds slanting, running out partway round)
      const up = smooth(0.06, 0.13, z), sag = Math.max(0, -Math.sin(a)) * 0.0075 * smooth(0.02, 0.22, z);
      const folds = up * (0.0042 * Math.sin(a * 3 + z * 9 + 0.5) + 0.0026 * Math.sin(a * 5 - z * 15 + 2.1) + 0.0012 * Math.sin(a * 8 + z * 28));
      const seam = -0.001 * Math.exp(-((((a - SEAM + Math.PI) % (Math.PI * 2) - Math.PI) / 0.05) ** 2));
      const free = 1 - under(z), r = armOval(z, a) + 0.0032 + 0.0058 * free + bunch * (0.0016 + ring * 0.0068) * free + (folds + sag) * free + seam;
      const g0 = 1 / Math.sqrt((Math.cos(a) / 0.0288) ** 2 + (Math.sin(a) / 0.0238) ** 2);
      // (its end gathered into the glove's cuff, an oval inside the cuff's mouth: hand.js)
      return g0 + (r - g0) * smooth(-0.005, 0.01, z);
    };
    const bR = (z, a) => armOval(z, a) + 0.0064 + 0.0009 * Math.sin(a * 2 + z * 20) + 0.0005 * Math.sin(a * 7 - z * 60);
    const bracer = (z, a) => { const e = Math.min(z - BR0, BR1 - z), roll = 0.0017 * Math.exp(-(((e - 0.0026) / 0.0024) ** 2)), pinch = STR.reduce((m, c) => m - 0.0007 * smooth(0.011, 0.006, Math.abs(z - c)), 0); return bR(z, a) + roll + pinch - 0.0016 * smooth(0.0035, 0.0, e); };
    const parts = [{ g: tube(-0.005, len, 52, 28, cloth, 0.075, (u) => u * (0.55 + 0.45 * u)), m: 'cloth' }, { g: tube(BR0, BR1, 24, 28, bracer, 0.05), m: 'bracer' }];
    // the straps: flat bands round the bracer, their edges squared off
    const straps = STR.map((c) => tube(c - 0.0064, c + 0.0064, 5, 28, (z, a) => bR(z, a) - 0.0007 + 0.0021 * smooth(0.0064, 0.0052, Math.abs(z - c)) + 0.0006 * smooth(0.0, 0.0012, -Math.cos(a - BUCK) - 0.92), 0.04));
    parts.push({ g: X.Geo ? X.Geo.merge(straps) : straps[0], m: 'strap' });
    // the buckles, on the outer side of the arm: a frame of iron bars, its tongue across it to the strap's holes, the strap's end out
    // past it (in leather, with the straps)
    const iron = [], ends = [], M4 = new THREE.Matrix4();
    for (const zc of STR) {
      const r = bR(zc, BUCK) + 0.0021 + 0.0011, n = new HV(Math.cos(BUCK), Math.sin(BUCK), 0), t = new HV(-Math.sin(BUCK), Math.cos(BUCK), 0), Z = new HV(0, 0, 1);
      M4.makeBasis(t, n, Z).setPosition(n.x * r, n.y * r, zc);
      const bx = (list, w, h, d, x, y, z) => list.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z).applyMatrix4(M4));
      bx(iron, 0.003, 0.0026, 0.0176, -0.0082, 0, 0); bx(iron, 0.003, 0.0026, 0.0176, 0.0082, 0, 0); bx(iron, 0.0194, 0.0026, 0.003, 0, 0, -0.0073); bx(iron, 0.0194, 0.0026, 0.003, 0, 0, 0.0073);
      bx(iron, 0.0016, 0.0018, 0.0142, 0.003, 0.0012, 0); bx(iron, 0.0016, 0.0014, 0.0022, 0.0068, 0.0006, 0);   // (the tongue, its tip over the far bar)
      bx(ends, 0.022, 0.0018, 0.0124, 0.0185, -0.0004, 0);   // (the strap's end, out past the buckle)
    }
    parts.push({ g: X.Geo ? X.Geo.merge(ends) : ends[0], m: 'strap' }, { g: X.Geo ? X.Geo.merge(iron) : iron[0], m: 'iron' });
    return (slvC[len] = parts);
  };
})();
// ---- a skeleton's bones: the skull, jaw, pelvis and the long bones with their knobbed ends are distance fields; the ribs are bent
// tubes; the spine is one vertebra repeated; helmet, sword and shield are turned and pushed-out parts. Made once, shared by every
// skeleton (enemies.js hangs them on the joints it already has) ----
(function () {
  const X = G.GFX, S = X.S, smin = S.smin, V3 = THREE.Vector3;
  const V = new V3(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), SC = new V3();
  const Geo = X.Geo = {};
  // place a geometry: p position, r rotation (radians), s scale (a number or [x, y, z])
  Geo.xf = function (g, p, r, s) {
    E.set(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0); Q.setFromEuler(E);
    if (s === undefined) SC.set(1, 1, 1); else if (typeof s === 'number') SC.set(s, s, s); else SC.set(s[0], s[1], s[2]);
    V.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0); M4.compose(V, Q, SC); g.applyMatrix4(M4); return g;
  };
  // a round bar from point a to point b
  Geo.rod = function (a, b, r, seg, r2) {
    const d = new V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 6, 1);
    g.translate(0, len / 2, 0); Q.setFromUnitVectors(V.set(0, 1, 0), d.normalize()); M4.makeRotationFromQuaternion(Q); M4.setPosition(a[0], a[1], a[2]); g.applyMatrix4(M4); return g;
  };
  // a turned part about the y axis: [radius, height] pairs
  Geo.lathe = (pts, seg) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p[0], 1e-5), p[1])), seg || 12);
  // join geometries (already placed) into one: position, normal, uv
  Geo.merge = function (list) {
    let n = 0; const parts = [];
    for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; if (!g.attributes.normal) g.computeVertexNormals(); parts.push(g); n += g.attributes.position.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const g of parts) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += c; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    // (where the marked ones among them lie in it: [mark, first corner, how many] - X.cut takes them off again)
    o = 0; for (let i = 0; i < parts.length; i++) { const t = list[i].userData.tag, c = parts[i].attributes.position.count; if (t) (out.userData.tags = out.userData.tags || []).push([t, o, c]); o += c; }
    return out;
  };
  // the same triangles with their corners shared: corners that agree to the bit in every attribute (place, normal, uv, colour) become
  // one vertex and the triangles index them. Drawn exactly as before (the same numbers at every corner of every triangle), with a third
  // to a sixth of the vertices for the world's mesh to copy and the card to transform. Geometry that is indexed already is returned as is
  Geo.weld = function (g) {
    if (!g || g.index || !g.attributes.position) return g;
    const names = Object.keys(g.attributes), A = names.map((k) => g.attributes[k]);
    for (const a of A) if (a.isInterleavedBufferAttribute || !a.array || a.array.BYTES_PER_ELEMENT !== 4) return g;
    const n = g.attributes.position.count, bits = A.map((a) => new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length)), sz = A.map((a) => a.itemSize);
    const same = (i, j) => { for (let k = 0; k < bits.length; k++) { const b = bits[k], s = sz[k]; for (let c = 0; c < s; c++) if (b[i * s + c] !== b[j * s + c]) return false; } return true; };
    const map = new Map(), remap = new Uint32Array(n), keep = [];
    for (let i = 0; i < n; i++) {
      let h = 0x811c9dc5; for (let k = 0; k < bits.length; k++) { const b = bits[k], s = sz[k]; for (let c = 0; c < s; c++) h = Math.imul(h ^ b[i * s + c], 0x01000193) >>> 0; }
      let lst = map.get(h), hit = -1;
      if (lst) { for (const u of lst) if (same(keep[u], i)) { hit = u; break; } } else map.set(h, lst = []);
      if (hit < 0) { hit = keep.length; keep.push(i); lst.push(hit); }
      remap[i] = hit;
    }
    const out = new THREE.BufferGeometry();
    names.forEach((nm, k) => { const s = sz[k], src = A[k].array, dst = new src.constructor(keep.length * s); for (let u = 0; u < keep.length; u++) for (let c = 0; c < s; c++) dst[u * s + c] = src[keep[u] * s + c]; out.setAttribute(nm, new THREE.BufferAttribute(dst, s, A[k].normalized)); });
    out.setIndex(new THREE.BufferAttribute(keep.length > 65535 ? remap : Uint16Array.from(remap), 1));
    out.userData = g.userData;
    return out;
  };
  const chain = (x, y, z, pts, r0, r1, k) => S.chain(x, y, z, pts, r0, r1, k || 0.004);

  function skull(x, y, z) {
    const ax = Math.abs(x);
    let d = S.ell(x, y, z, 0, 0.098, -0.012, 0.073, 0.08, 0.092);                                  // braincase
    d = smin(d, S.box(ax, y, z, 0, 0.05, 0.05, 0.049, 0.046, 0.031, 0.024), 0.028);                // the face
    d = smin(d, S.cap(ax, y, z, 0, 0.089, 0.079, 0.05, 0.085, 0.069, 0.0115), 0.012);              // brow ridge
    d = smin(d, S.ell(ax, y, z, 0.052, 0.036, 0.058, 0.02, 0.0135, 0.024), 0.012);                 // cheekbone
    d = smin(d, S.cap(ax, y, z, 0.058, 0.036, 0.046, 0.071, 0.04, -0.004, 0.0068), 0.008);         // its arch back to the ear
    d = smin(d, S.box(ax, y, z, 0, -0.005, 0.066, 0.03, 0.021, 0.02, 0.012), 0.016);               // upper jaw
    d = smin(d, S.ell(ax, y, z, 0.05, 0.02, -0.03, 0.016, 0.022, 0.018), 0.014);
    d = S.cut(d, S.ell(ax, y, z, 0.031, 0.058, 0.09, 0.0215, 0.0195, 0.036), 0.006);               // eye sockets
    d = S.cut(d, S.ell(ax, y, z, 0.0078, 0.019, 0.097, 0.0105, 0.018, 0.024), 0.004);              // nose
    d = S.cut(d, S.ell(x, y, z, 0, 0.036, 0.097, 0.008, 0.013, 0.022), 0.004);
    d = S.cut(d, S.ell(ax, y, z, 0.087, 0.062, 0.014, 0.018, 0.03, 0.036), 0.012);                 // temple
    d = S.cut(d, S.ell(ax, y, z, 0.064, 0.016, 0.034, 0.012, 0.017, 0.03), 0.008);
    return d;
  }
  function jaw(x, y, z) {
    const ax = Math.abs(x);
    let d = chain(ax, y, z, [[0, -0.066, 0.084], [0.02, -0.064, 0.075], [0.035, -0.058, 0.046], [0.046, -0.05, 0.012]], 0.0085, 0.0075);
    d = smin(d, chain(ax, y, z, [[0, -0.054, 0.081], [0.019, -0.052, 0.072], [0.033, -0.048, 0.045], [0.045, -0.042, 0.012]], 0.007, 0.0065), 0.006);
    d = smin(d, S.cone(ax, y, z, 0.046, -0.048, 0.012, 0.058, 0.012, 0.0, 0.009, 0.0065), 0.006);  // the branch up to the hinge
    d = smin(d, S.sph(x, y, z, 0, -0.068, 0.085, 0.011), 0.008);                                   // chin
    return d;
  }
  function pelvis(x, y, z) {
    const ax = Math.abs(x);
    let wing = S.ell(ax, y, z, 0.082, 0.04, -0.014, 0.055, 0.058, 0.044);
    wing = S.smax(wing, -S.ell(ax, y, z, 0.062, 0.056, 0.022, 0.058, 0.07, 0.054), 0.012);         // hollowed from the front: a thin flaring blade
    let d = wing;
    d = smin(d, S.box(x, y, z, 0, 0.03, -0.056, 0.03, 0.046, 0.014, 0.012), 0.02);                 // sacrum
    d = smin(d, S.sph(ax, y, z, 0.085, -0.04, 0.0, 0.03), 0.02);                                   // about the hip socket
    d = smin(d, S.tor(ax, y, z, 0.05, -0.078, 0.022, 0.55, 0.0, 0.835, 0.03, 0.0085), 0.012);
    d = smin(d, S.cap(ax, y, z, 0, -0.072, 0.058, 0.04, -0.052, 0.05, 0.0095), 0.01);
    return d;
  }
  function femur(x, y, z) {      // the ball at the origin, the shaft out and down to the knee at (0.024, -0.445)
    let d = S.sph(x, y, z, 0, 0, 0, 0.021);
    d = smin(d, S.cone(x, y, z, 0, 0, 0, 0.042, -0.022, 0, 0.013, 0.015), 0.01);
    d = smin(d, S.ell(x, y, z, 0.053, -0.012, -0.004, 0.016, 0.024, 0.018), 0.012);
    d = smin(d, S.cone(x, y, z, 0.044, -0.03, 0, 0.024, -0.4, 0.004, 0.0145, 0.0125), 0.014);
    d = smin(d, S.ell(x, y, z, 0.006, -0.435, 0.0, 0.019, 0.02, 0.024), 0.014);
    d = smin(d, S.ell(x, y, z, 0.042, -0.435, 0.0, 0.019, 0.02, 0.024), 0.014);
    return d;
  }
  function shin(x, y, z) {       // the broad top under the knee, the shaft, the ankle knob; the thin bone beside it
    let d = S.ell(x, y, z, 0, -0.012, 0, 0.034, 0.016, 0.026);
    d = smin(d, S.cone(x, y, z, 0, -0.02, 0.004, 0.0, -0.36, 0.002, 0.016, 0.011), 0.016);
    d = smin(d, S.ell(x, y, z, -0.004, -0.385, 0, 0.02, 0.018, 0.018), 0.012);
    d = smin(d, S.cap(x, y, z, 0.03, -0.03, -0.012, 0.027, -0.385, -0.008, 0.0062), 0.006);
    return d;
  }
  function humerus(x, y, z) {    // the head turned in to the shoulder, the flared end at the elbow (0, -0.305)
    let d = S.sph(x, y, z, -0.012, -0.004, 0, 0.02);
    d = smin(d, S.ell(x, y, z, 0.008, -0.012, 0, 0.014, 0.018, 0.016), 0.01);
    d = smin(d, S.cone(x, y, z, 0.002, -0.02, 0, 0, -0.27, 0, 0.012, 0.0105), 0.012);
    d = smin(d, S.ell(x, y, z, 0, -0.295, 0, 0.027, 0.013, 0.013), 0.012);
    return d;
  }
  // a row of teeth round the jaw: each its own small block, some longer, some gone
  function teeth(y, r, cz, sd, down) {
    const out = []; let s = sd; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = -6; i <= 6; i++) {
      if (i === 0) continue; const k = Math.abs(i), a = (k - 0.5) / 6 * 1.25 * Math.sign(i), gone = rnd() < 0.15 && k > 1, hh = (k < 3 ? 0.0125 : k < 5 ? 0.0115 : 0.0095) * (0.85 + rnd() * 0.3), w = k < 3 ? 0.0052 : 0.0062;
      if (gone) continue;
      out.push(Geo.xf(new THREE.BoxGeometry(w, hh, k < 5 ? 0.0045 : 0.0066), [Math.sin(a) * r, y + (down ? hh / 2 : -hh / 2), cz + Math.cos(a) * r], [(rnd() - 0.5) * 0.12, a, (rnd() - 0.5) * 0.1]));
    }
    return out;
  }
  // a plain long bone down from the origin: thin shaft, knobbed ends
  const bone = (len, r, ra, rb) => { const g = Geo.lathe([[0.0004, 0], [ra * 0.75, 0], [ra, ra * 0.5], [ra * 0.9, ra * 1.3], [r, len * 0.22], [r * 0.9, len * 0.5], [r, len * 0.8], [rb * 0.9, len - rb * 1.3], [rb, len - rb * 0.5], [rb * 0.7, len], [0.0004, len]], 8); g.rotateX(Math.PI); return g; };
  const vert = (r, h) => Geo.merge([Geo.lathe([[0.0004, 0], [r, 0], [r * 0.86, h * 0.5], [r, h], [0.0004, h]], 8), Geo.xf(new THREE.BoxGeometry(r * 0.42, h * 0.8, r * 1.9), [0, h * 0.3, -r * 1.7], [0.45, 0, 0]), Geo.xf(new THREE.BoxGeometry(r * 3.2, h * 0.5, r * 0.5), [0, h * 0.55, -r * 0.9])]);

  // (the skull and the jaw as they are carved, with their teeth, for one lying by itself: groundlook.js)
  X.boneSrc = { skull, jaw, teeth };
  let cache = null;
  X.bones = function () {
    if (cache) return cache;
    const t0 = performance.now(), b = {}, TAU = Math.PI * 2;
    b.skull = Geo.merge([S.mesh(skull, [-0.1, -0.05, -0.115], [0.1, 0.19, 0.11], 0.0046)].concat(teeth(-0.0245, 0.0275, 0.057, 5, false)));
    b.jaw = Geo.merge([S.mesh(jaw, [-0.07, -0.085, -0.012], [0.07, 0.025, 0.105], 0.004)].concat(teeth(-0.0475, 0.0262, 0.056, 9, true))); b.jaw.translate(0, -0.012, 0);
    b.pelvis = S.mesh(pelvis, [-0.16, -0.125, -0.085], [0.16, 0.13, 0.085], 0.0058); b.pelvis.scale(1.12, 0.92, 0.95); b.pelvis.computeVertexNormals();
    // (the long bones are made for the +x side - the ball of each turned in towards the body - and mirrored for the other)
    const fem = S.mesh(femur, [-0.03, -0.47, -0.035], [0.08, 0.03, 0.035], 0.0052); fem.translate(-0.024, 0, 0); fem.scale(1, 1.034, 1); b.femP = fem; b.femN = X.mirror(fem);
    const sh = S.mesh(shin, [-0.045, -0.415, -0.035], [0.045, 0.012, 0.035], 0.0052); sh.scale(1, 0.95, 1); b.shinP = sh; b.shinN = X.mirror(sh);
    const hu = S.mesh(humerus, [-0.04, -0.32, -0.03], [0.035, 0.025, 0.03], 0.0048); b.humP = hu; b.humN = X.mirror(hu);
    b.forearm = Geo.merge([Geo.xf(bone(0.285, 0.0058, 0.0105, 0.0125), [0.011, 0, 0.002]), Geo.xf(bone(0.29, 0.0052, 0.013, 0.0085), [-0.011, 0, -0.002])]);
    // ribs: a bent tube each, from the spine round to the breastbone; the lowest two stop short. With the breastbone, collarbones and the spine behind
    const Wd = [0.07, 0.096, 0.113, 0.125, 0.133, 0.137, 0.137, 0.132, 0.122, 0.106], Fr = [0.072, 0.086, 0.096, 0.101, 0.103, 0.1, 0.094, 0.082, 0.06, 0.03], ch = [];
    for (let i = 0; i < 10; i++) for (const sx of [-1, 1]) {
      const y0 = 0.257 - i * 0.026, drop = 0.03 + i * 0.0065, pm = i < 7 ? 1 : i === 7 ? 0.9 : i === 8 ? 0.7 : 0.55, zc = (Fr[i] - 0.06) / 2, dz = (Fr[i] + 0.06) / 2, pts = [];
      for (let k = 0; k <= 10; k++) { const ph = k / 10 * Math.PI * pm; pts.push(new V3(sx * (0.007 + Wd[i] * Math.sin(ph)), y0 - drop * Math.pow(ph / Math.PI, 1.3), zc - dz * Math.cos(ph))); }
      ch.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0064, 5, false));
    }
    ch.push(Geo.xf(X.makeRbox(0.036, 0.2, 0.013, 0.005, 1), [0, 0.133, 0.1], [-0.12, 0, 0]));
    for (const sx of [-1, 1]) ch.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(sx * 0.018, 0.24, 0.092), new V3(sx * 0.07, 0.262, 0.08), new V3(sx * 0.125, 0.268, 0.04), new V3(sx * 0.178, 0.262, -0.005)]), 8, 0.0068, 5, false));
    const vt = vert(0.0165, 0.0185); for (let i = 0; i < 12; i++) ch.push(Geo.xf(vt.clone(), [0, i * 0.0225, -0.062 - Math.sin(i / 11 * Math.PI) * 0.012]));
    b.chest = Geo.merge(ch); b.chest.scale(1.22, 1.22, 1.22);
    const vl = vert(0.021, 0.026), lum = []; for (let i = 0; i < 5; i++) lum.push(Geo.xf(vl.clone(), [0, i * 0.036, Math.sin(i / 4 * Math.PI) * 0.014])); b.lumbar = Geo.merge(lum);
    const vc = vert(0.012, 0.016), nk = []; for (let i = 0; i < 5; i++) nk.push(Geo.xf(vc.clone(), [0, i * 0.022, i * 0.004])); b.neck = Geo.merge(nk);
    // a fist of small bones; a foot
    const hand = [new THREE.BoxGeometry(0.05, 0.02, 0.024)];
    for (let f = 0; f < 4; f++) { const x = -0.027 + f * 0.018; hand.push(Geo.rod([x * 0.5, -0.005, 0], [x, -0.07, 0.004], 0.0048, 5, 0.0055), Geo.rod([x, -0.074, 0.006], [x, -0.105, 0.03], 0.005, 5, 0.0045), Geo.rod([x, -0.107, 0.033], [x, -0.094, 0.057], 0.0045, 5, 0.004)); }
    hand.push(Geo.rod([0.025, -0.01, 0.005], [0.04, -0.045, 0.025], 0.0055, 5, 0.005), Geo.rod([0.04, -0.047, 0.027], [0.03, -0.07, 0.052], 0.0048, 5, 0.004));
    b.hand = Geo.merge(hand);
    const foot = [Geo.xf(X.makeRbox(0.05, 0.045, 0.075, 0.016, 1), [0, -0.035, -0.012]), Geo.xf(X.makeRbox(0.04, 0.035, 0.05, 0.014, 1), [0, -0.058, -0.05])];
    for (let f = 0; f < 5; f++) { const x = -0.026 + f * 0.013; foot.push(Geo.rod([x * 0.6, -0.05, 0.02], [x, -0.078, 0.095], 0.0055, 5, 0.0045), Geo.rod([x, -0.08, 0.098], [x * 1.05, -0.086, 0.135 - Math.abs(f - 1) * 0.008], 0.0045, 5, 0.0035)); }
    b.foot = Geo.merge(foot);
    // a kettle helmet: a dome with a brim, rivets about it
    const hl = [Geo.lathe([[0.0005, 0.142], [0.05, 0.134], [0.086, 0.107], [0.101, 0.062], [0.104, 0.03], [0.156, 0.006], [0.157, -0.001], [0.099, 0.021], [0.095, 0.06], [0.081, 0.101], [0.048, 0.127], [0.0005, 0.135]], 20)];
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; hl.push(Geo.xf(new THREE.SphereGeometry(0.006, 5, 4), [Math.cos(a) * 0.108, 0.033, Math.sin(a) * 0.108])); }
    b.helmet = Geo.merge(hl); b.helmet.scale(1.1, 0.92, 1.1);
    // sword: it runs along +z from the hand (blade, cross-guard, grip, pommel)
    const bs = new THREE.Shape([[0.02, -0.024], [0.62, -0.021], [0.78, 0], [0.62, 0.021], [0.02, 0.024]].map((p) => new THREE.Vector2(p[0], p[1])));
    const blade = new THREE.ExtrudeGeometry(bs, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0032, bevelSize: 0.0032, bevelOffset: -0.0032, bevelSegments: 1 }); blade.translate(0, 0, -0.001); blade.rotateY(-Math.PI / 2);
    const grip = new THREE.CylinderGeometry(0.012, 0.0135, 0.13, 8); grip.rotateX(Math.PI / 2); grip.translate(0, 0, -0.06);
    b.sword = Geo.merge([blade, Geo.xf(X.makeRbox(0.026, 0.19, 0.022, 0.006, 1), [0, 0, 0.012]), grip, Geo.xf(new THREE.SphereGeometry(0.019, 8, 6), [0, 0, -0.135])]);
    // shield: its face to +z
    const shd = [Geo.lathe([[0.0005, 0.048], [0.1, 0.044], [0.2, 0.03], [0.292, 0.004], [0.292, -0.012], [0.2, 0.014], [0.1, 0.028], [0.0005, 0.032]], 28), Geo.lathe([[0.278, 0.012], [0.3, 0.004], [0.303, -0.008], [0.296, -0.016], [0.28, -0.006]], 28), Geo.lathe([[0.0005, 0.1], [0.03, 0.094], [0.055, 0.074], [0.066, 0.05], [0.082, 0.044], [0.082, 0.038], [0.0005, 0.04]], 14)];
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; shd.push(Geo.xf(new THREE.SphereGeometry(0.008, 5, 4), [Math.cos(a) * 0.23, 0.027, Math.sin(a) * 0.23])); }
    b.shield = Geo.merge(shd); b.shield.rotateX(Math.PI / 2); b.shield.scale(0.85, 0.85, 0.85);
    let tris = 0; for (const k in b) { b[k].computeBoundingSphere(); tris += b[k].attributes.position.count / 3; }
    X.stats.bones = Math.round(performance.now() - t0); X.stats.boneTris = Math.round(tris);
    return (cache = b);
  };
  // the surface of old bone, pale (a skeleton's own colour is laid over it)
  X.EXSRC.bone = [512, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 20., 2.), n3 = fbm(uv, 90., 3.);
  vec3 pore = voro(uv, 70., 4.); float pr = smoothstep(.22, .0, pore.x) * step(.82, pore.z);
  vec3 vc = voro(uv, 7., 9.); float crack = (1. - smoothstep(.0, .012, vc.y - vc.x)) * smoothstep(.5, .65, fbm(uv, 3., 12.));
  h = .55 + (n2 - .5) * .22 + (n3 - .5) * .12 - pr * .1 - crack * .22;
  vec3 c = mix(vec3(.96, .94, .9), vec3(.82, .76, .64), smoothstep(.35, .7, n1 + (n2 - .5) * .4));
  c = mix(c, vec3(.44, .36, .26), clamp(pr * .4 + crack * .8 + smoothstep(.6, .85, fbm(uv, 6., 20.)) * .5, 0., 1.)); c *= .88 + n3 * .24;
  col = S(c); rough = .84 + (n2 - .5) * .2 + pr * .16; metal = 0.;
}`];
})();
// ---- the rifle (assault / burst / marksman): receivers from outlines pushed out to a thickness, a rail of real teeth, a handguard of
// eight plates with slots cut through them, a turned barrel, flip-up sights. Built in its own measure (metres, the bore along -z through
// the origin) and then fitted to where weapons.js keeps its muzzle, grip, rail and sight line. One geometry per material. ----
(function () {
  const X = G.GFX, Geo = X.Geo, TAU = Math.PI * 2;
  const rrect = (cx, cy, w, h, r, n) => {
    const p = []; n = n || 3; r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5);
    const cs = [[cx + w / 2 - r, cy + h / 2 - r, 0], [cx - w / 2 + r, cy + h / 2 - r, 1], [cx - w / 2 + r, cy - h / 2 + r, 2], [cx + w / 2 - r, cy - h / 2 + r, 3]];
    for (const [x, y, q] of cs) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    return p;
  };
  const circle = (cx, cy, r, n) => { const p = []; for (let i = 0; i < (n || 14); i++) { const a = i / (n || 14) * TAU; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; };
  const arcRing = (r0, r1, a0, a1, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([Math.cos(a) * r1, Math.sin(a) * r1]); } for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; p.push([Math.cos(a) * r0, Math.sin(a) * r0]); } return p; };
  // an outline (pairs) pushed out to a depth along z, centred on z = 0; its edges chamfered
  const ext = (pts, depth, bevel, holes, steps) => {
    const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    if (holes) for (const h of holes) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    bevel = Math.max(0, Math.min(bevel === undefined ? 0.0015 : bevel, depth / 2 - 1e-5));
    const g = new THREE.ExtrudeGeometry(sh, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: steps || 1, curveSegments: 8, steps: 1 });
    g.translate(0, 0, -(depth - bevel * 2) / 2); return g;
  };
  // a cross-section (x, y) pushed along the bore from f0 to f1 (f: forward of the origin; forward is -z)
  const sec = (pts, f0, f1, bevel, holes) => { const g = ext(pts, f1 - f0, bevel, holes); g.translate(0, 0, -(f0 + f1) / 2); return g; };
  // a side outline ([forward, height]) pushed out to a width across the gun
  const side = (pts, width, bevel, holes, x, steps) => { const g = ext(pts, width, bevel, holes, steps); g.rotateY(Math.PI / 2); if (x) g.translate(x, 0, 0); return g; };
  const sh2 = (pts, dx, dy) => pts.map((p) => [p[0] + (dx || 0), p[1] + (dy || 0)]);
  const rb = (w, h, d, r, x, y, f, rot) => Geo.xf(X.makeRbox(w, h, d, r === undefined ? 0.0012 : r, 1), [x, y, -f], rot);
  const lathe = (pts, seg) => { const g = Geo.lathe(pts, seg || 18); g.rotateX(-Math.PI / 2); return g; };   // about the bore: [radius, forward]
  // the pieces of a gun that another can take the place of are marked as it is shaped: 'brl' its barrel, 'muz' what is on the end of it,
  // 'fs' what stands near that end and goes with it, 'butt' its stock and 'pad' the plate behind that, 'tube' the tube a stock slides on, 'mt' the tube under a shotgun's barrel
  const tg = (t, g) => { g.userData.tag = t; return g; }, tgs = (t, l) => l.map((g) => tg(t, g));
  // a stock cut from one outline: what it was cut from is kept (KO: in the game's measure), for the parts that alter it. d: how much of its
  // comb may be cut free; f0: how far forward that begins
  const KO = {}, buttG = (kind, p, w, c, H, d, f0, m) => { const k = m ? m[0] : 1, y = m ? m[1] : 0, z = m ? m[2] : 0, at = (l) => l.map((q) => [q[0] * k - z, q[1] * k + y]); KO[kind] = { p: at(p), w: w * k, c: c * k, H: H ? H.map(at) : null, d, f0: f0 * k - z }; return tg('butt', side(p, w, c, H, 0, 2)); };
  // lay the texture on by position, from the side each face looks to: every part then carries it at one grain
  function boxUV(g, k) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i) * k, y = p.getY(i) * k, z = p.getZ(i) * k; if (ax >= ay && ax >= az) uv.setXY(i, z, y); else if (ay >= az) uv.setXY(i, x, z); else uv.setXY(i, x, y); }
    return g;
  }
  // (wood is laid on by boxUV with its grain across the piece on top and beneath: turned there, to run along it as on the sides; drawn out, as it is looked along)
  function grained(g, k) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const ay = Math.abs(n.getY(i)); if (ay > Math.abs(n.getX(i)) && ay >= Math.abs(n.getZ(i))) uv.setXY(i, p.getZ(i) * k * 0.4, p.getX(i) * k); }
    return g;
  }
  const cache = {};
  // kind: 'rifle' | 'burst' | 'dmr' | 'smg' (the same make, short: a plain barrel, a straight magazine). Returns { metal, poly, steel, mag (geometry about its own middle), magAt [x, y, z], muzzleY }
  X.rifleParts = function (kind, cut) {   // (cut: with a handguard cut back for a short barrel)
    const kk = cut ? kind + '|s' : kind; if (cache[kk]) return cache[kk];
    const long = kind === 'dmr', smg = kind === 'smg', ME = [], PO = [], ST = [],
      SCL = smg ? 1.062 : 1.215, Y0 = smg ? 0.0272 : 0.030, Z0 = smg ? -0.031 : -0.0154,   // its own measure -> the game's: the muzzle, grip and rail land where they were
      UT = 0.0215, RY = UT + 0.0094, UPW = 0.043, UB = -0.021, L = -1, EXT = long ? 0.09 : 0;
    // upper receiver: a section pushed along the bore
    const upSec = [[-UPW / 2, UB], [UPW / 2, UB], [UPW / 2, 0.007], [UPW / 2 - 0.0035, 0.0155], [0.0105, UT], [-0.0105, UT], [-UPW / 2 + 0.0035, 0.0155], [-UPW / 2, 0.007]];
    ME.push(sec(upSec, -0.104, 0.099, 0.0012));
    ME.push(rb(0.004, 0.017, 0.062, 0.0015, L * (UPW / 2 + 0.0008), -0.002, -0.058), rb(0.0035, 0.012, 0.03, 0.0015, L * (UPW / 2 + 0.0006), 0.002, 0.07));
    ME.push(rb(0.006, 0.02, 0.05, 0.0025, UPW / 2 + 0.001, 0.0, -0.066));
    ST.push(Geo.rod([UPW / 2, 0.004, 0.088], [UPW / 2 + 0.012, 0.004, 0.096], 0.006, 10));
    ME.push(rb(0.013, 0.007, 0.03, 0.0015, 0, UT - 0.0035, -0.112), rb(0.054, 0.0085, 0.011, 0.002, 0, UT - 0.0035, -0.124));
    // rail: a dovetail base with a tooth every 10 mm
    const dove = [[-0.0078, 0], [0.0078, 0], [0.0078, 0.0026], [0.0106, 0.0054], [0.0106, 0.0068], [0.0086, 0.0094], [-0.0086, 0.0094], [-0.0106, 0.0068], [-0.0106, 0.0054], [-0.0078, 0.0026]];
    const base = [[-0.0078, 0], [0.0078, 0], [0.0078, 0.0056], [-0.0078, 0.0056]];
    const rail = (f0, f1) => { ME.push(sec(sh2(base, 0, UT), f0, f1, 0)); for (let f = f0 + 0.0026; f + 0.0052 <= f1 + 1e-6; f += 0.01) ME.push(sec(sh2(dove, 0, UT), f, f + 0.0052, 0.0005)); };
    rail(-0.101, 0.098);
    // handguard: eight plates about the barrel, slots cut through them
    const HW = 0.046, HC = UT - HW / 2, HF0 = 0.101, HF1 = cut ? (smg ? 0.216 : 0.347 + EXT * 0.5) : smg ? 0.25 : 0.42 + EXT * 0.6, fw = HW * Math.tan(Math.PI / 8) + 0.0016, th = 0.0024;
    const oct = (w) => { const p = [], R = w / 2 / Math.cos(Math.PI / 8); for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; p.push([Math.cos(a) * R, HC + Math.sin(a) * R]); } return p; };
    ME.push(sec(oct(HW), HF0, HF0 + 0.02, 0.0012), sec(oct(HW + 0.002), HF0 + 0.004, HF0 + 0.012, 0.0008), sec(oct(HW), HF1 - 0.004, HF1, 0.0008, [circle(0, HC, 0.0165, 16)]));
    for (let k = 0; k < 8; k++) {
      const ang = k * Math.PI / 4, holes = [];
      if (k !== 2) {
        if ((k % 2 === 0) || k === 5 || k === 7) for (let f = HF0 + 0.05; f < HF1 - 0.03; f += 0.0405) holes.push(rrect(f, 0, 0.032, 0.0072, 0.0026, 2));
        else for (let f = HF0 + 0.04; f < HF1 - 0.02; f += 0.027) holes.push(rrect(f, 0, 0.017, 0.0052, 0.0024, 2));
      }
      const g = side([[HF0 + 0.019, -fw / 2], [HF1 - 0.003, -fw / 2], [HF1 - 0.003, fw / 2], [HF0 + 0.019, fw / 2]], th, 0.0006, holes);
      ME.push(Geo.xf(g, [Math.cos(ang) * (HW / 2 - th / 2), HC + Math.sin(ang) * (HW / 2 - th / 2), 0], [0, 0, ang]));
    }
    rail(HF0 + 0.001, HF1 - 0.002);
    // barrel, gas block and tube, a three-pronged flash hider
    const BF = smg ? 0.268 : 0.462 + EXT, MZ = BF + 0.052;
    if (smg) ME.push(tg('brl', lathe([[0.0005, 0.09], [0.0125, 0.09], [0.0125, 0.128], [0.0105, 0.136], [0.0105, BF], [0.0005, BF]], 16)));
    else {
      ME.push(tg('brl', lathe([[0.0005, 0.09], [0.0125, 0.09], [0.0125, 0.128], [0.0096, 0.136], [0.0096, 0.30], [0.0112, 0.303], [0.0112, 0.343], [0.0091, 0.347], [0.0091, BF], [0.0005, BF]], 16)));
      ME.push(rb(0.019, 0.013, 0.036, 0.002, 0, 0.0125, 0.323)); ST.push(Geo.rod([0, 0.0165, -0.10], [0, 0.0165, -0.31], 0.0026, 6));
    }
    ME.push(tg('muz', lathe([[0.0005, BF - 0.004], [0.0108, BF - 0.004], [0.0108, BF + 0.001], [0.0098, BF + 0.003], [0.0098, BF + 0.007], [0.0108, BF + 0.009], [0.0108, BF + 0.018], [0.0005, BF + 0.018]], 16)));
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + Math.PI / 2; ME.push(tg('muz', sec(arcRing(0.0058, 0.0108, a - 0.72, a + 0.72, 5), BF + 0.017, MZ, 0.0009))); }
    // lower receiver, trigger guard, trigger, pins and controls
    const LW = 0.0385;
    ME.push(side([[0.086, -0.019], [0.0865, -0.045], [0.081, -0.089], [0.02, -0.084], [0.0145, -0.056], [-0.05, -0.056], [-0.06, -0.074], [-0.098, -0.068], [-0.108, -0.05], [-0.106, -0.019]], LW, 0.0022));
    ME.push(side([[0.0835, -0.08], [0.084, -0.091], [0.018, -0.0855], [0.0185, -0.076]], LW + 0.004, 0.0015));
    ME.push(lathe([[0.0005, -0.124], [0.0195, -0.124], [0.0195, -0.104], [0.0005, -0.104]], 16)); ST.push(lathe([[0.0005, -0.128], [0.0215, -0.128], [0.0215, -0.1245], [0.0005, -0.1245]], 16));
    const pin = (f, y, r, out) => ST.push(Geo.rod([L * (LW / 2 - 0.001), y, -f], [L * (LW / 2 + (out || 0.0012)), y, -f], r, 10));
    pin(0.07, -0.03, 0.0046); pin(-0.094, -0.031, 0.0046); pin(-0.03, -0.041, 0.0026); pin(-0.011, -0.045, 0.0026); pin(-0.066, -0.036, 0.0075, 0.0022);
    ST.push(rb(0.0042, 0.0056, 0.024, 0.0015, L * (LW / 2 + 0.0034), -0.036, -0.054), rb(0.0036, 0.022, 0.009, 0.0012, L * (LW / 2 + 0.002), -0.014, 0.008), rb(0.0044, 0.012, 0.013, 0.0015, L * (LW / 2 + 0.0026), -0.031, 0.008), rb(0.003, 0.004, 0.03, 0.001, L * (LW / 2 + 0.0012), -0.041, 0.042));
    ST.push(Geo.rod([LW / 2 - 0.001, -0.041, -0.04], [LW / 2 + 0.003, -0.041, -0.04], 0.005, 10));
    ME.push(side([[0.0165, -0.054], [0.0165, -0.064], [0.004, -0.0915], [-0.05, -0.0915], [-0.0555, -0.086], [-0.0555, -0.054]], 0.0125, 0.0009, [[[0.0128, -0.057], [0.0128, -0.0632], [0.002, -0.0878], [-0.0495, -0.0878], [-0.0518, -0.0855], [-0.0518, -0.057]]]));
    ST.push(side([[-0.0205, -0.055], [-0.012, -0.055], [-0.0142, -0.067], [-0.019, -0.079], [-0.0232, -0.0805], [-0.0215, -0.068]], 0.0068, 0.0014));
    // grip and stock (wood on the marksman's)
    PO.push(side([[-0.052, -0.055], [-0.058, -0.075], [-0.066, -0.092], [-0.096, -0.152], [-0.1, -0.158], [-0.138, -0.158], [-0.142, -0.152], [-0.118, -0.095], [-0.113, -0.075], [-0.118, -0.06], [-0.11, -0.055]], 0.031, 0.0075, null, 0, 3));
    PO.push(side([[-0.098, -0.1555], [-0.14, -0.1555], [-0.1405, -0.161], [-0.0985, -0.161]], 0.03, 0.002));
    ME.push(tg('tube', lathe([[0.0005, -0.305], [0.0148, -0.305], [0.0148, -0.106], [0.0005, -0.106]], 14)));
    PO.push(buttG(smg ? 'smg' : 'rifle', [[-0.135, 0.022], [-0.302, 0.022], [-0.308, 0.012], [-0.308, -0.1], [-0.294, -0.106], [-0.252, -0.054], [-0.19, -0.031], [-0.135, -0.027]], 0.041, 0.0045, [[[-0.207, -0.037], [-0.288, -0.088], [-0.288, -0.037]]], 0.0082, -0.152, [SCL, Y0, Z0]));
    PO.push(tg('pad', rb(0.043, 0.128, 0.012, 0.004, 0, -0.04, -0.312)), tg('pad', rb(0.012, 0.01, 0.04, 0.003, 0, -0.034, -0.165)));
    if (kind === 'burst') PO.push(Geo.xf(side([[0.2, -0.026], [0.25, -0.026], [0.236, -0.085], [0.222, -0.09], [0.206, -0.085]], 0.026, 0.006, null, 0, 2), null));
    // flip-up sights on the rail: a post between two ears in front, a plate with a hole behind. The line through them is weapons.js's ironY
    const SL = ((smg ? 0.075 : 0.088) - Y0) / SCL, ff = smg ? 0.2 : (0.37 + Z0) / SCL, fr = (-0.088 + Z0) / SCL;
    // (the sights that stand on the rail are a piece of their own: they fold away under an optic)
    const IR = [rb(0.003, SL - RY, 0.004, 0.0006, 0, (SL + RY) / 2, ff)];
    ME.push(rb(0.02, 0.006, 0.026, 0.0012, 0, RY + 0.003, ff));
    for (const sx of [-1, 1]) IR.push(rb(0.003, SL - RY + 0.006, 0.014, 0.001, sx * 0.008, (SL + RY) / 2 + 0.003, ff));
    ME.push(rb(0.022, 0.006, 0.026, 0.0012, 0, RY + 0.003, fr));
    IR.push(Geo.xf(ext(rrect(0, SL - 0.002, 0.019, (SL - RY) * 2 - 0.002, 0.003, 2), 0.004, 0.0006, [circle(0, SL, 0.0056, 16)]), [0, 0, -fr]));   // (a ring to look through, not a pinhole)
    // magazine: curved, a raised panel and ribs on its sides, a floor plate
    const MG = smg ? [side([[0.031, -0.03], [0.031, -0.2], [0.063, -0.2], [0.063, -0.03]], 0.019, 0.002), side([[0.029, -0.196], [0.029, -0.208], [0.065, -0.208], [0.065, -0.196]], 0.023, 0.002)]
      : [side([[0.021, -0.03], [0.024, -0.09], [0.031, -0.15], [0.043, -0.205], [0.046, -0.214], [0.107, -0.197], [0.106, -0.187], [0.093, -0.14], [0.082, -0.09], [0.076, -0.03]], 0.0225, 0.002),
        side([[0.028, -0.096], [0.036, -0.152], [0.047, -0.196], [0.098, -0.184], [0.088, -0.14], [0.078, -0.096]], 0.0242, 0.0012), side([[0.039, -0.203], [0.043, -0.2205], [0.111, -0.2015], [0.109, -0.185]], 0.027, 0.0022)];
    const fit = (list) => { const g = Geo.merge(list); g.scale(SCL, SCL, SCL); g.translate(0, Y0, Z0); return boxUV(g, 5); };
    const out = { metal: fit(ME), poly: grained(fit(PO), 5), steel: fit(ST), irons: fit(IR), muzzleY: Y0, muzzleZ: -MZ * SCL + Z0 };
    const mag = fit(MG); mag.computeBoundingBox(); const c = mag.boundingBox.getCenter(new THREE.Vector3()); mag.translate(-c.x, -c.y, -c.z); out.mag = mag; out.magAt = [c.x, c.y, c.z];
    let tris = 0; for (const k of ['metal', 'poly', 'steel', 'mag']) { out[k].computeBoundingSphere(); tris += out[k].attributes.position.count / 3; }
    X.stats.rifleTris = Math.round(tris);
    return (cache[kk] = out);
  };

  // ---- the pistol, in the game's own measure (forward is -z): a slide with its cuts and sights (its own piece: it runs back at each
  // shot), a frame from one side outline with the trigger guard cut through it, the barrel's end, the small controls, the magazine ----
  const pist = {};
  X.pistolParts = function (cut) {   // (cut: slide and frame cut back, for a short barrel)
    const pk = cut ? 's' : 'f', ct = cut ? 0.022 : 0; if (pist[pk]) return pist[pk];
    const FR = [], ST = [], SL = [], SS = [], SI = [], fit = (list) => boxUV(Geo.merge(list), 6);
    // slide, about its own middle (weapons.js sets it at 0, 0.035, -0.02)
    SL.push(sec([[-0.0152, -0.0175], [0.0152, -0.0175], [0.0152, 0.008], [0.0112, 0.0175], [-0.0112, 0.0175], [-0.0152, 0.008]], -0.095, 0.095 - ct, 0.0012));
    for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) SL.push(rb(0.0014, 0.021, 0.0032, 0.0005, sx * 0.0155, -0.002, -0.04 - i * 0.0072, [0.25, 0, 0]));
    SI.push(tg('fs', rb(0.004, 0.007, 0.006, 0.001, 0, 0.0205, 0.083)));   // (the sights: a piece of their own on the slide)
    for (const sx of [-1, 1]) SI.push(rb(0.005, 0.0075, 0.008, 0.001, sx * 0.0075, 0.0207, -0.083));
    SL.push(rb(0.02, 0.003, 0.01, 0.001, 0, 0.0185, -0.083));
    SS.push(rb(0.0008, 0.012, 0.03, 0.0002, 0.0152, 0.004, 0.02), rb(0.012, 0.0008, 0.03, 0.0002, 0.0062, 0.0173, 0.02));   // the barrel's hood, seen through the port
    // frame: one outline, the trigger guard cut through it
    const fr = [[0.1 - ct, 0.0175], [0.1 - ct, -0.004], [0.052, -0.006], [0.0535, -0.014], [0.051, -0.04], [0.046, -0.045], [0.002, -0.045], [-0.006, -0.038], [-0.014, -0.024], [-0.036, -0.105], [-0.038, -0.112], [-0.082, -0.108], [-0.085, -0.101], [-0.062, -0.02], [-0.066, -0.004], [-0.082, 0.004], [-0.08, 0.0175]];
    FR.push(side(fr, 0.0285, 0.0042, [[[0.046, -0.012], [0.0445, -0.037], [0.006, -0.0395], [-0.006, -0.014]]], 0, 2));
    for (const sx of [-1, 1]) FR.push(rb(0.0014, 0.06, 0.03, 0.0005, sx * 0.0146, -0.064, -0.049, [-0.26, 0, 0]));
    for (let i = 0; i < (cut ? 2 : 3); i++) FR.push(rb(0.021, 0.003, 0.0045, 0.0006, 0, -0.0052, 0.062 + i * 0.012));
    // the barrel's end and the guide rod under it, trigger, slide stop, magazine catch, hammer
    const brl = lathe([[0.0005, 0.1], [0.0064, 0.1], [0.0064, 0.1235], [0.005, 0.1255], [0.0005, 0.1255]], 14); brl.translate(0, 0.035, 0); ST.push(tg('brl', brl));
    const rod = lathe([[0.0005, 0.1], [0.0034, 0.1], [0.0034, 0.1165], [0.0005, 0.1165]], 10); rod.translate(0, 0.0235, ct); ST.push(rod);
    ST.push(side([[0.03, -0.012], [0.036, -0.012], [0.031, -0.026], [0.024, -0.034], [0.021, -0.033], [0.027, -0.024]], 0.006, 0.0012));
    ST.push(rb(0.002, 0.005, 0.024, 0.001, -0.0152, 0.008, 0.004), rb(0.002, 0.006, 0.008, 0.001, -0.0152, 0.006, 0.05));
    ST.push(Geo.rod([-0.013, -0.017, 0.013], [-0.0166, -0.017, 0.013], 0.0038, 10), rb(0.006, 0.012, 0.007, 0.002, 0, 0.011, -0.085, [-0.4, 0, 0]));
    // magazine, about its own middle (weapons.js sets and leans it)
    const MG = [X.makeRbox(0.022, 0.076, 0.032, 0.003, 1), Geo.xf(X.makeRbox(0.03, 0.007, 0.043, 0.002, 1), [0, -0.0405, 0.002])];
    return (pist[pk] = { frame: fit(FR), steel: fit(ST), slide: fit(SL), slideSteel: fit(SS), slideIrons: fit(SI), mag: fit(MG) });
  };

  // ---- the shotgun, in the game's own measure: a receiver from one outline with the guard cut through it, a turned barrel with a
  // ventilated rib and a bead, the magazine tube under it, a ribbed fore-end that slides (its own piece), a stock cut in one piece ----
  const sgc = {};
  X.shotgunParts = function (auto) {
    const key = auto ? 'a' : 'p'; if (sgc[key]) return sgc[key];
    const ME = [], ST = [], WO = [], BR = [], fit = (list) => boxUV(Geo.merge(list), 5);
    ME.push(side([[0.12, 0.052], [0.12, -0.012], [0.03, -0.016], [0.032, -0.024], [0.03, -0.05], [0.024, -0.056], [-0.03, -0.056], [-0.04, -0.048], [-0.05, -0.022], [-0.12, -0.022], [-0.12, 0.03], [-0.1, 0.046], [-0.06, 0.054]], 0.044, 0.004,
      [[[0.022, -0.022], [0.021, -0.047], [-0.026, -0.048], [-0.034, -0.026]]], 0, 2));
    ST.push(side([[0.0, -0.022], [0.006, -0.022], [0.002, -0.034], [-0.004, -0.042], [-0.007, -0.041], [-0.002, -0.032]], 0.006, 0.0012), rb(0.0008, 0.02, 0.06, 0.0002, 0.0222, 0.03, 0.03));
    const brl = lathe([[0.0005, 0.1], [0.0148, 0.1], [0.0148, 0.6], [0.0156, 0.605], [0.0156, 0.626], [0.0005, 0.626]], 16); brl.translate(0, 0.04, 0); ME.push(tg('brl', brl));
    ME.push(tg('brl', rb(0.007, 0.003, 0.5, 0.0008, 0, 0.0582, 0.36)));
    for (let i = 0; i < 8; i++) ME.push(tg('brl', rb(0.004, 0.005, 0.007, 0.0008, 0, 0.0558, 0.14 + i * 0.062)));
    const tube = lathe([[0.0005, 0.1], [0.0118, 0.1], [0.0118, 0.565], [0.0136, 0.567], [0.0136, 0.585], [0.011, 0.588], [0.0005, 0.588]], 14); tube.translate(0, 0.006, 0); ST.push(tg('mt', tube));
    ME.push(tg('brl', rb(0.012, 0.05, 0.012, 0.003, 0, 0.024, 0.5)));
    // the stock, wrist to butt, in one piece
    WO.push(buttG(auto ? 'autoshotgun' : 'shotgun', [[-0.072, -0.022], [-0.098, -0.108], [-0.132, -0.112], [-0.128, -0.06], [-0.16, -0.045], [-0.3, -0.05], [-0.41, -0.07], [-0.412, 0.03], [-0.27, 0.036], [-0.17, 0.03], [-0.12, 0.03], [-0.12, -0.022]], 0.04, 0.008, null, 0.015, -0.27));
    ME.push(tg('pad', rb(0.042, 0.11, 0.01, 0.004, 0, -0.022, -0.418)));
    // a bead on a ramp at the muzzle, high enough to stand clear of the rib; behind, on the receiver, a notch - on the one that loads itself
    // a ring to look through (aim: the line along them, weapons.js)
    ME.push(tg('fs', side([[0.548, 0.058], [0.59, 0.07], [0.612, 0.07], [0.612, 0.05], [0.548, 0.05]], 0.0075, 0.0012)), rb(0.026, 0.01, 0.024, 0.003, 0, 0.055, 0.0));
    BR.push(tg('fs', Geo.xf(new THREE.SphereGeometry(0.0036, 12, 9), [0, 0.0764, -0.6])), tg('fs', rb(0.0024, 0.008, 0.005, 0.0005, 0, 0.0722, 0.6)));
    const IR = auto ? [(() => { const g = new THREE.TorusGeometry(0.0088, 0.0017, 7, 26); g.translate(0, 0.0785, 0); return g; })(), rb(0.02, 0.0125, 0.007, 0.0016, 0, 0.0637, 0)] : [Geo.xf(ext([[-0.013, 0.058], [0.013, 0.058], [0.013, 0.08], [0.0044, 0.08], [0.0044, 0.072], [-0.0044, 0.072], [-0.0044, 0.08], [-0.013, 0.08]], 0.005, 0.0005), [0, 0, 0])];
    const out = { metal: fit(ME), steel: fit(ST), wood: grained(fit(WO), 5), brass: fit(BR), irons: fit(IR), aim: 0.08 };
    if (!auto) {
      // the fore-end, about its own middle (weapons.js sets it at 0, 0, -0.28): a sleeve round the tube with gripping ribs
      const hole = () => circle(0, 0.006, 0.0125, 14), PU = [sec(rrect(0, 0.001, 0.05, 0.046, 0.012, 3), -0.07, 0.07, 0.003, [hole()])];
      for (let i = 0; i < 7; i++) PU.push(sec(rrect(0, 0.0005, 0.0535, 0.0485, 0.013, 3),-0.05 + i * 0.016, -0.05 + i * 0.016 + 0.006, 0.0015, [hole()]));
      out.pump = fit(PU);
    }
    return (sgc[key] = out);
  };

  // ---- the side by side: two barrels with their ribs over a slim fore-end, hung on a pin low at the front of the action and broken
  // open about it (brk: they and what rides on them, set down about that pin); the action from one outline with the guard cut through
  // it, its fences round behind the breeches, side plates, a lever on top, two triggers; a stock in one piece. head: the brass of a
  // shell in the chamber on the left (x < 0) / the right ----
  X.SXS_PIN = [-0.003, -0.106];
  let sxs = null;
  X.doubleParts = function () {
    if (sxs) return sxs;
    const BX = 0.0142, BY = 0.04, ME = [], ST = [], WO = [], BM = [], BS = [], BW = [], fit = (list) => boxUV(Geo.merge(list), 5), pin = X.SXS_PIN, hung = (g) => { g.translate(0, -pin[0], -pin[1]); return g; };
    // the action: high behind the breeches, the flats under them forward to the pin
    ME.push(side([[0.052, 0.054], [0.052, 0.019], [0.112, 0.017], [0.119, 0.008], [0.119, -0.01], [0.11, -0.019], [0.036, -0.022], [0.037, -0.046], [0.029, -0.055], [-0.03, -0.055], [-0.04, -0.047], [-0.05, -0.022], [-0.12, -0.022], [-0.12, 0.03], [-0.095, 0.038], [-0.045, 0.05], [0.0, 0.0555], [0.04, 0.0565]], 0.044, 0.004,
      [[[0.028, -0.022], [0.028, -0.043], [0.023, -0.0475], [-0.026, -0.0475], [-0.034, -0.026]]], 0, 2));
    for (const sx of [-1, 1]) {
      ME.push(Geo.xf(new THREE.SphereGeometry(0.0172, 14, 10), [sx * BX, BY - 0.001, -0.042]));   // (the fences)
      ST.push(side([[0.045, 0.026], [0.045, -0.012], [-0.07, -0.014], [-0.098, 0.0], [-0.098, 0.018], [-0.05, 0.03], [0.02, 0.032]], 0.0014, 0.0005, null, sx * 0.0223));
      ST.push(Geo.rod([sx * 0.021, pin[0], pin[1]], [sx * 0.0238, pin[0], pin[1]], 0.0052, 12), Geo.rod([sx * 0.022, 0.008, 0.07], [sx * 0.0236, 0.008, 0.07], 0.003, 8), Geo.rod([sx * 0.022, 0.012, -0.03], [sx * 0.0236, 0.012, -0.03], 0.003, 8));
    }
    // the lever that opens it, its thumb piece turned a little to the right; the tang down the wrist
    ST.push(rb(0.0075, 0.0045, 0.05, 0.0015, 0.0008, 0.0585, -0.018, [0, -0.05, 0]), rb(0.013, 0.006, 0.014, 0.002, 0.002, 0.0588, -0.044, [0, -0.1, 0.12]), rb(0.012, 0.004, 0.075, 0.0012, 0, 0.0365, -0.115, [0.13, 0, 0]));
    for (const f of [0, -0.02]) ST.push(side([[f, -0.021], [f + 0.006, -0.021], [f + 0.0025, -0.033], [f - 0.003, -0.0405], [f - 0.006, -0.0395], [f - 0.0015, -0.031]], 0.0055, 0.0012, null, f ? -0.004 : 0.004));
    WO.push(buttG('sxs', [[-0.072, -0.022], [-0.098, -0.108], [-0.132, -0.112], [-0.128, -0.06], [-0.16, -0.045], [-0.3, -0.052], [-0.41, -0.074], [-0.412, 0.026], [-0.27, 0.034], [-0.17, 0.031], [-0.12, 0.031], [-0.12, -0.022]], 0.04, 0.008, null, 0.015, -0.27));
    ME.push(tg('pad', rb(0.042, 0.106, 0.008, 0.003, 0, -0.024, -0.416)));
    // the barrels: thick at the breech, drawn in to the muzzle, open at both ends
    for (const sx of [-1, 1]) {
      const b = lathe([[0.0004, 0.13], [0.0103, 0.13], [0.0103, 0.056], [0.0155, 0.056], [0.0155, 0.13], [0.0138, 0.21]], 20), b2 = lathe([[0.0138, 0.21], [0.0124, 0.6], [0.0129, 0.603], [0.0129, 0.622], [0.0095, 0.622], [0.0092, 0.52], [0.0004, 0.52]], 20); b.translate(sx * BX, BY, 0); b2.translate(sx * BX, BY, 0); BM.push(b, tg('brl', b2));
    }
    BM.push(tg('brl', rb(0.0085, 0.0045, 0.555, 0.001, 0, BY + 0.0142, 0.34)), tg('brl', rb(0.0095, 0.006, 0.22, 0.0015, 0, BY - 0.0105, 0.5)), rb(0.03, 0.02, 0.05, 0.002, 0, BY - 0.012, 0.083), rb(0.012, 0.022, 0.034, 0.002, 0, 0.016, 0.085));
    for (let i = 0; i < 26; i++) BM.push(tg('brl', rb(0.0075, 0.0008, 0.0022, 0.0002, 0, BY + 0.0166, 0.09 + i * 0.02)));   // (the rib's top cut across, against the glare)
    // the fore-end: under the barrels and up their sides, narrowing to its tip; its iron at the joint, the catch let into its underside
    BW.push(side([[0.127, 0.036], [0.127, -0.006], [0.16, -0.0135], [0.3, -0.0135], [0.345, -0.005], [0.37, 0.014], [0.372, 0.03], [0.3, 0.037]], 0.05, 0.011, null, 0, 3));
    BS.push(rb(0.046, 0.036, 0.009, 0.003, 0, 0.012, 0.1235), rb(0.012, 0.003, 0.05, 0.001, 0, -0.0135, 0.215));
    // the bead on a little ramp, a leaf with a wide V standing on the rib by the breech
    BM.push(tg('fs', side([[0.565, 0.055], [0.6, 0.0645], [0.62, 0.0645], [0.62, 0.052], [0.565, 0.052]], 0.007, 0.001)), rb(0.018, 0.006, 0.014, 0.0015, 0, 0.0575, 0.105));
    const bead = Geo.merge(tgs('fs', [Geo.xf(new THREE.SphereGeometry(0.0034, 12, 9), [0, 0.0704, -0.612]), rb(0.0022, 0.006, 0.005, 0.0005, 0, 0.0665, 0.612)]));
    const leaf = Geo.xf(ext([[-0.0125, 0.059], [0.0125, 0.059], [0.0125, 0.0738], [0.0085, 0.0738], [0.0004, 0.0665], [-0.0004, 0.0665], [-0.0085, 0.0738], [-0.0125, 0.0738]], 0.003, 0.0004), [0, 0, -0.105]);
    const head = lathe([[0.0004, 0.0545], [0.0022, 0.0545], [0.0024, 0.0551], [0.0116, 0.0551], [0.0116, 0.0572], [0.0101, 0.0576], [0.0101, 0.075], [0.0004, 0.075]], 16);
    return (sxs = { metal: fit(ME), steel: fit(ST), wood: grained(fit(WO), 5), brkMetal: hung(fit(BM)), brkSteel: hung(fit(BS)), brkWood: hung(grained(fit(BW), 5)), brass: hung(boxUV(bead, 5)), irons: hung(boxUV(leaf, 5)), aim: 0.0738, heads: [-1, 1].map((sx) => { const h = head.clone(); h.translate(sx * BX, BY, 0); return hung(h); }) });
  };

  // ---- the bolt-action rifle: a stock cut in one piece from fore-end to butt, a round action let into it, a tapered barrel with a
  // ringed brake, a rail of teeth, the bolt's handle with its knob (its own piece: it is worked at each shot), a box magazine ----
  let snip = null;
  X.sniperParts = function () {
    if (snip) return snip;
    const ME = [], ST = [], WO = [], fit = (list) => boxUV(Geo.merge(list), 5);
    WO.push(buttG('sniper', [[0.36, 0.012], [0.36, -0.02], [0.34, -0.034], [0.06, -0.04], [-0.04, -0.04], [-0.075, -0.035], [-0.1, -0.11], [-0.135, -0.115], [-0.14, -0.065], [-0.18, -0.05], [-0.3, -0.058], [-0.45, -0.075], [-0.452, 0.03], [-0.3, 0.04], [-0.2, 0.036], [-0.17, 0.018], [-0.15, 0.012]], 0.046, 0.01, null, 0.018, -0.3));
    const act = lathe([[0.0005, -0.15], [0.02, -0.15], [0.022, -0.145], [0.022, 0.15], [0.019, 0.155], [0.0005, 0.155]], 18); act.translate(0, 0.025, 0); ME.push(act);
    ME.push(rb(0.018, 0.012, 0.24, 0.002, 0, 0.05, 0.04), rb(0.024, 0.006, 0.25, 0.001, 0, 0.059, 0.04));
    for (let i = 0; i < 12; i++) ME.push(rb(0.024, 0.004, 0.012, 0.0008, 0, 0.064, -0.075 + i * 0.021));
    const brl = lathe([[0.0005, 0.15], [0.017, 0.15], [0.017, 0.2], [0.0135, 0.27], [0.011, 0.74], [0.0005, 0.74]], 16); brl.translate(0, 0.025, 0); ME.push(tg('brl', brl));
    const brk = lathe([[0.0005, 0.735], [0.018, 0.735], [0.0195, 0.741], [0.0195, 0.752], [0.016, 0.753], [0.016, 0.762], [0.0195, 0.763], [0.0195, 0.774], [0.016, 0.775], [0.016, 0.784], [0.0195, 0.785], [0.0195, 0.798], [0.017, 0.806], [0.0005, 0.806]], 16); brk.translate(0, 0.025, 0); ME.push(tg('muz', brk));
    ME.push(tg('pad', rb(0.048, 0.106, 0.012, 0.004, 0, -0.022, -0.456)));
    ST.push(side([[-0.016, -0.036], [-0.02, -0.06], [-0.03, -0.068], [-0.066, -0.068], [-0.08, -0.036]], 0.012, 0.002, [[[-0.024, -0.042], [-0.027, -0.058], [-0.033, -0.062], [-0.064, -0.062], [-0.072, -0.042]]]));
    ST.push(side([[-0.04, -0.04], [-0.046, -0.04], [-0.05, -0.052], [-0.046, -0.06], [-0.043, -0.059], [-0.045, -0.05]], 0.006, 0.0012));
    // the bolt, about where weapons.js sets it (0.035, 0.04, 0.08): the handle bent down to its knob, the shroud at the action's end, its
    // body ahead of that (in the action, until it is drawn back)
    const shr = lathe([[0.0005, -0.105], [0.012, -0.105], [0.0135, -0.1], [0.0135, -0.07], [0.0005, -0.07]], 12); shr.translate(-0.035, -0.015, 0);
    const rodB = lathe([[0.0005, -0.075], [0.0096, -0.075], [0.0096, 0.055], [0.0005, 0.055]], 12); rodB.translate(-0.035, -0.015, 0);
    const BO = [Geo.rod([-0.03, -0.012, 0], [0.014, -0.02, 0], 0.0048, 10), Geo.xf(new THREE.SphereGeometry(0.0095, 12, 9), [0.02, -0.022, 0]), shr, rodB];
    // the sights: a post under a hoop near the muzzle, a notch cut in a leaf at the back of the rail
    ME.push(tg('fs', rb(0.024, 0.008, 0.03, 0.002, 0, 0.0445, 0.7)));
    const hoop = new THREE.TorusGeometry(0.0145, 0.0014, 7, 28); hoop.translate(0, 0.088, -0.7);
    const IR = [tg('fs', hoop), tg('fs', rb(0.0034, 0.018, 0.005, 0.0007, 0, 0.079, 0.7)), tg('fs', rb(0.006, 0.028, 0.008, 0.001, 0, 0.06, 0.7)), rb(0.03, 0.007, 0.02, 0.0015, 0, 0.0685, -0.06),
      Geo.xf(ext([[-0.014, 0.07], [0.014, 0.07], [0.014, 0.0884], [0.0042, 0.0884], [0.0042, 0.0795], [-0.0042, 0.0795], [-0.0042, 0.0884], [-0.014, 0.0884]], 0.006, 0.0005), [0, 0, 0.06])];
    return (snip = { irons: fit(IR), aim: 0.088, metal: fit(ME), steel: fit(ST), wood: grained(fit(WO), 5), bolt: fit(BO), mag: boxUV(X.makeRbox(0.03, 0.06, 0.07, 0.004, 1), 5) });
  };

  // ---- the revolver: a frame from one outline with the cylinder's window and the guard cut through it, a fluted cylinder (its own
  // piece: it turns), a barrel with its rib, ramp and lug, a hammer, a grip of wood cut round ----
  let revo = null;
  X.revolverParts = function () {
    if (revo) return revo;
    const ME = [], ST = [], WO = [], BR = [], IR = [], fit = (list) => boxUV(Geo.merge(list), 6);
    ME.push(side([[0.035, 0.066], [0.035, -0.008], [0.024, -0.01], [0.025, -0.034], [0.018, -0.042], [-0.022, -0.042], [-0.03, -0.032], [-0.036, -0.012], [-0.078, -0.008], [-0.082, 0.02], [-0.072, 0.05], [-0.056, 0.066]], 0.026, 0.004,
      [[[0.027, 0.059], [0.027, -0.001], [-0.027, -0.001], [-0.027, 0.059]], [[0.019, -0.012], [0.019, -0.032], [0.014, -0.037], [-0.02, -0.037], [-0.027, -0.03], [-0.03, -0.012]]], 0, 2));
    const brl = lathe([[0.0005, 0.03], [0.0135, 0.03], [0.0135, 0.226], [0.0115, 0.232], [0.0005, 0.232]], 16); brl.translate(0, 0.04, 0); ME.push(tg('brl', brl));
    ME.push(tg('brl', rb(0.02, 0.02, 0.16, 0.007, 0, 0.022, 0.112)), tg('brl', rb(0.011, 0.014, 0.196, 0.002, 0, 0.057, 0.132)));
    IR.push(tg('fs', side([[0.196, 0.063], [0.228, 0.063], [0.226, 0.0695], [0.212, 0.0715]], 0.005, 0.001)));   // (the sights: a piece of their own)
    for (const sx of [-1, 1]) IR.push(rb(0.004, 0.006, 0.01, 0.001, sx * 0.006, 0.069, -0.05));
    // (the hammer at rest: its spur runs back low over the grip's top, under the rear sight's notch, so the eye sees the front post
    // through the notch over it - it once stood up past the line of sight and hid the post while aiming)
    ST.push(side([[-0.058, 0.046], [-0.061, 0.06], [-0.067, 0.0635], [-0.078, 0.064], [-0.088, 0.0615], [-0.09, 0.058], [-0.084, 0.0565], [-0.075, 0.055], [-0.072, 0.044]], 0.008, 0.0015));
    ST.push(side([[-0.002, -0.012], [0.004, -0.012], [0.0, -0.024], [-0.006, -0.032], [-0.009, -0.031], [-0.004, -0.022]], 0.006, 0.0012));
    ST.push(rb(0.004, 0.012, 0.014, 0.002, -0.0135, 0.022, -0.045));
    WO.push(side([[-0.036, -0.012], [-0.05, -0.05], [-0.062, -0.1], [-0.066, -0.112], [-0.11, -0.108], [-0.112, -0.09], [-0.098, -0.04], [-0.088, 0.0], [-0.082, 0.018], [-0.06, 0.004]], 0.032, 0.011, null, 0, 3));
    for (const sx of [-1, 1]) BR.push(Geo.xf(new THREE.CylinderGeometry(0.006, 0.006, 0.002, 12), [sx * 0.0162, -0.03, 0.07], [0, 0, Math.PI / 2]));
    // the cylinder, about its own axis the way weapons.js turns it (the axis is its y; the mesh is laid over): six flutes, six rims at the back
    const prof = []; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, c = Math.cos(a * 6) * 0.5 + 0.5, r = 0.029 - 0.004 * c * c * c; prof.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const dr = sec(prof, -0.025, 0.025, 0.002); dr.rotateX(-Math.PI / 2);
    const rims = []; for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; rims.push(Geo.xf(new THREE.CylinderGeometry(0.0058, 0.0058, 0.0016, 10), [Math.cos(a) * 0.018, 0.0256, Math.sin(a) * 0.018])); }
    // (the grip's grain runs down the grip, not along the gun)
    const wo = fit(WO), wuv = wo.attributes.uv; for (let i = 0; i < wuv.count; i++) wuv.setXY(i, wuv.getY(i), wuv.getX(i));
    return (revo = { metal: fit(ME), steel: fit(ST), wood: wo, brass: fit(BR), irons: fit(IR), drum: boxUV(dr, 6), drumBrass: fit(rims) });
  };

  // ---- the light machine gun: a receiver from one outline under its feed cover, a rail raised on two posts, a slotted guard with its
  // heat shield, a heavy barrel with gas block and flash hider, a bipod, a stock with a window cut through it, the box and its belt ----
  let lmgc = null;
  X.lmgParts = function () {
    if (lmgc) return lmgc;
    const ME = [], ST = [], PO = [], fit = (list) => boxUV(Geo.merge(list), 5);
    ME.push(side([[0.18, 0.062], [0.18, -0.02], [0.05, -0.028], [-0.06, -0.028], [-0.18, -0.022], [-0.18, 0.05], [-0.15, 0.066], [0.1, 0.068]], 0.064, 0.005, null, 0, 2));
    // the feed cover: a pressed lid with a rib down either side, its hinge in front and its catch behind, and the rail right on top of it
    ME.push(rb(0.058, 0.014, 0.25, 0.004, 0, 0.071, 0.045), rb(0.04, 0.007, 0.21, 0.0025, 0, 0.0795, 0.075));
    for (const sx of [-1, 1]) { ME.push(rb(0.004, 0.004, 0.19, 0.0012, sx * 0.0245, 0.0795, 0.05)); ST.push(rb(0.007, 0.01, 0.018, 0.0015, sx * 0.031, 0.069, -0.068)); }
    ST.push(Geo.rod([-0.031, 0.069, -0.172], [0.031, 0.069, -0.172], 0.0042, 10));
    ME.push(rb(0.024, 0.006, 0.15, 0.001, 0, 0.0855, 0.1));
    for (let i = 0; i < 7; i++) ME.push(rb(0.024, 0.0035, 0.011, 0.0008, 0, 0.0902, 0.04 + i * 0.02));
    PO.push(sec(rrect(0, 0.02, 0.06, 0.07, 0.012, 3), 0.17, 0.47, 0.004));
    ME.push(rb(0.04, 0.008, 0.26, 0.003, 0, 0.058, 0.32));
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) ME.push(rb(0.002, 0.012, 0.024, 0.0008, sx * 0.0302, 0.03, 0.21 + i * 0.042));
    const brl = lathe([[0.0005, 0.45], [0.0145, 0.45], [0.0145, 0.6], [0.013, 0.61], [0.013, 0.745], [0.0005, 0.745]], 16); brl.translate(0, 0.025, 0); ME.push(tg('brl', brl));
    const fh = lathe([[0.0005, 0.74], [0.018, 0.74], [0.022, 0.756], [0.022, 0.8], [0.018, 0.812], [0.0005, 0.812]], 16); fh.translate(0, 0.025, 0); ME.push(tg('muz', fh));
    ME.push(rb(0.022, 0.034, 0.03, 0.004, 0, 0.018, 0.5));
    const gas = lathe([[0.0005, 0.45], [0.008, 0.45], [0.008, 0.505], [0.0005, 0.505]], 10); gas.translate(0, 0.002, 0); ST.push(gas);
    PO.push(side([[-0.085, -0.022], [-0.105, -0.118], [-0.142, -0.122], [-0.15, -0.06], [-0.135, -0.022]], 0.036, 0.009, null, 0, 2));
    PO.push(buttG('lmg', [[-0.18, 0.05], [-0.18, -0.022], [-0.3, -0.04], [-0.44, -0.05], [-0.45, -0.045], [-0.45, 0.045], [-0.3, 0.05]], 0.05, 0.005, [[[-0.23, 0.026], [-0.23, -0.008], [-0.4, -0.026], [-0.4, 0.026]]], 0.012, -0.3));
    for (const sx of [-1, 1]) { ST.push(Geo.rod([sx * 0.018, -0.012, -0.5], [sx * 0.042, -0.125, -0.585], 0.005, 8)); ST.push(rb(0.014, 0.006, 0.02, 0.002, sx * 0.043, -0.128, 0.588)); }
    ST.push(side([[-0.03, -0.022], [-0.035, -0.05], [-0.045, -0.058], [-0.08, -0.058], [-0.09, -0.022]], 0.01, 0.002, [[[-0.038, -0.032], [-0.041, -0.048], [-0.047, -0.052], [-0.078, -0.052], [-0.083, -0.032]]]));
    ST.push(side([[-0.055, -0.03], [-0.061, -0.03], [-0.064, -0.042], [-0.06, -0.05], [-0.057, -0.049], [-0.059, -0.04]], 0.006, 0.0012));
    // the box, about its own middle (weapons.js sets it), and the belt up from it to the feed: it comes away with the box
    const MG = [X.makeRbox(0.09, 0.1, 0.1, 0.008, 1), Geo.xf(X.makeRbox(0.094, 0.012, 0.104, 0.004, 1), [0, 0.046, 0])];
    const BL = []; for (let i = 0; i < 6; i++) BL.push(Geo.rod([0.012, 0.056 + i * 0.011, -0.016], [0.012, 0.056 + i * 0.011, 0.016], 0.0048, 8));
    // flip-up sights on the ends of the rail: a post between two ears in front, a plate with a ring to look through behind. They are a
    // piece of their own (weapons.js lines the gun up on them and folds them away under an optic); their feet stay with the rail
    const RY = 0.092, SL = 0.107, ff = 0.162, fr = 0.038, IR = [rb(0.003, SL - RY, 0.004, 0.0006, 0, (SL + RY) / 2, ff)];
    ME.push(rb(0.02, 0.006, 0.026, 0.0012, 0, RY + 0.003, ff), rb(0.022, 0.006, 0.026, 0.0012, 0, RY + 0.003, fr));
    for (const sx of [-1, 1]) IR.push(rb(0.003, SL - RY + 0.006, 0.014, 0.001, sx * 0.008, (SL + RY) / 2 + 0.003, ff));
    IR.push(Geo.xf(ext(rrect(0, SL - 0.002, 0.019, (SL - RY) * 2 - 0.002, 0.003, 2), 0.004, 0.0006, [circle(0, SL, 0.0056, 16)]), [0, 0, -fr]));
    return (lmgc = { metal: fit(ME), steel: fit(ST), poly: fit(PO), mag: fit(MG), belt: fit(BL), irons: fit(IR) });
  };

  // ---- hand weapons (melee.js). Each is a list of parts { g: a geometry about its own middle, at: where that middle goes, m: which of the
  // weapon's materials, glow } and the height of its point. The grip is the origin, the blade runs up +y, x is its thickness, a single
  // edge looks to -z. A blade is lofted through sections that have a ridge and thin to an edge (flat faces: the ridge catches the light);
  // grips and pommels are turned, then pressed oval; guards and heads are outlines pushed out to a thickness ----
  // secs: { c: [y, z], n: [ny, nz] (unit, from back to edge), a (c to the back), b (c to the edge), T (thickness at the ridge),
  //   tb (thickness of the back; 0: an edge there too), rk (where the ridge lies between back 0 and edge 1) }; tip: [y, z] or none
  function loft(secs, tip) {
    const ring = (s) => {
      const cy = s.c[0], cz = s.c[1], ny = s.n[0], nz = s.n[1], zb = -s.a, ze = s.b, zr = zb + (ze - zb) * (s.rk === undefined ? (s.tb ? 0.3 : 0.5) : s.rk);
      const at = (d, x) => [x, cy + ny * d, cz + nz * d];
      return s.tb ? [at(zb, s.tb / 2), at(zr, s.T / 2), at(ze, 0), at(zr, -s.T / 2), at(zb, -s.tb / 2)] : [at(zb, 0), at(zr, s.T / 2), at(ze, 0), at(zr, -s.T / 2)];
    };
    const R = secs.map(ring), n = R[0].length, pos = [];
    const tri = (a, b, c) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
    for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; tri(R[i][k], R[i][k2], R[i + 1][k2]); tri(R[i][k], R[i + 1][k2], R[i + 1][k]); }
    const L = R[R.length - 1], F = R[0];
    if (tip) { const t = [0, tip[0], tip[1]]; for (let k = 0; k < n; k++) tri(L[k], L[(k + 1) % n], t); } else for (let k = 1; k + 1 < n; k++) tri(L[0], L[k], L[k + 1]);
    for (let k = 1; k + 1 < n; k++) tri(F[0], F[k + 1], F[k]);
    // (which way the faces wind depends on which way the sections run: look at one face and turn them all over if it looks inward)
    const a = R[0][1], b = R[1] ? R[1][1] : L[1], c = R[0][2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;   // (the first side face lies on the +x side and must look to +x: as wound above it does when this is negative)
    if (nx > 0) for (let i = 0; i < pos.length; i += 9) { for (let j = 0; j < 3; j++) { const t = pos[i + 3 + j]; pos[i + 3 + j] = pos[i + 6 + j]; pos[i + 6 + j] = t; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }
  // a blade whose back-to-edge line stays along z. rows: [y, to the back, to the edge, T, tb, z of the line, rk]
  const straight = (rows, tip) => loft(rows.map((r) => ({ c: [r[0], r[5] || 0], n: [0, -1], a: r[1], b: r[2], T: r[3], tb: r[4] || 0, rk: r[6] })), tip);
  const hl = (pts, sx, sz, seg) => { const g = Geo.lathe(pts, seg || 16); g.scale(sx === undefined ? 1 : sx, 1, sz === undefined ? 1 : sz); g.computeVertexNormals(); return g; };
  const wrapPts = (y0, y1, r, n) => { const p = [[0.0005, y0]]; for (let i = 0; i <= n * 2; i++) p.push([r * (i % 2 ? 1 : 0.925), y0 + (y1 - y0) * i / (n * 2)]); p.push([0.0005, y1]); return p; };
  const gemG = (rx, ry, rz, at) => { const g = new THREE.OctahedronGeometry(1, 0).toNonIndexed(); g.scale(rx, ry, rz); g.computeVertexNormals(); g.translate(at[0], at[1], at[2]); return g; };
  const ringY = (y, R, r) => { const g = new THREE.TorusGeometry(R, r, 8, 20); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return g; };
  const ball = (r, at, s) => { const g = new THREE.SphereGeometry(r, 12, 9); if (s) g.scale(s[0], s[1], s[2]); g.translate(at[0], at[1], at[2]); return g; };
  const spike = (r, h, at, rot, seg) => { const g = new THREE.ConeGeometry(r, h, seg || 4).toNonIndexed(); g.computeVertexNormals(); return Geo.xf(g, at, rot); };
  const prism = (r, len, at, rot, seg) => { const g = new THREE.CylinderGeometry(r, r, len, seg || 8, 1).toNonIndexed(); g.computeVertexNormals(); return Geo.xf(g, at, rot); };
  const rbx = (w, h, d, r, x, y, z, rot) => Geo.xf(X.makeRbox(w, h, d, r, 1), [x, y, z], rot);
  const mpart = (m, list, glow) => { const g = boxUV(Geo.merge(Array.isArray(list) ? list : [list]), 7); if (m === 'wood') { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); } g.computeBoundingBox();   // (a haft's grain runs along the haft)
    const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); return { g, at: [c.x, c.y, c.z], m, glow: !!glow }; };
  const HX = Math.PI / 2, MP = {};

  // the knife: a moulded grip with swells for the fingers, a guard with a stop, a clip-point blade
  MP.knife = () => ({ tipY: 0.302, parts: [
    mpart('dark', hl([[0.0005, -0.058], [0.013, -0.058], [0.0165, -0.05], [0.0152, -0.036], [0.0168, -0.022], [0.0152, -0.008], [0.0168, 0.006], [0.0152, 0.02], [0.0168, 0.034], [0.015, 0.052], [0.0005, 0.052]], 0.82, 1.18)),
    mpart('steel', [rbx(0.02, 0.012, 0.03, 0.004, 0, -0.064, 0), side([[0.036, 0.053], [0.039, 0.061], [0.031, 0.068], [-0.024, 0.068], [-0.028, 0.061], [-0.024, 0.053]], 0.024, 0.003)]),
    mpart('blade', straight([[0.068, 0.015, 0.019, 0.0066, 0.0046], [0.2, 0.015, 0.019, 0.0064, 0.0044], [0.25, 0.0128, 0.016, 0.0056, 0.0038], [0.285, 0.0065, 0.0085, 0.004, 0.0024]], [0.302, 0.003])),
  ] });
  // the fighting knife: a grip wound with hide, a turned pommel, a straight guard, a dagger's two edges
  MP.sknife = () => ({ tipY: 0.30, parts: [
    mpart('wrap', hl(wrapPts(-0.06, 0.058, 0.0165, 9), 0.86, 1.12)),
    mpart('steel', [hl([[0.0005, -0.088], [0.011, -0.085], [0.0145, -0.075], [0.011, -0.064], [0.0005, -0.062]]), side([[0.042, 0.06], [0.044, 0.066], [0.04, 0.072], [-0.04, 0.072], [-0.044, 0.066], [-0.042, 0.06], [-0.012, 0.058], [0.012, 0.058]], 0.022, 0.004)]),
    mpart('blade', straight([[0.072, 0.018, 0.018, 0.0072], [0.2, 0.018, 0.018, 0.007], [0.262, 0.0105, 0.0105, 0.0052]], [0.30, 0])),
  ] });
  const slimHilt = () => hl([[0.0005, -0.055], [0.013, -0.055], [0.0155, -0.03], [0.014, 0], [0.0155, 0.03], [0.013, 0.055], [0.0005, 0.055]], 0.85, 1.12);
  // (an element is told by what the weapon is made of and what has happened to it, not by light: frost on blued steel, steel discoloured
  // by heat and sooted, a stained fuller and green bronze, polished steel inlaid with gold, copper wire and driven studs. A weapon of
  // higher rank is told from its plain kin by finer work - pierced iron, inlay, mounts of old gold - not by size or glow)
  // the edge of a blade (front: its edge at +b; back: at -a for a two-edged one) as a band wf(y) wide, laid a hair proud of its faces:
  // the bright bevel where it is sharpened, or the hardened edge of a sword of the east
  const edgeBand = (rows, wf, back) => loft(rows.map((r) => { const a = r[1], b = r[2], T = r[3], tb = r[4] || 0, rk = r[6] === undefined ? (tb ? 0.3 : 0.5) : r[6], zr = -a + (a + b) * rk, w = Math.min(typeof wf === 'function' ? wf(r[0]) : wf, (back ? a + zr : b - zr) * 0.9), h = T / 2 * w / Math.max(0.002, back ? zr + a : b - zr) + 0.00024, e = back ? a : b; return { c: [r[0], r[5] || 0], n: [0, back ? 1 : -1], a: -(e - w), b: e, T: h * 2, tb: h * 2, rk: 0.02 }; }), null);
  // hoarfrost: n small grains on the two faces (x = +-xr) between y0 and y1, thickest towards y0
  const rimeOn = (n, y0, y1, xr, z0, z1, sd) => { const o = []; for (let i = 0; i < n; i++) { const f = Math.abs(Math.sin(i * 12.9898 + sd) * 43758.5453) % 1, f2 = Math.abs(Math.sin(i * 78.233 + sd * 3) * 12345.678) % 1, y = y0 + (y1 - y0) * Math.pow(f, 1.7), z = z0 + (z1 - z0) * f2, sx = i % 2 ? 1 : -1, s = 0.0009 + 0.0017 * (1 - (y - y0) / (y1 - y0)) * (0.5 + f2), q = new THREE.IcosahedronGeometry(s, 0); q.scale(0.35, 1.4, 1.3); q.translate(sx * xr, y, z); o.push(q); } return o; };
  // copper wire wound round a bar of radius r about y, from y0 to y1, n turns
  const helixY = (r, y0, y1, n, wr) => { const pts = []; for (let i = 0; i <= n * 10; i++) { const t = i / (n * 10), a = t * n * Math.PI * 2; pts.push([Math.cos(a) * r, y0 + (y1 - y0) * t, Math.sin(a) * r]); } return tubeR(pts, wr, 4, false); };
  // a wheel pommel: a disc in the blade's plane (its axis across, x), at y, radius r, thickness t
  const wheel = (y, r, t) => hl([[0.0005, -t / 2], [r * 0.66, -t / 2], [r * 0.92, -t / 2 + t * 0.12], [r, -t * 0.15], [r, t * 0.15], [r * 0.92, t / 2 - t * 0.12], [r * 0.66, t / 2], [0.0005, t / 2]], 1, 1, 28).rotateZ(HX).translate(0, y, 0);
  // a cross-guard: a round bar along z at y, its quillons tapering and turned a little towards the blade, knobbed at their ends
  const quillons = (y, L, r, up) => [tubeR([[0, y + up, -L], [0, y + up * 0.3, -L * 0.6], [0, y, 0], [0, y + up * 0.3, L * 0.6], [0, y + up, L]], (t) => r * (0.72 + 0.28 * Math.sin(Math.PI * t)), 7, 20), ball(r * 1.25, [0, y + up, -L], [1, 1, 1.15]), ball(r * 1.25, [0, y + up, L], [1, 1, 1.15])];
  // hoarfrost on blued steel, painted for the knife of ice over uv (u across the blade from its back edge 0 to its front edge 1, v along
  // it from the guard 0 to the point 1): the steel blued and ground lengthwise, its two edges ground bright; frost as a thin grey-white
  // bloom thickest at the forte and along the edges and the ridge, thinning up the blade, and over it the crystals - feathers that grow
  // in from the edges and out from the ridge, each with its little side branches. Colour, normal (the crystals stand up from the
  // steel) and occlusion / roughness / metalness (frost is rough and no metal) in canvases, made once (cached)
  let frostC = null;
  X.frostBlade = function () {
    if (frostC) return frostC;
    const t0 = performance.now(), W = 96, H = 768, hw = (y) => (y < 0.115 ? 0.016 + (y - 0.07) / 0.045 * 0.003 : y < 0.245 ? 0.019 - (y - 0.115) / 0.13 * 0.0055 : Math.max(0.0005, 0.0135 * (0.335 - y) / 0.09));
    let sd = 7; const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const lat = []; for (let i = 0; i < 64 * 16; i++) lat.push(R());
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, g = (a, b) => lat[((a % 64) + 64) % 64 + (((b % 16) + 16) % 16) * 64], sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); return (g(xi, yi) * (1 - sx) + g(xi + 1, yi) * sx) * (1 - sy) + (g(xi, yi + 1) * (1 - sx) + g(xi + 1, yi + 1) * sx) * sy; };
    // the crystals, drawn in white on a canvas of their own (a mask)
    const cc = document.createElement('canvas'); cc.width = W; cc.height = H; const cx = cc.getContext('2d', { willReadFrequently: true }); cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H); cx.lineCap = 'round';
    const toPx = (u, v) => [u * W, v * H];
    // (the strokes gathered by their strength and width, each group drawn as one path: a few strokes of the canvas, not thousands)
    const bins = {}, line = (u0, v0, ang, len, wid, al) => { const y = 0.07 + v0 * 0.265, w2 = 2 * hw(y), du = Math.sin(ang) * len / w2, dv = Math.cos(ang) * len / 0.265, a = toPx(u0, v0), b = toPx(u0 + du, v0 + dv), k = Math.max(1, Math.min(9, Math.round(al * 10))) + (wid > 1.05 ? 'w' : 'n'); (bins[k] || (bins[k] = [])).push(a[0], a[1], b[0], b[1]); return [u0 + du, v0 + dv]; };
    const feather = (u, v, ang, len, al) => {
      const n = 3 + Math.floor(R() * 3); let p = [u, v], a = ang;
      for (let i = 0; i < n; i++) {
        const seg = len / n, q = line(p[0], p[1], a, seg, 0.7 + R() * 0.7, al * (1 - i / (n + 1)));
        for (const sg of [-1, 1]) if (R() < 0.75) line(p[0] + (q[0] - p[0]) * 0.5, p[1] + (q[1] - p[1]) * 0.5, a + sg * (0.9 + R() * 0.3), seg * (0.35 + R() * 0.3) * (1 - i / (n + 1)), 0.6, al * 0.7);
        p = q; a += (R() - 0.5) * 0.35;
      }
    };
    for (let i = 0; i < 620; i++) {
      const v = Math.pow(R(), 1.7) * 0.62, root = Math.pow(Math.max(0, 1 - v / 0.62), 1.2), y = 0.07 + v * 0.265, w2 = 2 * hw(y), r = R();
      const len = (0.0015 + R() * 0.0055) * (0.45 + root), al = (0.45 + R() * 0.5) * (0.45 + 0.55 * root);
      if (r < 0.36) feather(0.004 + R() * 0.02, v, 0.5 + R() * 0.6, len, al);   // (in from the back edge, leaning towards the point)
      else if (r < 0.72) feather(0.996 - R() * 0.02, v, -0.5 - R() * 0.6, len, al);   // (in from the front edge)
      else feather(0.5 + (R() - 0.5) * 0.04, v, (R() < 0.5 ? -1 : 1) * (0.45 + R() * 0.7), len * 0.8, al * 0.85);   // (out from the ridge, either way)
    }
    // a scatter of the finest frost: single short needles over the forte
    for (let i = 0; i < 900; i++) { const v = Math.pow(R(), 2.2) * 0.4, u = R(); line(u, v, (R() - 0.5) * Math.PI * 2, 0.0003 + R() * 0.0007, 0.6, 0.25 + R() * 0.35); }
    for (const k in bins) { const L = bins[k]; cx.strokeStyle = 'rgba(255,255,255,' + (parseInt(k, 10) / 10).toFixed(1) + ')'; cx.lineWidth = k.endsWith('w') ? 1.25 : 0.75; cx.beginPath(); for (let i = 0; i < L.length; i += 4) { cx.moveTo(L[i], L[i + 1]); cx.lineTo(L[i + 2], L[i + 3]); } cx.stroke(); }
    const mask = cx.getImageData(0, 0, W, H).data;
    const col = new Uint8ClampedArray(W * H * 4), orm = new Uint8ClampedArray(W * H * 4), hgt = new Float32Array(W * H);
    for (let j = 0; j < H; j++) {
      const v = (j + 0.5) / H, y = 0.07 + v * 0.265, w2 = 2 * hw(y), root = Math.pow(Math.max(0, 1 - v / 0.5), 1.2), far = Math.max(0, 1 - v / 0.8);
      for (let i = 0; i < W; i++) {
        const u = (i + 0.5) / W, k = j * W + i, de = Math.min(u, 1 - u) * w2, bevel = de < 0.0042, n1 = vn(u * 6, v * 9), n2 = vn(u * 23 + 5, v * 40 + 3), grind = vn(u * 60, v * 1.5 + i * 0.37);
        const edgeK = Math.exp(-de / 0.0042), ridgeK = 0.8 * Math.exp(-Math.abs(u - 0.5) * w2 / 0.0014);
        const haze = Math.min(1, (root * (0.1 + 0.9 * Math.max(edgeK, ridgeK)) + root * root * root * 0.35 + far * 0.08 * edgeK) * (0.6 + 0.8 * n1) * (0.8 + 0.4 * n2));
        const cr = mask[k * 4] / 255 * Math.min(1, 0.35 + root * 1.6 + far * 0.4), F = Math.min(1, haze * 0.75 + cr * 0.9);
        let r0, g0, b0, rough, met;
        if (bevel) { const gl = 0.9 + 0.2 * vn(u * 8, v * 220); r0 = 132 * gl; g0 = 136 * gl; b0 = 140 * gl; rough = 0.26; met = 0.95; }
        else { const gl = 0.9 + 0.2 * grind + (n1 - 0.5) * 0.08; r0 = 56 * gl; g0 = 66 * gl; b0 = 79 * gl; rough = 0.22 + 0.08 * grind; met = 0.95; }
        const fr = 206 + 14 * n2, fg = 214 + 12 * n2, fb = 218 + 10 * n2, m = F * 0.88;
        col[k * 4] = r0 + (fr - r0) * m; col[k * 4 + 1] = g0 + (fg - g0) * m; col[k * 4 + 2] = b0 + (fb - b0) * m; col[k * 4 + 3] = 255;
        orm[k * 4] = 255 - cr * 60; orm[k * 4 + 1] = (rough + (0.92 - rough) * F) * 255; orm[k * 4 + 2] = (met + (0.04 - met) * F) * 255; orm[k * 4 + 3] = 255;
        hgt[k] = haze * 0.35 + cr * 0.8 + (bevel ? 0 : grind * 0.04);
      }
    }
    const nrm = new Uint8ClampedArray(W * H * 4), hA = (i, j) => hgt[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const dx = (hA(i + 1, j) - hA(i - 1, j)) * 2.2, dy = (hA(i, j + 1) - hA(i, j - 1)) * 2.2, l = Math.hypot(dx, dy, 1), k = (j * W + i) * 4; nrm[k] = (-dx / l * 0.5 + 0.5) * 255; nrm[k + 1] = (-dy / l * 0.5 + 0.5) * 255; nrm[k + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[k + 3] = 255; }
    const tex = (data, srgb) => { const t = new THREE.DataTexture(data, W, H); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    frostC = { map: tex(new Uint8Array(col.buffer), true), normalMap: tex(new Uint8Array(nrm.buffer)), orm: tex(new Uint8Array(orm.buffer)) };
    X.stats.frost = Math.round(performance.now() - t0);
    return frostC;
  };
  // (made ahead, while the page is idle after loading, with the shapes of the two weapons that take longest: not on their first hold)
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => { try { X.frostBlade(); X.meleeParts('frostknife'); X.meleeParts('thunder'); } catch (e) { /* made when first held */ } }, { timeout: 30000 });
  // the uv of the frost over a part of the knife of ice (see frostBlade), from where each of its points lies
  const frostUV = (part) => { const ps = part.g.attributes.position, uv = [];
    for (let i = 0; i < ps.count; i++) { const y = ps.getY(i) + part.at[1], z = ps.getZ(i) + part.at[2], h = y < 0.115 ? 0.016 + (y - 0.07) / 0.045 * 0.003 : y < 0.245 ? 0.019 - (y - 0.115) / 0.13 * 0.0055 : Math.max(0.0005, 0.0135 * (0.335 - y) / 0.09); uv.push(Math.min(1, Math.max(0, (z + h) / (2 * h))), Math.min(1, Math.max(0, (y - 0.07) / 0.265))); }
    part.g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return part; };
  // the knife of ice: blued steel gone dark with cold, two edges ground bright, hoarfrost grown over its forte and up its edges and its
  // ridge (frostBlade), a few splinters of clear ice frozen to the guard; a guard and pommel of iron, the grip bound in hide
  MP.frostknife = () => {
    const rows = [[0.07, 0.016, 0.016, 0.0072], [0.115, 0.019, 0.019, 0.0078], [0.245, 0.0135, 0.0135, 0.0066]];
    return { tipY: 0.335, parts: [
      mpart('leather', hl(wrapPts(-0.055, 0.052, 0.0146, 10), 0.86, 1.12)),
      mpart('iron', [hl([[0.0005, -0.084], [0.011, -0.082], [0.0152, -0.072], [0.0118, -0.06], [0.0005, -0.057]]), ringY(-0.055, 0.0152, 0.0028), ringY(0.054, 0.0156, 0.003),
        side([[0.036, 0.06], [0.041, 0.065], [0.038, 0.072], [-0.038, 0.072], [-0.041, 0.065], [-0.036, 0.06], [-0.012, 0.057], [0.012, 0.057]], 0.02, 0.003)]),
      frostUV(mpart('frostBlade', [straight(rows, [0.335, 0]), edgeBand(rows, 0.0042, false), edgeBand(rows, 0.0042, true)])),
      mpart('ice', [spike(0.0026, 0.022, [0.001, 0.081, 0.03], [-0.35, 0, 0.1], 5), spike(0.0019, 0.016, [-0.001, 0.079, -0.027], [0.42, 0, -0.1], 5), spike(0.0016, 0.012, [0.004, 0.077, 0.013], [-0.2, 0, 0.3], 5), spike(0.0013, 0.009, [-0.004, 0.0765, -0.008], [0.15, 0, -0.35], 5)]),
    ] };
  };
  // one of the twin fangs: a waved blade of plain steel, its fuller stained dark with what is put in it, fittings of bronze gone green,
  // the grip bound in black hide, a dark stone in the pommel
  MP.twin = () => {
    const wav = (t) => Math.sin(t * Math.PI * 3) * 0.006 * (1 - t), rows = [], core = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; rows.push([0.078 + t * 0.2, 0.019 - t * 0.008, 0.019 - t * 0.008, 0.0075 - t * 0.002, 0, wav(t)]); core.push([0.085 + t * 0.17, 0.0034, 0.0034, 0.0079 - t * 0.002, 0, wav(t * 0.85)]); }
    return { tipY: 0.31, parts: [
      mpart('leather', slimHilt()),
      mpart('verdigris', [ringY(-0.032, 0.0158, 0.003), ringY(0, 0.0152, 0.003), ringY(0.032, 0.0158, 0.003), rbx(0.024, 0.016, 0.04, 0.005, 0, 0.063, 0),
        side([[0.02, 0.066], [0.05, 0.088], [0.046, 0.094], [0.016, 0.078], [-0.016, 0.078], [-0.046, 0.094], [-0.05, 0.088], [-0.02, 0.066]], 0.016, 0.004)]),
      mpart('stain', [ball(0.0105, [0, -0.07, 0], [1, 1.25, 1]), ball(0.005, [0.0125, 0.064, 0], [0.6, 1, 1]), ball(0.005, [-0.0125, 0.064, 0], [0.6, 1, 1])]),
      mpart('blade', [straight(rows, [0.31, 0])]),
      mpart('stain', straight(core, [0.275, 0])),
    ] };
  };
  // the long swords of the east, by their rank. 'katana': a plain iron guard, a copper collar, black cord over the grip; 'ember' (the
  // blade of fire): the steel blued, bronzed and straw-coloured by heat towards its collar and sooted along its back, a guard of
  // blackened iron cut to a flame's edge, red cord; 'kusa' (the mythic one): a guard of iron pierced in four lobes and rimmed with gold,
  // mounts of old gold, a groove down the blade. Each its hardened edge, frosted, its line waving
  const sori = (y) => { const u = Math.max(0, (y - 0.14) / 0.69); return 0.052 * u * u; };
  const KAT = (() => { const rows = []; for (let i = 0; i <= 14; i++) { const y = 0.14 + 0.62 * i / 14; rows.push([y, 0.015, 0.019, 0.0068, 0.005, sori(y)]); } rows.push([0.795, 0.0115, 0.0145, 0.0054, 0.0036, sori(0.795)]); return rows; })();
  const katana = (k) => {
    const tip = [0.83, sori(0.83) + 0.009], men = [];
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) men.push(gemG(0.0035, 0.012, 0.0085, [sx * 0.0128, -0.092 + i * 0.04, 0]));
    const ham = (y) => 0.0055 + 0.0022 * Math.sin(y * 88) + 0.0011 * Math.sin(y * 233 + 1);
    let tsuba;
    if (k === 'katana') tsuba = [hl([[0.0005, 0.1], [0.035, 0.1], [0.0375, 0.1015], [0.0375, 0.1065], [0.035, 0.108], [0.0005, 0.108]], 0.86, 1.12, 26)];
    else if (k === 'ember') { const o = []; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, r = 0.033 + 0.0045 * Math.pow(Math.abs(Math.sin(a * 3.5)), 0.6); o.push([Math.cos(a) * r * 0.86, Math.sin(a) * r * 1.12]); } tsuba = [ext(o, 0.007, 0.0012).rotateX(HX).translate(0, 0.104, 0)]; }
    else { const o = [], holes = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; o.push([Math.cos(a) * 0.0375 * 0.86, Math.sin(a) * 0.0375 * 1.12]); }
      for (let j = 0; j < 4; j++) { const a0 = j * HX + Math.PI / 4, h = []; for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, rr = 0.0058 * (1 + 0.35 * Math.cos(t)), cx = Math.cos(a0) * 0.024 * 0.86, cy = Math.sin(a0) * 0.024 * 1.12, aa = a0 + Math.cos(t) * 0.0; h.push([cx + Math.cos(t + a0) * rr * 1.3, cy + Math.sin(t + a0) * rr * 0.8]); } holes.push(h.reverse()); }
      tsuba = [ext(o, 0.0068, 0.0012, holes).rotateX(HX).translate(0, 0.104, 0)]; }
    const P = [
      mpart(k === 'ember' ? 'wrapRed' : 'wrap', hl(wrapPts(-0.118, 0.098, 0.0165, 12), 0.8, 1.18)),
      mpart(k === 'kusa' ? 'gold' : 'iron', [hl([[0.0005, -0.132], [0.015, -0.132], [0.0175, -0.124], [0.0175, -0.114], [0.0005, -0.114]], 0.8, 1.2), hl([[0.0005, 0.088], [0.0172, 0.088], [0.0178, 0.096], [0.0005, 0.0975]], 0.8, 1.2)]),
      mpart(k === 'kusa' ? 'gold' : 'dark', men),
      mpart('iron', tsuba),
      mpart(k === 'kusa' ? 'gold' : 'copper', [rbx(0.0125, 0.03, 0.036, 0.003, 0, 0.124, -0.001)].concat(k === 'kusa' ? [new THREE.TorusGeometry(0.0375, 0.0016, 4, 40).scale(0.86, 1.12, 1).rotateX(HX).translate(0, 0.104, 0), hl([[0.0005, 0.0985], [0.026, 0.0985], [0.026, 0.1002], [0.0005, 0.1002]], 0.86, 1.12, 20), hl([[0.0005, 0.1078], [0.026, 0.1078], [0.026, 0.1095], [0.0005, 0.1095]], 0.86, 1.12, 20)] : [])),
      mpart(k === 'ember' ? 'heat' : 'blade', straight(KAT, tip)),
      mpart('hamon', edgeBand(KAT, ham, false)),
    ];
    if (k === 'kusa') for (const sx of [-1, 1]) P.push(mpart('dark', strip(20, 1, (s) => { const y = 0.16 + s * 0.48; return [sx * 0.00305, y, sori(y) + 0.0092]; }, () => [0, 0, 1], (s) => 0.0021 * Math.min(1, s * 8, (1 - s) * 8), 40)));
    if (k === 'ember') { const bp = P[5], ps = bp.g.attributes.position, col = []; for (let i = 0; i < ps.count; i++) { const y = ps.getY(i) + bp.at[1], z = ps.getZ(i) + bp.at[2], t = (y - 0.13) / 0.66, back = Math.max(0, Math.min(1, (z - sori(y) + 0.004) / 0.019)), band = (c0, c1, k2) => [c0[0] + (c1[0] - c0[0]) * k2, c0[1] + (c1[1] - c0[1]) * k2, c0[2] + (c1[2] - c0[2]) * k2];
        const T = [[0, [0.86, 0.72, 0.42]], [0.07, [0.72, 0.46, 0.24]], [0.13, [0.46, 0.3, 0.44]], [0.2, [0.3, 0.38, 0.56]], [0.3, [0.62, 0.64, 0.66]], [1, [0.7, 0.71, 0.72]]]; let c = T[T.length - 1][1];
        for (let j = 1; j < T.length; j++) if (t <= T[j][0]) { c = band(T[j - 1][1], T[j][1], Math.max(0, (t - T[j - 1][0]) / (T[j][0] - T[j - 1][0]))); break; }
        const soot = 1 - 0.6 * back * (0.6 + 0.4 * Math.sin(y * 70 + z * 300)) * (t < 0.5 ? 1 : 0.5); col.push(c[0] * soot, c[1] * soot, c[2] * soot); }
      bp.g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
    return { tipY: 0.83, parts: P };
  };
  MP.katana = () => katana('katana'); MP.emberblade = () => katana('ember'); MP.kusanagi = () => katana('kusa');
  // the holy sword: a broad blade polished bright, a line of letters inlaid in gold down its middle and a cross at its forte; a plain
  // cross-guard with knobbed ends, a gold cross let into its middle; a grip of pale hide bound with gold wire; a wheel pommel, a cross on it
  MP.holy = () => {
    const rows = [[0.115, 0.024, 0.024, 0.0082], [0.2, 0.026, 0.026, 0.0082], [0.7, 0.022, 0.022, 0.0076], [0.79, 0.016, 0.016, 0.006]], inl = [];
    for (let i = 0; i < 16; i++) { const y = 0.25 + i * 0.022, h = 0.006 + (i * 7 % 5) * 0.0016, w = 0.0018 + (i * 3 % 4) * 0.0009; for (const sx of [-1, 1]) inl.push(rbx(0.0006, h, w, 0.0002, sx * 0.0041, y, ((i * 5) % 3 - 1) * 0.0014)); }
    for (const sx of [-1, 1]) inl.push(rbx(0.0006, 0.04, 0.0034, 0.0002, sx * 0.0041, 0.17, 0), rbx(0.0006, 0.0034, 0.022, 0.0002, sx * 0.0041, 0.18, 0), rbx(0.0007, 0.024, 0.0042, 0.0002, sx * 0.0128, 0.104, 0), rbx(0.0007, 0.0042, 0.018, 0.0002, sx * 0.0128, 0.106, 0), rbx(0.0008, 0.018, 0.0034, 0.0002, sx * 0.0092, -0.13, 0), rbx(0.0008, 0.0034, 0.018, 0.0002, sx * 0.0092, -0.13, 0));
    return { tipY: 0.88, parts: [
      mpart('leatherW', hl(wrapPts(-0.11, 0.092, 0.0152, 12), 0.86, 1.1)),
      mpart('gold', [helixY(0.0158, -0.105, 0.088, 9, 0.0011)].concat(inl)),
      mpart('steel', [wheel(-0.13, 0.026, 0.018), ringY(-0.112, 0.016, 0.003), ringY(0.094, 0.0162, 0.0032), rbx(0.024, 0.026, 0.034, 0.005, 0, 0.104, 0)].concat(quillons(0.104, 0.105, 0.0078, 0.012))),
      mpart('blade', straight(rows, [0.88, 0])),
    ] };
  };
  // the rapier: a thin stiff blade; a swept hilt of steel - quillons with knobbed ends, a bow over the knuckles, two rings about the
  // ricasso and the bars that sweep from them to the bow; a pommel and the ferrules of old gold, the grip bound in wire
  MP.rapier = () => {
    const bow = [], q = (t) => [0, -0.078 + 0.148 * t, -0.012 - 0.046 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.04)), 0.7)];
    for (let i = 0; i < 12; i++) bow.push(Geo.rod(q(i / 12), q((i + 1) / 12), 0.0032, 6));
    const rings = [], bars = [];
    for (const sx of [-1, 1]) { rings.push(new THREE.TorusGeometry(0.026, 0.0028, 5, 22).rotateY(HX).rotateX(0.0).translate(sx * 0.014, 0.084, 0)); bars.push(tubeR([[sx * 0.004, 0.058, -0.06], [sx * 0.03, 0.04, -0.05], [sx * 0.038, 0.02, -0.036], [sx * 0.01, -0.03, -0.052]], 0.0026, 5, 14), tubeR([[sx * 0.008, 0.06, 0.02], [sx * 0.034, 0.05, 0.03], [sx * 0.022, 0.07, 0.024]], 0.0024, 5, 10)); }
    return { tipY: 0.89, parts: [
      mpart('dark', hl(wrapPts(-0.07, 0.05, 0.0135, 14), 0.9, 1.08)),
      mpart('goldBr', [hl([[0.0005, -0.104], [0.011, -0.1], [0.0155, -0.088], [0.012, -0.074], [0.0005, -0.07]]), ringY(-0.069, 0.0138, 0.0026), ringY(0.05, 0.0138, 0.0026)]),
      mpart('steel', [tubeR([[0, 0.058, -0.088], [0, 0.058, 0], [0, 0.058, 0.088]], (t) => 0.0044 * (0.7 + 0.3 * Math.sin(Math.PI * t)), 6, false), ball(0.0068, [0, 0.058, -0.09]), ball(0.0068, [0, 0.058, 0.09]), rbx(0.012, 0.022, 0.018, 0.004, 0, 0.06, 0)].concat(bow, rings, bars)),
      mpart('steel', rbx(0.009, 0.08, 0.012, 0.002, 0, 0.14, 0)),
      mpart('blade', straight([[0.09, 0.009, 0.009, 0.0068], [0.3, 0.0075, 0.0075, 0.006], [0.8, 0.004, 0.004, 0.004]], [0.89, 0])),
    ] };
  };
  // the kukri: the blade leans back from the grip, then breaks forward and swells
  MP.kukri = () => ({ tipY: 0.39, parts: [
    mpart('wood', hl([[0.0005, -0.062], [0.0185, -0.062], [0.0175, -0.05], [0.0155, -0.02], [0.0165, 0.02], [0.0155, 0.056], [0.0005, 0.056]], 0.84, 1.16)),
    mpart('gold', [rbx(0.024, 0.008, 0.04, 0.003, 0, -0.066, 0), hl([[0.0005, 0.054], [0.0175, 0.054], [0.0185, 0.062], [0.0165, 0.072], [0.0005, 0.072]], 0.8, 1.3)]),
    mpart('blade', straight([[0.072, 0.016, 0.02, 0.0068, 0.0048, 0.004], [0.13, 0.016, 0.022, 0.0068, 0.0048, 0.008], [0.19, 0.017, 0.027, 0.0066, 0.0046, 0.008], [0.25, 0.018, 0.036, 0.0064, 0.0044, 0], [0.305, 0.016, 0.036, 0.006, 0.004, -0.012], [0.35, 0.011, 0.026, 0.005, 0.003, -0.024]], [0.39, -0.034])),
  ] });
  // the machete: a thin blade ground flat from near its spine to the edge, widening to a heavy end; the flats of plain steel, the edge
  // bevel bright where it has been sharpened; a bolster at its root; a grip of two wooden scales on the tang, three rivets through them
  const MACH = [[0.074, 0.017, 0.022, 0.0034, 0.003], [0.09, 0.017, 0.024, 0.0033, 0.0029], [0.2, 0.017, 0.028, 0.0032, 0.0028], [0.32, 0.017, 0.034, 0.0031, 0.0027], [0.42, 0.0165, 0.039, 0.003, 0.0026], [0.47, 0.011, 0.04, 0.0028, 0.0022], [0.5, -0.002, 0.035, 0.0024, 0.0016]];
  const machEdge = (w) => MACH.map(([y, a, b, T]) => { const dr = -a + (a + b) * 0.1, d1 = b - w, h = T / 2 * w / (b - dr) + 0.00022; return [y, -d1, b, h * 2, h * 2, 0, 0.02]; });
  MP.machete = () => ({ tipY: 0.52, parts: [
    mpart('wood', hl([[0.0005, -0.068], [0.0168, -0.068], [0.019, -0.06], [0.0172, -0.045], [0.0158, -0.02], [0.0166, 0.01], [0.0158, 0.04], [0.0165, 0.058], [0.0005, 0.06]], 0.68, 1.22)),
    mpart('steel', [rbx(0.0034, 0.124, 0.0428, 0.0008, 0, -0.004, 0), rbx(0.0072, 0.014, 0.046, 0.0022, 0, 0.066, 0.0015)].concat([-0.046, -0.012, 0.024].map((y) => prism(0.0029, 0.0236, [0, y, 0], [0, 0, HX], 8)))),
    mpart('steel', straight(MACH.map((r) => r.concat([0, 0.1])), [0.522, -0.024])),
    mpart('blade', straight(machEdge(0.0065), [0.522, -0.024])),
  ] });
  // the axe: a head forged to a flared bit, a spike behind and one on top, bands on the haft
  MP.axe = () => {
    const bit = []; for (let i = 0; i <= 10; i++) { const t = i / 10; bit.push([0.3 + 0.23 * t, 0.008, 0.012 + 0.036 * Math.pow(Math.sin(Math.PI * t), 0.75), 0.016, 0.016, -0.1, 0.06]); }
    return { tipY: 0.56, parts: [
      mpart('wood', hl([[0.0005, -0.13], [0.02, -0.13], [0.0185, -0.1], [0.017, 0.1], [0.018, 0.3], [0.0195, 0.49], [0.0005, 0.49]], 0.85, 1.15)),
      mpart('steel', [ringY(-0.1, 0.0192, 0.004), ringY(0.1, 0.0178, 0.004), hl([[0.0005, 0.33], [0.021, 0.33], [0.0225, 0.345], [0.021, 0.36], [0.0005, 0.36]], 0.85, 1.15), hl([[0.0005, 0.47], [0.022, 0.47], [0.0235, 0.482], [0.02, 0.496], [0.0005, 0.498]], 0.85, 1.15)]),
      mpart('dark', side([[-0.032, 0.385], [-0.032, 0.455], [0.02, 0.458], [0.055, 0.468], [0.106, 0.527], [0.106, 0.303], [0.055, 0.372], [0.02, 0.382]], 0.03, 0.007)),
      mpart('blade', [straight(bit), spike(0.014, 0.075, [0, 0.42, 0.066], [HX, 0, 0], 4), spike(0.011, 0.065, [0, 0.528, 0], null, 4)]),
    ] };
  };
  // the arming sword that goes with the buckler: a wound grip, a wheel pommel, a cross of round bars turned towards the blade with
  // knobbed ends, a blade with a fuller
  MP.buckler = () => ({ tipY: 0.51, parts: [
    mpart('wrap', hl(wrapPts(-0.058, 0.058, 0.016, 8), 0.84, 1.14)),
    mpart('steel', [wheel(-0.076, 0.021, 0.016), ringY(-0.06, 0.0152, 0.0026), ringY(0.058, 0.0156, 0.0028), rbx(0.02, 0.022, 0.028, 0.005, 0, 0.068, 0)].concat(quillons(0.068, 0.082, 0.0062, 0.008))),
    mpart('blade', straight([[0.08, 0.022, 0.022, 0.0075], [0.36, 0.019, 0.019, 0.0068], [0.44, 0.014, 0.014, 0.0055]], [0.51, 0])),
    mpart('dark', straight([[0.09, 0.0028, 0.0028, 0.00762], [0.36, 0.002, 0.002, 0.0069]], [0.4, 0])),
  ] });
  // a hammer's head, forged: eight-sided along its length, chamfered, drawn in to a neck before the face; the face a little domed and
  // scored across to bite; iron straps down the haft riveted through it; a beak behind (or a second face), a spike on its crown
  const maulHead = (yh, w, d, beak) => {
    const r = w * 0.5, prof = [[0.0005, -d / 2 - 0.004], [r * 0.82, -d / 2], [r * 0.96, -d / 2 + 0.004], [r * 0.96, -d / 2 + 0.016], [r * 0.78, -d / 2 + 0.03], [r * 0.78, -d * 0.2], [r * 1.06, -d * 0.12], [r * 1.06, d * 0.1]];
    if (beak) prof.push([r * 0.8, d * 0.2], [r * 0.32, d * 0.3], [0.0005, d * 0.31]); else prof.push([r * 0.78, d * 0.2], [r * 0.78, d / 2 - 0.03], [r * 0.96, d / 2 - 0.016], [r * 0.96, d / 2 - 0.004], [r * 0.82, d / 2], [0.0005, d / 2 + 0.004]);
    const body = Geo.lathe(prof, 8); body.rotateY(Math.PI / 8); body.rotateX(HX); body.translate(0, yh, 0); body.computeVertexNormals();
    // (the scoring: three cuts each way across the face, each a narrow dark line laid on the face's low cone, both ways round so it shows
    // from either side; the face's iron between them)
    const score = [], fr = r * 0.82, fz = (q) => d / 2 + 0.004 * Math.max(0, 1 - q / fr) + 0.00035;
    for (const f of beak ? [-1] : [-1, 1]) for (let i = -1; i <= 1; i++) for (const hz of [true, false]) for (const wnd of [-1, 1]) {
      const o = i * r * 0.42, L = Math.sqrt(Math.max(0, fr * fr * 0.84 - o * o));
      score.push(strip(10, 1, (t) => { const a = -L + 2 * L * t, x = hz ? a : o, y = hz ? o : a; return [x, yh + y, f * fz(Math.hypot(x, y))]; }, () => (hz ? [0, wnd, 0] : [wnd, 0, 0]), () => 0.00075, 7));
    }
    const ext2 = beak ? [tubeR([[0, yh, d * 0.26], [0, yh - 0.004, d * 0.42], [0, yh - 0.022, d * 0.58]], (t) => r * 0.42 * (1 - t) + 0.0012, 8, 12)] : [];
    return { body: [body].concat(ext2), score };
  };
  const maul = (yh, w, d, haft0, haft1, bands, top) => {
    const h = maulHead(yh, w, d, top), lg = [], rv = [];
    for (const sx of [-1, 1]) { lg.push(rbx(0.005, 0.13, 0.02, 0.0018, sx * 0.0215, yh - w * 0.5 - 0.06, 0)); for (const y of [yh - w * 0.5 - 0.02, yh - w * 0.5 - 0.1]) rv.push(ball(0.0034, [sx * 0.0245, y, 0], [0.6, 1, 1])); }
    return [
      mpart('wood', hl([[0.0005, haft0], [0.021, haft0], [0.0195, haft0 + 0.03], [0.0185, (haft0 + haft1) / 2], [0.0205, haft1], [0.0005, haft1]], 0.88, 1.12)),
      mpart('iron', h.body.concat(bands.map((y) => ringY(y, 0.0205, 0.0045)), lg, top ? [spike(0.016, 0.055, [0, yh + w * 0.5 + 0.024, 0], null, 8)] : [])),
      mpart('dark', rv),
      mpart('groove', h.score),
    ];
  };
  MP.tower = () => ({ tipY: 0.33, parts: maul(0.27, 0.07, 0.14, -0.09, 0.26, [-0.06, 0.12], false) });
  MP.hammer = () => ({ tipY: 0.58, parts: maul(0.49, 0.088, 0.18, -0.11, 0.5, [-0.09, 0.12, 0.38], true) });
  // the hammer of thunder: a great forged head of iron bound with three bands of copper driven full of studs, its faces steel in rims of
  // copper; a rod of copper on its crown wound with wire to take the lightning; the haft wound with copper wire where it is held and
  // below the head, iron straps riveted with copper
  // old copper's colours by vertex over a part (linear): fn(x, y, z, n) gives how far the verdigris has grown there (0..1), n a noise
  const CU = [new THREE.Color(0x4a2e22), new THREE.Color(0x63402e), new THREE.Color(0x4e6256), new THREE.Color(0x63766a)];
  const patina = (part, fn) => { const ps = part.g.attributes.position, col = [];
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i) + part.at[0], y = ps.getY(i) + part.at[1], z = ps.getZ(i) + part.at[2], n = 0.5 + 0.5 * Math.sin(x * 410 + Math.sin(y * 330) * 2.2 + z * 260) * Math.sin(y * 290 - z * 210 + x * 90), k = Math.min(1, Math.max(0, fn(x, y, z, n))), w = 0.86 + 0.28 * n, a6 = n * 0.6, ar = CU[0].r + (CU[1].r - CU[0].r) * a6, ag = CU[0].g + (CU[1].g - CU[0].g) * a6, ab = CU[0].b + (CU[1].b - CU[0].b) * a6, br = CU[3].r + (CU[2].r - CU[3].r) * n, bg = CU[3].g + (CU[2].g - CU[3].g) * n, bb = CU[3].b + (CU[2].b - CU[3].b) * n; col.push((ar + (br - ar) * k) * w, (ag + (bg - ag) * k) * w, (ab + (bb - ab) * k) * w); }
    part.g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return part; };
  MP.thunder = () => {
    const h = maulHead(0.5, 0.112, 0.225, false), bands = [], studs = [], lg = [], sc = [];
    // (each band an octagon about the head as it was, cut into sixteen round it and eight across, its points kept on the octagon)
    for (const z of [-0.06, 0, 0.06]) { const b = Geo.lathe([[0.066, -0.009], [0.0672, -0.0074], [0.0675, -0.0058], [0.0675, -0.002], [0.0675, 0.002], [0.0675, 0.0058], [0.0672, 0.0074], [0.066, 0.009]], 16), bp = b.attributes.position;
      for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), zz = bp.getZ(i), a = Math.atan2(zz, x), m = ((a % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4) - Math.PI / 8, k = Math.cos(Math.PI / 8) / Math.cos(m); bp.setX(i, x * k); bp.setZ(i, zz * k); }
      b.computeVertexNormals(); b.rotateY(Math.PI / 8); b.rotateX(HX); b.translate(0, 0.5, z); bands.push(b); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8, c = [Math.cos(a) * 0.066, 0.5 + Math.sin(a) * 0.066, z]; studs.push(ball(0.0042, c, [1, 1, 0.7])); sc.push(c); } }
    for (const f of [-1, 1]) bands.push(new THREE.TorusGeometry(0.047, 0.004, 5, 24).translate(0, 0.5, f * 0.1065));
    for (const sx of [-1, 1]) { lg.push(rbx(0.005, 0.15, 0.022, 0.0018, sx * 0.0232, 0.37, 0)); for (const y of [0.42, 0.34]) studs.push(ball(0.0036, [sx * 0.0262, y, 0], [0.6, 1, 1])); }
    // (verdigris: at a band's two edges and round each stud's foot; on the studs' crowns the copper is worn back; in patches on the wire)
    const green = (x, y, z, n) => { const r = Math.hypot(x, y - 0.5);
      if (Math.abs(y - 0.5) < 0.075 && Math.abs(z) < 0.075 && r > 0.058) { let k = 0; const zc = Math.round(z / 0.06) * 0.06, e = Math.abs(z - zc), an = Math.atan2(y - 0.5, x), br = 0.5 + 0.5 * Math.sin(an * 5 + zc * 70) * Math.sin(an * 3.3 + 1.7 + zc * 40); k = Math.max(k, Math.min(1, (e - 0.0045) / 0.0035) * Math.max(0, br * 1.9 - 0.75) * (0.5 + 0.5 * n));
        for (const c of sc) { if (Math.abs(c[2] - z) > 0.01) continue; const d = Math.hypot(x - c[0], y - c[1], z - c[2]); if (d < 0.0046) k = Math.max(k, r < 0.0672 ? 0.95 : 0.15 * n); else k = Math.max(k, Math.exp(-Math.pow((d - 0.0048) / 0.0028, 2)) * (0.75 + 0.35 * n)); }
        return k; }
      return Math.max(0, (n - 0.58) * 2.4) + (Math.abs(z) > 0.1 ? 0.25 : 0); };
    return { tipY: 0.62, parts: [
      mpart('wood', hl([[0.0005, -0.13], [0.021, -0.13], [0.02, 0.1], [0.021, 0.44], [0.0005, 0.44]], 0.9, 1.1)),
      patina(mpart('oldCopper', [helixY(0.0212, -0.1, 0.12, 14, 0.0014), helixY(0.0212, 0.24, 0.36, 8, 0.0014), prism(0.0042, 0.07, [0, 0.59, 0], null, 8), helixY(0.0056, 0.565, 0.61, 6, 0.0009), ringY(-0.12, 0.022, 0.004)].concat(bands, studs)), green),
      mpart('iron', h.body.concat(lg, [hl([[0.0005, -0.152], [0.018, -0.15], [0.024, -0.14], [0.022, -0.128], [0.0005, -0.126]])])),
      mpart('steel', spike(0.004, 0.012, [0, 0.631, 0], null, 6)),
      mpart('groove', h.score),
    ] };
  };
  // the spear: a leaf of a head with a rib, a socket of iron riveted to the shaft, bands of iron, a shoe
  MP.spear = () => ({ tipY: 1.25, parts: [
    mpart('wood', hl([[0.0005, -0.36], [0.0165, -0.36], [0.017, 0.3], [0.0155, 0.95], [0.0005, 0.95]], 1, 1, 12)),
    mpart('iron', [ringY(-0.2, 0.0175, 0.0038), ringY(0.25, 0.0175, 0.0038), ringY(0.65, 0.0168, 0.0038), ringY(0.9, 0.0162, 0.0038), hl([[0.0005, 0.93], [0.0185, 0.93], [0.0205, 0.95], [0.016, 0.99], [0.011, 1.003], [0.0005, 1.003]], 0.9, 1.1, 10),
      prism(0.0028, 0.044, [0, 0.948, 0], [0, 0, HX], 6), spike(0.0155, 0.075, [0, -0.397, 0], [Math.PI, 0, 0], 8)]),
    mpart('steel', straight([[1.0, 0.004, 0.004, 0.0128], [1.14, 0.0028, 0.0028, 0.0108]], [1.18, 0])),
    mpart('blade', straight([[0.995, 0.008, 0.008, 0.009], [1.05, 0.023, 0.023, 0.0105], [1.12, 0.02, 0.02, 0.009], [1.2, 0.01, 0.01, 0.006]], [1.25, 0])),
  ] });
  // the spear of the abyss: the same reach, finer work - a long head with a strong rib, its forte blued and a line of gold inlaid down the
  // rib on each face, two wings below it; a long faceted socket with collars inlaid in gold and straps riveted down the shaft; the shaft
  // stained black, bound in hide where it is held, iron bands each with a thread of gold; a shoe of iron
  MP.abyss = () => {
    const rows = [[0.992, 0.006, 0.006, 0.0105], [1.04, 0.026, 0.026, 0.0122], [1.11, 0.023, 0.023, 0.011], [1.19, 0.011, 0.011, 0.0072]], inl = [], lg = [], rv = [];
    for (const sx of [-1, 1]) { inl.push(strip(10, 1, (s) => [sx * (0.0063 - s * 0.0024), 1.02 + s * 0.16, 0], () => [0, 0, 1], () => 0.0007, 40)); lg.push(rbx(0.0045, 0.1, 0.012, 0.0015, sx * 0.0178, 0.885, 0)); rv.push(ball(0.0026, [sx * 0.0204, 0.86, 0], [0.6, 1, 1]), ball(0.0026, [sx * 0.0204, 0.91, 0], [0.6, 1, 1])); }
    const wings = side([[0.004, 0.962], [0.044, 0.975], [0.05, 0.986], [0.03, 0.984], [0.004, 0.978], [-0.004, 0.978], [-0.03, 0.984], [-0.05, 0.986], [-0.044, 0.975], [-0.004, 0.962]], 0.007, 0.0016);
    return { tipY: 1.25, parts: [
      mpart('darkWood', hl([[0.0005, -0.36], [0.0165, -0.36], [0.017, 0.3], [0.0155, 0.95], [0.0005, 0.95]], 1, 1, 12)),
      mpart('leather', [hl(wrapPts(-0.1, 0.14, 0.0182, 10), 1, 1, 12), hl(wrapPts(0.36, 0.52, 0.018, 7), 1, 1, 12)]),
      mpart('iron', [ringY(-0.2, 0.0178, 0.004), ringY(0.25, 0.0178, 0.004), ringY(0.65, 0.017, 0.004), hl([[0.0005, 0.84], [0.0185, 0.84], [0.0195, 0.85], [0.0175, 0.93], [0.0215, 0.94], [0.0215, 0.955], [0.017, 0.975], [0.011, 0.995], [0.0005, 0.995]], 1, 1, 8), wings, spike(0.016, 0.085, [0, -0.402, 0], [Math.PI, 0, 0], 8)].concat(lg)),
      mpart('gold', [ringY(-0.2, 0.0182, 0.0012), ringY(0.25, 0.0182, 0.0012), ringY(0.65, 0.0174, 0.0012), ringY(0.932, 0.0215, 0.0014), ringY(0.86, 0.0198, 0.0012), ringY(-0.355, 0.0168, 0.0016)].concat(inl, rv)),
      mpart('blued', straight([[0.992, 0.0062, 0.0062, 0.0108], [1.03, 0.022, 0.022, 0.0124]], null)),
      mpart('blade', straight(rows, [1.25, 0])),
    ] };
  };
  // a scythe's blade along its curve: the same turns the old one took, the back outward, the edge inward
  const crescent = (n, w0, dw, step, r0, dr, y0, z0, mk) => {
    const pts = []; let cy = y0, cz = z0; pts.push([cy, cz, r0]);
    for (let i = 0; i < n; i++) { const rx = r0 - i * dr; cy += Math.sin(rx) * step; cz -= Math.cos(rx) * step; pts.push([cy, cz, r0 - (i + 0.5) * dr]); }
    const secs = pts.map((p, i) => mk(p, i / n, Math.max(0.02, w0 - i * dw))), last = pts[n], rl = r0 - n * dr;
    return { secs, tip: [last[0] + Math.sin(rl) * 0.07 - Math.cos(rl) * 0.012, last[1] - Math.cos(rl) * 0.07 - Math.sin(rl) * 0.012] };
  };
  const cres = (n, w0, dw, step, r0, dr, y0, z0, f) => { const c = crescent(n, w0, dw, step, r0, dr, y0, z0, (p, t, w) => Object.assign({ c: [p[0], p[1]], n: [-Math.cos(p[2]), -Math.sin(p[2])] }, f(t, w))); return loft(c.secs, f.noTip ? null : c.tip); };
  MP.scythe = () => {
    const Y = 0.88, bl = (t, w) => ({ a: w * 0.42, b: w * 0.5, T: 0.011 - t * 0.005, tb: 0.008 - t * 0.004 }), bk = (t, w) => ({ a: w * 0.44, b: -w * 0.12, T: 0.0145 - t * 0.006, tb: 0.011 - t * 0.005, rk: 0.5 });
    return { tipY: 0.92, parts: [
      mpart('dark', hl([[0.0005, -0.255], [0.0185, -0.255], [0.0175, 0.3], [0.0185, 0.895], [0.0005, 0.895]], 1, 1, 12)),
      mpart('bone', [ringY(-0.15, 0.0195, 0.005), ringY(0.15, 0.019, 0.005), ringY(0.45, 0.019, 0.005), ringY(0.72, 0.0192, 0.005), rbx(0.04, 0.066, 0.092, 0.012, 0, Y, 0.01), spike(0.016, 0.09, [0, Y + 0.012, 0.095], [HX + 0.15, 0, 0], 5)]),
      mpart('iron', [ball(0.0055, [0.0205, Y + 0.005, -0.01], [0.55, 1, 1]), ball(0.0055, [-0.0205, Y + 0.005, -0.01], [0.55, 1, 1])]),
      mpart('blade', cres(5, 0.076, 0.009, 0.11, -0.06, 0.12, Y + 0.015, -0.02, bl)),
      mpart('dark', cres(5, 0.076, 0.009, 0.11, -0.06, 0.12, Y + 0.015, -0.02, bk)),
    ] };
  };
  // the devourer: a war scythe of blackened steel, its edge honed bright, its back and the bands of its black snath inlaid with old gold,
  // a collar of iron with its horns and hook, a dark stone set in it and in the butt
  MP.devour = () => {
    const Y = 0.88, bl = (t, w) => ({ a: w * 0.4, b: w * 0.52, T: 0.011 - t * 0.004, tb: 0.008 - t * 0.003 }), bk = (t, w) => ({ a: w * 0.44, b: -w * 0.1, T: 0.016 - t * 0.006, tb: 0.012 - t * 0.005, rk: 0.5 }), mid = (t, w) => ({ a: w * 0.12, b: w * 0.08, T: 0.0135 - t * 0.005, tb: 0 });
    const halo = new THREE.TorusGeometry(0.058, 0.007, 8, 24); halo.rotateY(HX); halo.translate(0, Y + 0.01, -0.02);
    return { tipY: 0.95, parts: [
      mpart('blackSteel', [hl([[0.0005, -0.27], [0.0195, -0.27], [0.0185, 0.3], [0.0195, 0.91], [0.0005, 0.91]], 1, 1, 12), rbx(0.046, 0.085, 0.11, 0.012, 0, Y, 0.01), cres(6, 0.088, 0.010, 0.105, -0.06, 0.115, Y + 0.02, -0.02, mid)]),
      mpart('gold', [0, 1, 2, 3, 4, 5].map((i) => ringY(-0.14 + i * 0.2, 0.0205, 0.0052)).concat([rbx(0.054, 0.03, 0.13, 0.006, 0, Y + 0.032, 0.01), rbx(0.054, 0.024, 0.11, 0.006, 0, Y - 0.032, 0.01), ])),
      mpart('blackSteel', cres(6, 0.088, 0.010, 0.105, -0.06, 0.115, Y + 0.02, -0.02, bk)),
      mpart('iron', [halo, spike(0.022, 0.11, [0, Y + 0.02, 0.11], [HX + 0.25, 0, 0], 5), spike(0.02, 0.08, [0, Y + 0.085, 0.01], null, 5), spike(0.013, 0.09, [0, Y - 0.055, -0.18], [-2.4, 0, 0], 5)]),
      mpart('dark', [gemG(0.022, 0.042, 0.022, [0, -0.29, 0]), gemG(0.03, 0.03, 0.03, [0, Y + 0.01, -0.02])]),
      mpart('blade', [cres(6, 0.088, 0.010, 0.105, -0.06, 0.115, Y + 0.02, -0.02, bl), spike(0.016, 0.08, [0, Y - 0.02, 0.09], [HX - 0.25, 0, 0], 5)]),
    ] };
  };
  // the gauntlet of the gold-maker, over the right fist of gfx.js (its back to +x, its fingers curled round to -z, the wrist down to +z):
  // steel plates gilt and worn - a flared cuff with a rolled rim, three lames over the back of the hand, a ridged knuckle plate with a
  // boss on each knuckle, three lames over the fingers, two over the thumb - riveted, an engraved line along each lame; the left is its
  // mirror (melee.js)
  MP.midas = () => {
    const lame = (cx, cy, cz, nx, nz, len, wid, th) => { const a = Math.atan2(-nz, nx); return rbx(th, len, wid, Math.min(th, wid) * 0.45, cx, cy, cz, [0, a, 0]); };
    const gilt = [], dk = [], rv = [];
    // the cuff, along the wrist from the back of the hand towards the elbow
    const wr = new THREE.Vector3(0.046, -0.066, 0.08), dr = new THREE.Vector3(0.016, -0.036, 0.052).normalize();
    const cuff = hl([[0.033, -0.012], [0.0352, -0.006], [0.0372, 0.024], [0.0405, 0.05], [0.0425, 0.056], [0.0418, 0.061], [0.0395, 0.06]], 1, 0.86, 22), rim = new THREE.TorusGeometry(0.0415, 0.0024, 5, 24).scale(1, 0.86, 1).rotateX(HX).translate(0, 0.0585, 0);
    for (const g of [cuff, rim]) { g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dr)); g.translate(wr.x - dr.x * 0.012, wr.y - dr.y * 0.012, wr.z - dr.z * 0.012); }
    gilt.push(cuff); dk.push(rim);
    // the back of the hand: three lames overlapping towards the knuckles
    for (let i = 0; i < 3; i++) { const z = 0.042 - i * 0.017; gilt.push(lame(0.049 - i * 0.0012, -0.004 - i * 0.002, z, 1, 0.12, 0.084 - i * 0.004, 0.02, 0.0042)); dk.push(lame(0.0514 - i * 0.0012, -0.004 - i * 0.002, z, 1, 0.12, 0.07, 0.0012, 0.0012)); for (const y of [-0.036, 0.034]) rv.push(ball(0.0024, [0.0515 - i * 0.0012, y - i * 0.002, z], [0.6, 1, 1])); }
    // the knuckle plate, ridged, a boss over each knuckle
    gilt.push(lame(0.041, 0.0, -0.016, 0.72, -0.69, 0.092, 0.018, 0.0052));
    for (const y of [0.031, 0.01, -0.011, -0.031]) gilt.push(ball(0.0074, [0.044, y, -0.02], [0.75, 0.95, 0.75]));
    // the fingers: a lame over each joint's back, round the curl (kept below the top of the fist)
    for (const [x, z, nx, nz, w] of [[0.031, -0.034, 0.62, -0.78, 0.014], [0.006, -0.046, 0.08, -1, 0.012], [-0.019, -0.04, -0.62, -0.78, 0.011]]) { gilt.push(lame(x, -0.008, z, nx, nz, 0.07, w, 0.0042)); dk.push(lame(x + nx * 0.0023, -0.008, z + nz * 0.0023, nx, nz, 0.058, 0.0011, 0.0011)); }
    // what the eye sees of the fist from above (the top of the index finger, its knuckle, the back of the hand sloping to the wrist, the
    // thumb): plates laid flat on it, each a little arched, overlapping towards the knuckle, a dark engraved line across each, riveted
    // at its ends. A plate: centre, its normal (up the plate), the way along it, its length, width, thickness, arch
    const plate = (c, n, a, len, wid, th, arch) => { const N = new THREE.Vector3(...n).normalize(), A0 = new THREE.Vector3(...a), A = A0.addScaledVector(N, -A0.dot(N)).normalize(), B = new THREE.Vector3().crossVectors(A, N).normalize(), g = X.makeRbox(len, th, wid, Math.min(th, wid) * 0.45, 1), ps = g.attributes.position;
      for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = x / (len / 2); ps.setY(i, y - arch * k * k + arch * 0.5); }
      g.computeVertexNormals(); g.applyMatrix4(new THREE.Matrix4().makeBasis(A, N, B)); g.translate(c[0], c[1], c[2]); return g; };
    const onTop = (x, y, z, ny, nx, nz, len, wid, line) => { gilt.push(plate([x, y, z], [nx, ny, nz], [1, -nx / ny, 0], len, wid, 0.0034, 0.0016)); if (line) dk.push(plate([x, y + 0.0018, z], [nx, ny, nz], [1, -nx / ny, 0], len * 0.82, 0.001, 0.0008, 0.0016)); for (const e of [-1, 1]) rv.push(ball(0.0021, [x + e * len * 0.4, y + 0.0016, z], [1, 0.6, 1])); };
    onTop(0.022, 0.0446, -0.036, 1, 0.03, 0, 0.038, 0.016, true);
    onTop(0.024, 0.0448, -0.021, 1, 0.04, 0, 0.036, 0.016, true);
    onTop(0.025, 0.0452, -0.006, 1, 0.06, 0.06, 0.034, 0.016, true);
    onTop(0.025, 0.0492, 0.012, 1, 0.24, 0.25, 0.034, 0.019, true);
    onTop(0.026, 0.0522, 0.03, 1, 0.5, 0.1, 0.032, 0.02, false);
    // (a boss over the index knuckle, at the front of the top)
    gilt.push(ball(0.0058, [0.02, 0.0415, -0.045], [1.1, 0.75, 0.9]));
    // the thumb: two lames laid along its top
    gilt.push(plate([-0.019, 0.0655, -0.008], [0, 1, 0.1], [0.2, 0, 1], 0.024, 0.02, 0.0032, 0.002), plate([-0.017, 0.0665, 0.014], [0.05, 1, -0.05], [0.2, 0, 1], 0.022, 0.021, 0.0032, 0.002));
    return { tipY: 0.0, parts: [mpart('gilt', gilt), mpart('giltDk', dk.concat(rv))] };
  };
  const mCache = {};
  X.meleeParts = function (model) { if (mCache[model] !== undefined) return mCache[model]; let r = null; try { r = MP[model] ? MP[model]() : null; } catch (e) { console.warn('gfx: no hand weapon', model, e); r = null; } return (mCache[model] = r); };

  // the shield on the left arm, in the measure melee.js builds it in (its face looks to -z)
  const SH = {};
  SH.buckler = () => {
    const turn = (g) => { g.rotateX(-HX); return g; }, rv = [], bars = [];
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; rv.push(ball(0.0095, [Math.cos(a) * 0.172, Math.sin(a) * 0.172, -0.017])); }
    for (let i = 0; i < 4; i++) { const a = i * HX + Math.PI / 4; bars.push(rbx(0.018, 0.12, 0.008, 0.003, Math.cos(a) * 0.118, Math.sin(a) * 0.118, -0.021, [0, 0, a + HX])); }
    const rim = new THREE.TorusGeometry(0.196, 0.0125, 10, 72); rim.translate(0, 0, -0.004);
    return { parts: [
      mpart('face', turn(hl([[0.0005, -0.009], [0.19, -0.009], [0.2, 0.0], [0.188, 0.009], [0.14, 0.02], [0.07, 0.028], [0.0005, 0.03]], 1, 1, 72))),
      mpart('steel', [rim, turn(hl([[0.0005, 0.022], [0.067, 0.022], [0.067, 0.028], [0.058, 0.03], [0.05, 0.047], [0.03, 0.066], [0.0005, 0.072]], 1, 1, 40))].concat(rv)),
      mpart('gold', bars),
    ] };
  };
  SH.tower = () => {
    // a tall plate bent round the arm: its outline seen from above, pushed up to its height
    const Rr = 0.5, A = 0.37, arc = (r0, r1, a, len, y, zf) => { const p = []; const n = 28; for (let i = 0; i <= n; i++) { const t = -a + 2 * a * i / n; p.push([Math.sin(t) * r1, Rr - Math.cos(t) * r1]); } for (let i = n; i >= 0; i--) { const t = -a + 2 * a * i / n; p.push([Math.sin(t) * r0, Rr - Math.cos(t) * r0]); } const g = ext(p, len, 0.003); g.rotateX(HX); g.translate(0, y, zf || 0); return g; };
    const rv = []; for (const x of [-0.15, 0.15]) for (const y of [-0.24, 0, 0.24]) rv.push(ball(0.013, [x, y, 0.004]));
    return { parts: [
      mpart('face', arc(Rr - 0.011, Rr + 0.011, A, 0.56, 0)),
      mpart('dark', [arc(Rr - 0.016, Rr + 0.018, A * 1.03, 0.03, 0.27), arc(Rr - 0.016, Rr + 0.018, A * 1.03, 0.03, -0.27), rbx(0.03, 0.58, 0.04, 0.008, -0.178, 0, 0.028, [0, 0.36, 0]), rbx(0.03, 0.58, 0.04, 0.008, 0.178, 0, 0.028, [0, -0.36, 0])]),
      mpart('steel', [rbx(0.05, 0.5, 0.012, 0.004, 0, 0, -0.014), arc(Rr + 0.009, Rr + 0.02, A * 0.86, 0.05, 0.07)].concat(rv)),
      mpart('gold', prism(0.05, 0.03, [0, 0.07, -0.034], [HX, 0, 0], 8)),
    ] };
  };
  X.armKit = () => ({ MP, SH, mpart, hl, ball, ringY, spike, prism, rbx, tubeR, ext, wrapPts });   // (for weapons shaped in a file of their own: mace.js)
  const sCache = {};
  X.shieldParts = function (kind) { if (sCache[kind] !== undefined) return sCache[kind]; let r = null; try { r = SH[kind] ? SH[kind]() : null; } catch (e) { console.warn('gfx: no shield', kind, e); r = null; } return (sCache[kind] = r); };
  // ---- the rest of the guns (weapons.js), as lists of parts { g, at, m, role }: role says what a part is to the gun - 'bolt' / 'mag' (what
  // moves at a shot, what comes away at a reload), 'onbolt' / 'onmag' (rides on that), 'spin' (the turning cluster), 'extra'. In the
  // gun's own measure: forward is -z, a point f forward of the origin lies at z = -f ----
  const gpart = (m, list, role, o) => { const g = boxUV(Geo.merge(Array.isArray(list) ? list : [list]), 5); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); return Object.assign({ g, at: [c.x, c.y, c.z], m, role: role || '' }, o || {}); };
  const tubeZ = (pts, y, x, seg) => { const g = lathe(pts, seg || 18); g.translate(x || 0, y || 0, 0); return g; };   // turned about the bore: [radius, forward]
  const rodG = (a, b, r, seg) => Geo.rod(a, b, r, seg || 8);
  const bandZ = (r, f0, f1, y, t) => tubeZ([[r, f0], [r + (t || 0.008), f0 + 0.005], [r + (t || 0.008), f1 - 0.005], [r, f1]], y);
  const flower = (r, d, n) => { const p = []; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, rr = r + d * Math.cos(a * (n || 6)); p.push([Math.cos(a) * rr, Math.sin(a) * rr]); } return p; };
  // the grip and the stock with a window through it that most of them share: the grip about z = gz, the stock from s0 back to s1
  const gripG = (gz, top, bot, w) => side([[-gz + 0.028, top], [-gz + 0.008, bot + 0.004], [-gz - 0.028, bot], [-gz - 0.034, (top + bot) / 2 + 0.01], [-gz - 0.022, top]], w || 0.034, 0.009, null, 0, 2);
  const stockG = (s0, s1, yt, yb, kind) => buttG(kind, [[-s0, yt], [-s0, yb + 0.012], [-(s0 + s1) / 2, yb + 0.004], [-s1 + 0.012, yb - 0.006], [-s1, yb], [-s1, yt - 0.008], [-(s0 + s1) / 2, yt + 0.002]], 0.04, 0.006,
    [[[-s0 - 0.045, yt - 0.024], [-s0 - 0.045, yb + 0.032], [-s1 + 0.045, yb + 0.024], [-s1 + 0.045, yt - 0.028]]], 0.012, -(s0 + s1) / 2);
  // ---- iron sights, the pieces they are put together from; f forward of the origin, y the height on the gun. Those of a gun are a part of
  // their own ('irons': weapons.js folds them away under an optic), what they are clamped to is not; aim (given back beside the parts) is
  // the height of the line they are looked along: the front post's top, the middle of a ring ----
  const sPost = (y0, y1, f, w, ear, eh) => [rb(w || 0.003, y1 - y0, 0.004, 0.0006, 0, (y0 + y1) / 2, f)].concat(ear ? [-1, 1].map((s) => rb(0.003, y1 - y0 + (eh || 0.004), 0.012, 0.001, s * ear, (y0 + y1 + (eh || 0.004)) / 2, f)) : []);
  const sRing = (r, t, y, f, seg) => { const g = new THREE.TorusGeometry(r, t, 7, seg || 26); g.translate(0, y, -f); return g; };
  // a plate stood up across the gun: with a hole to look through (and windows under or over it for farther off), or with a notch in its top
  const sPeep = (y0, y1, w, y, r, f, more) => Geo.xf(ext(rrect(0, (y0 + y1) / 2, w, y1 - y0, 0.0035, 2), 0.004, 0.0006, [circle(0, y, r, 18)].concat(more || [])), [0, 0, -f]);
  const sNotch = (y0, y1, w, gap, deep, f, vee) => { const h = w / 2, b = vee ? 0.0004 : gap; return Geo.xf(ext([[-h, y0], [h, y0], [h, y1], [gap, y1], [b, y1 - deep], [-b, y1 - deep], [-gap, y1], [-h, y1]], 0.004, 0.0004), [0, 0, -f]); };
  const GN = {};

  // the rotary gun: six barrels in three clamps on a shaft (they turn), a ribbed housing, a carrying bar on two posts, a grip under
  // the motor box, the box of the belt and its chute
  GN.minigun = () => {
    const br = [], cl = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, x = Math.cos(a) * 0.035, y = Math.sin(a) * 0.035; br.push(tg('brl', rodG([x, y, 0.175], [x, y, -0.375], 0.0105, 10)), tg('brl', rodG([x, y, -0.362], [x, y, -0.39], 0.0128, 10))); }
    for (const f of [0.32, 0.1, -0.1]) cl.push(tg(f > 0.3 ? 'fs' : '', sec(flower(0.05, 0.0055), f - 0.012, f + 0.012, 0.003)));
    cl.push(tg('brl', rodG([0, 0, 0.17], [0, 0, -0.33], 0.012, 10)));
    return { parts: [
      gpart('steel', br, 'spin'), gpart('metal', cl, 'spin'),
      gpart('metal', [tubeZ([[0.0005, -0.24], [0.058, -0.24], [0.07, -0.225], [0.07, -0.16], [0.066, -0.155], [0.066, -0.145], [0.07, -0.14], [0.07, -0.03], [0.064, 0], [0.06, 0.002], [0.06, 0.19], [0.066, 0.2], [0.066, 0.215], [0.05, 0.22], [0.0005, 0.22]], 0, 0, 24),
        rodG([0, 0.06, -0.015], [0, 0.172, -0.015], 0.008), rodG([0, 0.06, 0.115], [0, 0.172, 0.115], 0.008), rb(0.03, 0.075, 0.05, 0.008, 0.07, -0.035, -0.21, [0, 0, -0.5])]),
      gpart('poly', [rb(0.13, 0.1, 0.17, 0.02, 0, 0.03, -0.28), gripG(0.3, -0.02, -0.118, 0.036), rodG([0, 0.17, -0.03], [0, 0.17, 0.13], 0.0125, 10)]),
      gpart('metal', [Geo.xf(X.makeRbox(0.12, 0.14, 0.12, 0.012, 1), [0.1, -0.12, 0.25]), Geo.xf(X.makeRbox(0.124, 0.014, 0.124, 0.005, 1), [0.1, -0.054, 0.25])], 'mag'),
      // a ring sight, as on a gun for things that fly: two rings on four spokes at the front of the carrying bar, a small one to look through behind
      gpart('metal', [rb(0.03, 0.022, 0.02, 0.004, 0, 0.178, 0.018), rb(0.03, 0.022, 0.02, 0.004, 0, 0.178, -0.118)]),
      gpart('metal', [sRing(0.024, 0.0017, 0.231, 0.018, 32), sRing(0.009, 0.0011, 0.231, 0.018), rb(0.0045, 0.022, 0.006, 0.001, 0, 0.197, 0.018)].concat([0, 1, 2, 3].map((i) => { const a = i * HX, c = Math.cos(a), s = Math.sin(a); return rodG([c * 0.009, 0.231 + s * 0.009, -0.018], [c * 0.0235, 0.231 + s * 0.0235, -0.018], 0.0009, 5); }),
        [sRing(0.0085, 0.0017, 0.231, -0.118), rb(0.0045, 0.036, 0.006, 0.001, 0, 0.205, -0.118)]), 'irons'),
    ], aim: 0.2298 };
  };
  // the crossbow: a stock in one piece, a steel prod bent back to its nocks, the string drawn to the nut, a stirrup, the bolt with its
  // head and three vanes (the bolt is what goes at a shot)
  GN.crossbow = () => {
    const bow = [], N = 16, zc = (x) => -0.385 + 0.09 * Math.pow(Math.abs(x) / 0.3, 2), th = (x) => 0.017 - 0.009 * Math.abs(x) / 0.3;
    for (let i = 0; i <= N; i++) { const x = -0.3 + 0.6 * i / N; bow.push([x, zc(x) - th(x)]); } for (let i = N; i >= 0; i--) { const x = -0.3 + 0.6 * i / N; bow.push([x, zc(x) + th(x)]); }
    const prod = ext(bow, 0.02, 0.004); prod.rotateX(HX); prod.translate(0, 0.02, 0);
    const st = new THREE.TorusGeometry(0.034, 0.0042, 6, 18); st.rotateX(HX); st.translate(0, 0, -0.43);
    const fl = []; for (let i = 0; i < 3; i++) { const g0 = Geo.xf(X.makeRbox(0.0012, 0.02, 0.06, 0.0004, 1), [0, 0.011, 0]); g0.rotateZ(i * TAU / 3); g0.translate(0, 0.045, 0.02); fl.push(g0); }
    return { parts: [
      gpart('wood', buttG('crossbow', [[0.4, 0.022], [0.4, -0.008], [0.36, -0.026], [0.0, -0.03], [-0.04, -0.035], [-0.062, -0.112], [-0.098, -0.116], [-0.105, -0.05], [-0.16, -0.045], [-0.36, -0.06], [-0.38, -0.055], [-0.38, 0.03], [-0.2, 0.03], [-0.16, 0.022]], 0.04, 0.008, null, 0.015, -0.2)),
      gpart('metal', [prod, ball(0.008, [-0.3, 0.02, -0.295]), ball(0.008, [0.3, 0.02, -0.295]), rb(0.05, 0.03, 0.05, 0.006, 0, 0.012, 0.385)]),
      gpart('steel', [st, rb(0.02, 0.014, 0.03, 0.004, 0, 0.03, -0.035), side([[-0.02, -0.03], [-0.014, -0.03], [-0.018, -0.045], [-0.026, -0.056], [-0.03, -0.055], [-0.024, -0.044]], 0.006, 0.0012)]),
      gpart('poly', [rodG([-0.298, 0.03, -0.295], [0, 0.03, 0.03], 0.0022, 5), rodG([0.298, 0.03, -0.295], [0, 0.03, 0.03], 0.0022, 5)], 'string'),
      gpart('wood', rodG([0, 0.045, 0.05], [0, 0.045, -0.45], 0.0052, 8), 'bolt'),
      gpart('steel', spike(0.011, 0.05, [0, 0.045, -0.47], [-HX, 0, 0], 4), 'onbolt'), gpart('poly', fl, 'onbolt'),
      // a bow's sight: three pins one over another in a frame over the prod (the top one is what the gun is held on, the others for farther
      // off), a ring to look through at the back of the stock
      gpart('metal', [rb(0.05, 0.01, 0.02, 0.003, 0, 0.03, 0.385), rb(0.024, 0.014, 0.024, 0.003, 0, 0.03, -0.11)]),
      gpart('metal', [rb(0.0034, 0.082, 0.009, 0.001, 0.017, 0.072, 0.385), rb(0.0034, 0.082, 0.009, 0.001, -0.017, 0.072, 0.385), rb(0.0374, 0.0034, 0.009, 0.001, 0, 0.113, 0.385), sRing(0.0095, 0.0016, 0.09, -0.11), rb(0.0046, 0.048, 0.006, 0.0012, 0, 0.0575, -0.11), rb(0.0115, 0.02, 0.006, 0.002, 0, 0.042, -0.11)]
        .concat([0.09, 0.081, 0.072].map((y) => rodG([0.017, y, -0.385], [0.001, y, -0.385], 0.0008, 5))), 'irons'),
      gpart('brass', [0.09, 0.081, 0.072].map((y) => ball(0.0019, [0, y, -0.385])), 'irons'),
    ], aim: 0.0888 };
  };
  // the launcher: a tube with a flared mouth and a venturi behind, two grips, a sight box on its left, a rest for the shoulder; the
  // rocket's nose shows at the mouth (it is the 'bolt')
  GN.rocket = () => ({ parts: [
    gpart('poly', [tubeZ([[0.0005, -0.33], [0.07, -0.33], [0.074, -0.31], [0.066, -0.27], [0.062, -0.24], [0.062, 0.2], [0.066, 0.21], [0.066, 0.25], [0.062, 0.26], [0.062, 0.57], [0.07, 0.58], [0.072, 0.62], [0.066, 0.632], [0.056, 0.632], [0.054, 0.56], [0.0005, 0.56]], 0.03, 0, 26),
      gripG(0.0, -0.03, -0.128, 0.03), side([[0.266, -0.03], [0.263, -0.126], [0.232, -0.126], [0.232, -0.03]], 0.03, 0.008, null, 0, 2), rb(0.05, 0.03, 0.12, 0.01, 0, -0.046, -0.2)]),
    gpart('metal', [bandZ(0.0625, 0.565, 0.635, 0.03, 0.01), bandZ(0.0625, -0.335, -0.265, 0.03, 0.012), bandZ(0.062, 0.1, 0.13, 0.03, 0.005), rb(0.034, 0.03, 0.13, 0.006, 0, -0.04, 0.07),
      rb(0.03, 0.05, 0.06, 0.006, -0.075, 0.08, 0.1), rb(0.012, 0.03, 0.022, 0.003, -0.068, 0.05, 0.1)]),
    gpart('steel', [tubeZ([[0.0005, 0.128], [0.011, 0.128], [0.011, 0.133], [0.0005, 0.133]], 0.08, -0.075), side([[0.03, -0.034], [0.036, -0.034], [0.032, -0.048], [0.024, -0.058], [0.021, -0.057], [0.026, -0.047]], 0.006, 0.0012)]),
    gpart('metal', tubeZ([[0.0005, 0.6], [0.045, 0.6], [0.05, 0.615], [0.05, 0.65], [0.04, 0.685], [0.022, 0.71], [0.0005, 0.722]], 0.03, 0, 20), 'bolt'),
    // the sights stood up on the tube: a post in an open frame at the mouth, marks to either side of it, a plate with a hole behind
    gpart('metal', [rb(0.034, 0.012, 0.03, 0.003, 0, 0.105, 0.6), rb(0.036, 0.014, 0.034, 0.003, 0, 0.093, 0.0)]),
    gpart('metal', sPost(0.108, 0.14, 0.6, 0.0036).concat([rb(0.0036, 0.056, 0.007, 0.001, 0.022, 0.136, 0.6), rb(0.0036, 0.056, 0.007, 0.001, -0.022, 0.136, 0.6), rb(0.0476, 0.0036, 0.007, 0.001, 0, 0.164, 0.6),
      rb(0.009, 0.0016, 0.003, 0.0004, 0.0165, 0.14, 0.6), rb(0.009, 0.0016, 0.003, 0.0004, -0.0165, 0.14, 0.6), sPeep(0.096, 0.158, 0.034, 0.14, 0.0112, 0.0)]), 'irons'),
  ], aim: 0.14 });
  // the launcher of 爆撃 (js/para.js; no arm of the shops'): four tubes two by two through three plates, a rocket's nose at the mouth of each
  // ('nose': gone as the last of them are), flared behind, a carrying handle over them, a sight box on the left, the two grips of the launcher
  GN.pod = () => {
    const q = [[-0.028, 0.068], [0.028, 0.068], [-0.028, 0.012], [0.028, 0.012]], R = 0.0235;
    const tube = ([x, y]) => tubeZ([[0.0005, -0.128], [0.0205, -0.128], [0.0205, -0.1285], [0.0215, -0.149], [0.0222, -0.15], [0.0255, -0.15], [0.0262, -0.149], [0.0262, -0.13], [R, -0.12], [R, 0.5], [0.0262, 0.504], [0.0262, 0.526], [R - 0.001, 0.53], [0.0205, 0.53], [0.0195, 0.42], [0.0005, 0.42]], y, x, 22);
    const plate = (f, t) => rb(0.116, 0.116, t, 0.007, 0, 0.04, f);
    return { parts: [
      gpart('poly', q.map(tube).concat([rb(0.036, 0.016, 0.4, 0.004, 0, 0.04, 0.16), gripG(0.0, -0.018, -0.134, 0.03), side([[0.266, -0.018], [0.263, -0.126], [0.232, -0.126], [0.232, -0.018]], 0.03, 0.008, null, 0, 2), rb(0.04, 0.014, 0.34, 0.004, 0, -0.019, 0.13)])),
      gpart('metal', [plate(0.44, 0.016), plate(0.17, 0.012), plate(-0.07, 0.014)].concat(q.map(([x, y]) => bandZ(R, 0.486, 0.503, y, 0.005).translate(x, 0, 0)), q.map(([x, y]) => bandZ(R, -0.112, -0.1, y, 0.0045).translate(x, 0, 0)))),
      gpart('steel', q.map(([x, y]) => tubeZ([[0.0055, -0.127], [0.0055, -0.138], [0.0125, -0.1475], [0.0145, -0.1475], [0.0095, -0.136], [0.0095, -0.127]], y, x, 16))),
      gpart('metal', [rb(0.009, 0.024, 0.01, 0.002, 0, 0.1, 0.27), rb(0.009, 0.024, 0.01, 0.002, 0, 0.1, 0.07), rb(0.026, 0.034, 0.065, 0.005, -0.071, 0.076, 0.1), rb(0.016, 0.014, 0.024, 0.002, -0.061, 0.054, 0.1)]),
      gpart('poly', rb(0.016, 0.013, 0.225, 0.005, 0, 0.114, 0.17)),
      gpart('steel', [side([[0.03, -0.022], [0.036, -0.022], [0.032, -0.04], [0.024, -0.052], [0.021, -0.051], [0.026, -0.039]], 0.006, 0.0012), tubeZ([[0.0005, 0.133], [0.009, 0.133], [0.009, 0.138], [0.0005, 0.138]], 0.077, -0.071)]
        .concat([-0.05, 0.05].flatMap((x) => [-0.01, 0.09].map((y) => tubeZ([[0.0005, 0.447], [0.004, 0.447], [0.0032, 0.451], [0.0005, 0.451]], y, x, 6))))),
      // (its sights: a post in an open frame on the front plate, a plate with a hole on the handle)
      gpart('metal', [rb(0.05, 0.012, 0.014, 0.002, 0, 0.102, 0.44)].concat(sPost(0.106, 0.18, 0.44, 0.0034), [rb(0.0034, 0.092, 0.007, 0.001, 0.0225, 0.153, 0.44), rb(0.0034, 0.092, 0.007, 0.001, -0.0225, 0.153, 0.44), rb(0.0484, 0.0034, 0.007, 0.001, 0, 0.2, 0.44), sPeep(0.118, 0.1945, 0.027, 0.18, 0.0108, 0.075)]), 'irons'),
    ].concat(q.map(([x, y]) => gpart('brass', tubeZ([[0.0005, 0.42], [0.018, 0.42], [0.018, 0.455], [0.016, 0.48], [0.01, 0.502], [0.004, 0.512], [0.0005, 0.514]], y, x, 16), 'nose'))), aim: 0.18 };
  };
  // 連続射撃's own (js/weapons.js SNAP; no arm of the shops'): cut short to be fired from the hip. A finned barrel to a great slotted brake, a
  // grip under each hand, a stub of a stock, and its rounds in two clips along its left side ('nose': gone as they are fired, the hindmost first)
  GN.snap = () => {
    const by = 0.034, fins = []; for (let i = 0; i < 8; i++) fins.push(tubeZ([[0.012, 0.215 + i * 0.019], [0.0205, 0.217 + i * 0.019], [0.0215, 0.221 + i * 0.019], [0.0205, 0.225 + i * 0.019], [0.012, 0.227 + i * 0.019]], by, 0, 20));
    const rnd = (f) => { const g = lathe([[0.0005, -0.0265], [0.0056, -0.0265], [0.0058, -0.0245], [0.0046, -0.0235], [0.0046, -0.022], [0.0056, -0.021], [0.0053, 0.006], [0.0036, 0.011], [0.0035, 0.015], [0.0027, 0.021], [0.0012, 0.0265], [0.0005, 0.027]], 12); g.rotateX(HX); g.translate(-0.0345, 0.018, -f); return g; };
    return { parts: [
      gpart('metal', [side([[0.2, 0.05], [0.2, -0.006], [0.185, -0.018], [0.05, -0.024], [-0.1, -0.022], [-0.125, -0.006], [-0.125, 0.036], [-0.1, 0.055], [0.0, 0.062], [0.16, 0.062]], 0.048, 0.006, null, 0, 2), rb(0.016, 0.006, 0.2, 0.0015, 0, 0.064, 0.05),
        tubeZ([[0.0005, 0.19], [0.0135, 0.19], [0.0135, 0.44], [0.0005, 0.44]], by, 0, 20), tubeZ([[0.0005, 0.43], [0.018, 0.43], [0.0225, 0.436], [0.0225, 0.452], [0.0165, 0.454], [0.0165, 0.464], [0.0225, 0.466], [0.0225, 0.482], [0.0165, 0.484], [0.0165, 0.494], [0.0225, 0.496], [0.0225, 0.512], [0.019, 0.517], [0.0095, 0.517], [0.0085, 0.5], [0.0005, 0.5]], by, 0, 22),
        rb(0.007, 0.05, 0.016, 0.002, 0.0168, by, 0.474), rb(0.007, 0.05, 0.016, 0.002, -0.0168, by, 0.474)].concat(fins)),
      gpart('steel', [side([[0.034, -0.02], [0.04, -0.02], [0.036, -0.038], [0.028, -0.05], [0.025, -0.049], [0.03, -0.037]], 0.006, 0.0012), rb(0.009, 0.0035, 0.072, 0.001, 0, -0.058, 0.03), rb(0.009, 0.036, 0.0035, 0.001, 0, -0.04, 0.066), rb(0.0035, 0.053, 0.136, 0.0015, -0.0262, 0.018, 0.045),
        rb(0.004, 0.006, 0.132, 0.0012, -0.0408, 0.005, 0.045), rb(0.004, 0.006, 0.132, 0.0012, -0.0408, 0.0235, 0.045)].concat([-0.021, 0.111].flatMap((f) => [0.005, 0.0235].map((y) => rb(0.016, 0.006, 0.0035, 0.001, -0.0345, y, f))))),
      gpart('poly', [gripG(0.085, -0.018, -0.128, 0.034), gripG(-0.262, -0.014, -0.112, 0.03), side([[0.36, 0.012], [0.36, 0.002], [0.345, -0.016], [0.2, -0.018], [0.2, 0.012]], 0.04, 0.007, null, 0, 2),
        side([[-0.12, 0.04], [-0.12, 0.004], [-0.15, 0.0], [-0.205, -0.05], [-0.232, -0.05], [-0.234, 0.038], [-0.225, 0.044]], 0.032, 0.007, [[[-0.155, 0.024], [-0.157, 0.012], [-0.207, -0.03], [-0.214, -0.03], [-0.214, 0.026]]], 0, 2)]),
      gpart('steel', [rb(0.006, 0.019, 0.085, 0.002, 0.0232, 0.036, 0.05), rodG([0.024, 0.036, -0.03], [0.05, 0.03, -0.026], 0.0042, 10), ball(0.0078, [0.052, 0.0295, -0.0258])], 'bolt'),
    ].concat([0, 1, 2, 3, 4, 5, 6].map((i) => gpart('brass', rnd(0.101 - i * 0.0187), 'nose'))), hold: { muzzle: [0, by, -0.52], fore: [0, -0.055, -0.255], grip: [0, -0.06, 0.085], ejector: [0.03, 0.045, -0.05], y: 0.08 } };
  };
  // the grenade launcher: a short wide barrel, a cylinder of six chambers (it turns), a frame strapped over and under it, a fore grip
  GN.gl = () => {
    const ch = []; for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; for (const y of [-0.0605, 0.0605]) ch.push(Geo.xf(new THREE.CylinderGeometry(0.019, 0.019, 0.004, 14), [Math.cos(a) * 0.042, y, Math.sin(a) * 0.042])); }
    const dr = sec(flower(0.064, 0.006), -0.06, 0.06, 0.004); dr.rotateX(-HX);
    return { drum: { at: [0, 0, -0.03], parts: [{ g: boxUV(dr, 5), m: 'metal' }, { g: boxUV(Geo.merge(ch), 5), m: 'brass' }] }, parts: [
      gpart('metal', [tg('brl', tubeZ([[0.0005, 0.1], [0.03, 0.1], [0.03, 0.36], [0.034, 0.365], [0.034, 0.388], [0.027, 0.39], [0.025, 0.3], [0.0005, 0.3]], 0.03, 0, 20)),
        side([[0.13, 0.0755], [0.13, -0.005], [0.094, -0.005], [0.094, 0.0712], [-0.034, 0.0712], [-0.034, -0.03], [-0.06, -0.04], [-0.15, -0.03], [-0.15, 0.062], [-0.13, 0.0755]], 0.05, 0.002, null, 0, 1),
        rb(0.03, 0.012, 0.14, 0.004, 0, -0.08, 0.03), rb(0.04, 0.085, 0.036, 0.006, 0, -0.045, 0.112), rb(0.04, 0.06, 0.03, 0.006, 0, -0.055, -0.045)]),
      gpart('metal', [tg('fs', rb(0.024, 0.008, 0.02, 0.002, 0, 0.065, 0.374)), rb(0.03, 0.01, 0.02, 0.002, 0, 0.078, -0.1)]),
      // (a post between ears on the barrel; a leaf behind with a hole to look through, cut out under it to be light)
      gpart('steel', tgs('fs', sPost(0.066, 0.102, 0.374, 0.0034, 0.0095)), 'irons'), gpart('metal', sPeep(0.08, 0.1155, 0.026, 0.102, 0.0072, -0.1, [rrect(0, 0.0885, 0.0145, 0.0056, 0.001, 1)]), 'irons'), gpart('steel', [side([[-0.075, -0.04], [-0.081, -0.04], [-0.085, -0.052], [-0.081, -0.062], [-0.078, -0.061], [-0.08, -0.05]], 0.006, 0.0012)]),
      gpart('poly', [gripG(0.12, -0.035, -0.135), stockG(0.15, 0.4, 0.062, -0.04, 'gl'), side([[0.216, 0.003], [0.213, -0.11], [0.185, -0.11], [0.185, 0.003]], 0.03, 0.008, null, 0, 2)]),
    ], aim: 0.102 };
  };
  // the flamethrower: a pipe under a pierced shroud to a flared mouth of brass, the tank slung under it with its valve and bands, a
  // feed line, the pilot's thin pipe
  GN.flame = () => ({ parts: [
    gpart('metal', [side([[0.15, 0.055], [0.15, -0.015], [-0.06, -0.018], [-0.15, -0.015], [-0.15, 0.05], [-0.12, 0.058]], 0.048, 0.006, null, 0, 2),
      tubeZ([[0.0005, 0.15], [0.016, 0.15], [0.016, 0.5], [0.0005, 0.5]], 0.03),
      tubeZ([[0.018, 0.28], [0.026, 0.285], [0.026, 0.31], [0.022, 0.314], [0.022, 0.332], [0.026, 0.336], [0.026, 0.36], [0.022, 0.364], [0.022, 0.382], [0.026, 0.386], [0.026, 0.41], [0.022, 0.414], [0.022, 0.432], [0.026, 0.436], [0.026, 0.465], [0.018, 0.47]], 0.03)]),
    gpart('brass', [tg('muz', tubeZ([[0.016, 0.49], [0.024, 0.492], [0.031, 0.505], [0.034, 0.548], [0.03, 0.55], [0.024, 0.512], [0.016, 0.5]], 0.03, 0, 20)), rodG([0, 0.003, -0.2], [0, 0.0022, -0.487], 0.004, 6), tg('muz', rodG([0, 0.0022, -0.487], [0, 0.002, -0.552], 0.004, 6)), rodG([0, -0.05, -0.29], [0, -0.012, -0.335], 0.006, 6), rodG([0, -0.012, -0.335], [0, 0.012, -0.3], 0.006, 6)]),
    gpart('tank', tubeZ([[0.0005, -0.03], [0.03, -0.028], [0.046, -0.015], [0.05, 0.005], [0.05, 0.235], [0.046, 0.255], [0.03, 0.268], [0.012, 0.272], [0.012, 0.288], [0.0005, 0.288]], -0.07, 0, 22), 'mag', { tank: { r: 0.05, len: 0.3, axis: 'z' } }),
    gpart('metal', [bandZ(0.0495, 0.04, 0.062, -0.07, 0.004), bandZ(0.0495, 0.18, 0.202, -0.07, 0.004), tubeZ([[0.0005, 0.286], [0.017, 0.286], [0.017, 0.296], [0.0005, 0.296]], -0.07)], 'onmag'),
    gpart('poly', [gripG(0.12, -0.03, -0.135), stockG(0.15, 0.4, 0.05, -0.035, 'flame')]),
    // a bead in a hoop over the shroud, a wide notch behind
    gpart('metal', [rb(0.02, 0.012, 0.022, 0.003, 0, 0.059, 0.45), rb(0.03, 0.01, 0.022, 0.003, 0, 0.06, -0.08)]),
    gpart('metal', [sRing(0.0125, 0.0015, 0.094, 0.45), rb(0.0042, 0.02, 0.006, 0.001, 0, 0.0725, 0.45), rb(0.0026, 0.014, 0.004, 0.0006, 0, 0.087, 0.45), sNotch(0.062, 0.0945, 0.03, 0.0046, 0.0085, -0.08)], 'irons'),
    gpart('brass', ball(0.0026, [0, 0.0925, -0.45]), 'irons'),
  ], aim: 0.0945 });
  // the rail gun: two glowing rails under coils between an upper and a lower spar, a body with a toothed rail on top, the cell
  GN.rail = () => {
    const teeth = []; for (let i = 0; i < 9; i++) teeth.push(rb(0.024, 0.004, 0.011, 0.0008, 0, 0.063, -0.06 + i * 0.021));
    const coils = []; for (let i = 0; i < 5; i++) { const c = new THREE.TorusGeometry(0.045, 0.0075, 8, 22); c.translate(0, 0.02, -0.25 - i * 0.08); coils.push(c); }
    const fr = []; for (const f of [0.215, 0.29, 0.37, 0.45, 0.53, 0.61, 0.755]) fr.push(tg(f > 0.7 ? 'fs' : f > 0.6 ? 'brl' : '', sec(rrect(0, 0.02, 0.082, 0.07, 0.016, 3), f - 0.006, f + 0.006, 0.002, [rrect(0, 0.02, 0.066, 0.054, 0.012, 3)])));
    return { parts: [
      gpart('metal', [side([[0.22, 0.06], [0.22, -0.02], [0.1, -0.022], [-0.15, -0.02], [-0.15, 0.05], [-0.1, 0.062]], 0.066, 0.006, null, 0, 2), rb(0.026, 0.006, 0.2, 0.001, 0, 0.0585, 0.025),
        tg('brl', rb(0.03, 0.006, 0.55, 0.002, 0, 0.052, 0.49)), tg('brl', rb(0.03, 0.006, 0.55, 0.002, 0, -0.012, 0.49))].concat(teeth, fr)),
      gpart('glow', tgs('brl', [rb(0.014, 0.024, 0.52, 0.003, 0.025, 0.02, 0.5), rb(0.014, 0.024, 0.52, 0.003, -0.025, 0.02, 0.5)])), gpart('coil', coils),
      gpart('glow', Geo.xf(X.makeRbox(0.04, 0.06, 0.08, 0.008, 1), [0, -0.06, -0.05]), 'mag'),
      gpart('metal', [rb(0.044, 0.008, 0.084, 0.003, 0, -0.092, 0.05), rb(0.044, 0.008, 0.084, 0.003, 0, -0.03, 0.05)], 'onmag'),
      gpart('poly', [gripG(0.1, -0.03, -0.135), stockG(0.15, 0.41, 0.05, -0.045, 'rail')]),
      // a post with a tip that glows as the rails do, between two ears on the last frame; a plate with a hole behind
      gpart('metal', [tg('fs', rb(0.028, 0.01, 0.02, 0.002, 0, 0.058, 0.755)), rb(0.03, 0.008, 0.022, 0.002, 0, 0.0645, -0.088)]),
      gpart('metal', [tg('fs', rb(0.004, 0.032, 0.005, 0.0008, 0, 0.077, 0.755)), tg('fs', rb(0.0036, 0.05, 0.014, 0.0012, 0.0135, 0.086, 0.755)), tg('fs', rb(0.0036, 0.05, 0.014, 0.0012, -0.0135, 0.086, 0.755)), sPeep(0.066, 0.12, 0.024, 0.102, 0.0064, -0.088)], 'irons'),
      gpart('glow', tg('fs', rb(0.004, 0.009, 0.005, 0.0008, 0, 0.0975, 0.755)), 'irons'),
    ], aim: 0.102 };
  };
  // the nailer: a tool's body with a bar to carry it by, a nose with a safety foot, the coil of nails in its drum, an air fitting
  GN.nail = () => {
    const drum = new THREE.CylinderGeometry(0.05, 0.05, 0.03, 22); drum.rotateZ(HX); drum.translate(0, 0, -0.05);
    const hub = new THREE.CylinderGeometry(0.014, 0.014, 0.036, 10); hub.rotateZ(HX); hub.translate(0, 0, -0.05);
    return { parts: [
      gpart('metal', [side([[0.14, 0.066], [0.14, -0.01], [0.1, -0.03], [-0.02, -0.03], [-0.14, -0.02], [-0.14, 0.05], [-0.1, 0.066]], 0.056, 0.012, null, 0, 2),
        rodG([0, 0.06, -0.165], [0, 0.072, -0.165], 0.009), rodG([0, 0.06, 0.055], [0, 0.072, 0.055], 0.009), tubeZ([[0.0005, -0.165], [0.03, -0.165], [0.034, -0.15], [0.03, -0.135], [0.0005, -0.135]], 0.02)]),
      gpart('poly', [rodG([0, 0.072, -0.175], [0, 0.072, 0.065], 0.013, 10), gripG(0.12, -0.03, -0.135)]),
      gpart('steel', [tg('brl', tubeZ([[0.0005, 0.14], [0.016, 0.14], [0.016, 0.16], [0.012, 0.165], [0.012, 0.325], [0.0005, 0.325]], 0.03)), tg('muz', rb(0.01, 0.03, 0.02, 0.003, 0, 0.012, 0.325)), tg('muz', rb(0.022, 0.006, 0.03, 0.002, 0, -0.002, 0.33))]),
      gpart('brass', Geo.xf(new THREE.CylinderGeometry(0.008, 0.01, 0.022, 8), [0, -0.146, 0.132])),
      gpart('metal', drum, 'mag', { tank: { r: 0.05, len: 0.03, axis: 'x' } }), gpart('steel', hub, 'onmag'),
      // (a post and a notch clamped on the two ends of the bar)
      gpart('metal', [rb(0.032, 0.02, 0.016, 0.004, 0, 0.078, 0.166), rb(0.032, 0.02, 0.016, 0.004, 0, 0.078, -0.056)]),
      gpart('steel', sPost(0.086, 0.118, 0.166, 0.0034, 0.0095, 0.003), 'irons'), gpart('metal', sNotch(0.086, 0.1185, 0.028, 0.0038, 0.0085, -0.056), 'irons'),
    ], aim: 0.118 };
  };
  // the harpoon gun: a banded tube, the shaft of the spear out of its mouth (the 'bolt') with a barbed head, a reel of line, a wooden stock
  GN.harpoon = () => {
    const reel = new THREE.CylinderGeometry(0.028, 0.028, 0.026, 16); reel.rotateZ(HX); reel.translate(0, -0.022, -0.1);
    const rope = new THREE.CylinderGeometry(0.022, 0.022, 0.02, 14); rope.rotateZ(HX); rope.translate(0, -0.022, -0.1);
    const head = [spike(0.02, 0.085, [0, 0.03, -0.712], [-HX, 0, 0], 4)]; for (const s of [-1, 1]) head.push(spike(0.007, 0.05, [s * 0.014, 0.03, -0.668], [HX - 0.001, 0, s * 0.42], 4));
    return { parts: [
      gpart('metal', [tubeZ([[0.0005, -0.05], [0.026, -0.05], [0.03, -0.04], [0.03, 0.3]], 0.03, 0, 20), tg('brl', tubeZ([[0.03, 0.3], [0.03, 0.43], [0.034, 0.435], [0.034, 0.452], [0.02, 0.455], [0.018, 0.4], [0.0005, 0.4]], 0.03, 0, 20)), bandZ(0.0298, 0.1, 0.125, 0.03, 0.005), bandZ(0.0298, 0.27, 0.295, 0.03, 0.005), reel]),
      gpart('poly', rope),
      gpart('steel', rodG([0, 0.03, -0.17], [0, 0.03, -0.67], 0.006, 8), 'bolt'),
      gpart('steel', head, 'extra'),
      gpart('wood', buttG('harpoon', [[0.06, 0.004], [0.04, -0.03], [-0.04, -0.035], [-0.062, -0.112], [-0.098, -0.116], [-0.105, -0.05], [-0.16, -0.045], [-0.35, -0.06], [-0.37, -0.055], [-0.37, 0.036], [-0.2, 0.036], [-0.13, 0.02], [-0.05, 0.004]], 0.04, 0.008, null, 0.015, -0.2)),
      gpart('steel', side([[-0.02, -0.034], [-0.014, -0.034], [-0.018, -0.049], [-0.026, -0.06], [-0.03, -0.059], [-0.024, -0.048]], 0.006, 0.0012)),
      // a bead in a hoop near the mouth, a wide V behind with a line of brass up to its foot
      gpart('metal', [tg('fs', rb(0.018, 0.01, 0.022, 0.003, 0, 0.062, 0.405)), rb(0.028, 0.01, 0.024, 0.003, 0, 0.062, -0.02)]),
      gpart('metal', [tg('fs', sRing(0.0125, 0.0015, 0.096, 0.405)), tg('fs', rb(0.0042, 0.02, 0.006, 0.001, 0, 0.0745, 0.405)), tg('fs', rb(0.0026, 0.014, 0.004, 0.0006, 0, 0.089, 0.405)), sNotch(0.064, 0.0965, 0.032, 0.0115, 0.0095, -0.02, true)], 'irons'),
      gpart('brass', [tg('fs', ball(0.0026, [0, 0.0945, -0.405])), rb(0.0014, 0.014, 0.0046, 0.0004, 0, 0.0775, -0.02)], 'irons'),
    ], aim: 0.0965 };
  };
  // the lightning gun: a ribbed insulator, a brass electrode to a glowing ball between its coils, a brass vessel at its side
  GN.tesla = () => {
    const ins = [[0.0005, 0.15]]; for (let i = 0; i < 5; i++) { const f = 0.152 + i * 0.022; ins.push([0.03, f], [0.03, f + 0.01], [0.021, f + 0.014], [0.021, f + 0.019]); } ins.push([0.0005, 0.262]);
    const tco = []; for (let i = 0; i < 3; i++) { const c = new THREE.TorusGeometry(0.04, 0.007, 8, 22); c.translate(0, 0.03, -0.2 - i * 0.07); tco.push(c); }
    return { parts: [
      gpart('coil', tco),
      gpart('metal', [side([[0.15, 0.06], [0.15, -0.02], [-0.15, -0.02], [-0.15, 0.05], [-0.11, 0.062]], 0.056, 0.008, null, 0, 2), rb(0.024, 0.005, 0.18, 0.001, 0, 0.0625, 0.02)]),
      gpart('steel', tubeZ(ins, 0.03, 0, 20)),
      gpart('brass', [tg('brl', tubeZ([[0.0005, 0.25], [0.011, 0.25], [0.011, 0.43], [0.016, 0.436], [0.016, 0.444], [0.0005, 0.444]], 0.03)), rodG([0, 0.076, -0.18], [0, 0.076, -0.36], 0.0035, 6), rodG([0, -0.016, -0.18], [0, -0.016, -0.36], 0.0035, 6),
        rodG([0, 0.076, -0.18], [0, 0.05, -0.16], 0.0035, 6), rodG([0, -0.016, -0.18], [0, 0.01, -0.16], 0.0035, 6)]),
      gpart('glow', tg('muz', ball(0.025, [0, 0.03, -0.46]))),
      // iron sights: a post between two ears clamped to the front of the upper rod, a plate with a ring to look through on the back of
      // the receiver. Their own piece (weapons.js lines the gun up on them and folds them away under an optic); the clamp and foot stay
      gpart('metal', [rb(0.02, 0.008, 0.016, 0.0015, 0, 0.078, 0.36), rb(0.024, 0.006, 0.02, 0.0012, 0, 0.065, -0.08)]),
      gpart('metal', [rb(0.003, 0.012, 0.004, 0.0006, 0, 0.086, 0.36), rb(0.003, 0.016, 0.012, 0.001, -0.008, 0.088, 0.36), rb(0.003, 0.016, 0.012, 0.001, 0.008, 0.088, 0.36),
        Geo.xf(ext(rrect(0, 0.082, 0.02, 0.038, 0.003, 2), 0.004, 0.0006, [circle(0, 0.092, 0.0056, 16)]), [0, 0, 0.08])], 'irons'),
      gpart('brass', tubeZ([[0.0005, -0.082], [0.02, -0.08], [0.03, -0.066], [0.03, 0.028], [0.02, 0.04], [0.008, 0.044], [0.008, 0.056], [0.0005, 0.056]], 0.0, 0.05, 18), 'mag', { tank: { r: 0.03, len: 0.13, axis: 'z' } }),
      gpart('poly', [gripG(0.12, -0.03, -0.135), stockG(0.15, 0.4, 0.05, -0.035, 'tesla')]),
    ] };
  };
  const gnCache = {};
  X.gunParts = function (arch) { if (gnCache[arch] !== undefined) return gnCache[arch]; let r = null; try { r = GN[arch] ? GN[arch]() : null; } catch (e) { console.warn('gfx: no gun', arch, e); r = null; } return (gnCache[arch] = r); };
  // ---- a great pointed vault over a hall: the line of its arch, a rib along that line, the web of the vault between ribs. Half-span a,
  // rise H above the springing; the crown is a point (the two sides meet there at an angle, as two arcs struck from apart do) ----
  const archY = (t, H) => H * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t) * 0.9 + 0.1, 2))) / 0.99499;
  const archLine = (a, H, seg) => { const P = []; for (let i = 0; i <= seg; i++) { const t = -1 + 2 * i / seg; P.push([t * a, archY(t, H)]); } return P; };
  // a rib: the arch's line given a depth (outward, the same all the way) and a width along the hall, its edges taken off
  X.archRib = function (a, H, deep, wide, seg) {
    seg = seg || 30; const inn = archLine(a, H, seg), out = [];
    for (let i = 0; i <= seg; i++) { const q0 = inn[Math.max(0, i - 1)], q1 = inn[Math.min(seg, i + 1)]; let nx = -(q1[1] - q0[1]), ny = q1[0] - q0[0]; const l = Math.hypot(nx, ny) || 1; out.push([inn[i][0] + nx / l * deep, inn[i][1] + ny / l * deep]); }
    const sh = new THREE.Shape(); sh.moveTo(inn[0][0], inn[0][1]); for (let i = 1; i <= seg; i++) sh.lineTo(inn[i][0], inn[i][1]); for (let i = seg; i >= 0; i--) sh.lineTo(out[i][0], out[i][1]); sh.closePath();
    const bv = Math.min(0.07, wide * 0.15), g = new THREE.ExtrudeGeometry(sh, { depth: wide - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 1, curveSegments: 1, steps: 1 });
    g.translate(0, 0, -(wide - bv * 2) / 2);
    return boxUV(g, 0.4);
  };
  // the masonry between an arch and the flat thing it carries (a bridge's deck): the arch's line below, a level line above
  X.archSpandrel = function (a, H, wide, seg) {
    seg = seg || 24; const P = archLine(a, H, seg), sh = new THREE.Shape(); sh.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i <= seg; i++) sh.lineTo(P[i][0], P[i][1]); sh.lineTo(a, H + 0.02); sh.lineTo(-a, H + 0.02); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: wide, bevelEnabled: false, curveSegments: 1, steps: 1 }); g.translate(0, 0, -wide / 2);
    return boxUV(g, 0.4);
  };
  // the web: the arch's line drawn along the hall for a length, seen from below (its other side is never seen)
  X.archWeb = function (a, H, len, seg, uvk) {
    seg = seg || 30; const P = archLine(a, H, seg), pos = [], nor = [], uv = [], idx = [], k = uvk || 0.3; let run = 0;
    for (let i = 0; i <= seg; i++) {
      if (i) run += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const q0 = P[Math.max(0, i - 1)], q1 = P[Math.min(seg, i + 1)]; let nx = q1[1] - q0[1], ny = -(q1[0] - q0[0]); const l = Math.hypot(nx, ny) || 1;
      for (const z of [0, len]) { pos.push(P[i][0], P[i][1], z); nor.push(nx / l, ny / l, 0); uv.push(z * k, run * k); }
    }
    for (let i = 0; i < seg; i++) { const a0 = i * 2, b0 = a0 + 1, c0 = a0 + 2, d0 = a0 + 3; idx.push(a0, c0, b0, b0, c0, d0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  };

  // ---- shapes for the bodies that are not built of blocks (enemies.js), each of unit size like the plain ball, rod or cone it stands
  // in for: a slime sagging onto the floor, a finely turned ball for the great eye, a tapering length of tentacle, a scowl; a toadstool's
  // cap and stalk; a robe hanging in folds ----
  const fgc = {};
  const spl = (pts, n) => new THREE.SplineCurve(pts.map((q) => new THREE.Vector2(q[0], q[1]))).getPoints(n).map((q) => new THREE.Vector2(Math.max(q.x, 0.0005), q.y));
  X.foeGeo = function (name) {
    if (fgc[name]) return fgc[name];
    let g = null;
    if (name === 'slime') g = new THREE.LatheGeometry(spl([[0.0005, -1], [0.86, -1], [1.1, -0.95], [1.13, -0.82], [1.05, -0.6], [1.0, -0.25], [0.96, 0.1], [0.86, 0.42], [0.68, 0.69], [0.44, 0.88], [0.2, 0.975], [0.0005, 1]], 30), 36);
    else if (name === 'ball') g = new THREE.SphereGeometry(1, 36, 24);
    else if (name === 'taper') g = new THREE.CylinderGeometry(1, 0.78, 1, 12, 1);
    else if (name === 'smile') g = new THREE.TorusGeometry(1, 0.17, 6, 14, Math.PI);   // (turned down at the ends: a scowl)
    else if (name === 'cap') {
      // a dome, its rim rolled under, the hollow of the gills beneath (the ball it stands in for was one across about its middle)
      g = new THREE.LatheGeometry(spl([[0.0005, 0.62], [0.3, 0.58], [0.62, 0.42], [0.88, 0.14], [1.0, -0.14], [0.97, -0.3], [0.86, -0.36], [0.7, -0.26], [0.4, -0.16], [0.12, -0.12], [0.0005, -0.12]], 28), 40);
      const ps = g.attributes.position;
      for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), z = ps.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = 1 + 0.035 * Math.sin(a * 5 + 1) * r + 0.02 * Math.sin(a * 11) * r; ps.setX(i, x * k); ps.setZ(i, z * k); if (ps.getY(i) < -0.1 && r > 0.15 && r < 0.9) ps.setY(i, ps.getY(i) + 0.025 * Math.sin(a * 44)); }
      g.computeVertexNormals();
    } else if (name === 'stem') g = new THREE.LatheGeometry(spl([[0.0005, -0.5], [1.15, -0.5], [1.3, -0.4], [1.05, -0.2], [0.82, 0.05], [0.78, 0.18], [1.12, 0.14], [1.16, 0.2], [0.8, 0.27], [0.74, 0.5], [0.0005, 0.5]], 26), 24);   // swollen at the foot, a torn ring two thirds up
    else if (name === 'robe') {
      // narrow at the waist, flaring to the ground, hanging in folds (in place of a cone one across at its foot, one high)
      g = new THREE.LatheGeometry(spl([[0.0005, 0.5], [0.42, 0.5], [0.5, 0.3], [0.62, 0.0], [0.82, -0.3], [1.0, -0.5]], 16), 36);
      const ps = g.attributes.position;
      for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), z = ps.getZ(i), a = Math.atan2(z, x), dn = Math.max(0, 0.5 - ps.getY(i)), k = 1 + (0.09 * Math.sin(a * 9) + 0.05 * Math.sin(a * 4 + 1)) * dn; ps.setX(i, x * k); ps.setZ(i, z * k); }
      g.computeVertexNormals();
    }
    return (fgc[name] = g);
  };

  // ---- what the field foes carry and wear (fieldfoes.js), in metres, as lists of parts { g, m }: m says which of the wearer's
  // materials. A thing held in a hand has its grip at the origin and runs forward (+z, the way a body faces); a thing worn sits about
  // the joint it hangs on ----
  const fpart = (m, list, k) => ({ g: boxUV(Geo.merge(Array.isArray(list) ? list : [list]), k || 2.5), m });
  const toZ = (g) => { g.rotateX(HX); return g; };       // (drawn up the y axis like a hand weapon, then laid forward)
  // a round bar along a line of points, its radius by how far along it (0 to 1). sm: how many points to draw the curve through them
  // with (false: straight from point to point)
  const tubeR = (pts, rf, seg, sm) => {
    const V3 = THREE.Vector3;
    const P = sm === false ? pts.map((p) => new V3(p[0], p[1], p[2])) : new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], p[1], p[2]))).getPoints(sm || pts.length * 4);
    const n = P.length, sg = seg || 8, pos = [], idx = [], t = new V3(), b = new V3(), nn = new V3(); let pb = null;
    for (let i = 0; i < n; i++) {
      t.copy(P[Math.min(i + 1, n - 1)]).sub(P[Math.max(i - 1, 0)]).normalize();
      if (!pb) pb = Math.abs(t.x) < 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0);
      b.copy(pb).addScaledVector(t, -pb.dot(t)).normalize(); pb.copy(b); nn.crossVectors(t, b);
      const r = typeof rf === 'function' ? rf(i / (n - 1)) : rf;
      for (let k = 0; k < sg; k++) { const a = k / sg * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; pos.push(P[i].x + b.x * c + nn.x * s, P[i].y + b.y * c + nn.y * s, P[i].z + b.z * c + nn.z * s); }
    }
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < sg; k++) { const a = i * sg + k, a2 = i * sg + (k + 1) % sg, c = a + sg, c2 = a2 + sg; idx.push(a, a2, c, a2, c2, c); }
    const c0 = pos.length / 3; pos.push(P[0].x, P[0].y, P[0].z, P[n - 1].x, P[n - 1].y, P[n - 1].z);
    for (let k = 0; k < sg; k++) { idx.push(c0, (k + 1) % sg, k); idx.push(c0 + 1, (n - 1) * sg + k, (n - 1) * sg + (k + 1) % sg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  // a sheet hanging from y1 down to y0: its half-width w(v) and where it lies z(x, v, u) at each height (v: 0 at the foot, 1 at the
  // top; u: -1 to 1 across). drop(u): how much higher the foot ends across it (a torn hem). th: a thickness, with a back and a rim
  const sheet = (y0, y1, wf, zf, ny, nx, th, drop) => {
    const pos = [], idx = [], row = nx + 1;
    const lay = (dz) => { for (let j = 0; j <= ny; j++) { const v = j / ny, w = Math.max(wf(v), 0.0004); for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, x = u * w; pos.push(x, y0 + (y1 - y0) * v + (drop ? drop(u) * (1 - v) * (1 - v) : 0), zf(x, v, u) + dz); } } };
    lay(0);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, d, a, d, c); }
    if (th) {
      const o = pos.length / 3; lay(-th);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = o + j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, d, b, a, c, d); }
      const B = []; for (let i = 0; i <= nx; i++) B.push(i); for (let j = 1; j <= ny; j++) B.push(j * row + nx); for (let i = nx - 1; i >= 0; i--) B.push(ny * row + i); for (let j = ny - 1; j >= 1; j--) B.push(j * row);
      for (let k = 0; k < B.length; k++) { const a = B[k], b = B[(k + 1) % B.length]; idx.push(a, o + a, b, b, o + a, o + b); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const GEAR = {}, gearC = {};
  // a hay fork: a haft worn smooth and not quite straight, a socket, three tines drawn out to points
  GEAR.pitchfork = () => {
    const iron = [toZ(hl([[0.0005, 1.12], [0.027, 1.12], [0.025, 1.24], [0.016, 1.29], [0.0005, 1.29]], 1, 1, 10)), toZ(ringY(1.135, 0.027, 0.005))];
    for (const x of [-0.085, 0, 0.085]) iron.push(tubeR([[x * 0.15, 0, 1.26], [x * 0.9, 0, 1.31], [x * 1.1, -0.006, 1.42], [x, -0.03, 1.6 + (x ? 0 : 0.035)]], (t) => 0.0125 - t * 0.0105, 6, 14));
    return [fpart('wood', tubeR([[0, 0.012, -0.42], [0.006, 0, 0], [0, -0.008, 0.6], [-0.004, 0, 1.2]], (t) => 0.021 - t * 0.003, 8, 16), 3), fpart('iron', iron, 4)];
  };
  // a sword for two hands: a long grip bound in hide, a wheel for a pommel, a guard drawn down at its ends, a broad blade with a ridge
  GEAR.greatsword = () => [
    fpart('leather', toZ(hl(wrapPts(-0.2, 0.062, 0.021, 13), 0.86, 1.1)), 6),
    fpart('iron', [toZ(hl([[0.0005, -0.27], [0.024, -0.265], [0.037, -0.24], [0.024, -0.214], [0.0005, -0.2]], 0.62, 1, 14)),
      toZ(side([[0.18, 0.058], [0.192, 0.072], [0.176, 0.094], [0.03, 0.088], [-0.03, 0.088], [-0.176, 0.094], [-0.192, 0.072], [-0.18, 0.058], [-0.02, 0.064], [0.02, 0.064]], 0.028, 0.007)),
      toZ(rbx(0.034, 0.05, 0.05, 0.008, 0, 0.076, 0))], 4),
    fpart('blade', toZ(straight([[0.09, 0.043, 0.043, 0.0115], [0.5, 0.039, 0.039, 0.0108], [0.98, 0.033, 0.033, 0.0092], [1.2, 0.021, 0.021, 0.0062]], [1.32, 0])), 3),
    fpart('dark', toZ(rbx(0.013, 0.62, 0.011, 0.002, 0, 0.43, 0)), 3),
  ];
  // a kite shield: round above, drawn down to a point, bent about the arm; an iron rim, a boss, two bands, nails
  GEAR.kite = () => {
    const Y0 = -0.62, Y1 = 0.4, wf = (v) => v < 0.7 ? 0.3 * Math.pow(v / 0.7, 0.7) : 0.3 * Math.sqrt(1 - Math.pow((v - 0.7) / 0.3, 2) * 0.9), bend = (x) => -1.1 * x * x;
    const rim = [], st = [];
    for (let i = 0; i <= 24; i++) { const v = i / 24; rim.push([wf(v), Y0 + (Y1 - Y0) * v, bend(wf(v)) - 0.015]); }
    for (let i = 24; i >= 0; i--) { const v = i / 24; rim.push([-wf(v), Y0 + (Y1 - Y0) * v, bend(wf(v)) - 0.015]); }
    st.push(tubeR(rim, 0.017, 6, false), ball(0.085, [0, -0.02, 0.0], [1, 1, 0.6]), ball(0.02, [0, -0.02, 0.05]));
    st.push(sheet(-0.55, 0.37, () => 0.024, (x) => bend(x) + 0.007, 8, 2, 0.008), sheet(0.09, 0.145, () => 0.285, (x) => bend(x) + 0.007, 1, 12, 0.008));
    for (const v of [0.22, 0.42, 0.62, 0.8, 0.93]) for (const s of [-1, 1]) { const x = s * (wf(v) - 0.05); st.push(ball(0.012, [x, Y0 + (Y1 - Y0) * v, bend(x) + 0.003])); }
    return [fpart('paint', sheet(Y0, Y1, wf, bend, 18, 12, 0.03), 2.2), fpart('steel', st, 4)];
  };
  // a longbow: a stave thick at the grip and thin at the horns, its ends bent back a little; the grip bound, horn nocks. It stands
  // up the y axis, its belly forward; the string (the wearer's own, it draws it) runs behind it at z = -0.16
  GEAR.longbow = () => {
    const pts = []; for (let i = -10; i <= 10; i++) { const t = i / 10, a = Math.abs(t); pts.push([0, t * 0.78, -0.19 * a * a + (a > 0.8 ? (a - 0.8) * 0.15 : 0)]); }
    return [fpart('wood', tubeR(pts, (t) => 0.008 + 0.015 * Math.pow(Math.sin(Math.PI * t), 0.7), 7, false), 4), fpart('leather', hl(wrapPts(-0.07, 0.07, 0.026, 7), 0.9, 1.05), 6),
      fpart('bone', [ball(0.012, [0, 0.78, -0.16], [0.8, 1.3, 1]), ball(0.012, [0, -0.78, -0.16], [0.8, 1.3, 1])], 4)];
  };
  // a quiver: a case of hide wider at its mouth, bound at the rim, six arrows standing in it, their flights of three vanes
  GEAR.quiver = () => {
    const dk = [], fl = [];
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, r = 0.012 + (i % 3) * 0.013, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8, top = 0.5 + (i % 3) * 0.035;
      dk.push(Geo.rod([x, 0.2, z], [x * 1.6, top, z * 1.6], 0.005, 5));
      for (let k = 0; k < 3; k++) fl.push(Geo.xf(ext([[0.004, 0], [0.028, 0.018], [0.03, 0.1], [0.004, 0.135]], 0.002, 0), [x * 1.5, top - 0.16, z * 1.5], [0, a + k * 2.094, 0]));
    }
    return [fpart('leather', [hl([[0.0005, -0.3], [0.05, -0.3], [0.058, -0.27], [0.066, 0.2], [0.074, 0.24], [0.078, 0.27], [0.068, 0.27], [0.06, 0.22], [0.0005, 0.2]], 1, 0.8, 14),
      Geo.xf(ringY(0.2, 0.068, 0.008), null, null, [1, 1, 0.8]), Geo.xf(ringY(-0.22, 0.058, 0.007), null, null, [1, 1, 0.8])], 5), fpart('dark', dk, 4), fpart('fletch', fl, 6)];
  };
  // a reaping hook: a short haft, a ferrule, a blade that comes round in more than half a ring, its edge inside. Drawn up the y axis
  GEAR.sickle = () => {
    const bl = (t, w) => ({ a: w * 0.45, b: w * 0.55, T: 0.008 - t * 0.003, tb: 0.006 - t * 0.003 });
    return [fpart('wood', hl([[0.0005, -0.13], [0.019, -0.13], [0.0165, -0.02], [0.0185, 0.09], [0.0005, 0.09]], 1, 1, 10), 5),
      fpart('iron', [ringY(0.075, 0.0195, 0.005), cres(7, 0.052, 0.005, 0.075, 1.5, 0.42, 0.085, 0.0, bl)], 5)];
  };
  // a great helm drawn up to a blunt point: a comb over the crown from brow to nape, a band across the sight with two slits in it,
  // breaths pierced in one cheek, a fall of mail from its rim onto the shoulders
  GEAR.helm = () => {
    const prof = [[0.0005, 0.4], [0.035, 0.395], [0.09, 0.36], [0.14, 0.3], [0.17, 0.22], [0.18, 0.14], [0.178, 0.04], [0.17, -0.03], [0.176, -0.05], [0.166, -0.058], [0.0005, -0.058]], ZS = 1.08;
    const rAt = (y) => { for (let i = 0; i + 1 < prof.length; i++) { const a = prof[i], b = prof[i + 1]; if (y <= a[1] && y >= b[1]) return a[0] + (b[0] - a[0]) * (a[1] - y) / (a[1] - b[1] || 1); } return 0.17; };
    const comb = [], inner = [], ys = [-0.05, 0.04, 0.14, 0.22, 0.3, 0.36, 0.395];
    for (const y of ys) { comb.push([rAt(y) * ZS + 0.01, y]); inner.push([rAt(y) * ZS - 0.012, y]); }
    comb.push([0, 0.418]); inner.push([0, 0.39]);
    for (let i = ys.length - 1; i >= 3; i--) { comb.push([-(rAt(ys[i]) * ZS + 0.008), ys[i]]); inner.push([-(rAt(ys[i]) * ZS - 0.012), ys[i]]); }
    const cg = side(comb.concat(inner.reverse()), 0.03, 0.006); cg.rotateY(Math.PI);
    const band = ext(arcRing(0.172, 0.189, -HX - 1.25, -HX + 1.25, 18), 0.05, 0.004); band.rotateX(-HX); band.scale(1, 1, ZS); band.translate(0, 0.165, 0);
    const dk = [];
    for (const s of [-1, 1]) dk.push(rbx(0.066, 0.011, 0.014, 0.002, s * 0.072, 0.168, Math.sqrt(0.189 * 0.189 - 0.072 * 0.072) * ZS - 0.002, [0, s * 0.39, 0]));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = 0.045 + i * 0.028, y = 0.03 + j * 0.028; dk.push(ball(0.0065, [x, y, Math.sqrt(Math.pow(rAt(y), 2) - x * x) * ZS + 0.001])); }
    return [fpart('steel', hl(prof, 1, ZS, 24), 3), fpart('trim', [cg, band, Geo.xf(ringY(-0.045, 0.176, 0.008), null, null, [1, 1, ZS])], 4), fpart('dark', dk, 4),
      fpart('mail', hl([[0.166, -0.04], [0.19, -0.1], [0.228, -0.175], [0.216, -0.185], [0.17, -0.1], [0.15, -0.04]], 1, 1.02, 20), 9)];
  };
  // a cloak from the shoulders to the calf, in folds, its hem torn. It hangs from the origin
  GEAR.cape = () => [fpart('cloth', sheet(-1.0, 0, (v) => 0.36 - v * 0.13, (x, v, u) => -(1 - v) * (1 - v) * 0.16 + Math.sin(u * 8.5 + 0.6) * 0.035 * (1 - v * 0.8) + Math.sin(u * 3.1) * 0.02 * (1 - v), 14, 16, 0,
    (u) => 0.12 * Math.abs(Math.sin(u * 5.3 + 1)) + 0.07 * Math.sin(u * 11) - 0.05), 2)];
  // a rag of a hand's breadth, torn at its foot: what is left of a skirt or a sleeve. It hangs from the origin
  GEAR.tatter = () => [fpart('cloth', sheet(-0.34, 0, (v) => 0.075 - v * 0.02, (x, v, u) => Math.sin(u * 4 + 1) * 0.012 * (1 - v) + (1 - v) * (1 - v) * 0.03, 5, 4, 0, (u) => 0.1 * Math.abs(Math.sin(u * 3.7 + 0.5)) - 0.03), 3)];
  // a ribbon of waterweed, or of wet hair: wavy at its edges, twisting as it hangs. From the origin down
  GEAR.weed = () => [fpart('weed', sheet(-0.6, 0, (v) => 0.004 + 0.024 * Math.sqrt(v) * (0.65 + 0.35 * Math.sin(v * 9)), (x, v) => Math.sin(v * 7) * 0.03 * (1 - v) + x * Math.sin(v * 11) * 0.7, 12, 2, 0), 4)];
  // a wing: the arm of it along the fore edge, long flight feathers fanned from the hand, shorter ones along the forearm, a row of
  // coverts laid over their roots. It reaches out along +x from the origin, its feathers falling to -y
  GEAR.wing = () => {
    const feather = (len, w) => sheet(-len, 0, (v) => w * Math.max(0.24 * v, Math.pow(Math.sin(Math.PI * (1 - v) * 0.96 + 0.04), 0.55)), (x) => -x * x * 5, 6, 2, 0);
    const F = [tubeR([[0, 0, 0], [0.3, 0.12, -0.02], [0.62, 0.1, -0.05], [1.0, -0.03, -0.08]], (t) => 0.032 - t * 0.02, 6, 14)];
    for (let i = 0; i < 8; i++) F.push(Geo.xf(feather(0.6 - i * 0.012, 0.062), [0.6 + i * 0.055, 0.09 - i * 0.017, -0.05 + i * 0.004], [0, 0, 0.12 + i * 0.165]));     // from the hand
    for (let i = 0; i < 7; i++) F.push(Geo.xf(feather(0.44 + i * 0.02, 0.066), [0.07 + i * 0.085, 0.03 + Math.sin(i * 0.5) * 0.07, -0.02 - i * 0.004], [0, 0, -0.1 + i * 0.035]));   // along the forearm
    for (let i = 0; i < 10; i++) F.push(Geo.xf(feather(0.2 + (i % 2) * 0.03, 0.05), [0.05 + i * 0.095, 0.04 + Math.sin(i * 0.36) * 0.08 - (i > 6 ? (i - 6) * 0.03 : 0), 0.004 + i * 0.002], [0, 0, -0.05 + i * 0.07]));   // coverts
    for (let i = 0; i < 8; i++) F.push(Geo.xf(feather(0.1, 0.04), [0.08 + i * 0.11, 0.07 + Math.sin(i * 0.4) * 0.07 - (i > 5 ? (i - 5) * 0.04 : 0), 0.016], [0, 0, i * 0.06]));
    return [fpart('feather', F, 5)];
  };
  // a hat of felt gone shapeless: the crown fallen to one side, the brim rippled and torn away at one place; a cord about it
  GEAR.hat = () => {
    const g = new THREE.LatheGeometry(spl([[0.0005, 0.36], [0.05, 0.34], [0.1, 0.25], [0.16, 0.12], [0.2, 0.03], [0.24, 0.0], [0.42, -0.03], [0.445, -0.045], [0.42, -0.055], [0.2, -0.02], [0.0005, -0.02]], 30), 32);
    const ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) {
      let x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i); const a = Math.atan2(z, x), r = Math.hypot(x, z);
      if (r > 0.22) { const k = (r - 0.22) / 0.22, torn = Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a - 2.2), Math.cos(a - 2.2))) / 0.5); y += k * (0.045 * Math.sin(a * 3 + 1) + 0.025 * Math.sin(a * 7)) - k * k * 0.05; const sh = 1 - torn * 0.55 * k; x *= sh; z *= sh; }
      if (y > 0.1) { const k = (y - 0.1) / 0.26; x += k * k * 0.11; z -= k * k * 0.05; y -= k * k * 0.07; }
      ps.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return [fpart('felt', g, 3), fpart('cord', ringY(0.045, 0.2, 0.012), 6)];
  };
  // two iron bottles side by side on the back, banded and capped; a pipe between their heads, another over the right shoulder
  GEAR.tank = () => {
    const iron = [rbx(0.2, 0.05, 0.02, 0.005, 0, 0.1, 0.1), rbx(0.2, 0.05, 0.02, 0.005, 0, -0.14, 0.1)], brass = [];
    for (const s of [-1, 1]) {
      iron.push(Geo.xf(hl([[0.0005, -0.3], [0.07, -0.29], [0.105, -0.25], [0.11, -0.2], [0.11, 0.2], [0.1, 0.26], [0.06, 0.3], [0.03, 0.31], [0.03, 0.35], [0.0005, 0.35]], 1, 1, 14), [s * 0.118, 0, 0]));
      for (const y of [-0.17, 0.02, 0.2]) brass.push(Geo.xf(ringY(y, 0.111, 0.008), [s * 0.118, 0, 0]));
      brass.push(Geo.xf(hl([[0.0005, 0.35], [0.036, 0.35], [0.036, 0.375], [0.0005, 0.38]], 1, 1, 10), [s * 0.118, 0, 0]));
    }
    brass.push(tubeR([[-0.118, 0.37, 0], [-0.08, 0.47, 0.02], [0.08, 0.47, 0.02], [0.118, 0.37, 0]], 0.014, 6, 12), tubeR([[0.118, 0.37, 0], [0.2, 0.48, 0.1], [0.28, 0.45, 0.27], [0.31, 0.27, 0.32]], 0.016, 6, 14));
    return [fpart('iron', iron, 3), fpart('brass', brass, 4)];
  };
  // a fire-pipe: a tube with a bound grip, two collars, a bell at its mouth, a thin pilot pipe laid along it. Forward from the grip
  GEAR.nozzle = () => [
    fpart('iron', [toZ(hl([[0.0005, -0.1], [0.02, -0.1], [0.02, 0.5], [0.026, 0.51], [0.03, 0.56], [0.05, 0.64], [0.056, 0.665], [0.047, 0.665], [0.024, 0.575], [0.0005, 0.565]], 1, 1, 14)),
      toZ(ringY(0.16, 0.021, 0.006)), toZ(ringY(0.42, 0.021, 0.006)), tubeR([[0, 0.03, 0.12], [0, 0.045, 0.3], [0, 0.05, 0.5], [0, 0.066, 0.66]], 0.007, 5, 10), rbx(0.012, 0.06, 0.012, 0.003, 0, 0.05, 0.16)], 4),
    fpart('leather', toZ(hl(wrapPts(-0.075, 0.075, 0.027, 7))), 6),
  ];
  // a smith's face: a hood of hide over the skull and neck, an iron plate before the face bent round it, nailed at its edge
  GEAR.smithmask = () => {
    const zf = (x) => Math.sqrt(0.2 * 0.2 - x * x) - 0.022, wf = (v) => 0.105 + 0.03 * Math.sin(v * Math.PI) - (v < 0.25 ? (0.25 - v) * 0.16 : 0), iron = [sheet(-0.075, 0.26, wf, zf, 10, 8, 0.012)];
    for (const v of [0.12, 0.5, 0.9]) for (const s of [-1, 1]) { const x = s * (wf(v) - 0.016); iron.push(ball(0.008, [x, -0.075 + 0.335 * v, zf(x) + 0.001])); }
    iron.push(sheet(0.06, 0.14, () => 0.012, (x) => zf(x) + 0.006, 2, 1, 0.006));    // a ridge down the nose
    return [fpart('iron', iron, 4), fpart('leather', [hl([[0.0005, 0.335], [0.07, 0.325], [0.13, 0.285], [0.168, 0.22], [0.178, 0.14], [0.172, 0.04], [0.15, -0.04], [0.16, -0.1], [0.2, -0.15], [0.19, -0.16], [0.12, -0.08], [0.0005, -0.06]], 1, 1.06, 18)], 4)];
  };
  // a smith's apron: a bib over the chest, a broad skirt of hide over the belly to below the knee, a strap about the neck and one
  // about the waist, a hammer hung from it. About the spine's foot
  GEAR.apron = () => {
    const prof = [[0.5, 0.225], [0.34, 0.29], [0.2, 0.35], [0.02, 0.335], [-0.2, 0.255], [-0.56, 0.22]];     // [height, how far forward the body's front is there]
    const fz = (y) => { for (let i = 0; i + 1 < prof.length; i++) { const a = prof[i], b = prof[i + 1]; if (y <= a[0] && y >= b[0]) { const t = (a[0] - y) / (a[0] - b[0]); return a[1] + (b[1] - a[1]) * (t * t * (3 - 2 * t)); } } return 0.22; };
    const Y0 = -0.56, Y1 = 0.5, wf = (v) => v > 0.72 ? 0.125 + (1 - v) * 0.1 : v > 0.62 ? 0.153 + (0.72 - v) * 1.2 : 0.273 + (0.62 - v) * 0.06;
    const zf = (x, v) => fz(Y0 + (Y1 - Y0) * v) - x * x * (1.2 + 0.7 * Math.min(1, Math.max(0, (v - 0.2) / 0.2))) + Math.sin(x * 22) * 0.008 * Math.max(0, 0.5 - v);
    const lea = [sheet(Y0, Y1, wf, zf, 18, 10, 0.014, (u) => 0.03 * Math.sin(u * 4 + 1))];
    lea.push(tubeR([[0.12, 0.5, 0.19], [0.15, 0.62, 0.06], [0.1, 0.66, -0.08], [0, 0.65, -0.12], [-0.1, 0.66, -0.08], [-0.15, 0.62, 0.06], [-0.12, 0.5, 0.19]], 0.011, 5, 24));
    const belt = [[0.275, 0.14, 0.2]]; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI; belt.push([Math.cos(a) * 0.3, 0.14, 0.05 - Math.sin(a) * 0.24]); } belt.push([-0.275, 0.14, 0.2]);
    lea.push(tubeR(belt, 0.013, 5, false));
    const iron = [ball(0.011, [0.105, 0.47, zf(0.105, 0.97) + 0.002]), ball(0.011, [-0.105, 0.47, zf(-0.105, 0.97) + 0.002]), rbx(0.05, 0.05, 0.11, 0.008, -0.27, -0.12, -0.12)];
    return [fpart('leather', lea, 3), fpart('iron', iron, 4), fpart('wood', tubeR([[-0.27, 0.15, -0.12], [-0.27, -0.12, -0.12]], 0.013, 6, false), 4)];
  };
  // a pike: a long ash haft, a shoe at its foot, a socket and a bar under a leaf of a head, a rag of a pennon
  GEAR.pike = () => [
    fpart('wood', tubeR([[0, 0.004, -0.75], [0.004, 0, 0], [0, -0.004, 0.9], [0, 0, 1.72]], (t) => 0.019 - t * 0.003, 8, 14), 3),
    fpart('iron', [toZ(hl([[0.0005, 1.66], [0.022, 1.66], [0.02, 1.78], [0.012, 1.84], [0.0005, 1.84]], 1, 1, 10)), toZ(spike(0.018, 0.09, [0, -0.79, 0], [Math.PI, 0, 0], 8)), toZ(rbx(0.012, 0.014, 0.13, 0.004, 0, 1.8, 0))], 4),
    fpart('blade', toZ(straight([[1.83, 0.012, 0.012, 0.011], [1.9, 0.03, 0.03, 0.012], [2.02, 0.024, 0.024, 0.0095], [2.16, 0.011, 0.011, 0.006]], [2.24, 0])), 3),
    fpart('cloth', Geo.xf(sheet(-0.34, 0, (v) => 0.075 - v * 0.02, (x, v, u) => Math.sin(u * 4 + 1) * 0.012 * (1 - v), 5, 4, 0, (u) => 0.1 * Math.abs(Math.sin(u * 3.7 + 0.5)) - 0.03), [0, -0.02, 1.6], [0, HX, 0]), 6),
  ];
  // a miner's pick: a short haft, a head drawn out to a point both ways in a bow
  GEAR.pick = () => [
    fpart('wood', tubeR([[0, 0, -0.3], [0.003, 0, 0.2], [0, 0, 0.62]], (t) => 0.02 - t * 0.002, 8, 8), 3),
    fpart('iron', [tubeR([[0, -0.3, 0.5], [0, -0.15, 0.585], [0, 0, 0.61], [0, 0.15, 0.585], [0, 0.3, 0.5]], (t) => 0.007 + 0.019 * Math.sin(Math.PI * t), 6, 16), toZ(rbx(0.05, 0.07, 0.06, 0.01, 0, 0.61, 0))], 4),
  ];
  // a kettle hat: a round skull of iron with a broad brim, over a coif of mail that falls on the shoulders
  GEAR.kettle = () => [
    fpart('steel', [hl([[0.0005, 0.335], [0.06, 0.325], [0.12, 0.285], [0.16, 0.215], [0.172, 0.15], [0.176, 0.13], [0.245, 0.082], [0.25, 0.07], [0.24, 0.062], [0.17, 0.1], [0.0005, 0.1]], 1, 1.08, 24),
      Geo.xf(side([[0.19, 0.13], [0.18, 0.22], [0.13, 0.3], [0, 0.345], [-0.13, 0.3], [-0.18, 0.22], [-0.19, 0.13], [-0.17, 0.13], [-0.16, 0.21], [-0.12, 0.28], [0, 0.32], [0.12, 0.28], [0.16, 0.21], [0.17, 0.13]], 0.022, 0.005))], 3),
    fpart('mail', hl([[0.0005, 0.3], [0.1, 0.27], [0.158, 0.18], [0.166, 0.08], [0.152, -0.02], [0.162, -0.06], [0.2, -0.12], [0.238, -0.175], [0.226, -0.185], [0.0005, -0.16]], 1, 1.03, 20), 9),
  ];
  // a staff, up the y axis from the hand: a crooked length of wood, three claws of bone at its head closed about a light (the light
  // is the bearer's: a ball 0.12 in radius at y 1.2)
  GEAR.staff = () => {
    const claws = []; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4, c = Math.cos(a), sn = Math.sin(a); claws.push(tubeR([[c * 0.02, 1.02, sn * 0.02], [c * 0.13, 1.1, sn * 0.13], [c * 0.16, 1.22, sn * 0.16], [c * 0.09, 1.34, sn * 0.09]], (t) => 0.018 - t * 0.014, 5, 10)); }
    return [fpart('wood', [tubeR([[0.01, -0.64, 0], [-0.012, -0.2, 0.01], [0.014, 0.3, -0.008], [-0.008, 0.75, 0.006], [0, 1.04, 0]], (t) => 0.026 - t * 0.006, 7, 20), ball(0.036, [0, 1.03, 0], [1, 0.8, 1])], 4),
      fpart('bone', claws.concat([ringY(0.5, 0.027, 0.006), ringY(0.54, 0.027, 0.006)]), 5)];
  };
  // a cleaver, forward from the hand: a short grip, a broad blade with a thick back, a hole at its end, its edge notched
  GEAR.cleaver = () => [
    fpart('wood', toZ(hl(wrapPts(-0.07, 0.07, 0.02, 6), 0.85, 1.1)), 6),
    fpart('blade', Geo.xf(ext([[0.06, 0.2], [0.5, 0.21], [0.52, 0.17], [0.5, -0.03], [0.44, -0.05], [0.4, -0.035], [0.3, -0.055], [0.24, -0.04], [0.12, -0.05], [0.06, -0.02]], 0.014, 0.005, [arcPts(0.45, 0.15, 0.022, 0, Math.PI * 2, 10).slice(1)]), null, [0, -HX, 0]), 4),
    fpart('dark', [rbx(0.02, 0.05, 0.03, 0.005, 0, 0.08, 0.07)], 4),
  ];
  // a wing of skin, one long: an arm to the wrist, four long fingers fanned from it with the web between them, cut in scallops
  // along its edge, a web from the last finger back to the flank, a hooked thumb. It reaches out along +x, the web falls to -z
  GEAR.batwing = () => {
    const W = [0.6, 0.42, -0.05], sh = [0, 0, 0], el = [0.34, 0.2, 0.02], tips = [[1.0, 0.58, -0.12], [1.02, 0.12, -0.42], [0.82, -0.22, -0.62], [0.52, -0.38, -0.7], [0.06, -0.26, -0.5]];
    const bone = [tubeR([sh, el, W], (t) => 0.034 - t * 0.012, 6, 10), ball(0.036, el), ball(0.03, W), spike(0.014, 0.1, [W[0] + 0.02, W[1] + 0.07, W[2] + 0.02], [0.2, 0, -0.4], 5)];
    for (let i = 0; i < 4; i++) { const t = tips[i], m = [(W[0] + t[0]) / 2 + 0.02, (W[1] + t[1]) / 2 + 0.03, (W[2] + t[2]) / 2]; bone.push(tubeR([W, m, t], (k) => 0.018 - k * 0.014, 5, 10)); }
    const pos = [], tri = (a, b, c) => pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    for (let i = 0; i < 4; i++) {   // (between each finger and the next - the last web runs to the flank - in strips, its edge drawn in toward the wrist)
      const A = tips[i], Bt = tips[i + 1], root = i === 3 ? lerp(sh, W, 0.25) : W, n = 5;
      const edge = (k) => { const p = lerp(A, Bt, k), dip = Math.sin(Math.PI * k) * 0.2; return lerp(p, root, dip); };
      for (let j = 0; j < n; j++) { const e0 = edge(j / n), e1 = edge((j + 1) / n); tri(root, e0, e1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return [fpart('bone', bone, 4), { g: boxUV(Geo.merge([g]), 3), m: 'skin' }];
  };
  // a headsman's axe at a giant's measure, forward from the fist: a haft bound with hide at the grip, a socket with langets, a
  // broad bearded blade drawn to a long edge, a spike behind it
  GEAR.headaxe = () => [
    fpart('wood', tubeR([[0, 0.02, -0.7], [0.01, 0, 0.6], [0, -0.01, 1.8], [0, 0, 2.75]], (t) => 0.095 - t * 0.02, 8, 16), 1.5),
    fpart('leather', [toZ(hl(wrapPts(-0.35, 0.35, 0.105, 9), 1, 1))], 3),
    fpart('iron', [toZ(hl([[0.0005, 2.05], [0.11, 2.05], [0.105, 2.75], [0.07, 2.84], [0.0005, 2.84]], 1, 1, 10)), toZ(rbx(0.04, 0.7, 0.06, 0.01, 0.1, 1.7, 0)), toZ(rbx(0.04, 0.7, 0.06, 0.01, -0.1, 1.7, 0)), toZ(spike(0.07, 0.5, [0, 2.4, 0.3], [HX, 0, 0], 4))], 1.5),
    fpart('blade', Geo.xf(ext([[2.1, 0.08], [2.7, 0.08], [2.95, 0.5], [3.02, 1.05], [2.6, 1.3], [2.0, 1.36], [1.55, 1.2], [1.35, 0.95], [1.9, 0.8], [2.0, 0.45]], 0.07, 0.03), null, [0, -HX, 0]), 1.5),
  ];
  // ---- the great worm (bosses.js Wyrm), at its own measure: the head some three metres through, forward along +z, the jaw's hinge
  // at (0, -0.5, 0.5). A skull drawn out into a snout with a hook at its end, a ridge over each eye and one down the middle, plates
  // of the neck each over the next, a flat roof to the mouth; teeth of unequal length along the lips, long ones in front; horns
  // swept back from behind the eyes. The jaw: two bones and a chin, flat above, a trough for the tongue. A ring of the body: a
  // barrel with a collar at its hinder edge, a spine on its back with a smaller one each side, a paler belly.
  const wyTeeth = (list, up) => list.map(([x, z, h, r]) => spike(r, h, [x, up ? 0.02 + h / 2 : -0.45 - h / 2, z], [up ? 0 : Math.PI, 0, (up ? -1 : 1) * Math.sign(x) * 0.16], 5));
  GEAR.wyrmhead = () => {
    const S = X.S, sm = S.smin;
    const fn = (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 0.2, -0.3, 1.45, 1.15, 1.6);
      d = sm(d, S.cone(x, y, z, 0, 0.25, 0.5, 0, 0.02, 2.45, 1.05, 0.5), 0.35);
      d = sm(d, S.cap(ax, y, z, 0.92, 0.95, 0.2, 0.62, 0.72, 1.9, 0.26), 0.22);
      d = sm(d, S.cap(x, y, z, 0, 1.25, -1.0, 0, 0.55, 2.2, 0.15), 0.2);
      d = sm(d, S.cone(x, y, z, 0, 0.05, 2.4, 0, -0.6, 2.85, 0.42, 0.06), 0.18);
      for (let i = 0; i < 3; i++) d = sm(d, S.tor(x, y, z, 0, 0.2, -0.7 - i * 0.5, 0, -0.243, 0.97, 1.4 - i * 0.05, 0.25 - i * 0.03), 0.14);
      d = S.cut(d, S.sph(ax, y, z, 1.05, 0.55, 1.25, 0.27), 0.09);
      d = S.cut(d, S.box(x, y, z, 0, -1.45, 1.3, 2.3, 1.0, 1.9, 0.1), 0.14);
      d = S.cut(d, S.cap(ax, y, z, 0.24, 0.2, 2.15, 0.36, 0.3, 1.9, 0.065), 0.04);
      return d + Math.sin(x * 5.1 + z * 2.3) * Math.sin(y * 6.3 - z * 3.1) * 0.022;
    };
    const up = [], w = (z) => 1.05 - (z - 0.5) * 0.28;
    [[0.7, 0.5], [1.1, 0.7], [1.5, 0.46], [1.9, 0.6], [2.25, 0.4]].forEach(([z, h]) => { for (const s of [-1, 1]) up.push([s * (w(z) - 0.08), z, h, 0.11]); });
    for (const s of [-1, 1]) up.push([s * 0.2, 2.52, 0.52, 0.1]);
    const horns = [];
    for (const s of [-1, 1]) for (const [a, b, c, r] of [[[0.75, 1.0, -0.4], [1.0, 1.5, -1.0], [1.05, 1.75, -1.75], 0.19], [[1.1, 0.6, -0.7], [1.5, 0.95, -1.3], [1.6, 1.05, -2.0], 0.17], [[1.2, 0.05, -0.8], [1.6, 0.15, -1.4], [1.7, 0.1, -2.0], 0.15]])
      horns.push(tubeR([[s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], [s * c[0], c[1], c[2]]], (t) => r * (1 - t) + 0.02, 6, 9));
    return [fpart('skin', [S.mesh(fn, [-1.8, -0.75, -2.3], [1.8, 1.75, 3.0], 0.085)], 0.6), fpart('tooth', wyTeeth(up, false), 2), fpart('bone', horns, 1.5),
      fpart('eye', [ball(0.1, [0.98, 0.56, 1.3]), ball(0.1, [-0.98, 0.56, 1.3]), ball(0.065, [0.96, 0.8, 0.72]), ball(0.065, [-0.96, 0.8, 0.72])], 2), fpart('maw', [ball(1, [0, -0.47, 1.0], [0.85, 0.04, 1.5])], 1)];
  };
  GEAR.wyrmjaw = () => {
    const S = X.S, sm = S.smin;
    const fn = (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.cone(x, y, z, 0, -0.25, -0.3, 0, -0.18, 2.0, 0.95, 0.42);
      d = sm(d, S.cap(ax, y, z, 0.85, -0.1, -0.6, 0.5, -0.1, 1.5, 0.26), 0.2);
      d = sm(d, S.sph(x, y, z, 0, -0.22, 2.0, 0.4), 0.2);
      d = S.cut(d, S.box(x, y, z, 0, 1.05, 0.8, 2.0, 1.0, 2.2, 0.08), 0.12);
      d = S.cut(d, S.cap(x, y, z, 0, 0.15, -0.2, 0, 0.12, 1.5, 0.3), 0.14);
      return d + Math.sin(x * 5.3 + z * 2.1) * Math.sin(y * 6.1 + z * 2.7) * 0.02;
    };
    const lo = [], w = (z) => 0.92 - (z + 0.3) * 0.22;
    [[0.2, 0.42], [0.7, 0.58], [1.2, 0.4], [1.65, 0.5]].forEach(([z, h]) => { for (const s of [-1, 1]) lo.push([s * (w(z) - 0.2), z, h, 0.1]); });
    for (const s of [-1, 1]) lo.push([s * 0.17, 2.08, 0.42, 0.09]);
    return [fpart('belly', [S.mesh(fn, [-1.3, -1.35, -1.05], [1.3, 0.25, 2.55], 0.085)], 0.6), fpart('tooth', wyTeeth(lo, true), 2), fpart('maw', [ball(1, [0, 0.03, 0.8], [0.66, 0.04, 1.25])], 1)];
  };
  GEAR.wyrmseg = () => {
    const sp = [tubeR([[0, 0.95, 0.1], [0, 1.5, 0.3], [0, 1.85, 0.75]], (t) => 0.16 * (1 - t) + 0.015, 6, 8)];
    for (const s of [-1, 1]) sp.push(tubeR([[s * 0.55, 0.8, 0.1], [s * 0.85, 1.15, 0.25], [s * 0.95, 1.3, 0.6]], (t) => 0.1 * (1 - t) + 0.012, 5, 7));
    return [fpart('skin', [lathe([[0.6, -1.05], [0.9, -0.9], [1.0, -0.45], [1.02, 0.0], [1.0, 0.35], [0.94, 0.62], [1.06, 0.68], [1.07, 0.82], [0.86, 0.98], [0.55, 1.08]], 22)], 0.7),
      fpart('bone', sp, 1.5), fpart('belly', [ball(1, [0, -0.6, 0], [0.68, 0.44, 0.84])], 0.7)];
  };
  // ---- the brood mother (bosses.js BroodMother), at its own measure: the abdomen an egg with grooves across its back and
  // spinnerets behind, drawn in to the waist in front; the fore-body a low carapace with a pit in its middle, the head rising before
  // it, the roots of the fangs under that; eight eyes, two of them large; a fang that curves in; legs in two lengths, each thick at
  // its root and drawn to a point, with the swell of a joint and a few bristles.
  GEAR.broodabd = () => {
    const S = X.S, sm = S.smin, ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const fn = (x, y, z) => {
      let d = S.ell(x, y, z, 0, 0, 0, 2.0, 1.7, 2.4);
      d = sm(d, S.cone(x, y, z, 0, -0.5, -2.1, 0, -0.95, -2.9, 0.5, 0.12), 0.3);
      d = sm(d, S.cone(x, y, z, 0, -0.15, 1.9, 0, -0.4, 2.65, 0.75, 0.38), 0.3);
      let g = 0; for (const zi of [-1.35, -0.55, 0.25, 1.05]) g += Math.exp(-(z - zi) * (z - zi) / 0.018);
      return d + g * 0.07 * ss(-0.5, 0.5, y) + Math.sin(x * 4.3 + z * 3.1) * Math.sin(y * 5.1 - z * 2.3) * 0.025;
    };
    return [fpart('chit', [S.mesh(fn, [-2.25, -2.0, -3.1], [2.25, 1.95, 2.9], 0.11)], 0.5)];
  };
  GEAR.broodceph = () => {
    const S = X.S, sm = S.smin;
    const fn = (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, -0.05, -0.1, 1.3, 0.85, 1.4);
      d = sm(d, S.ell(x, y, z, 0, 0.3, 0.75, 0.75, 0.6, 0.7), 0.3);
      d = S.cut(d, S.ell(x, y, z, 0, 0.98, -0.35, 0.3, 0.25, 0.5), 0.2);
      d = sm(d, S.cap(ax, y, z, 0.36, -0.3, 1.0, 0.36, -0.78, 1.36, 0.3), 0.15);
      for (let i = 0; i < 4; i++) d = sm(d, S.sph(ax, y, z, 1.0, -0.2, 0.75 - i * 0.6, 0.3), 0.14);   // the hips
      return d + Math.sin(x * 6.1 + z * 4.3) * Math.sin(y * 7.3 - z * 3.7) * 0.015;
    };
    const eyes = []; for (const s of [-1, 1]) { eyes.push(ball(0.12, [s * 0.2, 0.52, 1.36])); eyes.push(ball(0.075, [s * 0.47, 0.5, 1.2])); eyes.push(ball(0.07, [s * 0.36, 0.76, 1.12])); eyes.push(ball(0.06, [s * 0.14, 0.82, 1.14])); }
    return [fpart('chit', [S.mesh(fn, [-1.5, -1.2, -1.6], [1.5, 1.05, 1.75], 0.075)], 0.7), fpart('eye', eyes, 2)];
  };
  GEAR.broodfang = () => [fpart('chit', [tubeR([[0, 0.0, 0.2], [0, -0.5, 0.42], [0, -0.95, 0.2], [0, -1.15, -0.1]], (t) => 0.17 * (1 - t) + 0.02, 7, 12)], 1.5)];
  GEAR.broodleg1 = () => {
    const br = []; for (let i = 0; i < 5; i++) br.push(spike(0.025, 0.3, [0.5 + i * 0.42, 0.24 - i * 0.012, (i % 2 ? 0.08 : -0.08)], [0.3 * (i % 2 ? 1 : -1), 0, -0.5], 4));
    return [fpart('chit', [tubeR([[0, 0, 0], [0.9, 0.12, 0], [1.8, 0.07, 0], [2.4, 0, 0]], (t) => 0.27 - t * 0.1, 8, 12), ball(0.24, [2.4, 0, 0]), ball(0.3, [0, 0, 0])].concat(br), 1.2)];
  };
  GEAR.broodleg2 = () => {
    const br = []; for (let i = 0; i < 6; i++) br.push(spike(0.02, 0.26, [0.4 + i * 0.4, 0.16 - i * 0.018, (i % 2 ? 0.06 : -0.06)], [0.3 * (i % 2 ? 1 : -1), 0, -0.5], 4));
    return [fpart('chit', [tubeR([[0, 0, 0], [1.2, -0.1, 0], [2.4, -0.04, 0], [3.0, 0.06, 0]], (t) => 0.17 - t * 0.14, 7, 14), ball(0.14, [1.5, -0.09, 0])].concat(br), 1.2)];
  };
  // ---- what flies: a rocket, a launcher's shell, an arrow or bolt, a nail, a harpoon, a thrown spear, a boulder (combat.js, the
  // models of the shots). Forward is -z, at their own measure, about where their middles were. [{ g, m }]: m names one of the world's
  // materials (iron, brass, woodDark, cloth2, rock)
  const SHOT = {}, shotC = {};
  const vane = (w, h, len, y, z, a) => { const g = new THREE.BoxGeometry(w, h, len); g.translate(0, y, z); g.rotateZ(a); return g; };
  SHOT.rocket = () => {
    const fins = []; for (let i = 0; i < 4; i++) fins.push(vane(0.004, 0.075, 0.13, 0.072, 0.26, i * Math.PI / 2));
    return [{ g: Geo.merge([lathe([[0.0005, -0.34], [0.03, -0.34], [0.043, -0.3], [0.03, -0.27], [0.045, -0.24], [0.045, 0.24], [0.041, 0.36], [0.03, 0.45], [0.014, 0.5], [0.0005, 0.515]], 16)].concat(fins)), m: 'iron' },
      { g: Geo.merge([lathe([[0.0465, 0.2], [0.0465, 0.235], [0.045, 0.235], [0.045, 0.2]], 16), lathe([[0.0465, -0.2], [0.0465, -0.17], [0.045, -0.17], [0.045, -0.2]], 16)]), m: 'brass' }];
  };
  SHOT.grenade = () => [{ g: lathe([[0.0005, -0.105], [0.046, -0.105], [0.05, -0.09], [0.05, 0.01], [0.044, 0.06], [0.028, 0.1], [0.0005, 0.118]], 14), m: 'iron' }, { g: lathe([[0.052, -0.09], [0.052, -0.06], [0.05, -0.06], [0.05, -0.09]], 14), m: 'brass' }];
  SHOT.arrow = () => {
    const head = new THREE.ConeGeometry(0.02, 0.09, 4); head.rotateY(Math.PI / 4); head.scale(1, 1, 0.22); head.rotateX(-Math.PI / 2); head.translate(0, 0, -0.39);
    const vs = []; for (let i = 0; i < 3; i++) vs.push(vane(0.0018, 0.03, 0.11, 0.021, 0.27, i * Math.PI * 2 / 3));
    return [{ g: lathe([[0.0005, -0.35], [0.0065, -0.35], [0.0065, 0.345], [0.0005, 0.345]], 7), m: 'woodDark' }, { g: Geo.merge([head, lathe([[0.008, 0.3], [0.008, 0.345], [0.0065, 0.345], [0.0065, 0.3]], 7)]), m: 'iron' }, { g: Geo.merge(vs), m: 'cloth2' }];
  };
  SHOT.bolt = SHOT.arrow;
  SHOT.nail = () => [{ g: lathe([[0.0005, -0.062], [0.0105, -0.062], [0.0105, -0.056], [0.0042, -0.054], [0.0042, 0.04], [0.0005, 0.062]], 6), m: 'iron' }];
  SHOT.harpoon = () => {
    const barbs = []; for (const sgn of [-1, 1]) { const b = new THREE.ConeGeometry(0.012, 0.16, 4); b.rotateX(Math.PI / 2 + sgn * 0.0); b.rotateY(sgn * 0.42); b.translate(sgn * 0.035, 0, -0.5); barbs.push(b); }
    return [{ g: Geo.merge([lathe([[0.0005, -0.5], [0.011, -0.5], [0.011, 0.5], [0.019, 0.52], [0.012, 0.58], [0.0005, 0.66]], 8)].concat(barbs)), m: 'iron' }];
  };
  SHOT.spear = () => {
    const blade = lathe([[0.016, 0.88], [0.022, 0.9], [0.05, 1.02], [0.036, 1.14], [0.012, 1.25], [0.0005, 1.29]], 10); blade.scale(1, 0.26, 1);
    return [{ g: lathe([[0.0005, -0.9], [0.013, -0.9], [0.015, 0.0], [0.013, 0.9], [0.0005, 0.9]], 8), m: 'woodDark' }, { g: Geo.merge([blade, lathe([[0.018, 0.78], [0.02, 0.9], [0.013, 0.9], [0.013, 0.78]], 8), lathe([[0.0005, -0.96], [0.012, -0.93], [0.016, -0.9], [0.016, -0.84], [0.013, -0.84]], 8)]), m: 'iron' }];
  };
  SHOT.boulder = () => {
    const g = new THREE.IcosahedronGeometry(1, 2), ps = g.attributes.position, h = (x, y, z) => { const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return n - Math.floor(n); };
    const q = (v) => Math.round(v * 2.2) / 2.2;   // (broken in flats: corners that lie near one another are pushed alike)
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), f = 0.8 + 0.34 * h(q(x), q(y), q(z)) + 0.06 * h(x * 9, y * 9, z * 9); ps.setXYZ(i, x * f * 0.6, y * f * 0.55, z * f * 0.6); }
    g.computeVertexNormals(); return [{ g: boxUV(g, 1.2), m: 'rock' }];
  };
  // the ice spear (the skill's, the frost guardian's volleys and shards): a six-sided crystal, a sharp point ahead (-z) thickening
  // toward a back broken off like ice, its faces flat (no rounding: a crystal's faces); its six faces of unlike widths, as grown. A few
  // small spurs of ice grown out of its shaft, leaning back. [body + spurs, core]: the core a thin crystal inside, white, seen through
  const iceCrystal = (rings, k, a, back, back2) => {
    const P = [], tri = (p, q, s) => P.push(p[0], p[1], p[2], q[0], q[1], q[2], s[0], s[1], s[2]);
    const at = (z, r, i) => [Math.cos(a[i % 6]) * r * k[i % 6], Math.sin(a[i % 6]) * r * k[i % 6], z];
    const sl = back.slope || 0; back = back.map((d, i) => d + sl * Math.cos(a[i] - 0.6)); back2 = back2.map((d, i) => d + (i < 6 ? sl * 0.55 * Math.cos(a[i] - 0.6) : 0));   // (a break across it at a slant)
    for (let j = 0; j + 1 < rings.length; j++) {
      const [za, ra] = rings[j], [zb, rb] = rings[j + 1], last = j + 2 === rings.length;
      for (let i = 0; i < 6; i++) {
        const A0 = at(za, ra, i), A1 = at(za, ra, i + 1), B0 = at(zb + (last ? back[i] : 0), rb, i), B1 = at(zb + (last ? back[(i + 1) % 6] : 0), rb, i + 1);
        if (ra > 0) tri(A0, A1, B0);
        tri(A1, B1, B0);
      }
    }
    // the broken end: the rim, an inner ring stepped in and out, a middle a little sunk
    const [ze, re] = rings[rings.length - 1];
    for (let i = 0; i < 6; i++) {
      const L0 = at(ze + back[i], re, i), L1 = at(ze + back[(i + 1) % 6], re, i + 1), M0 = at(ze + back2[i], re * 0.55, i), M1 = at(ze + back2[(i + 1) % 6], re * 0.55, i + 1), C = [re * 0.08, -re * 0.05, ze + back2[6]];
      tri(L0, L1, M0); tri(L1, M1, M0); tri(M0, M1, C);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
  };
  SHOT.icespear = () => {
    const k = [1.0, 0.84, 1.1, 0.92, 1.05, 0.88], a = [0, 0.07, -0.05, 0.04, -0.08, 0.05].map((d, i) => i * Math.PI / 3 + d);
    const R = [[-1.0, 0], [-0.8, 0.04], [-0.5, 0.068], [0.0, 0.095], [0.45, 0.115], [0.74, 0.125]], rAt = (z) => { for (let j = 1; j < R.length; j++) if (z <= R[j][0]) return R[j - 1][1] + (R[j][1] - R[j - 1][1]) * (z - R[j - 1][0]) / (R[j][0] - R[j - 1][0]); return R[R.length - 1][1]; };
    const bk = [0.03, -0.035, 0.05, -0.01, 0.02, -0.04]; bk.slope = 0.13;
    const body = iceCrystal(R, k, a, bk, [-0.03, 0.025, -0.05, 0.03, -0.02, 0.01, -0.01]);
    // spurs: on a face (between two corners), leaning out and back, of unlike sizes
    const spurs = [[-0.32, 0, 0.09, 0.017], [-0.06, 3, 0.13, 0.022], [0.16, 1, 0.1, 0.018], [0.36, 4, 0.17, 0.028], [0.55, 2, 0.12, 0.023]].map(([z, i, h, r]) => {
      const c0 = Math.cos(a[i]) * k[i], s0 = Math.sin(a[i]) * k[i], c1 = Math.cos(a[(i + 1) % 6]) * k[(i + 1) % 6], s1 = Math.sin(a[(i + 1) % 6]) * k[(i + 1) % 6];
      const rr = rAt(z), bx = (c0 + c1) * 0.5 * rr * 0.92, by = (s0 + s1) * 0.5 * rr * 0.92;
      const out = new THREE.Vector3(bx, by, 0).normalize(), d = out.multiplyScalar(0.62).add(new THREE.Vector3(0, 0, 0.78)).normalize();
      const g = new THREE.ConeGeometry(r, h, 3).toNonIndexed(); g.rotateY(i * 0.7); g.translate(0, h * 0.5 - r * 0.6, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); g.translate(bx, by, z); g.computeVertexNormals(); return g;
    });
    const core = iceCrystal([[-0.86, 0], [-0.6, 0.022], [0.0, 0.04], [0.6, 0.048]], [1, 0.9, 1.05, 0.95, 1.0, 0.92], a, [0.02, -0.02, 0.03, 0, 0.01, -0.03], [0, 0, 0, 0, 0, 0, 0]);
    return [{ g: Geo.merge([body].concat(spurs)), m: 'iceBody' }, { g: core, m: 'iceCore' }];
  };
  // ---- the rest of what flies, each its own thing (combat.js projMesh gives them their own materials, by the names in m): a wad of
  // web, a gob of spit, a drop of acid, a puff of spores, a thrown stone, the scarecrow's sickle, a thrown mine, the core of a falling fire
  const hsh3 = (x, y, z) => { const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return n - Math.floor(n); };
  const triGeo = (P, both) => {   // triangles from a flat list; both: each also the other way round, so it is seen from either side
    if (both) { const n = P.length; for (let i = 0; i < n; i += 9) P.push(P[i], P[i + 1], P[i + 2], P[i + 6], P[i + 7], P[i + 8], P[i + 3], P[i + 4], P[i + 5]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
  };
  // a strand along pts, r0 thick at its start, thinning to nothing at its end (k: how soon it thins)
  const strand = (pts, r0, sides, k) => {
    const n = pts.length, rings = [], P = [];
    for (let i = 0; i < n; i++) {
      const p = new THREE.Vector3(...pts[i]), t = new THREE.Vector3(...pts[Math.min(n - 1, i + 1)]).sub(new THREE.Vector3(...pts[Math.max(0, i - 1)])).normalize();
      const u = new THREE.Vector3().crossVectors(t, Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize(), v = new THREE.Vector3().crossVectors(t, u);
      const r = r0 * Math.pow(1 - i / (n - 1), k || 0.7) + 0.0003, ring = [];
      for (let j = 0; j < sides; j++) { const an = j / sides * Math.PI * 2, o = u.clone().multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an)); ring.push([p.clone().addScaledVector(o, r), o]); }
      rings.push(ring);
    }
    // (wound outward - u x v is its way along - and lit round, as a thread is: no flat ribbons)
    const Nn = [], put = (q) => { P.push(q[0].x, q[0].y, q[0].z); Nn.push(q[1].x, q[1].y, q[1].z); };
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < sides; j++) { const a = rings[i][j], b = rings[i][(j + 1) % sides], c = rings[i + 1][j], d = rings[i + 1][(j + 1) % sides]; put(a); put(b); put(c); put(b); put(d); put(c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); return g;
  };
  // a soft lump (a gob, a sac, a bead): a ball pushed in and out by place, smooth
  const lump = (r, det, amp, seed, at, sc) => {
    const g = new THREE.IcosahedronGeometry(1, det), ps = g.attributes.position, nr = g.attributes.normal;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), f = r * (1 + amp * (hsh3(x * 3 + seed, y * 3, z * 3) - 0.5) * 2); ps.setXYZ(i, x * f * (sc ? sc[0] : 1), y * f * (sc ? sc[1] : 1), z * f * (sc ? sc[2] : 1)); nr.setXYZ(i, x, y, z); }
    if (at) g.translate(at[0], at[1], at[2]); return g;
  };
  // a stone broken flat (gfx boulder's way: corners near one another pushed alike), then cut by planes: flat breaks, chipped corners
  const brokenStone = (seed, cuts) => {
    const g = new THREE.IcosahedronGeometry(1, 2), ps = g.attributes.position, q = (v) => Math.round(v * 2.2) / 2.2;
    const pl = []; for (let i = 0; i < cuts; i++) { const a = hsh3(seed, i, 1) * Math.PI * 2, b = Math.acos(hsh3(seed, i, 2) * 2 - 1); pl.push([Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a), 0.62 + 0.24 * hsh3(seed, i, 3)]); }
    for (let i = 0; i < ps.count; i++) {
      const x0 = ps.getX(i), y0 = ps.getY(i), z0 = ps.getZ(i), f = 0.82 + 0.3 * hsh3(q(x0) + seed, q(y0), q(z0)) + 0.05 * hsh3(x0 * 9, y0 * 9, z0 * 9);
      let x = x0 * f, y = y0 * f, z = z0 * f;
      for (const [nx, ny, nz, d] of pl) { const s = x * nx + y * ny + z * nz; if (s > d) { x -= nx * (s - d); y -= ny * (s - d); z -= nz * (s - d); } }
      ps.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); return g;
  };
  // the web: a small bead of slime, a wad of strands wound about it, and strands streaming out behind (+z), thinning, a few torn loose
  SHOT.web = () => {
    const wad = [], tail = [];
    for (let i = 0; i < 12; i++) {   // wound about the bead, each about its own tilt
      const ax = new THREE.Vector3(hsh3(i, 1, 7) - 0.5, hsh3(i, 2, 7) - 0.5, hsh3(i, 3, 7) - 0.5).normalize(), u = new THREE.Vector3().crossVectors(ax, new THREE.Vector3(0.3, 1, 0.2)).normalize(), v = new THREE.Vector3().crossVectors(ax, u);
      const R = 0.055 + 0.075 * hsh3(i, 4, 7), a0 = hsh3(i, 5, 7) * 6, pts = [];
      for (let j = 0; j < 15; j++) { const an = a0 + j * 0.27, rr = R * (1 + 0.12 * Math.sin(j * 0.9 + i)); pts.push(u.clone().multiplyScalar(Math.cos(an) * rr).addScaledVector(v, Math.sin(an) * rr).toArray()); }
      wad.push(strand(pts, 0.0035 + 0.003 * hsh3(i, 6, 7), 4, 0.3));
    }
    for (let i = 0; i < 15; i++) {   // streaming behind; the last four torn loose, off on their own
      const loose = i >= 11, L = loose ? 0.28 + 0.2 * hsh3(i, 1, 9) : 0.35 + 0.5 * hsh3(i, 1, 9), an = i * 2.4, rad = loose ? 0.13 + 0.07 * hsh3(i, 2, 9) : 0.03 + 0.05 * hsh3(i, 2, 9);
      const x0 = Math.cos(an) * rad, y0 = Math.sin(an) * rad, z0 = loose ? 0.22 + 0.2 * hsh3(i, 3, 9) : 0.02, pts = [];
      for (let j = 0; j < 9; j++) { const t = j / 8, w = Math.sin(t * 5 + i) * 0.03 * t; pts.push([x0 * (1 + t * 0.8) + w, y0 * (1 + t * 0.8) + Math.cos(t * 4 + i * 1.3) * 0.025 * t - t * t * 0.04, z0 + t * L]); }
      tail.push(strand(pts, loose ? 0.0025 : 0.003 + 0.0045 * hsh3(i, 4, 9), 4, 0.8));
    }
    return [{ g: lump(0.045, 2, 0.3, 3, null, [1.1, 0.85, 1.25]), m: 'slime' }, { g: Geo.merge(wad.concat(tail)), m: 'silk' }];
  };
  // a gob of spit: round ahead, drawn out into a tail behind, uneven; two or three drops strung out after it
  const drop = (prof, seg, amp, seed) => { const g = lathe(prof.slice().reverse(), seg), ps = g.attributes.position; for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), an = Math.atan2(y, x), f = 1 + amp * (0.6 * Math.sin(an * 3 + seed + z * 9) + 0.4 * Math.sin(an * 2 - seed * 2 + z * 17)); ps.setXYZ(i, x * f, y * f, z); } g.computeVertexNormals(); return g; };   // (pushed in and out in slow waves round it and along it: a liquid's skin, not facets)
  SHOT.spit = () => [{ g: Geo.merge([drop([[0.0005, -0.1], [0.05, -0.09], [0.085, -0.06], [0.1, -0.02], [0.095, 0.03], [0.07, 0.09], [0.04, 0.16], [0.016, 0.23], [0.0005, 0.29]].map(([r, f]) => [r, -f]), 18, 0.09, 1),
    lump(0.03, 1, 0.2, 2, [0.01, -0.01, 0.38]), lump(0.021, 1, 0.2, 3, [-0.025, 0.012, 0.5]), lump(0.014, 0, 0.2, 4, [0.02, -0.03, 0.6])]), m: 'spit' }];
  // a drop of acid: as big as its sting, clear yellow-green, beaded with bubbles on its skin, a thin drip running off behind and down
  SHOT.acid = () => {
    const body = drop([[0.0005, -0.27], [0.14, -0.24], [0.23, -0.16], [0.27, -0.04], [0.25, 0.08], [0.19, 0.2], [0.1, 0.32], [0.045, 0.42], [0.0005, 0.48]].map(([r, f]) => [r, -f]), 22, 0.05, 5);
    const prof = [[-0.27, 0], [-0.24, 0.14], [-0.16, 0.23], [-0.04, 0.27], [0.08, 0.25], [0.2, 0.19], [0.32, 0.1]], rAt = (z) => { for (let j = 1; j < prof.length; j++) if (z <= prof[j][0]) return prof[j - 1][1] + (prof[j][1] - prof[j - 1][1]) * (z - prof[j - 1][0]) / (prof[j][0] - prof[j - 1][0]); return 0.1; };
    const bub = []; for (let i = 0; i < 9; i++) { const z = -0.2 + 0.45 * hsh3(i, 1, 4), an = i * 2.3 + hsh3(i, 2, 4), r = rAt(z) * 0.93, s = 0.01 + 0.018 * hsh3(i, 3, 4); bub.push(lump(s, 1, 0.1, i, [Math.cos(an) * r, Math.sin(an) * r, z])); }
    const pts = []; for (let j = 0; j < 8; j++) { const t = j / 7; pts.push([0.01 * Math.sin(t * 3), -0.03 - t * t * 0.16, 0.42 + t * 0.42]); }
    return [{ g: body, m: 'acid' }, { g: strand(pts, 0.035, 7, 0.9), m: 'acid' }, { g: Geo.merge(bub), m: 'acidB' }];
  };
  // a puff of spores: a small torn sac, and about it a cloud of fine grains (tiny four-sided specks), thicker near the sac
  SHOT.spore = () => {
    const dust = []; for (let i = 0; i < 60; i++) {
      const a = hsh3(i, 1, 3) * Math.PI * 2, b = Math.acos(hsh3(i, 2, 3) * 2 - 1), r = 0.09 + 0.19 * Math.pow(hsh3(i, 3, 3), 0.7), s = 0.005 + 0.008 * hsh3(i, 4, 3);
      const t = new THREE.TetrahedronGeometry(s, 0); t.rotateX(i); t.rotateY(i * 1.3); t.translate(Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r * 0.8, Math.sin(b) * Math.sin(a) * r * 1.15); dust.push(t);
    }
    return [{ g: lump(0.072, 2, 0.16, 7, null, [1, 0.86, 1.08]), m: 'sporeSac' }, { g: Geo.merge(dust), m: 'sporeDust' }];
  };
  // a thrown stone (about 0.26 across its middle, as what hits): broken flat, its corners knocked off
  SHOT.rock = () => { const g = brokenStone(11, 7); g.scale(0.27, 0.23, 0.29); return [{ g: boxUV(g, 3.5), m: 'rock' }]; };
  // the core of a falling fire (the meteor, the burning boulders): a lump of stone burning through, inside its fire
  SHOT.bigfire = () => { const g = brokenStone(23, 6); g.scale(0.52, 0.48, 0.55); return [{ g, m: 'ember' }]; };
  // the scarecrow's sickle, in the plane x-y about its middle (combat.js turns it upright along its way and wheels it): a crescent
  // blade, single-edged (the edge on its inside, thin; the back thick), narrowing to its point; a short wooden haft below its heel, a
  // ferrule where the blade's tang goes in
  SHOT.sickle = () => {
    const P = [], Q = [], N = 26, a0 = -0.06, a1 = 2.9, BT = [], BB = [], MT = [], MB = [], E = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N, an = a0 + (a1 - a0) * s, Ro = 0.42 - 0.04 * s * s, w = 0.11 * Math.pow(1 - s, 0.62) + 0.002, th = 0.014 * (1 - 0.7 * s) + 0.001, c = Math.cos(an), sn = Math.sin(an), rb = Ro - w * 0.68;
      BT.push([c * Ro, sn * Ro, th / 2]); BB.push([c * Ro, sn * Ro, -th / 2]); MT.push([c * rb, sn * rb, th * 0.32]); MB.push([c * rb, sn * rb, -th * 0.32]); E.push([c * (Ro - w), sn * (Ro - w), 0]);
    }
    const t3 = (L, a, b, c) => L.push(...a, ...b, ...c);
    for (let i = 0; i < N; i++) {
      t3(P, BT[i], MT[i], BT[i + 1]); t3(P, BT[i + 1], MT[i], MT[i + 1]); t3(P, BB[i], BB[i + 1], MB[i]); t3(P, BB[i + 1], MB[i + 1], MB[i]); t3(P, BT[i], BT[i + 1], BB[i]); t3(P, BB[i], BT[i + 1], BB[i + 1]);
      t3(Q, MT[i], E[i], MT[i + 1]); t3(Q, MT[i + 1], E[i], E[i + 1]); t3(Q, MB[i], MB[i + 1], E[i]); t3(Q, MB[i + 1], E[i + 1], E[i]);
    }
    t3(P, BT[0], BB[0], MT[0]); t3(P, MT[0], BB[0], MB[0]); t3(Q, MT[0], MB[0], E[0]);
    const hx = Math.cos(a0) * 0.38;
    const haft = Geo.lathe([[0.0005, -0.47], [0.017, -0.47], [0.02, -0.45], [0.021, -0.3], [0.019, -0.16], [0.018, -0.1], [0.0005, -0.1]], 8); haft.translate(hx, 0, 0);
    const ferr = Geo.lathe([[0.0005, -0.125], [0.024, -0.125], [0.025, -0.11], [0.025, -0.06], [0.021, -0.05], [0.0005, -0.05]], 8); ferr.translate(hx, 0, 0);
    const tang = new THREE.BoxGeometry(0.03, 0.06, 0.01); tang.translate(hx, -0.03, 0);
    return [{ g: Geo.merge([triGeo(P, true), tang]), m: 'iron' }, { g: triGeo(Q, true), m: 'edge' }, { g: haft, m: 'woodDark' }, { g: ferr, m: 'brass' }];
  };
  // a thrown mine, its up y (it lands flat, combat.js): a squat iron case with ribs round its rim, a raised pressure plate, a fuze
  // in the middle with its prongs, and a small lamp set in the plate
  SHOT.mine = () => {
    const body = Geo.lathe([[0.0005, -0.03], [0.17, -0.03], [0.188, -0.024], [0.194, -0.006], [0.192, 0.014], [0.178, 0.028], [0.13, 0.031], [0.0005, 0.031]], 20);
    const plate = Geo.lathe([[0.122, 0.028], [0.124, 0.04], [0.118, 0.045], [0.04, 0.047], [0.0005, 0.047]], 20);
    const ribs = []; for (let i = 0; i < 16; i++) { const b = new THREE.BoxGeometry(0.016, 0.034, 0.022); b.translate(0, 0, 0.192); b.rotateY(i * Math.PI / 8); ribs.push(b); }
    const fuze = Geo.lathe([[0.0005, 0.046], [0.018, 0.046], [0.018, 0.054], [0.012, 0.058], [0.012, 0.068], [0.0005, 0.07]], 10);
    const prongs = []; for (let i = 0; i < 3; i++) { const c = new THREE.CylinderGeometry(0.0025, 0.003, 0.024, 4); c.rotateZ(0.35); c.translate(0.012, 0.078, 0); c.rotateY(i * Math.PI * 2 / 3); prongs.push(c); }
    const cup = Geo.lathe([[0.012, 0.044], [0.017, 0.046], [0.017, 0.052], [0.013, 0.052]], 10); cup.translate(0.085, 0, 0.02);
    const band = Geo.lathe([[0.1955, -0.004], [0.1955, 0.006], [0.193, 0.006], [0.193, -0.004]], 20);
    return [{ g: Geo.merge([body, plate, fuze, cup].concat(ribs, prongs)), m: 'iron' }, { g: band, m: 'brass' }, { g: lump(0.011, 1, 0, 0, [0.085, 0.05, 0.02]), m: 'lamp' }];
  };
  X.shotGeo = function (kind) { if (shotC[kind] !== undefined) return shotC[kind]; let r = null; try { r = SHOT[kind] ? SHOT[kind]() : null; } catch (e) { console.warn('gfx: no shot', kind, e); (X.gearErr = X.gearErr || {})['shot_' + kind] = String(e); r = null; } return (shotC[kind] = r); };
  X.foeGear = function (name) { if (gearC[name] !== undefined) return gearC[name]; let r = null; try { r = GEAR[name] ? GEAR[name]() : null; } catch (e) { console.warn('gfx: no gear', name, e); r = null; } return (gearC[name] = r); };

  // ---- the furniture of the halls (props.js), in metres, standing on the origin and looking to +z: lists of parts { g, m (which of
  // the world's materials), tint }. What is carved - the statues - is cut from a field like the hands and the skull ----
  const PROP = {}, propC = {};
  X.PROP = PROP;
  const ppart = (m, list, k, tint) => ({ g: boxUV(Geo.merge(Array.isArray(list) ? list : [list]), k || 0.5), m, tint: tint || null });
  // (what is set down by the hundred is drawn with no more faces than it shows at a few metres: a box with its edges rounded in one strip
  // (makeCbox), a ball of w around and h down; a bar of iron with no ends where they are hidden in what holds it)
  const cbx = (w, h, d, r, x, y, z, rot) => Geo.xf(X.makeCbox(w, h, d, r), [x, y, z], rot);
  const ballN = (r, at, s, ws, hs) => { const g = new THREE.SphereGeometry(r, ws, hs); if (s) g.scale(s[0], s[1], s[2]); g.translate(at[0], at[1], at[2]); return g; };
  const bar = (r, len, at, rot, seg) => { const g = new THREE.CylinderGeometry(r, r, len, seg || 6, 1, true).toNonIndexed(); g.computeVertexNormals(); return Geo.xf(g, at, rot); };
  const arcPts = (cx, cy, r, a0, a1, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; };
  const turnY = (g, a) => { g.rotateY(a); return g; };
  // a knight of stone, both hands on the pommel of a sword stood before him, a cloak down his back. headless: broken off at the neck
  const knight = (headless) => () => {
    const S = X.S, sm = S.smin;
    const fn = (x, y, z) => {
      const ax = Math.abs(x), a = Math.atan2(x, z + 0.0001);
      let d = S.cone(ax, y, z, 0.11, 0.08, 0.0, 0.1, 0.98, 0.0, 0.085, 0.105);
      d = sm(d, S.box(ax, y, z, 0.13, 0.045, 0.06, 0.075, 0.045, 0.14, 0.035), 0.03);
      d = sm(d, S.ell(ax, y, z, 0.108, 0.55, 0.03, 0.095, 0.085, 0.105), 0.03);                          // knee cops
      d = sm(d, S.cone(x, y, z, 0, 0.56, 0, 0, 1.1, 0, 0.25, 0.2) + Math.sin(a * 12) * 0.007, 0.04);  // the skirt of the coat, in folds
      d = sm(d, S.ell(x, y, z, 0, 1.38, 0.01, 0.25, 0.3, 0.18), 0.07);
      d = sm(d, S.box(x, y, z, 0, 1.1, 0, 0.215, 0.035, 0.17, 0.03), 0.02);                         // belt
      d = sm(d, S.ell(ax, y, z, 0.3, 1.6, 0, 0.13, 0.1, 0.13), 0.04);
      d = sm(d, S.cone(ax, y, z, 0.31, 1.55, 0, 0.33, 1.2, 0.05, 0.068, 0.06), 0.03);
      d = sm(d, S.cone(ax, y, z, 0.33, 1.2, 0.05, 0.05, 1.19, 0.29, 0.056, 0.05), 0.03);
      d = sm(d, S.ell(x, y, z, 0, 1.19, 0.305, 0.09, 0.06, 0.065), 0.025);
      d = sm(d, S.cone(x, y, z, 0, 1.6, 0, 0, 1.76, 0.01, 0.095, 0.085), 0.04);
      if (!headless) {
        d = sm(d, S.cone(x, y, z, 0, 1.76, 0.012, 0, 1.97, 0.012, 0.128, 0.112), 0.02);
        d = sm(d, S.sph(x, y, z, 0, 1.975, 0.012, 0.108), 0.03);
        d = S.cut(d, S.box(x, y, z, 0, 1.89, 0.14, 0.09, 0.014, 0.05, 0.003), 0.008);                // the sight
        d = sm(d, S.box(x, y, z, 0, 1.9, 0.11, 0.014, 0.13, 0.03, 0.006), 0.012);                   // the bar down the face
      } else d = S.smax(d, y - 1.7 - Math.sin(x * 23) * 0.03 - Math.sin(z * 31) * 0.025, 0.01);
      d = sm(d, S.box(x, y, z, 0, 0.9, -0.16, 0.27 + (1.6 - y) * 0.07, 0.66, 0.03, 0.02) + Math.sin(x * 34) * 0.008, 0.05);   // the cloak
      return d;
    };
    return [ppart('trim', [S.mesh(fn, [-0.55, 0, -0.3], [0.55, 2.12, 0.42], 0.024), cbx(0.085, 1.1, 0.032, 0.008, 0, 0.56, 0.315), cbx(0.38, 0.045, 0.05, 0.012, 0, 1.115, 0.315)], 0.7, [0.95, 0.95, 0.92])];
  };
  PROP.statue0 = knight(false); PROP.statue3 = knight(true);
  // a mourner: a robe to the ground in folds, the arms crossed on the breast, the head bowed in a deep hood, a face far back in it
  PROP.statue1 = () => {
    const S = X.S, sm = S.smin;
    const fn = (x, y, z) => {
      const ax = Math.abs(x), a = Math.atan2(x, z + 0.0001), fold = (Math.sin(a * 11 + y * 2.5) * 0.013 + Math.sin(a * 5 - y * 1.7) * 0.008) * Math.max(0, Math.min(1, (1.3 - y) / 0.9));
      let d = S.cone(x, y, z, 0, 0.0, 0, 0, 1.25, 0, 0.37, 0.2) + fold;
      d = sm(d, S.ell(x, y, z, 0, 1.38, 0, 0.27, 0.24, 0.19), 0.1);
      d = sm(d, S.cone(ax, y, z, 0.27, 1.45, 0, 0.28, 1.12, 0.08, 0.085, 0.08), 0.05);
      d = sm(d, S.cone(ax, y, z, 0.28, 1.12, 0.08, 0.0, 1.21, 0.21, 0.075, 0.065), 0.04);
      d = sm(d, S.ell(x, y, z, 0, 1.73, 0.06, 0.155, 0.175, 0.175), 0.08);
      d = sm(d, S.cone(x, y, z, 0, 1.62, -0.08, 0, 1.3, -0.15, 0.13, 0.17), 0.08);                  // the hood's fall
      d = S.cut(d, S.ell(x, y, z, 0, 1.68, 0.25, 0.078, 0.105, 0.1), 0.03);                         // its hollow
      d = Math.min(d, S.ell(x, y, z, 0, 1.675, 0.125, 0.07, 0.095, 0.07));                            // the face in it
      return d;
    };
    return [ppart('trim', S.mesh(fn, [-0.5, 0, -0.42], [0.5, 2.0, 0.42], 0.025), 0.7, [0.95, 0.95, 0.92])];
  };
  // an angel of the graveyard: a long robe, the wings folded down its back to the calves, the head bowed, one hand on the breast
  PROP.statue2 = () => {
    const S = X.S, sm = S.smin;
    const fn = (x, y, z) => {
      const ax = Math.abs(x), a = Math.atan2(x, z + 0.0001), fold = Math.sin(a * 13 + y * 2) * 0.011 * Math.max(0, Math.min(1, (1.2 - y) / 0.8));
      let d = S.cone(x, y, z, 0, 0.0, 0, 0, 1.2, 0, 0.33, 0.19) + fold;
      d = sm(d, S.ell(x, y, z, 0, 1.36, 0, 0.24, 0.24, 0.17), 0.09);
      d = sm(d, S.cone(x, y, z, 0.25, 1.46, 0, 0.27, 1.1, 0.07, 0.075, 0.07), 0.05); d = sm(d, S.cone(x, y, z, 0.27, 1.1, 0.07, 0.02, 1.28, 0.19, 0.066, 0.055), 0.035);   // the hand on the breast
      d = sm(d, S.cone(x, y, z, -0.25, 1.46, 0, -0.29, 1.08, 0.04, 0.075, 0.07), 0.05); d = sm(d, S.cone(x, y, z, -0.29, 1.08, 0.04, -0.27, 0.8, 0.1, 0.066, 0.055), 0.035);
      d = sm(d, S.cone(x, y, z, 0, 1.56, 0, 0, 1.68, 0.03, 0.07, 0.065), 0.04);
      d = sm(d, S.ell(x, y, z, 0, 1.78, 0.06, 0.105, 0.13, 0.12), 0.03);                             // the head, bowed
      d = sm(d, S.ell(x, y, z, 0, 1.81, 0.0, 0.122, 0.125, 0.125) + Math.sin(a * 9 + y * 30) * 0.006, 0.02);   // the hair
      const wing = S.ell(ax, y, z + ax * 0.45, 0.25, 1.22, -0.15, 0.18, 0.82, 0.06) + (Math.sin(y * 27 - ax * 14) > 0 ? 0.008 : 0);
      d = sm(d, wing, 0.03);
      return d;
    };
    return [ppart('trim', S.mesh(fn, [-0.52, 0, -0.5], [0.52, 2.1, 0.4], 0.025), 0.7, [0.95, 0.95, 0.92])];
  };
  // headstones: a round-headed slab on a foot, lines of an inscription, a cross cut over them; a cross with a ring; a pointed slab
  const moss3 = (pts) => pts.map((p) => ball(p[3], [p[0], p[1], p[2]], [1, p[4], p[5]]));
  PROP.grave0 = () => [
    ppart('block', [ext([[0.34, 0], [0.34, 0.72]].concat(arcPts(0, 0.72, 0.34, 0, Math.PI, 14).slice(1), [[-0.34, 0]]), 0.16, 0.022), cbx(0.86, 0.12, 0.3, 0.03, 0, 0.06, 0)], 0.9),
    ppart('dark', [cbx(0.3, 0.014, 0.01, 0.002, 0, 0.7, 0.078), cbx(0.42, 0.014, 0.01, 0.002, 0, 0.62, 0.078), cbx(0.36, 0.014, 0.01, 0.002, 0.02, 0.54, 0.078), cbx(0.22, 0.014, 0.01, 0.002, -0.05, 0.46, 0.078),
      cbx(0.03, 0.17, 0.01, 0.002, 0, 0.9, 0.078), cbx(0.11, 0.03, 0.01, 0.002, 0, 0.925, 0.078)], 1),
    ppart('moss', moss3([[-0.22, 0.14, 0.07, 0.12, 0.7, 0.3], [0.25, 0.3, 0.075, 0.09, 1.2, 0.25], [0.1, 1.03, 0, 0.14, 0.3, 0.6], [-0.3, 0.75, -0.02, 0.08, 1.4, 0.9]]), 1, [0.4, 0.46, 0.36])];
  PROP.grave1 = () => {
    const c = [[0.07, 0], [0.085, 0.78], [0.3, 0.76], [0.33, 0.8], [0.33, 0.92], [0.3, 0.96], [0.085, 0.94], [0.075, 1.2], [0.11, 1.24], [-0.11, 1.24], [-0.075, 1.2], [-0.085, 0.94], [-0.3, 0.96], [-0.33, 0.92], [-0.33, 0.8], [-0.3, 0.76], [-0.085, 0.78], [-0.07, 0]];
    const ring = new THREE.TorusGeometry(0.2, 0.035, 6, 24); ring.scale(1, 1, 1.3); ring.translate(0, 0.86, 0);
    return [ppart('block', [ext(c, 0.14, 0.02), ring, cbx(0.5, 0.14, 0.34, 0.03, 0, 0.07, 0), cbx(0.36, 0.1, 0.26, 0.025, 0, 0.19, 0)], 0.9),
      ppart('moss', moss3([[0.2, 0.15, 0.1, 0.11, 0.6, 0.5], [-0.2, 0.94, 0.03, 0.09, 0.5, 0.7], [0.0, 1.25, 0, 0.1, 0.3, 0.7]]), 1, [0.4, 0.46, 0.36])];
  };
  PROP.grave2 = () => {
    const o = [[0.3, 0], [0.3, 0.5], [0.33, 0.52], [0.33, 0.58], [0.28, 0.6]].concat(arcPts(-0.18, 0.6, 0.46, 0, 1.17, 8).slice(1), arcPts(0.18, 0.6, 0.46, Math.PI - 1.17, Math.PI, 8), [[-0.33, 0.58], [-0.33, 0.52], [-0.3, 0.5], [-0.3, 0]]);
    return [ppart('trim', [ext(o, 0.22, 0.025), cbx(0.8, 0.1, 0.4, 0.03, 0, 0.05, 0)], 0.9),
      ppart('dark', [cbx(0.34, 0.012, 0.01, 0.002, 0, 0.44, 0.108), cbx(0.4, 0.012, 0.01, 0.002, 0, 0.37, 0.108), cbx(0.28, 0.012, 0.01, 0.002, 0, 0.3, 0.108), ext(arcPts(0, 0.72, 0.1, 0, Math.PI * 2, 16).slice(1), 0.01, 0, [arcPts(0, 0.72, 0.075, 0, Math.PI * 2, 12).slice(1)]).translate(0, 0, 0.108)], 1),
      ppart('moss', moss3([[-0.26, 0.1, 0.12, 0.13, 0.5, 0.4], [0.22, 0.55, 0.1, 0.08, 1.1, 0.3]]), 1, [0.4, 0.46, 0.36])];
  };
  // a candle: one high, one about - a little guttered at its head, wax run down one side and set at the foot
  PROP.candle = () => {
    const g = new THREE.LatheGeometry(spl([[0.0005, -0.5], [1.5, -0.5], [1.55, -0.46], [1.12, -0.38], [1.02, -0.2], [1.0, 0.3], [1.04, 0.47], [0.9, 0.5], [0.55, 0.46], [0.0005, 0.44]], 18), 10);
    const ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), a = Math.atan2(z, x), run = Math.max(0, Math.cos(a - 0.9)) * Math.max(0, Math.sin((y + 0.5) * 2.6)) * 0.34 + Math.max(0, Math.cos(a + 2.2)) * Math.max(0, 0.2 - y) * 0.3; ps.setX(i, x * (1 + run)); ps.setZ(i, z * (1 + run)); }
    g.computeVertexNormals();
    const wick = new THREE.CylinderGeometry(0.1, 0.1, 0.06, 4); wick.translate(0, 0.49, 0);
    return [{ g, m: 'candle' }, { g: wick, m: 'dark' }];
  };
  // a wall torch: an iron plate nailed to the wall, a bent arm, a ring with three claws, a brand of wood wound with pitched rag.
  // The wall is at the origin, the brand stands out to +z (its flame at about z 0.38, y 0.5)
  PROP.sconce = () => {
    const iron = [ext([[0.07, -0.16], [0.085, -0.02], [0.06, 0.13], [0, 0.2], [-0.06, 0.13], [-0.085, -0.02], [-0.07, -0.16], [0, -0.23]], 0.016, 0.004).translate(0, 0, 0.008),
      tubeR([[0, -0.04, 0.01], [0, -0.07, 0.14], [0, -0.01, 0.26], [0, 0.04, 0.3]], 0.017, 6, 8), tubeR([[0, -0.2, 0.012], [0, -0.14, 0.12], [0, -0.07, 0.17]], 0.011, 5, 6)];
    for (const y of [-0.1, 0.1]) iron.push(ballN(0.014, [0, y, 0.018], [1, 1, 0.6], 8, 5));
    const ring = new THREE.TorusGeometry(0.058, 0.011, 5, 14); ring.rotateX(HX); ring.translate(0, 0.06, 0.3); iron.push(ring);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; iron.push(tubeR([[Math.cos(a) * 0.058, 0.06, 0.3 + Math.sin(a) * 0.058], [Math.cos(a) * 0.075, 0.16, 0.31 + Math.sin(a) * 0.075], [Math.cos(a) * 0.06, 0.24, 0.325 + Math.sin(a) * 0.06]], 0.008, 4, 6)); }
    const brand = tubeR([[0, -0.12, 0.26], [0, 0.1, 0.31], [0, 0.34, 0.365]], (t) => 0.03 + t * 0.012, 7, 6);
    const head = [ballN(0.07, [0, 0.42, 0.385], [1, 1.35, 1], 10, 7)]; for (let i = 0; i < 4; i++) { const r = new THREE.TorusGeometry(0.064 - Math.abs(i - 1.5) * 0.006, 0.012, 5, 10); r.rotateX(HX + 0.22 + (i % 2) * 0.12); r.translate(0, 0.365 + i * 0.035, 0.372 + i * 0.008); head.push(r); }
    return [ppart('iron', iron, 3), ppart('woodDark', brand, 2), ppart('dark', head, 3, [0.16, 0.1, 0.07])];
  };
  // a brazier: three legs of wrought iron bowed out and tied with a ring, a basket of bars on them, coals heaped in it. One high
  PROP.brazier = () => {
    const iron = [], coal = [];
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3, c = Math.cos(a), s = Math.sin(a); iron.push(tubeR([[c * 0.4, 0, s * 0.4], [c * 0.3, 0.08, s * 0.3], [c * 0.13, 0.36, s * 0.13], [c * 0.16, 0.56, s * 0.16], [c * 0.3, 0.72, s * 0.3]], 0.022, 6, 10), ballN(0.035, [c * 0.4, 0.02, s * 0.4], [1.3, 0.6, 1.3], 10, 6)); }
    const tie = new THREE.TorusGeometry(0.14, 0.014, 5, 16); tie.rotateX(HX); tie.translate(0, 0.37, 0); iron.push(tie);
    for (const [y, r, t] of [[0.72, 0.31, 0.018], [0.86, 0.39, 0.014], [1.0, 0.43, 0.02]]) { const g = new THREE.TorusGeometry(r, t, 5, 24); g.rotateX(HX); g.translate(0, y, 0); iron.push(g); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); iron.push(tubeR([[c * 0.2, 0.7, s * 0.2], [c * 0.31, 0.72, s * 0.31], [c * 0.39, 0.86, s * 0.39], [c * 0.43, 1.0, s * 0.43], [c * 0.45, 1.06, s * 0.45]], 0.011, 4, 7)); }
    iron.push(hl([[0.0005, 0.69], [0.2, 0.69], [0.22, 0.705], [0.2, 0.72], [0.0005, 0.72]], 1, 1, 16));
    for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.06 + (i % 4) * 0.075, g = new THREE.DodecahedronGeometry(0.075 + (i % 3) * 0.022, 0); g.rotateX(i); g.rotateY(i * 2); g.translate(Math.cos(a) * r, 0.8 + (i % 3) * 0.045 - r * 0.12, Math.sin(a) * r); coal.push(g); }
    return [ppart('iron', iron, 3), ppart('dark', coal, 3, [0.3, 0.12, 0.05])];
  };
  // a ring of iron hung by four rods from a boss, a lesser ring inside it, eight pans with their prickets round the rim. The candles
  // stand at 1.1 from its middle, their feet at 0.025
  PROP.chandelier = () => {
    const iron = [];
    for (const [r, hh, t] of [[1.1, 0.07, 0.014], [0.6, 0.05, 0.012]]) iron.push(hl([[r - t, -hh / 2], [r + t, -hh / 2], [r + t * 1.6, 0], [r + t, hh / 2], [r - t, hh / 2], [r - t * 1.6, 0], [r - t, -hh / 2]], 1, 1, r > 1 ? 32 : 28));
    for (let i = 0; i < 4; i++) { const a = i * HX, c = Math.cos(a), s = Math.sin(a); iron.push(tubeR([[c * 1.1, 0, s * 1.1], [c * 0.6, 0.02, s * 0.6], [c * 0.2, 0.1, s * 0.2]], 0.014, 5, 6), tubeR([[c * 1.1, 0.03, s * 1.1], [c * 0.6, 0.62, s * 0.6], [c * 0.06, 1.2, s * 0.06]], 0.011, 5, false)); }
    iron.push(ball(0.07, [0, 1.2, 0], [1, 1.2, 1]), ball(0.09, [0, 0.1, 0], [1, 0.6, 1]), spike(0.035, 0.2, [0, -0.02, 0], [Math.PI, 0, 0], 6));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, c = Math.cos(a) * 1.1, s = Math.sin(a) * 1.1; iron.push(Geo.xf(hl([[0.0005, 0.0], [0.03, 0.0], [0.075, 0.02], [0.08, 0.03], [0.07, 0.03], [0.03, 0.015], [0.0005, 0.015]], 1, 1, 10), [c, 0.01, s])); iron.push(Geo.xf(new THREE.TorusGeometry(0.03, 0.008, 4, 8, Math.PI), [c * 1.04, -0.03, s * 1.04], [0, -a + HX, 0])); }
    return [ppart('iron', iron, 3)];
  };
  // a column: a shaft that swells a little below its middle, fluted (one high, one in radius); a base of two rolls and a hollow, a
  // capital of a roll under a spreading bell (each one high and one in radius, to be sized)
  PROP.shaft = () => {
    const g = new THREE.LatheGeometry([[0.99, -0.5], [1.0, -0.25], [0.985, 0.1], [0.94, 0.5]].map((q) => new THREE.Vector2(q[0], q[1])), 96), ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), z = ps.getZ(i), a = Math.atan2(z, x), k = 1 - 0.06 * Math.pow(Math.abs(Math.sin(a * 8)), 1.6); ps.setX(i, x * k); ps.setZ(i, z * k); }
    g.computeVertexNormals(); return [{ g, m: 'trim' }];
  };
  PROP.colbase = () => [{ g: new THREE.LatheGeometry(spl([[0.0005, -0.5], [1.18, -0.5], [1.26, -0.36], [1.18, -0.2], [1.02, -0.12], [0.98, 0.0], [1.06, 0.12], [1.12, 0.26], [1.06, 0.4], [0.98, 0.5], [0.0005, 0.5]], 30), 24), m: 'trim' }];
  PROP.colcap = () => [{ g: new THREE.LatheGeometry(spl([[0.0005, -0.5], [0.94, -0.5], [1.02, -0.4], [0.96, -0.28], [0.95, -0.16], [1.04, 0.1], [1.2, 0.36], [1.24, 0.44], [1.24, 0.5], [0.0005, 0.5]], 30), 24), m: 'trim' }];
  // ---- (2) what is built of boards and bars ----
  // things made for a hand or a foe (foeGear, meleeParts), stood in a rack or laid on a table: copied, turned, sorted by the world's materials
  const WM = { wood: ['woodDark'], iron: ['iron'], steel: ['iron'], blade: ['iron', [1.5, 1.5, 1.55]], leather: ['woodDark', [0.55, 0.5, 0.45]], wrap: ['woodDark', [0.55, 0.5, 0.45]], dark: ['dark'], cloth: ['bone', [0.4, 0.12, 0.1]], paint: ['wood', [0.5, 0.26, 0.22]], gold: ['iron', [1.1, 0.95, 0.7]], goldBr: ['iron', [1.1, 0.95, 0.7]], trim: ['iron'], bone: ['bone'] };
  const borrow = (out, parts, p, r, s) => { for (const q of parts || []) { const g = q.g.clone(); if (q.at) g.translate(q.at[0], q.at[1], q.at[2]); Geo.xf(g, p, r, s); const k = WM[q.m] || ['iron']; (out[k[0] + '|' + (k[1] || '')] = out[k[0] + '|' + (k[1] || '')] || { m: k[0], tint: k[1] || null, list: [] }).list.push(g); } };
  const sorted = (out, k) => Object.values(out).map((o) => ({ g: Geo.merge(o.list), m: o.m, tint: o.tint }));
  // a bookcase: two sides, a plinth, a cornice, four shelves, a back. Two long, the shelves' tops at 0.12 + 0.58 n
  PROP.shelf = () => {
    const L = 2.0, D = 0.45, H = 2.4, w = [];
    for (const s of [-1, 1]) w.push(cbx(0.07, H - 0.06, D, 0.012, s * (L / 2 - 0.035), (H - 0.06) / 2, 0));
    w.push(cbx(L, 0.1, D + 0.02, 0.012, 0, 0.05, 0.01), cbx(L + 0.1, 0.07, D + 0.07, 0.014, 0, H - 0.035, 0.02), cbx(L + 0.04, 0.05, D + 0.04, 0.012, 0, H - 0.09, 0.012));
    for (let i = 0; i < 4; i++) w.push(cbx(L - 0.12, 0.04, D - 0.03, 0.006, 0, 0.1 + i * 0.58, 0));
    w.push(cbx(L - 0.1, H - 0.12, 0.025, 0.004, 0, H / 2, -D / 2 + 0.014));
    return [ppart('woodDark', w, 0.8)];
  };
  // a book: one thick (x), one high, one deep, standing on the origin, its rounded spine to +z with two bands on it; the leaves a little
  // lower than the boards
  PROP.book = () => {
    const c = ext([[-0.5, 0.5], [-0.5, -0.46], [-0.42, -0.52], [0, -0.55], [0.42, -0.52], [0.5, -0.46], [0.5, 0.5], [0.36, 0.5], [0.36, -0.44], [-0.36, -0.44], [-0.36, 0.5]], 1, 0.012); c.rotateX(-HX); c.translate(0, 0.5, 0);
    const bands = [cbx(1.06, 0.03, 0.07, 0.01, 0, 0.22, 0.5), cbx(1.06, 0.03, 0.07, 0.01, 0, 0.78, 0.5)];
    return [{ g: boxUV(Geo.merge([c].concat(bands)), 3), m: 'bone' }, { g: boxUV(Geo.xf(new THREE.BoxGeometry(0.72, 0.95, 0.9), [0, 0.485, -0.02]), 3), m: 'bone', tint: [0.8, 0.74, 0.58] }];
  };
  // a long table of four boards on four legs, aprons under the top, a stretcher low between the ends. 2.2 by 1.0, its top at 0.86
  PROP.table = () => {
    const top = [], dk = [];
    for (let i = 0; i < 4; i++) top.push(cbx(2.2 - (i % 2) * 0.05, 0.07, 0.244, 0.012, (i % 2 ? 0.02 : -0.01), 0.825, -0.375 + i * 0.25));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) dk.push(cbx(0.11, 0.79, 0.11, 0.018, sx * 0.98, 0.395, sz * 0.38));
    for (const sz of [-1, 1]) dk.push(cbx(1.9, 0.12, 0.04, 0.008, 0, 0.72, sz * 0.38));
    for (const sx of [-1, 1]) dk.push(cbx(0.04, 0.12, 0.7, 0.008, sx * 0.98, 0.72, 0), cbx(0.05, 0.07, 0.7, 0.01, sx * 0.98, 0.18, 0));
    dk.push(cbx(1.92, 0.07, 0.05, 0.01, 0, 0.18, 0));
    return [ppart('wood', top, 0.7), ppart('woodDark', dk, 0.8)];
  };
  // a bench: a board two long on two board legs, a rail between them. Its seat at 0.48
  PROP.bench = () => [ppart('woodDark', [cbx(2.0, 0.06, 0.36, 0.012, 0, 0.45, 0), cbx(0.05, 0.42, 0.3, 0.01, -0.75, 0.21, 0), cbx(0.05, 0.42, 0.3, 0.01, 0.75, 0.21, 0), cbx(1.5, 0.07, 0.04, 0.008, 0, 0.24, 0)], 0.8)];
  // what lies on a table: an open book with a pen and an inkpot; three books in a heap and a cup; a platter, a knife, two scrolls
  PROP.tablet0 = () => {
    const quill = ext([[0, 0], [0.012, 0.03], [0.02, 0.2], [0.004, 0.26], [-0.014, 0.2], [-0.008, 0.03]], 0.003, 0); quill.rotateX(-HX + 0.25); quill.rotateY(0.6); quill.translate(0.33, 0.07, 0.02);
    return [ppart('bone', [cbx(0.44, 0.012, 0.3, 0.004, 0, 0.006, 0)], 3, [0.35, 0.16, 0.12]),
      ppart('bone', [cbx(0.2, 0.03, 0.28, 0.008, -0.105, 0.03, 0, [0, 0, 0.07]), cbx(0.2, 0.03, 0.28, 0.008, 0.105, 0.03, 0, [0, 0, -0.07]), quill], 3, [0.82, 0.76, 0.6]),
      ppart('dark', [hl([[0.0005, 0], [0.035, 0], [0.04, 0.03], [0.022, 0.055], [0.022, 0.065], [0.0005, 0.065]], 1, 1, 10).translate(0.33, 0, 0.02),
        cbx(0.14, 0.002, 0.004, 0.001, -0.1, 0.047, 0.06, [0, 0.1, 0.07]), cbx(0.15, 0.002, 0.004, 0.001, -0.105, 0.047, 0.02, [0, 0.05, 0.07]), cbx(0.12, 0.002, 0.004, 0.001, -0.11, 0.047, -0.02, [0, -0.05, 0.07]), cbx(0.15, 0.002, 0.004, 0.001, 0.105, 0.047, 0.05, [0, 0, -0.07]), cbx(0.1, 0.002, 0.004, 0.001, 0.09, 0.047, 0.0, [0, 0.08, -0.07])], 3)];
  };
  PROP.tablet1 = () => [
    ppart('bone', [cbx(0.3, 0.05, 0.22, 0.01, 0, 0.025, 0), cbx(0.26, 0.04, 0.2, 0.01, 0.02, 0.115, 0.01, [0, 0.5, 0])], 3, [0.3, 0.2, 0.14]),
    ppart('bone', [cbx(0.28, 0.045, 0.21, 0.01, -0.01, 0.073, 0, [0, -0.25, 0])], 3, [0.16, 0.22, 0.3]),
    ppart('iron', [hl([[0.0005, 0], [0.04, 0], [0.042, 0.008], [0.012, 0.02], [0.01, 0.06], [0.03, 0.075], [0.042, 0.13], [0.04, 0.132], [0.027, 0.08], [0.0005, 0.072]], 1, 1, 12).translate(0.32, 0, 0.08)], 4, [1.1, 1.05, 0.95])];
  PROP.tablet2 = () => {
    const o = {}; borrow(o, X.meleeParts && X.meleeParts('knife') ? X.meleeParts('knife').parts : [], [0.02, 0.022, 0.03], [HX, 0, 1.2]);
    return sorted(o).concat([ppart('wood', [hl([[0.0005, 0], [0.1, 0], [0.16, 0.012], [0.17, 0.022], [0.16, 0.022], [0.1, 0.012], [0.0005, 0.01]], 1, 1, 18)], 3),
      ppart('bone', [prism(0.022, 0.3, [-0.3, 0.022, 0.05], [HX, 0.4, 0], 8), prism(0.02, 0.26, [-0.27, 0.055, 0.04], [HX, 0.25, 0], 8)], 3, [0.82, 0.76, 0.6])]);
  };
  // a cage of iron bars, 1.4 square and 2.2 high (its floor plate is the world's own): corner posts, bars between them, four rails,
  // bars over the top, a door frame in its front with a lock, a ring to hang it by
  PROP.cage = () => {
    const s = 1.4, h = 2.2, hs = s / 2, ir = [], n = 7;
    for (let i = 0; i <= n; i++) { const t = -hs + i / n * s, end = i === 0 || i === n, r = end ? 0.028 : 0.014; for (const [bx, bz] of end ? [[t, -hs], [t, hs]] : [[t, -hs], [t, hs], [-hs, t], [hs, t]]) ir.push(bar(r, h - 0.14, [bx, h / 2 + 0.03, bz], null, 6)); }
    for (const y of [0.13, 0.8, 1.5, h - 0.05]) for (const [x, z, w, d] of [[0, -hs, s + 0.07, 0.04], [0, hs, s + 0.07, 0.04], [-hs, 0, 0.04, s + 0.07], [hs, 0, 0.04, s + 0.07]]) ir.push(cbx(w, y > 2 ? 0.09 : 0.035, d, 0.006, x, y, z));
    for (let i = 1; i < n; i++) ir.push(bar(0.012, s, [-hs + i / n * s, h - 0.03, 0], [HX, 0, 0], 5));
    ir.push(cbx(0.055, 1.62, 0.055, 0.008, -0.3, 0.92, hs + 0.02), cbx(0.055, 1.62, 0.055, 0.008, 0.3, 0.92, hs + 0.02), cbx(0.66, 0.055, 0.055, 0.008, 0, 1.72, hs + 0.02), cbx(0.13, 0.17, 0.06, 0.012, 0.3, 0.95, hs + 0.055));
    for (const y of [0.4, 1.4]) ir.push(prism(0.022, 0.12, [-0.3, y, hs + 0.05], null, 6));
    const ring = new THREE.TorusGeometry(0.08, 0.014, 6, 14); ring.translate(0, h + 0.07, 0); ir.push(ring, cbx(0.16, 0.03, 0.16, 0.006, 0, h + 0.005, 0));
    return [ppart('iron', ir, 2), ppart('dark', ballN(0.014, [0.3, 0.93, hs + 0.086], [1, 1.6, 0.4], 8, 6), 2)];
  };
  // over a well 1.3 in radius: a coping on its wall, two posts and a beam, a pitched roof of boards with its ridge, a windlass with
  // its rope and crank, a bucket hung from it
  PROP.wellhead = () => {
    const r = 1.3, st = [], wd = [], ir = [], lt = [];
    const oct = (rr) => arcPts(0, 0, rr / Math.cos(Math.PI / 8), Math.PI / 8, Math.PI / 8 + Math.PI * 2, 8).slice(1);
    const cop = ext(oct(r + 0.07), 0.14, 0.02, [oct(r - 0.3)]); cop.rotateX(-HX); cop.translate(0, 0.93, 0); st.push(cop);
    for (const s of [-1, 1]) { wd.push(cbx(0.2, 2.15, 0.2, 0.025, s * (r - 0.15), 0.9 + 1.075, 0), cbx(0.1, 0.6, 0.1, 0.015, s * (r - 0.42), 2.72, 0, [0, 0, s * 0.75])); }
    wd.push(cbx(2 * r + 0.3, 0.16, 0.18, 0.02, 0, 2.98, 0), cbx(2 * r + 0.7, 0.1, 0.1, 0.015, 0, 3.42, 0));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) lt.push(cbx(2 * r + 0.62, 0.035, 0.17, 0.006, 0, 3.36 - i * 0.075, s * (0.09 + i * 0.15), [s * 0.46, 0, 0]));
    wd.push(prism(0.085, 2 * r - 0.5, [0, 2.2, 0], [0, 0, HX], 10));
    for (let i = 0; i < 7; i++) { const g = new THREE.TorusGeometry(0.095, 0.018, 5, 12); g.rotateY(HX); g.translate(-0.12 + i * 0.04, 2.2, 0); lt.push(g); }
    lt.push(prism(0.016, 0.72, [0, 1.76, 0.09], null, 6));
    ir.push(tubeR([[r - 0.25, 2.2, 0], [r + 0.08, 2.2, 0], [r + 0.08, 1.95, 0], [r + 0.3, 1.95, 0]], 0.02, 6, false), tubeR([[-0.11, 1.4, 0.09], [-0.13, 1.56, 0.09], [0, 1.66, 0.09], [0.13, 1.56, 0.09], [0.11, 1.4, 0.09]], 0.01, 5, 12));
    wd.push(hl([[0.0005, 1.1], [0.1, 1.1], [0.125, 1.25], [0.13, 1.4], [0.115, 1.4], [0.105, 1.26], [0.085, 1.13], [0.0005, 1.13]], 1, 1, 12).translate(0, 0, 0.09));
    for (const y of [1.16, 1.34]) { const g = new THREE.TorusGeometry(y > 1.2 ? 0.13 : 0.112, 0.008, 4, 14); g.rotateX(HX); g.translate(0, y, 0.09); ir.push(g); }
    return [ppart('trim', st, 0.6), ppart('woodDark', wd, 0.8), ppart('wood', lt, 0.8), ppart('iron', ir, 2)];
  };
  // a weapon rack two long: two posts, a rail above with pegs, a rest below; two pikes, a great sword point down, an axe, a shield
  PROP.rack = () => {
    const wd = [cbx(0.09, 1.66, 0.09, 0.014, -0.94, 0.94, -0.1), cbx(0.09, 1.66, 0.09, 0.014, 0.94, 0.94, -0.1), cbx(1.96, 0.1, 0.07, 0.012, 0, 1.55, -0.1), cbx(1.96, 0.07, 0.12, 0.012, 0, 0.5, -0.08)];
    for (let i = -5; i <= 5; i++) wd.push(prism(0.014, 0.1, [i * 0.17, 1.55, -0.04], [HX, 0, 0], 6));
    const o = {};
    if (X.foeGear) {
      borrow(o, X.foeGear('pike'), [-0.72, 0.84, -0.02], [-HX - 0.03, 0, 0.02]); borrow(o, X.foeGear('pike'), [-0.4, 0.84, -0.02], [-HX - 0.03, 0, -0.03]);
      borrow(o, X.foeGear('greatsword'), [0.0, 1.5, 0.0], [HX + 0.04, HX, 0]);
      borrow(o, X.foeGear('kite'), [0.66, 0.68, 0.1], [-0.2, 0.1, 0.03], 0.9);
    }
    if (X.meleeParts && X.meleeParts('axe')) borrow(o, X.meleeParts('axe').parts, [0.3, 0.42, 0.0], [-0.04, HX, 0.03], 1.7);
    return [ppart('woodDark', wd, 0.8)].concat(sorted(o));
  };
  // the floor of a spike trap, two square: four iron plates, a hole for each spike (six by six), a frame of flat bar, nails
  PROP.spikeplate = () => {
    const s = 2, ir = [], dk = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) ir.push(cbx(s / 2 - 0.02, 0.024, s / 2 - 0.02, 0.004, sx * s / 4, 0.012, sz * s / 4));
    for (const [x, z, w, d] of [[0, -s / 2 + 0.03, s, 0.07], [0, s / 2 - 0.03, s, 0.07], [-s / 2 + 0.03, 0, 0.07, s], [s / 2 - 0.03, 0, 0.07, s]]) ir.push(cbx(w, 0.036, d, 0.006, x, 0.018, z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const k of [0.1, 0.5, 0.9]) { ir.push(ballN(0.014, [sx * (s / 2 - 0.03), 0.036, sz * k * (s / 2 - 0.06)], [1, 0.5, 1], 8, 5), ballN(0.014, [sx * k * (s / 2 - 0.06), 0.036, sz * (s / 2 - 0.03)], [1, 0.5, 1], 8, 5)); }
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const g = new THREE.CylinderGeometry(0.062, 0.062, 0.004, 10); g.translate(-s / 2 + (i + 0.5) * s / 6, 0.026, -s / 2 + (j + 0.5) * s / 6); dk.push(g); }
    return [ppart('iron', ir, 1, [0.5, 0.45, 0.4]), ppart('dark', dk, 1)];
  };
  // one spike of it: four-sided, drawn to a point, on a round foot (0.6 long about its middle)
  PROP.spike = () => { const a = new THREE.ConeGeometry(0.042, 0.52, 4).toNonIndexed(); a.computeVertexNormals(); a.translate(0, 0.04, 0); const b = new THREE.CylinderGeometry(0.046, 0.055, 0.1, 8); b.translate(0, -0.25, 0); return [{ g: boxUV(Geo.merge([a, b]), 3), m: 'iron' }]; };
  // a board one long, one wide (y), one thick (z), about its middle, its ends split and broken; a stake one high, cut to a point
  PROP.plank = () => [{ g: boxUV(ext([[-0.5, -0.5], [0.47, -0.5], [0.5, -0.2], [0.46, 0.05], [0.495, 0.2], [0.48, 0.5], [-0.49, 0.5], [-0.46, 0.25], [-0.5, 0.1], [-0.47, -0.2]], 1, 0.06), 1), m: 'wood' }];
  PROP.stake = () => { const g = Geo.merge([Geo.xf(new THREE.BoxGeometry(1, 0.86, 1), [0, 0.43, 0]), Geo.xf(new THREE.ConeGeometry(0.72, 0.16, 4).toNonIndexed(), [0, 0.93, 0], [0, Math.PI / 4, 0])]); g.computeVertexNormals(); return [{ g: boxUV(g, 1), m: 'woodDark' }]; };
  // a drain in the floor, one square: a frame, six bars, the dark under them
  PROP.drain = () => {
    const ir = [cbx(1, 0.03, 0.08, 0.006, 0, 0.015, -0.46), cbx(1, 0.03, 0.08, 0.006, 0, 0.015, 0.46), cbx(0.08, 0.03, 1, 0.006, -0.46, 0.015, 0), cbx(0.08, 0.03, 1, 0.006, 0.46, 0.015, 0)];
    for (let i = 0; i < 6; i++) ir.push(cbx(0.05, 0.022, 0.86, 0.008, -0.34 + i * 0.136, 0.014, 0));
    return [ppart('iron', ir, 1, [0.45, 0.45, 0.45]), ppart('dark', cbx(0.86, 0.004, 0.86, 0.001, 0, 0.004, 0), 1)];
  };
  // the stone at the middle of a guardian's sanctum, 1.6 m across, lying on its slab (levelgen.js ARENA.sanctum): a low round with two
  // rings cut into it, a star of eight points and a ring let into it in brass
  PROP.sigil = () => {
    const flat = (g, y) => { g.rotateX(-HX); g.translate(0, y, 0); return g; }, ring = (r, w, y) => flat(ext(arcPts(0, 0, r, 0, Math.PI * 2, 48).slice(1), 0.008, 0, [arcPts(0, 0, r - w, 0, Math.PI * 2, 48).slice(1)]), y);
    const st = []; for (let i = 0; i < 8; i++) { const l = i % 2 ? 0.27 : 0.43, w = i % 2 ? 0.045 : 0.06, a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); st.push(flat(ext([[0.1, 0], [0.17, -w], [l, 0], [0.17, w]].map(([x, y]) => [x * c - y * s, x * s + y * c]), 0.008, 0), 0.052)); }
    const top = new THREE.CylinderGeometry(0.77, 0.8, 0.05, 48).toNonIndexed(); top.computeVertexNormals(); top.translate(0, 0.025, 0);
    return [ppart('trim', top, 0.5, [1.12, 1.1, 1.06]), ppart('dark', [ring(0.72, 0.035, 0.05), ring(0.5, 0.02, 0.05)], 1), ppart('brass', [ring(0.6, 0.035, 0.052), flat(ext(arcPts(0, 0, 0.06, 0, Math.PI * 2, 20).slice(1), 0.008, 0), 0.052), ...st], 2)];
  };
  // ---- (3) cloth, bones, crystal ----
  // a banner one long hanging from the origin, 1.1 wide: in folds, its foot cut to two tails and frayed (uv across and down it, as
  // the plain sheet it replaces had); the device on it - a ring and a cross - a hair before the cloth
  PROP.banner = () => {
    const g = sheet(-1, 0, () => 0.55, (x, v, u) => Math.sin(u * 6.5) * 0.03 * (1 - v * 0.7) + Math.sin(u * 2.3 + 1) * 0.02 * (1 - v), 12, 14, 0, (u) => 0.16 * (1 - Math.abs(u)) * (1 - Math.abs(u)) * 1.6 + 0.03 * Math.sin(u * 23) - 0.02);
    const ps = g.attributes.position, uv = new Float32Array(ps.count * 2); for (let i = 0; i < ps.count; i++) { uv[i * 2] = ps.getX(i) / 1.1 + 0.5; uv[i * 2 + 1] = ps.getY(i) + 1; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const dv = Geo.merge([ext(arcPts(0, -0.36, 0.2, 0, Math.PI * 2, 24).slice(1), 0.004, 0, [arcPts(0, -0.36, 0.15, 0, Math.PI * 2, 20).slice(1)]), cbx(0.05, 0.42, 0.004, 0.001, 0, -0.36, 0), cbx(0.26, 0.05, 0.004, 0.001, 0, -0.3, 0)]); dv.translate(0, 0, 0.035);
    return [{ g, m: 'cloth' }, { g: dv, m: 'dark' }];
  };
  // a rug one square: its field, a border let into it, a fringe at both ends
  PROP.rug = () => {
    const fr = []; for (let i = 0; i < 24; i++) for (const s of [-1, 1]) fr.push(cbx(0.012, 0.008, 0.07, 0.002, -0.48 + i / 23 * 0.96, 0.005, s * 0.535, [0, (i % 3 - 1) * 0.15, 0]));
    return [ppart('cloth2', cbx(1, 0.018, 1, 0.004, 0, 0.009, 0), 1), ppart('cloth2', [cbx(0.9, 0.004, 0.04, 0.001, 0, 0.02, -0.42), cbx(0.9, 0.004, 0.04, 0.001, 0, 0.02, 0.42), cbx(0.04, 0.004, 0.88, 0.001, -0.43, 0.02, 0), cbx(0.04, 0.004, 0.88, 0.001, 0.43, 0.02, 0),
      Geo.xf(cbx(0.2, 0.004, 0.2, 0.001, 0, 0.02, 0), null, [0, Math.PI / 4, 0])], 1, [1.9, 1.6, 1.0]), ppart('cloth2', fr, 1, [1.6, 1.4, 1.1])];
  };
  // a long bone, one long and one in radius about its middle: a thin shaft, knobbed ends. Ribs: two bows of bone lying on the floor
  PROP.longbone = () => [{ g: new THREE.LatheGeometry([[0.0005, -0.5], [1.3, -0.5], [1.75, -0.465], [1.6, -0.42], [1.0, -0.36], [0.85, 0], [1.0, 0.36], [1.6, 0.42], [1.75, 0.465], [1.3, 0.5], [0.0005, 0.5]].map((q) => new THREE.Vector2(q[0], q[1])), 6), m: 'bone' }];
  PROP.ribs = () => { const l = []; for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(0.17 - i * 0.02, 0.011, 4, 10, 2.3); g.rotateX(-HX + 0.15); g.rotateY(i * 0.5); g.translate(i * 0.06, 0.012, i * 0.05); l.push(g); } return [ppart('bone', l, 3)]; };
  // a crystal, two high and one in radius about its middle: a six-sided column, its faces unequal, drawn to a point off its axis
  PROP.crystal = () => {
    const g = new THREE.CylinderGeometry(0.8, 1, 1.5, 6, 1).toNonIndexed(); g.translate(0, -0.25, 0);
    const t = new THREE.ConeGeometry(0.8, 0.5, 6).toNonIndexed(); t.translate(0, 0.75, 0);
    const m = Geo.merge([g, t]), ps = m.attributes.position; for (let i = 0; i < ps.count; i++) { const y = ps.getY(i); if (y > 0.9) { ps.setX(i, 0.22); ps.setZ(i, -0.12); } else { const x = ps.getX(i), z = ps.getZ(i); ps.setX(i, x * (1 + 0.12 * Math.sin(Math.atan2(z, x) * 3 + 1))); } }
    m.computeVertexNormals(); return [{ g: m, m: 'ice' }];
  };
  // a tuft of grass, one high and about one across: blades from one root, each bent outward and drawn to a point, dark at the foot
  PROP.tuft = () => {
    const L = [], C = [];
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, len = 0.5 + ((i * 7) % 5) * 0.12, lean = 0.2 + ((i * 3) % 4) * 0.17, w = 0.016 + (i % 3) * 0.006;
      const g = sheet(0, len, (v) => w * (1 - v * v * 0.96) + 0.001, (x, v) => v * v * lean + x * 1.5 * (i % 2 ? 1 : -1) * v, 3, 1, 0);
      Geo.xf(g, [Math.cos(a) * 0.08 * (i % 4), 0, Math.sin(a) * 0.08 * (i % 4)], [0, a, 0]); L.push(g);
    }
    const g = Geo.merge(L), ps = g.attributes.position, col = new Float32Array(ps.count * 3);
    for (let i = 0; i < ps.count; i++) { const k = 0.34 + 0.66 * Math.min(1, ps.getY(i) / 0.7); col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k * 0.9; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return [{ g, m: 'tuft' }];
  };
  // the mouth of a furnace, one wide and one high, standing out of the wall at z = 0: an arched frame of iron, the fire behind it,
  // a grate of bars before the fire, its two doors swung open on their hinges, a hood over it
  PROP.furnacemouth = () => {
    const outer = [[0.6, 0], [0.6, 0.6]].concat(arcPts(0, 0.6, 0.6, 0, Math.PI, 16).slice(1), [[-0.6, 0]]), inner = [[0.44, 0.06], [0.44, 0.55]].concat(arcPts(0, 0.55, 0.44, 0, Math.PI, 14).slice(1), [[-0.44, 0.06]]);
    const ir = [ext(outer, 0.18, 0.025, [inner]).translate(0, 0, 0.09), cbx(1.5, 0.07, 0.5, 0.02, 0, 1.3, 0.22, [0.3, 0, 0]), cbx(1.3, 0.05, 0.34, 0.015, 0, 0.0, 0.2)];
    for (let i = 0; i < 6; i++) ir.push(prism(0.02, 0.5, [-0.36 + i * 0.144, 0.3, 0.15], null, 6));
    ir.push(prism(0.022, 0.86, [0, 0.54, 0.15], [0, 0, HX], 6));
    for (const sx of [-1, 1]) {
      ir.push(Geo.xf(cbx(0.44, 0.98, 0.035, 0.012, 0.22, 0.5, 0), [sx * 0.62, 0.02, 0.18], [0, sx > 0 ? -1.15 : Math.PI + 1.15, 0]));
      for (const y of [0.22, 0.8]) ir.push(prism(0.03, 0.14, [sx * 0.62, y, 0.18], null, 8));
    }
    const fire = ext(inner, 0.01, 0).translate(0, 0, 0.03);
    return [ppart('iron', ir, 1.5, [0.5, 0.46, 0.42]), { g: fire, m: 'lava', tint: null }];
  };
  // ---- ice. An icicle (in place of a cone one in radius and one high about its middle, its point up): knotted, a little bent,
  // runnels down it. A sheath of ice about a pillar (in place of a rod): spread at its foot, its upper edge ragged. A block of ice
  // (in place of a box): its corners gone, its faces uneven. Ice run down a wall and frozen (one wide, one high, one thick, its
  // back at z = 0): in ribs, ending in a row of points
  PROP.icicle = () => {
    const g = new THREE.LatheGeometry(spl([[0.0005, 0.5], [0.09, 0.44], [0.17, 0.3], [0.3, 0.16], [0.42, 0.0], [0.62, -0.2], [0.72, -0.34], [1.0, -0.46], [1.08, -0.5], [0.0005, -0.5]], 22), 9), ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), a = Math.atan2(z, x), k = 1 + 0.13 * Math.sin(a * 3 + y * 7) + 0.06 * Math.sin(y * 19); ps.setX(i, x * k + Math.sin(y * 4.2) * 0.07 * (y + 0.5)); ps.setZ(i, z * k); }
    g.computeVertexNormals(); return [{ g, m: 'ice' }];
  };
  PROP.icesheath = () => {
    const g = new THREE.LatheGeometry([[1.3, -0.5], [1.14, -0.42], [1.03, -0.22], [1.0, 0.1], [0.97, 0.36], [0.86, 0.5]].map((q) => new THREE.Vector2(q[0], q[1])), 26), ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), a = Math.atan2(z, x), k = 1 + 0.07 * Math.sin(a * 5) + 0.04 * Math.sin(a * 11 + y * 3); ps.setXYZ(i, x * k, y > 0.3 ? y + 0.1 * Math.sin(a * 4 + 1) - 0.08 : y, z * k); }
    g.computeVertexNormals(); return [{ g, m: 'ice' }];
  };
  PROP.iceblock = () => {
    const b = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), ps = b.attributes.position;
    for (let i = 0; i < ps.count; i++) { let x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i); const r = Math.hypot(x, y, z), cut = Math.max(0, r - 0.62) * 0.55, n = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5; const j = (n - Math.floor(n) - 0.5) * 0.05; x *= 1 - cut + j; z *= 1 - cut - j; if (y > -0.49) y *= 1 - cut * 0.8; ps.setXYZ(i, x, y, z); }
    const g = b.toNonIndexed(); g.computeVertexNormals(); return [{ g, m: 'ice' }];
  };
  PROP.icefall = () => [{ g: boxUV(Geo.merge([sheet(0, 1, () => 0.5, (x, v, u) => (0.25 + 0.75 * Math.pow(Math.abs(Math.sin(u * 6.3 + 0.8)), 0.6)) * (0.3 + 0.7 * v), 8, 24, 0, (u) => 0.45 * Math.abs(Math.sin(u * 9.4 + 1.2)) + 0.18 * Math.sin(u * 23) + 0.1)]), 0.4), m: 'ice' }];
  // a crate, a metre each way, standing on y = 0: boards with gaps (a dark box inside shows through them), a frame and a brace on
  // each of its four sides, boards over the top, iron caps at the corners, nail heads
  PROP.crate = () => {
    const bd = [], fr = [], ir = [];
    for (let i = 0; i < 4; i++) { const y = 0.1325 + i * 0.245;
      for (const sg of [-1, 1]) { bd.push(cbx(0.97, 0.225, 0.03, 0.006, 0, y, sg * 0.485)); bd.push(cbx(0.03, 0.225, 0.97, 0.006, sg * 0.485, y, 0)); }
      bd.push(cbx(0.97, 0.03, 0.225, 0.006, 0, 0.985, -0.3675 + i * 0.245)); }
    for (const sg of [-1, 1]) {
      for (const y of [0.05, 0.95]) { fr.push(cbx(1.0, 0.09, 0.028, 0.005, 0, y, sg * 0.514)); fr.push(cbx(0.028, 0.09, 1.0, 0.005, sg * 0.514, y, 0)); }
      for (const e of [-1, 1]) { fr.push(cbx(0.09, 0.82, 0.028, 0.005, e * 0.455, 0.5, sg * 0.514)); fr.push(cbx(0.028, 0.82, 0.09, 0.005, sg * 0.514, 0.5, e * 0.455)); }
      fr.push(cbx(1.1, 0.085, 0.026, 0.004, 0, 0.5, sg * 0.512, [0, 0, sg * 0.78])); fr.push(cbx(0.026, 0.085, 1.1, 0.004, sg * 0.512, 0.5, 0, [sg * 0.78, 0, 0]));
      for (const e of [-1, 1]) for (const y of [0.05, 0.95]) { ir.push(ballN(0.013, [e * 0.455, y, sg * 0.53], null, 8, 5)); ir.push(ballN(0.013, [sg * 0.53, y, e * 0.455], null, 8, 5)); }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.06, 0.94]) ir.push(cbx(0.125, 0.125, 0.125, 0.012, sx * 0.475, y, sz * 0.475));
    return [ppart('wood', bd, 1.2), ppart('woodDark', fr.concat([cbx(0.93, 0.95, 0.93, 0.004, 0, 0.485, 0)]), 1.2), ppart('iron', ir, 2)];
  };
  X.propGeo = function (name) { if (propC[name] !== undefined) return propC[name]; let r = null; const t0 = performance.now(); try { r = PROP[name] ? PROP[name]() : null; if (r) for (const q of r) if (q && q.g) q.g = Geo.weld(q.g); } catch (e) { console.warn('gfx: no prop', name, e); (X.propErr = X.propErr || {})[name] = String(e && e.stack).slice(0, 300); r = null; } X.stats.prop = (X.stats.prop || 0) + (performance.now() - t0); return (propC[name] = r); };

  // ---- what is thrown (grenfx.js), in metres about its middle: lists of parts { g, m (which of grenfx's materials), tag }. A part
  // with a tag is one grenfx moves by itself (the water skin that wobbles, the rings that turn, a light that blinks) ----
  const GREN = {}, grenC = {};
  const gq = (m, list, tag) => ({ g: Geo.merge(Array.isArray(list) ? list : [list]), m, tag: tag || null });
  const can = (r, h) => hl([[0.0005, -h / 2], [r * 0.9, -h / 2], [r, -h / 2 + 0.006], [r * 1.03, -h / 2 + 0.012], [r, -h / 2 + 0.018], [r, -h * 0.18], [r * 1.025, -h * 0.15], [r, -h * 0.12], [r, h * 0.12], [r * 1.025, h * 0.15], [r, h * 0.18], [r, h / 2 - 0.018], [r * 1.03, h / 2 - 0.012], [r, h / 2 - 0.006], [r * 0.9, h / 2], [0.0005, h / 2]], 1, 1, 18);
  const gband = (r, y, hh) => hl([[r * 1.008, y - hh / 2], [r * 1.02, y - hh / 2 + 0.002], [r * 1.02, y + hh / 2 - 0.002], [r * 1.008, y + hh / 2]], 1, 1, 18);
  const fuze = (top) => hl([[0.0005, top - 0.004], [0.03, top - 0.004], [0.031, top + 0.006], [0.022, top + 0.012], [0.022, top + 0.034], [0.015, top + 0.042], [0.0005, top + 0.042]], 1, 1, 12);
  // the spoon down the side from the fuze, the ring of the pin
  const spoon = (top, r) => {
    const l = ext([[0.0, top + 0.046], [0.028, top + 0.044], [r + 0.012, top - 0.03], [r + 0.016, top - 0.1], [r + 0.011, top - 0.1], [r + 0.007, top - 0.032], [0.025, top + 0.038], [0.0, top + 0.04]], 0.022, 0.002);
    const ring = new THREE.TorusGeometry(0.02, 0.003, 5, 14); ring.rotateY(0.5); ring.translate(-0.036, top + 0.028, 0);
    return { lever: l, ring: Geo.merge([ring, prism(0.003, 0.05, [-0.008, top + 0.028, 0], [0, 0, HX], 5)]) };
  };
  const dots = (r, y, n, rad, a0) => { const l = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + i / n * Math.PI * 2, g = new THREE.CylinderGeometry(rad, rad, 0.004, 8); g.rotateX(HX); g.rotateY(-a + HX); g.translate(Math.cos(a) * (r + 0.001), y, Math.sin(a) * (r + 0.001)); l.push(g); } return l; };
  // the fragmentation grenade: cast iron in eight columns and five rows of square knobs, the grooves between them cut with sloping
  // sides (as a mould leaves them); the faces of the knobs flat, to catch the light. Its points are laid where the grooves and their
  // walls are (an even grid misses the narrow grooves across it); the fuze of steel, the spoon, the pin and its ring
  const FRAG = spl([[0.0005, -0.1], [0.045, -0.096], [0.072, -0.06], [0.08, -0.01], [0.076, 0.04], [0.058, 0.08], [0.034, 0.096], [0.0005, 0.099]], 60);
  const fragR = (y) => { for (let i = 1; i < FRAG.length; i++) if (FRAG[i].y >= y) { const a = FRAG[i - 1], b = FRAG[i], k = (y - a.y) / Math.max(1e-6, b.y - a.y); return a.x + (b.x - a.x) * k; } return 0.0005; };
  GREN.g_frag = () => {
    const ROW = [0, 0.13, 0.27, 0.73, 0.87], COL = [0, 0.12, 0.25, 0.5, 0.75, 0.88], Y0 = -0.082, RH = 0.034, ys = [-0.1, -0.097, -0.092, -0.087], fy = [], fa = [];
    for (let r = 0; r < 5; r++) for (const f of ROW) { ys.push(Y0 + (r + f) * RH); fy.push(f); }
    ys.push(Y0 + 5 * RH); fy.push(0); for (const y of [0.092, 0.096, 0.099]) ys.push(y);
    const as = []; for (let c = 0; c < 8; c++) for (const f of COL) { as.push((c + f) / 8 * Math.PI * 2); fa.push(f); } as.push(Math.PI * 2); fa.push(0);
    const gw = (f, w) => { const d = Math.min(f, 1 - f); return d < 1e-4 ? 1 : d <= w + 1e-4 ? 0.4 : 0; };
    const pos = [], idx = [], na = as.length;
    ys.forEach((y, i) => { const inRow = i >= 4 && i < 4 + 26, fr = inRow ? fy[i - 4] : 1, R = fragR(y); as.forEach((a, j) => { const g = inRow ? Math.max(gw(fr, 0.13), gw(fa[j], 0.12)) : 0, k = 1 - 0.1 * g; pos.push(Math.cos(a) * R * k, y, Math.sin(a) * R * k); }); });
    for (let i = 0; i + 1 < ys.length; i++) for (let j = 0; j + 1 < na; j++) { const a = i * na + j, b = a + 1, c = a + na, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const uv = []; for (let i = 0; i < ys.length; i++) for (let j = 0; j < na; j++) uv.push(as[j] / (Math.PI * 2) * 3, ys[i] * 12); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const s = spoon(0.1, 0.07);
    return [gq('iron', g.toNonIndexed()), gq('tin', fuze(0.1)), gq('tin', s.lever, 'spoon'), gq('brassOld', s.ring, 'pin')];
  };
  // the incendiary: a tin painted a dull red, a glass let into its side with the oil behind it, a band of brass, a fuze and spoon
  GREN.g_fire = () => { const s = spoon(0.088, 0.05); return [gq('cRed', can(0.05, 0.17)), gq('brassOld', gband(0.05, 0.052, 0.014)), gq('iron', [gband(0.05, -0.03, 0.062), fuze(0.088)]), gq('oil', ball(0.03, [0, -0.03, 0.036], [0.8, 0.85, 0.55])), gq('tin', s.lever, 'spoon'), gq('brassOld', s.ring, 'pin')]; };
  // the water skin: a bladder of hide tied at the neck with a blue rag (the bladder: one in radius, it wobbles)
  GREN.g_water = () => [
    gq('hide', new THREE.LatheGeometry(spl([[0.0005, -1], [0.55, -0.95], [0.92, -0.6], [1.0, -0.1], [0.86, 0.4], [0.5, 0.8], [0.26, 1.02], [0.2, 1.12], [0.0005, 1.14]], 22), 18), 'bag'),
    gq('cBlue', [new THREE.TorusGeometry(0.25, 0.07, 6, 14).rotateX(HX).translate(0, 1.04, 0), ext([[0, 0], [0.5, 0.12], [0.62, -0.25], [0.3, -0.42], [0.1, -0.1]], 0.03, 0).translate(0.15, 1.05, 0), ext([[0, 0], [-0.4, 0.2], [-0.56, -0.2], [-0.2, -0.36]], 0.03, 0).translate(-0.15, 1.05, 0.05),
      hl([[0.95, -0.28], [1.0, -0.26], [1.01, -0.1], [0.97, -0.08]], 1, 1, 18)], 'onbag'),
    gq('rope', hl([[0.0005, 1.12], [0.16, 1.12], [0.22, 1.2], [0.2, 1.3], [0.0005, 1.28]], 1, 1, 10), 'onbag')];
  // the freezing can: bare tin with two blue bands, rime on its shoulder, a fuze
  GREN.g_cryo = () => {
    const rime = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 0.04 + (i % 7) * 0.0055, r = Math.min(0.0485, 0.0485 - Math.max(0, y - 0.066) * 0.9) + 0.0006, g = new THREE.IcosahedronGeometry(0.0022 + (i % 4) * 0.0011, 0); g.scale(1.4, 0.7, 1); g.rotateY(-a); g.translate(Math.cos(a) * r, y, Math.sin(a) * r); rime.push(g); }
    const s = spoon(0.082, 0.048);
    return [gq('tin', [can(0.048, 0.16), fuze(0.082), prism(0.008, 0.004, [0, 0.127, 0], null, 10)]), gq('tin', s.lever, 'spoon'), gq('cBlue', [gband(0.048, 0.036, 0.018), gband(0.048, -0.04, 0.018)]), gq('ice', rime), gq('brassOld', s.ring, 'pin')];
  };
  // the shock charge: an insulator of glazed clay in three skirts, wound with copper wire, two rods out of its head with brass terminals
  GREN.g_shock = () => {
    const coil = []; for (let i = 0; i < 7; i++) coil.push(new THREE.TorusGeometry(0.039, 0.0035, 4, 16).rotateX(HX + 0.06).translate(0, -0.052 + i * 0.009, 0));
    return [gq('ceramicW', hl([[0.0005, -0.08], [0.04, -0.08], [0.046, -0.07], [0.036, -0.06], [0.036, 0.008], [0.056, 0.016], [0.058, 0.024], [0.034, 0.034], [0.034, 0.044], [0.05, 0.052], [0.052, 0.06], [0.03, 0.07], [0.028, 0.082], [0.0005, 0.084]], 1, 1, 18)),
      gq('copper', coil), gq('tin', [prism(0.005, 0.06, [0.014, 0.11, 0], null, 6), prism(0.005, 0.06, [-0.014, 0.11, 0], null, 6)]), gq('brassOld', [prism(0.0075, 0.007, [0.014, 0.142, 0], null, 6), prism(0.0075, 0.007, [-0.014, 0.142, 0], null, 6), prism(0.0058, 0.004, [0.014, 0.147, 0], null, 8), prism(0.0058, 0.004, [-0.014, 0.147, 0], null, 8)])];
  };
  // the gas can: brass gone green, vents in a ring about its middle, a green band, a fuze and spoon
  GREN.g_toxic = () => { const s = spoon(0.084, 0.05); return [gq('verdigris', can(0.05, 0.16)), gq('cGreen', gband(0.05, 0.05, 0.016)), gq('dark', dots(0.05, 0, 8, 0.0065).concat(dots(0.05, -0.022, 8, 0.0065, 0.39))), gq('cGreen', gband(0.05, -0.052, 0.006)), gq('iron', fuze(0.084)), gq('tin', s.lever, 'spoon'), gq('brassOld', s.ring, 'pin')]; };
  // the smoke can: a tall tin painted a dark grey worn through to the iron, a broad band of dull ochre and a thin pale one (what it is,
  // told at a glance among the others), four ports under its shoulder the smoke pours from, a fuze and spoon
  GREN.g_smoke = () => { const s = spoon(0.09, 0.044); return [gq('cGrey', can(0.044, 0.18)), gq('cYellow', gband(0.044, 0.004, 0.034)), gq('cWhite', gband(0.044, -0.06, 0.008)), gq('dark', dots(0.044, 0.064, 4, 0.0075, 0.4)), gq('iron', fuze(0.09)), gq('tin', s.lever, 'spoon'), gq('brassOld', s.ring, 'pin')]; };
  // the limpet: an iron puck with teeth round its rim, set in a pad of dark glue that has run (its light: grenfx's own)
  GREN.g_sticky = () => {
    const teeth = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; teeth.push(spike(0.011, 0.03, [Math.cos(a) * 0.072, -0.012, Math.sin(a) * 0.072], [Math.PI * 0.72, -a + HX, 0], 4)); }
    return [gq('iron', [hl([[0.0005, -0.022], [0.066, -0.022], [0.072, -0.014], [0.072, 0.012], [0.062, 0.022], [0.03, 0.026], [0.0005, 0.026]], 1, 1, 18)].concat(teeth)),
      gq('goo', [ball(0.078, [0, -0.024, 0], [1, 0.3, 1]), ball(0.02, [0.068, -0.036, 0.02], [1, 0.6, 1]), ball(0.016, [-0.05, -0.04, 0.05], [1, 0.7, 1]), ball(0.018, [-0.03, -0.038, -0.064], [1, 0.6, 1])]), gq('tin', new THREE.TorusGeometry(0.02, 0.004, 4, 10).rotateX(HX).translate(0, 0.027, 0))];
  };
  // the flash charge: a steel tube pierced in two rings, capped at both ends, two pale bands, a fuze and spoon
  GREN.g_flash = () => { const s = spoon(0.084, 0.044); return [gq('tin', [can(0.044, 0.16), fuze(0.084)]), gq('tin', s.lever, 'spoon'), gq('cWhite', [gband(0.044, 0.058, 0.01), gband(0.044, -0.058, 0.01)]), gq('dark', dots(0.044, 0.024, 6, 0.008).concat(dots(0.044, -0.024, 6, 0.008, 0.52))), gq('brassOld', s.ring, 'pin')]; };
  // the void charge: a heavy ball of iron in two halves joined at a seam, a lens of black glass let into its face, in a cage of two iron
  // hoops (they turn)
  GREN.g_hole = () => [gq('iron', new THREE.SphereGeometry(0.072, 24, 16)), gq('dark', [new THREE.TorusGeometry(0.0726, 0.0024, 4, 32).rotateX(HX + 0.3), new THREE.TorusGeometry(0.0726, 0.0024, 4, 32).rotateX(HX - 0.3)]), gq('black', [ball(0.022, [0, 0.0, 0.062], [1, 1, 0.45])]), gq('tin', [new THREE.TorusGeometry(0.023, 0.0028, 5, 18).translate(0, 0, 0.066)]),
    gq('iron', new THREE.TorusGeometry(0.105, 0.006, 5, 28), 'ring0'), gq('iron', new THREE.TorusGeometry(0.09, 0.005, 5, 26), 'ring1')];
  // the nail bomb: a ball of clay with nails driven into it all round, tied crosswise with cord
  GREN.g_nail = () => {
    const g = new THREE.IcosahedronGeometry(0.072, 2), ps = g.attributes.position; for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = 1 + 0.05 * Math.sin(x * 70 + y * 40) + 0.04 * Math.sin(z * 90 + x * 30); ps.setXYZ(i, x * k, y * k * 0.94, z * k); } g.computeVertexNormals();
    const nails = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, b = Math.asin(((i * 5) % 13) / 6.5 - 1), d = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; nails.push(Geo.rod([d[0] * 0.055, d[1] * 0.055, d[2] * 0.055], [d[0] * 0.1, d[1] * 0.1, d[2] * 0.1], 0.0035, 5, 0.003), ball(0.0075, [d[0] * 0.1, d[1] * 0.1, d[2] * 0.1], [1, 1, 1])); }
    return [gq('clay', g), gq('tin', nails), gq('rope', [new THREE.TorusGeometry(0.074, 0.005, 4, 22).rotateX(0.2), new THREE.TorusGeometry(0.074, 0.005, 4, 22).rotateY(HX).rotateZ(0.15)])];
  };
  // the shatter charge: a pale crystal of six sides held in a cage of steel - four bows between two rings
  GREN.g_shatter = () => {
    const cr = Geo.merge([new THREE.ConeGeometry(0.05, 0.085, 6).toNonIndexed().translate(0, 0.0425, 0), new THREE.ConeGeometry(0.05, 0.085, 6).toNonIndexed().rotateX(Math.PI).translate(0, -0.0425, 0)]); cr.computeVertexNormals();
    const cage = [new THREE.TorusGeometry(0.022, 0.004, 4, 12).rotateX(HX).translate(0, 0.098, 0), new THREE.TorusGeometry(0.022, 0.004, 4, 12).rotateX(HX).translate(0, -0.098, 0)];
    for (let i = 0; i < 4; i++) { const a = i * HX + 0.4, c = Math.cos(a), s = Math.sin(a); cage.push(tubeR([[c * 0.022, 0.098, s * 0.022], [c * 0.06, 0.055, s * 0.06], [c * 0.068, 0, s * 0.068], [c * 0.06, -0.055, s * 0.06], [c * 0.022, -0.098, s * 0.022]], 0.0035, 4, 12)); }
    return [gq('ice', cr), gq('tin', cage)];
  };
  // dynamite: three sticks in waxed paper, their ends folded in, bound twice with cord (the fuse and its spark: grenfx's own)
  GREN.g_dyna = () => {
    const st = [], pos = [[-0.056, -0.015], [0, 0.03], [0.056, -0.015]], tie = (y) => tubeR([[-0.084, y, -0.015], [-0.07, y, 0.02], [0, y, 0.062], [0.07, y, 0.02], [0.084, y, -0.015], [0.06, y, -0.046], [0, y, -0.03], [-0.06, y, -0.046], [-0.084, y, -0.015]], 0.004, 4, 28);
    for (const p of pos) st.push(Geo.xf(hl([[0.0005, -0.112], [0.012, -0.112], [0.02, -0.12], [0.028, -0.116], [0.028, 0.116], [0.02, 0.12], [0.012, 0.112], [0.0005, 0.112]], 1, 1, 12), [p[0], 0, p[1]]));
    return [gq('paperOld', st), gq('rope', [tie(-0.07), tie(-0.062), tie(0.07), tie(0.078)]), gq('dark', [ball(0.01, [0, 0.114, 0.03], [1, 0.5, 1])])];
  };
  // the acid (強酸瓶): a chemist's bottle of thick clear glass, broad in the shoulder and short in the neck, its stopper ground to fit and
  // tied down with a cord; what is in it a heavy dirty yellow; a paper label round its front, eaten brown at one edge
  GREN.g_bane = () => {
    const glass = hl([[0.0005, -0.078], [0.029, -0.078], [0.0335, -0.075], [0.035, -0.069], [0.035, 0.006], [0.0335, 0.016], [0.028, 0.026], [0.0185, 0.033], [0.0145, 0.039], [0.014, 0.056], [0.0185, 0.058], [0.0195, 0.0615], [0.0185, 0.065], [0.0118, 0.066],
      [0.0108, 0.058], [0.0108, 0.04], [0.0165, 0.0305], [0.0262, 0.0235], [0.0312, 0.014], [0.0325, 0.005], [0.0325, -0.068], [0.031, -0.072], [0.0005, -0.0725]], 1, 1, 22);
    const acid = hl([[0.0005, -0.0722], [0.0305, -0.0718], [0.032, -0.068], [0.032, -0.004], [0.0312, -0.0028], [0.0005, -0.0036]], 1, 1, 22);
    const stop = hl([[0.0005, 0.044], [0.0092, 0.044], [0.0112, 0.066], [0.0105, 0.07], [0.0125, 0.074], [0.0185, 0.079], [0.02, 0.086], [0.0165, 0.093], [0.008, 0.0965], [0.0005, 0.097]], 1, 1, 14);
    const label = new THREE.CylinderGeometry(0.0354, 0.0354, 0.042, 12, 1, true, -0.95, 1.9).translate(0, -0.036, 0), stain = new THREE.CylinderGeometry(0.0357, 0.0357, 0.013, 5, 1, true, 0.5, 0.46).translate(0, -0.05, 0);
    const cord = []; for (const a of [0.4, 1.97, 3.54, 5.11]) cord.push(tubeR([[Math.cos(a) * 0.0152, 0.05, Math.sin(a) * 0.0152], [Math.cos(a) * 0.0212, 0.0655, Math.sin(a) * 0.0212], [Math.cos(a) * 0.021, 0.084, Math.sin(a) * 0.021], [Math.cos(a) * 0.009, 0.0985, Math.sin(a) * 0.009], [0, 0.0995, 0]], 0.0011, 4, 10));
    return [gq('acid', acid), gq('glass', [glass, stop]), gq('cloth', label), gq('hide', stain), gq('rope', tieG(0.0145, 0.05, 0.016).concat(cord))];
  };
  // the decoy: a hand bell of old brass on a turned wooden handle, its clapper showing
  GREN.g_decoy = () => [gq('brassOld', [hl([[0.0005, 0.045], [0.02, 0.045], [0.03, 0.03], [0.038, -0.01], [0.05, -0.045], [0.07, -0.062], [0.072, -0.07], [0.064, -0.07], [0.046, -0.05], [0.032, -0.012], [0.0005, 0.03]], 1, 1, 20), new THREE.TorusGeometry(0.036, 0.0025, 4, 20).rotateX(HX).translate(0, 0.0, 0)]),
    gq('wood', hl([[0.0005, 0.045], [0.012, 0.045], [0.01, 0.06], [0.016, 0.075], [0.017, 0.1], [0.011, 0.118], [0.015, 0.128], [0.0005, 0.134]], 1, 1, 10)), gq('iron', [ball(0.014, [0, -0.062, 0]), prism(0.003, 0.06, [0, -0.03, 0], null, 5)])];
  X.grenGeo = function (id) { if (grenC[id] !== undefined) return grenC[id]; let r = null; try { r = GREN[id] ? GREN[id]() : null; } catch (e) { console.warn('gfx: no grenade', id, e); (X.propErr = X.propErr || {})[id] = String(e && e.stack).slice(0, 300); r = null; } return (grenC[id] = r); };

  // ---- what a shop shows on its stands and what lies about to be picked up (game.js, combat.js), in metres about its middle: lists
  // of parts { g, m }. 'rc' is the part that takes the colour of the thing's rarity ----
  const WARE = {}, wareC = {};
  // an anvil with its horn, a hammer laid across it
  WARE.forge = () => [
    gq('iron', [ext([[-0.2, 0.07], [0.12, 0.07], [0.25, 0.052], [0.12, 0.02], [0.06, -0.02], [0.06, -0.05], [0.13, -0.09], [0.13, -0.12], [-0.13, -0.12], [-0.13, -0.09], [-0.06, -0.05], [-0.06, -0.02], [-0.2, 0.02]], 0.11, 0.01)]),
    gq('steel', [rbx(0.3, 0.012, 0.1, 0.003, -0.04, 0.074, 0), rbx(0.06, 0.055, 0.11, 0.008, -0.08, 0.125, 0.02, [0, 0.6, 0])]),
    gq('wood', tubeR([[-0.08, 0.125, 0.02], [0.02, 0.118, -0.06], [0.15, 0.112, -0.16]], (t) => 0.012 + t * 0.003, 6, 6))];
  // a thick book lying shut: boards of hide with corner irons and two clasps, the leaves between, a lozenge let into its cover
  WARE.tome = () => {
    const gd = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) gd.push(rbx(0.05, 0.004, 0.05, 0.001, sx * 0.125, 0.047, sz * 0.175), rbx(0.05, 0.004, 0.05, 0.001, sx * 0.125, -0.047, sz * 0.175));
    for (const z of [-0.1, 0.1]) gd.push(rbx(0.05, 0.1, 0.02, 0.003, 0.152, 0, z), rbx(0.012, 0.03, 0.03, 0.004, 0.158, 0, z));
    return [gq('leather', [rbx(0.3, 0.014, 0.4, 0.005, 0, 0.038, 0), rbx(0.3, 0.014, 0.4, 0.005, 0, -0.038, 0), rbx(0.022, 0.09, 0.4, 0.01, -0.15, 0, 0)].concat([-0.12, 0, 0.12].map((z) => rbx(0.03, 0.094, 0.018, 0.006, -0.152, 0, z)))),
      gq('page', rbx(0.27, 0.064, 0.38, 0.003, 0.012, 0, 0)), gq('gold', gd), gq('rc', Geo.xf(rbx(0.07, 0.006, 0.07, 0.002, 0, 0.047, 0), null, [0, Math.PI / 4, 0]))];
  };
  // a scroll: a roll of parchment on a rod with turned ends, its loose end hanging, tied, and sealed with wax
  WARE.skill = () => [
    gq('page', [hl([[0.0005, -0.17], [0.04, -0.17], [0.043, -0.16], [0.043, 0.16], [0.04, 0.17], [0.0005, 0.17]], 1, 1, 16).rotateZ(HX), sheet(-0.13, 0, () => 0.165, (x, v) => 0.042 - (1 - v) * (1 - v) * 0.05 + Math.sin(v * 5) * 0.004, 5, 4, 0.003).translate(0, 0.01, 0)]),
    gq('wood', [prism(0.012, 0.44, [0, 0, 0], [0, 0, HX], 8), ball(0.022, [-0.225, 0, 0], [1.2, 1, 1]), ball(0.022, [0.225, 0, 0], [1.2, 1, 1])]),
    gq('leather', [new THREE.TorusGeometry(0.045, 0.004, 4, 16).rotateY(HX).translate(0.03, 0, 0), new THREE.TorusGeometry(0.045, 0.004, 4, 16).rotateY(HX).translate(-0.04, 0, 0)]),
    gq('rc', hl([[0.0005, 0], [0.026, 0], [0.03, 0.006], [0.02, 0.012], [0.0005, 0.012]], 1, 1, 12).rotateX(HX).translate(0, -0.03, 0.045))];
  // a breastplate: keeled, flared at the hip, a gorget at its neck, a roll at each arm
  WARE.armor = () => [
    gq('plate', [hl([[0.0005, -0.17], [0.12, -0.17], [0.135, -0.15], [0.118, -0.07], [0.145, 0.03], [0.155, 0.1], [0.13, 0.16], [0.075, 0.172], [0.062, 0.19], [0.068, 0.2], [0.05, 0.205], [0.0005, 0.2]], 1.25, 0.78, 20),
      ball(0.05, [0, 0.03, 0.09], [0.5, 2.6, 0.8]), ball(0.05, [0.17, 0.13, 0], [0.8, 0.9, 1.5]), ball(0.05, [-0.17, 0.13, 0], [0.8, 0.9, 1.5])]),
    gq('leather', [rbx(0.04, 0.012, 0.2, 0.004, 0.13, 0.19, 0), rbx(0.04, 0.012, 0.2, 0.004, -0.13, 0.19, 0), hl([[0.137, -0.158], [0.142, -0.15], [0.142, -0.13], [0.137, -0.122]], 1.25, 0.78, 20)])];
  // a medal of old gold on its chain: a raised rim, a cross and four pellets, a stone at its heart
  WARE.relic = () => {
    const ch = []; for (let i = 0; i < 9; i++) { const g = new THREE.TorusGeometry(0.014, 0.0035, 4, 8); if (i % 2) g.rotateY(HX); const a = (i - 4) * 0.17; g.translate(Math.sin(a) * 0.11, 0.12 + Math.cos(a) * 0.1 + Math.abs(i - 4) * 0.004, 0); ch.push(g); }
    const face = [hl([[0.0005, -0.01], [0.1, -0.01], [0.108, -0.004], [0.108, 0.004], [0.1, 0.01], [0.09, 0.006], [0.0005, 0.006]], 1, 1, 24).rotateX(HX), rbx(0.016, 0.13, 0.008, 0.002, 0, 0, 0.008), rbx(0.13, 0.016, 0.008, 0.002, 0, 0, 0.008), new THREE.TorusGeometry(0.016, 0.005, 4, 10).translate(0, 0.118, 0)];
    for (const [x, y] of [[0.045, 0.045], [-0.045, 0.045], [0.045, -0.045], [-0.045, -0.045]]) face.push(ball(0.011, [x, y, 0.008], [1, 1, 0.5]));
    return [gq('gold', face.concat(ch)), gq('rc', ball(0.018, [0, 0, 0.012], [1, 1, 0.6]))];
  };
  // a lantern of iron: a pitched cap with a ring, four posts, a foot, panes of glass (its flame is the game's own)
  WARE.revive = () => {
    const ir = [hl([[0.0005, 0.26], [0.02, 0.25], [0.05, 0.2], [0.13, 0.145], [0.135, 0.13], [0.0005, 0.13]], 1, 1, 4).rotateY(Math.PI / 4), rbx(0.2, 0.022, 0.2, 0.005, 0, -0.125, 0), rbx(0.15, 0.03, 0.15, 0.006, 0, -0.15, 0), new THREE.TorusGeometry(0.035, 0.006, 5, 14).translate(0, 0.29, 0)];
    for (const [x, z] of [[-0.085, -0.085], [0.085, -0.085], [-0.085, 0.085], [0.085, 0.085]]) ir.push(rbx(0.018, 0.25, 0.018, 0.004, x, 0.005, z));
    for (const y of [-0.04, 0.06]) for (const [x, z, w, d] of [[0, -0.085, 0.17, 0.008], [0, 0.085, 0.17, 0.008], [-0.085, 0, 0.008, 0.17], [0.085, 0, 0.008, 0.17]]) ir.push(rbx(w, 0.008, d, 0.002, x, y, z));
    const gl = []; for (const [x, z, w, d] of [[0, -0.083, 0.16, 0.003], [0, 0.083, 0.16, 0.003], [-0.083, 0, 0.003, 0.16], [0.083, 0, 0.003, 0.16]]) gl.push(rbx(w, 0.24, d, 0.001, x, 0.005, z));
    return [gq('iron', ir), gq('glass', gl)];
  };
  // a sight for a gun: a tube swelling to a bell at each end, two turrets, a ring mount on a rail clamp
  WARE.attachment = () => [
    gq('iron', [hl([[0.0005, -0.16], [0.036, -0.16], [0.04, -0.15], [0.04, -0.1], [0.026, -0.085], [0.026, 0.06], [0.034, 0.075], [0.034, 0.15], [0.03, 0.16], [0.026, 0.15], [0.0005, 0.14]], 1, 1, 18).rotateZ(HX),
      prism(0.016, 0.03, [0, 0.036, 0], null, 10), prism(0.016, 0.03, [0, 0, 0.036], [HX, 0, 0], 10), rbx(0.03, 0.05, 0.062, 0.006, -0.03, -0.012, 0), rbx(0.03, 0.05, 0.062, 0.006, 0.04, -0.012, 0)]),
    gq('steel', [rbx(0.16, 0.022, 0.046, 0.004, 0.005, -0.05, 0), prism(0.008, 0.07, [-0.03, -0.05, 0], [HX, 0, 0], 6), prism(0.008, 0.07, [0.04, -0.05, 0], [HX, 0, 0], 6)]),
    gq('glass', [hl([[0.0005, 0], [0.03, 0], [0.0005, 0.004]], 1, 1, 14).rotateZ(-HX).translate(-0.146, 0, 0)])];
  // a flask: a round belly of glass, a neck, a cork under sealing wax, a tag on a cord; its liquor apart (the rarity's colour)
  WARE.potion = () => [
    gq('glass', hl([[0.0005, -0.1], [0.05, -0.1], [0.078, -0.07], [0.085, -0.03], [0.07, 0.02], [0.034, 0.05], [0.026, 0.07], [0.026, 0.11], [0.034, 0.116], [0.034, 0.124], [0.02, 0.124], [0.02, 0.06], [0.0005, 0.06]], 1, 1, 18)),
    gq('rc', hl([[0.0005, -0.092], [0.047, -0.092], [0.072, -0.066], [0.078, -0.03], [0.066, 0.008], [0.0005, 0.008]], 1, 1, 16)),
    gq('wood', hl([[0.0005, 0.1], [0.021, 0.1], [0.024, 0.14], [0.0005, 0.142]], 1, 1, 10)), gq('wax', hl([[0.022, 0.118], [0.032, 0.122], [0.03, 0.14], [0.02, 0.148], [0.0005, 0.15]], 1, 1, 10)),
    gq('leather', [new THREE.TorusGeometry(0.028, 0.003, 4, 14).rotateX(HX).translate(0, 0.09, 0), rbx(0.04, 0.05, 0.002, 0.001, 0.05, 0.055, 0.02, [0, 0.4, 0.5])])];
  // a rune stone: a flat pebble with a sign cut into its face - a ring and three strokes - that shows the colour of its rarity
  WARE.buff = () => {
    const g = new THREE.IcosahedronGeometry(0.13, 2), ps = g.attributes.position; for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = 1 + 0.06 * Math.sin(x * 30 + y * 17) + 0.05 * Math.sin(y * 40 + 1); ps.setXYZ(i, x * k * 0.9, y * k * 1.15, z * 0.34); } g.computeVertexNormals();
    return [gq('stone', g), gq('rc', [new THREE.TorusGeometry(0.05, 0.006, 4, 20).translate(0, 0.02, 0.042), rbx(0.012, 0.1, 0.008, 0.002, 0, -0.03, 0.043), rbx(0.012, 0.07, 0.008, 0.002, -0.03, -0.065, 0.04, [0, 0, -0.6]), rbx(0.012, 0.07, 0.008, 0.002, 0.03, -0.065, 0.04, [0, 0, 0.6])])];
  };
  // a coin, 0.09 in radius, struck: a raised rim, a cross on one face and a ring on the other (it turns about y)
  WARE.coin = () => [gq('gold', [hl([[0.0005, -0.008], [0.082, -0.008], [0.09, -0.012], [0.09, 0.012], [0.082, 0.008], [0.0005, 0.008]], 1, 1, 16).rotateX(HX), rbx(0.016, 0.1, 0.006, 0.002, 0, 0, 0.009), rbx(0.1, 0.016, 0.006, 0.002, 0, 0, 0.009), new THREE.TorusGeometry(0.045, 0.006, 4, 16).translate(0, 0, -0.008)])];
  X.wareGeo = function (name) { if (wareC[name] !== undefined) return wareC[name]; let r = null; try { r = WARE[name] ? WARE[name]() : null; } catch (e) { console.warn('gfx: no ware', name, e); (X.propErr = X.propErr || {})[name] = String(e && e.stack).slice(0, 300); r = null; } return (wareC[name] = r); };

  // ---- what is held in the hand while it is used (itemanim.js), in metres about the grip: lists of parts { g, m (which of
  // itemanim's materials), tag, at }. A part with a tag is one itemanim moves by itself (the liquor that goes down from its foot at
  // 'at', the plunger, the tube that is squeezed flat, the bandage that is wound on) ----
  const ITEM = {}, itemC = {};
  // (the surfaces they need that the rest of the game has not got, baked the same way when first asked for: [size, normal strength,
  // GLSL]. Pale where the material's colour is to tint them; the tin of the kit is painted in its own colours)
  const ISURF = {
    // unbleached cotton gauze: a loose plain weave, each thread its own thickness and swelling along its length, fuzz over it, the
    // gaps dark with the turn beneath, handled grey in patches
    linen: [512, 0.55, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float N = 64.; vec2 p = uv * N, c = floor(p), f = fract(p);
  float tw = .5 + .32 * vnA(vec2(c.x, uv.y * 7.), vec2(N, 7.), 1.), tf = .5 + .32 * vnA(vec2(uv.x * 7., c.y), vec2(7., N), 2.);
  float ow = mod(c.x + c.y, 2.);
  float qw = clamp(abs(f.x - .5) / (tw * .5), 0., 1.), qf = clamp(abs(f.y - .5) / (tf * .5), 0., 1.);
  float aw = sqrt(1. - qw * qw), af = sqrt(1. - qf * qf);
  float hw = aw * mix(.42, .62 + .38 * sin(f.y * 3.14159), ow), hf = af * mix(.42, .62 + .38 * sin(f.x * 3.14159), 1. - ow);
  float th = max(hw, hf), gap = step(.999, qw) * step(.999, qf);
  float fz = vnoise(uv * 320., 320., 5.), n1 = fbm(uv, 3., 7.), n2 = fbm(uv, 10., 8.);
  float dirt = smoothstep(.52, .78, n1 * .7 + n2 * .3);
  h = .3 + th * .5 + (fz - .5) * .08 - gap * .12;
  vec3 c0 = vec3(.88, .83, .72) * (.9 + (n2 - .5) * .14) * (.86 + th * .18) * (.96 + (fz - .5) * .1);
  c0 = mix(c0, vec3(.6, .55, .45), dirt * .5);
  c0 = mix(c0, vec3(.34, .3, .24), gap * .8);
  col = S(c0); rough = .94; metal = 0.;
}`],
    // the end of a roll of it: the turns wound tight in a spiral, the cut threads showing end on, the seams between turns dark
    rollEnd: [256, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv - .5; float r = length(q) * 2., a = atan(q.y, q.x) / 6.2831853;
  float w = (fbm(uv, 5., 3.) - .5) * .7, s = r * 17. - a + w, d = abs(fract(s) - .5);
  float seam = smoothstep(.3, .5, d), fib = vnoise(vec2(a * 900., r * 68.), 900., 6.), n1 = fbm(uv, 4., 9.);
  h = .6 - seam * .45 + (fib - .5) * .18 - smoothstep(.85, 1., r) * .2;
  vec3 c = vec3(.84, .79, .68) * (.92 + (fib - .5) * .16) * (.95 + (n1 - .5) * .1);
  c = mix(c, vec3(.42, .38, .31), seam * .7);
  c = mix(c, vec3(.62, .57, .47), smoothstep(.6, 1., r) * .35);
  col = S(c); rough = .95; metal = 0.;
}`],
    // a forearm's skin: fine creases, pores, a few hairs along it, weathered and grimed in patches
    skin: [256, 0.45, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 14., 2.), pr = vnoise(uv * 180., 180., 3.);
  vec3 v = voro(uv, 46., 4.); float cl = smoothstep(.0, .07, v.y - v.x);
  float hair = smoothstep(.95, .995, vnA(vec2(uv.x * 140., uv.y * 9.), vec2(140., 9.), 6.)) * smoothstep(.45, .7, fbm(uv, 5., 7.));
  float grime = smoothstep(.55, .85, fbm(uv, 4., 9.) + (n2 - .5) * .3);
  h = .5 + cl * .07 - smoothstep(.72, .95, pr) * .12 + (n2 - .5) * .1;
  vec3 c = mix(vec3(.66, .54, .46), vec3(.55, .43, .36), n1);
  c *= .93 + (n2 - .5) * .14; c = mix(c, vec3(.4, .32, .26), grime * .45); c = mix(c, vec3(.22, .16, .12), hair * .55);
  col = S(c); rough = .58 + (n2 - .5) * .16 + grime * .22; metal = 0.;
}`],
    // a paper label, foxed and darkened to its edges, four lines of brown ink in a hand and a heading (laid on 0..1 once, not repeated)
    label: [256, 0.3, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 30., 2.);
  float row = uv.y * 6., ri = floor(row), ry = fract(row);
  float word = step(.42, vnA(vec2(uv.x * 9., ri * 3.), vec2(9., 18.), 3.)) * step(.5, ri) * step(ri, 3.5) * step(.08, uv.x) * step(uv.x, .92);
  float pen = smoothstep(.55, .9, sin(uv.x * 210. + sin(uv.x * 37. + ri) * 2.) * .5 + .5) * smoothstep(.2, .08, abs(ry - .5 + sin(uv.x * 70. + ri * 3.) * .09));
  float big = step(3.5, ri) * step(ri, 4.5) * smoothstep(.3, .14, abs(ry - .45)) * step(.18, uv.x) * step(uv.x, .82) * smoothstep(.35, .7, sin(uv.x * 120.) * .5 + .5);
  float ink = max(word * pen, big) * (.75 + n2 * .25);
  float edge = smoothstep(.0, .12, min(min(uv.x, 1. - uv.x), min(uv.y, 1. - uv.y)));
  vec3 fx = voro(uv, 9., 5.); float fox = smoothstep(.12, .0, fx.x) * step(.7, fx.z);
  vec3 c = mix(vec3(.5, .42, .3), vec3(.8, .73, .58), edge * .6 + n1 * .4);
  c = mix(c, vec3(.5, .36, .22), fox * .5); c = mix(c, vec3(.17, .12, .09), ink * .85);
  h = .5 + (n2 - .5) * .2 - ink * .05; col = S(c); rough = .9 - ink * .2; metal = 0.;
}`],
    // tinplate painted a dull green-grey: the paint chipped and scratched to the metal, the metal browned with rust where it shows
    kitTin: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 16., 2.), n3 = vnoise(uv * 120., 120., 3.);
  float chip = smoothstep(.62, .66, fbm(uv, 7., 4.) * .7 + n2 * .3);
  float scr = smoothstep(.82, .95, ridge(uv, 6., 5.)) * smoothstep(.4, .7, fbm(uv, 3., 6.));
  float bare = max(chip, scr * .9), rust = smoothstep(.55, .8, fbm(uv, 9., 7.)) * bare;
  vec3 paint = vec3(.30, .32, .24) * (.88 + (n1 - .5) * .2 + (n3 - .5) * .06);
  vec3 tin = mix(vec3(.62, .62, .6), vec3(.36, .22, .14), rust * .8);
  col = S(mix(paint, tin, bare)); h = .55 - bare * .12 + (n3 - .5) * .03;
  rough = mix(.72 + (n2 - .5) * .14, .42 + rust * .4, bare); metal = bare * (1. - rust * .8);
}`],
    // sand-cast iron: the grain of the mould on it, pits, blotches of rust (its metalness from the map)
    castIron: [512, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float sd = vnoise(uv * 260., 260., 1.), sd2 = vnoise(uv * 120., 120., 2.), n1 = fbm(uv, 4., 3.), n2 = fbm(uv, 14., 4.);
  vec3 pv = voro(uv, 34., 5.); float pit = smoothstep(.16, .04, pv.x) * step(.72, pv.z);
  float rust = smoothstep(.58, .82, fbm(uv, 6., 6.) + (n2 - .5) * .3);
  h = .5 + (sd - .5) * .14 + (sd2 - .5) * .1 - pit * .25 + (n1 - .5) * .1;
  vec3 c = vec3(.62 + (n1 - .5) * .14 + (sd - .5) * .08) * vec3(1., .99, .96);
  c = mix(c, vec3(.36, .22, .14), rust * .55); c *= 1. - pit * .35;
  col = S(c); rough = .78 + (sd - .5) * .14 + rust * .12; metal = .55 * (1. - rust);
}`],
    // paint on metal (pale, the material's colour tints it): chipped and scratched to the metal, rust where it shows, grimed
    paintWorn: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 18., 2.), n3 = vnoise(uv * 140., 140., 3.);
  float chip = smoothstep(.6, .64, fbm(uv, 6., 4.) * .7 + n2 * .3);
  float scr = smoothstep(.83, .95, ridge(uv, 5., 5.)) * smoothstep(.45, .7, fbm(uv, 3., 6.));
  float bare = max(chip, scr * .9), rust = smoothstep(.5, .78, fbm(uv, 9., 7.)) * bare, grime = smoothstep(.5, .8, n1);
  vec3 paint = vec3(.8 + (n3 - .5) * .05) * (.9 + (n2 - .5) * .1) * (1. - grime * .25);
  vec3 mc = mix(vec3(.42, .42, .4), vec3(.3, .18, .11), rust);
  col = S(mix(paint, mc, bare)); h = .55 - bare * .1 + (n3 - .5) * .03;
  rough = mix(.66 + (n2 - .5) * .14 + grime * .1, .45 + rust * .4, bare); metal = bare * (1. - rust * .8);
}`],
    // a brown salt glaze in its own colours: the skin of orange peel the salt leaves, mottled light and dark, iron spots
    saltGlaze: [512, 0.6, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float op = vnoise(uv * 160., 160., 1.), op2 = vnoise(uv * 320., 320., 2.), n1 = fbm(uv, 3., 3.), n2 = fbm(uv, 8., 4.);
  vec3 sp = voro(uv, 140., 5.); float spot = smoothstep(.16, .04, sp.x) * step(.86, sp.z);
  h = .5 + (op - .5) * .22 + (op2 - .5) * .08;
  vec3 c = mix(vec3(.32, .19, .1), vec3(.5, .32, .17), smoothstep(.25, .8, n1 * .8 + n2 * .2)) * (.97 + (op - .5) * .06);
  c = mix(c, vec3(.16, .09, .05), spot * .6);
  col = S(c); rough = .3 + (op - .5) * .08 + (1. - n1) * .1; metal = 0.;
}`],
    // a heart's flesh in its own colours: muscle dark red mottled towards purple, a faint grain slanting round it, fine veins; yellow-white
    // fat in lobules lying along its grooves and over its base - the grooves found from the sphere it is made from (gfx.js heartAt: the
    // same planes and lines, from the direction the uv stands for); wet in places
    flesh: [512, 1.1, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float ph = uv.x * 6.2831853, th = (1. - uv.y) * 3.1415927;
  vec3 d = vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th));
  float av = d.y - .12 * d.x + .08 * d.z;
  float wv = fbm(vec2(uv.x, .37), 5., 51.), ww = fbm(vec2(uv.x, .71), 7., 52.), gc = exp(-pow((av - .42 + (wv - .5) * .09) / (.035 + .07 * ww), 2.));
  float ga = exp(-pow((d.x - (-.08 + .42 * d.y)) / .11, 2.)) * smoothstep(.0, .3, d.z) * smoothstep(.62, .38, d.y);
  float gp = exp(-pow((d.x - (.1 + .3 * d.y)) / .1, 2.)) * smoothstep(.0, .3, -d.z) * smoothstep(.55, .33, d.y);
  float n1 = fbm(uv, 4., 2.), n2 = fbm(uv, 12., 3.), n3 = fbm(uv, 40., 5.);
  float lob = voro(uv + (vec2(fbm(uv, 8., 31.), fbm(uv, 8., 32.)) - .5) * .02, 34., 21.).x, lobule = smoothstep(.05, .4, lob);
  float run = fbm(vec2(uv.x, uv.y * .3), 6., 41.), fatBase = max(gc * smoothstep(.2, .65, run + .15), max(ga, gp * .8) * smoothstep(.25, .6, run + .1)) * (.6 + .7 * n2) + smoothstep(.55, .85, av) * .3 * n1 + smoothstep(.72, .85, n1 + (n2 - .5) * .3) * .25;
  float fat = smoothstep(.44, .66, fatBase + (n3 - .5) * .5 + (lobule - .5) * .4 + (n2 - .5) * .3);
  float fib = vnA(vec2((uv.x + uv.y * .45) * 120., uv.y * 22.), vec2(120., 22.), 1.);
  float purp = smoothstep(.35, .75, fbm(uv, 3., 8.) + (n2 - .5) * .3);
  vec3 c = mix(vec3(.24, .05, .05), vec3(.36, .08, .07), smoothstep(.3, .8, n1)) * (.95 + fib * .08);
  c = mix(c, vec3(.19, .05, .1), purp * .55);
  float vein = smoothstep(.9, .975, ridge(uv + (vec2(fbm(uv, 4., 7.), fbm(uv, 4., 8.)) - .5) * .25, 5., 6.)) * (1. - fat);
  c = mix(c, vec3(.12, .03, .08), vein * .6);
  vec3 fc = mix(vec3(.58, .5, .32), vec3(.7, .63, .44), n3) * (.76 + .24 * lobule);
  c = mix(c, fc, fat * (.62 + .25 * lobule));
  float wet = smoothstep(.3, .7, fbm(uv, 5., 13.));
  h = .5 + (fib - .5) * .05 + (n2 - .5) * .14 + (n3 - .5) * .05 + fat * (.08 + lobule * .07) + vein * .06;
  col = S(c); rough = mix(.5, .18, wet) + (n3 - .5) * .1 + fat * .1; metal = 0.;
}`],
    // an apple's skin, gold ripening to russet, in its own colours: streaks from the stalk, pale lenticels, rough russet patches
    appleSkin: [256, 0.4, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 12., 2.);
  vec3 lv = voro(uv, 40., 3.); float len = smoothstep(.14, .05, lv.x) * step(.5, lv.z);
  float rus = smoothstep(.55, .8, fbm(uv, 5., 4.) + (n2 - .5) * .3), str = vnA(vec2(uv.x * 30., uv.y * 3.), vec2(30., 3.), 5.);
  vec3 c = mix(vec3(.56, .38, .12), vec3(.68, .5, .18), n1 * .6 + str * .4);
  c = mix(c, vec3(.46, .3, .14), rus * .7); c = mix(c, vec3(.84, .74, .48), len * .6);
  h = .5 + (n2 - .5) * .1 - len * .1 + rus * .06;
  col = S(c); rough = mix(.38, .78, rus) + (n2 - .5) * .1; metal = 0.;
}`],
  };
  X.ISRC = ISURF;
  const isurfC = {};
  X.itemTex = function (name) {
    if (isurfC[name] !== undefined) return isurfC[name];
    const src = ISURF[name], renderer = G.renderer; if (!src || !renderer) return null;
    isurfC[name] = null;
    const t0 = performance.now();
    try { const rts = X.bake(renderer, src[0], src[2], { normal: src[1], ao: 2, mat: X.pendingMat('i:' + name) }); isurfC[name] = { map: rts[0].texture, normalMap: rts[1].texture, orm: rts[2].texture }; } catch (e) { console.warn('gfx: no item surface', name, e); }
    const ms = Math.round(performance.now() - t0); X.stats.surf += ms; (X.stats.item = X.stats.item || {})[name] = ms;
    return isurfC[name];
  };
  // a strip of cloth along a line: at each of n+1 steps s (0..1) its middle c(s), the way across it a(s) (unit), its half width
  // w(s), m faces across; off(u, s) moves a point of it (a torn hem). uv: along and across, in metres x k
  const strip = (n, m, c, a, w, k, off) => {
    const pos = [], uv = [], idx = []; let L = 0, pv = null;
    for (let i = 0; i <= n; i++) {
      const s = i / n, C = c(s), A = a(s), W = w(s); if (pv) L += Math.hypot(C[0] - pv[0], C[1] - pv[1], C[2] - pv[2]); pv = C;
      for (let j = 0; j <= m; j++) { const u = j / m * 2 - 1, o = off ? off(u, s) : null; pos.push(C[0] + A[0] * u * W + (o ? o[0] : 0), C[1] + A[1] * u * W + (o ? o[1] : 0), C[2] + A[2] * u * W + (o ? o[2] : 0)); uv.push(L * k, (u + 1) * W * k); }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a0 = i * (m + 1) + j, b = a0 + 1, c0 = a0 + m + 1, d = c0 + 1; idx.push(a0, c0, b, b, c0, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  // a tube about z: at nz+1 steps from z0 to z1, nr+1 points round at radius rf(z, a) (a: 0 out to +x, up to +y); uv round 0..ku,
  // along z x kv. The normals across its seam are joined
  const ringTube = (z0, z1, nz, nr, rf, ku, kv) => {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= nz; i++) { const z = z0 + (z1 - z0) * i / nz; for (let j = 0; j <= nr; j++) { const a = j / nr * Math.PI * 2, r = rf(z, a); pos.push(Math.cos(a) * r, Math.sin(a) * r, z); uv.push(j / nr * ku, z * kv); } }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nr; j++) { const a0 = i * (nr + 1) + j, b = a0 + 1, c = a0 + nr + 1, d = c + 1; idx.push(a0, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const nm = g.attributes.normal; for (let i = 0; i <= nz; i++) { const a0 = i * (nr + 1), b = a0 + nr, x = nm.getX(a0) + nm.getX(b), y = nm.getY(a0) + nm.getY(b), z = nm.getZ(a0) + nm.getZ(b), l = Math.hypot(x, y, z) || 1; nm.setXYZ(a0, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l); }
    return g;
  };
  // the uv of a lathe's surface in metres: round it (a whole number of repeats, so its seam does not show) and up it, x k
  const latheUV = (g, R, k) => { const ps = g.attributes.position, uv = g.attributes.uv, nu = Math.max(1, Math.round(Math.PI * 2 * R * k)); for (let i = 0; i < ps.count; i++) uv.setXY(i, uv.getX(i) * nu, ps.getY(i) * k); return g; };
  // a piece of a label wrapped round a body of radius r about y: from angle a0 to a1 (0 looks to +z), y0 to y1; uv 0..1 over it
  const wrapLabel = (r, a0, a1, y0, y1, n) => { const g = ringTube(0, 1, 1, n || 12, () => r, 1, 1), ps = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < ps.count; i++) { const j = i % ((n || 12) + 1), t = j / (n || 12), a = a0 + (a1 - a0) * t, v = ps.getZ(i); ps.setXYZ(i, Math.sin(a) * r, y0 + (y1 - y0) * v, Math.cos(a) * r); uv.setXY(i, t, v); } g.computeVertexNormals(); return g; };
  // a wire bent along points (a pin, a loop of string)
  const wire = (pts, r, seg, sm) => tubeR(pts, r, seg || 4, sm);
  // a cork pushed into a neck of radius r at y, its top standing h above, a little crushed; sealing wax over it and down the lip
  const corkG = (r, y, h) => hl([[0.0005, y - 0.012], [r * 0.92, y - 0.012], [r, y - 0.004], [r * 1.03, y + h * 0.4], [r * 1.07, y + h * 0.85], [r * 0.95, y + h], [0.0005, y + h * 1.02]], 1, 1, 14);
  const waxG = (r, y, h, drip) => { const g = hl([[r * 0.99, y - 0.0015], [r * 1.05, y - 0.0008], [r * 1.07, y + h * 0.3], [r * 1.04, y + h * 0.75], [r * 0.9, y + h + 0.0006], [r * 0.5, y + h + 0.0011], [0.0005, y + h + 0.0012]], 1, 1, 18), ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), z = ps.getZ(i), yy = ps.getY(i), a = Math.atan2(z, x), lo = yy < y + h * 0.2 ? 1 : 0; ps.setY(i, yy - lo * (drip || 0.006) * Math.max(0, Math.sin(a * 3 + 1)) * Math.max(0, Math.sin(a * 5))); const k = 1 + 0.03 * Math.sin(a * 7 + yy * 300); ps.setX(i, x * k); ps.setZ(i, z * k); }
    g.computeVertexNormals(); return g; };
  // a band of string twice round a neck at y, radius r, its knot and two ends hanging
  const tieG = (r, y, len) => { const out = []; for (const dy of [0, 0.0024]) out.push(new THREE.TorusGeometry(r, 0.0011, 4, 18).rotateX(HX).translate(0, y + dy, 0)); out.push(ball(0.0024, [0, y + 0.0012, r + 0.0012], [1.2, 1, 0.8])); for (const sx of [-1, 1]) out.push(wire([[sx * 0.001, y + 0.001, r + 0.0018], [sx * 0.0028, y - len * 0.45, r + 0.0014 + len * 0.05], [sx * (0.002 + len * 0.1), y - len, r + 0.001 + len * 0.12]], 0.0009, 4, 8)); return out; };
  // ---- a roll of gauze bandage, wound about x: W wide, R across. Its turns show at its ends (rollEnd); wound by hand, it is not quite
  // round, and threads have come loose at its edges ----
  const BW = 0.05, BR = 0.0185, BK = 25;
  const rollK = (a, x) => 1 + 0.014 * Math.sin(a * 3 + 1) + 0.007 * Math.sin(a * 7 + 2) + 0.003 * Math.sin(x * 260 + a * 5);
  const rollWob = (g) => { const ps = g.attributes.position; for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = rollK(Math.atan2(z, y), x); ps.setY(i, y * k); ps.setZ(i, z * k); } g.computeVertexNormals(); return g; };
  const rollParts = (R, W) => {
    const body = latheUV(Geo.lathe([[R - 0.0012, -W / 2], [R - 0.0004, -W / 2 + 0.0007], [R, -W / 2 + 0.0022], [R * 1.004, -W * 0.22], [R * 1.005, 0], [R * 1.004, W * 0.22], [R, W / 2 - 0.0022], [R - 0.0004, W / 2 - 0.0007], [R - 0.0012, W / 2]], 32), R, BK);
    body.rotateZ(HX); rollWob(body);
    const ends = [];
    for (const sx of [-1, 1]) { const d = new THREE.CircleGeometry(R - 0.0012, 32); d.attributes.position.setZ(0, -0.0007); d.rotateY(sx * HX); d.translate(sx * W / 2, 0, 0); rollWob(d); ends.push(d); }
    return { body, ends };
  };
  const frays = (R, W, n, seed) => { const out = []; for (let i = 0; i < n; i++) { const a = seed + i * 2.39, sx = i % 2 ? 1 : -1, r = R * rollK(a, sx * W / 2) - 0.0009, c = Math.cos(a), s = Math.sin(a), l = 0.003 + (i % 3) * 0.0022;
    out.push(wire([[sx * (W / 2 - 0.001), c * r, s * r], [sx * (W / 2 + l * 0.6), c * (r + l * 0.3), s * (r + l * 0.3)], [sx * (W / 2 + l), c * (r - l * 0.2) + 0.001, s * (r - l * 0.2)]], 0.0003, 3, 4)); } return out; };
  // the whole roll as it comes out of a pouch: its free end off the top, round the front and hanging, torn across, a few threads loose
  // from the tear; a safety pin of brass through it to fasten it with when it is on
  ITEM.bandage = () => {
    const R = BR, W = BW, rp = rollParts(R, W), zf = R * rollK(HX, 0) + 0.0007;
    const c = (s) => { if (s < 0.18) { const p = -0.25 - 0.65 * s / 0.18; return [0, Math.sin(p) * zf, Math.cos(p) * zf]; } const t = (s - 0.18) / 0.82; return [Math.sin(t * 3) * 0.0025 * t, Math.sin(-0.9) * zf - t * 0.034, Math.cos(-0.9) * zf - t * 0.004 + t * t * 0.007 + t * t * t * 0.006 + Math.sin(t * 4) * 0.0012 * t]; };
    const a = (s) => { const t = Math.max(0, s - 0.18) / 0.82, q = 0.5 * t * t; return [Math.cos(q), 0.06 * t, -Math.sin(q)]; };
    const torn = (u) => 0.0016 * Math.sin(u * 23 + 1) + 0.0012 * Math.sin(u * 53) + 0.0008 * Math.sin(u * 97 + 2) + 0.0006 * Math.sin(u * 151);
    const tail = strip(16, 16, c, a, (s) => W / 2 * (1 - 0.03 * s), BK, (u, s) => [0, s > 0.999 ? torn(u) : 0, Math.sin(u * 3.1) * 0.0012 * Math.max(0, s - 0.18)]);
    const loose = [], t1 = c(1), A1 = a(1);
    for (let i = 0; i < 5; i++) { const u = -0.8 + i * 0.4 + 0.07 * Math.sin(i * 3), x = t1[0] + A1[0] * u * W / 2, y = t1[1] + torn(u), z = t1[2] + A1[2] * u * W / 2, l = 0.005 + (i % 3) * 0.004;
      loose.push(wire([[x, y + 0.001, z], [x + 0.001 * Math.sin(i), y - l * 0.5, z + 0.0012], [x + 0.002 * Math.cos(i * 2), y - l, z + 0.0006 * i]], 0.00028, 3, 5)); }
    const pq = c(0.18 + 0.82 * 0.36), py = pq[1], pz = pq[2] + 0.0011, pin = [
      wire([[-0.0128, py + 0.0017, pz], [0.0112, py + 0.0017, pz + 0.0002]], 0.00055, 5, false),
      wire([[-0.0128, py - 0.0017, pz], [-0.005, py - 0.0016, pz - 0.0016], [0.004, py - 0.0016, pz - 0.0016], [0.0112, py - 0.0014, pz]], 0.00055, 5, 10),
      new THREE.TorusGeometry(0.0018, 0.00055, 4, 10).translate(-0.0136, py, pz), new THREE.TorusGeometry(0.0018, 0.00055, 4, 10).translate(-0.0136, py, pz + 0.0011),
      rbx(0.0046, 0.0044, 0.0019, 0.0007, 0.0126, py + 0.0002, pz + 0.0003)];
    return [gq('linen', [rp.body, tail].concat(loose, frays(R, W, 8, 0.4))), gq('rollEnd', rp.ends), gq('brassOld', pin)];
  };
  // the roll alone, as it is held while it is wound on (itemanim winds it off: it turns, it grows less)
  ITEM.bandRoll = () => { const rp = rollParts(BR, BW * 0.9); return [gq('linen', [rp.body].concat(frays(BR, BW * 0.9, 6, 1.1))), gq('rollEnd', rp.ends)]; };

  // ---- the forearm that is seen to (itemanim's other arm), bare to where its sleeve is rolled back: the wrist at the origin, running
  // along +z to the elbow at 0.26. armR(z, a): how far its skin stands from that line (a: 0 out to the thumb side, +x; the back of the
  // arm up +y) - flat and narrow at the wrist, the muscle swelling on the outer side towards the elbow ----
  const armR = (z, a) => {
    const t = Math.min(1, Math.max(0, z / 0.26)), w = 0.0255 + 0.016 * Math.pow(Math.sin(Math.min(1, t * 1.25) * HX), 1.4), h = 0.0185 + 0.0145 * Math.pow(Math.sin(Math.min(1, t * 1.3) * HX), 1.2);
    const c = Math.cos(a), s = Math.sin(a), r = 1 / Math.sqrt(c * c / (w * w) + s * s / (h * h));
    return r + 0.0045 * Math.pow(Math.max(0, Math.cos(a - 0.7)), 2) * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.0012 * Math.sin(a * 3 + z * 40) * t;
  };
  // (the rolled sleeve: how far it stands off the arm along it - a fat roll, a crease, a second roll, then the sleeve going on to the elbow)
  const SLV = [[0.188, 0.0006], [0.2, 0.007], [0.212, 0.0125], [0.226, 0.0135], [0.238, 0.0095], [0.246, 0.0062], [0.256, 0.0115], [0.272, 0.0122], [0.29, 0.0085], [0.31, 0.0088], [0.4, 0.0095]];
  const slvOff = (z) => { for (let i = 1; i < SLV.length; i++) if (z <= SLV[i][0]) { const k = (z - SLV[i - 1][0]) / (SLV[i][0] - SLV[i - 1][0]); return SLV[i - 1][1] + (SLV[i][1] - SLV[i - 1][1]) * k; } return SLV[SLV.length - 1][1]; };
  X.armR = armR; X.BAND = { R: BR, W: BW * 0.9, K: BK };
  ITEM.forearm = () => [
    gq('skin', ringTube(-0.016, 0.205, 18, 24, armR, 1, 4.5)),
    gq('sleeve', ringTube(0.188, 0.4, 16, 24, (z, a) => armR(Math.min(z, 0.26), a) + slvOff(z) * (1 + 0.16 * Math.sin(a * 5 + z * 90) + 0.1 * Math.sin(a * 9 - z * 60)), 7, 14))];
  // ---- the bandage as it goes on that forearm: once straight round above the wrist, then on in a spiral towards the elbow, each turn
  // over half the one before. Its triangles lie in the order it is wound (itemanim shows more of it as it goes); path: where the middle
  // of the band lies at each step [point, outward, the way it runs], for the roll in the hand to follow. Its edges are shaded darker
  // (vertex colours), where one turn lies over the next ----
  ITEM.bandWrap = () => {
    const W = BW * 0.9, z0 = 0.05, per = 28, n = Math.round(3.4 * per), m = 6, pitch = W * 0.56, T2 = Math.PI * 2;
    const pos = [], uv = [], col = [], idx = [], path = []; let L = 0, pv = null;
    for (let i = 0; i <= n; i++) {
      const th = i / per * T2, zc = z0 + pitch * Math.max(0, th - T2) / T2, lift = 0.0012 + 0.0017 * th / T2, a = HX + th, c = Math.cos(a), s = Math.sin(a);
      const rc = armR(zc, a) + lift, P = [c * rc, s * rc, zc];
      if (pv) L += Math.hypot(P[0] - pv[0], P[1] - pv[1], P[2] - pv[2]); pv = P;
      for (let j = 0; j <= m; j++) { const e = j / m - 0.5, rim = j === 0 || j === m, z = zc + e * W + (rim ? 0.0006 * Math.sin(i * 1.9 + j) : 0), r = armR(z, a) + lift - (j === 0 ? 0.0003 : j === m ? 0.0013 : 0) + (j === 1 ? 0.0004 : 0); pos.push(c * r, s * r, z); uv.push(L * BK, (e + 0.5) * W * BK);
        const k = (j === 0 ? 0.6 : j === m ? 0.74 : j === m - 1 ? 0.9 : 1) * (0.94 + 0.06 * Math.sin(i * 0.7 + j * 2.1)); col.push(k, k * 0.98, k * 0.95); }
      const dz = th > T2 ? pitch / T2 : 0, tl = Math.hypot(rc, dz);
      path.push([P[0], P[1], P[2], c, s, 0, -s * rc / tl, c * rc / tl, dz / tl]);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a0 = i * (m + 1) + j, b = a0 + 1, c0 = a0 + m + 1, d = c0 + 1; idx.push(a0, c0, b, b, c0, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return [{ g, m: 'linenV', tag: 'wrap', path, seg: m * 6, W, L }];
  };

  // ---- a glass syringe, drawn along y with its needle down: a barrel of thick glass marked in black, nickelled ferrules at its ends, a
  // flange for two fingers, a Luer tip with its lock, the needle on a brass hub. What it holds from its foot at 'at' (itemanim makes it
  // as tall as the plunger leaves it); the plunger apart ----
  ITEM.inject = () => {
    const ticks = []; for (let i = 0; i <= 10; i++) { const y = -0.025 + i * 0.005, w = (i % 2 ? 0.0036 : 0.0068) / 0.0073; ticks.push(wrapLabel(0.00735, -0.25, -0.25 + w, y - 0.00028, y + 0.00028, 3)); }
    return [
      gq('glass', Geo.lathe([[0.0005, -0.042], [0.0017, -0.042], [0.0021, -0.034], [0.0045, -0.033], [0.0071, -0.0315], [0.0072, -0.029], [0.0072, 0.031], [0.0068, 0.0325], [0.0061, 0.0325], [0.006, 0.031], [0.006, -0.029], [0.0055, -0.0305], [0.0008, -0.031], [0.0005, -0.031]], 18)),
      gq('nickel', [hl([[0.0071, -0.0335], [0.0079, -0.0335], [0.0081, -0.0315], [0.0079, -0.026], [0.0071, -0.026]], 1, 1, 18), hl([[0.0071, 0.026], [0.0079, 0.026], [0.0081, 0.03], [0.0081, 0.0325], [0.0071, 0.0325]], 1, 1, 18),
        hl([[0.0005, 0.0322], [0.0158, 0.0322], [0.0166, 0.0335], [0.0158, 0.0352], [0.0005, 0.0352]], 1, 0.4, 20), hl([[0.0024, -0.0425], [0.0043, -0.0425], [0.0045, -0.04], [0.0045, -0.0355], [0.0036, -0.0335], [0.0024, -0.0335]], 1, 1, 12)]),
      gq('brassOld', hl([[0.0005, -0.0525], [0.0011, -0.0525], [0.0025, -0.047], [0.0031, -0.0428], [0.0033, -0.0405], [0.0005, -0.0405]], 1, 1, 10)),
      gq('steel', [prism(0.00034, 0.034, [0, -0.0695, 0], null, 5), spike(0.00034, 0.0028, [0, -0.0878, 0], [Math.PI, 0, 0.2], 4)]),
      gq('ink', ticks),
      { g: Geo.lathe([[0.0005, 0], [0.0058, 0], [0.0058, 1], [0.0005, 1]], 14), m: 'liq', tag: 'liq', at: [0, -0.0305, 0] },
    ];
  };
  // its plunger, from the face of its seal (y = 0) up: a seal of black rubber, a nickelled rod, a thumb rest and a ring for the thumb
  ITEM.plunger = () => [gq('rubber', hl([[0.0005, -0.0062], [0.0057, -0.0062], [0.00595, -0.0052], [0.00575, -0.0034], [0.00595, -0.0016], [0.0057, 0], [0.0005, 0]], 1, 1, 14)),
    gq('nickel', [prism(0.0017, 0.066, [0, 0.026, 0], null, 6), hl([[0.0005, 0.058], [0.0072, 0.058], [0.0076, 0.0602], [0.0072, 0.0622], [0.0005, 0.0622]], 1, 1, 14), new THREE.TorusGeometry(0.0078, 0.0016, 5, 16).translate(0, 0.0708, 0)])];
  // ---- a syrette: a little tube of soft tin squeezed flat to give what it holds, crimped shut at its back, printed round its middle;
  // a short glass neck, the needle under a loop of wire that pierced its seal ----
  ITEM.syrette = () => {
    const tube = hl([[0.0005, -0.016], [0.0042, -0.0158], [0.0061, -0.012], [0.0064, 0.016], [0.0062, 0.022], [0.0055, 0.0262], [0.0005, 0.0265]], 1, 1, 16), ps = tube.attributes.position;
    for (let i = 0; i < ps.count; i++) { const y = ps.getY(i), t = Math.max(0, Math.min(1, (y - 0.01) / 0.016)); ps.setX(i, ps.getX(i) * (1 + t * 0.5) * (1 + 0.04 * Math.sin(y * 900))); ps.setZ(i, ps.getZ(i) * (1 - t * 0.86)); }
    tube.computeVertexNormals();
    const crimp = []; for (let i = 0; i < 4; i++) crimp.push(rbx(0.0186, 0.0007, 0.0021, 0.0002, 0, 0.0218 + i * 0.0012, 0));
    return [
      { g: Geo.merge([tube].concat(crimp)), m: 'tin', tag: 'squeeze' },
      gq('label', wrapLabel(0.00648, -1.6, 1.6, -0.006, 0.01, 12)),
      gq('glass', hl([[0.0005, -0.026], [0.0016, -0.026], [0.0022, -0.02], [0.0036, -0.0168], [0.0043, -0.0158], [0.0005, -0.0158]], 1, 1, 10)),
      gq('brassOld', hl([[0.0005, -0.031], [0.001, -0.031], [0.0022, -0.0275], [0.0024, -0.0255], [0.0005, -0.0255]], 1, 1, 8)),
      gq('steel', [prism(0.0003, 0.022, [0, -0.041, 0], null, 5), spike(0.0003, 0.0024, [0, -0.0532, 0], [Math.PI, 0, 0.2], 4), wire([[0.0026, -0.0262, 0], [0.004, -0.031, 0], [0, -0.0335, 0.0004], [-0.004, -0.031, 0], [-0.0026, -0.0262, 0]], 0.00028, 3, 8)]),
    ];
  };
  // ---- the first-aid kit as it is used: a pouch of khaki canvas, its seams piped, a faded red cross on its face; it hangs by its
  // leather strap from the fist that holds it (the grip up y through the origin), its flap thrown back, what is in it showing at its
  // mouth - a roll of gauze, a bottle of iodine, the finger rings of the scissors, a dressing in its paper ----
  ITEM.kit = () => {
    const W = 0.1, H = 0.068, D = 0.036, y0 = -0.05, cy = y0 - H / 2;
    const body = X.makeRbox(W, H, D, 0.009, 2), ps = body.attributes.position;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = 1 + 0.08 * Math.max(0, 1 - Math.abs(y) / (H / 2)) * Math.max(0, 1 - Math.abs(x) / (W / 2)); ps.setXYZ(i, x + 0.0012 * Math.sin(y * 160 + x * 70), y + cy + (y > H / 2 - 0.002 ? 0.0015 * Math.sin(x * 90) : 0), z * k); }
    body.computeVertexNormals(); boxUV(body, 18);
    const pipe = [], e = (pts) => pipe.push(wire(pts, 0.0016, 5, 12));
    for (const sz of [-1, 1]) e([[-W / 2 + 0.003, y0 - 0.001, sz * (D / 2 - 0.002)], [-W / 2 - 0.0006, cy, sz * (D / 2 + 0.001)], [-W / 2 + 0.004, y0 - H + 0.0015, sz * (D / 2 - 0.001)], [W / 2 - 0.004, y0 - H + 0.0015, sz * (D / 2 - 0.001)], [W / 2 + 0.0006, cy, sz * (D / 2 + 0.001)], [W / 2 - 0.003, y0 - 0.001, sz * (D / 2 - 0.002)]]);
    e([[-W / 2 + 0.004, y0 + 0.0008, D / 2 - 0.001], [0, y0 + 0.0022, D / 2 + 0.0004], [W / 2 - 0.004, y0 + 0.0008, D / 2 - 0.001]]);
    // the flap thrown back over the back of it, a brass stud at its edge; the strap up from the back into the fist, sewn on
    const flap = strip(8, 6, (s) => [0, y0 + 0.004 - Math.sin(s * 2.6) * 0.012 - s * s * 0.03, -D / 2 - 0.004 - Math.sin(s * 2.4) * 0.012], () => [1, 0, 0], (s) => W / 2 * (0.98 - 0.1 * s * s), 18);
    const strap = strip(10, 2, (s) => [0, y0 - 0.006 + s * 0.085, -D / 2 - 0.0022 + Math.sin(s * 3) * 0.006 * (1 - s) + s * 0.013], () => [1, 0, 0], () => 0.0095, 18);
    const brass = [hl([[0.0005, 0], [0.0042, 0], [0.0046, 0.0015], [0.003, 0.003], [0.0005, 0.0032]], 1, 1, 10).rotateX(-HX).translate(0, y0 - 0.028, -D / 2 - 0.0125), rbx(0.022, 0.0035, 0.004, 0.001, 0, y0 + 0.004, -D / 2 - 0.0036)];
    // the cross, painted and worn, and the bottle, the gauze and the scissors at the mouth
    const cross = [rbx(0.03, 0.009, 0.001, 0.0003, 0, cy + 0.002, D / 2 * 1.075), rbx(0.009, 0.03, 0.001, 0.0003, 0, cy + 0.002, D / 2 * 1.075)];
    const rp = rollParts(0.012, 0.034); for (const g of [rp.body].concat(rp.ends)) { g.rotateZ(HX); g.translate(-0.026, y0 + 0.006, 0.002); }
    const bott = [hl([[0.0005, -0.03], [0.0085, -0.03], [0.0095, -0.028], [0.0095, 0.0], [0.0075, 0.005], [0.0045, 0.008], [0.0045, 0.014], [0.0055, 0.015], [0.0055, 0.018], [0.0005, 0.018]], 1, 1, 14).translate(0.014, y0 + 0.002, -0.004)];
    const cork = corkG(0.0042, y0 + 0.0182, 0.006).translate(0.014, 0, -0.004);
    const sc = []; for (const sx of [-1, 1]) sc.push(new THREE.TorusGeometry(0.0062, 0.0014, 5, 14).rotateY(0.2).translate(0.036 + sx * 0.0068, y0 + 0.012, 0.004 + sx * 0.002), wire([[0.036 + sx * 0.004, y0 + 0.006, 0.004], [0.036 + sx * 0.0015, y0 - 0.01, 0.004]], 0.0012, 5, false));
    return [gq('canvas', [body]), gq('canvas', [flap]), gq('leather', strap), gq('brassOld', brass), gq('canvasDk', pipe), gq('cross', cross),
      gq('linen', rp.body), gq('rollEnd', rp.ends), gq('glassBrown', bott), gq('cork', cork), gq('steel', sc), gq('label', rbx(0.026, 0.02, 0.003, 0.001, -0.004, y0 + 0.002, -0.011, [0.2, 0, 0.1])), gq('dark', rbx(W - 0.012, 0.003, D - 0.01, 0.001, 0, y0 + 0.0003, 0))];
  };

  // ---- what is drunk from: each its own vessel. Glass is thick (its inner face is drawn too), what it holds stands in it from its
  // foot at 'at' up to how full it is (itemanim lowers it as it is drunk); a cork, wax over it, a label of paper, a string ----
  const VLIQ = (pts, at, seg) => ({ g: Geo.lathe(pts, seg || 16), m: 'liq', tag: 'liq', at });
  // an apothecary's phial: a round shoulder, a lip; corked, waxed, tied, labelled in a hand
  ITEM.phial = () => [
    gq('glass', Geo.lathe([[0.0005, -0.05], [0.017, -0.05], [0.0205, -0.047], [0.0215, -0.04], [0.0215, 0.018], [0.0195, 0.026], [0.012, 0.034], [0.0085, 0.04], [0.0085, 0.058], [0.0105, 0.061], [0.0105, 0.065], [0.0075, 0.066], [0.006, 0.066], [0.006, 0.04], [0.011, 0.033], [0.0185, 0.024], [0.0195, 0.016], [0.0195, -0.04], [0.017, -0.044], [0.0005, -0.0445]], 18)),
    VLIQ([[0.0005, 0], [0.0166, 0], [0.0188, 0.004], [0.0188, 0.05], [0.0005, 0.05]], [0, -0.0443, 0]),
    gq('label', wrapLabel(0.0218, -0.95, 0.95, -0.034, 0.008, 14)),
    gq('cork', corkG(0.0061, 0.058, 0.012)), gq('wax', waxG(0.0098, 0.06, 0.012, 0.007)),
    gq('cord', tieG(0.0089, 0.044, 0.016).concat([rbx(0.016, 0.022, 0.0006, 0.0002, 0.006, 0.02, 0.024, [0.15, 0.35, 0.2])])),
  ];
  ITEM.drink = ITEM.phial;
  // a pilgrim's flask of pewter: a round body flattened like a lens, a raised rim about it, a cross and a ring struck on its face, two
  // loops at its shoulders with a cord through them, a short neck, a cork
  ITEM.ampulla = () => {
    const lens = new THREE.SphereGeometry(0.031, 22, 14), ps = lens.attributes.position; for (let i = 0; i < ps.count; i++) { const y = ps.getY(i); ps.setXYZ(i, ps.getX(i), y * 1.12 - 0.008, ps.getZ(i) * 0.42 * (1 - 0.15 * Math.max(0, y / 0.031))); } lens.computeVertexNormals();
    const face = []; for (const sz of [-1, 1]) face.push(rbx(0.0034, 0.024, 0.0016, 0.0005, 0, -0.008, sz * 0.0128), rbx(0.017, 0.0034, 0.0016, 0.0005, 0, -0.004, sz * 0.0128), new THREE.TorusGeometry(0.0205, 0.0009, 4, 28).scale(1, 1.12, 1).translate(0, -0.008, sz * 0.0113));
    return [gq('pewter', [lens, new THREE.TorusGeometry(0.0312, 0.0021, 6, 36).scale(1, 1.12, 1).translate(0, -0.008, 0), hl([[0.0062, 0.022], [0.0068, 0.03], [0.0058, 0.038], [0.0061, 0.043], [0.0076, 0.045], [0.0076, 0.048], [0.005, 0.0485]], 1, 1, 14),
        new THREE.TorusGeometry(0.0062, 0.0017, 5, 10, Math.PI).rotateZ(-0.5).translate(0.0145, 0.026, 0), new THREE.TorusGeometry(0.0062, 0.0017, 5, 10, Math.PI).rotateZ(0.5 + Math.PI).rotateY(Math.PI).translate(-0.0145, 0.026, 0)].concat(face)),
      gq('cork', corkG(0.0049, 0.046, 0.008)), gq('wax', waxG(0.0072, 0.0465, 0.008, 0.004)),
      gq('cord', wire([[0.019, 0.028, 0], [0.022, 0.036, 0.003], [0.014, 0.05, 0.005], [0, 0.056, 0.005], [-0.014, 0.05, 0.005], [-0.022, 0.036, 0.003], [-0.019, 0.028, 0]], 0.0011, 4, 20))];
  };
  // a flask of stoneware: brown salt glaze over it, mottled, its foot left bare (the clay shows where the glaze stops, unevenly); a
  // darker slip dipped over its neck and shoulder that has run down in drips; a cord about its neck, a cork
  ITEM.stoneware = () => {
    const P = [[0.0005, -0.055], [0.022, -0.055], [0.024, -0.0535], [0.0242, -0.051], [0.0275, -0.05], [0.031, -0.043], [0.0325, -0.028], [0.031, -0.006], [0.026, 0.014], [0.0165, 0.029], [0.0095, 0.035], [0.0088, 0.05], [0.0108, 0.0525], [0.011, 0.057], [0.0078, 0.058]];
    const clay = Geo.lathe(P, 24), glz = Geo.lathe(P.filter((p) => p[1] > -0.046).map((p) => [p[0] + 0.0004, p[1]]), 24), gp = glz.attributes.position;
    for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i), y = gp.getY(i); if (y < -0.04) { const a = Math.atan2(z, x); gp.setY(i, y + 0.004 + 0.004 * Math.sin(a * 3 + 1) + 0.003 * Math.sin(a * 7) - 0.006 * Math.max(0, Math.sin(a * 5 + 2)) * Math.max(0, Math.sin(a * 2))); } }
    glz.computeVertexNormals();
    const top = P.filter((p) => p[1] > -0.012), dip = Geo.lathe(top.map((p) => [p[0] + 0.0008, p[1]]), 40), dp = dip.attributes.position;
    for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), z = dp.getZ(i), y = dp.getY(i); if (y < 0) { const a = Math.atan2(z, x), drip = Math.pow(Math.max(0, Math.sin(a * 6 + 0.7)), 6) * 0.022 + Math.pow(Math.max(0, Math.sin(a * 11 + 2.1)), 8) * 0.012; dp.setY(i, y + 0.006 * Math.sin(a * 4) - drip); const r = Math.hypot(x, z), rr = r - Math.max(0, -dp.getY(i) - 0.012) * 0.12; dp.setX(i, x / r * rr); dp.setZ(i, z / r * rr); } }
    dip.computeVertexNormals();
    return [gq('clay', clay), gq('glaze', glz), gq('glazeDk', dip), gq('cork', corkG(0.0074, 0.054, 0.009)), gq('cord', tieG(0.0094, 0.042, 0.02))];
  };
  // a bottle of brown glass with flat sides, ribbed at its edges as a poison bottle is, a label on its face, a cork
  ITEM.tonic = () => {
    const ribs = []; for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) ribs.push(rbx(0.0012, 0.05, 0.0012, 0.0004, sx * 0.0198, -0.012, -0.009 + i * 0.0045));
    return [gq('glassBrown', [X.makeRbox(0.04, 0.072, 0.024, 0.006, 2).translate(0, -0.016, 0), hl([[0.006, 0.016], [0.011, 0.022], [0.0068, 0.03], [0.0068, 0.042], [0.0088, 0.044], [0.0088, 0.049], [0.0055, 0.0495]], 1, 1, 14)].concat(ribs)),
      { g: X.makeRbox(0.034, 0.05, 0.018, 0.004, 1).translate(0, 0.025, 0), m: 'liq', tag: 'liq', at: [0, -0.049, 0] },
      gq('label', rbx(0.03, 0.038, 0.0007, 0.0002, 0, -0.018, 0.0123)), gq('cork', corkG(0.0052, 0.044, 0.01))];
  };
  // a slim vial of clear glass with a ground glass stopper, a paper tag tied to its neck
  ITEM.vial = () => [
    gq('glass', [Geo.lathe([[0.0005, -0.05], [0.004, -0.0495], [0.0072, -0.046], [0.0082, -0.04], [0.0082, 0.03], [0.0088, 0.033], [0.0088, 0.036], [0.0062, 0.0365], [0.0062, 0.033], [0.007, 0.03], [0.007, -0.04], [0.006, -0.0445], [0.0005, -0.045]], 16),
      hl([[0.0005, 0.024], [0.0055, 0.024], [0.0061, 0.036], [0.0075, 0.038], [0.008, 0.042], [0.0062, 0.05], [0.0005, 0.052]], 1, 1, 14)]),
    VLIQ([[0.0005, 0], [0.006, 0], [0.0068, 0.004], [0.0068, 0.06], [0.0005, 0.06]], [0, -0.0445, 0]),
    gq('cord', tieG(0.0086, 0.028, 0.01)), gq('label', rbx(0.012, 0.018, 0.0006, 0.0002, 0.006, 0.012, 0.012, [0.1, 0.5, -0.3]))];
  // a small round bottle with a long neck, sealed (the fairy's: what is in it is pale and clouded)
  ITEM.fairy = () => [
    gq('glass', Geo.lathe([[0.0005, -0.03], [0.012, -0.03], [0.019, -0.022], [0.021, -0.008], [0.018, 0.006], [0.0085, 0.014], [0.0058, 0.02], [0.0058, 0.044], [0.0074, 0.046], [0.0074, 0.049], [0.0045, 0.0495], [0.0042, 0.02], [0.0068, 0.0145], [0.0165, 0.006], [0.0192, -0.008], [0.0172, -0.021], [0.011, -0.0265], [0.0005, -0.027]], 18)),
    VLIQ([[0.0005, 0], [0.0108, 0], [0.0168, 0.005], [0.0188, 0.019], [0.0165, 0.032], [0.0005, 0.032]], [0, -0.0262, 0]),
    gq('cork', corkG(0.0041, 0.044, 0.008)), gq('wax', waxG(0.0068, 0.045, 0.008, 0.005)), gq('cord', tieG(0.0063, 0.03, 0.012))];
  // the sleeve of the arm that holds a thing, from the glove's cuff (the origin) back along +z towards the elbow: a cuff turned back,
  // the cloth loose and creased about the forearm
  ITEM.sleeveArm = () => [gq('sleeve', ringTube(-0.004, 0.34, 12, 18, (z, a) => (0.033 + 0.012 * Math.min(1, z / 0.25)) * (1 + 0.06 * Math.sin(a * 4 + z * 50) * Math.min(1, z * 12) + 0.03 * Math.sin(a * 7 - z * 80)) * (0.92 + 0.08 * Math.abs(Math.cos(a))) + (z < 0.03 ? 0.004 * Math.sin(Math.PI * Math.max(0, z) / 0.03) : 0), 6, 16))];
  // ---- the flask (js/flask.js): a squat bottle of old black glass, blown by hand (a little out of true, a kick in its foot, a ring of
  // glass laid round its neck), its body caged in pewter against knocks - a band at its foot and one at its shoulder, two straps up its
  // sides riveted to them, three bars on one strap at the levels of its three draughts; a thong of dark leather wound round its neck, a
  // cork under a pewter cap (the cap comes off with the cork: tag 'cap'). What is in it stands to the draughts left (itemanim.js) ----
  ITEM.flask = () => {
    const body = Geo.lathe([[0.0005, -0.0455], [0.01, -0.0472], [0.02, -0.0498], [0.0265, -0.0505], [0.0296, -0.049], [0.0306, -0.046], [0.031, -0.03], [0.0312, -0.015], [0.0308, 0], [0.03, 0.006],
      [0.0278, 0.0125], [0.0235, 0.0185], [0.0165, 0.0235], [0.0108, 0.027], [0.0094, 0.031], [0.0092, 0.044], [0.0102, 0.0455], [0.0112, 0.0475], [0.011, 0.0495], [0.0096, 0.0505], [0.007, 0.0505],
      [0.0068, 0.031], [0.0082, 0.0265], [0.0145, 0.022], [0.0215, 0.017], [0.0258, 0.011], [0.0281, 0.005], [0.0287, 0], [0.029, -0.015], [0.0288, -0.03], [0.0284, -0.0425], [0.0262, -0.0468],
      [0.019, -0.0474], [0.01, -0.0452], [0.0005, -0.0435]], 30), ps = body.attributes.position;
    // (blown by hand: the body a little out of round and leaning; the neck true)
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), a = Math.atan2(z, x), w = Math.max(0, Math.min(1, (0.024 - y) / 0.02)), k = 1 + w * (0.008 * Math.sin(a * 3 + 1.1) + 0.004 * Math.sin(a * 5 + 0.3)); ps.setXYZ(i, x * k + w * 0.0004, y, z * k); }
    body.computeVertexNormals();
    const rim = new THREE.TorusGeometry(0.0097, 0.0015, 6, 22).rotateX(HX).translate(0, 0.0405, 0);
    // the cage: bands, straps, rivets, the bars of the draughts (on the strap to the right as it is held)
    const band = (y0, y1, r) => hl([[r - 0.0012, y0], [r + 0.0003, y0 + 0.0003], [r + 0.0008, y0 + 0.0016], [r + 0.0008, y1 - 0.0016], [r + 0.0003, y1 - 0.0003], [r - 0.0012, y1]], 1, 1, 36);
    const cage = [band(-0.0507, -0.0436, 0.0316), band(-0.0034, 0.0038, 0.0318)];
    for (const sx of [-1, 1]) {
      cage.push(rbx(0.0015, 0.044, 0.0056, 0.0005, sx * 0.0322, -0.0215, 0));
      for (const y of [-0.0472, 0.0002]) cage.push(ball(0.0012, [sx * 0.0331, y, 0], [0.7, 1, 1]));
    }
    for (let k = 1; k <= 3; k++) cage.push(rbx(0.0014, 0.0011, 0.0078, 0.0003, 0.0334, -0.0447 + 0.0447 * k / 3 - 0.0006, 0));
    // the thong round the neck, three turns and its ends hanging
    const coil = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 6 + 0.4; coil.push([Math.cos(a) * 0.0106, 0.0318 + t * 0.0072, Math.sin(a) * 0.0106]); }
    const ends = [wire([[0.0096, 0.0392, 0.0042], [0.0128, 0.0352, 0.0072], [0.0142, 0.026, 0.0108], [0.0146, 0.0175, 0.0124]], 0.0011, 4, 10), wire([[0.0101, 0.0386, 0.0026], [0.0134, 0.0338, 0.0042], [0.0158, 0.0262, 0.0062]], 0.0011, 4, 8)];
    const cap = hl([[0.0005, 0.0583], [0.006, 0.0581], [0.0098, 0.0563], [0.0118, 0.0531], [0.0122, 0.0488], [0.0114, 0.0484], [0.011, 0.0526], [0.009, 0.0554], [0.005, 0.0567], [0.0005, 0.0569]], 1, 1, 20);
    return [
      gq('glassDark', [body, rim]),
      VLIQ([[0.0005, 0.0012], [0.01, 0], [0.019, 0.0012], [0.0258, 0.0024], [0.0276, 0.0042], [0.028, 0.012], [0.028, 0.03], [0.0279, 0.0447], [0.0005, 0.0447]], [0, -0.0447, 0], 28),
      gq('pewter', cage), gq('leatherDk', [wire(coil, 0.0012, 4, 60)].concat(ends)),
      gq('cork', corkG(0.0069, 0.047, 0.008)), gq('pewter', cap, 'cap'),
    ];
  };
  // ---- the spirit (火酒): a small sake bottle of dark stoneware, thrown on a wheel - a full body narrowing to a short neck, a lip
  // turned out; glazed near black, the glaze thinning to brown on its shoulder and stopping short of its foot (the bare clay showing in
  // a ring); a cord round its neck, a cork. Nothing of what is in it shows ----
  ITEM.tokkuri = () => {
    const P = [[0.0005, -0.05], [0.017, -0.05], [0.0185, -0.0485], [0.0195, -0.046], [0.024, -0.043], [0.0275, -0.034], [0.029, -0.02], [0.028, -0.004], [0.0245, 0.01], [0.018, 0.022],
      [0.0112, 0.031], [0.0082, 0.036], [0.0076, 0.046], [0.0094, 0.05], [0.0104, 0.0525], [0.0098, 0.0545], [0.0066, 0.0548]];
    const clay = Geo.lathe(P, 26), body = Geo.lathe(P.filter((p) => p[1] > -0.043).map((p) => [p[0] + 0.0004, p[1]]), 26), bp = body.attributes.position;
    // (the glaze's lower edge not quite level: it ran as it was fired)
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), y = bp.getY(i); if (y < -0.036) { const a = Math.atan2(z, x); bp.setY(i, y + 0.003 * Math.sin(a * 3 + 0.6) + 0.002 * Math.sin(a * 7)); } }
    body.computeVertexNormals();
    // (a wash of brown over the shoulder, where the glaze ran thin)
    const sh = Geo.lathe(P.filter((p) => p[1] > -0.004 && p[1] < 0.032).map((p) => [p[0] + 0.0007, p[1]]), 26);
    return [gq('clay', clay), gq('glazeBk', body), gq('glazeDk', sh), gq('cork', corkG(0.0064, 0.052, 0.009)), gq('cord', tieG(0.0082, 0.038, 0.018))];
  };
  // the dragon's blood (竜血酒): the spirit's bottle, its cork sealed under dark red wax that has run down the neck
  ITEM.tokkuriSeal = () => ITEM.tokkuri().concat([gq('wax', waxG(0.0106, 0.0505, 0.011, 0.006))]);
  // which vessel each draught comes in (the rest: the phial)
  X.VESSEL = { h_water: 'ampulla', h_brew: 'tonic', h_snake: 'stoneware', h_dragon: 'tokkuriSeal', u_invis: 'vial', h_fairy: 'fairy', flask: 'flask', u_spirit: 'tokkuri' };
  // ---- the whetstone (金剛砥石): a long stone of two grits glued back to back - the coarse dark below, the fine pale above, its face worn
  // hollow along its length and wet with grey slurry - held between two stops on a block of old oak ----
  ITEM.whetstone = () => {
    const L = 0.15, W = 0.05, slab = (h, y, dish) => {
      const g = new THREE.BoxGeometry(W, h, L, 6, 1, 18), p = g.attributes.position;
      if (dish) for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const u = p.getZ(i) / (L / 2), v = p.getX(i) / (W / 2); p.setY(i, p.getY(i) - dish * (1 - u * u) * (1 - 0.35 * v * v)); }
      g.computeVertexNormals(); return g.translate(0, y, 0);
    };
    const wood = [rbx(0.07, 0.018, 0.196, 0.004, 0, -0.019, 0), rbx(0.058, 0.014, 0.012, 0.003, 0, -0.005, 0.082), rbx(0.058, 0.014, 0.012, 0.003, 0, -0.005, -0.082)];
    const feet = [rbx(0.074, 0.007, 0.022, 0.002, 0, -0.0305, 0.07), rbx(0.074, 0.007, 0.022, 0.002, 0, -0.0305, -0.07)];
    const wet = Geo.xf(new THREE.CircleGeometry(0.019, 14).rotateX(-HX), [0.004, 0.0122, 0.01], null, [0.9, 1, 2.1]);
    return [gq('wood', wood.concat(feet)), gq('hone', slab(0.012, -0.004, 0)), gq('honeFine', slab(0.012, 0.0082, 0.0032)), gq('slurry', wet)];
  };
  // ---- the golden apple: an apple ripened to gold and russet (its skin: appleSkin), its shoulders a little uneven, the hollow of its
  // stalk and its eye with the dry sepals in it, a woody stalk, one leaf with its midrib ----
  ITEM.apple = () => {
    const g = new THREE.LatheGeometry(spl([[0.0005, -0.033], [0.006, -0.0345], [0.013, -0.037], [0.024, -0.034], [0.036, -0.022], [0.043, -0.004], [0.044, 0.01], [0.04, 0.024], [0.03, 0.033], [0.016, 0.034], [0.007, 0.028], [0.0005, 0.024]], 26), 28), ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), a = Math.atan2(z, x), k = 1 + 0.035 * Math.sin(a * 5 + 0.4) * Math.max(0, -y / 0.03) + 0.02 * Math.sin(a * 3 + 1.3) * Math.max(0, y / 0.03) + 0.01 * Math.sin(a * 2); ps.setX(i, x * k); ps.setZ(i, z * k); }
    g.computeVertexNormals();
    const sep = []; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; sep.push(wire([[Math.cos(a) * 0.0015, -0.0335, Math.sin(a) * 0.0015], [Math.cos(a) * 0.004, -0.0352, Math.sin(a) * 0.004], [Math.cos(a + 0.3) * 0.0062, -0.0345, Math.sin(a + 0.3) * 0.0062]], 0.0009, 3, 4)); }
    const leaf = Geo.xf(sheet(-0.042, 0, (v) => 0.013 * Math.pow(Math.sin(Math.PI * (0.06 + 0.92 * v)), 0.8), (x, v) => -x * x * 16 + Math.sin(v * 7) * 0.0008, 7, 4, 0), [0.003, 0.043, 0.002], [0.5, 0.4, -2.0]);
    return [gq('appleSkin', g), gq('stalk', [tubeR([[0, 0.025, 0], [0.0012, 0.036, 0.0005], [0.004, 0.047, 0.001]], (t) => 0.0018 - t * 0.0006, 5, 6)].concat(sep)), gq('leaf', leaf), gq('stalk', wire([[0.003, 0.043, 0.002], [0.016, 0.054, 0.012], [0.03, 0.06, 0.02]], 0.0006, 3, 6))];
  };
  // ---- the troll's heart: too large for a man's. Broad at its base, narrowing to an apex turned aside, its left side fuller towards
  // the apex and its back flatter; the atria smaller and set back above the coronary groove, an auricle lying forward on either side of
  // the vessels; the grooves sunk in it - round it under the atria, and down its front and its back between the ventricles - with the
  // arteries running in them and their branches down it aslant; the great vessels cut short above (their bores dark). Irregular, as
  // flesh is: no lobes round it, no even ribs ----
  const hsm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const heartAt = (dx, dy, dz) => {
    const l = Math.hypot(dx, dy, dz) || 1, x = dx / l, y = dy / l, z = dz / l, lo = Math.max(0, -y), hi = Math.max(0, y);
    let r = 0.05 * (1 - 0.44 * Math.pow(lo, 1.5)) * (1 + 0.08 * Math.max(0, -x) * lo + 0.05 * Math.max(0, z) * (1 - hi)) * (1 - 0.08 * Math.pow(Math.max(0, -z), 2));
    const av = y - 0.12 * x + 0.08 * z;
    r *= 1 - 0.12 * hsm(0.4, 0.62, av);
    r += 0.0065 * Math.exp(-(Math.pow(x + 0.55, 2) + Math.pow(y - 0.62, 2) + Math.pow(z - 0.45, 2)) / 0.05) + 0.0055 * Math.exp(-(Math.pow(x - 0.62, 2) + Math.pow(y - 0.55, 2) + Math.pow(z - 0.42, 2)) / 0.045);
    r -= 0.0018 * Math.exp(-Math.pow((av - 0.42) / 0.075, 2));
    r -= 0.0026 * Math.exp(-Math.pow((x - (-0.08 + 0.42 * y)) / 0.1, 2)) * hsm(0, 0.3, z) * hsm(0.62, 0.38, y);
    r -= 0.0018 * Math.exp(-Math.pow((x - (0.1 + 0.3 * y)) / 0.1, 2)) * hsm(0, 0.3, -z) * hsm(0.55, 0.33, y);
    r *= 1 + 0.013 * Math.sin(x * 5.3 + y * 3.1 + 1.2) * Math.sin(z * 4.7 - y * 2.3 + 0.4) + 0.007 * Math.sin(x * 11.7 + z * 9.1 + y * 6.3) + 0.004 * Math.sin(y * 17.3 - x * 7.9 + z * 13.1);
    return [x * r - lo * 0.016 * (1 - y), y * r * 1.18, z * r * 0.88];
  };
  ITEM.heart = () => {
    const g = new THREE.SphereGeometry(1, 48, 34), ps = g.attributes.position;
    for (let i = 0; i < ps.count; i++) { const p = heartAt(ps.getX(i), ps.getY(i), ps.getZ(i)); ps.setXYZ(i, p[0], p[1], p[2]); }
    g.computeVertexNormals();
    // a vessel lying on the surface along directions (x, y) on the front (z > 0) or the back, raised a little, tapering
    const onSurf = (x, y, back, lift) => { const zz = Math.sqrt(Math.max(0.03, 1 - x * x - y * y)) * (back ? -1 : 1), p = heartAt(x, y, zz), n = new THREE.Vector3(p[0], p[1] / 1.18, p[2] / 0.88).normalize(); return [p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift]; };
    const vessel = (f, n, r0, r1, back) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, q = f(t); pts.push(onSurf(q[0], q[1], back, (r0 + (r1 - r0) * t) * 0.2)); } return tubeR(pts, (t) => (r0 + (r1 - r0) * t) * Math.min(1, t * 6 + 0.25) * Math.min(1, (1 - t) * 5 + 0.05), 5, n + 4); };
    const ves = [];
    // (down the front groove, wandering a little; two branches off it to the left, aslant; a vein beside it)
    ves.push(vessel((t) => { const y = 0.44 - t * 1.17; return [-0.08 + 0.42 * y + 0.025 * Math.sin(t * 9 + 0.5), y]; }, 14, 0.0019, 0.0008));
    for (const [t0, len] of [[0.22, 0.42], [0.45, 0.36], [0.66, 0.24]]) { const y0 = 0.44 - t0 * 1.17, x0 = -0.08 + 0.42 * y0; ves.push(vessel((t) => [x0 - t * len * 0.75 + 0.02 * Math.sin(t * 7), y0 - t * len * 0.65], 8, 0.0011, 0.0005)); }
    ves.push(vessel((t) => { const y = 0.36 - t * 0.8; return [-0.03 + 0.42 * y + 0.018 * Math.sin(t * 6 + 2), y]; }, 10, 0.0013, 0.0006));
    // (round the right in the coronary groove, and a branch down the right margin)
    { const pts = []; for (let i = 0; i <= 12; i++) { const a = 1.35 - i * 0.16; let y = 0.42; for (let k = 0; k < 3; k++) { const rho = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.cos(a) * rho, z = Math.sin(a) * rho; y = 0.42 + 0.12 * x - 0.08 * z; } const rho = Math.sqrt(1 - y * y), d = [Math.cos(a) * rho, y, Math.sin(a) * rho], p = heartAt(d[0], d[1], d[2]), lift = 0.0003; pts.push([p[0] * (1 + lift / 0.05), p[1] * (1 + lift / 0.05), p[2] * (1 + lift / 0.05)]); } ves.push(tubeR(pts, (t) => (0.0018 - t * 0.0006) * Math.min(1, t * 6 + 0.25) * Math.min(1, (1 - t) * 5 + 0.05), 5, 16)); }
    ves.push(vessel((t) => [0.62 - t * 0.12, 0.3 - t * 0.7], 8, 0.0011, 0.0005));
    // (down the back groove)
    ves.push(vessel((t) => { const y = 0.38 - t * 0.95; return [0.1 + 0.3 * y + 0.02 * Math.sin(t * 8), y]; }, 10, 0.0015, 0.0006, true));
    // the great vessels: the aorta arching over, the pulmonary trunk before it, two veins behind
    ves.push(tubeR([[0.002, 0.042, 0.004], [0.003, 0.064, 0.005], [-0.005, 0.075, 0.0], [-0.014, 0.073, -0.008], [-0.019, 0.064, -0.012]], 0.0102, 12, 16), tubeR([[0.014, 0.038, 0.02], [0.016, 0.064, 0.026], [0.012, 0.076, 0.03]], 0.0096, 12, 8), tubeR([[0.03, 0.03, -0.012], [0.034, 0.064, -0.014]], 0.0078, 10, 6), tubeR([[-0.026, 0.034, -0.026], [-0.03, 0.05, -0.036]], 0.006, 8, 6));
    const bores = [[[-0.019, 0.064, -0.012], [-0.4, -0.7, -0.45], 0.0082], [[0.012, 0.076, 0.03], [-0.25, 0.75, 0.3], 0.0076], [[0.034, 0.064, -0.014], [0.1, 1, -0.05], 0.0058], [[-0.03, 0.05, -0.036], [-0.2, 0.75, -0.55], 0.0044]].map(([p, n, r]) => { const d = new THREE.CircleGeometry(r, 14), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n[0], n[1], n[2]).normalize()); d.applyQuaternion(q); const nn = new THREE.Vector3(n[0], n[1], n[2]).normalize(); d.translate(p[0] + nn.x * 0.0004, p[1] + nn.y * 0.0004, p[2] + nn.z * 0.0004); return d; });
    return [gq('flesh', [g]), gq('vessel', ves), gq('lumen', bores)];
  };
  // ---- a plate of armour to slip into a vest: forged steel dished a little both ways, its top edge rolled over, its other edges
  // turned, hammer marks over its face, a lining of leather riveted at its sides, the armourer's stamp ----
  ITEM.plate = () => {
    const W = 0.075, H = 0.09, bend = (x, y) => -2.4 * x * x - 1.2 * y * y, ham = (x, y) => 0.0006 * Math.sin(x * 260 + Math.sin(y * 190) * 2) * Math.sin(y * 230 + x * 70);
    const face = sheet(-H, H, (v) => W * (0.92 + 0.08 * v) - Math.pow(Math.abs(v - 0.5) * 2, 6) * 0.006, (x, v) => { const y = -H + 2 * H * v; return bend(x, y) + ham(x, y); }, 12, 12, 0.004);
    const edge = (y, k) => { const pts = []; for (let i = 0; i <= 12; i++) { const x = (i / 12 * 2 - 1) * W * (0.92 + 0.08 * k) * 0.99; pts.push([x, y, bend(x, y) - 0.0015]); } return tubeR(pts, 0.0036, 6, false); };
    const side = (sx) => { const pts = []; for (let i = 0; i <= 10; i++) { const y = -H + 2 * H * i / 10, x = sx * (W * (0.92 + 0.08 * i / 10) - 0.001); pts.push([x, y, bend(x, y) - 0.001]); } return tubeR(pts, 0.0022, 5, false); };
    const rv = []; for (const sx of [-1, 1]) for (const k of [-0.6, 0, 0.6]) { const y = k * H, x = sx * (W * (0.92 + 0.08 * (k + 1) / 2) - 0.007); rv.push(ball(0.0034, [x, y, bend(x, y) + 0.001], [1, 1, 0.55]), hl([[0.0005, 0], [0.0052, 0], [0.0052, 0.0008], [0.0005, 0.001]], 1, 1, 10).rotateX(HX).translate(x, y, bend(x, y) - 0.0005)); }
    const lining = []; for (const sx of [-1, 1]) lining.push(sheet(-H * 0.94, H * 0.94, () => 0.006, (x, v) => { const y = -H + 2 * H * v, xx = sx * (W * (0.92 + 0.08 * v) - 0.004); return bend(xx, y) - 0.0045; }, 8, 1, 0.002).translate(sx * (W * 0.96 - 0.004), 0, 0));
    const stamp = [new THREE.TorusGeometry(0.008, 0.0009, 4, 18).translate(0, H * 0.55, bend(0, H * 0.55) + 0.0004), rbx(0.0016, 0.009, 0.0008, 0.0003, 0, H * 0.55, bend(0, H * 0.55) + 0.0004)];
    return [gq('plateSteel', [face, edge(H, 1), edge(-H, 0), side(-1), side(1)].concat(stamp)), gq('brassOld', rv), gq('leather', lining)];
  };
  // ---- the master's repair kit: a roll of oiled leather laid open, its pockets holding an awl, a pair of pliers, a needle and a spool
  // of waxed thread, a small hammer; the rest of it still rolled up at one end, its tie hanging ----
  ITEM.toolRoll = () => {
    const L = 0.2, D = 0.11, R = 0.016, x0 = L / 2 - 0.035;
    // (the sheet flat on the ground along x, its far end rolled up round z, getting tighter)
    const sheetL = strip(18, 6, (s) => { const d = -L / 2 + s * (L + 0.06); if (d <= x0) return [d, 0.0012 * Math.sin(s * 9), 0]; const ph = (d - x0) / R, r = R * (1 - 0.1 * ph / 6.3); return [x0 + Math.sin(ph) * r, R - Math.cos(ph) * r, 0]; }, () => [0, 0, 1], () => D / 2, 18);
    const flap = rbx(x0 + L / 2 - 0.01, 0.003, 0.04, 0.0012, (x0 - L / 2) / 2, 0.0028, D / 2 - 0.022);
    const seams = [-0.06, -0.025, 0.01].map((x) => rbx(0.0012, 0.0036, 0.038, 0.0004, x, 0.003, D / 2 - 0.022));
    const lay = (g, x, z) => g.rotateX(HX).translate(x, 0.0075, z);   // (a tool drawn up y, laid across the roll in its pocket)
    const awlW = lay(hl([[0.0005, -0.04], [0.006, -0.04], [0.0075, -0.03], [0.0072, -0.01], [0.0055, 0], [0.0005, 0]], 1, 1, 10), -0.078, 0.012);
    const awlS = [lay(prism(0.0011, 0.04, [0, 0.02, 0], null, 5), -0.078, 0.012), lay(spike(0.0011, 0.006, [0, 0.043, 0], null, 4), -0.078, 0.012)];
    const jaw = (sz) => ext([[-0.002, -0.032], [0.002, -0.032], [0.0028, 0.008], [0.0012, 0.03], [-0.0012, 0.03], [-0.0028, 0.008]], 0.004, 0.0006).rotateZ(sz * 0.1).translate(sz * 0.0026, 0, 0);
    const pliers = [jaw(1), jaw(-1), prism(0.003, 0.008, [0, 0.006, 0], [HX, 0, 0], 8)].map((g) => g.rotateX(-HX).rotateY(HX).rotateX(HX).translate(-0.042, 0.0065, 0.008));
    const mhH = lay(hl([[0.0005, -0.055], [0.0042, -0.055], [0.0036, 0], [0.0005, 0]], 0.8, 1, 8), -0.008, 0.02), mhHead = rbx(0.01, 0.01, 0.026, 0.002, -0.008, 0.0075, -0.012);
    const spool = hl([[0.0005, -0.009], [0.009, -0.009], [0.009, -0.0075], [0.0062, -0.0068], [0.0062, 0.0068], [0.009, 0.0075], [0.009, 0.009], [0.0005, 0.009]], 1, 1, 14).rotateX(HX).translate(0.04, 0.0105, -0.01);
    const thread = [hl([[0.0062, -0.0066], [0.0078, -0.006], [0.008, 0.006], [0.0062, 0.0066]], 1, 1, 14).rotateX(HX).translate(0.04, 0.0105, -0.01), wire([[0.048, 0.006, -0.01], [0.058, 0.002, 0.004], [0.052, 0.0016, 0.02], [0.066, 0.0016, 0.03]], 0.0006, 3, 10)];
    const needle = prism(0.0004, 0.034, [0.03, 0.002, 0.03], [HX, 0, 0.3], 4);
    const tie = strip(8, 1, (s) => [x0 + 0.004 + s * 0.03, 0.002 + Math.max(0, 0.02 - s * 0.06), -0.012 - s * 0.034 + Math.sin(s * 5) * 0.004], () => [0, 0, 1], () => 0.004, 18);
    return [gq('leather', [sheetL, tie]), gq('leatherDk', [flap].concat(seams)), gq('wood', [awlW, mhH]), gq('steel', awlS.concat(pliers, [mhHead, needle])),
      gq('cord', [spool].concat(thread)), gq('brassOld', [-0.065, -0.03, 0.005].map((x) => ball(0.0026, [x, 0.0045, D / 2 - 0.004], [1, 0.5, 1])))];
  };
  // ---- the gun oil (ガンオイル): a small flat can of tin, painted once and worn to the metal at its rims, its shoulders drawn in to a collar
  // and a long thin spout bent over, a paper label round it; its mouth at the spout's end. With it a rag: a pad of linen folded over itself, one
  // corner hanging, darker where it is soaked (the rag alone, held to its own middle: ITEM.rag) ----
  const flat = (g) => g.scale(1, 1, 0.62);
  ITEM.oilcan = () => {
    const body = flat(hl([[0.0005, -0.05], [0.0265, -0.05], [0.028, -0.0485], [0.028, 0.0205], [0.0265, 0.022], [0.0005, 0.022]], 1, 1, 26));
    const rims = [-0.0492, 0.0212].map((y) => flat(hl([[0.0262, -0.0016], [0.0292, -0.0012], [0.0292, 0.0012], [0.0262, 0.0016]], 1, 1, 26).translate(0, y, 0)));
    const shoulder = flat(hl([[0.0268, 0.0215], [0.0225, 0.029], [0.0125, 0.036], [0.0078, 0.0385], [0.0005, 0.0385]], 1, 1, 24));
    const collar = hl([[0.0005, 0.037], [0.0078, 0.037], [0.0082, 0.0385], [0.0082, 0.0445], [0.0066, 0.0455], [0.0066, 0.049], [0.0005, 0.049]], 1, 1, 16);
    const spout = tubeR([[0, 0.046, 0], [0.0005, 0.066, 0], [0.0035, 0.0815, 0], [0.0125, 0.091, 0], [0.027, 0.0955, 0], [0.0435, 0.0985, 0]], (t) => 0.0043 - 0.0026 * t, 10, 18), mouth = ball(0.0021, [0.0435, 0.0985, 0], [0.7, 1, 1]);
    const lab = flat(hl([[0.02835, -0.034], [0.0285, -0.034], [0.0285, 0.008], [0.02835, 0.008]], 1, 1, 26));
    const print = [rbx(0.026, 0.0034, 0.0006, 0.0002, 0, 0.0, 0.0179), rbx(0.018, 0.0016, 0.0006, 0.0002, -0.002, -0.0075, 0.0179), rbx(0.02, 0.0016, 0.0006, 0.0002, 0.001, -0.0125, 0.0179), new THREE.TorusGeometry(0.0046, 0.0008, 4, 16).translate(0, -0.0225, 0.0178)];
    return [gq('oilPaint', body), gq('tin', rims.concat([shoulder, spout])), gq('brassOld', [collar]), gq('dark', mouth), gq('label', lab), gq('ink', print)];
  };
  ITEM.rag = () => {
    const pad = (w, d, y, k) => { const g = new THREE.BoxGeometry(w, 0.007, d, 12, 1, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * (1 + 0.05 * Math.sin(z * 90 + k)), p.getY(i) + 0.0022 * Math.sin(x * 95 + k) * Math.cos(z * 80 + k * 2) - 7 * x * x, z * (1 + 0.06 * Math.sin(x * 80 + k * 3))); } g.computeVertexNormals(); return g.translate(0, y, 0); };
    const hang = strip(10, 4, (s) => [0.03 + s * 0.018, 0.002 - s * s * 0.046, 0.004 + Math.sin(s * 5) * 0.004], () => [0, 0, 1], () => 0.022, 26);
    return [gq('linen', [pad(0.07, 0.05, 0, 0), pad(0.064, 0.046, 0.0066, 1.7), hang]), gq('linenOil', pad(0.044, 0.034, -0.0032, 0.6))];
  };
  // (as it lies about: the can on its foot, the rag folded beside it)
  ITEM.gunoil = () => ITEM.oilcan().concat(ITEM.rag().map((q) => { const g = q.g.clone(); g.rotateY(0.5); g.translate(0.052, -0.039, 0.026); return gq(q.m, g); }));
  // ---- the armourer's box (甲冑師の工具箱): an open box of oak, its two ends cut to a gable and a bar of ash through them to carry it by,
  // iron at its corners and along its rims; a hammer and a pair of tongs standing in it, a rasp, a cap of steel being mended, a roll of hide ----
  ITEM.toolbox = () => {
    const L = 0.17, D = 0.086, H = 0.042, T = 0.007, y0 = -0.045, wood = [], iron = [], rivet = [];
    wood.push(rbx(L, T, D, 0.0015, 0, y0, 0));
    for (const s of [-1, 1]) wood.push(rbx(L - 0.004, H, T, 0.0015, 0, y0 + H / 2, s * (D / 2 - T / 2)));
    const e = D / 2, end = [[-e, -0.003], [e, -0.003], [e, H + 0.004], [0.017, 0.092], [0.010, 0.1], [-0.010, 0.1], [-0.017, 0.092], [-e, H + 0.004]];
    for (const s of [-1, 1]) wood.push(ext(end, T + 0.001, 0.0012).rotateY(HX).translate(s * (L / 2 - T / 2), y0, 0));
    for (const s of [-1, 1]) {
      iron.push(rbx(L + 0.002, 0.005, 0.0024, 0.0006, 0, y0 + H - 0.004, s * (D / 2 + 0.0005)));
      for (const q of [-1, 1]) { iron.push(rbx(0.017, H, 0.0022, 0.0006, q * (L / 2 - 0.0085), y0 + H / 2, s * (D / 2 + 0.0006)), rbx(0.0022, H, 0.017, 0.0006, q * (L / 2 + 0.0012), y0 + H / 2, s * (D / 2 - 0.0085))); for (const h of [0.01, 0.028]) rivet.push(ball(0.002, [q * (L / 2 - 0.0085), y0 + h, s * (D / 2 + 0.0018)], [1, 1, 0.6])); }
    }
    for (const s of [-1, 1]) iron.push(hl([[0.0005, -0.0012], [0.0105, -0.0012], [0.0105, 0.0012], [0.0005, 0.0012]], 1, 1, 12).rotateZ(HX).translate(s * (L / 2 + 0.0012), y0 + 0.086, 0));
    const bar = prism(0.0062, L + 0.008, [0, y0 + 0.086, 0], [0, 0, HX], 10);
    // (the hammer: its head up, one face round, one drawn to a blunt wedge; the tongs' two reins crossed at a rivet, their bits up)
    const lean = (g, x, z, rx, rz) => g.rotateZ(rz).rotateX(rx).translate(x, y0, z);
    const haft = lean(hl([[0.0005, 0.004], [0.0052, 0.004], [0.0044, 0.05], [0.0038, 0.092], [0.0005, 0.092]], 0.8, 1, 8), -0.05, 0.016, 0.2, 0.14);
    const head = [rbx(0.03, 0.013, 0.013, 0.002, 0.004, 0.093, 0), hl([[0.0005, -0.006], [0.0082, -0.006], [0.0092, -0.004], [0.0092, 0.004], [0.0082, 0.006], [0.0005, 0.006]], 1, 1, 12).rotateZ(HX).translate(-0.016, 0.093, 0), ext([[0.018, 0.0868], [0.034, 0.0918], [0.034, 0.0942], [0.018, 0.0992]], 0.012, 0.001)].map((g) => lean(g, -0.05, 0.016, 0.2, 0.14));
    const rein = (s) => tubeR([[s * 0.009, 0.004, 0], [s * 0.0075, 0.045, 0], [0, 0.074, s * 0.0015], [-s * 0.0062, 0.086, 0], [-s * 0.0022, 0.1, 0]], (t) => 0.0024 + (t > 0.7 ? 0.0008 : 0), 6, 14);
    const tongs = [rein(1), rein(-1), prism(0.0036, 0.009, [0, 0.074, 0], [HX, 0, 0], 8)].map((g) => lean(g, 0.056, -0.014, -0.16, -0.12));
    const rasp = lean(ext([[-0.0056, 0.004], [0.0056, 0.004], [0.0056, 0.074], [0.0036, 0.082], [-0.0036, 0.082], [-0.0056, 0.074]], 0.0034, 0.0006), 0.03, 0.022, 0.24, 0.05);
    const cap = Geo.xf(new THREE.SphereGeometry(0.029, 18, 9, 0, Math.PI * 2, 0, HX * 1.05), [0.002, y0 + 0.02, -0.008], [0.35, 0.3, -0.25], [1, 0.95, 1.12]);
    const arc = (r) => Array.from({ length: 13 }, (_, i) => [Math.cos(Math.PI * i / 12) * r, Math.sin(Math.PI * i / 12) * r]);
    const comb = Geo.xf(ext(arc(0.031).concat(arc(0.0265).reverse()), 0.0034, 0.0006).rotateY(HX), [0.002, y0 + 0.02, -0.008], [0.35, 0.3, -0.25], [1, 0.95, 1.12]);
    const roll = hl([[0.0005, -0.03], [0.0105, -0.03], [0.0118, -0.026], [0.0112, 0], [0.0118, 0.026], [0.0105, 0.03], [0.0005, 0.03]], 1, 1, 12).rotateX(HX).translate(-0.028, y0 + 0.032, -0.006);
    const tie = [-0.014, 0.012].map((z) => new THREE.TorusGeometry(0.0118, 0.0011, 5, 16).translate(-0.028, y0 + 0.032, z - 0.006));
    return [gq('wood', wood.concat([bar, haft])), gq('gun', iron), gq('brassOld', rivet), gq('steel', head.concat([rasp])), gq('tin', tongs), gq('plateSteel', [cap, comb]), gq('leather', roll), gq('cord', tie)];
  };
  // a sprig of herbs tied with thread
  ITEM.herb = () => {
    const lf = []; for (let i = 0; i < 7; i++) lf.push(Geo.xf(sheet(-0.09 + (i % 3) * 0.012, 0, (v) => 0.0035 + 0.012 * Math.pow(Math.sin(Math.PI * (1 - v) * 0.92), 0.7), (x) => -x * x * 14, 5, 2, 0), [(i - 3) * 0.006, 0.01, 0], [Math.PI + (i % 2 ? 0.25 : -0.2), i * 0.9, (i - 3) * 0.2]));
    return [gq('green', lf), gq('cord', [new THREE.TorusGeometry(0.011, 0.0025, 4, 10).rotateX(HX).translate(0, 0.0, 0), prism(0.004, 0.05, [0, -0.02, 0], null, 5)])];
  };
  // the small gear: a map with curling edges, a scroll, a quill feather, an hourglass, a case of cartridges, a hand lantern, a whetstone, a box
  ITEM.u_map = () => [gq('paper', sheet(-0.06, 0.06, () => 0.08, (x, v, u) => Math.pow(Math.abs(u), 3) * 0.02 + Math.sin(v * 6) * 0.003, 6, 8, 0)), gq('gun', [rbx(0.05, 0.002, 0.002, 0.0005, -0.02, 0.02, 0.002, [0, 0, 0.5]), rbx(0.04, 0.002, 0.002, 0.0005, 0.02, -0.01, 0.002, [0, 0, -0.7]), new THREE.TorusGeometry(0.008, 0.0012, 3, 10).translate(0.03, 0.022, 0.002)])];
  ITEM.u_wind = () => [gq('paper', hl([[0.0005, -0.06], [0.016, -0.06], [0.018, -0.055], [0.018, 0.055], [0.016, 0.06], [0.0005, 0.06]], 1, 1, 12).rotateZ(HX)), gq('wood', [prism(0.005, 0.15, [0, 0, 0], [0, 0, HX], 6), ball(0.009, [-0.076, 0, 0]), ball(0.009, [0.076, 0, 0])]), gq('wax', hl([[0.0005, 0], [0.01, 0], [0.012, 0.003], [0.0005, 0.005]], 1, 1, 10).rotateX(HX).translate(0, 0, 0.018))];
  ITEM.u_feather = () => [gq('cloth', [sheet(-0.07, 0.07, (v) => 0.003 + 0.02 * Math.pow(Math.sin(Math.PI * (0.04 + 0.9 * v)), 0.6) * (v > 0.12 ? 1 : 0.15), (x) => -x * x * 5, 12, 2, 0), prism(0.0015, 0.16, [0, -0.005, 0.001], null, 4)])];
  ITEM.u_sand = () => [gq('glass', [hl([[0.0005, 0.002], [0.006, 0.004], [0.026, 0.03], [0.028, 0.04], [0.0005, 0.04]], 1, 1, 14), hl([[0.0005, -0.04], [0.028, -0.04], [0.026, -0.03], [0.006, -0.004], [0.0005, -0.002]], 1, 1, 14)]),
    gq('wood', [hl([[0.0005, 0.04], [0.035, 0.04], [0.037, 0.044], [0.035, 0.05], [0.0005, 0.05]], 1, 1, 14), hl([[0.0005, -0.05], [0.035, -0.05], [0.037, -0.044], [0.035, -0.04], [0.0005, -0.04]], 1, 1, 14)].concat([0, 1, 2].map((i) => prism(0.003, 0.082, [Math.cos(i * 2.094) * 0.031, 0, Math.sin(i * 2.094) * 0.031], null, 5)))),
    gq('paper', hl([[0.0005, -0.038], [0.022, -0.038], [0.012, -0.022], [0.0005, -0.016]], 1, 1, 10))];
  ITEM.u_ammo = () => [gq('gun', [rbx(0.12, 0.062, 0.07, 0.006, 0, -0.004, 0), rbx(0.124, 0.014, 0.074, 0.004, 0, 0.03, 0), tubeR([[-0.03, 0.037, 0], [-0.025, 0.055, 0], [0.025, 0.055, 0], [0.03, 0.037, 0]], 0.003, 4, 10)]), gq('brass', [rbx(0.014, 0.022, 0.004, 0.001, 0, 0.018, 0.036), rbx(0.09, 0.004, 0.002, 0.0005, 0, -0.008, 0.0355)])];
  ITEM.u_lantern = () => { const o = []; for (const q of (X.wareGeo && X.wareGeo('revive')) || []) { const g = q.g.clone(); g.scale(0.36, 0.36, 0.36); o.push({ g, m: q.m === 'iron' ? 'gun' : 'glass', tag: null }); } return o; };
  ITEM.u_whet = () => [gq('stone', [rbx(0.12, 0.022, 0.04, 0.005, 0, 0, 0)])];
  ITEM.device = () => [gq('gun', rbx(0.08, 0.055, 0.06, 0.006, 0, 0, 0)), gq('brass', [rbx(0.03, 0.02, 0.064, 0.003, 0, 0.018, 0), rbx(0.084, 0.006, 0.064, 0.002, 0, -0.018, 0), ball(0.005, [0, 0.018, 0.033])])];
  X.itemGeo = function (name) { if (itemC[name] !== undefined) return itemC[name]; let r = null; try { r = ITEM[name] ? ITEM[name]() : null; if (r) for (const q of r) if (q && q.g) { q.g = Geo.weld(q.g); q.g.computeBoundingSphere(); } } catch (e) { console.warn('gfx: no item', name, e); (X.propErr = X.propErr || {})[name] = String(e && e.stack).slice(0, 300); r = null; } return (itemC[name] = r); };

  // ---- what is fitted to a gun (weapons.js), in the gun's own measure (forward is -z): lists of parts { g, m }. A muzzle piece
  // starts at the muzzle and runs forward of it, r its radius there; what hangs under the barrel hangs from the origin ----
  const ATT = {}, attC = {};
  const aq = (m, list) => ({ g: Geo.merge(Array.isArray(list) ? list : [list]), m });
  const ringF = (r, f, t) => lathe([[r - t, f - t], [r, f - t * 0.4], [r, f + t * 0.4], [r - t, f + t]], 16);
  // ---- the parts that take the place of a gun's own: its barrel and what is on the end of that. Each gun's bore, and what of it is
  // to be seen, in BT; a barrel or a muzzle piece is shaped to those measures, so that it is the gun's and not a thing laid over it.
  // A profile turned about the bore ([radius, forward] pairs), its edges kept sharp ----
  const turnZ = (p, seg, x, y) => {
    seg = seg || 26; x = x || 0; y = y || 0; const n = p.length - 1, N = [], pos = [], nor = [];
    for (let i = 0; i < n; i++) { const dr = p[i + 1][0] - p[i][0], df = p[i + 1][1] - p[i][1], l = Math.hypot(dr, df) || 1; N.push([df / l, -dr / l]); }
    const near = (a, b) => { if (!b || a[0] * b[0] + a[1] * b[1] < 0.86) return a; const u = a[0] + b[0], v = a[1] + b[1], l = Math.hypot(u, v); return [u / l, v / l]; };
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[i + 1], na = near(N[i], N[i - 1]), nb = near(N[i], N[i + 1]); if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-7) continue;
      for (let k = 0; k < seg; k++) {
        const c0 = Math.cos(k / seg * TAU), s0 = Math.sin(k / seg * TAU), c1 = Math.cos((k + 1) / seg * TAU), s1 = Math.sin((k + 1) / seg * TAU);
        const put = (q, m, c, s) => { pos.push(x + q[0] * c, y + q[0] * s, -q[1]); nor.push(m[0] * c, m[0] * s, -m[1]); };
        if (a[0] > 1e-4) { put(a, na, c0, s0); put(b, nb, c0, s0); put(a, na, c1, s1); }
        if (b[0] > 1e-4) { put(a, na, c1, s1); put(b, nb, c0, s0); put(b, nb, c1, s1); }
      }
    }
    return solid(pos, nor);
  };
  const solid = (pos, nor) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return g; };
  // a bar whose radius is r(angle, forward), over the stations fs along it and as about it (tw: how far these turn with each metre)
  const skin = (r, fs, as, tw) => {
    const pos = [], nor = [], e = 1e-5; tw = tw || 0;
    const nrm = (a, f) => { const q = r(a, f), ra = (r(a + e * 50, f) - r(a - e * 50, f)) / (e * 100), rf = (r(a, f + e) - r(a, f - e)) / (e * 2), c = Math.cos(a), s = Math.sin(a), x = c + ra / q * s, y = s - ra / q * c, l = Math.hypot(x, y, rf); return [x / l, y / l, rf / l]; };
    const n = as.length;
    for (let j = 0; j + 1 < fs.length; j++) for (let k = 0; k < n; k++) {
      const a0 = as[k], a1 = k + 1 < n ? as[k + 1] : as[0] + TAU, f0 = fs[j], f1 = fs[j + 1], K = 0.14;
      const at = (u, v) => { const f = v ? f1 : f0, a = (u ? a1 : a0) + tw * f, q = r(u ? a - 1e-6 : a + 1e-6, f), fi = v ? f1 - (f1 - f0) * K : f0 + (f1 - f0) * K, m = nrm((u ? a1 - (a1 - a0) * K : a0 + (a1 - a0) * K) + tw * fi, fi); return [q * Math.cos(a), q * Math.sin(a), -f, m]; };
      const A = at(0, 0), B = at(1, 0), C = at(0, 1), D = at(1, 1);
      for (const q of [A, C, B, B, C, D]) { pos.push(q[0], q[1], q[2]); nor.push(q[3][0], q[3][1], q[3][2]); }
    }
    return solid(pos, nor);
  };
  // n channels cut down a bar of radius R from fa to fb, w of the way round, d deep, run out at both ends as a round cutter leaves them
  const fluteG = (R, fa, fb, n, w, d, tw, rows, few) => {
    const as = [], half = w / 2, run = Math.min((fb - fa) * 0.3, R * w * TAU / n * 0.9), per = TAU / n; tw = tw || 0;
    for (let i = 0; i < n; i++) for (const p of few ? [0, 0.5 - half, 0.5, 0.5 + half] : [0, 0.5 - half, 0.5 - half * 0.82, 0.5 - half * 0.45, 0.5, 0.5 + half * 0.45, 0.5 + half * 0.82, 0.5 + half]) as.push((i + p) * per);
    const K = few ? [0, 0.2, 1] : [0, 0.05, 0.16, 0.36, 0.65, 1], fs = K.map((k) => fa + run * k); for (let i = 1; i < (rows || 1); i++) fs.push(fa + run + (fb - fa - run * 2) * i / (rows || 1)); for (let i = K.length - 1; i >= 0; i--) fs.push(fb - run * K[i]);
    return skin((a, f) => {
      const e = Math.max(0, Math.min(1, Math.min(f - fa, fb - f) / run)), k = Math.sqrt(1 - (1 - e) * (1 - e)); let p = (a - tw * f) / per; p = Math.abs(p - Math.floor(p) - 0.5) / half;
      return p >= 1 ? R : R - d * k * Math.pow(1 - p * p, 0.75);
    }, fs, as, tw);
  };
  // a round outline with n teeth, its gaps down to r0 (a knurled ring, a castle nut); one of two bores side by side; a band of the first
  const gear = (r0, r1, n, w) => { const p = []; w = w || 0.5; for (let i = 0; i < n; i++) for (const [q, r] of [[0, r0], [(1 - w) / 2, r0], [(1 - w) / 2 + 0.1 * w, r1], [(1 + w) / 2 - 0.1 * w, r1], [(1 + w) / 2, r0]]) if (q || n < 12) { const a = (i + q) / n * TAU; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return p; };
  const stad = (r, dx, n) => { const p = []; n = n || 12; for (let i = 0; i <= n; i++) { const a = -HX + i / n * Math.PI; p.push([dx + Math.cos(a) * r, Math.sin(a) * r]); } for (let i = 0; i <= n; i++) { const a = HX + i / n * Math.PI; p.push([-dx + Math.cos(a) * r, Math.sin(a) * r]); } return p; };
  const knurl = (r, f0, f1, n) => sec(gear(r - 0.0009, r, n || Math.max(18, Math.min(40, Math.round(r * TAU / 0.003))), 0.62), f0, f1, 0);
  // a tube with a wall, a screw's head set in the side of a thing (its axis across the gun, or up)
  const pipeZ = (r0, r1, f0, f1, c, seg) => turnZ([[r0, f0], [r1 - c, f0], [r1, f0 + c], [r1, f1 - c], [r1 - c, f1], [r0, f1], [r0, f0]], seg);
  const scrX = (x, y, f, r, l) => prism(r || 0.0024, l || 0.003, [x, y, -f], [0, 0, HX], 10), scrY = (x, y, f, r, l) => prism(r || 0.0024, l || 0.003, [x, y, -f], null, 10), scrZ = (x, y, f, r, l) => prism(r || 0.0022, l || 0.003, [x, y, -f], [HX, 0, 0], 8);
  // where a lath of colour runs along a piece from f0 to f1 (what the heat has done to it: weapons.js burn), in place of its grain
  const heat = (g, f0, f1) => { const p = g.attributes.position; if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2)); const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + Math.atan2(p.getY(i), p.getX(i)) / TAU * 2, Math.max(0.01, Math.min(0.99, (-p.getZ(i) - f0) / (f1 - f0)))); return g; };
  const PQ = { star: 11, dam: 11, blk: 5, metal: 5, steel: 5, poly: 5, cera: 7 };
  const pack = (P, at) => { const out = []; for (const m in P) { if (!P[m].length) continue; let g = Geo.merge(P[m]); if (m !== 'burn') g = boxUV(g, PQ[m] || 5); if (m === 'own') g = grained(g, 5); if (at) { const l = at.map((q) => { const h = g.clone(); h.translate(q[0], q[1], q[2] || 0); return h; }); g = l.length > 1 ? Geo.merge(l) : l[0]; } g.computeBoundingSphere(); out.push({ g, m }); } return out; };

  // y: the bore's height. f0: where the barrel leaves the gun. hg: from where on it is to be seen. r, re: its radius there and at its end.
  // mu: the gun has something of its own on the end of it. t: by how much a stout one may be stouter. b: the bore. own, mid, long, short: how far forward it ends - the gun's own, most of the
  // others, the long and the short one. mz: how far the muzzle stands before the end of the gun's own. d, D: the radius of what goes on
  // its end, and of a silencer. cut: for what barrels the gun's fore-end is cut back, and where the barrel is seen from then
  const BT = {
    rifle: { mu: 1, y: 0.03, f0: 0.125, hg: 0.525, r: 0.0118, re: 0.0111, t: 0.0045, b: 0.0046, own: 0.5767, mid: 0.6, long: 0.7, short: 0.437, mz: 0.0632, d: 0.0165, D: 0.021, cut: 0.4062 },
    dmr: { mu: 1, y: 0.03, f0: 0.125, hg: 0.59, r: 0.0118, re: 0.0111, t: 0.0045, b: 0.0046, own: 0.6861, mid: 0.7, long: 0.79, short: 0.525, mz: 0.0632, d: 0.0165, D: 0.021, cut: 0.4608 },
    smg: { mu: 1, y: 0.0272, f0: 0.125, hg: 0.296, r: 0.0114, re: 0.0111, t: 0.004, b: 0.005, own: 0.3156, mid: 0.375, long: 0.43, short: 0.284, mz: 0.0552, d: 0.016, D: 0.0205, cut: 0.26 },
    sniper: { mu: 1, y: 0.025, f0: 0.15, hg: 0.17, r: 0.0165, re: 0.0113, t: 0.0035, b: 0.005, own: 0.737, mid: 0.72, long: 0.84, short: 0.53, mz: 0.073, d: 0.0175, D: 0.0225 },
    shotgun: { y: 0.04, f0: 0.1, hg: 0.12, r: 0.0148, re: 0.0148, t: 0.0034, b: 0.0095, own: 0.626, mid: 0.626, long: 0.76, short: 0.462, mz: 0.004, d: 0.0205, D: 0.024, rib: 1, vis: 0.36 },
    sxs: { y: 0.04, f0: 0.21, hg: 0.215, r: 0.0136, re: 0.0128, t: 0.0008, b: 0.0095, own: 0.622, mid: 0.622, long: 0.74, short: 0.45, mz: 0.003, d: 0.0139, D: 0.0175, dx: 0.0142, vis: 0.37 },
    revolver: { y: 0.04, f0: 0.03, hg: 0.036, r: 0.0135, re: 0.0135, t: 0.0026, b: 0.0062, own: 0.232, mid: 0.236, long: 0.31, short: 0.136, mz: 0.008, d: 0.0175, D: 0.0195 },
    pistol: { y: 0.035, f0: 0.09, hg: 0.116, r: 0.0066, re: 0.0066, t: 0.003, b: 0.0042, own: 0.1255, mid: 0.168, long: 0.2, short: 0.1005, mz: 0.0045, d: 0.014, D: 0.0165 },
    lmg: { mu: 1, y: 0.025, f0: 0.44, hg: 0.455, r: 0.0145, re: 0.0132, t: 0.006, b: 0.005, own: 0.745, mid: 0.745, long: 0.86, short: 0.6, mz: 0.075, d: 0.02, D: 0.0245 },
    minigun: { y: 0, f0: 0.175, hg: 0.23, r: 0.0105, re: 0.0105, t: 0.0024, b: 0.0048, own: 0.74, mid: 0.74, long: 0.84, short: 0.6, mz: 0, d: 0.054, D: 0.056, ring: 0.035, seg: 14 },
    crossbow: { y: 0.045, f0: 0.35, hg: 0.35, r: 0.0142, re: 0.0142, t: 0.0026, b: 0.0108, own: 0.5, mid: 0.53, long: 0.62, short: 0.44, mz: 0, d: 0.0195, D: 0.02, none: 1 },
    gl: { y: 0.03, f0: 0.1, hg: 0.11, r: 0.03, re: 0.0315, t: 0.005, b: 0.0255, own: 0.39, mid: 0.41, long: 0.52, short: 0.335, mz: 0, d: 0.038, D: 0.04 },
    carbine: { y: 0.03, f0: 0.13, hg: 0.165, r: 0.0345, re: 0.036, t: 0.005, b: 0.0285, own: 0.47, mid: 0.475, long: 0.57, short: 0.41, mz: 0, d: 0.0425, D: 0.044 },
    rail: { y: 0.02, f0: 0.2, hg: 0.2, r: 0.0135, re: 0.0135, t: 0.0025, b: 0.006, own: 0.77, mid: 0.8, long: 0.9, short: 0.64, mz: 0.01, d: 0.0225, D: 0.026, none: 1 },
    nail: { mu: 1, y: 0.03, f0: 0.14, hg: 0.15, r: 0.0138, re: 0.0125, t: 0.003, b: 0.0042, own: 0.325, mid: 0.36, long: 0.44, short: 0.255, mz: 0.015, d: 0.0175, D: 0.02 },
    harpoon: { y: 0.03, f0: 0.3, hg: 0.3, r: 0.03, re: 0.0315, t: 0.0045, b: 0.02, own: 0.455, mid: 0.48, long: 0.6, short: 0.375, mz: 0.245, d: 0.0385, D: 0.04 },
    tesla: { mu: 1, y: 0.03, f0: 0.25, hg: 0.25, r: 0.0112, re: 0.0112, t: 0.0028, b: 0, own: 0.444, mid: 0.47, long: 0.54, short: 0.395, mz: 0.036, d: 0.0345, D: 0.036 },
    flame: { y: 0.03, own: 0.49, mz: 0.07, d: 0.034, D: 0.034, b: 0.024 },
  };
  BT.burst = BT.rifle; BT.autoshotgun = BT.shotgun;

  // ---- barrels. BB[id](S, P): S the gun's measures with f1, where this one ends, dev: something goes on its end; P: lists of shapes by
  // material, filled. The bore's edge at the end of a bare one is cut back to guard it ----
  const BB = {}, lerp = (a, b, k) => a + (b - a) * k;
  const crown = (S, P, R, deep) => { const f = S.f1, b = S.b; if (S.dev) return [[R, f], [0.0005, f]]; if (!b) return [[R, f - 0.002], [R - 0.002, f], [0.0005, f]]; P.dark.push(turnZ([[b, f - 0.002], [b, f - 0.05], [0.0004, f - 0.05]], 16)); return deep ? [[R, f - 0.0035], [R - 0.0035, f], [lerp(b, R, 0.55), f], [lerp(b, R, 0.42), f - 0.004], [b, f - 0.005]] : [[R, f - 0.0022], [R - 0.0022, f], [b + 0.0018, f], [b, f - 0.0018]]; };
  // a ring screwed over the thread at the end of a barrel nothing is put on
  const cap = (S, P, R, m) => { if (S.dev) return; const f = S.f1; if (S.ring) { P[m || 'steel'].push(turnZ([[R, f - 0.022], [R + 0.0014, f - 0.0215], [R + 0.0014, f - 0.003], [R - 0.0002, f - 0.0008]], S.seg)); return; } P[m || 'steel'].push(knurl(R + 0.0016, f - 0.02, f - 0.0045), turnZ([[R, f - 0.0225], [R + 0.0012, f - 0.022], [R + 0.0012, f - 0.02]], S.seg), turnZ([[R + 0.0012, f - 0.0046], [R + 0.0012, f - 0.002], [R - 0.0002, f - 0.0005]], S.seg)); };
  // a split collar drawn tight about the barrel by a screw through its lug
  const collar = (P, R, f, len, m) => { const w = Math.max(0.006, R * 0.6); P[m || 'blk'].push(pipeZ(R - 0.001, R + 0.0034, f, f + len, 0.0008, 22), rb(w, 0.008, len - 0.001, 0.0012, 0, -R - 0.0052, f + len / 2)); P.dark.push(rb(0.0011, 0.0084, len - 0.0004, 0.0002, 0, -R - 0.0056, f + len / 2)); P.steel.push(scrX(0, -R - 0.006, f + len / 2, 0.002, w + 0.002)); };
  BB.b_long = (S, P) => {
    const h = S.vis || S.hg, L = S.f1 - h, a = lerp(S.r, S.re, 0.35), n = h + L * 0.3;
    P.metal.push(turnZ([[S.r, S.f0], [S.r, h + L * 0.1], [a + 0.0002, h + L * 0.1 + 0.006], [a, n], [a * 0.82, n + 0.0025], [a * 0.82, n + 0.024], [a, n + 0.0265], [S.re, S.f1 - 0.026]].concat(crown(S, P, S.re)), S.seg));
    if (!S.ring) collar(P, a - (a - S.re) * 0.4, h + L * 0.64, 0.013); cap(S, P, S.re);
  };
  BB.b_short = (S, P) => {
    const R = S.r + S.t * 0.2, h = S.vis || S.hg; P.blk.push(turnZ([[S.r, S.f0], [S.r, h + 0.003], [R, h + 0.0045], [R, S.f1 - 0.012], [R - 0.0008, S.f1 - 0.0112], [R - 0.0008, S.f1 - 0.0085], [R, S.f1 - 0.0077]].concat(crown(S, P, R)), S.seg));
    if (!S.dev && !S.ring) P.steel.push(sec(gear(R - 0.0002, R + 0.0022, 8, 0.66), S.f1 - 0.0165, S.f1 - 0.0005, 0.0007, [circle(0, 0, Math.max(S.b + 0.0014, R - 0.0036), 18)]));
  };
  BB.b_heavy = (S, P) => {
    const R = S.r + S.t, h = S.vis || S.hg, L = S.f1 - h, e = S.re + S.t * 0.5;
    P.blk.push(turnZ([[R, S.f0], [R, h + L * 0.72], [R - 0.0009, h + L * 0.72 + 0.0014], [R - 0.0009, h + L * 0.72 + 0.0044], [R, h + L * 0.72 + 0.0058]].concat(S.dev ? [[R, S.f1 - 0.022], [e, S.f1 - 0.017]] : []).concat(crown(S, P, S.dev ? e : R, 1)), S.seg));
    if (S.ring) return;
    // (a weight clamped on it, its two halves screwed together)
    const f = h + L * 0.36, l = Math.min(0.036, L * 0.3), W = R + 0.0046; P.blk.push(sec(rrect(0, 0, W * 2, W * 2, W * 0.62, 5), f, f + l, 0.0014)); P.dark.push(rb(W * 2 + 0.0004, 0.0009, l - 0.003, 0.0001, 0, 0, f + l / 2));
    for (const s of [-1, 1]) for (const k of [0.24, 0.76]) P.steel.push(scrY(s * (R + 0.0019), W * 0.72, f + l * k, 0.0019, 0.006));
  };
  BB.b_fluted = (S, P) => {
    const R = S.r + S.t * 0.45, h = S.vis || S.hg, fa = h + 0.014, fb = S.f1 - (S.dev ? 0.02 : 0.034), d = Math.min(R * 0.3, (R - S.b) * 0.5), e = S.re + (S.dev ? 0 : S.t * 0.2);
    P.steel.push(turnZ([[R, S.f0], [R, fa]], S.seg), fluteG(R, fa, fb, S.ring ? 4 : 6, 0.62, d, 0, 1, !!S.ring), turnZ([[R, fb], [R, fb + 0.004], [e, fb + 0.009]].concat(crown(S, P, e)), S.seg)); cap(S, P, e, 'blk');
  };
  BB.b_match = (S, P) => {
    const R = S.r + S.t * 0.85, h = S.vis || S.hg, e = S.re + S.t * 0.1, a = h + (S.f1 - h) * 0.16, z = S.f1 - 0.034, p = [[R, S.f0], [R, a - 0.012], [R - 0.0007, a - 0.0113], [R - 0.0007, a - 0.0097], [R, a - 0.009], [R, a - 0.0055], [R - 0.0007, a - 0.0048], [R - 0.0007, a - 0.0032], [R, a - 0.0025]];
    for (let i = 0; i <= 9; i++) p.push([e + (R - e) * Math.pow(1 - i / 9, 1.7), a + (z - a) * i / 9]);
    const c = e + S.t * 0.42; if (!S.dev) p.push([c, z + 0.005], [c, S.f1 - 0.012]);
    P.steel.push(turnZ(p.concat(crown(S, P, S.dev ? e : c, 1)), S.seg)); if (!S.dev && !S.ring) P.steel.push(knurl(c + 0.0008, z + 0.008, S.f1 - 0.0125));
  };
  BB.b_rifled = (S, P) => {
    const R = S.r + S.t * 0.5, h = S.vis || S.hg, fa = h + 0.01, fb = S.f1 - (S.dev ? 0.018 : 0.034), d = Math.min(R * 0.24, (R - S.b) * 0.42), e = S.re + (S.dev ? 0 : S.t * 0.2);
    P.blk.push(turnZ([[R, S.f0], [R, fa]], S.seg), fluteG(R, fa, fb, S.ring ? 3 : 5, 0.56, d, TAU / (S.ring ? 0.26 : Math.max(0.16, R * 13.5)), Math.max(4, Math.round((fb - fa) / (S.ring ? 0.034 : 0.019))), !!S.ring), turnZ([[R, fb], [R, fb + 0.003], [e, fb + 0.0085]].concat(crown(S, P, e)), S.seg)); cap(S, P, e);
  };
  BB.b_master = (S, P) => {
    // (eight flats as it was hammered, turned round from where they end to the muzzle)
    const h = S.vis || S.hg, L = S.f1 - h, A = S.r + S.t * 0.42, m = h + L * 0.6, e = S.re + S.t * 0.25, R = (a) => A / Math.cos(((((a + Math.PI / 8) % (HX / 2)) + HX / 2) % (HX / 2)) - Math.PI / 8), as = []; for (let i = 0; i < 8; i++) as.push((i + 0.5) * HX / 2, (i + 1) * HX / 2);
    const cone = (f) => (f < m ? 1 : f > m + 0.012 ? e + 0.0006 : lerp(A * 1.085, e + 0.0006, (f - m) / 0.012));
    P.dam.push(skin((a, f) => Math.min(R(a), cone(f)), [S.f0, h + 0.02, m, m + 0.003, m + 0.006, m + 0.009, m + 0.012], as), turnZ([[e + 0.0006, m + 0.012], [e + 0.0006, m + 0.016], [e, m + 0.0165], [e, S.f1 - 0.02]].concat(crown(S, P, e)), S.seg));
    P.brass.push(turnZ([[e, m + 0.0195], [e + 0.0006, m + 0.0198], [e + 0.0006, m + 0.0212], [e, m + 0.0215]], S.seg)); if (!S.dev) P.brass.push(turnZ([[e, S.f1 - 0.0125], [e + 0.0006, S.f1 - 0.0122], [e + 0.0006, S.f1 - 0.0108], [e, S.f1 - 0.0105]], S.seg));
  };
  BB.b_ceramic = (S, P) => {
    // (staves of ceramic set close about a steel tube, held by a ferrule at each end)
    const h = (S.vis || S.hg) + 0.004, R = S.r + S.t * 1.05, R0 = S.r + S.t * 0.15, z = S.f1 - 0.03, a = h + 0.013, n = S.ring ? 4 : 6, k = Math.max(1, Math.round((z - a) / (S.ring ? 0.25 : 0.058))), l = (z - a) / k;
    P.metal.push(turnZ([[S.r, S.f0], [S.r, h], [R0, h + 0.001], [R0, z], [S.re, z + 0.012]].concat(crown(S, P, S.re)), S.seg));
    P.blk.push(turnZ([[R0, h], [R - 0.0006, h], [R + 0.0006, h + 0.0012], [R + 0.0006, a - 0.001], [R - 0.0004, a], [R0, a]], S.seg), turnZ([[R0, z], [R - 0.0004, z], [R + 0.0006, z + 0.001], [R + 0.0006, z + 0.0095], [S.re + 0.001, z + 0.013]], S.seg));
    for (let i = 0; i < k; i++) for (let j = 0; j < n; j++) { const g = 0.0007 / R, a0 = (j + (i % 2) * 0.5) * TAU / n + HX; P.cera.push(sec(arcRing(R0 - 0.0004, R, a0 + g, a0 + TAU / n - g, S.ring ? 3 : 5), a + l * i + 0.0005, a + l * (i + 1) - 0.0005, 0.0006)); }
    if (!S.ring) for (let i = 0; i < 3; i++) { const q = i * TAU / 3 + HX; P.steel.push(Geo.xf(new THREE.CylinderGeometry(0.0018, 0.0018, 0.002, 8), [Math.cos(q) * (R + 0.0004), Math.sin(q) * (R + 0.0004), -(z + 0.0052)], [0, 0, q - HX])); }
  };
  // a gun that is cooled by water: a fat jacket pressed with flutes about the barrel between two glands of brass, a filler with its cap at the
  // top, a cock to drain it beneath, a hose along the left that brings the steam back
  BB.b_water = (S, P) => {
    const R = S.r + 0.0086, a = S.hg + 0.012, z = S.f1 - 0.052, e = S.re, up = (g, t, x, y, f) => Geo.xf(Geo.xf(g, null, [HX, 0, 0]), [x, y, -f], [0, 0, t - HX]);
    P.metal.push(turnZ([[S.r, S.f0], [S.r, a]], S.seg), fluteG(R, a + 0.008, z - 0.008, 16, 0.64, 0.0024, 0, 1), turnZ([[e + 0.0008, z], [e + 0.0008, z + 0.021], [e, z + 0.0222]].concat(crown(S, P, e)), S.seg));
    for (const [f, s] of [[a, 1], [z, -1]]) { const q = [[S.r - 0.001, -0.0055], [R - 0.0022, -0.0055], [R + 0.0012, -0.0036], [R + 0.0018, -0.0026], [R + 0.0018, 0.0056], [R + 0.0006, 0.0068], [R - 0.0004, 0.0088]]; P.brass.push(turnZ(s > 0 ? q.map((p) => [p[0], f + p[1]]) : q.map((p) => [p[0], f - p[1]]).reverse(), 32)); }
    P.steel.push(sec(gear(e + 0.0032, e + 0.0066, 10, 0.62), z + 0.0055, z + 0.0142, 0.0007)); for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6 * TAU; P.steel.push(up(turnZ([[0.0019, 0], [0.0019, 0.0011], [0.0008, 0.0011], [0.0008, 0.0004], [0.0003, 0.0004]], 8), t, Math.cos(t) * (R + 0.0017), Math.sin(t) * (R + 0.0017), a + 0.0015)); }
    { const t = 0.96, f = a + 0.036, X0 = Math.cos(t) * (R - 0.0015), Y0 = Math.sin(t) * (R - 0.0015); P.brass.push(up(turnZ([[0.0082, -0.001], [0.0082, 0.0022], [0.0066, 0.0034], [0.0066, 0.0052]], 20), t, X0, Y0, f), up(sec(gear(0.0074, 0.0084, 14, 0.6), 0.0048, 0.0098, 0.0007), t, X0, Y0, f), up(rb(0.013, 0.003, 0.0034, 0.001, 0, 0, 0.0112), t, X0, Y0, f)); }
    { const f = z - 0.026; P.brass.push(Geo.xf(turnZ([[0.0056, -0.002], [0.0056, 0.003], [0.004, 0.0038], [0.004, 0.0115], [0.0026, 0.0125], [0.0003, 0.0125]], 14), [0, -R + 0.001, -f], [-HX, 0, 0])); P.steel.push(rb(0.0032, 0.0028, 0.0165, 0.0009, 0.0052, -R - 0.0066, f - 0.0045)); }
    const X1 = -(R + 0.0072), hy = -0.0035; P.rub.push(tubeR([[-(R - 0.001), hy, -(z - 0.022)], [-(R + 0.0045), hy, -(z - 0.0225)], [X1, hy - 0.0004, -(z - 0.029)], [X1, hy - 0.0016, -(z - 0.045)], [X1 - 0.0006, hy - 0.004, -(a + z) / 2], [X1, hy - 0.0016, -(a + 0.043)], [X1, hy - 0.0004, -(a + 0.027)], [-(R + 0.0045), hy, -(a + 0.0205)], [-(R - 0.001), hy, -(a + 0.02)]], 0.0039, 9, 34));
    for (const f of [z - 0.022, a + 0.02]) P.brass.push(up(turnZ([[0.0062, -0.0012], [0.0062, 0.0014], [0.0051, 0.0022], [0.0051, 0.0036]], 14), Math.PI, -(R - 0.0008), hy, f)); { const f = (a + z) / 2; P.steel.push(pipeZ(R - 0.0022, R + 0.0009, f - 0.0036, f + 0.0036, 0.0006, 30), rb(0.0128, 0.0016, 0.0068, 0.0005, -(R + 0.0055), hy + 0.0008, f), rb(0.0128, 0.0016, 0.0068, 0.0005, -(R + 0.0055), hy - 0.009, f)); }
  };
  // (six barrels: one jacket about them all, that turns with them; Q: what each of the six has)
  const RING = {
    b_water: (S, P, Q) => {
      const R = 0.0525, a = S.hg + 0.014, z = S.f1 - 0.088, hs = []; for (let i = 0; i < 6; i++) hs.push(circle(Math.cos(i * TAU / 6) * S.ring, Math.sin(i * TAU / 6) * S.ring, S.r + 0.0003, 14));
      Q.metal.push(turnZ([[S.r, S.f0], [S.r, a]], S.seg), turnZ([[S.re, z]].concat(crown(S, Q, S.re)), S.seg)); cap(S, Q, S.re, 'blk'); for (const f of [z + 0.0066]) Q.steel.push(turnZ([[S.r - 0.0004, f - 0.002], [S.r + 0.0022, f - 0.002], [S.r + 0.0022, f + 0.0028], [S.r + 0.0014, f + 0.0036], [S.r - 0.0004, f + 0.0036]], S.seg));
      for (const f of [a, z]) { P.brass.push(sec(circle(0, 0, R + 0.0018, 44), f - 0.0062, f + 0.0062, 0.0016, hs)); for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6 * TAU; P.steel.push(scrZ(Math.cos(t) * S.ring * 1.12, Math.sin(t) * S.ring * 1.12, f + (f === z ? 0.0064 : -0.0064), 0.0031, 0.0026)); } }
      P.metal.push(fluteG(R, a + 0.006, z - 0.006, 18, 0.62, 0.0034, 0, 1)); const m = (a + z) / 2; for (const [f, w] of [[m, 0.0105], [a + 0.03, 0.0032], [z - 0.03, 0.0032]]) P[f === m ? 'brass' : 'steel'].push(pipeZ(R - 0.0036, R + 0.0014, f - w, f + w, 0.0012, 44));
      for (let i = 0; i < 3; i++) { const t = i * TAU / 3 + HX, c = Math.cos(t) * (R + 0.0012), s = Math.sin(t) * (R + 0.0012), g = Geo.xf(turnZ([[0.0072, 0], [0.0072, 0.002], [0.0058, 0.0028], [0.0058, 0.0046], [0.0048, 0.0054], [0.0003, 0.0054]], 6), null, [HX, 0, 0]); P.brass.push(Geo.xf(g, [c, s, -m], [0, 0, t - HX])); }
    },
  };
  BB.b_blast = (S, P) => {
    // (a tube of double wall with hoops shrunk on it, a flange bolted to its mouth, blued by the blast)
    const R = S.r + S.t * 0.9, H = R + 0.0036, h = S.hg, z = S.f1; P.blk.push(turnZ([[R, S.f0], [R, z - 0.032], [R - 0.0015, z - 0.03]], 30));
    const q = [h + 0.008]; for (let i = 1; i < 4; i++) q.push(h + 0.008 + (z - 0.064 - h) * i / 3.4); for (const f of q.slice(0, 3)) { P.metal.push(turnZ([[R - 0.0005, f], [H - 0.0012, f], [H, f + 0.0014], [H, f + 0.0166], [H - 0.0012, f + 0.018], [R - 0.0005, f + 0.018]], 30)); P.metal.push(rb(0.011, 0.008, 0.018, 0.0015, 0, -H - 0.0018, f + 0.009)); P.steel.push(scrX(0, -H - 0.003, f + 0.009, 0.0026, 0.0135)); }
    P.burn.push(heat(turnZ([[R - 0.0015, z - 0.031], [R + 0.0002, z - 0.03], [R + 0.0002, z - 0.012], [R + 0.004, z - 0.0085], [R + 0.004, z - 0.0015], [R + 0.0028, z], [S.b + 0.002, z], [S.b, z - 0.003], [S.b, z - 0.02]], 30), z, z - 0.04));
    P.dark.push(turnZ([[S.b, z - 0.019], [S.b, z - 0.08], [0.0004, z - 0.08]], 20)); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; P.steel.push(scrZ(Math.cos(a) * (R + 0.0012), Math.sin(a) * (R + 0.0012), z - 0.0095, 0.0021, 0.004)); }
  };
  BB.b_star = (S, P) => {
    // (a bar of meteor iron: six hollow flats that turn slowly on their way to the muzzle, a collar let in at each end)
    const h = (S.vis || S.hg) + 0.003, A = S.r + S.t * 0.34, a = h + 0.012, z = S.f1 - (S.dev ? 0.014 : 0.016), n = S.dx ? 8 : 6, per = TAU / n, tw = (S.dx ? 0 : 0.9) / Math.max(0.1, z - a), as = []; for (let i = 0; i < n; i++) for (const p of [0.02, 0.2, 0.5, 0.8, 0.98]) as.push((i + p) * per);
    const fs = [a]; for (let i = 1; i <= 8; i++) fs.push(a + (z - a) * i / 8); const C = Math.cos(per / 2), top = A / C - 0.0005, taper = (f) => 1 - 0.05 * (f - a) / (z - a);
    P.star.push(skin((q, f) => { let p = (q - tw * f) / per; p = (p - Math.floor(p) - 0.5) * per; const u = 1 - Math.pow(p / (per / 2), 2); return Math.min(top, A / Math.cos(p) - u * A * 0.055) * taper(f); }, fs, as, tw));
    const co = (f0, f1, R) => P.blk.push(turnZ([[S.r * 0.8, f0], [R - 0.001, f0], [R, f0 + 0.001], [R, f0 + 0.0036], [R - 0.0009, f0 + 0.0042], [R - 0.0009, f1 - 0.0042], [R, f1 - 0.0036], [R, f1 - 0.001], [R - 0.001, f1]].concat(f1 > z ? crown(S, P, R - 0.001) : [[S.r * 0.8, f1]]), S.seg));
    P.metal.push(turnZ([[S.r, S.f0], [S.r, h + 0.002]], S.seg)); co(h, a + 0.001, top + 0.0012); co(z - 0.001, S.f1, top * 0.95 + 0.0012);
    for (const [f, R] of [[(h + a) / 2, top + 0.0012], [(z + S.f1) / 2, top * 0.95 + 0.0012]]) P.brass.push(turnZ([[R - 0.001, f - 0.0008], [R - 0.0004, f - 0.0006], [R - 0.0004, f + 0.0006], [R - 0.001, f + 0.0008]], S.seg));
  };
  // what stands on a barrel and hangs from it, by gun: the rib of a shotgun on its posts and the clamp to the tube below, the two ribs
  // of a side by side, the top strap and the rod's housing of a revolver, the shoe a crossbow's guide stands on
  const WITH = {
    shotgun: (id, S, P) => {
      const m = id === 'b_fluted' || id === 'b_match' ? 'steel' : id === 'b_long' ? 'metal' : 'blk', e = S.f1 - 0.016, top = id === 'b_heavy' || id === 'b_ceramic' ? 0 : 1, n = Math.round((e - 0.12) / 0.062);
      if (top) { P[m].push(rb(0.007, 0.003, e - 0.11, 0.0008, 0, 0.0182, (e + 0.11) / 2)); for (let i = 0; i <= n; i++) P[m].push(rb(0.004, 0.006, 0.007, 0.0008, 0, 0.0152, 0.14 + (e - 0.155) * i / n)); }
      const f = Math.min(0.5, S.f1 - 0.056), R = S.r + (top ? 0.002 : S.t + 0.0022); P.blk.push(pipeZ(R - 0.003, R, f - 0.007, f + 0.007, 0.001, 22), Geo.xf(pipeZ(0.0115, 0.0142, f - 0.007, f + 0.007, 0.001, 20), [0, -0.034, 0]), rb(0.009, 0.014, 0.0135, 0.0015, 0, -0.0185, f)); P.steel.push(scrX(0, -0.0185, f, 0.0024, 0.0115));
    },
    sxs: (id, S, P) => {
      const m = id === 'b_fluted' || id === 'b_match' ? 'steel' : id === 'b_long' || id === 'b_master' ? 'metal' : 'blk', e = S.f1 - 0.006;
      P[m].push(rb(0.0085, 0.0045, e - 0.063, 0.001, 0, 0.0142, (e + 0.063) / 2), rb(0.0095, 0.006, Math.max(0.05, e - 0.39), 0.0015, 0, -0.0105, Math.max(0.41, (e + 0.39) / 2)));
      for (let f = 0.09; f < e - 0.05; f += 0.02) P[m].push(rb(0.0075, 0.0008, 0.0022, 0.0002, 0, 0.0166, f));
    },
    revolver: (id, S, P) => {
      const m = { b_fluted: 'steel', b_match: 'steel', b_long: 'metal', b_master: 'dam', b_star: 'blk' }[id] || 'blk', e = S.f1 - 0.004, L = e - 0.034, hv = id === 'b_heavy' || id === 'b_short';
      P[m].push(rb(0.011, 0.014, L, 0.002, 0, 0.017, 0.034 + L / 2));
      if (id === 'b_match' || id === 'b_long' || id === 'b_fluted') for (let f = 0.06; f < e - 0.05; f += 0.034) P.dark.push(rb(0.0114, 0.0036, 0.017, 0.0016, 0, 0.0158, f + 0.012));
      P[m].push(side([[0.032, -0.012], [0.032, -0.028], [0.036, -0.0295], [(hv ? e : 0.034 + L * 0.62) - 0.006, -0.0295], [hv ? e : 0.034 + L * 0.62, -0.024], [(hv ? e : 0.034 + L * 0.62) + (hv ? 0 : 0.008), -0.012]], 0.019, 0.004, null, 0, 2));
    },
    crossbow: (id, S, P) => { P.blk.push(side([[0.352, -0.034], [0.352, -0.012], [0.36, -0.006], [Math.min(0.43, S.f1 - 0.012), -0.006], [Math.min(0.43, S.f1 - 0.012), -0.014], [0.398, -0.034]], 0.013, 0.0025)); P.steel.push(scrX(0, -0.019, 0.372, 0.0032, 0.015)); },
  };
  // (a rail gun: its rails and the spars and frames about them are as long as what lies between them)
  WITH.rail = (id, S, P) => { const e = S.f1 - 0.005; for (const s of [-1, 1]) { P.metal.push(rb(0.03, 0.006, e - 0.215, 0.002, 0, s * 0.032, (e + 0.215) / 2)); P.glow.push(rb(0.014, 0.024, e - 0.245, 0.003, s * 0.025, 0, (e + 0.235) / 2)); } for (let f = 0.61; f < e - 0.05; f += 0.08) P.metal.push(sec(rrect(0, 0, 0.082, 0.07, 0.016, 3), f - 0.006, f + 0.006, 0.002, [rrect(0, 0, 0.066, 0.054, 0.012, 3)])); };
  WITH.autoshotgun = WITH.shotgun;
  // (the stout barrels of a side by side are one body bored twice)
  const TWIN = {
    b_heavy: (S, P) => { const R = 0.0172, e = S.f1; P.blk.push(sec(stad(R, S.dx), S.f0, e, 0.0022, S.dev ? null : [circle(-S.dx, 0, S.b + 0.0012, 18), circle(S.dx, 0, S.b + 0.0012, 18)])); for (const f of [0.41, e - 0.05]) for (const x of [-S.dx, S.dx]) P.steel.push(scrY(x, -R + 0.0004, f, 0.003, 0.002)); },
    b_ceramic: (S, P) => {
      const h = S.vis + 0.004, R = 0.0168, z = S.f1 - 0.03, a = h + 0.013, k = Math.max(1, Math.round((z - a) / 0.058)), l = (z - a) / k; P.metal.push(sec(stad(0.0136, S.dx), S.f0, S.f1, 0.001, S.dev ? null : [circle(-S.dx, 0, S.b + 0.0012, 18), circle(S.dx, 0, S.b + 0.0012, 18)]));
      P.blk.push(sec(stad(R + 0.0006, S.dx), h, a, 0.0012), sec(stad(R + 0.0006, S.dx), z, z + 0.012, 0.0012));
      const arc = (a0, a1, dx) => arcRing(0.0134, R, a0, a1, 5).map((p) => [p[0] + dx, p[1]]), g = 0.04, x = S.dx;
      for (let i = 0; i < k; i++) { const f0 = a + l * i + 0.0005, f1 = a + l * (i + 1) - 0.0005; for (const s of [-1, 1]) { P.cera.push(sec(s > 0 ? arc(-HX + g, -g / 2, x) : arc(HX * 2 + g / 2, HX * 3 - g, -x), f0, f1, 0.0006), sec(s > 0 ? arc(g / 2, HX - g, x) : arc(HX + g, HX * 2 - g / 2, -x), f0, f1, 0.0006)); for (const u of [-1, 1]) P.cera.push(sec(u > 0 ? [[-x + 0.0005, 0.0134], [x - 0.0005, 0.0134], [x - 0.0005, R], [-x + 0.0005, R]] : [[-x + 0.0005, -R], [x - 0.0005, -R], [x - 0.0005, -0.0134], [-x + 0.0005, -0.0134]], f0, f1, 0.0006)); } }
    },
  };

  // ---- what goes on the end of a barrel. MZ[id](r, o, P): r its radius, from the barrel's end (f 0) forward; o: b the bore's radius, L its length where it is given, holes: the mouths in its
  // face [x, y, r] (one in the middle, unless said), all: it turns with the barrels, so it is the same from every side. Returns how long it is ----
  const MZ = {}, holesOf = (o, r) => (o.holes || [[0, 0, r]]).map((h) => circle(h[0], h[1], h[2], 18));
  const noP = () => ({ metal: [], steel: [], blk: [], dark: [], burn: [], brass: [], dam: [], star: [], cera: [], poly: [], rub: [], own: [], glow: [] });
  // (the seat: a nut with flats for a spanner behind a ring to shoulder on)
  const nut = (P, r, f, m) => { P[m || 'steel'].push(sec(circle(0, 0, r, 8).map((p) => { const a = Math.atan2(p[1], p[0]) + Math.PI / 8; return [Math.cos(a) * r, Math.sin(a) * r]; }), f, f + 0.009, 0.0012), turnZ([[r * 0.7, f - 0.003], [r * 0.9, f - 0.003], [r * 0.93, f - 0.002], [r * 0.93, f + 0.001]], 20)); };
  const face = (P, r, f, o, b, m, more) => { P[m || 'steel'].push(sec(circle(0, 0, r, 30), f - 0.006, f, 0.0012, holesOf(o, b).concat(more || []))); if (!o.open) P.dark.push(turnZ([[r * 0.96, f - 0.0052], [0.0004, f - 0.0052]], 20)); };
  const ringOf = (n, R, r, a0) => { const h = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + i / n * TAU; h.push(circle(Math.cos(a) * R, Math.sin(a) * R, r, 8)); } return h; };
  // a silencer: a can of black tube, its mount with the teeth of its catch behind, a groove, a cap in its nose with the holes for its key
  MZ.supp = (r, o, P) => {
    const L = o.L || 0.17, k = r / 0.021; nut(P, r * 0.72, 0, 'steel'); P.blk.push(sec(gear(r * 0.8, r * 0.885, 16), 0.0085, 0.0175, 0.0005));
    P.blk.push(turnZ([[r * 0.6, 0.016], [r * 0.9, 0.016], [r, 0.0195], [r, 0.05], [r * 0.955, 0.0512], [r * 0.955, 0.0542], [r, 0.0554], [r, L - 0.028], [r * 0.955, L - 0.0268], [r * 0.955, L - 0.0238], [r, L - 0.0226], [r, L - 0.0045], [r - 0.003 * k, L], [r * 0.8, L], [r * 0.79, L - 0.004]], 34));
    face(P, r * 0.8, L - 0.0018, o, Math.max(o.b * 1.35, r * 0.28), 'steel', o.holes ? null : ringOf(6, r * 0.57, r * 0.075)); return L;
  };
  // the large one: a fat first chamber blued by the heat, then a tube with long shallow flutes, a crenellated nose
  MZ.supp2 = (r, o, P) => {
    const L = o.L || 0.196, q = r * 0.94, a = 0.092, z = L - 0.03; nut(P, r * 0.68, 0, 'steel');
    P.burn.push(heat(turnZ([[r * 0.66, 0.0085], [r * 0.74, 0.0085], [r * 0.985, 0.03], [r, 0.034], [r, 0.066]], 34), 0.0085, 0.075)); P.blk.push(turnZ([[r, 0.0655], [r + 0.0006, 0.066], [r + 0.0006, 0.0735], [r, 0.0745], [q * 0.93, 0.0775], [q * 0.93, 0.0815], [q, 0.0835], [q, a]], 34), fluteG(q, a, z, 10, 0.6, r * 0.075), turnZ([[q, z], [q, L - 0.0135], [q - 0.002, L - 0.012], [r * 0.7, L - 0.012]], 34));
    P.steel.push(sec(gear(r * 0.7, r * 0.83, 8, 0.62), L - 0.0125, L - 0.0015, 0.0009, [circle(0, 0, r * 0.62, 20)])); face(P, r * 0.72, L, o, Math.max(o.b * 1.35, r * 0.26), 'steel'); return L;
  };
  // the assassin's: slim and long, a ribbed grip about its middle between two collars of forged steel, its nose drawn in to the bore
  MZ.hush = (r, o, P) => {
    const L = o.L || 0.224, g0 = 0.036, g1 = L - 0.082; nut(P, r * 0.74, 0, 'blk');
    P.dam.push(turnZ([[r * 0.6, 0.0085], [r * 0.84, 0.0085], [r, 0.0125], [r, g0 - 0.004], [r * 0.93, g0]], 32), turnZ([[r * 0.93, g1], [r, g1 + 0.004], [r, L - 0.05]].concat(o.holes ? [[r, L - 0.02], [r * 0.9, L - 0.002], [r * 0.86, L - 0.002]] : [[r * 0.965, L - 0.034], [r * 0.87, L - 0.016], [r * 0.7, L - 0.0025], [r * 0.64, L], [r * 0.5, L], [r * 0.42, L - 0.004], [r * 0.42, L - 0.02]]), 32));
    P.poly.push(sec(gear(r * 0.925, r * 0.985, 26, 0.7), g0 - 0.0005, g1 + 0.0005, 0.0006)); for (const f of [g0 - 0.0075, g1 + 0.0058]) P.brass.push(turnZ([[r * 0.98, f], [r * 1.012, f + 0.0003], [r * 1.012, f + 0.0015], [r * 0.98, f + 0.0018]], 32));
    if (o.holes) face(P, r * 0.87, L, o); else P.dark.push(turnZ([[r * 0.43, L - 0.0195], [0.0004, L - 0.0195]], 16)); return L;
  };
  // a compensator: a short tube with three wide mouths across its top and a row of small ones down each side, whole beneath
  MZ.comp = (r, o, P) => {
    const w = 0.0088 * Math.max(1, r / 0.022), g = 0.0052 * Math.max(1, r / 0.026), a = 0.016, n = 3, L = a + n * w + (n - 1) * g + 0.011, c = Math.max(o.b, r * 0.62); nut(P, r * 0.86, 0);
    P.blk.push(pipeZ(c, r, 0.0085, a, 0.0012, 30), turnZ([[r * 0.97, L - 0.0112], [r, L - 0.0105], [r, L - 0.004], [r - 0.003, L], [Math.max(o.b + 0.001, r * 0.42), L], [Math.max(o.b, r * 0.34), L - 0.004]], 30));
    for (let i = 0; i < n; i++) {
      const f = a + i * (w + g), rows = o.all ? 3 : 1;
      for (let j = 0; j < rows; j++) { const t = HX + j * TAU / rows; if (o.all) { P.blk.push(sec(arcRing(c, r, t + 0.62, t + TAU / 3 - 0.62, 6), f - 0.0003, f + w + 0.0003, 0)); continue; } P.blk.push(sec(arcRing(c, r, t + 0.7, t + 1.13, 4), f - 0.0003, f + w + 0.0003, 0), sec(arcRing(c, r, t - 1.13, t - 0.7, 4), f - 0.0003, f + w + 0.0003, 0), sec(arcRing(c, r, t + 1.42, t + TAU - 1.42, 20), f - 0.0003, f + w + 0.0003, 0)); }
      if (i < n - 1) P.blk.push(pipeZ(c, r, f + w, f + w + g, 0.0008, 30));
    }
    P.blk.push(pipeZ(c, r, L - 0.0112, L - 0.006, 0, 30)); if (o.holes) face(P, r * 0.86, L + 0.0008, o); if (!o.open) P.dark.push(turnZ([[c + 0.0002, a - 0.001], [c + 0.0002, L - 0.006], [0.0004, L - 0.006]].reverse(), 20), turnZ([[c * 0.62, 0.008], [c * 0.62, L - 0.005]], 14)); return L;
  };
  // a muzzle brake: a block wider than high, open through from side to side between plates that stand across the blast, a strap over them and under
  MZ.brake = (r, o, P) => {
    const w = r * 1.32, h = r * 0.94, k = Math.max(1, r / 0.024), b = Math.max(o.b + 0.0012, r * 0.34), L = 0.02 + 3 * 0.019 * k, out = (s) => rrect(0, 0, w * 2 * s, h * 2 * s, h * 0.42, 3), hole = holesOf(o, b);
    if (o.all) { P.steel.push(pipeZ(r * 0.6, r, 0, 0.016, 0.0014, 32)); for (let i = 0; i < 3; i++) P.steel.push(sec(circle(0, 0, r, 32), 0.016 + (i * 0.019 + 0.012) * k, 0.016 + (i * 0.019 + 0.019) * k, 0.0012, hole)); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU; P.steel.push(rb(0.007, 0.01, 0.055 * k, 0.0015, Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88, 0.014 + 0.028 * k, [0, 0, a])); } P.dark.push(turnZ([[r * 0.62, 0.016], [0.0004, 0.016]], 20)); return 0.016 + 0.057 * k; }
    P.steel.push(turnZ([[r * 0.7, -0.004], [r * 0.86, -0.0035], [r * 0.9, 0.001]], 24), side([[-0.001, h * 0.7], [0.005, h], [0.02, h], [0.02, -h], [0.005, -h], [-0.001, -h * 0.7]], w * 1.96, 0.004, null, 0, 2)); if (o.b) P.dark.push(turnZ([[b * 0.9, 0.0195], [b * 0.9, 0.0202], [0.0004, 0.0202]], 16));
    for (let i = 0; i < 3; i++) { const f = 0.02 + (i * 0.019 + 0.0125) * k; P.steel.push(Geo.xf(sec(out(i === 2 ? 1 : 0.985), -0.0032 * k, 0.0032 * k, 0.0011, hole), [0, 0, -f - 0.0032 * k])); }
    for (const s of [-1, 1]) P.steel.push(rb(w * 1.24, h * 0.3, L - 0.02, 0.0016, 0, s * h * 0.84, 0.019 + (L - 0.02) / 2)); for (const s of [-1, 1]) P.dark.push(scrX(s * w * 0.97, -h * 0.34, 0.012, 0.0021, 0.0022));
    for (let i = 0; i < 3; i++) for (const x of [-0.42, 0.42]) P.dark.push(scrY(x * w, h * 0.985, 0.02 + (i * 0.019 + 0.0056) * k, 0.0021 * k, 0.0012)); return L;
  };
  // a flash hider: four long prongs, open to the front, drawn to a chisel's edge
  MZ.flash = (r, o, P) => {
    const L = 0.068 * Math.max(1, r / 0.026), c = Math.max(o.b, r * 0.6), n = o.all ? 6 : 4; nut(P, r * 0.84, 0); P.blk.push(pipeZ(c * 0.9, r * 0.94, 0.0085, 0.0225, 0.0014, 30)); if (!o.open) P.dark.push(turnZ([[c, 0.0215], [c, 0.023], [0.0004, 0.023]], 18));
    for (let i = 0; i < n; i++) {
      const t = i / n * TAU + (o.all ? 0 : Math.PI / 4), u = Math.PI / n - (o.all ? 0.16 : 0.27), g = sec(arcRing(c * 0.94, r * 0.94, -u, u, 5), 0.021, L, 0.0009), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) { const f = -p.getZ(j), k = (f - 0.021) / (L - 0.021), x = p.getX(j), y = p.getY(j); if (k > 0.5) { const e = (k - 0.5) * 2; p.setZ(j, p.getZ(j) + e * 0.012 * Math.min(1, Math.abs(y) / (Math.sin(u) * r))); } p.setXY(j, x + k * r * 0.05, y * (1 - k * 0.12)); }
      const h = g.index ? g.toNonIndexed() : g; h.computeVertexNormals(); P.blk.push(Geo.xf(h, null, [0, 0, t]));
    }
    return L;
  };
  // a blast forwarder: a wide drum about the muzzle, open before it, a cone within with a ring of holes round the bore, its shoulder blued
  MZ.amp = (r, o, P) => {
    const R = r * (o.all ? 1.04 : 1.28), L = 0.074 * Math.max(1, r / 0.028), i0 = Math.max(o.b + 0.0018, r * 0.36); nut(P, r * 0.86, 0);
    P.burn.push(heat(turnZ([[r * 0.8, 0.0085], [r * 0.9, 0.0085], [R * 0.98, 0.0225], [R, 0.025]], 34), 0.002, 0.026)); P.blk.push(turnZ([[R, 0.025], [R, 0.0335], [R * 0.955, 0.0345], [R * 0.955, 0.0372], [R, 0.0382], [R, L - 0.0145], [R + 0.0011, L - 0.0135], [R + 0.0011, L - 0.0018], [R - 0.0005, L], [R - 0.0026, L], [R * 0.86, L - 0.006], [R * 0.82, L - 0.03]], 34));
    P.steel.push(o.holes ? sec(circle(0, 0, R * 0.84, 30), L - 0.03, L - 0.024, 0.001, holesOf(o)) : sec(circle(0, 0, R * 0.84, 30), L - 0.031, L - 0.026, 0.0006, [circle(0, 0, i0, 18)].concat(o.b < r * 0.5 ? ringOf(8, R * 0.62, R * 0.085) : ringOf(12, (i0 + R * 0.84) / 2, (R * 0.84 - i0) * 0.24)))); if (!o.holes && o.b < r * 0.5) P.steel.push(turnZ([[i0 * 1.5, L - 0.027], [i0 * 1.2, L - 0.013], [i0 * 0.98, L - 0.012], [i0 * 0.98, L - 0.03]], 22));
    if (!o.open) P.dark.push(turnZ([[R * 0.86, L - 0.0305], [0.0004, L - 0.0305]], 20)); return L;
  };
  // a choke: a sleeve screwed into the muzzle and drawn in, a knurled ring to turn it by, slots that bleed the blast, a nose cut to bite
  MZ.choke = (r, o, P) => {
    const L = 0.056, b = o.b * 0.86; P.steel.push(knurl(r + 0.0032, 0.003, 0.0135), turnZ([[r * 0.8, 0], [r + 0.0014, 0], [r + 0.0022, 0.001], [r + 0.0022, 0.0032]], 30), turnZ([[r + 0.0022, 0.0133], [r + 0.0022, 0.015], [r + 0.0002, 0.017], [r - 0.0002, 0.024]], 30), turnZ([[r - 0.0008, 0.0375], [r - 0.0014, L - 0.007]], 30));
    const n = 6; for (let i = 0; i < n; i++) { const a = i / n * TAU; P.steel.push(sec(arcRing(b, r - 0.0004, a + 0.2, a + TAU / n - 0.2, 4), 0.0236, 0.038, 0)); } P.steel.push(pipeZ(b, r - 0.0004, 0.0215, 0.0237, 0, 30), pipeZ(b, r - 0.0007, 0.0373, 0.04, 0, 30), sec(gear(Math.max(b + 0.0012, r - 0.0046), r - 0.0013, 12, 0.6), L - 0.0072, L, 0.0006, [circle(0, 0, b, 18)]), pipeZ(b, r - 0.0014, L - 0.012, L - 0.0068, 0, 30));
    P.dark.push(turnZ([[b - 0.0002, 0.021], [b - 0.0002, 0.0002]], 16), turnZ([[b, L - 0.001], [b, 0.03], [0.0004, 0.03]], 16)); return L;
  };
  // a duckbill: from the round of the bore out to a mouth twice as wide and half as high, ribs fanning out over it, its lip blued by the blast.
  // w0, h0, e0: half its width and height and how square it is where it begins (f0); w1, h1, e1 at its mouth
  const bill = (P, w0, h0, e0, w1, h1, e1, f0, L) => {
    const z = L - 0.0115, K = (f) => { const t = Math.max(0, Math.min(1, (f - f0) / (z - f0))); return t * t * (3 - 2 * t) * 0.55 + t * 0.45; }, of = (f) => { const k = K(f); return [lerp(w0, w1, k), lerp(h0, h1, k), lerp(e0, e1, k)]; };
    const r = (a, f) => { const [w, h, e] = of(f); return Math.pow(Math.pow(Math.abs(Math.cos(a)) / w, e) + Math.pow(Math.abs(Math.sin(a)) / h, e), -1 / e); }, q = (v, e, w) => Math.sign(v) * Math.pow(Math.abs(v), 2 / e) * w;
    const ol = (w, h, n) => { const p = []; for (let i = 0; i < (n || 52); i++) { const t = (i + 0.5) / (n || 52) * TAU; p.push([q(Math.cos(t), e1, w), q(Math.sin(t), e1, h)]); } return p; };
    let as = ol(w1, h1, 40).map((p) => (Math.atan2(p[1], p[0]) + TAU) % TAU); for (let i = 0; i < 28; i++) as.push(i / 28 * TAU); as.sort((a, b) => a - b); as = as.filter((a, i) => !i || a - as[i - 1] > 0.03);
    const fs = []; for (let i = 0; i <= 9; i++) fs.push(f0 + (z - f0) * i / 9); const h0t = L + 0.004, h1t = L - 0.055; P.burn.push(heat(skin(r, fs, as), h0t, h1t), heat(sec(ol(w1 + 0.0015, h1 + 0.0015), L - 0.0128, L, 0.0012, [ol(w1 - 0.0032, h1 - 0.0032)]), h0t, h1t));
    P.dark.push(sec(ol(w1 - 0.003, h1 - 0.003), L - 0.0118, L - 0.0108, 0)); for (const s of [-1, 1]) P.steel.push(rb(0.0013, (h1 - 0.003) * 2, 0.0085, 0.0003, s * w1 * 0.34, 0, L - 0.0068));
    for (const s of [-1, 1]) for (const u of [-0.56, 0, 0.56]) { const p = []; for (let i = 0; i <= 7; i++) { const f = f0 + 0.007 + (z - 0.002 - f0 - 0.007) * i / 7, [w, h, e] = of(f), x = u * w; p.push([x, s * h * Math.pow(1 - Math.pow(Math.abs(u), e), 1 / e), -f]); } P.burn.push(heat(tubeR(p, 0.0013, 6, 14), h0t, h1t)); }
  };
  MZ.duck = (r, o, P) => {
    const L = 0.088; P.steel.push(knurl(r + 0.0032, 0.003, 0.0135), turnZ([[r * 0.8, 0], [r + 0.0014, 0], [r + 0.0022, 0.001], [r + 0.0022, 0.0032]], 30), turnZ([[r + 0.0022, 0.0133], [r + 0.0024, 0.0142], [r + 0.0024, 0.0176], [r + 0.0014, 0.0188], [r - 0.0002, 0.0188]], 30));
    bill(P, r + 0.0008, r + 0.0008, 2, Math.max(0.034, r * 2.2), 0.0124, 3.4, 0.0172, L); return L;
  };
  // a fire nozzle: a throat, a trumpet with windows that let the air in, its lip burnt
  MZ.nozzle = (r, o, P) => {
    const L = 0.1, k = r / 0.034, R = 0.043 * k, t = 0.0225 * k; P.blk.push(turnZ([[0.014 * k, -0.004], [r * 0.86, -0.004], [r * 0.94, 0], [r * 0.94, 0.012], [r * 0.82, 0.015], [t + 0.006, 0.02], [t + 0.004, 0.026]], 32)); P.steel.push(knurl(r * 0.94 + 0.0012, 0.0015, 0.0105, 44));
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, g = sec(arcRing(t, t + 0.004, a + 0.24, a + TAU / 6 - 0.24, 4), 0.024, 0.05, 0.0006); P.steel.push(g); } P.steel.push(pipeZ(t, t + 0.0042, 0.0232, 0.0262, 0.0006, 30)); P.brass.push(turnZ([[0.0095 * k, 0.018], [0.0095 * k, 0.041], [0.0075 * k, 0.044], [0.0042 * k, 0.044], [0.0042 * k, 0.03]], 18));
    P.burn.push(heat(turnZ([[t, 0.05], [t, 0.0478], [t + 0.0052, 0.0478], [t + 0.0056, 0.051], [t + 0.0095 * k, 0.066], [R - 0.0035, L - 0.012], [R, L - 0.0045], [R + 0.0006, L - 0.0015], [R - 0.0012, L], [R - 0.0046, L - 0.003], [t + 0.007 * k, 0.067], [t, 0.05]], 40), L, 0.046)); P.brass.push(tubeR([[0, -0.0276, -0.004], [0, -0.0278, 0.004], [0, -0.034 * k - 0.0035, 0.018], [0, -0.034 * k - 0.0035, 0.03], [0, -R - 0.0052, 0.07], [0, -R - 0.0052, 0.094]].map((q) => [q[0], q[1], -q[2]]), 0.0036, 7, 20), Geo.xf(turnZ([[0.0004, 0], [0.0052, 0], [0.0052, 0.012], [0.0036, 0.0135], [0.0022, 0.0135], [0.0022, 0.004]], 12), [0, -R - 0.0052, -0.088])); P.blk.push(rb(0.012, 0.0085, 0.006, 0.0015, 0, -R - 0.0018, 0.0915)); P.dark.push(turnZ([[0.0004, 0.0205], [t + 0.003, 0.0205]].reverse(), 18)); return L;
  };
  // (two bores side by side: a silencer is one flat can over both, a brake one block; the others are a pair on a common yoke)
  const DUO = {
    supp: (r, o, P, x, id) => {
      const big = id === 'supp2', L = id === 'hush' ? 0.2 : big ? 0.19 : 0.17, R = r * (big ? 1.12 : id === 'hush' ? 0.97 : 1), S0 = (k, f0, f1, c, m, h) => P[m].push(sec(stad(R * k, x), f0, f1, c, h)), hl2 = [circle(-x, 0, o.b * 1.25, 18), circle(x, 0, o.b * 1.25, 18)];
      S0(0.84, -0.002, 0.014, 0.0014, 'steel'); if (big) { const g = sec(stad(R, x), 0.012, 0.06, 0.005); P.burn.push(heat(g, 0.01, 0.066)); S0(0.93, 0.058, 0.066, 0.001, 'blk'); S0(0.97, 0.064, L - 0.012, 0.0022, 'blk'); for (const y of [-1, 1]) for (let i = -2; i <= 2; i++) P.dark.push(rb(0.0032, 0.001, L - 0.1, 0.0004, i * 0.0066, y * R * 0.97, 0.075 + (L - 0.1) / 2)); }
      else if (id === 'hush') { S0(1, 0.012, 0.036, 0.0024, 'dam'); S0(0.93, 0.035, L - 0.07, 0.001, 'poly'); for (const y of [-1, 1]) for (let i = -4; i <= 4; i++) P.poly.push(rb(0.0026, 0.0016, L - 0.11, 0.0005, i * 0.0045, y * R * 0.935, 0.0375 + (L - 0.11) / 2)); S0(1, L - 0.071, L - 0.012, 0.0024, 'dam'); for (const f of [0.028, L - 0.0635]) S0(1.02, f, f + 0.0014, 0.0002, 'brass'); }
      else { S0(1, 0.012, 0.05, 0.0024, 'blk'); S0(0.945, 0.049, 0.0545, 0, 'blk'); S0(1, 0.0535, L - 0.0035, 0.0024, 'blk'); }
      S0(0.82, L - 0.012, L, 0.0014, 'steel', hl2); P.dark.push(sec(stad(R * 0.78, x), L - 0.009, L - 0.0074, 0)); return L;
    },
  };
  DUO.supp2 = DUO.hush = DUO.supp;
  DUO.duck = (r, o, P, x) => { const L = 0.09; P.steel.push(sec(stad(0.0164, x), -0.002, 0.0058, 0.0013), sec(stad(0.0164, x), 0.0082, 0.0142, 0.0013)); P.dark.push(sec(stad(0.0156, x), 0.0054, 0.0086, 0)); for (const s of [-1, 1]) P.dark.push(scrX(s * (x + 0.0162), 0, 0.0112, 0.0024, 0.0012)); bill(P, x + 0.0148, 0.0148, 2.6, 0.0465, 0.0128, 3.6, 0.0125, L); return L; };

  // what a gun is with this barrel (or its own) and this on the end of it: { P: shapes by material, set about [0, y] and the bore; cut:
  // what of the gun's own goes; go: what of it is moved, and how far forward; mz: how far forward the muzzle is then; f1: how far the barrel;
  // short: its fore-end is the one cut back }
  const outfits = new Map(), CUTB = { b_short: 1, b_heavy: 1, b_fluted: 1, b_match: 1, b_rifled: 1, b_master: 1, b_ceramic: 1, b_star: 1 };
  X.outfit = function (kind, barrel, muz) {
    const T = BT[kind]; if (!T || (!barrel && !muz)) return null; const key = kind + '|' + (barrel || '') + '|' + (muz || ''); if (outfits.has(key)) return outfits.get(key);
    const P = noP(), dev = !!muz, D = { cut: [], go: {}, short: 0 }, S = Object.assign({ seg: 26 }, T, { dev: dev || !!T.mu });
    S.f1 = barrel ? (barrel === 'b_long' ? T.long : barrel === 'b_short' ? T.short : T.mid) : T.own;
    if (barrel && BB[barrel]) {
      if (T.cut && CUTB[barrel]) { D.short = 1; S.hg = T.cut; } if (kind === 'pistol' && barrel === 'b_short') { D.short = 1; S.hg = 0.0935; S.f0 = 0.07; }
      if (T.ring) { S.f0 -= 0.35; S.hg -= 0.35; S.f1 -= 0.35; }
      const Q = noP(); (T.dx && TWIN[barrel] ? TWIN[barrel](S, P) : T.ring && RING[barrel] ? RING[barrel](S, P, Q) : BB[barrel](S, T.dx || T.ring ? Q : P)); const l = T.dx ? [[-T.dx, 0], [T.dx, 0]] : T.ring ? [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * T.ring, Math.sin(i * TAU / 6) * T.ring]) : null;
      if (l) for (const m in Q) if (Q[m].length) { const g = Geo.merge(Q[m]); for (const q of l) { const h = g.clone(); h.translate(q[0], q[1], 0); P[m].push(h); } }
      if (T.ring) P.steel.push(turnZ([[0.0005, S.f0], [0.012, S.f0], [0.012, S.f1 - 0.03], [0.0005, S.f1 - 0.03]], 12));
      if (WITH[kind]) WITH[kind](barrel, S, P); D.cut.push('brl'); if (T.ring) S.f1 += 0.35;
    }
    // (a gun with no barrel of its own to put a piece on is given a plain one)
    else if (T.none) { if (kind === 'crossbow') S.f1 = 0.462; P.metal.push(turnZ([[S.r, S.f0], [S.r, S.f1 - 0.018], [S.r - 0.0012, S.f1 - 0.016], [S.r - 0.0012, S.f1]], S.seg)); if (kind === 'crossbow') WITH.crossbow('', S, P); }
    const df = S.f1 - T.own; D.f1 = S.f1; if (barrel) { if (kind !== 'pistol') D.go.fs = df; else if (D.short) D.go.fs = -0.022; if (kind === 'shotgun' || kind === 'autoshotgun') D.go.mt = Math.min(0, S.f1 - 0.6); }
    if (dev) {
      const id = muz.replace(/^m_/, ''), can = id === 'supp' || id === 'supp2' || id === 'hush', scr = id === 'choke' || id === 'duck', r = can ? T.D * (id === 'supp2' ? 1.14 : id === 'hush' ? 0.94 : 1) : scr ? (barrel ? S.re + 0.0002 : 0.0156) : T.d, o = { b: T.b, all: !!T.ring, open: kind === 'tesla' || kind === 'harpoon' || kind === 'crossbow' };
      if (T.ring) o.holes = [0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6) * T.ring, Math.sin(i * TAU / 6) * T.ring, 0.0062]); if (kind === 'tesla') o.b = 0.0262; if (kind === 'pistol') o.L = can ? 0.125 : 0;
      const Q = noP(), at = S.f1 - (scr ? 0.003 : id === 'nozzle' ? 0.004 : 0.012); let L;
      if (T.dx && DUO[id]) L = DUO[id](r, o, Q, T.dx, id);
      else if (T.dx && id === 'brake') { o.holes = [[-T.dx, 0, 0.0108], [T.dx, 0, 0.0108]]; L = MZ.brake(0.0205, o, Q); }
      else if (T.dx) { const U = noP(); L = MZ[id](id === 'choke' ? 0.0128 : r * (id === 'amp' ? 0.79 : 1), o, U); for (const m in U) if (U[m].length) { const g = Geo.merge(U[m]); for (const s of [-1, 1]) { const h = g.clone(); h.translate(s * T.dx, 0, 0); Q[m].push(h); } } if (id !== 'choke') Q.blk.push(sec(stad(0.0118, T.dx), -0.002, 0.0135, 0.0015)); }
      else L = MZ[id](r, o, Q);
      const z = T.ring ? at - 0.35 : at; for (const m in Q) for (const g of Q[m]) { g.translate(0, 0, -z); P[m].push(g); }
      D.mz = at + L; D.cut.push(kind === 'tesla' ? '' : 'muz'); if (kind === 'tesla') D.go.muz = can ? L + at - T.own - (id === 'hush' ? 0.048 : 0.031) : at + 0.034 - (T.own + 0.016);
    } else { D.mz = S.f1 + T.mz; if (barrel) D.go.muz = df; if (kind === 'harpoon') D.mz = Math.max(0.7, S.f1 + 0.01); if (kind === 'crossbow') D.mz = Math.max(0.5, S.f1); }
    if (T.ring) D.list = pack(P); else D.list = pack(P); D.y = T.y; D.ring = !!T.ring; outfits.set(key, D); return D;
  };
  // ---- stocks. What a gun has behind it comes off and one of these goes on: on the tube of its own where it has one, else on a plate
  // bolted to the back of it (a gun stocked in one piece keeps its fore-end and grip, cut off square behind the hand), on a small gun
  // on a frame that grips the heel of its handle. Drawn from the front of the stock back: [u, height above the middle of the tube]
  // KT: y: the tube's middle. z0: where the gun ends. z: where the stock begins, L: how long it is. r: the tube. T, B: how high its comb is, how low its toe
  const KT = {
    rifle: { y: 0.03, z0: 0.14, z: 0.146, L: 0.225, r: 0.018, T: 0.0275, B: -0.124, own: 1 },
    smg: { y: 0.0272, z0: 0.105, z: 0.11, L: 0.197, r: 0.0157, T: 0.0245, B: -0.11, own: 1 },
    lmg: { y: 0.016, z0: 0.18, z: 0.202, L: 0.248, r: 0.016, T: 0.032, B: -0.084, pl: [0.056, 0.064, 0.014] },
    gl: { y: 0.026, z0: 0.15, z: 0.172, L: 0.228, r: 0.0155, T: 0.034, B: -0.086, pl: [0.044, 0.078, 0.016] },
    carbine: { y: 0.006, z0: 0.162, z: 0.18, L: 0.165, r: 0.0145, T: 0.024, B: -0.082, pl: [0.044, 0.04, 0.018] },
    rail: { y: 0.018, z0: 0.15, z: 0.172, L: 0.238, r: 0.0155, T: 0.031, B: -0.084, pl: [0.048, 0.056, 0.016] },
    tesla: { y: 0.018, z0: 0.15, z: 0.172, L: 0.228, r: 0.0155, T: 0.031, B: -0.084, pl: [0.048, 0.056, 0.015] },
    shotgun: { y: 0.006, z0: 0.12, z: 0.17, L: 0.253, r: 0.0155, T: 0.03, B: -0.086, grip: 1 },
    sxs: { y: 0.006, z0: 0.12, z: 0.17, L: 0.25, r: 0.0155, T: 0.03, B: -0.086, grip: 1 },
    sniper: { y: -0.001, z0: 0.152, z: 0.174, L: 0.288, r: 0.0155, T: 0.038, B: -0.082, half: -0.152, pl: [0.044, 0.058, -0.0165] },
    crossbow: { y: 0.0, z0: 0.15, z: 0.172, L: 0.208, r: 0.0145, T: 0.029, B: -0.078, half: -0.15, pl: [0.038, 0.062, -0.013] },
    harpoon: { y: -0.002, z0: 0.15, z: 0.172, L: 0.198, r: 0.0145, T: 0.03, B: -0.076, half: -0.15, pl: [0.038, 0.06, -0.014] },
    minigun: { y: 0.03, z0: 0.365, z: 0.388, L: 0.2, r: 0.02, T: 0.037, B: -0.112, pl: [0.092, 0.08, 0.03] },
    nail: { y: 0.02, z0: 0.165, z: 0.187, L: 0.185, r: 0.0145, T: 0.029, B: -0.09, pl: [0.045, 0.045, 0.02] },
    pistol: { y: -0.016, z0: 0.15, z: 0.158, L: 0.165, r: 0.0098, T: 0.021, B: -0.068, heel: [[-0.0335, -0.082], [-0.0385, -0.1035], [-0.0855, -0.0995], [-0.0795, -0.0785]], hw: 0.0285 },
    revolver: { y: -0.016, z0: 0.168, z: 0.176, L: 0.165, r: 0.0098, T: 0.021, B: -0.068, heel: [[-0.0585, -0.082], [-0.0645, -0.1055], [-0.1115, -0.1025], [-0.1105, -0.0795]], hw: 0.032 },
  };
  KT.burst = KT.dmr = KT.rifle; KT.autoshotgun = KT.shotgun;
  // a corner of an outline drawn round it (r at every one, or a third number at one of them)
  const fil = (p, r) => {
    const o = [], n = p.length; for (let i = 0; i < n; i++) {
      const v = p[i], a = p[(i + n - 1) % n], b = p[(i + 1) % n], la = Math.hypot(a[0] - v[0], a[1] - v[1]), lb = Math.hypot(b[0] - v[0], b[1] - v[1]), q = Math.min(v[2] === undefined ? r : v[2], la * 0.48, lb * 0.48); if (q < 0.0002) { o.push([v[0], v[1]]); continue; }
      const s = [v[0] + (a[0] - v[0]) * q / la, v[1] + (a[1] - v[1]) * q / la], e = [v[0] + (b[0] - v[0]) * q / lb, v[1] + (b[1] - v[1]) * q / lb], N = q > 0.006 ? 4 : 2;
      for (let k = 0; k <= N; k++) { const t = k / N, m = 1 - t; o.push([m * m * s[0] + 2 * m * t * v[0] + t * t * e[0], m * m * s[1] + 2 * m * t * v[1] + t * t * e[1]]); }
    } return o;
  };
  // an outline [u, height] pushed out across the gun; a pair of plates on its two sides; a slot
  const sU = (p, w, c, r, H, x, st) => side(fil(p, r === undefined ? 0.003 : r).map((q) => [-q[0], q[1]]), w, c, H ? H.map((h) => h.map((q) => [-q[0], q[1]])) : null, x || 0, st || 1);
  const two = (l, p, w, th, c, r, H) => { for (const s of [-1, 1]) l.push(sU(p, th, c, r, H, s * (w / 2 - th / 2))); };
  const slot = (u0, u1, y, h, r) => rrect((u0 + u1) / 2, y, u1 - u0, h, r === undefined ? h * 0.49 : r, 4);
  const scr = (P, x, u, y, r) => { for (const s of x < 0 ? [-1, 1] : [1]) { const X0 = s * Math.abs(x); P.steel.push(prism(r || 0.003, 0.0016, [X0, y, u], [0, 0, HX], 12)); P.dark.push(prism((r || 0.003) * 0.52, 0.0018, [X0, y, u], [0, 0, HX], 6)); } };
  // a socket for a sling; a wheel to turn, its axis across
  const qd = (P, w, u, y) => { P.steel.push(prism(0.0062, w + 0.0016, [0, y, u], [0, 0, HX], 18)); P.dark.push(prism(0.0042, w + 0.0022, [0, y, u], [0, 0, HX], 14)); };
  const wheelU = (P, x, u, y, r, t, m) => { const g = sec(gear(r - 0.0008, r, Math.round(r * 2200), 0.6), 0, t, 0.0006); g.rotateY(-HX); g.translate(x, y, u); P[m || 'blk'].push(g); };
  // the pad against the shoulder: a plate, then rubber with grooves round it, hollowed a little; from u back to u + t, between two heights
  const padU = (P, u, t, yt, yb, w, n) => {
    P.blk.push(sU([[u, yt - 0.001], [u + 0.0036, yt - 0.001], [u + 0.0036, yb + 0.001], [u, yb + 0.001]], w - 0.001, 0.0008, 0.0008));
    const u0 = u + 0.0032, e = u + t, m = (yt + yb) / 2, k = n || 0, s = (t - 0.0085) / (k || 1);
    for (let i = 0; i < k; i++) P.rub.push(sU([[u0 + i * s, yt - 0.0018], [u0 + (i + 1) * s, yt - 0.0018], [u0 + (i + 1) * s, yb + 0.0018], [u0 + i * s, yb + 0.0018]], w - 0.0036, 0.0002, 0.0005), sU([[u0 + i * s + 0.0011, yt], [u0 + (i + 1) * s - 0.0004, yt], [u0 + (i + 1) * s - 0.0004, yb], [u0 + i * s + 0.0011, yb]], w, 0.0009, 0.0012));
    const v = u0 + (k ? k * s : 0); P.rub.push(sU([[v, yt], [e - 0.0045, yt], [e, yt - 0.011], [e - 0.0036, m + 0.006, 0.02], [e - 0.0036, m - 0.012, 0.02], [e, yb + 0.012], [e - 0.004, yb], [v, yb]], w, 0.0026, 0.003, null, 0, 2));
  };
  const tubeU = (P, k, u1, m) => P[m || 'metal'].push(turnZ([[0.0004, k.z0 - k.z - 0.004], [k.r, k.z0 - k.z - 0.004], [k.r, u1 - 0.0014], [k.r - 0.0014, u1], [0.0004, u1]].map((q) => [q[0], -q[1]]).reverse(), 26));

  const SB = {
    // light: a collar and a rail along the tube, hoops of polymer about it, one long rib swept down to the toe. The tube is seen all along
    k_light: (k, P) => {
      const R = k.r + 0.0034, L = k.L, B = k.B, w = 0.021, e = L - 0.0135; tubeU(P, k, L - 0.03);
      P.poly.push(sec(rrect(0, 0, R * 2, R * 2, R * 0.62, 5), -0.03, 0, 0.0016), sec(rrect(0, -0.0005, R * 2, R * 2 + 0.001, R * 0.62, 5), -e + 0.001, -L + 0.052, 0.0016));
      P.poly.push(sU([[0.024, k.r - 0.003], [0.026, k.T - 0.0035], [0.036, k.T, 0.01], [e, k.T, 0.001], [e, k.r - 0.003]], 0.017, 0.0024, 0.002, null, 0, 2));
      const n = L > 0.215 ? 3 : 2, a = 0.03, b = L - 0.052; for (let i = 0; i < n; i++) { const u = a + (b - a) * (i + 1) / (n + 1); P.poly.push(sec(arcRing(k.r - 0.0008, R - 0.0004, -0.5, Math.PI + 0.5, 14), -u - 0.0042, -u + 0.0042, 0.0007)); }
      const q = (u, y) => [u, y]; P.poly.push(sU([q(0.004, -R + 0.004), q(0.004, -R - 0.004), [0.03, -R - 0.0075, 0.012], [L * 0.5, B * 0.46, 0.05], [L - 0.05, B + 0.004, 0.02], [e, B, 0.002], [e, B + 0.0165, 0.004], [L - 0.052, B + 0.019, 0.02], [L * 0.54, B * 0.36, 0.05], [0.05, -R + 0.002, 0.02], q(0.03, -R + 0.004)], w - 0.004, 0.003, 0.002, null, 0, 2));
      P.poly.push(sU([[e, -0.004], [L - 0.036, -0.004], [L - 0.026, -R - 0.012, 0.01], [L - 0.026, B + 0.03, 0.008], [L - 0.04, B + 0.014], [e, B + 0.004]], w, 0.0028, 0.003, [slot(L - 0.0222, e - 0.0032, (-R - 0.02 + B + 0.026) / 2, Math.abs(B) - R - 0.05, 0.0016)], 0, 2));
      P.blk.push(sU([[0.006, -R - 0.0035], [0.012, -R - 0.0075], [0.041, -R - 0.0125, 0.004], [0.043, -R - 0.0095], [0.016, -R - 0.002]], 0.0125, 0.001, 0.0012)); scr(P, -(w / 2 - 0.0012), 0.0115, -R - 0.002, 0.0026);
      qd(P, R * 2 - 0.0006, L - 0.033, -0.001); padU(P, e, 0.0135, k.T, B - 0.002, 0.03);
    },
    // heavy: a slab of polymer to the shoulder, steel let into its sides and under its belly, a thick grooved pad
    k_heavy: (k, P) => {
      const L = k.L, B = k.B, T = k.T, e = L - 0.034, w = Math.max(0.046, k.r * 2 + 0.009), i0 = 0.05; tubeU(P, k, 0.04);
      const O = [[0.0, T - 0.005, 0.004], [0.02, T, 0.02], [e, T, 0.001], [e, B, 0.001], [e - 0.03, B - 0.003, 0.016], [L * 0.36, -k.r - 0.03, 0.05], [0.03, -k.r - 0.0065, 0.016], [0.0, -k.r - 0.005]];
      P.poly.push(sU(O, w - 0.0068, 0.006, 0.004, null, 0, 2));
      const yl = (u) => (u < L * 0.36 ? -k.r - 0.0065 - 0.0235 * Math.max(0, (u - 0.03) / (L * 0.36 - 0.03)) : -k.r - 0.03 + (B + k.r + 0.03) * (u - L * 0.36) / (e - L * 0.36)), y0 = T - 0.0145, H = fil([[i0, y0], [e - 0.014, y0], [e - 0.014, yl(e - 0.014) + 0.02], [L * 0.4, yl(L * 0.4) + 0.013, 0.02], [i0, yl(i0) + 0.013]], 0.007);
      two(P.poly, O, w, 0.005, 0.0022, 0.004, [H]);
      const m = (y0 + yl(L * 0.62)) / 2 + 0.002, h = Math.min(0.03, (y0 - yl(L * 0.5)) * 0.5), W = [[L * 0.33, m + h / 2], [e - 0.024, m + h / 2], [e - 0.024, m - h / 2], [L * 0.33, m - h / 2]]; P.blk.push(sU(W, w - 0.0026, 0.0014, 0.003));
      for (const u of [L * 0.33 + 0.011, e - 0.035]) scr(P, -(w / 2 - 0.001), u, m, 0.0046); P.dark.push(sU([[L * 0.33 + 0.022, m + 0.0011], [e - 0.046, m + 0.0011], [e - 0.046, m - 0.0011], [L * 0.33 + 0.022, m - 0.0011]], w - 0.0022, 0.0002, 0.0008));
      const s0 = L * 0.46, s1 = e - 0.03, bl = [[s0, yl(s0) + 0.004], [s1, yl(s1) + 0.004], [s1, yl(s1) - 0.0045], [s0, yl(s0) - 0.0045]]; P.steel.push(sU(bl, 0.02, 0.0012, 0.0024));
      P.steel.push(turnZ([[k.r + 0.001, -0.006], [w / 2 - 0.0035, -0.006], [w / 2 - 0.002, -0.0045], [w / 2 - 0.002, 0.0006], [k.r + 0.001, 0.0006]], 30)); padU(P, e, 0.034, T + 0.0006, B - 0.001, w + 0.001, 3);
    },
    // tactical: slides on a notched rail under the tube; a rest for the cheek that a wheel lifts, a pad that another lets out on two rods
    k_tac: (k, P, UP) => {
      const L = k.L, B = k.B, T = k.T, R = k.r + 0.0036, w = R * 2, a = 0.042, e = L - 0.03; tubeU(P, k, L - 0.05);
      const rl = []; for (let i = 0; i < 6; i++) rl.push([0.003 + i * 0.0125, -k.r - 0.006], [0.0115 + i * 0.0125, -k.r - 0.006], [0.0115 + i * 0.0125, -k.r - 0.0024], [0.0155 + i * 0.0125, -k.r - 0.0024]); P.blk.push(sU([[0, -k.r + 0.003], [0.0, -k.r - 0.006]].concat(rl.slice(0, 23), [[0.078, -k.r + 0.003]]), 0.011, 0.0006, 0));
      const top = T - 0.0095, O = [[a, top - 0.003], [a + 0.005, top], [e, top, 0.001], [e, B + 0.004, 0.002], [e - 0.014, B, 0.006], [e - 0.034, B + 0.012, 0.012], [L * 0.62, -R - 0.03, 0.02], [L * 0.47, -R - 0.012, 0.014], [a + 0.008, -R - 0.009, 0.004], [a, -R - 0.002]];
      P.poly.push(sU(O, w - 0.006, 0.0036, 0.003, [fil([[L * 0.66, -R - 0.014], [e - 0.017, -R - 0.014], [e - 0.017, B + 0.026], [e - 0.028, B + 0.026]], 0.005)], 0, 2));
      const S = [[a + 0.004, top - 0.003], [e - 0.003, top - 0.003], [e - 0.003, -R - 0.004], [L * 0.6, -R - 0.004, 0.006], [L * 0.52, -R + 0.004, 0.006], [a + 0.004, -R + 0.004]]; two(P.poly, S, w + 0.001, 0.0042, 0.0014, 0.003, [slot(a + 0.012, L * 0.5, 0.002, 0.007), slot(L * 0.5 + 0.008, e - 0.03, 0.002, 0.007)]);
      const c0 = a + 0.016, c1 = e - 0.012, ck = [[c0, T - 0.0055], [c0 + 0.006, T + 0.0035, 0.006], [c1 - 0.004, T + 0.0045, 0.004], [c1, T - 0.0055]]; UP.poly.push(sU(ck, w - 0.008, 0.0036, 0.003, null, 0, 2)); UP.rub.push(sU([[c0 + 0.011, T + 0.002], [c0 + 0.012, T + 0.0052], [c1 - 0.009, T + 0.0058], [c1 - 0.008, T + 0.002]], w - 0.018, 0.0014, 0.002));
      for (const u of [c0 + 0.016, c1 - 0.016]) UP.steel.push(prism(0.0034, 0.02, [0, T - 0.012, u], null, 10)); wheelU(P, w / 2 + 0.0005, (c0 + c1) / 2 + 0.004, top - 0.0095, 0.0082, 0.0062); P.steel.push(prism(0.0032, 0.0014, [w / 2 + 0.007, top - 0.0095, (c0 + c1) / 2 + 0.004], [0, 0, HX], 10));
      for (const y of [top - 0.011, B + 0.02]) P.steel.push(prism(0.0036, 0.03, [0, y, e + 0.002], [HX, 0, 0], 12)); { const g = sec(gear(0.0098, 0.0108, 22, 0.6), -0.0052, 0, 0.0006); g.translate(0, (top - 0.011 + B + 0.02) / 2, e + 0.0008); P.blk.push(g); P.steel.push(prism(0.0032, 0.014, [0, (top - 0.011 + B + 0.02) / 2, e + 0.004], [HX, 0, 0], 10)); }
      P.blk.push(sU([[a + 0.004, -R - 0.0085], [a + 0.03, -R - 0.0095], [a + 0.052, -R - 0.017, 0.006], [a + 0.05, -R - 0.02], [a + 0.024, -R - 0.0145], [a + 0.006, -R - 0.013]], 0.013, 0.0012, 0.0015)); scr(P, -0.0085, a + 0.012, -R - 0.0098, 0.0024);
      qd(P, w + 0.0002, e - 0.016, 0.0015); padU(P, e + 0.0075, 0.0225, T - 0.001, B - 0.002, 0.042, 2);
    },
    // skeleton: no tube. A hinge, and one frame cut from plate - two rails and the brace between them - to a bare steel butt
    k_skel: (k, P) => {
      const L = k.L, B = k.B, T = k.T, e = L - 0.014, r = Math.max(k.r, 0.0135), z = k.z0 - k.z; k.bare = 1;
      P.blk.push(sU([[z - 0.002, r + 0.002], [0.012, r + 0.002], [0.02, r - 0.004], [0.02, -r - 0.002], [0.01, -r - 0.006], [z - 0.002, -r - 0.004]], 0.031, 0.0022, 0.003, null, 0, 2)); P.steel.push(prism(0.0052, r * 2 + 0.012, [0.0085, -0.001, 0.0155], null, 16)); P.blk.push(prism(0.0068, 0.003, [0.0085, r + 0.0045, 0.0155], null, 12)); P.dark.push(prism(0.003, 0.0032, [0.0085, r + 0.005, 0.0155], null, 6), rb(0.0325, 0.0012, 0.018, 0.0002, 0, r * 0.45, -0.008), rb(0.0325, 0.0012, 0.018, 0.0002, 0, -r * 0.55, -0.008));
      const yb = -r - 0.004, O = [[0.012, r - 0.001], [0.03, T - 0.004, 0.02], [e - 0.004, T - 0.0015, 0.004], [e, T - 0.006], [e, B + 0.006], [e - 0.005, B, 0.003], [e - 0.018, B + 0.002, 0.006], [L * 0.6, B * 0.46, 0.04], [0.04, yb, 0.02], [0.012, yb]];
      const lo = (u) => (u < L * 0.6 ? yb + (B * 0.46 - yb) * Math.max(0, (u - 0.04) / (L * 0.6 - 0.04)) : B * 0.46 + (B * 0.54 + 0.002) * (u - L * 0.6) / (e - 0.018 - L * 0.6)), t = T - 0.0115, b = 0.0085, g = L * 0.44;
      const H1 = fil([[0.034, t - 0.003], [g - 0.004, t, 0.004], [0.036, lo(0.036) + b, 0.004]], 0.004), H2 = fil([[g + 0.012, t], [e - 0.017, t], [e - 0.017, lo(e - 0.02) + b + 0.006, 0.006], [L * 0.6, lo(L * 0.6) + b, 0.02], [0.052, lo(0.052) + b, 0.003]], 0.005);
      P.steel.push(sU(O, 0.0125, 0.0018, 0.003, [H1, H2], 0, 1)); two(P.blk, [[0.03, T - 0.0058], [e - 0.012, T - 0.0034], [e - 0.012, T - 0.0094], [0.034, T - 0.0104]], 0.0136, 0.0012, 0.0003, 0.002);
      const y0 = T - 0.004, y1 = B + 0.003, n = 3, hs = []; for (let i = 0; i < n; i++) { const c = y0 - (y0 - y1) * (i + 0.5) / n, h = (y0 - y1) / n - 0.012; hs.push(rrect(0, c, 0.0135, h, 0.0062, 4)); }
      P.steel.push(sec(rrect(0, (y0 + y1) / 2, 0.028, y0 - y1 + 0.008, 0.007, 4), -L + 0.0055, -e + 0.003, 0.0012, hs));
      const PH = hs.map((h, i) => { const c = y0 - (y0 - y1) * (i + 0.5) / n, q = (y0 - y1) / n - 0.012; return rrect(0, c, 0.0155, q + 0.002, 0.007, 4); }); P.rub.push(sec(rrect(0, (y0 + y1) / 2, 0.029, y0 - y1 + 0.009, 0.0072, 4), -L, -L + 0.0058, 0.0014, PH));
    },
    // hydraulic: a bright rod in a coil spring takes the blow, a damper of oil slung under it; a frame behind them to a thick pad
    k_buffer: (k, P) => {
      const L = k.L, B = k.B, T = k.T, e = L - 0.0275, q = k.r * 0.5, R = k.r + 0.0034, a = 0.03, z = e - 0.034; tubeU(P, k, a + 0.003, 'blk');
      P.blk.push(sec(rrect(0, 0, R * 2, R * 2, R * 0.62, 5), -a, -0.003, 0.0016), sec(rrect(0, 0, R * 2 - 0.002, R * 2 - 0.002, R * 0.6, 5), -e - 0.001, -z, 0.0016)); P.dark.push(rb(0.0012, R * 2 + 0.0006, 0.024, 0.0002, 0, 0, -0.0165)); scr(P, -(R - 0.0002), 0.0165, R * 0.42, 0.0026);
      P.brass.push(sec(gear(q + 0.0082, q + 0.0096, 20, 0.6), -a - 0.0095, -a - 0.001, 0.0006), sec(circle(0, 0, q + 0.0082, 24), -z + 0.0002, -z + 0.0032, 0.0006)); P.steel.push(turnZ([[0.0004, -z - 0.004], [q, -z - 0.004], [q, -a], [0.0004, -a]], 22));
      const u0 = a + 0.0112, u1 = z - 0.0048, n = Math.max(5, Math.round((u1 - u0) / 0.0078)), c = []; for (let i = 0; i <= n * 12; i++) { const t = i / 12 * TAU; c.push([Math.cos(t) * (q + 0.0046), Math.sin(t) * (q + 0.0046), u0 + (u1 - u0) * i / (n * 12)]); } P.metal.push(tubeR(c, 0.002, 5, false));
      P.poly.push(sU([[z + 0.012, T - 0.003], [e, T - 0.0005, 0.001], [e, B, 0.001], [e - 0.017, B, 0.004], [e - 0.024, B + 0.008, 0.004], [e - 0.021, B + 0.034, 0.02], [z + 0.008, -R - 0.012, 0.014], [z + 0.001, -R + 0.003, 0.003], [z + 0.012, -R + 0.004]], 0.03, 0.0034, 0.002, [slot(e - 0.0135, e - 0.0055, (B - R) / 2 - 0.004, Math.max(0.01, -B - R - 0.03), 0.0035)], 0, 2));
      const A = [0, -R - 0.0128, 0.0165], C = [0, Math.max(B + 0.036, -R - 0.034), e - 0.0165], at = (t) => [0, lerp(A[1], C[1], t), lerp(A[2], C[2], t)], bar = (m, t0, t1, r, s) => P[m].push(Geo.rod(at(t0), at(t1), r, s || 20));
      bar('blk', 0.07, 0.55, 0.0088); bar('brass', 0.05, 0.1, 0.0098); bar('brass', 0.525, 0.575, 0.0098); bar('steel', 0.57, 0.93, 0.0043, 12); bar('steel', 0.885, 0.96, 0.0068, 14); { const m = at(0.3); P.brass.push(prism(0.0027, 0.006, [0, m[1] - 0.0106, m[2]], null, 8)); }
      P.blk.push(sU([[0.0055, -R + 0.002], [0.0275, -R + 0.002], [0.024, A[1] - 0.0068, 0.005], [0.009, A[1] - 0.0068, 0.005]], 0.0135, 0.0013, 0.0015)); for (const [p, w] of [[A, 0.0158], [C, 0.0312]]) { P.steel.push(prism(0.0034, w, p, [0, 0, HX], 12)); P.dark.push(prism(0.0017, w + 0.0006, p, [0, 0, HX], 6)); }
      P.poly.push(sU([[a - 0.005, q + 0.0088], [a - 0.004, T - 0.004, 0.003], [a + 0.01, T + 0.0006, 0.01], [z + 0.013, T + 0.0006, 0.004], [z + 0.015, q + 0.0088]], 0.026, 0.0028, 0.002, null, 0, 2)); P.rub.push(sU([[a + 0.014, T - 0.001], [a + 0.016, T + 0.0026], [z - 0.001, T + 0.0026], [z + 0.001, T - 0.001]], 0.0175, 0.0012, 0.002));
      qd(P, 0.0302, e - 0.0095, -0.004); padU(P, e, 0.0265, T, B - 0.002, 0.042, 3);
    },
    // the one-off: two tubes of carbon and a third falling away to the toe, held by three ribs milled out to a web; a saddle for the cheek
    // as thin as a leaf; burnt titanium where they are let in
    k_gale: (k, P) => {
      const L = k.L, B = k.B, T = k.T, r = Math.max(k.r, 0.0135), z = k.z0 - k.z, X0 = 0.0098, yt = T - 0.0095, e = L - 0.0115, y2 = -r * 0.62, y3 = B + 0.0145; k.bare = 1;
      P.blk.push(turnZ([[0.0004, 0.004 - z], [r + 0.0035, 0.004 - z], [r + 0.0045, 0.003 - z], [r + 0.0045, -0.002], [r + 0.003, -0.004], [0.0004, -0.004]].reverse(), 30));
      const at = (u) => y2 + (y3 - y2) * Math.max(0, Math.min(1, (u - 0.01) / (e - 0.02))), up = (u) => (u < 0.05 ? r * 0.35 + (yt - r * 0.35) * Math.pow(Math.max(0, u) / 0.05, 0.8) : yt);
      for (const s of [-1, 1]) { P.blk.push(tubeR([[s * X0, up(0), 0], [s * X0, up(0.018), 0.018], [s * X0, up(0.036), 0.036], [s * X0, yt, 0.056], [s * X0, yt, e + 0.001]], 0.0042, 10, false)); P.burn.push(heat(turnZ([[0.0004, -0.0135], [0.0052, -0.0135], [0.0062, -0.0122], [0.0062, 0.001], [0.0004, 0.001]], 16), 0, -0.0135).translate(s * X0, up(0.004), 0)); }
      P.blk.push(tubeR([[0, y2, -0.001], [0, y2 - 0.002, 0.012], [0, at(L * 0.35), L * 0.35], [0, at(L * 0.7), L * 0.7], [0, y3, e + 0.001]], 0.005, 12, true)); P.burn.push(heat(turnZ([[0.0004, -0.0145], [0.006, -0.0145], [0.0072, -0.013], [0.0072, 0.001], [0.0004, 0.001]], 18), 0, -0.0145).translate(0, y2 - 0.0005, 0));
      // (the braces between them: down from each of the two and up again, a sleeve about the tube wherever they meet)
      const sl = (y2 - y3) / (e - 0.03), top = [0.1, 0.39, 0.67, 0.94].map((q) => q * e), bot = [0.25, 0.53, 0.81].map((q) => q * e), rg = (p, l, R, sy) => P.steel.push(Geo.rod([p[0], p[1] + sy * l / 2, p[2] - l / 2], [p[0], p[1] - sy * l / 2, p[2] + l / 2], R, 14));
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const u of [top[i], top[i + 1]]) P.steel.push(Geo.rod([s * X0, up(u), u], [s * 0.0012, at(bot[i]), bot[i]], 0.0025, 8));
      for (const u of top) { for (const s of [-1, 1]) rg([s * X0, up(u), u], 0.0085, 0.0054, 0); P.steel.push(rb(X0 * 2, 0.0036, 0.0046, 0.001, 0, up(u) - 0.0005, -u)); } for (const u of bot) rg([0, at(u), u], 0.0125, 0.0067, sl);
      const sd = sec(arcRing(0.021, 0.0228, HX - 0.86, HX + 0.86, 12), -(e - 0.006), -0.052, 0.0004); sd.translate(0, T - 0.0225, 0); P.dam.push(sd);
      const y0 = T - 0.001, y1 = B + 0.001, hs = [rrect(0, y0 - 0.0255 - 0.006, 0.0125, 0.026, 0.0058, 4), fil([[-0.0066, y0 - 0.05], [0.0066, y0 - 0.05], [0.0042, y1 + 0.026], [-0.0042, y1 + 0.026]], 0.0035)]; P.steel.push(sec(fil([[-0.0165, y0], [0.0165, y0], [0.0165, y0 - 0.02, 0.012], [0.0115, y1 + 0.004, 0.012], [0.007, y1], [-0.007, y1], [-0.0115, y1 + 0.004, 0.012], [-0.0165, y0 - 0.02, 0.012]], 0.005), -L + 0.0062, -e + 0.002, 0.0009, y0 - y1 > 0.09 ? hs : [hs[0]]));
      for (const [y, h] of [[y0 - 0.0095, 0.014], [y1 + 0.012, 0.018]]) for (let i = 0; i < 3; i++) P.rub.push(rb(y > 0 ? 0.026 : 0.016, h / 3 - 0.0014, 0.0068, 0.0012, 0, y + (i - 1) * h / 3, -L + 0.0034)); for (const s of [-1, 1]) P.brass.push(prism(0.0026, 0.0012, [s * X0, yt, L - 0.0056], [HX, 0, 0], 10));
    },
  };
  // the gun's own stock with its comb cut free and lifted on two posts, a wheel in the side to hold them. O: its outline [forward, height]
  const chain = (p, f0, f1) => chain1(p, f0, f1) || chain1(p.slice().reverse(), f0, f1), chain1 = (p, f0, f1) => {
    const top = (f) => { let b = null; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; if ((a[0] - f) * (c[0] - f) > 0 || a[0] === c[0]) continue; const y = a[1] + (c[1] - a[1]) * (f - a[0]) / (c[0] - a[0]); if (!b || y > b[0]) b = [y, i]; } return b; };
    const A = top(f0), C = top(f1), n = p.length, mid = []; let up = A[1] !== C[1], i = A[1]; if (!up && p[i][0] < p[(i + 1) % n][0]) return null; if (up) { let ok = true; for (i = (A[1] + 1) % n; ; i = (i + 1) % n) { if (p[i][0] > f0 || p[i][0] < f1) { ok = false; break; } mid.push(p[i]); if (i === C[1]) break; } if (!ok) return null; }
    const lo = []; for (i = (C[1] + 1) % n; ; i = (i + 1) % n) { lo.push(p[i]); if (i === A[1]) break; } return { y0: A[0], y1: C[0], mid, lo };
  };
  const cheekU = (O, P, UP) => {
    const p = O.p, f1 = Math.min(...p.map((q) => q[0])), fa = f1 + 0.026, fb = Math.min(fa + 0.14, O.f0 - 0.004), c = chain(p, fb, fa); if (!c) return false;
    const d = O.d, h = 0.0085, w = O.w, g = 0.0012;
    P.own.push(side(c.lo.concat([[fb, c.y0], [fb, c.y0 - d + 0.002], [fb - 0.002, c.y0 - d], [fa + 0.002, c.y1 - d], [fa, c.y1 - d + 0.002], [fa, c.y1]]), w, O.c, O.H, 0, 2));
    UP.own.push(side(fil([[fb - g, c.y0 - 0.0015 + h], ...c.mid.map((q) => [q[0], q[1] + h]), [fa + g, c.y1 - 0.0015 + h], [fa + g, c.y1 - d + g + h], [fb - g, c.y0 - d + g + h]], 0.004), w - 0.0016, Math.min(O.c, d * 0.42), null, 0, 2));
    const yt = (f) => c.y0 + (c.y1 - c.y0) * (fb - f) / (fb - fa), a = Math.atan2(c.y0 - c.y1, fb - fa), L = fb - fa, m = (fa + fb) / 2; UP.rub.push(rb(w - 0.017, 0.004, L - 0.02, 0.0018, 0, yt(m) + h + 0.0002, m, [a, 0, 0]));
    for (const f of [fa + L * 0.2, fb - L * 0.2]) { UP.steel.push(prism(0.0042, h + 0.008, [0, yt(f) - d + h / 2, -f], null, 14)); P.blk.push(prism(0.0068, 0.003, [0, yt(f) - d + 0.0006, -f], null, 14)); }
    P.blk.push(rb(w - 0.012, 0.0012, L - 0.012, 0.0004, 0, yt(m) - d + 0.0004, m, [a, 0, 0]));
    const y = yt(fa + L * 0.09) - d - 0.0125; P.blk.push(prism(0.0088, 0.0022, [w / 2 + 0.0004, y, -(fa + L * 0.09)], [0, 0, HX], 20)); wheelU(P, w / 2 + 0.0012, -(fa + L * 0.09), y, 0.0074, 0.0056, 'steel'); P.dark.push(prism(0.0026, 0.0012, [w / 2 + 0.0068, y, -(fa + L * 0.09)], [0, 0, HX], 6)); return true;
  };
  // where a stock is let in: a plate bolted over the back of the gun and a ring that holds the tube
  const seatU = (k, P, kind, own) => {
    const z = k.z0 - k.z;
    if (k.pl) {
      const [w, h, y0] = k.pl, y = y0 - k.y; P.blk.push(sec(rrect(0, y, w, h, Math.min(0.01, w * 0.24), 4), -z - 0.0085, -z + 0.0015, 0.0014)); const X = w / 2 - 0.0066, Y = h / 2 - 0.0066;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const q = [sx * X, y + sy * Y, z + 0.0088]; if (Math.hypot(q[0], q[1]) < k.r + 0.0068) continue; P.steel.push(prism(0.0032, 0.002, q, [HX, 0, 0], 12)); P.dark.push(prism(0.0017, 0.0024, q, [HX, 0, 0], 6)); }
      if (!k.bare) P.steel.push(sec(gear(k.r + 0.0032, k.r + 0.0052, 12, 0.6), -z - 0.0155, -z - 0.0075, 0.0008));
    }
    if (k.half && own) { const o = own.p.filter((q) => q[0] > k.half + 0.004), c = chain(own.p, 1e-9 + k.half + 0.02, k.half); const lowY = (f) => { let b = 9; for (let i = 0; i < own.p.length; i++) { const a = own.p[i], d = own.p[(i + 1) % own.p.length]; if ((a[0] - f) * (d[0] - f) > 0 || a[0] === d[0]) continue; b = Math.min(b, a[1] + (d[1] - a[1]) * (f - a[0]) / (d[0] - a[0])); } return b; }; P.own.push(side(o.concat([[k.half, lowY(k.half)], [k.half, c.y1]]).map((q) => [q[0] + k.z, q[1] - k.y]), own.w, own.c, null, 0, 2)); }
    if (k.grip) {
      const Y = -k.y; P.poly.push(side(fil([[-0.075, -0.02], [-0.0825, -0.05, 0.012], [-0.0905, -0.08, 0.02], [-0.1, -0.109], [-0.1345, -0.113], [-0.1295, -0.07, 0.02], [-0.1335, -0.043, 0.012], [-0.142, -0.026, 0.01], [-0.142, -0.016], [-0.1, -0.016]], 0.004).map((q) => [q[0] + k.z, q[1] + Y]), 0.0365, 0.009, null, 0, 3));
      for (const s of [-1, 1]) for (let i = 0; i < 7; i++) P.dark.push(rb(0.0008, 0.0011, 0.021, 0.0003, s * 0.0182, -0.05 - i * 0.0062 + Y, -0.1055 - i * 0.0016 + k.z, [0.1, 0, 0])); P.poly.push(side(fil([[-0.0985, -0.106], [-0.1355, -0.1105], [-0.1355, -0.1155], [-0.0975, -0.1115]], 0.0015).map((q) => [q[0] + k.z, q[1] + Y]), 0.035, 0.0018));
      P.blk.push(side(fil([[-0.119, 0.031], [-0.141, 0.0295], [-0.1505, 0.025], [-0.1505, -0.0165], [-0.143, -0.0225], [-0.119, -0.0225]], 0.004).map((q) => [q[0] + k.z, q[1] + Y]), 0.042, 0.004, null, 0, 2)); scr(P, -0.0212, -0.043 + 0.0055, 0.019 + Y, 0.0036); scr(P, -0.0212, -0.043 + 0.0055, -0.012 + Y, 0.0036);
      if (!k.bare) P.steel.push(sec(gear(k.r + 0.0032, k.r + 0.0052, 12, 0.6), 0.0075, 0.021, 0.0008));
    }
    if (k.heel) {
      // (a band about the heel of the grip, screwed up at the back; the frame rises from it behind the hand)
      const h = k.heel.map((q) => [q[0] + k.z, q[1] - k.y]), w = k.hw, cx = (h[2][0] + h[3][0]) / 2, G0 = (d) => [[h[0][0] + d, h[0][1]], [h[1][0] + d, h[1][1]], [h[2][0] - d, h[2][1]], [h[3][0] - d, h[3][1]]]; P.blk.push(side(fil(G0(0.0034), 0.003), w + 0.0052, 0.0024, null, 0, 2)); for (const s of [-1, 1]) P.steel.push(side(fil(G0(-0.007), 0.003), 0.0012, 0.0003, null, s * (w / 2 + 0.0028)));
      const bx = -h[2][0], by = (h[2][1] + h[3][1]) / 2, N = [[bx - 0.004, by + 0.0085], [bx + 0.01, by + 0.0095, 0.012], [z - 0.026, -0.014, 0.014], [z - 0.014, 0.0105, 0.01], [0.004, 0.0105], [0.004, -0.0105], [-0.012, -0.0115, 0.012], [bx + 0.026, by - 0.009, 0.014], [bx - 0.004, by - 0.0095]]; P.blk.push(sU(N, 0.0135, 0.0024, 0.003, null, 0, 2));
      two(P.metal, [[bx + 0.012, by + 0.0035], [bx + 0.0205, by - 0.0035], [-0.012, -0.0075], [z - 0.0215, -0.0085]], 0.0146, 0.0016, 0.0004, 0.003); scr(P, -(w / 2 + 0.0034), bx - 0.006, by, 0.0028);
      if (!k.bare) P.steel.push(sec(gear(k.r + 0.0026, k.r + 0.0042, 12, 0.6), -0.0045, 0.003, 0.0008));
    }
  };
  // a gun's stock: { cut: what of its own goes, list, up: what stands above its own (weapons.js: not to be seen while aiming; or, sink: let down so far then), y, z }
  const butts = new Map();
  X.butt = function (kind, id) {
    const K = KT[kind]; if (!K || !(SB[id] || id === 'k_cheek')) return null; const key = kind + '|' + id; if (butts.has(key)) return butts.get(key);
    const k = Object.assign({}, K), own = KO[kind] || (kind === 'burst' || kind === 'dmr' ? KO.rifle : null), P = noP(), UP = noP(), D = { cut: ['butt', 'pad'], y: k.y, z: k.z };
    if (id === 'k_cheek' && own && cheekU(own, P, UP)) { D.cut = ['butt']; D.y = D.z = 0; D.sink = 0.0085; }
    else {
      if (id === 'k_cheek') {
        // (a gun without a stock: a plain one with its comb lifted)
        const e = k.L - 0.013, O = { p: [[-0.0, k.T - 0.006], [-0.012, k.T], [-e, k.T], [-e, k.B], [-e + 0.022, k.B - 0.002], [-k.L * 0.45, -k.r - 0.022], [-0.024, -k.r - 0.0055], [-0.0, -k.r - 0.004]], w: k.r * 2 + 0.0085, c: 0.0055, H: [fil([[-k.L * 0.5, -k.r - 0.008], [-e + 0.018, -k.r - 0.008], [-e + 0.018, k.B + 0.018], [-e + 0.024, k.B + 0.018]], 0.005)], d: k.T - k.r - 0.001, f0: -0.012 };
        tubeU(P, k, 0.03); cheekU(O, P, UP); P.poly.push(...P.own.splice(0)); UP.poly.push(...UP.own.splice(0)); padU(P, e, 0.013, k.T + 0.0004, k.B - 0.002, O.w + 0.0004); qd(P, O.w, e - 0.012, -k.r * 0.4);
      } else SB[id](k, P, UP);
      seatU(k, P, kind, own); if (k.bare && k.own) D.cut.push('tube'); D.all = !own && !k.own;
    }
    D.list = pack(P); D.up = pack(UP); butts.set(key, D); return D;
  };
  // the gun's own shape without the pieces marked so, and one mark's pieces alone (null: it has none)
  const cuts = new WeakMap();
  X.cut = function (g, marks, only) {
    const T = g.userData.tags; if (!T || !T.some((t) => marks.includes(t[0]))) return only ? null : g;
    let c = cuts.get(g); if (!c) cuts.set(g, (c = {})); const key = (only ? '+' : '-') + marks.join(); if (c[key] !== undefined) return c[key];
    const n = g.attributes.position.count, keep = new Uint8Array(n).fill(only ? 0 : 1); for (const [t, o, k] of T) if (marks.includes(t)) keep.fill(only ? 1 : 0, o, o + k);
    let m = 0; for (let i = 0; i < n; i++) m += keep[i]; if (!m) return (c[key] = null);
    const out = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) { const s = g.attributes[a], q = s.itemSize, d = new Float32Array(m * q); let j = 0; for (let i = 0; i < n; i++) if (keep[i]) { for (let u = 0; u < q; u++) d[j * q + u] = s.array[i * q + u]; j++; } out.setAttribute(a, new THREE.BufferAttribute(d, q)); }
    // (what is marked in what is left stays so: it may be cut again)
    out.userData.tags = T.filter((t) => keep[t[1]]).map(([t, o, k]) => { let j = 0; for (let i = 0; i < o; i++) j += keep[i]; return [t, j, k]; });
    out.computeBoundingSphere(); return (c[key] = out);
  };
  // (what lies on the ground is one of these taken off its gun: in the few materials it has there)
  const FLOOR = { supp: [0.021, 0.0046], supp2: [0.0245, 0.0046], comp: [0.0165, 0.0046], brake: [0.0175, 0.0046], flash: [0.0165, 0.0046], amp: [0.0175, 0.0046], choke: [0.015, 0.0095], duck: [0.015, 0.0095], nozzle: [0.034, 0.024] }, AS = { blk: 'dark', burn: 'steel', dam: 'dark', brass: 'glow' };
  for (const id in FLOOR) ATT[id] = () => { const P = noP(), q = {}; MZ[id](FLOOR[id][0], { b: FLOOR[id][1] }, P); for (const m in P) (q[AS[m] || m] = q[AS[m] || m] || []).push(...P[m]); return pack(q); };
  // a bayonet under the muzzle: a blade with a ridge, a ring about the barrel
  ATT.bayonet = (r) => { const b = straight([[0.0, 0.011, 0.011, 0.0046], [0.12, 0.0105, 0.0105, 0.0042], [0.17, 0.007, 0.007, 0.003]], [0.2, 0]); b.rotateX(-HX); b.translate(0, -0.03, 0.05); return [aq('blade', b), aq('dark', [rb(0.012, 0.02, 0.05, 0.003, 0, -0.03, -0.075), new THREE.TorusGeometry(r + 0.005, 0.004, 5, 14).translate(0, 0, 0.04)])]; };
  // ---- magazines, and what is in them. X.magParts(kind of gun, kind of magazine, kind of round) gives lists of parts { g, m } about the
  // place the gun's own magazine sits at (forward is -z). m: a name of weapons.js's table, or '#colour,metalness,roughness' ----
  (() => {
  const COP = '#7e5440,.85,.4', LEAD = '#5f6166,.55,.62', BRS = '#94713c,.95,.38', TUNG = '#4b4f56,.92,.34', NICK = '#a9a89f,.92,.3', SILV = '#c9c8c0,1,.24', INK = '#141519,.35,.5', HOTR = '#96221a,.25,.42', STLP = '#83868c,.92,.24';
  const bag = () => {
    const o = {}; let put = (g) => g;
    const b = { add: (m, ...gs) => { for (const l of gs) for (const g of Array.isArray(l) ? l : [l]) if (g) (o[m] = o[m] || []).push(put(g)); return b; },
      in: (p, r, fn) => { const was = put; put = (g) => was(Geo.xf(g, p, r)); fn(); put = was; return b; },
      done: (k) => Object.keys(o).map((m) => ({ g: boxUV(Geo.merge(o[m]), k || 5), m })) };
    return b;
  };
  // a shape without those of its faces that are never seen: hid(the three corners' places, the way it faces), true: it goes
  const seen = (g0, hid) => {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position.array, keep = [], o = new THREE.BufferGeometry();
    for (let i = 0; i < p.length; i += 9) { const q = p.slice(i, i + 9), u = [q[3] - q[0], q[4] - q[1], q[5] - q[2]], v = [q[6] - q[0], q[7] - q[1], q[8] - q[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; if (!hid(q, n.map((k) => k / l))) keep.push(i / 9); }
    for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], w = a.itemSize * 3, r = new Float32Array(keep.length * w); keep.forEach((t, i) => r.set(a.array.subarray(t * w, t * w + w), i * w)); o.setAttribute(k, new THREE.BufferAttribute(r, a.itemSize)); }
    return o;
  };
  // turned about the bore: [radius, forward]; an edge sharper than some forty degrees stays an edge. a0 to a1: only that much of the way
  // round (0 is up, a quarter turn is the right)
  const turn = (pts, seg, a0, a1) => {
    if (a0 === undefined) { a0 = 0; a1 = TAU; } const P = [], N = [], U = [], ns = [];
    for (let i = 0; i + 1 < pts.length; i++) { const dr = pts[i + 1][0] - pts[i][0], df = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, df) || 1; ns.push([df / l, -dr / l]); }
    const nAt = (i, j) => { const a = ns[i], b = ns[j]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.76) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    const v = (p, n, a) => { const s = Math.sin(a), c = Math.cos(a); P.push(p[0] * s, p[0] * c, -p[1]); N.push(n[0] * s, n[0] * c, -n[1]); U.push(0, 0); };
    for (let i = 0; i + 1 < pts.length; i++) {
      const A = pts[i], B = pts[i + 1], na = nAt(i, i - 1), nb = nAt(i, i + 1);
      for (let k = 0; k < seg; k++) { const t = a0 + (a1 - a0) * k / seg, u = a0 + (a1 - a0) * (k + 1) / seg; if (A[0] > 1e-6) { v(A, na, t); v(A, na, u); v(B, nb, t); } if (B[0] > 1e-6) { v(A, na, u); v(B, nb, u); v(B, nb, t); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
  };
  // a small raised bar: w along, h across, t high (its foot at the origin, its top drawn in), standing up +y
  const bar = (w, h, t, p, q) => { const k = 0.62, x = w / 2, z = h / 2, X1 = x - z * (1 - k), Z1 = z * k, v = [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z], [-X1, t, Z1], [X1, t, Z1], [X1, t, -Z1], [-X1, t, -Z1]], P = []; for (const f of [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) for (const i of [0, 1, 2, 0, 2, 3]) P.push(...v[f[i]]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); return Geo.xf(g, p, q); };
  // a round's nose by its kind: pieces, each of a stuff of its own; radii in the neck's, lengths in the plain nose's
  const NOSE = {
    ball: [[COP, [[1, 0], [1, 0.22], [0.9, 0.5], [0.66, 0.76], [0.36, 0.93], [0, 1]]]],
    a_hollow: [[COP, [[1, 0], [1, 0.32], [0.94, 0.54], [0.8, 0.76], [0.7, 0.8]]], [INK, [[0.7, 0.8], [0.52, 0.74], [0.34, 0.5], [0, 0.46]]]],
    a_ap: [[COP, [[1, 0], [1, 0.3], [0.95, 0.42]]], [INK, [[0.96, 0.42], [0.8, 0.64], [0.5, 0.86], [0.18, 1.02], [0, 1.04]]]],
    a_reduced: [[LEAD, [[1, 0], [1, 0.3], [0.9, 0.38], [0.6, 0.38], [0.5, 0.32], [0, 0.32]]]],
    a_match: [['#a8763c,.95,.22', [[1, 0], [1, 0.2], [0.92, 0.46], [0.72, 0.74], [0.42, 0.98], [0.2, 1.12]]], ['#2c4436,.1,.4', [[0.2, 1.12], [0.08, 1.26], [0, 1.27]]]],
    a_toxic: [[COP, [[1, 0], [1, 0.34]]], ['#3f4f26,.15,.5', [[1.02, 0.34], [0.92, 0.54], [0.66, 0.79], [0.32, 0.97], [0, 1.02]]]],
    a_sabot: [['#b0ab9a,.05,.6', [[1, 0], [1.03, 0.5], [0.9, 0.57], [0.4, 0.55]]], [TUNG, [[0.36, 0.55], [0.34, 0.8], [0.16, 1.16], [0, 1.22]]]],
    a_explo: [['#3b3d42,.7,.45', [[1, 0], [1, 0.4]]], ['#7a1d18,.2,.5', [[1.03, 0.4], [1.03, 0.58], [0.86, 0.74], [0.6, 0.75]]], [BRS, [[0.6, 0.75], [0.56, 0.92], [0.3, 1], [0, 1]]]],
    a_rico: [[STLP, [[0.8, 0], [0.8, 0.12], [0.96, 0.3], [1, 0.5], [0.9, 0.74], [0.62, 0.93], [0, 1.03]]]],
    a_silver: [[SILV, [[1, 0], [1, 0.26], [0.95, 0.5], [0.8, 0.74], [0.52, 0.93], [0, 1.02]]]],
    a_slug: [[LEAD, [[1, 0], [1, 0.4], [0.8, 0.8], [0.4, 1], [0, 1.02]]]],
    a_pierce: [[TUNG, [[0.66, 0], [0.66, 0.3], [0.52, 0.75], [0.26, 1.2], [0, 1.55]]]],
    a_bleed: [[COP, [[1, 0], [1, 0.3], [0.92, 0.48]]], ['#5e1f1a,.2,.5', [[0.92, 0.48], [0.72, 0.52], [0.72, 0.6], [0.86, 0.62]]], [COP, [[0.86, 0.62], [0.6, 0.86], [0.34, 0.88], [0, 0.72]]]],
    a_hardcore: [['#2a2d34,.92,.28', [[1, 0], [1, 0.3], [0.9, 0.33], [0.9, 0.4], [1, 0.43], [0.92, 0.66], [0.66, 0.9], [0.4, 1], [0, 1]]]],
    a_drill: [['#6d7076,.92,.34', [[1, 0], [1, 0.3], [0.7, 0.42], [0.88, 0.45], [0.56, 0.62], [0.7, 0.65], [0.38, 0.84], [0.48, 0.87], [0.1, 1.16], [0, 1.18]]]],
    a_tracer: [[COP, [[1, 0], [1, 0.36], [0.95, 0.46]]], ['#9c3d14,.1,.48', [[0.97, 0.46], [0.68, 0.76], [0.37, 0.94], [0, 1.02]]]],
    a_hunter: [[COP, [[1, 0], [1, 0.34], [0.97, 0.42]]], [LEAD, [[0.94, 0.42], [0.88, 0.62], [0.68, 0.81], [0.36, 0.92], [0, 0.94]]]],
    a_prox: [['#c2bca9,.03,.42', [[1, 0], [0, 1]]], ['#46525e,.45,.5', [[1, 0], [0, 1]]]],
    // (the last rounds of 強装マガジン)
    hot: [[COP, [[1, 0], [1, 0.2]]], [HOTR, [[1.03, 0.2], [0.96, 0.5], [0.72, 0.8], [0.4, 0.98], [0, 1.06]]]],
    a_chain: [[STLP, [[1, 0], [1, 0.42], [0.8, 0.68], [0.42, 0.82], [0, 0.84]]]],
    a_soul: [['#b3a582,.02,.62', [[1, 0], [1, 0.2], [0.9, 0.5], [0.62, 0.82], [0.25, 1.04], [0, 1.06]]]],
  };
  const CASE = { hot: '#33302f,.75,.38', a_hardcore: '#25262a,.6,.42', a_soul: '#1c1b20,.4,.4', a_silver: NICK, a_rico: NICK, a_ap: '#8f6c34,.9,.4', a_match: '#b88a42,.95,.26', a_chain: '#54585f,.85,.36' };
  // (a shotgun's: the colour of the hull, and whether a slug's nose stands out of its mouth)
  const HULL = { ball: ['#561a15'], hot: ['#8a1a13', 1], a_hollow: ['#6e4a22'], a_ap: ['#23272d', 1], a_reduced: ['#6f6b58'], a_match: ['#22364a'], a_toxic: ['#39482a'], a_sabot: ['#77766c', 1], a_explo: ['#5c1a15', 1], a_rico: ['#2f3f4a', 1], a_silver: ['#8b8a83', 1], a_slug: ['#5e2a1e', 1], a_pierce: ['#2b2b33', 1], a_bleed: ['#431719'], a_hardcore: ['#17181b', 1], a_drill: ['#4a4640', 1], a_tracer: ['#7e3414'], a_hunter: ['#36442e', 1], a_chain: ['#2a2f36', 1], a_soul: ['#1d1c20', 1] };
  // the rounds: r the case's radius, cl its length, nr the neck's radius (or none: a straight case), bl the plain nose's length
  const RND = { rifle: { r: 0.0056, cl: 0.0415, nr: 0.0033, bl: 0.02 }, bolt: { r: 0.0064, cl: 0.0455, nr: 0.0042, bl: 0.0195 }, pistol: { r: 0.0045, cl: 0.0185, bl: 0.0105 }, revo: { r: 0.0055, cl: 0.03, bl: 0.013 }, shell: { r: 0.0104, cl: 0.06, bl: 0.009, hull: 1 }, nade: { r: 0.0185, cl: 0.04, bl: 0.044, nade: 1 }, rkt: { r: 0.0142, cl: 0.047, bl: 0.031, nade: 1 } };
  const oal = (K) => K.cl + K.bl;
  // one round, its base at the origin, its nose forward. seg: how many faces about it; a0, a1 as in turn; from: how much of its foot is out of sight
  const roundIn = (b, K, am, seg, a0, a1, from) => {
    const id = am && NOSE[am] ? am : 'ball', T = NOSE[id], r = K.r, cl = K.cl, C = K === RND.slug ? '#6b6f76,.92,.3' : CASE[id] || BRS, tz = (p) => turn(p, seg, a0, a1), hd = [[0, 0.0004], [r * 0.36, 0.0004], [r * 0.42, 0], [r * 0.98, 0], [r * 0.98, r * 0.2], [r * 0.82, r * 0.3], [r * 0.82, r * 0.44], [r, r * 0.6]];
    if (K.hull) {
      const H = HULL[id], bh = 0.0135, m = H[0] + ',.02,.5'; b.add(id === 'a_hardcore' || id === 'a_soul' ? '#3a3a3e,.8,.4' : BRS, tz((from ? [] : [[0, 0.0005], [r * 0.3, 0.0005], [r * 0.34, 0], [r * 1.06, 0], [r * 1.06, 0.0016]]).concat([[r * 1.01, 0.0018], [r * 1.01, bh]])));
      b.add(m, tz([[r * 0.985, bh], [r * 0.985, cl - 0.0012], [r * 0.9, cl], [r * 0.74, cl], [r * 0.7, cl - 0.0016]].concat(H[1] ? [] : [[0, cl - 0.003]])));
      if (H[1]) for (const q of T) b.add(q[0], tz(q[1].map((p) => [p[0] * r * 0.72, cl - 0.002 + p[1] * K.bl])));
      return;
    }
    if (K.nade) {
      b.add('alu', tz([[0, 0.0006], [r * 0.3, 0.0006], [r * 0.32, 0], [r * 1.03, 0], [r * 1.03, 0.0026], [r * 0.93, 0.003], [r * 0.93, 0.0046], [r, 0.0052], [r, cl]])); const w = id === 'ball' ? '#86703a,.5,.5' : T[T.length - 1][0], q = T.length > 1 ? T[0][0] : null, o = [[1, 0.02], [0.985, 0.35], [0.9, 0.62], [0.72, 0.84], [0.44, 0.97]];
      b.add('#3f4436,.35,.55', tz([[r * 0.98, cl], [r * 0.98, cl + K.bl * 0.2]])); b.add(BRS, tz([[r * 1.015, cl + 0.002], [r * 1.015, cl + 0.005]].concat([[r * 0.98, cl + 0.0052]])));
      b.add(w, tz([[r * 0.98, cl + K.bl * 0.2]].concat(o.slice(1).map((p) => [p[0] * r, cl + p[1] * K.bl])))); if (id === 'a_prox') { const y = cl + K.bl; b.add(INK, tz([[r * 0.93, y - K.bl * 0.5], [r * 0.95, y - K.bl * 0.49], [r * 0.93, y - K.bl * 0.37], [r * 0.88, y - K.bl * 0.36]])); b.add(BRS, tz([[r * 0.66, y - K.bl * 0.13], [r * 0.7, y - K.bl * 0.12], [r * 0.66, y - K.bl * 0.02], [r * 0.6, y]])); b.add(q, tz([[r * 0.6, y - K.bl * 0.02], [r * 0.61, y + K.bl * 0.1], [r * 0.53, y + K.bl * 0.27], [r * 0.34, y + K.bl * 0.4], [0, y + K.bl * 0.45]])); return; }
      b.add(q || 'alu', tz([[r * 0.44, cl + K.bl * 0.97], [r * 0.4, cl + K.bl * 1.05], [r * 0.2, cl + K.bl * 1.08], [0, cl + K.bl * 1.08]]));
      return;
    }
    if (K.nail) { const h = T[T.length - 1][0], q = r * 0.42; b.add('steel', tz((from ? [[q, from]] : [[0, 0], [r * 0.94, 0], [r * 0.94, 0.0012], [q, 0.0018]]).concat([[q, cl]]))); b.add(id === 'ball' ? 'steel' : h, tz([[q, cl], [q, cl + 0.001], [0, cl + K.bl]])); return; }
    const nr = K.nr || r * 0.94; b.add(C, tz((from ? [[r, Math.max(from, r * 0.6)]] : hd).concat(K.nr ? [[r * 0.94, cl * 0.72], [nr * 1.06, cl * 0.84], [nr * 1.06, cl]] : [[r * 0.99, cl]], [[nr * 0.98, cl]])));
    for (const q of T) b.add(q[0], tz(q[1].map((p) => [p[0] * nr, cl + p[1] * K.bl])));
    if (id === 'a_chain') b.add(STLP, new THREE.TorusGeometry(nr * 0.6, nr * 0.2, 4, 8).rotateY(HX).translate(0, 0, -(cl + K.bl * 1.0)));
  };
  // ---- a box magazine: its middle line starts at [f, h], runs down L at the slant th, bent by k to the metre; d deep, w wide; out: how far
  // down that line it leaves the gun ----
  const lineAt = (S, s) => { const k = S.k || 1e-6, a = S.th + k * s; return { f: S.f + (Math.cos(S.th) - Math.cos(a)) / k, h: S.h - (Math.sin(a) - Math.sin(S.th)) / k, th: a }; };
  // (a piece of its side, from s0 to s1 along it, from a to b across it in shares of its depth)
  const strip = (S, s0, s1, a, b) => { const p = [], q = [], n = S.k ? Math.max(1, Math.ceil((s1 - s0) / 0.02)) : 1; for (let i = 0; i <= n; i++) { const c = lineAt(S, s0 + (s1 - s0) * i / n), x = Math.cos(c.th), y = Math.sin(c.th); p.push([c.f + x * a * S.d, c.h + y * a * S.d]); q.unshift([c.f + x * b * S.d, c.h + y * b * S.d]); } return p.concat(q); };
  const inLine = (b, S, s, fn, da) => { const c = lineAt(S, s), a = (da || 0) * S.d; return b.in([0, c.h + Math.sin(c.th) * a, -(c.f + Math.cos(c.th) * a)], [c.th, 0, 0], fn); };
  const rowIn = (b, S, s0, s1, am, face) => {
    const K = RND[S.rnd], two = S.w > K.r * 3.1, p = K.r * 2.04, x = two ? S.w / 2 - 0.0017 - K.r : 0, n = Math.max(1, Math.floor((s1 - s0) / p)), e = (s1 - s0 - n * p) / 2;
    for (const sd of two ? face ? [face] : [1, -1] : [0]) for (let i = 0; i < n; i++) inLine(b, S, s0 + e + (i + (sd < 0 ? 0.5 : 0.25) + (two ? 0 : 0.25)) * p, () => b.in([sd * x, 0, oal(K) / 2 + 0.001], null, () => (two ? roundIn(b, K, am, 5, sd > 0 ? -0.2 : Math.PI - 0.2, sd > 0 ? Math.PI + 0.2 : TAU + 0.2, S.d * 0.16) : roundIn(b, K, am, 10, undefined, undefined, S.d * 0.12))));
  };
  // its body from s0 to s1: a core, over it a skin with grooves pressed in; with rounds: windows cut through both, bars between
  const stickIn = (b, S, s0, s1, am, o) => {
    o = o || {}; if (S.lit && s1 - S.out > 0.045) am = am || 'ball'; const m = o.m || 'metal', a = Math.max(s0 + 0.004, S.out + 0.005), z = s1 - 0.007, L = z - a, wins = [];
    if (am && L > 0.02) { const n = L > 0.15 ? 3 : L > 0.055 ? 2 : 1, bar = 0.006, w = (L - bar * (n - 1)) / n; for (let i = 0; i < n; i++) wins.push([a + i * (w + bar), a + i * (w + bar) + w]); }
    const hole = wins.map((q) => strip(S, q[0], q[1], -0.24, 0.41)), gr = [];
    if (!wins.length && L > 0.012) { if (o.ribs) for (let s = a; s < z - 0.003; s += 0.0092) gr.push(strip(S, s, s + 0.0034, -0.34, 0.36)); else { gr.push(strip(S, a, z, -0.3, -0.21), strip(S, a, z, -0.06, 0.03), strip(S, a, z, 0.2, 0.29)); } } else if (L > 0.012) gr.push(strip(S, a, z, -0.4, -0.33));
    b.add(m, side(strip(S, s0, s1, -0.488, 0.488), S.w - 0.0022, 0.0012, hole), side(strip(S, s0, s1, -0.5, 0.5), S.w, 0.0016, hole.concat(gr)));
    if (wins.length) { if (S.w > RND[S.rnd].r * 3.1) b.add(S.lit ? 'lit' : 'void', side(strip(S, wins[0][0] - 0.002, wins[wins.length - 1][1] + 0.002, -0.27, 0.44), S.lit ? 0.009 : 0.0016, 0)); rowIn(b, S, wins[0][0], wins[wins.length - 1][1], am, o.face); }
    return wins;
  };
  // the plate it stands on: a lip before, a catch in its middle
  const footIn = (b, S, s1, o) => { o = o || {}; const t = o.t || 0.0085, e = o.e || 0.0018; b.add(o.m || 'blk', side(strip(S, s1 - 0.003, s1 + t - 0.003, -0.5 - 0.02, 0.5 + 0.045), S.w + e * 2, 0.0018)); if (!o.bare) inLine(b, S, s1 + t - 0.0032, () => b.add('stl', rb(S.w * 0.34, 0.0012, S.w * 0.34, 0.0004, 0, -0.0002, 0))); };
  // what is seen of it from above, out of the gun: the lips and the round between them
  const lipsIn = (b, S, s0, am) => { const K = RND[S.rnd]; inLine(b, S, s0, () => { for (const sx of [-1, 1]) b.add('metal', rb(S.w * 0.2, 0.004, S.d * 0.5, 0.0012, sx * S.w * 0.4, 0.001, -S.d * 0.2)); b.in([0, 0.0015, oal(K) / 2], null, () => roundIn(b, K, am, 8)); }); };
  // ---- a drum, its axis along the bore: R its radius, W its length. Rounds stand in a ring within: their feet show through the slots of
  // its back plate, their sides through the ports left and right. clock: a train of wheels behind glass in place of the back plate's web ----
  const gearG = (r, n, t, f, hole, ph) => { const p = [], h = Math.min(0.0022, r * 0.18); for (let i = 0; i < n; i++) for (const [q, d] of [[-0.3, 0], [-0.16, h], [0.16, h], [0.3, 0]]) { const a = (i + q) / n * TAU + (ph || 0); p.push([Math.cos(a) * (r - h / 2 + d), Math.sin(a) * (r - h / 2 + d)]); } const hs = hole ? [circle(0, 0, hole, 10)] : []; if (r > 0.012) for (let i = 0; i < 5; i++) hs.push(circle(Math.cos(i * TAU / 5) * r * 0.55, Math.sin(i * TAU / 5) * r * 0.55, r * 0.2, 8)); return ext(p, t, 0, hs).translate(0, 0, -f); };
  const drumIn = (b, S, R, W, am, o) => {
    o = o || {}; const K = RND[S.rnd], rr = R - 0.0032 - K.r * 1.05, n = Math.floor(TAU * rr / (K.r * 2.06)), clock = o.clock, m = o.m || 'metal', rim = o.rim || 'blk', B = -W / 2, F = W / 2, ro = R - K.r * 2.3, ports = o.ports || [[-0.62, 0.3], [Math.PI - 0.3, Math.PI + 0.62]];
    // the wall between its ports, ribbed along; bands at both ends
    const cuts = ports.slice().sort((p, q) => p[0] - q[0]); for (let i = 0; i < cuts.length; i++) { const a0 = cuts[i][1], a1 = i + 1 < cuts.length ? cuts[i + 1][0] : cuts[0][0] + TAU, N = Math.max(3, Math.ceil((a1 - a0) / 0.26)); b.add(m, sec(arcRing(R - 0.0026, R, a0, a1, N), B + 0.004, F - 0.004, 0.0006)); for (let a = a0 + 0.24; a < a1 - 0.16; a += 0.3) if (!o.top || Math.sin(a) < 0.6) b.add(m, bar(W - 0.019, 0.0042, 0.0022, null, [0, HX, 0]).applyMatrix4(new THREE.Matrix4().makeRotationZ(a - HX).multiply(new THREE.Matrix4().makeTranslation(0, R - 0.0006, 0)))); }
    for (const [f0, f1] of [[B, B + 0.0075], [F - 0.0075, F]]) b.add(rim, turn([[R - 0.004, f0], [R + 0.0008, f0], [R + 0.002, f0 + 0.0012], [R + 0.002, f1 - 0.0012], [R + 0.0008, f1], [R - 0.003, f1]], 26));
    b.add(S.lit ? 'lit' : 'void', turn([[ro, B + 0.003], [ro, F - 0.003]], 18));
    // the front plate: dished, ribs out from the hub, four screws
    b.add(m, turn([[R - 0.003, F - 0.0025], [R * 0.86, F - 0.0012], [R * 0.8, F - 0.0042], [R * 0.36, F - 0.0042], [R * 0.32, F + 0.0004], [R * 0.2, F + 0.0012], [0, F + 0.0012]], 22)); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; b.add(m, Geo.xf(bar(R * 0.48, 0.0046, 0.0036, null, [-HX, 0, 0]), [Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, -(F - 0.0048)], [0, 0, a])); }
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * HX; b.add('stl', Geo.xf(turn([[0.0022, 0], [0.0022, 0.0011], [0.0009, 0.0011], [0.0009, 0.0004], [0, 0.0004]], 8), [Math.cos(a) * R * 0.83, Math.sin(a) * R * 0.83, -(F - 0.0012)])); }
    // the back plate, with slots over the feet of the rounds
    const sl = clock ? [] : [0, 1, 2, 3].map((i) => { const q = i * HX + 0.16, z = (i + 1) * HX - 0.16, p = []; for (let k = 0; k <= 6; k++) { const a = q + (z - q) * k / 6; p.push([Math.cos(a) * (rr + K.r * 0.74), Math.sin(a) * (rr + K.r * 0.74)]); } for (let k = 6; k >= 0; k--) { const a = q + (z - q) * k / 6; p.push([Math.cos(a) * (rr - K.r * 0.74), Math.sin(a) * (rr - K.r * 0.74)]); } return p; });
    if (!clock) {
      b.add(m, sec(circle(0, 0, R - 0.0025, 28), B + 0.0012, B + 0.0036, 0.0005, sl)); const rb0 = rr - K.r * 0.95; b.add(m, turn([[0, B - 0.0024], [rb0 * 0.36, B - 0.0024], [rb0 * 0.42, B - 0.001], [rb0 * 0.42, B + 0.0014]], 18)); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; b.add(m, Geo.xf(bar(rb0 * 0.54, 0.004, 0.003, null, [HX, 0, 0]), [Math.cos(a) * rb0 * 0.68, Math.sin(a) * rb0 * 0.68, -(B + 0.0014)], [0, 0, a])); }
      b.add('stl', rb(rb0 * 0.62, 0.0042, 0.0034, 0.0012, 0, 0, B - 0.0036, [0, 0, 0.5]), turn([[0, B - 0.0058], [0.0032, B - 0.0056], [0.0036, B - 0.002]], 10));
    } else {
      b.in([0, 0, -(B + 0.0042)], null, () => clockIn(b, R * 0.78)); b.add('brass', turn([[R + 0.0022, B + 0.0088], [R + 0.0028, B + 0.0094], [R + 0.0028, B + 0.0108], [R + 0.0022, B + 0.0114]], 30), turn([[R + 0.0022, F - 0.0114], [R + 0.0028, F - 0.0108], [R + 0.0028, F - 0.0094], [R + 0.0022, F - 0.0088]], 30));
    }
    const sideOf = (a) => ports.some((p) => { for (const k of [-TAU, 0, TAU]) if (a + k > p[0] - 0.12 && a + k < p[1] + 0.12) return true; return false; });
    for (let i = 0; i < n; i++) { const a = i / n * TAU, sd = sideOf(a), p = [Math.cos(a) * rr, Math.sin(a) * rr, -(B + 0.0048)]; if (!sd && clock) continue; b.in(p, null, () => { if (sd) roundIn(b, K, am, 5, Math.cos(a) > 0 ? -0.2 : Math.PI - 0.2, Math.cos(a) > 0 ? Math.PI + 0.2 : TAU + 0.2, 0.0075); if (!clock) b.add(K.hull ? BRS : S.lit ? TUNG : CASE[am] || BRS, turn([[0, 0.0006], [K.r * 0.34, 0.0006], [K.r * 0.4, 0], [K.r * 0.97, 0]], 7)); }); }
  };
  // ---- a can for a belt, about the middle of its lid: w wide, h high, d deep; its side pressed with a panel, a lid with a hinge behind and
  // a catch before, a handle folded down on it ----
  const canIn = (b, w, h, d, o) => {
    o = o || {}; const m = o.m || 'od'; b.add(m, rbx(w, h, d, 0.004, 0, -h / 2 - 0.004, 0), rbx(w + 0.004, 0.01, d + 0.004, 0.0024, 0, -0.004, 0));
    for (const sx of [-1, 1]) { const f = [rrect(0, -h * 0.55 - 0.004, d * 0.62, h * 0.52, 0.004, 2)]; b.add(m, side(rrect(0, -h * 0.55 - 0.004, d * 0.76, h * 0.7, 0.006, 2), 0.003, 0.0011, f, sx * (w / 2 + 0.0004))); b.add('blk', rb(0.002, 0.0026, d * 0.46, 0.0006, sx * (w / 2 + 0.0012), -h * 0.55 - 0.004, 0)); }
    for (const f of [-1, 1]) b.add(m, Geo.xf(rb(w * 0.7, 0.0036, 0.0026, 0.001, 0, 0, 0), [0, -h * 0.3, f * (d / 2 + 0.0006)]), Geo.xf(rb(w * 0.7, 0.0036, 0.0026, 0.001, 0, 0, 0), [0, -h * 0.8, f * (d / 2 + 0.0006)]));
    b.add('stl', prism(0.003, w * 0.8, [0, -0.004, d / 2 + 0.003], [0, 0, HX], 8), rbx(w * 0.36, 0.02, 0.0034, 0.0012, 0, -0.014, -d / 2 - 0.0036), prism(0.0022, w * 0.42, [0, -0.0055, -d / 2 - 0.0052], [0, 0, HX], 8));
    if (!o.bare) b.add('stl', tubeR([[w * 0.16, 0.001, d * 0.3], [w * 0.16, 0.0042, d * 0.24], [w * 0.16, 0.0042, -d * 0.24], [w * 0.16, 0.001, -d * 0.3]], 0.0019, 6, false));
  };
  // a belt along a line of points [x, y]: a round every pitch, its links over it; f: where the middle of a round lies along the bore
  const beltIn = (b, K, am, pts, f, o) => {
    o = o || {}; const C = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], 0))), L = C.getLength(), p = K.r * 2.35, n = Math.max(1, Math.round(L / p)), O = oal(K);
    for (let i = 0; i <= n; i++) { const c = C.getPointAt(i / n), t = C.getTangentAt(i / n), a = Math.atan2(t.y, t.x); b.in([c.x, c.y, -(f - O / 2)], null, () => { roundIn(b, K, am, 7); b.in(null, [0, 0, a], () => { for (const q of [0.22, 0.52]) b.add('blk', turn([[K.r * 1.03, K.cl * q], [K.r * 1.15, K.cl * q + 0.0008], [K.r * 1.15, K.cl * q + 0.0054], [K.r * 1.03, K.cl * q + 0.0062]], 7), bar(p * 0.62, 0.005, 0.0016, [p * 0.5, K.r * 0.78, -(K.cl * q + 0.003)])); }); }); }
  };
  // a loop to pull it out by, under its foot: a strap of rubber, ribbed at the sides
  const loopIn = (b, S, s1) => inLine(b, S, s1, () => { const w = S.d * 0.6, h = Math.max(0.018, S.d * 0.42), o = [], i = [], n = 10; for (let k = 0; k <= n; k++) { const a = Math.PI + Math.PI * k / n; o.push([Math.cos(a) * w / 2, -h * 0.35 + Math.sin(a) * h * 0.65]); i.unshift([Math.cos(a) * (w / 2 - 0.005), -h * 0.35 + Math.sin(a) * (h * 0.65 - 0.005)]); }
    o.push([w / 2, 0.002], [-w / 2, 0.002]); i.push([-w / 2 + 0.005, -0.001], [w / 2 - 0.005, -0.001]); b.add('rub', side(o, S.w * 0.62, 0.0018, [i])); });
  const sleeveIn = (b, S, s0, s1) => { const g = []; for (let s = s0 + 0.004; s < s1 - 0.004; s += 0.0058) g.push(strip(S, s, s + 0.0024, -0.42, 0.42)); b.add('rub', side(strip(S, s0, s1, -0.53, 0.53), S.w + 0.0016, 0.001), side(strip(S, s0, s1, -0.535, 0.535), S.w + 0.0044, 0.0018, g)); };
  const boltedIn = (b, x, y, z, r, sx) => b.in([x, y, z], [0, sx > 0 ? -HX : HX, 0], () => b.add('stl', turn([[r, -0.001], [r, 0.0014], [r * 0.82, 0.002], [r * 0.45, 0.002], [r * 0.45, 0.0008], [0, 0.0008]].slice(1), 10)));
  // the box magazines of the guns, in their own measure, by the kind of gun. R: a drum's radius; nk: the neck it hangs from; can: a belt's can
  const STK = {
    rifle: { w: 0.0273, d: 0.0705, f: 0.0745, h: -0.0065, th: 0.05, k: 1.05, L: 0.2165, out: 0.0745, rnd: 'rifle', x: 0.29, R: 0.05, nk: 0.016, can: [0.07, 0.084, 0.084] },
    smg: { w: 0.0205, d: 0.0345, f: 0.0809, h: -0.0047, th: 0, L: 0.1805, out: 0.0645, rnd: 'pistol', x: 0.3, R: 0.05, nk: 0.016, can: [0.056, 0.07, 0.06] },
    pistol: { w: 0.022, d: 0.032, f: 0, h: 0.038, th: 0, L: 0.0775, out: 0.077, rnd: 'pistol', x: 0.65, R: 0.033, nk: 0.01, can: [0.044, 0.044, 0.044] },
    sniper: { w: 0.0305, d: 0.0715, f: 0.02, h: -0.028, th: 0, L: 0.062, out: 0.013, rnd: 'bolt', x: 0.85, R: 0.05, nk: 0.014, can: [0.072, 0.076, 0.088] },
    autoshotgun: { w: 0.0275, d: 0.078, f: 0.08, h: -0.008, th: 0.03, k: 1.1, L: 0.1, out: 0.016, rnd: 'shell', x: 0.75, R: 0.062, nk: 0.006, can: [0.08, 0.084, 0.092] },
  };
  STK.burst = STK.dmr = STK.rifle; STK.carbine = { w: 0.0465, d: 0.094, f: 0.075, h: -0.012, th: 0.05, L: 0.166, out: 0.045, rnd: 'rkt', x: 0.4, R: 0.068, nk: 0.012, can: [0.09, 0.09, 0.1] };
  const MGZ = {
    none: (b, S, am) => { stickIn(b, S, 0, S.L, am); footIn(b, S, S.L); },
    ext: (b, S, am) => { const L = S.L * (1 + S.x); stickIn(b, S, 0, L, am); footIn(b, S, L, { t: 0.013, e: 0.0024 }); if (!am && S.L - S.out > 0.05) sleeveIn(b, S, S.L + 0.004, S.L + 0.012); },
    // (hot: black, a steel band about it where the last rounds begin, these red behind their window, a thick red foot)
    hot: (b, S) => { const L = S.L + (S.L - S.out < 0.03 ? 0.022 : 0), a = L - Math.max(0.034, (L - S.out) * 0.3); stickIn(b, S, 0, a + 0.002, null, { m: 'blk' }); stickIn(b, S, a, L, 'hot', { m: 'blk' }); inLine(b, S, Math.max(S.out + 0.003, a + 0.001), () => b.add('stl', rb(S.w + 0.0034, 0.0044, S.d + 0.0044, 0.0014, 0, 0, 0))); footIn(b, S, L, { t: 0.0135, e: 0.003, m: HOTR }); },
    quick: (b, S, am) => { const L = S.L, a = Math.max(S.out + 0.002, L - 0.034); stickIn(b, S, 0, am ? L : a + 0.004, am && L - S.out > 0.05 ? am : null, { ribs: 1, m: 'poly' }); if (L - S.out > 0.02) sleeveIn(b, S, am ? Math.max(a, L - 0.014) : a, L); footIn(b, S, L, { m: 'rub', bare: 1 }); loopIn(b, S, L + 0.004); },
  };
  // ---- the guns that have no box magazine: what holds their rounds, each of a make of its own. All in the gun's own measure ----
  // shells or cartridges stood in clips along the gun's side sd (1 right, -1 left), nose up: x its side there, f the hindmost, y their middle
  const saddleIn = (b, sd, x, f, y, n, rnd, am, o) => {
    o = o || {}; const K = RND[rnd], p = K.r * (o.p || 2.2), O = oal(K), L = n * p, e = sd > 0 ? HX : -HX, m = o.m || 'blk';
    b.in([sd * x, y, -(f + L / 2)], null, () => {
      b.add(m, side(rrect(0, -O * 0.04, L + 0.007, O * 0.66, 0.004, 2), 0.0044, 0.0012, null, sd * 0.0016)); for (const s of [-1, 1]) b.in([sd * 0.0036, -O * 0.04 + O * 0.27, -s * (L / 2 + 0.0004)], [0, sd > 0 ? -HX : HX, 0], () => b.add('stl', turn([[0.0021, -0.001], [0.0021, 0.0008], [0.0008, 0.0008], [0.0008, 0], [0, 0]], 8)));
      for (let i = 0; i < n; i++) b.in([sd * (K.r + 0.0044 + (o.row || 0)), 0, -(-L / 2 + (i + 0.5) * p)], [HX, 0, 0], () => b.in([0, 0, O / 2], null, () => {
        roundIn(b, K, am, 9); const c = (q, w) => turn([[K.r * 1.01, q], [K.r * 1.14, q + 0.0008], [K.r * 1.14, q + w - 0.0008], [K.r * 1.01, q + w]], 8, e + 1.0, e + TAU - 1.0); b.add(o.clip || m, c(O * 0.2, O * 0.1), c(O * 0.5, O * 0.1));
      }));
    });
  };
  // the head of an arrow, a bolt or a harpoon by the kind of round: R the shaft's radius, from the shaft's end forward
  const headIn = (b, am, R) => {
    const cone = (m, p) => b.add(m, turn(p.map((q) => [q[0] * R, q[1] * R]), 10)), blade = (m, n, w, l, f, t) => { for (let i = 0; i < n; i++) b.in(null, [0, 0, i * TAU / n + (n === 2 ? 0 : HX)], () => b.add(m, Geo.xf(ext([[0, 0], [w * R, 0.06 * l * R], [w * R * 0.82, 0.22 * l * R], [0, l * R]], (t || 0.24) * R, 0.09 * R), [0, 0, -(f || 0) * R], [-HX, 0, 0]))); }, sock = (m) => cone(m || 'stl', [[1.12, -1.6], [1.22, -1.4], [1.22, 0], [0.9, 0.8]]);
    if (am === 'a_ap') { sock('blk'); b.add(INK, spike(1.35 * R, 9 * R, [0, 0, -5 * R], [-HX, 0, 0], 4)); }
    else if (am === 'a_reduced') { sock(); cone(LEAD, [[1.0, 0.6], [1.7, 1.2], [1.7, 3.0], [1.4, 3.5], [0, 3.6]]); }
    else if (am === 'a_match') cone('#a8763c,.95,.24', [[1.12, -1.6], [1.18, 0.6], [1.0, 3.0], [0.5, 6.0], [0, 7.6]]);
    else if (am === 'a_toxic') { sock(); cone('#3f4f26,.15,.3', [[0.9, 0.4], [1.35, 1], [1.4, 3.4], [0.8, 4.4]]); cone('stl', [[1.42, 1.9], [1.5, 2.0], [1.5, 2.4], [1.42, 2.5]]); cone('stl', [[0.8, 4.3], [0.5, 5], [0, 8.4]]); }
    else if (am === 'a_sabot') { sock('blk'); cone('#b0ab9a,.05,.6', [[1.0, 0.4], [1.3, 0.9], [1.3, 2.6], [0.7, 3.2]]); cone(TUNG, [[0.55, 3], [0.5, 6], [0, 11]]); }
    else if (am === 'a_silver') { sock(NICK); blade(SILV, 2, 2.6, 8.4, 0.2, 0.3); cone(SILV, [[0.95, 0], [0.5, 4.5], [0, 8.2]]); }
    else if (am === 'a_pierce') { sock('blk'); cone(TUNG, [[0.95, 0.4], [0.72, 2], [0.4, 9], [0, 13]]); }
    else if (am === 'a_bleed') { sock('blk'); blade('stl', 3, 3.3, 7.4, 0.4, 0.2); cone('#5e1f1a,.2,.5', [[1.24, -1.2], [1.34, -1.1], [1.34, -0.3], [1.24, -0.2]]); cone('stl', [[0.9, 0], [0.4, 5], [0, 7.8]]); }
    else if (am === 'a_hardcore') { cone('#2a2d34,.92,.28', [[1.15, -2.4], [1.55, -2], [1.55, 1.4], [1.35, 1.6], [1.35, 2.2], [1.55, 2.4], [1.2, 5], [0.5, 7.4], [0, 7.6]]); }
    else if (am === 'a_drill') { sock(); cone('#6d7076,.92,.34', [[1.0, 0.4], [1.5, 0.8], [1.0, 2.0], [1.3, 2.3], [0.8, 3.7], [1.05, 4], [0.5, 5.4], [0.7, 5.7], [0, 8]]); }
    else if (am === 'a_tracer') { sock(); cone('#9c3d14,.1,.45', [[1.0, 0.4], [1.3, 0.8], [1.3, 2.8], [0.8, 3.4]]); cone('stl', [[0.8, 3.3], [0, 7.4]]); }
    else if (am === 'a_hunter') { sock(); blade(LEAD, 4, 2.5, 6.6, 0.2, 0.3); cone(LEAD, [[0.95, 0], [0.7, 4], [0, 7]]); }
    else if (am === 'a_soul') { sock('blk'); blade('#b3a582,.02,.62', 2, 2.4, 8.6, 0, 0.6); cone('#b3a582,.02,.62', [[1.1, 0], [0.7, 4.6], [0, 8.8]]); }
    else if (am === 'hot') { sock('blk'); cone(HOTR, [[1.0, 0.4], [1.3, 0.8], [1.3, 2.6], [0.8, 3.2]]); b.add('steel', spike(1.7 * R, 7.4 * R, [0, 0, -5.2 * R], [-HX, 0, 0], 4)); }
    else { sock(); b.add('steel', spike(2.0 * R, 9 * R, [0, 0, -4.4 * R], [-HX, 0, 0], 4)); }
  };
  const arrowIn = (b, am, L, R, vane) => { b.add(vane || '#4a3524,.0,.7', turn([[0, 0], [R, 0], [R, L]], 8)); b.add('blk', turn([[0, -0.0012], [R * 1.16, -0.0012], [R * 1.16, 0.008], [R, 0.0084]], 8)); for (let i = 0; i < 3; i++) b.in(null, [0, 0, i * TAU / 3], () => b.add(i ? '#57523f,.0,.8' : '#5a2219,.0,.8', side([[0.014, R * 0.8], [0.022, R * 3.2], [0.046, R * 2.6], [0.058, R * 0.8]], 0.0007, 0))); b.in([0, 0, -L], null, () => headIn(b, am, R)); };
  // shafts held in two combs against a side: the fore one a shoe their heads look out of
  const quiverIn = (b, sd, x, f0, L, y, n, am, o) => {
    o = o || {}; const R = o.R || 0.0032, p = o.p || R * 5.2, m = o.m || 'blk', H = (n - 1) * p, xc = sd * (x + R * 2.8 + (o.row || 0));
    b.in([0, y, 0], null, () => { for (const [q, w] of [[0.24, 0.014], [0.8, 0.022]]) { const f = f0 + L * q, hs = []; for (let i = 0; i < n; i++) hs.push(circle(0, H / 2 - i * p, R * 1.06, 8)); b.in([xc, 0, 0], null, () => b.add(m, sec(rrect(0, 0, R * 4.4, H + R * 5, R * 1.4, 2), f - w / 2, f + w / 2, 0.0012, hs))); b.add(m, rb(R * 2.4, H * 0.5 + R * 3, w * 0.8, 0.0012, sd * (x + R * 0.6), 0, f)); b.add('stl', rb(0.0012, H * 0.4 + 0.004, w * 0.36, 0.0004, xc + sd * R * 2.24, 0, f)); }
      for (let i = 0; i < n; i++) b.in([xc, H / 2 - i * p, -(f0 + (i % 2) * R * 2)], [0, 0, i * 0.7], () => (o.spear ? (b.add('steel', turn([[0, 0], [R, 0], [R, L]], 8)), b.in([0, 0, -L], null, () => { headIn(b, am, R); for (const s of am ? [] : [-1, 1]) b.add('steel', spike(R * 0.8, R * 6, [s * R * 1.7, 0, -R * 0.4], [HX, 0, s * 0.42], 4)); })) : arrowIn(b, am, L, R))); });
  };
  // the same in a ring about a middle rod: two spoked plates; clock: a train of wheels in the hind one's place
  const clusterIn = (b, x, y, f0, L, n, am, o) => {
    o = o || {}; const R = o.R || 0.0032, rr = o.rr || Math.max(R * 2.6, R * 1.35 / Math.sin(Math.PI / n)), Ro = rr + R * 2.1, m = o.m || 'blk';
    b.in([x, y, 0], null, () => { for (const q of [0.2, 0.78]) { const f = f0 + L * q, hs = [circle(0, 0, R * 0.8, 8)]; for (let i = 0; i < n; i++) hs.push(circle(Math.cos(i / n * TAU + 0.3) * rr, Math.sin(i / n * TAU + 0.3) * rr, R * 1.06, 8)); b.add(m, sec(circle(0, 0, Ro, 22), f - 0.006, f + 0.006, 0.0012, hs)); b.add(o.rim || 'stl', turn([[Ro - 0.0006, f - 0.0032], [Ro + 0.0011, f - 0.0024], [Ro + 0.0011, f + 0.0024], [Ro - 0.0006, f + 0.0032]], 22)); }
      b.add('stl', turn([[0, f0 + L * 0.17], [R * 0.8, f0 + L * 0.17], [R * 0.8, f0 + L * 0.81], [0, f0 + L * 0.81]], 8));
      if (o.clock) b.in([0, 0, -(f0 + L * 0.2 - 0.0066)], null, () => clockIn(b, Ro * 0.8));
      for (let i = 0; i < n; i++) b.in([Math.cos(i / n * TAU + 0.3) * rr, Math.sin(i / n * TAU + 0.3) * rr, -(f0 + (i % 2) * R * 2)], [0, 0, i], () => (o.spear ? (b.add('steel', turn([[0, 0], [R, 0], [R, L]], 8)), b.in([0, 0, -L], null, () => headIn(b, am, R))) : arrowIn(b, am, L, R))); });
    return Ro;
  };
  // the works of a watch, looked at from behind: a plate, three wheels, a bridge, a bezel and its pane; g its radius, the plate at the origin
  const clockIn = (b0, g) => {
    // (seen from behind alone)
    const b = { add: (m, ...gs) => b0.add(m, ...gs.map((q) => seen(q, (p, n) => n[2] < -0.2))) };
    b.add('blk', turn([[0, 0], [g, 0]], 22)); b.add('brass', gearG(g * 0.5, 20, 0.0018, -0.0022, g * 0.09), Geo.xf(gearG(g * 0.28, 12, 0.0016, -0.0016, g * 0.07, 0.1), [g * 0.58, g * 0.5, 0]), turn([[g, -0.0052], [g * 1.03, -0.006], [g * 1.14, -0.006], [g * 1.2, -0.0048], [g * 1.2, 0.001]], 26));
    b.add('stl', Geo.xf(gearG(g * 0.24, 12, 0.0016, -0.0024, g * 0.06), [-g * 0.62, -g * 0.36, 0]), turn([[0, -0.0046], [g * 0.2, -0.0044], [g * 0.24, -0.003]], 12), rb(g * 1.7, g * 0.1, 0.0016, 0.0005, 0, -g * 0.3, -0.0042, [0, 0, -0.42])); b.add('glass', turn([[0, -0.0056], [g, -0.0053]], 22));
  };
  // a cylinder of n chambers about the bore, its middle at the origin: R, L its size, c the ring its chambers stand in
  const cylIn = (b, n, R, L, c, K, am, o) => {
    o = o || {}; const m = o.m || 'steel', P = [], N = n * 8, d = o.dip === undefined ? 0.0036 : o.dip, at = (i) => { const a = HX + i / n * TAU; return [Math.cos(a) * c, Math.sin(a) * c]; };
    for (let i = 0; i < N; i++) { const a = i / N * TAU + HX + Math.PI / n, q = Math.cos(i / 8 * TAU) * 0.5 + 0.5, r = R - d * q * q * q; P.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const ho = []; if (o.open) for (let i = 0; i < n; i++) { const p = at(i); ho.push(circle(p[0], p[1], K.r * 1.04, 12)); }
    // (its fore part fluted and, where the mouths are seen, bored; the hind part a plain ring with a notch for every chamber)
    b.add(m, sec(P, -L * 0.24, L / 2, 0.0014, ho), turn([[c - K.r * 1.3, -L / 2], [R - 0.0012, -L / 2], [R, -L / 2 + 0.0012], [R, -L * 0.25], [R - 0.0016, -L * 0.235]], 36), turn([[0, -L / 2 + 0.0004], [c + K.r, -L / 2 + 0.0004]], 24)); if (o.open) b.add('void', turn([[R * 0.9, L / 2 - 0.02], [0, L / 2 - 0.02]], 20));
    for (let i = 0; i < n; i++) { const a = HX + (i + 0.5) / n * TAU; b.add('blk', Geo.xf(rb(R * 0.16, 0.0012, L * 0.1, 0.0003, 0, 0, 0), [Math.cos(a) * R, Math.sin(a) * R, L * 0.36], [0, 0, a + HX])); }
    for (let i = 0; i < n; i++) { const p = at(i); b.in([p[0], p[1], L / 2 + K.r * 0.26], null, () => { if (o.open) roundIn(b, Object.assign({}, K, { cl: L - K.bl - 0.004 }), am, 12); else b.add(CASE[am] || BRS, turn([[0, 0.0005], [K.r * 0.36, 0.0005], [K.r * 0.42, 0], [K.r * 1.04, 0], [K.r * 1.1, 0.0005], [K.r * 1.1, K.r * 0.3]], 12)); }); if (!o.open && am) b.in([p[0], p[1], -(L / 2 - K.bl * 0.7)], null, () => { for (const q of NOSE[am]) b.add(q[0], turn(q[1].map((t) => [t[0] * K.r * 0.9, t[1] * K.bl]), 8)); }); }
  };
  // a cell for a gun that takes charge: caps, posts, a lit core, and the slugs lying before it (the pipeline of the box magazines, lit)
  RND.slug = { r: 0.0068, cl: 0.036, bl: 0.02 }; RND.nail = { r: 0.0042, cl: 0.04, bl: 0.01, nail: 1 };
  STK.rail = { w: 0.043, d: 0.082, f: 0.05, h: -0.024, th: 0, L: 0.071, out: 0.006, rnd: 'slug', x: 0.75, R: 0.05, nk: 0.012, can: [0.074, 0.074, 0.09], lit: 1 };
  STK.nail = { w: 0.03, d: 0.064, f: 0.05, h: -0.016, th: 0, L: 0.064, out: 0.016, rnd: 'nail', x: 0.8, R: 0.048, nk: 0.01, can: [0.064, 0.064, 0.074] };
  STK.lmg = { w: 0.05, d: 0.074, f: 0.04, h: -0.02, th: 0, L: 0.09, out: 0.012, rnd: 'rifle', R: 0.056, nk: 0.01 }; STK.minigun = { w: 0.05, d: 0.074, f: -0.25, h: -0.05, th: 0, L: 0.09, out: 0.012, rnd: 'bolt', R: 0.07, nk: 0.01 };
  // the belt guns' boxes. C: the middle of the lid [x, y, f], its size, the way of the belt from there up into the gun
  const BOX = { lmg: { at: [0.03, -0.024, 0.04], s: [0.09, 0.092, 0.1], way: [[0.0445, -0.03], [0.0475, -0.006], [0.0465, 0.018], [0.038, 0.036]], far: [[0.066, -0.03], [0.088, -0.018], [0.096, 0.012], [0.082, 0.04], [0.056, 0.05], [0.036, 0.046]] },
    minigun: { at: [0.1, -0.052, -0.25], s: [0.12, 0.13, 0.12], way: [[0.112, -0.058], [0.108, -0.034], [0.096, -0.016], [0.07, -0.004]], far: [[0.14, -0.058], [0.156, -0.04], [0.156, -0.004], [0.134, 0.022], [0.1, 0.024], [0.066, 0.008]] } };
  const boxGun = (b, arch, v, am) => {
    const B = BOX[arch], S = STK[arch], K = RND[S.rnd], [x, y, f] = B.at, [w, h, d] = B.s, O = oal(K), feed = () => { b.in(null, null, () => beltIn(b, K, am, B.way, f)); b.in([B.way[0][0], y + 0.0012, -f], null, () => b.add('blk', rb(K.r * 4, 0.003, O + 0.008, 0.001, 0, 0, 0))); };
    if (v === 'drum' || v === 'eternal' || v === 'infdrum') {
      const cl = v === 'eternal', W = O + 0.013, n = v === 'infdrum' ? 2 : 1, R = n === 2 ? S.R * 0.86 : S.R, x0 = n === 2 ? x * 0.6 : x * 0.85, yc = y - 0.006 - R; feed(); b.in([x0, yc, -f], null, () => { b.add(cl || n === 2 ? 'blk' : 'metal', sec([[-R * 0.42, R + 0.007], [R * 0.6, R + 0.007], [R * 0.78, R * 0.5], [-R * 0.78, R * 0.5]], -O * 0.52, O * 0.52, 0.0024)); if (n === 2) for (const s of [-1, 1]) b.in([s * (R + 0.003), 0, 0], null, () => drumIn(b, S, R, W, am, { m: 'blk', rim: 'brass', ports: s > 0 ? [[-0.72, 0.5]] : [[Math.PI - 0.5, Math.PI + 0.72]] })); else drumIn(b, S, R, W, am, cl ? { clock: 1, m: 'blk', rim: 'blk', top: 1 } : { top: 1 }); });
      return;
    }
    if (v === 'belt') { b.in([x, y, -f], null, () => canIn(b, w * 1.04, h * 1.12, d, {})); beltIn(b, K, am, B.far, f); b.in([B.far[0][0], y + 0.0012, -f], null, () => b.add('blk', rb(K.r * 4, 0.003, O + 0.008, 0.001, 0, 0, 0))); return; }
    feed();
    if (v === 'dual') { const ww = w * 0.62; for (const s of [-1, 1]) b.in([x + s * (ww / 2 + 0.003), y, -f], null, () => canIn(b, ww, h, d, { m: 'metal', bare: 1 })); b.in([x, y - h * 0.36, -f], null, () => { b.add('blk', sec(rrect(0, 0, ww * 2 + 0.013, 0.012, 0.003, 2), -d / 2 - 0.006, d / 2 + 0.006, 0.0014)); for (const s of [-1, 1]) b.in([0, 0, -s * (d / 2 + 0.006)], [0, s > 0 ? 0 : Math.PI, 0], () => b.add('stl', turn([[0.0042, 0], [0.0042, 0.0026], [0.003, 0.0034], [0.0016, 0.0034], [0.0016, 0.0016], [0, 0.0016]], 6))); }); return; }
    const hh = v === 'ext' ? h * 1.42 : h; b.in([x, y, -f], null, () => { canIn(b, w, hh, d, { m: v === 'hot' ? 'blk' : 'metal', bare: v === 'quick' });
      if (v === 'ext') b.add('blk', rbx(w + 0.0036, 0.007, d + 0.0036, 0.0018, 0, -h * 0.98, 0));
      if (v === 'hot') { b.add(HOTR, rbx(w + 0.0046, 0.014, d + 0.0046, 0.0024, 0, -hh - 0.0005, 0)); b.add('stl', rbx(w + 0.0036, 0.0042, d + 0.0036, 0.0012, 0, -hh * 0.72, 0)); }
      if (v === 'quick') { b.add('rub', rbx(w + 0.005, 0.022, d + 0.005, 0.003, 0, -hh + 0.006, 0)); for (let i = 0; i < 3; i++) b.add('rub', rbx(w + 0.0076, 0.0034, d + 0.0076, 0.0012, 0, -hh + 0.0 + i * 0.006, 0)); b.in([0, -hh * 0.36, d / 2 + 0.001], [0, 0, 0], () => b.add('rub', tubeR([[-w * 0.26, 0.016, 0], [-w * 0.27, 0.008, 0.016], [-w * 0.16, -0.004, 0.026], [w * 0.16, -0.004, 0.026], [w * 0.27, 0.008, 0.016], [w * 0.26, 0.016, 0]], 0.0042, 6, 18))); } });
  };
  // the lightning gun's vessel: a jar of brass between its caps, its side cut open on a lit coil; with rounds, on them. f0 to f1 along the gun
  const jarIn = (b, r, f0, f1, am, o) => {
    o = o || {}; const m = o.m || 'brass', L = f1 - f0, a = f0 + 0.022, z = f1 - 0.02, K = { r: r * 0.24, cl: (z - a) * 0.6, bl: Math.min(0.014, (z - a) * 0.24) };
    b.add(m, turn([[0, f0], [r * 0.5, f0], [r * 0.86, f0 + 0.006], [r, f0 + 0.014], [r, a + 0.002], [r * 0.93, a + 0.004]], 22), turn([[r * 0.93, z - 0.004], [r, z - 0.002], [r, f1 - 0.012], [r * 0.8, f1 - 0.003], [r * 0.4, f1], [r * 0.28, f1 + 0.002], [r * 0.28, f1 + 0.013], [0, f1 + 0.013]], 22));
    for (let i = 0; i < 6; i++) { const t = i * TAU / 6 + 0.26; b.add(m, sec(arcRing(r * 0.9, r * 0.985, t - 0.2, t + 0.2, 2), a, z, 0)); } if (L > 0.15) b.add(m, turn([[r * 0.95, (a + z) / 2 - 0.004], [r * 1.02, (a + z) / 2 - 0.003], [r * 1.02, (a + z) / 2 + 0.003], [r * 0.95, (a + z) / 2 + 0.004]], 22));
    if (am) { b.add('void', turn([[r * 0.34, a], [r * 0.34, z]], 10)); for (let i = 0; i < 6; i++) { const t = i * TAU / 6 + 0.26 + TAU / 12; b.in([Math.cos(t) * r * 0.62, Math.sin(t) * r * 0.62, -(a + 0.002)], null, () => roundIn(b, K, am, 7)); } }
    else { b.add('lit', turn([[r * 0.4, a], [r * 0.4, z]], 10)); const c = [], n = Math.round((z - a) / 0.0044); for (let i = 0; i <= n * 8; i++) { const t = i / 8 * TAU; c.push([Math.cos(t) * r * 0.66, Math.sin(t) * r * 0.66, -(a + 0.002 + (z - a - 0.004) * i / (n * 8))]); } b.add('brass', tubeR(c, 0.0011, 4, false)); }
    b.add('stl', turn([[r * 0.99, f0 + 0.0156], [r * 1.05, f0 + 0.0162], [r * 1.05, f0 + 0.0192], [r * 0.99, f0 + 0.0198]], 22), turn([[r * 0.99, f1 - 0.0166], [r * 1.05, f1 - 0.016], [r * 1.05, f1 - 0.013], [r * 0.99, f1 - 0.0124]], 22));
    if (o.clock) b.in([0, 0, -f0 + 0.0004], null, () => clockIn(b, r * 0.72));
  };
  // a tank for a gun that throws fire: welded of three drums, straps with a buckle, a gauge, a valve with its wheel, a guard hoop over it
  const tankIn = (b, r, f0, f1) => {
    const P = [[0, f0], [r * 0.5, f0 + 0.001], [r * 0.84, f0 + 0.01], [r * 0.98, f0 + 0.024], [r, f0 + 0.036]], w = (f) => P.push([r, f - 0.004], [r * 1.018, f - 0.002], [r * 1.018, f + 0.002], [r, f + 0.004]); w(f0 + (f1 - f0) * 0.36); w(f0 + (f1 - f0) * 0.68); P.push([r, f1 - 0.034], [r * 0.97, f1 - 0.022], [r * 0.8, f1 - 0.008], [r * 0.42, f1], [r * 0.36, f1 + 0.001]); b.add('tank', turn(P, 30));
    for (const q of [0.2, 0.52, 0.84]) { const f = f0 + (f1 - f0) * q; b.add('blk', turn([[r * 0.995, f - 0.009], [r * 1.03, f - 0.008], [r * 1.03, f + 0.008], [r * 0.995, f + 0.009]], 30)); for (const s of [-1, 1]) b.in([s * r * 1.03, 0, -f], null, () => b.add('stl', rb(0.006, 0.016, 0.012, 0.0014, 0, 0, 0), prism(0.0024, 0.02, [s * 0.002, 0, 0], null, 6))); }
    b.add('brass', turn([[r * 0.3, f1 - 0.004], [r * 0.3, f1 + 0.008], [r * 0.2, f1 + 0.01], [r * 0.2, f1 + 0.024], [r * 0.12, f1 + 0.026], [r * 0.12, f1 + 0.036], [0, f1 + 0.036]], 12)); b.in([0, r * 0.2, -(f1 + 0.017)], [HX, 0, 0], () => b.add('brass', turn([[0.004, 0], [0.004, 0.012]], 8)));
    b.in([-r * 0.24, 0, -(f1 + 0.017)], [0, HX, 0], () => { b.add('blk', new THREE.TorusGeometry(0.0125, 0.0022, 6, 18)); for (let i = 0; i < 3; i++) b.add('blk', prism(0.0014, 0.024, [0, 0, 0], [0, 0, i * Math.PI / 3], 5)); b.add('stl', prism(0.003, 0.008, [0, 0, 0], [HX, 0, 0], 8)); });
    b.in([-r * 0.72, r * 0.56, -(f0 + (f1 - f0) * 0.3)], [-0.5, -0.72, 0], () => { b.add('brass', turn([[0.0117, -0.0046], [0.0125, -0.0062], [0.0145, -0.0052], [0.0145, 0.002], [0.006, 0.004]], 18)); b.add('#b9b4a4,.0,.6', turn([[0, -0.0036], [0.012, -0.0036]], 18)); b.add(INK, rb(0.0012, 0.009, 0.0006, 0.0002, 0.0026, 0.002, -0.0044, [0, 0, -0.7])); b.add('glass', turn([[0, -0.0054], [0.0122, -0.005]], 18)); });
    b.add('stl', tubeR([[-r * 0.5, 0, -(f1 - 0.006)], [-r * 0.52, 0, -(f1 + 0.03)], [-r * 0.3, 0, -(f1 + 0.046)], [r * 0.3, 0, -(f1 + 0.046)], [r * 0.52, 0, -(f1 + 0.03)], [r * 0.5, 0, -(f1 - 0.006)]], 0.0028, 6, 16));
  };
  // a drum on a gun that has none of its own to hang one from: held off its side by an arm
  const sideDrum = (b, sd, x, y, f, R, W, S, am, o) => { b.add('blk', rb(x * 0 + 0.012, 0.018, 0.03, 0.002, sd * (x + 0.004), y, f)); b.in([sd * (x + 0.005 + R), y, -f], null, () => drumIn(b, S, R, W, am, Object.assign({ ports: sd > 0 ? [[-0.5, 0.75]] : [[Math.PI - 0.75, Math.PI + 0.5]] }, o))); };
  const twinO = { m: 'blk', rim: 'brass' }, clockO = { m: 'blk', rim: 'blk', clock: 1 };
  const starIn = (b, n, c, r, f, m) => { const p = []; for (let i = 0; i < n * 6; i++) { const a = HX + (i + 0.5) / (n * 6) * TAU, q = Math.cos(a * n - HX * n) * 0.5 + 0.5; p.push([Math.cos(a) * (c * 1.12 - q * r * 0.9), Math.sin(a) * (c * 1.12 - q * r * 0.9)]); } b.add(m || 'stl', ext(p, 0.0014, 0.0003, [circle(0, 0, c * 0.4, 12)]).translate(0, 0, -f)); };
  const bandIn = (b, m, R, f, w) => b.add(m, turn([[R - 0.003, f - w / 2], [R + 0.0006, f - w / 2], [R + 0.0012, f - w / 2 + 0.0006], [R + 0.0012, f + w / 2 - 0.0006], [R + 0.0006, f + w / 2], [R - 0.003, f + w / 2]], 32));
  const toothIn = (b, m, R, f, w, n) => { bandIn(b, m, R - 0.0008, f, w); for (let i = 0; i < n; i++) b.in(null, [0, 0, i * TAU / n], () => b.add(m, Geo.xf(bar(w, TAU * R / n * 0.6, 0.0018, null, [0, HX, 0]), [0, R, -f]))); };
  // each: (into what: M the magazine's group, D the turning cylinder, about its middle, A the gun itself; v, am)
  const NOMAG = {
    revolver: (M, D, A, v, am) => {
      const K = RND.revo, L = 0.05; if (v === 'ext') cylIn(D, 8, 0.0322, L, 0.0212, K, am); else if (v === 'drum') cylIn(D, 10, 0.0345, L, 0.0245, K, am, { dip: 0.003 });
      else if (v === 'infdrum') { cylIn(D, 12, 0.0342, L, 0.0262, K, am, { m: 'blk', dip: 0.0022 }); bandIn(D, 'brass', 0.0342, 0.022, 0.004); bandIn(D, 'brass', 0.0342, -0.022, 0.004); }
      else if (v === 'eternal') { cylIn(D, 10, 0.0335, L, 0.0242, K, am, { m: 'blk', dip: 0.0024 }); toothIn(D, 'brass', 0.034, 0.02, 0.005, 30); for (const s of [-1, 1]) A.in([s * 0.0132, 0.024, 0.0475], [0, s * HX, 0], () => clockIn(A, 0.0125)); }
      else cylIn(D, 6, 0.029, L, 0.018, K, am, { dip: 0.004 });
      if (v === 'quick') { starIn(D, 6, 0.018, 0.0055, -0.0252); for (const f of [0.017, 0.0215]) bandIn(D, 'rub', 0.029, f, 0.0034); }
      if (v === 'hot') { bandIn(D, HOTR, 0.029, 0.0185, 0.0056); bandIn(D, 'stl', 0.029, 0.0235, 0.0018); }
      if (v === 'loader') {
        // (six more in a loader slung under the barrel, the knob that lets them go behind; those in the cylinder in a clip of brass)
        const y = -0.0176, f = 0.079, K6 = (i) => [Math.cos(HX + i / 6 * TAU) * 0.0166, Math.sin(HX + i / 6 * TAU) * 0.0166]; starIn(D, 6, 0.018, 0.0055, -0.0252, 'brass');
        A.in([0, y, -f], null, () => {
          A.add('blk', turn([[0, -0.0045], [0.0238, -0.0045], [0.0248, -0.0035], [0.0248, 0.0055], [0.0238, 0.0065], [0, 0.0065]], 30)); for (let i = 0; i < 24; i++) A.in(null, [0, 0, i * TAU / 24], () => A.add('blk', bar(0.0074, 0.0036, 0.0014, null, [0, HX, 0]).translate(0, 0.0246, -0.001)));
          A.add('brass', turn([[0, -0.0145], [0.0074, -0.0145], [0.0084, -0.0135], [0.0084, -0.0072], [0.006, -0.0056], [0.006, -0.004]], 18)); for (let i = 0; i < 12; i++) A.in(null, [0, 0, i * TAU / 12], () => A.add('brass', bar(0.005, 0.0026, 0.001, null, [0, HX, 0]).translate(0, 0.0083, 0.0103)));
          for (let i = 0; i < 6; i++) { const p = K6(i); A.in([p[0], p[1], -0.0045], null, () => roundIn(A, K, am, 12)); } A.add('stl', turn([[0.0052, 0.006], [0.0052, 0.03], [0.0042, 0.0315], [0, 0.0315]], 12)); bandIn(A, 'strap', 0.0224, 0.0205, 0.0058);
        });
        A.add('blk', sec([[-0.0142, y + 0.0205], [0.0142, y + 0.0205], [0.0132, 0.0235], [0.0105, 0.0268], [-0.0105, 0.0268], [-0.0132, 0.0235]], f + 0.0135, f + 0.0275, 0.0012)); for (const s of [-1, 1]) boltedIn(A, s * 0.0138, 0.0145, -f - 0.0205, 0.0028, s);
      }
      if (v === 'dual') { const y = -0.0158, f = 0.081; A.in([0, y, -f], null, () => { cylIn(A, 6, 0.0262, 0.044, 0.0165, K, am, { dip: 0.0038 }); bandIn(A, 'blk', 0.0264, -0.0085, 0.01); }); A.add('blk', sec([[-0.0142, y + 0.017], [0.0142, y + 0.017], [0.0132, 0.0235], [0.0105, 0.0268], [-0.0105, 0.0268], [-0.0132, 0.0235]], f - 0.0145, f - 0.0025, 0.0012)); for (const s of [-1, 1]) boltedIn(A, s * 0.0138, 0.0145, -f + 0.0085, 0.0032, s); }
      if (v === 'belt') for (const s of [-1, 1]) saddleIn(A, s, 0.0128, 0.052, 0.034, 6, 'revo', am, { m: 'strap', clip: 'strap', p: 2.3 }); else if (am) for (const s of [-1, 1]) saddleIn(A, s, 0.0128, 0.06, 0.034, 3, 'revo', am);
    },
    gl: (M, D, A, v, am) => {
      const L = 0.12, N = RND.nade, k = (q) => Object.assign({}, N, { r: N.r * q });
      if (v === 'ext') cylIn(D, 7, 0.0705, L, 0.0478, k(0.93), am, { open: 1, m: 'metal', dip: 0.007 }); else if (v === 'drum') cylIn(D, 8, 0.0708, L, 0.0512, k(0.83), am, { open: 1, m: 'metal', dip: 0.0055 });
      else if (v === 'infdrum') { cylIn(D, 8, 0.0702, L, 0.0512, k(0.83), am, { open: 1, m: 'blk', dip: 0.0055 }); bandIn(D, 'brass', 0.0702, 0.056, 0.006); bandIn(D, 'brass', 0.0702, -0.05, 0.006); }
      else if (v === 'eternal') { cylIn(D, 6, 0.0695, L, 0.0435, N, am, { open: 1, m: 'blk', dip: 0.007 }); toothIn(D, 'brass', 0.07, -0.044, 0.008, 40); for (const s of [-1, 1]) A.in([s * 0.0252, 0.024, 0.078], [0, s * HX, 0], () => clockIn(A, 0.023)); }
      else cylIn(D, 6, 0.0698, L, 0.0435, N, am, { open: 1, m: 'metal', dip: 0.0085 });
      if (v === 'hot') { bandIn(D, HOTR, 0.0698, 0.0525, 0.0095); bandIn(D, 'stl', 0.0698, 0.044, 0.0026); }
      if (v === 'quick') { bandIn(D, 'rub', 0.0698, 0.05, 0.007); bandIn(D, 'rub', 0.0698, 0.039, 0.007); starIn(D, 6, 0.043, 0.0185, -0.0632); }
      if (v === 'dual') for (const s of [-1, 1]) saddleIn(A, s, 0.025, -0.124, 0.02, 2, 'nade', am, { p: 2.3 });
      if (am && !/dual|belt|eternal/.test(v)) for (const s of [-1, 1]) saddleIn(A, s, 0.025, -0.124, 0.02, 2, 'nade', am, { p: 2.3 });
      if (v === 'belt') for (const s of [-1, 1]) saddleIn(A, s, 0.028, 0.226, 0.014, 3, 'nade', am, { m: 'strap', clip: 'strap', p: 2.3 });
    },
    shotgun: (M, D, A, v, am, plated) => {
      if (plated) {
        // (one with thick plates along the fore of its sides: all of it behind them, three abreast and the rest in a second row)
        const x = 0.0218, y = 0.008, f = -0.1145, P = 2.12, m = { ext: 'poly', quick: 'rub', belt: 'strap' }[v] || 'blk', q = (s, n, row) => saddleIn(A, s, x + (row ? 0.0236 : 0), f, y - (row ? 0.003 : 0), n, 'shell', am, { m, clip: m, p: P });
        if (v === 'drum' || v === 'infdrum' || v === 'eternal') { for (const s of [-1, 1]) sideDrum(A, s, x, 0.0, -0.084, 0.034, 0.074, STK.autoshotgun, am, v === 'drum' ? {} : v === 'infdrum' ? twinO : clockO); return; }
        q(-1, 3); q(1, v && v !== 'quick' ? 3 : 2); if (v === 'ext' || v === 'dual' || v === 'belt') q(-1, 3, 1); if (v === 'dual') q(1, 3, 1);
        if (v === 'quick') for (const s of [-1, 1]) A.in([s * (x + 0.004), y - 0.012, -f + 0.002], null, () => A.add('rub', tubeR([[0, 0.012, 0.001], [0, 0.008, 0.016], [0, -0.004, 0.022], [0, -0.016, 0.016], [0, -0.02, 0.001]], 0.0032, 6, 14)));
        return;
      }
      const S = STK.autoshotgun, x = 0.0218, y = 0.012, L = (n, o) => saddleIn(A, -1, x, -0.088, y, n, 'shell', am, o), R = (n, o) => saddleIn(A, 1, x, -0.09, y, n, 'shell', am, o);
      if (!v) { L(4); R(2); } else if (v === 'hot') { L(5); R(3); } else if (v === 'ext') { L(6, { m: 'poly' }); R(3, { m: 'poly' }); }
      else if (v === 'quick') { L(4, { m: 'rub', clip: 'rub' }); R(2, { m: 'rub', clip: 'rub' }); for (const [s, f] of [[-1, -0.09], [1, -0.092]]) A.in([s * (x + 0.004), y - 0.012, -f], null, () => A.add('rub', tubeR([[0, 0.012, 0.001], [0, 0.008, 0.016], [0, -0.004, 0.022], [0, -0.016, 0.016], [0, -0.02, 0.001]], 0.0032, 6, 14))); }
      else if (v === 'dual') { L(5); saddleIn(A, -1, x + 0.0236, -0.077, y - 0.003, 4, 'shell', am); R(3); }
      else if (v === 'belt') { L(6, { m: 'strap', clip: 'strap', p: 2.3 }); R(3, { m: 'strap', clip: 'strap', p: 2.3 }); }
      else for (const s of [-1, 1]) sideDrum(A, s, x, 0.003, s > 0 ? -0.062 : -0.03, 0.035, 0.08, S, am, v === 'drum' ? {} : v === 'infdrum' ? twinO : clockO);
    },
    crossbow: (M, D, A, v, am) => {
      const x = 0.0198, y = -0.005, q = (s, n, o) => quiverIn(A, s, x, -0.07, 0.3, y, n, am, o), c = (s, o) => { const Ro = clusterIn(A, s * 0.046, -0.012, -0.07, 0.3, 6, am, Object.assign({ rr: 0.0155 }, o)); A.add('blk', rb(0.026, 0.012, 0.014, 0.002, s * 0.027, -0.012, -0.004), rb(0.026, 0.012, 0.014, 0.002, s * 0.027, -0.012, 0.16)); return Ro; };
      if (!v || v === 'hot') { q(-1, 2); q(1, 2); } else if (v === 'ext') { q(-1, 4); q(1, 4); } else if (v === 'quick') { q(-1, 3, { m: 'rub' }); q(1, 2, { m: 'rub' }); } else if (v === 'dual') { q(-1, 3); q(-1, 2, { row: 0.0145 }); q(1, 3); }
      else if (v === 'belt') for (const s of [-1, 1]) { q(s, 3, { m: 'strap' }); q(s, 2, { m: 'strap', row: 0.0145 }); } else for (const s of [-1, 1]) c(s, v === 'drum' ? {} : v === 'infdrum' ? { rim: 'brass' } : { rim: 'brass', clock: 1 });
    },
    harpoon: (M, D, A, v, am) => {
      const o0 = { R: 0.0046, spear: 1, p: 0.0175 }, x = 0.0296, y = 0.026, q = (s, n, o) => quiverIn(A, s, x, 0.0, 0.33, y, n, am, Object.assign({}, o0, o)), c = (s, o) => { clusterIn(A, s * 0.061, 0.02, 0.0, 0.33, 5, am, Object.assign({ rr: 0.0165 }, o0, o)); for (const f of [0.066, 0.257]) A.add('blk', rb(0.03, 0.014, 0.014, 0.002, s * 0.038, 0.022, f)); };
      if (!v || v === 'hot') { q(-1, 1); q(1, 1); } else if (v === 'ext') { q(-1, 2); q(1, 2); } else if (v === 'quick') { q(-1, 2, { m: 'rub' }); q(1, 1, { m: 'rub' }); } else if (v === 'dual') { q(-1, 2); q(-1, 1, { row: 0.018 }); q(1, 2); }
      else if (v === 'belt') for (const s of [-1, 1]) { q(s, 2, { m: 'strap' }); q(s, 1, { m: 'strap', row: 0.018 }); } else for (const s of [-1, 1]) c(s, v === 'drum' ? {} : v === 'infdrum' ? { rim: 'brass' } : { rim: 'brass', clock: 1 });
    },
    tesla: (M, D, A, v, am) => {
      const X0 = 0.05, j = (x, y, r, a, z, o) => M.in([x, y, 0], null, () => jarIn(M, r, a, z, am, o));
      if (!v) j(X0, 0, 0.03, -0.082, 0.044); else if (v === 'hot') { j(X0, 0, 0.03, -0.082, 0.044); M.in([X0, 0, 0], null, () => { bandIn(M, HOTR, 0.0304, -0.05, 0.009); bandIn(M, 'stl', 0.0304, -0.0425, 0.002); }); } else if (v === 'ext') j(X0, 0, 0.03, -0.108, 0.104);
      else if (v === 'quick') { j(X0, 0, 0.03, -0.082, 0.044); for (const f of [-0.052, -0.046]) M.in([X0, 0, 0], null, () => bandIn(M, 'rub', 0.0304, f, 0.0036)); M.in([X0, 0, 0.081], null, () => M.add('rub', tubeR([[0, 0.02, -0.004], [0, 0.016, 0.014], [0, 0, 0.022], [0, -0.016, 0.014], [0, -0.02, -0.004]], 0.0036, 6, 14))); }
      else if (v === 'dual') { j(X0 + 0.001, 0.0275, 0.0255, -0.082, 0.044); j(X0 + 0.001, -0.0275, 0.0255, -0.082, 0.044); for (const f of [-0.056, 0.018]) M.add('blk', Geo.xf(rb(0.012, 0.03, 0.01, 0.002, 0, 0, f), [X0 + 0.022, 0, 0])); }
      else if (v === 'drum') j(X0 + 0.012, -0.004, 0.042, -0.09, 0.052); else if (v === 'eternal') j(X0 + 0.009, 0, 0.038, -0.088, 0.05, { clock: 1, m: 'blk' });
      else if (v === 'infdrum') { j(X0 + 0.004, -0.002, 0.034, -0.088, 0.05, { m: 'blk' }); j(-X0 - 0.004, -0.002, 0.034, -0.088, 0.05, { m: 'blk' }); for (const s of [-1, 1]) for (const f of [-0.074, 0.036]) M.in([s * (X0 + 0.004), -0.002, 0], null, () => bandIn(M, 'brass', 0.035, f, 0.005)); }
      else { M.in([X0 + 0.018, 0.0, 0.02], null, () => canIn(M, 0.07, 0.078, 0.088, {})); beltIn(M, RND.pistol, am, [[X0 + 0.004, -0.002], [X0 + 0.006, 0.02], [X0 - 0.002, 0.038], [0.024, 0.044]], -0.02); }
    },
    lmg: (M, D, A, v, am) => boxGun(M, 'lmg', v, am), minigun: (M, D, A, v, am) => boxGun(M, 'minigun', v, am),
    flame: (M) => { M.in([0, -0.083, 0], null, () => tankIn(M, 0.062, -0.05, 0.28)); for (const f of [0.02, 0.13]) M.add('blk', sec([[-0.02, -0.014], [0.02, -0.014], [0.03, -0.034], [-0.03, -0.034]], f - 0.01, f + 0.01, 0.0016)); },
  };
  NOMAG.sxs = NOMAG.shotgun;
  // a drum in the place of the gun's own, for the two that come with one
  const OWN = { autoshotgun: [0.0545, -0.071], nail: [0.041, -0.05] };
  // what shows in the port over the chamber: a round lying in it. at: the port's middle, w: how long it is; on: 'bolt' if it moves with that
  const PORT = { pistol: [0.0122, 0.0085, 0.02, 0.031], shotgun: [0.0146, 0.03, 0.03, 0.06], autoshotgun: [0.0146, 0.03, 0.03, 0.06] };
  const magCache = {};
  // v: ext, drum, quick, dual, infdrum, eternal, belt, or none (its own, with a window for the rounds)
  // the guns with a box magazine: what each kind of magazine is
  const stickMag = (b, arch, S, v, am) => {
    const K = RND[S.rnd];
    if (OWN[arch] && v === 'none') { inLine(b, S, 0, () => b.add('metal', rb(S.w + 0.004, 0.03, S.d * 0.8, 0.003, 0, -0.012, 0))); b.in([0, OWN[arch][1], -S.f], null, () => drumIn(b, S, OWN[arch][0], Math.max(S.d + 0.002, oal(K) + 0.0115), am, { top: 1 })); }
    else if (MGZ[v]) MGZ[v](b, S, am);
    else if (v === 'dual' && arch === 'pistol') {
      // (end to end: the second hangs head down from the foot of the first)
      stickIn(b, S, 0, S.L, null); inLine(b, S, S.L + 0.007, () => { b.add('blk', rb(S.w + 0.007, 0.018, S.d + 0.007, 0.003, 0, 0, 0)); for (const sx of [-1, 1]) boltedIn(b, sx * (S.w / 2 + 0.0036), 0, 0.006, 0.0028, sx); });
      b.in([0, S.h - S.L - 0.0845, 0], [0, 0, Math.PI], () => { const T = Object.assign({}, S, { h: 0, f: 0, out: 0.002 }); b.in([0, 0, 0], null, () => { stickIn(b, T, 0, 0.077, am); lipsIn(b, T, -0.001, am); }); });
    } else if (v === 'dual') {
      const dx = S.w + 0.0072, s2 = S.out + 0.012, L = S.L; stickIn(b, S, 0, L, am, { face: -1 }); footIn(b, S, L); const T = Object.assign({}, S, { out: s2 - 0.003 }); b.in([dx, 0, 0], null, () => { stickIn(b, T, s2, L + 0.012, am, { face: 1 }); footIn(b, T, L + 0.012); lipsIn(b, T, s2 - 0.001, am); });
      // two clamps about the pair, drawn together by screws
      const c0 = Math.min(s2 + 0.012, L - 0.03), hs = L - S.out > 0.07 ? [c0 + 0.008, L - 0.03] : [(s2 + L) / 2 + 0.002]; for (const s of hs) inLine(b, S, s, () => { b.add('blk', sec(rrect(dx / 2, 0, dx + S.w + 0.0066, 0.017, 0.003, 2), -S.d / 2 - 0.004, S.d / 2 + 0.004, 0.0014)); for (const f of [-1, 1]) b.add('stl', Geo.xf(turn([[0.0034, 0], [0.0034, 0.0022], [0.0026, 0.003], [0.0014, 0.003], [0.0014, 0.0014], [0, 0.0014]], 6), [dx / 2, 0, -f * (S.d / 2 + 0.0036)], [0, f > 0 ? 0 : Math.PI, 0])); for (const sx of [0, 1]) b.add('stl', rb(0.0012, 0.0036, S.d * 0.56, 0.0004, sx ? dx + S.w / 2 + 0.0034 : -S.w / 2 - 0.0034, 0, 0)); });
    } else if (v === 'drum' || v === 'eternal') {
      const e = S.out + S.nk, W = Math.max(S.d + 0.002, oal(K) + 0.0115), R = S.R; stickIn(b, S, 0, e + 0.01, null); inLine(b, S, e, () => b.add(v === 'eternal' ? 'brass' : 'blk', rb(S.w + 0.0074, 0.0052, S.d + 0.006, 0.0016, 0, 0, 0)));
      inLine(b, S, e + 0.002, () => { b.add(v === 'eternal' ? 'blk' : 'metal', sec([[-S.w / 2 - 0.0026, 0], [S.w / 2 + 0.0026, 0], [R * 0.62, -R * 0.5], [-R * 0.62, -R * 0.5]], -S.d * 0.42, S.d * 0.42, 0.0022)); b.in([0, -R * 0.96, 0], null, () => drumIn(b, S, R, W, am, v === 'eternal' ? { clock: 1, m: 'blk', rim: 'blk', top: 1 } : { top: 1 })); });
    } else if (v === 'infdrum') {
      // (two drums hung to either side of a saddle, blacked, their rims of brass)
      const e = S.out + S.nk * 0.8, W = Math.max(S.d + 0.002, oal(K) + 0.0115), R = S.R * 0.84, X0 = R + 0.0035; stickIn(b, S, 0, e + 0.02, null, { m: 'blk' });
      inLine(b, S, e, () => { b.add('brass', rb(S.w + 0.0074, 0.0046, S.d + 0.006, 0.0014, 0, 0, 0)); b.add('blk', sec([[-S.w / 2 - 0.003, 0], [S.w / 2 + 0.003, 0], [X0 * 0.92, -R * 0.42], [X0 * 0.5, -R * 1.0], [S.w * 0.36, -R * 1.34], [-S.w * 0.36, -R * 1.34], [-X0 * 0.5, -R * 1.0], [-X0 * 0.92, -R * 0.42]], -S.d * 0.44, S.d * 0.44, 0.0026));
        for (const sx of [-1, 1]) b.in([sx * X0, -R * 0.98, 0], null, () => drumIn(b, S, R, W, am, { m: 'blk', rim: 'brass', ports: sx > 0 ? [[-0.72, 0.5]] : [[Math.PI - 0.5, Math.PI + 0.72]] })); });
    } else if (v === 'belt') {
      // (the can hangs under a short feeder; the belt comes out of its lid on the left and turns up into the feeder's side)
      const e = S.out + S.nk + 0.012, c = S.can, KB = K, x0 = -S.w / 2 - KB.r * 1.6; stickIn(b, S, 0, e, null); const Q = lineAt(S, e), xb = -Math.max(0, c[0] * 0.16);
      inLine(b, S, S.out + 0.009, () => b.add('blk', rb(S.w + 0.0066, 0.014, S.d + 0.005, 0.0026, 0, 0, 0)));
      b.in([xb, Q.h - KB.r * 5.2, -Q.f - Math.sin(Q.th) * 0.02], [Q.th, 0, 0], () => { b.add('metal', rb(S.w * 0.8, KB.r * 5.6, S.d * 0.5, 0.002, -xb, KB.r * 2.6, 0)); canIn(b, c[0], c[1], c[2], { bare: 1 }); const yq = KB.r * 5.2 + e - S.out - 0.004;
        beltIn(b, KB, am, [[x0 - xb - KB.r * 0.6, -0.004], [x0 - xb - KB.r * 1.4, yq * 0.34], [x0 - xb - KB.r * 0.9, yq * 0.72], [-S.w * 0.3 - xb, yq * 0.98]], 0); b.add('blk', rb(KB.r * 3.2, 0.0024, oal(KB) + 0.007, 0.0008, x0 - xb - KB.r * 0.6, 0.0018, 0)); });
    }
  };
  // gives { mag, drum, gun, head, port }: what goes in the magazine's group (about gp, its place), in the cylinder that turns (about its
  // middle), on the gun, on the end of its bolt (about that end), and in the port ('bolt' it rides on, or the gun)
  X.magParts = function (arch, v, am, gp, plated) {
    v = v || 'none'; am = am && NOSE[am] ? am : null; const key = arch + '|' + v + '|' + am + (plated ? '|p' : ''); if (magCache[key] !== undefined) return magCache[key]; let r = null;
    try {
      const S = STK[arch], N = NOMAG[arch], b = bag(), D = bag(), A = bag(), H = bag(), P = bag(), loc = arch === 'pistol' ? [0, 0, 0] : [0, -gp[1], -gp[2]]; if (arch === 'lmg' || arch === 'minigun' || arch === 'tesla') loc[0] = -gp[0];
      if (N) b.in(loc, null, () => N(b, D, A, v === 'none' ? null : v, v === 'hot' ? 'hot' : am, plated)); else if (S) b.in(loc, null, () => stickMag(b, arch, S, v, am));
      if (am && (arch === 'crossbow' || arch === 'harpoon')) headIn(H, am, arch === 'harpoon' ? 0.0062 : 0.0053);
      const q = am && PORT[arch]; if (q) { const K = Object.assign({}, S ? RND[S.rnd] : RND.shell), O = q[3]; if (K.hull) { K.cl = O * 0.86; K.bl = 0.006; P.add('void', rb(0.0008, 0.0212, O + 0.002, 0.0002, 0.0225, 0.03, q[2])); } else P.add('void', rb(0.0011, 0.0126, O, 0.0002, 0.0153, 0.004, 0.02), rb(0.0122, 0.0011, O, 0.0002, 0.0063, 0.0174, 0.02)); P.in([q[0], q[1], -(q[2] - O / 2 + 0.0008)], null, () => roundIn(P, K, am, 10)); }
      r = { mag: b.done(), drum: D.done(), gun: A.done(), head: H.done(), port: P.done() }; for (const k in r) for (const o of r[k]) o.g.computeBoundingSphere();
    } catch (e) { console.warn('gfx: no magazine', key, e); (X.propErr = X.propErr || {})[key] = String(e && e.stack).slice(0, 300); r = null; }
    return (magCache[key] = r);
  };
  // ---- what hangs under the barrel, from the origin down. dark: blacked steel, steel, poly, rub, glow (a wheel of brass, a lens) ----
  const lst = (b) => b.done(7);
  // the foot they share: a block with a jaw drawn up against the rail by two bolts, len long
  const clampIn = (b, len) => {
    b.add('dark', sec([[-0.0142, 0.002], [0.0142, 0.002], [0.016, -0.0015], [0.016, -0.0075], [0.0132, -0.011], [-0.0132, -0.011], [-0.016, -0.0075], [-0.016, -0.0015]], -len / 2, len / 2, 0.0013), sec([[0.0136, 0.0032], [0.0176, 0.001], [0.0186, -0.003], [0.0186, -0.0072], [0.0164, -0.0092], [0.0152, -0.0076], [0.0152, -0.0004]], -len / 2 + 0.003, len / 2 - 0.003, 0.0009));
    for (const f of [-len * 0.3, len * 0.3]) { b.in([0.0182, -0.004, -f], [0, -HX, 0], () => b.add('steel', turn([[0.0038, 0], [0.0038, 0.0024], [0.0032, 0.0031], [0.0018, 0.0031], [0.0018, 0.0012], [0, 0.0012]], 6))); b.in([-0.0156, -0.004, -f], [0, HX, 0], () => b.add('steel', turn([[0.0034, 0], [0.0034, 0.0014], [0.0028, 0.002], [0, 0.002]], 10), rb(0.0052, 0.0009, 0.0006, 0.0002, 0, 0, 0.0021))); }
  };
  const vgripIn = (b) => {
    clampIn(b, 0.058); b.add('poly', side([[0.024, -0.0095], [0.024, -0.0165], [0.017, -0.0235], [0.0178, -0.036], [0.0158, -0.045], [0.0178, -0.055], [0.0158, -0.064], [0.0178, -0.0745], [0.0168, -0.088], [0.0186, -0.0955], [-0.0186, -0.0955], [-0.0172, -0.088], [-0.0182, -0.03], [-0.0225, -0.0165], [-0.0225, -0.0095]], 0.0315, 0.0082, null, 0, 3));
    b.add('dark', side([[0.0192, -0.0945], [0.0192, -0.1015], [0.0165, -0.105], [-0.0165, -0.105], [-0.0192, -0.1015], [-0.0192, -0.0945]], 0.0335, 0.0045, null, 0, 2)); b.in([0, -0.105, 0], [-HX, 0, 0], () => b.add('steel', turn([[0.0062, -0.001], [0.0062, 0.0012], [0.0052, 0.0018], [0, 0.0018]], 14), rb(0.009, 0.0012, 0.0008, 0.0002, 0, 0, 0.002)));
    for (const s of [-1, 1]) { b.add('rub', side(rrect(-0.0008, -0.059, 0.0205, 0.058, 0.004, 2), 0.002, 0.0008, null, s * 0.0154)); for (let i = 0; i < 9; i++) b.add('rub', bar(0.018, 0.0034, 0.0014, [s * 0.0163, -0.0345 - i * 0.0061, 0.0008], [HX, 0, -s * HX])); }
  };
  ATT.vgrip = () => { const b = bag(); vgripIn(b); return lst(b); };
  // the gyro before the grip: a case with a round window either side and bearings on its middle line; gyrow: the wheel, about its own axle (x)
  const GY = [0, -0.036, -0.05];
  ATT.gyrow = () => { const b = bag(), r = 0.0186; b.in(null, [0, HX, 0], () => { b.add('glow', turn([[r - 0.0052, -0.0062], [r - 0.0006, -0.0066], [r, -0.006], [r, 0.006], [r - 0.0006, 0.0066], [r - 0.0052, 0.0062], [r - 0.0052, -0.0062]], 26)); b.add('steel', turn([[0, -0.0098], [0.0022, -0.0098], [0.0022, -0.006], [0.0048, -0.0052], [0.0048, 0.0052], [0.0022, 0.006], [0.0022, 0.0098], [0, 0.0098]], 12)); for (let i = 0; i < 3; i++) b.add('steel', rb((r - 0.004) * 2, 0.0034, 0.0044, 0.0009, 0, 0, 0, [0, 0, i * Math.PI / 3])); b.add('dark', Geo.xf(rb(0.004, 0.0024, 0.0137, 0.0004, 0, 0, 0), [0, r - 0.0028, 0]), Geo.xf(rb(0.004, 0.0024, 0.0137, 0.0004, 0, 0, 0), [0, -r + 0.0028, 0])); }); return lst(b); };
  ATT.gyrob = () => {
    const b = bag(); vgripIn(b); const [, y, z] = GY, f = -z, o = [[f - 0.029, y + 0.02], [f - 0.024, y + 0.027], [f + 0.018, y + 0.027], [f + 0.028, y + 0.016], [f + 0.028, y - 0.014], [f + 0.018, y - 0.025], [f - 0.02, y - 0.025], [f - 0.029, y - 0.016]];
    b.add('dark', side(o, 0.034, 0.0026, [circle(f, y, 0.0212, 24)]), sec([[-0.0132, 0.001], [0.0132, 0.001], [0.0132, -0.0112], [-0.0132, -0.0112]], 0.026, 0.074, 0.0012));
    for (const s of [-1, 1]) { b.in([s * 0.0168, y, z], [0, -s * HX, 0], () => { b.add('steel', turn([[0.0206, 0.0002], [0.021, 0.0022], [0.0244, 0.0022], [0.025, 0.0014], [0.025, -0.0006]].reverse(), 28)); b.add('dark', rb(0.044, 0.0068, 0.0026, 0.001, 0, 0, 0.0016), turn([[0.0062, 0.0012], [0.0062, 0.0042], [0.005, 0.0052], [0, 0.0052]], 14)); b.add('steel', turn([[0.0026, 0.005], [0.0026, 0.0062], [0, 0.0062]], 6)); for (let i = 0; i < 4; i++) { const a = i * HX + 0.785; b.add('steel', Geo.xf(turn([[0.0017, 0.0018], [0.0017, 0.003], [0, 0.003]], 6), [Math.cos(a) * 0.0229, Math.sin(a) * 0.0229, 0])); } }); }
    b.add('steel', tubeR([[-0.012, y - 0.022, z + 0.02], [-0.0165, y - 0.032, z + 0.034], [-0.017, -0.066, 0.004], [-0.0165, -0.078, 0.012]], 0.0016, 5, 12)); return lst(b);
  };
  ATT.gyro = () => ATT.gyrob().concat(ATT.gyrow().map((q) => ({ m: q.m, g: q.g.clone().translate(GY[0], GY[1], GY[2]) })));
  ATT.handstop = () => {
    const b = bag(); clampIn(b, 0.062); b.add('poly', side([[0.032, -0.0095], [0.031, -0.0145], [0.019, -0.0185], [0.0085, -0.029], [0.002, -0.0435], [-0.0045, -0.048], [-0.012, -0.0455], [-0.0145, -0.037], [-0.0125, -0.0255], [-0.0175, -0.0165], [-0.03, -0.0135], [-0.031, -0.0095]], 0.024, 0.0032, null, 0, 2)); for (let i = 0; i < 6; i++) { const t = i / 5; b.add('rub', bar(0.017, 0.0032, 0.0016, [0, -0.0205 - 0.0215 * t, -(0.0168 - 0.0142 * t)], [-HX - 0.72 + 0.5 * t, 0, 0])); }
    for (const s of [-1, 1]) b.add('dark', side([[0.013, -0.0165], [0.001, -0.031], [-0.0062, -0.042], [-0.0105, -0.0395], [-0.0098, -0.0245], [-0.012, -0.0165]], 0.0014, 0.0005, null, s * 0.0121)); return lst(b);
  };
  // the angled one: a wedge run forward and down, a swell behind for the palm, ribs up its face
  ATT.agrip = () => {
    const b = bag(); clampIn(b, 0.092); b.add('poly', side([[0.058, -0.0095], [0.058, -0.0155], [0.045, -0.0215], [0.012, -0.038], [-0.014, -0.057], [-0.027, -0.0625], [-0.0375, -0.0585], [-0.0415, -0.048], [-0.0405, -0.034], [-0.045, -0.0215], [-0.052, -0.0155], [-0.052, -0.0095]], 0.0285, 0.0068, null, 0, 3)); for (let i = 0; i < 9; i++) { const f = 0.038 - i * 0.0056, k = f > 0.012 ? 0.5 : 0.73; b.add('rub', bar(0.0175, 0.0036, 0.0022, [0, -0.0374 + (f - 0.012) * k, -f], [HX - Math.atan(k), 0, 0])); }
    for (const s of [-1, 1]) { b.add('rub', side([[0.028, -0.0185], [-0.006, -0.0405], [-0.0245, -0.0525], [-0.0335, -0.0455], [-0.0325, -0.031], [-0.037, -0.0185]], 0.0018, 0.0007, null, s * 0.0138)); for (let i = 0; i < 5; i++) b.add('rub', bar(0.03 - i * 0.0035, 0.0026, 0.0012, [s * 0.0146, -0.0225 - i * 0.0058, 0.0085 + i * 0.0032], [HX, 0, -s * HX])); } return lst(b);
  };
  // a pointer: a sealed box, its lens and a lamp's side by side in its face, a cap over its cell, a switch with a lead to it, screws at the seam
  ATT.laser = () => {
    const b = bag(); clampIn(b, 0.066); b.add('dark', sec([[-0.0175, -0.0095], [0.0175, -0.0095], [0.0205, -0.0135], [0.0205, -0.0295], [0.0165, -0.0345], [-0.0165, -0.0345], [-0.0205, -0.0295], [-0.0205, -0.0135]], -0.036, 0.04, 0.0022), sec([[-0.0212, -0.0205], [0.0212, -0.0205], [0.0212, -0.0225], [-0.0212, -0.0225]], -0.034, 0.038, 0.0004)); b.in([0, -0.02, 0], null, () => { b.add('steel', turn([[0.0088, 0.038], [0.0092, 0.0425], [0.0092, 0.0528], [0.0084, 0.054], [0.0072, 0.054], [0.0068, 0.047], [0, 0.047]], 20)); for (let i = 0; i < 10; i++) b.in(null, [0, 0, i * TAU / 10], () => b.add('steel', bar(0.008, 0.0018, 0.0009, [0, 0.009, -0.0472], [0, HX, 0]))); });
    b.in([0.0148, -0.0262, 0], null, () => b.add('dark', turn([[0.0046, 0.038], [0.0046, 0.0435], [0.0036, 0.0438], [0.0032, 0.0405], [0, 0.0405]], 12))); b.in([-0.0136, -0.0265, 0.036], [0, Math.PI, 0], () => b.add('steel', turn([[0.0066, -0.001], [0.0066, 0.004], [0.0056, 0.005], [0, 0.005]], 14), rb(0.0095, 0.0014, 0.001, 0.0003, 0, 0, 0.0052)));
    b.add('rub', rbx(0.013, 0.0022, 0.017, 0.0009, 0, -0.0352, 0.012), rbx(0.0024, 0.01, 0.018, 0.0009, -0.021, -0.0215, 0.012)); b.add('steel', rbx(0.0012, 0.0076, 0.022, 0.0003, 0.0206, -0.0265, -0.012)); for (const s of [-1, 1]) for (const z of [-0.03, 0.027]) b.in([s * 0.0203, -0.0262, z], [0, -s * HX, 0], () => b.add('steel', turn([[0.0018, 0], [0.0018, 0.0008], [0.0008, 0.0008], [0.0008, 0.0002], [0, 0.0002]], 6))); b.add('rub', tubeR([[-0.018, -0.03, 0.034], [-0.0235, -0.025, 0.05], [-0.022, -0.008, 0.066], [-0.0165, -0.001, 0.082]], 0.0017, 5, 12)); return lst(b);
  };
  // two legs folded forward: a yoke, a knuckle with its pin and spring to each, a leg that slides in its sleeve, a foot of rubber
  ATT.bipod = () => {
    const b = bag(); clampIn(b, 0.052); b.add('dark', rbx(0.03, 0.012, 0.03, 0.0024, 0, -0.0165, 0.002), rbx(0.05, 0.0095, 0.0135, 0.0024, 0, -0.0205, 0)); b.add('steel', prism(0.0036, 0.058, [0, -0.0205, 0], [0, 0, HX], 10));
    for (const s of [-1, 1]) b.in([s * 0.0245, -0.0212, 0], [-0.36, -s * 0.12, 0], () => {
      b.add('dark', side([[-0.0075, 0.0055], [-0.0088, -0.003], [-0.003, -0.0082], [0.012, -0.007], [0.012, 0.007], [-0.0025, 0.0082]], 0.0116, 0.0018), turn([[0.0054, 0.01], [0.0064, 0.012], [0.0064, 0.017], [0.0058, 0.0185], [0.0058, 0.06], [0.0068, 0.062], [0.0068, 0.072], [0.0052, 0.074]], 12)); b.add('steel', turn([[0.0042, 0.07], [0.0042, 0.124], [0, 0.124]], 10)); for (let i = 0; i < 5; i++) b.add('dark', turn([[0.0043, 0.081 + i * 0.0075], [0.0046, 0.0815 + i * 0.0075], [0.0046, 0.0835 + i * 0.0075], [0.0043, 0.084 + i * 0.0075]], 8));
      b.add('rub', turn([[0.0046, 0.119], [0.007, 0.121], [0.0076, 0.127], [0.0066, 0.135], [0, 0.1365]], 12)); b.in([s * 0.0064, 0, 0], [0, -s * HX, 0], () => b.add('steel', turn([[0.0046, -0.001], [0.0046, 0.0014], [0.0036, 0.0022], [0, 0.0022]], 6))); b.add('steel', rb(0.0034, 0.0044, 0.011, 0.001, s * 0.0072, 0, 0.066)); const c = []; for (let i = 0; i <= 60; i++) { const a = i / 6 * TAU; c.push([Math.cos(a) * 0.0021 - s * 0.0078, Math.sin(a) * 0.0021 + 0.001, -(0.004 + i * 0.00072)]); } b.add('steel', tubeR(c, 0.0006, 3, false)); });
    return lst(b);
  };
  // a second gun: a short launcher held to the barrel by two straps - its tube with the ribbed sleeve the hand closes on, the bomb in its
  // mouth, a receiver behind with a trigger in a guard of its own
  ATT.twin = () => {
    const b = bag(), y = -0.0345, R = 0.0228; clampIn(b, 0.06); b.add('dark', rbx(0.017, 0.012, 0.1, 0.002, 0, -0.014, -0.022));
    b.in([0, y, 0], null, () => { b.add('dark', turn([[0, -0.02], [0.0214, -0.02], [0.0214, 0.104], [R, 0.106], [R, 0.112], [0.0218, 0.114], [0.0198, 0.114], [0.0192, 0.07], [0, 0.07]], 28)); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.39; b.in([Math.sin(a) * 0.0199, Math.cos(a) * 0.0199, -0.098], [0, 0, Math.PI - a], () => b.add('steel', bar(0.0018, 0.03, 0.0016, [0, 0, 0], null))); } const rb1 = [[0.0214, -0.012], [0.0238, -0.01]]; for (let i = 0; i < 9; i++) { const q = -0.004 + i * 0.0082; rb1.push([0.0236, q], [0.0251, q + 0.001], [0.0251, q + 0.0046], [0.0236, q + 0.0056]); } rb1.push([0.0238, 0.07], [0.0214, 0.072]); b.add('poly', turn(rb1, 18));
      b.add('glow', turn([[0.0182, 0.07], [0.0182, 0.082], [0.0166, 0.093], [0.0118, 0.103], [0.005, 0.108], [0, 0.1085]], 20)); b.add('steel', turn([[0.0212, 0.0755], [0.0238, 0.076], [0.0238, 0.0835], [0.0212, 0.084]], 28)); });
    // (the receiver: a block with its corners off, a latch across the back, the bolt heads of its lock)
    b.add('dark', sec([[-0.0135, y + 0.0225], [0.0135, y + 0.0225], [0.0215, y + 0.0145], [0.0225, y - 0.008], [0.0155, y - 0.0225], [-0.0155, y - 0.0225], [-0.0225, y - 0.008], [-0.0215, y + 0.0145]], -0.055, -0.012, 0.0026)); b.add('poly', rbx(0.03, 0.026, 0.004, 0.0014, 0, y + 0.001, 0.0555)); b.in([0, y + 0.001, 0.0565], [0, Math.PI, 0], () => { b.add('steel', turn([[0.0076, -0.001], [0.0076, 0.0018], [0.0062, 0.003], [0, 0.003]], 16), rb(0.011, 0.0018, 0.0012, 0.0003, 0, 0, 0.0032)); for (const s of [-1, 1]) for (const q of [-1, 1]) b.add('steel', Geo.xf(turn([[0.0014, -0.001], [0.0014, 0.0012], [0, 0.0012]], 6), [s * 0.0118, q * 0.0095, 0])); });
    // (its own sight, a leaf laid along its left side: a rung for each range)
    b.add('dark', rb(0.003, 0.006, 0.05, 0.0008, -0.0262, y + 0.0175, 0.032)); b.in([-0.0272, y + 0.0175, -0.032], null, () => { for (let i = 0; i < 5; i++) b.add('steel', bar(0.0012, 0.0042, 0.0008, [-0.0008, 0, 0.018 - i * 0.009], [0, -HX, 0])); b.add('steel', prism(0.0026, 0.0062, [0.002, 0, 0.0235], [0, 0, HX], 10)); });
    for (const s of [-1, 1]) b.add('dark', rb(0.0052, 0.024, 0.0086, 0.0012, s * 0.0158, -0.0145, 0.0797)); b.add('dark', side([[-0.013, y - 0.0205], [-0.013, y - 0.038], [-0.018, y - 0.0435], [-0.046, y - 0.0435], [-0.052, y - 0.037], [-0.052, y - 0.0205], [-0.0485, y - 0.0205], [-0.0485, y - 0.0355], [-0.0445, y - 0.04], [-0.0195, y - 0.04], [-0.0165, y - 0.037], [-0.0165, y - 0.0205]], 0.0105, 0.0009)); b.add('steel', side([[-0.031, y - 0.02], [-0.025, y - 0.02], [-0.0275, y - 0.028], [-0.0265, y - 0.0345], [-0.029, y - 0.035], [-0.033, y - 0.029]], 0.005, 0.0011), rb(0.004, 0.009, 0.02, 0.0012, 0.0225, y + 0.002, -0.034), rb(0.003, 0.011, 0.007, 0.001, -0.0228, y - 0.001, -0.02));
    for (const s of [-1, 1]) boltedIn({ in: b.in, add: (m, g) => b.add('steel', g) }, s * 0.0186, -0.0145, -0.079, 0.0027, s); return lst(b);
  };
  // ---- the trigger group. T: the box the gun's own trigger stands in [its width, y0, y1, z0, z1]. X.trigParts(kind, T): the blade, in the
  // gun's measure; X.trigSide(kind): what goes on the gun's side over it, laid on that face (out of it is +x), from the plate's middle ----
  const BLUE = '#27324e,.9,.32', STRAW = '#7a5c34,.95,.34', PLUM = '#54405e,.95,.32', GOLDW = '#a8823c,1,.28', DKS = '#2b2a2c,.8,.42';
  X.trigParts = function (kind, T) {
    const b = bag(), H = T[2] - T[1] + 0.002, w = T[0], q = (l) => l.map((p) => [p[0] * H, p[1] * H]), at = [0, T[2] + 0.002, (T[3] + T[4]) / 2]; let s = q([[-0.15, 0], [0.15, 0], [0.09, -0.3], [0.0, -0.6], [0.02, -0.84], [0.12, -0.99], [0.02, -1.03], [-0.12, -0.84], [-0.15, -0.45]]);
    b.in(at, null, () => {
      if (kind === 't_match') { s = q([[-0.15, 0], [0.13, 0], [0.13, -0.98], [0.07, -1.05], [-0.05, -1.05], [-0.11, -0.98], [-0.13, -0.3]]); b.add(STRAW, side(s, w * 1.08, 0.001, [circle(0, -0.42 * H, 0.055 * H, 10), circle(0, -0.62 * H, 0.055 * H, 10), circle(0, -0.82 * H, 0.05 * H, 10)])); b.add(PLUM, side(q([[-0.13, -0.02], [0.14, -0.02], [0.14, -0.2], [-0.125, -0.2]]), w * 1.16, 0.0008)); b.add('stl', prism(0.0013, 0.007, [0, -0.9 * H, 0.004], [HX, 0, 0], 8), prism(0.0022, 0.002, [0, -0.9 * H, 0.0085], [HX, 0, 0], 6)); }
      else if (kind === 't_hair') { b.add('stl', side(q([[-0.02, 0], [0.12, 0], [0.08, -0.35], [0.05, -0.62], [0.1, -0.88], [0.17, -1.0], [0.1, -1.04], [0.0, -0.82], [-0.03, -0.5]]), w * 0.5, 0.0006)); b.add(BLUE, side(q([[-0.36, 0], [-0.2, 0], [-0.24, -0.35], [-0.31, -0.62], [-0.28, -0.8], [-0.35, -0.84], [-0.42, -0.6], [-0.4, -0.3]]), w * 0.86, 0.0009)); b.add('brass', prism(0.0018, w * 1.5, [0, -0.1 * H, -0.05 * H], [0, 0, HX], 10)); }
      else if (kind === 't_crit') { b.add(DKS, side(q([[-0.18, 0], [0.13, 0], [0.05, -0.28], [-0.05, -0.52], [0.0, -0.74], [0.22, -0.96], [0.36, -0.99], [0.2, -1.14], [-0.02, -1.0], [-0.17, -0.72], [-0.19, -0.4]]), w * 0.94, 0.0014, null, 0, 2)); for (let i = 0; i < 5; i++) b.add('#4e1715,.0,.8', new THREE.TorusGeometry(1, 0.2, 5, 12).rotateX(HX).scale(w * 0.62, 0.0052, 0.17 * H).translate(0, -(0.16 + i * 0.052) * H, 0.035 * H)); }
      else if (kind === 't_magic') { b.add(BLUE, side(s, w * 1.02, 0.0015, null, 0, 2)); for (const x of [-1, 1]) b.add(GOLDW, tubeR([[0.02, -0.12], [-0.05, -0.32], [-0.07, -0.56], [-0.05, -0.76], [0.03, -0.93]].map((p) => [x * w * 0.5, p[1] * H, -p[0] * H]), 0.0004, 4, 14)); }
      else if (kind === 't_time') { b.add('brass', side(s, w * 0.96, 0.0012)); const g = gearG(0.2 * H + 0.002, 14, w * 0.6, 0, 0.0016); g.rotateY(HX); g.translate(0, -0.2 * H, 0.2 * H); b.add('stl', g); }
      else if (kind === 't_auto') { b.add(DKS, side(s, w * 1.06, 0.0014, null, 0, 2)); for (let i = 0; i < 4; i++) b.add('stl', rb(w * 0.86, 0.0008, 0.0012, 0.0002, 0, -(0.36 + i * 0.11) * H, (i < 2 ? 0.045 - i * 0.035 : 0.006) * H + 0.0006)); }
      else b.add('stl', side(s, w * 1.02, 0.0014, null, 0, 2));
    });
    return b.done(9);
  };
  // the lever of a switch: a boss, an arm off it to the angle a, serrated at its end
  const leverIn = (b, m, L, a, r) => { b.in(null, [0, HX, 0], () => { b.add(m, Geo.xf(turn([[r, -0.001], [r, 0.0026], [r * 0.84, 0.0034], [0, 0.0034]], 18), null, [0, Math.PI, 0])); }); b.in([0.0026, 0, 0], [a, 0, 0], () => { b.add(m, side([[-r * 0.7, -r * 0.55], [L * 0.6, -0.0024], [L, -0.0032], [L + 0.0016, 0], [L, 0.0034], [L * 0.6, 0.003], [-r * 0.7, r * 0.55]], 0.0034, 0.0009)); for (let i = 0; i < 4; i++) b.add(m, bar(0.0056, 0.0013, 0.0009, [0.0016, 0, -(L - 0.0012 - i * 0.0022)], [0, 0, -HX])); }); };
  const plateIn = (b, m, L, h, t) => { b.add(m, side(rrect(0, 0, L, h, h * 0.28, 3), t * 2, 0.0008)); for (const s of [-1, 1]) b.in([t, 0, s * (L / 2 - h * 0.26)], [0, -HX, 0], () => b.add('stl', turn([[0.0016, -0.0004], [0.0016, 0.0006], [0.0006, 0.0006], [0.0006, 0], [0, 0]], 6))); };
  X.trigSide = function (kind) {
    const b = bag();
    if (kind === 't_match') { plateIn(b, 'blk', 0.034, 0.014, 0.0014); b.in([0.001, 0, 0.004], null, () => leverIn(b, STRAW, 0.0175, 0.35, 0.0056)); }
    else if (kind === 't_hair') { b.in(null, null, () => { b.in(null, [0, -HX, 0], () => b.add('brass', turn([[0.0062, -0.001], [0.0062, 0.0022], [0.005, 0.0032], [0, 0.0032]], 16))); for (let i = 0; i < 12; i++) b.in(null, [i * TAU / 12, 0, 0], () => b.add('brass', bar(0.003, 0.0014, 0.0008, [0.0006, 0.006, 0], null))); b.add('blk', rb(0.0008, 0.0014, 0.0092, 0.0002, 0.0034, 0, 0)); }); }
    else if (kind === 't_auto') { plateIn(b, 'blk', 0.044, 0.021, 0.0016); b.in([0.0012, -0.001, 0.009], null, () => leverIn(b, 'stl', 0.0225, 0.62, 0.0068)); for (let i = 0; i < 3; i++) { const a = 0.62 - i * 0.62; b.in([0.0016, -0.001 + Math.sin(a) * 0.0135, 0.009 - Math.cos(a) * 0.0135], [0, -HX, 0], () => b.add(i ? '#8f8c84,.1,.7' : '#7a2015,.1,.6', turn([[0.0011, 0], [0.0011, 0.0004], [0, 0.0004]], 8))); } }
    else if (kind === 't_crit') { plateIn(b, DKS, 0.034, 0.018, 0.0012); for (let i = 0; i < 6; i++) b.add('#8f8a80,.6,.5', i === 5 ? Geo.xf(rb(0.0005, 0.0126, 0.0007, 0.0001, 0, 0, 0), [0.0022, 0, 0.0002], [1.05, 0, 0]) : rb(0.0005, 0.0088 - (i % 2) * 0.0008, 0.0007, 0.0001, 0.0022, (i % 3 - 1) * 0.0004, -0.0052 + i * 0.0026, [0.06 * (i % 2 ? 1 : -1), 0, 0])); }
    else if (kind === 't_magic') { plateIn(b, BLUE, 0.038, 0.021, 0.0012); const sp = (cx, d) => { const p = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = d * (0.4 + t * 9.2), r = 0.0066 * (1 - t * 0.86); p.push([0.0022, Math.sin(a) * r * 0.95, cx + Math.cos(a) * r]); } return p; }; b.add(GOLDW, tubeR(sp(-0.0062, 1), 0.00042, 4, 40), tubeR(sp(0.0062, -1), 0.00042, 4, 40), side(rrect(0, 0, 0.0325, 0.0165, 0.0042, 3), 0.0005, 0, [rrect(0, 0, 0.0315, 0.0155, 0.0038, 3)], 0.0024)); }
    else if (kind === 't_time') { b.in([0.0006, 0, 0], [0, HX, 0], () => { b.add('brass', turn([[0.0165, 0.004], [0.0165, -0.002], [0.015, -0.003]].reverse(), 26)); clockIn(b, 0.0136); }); b.add('brass', prism(0.0022, 0.006, [0.002, 0.0185, 0], null, 10)); }
    else if (kind === 't_charge') {
      plateIn(b, 'blk', 0.076, 0.03, 0.0016); b.in([0.0145, 0, 0], null, () => { for (const f of [-0.031, 0.031]) b.add('blk', rb(0.022, 0.024, 0.006, 0.002, -0.002, 0, f)); b.add('lit', turn([[0, -0.028], [0.0042, -0.028], [0.0042, 0.028], [0, 0.028]], 10)); const c = []; for (let i = 0; i <= 11 * 10; i++) { const a = i / 10 * TAU; c.push([Math.cos(a) * 0.0088, Math.sin(a) * 0.0088, 0.026 - i * 0.052 / 110]); } b.add('#96552c,1,.3', tubeR(c, 0.0017, 5, false)); for (const s of [-1, 1]) b.add('stl', prism(0.0015, 0.06, [0.006, s * 0.0098, 0], [HX, 0, 0], 6)); });
      b.add('rub', tubeR([[0.012, 0.004, 0.034], [0.012, 0.003, 0.046], [0.006, -0.004, 0.05], [0.0, -0.01, 0.046]], 0.0022, 6, 12)); }
    else if (kind === 't_spin') {
      plateIn(b, 'blk', 0.056, 0.036, 0.0018); b.in([0.002, 0, 0], [0, -HX, 0], () => { b.add('blk', turn([[0.0185, 0], [0.0185, 0.004], [0.0166, 0.0052], [0.0166, 0.034], [0.0185, 0.0352], [0.0185, 0.0395], [0.0165, 0.0415], [0.008, 0.0415], [0.0074, 0.044], [0, 0.044]], 26)); for (let i = 0; i < 18; i++) b.in(null, [0, 0, i * TAU / 18], () => b.add('stl', bar(0.027, 0.0022, 0.0022, [0, 0.0164, -0.0196], [0, HX, 0]))); b.add('brass', turn([[0.0036, 0.0435], [0.0036, 0.0478], [0.0028, 0.0486], [0, 0.0486]], 10)); for (let i = 0; i < 4; i++) { const a = i * HX + 0.785; b.add('stl', Geo.xf(turn([[0.0016, 0.041], [0.0016, 0.0424], [0, 0.0424]], 6), [Math.cos(a) * 0.0135, Math.sin(a) * 0.0135, 0])); } });
      b.add('blk', rbx(0.022, 0.011, 0.016, 0.0018, 0.021, 0.021, 0.0)); b.add('rub', tubeR([[0.018, 0.021, 0.007], [0.018, 0.02, 0.022], [0.01, 0.014, 0.034], [0.0, 0.004, 0.036]], 0.0026, 6, 12)); }
    else return null;
    return b.done(9);
  };
  // the grip of a bolt: from its root at the origin out to the side (+x) and a little down; a turned arm, a knob cut in rings
  X.boltGrip = function (k) { const b = bag(); b.in(null, [0, -HX, 0], () => b.add('stl', turn([[0.0072 * k, -0.004], [0.0072 * k, 0.003], [0.0046 * k, 0.006], [0.0038 * k, 0.026 * k], [0.0052 * k, 0.029 * k]], 14), turn([[0.0052 * k, 0.0285 * k], [0.0092 * k, 0.0315 * k], [0.0102 * k, 0.036 * k], [0.0102 * k, 0.049 * k], [0.0086 * k, 0.0535 * k], [0, 0.0545 * k]], 18))); for (let i = 0; i < 4; i++) b.in(null, [0, -HX, 0], () => b.add('blk', turn([[0.0101 * k, (0.0368 + i * 0.0032) * k], [0.0108 * k, (0.0374 + i * 0.0032) * k], [0.0108 * k, (0.0386 + i * 0.0032) * k], [0.0101 * k, (0.0392 + i * 0.0032) * k]], 18))); return b.done(9); };
  // the same parts for the other side of the gun
  X.flipX = (l) => l && (l.flip || (l.flip = l.map((q) => {
    const g = q.g.clone(), n = g.index ? g.index.count : g.attributes.position.count;
    for (const a of ['position', 'normal']) { const A = g.attributes[a]; for (let i = 0; i < A.count; i++) A.setX(i, -A.getX(i)); }
    if (g.index) { for (let i = 0; i < n; i += 3) { const t = g.index.getX(i); g.index.setX(i, g.index.getX(i + 1)); g.index.setX(i + 1, t); } }
    else for (const k in g.attributes) { const A = g.attributes[k], s = A.itemSize, v = A.array; for (let i = 0; i < n; i += 3) for (let j = 0; j < s; j++) { const a = i * s + j, t = v[a]; v[a] = v[a + s]; v[a + s] = t; } }
    return { g, m: q.m };
  })));
  // a gun's own trigger taken out of the shape it is cast in, for another in its place: what lies whole inside the box (lo, hi in the
  // measure of m, the place of the shape). null: nothing of it is there
  X.cutBox = function (geo, m, lo, hi) {
    const P = geo.attributes.position, I = geo.index; if (!P) return null; const n = I ? I.count : P.count, v = new THREE.Vector3(), inside = new Uint8Array(P.count), keep = []; let cut = 0;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); inside[i] = v.x > lo[0] && v.x < hi[0] && v.y > lo[1] && v.y < hi[1] && v.z > lo[2] && v.z < hi[2] ? 1 : 0; }
    for (let i = 0; i < n; i += 3) { const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2; if (inside[a] && inside[b] && inside[c]) cut++; else keep.push(a, b, c); }
    if (!cut) return null; const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(keep); return g;
  };
  // ---- the cores of the elements, set in a gun's side or at a blade's root: as they lie on the ground, half sunk in a cradle. X.coreParts(
  // element, reach): along the bore about its middle, out of the side is +x, the face it is set on at x = 0 (its foot goes in by reach) ----
  const CORE = {
    fire: { cap: '#4a4038,.8,.5', fill: (b, R, L) => { b.add('core', turn([[0, -L], [R * 0.62, -L], [R * 0.7, 0], [R * 0.62, L], [0, L]], 9)); for (let i = 0; i < 22; i++) { const a = i * 2.399, f = (i / 21 - 0.5) * L * 1.86, q = R * (0.27 + 0.09 * ((i * 7) % 5) / 4), g = new THREE.IcosahedronGeometry(q, 0); g.rotateX(i * 1.3); g.rotateY(i * 0.7); g.translate(Math.cos(a) * R * 0.64, Math.sin(a) * R * 0.64, -f); b.add('#17110f,.0,.95', g); } } },
    water: { cap: '#59636a,.9,.34', fill: (b, R, L) => {
      // (dark water, the light in it: along its face, in what drifts below and in the beads that rise)
      b.add('#0f2c40,.1,.14', side([[-L, -R * 0.8], [L, -R * 0.8], [L, R * 0.16], [L * 0.5, R * 0.22], [0, R * 0.14], [-L * 0.5, R * 0.2], [-L, R * 0.16]], R * 1.3, R * 0.3, null, 0, 2));
      for (const [y, a, r] of [[0.15, 0.05, 0.05], [-0.22, 0.09, 0.034], [-0.5, 0.07, 0.03]]) { const p = []; for (let k = 0; k <= 10; k++) p.push([R * (y > 0 ? 0.665 : 0.675), R * (y + a * Math.sin(k * 1.15 + y * 9)), L * 0.94 * (1 - k / 5)]); b.add('core', tubeR(p, R * r, 4, false)); }
      for (const [f, h, q] of [[0.3, -0.12, 0.1], [0.46, 0.0, 0.07], [-0.36, -0.52, 0.09], [-0.12, -0.2, 0.06], [0.08, -0.62, 0.08], [-0.62, 0.02, 0.06], [0.66, -0.34, 0.07]]) b.add('#a9c4cf,.1,.1', new THREE.IcosahedronGeometry(R * q, 1).translate(R * 0.68, h * R, -f * L)); } },
    ice: { cap: '#8b939b,.92,.28', fill: (b, R, L) => { [[0, 0, 0.36, 0.96, 0.02], [0.3, 0.34, 0.24, 0.66, 0.22], [0.36, -0.36, 0.26, 0.7, -0.2], [0.1, 0.42, 0.2, 0.5, -0.32], [0.44, 0.02, 0.2, 0.56, 0.12]].forEach(([x, y, r, l, a], i) => { b.in([x * R, y * R, 0], [a, i * 0.1 - 0.2, i], () => b.add(i === 0 ? 'core' : '#b3cad4,.05,.16', turn([[0, -l * L], [r * R * 0.8, -l * L * 0.82], [r * R, l * L * 0.6], [0, l * L]], 6))); }); } },
    volt: { cap: '#5b564d,.85,.4', fill: (b, R, L) => { b.add('core', turn([[0, -L], [R * 0.4, -L], [R * 0.4, L], [0, L]], 12)); const c = [], n = 7; for (let i = 0; i <= n * 9; i++) { const a = i / 9 * TAU; c.push([Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66, L * 0.86 - i * L * 1.72 / (n * 9)]); } b.add('#96552c,1,.3', tubeR(c, R * 0.11, 4, false)); for (const s of [-1, 1]) b.add('#b3aa94,.0,.4', turn([[R * 0.4, s * L * 0.9 - R * 0.12], [R * 0.8, s * L * 0.9 - R * 0.08], [R * 0.8, s * L * 0.9 + R * 0.08], [R * 0.4, s * L * 0.9 + R * 0.12]], 14)); } },
    wind: { cap: '#5f665d,.88,.36', fill: (b, R, L) => { for (let i = 0; i < 5; i++) { const P = [], n = 10, at = (t, r, e) => { const a = i / 5 * TAU + t * 2.1 + e; return [Math.cos(a) * r, Math.sin(a) * r, L * (1 - 2 * t)]; }; for (let j = 0; j < n; j++) { const t = j / n, u = (j + 1) / n; for (const e of [0, 0.06]) { const a = at(t, R * 0.16, e * 3), c = at(t, R * 0.8, e), d = at(u, R * 0.16, e * 3), f = at(u, R * 0.8, e); if (e) P.push(...a, ...d, ...c, ...c, ...d, ...f); else P.push(...a, ...c, ...d, ...c, ...f, ...d); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); b.add('#5f6a60,.9,.38', g); } b.add('core', turn([[0, -L], [R * 0.26, -L], [R * 0.26, L], [0, L]], 10)); } },
    earth: { cap: '#544f3e,.8,.5', fill: (b, R, L) => { b.add('core', turn([[0, -L], [R * 0.5, -L], [R * 0.5, L], [0, L]], 8)); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, l = L * (0.62 + 0.3 * ((i * 5) % 4) / 3), e = (i % 2 ? 1 : -1) * (L - l); b.in([Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, e], null, () => b.add('#4a453d,.0,.9', turn([[0, -l], [R * 0.225, -l], [R * 0.225, l * 0.96], [R * 0.15, l], [0, l]], 6))); } } },
    chaos: { cap: '#242429,.85,.4', fill: (b, R, L) => {
      b.add('core', turn([[0, -L], [R * 0.44, -L], [R * 0.44, L], [0, L]], 9)); ['#7a2a14', '#1f5a78', '#93aeb9', '#6b4a94', '#5f7a60', '#7d6226'].forEach((h, i) => {
        const a = i / 6 * TAU, l = L * (0.52 + 0.13 * ((i * 5) % 4)), e = (i % 2 ? 1 : -1) * (L - l); b.in([Math.sin(a) * R * 0.58, Math.cos(a) * R * 0.58, e], [0, 0, -a], () => { b.add('#101014,.4,.26', sec([[-R * 0.19, -R * 0.1], [-R * 0.13, R * 0.2], [R * 0.13, R * 0.2], [R * 0.19, -R * 0.1]], -l, l, R * 0.05)); });
        for (const q of [-1, 1]) { const c = a + 0.52, g = new THREE.OctahedronGeometry(R * 0.23, 0); g.scale(0.75, 1, 2.3); g.rotateY(0.35 * q); g.rotateZ(-c); g.translate(Math.sin(c) * R * 0.66, Math.cos(c) * R * 0.66, q * L * (0.25 + 0.1 * ((i * 7) % 5))); b.add((q > 0 ? h : ['#93aeb9', '#7d6226', '#7a2a14', '#5f7a60', '#1f5a78', '#6b4a94'][i]) + ',.1,.3', g); } }); } },
  };
  const coreC = {};
  X.coreParts = function (el, foot, k) {
    const C = CORE[el] || CORE.fire, key = el + '|' + (foot || 0).toFixed(3) + '|' + (k || 1); if (coreC[key]) return coreC[key]; k = k || 1; const b = bag(), R = 0.0098 * k, L = 0.0135 * k, x = 0.0072 * k, m = C.cap, rc = R * 1.26;
    // the cradle: a plate with its corners bolted down, a cheek at each end, a trough behind the glass
    b.add('blk', side(rrect(0, 0, 0.05 * k, 0.026 * k, 0.005 * k, 3), 0.0032 * k + foot * 2, 0.0009 * k)); b.add('void', side(rrect(0, 0, L * 2, R * 2.04, 0.002 * k, 2), 0.0008, 0, null, 0.0018 * k)); for (const f of [-1, 1]) for (const h of [-1, 1]) b.in([0.0016 * k, h * 0.0099 * k, f * 0.0215 * k], [0, -HX, 0], () => b.add('stl', turn([[0.0019 * k, -0.0005], [0.0019 * k, 0.0009 * k], [0.0009 * k, 0.0009 * k], [0.0009 * k, 0.0002], [0, 0.0002]], 6)));
    b.in([x, 0, 0], null, () => {
      for (const s of [-1, 1]) { b.in(null, [0, s > 0 ? 0 : Math.PI, 0], () => { b.add(m, turn([[R * 0.7, L * 0.94], [R * 1.12, L * 0.95], [rc, L * 1.05], [rc, L * 1.5], [R * 1.06, L * 1.62], [R * 0.52, L * 1.62], [R * 0.46, L * 1.74], [0, L * 1.74]], 22)); for (let i = 0; i < 16; i++) b.in(null, [0, 0, i / 16 * TAU], () => b.add(m, bar(L * 0.4, 0.0018 * k, 0.0009 * k, [0, rc - 0.0001, -L * 1.28], [0, HX, 0]))); b.add('brass', turn([[R * 0.3, L * 1.72], [R * 0.3, L * 1.82], [0, L * 1.82]], 8)); }); }
      for (const a of [0.86, -0.86]) b.add(m, prism(0.0015 * k, L * 2.1, [Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08, 0], [HX, 0, 0], 8)); C.fill(b, R, L * 0.96); b.add('glass', turn([[R * 0.95, -L], [R * 0.95, L]], 20)); });
    // (what is sunk in the cradle is left out)
    const sunk = 0.0018 * k, own = foot * 2; return (coreC[key] = b.done(9).map((q) => (q.m === 'blk' && own ? q : { g: seen(q.g, (p) => p[0] < sunk && p[3] < sunk && p[6] < sunk), m: q.m })));
  };
  })();
  X.attGeo = function (name, r) { const k = name + (r ? '|' + r.toFixed(4) : ''); if (attC[k] !== undefined) return attC[k]; let o = null; try { o = ATT[name] ? ATT[name](r) : null; } catch (e) { console.warn('gfx: no attachment', name, e); (X.propErr = X.propErr || {})[name] = String(e && e.stack).slice(0, 300); o = null; } return (attC[k] = o); };

  // ---- a body built of blocks, given one skin: the boxes, balls, rods and cones hung on a joint (they move as one anyway) are melted
  // into one surface for each joint and material. The joints, what moves them and what a shot hits are untouched. A part the model
  // moves by itself (anything its animate() moves, anything it keeps hold of) is left as it is; so is a part too thin to survive ----
  const fuseCache = new Map(), HARD = { golem: 1, beetle: 1, knight: 1, gargoyle: 1 }, NOFUSE = { skeleton: 1, mimic: 1, slime: 1, eye: 1 };
  const POSES = [{ walk: 0.7, mv: 1, atk: 0, wind: 0, flinch: 0, t: 1.3 }, { walk: 2.9, mv: 1, atk: 1, wind: 0, flinch: 0, t: 2.7, throwing: true }, { walk: 4.1, mv: 0, atk: 0, wind: 1, flinch: 1, t: 4.1, stunned: true }, { walk: 5.3, mv: 0.5, atk: 0.5, wind: 0.5, flinch: 0.5, t: 7.9 }];
  // What the melting of one kind of body came to (o.recipe names the kind: enemies.js buildModel), kept so that the next body of that
  // kind skips the search - which parts its animate() moves, what it keeps hold of, the key of every melted shape - and is given the
  // same melted shapes in the same places at once. A step: { g: the joint (its place in the body's traversal), m: the material (its
  // place in [skin, sec, ...model.mats]), rm: the parts it replaces (places in the traversal), ck: what each of them must be, geo }.
  // A body that is not built exactly alike (a part chosen by a throw of the dice, another count) fails the check and is melted the
  // long way, as before.
  const recipes = new Map();
  const recipeFits = (R, all, fixed) => {
    if (all.length !== R.n) return false;
    for (const s of R.steps) {
      const g = all[s.g], mat = fixed[s.m]; if (!g || g.isMesh || !mat) return false;
      for (let i = 0; i < s.rm.length; i++) {
        const c = all[s.rm[i]], k = s.ck[i];
        if (!c || !c.isMesh || c.parent !== g || c.material !== mat || c.geometry !== k[0] || !c.visible || c.children.length) return false;
        if (c.position.x !== k[1] || c.position.y !== k[2] || c.position.z !== k[3] || c.scale.x !== k[4] || c.scale.y !== k[5] || c.scale.z !== k[6] || c.quaternion.x !== k[7] || c.quaternion.y !== k[8] || c.quaternion.z !== k[9] || c.quaternion.w !== k[10]) return false;
      }
    }
    return true;
  };
  X.fuse = function (inner, model, M, plan, o) {
    const S = X.S, PG = G.Props && G.Props.PG; if (!S || !PG || NOFUSE[plan]) return 0;
    o = o || {};
    const kind = new Map([[PG.box, 0], [PG.rbox, 0], [PG.sph, 1], [PG.cyl, 2], [PG.cyl8, 2], [PG.cone, 3]]);
    const all = []; inner.traverse((v) => all.push(v));
    // (a kind melted before: its steps again, after every part they touch is checked to be where and what it was)
    const rk = o.recipe && M ? o.recipe : null, rfix = rk ? [M.skin, M.sec].concat((model && model.mats) || []) : null;
    if (rk) {
      const R = recipes.get(rk);
      if (R && recipeFits(R, all, rfix)) {
        for (const s of R.steps) { const g = all[s.g], nm = new THREE.Mesh(s.geo, rfix[s.m]); nm.castShadow = true; g.add(nm); for (const i of s.rm) g.remove(all[i]); }
        return R.made;
      }
    }
    const rec = rk ? { n: all.length, steps: [], made: 0 } : null, at = rk ? new Map(all.map((v, i) => [v, i])) : null;
    // what the model keeps hold of
    const held = new Set(), seen = new Set();
    const walk = (v, d) => {
      if (!v || typeof v !== 'object' || d > 5 || seen.has(v)) return; seen.add(v);
      if (v.isObject3D) { if (v.isMesh) held.add(v); return; }
      if (v.isMaterial || v.isBufferGeometry || v.isTexture || v.isVector3 || v.isColor || v.isQuaternion || v.isEuler) return;
      for (const k in v) walk(v[k], d + 1);
    };
    walk(model, 0);
    // what its animate() moves by itself: try some poses, see which meshes moved, put everything back
    if (model.animate && !o.still) {
      const snap = all.map((v) => [v.position.clone(), v.quaternion.clone(), v.scale.clone(), v.visible]);
      let ok = true;
      try {
        for (const a of POSES) {
          model.animate(a);
          for (let i = 0; i < all.length; i++) { const v = all[i], q = snap[i]; if (v.isMesh && (!v.position.equals(q[0]) || !v.quaternion.equals(q[1]) || !v.scale.equals(q[2]) || v.visible !== q[3])) held.add(v); }
        }
      } catch (e) { ok = false; }
      for (let i = 0; i < all.length; i++) { const v = all[i], q = snap[i]; v.position.copy(q[0]); v.quaternion.copy(q[1]); v.scale.copy(q[2]); v.visible = q[3]; }
      if (!ok) return 0;
    }
    const hard = !!HARD[plan], fixed = M ? [M.skin, M.sec].concat((model && model.mats) || []) : null, inv = new THREE.Quaternion(), m4 = new THREE.Matrix4();
    const rnd = o.round || (hard ? 0.3 : 0.62), blend = o.blend || (hard ? 0.025 : 0.075);
    let made = 0;
    for (const g of all) {
      if (g.isMesh || !g.children.length) continue;
      // (a body's own two materials; or, where parts are chosen one by one, whatever plain material they wear)
      for (const mat of fixed || [...new Set(g.children.filter((c) => c.isMesh && c.material && !Array.isArray(c.material) && !c.material.transparent).map((c) => c.material))]) {
        const P = [];
        for (const c of g.children) {
          if (!c.isMesh || c.material !== mat || !kind.has(c.geometry) || held.has(c) || (o.pick && !o.pick(c)) || !c.visible || c.children.length) continue;
          const sx = Math.abs(c.scale.x), sy = Math.abs(c.scale.y), sz = Math.abs(c.scale.z), t = kind.get(c.geometry);
          if (!(sx > 0 && sy > 0 && sz > 0)) continue;
          const e = m4.makeRotationFromQuaternion(inv.copy(c.quaternion).invert()).elements.slice(0, 11);
          P.push({ c, t, sx, sy, sz, e, x: c.position.x, y: c.position.y, z: c.position.z,
            thin: t === 0 ? Math.min(sx, sy, sz) : t === 1 ? Math.min(sx, sy, sz) * 2 : Math.min(Math.min(sx, sz) * 2, sy),
            ext: t === 0 ? Math.hypot(sx, sy, sz) / 2 : t === 1 ? Math.max(sx, sy, sz) : Math.hypot(Math.max(sx, sz), sy / 2) });
        }
        if (!P.length) continue;
        const box = (list) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of list) { lo[0] = Math.min(lo[0], q.x - q.ext); lo[1] = Math.min(lo[1], q.y - q.ext); lo[2] = Math.min(lo[2], q.z - q.ext); hi[0] = Math.max(hi[0], q.x + q.ext); hi[1] = Math.max(hi[1], q.y + q.ext); hi[2] = Math.max(hi[2], q.z + q.ext); } return [lo, hi]; };
        let [lo, hi] = box(P);
        const L0 = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), cell = o.free ? Math.max(0.011, L0 / 34) : Math.min(0.07, Math.max(0.011, L0 / 34));
        // the distance from a point to one part (a part: a box, a ball, a rod, a cone as the body was built; or a ball put at a joint)
        const sd1 = (q, x, y, z) => {
          if (q.t === 4) return Math.hypot(x - q.x, y - q.y, z - q.z) - q.r;
        const e = q.e, px = x - q.x, py = y - q.y, pz = z - q.z, lx = e[0] * px + e[4] * py + e[8] * pz, ly = e[1] * px + e[5] * py + e[9] * pz, lz = e[2] * px + e[6] * py + e[10] * pz;
          let v;
          if (q.t === 0) { const hx = q.sx / 2, hy = q.sy / 2, hz = q.sz / 2; v = S.box(lx, ly, lz, 0, 0, 0, hx, hy, hz, Math.min(hx, hy, hz) * rnd); }
          else if (q.t === 1) v = S.ell(lx, ly, lz, 0, 0, 0, q.sx, q.sy, q.sz);
          else {
            const r = Math.min(q.sx, q.sz), qx = lx * r / q.sx, qz = lz * r / q.sz;
            if (q.t === 2) { const rr = Math.min(r, q.sy / 2) * rnd * 0.65, dr = Math.hypot(qx, qz) - r + rr, dy = Math.abs(ly) - q.sy / 2 + rr; v = Math.hypot(Math.max(dr, 0), Math.max(dy, 0)) + Math.min(Math.max(dr, dy), 0) - rr; }
            else v = S.cone(qx, ly, qz, 0, -q.sy / 2 + r * 0.35, 0, 0, q.sy / 2 - r * 0.1, 0, r * 0.92, r * 0.1);
          }
          return v;
        };
        const use = P.filter((q) => q.thin >= cell * 2.2);
        if (!use.length || (use.length === 1 && use[0].t !== 0)) continue;   // (a ball or a rod alone is already what it should be)
        // (a ball at the pivot this part of the body turns on, as thick as the limb that ends there: a knee, an elbow, a shoulder then stays
        // closed however it bends - the end of the next limb is always inside the ball)
        if (!o.free) {
          let best = null, bd = 1e9; for (const q of use) { const v = sd1(q, 0, 0, 0); if (v < bd) { bd = v; best = q; } }
          if (best && best.t !== 1 && bd < best.thin * 0.45 && bd > -best.thin * 0.5) use.push({ t: 4, x: 0, y: 0, z: 0, r: best.thin * 0.5, thin: best.thin, ext: best.thin * 0.5, c: null });
        }
        [lo, hi] = box(use);
        const L = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), k = Math.min(o.free ? 0.4 : 0.12, Math.max(0.012, L * blend)), pad = k + cell * 2;
        const uvm = (mat.userData && mat.userData.uvk) || 1.5, key = rnd.toFixed(2) + ',' + blend.toFixed(3) + ',' + cell.toFixed(4) + ',' + uvm + use.map((q) => q.t + ',' + (q.c ? [q.x, q.y, q.z, q.sx, q.sy, q.sz, q.c.quaternion.x, q.c.quaternion.y, q.c.quaternion.z, q.c.quaternion.w] : [q.r]).map((v) => v.toFixed(3)).join(',')).join('|');
        let geo = fuseCache.get(key);
        if (geo === undefined) {
          const fn = (x, y, z) => { let d = 1e9; for (let n = 0; n < use.length; n++) { const v = sd1(use[n], x, y, z); d = n ? S.smin(d, v, k) : v; } return d; };
          geo = null;
          try {
            const t0 = performance.now();
            const gm = S.mesh(fn, [lo[0] - pad, lo[1] - pad, lo[2] - pad], [hi[0] + pad, hi[1] + pad, hi[2] + pad], cell);
            if (gm.attributes.position && gm.attributes.position.count >= 12) {
              // (the texture at one grain on every part, whatever its size)
              const ps = gm.attributes.position, nr = gm.attributes.normal, uv = gm.attributes.uv, uvk = o.free ? (mat.userData && mat.userData.uvk) || 2.4 / L : uvm;   // (a guardian's part is metres across: the texture by the part, not by the metre)
              for (let n = 0; n < ps.count; n++) { const ax = Math.abs(nr.getX(n)), ay = Math.abs(nr.getY(n)), az = Math.abs(nr.getZ(n)), x = ps.getX(n) * uvk, y = ps.getY(n) * uvk, z = ps.getZ(n) * uvk; if (ax >= ay && ax >= az) uv.setXY(n, z, y); else if (ay >= az) uv.setXY(n, x, z); else uv.setXY(n, x, y); }
              geo = gm;
            }
            X.stats.fuse = (X.stats.fuse || 0) + (performance.now() - t0); X.stats.fused = (X.stats.fused || 0) + 1;
          } catch (e2) { geo = null; }
          fuseCache.set(key, geo);
        }
        if (!geo) continue;
        const nm = new THREE.Mesh(geo, mat); nm.castShadow = true; g.add(nm);
        if (rec) { const rm = use.filter((q) => q.c).map((q) => q.c); rec.steps.push({ g: at.get(g), m: fixed.indexOf(mat), geo, rm: rm.map((c) => at.get(c)), ck: rm.map((c) => [c.geometry, c.position.x, c.position.y, c.position.z, c.scale.x, c.scale.y, c.scale.z, c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w]) }); }
        for (const q of use) if (q.c) g.remove(q.c);
        made++;
      }
    }
    if (rec) { rec.made = made; recipes.set(rk, rec); }
    return made;
  };
  // the shapes' own tools, for the files that build more of them (js/groundlook.js)
  // (what the guns and their rounds are put together from, and the tables they stand in: js/carbine.js)
  X.gunKit = () => ({ GN, SHOT, gpart, tubeZ, rodG, bandZ, gripG, stockG, sPost, sRing, sPeep, sNotch, tg, tgs });
  X._kit = { ext, sec, side, rb, lathe, boxUV, circle, arcRing, rrect, loft, straight, hl, gemG, ringY, ball, spike, prism, rbx, tubeR, sheet, strip, wire, lump, brokenStone, spl, toZ };
})();
