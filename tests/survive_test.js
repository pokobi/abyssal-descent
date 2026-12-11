'use strict';
// The big clock of a survival fight (js/survclock.js, js/game.js setupObjective 'survive' / waveCue, js/audio.js A.survive):
//  1. a survival fight shows the clock under the compass: the seconds left, a heading, a bar; made once, the same element all along;
//  2. it counts down a second for each second of the game's time; the bar runs down with it;
//  3. its start: the heading 生き延びろ and its own cue (not the bell of the other fights);
//  4. time held (the game's own clock stopped, a pause): the clock and the number stand still;
//  5. the last ten seconds: a beat (b0 / b1) and a tick each second, harder from three; dull red from five;
//  6. a fight's state brought back from a save mid-way (midsave.js): the time left as saved;
//  7. the end: 生き延びた a moment, then the clock goes; no clock in a fight of another kind, nor in an area come back to cleared;
//  8. no errors.
//   node tests/survive_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9862;

// (an objective of the kind asked for, set up as the area's own would be: the draw of its kind taken, then the kind put in its place)
const PAGE = `
window.T = {
  setup(kind) {
    const GM = G.game; G.enemies.clear(); GM.areaCleared = false; GM.clearSweep = false;
    const r = GM.arng, w = r.weighted;
    r.weighted = function (a) { if (!(Array.isArray(a) && a.includes('survive'))) return w.apply(r, arguments); r.weighted = w; w.apply(r, arguments); return kind; };
    try { GM.setupObjective(6); } finally { r.weighted = w; }
    GM.areaStartT = GM.time; GM.rewardIn = () => {}; GM.state = 'playing';
    return GM.objective.kind;
  },
  read() {
    const el = document.getElementById('surv-clock'), O = G.game.objective;
    if (!el) return { el: false, t: O && O.t, dur: O && O.dur, time: G.game.time };
    const b = el.querySelector('.sv-n b'), bar = el.querySelector('.sv-bar i');
    return { el: true, on: el.classList.contains('on'), done: el.classList.contains('done'), warn: el.classList.contains('warn'), urgent: el.classList.contains('urgent'),
      beat: el.classList.contains('b0') ? 0 : el.classList.contains('b1') ? 1 : -1, n: b.textContent, bar: bar.style.transform, head: el.querySelector('.sv-h').textContent,
      vis: getComputedStyle(el).visibility, top: Math.round(el.getBoundingClientRect().top), h: Math.round(el.getBoundingClientRect().height),
      t: O && O.t, dur: O && O.dur, time: G.game.time, made: G.SurvClock.stat.made, ends: G.SurvClock.stat.ends, snd: Object.assign({}, G.sfx.surviveStat), ticks: G.SurvClock.stat.ticks.slice() };
  },
};
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  let p = null;
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("window.__errs = []; window.addEventListener('error', (e) => __errs.push(String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno)); 1");
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1 }; 1");
    await p.eval(PAGE);
    // (the waveCue of the start: the banner and the sounds asked for, counted)
    await p.eval("window.__cue = []; { const U = G.ui, b = U.banner; U.banner = function (a, c) { window.__cue.push(['banner', String(a), String(c || '')]); return b.apply(U, arguments); }; const S = G.sfx, bl = S.bell; S.bell = function () { window.__cue.push(['bell']); return bl && bl.apply(S, arguments); }; } 1");

    // ---- 1. / 3. a survival fight: the clock, its start
    check(await J(p, "return T.setup('survive');") === 'survive', 'a survival fight is set up');
    await p.gameFor(0.3);
    let r = await J(p, 'return T.read();');
    check(r.el && r.on && r.vis === 'visible', `the clock is up from the fight's start (${JSON.stringify([r.on, r.vis, r.n])})`);
    check(r.n === String(Math.ceil(r.dur - r.t)), `it shows the seconds left (${r.n}, ${(r.dur - r.t).toFixed(2)} left)`);
    check(r.head === '生き延びろ' && r.top >= 40 && r.top < 110, `its heading 生き延びろ, under the compass (top ${r.top}px, ${r.h}px high)`);
    await p.until('G.game.objective.wave >= 1', 10000);
    await p.gameFor(0.2);
    const cue = JSON.parse(await p.eval('JSON.stringify(window.__cue)'));
    const snd0 = (await J(p, 'return T.read();')).snd;
    check(cue.some((c) => c[0] === 'banner' && c[1] === '生き延びろ' && /秒/.test(c[2])), `the start's own banner (${JSON.stringify(cue.filter((c) => c[0] === 'banner'))})`);
    check(snd0.start === 1 && !cue.some((c) => c[0] === 'bell'), `the start's own low cue, not the bell (${JSON.stringify(snd0)}, bell ${cue.filter((c) => c[0] === 'bell').length})`);
    await p.eval("window.__el = document.getElementById('surv-clock'); window.__b = window.__el.querySelector('.sv-n b'); 1");

    // ---- 2. a second for each second
    await p.eval('G.game.objective.t = 5.05; 1'); await p.frames(2);
    const seen = [];
    { const t0 = await p.eval('G.game.time'); let last = null;
      while (await p.eval('G.game.time') < t0 + 3.2) { const n = await p.eval("document.querySelector('#surv-clock .sv-n b').textContent"); if (n !== last) { seen.push([n, +(await p.eval('G.game.time')) - t0]); last = n; } await sleep(40); } }
    const nums = seen.map((s) => +s[0]);
    const steps = nums.slice(1).map((v, i) => nums[i] - v);
    check(nums.length >= 3 && steps.every((d) => d === 1), `it counts down one a second (${seen.map((s) => s[0] + '@' + s[1].toFixed(2)).join(' ')})`);
    const gaps = seen.slice(2).map((s, i) => s[1] - seen[i + 1][1]);
    check(gaps.every((g) => g > 0.85 && g < 1.2), `a second of the game's time apart (${gaps.map((g) => g.toFixed(2)).join(', ')})`);
    r = await J(p, 'return T.read();');
    const k = +(/scaleX\(([\d.]+)\)/.exec(r.bar) || [])[1];
    check(Math.abs(k - (r.dur - r.t) / r.dur) < 0.03, `the bar runs down with it (${r.bar}, ${((r.dur - r.t) / r.dur).toFixed(3)})`);
    check(await p.eval("document.getElementById('surv-clock') === window.__el && window.__el.querySelector('.sv-n b') === window.__b && document.querySelectorAll('#surv-clock').length === 1") && r.made === 1,
      `the same element all along, made once (made ${r.made})`);

    // ---- 4. time held
    for (const [what, hold, free] of [['the game\'s time held', 'G.game.dev.speed = 0', 'G.game.dev.speed = 1'], ['a pause', "G.game.state = 'paused'", "G.game.state = 'playing'"]]) {
      await p.eval(hold + '; 1'); await sleep(150);
      const a = await J(p, 'return T.read();'); await sleep(1300); const b = await J(p, 'return T.read();');
      await p.eval(free + '; 1');
      check(a.t === b.t && a.n === b.n && b.on, `${what}: the clock stands still (${a.t.toFixed(2)} / ${b.t.toFixed(2)}, ${a.n} / ${b.n})`);
    }

    // ---- 5. the last ten seconds
    await p.eval('G.game.objective.t = G.game.objective.dur - 11.5; 1');
    await p.gameFor(1.2);
    r = await J(p, 'return T.read();');
    check(!r.warn && r.ticks.length === 0 && r.snd.tick === 0, `over ten seconds: no beat, no tick (${r.n}, ticks ${r.ticks.length})`);
    const b0 = r.beat;
    await p.eval('G.game.objective.t = G.game.objective.dur - 10.3; 1');
    await p.gameFor(0.6);
    r = await J(p, 'return T.read();');
    check(r.n === '10' && r.warn && !r.urgent && r.ticks.length === 1 && r.ticks[0][0] === 10 && r.snd.tick === 1 && r.beat !== b0, `at ten: the beat and a tick (${JSON.stringify([r.n, r.ticks, r.snd, r.beat])})`);
    await p.gameFor(2.1);
    r = await J(p, 'return T.read();');
    check(r.ticks.map((x) => x[0]).join(',') === '10,9,8', `a tick for each second (${r.ticks.map((x) => x[0] + '@' + x[1]).join(' ')})`);
    const tg = r.ticks.slice(1).map((x, i) => x[1] - r.ticks[i][1]);
    check(tg.every((g) => g > 0.85 && g < 1.2), `a second apart (${tg.map((g) => g.toFixed(2)).join(', ')})`);
    // (a clock set back a little - as a guest's is by the host's word - does not tick a second twice)
    await p.eval('G.game.objective.t -= 0.6; 1'); await p.gameFor(0.4);
    r = await J(p, 'return T.read();');
    check(r.ticks.filter((x) => x[0] === 8).length === 1, `set back a little, no second ticks twice (${r.ticks.map((x) => x[0]).join(',')})`);
    await p.eval('G.game.objective.t = G.game.objective.dur - 5.5; 1'); await p.gameFor(0.6);
    r = await J(p, 'return T.read();');
    check(r.n === '5' && r.urgent, `from five: the red (${r.n}, urgent ${r.urgent})`);
    const hot0 = r.snd.hot;
    await p.eval('G.game.objective.t = G.game.objective.dur - 3.3; 1'); await p.gameFor(0.5);
    r = await J(p, 'return T.read();');
    check(r.snd.hot === hot0 + 1 && r.ticks[r.ticks.length - 1][0] === 3, `from three: the harder tick (${JSON.stringify(r.snd)})`);

    // ---- 6. back from a save mid-way
    await p.eval('G.game.objective.t = 12.4; 1'); await p.frames(2);
    await p.eval('window.__S = JSON.parse(JSON.stringify(G.MidSave.snapshot())); 1');
    await J(p, "return T.setup('survive');");
    await p.eval('G.MidSave.apply(window.__S); G.ui.clearScreen(); G.game.state = "playing"; 1');
    await p.gameFor(0.3);
    r = await J(p, 'return T.read();');
    check(r.on && Math.abs(r.t - 12.4) < 1 && r.n === String(Math.ceil(r.dur - r.t)), `back from a save: the time left as saved (${r.n}, t ${r.t.toFixed(2)})`);

    // ---- 7. the end
    const ends0 = r.ends;
    await p.eval('G.game.objective.t = G.game.objective.dur - 0.3; 1');
    await p.until('G.game.areaCleared', 10000);
    await p.frames(2);
    r = await J(p, 'return T.read();');
    check(r.done && r.on && r.ends === ends0 + 1, `the end: 生き延びた (${JSON.stringify([r.done, r.on, r.ends])})`);
    check(await p.eval("getComputedStyle(document.querySelector('#surv-clock .sv-done')).display !== 'none' && getComputedStyle(document.querySelector('#surv-clock .sv-n')).display === 'none'"), 'the words in the number\'s place');
    await p.gameFor(1.9);
    r = await J(p, 'return T.read();');
    check(!r.on && !r.done, `then the clock goes (${JSON.stringify([r.on, r.done])})`);
    // a fight of another kind
    for (const kind of ['exterminate', 'hunt']) {
      await J(p, `return T.setup('${kind}');`); await p.gameFor(1);
      r = await J(p, 'return T.read();');
      check(!r.on, `a fight of another kind (${kind}): no clock`);
    }
    // an area come back to cleared
    await J(p, "T.setup('survive'); const O = G.game.objective; O.t = 3; O.done = true; G.game.areaCleared = true; return 1;"); await p.gameFor(0.5);
    r = await J(p, 'return T.read();');
    check(!r.on && !r.done, `a survival area come back to already cleared: nothing (${JSON.stringify([r.on, r.done])})`);
    check(r.made === 1, `still the one element (made ${r.made})`);

    // ---- 8. no errors
    const errs = JSON.parse(await p.eval('JSON.stringify(window.__errs)')).concat(p.errs || []);
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | '));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSURVIVE TEST FAILED (${fails.length})` : '\nSURVIVE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
