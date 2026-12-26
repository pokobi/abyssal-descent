'use strict';
// What an earlier look round left over, and what a read of the hall's look, the warm-up and the phone's css turned up:
//  tabs   a run is played in one tab at a time (js/tabs.js): with it under way in one, the other's title, stele and lift do not take it up
//         and say so; let go when that page is closed or loaded again. Two tabs keep each other's settings; what one wiped the other does
//         not put back (js/util.js write)
//  reset  the settings alone put back: the graphics step is picked for the machine again (js/autoq.js)
//  guide  the page of the screen's parts another screen took over comes back where it was (js/guide.js)
//  hall   the hall of descent left for a run is gone from memory (js/lobby_look.js LL.leave); a warm-up that fails leaves no samples in the
//         hands or in the area, and the black lifts (js/warmup.js, js/game.js enterArea)
//  ways   what is knocked down into the broken bridge's trough, on to the shaft's arch, on to the station's transformer gets out by itself
//  phone  the menus at 568x320 and 844x390: nothing pressed is off the screen or under another thing; upright, only the note to turn it;
//         the home-screen note (iPhone) starts at its top on a low screen
// Pictures: E:/dev-work/abyssal-descent/out/leftfix/ (LEFTFIX_OUT to change).
//   COOP_PORT=9967 node tests/leftfix_test.js [tabs,reset,guide,hall,ways,phone]     (about 6 minutes in all; one part alone: its name)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9967;
const OUT = process.env.LEFTFIX_OUT || 'E:/dev-work/abyssal-descent/out/leftfix';
const PARTS = (process.argv[2] || 'tabs,reset,guide,hall,ways,phone').split(',');
const URL0 = `http://127.0.0.1:${PORT}/index.html`;
// (area, seed, a spot of the floor one is knocked down to, how one that is out stands)
const WAYS = [
  ['dusk', 6, 4292, [15.5, -1.2, 55.5], 'y > -0.35', 'the broken bridge, west part of the trough'],
  ['dusk', 6, 4292, [49.5, -1.2, 55.5], 'y > -0.35', 'the broken bridge, east part of the trough'],
  ['shaft', 5, 4195, [37.5, 9.6, 39.5], 'y > 10.15 || y < 8.5', 'the arch over the shaft'],
  ['plant', 3, 4001, [69.5, 3.8, 14.5], 'y < 1', 'the transformer'],
];
(async () => {
  try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) { /* no pictures then */ }
  const srv = await serve(ROOT, PORT); let ch = null;
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const shot = async (p, name) => { try { await p.shot(path.join(OUT, name + '.png')); } catch (e) { /* no picture */ } };
  const holds = (p, expr, ms) => p.until(expr, ms || 15000).then(() => true, () => false);
  const size = (p, w, h) => p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const open = async (q, init, w, h) => {
    const p = await ch.page(URL0 + (q || '?pc=1'), init); await size(p, w || 1280, h || 720);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted(360000);
    await quiet(p); return p;
  };
  const quiet = (p) => p.eval("G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.game.debug = true; window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; }; 1");
  const inRun = (p) => holds(p, "G.game.run && !G.game.run.lobby && !G.Lobby.active && !G.game.transitioning && !G.game._warming && !document.getElementById('fade').classList.contains('on')", 90000);
  const inHall = (p) => holds(p, 'G.Lobby.active && !G.game.transitioning && !G.game._warming', 60000);
  const begin = (p, slot) => p.eval(`G.save.data.settings.askTutorial = false; G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, ${slot}); 1`).then(() => inRun(p));
  const cont = "const b = document.getElementById('t-cont'); return b ? { off: b.disabled, t: b.textContent.replace(/\\s+/g, ' ').trim() } : null;";

  const PART = {
    async tabs() {
      const a = await open(); check(await begin(a, 1), 'tab 1: a run begun in record 1');
      check(await a.eval('G.Tabs.mine(1)'), 'tab 1 holds record 1');
      { const n = await a.eval("(async () => { const T = G.Tabs, w = () => new Promise((r) => setTimeout(r, 60)); let bad = 0; for (let i = 0; i < 12; i++) { T.hold(3); await w(); T.free(3); await T.look(); if (T.busy(3)) bad++; await w(); } T.hold(1); await w(); await T.look(); return bad; })()");
        check(n === 0 && await a.eval('G.Tabs.mine(1)'), 'a record this very tab lets go of never reads as another tab\'s (' + n + ' of 12)'); }
      let b = await open();
      check(await holds(b, "!!document.querySelector('#t-cont:disabled')", 8000), 'tab 2: its title offers no way on with that run');
      const t1 = await J(b, cont); check(!!t1 && t1.off && t1.t.includes('別のタブでプレイ中'), 'and says why ' + JSON.stringify(t1));
      await sleep(900); await shot(b, 'tabs_title_busy');
      check((await b.eval('G.game.resumeFromTitle(1)')) === false, 'nor does it go in when asked to');
      await b.eval('G.save.data.settings.askTutorial = false; G.save.data.settings.lobbyAsked = true; G.Lobby.enter({ noAsk: true }); play(); 1'); await inHall(b);
      check((await b.eval('G.Lobby.refreshResume()')) === 0, 'tab 2: the lift does not go on with it either');
      await b.eval("G.Lobby.open('stele'); 1"); await b.frames(3); await sleep(400);
      const st = await J(b, "const r = document.querySelector('#screens .nd-rec.busy'); return r ? { t: r.textContent.replace(/\\s+/g, ' ').trim() } : null;");
      check(!!st && st.t.includes('別のタブ'), 'the stele: the record is there, marked ' + JSON.stringify(st)); await shot(b, 'tabs_stele_busy');
      const raw0 = await b.eval("localStorage.getItem('abyss_run_v1')");
      await b.eval("const g = document.querySelector('#screens .nd-rec.busy [data-go]'); if (g) g.click(); 1"); await sleep(600);
      check(await b.eval("G.Lobby.active && !!localStorage.getItem('abyss_run_v1')") && !!raw0, 'pressed, nothing is taken up and nothing is lost');
      await b.eval('play(); 1');
      // the settings: each tab's own change stays
      await a.eval('G.save.data.settings.fov = 93; G.save.write(); 1'); await b.eval('G.save.data.settings.sens = 1.37; G.save.write(); 1'); await a.eval('G.save.write(); 1');
      const s = await a.eval("JSON.stringify((({ fov, sens }) => ({ fov, sens }))(JSON.parse(localStorage.getItem('abyssal_descent_save_v1')).settings))");
      check(s === '{"fov":93,"sens":1.37}', 'a setting changed in each tab: both kept ' + s);
      await b.close(); b = await open();
      check(await holds(b, "!!document.querySelector('#t-cont:disabled')", 8000), 'tab 2 opened again: still told');
      // the first loaded again: let go, and the second may go on
      await a.send('Page.reload'); await sleep(500); await a.until("window.G && G.game && G.game.state === 'title'", 120000); await a.booted(360000); await quiet(a);
      check(await holds(b, "!!document.querySelector('#t-cont:not(:disabled)')", 10000), 'tab 1 loaded again: tab 2 may go on with the run');
      await b.eval("document.getElementById('t-cont').click(); 1");
      check(await inRun(b) && await b.eval('G.Tabs.mine(1)'), 'tab 2 goes on with it and holds it');
      check(await holds(a, "!!document.querySelector('#t-cont:disabled')", 10000), 'and now tab 1 is told');
      await b.close();
      check(await holds(a, "!!document.querySelector('#t-cont:not(:disabled)')", 10000), 'tab 2 closed: tab 1 may go on');
      // what is wiped in one is not put back by the other
      await a.eval("G.save.mark('items', 'm_axe'); G.save.write(); 1"); b = await open();
      const had = await b.eval("!!(G.save.data.codex.items || {}).m_axe"); await b.eval("G.save.reset('progress'); 1");
      // (what one page writes reaches the other's storage a moment later: a write in that moment is of what it saw)
      await a.until("(JSON.parse(localStorage.getItem('abyssal_descent_save_v1')).wiped | 0) > (G.save.data.wiped | 0)", 5000);
      await a.eval("G.save.mark('items', 'm_spear'); G.save.write(); 1");
      const cx = await a.eval("JSON.stringify(Object.keys((JSON.parse(localStorage.getItem('abyssal_descent_save_v1')).codex || {}).items || {}).filter((k) => k === 'm_axe'))");
      check(had && cx === '[]', 'wiped in tab 2: the next write of tab 1 does not bring the finds back ' + cx);
      check(!a.errs.length && !b.errs.length, 'no page error ' + a.errs.concat(b.errs).slice(0, 3).join(' | '));
      await a.close(); await b.close();
    },

    async reset() {
      const p = await open(); await sleep(500);
      const q0 = await p.eval('JSON.stringify(G.save.data.settings.autoQ || null)');
      await p.eval("G.save.data.settings.autoQ = { st: 0 }; G.save.data.settings.fov = 70; G.save.write(); G.save.reset('settings'); 1");
      await sleep(900); // (the page is loaded again half a second after: the measuring must leave the mark alone till then)
      const q1 = await J(p, "return JSON.parse(localStorage.getItem('abyssal_descent_save_v1')).settings.autoQ || null;");
      check(!!q1 && q1.st === 'wait' && !q1.q, 'the settings alone put back: the mark is a first visit\'s ' + JSON.stringify([q0, q1]));
      await p.send('Page.reload'); await sleep(500); await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted(360000); await sleep(800);
      const q2 = await J(p, 'return G.save.data.settings.autoQ || null;');
      check(!!q2 && !!q2.q, 'and the step is picked again at the start ' + JSON.stringify(q2));
      check(!p.errs.length, 'no page error ' + p.errs.slice(0, 3).join(' | ')); await p.close();
    },

    async guide() {
      const p = await open('?pc=1', 'window.ABYSS_GUIDE_SOFT = 0;');
      await p.eval(`window.ABYSS_GUIDE_SOFT = 0; for (let i = 1; i <= G.game.SLOTS; i++) G.game.clearRun(i); G.save.data.guide = { hall: { done: [], end: true }, seen: {}, quiet: true, fight: true }; G.save.write(); G.Lobby.enter({ noAsk: true }); play(); 1`);
      await inHall(p); await p.eval('play(); 1'); await p.frames(4);
      await p.eval("G.Prompt.stop({ id: 'x1', title: '薬瓶', text: 'HPを回復', el: () => G.ui.flEl }); 1");
      check(await holds(p, "G.Prompt.stopId() === 'x1' && G.game.state === 'modal'", 20000), 'one thing lit: time stands');
      const g1 = await J(p, "return { t: document.getElementById('tu-stop').textContent };");
      await p.eval("G.ui.settings(() => { G.ui.clearScreen(); G.game.state = 'playing'; }); 1"); await p.frames(6);
      const g2 = await J(p, "return { h: G.Prompt.stopId(), on: document.getElementById('tu-stop').classList.contains('on'), iris: document.getElementById('guide-iris').classList.contains('on') };");
      check(!g2.h && !g2.on && !g2.iris, 'another screen over it: it steps back ' + JSON.stringify(g2));
      await p.eval('play(); 1');
      check(await holds(p, "G.Prompt.stopId() === 'x1'", 20000), 'that screen closed: it is up again');
      const g3 = await J(p, "return { t: document.getElementById('tu-stop').textContent, st: G.game.state };");
      check(g1.t === g3.t && g3.st === 'modal', 'the same as it was ' + JSON.stringify([g1, g3]));
      check(!p.errs.length, 'no page error ' + p.errs.slice(0, 3).join(' | ')); await p.close();
    },

    async hall() {
      const p = await open();
      await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.lobbyAsked = true; G.Lobby.enter({ noAsk: true }); play(); 1"); await inHall(p); await p.eval('play(); 1'); await p.gameFor(1.5);
      await p.eval('window.__hall = new WeakRef(G.world); 1');
      await begin(p, 0); await p.eval('G.game.dev = { god: true, speed: 1 }; play(); 1'); await p.gameFor(0.5);
      // (a few things keep the last place they were in till their next use - a sound's place: one area on)
      const on = (n) => p.eval(`(() => { const GM = G.game; G.enemies.clear(); GM.objective = null; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.transitioning = false; GM.enterArea(${n}, 'combat'); return 1; })()`).then(() => inRun(p));
      await on(2); await p.eval('play(); 1'); await p.gameFor(0.5);
      let gone = false; for (let i = 0; i < 6 && !gone; i++) { await p.send('HeapProfiler.collectGarbage'); await sleep(300); gone = await p.eval('__hall.deref() === undefined'); }
      check(gone, 'the hall left for a run: gone from memory in its second area');
      // the anomaly of darkness: the reflections black, not gone (every surface's shader hangs on their being there and on their size)
      const nt = await J(p, `const GM = G.game, R = G.renderer, vs = G.weapons.vmScene, e0 = G.scene.environment, v0 = vs.environment, n0 = R.info.programs.length, to = R.getRenderTarget(); GM.setDarkness(true);
        const e = G.scene.environment, v = vs.environment, same = (x, y) => !!x && x !== y && x.mapping === y.mapping && x.image.width === y.image.width && x.image.height === y.image.height; GM.setDarkness(false);
        return { world: same(e, e0), hands: same(v, v0), back: G.scene.environment === e0 && vs.environment === v0, to: R.getRenderTarget() === to, made: R.info.programs.length - n0 };`);
      check(nt.world && nt.hands && nt.back && nt.to && nt.made === 0, 'the darkness: reflections of the same size in the world and the hands, put back after it ' + JSON.stringify(nt));
      // an area's warm-up that fails: the samples are out of it again
      await p.eval("window.__kit = null; { const k0 = G.Warm.kit, w0 = G.Warm.worldAsync; G.Warm.kit = function () { return (__kit = k0.apply(this, arguments)); }; G.Warm.worldAsync = () => { throw new Error('made to fail'); }; window.__back = () => { G.Warm.kit = k0; G.Warm.worldAsync = w0; return 1; }; } 1");
      const up = await on(3); await p.eval('__back()');
      const kt = await J(p, 'let s = false; if (__kit) for (let o = __kit; o; o = o.parent) if (o === G.scene) s = true; return { kit: !!__kit, inScene: s };');
      check(up && kt.kit && !kt.inScene, 'an area\'s warm-up fails: the black lifts, no samples stand in it ' + JSON.stringify([up, kt]));
      const er = p.errs.filter((e) => !/made to fail/.test(e)); check(!er.length, 'no other page error ' + er.slice(0, 3).join(' | ')); await p.close();
    },

    async ways() {
      const p = await open(); await begin(p, 0);
      for (const [f, area, seed, at, out, name] of WAYS) {
        const r = await J(p, `const GM = G.game, P = G.player; G.Run.field = () => '${f}'; GM.dev = { god: true, speed: 1 }; GM.seed = ${seed}; GM.rng = new G.RNG(${seed}); GM.area = ${area}; GM.stage = 'combat'; GM.transitioning = false; GM.rewardPending = null; GM.objective = null; GM.waves = null;
          const w = G.LevelGen.generate(${area}, ${seed}, { gates: 3, kind: 'combat' }); GM.setWorld(w); G.enemies.clear(); GM.objective = null; GM.waves = null; G.ui.clearScreen(); GM.state = 'playing';
          const you = [w.spawn.x, w.spawn.y, w.spawn.z], y0 = w.floorBelow(${at[0]}, ${at[1]} + 0.6, ${at[2]});
          const st = () => { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.pos.set(you[0], you[1] + 0.02, you[2]); P.vel.set(0, 0, 0); P.hp = P.stats.maxHp; P.dead = false; P.st = {}; GM.step(1 / 60, 1); };
          st(); const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, ${area}, new P.pos.constructor(${at[0]}, y0 + 0.02, ${at[2]}), { noLoot: true, packChild: true }); if (!e) return { no: 1 };
          e.pos.set(${at[0]}, y0 + 0.02, ${at[2]}); e.state = 'chase'; e.stateT = 0; e.aware = true; e.atkCd = 1e9; let i = 0, ok = false;
          for (; i < 45 * 60 && !ok; i++) { e.atkCd = 1e9; st(); const y = e.pos.y; if (!e.alive) break; ok = (${out}) && e.grounded !== false; }
          return { y0: +y0.toFixed(2), t: +(i / 60).toFixed(1), ok, p: e.pos.toArray().map((v) => +v.toFixed(1)) };`);
        check(!r.no && Math.abs(r.y0 - at[1]) < 0.35 && r.ok, `${f}: ${name} - knocked down there, it gets out (${JSON.stringify(r)})`);
        // (seen from a little way off, over the spot)
        await p.eval(`(() => { const GM = G.game, P = G.player; G.enemies.clear(); let b = null; for (let i = 0; i < 16; i++) for (const d of [6, 8, 10]) { const a = i * Math.PI / 8, x = ${at[0]} + Math.cos(a) * d, z = ${at[2]} + Math.sin(a) * d, y = G.world.floorBelow(x, ${at[1]} + 4.5, z);
          if (y > ${at[1]} - 0.2 && G.world.boxFree(x - 0.4, y + 0.1, z - 0.4, x + 0.4, y + 1.7, z + 0.4) && G.world.los(new P.pos.constructor(x, y + 1.6, z), new P.pos.constructor(${at[0]}, ${at[1]} + 0.6, ${at[2]})) && (!b || y > b[1])) b = [x, y, z]; }
          if (!b) return 0; P.pos.set(b[0], b[1] + 0.02, b[2]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(b[0] - ${at[0]}, b[2] - ${at[2]}); P.pitch = Math.atan2(${at[1]} - b[1] - 1.6, Math.hypot(b[0] - ${at[0]}, b[2] - ${at[2]})); GM.state = 'playing'; return 1; })()`);
        await sleep(900); await shot(p, `ways_${f}_${Math.round(at[0])}`);
      }
      check(!p.errs.length, 'no page error ' + p.errs.slice(0, 3).join(' | ')); await p.close();
    },

    async phone() {
      // the home-screen note, on a screen lower than it is
      { const ip = await ch.page('about:blank'); await size(ip, 568, 232);
        await ip.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1' });
        await ip.send('Page.navigate', { url: URL0 }); await ip.until("!!document.getElementById('m-hometip')", 120000); await sleep(500);
        const h = await J(ip, "const t = document.getElementById('m-hometip'); t.scrollTop = 0; const r = t.querySelector('.ht-box').getBoundingClientRect(); t.scrollTop = 1e4; const e = t.querySelector('.ht-later').getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), end: Math.round(e.bottom), H: innerHeight };");
        check(h.top >= 0 && h.end <= h.H, 'an iPhone\'s low screen: the home-screen note from its top to its last button ' + JSON.stringify(h)); await ip.close(); }
      const p = await open('?mobile=1', null, 844, 390);
      await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      // every button and field shown: on the screen (or in what scrolls to it), nothing else over its middle; no plate wider than its place
      await p.eval(`window.audit = () => { const W = innerWidth, H = innerHeight, bad = [], L = [...document.querySelectorAll('#screens button, #screens select, #screens input, #screens .choice, #screens .card')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'));
          const nm = (e) => (e.id || e.className || e.tagName) + ':' + (e.textContent || '').trim().slice(0, 12);
          const scr = (e) => { for (let q = e.parentElement; q && q.id !== 'app'; q = q.parentElement) { const o = getComputedStyle(q); if ((/auto|scroll/.test(o.overflowY) && q.scrollHeight > q.clientHeight + 1) || (/auto|scroll/.test(o.overflowX) && q.scrollWidth > q.clientWidth + 1)) return q; } return null; };
          for (const e of L) { const s = scr(e); if (s) e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
            const pg = e.closest('.sp-pg'), g = pg && pg.getBoundingClientRect(); if (g && (x < g.left || x > g.right || y < g.top || y > g.bottom)) continue; // (on another page of a phone's list: a flick away)
            if (r.left < -1 || r.right > W + 1 || r.top < -1 && !s || r.bottom > H + 1 && !s) { bad.push('off ' + nm(e) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); continue; }
            if (e.disabled || getComputedStyle(e).pointerEvents === 'none') continue; const h = document.elementFromPoint(x, y); if (!h || !(h === e || e.contains(h) || h.contains(e) && !h.matches('button') || h.closest('label') && h.closest('label').contains(e))) bad.push('under ' + nm(e) + ' < ' + (h ? nm(h) : 'nothing')); }
          for (const e of document.querySelectorAll('#screens .panel, #screens .title-wrap, #screens .codex, #screens .cls-wrap, #screens .nu-stage, #screens .nu-scr')) if ((!e.closest('.nu') || /auto|scroll/.test(getComputedStyle(e).overflowX)) && e.scrollWidth > e.clientWidth + 2) bad.push('wide ' + nm(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
          return { n: L.length, bad: [...new Set(bad)].slice(0, 12) }; }; 1`);
      await begin(p, 1); await p.eval('G.game.saveRun(G.game.area, G.game.stage); G.game.dev = { god: true, speed: 1 }; 1');
      const MENUS = [
        ['pause', "G.game.state = 'paused'; G.ui.pause();"], ['settings', "G.game.state = 'modal'; G.ui.settings(() => {});"], ['help', "G.game.state = 'modal'; G.ui.help(() => {});"], ['codex', "G.game.state = 'modal'; G.codex.open(() => {});"],
      ];
      const HALL = [['stele', "G.Lobby.open('stele');"], ['class', "G.Lobby.open('armory');"], ['merits', "G.Lobby.open('merit');"]];
      const see = async (list) => {
        for (const [w, h] of [[568, 320], [844, 390]]) {
          await size(p, w, h); await sleep(400); await p.eval('window.__mobile.layout(); 1'); await sleep(300);
          for (const [id, how] of list) {
            await p.eval(`play(); ${how} 1`); await p.frames(3); await sleep(500); await shot(p, `phone_${w}_${id}`);
            const a = await J(p, 'return audit();'); check(a.n > 0 && !a.bad.length, `${w}x${h} ${id}: ${a.n} things to press, all of them within reach ${a.bad.length ? JSON.stringify(a.bad) : ''}`);
          }
        }
      };
      await see(MENUS);
      await p.eval("play(); G.save.data.settings.lobbyAsked = true; G.Lobby.enter({ noAsk: true }); 1"); await inHall(p); await see(HALL);
      await p.eval('G.ui.clearScreen(); G.game.toTitle(); 1'); await holds(p, "G.game.state === 'title' && !!document.getElementById('t-enter')", 30000);
      await see([['title', "G.game.state = 'title'; G.ui.title();"]]);
      // held upright: the note to turn it lies over all of it
      await size(p, 320, 568); await sleep(600); await p.eval('window.__mobile.layout(); 1'); await sleep(300); await shot(p, 'phone_upright');
      const up = await J(p, "const r = document.getElementById('m-rotate'), b = r.firstElementChild.getBoundingClientRect(); return { on: r.classList.contains('on'), top: document.elementFromPoint(innerWidth / 2, innerHeight / 2) && r.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2)), in: b.left >= 0 && b.right <= innerWidth };");
      check(up.on && up.top && up.in, 'held upright: only the note to turn it ' + JSON.stringify(up));
      check(!p.errs.length, 'no page error ' + p.errs.slice(0, 3).join(' | ')); await p.close();
    },
  };
  try {
    for (const k of PARTS) {
      if (!PART[k]) { check(false, 'no part named ' + k); continue; }
      // (each part in a browser of its own: a save of its own, and what one leaves open does not reach the next)
      console.log(`-- ${k}`); ch = await launch(PORT + 1000);
      try { await PART[k](); } catch (e) { check(false, `${k} stopped: ` + (e.stack || e)); } finally { await ch.close(); ch = null; await sleep(500); }
    }
  } catch (e) { check(false, 'the test stopped: ' + (e.stack || e)); } finally { if (ch) await ch.close(); srv.close(); }
  console.log(fails.length ? `LEFTFIX TEST FAILED (${fails.length})` : 'LEFTFIX TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
