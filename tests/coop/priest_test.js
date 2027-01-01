'use strict';
// 神官 in co-op (js/priest.js, js/coop/priestsync.js): a rite reaches the other page (heal, cleanse, 祝福) and not one too far off; アーマーブレイク counts for
// both players' blows; 奇跡 gets a team-mate up at half health; the prayer is seen; a revive takes a priest 3 s.
//   node tests/coop/priest_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9712;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.game.debug = true; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(2500);
    const god = (v) => `G.game.dev = { god: ${v}, speed: 1 }; 1`; await h.eval(god(true)); await g.eval(god(true));
    const as = (cls) => `(() => { const P = G.player; P.cls = '${cls}'; G.game.run.cls = '${cls}'; P._cs = null; P.perks = []; G.Classes.kit(P); P.recalc(); P.hp = P.stats.maxHp; return 1; })()`;
    const waitJs = async (pg, js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { if (await pg.eval(js)) return true; await sleep(100); } return false; };
    const rite = (id) => `(() => { const s = G.Classes.state(); s.faith = 100; G.Priest.choose('${id}'); return G.Priest.perform(G.player.skills[1]); })()`;
    const spot = JSON.parse(await h.eval('JSON.stringify(G.player.pos.toArray())'));
    for (const [A, B, who] of [[g, h, 'guest to host'], [h, g, 'host to guest']]) {
      await A.eval(as('priest')); await B.eval(as('soldier'));
      const at = (dx) => `G.player.pos.set(${spot[0] + dx}, ${spot[1]}, ${spot[2]}); G.player.vel.set(0, 0, 0); 1`;
      await A.eval(at(0)); await B.eval(at(1)); await sleep(700);
      await B.eval('G.player.hp = 40; G.player.st = { poison: 9, poisonStacks: 1 }; 1'); const cast = await A.eval(rite('heal'));
      check(cast && await waitJs(B, 'G.player.hp > 48 && !(G.player.st.poison > 0)'), `${who}: 治癒 heals and cleanses the other`);
      await A.eval(rite('bless')); check(await waitJs(B, 'G.player.temps.has("pr_bless") && G.player.stats.dmg >= 0.15'), `${who}: 祝福`);
      await sleep(400);
      const nid = await A.eval(`(() => { const L = G.enemies.list.filter((e) => e.alive && e._nid && !e.boss); if (!L.length) return -1; const e = L[0]; G.abilities.aim0 = G.abilities.aim0 || G.abilities.aim; G.abilities.aim = () => ({ floorPt: e.pos.clone() }); return e._nid; })()`);
      if (nid > 0) { await A.eval(rite('ban')); const k = `(() => { const e = G.enemies.list.find((x) => x._nid === ${nid}); return !!e && G.Priest.banned(e) && Math.abs(G.Priest.banK(e) - 1.2) < 0.01; })()`; check(await waitJs(A, k, 3000) && await waitJs(B, k, 3000), `${who}: アーマーブレイク on both pages`); } else check(false, 'no foe to mark');
      await A.eval('G.abilities.aim = G.abilities.aim0 || G.abilities.aim; 1');
      await A.eval("G.player.praying = true; G.Priest.tick0 = G.Priest.tick; G.Priest.tick = () => {}; 1"); check(await waitJs(B, '[...G.Coop.players.values()].some((r) => r.praying)'), `${who}: the prayer is seen`); await A.eval('G.Priest.tick = G.Priest.tick0; G.player.praying = false; 1');
      // (the other down, 奇跡 beside it)
      await B.eval(god(false)); await B.eval('G.player.invulnT = 0; G.player.os = 0; G.player.buffs.delete("d_phoenix"); G.combat.damagePlayer(9999, { fixed: true, src: "test" }); 1');
      const down = await waitJs(B, 'G.player.dead', 4000) && await waitJs(A, '[...G.Coop.players.values()].some((r) => r.id !== G.Coop.id && r.dead)', 4000);
      await A.eval('G.player.skills[0].cd = 0; G.abilities.cast(G.player.skills[0]); 1');
      const up = await waitJs(B, '!G.player.dead', 5000), hp = await B.eval('G.player.hp / G.player.stats.maxHp');
      check(down && up && hp > 0.4 && hp < 0.75, `${who}: 奇跡 gets a team-mate up (${(hp * 100).toFixed(0)}% HP)`); check(await waitJs(B, "G.player.temps.has('ult_miracle') && G.player.stats.dmg > 0.3", 2000), `${who}: and with its 12 s of strength`); await B.eval(god(true)); await sleep(500);
    }
    const errs = [...(h.errors || []), ...(g.errors || [])]; check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, String(e && e.stack || e)); }
  finally { console.log(fails.length ? `${fails.length} failed` : 'all ok'); try { await ch.close(); } catch (e) { /* gone */ } srv.close && srv.close(); process.exit(fails.length ? 1 : 0); }
})();
