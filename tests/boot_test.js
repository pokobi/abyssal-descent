'use strict';
// The whole start, as a player gets it (js/preload.js; every other test leaves it out: cdp.js ABYSS_QUICK). The loading screen tells what is being
// made and never goes back, without an error or a warning; after it the title stands before the hall of descent, the save, the draw of the
// fields and the game's state are as they were. No field is made there: each area makes its own behind its black, all of it, and none in play.
//   node tests/boot_test.js [fields of the areas looked at, default grave,castle,foundry]
process.env.BOOT_FULL = '1';
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9893;

(async () => {
  const fields = (process.argv[2] || 'grave,castle,foundry').split(',');
  // (the graphics step, the second argument: med unless told. On any but the highest fewer lights are lit, and a shader is made for their
  // number - all that the start made was once for the number of the highest)
  const Q = process.argv[3] || 'med';
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    // (what the page says it could not make: preload.js and warmup.js warn, and go on)
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`, `{ const k = 'abyssal_descent_save_v1', d = JSON.parse(localStorage.getItem(k) || '{}'); if (!(d.settings || {}).quality) { d.settings = Object.assign(d.settings || {}, { quality: '${Q}', volume: 0, askTutorial: false }); localStorage.setItem(k, JSON.stringify(d)); } }` + "window.__warn = []; { const w = console.warn; console.warn = function (...a) { if (/^(preload|warm)/.test(String(a[0]))) window.__warn.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 300)); return w.apply(this, a); }; }");
    const seen = new Set(), said = new Set(), pct = []; const t0 = Date.now();
    for (;;) {
      const s = JSON.parse(await p.eval("(() => { const g = (i) => (document.getElementById(i) || {}).textContent || '', l = document.getElementById('loading'); return JSON.stringify([g('ld-pct'), g('ld-text'), g('ld-sub'), !!l && l.classList.contains('done')]); })()").catch(() => '["","","",false]'));
      if (s[1]) seen.add(s[1].replace(/を準備中.*/, '')); if (s[0]) pct.push(parseFloat(s[0])); said.add(s[1] + ' ' + s[2]);
      if (s[3]) break; if (Date.now() - t0 > 400000) throw new Error('the start never ended: ' + s.join(' '));
      await sleep(100);
    }
    console.log(`start ${((Date.now() - t0) / 1000).toFixed(1)}s`, await p.eval('JSON.stringify(G.Load.times)'));
    check(seen.size >= 6, `the loading screen says what is being made (${[...seen].join('、')})`);
    check(pct.every((v, i) => !i || v >= pct[i - 1]) && pct[pct.length - 1] === 100, 'its share only grows, to 100%');
    const names = JSON.parse(await p.eval('JSON.stringify(Object.values(G.Tex.BIOMES).map((b) => b.name).concat(G.ENEMIES.map((e) => e.name), Object.values(G.BOSS_BY_ID).map((b) => b.name)).filter(Boolean))')), told = names.filter((n) => [...said].some((x) => x.includes(n)));
    check(!told.length, 'no place, foe or guardian is named on it ' + told.slice(0, 4).join('、'));
    const ct = JSON.parse(await p.eval('JSON.stringify(G.Load.counts())')); check(ct[0] > 1e6 && ct[1] > 2000 && ct[2] > 100 && ct[3] > 50, 'the counts ran up (points, parts, shaders, sounds: ' + ct.join(', ') + ')');
    const lit = JSON.parse(await p.eval('JSON.stringify([G.LightPool.lights.filter((l) => l.visible).length, G.game.QP[G.save.data.settings.quality].lights, G.save.data.settings.quality])')); check(lit[0] === lit[1] && lit[2] === Q, `the lights of the graphics step (${lit})`);
    check(!p.errs.length, 'no error in the start ' + p.errs.slice(0, 2).join(' / '));
    const warn = JSON.parse(await p.eval('JSON.stringify(window.__warn)')); check(!warn.length, 'nothing it could not make ' + warn.slice(0, 3).join(' / '));
    const st = JSON.parse(await p.eval(`JSON.stringify({ state: G.game.state, stage: G.game.stage, lobby: !!(G.world && G.world.lobby), run: !!G.game.run, warming: !!G.game._warming, blue: !!G.Run._blueGen, foes: G.enemies.list.length, bosses: G.bosses.all().length, bossIds: G.game.bossIds || null, last: (G.save.data.lastFields || []).length,
      kits: G.scene.children.filter((o) => o.name === 'warmKit').length, full: !!G.Load.times.field })`));
    check(!st.full, 'no field made at the start'); check(st.state === 'title' && st.stage === 'title' && st.lobby && !st.run && !st.warming && !st.blue, 'the title, before the hall of descent ' + JSON.stringify(st));
    check(!st.foes && !st.bosses && !st.kits && !st.last, 'nothing of what was made is left standing');
    await p.eval("window.__f0 = G.Run.field; G.game.dev = { god: true, speed: 1 }; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await p.running(null, 90000);
    // (what the start left for later - warmup.js W.later - is all made behind the first black, but for the foes of the fields not come to,
    // the faces of the classes nobody is and the class screen's figures)
    const left = JSON.parse(await p.eval("JSON.stringify(G.Warm.later.left().filter((k) => !/^(foe |face |figure |class screen)/.test(k)).concat(G.Warm.later.left().filter((k) => k === 'face ' + G.player.cls)))")); check(!left.length, 'nothing left to be made in play after the first black ' + left.slice(0, 4).join('、'));
    const owed = (f) => p.eval(`G.Warm.later.left().filter((k) => k.startsWith('foe ') && (G.ENEMY_BY_ID[k.slice(4)].fields || ['${f}']).includes('${f}')).length`);
    await p.eval("window.__pn = () => G.renderer.info.programs.length; setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') { G.game.state = 'playing'; G.ui.clearScreen(); } }, 100); 1");
    for (const f of fields) {
      const n0 = await p.eval(`(() => { G.Run.field = () => '${f}'; G.enemies.clear(); G.ui.clearScreen(); G.game.state = 'playing'; window.__ids = new Set(G.renderer.info.programs.map((x) => x.id)); G.game.enterArea(3, 'combat'); return 1; })()`); void n0; const tb = Date.now();
      await p.until('!G.game._warming', 60000); const ms = Date.now() - tb; const black = await p.eval('(() => { let n = 0; for (const x of G.renderer.info.programs) if (!__ids.has(x.id)) { n++; __ids.add(x.id); } return n; })()');
      await p.eval(`(() => { // (looked at every frame: what it is on may be gone again in a second)
        const seen = new Set(__ids), out = window.__made = [], run = (window.__see = (window.__see || 0) + 1), t0 = performance.now();
        const wears = (x) => { const who = [], look = (root, nm) => root && root.traverse((o) => { for (const m of [].concat(o.material || [])) { const q = G.renderer.properties.get(m); if (who.length < 3 && q && (q.currentProgram === x || (q.programs && [...q.programs.values()].includes(x)))) { const up = []; for (let k = o; k && up.length < 6; k = k.parent) up.push(k.name || k.type); who.push(nm + up.join(' < ') + ' [' + (m.name || m.type) + (m.color ? ' #' + m.color.getHexString() : '') + (o.isInstancedMesh ? ', instanced' : '') + (o.receiveShadow ? '' : ', no shadow on it') + ', ' + o.geometry.type + ' ' + (o.geometry.attributes.position || {}).count + ' at ' + o.matrixWorld.elements.slice(12, 15).map((v) => v.toFixed(1)) + ']'); } } }); look(G.scene, ''); look(G.weapons.vmScene, 'hands: '); return who.join(' ; ') || 'nothing in the scene, ' + JSON.stringify(G.BodyView ? G.BodyView.info() : 0) + ' asked for ' + (window.__asked || []).join(' '); };
        let was = performance.now(); const wait = []; window.__own = window.__own || (() => { const l = []; new PerformanceObserver((e) => { for (const q of e.getEntries()) l.push([q.startTime, q.duration]); }).observe({ type: 'longtask' }); return l; })();
        if (G.BodyView && !G.BodyView.__h) { G.BodyView.__h = 1; window.__asked = []; const f = G.BodyView.gunHTML; G.BodyView.gunHTML = function () { const r = f.apply(this, arguments), k = String(r).split('data-bv="')[1]; if (k && !__asked.includes(k.split('@')[0])) __asked.push(k.split('@')[0]); return r; }; }
        const tick = () => { if (window.__see !== run) return; const t = performance.now(), gap = t - was; was = t;
          for (const q of wait.slice()) { q.gap = Math.max(q.gap, gap); if (q.x.isReady && q.x.isReady()) { wait.splice(wait.indexOf(q), 1); out[q.i] += ' | ready after ' + Math.round(t - q.t) + ' ms, the page itself held up for ' + Math.round(Math.max(0, ...window.__own.filter((k) => k[0] + k[1] > q.t && k[0] < t).map((k) => k[1]))) + ' ms at most, the longest frame ' + Math.round(q.gap) + ' ms'; } }
          for (const x of G.renderer.info.programs) if (!seen.has(x.id)) { seen.add(x.id); wait.push({ x, i: out.length, t, gap }); out.push(((t - t0) / 1000).toFixed(1) + ' s: ' + x.type + ' on ' + wears(x)); } requestAnimationFrame(tick); }; tick(); return 1; })()`);
      await sleep(5000); const made = JSON.parse(await p.eval('JSON.stringify(window.__made)')), apart = (q) => /nothing in the scene/.test(q) && /"left":[1-9]/.test(q) && +((q.match(/held up for (\d+)/) || [])[1] || 1e9) < 50, play = made.filter((q) => !apart(q)).length; /* (a weapon's picture for the page is made in the play on purpose, bodyview.js: its shader on the drivers' own threads, waited for between frames. Let through only when it did not hold the page up. The length of a frame says nothing here: the driver works over what is drawn for some twenty seconds after an area is entered, and now and then a frame waits a second or two for it, whatever is new) */ for (const q of made) console.log('     made in play: ' + q);
      check(await owed(f) === 0, `${f}: its own foes' bodies were made behind its black`); check(play === 0, `${f}: no shader made in play (${play})`); check(ms < 14000, `${f}: its shaders were made behind its black (${black} in ${(ms / 1000).toFixed(1)} s)`);
    }
    // (a page with somewhere to go back to - a room its line was cut from, a picture lost - makes none of it first)
    const again = async (put, what) => {
      await p.eval(`G.game.debug = true; window.__old = 1; ${put}; location.reload(); 1`); await sleep(1500); await p.until('!window.__old && window.G && G.Load && G.Load.done', 240000);
      check(await p.eval('!!G.Load.back && !G.Load.times.field && !G.Load.times.snd'), `${what}: straight back, no field made first`);
    };
    await again("sessionStorage.setItem('abyss_ctxresume.lost', '1')", 'a picture lost');
    // (and if a run is begun all the same while the fields are being made, they stop there and its world is left as it is)
    const cut = JSON.parse(await p.eval(`(async () => {
      const GM = G.game, L = G.Load; L.back = false; window.ABYSS_FIELDS = 1; const w0 = G.world, going = L.fields(); while (G.world === w0) await new Promise((r) => setTimeout(r, 20));
      G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; GM.startRun({ id: 'normal', lv: 0 }, 0); const run = GM.run, w = G.world; await going;
      return JSON.stringify({ run: !!run && GM.run === run, world: G.world === w, state: GM.state, stage: GM.stage }); })()`));
    check(cut.run && cut.world && cut.stage !== 'title', 'a run begun while they are being made is left alone ' + JSON.stringify(cut));
    await again("sessionStorage.setItem('abyss_coop_back', JSON.stringify({ c: 'TEST9', u: Date.now() + 200000, r: 1 }))", 'a room to go back to');
    check(!p.errs.length, 'no error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `BOOT TEST FAILED (${fails.length})` : 'BOOT TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
