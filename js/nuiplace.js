'use strict';
// The place a run ended in, as one still picture behind the screen of its end (js/nuiend.js; a phone keeps its own screens). It is taken
// once that screen's dark is closed, by the game's own camera set level where you stood - never as it lay after a fall, nor where a
// friend was being watched from: a spot and a way to look are chosen for it (choose), so that no wall, no bare floor, no water and no foe
// in front of your nose fills it. Its colours are then set for what the end was, and made dark enough for the words over it whatever the
// field (bake). While it stands the game behind is not drawn at all (PL.held: game.js render).
// The words never wait for it: they stand on a plain dark ground from the start, and the picture comes in under them when it is done. It is
// made a piece at a time, a drawing to a frame, and nothing is read back from the graphics card before it is ready (ask) - a card busy with
// something else then makes the picture late, not the page still. One that does not come at all: the dark ground stays.
// All of the colouring is one small program on the card (GRADE), never a 2D canvas: there each way of mixing is a program of the browser's
// own, made the first time it is used, with the whole page standing still for seconds meanwhile. Its own two are made ahead, in the background.
//   PL.mount(box, mood)   mood: 'death' | 'clear' | 'retreat'
(function () {
  const N = G.NUI; if (!N || !N.on) return;
  const PL = (G.NuPlace = {}), U = G.U, V = (x, y, z) => new THREE.Vector3(x, y, z), CLOSE = 300; // (ms: the screen's dark is closed by then, css ne-veil)
  // eye: how high over the ground (low, where you lie); top: how bright the part over the words may be; see: how bright most of it has to be; the rest: its colours
  const MOOD = {
    death: { eye: 1.05, pitch: 0.03, top: 0.54, see: 0.32, gray: 0.88, tone: ['#6a4a40', 0.16], edge: '34,8,6', glow: null },
    clear: { eye: 1.65, pitch: -0.04, top: 0.5, see: 0.26, gray: 0, tone: ['#d89a4c', 0.26], edge: '26,12,4', glow: '255,200,124' },
    retreat: { eye: 1.6, pitch: -0.04, top: 0.54, see: 0.32, gray: 0.5, tone: ['#6c7480', 0.2], edge: '8,9,12', glow: null },
  };
  const S = (PL._s = { cv: null, run: null, mood: '', on: false, ms: 0, at: 0, box: null, busy: false, n: 0, laps: null });   // (n: which mounting is the one that counts)

  // ---------------- where from, and which way ----------------
  const FAR = 60, STEP = Math.PI / 18, SOLID = { filter: (c) => !c.navIgnore || c.vis };
  const inside = (d, x, z) => x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1;
  // the ground under a spot, or null: none, or too far down (a pit)
  function under(w, p, up) { const f = w.floorBelow(p.x, p.y + (up || 0.7), p.z); return f > -50 && f > (w.killY === undefined ? -50 : w.killY) && p.y - f < 9 ? f : null; }
  function stood(w, P) {
    const p = P.pos.clone(); let f = under(w, p);
    if (f === null && P.lastSafe) { p.copy(P.lastSafe); f = under(w, p); }   // (into the void: the last ground under your feet)
    if (f === null && w.nearestGround) { const g = w.nearestGround(P.pos.x, Math.max(P.pos.y, 0), P.pos.z, 40); if (g) { p.copy(g); f = g.y; } }
    if (f !== null) p.y = f; return p;
  }
  // the eye over a spot: over the water too, and clear of what stands there; null where there is no room for it
  function eyeAt(w, x, y, z, h) {
    let e = y + h; for (const d of w.deepWater || []) if (inside(d, x, z)) e = Math.max(e, d.y + 0.8);
    return w.query(x - 0.3, e - 0.3, z - 0.3, x + 0.3, e + 0.3, z + 0.3).some((c) => !c.ghost && !c.enemyOnly) ? null : V(x, e, z);
  }
  // the others who fight with you - a friend, a hireling - by the name drawn over them: [the name, the body it hangs on (a hireling's hangs on none)]
  const named = (o) => o.isSprite && o.material.depthTest === false && o.renderOrder >= 6;
  function others() {
    const l = []; for (const o of G.scene.children) { if (o === G.world.group || (G.avatar && o === G.avatar.root)) continue; if (named(o)) { if (o.visible) l.push([o, null]); } else for (const q of o.children) if (named(q)) l.push([q, o]); }
    return l;
  }
  // the next frame (or, where none is drawn, a moment later)
  const beat = () => new Promise((ok) => { let on = true; const f = () => { if (on) { on = false; ok(); } }; requestAnimationFrame(f); setTimeout(f, 120); });
  async function choose(mood) {
    const w = G.world, P = G.player, M = MOOD[mood], b = stood(w, P), at = [], out = [];
    for (let up = 0; up < 9 && !at.length; up++) { const e = eyeAt(w, b.x, b.y + up, b.z, M.eye); if (e) at.push([e, 0]); }
    const e0 = at.length ? at[0][0] : V(b.x, b.y + M.eye, b.z); if (!at.length) at.push([e0, 0]);
    for (const r of [1.6, 3.4]) for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, d = V(Math.sin(a), 0, Math.cos(a)); if (w.raycast(e0, d, r + 0.4, SOLID)) continue;
      const p = V(b.x + d.x * r, b.y + 0.6, b.z + d.z * r), f = under(w, p); if (f === null || Math.abs(f - b.y) > 1.7) continue;
      const e = eyeAt(w, p.x, f, p.z, M.eye); if (e) at.push([e, r]);
    }
    // whoever is worth having in it: the foes about (not on you), the guardian or where it fell
    const who = [], add = (p, k, near) => { if (p) who.push({ p: p.clone(), k, near }); };
    for (const e of G.enemies.list) if (e.alive && !e.removed && !e.boss && e.pos && e.isEnemy !== false) add(e.pos.clone().setY(e.pos.y + (e.height || 1.6) * 0.6), 0.6, 1.2 + (e.height || 1.6) * 1.35);   // (near: from closer than that it fills the picture)
    const met = new Set(); for (const [q, b] of others()) if (!b || (b.visible && !met.has(b) && met.add(b))) add(b ? V(b.position.x, b.position.y + 1, b.position.z) : V(q.position.x, q.position.y - 1.7, q.position.z), 0.5, 3.6);
    if (G.bosses && G.bosses.all) for (const g of G.bosses.all()) if (g.pos && !g.dead) add(V(g.pos.x, g.pos.y + 2, g.pos.z), 0.8, 6.5);
    if (mood === 'clear' && G.game._bossAt) add(V(G.game._bossAt.x, G.game._bossAt.y + 1.5, G.game._bossAt.z), 0.4, 3);
    const d = V(0, 0, 0), lens = (e, yaw, pitch) => { const c = Math.cos(pitch); d.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); const h = w.raycast(e, d, FAR, SOLID); return h ? h.t : FAR; };
    // what a way to look at it is worth: how much of what stands at the height of the great word is far enough to tell what it is, how unlike
    // each other the distances are; close walls against it (at the right, where nothing hides them, all the more)
    const UP = [[0.02, 1], [0.17, 1], [0.34, 0.7]];
    let t0 = performance.now();
    for (const [e, r] of at) {
      if (performance.now() - t0 > 8) { await beat(); t0 = performance.now(); }
      const low = [], ray = UP.map(() => []); for (let i = 0; i < 36; i++) { const y = i * STEP; low.push(lens(e, y, -0.17)); UP.forEach(([p], q) => ray[q].push(lens(e, y, p))); }
      const seen = who.map((o) => { const x = o.p.x - e.x, z = o.p.z - e.z, L = Math.hypot(x, z); return { yaw: Math.atan2(-x, -z), L, k: o.k, near: o.near, ok: L < 40 && w.los(e, o.p) }; });
      for (let i = 0; i < 36; i++) {
        const yaw = i * STEP; let got = 0, sum = 0, sq = 0, near = FAR, best = 0;
        for (let j = -4; j <= 4; j++) {
          const n = (i + j + 36) % 36; near = Math.min(near, low[n], ray[0][n], ray[2][n] + 0.6);
          UP.forEach(([, k], q) => { const t = ray[q][n]; got += k * (t < 3.5 ? (j <= 0 ? -1.8 : -1.4) : t < 6.5 ? -0.7 : t < 11 ? 0.2 : t < FAR ? 1 : 0.45); });
          const t = Math.min(45, ray[0][n]); sum += t; sq += t * t;
        }
        let s = got / 24.3 + Math.min(0.4, Math.sqrt(Math.max(0, sq / 9 - sum * sum / 81)) / 30) - (near < 1.5 ? (1.5 - near) * 1.5 : 0) + 0.14 * Math.cos(yaw - P.yaw) - r * 0.02;
        for (const o of seen) {
          let a = yaw - o.yaw; a -= Math.round(a / Math.PI / 2) * Math.PI * 2;   // (to the right of the middle: over there no word stands)
          const in_ = Math.abs(a) < 0.76 + o.near / 4 / Math.max(2, o.L);   // (some of it is in the picture, its breadth counted)
          if (o.L < o.near && in_) s -= 1.2; else if (o.ok && o.L < o.near * 1.9 && (a > 0.62 || a < 0.3) && in_) s -= a > 0.62 ? 1.1 : 0.7;   // (large, and cut off by the picture's edge or behind the great word)
          else if (o.ok && a > 0 && a < 0.66) best = Math.max(best, o.k * (1 - Math.abs(a - 0.47) / 0.7) * (o.L < 16 ? 1 : 16 / o.L));
        }
        out.push({ e, yaw, s: s + best });
      }
    }
    out.sort((x, y) => y.s - x.s);
    const top = []; for (const c of out) { if (top.length === 9) break; if (!top.some((q) => q.e.distanceToSquared(c.e) < 1 && Math.abs(Math.sin((q.yaw - c.yaw) / 2)) < 0.42)) top.push(c); }
    return top;
  }

  // ---------------- read off the graphics card ----------------
  // What the frame buffer bound now holds, w x h from its lower left corner: asked for here and handed over once the card has it, so nothing
  // stands still for it. null: not in time (ms)
  function ask(gl, w, h, ms) {
    const b = gl.createBuffer(), end = performance.now() + ms; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    return new Promise((ok) => {
      const see = () => {
        const s = !f || gl.isContextLost() ? 0 : gl.clientWaitSync(f, 0, 0); let px = null;
        if (s === gl.TIMEOUT_EXPIRED && performance.now() < end) { setTimeout(see, 5); return; }
        if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) { px = new Uint8Array(w * h * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); }
        if (f) gl.deleteSync(f); gl.deleteBuffer(b); ok(px);
      };
      setTimeout(see, 5);
    });
  }
  // The two programs: made as soon as there is a card to make them (PL.ready), asked for only once they are done
  const VERT = `#version 300 es
out vec2 v; void main() { v = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;
  const CLOSER = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 v; out vec4 o; uniform sampler2D t; uniform mat4 inv, at; uniform vec2 k;
void main() { vec4 p = inv * vec4(v * 2.0 - 1.0, texture(t, v).r * 2.0 - 1.0, 1.0); p /= p.w; o = vec4(-p.z < k.x && (at * p).y > k.y ? 1.0 : 0.0); }`;
  // t: the frame with all its smaller sizes. gray, tint (its strength in a), bright: its colours. hi: where the dark for the words begins. d: how dark
  const GRADE = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 wh; uniform vec4 tint, glow; uniform vec3 edge; uniform float gray, bright, hi, d;
