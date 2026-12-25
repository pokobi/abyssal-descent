'use strict';
// Nine upgrades (skillaug.js). Seven of them only for a skill held to its last step (A.full): 衝撃波 真空, EMPバースト 焼き切り, 寒波 霜柱,
// 魂の収穫 名指し, 地震 地盤沈下, 地割れ せり上がり, 絶対零度 氷河期; and 亡者の手 引きずり込み, 渦潮 水柱, whichever way they are cast.
// abilities.js castSkill (ultimates.js castUlt) asks A.fullB.* as the skill goes off; whether it was held in full is asked there and then, and
// kept by what comes later.
//
// What is seen (the VX.* below) runs by itself once called and makes its own sounds, so that a call with the same arguments shows the same on
// another screen (VX.shared names them: coop/fxsync.js). A foe is given to them as ref(e), its number where it has one.
//
// A foe that another machine moves (e._rep) is not thrown or drawn in here: that machine is asked to (sent, F.fromGuest: coop/client.js, host.js)
(function () {
  const A = G.abilities, C = G.combat, E = G.enemies, U = G.U, V = U.V, VX = G.vfx, SC = G.SkillCast, BS = G.bosses;
  const P = () => G.player;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const UP = new THREE.Vector3(0, 1, 0), TAU = Math.PI * 2;
  const low = () => window.G_MOBILE || G.save.data.settings.quality === 'low';
  const F = (A.fullB = {});
  VX.shared = VX.shared || [];

  // ---------------- what stands in the world for a while: each { update(dt) => does it go on, dispose() } ----------------
  const live = [];
  const put = (o) => { if (G.scene) G.scene.add(o); return o; };
  const drop = (o) => { if (o && o.parent) o.parent.remove(o); };
  const vu0 = VX.update, vc0 = VX.clear, vl0 = VX.liveCount;
  VX.update = function (dt) {
    vu0.apply(VX, arguments);
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; let ok = false; try { ok = e.update(dt); } catch (err) { console.error(err); } if (!ok) { live.splice(i, 1); if (e.dispose) e.dispose(); } }
  };
  VX.clear = function () { vc0.apply(VX, arguments); for (const e of live) if (e.dispose) e.dispose(); live.length = 0; };
  VX.liveCount = () => vl0() + live.length;
  // (a sample of each material, made with the area's shaders: skillcast.js SC.kitObj)
  const samples = [];
  const kit0 = SC.kitObj;
  SC.kitObj = function () { const g = kit0.apply(SC, arguments); for (const f of samples) { try { const o = f(); if (o) { o.traverse((m) => { m.frustumCulled = false; }); g.add(o); } } catch (e) { console.warn('kit skillfull_b', e); } } return g; };

  // ---------------- small helpers ----------------
  const ref = (e) => (e._nid !== undefined ? e._nid : e);
  // (a rival's word on its way over is but a few of its numbers - coop/client.js K.plain: that is no foe)
  const foeOf = (r) => (r && typeof r === 'object' ? (r.centerPos ? r : null) : E.list.find((e) => e._nid === r)) || null;
  const foesOf = (L) => (L || []).map(foeOf).filter(Boolean);
  const up = (e) => !!(e && e.alive && !e.dying && !e.removed);
  const floorAt = (x, y, z) => { const f = G.world.floorBelow(x, y, z); return f > -50 && f > (G.world.killY === undefined ? -9 : G.world.killY) + 1 ? f : null; };
  // (the floor under many places near one another, asked once for each half metre; null where it is more than 1.6 m off y)
  const floors = (y) => { const m = new Map(); return (x, z) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); let f = m.get(k); if (f === undefined) { f = floorAt(x, y + 1, z); if (f !== null && Math.abs(f - y) > 1.6) f = null; m.set(k, f); } return f; }; };
  const near = (p, d) => { const c = G.camera; return !c || c.position.distanceTo(p) < d; };
  const shake = (at, a, r) => { const p = P(); if (!p) return; const d = p.pos.distanceTo(at); if (d < r) p.addShake(a * (1 - d / r), at.clone()); };
  const heavy = (e) => !!(e.big || (e.def && (e.def.big || e.def.plan === 'golem')));
  // (a rival in a bout - coop/versus.js - is moved as a foe on its feet is: combat.js C.unmoved)
  const fixed = (e) => !e.rival && !!(e.custom || e.ordeal || e.burrowed || (e.def && e.def.speed === 0));
  // where it stands (one body of many, a guardian's or a great foe's, may be up in the air: the floor under the whole of it)
  const feet = (e) => { const b = e.boss && BS.ownerOf(e), q = (b && b.pos) || e.pos; if (!e.boss) return e.pos; const f = floorAt(q.x, q.y + 0.5, q.z); return V(q.x, f === null ? q.y : f, q.z); };
  // on the ground c lies on (one in the air over it counts), nothing of a shrine's veil between
  const inIt = (e, c) => !e.ally && (Math.abs(e.pos.y - c.y) <= 3 || !!(e.def && e.def.flyer)) && !(G.Shrine && G.Shrine.cut(c, e.pos));

  // ---------------- shapes and materials: made once, for good ----------------
  const GE = {}, MT = {}, pool = {};
  const geo = (k, f) => GE[k] || (GE[k] = f());
  const take = (k, f) => { const o = (pool[k] || (pool[k] = [])).pop() || f(); o.visible = true; return put(o); };
  const give = (k, o) => { drop(o); pool[k].push(o); };
  const jag = (g, a, seed) => {   // (each corner of it moved a little, the same way every time, corners that meet moved together)
    const q = g.attributes.position, h = (x, y, z, i) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + i * 53.3 + seed) * 43758.5453; return s - Math.floor(s) - 0.5; };
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = [x, y, z].map((v) => Math.round(v * 100) / 100 + 0); q.setXYZ(i, x + h(...k, 1) * a, y + h(...k, 2) * a * 0.6, z + h(...k, 3) * a); }
    g.computeVertexNormals(); return g;
  };
  const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
  // (a broken slab of the floor, lying flat; a pillar of rock, its foot at the origin, its head broken off at y = 1; a lump of earth, a metre across)
  const slabG = () => geo('slab', () => jag(new THREE.BoxGeometry(1, 0.2, 0.8, 3, 1, 2), 0.17, 7));
  const crag = () => geo('crag', () => jag(lathe([[0.0005, 0], [0.6, 0], [0.55, 0.34], [0.5, 0.68], [0.41, 0.93], [0.2, 1.01], [0.0005, 0.97]], 7), 0.17, 5));
  const clodG = () => geo('clod', () => jag(new THREE.DodecahedronGeometry(0.5, 0), 0.2, 9));
  // (one pillar of frost: thin, its head blunt; a crystal of ice, its foot at the origin)
  const needleG = () => geo('needle', () => lathe([[0.0005, 0], [0.5, 0], [0.46, 0.72], [0.28, 0.95], [0.0005, 1]], 5));
  const crystalG = () => geo('crystal', () => jag(lathe([[0.0005, 0], [0.85, 0], [1, 0.22], [0.9, 0.6], [0.0005, 1]], 6), 0.1, 3));
  // (a broken plate of ice, flat, its edge of seven uneven corners, a metre across)
  const plateG = () => geo('plate', () => { const g = new THREE.CylinderGeometry(0.5, 0.53, 0.12, 7, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), a = Math.atan2(z, x), k = Math.hypot(x, z) < 0.01 ? 1 : 0.86 + 0.26 * Math.sin(a * 2.3 + 1.1) * Math.cos(a * 1.7); q.setXYZ(i, x * k, q.getY(i) + 0.06, z * k); } g.computeVertexNormals(); return g; });
  const mat = (k) => MT[k] || (MT[k] = (() => {
    const X = G.GFX, rk = X && X.tex ? X.tex('rock') : null;
    if (k === 'ice') return new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x0b1216, roughness: 0.14, metalness: 0, flatShading: true, transparent: true, opacity: 0.84 });
    if (k === 'hot') return new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    if (k === 'bone') return new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0 });
    return new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.95, metalness: 0, flatShading: true }, rk ? { normalMap: rk.normalMap } : {}));
  })());
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.raycast = () => {}; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o; };
  const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Euler();
  const GONE = new THREE.Matrix4().makeScale(1e-5, 1e-5, 1e-5);
  const lay = (me, i, p, q, x, y, z) => me.setMatrixAt(i, _m.compose(p, q, _s.set(Math.max(1e-5, x), Math.max(1e-5, y), Math.max(1e-5, z))));
  // a set of n of one thing, all out of sight, each in a colour of its own; free(o) when it is done with
  const many = (g, m, n, col) => { const o = put(inst(g, m, n)); for (let i = 0; i < n; i++) { o.setMatrixAt(i, GONE); o.setColorAt(i, _c.set(col(i))); } return o; };
  const free = (o) => { drop(o); o.dispose(); };
  const STONE = [0x6c6458, 0x5a5349, 0x7a7164, 0x4c463d, 0x645a4b], EARTH = [0x3c3024, 0x2f261d, 0x4a3b2c, 0x382f26];
  const oneOf = (L) => L[(Math.random() * L.length) | 0];
  const turn = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)));
  const anyWay = () => { const y = rnd(-1, 1), a = rnd(0, TAU), h = Math.sqrt(1 - y * y); return V(Math.cos(a) * h, y, Math.sin(a) * h); };
  samples.push(() => { const g = new THREE.Group(); for (const [k, q] of [['rock', slabG()], ['ice', crystalG()], ['hot', clodG()], ['bone', clodG()]]) { const o = inst(q, mat(k), 1); o.setMatrixAt(0, _m.identity()); o.setColorAt(0, _c.set(0xffffff)); g.add(o); } return g; });

  // loose pieces thrown out: each { p, v, s: [x, y, z], c (its colour), q }. They fall, bounce once, lie still, and are gone at the end.
  // o: { life, floor (its height, null: none) }
  function scatter(g, m, list, o) {
    if (!list.length) return;
    const me = put(inst(g, m, list.length)); let t = 0;
    list.forEach((q, i) => { q.q = q.q || turn(); q.ax = anyWay(); q.w = rnd(5, 17); q.T = o.life * rnd(0.7, 1); me.setColorAt(i, _c.set(q.c)); });
    live.push({
      update(dt) {
        t += dt;
        for (let i = 0; i < list.length; i++) {
          const q = list[i];
          if (!q.still) {
            q.v.y -= 15 * dt; q.p.addScaledVector(q.v, dt); q.q.premultiply(_q.setFromAxisAngle(q.ax, q.w * dt));
            if (o.floor !== null && q.v.y < 0 && q.p.y < o.floor + 0.03) { q.p.y = o.floor + 0.03; if (q.b || q.v.y > -2.5) q.still = true; else { q.b = true; q.v.y *= -0.3; q.v.x *= 0.45; q.v.z *= 0.45; q.w *= 0.5; } }
          }
          const k = clamp((q.T - t) / 0.3, 0, 1); lay(me, i, q.p, q.q, q.s[0] * k, q.s[1] * k, q.s[2] * k);
        }
        me.instanceMatrix.needsUpdate = true;
        return t < o.life;
      },
      dispose() { free(me); },
    });
  }
  const chips = (n, at, sp, a, b, cols) => { const o = []; for (let i = 0; i < n; i++) { const d = anyWay(), k = rnd(a, b); o.push({ p: at.clone().addScaledVector(d, 0.12), v: d.multiplyScalar(rnd(0.5, 1) * sp).setY(Math.abs(d.y) * 0.7 + rnd(0.5, 3.5)), s: [k, k * rnd(0.6, 1), k * rnd(0.6, 1.2)], c: oneOf(cols) }); } return o; };

  // ---------------- what is done to a foe where it is moved ----------------
  // m: { k: 1 thrown up | 2 a guardian's walk slowed | 3 drawn to a place, a: [the foes' numbers] or [x, y, z, r], v: how fast, or how long }.
  // F.toHost is set by coop/client.js: true when the word was sent, so that nothing is to be done here
  F.toHost = null;
  const sent = (m) => !!(F.toHost && F.toHost(m));
  F.fromGuest = function (m, find) {
    const v = clamp(+m.v || 0, 0, 60);
    if (m.k === 3) { const [x, y, z, r] = m.a; if ([x, y, z, r].every(Number.isFinite)) drawIn(V(x, y, z), clamp(r, 0, 30), Math.min(v, 20), null); return; }
    for (const n of m.a.slice(0, 60)) { const e = find(n); if (!up(e)) continue; if (m.k === 1) { if (light(e)) toss(e, Math.min(v, 12)); } else if (m.k === 2 && e.boss) chill(e, v); }
  };
  // may it be thrown into the air: an ordinary foe on its feet
  const light = (e) => up(e) && e.hp > 0 && !C.unmoved(e) && !e.ally && !e.flyer && !fixed(e);
  // straight up at v m/s; it falls as anything does (enemies.js physics), its head stopping under what is over it
  function toss(e, v) {
    if (e._rep && sent({ k: 1, a: [e._nid], v })) return;
    if (e.tele) { G.fx.endTelegraph(e.tele); e.tele = null; }
    e.attackState = null; e.atk = 0; e.wind = 0; e.atkCd = Math.max(e.atkCd || 0, 1); e.vel.y = Math.max(e.vel.y, v); e.grounded = false;
  }
  // fn once it is down again (one that never left the ground - no room over it, or its machine has not said - at the end of T s)
  function whenDown(e, T, fn) {
    const area = G.game.area, y0 = e.pos.y, far = e._rep || e.rival; let t = 0, rose = false;
    A.flow((dt) => {
      if (G.game.area !== area || !up(e)) return false;
      t += dt; if (e.pos.y > y0 + 0.35) rose = true;
      const f = rose && far ? G.world.floorBelow(e.pos.x, e.pos.y + 0.3, e.pos.z) : 0;
      if (t < T && !(far ? rose && e.pos.y - f < 0.12 : t > 0.12 && e.grounded)) return true;
      fn(); return false;
    });
  }

  // ================================================================ 衝撃波 真空
  // VAC.t s after its (last) wave the air comes back: every foe the waves struck is drawn to VAC.near m before where you stood, for VAC.k of
  // the blow. Once a cast, 二重衝撃 or not
  const VAC = { t: 0.5, k: 0.5, near: 2.4 };
  F.VACUUM = VAC;
  // c: where you stood; f: the way; half: half the angle of its fan (all round: PI); dmg: the blow's; sm: what it does to a shield; late: its
  // second wave's delay. Returns what is told of each foe struck
  F.vacuum = function (c, f, r, half, dmg, sm, late) {
    const got = new Set(), area = G.game.area; f = V(f.x, 0, f.z).normalize();
    A.task(() => {
      if (G.game.area !== area) return;
      const L = [...got].filter(up); VX.vacuum(c, f, r, half, L.map(ref));
      for (const e of L) {
        const d = V(c.x - e.pos.x, 0, c.z - e.pos.z), l = d.length(), k = l - VAC.near - (e.radius || 0.5), o = { src: 'skill', sk: 'shockwave', proc: true, noMarker: true, shieldMul: sm };
        // (a shove dies away at 6 a second, enemies.js: this one ends where it should; a big foe comes half the way)
        if (k > 0.3) { o.knock = Math.min(72, k * 6.2); o.dir = d.divideScalar(l); if (!e._rep && !C.ccBoss(e)) { e.vel.x = 0; e.vel.z = 0; } }
        if (e.haul && o.knock) { o.knock = 0; e.haul(l - k, 24, c); }
        C.damageEnemy(e, dmg * VAC.k, o);
      }
    }, VAC.t + (late || 0), 'shockwave');
    return (e) => { got.add(e); };
  };
  // the grit of the floor and the dust the wave blew off drawn back in from its edge, thrown together where you stood
  VX.shared.push('vacuum');
  VX.vacuum = function (c, f, r, half, refs) {
    const N = G.fx.norm, n = low() ? 34 : 84, T = 0.3, fl = floors(c.y), a0 = Math.atan2(f.z, f.x), L = [], hub = V(c.x + f.x * (half > 3 ? 0 : 1.3), c.y, c.z + f.z * (half > 3 ? 0 : 1.3));
    for (let i = 0; i < n; i++) {
      const a = a0 + rnd(-half, half), d = r * Math.sqrt(rnd(0.1, 1)), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, y = fl(x, z); if (y === null) continue;
      const k = rnd(0.05, 0.16) * (Math.random() < 0.14 ? 1.9 : 1);
      L.push({ p: V(x, y + k * 0.4, z), x, z, y: y + k * 0.4, d: Math.hypot(hub.x - x, hub.z - z), end: rnd(0.4, 1.5), t0: 0.1 * (1 - d / r) + rnd(0, 0.05), T: T * rnd(0.8, 1.15), h: rnd(0.15, 0.75), q: turn(), ax: anyWay(), w: rnd(9, 26), s: [k, k * rnd(0.5, 1), k * rnd(0.6, 1.2)], v: null, life: rnd(0.9, 1.5) });
    }
    const me = many(clodG(), mat('rock'), Math.max(1, L.length), () => oneOf(STONE)); let t = 0, acc = 0, met = false;
    // (the wall of thin mist the pressure leaves, at the edge first)
    for (let i = 0, m = Math.round(r * half * 1.6); i < m; i++) { const a = a0 + (half > 3 ? i / m * TAU : (i / (m - 1) - 0.5) * 2 * half), x = c.x + Math.cos(a) * r * 0.94, z = c.z + Math.sin(a) * r * 0.94, v = r * 0.9 / T; N.spawn(x, c.y + rnd(0.2, 1.5), z, -Math.cos(a) * v, rnd(-0.2, 0.3), -Math.sin(a) * v, T * rnd(0.9, 1.1), 0.7, 1.7, 0.74, 0.73, 0.69, 0.2, 0, 0.1); }
    const foes = foesOf(refs);
    vacuumSnd(hub);
    live.push({
      update(dt) {
        t += dt; acc += dt * (t < T ? (low() ? 60 : 150) : 0);
        for (; acc > 1; acc--) {   // (thin lines of dust, low over the floor, quicker the nearer)
          const a = a0 + rnd(-half, half), d = r * rnd(0.3, 1), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, u = hub.x - x, w = hub.z - z, l = Math.hypot(u, w) || 1, v = rnd(16, 30), y = c.y + rnd(0.08, 1.3);
          if (Math.random() < 0.3) G.fx.tracer(V(x, y, z), V(x + u / l * Math.min(l, 2.6), y, z + w / l * Math.min(l, 2.6)), 0xbdb5a4, 0.012, 0.1);
          else N.spawn(x, y, z, u / l * v, rnd(-0.3, 0.8), w / l * v, Math.min(0.32, l / v), 0.16, 0.5, 0.52, 0.48, 0.41, 0.34, 0, 0.2);
        }
        for (let i = 0; i < L.length; i++) {
          const q = L[i], u = (t - q.t0) / q.T; q.q.premultiply(_q.setFromAxisAngle(q.ax, (q.v && q.still ? 0 : q.w) * dt * clamp(u, 0, 1)));
          if (u <= 0) { /* it lies there yet */ } else if (u < 1) { const k = Math.pow(u, 2.3) * Math.max(0, 1 - q.end / q.d); q.p.set(q.x + (hub.x - q.x) * k, q.y + q.h * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.5), q.z + (hub.z - q.z) * k); } else {
            if (!q.v) q.v = V((hub.x - q.x) / q.d * rnd(1, 5), rnd(1.5, 5), (hub.z - q.z) / q.d * rnd(1, 5));
            if (!q.still) { q.v.y -= 15 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < c.y + 0.04 && q.v.y < 0) { q.p.y = c.y + 0.04; if (q.b) q.still = true; else { q.b = true; q.v.multiplyScalar(0.4); q.v.y *= -0.7; } } }
          }
          const k = clamp((q.life - t) / 0.25, 0, 1); lay(me, i, q.p, q.q, q.s[0] * k, q.s[1] * k, q.s[2] * k);
        }
        me.instanceMatrix.needsUpdate = true;
        if (t < 0.45) for (const e of foes) if (up(e) && Math.random() < dt * 40) G.fx.dust(V(e.pos.x, e.pos.y + 0.08, e.pos.z), V(0, 0.3, 0), 0x8a8070, 1);
        if (!met && t >= T) {
          met = true; G.fx.dust(V(hub.x, c.y + 0.1, hub.z), UP, 0x8a8070, 9);
          for (let i = 0; i < 14; i++) { const a = rnd(0, TAU), d = rnd(0.2, 0.9); N.spawn(hub.x + Math.cos(a) * d, c.y + 0.2, hub.z + Math.sin(a) * d, -Math.cos(a) * 1.5, rnd(1.2, 3.6), -Math.sin(a) * 1.5, rnd(0.6, 1.1), 0.3, rnd(1.0, 1.7), 0.5, 0.46, 0.4, 0.3, 0.4, 2.2); }
          shake(hub, 0.2, 14);
        }
        return t < 1.55;
      },
      dispose() { free(me); },
    });
  };
  // (the air drawn in, higher and louder, cut off as it meets)
  const vacuumSnd = (pos) => G.sfx.make(pos, 0.95, 0.95, (s) => {
    s.nz({ buf: 'pink', f: [['bandpass', 260, 0.9, 2300, 0.31]], g: 1.0, a: 0.29, d: 0.05 }); s.nz({ f: [['bandpass', 900, 3, 4200, 0.31]], g: 0.3, a: 0.3, d: 0.03 }); s.tn({ type: 'triangle', f0: 60, f1: 150, fd: 0.3, g: 0.25, a: 0.28, d: 0.04 });
    const t = s.t + 0.31; s.nz({ t, buf: 'brown', f: [['lowpass', 520, 0.8, 90, 0.2]], g: 1.7, a: 0.001, d: 0.26 }); s.tn({ t, type: 'triangle', f0: 96, f1: 34, fd: 0.14, g: 0.9, a: 0.001, d: 0.26 });
    for (let i = 0; i < 9; i++) s.nz({ t: t + rnd(0, 0.3), f: [['bandpass', rnd(1400, 3600), 5]], g: 0.16, a: 0.0008, d: 0.018 });
  }, 0.4);

  // ================================================================ EMPバースト 焼き切り
  // FUS.k of the shield the burst broke (what was left of it as it was struck) goes to the foe's health, FUS.t s after: that share itself,
  // whatever your own damage is worth
  const FUS = { k: 0.3, t: 0.14 };
  F.FUSE = FUS;
  // the share of a thing taken as it is: what C.damageEnemy would add of yours is taken off beforehand
  function share(e, amt, sk) {
    const p = P(), s = p.stats, add = s.dmg + (e.boss ? s.bossDmg : 0) + (e.elite || e.boss ? s.eliteDmg : 0) + (G.Classes ? G.Classes.dmgAdd(p, p.pos.distanceTo(e.pos), 'buff') : 0);
    return C.damageEnemy(e, amt / Math.max(0.1, 1 + add), { src: 'buff', rk: 's:' + sk, fixed: true, armorPierce: true, noBuffs: true, proc: true, noSkOn: true, noMarker: true });
  }
  // (told of every foe the burst struck, with the shield it had before)
  F.fuse = function (e, sh) {
    if (!(sh > 0) || e.shield > 0 || !up(e)) return;
    const area = G.game.area; VX.fuse(ref(e));
    A.task(() => { if (G.game.area === area && up(e)) share(e, sh * FUS.k, 'emp'); }, FUS.t, 'emp');
  };
  // what held the shield up glows through, white to red, and is driven into the body; the body smokes
  VX.shared.push('fuse');
  let fuseT = -9; // (looked at both ways: a new run's clock starts again from 0)
  VX.fuse = function (e0) {
    const e = foeOf(e0); if (!e) return;
    const n = low() ? 12 : 26, R = Math.max(0.8, (e.radius || 0.5) * (E.shieldK || 1.6)), c = e.centerPos(), L = [], me = many(geo('wire', () => new THREE.BoxGeometry(1, 1, 1)), mat('hot'), n, () => 0xffffff); let t = 0, hit = false, puff = 0;
    for (let i = 0; i < n; i++) { const d = anyWay(), s = V().crossVectors(d, anyWay()).normalize(); L.push({ d, q0: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), s), q1: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d), l: rnd(0.14, 0.34) * R, w: rnd(0.008, 0.017), t0: rnd(0, 0.03) }); }
    G.fx.arcsOn(c, R * 0.7, (e.height || 1.8) * 0.6, 4);
    if (Math.abs(G.game.time - fuseT) > 0.07) { fuseT = G.game.time; fuseSnd(c); }
    live.push({
      update(dt) {
        t += dt; if (up(e)) c.copy(e.centerPos());
        for (let i = 0; i < n; i++) {
          const q = L[i], u = clamp((t - q.t0 - 0.045) / 0.085, 0, 1), k = R * (1 - 0.72 * u * u), h = clamp(1.15 - t * 2.6, 0, 1), out = clamp((0.36 - t) / 0.18, 0, 1);
          _d.copy(c).addScaledVector(q.d, k); _q.copy(q.q0).slerp(q.q1, smooth(0, 0.5, u)); lay(me, i, _d, _q, q.w * out, q.w * out, q.l * (1 + 0.5 * u) * out);
          me.setColorAt(i, _c.setRGB(0.25 + 3.2 * Math.sqrt(h), 0.05 + 2.1 * h * h, 0.02 + 1.6 * Math.pow(h, 5)));
        }
        me.instanceMatrix.needsUpdate = true; me.instanceColor.needsUpdate = true;
        if (!hit && t >= 0.13) {
          hit = true; G.fx.flash(c, 0xffc070, 26, 0.12, 7);
          for (let i = 0; i < 5; i++) { const d = L[i].d; G.fx.sparks(V(c.x + d.x * R * 0.4, c.y + d.y * R * 0.6, c.z + d.z * R * 0.4), d, 7, 0xffb868, 6); }
        }
        if (hit && t < 1.15) {
          puff += dt * (up(e) ? 15 : 6);
          for (; puff > 1; puff--) { const a = rnd(0, TAU), q = (e.radius || 0.5) * 0.6, x = c.x + Math.cos(a) * q, y = c.y + rnd(-0.4, 0.5) * (e.height || 1.8) * 0.6, z = c.z + Math.sin(a) * q; G.fx.norm.spawn(x, y, z, rnd(-0.15, 0.15), rnd(0.5, 1.1), rnd(-0.15, 0.15), rnd(0.7, 1.2), 0.08, rnd(0.4, 0.8), 0.07, 0.065, 0.06, 0.5, -0.3, 1); if (Math.random() < 0.3) G.fx.sparks(V(x, y, z), null, 3, 0xff9a40, 3); }
        }
        return t < 1.15;
      },
      dispose() { free(me); },
    });
  };
  // (a crack, the wires burning through one after another, a hiss)
  const fuseSnd = (pos) => G.sfx.make(pos, 0.9, 0.8, (s) => {
    s.nz({ f: [['highpass', 2400, 0.8]], g: 0.7, a: 0.0006, d: 0.03 });
    for (let i = 0; i < 11; i++) { const t = s.t + 0.02 + i * 0.012 + rnd(0, 0.006); s.nz({ t, f: [['bandpass', rnd(2200, 5200), 3]], g: 0.4, a: 0.0005, d: 0.012 }); }
    const t = s.t + 0.13; s.nz({ t, buf: 'brown', f: [['lowpass', 700, 0.8, 140, 0.12]], g: 1.4, a: 0.001, d: 0.16 }); s.tn({ t, type: 'sawtooth', f0: 118, f1: 52, fd: 0.1, g: 0.35, a: 0.001, d: 0.13 }); s.nz({ t, f: [['bandpass', 3600, 0.9, 5400, 0.6]], g: 0.3, a: 0.01, d: 0.6 });
  }, 0.3);

  // ================================================================ 寒波 霜柱
  // A foe that this burst froze and that falls while it is still frozen (broken in its ice, too) freezes all within HOR.r m of it, as the
  // burst would. Those do not pass it on
  const HOR = { r: 3, t: 0.08 };
  F.HOAR = HOR;
  F.hoar = (frz) => (e) => { if (up(e) && e.hp > 0 && e.st.frozen > 0) e._hoar = { t: G.game.time + e.st.frozen + 0.1, frz }; };
  const ke0 = C.killEnemy;
  C.killEnemy = function (e, info) {
    const h = e && e.alive ? e._hoar : null, on = h && G.game.time <= h.t && !(info && info.src === 'clear') && (e._rep || e.st.frozen > 0 || (info && info.rx === 'shatter')), at = on ? e.pos.clone() : null, mid = on ? e.centerPos() : null;
    const r = ke0.apply(this, arguments);
    if (on && !e.alive) { const area = G.game.area; e._hoar = null; A.task(() => { if (G.game.area === area) freezeAll(at, mid, h.frz); }, HOR.t, 'frostnova'); }
    return r;
  };
  // water and ice, one after the other, until they meet on it (what it carries already may spend one of them)
  function freeze(e, frz) { for (let k = 0; k < 3 && up(e) && e.hp > 0; k++) if (G.Elem.give(e, G.Elem.auraOf(e) === 'water' ? 'ice' : 'water', { frz }) === 'freeze') return true; return false; }
  function freezeAll(at, mid, frz) {
    const L = E.inRadius(mid, HOR.r).filter((e) => up(e) && inIt(e, at)); for (const e of L) freeze(e, frz);
    const f = floorAt(at.x, at.y + 0.5, at.z); VX.hoar(V(at.x, f === null ? at.y : f, at.z), L.filter(up).map(ref), HOR.r);
  }
  // the ground over HOR.r m lifts on pillars of frost, thin and close together, crumbs of earth on their heads; rows of taller ones run to each
  // foe it took and stand up round his feet
  VX.shared.push('hoar');
  VX.hoar = function (at, refs, r) {
    const n = low() ? 120 : 352, T = 2.1, fl = floors(at.y), L = [], B = [], add = (x, z, h, t0, lean) => {
      const y = fl(x, z); if (y === null) return; const k = lean || 0.12;
      L.push({ p: V(x, y - 0.02, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-k, k), rnd(0, 6.28), rnd(-k, k))), h, w: rnd(0.028, 0.05) * (0.7 + h), t0, top: Math.random() < 0.2 ? rnd(0.025, 0.06) : 0, qt: turn(), c: oneOf([0xe8eff3, 0xd2dfe6, 0xc2d2dc]) });
    };
    // (in tufts, as it grows)
    for (let i = 0; i < n / 8; i++) { const a = rnd(0, TAU), d = r * Math.sqrt(Math.random()), x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, h = (0.09 + 0.24 * (1 - d / r)) * rnd(0.7, 1.35); for (let k = 0; k < 8; k++) add(x + rnd(-0.12, 0.12), z + rnd(-0.12, 0.12), h * rnd(0.7, 1.15), 0.02 + d / r * 0.17 + rnd(0, 0.03)); }
    for (const e of foesOf(refs).slice(0, low() ? 5 : 10)) {
      const u = e.pos.x - at.x, w = e.pos.z - at.z, l = Math.hypot(u, w) || 1, R = Math.min(1.6, (e.radius || 0.5) + 0.12);
      for (let d = 0.3; d < l; d += 0.17) for (const s of [-1, 1]) add(at.x + u / l * d - w / l * s * rnd(0.03, 0.16), at.z + w / l * d + u / l * s * rnd(0.03, 0.16), rnd(0.18, 0.4) * (0.7 + 0.5 * d / l), 0.03 + d / Math.max(l, 0.1) * 0.14, 0.2);
      if (e.flyer && !e.boss) { G.fx.iceBurst(e.centerPos(), 8, 2, 0.8); continue; }
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU + rnd(-0.2, 0.2), x = e.pos.x + Math.cos(a) * R, z = e.pos.z + Math.sin(a) * R, y = fl(x, z); if (y === null) continue;
        const h = rnd(0.4, 0.95) * Math.min(1.5, (e.height || 1.8) / 1.8), out = V(Math.cos(a) * rnd(0.1, 0.45), 1, Math.sin(a) * rnd(0.1, 0.45)).normalize();
        B.push({ p: V(x, y - 0.04, z), q: new THREE.Quaternion().setFromUnitVectors(UP, out).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6.28))), h, w: h * rnd(0.13, 0.19), t0: 0.15 + rnd(0, 0.07), c: oneOf([0xcfdde6, 0xb8ccd8]) });
      }
    }
    if (!L.length) return;
    const me = many(needleG(), mat('ice'), L.length, (i) => L[i].c), tops = L.filter((q) => q.top), cap = many(clodG(), mat('rock'), Math.max(1, tops.length), () => oneOf(EARTH)), big = B.length ? many(crystalG(), mat('ice'), B.length, (i) => B[i].c) : null; let t = 0, still = false, fell = false; tops.forEach((q, i) => { q.i = i; });
    VX.area(at, r, 'frost', T, { grow: 0.2, fadeIn: 0.08 }); hoarSnd(at);
    for (let i = 0; i < 12; i++) { const a = rnd(0, TAU), v = rnd(1.5, 4); G.fx.norm.spawn(at.x, at.y + 0.15, at.z, Math.cos(a) * v, rnd(0, 0.4), Math.sin(a) * v, rnd(1, 1.7), 0.4, rnd(1.1, 1.8), 0.78, 0.82, 0.86, 0.24, 0.04, 1.4); }
    live.push({
      update(dt) {
        t += dt; const go = smooth(T - 0.55, T, t);
        if (!(still && go <= 0)) {
          for (let i = 0; i < L.length; i++) {
            const q = L[i], u = clamp((t - q.t0) / 0.13, 0, 1), g = u * (2 - u) * clamp(1.25 - go * 1.6 - (i % 7) * 0.04 * go, 0, 1); lay(me, i, q.p, q.q, q.w * (0.5 + 0.5 * g), q.h * g, q.w * (0.5 + 0.5 * g));
            if (q.top) { _d.set(0, q.h * g + q.top * 0.2, 0).applyQuaternion(q.q).add(q.p); lay(cap, q.i, _d, q.qt, q.top * Math.min(1, g * 2), q.top * Math.min(1, g * 2), q.top * Math.min(1, g * 2)); }
          }
          B.forEach((q, i) => { const u = clamp((t - q.t0) / 0.12, 0, 1), g = u * (2 - u) * (1 - go); lay(big, i, q.p, q.q, q.w * (0.5 + 0.5 * g) * (g > 0 ? 1 : 0), q.h * g, q.w * (0.5 + 0.5 * g) * (g > 0 ? 1 : 0)); });
          me.instanceMatrix.needsUpdate = cap.instanceMatrix.needsUpdate = true; if (big) big.instanceMatrix.needsUpdate = true;
          still = t > 0.5;
        }
        if (!fell && go > 0) { fell = true; for (let i = 0; i < 10; i++) { const q = L[(Math.random() * L.length) | 0]; G.fx.iceBurst(V(q.p.x, q.p.y + q.h * 0.6, q.p.z), 3, 1.2, 0.6); } }
        if (go <= 0 && Math.random() < dt * 10) { const a = rnd(0, TAU), d = rnd(0, r); G.fx.norm.spawn(at.x + Math.cos(a) * d, at.y + 0.2, at.z + Math.sin(a) * d, rnd(-0.15, 0.15), 0.04, rnd(-0.15, 0.15), 1.7, 0.4, 1.3, 0.78, 0.82, 0.86, 0.16, 0.02, 0.5); }
        return t < T;
      },
      dispose() { free(me); free(cap); if (big) free(big); },
    });
  };
  // (it runs out through the ground: many small cracks, closer and closer, then the creak of it standing)
  const hoarSnd = (pos) => G.sfx.make(pos, 1.1, 0.8, (s) => {
    s.nz({ f: [['bandpass', 1900, 1, 5600, 0.2]], g: 0.55, a: 0.02, d: 0.2 }); s.nz({ buf: 'brown', f: [['lowpass', 420, 0.8]], g: 0.8, a: 0.004, d: 0.16 });
    for (let i = 0; i < 26; i++) { const t = s.t + 0.26 * Math.pow(i / 26, 0.7) + rnd(0, 0.01); s.nz({ t, f: [['bandpass', rnd(2600, 6800), 5]], g: 0.3, a: 0.0005, d: 0.01 }); if (i % 3 === 0) s.tn({ t, f0: rnd(1900, 4800), g: 0.045, a: 0.0008, d: rnd(0.04, 0.12) }); }
    for (let i = 0; i < 4; i++) s.tn({ t: s.t + 0.34 + i * rnd(0.09, 0.16), type: 'triangle', f0: rnd(500, 900), f1: rnd(300, 420), fd: 0.05, g: 0.1, a: 0.001, d: 0.07 });
  }, 0.35);

  // ================================================================ 魂の収穫 名指し
  // An elite with NAM.hp of its health or less is taken as well, and the great ones of the elite areas (hunt.js) - never a hall's guardian.
  // (The skill itself takes no elite at all: the ordinary foes alone, at its own share, abilities.js.)
  const NAM = { hp: 0.15 };
  F.NAMED = NAM;
  F.canName = (e) => !!(up(e) && !e.ally && e.elite && !C.ccBoss(e) && e.hp > 0 && e.hp <= e.maxHp * NAM.hp);
  // returns how many
  F.named = function (r) {
    let n = 0; const at = P().chestPos();
    for (const e of E.inRadius(P().pos, r)) {
      if (!F.canName(e)) continue;
      const hp = e.hp, c = e.centerPos();
      // (whatever its body takes off a blow there: this one ends it)
      if (!(C.damageEnemy(e, e.hp + (e.shield || 0) + 1, { src: 'skill', sk: 'harvest', fixed: true, forceExecute: true, silent: true }) > 0)) continue;
      G.fx.dmgNum(c, Math.max(1, Math.round(hp)), 'crit'); VX.reap(ref(e), at); n++;
    }
    return n;
  };
  // out of a dark smoke behind it and over it a scythe's blade as wide as the foe comes down round its neck, and is drawn toward the one who
  // called it (leaning, so that he sees the flat of it)
  VX.shared.push('reap');
  const bladeG = () => geo('blade', () => {
    const sh = new THREE.Shape(), n = 24, a0 = -1.2, a1 = 1.35;
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a), Math.sin(a)); }
    for (let i = n - 1; i >= 0; i--) { const u = i / n, a = a0 + (a1 - a0) * u, R = 1 - 0.27 * Math.pow(1 - u, 0.62) + 0.012 * Math.sin(i * 2.7) * (1 - u); sh.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -0.006); g.rotateX(-Math.PI / 2); return g;   // (it lies flat: its middle to +x, its hollow round the origin)
  });
  // (the shaft: from the blade's root out and up, a collar of iron at its foot)
  const shaftG = () => geo('shaft', () => { const g = lathe([[0.0005, -0.06], [0.05, -0.05], [0.052, 0.1], [0.03, 0.12], [0.026, 0.6], [0.03, 1.1], [0.024, 1.9], [0.0005, 1.95]], 8), r = V(Math.cos(-1.2), 0, -Math.sin(-1.2)); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, V(r.x * 0.72, 0.7, r.z * 0.72).normalize())); g.translate(r.x * 0.88, 0, r.z * 0.88); return g; });
  const scythe = () => {
    const X = G.GFX, t = X && X.itemTex ? X.itemTex('castIron') : null, g = new THREE.Group();
    const st = MT.steel || (MT.steel = new THREE.MeshStandardMaterial(Object.assign({ color: 0x8a8c90, emissive: 0x07080a, roughness: 0.36, metalness: 0.6 }, t ? { map: t.map, normalMap: t.normalMap } : {}))), wd = MT.wood || (MT.wood = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.85 }));
    g.add(new THREE.Mesh(bladeG(), st), new THREE.Mesh(shaftG(), wd)); g.traverse((m) => { m.raycast = () => {}; m.frustumCulled = false; m.castShadow = true; }); return g;
  };
  samples.push(scythe);
  VX.reap = function (e0, from) {
    const e = foeOf(e0); if (!e) return;
    const h = e.height || 1.8, S = clamp((e.radius || 0.5) * 1.7 + 0.65, 1.3, 3.6), c = e.boss ? e.centerPos().clone() : V(e.pos.x, e.pos.y + h * (e.flyer ? 0.5 : 0.8), e.pos.z), f = V(from.x - c.x, 0, from.z - c.z), N = G.fx.norm; if (f.lengthSq() < 0.01) f.set(0, 0, 1); f.normalize();
    const g = take('scythe', scythe), y = UP.clone().addScaledVector(V(-f.z, 0, f.x), 0.34).addScaledVector(f, 0.75).normalize(), x = f.clone().negate(), z = V().crossVectors(x, y).normalize(), T0 = 0.11, T1 = 0.2; x.crossVectors(y, z); const way = x.clone().negate(), back = c.clone().addScaledVector(way, -S * 0.8);
    g.quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z)); g.scale.setScalar(1e-4); let t = 0, cut = false, acc = 0;
    const soot = (p, n, k) => { for (let i = 0; i < n; i++) N.spawn(p.x + rnd(-0.7, 0.7) * S * k, p.y + rnd(-0.4, 0.5) * S * k, p.z + rnd(-0.7, 0.7) * S * k, rnd(-0.6, 0.6), rnd(-0.2, 0.7), rnd(-0.6, 0.6), rnd(0.5, 1.0), 0.4 * S, rnd(0.9, 1.5) * S, 0.045, 0.043, 0.047, 0.55, -0.15, 1.5); };
    soot(back, low() ? 8 : 16, 1); reapSnd(c);
    live.push({
      update(dt) {
        t += dt; const o = t < T0 ? 0.12 * smooth(0, T0, t) : t < T1 ? 0.12 + 1.45 * Math.pow((t - T0) / (T1 - T0), 1.7) : 1.57 + 0.5 * (1 - Math.exp(-(t - T1) * 9)), k = S * (0.3 + 0.7 * smooth(0, 0.06, t)) * (1 - 0.85 * smooth(0.32, 0.46, t));
        g.position.copy(c).addScaledVector(way, o * S); g.scale.setScalar(k);
        if (!cut && t >= T0 + 0.055) {
          cut = true; const d = V(f.x, 0.35, f.z); G.fx.blood(c, d, e.bloodColor, low() ? 14 : 30); G.fx.sparks(c, f, 12, 0xffe0b8, 8);
          G.fx.bladeSweep([-1, -0.5, 0, 0.5, 1].map((u) => c.clone().addScaledVector(z, u * S * 0.9).addScaledVector(way, S * (0.1 - 0.35 * u * u))), 0xc4ccd4, 0.09 * S, 0.22, 0.7, 0.07);
          shake(c, 0.28, 18);
        }
        if (t > 0.3 && t - dt <= 0.3) soot(g.position, low() ? 6 : 12, 0.8);
        // (what is taken from it goes to the one who took it: a dark breath, low and straight)
        if (cut && t < 0.75) { acc += dt * (low() ? 40 : 90); for (; acc > 1; acc--) { const T = rnd(0.45, 0.6), a = V(c.x + rnd(-0.25, 0.25), c.y - rnd(0, 0.5) * h * 0.5, c.z + rnd(-0.25, 0.25)); N.spawn(a.x, a.y, a.z, (from.x - a.x) / T, (from.y - 0.3 - a.y) / T, (from.z - a.z) / T, T, 0.3, 0.1, 0.05, 0.05, 0.06, 0.6, 0, 0); } }
        return t < 0.8;
      },
      dispose() { give('scythe', g); },
    });
  };
  // (the blade drawn out, a breath, then through; an old bell struck once under it)
  const reapSnd = (pos) => G.sfx.make(pos, 1.9, 1.0, (s) => {
    s.nz({ f: [['bandpass', 5200, 6, 7600, 0.1]], g: 0.3, a: 0.05, d: 0.06 }); s.tn({ f0: 3150, f1: 3380, fd: 0.1, g: 0.05, a: 0.03, d: 0.16 });
    const t = s.t + 0.13; s.nz({ t, buf: 'pink', f: [['bandpass', 2600, 1.1, 420, 0.13]], g: 1.3, a: 0.012, d: 0.14 }); s.nz({ t: t + 0.04, f: [['lowpass', 1100, 0.8, 240, 0.1]], g: 1.2, a: 0.001, d: 0.13 }); s.nz({ t: t + 0.04, buf: 'brown', f: [['lowpass', 300, 0.9, 70, 0.3]], g: 1.6, a: 0.001, d: 0.3 });
    for (const [q, g, l] of [[82, 0.42, 1.6], [131, 0.2, 1.3], [197, 0.16, 1.1], [331, 0.08, 0.7], [523, 0.04, 0.5]]) s.tn({ t: t + 0.04, f0: s.vr(q, 0.004), g, a: 0.002, d: l });
  }, 0.55);

  // ================================================================ 地震 地盤沈下
  // every foe the shake struck walks SNK.k slower for SNK.t s (combat.js C.slowFor: never a hall's guardian)
  const SNK = { t: 5, k: 0.4 };
  F.SINK = SNK;
  // dur: how long the shake takes to run out. Returns what is told of each foe struck
  F.sink = function (dur) {
    const got = [], area = G.game.area;
    A.task(() => { if (G.game.area === area && got.length) VX.sunk(got.filter(up).map(ref), SNK.t); }, dur + 0.02, 'quake');
    return (e) => { if (!up(e) || !(e.hp > 0) || C.ccBoss(e)) return; C.slowFor(e, SNK.t, SNK.k); if (e.st.shellSlow > 0) got.push(e); };
  };
  // the floor gives way under each: its slabs break and tip in toward his feet, dark earth between them, and stay so; as he drags himself on,
  // more of it goes under every step
  VX.shared.push('sunk');
  VX.sunk = function (refs, T) {
    const foes = foesOf(refs).slice(0, low() ? 10 : 26), K = low() ? 5 : 8, W = low() ? 16 : 40, L = [], D = []; if (!foes.length) return;
    foes.forEach((e, j) => {
      const at0 = feet(e), fl = floors(at0.y), R = clamp((e.boss ? 0.9 : 1.25) * (e.radius || 0.5) + 0.55, 0.95, 2.6), t0 = rnd(0, 0.09), a0 = rnd(0, TAU);
      for (let i = 0; i < K; i++) {
        const a = a0 + i / K * TAU + rnd(-0.14, 0.14), d = R * rnd(0.6, 0.76), x = at0.x + Math.cos(a) * d, z = at0.z + Math.sin(a) * d, y = fl(x, z); if (y === null) continue;
        L.push({ p: V(x, y, z), q: new THREE.Quaternion().setFromEuler(_e.set(0, Math.atan2(Math.cos(a), Math.sin(a)) + rnd(-0.2, 0.2), 0)).multiply(new THREE.Quaternion().setFromEuler(_e.set(-rnd(0.24, 0.5), 0, rnd(-0.12, 0.12)))), s: [R * TAU / K * rnd(0.72, 0.95), rnd(0.5, 0.95), R * rnd(0.5, 0.68)], t0: t0 + rnd(0, 0.05), dn: rnd(0.03, 0.09), c: oneOf(STONE) });
        const b = a + 0.4, q = R * rnd(0.1, 0.42), y2 = fl(at0.x + Math.cos(b) * q, at0.z + Math.sin(b) * q); if (y2 !== null) D.push({ p: V(at0.x + Math.cos(b) * q, y2 - 0.02, at0.z + Math.sin(b) * q), q: turn(), s: rnd(0.16, 0.34), t0: t0 + 0.06 });
      }
      const f = fl(at0.x, at0.z); if (f !== null) { const q = V(at0.x, f + 0.02, at0.z); if (j < 14) G.fx.decal(q, UP, 'crack', R * 2.7, true); G.fx.dust(q, UP, 0x6e6252, low() ? 3 : 6); }
    });
    const me = many(slabG(), mat('rock'), L.length + W, (i) => (L[i] ? L[i].c : oneOf(STONE))), dk = many(clodG(), mat('rock'), Math.max(1, D.length), () => oneOf(EARTH)), step = [], at = foes.map((e) => { const q = feet(e); return { x: q.x, z: q.z }; }); let t = 0, w = 0, snd = 0, done = false;
    { const c = foes.reduce((a, e) => (P() && a && a.distanceTo(P().pos) < e.pos.distanceTo(P().pos) ? a : e.pos), null); sunkSnd(c.clone()); }
    live.push({
      update(dt) {
        t += dt; const go = smooth(T, T + 0.7, t), moving = t < 0.7 || go > 0;
        if (moving || !done) {
          L.forEach((q, i) => {
            const u = t - q.t0, j = u < 0 ? 0 : 0.16 * Math.exp(-u * 9) * Math.sin(Math.min(1, u / 0.05) * Math.PI / 2), k = u > 0 ? 1 : 0; _d.set(q.p.x, q.p.y + j * 1.4 - q.dn * smooth(0.08, 0.34, u) - 0.22 * go + rnd(-0.01, 0.01) * Math.exp(-Math.max(0, u) * 7), q.p.z);
            lay(me, i, _d, q.q, q.s[0] * k, q.s[1] * k, q.s[2] * k);
          });
          D.forEach((q, i) => { const k = q.s * smooth(0, 0.12, t - q.t0) * (1 - go); lay(dk, i, q.p, q.q, k, k * 0.5, k); });
          done = !moving; dk.instanceMatrix.needsUpdate = true; me.instanceMatrix.needsUpdate = true;
        }
        snd -= dt;
        if (t < T) foes.forEach((e, i) => {
          if (!up(e) || !(e.st.shellSlow > 0) || (e.flyer && !e.boss)) return;
          const a = at[i], q0 = e.boss ? (BS.ownerOf(e) || e).pos : e.pos, u = q0.x - a.x, v = q0.z - a.z, l = Math.hypot(u, v); if (l < 0.62) return;
          a.x = q0.x; a.z = q0.z; const f = floorAt(q0.x, q0.y + 0.5, q0.z); if (f === null || !near(q0, 45)) return;
          const s = (w & 1 ? 1 : -1) * 0.2, x = q0.x - v / l * s, z = q0.z + u / l * s, R = clamp((e.radius || 0.5), 0.4, 1.4);
          for (const b of [0, 1]) step[w++ % W] = { p: V(x + rnd(-0.12, 0.12), f, z + rnd(-0.12, 0.12)), q: new THREE.Quaternion().setFromEuler(_e.set(rnd(0.2, 0.55) * (b ? 1 : -1), rnd(0, 6.28), rnd(-0.2, 0.2))), s: R * rnd(0.55, 0.85), t: 0 };
          G.fx.dust(V(x, f + 0.05, z), UP, 0x6e6252, 2);
          if (snd <= 0) { snd = 0.22; G.sfx.make(V(x, f, z), 0.3, 0.4, (q) => { q.nz({ buf: 'brown', f: [['lowpass', 460, 0.8, 130, 0.12]], g: 1.2, a: 0.004, d: 0.16 }); q.nz({ t: q.t + 0.03, f: [['bandpass', q.vr(1500, 0.3), 2]], g: 0.2, a: 0.004, d: 0.07 }); }, 0.25); }
        });
        let any = false;
        step.forEach((q, i) => { if (!q || q.t > 1.5) return; any = true; q.t += dt; const k = q.s * (1 - smooth(0.9, 1.45, q.t)) * (q.t < 1.45 ? 1 : 0); _d.set(q.p.x, q.p.y + 0.13 * Math.exp(-q.t * 10) - 0.05 * smooth(0, 0.3, q.t), q.p.z); lay(me, L.length + i, _d, q.q, k, k * 0.7, k * 0.8); });
        if (any) me.instanceMatrix.needsUpdate = true;
        return t < T + 1.6 && (t < T + 0.75 || any);
      },
      dispose() { free(me); free(dk); },
    });
  };
  // (a deep drop, the slabs grinding down against one another, the last stones after them)
  const sunkSnd = (pos) => G.sfx.make(pos, 1.6, 1.0, (s) => {
    s.nz({ buf: 'brown', f: [['lowpass', 260, 0.9, 60, 0.7]], g: 2.0, a: 0.01, d: 0.8 }); s.tn({ type: 'triangle', f0: 66, f1: 27, fd: 0.45, g: 0.9, a: 0.004, d: 0.6 });
    s.nz({ t: s.t + 0.06, buf: 'pink', f: [['bandpass', 520, 1.4, 260, 0.5]], g: 0.9, a: 0.05, d: 0.55 });
    for (let i = 0; i < 16; i++) { const t = s.t + 0.05 + Math.pow(Math.random(), 1.5) * 1.1; s.nz({ t, f: [['bandpass', rnd(500, 1900), 3]], g: 0.35 * (1.1 - (t - s.t) / 1.3), a: 0.001, d: rnd(0.02, 0.05) }); }
  }, 0.4);

  // ================================================================ 地割れ せり上がり
  // an ordinary foe the blow struck is thrown straight up (HEV.v m/s: some 2.3 m; a big one HEV.big), and struck for HEV.k of the blow as it
  // comes down. One that flies, or is fixed where it is, is not thrown, and so not struck again
  const HEV = { v: 10, big: 7, k: 0.5 };
  F.HEAVE = HEV;
  F.heave = (dmg) => (e) => {
    if (!light(e) || e._hvT > G.game.time) return;
    const big = heavy(e), area = G.game.area, f = floorAt(e.pos.x, e.pos.y + 0.5, e.pos.z); e._hvT = G.game.time + 1;
    VX.heave(V(e.pos.x, f === null ? e.pos.y : f, e.pos.z), e.radius || 0.5, big);
    toss(e, big ? HEV.big : HEV.v);
    whenDown(e, e._rep || e.rival ? 1.5 : 2.5, () => {
      if (G.game.area !== area) return;
      const y = floorAt(e.pos.x, e.pos.y + 0.5, e.pos.z); if (y !== null) VX.heaveLand(V(e.pos.x, y, e.pos.z), e.radius || 0.5, big);
      C.damageEnemy(e, dmg * HEV.k, { src: 'skill', sk: 'groundpound', proc: true, noMarker: true });
    });
  };
  // a pillar of the rock under the floor driven up beneath him: one thick, others leaning out round it, the slabs of the floor carried up on
  // their heads and tipped off. It sinks and falls to pieces before he is down
  VX.shared.push('heave', 'heaveLand');
  const HN = 7, HS = 5;   // (its pillars, its slabs)
  const heaveSet = () => { const g = new THREE.Group(), a = inst(crag(), mat('rock'), HN), b = inst(slabG(), mat('rock'), HS); a.castShadow = b.castShadow = true; g.add(a, b); g.userData = { a, b }; for (const [o, n] of [[a, HN], [b, HS]]) for (let i = 0; i < n; i++) { o.setMatrixAt(i, GONE); o.setColorAt(i, _c.set(STONE[i % STONE.length])); } return g; };
  let heaveT = -9, landT = -9;
  VX.heave = function (at, radius, big) {
    const R = clamp(radius * 1.25 + 0.25, 0.7, 2), H = big ? 1.05 : 1.45, set = take('heave', heaveSet), { a, b } = set.userData, L = [], S = []; let t = 0;
    for (const [o, n] of [[a, HN], [b, HS]]) for (let i = 0; i < n; i++) o.setMatrixAt(i, GONE);
    for (let i = 0; i < HN; i++) {
      const w = i ? (i - 1) / (HN - 1) * TAU + rnd(-0.25, 0.25) : 0, d = i ? R * rnd(0.62, 0.95) : 0, o = V(Math.cos(w), 0, Math.sin(w));
      L.push({ p: V(at.x + o.x * d, at.y, at.z + o.z * d), q: new THREE.Quaternion().setFromUnitVectors(UP, V(o.x * (i ? rnd(0.25, 0.55) : 0.06), 1, o.z * (i ? rnd(0.25, 0.55) : 0)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6.28))), h: H * (i ? rnd(0.4, 0.78) : 1), w: R * (i ? rnd(0.42, 0.62) : 0.95), t0: i ? rnd(0, 0.035) : 0, dn: rnd(0.34, 0.5) });
    }
    for (let i = 0; i < HS; i++) { const w = i / HS * TAU + rnd(-0.3, 0.3), v = rnd(1.6, 3.6), k = R * rnd(0.45, 0.8); S.push({ p: V(at.x + Math.cos(w) * R * 0.45, at.y + 0.1, at.z + Math.sin(w) * R * 0.45), v: V(Math.cos(w) * v, rnd(4.5, 7.5), Math.sin(w) * v), q: new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6.28)), ax: V(-Math.sin(w), rnd(-0.2, 0.2), Math.cos(w)).normalize(), w: -rnd(4, 9), s: [k, rnd(0.6, 1), k * rnd(0.7, 1)] }); }
    G.fx.dust(V(at.x, at.y + 0.1, at.z), UP, 0x7a6c58, low() ? 5 : 11); { const w = G.world.mats; if (w) G.fx.debris(V(at.x, at.y + 0.3, at.z), w.rock || w.floor, low() ? 3 : 7, 0.1, 6); } G.fx.decal(V(at.x, at.y + 0.02, at.z), UP, 'crack', R * 3.2, true);
    if (Math.abs(G.game.time - heaveT) > 0.05) { heaveT = G.game.time; heaveSnd(at, big); shake(at, 0.25, 12); }
    live.push({
      update(dt) {
        t += dt; const go = 1 - smooth(1.35, 1.68, t);
        L.forEach((q, i) => {
          const u = clamp((t - q.t0) / 0.075, 0, 1), g = u * (1.9 - 0.9 * u) * (1 - 0.94 * smooth(q.dn, q.dn + 0.36, t)), w = u > 0 ? q.w * go : 0; lay(a, i, q.p, q.q, w, q.h * g * go, w);
          if (t > q.dn && t < q.dn + 0.36 && Math.random() < dt * 9) { _d.set(0, q.h * g, 0).applyQuaternion(q.q).add(q.p); G.fx.norm.spawn(_d.x, _d.y, _d.z, rnd(-0.5, 0.5), rnd(0, 0.5), rnd(-0.5, 0.5), rnd(0.5, 0.9), 0.2, rnd(0.6, 1), 0.44, 0.39, 0.32, 0.35, 0.6, 1.5); }
        });
        S.forEach((q, i) => {
          if (!q.still) { q.v.y -= 17 * dt; q.p.addScaledVector(q.v, dt); q.q.premultiply(_q.setFromAxisAngle(q.ax, q.w * dt)); if (q.v.y < 0 && q.p.y < at.y + 0.07) { q.p.y = at.y + 0.07; if (q.b) q.still = true; else { q.b = true; q.v.multiplyScalar(0.35); q.v.y *= -0.8; q.w *= 0.3; G.fx.dust(V(q.p.x, at.y + 0.05, q.p.z), UP, 0x7a6c58, 1); } } }
          const k = 1 - smooth(1.25, 1.65, t); lay(b, i, q.p, q.q, q.s[0] * k, q.s[1] * k, q.s[2] * k);
        });
        a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
        return t < 1.7;
      },
      dispose() { give('heave', set); },
    });
  };
  samples.push(() => { const g = heaveSet(); g.userData.a.setMatrixAt(0, _m.identity()); g.userData.b.setMatrixAt(0, _m.identity()); return g; });
  // he comes down on what is left of it
  VX.heaveLand = function (at, radius, big) {
    const R = clamp(radius * 1.25 + 0.25, 0.7, 2), n = low() ? 6 : 14, L = chips(n, V(at.x, at.y + 0.15, at.z), big ? 5.5 : 4.2, 0.06, big ? 0.22 : 0.17, STONE);
    for (const q of L) { q.p.x += rnd(-0.6, 0.6) * R; q.p.z += rnd(-0.6, 0.6) * R; }
    scatter(clodG(), mat('rock'), L, { life: 1.3, floor: at.y });
    G.fx.dust(V(at.x, at.y + 0.08, at.z), UP, 0x7a6c58, low() ? 5 : 10);
    for (let i = 0, m = low() ? 7 : 14; i < m; i++) { const a = i / m * TAU, v = rnd(2.6, 4.6); G.fx.norm.spawn(at.x + Math.cos(a) * R * 0.5, at.y + 0.12, at.z + Math.sin(a) * R * 0.5, Math.cos(a) * v, rnd(0.1, 0.6), Math.sin(a) * v, rnd(0.5, 0.9), 0.3, rnd(0.9, 1.4), 0.47, 0.42, 0.35, 0.36, 0.2, 3); }
    if (Math.abs(G.game.time - landT) > 0.05) { landT = G.game.time; shake(at, big ? 0.32 : 0.16, 11); landSnd(at, big); }
  };
  // (rock breaking through the floor; a body coming down on broken stone)
  const heaveSnd = (pos, big) => G.sfx.make(pos, 0.9, big ? 1.1 : 0.95, (s) => {
    s.nz({ f: [['bandpass', 1500, 1.1, 460, 0.12]], g: 1.1, a: 0.0008, d: 0.12 }); s.nz({ buf: 'brown', f: [['lowpass', 520, 0.9, 110, 0.25]], g: 1.9, a: 0.001, d: 0.34 }); s.tn({ type: 'triangle', f0: 58, f1: 118, fd: 0.09, g: 0.7, a: 0.002, d: 0.12 });
    for (let i = 0; i < 12; i++) s.nz({ t: s.t + 0.02 + Math.pow(Math.random(), 1.6) * 0.75, f: [['bandpass', rnd(700, 2600), 3.5]], g: rnd(0.12, 0.34), a: 0.0008, d: rnd(0.012, 0.035) });
  }, 0.35);
  const landSnd = (pos, big) => G.sfx.make(pos, 0.7, big ? 1.1 : 0.85, (s) => {
    s.nz({ buf: 'brown', f: [['lowpass', 360, 0.9, 80, 0.16]], g: 2, a: 0.001, d: 0.22 }); s.tn({ type: 'triangle', f0: big ? 74 : 92, f1: 36, fd: 0.1, g: 0.9, a: 0.001, d: 0.17 }); s.nz({ f: [['bandpass', 880, 1.2, 420, 0.08]], g: 0.7, a: 0.001, d: 0.08 });
    for (let i = 0; i < 8; i++) s.nz({ t: s.t + 0.03 + Math.random() * 0.4, f: [['bandpass', rnd(900, 3000), 4]], g: rnd(0.08, 0.24), a: 0.0008, d: 0.02 });
  }, 0.3);

  // ================================================================ 絶対零度 氷河期
  // a foe the dome reached goes on AGE.k slower for AGE.t s after it is free of the ice; the great ones and a hall's guardian too (one that
  // did not freeze: from then on). While it is held in the ice it does not walk at all, so the time is laid on it at once
  const AGE = { t: 6, k: 0.3 };
  F.ICEAGE = AGE;
  function chill(e, T) {
    if (e.huCC) {   // (a great one of an elite area: hunt.js slows it by shellSlow; what is stronger on it already holds, as with C.slowFor)
      const on = e.st.shellSlow > 0; C.status(e, 'shellSlow', T); if (!on && e.st.shellSlow > 0) e.st.shellSlowK = AGE.k; return;
    }
    const b = BS.ownerOf(e); if (b) b._iceAge = Math.max(b._iceAge || 0, G.game.time + T);
  }
  // c, r: the dome; dur: how long it takes to swell. Returns what is told of each foe it reached
  F.iceAge = function (c, r, dur) {
    const got = new Map(), area = G.game.area; let hold = 0;
    A.task(() => { if (G.game.area === area) VX.iceAge(c, r, [...got.values()].filter(up).map(ref), hold + AGE.t); }, dur + 0.02, 'ult_cryo');
    return (e) => {
      if (!up(e) || e.ally || !(e.hp > 0)) return;
      const h = Math.max(e.st.frozen || 0, e.st.elSlow || 0), T = h + AGE.t, k = (e.boss && BS.ownerOf(e)) || e;
      if (e.boss && !sent({ k: 2, a: [e._nid], v: T })) chill(e, T);
      if (!e.huCC) { C.status(e, 'slow'); if (!(e.st.slow > 0) && !e.boss) return; if (e.st.slow > 0) { e.st.slow = Math.max(e.st.slow, T); if (G.Elem.onNetStatus) G.Elem.onNetStatus(e); } }
      hold = Math.max(hold, h); if (!got.has(k)) got.set(k, e);
    };
  };
  // (a guardian's walk - what it moves between its moves, however it goes about it: AGE.k of each step is taken back. A leap or a blink is not a walk)
  const bu0 = BS.update;
  BS.update = function (dt) {
    const b = BS.active;
    if (!b || b.dead || b.hu || b.act || !b.pos || !(b._iceAge > G.game.time)) return bu0.apply(this, arguments);
    const x = b.pos.x, z = b.pos.z, r = bu0.apply(this, arguments), u = b.pos.x - x, v = b.pos.z - z, l = Math.hypot(u, v);
    if (!b.dead && !b.act && l > 0 && l <= 12 * dt + 0.05) { b.pos.x -= u * AGE.k; b.pos.z -= v * AGE.k; }
    return r;
  };
  // the floor stays under broken plates of ice, low and flat, the cold lying over it; each foe has ice grown thick round its feet, that
  // cracks and drops off in pieces as it walks and is gone when it is free
  VX.shared.push('iceAge');
  VX.iceAge = function (c, r, refs, T) {
    const foes = foesOf(refs).filter((e) => !e.flyer || e.boss).slice(0, low() ? 12 : 28), K = 6, n = Math.round(clamp(r * r * 1.1, 60, 260) * (low() ? 0.35 : 1)), fl = floors(c.y), L = [], B = [];
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), d = r * Math.sqrt(rnd(0.01, 1)), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, y = fl(x, z); if (y === null) continue;
      const k = rnd(0.35, 1.25);
      L.push({ p: V(x, y - 0.015, z), q: new THREE.Quaternion().setFromEuler(_e.set(rnd(-0.045, 0.045), rnd(0, 6.28), rnd(-0.045, 0.045))), s: [k * 1.25, rnd(0.45, 1), k * rnd(0.75, 1.4)], t0: rnd(0, 0.25), end: T - rnd(0, 1.1), c: oneOf([0xc4d4dc, 0xafc3cd, 0xdbe6ea, 0x9fb6c2]) });
    }
    foes.forEach((e, j) => { for (let i = 0; i < K; i++) { const a = i / K * TAU + rnd(-0.3, 0.3), R = Math.min(2.4, e.radius || 0.5); B.push({ j, a, d: R * rnd(0.35, 0.62), h: R * rnd(0.5, 0.95), w: R * rnd(0.3, 0.46), tilt: rnd(0.15, 0.5), at: rnd(0.1, 1), y: rnd(-0.06, 0.02), spin: rnd(0, 6.28), c: oneOf([0xcfdde6, 0xb4c8d4, 0xe2ebef]) }); } });
    const me = many(plateG(), mat('ice'), Math.max(1, L.length), (i) => (L[i] ? L[i].c : 0xffffff)), ft = B.length ? many(crystalG(), mat('ice'), B.length, (i) => B[i].c) : null, S = foes.map((e) => { const q = feet(e); return { e, x: q.x, z: q.z, at: q, left: 1, done: false }; });
    let t = 0, idle = false, fog = 0, snd = 0;
    VX.area(c, r, 'frost', T, { grow: 0.3, fadeIn: 0.2, alpha: 0.7 }); ageSnd(c);
    const shed = (s, k, m) => { const q = s.at, f = floorAt(q.x, q.y + 0.5, q.z), y = f === null ? q.y : f, R = Math.min(2, s.e.radius || 0.5); scatter(crystalG(), mat('ice'), chips(m, V(q.x, y + 0.25 * R + 0.1, q.z), 2.2, 0.05 * k, 0.13 * k, [0xcfdde6, 0xb4c8d4, 0xe2ebef]), { life: 1.1, floor: y }); };
    live.push({
      update(dt) {
        t += dt;
        const moving = t < 0.6 || t > T - 1.3;
        if (moving || !idle) { L.forEach((q, i) => { const g = smooth(q.t0, q.t0 + 0.22, t) * (1 - smooth(q.end - 0.2, q.end + 0.5, t)); lay(me, i, q.p, q.q, q.s[0] * (0.6 + 0.4 * g) * (g > 0 ? 1 : 0), q.s[1] * g, q.s[2] * (0.6 + 0.4 * g) * (g > 0 ? 1 : 0)); }); me.instanceMatrix.needsUpdate = true; idle = !moving; }
        snd -= dt;
        for (const s of S) {
          const e = s.e; if (s.done) continue;
          const on = up(e), end = !on || t >= T; if (on) s.at = e.boss ? feet(e) : e.pos;
          if (end) { s.done = true; s.left = 0; if (on || t > 0.4) shed(s, 1, low() ? 3 : 7); if (on && snd <= 0) { snd = 0.12; crackSnd(s.at, 0.6); } continue; }
          if (e.st.frozen > 0) { s.x = s.at.x; s.z = s.at.z; continue; }
          const l = Math.hypot(s.at.x - s.x, s.at.z - s.z);
          if (l > 0.85) { s.x = s.at.x; s.z = s.at.z; s.left = Math.max(0.4, s.left - 0.075); if (near(s.at, 45)) { shed(s, 0.8, 2); if (snd <= 0) { snd = 0.2; crackSnd(s.at, 0.32); } } }
        }
        if (ft) {
          B.forEach((q, i) => {
            const s = S[q.j], e = s.e, g = smooth(0, 0.2, t) * s.left * (q.at > s.left + 0.25 ? 0.45 : 1); if (!(g > 0)) { ft.setMatrixAt(i, GONE); return; }
            const a = q.a + (e.yaw || 0); _d.set(Math.cos(a) * q.tilt, 1, Math.sin(a) * q.tilt).normalize(); _q.setFromUnitVectors(UP, _d).multiply(turnY.setFromAxisAngle(UP, q.spin));
            lay(ft, i, _d.set(s.at.x + Math.cos(a) * q.d, s.at.y + q.y, s.at.z + Math.sin(a) * q.d), _q, q.w * (0.6 + 0.4 * g), q.h * g, q.w * (0.6 + 0.4 * g));
          });
          ft.instanceMatrix.needsUpdate = true;
        }
        // (the cold: low over the floor, and off each of them)
        if (t < T - 0.5) {
          fog += dt * (low() ? 7 : 20);
          for (; fog > 1; fog--) {
            const s = S.length && Math.random() < 0.4 ? S[(Math.random() * S.length) | 0] : null;
            if (s && !s.done) { const e = s.e, q = (e.radius || 0.5) * 0.7; G.fx.norm.spawn(s.at.x + rnd(-q, q), s.at.y + rnd(0.1, 0.7) * (e.height || 1.8), s.at.z + rnd(-q, q), rnd(-0.1, 0.1), -0.25, rnd(-0.1, 0.1), 1.1, 0.12, 0.6, 0.8, 0.84, 0.88, 0.2, 0.05, 0.6); continue; }
            const a = rnd(0, TAU), d = r * Math.sqrt(Math.random()); G.fx.norm.spawn(c.x + Math.cos(a) * d, c.y + 0.22, c.z + Math.sin(a) * d, rnd(-0.25, 0.25), 0.02, rnd(-0.25, 0.25), 2.4, 0.7, 2.1, 0.78, 0.82, 0.86, 0.12, 0, 0.3);
          }
        }
        return t < T + 0.7;
      },
      dispose() { free(me); if (ft) free(ft); },
    });
  };
  const turnY = new THREE.Quaternion();
  // (the whole floor taking the cold: deep, slow cracks; a piece of ice breaking off)
  const ageSnd = (pos) => G.sfx.make(pos, 2.2, 0.85, (s) => {
    s.nz({ buf: 'brown', f: [['lowpass', 240, 1, 90, 1.2]], g: 1.3, a: 0.05, d: 1.4 });
    for (let i = 0; i < 6; i++) { const t = s.t + 0.05 + i * rnd(0.12, 0.3); s.nz({ t, f: [['bandpass', rnd(700, 1700), 2, 420, 0.1]], g: 0.6, a: 0.0008, d: 0.09 }); s.tn({ t, type: 'triangle', f0: rnd(260, 520), f1: rnd(120, 190), fd: 0.12, g: 0.2, a: 0.001, d: 0.2 }); s.nz({ t: t + 0.01, f: [['bandpass', rnd(3000, 6200), 6]], g: 0.2, a: 0.0006, d: 0.03 }); }
  }, 0.5);
  const crackSnd = (pos, g) => G.sfx.make(pos.clone(), 0.3, g, (s) => { for (let i = 0; i < 4; i++) { const t = s.t + i * rnd(0.01, 0.035); s.nz({ t, f: [['bandpass', rnd(1800, 5200), 4]], g: 0.6, a: 0.0006, d: 0.02 }); } s.tn({ f0: rnd(1500, 2600), g: 0.05, a: 0.0008, d: 0.08 }); }, 0.3);

  // ================================================================ 亡者の手 引きずり込み
  // what the hands hold (combat.js: a grasp roots all but a boss) is dragged to the middle at DRG.v m/s, a big one at DRG.big, and lies there
  const DRG = { v: 4.2, big: 2.4, near: 0.9 };
  F.DRAG = DRG;
  const held = (e, c) => up(e) && !C.unmoved(e) && !fixed(e) && inIt(e, c);
  // z: the skill's own area; null: another player's, asked for here (their hands' hold is laid on with it)
  function drawIn(c, r, T, z) {
    const area = G.game.area, d = V(); let t = 0;
    A.flow((dt) => {
      t += dt; if (G.game.area !== area || t > T + 0.1 || (z && !C.zones.includes(z))) return false;
      for (const e of E.inRadius(c, r)) {
        if (e._rep || !held(e, c)) continue;
        if (!z) e.st.root = Math.max(e.st.root || 0, 0.3); else if (!(e.st.root > 0)) continue;
        d.set(c.x - e.pos.x, 0, c.z - e.pos.z); const l = d.length(), go = l - DRG.near - (e.radius || 0.5); if (go > 0.02) E.pullTo(e, d.divideScalar(l), Math.min(go, (heavy(e) ? DRG.big : DRG.v) * dt));
      }
      return true;
    }, 'grasp');
  }
  F.drag = function (z) {
    const c = z.pos.clone(); sent({ k: 3, a: [c.x, c.y, c.z, z.r], v: z.dur });
    drawIn(c, z.r, z.dur, z); VX.dragged(c, z.r, z.dur);
  };
  // hands of bone out of the ground, closed on their ankles, the arms running back under the earth to the middle, where more of them reach up;
  // the ground is ploughed open behind the heels
  VX.shared.push('dragged');
  // (a hand closed round a post at the origin, the wrist toward +z, the arm going down into the ground behind it: about life size for a foe
  // half a metre across)
  const handG = () => geo('hand', () => {
    const L = [], bone = (a, b, w) => {   // a long bone from a to b, thicker at its ends
      const d = b.clone().sub(a), l = d.length(), g = lathe([[0.0005, 0], [w * 1.3, 0.04 * l], [w * 0.82, 0.24 * l], [w * 0.68, 0.5 * l], [w * 0.82, 0.76 * l], [w * 1.3, 0.94 * l], [0.0005, l]], 6);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l))); g.translate(a.x, a.y, a.z); L.push(g);
    };
    const W = V(0.005, 0.12, 0.29), R = 0.125, ring = (a, y, k) => V(-Math.sin(a) * R * k, y, Math.cos(a) * R * k);
    for (let i = 0; i < 4; i++) {
      const y = 0.055 + i * 0.043, tip = 2.55 - Math.abs(i - 1.4) * 0.2, J = [ring(0.28, y, 1.08), ring(1.12, y + 0.004, 1.06), ring(1.12 + (tip - 1.12) * 0.58, y - 0.004, 1), ring(tip, y - 0.012, 0.9)];
      bone(V(W.x + (i - 1.5) * 0.004, W.y + (i - 1.5) * 0.017, W.z - 0.03), J[0], 0.0115); for (let k = 0; k < 3; k++) bone(J[k], J[k + 1], 0.0105 - k * 0.0016);
    }
    { const J = [V(0.03, 0.17, 0.235), ring(-0.42, 0.185, 1.25), ring(-1.1, 0.175, 1.1), ring(-1.75, 0.16, 0.95)]; for (let k = 0; k < 3; k++) bone(J[k], J[k + 1], 0.0125 - k * 0.002); }
    for (let i = 0; i < 7; i++) { const g = jag(new THREE.DodecahedronGeometry(rnd(0.013, 0.018), 0), 0.004, i); g.translate(W.x + (i % 3 - 1) * 0.014, W.y + ((i % 4) - 1.5) * 0.017, W.z - 0.015 + (i > 3 ? 0.02 : 0)); L.push(g); }
    bone(V(W.x - 0.018, W.y + 0.018, W.z + 0.015), V(-0.05, -0.16, 0.86), 0.02); bone(V(W.x + 0.02, W.y - 0.016, W.z + 0.015), V(0.03, -0.2, 0.84), 0.0165);
    return G.GFX.Geo.merge(L);
  });
  VX.dragged = function (c, r, T) {
    const M = low() ? 7 : 16, CN = low() ? 5 : 9, W = low() ? 30 : 110, me = many(handG(), mat('bone'), M * 2 + CN, () => oneOf([0xb3a68a, 0x9c8f75, 0x87795f, 0xa89b80])), cl = many(clodG(), mat('rock'), W, () => oneOf(EARTH)), slot = [], lump = [], mid = []; me.castShadow = true;
    const f0 = floorAt(c.x, c.y + 0.5, c.z), y0 = f0 === null ? c.y : f0, sway = new THREE.Quaternion(), down = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2); let t = 0, w = 0, scan = 0, snd = 0.05;
    const heap = (x, y, z, k) => { lump[w++ % W] = { p: V(x, y - 0.02, z), q: turn(), s: k, t: 0 }; };
    for (let i = 0; i < CN; i++) { const a = i / CN * TAU + rnd(-0.3, 0.3), d = i ? rnd(0.25, 0.75) : 0.05, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; mid.push({ x, z, a, s: rnd(0.85, 1.35), t0: 0.04 + rnd(0, 0.22), ph: rnd(0, 6.28), lean: rnd(0.1, 0.45) }); heap(x + rnd(-0.15, 0.15), y0, z + rnd(-0.15, 0.15), rnd(0.14, 0.26)); heap(x + rnd(-0.2, 0.2), y0, z + rnd(-0.2, 0.2), rnd(0.1, 0.2)); }
    G.fx.dust(V(c.x, y0 + 0.1, c.z), UP, 0x4a3e30, 8); graspSnd(c);
    live.push({
      update(dt) {
        t += dt; scan -= dt; snd -= dt; const over = t >= T;
        if (!over && scan <= 0) {
          scan = 0.1;
          for (const e of E.inRadius(c, r)) {
            if (e.flyer || !held(e, c) || slot.some((s) => s && s.e === e && !s.off)) continue;
            let i = slot.findIndex((s) => !s || s.gone); if (i < 0) i = slot.length; if (i >= M) break;
            const f = floorAt(e.pos.x, e.pos.y + 0.5, e.pos.z); if (f === null) continue;
            slot[i] = { e, t: 0, off: 0, x: e.pos.x, z: e.pos.z, y: f, k: clamp((e.radius || 0.5) / 0.5, 0.8, 3) * 1.15, ry: Math.atan2(c.x - e.pos.x, c.z - e.pos.z), px: e.pos.x, pz: e.pos.z, w: rnd(-0.2, 0.2) };
            G.fx.dust(V(e.pos.x, f + 0.05, e.pos.z), UP, 0x4a3e30, 4); for (let k = 0; k < 4; k++) heap(e.pos.x + rnd(-0.4, 0.4), f, e.pos.z + rnd(-0.4, 0.4), rnd(0.1, 0.22));
            if (snd <= 0) { snd = 0.1; grabSnd(e.pos.clone()); }
          }
        }
        for (let i = 0; i < M; i++) {
          const s = slot[i], n = CN + i * 2; if (!s || s.gone) { me.setMatrixAt(n, GONE); me.setMatrixAt(n + 1, GONE); continue; }
          s.t += dt; const e = s.e;
          if (!s.off && (over || !up(e) || Math.hypot(e.pos.x - c.x, e.pos.z - c.z) > r + 1)) s.off = 1e-3;
          if (s.off) { s.off += dt; if (s.off > 0.45) { s.gone = true; me.setMatrixAt(n, GONE); me.setMatrixAt(n + 1, GONE); continue; } } else {
            s.x = e.pos.x; s.z = e.pos.z; const u = c.x - s.x, v = c.z - s.z; if (Math.hypot(u, v) > 0.6) s.ry = Math.atan2(u, v);
            const l = Math.hypot(s.x - s.px, s.z - s.pz);
            if (l > 0.3) {   // (dragged on: the earth thrown up on both sides of the rut)
              const nx = (s.x - s.px) / l, nz = (s.z - s.pz) / l, f = floorAt(s.x, e.pos.y + 0.5, s.z); s.px = s.x; s.pz = s.z; if (f !== null) s.y = f;
              for (const q of [-1, 1]) heap(s.x - nx * 0.2 - nz * q * 0.3 * s.k, s.y, s.z - nz * 0.2 + nx * q * 0.3 * s.k, rnd(0.12, 0.24) * Math.min(1.6, s.k));
              G.fx.dust(V(s.x, s.y + 0.05, s.z), UP, 0x4a3e30, 2); if (snd <= 0) { snd = 0.19; dragSnd(V(s.x, s.y, s.z)); }
            }
          }
          const g = 1 - Math.pow(1 - clamp(s.t / 0.14, 0, 1), 2), sink = 0.4 * (1 - g) + 0.55 * smooth(0, 0.45, s.off), tug = s.off ? 0 : 0.018 * Math.sin(s.t * 21) * s.k;
          for (const q of [0, 1]) {
            const o = (q ? 1 : -1) * 0.155 * s.k, a = s.ry + (q ? -0.16 : 0.13) + s.w * 0.4, x = s.x + Math.cos(s.ry) * o + Math.sin(s.ry) * tug, z = s.z - Math.sin(s.ry) * o + Math.cos(s.ry) * tug;
            lay(me, n + q, _d.set(x, s.y - (sink + q * 0.02) * s.k, z), _q.setFromAxisAngle(UP, a), s.k, s.k, s.k);
          }
        }
        // (those in the middle: reaching up, opening and closing on nothing)
        mid.forEach((m, i) => {
          const g = smooth(m.t0, m.t0 + 0.2, t) * (1 - smooth(T - 0.1, T + 0.4, t)); sway.setFromEuler(_e.set(m.lean * Math.sin(m.a) + 0.13 * Math.sin(t * 5 + m.ph), 0, -m.lean * Math.cos(m.a) + 0.13 * Math.cos(t * 4.3 + m.ph)));
          _q.setFromAxisAngle(UP, m.a).multiply(down); _q.premultiply(sway); lay(me, i, _d.set(m.x, y0 + m.s * (0.85 * g - 0.38), m.z), _q, m.s, m.s, m.s);
        });
        me.count = CN + slot.length * 2; me.instanceMatrix.needsUpdate = true;
        let any = false;
        lump.forEach((q, i) => { if (!q) return; q.t += dt; const k = q.s * smooth(0, 0.08, q.t) * (1 - smooth(1.6, 2.3, q.t)); if (q.t < 2.4) any = true; lay(cl, i, q.p, q.q, k, k * 0.62, k); }); cl.instanceMatrix.needsUpdate = true;
        return t < T + 0.5 || (any && t < T + 2.4);
      },
      dispose() { free(me); free(cl); },
    });
  };
  // (many dry bones breaking up through the earth; one hand closing; a body dragged over the ground)
  const knock = (s, t, f, g) => { s.tn({ t, type: 'triangle', f0: f, f1: f * 0.72, fd: 0.02, g, a: 0.0006, d: 0.035 }); s.nz({ t, f: [['bandpass', f * 2.1, 5]], g: g * 0.9, a: 0.0005, d: 0.014 }); };
  const graspSnd = (pos) => G.sfx.make(pos, 1.2, 0.95, (s) => { s.nz({ buf: 'brown', f: [['lowpass', 380, 0.9, 120, 0.5]], g: 1.6, a: 0.03, d: 0.55 }); s.nz({ buf: 'pink', f: [['bandpass', 760, 1.2, 380, 0.4]], g: 0.5, a: 0.04, d: 0.45 }); for (let i = 0; i < 17; i++) knock(s, s.t + 0.03 + i * 0.045 + rnd(0, 0.03), rnd(620, 1500), rnd(0.1, 0.24)); }, 0.45);
  const grabSnd = (pos) => G.sfx.make(pos, 0.4, 0.7, (s) => { s.nz({ buf: 'brown', f: [['lowpass', 520, 0.9, 160, 0.12]], g: 1.3, a: 0.002, d: 0.15 }); for (let i = 0; i < 5; i++) knock(s, s.t + 0.04 + i * 0.022, rnd(800, 1500), 0.26); }, 0.35);
  const dragSnd = (pos) => G.sfx.make(pos, 0.35, 0.42, (s) => { s.nz({ buf: 'pink', f: [['bandpass', s.vr(620, 0.25), 1.1, 380, 0.2]], g: 0.9, a: 0.05, d: 0.2 }); s.nz({ buf: 'brown', f: [['lowpass', 320, 0.8]], g: 0.9, a: 0.04, d: 0.2 }); if (Math.random() < 0.5) knock(s, s.t + rnd(0, 0.15), rnd(700, 1300), 0.12); }, 0.3);

  // ================================================================ 渦潮 水柱
  // as the whirl ends, whatever is in it takes the blow (once, however many bodies it has), and an ordinary foe is thrown up with the water
  const SPO = { v: 9.5, big: 6.5 };
  F.SPOUT = SPO;
  F.spout = (dmg) => (z) => {
    const c = z.pos.clone(), hit = new Set(), D = (e) => Math.hypot(e.pos.x - c.x, e.pos.z - c.z); VX.spout(c, z.r);
    for (const e of E.inRadius(c, z.r).sort((a, b) => D(a) - D(b))) {
      if (!up(e) || !inIt(e, c)) continue;
      const k = (e.boss && BS.ownerOf(e)) || e; if (hit.has(k)) continue; hit.add(k);
      C.damageEnemy(e, dmg, { src: 'skill', sk: 'whirlpool' }); if (light(e)) toss(e, heavy(e) ? SPO.big : SPO.v);
    }
  };
  // the whirl closes and goes up: a skirt of water off the whole of it, drawn together into a thick, torn column; it hangs, comes apart and
  // falls back, and runs out over the floor
  VX.shared.push('spout');
  const NA = 44, NU = 13;
  const column = () => {   // (a tube of NA by NU, its corners laid out anew each frame; its material its own, for its opacity)
    const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NA * (NU + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NA * (NU + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let j = 0; j < NU; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA; idx.push(a, a + NA, b, b, a + NA, b + NA); }
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0, emissive: 0x04080a, transparent: true, opacity: 0.9, side: THREE.DoubleSide })); m.frustumCulled = false; m.raycast = () => {}; return m;
  };
  samples.push(column);
  const wob = (a, u, s) => Math.sin(a * 3 + u * 6 - s * 9) * 0.5 + Math.sin(a * 7 - u * 11 + s * 13) * 0.3 + Math.sin(a * 13 + u * 17 - s * 21) * 0.2;
  VX.spout = function (c, r) {
    const roof = G.world.raycast(V(c.x, c.y + 0.5, c.z), UP, 9), H = clamp((roof ? roof.t : 9) - 0.2, 2.2, clamp(r * 1.5, 5, 7.5)), skirt = take('column', column), jet = take('column', column), N = G.fx.norm, lite = low(), T = 1.35, fz = [rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)], ragged = Array.from({ length: NA }, (_, i) => { const a = i / NA * TAU; return 0.9 + 0.11 * Math.sin(a * 2 + fz[0]) + 0.08 * Math.sin(a * 5 + fz[1]) + 0.05 * Math.sin(a * 9 + fz[2]); }); let t = 0, spray = 0, fell = false;
    skirt.visible = jet.visible = false; skirt.position.copy(c); jet.position.copy(c); skirt.rotation.y = rnd(0, 6.28); jet.rotation.y = rnd(0, 6.28);
    // o: how high it stands, its foot's and its head's radius, how far the head opens, how white it is
    const lay3 = (m, h, foot, neck, open, white, pw) => {
      const P3 = m.geometry.attributes.position, C3 = m.geometry.attributes.color, p = P3.array, k = C3.array;
      for (let j = 0, n = 0; j <= NU; j++) for (let i = 0; i < NA; i++, n += 3) {
        const u = j / NU, a = i / NA * TAU, w = wob(a, u, t), R = Math.max(0.02, (neck + (foot - neck) * Math.pow(1 - u, pw) + open * Math.pow(u, 3)) * (1 + 0.11 * w * (0.4 + u))), y = h * u * (1 - u * (1 - ragged[i]) * 1.1) + 0.12 * w * u;
        p[n] = Math.cos(a) * R; p[n + 1] = y; p[n + 2] = Math.sin(a) * R;
        const f = clamp(white + smooth(0.6, 1, u) * 0.6 + 0.3 * smooth(0.2, 0.6, wob(a * 2, u * 0.7, t * 1.6)) + 0.3 * smooth(0.12, 0, u), 0, 1); k[n] = 0.012 + 0.3 * f; k[n + 1] = 0.03 + 0.33 * f; k[n + 2] = 0.036 + 0.335 * f;
      }
      P3.needsUpdate = C3.needsUpdate = true; m.geometry.computeVertexNormals();
    };
    VX.area(c, r, 'water', T + 0.7, { grow: 0.1, fadeIn: 0.05 }); spoutSnd(c); shake(c, 0.42, 20);
    // (drops thrown out of it, the heavy ones as streaks)
    const toss3 = (n, y, out, vy) => { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), d = rnd(0.1, 0.45) * r, v = rnd(0.3, 1) * out; G.fx.drops.spawn(c.x + Math.cos(a) * d, c.y + y * rnd(0.6, 1), c.z + Math.sin(a) * d, Math.cos(a) * v, vy * rnd(0.6, 1.1), Math.sin(a) * v, rnd(0.8, 1.3), rnd(0.025, 0.06), 0.62, 0.72, 0.75, 17, 0.2, 0.12); } };
    toss3(lite ? 18 : 48, 0.4, r * 0.9, 9);
    live.push({
      update(dt) {
        t += dt;
        const rise = 1 - Math.pow(1 - clamp(t / 0.24, 0, 1), 2.6), fall = clamp((t - 0.5) / 0.6, 0, 1), up1 = rise * (1 - fall * fall), sk = (1 - Math.pow(1 - clamp(t / 0.13, 0, 1), 2)) * (1 - smooth(0.24, 0.72, t)), op = 1 - smooth(0.85, 1.12, t);
        jet.visible = op > 0.01 && up1 > 0.02; skirt.visible = sk > 0.02;
        if (jet.visible) { lay3(jet, H * up1, r * (0.46 + 0.22 * fall), r * (0.17 + 0.05 * fall), r * (0.07 + 0.15 * smooth(0.18, 0.8, t)), 0.02 + 0.4 * fall, 1.9); jet.material.opacity = 0.78 * op; }
        if (skirt.visible) { lay3(skirt, H * 0.36 * sk, r * 1.0, r * (0.62 - 0.26 * rise), r * 0.05, 0, 2.4); skirt.material.opacity = 0.7 * smooth(0, 0.25, sk); }
        spray += dt * (t < 1 ? (lite ? 55 : 210) : 0);
        for (; spray > 1; spray--) {
          const a = rnd(0, TAU), top = Math.random() < 0.6, y = c.y + H * up1 * (top ? rnd(0.82, 1.08) : rnd(0.15, 0.85)), d = r * (top ? rnd(0.05, 0.3) : rnd(0.2, 0.36)), v = rnd(0.8, 3);
          if (Math.random() < 0.42) G.fx.drops.spawn(c.x + Math.cos(a) * d, y, c.z + Math.sin(a) * d, Math.cos(a) * v, t < 0.3 ? rnd(2, 6) : rnd(-1, 1.5), Math.sin(a) * v, rnd(0.6, 1.1), rnd(0.02, 0.05), 0.66, 0.75, 0.78, 17, 0.2, 0.1);
          else N.spawn(c.x + Math.cos(a) * d, y, c.z + Math.sin(a) * d, Math.cos(a) * v * 0.6, t < 0.3 ? rnd(1, 3) : rnd(-2.5, 0.3), Math.sin(a) * v * 0.6, rnd(0.5, 0.9), 0.35, rnd(1.1, 1.9), 0.74, 0.79, 0.81, 0.26, 1.4, 1);
        }
        if (!fell && t > 0.86) {   // (its weight comes down: a low ring of foam runs out to the edge of what it struck)
          fell = true; G.sfx.splash(V(c.x, c.y + 0.2, c.z), 1.4); shake(c, 0.2, 14); toss3(lite ? 8 : 26, 0.2, r * 1.1, 4.5);
          for (let i = 0, m = lite ? 16 : 40; i < m; i++) { const a = i / m * TAU + rnd(-0.08, 0.08), v = r * rnd(1.5, 2.1); N.spawn(c.x + Math.cos(a) * r * 0.2, c.y + 0.16, c.z + Math.sin(a) * r * 0.2, Math.cos(a) * v, rnd(0, 0.5), Math.sin(a) * v, rnd(0.6, 0.95), 0.35, rnd(0.8, 1.3), 0.76, 0.81, 0.83, 0.38, 0.4, 2); }
        }
        return t < T;
      },
      dispose() { give('column', skirt); give('column', jet); },
    });
  };
  // (the whirl gulping shut, then the burst of it going up, a roar as long as it stands; its fall: G.sfx.splash)
  const spoutSnd = (pos) => G.sfx.make(pos, 1.5, 1.05, (s) => {
    s.tn({ f0: 190, f1: 74, fd: 0.07, g: 0.6, a: 0.002, d: 0.1 }); s.nz({ buf: 'brown', f: [['lowpass', 900, 0.8, 200, 0.4]], g: 2.0, a: 0.006, d: 0.5 }); s.tn({ type: 'triangle', f0: 72, f1: 33, fd: 0.3, g: 0.9, a: 0.004, d: 0.4 });
    s.nz({ buf: 'pink', f: [['bandpass', 700, 0.7, 2300, 0.28]], g: 1.0, a: 0.05, d: 0.7 }); s.nz({ f: [['highpass', 3200, 0.7]], g: 0.24, a: 0.08, d: 0.8 });
    for (let i = 0; i < 9; i++) { const f = rnd(260, 900); s.tn({ t: s.t + 0.05 + Math.random() * 0.7, f0: f, f1: f * 1.6, fd: 0.03, g: 0.06, a: 0.002, d: 0.05 }); }
  }, 0.4);
})();
