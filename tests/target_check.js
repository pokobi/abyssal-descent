'use strict';
// The targets of the hall's range (js/lobby.js) with no page: that what shows on a foe shows on them - each condition's coat and sign; the bar over it with its conditions and what you deal it; what a sight or アーマーブレイク's mark needs to find its body - and
// that one that moves is held by a stun and slowed by cold, and nothing of them is left behind.
//   node tests/target_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const C = G.combat, L = G.Lobby; G.game.time = 100; L.enter({ quiet: true }); G.game.state = 'playing';
  const D = L.dummies(), tick = (d, s) => { for (let i = 0; i < Math.round(s * 60); i++) { G.game.time += 1 / 60; d.update(1 / 60); } };
  check(D.length > 3, `${D.length} targets`); const a = D[0], b = D[1];
  check(D.every((d) => d.model && d.model.group && Array.isArray(d.model.M.all)), 'each has a body a sight can light and a mark can lie on');
  check(!a.model.M.all.some((m) => b.model.M.all.includes(m)), 'its materials are its own');
  check(D.every((d) => { const h = d.hitW.find((q) => q.part === 'head'); return !!h.n; }), 'its head can be lit (神の眼)');
  tick(a, 0.2); tick(b, 0.2); a.hp = a.maxHp = a.last = 1e7;
  a.st = { frozen: 2 }; tick(a, 0.05); check(a._coatK === 'rime', 'frozen: rimed over'); a.st = { poison: 2, poisonStacks: 3 }; tick(a, 0.05); check(a._coatK === 'poison', 'poisoned: blotched'); a.st = { mark: 2 }; tick(a, 0.05); check(a._daub && a._daub.visible && !a._coatK, 'marked: the red cross on it'); a.st = {}; tick(a, 0.05); check(!a._daub.visible, 'and off again');
  const mv = D.find((d) => d.mover); if (mv) { const go = (st) => { mv.st = st; const c = mv.clk; tick(mv, 1); return mv.clk - c; }; const n = go({}), s = go({ slow: 5 }), z = go({ stun: 5 }); check(Math.abs(n - 1) < 0.01 && Math.abs(s - 0.7) < 0.02 && z === 0, `one that moves: ${n.toFixed(2)}, slowed ${s.toFixed(2)}, stunned ${z.toFixed(2)}`); mv.st = {}; }
  G.fx.project = (v, o) => { o.x = 100; o.y = 100; return true; }; a.barLOS = true; P.pos.set(a.pos.x - 8, 0, a.pos.z); a.st = { burn: 3, burnLv: 2 }; a.hp -= 600; a.update(1 / 60); a.barLOS = true; a.drawT = 0; a.update(1 / 60); a.barLOS = true; G.enemies.updateBars();
  check(!!a.bar && a.bar.used && /🔥/.test(a.bar.icons), `its bar: ${a.bar && a.bar.icons}`); check(/毎秒/.test(a.barNote) && a.bar.nt === a.barNote, `  ${a.barNote}`);
  const was = [...D], el = a.bar; L.setRange({ kind: 'armored' }); check(!was.some((d) => d._daub || d.bar) && !el.used && L.dummies().every((d) => !was.includes(d)), 'set up anew: nothing of the old ones left');
  check(L.dummies().every((d) => d.maxShield > 0 && d.model.group), 'the armoured ones too'); L.setRange({ kind: 'weak' }); tick(L.dummies()[0], 0.2); check(L.dummies().every((d) => d.model.group), 'and those with a weak spot'); L.setRange({ kind: 'plain' });
} catch (e) { console.log('FAIL ' + e.stack); bad++; }
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);
