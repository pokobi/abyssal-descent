'use strict';
// js/coop/priestsync.js with no page: one page of a shared game, its messages caught and handed in by hand. アーマーブレイク names the foes it took and no
// others; a rite heard from a team-mate heals here, not while in a bout, nor from one who stands elsewhere; 奇跡 asks for those down near it.
//   node tests/coop/priest_sync_check.js
const H = require('../headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const K = G.Coop, PR = G.Priest;
  P.cls = 'priest'; H.enter(H.area(2, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun(); PR.hud = () => {}; G.PriestFx = null;
  const sent = []; K.send = (m) => { sent.push(m); }; K.relay = () => {}; K.feed = () => {}; K.msg = () => {};
  try { K.installFx(); } catch (e) { console.log('FAIL installFx ' + e.stack.split('\n').slice(0, 3).join(' | ')); bad++; }
  try { K.installTeam(); } catch (e) { console.log('FAIL installTeam ' + e.stack.split('\n').slice(0, 3).join(' | ')); bad++; }
  K.live = true; K.role = 'host'; K.id = 0; let bout = false; K.boutOn = () => bout;
  const at = (dx) => P.pos.clone().add(new V3(dx, 0, 0)), rp = { id: 1, name: 'B', cls: 'priest', pos: at(2), to: at(2), dead: false, first: 0, hp: 50, maxHp: 100 }; K.players.clear(); K.players.set(1, rp);
  G.enemies.list.length = 0; G.enemies.inRadius = (p, r) => G.enemies.list.filter((e) => e.alive && e.pos.distanceTo(p) < r);
  let nid = 10; const foe = (dx) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, at(dx), {}); e.pos.copy(at(dx)); e.centerRef = e.pos; e.radius = 0.5; e.shield = 20; e.alive = true; e._nid = nid++; return e; };
  const a = foe(6), b = foe(14), tick = (s) => { for (let i = 0; i < s * 60; i++) { G.game.time += 1 / 60; PR.tick(1 / 60); } };
  const rites = () => sent.filter((m) => m.t === 'prr'), full = () => { G.Classes.state().faith = 100; };
  let aim = a; G.abilities.aim = () => ({ floorPt: aim.pos.clone() });
  PR.choose('ban'); full(); PR.perform(P.skills[1]); tick(0.3); aim = b; full(); PR.perform(P.skills[1]); tick(0.3);
  check(PR.banned(a) && PR.banned(b) && JSON.stringify(rites().map((m) => m.n)) === JSON.stringify([[a._nid], [b._nid]]), 'each アーマーブレイク names only the foes it took: ' + JSON.stringify(rites().map((m) => m.n)));
  const hear = (d, area) => K.handlers.prr({ t: 'prr', i: 1, a: area === undefined ? G.game.area : area, d: Object.assign({ p: rp.pos.toArray(), r: 15, v: 0.1, t: 10 }, d) }, 1);
  P.hp = 50; hear({ k: 'heal' }); check(Math.abs(P.hp - 60) < 0.01, "a team-mate's 治癒 heals here"); hear({ k: 'heal' }, 9); check(Math.abs(P.hp - 60) < 0.01, 'not from another area');
  rp.inHall = true; hear({ k: 'heal' }); check(Math.abs(P.hp - 60) < 0.01, 'nor from one in the hall'); rp.inHall = false; bout = true; hear({ k: 'heal' }); sent.length = 0; PR.choose('heal'); full(); PR.perform(P.skills[1]); tick(0.3); check(Math.abs(P.hp - 70) < 0.01 && !rites().length, 'in a bout: your own alone, and nobody is told'); bout = false;
  const c = foe(3); K.handlers.prr({ t: 'prr', i: 1, a: G.game.area, n: [c._nid], d: { k: 'ban', p: c.pos.toArray(), r: 6, v: 0.2, t: 8 } }, 1); check(PR.banned(c) && c.shield === 0 && Math.abs(PR.banK(c) - 1.2) < 1e-6, "a team-mate's アーマーブレイク marks the foe here, its shield gone");
  { P.dead = false; const sun = (d) => hear(Object.assign({ k: 'sun', v: 0, r: 5, t: 4, q: [1, 0, 0], l: 6, n: 120, e: 300 }, d)); PR.suns.length = 0; sun(); check(PR.suns.length === 1 && !PR.suns[0].own, "a team-mate's サンバースト: on its way here too"); const f1 = foe(5), h0 = f1.hp; f1.shield = 0; const hh = f1.hp; tick(5); check(!PR.suns.length && f1.hp === hh, 'and does no harm of its own here'); void h0;
    sun({ q: [1, 0] }); check(!PR.suns.length, 'one told wrong: not taken'); bout = true; sent.length = 0; const sb = G.abilities.makeSlot('sk_sunburst'); G.abilities.castNow(sb); tick(0.5); check(rites().length === 1 && rites()[0].d.k === 'sun', 'in a bout the other is told of it'); PR.reset(); check(!PR.suns.length, 'all put away'); bout = false; PR.choose('heal'); }
  { const f1 = foe(5), h0 = f1.hp, d0 = f1.dmg, cr = (d, b2) => hear(Object.assign({ k: 'cross', v: 0, r: 6, t: 6, n: 80, e: 300, p: at(5).toArray() }, d)); f1.shield = 0; cr(); check(PR.crosses.length === 1 && !PR.crosses[0].own, "a team-mate's ホーリークロス: it falls here too"); tick(1); check(f1.hp === h0 && Math.abs(f1.dmg / d0 - 0.75) < 1e-6, 'no harm of its own here, and those in it strike weaker here as well'); tick(6.5); check(!PR.crosses.length && f1.dmg === d0, 'gone at its time');
    cr({ r: 40 }); check(!PR.crosses.length, 'one told wrong: not taken'); bout = true; const b0 = G.game.bout; G.game.bout = true; cr({ p: P.pos.toArray() }); tick(0.8); G.game.bout = b0; check(P.temps.has('pr_dim'), 'in a bout you are told of the light you stand in'); PR.reset(); sent.length = 0; PR.choose('cross'); full(); PR.perform(P.skills[1]); tick(0.5); check(rites().length === 1 && rites()[0].d.k === 'cross' && rites()[0].d.e === 300, 'and the other of yours'); PR.reset(); bout = false; PR.choose('heal'); }
  rp.dead = true; sent.length = 0; PR.miracle(P.skills[0], G.abilities.scaleP(P.skills[0]), 1); check(sent.some((m) => m.t === 'rv' && m.to === 1 && m.f === 0.5), '奇跡 gets the one down beside it up');
  G.combat.untemp('ult_miracle'); // (one's own, just done)
  P.dead = true; P.hp = 0; rp.dead = false; let rose = 0; K.rise = (p, hp) => { rose = hp; P.dead = false; }; K.handlers.rv({ t: 'rv', to: 0, n: 'B', i: 1, f: 0.5 }, 1); check(rose === P.stats.maxHp * 0.5, "and a team-mate's gets you up at half"); check(!P.temps.has('ult_miracle'), 'up with no rite heard: nothing more');
  { const mir = { k: 'miracle', r: 25, v: 0.4, t: 12, dm: 0.35, sp: 0.2 }, up = () => K.handlers.rv({ t: 'rv', to: 0, n: 'B', i: 1, f: 0.5 }, 1); P.dead = true; P.hp = 0; hear(mir); check(P.dead && !P.temps.has('ult_miracle'), 'down as it comes: not yet'); tick(0.2); rp.dead = false; up();
    const t = P.temps.get('ult_miracle'); check(!P.dead && !!t && Math.abs(P.stats.dmg - 0.35) < 1e-6 && Math.abs(P.stats.moveSpeed - 0.2) < 1e-6, 'up by it: what it gives is on you as well'); G.combat.untemp('ult_miracle');
    P.dead = true; hear(Object.assign({}, mir, { p: at(40).toArray() })); up(); check(!P.temps.has('ult_miracle'), 'one too far off gives nothing'); }
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
