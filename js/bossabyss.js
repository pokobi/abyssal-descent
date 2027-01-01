'use strict';
// The deep form of a guardian (2026-12-11, in the game 2026-12-12): the last guardian of the extra mode (every level) is whatever guardian
// the draw gives its area (runplan.js R.bossSetFor) made bigger, sunk dark, wrapped in a light of the difficulty's colour - and fought on the last field
// (fieldgen.js F.finalArena: the 7x7 floating tiles that fall away and come back, bosses6.js BS.terrain). A group (extra 5 and up:
// R.bossCount) stands there in it too, every one of them deep, sharing one guardian's health as any group does (multiboss.js).
// The other difficulties, and every guardian met before the last area, are as they were. The dev menu (devmode.js) and ?abyss=<id> still
// put one chosen guardian there.
//
// How a guardian is made bigger without touching its own code: it goes on thinking in its own measure. While its update runs, the
// floor plan (x and z) is shrunk about the middle of the field by its size k - you, its own place, its body, what it made before - and
// every place it hands to the world on the way (a warning circle or lane, a shot, a cloud of dust, a pool of fire, a sound, a foe it
// calls, a question about walls) is carried back out by k, with the radii of what it draws and hurts. So the reach of each swing, the
// circles and lanes, the length of a charge, the spread of a hail come out k times as wide, and its body is drawn k times as big.
// Heights stay in metres: what you jump over is as high as it was, its leaps go as high. A blow that lands, a sound, a foe called,
// its fall: done in the world's own measure (you and the guardian are put back where you are for that call).
(function () {
  const BS = G.bosses, U = G.U, V = G.U.V;
  const A = (G.BossAbyss = {});
  // ---- the trial ----
  A.PROTO = ['minotaur', 'cerberus', 'lich']; // a man-shaped brawler, a beast on four legs with three heads, a caster that floats
  A.SIZE = {}; // how much bigger each one is: none, its own size (the owner's word, 2026-12-18; it was twice from 2026-12-11)
  A.SIZE0 = 1; // (any other guardian)
  // ---- its strength: everything the trial changes is here (the growth with depth is the last area's own, as for every guardian) ----
  A.HP_K = 2.6; // health x this
  A.DMG_K = 1; // blows x this
  A.TEMPO = (k) => 1 / Math.sqrt(k); // a giant moves and winds up slower: its own clock runs at this (1.6x: 0.79)
  A.PITCH = (k) => Math.pow(k, -0.35); // its voice lower
  // (one already named of the abyss - 深淵の紡ぎ女 - is not named twice over: 深淵の大紡ぎ女, ABYSSAL GREAT WEAVER)
  A.nameOf = (id) => { const n = (G.BOSS_BY_ID[id] && G.BOSS_BY_ID[id].name) || id; return /^深淵の/.test(n) ? n.replace(/^深淵の/, '深淵の大') : '深淵の' + n; };
  A.titleOf = (id) => { const t = (G.BOSS_BY_ID[id] && G.BOSS_BY_ID[id].title) || ''; return /^ABYSSAL /.test(t) ? t.replace(/^ABYSSAL /, 'ABYSSAL GREAT ') : 'ABYSSAL ' + t; };

  // ---------------------------------------------------------------- how it is reached
  A.pick = null; // the guardian the last area of a run is given in its deep form (dev menu, ?abyss=: one, on its own, of any difficulty)
  // guardians that keep their own form even there (every guardian was tried in its deep form, tests/bossabyss_test.js ALL=): the brood
  // mother climbs to its nest on a hall's wall (the last field has none), the twin knights walk two bodies of their own the measure does not
  // carry, the serpent burrows under a floor the last field does not have. None is in the pool of extra's last area: never met there
  A.PLAIN = ['broodmother', 'twins', 'wyrm'];
  A.can = (id) => !!G.BOSS_BY_ID[id] && !!BS.has && BS.has(id) && !/^sovereign/.test(id) && !A.PLAIN.includes(id);
  // ids: the guardians of the area's hall (one, or a group). All of them deep, or none (a group is never half of one kind)
  A.on = function (n, ids) {
    const R = G.Run, L = [].concat(ids).filter(Boolean);
    if (!R || !L.length || !R.isLast(n) || !R.isBoss(n)) return false;
    if (A.pick) return L.includes(A.pick) && A.can(A.pick);
    return !!R.cur && R.cur.id === 'extra' && L.every(A.can);
  };
  { const fa = BS.forArea; BS.forArea = function (n) { return A.pick && G.Run && G.Run.isLast(n) && G.Run.isBoss(n) && G.BOSS_BY_ID[A.pick] ? A.pick : fa.apply(BS, arguments); }; }
  // the last area of the run: the last field, given the guardians' names (w.abyss the first, w.abyssIds all), with what the fight lays on
  // the floor made now (its warm-up compiles it)
  { const LG = G.LevelGen, lb = LG.boss;
    LG.boss = function (area, seed, id) {
      if (!A.on(area, id) || !G.FieldGen || !G.FieldGen.finalArena) return lb.apply(LG, arguments);
      const ids = [].concat(id).filter(Boolean), w = G.FieldGen.finalArena(area, seed);
      w.abyss = ids[0]; w.abyssIds = ids;
      // a dim glow of its colour on the floor under it (kept faint: the warnings laid on the floor are read through it)
      // (one for each guardian of the hall)
      w.abyssPools = ids.map(() => {
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: A.glowCol(w), map: G.Tex.spr.soft, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        pool.rotation.x = -Math.PI / 2; pool.position.set(w.arenaCenter.x, 0.03, w.arenaCenter.z); pool.renderOrder = 1; w.group.add(pool);
        return pool;
      });
      // the falling floor's clock: one for the whole fight, however many guardians stand on it
      w.abyssFl = { tr: { phase: 1, _restoreQ: [] }, st: 0, ft: 10, restored: false };
      // its glow: tongues and a halo of its own light, drawn after the sky (the game's own particles are drawn before it, and the sky is
      // laid only where nothing stands: a glow over the night would be lost). Made like the game's own (fx.js), so no new shader comes of them
      const F0 = G.fx.flame, A0 = G.fx.add;
      if (F0 && A0) {
        w.abyssFlame = new F0.constructor(1200, true, G.Tex.spr.flame, { atlas: 2, tilt: 0.26, spin: 0.45 });
        w.abyssGlow = new A0.constructor(700, true, G.Tex.spr.soft);
        for (const ps of [w.abyssFlame, w.abyssGlow]) { ps.pts.renderOrder = 55; w.group.add(ps.pts); }
      }
      // (a sample of its light shell, drawn with nothing in it, under the floor: its shader made with the field's)
      const ws = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), shellMat(w));
      ws.position.set(w.arenaCenter.x, -3, w.arenaCenter.z); ws.renderOrder = 56; ws.frustumCulled = false; w.group.add(ws);
      w.abyssShellWarm = ws;
      return w;
    };
  }
  // ?abyss=<id>: straight into a run of extra (&lv=n) at its last area; &stay=1 only marks the page (a shared game's guest)
  {
    const qs = new URLSearchParams(location.search), qp = qs.get('abyss');
    if (qp) {
      A.pick = qp;
      if (!qs.has('stay')) {
        const t0 = performance.now(), iv = setInterval(() => {
          const GM = G.game, ld = document.getElementById('loading');
          if (performance.now() - t0 > 180000) { clearInterval(iv); return; }
          if (!GM || GM.state !== 'title' || !ld || !ld.classList.contains('done')) return;
          clearInterval(iv);
          if (!G.BOSS_BY_ID[qp]) { G.ui.toast('その守護者はいない: ' + qp, 'warn'); A.pick = null; return; }
          if (G.save.data.settings) G.save.data.settings.askTutorial = false;
          GM.startRun({ id: 'extra', lv: Math.max(1, Math.min(G.Run.XMAX, +qs.get('lv') || 1)) }, null); GM.run.dev = true;
          setTimeout(() => { const n = G.Run.areas(); GM.area = n; GM.enterArea(n, 'boss'); }, 400);
        }, 250);
      }
    }
  }

  // hints that hold on the last field: a part that speaks of a wall, a pillar or cover is left out
  A.hints = (t) => String(t).split('　|　').filter((x) => !/壁(?!紙)|柱|遮蔽/.test(x)).join('　|　');
  // (which guardian: the run's own draw, runplan.js R.bossSetFor - its field's pool, none met earlier in the same run)

  // ---------------------------------------------------------------- its own measure (see the head of this file)
  let cur = null, depth = 0; // cur: the deep guardian whose update is running; depth: inside a call handed to the world
  const toV = (p) => { const c = cur; p.x = c.ox + (p.x - c.ox) / c.k; p.z = c.oz + (p.z - c.oz) / c.k; return p; };
  const toR = (p) => { const c = cur; p.x = c.ox + (p.x - c.ox) * c.k; p.z = c.oz + (p.z - c.oz) * c.k; return p; };
  const Rp = (p) => (p && p.isVector3 ? toR(p.clone()) : p); // a point handed out: a copy, in the world's measure
  const Rv = (d) => (d && d.isVector3 ? V(d.x * cur.k, d.y, d.z * cur.k) : d); // a velocity handed out
  const Rs = (r) => (typeof r === 'number' ? r * cur.k : r); // a radius / width on the floor
  const Rx = (x) => (typeof x === 'number' ? cur.ox + (x - cur.ox) * cur.k : x);
  const Rz = (z) => (typeof z === 'number' ? cur.oz + (z - cur.oz) * cur.k : z);
  // a call handed to the world: you and the guardian where you really are for it
  function real(fn) {
    if (!cur || depth) return fn();
    const ab = cur, P = G.player, b = ab.b, k = ab.k;
    toR(P.pos); P.vel.set(ab.vR.x + (P.vel.x - ab.vB.x), ab.vR.y + (P.vel.y - ab.vB.y), ab.vR.z + (P.vel.z - ab.vB.z)); toR(b.pos);
    depth++;
    try { return fn(); } finally {
      depth--;
      toV(P.pos); ab.vR.copy(P.vel); P.vel.x /= k; P.vel.z /= k; ab.vB.copy(P.vel); toV(b.pos);
    }
  }
  // spec, one letter per argument: p a point, s a radius on the floor, v a velocity, x / z a coordinate, w a speed along x / z,
  // L a list of points, o its options (the keys of OPTK scaled), _ as it is
  const OPTK = { slash: ['r0'], spikes: ['r'] };
  function wrap(f, spec, name, post) {
    return function () {
      if (!cur || depth) return f.apply(this, arguments);
      const a = Array.prototype.slice.call(arguments);
      for (let i = 0; i < spec.length && i < a.length; i++) {
        const c = spec[i], v = a[i];
        if (c === 'p') a[i] = Rp(v); else if (c === 's') a[i] = Rs(v); else if (c === 'v') a[i] = Rv(v);
        else if (c === 'x') a[i] = Rx(v); else if (c === 'z') a[i] = Rz(v); else if (c === 'w') a[i] = Rs(v);
        else if (c === 'L') a[i] = Array.isArray(v) ? v.map(Rp) : v;
        else if (c === 'o' && v && typeof v === 'object') { const o = Object.assign({}, v); for (const kk of OPTK[name] || []) if (typeof o[kk] === 'number') o[kk] *= cur.k; a[i] = o; }
      }
      const self = this, r = real(() => f.apply(self, a));
      return post ? post(r) : r;
    };
  }
  // a handle the guardian moves on later (a held beam, a ring spreading): its set() in the same measure
  const handle = (spec) => (h) => {
    if (!h || typeof h !== 'object' || h._aby || typeof h.set !== 'function') return h;
    h._aby = true; const s0 = h.set, w = wrap(s0, spec, 'set');
    h.set = function () { return w.apply(this, arguments); };
    return h;
  };
  const FXS = { telegraph: 'ps', teleMove: '_p', teleLine: 'pps', explosion: 'ps', dust: 'p', smoke: 'p_s', sparks: 'p', beam: 'pp_s', lightning: 'pp', ring: 'ps', flash: 'p___s',
    decal: 'p__s', flameLick: 'x_zs', debris: 'p__s', shockRing: 'p_ss', dmgNum: 'p', blood: 'p', fireBurst: 'ps', tracer: 'pp', strike: 'p', steam: 'p_s', iceBurst: 'p', bubble: 'ps', ripple: 'p' };
  const VXS = { nova: 'ps', area: 'ps', pillar: 'ps', slash: 'p_s__o', spikes: 'Lo', meteor: 'pp', vortex: 'ps', ray: '', hold: '', curtain: '', holdCurtain: '' };
  const VXH = { ray: 'pps', hold: 'pps', curtain: 'pp', holdCurtain: 'pp' };
  const SFX = ['explosion', 'monster', 'magic', 'whoosh', 'mech', 'attackWind', 'thunder', 'shieldBreak', 'chain', 'zap', 'bell', 'fire', 'swing', 'impact', 'gun', 'stoneGrind', 'spit', 'meleeHit', 'heartbeat', 'roar', 'growl', 'hiss', 'whisper', 'step'];
  function install(ab) {
    const L = (ab.patches = []), b = ab.b;
    const put = (o, key, mk) => { if (!o || typeof o[key] !== 'function') return; const f = o[key]; L.push([o, key, Object.prototype.hasOwnProperty.call(o, key), f]); o[key] = mk(f); };
    const FX = G.fx, VX = G.vfx, C = G.combat, W = G.world;
    for (const k in FXS) put(FX, k, (f) => wrap(f, FXS[k], k, k === 'shockRing' ? handle('s') : null));
    for (const k of ['add', 'norm', 'flame', 'streak', 'drops']) { const ps = FX[k]; if (ps && typeof ps.spawn === 'function') put(ps, 'spawn', (f) => wrap(f, f.length >= 16 ? 'x_zw_w_ss' : 'x_zw_w', 'spawn')); }
    if (VX) for (const k in VXS) put(VX, k, (f) => wrap(f, VXS[k], k, VXH[k] ? handle(VXH[k]) : null));
    put(C, 'zone', (f) => wrap(f, 'ps', 'zone'));
    put(C, 'explode', (f) => wrap(f, 'ps', 'explode'));
    put(C, 'spawnProjectile', (f) => function (o) {
      if (!cur || depth || !o) return f.apply(this, arguments);
      const k = cur.k, q = Object.assign({}, o); q.pos = Rp(o.pos);
      if (o.vel) {
        const v = o.vel, m = V(v.x * k, v.y, v.z * k);
        if (o.grav) q.vel = m; // (an arc lands where it was aimed: the same fall, the floor plan k times as far)
        else { const l0 = v.length(), l1 = m.length(); q.vel = l1 > 1e-6 ? m.multiplyScalar(l0 / l1) : m; if (l0 > 1e-6) q.life = (o.life || 6) * l1 / l0; } // (a straight shot: as fast as it was, flying k times as far)
      }
      const self = this; return real(() => f.call(self, q));
    });
    put(C, 'damagePlayer', (f) => function (amt, info) { if (!cur || depth) return f.apply(this, arguments); const i2 = info && info.pos ? Object.assign({}, info, { pos: Rp(info.pos) }) : info, self = this; return real(() => f.call(self, amt, i2)); });
    for (const k of ['purgeHostile', 'killEnemy', 'damageEnemy', 'coins', 'stun', 'status']) put(C, k, (f) => wrap(f, '', k));
    put(G.enemies, 'spawn', (f) => function (def, lv, p, o) {
      if (!cur || depth) return f.apply(this, arguments);
      const q = Rp(p), ab = cur; if (q && q.isVector3) A.onFloor(ab, q, 1.2);
      const self = this; return real(() => f.call(self, def, lv, q, o));
    });
    put(BS, 'purgeHazards', (f) => wrap(f, '', 'purgeHazards'));
    put(BS, 'hurtMerc', (f) => wrap(f, '', 'hurtMerc'));
    put(b, 'hurtPlayer', (f) => wrap(f, '__p', 'hurtPlayer'));
    put(G.game, 'onBossDefeated', (f) => wrap(f, '', 'onBossDefeated'));
    if (G.Rooms2) put(G.Rooms2, 'mercXp', (f) => wrap(f, '', 'mercXp'));
    for (const k of SFX) put(G.sfx, k, (f) => function () {
      if (!cur || depth) return f.apply(this, arguments);
      const a = Array.prototype.slice.call(arguments); if (a[0] && a[0].isVector3) a[0] = Rp(a[0]);
      if (k === 'monster' && typeof a[2] === 'number') a[2] *= A.PITCH(cur.k);
      const self = this; return real(() => f.apply(self, a));
    });
    // the world's questions: walls, floors, lines of sight - asked in the world's measure, answered in the guardian's
    if (W) {
      // (the field's pillars are in the way of what it throws and of its sight, never of its body: what it asks about room and floor is
      // answered as if they were not there, and a level look along the floor farther than a step - how far a charge can go - goes past them)
      const thru = (fn) => { const o = W.bp; W.bp = true; try { return fn(); } finally { W.bp = o; } };
      put(W, 'los', (f) => wrap(f, 'pp', 'los'));
      put(W, 'raycast', (f) => function (o, d, maxT, opts) {
        if (!cur || depth || !d) return f.apply(this, arguments);
        const k = cur.k, m = V(d.x * k, d.y, d.z * k), l = m.length() || 1; m.divideScalar(l);
        if (W.posts && Math.abs(m.y) < 0.01 && o.y < 1.75 && maxT > 3) { const g = opts && opts.filter; opts = Object.assign({}, opts, { filter: (c) => !c.post && (!g || g(c)) }); }
        const self = this, r = real(() => f.call(self, Rp(o), m, (maxT || 0) * l, opts));
        if (!r) return r;
        return Object.assign({}, r, { t: r.t / l, point: r.point ? toV(r.point.clone()) : r.point });
      });
      put(W, 'floorBelow', (f) => function (x, y, z) { if (!cur || depth) return f.apply(this, arguments); const self = this; return real(() => thru(() => f.call(self, Rx(x), y, Rz(z)))); });
      put(W, 'boxFree', (f) => function (x0, y0, z0, x1, y1, z1) { if (!cur || depth) return f.apply(this, arguments); const self = this; return real(() => thru(() => f.call(self, Rx(x0), y0, Rz(z0), Rx(x1), y1, Rz(z1)))); });
      put(W, 'query', (f) => function (x0, y0, z0, x1, y1, z1, out) {
        if (!cur || depth) return f.apply(this, arguments);
        const self = this, r = real(() => thru(() => f.call(self, Rx(x0), y0, Rz(z0), Rx(x1), y1, Rz(z1)))), c = cur, res = out || [];
        for (const q of r) res.push(Object.assign({}, q, { x0: c.ox + (q.x0 - c.ox) / c.k, x1: c.ox + (q.x1 - c.ox) / c.k, z0: c.oz + (q.z0 - c.oz) / c.k, z1: c.oz + (q.z1 - c.oz) / c.k }));
        return res;
      });
    }
    // what it puts in the scene itself (a ward crystal, a stone it holds): kept in its own measure like its body
    put(G.scene, 'add', (f) => function () { if (cur && !depth) for (const o of arguments) if (o && o.isObject3D) cur.fresh.push(o); return f.apply(this, arguments); });
  }
  function uninstall(ab) {
    const L = ab.patches || [];
    for (let i = L.length - 1; i >= 0; i--) { const [o, key, own, f] = L[i]; if (own) o[key] = f; else delete o[key]; }
    ab.patches = null;
  }
  // its body and what belongs to it: into its measure, and back
  function inn(b) {
    const ab = b.aby, k = ab.k, seen = new Set(), mv = (p) => { if (p && !seen.has(p)) { seen.add(p); toV(p); } };
    mv(b.pos);
    for (const o of ab.objs) {
      if (!o.parent) { ab.objs.delete(o); continue; }
      mv(o.position); ab.sR.set(o, o.scale.clone()); o.scale.x /= k; o.scale.z /= k; ab.sV.set(o, o.scale.clone());
    }
    for (const p of b.parts) { mv(p.pos); mv(p.centerRef); for (const h of p.hitW) mv(h.w); }
  }
  function out(b) {
    const ab = b.aby, k = ab.k, seen = new Set(), mv = (p) => { if (p && !seen.has(p)) { seen.add(p); toR(p); } };
    mv(b.pos);
    for (const o of ab.objs) {
      mv(o.position);
      const sv = ab.sV.get(o);
      if (sv && o.scale.equals(sv)) o.scale.copy(ab.sR.get(o)); else o.scale.multiplyScalar(k); // (set anew by the guardian: in its own measure)
    }
    for (const o of ab.fresh) if (!ab.objs.has(o)) { ab.objs.add(o); mv(o.position); o.scale.multiplyScalar(k); }
    ab.fresh.length = 0;
    for (const p of b.parts) {
      mv(p.pos); mv(p.centerRef); for (const h of p.hitW) mv(h.w);
      if (!p._abyK) { p._abyK = true; for (const h of p.hitW) if (typeof h.r === 'number') h.r *= k; if (typeof p.radius === 'number') p.radius *= k; if (typeof p.height === 'number') p.height *= k; }
    }
  }

  // ---------------------------------------------------------------- the fight's floor
  const TR = () => BS.terrain;
  const tileOK = (x, z) => { const t = TR().at(x, z); return !!t && t.state === 'up'; };
  // where it can stand: its middle and four points about it on whole tiles
  A.stands = function (ab, x, z) { const r = ab.rr * 0.45; return tileOK(x, z) && tileOK(x + r, z) && tileOK(x - r, z) && tileOK(x, z + r) && tileOK(x, z - r); };
  // a point moved onto the floor (the nearest whole tile, when it is over the void)
  A.onFloor = function (ab, p, m) {
    const B = ab.box; p.x = U.clamp(p.x, B.x0 + m, B.x1 - m); p.z = U.clamp(p.z, B.z0 + m, B.z1 - m);
    if (tileOK(p.x, p.z)) return p;
    let best = null, bd = 1e9;
    for (const t of TR().tiles()) { if (t.state !== 'up') continue; const d = Math.hypot(t.cx - p.x, t.cz - p.z); if (d < bd) { bd = d; best = t; } }
    if (best) { p.x = best.cx; p.z = best.cz; }
    return p;
  };
  // after its update: kept on the tiles - it does not walk out over the void or onto a tile about to go (it stops at the edge); a jump
  // or a blink that would end there ends on the nearest whole floor instead
  function settle(b) {
    const ab = b.aby, p = b.pos, B = ab.box, m = ab.rr * 0.5, x0 = p.x, z0 = p.z;
    p.x = U.clamp(p.x, B.x0 + m, B.x1 - m); p.z = U.clamp(p.z, B.z0 + m, B.z1 - m);
    const L = ab.last;
    if (!A.stands(ab, p.x, p.z)) {
      const far = Math.hypot(p.x - L.x, p.z - L.z) > 3;
      if (!far && A.stands(ab, p.x, L.z)) p.z = L.z;
      else if (!far && A.stands(ab, L.x, p.z)) p.x = L.x;
      else if (!far && A.stands(ab, L.x, L.z)) { p.x = L.x; p.z = L.z; }
      else {
        let best = null, bd = 1e9;
        for (const t of TR().tiles()) { if (t.state !== 'up' || !A.stands(ab, t.cx, t.cz)) continue; const d = Math.hypot(t.cx - p.x, t.cz - p.z); if (d < bd) { bd = d; best = t; } }
        if (best) { p.x = best.cx; p.z = best.cz; }
      }
    }
    if (!b.dead && G.game.bossEngaged && G.world.posts) G.FinalFloor.touch(G.world, p, ab.rr * 0.8 + 0.25, b.root.position.y);
    L.set(p.x, 0, p.z);
    if (p.x !== x0 || p.z !== z0) { b.root.position.x += p.x - x0; b.root.position.z += p.z - z0; b.updateHits(); }
    // (what it put about itself stays over the floor's square too: a ward crystal is never out over the dark where no blade reaches it)
    for (const o of ab.objs) if (o !== b.root) { o.position.x = U.clamp(o.position.x, B.x0 + 3, B.x1 - 3); o.position.z = U.clamp(o.position.z, B.z0 + 3, B.z1 - 3); }
  }
  // the floor falls away under you while it fights: from 10 s in, then every 14 / 12 / 10 / 8.5 s as its health goes (and at once as it
  // crosses each quarter), in the last guardian's own patterns (bosses6.js TR.runPhase). The tiles it stands on, and those about it, stay.
  // A group keeps one clock (the world's w.abyssFl) by the health of all of them together; the tiles under each one still standing stay.
  const GAP = [14, 12, 10, 8.5];
  function floor(list, dt, duel) {
    const T = TR(), w = G.world, fl = w && w.abyssFl;
    if (!w || !w.final || !w.tiles || !fl || !list.length) return;
    // (a duel: the whole floor back under the ring, and none falls while it lasts - the duel's own rule, everything else cleared away)
    if (duel && !fl.duel) { fl.tr._restoreQ = []; T.restoreAll(false); }
    fl.duel = !!duel;
    const live = list.filter((b) => !b.dead);
    // (a guest's copy: one of a group falling has its update run there while the others still fight. The floor stays the host's to tear)
    if (live.length && G.Duel && !G.Duel.authority) return;
    const spare = (t) => live.some((b) => { const p = b.pos, dx = Math.max(t.x0 - p.x, 0, p.x - t.x1), dz = Math.max(t.z0 - p.z, 0, p.z - t.z1); return Math.hypot(dx, dz) < b.aby.rr + 3; });
    T.spare = spare;
    try { T.tick(fl.tr, dt); } finally { T.spare = null; }
    if (!live.length) { if (!fl.restored) { fl.restored = true; fl.tr._restoreQ = []; T.restoreAll(false); } return; }
    if (!G.game.bossEngaged || duel) return;
    let hp = 0, mx = 0; for (const b of list) { hp += b.dead ? 0 : Math.max(0, b.hp); mx += b.maxHp; }
    const f = hp / Math.max(1, mx), st = f > 0.75 ? 0 : f > 0.5 ? 1 : f > 0.25 ? 2 : 3;
    if (st > fl.st) { fl.st = st; fl.ft = Math.min(fl.ft, 1.5); }
    fl.ft -= dt;
    if (fl.ft > 0) return;
    fl.ft = GAP[st] + Math.random() * 2;
    fl.tr.phase = st + 1;
    T.spare = spare;
    let n = 0;
    try { n = T.runPhase(fl.tr); } finally { T.spare = null; }
    const b = live[0];
    if (n) { G.sfx.monster(b.pos, 'roar', 0.4 * A.PITCH(b.aby.k), 0.9); G.player.addShake(0.35); A.stat.falls++; }
  }

  // ---------------------------------------------------------------- the look
  const tmpC = new THREE.Color();
  A.DARK = 0.7; // how far its surfaces are sunk (of their colour)
  A.LUM_MAX = 0.12; // and no lighter than this, all told (a pale robe or bare bone sunk by the share alone stayed pale: the arbiter's robe)
  const glows = (m) => !!m.emissive && Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * (m.emissiveIntensity ?? 1) > 0.3;
  function darken(b) {
    // its own surfaces; one that anything else in the scene also wears is copied for it first, so nothing outside it changes
    const mine = new Map();
    b.root.traverse((o) => { if (!o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!mine.has(m)) mine.set(m, []); mine.get(m).push(o); } });
    const other = new Set(), walk = (o) => { if (o === b.root) return; if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) other.add(m); for (const c of o.children) walk(c); };
    walk(G.scene);
    for (const [m, users] of mine) {
      let mm = m;
      if (other.has(m)) { mm = m.clone(); mm.onBeforeCompile = m.onBeforeCompile; mm.customProgramCacheKey = m.customProgramCacheKey; for (const o of users) o.material = Array.isArray(o.material) ? o.material.map((x) => (x === m ? mm : x)) : mm; A.stat.copied++; }
      if (mm.blending === THREE.AdditiveBlending || mm.userData.abyDark) continue; // (a glow drawn over it stays a glow; one sunk already, worn by another of a group, not twice)
      mm.userData.abyDark = true;
      if (glows(mm)) { mm.emissiveIntensity = (mm.emissiveIntensity ?? 1) * 1.3; if (mm.color) mm.color.multiplyScalar(0.45); A.stat.lit++; continue; } // (eyes, cores, a lit crown: what lights itself stays lit)
      if (mm.color) { const c = mm.color, l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp(tmpC.setRGB(l, l, l), 0.6).multiplyScalar(A.DARK); const l2 = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; if (l2 > A.LUM_MAX) c.multiplyScalar(A.LUM_MAX / l2); c.b *= 1.06; c.r *= 0.97; }
      if (mm.emissive) mm.emissive.setRGB(0, 0, 0);
      if (mm.roughness !== undefined) mm.roughness = Math.max(0.3, mm.roughness * 0.6);
      A.stat.dark++;
    }
  }
  // its aura: one light, the field's own colour, wrapping its whole body, unbroken from limb to limb - each part of it drawn again a little swollen, in
  // light only (added to what is behind), brightest where its face turns away from you (the outline), and flowing upward in slow waves.
  // Three such shells, each wider and fainter, give it depth; a few faint motes rise off it. Over its front the light only tints it, so
  // its shape and the warnings on the floor are read through it
  // (the colour the run's difficulty is shown in, finalfloor.js; off the last field - the codex - the extra's first)
  A.GLOW = 0.5; // (how strong its strongest part is)
  A.glowRGB = (w) => ((w && w.tier) || G.FinalFloor.tone({ id: 'extra', lv: 1 })).rgb.map((v) => v * A.GLOW);
  A.glowCol = (w) => { const c = A.glowRGB(w); return new THREE.Color(c[0], c[1], c[2]); };
  A.AURA = true; // (off: its body without the light - for measuring what the light costs)
  const SHELL_V = `
uniform float uPush; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main() {
  vec3 rd = position - uC; float rl = length(rd);
  vec3 dir = normalize(normal * 0.55 + (rl > 1e-4 ? rd / rl : normal) * 0.45);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 wd = normalize(mat3(modelMatrix) * dir);
  wp.xyz += wd * uPush;
  vW = wp.xyz; vN = wd; vV = cameraPosition - wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
  const SHELL_F = `
