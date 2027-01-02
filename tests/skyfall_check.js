'use strict';
// What comes down out of the air strikes whoever is under it, however high they are (enemies.js E.inFall, E.downOn; bosses.js inFall, downOn). No page.
//   node tests/skyfall_check.js [-v] [name]
// The rule itself, in a place with nothing in it: at the floor, 8 m up, beside it, under a roof, over the height it begins at, once each. Then the
// attacks as they are, of the foes, the guardians and the devices, each run on one who stands on the floor, who is up in the air, who has gone out of
// the marks, and who is up in the air under a roof: how many times each is struck.
const H = require('./headless/game.js'), { G, P } = H, E = G.enemies, MV = G.FoeMoves, FF = G.FieldFoes, BS = G.bosses, C = G.combat, V = (x, y, z) => new H.THREE.Vector3(x, y, z), DT = 1 / 60;
const V0 = process.argv.includes('-v'), only = process.argv.slice(2).find((a) => a[0] !== '-'); let bad = 0, ran = 0;
const check = (ok, t) => { ran++; if (!ok) bad++; if (!ok || V0) console.log((ok ? 'ok   ' : 'FAIL ') + t); };
const w = H.area(5, 'combat', 'battlefield', 7); H.enter(w); G.game.state = 'playing'; if (G.Arrival) G.Arrival.safe = () => false;
// (open ground, and nothing on it: what is looked at is what comes down, not the place)
const bare = () => { for (const c of w.colliders) c.alive = c === floor; }; let floor = null; bare(); floor = w.addCollider(0, -1, 0, w.W, 0, w.D) || w.colliders[w.colliders.length - 1]; w.navIdx = () => 0; w.nb = [0]; w.nf = [0]; w.reachMask = null; w.boxFree = () => true; w.floorBelow = (x, y) => (y >= -0.5 ? 0 : -100); w.groundAt = () => 0;
MV.H.walk = () => true; E.airOk = () => true; const hall = (on) => { w.indoor = on; };
{ const q = H.THREE.Vector3.prototype; if (!q.clampLength) q.clampLength = function (a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); }; }
const B = { x: w.W / 2, z: (w.arenaD || w.D) / 2 }; let hits = [];
C.damagePlayer = (d, i) => { hits.push({ y: P.pos.y, t: G.game.time, d, src: i && i.src }); return d || 1; };
w.arenaCenter = V(B.x, 0, B.z); w.arenaD = w.arenaD || w.D; let lid = null; const roof = (y, r) => { if (lid) lid.alive = false; lid = null; if (y) lid = w.addCollider(B.x - r, y, B.z - r, B.x + r, y + 0.3, B.z + r) || w.colliders[w.colliders.length - 1]; };
const at = (y, dx, dz) => { P.dead = false; P.pos.set(B.x + (dx || 0), y, B.z - (dz || 0)); P.vel.set(0, 0, 0); P.grounded = y < 0.01; P.hp = P.stats.maxHp; };

// ---------------- the rule
{
  const c = V(B.x, 0, B.z), p = (y, x) => V(B.x + (x || 0), y, B.z), IF = E.inFall;
  for (const inside of [false, true]) {
    hall(inside); const n = inside ? 'in a hall' : 'in the open';
    roof(0); check(IF(p(0), c, 2) && IF(p(8), c, 2) && IF(p(40), c, 2), `${n}: at any height`); check(!IF(p(8, 2.5), c, 2), `${n}: not beside it`);
    check(!IF(p(1), c, 2, { up: 2 }) && IF(p(3), c, 2, { up: 2 }), `${n}: those at the floor are the landing's`); check(IF(p(6), c, 2, { top: 7 }) && !IF(p(8), c, 2, { top: 7 }), `${n}: not over where it begins`);
    const over = inside && (w.addCollider(B.x - 9, 15, B.z - 9, B.x + 9, 15.3, B.z + 9) || w.colliders[w.colliders.length - 1]); // (a hall has its ceiling)
    roof(11, 3); check(!IF(p(8), c, 2) && !IF(p(0), c, 2) && IF(p(12), c, 2), `${n}: under a roof no, on it yes`); if (over) over.alive = false;
    roof(11, 7); if (inside) check(IF(p(8), c, 2), 'in a hall: its ceiling is where it comes out of'); else check(!IF(p(8), c, 2), 'in the open: a wide roof is a roof');
  }
  hall(false); roof(0); const S = {}; let n = 0; at(8); for (let y = 20; y > -1; y -= 0.5) E.downOn(null, MV.me(), S, c, 2, y, { up: 2 }, () => n++); check(n === 1, `once on its way down (${n})`);
  const S2 = {}; n = 0; let yh = null; for (let y = 20; y > -1; y -= 0.5) E.downOn(null, MV.me(), S2, c, 2, y, { up: 2, each: MV.each }, () => { n++; yh = y; }); check(n === 0 || n === 1, `once (a move's): ${n}, at ${yh}`);
  const S3 = {}; n = 0; yh = null; at(8); for (let y = 12; y > -1; y -= 0.5) E.downOn(null, MV.me(), S3, c, 2, y, { up: 2, top: 14 }, () => { n++; yh = y; }); check(n === 1 && yh < 9.8 && yh > 7.5, `as it goes by: 8 m up, struck with it at ${yh} m`);
}

