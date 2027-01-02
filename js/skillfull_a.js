'use strict';
// Eight upgrades (skillaug.js). Seven of them only for a skill held to its last step (A.full): 投槍 串刺し, 火球 火の尾, 磁力弾 鉄くず,
// 盾突進 破城槌, 氷槍 氷柱, 水弾 水たまり, 鉄杭 くさび; and 毒霧 風下, whichever way it is cast. abilities.js castSkill asks A.fullA.* as the skill
// goes off; whether it was held in full is asked there and then, and kept by what comes later.
//
// What is seen (VX.skewer, fireTail, scrap, ramWake, ramHit, icicle, icicleBreak, wedge, wedgeBurst) runs by itself once called and makes its own
// sounds, so that a call with the same arguments shows the same on another screen (VX.shared names them: coop/fxsync.js)
(function () {
  const A = G.abilities, C = G.combat, E = G.enemies, U = G.U, V = U.V, VX = G.vfx, SC = G.SkillCast;
  const P = () => G.player;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const UP = new THREE.Vector3(0, 1, 0);
  const low = () => window.G_MOBILE || G.save.data.settings.quality === 'low';
  const F = (A.fullA = {});
  VX.shared = VX.shared || [];
  VX.shared.push('skewer', 'fireTail', 'scrap', 'ramWake', 'ramHit', 'icicle', 'icicleBreak', 'wedge', 'wedgeBurst');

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
  SC.kitObj = function () { const g = kit0.apply(SC, arguments); for (const f of samples) { try { const o = f(); if (o) { o.traverse((m) => { m.frustumCulled = false; }); g.add(o); } } catch (e) { console.warn('kit skillfull_a', e); } } return g; };

  // ---------------- small helpers ----------------
  const ref = (e) => (e._nid !== undefined ? e._nid : e);
  // (a rival's word on its way over is but a few of its numbers - coop/client.js K.plain: that is no foe)
  const foeOf = (r) => (r && typeof r === 'object' ? (r.centerPos ? r : null) : E.list.find((e) => e._nid === r)) || null;
  const floorAt = (x, y, z) => { const f = G.world.floorBelow(x, y, z); return f > -50 && f > (G.world.killY === undefined ? -9 : G.world.killY) + 1 ? f : null; };
  const near = (p, d) => { const c = G.camera; return !c || c.position.distanceTo(p) < d; };
  // every foe within r of pt that a wall does not stand before; a guardian of many parts once, by the part nearest
  function struck(pt, r) {
    const got = new Map(), w = G.world, up = V(pt.x, pt.y + 0.9, pt.z);
    for (const e of E.inRadius(pt, r)) {
      if (e.ally || (G.Shrine && G.Shrine.cut(pt, e.pos))) continue;
      const m = e.centerPos();
      if (!w.los(pt, m) && !w.los(pt, V(m.x, e.pos.y + (e.height || 1.8) * 0.9, m.z)) && !w.los(up, m)) continue;
      const k = (e.boss && G.bosses.ownerOf && G.bosses.ownerOf(e)) || e, d = m.distanceTo(pt) - (e.radius || 0.5), o = got.get(k);
      if (!o || d < o.d) got.set(k, { e, d });
    }
    return [...got.values()].map((o) => o.e);
  }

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
  // (a crystal of ice: its foot at the origin, its point at y = 1; a nail; a scrap of torn plate; the stake, its point to -z)
  const crystalG = () => geo('crystal', () => jag(lathe([[0.0005, 0], [0.85, 0], [1, 0.22], [0.9, 0.6], [0.0005, 1]], 6), 0.1, 3));
  const nailG = () => geo('nail', () => lathe([[0.0005, -0.5], [0.05, -0.36], [0.055, 0.43], [0.15, 0.45], [0.15, 0.5], [0.0005, 0.5]], 6));
  const plateG = () => geo('plate', () => jag(new THREE.BoxGeometry(1, 0.07, 0.72, 2, 1, 2), 0.34, 11));
  const stakeG = () => geo('stake', () => lathe([[0.0004, -0.08], [0.0275, -0.075], [0.027, -0.045], [0.0195, -0.035], [0.0195, 0], [0.0185, 0.44], [0.0145, 0.56], [0.0065, 0.655], [0.0004, 0.7]], 8).rotateX(-Math.PI / 2));
  const mat = (k) => MT[k] || (MT[k] = k === 'ice'
    ? new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x0b1216, roughness: 0.14, metalness: 0, flatShading: true, transparent: true, opacity: 0.84 })
    : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, metalness: 0.55, flatShading: true }));
  const hotIron = () => {
    const X = G.GFX, t = X && X.itemTex ? X.itemTex('castIron') : null;
    return new THREE.MeshStandardMaterial(Object.assign({ color: 0xa8a49a, roughness: 0.46, metalness: 0.62, emissive: 0xff4a10, emissiveIntensity: 0 }, t ? { map: t.map, normalMap: t.normalMap } : {}));
  };
  const stake = () => take('stake', () => { const o = new THREE.Mesh(stakeG(), hotIron()); o.scale.setScalar(1.5); o.castShadow = true; o.raycast = () => {}; return o; });
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.raycast = () => {}; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o; };
  const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(1e-5, 1e-5, 1e-5);
  const RUST = [0x6e6a64, 0x59554f, 0x5c4030, 0x7c766c, 0x4a3226];
  const rust = () => RUST[(Math.random() * RUST.length) | 0];
  const turn = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6.28), rnd(0, 6.28), rnd(0, 6.28)));
  const anyWay = () => { const y = rnd(-1, 1), a = rnd(0, 6.283), h = Math.sqrt(1 - y * y); return V(Math.cos(a) * h, y, Math.sin(a) * h); };
  samples.push(() => { const g = new THREE.Group(); for (const [k, q] of [['iron', plateG()], ['ice', crystalG()]]) { const o = inst(q, mat(k), 1); o.setMatrixAt(0, _m.identity()); o.setColorAt(0, _c.set(0xffffff)); g.add(o); } g.add(new THREE.Mesh(stakeG(), hotIron())); return g; });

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
          const k = Math.max(1e-4, clamp((q.T - t) / 0.3, 0, 1));
          me.setMatrixAt(i, _m.compose(q.p, q.q, _s.set(q.s[0] * k, q.s[1] * k, q.s[2] * k)));
        }
        me.instanceMatrix.needsUpdate = true;
        return t < o.life;
      },
      dispose() { drop(me); me.dispose(); },
    });
  }
  const scraps = (n, at, sp) => { const o = []; for (let i = 0; i < n; i++) { const d = anyWay(), k = rnd(0.05, 0.14); o.push({ p: at.clone().addScaledVector(d, 0.12), v: d.multiplyScalar(rnd(0.5, 1) * sp).setY(d.y * 0.7 + rnd(0.5, 3.5)), s: [k, k, k * rnd(0.5, 1.2)], c: rust() }); } return o; };

  // what abilities.js calls as one of the three thrown spears and balls has been let go (p: the shot itself)
  F.shot = function (id, p, m, ch, sc) {
    if (!A.full(id)) return;
    if (id === 'spear') { if (m.x_skewer) skewer(p); } else if (id === 'icespear') { if (m.x_icicle) icicle(p); } else if (id === 'fireball') { if (m.x_tail) tail(p, ch, sc(TAIL.dps)); }
  };

  // ================================================================ 投槍 串刺し
  // The first ordinary foe the spear strikes and does not kill goes with it, level along its flight, up to a wall (SKW.max m at most, less and
  // slower for a big one) and is held there. It stops short of a ledge, a pit, a step too high for it. All others on the way are struck as
  // the spear strikes them. One that cannot be moved, or is struck from steeply above, is pinned where it stands
  const SKW = { v: 30, vBig: 17, max: 40, maxBig: 24, stun: 2 };
  F.SKEWER = SKW;
  const heavy = (e) => !!(e.big || (e.def && (e.def.big || e.def.plan === 'golem')));
  // (a rival in a bout - coop/versus.js - is moved as a foe on its feet is: combat.js C.unmoved)
  const fixed = (e) => !e.rival && !!(e.custom || e.ordeal || e.burrowed || (e.def && e.def.speed === 0));
  // the way it takes from where it stands along f: { L (how far), end: 'wall' | 'edge' | 'far', ys (the floor under it every STEP m) }
  const STEP = 0.5;
  function way(e, f, max) {
    const w = G.world, r = Math.max(0.35, e.radius || 0.5), h = e.height || 1.8, ok0 = e.flyer || E.walkOk(e.pos.x, e.pos.z, e.pos.y), ys = [e.pos.y], q = V(e.pos.x, e.pos.y, e.pos.z);
    let L = 0, end = 'far', y = e.pos.y, wall = 0, looked = null;
    const look = () => { wall = max - L + r + 0.01; for (const hy of e.flyer ? [0.15, h * 0.9] : [0.68, Math.max(1, h * 0.85)]) for (const s of [-0.7, 0, 0.7]) { const c = w.raycast(V(q.x - f.z * r * s, y + hy, q.z + f.x * r * s), f, wall, { bars: true }); if (c && c.t < wall) wall = c.t; } wall += L; looked = y; };
    while (L < max - 1e-6) {
      if (looked === null || Math.abs(y - looked) > 0.2) look();
      const n = Math.min(STEP, max - L);
      if (wall - r <= L + n) { L = Math.max(L, wall - r); end = 'wall'; break; }
      const x = q.x + f.x * n, z = q.z + f.z * n;
      if (e.flyer) { if (!E.airOk(x, z)) { end = 'edge'; break; } } else {
        const fl = floorAt(x, y + 0.7, z), on = floorAt(x + f.x * 0.45, y + 0.7, z + f.z * 0.45);   // (floor under its toes too)
        if (fl === null || fl < y - 2.4 || on === null || on < y - 2.4 || (ok0 && !E.walkOk(x, z, y)) || (w.trench && !w.walkerSafe(q, x, z))) { end = 'edge'; break; }
        y = fl;
      }
      q.set(x, y, z); L += n; ys.push(y);
    }
    return { L, end, ys };
  }
  const yOn = (w, s) => { const k = s / STEP, i = Math.min(w.ys.length - 1, Math.floor(k)); return w.ys[i] + (w.ys[Math.min(w.ys.length - 1, i + 1)] - w.ys[i]) * Math.min(1, k - i); };
  function haul(e, f, w, v) {
    const x = e.pos.x, z = e.pos.z, area = G.game.area; let s = 0;
    if (e.attackState) { e.attackState = null; e.atk = 0; e.wind = 0; }
    A.flow((dt) => {
      if (!e.alive || e.dying || e.removed || G.game.area !== area) return false;
      const n = Math.min(w.L - s, v * dt); s += n;
      // (a rival stands where its own page has it: it is moved on from there, step by step, and told so)
      if (e.rival) { e.pos.x += f.x * n; e.pos.z += f.z * n; return s < w.L; }
      e.pos.x = x + f.x * s; e.pos.z = z + f.z * s; { const y = yOn(w, s); if (e.flyer || e.pos.y < y) e.pos.y = y; }
      e.vel.x = e.vel.z = 0; if (e.vel.y > 0) e.vel.y = 0; e.kbT = 0; e._blastHold = G.game.time + 0.15;
      return s < w.L;
    }, null);
  }
  // a guest's spear has struck a foe of the host's: the host moves it (coop/host.js, coop/client.js)
  F.onNetHaul = null;
  F.haulNet = function (e, d, L) {
    const f = V(+d[0] || 0, 0, +d[1] || 0);
    if (!e || !e.alive || e.dying || e.boss || fixed(e) || f.lengthSq() < 0.5 || !(L > 0)) return;
    const b = heavy(e); haul(e, f.normalize(), way(e, f, Math.min(L + 1, b ? SKW.maxBig : SKW.max)), b ? SKW.vBig : SKW.v);
  };
  function skewer(p) {
    let got = false;
    p.onHitEnemy = A.withSk('spear', (e, hp) => {
      if (got || !e.alive || e.dying || !(e.hp > 0) || C.unmoved(e) || e.ally || G.game.time < (e._skwT || 0)) return;
      got = true; p.pierce = 0;   // (the spear itself ends here: from here on it is in the foe)
      const f = V(p.vel.x, 0, p.vel.z), lv = f.length() / (p.vel.length() || 1); if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
      const b = heavy(e), v = b ? SKW.vBig : SKW.v, w = lv < 0.4 || fixed(e) ? { L: 0, end: 'edge', ys: [e.pos.y] } : way(e, f, b ? SKW.maxBig : SKW.max);
      const h = e.height || 1.8, hy = clamp(hp.y - e.pos.y, h * 0.35, h * 0.75), T = w.L / v;
      // (the strip of floor along a wall is often none a foe may stand on: he stops before it, and the spear, two metres long, reaches the wall)
      const wh = lv < 0.4 ? null : G.world.raycast(V(e.pos.x + f.x * w.L, yOn(w, w.L) + hy, e.pos.z + f.z * w.L), f, (e.radius || 0.5) + 1.15);
      e._skwT = G.game.time + T + SKW.stun;
      C.stun(e, T + SKW.stun);
      if (w.L > 0) { if (e._rep) { if (F.onNetHaul) F.onNetHaul(e, f, w.L); } else haul(e, f, w, v); }
      VX.skewer(ref(e), f.clone(), w.L, v, wh ? wh.point.clone() : null, hy, SKW.stun);
      if (w.L < 0.3) return;
      // the others on the way
      const x = hp.x, z = hp.z, seen = p.hit, area = G.game.area, o = V(), info = Object.assign({}, p.info, { src: 'skill' }); let s = 0;
      A.flow((dt) => {
        if (G.game.area !== area) return false;
        const n = Math.min(w.L - s, v * dt); if (!(n > 0)) return dt <= 0;
        o.set(x + f.x * s, yOn(w, s) + hy, z + f.z * s);
        for (const c of E.raycastAll(o, f, n, seen, 0.25)) {
          seen.add(c.e); if (c.e.ally) continue;
          const at = o.clone().addScaledVector(f, c.t); C.damageEnemy(c.e, p.dmg, Object.assign({}, info, { head: c.part === 'head', headMul: 2, part: c.part, dir: f.clone(), pos: at }));
        }
        s += n; return s < w.L - 1e-6;
      }, 'spear');
    });
  }
  // e: the foe (or its number); f: the way; L, v: how far, how fast; at: where the point meets the wall (null: driven into the ground); hy: how
  // high in the body it is; hold: how long it holds
  VX.skewer = function (e0, f, L, v, at, hy, hold) {
    const e = foeOf(e0); if (!e) return;
    // (another player's screen: the spear drawn in flight there is this one now)
    { let b = null, bd = 2.2; const c = e.centerPos(); for (const p of C.projectiles) { if (p.owner !== 'remote' || p.kind !== 'spear') continue; const u = p.pos.x - c.x, w = p.pos.z - c.z, l = u * f.x + w * f.z, d = Math.abs(u * f.z - w * f.x); if (l > -8 && d < bd) { bd = d; b = p; } } if (b) C.dropProjectile(b); }
    const g = take('spear', () => { const o = C.shotModel('spear'); o.scale.setScalar(1); o.traverse((m) => { m.raycast = () => {}; }); return o; }), T = L / Math.max(1, v);
    const aim = f.clone(), c = V(), end = V(), x0 = e.pos.x, z0 = e.pos.z; let t = 0, st = 0, t1 = 0, puff = 0, vy = 0, fl = 0, roll = 0;
    const lay = () => { g.lookAt(g.position.x - aim.x, g.position.y - aim.y, g.position.z - aim.z); };
    const body = () => c.set(e.pos.x, e.pos.y + hy, e.pos.z);
    const loose = () => { st = 2; t1 = t; vy = 0.6; const q = floorAt(g.position.x, g.position.y + 0.2, g.position.z); fl = q === null ? -999 : q; };
    skewerSnd(e.centerPos(), 0);
    live.push({
      update(dt) {
        t += dt; const on = e.alive && !e.dying && !e.removed;
        if (st === 0) {
          if (!on) { aim.y = -0.35; aim.normalize(); loose(); return true; }
          body(); g.position.copy(c).addScaledVector(f, 0.2); lay(); g.rotateZ(roll += dt * 5);
          puff += dt * 34;
          for (; puff > 1; puff--) {
            if (!e.flyer) G.fx.dust(V(e.pos.x + rnd(-0.25, 0.25), e.pos.y + 0.06, e.pos.z + rnd(-0.25, 0.25)), V(-f.x * 0.5, 0.35, -f.z * 0.5), 0x8a8070, 1);
            if (Math.random() < 0.4) G.fx.blood(c, V(-f.x, 0.2, -f.z), e.bloodColor, 1);
          }
          // (one that another machine moves gets there a little later than it was thrown here)
          if (t < T || (e._rep && t < T + 0.6 && Math.hypot(e.pos.x - x0, e.pos.z - z0) < L - 0.5)) return true;
          st = 1; t1 = t; end.copy(c);
          if (at) {
            g.position.copy(at).addScaledVector(f, -1.0); lay();
            const wh = G.world.raycast(at.clone().addScaledVector(f, -0.4), f, 0.8), n = wh ? wh.normal : f.clone().negate(), q = at.clone().addScaledVector(n, 0.04);
            G.fx.dust(q, n, 0x8a8070, 14); G.fx.debris(q, G.world.mats.rock, 7, 0.17, 5); G.fx.sparks(q, n, 16, 0xffd8a0, 6); G.fx.decal(q, n, 'crack', 1.35); G.fx.smoke(q, 4, 0.9, 0x6a6258, 0.4, 1.2);
          } else {
            // (no wall to meet: driven down through him into the ground)
            const q = floorAt(c.x, c.y, c.z), k = q === null ? 1.4 : (c.y - q) / 0.77; aim.set(f.x * 0.638, -0.77, f.z * 0.638); g.position.copy(c).addScaledVector(aim, Math.min(1.4, k) - 1.0); lay();
            if (q !== null && k < 2.2) { const u = V(c.x + aim.x * k, q + 0.03, c.z + aim.z * k); G.fx.dust(u, UP, 0x8a8070, 9); G.fx.debris(u, G.world.mats.rock, 4, 0.13, 4); G.fx.decal(u, UP, 'crack', 0.95, true); }
          }
          G.fx.blood(c, V(-f.x, 0.4, -f.z), e.bloodColor, 12);
          if (G.sfx.bodySlam && L > 0.5) G.sfx.bodySlam(c.clone()); skewerSnd(c.clone(), at ? 2 : 1);
          { const pl = P(), d = pl ? pl.pos.distanceTo(c) : 99; if (d < 26) pl.addShake(0.22 * (1 - d / 30), c.clone()); }
          return true;
        }
        if (st === 1) {
          const u = t - t1; if (e._rep && u < 0.35) end.set(e.pos.x, 0, e.pos.z); lay(); g.rotateX(Math.sin(u * 74) * 0.05 * Math.exp(-u * 7));   // (the shaft shivers)
          if (on && Math.random() < dt * 5) G.fx.blood(body(), V(0, -0.6, 0), e.bloodColor, 1);
          if (u > hold + 0.5 || (on && u > 0.4 && Math.hypot(e.pos.x - end.x, e.pos.z - end.z) > 1.1)) loose();
          return true;
        }
        const u = t - t1; vy -= 13 * dt; g.position.y += vy * dt; aim.y = Math.max(-0.97, aim.y - dt * 0.8); aim.normalize(); lay();
        if (g.position.y < fl + 0.05) { g.position.y = fl + 0.05; aim.y = 0; if (aim.lengthSq() < 0.01) aim.copy(f); aim.normalize(); lay(); if (vy < -1) G.fx.dust(V(g.position.x, fl + 0.04, g.position.z), UP, 0x8a8070, 3); vy = 0; }
        return u < 1.1;
      },
      dispose() { give('spear', g); },
    });
  };
  // 0: it goes in and takes him along; 1: into the ground; 2: into the wall
  const skewerSnd = (pos, k) => {
    G.sfx.make(pos, k ? 0.9 : 0.7, k === 2 ? 1 : 0.75, (s) => {
      if (!k) { s.nz({ f: [['lowpass', 900, 0.8, 260, 0.1]], g: 0.9, a: 0.001, d: 0.1 }); s.nz({ f: [['bandpass', 2600, 2.5]], g: 0.35, a: 0.001, d: 0.05 }); s.nz({ t: s.t + 0.05, buf: 'pink', f: [['bandpass', 620, 0.8, 380, 0.5]], g: 0.35, a: 0.05, d: 0.5 }); return; }
      s.nz({ buf: 'brown', f: [['lowpass', 420, 0.8, 90, 0.3]], g: 1.5, a: 0.001, d: 0.32 }); s.nz({ f: [['bandpass', k === 2 ? 1500 : 800, 0.9]], g: 0.8, a: 0.001, d: 0.07 });
      s.tn({ type: 'triangle', f0: 120, f1: 44, fd: 0.12, g: 0.8, a: 0.001, d: 0.24 });
      if (k === 2) for (const [q, g] of [[640, 0.12], [1490, 0.08], [2730, 0.05]]) s.tn({ f0: s.vr(q, 0.04), g, a: 0.001, d: 0.42 });
      for (let i = 0; i < 6; i++) s.tn({ t: s.t + 0.03 + i * 0.042, type: 'triangle', f0: 150 - i * 6, g: 0.22 * Math.pow(0.72, i), a: 0.002, d: 0.04 });   // (the shaft)
      s.nz({ t: s.t + 0.1, f: [['bandpass', 2200, 0.8]], g: 0.2, a: 0.03, d: 0.45 });
    }, 0.4);
  };

  // ================================================================ 火球 火の尾
  // The ground under the way the ball flew burns TAIL.t s, TAIL.w m to each side of it. All the balls of one cast make one fire: a foe in it
  // is burnt every half second, once, however many lines of it cross where he stands. No fire where there is no floor within TAIL.up m of
  // the ball, nor past the first TAIL.max m of its flight
  const TAIL = { t: 3, dps: 25, w: 0.9, step: 1.4, up: 7, max: 48, tick: 0.5 };
  F.TAIL = TAIL;
  let tailG = null;
  function tail(p, ch, dps) {
    const fr = G.game.frameN | 0, area = G.game.area;
    if (!tailG || tailG.ch !== ch || tailG.fr !== fr || tailG.over) { tailG = { ch, fr, rk: p.info && p.info.rk, balls: [], pts: [], hit: new Map(), t: 0, over: false }; const S = tailG; A.flow((dt) => tailTick(S, dt, dps, area), 'fireball'); }
    tailG.balls.push({ p, x: p.pos.x, y: p.pos.y, z: p.pos.z, gone: 0, next: 1.6, run: [], last: null });
  }
  function tailTick(S, dt, dps, area) {
    if (G.game.area !== area) { S.over = true; return false; }
    S.t += dt;
    for (let i = S.balls.length - 1; i >= 0; i--) {
      const b = S.balls[i], p = b.p, fly = C.projectiles.includes(p), dx = p.pos.x - b.x, dy = p.pos.y - b.y, dz = p.pos.z - b.z, l = Math.hypot(dx, dy, dz);
      if (!fly && b.last && b.gone + l < b.next && b.gone + l > b.next - TAIL.step + 0.3) b.next = b.gone + l;   // (the last of it goes up to where the ball burst)
      while (l > 0 && b.next <= b.gone + l && b.gone < TAIL.max) {
        const u = (b.next - b.gone) / l, x = b.x + dx * u, y = b.y + dy * u, z = b.z + dz * u, f = floorAt(x, y + 0.1, z); b.next += TAIL.step;
        if (f === null || y - f > TAIL.up) { flush(b); b.last = null; continue; }
        const q = V(x, f, z), join = b.last && Math.abs(b.last.y - f) < 1.3; if (!join) { flush(b); b.last = null; }
        S.pts.push({ q, a: join ? b.last : q, t: S.t }); if (!b.run.length && b.last) b.run.push(b.last); b.run.push(q); b.last = q; if (b.run.length > 3) flush(b);
      }
      b.gone += l; b.x = p.pos.x; b.y = p.pos.y; b.z = p.pos.z;
      if (!fly || b.gone >= TAIL.max) { flush(b); S.balls.splice(i, 1); }
    }
    while (S.pts.length && S.t - S.pts[0].t >= TAIL.t) S.pts.shift();
    if (S.pts.length) for (const e of E.list) {
      if (!e.alive || e.ally || e.dying || e.burrowed || e.untargetable || (S.hit.get(e) || 0) > S.t + 1e-6) continue;
      const r = TAIL.w + (e.radius || 0.5) * 0.8;
      for (const k of S.pts) {
        const bx = k.q.x - k.a.x, bz = k.q.z - k.a.z, ll = bx * bx + bz * bz, u = ll > 1e-6 ? clamp(((e.pos.x - k.a.x) * bx + (e.pos.z - k.a.z) * bz) / ll, 0, 1) : 0, y = e.pos.y - (k.a.y + (k.q.y - k.a.y) * u);
        if (y < -1.2 || y > 1.8 || Math.hypot(e.pos.x - k.a.x - bx * u, e.pos.z - k.a.z - bz * u) > r || (G.Shrine && G.Shrine.cut(k.q, e.pos))) continue;
        S.hit.set(e, S.t + TAIL.tick);
        C.damageEnemy(e, dps * TAIL.tick, { src: 'skill', sk: 'fireball', rk: S.rk, burn: true, proc: true, noMarker: true });
        break;
      }
    }
    if (S.balls.length || S.pts.length) return true;
    S.over = true; return false;
  }
  const flush = (b) => { if (b.run.length > (b.last && b.run[0] !== b.last ? 1 : 0)) VX.fireTail(b.run.map((q) => q.clone()), TAIL.t); b.run = []; };
  // a stretch of it: the points on the floor it goes through, in order
  let tails = 0, tailN = 0;
  VX.fireTail = function (pts, dur) {
    const seg = []; let len = 0;
    for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); seg.push([pts[i - 1], pts[i], l]); len += l; }
    if (!seg.length) { seg.push([pts[0], pts[0], TAIL.step]); len = TAIL.step; }
    for (const [a, b] of seg) { const q = a.clone().lerp(b, 0.5); G.fx.decal(q.setY(q.y + 0.02), UP, 'scorch', 1.9, true); }
    const mid = pts[pts.length >> 1]; if (tailN++ % 3 === 0) tailSnd(mid, dur);
    let t = 0, n = 0; tails++;
    live.push({
      update(dt) {
        t += dt; const k = Math.min(1, t / 0.18) * smooth(0, 0.7, dur - t);
        n += dt * len * 5 * k * Math.min(1, 13 / tails) * (near(mid, 34) ? 1 : 0.45) * (low() ? 0.6 : 1);
        for (; n > 1; n--) {
          let l = Math.random() * len, i = 0; while (i < seg.length - 1 && l > seg[i][2]) l -= seg[i++][2];
          const [a, b, L] = seg[i], u = clamp(l / (L || 1), 0, 1), w = (Math.random() + Math.random() - 1) * TAIL.w * 0.75, dx = L > 0 ? (b.x - a.x) / L : 1, dz = L > 0 ? (b.z - a.z) / L : 0;
          const x = a.x + (b.x - a.x) * u - dz * w, y = a.y + (b.y - a.y) * u, z = a.z + (b.z - a.z) * u + dx * w;
          G.fx.flameLick(x, y + 0.03, z, (1.35 - Math.abs(w) * 0.8) * rnd(0.75, 1.2) * (0.5 + 0.5 * k));
          if (Math.random() < 0.16) G.fx.norm.spawn(x, y + 0.7, z, rnd(-0.15, 0.15), rnd(0.7, 1.2), rnd(-0.15, 0.15), rnd(1.0, 1.7), 0.25, 1.1, 0.09, 0.08, 0.075, 0.26, -0.2, 1);
        }
        // (going out: a thread of smoke off the black)
        if (dur - t < 0.5 && Math.random() < dt * 5) { const [a, b] = seg[(Math.random() * seg.length) | 0], q = a.clone().lerp(b, Math.random()); G.fx.norm.spawn(q.x, q.y + 0.1, q.z, 0, 0.6, 0, 1.6, 0.1, 0.7, 0.2, 0.19, 0.18, 0.3, -0.1, 0.8); }
        return t < dur;
      },
      dispose() { tails--; },
    });
  };
  const tailSnd = (pos, dur) => {
    G.sfx.make(pos, dur, 0.42, (s) => {
      s.nz({ f: [['bandpass', 700, 0.7, 1900, 0.16]], g: 0.6, a: 0.02, d: 0.26 }); s.nz({ buf: 'brown', f: [['bandpass', 240, 0.8]], g: 0.8, a: 0.12, d: dur * 0.85 }); s.nz({ buf: 'pink', f: [['bandpass', 1100, 0.6]], g: 0.16, a: 0.15, d: dur * 0.8 });
      for (let i = 0; i < 9; i++) s.nz({ t: s.t + rnd(0.1, dur * 0.85), f: [['bandpass', rnd(1400, 4200), 4]], g: rnd(0.12, 0.4), a: 0.0006, d: rnd(0.006, 0.02) });
    }, 0.3);
  };

  // ================================================================ 磁力弾 鉄くず
  // While it draws the foes in, every shot of theirs within r of it is drawn in as well and gone. Each screen has the foes' shots in the air
  // of its own, and does this to them itself
  F.scrap = (pt, r, dur) => { VX.scrap(pt.clone(), r, dur); };
  function grab(core, r, held) {
    for (const p of C.projectiles) {
      if (!p || p.owner !== 'enemy' || p.stuck || p.dead || p.pos.distanceTo(core) > r + (p.radius || 0.1)) continue;
      // (a foe's no more: it strikes no one, does not burst, only flies in)
      p.owner = 'remote'; p.dmg = 0; p.explode = 0; p.onEnd = p.onDetonate = p.onHitEnemy = p.onHitWorld = null; p.fuse = undefined; p.homing = 0; p.curve = 0; p.bounce = 0; p.sticky = false; p.mine = false; p.rest = false; p.cluster = 0; p.grav = 0; p.life = 3;
      held.push({ p, v: Math.max(9, p.vel.length() * 0.5), t: 0 });
    }
  }
  function reel(core, held, dt, all) {
    for (let i = held.length - 1; i >= 0; i--) {
      const h = held[i], p = h.p; if (!C.projectiles.includes(p)) { held.splice(i, 1); continue; }
      h.t += dt; h.v = Math.min(34, h.v + 45 * dt); _d.subVectors(core, p.pos); const l = _d.length();
      if (all || p.stuck || l < 0.45 || l < h.v * dt * 1.5 || h.t > 1.2) { held.splice(i, 1); const at = l < 2 ? core : p.pos.clone(); C.dropProjectile(p); G.fx.sparks(at, null, 7, 0xffd0a0, 4); clink(at); continue; }
      _d.divideScalar(l); p.vel.lerp(_d.multiplyScalar(h.v), Math.min(1, dt * 11));
    }
  }
  let clinkT = 0;
  const clink = (pos) => { const n = performance.now(); if (n - clinkT < 55) return; clinkT = n; G.sfx.make(pos, 0.3, 0.45, (s) => { s.nz({ f: [['bandpass', 3400, 2]], g: 0.5, a: 0.0006, d: 0.015 }); for (const f of [1240, 2570, 4100]) s.tn({ f0: s.vr(f, 0.12), g: 0.13, a: 0.0008, d: 0.16 }); }, 0.3); };
  VX.scrap = function (pt, r, dur) {
    const w = G.world, f = floorAt(pt.x, pt.y + 0.4, pt.z), core = pt.clone(); if (f !== null) { core.y = Math.max(core.y, f + 0.9); const c = w.raycast(V(pt.x, pt.y + 0.05, pt.z), UP, 1.2); if (c) core.y = Math.min(core.y, Math.max(pt.y, c.point.y - 0.3)); }
    // the iron that was lying about: nails and torn plate, off the floor round it (none from behind a wall)
    const N = low() ? 26 : 50, sets = [[nailG(), []], [plateG(), []]], floor = f === null ? core.y - 3 : f;
    for (let i = 0; i < N; i++) {
      const a = rnd(0, 6.283); let d = r * Math.sqrt(rnd(0.03, 1)); const c = w.raycast(core, V(Math.cos(a), 0, Math.sin(a)), d); if (c) d = Math.max(0.1, c.t - 0.2);
      const x = core.x + Math.cos(a) * d, z = core.z + Math.sin(a) * d, fl = floorAt(x, core.y + 0.1, z), nail = i % 5 < 2, k = nail ? rnd(0.13, 0.22) : rnd(0.07, 0.2);
      sets[nail ? 0 : 1][1].push({ p0: V(x, fl === null || core.y - fl > 5 ? core.y - rnd(0.3, 1.6) : fl + 0.03, z), p: V(), off: anyWay().multiplyScalar(rnd(0.1, 0.34)), t0: dur * (0.04 + 0.5 * d / r + rnd(0, 0.16)), tf: Math.min(1.3, dur) * rnd(0.24, 0.36), q: turn(), ax: anyWay(), w: rnd(6, 18), s: nail ? [k, k, k] : [k, k, k * rnd(0.6, 1.2)], c: rust(), sw: rnd(0.5, 1.9) });
    }
    const ms = sets.map(([g, L]) => { const o = put(inst(g, mat('iron'), L.length)); L.forEach((q, i) => o.setColorAt(i, _c.set(q.c))); return o; });
    const held = []; let t = 0;
    scrapSnd(core, dur);
    live.push({
      update(dt) {
        t += dt;
        if (t < dur) grab(core, r, held);
        reel(core, held, dt, t >= dur);
        const spin = t * 3 + 4 * t * t / dur, ca = Math.cos(spin), sa = Math.sin(spin), sh = 0.02 * smooth(dur * 0.6, dur, t);
        sets.forEach(([, L], j) => {
          L.forEach((q, i) => {
            const u = clamp((t - q.t0) / q.tf, 0, 1), e = Math.pow(u, 2.3);
            if (u <= 0) { q.p.copy(q.p0); const n = 0.02 * smooth(q.t0 - 0.2, q.t0, t); q.p.x += rnd(-n, n); q.p.y += rnd(0, n * 2); if (n > 0.012) q.q.premultiply(_q.setFromAxisAngle(q.ax, dt * 4)); } else {
              const tx = core.x + q.off.x * ca - q.off.z * sa, ty = core.y + q.off.y, tz = core.z + q.off.x * sa + q.off.z * ca, an = q.sw * e, rx = (q.p0.x - tx) * (1 - e), rz = (q.p0.z - tz) * (1 - e);
              q.p.set(tx + rx * Math.cos(an) - rz * Math.sin(an) + rnd(-sh, sh), q.p0.y + (ty - q.p0.y) * e + Math.sin(u * Math.PI) * 0.35 + rnd(-sh, sh), tz + rx * Math.sin(an) + rz * Math.cos(an) + rnd(-sh, sh));
              if (u < 1) q.q.premultiply(_q.setFromAxisAngle(q.ax, q.w * dt)); else { if (!q.in) { q.in = true; if (Math.random() < 0.35) G.fx.sparks(q.p, null, 2, 0xffd0a0, 2.5); } q.q.premultiply(_q.setFromAxisAngle(UP, (3 + 8 * t / dur) * dt)); }
            }
            ms[j].setMatrixAt(i, _m.compose(q.p, q.q, _s.set(q.s[0], q.s[1], q.s[2])));
          });
          ms[j].instanceMatrix.needsUpdate = true;
        });
        if (Math.random() < dt * 14) { const a = rnd(0, 6.28), d = r * rnd(0.3, 0.9); G.fx.norm.spawn(core.x + Math.cos(a) * d, floor + 0.1, core.z + Math.sin(a) * d, -Math.cos(a) * d * 1.3, 0.5, -Math.sin(a) * d * 1.3, 0.6, 0.12, 0.5, 0.36, 0.33, 0.29, 0.28, 0, 0.5); }
        if (t < dur) return true;
        // it bursts, and all of it is flung out again
        sets.forEach(([g, L]) => scatter(g, mat('iron'), L.map((q) => ({ p: q.p.clone(), v: q.off.clone().normalize().multiplyScalar(rnd(6, 13)).add(V(0, rnd(1.5, 5), 0)), s: q.s, c: q.c, q: q.q.clone() })), { life: 1.2, floor }));
        G.fx.sparks(core, null, 30, 0xffc890, 10); G.fx.dust(core, UP, 0x6a6258, 8);
        return false;
      },
      dispose() { for (const h of held) C.dropProjectile(h.p); held.length = 0; for (const o of ms) { drop(o); o.dispose(); } },
    });
  };
  const scrapSnd = (pos, dur) => {
    G.sfx.make(pos, dur + 0.7, 0.62, (s) => {
      s.tn({ type: 'sawtooth', f0: 46, f1: 128, fd: dur, g: 0.3, a: 0.05, d: dur, lp: 420 }); s.nz({ buf: 'brown', f: [['bandpass', 110, 1.4, 330, dur]], g: 0.8, a: 0.1, d: dur });
      for (let i = 0, n = 18; i < n; i++) { const t = s.t + dur * Math.pow(rnd(0.05, 1), 0.75), f = rnd(900, 3300), g = rnd(0.04, 0.13); s.nz({ t, f: [['bandpass', f * 1.3, 3]], g: g * 2.4, a: 0.0006, d: 0.012 }); s.tn({ t, f0: f, g, a: 0.0008, d: rnd(0.05, 0.18) }); s.tn({ t, f0: f * 2.31, g: g * 0.5, a: 0.0008, d: 0.07 }); }
      const e = s.t + dur; s.nz({ t: e, f: [['bandpass', 2600, 0.8]], g: 0.7, a: 0.001, d: 0.1 }); for (let i = 0; i < 10; i++) s.tn({ t: e + rnd(0.05, 0.6), f0: rnd(1100, 3900), g: rnd(0.02, 0.07), a: 0.0008, d: 0.12 });
    }, 0.35);
  };

  // ================================================================ 盾突進 破城槌
  // For the length of the charge what comes from any side is cut (from in front the shield's own guard, if that is more), and what it runs
  // into loses the whole of its shield at the blow (R.sm: abilities.js chargeHits)
  const RAM = { cut: 0.48, sm: 1e6 };
  F.ram = function (R) {
    R.ram = A.effStats(R.sk, { armor: RAM.cut }).armor; R.sm = RAM.sm;
    let st = 0.02, n = 0, i = 0;
    A.flow((dt) => {
      const pl = P(), over = A.charge !== R || R.area !== G.game.area;
      if (R.hit.size > n) { n = R.hit.size; const at = pl.pos.clone().addScaledVector(R.d, 0.95); at.y += 1.05; VX.ramHit(at, R.d.clone()); pl.addShake(0.3); }
      if (over || pl.dead) return false;
      if (R.going && (st -= dt) <= 0) { st = 0.055; if (pl.grounded) VX.ramWake(pl.pos.clone(), R.d.clone(), i++); }
      return true;
    }, 'sk_shieldrush');
  };
  const rg0 = A.rushGuard;
  A.rushGuard = function (dmg, info) {
    const d = rg0.apply(A, arguments), R = A.charge;
    if (!R || !R.ram || !(dmg > 0) || R.area !== G.game.area || info.fixed || info.src === 'dot' || info.src === 'fall') return d;
    if (d < dmg) return Math.min(d, dmg * (1 - R.ram));
    return dmg * (1 - R.ram);
  };
  // the ground ploughed up to both sides of the shield as it goes
  VX.ramWake = function (p, d, i) {
    const N = G.fx.norm, x = p.x + d.x * 0.9, z = p.z + d.z * 0.9;
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const sx = -d.z * s, sz = d.x * s, v = rnd(2.4, 5), u = rnd(0.3, 0.6);
      N.spawn(x + sx * u, p.y + rnd(0.05, 0.3), z + sz * u, sx * v + d.x * 5, rnd(0.6, 2.2), sz * v + d.z * 5, rnd(0.6, 1.0), 0.22, rnd(1.0, 1.7), 0.46, 0.42, 0.36, 0.46, 0.6, 3.2);
      N.spawn(x + sx * u, p.y + 0.08, z + sz * u, sx * v * 1.5 + d.x * 7, rnd(2, 4.5), sz * v * 1.5 + d.z * 7, 0.6, rnd(0.04, 0.09), 0.04, 0.27, 0.25, 0.22, 1, 13, 0.4);
    }
    G.fx.sparks(V(x - d.z * rnd(-0.4, 0.4), p.y + 0.12, z + d.x * rnd(-0.4, 0.4)), V(-d.x * 0.3, 0.5, -d.z * 0.3), 5, 0xffc890, 6);
    if (i % 2 === 0) G.fx.decal(V(p.x, p.y + 0.02, p.z), UP, 'crack', rnd(0.9, 1.3), true);
    if (i % 2 === 0) G.sfx.make(p, 0.35, 0.6, (s) => { s.nz({ buf: 'brown', f: [['lowpass', 260, 0.9, 90, 0.2]], g: 1.4, a: 0.004, d: 0.22 }); s.nz({ f: [['bandpass', s.vr(1900, 0.2), 1.6]], g: 0.2, a: 0.01, d: 0.12 }); s.tn({ type: 'triangle', f0: 74, f1: 40, fd: 0.1, g: 0.5, a: 0.002, d: 0.16 }); }, 0.3);
  };
  // the iron met
  VX.ramHit = function (p, d) {
    const N = G.fx.norm, f = floorAt(p.x, p.y, p.z);
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + rnd(0, 0.3), u = Math.cos(a), w = Math.sin(a), v = rnd(4, 8); N.spawn(p.x, p.y, p.z, -d.z * u * v + d.x * 2, w * v * 0.8, d.x * u * v + d.z * 2, rnd(0.45, 0.75), 0.2, rnd(0.9, 1.5), 0.5, 0.46, 0.4, 0.4, 0.2, 4.5); }
    G.fx.sparks(p, d, 34, 0xffd8a0, 11); scatter(plateG(), mat('iron'), scraps(low() ? 4 : 8, p, 7), { life: 0.9, floor: f });
    if (f !== null && p.y - f < 2.2) { const q = V(p.x, f + 0.02, p.z); G.fx.decal(q, UP, 'crack', 2.1, true); G.fx.debris(q, G.world.mats.rock, 6, 0.16, 5); G.fx.dust(q, UP, 0x8a8070, 8); }
    G.sfx.make(p, 1.5, 1.05, (s) => {
      s.nz({ f: [['bandpass', 2300, 0.8]], g: 0.9, a: 0.0008, d: 0.04 }); s.nz({ buf: 'brown', f: [['lowpass', 340, 0.9, 70, 0.4]], g: 1.9, a: 0.001, d: 0.42 }); s.tn({ type: 'triangle', f0: 118, f1: 34, fd: 0.16, g: 1, a: 0.001, d: 0.4 });
      for (const [q, g, l] of [[163, 0.3, 0.9], [287, 0.2, 0.7], [471, 0.14, 0.5], [829, 0.09, 0.36], [1390, 0.05, 0.22]]) s.tn({ f0: s.vr(q, 0.02), f1: q * 0.985, g, a: 0.001, d: l });
    }, 0.55);
  };

  // ================================================================ 氷槍 氷柱
  // Where the spear ends, in a wall or the ground, ice grows out of it; ICI.t s after it breaks: ICI.k of the spear's own damage to all
  // within ICI.r m, and its ice laid on them
  const ICI = { t: 2, r: 3, k: 0.6 };
  F.ICICLE = ICI;
  function icicle(p) {
    p.onHitWorld = A.withSk('icespear', (wh) => {
      const at = wh.point.clone(), n = wh.normal ? wh.normal.clone() : UP.clone(), d = p.vel.clone().normalize(), dmg = p.dmg * ICI.k, area = G.game.area;
      VX.icicle(at, n, d, ICI.t);
      A.task(() => {
        if (G.game.area !== area) return;
        VX.icicleBreak(at, n, ICI.r);
        const c = at.clone().addScaledVector(n, 0.35);
        for (const e of struck(c, ICI.r)) {
          C.damageEnemy(e, dmg, { src: 'skill', sk: 'icespear', rk: p.info && p.info.rk, proc: true, noMarker: true, knock: 3, dir: e.centerPos().sub(c).setY(0.2).normalize() });
          if (e.alive && e.hp > 0) G.Elem.give(e, 'ice');
        }
      }, ICI.t);
    });
  }
  const ices = [];
  // at, n: where it stands and which way the wall faces; d: the way the spear came; T: how long it stands
  VX.icicle = function (at, n, d, T) {
    const N = 10, m = put(inst(crystalG(), mat('ice'), N)), L = [], ax = n.clone().multiplyScalar(0.9).addScaledVector(d, -0.55).normalize();
    const s1 = V().crossVectors(ax, Math.abs(ax.y) < 0.9 ? UP : V(1, 0, 0)).normalize(), s2 = V().crossVectors(ax, s1), c = at.clone().addScaledVector(ax, 0.6);
    for (let i = 0; i < N; i++) {
      const a = i * 2.4 + rnd(0, 0.5), u = V().addScaledVector(s1, Math.cos(a)).addScaledVector(s2, Math.sin(a)), h = i ? rnd(0.42, 1.12) : 1.8, dir = ax.clone().addScaledVector(u, i ? rnd(0.28, 0.85) : 0.05).normalize();
      L.push({ p: at.clone().addScaledVector(n, -0.12).addScaledVector(u, i ? rnd(0.08, 0.26) : 0), q: new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6.28))), dir, h, w: i ? h * rnd(0.12, 0.17) : 0.2, t0: i ? 0.03 + i * 0.014 : 0, c: rnd(0.9, 1.04) });
    }
    const it = { at: at.clone(), L, broken: false }; ices.push(it);
    G.fx.iceBurst(c, 12, 4, 1); G.fx.decal(at.clone().addScaledVector(n, 0.02), n, 'crack', 1.1); iceSnd(at, T);
    let t = 0, k = 0;
    live.push({
      update(dt) {
        t += dt; const tr = smooth(T * 0.5, T, t), wh = smooth(T * 0.45, T * 0.95, t);
        L.forEach((q, i) => {
          const u = clamp((t - q.t0) / 0.11, 0, 1), g = Math.max(1e-4, u * (2 - u)), j = 0.014 * tr * tr;
          m.setMatrixAt(i, _m.compose(_d.set(q.p.x + rnd(-j, j), q.p.y + rnd(-j, j), q.p.z + rnd(-j, j)), q.q, _s.set(q.w * (0.6 + 0.4 * g), q.h * g, q.w * (0.6 + 0.4 * g))));
          m.setColorAt(i, _c.setRGB((0.56 + 0.44 * wh) * q.c, (0.7 + 0.3 * wh) * q.c, (0.8 + 0.2 * wh) * q.c));   // (clear at first; it goes white as it cracks through)
        });
        m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
        if (Math.random() < dt * 9) G.fx.norm.spawn(c.x + rnd(-0.4, 0.4), c.y + rnd(-0.3, 0.3), c.z + rnd(-0.4, 0.4), rnd(-0.1, 0.1), -0.25, rnd(-0.1, 0.1), 1.5, 0.25, 0.9, 0.8, 0.85, 0.9, 0.2, 0.05, 0.6);
        if (k < 3 && t > T * [0.55, 0.76, 0.91][k]) { k++; const q = L[k === 3 ? 0 : k * 2]; G.fx.iceBurst(q.p.clone().addScaledVector(q.dir, q.h * 0.6), 4 + k * 3, 2.4, 0.7); }
        return !it.broken && t < T + 0.6;
      },
      dispose() { const i = ices.indexOf(it); if (i >= 0) ices.splice(i, 1); drop(m); m.dispose(); },
    });
  };
  VX.icicleBreak = function (at, n, r) {
    let it = null, bd = 0.7; for (const o of ices) { const d = o.at.distanceTo(at); if (!o.broken && d < bd) { bd = d; it = o; } } if (it) it.broken = true;
    const c = at.clone().addScaledVector(n, 0.5), f = floorAt(c.x, c.y + 0.1, c.z), out = [], L = it ? it.L : [{ p: at, dir: n, h: 1.4 }], N = low() ? 20 : 42;
    for (let i = 0; i < N; i++) { const q = L[i % 3 ? 0 : i % L.length], u = Math.random(), p = q.p.clone().addScaledVector(q.dir, q.h * u), v = anyWay().addScaledVector(n, 0.8).multiplyScalar(rnd(3, 9)), k = rnd(0.1, 0.42) * (1 - 0.4 * u); out.push({ p, v: v.setY(v.y + rnd(0.5, 3)), s: [k * rnd(0.12, 0.26), k, k * rnd(0.12, 0.26)], c: Math.random() < 0.5 ? 0xe6eef3 : 0xb4c8d4 }); }
    scatter(crystalG(), mat('ice'), out, { life: 1.25, floor: f });
    G.fx.iceBurst(c, 34, 8, 1.5);
    for (let i = 0; i < 18; i++) { const d = anyWay().addScaledVector(n, 0.4), v = r * rnd(1.1, 2.2); G.fx.norm.spawn(c.x, c.y, c.z, d.x * v, d.y * v * 0.6, d.z * v, rnd(0.7, 1.2), 0.3, rnd(1.1, 1.9), 0.8, 0.85, 0.9, 0.36, 0.1, 2.6); }
    if (f !== null && c.y - f < 1.9) VX.nova(V(c.x, f, c.z), r, 0.14, { style: 'ice', dome: false }); else G.fx.flash(c, 0xd8e8f4, 26, 0.2, 9);
    G.sfx.make(at, 1.2, 0.95, (s) => {
      s.nz({ f: [['highpass', 2600, 0.8]], g: 0.9, a: 0.0006, d: 0.09 }); s.nz({ f: [['bandpass', 1300, 0.9, 500, 0.2]], g: 0.9, a: 0.001, d: 0.2 }); s.nz({ buf: 'brown', f: [['lowpass', 300, 0.8]], g: 1.1, a: 0.001, d: 0.24 });
      for (let i = 0; i < 22; i++) { const t = s.t + Math.pow(Math.random(), 1.7) * 0.75; s.tn({ t, f0: rnd(2100, 6200), g: rnd(0.02, 0.085), a: 0.0006, d: rnd(0.03, 0.14) }); if (i % 3 === 0) s.nz({ t, f: [['bandpass', rnd(3000, 6500), 5]], g: 0.2, a: 0.0006, d: 0.012 }); }
    }, 0.45);
  };
  // (it grows; then three cracks run through it, each nearer the last)
  const iceSnd = (pos, T) => {
    G.sfx.make(pos, T, 0.6, (s) => {
      s.nz({ f: [['bandpass', 2400, 1.2, 5200, 0.14]], g: 0.6, a: 0.004, d: 0.17 }); s.nz({ buf: 'brown', f: [['lowpass', 500, 0.8]], g: 0.9, a: 0.001, d: 0.12 }); for (let i = 0; i < 7; i++) s.tn({ t: s.t + i * 0.018, f0: rnd(1800, 4200), g: 0.06, a: 0.001, d: 0.09 });
      [0.55, 0.76, 0.91].forEach((u, i) => { const t = s.t + T * u; s.nz({ t, f: [['bandpass', 3100 - i * 500, 2.2]], g: 0.45 + 0.2 * i, a: 0.0006, d: 0.03 }); s.tn({ t, type: 'triangle', f0: 620 - 90 * i, f1: 300, fd: 0.04, g: 0.2 + 0.08 * i, a: 0.0008, d: 0.07 }); });
    }, 0.35);
  };

  // ================================================================ 水弾 水たまり
  // The water lies where it burst, or on the floor under it (PUD.up m down at most), as wide as the burst: whoever stands in it is wet
  const PUD = { t: 6, up: 8, tick: 0.5 };
  F.PUDDLE = PUD;
  F.puddle = function (p, r) {
    const d = p.vel.lengthSq() > 0.01 ? p.vel.clone().normalize() : V(0, -1, 0), x = p.pos.x - d.x * 0.25, y = p.pos.y - d.y * 0.25, z = p.pos.z - d.z * 0.25; let f = floorAt(x, y + 0.3, z);
    if (f === null || y - f > PUD.up) return;
    const wz = G.Water && G.Water.at ? G.Water.at(V(x, f, z), 0.6, 1.2) : null; if (wz) f = Math.max(f, (wz.y || 0) + 0.06);
    const c = V(x, f, z), o = C.zone(c, r, PUD.t, 'puddle', 0), area = G.game.area; let tk = 0;
    A.flow((dt) => {
      if (G.game.area !== area || !C.zones.includes(o)) return false;
      if ((tk -= dt) > 0) return true; tk += PUD.tick;
      for (const e of E.inRadius(c, r)) { if (e.ally || (e.flyer ? e.pos.y - c.y > 1.2 && !e.boss : Math.abs(e.pos.y - c.y) > 1.6 && !e.boss) || (G.Shrine && G.Shrine.cut(c, e.pos))) continue; G.Elem.give(e, 'water'); }
      return true;
    }, 'waterbolt');
  };
  function puddleLook(z, dt) {
    const p = z.pos, r = z.r, left = z.dur - z.t, D = G.fx.drops;
    if (!z.vx || z.vx.dead) {
      if (left < 0.4) return;
      if (z.t < 0.3) {   // (it comes down all at once: a crown of it thrown up, a slap)
        for (let i = 0, n = low() ? 18 : 40; i < n; i++) { const a = rnd(0, 6.283), q = r * rnd(0.15, 0.7), v = rnd(1.2, 3.6); D.spawn(p.x + Math.cos(a) * q, p.y + 0.08, p.z + Math.sin(a) * q, Math.cos(a) * v, rnd(1.8, 4.4), Math.sin(a) * v, rnd(0.45, 0.8), rnd(0.008, 0.018), 0.6, 0.66, 0.7, 9.8, 0.4, 0.022); }
        for (let i = 0; i < 9; i++) { const a = rnd(0, 6.283); G.fx.norm.spawn(p.x + Math.cos(a) * r * 0.4, p.y + 0.2, p.z + Math.sin(a) * r * 0.4, Math.cos(a) * 2.2, rnd(0.6, 1.5), Math.sin(a) * 2.2, 0.8, 0.3, 1.2, 0.68, 0.73, 0.76, 0.26, 1.2, 2); }
        G.sfx.make(p, 0.8, 0.6, (s) => { s.nz({ f: [['lowpass', 1500, 0.7, 380, 0.3]], g: 0.9, a: 0.004, d: 0.3 }); s.nz({ t: s.t + 0.06, f: [['bandpass', 2600, 0.8]], g: 0.25, a: 0.03, d: 0.4 }); for (let i = 0; i < 7; i++) s.tn({ t: s.t + rnd(0.12, 0.7), f0: rnd(420, 900), f1: rnd(1000, 1700), fd: 0.05, g: 0.07, a: 0.003, d: 0.05 }); }, 0.3);
      }
      z.vx = VX.area(p, r, 'water', Infinity, { alpha: 0.9, lease: 0.3, fadeIn: 0.12, grow: z.t < 0.3 ? 0.4 : 0 });
    }
    z.vx.touch(); z.vx.pos.copy(p); if (left < 0.7) z.vx.end(Math.max(0.05, left));
    // (feet in it)
    z._sp = (z._sp || 0) - dt;
    if (z._sp <= 0 && left > 0.5) {
      z._sp = 0.16;
      for (const e of E.list) { if (!e.alive || e.flyer || Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > r || Math.abs(e.pos.y - p.y) > 0.6 || !(Math.hypot(e.pos.x - (e._pdx || 0), e.pos.z - (e._pdz || 0)) > 0.15)) continue; e._pdx = e.pos.x; e._pdz = e.pos.z; for (let i = 0; i < 4; i++) D.spawn(e.pos.x + rnd(-0.25, 0.25), p.y + 0.08, e.pos.z + rnd(-0.25, 0.25), rnd(-1.2, 1.2), rnd(1, 2.4), rnd(-1.2, 1.2), 0.4, 0.01, 0.6, 0.66, 0.7, 9.8, 0.4, 0.018); }
    }
    if (Math.random() < dt * 5) { const a = rnd(0, 6.283), q = r * Math.sqrt(Math.random()) * 0.85; D.spawn(p.x + Math.cos(a) * q, p.y + 0.05, p.z + Math.sin(a) * q, 0, rnd(0.6, 1.1), 0, 0.22, 0.007, 0.66, 0.71, 0.74, 9.8, 0.2, 0.012); }
  }

  // ================================================================ 鉄杭 くさび
  // The stake stays where it struck (in a foe it goes where he goes; he falls, it falls) and bursts WED.t s after: WED.k of its blow to all
  // within WED.r m
  const WED = { t: 2, r: 4, k: 0.6 };
  F.WEDGE = WED;
  function rider(e, pt) {
    const pos = pt.clone(), off = e ? pt.clone().sub(e.centerPos()) : null; let vy = 0, fl = null;
    if (off) off.clampLength(0, (e.radius || 0.5) + 0.25);
    return { pos, on: () => !!(e && e.alive && !e.dying && !e.removed), step(dt) { if (!e) return; if (this.on()) { pos.copy(e.centerPos()).add(off); return; } if (fl === null) { const q = floorAt(pos.x, pos.y + 0.2, pos.z); fl = q === null ? pos.y : q + 0.06; } vy -= 14 * dt; pos.y = Math.max(fl, pos.y + vy * dt); } };
  }
  // pt: where it struck; e: the foe it is in (null: none); dmg: what it did there; dir: its way; nailed: 縫い付け draws the stake in him already
  F.wedge = A.withSk('sk_pile', function (pt, e, dmg, dir, nailed) {
    const at = pt.clone().addScaledVector(dir, -0.12), S = rider(e, at), area = G.game.area; let t = 0;
    VX.wedge(e ? ref(e) : null, at, dir.clone(), WED.t, nailed ? 1 : 0);
    A.flow((dt) => {
      if (G.game.area !== area) return false;
      t += dt; S.step(dt); if (t < WED.t) return true;
      const c = S.pos.clone(); VX.wedgeBurst(c, dir.clone(), WED.r); { const pl = P(), d = pl.pos.distanceTo(c); if (d < 26) pl.addShake(0.3 * (1 - d / 30), c); }
      for (const o of struck(c, WED.r)) C.damageEnemy(o, dmg * WED.k, { src: 'skill', sk: 'sk_pile', shieldMul: 1.5, knock: 5, dir: o.centerPos().sub(c).setY(0.3).normalize(), proc: true, noMarker: true });
      return false;
    }, 'sk_pile');
  });
  const wedges = [];
  VX.wedge = function (e0, at, dir, T, bare) {
    const S = rider(e0 === null || e0 === undefined ? null : foeOf(e0), at), g = bare ? null : stake(), it = { pos: S.pos, done: false }, aim = dir.clone(); let t = 0, sp = 0; wedges.push(it);
    wedgeSnd(at, T);
    live.push({
      update(dt) {
        // (one shot through them all stands in the wall as it is: this one takes its place)
        if (!t) for (let i = C.projectiles.length - 1; i >= 0; i--) { const p = C.projectiles[i]; if (p.kind === 'harpoon' && p.owner !== 'enemy' && p.stuck && p.pos.distanceTo(at) < 0.8) C.dropProjectile(p); }
        t += dt; S.step(dt); const k = clamp(t / T, 0, 1), p = S.pos, h = k * k, j = 0.004 + 0.022 * k * k * k;
        if (g) {
          g.position.set(p.x - aim.x * 0.42 + rnd(-j, j), p.y - aim.y * 0.42 + rnd(-j, j), p.z - aim.z * 0.42 + rnd(-j, j)); g.lookAt(g.position.x - aim.x, g.position.y - aim.y, g.position.z - aim.z);
          g.material.emissiveIntensity = 1.9 * h * (0.86 + 0.14 * Math.sin(t * (18 + 40 * k)));
        }
        // (it spits: more and more as the iron gives)
        sp += dt * (3 + 46 * h); const b = V(p.x - aim.x * 0.5, p.y - aim.y * 0.5, p.z - aim.z * 0.5);
        for (; sp > 1; sp--) G.fx.sparks(b, V(-aim.x, 0.4, -aim.z), 1, k > 0.6 ? 0xffb070 : 0xff8a40, 3 + 3 * k);
        if (Math.random() < dt * (2 + 9 * k)) G.fx.norm.spawn(b.x, b.y, b.z, rnd(-0.1, 0.1), rnd(0.5, 0.9), rnd(-0.1, 0.1), 1.0, 0.06, 0.5, 0.28, 0.26, 0.25, 0.32, -0.1, 0.8);
        return !it.done && t < T + 0.6;
      },
      dispose() { const i = wedges.indexOf(it); if (i >= 0) wedges.splice(i, 1); if (g) { g.material.emissiveIntensity = 0; give('stake', g); } },
    });
  };
  VX.wedgeBurst = function (c, dir, r) {
    let it = null, bd = 2.5; for (const o of wedges) { const d = o.pos.distanceTo(c); if (!o.done && d < bd) { bd = d; it = o; } } if (it) it.done = true;
    const f = floorAt(c.x, c.y + 0.1, c.z), b = V(c.x - dir.x * 0.3, c.y - dir.y * 0.3, c.z - dir.z * 0.3), N = low() ? 10 : 22, wh = G.world.raycast(b, dir, 1.2);
    scatter(plateG(), mat('iron'), scraps(N, b, 12), { life: 1.2, floor: f });
    G.fx.sparks(b, null, 44, 0xffb060, 13); G.fx.flash(b, 0xffb070, 40, 0.13, 9); G.fx.smoke(b, 6, 1.0, 0x3a3430, 0.9, 1.4);
    for (let i = 0; i < 14; i++) { const d = anyWay(), v = r * rnd(1.2, 2.4); G.fx.norm.spawn(b.x, b.y, b.z, d.x * v, d.y * v * 0.5 + 0.6, d.z * v, rnd(0.5, 0.9), 0.25, rnd(1.0, 1.7), 0.42, 0.38, 0.33, 0.42, 0.1, 3.4); }
    if (wh) { const q = wh.point.clone().addScaledVector(wh.normal, 0.03); G.fx.decal(q, wh.normal, 'crack', 2.2); G.fx.debris(q, G.world.mats.rock, 9, 0.2, 7); G.fx.dust(q, wh.normal, 0x7a6e5e, 10); }
    if (f !== null && c.y - f < 2.4) VX.nova(V(c.x, f, c.z), r, 0.15, { style: 'shock', dome: false });
    G.sfx.make(c, 1.3, 1.1, (s) => {
      s.nz({ f: [['highpass', 1500, 0.8]], g: 1, a: 0.0006, d: 0.05 }); s.nz({ f: [['bandpass', 900, 0.8, 260, 0.25]], g: 1, a: 0.001, d: 0.28 }); s.nz({ buf: 'brown', f: [['lowpass', 480, 0.8, 80, 0.5]], g: 1.8, a: 0.001, d: 0.5 }); s.tn({ type: 'triangle', f0: 150, f1: 38, fd: 0.14, g: 0.95, a: 0.001, d: 0.3 });
      for (const [q, g, l] of [[523, 0.16, 0.5], [1180, 0.11, 0.4], [1960, 0.07, 0.3], [3210, 0.04, 0.2]]) s.tn({ f0: s.vr(q, 0.04), g, a: 0.0008, d: l });
      for (let i = 0; i < 9; i++) s.tn({ t: s.t + rnd(0.2, 0.95), f0: rnd(1500, 4200), g: rnd(0.02, 0.06), a: 0.0008, d: 0.09 });
    }, 0.5);
  };
  // (the iron groans and ticks, faster and higher, till it gives)
  const wedgeSnd = (pos, T) => {
    G.sfx.make(pos, T, 0.6, (s) => {
      s.tn({ type: 'sawtooth', f0: 62, f1: 176, fd: T, g: 0.16, a: 0.3, d: T * 0.95, lp: 700 });
      for (let i = 0, t = 0.12, gap = 0.36; t < T - 0.03; i++, t += gap, gap = Math.max(0.045, gap * 0.8)) { const u = t / T; s.nz({ t: s.t + t, f: [['bandpass', 1500 + 1700 * u, 5]], g: 0.25 + 0.4 * u, a: 0.0006, d: 0.018 }); s.tn({ t: s.t + t, f0: 760 + 900 * u, g: 0.07 + 0.09 * u, a: 0.0008, d: 0.06 }); }
    }, 0.3);
  };

  // ================================================================ 毒霧 風下
  // The murk goes the way it was thrown, DRF.v m every second; along a wall it meets, never through it, never out over a drop. Its own zone and
  // the copies of it on the other screens (coop/fxsync.js: the zone's drift) are moved by the same rule, here
  const DRF = { v: 1.5 };
  F.DRIFT = DRF;
  F.wind = function (c) {
    const pl = P(); let x = c.x - pl.pos.x, z = c.z - pl.pos.z, l = Math.hypot(x, z);
    if (l < 0.8) { const f = pl.forward(); x = f.x; z = f.z; l = Math.hypot(x, z); }
    if (l < 1e-4) { x = -Math.sin(pl.yaw); z = -Math.cos(pl.yaw); l = 1; }
    G.sfx.whoosh(0.9, 0.4);
    return [x / l, z / l];
  };
  function drift(z, dt) {
    const w = G.world, p = z.pos, n = DRF.v * dt; if (!(n > 0) || !w) return;
    let x = z.drift[0], q = z.drift[1]; const keep = Math.min(1.2, z.r * 0.3) + n, o = V(p.x, p.y + 0.7, p.z), wh = w.raycast(o, V(x, 0, q), keep);
    if (wh) {
      const k = x * wh.normal.x + q * wh.normal.z; x -= k * wh.normal.x; q -= k * wh.normal.z;
      const l = Math.hypot(x, q); if (l < 0.2 || w.raycast(o, V(x / l, 0, q / l), keep)) return;
    }
    const fl = floorAt(p.x + x * n, p.y + 1.3, p.z + q * n);
    if (fl === null || Math.abs(fl - p.y) > 1.25) return;
    p.x += x * n; p.z += q * n; p.y += clamp(fl - p.y, -4 * dt, 4 * dt);
  }
  // the wind in it: rags of the murk torn off its top and carried on ahead, its rear edge trailing after
  function driftLook(z, dt) {
    const p = z.pos, r = z.r, [x, q] = z.drift, k = Math.min(1, (z.dur - z.t) * 2), N = G.fx.norm;
    for (let n = 0, m = dt * r * 3.2 * k * (low() ? 0.6 : 1); n < m || Math.random() < m - n; n++) {
      if (n > 5) break;
      const s = rnd(-0.85, 0.85) * r, a = rnd(-0.9, 0.75) * Math.sqrt(Math.max(0, r * r - s * s)), v = rnd(2.2, 3.8), h = rnd(0.25, 1.5);
      N.spawn(p.x + x * a - q * s, p.y + h, p.z + q * a + x * s, x * v, rnd(-0.05, 0.25), q * v, rnd(1.1, 1.9), 0.4, rnd(1.3, 2.4), 0.3, 0.31, 0.16, 0.26 * k, -0.02, 0.35);
    }
    if (Math.random() < dt * r * 1.2 * k) { const s = rnd(-0.8, 0.8) * r, a = -Math.sqrt(Math.max(0, r * r - s * s)); N.spawn(p.x + x * a - q * s, p.y + 0.12, p.z + q * a + x * s, x * 0.7, 0.04, q * 0.7, 2.4, 0.5, 1.7, 0.28, 0.29, 0.15, 0.3 * k, 0, 0.4); }
    if (Math.random() < dt * 4 * k) { const s = rnd(-1, 1) * r * 0.8; N.spawn(p.x - q * s, p.y + 0.06, p.z + x * s, x * 4.2, rnd(0.2, 0.6), q * 4.2, 0.7, 0.035, 0.03, 0.2, 0.18, 0.12, 0.9, 0.8, 0.5); }   // (grit and dead leaves along the ground)
  }
  const zt0 = VX.zoneTick;
  VX.zoneTick = function (z, dt) {
    if (z.drift) drift(z, dt);
    if (z.kind === 'puddle') puddleLook(z, dt);
    zt0.apply(VX, arguments);
    if (z.drift) driftLook(z, dt);
  };
})();
