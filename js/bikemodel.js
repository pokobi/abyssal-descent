'use strict';
// 二輪兵: the machine itself, its shape and its moving parts. Nothing here decides or plays anything: js/bikefx.js sets it as it stands.
//   BM.build()            a machine of its own: { root, body, steer, slide, wf, arm, wr, shocks, noz, grip, peg, seat, set(s) }
//   BM.set(b, s)          s { steer, roll (how far the wheels have turned, rad), rf (the front wheel's, if another), df, dr (each wheel up into its
//                         arch, metres), core 0..1, burn 0..1 (the pipes), heat 0..1 (the tyres), t }
//   BM.mats() BM.shapes() its surfaces and its parts, made once a session
// It faces +z as the figures do, y from the ground under its wheels, in a man's own measure. Its parts are laid down where they stand on the
// whole machine and only then put in the frame of the joint that carries them.
(function () {
  const BM = (G.BikeModel = {}), X = G.GFX, U = G.U, TAU = Math.PI * 2, HP = Math.PI / 2;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), clamp = U.clamp, lerp = U.lerp;
  // where things are: the two axles, the head the fork turns in, the pivot of the swinging arm
  const N = (BM.N = { rf: 0.4, rr: 0.38, af: [0, 0.4, 1.02], ar: [0, 0.38, -0.84], head: [0, 0.98, 0.42], piv: [0, 0.37, -0.3], grip: [0.43, 1.13, 0.16], peg: [0.285, 0.3, 0.05], seat: [0, 0.73, -0.34], fire: [0, 0.585, 0.255] });
  const RAKE = -Math.atan2(N.af[2] - N.head[2], N.head[1] - N.af[1]);
  N.base = N.af[2] - N.ar[2];

  // ================================================================ its surfaces, in their own colours
  if (X && X.EXSRC) {
    // black lacquer: chipped to the steel along scratches, dust and soot in the low places
    X.EXSRC.bikeBlack = [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 16., 2.), n3 = vnoise(uv * 180., 180., 3.);
  float chip = smoothstep(.655, .675, fbm(uv, 7., 4.) * .62 + n2 * .38);
  float scr = smoothstep(.9, .97, ridge(uv, 6., 5.)) * smoothstep(.5, .68, fbm(uv, 3., 6.));
  float bare = max(chip, scr * .75), rust = smoothstep(.45, .7, fbm(uv, 9., 7.)) * bare, dust = smoothstep(.42, .78, n1 + (n2 - .5) * .25);
  vec3 lac = mix(vec3(.17, .165, .17), vec3(.3, .265, .225), dust * .55) * (.94 + (n3 - .5) * .1);
  vec3 mc = mix(vec3(.66, .65, .62), vec3(.4, .24, .14), rust);
  col = S(mix(lac, mc, bare)); h = .55 - bare * .12 + (n3 - .5) * .02;
  rough = mix(.34 + dust * .3 + (n2 - .5) * .1, .42 + rust * .4, bare); metal = mix(.25, .9 * (1. - rust * .8), bare);
}`];
    // old gilt bronze: bright where hands and boots rub it, brown in between
    X.EXSRC.bikeGold = [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 5., 1.), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 160., 160., 3.); vec3 pv = voro(uv, 26., 5.); float pit = smoothstep(.2, .05, pv.x) * step(.6, pv.z);
  float tar = clamp(smoothstep(.4, .72, n1 + (n2 - .5) * .35) * .8 + pit * .6, 0., 1.), scr = smoothstep(.88, .97, ridge(uv, 7., 6.));
  vec3 c = mix(vec3(.86, .68, .37), vec3(.38, .26, .14), tar); c = mix(c, vec3(.97, .84, .56), scr * .6 * (1. - tar));
  col = S(c * (.95 + (n3 - .5) * .1)); h = .5 - pit * .2 + (n2 - .5) * .08; rough = .36 + tar * .34 - scr * .08; metal = .92 - tar * .35;
}`];
  }
  const M = {}; let made = false;
  BM.mats = function () {
    if (made) return M; made = true;
    const mk = (o) => new THREE.MeshStandardMaterial(o), tx = (n, item) => { const t = item ? (X.itemTex ? X.itemTex(n) : null) : X.tex ? X.tex(n) : null; return t || {}; };
    const full = (t, o, metal) => mk(Object.assign({}, t.map ? { map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, roughness: 1 } : {}, t.map && metal ? { metalnessMap: t.orm, metalness: 1 } : {}, o));
    const blk = tx('bikeBlack'), gld = tx('bikeGold'), ci = tx('castIron', 1), st = tx('steel'), le = tx('leather'), li = tx('linen', 1);
    M.black = full(blk, blk.map ? {} : { color: 0x1b1a1b, roughness: 0.45, metalness: 0.3 }, 1);
    M.gold = full(gld, gld.map ? {} : { color: 0x9a7434, roughness: 0.45, metalness: 0.85 }, 1);
    M.iron = mk(Object.assign({ color: 0x83807c, metalness: 0.6, roughness: 0.56, vertexColors: false }, ci.map ? { map: ci.map, normalMap: ci.normalMap } : {}));
    for (const m of [M.iron]) m.normalScale.set(0.4, 0.4);
    M.dark = mk(Object.assign({ color: 0x47433f, metalness: 0.5, roughness: 0.66 }, ci.map ? { map: ci.map, normalMap: ci.normalMap } : {}));
    M.dark.normalScale.set(0.45, 0.45);
    M.steel = mk(Object.assign({ color: 0xa3a5a6, metalness: 0.95, roughness: 0.34 }, st.map ? { map: st.map, normalMap: st.normalMap } : {}));
    // (the pipes: steel blued and browned by what goes through it, by the colour at each corner)
    M.pipe = mk(Object.assign({ color: 0xffffff, metalness: 0.92, roughness: 0.36, vertexColors: true }, st.map ? { map: st.map, normalMap: st.normalMap } : {}));
    M.wrap = mk(Object.assign({ color: 0x8a7a62, metalness: 0, roughness: 0.95 }, li.map ? { map: li.map, normalMap: li.normalMap } : {}));
    M.hide = mk(Object.assign({ color: 0x6a452c, metalness: 0, roughness: 0.62 }, le.map ? { map: le.map, normalMap: le.normalMap } : {}));
    M.hideDk = mk(Object.assign({ color: 0x3a2a22, metalness: 0, roughness: 0.6 }, le.map ? { map: le.map, normalMap: le.normalMap } : {}));
    M.rubber = mk({ color: 0x232222, metalness: 0, roughness: 0.86 });
    M.glass = mk({ color: 0xffe9c4, emissive: 0xff8a2a, emissiveIntensity: 2.6, roughness: 0.25 });
    M.tail = mk({ color: 0x4a0d08, emissive: 0xff2a0c, emissiveIntensity: 2.8, roughness: 0.3 });
    M.chain = mk({ color: 0xffffff, metalness: 0.75, roughness: 0.5, map: links(), alphaTest: 0.5, side: THREE.DoubleSide });
    for (const k in M) M[k].name = 'bike:' + k;
    return M;
  };
  // ---- how hot it is: what burns in the machine shines through its own iron. One set of numbers to a machine (uH: its time, how full it is,
  // how hard it burns, how hot the wheels are), laid on the surfaces above by where a point of them is: uK the surface, uZ the part it is on
  const KIND = { black: 0, gold: 1, iron: 2, dark: 3, steel: 4, pipe: 5, wrap: 6, hide: 7, hideDk: 8, rubber: 9 };
  const HOTF = `uniform vec4 uH; uniform int uK; uniform vec4 uZ; varying vec3 vHP;
    float bh(vec3 p) { p = fract(p * vec3(0.1031, 0.11369, 0.13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
    float bn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(bh(i), bh(i + vec3(1, 0, 0)), f.x), mix(bh(i + vec3(0, 1, 0)), bh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(bh(i + vec3(0, 0, 1)), bh(i + vec3(1, 0, 1)), f.x), mix(bh(i + vec3(0, 1, 1)), bh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    vec3 heatOf(float k) { return (mix(vec3(0.2, 0.004, 0.0), vec3(0.95, 0.085, 0.004), smoothstep(0.1, 0.6, k)) + vec3(0.85, 0.46, 0.05) * smoothstep(0.55, 0.95, k) + vec3(0.5, 0.7, 0.35) * smoothstep(0.92, 1.25, k)) * smoothstep(0.0, 0.35, k); }
    float barrel(vec3 p, float d) { vec2 q = p.yz - vec2(0.37, 0.24 + d * 0.035), a = vec2(cos(0.56), d * sin(0.56)); float t = dot(q, a), r = length(vec2(p.x, dot(q, vec2(-a.y, a.x)))); return smoothstep(0.098, 0.06, r) * smoothstep(0.06, 0.12, t) * smoothstep(0.36, 0.29, t); }
    vec3 hot() {
      vec3 p = vHP; float T = uH.x, L = uH.y, B = uH.z, W = uH.w, k = 0.0, life = 0.3 + 0.7 * L, q = bn(p * 21.0 + vec3(0.0, -T * 1.1, T * 0.7));
      if (uZ.x > 1.5) {                                    // (a wheel: uZ.y the radius of its tread, uZ.z of its rim)
        float r = length(p.yz);
        if (uK == 9) { float in0 = smoothstep(uZ.y - 0.0045, uZ.y - 0.0085, r) * smoothstep(uZ.w, uZ.w * 0.8, abs(p.x)) * smoothstep(uZ.y - 0.03, uZ.y - 0.02, r); k = in0 * (0.34 + 0.3 * q + 0.34 * W) * (0.55 + 0.45 * L); }
        else if (uK == 0) k = (0.16 + 0.24 * smoothstep(0.06, uZ.z, r) + 0.26 * W + 0.3 * (q - 0.5)) * (0.5 + 0.5 * L);
        else if (uK == 1) k = (0.44 + 0.28 * W + 0.25 * (q - 0.5)) * (0.55 + 0.45 * L);
        else if (uK == 4) k = (0.14 + 0.34 * W + 0.3 * (q - 0.5)) * life;
      } else {
        float far = length(p - vec3(0.0, 0.585, 0.255)), run = 0.5 + 0.5 * sin(far * 15.0 - T * 5.5 + q * 2.0), on = step(0.5, uZ.x);
        if (uK == 0 || uK == 2 || uK == 7) {               // (seams in the lacquer and the iron that molten metal runs through, out from the furnace)
          vec3 s = p * vec3(13.0, 12.0, 5.5); s += (bn(p * 17.0) - 0.5) * 1.3; float a = 1.0 - abs(2.0 * bn(s) - 1.0), wd = uK == 7 ? 0.02 : 0.05 + 0.035 * L;
          k = smoothstep(1.0 - wd * 1.8, 1.0 - wd * 0.35, a) * (0.3 + 0.34 * L + (0.3 + 0.2 * B) * run * run * run) * smoothstep(1.9, 0.3, far * (1.35 - 0.6 * L)) * (uK == 2 ? 0.8 : uK == 7 ? 0.6 : 1.0);
        }
        if (on > 0.5) {
          if (uK >= 2 && uK <= 4) k = max(k, max(barrel(p, 1.0), barrel(p, -1.0)) * (0.3 + 0.48 * L + 0.2 * B + 0.3 * (q - 0.5)) * (uK == 3 ? 1.15 : 0.85));
          if (uK == 1) { float fl = step(0.835, p.y) * step(p.y, 0.965) * step(-0.075, p.z) * step(p.z, 0.46) * step(0.05, abs(p.x)); k = fl * (0.34 + 0.34 * L + 0.22 * B + 0.35 * (bn(p * 26.0 + vec3(0.0, 0.0, T * 3.0)) - 0.5) + 0.12 * run); k = max(k, smoothstep(0.118, 0.095, length(p.yz - vec2(0.585, 0.255))) * step(0.09, abs(p.x)) * (0.25 + 0.4 * L)); }
          if (uK == 5) {                                   // (the pipes: hottest at the engine and again in the mouth; what goes through them is seen to go)
            float z = smoothstep(-1.25, 0.55, p.z), go = pow(0.5 + 0.5 * sin(p.z * 10.0 + T * (7.0 + 5.0 * B) + p.y * 5.0), 3.0); vec3 m = vec3(abs(p.x), p.yz); float mouth = smoothstep(0.1, 0.035, min(distance(m, vec3(0.275, 0.55, -1.15)), distance(m, vec3(0.268, 0.72, -1.04))));
            k = (0.12 + 0.24 * z + 0.16 * L + 0.24 * B + 0.15 * go * (0.4 + L)) * (0.45 + 0.55 * L) * (0.7 + 0.6 * q); k = max(k, mouth * (0.5 + 0.35 * L + 0.3 * B)); }
          if (uK == 6) k = smoothstep(0.55, 0.85, q) * (0.3 + 0.35 * L);
        }
      }
      return heatOf(k);
    }`;
  const HOTV = { vertexShader: [['#include <common>', '#include <common>\nvarying vec3 vHP;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvHP = position;']] };
  // a surface of one machine's own: the same picture and the same shader, its own numbers
  const ownMat = (b, m, zone) => {
    const key = m + ':' + zone; if (b.own[key]) return b.own[key]; const s0 = BM.mats()[m], s = s0.clone(), f = zone === 'wf', z = new THREE.Vector4(zone === 'body' ? 1 : f || zone === 'wr' ? 2 : 0, f ? N.rf : N.rr, f ? 0.27 : 0.235, f ? 0.05 : 0.073); s.name = s0.name;
    s.onBeforeCompile = (q) => { q.uniforms.uH = b.heat; q.uniforms.uK = { value: KIND[m] }; q.uniforms.uZ = { value: z }; for (const [a, c] of HOTV.vertexShader) q.vertexShader = q.vertexShader.replace(a, c);
      // (and the light of it along its edges: black iron that can still be told from a black room)
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\n' + HOTF).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rq = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += vec3(0.34, 0.1, 0.02) * (pow(rq, 3.0) * (0.7 + 0.7 * uH.y + 0.5 * uH.z) + 0.022) + hot(); }'); }; s.customProgramCacheKey = () => 'bikeHot'; return (b.own[key] = s);
  };
  // the drive chain's links, drawn once: eight of them to the picture's length
  let lkT = null; function links() {
    if (lkT) return lkT; const c = document.createElement('canvas'), n = 8, w = 64, H = 64; c.width = n * w; c.height = H; const g = c.getContext('2d');
    for (let i = 0; i < n; i++) { const x = i * w, out = i % 2; g.fillStyle = out ? '#a89a80' : '#6e675c'; const e = (a, r) => { g.beginPath(); g.arc(a, H / 2, r, 0, 7); g.fill(); }; for (const d of [-1, 0, 1]) { const a = x + w / 2 + d * n * w; e(a - w / 2, 24); e(a + w / 2, 24); g.fillRect(a - w / 2, H / 2 - 15, w, 30); } }
    for (let i = 0; i <= n; i++) { const x = i * w; g.fillStyle = '#39342d'; g.beginPath(); g.arc(x, H / 2, 13, 0, 7); g.fill(); g.fillStyle = '#d2c6ac'; g.beginPath(); g.arc(x - 1, H / 2 - 2, 8, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${30 + Math.random() * 40 | 0},22,14,${Math.random() * 0.4})`; g.fillRect(Math.random() * c.width, Math.random() * H, 2 + Math.random() * 7, 1 + Math.random() * 3); }
    lkT = new THREE.CanvasTexture(c); lkT.wrapS = lkT.wrapT = THREE.RepeatWrapping; lkT.colorSpace = THREE.SRGBColorSpace; lkT.anisotropy = 4; return lkT;
  }
  // what burns inside it: fire that stands as high as the heart of the machine is full, embers over it. One to a machine (each has its own fill)
  const FIRE = {
    vs: 'varying vec2 vU; varying vec3 vP; void main() { vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fs: `uniform float uT; uniform float uL; uniform float uB; varying vec2 vU; varying vec3 vP;
    float h(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float q = n(vec2(vU.x * 7.0, vU.y * 5.0 - uT * 2.6)) * 0.6 + n(vec2(vU.x * 15.0, vU.y * 11.0 - uT * 5.0)) * 0.4, top = uL + (q - 0.5) * 0.07 * step(0.01, uL) * step(uL, 0.99);
      float f = smoothstep(top + 0.012, top - 0.012, vU.y), edge = exp(-abs(vU.y - top) * 26.0) * step(0.01, uL) * step(uL, 0.99);
      vec3 ember = vec3(0.07, 0.012, 0.004) * (0.6 + q), fire = (mix(vec3(0.95, 0.06, 0.004), vec3(2.6, 0.72, 0.06), clamp(q * 1.5 - 0.3 + uB * 0.25, 0.0, 1.0)) + vec3(2.2, 1.9, 0.9) * smoothstep(0.5, 0.85, q + uB * 0.12)) * (0.9 + uB * 0.5);
      gl_FragColor = vec4(mix(ember, fire, f) + vec3(2.6, 1.5, 0.5) * edge * 0.8, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  };
  const fireMat = () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uL: { value: 0.5 }, uB: { value: 0 } }, vertexShader: FIRE.vs, fragmentShader: FIRE.fs });

  // ================================================================ its shape
  const xf = (g, x, y, z, r, s) => X.Geo.xf(g, [x || 0, y || 0, z || 0], r, s);
  const bx = (w, h, d, r, x, y, z, rot) => xf(X.makeRbox(w, h, d, r, 1), x, y, z, rot);
  const axis = (ax) => (ax === 'x' ? [0, 0, -HP] : ax === 'z' ? [HP, 0, 0] : Array.isArray(ax) ? ax : undefined);
  // (how many sides a round thing has: no more than its size shows)
  const few = (n, r) => Math.max(6, Math.min(n, Math.round(10 + r * 190)));
  const turn = (pts, x, y, z, ax, seg) => xf(X.Geo.lathe(pts, few(seg || 24, Math.max(...pts.map((p) => p[0])))), x, y, z, axis(ax));   // [radius, along]
  const drum = (r, l, x, y, z, ax, seg, r2) => { const b = Math.min(r, l) * 0.14, q = r2 === undefined ? r : r2; return turn([[0, -l / 2], [r - b, -l / 2], [r, -l / 2 + b], [q, l / 2 - b], [q - b, l / 2], [0, l / 2]], x, y, z, ax, seg || 18); };
  const tor = (R, r, x, y, z, ax, seg, s2) => xf(new THREE.TorusGeometry(R, r, r < 0.008 ? 5 : s2 || 7, few(seg || 28, R)), x, y, z, ax === 'x' ? [0, HP, 0] : ax === 'y' ? [HP, 0, 0] : Array.isArray(ax) ? ax : undefined);
  const curve = (pts, k) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', k === undefined ? 0.3 : k);
  const pipe = (pts, r, seg, n, k) => new THREE.TubeGeometry(curve(pts, k), Math.round((n || pts.length * 6) * 0.72), r, r < 0.01 ? 5 : Math.min(seg || 10, r < 0.03 ? 8 : 12), false);
  const rod = (a, b, r, seg, r2) => X.Geo.rod(a, b, r, seg || 10, r2);
  const plate = (pts, t, b, x, y, z, rot, holes) => xf(X.armKit().ext(pts, t, b, holes, 1), x, y, z, rot);
  const side = (pts, t, b, x, holes) => { const g = X.armKit().ext(pts.map((p) => [-p[0], p[1]]), t, b, holes && holes.map((h) => h.map((p) => [-p[0], p[1]])), 1); g.rotateY(HP); g.translate(x, 0, 0); return g; };   // outline [z, y], t thick across
  const bolts = (L, r, ax) => L.map(([x, y, z]) => turn([[r, -r * 0.5], [r, r * 0.3], [r * 0.72, r * 0.5], [0, r * 0.5]], x, y, z, ax, 6));
  const studs = (L, r, ax) => L.map(([x, y, z]) => turn([[r, 0], [r * 0.8, r * 0.45], [r * 0.4, r * 0.7], [0, r * 0.76]], x, y, z, ax, 6));
  const two = (f) => [-1, 1].flatMap((s) => f(s));
  const circ = (r, n, a0) => Array.from({ length: n }, (_, i) => { const a = (a0 || 0) + i / n * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
  // the picture of a surface laid on from the side each face looks to, k times to the metre
  const uvs = (g, k) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); if (a >= b && a >= c) u.setXY(i, p.getZ(i) * k, p.getY(i) * k); else if (b >= c) u.setXY(i, p.getX(i) * k + 0.37, p.getZ(i) * k); else u.setXY(i, p.getX(i) * k, p.getY(i) * k + 0.21); } return g; };
  // a strip bent round an axle: an arch over a wheel. cz, cy its middle, R its radius, a0..a1 from straight ahead over the top; w(a) half its width, c how much it is crowned
  const arch = (cz, cy, R, a0, a1, w, c, th, n, m) => {
    const P = [], uv = [], I = [], row = (m + 1) * 2, at = (a, u, o) => { const r = R + o - c * u * u; return [u * w(a), cy + Math.sin(a) * r, cz + Math.cos(a) * r]; };
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (const o of [0, th]) for (let j = 0; j <= m; j++) { P.push(...at(a, j / m * 2 - 1, o)); uv.push(a * R, j / m); } }
    for (let i = 0; i < n; i++) { const b = i * row; for (let j = 0; j < m; j++) { const q = b + j, o = b + m + 1 + j; I.push(q, q + row, q + 1, q + 1, q + row, q + row + 1, o, o + 1, o + row, o + 1, o + row + 1, o + row); } for (const [j, f] of [[0, 1], [m, 0]]) { const q = b + j, o = b + m + 1 + j; if (f) I.push(q, o, q + row, o, o + row, q + row); else I.push(q, q + row, o, o, q + row, o + row); } }
    for (const [i, f] of [[0, 0], [n, 1]]) { const b = i * row; for (let j = 0; j < m; j++) { const q = b + j, o = b + m + 1 + j; if (f) I.push(q, o, q + 1, o, o + 1, q + 1); else I.push(q, q + 1, o, o, q + 1, o + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I);
    // (which way it winds depends on which way it was run: set it outward)
    const k = g.index, q = g.attributes.position, A = V().fromBufferAttribute(q, k.getX(6)), B = V().fromBufferAttribute(q, k.getX(7)), C = V().fromBufferAttribute(q, k.getX(8)), nn = B.sub(A).cross(C.sub(A)); if (nn.y * (A.y - cy) + nn.z * (A.z - cz) < 0) for (let i = 0; i < k.count; i += 3) { const t = k.getX(i + 1); k.setX(i + 1, k.getX(i + 2)); k.setX(i + 2, t); }
    const f = g.toNonIndexed(); f.computeVertexNormals(); return smooth(f, 0.6);
  };
  // normals of corners that stand in one place joined where they differ by less than an angle
  const smooth = (g, lim) => { const p = g.attributes.position, n = g.attributes.normal, map = new Map(), key = (i) => Math.round(p.getX(i) * 2e4) + ',' + Math.round(p.getY(i) * 2e4) + ',' + Math.round(p.getZ(i) * 2e4), N0 = n.array.slice(), c = Math.cos(lim); for (let i = 0; i < p.count; i++) { const k = key(i), l = map.get(k); if (l) l.push(i); else map.set(k, [i]); } for (const l of map.values()) for (const i of l) { let x = 0, y = 0, z = 0; for (const j of l) if (N0[i * 3] * N0[j * 3] + N0[i * 3 + 1] * N0[j * 3 + 1] + N0[i * 3 + 2] * N0[j * 3 + 2] > c) { x += N0[j * 3]; y += N0[j * 3 + 1]; z += N0[j * 3 + 2]; } const q = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / q, y / q, z / q); } return g; };
  // real links along a line: each a ring drawn long, every other one turned
  const linkRow = (pts, r, t, tag) => { const c = curve(pts, 0.5), L = c.getLength(), n = Math.round(L / (r * 2.35)), out = [], d = V(), q = new THREE.Quaternion(), z = V(0, 1, 0), m = new THREE.Matrix4(); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, p = c.getPointAt(u); c.getTangentAt(u, d); q.setFromUnitVectors(z, d); const g = new THREE.TorusGeometry(r, t, 4, 8); g.scale(0.78, 1.45, 1); g.rotateY(i % 2 ? HP : 0.15); m.makeRotationFromQuaternion(q); m.setPosition(p); g.applyMatrix4(m); out.push(g); } return out; };
  // a pipe with the colours of its heat: u0..1 along it, hot at h
  const heat = (() => { const C = [[0, [0.3, 0.27, 0.24]], [0.3, [0.46, 0.36, 0.22]], [0.5, [0.5, 0.28, 0.16]], [0.66, [0.34, 0.2, 0.36]], [0.8, [0.2, 0.28, 0.5]], [0.92, [0.36, 0.44, 0.5]], [1, [0.14, 0.12, 0.11]]]; return (k) => { k = clamp(k, 0, 1); let i = 1; while (k > C[i][0]) i++; const a = C[i - 1], b = C[i], t = (k - a[0]) / (b[0] - a[0]); return [0, 1, 2].map((j) => lerp(a[1][j], b[1][j], t)); }; })();
  const paintBy = (g, f) => { const g1 = g.index ? g.toNonIndexed() : g, p = g1.attributes.position, c = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = f(v); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; } g1.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g1; };

  // the pipes: where each runs, and where it lets go
  const EX = [
    { pts: [[0.085, 0.655, 0.475], [0.17, 0.62, 0.55], [0.225, 0.47, 0.54], [0.235, 0.27, 0.4], [0.225, 0.2, 0.18], [0.235, 0.21, -0.2], [0.25, 0.27, -0.52], [0.262, 0.38, -0.84]], r: 0.032, end: [[0.262, 0.38, -0.84], [0.275, 0.55, -1.17]] },
    { pts: [[0.085, 0.63, 0.005], [0.16, 0.615, -0.05], [0.215, 0.56, -0.13], [0.235, 0.47, -0.28], [0.245, 0.46, -0.5], [0.255, 0.53, -0.74]], r: 0.032, end: [[0.255, 0.53, -0.74], [0.268, 0.72, -1.06]] },
  ];
  let SH = null;
  function shapes() {
    if (SH) return SH;
    const S = X.S, out = {}, black = [], gold = [], iron = [], dark = [], steel = [], hide = [], hideDk = [], rubber = [], tail = [], pipes = [], wrap = [], glass = [];
    const put = (j, frame, o) => { const inv = frame.clone().invert(); out[j] = []; for (const [m, l0] of Object.entries(o)) { let l = l0; if (!l.length) continue; let col = null; if (m === 'pipe') { let n = 0; const P = l.map((g) => g.index ? g.toNonIndexed() : g); for (const g of P) n += g.attributes.position.count; col = new Float32Array(n * 3); let q = 0; for (const g of P) { if (g.attributes.color) col.set(g.attributes.color.array, q); else col.fill(0.5, q, q + g.attributes.position.count * 3); q += g.attributes.position.count * 3; } l = P; }
      let g = X.Geo.merge(l); if (m !== 'chain' && m !== 'fire') uvs(g, m === 'black' ? 1.5 : m === 'hide' || m === 'hideDk' ? 5 : m === 'wrap' ? 6 : 2.6); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.applyMatrix4(inv); g = X.Geo.weld(g); g.computeBoundingSphere(); out[j].push([m, g]); } };
    const I4 = new THREE.Matrix4();

    // ---------------- the tank: a long drop of black lacquer, flanks hollowed for the knees, a spine of bronze; the cowl about the fork's head
    const tank = (x, y, z) => { const ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.895, 0.2, 0.172, 0.108, 0.3); d = S.smin(d, S.ell(ax, y, z, 0, 0.845, -0.05, 0.105, 0.07, 0.24), 0.07); d = S.smin(d, S.ell(ax, y, z, 0.075, 0.9, 0.3, 0.1, 0.085, 0.16), 0.04); d = S.smax(d, -S.ell(ax, y, z, 0.235, 0.85, 0.0, 0.1, 0.1, 0.19), 0.03); d = S.smax(d, 0.815 - y - 0.02 * Math.max(0, z), 0.02); d += 0.006 * Math.exp(-Math.pow((ax - 0.055 - 0.05 * (z + 0.2)) / 0.01, 2)) * (y > 0.9 ? 1 : 0); return d; };
    black.push(S.mesh(tank, [-0.22, 0.79, -0.33], [0.22, 1.03, 0.54], 0.0155));
    const topAt = (x, z) => { let y = 1.05; for (let i = 0; i < 60; i++) { const d = tank(x, y, z); if (d < 0.0005) break; y -= d * 0.9; } return y; };
    { const P = []; for (let i = 0; i <= 12; i++) { const z = 0.46 - 0.68 * i / 12; P.push([z, topAt(0, z)]); } const up = P.map(([z, y], i) => [z, y + 0.016 * Math.sin(Math.PI * (i + 0.5) / 13) + 0.004]), lo = P.slice().reverse().map(([z, y]) => [z, y - 0.012]); gold.push(side(up.concat(lo), 0.03, 0.006, 0)); iron.push(...studs(P.filter((_, i) => i > 0 && i < 12 && i % 2).map(([z, y]) => [0, y + 0.018, z]), 0.0075)); }
    gold.push(turn([[0.046, -0.012], [0.046, 0.008], [0.036, 0.015], [0.03, 0.013], [0.0, 0.016]], 0.07, topAt(0.07, 0.2) + 0.004, 0.2, [0.08, 0, -0.34], 20)); iron.push(...bolts(circ(0.038, 6).map(([a, b]) => [0.07 + a, topAt(0.07 + a, 0.2 + b) + 0.008, 0.2 + b]), 0.005));
    // (a strap of leather over it with its buckle; flames of bronze cut from sheet laid along each flank)
    { const Z = 0.06, arc = []; for (let i = 0; i <= 14; i++) { const a = -1.9 + 3.8 * i / 14, dx = Math.sin(a), dy = Math.cos(a); let r = 0.26; for (let k = 0; k < 50; k++) { const d = tank(dx * r, 0.87 + dy * r, Z); if (d < 0.0006) break; r -= d * 0.9; } arc.push([dx * (r + 0.004), 0.87 + dy * (r + 0.004)]); } const o = arc.map(([x, y]) => { const l = Math.hypot(x, y - 0.87); return [x * (1 - 0.006 / l), 0.87 + (y - 0.87) * (1 - 0.006 / l)]; }).reverse(); hide.push(plate(arc.concat(o), 0.05, 0.002, 0, 0, Z)); steel.push(...two((s) => { const q = arc[s > 0 ? 10 : 4]; return [bx(0.03, 0.006, 0.062, 0.002, q[0] + s * 0.003, q[1] + 0.003, Z, [0, 0, -s * 0.9])]; })); }
    const flank = (s) => { const T = [[0.44, 0.9], [0.36, 0.945], [0.27, 0.925], [0.2, 0.955], [0.12, 0.915], [0.05, 0.945], [-0.06, 0.885], [0.06, 0.885], [0.13, 0.875], [0.02, 0.855], [0.19, 0.85], [0.3, 0.865], [0.38, 0.872]], g = X.armKit().ext(T.map((p) => [-p[0], p[1]]), 0.012, 0.003, null, 1); g.rotateY(HP); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const o = p.getX(i), y = p.getY(i), z = p.getZ(i); let x = 0.26; for (let k = 0; k < 40; k++) { const d = tank(x, y, z); if (d < 0.0006) break; x -= d * 0.9; } p.setX(i, s * (x + 0.0025 + o * s * 0.5)); } g.computeVertexNormals(); if (s < 0) { const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); return q; } return g; };
    gold.push(...two((s) => [flank(s)]));

    // ---------------- the seat: a low saddle, rolled across, a step up at its back; studs along its hem
    const seat = (x, y, z) => { const ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.675, -0.37, 0.165, 0.07, 0.24); d = S.smin(d, S.ell(ax, y, z, 0, 0.715, -0.6, 0.125, 0.075, 0.095), 0.06); d = S.smin(d, S.ell(ax, y, z, 0, 0.72, -0.16, 0.075, 0.05, 0.13), 0.05); d = S.smax(d, 0.645 - y, 0.014); return d + 0.0035 * Math.cos(z * TAU / 0.052) * clamp((y - 0.67) / 0.03, 0, 1) * (ax < 0.15 ? 1 : 0); };
    hide.push(S.mesh(seat, [-0.19, 0.625, -0.72], [0.19, 0.81, 0.0], 0.0135)); iron.push(side([[-0.02, 0.655], [-0.02, 0.635], [-0.5, 0.62], [-0.68, 0.655], [-0.66, 0.668], [-0.5, 0.645]], 0.2, 0.008, 0));
    { const P = []; for (let i = 0; i < 15; i++) { const z = -0.17 - i * 0.034; let x = 0.24; for (let k = 0; k < 40; k++) { const d = seat(x, 0.664, z); if (d < 0.0006) break; x -= d * 0.9; } P.push([x, 0.664, z]); } gold.push(...two((s) => P.map(([x, y, z]) => turn([[0.0085, 0], [0.007, 0.004], [0, 0.0065]], s * x, y, z, [0, 0, -s * HP], 7)))); }

    // ---------------- the frame: thick tube, a knot of weld at each meeting
    const T = 0.0235, tb = (p, r, n) => black.push(pipe(p, r || T, 10, n));
    tb([[0, 0.9, 0.45], [0, 0.83, 0.18], [0, 0.72, -0.12], [0, 0.63, -0.3], [0, 0.62, -0.62]], 0.03, 22);
    for (const s of [-1, 1]) { tb([[s * 0.02, 0.88, 0.47], [s * 0.1, 0.66, 0.53], [s * 0.13, 0.32, 0.47], [s * 0.135, 0.17, 0.34], [s * 0.135, 0.145, 0.1], [s * 0.135, 0.16, -0.24], [s * 0.135, 0.3, -0.38], [s * 0.125, 0.52, -0.47], [s * 0.1, 0.625, -0.55]], T, 46); tb([[s * 0.1, 0.625, -0.5], [s * 0.125, 0.68, -0.74], [s * 0.13, 0.7, -0.86]], 0.018, 12); tb([[s * 0.06, 0.7, -0.14], [s * 0.12, 0.5, -0.24], [s * 0.135, 0.3, -0.32]], 0.018, 14); }
    for (const q of [[0.118, 0.625, -0.5], [0.135, 0.18, -0.27], [0.13, 0.32, 0.465], [0.135, 0.17, 0.33]]) dark.push(...two((s) => [xf(new THREE.SphereGeometry(0.031, 10, 7), s * q[0], q[1], q[2])]));
    dark.push(turn([[0.04, -0.075], [0.048, -0.07], [0.048, -0.05], [0.04, -0.045], [0.04, 0.045], [0.048, 0.05], [0.048, 0.07], [0.04, 0.075]], 0, 0.92, 0.462, [RAKE, 0, 0], 20), rod([-0.14, 0.17, -0.25], [0.14, 0.17, -0.25], 0.018), rod([-0.14, 0.17, 0.33], [0.14, 0.17, 0.33], 0.018));
    // the plate under it all, its ribs, its studs: it is set down on heads
    iron.push(side([[0.5, 0.33], [0.515, 0.3], [0.4, 0.13], [0.3, 0.105], [-0.28, 0.105], [-0.28, 0.12], [0.29, 0.122], [0.385, 0.145]], 0.3, 0.005, 0)); for (const x of [-0.1, 0, 0.1]) dark.push(side([[0.44, 0.2], [0.38, 0.095], [0.28, 0.085], [-0.25, 0.085], [-0.25, 0.108], [0.3, 0.108], [0.4, 0.145]], 0.018, 0.004, x)); gold.push(...studs(two((s) => [[s * 0.13, 0.19, 0.438], [s * 0.05, 0.19, 0.438], [s * 0.13, 0.275, 0.49], [s * 0.05, 0.275, 0.49]]), 0.013, [HP - 0.5, 0, 0]));

    // ---------------- the engine: two barrels leaning apart over a broad case, and the fire between them
    const CR = [0, 0.335, 0.2];
    iron.push(side(circ(0.135, 22, 0.1).map(([a, b]) => [CR[2] + a * 1.25, CR[1] + b]), 0.2, 0.016, 0)); iron.push(side([[0.02, 0.43], [0.02, 0.24], [-0.12, 0.19], [-0.25, 0.23], [-0.25, 0.4], [-0.13, 0.46]], 0.19, 0.014, 0));
    for (const s of [-1, 1]) { dark.push(drum(0.115, 0.05, s * 0.115, CR[1], CR[2] + 0.03, 'x', 30), drum(0.085, 0.05, s * 0.11, 0.33, -0.14, 'x', 24)); gold.push(tor(0.1, 0.0085, s * 0.139, CR[1], CR[2] + 0.03, 'x', 32, 6), drum(0.05, 0.022, s * 0.145, CR[1], CR[2] + 0.03, 'x', 20), tor(0.072, 0.006, s * 0.135, 0.33, -0.14, 'x', 26, 6)); steel.push(...bolts(circ(0.1, 9).map(([a, b]) => [s * 0.147, CR[1] + b, CR[2] + 0.03 + a]), 0.0085, 'x'), ...bolts(circ(0.072, 6).map(([a, b]) => [s * 0.14, 0.33 + b, -0.14 + a]), 0.0075, 'x')); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; iron.push(bx(0.008, 0.012, 0.05, 0.003, s * 0.1425, CR[1] + Math.sin(a) * 0.072, CR[2] + 0.03 + Math.cos(a) * 0.072, [-a, 0, 0])); } }
    // (each barrel: turned fins with the light between them, a head, a cover of bronze, its plug and its lead)
    const LEAN = 0.56; for (const d of [-1, 1]) { const a = d * LEAN, at = (y, z, x) => [x || 0, 0.37 + Math.cos(a) * y - Math.sin(-a) * 0 - 0, 0.24 + d * 0.035 + Math.sin(a) * y + (z || 0)], r = [a, 0, 0], sl = (w, h, dp, rr, y, L, x, z) => { const p = at(y), cz = Math.cos(a) * (z || 0), cy = -Math.sin(a) * (z || 0); L.push(bx(w, h, dp, rr, x || 0, p[1] + cy, p[2] + cz, r)); };
      dark.push(rod(at(0.06), at(0.33), 0.066, 18)); for (let i = 0; i < 9; i++) { const k = 1 - 0.055 * Math.abs(i - 5) / 4; sl(0.176 * k, 0.0085, 0.172 * k, 0.0035, 0.115 + i * 0.0215, i % 2 ? steel : iron); }
      sl(0.17, 0.055, 0.155, 0.014, 0.325, iron); sl(0.145, 0.045, 0.125, 0.018, 0.37, gold); sl(0.05, 0.02, 0.14, 0.006, 0.395, dark); for (const s of [-1, 1]) for (const z of [-0.045, 0.045]) { const p = at(0.392), q = [s * 0.052, p[1] - Math.sin(a) * z, p[2] + Math.cos(a) * z]; steel.push(turn([[0.0085, -0.006], [0.0085, 0.006], [0, 0.008]], ...q, r, 6)); }
      for (const s of [-1, 1]) { const p = at(0.3, 0, 0), q = [s * 0.088, p[1], p[2]]; steel.push(rod(q, [s * 0.118, p[1] + 0.012, p[2]], 0.009, 8)); rubber.push(pipe([[s * 0.118, p[1] + 0.012, p[2]], [s * 0.15, p[1] + 0.03, p[2] - d * 0.02], [s * 0.13, 0.79, p[2] - d * 0.06], [s * 0.07, 0.83, p[2] - d * 0.08]], 0.0055, 6, 12)); } }
    // (rods to work the valves, an oil line, the breather with its drilled cover)
    for (const s of [-1, 1]) for (const [z0, z1] of [[0.3, 0.43], [0.18, 0.05]]) steel.push(rod([s * 0.1, 0.42, z0], [s * 0.098, 0.66, z1], 0.0085, 8));
    gold.push(...two((s) => [pipe([[s * 0.12, 0.25, -0.02], [s * 0.15, 0.36, -0.03], [s * 0.145, 0.5, -0.06], [s * 0.1, 0.6, -0.02]], 0.006, 6, 14)]));
    // ---- the heart: a round furnace set between the barrels, seen through a grate on either side
    const F = N.fire; iron.push(turn([[0.0, -0.1], [0.074, -0.1], [0.094, -0.085], [0.094, 0.085], [0.074, 0.1], [0, 0.1]], F[0], F[1], F[2], 'x', 30));
    for (const s of [-1, 1]) { gold.push(tor(0.088, 0.0125, s * 0.102, F[1], F[2], 'x', 34, 8)); for (let i = -2; i <= 2; i++) { const z = i * 0.03, h = Math.sqrt(0.08 * 0.08 - z * z); dark.push(rod([s * 0.116, F[1] - h, F[2] + z], [s * 0.116, F[1] + h, F[2] + z], 0.0052, 7)); } dark.push(rod([s * 0.115, F[1], F[2] - 0.08], [s * 0.115, F[1], F[2] + 0.08], 0.006, 7)); steel.push(...bolts(circ(0.0885, 8, 0.39).map(([a, b]) => [s * 0.114, F[1] + b, F[2] + a]), 0.0075, 'x')); }
    const fires = two((s) => { const g = new THREE.CircleGeometry(0.08, 28); g.rotateY(s * HP); g.translate(s * 0.105, F[1], F[2]); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getZ(i) - F[2]) / 0.16 + 0.5, (p.getY(i) - F[1]) / 0.16 + 0.5); return [g]; });
    // ---- and two tall glasses of it behind the saddle, where the one behind sees how full it is
    for (const s of [-1, 1]) { const x = s * 0.118, z = -0.735, y0 = 0.745, y1 = 0.965, g = new THREE.CylinderGeometry(0.0255, 0.0255, y1 - y0, 16, 1, true); g.translate(x, (y0 + y1) / 2, z); fires.push(g); gold.push(turn([[0.018, -0.035], [0.034, -0.03], [0.034, 0.0], [0.028, 0.012]], x, y0, z, 'y', 18), turn([[0.028, -0.012], [0.034, 0.0], [0.034, 0.018], [0.022, 0.034], [0.008, 0.04], [0, 0.04]], x, y1, z, 'y', 18)); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.785; dark.push(rod([x + Math.cos(a) * 0.0305, y0, z + Math.sin(a) * 0.0305], [x + Math.cos(a) * 0.0305, y1, z + Math.sin(a) * 0.0305], 0.0042, 6)); } for (const k of [0.33, 0.67]) gold.push(tor(0.0295, 0.0035, x, y0 + (y1 - y0) * k, z, 'y', 18, 5)); gold.push(pipe([[x, y0 - 0.02, z], [x, 0.66, z + 0.02], [s * 0.09, 0.58, -0.6], [s * 0.07, 0.5, -0.3]], 0.011, 8, 18)); }

    // ---------------- the pipes: bound in cloth near the engine, blued further on, opened out like a fish's tail at the end
    for (const e of EX) for (const s of [-1, 1]) {
      const P = e.pts.map((p) => [p[0] * s, p[1], p[2]]), L = e.pts.length, zA = P[0][2], zB = P[L - 1][2], A = V(...e.end[0]), B = V(...e.end[1]); A.x *= s; B.x *= s; const ax = B.clone().sub(A), ln = ax.length(); ax.normalize();
      const along = (v) => clamp(0.1 + 0.55 * (zA - v.z) / (zA - zB) + 0.1 * Math.sin(v.y * 31 + v.z * 17) * 0.4, 0, 0.72);
      pipes.push(paintBy(pipe(P, e.r, 14, 54), (v) => heat(along(v))));
      const C = curve(P), W = []; for (let i = 0; i <= 64; i++) W.push(C.getPointAt(0.06 + 0.4 * i / 64)); const wp = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(W), 64, e.r + 0.0055, 9, false), ps = wp.attributes.position, nm = wp.attributes.normal; for (let i = 0; i < ps.count; i++) { const k = (Math.floor(i / 10) % 4) / 4 * -0.0042; ps.setXYZ(i, ps.getX(i) + nm.getX(i) * k, ps.getY(i) + nm.getY(i) * k, ps.getZ(i) + nm.getZ(i) * k); } wrap.push(wp);
      for (const u of [0.055, 0.465]) { const p = C.getPointAt(u), d = C.getTangentAt(u), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), g = X.Geo.lathe([[e.r + 0.004, -0.008], [e.r + 0.0085, -0.006], [e.r + 0.0085, 0.006], [e.r + 0.004, 0.008]], 16); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); steel.push(g); }
      // (the drum it ends in, its open mouth flattened and raked)
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), ax), body = X.Geo.lathe([[0.032, -0.03], [0.041, -0.012], [0.05, 0.02], [0.05, ln * 0.62], [0.045, ln * 0.7], [0.049, ln * 0.84], [0.066, ln], [0.0625, ln + 0.002], [0.045, ln * 0.84], [0.04, ln * 0.6], [0, ln * 0.6]], 22), bp = body.attributes.position; for (let i = 0; i < bp.count; i++) { const y = bp.getY(i), k = clamp((y / ln - 0.7) / 0.3, 0, 1); bp.setX(i, bp.getX(i) * (1 - 0.22 * k)); bp.setZ(i, bp.getZ(i) * (1 + 0.3 * k)); bp.setY(i, y - bp.getZ(i) * 0.55 * k); } body.computeVertexNormals(); body.applyQuaternion(q); body.translate(A.x, A.y, A.z); pipes.push(paintBy(body, (v) => { const t = v.clone().sub(A).dot(ax) / ln; return heat(0.45 + 0.5 * t + 0.04 * Math.sin(v.y * 60)); }));
      for (const u of [0.1, 0.6]) { const p = A.clone().addScaledVector(ax, ln * u), g = X.Geo.lathe([[0.05, -0.011], [0.0565, -0.009], [0.0565, 0.009], [0.05, 0.011]], 22); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); gold.push(g); }
      // (a shield pierced with slots where a leg comes near)
      { const p = A.clone().addScaledVector(ax, ln * 0.35), g = X.armKit().ext([[-0.1, -0.03], [0.1, -0.03], [0.12, 0], [0.1, 0.03], [-0.1, 0.03], [-0.12, 0]], 0.008, 0.002, [-0.07, -0.035, 0, 0.035, 0.07].map((x) => [[x - 0.007, -0.016], [x + 0.007, -0.016], [x + 0.007, 0.016], [x - 0.007, 0.016]].reverse()), 1); g.rotateY(HP); g.rotateX(-Math.atan2(ax.y, -ax.z) * -1); g.translate(p.x + s * 0.057, p.y, p.z); dark.push(g); }
    }

    // ---------------- bars before the shins, each with a shod fist of iron: what the machine is swung with
    for (const s of [-1, 1]) { black.push(pipe([[s * 0.1, 0.72, 0.5], [s * 0.24, 0.71, 0.53], [s * 0.345, 0.6, 0.5], [s * 0.355, 0.42, 0.47], [s * 0.27, 0.28, 0.44], [s * 0.13, 0.235, 0.42]], 0.0205, 10, 40)); iron.push(plate([[-0.06, -0.1], [0.06, -0.1], [0.075, -0.02], [0.075, 0.06], [0.05, 0.105], [-0.05, 0.105], [-0.075, 0.06], [-0.075, -0.02]], 0.034, 0.008, s * 0.37, 0.515, 0.49, [0, s * HP, 0])); gold.push(...[[0.06, -0.035], [0.06, 0.035], [-0.01, -0.038], [-0.01, 0.038], [-0.072, 0]].map(([y, z]) => turn([[0.019, 0], [0.015, 0.012], [0.006, 0.03], [0, 0.034]], s * 0.387, 0.515 + y, 0.49 + z, [0, 0, -s * HP], 4))); }
    // (a chain wound round the left bar and the frame, its end hanging)
    dark.push(...linkRow([[0.13, 0.33, 0.49], [0.19, 0.31, 0.5], [0.27, 0.34, 0.49], [0.33, 0.41, 0.53], [0.385, 0.44, 0.44], [0.33, 0.5, 0.43], [0.34, 0.56, 0.545], [0.25, 0.6, 0.57], [0.14, 0.56, 0.57], [0.07, 0.5, 0.55], [0.0, 0.47, 0.555], [-0.07, 0.49, 0.55], [-0.14, 0.53, 0.55]], 0.0115, 0.0042));
    // ---------------- pegs, a lever at each; the back: an arch of black with a hem of bronze, its lamp; a roll of hide
    const PG = N.peg; for (const s of [-1, 1]) { steel.push(rod([s * 0.13, PG[1] - 0.045, PG[2]], [s * 0.2, PG[1] - 0.03, PG[2]], 0.013), rod([s * 0.19, PG[1] - 0.028, PG[2]], [s * 0.37, PG[1] - 0.028, PG[2]], 0.012)); rubber.push(bx(0.125, 0.024, 0.06, 0.008, s * 0.305, PG[1] - 0.016, PG[2])); for (const d of [-0.04, -0.013, 0.013, 0.04]) rubber.push(bx(0.011, 0.008, 0.058, 0.002, s * 0.305 + d, PG[1] - 0.003, PG[2])); gold.push(drum(0.018, 0.016, s * 0.374, PG[1] - 0.022, PG[2], 'x', 12)); steel.push(rod([s * 0.2, PG[1] - 0.03, PG[2] + 0.02], [s * 0.21, PG[1] + 0.0, PG[2] + 0.17], 0.0075, 7), rod([s * 0.2, PG[1], PG[2] + 0.17], [s * 0.26, PG[1] + 0.002, PG[2] + 0.172], 0.009, 7)); }
    const wR = (a) => 0.15 - 0.03 * Math.pow(Math.max(0, (a - 2.5) / 0.5), 2); black.push(arch(N.ar[2], N.ar[1] + 0.01, N.rr + 0.055, 0.95, 2.95, wR, 0.03, 0.009, 30, 8)); for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 22; i++) { const a = 0.95 + 2.0 * i / 22, r = N.rr + 0.055 - 0.028; P.push([s * wR(a), N.ar[1] + 0.01 + Math.sin(a) * r, N.ar[2] + Math.cos(a) * r]); } gold.push(pipe(P, 0.0075, 6, 44)); } { const P = []; for (let i = 0; i <= 6; i++) P.push([(i / 3 - 1) * wR(2.95), N.ar[1] + 0.01 + Math.sin(2.95) * (N.rr + 0.055 - 0.03 * Math.pow(i / 3 - 1, 2)), N.ar[2] + Math.cos(2.95) * (N.rr + 0.055)]); gold.push(pipe(P, 0.0075, 6, 12)); }
    { const a = 2.38, r = N.rr + 0.078, y = N.ar[1] + 0.01 + Math.sin(a) * r, z = N.ar[2] + Math.cos(a) * r; gold.push(turn([[0.03, -0.02], [0.043, 0], [0.043, 0.02], [0.037, 0.026]], 0, y, z, [-(a - 0) + HP * 1.35, 0, 0], 20)); tail.push(turn([[0.038, 0.018], [0.03, 0.03], [0, 0.036]], 0, y, z, [-(a - 0) + HP * 1.35, 0, 0], 18)); gold.push(...studs([1.15, 1.45, 1.75, 2.05].map((b) => [0, N.ar[1] + 0.02 + Math.sin(b) * (N.rr + 0.055), N.ar[2] + Math.cos(b) * (N.rr + 0.055)]), 0.01)); }
    hideDk.push(turn([[0, -0.19], [0.03, -0.19], [0.052, -0.178], [0.056, -0.15], [0.053, -0.08], [0.056, 0], [0.053, 0.08], [0.056, 0.15], [0.052, 0.178], [0.03, 0.19], [0, 0.19]], 0, 0.865, -0.735, 'x', 18)); hide.push(...two((s) => [tor(0.0575, 0.008, s * 0.055, 0.865, -0.735, 'x', 20, 6)])); gold.push(...two((s) => [bx(0.024, 0.008, 0.03, 0.002, s * 0.055, 0.926, -0.735)]));
    put('body', I4, { black, gold, iron, dark, steel, hide, hideDk, rubber, tail, pipe: pipes, wrap, fire: fires });

    // ---------------- what turns with the bars: two yokes, the upper tubes of the fork, the lamp, the bars with all that is on them
    const SM = new THREE.Matrix4().compose(V(...N.head), new THREE.Quaternion().setFromEuler(new THREE.Euler(RAKE, 0, 0)), V(1, 1, 1)), st = (x, y, z) => { const p = V(x, y, z).applyMatrix4(SM); return [p.x, p.y, p.z]; }, R3 = [RAKE, 0, 0], FX = 0.118;
    const s = { black: [], gold: [], iron: [], dark: [], steel: [], hide: [], hideDk: [], rubber: [], glass: [] };
    for (const y of [0.03, -0.17]) { s.iron.push(xf(plate([[-0.16, -0.03], [-0.1, -0.045], [0.1, -0.045], [0.16, -0.03], [0.16, 0.03], [0.05, 0.05], [-0.05, 0.05], [-0.16, 0.03]], 0.034, 0.007, 0, 0, 0, [HP, 0, 0]), ...st(0, y, 0), R3)); s.gold.push(...two((q) => [turn([[0.033, -0.022], [0.037, -0.018], [0.037, 0.018], [0.033, 0.022], [0, 0.022]], ...st(q * FX, y, 0), R3, 18)])); }
    s.steel.push(...two((q) => [rod(st(q * FX, 0.06, 0), st(q * FX, -0.5, 0), 0.0215, 16)])); s.gold.push(...two((q) => [turn([[0.026, 0], [0.022, 0.018], [0, 0.024]], ...st(q * FX, 0.05, 0), R3, 14)])); s.dark.push(...two((q) => [turn([[0.029, -0.06], [0.034, -0.05], [0.034, 0.1], [0.029, 0.11]], ...st(q * FX, -0.1, 0), R3, 18)]));
    for (const q of [-1, 1]) for (let i = 0; i < 5; i++) s.rubber.push(turn([[0.024, -0.008], [0.033, 0], [0.024, 0.008]], ...st(q * FX, -0.24 - i * 0.017, 0), R3, 16));
    // (the lamp in a shell of bronze behind a grille, iron brows over it)
    const LP = [0, 0.865, 0.7]; s.black.push(turn([[0, -0.115], [0.04, -0.11], [0.08, -0.075], [0.1, -0.02], [0.103, 0.025]], ...LP, 'z', 26)); s.gold.push(turn([[0.1, 0.01], [0.112, 0.016], [0.112, 0.042], [0.098, 0.05], [0.094, 0.036]], ...LP, 'z', 28), ...two((q) => [rod([q * 0.1, LP[1], LP[2] - 0.01], [q * 0.145, LP[1] + 0.01, LP[2] - 0.05], 0.013, 8)])); s.glass.push(turn([[0.097, 0.026], [0.07, 0.042], [0.035, 0.05], [0, 0.052]], ...LP, 'z', 26)); for (let i = -2; i <= 2; i++) { const x = i * 0.037, h = Math.sqrt(0.1 * 0.1 - x * x); s.dark.push(pipe([[x, LP[1] - h, LP[2] + 0.04], [x, LP[1], LP[2] + 0.066], [x, LP[1] + h, LP[2] + 0.04]], 0.0048, 6, 8)); }
    for (const q of [-1, 1]) { const g = side([[0.83, 0.96], [0.79, 0.99], [0.66, 1.035], [0.53, 1.035], [0.6, 1.015], [0.7, 0.98]], 0.105, 0.006, q * 0.05), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = Math.abs(P.getX(i)); P.setY(i, P.getY(i) - x * 0.42 - x * x * 1.5); P.setZ(i, P.getZ(i) - x * 1.0); } g.computeVertexNormals(); s.black.push(g); } for (const q of [-1, 1]) s.gold.push(xf(X.armKit().spike(0.02, 0.15, [0, 0, 0], [0, 0, 0], 5), q * 0.075, 1.035, 0.72, [0.95, 0, -q * 0.35]), xf(X.armKit().spike(0.016, 0.11, [0, 0, 0], [0, 0, 0], 5), q * 0.03, 1.05, 0.71, [0.95, 0, -q * 0.12]));
    // (a roll of tools under the lamp)
    s.hideDk.push(turn([[0, -0.115], [0.036, -0.113], [0.043, -0.1], [0.043, 0.1], [0.036, 0.113], [0, 0.115]], 0, 0.735, 0.72, 'x', 16)); s.hide.push(...two((q) => [tor(0.0445, 0.006, q * 0.06, 0.735, 0.72, 'x', 18, 6)])); s.gold.push(...two((q) => [bx(0.018, 0.02, 0.006, 0.002, q * 0.06, 0.735, 0.766)]));
    const GP = N.grip; for (const q of [-1, 1]) {
      const a = [q * 0.3, 1.155, 0.2], b = [q * 0.5, 1.11, 0.13], d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), at = (t) => [GP[0] * q + d.x * t, GP[1] + d.y * t, GP[2] + d.z * t];
      s.iron.push(rod(st(q * 0.045, 0.03, 0), [q * 0.05, 1.07, 0.36], 0.019, 12)); s.steel.push(pipe([[0, 1.085, 0.355], [q * 0.06, 1.085, 0.35], [q * 0.16, 1.15, 0.3], [q * 0.27, 1.165, 0.22], at(-0.05), at(0.07)], 0.0135, 10, 34, 0.5)); s.gold.push(bx(0.05, 0.04, 0.046, 0.008, q * 0.05, 1.085, 0.354));
      // (the grip bound in hide, a guard of iron before the knuckles, its lever)
      const gz = []; for (let i = 0; i <= 12; i++) gz.push([0.0185 + (i % 2 ? 0.0022 : 0), -0.065 + 0.13 * i / 12]); const qn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), gg = X.Geo.lathe([[0.012, -0.067]].concat(gz, [[0.012, 0.067]]), 14); gg.applyQuaternion(qn); gg.translate(GP[0] * q, GP[1], GP[2]); s.hide.push(gg); const ge = X.Geo.lathe([[0.0235, -0.012], [0.026, 0], [0.02, 0.014], [0, 0.018]], 14); ge.applyQuaternion(qn); ge.translate(...at(0.075)); s.gold.push(ge);
      const pv = at(-0.085); s.dark.push(xf(X.makeRbox(0.034, 0.034, 0.045, 0.008, 1), pv[0], pv[1], pv[2] + 0.018)); s.steel.push(pipe([[pv[0], pv[1], pv[2] + 0.04], [q * 0.4, GP[1] + 0.0, GP[2] + 0.075], [q * 0.47, GP[1] - 0.018, GP[2] + 0.06], [q * 0.52, GP[1] - 0.03, GP[2] + 0.035]], 0.0058, 6, 14));
      s.iron.push(pipe([at(0.09), [q * 0.54, GP[1] - 0.03, GP[2] + 0.06], [q * 0.49, GP[1] - 0.02, GP[2] + 0.13], [q * 0.38, GP[1] + 0.01, GP[2] + 0.14], [q * 0.3, GP[1] + 0.02, GP[2] + 0.09]], 0.011, 8, 22)); s.rubber.push(pipe([[pv[0], pv[1] - 0.005, pv[2] + 0.04], [q * 0.29, 1.08, 0.36], [q * 0.17, 0.97, 0.52], [q * 0.13, 0.85, 0.56], [q * 0.12, 0.74, 0.6]], 0.0058, 6, 20), pipe([[pv[0], pv[1], pv[2] + 0.03], [q * 0.2, 1.06, 0.33], [q * 0.09, 0.95, 0.4]], 0.005, 6, 12));
    }
    put('steer', SM, s);
    // ---------------- the lower fork: sliders, the clamp of the brake, the arch over the wheel with its crest
    const ax = V(...N.af).applyMatrix4(SM.clone().invert()).y, sl = { black: [], gold: [], iron: [], dark: [], steel: [] };
    for (const q of [-1, 1]) { sl.iron.push(rod(st(q * FX, -0.43, 0), st(q * FX, ax - 0.03, 0), 0.032, 18, 0.03)); sl.gold.push(turn([[0.031, -0.012], [0.037, -0.008], [0.037, 0.012], [0.027, 0.018]], ...st(q * FX, -0.43, 0), R3, 18)); sl.dark.push(drum(0.04, 0.05, q * 0.122, N.af[1], N.af[2], 'x', 16)); sl.steel.push(drum(0.02, 0.03, q * 0.155, N.af[1], N.af[2], 'x', 6)); }
    sl.dark.push(bx(0.045, 0.06, 0.11, 0.012, -0.1, N.af[1] + 0.13, N.af[2] - 0.155, [RAKE - 0.2, 0, 0]));
    const wF = (a) => 0.098 - 0.02 * Math.pow(Math.max(0, (0.75 - a) / 0.4), 2), RF = N.rf + 0.045; sl.black.push(arch(N.af[2], N.af[1], RF, 0.35, 2.5, wF, 0.024, 0.008, 30, 8)); for (const q of [-1, 1]) { const P = []; for (let i = 0; i <= 24; i++) { const a = 0.35 + 2.15 * i / 24, r = RF - 0.021; P.push([q * wF(a), N.af[1] + Math.sin(a) * r, N.af[2] + Math.cos(a) * r]); } sl.gold.push(pipe(P, 0.0065, 6, 48)); sl.iron.push(rod([q * 0.094, N.af[1] + Math.sin(1.0) * (RF - 0.02), N.af[2] + Math.cos(1.0) * (RF - 0.02)], [q * 0.118, N.af[1] + 0.02, N.af[2] + 0.02], 0.009, 7), rod([q * 0.096, N.af[1] + Math.sin(2.2) * (RF - 0.02), N.af[2] + Math.cos(2.2) * (RF - 0.02)], [q * 0.118, N.af[1] + 0.02, N.af[2] - 0.03], 0.009, 7)); }
    for (let i = 0; i < 6; i++) { const a = 0.55 + i * 0.27, h = 0.085 - i * 0.008, r = RF + 0.004, c = Math.cos(a), q = Math.sin(a), p = (da, o) => [N.af[2] + Math.cos(a + da) * (r + o), N.af[1] + Math.sin(a + da) * (r + o)]; sl.gold.push(side([p(0.15, -0.004), p(0.08, 0.018), p(-0.1, h), p(-0.02, 0.02), p(-0.08, -0.004)], 0.02, 0.005, 0)); void c; void q; }
    put('slide', SM, sl);

    // ---------------- the wheels: cast, five arms to each; a tyre of blocks; discs, the sprocket
    const wheel = (R, W, rim, front) => {
      const o = { rubber: [], black: [], gold: [], steel: [], dark: [] }, w = W / 2, prof = [[rim - 0.01, -w * 0.72], [rim + 0.012, -w * 0.86], [R - 0.055, -w], [R - 0.026, -w * 0.94], [R - 0.014, -w * 0.72], [R - 0.0095, -w * 0.35], [R - 0.008, 0], [R - 0.0095, w * 0.35], [R - 0.014, w * 0.72], [R - 0.026, w * 0.94], [R - 0.055, w], [rim + 0.012, w * 0.86], [rim - 0.01, w * 0.72]];
      o.rubber.push(turn(prof, 0, 0, 0, 'x', 52)); const n = front ? 30 : 28;
      for (let i = 0; i < n; i++) for (const [x, k, tw, wd, ln, dr] of [[-w * 0.33, 0, 0.5, w * 0.52, 0.045, 0.0095], [w * 0.33, 0.5, -0.5, w * 0.52, 0.045, 0.0095], [-w * 0.8, 0.5, 0.1, w * 0.3, 0.034, 0.022], [w * 0.8, 0, -0.1, w * 0.3, 0.034, 0.022]]) { const g = new THREE.BoxGeometry(wd, 0.02, ln); g.rotateY(tw); g.rotateZ(-Math.sign(x) * (Math.abs(x) > w * 0.5 ? 0.42 : 0.05)); g.translate(x, R - dr + 0.0005, 0); g.rotateX((i + k) / n * TAU); o.rubber.push(g); }
      o.black.push(turn([[rim - 0.03, -w * 0.66], [rim + 0.006, -w * 0.78], [rim + 0.006, -w * 0.7], [rim - 0.022, -w * 0.5], [rim - 0.03, 0], [rim - 0.022, w * 0.5], [rim + 0.006, w * 0.7], [rim + 0.006, w * 0.78], [rim - 0.03, w * 0.66], [rim - 0.046, 0], [rim - 0.03, -w * 0.66]], 0, 0, 0, 'x', 44)); o.gold.push(tor(rim + 0.004, 0.0055, -w * 0.79, 0, 0, 'x', 48, 6), tor(rim + 0.004, 0.0055, w * 0.79, 0, 0, 'x', 48, 6));
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, sp = side([[-0.03, 0.05], [0.03, 0.05], [0.036, 0.1], [0.02, rim * 0.62], [0.046, rim - 0.03], [-0.02, rim - 0.03], [-0.014, rim * 0.6], [-0.01, 0.1]], w * 0.7, 0.01, 0); sp.rotateX(a); o.black.push(sp); const g = side([[-0.004, 0.085], [0.012, 0.085], [0.008, rim * 0.6], [0.02, rim - 0.05], [0.006, rim - 0.05], [-0.002, rim * 0.6]], w * 0.76, 0.003, 0); g.rotateX(a); o.gold.push(g); }
      o.dark.push(turn([[0, -w * 0.9], [0.03, -w * 0.9], [0.045, -w * 0.78], [0.062, -w * 0.5], [0.062, w * 0.5], [0.045, w * 0.78], [0.03, w * 0.9], [0, w * 0.9]], 0, 0, 0, 'x', 22)); o.gold.push(tor(0.05, 0.006, -w * 0.72, 0, 0, 'x', 22, 6), tor(0.05, 0.006, w * 0.72, 0, 0, 'x', 22, 6));
      const disc = (x, r) => { const g = X.armKit().ext(circ(r, 40), 0.006, 0.001, [circ(r - 0.042, 24).reverse()].concat(Array.from({ length: 20 }, (_, i) => { const a = i / 20 * TAU, rr = r - 0.012 - (i % 2) * 0.014; return circ(0.0048, 6).map(([p, q]) => [p + Math.cos(a) * rr, q + Math.sin(a) * rr]).reverse(); })), 1); g.rotateY(HP); g.translate(x, 0, 0); o.steel.push(g); for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * TAU; o.dark.push(rod([x, Math.sin(a) * 0.05, Math.cos(a) * 0.05], [x, Math.sin(a) * (r - 0.036), Math.cos(a) * (r - 0.036)], 0.0085, 6)); } };
      if (front) { disc(-w * 0.98, rim * 0.68); disc(w * 0.98, rim * 0.68); }
      else { disc(-w * 0.96, rim * 0.7); const T2 = 34, pt = []; for (let i = 0; i < T2 * 4; i++) { const a = (i + 0.5) / (T2 * 4) * TAU, r = i % 4 < 2 ? 0.137 : 0.126; pt.push([Math.cos(a) * r, Math.sin(a) * r]); } const g = X.armKit().ext(pt, 0.009, 0.0015, Array.from({ length: 5 }, (_, i) => { const a = i / 5 * TAU; return circ(0.024, 10).map(([p, q]) => [p + Math.cos(a) * 0.085, q + Math.sin(a) * 0.085]).reverse(); }), 1); g.rotateY(HP); g.translate(N.cx, 0, 0); o.steel.push(g); }
      return o;
    };
    N.cx = 0.152;
    put('wf', I4, wheel(N.rf, 0.17, 0.27, true)); put('wr', I4, wheel(N.rr, 0.245, 0.235, false));
    // ---------------- the swinging arm, its axle, the clamp of the back brake, the chain round its two wheels
    const AM = new THREE.Matrix4().makeTranslation(...N.piv), AR = N.ar, PV = N.piv, am = { black: [], iron: [], dark: [], steel: [], gold: [], chain: [] };
    for (const q of [-1, 1]) { am.black.push(side([[PV[2] + 0.03, PV[1] + 0.035], [PV[2] + 0.03, PV[1] - 0.035], [AR[2] + 0.06, AR[1] - 0.032], [AR[2] - 0.05, AR[1] - 0.03], [AR[2] - 0.05, AR[1] + 0.03], [AR[2] + 0.06, AR[1] + 0.036], [-0.56, 0.43]], 0.034, 0.008, q * 0.187)); am.dark.push(drum(0.04, 0.05, q * 0.19, PV[1], PV[2], 'x', 18)); am.steel.push(drum(0.026, 0.03, q * 0.212, AR[1], AR[2], 'x', 6), rod([q * 0.187, AR[1], AR[2] - 0.05], [q * 0.187, AR[1], AR[2] - 0.085], 0.007, 6)); am.gold.push(drum(0.034, 0.014, q * 0.208, AR[1], AR[2], 'x', 18), drum(0.022, 0.014, q * 0.212, PV[1], PV[2], 'x', 14)); }
    am.iron.push(rod([-0.19, PV[1], PV[2]], [0.19, PV[1], PV[2]], 0.025, 14)); am.dark.push(bx(0.05, 0.06, 0.1, 0.012, -0.125, AR[1] + 0.11, AR[2] + 0.125, [-0.75, 0, 0]));
    { const zs = PV[2] + 0.07, r1 = 0.131, r0 = 0.055, hw = 0.011, P = [], uv = [], I = [], L = [], n = 20; for (let i = 0; i <= n; i++) { const a = HP + Math.PI * i / n; L.push([AR[2] + Math.cos(a) * r1, AR[1] + Math.sin(a) * r1]); } for (let i = 0; i <= 10; i++) { const a = -HP + Math.PI * i / 10; L.push([zs + Math.cos(a) * r0, PV[1] + Math.sin(a) * r0]); } L.push(L[0].slice()); let len = 0; const S2 = [0]; for (let i = 1; i < L.length; i++) { len += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); S2.push(len); } const reps = Math.round(len / 0.168);
      N.link = len / reps; for (const x of [N.cx - 0.0095, N.cx + 0.0095]) { const b = P.length / 3; L.forEach(([z, y], i) => { const p = L[(i + L.length - 2) % (L.length - 1)], q = L[(i + 1) % (L.length - 1)], tz = q[0] - p[0], ty = q[1] - p[1], l = Math.hypot(tz, ty) || 1; for (const o of [-hw, hw]) { P.push(x, y - tz / l * o, z + ty / l * o); uv.push(S2[i] / len * reps, o > 0 ? 1 : 0); } if (i) { const k = b + i * 2; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } }); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); g.computeVertexNormals(); am.chain.push(g); }
    put('arm', AM, am);
    // ---------------- a spring and its rod, hung from its top, a unit long
    { const h = []; for (let i = 0; i <= 110; i++) { const t = i / 110, a = t * TAU * 8; h.push([Math.cos(a) * 0.036, -0.2 - 0.62 * t, Math.sin(a) * 0.036]); } put('spring', I4, { gold: [new THREE.TubeGeometry(curve(h), 96, 0.0095, 5, false)], steel: [rod([0, -0.1, 0], [0, -0.95, 0], 0.014, 10)], dark: [drum(0.045, 0.09, 0, -0.16, 0, 'y', 16), drum(0.045, 0.05, 0, -0.84, 0, 'y', 16), drum(0.026, 0.05, 0, 0, 0, 'x', 12), drum(0.026, 0.05, 0, -1, 0, 'x', 12), rod([0, 0, 0], [0, -0.14, 0], 0.02, 10)] }); }
    return (SH = out);
  }
  BM.shapes = shapes;
  let tris = 0; BM.tris = () => { if (!tris) for (const [k, l] of Object.entries(shapes())) for (const [, g] of l) tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (k === 'spring' ? 2 : 1); return tris; };

  // ================================================================ put together
  const ST = new THREE.Quaternion().setFromEuler(new THREE.Euler(RAKE, 0, 0)), _q = new THREE.Quaternion(), _v = V(), _w = V(), DN = V(0, -1, 0);
  BM.build = function () {
    const S = shapes(), M0 = BM.mats(), root = new THREE.Group(), b = { root, wheel: 0, own: {}, heat: { value: new THREE.Vector4(0, 0.5, 0, 0) } }; root.name = 'bike'; b.fire = fireMat(); b.chain = M0.chain.clone(); b.chain.map = M0.chain.map.clone(); b.chain.map.needsUpdate = true; b.hot = [];
    const part = (j, p, at, q) => { const g = new THREE.Group(); for (const [m, geo] of S[j]) { const o = new THREE.Mesh(geo, m === 'fire' ? b.fire : m === 'chain' ? b.chain : KIND[m] !== undefined ? ownMat(b, m, j) : M0[m]); o.castShadow = m !== 'fire' && m !== 'glass' && m !== 'tail' && m !== 'wrap'; o.receiveShadow = true; o.userData.m = m; g.add(o); } if (at) g.position.set(...at); if (q) g.quaternion.copy(q); p.add(g); return g; };
    b.body = part('body', root); b.head = new THREE.Group(); b.head.position.set(...N.head); b.head.quaternion.copy(ST); root.add(b.head); b.steer = part('steer', b.head); b.slide = part('slide', b.steer);
    b.axF = V(...N.af).sub(V(...N.head)).applyQuaternion(ST.clone().invert()); b.wf = new THREE.Group(); b.wf.position.copy(b.axF); b.wf.quaternion.copy(ST).invert(); b.slide.add(b.wf); b.spinF = part('wf', b.wf);
    b.arm = part('arm', root, N.piv); b.wr = new THREE.Group(); b.wr.position.set(0, N.ar[1] - N.piv[1], N.ar[2] - N.piv[2]); b.arm.add(b.wr); b.spinR = part('wr', b.wr);
    b.shocks = [-1, 1].map((s) => { const g = part('spring', root, [s * 0.172, 0.665, -0.62]); return { g, s }; });
    // where the hands hold, where the feet stand, where he sits, where each pipe lets go (the -y of it the way it blows)
    const mark = (p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); p.add(o); return o; };
    b.grip = [-1, 1].map((s) => { const p = V(N.grip[0] * s, N.grip[1], N.grip[2]).sub(V(...N.head)).applyQuaternion(ST.clone().invert()); return mark(b.steer, p.x, p.y, p.z); }); b.peg = [-1, 1].map((s) => mark(root, s * N.peg[0], N.peg[1], N.peg[2])); b.seat = mark(root, ...N.seat);
    b.noz = []; for (const e of EX) for (const s of [-1, 1]) { const A = V(...e.end[0]), B = V(...e.end[1]), d = B.clone().sub(A).normalize(), at = B.clone().addScaledVector(d, -0.03); A.x *= s; d.x *= s; at.x *= s; const o = mark(root, at.x, at.y, at.z); o.quaternion.setFromUnitVectors(DN, d); b.noz.push(o); }
    BM.set(b, {}); return b;
  };
  BM.set = function (b, s) {
    b.steer.rotation.y = s.steer || 0; const df = clamp(s.df || 0, -0.13, 0.13), dr = clamp(s.dr || 0, -0.14, 0.12);
    b.slide.position.y = df / Math.cos(RAKE); b.arm.rotation.x = Math.asin(clamp(dr / (N.piv[2] - N.ar[2]), -0.5, 0.5));
    b.spinR.rotation.x = s.roll || 0; b.spinF.rotation.x = s.rf === undefined ? (s.roll || 0) * N.rr / N.rf : s.rf; b.chain.map.offset.x = -((s.roll || 0) * 0.131 / N.link) % 1;
    for (const k of b.shocks) { _v.set(k.s * 0.187, 0.045, -0.47).applyQuaternion(b.arm.quaternion).add(b.arm.position); _w.copy(_v).sub(k.g.position); const l = _w.length(); k.g.quaternion.copy(_q.setFromUnitVectors(DN, _w.divideScalar(l))); k.g.scale.set(1, l, 1); }
    const u = b.fire.uniforms; u.uL.value = clamp(s.core === undefined ? 0.5 : s.core, 0, 1); u.uB.value = s.burn || 0; u.uT.value = (s.t || 0) % 1000;
    b.heat.value.set((s.t || 0) % 1000, u.uL.value, s.burn || 0, clamp(s.heat || 0, 0, 1));
  };
  BM.dispose = (b) => { for (const k in b.own) b.own[k].dispose(); b.fire.dispose(); b.chain.map.dispose(); b.chain.dispose(); if (b.root.parent) b.root.parent.remove(b.root); };
})();