// ---------------- the attacks
// one run: how high they are from `lift` s on (the floor until then: most are aimed at the floor under you). gone: out of every mark as it is laid;
// dz: and so far toward it, for what is thrown in a bow - over the place itself it is low already; roof: something over their head; fall: back at the floor as soon as they are struck (whoever was met on its way down is not struck again as it lands)
const T0 = Date.now(); let last = []; let sd = 1; Math.random = () => { sd = sd + 0x6D2B79F5 | 0; let q = Math.imul(sd ^ sd >>> 15, 1 | sd); q = q + Math.imul(q ^ q >>> 7, 61 | q) ^ q; return ((q ^ q >>> 14) >>> 0) / 4294967296; };
const XZ = [[0, 0], [30, 0], [-30, 0], [30, 30], [-30, 30], [0, 30], [15, -25], [-15, -25]]; let mk = 0, mf = -1; for (const k of ['telegraph', 'teleLine']) { const f = G.fx[k]; G.fx[k] = function () { if (mf !== G.game.time) { mk++; mf = G.game.time; } return f.apply(this, arguments); }; }
const run = (o, y, how, dz) => {
  hits = []; mk = 0; if (how !== 'gone' && y && o.dz && dz === undefined) { let n = 0; for (const z of o.dz) { const q = run(o, y, how, z); if (typeof q === 'string') return q; n = Math.max(n, q); } return n; } sd = 7; G.game.time += 100; roof(0); at(0); if (C.purgeHostile) C.purgeHostile(); C.muteHostileUntil = 0; let go; try { go = o.start(); } catch (e) { return String(e.stack).split('\n').slice(0, 3).join(' | '); } if (!go) return 'not begun'; let t = 0, gone = false; const L = o.lift === undefined ? 0.5 : o.lift, T = o.T || 5;
  try {
    while (t < T) {
      if (o.aimed && !gone && t > o.aimed) { gone = true; mk++; } t += DT; G.game.time += DT; const up = t > L && (!dz || mk) && !(how === 'fall' && hits.length); if (up && how === 'roof' && !lid) roof(y + 1.95, 3);
      at(up ? y : 0, how === 'gone' ? XZ[mk % XZ.length][0] : 0, how === 'gone' ? XZ[mk % XZ.length][1] : up && y ? dz : 0); if (go(DT) === false) break;
    }
  } catch (e) { return String(e.stack).split('\n').slice(0, 3).join(' | '); } finally { if (o.end) o.end(); roof(0); }
  if (how === 'roof' || how === 'gone') last.push(...hits.map((h) => `${how} y${h.y.toFixed(1)} ${(h.t % 100).toFixed(2)} ${h.src}`));
  return hits.filter((h) => !(o.not && o.not(h))).length;
};
const spawn = (id, d, alt) => { const e = E.spawn(G.ENEMY_BY_ID[id], 5, V(B.x, alt || 0, B.z - d), {}); E.list.length = 0; e.pos.set(B.x, alt || 0, B.z - d); e.centerPos = () => e.pos.clone().setY(e.pos.y + 1); e.state = 'chase'; e.hasLOS = true; return e; };
const turnTo = (f) => { const t = MV.me(); return f(t); };
const fly = (e, r, k) => { if (r && (r.x || r.z) && r.speed) { e.pos.x += r.x * r.speed * DT; e.pos.z += r.z * r.speed * DT; } if (k && e.alt > e.pos.y) e.pos.y = Math.min(e.alt, e.pos.y + 6 * DT); };
// an attack of the older kind (fieldfoes*.js K), by its name; sub: one of several
const old = (id, k, d, alt, wind, o) => Object.assign({ n: `${id} ${k}${o && o.sub !== undefined ? ' ' + o.sub : ''}`, start: () => {
  const e = spawn(id, d, alt), A = { kind: k, t: 0, wind }; e.attackState = A; if (o && o.pre) o.pre(e, A); if (o && o.sub !== undefined) A.sub = FF.K[k].subs[o.sub];
  return () => turnTo((t) => { if (e.attackState !== A) return false; const to = t.pos.clone().sub(e.pos); A.t += DT; fly(e, FF.K[k].update(e, A, DT, t, to, Math.hypot(to.x, to.z), A.t < A.wind), alt); });
} }, o);
// a move (foemoves*.js, nffoes_*.js), by whose it is and its name
const H0 = MV.H.at; MV.H.at = function (j, x, y, z) { try { const p = H0.apply(this, arguments); if (isFinite(p.x) && p.lengthSq() > 1) return p; } catch (e) { /* no body */ } return V(B.x, 1.5, B.z - 10); };
const move = (key, id, d, o) => Object.assign({ n: `${key} ${id}`, start: () => {
  const m = (MV.T[key] || []).find((x) => x.id === id), def = Object.values(G.ENEMY_BY_ID).find((q) => MV.keyOf(q) === key); if (!m || !def) return null;
  const e = spawn(def.id, d, o && o.alt), A = { kind: 'mv', m, t: 0, wind: 1, marks: [] }; if (o && o.pre) o.pre(e, A);
  turnTo((t) => { const to = t.pos.clone().sub(e.pos), dd = Math.hypot(to.x, to.z), a = m.can(e, t, to, dd); if (a && typeof a === 'object') Object.assign(A, a); else if (a > 0) A.wind = a; e._mv = e._mv || { t: 0, cd: {}, did: {}, reel: 0 }; e._mv.A = A; e.attackState = A; if (m.begin) m.begin(e, A, t, to, dd); });
  return () => turnTo((t) => {
    if (e.attackState !== A) return false; const to = t.pos.clone().sub(e.pos), dd = Math.hypot(to.x, to.z); A.t += DT; const inW = A.t < A.wind; if (!inW) A.s = A.t - A.wind; if (!inW && !A.on) { A.on = true; if (m.charge && m.done) m.done(e, A, t, to, dd); }
    fly(e, m.update(e, A, DT, t, to, dd, inW), false); if (o && o.move) o.move(e, A);
  });
} }, o);
// a guardian's, begun by its name and gone on with by its own update
const Y0 = []; const boss = (id, k, o) => Object.assign({ n: `${id} ${k}`, T: 9, start: () => {
  const b = Y0[id] || (Y0[id] = BS.start(id, 5, w)); bare(); BS.active = b; b.state = 'fight'; b.inv = false; b.hp = b.maxHp; b.phase = (o && o.phase) || 1; b.cd = 1e9; b.pos.set(B.x, 0, B.z - ((o && o.d) || 10)); b.yaw = 0; if (b.pose && b.S && typeof b.pose !== 'function') b.pose = { n: null, k: 0 };
  if (o && o.set) o.set(b);
  const S = (b.S && b.S.attacks) || [], q = S.find((a) => (a.id || a.k) === k); let a;
  if (o && o.own) a = o.own(b); else if (b.forceAttack && b.attackList) { const L = b.attackList(); b.forceAttack(L.findIndex((x) => x === k || x.id === k || x.k === k)); a = b.act; } else if (q && b.startAct) { b.startAct(q); a = b.act; } else if (q) a = b.act = Object.assign({ t: 0, step: 0 }, q); else a = b.act = Object.assign({ k, t: 0, n: 1, i: 0 }, o && o.a);
  if (!a) return null; let over = 0;
  return () => { b.cd = 1e9; b.hp = b.maxHp; b.dead = false; b.update(DT); C.update(DT); for (const f of TIMERS) f(); const on = o && o.on ? o.on(b) : b.act === a; if (!on) { b.act = null; if ((over += DT) > ((o && o.after) || 1.5)) return false; } };
}, end: () => { const b = Y0[id]; if (b) { b.act = null; b.dead = false; } BS.active = null; TIMERS.clear(); if (C.zones) C.zones.length = 0; } }, o);
// (one thing let fall by it, without the rest of the attack)
const one = (id, n, f, o) => boss(id, n, Object.assign({ own: (b) => { f(b); return (b.act = null, {}); }, on: () => true, T: 2.5 }, o));
const soon = (f) => { let n = 0; return () => { if (++n === 50) f(); }; };
const TIMERS = new Set(); H.ctx.setInterval = (f) => { TIMERS.add(f); return f; }; H.ctx.clearInterval = (f) => TIMERS.delete(f); H.ctx.performance = { now: () => G.game.time * 1000 };
const plain = (n, f, o) => Object.assign({ n, start: f }, o);

