'use strict';
// The sound must not stay gone (js/audio.js: the watch, the last stages, hush; js/bgm.js: keep). Everything that has once made it so, or
// could, is done to it on purpose, and it has to come back by itself:
//  - as it is played, nothing of all that acts: no stage built anew, no level put back, nothing slept off;
//  - something that is no number in the last stages, or in the middle of a written sound; a level left pulled down; the way out cut; the
//    context put to sleep behind the page's back; the music held up from outside;
//  - lengths that are no number do not use the seats up;
//  - the PC holding the card up for a moment (the audio clock stands, then goes on) turns no sound away and puts nothing to sleep; a thread
//    that really falls behind under much sound still has it cut; a clock that stands still is woken;
//  - the same again and again within half a minute: what is let in is back soon each time.
//   node tests/soundlive_test.js     (some two minutes; the browser is muted, the level is measured at the last stage)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9973;
// (what the watch takes of the page's time: its timer is the only one of 50 ms in audio.js)
const INIT = `(() => { const s = window.setInterval; window.__watch = { n: 0, ms: 0, max: 0 }; window.setInterval = function (f, ms, ...a) { if (ms !== 50 || !/audio\\.js/.test(new Error().stack)) return s.call(window, f, ms, ...a); return s.call(window, function () { const t = performance.now(); f(); const d = performance.now() - t, W = window.__watch; W.n++; W.ms += d; W.max = Math.max(W.max, d); }, ms); }; })()`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`, INIT);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.eval("G.save.data.settings.askTutorial = false; G.ui.clearScreen(); G.Run.field = () => 'halls'; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");   // (always the same field: one of them has no music, by design)
    await p.until('!!G.game.run && !!G.world', 40000); await p.eval('G.game.dev = { god: true, speed: 1 }; 1');   // (stood still for a minute and a half: a death lets the music go)
    await p.send('Runtime.evaluate', { expression: 'G.sfx.init(); G.sfx.resume(); G.bgm.init(); G.sfx.setVolume(0.8); 1', userGesture: true });
    for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: 5, y: 5, button: 'left', clickCount: 1 });
    await p.eval(`window.T = (() => {
      const A = G.sfx, S = { an: null, of: null, shots: 0 }, buf = new Float32Array(4096), ctx = () => A.tap().context;
      const listen = () => { if (S.of !== A._stage) { S.of = A._stage; S.an = ctx().createAnalyser(); S.an.fftSize = 4096; S.of.edge.connect(S.an); } S.an.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; return Number.isFinite(e) ? (e > 0 ? 10 * Math.log10(e / buf.length) : -200) : NaN; };
      S.ctx = ctx; S.late = () => Object.assign({}, A.late);
      S.fire = (on) => { clearInterval(S.iv); if (on) S.iv = setInterval(() => { S.shots++; A.gun('rifle', { id: 'a_ranger', rar: 'common', auto: true }); }, 110); };
      // the loudest that came out in the next ms, and how long the longest stretch of nothing was
      S.hear = async (ms) => { let hi = -200, bad = 0, hush = 0, long = 0, last = performance.now(); const t0 = last; while (performance.now() - t0 < ms) { await new Promise((r) => setTimeout(r, 40)); const v = listen(), n = performance.now(); if (!Number.isFinite(v)) bad++; if (v > -70) { hi = Math.max(hi, v); hush = 0; } else { hush += n - last; long = Math.max(long, hush); } last = n; } return { hi: Math.round(hi), bad, long: Math.round(long) }; };
      S.noise = (secs, f) => { const c = ctx(), b = c.createBuffer(1, Math.round(secs * c.sampleRate), c.sampleRate); f(b.getChannelData(0)); return b; };
      // (the audio clock as the watch reads it: skew seconds behind the real one)
      S.skew = 0; S.clock = () => { const c = ctx(), P = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime'); Object.defineProperty(c, 'currentTime', { configurable: true, get() { return S.stop === undefined ? P.get.call(c) - S.skew : S.stop; } }); };
      S.unclock = () => { S.stop = undefined; delete ctx().currentTime; };
      return S; })(); 1`);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    await sleep(6000);   // (the recordings in, the first area's own making done)

    // ---- as it is played: nothing acts
    await p.eval('window.__watch.n = window.__watch.ms = window.__watch.max = 0; T.a = T.late(); T.fire(true); 1');
    const h0 = await J('return T.hear(9000)'), w0 = await J('const W = window.__watch; return { n: W.n, us: Math.round(1000 * W.ms / W.n), max: +W.max.toFixed(1) }');
    const d0 = await J('const a = T.a, b = T.late(), o = {}; for (const k of ["built", "nan", "held", "hush", "level", "woken", "mute"]) o[k] = b[k] - a[k]; return o');
    check(h0.hi > -30 && !h0.bad && h0.long < 400, `shots are heard (${h0.hi} dB, longest nothing ${h0.long} ms)`);
    check(Object.values(d0).every((v) => !v), 'nothing that mends acts while all is well ' + JSON.stringify(d0));
    check(w0.us < 400, `the watch: ${w0.us} us a look, 20 a second (${w0.n} looks, at most ${w0.max} ms)`);

    // ---- no number in the last stages
    await p.eval('T.b = G.sfx._stage; { const c = T.ctx(), s = c.createConstantSource ? c.createConstantSource() : null; const b = T.noise(0.05, (d) => d.fill(NaN)), n = AudioContext.prototype.createBufferSource.call(c); n.buffer = b; n.connect(T.b.master); n.start(); } 1');
    const h1 = await J('return T.hear(2500)'), h1b = await J('return Object.assign(await T.hear(1500), { built: G.sfx.late.built, nan: G.sfx.late.nan, anew: G.sfx._stage !== T.b })');
    check(h1b.anew && h1b.nan >= 1 && h1b.hi > -30 && !h1b.bad, `what is no number in the last stages: built anew, heard again (${JSON.stringify(h1)} then ${JSON.stringify(h1b)})`);

    // ---- no number in the middle of a written sound: never let out
    const h2 = await J(`const A = G.sfx, n0 = A.late.nan, k0 = A.vstat.holes || 0; await new Promise((r) => setTimeout(r, 5000));
      A.named('soundlive', G.player.pos, [], () => { const c = T.ctx(), s = c.createBufferSource(); s.buffer = T.noise(0.6, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 0.1; d[Math.floor(d.length * 0.3)] = NaN; d[Math.floor(d.length * 0.7)] = Infinity; }); s.connect(A._stage.ways().dry); s.start(); });
      const h = await T.hear(1800); return Object.assign(h, { nan: A.late.nan - n0, holes: (A.vstat.holes || 0) - k0 });`);
    check(h2.holes === 1 && !h2.nan && !h2.bad, 'a sound written with a hole in it is mended before it is played ' + JSON.stringify(h2));

    // ---- lengths that are no number: the seats
    const s3 = await J(`const A = G.sfx; for (let i = 0; i < 90; i++) { try { A.waterRush(null); } catch (e) { /* its own parts refuse it */ } if (i % 20 === 19) await new Promise((r) => setTimeout(r, 900)); }
      await new Promise((r) => setTimeout(r, 1500)); const r0 = A.vstat.refused; let ok = 0; for (let i = 0; i < 5; i++) { const n0 = A.voicesNow(); A.explosion({ x: G.player.pos.x + 5, y: 1, z: G.player.pos.z }, 1); if (A.voicesNow() > n0) ok++; await new Promise((r) => setTimeout(r, 200)); } return { ok, ref: A.vstat.refused - r0 };`);
    check(s3.ok === 5, 'lengths that are no number leave the seats free: five blasts all heard ' + JSON.stringify(s3));

    // ---- levels left pulled down
    for (const [k, js] of [['the common way', 'w.dry.gain'], ['the master volume', 'G.sfx._stage.master.gain'], ["the room's answer", 'w.revOut.gain']]) {
      const r = await J(`T.fire(false); await new Promise((r) => setTimeout(r, 3200)); const w = G.sfx._stage.ways(), q = ${js}, l0 = G.sfx.late.level; q.cancelScheduledValues(0); q.setValueAtTime(0.001, T.ctx().currentTime); await new Promise((r) => setTimeout(r, 300)); const v0 = q.value, t0 = performance.now(); while (q.value < 0.5 && performance.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 100)); return { v0: +v0.toFixed(3), v: +q.value.toFixed(2), s: +((performance.now() - t0) / 1000).toFixed(1), n: G.sfx.late.level - l0 };`);
      check(r.v0 < 0.01 && r.v > 0.7 && r.n === 1, `${k} left at nothing comes back ${JSON.stringify(r)}`);
    }

    // ---- the way out cut, for a reason nobody thought of
    const h5 = await J(`T.fire(true); await T.hear(800); const l0 = G.sfx.late.hush, t0 = performance.now(); G.sfx._stage.lim.disconnect(); while (G.sfx.late.hush === l0 && performance.now() - t0 < 6000) await new Promise((r) => setTimeout(r, 50)); const s = (performance.now() - t0) / 1000; return Object.assign(await T.hear(1500), { n: G.sfx.late.hush - l0, s: +s.toFixed(1) });`);
    check(h5.n === 1 && h5.hi > -30 && h5.s > 0.3 && h5.s < 3, 'you shoot and nothing comes out: all built anew within 3 s ' + JSON.stringify(h5));
    const rep = await J('return G.sfx.report()');
    check(rep.some((l) => /見張り: 作り直し/.test(l)) && rep.some((l) => /秒前 撃っているのに無音.*主 .*銃 .*重さ/.test(l)) && rep.some((l) => /曲: /.test(l)), 'the report says what was mended, with what the stages stood at: ' + (rep.find((l) => /秒前 撃っている/.test(l)) || '').trim().slice(0, 200));

    // ---- asleep behind the page's back
    const h6 = await J(`const l0 = G.sfx.late.woken, c = T.ctx(); await c.suspend(); const t0 = performance.now(); while (c.state !== 'running' && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50)); return { st: c.state, s: +((performance.now() - t0) / 1000).toFixed(1), n: G.sfx.late.woken - l0 };`);
    check(h6.st === 'running' && h6.n >= 1 && h6.s < 5, 'put to sleep from outside it is woken ' + JSON.stringify(h6));
    // (three times over. How long it takes to be awake again is the card's own business - a twentieth of a second, one or two on a PC busy with
    // other things, when the game has asked again by then (n) - and is waited for and told: only that it stays asleep is ours)
    const h6b = await J(`const c = T.ctx(), nap = (ms) => new Promise((r) => setTimeout(r, ms)), l0 = G.sfx.late.woken, st = [], s = []; for (let i = 0; i < 3; i++) { G.sfx.suspend(); await nap(i ? 700 : 4500); st.push(c.state); const t0 = performance.now(); G.sfx.resume(); while (c.state !== 'running' && performance.now() - t0 < 6000) await nap(20); s.push(+((performance.now() - t0) / 1000).toFixed(2)); await nap(300); } return { st, after: c.state, s, n: G.sfx.late.woken - l0 };`);
    check(h6b.st.every((x) => x === 'suspended') && h6b.after === 'running' && Math.max(...h6b.s) < 5, 'put to sleep by the page it is left asleep, and wakes when asked ' + JSON.stringify(h6b));

    // ---- to sleep and back within one moment (a tab flicked past): it still says 'running' when it is asked to wake
    const h6c = await J(`const l0 = G.sfx.late.woken, c = T.ctx(); G.sfx.suspend(); G.sfx.resume(); await new Promise((r) => setTimeout(r, 1200)); return { st: c.state, n: G.sfx.late.woken - l0 };`);
    check(h6c.st === 'running' && !h6c.n, 'put to sleep and woken within one moment it is awake ' + JSON.stringify(h6c));

    // ---- the card held up, and a thread that cannot keep up
    // (the clock is only made to look held up. Where the browser itself counts sound lost meanwhile, the PC was late in earnest and holding back is
    // right: told, and tried again once room is back, up to three times)
    const try7 = () => J(`const A = G.sfx, nap = (ms) => new Promise((r) => setTimeout(r, ms)); T.fire(true); T.clock(); await nap(1500); const lost = () => { const s = T.ctx().playbackStats || T.ctx().playoutStats, v = s ? (s.underrunDuration !== undefined ? s.underrunDuration : (s.fallbackFramesDuration || 0) / 1000) : -1; return v; }, m0 = lost(); const a = T.late(), r0 = A.vstat.refused; let low = 1e9; let under = 0, was = ''; const tr = [], z0 = performance.now(); const iv = setInterval(() => { const L = A.late; low = Math.min(low, L.room); if (L.room < 600) under += 90; const k = Math.round(L.room / 10) * 10 + '/' + L.jam; if (k !== was && tr.length < 60) { was = k; tr.push([Math.round(performance.now() - z0), k, +L.owed.toFixed(3), Math.round(A.loadNow()), +(lost() - m0).toFixed(2)]); } A.impact(G.player.pos, 'stone'); }, 90);
      T.skew += 0.07; await nap(2500); T.skew += 0.15; await nap(2500); for (let i = 0; i < 8; i++) { T.skew += 0.01; await nap(170); } await nap(1500); clearInterval(iv); const b = T.late(); return { low: Math.round(low), flushes: b.flushes - a.flushes, cut: b.cut - a.cut, slips: b.slips - a.slips, ref: A.vstat.refused - r0, lost: +(lost() - m0).toFixed(2), under, tr };`);
    // (under: for how long, in ms, less than half was let in; tr: each step of it - ms, room/jam, owed, weight, lost. S7=n: looked at n times over)
    for (let k = 1; k < (+process.env.S7 || 1); k++) { console.log('     ' + JSON.stringify(await try7())); await p.eval('T.fire(false); 1'); await p.until('G.sfx.late.room > 1100', 40000); await sleep(4000); }
    let s7 = await try7();
    for (let k = 0; k < 2 && s7.low < 300 && s7.lost > 0.2; k++) { console.log('     (the PC was late in earnest: ' + JSON.stringify(s7) + ' - again)'); await p.eval('T.fire(false); 1'); await p.until('G.sfx.late.room > 1100', 40000); await sleep(4000); s7 = await try7(); }
    check(s7.low >= 300 && !s7.flushes && s7.slips >= 2, 'the card held up for a moment: nothing slept off, hardly anything held back ' + JSON.stringify(s7));
    // (and again within half a minute, three times, in earnest: the card's own thread is held up for a second and a half, with a weight it has
    // carried before. Not the sounds: what is let in is back within 8 s. Tried once more when the PC is late by itself meanwhile)
    const roomBack = async () => { await p.eval('T.fire(false); 1'); await p.until('G.sfx.late.room > 1100', 90000); };
    const try7b = () => J(`const A = G.sfx, c = T.ctx(), nap = (ms) => new Promise((r) => setTimeout(r, ms));
      if (!T.held) { const u = URL.createObjectURL(new Blob(["registerProcessor('held', class extends AudioWorkletProcessor { constructor() { super(); this.q = 0; this.port.onmessage = (e) => { this.q += e.data; }; } process() { if (this.q) { const e = Date.now() + this.q; this.q = 0; while (Date.now() < e); } return true; } });"], { type: 'text/javascript' })); await c.audioWorklet.addModule(u); T.held = new AudioWorkletNode(c, 'held'); T.held.connect(c.destination); }
      T.fire(true); const iv = setInterval(() => A.impact(G.player.pos, 'stone'), 90); await nap(7000); const r0 = A.vstat.refused, f0 = A.late.flushes, rounds = [];
      for (let k = 0; k < 3; k++) { let low = 1e9, under = 0, i = 0; const t0 = performance.now(); for (let was = t0; performance.now() - t0 < 8000;) { await nap(20); const n = performance.now(), r = A.late.room; if (i < 10 && n - t0 >= i * 100) { i++; T.held.port.postMessage(150); } low = Math.min(low, r); if (r < 600) under += n - was; was = n; } rounds.push([Math.round(low), Math.round(under), Math.round(A.late.room)]); }
      clearInterval(iv); return { rounds, ref: A.vstat.refused - r0, flushes: A.late.flushes - f0 };`);
    const good7b = (r) => r.rounds.every((x) => x[1] < 6500 && x[2] > 600);
    await roomBack(); await sleep(2000); let s7b = await try7b(); if (!good7b(s7b)) { console.log('     (once more: ' + JSON.stringify(s7b) + ')'); await roomBack(); s7b = await try7b(); }
    check(good7b(s7b), 'held up three times within half a minute: what is let in is back each time [lowest, ms under half, at the end] ' + JSON.stringify(s7b));
    await p.eval('T.held.disconnect(); 1'); await roomBack(); await sleep(1000);
    // (what is owed is worked off once the common way is out, as it would be)
    const s8 = await J(`const A = G.sfx, nap = (ms) => new Promise((r) => setTimeout(r, ms)), at = () => ({ x: G.player.pos.x + 4 - Math.random() * 8, y: 1, z: G.player.pos.z - 3 }), a = T.late(); let low = 1e9, top = 0, sk = a.skips; const t0 = performance.now();
      while (performance.now() - t0 < 4000) { for (let i = 0; i < 4; i++) { A.explosion(at(), 1.5); A.shieldBreak(at()); A.bell(); A.chain(1, 1); } top = Math.max(top, A.loadNow()); if (A.late.skips !== sk) { T.skew = Math.max(0, T.skew - 0.1); if (!T.skew) sk = A.late.skips; } else if (top > 600) T.skew += 0.025; low = Math.min(low, A.late.room); await nap(50); } const b = T.late(); return { top: Math.round(top), low: Math.round(low), jams: b.jams - a.jams, cut: b.cut - a.cut };`);
    check(s8.top > 600 && s8.jams >= 1 && s8.low < 700 && s8.cut > 0, 'falling behind under much sound: it is still cut ' + JSON.stringify(s8));
    const s9 = await J(`const nap = (ms) => new Promise((r) => setTimeout(r, ms)); await nap(5000); const a = T.late(); T.stop = T.ctx().currentTime; const t0 = performance.now(); while (G.sfx.late.mute === a.mute && performance.now() - t0 < 5000) await nap(50); const s = (performance.now() - t0) / 1000; T.unclock(); await nap(1200); for (let i = 0; i < 100 && T.ctx().state !== 'running'; i++) await nap(50); return { s: +s.toFixed(1), mute: G.sfx.late.mute - a.mute, st: T.ctx().state, h: await T.hear(1500) };`);
    check(s9.mute >= 1 && s9.s < 5 && s9.st === 'running' && s9.h.hi > -30, 'a clock that stands still: put to sleep and woken, heard again ' + JSON.stringify(s9));

    // ---- the music
    await p.eval("T.fire(false); G.save.data.settings.bgm = 0.6; 1"); try { await p.until("!!G.bgm.state().track", 20000); } catch (e) { check(false, 'a track plays ' + await p.eval('JSON.stringify([G.bgm.state(), G.bgm.kept, G.game.state, G.player.dead, G.bgm.err || null])')); }
    const m = await J(`const nap = (ms) => new Promise((r) => setTimeout(r, ms)); await nap(2500); G.bgm._hold(); const l0 = G.bgm.line(), t0 = performance.now(); while (!G.bgm.kept.play && performance.now() - t0 < 6000) await nap(50); await nap(500); const an = G.bgm.meter(), b = new Float32Array(an.fftSize); let pk = 0; for (let i = 0; i < 40; i++) { an.getFloatTimeDomainData(b); for (const x of b) pk = Math.max(pk, Math.abs(x)); await nap(50); } return { held: /停止/.test(l0), s: +((performance.now() - t0) / 1000 - 2.5).toFixed(1), n: G.bgm.kept.play, on: !/停止/.test(G.bgm.line()), pk: +pk.toFixed(4), err: G.bgm.err || null };`);
    check(m.held && m.n === 1 && m.on && m.pk > 0.0005 && !m.err, 'the music held up from outside plays on ' + JSON.stringify(m));
    const errs = p.errs.filter((e) => !/favicon/.test(e)); check(!errs.length, 'no errors on the page ' + errs.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { console.log('FAIL ' + String((e && e.stack) || e).slice(0, 500)); fails.push('threw'); }
  finally { try { ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} FAILED` : 'all ok'); setTimeout(() => process.exit(fails.length ? 1 : 0), 800);
})();
