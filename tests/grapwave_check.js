'use strict';
// グラップル衝撃 (data_buffs.js g_wave): a wave as the hook takes hold and another as it lets go - of a wall, and of a foe drawn in. No page.
//   node tests/grapwave_check.js
const H = require('./headless/game.js');
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
try {
  const G = H.G || global.window.G; H.enter(H.area(3, 'combat', H.keys[0], 11)); const P = G.player, C = G.combat, gr = P.grapple, V = G.U.V;
  let waves = 0; const ex = C.explode; C.explode = (p, r) => { if (r === 5) waves++; };
  P.buffs.set('g_wave', 1); P.recalc(); G.game.state = 'playing'; P.dead = false;
  const e = { alive: true, pos: P.pos.clone().add(V(0, 0, 6)), centerPos() { return this.pos.clone(); }, haul() {} };
  const reel = () => { waves = 0; gr.state = 'reelEnemy'; gr.enemy = e; gr.t = 0; e.alive = true; gr.hook.copy(e.pos); };
  reel(); for (let i = 0; i < 60 && gr.state === 'reelEnemy'; i++) P.updateGrapple(1 / 60); check(waves === 1 && gr.state !== 'reelEnemy', `a foe drawn in and let go: one wave (${waves})`);
  for (let i = 0; i < 30; i++) P.updateGrapple(1 / 60); check(waves === 1, `and no more after it (${waves})`);
  reel(); e.alive = false; P.updateGrapple(1 / 60); check(waves === 1, `the foe felled on the way: one wave (${waves})`);
  reel(); P.detachGrapple(false); check(waves === 1, `cut short: one wave (${waves})`);
  waves = 0; gr.state = 'attached'; gr.enemy = null; P.detachGrapple(false); check(waves === 1, `let go of a wall: one wave (${waves})`);
  waves = 0; gr.state = 'firing'; P.detachGrapple(false); check(waves === 0, 'one that took hold of nothing: none');
  P.dead = true; reel(); gr.t = 1; P.updateGrapple(1 / 60); check(waves === 0, 'the dead make none'); P.dead = false; C.explode = ex;
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
