'use strict';
// js/coop/engsync.js with no page: one page of a shared game, its messages caught and handed in by hand. What one builds is told, and told again for
// whoever comes in later; what is heard stands here as a picture of it, takes blows for its builder, helps this page's player and goes with its builder.
//   node tests/coop/engineer_sync_check.js
const H = require('../headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const K = G.Coop, EN = G.Engineer;
  P.cls = 'engineer'; H.enter(H.area(2, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun(); EN.hud = () => {}; G.EngFx = null;
  const sent = [], relayed = []; K.net = {}; K.send = (m, to) => { sent.push([m, to]); }; K.relay = (m) => relayed.push(m); K.feed = () => {}; K.msg = () => {};
  try { K.installFx(); } catch (e) { console.log('FAIL installFx ' + e.stack.split('\n').slice(0, 3).join(' | ')); bad++; }
  K.live = true; K.role = 'host'; K.id = 0; let bout = false; K.boutOn = () => bout; K.boutIn = () => true;
  const at = (dx, dz) => P.pos.clone().add(new V3(dx, 0, dz || 0)), rp = { id: 1, name: 'B', cls: 'engineer', pos: at(2), to: at(2), dead: false, first: 0, hp: 50, maxHp: 100 }; K.players.clear(); K.players.set(0, { id: 0 }); K.players.set(1, rp);
  G.enemies.list.length = 0;
  const tick = (s) => { for (let i = 0; i < s * 60; i++) { G.game.time += 1 / 60; EN.tick(1 / 60); } }, of = (k) => sent.filter(([m]) => m.t === 'eng' && m.k === k), arr = (v) => v.toArray(), theirs = () => EN.list.filter((m) => !m.own);
  const wasp = { id: P.weapons[0].id, a: {} };
  EN.land({ k: 'gun', p: arr(at(0, 3)), y: 0, l: 0, c: 40, g: wasp }); const g = EN.list[0];
  check(of('add').length === 1 && of('add')[0][0].r.g.id === wasp.id && JSON.parse(JSON.stringify(of('add')[0][0])).r.h === g.max, 'a machine set down is told, with its gun');
  tick(0.5); sent.length = 0; tick(3.2); check(of('all').length >= 1 && of('all')[0][0].l.length === 1, 'all of them are told again every 3 s');
  sent.length = 0; EN.upgrade(g, true); check(of('up').length === 1 && of('up')[0][0].r.up === 1, 'one made better is told');
  const hear = (m, from) => K.handlers.eng(JSON.parse(JSON.stringify(Object.assign({ t: 'eng', i: 1, a: G.game.area }, m))), from === undefined ? 1 : from);
  const row = (id, k, p, n, o) => Object.assign({ id, k, p: arr(p), y: 0, up: 0, c: 0, h: 150, m: 150, n: n || {} }, o);
  hear({ k: 'add', r: row(1, 'supply', at(1), { r: 6, rel: 0.2, cd: 0.15 }) }); tick(0.1);
  check(theirs().length === 1 && theirs()[0].who === 1 && P.temps.has('en_supply') && relayed.length === 1, "a team-mate's 補給機 stands here, helps here and is passed on");
  hear({ k: 'add', r: row(2, 'gun', at(-3), {}, { g: { id: 'no_such', a: {} } }) }); hear({ k: 'add', r: row(3, 'cannon', at(-3)) }); hear({ k: 'add', r: row(4, 'jump', at(-3)), a: 99 }); check(theirs().length === 1, 'one told wrong, or of another area: not taken');
  const s = theirs()[0]; sent.length = 0; EN.hurt(s, 30); EN.hurt(s, 12); tick(0.3); const hu = of('hurt'); check(hu.length === 1 && hu[0][1] === 1 && hu[0][0].o === 1 && hu[0][0].id === 1 && hu[0][0].v === 42 && s.hp === 150, 'what a foe does to it is told to its builder, as one');
  hear({ k: 'st', l: [[1, 90]] }); check(s.hp === 90, 'what it has left is as its builder says');
  sent.length = 0; EN.mend(s, 0.15); check(of('mend').length === 1 && of('mend')[0][1] === 1, 'put right with a wrench: told to its builder');
  const h0 = g.hp; hear({ k: 'hurt', o: 0, id: g.id, v: 20 }); check(Math.abs(g.hp - h0 + 20) < 0.01, "the other page's word wears yours down");
  hear({ k: 'hurt', o: 0, id: 999, v: 20 }); hear({ k: 'hurt', o: 0, id: g.id, v: 'x' }); check(Math.abs(g.hp - h0 + 20) < 0.01, 'a word of one that is not there, or no number: nothing');
  hear({ k: 'all', l: [row(5, 'wall', at(0, -4), {}, { l: 4, h: 300, m: 300 })] }); check(theirs().length === 1 && theirs()[0].k === 'wall', 'the whole list sets it right: gone ones go, missing ones come');
  const w = theirs()[0]; check(!!EN.shield(at(0, -7).setY(P.pos.y + 1), at(0, -1).setY(P.pos.y + 1), false), "a team-mate's wall stops what comes at you");
  hear({ k: 'add', r: row(6, 'gun', at(4), {}, { g: wasp }) }); const q = theirs().find((m) => m.k === 'gun'); hear({ k: 'st', l: [[6, 150, P.pos.x + 5, P.pos.y, P.pos.z, 1, 0.2]] }); tick(1.2); check(Math.abs(q.pos.x - P.pos.x - 5) < 0.1 && Math.abs(q.ay - 1) < 0.05, 'a walking one goes where it is said to be');
  hear({ k: 'shot', id: 6, d: [0, 0, -1] }); hear({ k: 'rel', id: 6, v: 1 }); hear({ k: 'hop', id: 6, p: arr(at(6)), v: 0.4, h: 1 }); tick(0.6); check(Math.abs(q.pos.x - P.pos.x - 6) < 0.1 && !q.hop, 'shot, reload and spring are heard');
  K.role = 'guest'; sent.length = 0; EN.hurt(w, 10); tick(0.3); check(!of('hurt').length, 'a guest does not say what foes do to it'); EN.hurt(w, 10, true); tick(0.3); check(of('hurt').length === 1, 'but does say what its own wall-side blow took'); K.role = 'host';
  bout = true; tick(0.1); check(q.foe && w.foe && !EN.shield(at(0, -7).setY(P.pos.y + 1), at(0, -1).setY(P.pos.y + 1), false), "in a bout the other's machines are foes"); bout = false; tick(0.1);
  rp.inHall = true; if (K.samePlace) { tick(0.1); check(!theirs().length, 'they go with a builder who goes elsewhere'); } rp.inHall = false;
  hear({ k: 'add', r: row(7, 'jump', at(3), { h: 4 }) }); K.players.delete(1); tick(0.1); check(!theirs().length && EN.list.length === 1, 'and with one who leaves');
  for (let i = 0; i < 3; i++) { EN.recover(EN.list[0]); if (!EN.list.length) break; } sent.length = 0; K.players.set(1, rp); EN.land({ k: 'gun', p: arr(at(0, 3)), y: 0, l: 0, c: 40, g: wasp }); EN.recover(EN.list[0]); check(of('del').length === 1 && of('del')[0][0].w === 'take', 'one taken up is told');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
