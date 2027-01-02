'use strict';
// 両手撃ち: nothing is left behind by changing guns. Loaded and changed over fifty times, and fifty other guns taken up: what hangs in the hands'
// own scene is no more than it was (js/dualview.js). With no page.
//   node tests/dual_leak_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P; let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const W = G.weapons, D = G.Dual; P.cls = 'assault'; H.enter(H.area(2, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  let cur = null; W.getModel = () => cur; W.equip = () => { if (cur) cur.group.removeFromParent(); cur = W.buildGun(P.weapon.def, P.weapon.atts, true); W.vmRoot.add(cur.group); P.weapon.reloading = false; };   // (as weapons.js has it: built anew at each change)
  const gun = (a) => W.make(G.WEAPONS.find((d) => d.arch === a && !d.own).id), count = () => { let n = 0; W.vmRoot.traverse(() => n++); return n; };
  const run = (s) => { for (let i = 0; i < s * 30; i++) { G.game.time += 1 / 30; G.Dual.tick(1 / 30); W.update(1 / 30); W.animate(1 / 30, W.stats(P.weapon)); G.DualView.frame(1 / 30); } };
  const set = (a, b) => { P.weapons.length = 0; P.weapons.push(gun(a), gun(b)); P.wIdx = 0; P.meleeMode = false; W.equip(true); run(0.3); };
  const load = () => { let seen = 0; for (const w of P.weapons) w.mag = 0; for (let i = 0; i < 40 && seen < 2; i++) { run(0.1); seen = Math.max(seen, ['R', 'L'].filter((n) => G.DualView.sides[n].M && G.DualView.sides[n].M.dvMags).length); } return seen; };
  set('smg', 'rifle'); check(D.on() && G.DualView.on(), 'two guns up'); let seen = load(); check(seen >= 1, 'a reload makes the magazine that falls and the next (' + seen + ')');
  const turn = () => { W.switchTo(P.wIdx ? 0 : 1); run(0.5); load(); }; for (let i = 0; i < 4; i++) turn(); const a = count(); for (let i = 0; i < 50; i++) turn(); const b = count();
  check(b <= a * 1.25 + 4, `fifty changes with a reload before each: ${a} -> ${b} things in the hands' scene`);
  const K = ['smg', 'rifle', 'pistol', 'shotgun', 'lmg', 'sniper', 'rocket']; const go = (i) => { set(K[i % 7], K[(i + 3) % 7]); load(); }; for (let i = 0; i < 7; i++) go(i); let c = 0, d = 0; for (let i = 0; i < 7; i++) { go(i); c = Math.max(c, count()); } for (let i = 0; i < 50; i++) { go(i); if (i >= 43) d = Math.max(d, count()); }
  check(d <= c * 1.25 + 4, `fifty pairs of other guns: ${c} -> ${d}`);
} catch (e) { check(false, e.stack); }
console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0);
