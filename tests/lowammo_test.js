'use strict';
// The magazine running out, heard (js/audio.js A.thin, by js/weapons.js W.lowK): from the round that turns the ammo counter red (ui.js)
// the gun's own shot thins out round by round, its low end and its body gone at the last one - and nothing is laid on it: as many sounds
// as any other shot of it. None while no round is spent, none for a gun of one round, of heat, or whose rounds come back by themselves;
// none for a foe's, a friend's or a hired hand's gun; a flamethrower's bed thins as its tank runs out.
//   node tests/lowammo_test.js          (COOP_PORT=n: its server on n, its browser on n + 1000)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;

const PAGE = `
window.T = {
  A: G.sfx, wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); },
  // a gun in hand, its magazine's numbers and what the counter calls low
  give(id, att) { const P = G.player, W = G.weapons, w = W.make(id); if (att) { w.atts[G.ATT_BY_ID[att].slot] = att; w.ver++; } P.weapons = [w]; P.wIdx = 0; P.meleeMode = false; W.equip(true); W.switchT = 0; const s = W.stats(w); w.mag = s.mag; T.w = w; return s; },
  low() { const s = G.weapons.stats(T.w); return Math.floor(Math.max(1, s.mag * 0.25)); },
  // one shot with m rounds in it before it: how far it was thinned (0: not), how many sounds it started, the rounds after it, and what the
  // counter shows then
  src: 0,
  count() { const c = T.A.tap().context, f = c.createBufferSource; c.createBufferSource = function () { T.src++; return f.apply(c, arguments); }; },
  async shot(m, gap) {
    const W = G.weapons, w = T.w, S = T.A.thinStat; if (m !== undefined) w.mag = m;
    const n0 = S.n, c0 = T.src, s = W.stats(w), t0 = performance.now();
    if (s.flame) W.fireFlame(w, s); else W.shoot(w, s);
    const ms = performance.now() - t0, r = { mag: w.mag, thin: S.n > n0 ? +S.k.toFixed(3) : 0, src: T.src - c0, ms };
    if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } G.game.step(1 / 60, 1); r.red = document.getElementById('ammo').classList.contains('low');
    await T.wait(gap === undefined ? 190 : gap); return r;
  },
};
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    // (a press of the mouse, so that the page may start its sound; its volume at 0)
    for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: 3, y: 3, button: 'left', clickCount: 1 });
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.init(); G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.running(); await sleep(500);
    await p.eval(PAGE);
    const a0 = await J(p, `const GM = G.game; G.ui.clearScreen && G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; T.clean(); const t = T.A.now(); await T.wait(300); return { t, d: T.A.now() - t, on: T.A.samplesOn() };`);
    check(a0.d > 0.1, `the sound runs (${a0.d.toFixed(2)} s in 0.3 s, recordings ${a0.on})`);

    // ---------------- every kind of gun: from the red counter on, all the way at the last round
    const kinds = await J(p, `T.count(); return [...new Set(G.WEAPONS.map((d) => d.arch))].map((a) => { const d = G.WEAPONS.find((x) => x.arch === a && !x.trait) || G.WEAPONS.find((x) => x.arch === a); return [a, d && d.id]; });`);
    for (const [arch, id] of kinds) {
      if (!id) { console.log('     (no gun of the kind ' + arch + ')'); continue; }
      const r = await J(p, `const s = T.give('${id}'); await T.wait(400);
        const n = T.low(), out = [];
        for (const m of [s.mag, n + 2, n + 1, 2, 1]) if (m <= s.mag && (m >= 2 || out.length)) out.push(await T.shot(m));
        T.w.mag = s.mag; const again = await T.shot(s.mag); return { n, mag: s.mag, flame: !!s.flame, out, again };`);
      if (r.flame) continue;
      if (r.mag < 3) { check(r.out.every((o) => !o.thin) && !r.again.thin, `${arch} (${r.mag} round${r.mag > 1 ? 's' : ''}): as it always is`); continue; }
      const bad = r.out.filter((o) => (o.thin > 0) !== o.red || (o.thin === 1) !== (o.mag === 0) || o.red !== (o.mag <= r.n));
      check(!bad.length && r.out.some((o) => o.thin === 1) && r.out.some((o) => !o.thin) && !r.again.thin, `${arch}, ${r.mag} rounds: thinner from ${r.n} left, with the counter's red (${r.out.map((o) => o.thin).join(' ')})${bad.length ? ' ' + JSON.stringify(bad) : ''}`);
    }

    // ---------------- thinner with each round gone, and nothing laid on it
    const g = await J(p, `T.give('a_ranger'); await T.wait(900); const o = []; for (let m = T.low() + 1; m >= 1; m--) o.push((await T.shot(m, 90)).thin); return o;`);
    check(g.length > 3 && g.every((x, i) => !i || x > g[i - 1]) && g[g.length - 1] === 1, `a rifle's last rounds: thinner one by one (${g.join(' ')})`);
    // (each a while after the one before it, the first too: in fast fire a shot's roll over open ground is folded into the one before it, js/audio.js tailFold)
    const same = await J(p, `const s = G.weapons.stats(T.w), rnd = Math.random, o = []; Math.random = () => 0.99; try { await T.wait(900); for (const m of [s.mag, 20, 4, 2, 1]) o.push((await T.shot(m, 900)).src); T.fast = [(await T.shot(s.mag, 30)).src, (await T.shot(s.mag, 30)).src, (await T.shot(s.mag, 900)).src]; } finally { Math.random = rnd; } return o;`);
    check(same[0] > 0 && same.every((x) => x === same[0]), `as many sounds in a last round as in any other (${same.join(' ')}; three in fast fire: ${(await J(p, 'return T.fast')).join(' ')})`);

    // ---------------- what thinning is: the low end and the body gone, the top left
    const q = await J(p, `const L = T.A.thinLab, f = [120, 900, 5000], at = (k) => { const t = L.make(k), m = f.map(() => 20 * Math.log10(t.parts[2].gain.value)); for (const b of t.parts.slice(0, 2)) { const a = new Float32Array(3), h = new Float32Array(3); b.getFrequencyResponse(new Float32Array(f), a, h); a.forEach((x, i) => { m[i] += 20 * Math.log10(x); }); } return m.map((x) => +x.toFixed(1)); };
      return [0, 0.25, 0.5, 1].map(at);`);
    check(q[0].every((x) => Math.abs(x) < 0.1) && q[3][0] < -12 && q[3][1] < -3 && q[3][2] > -3 && q[1][0] > -6 && q[2][0] < q[1][0], `at 120 / 900 / 5000 Hz, dB: ${q.map((x) => x.join(' ')).join(' | ')} (thinned by 0, 1/4, 1/2, all)`);
    const e0 = await J(p, `const L = T.A.shotLab, H = T.A.thinLab.THIN, o = [];
      for (const kind of ['pistol', 'rifle', 'shotgun', 'sniper']) for (const room of [false, true]) {
        const x = L.take(L.plan(kind, false, false, room, 0, false, null)), b = x.b || x, row = [];
        for (const k of [0, 0.25, 0.5, 1]) { const oc = new OfflineAudioContext(b.numberOfChannels, b.length, b.sampleRate), s = oc.createBufferSource(), lo = oc.createBiquadFilter(), md = oc.createBiquadFilter(), v = oc.createGain();
          lo.type = 'lowshelf'; lo.frequency.value = H.lo[0]; lo.gain.value = -H.lo[1] * k; md.type = 'peaking'; md.frequency.value = H.md[0]; md.Q.value = H.md[2]; md.gain.value = -H.md[1] * k; v.gain.value = Math.pow(10, -H.lv * k / 20);
          s.buffer = b; s.connect(lo); lo.connect(md); md.connect(v); v.connect(oc.destination); s.start(); row.push(10 * Math.log10(L.kEnergy(await oc.startRendering()))); }
        o.push([kind + (room ? ' in' : ' out'), row.slice(1).map((x) => +(x - row[0]).toFixed(1))]);
      } return o;`);
    check(e0.every(([, r]) => r[2] < -1 && r[2] > -11 && r[0] > -4), `how much quieter it is heard, dB, by 1/4, 1/2, all: ${e0.map(([k, r]) => k + ' ' + r.join(' ')).join(', ')}`);

    // ---------------- no round spent, rounds given back
    const f = await J(p, `const s = G.weapons.stats(T.w), a = []; for (const m of [5, 1]) { G.player.stats.infAmmo = 1; a.push(await T.shot(m)); } G.player.stats.infAmmo = 0;
      return { a, b: [await T.shot(4), await T.shot(s.mag), await T.shot(4)] };`);
    check(f.a.every((o) => !o.thin && !o.red) && f.a[1].mag === 1, 'while no round is spent: as it always is, and the counter not red');
    check(f.b[0].thin > 0 && f.b[1].thin === 0 && f.b[2].thin > 0, 'a magazine filled again is whole, and thins again when it runs low');

    // ---------------- a gun whose rounds come back by themselves, one of heat
    const e = await J(p, `const o = []; T.give('a_ranger', 'g_eternal'); await T.wait(300); const s = G.weapons.stats(T.w); for (let i = 0; i < 4; i++) o.push((await T.shot(i ? 1 : 2)).thin);
      T.give('y_eternal'); await T.wait(500); const h = []; for (const m of [5, 2, 1]) h.push((await T.shot(m)).thin); return { no: !!s.noReload, heat: !!G.weapons.stats(T.w).heat, o, h };`);
    check(e.no && e.o.every((x) => !x), `永久マガジン: as it always is (${e.o})`);
    check(e.heat && e.h.every((x) => !x), `無尽 (heat, no magazine): as it always is (${e.h})`);

    // ---------------- the flamethrower's bed
    const fl = await J(p, `const W = G.weapons, d = G.WEAPONS.find((x) => x.arch === 'flame'), s = T.give(d.id); await T.wait(300); W.flameLoop = T.A.loop('flame'); const has = !!W.flameLoop.thin, k = [], t0 = W.flameLoop.thin; if (has) W.flameLoop.thin = (x) => { k.push(+x.toFixed(2)); t0(x); };
      const L = W.flameLoop; for (const m of [s.mag, 3, 1, s.mag]) { W.flameLoop = L; T.w.mag = m; W.fireFlame(T.w, W.stats(T.w)); await T.wait(60); } L.stop(); W.flameLoop = null; return { has, k };`);
    check(fl.has && fl.k.length === 4 && fl.k[0] === 0 && fl.k[1] > 0 && fl.k[2] >= fl.k[1] && fl.k[3] === 0, `a flamethrower's fire thins with its tank, and is whole again with a full one (${fl.k})`);

    // ---------------- anyone else's gun
    const o = await J(p, `T.give('a_ranger'); await T.wait(600); T.w.mag = 2; const S = T.A.thinStat, n0 = S.n, pos = G.player.pos.clone(); pos.x += 5;
      T.A.gun('rifle', { vol: 0.5 }); T.A.gun('rifle', { vol: 0.5, rid: 'a_ranger', rar: 'rare' }); T.A.gun('sniper', { pos }); T.A.gun('pistol', { vol: 0.45, pos }); T.A.launcher('rocket', pos); await T.wait(300); return S.n - n0;`);
    check(o === 0, `a friend's, a foe's, a hired hand's gun: as it always is, though your own is nearly empty (${o})`);

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOWAMMO TEST FAILED (${fails.length})` : '\nLOWAMMO TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