uniform vec3 uCol; uniform float uA; uniform float uT; uniform float uPow; uniform float uBase; uniform float uFreq; uniform float uSoft;
varying vec3 vN; varying vec3 vV; varying vec3 vW;
float hh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 n = normalize(vN), v = normalize(vV);
  float fr = 1.0 - abs(dot(n, v));
  float rim = pow(fr, uPow) * mix(1.0, smoothstep(1.0, 0.55, fr), uSoft); // (an outer shell fades out at its own edge: no line drawn there)
  vec3 q = vW * uFreq; q.y -= uT * 0.9;
  float nz = vn(q) * 0.6 + vn(q * 2.3 + vec3(0.0, -uT * 1.3, 0.0)) * 0.4;
  float a = (rim * (0.35 + 1.0 * nz) + uBase * (0.5 + nz)) * uA;
  gl_FragColor = vec4(uCol * a, 1.0);
}`;
  let shellT = null;
  function shellMat(w) {
    if (!shellT) {
      shellT = new THREE.ShaderMaterial({ name: 'abyssShell', vertexShader: SHELL_V, fragmentShader: SHELL_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, lights: false,
        uniforms: { uPush: { value: 0 }, uC: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 }, uPow: { value: 2 }, uBase: { value: 0.05 }, uFreq: { value: 0.3 }, uSoft: { value: 0 } } });
    }
    const m = shellT.clone(); m.uniforms.uCol.value.copy(A.glowCol(w || (G.world && G.world.final ? G.world : null))); // (the same shader: one program for all of them)
    return m;
  }
  // the three shells: how far out (of its radius), how sharp the outline, how bright, how much over its front
  A.SHELLS = [{ push: 0.03, pow: 2.6, a: 0.55, base: 0.012, soft: 0.25 }, { push: 0.09, pow: 1.6, a: 0.3, base: 0.004, soft: 1 }, { push: 0.18, pow: 1.3, a: 0.17, base: 0, soft: 1 }];
  // a small part (a finger, a leg's last joint, a plate: under this share of its radius) wears the first, tight shell only - the wide ones
  // of the larger parts about it already light the air there (a trio of the most finely made drew some 700 shells: 3 a part)
  A.SMALL = 0.16;
  const layersOf = (wr, rr) => (wr < rr * A.SMALL ? A.SHELLS.slice(0, 1) : A.SHELLS);
  // its parts that get a shell: what it is drawn of (not its own glows, nor a speck too small to be seen inside the others' light)
  function shellsOf(b, world) {
    const ab = b.aby, out = [];
    b.root.updateMatrixWorld(true);
    const ws = new THREE.Vector3();
    b.root.traverse((m) => {
      if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || !m.geometry || !m.geometry.attributes.position || !m.geometry.attributes.normal) return;
      const mt = [].concat(m.material)[0]; if (mt && (mt.blending === THREE.AdditiveBlending || mt.transparent && mt.opacity < 0.5)) return;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      const bs = m.geometry.boundingSphere; m.matrixWorld.decompose(sp, tmpQ, ws);
      if (!bs || bs.radius * Math.max(ws.x, ws.y, ws.z) < ab.rr * 0.05) return;
      for (const L of layersOf(bs.radius * Math.max(ws.x, ws.y, ws.z), ab.rr)) {
        const mat = shellMat(); mat.uniforms.uC.value.copy(bs.center); mat.uniforms.uPush.value = L.push * ab.rr; mat.uniforms.uPow.value = L.pow; mat.uniforms.uBase.value = L.base; mat.uniforms.uSoft.value = L.soft;
        mat.uniforms.uFreq.value = 1.6 / ab.rr;
        const sh = new THREE.Mesh(m.geometry, mat);
        sh.matrixAutoUpdate = false; sh.frustumCulled = false; sh.renderOrder = 56;
        sh.userData.abyssShell = true; world.group.add(sh);
        out.push({ sh, src: m, L, mat: mt });
      }
    });
    return out;
  }
  // (its part still on it and drawn: shown, hidden or broken off, its shell goes with it)
  function onIt(m, root) { for (let o = m; o; o = o.parent) { if (!o.visible) return false; if (o === root) return true; } return false; }
  A.dropShells = function (ab) { if (!ab || !ab.shells) return; for (const s2 of ab.shells) { if (s2.sh.parent) s2.sh.parent.remove(s2.sh); s2.sh.material.dispose(); } ab.shells = []; };
  A.shellsShown = () => { const b = BS.active, ab = b && b.aby; return ab && ab.shells ? ab.shells.filter((s2) => s2.sh.visible && s2.sh.parent).length : 0; };
  const sp = new THREE.Vector3(), sn = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4();
  function aura(b, dt) {
    const ab = b.aby, FX = G.fx; if (!b.root.parent) return;
    const fade = b.dead ? Math.max(0, 1 - (b.deathT || 0) / 2.5) : b.root.visible ? 1 : 0;
    if (ab.pool) {
      const pl = ab.pool; pl.position.x = U.damp(pl.position.x, b.pos.x, 8, dt); pl.position.z = U.damp(pl.position.z, b.pos.z, 8, dt);
      const s = ab.rr * 3 * (1 + 0.05 * Math.sin(G.game.time * 2.1)); pl.scale.set(s, s, 1);
      pl.material.opacity = U.damp(pl.material.opacity, 0.32 * fade, 3, dt);
    }
    // the shells: laid over its parts where they are now
    if (!ab.shells && G.world && G.world.group) ab.shells = shellsOf(b, G.world);
    if (ab.shells) {
      if (fade <= 0 && b.dead) { A.dropShells(ab); }
      else {
        b.root.updateMatrixWorld(true);
        const gp = ab.shells.length && ab.shells[0].sh.parent; if (gp) { gp.updateMatrixWorld(); tmpM.copy(gp.matrixWorld).invert(); }
        const t = G.game.time, pulse = 0.9 + 0.1 * Math.sin(t * 2.4);
        // (close by, its whole front fills the view: the light eased, so the screen is not all of one colour and its moves are still read)
        const cam = G.camera ? G.camera.position : G.player.pos, dc = Math.hypot(cam.x - b.pos.x, cam.z - b.pos.z), near = 0.4 + 0.6 * U.clamp((dc - ab.rr * 1.5) / (ab.rr * 3.5), 0, 1);
        for (const s2 of ab.shells) {
          const on = A.AURA && fade > 0 && onIt(s2.src, b.root);
          s2.sh.visible = on; if (!on) continue;
          s2.sh.matrix.multiplyMatrices(tmpM, s2.src.matrixWorld); s2.sh.matrixWorld.copy(s2.src.matrixWorld); // (where its part is: under the field's own frame)
          const u = s2.sh.material.uniforms, op = s2.mat && s2.mat.transparent ? s2.mat.opacity : 1;
          u.uA.value = s2.L.a * fade * pulse * op * near; u.uT.value = t;
        }
      }
    }
    // a few faint motes rising off it (the light is the shells': these only show it flows upward)
    if (!FX || fade <= 0 || !A.AURA) return;
    const S = ab.samples || (ab.samples = samplesOf(b)), PG = ab.pg || FX.add, rnd = U.rand, mc = ab.mc || (ab.mc = A.glowRGB(G.world).map((v) => v * 0.5));
    ab.acc += dt * 45 * fade;
    for (; ab.acc >= 1; ab.acc--) {
      if (!S.length) break;
      const [m, vi, hasN] = S[(Math.random() * S.length) | 0];
      sp.fromBufferAttribute(m.geometry.attributes.position, vi).applyMatrix4(m.matrixWorld);
      if (hasN) { sn.fromBufferAttribute(m.geometry.attributes.normal, vi).transformDirection(m.matrixWorld); sp.addScaledVector(sn, ab.rr * 0.12); }
      const r = ab.rr * rnd(0.12, 0.22);
      PG.spawn(sp.x, sp.y, sp.z, rnd(-0.15, 0.15), rnd(1.2, 2.4), rnd(-0.15, 0.15), rnd(0.8, 1.4), r, r * 1.6, mc[0], mc[1], mc[2], 0.7, -0.2, 0.5);
    }
  }
  // points on its surface for the motes, taken once from its own meshes (a vertex and its normal, by index): every limb has its share
  function samplesOf(b) {
    const out = [], meshes = [];
    b.root.traverse((m) => { if (!m.isMesh || !m.visible || !m.geometry || !m.geometry.attributes.position || m.userData.abyssShell) return; const mt = [].concat(m.material)[0]; if (mt && (mt.blending === THREE.AdditiveBlending || mt.transparent && mt.opacity < 0.5)) return; meshes.push(m); });
    let tot = 0; const vol = meshes.map((m) => { m.geometry.computeBoundingSphere(); const r = m.geometry.boundingSphere ? m.geometry.boundingSphere.radius : 0.1; const v = Math.max(0.01, r * r); tot += v; return v; });
    meshes.forEach((m, i) => {
      const pa = m.geometry.attributes.position, na = m.geometry.attributes.normal, n = Math.max(2, Math.min(pa.count, Math.round(400 * vol[i] / tot)));
      for (let j = 0; j < n; j++) out.push([m, Math.floor((j + Math.random()) * pa.count / n) % pa.count, !!na]);
    });
    return out;
  }
  // its weight on the floor: a heavy footfall every stride (a thud, dust, the floor shaking near it) - not for one that floats
  function steps(b, dt) {
    const ab = b.aby; if (!ab.walks || b.dead || !G.game.bossEngaged) { ab.lp.copy(b.pos); return; }
    const d = Math.hypot(b.pos.x - ab.lp.x, b.pos.z - ab.lp.z); ab.lp.copy(b.pos);
    if (d > 4 || b.root.position.y > 0.6) return; // (a blink, or in the air)
    ab.sAcc += d;
    if (ab.sAcc < ab.stride) return;
    ab.sAcc = 0; ab.side = -ab.side;
    const f = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), sp = V(f.z, 0, -f.x).multiplyScalar(ab.side * ab.rr * 0.35), at = b.pos.clone().add(sp).setY(0.1);
    const P = G.player, dist = Math.hypot(P.pos.x - at.x, P.pos.z - at.z), near = Math.max(0, 1 - dist / 40);
    G.fx.dust(at, V(0, 1, 0), 0x3a3230, 5);
    if (near > 0) { G.sfx.impact && G.sfx.impact(at, 'stone'); G.sfx.rumble && G.sfx.rumble(0.22, 0.25 + near * 0.55); P.addShake(0.05 + near * 0.12); }
    A.stat.steps++;
  }
  A.stat = { made: 0, dark: 0, lit: 0, copied: 0, falls: 0, steps: 0, frames: 0 };

  // ---------------------------------------------------------------- its codex entry (codex.js: a guardian of its own, legendary)
  A.CODEX_ID = (id) => 'abyss_' + id;
  // one for each guardian that can be drawn for extra's last area (its field's pool, those that take the deep form)
  A.codexIds = function () {
    const R = G.Run, ex = R && R.DIFFS && R.DIFFS.extra; if (!ex || !R.bossPool) return [];
    const k = ex.segs.length - 1, base = ex.segs[k][0], fx = R.fixedBoss ? Object.keys(R.FIELD_BOSS || {}).map(R.fixedBoss).filter(Boolean).filter(A.can) : [];
    return fx.length ? [...new Set(fx)] : R.bossPool(base).filter(A.can); // (R.lastSet: every field's own guardian, else the pool)
  };
  let entries = null;
  A.entries = function () {
    if (entries) return entries; // (the same objects every time: the codex knows the one picked by it)
    entries = A.codexIds().map((id) => {
      const d = G.BOSS_BY_ID[id], k = A.SIZE[id] || A.SIZE0;
      return { id: A.CODEX_ID(id), abyss: id, name: A.nameOf(id), title: A.titleOf(id), icon: d.icon, rarity: 'legendary',
        desc: `深淵に呑まれて姿を変えた${d.name}。`, mech: [(k > 1 ? `大きさ+${Math.round((k - 1) * 100)}%・` : '') + `HP+${Math.round((A.HP_K - 1) * 100)}%。`, '戦いが進むと足場の床が崩れ落ちる。'] };
    });
    return entries;
  };
  // a model of it as the codex shows it (bosses3.js BS.buildModelOnly's): its size, its sunk body, its light - the shells on its parts
  A.dress = function (m, id) {
    const k = A.SIZE[id] || A.SIZE0, r = m.root;
    r.scale.multiplyScalar(k); r.updateMatrixWorld(true);
    darken({ root: r });
    const s = new THREE.Box3().setFromObject(r).getSize(V()), rr = U.clamp(Math.max(s.x, s.z) * 0.35, 1, 12), meshes = [], ws = V();
    r.traverse((q) => {
      if (!q.isMesh || q.isSkinnedMesh || q.isInstancedMesh || !q.geometry || !q.geometry.attributes.position || !q.geometry.attributes.normal) return;
      const mt = [].concat(q.material)[0]; if (mt && (mt.blending === THREE.AdditiveBlending || mt.transparent && mt.opacity < 0.5)) return;
      if (!q.geometry.boundingSphere) q.geometry.computeBoundingSphere();
      q.matrixWorld.decompose(sp, tmpQ, ws);
      if (q.geometry.boundingSphere && q.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z) >= rr * 0.05) meshes.push(q);
    });
    for (const q of meshes) { q.matrixWorld.decompose(sp, tmpQ, ws); for (const L of layersOf(q.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z), rr)) {
      const mat = shellMat(), u = mat.uniforms;
      u.uC.value.copy(q.geometry.boundingSphere.center); u.uPush.value = L.push * rr; u.uPow.value = L.pow; u.uBase.value = L.base; u.uSoft.value = L.soft; u.uFreq.value = 1.6 / rr; u.uA.value = L.a;
      const sh = new THREE.Mesh(q.geometry, mat); sh.renderOrder = 56; sh.frustumCulled = false; sh.userData.abyssShell = true;
      sh.onBeforeRender = () => { u.uT.value = performance.now() / 1000; };
      q.add(sh);
    } }
    return m;
  };

  // ---------------------------------------------------------------- making one
  A.make = function (b, world) {
    const id = b.def.id, k = A.SIZE[id] || A.SIZE0, O = world.arenaCenter;
    const ts = world.tiles || [], box = ts.length ? { x0: Math.min(...ts.map((t) => t.x0)), x1: Math.max(...ts.map((t) => t.x1)), z0: Math.min(...ts.map((t) => t.z0)), z1: Math.max(...ts.map((t) => t.z1)) } : { x0: 2, x1: world.W - 2, z0: 2, z1: (world.arenaD || world.D) - 2 };
    const look = b.S && b.S.look ? String(b.S.look) : '';
    // (its body: the main part, or for a guardian of its own kind without one its first that can be struck; its radius that part's, or
    // failing that what its drawn body spans across)
    const main = b.main || (b.parts || []).find((q) => q.hitW && q.hitW.length) || null;
    const span = () => { const s = new THREE.Box3().setFromObject(b.root).getSize(V()); return U.clamp(Math.max(s.x, s.z) * 0.35, 1, 4); };
    const ab = (b.aby = { b, k, ox: O.x, oz: O.z, box, rr: ((b.S && b.S.radius) || (b.main && b.main.radius) || span()) * k, tempo: A.TEMPO(k),
      objs: new Set([b.root]), fresh: [], sR: new Map(), sV: new Map(), vR: V(), vB: V(), patches: null,
      last: V(), lp: V(), ran: false,
      acc: 0, accM: 0, walks: !/float:\s*true/.test(look), stride: 2.6 * k, sAcc: 0, side: 1, pool: poolFor(world), pf: world.abyssFlame || null, pg: world.abyssGlow || null, shells: null });
    // its name, and its strength (the trial's numbers above)
    const d0 = b.def; b.baseName = d0.name;
    b.def = Object.assign({}, d0, { name: A.nameOf(id), title: A.titleOf(id) });
    for (const p of b.parts) { if (p.name === d0.name) p.name = b.def.name; if (p.def && p.def.name === d0.name) p.def = Object.assign({}, p.def, { name: b.def.name }); }
    ab.hp0 = b.maxHp; b.maxHp = Math.round(b.maxHp * A.HP_K);
    // the hints under its health bar: only those that hold on this field (no pillars, no cover, no walls to run it into)
    if (typeof b.phaseText === 'function') {
      const pt = b.phaseText;
      b.phaseText = function () { const t = pt.apply(this, arguments); if (typeof t !== 'string' || this.state === 'stunned') return t; return A.hints(t); };
    } b.hp = b.maxHp; b.dmgScale *= A.DMG_K;
    // built in its own measure: carried out into the world's (k times as big, standing where it stood)
    cur = ab; try { out(b); } finally { cur = null; }
    b.root.position.x = b.pos.x; b.root.position.z = b.pos.z;
    ab.last.set(b.pos.x, 0, b.pos.z); ab.lp.copy(b.pos);
    A.onFloor(ab, ab.last, ab.rr * 0.5);
    if (ab.last.x !== b.pos.x || ab.last.z !== b.pos.z) { b.root.position.x += ab.last.x - b.pos.x; b.root.position.z += ab.last.z - b.pos.z; b.pos.x = ab.last.x; b.pos.z = ab.last.z; }
    b.updateHits();
    // (a giant's lowest body sphere is up at your chest or over your head: a blade swung, a shot fired level at its legs (or the hem of
    // its robe) would pass under it. One that reaches down to the floor is given one more, low on its middle, as a part of its body)
    const foot = new THREE.Box3().setFromObject(b.root).min.y;
    if (foot < 0.8 && main && main.hitW.length) {
      const low = Math.min(...main.hitW.map((h) => h.w.y - h.r));
      if (low > 1.1) { const r = ab.rr * 0.42, sy = b.root.scale.y || 1; main.hitW.push({ n: b.root, r, o: V(0, Math.max(r, 1.4) / sy, 0), w: V(), part: 'body' }); b.updateHits(); ab.shin = true; }
    }
    darken(b);
    // its update in its own measure, on its slower clock
    const up = b.update;
    b.update = function (dt) {
      if (!this.aby) return up.call(this, dt);
      const P = G.player, ab2 = this.aby;
      cur = ab2; depth = 0;
      ab2.vR.copy(P.vel); P.vel.x /= ab2.k; P.vel.z /= ab2.k; ab2.vB.copy(P.vel); toV(P.pos);
      inn(this); install(ab2);
      try { return up.call(this, dt * ab2.tempo); } finally {
        uninstall(ab2); out(this);
        toR(P.pos); P.vel.set(ab2.vR.x + (P.vel.x - ab2.vB.x), ab2.vR.y + (P.vel.y - ab2.vB.y), ab2.vR.z + (P.vel.z - ab2.vB.z));
        cur = null; depth = 0; ab2.ran = true;
        if (G.world && G.world.tiles) settle(this);
        A.stat.frames++;
      }
    };
    // a push from outside its own update (a group's two eased apart, multiboss.js spread; one stepping out of a duel's ring): not out
    // over the dark or onto a tile about to go - it stops at the edge, as its own steps do (settle above)
    const gm = b.groundMove;
    if (typeof gm === 'function') b.groundMove = function () {
      if (cur || !this.aby || !(G.world && G.world.tiles)) return gm.apply(this, arguments);
      const x0 = this.pos.x, z0 = this.pos.z, r = gm.apply(this, arguments);
      if (A.stands(this.aby, this.pos.x, this.pos.z)) this.aby.last.set(this.pos.x, 0, this.pos.z); else { this.pos.x = x0; this.pos.z = z0; }
      return r;
    };
    const dp = b.dispose;
    b.dispose = function () { const r = dp.apply(this, arguments); if (this.aby && this.aby.pool) this.aby.pool.material.opacity = 0; if (this.aby) A.dropShells(this.aby); if (A.live === this) A.live = null; return r; };
    A.live = b; A.stat.made++;
    if (!world._abyBanner) { world._abyBanner = true; G.ui.banner(b.def.name, '— 最後の守護者 —'); } // (a group: the first one's)
    return b;
  };
  // the glow on the floor under it: one of those made with the field, each guardian its own (one more made if ever they run short)
  function poolFor(world) {
    const L = world.abyssPools || [];
    let pl = L.find((q) => !q.userData.abyTaken);
    if (!pl && L.length) { pl = L[0].clone(); pl.material = L[0].material.clone(); pl.material.opacity = 0; if (L[0].parent) L[0].parent.add(pl); L.push(pl); }
    if (pl) pl.userData.abyTaken = true;
    return pl || null;
  }
  // the last guardian's rift: the larger one (rift.js)
  if (G.Rift) { const ro = G.Rift.open; G.Rift.open = function (pos, grand) { return ro.call(this, pos, grand || !!(G.world && G.world.abyss)); }; }
  // the start of the fight: the guardian built as ever, then given its deep form
  { const st = BS.start;
    BS.start = function (id, level, world) {
      if (!(world && world.abyssIds && world.abyssIds.includes(id))) return st.apply(this, arguments);
      // (its own codex entry, not the guardian's it was made from: a guardian of its own. The dev menu's marks nothing)
      const S = G.save, mk = S.mark; S.mark = function (kind) { if (kind !== 'bosses') return mk.apply(this, arguments); };
      let b; try { b = st.apply(this, arguments); } finally { S.mark = mk; }
      if (b && !A.pick) S.mark('bosses', A.CODEX_ID(id));
      return b ? A.make(b, world) : b;
    };
  }
  // each frame (after the guardian's own update): the falling floor (where the fight is run: a guest's follows the host's), what rises
  // off it, its footfalls
  // (a group: every one of them, the fallen too until their light is gone)
  A.list = () => (BS.list && BS.list.length ? BS.list : BS.active ? [BS.active] : []).filter((b) => b && b.aby);
  A.frame = function (dt) {
    const L = A.list(); if (!L.length) return;
    let ran = false; for (const b of L) if (b.aby.ran) { ran = true; b.aby.ran = false; }
    const D = G.Duel, duel = !!(D && D.cur && D.authority && L.includes(D.cur.b));
    if (ran || duel) floor(L.filter((b) => !b._gone), dt, duel);
    for (const b of L) { if (b.dead && !b.aby.shells && b._gone) continue; aura(b, dt); steps(b, dt); }
    // (its own flame and smoke: the game's measure of a particle on the screen, its fog, its light, then moved on - once a frame for all)
    const ab = L[0].aby;
    for (const [mine, theirs] of [[ab.pf, G.fx.flame], [ab.pg, G.fx.add]]) {
      if (!mine || !theirs) continue;
      const u = mine.mat.uniforms, v = theirs.mat.uniforms;
      for (const key of ['uScale', 'uFogD', 'uLit', 'uCover']) if (u[key] && v[key]) u[key].value = v[key].value;
      if (u.uFogC && v.uFogC) u.uFogC.value.copy(v.uFogC.value);
      mine.update(dt);
    }
  };
  { const fu = G.fx.update; G.fx.update = function (dt) { if ((BS.active && BS.active.aby) || (BS.list && BS.list.length)) A.frame(dt); return fu.apply(this, arguments); }; }
  // a group's places across the floor (multiboss.js BS.place moves each by dx, a spread for guardians of their own size): k times as far
  // apart, each on whole tiles
  BS.onPlace = function (b, i, n, dx) {
    const ab = b && b.aby; if (!ab) return;
    b.pos.x += dx * (ab.k - 1); ab.last.set(b.pos.x, 0, b.pos.z); A.onFloor(ab, ab.last, ab.rr * 0.5);
    b.pos.x = ab.last.x; b.pos.z = ab.last.z; ab.lp.copy(b.pos);
    if (b.root) { b.root.position.x = b.pos.x; b.root.position.z = b.pos.z; }
    if (b.updateHits) b.updateHits();
  };
  // (its size, for the group's own rules: how far apart two stand, how far out of a duel's ring the others wait)
  BS.radiusOf = (b) => (b && b.aby ? b.aby.rr : (b && b.S && b.S.radius) || 1.5);
})();
