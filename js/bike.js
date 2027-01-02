'use strict';
// 二輪兵 (rider): the burning motorcycle called with the class's own skill (騎乗), all that is done on it, and the ultimate (大跳躍).
//
// The numbers are in the tables below (CORE, MV, COST, N). What is drawn is elsewhere: the machine and its rider (bikemodel.js), the fire,
// the marks and the sound (bikefx.js). They read BK.st(), the same object as P.bike; this file calls BikeFx for what happens once (a hit, a
// wave, a blast, the landing's mark) and runs without it.
//
//   BK.is()      the class is the rider's
//   BK.on()      on the machine (from the key to the getting off)
//   BK.st()      how it stands now: { k, t, T, side, spd, steer, lean, pitch, yaw, up, at, full, core, aim, n, low } or null. k: mount ride swing aim
//                charge slide sweep jump drop land wheelie hook rise hover fall off. up: out of the face it runs on (a wall's with 壁走り), at: the
//                point under it there. n: one more for every blow begun. 'off' stays OFF_T s after one has got off (BK.on() is false by then)
//   BK.core(), BK.max(), BK.gain(n)
//   BK.drive(p, dt, wx, wz, wl)   the body's whole step while riding, in place of the walk (player.js update). true: done
//   BK.eye, BK.fov, BK.roll       the camera (player.js postMove)
//   BK.taken(), BK.absorb(dmg, info)   a blow on the rider (combat.js)
(function () {
  const U = G.U, V = U.V, C = G.combat, E = G.enemies, A = G.abilities, I = G.input, W = G.weapons, CL = G.Classes;
  const P = () => G.player, now = () => G.game.time, clamp = U.clamp;
  const BK = (G.Bike = {}), SK = (BK.SK = 'sk_ride'), UL = (BK.UL = 'ult_meteorride');
  const FX = () => G.BikeFx || {}, fx = (f, ...a) => { const o = G.BikeFx; if (o && o[f]) { try { o[f](...a); } catch (e) { console.error(e); } return true; } return false; };
  const boon = (id) => { const p = P(); return (p && p.buffs && p.buffs.get(id)) || 0; }, has = (id) => CL.has(id);

  // ================================================================ the numbers
  // the core: as it begins, what it takes to get on, what a second costs, what comes in. gun: a whole ordinary foe of the floor shot down
  const CORE = (BK.CORE = { max: 100, tank: 30, start: 50, need: 20, run: 6, full: 6, gun: 12, gunSec: 8, kill: 12, killRide: 6, killRide2: 10, elite: 40, boss: 360, rival: 120, warn: 1 });
  // m/s, m/s2: acc forward, side how hard it turns (the circle: v2 / side), brake against the way it goes, coast with the keys let go
  const MV = (BK.MV = { cruise: 14, full: 20, aim: 11, low: 9, wheelie: 9, top: 30, acc: 34, side: 62, brake: 58, coast: 16, air: 0.5, turn: 10, turnHit: 20 });
  BK.COSTS = '毎秒6';
  const COST = (BK.COST = { charge: 12, sweep: 8, drop: 10 });
  // at a skill level of 1, every factor told in
  const N = (BK.N = { swing: 130, charge: 260, ram: 90, sweep: 180, drop: 300 });
  const SWING = (BK.SWING = { T: 0.45, a: 0.13, b: 0.29, reach: 3.5, arc: 1.5 });
  const CHARGE = (BK.CHARGE = { len: 18, spd: 46, w: 1.15 }), SLIDE = (BK.SLIDE = { T: 0.9, min: 13 }), SWEEP = (BK.SWEEP = { T: 0.5, a: 0.06, b: 0.42, r: 4 });
  const JUMP = (BK.JUMP = { max: 4, min: 1.5 }), DROP = (BK.DROP = { r: 4, v: 42, from: 0.8, h: 8, lo: 0.6 }), WAVE = (BK.WAVE = { len: 12, spd: 26, w: 1.1, k: 0.5 });
  const WALL = (BK.WALL = { in: 9, fall: 5, g: 5, stick: 3, hop: 8 }), HOOK = (BK.HOOK = { spd: 34, cd: 6, max: 2.2 });
  const ULT = (BK.ULT = { h: 14, rise: 0.42, hover: 4, range: 30, r: 8, v: 75, free: 8 });
  const ON_T = 0.35, OFF_T = 0.35, TAKEN = 0.75, RAM_T = 0.6, BLAST = { r: 4, cd: 3 };
  // what a blow is worth before 与ダメージ, スキル威力 and the crit (C.damageEnemy)
  const skOf = (id) => { const p = P(); return (p.skills || []).find((s) => s && s.id === id) || null; };
  let bare = null;
  const mine = () => skOf(SK) || bare || (bare = A.makeSlot(SK));
  BK.power = (sk) => A.power(sk || mine()) / (A.SKILL_POW_MUL || 1);
  BK.dmg = (kind, sk) => N[kind] * BK.power(sk) * (kind === 'swing' && boon('rd_swing') ? 1.25 : 1) * (kind === 'ram' && boon('rd_ram') ? 1.5 : 1);

  // ================================================================ the core
  const S = () => CL.state();
  const J = { b0: 0, bT: 0, norm: 0, blastT: -9, off: null, once: null, air: null };
  let R = null; // the ride: null on foot
  BK.is = () => { const p = P(); return !!p && p.cls === 'rider'; };
  BK.on = () => !!R;
  // (the status screen: what one has now in the table of its start effect, classes.js pasHTML)
  BK.now = () => ({ '炉心の最大': String(BK.max()), '乗車中の撃破': '+' + (boon('rd_kill') ? CORE.killRide2 : CORE.killRide), '全開走行の消費': '毎秒' + (CORE.run + (boon('rd_eco') ? 0 : CORE.full)) });
  BK.max = () => CORE.max + (boon('rd_tank') ? CORE.tank : 0);
  BK.core = () => { const s = S(); if (s.core === undefined) s.core = CORE.start; return Math.min(s.core, BK.max()); };
  BK.free = () => !!((G.Lobby && G.Lobby.active && G.Lobby.range().nocd) || (G.game.dev && G.game.dev.noCd)) || (R && R.freeT > 0);
  let upSeq = 0, upN = 0, upFrom = 0, upAge = 9;
  const put = (v) => { S().core = clamp(v, 0, BK.max()); };
  BK.gain = function (n, seen) {
    if (!BK.is() || !(n > 0)) return; const c = BK.core(), v = Math.min(BK.max(), c + n); if (v <= c) return; put(v);
    if (seen) { if (upAge < 0.35) upN += n; else { upN = n; upFrom = c; } upAge = 0; upSeq++; }
  };
  const pay = (n) => { if (BK.free()) return true; if (BK.core() < n) return false; put(BK.core() - n); return true; };
  // a shot: by how much of an ordinary foe of this floor it took off; a guardian by its own health
  BK.onGun = function (e, dealt) {
    if (!BK.is() || !(dealt > 0) || !e || e.ally || e.rival) return; // (another player: BK.onRival)
    const mx = Math.max(1, e.maxHp || 1);
    if (!e.boss && !e.elite) J.norm = J.norm ? J.norm * 0.8 + mx * 0.2 : mx;
    const n = e.boss ? CORE.boss * dealt / mx : CORE.gun * dealt / (e.elite && J.norm ? J.norm : mx);
    if (e.boss) return BK.gain(n);
    const t = now(); if (t - J.bT > 1 || t < J.bT) { J.bT = t; J.b0 = 0; }
    const k = Math.min(n, CORE.gunSec - J.b0); if (k > 0) { J.b0 += k; BK.gain(k); }
  };
  // a bout: what a gun of yours took off the other, as their own page counted it (versus.js 'vst'), of their health
  BK.onRival = (by, max) => { let d = 0; for (const k in by || {}) if (k.slice(0, 2) === 'w:' && G.WEAPON_BY_ID[k.slice(2)] && by[k] > 0) d += +by[k]; if (d > 0 && max > 0) BK.gain(CORE.rival * d / max); };
  BK.onKill = function (e) {
    BK.gain(e && (e.elite || e.hunt) ? CORE.elite : e && e.boss ? 0 : !R ? CORE.kill : boon('rd_kill') ? CORE.killRide2 : CORE.killRide, true);
    // (a foe the host has the last word on falls a moment after the blow: a second is given for it)
    if (R && e && now() - (R.chT.get(whole(e)) || -9) <= 1 && has('rider_2a')) R.chain = 2.5;
  };
  { const d0 = C.damageEnemy; C.damageEnemy = function (e, amount, info) {
    if (J.once && info && info.bike && e && e.multiPart && !J.once.has(e)) return 0;
    if (!e || !BK.is() || !info || !(info.src === undefined || info.src === 'bullet' || (info.src === 'explosion' && info.weapon)) || info.proc || info.enemy) return d0.apply(C, arguments);
    const h = e.hp, r = d0.apply(C, arguments); BK.onGun(e, Math.max(0, h - Math.max(0, e.hp))); return r;
  }; }

  // ================================================================ on and off
  const pub = { k: 'ride', t: 0, T: 0, side: 1, spd: 0, steer: 0, lean: 0, pitch: 0, yaw: 0, up: [0, 1, 0], at: [0, 0, 0], full: false, core: 1, aim: false, n: 0, low: false };
  BK.st = () => (R || J.off ? pub : null);
  // in deep water, as deep as one swims on foot (player.js swim)
  const deep = (p) => { const D = G.world && G.world.deepWater, q = p.pos; return !!D && D.some((d) => q.x > d.x0 && q.x < d.x1 && q.z > d.z0 && q.z < d.z1 && q.y <= d.y - 0.3); };
  const set = (k, T) => { if (!R) return; R.k = k; R.t = 0; R.T = T || 0; };
  BK.why = function () {
    const p = P(), w = G.world;
    if (!BK.is()) return 'cls'; if (G.game.state !== 'playing' || p.dead || p.rewinding || p.liftLock || p.duelLock || p.liftVy != null || p.elFrozen > 0 || p.dragT > 0) return 'busy';
    if (deep(p) || (G.Strata.ladders.length && G.Strata.atLadder(p) && !p.grounded)) return 'place';
    if (G.EngRobot && G.EngRobot.riding()) return 'busy';
    return w ? null : 'busy';
  };
  function begin() {
    const p = P();
    R = { k: 'mount', t: 0, T: ON_T, side: -1, n: pub.n || 0, v: V(p.vel.x, 0, p.vel.z), yaw: p.yaw, w: 0, lean: 0, steer: 0, full: false, tog: false, spT: 0, aim: false, hit: null, ram: new Map(), chT: new WeakMap(), stop: 0, wall: null, chain: 0, dbl: 0, freeT: 0, cam: 1, last: p.pos.clone(), air: 0, low: false, warnT: 0, inN: 0, gr: p.grounded, area: G.game.area, held: true, w3: V() };
    J.off = null; pub.up = [0, 1, 0];
    p.cutUse(); p.cutReload(); if (p.sliding) p.endSlide(); p.sprinting = false; p.sprintToggle = false; p.crouchToggle = false; p.mantle = null;
    if (p.grapple.state !== 'none') { p.detachGrapple(false); p.grapple.state = 'none'; }
    if (p.pileState) p.pileState = null;
    if (G.SkillCast && G.SkillCast.now() && G.SkillCast.putAway) G.SkillCast.putAway();
    p.bike = pub; show();
  }
  BK.mount = function () {
    const p = P(); if (R) return false;
    if (BK.why()) return false;
    if (BK.core() < CORE.need && !BK.free()) { G.ui.toastSmall(`炉心が足りない（${CORE.need}）`); return false; }
    if (p.crouching && !p.headRoom()) { G.ui.toastSmall('狭くて乗れない'); return false; }
    begin(); return true;
  };
  // why: 'key' the skill's own, 'gun' a weapon taken, 'skill' another skill, 'empty' the core gone, 'lost' taken off it (held, dragged, in the water)
  // out of what the body is in, if that is a little way: never through a ceiling on to the floor over it
  const FQ = V();
  function freed(p, h) { FQ.copy(p.pos); G.world.depenetrate(p.pos, p.hw, h); if (p.pos.distanceTo(FQ) > 0.9) p.pos.copy(FQ); }
  BK.off = function (why) {
    if (!R) return; const p = P(), r = R, quiet = why === 'lost' || why === 'reset';
    if (r.hook) unhook(); if (p.bike) fx('markOff'); aimLine(false);
    R = null; J.hold = why === 'empty' || why === 'key' || why === 'lost';
    p.sprinting = false; p.sliding = false; p.vel.x = r.v.x; p.vel.z = r.v.z; const sp = Math.hypot(r.v.x, r.v.z), top = 11; if (sp > top) { p.vel.x *= top / sp; p.vel.z *= top / sp; }
    p.crouching = !p.headRoom(); p.height = p.crouching ? p.crouchH : p.standH; p.coyote = p.grounded ? 0.12 : 0; p.jumps = Math.max(p.jumps, 1); if (p.grounded) p.jumps = 0;
    freed(p, p.height);
    pub.k = 'off'; pub.t = 0; pub.T = OFF_T; pub.full = pub.aim = false; pub.up = [0, 1, 0];
    if (why === 'reset') { p.bike = null; J.off = null; return; }
    J.off = { t: 0 }; J.air = p.grounded ? null : p.pos.clone();
    if (boon('rd_blast') && !quiet && !p.dead && now() - J.blastT > BLAST.cd) { J.blastT = now(); const at = p.pos.clone(); at.y += 0.6; blast(at, BLAST.r, BK.dmg('charge'), 'off', mine(), 7); }
  };
  BK.reset = function () { if (R) BK.off('reset'); else { const p = P(); if (p) p.bike = null; J.off = null; } J.blastT = -9; J.norm = 0; fx('markOff'); aimLine(false); };
  { const c0 = A.clearUltAuras; A.clearUltAuras = function () { if (R || J.off) BK.reset(); return c0.apply(A, arguments); }; }

  // ================================================================ what it strikes
  const _a = V(), _b = V(), _c = V();
  const fdir = (y) => V(-Math.sin(y), 0, -Math.cos(y));
  const hold = (s) => { if (R) R.stop = Math.min(0.07, Math.max(R.stop, s)); };
  function strike(e, kind, dmg, dir, knock, at, sk) {
    const c = e.centerPos(), pos = at || c; if (R && R.k === 'charge' && kind === 'charge') R.chT.set(whole(e), now());
    C.damageEnemy(e, dmg, { src: 'skill', sk: SK, el: 'fire', pos: c, dir, knock, bike: kind });
    if (!fx('hit', pos, kind === 'charge' || kind === 'drop' ? 1.5 : kind === 'ram' ? 0.7 : 1, kind)) { G.fx.sparks(pos, dir, 8, 0xffa040, 7); G.sfx.impact(pos, 'metal'); }
  }
  // things that break, doors, devices about a point
  function things(q, r, done) {
    for (const ds of G.world.destructibles) if (ds.alive && !done.has(ds) && ds.pos.distanceTo(q) < r + 0.5) { done.add(ds); C.damageDestructible(ds, 999, ds.pos); }
  }
  function doors(f, r, dmg, cos) {
    const o = _c.copy(P().pos); o.y += 1;
    try { if (G.Strata.doorsNear) for (const dr of G.Strata.doorsNear(o, r, f, cos)) G.Strata.hitDoor(dr, dmg, 'melee'); } catch (e) { console.error(e); }
    try { if (G.Gim && G.Gim.swing) G.Gim.swing(o, r, f, cos, 'melee'); } catch (e) { console.error(e); }
  }
  // (a guardian is one foe, however many parts of it a blow goes through: struck once)
  const whole = (e) => (e.multiPart && G.bosses && G.bosses.ownerOf && G.bosses.ownerOf(e)) || e;
  const soft = (e) => { if (!e.dmgMul) return 1; try { const k = +e.dmgMul({ src: 'skill', sk: SK, el: 'fire', part: 'body', pos: e.centerPos() }, {}); return Number.isFinite(k) ? k : 1; } catch (x) { return 1; } };
  // of the parts reached at one time the one where it does the most, the nearer of two alike
  function pick(L, o) {
    if (L.length < 2 || !L.some((e) => e.multiPart)) return L;
    const got = new Map(); for (const e of L) { const k = whole(e), m = k === e ? 1 : soft(e), d = e.centerPos().distanceToSquared(o), g = got.get(k); if (!g || m > g.m + 1e-3 || (m > g.m - 1e-3 && d < g.d)) got.set(k, { e, m, d }); }
    return [...got.values()].map((g) => g.e);
  }
  const foe = (e) => e.alive && !e.ally && !e.dying;
  const sees = (from, e) => { const c = e.centerPos(); return G.world.los(from, c) || G.world.los(from, _b.set(c.x, Math.min(c.y, from.y), c.z)); };
  function blast(at, r, dmg, kind, sk, knock, ult) {
    const own = fx('boom', at, r, kind), was = J.once; J.once = new Set(pick(E.inRadius(at, r + 0.6).filter(foe), at)); // (of a guardian's parts the one: C.damageEnemy above)
    try { C.explode(at, r, dmg, { src: 'skill', sk: sk.id, el: 'fire', flat: true, knock, noFx: own, ult: !!ult, shake: ult ? 1 : 0.5, bike: kind }); } finally { J.once = was; }
  }
  // the machine swung: the arc it goes through in this frame, out to its reach, as high as it is swung
  function arc(r, a0, a1, yaw, reach, kind, dmg, knock) {
    const p = P(), o = _a.set(p.pos.x, p.pos.y + 1, p.pos.z), n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 0.22)), q = V(), rad = 0.8, got = new Set();
    for (let i = 0; i <= n; i++) {
      const a = yaw + a0 + (a1 - a0) * i / n, d = fdir(a);
      for (let s = 0.9; s <= reach - rad + 0.01; s += (reach - rad - 0.9) / 2) for (const y of [-0.15, 0.75]) {
        q.set(o.x + d.x * s, o.y + y, o.z + d.z * s);
        for (const e of E.inRadius(q, rad)) if (!got.has(e) && foe(e) && !r.hit.has(whole(e)) && sees(o, e)) got.add(e);
        if (G.world.los(o, q)) things(q, rad, r.hit);
      }
    }
    for (const e of pick([...got], o)) {
      if (!foe(e)) continue; r.hit.add(whole(e));
      const c = e.centerPos(), dr = V(c.x - p.pos.x, 0, c.z - p.pos.z).normalize(), at = c.clone().addScaledVector(dr, -Math.min(e.radius || 0.5, 1) * 0.8);
      strike(e, kind, dmg, dr, knock, at); hold(0.045); p.addShake(0.12);
    }
  }
  // along the way it went in this frame
  function ramSweep(from, to, wid, kind, dmg, knock, dir, again) {
    const r = R, p = P(), L = from.distanceTo(to), n = Math.max(1, Math.ceil(L / 0.5)), q = V(), t = now(); let got = 0; if (!r) return 0; if (!r.hit) r.hit = new Set();
    for (let i = 0; i <= n; i++) for (const y of [0.6, 1.5]) {
      q.copy(from).lerp(to, i / n); q.y += y; q.addScaledVector(dir, 0.7);
      for (const e of pick(E.inRadius(q, wid).filter((e) => foe(e) && sees(_a.set(p.pos.x, p.pos.y + 1, p.pos.z), e)), q)) {
        if (!foe(e)) continue; const wh = whole(e); if (again ? t - (r.ram.get(wh) || -9) < again : r.hit.has(wh)) continue;
        if (again) r.ram.set(wh, t); else r.hit.add(wh);
        const k = kind === 'charge' && !r.first ? (r.first = true, boon('rd_first') ? 1.6 : 1) : 1;
        strike(e, kind, dmg * k, dir, knock); got++; p.addShake(kind === 'charge' ? 0.16 : 0.07); hold(kind === 'charge' ? 0.035 : 0.02);
      }
      things(q, wid, r.hit);
    }
    return got;
  }
  // 炎波: a wave along the floor from each swing
  const waves = [];
  function waveOut(yaw) {
    const p = P(), d = fdir(yaw), at = p.pos.clone().addScaledVector(d, 1.2); at.y += 0.5;
    waves.push({ p: at, d, s: 1.2, hit: new Set(), dmg: BK.dmg('swing') * WAVE.k, area: G.game.area }); fx('wave', at.clone(), d.clone());
  }
  function waveTick(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i]; if (w.area !== G.game.area) { waves.splice(i, 1); continue; }
      let left = Math.min(WAVE.spd * dt, WAVE.len - w.s), dead = false;
      while (left > 0.001) {
        const s = Math.min(0.5, left); left -= s; w.s += s; const nx = _a.copy(w.p).addScaledVector(w.d, s), f = G.world.floorBelow(nx.x, w.p.y + 0.6, nx.z);
        if (f > -50 && Math.abs(f + 0.5 - w.p.y) < 1.1) nx.y = f + 0.5;
        if (!G.world.los(_b.copy(w.p).setY(w.p.y + 0.35), _c.copy(nx).setY(nx.y + 0.35))) { dead = true; break; } w.p.copy(nx);
        for (const y of [0.2, 1]) { const q = V(w.p.x, w.p.y + y, w.p.z); for (const e of pick(E.inRadius(q, WAVE.w), q)) if (foe(e) && !w.hit.has(whole(e)) && G.world.los(q, e.centerPos())) { w.hit.add(whole(e)); strike(e, 'wave', w.dmg, w.d.clone(), 2); } things(q, WAVE.w, w.hit); }
      }
      if (dead || w.s >= WAVE.len - 0.01) waves.splice(i, 1);
    }
  }

  // ================================================================ the ride
  const air = () => { const p = P(); return !p.grounded && p.coyote <= 0; };
  const gravity = (p) => 22 * (p.stats.lowGrav > 0 ? 0.55 : 1) * G.gravK();
  const drag = (p) => p.runDrag() * (p.inWater ? 0.9 : 1) * (p.fieldSpeed || 1);
  const pace = (p) => 1 + p.stats.moveSpeed + p.clsMove();
  const face = (yaw, to, rate, dt) => { const d = U.wrapAngle(to - yaw), m = rate * dt; return yaw + clamp(d, -m, m); };
  const yawOf = (x, z) => Math.atan2(-x, -z);
  const deny = (say) => { G.sfx.ui('deny'); if (say) G.ui.toastSmall(say); };
  const noCore = () => deny('炉心が足りない');

  // the speed (r.v, flat) drawn to where the keys push: it turns as hard as the tyres hold, keeping its speed through the turn
  function steerTo(r, dt, wx, wz, wl, target, grip, pow) {
    const v = r.v; let sp = Math.hypot(v.x, v.z);
    if (!(wl > 0)) { const n = Math.max(0, sp - MV.coast * grip * dt * (pow < 1 ? 0.15 : 1)); if (sp > 0) { v.x *= n / sp; v.z *= n / sp; } return; }
    if (sp < 4) { const dx = wx * target - v.x, dz = wz * target - v.z, l = Math.hypot(dx, dz), s = Math.min(l, MV.side * pow * dt); if (l > 0) { v.x += dx / l * s; v.z += dz / l * s; } return; }
    const a = U.wrapAngle(Math.atan2(wx, wz) - Math.atan2(v.x, v.z));
    if (Math.abs(a) < 2.1) {
      const m = MV.side * grip * pow / Math.max(sp, 6) * dt, q = clamp(a, -m, m), c = Math.cos(q), s = Math.sin(q), x = v.x * c + v.z * s, z = v.z * c - v.x * s;
      if (sp < target) sp = Math.min(target, sp + MV.acc * pow * dt); else sp = Math.max(target, sp - MV.coast * (pow < 1 ? 0.2 : 1.3) * dt);
      const l = Math.hypot(x, z) || 1; v.x = x / l * sp; v.z = z / l * sp;
    } else { v.x += wx * MV.brake * grip * pow * dt; v.z += wz * MV.brake * grip * pow * dt; }
  }
  const box = (x, y, z, hw, h) => G.world.boxFree(x - hw, y + 0.02, z - hw, x + hw, y + h, z + hw);
  // the corner of a door frame, a post met by a hand's breadth: the body eased past it, the speed kept. true: it did
  function slip(p, r, px, pz, dt) {
    const w = p.hw, h = p.height, m = p.pos;
    for (const ax of ['x', 'z']) {
      const v = ax === 'x' ? px : pz, now1 = p.vel[ax]; if (Math.abs(v) < 2 || Math.abs(now1) > 0.01) continue;
      const o = ax === 'x' ? 'z' : 'x', s = Math.sign(v) * 0.3;
      for (const k of [0.15, 0.3, 0.45]) for (const g of [1, -1]) {
        const sx = o === 'x' ? g * k : 0, sz = o === 'z' ? g * k : 0;
        if (!box(m.x + sx, m.y + 0.02, m.z + sz, w, h) || !box(m.x + sx + (ax === 'x' ? s : 0), m.y + 0.02, m.z + sz + (ax === 'z' ? s : 0), w, h)) continue;
        m[o] += g * Math.min(k, 7 * dt); p.clampBounds(m); p.vel[ax] = v * 0.94; return true;
      }
    }
    return false;
  }
  // one frame of moving: r.v across the floor, p.vel.y up and down (ay: what it changes by, a second)
  function go(p, r, dt, ay) {
    const c = p._corr || (p._corr = V()); c.set(0, 0, 0); p._knockSnap = null;
    p.vel.x = r.v.x; p.vel.z = r.v.z;
    if (ay) { p.vel.y += ay * dt; c.y = ay * dt / 2; } p._ay = ay || 0; p._gN = -(ay || 0);
    const px = p.vel.x, pz = p.vel.z, sp = Math.hypot(px, pz);
    (p._vIn || (p._vIn = V())).copy(p.vel); const y0 = p.pos.y; p.physics(dt); const hit = p.hitWall;
    r.met = false;
    if (hit && sp > 2 && !slip(p, r, px, pz, dt)) r.met = Math.hypot(p.vel.x, p.vel.z) < sp * 0.35;
    r.v.set(p.vel.x, 0, p.vel.z); return y0;
  }
  // the face of the wall the body came up against, going (x, z); null where it is none worth the name (a step, a thing knee high)
  function wallAt(p, x, z, far) {
    const d = _a.set(x, 0, z); if (d.lengthSq() < 1e-6) return null; d.normalize();
    const o = _b.set(p.pos.x, p.pos.y + 1.1, p.pos.z), h = G.world.raycast(o, d, far); if (!h || Math.abs(h.normal.y) > 0.5 || h.c.enemyOnly) return null;
    return h;
  }

  // ---- 壁走り ----
  const flatN = (n) => { const a = Math.abs(n.x), b = Math.abs(n.y), c = Math.abs(n.z); return b >= a && b >= c ? V(0, Math.sign(n.y), 0) : a >= c ? V(Math.sign(n.x), 0, 0) : V(0, 0, Math.sign(n.z)); };
  function toWall(p, r, n, v) { r.wall = n; r.w3.copy(v); r.low = false; p.crouching = false; p.height = p.standH; p.grounded = false; p.coyote = 0; if (r.k === 'slide' || r.k === 'jump') set('ride'); p.sfxWall = 0; }
  function offWall(p, r, vy) { const w = r.wall; r.wall = null; r.v.set(r.w3.x, 0, r.w3.z); p.vel.set(r.v.x, vy === undefined ? r.w3.y : vy, r.v.z); if (r.k === 'ride') set('jump'); r.cut = false; r.wallT = now(); return w; }
  const touch = (p, n) => {
    const h = p.height / 2, d = _a.copy(n).negate(), o = _b.set(p.pos.x, p.pos.y + h, p.pos.z), R0 = n.y ? h + 0.5 : p.hw + 0.5;
    if (G.world.raycast(o, d, R0)) return true;
    if (!n.y) { o.y = p.pos.y + 0.15; return !!G.world.raycast(o, d, R0); }
    return false;
  };
  function wallRide(p, r, dt, wx, wz, wl, target) {
    const n = r.wall, v = r.w3, f = p.forward(), rt = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), fi = (I.down('forward') ? 1 : 0) - (I.down('back') ? 1 : 0), ri = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);
    const w = V(0, 0, 0); if (n.y) w.set(wx * wl, 0, wz * wl); else if (wl > 0) { w.copy(f).multiplyScalar(fi).addScaledVector(rt, ri); const in1 = -w.dot(n); w.addScaledVector(n, in1); if (in1 > 0) w.y += in1; }
    let sp = v.length();
    if (w.lengthSq() > 0.01) { w.normalize(); const k = Math.min(1, MV.side / Math.max(sp, 6) * dt); const d = v.clone().multiplyScalar(1 / (sp || 1)); if (d.dot(w) > -0.6) { d.lerp(w, k * 1.2).normalize(); sp = sp < target ? Math.min(target, sp + MV.acc * 0.7 * dt) : Math.max(target, sp - MV.coast * dt); v.copy(d).multiplyScalar(sp); } else v.addScaledVector(w, MV.brake * 0.7 * dt); }
    else { sp = Math.max(0, sp - 9 * dt); if (v.lengthSq() > 0) v.setLength(Math.max(sp, 0.001)); }
    if (!n.y) v.y -= WALL.g * dt;
    v.addScaledVector(n, -v.dot(n));
    if (v.length() < WALL.fall) { offWall(p, r, Math.min(0, v.y)); return; }
    const was = v.clone(), c = p._corr || (p._corr = V()); c.set(0, 0, 0); p._ay = 0; p._gN = 0;
    p.grounded = false; p.coyote = 0; p.vel.copy(v).addScaledVector(n, -WALL.stick);
    p.physics(dt);
    if (p.grounded && !n.y) { r.wall = null; const k = was.length(); r.v.set(was.x + n.x * Math.max(0, -was.y), 0, was.z + n.z * Math.max(0, -was.y)); const l = Math.hypot(r.v.x, r.v.z); if (l > 0.1) r.v.multiplyScalar(Math.min(k, MV.full * pace(p)) / l); p.pos.addScaledVector(n, 0.02); if (r.k === 'jump') set('ride'); return; }
    // stopped by what stands across its way: on to that face
    for (const ax of ['x', 'y', 'z']) {
      if (n[ax] || Math.abs(was[ax]) < 3 || Math.abs(p.vel[ax]) > 0.01) continue;
      const m = V(0, 0, 0); m[ax] = -Math.sign(was[ax]); if (m.y > 0) continue;
      const k = was.length(), nv = was.clone(); nv[ax] = 0; nv.addScaledVector(n, Math.abs(was[ax])); nv.setLength(k); r.wall = m; v.copy(nv); return;
    }
    if (!touch(p, n)) {
      // over its top: a hop in over the edge; off its side or the end of a ceiling: through the air
      // (the top of an outer wall, a roof: turned back at the edge, it comes down on the side it went up)
      if (!n.y && perch(p.pos.x - n.x * 0.6, p.pos.y + 0.35, p.pos.z - n.z * 0.6, p.hw - 0.01)) { r.w3.set(was.x * 0.6 + n.x * 3.2, 0, was.z * 0.6 + n.z * 3.2); offWall(p, r, Math.min(was.y, 3.5)); r.wallT = now() + 0.2; }
      else if (!n.y && was.y > 2) { r.w3.set(was.x - n.x * 6, 0, was.z - n.z * 6); offWall(p, r, Math.min(was.y, 7)); } else offWall(p, r, n.y ? 0 : was.y);
    }
  }

  // ---- グラップル走行 ----
  function hookOut(p, r) {
    if (!has('rider_2b')) return deny('⚓ 乗車中は使えない');
    if (p.grappleCd > 0) return deny(`⚓ クールタイム ${p.grappleCd.toFixed(1)}秒`);
    const o = G.camera.position, d = p.forward(), rg = p.stats.grappleRange, h = G.world.raycast(o, d, rg + 8, { bars: true }), eh = E.raycast(o, d, Math.min(rg + 8, h ? h.t : rg + 8), 0.35), gr = p.grapple;
    const e = eh && foe(eh.e) ? eh.e : null, pt = e ? e.centerPos() : h ? h.point : null;
    if (!pt || pt.distanceTo(p.chestPos()) > rg + 0.5) return deny('⚓ 射程外'); if (!e && (h.c.noGrapple || (h.normal.y > 0.5 && perch(pt.x, pt.y, pt.z, 0.1)))) return deny('⚓ 掴めない場所');
    r.hook = { p: pt.clone(), n: e ? null : h.normal.clone(), e }; r.hit = new Set(); r.first = true; r.wall = null; r.low = r.low && !p.headRoom(); set('hook', HOOK.max); r.n++;
    gr.state = 'attached'; gr.point.copy(pt); gr.hook.copy(pt); gr.normal.copy(r.hook.n || d.clone().negate()); gr.anchor = null; gr.enemy = null;
    p.grappleCd = G.grappleCdOf(p.stats) * HOOK.cd / (CL.of('rider').grapple || 18);
    G.sfx.grappleFire(); G.sfx.grappleHit(pt); G.buffs.emit('onGrapple', { point: pt.clone() });
  }
  function unhook() { const p = P(); p.grapple.state = 'none'; if (R) R.hook = null; A.updateRope(p.grapple, p); G.buffs.emit('onGrappleEnd', {}); }
  function hookStep(p, r, dt) {
    const h = r.hook; if (h.e && h.e.alive) h.p.copy(h.e.centerPos());
    const from = p.pos.clone(), c = p.chestPos(), d = h.p.clone().sub(c), L = d.length(), near = h.e ? 1.2 + (h.e.radius || 0.5) : 1.3; d.multiplyScalar(1 / (L || 1));
    p.grapple.point.copy(h.p); p.grapple.hook.copy(h.p); A.updateRope(p.grapple, p);
    const sp = HOOK.spd, cr = p._corr || (p._corr = V()); cr.set(0, 0, 0); p._ay = 0; p._gN = 0; p.vel.copy(d).multiplyScalar(sp); p.grounded = false; p.coyote = d.y < 0.2 ? 0.05 : 0;
    p.physics(Math.min(dt, L / sp)); const fl = V(d.x, 0, d.z); if (fl.lengthSq() < 1e-4) fl.copy(fdir(p.yaw)); fl.normalize(); r.v.copy(fl).multiplyScalar(sp * Math.hypot(d.x, d.z)); r.yaw = face(r.yaw, yawOf(fl.x, fl.z), 20, dt);
    ramSweep(from, p.pos, CHARGE.w, 'charge', BK.dmg('charge'), 9, fl);
    const went = from.distanceTo(p.pos);
    if (L < near + sp * dt || r.t > HOOK.max || (r.t > 0.1 && went < sp * dt * 0.25)) {
      const n = h.n, e = h.e; unhook(); set('jump'); r.cut = true;
      if (e) { if (!r.hit.has(whole(e)) && foe(e)) { r.hit.add(whole(e)); strike(e, 'charge', BK.dmg('charge'), fl, 9); } r.v.multiplyScalar(0.45); p.vel.y = 6; }
      else if (n && n.y < 0.5 && has('rider_1b')) { const m = flatN(n); toWall(p, r, m, m.y ? fl.clone().multiplyScalar(MV.cruise) : V(0, MV.cruise, 0)); }
      else { r.v.multiplyScalar(n && Math.abs(n.y) < 0.5 ? 0.3 : 0.6); p.vel.y = Math.max(5.5, Math.min(9, d.y * 12)); }
    }
  }

  // ---- the ultimate: up, a place chosen from there, down on it ----
  const reachOf = (sk) => { const q = sk && A.scaleP ? A.scaleP(sk) : null; return (q && q.r) || ULT.r; };
  function spotFrom(p) {
    const w = G.world, o = G.camera.position.clone(), f = p.forward(), h = w.raycast(o, f, 90), t = h ? h.point.clone() : o.clone().addScaledVector(f, 60);
    if (h && h.normal.y < 0.5) t.addScaledVector(h.normal, 0.8);
    const dx = t.x - p.pos.x, dz = t.z - p.pos.z, L = Math.hypot(dx, dz), k = L > ULT.range ? ULT.range / L : 1; if (k < 1) { t.x = p.pos.x + dx * k; t.z = p.pos.z + dz * k; }
    const top = h && h.normal.y >= 0.5 && k === 1 ? h.point.y + 0.6 : Math.min(p.pos.y + 1, (h ? Math.max(t.y, h.point.y) : p.pos.y) + 0.6), y = w.floorBelow(t.x, top, t.z);
    if (!(y > -50) || y < (w.killY === undefined ? -60 : w.killY) + 1) return { ok: false, at: t.setY(Math.max(y, p.pos.y - 14)) };
    t.y = y; let ok = box(t.x, y + 0.03, t.z, p.hw, p.standH) && p.inBounds(t.x, y + 0.03, t.z) && !perch(t.x, y + 0.03, t.z, p.hw - 0.01);
    if (ok) { const d = V(t.x - p.pos.x, y + 0.05 - p.pos.y, t.z - p.pos.z), n = d.length(), s = n > 0.05 ? w.sweepBody(p.pos, d, n, p.hw, 1.2, { climb: 0.55 }) : null; ok = !s || Math.hypot(s.pos.x - t.x, s.pos.z - t.z) < 0.9 && Math.abs(s.pos.y - y) < 1.2; }
    return { ok, at: t };
  }
  BK.spot = () => (R && R.ult ? R.ult.spot : null);
  function ultGo(sk) {
    const p = P(); if (BK.why()) return false; if ((p.height < p.standH && !p.headRoom()) || !box(p.pos.x, p.pos.y + 0.6, p.pos.z, p.hw - 0.03, p.standH - 0.62)) { G.ui.toastSmall('狭くて使えない'); return false; } if (!R) begin(); const r = R, w = G.world;
    if (r.hook) unhook(); if (r.wall) { r.wall = null; } r.low = false; p.crouching = false; p.height = p.standH;
    const c = w.raycast(p.chestPos(), V(0, 1, 0), ULT.h + 3), room = c ? Math.max(0.3, c.point.y - p.pos.y - p.standH - 0.25) : ULT.h;
    r.ult = { sk, h: Math.min(ULT.h, room), y0: p.pos.y, from: p.pos.clone(), r: reachOf(sk), dmg: (sk.def.p.dmg || 2000) * A.ultPower(sk), spot: null, good: null }; r.n++; r.v.set(0, 0, 0); set('rise', ULT.rise);
    p.grounded = false; p.invulnT = Math.max(p.invulnT, 0.3); G.sfx.whoosh(0.6, 0.8); p.addShake(0.25); show(); return true;
  }
  BK.airborne = () => !!(R && R.ult && (R.k === 'rise' || R.k === 'hover' || R.k === 'fall'));
  function ultStep(p, r, dt) {
    const u = r.ult, w = G.world; p.invulnT = Math.max(p.invulnT, 0.3); p.vel.set(0, 0, 0); p.grounded = false; p.coyote = 0; r.v.set(0, 0, 0);
    if (r.k === 'rise') {
      const q = clamp(r.t / r.T, 0, 1), y = u.y0 + u.h * (1 - (1 - q) * (1 - q)), was = p.pos.y; if (box(p.pos.x, y + 0.6, p.pos.z, p.hw, p.standH - 0.55)) p.pos.y = Math.max(was, y); else { p.pos.y = was; if (!u.stop) { u.stop = true; u.h = Math.max(0.02, was - u.y0); } } // (the edge of a slab over the head: no higher, and not past it)
      if (q >= 1) set('hover', ULT.hover);
    }
    if (r.k === 'rise' || r.k === 'hover') {
      const s = spotFrom(p); u.spot = s; if (s.ok) u.good = s.at.clone(); fx('mark', s.at, u.r, s.ok); if (!G.BikeFx) ring(s.at, u.r, s.ok);
      r.yaw = face(r.yaw, p.yaw, 9, dt);
      if (r.k === 'hover' && (u.go || r.t >= r.T)) { const to = s.ok ? s.at.clone() : r.t >= r.T ? u.good || u.from.clone() : null; if (to) { u.to = to; u.a = p.pos.clone(); u.L = Math.max(0.5, u.a.distanceTo(to)); u.s = 0; set('fall', u.L / ULT.v); fx('markOff'); ring(null); fx('mark', to, u.r, true); G.sfx.whoosh(0.7, 0.6); } else deny('使えない場所'); }
      u.go = false; return;
    }
    u.s += ULT.v * dt; const q = Math.min(1, u.s / u.L); p.pos.copy(u.a).lerp(u.to, q); r.yaw = face(r.yaw, yawOf(u.to.x - u.a.x, u.to.z - u.a.z), 20, dt);
    if (q >= 1) {
      p.pos.y = u.to.y + 0.002; freed(p, p.standH); p.grounded = true; p.coyote = 0.1; p.jumps = 0; fx('markOff'); ring(null);
      const at = u.to.clone(); at.y += 0.3; r.ult = null; r.freeT = ULT.free; if (BK.core() < CORE.need) put(CORE.need); set('land', 0.5); r.hit = new Set(); hold(0.07);
      blast(at, u.r, u.dmg, 'ult', u.sk, 12, true); things(at, u.r, r.hit); p.invulnT = Math.max(p.invulnT, 0.35);
    }
  }
  let mk = null;
  // (the landing's ring while bikefx.js is not there)
  function ring(at, r, ok) { if (!at) { if (mk) mk.visible = false; return; } if (!mk) { mk = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, depthWrite: false })); } if (mk.parent !== G.scene) G.scene.add(mk); mk.visible = true; mk.position.copy(at).y += 0.06; mk.scale.setScalar(r); mk.material.color.setHex(ok ? 0xff7a30 : 0x7a7a7a); }
  // the way of the charge, on the floor before it as far as it goes
  let ln = null;
  function line() {
    if (!ln) {
      const g = new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const x = cv.getContext && cv.getContext('2d');
      // (two lines of fire that burn away toward the far end, a glow between them, and where it ends a bright edge)
      if (x && x.createLinearGradient) {
        const im = x.createImageData(64, 128), d = im.data;
        for (let v = 0; v < 128; v++) for (let u = 0; u < 64; u++) {
          const w = Math.abs(u - 31.5) / 31.5, k = 1 - v / 127, e = Math.exp(-Math.pow((w - 0.86) / 0.07, 2)), end = Math.exp(-Math.pow((k - 0.975) / 0.014, 2)) * (w < 0.9 ? 1 : 0), g = 0.1 * (1 - w * w), a = Math.min(1, (e * (0.9 - 0.45 * k) + g + end * 0.9) * Math.min(1, k * 7)), o = (v * 64 + u) * 4;
          d[o] = 255; d[o + 1] = 92 + 90 * Math.max(e * e, end) * (1 - 0.4 * k); d[o + 2] = 20 + 50 * e * (1 - k); d[o + 3] = a * 255;
        }
        x.putImageData(im, 0, 0);
      }
      ln = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); ln.renderOrder = 4; ln.frustumCulled = false;
    }
    return ln;
  }
  function aimLine(on) {
    if (!on) { if (ln) ln.visible = false; return; } const p = P(); line();
    if (ln.parent !== G.scene) G.scene.add(ln); const d = fdir(p.yaw), h = G.world.raycast(_b.set(p.pos.x, p.pos.y + 0.9, p.pos.z), d, CHARGE.len + 0.5, { bars: true });
    ln.visible = true; ln.position.set(p.pos.x, p.pos.y + 0.07, p.pos.z); ln.rotation.y = p.yaw; ln.scale.set(1.5, 1, Math.max(0.5, h ? h.t - 0.4 : CHARGE.len));
  }
  BK.warm = () => new THREE.Mesh(line().geometry, ln.material);

  // ================================================================ a frame of it
  const BUSY = { charge: 1, hook: 1, rise: 1, hover: 1, fall: 1, drop: 1 };
  function begSwing(r) { const p = P(); r.side = -r.side; r.n++; r.hit = new Set(); r.a = 0; r.waved = false; set('swing', SWING.T); doors(fdir(p.yaw), 3.2, BK.dmg('swing'), 0.3); }
  function begCharge(p, r) {
    const free = r.chain > 0 || r.dbl > 0; if (!free && !pay(COST.charge)) return noCore();
    r.dbl = !free && boon('rd_double') ? 1.6 : 0; r.chain = 0; r.n++; r.hit = new Set(); r.first = false; r.d = fdir(p.yaw); r.yaw = p.yaw; r.went = 0; r.low = false; set('charge', CHARGE.len / CHARGE.spd); p.vel.y = 0; doors(r.d, 3, BK.dmg('charge'), 0.5);
  }
  function begDrop(p, r) {
    // (nothing to come down on)
    if (!(G.world.groundAt(p.pos, p.hw, 60) > -Infinity)) return deny();
    if (!pay(COST.drop)) return noCore();
    r.n++; r.dropY = p.pos.y; r.hit = new Set(); r.wall = null; set('drop'); r.v.multiplyScalar(0.25); p.vel.y = -DROP.v; G.sfx.whoosh(0.5, 0.9);
  }
  const jumpV = (g, h) => Math.sqrt(2 * g * h);
  BK.drive = function (p, dt, wx, wz, wl) {
    if (!R) return false; const r = R, w = G.world;
    // (in 大跳躍 what throws a body up has no hold on it)
    if (BK.airborne() && p.liftVy != null && !p.liftLock) { p.liftVy = null; r.last.copy(p.pos); }
    // taken off it
    if (!BK.is() || r.area !== G.game.area || p.elFrozen > 0 || p.dragT > 0 || p.liftVy != null || p.duelLock || p.liftLock || (deep(p) && !BK.airborne() && r.k !== 'hook') || p.mantle || p.pileState || p.pos.distanceTo(r.last) > 2.5) { BK.off('lost'); return false; }
    const fwd = I.down('forward');
    if (!BK.airborne() && G.Strata.ladders.length && fwd && G.Strata.atLadder(p) && (r.v.length() < 6 || air())) { BK.off('lost'); return false; }
    if (!BK.airborne() && ['w1', 'w2', 'w3', 'grenade'].some((k) => G.BIND && G.BIND[k] !== undefined && I.hit(k)) || (!BK.airborne() && I.wheel && !(G.SkillCast && G.SkillCast.wheels && G.SkillCast.wheels()))) { BK.off('gun'); return false; }
    const g = gravity(p), dr = drag(p), pc = pace(p), t0 = r.t, real = dt;
    p.coyote = Math.max(p.coyote, -1); p.pileCd = Math.max(0, (p.pileCd || 0) - dt); p.pileLandT = Math.max(0, (p.pileLandT || 0) - dt); if (p.pullT > 0) p.pullT -= dt;
    // the blow felt: the machine, and it alone, held for a few hundredths
    if (r.stop > 0) { const s = Math.min(r.stop, dt); r.stop -= s; dt = Math.max(0.0005, dt - s * 0.85); }
    r.t += dt; r.chain = Math.max(0, r.chain - dt); r.dbl = Math.max(0, r.dbl - dt); r.freeT = Math.max(0, r.freeT - real);
    const fire = !!I.mouse[0] && !r.held, look = !!I.mouse[2]; let fireHit = !!I.mpressed[0]; if (!I.mouse[0]) r.held = false; if (fireHit) r.held = false;
    // (pressed while getting on: it is done once on)
    if (r.k === 'mount') { if (fireHit) r.fb = ON_T + 0.05; fireHit = false; } else if (r.fb > 0) { fireHit = fireHit || !BK.airborne(); r.fb = 0; }
    const crouch = I.hit('crouch'), jump = I.hit('jump');
    if (BK.airborne()) { if (fireHit) r.ult.go = r.k === 'hover' || r.ult.go; ultStep(p, r, dt); return done(p, r, real, wl); }
    // ---- 全開: held, or a tap that stays until it breaks ----
    const sp0 = r.wall ? r.w3.length() : r.v.length(), sh = I.down('sprint');
    // (the settings of the run on foot, player.js: always on and held to ease off; only while held; or a tap)
    const SV = G.save.data.settings, auto = !!SV.autoSprint, shock = p.st.shock > 0;
    if (auto) r.tog = !sh;
    else {
      if (I.hit('sprint')) { r.tog = !r.tog && !window.G_MOBILE && SV.sprintTap !== false; r.spT = 0; } if (sh) r.spT += real; else { if (r.spT > 0.25) r.tog = false; r.spT = 0; }
      if ((!(wl > 0) || shock) && !sh) r.tog = false;
    }
    r.aim = look && !BUSY[r.k] && r.k !== 'mount' && !r.wall || (look && !!r.wall);
    const guard = I.down('reload') && !BUSY[r.k] && !r.wall && !r.low && r.k !== 'mount' && r.k !== 'swing';
    r.full = (r.tog || (sh && !auto)) && wl > 0 && !shock && !r.aim && !guard && !BUSY[r.k] && !r.low && r.k !== 'mount';
    // ---- what the keys begin ----
    if (I.hit('grapple')) { if (!BUSY[r.k] || r.k === 'charge') hookOut(p, r); }
    if (!BUSY[r.k]) {
      if (jump) { r.jb = 0.14; } else r.jb = Math.max(0, (r.jb || 0) - real);
      if (r.jb > 0 && r.wall) { const n = r.wall; r.jb = 0; r.w3.multiplyScalar(0.8).addScaledVector(n, WALL.hop); offWall(p, r, n.y ? -2 : Math.max(r.w3.y, 0) * 0.4 + 8); set('jump'); r.cut = true; r.n++; G.sfx.jump(); }
      else if (r.jb > 0 && (p.grounded || p.coyote > 0) && (!r.low || p.headRoom())) {
        r.jb = 0; r.low = false; set('jump'); r.n++; r.cut = false; r.y0 = p.pos.y; p.vel.y = jumpV(g, JUMP.max); p.grounded = false; p.coyote = 0; p.jumps = 1; G.sfx.jump(); G.buffs.emit('onJump', { air: false });
      }
      if (crouch) {
        if (r.wall || (!p.grounded && !(p.pos.y - G.world.groundAt(p.pos, p.hw, DROP.from) < DROP.from))) begDrop(p, r);
        else if (!r.low && r.k !== 'slide') { const s = r.v.length(); if (s < 2) { const d = wl > 0 ? V(wx, 0, wz) : fdir(r.yaw); r.v.copy(d); } r.v.setLength(Math.max(s * 1.05, SLIDE.min * dr)); r.n++; r.slideV = r.v.length(); r.low = true; r.side = wl > 0 && U.wrapAngle(yawOf(wx, wz) - r.yaw) > 0 ? -1 : 1; set('slide', SLIDE.T); }
      }
      if (r.aim && (fireHit || (fire && r.chain > 0)) && !r.wall) { if (!r.low || p.headRoom()) { r.low = false; begCharge(p, r); } }
      else if (r.aim && fireHit && r.wall) { const n = r.wall, v = r.w3.clone(); offWall(p, r, 0); r.v.set(v.x, 0, v.z).addScaledVector(n, 3); begCharge(p, r); }
      else if (fireHit && r.k === 'slide') { if (pay(COST.sweep)) { r.n++; r.hit = new Set(); set('sweep', SWEEP.T); doors(fdir(p.yaw), SWEEP.r, BK.dmg('sweep'), -1); } else noCore(); }
      else if (fire && !r.aim && r.k !== 'swing' && r.k !== 'sweep' && r.k !== 'mount' && r.k !== 'slide' && !r.low) begSwing(r);
    }
    // ---- the blows ----
    if (r.k === 'swing') {
      const q = (t) => clamp((t - SWING.a) / (SWING.b - SWING.a), 0, 1), a = q(t0), b = q(r.t), half = SWING.arc;
      const to = (u) => -r.side * half + r.side * half * 2 * u;
      if (b > a) arc(r, to(a), to(b), p.yaw, SWING.reach * (boon('rd_wide') ? 1.3 : 1), 'swing', BK.dmg('swing'), 5);
      if (!r.waved && r.t >= 0.19) { r.waved = true; if (has('rider_1a')) waveOut(p.yaw); G.buffs.emit('onSkillSwing', {}); }
      if (r.t >= r.T) { if (fire && !r.aim) { const over = r.t - r.T; begSwing(r); r.t = Math.min(over, 0.05); } else set(air() ? 'jump' : 'ride'); if (air()) r.cut = true; }
    } else if (r.k === 'sweep') {
      const q = (t) => clamp((t - SWEEP.a) / (SWEEP.b - SWEEP.a), 0, 1), a = q(t0), b = q(r.t);
      if (b > a) arc(r, a * Math.PI * 2 * r.side, b * Math.PI * 2 * r.side, r.yaw, SWEEP.r, 'sweep', BK.dmg('sweep'), 7);
      if (r.t >= r.T) set('ride');
    } else if (r.k === 'mount' || r.k === 'land') { if (r.t >= r.T) set('ride'); }
    // (the sights and the guard are only ways of sitting: whatever else is under way goes first)
    if (r.k === 'ride' || r.k === 'aim' || r.k === 'wheelie') { const k = r.aim ? 'aim' : guard ? 'wheelie' : 'ride'; if (k !== r.k) set(k); }
    // ---- the way ----
    p.height = r.low ? p.crouchH : p.standH; // (as it stands from here on: what it begins is not gone into bent down)
    const from = p.pos.clone(); let y0 = p.pos.y;
    const top = Math.min(MV.top, (r.k === 'aim' ? MV.aim : r.k === 'wheelie' ? MV.wheelie : r.low && r.k !== 'slide' && r.k !== 'sweep' ? MV.low : r.full ? MV.full : MV.cruise) * pc * dr);
    if (r.k === 'hook') hookStep(p, r, dt);
    else if (r.k === 'charge') {
      const s = Math.min(CHARGE.spd * dt, CHARGE.len - r.went), v = s / dt; r.v.copy(r.d).multiplyScalar(v); if (!p.grounded) p.vel.y = 0;
      go(p, r, dt, p.grounded ? -g : 0); r.went += s; ramSweep(from, p.pos, CHARGE.w, 'charge', BK.dmg('charge'), 9, r.d);
      const end = r.went >= CHARGE.len - 0.01;
      if (end || r.met) { r.v.copy(r.d).multiplyScalar(r.met && !end ? 2 : MV.full * dr); set(p.grounded ? 'ride' : 'jump'); r.cut = true; if (!end) { p.addShake(0.2); G.sfx.impact(p.chestPos(), 'metal'); } }
    } else if (r.k === 'drop') {
      p.vel.y = -DROP.v; r.v.multiplyScalar(Math.exp(-2 * dt)); go(p, r, dt, 0);
      if (p.grounded) { const h = Math.max(0, r.dropY - p.pos.y), k = DROP.lo + (1 - DROP.lo) * Math.min(1, h / DROP.h), at = p.pos.clone(); at.y += 0.3; set('land', 0.5); blast(at, DROP.r, BK.dmg('drop') * k, 'drop', mine(), 8); doors(fdir(r.yaw), DROP.r, BK.dmg('drop') * k, -1); hold(0.05); }
      else if (r.t > 2.5) { set('jump'); r.cut = true; }
    } else if (r.wall) { wallRide(p, r, dt, wx, wz, wl, top); }
    else {
      const up = air(), slick = p.fieldSlip || 1;
      if (r.k === 'slide' || r.k === 'sweep') { const n = r.v.length(); if (wl > 0) steerTo(r, dt, wx, wz, wl, n, 0.5 * slick, 1); r.v.setLength(Math.max(0.01, n - (r.k === 'slide' ? 4 : 9) * dt)); }
      else steerTo(r, dt, wx, wz, wl, top, slick, up ? MV.air : 1);
      // a jump let go early rises no higher than its least
      if (r.k === 'jump' && !r.cut && p.vel.y > 0 && !I.down('jump')) { const h = JUMP.min - (p.pos.y - r.y0), v = h > 0 ? jumpV(g, h) : 1.5; if (p.vel.y > v) p.vel.y = v; r.cut = h <= 0 || p.vel.y < 0.5; }
      const bx = r.v.x, bz = r.v.z, was = Math.hypot(bx, bz), vy = p.vel.y;
      y0 = go(p, r, dt, -g);
      if (r.k === 'jump' && p.grounded) set('ride');
      // 壁走り: into a face with speed, and the keys still on it
      if (has('rider_1b') && !r.low && was > WALL.in * (up ? 0.6 : 1) && wl > 0 && !(Math.abs(now() - (r.wallT === undefined ? -9 : r.wallT)) < 0.25)) {
        const h = wallAt(p, bx, bz, p.hw + 0.55), n = h ? flatN(h.normal) : null, in1 = n ? -(bx * n.x + bz * n.z) / was : 0;
        if (n && !n.y && -(wx * n.x + wz * n.z) > 0.2 && (r.v.length() < was * 0.9 || up) && in1 > (up ? 0.15 : 0.55)) { const s = was, v = V(bx + n.x * in1 * was, Math.max(vy * 0.5, in1 * s), bz + n.z * in1 * was); v.setLength(Math.max(s, MV.cruise * 0.9)); if (G.world.raycast(_b.set(p.pos.x, p.pos.y + p.standH - 0.1, p.pos.z), n.clone().negate(), p.hw + 0.8)) toWall(p, r, n, v); }
      }
      if (r.k === 'slide' && r.t >= r.T) { if (p.headRoom()) { r.low = false; set('ride'); } else r.t = r.T; }
      else if (r.low && r.k !== 'slide' && r.k !== 'sweep' && p.headRoom()) r.low = false;
      if (r.low && r.k === 'ride') { set('slide', SLIDE.T); r.t = r.T; }
    }
    if (!R) return true;
    // ---- 体当たり ----
    if (r.full && (r.wall ? r.w3 : r.v).length() > MV.cruise * 0.85) { const d = (r.wall ? r.w3 : r.v).clone(); d.normalize(); ramSweep(from, p.pos, 1.05, 'ram', BK.dmg('ram'), 6, d, RAM_T); }
    return done(p, r, real, wl);
  };
  // Over the top of an outer wall, a roof, a beam: what stands over the heads of all that walks (as enemies.js overRoof has it, on every storey).
  // Nothing of the ride goes in over one out of the air - up a wall, off a hook, by a jump: it comes down before it, inside. One that is walked on
  // to is ground like any other
  const PQ = [], AT = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  function perch(x, y, z, m) {
    const w = G.world; if (!w.nf || !w.navIdx) return false;
    // (each corner by the floor of its own cell: the edge of a wall may stand beside the void)
    for (const [u, v] of AT) {
      const a = x + u * m, b = z + v * m, i = w.navIdx(a, b, y); if (i < 0) continue; const fl = w.nf[i]; if (!(fl > -50) || y - fl < 2.2) continue;
      PQ.length = 0; w.query(a - 0.01, fl + 2.2, b - 0.01, a + 0.01, y + 0.2, b + 0.01, PQ);
      for (const c of PQ) if (c.alive !== false && c.y0 > fl + 2.2 && c.y1 <= y + 0.2 && !c.navIgnore && !c.dest) { PQ.length = 0; return true; }
    }
    PQ.length = 0; return rim(x, y, z);
  }
  // The top of what walls the area in, solid down to the ground (the map has the ground's height there, or a ledge nobody walks to): within
  // 5 m of the area's edge, and no floor one gets to on foot near this height, only ones far below
  function rim(x, y, z) {
    const w = G.world, R = w.reachMask; if (!R || (x > 5 && x < w.W - 5 && z > 5 && z < w.D - 5) || (z < 0.5 && y < G.TUNNEL_TOP)) return false;
    let low = false; const xi = Math.floor(x) + w.xo, zi = Math.floor(z) + w.zo;
    for (let b = Math.max(0, zi - 3); b <= Math.min(w.Dn - 1, zi + 3); b++) for (let a = Math.max(0, xi - 3); a <= Math.min(w.Wn - 1, xi + 3); a++) for (let k = 0; k < (w.L || 1); k++) {
      const i = k * w.N + b * w.Wn + a; if (!R[i]) continue; const f = w.nf[i]; if (!(f > -50)) continue; if (Math.abs(y - f) < 2.2) return false; if (f < y) low = true;
    }
    return low && w.floorBelow(x, y + 0.3, z) > y - 1.2;
  }
  function kept(p, r) {
    const q = p.pos, m = p.hw - 0.01, a = r.last; if (r.gr || BK.airborne() || (Math.abs(q.x - a.x) < 1e-6 && Math.abs(q.z - a.z) < 1e-6) || !perch(q.x, q.y, q.z, m) || perch(a.x, q.y, a.z, m)) { r.gr = p.grounded && !r.wall; return; }
    // (along its edge, as far as that goes)
    const v = r.wall ? r.w3 : r.v; if (!perch(q.x, q.y, a.z, m)) { q.z = a.z; v.z = 0; p.vel.z = 0; } else if (!perch(a.x, q.y, q.z, m)) { q.x = a.x; v.x = 0; p.vel.x = 0; } else { q.x = a.x; q.z = a.z; v.x = v.z = 0; p.vel.x = p.vel.z = 0; }
    if (r.wall) offWall(p, r, Math.min(0, r.w3.y)); if (r.hook) { unhook(); set('jump'); r.cut = true; } if (r.k === 'charge') { set('jump'); r.cut = true; }
    // (set on its edge by the step up on to it: it was falling, and goes on falling, a little way off from it)
    if (p.grounded) { q.y = Math.min(q.y, a.y); p.vel.y = Math.min(-1.5, r.fy || 0); } else if (p.vel.y > 0) p.vel.y *= 0.5;
    const e = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([x, z]) => perch(q.x + x * 0.3, q.y + 0.3, q.z + z * 0.3, m)); if (e) { r.v.addScaledVector(V(e[0], 0, e[1]), -3 - Math.max(0, r.v.x * e[0] + r.v.z * e[1])); p.vel.x = r.v.x; p.vel.z = r.v.z; }
    p.grounded = false; p.coyote = 0; r.gr = false;
  }
  function done(p, r, dt, wl) {
    if (R !== r) { p.postMove(dt, 0, false); return true; } // (a blow of this frame ended the ride itself)
    // (set back where there is floor, out of the void)
    if (p.pos.distanceTo(r.last) > 4.5 + r.v.length() * dt) { r.v.set(0, 0, 0); BK.off('lost'); p.postMove(dt, 0, false); return true; }
    kept(p, r); if (!p.grounded) r.fy = p.vel.y;
    // (left in something solid, or past the field's edge, by what it came off)
    if (!BK.airborne() && !r.wall && !box(p.pos.x, p.pos.y + 0.06, p.pos.z, p.hw - 0.03, p.height - 0.12)) { if (++r.inN > 2) { freed(p, p.height); r.inN = 0; } } else r.inN = 0;
    if (!BK.airborne() && !p.inBounds(p.pos.x, p.pos.y, p.pos.z)) p.clampBounds(p.pos);
    // ---- the core ----
    if (!BK.free() && !BK.airborne()) put(BK.core() - (CORE.run + (r.full && !boon('rd_eco') ? CORE.full : 0)) * dt);
    const rate = CORE.run + (r.full && !boon('rd_eco') ? CORE.full : 0), c = BK.core();
    if (!BK.free() && c < rate * CORE.warn) { r.warnT -= dt; if (r.warnT <= 0) { r.warnT = 0.25; G.sfx.mech('click', 0, 0.8); } } else r.warnT = 0;
    if (c <= 0 && !BUSY[r.k] && !BK.free()) { p.crouching = r.low; BK.off('empty'); G.ui.toastSmall('炉心が尽きた'); p.postMove(dt, wl, false); return true; }
    if (!r.low && p.grounded && !r.wall && !BK.airborne() && r.k !== 'hook' && !p.headRoom()) r.low = true; // (come up a step to under something low)
    p.crouching = r.low; p.height = r.low ? p.crouchH : p.standH; p.eyeH = U.damp(p.eyeH, (r.low ? 1.02 : 1.62) * p.size, 14, dt);
    // ---- how it stands ----
    const v = r.wall ? r.w3 : r.v, sp = v.length(), tv = { swing: 1, aim: 1, wheelie: 1 }[r.k];
    if (!BK.airborne() && r.k !== 'hook') {
      const y1 = r.yaw; let to = r.yaw;
      if (r.k === 'charge') to = yawOf(r.d.x, r.d.z); else if (tv) to = p.yaw; else if (r.wall && Math.hypot(v.x, v.z) < 1) to = r.wall.y ? r.yaw : yawOf(-r.wall.x, -r.wall.z); else if (sp > 1.2) to = yawOf(v.x, v.z);
      // (its nose or its tail in a wall: it comes round along it)
      if (!r.wall && r.k !== 'charge' && !r.low) { const o = _c.set(p.pos.x, p.pos.y + 0.62, p.pos.z), d = fdir(to); for (const s of [1, -1]) { const h = G.world.raycast(o, _a.copy(d).multiplyScalar(s), 1.2, { bars: true }); if (h && Math.abs(h.normal.y) < 0.4) { const n = h.normal, tx = -n.z, tz = n.x, q = d.x * tx + d.z * tz >= 0 ? 1 : -1, k = clamp((1.2 - h.t) / 0.6, 0, 1); to += U.wrapAngle(yawOf(tx * q, tz * q) - to) * k; break; } } }
      r.yaw = U.wrapAngle(face(r.yaw, to, tv || r.k === 'charge' ? MV.turnHit : MV.turn, dt));
      const turn = dt > 0 ? U.wrapAngle(r.yaw - y1) / dt : 0; r.w = U.damp(r.w, turn, 10, dt); r.steer = U.damp(r.steer, clamp(-U.wrapAngle(to - r.yaw) * 1.4 - r.w * 0.12, -1, 1), 12, dt);
      r.lean = U.damp(r.lean, p.grounded || r.wall ? clamp(Math.atan(-r.w * sp / 22), -0.72, 0.72) : 0, 9, dt);
    }
    const pt = p.grounded || r.wall ? 0 : clamp(Math.atan2(p.vel.y, Math.max(sp, 6)) * 0.55, -0.5, 0.5); r.pit = U.damp(r.pit || 0, pt, 9, dt);
    p.sprinting = r.full; p.sliding = r.k === 'slide' || r.k === 'sweep'; // (what boons ask of a run or a slide holds on it too)
    show(dt); r.last.copy(p.pos); p.postMove(dt, 0, false); aimLine(r.k === 'aim' && !r.wall); return true;
  }
  function show() {
    if (!R) return; const p = P(), r = R, v = r.wall ? r.w3 : r.v, n = r.wall, h = p.height / 2;
    pub.k = r.k; pub.t = r.t; pub.T = r.T; pub.side = r.side; pub.spd = v.length(); pub.steer = r.steer; pub.lean = r.lean; pub.pitch = r.pit || 0; pub.yaw = r.yaw; pub.full = r.full; pub.core = BK.core() / BK.max(); pub.aim = r.aim; pub.n = r.n; pub.low = r.low; pub.wide = boon('rd_wide');
    if (n) { pub.up[0] = n.x; pub.up[1] = n.y; pub.up[2] = n.z; const d = n.y ? h : p.hw; pub.at[0] = p.pos.x - n.x * d; pub.at[1] = p.pos.y + h - n.y * d; pub.at[2] = p.pos.z - n.z * d; } else { pub.up[0] = pub.up[2] = 0; pub.up[1] = 1; pub.at[0] = p.pos.x; pub.at[1] = p.pos.y; pub.at[2] = p.pos.z; }
    pub.vel = r.wall ? [v.x, v.y, v.z] : [v.x, p.vel.y, v.z]; p.bike = pub;
  }
  // every frame, riding or not (classes.js CL.tick)
  BK.tick = function (dt) {
    const p = P(); if (!p) return; upAge += dt;
    if (R && (p.dead || !BK.is() || p.rewinding)) BK.off(p.dead ? 'reset' : 'lost');
    if (J.off && !R) { J.off.t += dt; pub.t = J.off.t; pub.at[0] = p.pos.x; pub.at[1] = p.pos.y; pub.at[2] = p.pos.z; if (J.off.t >= OFF_T) { J.off = null; p.bike = null; } }
    // (got off in the air beside such a top: not on to it from there either)
    if (J.air) {
      if (R || p.grounded && !perch(p.pos.x, p.pos.y, p.pos.z, p.hw - 0.01) || p.dead || p.grapple.state !== 'none' || p.pos.distanceTo(J.air) > 3) J.air = null;
      else { const q = p.pos, m = p.hw - 0.01; if (perch(q.x, q.y, q.z, m) && !perch(J.air.x, q.y, J.air.z, m)) { q.x = J.air.x; q.z = J.air.z; if (p.grounded) { q.y = Math.min(q.y, J.air.y) - 0.02; p.vel.y = -2; p.grounded = false; } p.vel.x *= -0.2; p.vel.z *= -0.2; } J.air.copy(q); }
    }
    if (waves.length) waveTick(dt);
    if (BK.hud) BK.hud(dt);
  };

  // ================================================================ the view
  // the machine with the one on it, as a box: c its middle, ax its three ways, hs half its size along each
  BK.box = function () {
    const p = P(), r = R, n = r && r.wall, low = !!r && (r.k === 'slide' || r.k === 'sweep' || r.low), h = low ? 1.3 : 1.9, up = n ? n.clone() : V(0, 1, 0), f = n ? r.w3.clone() : fdir(r ? r.yaw : p.yaw);
    f.addScaledVector(up, -f.dot(up)); if (f.lengthSq() < 1e-3) f.copy(fdir(p.yaw)).addScaledVector(up, -fdir(p.yaw).dot(up)); if (f.lengthSq() < 1e-3) f.set(0, 1, 0); f.normalize();
    const H = p.height / 2, at = n ? V(p.pos.x - n.x * p.hw, p.pos.y + H - n.y * (n.y ? H : 0), p.pos.z - n.z * p.hw) : p.pos.clone();
    return { c: at.addScaledVector(up, h / 2), ax: [f, up, V().crossVectors(up, f)], hs: [1.2, h / 2, 0.5] };
  };
  // does what is looked at from o along d lie behind it
  BK.hides = function (o, d, b) {
    b = b || BK.box(); let lo = 0, hi = Infinity; const q = V().copy(o).sub(b.c);
    for (let i = 0; i < 3; i++) { const a = q.dot(b.ax[i]), v = d.dot(b.ax[i]), h = b.hs[i]; if (Math.abs(v) < 1e-6) { if (Math.abs(a) > h) return false; continue; } const t1 = (-h - a) / v, t2 = (h - a) / v; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2)); }
    return hi >= lo;
  };
  // Behind it, and the sights always past it: first out to the side of it (sd: over the shoulder; on a wall or a ceiling away from the face it is on),
  // as far as it reaches that way, then straight back along the look. Where there is no room that way another is taken; where there is none at all
  // the machine is not drawn on your own screen (BK.veil, bikefx.js)
  const SIDES = [[0.85, 1], [0.12, 1], [1, 0.1], [-1, 0.1], [-0.12, -1]];
  BK.eye = function (head, dt) {
    const p = P(), f = p.forward(), r = R, up = BK.airborne(), b = BK.box(), rt = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), uu = V().crossVectors(rt, f), w = G.world, n = r && r.wall, back = up ? 6.8 : 6;
    const reach = (u) => Math.abs(b.ax[0].dot(u)) * b.hs[0] + Math.abs(b.ax[1].dot(u)) * b.hs[1] + Math.abs(b.ax[2].dot(u)) * b.hs[2] + 0.22;
    const flat = (v) => v.addScaledVector(f, -v.dot(f));
    // the ways out, the best first
    const ways = []; if (n) { const v = flat(n.clone()); v.addScaledVector(rt, 0.35 * (v.dot(rt) < -0.2 ? -1 : 1)); ways.push(v.normalize()); }
    else ways.push(flat(head.clone().addScaledVector(rt, 0.85).add(V(0, up ? 1.5 : 0.65, 0)).sub(b.c)));
    for (const [x, y] of SIDES.slice(1)) ways.push(rt.clone().multiplyScalar(x).addScaledVector(uu, y).normalize());
    const room = (u, L) => { const h = w.raycast(b.c, u, L + 0.25); return h ? Math.max(0, h.t - 0.25) : L; };
    let best = null;
    for (let i = 0; i < ways.length; i++) {
      const v = ways[i], l = v.length() || 1, u = v.multiplyScalar(1 / l), L = Math.max(i || n ? 0 : l, reach(u)), got = room(u, L); if (got >= L - 0.01) { best = { i, v: u.clone().multiplyScalar(L) }; break; } if (!best) best = { i: 9, v: u.clone().multiplyScalar(got) };
    }
    if (!r) { const o = b.c.clone().add(best.v), h = w.raycast(o, f.clone().negate(), back + 0.3); return o.addScaledVector(f, -(h ? Math.max(0, h.t - 0.35) : back)); }
    // (a better way is not gone back to at once)
    r.eyT = best.i < (r.eyI === undefined ? -1 : r.eyI) ? (r.eyT || 0) + dt : 0;
    if (r.eyI !== undefined && best.i < r.eyI && r.eyT < 0.35 && r.eyI < ways.length) { const u = ways[r.eyI], L = reach(u); if (room(u, L) >= L - 0.01) best = { i: r.eyI, v: u.clone().multiplyScalar(L) }; }
    r.eyI = best.i;
    // over to it, without a jump; on the way, too, no nearer the line of sight than it reaches. (x across, y up, as the eye sees it: a turn of the head carries it along)
    const mid = b.c.clone().sub(p.pos), wx = best.v.dot(rt) + mid.dot(rt), wy = best.v.dot(uu) + mid.dot(uu), e = r.ey || (r.ey = { x: wx, y: wy, yaw: p.yaw });
    e.x = U.damp(e.x, wx, 11, dt); e.y = U.damp(e.y, wy, 11, dt);
    const v = rt.clone().multiplyScalar(e.x - mid.dot(rt)).addScaledVector(uu, e.y - mid.dot(uu)); let l = v.length(); if (l < 0.05) { v.copy(best.v); l = v.length() || 1; } const u = v.multiplyScalar(1 / l), L = best.i === 9 ? Math.min(l, room(u, l)) : Math.min(Math.max(l, reach(u)), room(u, Math.max(l, reach(u))));
    const o = b.c.clone().addScaledVector(u, L), h = w.raycast(o, f.clone().negate(), back + 0.3), k = h ? Math.max(0, h.t - 0.35) : back;
    r.cam = k < r.cam ? U.damp(r.cam, k, 30, dt) : U.damp(r.cam, k, 5, dt); if (h && r.cam > k + 0.15) r.cam = k + 0.15;
    const at = o.addScaledVector(f, -r.cam);
    // (on the way past it, a moment in front of it is let be)
    r.veT = BK.hides(at, f, b) ? 0.3 : Math.max(0, (r.veT || 0) - dt); return at;
  };
  BK.veil = () => !!R && R.veT > 0;
  BK.fov = () => (R ? clamp((R.v.length() - 12) * 0.55, 0, 5) + (R.k === 'charge' ? 4 : 0) : 0);
  BK.lines = () => (R ? (R.k === 'charge' || R.k === 'hook' || R.k === 'fall' ? 0.7 : R.full ? 0.25 : 0) : 0);
  BK.roll = () => (R ? -R.lean * 0.09 + (R.wall && !R.wall.y ? clamp(-(R.wall.x * Math.cos(P().yaw) - R.wall.z * Math.sin(P().yaw)) * 0.12, -0.12, 0.12) : 0) : 0);

  // ================================================================ a blow on the rider
  BK.taken = () => (R ? TAKEN * (boon('rd_slide') && (R.k === 'slide' || R.k === 'sweep') ? 0.5 : 1) : 1);
  const FRONT = Math.cos(65 * Math.PI / 180);
  BK.absorb = function (dmg, info) {
    if (!R || R.k !== 'wheelie' || R.t < 0.06 || info.fixed || info.src === 'dot' || info.src === 'fall') return dmg;
    const p = P(), from = info.pos || (info.attacker && info.attacker.pos); if (!from) return dmg;
    const dx = from.x - p.pos.x, dz = from.z - p.pos.z, d = Math.hypot(dx, dz); if (d < 0.35) return dmg;
    const f = fdir(p.yaw); if ((dx * f.x + dz * f.z) / d < FRONT) return dmg;
    const mx = Math.max(1, p.stats.maxHp), c = BK.free() ? 999 : BK.core(), cut = Math.min(dmg, c / 100 * mx); if (!BK.free()) put(BK.core() - cut / mx * 100);
    const at = p.chestPos().addScaledVector(f, 1.3); if (!fx('hit', at, 0.6, 'guard')) G.fx.sparks(at, f.clone().negate(), 10, 0xffb060, 6); G.sfx.impact(at, 'metal'); p.addShake(0.1); G.buffs.emit('onGuard', { cut, amount: dmg }); return dmg - cut;
  };

  // ================================================================ the keys of the others
  // the weapons see nothing of the hands on the bars, and nothing of a button held since before getting off
  const NOKEY = {};
  const blind = (fn, all) => {
    const m0 = I.mouse[0], m2 = I.mouse[2], p0 = I.mpressed[0], p2 = I.mpressed[2], k = I.keys, d = I.pressed, wh = I.wheel;
    if (all) { I.keys = NOKEY; I.pressed = {}; I.wheel = 0; } I.mouse[2] = I.mpressed[2] = false; I.mouse[0] = I.mpressed[0] = false;
    try { return fn(); } finally { I.mouse[0] = m0; I.mpressed[0] = p0; I.mouse[2] = m2; I.mpressed[2] = p2; if (all) { I.keys = k; I.pressed = d; I.wheel = wh; } }
  };
  { const u0 = W.update; W.update = function (dt) { if (J.hold && !I.mouse[0] && !I.mouse[2]) J.hold = false; const f = () => u0.call(W, dt); return R ? blind(f, true) : J.hold ? blind(f, false) : f(); }; }
  const ready0 = A.ready; A.ready = (sk) => (sk && sk.id === SK ? BK.is() && (!!R || BK.free() || BK.core() >= CORE.need) : ready0(sk));
  { const cd0 = A.cdOf; A.cdOf = function (sk) { return sk && sk.id === SK ? 0 : cd0.apply(A, arguments); }; }
  function toggle(sk) {
    if (R) { if (BK.airborne()) { deny(); return false; } if (R.t < 0.12 && R.k === 'mount') return false; BK.off('key'); return true; }
    if (!BK.is()) { deny('二輪兵だけが使える'); return false; }
    if (!BK.mount()) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); return false; }
    G.buffs.emit('onSkill', { skill: sk }); G.ui.abilityFlash(sk); A.lastCastOk = true; return true;
  }
  const other = (sk) => sk && sk.id !== SK && sk.id !== UL;
  // fallen: off it at once (nothing of a frame runs after this, alone)
  { const PP = G.Player.prototype, d0 = PP.updateDeadCam; PP.updateDeadCam = function () { if (this === P() && (R || J.off)) BK.reset(); return d0.apply(this, arguments); }; }
  // a team-mate helped up, the scroll of a 秘伝 opened: on foot
  { const PP = G.Player.prototype, b0 = PP.beginHands; PP.beginHands = function (kind) { if (R && this === P() && (kind === 'revive' || kind === 'tome') && !BK.airborne()) BK.off('hands'); return b0.apply(this, arguments); }; }
  { const k0 = A.key; A.key = function (sk) { if (R && other(sk)) { if (BK.airborne()) { deny(); return; } if (A.ready(sk)) BK.off('skill'); } return k0.apply(A, arguments); }; }
  { const c0 = A.cast; A.cast = function (sk) {
    if (sk && sk.id === SK) return toggle(sk);
    if (R && sk) { if (BK.airborne()) { if (sk.id === UL) { if (R.k === 'hover') R.ult.go = true; } else deny(); return; } if (sk.id !== UL && A.ready(sk)) BK.off('skill'); }
    return c0.apply(A, arguments); }; }
  { const n0 = A.castNow; if (n0) A.castNow = function (sk) { return sk && sk.id === SK ? toggle(sk) : n0.apply(A, arguments); }; }
  A.newCast = A.newCast || {};
  A.newCast[UL] = (sk) => { if (!BK.is()) { G.ui.toastSmall('二輪兵だけが使える'); return false; } return ultGo(sk); };
  A.SELF[UL] = () => (R ? (BK.airborne() ? ULT.free + 0.01 : R.freeT) : 0);
  if (G.CastAnim) { const ca = G.CastAnim, c0 = ca.cast; ca.cast = function (id) { if (id === UL || id === SK) { if (ca.stop) ca.stop(true); return; } return c0.apply(ca, arguments); }; }
  W.standIns.push({ id: 'bike', on: () => !!R, name: () => 'バイク', icon: () => G.SKILL_BY_ID[SK].icon, n: () => null, max: () => '', cross: true, slots: '<div class="wslot rb-sl"><b>右クリック</b><span class="nh-none">突進</span></div>' });

  // (the tables of data are read before there are drawings: each of its own given its own here - js/classlook3.js draws them)
  if (G.Icons && G.Icons.ch) {
    const IC = G.Icons, s = G.SKILL_BY_ID[SK], old = s.icon; s.icon = IC.ch('rd:ride', old);
    for (const b of G.SKILL_AUGS || []) if (b.skill === SK) { b.icon = b.icon === old ? s.icon : b.icon; b.desc = b.desc.replace(old, s.icon); }
    for (const b of G.BUFFS) if (/^rd_/.test(b.id)) b.icon = IC.ch('rd:' + b.id.slice(3), b.icon);
  }

  // ================================================================ the gauge: the core under the health, and an arc by the sights on the machine
  // Both are fires painted into one small canvas each, every other frame in turn (the window, the number and the "+N": css #rdcore, #rdgauge).
  // FR is what they show: how full, how hot, what has just come in (it flares up), what a move has just cost (it falls to ash).
  let el = null, eg = null;
  const cls = (e, k, on) => { const c = e._c || (e._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  const txt = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  const FR = { f: 0, lvl: 0, c: -1, mx: 0, t: 0, seq: 0, g0: 0, g1: 0, g: 0, a0: 0, a1: 0, a: 1, full: 0, wild: 0, dim: 1, odd: 0 };
  const sm = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
  const NZ = 256; let NT = null; // (a cloud that repeats at its edges, 0 to 1)
  function cloud() {
    if (NT) return NT; NT = new Float32Array(NZ * NZ); let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (const [n, a] of [[16, 1], [32, 0.55], [64, 0.25]]) {
      const g = Float32Array.from({ length: n * n }, rnd), s = n / NZ;
      for (let y = 0; y < NZ; y++) for (let x = 0; x < NZ; x++) {
        const fx = x * s, fy = y * s, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n, u = sm(fx - x0), v = sm(fy - y0);
        NT[y * NZ + x] += a * ((g[y0 * n + x0] * (1 - u) + g[y0 * n + x1] * u) * (1 - v) + (g[y1 * n + x0] * (1 - u) + g[y1 * n + x1] * u) * v);
      }
    }
    for (let i = 0; i < NT.length; i++) NT[i] = sm((NT[i] / 1.8 - 0.22) / 0.56); return NT;
  }
  // the colours of a fire by its heat (256 steps), for a core from nearly out (0: red embers) to full (HOT: white at the heart)
  const HOT = 12, LUT = [], COLD_C = [[0, 70, 8, 4, 0], [0.18, 110, 14, 6, 0.42], [0.42, 176, 32, 12, 0.9], [0.7, 226, 64, 20, 1], [1, 255, 132, 56, 1]], HOT_C = [[0, 150, 30, 4, 0], [0.18, 224, 62, 10, 0.5], [0.42, 255, 112, 20, 0.95], [0.7, 255, 186, 62, 1], [1, 255, 250, 224, 1]];
  function lut(h) {
    const k = clamp(Math.round(h * HOT), 0, HOT); if (LUT[k]) return LUT[k]; const L = new Uint32Array(256), m = k / HOT;
    for (let i = 0; i < 256; i++) {
      const v = i / 255; let j = 1; while (j < 4 && COLD_C[j][0] < v) j++; const p = (v - COLD_C[j - 1][0]) / (COLD_C[j][0] - COLD_C[j - 1][0]);
      const q = (n) => { const a = COLD_C[j - 1][n] + (COLD_C[j][n] - COLD_C[j - 1][n]) * p, b = HOT_C[j - 1][n] + (HOT_C[j][n] - HOT_C[j - 1][n]) * p; return a + (b - a) * m; };
      L[i] = ((Math.round(q(4) * 255) << 24) | (Math.round(q(3)) << 16) | (Math.round(q(2)) << 8) | Math.round(q(1))) >>> 0;
    }
    return (LUT[k] = L);
  }
  const ash = (n, a) => { const g = 62 + n * 84; return ((Math.round(a * 255) << 24) | (Math.round(g * 0.9) << 16) | (Math.round(g * 0.95) << 8) | Math.round(g)) >>> 0; };
  // sparks and flakes, in the pixels of a canvas
  function spark(c, x, y, vx, vy, T, grey) { if (c._sp.length < 42) c._sp.push({ x, y, vx, vy, t: 0, T, grey, s: Math.random() * 6.3 }); }
  function sparks(c, g, dt, r) {
    const L = c._sp; for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt; if (p.t >= p.T) { L[i] = L[L.length - 1]; L.pop(); continue; } const k = p.t / p.T; p.x += (p.vx + Math.sin(p.t * 9 + p.s) * r * 3) * dt; p.y += p.vy * dt;
      g.globalAlpha = k < 0.6 ? 1 : (1 - k) / 0.4; g.fillStyle = p.grey ? '#a39c93' : k < 0.3 ? '#FFEFC0' : k < 0.65 ? '#FFB04A' : '#FF6A26'; const s = r * (p.grey ? 1.2 : 1.25 - k * 0.45); g.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    g.globalAlpha = 1;
  }
  const sharp = () => clamp(window.devicePixelRatio || 1, 1.5, 2);
  function pane(c, w, h) { c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); c._g = c.getContext('2d'); c._im = c._g.createImageData(c.width, c.height); c._px = new Uint32Array(c._im.data.buffer); c._sp = []; }
  // a canvas is measured when its size changes, never in a frame
  function watch(e, fn) { const go = () => { const w = e.clientWidth, h = e.clientHeight; if (w && h) fn(w, h); }; if (window.ResizeObserver) { e._ro = new ResizeObserver(go); e._ro.observe(e); } else window.addEventListener('resize', go); go(); }
  function sizeBar(w, h) {
    const c = el._cv, r = sharp(), px = h * 1.1, up = h * 2.7, dn = h * 0.75; c.style.cssText = `left:${-px}px;top:${-up}px;width:${w + px * 2}px;height:${h + up + dn}px`;
    pane(c, (w + px * 2) * r, (h + up + dn) * r); c._x0 = px * r; c._w = w * r; c._h = h * r; c._y0 = (up + h) * r; c._q = new Float32Array(c.width * 3);
  }
  function sizeArc(w, h) {
    const c = eg._cv, r = sharp(), k = w * r / 54; pane(c, w * r, h * r); const I = [], S = [], D = []; c._k = k; // (54 by 136 of the arc's own units, from 80, -80)
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const X = 80 + (x + 0.5) / k, Y = 80 - (y + 0.5) / k, d = Math.hypot(X, Y) - 100, s = (Math.atan2(Y, X) * 57.2958 + 30) / 60; if (d > -8 && d < 15 && s > -0.07 && s < 1.28) { I.push(y * c.width + x); S.push(s); D.push(d); } }
    c._i = Int32Array.from(I); c._s = Float32Array.from(S); c._d = Float32Array.from(D);
  }
  function build() {
    const bl = document.getElementById('hud-bl'), hud = document.getElementById('hud'); if (!bl || !hud) return false; const col = CL.BY.rider.col;
    if (!el || !el.isConnected) {
      el = document.createElement('div'); el.id = 'rdcore'; el.style.setProperty('--jc', col);
      el.innerHTML = '<div class="jf-top"><span class="jf-name">炉心</span><b class="jf-n"></b><span class="jf-mx"></span></div><div class="jf-bar"><canvas class="rc-fire"></canvas><b class="rc-need"></b></div><b class="jf-up"></b>';
      const q = (c) => el.querySelector(c); el._n = q('.jf-n'); el._mx = q('.jf-mx'); el._cv = q('.rc-fire'); el._need = q('.rc-need'); el._up = q('.jf-up'); el._seq = upSeq; bl.appendChild(el); watch(q('.jf-bar'), sizeBar);
    }
    if (!eg || !eg.isConnected) {
      const arc = 'd="M86.6 50.0 A100 100 0 0 0 86.6 -50.0" pathLength="100"';
      eg = document.createElement('div'); eg.id = 'rdgauge'; eg.style.setProperty('--jc', col);
      eg.innerHTML = `<svg viewBox="-120 -60 240 120" class="ja-svg"><path class="ja-edge" ${arc}/><path class="ja-bed" ${arc}/></svg><canvas class="rc-fire"></canvas><b class="jg-n"></b><b class="jg-up"></b>`;
      const q = (c) => eg.querySelector(c); eg._cv = q('.rc-fire'); eg._n = q('.jg-n'); eg._up = q('.jg-up'); eg._seq = upSeq; hud.appendChild(eg); watch(eg._cv, sizeArc);
    }
    return true;
  }
  // the fire in the window: tongues over the whole of it, tallest at its end
  function paintBar(dt) {
    const c = el._cv, N = cloud(), W = c.width, HH = c.height, px = c._px, h = c._h, x0 = c._x0, fx = FR.f * c._w, t = FR.t, lv = FR.lvl, L = lut(lv * FR.dim), hi = lut(1), Q = c._q, wild = FR.wild, M = NZ - 1;
    px.fill(0); const sx = 27 / h, v1 = t * (58 + 62 * wild), v2 = t * (96 + 90 * wild), ga = FR.a < 1, ax0 = FR.a0 * c._w, ax1 = FR.a1 * c._w, gx0 = FR.g0 * c._w, gx1 = FR.g1 * c._w;
    for (let x = 0; x < W; x++) {
      const X = x - x0, d = (fx - X) / h, n = N[(((t * 34) & M) << 8) | ((X * sx * 0.55 + 400) & M)], e = Math.min(1, (X / h + 0.35) * 2);
      const fl = FR.g > 0 && X < gx1 + h * 0.2 ? FR.g * sm((X - gx0) / h * 0.5 + 0.7) : 0, al = Math.max(fl, FR.full * sm(1.3 - Math.abs(X / c._w - (1 - FR.full) * 1.5) * 3));
      let H = d < -0.5 || X < -h * 0.3 ? 0 : ((0.4 + 1.05 * lv) * (0.25 + 1.1 * n) * (1 + wild * 0.45) * FR.dim + Math.exp(-d * d * 0.16) * (0.3 + 0.9 * lv) * FR.dim + al * 1.3) * e * (0.5 + 0.5 * sm((X / h - 7) / 3)); // (low under the words)
       if (d < 0) H *= 1 + d * 2;
      Q[x * 3] = Math.min(H, 2.3); Q[x * 3 + 1] = al * 0.36 + (d >= 0 ? Math.exp(-d * 1.6) * 0.34 : 0); Q[x * 3 + 2] = (0.12 + 0.2 * lv) * FR.dim * (d > 0 ? 1 : Math.exp(d * 1.3)) * (X < 0 ? Math.exp(X / h * 2) : 1) * (fx > 1 ? 1 : 0) + al * 0.1; Q[x * 3 + 2] *= Math.min(1, x / h * 1.1, (W - 1 - x) / h * 1.1);
    }
    const k0 = 0.36 + 0.16 * lv;
    for (let y = 0; y < HH; y++) {
      const p = (c._y0 - y - 0.5) / h, inW = p >= 0 && p <= 1, r1 = (((y * sx * 0.62 + v1) & M) << 8), r2 = (((y * sx * 0.95 + v2) & M) << 8), gr = p < 0 ? Math.exp(p * 3.2) : p > 1 ? Math.exp((1 - p) * 1.25) : 1;
      for (let x = 0; x < W; x++) {
        const X = x - x0, H = Q[x * 3]; let v = 0;
        if (inW && X >= 0 && X < fx || p > 1 && H > 0.02 && p < 1 + H * 1.35) {
          const n = N[r1 | ((X * sx * 0.85 + 512) & M)] * 0.6 + N[r2 | ((X * sx * 1.45 + 611) & M)] * 0.4; v = k0 + 0.82 * (n - 0.24) + Q[x * 3 + 1] - 0.2 * Math.min(p, 1);
          if (inW) v = Math.max(v, 0.36); else v -= (p - 1) / H * 0.74 + sm((p - 2.5) * 0.9) * 0.8;
        }
        if (ga && X >= ax0 && X < ax1 && p > -0.1 && p < 2.4) {
          const a = FR.a, n = N[((((y + a * h * 1.2) * sx * 0.7) & M) << 8) | ((X * sx * 0.75 + 300) & M)], top = (p - 1) / (0.1 + a * 1.5), o = n * (top > 0 ? 1 - top : 1) - a * 1.05 + 0.1 - (1 - sm((ax1 - X) / h * 0.8)) * 0.5;
          if (o > 0 && p >= 0) { px[y * W + x] = o < 0.13 && a < 0.75 || a < 0.12 ? hi[Math.round((0.72 - a * 0.5) * 255)] : ash(n, Math.min(0.85, o * 5) * (1 - a * 0.5)); continue; }
        }
        const gl = Q[x * 3 + 2] * gr; if (v < gl && !(inW && X >= 0 && X < c._w)) v = gl; if (v > 0.01) px[y * W + x] = L[v >= 1 ? 255 : (v * 255) | 0];
      }
    }
    c._g.putImageData(c._im, 0, 0); const r = h * 0.15, up = -h;
    if (FR.f > 0.005 && Math.random() < dt * (2 + 7 * lv + 16 * wild) * FR.dim) spark(c, x0 + Math.max(0, fx - Math.random() * Math.random() * fx * 0.6), c._y0 - h, h * (Math.random() - 0.35), up * (1.6 + Math.random() * 1.6), 0.5 + Math.random() * 0.5);
    sparks(c, c._g, dt, r);
  }
  // the same by the sights: it burns up along the arc and outward, never in toward the aim
  function paintArc(dt) {
    const c = eg._cv, I = c._i; if (!I) return; const N = cloud(), px = c._px, S = c._s, D = c._d, t = FR.t, lv = FR.lvl, L = lut(lv * FR.dim), hi = lut(1), wild = FR.wild, M = NZ - 1, f = FR.f, ga = FR.a < 1;
    px.fill(0); const v1 = t * (80 + 90 * wild), v2 = t * (130 + 120 * wild), k0 = 0.4 + 0.14 * lv, reach = (3 + 4.5 * lv + 3 * wild) * (0.5 + 0.5 * FR.dim), tip = (7 + 11 * lv + 6 * wild) * (0.4 + 0.6 * FR.dim);
    for (let i = 0; i < I.length; i++) {
      const s = S[i], d = D[i], e = (s - f) * 104.7, al = (FR.g > 0 && s < FR.g1 + 0.1 ? FR.g * sm((s - FR.g0) * 9 + 0.5) * sm((FR.g1 - s) * 9 + 0.9) : 0) + FR.full * sm(1.3 - Math.abs(s - (1 - FR.full) * 1.5) * 3), A = s * 104.7 * 2.6, n = N[((((1000 - A * 0.55 + v1) | 0) & M) << 8) | ((d * 5 + 90 + A * 0.12) & M)] * 0.6 + N[((((1000 - A * 0.9 + v2) | 0) & M) << 8) | ((d * 8 + 31) & M)] * 0.4;
      const a = d < 0 ? -d : d, body = s >= 0 && e <= 0 && a < 3.4; let v = 0;
      if (ga && s > FR.a0 && s < FR.a1 && a < 4.2 && s >= 0) { const o = n - FR.a * 1.05 + 0.1 - (1 - sm((FR.a1 - s) * 14)) * 0.5; if (o > 0) { px[I[i]] = o < 0.13 && FR.a < 0.75 || FR.a < 0.12 ? hi[Math.round((0.72 - FR.a * 0.5) * 255)] : ash(n, Math.min(0.9, o * 5) * (1 - FR.a * 0.5)); continue; } }
      if (s >= -0.01 && e < tip) {
        v = k0 + 0.8 * (n - 0.24) + al * 0.3 + (e <= 0 ? Math.exp(e * 0.16) * 0.32 : 0); if (d > 3) v -= (d - 3) / (reach + al * 5) * 0.7; else if (d < -3) v -= (-3 - d) * 0.5; if (e > 0) v -= e / tip * 0.62 + a * 0.05 + 0.1;
        if (body && v < 0.4) v = 0.4;
      }
      const gl = s < 0 ? 0 : (0.07 + 0.1 * lv) * FR.dim * Math.exp(-Math.max(0, a - 3) * 0.3) * (e > 0 ? Math.exp(-e * 0.2) : 1) * (f > 0.005 ? 1 : 0); if (v < gl) v = gl; if (FR.low && e > 0 && s <= 1 && a < 3) v = Math.max(v, (0.12 + 0.2 * (FR.dim - 0.2)) * (0.55 + 0.45 * n)); if (v > 0.01) px[I[i]] = L[v >= 1 ? 255 : (v * 255) | 0];
    }
    c._g.putImageData(c._im, 0, 0); const k = c._k, q = (f * 60 - 30) / 57.2958;
    if (f > 0.005 && Math.random() < dt * (1.5 + 3 * lv + 12 * wild) * FR.dim) spark(c, (Math.cos(q) * 100 - 80 + Math.random() * 4) * k, (80 - Math.sin(q) * 100) * k, k * (4 + Math.random() * 12), -k * (26 + Math.random() * 26), 0.35 + Math.random() * 0.35);
    sparks(c, c._g, dt, k * 1.7);
  }
  function feed(dt, c, mx, b, low) {
    const F = FR, e = el._cv, aw = F.mx === mx; F.t = (F.t + dt) % 4096; F.f = c / mx; F.g = Math.max(0, F.g - dt / 0.95); F.a = Math.min(1, F.a + dt / 0.9); F.full = Math.max(0, F.full - dt / 0.9);
    const burst = (n, x0, x1, grey) => { if (e._sp) for (let i = 0; i < n; i++) spark(e, e._x0 + e._w * (x0 + (x1 - x0) * Math.random()), e._y0 - e._h * (grey ? Math.random() : 1), e._h * (Math.random() - 0.5) * 2, -e._h * (grey ? 0.5 + Math.random() : 2 + Math.random() * 2), 0.5 + Math.random() * 0.5, grey); };
    if (F.seq !== upSeq) { F.seq = upSeq; F.g0 = upFrom / mx; F.g1 = F.f; F.g = 1; burst(Math.min(14, 4 + upN / 3), F.g0, F.g1); }
    if (F.a < 1) F.a0 = F.f; if (aw && F.c >= 0) { // (the slow burn of the road is under 1 a frame: only a move's price falls to ash)
      if (F.c - c > 1.4) { F.a1 = F.a < 0.25 ? Math.max(F.a1, F.c / mx) : F.c / mx; F.a0 = F.f; F.a = 0; burst(Math.min(9, 3 + (F.c - c) / 3), F.a0, F.a1, true); }
      if (c >= mx - 0.01 && F.c < mx - 0.01) { F.full = 1; burst(16, 0, 1); }
    }
    F.c = c; F.mx = mx; const k = Math.min(1, dt * 6); F.lvl += (sm(0.12 + F.f * 0.95) - F.lvl) * k; F.wild += ((b && (b.full || BK.free()) ? 1 : b ? 0.25 : 0) - F.wild) * k;
    F.low = low; F.dim = low ? 0.5 + 0.28 * Math.sin(F.t * 7.5) * (0.7 + 0.3 * Math.sin(F.t * 2.3)) : Math.min(1, F.dim + dt * 3);
  }
  const INK = ['#FF8A5C', '#FF9A5E', '#FFAA62', '#FFBB6C', '#FFCB7C', '#FFDB96', '#FFEBBC', '#FFF6DC'];
  BK.hud = function (dt) {
    if (!BK.is()) { if (el) cls(el, 'on', false); if (eg) cls(eg, 'on', false); FR.c = -1; return; }
    if (!build()) return; const b = P().bike && P().bike.k !== 'off' ? P().bike : null, c = BK.core(), mx = BK.max(), low = b ? c < (CORE.run + (b.full && !boon('rd_eco') ? CORE.full : 0)) * 2 : c < CORE.need, show = !!b && !P().dead;
    cls(el, 'on', true); cls(el, 'low', low); cls(el, 'work', !!b); txt(el._n, String(Math.floor(c + 1e-6))); txt(el._mx, '/ ' + mx); cls(eg, 'on', show); cls(eg, 'low', low); if (show) txt(eg._n, String(Math.floor(c + 1e-6)));
    const ink = INK[low ? 0 : Math.min(7, Math.floor(c / mx * 7.01))]; if (el._ink !== ink) { el._ink = ink; el.style.setProperty('--ink', ink); } if (eg._ink !== ink) { eg._ink = ink; eg.style.setProperty('--ink', ink); }
    if (el._nd !== mx) { el._nd = mx; el._need.style.left = (CORE.need / mx * 100).toFixed(1) + '%'; } cls(el, 'can', c >= CORE.need);
    dt = Math.min(0.1, dt || 0.016); feed(dt, c, mx, b, low); FR.odd = (FR.odd + 1) % 2; FR.dt = (FR.dt || 0) + dt;
    if (FR.odd) { FR.d1 = FR.dt + (FR.d0 || 0); if (el._cv._px) paintBar(Math.min(0.1, FR.d1)); FR.d0 = FR.dt; } else { if (show && eg._cv._px) paintArc(Math.min(0.1, FR.dt + (FR.d0 || 0))); FR.d0 = FR.dt; } FR.dt = 0;
    for (const e of [el, eg]) {
      if (e._seq !== upSeq) { e._seq = upSeq; txt(e._up, '+' + Math.round(upN)); const s = !e._alt; e._alt = s; cls(e, 'upa', s); cls(e, 'upb', !s); } else if (upAge > 1.4) { cls(e, 'upa', false); cls(e, 'upb', false); }
    }
  };
})();
