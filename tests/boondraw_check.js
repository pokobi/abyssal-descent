// The draw of the boons with no page (js/game.js GM.rollBuffs): a skill's own boons no more than one to a screen and not much more than a
// third of the screens, a trainer's choice made of them alone, and the shop's shelf with one of them at the most beside the trainer's.
//   node tests/boondraw_check.js
'use strict';
const H = require('./headless/game.js'), { G, P } = H, GM = G.game; let bad = 0;
const check = (ok, t) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + t); };
G.Run.set('extra', 7); GM.run = GM.run || {}; GM.area = 10;
const C = G.Classes.of('soldier'); P.cls = 'soldier'; P.buffs = new Map(); P.skills = [C.ult, C.skill, 'sk_rail', 'fireball', 'barrier'].map((x) => G.abilities.makeSlot(x)); P.recalc();
let n = 0, one = 0, two = 0, short = 0, dup = 0; for (let i = 0; i < 1500; i++) { const o = GM.rollBuffs(3, i % 5 === 0), k = o.filter((b) => b.skill).length; n++; if (k) one++; if (k > 1) two++; if (o.length !== 3) short++; if (new Set(o).size !== o.length) dup++; }
check(two === 0, 'never two of them on a screen'); check(short === 0 && dup === 0, 'three different cards every time'); check(one / n > 0.45 && one / n < 0.68, `with five skills held, on ${Math.round(one / n * 100)}% of the screens`);
{ const o = GM.rollBuffs(3, false, (b) => !!b.skill); check(o.length === 3 && o.every((b) => b.skill), 'a choice of nothing but them is still one of three'); }
{ let m = 0; for (let i = 0; i < 300; i++) { const used = new Set(); let k = 0; const r = new G.RNG(i + 1); for (let j = 0; j < 4; j++) { const b = GM.pickOffer('buff', used, r); if (!b) continue; used.add(b.id); if (b.skill) k++; } if (k > 1) m++; } check(m === 0, "the shop's shelf: one at the most"); }
console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
