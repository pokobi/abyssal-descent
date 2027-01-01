'use strict';
// The look of the walkable lobby 降下口 (js/lobby_look.js, G.LobbyLook): its functions are there; the carved shapes are made by the boot's
// warm-up; every station is built; the three kinds of target stand, rock when hit and come back; the lever has its handle; the banners
// follow the difficulties cleared (the extra one with its level); the preview builds the whole place and renders it without an error.
//   node tests/lobby_look_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.eval("window.__warns = []; { const cw = console.warn; console.warn = (...a) => { window.__warns.push(a.map(String).join(' ').slice(0, 300)); cw.apply(console, a); }; } 1");

    // the functions, and the carved shapes made behind the loading screen
    const api = await J(p, `
      const LL = G.LobbyLook || {}, fns = ['build', 'station', 'dummy', 'banners', 'preview', 'lever', 'solids', 'stations', 'attach', 'warm', 'go'];
      const SH = LL._shapes || {}, made = ['stele', 'cuirass', 'dummy_sack', 'bell', 'lantern', 'bracket', 'sandbag'].filter((k) => SH[k]);
      return { missing: fns.filter((f) => typeof LL[f] !== 'function'), made };
    `);
    check(api.missing.length === 0, `G.LobbyLook has its functions (missing: ${api.missing.join(', ') || 'none'})`);
    check(api.made.length === 7, `the boot's warm-up made the carved shapes (${api.made.join(', ')})`);

    // each station built on its own, with something drawn and its lights asked for
    const st = await J(p, `
      const out = {};
      for (const id of ['lift', 'stele', 'armory', 'merit', 'codex', 'range', 'training', 'bell']) {
        const o = G.LobbyLook.station(id); let n = 0; if (o) o.traverse((c) => { if (c.isMesh) n++; });
        out[id] = o ? { meshes: n, lights: (o.userData.lights || []).length, id: o.userData.id } : null;
      }
      return out;
    `);
    for (const id of Object.keys(st)) check(st[id] && st[id].meshes > 0 && st[id].id === id, `station ${id} is built (${st[id] ? st[id].meshes + ' meshes, ' + st[id].lights + ' lights' : 'none'})`);
    check(st.lift && st.lift.lights > 0, 'the lift carries its lights');

    // the targets: height and head as G.Lobby uses them, a hit rocks them, they come back to rest
    const dm = await J(p, `
      const out = {};
      for (const k of ['plain', 'armored', 'weak']) {
        const d = G.LobbyLook.dummy(k), ud = d.userData;
        const r = { h: ud.h, head: ud.head, kind: ud.kind, fns: typeof ud.hit === 'function' && typeof ud.tick === 'function', weak: !!(ud.weak && ud.weakMesh) };
        ud.hit({ x: 0, z: -1 }, 1); let mx = 0; for (let i = 0; i < 30; i++) { ud.tick(1 / 60); mx = Math.max(mx, Math.abs(ud.pivot.rotation.x) + Math.abs(ud.pivot.rotation.z)); }
        for (let i = 0; i < 400; i++) ud.tick(1 / 60);
        r.rock = mx; r.rest = Math.abs(ud.pivot.rotation.x) + Math.abs(ud.pivot.rotation.z);
        out[k] = r;
      }
      return out;
    `);
    for (const k of Object.keys(dm)) {
      const d = dm[k];
      check(d.kind === k && d.fns && Math.abs(d.h - 1.78) < 0.01 && Math.abs(d.head - 1.645) < 0.01, `target ${k}: kind, h ${d.h}, head ${d.head}, hit and tick`);
      check(d.rock > 0.05 && d.rest < 0.01, `target ${k} rocks when hit (${d.rock.toFixed(3)}) and comes back (${d.rest.toFixed(4)})`);
    }
    check(dm.weak && dm.weak.weak && !dm.plain.weak, 'only the weak-point target has its weak point');

    // the lever's handle, ready for G.Lobby to put on and turn
    const lv = await J(p, `const o = G.LobbyLook.lever(), a = o.userData.arm; let n = 0; if (a) a.traverse((c) => { if (c.isMesh) n++; }); return { arm: !!a, n, parent: !!(a && a.parent) };`);
    check(lv.arm && lv.n > 0 && !lv.parent, `the lever has its handle, not yet put on (${lv.n} meshes)`);

    // the whole place in its preview, rendered from every view (in a run, so that the player has his weapons in hand)
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(2500);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); G.game.objective = null; G.game.waves = null; 1"); await sleep(600);
    const pv = await J(p, `
      const s = G.LobbyLook.preview(), w = G.world, st = w.lobbyLookStations || {};
      return { s, stations: Object.keys(st), lights: w.lightSources.length, range: (G.LobbyLook._rangeLights || []).length, solids: G.LobbyLook.solids().length, views: Object.keys(G.LobbyLook.VIEWS) };
    `);
    check(/lobby preview/.test(pv.s), 'the preview builds: ' + pv.s);
    const want = ['stele', 'armory', 'merit', 'codex', 'training', 'bell'];
    check(want.every((id) => pv.stations.includes(id)) && pv.stations.some((k) => /^lever_/.test(k)), `the stations and levers stand in it (${pv.stations.join(', ')})`);
    check(pv.lights >= 12 && pv.range >= 3, `its lights are added (${pv.lights}, ${pv.range} of them in the range)`);
    check(pv.solids >= 10, `solids() gives the footprints for the colliders (${pv.solids})`);
    for (const v of pv.views) { await p.eval(`G.LobbyLook.go('${v}'); 1`); await sleep(250); }
    await sleep(300);

    // the banners: one for each difficulty cleared, the extra one only with a level
    const bn = await J(p, `
      const n = (c) => { const g = G.LobbyLook.banners(c, G.world); return g ? g.userData.cloth.length : -1; };
      return { none: n({}), two: n({ easy: 1, normal: 1 }), hard: n({ hard: 1 }), x3: n({ extra3: 1 }), all: n({ easy: 1, normal: 1, hard: 1, extra3: 1 }), noLv: n({ extra: 1 }), x7: n({ extra7: 1 }), x11: n({ extra11: 1 }), groups: G.world.group.children.filter((c) => c.name === 'lobby_banners').length };
    `);
    // (a harder clear counts every easier difficulty as cleared: hard alone puts up three, extra 3 alone all four)
    check(bn.none === 0 && bn.two === 2 && bn.hard === 3 && bn.x3 === 4 && bn.all === 4 && bn.noLv === 0 && bn.x7 === 5 && bn.x11 === 6, `banners follow the clears (none ${bn.none}, two ${bn.two}, hard only ${bn.hard}, extra 3 only ${bn.x3}, all ${bn.all}, extra without a level ${bn.noLv})`);
    check(bn.groups === 1, `a new set of banners replaces the old (${bn.groups} set)`);

    await sleep(200);
    const warns = await J(p, `return (window.__warns || []).filter((s) => /lobby_look|THREE/.test(s));`);
    check(!warns.length, 'no warnings from the look ' + warns.slice(0, 3).join(' | ').slice(0, 500));
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY LOOK TEST FAILED (${fails.length})` : '\nLOBBY LOOK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