const vec3 INK = vec3(7.0, 5.0, 5.0) / 255.0;
float ramp(float y, float a, float b, float p, float q) { return mix(p, q, clamp((y - a) / (b - a), 0.0, 1.0)); }
void main() {
  float y = 1.0 - v.y, x = v.x; vec2 q = vec2(x, y) * wh, e = 9.0 / wh; vec3 c = textureLod(t, v, 0.0).rgb, s = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += textureLod(t, v + vec2(i, j) * e, 3.0).rgb * (i == 0 ? 2.0 : 1.0) * (j == 0 ? 2.0 : 1.0) / 16.0;
  c = mix(c, s, hi > 0.5 ? ramp(y, 0.2, 0.32, 0.0, 1.0) : ramp(y, 0.3, 0.42, 0.0, 1.0));
  c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), gray);
  vec3 w = mix(sqrt(c), ((16.0 * c - 12.0) * c + 4.0) * c, step(c, vec3(0.25)));
  c = mix(c, mix(c + (2.0 * tint.rgb - 1.0) * (w - c), c - (1.0 - 2.0 * tint.rgb) * c * (1.0 - c), step(tint.rgb, vec3(0.5))), tint.a);
  c = min(c * bright, 1.0);
  float a = ramp(y, 0.0, 0.14, 0.24, 0.08);
  if (hi > 0.5) { if (y > 0.14) a = ramp(y, 0.14, 0.2, 0.08, 0.12); if (y > 0.2) a = ramp(y, 0.2, 0.3, 0.12, d * 0.86); if (y > 0.3) a = ramp(y, 0.3, 0.38, d * 0.86, d); }
  else { if (y > 0.14) a = ramp(y, 0.14, 0.27, 0.08, 0.1 + d * 0.22); if (y > 0.27) a = ramp(y, 0.27, 0.38, 0.1 + d * 0.22, d); }
  if (y > 0.38) a = ramp(y, 0.38, 0.8, d, min(0.96, d + 0.04)); if (y > 0.8) a = ramp(y, 0.8, 1.0, min(0.96, d + 0.04), min(0.97, d + 0.12));
  c = mix(c, INK, a);
  float h = x / 0.72; c = mix(c, INK, h < 0.6 ? ramp(h, 0.0, 0.6, 0.36, 0.2) : ramp(h, 0.6, 1.0, 0.2, 0.0));
  // (a round of light between two circles, one within the other)
  vec2 p0 = vec2(0.56, 0.34) * wh, cd = vec2(0.5, 0.5) * wh - p0, pd = q - p0; float r0 = 0.35 * wh.y, rd = 0.62 * wh.x - r0, A = dot(cd, cd) - rd * rd, B = dot(pd, cd) + r0 * rd, C = dot(pd, pd) - r0 * r0;
  c = mix(c, edge, 0.42 * clamp((B - sqrt(max(0.0, B * B - A * C))) / A, 0.0, 1.0));
  c = mix(c, 1.0 - (1.0 - c) * (1.0 - glow.rgb), glow.a * (1.0 - clamp(length(q - vec2(0.82 * wh.x, 0.0)) / (0.55 * wh.x), 0.0, 1.0)));
  o = vec4(c + (fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
}`;
  const NEAR = 3, TW = 96, TH = 54, KIT = { gl: null };
  PL.ready = function () {
    const R = G.renderer, gl = R && R.getContext(); if (!gl || KIT.gl === gl || !R.capabilities.isWebGL2 || gl.isContextLost()) return;
    const make = (src) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, src]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); gl.deleteShader(h); } gl.linkProgram(p); return { p, u: null, bad: false }; };
    KIT.gl = gl; KIT.ext = gl.getExtension('KHR_parallel_shader_compile'); KIT.near = make(CLOSER); KIT.grade = make(GRADE); KIT.va = gl.createVertexArray(); KIT.tex = null; gl.flush();
  };
  // is it there to be used? (waits for the card's compiler, the page going on; false: it will not come)
  async function has(g, ms) {
    const gl = KIT.gl, end = performance.now() + ms; if (g.u) return true;
    while (KIT.ext && !gl.isContextLost() && !gl.getProgramParameter(g.p, KIT.ext.COMPLETION_STATUS_KHR)) { if (performance.now() > end) return false; await new Promise((ok) => setTimeout(ok, 15)); }
    if (gl.isContextLost() || !gl.getProgramParameter(g.p, gl.LINK_STATUS)) { if (!g.bad) console.warn('the place of the end', gl.getProgramInfoLog(g.p)); g.bad = true; return false; }
    g.u = {}; for (let i = gl.getProgramParameter(g.p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(g.p, i).name; g.u[n] = gl.getUniformLocation(g.p, n); } return true;
  }
  // one of them drawn over all of what is bound now
  function run(g, w, h, tex, set) {
    const gl = KIT.gl; for (const k of ['BLEND', 'DEPTH_TEST', 'STENCIL_TEST', 'SCISSOR_TEST', 'CULL_FACE']) gl.disable(gl[k]);
    gl.colorMask(true, true, true, true); gl.viewport(0, 0, w, h); gl.useProgram(g.p); gl.bindVertexArray(KIT.va); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(g.u.t, 0); set(gl, g.u); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
  // Both used once ahead of time too, on one point nobody sees: the card's own driver makes its part of a program only then
  async function warm() {
    PL.ready(); if (!KIT.gl || !await has(KIT.grade, 60000) || !await has(KIT.near, 60000) || S.busy || KIT.gl.isContextLost()) return;
    const R = G.renderer, gl = KIT.gl, was = R.getRenderTarget(), dot = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1); return t; };
    gl.activeTexture(gl.TEXTURE0); const a = dot(), b = dot(), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0);
    try { for (const g of [KIT.near, KIT.grade]) run(g, 1, 1, b, () => 0); } finally { back(); R.setRenderTarget(was); gl.deleteFramebuffer(f); gl.deleteTexture(a); gl.deleteTexture(b); }
  }
  { const t = setInterval(() => { if (!G.renderer) return; clearInterval(t); warm().catch(() => 0); }, 500); }   // (what fails here is made when first asked for)
  // (the renderer told that all was touched)
  function back() { const R = G.renderer; KIT.gl.bindFramebuffer(KIT.gl.FRAMEBUFFER, null); R.resetState(); R.setRenderTarget(null); R.setClearColor(R.getClearColor(new THREE.Color()), R.getClearAlpha()); }
  function letGo() { const gl = KIT.gl; if (gl && KIT.tex && !gl.isContextLost()) { gl.deleteTexture(KIT.tex); gl.deleteFramebuffer(KIT.fb); gl.deleteTexture(KIT.nt); gl.deleteFramebuffer(KIT.nf); } KIT.tex = null; }
  // what the canvas shows now, laid into a texture with all its smaller sizes; KIT.fb holds the one of about 160 across
  function keep() {
    const gl = KIT.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; let L = 0; while ((w >> L) > 160) L++;
    const tex = (n, f, a, b) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, n, f, a, b); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const onto = (t, l) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, l); return f; };
    gl.activeTexture(gl.TEXTURE0);
    if (!KIT.tex || KIT.w !== w || KIT.h !== h) {
      letGo(); KIT.w = w; KIT.h = h; KIT.sw = Math.max(1, w >> L); KIT.sh = Math.max(1, h >> L); KIT.nt = tex(1, gl.RGBA8, TW, TH); KIT.nf = onto(KIT.nt, 0);
      KIT.tex = tex(Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGB8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); KIT.fb = onto(KIT.tex, L);
    } else gl.bindTexture(gl.TEXTURE_2D, KIT.tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h); gl.generateMipmap(gl.TEXTURE_2D);
  }
  // Of the view just drawn, before anything else is: the small one { w, h, d: rgba from the top down } or null, and how much of it what stands
  // within three metres of the eyes takes up, the floor and the water not counted (0 to 1) - by the depth that frame left behind, since much of
  // what there is - a cloth, a cask, a friend - stops no ray. 0 where no depth is kept (the lowest quality)
  async function shown(c, ms) {
    const R = G.renderer, P = G.Post, cam = G.camera, gl = KIT.gl, q = P && P.active && P.rtScene && P.rtScene.depthTexture, dt = c.near === undefined && KIT.near.u && q && R.properties.get(q).__webglTexture; let a = null, b = null;
    try {
      keep(); gl.bindFramebuffer(gl.FRAMEBUFFER, KIT.fb); a = ask(gl, KIT.sw, KIT.sh, ms);
      if (dt) { gl.bindFramebuffer(gl.FRAMEBUFFER, KIT.nf); run(KIT.near, TW, TH, dt, (g, u) => { g.uniformMatrix4fv(u.inv, false, cam.projectionMatrixInverse.elements); g.uniformMatrix4fv(u.at, false, cam.matrixWorld.elements); g.uniform2f(u.k, NEAR, c.y + 0.35); }); b = ask(gl, TW, TH, ms); }
    } finally { back(); }
    const px = await a, nx = await b, w = KIT.sw, h = KIT.sh; if (c.near === undefined) { let n = 0; if (nx) for (let i = 0; i < nx.length; i += 4) if (nx[i] > 127) n++; c.near = n / (TW * TH); }
    if (!px) return null; const d = new Float32Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) d[(y * w + x) * 3 + k] = px[((h - 1 - y) * w + x) * 4 + k] / 255;
    return { w, h, d };
  }

  // ---------------- the picture ----------------
  const look = (c, M) => { const cam = G.camera; cam.position.copy(c.e); cam.rotation.set(M.pitch, c.yaw, 0, 'YXZ'); cam.fov = 56; cam.zoom = 1; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); };
  // how bright a part of it is: at its brightest (but for a tenth of it, or as much as is given), and how much it varies
  function light(p, y0, y1, but) {
    const l = [], a = Math.round(y0 * p.h) * p.w * 3, b = Math.max(Math.round(y1 * p.h), Math.round(y0 * p.h) + 1) * p.w * 3;
    for (let i = a; i < b; i += 3) l.push(p.d[i] * 0.2126 + p.d[i + 1] * 0.7152 + p.d[i + 2] * 0.0722);
    const m = l.reduce((a, b) => a + b, 0) / l.length, v = Math.sqrt(l.reduce((a, b) => a + (b - m) * (b - m), 0) / l.length); l.sort((a, b) => a - b);
    return { hi: l[Math.floor(l.length * (1 - (but || 0.1)))], mid: l[Math.floor(l.length * 0.6)], top: l[Math.floor(l.length * 0.96)], v };
  }
  // what is left out of it, from wherever it is taken
  function left() {
    const F = G.fx || {};
    // (not your own body, nor what hangs in the air: a speck of dust right before the eyes is a pale disc in a still picture)
    const off = [G.avatar && G.avatar.root, F.add && F.add.pts, F.norm && F.norm.pts, F.streak && F.streak.mesh, F.drops && F.drops.mesh].filter((o) => o && o.visible);
    // (nor the lights and blades that went round you: they are nobody's now)
    for (const o of G.scene.children) if (o.visible && (o.isSprite || (o.isMesh && G.Props && o.geometry === G.Props.PG.oct3)) && o.position.distanceTo(G.player.pos) < 5) off.push(o);
    // (nor what the game writes into the air: a hireling's name and bar, the rings under feet)
    for (const o of G.scene.children) if (o.visible && ((o.isSprite && o.material.depthTest === false) || (o.isMesh && o.geometry.type === 'RingGeometry')) && !off.includes(o)) off.push(o);
    // (nor the warnings on the floor and the rings of blows, all laid on one flat sheet: js/fx.js)
    const sheet = F.teleAll && F.teleAll()[0]; if (sheet) for (const o of G.scene.children) if (o.visible && o.isMesh && o.geometry === sheet.m.geometry && !off.includes(o)) off.push(o);
    // (nor the shafts of light that point out a thing: right before the eyes they are flat bands from top to bottom)
    if (G.world.group) G.world.group.traverse((o) => { const q = o.isMesh && o.visible && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters; if (q && q.openEnded && q.height > 4 && o.material.blending === THREE.AdditiveBlending) off.push(o); });
    return off;
  }
  // (and the names of friends, and one of them right before the eyes: a grey wall)
  function hide(c, off) {
    const l = off.filter((o) => o.visible); for (const [q, b] of others()) { if (q.visible && !l.includes(q)) l.push(q); if (b && b.visible && b.position.distanceTo(c.e) < 2.4 && !l.includes(b)) l.push(b); }
    for (const o of l) o.visible = false; return l;
  }
  function draw(c, M, open) {
    const R = G.renderer, cam = G.camera, P = G.Post; look(c, M); const off = hide(c, c.off);
    if (G.Water) { G.Water.update(0); if (P && P.water) P.water.drops = P.water.dive = 0; }   // (drowned: the eyes are over the water now)
    G.LightPool.t = 0; for (let i = 0; i < 3; i++) G.LightPool.update(0.5, G.world, cam.position, G.game.time);
    const mb = P && P.mblurOn, ex = R.toneMappingExposure; R.toneMappingExposure = ex * (open || 1);
    try {
      if (P && P.active) { P.mblurOn = () => false; P.frame(G.scene, cam, null, G.game.time, false); } else { R.setRenderTarget(null); R.clear(); R.render(G.scene, cam); }
    } finally { R.toneMappingExposure = ex; if (P) P.mblurOn = mb; for (const o of off) o.visible = true; }
    return R.domElement;
  }
  const rgb = (s) => (s[0] === '#' ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.split(',').map(Number)).map((x) => x / 255);
  // its colours (as GRADE has them), what it takes to bring one to the same brightness, whether it was a snowfield or a cellar, and how dark it
  // then has to be under the words: the smallest grey one stays readable on it
  function measure(p, M) {
    const n = p.d.length, d = new Float32Array(n), t = rgb(M.tone[0]), ta = M.tone[1] * 2, q = { w: p.w, h: p.h, d };
    for (let i = 0; i < n; i += 3) { const g = p.d[i] * 0.3 + p.d[i + 1] * 0.59 + p.d[i + 2] * 0.11; for (let k = 0; k < 3; k++) { const c = p.d[i + k] + (g - p.d[i + k]) * M.gray, s = t[k]; d[i + k] = c + ta * (s <= 0.5 ? -(1 - 2 * s) * c * (1 - c) : (2 * s - 1) * ((c <= 0.25 ? ((16 * c - 12) * c + 4) * c : Math.sqrt(c)) - c)); } }
    const k = U.clamp(M.top / Math.max(0.02, light(q, 0.03, 0.42).hi), 0.28, 2.2); for (let i = 0; i < n; i++) d[i] = Math.min(1, d[i] * k);
    return { k, d: U.clamp(1 - 0.17 / Math.max(0.01, light(q, 0.38, 1, 0.03).hi), 0.45, 0.95) };
  }
  // The frame just drawn, coloured, out of the game's canvas. high: a team's end - words stand beside the heading too, the dark under them starts there
  function bake(M, high, p) {
    const { k, d } = measure(p, M), gl = KIT.gl, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    try {
      keep(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      run(KIT.grade, w, h, KIT.tex, (g, u) => { g.uniform2f(u.wh, w, h); g.uniform4f(u.tint, ...rgb(M.tone[0]), M.tone[1] * 2); g.uniform4f(u.glow, ...(M.glow ? rgb(M.glow) : [0, 0, 0]), M.glow ? 0.46 : 0); g.uniform3f(u.edge, ...rgb(M.edge)); g.uniform1f(u.gray, M.gray); g.uniform1f(u.bright, k); g.uniform1f(u.hi, high ? 1 : 0); g.uniform1f(u.d, d); });
    } finally { back(); }
    return createImageBitmap(G.renderer.domElement);
  }
  async function take(box, mood, high, n) {
    const R = G.renderer, w = G.world, M = MOOD[mood]; if (!w || !w.query || !G.game.run || !G.player || !R || R.getContext().isContextLost() || !R.capabilities.isWebGL2) return null;
    let t0 = performance.now(); const past = () => performance.now() - t0, gone = () => !box.isConnected || S.n !== n || G.world !== w || R.getContext().isContextLost();
    const made = () => (R.info.programs || []).length; let t = t0, n0 = made(); S.laps = [];   // (what each piece of it took and how many shaders it had to make: for the tests)
    const lap = (n) => { const q = performance.now(), m = made(); S.laps.push([n, Math.round(q - t), m - n0]); t = q; n0 = m; }, next = async () => { await beat(); t = performance.now(); };
    PL.ready(); const all = await choose(mood); if (gone()) return null; lap('choose'); PL._last = all;
    const off = left(); for (const c of all) { c.off = off; c.y = w.floorBelow(c.e.x, c.e.y, c.e.z); if (!(c.y > c.e.y - 4)) c.y = c.e.y - M.eye; for (const d of w.deepWater || []) if (inside(d, c.e.x, c.e.z)) c.y = Math.max(c.y, d.y); }
    if (!await has(KIT.grade, 15000) || gone()) return null; await has(KIT.near, 500); if (gone()) return null; lap('programs'); t0 = performance.now();
    // one of them drawn, and what it shows. A slow card: null
    const see = async (c, o) => {
      await next(); if (gone()) return null; draw(c, M, o); const q = shown(c, 12000); lap('see');
      const p = await q, l = p && light(p, 0.02, 0.42); return l && Object.assign(c, { open: o, p, v: l.v, mid: l.mid, top: l.top });
    };
    // The dark places are opened up like a camera would: until the upper part, where no words stand, shows what is there, as long as nothing in
    // it burns out; one bright enough stays as it is
    const open = async (c) => { for (let n = 0; n < 4 && c.mid < M.see && c.top < 0.8 && c.open < 14 && past() < 2500; n++) if (!await see(c, Math.min(14, c.open * U.clamp(Math.pow(M.see / Math.max(0.02, c.mid), 1.4), 1.25, 3)))) return; };
    // The likeliest first, until one is right. Not right: something right before the eyes, or it shows nothing even opened up - a bare wall, the
    // dark. None is: the best of what was seen by then
    let pick = null;
    for (const c of all) {
      if (!await see(c, 1)) break; const free = c.near < 0.006; if (free) await open(c); const ok = c.v > 0.06 && c.mid > 0.06; c.g = c.s - (free ? 0 : 0.5 + c.near * 9) - (ok || !free ? 0 : 1);
      if (!pick || c.g > pick.g) pick = c; if ((free && ok) || past() > 2500) break;
    }
    if (!pick || gone()) return null; if (pick.near >= 0.006) await open(pick); if (gone()) return null; await next(); if (gone()) return null;
    draw(pick, M, pick.open); const got = bake(M, high, pick.p); lap('bake'); const b = await got, cv = document.createElement('canvas'); cv.width = b.width; cv.height = b.height;
    cv.getContext('bitmaprenderer', { alpha: false }).transferFromImageBitmap(b); PL._pick = pick; return cv;
  }

  // ---------------- on the screen ----------------
  PL.mount = function (box, mood) {
    if (!box) return; const run = G.game.run;
    if (S.cv && S.run === run && S.mood === mood) { S.cv.className = ''; box.appendChild(S.cv); return; } // (the same end drawn anew: the picture is there)
    if (S.busy && S.box === box && S.mood === mood && S.run === run) return; // (it is being made)
    S.cv = null; S.on = false; S.box = box; S.mood = mood; S.run = run; const n = ++S.n;
    setTimeout(async () => {
      if (!box.isConnected || S.n !== n) return; let cv = null; const t0 = performance.now(); S.busy = true;
      try { cv = await take(box, mood, !!box.parentNode.querySelector('.coop-stats'), n); } catch (e) { console.warn('the place of the end', e); }
      if (S.n !== n) return; letGo(); S.busy = false; if (!cv || !box.isConnected) return;
      cv.className = 'new'; box.appendChild(cv); S.cv = cv; S.on = true; S.ms = performance.now() - t0; S.at = performance.now();
    }, CLOSE);
  };
  // is the game behind hidden by it? (asked by every frame; the screen gone, the picture is let go)
  // (nor is it drawn while the picture is being made: the page's own dark hides it)
  PL.held = function () {
    if (S.busy) { if (S.box && S.box.isConnected) return !S.box.checkVisibility || S.box.checkVisibility(); S.busy = false; }
    if (!S.cv) return false;
    if (!S.cv.isConnected) { S.cv = S.run = null; S.on = false; return false; }
    return S.on && (!S.cv.checkVisibility || S.cv.checkVisibility());
  };
})();
