'use strict';
// Eight upgrades (skillaug.js). Six of them only for a skill held to its last step (A.full): 連鎖雷 折り返し, 雷雨 避雷針, 聖なる光 朝日, 生命吸収
// 血の池, 鉄鎖 数珠つなぎ, 天罰 雷雲; and 大津波 引き波, 衛星砲 二本目の光線, whichever way they are cast. abilities.js castSkill and ultimates.js
// castUlt ask A.fullC.* as the skill goes off; whether it was held in full is asked there and then, and kept by what comes later.
//
// What is seen (VX.boltBack, skyBolt, rod, thunderhead, sunrise, bloodPool, shackle, undertow) runs by itself once called and makes its own sounds,
// so that a call with the same arguments shows the same on another screen (VX.shared names them: coop/fxsync.js)
(function () {
  const A = G.abilities, C = G.combat, E = G.enemies, U = G.U, V = U.V, VX = G.vfx, SC = G.SkillCast;
  const P = () => G.player;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const UP = new THREE.Vector3(0, 1, 0), RT = new THREE.Vector3(1, 0, 0), TAU = Math.PI * 2;
  const low = () => window.G_MOBILE || G.save.data.settings.quality === 'low';
  const F = (A.fullC = {});
  VX.shared = VX.shared || [];
  VX.shared.push('boltBack', 'skyBolt', 'rod', 'thunderhead', 'sunrise', 'bloodPool', 'shackle', 'undertow');

  // ---------------- what stands in the world for a while: each { update(dt) => does it go on, dispose() } ----------------
  const live = [];
  const put = (o) => { if (G.scene) G.scene.add(o); return o; };
  const drop = (o) => { if (o && o.parent) o.parent.remove(o); };
  const SH = { uT: { value: 0 }, uFogD: { value: 0.02 }, uFogC: { value: new THREE.Color() }, uLit: { value: 1 } };
  const vu0 = VX.update, vc0 = VX.clear, vl0 = VX.liveCount;
  VX.update = function (dt) {
    vu0.apply(VX, arguments);
    SH.uT.value = (SH.uT.value + dt) % 600; SH.uLit.value = G.fx.lit();
    { const fg = G.scene && G.scene.fog; if (fg) { SH.uFogD.value = fg.isFogExp2 ? fg.density : 0; SH.uFogC.value.copy(fg.color); } }
    if (ties.length) tickTies(dt);
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; let ok = false; try { ok = e.update(dt); } catch (err) { console.error(err); } if (!ok) { const j = live.indexOf(e); if (j >= 0) { live.splice(j, 1); if (e.dispose) e.dispose(); } } }
  };
  VX.clear = function () { vc0.apply(VX, arguments); for (const e of live) if (e.dispose) e.dispose(); live.length = 0; ties.length = 0; rodOf.clear(); };
  VX.liveCount = () => vl0() + live.length;
  // (a sample of each material, made with the area's shaders: skillcast.js SC.kitObj)
  const samples = [];
  const kit0 = SC.kitObj;
  SC.kitObj = function () { const g = kit0.apply(SC, arguments); for (const f of samples) { try { const o = f(); if (o) { o.traverse((m) => { m.frustumCulled = false; }); g.add(o); } } catch (e) { console.warn('kit skillfull_c', e); } } return g; };

  // ---------------- small helpers ----------------
  const ref = (e) => (e._nid !== undefined ? e._nid : e);
  // (a rival's word on its way over is but a few of its numbers - coop/client.js K.plain: that is no foe)
  const foeOf = (r) => (r && typeof r === 'object' ? (r.centerPos ? r : null) : E.list.find((e) => e._nid === r)) || null;
  const up = (e) => !!(e && e.alive && !e.dying && !e.removed);
  const open = (e) => up(e) && !e.ally && !e.burrowed && !e.untargetable;
  const heavy = (e) => !!(e.big || (e.def && (e.def.big || e.def.plan === 'golem')));
  // (a rival in a bout - coop/versus.js - is moved as a foe on its feet is: combat.js C.unmoved)
  const fixed = (e) => !e.rival && !!(e.custom || e.ordeal || e.burrowed || (e.def && e.def.speed === 0));
  const whole = (e) => (e.boss && G.bosses.ownerOf && G.bosses.ownerOf(e)) || e;
  const floorAt = (x, y, z) => { const f = G.world.floorBelow(x, y, z); return f > -50 && f > (G.world.killY === undefined ? -9 : G.world.killY) + 1 ? f : null; };
  // where a bolt that strikes p comes from: h m over it, or the underside of whatever is above
  const skyOver = (p, h) => { const c = G.world.raycast(V(p.x, p.y + 0.15, p.z), UP, h), k = c ? 0.4 : 1.7; return V(p.x + rnd(-k, k), c ? c.point.y - 0.06 : p.y + h, p.z + rnd(-k, k)); };

  // ---------------- shapes and materials: made once, for good ----------------
  const GE = {}, MT = {}, pool = {};
  const geo = (k, f) => GE[k] || (GE[k] = f());
  const take = (k, f) => { const o = (pool[k] || (pool[k] = [])).pop() || f(); o.visible = true; return put(o); };
  const give = (k, o) => { drop(o); pool[k].push(o); };
  const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.raycast = () => {}; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o; };
  const cast = (o) => { const X = G.GFX, t = X && X.itemTex ? X.itemTex('castIron') : null; return new THREE.MeshStandardMaterial(Object.assign(o, t ? { map: t.map, normalMap: t.normalMap } : {})); };
  const iron = () => MT.iron || (MT.iron = cast({ color: 0x9a958c, roughness: 0.48, metalness: 0.62 }));
  const hotIron = () => cast({ color: 0xa8a49a, roughness: 0.46, metalness: 0.62, emissive: 0xff4a10, emissiveIntensity: 0 });
  const copper = () => MT.copper || (MT.copper = cast({ color: 0xb06a3c, roughness: 0.42, metalness: 0.7 }));
  // (a link of a chain, LINK m from the middle of one to the next; the lightning rod, its foot at the origin going 0.5 m into the body; its ball)
  const LINK = 0.128;
  const linkG = () => geo('link', () => { const g = new THREE.TorusGeometry(0.046, 0.0145, 6, 12); g.scale(1.6, 1, 1); return g; });
  const rodG = () => geo('rod', () => lathe([[0.0004, -0.5], [0.013, -0.4], [0.016, 0.5], [0.033, 0.52], [0.033, 0.56], [0.014, 0.58], [0.011, 0.98], [0.0004, 1.12]], 8));
  const ballG = () => geo('ball', () => { const g = new THREE.SphereGeometry(0.044, 10, 8); g.translate(0, 0.78, 0); return g; });
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
  const turn = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)));
  const anyWay = () => { const y = rnd(-1, 1), a = rnd(0, TAU), h = Math.sqrt(1 - y * y); return V(Math.cos(a) * h, y, Math.sin(a) * h); };
  samples.push(() => { const g = new THREE.Group(), o = inst(linkG(), iron(), 1); o.setMatrixAt(0, _m.identity()); g.add(o, new THREE.Mesh(rodG(), hotIron()), new THREE.Mesh(ballG(), copper())); return g; });

  // loose pieces that fall, bounce once, lie still and are gone at the end: each { p, v, k (its size), q }. o: { life, floor (its height, null: none) }
  function scatter(g, m, list, o) {
    if (!list.length) return;
    const me = put(inst(g, m, list.length)); let t = 0;
    for (const q of list) { q.q = q.q || turn(); q.ax = anyWay(); q.w = rnd(4, 13); q.T = o.life * rnd(0.72, 1); }
    live.push({
      update(dt) {
        t += dt;
        for (let i = 0; i < list.length; i++) {
          const q = list[i];
          if (!q.still) {
            q.v.y -= 15 * dt; q.p.addScaledVector(q.v, dt); q.q.premultiply(_q.setFromAxisAngle(q.ax, q.w * dt));
            if (o.floor !== null && q.v.y < 0 && q.p.y < o.floor + 0.025) { q.p.y = o.floor + 0.025; if (q.b || q.v.y > -2.2) q.still = true; else { q.b = true; q.v.y *= -0.26; q.v.x *= 0.4; q.v.z *= 0.4; q.w *= 0.4; } }
          }
          me.setMatrixAt(i, _m.compose(q.p, q.q, _s.setScalar(Math.max(1e-4, q.k * clamp((q.T - t) / 0.3, 0, 1)))));
        }
        me.instanceMatrix.needsUpdate = true;
        return t < o.life;
      },
      dispose() { drop(me); me.dispose(); },
    });
  }

  // a disc laid over the floor as it stands, R m out: x and z from -1 to 1, y in metres over c. Where there is no floor, or a step or a drop of
  // more than 0.6 m between two of its points, there is nothing of it (put in the place of the flat disc of a VX.area)
  function laid(c, R) {
    const nr = low() ? 8 : 13, na = low() ? 26 : 40, W = na + 1, pos = [], ok = [], idx = [];
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const a = j / na * TAU, d = i / nr, x = Math.cos(a) * d, z = Math.sin(a) * d, f = floorAt(c.x + x * R, c.y + 1.1, c.z + z * R), y = f === null ? 0 : f - c.y; ok.push(f !== null && y > -2.5); pos.push(x, y, z); }
    const tri = (a, b, d) => { if (!ok[a] || !ok[b] || !ok[d]) return; const p = pos[a * 3 + 1], q = pos[b * 3 + 1], r = pos[d * 3 + 1]; const lo = Math.min(p, q, r); if (Math.max(p, q, r) - lo < 0.6) { idx.push(a, b, d); return; }
      // (by a rail, a low wall, the foot of a step: it goes on under it at the height of the floor beside it, and ends at its face)
      for (const k of [a, b, d]) { idx.push(pos.length / 3); pos.push(pos[k * 3], pos[k * 3 + 1] - lo < 0.6 ? pos[k * 3 + 1] : lo, pos[k * 3 + 2]); } };
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * W + j; if (i) tri(a, a + 1, a + W); tri(a + 1, a + W + 1, a + W); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  }
  // an area on the floor as it lies, spreading out to r in `grow` s
  function spread(c, r, kind, dur, grow, o) {
    const h = VX.area(c, r, kind, dur, o), g = laid(c, r + 0.3); h.m.geometry = g; let t = 0;
    live.push({ update(dt) { t += dt; if (h.dead) return false; const k = clamp(t / grow, 0, 1); h.m.material.uniforms.uR.value = Math.max(0.01, r * (1 - Math.pow(1 - k, 2.4)) * (1 - 0.3 * smooth(dur - 0.9, dur, t))); return t < dur; }, dispose() { h.m.visible = false; h.end(0.01); g.dispose(); } });
    return h;
  }

  // ---------------- shaders of its own ----------------
  const NOISE = `uniform float uT; uniform float uFogD; uniform vec3 uFogC; uniform float uLit; varying float vDepth;
    float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < OCT; i++) { v += a * vnoise(p); p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return v * OCT_K; }
    float fogK() { return exp(-uFogD * uFogD * vDepth * vDepth); }`;
  // (OCT: how fine its noise is, coarser at the low quality)
  const mk = (vs, fs, uni, o) => new THREE.ShaderMaterial(Object.assign({ defines: low() ? { OCT: 2, OCT_K: '1.25' } : { OCT: 4, OCT_K: '1.0' }, uniforms: Object.assign({}, SH, uni), vertexShader: NOISE + vs, fragmentShader: NOISE + fs, transparent: true, depthWrite: false }, o || {}));

  // ================================================================ lightning, as the three of them use it
  const VOLT = 0xdfe8ff;
  // k: 0 a snap close by .. 1 a bolt out of the sky, its thunder after it
  const boltSnd = (pos, k) => {
    G.sfx.make(pos, 0.5 + 1.3 * k, 0.5 + 0.35 * k, (s) => {
      s.nz({ f: [['highpass', 1700, 0.7]], g: 0.95, a: 0.0005, d: 0.045 }); s.nz({ f: [['bandpass', 3100, 1.1, 1300, 0.12]], g: 0.5, a: 0.0008, d: 0.13 });
      for (let i = 0; i < 5; i++) s.nz({ t: s.t + rnd(0.012, 0.12), f: [['bandpass', rnd(1800, 5200), 2.5]], g: rnd(0.2, 0.55), a: 0.0005, d: rnd(0.006, 0.02) });
      s.tn({ type: 'sawtooth', f0: 104, f1: 52, fd: 0.14, g: 0.24, a: 0.002, d: 0.16, lp: 950 });
      if (k > 0.3) { s.nz({ buf: 'brown', f: [['lowpass', 950, 0.8, 110, 0.4]], g: 1.3 * k, a: 0.001, d: 0.5 }); s.nz({ t: s.t + 0.07, buf: 'brown', f: [['lowpass', 230, 0.8, 65, 1.2]], g: 1.1 * k, a: 0.09, d: 1.25 }); }
    }, 0.45);
  };
  const heads = [];   // (the thunderheads up there now: a bolt out of one lights it from within)
  // a bolt from a, up in the sky, down to b. k: how strong; e0: the foe it strikes (or its number), whose rod it runs down
  VX.skyBolt = function (a, b, k, e0) {
    k = clamp(k, 0.2, 1); let t = 0, n = 0;
    const rod = e0 === undefined || e0 === null ? null : rods.get(foeOf(e0));
    const foot = floorAt(b.x, b.y + 0.2, b.z), low2 = foot !== null && b.y - foot < 3.2 ? V(b.x, foot + 0.02, b.z) : null;
    const go = (m) => G.fx.arcBolt(a, b, { col: VOLT, w: (0.1 + 0.16 * k) * m, life: 0.2 * m, k: m, rough: 0.2, branches: n ? 1 : 3 + Math.round(2 * k), down: true, minSeg: 0.25, restrike: n ? 0 : undefined });
    go(1); if (rod) rod.heat(k);
    for (const h of heads) h.lit(a.x, a.z, k);
    G.fx.flash(b.clone().add(V(0, 0.8, 0)), 0xc6d4ff, 34 + 48 * k, 0.17, 11 + 9 * k); G.fx.sparks(b, null, 6 + Math.round(8 * k), 0xffd8a8, 7);
    if (low2) { G.fx.ring(low2, 0.9 + 1.3 * k, VOLT, 0.3); G.fx.dust(low2, UP, 0x6a645a, 3); G.fx.decal(low2, UP, 'scorch', 0.8 + 0.7 * k, true); if (b.y - low2.y > 0.5) G.fx.arcBolt(b, low2.clone().add(V(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5))), { col: VOLT, w: 0.05, life: 0.12, rough: 0.35, branches: 1, minSeg: 0.1 }); }
    boltSnd(b.clone(), k);
    { const p = P(), d = p ? p.pos.distanceTo(b) : 99; if (d < 16) p.addShake(0.1 * k * (1 - d / 18), b.clone()); }
    // (it strikes again down the same channel, twice, weaker each time)
    live.push({ update(dt) { t += dt; if (n < 2 && t > 0.055 + n * 0.06) { n++; go(n === 1 ? 0.75 : 0.45); } return n < 2; } });
  };

  // ================================================================ 連鎖雷 折り返し
  // Once the chain has reached its last foe it gathers there a moment and runs back the way it came, to your hand. Each foe on the way takes BACK.k
  // of what the way out dealt him; one that has fallen since is only passed through
  const BACK = { k: 0.5, wait: 0.3, gap: 0.05 };
  F.BACK = BACK;
  // hit: the foes the chain went through, in order (combat.js C.chain); dmg: what the first of them was struck with (the others 0.8 of it)
  F.back = function (id, hit, dmg) {
    const list = [...(hit || [])].map((e, i) => ({ e, at: e.centerPos(), d: dmg * (i ? 0.8 : 1) * BACK.k, sm: i ? 1.5 : 2 })).reverse(), area = G.game.area;
    if (!list.length) return;
    VX.boltBack(list.map((o) => ref(o.e)), list.map((o) => o.at), P(), BACK.wait, BACK.gap);
    let t = 0, n = 0;
    A.flow((dt) => {
      if (G.game.area !== area) return false;
      t += dt;
      while (n < list.length && t >= BACK.wait + n * BACK.gap) { const o = list[n++]; if (up(o.e)) C.damageEnemy(o.e, o.d, { src: 'skill', sk: id, shieldMul: o.sm, proc: true, noMarker: true }); }
      return n < list.length;
    }, id);
  };
  VX.boltBack = function (refs, at, who, wait, gap) {
    const foes = refs.map(foeOf), pts = at.map((p) => p.clone()), N = pts.length; let t = 0, n = -1, tk = 0;
    const hand = () => (who === P() ? (G.CastAnim && G.CastAnim.visFrom && G.CastAnim.visFrom()) || who.handPos() : who.pos.clone().add(V(0, 1.3, 0)));
    G.sfx.make(pts[0], wait + 0.1, 0.5, (s) => { s.nz({ f: [['bandpass', 1500, 1.6, 5200, wait]], g: 0.5, a: wait * 0.9, d: 0.06 }); for (let i = 0; i < 9; i++) s.nz({ t: s.t + wait * Math.sqrt(i / 9), f: [['bandpass', rnd(2600, 6000), 3]], g: 0.1 + 0.05 * i, a: 0.0005, d: 0.012 }); s.tn({ type: 'sawtooth', f0: 88, f1: 190, fd: wait, g: 0.14, a: 0.05, d: wait, lp: 900 }); }, 0.3);
    live.push({
      update(dt) {
        t += dt; foes.forEach((e, i) => { if (up(e) && i > n) pts[i].copy(e.centerPos()); });
        if (n < 0) {
          // (it gathers in the last of them: small arcs over the body, more and more)
          tk += dt * (14 + 60 * t / wait); const e = foes[0], r = e ? e.radius || 0.5 : 0.5, h = e ? (e.height || 1.8) * 0.8 : 1.2;
          if (tk > 1) { tk = 0; G.fx.arcsOn(pts[0].clone().add(V(0, -h / 2, 0)), r * 1.15, h, low() ? 1 : 2, VOLT); }
        }
        while (n + 1 < N && t >= wait + (n + 1) * gap) {
          n++;
          const a = pts[n], b = n + 1 < N ? pts[n + 1] : hand(), len = a.distanceTo(b);
          G.fx.arcBolt(a, b, { col: VOLT, w: Math.min(0.2, 0.09 + len * 0.012), life: 0.24, rough: 0.27, branches: Math.min(4, 1 + Math.round(len / 3)) });
          if (!low()) G.fx.arcBolt(a, b, { col: VOLT, w: 0.05, life: 0.3, rough: 0.36, branches: 1 });
          G.fx.flash(a, 0xc6d4ff, n ? 26 : 48, 0.14, n ? 9 : 13); G.fx.sparks(a, null, n ? 6 : 14, 0xffd8a8, 6);
          if (!n || n % 3 === 0) boltSnd(a.clone(), n ? 0.15 : 0.35);
          if (n + 1 === N) { G.fx.flash(b, 0xb8caff, 14, 0.16, 6); G.fx.sparks(b, null, 5, 0xcfdcff, 2.5); if (who === P()) who.addShake(0.08); }
        }
        return n + 1 < N;
      },
    });
  };

  // ================================================================ 雷雨 避雷針
  // An iron rod is left standing in the first foe struck: once a second for ROD.n s a bolt comes down it, ROD.k of what the first blow dealt. It
  // falls out as he falls. Cast again on the same foe, it begins anew
  const ROD = { n: 6, k: 0.2 };
  F.ROD = ROD;
  const rods = new Map(), rodOf = new Map();
  // where it stands in a body: its foot o, the way it leans d (to his back); returned: how large
  function rodAt(e, o, d) {
    const c = e.centerPos(), r = e.radius || 0.5, k = clamp(r / 0.5, 0.9, 2.3), w = e.yaw || 0;
    d.set(-Math.sin(w) * 0.27, 1, -Math.cos(w) * 0.27).normalize(); o.set(c.x, e.multiPart ? c.y + r * 0.6 : e.pos.y + (e.height || 1.8) * 0.78, c.z); return k;
  }
  const rodTip = (e) => { const k = rodAt(e, _a, _d); return _a.clone().addScaledVector(_d, 1.12 * k); };
  F.rod = function (e, dmg) {
    if (!up(e)) return;
    const area = G.game.area, me = {}; let t = 0, n = 0;
    rodOf.set(e, me); VX.rod(ref(e), ROD.n);
    A.flow((dt) => {
      if (!up(e) || G.game.area !== area || rodOf.get(e) !== me) { if (rodOf.get(e) === me) rodOf.delete(e); return false; }
      t += dt;
      while (n < ROD.n && t >= n + 1 - 1e-6 && up(e)) {
        n++; if (e.burrowed || e.untargetable) continue;
        const b = rodTip(e); VX.skyBolt(skyOver(b, 22), b, 0.7, ref(e));
        C.damageEnemy(e, dmg * ROD.k, { src: 'skill', sk: 'chain2', shieldMul: 2, proc: true, noMarker: true });
      }
      if (n < ROD.n) return true;
      rodOf.delete(e); return false;
    }, 'chain2');
  };
  const rodSnd = (pos, k) => G.sfx.make(pos, 0.6, k ? 0.5 : 0.7, (s) => {
    if (!k) { s.nz({ buf: 'brown', f: [['lowpass', 700, 0.8, 150, 0.12]], g: 1.1, a: 0.001, d: 0.14 }); s.nz({ f: [['bandpass', 2300, 2]], g: 0.4, a: 0.0008, d: 0.04 }); }
    for (const [f, g, d] of [[1180, 0.16, 0.5], [2670, 0.1, 0.34], [4350, 0.06, 0.2]]) s.tn({ f0: s.vr(f, 0.03), g, a: 0.001, d });
    if (k) for (let i = 1; i < 5; i++) s.tn({ t: s.t + 0.09 * i * (1 - i * 0.09), f0: s.vr(1500, 0.2), g: 0.13 / i, a: 0.0008, d: 0.14 });
  }, 0.35);
  VX.rod = function (e0, dur) {
    const e = foeOf(e0); if (!e) return;
    { const old = rods.get(e); if (old) old.t = old.dur; }
    const g = take('rod', () => { const o = new THREE.Group(), a = new THREE.Mesh(rodG(), hotIron()); a.castShadow = true; a.raycast = () => {}; const b = new THREE.Mesh(ballG(), copper()); b.raycast = () => {}; o.add(a, b); o.userData.hot = a.material; return o; });
    const at = V(), way = V(), hot = g.userData.hot; let heat = 0.4, tk = 0, st = 0, vy = 0, fl = null, u = 0, k = 1;
    const lay = (sink) => { g.quaternion.setFromUnitVectors(UP, way); g.position.copy(at).addScaledVector(way, sink); g.scale.setScalar(k); };
    rodSnd(e.centerPos(), 0);
    { k = rodAt(e, at, way); G.fx.sparks(at, null, 10, 0xffd8a8, 4); G.fx.blood(at, V(0, 1, 0), e.bloodColor, 8); }
    const me = {
      t: 0, dur, heat(v) { heat = 1.1 * v; },
      update(dt) {
        me.t += dt; heat *= Math.exp(-2.3 * dt); hot.emissiveIntensity = heat;
        if (!st) {
          if (!up(e) || me.t >= me.dur + 0.35) { st = 1; if (rods.get(e) === me) rods.delete(e); vy = 1.2; const q = floorAt(at.x, at.y, at.z); fl = q; rodSnd(at.clone(), 1); G.fx.sparks(at, null, 5, 0xffd8a8, 3); return true; }
          g.visible = !e.burrowed;
          k = rodAt(e, at, way); lay(0.7 * (1 - smooth(0, 0.07, me.t)) * k);   // (driven in from above)
          // (the charge gathering at its point before each bolt)
          const left = 1 - (me.t % 1); tk += dt * (left < 0.35 ? 26 : 5);
          if (tk > 1 && g.visible) { tk = 0; const p = rodTip(e), f = left < 0.35 ? 0.55 : 0.22; G.fx.arcBolt(p, p.clone().add(V(rnd(-f, f) * 0.7, rnd(0, f) + (left < 0.35 ? 0.15 : -0.1), rnd(-f, f) * 0.7)), { col: VOLT, w: 0.022, life: 0.06, branches: left < 0.35 ? 1 : 0, minSeg: 0.05, rough: 0.35, restrike: 0 }); G.fx.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.07, 0.09, 0.03, 0.7, 0.8, 1.3, 0.8, 0, 0); }
          return true;
        }
        // (out of the body, over on its side, and still)
        u += dt; vy -= 13 * dt; at.y += vy * dt; way.y = Math.max(0, way.y - dt * 2.4); if (way.lengthSq() < 0.02) way.set(1, 0, 0); way.normalize();
        if (fl !== null && at.y < fl + 0.05) { if (vy < -1.5) { G.fx.dust(V(at.x, fl + 0.04, at.z), UP, 0x8a8070, 2); } at.y = fl + 0.05; vy = 0; way.y = 0; if (way.lengthSq() < 0.02) way.set(1, 0, 0); way.normalize(); }
        lay(0); return u < 1.3;
      },
      dispose() { if (rods.get(e) === me) rods.delete(e); hot.emissiveIntensity = 0; g.quaternion.identity(); give('rod', g); },
    };
    rods.set(e, me); live.push(me); lay(0.7 * k);
  };

  // ================================================================ 天罰 雷雲
  // A thunderhead stays over the place you called it down from: once a second for CLOUD.n s it strikes CLOUD.foes foes within reach, each a different
  // one, those it has struck least first; CLOUD.k of the blow. It does not stun
  const CLOUD = { n: 5, foes: 3, k: 0.25, h: 15 };
  F.CLOUD = CLOUD;
  F.cloud = function (r, dmg) {
    const c = P().pos.clone(), area = G.game.area, got = new Map(), q = []; let t = 0, n = 0;
    VX.thunderhead(c, r, CLOUD.n + 0.5);
    A.flow((dt) => {
      if (G.game.area !== area) return false;
      t += dt;
      if (n < CLOUD.n && t >= n + 1 - 1e-6) {
        n++;
        const all = new Map(); for (const e of E.inRadius(c, r)) if (open(e) && !(G.Shrine && G.Shrine.cut(c, e.pos)) && !all.has(whole(e))) all.set(whole(e), e);
        [...all].map(([w, e]) => ({ w, e, s: (got.get(w) || 0) + Math.random() * 0.9 })).sort((a, b) => a.s - b.s).slice(0, CLOUD.foes).forEach((o, i) => { got.set(o.w, (got.get(o.w) || 0) + 1); q.push({ e: o.e, at: t + i * 0.13 }); });
      }
      for (let i = 0; i < q.length; i++) {
        if (t < q[i].at) continue;
        const e = q[i].e; q.splice(i--, 1); if (!open(e)) continue;
        const b = e.centerPos(); VX.skyBolt(skyOver(b, Math.max(4, c.y + CLOUD.h - b.y)), b, 0.85);
        C.damageEnemy(e, dmg * CLOUD.k, { src: 'skill', ult: true, sk: 'ult_judgement', el: 'volt', proc: true, noMarker: true });
      }
      return n < CLOUD.n || q.length > 0;
    }, 'ult_judgement');
  };
  const HEAD_VS = `uniform float uR; uniform float uSeed; uniform float uBow; uniform float uHang; varying vec2 vP; varying float vN;
    void main() {
      vP = position.xz; vec2 q = vP * uR + uSeed * 31.0; float d = length(vP);
      vN = fbm(q * 0.13 + vec2(uT * 0.05, -uT * 0.035));
      vec3 p = vec3(vP.x * uR, uBow * (1.0 - d * d) - uHang * smoothstep(0.35, 0.75, vN) * (1.0 - d * 0.7), vP.y * uR);   // (its underside, bellying down in lumps)
      vec4 mv = modelViewMatrix * vec4(p, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`;
  const HEAD_FS = `uniform float uR; uniform float uSeed; uniform float uA; uniform float uOut; uniform vec4 uF[4]; varying vec2 vP; varying float vN;
    void main() {
      float d = length(vP); vec2 w = vP * uR, q = w + uSeed * 31.0;
      vec2 warp = vec2(fbm(q * 0.11 + uT * 0.04), fbm(q * 0.11 + 9.0 - uT * 0.05)) * 5.0;
      float n = fbm(q * 0.2 + warp * 0.35 + vec2(uT * 0.07, 0.0)), b = 1.0 - abs(2.0 * fbm(q * 0.42 + warp * 0.5) - 1.0);   // (its rolls, and the billows on them)
      float edge = 1.0 - smoothstep(uOut * 0.62, uOut, d + (n - 0.5) * 0.42);
      float thick = clamp(0.35 + 0.9 * n + 0.25 * b, 0.0, 1.0), a = edge * smoothstep(0.12, 0.62, edge * 0.55 + n * 0.6) * (0.62 + 0.36 * thick);
      float shade = smoothstep(0.25, 0.85, n * 0.65 + b * 0.35) * (1.0 - 0.45 * smoothstep(0.45, 0.75, vN));
      vec3 col = mix(vec3(0.018, 0.02, 0.025), vec3(0.15, 0.158, 0.175), shade) * (0.4 + 0.6 * uLit);
      col += vec3(0.05, 0.052, 0.058) * uLit * (1.0 - smoothstep(0.0, 0.5, edge));   // (thinner towards its rim, where the light comes through)
      vec3 lit = vec3(0.0);
      for (int i = 0; i < 4; i++) { vec2 o = w - uF[i].xy; float g = exp(-dot(o, o) / (uF[i].w * uF[i].w)); lit += uF[i].z * g * (0.25 + 0.95 * b * b) * mix(vec3(0.42, 0.5, 0.86), vec3(0.95, 0.97, 1.0), g * g); }
      float fk = fogK(); col = mix(uFogC, col, fk) + lit * (0.35 + 0.65 * fk);
      a *= uA * smoothstep(0.7, 3.6, vDepth); if (a < 0.004) discard;
      gl_FragColor = vec4(col, a);
    }`;
  const headMat = () => mk(HEAD_VS, HEAD_FS, { uR: { value: 20 }, uSeed: { value: 0 }, uBow: { value: 1.5 }, uHang: { value: 2 }, uA: { value: 0 }, uOut: { value: 1 }, uF: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 5)) } }, { side: THREE.DoubleSide });
  const headG = () => geo('head', () => {
    const nr = 14, na = 44, W = na + 1, pos = [], idx = [];
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const a = j / na * TAU, d = i / nr; pos.push(Math.cos(a) * d, 0, Math.sin(a) * d); }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = i * W + j; if (i) idx.push(a, a + 1, a + W); idx.push(a + 1, a + W + 1, a + W); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  });
  samples.push(() => new THREE.Mesh(headG(), headMat()));
  VX.thunderhead = function (c, r, dur) {
    const w = G.world, roof = w.raycast(V(c.x, c.y + 1, c.z), UP, CLOUD.h + 2), h = roof ? clamp(roof.point.y - c.y - 0.5, 2.6, CLOUD.h) : CLOUD.h, R = Math.min(r, 34) * 1.08, tight = clamp(h / CLOUD.h, 0.2, 1);
    const o = take('head', () => { const m = new THREE.Mesh(headG(), headMat()); m.frustumCulled = false; m.renderOrder = 6; m.raycast = () => {}; return m; }), u = o.material.uniforms, L = [];
    u.uR.value = R; u.uSeed.value = Math.random(); u.uBow.value = 2.6 * tight; u.uHang.value = 3.4 * tight; u.uF.value.forEach((f) => f.set(0, 0, 0, 5)); u.uA.value = 0;
    o.position.set(c.x, c.y + h - 0.6 * tight, c.z); o.scale.setScalar(1); let t = 0, idle = 0.35, rain = 0;
    const me = {
      // (lit from within for a moment, where a bolt leaves it - or somewhere in its depth, with nothing coming down)
      lit(x, z, k) { if (Math.hypot(x - c.x, z - c.z) < R * 1.1) { L.unshift({ x: x - c.x, z: z - c.z, k, t: 0, s: rnd(0, 9), r: 3.5 + 4.5 * k }); L.length = Math.min(L.length, 4); } },
      update(dt) {
        t += dt; const inn = smooth(0, 1.1, t), out = 1 - smooth(dur, dur + 1.3, t);
        u.uA.value = 0.96 * inn * out; u.uOut.value = (0.35 + 0.65 * inn) * (0.8 + 0.2 * out);
        idle -= dt; if (idle < 0 && t < dur) { idle = rnd(0.25, 0.75); const a = rnd(0, TAU), d = R * 0.75 * Math.sqrt(Math.random()); me.lit(c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, rnd(0.2, 0.45)); }
        u.uF.value.forEach((f, i) => { const l = L[i]; if (!l) { f.z = 0; return; } l.t += dt; f.set(l.x, l.z, 1.5 * l.k * Math.exp(-l.t * 6.5) * (0.62 + 0.38 * Math.sin(l.t * 71 + l.s)), l.r); });
        // (a thin rain out of it, where the sky is open)
        if (!roof && !low() && t < dur) { const e = G.camera.position; rain += dt * 46 * inn; for (; rain > 1; rain--) { const x = e.x + rnd(-9, 9), z = e.z + rnd(-9, 9); if (Math.hypot(x - c.x, z - c.z) < R * 0.9) G.fx.drops.spawn(x, e.y + rnd(2, 5.5), z, 0.6, -15, 0.3, 0.42, 0.005, 0.42, 0.45, 0.5, 3, 0, 0.24); } }
        return t < dur + 1.3;
      },
      dispose() { const i = heads.indexOf(me); if (i >= 0) heads.splice(i, 1); give('head', o); },
    };
    heads.push(me); live.push(me);
    G.sfx.make(V(c.x, c.y + Math.min(h, 8), c.z), dur + 1, 0.85, (s) => { for (const [a, g] of [[0, 0.85], [1.7, 0.55], [3.5, 0.65]]) { s.nz({ t: s.t + a, buf: 'brown', f: [['lowpass', s.vr(210, 0.2), 0.8, 60, 1.7]], g, a: 0.35, d: 1.9 }); s.nz({ t: s.t + a + 0.3, buf: 'brown', f: [['bandpass', s.vr(120, 0.2), 1.2]], g: g * 0.7, a: 0.2, d: 1.1 }); } s.nz({ buf: 'pink', f: [['bandpass', 420, 0.6, 640, dur]], g: 0.12, a: 1, d: dur }); }, 0.6);
  };

  // ================================================================ 聖なる光 朝日
  // Low light, as of a sun just risen, comes in over the ground round you. Whoever of you stands within r is rid of every status and gets DAWN.os of
  // shield for DAWN.t s: each screen does that for its own player, as with a healing ground
  const DAWN = { os: 30, t: 8 };
  F.DAWN = DAWN;
  let mine = false;
  F.dawn = function (r) { const f = P().forward(); f.y = 0; if (f.lengthSq() < 1e-6) f.set(0, 0, -1); mine = true; try { VX.sunrise(P().pos.clone(), r, f.normalize()); } finally { mine = false; } };
  const RAY_VS = `uniform vec3 uD; attribute vec4 aR; varying vec2 vU; varying float vS;
    void main() {
      vU = uv; vS = aR.w; vec3 p = (modelMatrix * vec4(position, 1.0)).xyz + uD * uv.y * aR.x;
      vec3 s = cross(uD, cameraPosition - p); s = length(s) > 1e-4 ? normalize(s) : vec3(1.0, 0.0, 0.0); p += s * (uv.x - 0.5) * aR.y * (1.0 + 0.5 * uv.y);
      vec4 mv = viewMatrix * vec4(p, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`;
  const RAY_FS = `uniform float uA; uniform float uAge; varying vec2 vU; varying float vS;
    void main() {
      float x = abs(vU.x * 2.0 - 1.0), body = pow(max(0.0, 1.0 - x), 1.5), run = smoothstep(0.0, 0.07, vU.y) * (1.0 - smoothstep(0.42, 1.0, vU.y));
      float dust = 0.5 + 0.62 * fbm(vec2(vU.x * 3.0 + vS * 17.0, vU.y * 7.0 - uT * 0.16)), on = smoothstep(vS * 0.45, vS * 0.45 + 0.7, uAge);
      float a = body * run * dust * on * uA * smoothstep(1.5, 7.0, vDepth) * fogK(); if (a < 0.003) discard;
      gl_FragColor = vec4(mix(vec3(1.0, 0.47, 0.2), vec3(1.0, 0.8, 0.52), body * (1.0 - vU.y * 0.6)) * a, 1.0);
    }`;
  const rayMat = () => mk(RAY_VS, RAY_FS, { uD: { value: new THREE.Vector3(0, 1, 0) }, uA: { value: 0 }, uAge: { value: 0 } }, { side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  function rayG(n) {
    const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 24), 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(new Float32Array(n * 32), 4));
    const uv = []; for (let i = 0; i < n; i++) { for (let j = 0; j < 4; j++) uv.push(0, j / 3, 1, j / 3); for (let j = 0; j < 3; j++) { const a = i * 8 + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  const RAYS = 16;
  samples.push(() => new THREE.Mesh(rayG(1), rayMat()));
  VX.sunrise = function (c, r, f) {
    // (another's does as much for you; not the one you fight in a bout)
    { const p = P(); if (p && !p.dead && (mine || !G.game.bout) && p.pos.distanceTo(c) <= Math.min(r, 40) + 0.4) { p.st = {}; C.timedShield(DAWN.os, DAWN.t, 150); VX.motes(p, 0xffc890, 1.8, 8); } const a = !G.game.bout && G.Rooms2 && G.Rooms2.mercNear(c, Math.min(r, 40) + 0.4, 40); if (a && a.down <= 0) { a.cleanse(); a.cover(DAWN.os, DAWN.t); } }
    const o = take('rays', () => { const m = new THREE.Mesh(rayG(RAYS), rayMat()); m.frustumCulled = false; m.renderOrder = 8; m.raycast = () => {}; return m; }), g = o.geometry, u = o.material.uniforms, N = low() ? 9 : RAYS, dur = 2.9, w = G.world;
    // (the sun low ahead of whoever called it, a little to one side; all of it falls the same way)
    const side = V(-f.z, 0, f.x), D = f.clone().addScaledVector(side, 0.35).normalize().multiplyScalar(0.9); D.y = 0.44; D.normalize(); u.uD.value.copy(D); u.uAge.value = 0; u.uA.value = 0;
    for (let i = 0; i < RAYS; i++) {
      const a = i * 2.39996 + 0.7, d = r * 0.86 * Math.sqrt((i + 0.5) / N), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, fl = i < N ? floorAt(x, c.y + 1.3, z) : null, ok = fl !== null && Math.abs(fl - c.y) < 2.5;
      let L = rnd(9, 14); if (ok) { const h = w.raycast(V(x, fl + 0.3, z), D, L * 1.1); if (h) L = Math.max(1.5, h.t + 0.6); }   // (it comes in over what stands there, never out of a wall)
      for (let j = 0; j < 8; j++) { g.attributes.position.setXYZ(i * 8 + j, x - c.x, ok ? fl - c.y : 0, z - c.z); g.attributes.aR.setXYZW(i * 8 + j, L, ok ? 0.9 + ((i * 0.377) % 1) * 1.7 : 0, 0, (i * 0.618) % 1); }
    }
    g.attributes.position.needsUpdate = g.attributes.aR.needsUpdate = true; o.position.copy(c); spread(c, r, 'holy', dur - 0.2, 0.7, { alpha: 0.5, fadeIn: 0.5 });
    let t = 0, n = 0;
    G.sfx.make(c, 3, 0.5, (s) => { for (const [q, v, a] of [[146.8, 0.3, 0.5], [220, 0.22, 0.65], [293.7, 0.16, 0.8], [440, 0.07, 1]]) s.tn({ f0: q, g: v, a, d: 1.9, lp: 1400 }); for (const [q, v, a] of [[1174.7, 0.035, 0.45], [1760, 0.022, 0.75]]) s.tn({ t: s.t + a, f0: q, g: v, a: 0.02, d: 1.5 }); s.nz({ buf: 'pink', f: [['bandpass', 900, 0.5, 1700, 1.2]], g: 0.08, a: 0.8, d: 1.6 }); }, 0.6);
    live.push({
      update(dt) {
        t += dt; u.uAge.value = t; u.uA.value = 0.24 * smooth(0, 0.5, t) * (1 - smooth(dur - 1.3, dur, t));
        // (the dust in the air, seen where the light goes through it)
        n += dt * (low() ? 14 : 34) * (t < dur - 0.9 ? 1 : 0);
        for (; n > 1; n--) { const a = rnd(0, TAU), d = r * 0.9 * Math.sqrt(Math.random()); G.fx.add.spawn(c.x + Math.cos(a) * d, c.y + rnd(0.2, 2.6), c.z + Math.sin(a) * d, rnd(-0.15, 0.15) - D.x * 0.1, rnd(-0.04, 0.14), rnd(-0.15, 0.15) - D.z * 0.1, rnd(1, 1.9), 0.022, 0.012, 1.0, 0.7, 0.4, 0.75, 0, 0.3); }
        return t < dur;
      },
      dispose() { give('rays', o); },
    });
  };

  // ================================================================ 生命吸収 血の池
  // Where you stood the floor runs with blood for POOL.n s, as far as the first draught went. Once a second every foe in reach of it gives up POOL.k of
  // that draught again, and you get your share of it wherever you are by then
  const POOL = { n: 5, k: 0.2 };
  F.POOL = POOL;
  // ls: the share healed; over: 余剰の血; big: 貪食 (combat.js C.leech)
  F.pool = function (r, dmg, ls, over, big) {
    const p = P(), c = p.pos.clone(), area = G.game.area; { const f = floorAt(c.x, c.y + 0.5, c.z); if (f !== null && c.y - f < 6) c.y = f; }
    const at = p.pos.clone(); VX.bloodPool(c, r, POOL.n);
    let t = 0, n = 0;
    A.flow((dt) => {
      if (G.game.area !== area || p.dead) return false;
      t += dt;
      while (n < POOL.n && t >= n + 1 - 1e-6) {
        n++; let tot = 0; const from = [];
        for (const e of E.inRadius(at, r)) { if (e.ally) continue; const q = e.centerPos(), d = C.damageEnemy(e, dmg * POOL.k, { src: 'skill', sk: 'drain', proc: true, noMarker: true }) || 0; tot += d; if (d > 0 && from.length < (low() ? 4 : 9)) from.push(q); }
        if (!(tot > 0)) continue;
        VX.bloodDraw(from, p, 0.34);
        if (over) C.leechOver(tot * ls, true, big, 80, 150); else C.leech(tot * ls, true, big);
      }
      return n < POOL.n;
    }, 'drain');
  };
  VX.bloodPool = function (c, r, dur) {
    spread(c, r, 'blood', dur + 0.45, 0.75, { fadeIn: 0.12 });
    let t = 0, n = 0, bub = 0;
    const spot = (k) => { const a = rnd(0, TAU), d = r * k * Math.sqrt(Math.random()), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, f = floorAt(x, c.y + 1.1, z); return f === null || Math.abs(f - c.y) > 1.5 ? null : V(x, f + 0.05, z); };
    const splash = (q, k) => { for (let i = 0; i < 4 + 5 * k; i++) G.fx.drops.spawn(q.x + rnd(-0.12, 0.12), q.y, q.z + rnd(-0.12, 0.12), rnd(-1, 1) * k, rnd(1.4, 3.2) * k, rnd(-1, 1) * k, rnd(0.35, 0.6), rnd(0.012, 0.03), 0.2, 0.008, 0.01, 9.8, 0.2, rnd(0.02, 0.06)); G.fx.norm.spawn(q.x, q.y + 0.08, q.z, 0, 0.35, 0, 0.45, 0.12, 0.5 * k + 0.2, 0.2, 0.01, 0.012, 0.4, 0.4, 1.5); };
    G.sfx.make(c, dur + 0.4, 0.8, (s) => {
      s.nz({ f: [['bandpass', 520, 1.2, 190, 0.5]], g: 0.7, a: 0.04, d: 0.6 }); s.nz({ buf: 'brown', f: [['bandpass', 170, 1]], g: 0.45, a: 0.5, d: dur });
      for (let i = 1; i <= dur; i++) { for (const [o, g] of [[-0.16, 0.55], [0, 0.85]]) s.tn({ t: s.t + i + o, f0: 66, f1: 36, fd: 0.13, g, a: 0.006, d: 0.19 }); s.nz({ t: s.t + i, f: [['bandpass', s.vr(330, 0.2), 2.2, 900, 0.3]], g: 0.4, a: 0.03, d: 0.3 }); }   // (a heart, a beat a second, and the pull with it)
      for (let i = 0; i < dur * 3; i++) s.tn({ t: s.t + rnd(0.5, dur), f0: rnd(130, 210), f1: rnd(290, 480), fd: 0.06, g: rnd(0.05, 0.13), a: 0.004, d: 0.07 });
    }, 0.35);
    live.push({
      update(dt) {
        t += dt;
        bub += dt * r * (low() ? 0.4 : 0.95); for (; bub > 1; bub--) { const q = t > 0.35 && t < dur ? spot(0.92) : null; if (q) splash(q, rnd(0.35, 0.7)); }
        // (on each beat it leaps where they stand in it)
        if (n < dur && t >= n + 1) { n++; let k = 0; for (const e of E.inRadius(c, r)) { if (!open(e) || k++ > 7) continue; const f = floorAt(e.pos.x, e.pos.y + 0.4, e.pos.z); if (f !== null && e.pos.y - f < 2) splash(V(e.pos.x, f + 0.05, e.pos.z), 1.25); } }
        return t < dur;
      },
    });
  };

  // ================================================================ 鉄鎖 数珠つなぎ
  // The foes hauled in are chained one to another for TIE.t s: of whatever damage one of them takes, from anyone, TIE.k goes into each of the others
  // as well. What goes round that way is put on as it is (no crit, no boon, no defence twice) and does not go round again. It takes two of them; one
  // that falls is out of it. Where the foes are another machine's (e._rep), that one does it (F.onNetTie) and here it is only shown
  const TIE = { t: 5, k: 0.25, every: 0.1 };
  F.TIE = TIE;
  const ties = []; let sharing = false;
  F.onNetTie = null; F.onOwe = null;   // (coop/client.js; coop/host.js: of the damage worked out here, what is another player's)
  // by: the player whose chain it is, when it is not your own
  F.tie = function (list, by) {
    const foes = [...new Set(list)].filter((e) => up(e) && !e.boss && !e.ally); if (foes.length < 2) return;
    for (const T of ties) if (T.by === by) T.left = 0;
    ties.push({ by, foes: new Set(foes), left: TIE.t, w: 0, pend: new Map(), area: G.game.area });
    if (by !== undefined) return;
    VX.shackle(foes.map(ref), TIE.t); if (F.onNetTie && foes.some((e) => e._rep)) F.onNetTie(foes.map((e) => e._nid));
  };
  // e has taken d
  F.struck = function (e, d) { if (!sharing && d > 0) for (const T of ties) if (T.left > 0 && T.foes.has(e)) for (const o of T.foes) if (o !== e) T.pend.set(o, (T.pend.get(o) || 0) + d * TIE.k); };
  const de0 = C.damageEnemy;
  C.damageEnemy = function (e, amount, info) {
    const r = de0.apply(this, arguments);
    if (ties.length && !sharing && r > 0 && !(info && info.src === 'clear')) F.struck(e, r);
    return r;
  };
  function tickTies(dt) {
    for (let i = ties.length - 1; i >= 0; i--) {
      const T = ties[i]; if (T.area !== G.game.area) { ties.splice(i, 1); continue; }
      T.left -= dt; T.w -= dt;
      if (T.pend.size && (T.w <= 0 || T.left <= 0)) { T.w = TIE.every; const go = [...T.pend]; T.pend.clear(); sharing = true; try { for (const [o, d] of go) if (up(o)) share(T, o, d); } catch (err) { console.error(err); } finally { sharing = false; } }
      for (const o of T.foes) if (!up(o)) T.foes.delete(o);
      if (T.left <= 0 || T.foes.size < 2) { const j = ties.indexOf(T); if (j >= 0) ties.splice(j, 1); }
    }
  }
  function share(T, e, d) {
    const at = e.centerPos(), s = e.st || {};
    if (!e._rep) {
      // (what the first blow was multiplied by for the foe it struck is in d; this one's own marks and the like are not put on it)
      const k = (s.mark > 0 ? s.markMul || 1.6 : 1) * (s.brittle > 0 ? 1 + (s.brittleK || 0.25) : 1) * (s.vuln > 0 ? 1.15 : 1) * (s.bane > 0 ? 1 + C.BANE.mul : 1) * (s.nails > 0 ? 1 + 0.03 * s.nails : 1);
      const info = { src: 'dot', fixed: true, silent: true, noBuffs: true, proc: true, noSkOn: true, shieldMul: 1 / (0.3 * (1 + (P().stats.shieldDmg || 0))) }; if (T.by !== undefined) info.remote = T.by;
      const r = C.damageEnemy(e, d / k, info); if (!(r > 0)) return;
      if (T.by !== undefined) { if (F.onOwe) F.onOwe(T.by, r); } else if (G.game.run) { G.RunLog.add(G.RunLog.key(info, 'dot'), -r); G.RunLog.add('s:anchorstorm', r); }
      d = r; G.fx.blood(at, null, e.bloodColor, 4);
    }
    if (T.by === undefined) G.fx.dmgNum(at.clone().add(V(rnd(-0.25, 0.25), 0.35, rnd(-0.25, 0.25))), Math.max(1, d), 'dot');
  }
  // the i-th link of a chain: its middle p, its length along x, each a quarter turned from the one before, k: how large
  function link(M, i, p, x, k) {
    _x.copy(x).normalize(); _n.copy(Math.abs(_x.y) > 0.94 ? RT : UP); _n.addScaledVector(_x, -_n.dot(_x)).normalize(); _y.crossVectors(_n, _x);
    _z.copy(_n).addScaledVector(_y, i & 1 ? 1 : -1).normalize(); _y.crossVectors(_z, _x);
    _m.makeBasis(_x.multiplyScalar(k), _y.multiplyScalar(k), _z.multiplyScalar(k)); _m.setPosition(p.x, p.y, p.z); M.setMatrixAt(i, _m);
  }
  let clinkT = 0;
  // 0: made fast; 1: a blow running along it; 2: it falls
  const chainSnd = (pos, k) => {
    const now = performance.now(); if (k === 1 && now - clinkT < 110) return; clinkT = now;
    G.sfx.make(pos, k === 1 ? 0.35 : 0.8, [0.75, 0.5, 0.7][k], (s) => {
      const n = [16, 5, 20][k], T = [0.34, 0.1, 0.42][k];
      for (let i = 0; i < n; i++) { const t = s.t + T * (k === 2 ? Math.sqrt(i / n) : i / n) + rnd(0, 0.012), f = rnd(1900, 3900), g = rnd(0.08, 0.2) * (k === 0 ? 0.6 + 0.6 * i / n : 1); s.nz({ t, f: [['bandpass', f, 6]], g: g * 2, a: 0.0005, d: 0.014 }); s.tn({ t, f0: f * 0.62, g: g * 0.5, a: 0.0007, d: rnd(0.03, 0.09) }); }
      if (k === 0) { const t = s.t + 0.36; s.nz({ t, f: [['bandpass', 1500, 1.2]], g: 0.8, a: 0.0006, d: 0.05 }); for (const [f, g] of [[410, 0.22], [1010, 0.14], [2230, 0.08]]) s.tn({ t, f0: f, g, a: 0.001, d: 0.3 }); s.nz({ t, buf: 'brown', f: [['lowpass', 320, 0.8]], g: 0.8, a: 0.001, d: 0.14 }); }
      if (k === 1) s.nz({ buf: 'brown', f: [['lowpass', 420, 0.8, 130, 0.1]], g: 0.7, a: 0.001, d: 0.12 });
      if (k === 2) s.nz({ t: s.t + 0.25, buf: 'brown', f: [['lowpass', 380, 0.8]], g: 0.5, a: 0.01, d: 0.25 });
    }, 0.3);
  };
  const LINKS = 480;
  VX.shackle = function (refs, dur) {
    const set = refs.map(foeOf).filter(up); if (set.length < 2) return;
    // (passed from each to the one nearest to him, beginning at the one furthest out)
    { _a.set(0, 0, 0); for (const e of set) _a.addScaledVector(e.pos, 1 / set.length); set.sort((a, b) => b.pos.distanceToSquared(_a) - a.pos.distanceToSquared(_a)); }
    const row = []; { let e = set.shift(); while (e) { row.push({ e, c: e.centerPos(), hp: e.hp + (e.shield || 0), rest: 0, j: 0 }); let b = -1, bd = Infinity; set.forEach((q, i) => { const d = q.pos.distanceTo(e.pos); if (d < bd) { bd = d; b = i; } }); e = b < 0 ? null : set.splice(b, 1)[0]; } }
    const M = take('chain', () => { const o = inst(linkG(), iron(), LINKS); o.castShadow = true; return o; }), max = low() ? 190 : LINKS, hoop = low() ? 0 : 20; M.count = 0;
    let t = 0, fast = false, done = false; const p = V(), q = V(), tg = V(), LOCK = 0.4;
    const floorOf = (o) => (o.e.flyer ? o.c.y - 2.5 : o.e.pos.y);
    // (what of it lies between these two, let go)
    const spill = (from, to, n) => { const L = []; for (let i = from; i < to; i += Math.max(1, Math.floor((to - from) / n))) { M.getMatrixAt(i, _m); const o = { p: V(), q: new THREE.Quaternion(), v: V(rnd(-0.9, 0.9), rnd(-0.3, 1.1), rnd(-0.9, 0.9)), k: 1 }; _m.decompose(o.p, o.q, _s); o.k = _s.x; L.push(o); } if (L.length) { const f = floorAt(L[0].p.x, L[0].p.y + 0.3, L[0].p.z); scatter(linkG(), iron(), L, { life: 1.3, floor: f }); } };
    let ends = [0];
    chainSnd(row[0].c.clone(), 0);
    live.push({
      update(dt) {
        t += dt;
        for (let i = row.length - 1; i >= 0; i--) {
          const o = row[i];
          if (!up(o.e)) { spill(ends[Math.max(0, i - 1)] || 0, ends[Math.min(ends.length - 1, i + 1)] || 0, 12); row.splice(i, 1); if (row[i - 1]) row[i - 1].rest = 0; if (row.length > 1) chainSnd(o.c.clone(), 1); continue; }
          o.c.copy(o.e.centerPos()); o.j *= Math.exp(-7 * dt);
          const h = o.e.hp + (o.e.shield || 0); if (h < o.hp - Math.max(1, o.e.maxHp * 0.004) && fast) { if (o.j < 0.35) { G.fx.sparks(o.c, null, 4, 0xffcf98, 3); chainSnd(o.c.clone(), 1); } o.j = 1; } o.hp = h;
        }
        if (row.length < 2 || t >= dur) { done = true; return false; }
        if (!fast && t >= LOCK) { fast = true; for (const o of row) { o.rest = 0; o.j = 1; G.fx.sparks(o.c, null, 6, 0xffcf98, 4); } }
        const far = []; let all = 0; for (let i = 0; i + 1 < row.length; i++) { const d = row[i].c.distanceTo(row[i + 1].c); far.push(d); all += d; }
        const room = max - row.length * hoop, big = clamp(all * 1.12 / Math.max(1, room) / LINK, 1, 2.2), step = LINK * big, grow = smooth(0.12, LOCK, t); let n = 0; ends = [0];
        for (let i = 0; i < row.length; i++) {
          const o = row[i], e = o.e;
          // (once and a half round the body)
          if (hoop) { const r = clamp((e.radius || 0.5) * 0.92, 0.3, 2.2), k = Math.max(1, TAU * r / (hoop * LINK)); for (let j = 0; j < hoop * grow; j++) { const a = j / hoop * TAU + i, y = 0.1 * Math.sin(a + i * 2) * (r / 0.5); p.set(o.c.x + Math.cos(a) * r, o.c.y + y, o.c.z + Math.sin(a) * r); tg.set(-Math.sin(a), 0.2 * Math.cos(a + i * 2), Math.cos(a)); link(M, n++, p, tg, k); } }
          if (i + 1 < row.length) {
            const b = row[i + 1], d = far[i]; if (!o.rest) o.rest = d * 1.1 + 0.45; const l = Math.max(d * 1.015, Math.min(o.rest, d + 2.2)), sag = Math.sqrt(Math.max(0, 3 * d * (l - d) / 8)), f0 = floorOf(o), f1 = floorOf(b), jo = Math.max(o.j, b.j), c = Math.min(Math.ceil(l / step), max - n - (row.length - i - 1) * hoop);
            // (hanging between them, along the floor where it reaches it; a blow runs through it as a shiver)
            const pt = (v, w) => { w.lerpVectors(o.c, b.c, v); const s = Math.sin(v * Math.PI), sh = 0.11 * jo * s * Math.sin(v * 21 - t * 62); w.y += sh - 4 * v * (1 - v) * sag; w.x += sh * 0.6; const f = f0 + (f1 - f0) * v + 0.03; if (w.y < f) w.y = f; return w; };
            for (let j = 0; j < c * grow; j++) { const v = (j + 0.5) / c; pt(Math.max(0, v - 0.4 / c), p); pt(Math.min(1, v + 0.4 / c), q); tg.subVectors(q, p); if (tg.lengthSq() < 1e-8) tg.copy(RT); p.lerp(q, 0.5); link(M, n++, p, tg, big); }
          }
          ends.push(n);
        }
        M.count = n; M.instanceMatrix.needsUpdate = true; return true;
      },
      dispose() { if (done && M.count > 0) { spill(0, M.count, low() ? 26 : 70); if (row[0]) chainSnd(row[0].c.clone(), 2); } M.count = 0; give('chain', M); },
    });
  };

  // ================================================================ 大津波 引き波
  // Once the last of the waves has run out, the water goes back: the foes it struck are carried with it towards where you cast it, to EBB.near m short
  // of that at the most. A big one goes half as fast. Not a guardian, nor what cannot be moved; none over a ledge, into a pit or through a wall
  const EBB = { v: 14, near: 4, max: 2.4, wait: 0.12 };
  F.EBB = EBB;
  // the set to put each foe the waves strike into; after: how long till the last of them sets out
  F.ebb = function (a, f, p, speed, after) {
    const got = new Set(), area = G.game.area, len = p.len, w = p.w;
    A.task(() => {
      if (G.game.area !== area) return;
      const list = [...got].filter((e) => up(e) && !C.unmoved(e) && !e.ally && !fixed(e)), far = list.filter((e) => e._rep);
      VX.undertow(a.clone(), f.clone(), len, w, list.slice(0, 24).map(ref));
      for (const e of list) if (!e._rep) carry(e, a, f);
      if (far.length && F.onNetEbb) F.onNetEbb(far.map((e) => e._nid), a, f);
    }, after + (len - 1.5) / speed + EBB.wait, 'ult_tsunami');
    return got;
  };
  F.onNetEbb = null;   // (coop/client.js: the host carries its own foes)
  F.ebbNet = function (list, o, d) {
    const a = V(+o[0] || 0, +o[1] || 0, +o[2] || 0), f = V(+d[0] || 0, 0, +d[1] || 0); if (f.lengthSq() < 0.5) return; f.normalize();
    for (const e of new Set(list)) if (up(e) && !e.boss && !e.ally && !fixed(e) && Math.hypot(e.pos.x - a.x, e.pos.z - a.z) < 60) carry(e, a, f);
  };
  function carry(e, a, f) {
    const area = G.game.area, back = f.clone().negate(), v = EBB.v * (heavy(e) ? 0.5 : 1); let t = 0;
    live.push({
      update(dt) {
        t += dt; const along = (e.pos.x - a.x) * f.x + (e.pos.z - a.z) * f.z; if (!up(e) || G.game.area !== area || t > EBB.max || along <= EBB.near) return false;
        if (!e.rival) e.vel.x = e.vel.z = 0;   // (its speed is its own page's: taken off here, it would be told so every frame)
        e.kbT = 0; if (e.st) e.st.stun = Math.max(e.st.stun || 0, 0.12);   // (off its feet while it has hold of him)
        for (let s = Math.min(along - EBB.near, v * smooth(-0.1, 0.35, t) * dt); s > 1e-5; s -= 0.3) if (!step(e, back, Math.min(s, 0.3))) return false;
        return true;
      },
    });
  }
  function step(e, d, n) {
    const w = G.world, x = e.pos.x + d.x * n, z = e.pos.z + d.z * n, r = Math.max(0.3, e.radius || 0.5), h = e.height || 1.8;
    for (const y of e.flyer ? [0.2, h * 0.8] : [0.7, Math.max(1, h * 0.8)]) if (w.raycast(V(e.pos.x, e.pos.y + y, e.pos.z), d, r + n, { bars: true })) return false;
    if (e.flyer) return E.pullTo(e, d, n);
    const f = floorAt(x, e.pos.y + 0.7, z), g = floorAt(x + d.x * 0.45, e.pos.y + 0.7, z + d.z * 0.45);   // (floor under its toes too)
    if (f === null || g === null || f < e.pos.y - 2.4 || g < e.pos.y - 2.4 || (w.trench && !w.walkerSafe(e.pos, x, z)) || !E.pullTo(e, d, n)) return false;
    if (e.pos.y < f) e.pos.y = f; return true;
  }
  const EBB_VS = `attribute vec2 aL; varying vec2 vP; void main() { vP = aL; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  // (a skin of water running back over the floor: drawn out into streaks the way it goes, foam torn along them, its far end coming in)
  const EBB_FS = `uniform float uA; uniform float uFar; uniform float uHalf; uniform float uRun; varying vec2 vP;
    void main() {
      float run = vP.y + uRun, far = uFar + (vnoise(vec2(vP.x * 0.55, uT * 0.9)) - 0.5) * 3.2 + (vnoise(vec2(vP.x * 2.1, uT * 1.7)) - 0.5) * 0.9, back = far - vP.y; if (back < 0.0) discard;
      float half2 = uHalf + (vnoise(vec2(vP.y * 0.4, 5.0)) - 0.5) * 1.8, side = 1.0 - smoothstep(half2 - 1.3, half2, abs(vP.x)), near = smoothstep(0.4, 4.2, vP.y);
      float s = fbm(vec2(vP.x * 1.25, run * 0.17)), s2 = fbm(vec2(vP.x * 3.6 + 7.0, run * 0.3)), rip = vnoise(vec2(vP.x * 2.6, run * 1.3));
      float foam = smoothstep(0.52, 0.72, s * 0.5 + s2 * 0.55) * (0.45 + 0.55 * rip) + exp(-back * back * 1.6) * (0.45 + 0.6 * s2);
      vec3 col = mix(vec3(0.016, 0.028, 0.032), vec3(0.06, 0.088, 0.092), s) * (0.5 + 0.5 * uLit) + vec3(0.4, 0.46, 0.48) * smoothstep(0.72, 0.95, rip) * smoothstep(0.45, 0.7, s2) * 0.3 * uLit;
      col = mix(col, vec3(0.62, 0.66, 0.67) * uLit, clamp(foam, 0.0, 0.85));
      float a = side * near * uA * (0.42 + 0.22 * s + 0.4 * clamp(foam, 0.0, 1.0)) * smoothstep(0.0, 0.5, back); if (a < 0.01) discard;
      gl_FragColor = vec4(mix(uFogC, col, fogK()), a);
    }`;
  const ebbMat = () => mk(EBB_VS, EBB_FS, { uA: { value: 0 }, uFar: { value: 30 }, uHalf: { value: 7 }, uRun: { value: 0 } }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  function laneG(a, f, len, w) {
    const nx = 6, nz = low() ? 16 : 30, L = len + 2, pos = [], al = [], ok = [], idx = [], W = nx + 1; let last = a.y;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const s = L * j / nz, u = (i / nx - 0.5) * w, x = f.x * s + f.z * u, z = f.z * s - f.x * u, y = floorAt(a.x + x, last + 2, a.z + z); if (y !== null && i === nx / 2 && Math.abs(y - last) < 2.4) last = y; ok.push(y !== null); pos.push(x, y === null ? 0 : y - a.y + 0.05, z); al.push(u, s); }
    const tri = (p, q, r) => { if (!ok[p] || !ok[q] || !ok[r]) return; const A0 = pos[p * 3 + 1], B0 = pos[q * 3 + 1], C0 = pos[r * 3 + 1]; if (Math.max(A0, B0, C0) - Math.min(A0, B0, C0) < 0.8) idx.push(p, q, r); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = j * W + i; tri(p, p + 1, p + W); tri(p + 1, p + W + 1, p + W); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(al, 2)); g.setIndex(idx); return g;
  }
  samples.push(() => { const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('aL', g.attributes.uv); return new THREE.Mesh(g, ebbMat()); });
  VX.undertow = function (a, f, len, w, refs) {
    const foes = refs.map(foeOf).filter(Boolean), g = laneG(a, f, len, w), o = put(new THREE.Mesh(g, ebbMat())), u = o.material.uniforms, dur = (len - EBB.near) / EBB.v + 0.35; o.frustumCulled = false; o.renderOrder = 3; o.raycast = () => {}; o.position.copy(a); u.uHalf.value = w / 2; u.uFar.value = len;
    let t = 0, n = 0;
    { const m = a.clone().addScaledVector(f, Math.min(9, len / 2)); G.sfx.make(m, dur + 0.7, 0.9, (s) => { s.nz({ buf: 'pink', f: [['bandpass', 1500, 0.7, 340, dur]], g: 0.75, a: 0.25, d: dur }); s.nz({ buf: 'brown', f: [['lowpass', 260, 0.8, 90, dur]], g: 0.9, a: 0.3, d: dur }); s.nz({ f: [['bandpass', 4200, 0.8, 1500, dur]], g: 0.16, a: 0.4, d: dur }); for (let i = 0; i < 9; i++) s.tn({ t: s.t + dur * rnd(0.55, 1.1), f0: rnd(150, 260), f1: rnd(330, 620), fd: 0.07, g: rnd(0.05, 0.14), a: 0.005, d: 0.09 }); }, 0.35); }
    live.push({
      update(dt) {
        t += dt; const go = EBB.v * (t + Math.min(0, t - 0.35)); u.uRun.value = EBB.v * t; u.uFar.value = Math.max(EBB.near * 0.8, len + 1 - Math.max(0, go)); u.uA.value = smooth(0, 0.22, t) * (1 - smooth(dur, dur + 0.7, t));
        if (t < dur) {
          // (torn water along its far end, and thrown up against whoever it carries)
          n += dt * (low() ? 26 : 60); for (; n > 1; n--) { const s = Math.min(len, u.uFar.value) - rnd(0, 1.6), q = rnd(-0.46, 0.46) * w, x = a.x + f.x * s + f.z * q, z = a.z + f.z * s - f.x * q, y = floorAt(x, a.y + 2.2, z); if (y !== null) G.fx.norm.spawn(x, y + 0.12, z, -f.x * rnd(4, 9), rnd(0.3, 1.5), -f.z * rnd(4, 9), rnd(0.35, 0.7), 0.16, 0.75, 0.6, 0.65, 0.67, 0.42, 3, 1.1); }
          for (const e of foes) { if (!up(e) || e.flyer || Math.random() > dt * 24) continue; const r = (e.radius || 0.5) * 1.1, q = rnd(-r, r), x = e.pos.x + f.x * r + f.z * q, z = e.pos.z + f.z * r - f.x * q; G.fx.norm.spawn(x, e.pos.y + 0.15, z, -f.x * rnd(1, 4), rnd(1.2, 3), -f.z * rnd(1, 4), rnd(0.35, 0.6), 0.14, 0.7, 0.66, 0.71, 0.73, 0.5, 7, 1); G.fx.drops.spawn(x, e.pos.y + 0.2, z, rnd(-1.5, 1.5) - f.x * 2, rnd(2, 4), rnd(-1.5, 1.5) - f.z * 2, 0.5, 0.014, 0.55, 0.6, 0.62, 9.8, 0.3, 0.05); }
        }
        return t < dur + 0.7;
      },
      dispose() { drop(o); g.dispose(); o.material.dispose(); },
    });
  };

  // ================================================================ 衛星砲 二本目の光線
  // A second beam, TWIN.r as wide and TWIN.k as strong, comes down beside the first and goes by itself after the nearest foe, one the first is not on
  // before one it is, as long as the first lasts. A foe up in the air out of its reach it leaves alone
  const TWIN = { r: 0.5, k: 0.5, v: 7, near: 18 };
  F.TWIN = TWIN;
  // m: the first (ultimates.js A.auras)
  F.twin = function (m) {
    const y = P().yaw || 0, r = m.r * TWIN.r, pt = m.pt.clone().add(V(Math.cos(y) * (m.r + r + 0.4), 0, -Math.sin(y) * (m.r + r + 0.4))), f = floorAt(pt.x, m.pt.y + 1.5, pt.z); if (f !== null) pt.y = f; else pt.copy(m.pt);
    A.auras.push({ kind: 'beam', t: m.t, r, dps: m.dps * TWIN.k, pt, sk: m.sk, main: m, foe: null, look: 0, seek });
  };
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function reach(b, e) { const c = e.centerRef || e.pos, f = floorAt(c.x, Math.max(c.y, b.pt.y) + 0.3, c.z); return f === null || Math.abs(c.y - f) > b.r + (e.radius || 0.5) * 0.8 ? null : f; }
  function seek(dt) {
    const b = this; b.look -= dt;
    if (!open(b.foe) || flat(b.foe.centerRef || b.foe.pos, b.pt) > TWIN.near * 1.5) { b.foe = null; if (b.look > 0) b.look = Math.min(b.look, 0.1); }
    if (!b.foe && b.look <= 0) {
      b.look = 0.3; let bd = Infinity;
      for (const e of E.list) { if (!open(e) || (G.Shrine && G.Shrine.cut(b.pt, e.pos))) continue; const c = e.centerRef || e.pos, d = flat(c, b.pt); if (d > TWIN.near || Math.abs(c.y - b.pt.y) > 9) continue; const s = d + (flat(c, b.main.pt) < b.main.r ? 30 : 0); if (s < bd && reach(b, e) !== null) { bd = s; b.foe = e; } }
    }
    const to = b.foe ? b.foe.centerRef || b.foe.pos : b.main.pt, gap = b.foe ? 0 : b.main.r + b.r + 0.4, d = flat(to, b.pt), n = Math.min(Math.max(0, d - gap), TWIN.v * dt); if (d > 1e-4) { b.pt.x += (to.x - b.pt.x) / d * n; b.pt.z += (to.z - b.pt.z) / d * n; }
    const f = floorAt(b.pt.x, Math.max(b.pt.y, b.foe ? b.foe.pos.y : -99) + 1.4, b.pt.z); if (f !== null) b.pt.y += (f - b.pt.y) * Math.min(1, dt * 14);
  }
  // (where a beam goes it leaves the floor scorched, and it is heard as it comes down: both beams, on every screen)
  const tick0 = VX.auraTick;
  VX.auraTick = function (a, c, dt) {
    const r = tick0.apply(VX, arguments); if ((a.kind || a.k) !== 'beam') return r;
    if (!a._way) { a._way = c.clone(); beamSnd(c.clone(), a.r); return r; }
    if (a._way.distanceTo(c) > Math.max(0.5, a.r * 0.6)) { a._way.copy(c); const f = floorAt(c.x, c.y + 0.5, c.z); if (f !== null && Math.abs(f - c.y) < 1) { G.fx.decal(V(c.x, f + 0.015, c.z), UP, 'scorch', a.r * 1.25, true); G.fx.sparks(V(c.x, f + 0.1, c.z), UP, 5, 0xffb060, 5); } }
    return r;
  };
  const beamSnd = (pos, r) => G.sfx.make(pos, 1.6, r > 2 ? 0.7 : 0.5, (s) => { const k = r > 2 ? 1 : 1.5; s.nz({ f: [['bandpass', 2600 * k, 0.8, 700 * k, 0.5]], g: 0.7, a: 0.01, d: 0.55 }); s.nz({ buf: 'brown', f: [['lowpass', 300 * k, 0.8]], g: 0.9, a: 0.03, d: 1.3 }); s.tn({ type: 'sawtooth', f0: 58 * k, f1: 74 * k, fd: 1.2, g: 0.2, a: 0.05, d: 1.4, lp: 520 }); s.nz({ t: s.t + 0.1, f: [['highpass', 3800, 0.7]], g: 0.14, a: 0.1, d: 1.2 }); }, 0.35);

  // ================================================================ 次元斬: the tear itself
  // Two strips crossed along it, each torn open down its middle: black inside, its edges pale and ragged and never still, the air about it
  // drawn in, faint as far as it cuts (r). a, b its ends, dur how long it stands open
  const TEAR_VS = `varying float vS; varying float vM; uniform float uL;
    void main() { vS = uv.x; vM = uv.y * uL; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`;
  const TEAR_FS = `uniform float uL; uniform float uOpen; uniform float uSeed; varying float vS; varying float vM;
    void main() {
      float u = vM / uL, tip = smoothstep(0.0, 0.1, u) * smoothstep(1.0, 0.88, u), s = abs(vS), k = vS > 0.0 ? 7.0 : 0.0;
      float n = fbm(vec2(vM * 0.75 + uSeed + k, uT * 0.22)), j = vnoise(vec2(vM * 5.5 + uSeed + k, uT * 1.1)), t = vnoise(vec2(vM * 17.0 + k, uT * 2.3));
      float w = tip * uOpen * (0.06 + 0.5 * n + 0.13 * (j - 0.5) + 0.05 * (t - 0.5)), d = s - w;
      float hole = 1.0 - smoothstep(-0.035, 0.0, d), rim = exp(-abs(d) * (d > 0.0 ? 34.0 : 60.0)) * tip * uOpen * (0.35 + 0.9 * j);
      float air = max(0.0, 1.0 - s) * smoothstep(0.42, 0.8, fbm(vec2(vM * 1.1 + uSeed, s * 2.6 + uT * 1.6))) * tip * uOpen * (1.0 - hole) * 0.4;
      vec3 deep = vec3(0.004, 0.0035, 0.006) + vec3(0.022, 0.02, 0.026) * smoothstep(0.5, 0.85, fbm(vec2(vM * 0.4 - uT * 0.5, vS * 7.0 + uSeed)));
      float a = clamp(hole * 0.97 + air, 0.0, 1.0);
      vec3 c = deep * hole + vec3(0.34, 0.33, 0.33) * air * (0.25 + 0.75 * uLit) + vec3(0.92, 0.88, 0.86) * rim * 0.85;
      float f = exp(-uFogD * uFogD * vDepth * vDepth), nearK = smoothstep(0.15, 0.7, vDepth);
      if (a + rim < 0.01) discard;
      gl_FragColor = vec4(mix(uFogC * a, c, f), a) * nearK;
    }`;
  const tearG = () => geo('tear', () => {
    const N = 40, ps = [], uv = [], id = [];
    for (let q = 0; q < 2; q++) for (let i = 0; i <= N; i++) for (const x of [-1, 1]) { ps.push(q ? x : 0, q ? 0 : x, i / N); uv.push(x, i / N); if (i < N && x < 0) { const o = q * (N + 1) * 2 + i * 2; id.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); return g;
  });
  const tearM = () => { const m = new THREE.Mesh(tearG(), mk(TEAR_VS, TEAR_FS, { uL: { value: 1 }, uOpen: { value: 0 }, uSeed: { value: 0 } }, { side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation })); m.frustumCulled = false; m.renderOrder = 8; m.raycast = () => {}; return m; };
  samples.push(tearM);
  VX.shared.push('tear');
  VX.tear = function (a, b, r, dur) {
    const m = take('tear', tearM), d = b.clone().sub(a), L = d.length() || 0.01, u = m.material.uniforms; d.divideScalar(L);
    m.position.copy(a); m.quaternion.setFromRotationMatrix(_m.lookAt(b, a, UP)); m.scale.set(r, r, L); u.uL.value = L; u.uSeed.value = rnd(0, 40); u.uOpen.value = 0;
    const sx = V(1, 0, 0).applyQuaternion(m.quaternion); let t = 0;
    live.push({
      update(dt) {
        t += dt; const k = Math.min(1, t / 0.1), e = clamp((dur - t) / 0.28, 0, 1); u.uOpen.value = (1 + 0.5 * Math.max(0, 1 - t / 0.22)) * k * k * e;
        // (dust drawn in to it)
        for (let n = dt * L * 2.4 * e; Math.random() < n; n--) { const w = rnd(0, L), q = rnd(0, TAU), o = _n.copy(sx).multiplyScalar(Math.cos(q)).addScaledVector(UP, Math.sin(q)), R = r * rnd(0.8, 1.15), v = R / 0.5; G.fx.norm.spawn(a.x + d.x * w + o.x * R, a.y + d.y * w + o.y * R, a.z + d.z * w + o.z * R, -o.x * v, -o.y * v, -o.z * v, 0.45, 0.05, 0.015, 0.42, 0.4, 0.38, 0.5, 0, 0); }
        return t < dur;
      },
      dispose() { give('tear', m); },
    });
  };
})();
