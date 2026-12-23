'use strict';
// A foe on foot comes to you from where the grid of the routes says little of the ground, solo, the game stepped by hand, silent:
//  hamlet   on a stair half a cell wide along a house's wall: down the stair, not at the wall between it and the nearest cell
//  dusk     behind a parapet, in a cell the routes leave out: along it and out
//  pillars  over the crack between two of the sky pillars, near the void (js/world.js CRACK)
//  flooded  a narrow one along the wall walk and round its corner, not off it (js/world.js cornerDrop)
//  frozen, castle   from all round, put down on the floor or up on something low: every one comes
//   node tests/foewalk_test.js        (about 1.5 minutes)
const path = require('path');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9929;
const CASES = [
  ['hamlet', 5137, 'skeleton_normal', [52.5, 1, 21.5], [67.5, 0, 25.5], 14],
  ['dusk', 5137, 'skeleton_normal', [49.8, 0, 57.5], [41.5, 0, 62.5], 10],
  ['pillars', 5137, 'spider_normal', [6.5, 2.5, 39.8], [24.5, 1.5, 33.5], 14],
  ['flooded', 5100, 'imp_normal', [7.1, -0.3, 21.4], [32.5, -1.6, 17.5], 30]];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    const enter = async (f, seed) => {
      await p.eval(`(() => { const GM = G.game; G.Run.field = () => '${f}'; GM.seed = ${seed}; GM.area = 2; GM.transitioning = false; GM.rewardPending = null; G.enemies.clear(); G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(3, 'combat'); return 1; })()`);
      await p.until("G.world && G.game.stage === 'combat' && G.game.area === 3 && !G.game.transitioning && !G.game._warming", 120000);
      await p.eval(`(() => { const GM = G.game, P = G.player; G.enemies.clear(); GM.objective = null; GM.waves = null;
        window.__st = (you) => { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.pos.set(you[0], you[1] + 0.02, you[2]); P.vel.set(0, 0, 0); P.hp = P.stats.maxHp; P.dead = false; P.st = {}; GM.step(1 / 60, 1); };
        window.__put = (id, s) => { const e = G.enemies.spawn(G.ENEMY_BY_ID[id], 3, new P.pos.constructor(s[0], s[1] + 0.02, s[2]), { noLoot: true, packChild: true }); if (!e) return null; e.pos.set(s[0], s[1] + 0.02, s[2]); e.state = 'chase'; e.stateT = 0; e.aware = true; e.atkCd = 1e9; return e; }; return 1; })()`);
    };
    for (const [f, seed, id, s, you, most] of CASES) {
      await enter(f, seed);
      const r = JSON.parse(await p.eval(`(() => { const e = __put('${id}', ${JSON.stringify(s)}), y = ${JSON.stringify(you)}; if (!e) return '{"no":1}'; let i = 0;
        for (; i < ${most * 60}; i++) { e.atkCd = 1e9; __st(y); if (!e.alive || Math.hypot(e.pos.x - y[0], e.pos.z - y[2]) < 4) break; }
        return JSON.stringify({ t: +(i / 60).toFixed(1), p: e.pos.toArray().map((v) => +v.toFixed(1)), alive: e.alive }); })()`));
      check(!r.no && r.alive && r.t < most, `${f}: ${id} comes to you (${JSON.stringify(r)}, ${most} s at the most)`);
    }
    for (const f of ['frozen', 'castle']) {
      await enter(f, 5100);
      const r = JSON.parse(await p.eval(`(() => {
        const w = G.world, E = G.enemies, rng = new G.RNG(900), reach = (x, z, k) => !w.reachMask || w.reachMask[k], c = w.randomOpenCell(rng, reach), you = [c.x, c.y, c.z], L = [], IDS = ['imp_normal', 'skeleton_normal', 'hound_normal', 'spider_normal'];
        for (let t = 0; t < 4000 && L.length < 14; t++) {
          const a = rng.next() * 6.283, d = 7 + rng.next() * 16, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (x < 2 || z < 2 || x > w.W - 2 || z > w.D - 2) continue;
          const y = w.floorBelow(x, c.y + 1.9, z), up = y - c.y, i = w.navIdx(x, z, y + 0.1); if (!(y > -50) || i < 0 || (w.reachMask && !w.reachMask[i] && !w.nb[i]) || (L.length % 2 && t < 2000 && !(up > 0.25 && up < 1.9)) || !w.boxFree(x - 0.4, y + 0.06, z - 0.4, x + 0.4, y + 1.6, z + 0.4)) continue;
          const e = __put(IDS[L.length % 4], [x, y, z]); if (e) L.push({ e, s: [x, y, z], ok: false });
        }
        for (let i = 0; i < 1800 && L.some((o) => !o.ok); i++) { for (const o of L) { o.e.atkCd = 1e9; if (!o.ok && (!o.e.alive || o.e.hasLOS || Math.hypot(o.e.pos.x - you[0], o.e.pos.z - you[2]) < 4.5)) o.ok = true; } __st(you); }
        return JSON.stringify({ n: L.length, no: L.filter((o) => !o.ok).map((o) => [o.e.def.id, o.s.map((v) => +v.toFixed(1)), o.e.pos.toArray().map((v) => +v.toFixed(1))]) }); })()`));
      check(r.n >= 8 && !r.no.length, `${f}: ${r.n} from all round, every one comes in sight of you (${JSON.stringify(r.no)})`);
    }
    check(!p.errs.length, 'no page error ' + p.errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'the test stopped: ' + (e.stack || e)); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `FOEWALK TEST FAILED (${fails.length})` : 'FOEWALK TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
