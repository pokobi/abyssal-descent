'use strict';
// Co-op: what one player does with skills, ultimates and throwables is seen by the others.
//  - the big effects (explosions, rings, flashes, beams, lightning, bubbles, smoke) made by your own actions are replayed on their screens;
//  - your projectiles (grenades, rockets, arrows, orbs ...) fly on their screens too, as pictures only: the damage is worked out where they are thrown;
//  - zones and ultimate auras you leave on the ground are drawn on their screens (their damage is yours);
//  - a grenade that goes off beside someone else's character hurts them as it would hurt its thrower (G.GRENADE_SELF: 5% of its damage).
(function () {
  const K = G.Coop;
  const V = G.U.V;
  const U = G.U;
  const r2 = (v) => Math.round(v * 100) / 100;

  K.installFx = function () {
    const C = G.combat, FX = G.fx, A = G.abilities, P = G.player, GM = G.game;
    K.own = 0;
    // a mythic taken does not slow the world in co-op (the others are playing on): only its picture and sound (mythic_stage.js)
    // (alone again, it does)
    if (G.MythicStage) Object.defineProperty(G.MythicStage.hooks, 'slow', { get: () => !K.live, set() {}, enumerable: true, configurable: true });
    // (the last foe of an area falls, lastblow.js: the world stands on every screen. The word of the clear comes to a guest who felled it
    // himself only after the way to the host and back)
    if (G.LastBlow) Object.defineProperty(G.LastBlow.hooks, 'within', { get: () => (K.live && K.role === 'guest' ? 1.6 : 0.6), set() {}, enumerable: true, configurable: true });
    // (in the hall of descent too: a skill tried there is seen by the others standing in it - hall.js)
    const here = () => K.live || K.hall;
    const own = () => here() && !K._fxNet && !K._noMirror && (K.own > 0 || !!C.curSk);
    const withOwn = (fn) => function () { K.own++; try { return fn.apply(this, arguments); } finally { K.own--; } };
    const enc = (v) => {
      if (v && v.isVector3) return { $v: [r2(v.x), r2(v.y), r2(v.z)] };
      if (v && v === G.player) return { $p: K.id }; // (an effect that follows its caster follows his figure on the other screens)
      if (Array.isArray(v)) return { $a: v.map(enc) };
      if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
      if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return K.plain(v);
      return null;
    };
    const dec = (v) => (v && v.$v ? V(...v.$v) : v && v.$p !== undefined ? (K.players.get(v.$p) || { pos: V(0, -999, 0) }) : v && v.$a ? v.$a.map(dec) : v && typeof v === 'object' ? K.unplain(v) : v);
    const q = [];
    const push = (m) => { if (q.length < 60) q.push(m); };

    // ---------------- effects ----------------
    for (const fn of ['explosion', 'ring', 'flash', 'beam', 'lightning', 'bubble', 'smoke', 'fireBurst', 'dust', 'sparks']) {
      const f = FX[fn];
      FX[fn] = function () {
        if (own() && !(K._vxDepth > 0)) push(['f', fn, Array.prototype.map.call(arguments, enc)]);
        return f.apply(FX, arguments);
      };
    }
    // the mesh effects (vfx.js) go the same way; what one of them makes on its own (a nova's spikes, its bolts) is not sent again
    const VX = G.vfx;
    // (支援砲撃's flare lying in its smoke and its shells, 突破's scraped ground and its split floor, 標的指定's marks - by the foe's
    // number: vfx.js, the block at its end)
    for (const fn of ['nova', 'wave', 'pillar', 'slash', 'spikes', 'meteor', 'bell', 'shield', 'motes', 'area', 'wall', 'tube', 'fan', 'vortex', 'flareSmoke', 'shellIn', 'shellBlast', 'ceilSand', 'scrape', 'quake', 'foeMark', 'foeMarkMore', 'rewindGhost', 'foeMove', 'flameBurst', 'bloodDraw']) {
      const f = VX[fn]; if (!f) continue;
      VX[fn] = function () {
        if (own() && !(K._vxDepth > 0)) push(['v', fn, Array.prototype.map.call(arguments, enc)]);
        K._vxDepth = (K._vxDepth || 0) + 1;
        try { return f.apply(VX, arguments); } finally { K._vxDepth--; }
      };
    }
    // the 秘伝's pictures (一閃's shaft of light, 飛燕's flying crescent: classes.js) come only from the player's own blows
    for (const fn of ['focusBeam', 'skySlash']) {
      const f = VX[fn]; if (!f) continue;
      VX[fn] = function () {
        if (here() && !K._fxNet && !K._noMirror && !(K._vxDepth > 0)) push(['v', fn, Array.prototype.map.call(arguments, enc)]);
        K._vxDepth = (K._vxDepth || 0) + 1;
        try { return f.apply(VX, arguments); } finally { K._vxDepth--; }
      };
    }
    // 追加砲撃 of the 兵士 (classes.js): its shell coming in and landing are the player's own, seen on the other screens as the ultimate's are
    // (the blast's damage is worked out where it was called, as a grenade's is)
    const CLs = G.Classes;
    for (const fn of ['mortarIn', 'mortarHit']) { const f = CLs && CLs[fn]; if (f && !f._own) { CLs[fn] = withOwn(f); CLs[fn]._own = true; } }
    // a held beam (a guardian's sweeping laser): its position goes out 20 times a second and the other screens hold their own copy
    const vray = VX.ray, rays = new Map(); let rid = 0;
    VX.ray = function (col, c2, al) {
      const h = vray.call(VX, col, c2, al);
      if (own() && !(K._vxDepth > 0)) {
        const id = K.id + '-' + (++rid), set0 = h.set; let last = 0;
        h.set = function (a, b, r, rv) { set0.call(h, a, b, r, rv); const now = performance.now(); if (now - last > 45) { last = now; push(['vr', { id, a: K.vec(a), b: K.vec(b), r: r2(r), rv: rv == null ? null : r2(rv), c: col, c2: c2 ?? null, al: al ?? null }]); } };
      }
      return h;
    };
    // the same for an upright sheet of light
    const vcurt = VX.curtain, curts = new Map();
    VX.curtain = function (col) {
      const h = vcurt.call(VX, col);
      if (own() && !(K._vxDepth > 0)) {
        const id = K.id + '-k' + (++rid), set0 = h.set; let last = 0;
        h.set = function (a, b, ha, hb) { set0.call(h, a, b, ha, hb); const now = performance.now(); if (now - last > 45) { last = now; push(['vk', { id, a: K.vec(a), b: K.vec(b), ha: r2(ha), hb: r2(hb), c: col }]); } };
      }
      return h;
    };
    const putCurtain = (m) => { const a = K.v3(m && m.a), b = K.v3(m && m.b); if (!a || !b) return; let h = curts.get(m.id); if (!h || h.gone) { K._fxNet = true; try { h = vcurt.call(VX, m.c); } finally { K._fxNet = false; } curts.set(m.id, h); } h.set(a, b, m.ha, m.hb); if (curts.size > 40) for (const [k, v] of curts) if (v.gone) curts.delete(k); };
    const putRay = (m) => { const a = K.v3(m && m.a), b = K.v3(m && m.b); if (!a || !b) return; let h = rays.get(m.id); if (!h || h.gone) { K._fxNet = true; try { h = vray.call(VX, m.c, m.c2 ?? undefined, m.al ?? undefined); } finally { K._fxNet = false; } rays.set(m.id, h); } h.set(a, b, m.r, m.rv ?? undefined); if (rays.size > 40) for (const [k, v] of rays) if (v.gone) rays.delete(k); };
    // a shock ring running out over the floor, jumped over (FX.shockRing: a guardian's ground wave): how wide it is goes out 20 times a
    // second, and the other screens run their own copy on between two words. (each: one every screen draws for itself)
    const fring = FX.shockRing, rings = new Map();
    // (or the fifth is the part of it that is drawn, fx.js clip)
    // (mild, a sixth: only a wave's own ring is, and a wave is sent whole - what goes out from here is always one to jump)
    FX.shockRing = function (c, color, hw, maxR, x, mild) {
      const each = x === true, clip = Array.isArray(x) ? x : undefined, h = fring.call(FX, c, color, hw, maxR, clip, mild);
      if (each || !here() || K._fxNet || K._vxDepth > 0) return h;
      const id = K.id + '-w' + (++rid), at = K.vec(c), set0 = h.set, off0 = h.dispose; let last = 0;
      h.set = function (r, a) { set0.call(h, r, a); if (!own()) return; const now = performance.now(); if (now - last > 45) { last = now; push(['sr', { id, c: at, r: r2(r), a: a === undefined ? 1 : r2(a), n: Math.round(now), k: color, w: hw, m: maxR }]); } };
      h.dispose = function () { if (last && !h.dead) push(['sx', id]); return off0.call(h); };
      return h;
    };
    const putRing = (m) => {
      const c = K.v3(m && m.c); if (!c || !(m.r >= 0)) return;
      const now = performance.now(); let t = rings.get(m.id);
      if (!t) { t = { h: fring.call(FX, c, m.k, m.w, m.m), v: 0, r: m.r, n: m.n, on: 0 }; rings.set(m.id, t); }
      else if (m.n > t.n) { t.v = Math.max(0, Math.min(60, (m.r - t.r) / (m.n - t.n) * 1000)); t.r = m.r; t.n = m.n; }
      t.at = now; t.a = m.a;
    };
    const dropRing = (id) => { const t = rings.get(id); if (t) { rings.delete(id); if (!t.h.dead) t.h.dispose(); } };
    const tickRings = () => {
      const now = performance.now();
      for (const [id, t] of rings) {
        const s = (now - t.at) / 1000; if (s > 0.6 || t.h.dead) { dropRing(id); continue; }
        t.on = Math.max(t.on, t.r + t.v * Math.min(0.25, s)); t.h.set(t.on, t.a);
      }
    };
    // sounds go the same way, a few at a time: skills, the guardian's attacks, and on the host the foes' growls and swings (the guests' foes are puppets and make none)
    // Each goes with where it is heard from. One that takes no place (a blade's swing, a rumble, a chain) or was given none is sent from
    // whoever makes it - you; the foe whose turn it is (K.src); the guardian, heard whole across its fight (GNEAR m) - and is placed there on
    // the other screens: played as it was called it was as loud as one's own, from the middle, however far off its maker was
    // (MINOR: the small ones, gone at so many m)
    let sndN = 0;
    const GNEAR = 14, MINOR = { swing: 30, melee: 30, meleeHit: 30, mech: 30, throwG: 30 };
    K.src = null;
    const srcAt = () => { const s = K.src; if (!s) return P.chestPos(); if (!s.pos) return null; const c = s.centerPos ? s.centerPos() : V(s.pos.x, s.pos.y + 1.5, s.pos.z); return c && Number.isFinite(c.x + c.y + c.z) ? c : null; };
    const hasAt = (v) => !!v && typeof v === 'object' && Number.isFinite(v.x + v.z);
    const pushS = (fn, a) => {
      if (sndN >= 10) return; sndN++;
      const e = ['s', fn, Array.prototype.map.call(a, enc)];
      if (!Array.prototype.some.call(a, hasAt)) { const c = srcAt(); if (c) { e.push(K.vec(c)); if (K.src && K.src === G.bosses.active) e.push(GNEAR); } }
      push(e);
    };
    const playS = (fn, a, at, near) => { const f = () => G.sfx[fn](...a.map(dec)); const p = K.v3(at); if (p) G.sfx.from(p, near > 0 ? { near: Math.min(GNEAR, near) } : { reach: MINOR[fn] || 0 }, f); else f(); };
    for (const fn of ['monster', 'magic', 'whoosh', 'attackWind', 'rumble', 'mech', 'shieldBreak', 'thunder', 'bell', 'chain', 'zap', 'fire', 'stoneGrind', 'swing', 'impact', 'spit', 'ice', 'plantFoeNet', 'foeMove', 'artyBoom', 'shellWhistle', 'flareHiss', 'breach', 'mythic', 'maceToll']) {
      const f = G.sfx[fn]; if (!f) continue;
      G.sfx[fn] = function () {
        if (own() || (K.ownS > 0 && !K._fxNet)) pushS(fn, arguments);
        return f.apply(G.sfx, arguments);
      };
    }
    // Your blows. The swing is made as the button goes down, before the hands are busy with it: the scope above, which looks at whether they
    // were as the frame began, let the first of a string go unheard. And the blow landing on a body, the lunge of a skill's too
    K.mel = 0;
    const inBlow = (o, k) => { const f = o[k]; if (f) o[k] = function () { K.mel++; try { return f.apply(this, arguments); } finally { K.mel--; } }; };
    inBlow(G.weapons, 'updateMeleeMode'); inBlow(G.weapons, 'throwDagger');
    const mine = () => here() && !K._fxNet && !K._noMirror && !(K.ownS > 0) && !K.src;
    for (const [fn, when] of [['swing', () => K.mel > 0], ['meleeHit', (a) => !!a[0]], ['melee', (a) => a[0] && !!P.lunge && !(K._vxDepth > 0)]]) {
      const f = G.sfx[fn], sent = fn === 'swing'; if (!f) continue;   // (sent: by the list above already where a skill or a busy hand makes it)
      G.sfx[fn] = function () {
        if (when(arguments) && mine() && !(sent && own())) pushS(fn, arguments);
        return f.apply(G.sfx, arguments);
      };
    }
    // (a gun's last shots, said after its last word: core.js)
    K.fxSay = push;
    // 居合斬り・盾突進 (abilities.js): the wake and the cuts, and their sounds (each given where it is, so that it is heard from there)
    for (const fn of ['rushTrail', 'rushMark', 'railShot', 'netCast']) {
      const f = VX[fn]; if (!f) continue;
      VX[fn] = function () {
        if (own() && !(K._vxDepth > 0)) push(['v', fn, Array.prototype.map.call(arguments, enc)]);
        K._vxDepth = (K._vxDepth || 0) + 1;
        try { return f.apply(VX, arguments); } finally { K._vxDepth--; }
      };
    }
    for (const fn of ['rushCut', 'rushSever', 'shieldCharge', 'shieldSlam', 'rewind', 'railShot', 'netThrow']) {
      const f = G.sfx[fn]; if (!f) continue;
      G.sfx[fn] = function () {
        if (own()) pushS(fn, arguments);
        return f.apply(G.sfx, arguments);
      };
    }
    // the pictures of the newer skills name themselves (VX.shared: skillnew_a.js): sent as they were called, their sounds are made in them
    for (const fn of VX.shared || []) {
      const f = VX[fn]; if (!f) continue;
      VX[fn] = function () {
        if (own() && !(K._vxDepth > 0)) push(['v', fn, Array.prototype.map.call(arguments, enc)]);
        K._vxDepth = (K._vxDepth || 0) + 1;
        try { return f.apply(VX, arguments); } finally { K._vxDepth--; }
      };
    }
    // what the guardian does happens only on the host: its effects are sent, as for a skill (its fall and the last guardian's change of form run on every machine)
    const bu = G.bosses.update;
    G.bosses.update = function (dt) {
      const b = G.bosses.active;
      if (!(K.role === 'host' && K.live && b && !b.dead && b.state !== 'transform')) return bu.call(G.bosses, dt);
      const s0 = K.src; K.src = b;
      K.own++; try { return bu.call(G.bosses, dt); } finally { K.own--; K.src = s0; }
    };
    if (K.role === 'host') {
      const Ep = G.enemies.Enemy.prototype, up = Ep.update;
      Ep.update = function (dt) { const s0 = K.src; K.src = this; K.ownS = (K.ownS || 0) + 1; try { return up.call(this, dt); } finally { K.ownS--; K.src = s0; } };
    }
    // a melee weapon's sparks and swings
    const wu = G.weapons.update;
    G.weapons.update = function (dt) { const m = P.meleeMode && G.weapons.meleeBusy && G.weapons.meleeBusy(); if (m) K.own++; try { return wu.call(G.weapons, dt); } finally { if (m) K.own--; } };
    // ---------------- throwables and skills: the scopes that are not skills ----------------
    A.releaseGrenade = withOwn(A.releaseGrenade);
    A.grenadeEffect = withOwn(A.grenadeEffect);
    A.applyItem = withOwn(A.applyItem);
    A.summonSkeleton = withOwn(A.summonSkeleton);

    // ---------------- projectiles ----------------
    const PJ = ['kind', 'look', 'grav', 'life', 'radius', 'fuse', 'bounce', 'sticky', 'explode', 'pierce', 'homing', 'seek', 'lookS', 'swell', 'prox', 'lay']; // (lay: 感圧信管, a launcher's round to lie where it comes to rest, its number: its fuse does not run; prox: 近接信管, it ends by the foe it passes; lookS: a grenade launcher's little ones, クラスター弾, drawn as small: combat.js; swell: one held to gather is larger, skillcast.js)
    // 感圧信管 (combat.js C.LAID): each of mine in the air by its number. One gone off without lying down takes its picture with it on the
    // other screens ('lx'); one laid is told with the mines below, and takes the place of the picture that flew
    const myLay = new Map();
    const layNow = () => { for (const [n, p] of myLay) if (!C.projectiles.includes(p)) { myLay.delete(n); if (!C.laid.some((q) => q.p === p)) push(['lx', n, K.id]); } };
    const layGone = (n, who) => { for (let i = C.projectiles.length - 1; i >= 0; i--) { const p = C.projectiles[i]; if (p.owner === 'remote' && p.lay === n && p.layOf === who) C.dropProjectile(p); } };
    const sp = C.spawnProjectile;
    C.spawnProjectile = function (o) {
      const p = sp.call(C, o);
      if (here() && !K._pjNet && o.owner === 'player' && !o.mine && o.pos && o.vel) {
        const m = { pos: enc(o.pos), vel: enc(o.vel), who: K.id };
        if ((o.homing || o.seek) && o.target && o.target._nid) m.tg = o.target._nid; // (the foe a homing one is aimed at: the same foe on every screen)
        for (const k of PJ) if (o[k] !== undefined && typeof o[k] !== 'function' && typeof o[k] !== 'object') m[k] = o[k];
        if (p && p.lay) myLay.set(p.lay, p);
        push(['p', m]);
      }
      return p;
    };
    // A picture of someone else's shot flies through the foes on this screen (only its shooter's screen strikes them). On its shooter's
    // screen a shot that meets a foe (combat.js, the projectiles' step) sticks to it if it is sticky, else bursts there if it bursts (a
    // rocket, a launcher's round, a fireball, a thrown grenade still in the air), else strikes it and goes on through as many more as it
    // pierces, ending at the next (a bolt that pierces 2 ends in the third foe; a spear that pierces 99 goes through them all). The
    // picture does the same here: it ends at that foe (it would fly on behind it, and a pointed one stick in the wall there for 4 s), or
    // sticks to it and goes with it. The foes are looked for along its flight, its fall included, up to the first wall, each counted
    // once; one that moves on meanwhile is let be. Bounces are not followed: one that meets the ground first goes on as before.
    const _a = V(), _b = V(), _d = V();
    // (what a shot of player who's can strike, along o + d x maxT: the foes; in a bout the one it is fought against - versus.js K.boutHits)
    const struckBy = (who, o, d, maxT, seen, pad) => (K.boutOn() ? K.boutHits(who, o, d, maxT, seen, pad) : G.enemies.raycastAll(o, d, maxT, seen, pad));
    const nthFoe = (o, n, who) => {
      const sp = o.vel.length(); if (!(sp > 0) || !G.enemies.raycastAll || !(n >= 1)) return null;
      const g = (o.grav || 0) * G.gravK(), at = (t, out) => out.copy(o.pos).addScaledVector(o.vel, t).setY(o.pos.y + o.vel.y * t - 0.5 * g * t * t);
      const step = Math.min(0.1, Math.max(1 / 60, 3 / sp)), seen = new Set();
      for (let t = 0; t < o.life; t += step) {
        const t1 = Math.min(o.life, t + step);
        at(t, _a); at(t1, _b); _d.subVectors(_b, _a); const L = _d.length(); if (L < 1e-6) continue; _d.divideScalar(L);
        const wh = G.world.raycast(_a, _d, L), end = wh ? wh.t : L;
        for (const hit of struckBy(who, _a, _d, end, seen, o.radius || 0.12)) {
          if (!(hit.t >= 0) || hit.t > end) continue;
          seen.add(hit.e);
          if (seen.size >= n) return { t: t + (t1 - t) * hit.t / L, e: hit.e, p: _a.clone().addScaledVector(_d, hit.t) };
        }
        if (wh) return null;
      }
      return null;
    };
    const sticks = [], homers = [];
    const putProjectile = (m) => {
      const p0 = K.v3(m && m.pos && m.pos.$v), v0 = K.v3(m && m.vel && m.vel.$v); if (!p0 || !v0) return;
      const o = { owner: 'remote', dmg: 0, info: { src: 'explosion', remoteViz: true }, pos: p0, vel: v0 };
      for (const k of PJ) if (m[k] !== undefined) o[k] = m[k];
      if (o.swell !== undefined) o.swell = Math.max(1, Math.min(2, +o.swell || 1));
      o.life = Math.min(o.life || 6, 8);
      // (the foe it ends at: the first if it sticks or bursts, else the one past as many as it pierces)
      const n = o.sticky || o.explode ? 1 : Math.floor(Math.max(0, o.pierce || 0)) + 1;
      // (a homing one turns: no flight to foresee. It is steered and ended as it flies: homeNow)
      if ((o.homing || o.seek) && m.tg) o.target = G.enemies.list.find((e) => e._nid === m.tg && e.alive) || null;
      if (o.seek && K.boutOn()) o.target = K.boutFoe(m.who);
      const f = n <= 20 && !o.homing && !o.seek ? nthFoe(o, n, m.who) : null;
      if (f && !o.sticky) o.life = Math.min(o.life, f.t);
      let p;
      K._pjNet = true;
      try { p = sp.call(C, o); } finally { K._pjNet = false; }
      if (p && o.lay) p.layOf = m.who;
      if (f && o.sticky && p) sticks.push({ p, e: f.e, t: f.t, off: f.p.clone().sub(f.e.centerPos()) });
      if ((o.homing || o.seek) && p) homers.push({ p, n, who: m.who, seen: new Set(), prev: p.pos.clone() });
    };
    // (a sticky picture reaching its foe: stuck to it, as combat.js sticks a real one)
    const stickNow = () => {
      for (let i = sticks.length - 1; i >= 0; i--) {
        const s = sticks[i], p = s.p;
        if (!C.projectiles.includes(p) || p.stuck) { sticks.splice(i, 1); continue; }
        if (p.t < s.t) continue;
        sticks.splice(i, 1);
        if (!s.e.alive) continue;
        p.stuck = true; p.stuckTo = s.e; p.stuckOff = s.off; p.pos.copy(s.e.centerPos()).add(s.off); p.mesh.position.copy(p.pos);
      }
    };
    // A foe's shot that bends after one of you (hw: who it was loosed at, host.js) bends after that one on every screen. Each has its own copy of
    // it, and each bent after whoever looked at it: one shot at one of you came round on all
    C.homeTo = (p) => {
      if (!K.live || p.hw === undefined || p.hw === K.id) return P.chestPos();
      const rp = K.players.get(p.hw); return rp && !rp.dead && rp.pos ? V(rp.pos.x, rp.pos.y + 1.17, rp.pos.z) : null;
    };
    // A homing picture (a soul bolt): combat.js turns any shot with homing towards its target while that lives; the shooter's own screen
    // picks the nearest foe within 30 m (enemies.js nearest) when it has none or it falls, and so is it done here. (A following gun's round,
    // seek: combat.js seekTurn turns it, and picks its next, by itself.)
    // It ends where its shooter's would: at the foe it meets, the first if it sticks or bursts, else the one past as many as it pierces,
    // each foe counted once - looked for along the way it moved since it was last looked at.
    const homeNow = () => {
      for (let i = homers.length - 1; i >= 0; i--) {
        const h = homers[i], p = h.p;
        if (!C.projectiles.includes(p) || p.stuck || p.life <= 0) { homers.splice(i, 1); continue; }
        if (p.homing && (!p.target || !p.target.alive)) p.target = K.boutOn() ? K.boutFoe(h.who) : G.enemies.nearest(p.pos, 30);
        _d.subVectors(p.pos, h.prev); const L = _d.length();
        if (L > 1e-6) {
          _d.divideScalar(L);
          for (const hit of struckBy(h.who, h.prev, _d, L, h.seen, p.radius || 0.12)) {
            if (!(hit.t >= 0) || hit.t > L) continue;
            h.seen.add(hit.e);
            if (h.seen.size < h.n) continue;
            const at = h.prev.clone().addScaledVector(_d, hit.t);
            homers.splice(i, 1);
            if (p.sticky) { p.stuck = true; p.stuckTo = hit.e; p.stuckOff = at.clone().sub(hit.e.centerPos()); p.pos.copy(at); }
            else { p.pos.copy(at); p.life = 0; }
            p.mesh.position.copy(p.pos);
            break;
          }
        }
        h.prev.copy(p.pos);
      }
    };
    // (both after every step of the shots: a page that gets no animation frames - a tab not on screen, a busy machine - has its world
    // run in a run of steps at once by core.js, and a homing picture must find its foe and end at it on each of them, as the real one does)
    const cu = C.update;
    C.update = function () { const r = cu.apply(this, arguments); if (here()) { if (myLay.size) layNow(); if (sticks.length) stickNow(); if (homers.length) homeNow(); } return r; };
    // ---------------- explosions ----------------
    const ex = C.explode;
    C.explode = function (pos, r, dmg, info) {
      if (info && info.remoteViz) return; // a picture of someone else's shot: the real blast is theirs
      if (!here()) return ex.call(C, pos, r, dmg, info);
      // (a foe's blast is sent on its own: not twice)
      if (info && info.enemy) { K._noMirror = (K._noMirror || 0) + 1; try { return ex.call(C, pos, r, dmg, info); } finally { K._noMirror--; } }
      K.own++;
      try {
        if (info && (info.grenade || info.selfHit) && !info.isCluster && !info.noSelf) push(['x', { p: K.vec(pos), r: r2(r * (1 + P.stats.explosionRadius)), d: r2(dmg), who: K.id, sl: info.selfSlow || 0, k: G.RunLog.key(info, 'explosion') }]);
        return ex.call(C, pos, r, dmg, info);
      } finally { K.own--; }
    };
    // a grenade of someone else: 5% of its damage (G.GRENADE_SELF), as for its own thrower
    const friendly = (m) => {
      if (!K.ff || P.dead || GM.state === 'dead' || !G.world || K.boutOn()) return; // (in a bout the blast itself strikes: versus.js)
      const p = K.v3(m && m.p); if (!p || !(+m.d > 0)) return;
      const d = P.pos.distanceTo(p);
      if (d < m.r) { C.damagePlayer(m.d * G.GRENADE_SELF / ((C.ENEMY_DMG || 1) * Math.max(0.1, 1 + G.Toll.dmg())), { src: 'explosion', pos: p, blW: (K.players.get(m.who) || {}).name, blA: (typeof m.k === 'string' && (G.RunLog.nameOf(m.k) || [])[1]) || undefined }); if (m.sl) C.selfSlow(m.sl); }
    };

    // 影分身: they stand on the other screens by each one's own word (core.js sd); what they do goes with it, ten shots a second at most
    let shT = 0;
    A.onShadow = function (ml, acts) {
      const now = performance.now(); if (!here() || K._net || !acts.length || (!ml && now - shT < 100)) return;
      shT = now; push(['sd', { w: K.id, m: ml ? 1 : 0, a: acts.map(([i, p]) => [i, K.vec(p)]) }]);
    };
    // a decoy draws the foes, whoever set it down (the foes are the host's)
    const ad = C.addDecoy;
    let dn = 0;
    C.addDecoy = function (pos, dur, x, r) {
      const d = ad.call(C, pos, dur, x, r);
      if (K.live && !K._net) { d.nk = K.id + ':' + (++dn); push(['d', { p: K.vec(pos), dur: r2(dur), who: K.id, r: r2(d.r), n: dn }]); }
      return d;
    };
    // A blow at it wears a second off it where the blow is worked out (a foe's: on the host's page; a rival's in a bout: on that one's), and
    // its maker's skill may give it more: by how much is told, and it goes at the same moment for everyone, its last blast with it
    C.decoyTold = (d, s) => { if (K.live && d.nk) push(['dk', d.nk, r2(s)]); };
    const decoyWorn = (k, s) => { if (!Number.isFinite(s) || Math.abs(s) > 60) return; const d = C.decoys.find((o) => o.nk === k); if (d) { d.t += s; d.sy += s; } };
    // ---------------- things a skill sets down: walls (they stop everyone), the bolt turret ----------------
    const Wp = G.world.constructor.prototype, ac = Wp.addCollider;
    let lastCol = null;
    Wp.addCollider = function () { const c = ac.apply(this, arguments); if (here() && C.curSk && !K._net) lastCol = c; return c; };
    C.walls.push = function (o) {
      const r = Array.prototype.push.call(this, o);
      // (石壁: its middle, the way it runs and its size - it may lie askew, abilities.js A.stoneWall; any other wall: its box)
      if (here() && !K._net && o && o.wall && A.stoneWall) push(['wl', { w: o.wall.map((v) => Math.round(v * 1000) / 1000), t: r2(o.t), who: K.id }]);
      else if (here() && lastCol && !K._net) { const c = lastCol; push(['wl', { b: [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1].map(r2), t: r2(o.t) }]); }
      lastCol = null;
      return r;
    };
    const putWall = (a) => {
      if (a.w && A.stoneWall) {
        // (石壁: one of each player's at a time - theirs standing here crumbles as the new one rises, and the fields that came with it,
        // 棘の壁 and 癒しの壁, go with it: abilities.js A.dropWall)
        if (a.who !== undefined) {
          for (const w of C.walls.slice()) if (w.who === a.who && w.wall) A.dropWall(w);
          for (let i = vz.length - 1; i >= 0; i--) if (vz[i].who === a.who && vz[i].bw) { G.vfx.zoneEnd(vz[i]); vz.splice(i, 1); }
        }
        let w = null; K._net = true; try { w = A.stoneWall(a.w[0], a.w[1], a.w[2], a.w[3], a.w[4], a.w[5], a.w[6], a.w[7], a.t, { net: true }); } finally { K._net = false; }
        if (w && a.who !== undefined) w.who = a.who;
        return;
      }
      const [x0, y0, z0, x1, y1, z1] = a.b, w = G.world, col = Object.assign(ac.call(w, x0, y0, z0, x1, y1, z1, { surf: 'stone' }), { temp: true });
      const mesh = new THREE.Mesh(G.Props.PG.box, w.mats.block); mesh.scale.set(x1 - x0, y1 - y0, z1 - z0); mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); G.scene.add(mesh);
      G.fx.dust(V((x0 + x1) / 2, y0, (z0 + z1) / 2), V(0, 1, 0), 0x8a8070, 12);
      Array.prototype.push.call(C.walls, { t: a.t, remove() { col.alive = false; G.scene.remove(mesh); G.fx.debris(V((x0 + x1) / 2, y0 + 1, (z0 + z1) / 2), G.world.mats.block, 10, 0.3, 4); } });
    };
    const tu = C.spawnTurret;
    C.spawnTurret = function (pos, dur, dmg, yaw) { const r = tu.call(C, pos, dur, dmg, yaw); if (here() && !K._net) push(['tu', { p: K.vec(pos), t: r2(dur), y: r2(yaw || 0) }]); return r; };
    const putTurret = (a) => { K._net = true; let r; try { r = tu.call(C, V(...a.p), a.t, 0, a.y); } finally { K._net = false; } if (r) { r.update = function () {}; r.info = () => null; } };
    // ---------------- zones ----------------
    const zn = C.zone, vz = [];
    // smoke ends on every screen when it ends on its maker's: each screen's game clock runs at its own pace (a slow frame counts for at most
    // 0.05 s), so the maker numbers its smoke (sid) and says when it is gone ('ze'); a copy waits for that near its end, thinned
    // (and hiding still, as the maker's does), or 10 s if it never comes (its maker gone). The host's real zone for a guest's smoke goes with its copy
    const mySmoke = []; let zSeq = 0;
    C.zone = function (pos, r, dur, kind, dps, opts) {
      const z = zn.call(C, pos, r, dur, kind, dps, opts);
      if (here() && !(opts && opts.enemy) && !K._net) {
        const sid = kind === 'smoke' && z ? ++zSeq : 0;
        if (sid) mySmoke.push({ z, sid });
        push(['z', { p: K.vec(pos), r: r2(r), dur: r2(dur), k: kind, who: K.id, fol: opts && opts.follow ? 1 : 0, hps: ((opts && opts.hps) || 0) * C.healK(), bw: C.curSk === 'barrier' ? 1 : 0, can: opts && opts.can ? 1 : 0, sid, dr: opts && opts.drift ? [r2(opts.drift[0]), r2(opts.drift[1])] : 0 }]); // (dr: 風下, the way it drifts - skillfull_a.js)
      }
      return z;
    };
    const dropHz = (z) => { if (z.hz) { const j = C.zones.indexOf(z.hz); if (j >= 0) { G.vfx.zoneEnd(z.hz); C.zones.splice(j, 1); } z.hz = null; } };
    const endCopy = (i) => { const z = vz[i]; G.vfx.zoneEnd(z); dropHz(z); vz.splice(i, 1); };
    // told its maker's is gone: at its last moment, gone now; a copy behind (this screen's clock slower) stops hiding now and fades out as it would
    const smokeGone = (i) => { const z = vz[i]; if (z.t >= z.dur - 1.7) { endCopy(i); return; } z.t = z.dur - 1.6; z.sid = 0; z.gone = 1; dropHz(z); };
    let vzGT = null;
    const zoneVisual = (z, dt) => { G.vfx.zoneTick(z, dt); };

    // ---------------- ultimate auras ----------------
    const sentAura = new WeakSet(), vAuras = [], goingAura = [];
    let auraT = 0;
    const scanAuras = () => {
      for (const a of A.auras) {
        if (sentAura.has(a)) continue;
        sentAura.add(a);
        const m = { id: Math.random().toString(36).slice(2, 8), k: a.kind, t: r2(a.t), r: r2(a.r || 3), col: a.col || 0, fol: a.follow ? 1 : 0, who: K.id, heal: (a.heal || 0) * C.healK() }; // (回復力 is the giver's: combat.js heal)
        if (a.c) m.c = K.vec(a.c);
        if (a.pt) m.pt = K.vec(a.pt);
        a._cid = m.id; goingAura.push(a);
        push(['a', m]);
      }
      // (one that ended before its time - its last blow, skillcast_d.js; its caster's death: gone from their screens too)
      for (let i = goingAura.length - 1; i >= 0; i--) { const a = goingAura[i]; if (A.auras.includes(a)) continue; goingAura.splice(i, 1); if (a.t > 0.15) push(['ae', a._cid]); }
      auraT -= 0.1;
    };
    const beamUpdates = () => {
      for (const a of A.auras) if (a.kind === 'beam' && a._cid) push(['b', { id: a._cid, pt: K.vec(a.pt) }]);
    };
    const auraVisual = (a, dt) => {
      const rp = K.players.get(a.who);
      // (one that goes about with its maker, who has left: over - it went on round whoever looked)
      if (!rp && !a.c && !a.pt) { a.t = 0; return; }
      const c = a.k === 'beam' && a.pt ? a.pt : a.fol && rp ? rp.pos : a.c ? a.c : rp ? rp.pos : P.pos;
      G.vfx.auraTick(a, c, dt); // (the same look as the caster's own: vfx.js)
      // the sanctuary heals everyone inside it
      if (a.k === 'holy' && a.heal && !P.dead && !K.boutOn() && Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < a.r) C.heal(P.stats.maxHp * a.heal * dt, true, 1);
      if (a.k === 'holy' && a.heal && dt > 0 && !K.boutOn()) G.Rooms2.mercBathe('sanct', c, a.r, 0, a.heal * dt);
      if (a.k === 'stomp') { a.tick = (a.tick || 0) - dt; if (a.tick <= 0) { a.tick = 1.5; G.vfx.nova(c.clone(), a.r, 0.25, { style: 'shock', dome: false }); } }
    };

    // ---------------- allies and mines: pictures on the others' screens ----------------
    const myAllies = [], theirAllies = new Map(), theirMines = new Map();
    const bm = G.enemies.buildModel;
    G.enemies.buildModel = function (def, opts) {
      const m = bm.call(G.enemies, def, opts);
      if (here() && opts && opts.ally && !K._net) myAllies.push({ m, id: K.id + '-' + Math.random().toString(36).slice(2, 7), did: def.id, walk: 0, lp: m.group.position.clone() });
      return m;
    };
    const sendAllies = () => {
      for (let i = myAllies.length - 1; i >= 0; i--) {
        const a = myAllies[i], g = a.m.group;
        if (!g.parent) { myAllies.splice(i, 1); push(['ax', a.id]); continue; }
        push(['al', { id: a.id, d: a.did, p: K.vec(g.position), y: r2(g.rotation.y) }]);
      }
      const seen = new Set();
      for (const m of C.mines) {
        if (!m._mid) { m._mid = K.id + '-' + Math.random().toString(36).slice(2, 7); push(['mn', { id: m._mid, p: K.vec(m.pos) }]); }
        seen.add(m._mid);
      }
      for (const q of C.laid) {
        if (!q._mid) { q._mid = K.id + '-' + Math.random().toString(36).slice(2, 7); push(['mn', { id: q._mid, p: K.vec(q.p.pos), k: q.p.look || q.p.kind, s: q.p.lookS || 1, n: q.p.lay, who: K.id }]); }
        seen.add(q._mid);
      }
      for (const id of K._myM || []) if (!seen.has(id)) push(['mx', id]);
      K._myM = seen;
    };
    const putAlly = (a) => {
      let t = theirAllies.get(a.id);
      if (!t) {
        const def = G.ENEMY_BY_ID[a.d]; if (!def) return;
        K._net = true; let m; try { m = bm.call(G.enemies, def, { ally: true }); } finally { K._net = false; }
        G.scene.add(m.group); t = { m, walk: 0, to: V(...a.p), yaw: a.y, seen: 0 }; m.group.position.copy(t.to); theirAllies.set(a.id, t);
      }
      t.to.set(...a.p); t.yaw = a.y; t.seen = 0;
    };
    // a guest's mercenary (K.mercs: team.js) is one more target for the host's foes; its wounds go back to its owner, and what they leave
    // on it (el: the blow's element; lay: what the foe's hand does - said again only as it lasts longer than what was said before)
    if (K.role === 'host') {
      const Ep = G.enemies.Enemy.prototype, tg = Ep.target;
      const toMerc = (t, who) => {
        const say = (e) => K.send({ t: 'fx', e: [e], a: GM.area }, who), till = {};
        return {
          hurt(v, el) { say(['ah', r2(v), 0, el || 0]); }, boss(v, el) { say(['ah', r2(v), 1, el || 0]); },
          lay(k, a, b, c) { if (k !== 'jolt') { const u = GM.time + a; if (u < (till[k] || 0) + 0.15) return; till[k] = u; } say(['ay', k, r2(a), b || 0, c || 0]); },
        };
      };
      Ep.target = function () {
        const r = tg.call(this);
        if (!K.live || !r.isPlayer || r.taunted) return r;
        let best = null, bd = this.pos.distanceTo(r.pos) * 0.85;
        let who = 0;
        for (const [id, t] of K.mercs || []) { if (!t.tg || t.world !== G.world) continue; const d = t.to.distanceTo(this.pos); if (d < bd || (!best && d < t.tn)) { bd = d; best = t; who = id; } }
        if (!best) return r;
        const t = best;
        return { pos: t.to, eye: V(t.to.x, t.to.y + 1.3, t.to.z), vel: V(), invisible: false, isPlayer: false, ally: t.ally || (t.ally = toMerc(t, who)) };
      };
    }
    const dropAlly = (id) => { const t = theirAllies.get(id); if (t) { G.scene.remove(t.m.group); theirAllies.delete(id); } };
    const mineMesh = () => { const m = new THREE.Mesh(G.Props.PG.cyl, new THREE.MeshStandardMaterial({ color: 0x3a3c40, emissive: 0x401008, roughness: 0.5 })); m.scale.set(0.2, 0.06, 0.2); return m; };
    const dropMine = (id) => { const m = theirMines.get(id); if (!m) return; theirMines.delete(id); if (m.free) m.free(); else G.scene.remove(m); };
    const tickViz = (dt) => {
      for (const m of theirMines.values()) if (m.tick) m.tick(dt);
      for (const [id, t] of theirAllies) {
        t.seen += dt; if (t.seen > 1.2) { dropAlly(id); continue; }
        const g = t.m.group, px = g.position.x, pz = g.position.z;
        g.position.lerp(t.to, Math.min(1, dt * 12)); g.rotation.y = t.yaw;
        const sp = Math.hypot(g.position.x - px, g.position.z - pz) / (dt || 1);
        t.walk += sp > 0.3 ? dt * 9 : 0;
        if (t.m.animate) t.m.animate({ walk: t.walk, moving: sp > 0.3, atk: 0, t: GM.time, flinch: 0, state: 'chase' });
      }
    };

    // ---------------- the host's warnings on the floor ----------------
    // each by its number (host.js teleOut): where the host's lies now, eased to between its words, and the end of one called off half way
    const teIn = new Map(); // n -> { o: the pool's entry, t: how far it had run, to: [n, x, y, z, ry] }
    K.teleIn = (n, o) => { if (n > 0 && o) teIn.set(n, { o, t: o.t, to: null }); };
    const teleOn = (s) => s.o.active && s.o.t >= s.t; // (its clock gone back: the entry was taken for another)
    K.handlers.tv = function (m) {
      for (const a of m.m) { const s = Array.isArray(a) && a.length > 4 && a.every((v) => Number.isFinite(v)) && teIn.get(a[0]); if (s) s.to = a; }
      for (const n of m.e) { const s = teIn.get(n); if (s && teleOn(s)) G.fx.endTelegraph(s.o); teIn.delete(n); }
    };
    function stepTeles(dt) {
      const k = 1 - Math.exp(-dt * 20);
      for (const [n, s] of teIn) {
        if (!teleOn(s)) { teIn.delete(n); continue; }
        s.t = s.o.t; const a = s.to; if (!a) continue;
        const p = s.o.m.position, r = s.o.m.rotation, d = a[4] - r.y;
        p.x += (a[1] - p.x) * k; p.y += (a[2] - p.y) * k; p.z += (a[3] - p.z) * k; r.y += Math.atan2(Math.sin(d), Math.cos(d)) * k;
      }
    }

    // ---------------- sending and receiving ----------------
    const base = K.onFrame;
    let sendT = 0;
    K.onFrame = function (dt) {
      if (base) base(dt);
      if (teIn.size) stepTeles(dt);
      if (!here()) return;
      sendT -= dt;
      sndN = 0;
      scanAuras();
      if (sendT <= 0) {
        sendT = 0.05;
        if (A.auras.some((a) => a.kind === 'beam')) { K._bT = (K._bT || 0) + 1; if (K._bT % 3 === 0) beamUpdates(); }
        K._alT = (K._alT || 0) + 1; if (K._alT % 2 === 0) sendAllies();
        if (q.length) { K.send({ t: 'fx', e: q.splice(0, 60), a: K.hall ? undefined : GM.area }); }
      }
      tickViz(dt);
      if (rings.size) tickRings();
      if (VX.ownersHere) VX.ownersHere((w) => w === P || w.id === undefined || K.players.get(w.id) === w);   // (what one who has left had strung: gone with them)
      for (let i = mySmoke.length - 1; i >= 0; i--) if (!C.zones.includes(mySmoke[i].z)) { push(['ze', { who: K.id, sid: mySmoke[i].sid }]); mySmoke.splice(i, 1); }
      { const gt = GM.time; if (vzGT === null || !(gt >= vzGT)) vzGT = gt; const gdt = Math.min(0.1, gt - vzGT); vzGT = gt;
      for (let i = vz.length - 1; i >= 0; i--) {
        const z = vz[i]; z.t += gdt;
        if (z.sid && z.t >= z.dur - 0.4) { z.t = z.dur - 0.4; z.hold = (z.hold || 0) + dt; if (z.hold > 10) { endCopy(i); continue; } }   // (its maker's not gone yet: thin, not gone - at its very end its cloud would go and be poured anew)
        const rp = K.players.get(z.who); if (z.fol && rp) z.pos.copy(rp.pos);
        zoneVisual(z, gdt);
        // a guest's whirl, well or hands: the foes are the host's, so it is here that they are drawn in and held
        if (gdt > 0 && K.role === 'host' && K.live && !K.boutOn()) C.zoneHold(z, gdt, true);
        // a healing field heals whoever stands in it
        if (z.hps && !P.dead && !K.boutOn() && Math.hypot(P.pos.x - z.pos.x, P.pos.z - z.pos.z) < z.r) C.heal(z.hps * gdt, true, 1);
        if (z.hps && gdt > 0 && !K.boutOn()) G.Rooms2.mercBathe('spring', z.pos, z.r, z.hps * gdt);
        // a friend's smoke can hides whoever stands in it, as one's own does: smokeT here goes out with this player's state (ps 16), and the
        // host's foes lose them by it (host.js). (A cloak's smoke, 煙幕 - no can - is left hiding its own maker only.)
        if (z.kind === 'smoke' && z.can && !z.gone && !P.dead && !K.boutOn() && C.inSmoke && C.inSmoke(z, P.pos)) P.smokeT = Math.max(P.smokeT || 0, 0.6);
        if (z.t >= z.dur) endCopy(i);
      } }
      for (let i = vAuras.length - 1; i >= 0; i--) {
        const a = vAuras[i]; a.t -= dt; a.age += dt;
        auraVisual(a, dt);
        if (a.t <= 0) { G.vfx.auraEnd(a); vAuras.splice(i, 1); }
      }
    };
    K.handlers.fx = function (m, from) {
      if (!Array.isArray(m.e)) return;
      // (from another area - sent just before a move, or come after it: its walls, decoys and fields would stand at the same spot of this one)
      const away = m.a !== undefined && !K.hall && m.a !== GM.area;
      for (const ent of away ? [] : m.e) {
        if (!Array.isArray(ent)) continue;
        const [kind, a, b] = ent;
        try {
          if (kind === 'f') { K._fxNet = true; try { FX[a](...b.map(dec)); } finally { K._fxNet = false; } if (a === 'explosion' && b[0] && b[0].$v) G.sfx.explosion(V(...b[0].$v), (b[1] || 4) / 4); }
          // (a picture that makes its own sounds: those with no place of their own come from where it is shown)
          else if (kind === 'v') { K._fxNet = true; try { if (G.vfx[a]) { const c = b.find((v) => v && v.$v); G.sfx.from(c ? K.v3(c.$v) : null, null, () => G.vfx[a](...b.map(dec))); } } finally { K._fxNet = false; } }
          else if (kind === 'sg') { const p = K.v3(a && a.p); if (p && a.i !== K.id) K.hearGun(a, p); }
          else if (kind === 'vr') putRay(a);
          else if (kind === 'vk') putCurtain(a);
          else if (kind === 'sr') putRing(a);
          else if (kind === 'sx') dropRing(a);
          else if (kind === 's') { K._fxNet = true; try { playS(a, b, ent[3], ent[4]); } finally { K._fxNet = false; } }
          else if (kind === 'p') putProjectile(a);
          else if (kind === 'x') friendly(a);
          else if (kind === 'wl') putWall(a);
          else if (kind === 'sd') K.shadeActs(a);
          else if (kind === 'tu') putTurret(a);
          else if (kind === 'ah') { const mc = G.Rooms2.mercAlly, el = typeof ent[3] === 'string' ? ent[3] : null; if (mc && !mc.dead && a > 0) { if (b) G.bosses.hurtMerc(mc, +a, el); else mc.hurt(+a, el); } }
          else if (kind === 'ay') { const mc = G.Rooms2.mercAlly; if (mc && !mc.dead) mc.lay(a, +b || 0, +ent[3] || 0, +ent[4] || 0); }
          else if (kind === 'al') putAlly(a);
          else if (kind === 'ax') dropAlly(a);
          else if (kind === 'mn' && a.k) { const at = K.v3(a.p); layGone(a.n, a.who); dropMine(a.id); if (at) theirMines.set(a.id, C.laidPic(a.k, +a.s, at)); }
          else if (kind === 'lx') layGone(a, b);
          else if (kind === 'mn') { const m = mineMesh(); m.position.set(...a.p); m.position.y += 0.05; G.scene.add(m); theirMines.set(a.id, m); }
          else if (kind === 'mx') dropMine(a);
          else if (kind === 'd') { K._net = true; try { const q = ad.call(C, V(...a.p), a.dur, 0, a.r > 0 && a.r < 100 ? a.r : 0); if (q) { q.who = a.who; q.nk = a.who + ':' + a.n; } } finally { K._net = false; } }
          else if (kind === 'dk') decoyWorn(a, +b);
          else if (kind === 'z') {
            const cz = { pos: V(...a.p), r: a.r, dur: a.dur, t: 0, kind: a.k, who: a.who, fol: a.fol, hps: a.hps, bw: a.bw | 0, can: a.can | 0, sid: a.sid | 0, drift: Array.isArray(a.dr) && Math.abs(a.dr[0]) <= 1 && Math.abs(a.dr[1]) <= 1 ? [+a.dr[0], +a.dr[1]] : null }; vz.push(cz);   // (bw: a 石壁's field, gone with the wall: putWall; can: a smoke can lies there, vfx.js VX.smokeCloud)
            // what blinds has to work on the real foes (what draws them in or holds them: C.zoneHold, tickViz)
            if (K.role === 'host' && K.live && !K.boutOn() && a.k === 'smoke') { K._net = true; try { const hz = zn.call(C, V(...a.p), a.r, a.dur + (cz.sid ? 30 : 0), a.k, 0, {}); if (hz) { hz.noLook = 1; if (cz.sid) cz.hz = hz; } } finally { K._net = false; } }
          }
          else if (kind === 'ze') { const i = vz.findIndex((z) => z.who === a.who && z.sid === a.sid); if (i >= 0) smokeGone(i); }
          else if (kind === 'a') vAuras.push({ id: a.id, k: a.k, t: a.t, r: a.r, col: a.col, fol: a.fol, who: a.who, heal: a.heal, c: a.c ? V(...a.c) : null, pt: a.pt ? V(...a.pt) : null, age: 0 });
          else if (kind === 'ae') { const i = vAuras.findIndex((x) => x.id === a); if (i >= 0) { const v = vAuras[i]; vAuras.splice(i, 1); G.vfx.auraEnd(v); G.vfx.motesEnd(K.players.get(v.who)); } }
          else if (kind === 'b') { const v = vAuras.find((x) => x.id === a.id); if (v) { if (!v.pt) v.pt = V(...a.pt); else v.pt.lerp(V(...a.pt), 0.5); } }
        } catch (e) { console.error(e); }
      }
      if (K.role === 'host') K.relay(m, from);
    };
    // 雷鳴の拳 (thunderfist.js): the host keeps the count of the brands - a guest's blow goes up to be counted there, and the host's count
    // comes down to be shown. The bolt is shown on every screen; its damage is worked out by whoever struck the fifth blow (that one's build)
    const TF = G.Thunderfist;
    if (TF) {
      const foe = (id) => G.enemies.list.find((e) => e._nid === id && e.alive) || null;
      const v3 = (v) => [r2(v.x), r2(v.y), r2(v.z)];
      TF.hooks.up = (e, n, base) => { if (!K.live || K.role !== 'guest' || !e._nid) return false; K.send({ t: 'tfu', a: [e._nid, n, r2(base)] }); return true; };
      K.handlers.tfu = function (m, from) { if (K.role !== 'host' || !Array.isArray(m.a)) return; const e = foe(m.a[0]); if (e) TF.add(e, Math.max(1, Math.min(2, m.a[1] | 0)), Math.max(0, +m.a[2] || 0), from); };
      TF.hooks.show = (at, c, e) => { if (K.live && K.role === 'host') K.send({ t: 'tfx', p: v3(at), c: v3(c), n: e._nid || 0 }); };
      K.handlers.tfx = function (m) { if (K.role !== 'guest' || !Array.isArray(m.p) || !Array.isArray(m.c)) return; const e = m.n ? foe(m.n) : null; if (e) { e._tfN = 0; e._tfT = 0; e._tfMine = 0; } TF.show(V(...m.p), V(...m.c)); };
      TF.hooks.strikeFor = (by, e, at, base) => { if (K.live && K.role === 'host') K.send({ t: 'tfs', n: e._nid || 0, p: v3(at), b: r2(base) }, by); };
      K.handlers.tfs = function (m) { if (K.role !== 'guest' || !Array.isArray(m.p)) return; TF.strike(m.n ? foe(m.n) : null, V(...m.p), +m.b || 0); };
      TF.hooks.marks = (list) => { if (K.live && K.role === 'host') K.send({ t: 'tfm', a: list }); };
      K.handlers.tfm = function (m) { if (K.role === 'guest' && Array.isArray(m.a)) TF.applyMarks(m.a, foe); };
    }
    // time slowed or stopped by a guest must slow the real foes: the host is told of each as it is laid on (one over another as well), and
    // tells the other guests of it and of its own - the foes' shots fly, and land, on each page by its own clock.
    // One laid on again every frame (the hourglass, while you hang) is told ahead, 0.3 s at a time, as what was told runs out
    {
      const st0 = GM.slowTime, told = new Map();
      GM.slowTime = function (s, dur) {
        st0.call(GM, s, dur); if (!(dur > 0) || !K.live || K.boutOn()) return;
        const now = performance.now(), d = Math.max(0.3, dur); if (now + dur * 1000 <= (told.get(s) || 0)) return;
        told.set(s, now + d * 1000); K.send({ t: K.role === 'guest' ? 'cr' : 'crs', d: r2(d), s });
      };
      const by = (m) => { const on = GM.chronoT > 0; st0.call(GM, m.s, m.d); if (!on) G.ui.toastSmall('⌛ 仲間が時間を操った'); };
      K.handlers.cr = function (m, from) {
        if (K.role !== 'host' || K.boutOn()) return;
        by(m); for (const id of K.players.keys()) if (id && id !== from) K.send({ t: 'crs', d: m.d, s: m.s }, id);
      };
      K.handlers.crs = function (m) { if (K.role === 'guest' && K.live && !K.boutOn()) by(m); };
    }
    K.vizCount = () => vz.length + vAuras.length;
    K.clearViz = function () { for (const id of [...theirAllies.keys()]) dropAlly(id); for (const id of [...theirMines.keys()]) dropMine(id); myLay.clear(); myAllies.length = 0; for (const z of vz) G.vfx.zoneEnd(z); vz.length = 0; for (const a of vAuras) G.vfx.auraEnd(a); vAuras.length = 0; };
  };
})();
