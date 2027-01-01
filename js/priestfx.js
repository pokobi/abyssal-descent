'use strict';
// 神官: what its prayer, its four rites and 奇跡 look and sound like. Nothing here decides anything (js/priest.js does): every call takes
// positions, numbers and whose it is, so that each screen of a shared game draws them alike.
//   PF.cast(id, pos, r, caster)   heal / bless / ban, at the feet of the caster (ban: at the spot aimed at), as wide as it reaches
//   PF.sun(o, caster)            サンバースト on its way: o is its own record (priest.js: pos, t, T, f the floor under it, top the roof over it)
//   PF.sunBurst(p, r, floor, R)  and the end of it (R: how large it was)
//   PF.cross(o, caster)          ホーリークロス: o is its own record (priest.js: pos its foot, h how tall, top the roof over it, t, fall, T)
//   PF.dim(e, on)                 the mark of one whose blows are weakened in its light
//   PF.ban(e, on)                 the brand on a foe while アーマーブレイク is on it (its chain bursts as it is put on)
//   PF.miracle(pos, r, caster)    奇跡: the light stands for MIR_T s over the one who prays, then falls and goes out to r
//   PF.pray(pos, k, on, caster)   asked every frame of a prayer: the light at the knees (k: how full 信仰 is, 0..1)
//   PF.snd(name, pos)             heal bless ban sun sunEnd cross crossHit crossEnd miracle prayStart prayTick prayFull low deny
//   PF.motion(id, fn)             the arms' motion of a rite; fn run as the hand is in place (PF.HIT s), or at once where no motion can be played
//   PF.act(who, id)               the same motion on a body seen from outside (cast and miracle ask it themselves)
//   PF.pose(J, who, dt)           lays the prayer / the rite on a figure (avatar.js, coop/body.js)
// caster: G.player, or a team-mate's figure. The arms' prayer follows G.player.praying by itself.
(function () {
  const PF = (G.PriestFx = {});
  const U = G.U, CA = G.CastAnim, VX = G.vfx, V3 = THREE.Vector3;
  const V = (x, y, z) => new V3(x || 0, y || 0, z || 0);
  const rnd = (a, b) => a + Math.random() * (b - a), c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const out3 = (x) => 1 - Math.pow(1 - c01(x), 3);
  PF.HIT = 0.12;
  const MIR_T = (PF.MIR_T = 0.32);
  const live = [];
  // (linear light: beeswax and old gold, a dried-blood crimson)
  const WARM = [1.0, 0.72, 0.38], GOLD = [1.0, 0.62, 0.2], BANE = [0.4, 0.014, 0.022];
  const me = () => G.player, seenFp = (w) => w === G.player && !(G.avatar && G.avatar.tpK > 0.5);
  // (what is asked of the shared kit is this screen's own: the other screens are told of the rite, not of each of its parts)
  const quiet = (fn) => (PF.quiet ? PF.quiet(fn) : fn()); // (js/coop/priestsync.js)
  const flash = (p, hex, k, dur, dist) => quiet(() => G.fx.flash(p, hex, k, dur, dist));

  // ================================================================ materials
  const TIME = { value: 0 }, FOG = { d: { value: 0.02 }, c: { value: new THREE.Color(0) } };
  { const f0 = VX.setFog; VX.setFog = function (c, d) { FOG.c.value.set(c); FOG.d.value = d; return f0.apply(VX, arguments); }; }
  const NOISE = `
    float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * vn(p); p = p * 2.11 + vec2(1.3, 7.7); a *= 0.5; } return v; }
    vec2 turn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }`;
  const FOGF = 'exp(-uFogD * uFogD * vD * vD)';
  const mk = (vs, fs, u, o) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({ uT: TIME, uFogD: FOG.d, uFogC: FOG.c }, u), vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false }, o || {}));
  const PRE = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  // what lies on the floor. uK: 0 the mending light going out, 1 the ground a small sun goes over, 2 the sentence, 3 the light a prayer kneels in,
  // 4 the light of the wonder, 5 the floor about a cross of light. uF: where its front is (m), uR: how far it reaches; light is added, matter (the sentence's burnt ground)
  // hides what is under it
  const GR_VS = `uniform float uS; varying vec2 vP; varying float vD; void main() { vP = position.xz * uS; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const GR_FS = `uniform float uT; uniform float uK; uniform float uF; uniform float uR; uniform float uA; uniform float uW; uniform float uSeed; uniform vec2 uO; uniform vec3 uC; uniform float uFogD; uniform vec3 uFogC;
    varying vec2 vP; varying float vD;
    ${NOISE}
    float line(float x, float w) { return exp(-x * x / (w * w)); }
    void main() {
      float d = length(vP); if (d > uR + 0.25) discard;
      vec2 n = vP / max(d, 0.001); float light = 0.0, mat = 0.0; vec3 col = uC; int k = int(uK + 0.5);
      float behind = uF - d, ins = step(0.0, behind);
      if (k == 0) {
        float w = fbm(vP * 1.5 - n * uT * 0.9 + uSeed * 9.0), veins = pow(1.0 - abs(2.0 * vn(vP * 2.3 + w * 1.6 - n * uT * 0.7) - 1.0), 6.0);
        light = line(behind - 0.12, 0.13 + uW * 0.12) * (0.75 + 0.5 * w) + ins * exp(-behind * 0.42) * (0.1 + 0.55 * w * w + 0.35 * veins);
        light += ins * exp(-d * 0.55) * 0.3 * uW;
        light += line(d - uR + 0.06, 0.055) * smoothstep(0.86, 1.0, uF / uR) * 0.6;
        col = mix(uC, vec3(1.0, 0.93, 0.78), veins * 0.5);
      } else if (k == 1) {
        // (uO: where it is, so that what is burnt stays with the ground; brightest under it, its rim licking in and out where its heat ends)
        vec2 g = vP + uO; float f = fbm(g * 1.25 + vec2(0.0, -uT * 0.55)), v = pow(1.0 - abs(2.0 * vn(g * 2.6 + f * 1.8 - vec2(uT * 0.35, 0.0)) - 1.0), 5.0);
        float lk = fbm(n * 4.0 + uSeed * 6.0 - vec2(uT * 0.9, uT * 0.6)), x = sat(1.0 - d / uR);
        light = exp(-d * d * 0.2) * (0.75 + 0.6 * f) + x * (0.12 + 0.55 * f * f + 0.5 * v * x);
        light += line(d - uR + 0.1 + lk * 0.42, 0.07 + 0.09 * lk) * (0.35 + 0.8 * lk);
        col = mix(uC, vec3(1.0, 0.9, 0.7), sat(exp(-d * d * 0.35) + uW));
      } else if (k == 2) {
        float g = fbm(vP * 2.1 + uSeed * 7.0), e = vn(vP * 9.0 + uSeed * 3.0);
        float q = uR * 0.62, burn = smoothstep(uR, uR * 0.7, d + (g - 0.5) * 0.9);
        mat = burn * (0.46 + 0.42 * g) * ins;
        float lw = 0.035 + uR * 0.006, brk = smoothstep(0.34, 0.5, vn(n * 3.1 + uSeed * 11.0));
        float s = line(d - uR + 0.06, lw * 1.3) + line(d - q, lw) * brk + line(d - q + 0.2, lw * 0.6) * brk * 0.7;
        vec2 c = turn(vP, 0.12); float gap = smoothstep(0.1, 0.34, abs(c.x + c.y * 0.35 - 0.12));
        float bar = (1.0 - smoothstep(q * 0.07, q * 0.085, abs(c.x))) * step(abs(c.y + q * 0.02), q * 0.86) + (1.0 - smoothstep(q * 0.07, q * 0.085, abs(c.y + q * 0.28))) * step(abs(c.x), q * 0.5);
        float edge = smoothstep(q * 0.03, q * 0.075, abs(c.x)) * step(abs(c.y + q * 0.28), q * 0.085) + smoothstep(q * 0.03, q * 0.075, abs(c.y + q * 0.28)) * step(abs(c.x), q * 0.085);
        s += clamp(bar, 0.0, 1.0) * (0.55 + 0.25 * clamp(edge, 0.0, 1.0)) * gap;
        float cr = pow(1.0 - abs(2.0 * vn(vec2(vP * 1.15) + g * 1.3 + uSeed * 5.0) - 1.0), 26.0) * burn;
        light = (s * (0.45 + 0.75 * e) + cr * 0.4) * ins * smoothstep(uW - 0.25, uW, g + 0.35 * e);
        light += line(behind - 0.05, 0.16) * 1.2 * (1.0 - smoothstep(uR * 0.8, uR, uF));
        col = mix(uC, vec3(0.8, 0.16, 0.05), pow(e, 3.0) * 0.55);
      } else if (k == 3) {
        float f = fbm(vP * 1.7 + vec2(uT * 0.07, -uT * 0.05)), x = c01x(1.0 - d / uR);
        float ang = atan(vP.x, -vP.y) / 6.28318 + 0.5;
        light = x * x * (0.32 + 0.5 * f) * (0.55 + 0.45 * uW);
        light += line(d - uR * 0.8, 0.022) * (0.1 + 0.4 * step(ang, uW)) * (0.75 + 0.4 * f);
      } else if (k == 5) {
        // (uO: the way its head lies. The figure of the cross in light over the floor, lines round it; the floor broken about its foot, the
        // light coming up through the cracks; a thin bright rim where it ends)
        vec2 c = vec2(vP.x * uO.y - vP.y * uO.x, -(vP.x * uO.x + vP.y * uO.y)); float q = uR * 0.9, hw = uR * 0.085;
        float bm = max(abs(c.x) - hw, max(c.y - q, -c.y - q)), br = max(abs(c.y - uR * 0.3) - hw, abs(c.x) - uR * 0.58), cd = min(bm, br);
        float w = fbm(vP * 1.3 - n * uT * 0.35 + uSeed * 9.0), v = fbm(vP * 2.2 + uSeed * 3.0);
        light = (1.0 - smoothstep(-hw, 0.05, cd)) * (0.3 + 0.35 * w) + line(cd, 0.045) * 0.6 + line(cd - 0.16, 0.03) * 0.3;
        light += exp(-max(cd, 0.0) * 2.4) * 0.14 + sat(1.0 - d / uR) * (0.06 + 0.2 * w * w);
        float ck = pow(1.0 - abs(2.0 * vn(vP * 1.05 + v * 1.5 + uSeed * 5.0) - 1.0), 22.0) + 0.6 * pow(1.0 - abs(2.0 * vn(vP * 2.3 + v + uSeed * 8.0) - 1.0), 18.0) * smoothstep(0.5 * uR, 0.1 * uR, d);
        float cr = ck * smoothstep(uR * 0.85, uR * 0.15, d); mat = sat(cr * 1.2) * 0.3 * ins; light += cr * uW * 1.25;
        light = light * ins + line(d - uR + 0.06, 0.05) * smoothstep(0.86, 1.0, uF / uR) * 0.75 + line(behind - 0.12, 0.2) * 0.9 * (1.0 - smoothstep(uR * 0.75, uR, uF));
        col = mix(uC, vec3(1.0, 0.9, 0.66), sat(cr * uW + line(cd, 0.05) * 0.5 + w * 0.3));
      } else {
        float a = pow(vn(n * 7.0 + uSeed * 4.0 + uT * 0.12), 2.2), w = fbm(vP * 0.8 - n * uT * 1.1);
        light = line(behind - 0.25, 0.3 + uW * 0.3) * (0.8 + 0.4 * w) + ins * exp(-behind * 0.24) * (0.12 + a * 0.75 + w * w * 0.4);
        light += exp(-d * d * 0.09) * 1.1 * uW + line(d - uR + 0.08, 0.075) * smoothstep(0.86, 1.0, uF / uR) * 0.7;
        col = mix(uC, vec3(1.0, 0.95, 0.84), c01x(light * 0.5));
      }
      light *= uA; mat *= uA; float f = ${FOGF};
      if (light + mat < 0.006) discard;
      vec3 soil = vec3(0.012, 0.004, 0.007);
      gl_FragColor = vec4((col * light + mix(uFogC, soil, f) * mat) * mix(1.0, f, step(mat, 0.001) * 1.0), mat);
    }`.replace(/c01x/g, 'sat').replace('float line(', 'float sat(float x) { return clamp(x, 0.0, 1.0); }\n    float line(');
  // what stands up: the wave's own low wall of light (uK 0), a shaft of light from above (2: uDrop, how far
  // down it has come), all fading to nothing at the top
  const WL_VS = `varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vD; void main() { vO = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const WL_FS = `uniform float uT; uniform float uK; uniform float uA; uniform float uDrop; uniform float uSeed; uniform vec3 uC; uniform float uFogD; uniform vec3 uFogC;
    varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vD;
    ${NOISE}
    void main() {
      vec2 n = normalize(vO.xz); float h = clamp(vO.y + 0.5, 0.0, 1.0), up = max(1.0 - h, 0.0001), a; int k = int(uK + 0.5); vec3 col = uC;
      float face = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0001, 1.0);
      if (k == 0) { float w = fbm(n * 6.0 + vec2(uSeed * 7.0, h * 1.2 - uT * 0.9)); a = pow(up, 2.6) * (0.25 + 1.1 * w * w); }
      else {
        float st = fbm(turn(n, uT * 0.05) * 4.2 + uSeed * 6.0), fine = vn(turn(n, -uT * 0.08) * 15.0 + uSeed);
        a = pow(face, 2.4) * (0.2 + 0.95 * st * st + 0.22 * fine) * smoothstep(1.0, 0.55, h) * smoothstep(1.0 - uDrop, 1.0 - uDrop + 0.12, h);
        a += pow(face, 2.4) * exp(-(h - 1.0 + uDrop) * (h - 1.0 + uDrop) * 196.0) * step(uDrop, 0.99) * 0.5;
        col = mix(uC, vec3(1.0, 0.95, 0.86), st * 0.6);
      }
      // (nothing at the very rim, where the edge of a multisampled wall would sparkle)
      a *= uA * smoothstep(0.15, 0.9, vD) * smoothstep(1.0, 0.96, h) * ${FOGF};
      if (!(a > 0.006)) discard;
      gl_FragColor = vec4(col * a, 1.0);
    }`;
  const LIGHT = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, side: THREE.DoubleSide };
  const GEO = {};
  function geos() {
    if (GEO.plane) return GEO;
    GEO.plane = new THREE.PlaneGeometry(2, 2); GEO.plane.rotateX(-Math.PI / 2);
    GEO.wall = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true);
    GEO.shaft = new THREE.CylinderGeometry(0.72, 1, 1, 40, 1, true);
    GEO.quad = new THREE.PlaneGeometry(1, 1);
    return GEO;
  }
  const grMat = (k, c) => mk(GR_VS, GR_FS, { uS: { value: 1 }, uK: { value: k }, uF: { value: 0 }, uR: { value: 1 }, uA: { value: 0 }, uW: { value: 0 }, uSeed: { value: Math.random() }, uO: { value: new THREE.Vector2() }, uC: { value: V(...c) } }, PRE);
  const wlMat = (k, c) => mk(WL_VS, WL_FS, { uK: { value: k }, uA: { value: 0 }, uDrop: { value: 1 }, uSeed: { value: Math.random() }, uC: { value: V(...c) } }, LIGHT);
  const put = (geo, mat, ro) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = ro; G.scene.add(m); return m; };
  const drop = (m) => { if (!m) return; if (m.parent) m.parent.remove(m); m.material.dispose(); };
  const ground = (p, r, k, c) => { const m = put(geos().plane, grMat(k, c), 3), u = m.material.uniforms; m.scale.setScalar(r + 0.3); m.scale.y = 1; m.position.set(p.x, p.y + 0.06, p.z); u.uS.value = r + 0.3; u.uR.value = r; return m; };
  const wall = (p, k, c) => { const m = put(geos().wall, wlMat(k, c), 7); m.position.copy(p); m.visible = false; return m; };
  const shaft = (p, r, h, c) => { const m = put(geos().shaft, wlMat(2, c), 8); m.scale.set(r, h, r); m.position.set(p.x, p.y + h / 2, p.z); m.material.uniforms.uDrop.value = 0; return m; };
  const setWall = (m, p, r, h, a) => { m.visible = a > 0.005; m.scale.set(Math.max(0.05, r), h, Math.max(0.05, r)); m.position.set(p.x, p.y + h / 2, p.z); m.material.uniforms.uA.value = a; };
  // one effect: step(t, dt) false when it is over, end() takes away what it put down
  const run = (step, end) => { const o = { t: 0, step, end }; live.push(o); return o; };
  const mote = (x, y, z, vx, vy, vz, life, s, c, k, grav, drag) => G.fx.add.spawn(x, y, z, vx, vy, vz, life, s, s * 0.3, c[0] * k, c[1] * k, c[2] * k, 0.9, grav || 0, drag || 0);

  // ================================================================ light drawn in to someone (祝福, 奇跡)
  // n threads of it set off round him, wind in and close on what he holds; all in one draw. The target is followed as he moves
  let threadM = null, threadT = null;
  // (a thread of it: bright at the head, running out behind to a hair)
  function threadTex() {
    if (threadT) return threadT;
    const W = 128, H = 32, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), I = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = Math.abs((y + 0.5) / H * 2 - 1), hd = c01((1 - u) / 0.07), w = 0.1 + 0.55 * Math.pow(u, 1.6), a = Math.pow(u, 1.8) * Math.sqrt(hd) * (0.75 * Math.exp(-v * v / (w * w * 0.09)) + 0.32 * Math.exp(-v * v / (w * w * 0.7))) * (1 - v * v), i = (y * W + x) * 4;
      I.data[i] = I.data[i + 1] = I.data[i + 2] = 255; I.data[i + 3] = Math.min(255, a * 255);
    }
    g.putImageData(I, 0, 0); return (threadT = new THREE.CanvasTexture(c));
  }
  const threadMat = () => threadM || (threadM = new THREE.MeshBasicMaterial({ map: threadTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }));
  const _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _a = V(), _b = V(), _p = V();
  const fwdOf = (w) => (w === G.player ? w.yaw : w.yaw || 0);
  function heldAt(w, o) {
    if (seenFp(w)) { G.camera.updateMatrixWorld(); return G.camera.localToWorld(o.set(0.17, -0.2, -0.62)); }
    const y = fwdOf(w); return o.set(w.pos.x - Math.sin(y) * 0.42 + Math.cos(y) * 0.2, w.pos.y + 1.22, w.pos.z - Math.cos(y) * 0.42 - Math.sin(y) * 0.2);
  }
  function threads(who, n, T, c, delay) {
    const M = new THREE.InstancedMesh(geos().quad, threadMat(), n), fp = seenFp(who), S = [], y = fwdOf(who), sn = Math.sin(y), cs = Math.cos(y);
    M.frustumCulled = false; M.renderOrder = 9; M.count = 0; G.scene.add(M);
    for (let i = 0; i < n; i++) {
      const a = fp ? rnd(-1.0, 1.0) : rnd(-3.14, 3.14), d = fp ? rnd(1.5, 2.6) : rnd(1.2, 2.1), sd = Math.sin(a) * d, ah = Math.cos(a) * d;
      S.push({ s: V(-sn * ah + cs * sd, fp ? rnd(0.15, 2.0) : rnd(0.1, 2.3), -cs * ah - sn * sd), d: (delay || 0) + i / n * T * 0.42 + rnd(0, 0.05), T: T * rnd(0.5, 0.6), w: rnd(0.12, 0.34) * (i % 2 ? 1 : -1), z: rnd(0.028, 0.05), hit: false });
      const k = rnd(0.55, 1); M.setColorAt(i, new THREE.Color(c[0] * k, c[1] * k, c[2] * k));
    }
    const at = (q, u, to, o) => { const e = u * u * (1.6 - 0.6 * u), w = Math.sin(u * 3.1416) * q.w; o.set(who.pos.x + q.s.x, who.pos.y + q.s.y, who.pos.z + q.s.z).lerp(to, e); o.x += w * q.s.z * 0.6; o.z -= w * q.s.x * 0.6; o.y += Math.sin(u * 3.1416) * 0.18; return o; };
    return run((t) => {
      const to = heldAt(who, _p); let j = 0, left = false; const cam = G.camera.position;
      for (const q of S) {
        const u = (t - q.d) / q.T; if (u < 1) left = true; else if (!q.hit) { q.hit = true; mote(to.x + rnd(-0.05, 0.05), to.y + rnd(-0.05, 0.05), to.z + rnd(-0.05, 0.05), rnd(-0.3, 0.3), rnd(0.05, 0.5), rnd(-0.3, 0.3), rnd(0.2, 0.45), fp ? 0.018 : 0.035, c, 1.1, 0, 2); }
        if (u <= 0 || u >= 1) continue;
        at(q, u, to, _a); at(q, Math.max(0, u - 0.16 - 0.12 * u), to, _b);
        _x.subVectors(_a, _b); const L = Math.max(q.z, _x.length() * 1.15); _x.normalize(); _z.subVectors(cam, _a).normalize(); _y.crossVectors(_z, _x).normalize(); _z.crossVectors(_x, _y);
        const w = q.z * Math.min(1, u / 0.2) * (1 - 0.45 * u) * (fp ? 0.75 : 1.7) * Math.min(1, 0.35 + 0.35 * _a.distanceTo(cam));
        _m.makeBasis(_x.multiplyScalar(L), _y.multiplyScalar(w), _z); _m.setPosition(_a.lerp(_b, 0.5)); M.setMatrixAt(j, _m);
        // (the colours go with the places: they are set by the order drawn, near enough alike)
        j++;
      }
      M.count = j; M.instanceMatrix.needsUpdate = true;
      return left;
    }, () => { G.scene.remove(M); M.dispose(); });
  }
  // who stands within r of p: each lit by a rite that is for all of them
  function folk(p, r) {
    const o = [], P = me(), near = (w) => w.pos && Math.hypot(w.pos.x - p.x, w.pos.z - p.z) <= r + 0.3 && Math.abs(w.pos.y - p.y) < 8;
    if (P && !P.dead && near(P)) o.push(P);
    if (PF.mates) for (const w of PF.mates()) if (w !== P && !w.dead && near(w)) o.push(w);
    return o;
  }

  // ================================================================ iron let go: links of a chain, pieces of plate
  // all of them of all foes in two draws, falling, turning, lying a moment and gone
  const BN = 128, bits = { link: [], plate: [] }, BM = {};
  function ironTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#6a6468'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 900; i++) { const v = rnd(50, 150) | 0, w = rnd(0.6, 2.6); g.fillStyle = `rgba(${v + 8},${v},${v + 2},0.35)`; g.fillRect(rnd(0, 64), rnd(0, 64), w * rnd(1, 3), w); }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${rnd(80, 120) | 0},46,30,0.4)`; g.beginPath(); g.arc(rnd(0, 64), rnd(0, 64), rnd(1, 4), 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  function bitMesh() {
    if (BM.link) return BM;
    const mat = BM.mat = new THREE.MeshStandardMaterial({ map: ironTex(), color: 0xa89ca0, roughness: 0.5, metalness: 0.75, emissive: 0x2a0308 });
    const lk = new THREE.TorusGeometry(0.052, 0.0145, 7, 14); lk.scale(0.78, 1.32, 1);
    // (a torn piece of plate: bent, its edge ragged)
    const pl = new THREE.PlaneGeometry(0.17, 0.2, 4, 4), P = pl.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), e = Math.max(Math.abs(x) / 0.085, Math.abs(y) / 0.1); if (e > 0.95) P.setXY(i, x * (0.55 + 0.5 * Math.abs(Math.sin(i * 5.1))), y * (0.6 + 0.45 * Math.abs(Math.cos(i * 3.7)))); P.setZ(i, -x * x * 5 - y * y * 1.8 + 0.012 * Math.sin(i * 2.3)); }
    pl.computeVertexNormals();
    BM.pmat = mat.clone(); BM.pmat.side = THREE.DoubleSide;
    for (const [n, g, m] of [['link', lk, mat], ['plate', pl, BM.pmat]]) { const q = BM[n] = new THREE.InstancedMesh(g, m, BN); q.frustumCulled = false; q.count = 0; q.castShadow = false; }
    return BM;
  }
  const _q = new THREE.Quaternion(), _s = V(), _e = new THREE.Euler();
  function bit(n, p, v, y0, life, s) {
    const L = bits[n]; if (L.length >= BN) L.shift();
    L.push({ p: p.clone(), v, y0, t: 0, life, s, e: V(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)), w: V(rnd(-13, 13), rnd(-13, 13), rnd(-13, 13)) });
  }
  function stepBits(dt) {
    for (const n of ['link', 'plate']) {
      const L = bits[n]; if (!L.length && !(BM[n] && BM[n].count)) continue;
      const M = bitMesh()[n]; if (M.parent !== G.scene) G.scene.add(M);
      let j = 0;
      for (let i = L.length - 1; i >= 0; i--) {
        const b = L[i]; b.t += dt; if (b.t > b.life) { L.splice(i, 1); continue; }
        b.v.y -= 11 * dt; b.p.addScaledVector(b.v, dt); b.e.addScaledVector(b.w, dt);
        if (b.p.y < b.y0 + 0.03) { b.p.y = b.y0 + 0.03; if (b.v.y < -1) { b.v.y *= -0.28; b.v.x *= 0.55; b.v.z *= 0.55; b.w.multiplyScalar(0.45); } else { b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.e.x += (Math.PI / 2 - b.e.x % 3.1416) * Math.min(1, dt * 10); } }
        _m.compose(b.p, _q.setFromEuler(_e.set(b.e.x, b.e.y, b.e.z)), _s.setScalar(b.s * Math.min(1, (b.life - b.t) / 0.3))); M.setMatrixAt(j++, _m);
      }
      M.count = j; M.instanceMatrix.needsUpdate = true; if (!j && M.parent) M.parent.remove(M);
    }
  }

  // ================================================================ the rites that are done where one stands, and アーマーブレイク
  const RITE = {};
  // 治癒: a warm light opens at the feet and goes out over the floor to its reach, a low glow standing on its front; motes rise out of the
  // ground it has crossed, thicker about each one it mends
  RITE.heal = function (p, r, who) {
    const T = 0.62, D = 1.7, g = ground(p, r, 0, WARM), w = wall(p, 0, WARM), F = folk(p, r); let acc = 0;
    flash(V(p.x, p.y + 0.9, p.z), 0xffc070, 13, 0.55, Math.min(16, r + 2));
    run((t, dt) => {
      const u = out3(t / T), f = r * u, a = Math.min(1, t / 0.06) * (1 - sm(0.75, D, t)), G0 = g.material.uniforms;
      G0.uF.value = f; G0.uA.value = a * 1.05; G0.uW.value = Math.exp(-t * 2.6);
      setWall(w, p, f, 0.55 + 0.75 * (1 - u), (1 - sm(0.55, 1, u)) * 0.6 * Math.min(1, t / 0.05));
      acc += dt * (t < 1.15 ? 85 : 0);
      for (; acc > 1; acc--) { const an = rnd(0, 6.283), d = Math.sqrt(Math.random()) * f; mote(p.x + Math.cos(an) * d, p.y + 0.06, p.z + Math.sin(an) * d, 0, rnd(0.5, 1.5), 0, rnd(0.6, 1.2), rnd(0.02, 0.045), WARM, 0.9, 0, 0.5); }
      if (t < 1.3) for (const b of F) if (Math.random() < dt * 38 && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) <= f + 0.1) {
        const an = rnd(0, 6.283), fp = seenFp(b), d = fp ? rnd(0.7, 1.3) : rnd(0.3, 0.55); mote(b.pos.x + Math.cos(an) * d, b.pos.y + rnd(0.05, 0.9), b.pos.z + Math.sin(an) * d, -Math.sin(an) * 0.5, rnd(0.9, 1.9), Math.cos(an) * 0.5, rnd(0.5, 0.95), fp ? 0.022 : 0.045, WARM, 1.1, 0, 0.8);
      }
      return t < D;
    }, () => { drop(g); drop(w); });
  };
  // 祝福: gold out of the air, in to what each of them holds, lit a moment as it closes; its reach drawn once, thin, on the floor
  RITE.bless = function (p, r, who) {
    const T = 0.5, D = 1.15, g = ground(p, r, 0, GOLD), F = folk(p, r);
    run((t) => { const G0 = g.material.uniforms; G0.uF.value = r * out3(t / T); G0.uA.value = 0.62 * Math.min(1, t / 0.08) * (1 - sm(0.5, D, t)); G0.uW.value = 0; return t < D; }, () => drop(g));
    for (const b of F) {
      const dl = b === who ? 0 : Math.hypot(b.pos.x - p.x, b.pos.z - p.z) / r * 0.25, fp = seenFp(b); threads(b, fp ? 34 : 26, 0.72, GOLD, dl); let done = false;
      run((t) => {
        if (t < dl + 0.62) return true; if (done) return false; done = true;
        const q = heldAt(b, V()); flash(q, 0xffb84a, 8, 0.4, 6);
        for (let i = 0; i < 16; i++) mote(q.x + rnd(-0.06, 0.06), q.y + rnd(-0.06, 0.06), q.z + rnd(-0.06, 0.06), rnd(-0.9, 0.9), rnd(-0.2, 1.3), rnd(-0.9, 0.9), rnd(0.3, 0.7), fp ? 0.016 : 0.032, GOLD, 1.2, 0.6, 2.4);
        return false;
      });
    }
  };
  // アーマーブレイク: the sentence falls on the spot (a brand of dried blood, its cross broken through), strikes, and burns there; a ring of chain round
  // it flies apart. What it does to each foe it takes is PF.ban
  RITE.ban = function (p, r) {
    const HT = 0.13, D = 2.1, g = ground(p, r, 2, BANE), fall = put(geos().plane, grMat(2, BANE), 8), w = wall(p, 0, BANE); let hit = false;
    { const u = fall.material.uniforms; u.uS.value = r * 0.62; u.uR.value = r * 0.58; u.uF.value = r; u.uSeed.value = g.material.uniforms.uSeed.value; fall.scale.set(r * 0.62, 1, r * 0.62); fall.material.polygonOffset = false; fall.material.side = THREE.DoubleSide; }
    run((t, dt) => {
      const k = c01(t / HT), G0 = g.material.uniforms; fall.position.set(p.x, p.y + 0.1 + 3.4 * (1 - k * k), p.z); fall.material.uniforms.uA.value = t < HT ? 0.4 + 0.6 * k : 0; fall.visible = t < HT;
      if (t < HT) return true;
      if (!hit) {
        hit = true; flash(V(p.x, p.y + 0.8, p.z), 0xb01830, 20, 0.35, r + 3);
        const n = Math.round(10 + r); for (let i = 0; i < n; i++) { const a = i / n * 6.283, c = Math.cos(a), s = Math.sin(a), d = r * 0.6; bit('link', V(p.x + c * d, p.y + 0.12, p.z + s * d), V(c * rnd(0.8, 3), rnd(2, 4.6), s * rnd(0.8, 3)), p.y, rnd(1.0, 1.7), rnd(1.0, 1.4)); }
        for (let i = 0; i < 22; i++) { const a = rnd(0, 6.283), c = Math.cos(a), s = Math.sin(a), d = rnd(0.2, 0.95) * r; G.fx.norm.spawn(p.x + c * d, p.y + 0.1, p.z + s * d, c * 1.4, rnd(0.2, 1), s * 1.4, rnd(0.7, 1.3), 0.35, rnd(1.0, 1.7), 0.09, 0.045, 0.055, 0.3, -0.15, 2.2); }
      }
      const q = t - HT, u = out3(q / 0.2);
      G0.uF.value = r * u; G0.uA.value = (0.72 + 0.4 * Math.exp(-q * 6)) * (1 - sm(1.2, D, t)); G0.uW.value = sm(0.7, D, t) * 0.95;
      setWall(w, p, r * u, 0.9, (1 - sm(0.12, 0.4, q)) * 0.9);
      if (t < 1.4 && Math.random() < dt * 40) { const a = rnd(0, 6.283), d = rnd(0.1, 1) * r; mote(p.x + Math.cos(a) * d, p.y + 0.05, p.z + Math.sin(a) * d, 0, rnd(0.4, 1.3), 0, rnd(0.4, 0.9), rnd(0.018, 0.035), BANE, 1.7, 0, 0.6); }
      return t < D;
    }, () => { drop(g); drop(fall); drop(w); });
  };
  PF.cast = function (id, pos, r, caster) {
    const f = RITE[id]; if (!f || !pos || !G.scene) return;
    PF.act(caster, id); f(V(pos.x, pos.y, pos.z), Math.max(0.5, r || 1), caster || null);
  };

  // ================================================================ サンバースト
  // a small sun: its face boiling gold and white, darker and redder to its limb; tongues of fire standing off it all round, and the
  // glow of them; the ground lit and licked by it as far as it burns; embers drawn up, the grit of its way scorched. It keeps its size to the end: in
  // its last second it whitens and its tongues grow, and it is let go: a shell of white fire out to where it reaches, the wave of it over the ground
  const N3 = `
    float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1137, 0.0997)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
  const SN_VS = `varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vD; void main() { vO = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
  // (uK 0: the ball itself; 1: the shell of its burst, bright at its rim and torn as it thins)
  const SN_FS = `uniform float uT; uniform float uK; uniform float uA; uniform float uW; uniform float uSeed; uniform float uFogD;
    varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vD;
    ${N3}
    void main() {
      float mu = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0001, 1.0), F = ${FOGF};
      if (uK < 0.5) {
        vec3 q = vO * 3.2 + uSeed * 9.0 + vec3(0.0, uT * 0.45, uT * 0.2); float g = 0.6 * n3(q) + 0.4 * n3(q * 2.3 + 3.1);
        float cell = 1.0 - abs(2.0 * n3(vO * 7.5 + g * 2.2 - vec3(uT * 0.5, 0.0, uT * 0.3)) - 1.0), h = clamp(g * 0.75 + pow(cell, 3.0) * 0.5, 0.0, 1.0);
        vec3 c = mix(vec3(0.95, 0.24, 0.03), vec3(1.25, 0.72, 0.24), smoothstep(0.22, 0.55, h)); c = mix(c, vec3(1.7, 1.4, 0.92), smoothstep(0.5, 0.92, h));
        c = mix(c * vec3(0.95, 0.6, 0.38), c, pow(mu, 0.6)) * (0.7 + 0.7 * mu); c = mix(c, vec3(2.0, 1.85, 1.55), uW);
        float a = uA * smoothstep(0.02, 0.22, mu); gl_FragColor = vec4(c * a * mix(0.75, 1.0, F), a); return;
      }
      float n = 0.6 * n3(vO * 4.0 + uSeed * 9.0) + 0.4 * n3(vO * 9.0 - uT), rim = pow(1.0 - mu, 2.2);
      float a = uA * (rim * 1.1 + 0.1) * smoothstep(uW - 0.2, uW + 0.12, n) * smoothstep(0.4, 1.6, vD) * F; if (!(a > 0.005)) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.95, 0.82), rim) * a, 0.0);
    }`;
  // (its fire and its glow, on a square turned to the eye; put out softly at the floor and the roof, so that no line is cut where it meets them)
  const CO_VS = `varying vec2 vP; varying float vY; varying float vD; void main() { vP = position.xy * 2.0; vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const CO_FS = `uniform float uT; uniform float uA; uniform float uW; uniform float uB; uniform float uSeed; uniform float uLo; uniform float uHi; uniform float uFogD;
    varying vec2 vP; varying float vY; varying float vD;
    ${NOISE}
    void main() {
      float d = length(vP); if (d > 1.0) discard; vec2 n = vP / max(d, 0.001);
      float e = max(0.0, d - uB) / (1.0 - uB), w = fbm(n * 2.6 + vec2(uSeed * 7.0, uT * 0.5)), s = fbm(turn(n, e * 0.9 + uT * 0.12) * 5.5 + vec2(uSeed * 3.0 - e * 2.2 + uT * 1.5, uT * 0.4));
      float up = clamp(n.y * 0.5 + 0.5, 0.0, 1.0), r = fbm(vec2(vP.x * 6.5 + uSeed * 5.0, vP.y * 3.4 - uT * 3.1)); // (r: the fire going up, whichever side of it)
      float len = (0.1 + 0.55 * w * w) * (0.7 + 0.9 * up * up) + 0.3 * uW, fl = smoothstep(len, 0.0, e) * pow(mix(s, r, 0.25 + 0.5 * up), 1.5) * 2.1;
      float gl = exp(-e * 7.0) * 0.55 + exp(-e * 2.6) * 0.17, a = (fl + gl) * smoothstep(1.0, 0.55, d) * smoothstep(uB * 0.72, uB * 0.98, d);
      a *= uA * smoothstep(uLo, uLo + 0.7, vY) * smoothstep(uHi, uHi - 0.7, vY) * smoothstep(0.35, 1.5, vD) * ${FOGF};
      if (!(a > 0.004)) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.84, 0.52), clamp(exp(-e * 5.0) + uW, 0.0, 1.0)) * a, 0.0);
    }`;
  const snMat = (k) => mk(SN_VS, SN_FS, { uK: { value: k }, uA: { value: 0 }, uW: { value: 0 }, uSeed: { value: Math.random() } }, k ? LIGHT : { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
  const coMat = () => mk(CO_VS, CO_FS, { uA: { value: 0 }, uW: { value: 0 }, uB: { value: 0.3 }, uSeed: { value: Math.random() }, uLo: { value: -1e3 }, uHi: { value: 1e3 } }, LIGHT);
  const ball = () => GEO.ball || (GEO.ball = new THREE.IcosahedronGeometry(1, 12));
  const scorch = (x, y, z, s) => quiet(() => G.fx.decal(V(x, y + 0.02, z), V(0, 1, 0), 'scorch', s, true));
  let sunN = 0;
  PF.sun = function (o, who) {
    if (!G.scene || !o) return; PF.act(who, 'sun');
    const R0 = (o.d && o.d.r) || 5, K = 3.6, w = G.world, b = put(ball(), snMat(0), 6), co = put(geos().quad, coMat(), 8), g = ground(o.pos, R0, 1, GOLD), B = b.material.uniforms, Q = co.material.uniforms, G0 = g.material.uniforms;
    const lamp = w && w.lightSources ? { pos: o.pos.clone(), color: '#ffc27a', intensity: 0, range: 17, flame: 0, emit: false, ph: 0, prio: 6, steady: true } : null; if (lamp) w.lightSources.push(lamp);
    let acc = 0, acw = 0, acp = 0, acf = 0, last = null; const key = 'sun' + (sunN = (sunN + 1) % 1000);
    // (no larger than the room it goes through lets it be: seen a second ahead, so that it is never squeezed or let out at once)
    const fit = (a) => Math.min(1.2, Math.max(0.35, (a.w || 1.25) - 0.05), Math.max(0.35, (a.top - (a.f === null ? a.y - 3 : a.f)) * 0.3)), N = o.pts.length - 1, ahead = () => { let m = 9; for (let i = Math.floor(Math.min(1, o.t / o.T) * N), e = Math.min(N, Math.ceil((o.t + 1) / o.T * N)); i <= e; i++) m = Math.min(m, fit(o.pts[i])); return m; };
    let size = ahead();
    run((t, dt) => {
      if (o.off || o.done) return false;
      const p = o.pos, born = sm(0, 0.5, o.t), left = o.T - o.t, end = 1 - sm(0, 1, left), q0 = ahead();
      size += Math.max(-0.9 * dt, Math.min(left < 1 ? 0 : 0.3 * dt, q0 - size)); const R = o.R = size * (0.1 + 0.9 * born);
      if (G.sfx && G.sfx.loopFrom) G.sfx.loopFrom(key, 'sunfire', p, 0.25 + 0.75 * born + 0.5 * end);
      b.position.copy(p); b.scale.setScalar(R); b.rotation.y = o.t * 0.5; B.uA.value = 1; B.uW.value = Math.max(1 - sm(0, 0.35, o.t), end * end);
      const S = R * K * 2; co.position.copy(p); co.quaternion.copy(G.camera.quaternion); co.scale.setScalar(S); Q.uB.value = 1 / K; Q.uA.value = (0.85 + 0.08 * Math.sin(o.t * 23)) * born * (1 + end); Q.uW.value = end; Q.uLo.value = o.f === null ? -1e3 : o.f; Q.uHi.value = o.top;
      g.visible = o.f !== null; if (g.visible) { g.position.set(p.x, o.f + 0.06, p.z); G0.uO.value.set(p.x, p.z); G0.uF.value = R0; G0.uA.value = 0.62 * born * (0.94 + 0.06 * Math.sin(o.t * 19)) * (1 + 0.8 * end); G0.uW.value = end * 0.6; }
      if (lamp) { lamp.pos.copy(p); lamp.intensity = 26 * born * (0.93 + 0.07 * Math.sin(o.t * 21)) * (1 + end); }
      // embers up from the ground it burns, drawn in a little under it; sparks and rags of fire thrown off its face, left behind it
      acc += dt * 75 * born; for (; acc > 1; acc--) { if (o.f === null) continue; const a = rnd(0, 6.283), d = Math.sqrt(Math.random()) * R0, c = Math.cos(a), s = Math.sin(a); mote(p.x + c * d, o.f + 0.05, p.z + s * d, -c * d * 0.25, rnd(0.8, 2.4), -s * d * 0.25, rnd(0.5, 1.1), rnd(0.018, 0.045), GOLD, 1.5, -0.2, 0.6); }
      // (引力: streaks of light bent in to it from as far as it draws, quicker the nearer)
      if (o.d && o.d.g && left > 0.3) for (acp += dt * 90 * born; acp > 1; acp--) {
        const a = rnd(0, 6.283), D = G.Priest.PULL.r, r = D * rnd(0.45, 1), c = Math.cos(a), s = Math.sin(a), y = (o.f === null ? p.y - 1.2 : o.f) + rnd(0.15, 2.2), tl = rnd(0.32, 0.5), v = (r - R) / tl;
        G.fx.streak.spawn(p.x + c * r, y, p.z + s * r, -c * v - s * v * 0.28, (p.y - y) / tl, -s * v + c * v * 0.28, tl, rnd(0.012, 0.024), 1.5, 0.86, 0.4, 1.6, 0, 0.09);
      }
      acw += dt * 34 * born; for (; acw > 1; acw--) {
        const z = rnd(-1, 1), a = rnd(0, 6.283), q = Math.sqrt(1 - z * z), x = q * Math.cos(a), y = q * Math.sin(a), v = rnd(0.8, 2.6);
        if (Math.random() < 0.55) G.fx.streak.spawn(p.x + x * R, p.y + y * R, p.z + z * R, x * v * 1.6, y * v * 1.6 + 0.8, z * v * 1.6, rnd(0.25, 0.55), rnd(0.008, 0.016), 1.4, 0.72, 0.24, 1.5, 1.2, 0.06);
        else G.fx.flameLick(p.x + x * R * 0.9, p.y + y * R * 0.8, p.z + z * R * 0.9, rnd(0.7, 1.3));
      }
      // fire standing off the top of it, and low on the ground it goes over
      acf += dt * (46 + 50 * end) * born; for (; acf > 1; acf--) {
        const a = rnd(0, 6.283), d = Math.sqrt(Math.random());
        if (Math.random() < 0.68) G.fx.flameLick(p.x + Math.cos(a) * d * R * 0.85, p.y + Math.sqrt(1 - d * d * 0.72) * R * 0.9, p.z + Math.sin(a) * d * R * 0.85, rnd(1.0, 1.9));
        else if (o.f !== null) G.fx.flameLick(p.x + Math.cos(a) * d * R0 * 0.8, o.f + 0.05, p.z + Math.sin(a) * d * R0 * 0.8, rnd(0.6, 1.2));
      }
      // those in its heat are alight while they are in it
      if (G.enemies && born > 0.5) for (const e of G.enemies.inRadius(p, R0)) if (e.alive && !e.ally && Math.random() < dt * 11) { const r = (e.radius || 0.5) * 0.8, h = e.height || 1.8; G.fx.flameLick(e.pos.x + rnd(-r, r), e.pos.y + rnd(0.15, 0.85) * h, e.pos.z + rnd(-r, r), rnd(0.7, 1.1)); }
      if (o.f !== null && born > 0.6 && (!last || last.distanceTo(p) > 1.8)) { last = p.clone(); scorch(p.x, o.f, p.z, 2.6); }
      return true;
    }, () => { drop(b); drop(co); drop(g); if (lamp) { const i = w.lightSources.indexOf(lamp); if (i >= 0) w.lightSources.splice(i, 1); } });
  };
  // (残り火: the floor it went over, alight; k: how much of it is left)
  PF.ember = function (p, r, dt, k) {
    if (!G.scene) return;
    for (let n = dt * 40 * k; n > 0; n--) { if (n < 1 && Math.random() > n) break; const a = rnd(0, 6.283), d = Math.sqrt(Math.random()) * r, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; G.fx.flameLick(x, p.y + 0.08, z, rnd(0.55, 1) * (0.5 + 0.5 * k)); if (Math.random() < 0.3) mote(x, p.y + 0.1, z, rnd(-0.3, 0.3), rnd(0.7, 1.9), rnd(-0.3, 0.3), rnd(0.5, 1), rnd(0.015, 0.035), GOLD, 1.4, -0.2, 0.6); }
  };
  PF.sunBurst = function (p, r, floor, R) {
    if (!G.scene || !p) return;
    const T = 0.42, D = 1.5, sh = put(ball(), snMat(1), 9), core = put(ball(), snMat(0), 8), on = floor !== null && floor !== undefined, y0 = on ? floor : p.y - 1.4, q = V(p.x, y0, p.z);
    const g = on ? ground(q, r, 4, GOLD) : null, w = on ? wall(q, 0, GOLD) : null, U1 = sh.material.uniforms, U2 = core.material.uniforms, S = G.fx.streak;
    flash(p, 0xffe2b0, 75, 0.5, r * 3); if (on) scorch(p.x, floor, p.z, r * 1.25);
    for (let i = 0; i < 64; i++) { const z = rnd(-0.35, 1), a = rnd(0, 6.283), k = Math.sqrt(1 - z * z), v = rnd(7, 21); S.spawn(p.x, p.y, p.z, Math.cos(a) * k * v, z * v * 0.8, Math.sin(a) * k * v, rnd(0.3, 0.75), rnd(0.012, 0.026), 1.7, 1.05, 0.42, 7, 1.8, 0.05); }
    for (let i = 0; i < 90; i++) { const a = rnd(0, 6.283), v = rnd(1, 9); mote(p.x + Math.cos(a) * 0.6, p.y + rnd(-0.8, 0.8), p.z + Math.sin(a) * 0.6, Math.cos(a) * v, rnd(0.5, 6), Math.sin(a) * v, rnd(0.8, 2.0), rnd(0.025, 0.06), GOLD, 1.7, 2.2, 1.3); }
    if (on) for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283, c = Math.cos(a), s = Math.sin(a); G.fx.norm.spawn(p.x + c * 1.4, floor + 0.15, p.z + s * 1.4, c * rnd(8, 14), rnd(0.3, 1.3), s * rnd(8, 14), rnd(0.9, 1.6), 0.6, rnd(1.6, 2.8), 0.36, 0.3, 0.23, 0.2, -0.15, 2.8); }
    for (let i = 0; i < 12; i++) { const a = rnd(0, 6.283), v = rnd(0.5, 2.6); G.fx.norm.spawn(p.x, p.y + rnd(-0.4, 0.6), p.z, Math.cos(a) * v, rnd(0.8, 2.4), Math.sin(a) * v, rnd(1.2, 2.2), 0.8, rnd(2.2, 3.4), 0.13, 0.11, 0.1, 0.26, -0.3, 1.6); }
    let acl = 0;
    run((t, dt) => {
      const u = out3(t / T), f = r * u;
      // (fire left standing over the ground as the wave goes out, thinning)
      if (on) for (acl += dt * 150 * (1 - sm(0.3, 1.2, t)); acl > 1; acl--) { const a = rnd(0, 6.283), d = Math.sqrt(Math.random()) * f * 0.9; G.fx.flameLick(p.x + Math.cos(a) * d, floor + 0.05, p.z + Math.sin(a) * d, rnd(0.8, 1.7)); }
      sh.visible = t < T + 0.12; sh.position.copy(p); sh.scale.setScalar(Math.max(0.3, f)); U1.uA.value = 1.25 * (1 - sm(T * 0.35, T + 0.12, t)); U1.uW.value = -0.25 + 0.95 * sm(0, T + 0.12, t);
      core.visible = t < 0.2; core.position.copy(p); core.scale.setScalar(R || 1.2); U2.uW.value = 1; U2.uA.value = 1 - sm(0.03, 0.2, t);
      if (g) { const G0 = g.material.uniforms; G0.uF.value = f; G0.uA.value = 1.05 * Math.min(1, t / 0.03) * (1 - sm(0.45, D, t)); G0.uW.value = Math.exp(-t * 4); setWall(w, q, f, 1.9 - 1.0 * u, (1 - sm(0.55, 1, u)) * 0.9); }
      return t < D;
    }, () => { drop(sh); drop(core); drop(g); drop(w); });
  };

  // ================================================================ ホーリークロス
  // a cross of light, as tall as three men: white gold down its middle, dark old gold at its edges, light running up in it. It comes down
  // foot first with a long tail over it and stands in the floor; the floor about it cracks and the light comes through, and lies over it
  // as far as it reaches in the figure of a cross. It breathes slowly while it stands, and comes apart upward into motes as it ends.
  // Under a low roof it is a smaller one, and comes out of the roof itself (uHi: nothing of it is drawn above that)
  const CX = { arm: 0.285, beam: 0.715, hw: 0.047, dp: 0.036 }; // (of its height: half the crossbeam, where it lies, half the width of its timbers, half their depth)
  const CX_D = `
    float bx(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
    float crossD(vec2 p, float kx) { return min(bx(p, vec2(0.0, 0.5), vec2(${CX.hw}, 0.5)), bx(p, vec2(0.0, ${CX.beam}), vec2(max(${CX.hw}, ${CX.arm} * kx), ${CX.hw}))); }`;
  const CR_VS = `varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vD; varying float vY; void main() { vO = position; vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; vec4 mv = viewMatrix * w; vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const CR_FS = `uniform float uT; uniform float uA; uniform float uW; uniform float uOut; uniform float uSeed; uniform float uHi; uniform float uLo; uniform float uFogD;
    varying vec3 vO; varying vec3 vN; varying vec3 vV; varying float vD; varying float vY;
    ${NOISE}
    ${CX_D}
    void main() {
      if (vY > uHi || vY < uLo - 0.05) discard;
      float in0 = clamp(-crossD(vO.xy, 1.0) / ${CX.hw}, 0.0, 1.0), mu = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0001, 1.0);
      // (light going up in it, slow and uneven, finer threads over it)
      float w = fbm(vec2(vO.x * 15.0 + uSeed * 7.0, vO.y * 5.0 - uT * 0.55)), th = pow(1.0 - abs(2.0 * vn(vec2(vO.x * 30.0 + w * 1.6 + vO.z * 20.0, vO.y * 7.0 - uT * 0.9 + uSeed * 3.0)) - 1.0), 4.0);
      float heart = smoothstep(0.1, 0.95, in0);
      vec3 c = mix(vec3(0.62, 0.3, 0.045), vec3(1.0, 0.68, 0.26), smoothstep(0.05, 0.5, in0));
      c = mix(c, vec3(1.22, 1.08, 0.8), heart * (0.62 + 0.38 * w)) + vec3(0.3, 0.2, 0.08) * th * in0;
      // (its edge: a line of deep gold that holds its shape against the light round it)
      c = mix(c, vec3(0.42, 0.17, 0.02), (1.0 - smoothstep(0.0, 0.16, in0)) * 0.75);
      c *= 0.78 + 0.3 * mu; c = mix(c, vec3(1.5, 1.4, 1.15), uW);
      // (coming apart: from its foot and its ends, in flakes, each lit as it goes)
      float g = 0.62 * vn(vO.xy * 26.0 + uSeed * 9.0) + 0.38 * vn(vO.xy * 60.0), cut = uOut * 1.5 - 0.35 * (1.0 - vO.y) * uOut, left = g - cut + 0.02;
      if (left < 0.0) discard; c += vec3(1.0, 0.72, 0.3) * (1.0 - smoothstep(0.0, 0.14, left)) * step(0.001, uOut);
      float a = uA * (0.72 + 0.2 * in0); c += vec3(1.0, 0.8, 0.45) * smoothstep(0.35, 0.0, uHi - vY) * 0.8;
      gl_FragColor = vec4(c * a * mix(0.7, 1.0, ${FOGF}), a);
    }`;
  // (the glow round it, on an upright square turned to the eye: uX how much of its breadth is seen from there; uTail the light left over it as it falls)
  const CG_VS = `varying vec2 vP; varying float vY; varying float vD; void main() { vP = vec2(position.x * 1.7, position.y * 2.6 + 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const CG_FS = `uniform float uT; uniform float uA; uniform float uX; uniform float uTail; uniform float uSeed; uniform float uLo; uniform float uHi; uniform float uFogD;
    varying vec2 vP; varying float vY; varying float vD;
    ${NOISE}
    ${CX_D}
    void main() {
      float d = max(0.0, crossD(vP, uX)), r = vn(vec2(atan(vP.x, vP.y - ${CX.beam}) * 5.0 + uSeed * 9.0, uT * 0.35));
      float a = exp(-d * 30.0) * 0.5 + exp(-d * 9.0) * (0.13 + 0.09 * r);
      // (its tail: threads drawn out straight over it)
      float u = clamp(vP.y - 0.9, 0.0, 1.5) / 1.5, th = vn(vec2(vP.x * 46.0 + uSeed * 5.0, vP.y * 1.5 + uT * 9.0));
      a += uTail * step(0.9, vP.y) * pow(1.0 - u, 2.0) * exp(-vP.x * vP.x * (160.0 + 500.0 * u)) * (0.35 + 1.3 * th * th);
      a *= uA * smoothstep(0.85, 0.5, abs(vP.x)) * smoothstep(-0.3, 0.0, vP.y) * smoothstep(2.3, 1.6, vP.y) * smoothstep(uLo, uLo + 0.5, vY) * smoothstep(uHi, uHi - 0.25, vY) * smoothstep(0.35, 1.6, vD) * ${FOGF};
      if (!(a > 0.004)) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.56, 0.16), vec3(1.0, 0.9, 0.66), clamp(exp(-d * 24.0), 0.0, 1.0)) * a, 0.0);
    }`;
  const crMat = () => mk(CR_VS, CR_FS, { uA: { value: 1 }, uW: { value: 0 }, uOut: { value: 0 }, uSeed: { value: Math.random() }, uHi: { value: 1e3 }, uLo: { value: -1e3 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthWrite: true });
  const cgMat = () => mk(CG_VS, CG_FS, { uA: { value: 0 }, uX: { value: 1 }, uTail: { value: 0 }, uSeed: { value: Math.random() }, uLo: { value: -1e3 }, uHi: { value: 1e3 } }, LIGHT);
  // (one metre tall, its foot at 0, drawn to a point there; its edges taken off)
  function crossGeo() {
    if (GEO.cross) return GEO.cross;
    const { arm: a, beam: b, hw: h, dp } = CX, e = 0.007, s = new THREE.Shape(), P = [[0, -0.03], [h * 0.55, 0.025], [h * 0.92, 0.12], [h, 0.3], [h, b - h], [a, b - h], [a, b + h], [h, b + h], [h, 1], [-h, 1], [-h, b + h], [-a, b + h], [-a, b - h], [-h, b - h], [-h, 0.3], [-h * 0.92, 0.12], [-h * 0.55, 0.025]];
    P.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
    GEO.cross = new THREE.ExtrudeGeometry(s, { depth: (dp - e) * 2, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 2 }); GEO.cross.translate(0, 0, -(dp - e)); return GEO.cross;
  }
  // the floor about p as far as r, a sheet of it that lies on its steps and slopes; where it falls away the sheet has a hole. Level floor: the plane as ever
  function floorSheet(p, r, mat) {
    const w = G.world, at = (x, z) => { const f = w.floorBelow(x, p.y + 1.3, z); return f > -50 && Math.abs(f - p.y) < 1.9 ? f - p.y : NaN; };
    let flat = true; for (let i = 0; i < 12 && flat; i++) { const a = i / 12 * 6.283, q = r * (i % 2 ? 0.95 : 0.5), f = at(p.x + Math.cos(a) * q, p.z + Math.sin(a) * q); flat = Math.abs(f) < 0.04; }
    const u = mat.uniforms; u.uR.value = r; let m;
    if (flat) { m = put(geos().plane, mat, 3); m.scale.set(r + 0.3, 1, r + 0.3); u.uS.value = r + 0.3; }
    else {
      const N = 20, R = r + 0.3, P = new Float32Array((N + 1) * (N + 1) * 3), I = []; u.uS.value = 1;
      for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k += 3) { const x = (i / N * 2 - 1) * R, z = (j / N * 2 - 1) * R; P[k] = x; P[k + 2] = z; P[k + 1] = x * x + z * z > (R + 0.9) * (R + 0.9) ? NaN : at(p.x + x, p.z + z); }
      const y = (a) => P[a * 3 + 1], tri = (a, b, c) => { const A = y(a), B = y(b), C = y(c); if (Math.max(A, B, C) - Math.min(A, B, C) < 0.75) I.push(a, b, c); };
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if (!Number.isNaN(y(a) + y(b) + y(c))) tri(a, c, b); if (!Number.isNaN(y(b) + y(c) + y(d))) tri(b, c, d); }
      for (let k = 1; k < P.length; k += 3) if (Number.isNaN(P[k])) P[k] = 0;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); m = put(g, mat, 3); m.userData.own = g;
    }
    m.position.set(p.x, p.y + 0.06, p.z); return m;
  }
  let crossN = 0;
  PF.cross = function (o, who) {
    if (!G.scene || !o) return; PF.act(who, 'cross');
    const p = o.pos, r = o.r, H = o.h, w = G.world, body = put(crossGeo(), crMat(), 6), gl = put(geos().quad, cgMat(), 8), g = floorSheet(p, r, grMat(5, GOLD)), wv = wall(p, 0, GOLD), rim = wall(p, 0, GOLD);
    const B = body.material.uniforms, Q = gl.material.uniforms, G0 = g.material.uniforms, from = who && who.pos ? who.pos : G.camera.position, yaw = Math.atan2(from.x - p.x, from.z - p.z), UPF = Math.min(24, o.top - p.y - 0.3 - H);
    // (its face to the one who called it; the figure on the floor lies the same way, its head away from them)
    body.rotation.y = yaw; G0.uO.value.set(Math.sin(yaw), Math.cos(yaw)); G0.uSeed.value = B.uSeed.value; B.uHi.value = Q.uHi.value = o.top; B.uLo.value = Q.uLo.value = p.y; Q.uLo.value = p.y - 0.2;
    const side = !!(o.d && o.d.x), lamp = !side && w && w.lightSources ? { pos: V(p.x, p.y + H * 0.6, p.z), color: '#ffdf9a', intensity: 0, range: 15, flame: 0, emit: false, ph: 0, prio: 6, steady: true } : null; if (lamp) w.lightSources.push(lamp);
    const drop0 = Math.max(H + 0.6, Math.min(24, UPF > 0 ? UPF + H : 0)), key = 'cross' + (crossN = (crossN + 1) % 1000); let hit = false, acc = 0, acb = 0, gone = 0, chk = 0, floor = true;
    const spark = (n, k) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), c = Math.cos(a), s = Math.sin(a), v = rnd(2.5, 11) * k; G.fx.streak.spawn(p.x + c * 0.3, p.y + 0.15, p.z + s * 0.3, c * v, rnd(1.5, 9) * k, s * v, rnd(0.3, 0.7), rnd(0.01, 0.022), 1.5, 1.12, 0.58, 9, 1.6, 0.05); } };
    run((t, dt) => {
      if (o.off) { gone += dt; if (gone > 0.25) return false; }
      const q = o.t - o.fall, left = o.fall + o.T - o.t, fade = o.off ? 1 - gone / 0.25 : 1;
      // (falling: slow to be seen at first, then all its weight; the camera's side of it lit before it lands)
      const k = c01(o.t / o.fall), y = q < 0 ? drop0 * (1 - Math.pow(k, 2.1)) : 0, out = sm(0, 0.75, 0.75 - left), pulse = 0.5 + 0.5 * Math.sin(Math.max(0, q) * 1.55 - 0.6), hot = q < 0 ? 0.35 * k : Math.exp(-q * 7);
      const pop = q < 0 ? 1 : 1 + 0.05 * Math.exp(-q * 9) * Math.cos(q * 42);
      body.visible = out < 1; body.position.set(p.x, p.y + y, p.z); body.scale.set(H * (2 - pop), H * pop, H * (2 - pop)); B.uA.value = Math.min(1, o.t / 0.05) * fade; B.uW.value = 0.75 * hot; B.uOut.value = out;
      // (its glow: an upright square, as broad as it looks from here)
      const cx = G.camera.position.x - p.x, cz = G.camera.position.z - p.z, ca = Math.atan2(cx, cz), br = 0.82 + 0.3 * pulse; gl.rotation.y = ca; gl.scale.set(H * 1.7, H * 2.6, 1); gl.position.set(p.x, p.y + y + H, p.z);
      Q.uX.value = Math.abs(Math.cos(ca - yaw)); Q.uTail.value = q < 0 ? 1.15 * sm(0, 0.25, k) : 1.15 * Math.exp(-q * 8); Q.uA.value = (q < 0 ? 0.9 : br + 0.9 * hot) * (1 - out) * fade;
      if (q < 0) { for (acb += dt * 120; acb > 1; acb--) mote(p.x + rnd(-0.28, 0.28) * H * 0.5, Math.min(o.top - 0.2, p.y + y + rnd(0.2, 1.3) * H), p.z + rnd(-0.28, 0.28) * H * 0.2, rnd(-0.3, 0.3), rnd(-2, 1), rnd(-0.3, 0.3), rnd(0.25, 0.6), rnd(0.02, 0.045), GOLD, 1.3, 0, 1.2); G0.uA.value = 0.3 * k * k; G0.uF.value = r * 0.3 * k; G0.uW.value = 0; if (lamp) { lamp.pos.y = Math.min(o.top - 0.5, p.y + y + H * 0.5); lamp.intensity = 12 * k; } return true; }
      if (!hit && !o.off) {
        hit = true; flash(V(p.x, p.y + 1.6, p.z), 0xffe0a0, 46, 0.4, r * 2.4); spark(54, 1);
        for (let i = 0; i < 80; i++) { const a = rnd(0, 6.283), d = Math.sqrt(Math.random()) * r, c = Math.cos(a), s = Math.sin(a); mote(p.x + c * d, p.y + 0.08, p.z + s * d, c * rnd(0, 1.2), rnd(1.2, 6.5) * (1 - 0.5 * d / r), s * rnd(0, 1.2), rnd(0.7, 1.7), rnd(0.022, 0.055), i % 3 ? GOLD : WARM, 1.35, 1.2, 1.2); }
        for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, c = Math.cos(a), s = Math.sin(a); G.fx.norm.spawn(p.x + c * 0.9, p.y + 0.14, p.z + s * 0.9, c * rnd(7, 12), rnd(0.3, 1.2), s * rnd(7, 12), rnd(0.8, 1.4), 0.5, rnd(1.3, 2.3), 0.34, 0.3, 0.24, 0.2, -0.12, 3); }
        for (let i = 0; i < 16; i++) { const a = rnd(0, 6.283), c = Math.cos(a), s = Math.sin(a), v = rnd(1, 4.5); G.fx.norm.spawn(p.x + c * 0.4, p.y + 0.1, p.z + s * 0.4, c * v, rnd(2.5, 6.5), s * v, rnd(0.5, 1), rnd(0.05, 0.11), 0.05, 0.16, 0.14, 0.12, 0.95, 14, 0.3); }
      }
      if ((chk -= dt) < 0) { chk = 0.3; const f = w.floorBelow(p.x, p.y + 0.5, p.z); floor = f > -50 && Math.abs(f - p.y) < 0.6; } // (the floor fallen away: the cross stays where it stands, its light finds nothing to lie on)
      if (G.sfx && G.sfx.loopFrom && !side && !o.off && left > 0.1) G.sfx.loopFrom(key, 'choir', V(p.x, p.y + 1.5, p.z), sm(0.1, 0.9, q) * sm(0, 0.8, left) * (0.82 + 0.18 * pulse));
      const u = out3(q / 0.3); g.visible = rim.visible = floor; G0.uF.value = Math.max(0.3, r * u); G0.uA.value = (0.52 + 0.12 * pulse + 0.75 * Math.exp(-q * 4)) * sm(0, 0.9, left) * fade; G0.uW.value = 0.55 + 0.25 * pulse + 0.7 * Math.exp(-q * 2.2);
      setWall(wv, p, r * u, 2.3 - 1.3 * u, (1 - sm(0.55, 1, u)) * 0.85 * fade); if (floor) setWall(rim, p, r, 0.5 + 0.1 * pulse, sm(0.2, 0.7, q) * sm(0, 0.8, left) * 0.3 * fade);
      if (lamp) { lamp.pos.y = p.y + H * 0.6; lamp.intensity = (19 + 5 * pulse + 30 * hot) * sm(0, 0.7, left) * fade; }
      // (motes up out of the floor in its light; off the cross itself as it comes apart)
      acc += dt * (q < 0.6 ? 90 : 46) * (floor ? 1 : 0.3); for (; acc > 1; acc--) { const a = rnd(0, 6.283), d = Math.sqrt(Math.random()) * r; mote(p.x + Math.cos(a) * d, p.y + 0.06, p.z + Math.sin(a) * d, 0, rnd(0.5, 1.5), 0, rnd(0.9, 1.9), rnd(0.014, 0.036), Math.random() < 0.6 ? GOLD : WARM, 1.1, -0.1, 0.3); }
      if (out > 0 && out < 1) for (acb += dt * 230; acb > 1; acb--) { const bar = Math.random() < 0.36, x = bar ? rnd(-CX.arm, CX.arm) : rnd(-CX.hw, CX.hw), h = bar ? CX.beam + rnd(-CX.hw, CX.hw) : Math.random(), yy = p.y + h * H; if (yy < o.top) mote(p.x + Math.cos(yaw) * x * H, yy, p.z - Math.sin(yaw) * x * H, rnd(-0.5, 0.5), rnd(0.7, 2.6), rnd(-0.5, 0.5), rnd(0.6, 1.4), rnd(0.02, 0.05), Math.random() < 0.5 ? GOLD : WARM, 1.35, -0.3, 0.7); }
      return !o.done;
    }, () => { if (g.userData.own) g.userData.own.dispose(); drop(body); drop(gl); drop(g); drop(wv); drop(rim); if (lamp) { const i = w.lightSources.indexOf(lamp); if (i >= 0) w.lightSources.splice(i, 1); } });
  };
  // the mark of one whose blows are weakened (與ダメージ-25%): a sword let down, its point to the floor, in a thin ring; small, low on the
  // body, where アーマーブレイク's brand is not
  let dimT = null;
  function dimTex() {
    if (dimT) return dimT;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.lineJoin = 'round';
    const sword = (o) => { g.beginPath(); for (const [x, y] of [[56 - o, 50], [72 + o, 50], [71 + o, 92], [64, 106 + o * 1.6], [57 - o, 92]]) g.lineTo(x, y); g.closePath(); g.fill(); g.fillRect(44 - o, 42 - o, 40 + 2 * o, 9 + 2 * o); g.fillRect(60 - o, 26 - o, 8 + 2 * o, 18 + 2 * o); g.beginPath(); g.arc(64, 23, 6 + o, 0, 7); g.fill(); };
    g.strokeStyle = 'rgba(30,16,2,0.8)'; g.lineWidth = 12; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); g.strokeStyle = '#e8b04a'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
    g.fillStyle = 'rgba(30,16,2,0.85)'; sword(4.5); g.fillStyle = '#ffe2a0'; sword(0); g.fillStyle = '#c08428'; g.fillRect(63, 52, 2.4, 42);
    dimT = new THREE.CanvasTexture(c); dimT.colorSpace = THREE.SRGBColorSpace; return dimT;
  }
  const dimMat = () => new THREE.SpriteMaterial({ map: dimTex(), transparent: true, depthWrite: false, opacity: 0, fog: true });
  const dimmed = new Map();
  PF.dim = function (e, on) {
    if (!e) return; const was = dimmed.get(e);
    if (!on) { if (was) was.off = true; return; }
    if (was) { was.off = false; return; } if (!G.scene) return;
    const s = new THREE.Sprite(dimMat()), H = e.height || 1.8, R = e.radius || 0.5, sz = Math.min(1.1, Math.max(0.3, H * 0.19)), rec = { off: false, k: 0 }; s.renderOrder = 6; G.scene.add(s); dimmed.set(e, rec);
    run((t, dt) => {
      const gone = rec.off || !e.alive; rec.k = c01(rec.k + (gone ? -dt / 0.2 : dt / 0.14)); if (gone && rec.k <= 0) return false;
      if (e.centerPos) _a.copy(e.centerPos()); else _a.set(e.pos.x, e.pos.y + H * 0.5, e.pos.z); _b.subVectors(G.camera.position, _a); _b.y *= 0.4; const L = _b.length() || 1;
      s.position.copy(_a).addScaledVector(_b, Math.min(L * 0.5, R + 0.18) / L); s.position.y -= H * 0.2 + 0.12 * (1 - rec.k); s.scale.setScalar(sz * (1 + 0.5 * (1 - rec.k))); s.material.opacity = rec.k * 0.9;
      return true;
    }, () => { if (dimmed.get(e) === rec) dimmed.delete(e); if (s.parent) s.parent.remove(s); s.material.dispose(); });
  };

  // ================================================================ the brand on one shut out
  let brandT = null;
  function brandTex() {
    if (brandT) return brandT;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.lineCap = 'butt';
    const all = (w, col) => {
      g.strokeStyle = g.fillStyle = col; g.lineWidth = w;
      for (const [a, b] of [[-2.75, -0.5], [-0.28, 1.35], [1.62, 3.3]]) { g.beginPath(); g.arc(64, 64, 47, a, b); g.stroke(); }
      const bar = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
      bar(64, 26, 62, 60); bar(68, 70, 65, 102); bar(42, 49, 60, 48); bar(68, 47, 87, 49);
    };
    all(15, 'rgba(18,2,6,0.85)'); g.shadowColor = '#d01838'; g.shadowBlur = 9; all(7.5, '#b8142f'); g.shadowBlur = 0; all(2.6, '#ff7a70');
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.1, 0.55)})`; g.fillRect(rnd(0, 128), rnd(0, 128), rnd(0.6, 2.4), rnd(0.6, 2.4)); }
    brandT = new THREE.CanvasTexture(c); brandT.colorSpace = THREE.SRGBColorSpace; return brandT;
  }
  const brandMat = () => new THREE.SpriteMaterial({ map: brandTex(), transparent: true, depthWrite: false, opacity: 0, fog: true });
  const marked = new Map();
  PF.ban = function (e, on) {
    if (!e) return; const was = marked.get(e);
    if (!on) { if (was) was.off = true; return; }
    if (was && !was.off) return; if (was) { was.off = false; return; }
    const s = new THREE.Sprite(brandMat()), H = e.height || 1.8, R = e.radius || 0.5; s.renderOrder = 6; G.scene.add(s);
    const at = (o) => { const c = e.centerPos ? e.centerPos() : V(e.pos.x, e.pos.y + H * 0.55, e.pos.z); return o.copy(c); }, sz = Math.min(1.5, Math.max(0.42, H * 0.27)), rec = { off: false };
    marked.set(e, rec);
    { // the chain round it drawn tight and burst, its plate split off it
      const c = at(V()), n = Math.min(14, Math.round(8 + H * 1.5)), k = Math.min(2.2, Math.max(0.9, H / 1.9)), y0 = e.pos.y;
      for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = Math.cos(a), z = Math.sin(a), v = rnd(1.4, 3.4); bit('link', V(c.x + x * R, c.y + rnd(-0.2, 0.2) * k, c.z + z * R), V(x * v, rnd(1.5, 3.8), z * v), y0, rnd(0.9, 1.5), k * rnd(1.0, 1.25)); }
      for (let i = 0; i < 7; i++) { const a = rnd(0, 6.283), x = Math.cos(a), z = Math.sin(a), v = rnd(1, 2.8); bit('plate', V(c.x + x * R, c.y + rnd(-0.25, 0.4) * k, c.z + z * R), V(x * v, rnd(1.2, 3.2), z * v), y0, rnd(1.0, 1.6), k * rnd(0.6, 1.1)); }
      for (let i = 0; i < 12; i++) mote(c.x + rnd(-R, R), c.y + rnd(-0.4, 0.4) * k, c.z + rnd(-R, R), rnd(-1.6, 1.6), rnd(-0.4, 2), rnd(-1.6, 1.6), rnd(0.25, 0.55), rnd(0.025, 0.05), BANE, 2.4, 2, 1.5);
    }
    run((t, dt) => {
      const gone = rec.off || !e.alive || !e.model || !e.model.group || !e.model.group.parent;
      rec.k = c01((rec.k || 0) + (gone ? -dt / 0.3 : dt / 0.12));
      if (gone && rec.k <= 0) return false;
      at(_a); _b.subVectors(G.camera.position, _a); _b.y *= 0.4; const L = _b.length() || 1;
      // (laid on the front of the body to whoever looks, just clear of it; struck in large and closing to its size)
      s.position.copy(_a).addScaledVector(_b, Math.min(L * 0.5, R + 0.16) / L); s.position.y += H * 0.08;
      const ks = 1 + 1.1 * Math.pow(1 - c01(t / 0.16), 2); s.scale.setScalar(sz * ks);
      s.material.opacity = rec.k * (0.66 + 0.16 * Math.sin(t * 2.4) + 0.3 * (1 - c01(t / 0.35)));
      if (!gone && Math.random() < dt * 7) { const a = rnd(0, 6.283); mote(_a.x + Math.cos(a) * R, _a.y + rnd(-0.4, 0.3) * H, _a.z + Math.sin(a) * R, 0, rnd(0.25, 0.7), 0, rnd(0.5, 1), rnd(0.02, 0.035), BANE, 1.8, 0, 0.4); }
      return true;
    }, () => { if (marked.get(e) === rec) marked.delete(e); if (s.parent) s.parent.remove(s); s.material.dispose(); });
  };

  // ================================================================ 奇跡
  // the air over the one who prays brightens and motes are drawn up into it (MIR_T s, the arms going up); the light comes down on him, and
  // goes out over the ground to its reach; each one it finds stands in a thin shaft of their own a while
  PF.miracle = function (pos, r, caster) {
    if (!pos || !G.scene) return; PF.act(caster, 'miracle');
    const p = V(pos.x, pos.y, pos.z), H = 26, T = 0.95, D = 3.0, g = ground(p, r, 4, WARM), w = wall(p, 0, WARM), own = seenFp(caster);
    const s1 = shaft(p, 2.5, H, WARM), s2 = shaft(p, 0.95, H, [1, 0.86, 0.62]), F = folk(p, r).filter((b) => b !== caster), shafts = []; let hit = false, acc = 0;
    run((t, dt) => {
      const q = t - MIR_T, dn = sm(0.1, MIR_T, t), aS = Math.min(1, t / 0.1) * (1 - sm(1.7, D - 0.2, t)), fl = Math.exp(-Math.max(0, q) * 3.5);
      s1.material.uniforms.uDrop.value = s2.material.uniforms.uDrop.value = 0.12 + 0.88 * dn;
      s1.material.uniforms.uA.value = aS * (own ? 0.16 + 0.16 * fl : 0.4 + 0.3 * fl); s2.material.uniforms.uA.value = aS * (own ? 0 : 0.34 + 0.34 * fl);
      acc += dt * (q < 0 ? 60 : t < 2.1 ? 95 : 0);
      for (; acc > 1; acc--) {
        const an = rnd(0, 6.283);
        if (q < 0) { const d = rnd(0.7, 2.2); mote(p.x + Math.cos(an) * d, p.y + rnd(0, 1.4), p.z + Math.sin(an) * d, -Math.cos(an) * d * 1.4, rnd(3, 6), -Math.sin(an) * d * 1.4, rnd(0.25, 0.45), rnd(0.02, 0.04), WARM, 1.1, 0, 0.4); }
        else { const d = Math.sqrt(Math.random()) * Math.min(r, 13) * out3(q / T); mote(p.x + Math.cos(an) * d, p.y + rnd(1.2, 5), p.z + Math.sin(an) * d, rnd(-0.12, 0.12), rnd(-1.1, -0.4), rnd(-0.12, 0.12), rnd(0.9, 1.7), rnd(0.02, 0.045), WARM, 0.95, 0, 0.1); }
      }
      if (q < 0) return true;
      if (!hit) {
        hit = true; flash(V(p.x, p.y + 2.2, p.z), 0xffd890, 26, 0.9, Math.min(26, r));
        for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, c = Math.cos(a), s = Math.sin(a); G.fx.norm.spawn(p.x + c * 1.6, p.y + 0.12, p.z + s * 1.6, c * rnd(7, 13), rnd(0.2, 0.9), s * rnd(7, 13), rnd(0.9, 1.5), 0.6, rnd(1.6, 2.6), 0.55, 0.5, 0.42, 0.14, -0.1, 2.6); }
        if (caster) threads(caster, 30, 0.8, WARM, 0.1);
      }
      const u = 1 - Math.pow(1 - c01(q / T), 2.4), f = r * u, G0 = g.material.uniforms;
      G0.uF.value = f; G0.uA.value = Math.min(1, q / 0.05) * (1 - sm(1.3, D - MIR_T, q)) * (own ? 0.42 : 0.7); G0.uW.value = Math.exp(-q * 1.5);
      setWall(w, p, f, 2.6 - 1.2 * u, (1 - sm(0.6, 1, u)) * 0.6);
      for (const b of F) if (!b._prMir && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) <= f) { b._prMir = true; const m = shaft(b.pos, 0.95, 14, WARM); shafts.push({ m, b, t: 0 }); threads(b, 20, 0.7, WARM, 0.05); }
      for (const x of shafts) { x.t += dt; const U0 = x.m.material.uniforms; U0.uDrop.value = sm(0, 0.16, x.t); U0.uA.value = (seenFp(x.b) ? 0.25 : 0.8) * (1 - sm(0.8, 1.7, x.t)); x.m.position.set(x.b.pos.x, x.b.pos.y + 7, x.b.pos.z); }
      return t < D;
    }, () => { drop(g); drop(w); drop(s1); drop(s2); for (const x of shafts) { drop(x.m); x.b._prMir = false; } for (const b of F) b._prMir = false; });
  };

  // ================================================================ the prayer's own light
  const PRAY = new Map();
  PF.pray = function (pos, k, on, caster) {
    const key = caster || me(); let o = PRAY.get(key);
    if (!on || !pos) { if (o) o.seen = -1; return; }
    if (!G.scene) return;
    if (!o) {
      const g = ground(pos, 1.35, 3, WARM), s = shaft(pos, 0.85, 4.2, WARM); s.material.uniforms.uDrop.value = 1;
      o = { p: V(), k: 0, w: 0, seen: 0, acc: 0 }; PRAY.set(key, o);
      run((t, dt) => {
        o.seen = o.seen < 0 ? -1 : o.seen + dt; const out = o.seen < 0 || o.seen > 0.25;
        o.w = c01(o.w + (out ? -dt / 0.35 : dt / 0.7)); if (out && o.w <= 0) return false;
        g.position.set(o.p.x, o.p.y + 0.06, o.p.z); s.position.set(o.p.x, o.p.y + 2.1, o.p.z);
        const br = 0.92 + 0.08 * Math.sin(t * 1.75), fp = seenFp(key); g.material.uniforms.uA.value = o.w * br * 0.85; g.material.uniforms.uW.value = o.k;
        s.material.uniforms.uA.value = fp ? 0 : o.w * br * (0.05 + 0.08 * o.k);
        o.acc += dt * o.w * (out ? 0 : 5 + 13 * o.k);
        for (; o.acc > 1; o.acc--) { const a = rnd(0, 6.283), d = fp ? rnd(0.75, 1.5) : rnd(0.25, 1.15); mote(o.p.x + Math.cos(a) * d, o.p.y + 0.05, o.p.z + Math.sin(a) * d, rnd(-0.05, 0.05), rnd(0.28, 0.6), rnd(-0.05, 0.05), rnd(1.4, 2.6), fp ? rnd(0.008, 0.016) : rnd(0.016, 0.032), WARM, 0.95, -0.03, 0.1); }
        return true;
      }, () => { if (PRAY.get(key) === o) PRAY.delete(key); drop(g); drop(s); });
    }
    o.seen = 0; o.p.copy(pos); o.k = c01(k || 0);
  };

  // ================================================================ its clock
  PF.step = function (dt) {
    TIME.value += dt;
    for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; let ok = false; try { o.t += dt; ok = o.step(o.t, dt); } catch (e) { console.error(e); } if (!ok) { live.splice(i, 1); try { if (o.end) o.end(); } catch (e) { console.error(e); } } }
    stepBits(dt);
  };
  PF.clear = function () { while (live.length) { const o = live.pop(); try { if (o.end) o.end(); } catch (e) { console.error(e); } } bits.link.length = bits.plate.length = 0; stepBits(0); marked.clear(); dimmed.clear(); PRAY.clear(); };
  PF.count = () => live.length;
  { const up = VX.update, cl = VX.clear; VX.update = function (dt) { up.call(VX, dt); if (G.scene) PF.step(dt); }; VX.clear = function () { cl.call(VX); PF.clear(); }; }
  // every shader of it made behind the loading screen, and kept: one of each stands by, never let go
  let warmG = null; const ws0 = VX.warmShow;
  VX.warmShow = function () {
    const back = ws0 ? ws0.apply(VX, arguments) : null;
    try {
      if (!warmG && G.scene) {
        const B = bitMesh(), q = geos(), one = (g, m) => { const i = new THREE.InstancedMesh(g, m, 1); i.setMatrixAt(0, new THREE.Matrix4()); return i; };
        const th = one(q.quad, threadMat()); th.setColorAt(0, new THREE.Color(1, 1, 1));
        warmG = new THREE.Group(); warmG.add(new THREE.Mesh(q.plane, grMat(0, WARM)), new THREE.Mesh(q.wall, wlMat(0, WARM)), th, new THREE.Mesh(ball(), snMat(0)), new THREE.Mesh(ball(), snMat(1)), new THREE.Mesh(q.quad, coMat()), one(B.link.geometry, B.mat), one(B.plate.geometry, B.pmat), new THREE.Sprite(brandMat()), new THREE.Mesh(crossGeo(), crMat()), new THREE.Mesh(q.quad, cgMat()), new THREE.Sprite(dimMat()));
        warmG.traverse((o) => { o.frustumCulled = false; });
      }
      if (warmG && G.scene) { warmG.position.set(0, -500, 0); warmG.visible = true; G.scene.add(warmG); }
    } catch (e) { /* made at their first use */ }
    return () => { if (back) back(); if (warmG && warmG.parent) warmG.parent.remove(warmG); };
  };

  // ================================================================ sounds (audio.js A.priest)
  PF.snd = function (name, pos) { if (G.sfx && G.sfx.priest) G.sfx.priest(name, pos || null); };

  // ================================================================ the arms (castanim.js, its keys: the right hand's, mirrored for the left)
  const GQ = [0.35, 0.35, -2.3], RQ = [-0.4, 0.1, 0.5], G0 = () => ({ t: 0, p: 'grip', q: GQ, f: 'grip' }), GE = (t) => ({ t, p: 'grip', f: 'grip', e: 's' });
  const OFF = (t, p) => [G0(), { t, p: p || [0.1, -0.36, -0.44], q: [0.4, 0.1, -1.4], f: 'relax', e: 'o' }];
  const hf = (i, m, r, l, t) => ({ f: [i, m, r, l], t });
  // an open hand held out to someone: the fingers easy, a little curled, the thumb away
  const GIVE = hf([0.06, 0.14, 0.08, -0.12], [0.1, 0.18, 0.1, -0.01], [0.16, 0.22, 0.12, 0.07], [0.22, 0.26, 0.14, 0.16], [0.0, 0.08, 0.12, 0.4]);
  // the fingers of one hand laid between and over the other's, the thumb across the top
  const FOLD = hf([0.86, 0.62, 0.3, 0.02], [0.9, 0.66, 0.32, 0], [0.94, 0.68, 0.33, -0.01], [0.98, 0.7, 0.34, -0.03], [0.34, 0.3, 0.3, 0.12]);
  // (a light in the hand: at the palm, or at the two fingers' tips)
  const glows = {};
  // (the light in the hand: a small white heart, a glow that thins out to nothing, fine uneven rays in it)
  let glowT = null;
  function glowTex() {
    if (glowT) return glowT;
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = (x + 0.5) / N * 2 - 1, Y = (y + 0.5) / N * 2 - 1, d = Math.hypot(X, Y), a = Math.atan2(Y, X), ray = 0.5 + 0.28 * Math.sin(a * 7 + 1.3) + 0.22 * Math.sin(a * 12 + 0.4), out = Math.pow(c01(1 - d), 2), i = (y * N + x) * 4;
      I.data[i] = I.data[i + 1] = I.data[i + 2] = 255; I.data[i + 3] = Math.min(255, 255 * out * (Math.exp(-d * d * 60) + 0.42 * Math.exp(-d * 5.5) + 0.34 * ray * Math.exp(-d * 3.2)));
    }
    g.putImageData(I, 0, 0); return (glowT = new THREE.CanvasTexture(c));
  }
  function glow(name, c, at, s) {
    return () => {
      if (glows[name]) return glows[name];
      const g = glows[name] = new THREE.Group(), m = (k, sc) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(c[0] * k, c[1] * k, c[2] * k), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); q.scale.setScalar(sc); q.userData.s = sc; g.add(q); };
      m(0.2, s * 3); m(0.8, s * 1.3); for (const q of g.children) q.position.set(at[0], at[1], at[2]); g.visible = false; return g;
    };
  }
  const lit = (a, b) => (c, t) => { if (!c.prop) return; const k = sm(a - 0.07, a + 0.03, t) * (1 - sm(b - 0.15, b, t)); c.prop.visible = k > 0.01; for (const q of c.prop.children) q.scale.setScalar(q.userData.s * (0.35 + 0.65 * k) * k * (1 + 0.07 * Math.sin(t * 31))); };
  // 治癒: the hand brought up open and held out, the palm to the sky, the light lying in it; lifted a little as the light goes out, then let down
  CA.move('pr_heal', () => ({ dur: 0.92, hit: 0.12, release: true, prop: glow('heal', WARM, [0.0, -0.05, -0.07], 0.075), main: [
    ...OFF(0.04, [0.12, -0.36, -0.42]),
    { t: 0.12, p: [0.115, -0.2, -0.47], q: [0.42, -0.05, 2.75], f: GIVE, e: 'o', on: true },
    { t: 0.28, p: [0.105, -0.165, -0.535], q: [0.34, -0.05, 2.85], e: 's' },
    { t: 0.55, p: [0.115, -0.155, -0.53], q: [0.4, 0.02, 2.8], e: 's', s: 0.0005 },
    { t: 0.68, p: [0.14, -0.24, -0.47], q: [0.3, 0.05, 2.5], f: 'relax', e: 's' },
    GE(0.92)],
    body: [{ t: 0 }, { t: 0.13, d: 0.008, p: -0.008 }, { t: 0.32, f: 0.03, d: 0.004 }, { t: 0.55, f: 0.022, p: 0.006 }, { t: 0.92 }], snd: [[0, 'cl', 0.8], [0.1, 'sw', 0.07, 0.2], [0.68, 'cl', 0.5]] }));
  // 祝福: two fingers raised, drawn straight down and then across from the one side to the other, held out a moment over what is blessed
  CA.move('pr_bless', () => { const q = [0.62, 0.12, -1.1]; return { dur: 1.02, hit: 0.12, release: true, prop: glow('bless', GOLD, [-0.012, -0.006, -0.185], 0.034), main: [
    ...OFF(0.035),
    { t: 0.12, p: [0.1, -0.075, -0.5], q, f: 'seal', e: 'o', on: true },
    { t: 0.17, p: [0.1, -0.07, -0.5], e: 'l' },
    { t: 0.32, p: [0.1, -0.215, -0.52], q: [0.5, 0.12, -1.1], e: 'q' },
    { t: 0.42, p: [0.185, -0.135, -0.5], q: [0.55, -0.1, -1.05], e: 'q' },
    { t: 0.57, p: [0.02, -0.135, -0.51], q: [0.55, 0.32, -1.15], e: 'q' },
    { t: 0.68, p: [0.095, -0.14, -0.56], q: [0.42, 0.14, -1.05], e: 'o' },
    { t: 0.78, p: [0.096, -0.142, -0.555], e: 's' },
    GE(1.02)],
    body: [{ t: 0 }, { t: 0.13, p: 0.006 }, { t: 0.32, p: -0.012, d: 0.006 }, { t: 0.57, p: -0.004 }, { t: 0.7, f: 0.022 }, { t: 1.02 }], snd: [[0, 'cl', 0.7], [0.2, 'sw', 0.07, 0.1], [0.44, 'sw', 0.07, 0.12], [0.8, 'cl', 0.5]] }; });
  // サンバースト: a light kindled in the palm, held low and drawn back with the whole of the shoulder behind it, then driven out before the breast, the
  // hand open to what is ahead; it stays out against the heat a while, sinking, before it is let down
  CA.move('pr_sun', () => ({ dur: 1.18, hit: 0.34, release: true, prop: glow('sun', [1, 0.66, 0.26], [0.0, -0.07, -0.06], 0.13), main: [
    ...OFF(0.04, [0.14, -0.38, -0.38]),
    { t: 0.13, p: [0.15, -0.255, -0.4], q: [0.42, -0.05, 2.7], f: GIVE, e: 'o' },
    { t: 0.24, p: [0.185, -0.285, -0.27], q: [0.75, 0.05, 1.35], f: GIVE, e: 's', el: [0.3, -0.5, 0.02] },
    { t: 0.34, p: [0.1, -0.165, -0.585], q: [0.85, -0.1, -0.12], f: 'splay', e: 'i', on: true },
    { t: 0.42, p: [0.103, -0.16, -0.562], q: [0.8, -0.08, -0.15], e: 'b', s: 0.003 },
    { t: 0.76, p: [0.108, -0.175, -0.555], q: [0.78, -0.06, -0.18], e: 's', s: 0.0016 },
    { t: 0.92, p: [0.15, -0.28, -0.45], q: [0.6, 0, -0.6], f: 'relax', e: 's' },
    GE(1.18)],
    body: [{ t: 0 }, { t: 0.14, d: 0.01, p: -0.008 }, { t: 0.25, d: 0.022, f: -0.025, y: 0.014, p: 0.006 }, { t: 0.37, f: 0.062, y: -0.01, p: -0.012, d: 0.01 }, { t: 0.76, f: 0.034, y: -0.004 }, { t: 1.18 }],
    jolt: [[0.34, 0.1]], snd: [[0, 'cl', 1], [0.1, 'sw', 0.08, 0.16], [0.26, 'sw', 0.34, 0.18], [0.86, 'cl', 0.7]] }));
  // ホーリークロス: the open hand thrown up to the sky, something heavy taken hold of there, and the whole arm hauled down with it as it strikes the floor
  CA.move('pr_cross', () => ({ dur: 1.16, hit: 0.12, release: true, prop: glow('cross', [1, 0.84, 0.5], [0.0, -0.06, -0.05], 0.085), main: [
    ...OFF(0.03, [0.13, -0.36, -0.42]),
    { t: 0.12, p: [0.205, -0.085, -0.56], q: [0.95, -0.25, 2.8], f: GIVE, e: 'o', on: true, el: [0.42, -0.56, -0.12] },
    { t: 0.24, p: [0.208, -0.06, -0.56], q: [0.98, -0.26, 2.82], f: 'splay', e: 's', s: 0.001, el: [0.42, -0.55, -0.12] },
    { t: 0.33, p: [0.2, -0.05, -0.55], q: [1.0, -0.2, 2.6], f: 'grip', e: 's', el: [0.42, -0.55, -0.12] },
    { t: 0.5, p: [0.105, -0.285, -0.53], q: [0.3, 0.05, -1.25], f: 'grip', e: 'i', el: [0.34, -0.5, -0.02] },
    { t: 0.56, p: [0.107, -0.27, -0.52], e: 'b', s: 0.003 },
    { t: 0.8, p: [0.11, -0.275, -0.515], q: [0.34, 0.05, -1.25], e: 's', s: 0.0012 },
    { t: 0.94, p: [0.14, -0.33, -0.45], q: [0.4, 0.05, -1.3], f: 'relax', e: 's' },
    GE(1.16)],
    body: [{ t: 0 }, { t: 0.13, p: 0.03, d: -0.008 }, { t: 0.33, p: 0.042, d: -0.014 }, { t: 0.5, p: -0.04, d: 0.03, f: 0.03 }, { t: 0.8, p: -0.016, d: 0.014, f: 0.014 }, { t: 1.16 }],
    jolt: [[0.5, 0.14]], snd: [[0, 'cl', 1], [0.05, 'sw', 0.1, 0.1], [0.34, 'sw', 0.36, 0.2], [0.52, 'cl', 0.9], [0.94, 'cl', 0.6]] }));
  // アーマーブレイク: the finger thrust out at the one named, held on him, then the whole arm flung out to the side, the hand open: put out
  CA.move('pr_ban', () => ({ dur: 0.92, hit: 0.12, release: true, prop: glow('ban', [1, 0.09, 0.2], [-0.018, -0.006, -0.175], 0.03), main: [
    ...OFF(0.035),
    { t: 0.07, p: [0.17, -0.2, -0.36], q: [0.3, 0.15, -1.1], f: 'point', e: 'o' },
    { t: 0.12, p: [0.1, -0.115, -0.55], q: [0.14, 0.18, -0.95], e: 'i', on: true },
    { t: 0.17, p: [0.102, -0.118, -0.538], e: 'b', s: 0.0018 },
    { t: 0.34, p: [0.1, -0.116, -0.542], e: 'l', s: 0.0014 },
    { t: 0.41, p: [0.03, -0.13, -0.47], q: [0.2, 0.75, -0.5], f: 'blade', e: 'q' },
    { t: 0.52, p: [0.33, -0.15, -0.44], q: [0.12, -0.75, -0.25], f: 'splay', e: 'i' },
    { t: 0.62, p: [0.38, -0.2, -0.34], q: [0.05, -0.85, -0.3], f: 'relax', e: 'o' },
    { t: 0.74, p: [0.32, -0.36, -0.28], q: [0.35, 0, -1.2], e: 's' },
    GE(0.92)],
    body: [{ t: 0 }, { t: 0.07, f: -0.01 }, { t: 0.14, f: 0.045, y: 0.01, p: -0.006 }, { t: 0.36, f: 0.035, y: 0.008 }, { t: 0.42, y: 0.016 }, { t: 0.54, y: -0.022, r: -0.008, f: 0.015 }, { t: 0.92 }],
    jolt: [[0.12, 0.05], [0.5, 0.04]], snd: [[0, 'cl', 0.9], [0.06, 'sw', 0.2, 0.1], [0.42, 'sw', 0.34, 0.18], [0.7, 'cl', 0.6]] }));
  // 奇跡: both arms opened out and lifted to the light, the head raised to it; it is taken, brought in and down, and the hands folded over it
  CA.move('pr_miracle', () => {
    const k = (d) => [
      { t: 0, p: [0.15, -0.42, -0.32], q: [0.3, 0, 2.9], f: 'relax' },
      { t: 0.13 + d, p: [0.17, -0.24, -0.46], q: [0.4, -0.2, 2.85], f: GIVE, e: 'o', el: [0.36, -0.42, -0.04] },
      { t: MIR_T + d, p: [0.27, -0.01, -0.44], q: [0.85, -0.45, 2.75], e: 's', on: true, el: [0.42, -0.3, 0.03] },
      { t: 0.44 + d, p: [0.278, 0.012, -0.44], e: 'b', s: 0.001, el: [0.42, -0.3, 0.03] },
      { t: 0.92, p: [0.282, 0.016, -0.445], e: 's', s: 0.0016, el: [0.42, -0.3, 0.03] },
      { t: 1.14, p: [0.15, -0.1, -0.5], q: [0.95, 0.05, -1.45], f: 'pray', e: 's' },
      { t: 1.3 + d * 0.4, p: [0.05, -0.145, -0.47], q: [0.72, 0, -1.57], f: FOLD, e: 's', on: true },
      { t: 1.62, p: [0.05, -0.16, -0.46], e: 's', s: 0.0004 },
      { t: 2.0, p: 'rest', q: RQ, f: 'rest', e: 's' }];
    return { dur: 2.0, hit: MIR_T, both: true, main: k(0), off: k(0.018),
      body: [{ t: 0 }, { t: 0.14, d: 0.025, p: -0.02 }, { t: 0.38, p: 0.085, d: -0.02 }, { t: 0.92, p: 0.095, d: -0.024 }, { t: 1.32, p: -0.03, d: 0.02 }, { t: 1.62, p: -0.034, d: 0.022 }, { t: 2.0 }],
      jolt: [[MIR_T, 0.1]], snd: [[0, 'cl', 1.1], [0.08, 'sw', 0.14, 0.25], [0.98, 'cl', 0.8], [1.3, 'cp', 0.5]] };
  });

  // ---------------- the prayer: the weapon let down, the hands folded before the breast, a string of beads over them
  // the beads (olive wood, dark cord, a small silver cross), hung from the left hand: its loop over the back of the fingers and down
  let beadG = null;
  function woodTex() {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#6b4527'; g.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${i % 2 ? '38,20,9' : '150,104,62'},${rnd(0.2, 0.5)})`; g.lineWidth = rnd(0.5, 1.6); g.beginPath(); const y = rnd(0, 32); g.moveTo(0, y); g.bezierCurveTo(10, y + rnd(-3, 3), 20, y + rnd(-3, 3), 32, y); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  let beadM = null;
  const beadMats = () => beadM || (beadM = { wood: new THREE.MeshStandardMaterial({ map: woodTex(), roughness: 0.42, metalness: 0 }), cord: new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 0.95 }), silver: new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.34, metalness: 0.9, emissive: 0x15161a }) });
  // pts: the string's way (its last part hangs), k: the size of a bead (m)
  function string(pts, k, tail) {
    const g = new THREE.Group(), M = beadMats(), C = new THREE.CatmullRomCurve3(pts, true), n = Math.round(C.getLength() / (k * 2.35)), b = new THREE.InstancedMesh(new THREE.SphereGeometry(k, 10, 8), M.wood, n + 4);
    let j = 0; for (let i = 0; i < n; i++) { const p = C.getPointAt(i / n); _m.compose(p, _q.setFromEuler(_e.set(i * 1.3, i * 2.1, i * 0.7)), _s.setScalar(i % 9 === 4 ? 1.35 : 1)); b.setMatrixAt(j++, _m); }
    const bot = pts[tail]; for (let i = 0; i < 4; i++) { _m.compose(_a.set(bot.x, bot.y - k * (2.6 + i * 2.6), bot.z), _q.identity(), _s.setScalar(i === 0 ? 1.35 : 1)); b.setMatrixAt(j++, _m); }
    b.frustumCulled = false; g.add(b); g.add(new THREE.Mesh(new THREE.TubeGeometry(C, 48, k * 0.28, 5, true), M.cord));
    const cr = new THREE.Group(), box = (w, h, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, k * 0.9), M.silver); m.position.y = y; cr.add(m); };
    box(k * 1.5, k * 8, 0); box(k * 5, k * 1.5, k * 1.6); for (const [x, y] of [[0, 4.1], [0, -4.1], [-2.7, 1.6], [2.7, 1.6]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(k * 1.0, 8, 6), M.silver); m.position.set(x * k, y * k, 0); m.scale.z = 0.6; cr.add(m); }
    cr.position.set(bot.x, bot.y - k * 15.5, bot.z); g.add(cr); g.traverse((o) => { o.frustumCulled = false; });
    g.userData.cross = cr; return g;
  }
  // (hung in the view's upright, whatever way the hand is turned: its own turn undone each frame, a slow swing left in it)
  function beads() {
    if (beadG) return beadG;
    beadG = new THREE.Group(); const s = string([V(-0.032, 0.012, 0), V(0, 0.03, -0.008), V(0.032, 0.012, 0), V(0.024, -0.012, 0.016), V(0.01, -0.03, 0.024), V(0, -0.037, 0.026), V(-0.01, -0.03, 0.024), V(-0.024, -0.012, 0.016)], 0.0044, 5);
    beadG.add(s); beadG.visible = false; return beadG;
  }
  const _hq = new THREE.Quaternion(), _ww = V();
  const hang = (t, rig) => { const o = beadG, L = rig.L, R = rig.R; if (!o || !o.parent) return;
    // (the middle between the two hands' fingers, in the left hand's own space)
    L.hand.updateWorldMatrix(true, false); R.hand.updateWorldMatrix(true, false);
    _a.set(0, -0.012, -0.045).applyMatrix4(L.hand.matrixWorld); _b.set(0, -0.012, -0.045).applyMatrix4(R.hand.matrixWorld); _ww.copy(_a).lerp(_b, 0.5);
    o.visible = _a.distanceTo(_b) < 0.17; 
    // (worked out as matrices: the left hand is a mirrored one, and a turn alone cannot be undone from it)
    const pm = o.parent.matrixWorld, k = _x.setFromMatrixColumn(pm, 1).length() || 1, y = me().yaw;
    _hq.setFromEuler(_e.set(0, y, 0)); _hq.multiply(_q.setFromEuler(_e.set(0.1 + 0.05 * Math.sin(t * 1.3), 0.04 * Math.sin(t * 0.9), 0.05 * Math.sin(t * 1.75 + 1))));
    _ww.y += 0.028; _ww.x += Math.sin(y) * 0.03; _ww.z += Math.cos(y) * 0.03;
    o.matrixAutoUpdate = false; o.matrix.copy(pm).invert().multiply(_m.compose(_ww, _hq, _s.setScalar(k * 0.7))); o.matrixWorldNeedsUpdate = true; };
  const PRQ = [0.62, 0, -1.57], DUR = 90;
  const held = (d) => { const o = []; for (let t = 1.2; t < DUR; t += 3.6) o.push({ t: t + d, p: [0.05, -0.134, -0.46], e: 's' }, { t: t + 1.8 + d, p: [0.05, -0.142, -0.457], e: 's' }); o.push({ t: DUR, p: [0.05, -0.137, -0.46], e: 's' }); return o; };
  const prayBody = (t0) => { const o = t0 ? [{ t: 0 }, { t: t0, d: 0.05, p: -0.05 }] : [{ t: 0, d: 0.05, p: -0.05 }]; for (let t = 1.2; t < DUR; t += 3.6) o.push({ t, d: 0.052, p: -0.052 }, { t: t + 1.8, d: 0.047, p: -0.048 }); return o; };
  CA.move('pr_pray', () => {
    const k = (d) => [
      { t: 0, p: [0.17, -0.46, -0.3], q: [0.7, 0.1, -1.1], f: 'relax' },
      { t: 0.28 + d, p: [0.1, -0.19, -0.45], q: [0.75, 0, -1.45], f: 'pray', e: 'o' },
      { t: 0.5 + d, p: [0.05, -0.135, -0.46], q: PRQ, f: FOLD, e: 's' }].concat(held(d));
    return { dur: DUR, hit: 0.5, both: true, main: k(0), off: k(0.012), prop: beads, body: prayBody(0.5), snd: [[0, 'cl', 1], [0.12, 'sw', 0.06, 0.2], [0.46, 'cl', 0.7]] };
  });
  CA.move('pr_pray_on', () => { const k = (d) => [{ t: 0, p: [0.05, -0.135, -0.46], q: PRQ, f: FOLD }].concat(held(d)); return { dur: DUR, hit: 0.1, both: true, main: k(0), off: k(0.012), prop: beads, body: prayBody(0), snd: [] }; });
  // (tick: read from the table, castanim.js build)
  const own = (c, t, rig) => hang(t, rig);
  CA.table({
    pr_heal: { m: 'pr_heal', release: true, tick: lit(0.12, 0.62) },
    pr_bless: { m: 'pr_bless', release: true, tick: lit(0.12, 0.84) },
    pr_cross: { m: 'pr_cross', release: true, tick: lit(0.1, 0.5) },
    sk_sunburst: { m: 'pr_sun', release: false, tick: lit(0.1, 0.42) },
    pr_ban: { m: 'pr_ban', release: true, tick: lit(0.1, 0.5) },
    ult_miracle: { m: 'pr_miracle' },
    pr_pray: { m: 'pr_pray', tick: own }, pr_pray_on: { m: 'pr_pray_on', tick: own },
  });
  PF.motion = function (id, fn) {
    const n = id === 'miracle' ? 'ult_miracle' : 'pr_' + id;
    if (n !== 'ult_miracle' && fn && CA.hold(n, fn)) return true;
    const ok = CA.play(n); if (fn) fn(); return ok;
  };
  // (abilities.js plays the motion of the skill's own id as the cast goes through: 神聖魔法's is the rite's, under way already)
  { const cs = CA.cast; CA.cast = function (id) { if (id === 'sk_sacrament') return; return cs.apply(CA, arguments); }; }
  // the arms' prayer goes by P.praying: taken up as it comes on, let down over 0.25 s as it goes off (castanim.js cut 'pray'), the weapon
  // coming up under the hands. A shot or a blow takes it down at once by the ways every motion has
  let was = false, at = 0;
  const inPray = () => { const c = CA.current(); return !!c && (c.id === 'pr_pray' || c.id === 'pr_pray_on') && c.lower; };
  { const up = CA.update; CA.update = function (dt) {
    const P = me(), on = !!(P && P.praying && !P.dead);
    if (on !== was) { was = on; at = 0; if (!on && inPray()) CA.cut('pray'); }
    if (on) { at += dt; const c = CA.current(); if (!c ? at < 0.05 || at > 0.35 : inPray() && c.t > DUR - 1) CA.play(at > 0.5 && c ? 'pr_pray_on' : 'pr_pray'); }
    return up.apply(CA, arguments);
  }; }

  { const u = G.SKILL_BY_ID && G.SKILL_BY_ID.ult_miracle; if (u && G.Icons && G.Icons.ch) u.icon = G.Icons.ch('item:ult_miracle', u.icon); }

  // ================================================================ the same seen from outside: your own figure in third person, a team-mate's
  // Each act: [t, the free arm: raised, across (+) or out (-), elbow; the weapon arm: the same (null: left to what holds it); chest, head]
  const ACT = {
    heal: [[0, -0.6, 0.1, -1.2, null, 0, 0, 0.05, 0], [0.12, -1.25, 0.12, -0.75, null, 0, 0, 0.08, 0.05], [0.3, -1.5, 0.05, -0.16, null, 0, 0, 0.12, 0.02], [0.6, -1.55, 0.05, -0.2, null, 0, 0, 0.1, 0], [0.92, -1.2, 0.3, -0.7, null, 0, 0, 0, 0]],
    bless: [[0, -0.8, 0.2, -1.3, null, 0, 0, 0, 0], [0.12, -2.05, 0.35, -1.15, null, 0, 0, 0, 0], [0.32, -1.25, 0.3, -1.1, null, 0, 0, 0.08, 0.12], [0.42, -1.6, -0.12, -0.95, null, 0, 0, 0.05, 0.05], [0.57, -1.6, 0.62, -0.95, null, 0, 0, 0.05, 0.05], [0.7, -1.6, 0.12, -0.25, null, 0, 0, 0.1, 0], [1.02, -1.2, 0.3, -0.7, null, 0, 0, 0, 0]],
sun: [[0, -0.6, 0.1, -1.2, null, 0, 0, 0.05, 0.05], [0.13, -1.0, 0.2, -1.3, null, 0, 0, 0.08, 0.15], [0.24, -0.35, 0.05, -1.75, null, 0, 0, -0.06, 0.05], [0.36, -1.62, 0.1, -0.06, null, 0, 0, 0.2, -0.05], [0.76, -1.56, 0.1, -0.14, null, 0, 0, 0.14, 0], [1.18, -1.2, 0.3, -0.7, null, 0, 0, 0, 0]],
    ban: [[0, -0.7, 0, -1.4, null, 0, 0, 0, 0], [0.12, -1.62, 0.08, -0.05, null, 0, 0, 0.12, 0.05], [0.34, -1.6, 0.08, -0.06, null, 0, 0, 0.12, 0.05], [0.41, -1.45, 0.6, -0.7, null, 0, 0, 0.1, 0], [0.54, -1.35, -1.15, -0.1, null, 0, 0, 0.02, 0], [0.66, -0.9, -1.0, -0.2, null, 0, 0, 0, 0], [0.92, -1.2, 0.3, -0.7, null, 0, 0, 0, 0]],
    cross: [[0, -0.7, 0.05, -1.3, null, 0, 0, 0, -0.1], [0.12, -2.75, -0.2, -0.35, null, 0, 0, -0.1, -0.35], [0.33, -2.85, -0.2, -0.3, null, 0, 0, -0.14, -0.4], [0.5, -0.75, 0.12, -0.75, null, 0, 0, 0.3, 0.1], [0.8, -0.8, 0.12, -0.8, null, 0, 0, 0.2, 0.05], [1.16, -1.2, 0.3, -0.7, null, 0, 0, 0, 0]],
    miracle: [[0, -0.7, 0.1, -1.4, -0.7, 0.1, -1.4, 0.15, 0.2], [0.14, -1.1, 0.05, -1.2, -1.1, 0.05, -1.2, 0.12, 0.15], [MIR_T, -2.55, -0.5, -0.3, -2.55, -0.5, -0.3, -0.2, -0.45], [0.92, -2.65, -0.55, -0.25, -2.65, -0.55, -0.25, -0.22, -0.5], [1.3, -0.95, 0.5, -1.65, -0.95, 0.5, -1.65, 0.12, 0.4], [1.62, -0.95, 0.5, -1.68, -0.95, 0.5, -1.68, 0.14, 0.42], [2.0, -1.2, 0.2, -0.7, -1.2, 0.1, -0.7, 0, 0]],
  };
  PF.act = function (who, id) {
    if (!who || !ACT[id]) return; const o = who._prA;
    if (o && o.id === id && o.t < 0.6) return;   // (asked as the hand sets off and again as it lets go: once)
    who._prA = { id, t: 0 };
  };
  PF.acting = (w) => !!(w && (w._prA || w.praying || w._prK > 0.02));
  PF.kneeling = (w) => !!(w && !w.dead && (w.praying || w._prK > 0.3));
  const rot = (o, x, y, z, k) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k; };
  // the beads in a figure's hands (made when he first kneels)
  function beadsOn(J, on) {
    if (!J._beads) { if (!on) return; const g = J._beads = string([V(-0.045, 0.02, 0), V(0, 0.045, -0.01), V(0.045, 0.02, 0), V(0.04, -0.06, 0.02), V(0.016, -0.15, 0.03), V(0, -0.18, 0.03), V(-0.016, -0.15, 0.03), V(-0.04, -0.06, 0.02)], 0.0085, 5); g.position.set(0, 0.24, 0.46); g.rotation.x = -0.35; J.chest.add(g); }
    J._beads.visible = on;
  }
  // PF.pose: true while the whole body is the prayer's (the caller lays nothing else on it); the rites only lay their arms over what is there
  PF.pose = function (J, w, dt) {
    if (!w || !J || !J.chest) return false; const d = Math.max(0, dt), dead = !!w.dead, on = !!w.praying && !dead;
    w._prK = dead ? 0 : c01((w._prK || 0) + (on ? d / 0.45 : -d / 0.25));
    beadsOn(J, w._prK > 0.75 && on);
    if (on) {
      w._prA = null; kneel(J, d, /^(mage|priest)$/.test(w.cls || '')); return true;
    }
    const a = w._prA; if (!a || dead) { w._prA = null; return false; }
    a.t += d; const K = ACT[a.id], end = K[K.length - 1][0]; if (a.t >= end) { w._prA = null; return false; }
    let i = 0; while (i < K.length - 2 && a.t > K[i + 1][0]) i++;
    const A = K[i], B = K[i + 1], u = sm(A[0], B[0], a.t), m = (j) => A[j] + (B[j] - A[j]) * u, k = Math.min(1, d * 30) * (1 - sm(end - 0.25, end, a.t)), L = J.arms[0], R = J.arms[1];
    rot(L.sh, m(1), 0, m(2), k); rot(L.el, m(3), 0, 0, k);
    if (A[4] !== null) { rot(R.sh, m(4), 0, -m(5), k); rot(R.el, m(6), 0, 0, k); }
    rot(J.chest, m(7), 0, 0, k); rot(J.head, m(8), 0, 0, k);
    return false;
  };
  // down on the right knee, the left foot set ahead, the back bent a little, the head bowed over the folded hands; breathing
  const _sq = new THREE.Quaternion();
  // (robe: its skirt hangs straight and hides the thigh, so the foot ahead is drawn in under its hem)
  function kneel(J, dt, robe) {
    const k = Math.min(1, dt * 9), t = performance.now() / 1000, br = Math.sin(t * 1.75), AV = G.avatar, lean = 0.12;
    J.body.position.y += (0.55 + 0.006 * br - J.body.position.y) * k;
    rot(J.body, lean, 0, 0, k); rot(J.chest, 0.24 + 0.012 * br, 0, 0, k); rot(J.head, 0.52 + 0.015 * br, 0, 0, k);
    rot(J.legs[1].hip, -lean + 0.06, 0, 0.04, k); rot(J.legs[1].kn, 1.62, 0, 0, k);
    rot(J.legs[0].hip, (robe ? -1.4 : -1.5) - lean, 0, -0.1, k); rot(J.legs[0].kn, robe ? 1.85 : 1.5, 0, 0, k);
    const S = AV.skel(J); J.arms.forEach((a, i) => {
      const s = i ? 1 : -1, q = AV.reach2(S.sh[i], [s * 0.03, 0.27 + 0.006 * br, 0.4], S.L1, S.L2, [s * 0.75, -1, -0.1], -1);
      a.sh.quaternion.slerp(_sq.set(q.q[0], q.q[1], q.q[2], q.q[3]), k); rot(a.el, q.x, 0, 0, k);
    });
  }
})();
