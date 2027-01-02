'use strict';
// 二輪兵 (js/bike.js): every guardian of a field struck by a swing, a charge, 大跳躍 and 炎波: each lands on it once, however many parts it has.
//   COOP_PORT=n FF=mine,frozen node tests/bike_boss_test.js   (FF: some of the fields; none: all)
const path = require('path'), R0 = path.resolve(__dirname, '..'), { serve, launch, sleep } = require('./coop/cdp');
const PORT = +process.env.COOP_PORT || 10810;
let bad = 0;
(async () => {
  const srv = await serve(path.resolve(R0), PORT), ch = await launch(PORT + 1000); const ck = (ok, t) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + t); }; const t00 = Date.now();
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); globalThis.__dbg = async () => { try { console.log('状態', await p.eval("JSON.stringify([document.readyState, typeof G, window.G && G.game && G.game.state, document.visibilityState, (document.getElementById('loading')||{}).className, (document.getElementById('loading')||{}).innerText, document.scripts.length])"), p.errs.slice(0, 5).join(' | ').slice(0, 1500)); } catch (e) { console.log('dbg', String(e)); } }; await p.until("window.G && G.game && G.game.state === 'title'", 300000); await p.booted(300000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    await p.eval(`window.ABYSS_NOARR = 1; G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume(0); G.game.debug = true; G.ui.clearScreen(); G.save.data.settings.lastClass = G.player.cls = 'rider'; G.game.startRun({ id: 'normal', lv: 0 }, 0);
      window.__k = (k, on) => { const c = G.BIND[k][0]; if (on) { if (!G.input.keys[c]) G.input.pressed[c] = true; G.input.keys[c] = true; } else G.input.keys[c] = false; };
      window.__up = () => { for (const k of Object.keys(G.BIND)) __k(k, 0); G.input.mouse[0] = G.input.mouse[2] = false; };
      window.__st = () => { const P = G.player; return [G.game.state, G.Bike.on() ? P.bike.k : 'off', +G.Bike.core().toFixed(1), P.pos.toArray().map((v) => +v.toFixed(2)), +Math.hypot(P.vel.x, P.vel.z).toFixed(1), P.weapon && P.weapon.def.id, !!P.meleeMode, Math.round(P.hp)]; }; 1`);
    await p.until('!!G.game.run && !!G.world && !G.game.transitioning && !G.game._warming', 300000); await p.running(undefined, 120000);
    const ready = async () => { await p.until('!G.game.transitioning && !G.game._warming', 300000); await sleep(1200); await J("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1 }; return 1;"); };
    await p.eval("window.__sk = (id) => { const s = G.player.skills.find((q) => q && q.id === id); s.cd = 0; G.Classes.state().core = 100; return G.abilities.cast(s); }; { const d0 = G.combat.damageEnemy; window.__hit = []; G.combat.damageEnemy = function (e, a, i) { const r = d0.apply(this, arguments); if (i && i.bike) __hit.push([i.bike, (G.enemies.list.indexOf(e)), Math.round(r || 0)]); return r; }; } 1");
    // guardians of their own fields: one swing, one charge, one leap, by how many of its parts
    for (const f of (process.env.FF || 'backroom,battlefield,castle,catacombs,dusk,fightpit,flooded,foundry,frozen,gate,grave,halls,hamlet,jukai,library,mall,mine,pillars,plant,sanctum,shaft,spire,station').split(',')) {
      await J(`G.Bike.reset(); G.Run.field = () => '${f}'; G.game.enterArea(5, 'boss'); return 1;`); await ready(); await J("const P = G.player; P.pos.copy(G.game.hallSpot(G.world)); P.vel.set(0, 0, 0); G.game.engage(); return 1;"); await p.until('!!G.bosses.active', 30000).catch(() => 0); await sleep(3500); await ready();
      const nm = await J("const b = G.bosses.active; return b ? [b.def && b.def.name, b.parts.filter((q) => q.alive).length, Math.round(b.maxHp)] : null;"); if (!nm) { ck(false, f + ' 守護者が出ない'); continue; } const out = {};
      for (const how of ['swing', 'charge', 'ult']) {
        await J(`const P = G.player, b = G.bosses.active, m = b.main || b.parts[0], c = m.centerPos(), d = ${how === 'swing' ? 1.9 : how === 'charge' ? 5 : 3} + (m.hitW[0] ? m.hitW[0].r : 1); let best = null; for (let a = 0; a < 6.28; a += 0.2) { const x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d, y = G.world.floorBelow(x, c.y + 1, z); if (y > c.y - 6 && G.world.boxFree(x - 0.5, y + 0.1, z - 0.5, x + 0.5, y + 1.9, z + 0.5)) { best = { x, y, z, a }; break; } } if (!best) return 0; P.pos.set(best.x, best.y + 0.02, best.z); P.vel.set(0, 0, 0); P.yaw = best.a; P.pitch = 0; G.Bike.reset(); __sk('sk_ride'); return 1;`); await p.gameFor(0.45);
        await J("const P = G.player, b = G.bosses.active, c = (b.main || b.parts[0]).centerPos(); P.yaw = Math.atan2(P.pos.x - c.x, P.pos.z - c.z); __hit.length = 0; window.__h0 = b.hp; return 1;");
        if (how === 'swing') { await J("G.input.mouse[0] = G.input.mpressed[0] = true; return 1;"); await p.gameFor(0.1); await J('__up(); return 1;'); await p.gameFor(0.4); }
        else if (how === 'charge') { await J("G.input.mouse[2] = true; return 1;"); await p.gameFor(0.2); await J("G.input.mouse[0] = G.input.mpressed[0] = true; return 1;"); await p.gameFor(0.1); await J('__up(); return 1;'); await p.gameFor(0.6); }
        else { await J("__sk('ult_meteorride'); return 1;"); await p.gameFor(0.9); await J("const P = G.player, b = G.bosses.active, c = (b.main || b.parts[0]).centerPos(), e = G.camera.position; P.yaw = Math.atan2(e.x - c.x, e.z - c.z); P.pitch = Math.atan2(c.y - 1.5 - e.y, Math.hypot(c.x - e.x, c.z - e.z)); return 1;"); await p.gameFor(0.1); await J("G.abilities.cast(G.player.skills.find((s) => s && s.id === 'ult_meteorride')); return 1;"); await p.gameFor(1.3); }
        out[how] = await J("return [Math.round(__h0 - G.bosses.active.hp), __hit.slice(0, 14)];");
      }
      console.log('守護者', f, JSON.stringify(nm), JSON.stringify(out)); const once = (k) => out[k][1].filter((h) => h[0] === k && h[2] > 0).length; ck(['swing', 'charge', 'ult'].every((k) => once(k) < 2), `${f}：1回の技で守護者に1回だけ（殴打 ${once('swing')}・突進 ${once('charge')}・大跳躍 ${once('ult')}）`);
    }
    console.log('errs', p.errs.slice(0, 4).join(' | ').slice(0, 900), 'faults', JSON.stringify(await J("return (G.Perf && G.Perf.faults) || G.faults || null;")).slice(0, 500), Math.round((Date.now() - t00) / 1000) + ' s');
  } catch (e) { if (globalThis.__dbg) await __dbg(); ck(false, 'ran to the end: ' + (e.stack || e)); } finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(bad ? bad + ' bad' : 'all good'); process.exit(bad ? 1 : 0);
})();