// (a skill a foe casts: what it lets fall)
const FS = G.FoeSkill, F4 = G.FieldGen, cast = (id) => plain(`skill ${id}`, () => { FS.tick(DT); FS.live.length = 0; FS.live.push({ e: null, id, S: FS.SK[id], t: 0, hit: false, s: 'circle', c: [B.x, 0, B.z], r: FS.SK[id].r, dmg: 20, src: 'aoe' }); return () => FS.tick(DT); }, { T: 0.6, lift: 0, aimed: -1 });
if (!G.Weather) { const fs = require('fs'), path = require('path'); require('vm').runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'weather.js'), 'utf8'), H.ctx); }
const KING = { set: (b) => { if (b.form === 2) return; b.hp = 1; b.state = 'transform'; b.stT = 0; b.act = null; for (let i = 0; i < 900 && b.form !== 2; i++) { G.game.time += DT; b.update(DT); } b.hp = b.maxHp; b.state = 'fight'; b.cd = 1e9; b.pos.set(B.x, 0, B.z - 10); } };
// (a toad's way through the air, as physics() would take it: enemies.js leapUp)
const LEAP = (e, A) => { if (!A.off || A.land !== undefined) return; A.ly = (A.ly === undefined ? 11 * A.T : A.ly) - 22 * DT; e.pos.y = Math.max(0, e.pos.y + A.ly * DT); e.grounded = e.pos.y <= 0; };
// up: how high they are (left out: 8 m). roofed: false - it is thrown in under the roof, or is not one that a roof over your head is asked of
const L = [
  old('ff_seraph', 'smite', 10, 4, 1.05), old('ff_rockwarden', 'rockfall', 10, 0, 1.1, { up: 4 }), old('ff_vulture', 'divebomb', 4, 7, 0.9, { up: 4, roofed: false }),
  old('ff_crow', 'fa_crow', 4, 7, 1, { sub: 1, up: 4, pre: (e) => { e._faTo = V(B.x, 0, B.z); } }), old('ff_robber', 'fa_robber', 9, 0, 0.85, { sub: 1, up: 1.9, dz: [2.25], roofed: false, pre: (e) => { e._faTo = V(B.x, 0, B.z); } }),
  old('ff_jailer', 'fa_jailer', 8, 0, 1, { sub: 1, up: 3, roofed: false, pre: (e) => { e._faTo = V(B.x, 0, B.z); } }),
  move('ff_archer', 'lob', 16), move('ff_smith', 'cask', 12, { up: 2.3, dz: [4.4], roofed: false }), move('ff_cloudguard', 'stonefall', 6, { alt: 4, up: 3, roofed: false }), move('ff_slag', 'spatter', 9, { up: 1.8, dz: [4], roofed: false }),
  move('ff_rockwarden', 'avalanche', 8, { up: 6, lift: 1.1 }), move('ff_bookswarm', 'rain', 2, { alt: 3, up: 3, roofed: false }), move('ff_scribe', 'inkthrow', 9, { up: 1.7, dz: [4], lift: 1, roofed: false }),
  boss('twins', 'pillars', { own: (b) => { const k = b.K && b.K[0]; if (!k) return null; k.cd = 1e9; b.K[1].cd = 1e9; return (k.act = { k: 'pillars', t: 0 }); }, on: () => true, T: 2.5 }),
  boss('abyssking', 'meteor', KING), boss('abyssking', 'grasp', KING), boss('sovereign', 'slam', { aimed: 1.35 }), boss('sovereign', 'meteors'), boss('sovereign', 'hurl', { up: 4.1, dz: [1, 2, 3, 4.5, 6], roofed: false }), boss('stormimp', 'bolts'), boss('stormimp', 'dive', { up: 2.1, dz: [2, 3.5, 5], roofed: false }),
  boss('cinderpriest', 'meteors'), boss('arbiter', 'storm'),
  boss('fb_battlefield', 'banner', { not: (h) => h.src === 'ranged' }), boss('fb_castle', 'hawk', { up: 6 }), boss('fb_catacombs', 'rain'), boss('fb_dusk', 'drop', { up: 5 }), boss('fb_dusk', 'throw', { up: 4 }), boss('fb_flooded', 'ink', { set: (b) => { b.J.siphon.localToWorld = () => V(B.x, 3, B.z - 10); }, up: 2.5, dz: [1.6, 2.6, 3.6, 4.6], roofed: false }),
  boss('fb_frozen', 'icicles', { phase: 2 }), one('fb_gate', 'rubble', (b) => TIMERS.add(soon(() => b.blast(V(B.x, 0, B.z), 2.4, 20, 0x7a6a58, 60))), { aimed: 0.5 }), boss('fb_shaft', 'rocks'), boss('fb_hamlet', 'crows', { up: 4 }), boss('fb_hamlet', 'straw', { ticks: true, up: 2.3, dz: [1.2, 2.2, 3.5], roofed: false }), boss('fb_jukai', 'shed'), boss('fb_snowpeak', 'icicle'), one('fb_library', 'book', (b) => b.fall(V(B.x, 0, B.z), 20, 2.4), { lift: 0 }),
  boss('fb_mall', 'gifts', { up: 2.7, dz: [1.2, 2.2, 3.5], roofed: false }), boss('fb_mall', 'rain', { roofed: false }), one('fb_mine', 'rock', (b) => b.rock(V(B.x, 0, B.z), 1.2)), boss('fb_backroom', 'tiles', { up: 2.5, dz: [1.2, 2.2, 3.5], roofed: false }), boss('fb_pillars', 'spit', { up: 2.5, dz: [1, 2, 3], roofed: false }), boss('fb_pillars', 'rockfall', { phase: 2 }), boss('fb_flooded', 'hurl', { up: 3.1, phase: 2, dz: [1, 2, 3.5], roofed: false }), boss('fb_station', 'hurl', { up: 3.1, dz: [1, 2, 3.5], roofed: false }), boss('fb_sanctum', 'lances'), boss('fb_station', 'stab', { up: 3.5, roofed: false }),
  boss('fb_shroom', 'rain', { phase: 3, d: 14 }), boss('fb_shroom', 'puffs', { up: 4, d: 12, dz: [1, 2, 3], roofed: false }), move('ff_toad', 'pounce', 8, { up: 1.7, dz: [0.8, 1.3, 1.8, 2.4], roofed: false, move: LEAP }), move('ff_sporeman', 'puff', 14, { up: 1.75, dz: [3, 4, 5, 6], roofed: false }),
  boss('fb_plant', 'hook', { up: 3.5, d: 8, roofed: false }), boss('fb_foundry', 'throw', { up: 3.9, dz: [1, 2, 3.5], roofed: false }),
  cast('chain'), cast('meteor'), plain('lightning (weather)', () => { let n = 0; return () => { if (!n++) G.Weather.boltAt(V(B.x, 0, B.z)); }; }, { T: 0.3, lift: 0, aimed: -1 }),
  plain('icicle (the vault)', () => { E.list.length = 0; E.list.push({ alive: false }); w.icicles = { y: 14, next: 99, falls: [{ p: V(B.x, 0, B.z), t: 0, T: 1.2, r: 1.5, mesh: { position: V(B.x, 12.6, B.z), removeFromParent() {}, rotation: {} } }] }; return () => F4.tickIcicles(w, DT); }, { T: 1.6, lift: 0, aimed: -1, end: () => { E.list.length = 0; w.icicles = null; } }),
  plain('meteor of the depth', () => { let n = 0; return () => { if (!n++) C.explode(V(B.x, 0.4, B.z), 3.4, 20, { enemy: true, src: 'explosion', fall: 30 }); }; }, { T: 0.3, lift: 0, aimed: -1 }),
  plain('a zone of arrows', () => { C.zone(V(B.x, 0, B.z), 3.6, 3, 'arrowrain', 20, { enemy: true }); return () => C.update(DT); }, { T: 1, lift: 0, aimed: -1, ticks: true }),
];
const rows = []; for (const o of L) {
  if (only && !o.n.includes(only)) continue; last = []; const y = o.up || 8, r = { floor: run(o, 0), air: run(o, y), gone: run(o, 0, 'gone'), roof: o.roofed === false ? '-' : run(o, y, 'roof'), fall: run(o, y, 'fall') };
  rows.push([o, y, r]); const bad1 = Object.values(r).find((v) => typeof v === 'string' && v !== '-'), most = Math.max(r.floor, r.air);
  if (bad1) { check(false, `${o.n}: ${bad1}`); continue; }
  if (V0) console.log('       ' + o.n, (Date.now() - T0) / 1000, JSON.stringify(last.slice(0, 4)));
  check(r.floor > 0 && r.air > 0 && r.gone === 0 && !(r.roof > 0) && (o.ticks || r.fall <= most), `${o.n}: at the floor ${r.floor}, ${y} m up ${r.air}, out of it ${r.gone}, under a roof ${r.roof}, struck up there and come down ${r.fall}`);
}
// ---------------- the others in its way: a machine and a second one of you, each by their own book, once each (engblow.js; co-op's host goes round them the same way)
if (!only) {
  const EN = G.Engineer, c = V(B.x, 0, B.z), m = { id: 'chk', k: 'gun', pos: V(B.x, 6, B.z), yaw: 0, hp: 1e6, max: 1e6 }, l0 = EN.list.slice(), h0 = EN.hurt; let n = 0; EN.list.length = 0; EN.list.push(m); EN.hurt = () => { n++; };
  const down = (f) => { n = 0; G.game.time += 50; let y = 20; for (; y > 0; y -= 0.5) { G.game.time += DT; f(y); } return n; }, e = spawn('ff_archer', 8, 0), me = () => MV.me(); let you = 0; at(9); const S1 = {}, S2 = {}, S3 = {};
  const hit = (t) => { if (t.isPlayer === false || t.ally) t.ally.hurt(10); else you++; };
  check(down((y) => E.downOn(e, me(), S1, c, 2, y, { up: 2 }, hit)) === 1 && you === 1, `a machine 6 m up and you at 9, a foe's: ${n}, ${you}`); you = 0;
  check(down((y) => { const was = G.EngBlow.cur; G.EngBlow.cur = e; try { E.downOn(e, me(), S2, c, 2, y, { up: 2, each: MV.each }, hit); } finally { G.EngBlow.cur = was; } }) === 1 && you === 1, `the same, a move's: ${n}, ${you}`);
  const b = Y0.fb_gate || BS.start('fb_gate', 5, w); hits = []; b.dead = false; check(down((y) => b.downOn(S3, c, 2, y, { up: 2 }, () => b.hit(10, 'aoe', c))) === 1 && hits.length === 1, `the same, a guardian's: ${n}, ${hits.length}`);
  EN.list.length = 0; EN.list.push(...l0); EN.hurt = h0;
  const all = E.all, per = E.per, two = [V(B.x, 12, B.z), V(B.x + 1, 4, B.z)].map((pos) => ({ pos, n: 0, bk: new Map() })); E.all = (e1, t, fn) => two.forEach((q) => fn(q)); E.per = (A, t) => { let k = t.bk.get(A); if (!k) t.bk.set(A, (k = {})); return k; };
  const got = E.got; E.got = (A, t, k) => { E.per(A, t)[k || 'hit'] = true; }; const S4 = {}; down((y) => E.downOn(e, null, S4, c, 2, y, { up: 2 }, (t) => t.n++)); E.all = all; E.per = per; E.got = got;
  check(two[0].n === 1 && two[1].n === 1, `two of you, 12 and 4 m up: ${two.map((q) => q.n)}`);
}
console.log(bad ? `SKYFALL CHECK FAILED (${bad} of ${ran})` : `SKYFALL CHECK OK (${ran})`); process.exit(bad ? 1 : 0);
