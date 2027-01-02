'use strict';
// 両手撃ち as the others are told of it and see it (js/dualbody.js, js/coop/core.js, js/coop/body.js), with no page: what goes out with a player's own
// state and shots, how much more it is than with one gun, and a team-mate's figure with a gun in each hand from the words that come in.
//   node tests/coop/dual_sync_check.js
const H = require('../headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const K = G.Coop, W = G.weapons, D = G.Dual, DB = G.DualBody;
  P.cls = 'assault'; H.enter(H.area(2, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  const sent = []; K.net = { send: () => {} }; K.send = (m) => sent.push(JSON.parse(JSON.stringify(m))); K.feed = () => {}; K.msg = () => {}; K.live = true; K.role = 'host'; K.id = 0;
  const gun = (a) => W.make(G.WEAPONS.find((d) => d.arch === a && !d.own).id), self = () => { sent.length = 0; K.sendSelf(); return sent[0]; };
  P.weapons.length = 0; P.weapons[0] = gun('smg'); P.wIdx = 0; P.meleeMode = false; W.dirty = true;
  const a = self(); check(D.on() && a.du === '=', 'one gun carried: its twin is told'); const la = JSON.stringify(a).length;
  P.weapons[0].reloading = true; check(self().rl === 1, 'the right one loaded: 1'); D.left().reloading = true; check(self().rl === 3, 'both: 3'); P.weapons[0].reloading = false; check(self().rl === 2, 'the left one: 2'); D.left().reloading = false;
  P.weapons[1] = gun('rifle'); const b = self(); check(b.du === P.weapons[1].def.id + '|', "two guns: the left one's own name"); const lb = JSON.stringify(b).length;
  P.meleeMode = true; check(self().du === undefined, 'a hand weapon out: no second gun'); P.meleeMode = false;
  G.Classes.state().one = true; const c = self(); check(c.du === undefined && !c.rl, 'one gun in both hands: as anyone'); const lc = JSON.stringify(c).length; G.Classes.state().one = false;
  P.cls = 'soldier'; check(self().du === undefined, 'another class: nothing of it'); P.cls = 'assault';
  console.log(`     a word of one's own state: ${lc} bytes with one gun, ${la} with the twin, ${lb} with two kinds`);
  // ---- a team-mate's figure
  const rp = { id: 1, name: 'B', cls: 'assault', pos: P.pos.clone().add(new V3(2, 0, 0)), to: P.pos.clone(), vel: new V3(), yaw: 0, pitch: 0, hp: 50, maxHp: 100, dead: false, gnd: 1, ps: 0, tb: '', sz: 1 }; K.players.clear(); K.players.set(1, rp);
  const word = (m) => K.handlers.p(Object.assign(JSON.parse(JSON.stringify(a)), { i: 1, k: 'assault', x: rp.pos.x, y: rp.pos.y, z: rp.pos.z }, m));
  word({ w: P.weapons[0].def.id, du: '=' }); G.avatar.dress = () => {}; const B = rp.body = K.buildBody('', '#fff', 'assault'); B.root.visible = true; const run = (s) => { for (let i = 0; i < s * 60; i++) { G.game.time += 1 / 60; rp.pos.copy(P.pos); K.animBody(B, rp, 1 / 60); } };
  rp.shT = rp.shL = G.game.time; run(0.6); check(!!B.hold && !!B.hold2 && B.hold2.visible, 'a gun in each hand of it');
  B.root.updateMatrixWorld(true); const tip = (i) => B.root.worldToLocal(DB.tip(B, i, new V3())); rp.shT = G.game.time; run(0.2); const t0 = tip(0), t1 = tip(1); console.log('     muzzles, left and right of the body: ' + [t0, t1].map((v) => v.toArray().map((x) => x.toFixed(2)).join(' ')).join(' / '));
  check(t0.x * t1.x < 0 && t0.z > 0.3 && t1.z > 0.3, 'both barrels ahead, one on each side');
  const shot = (m) => K.handlers.sh(Object.assign({ t: 'sh', i: 1, a: rp.pos.toArray(), b: [rp.pos.x, rp.pos.y, rp.pos.z + 20], snd: '', gi: rp.w }, m), 1);
  rp.shT = rp.shL = -9; shot({ l: 1 }); check(rp.shL === G.game.time && rp.shT === -9, 'a shot of the left: the left hand is thrown'); shot({}); check(rp.shT === G.game.time, 'of the right: the right'); rp.shT = rp.shL = -9; shot({ n: 3, l: 1, hb: 1 }); check(rp.shT > 0 && rp.shL > 0, 'several since the last word, of both hands: both'); rp.shT = rp.shL = -9; shot({ n: 3, l: 1 }); check(rp.shT === -9 && rp.shL > 0, 'several of the left alone: the left only');
  word({ w: P.weapons[0].def.id, du: P.weapons[1].def.id + '|' }); run(0.1); check(B.hold2Arch === 'rifle', 'the left gun changed for another');
  word({ w: P.weapons[0].def.id, du: 'no_such|' }); run(0.1); check(!B.hold2, 'a name that is not known: no gun there, nothing thrown'); word({ w: P.weapons[0].def.id, du: 7 }); run(0.1); check(!B.hold2, 'nor by a word of the wrong kind');
  word({ w: P.weapons[0].def.id, du: '=', rl: 2 }); run(0.5); check(!!B.hold2, 'back again'); word({ w: P.weapons[0].def.id, du: undefined }); run(0.2); check(!B.hold2 && !!B.hold, 'one gun: one gun');
  word({ w: 'm_basic', m: 1, du: '=' }); run(0.2); check(!B.hold2, 'a hand weapon: no gun in the left'); word({ w: P.weapons[0].def.id, du: '=', d: 1 }); run(0.2); check(!B.hold2 || !B.hold2.visible, 'down: none to be seen');
  let nan = false; B.root.traverse((o) => { if (!Number.isFinite(o.quaternion.x + o.position.x)) nan = true; }); check(!nan, 'no joint is lost');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
