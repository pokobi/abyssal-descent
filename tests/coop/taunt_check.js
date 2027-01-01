'use strict';
// 不屈の城塞 in a shared game, with no page: whoever has it up draws the foes near them, over the host, a decoy, a beacon and an unseen player's cover;
// of two who have it the nearer one; beyond its reach all is as before.
//   node tests/coop/taunt_check.js
const H = require('../headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const K = G.Coop, E = G.enemies, C = G.combat, EP = E.Enemy.prototype;
  P.cls = 'heavy'; H.enter(H.area(2, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  K.net = {}; K.send = () => {}; K.relay = () => {}; K.feed = () => {}; K.msg = () => {};
  let got = null; EP.update = function () { got = { to: K.swap ? K.swap.id : 0, r: this.target() }; };
  for (const k of ['installHost', 'installFx']) if (K[k]) K[k]();
  K.live = true; K.role = 'host'; K.id = 0; E.list.length = 0;
  const at = (x) => P.pos.clone().add(new V3(x, 0, 0)), mk = (id, x) => ({ id, name: 'B', pos: at(x), to: at(x), vel: new V3(), dead: false, hp: 50, maxHp: 100, ps: 0, bz: 0, gnd: 1, st: {} });
  const a = mk(1, 12), b = mk(2, 20); K.players.clear(); K.players.set(0, { id: 0 }); K.players.set(1, a); K.players.set(2, b);
  const e = Object.assign(Object.create(EP), { pos: at(2), vel: new V3(), height: 1.8, spotT: 0, aggroM: false, dying: false }), who = () => { got = null; EP.update.call(e, 1 / 60); return got; };
  let w = who(); check(w.to === 0 && !w.r.taunted, 'nobody has it: the nearest');
  a.bz = 1; w = who(); check(w.to === 1 && w.r.taunted && w.r.isPlayer, "a team-mate's, 10 m off: for them, past the host");
  const d = { pos: e.pos.clone(), t: 9, r: 15, got: new Set() }; C.decoys.push(d); w = who(); check(w.to === 1 && w.r.taunted, 'over a decoy'); C.decoys.length = 0;
  const a0 = E.aimAt; E.aimAt = () => ({ pos: e.pos, isPlayer: false }); w = who(); check(w.to === 1 && w.r.taunted && E.tauntAny(e), 'over a beacon'); E.aimAt = a0;
  e.spotT = 3; e._spotBy = 0; w = who(); check(w.to === 1 && w.r.taunted, 'over shots that gave the host away'); e.spotT = 0; e._spotBy = undefined;
  a.ps = 16; w = who(); check(w.to === 1 && !w.r.invisible, 'unseen too'); a.ps = 0;
  P.temps.set('ult_bastion', { t: 9 }); e._cp = undefined; w = who(); check(w.to === 0 && w.r.taunted, 'two have it: the nearer'); P.temps.delete('ult_bastion');
  e.pos.copy(at(-4)); w = who(); check(w.to === 0 && !w.r.taunted && !E.tauntAny(e), 'from 16 m: not drawn');
  a.dead = true; e.pos.copy(at(2)); w = who(); check(w.to === 0, 'nor by one who is down');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
