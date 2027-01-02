'use strict';
// A whole run as the 突撃兵, from the lift to the clear screen and back into the hall (tests/coop/fullrun.js), both buttons held whenever a foe is near.
//   node tests/dual_run_test.js [runs, default normal] [most minutes of one, default 25]
process.env.RUN_CLS = 'assault';
const { run, runs } = require('./coop/fullrun'), list = process.argv[2] || 'normal';
const HOLD = `(() => { if (window.__dh) return 1; window.__n = [0, 0]; const W = G.weapons, f = W.shoot; W.shoot = function () { __n[G.Dual.side() === 'L' ? 1 : 0]++; return f.apply(this, arguments); };
  window.__dh = setInterval(() => { const P = G.player, I = G.input, near = G.game.state === 'playing' && !P.dead && G.enemies.list.some((e) => e.alive && e.pos.distanceTo(P.pos) < 18); for (const b of [0, 2]) { if (near && !I.mouse[b]) I.mpressed[b] = true; I.mouse[b] = near; } }, 50); return 1; })()`;
const on = [{ name: 'both held', when: () => true, async do(c) { await c.pages[0].eval(HOLD); const r = await c.pages[0].eval('G.player.cls + " " + G.player.weapons.map((w) => w.id)'); c.log('  ' + r); if (!/^assault s_wasp,s_wasp/.test(r)) c.fail('not two guns: ' + r); } },
  { name: 'both fired', when: (a) => a.area >= 3 || (a[0] && a[0].area >= 3) || a >= 3, async do(c) { const r = await c.pages[0].eval('JSON.stringify(__n)'); c.log('  shots right/left ' + r); const n = JSON.parse(r); if (!(n[0] > 20 && n[1] > 20)) c.fail('shots ' + r); } }];
const legs = runs(list, +process.argv[3] || 25); for (const l of legs) l.on = on;
run({ n: 1, legs, tag: 'dual_' + list.replace(/\W+/g, '_') }).then((r) => { console.log(r.bad ? `\nDUAL RUN: ${r.bad} problems` : '\nDUAL RUN: all ok'); process.exit(r.bad ? 1 : 0); }, (e) => { console.log('FAIL ' + e.stack); process.exit(1); });
