'use strict';
// The magazine running out, heard (js/audio.js A.lowShot, asked for by weapons.js W.shoot / W.fireFlame): each kind of gun has a sound laid
// on its shot from the round that turns the ammo counter red (ui.js), a sound of its own for the last round; none while no round is
// spent, none for a gun of one round or of heat, none for a foe's, a friend's or a hired hand's gun; rounds given back are heeded; two
// shots in one instant are one sound; all of it written ahead, no louder than the shot it is laid on.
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
  // one shot with m rounds in it before it: what was heard of it, the rounds after it, and what the counter shows then
  async shot(m, gap) {
    const W = G.weapons, w = T.w, S = T.A.lowStat; if (m !== undefined) w.mag = m;
    const n0 = S.played, l0 = S.last, s = W.stats(w), mk = T.A.shotStats.made, t0 = performance.now();
    if (s.flame) W.fireFlame(w, s); else W.shoot(w, s);
    const ms = performance.now() - t0, r = { mag: w.mag, heard: S.played - n0, last: S.last - l0, ms, log: S.log[S.log.length - 1] };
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

    // ---------------- every kind of gun: from the red counter on, and the last round apart
    const kinds = await J(p, `return [...new Set(G.WEAPONS.map((d) => d.arch))].map((a) => { const d = G.WEAPONS.find((x) => x.arch === a && !x.trait) || G.WEAPONS.find((x) => x.arch === a); return [a, d && d.id, T.A.lowLab.LOWF[a] || '']; });`);
    check(kinds.filter((k) => !k[2]).map((k) => k[0]).join() === 'harpoon', `a sound for every kind but the one-round harpoon (none: ${kinds.filter((k) => !k[2]).map((k) => k[0]).join()})`);
    for (const [arch, id, fam] of kinds) {
      if (!id) { console.log('     (no gun of the kind ' + arch + ')'); continue; }
      const r = await J(p, `const s = T.give('${id}'); for (let i = 0; i < 60 && T.A.lowLab.LOWF['${arch}'] && !T.A.lowLab.ready('${arch}'); i++) await T.wait(50); await T.wait(700);
        const n = T.low(), late = T.A.lowStat.late, out = [];
        for (const m of [s.mag, n + 2, n + 1, 2, 1]) if (m <= s.mag && (m >= 2 || out.length)) out.push(Object.assign(await T.shot(m), { from: m }));
        T.w.mag = s.mag; const again = await T.shot(s.mag); return { n, mag: s.mag, save: s.ammoSave || 0, out, again, late: T.A.lowStat.late - late };`);
      if (!fam || r.mag < 3) { check(r.out.every((o) => !o.heard) && !r.again.heard, `${arch} (${r.mag} round${r.mag > 1 ? 's' : ''}): nothing`); continue; }
      const bad = r.out.filter((o) => (o.heard === 1) !== o.red || (o.last === 1) !== (o.mag === 0) || o.red !== (o.mag <= r.n));
      check(!bad.length && r.out.some((o) => o.last) && r.out.some((o) => !o.heard) && !r.again.heard && !r.late, `${arch} -> ${fam}, ${r.mag} rounds: heard from ${r.n} left, with the counter's red; the last one its own; a full one plain again (${r.out.map((o) => o.mag + (o.last ? '!' : o.heard ? '*' : '')).join(' ')}${bad.length || r.late ? ' BAD ' + JSON.stringify(bad) + ' late ' + r.late : ''})`);
    }

    // ---------------- plainer with each round gone
    const g = await J(p, `T.give('a_ranger'); await T.wait(900); const o = []; for (let m = T.low() + 1; m >= 1; m--) o.push((await T.shot(m, 90)).log); return o;`);
    const lows = g.filter((x) => x[1] === 'low');
    check(lows.length === g.length - 1 && lows.every((x, i) => !i || (x[2] > lows[i - 1][2])) && lows[lows.length - 1][3] - lows[0][3] > 4 && g[g.length - 1][1] === 'last', `a rifle's last rounds: louder one by one (${g.map((x) => x[3]).join(' ')} dB), then the last`);

    // ---------------- no round spent, rounds given back
    const f = await J(p, `const s = G.weapons.stats(T.w), a = []; for (const m of [5, 1]) { G.player.stats.infAmmo = 1; a.push(await T.shot(m)); } G.player.stats.infAmmo = 0;
      const b = [await T.shot(4), await T.shot(s.mag), await T.shot(4)];
      // (a boon that fills the magazine in the very moment of the shot)
      const em = G.buffs.emit; G.buffs.emit = function (k, c) { if (k === 'onShoot') c.weapon.mag = s.mag; return em.apply(this, arguments); }; const c = await T.shot(1); G.buffs.emit = em;
      return { a, b, c };`);
    check(f.a.every((o) => !o.heard && !o.red) && f.a[1].mag === 1, 'while no round is spent: nothing, and the counter not red');
    check(f.b[0].heard === 1 && f.b[1].heard === 0 && f.b[2].heard === 1, 'a magazine filled again is plain, and is heard again when it runs low');
    check(!f.c.heard, 'a round given back in the moment of the shot counts: no last round told');

    // ---------------- the last round is told once; two shots in one instant are one sound
    const l = await J(p, `const s = G.weapons.stats(T.w), W = G.weapons, S = T.A.lowStat; T.w.mag = s.mag; await T.shot(s.mag);
      const a = await T.shot(1), b = await T.shot(1), n0 = S.played; T.w.mag = 6; W.shoot(T.w, s); W.shoot(T.w, s); W.shoot(T.w, s); const c = S.played - n0; await T.wait(1300); const d = await T.shot(1); return { a, b, c, d };`);
    check(l.a.last === 1 && l.b.last === 0 && l.d.last === 1, 'the last round told once, not again at once when one comes back; told again a while later');
    check(l.c === 1, `three shots in one instant: one sound (${l.c})`);

    // ---------------- a gun whose rounds come back by themselves, one of heat
    const e = await J(p, `const o = []; T.give('a_ranger', 'g_eternal'); await T.wait(300); const s = G.weapons.stats(T.w); for (let i = 0; i < 6; i++) o.push(await T.shot(i ? 1 : 2)); 
      T.give('y_eternal'); await T.wait(900); const h = []; for (const m of [5, 2, 1]) h.push(await T.shot(m)); return { no: !!s.noReload, heat: !!G.weapons.stats(T.w).heat, o: o.map((x) => x.heard + x.last), h: h.map((x) => x.heard) };`);
    check(e.no && e.o.filter((x) => x === 2).length === 1 && e.o.slice(2).every((x) => x === 0), `永久弾倉 firing on at its last round: told once, then left alone (${e.o})`);
    check(e.heat && e.h.every((x) => !x), `無尽 (heat, no magazine): nothing (${e.h})`);

    // ---------------- anyone else's gun
    const o = await J(p, `T.give('a_ranger'); await T.wait(600); T.w.mag = 2; const S = T.A.lowStat, n0 = S.played, pos = G.player.pos.clone(); pos.x += 5;
      T.A.gun('rifle', { vol: 0.5 }); T.A.gun('rifle', { vol: 0.5, rid: 'a_ranger', rar: 'rare' }); T.A.gun('sniper', { pos }); T.A.gun('pistol', { vol: 0.45, pos }); T.A.launcher('rocket', pos); await T.wait(300); return S.played - n0;`);
    check(o === 0, `a friend's, a foe's, a hired hand's gun: nothing, though your own is nearly empty (${o})`);

    // ---------------- what it costs, and how loud
    const c = await J(p, `const L = T.A.lowLab, S = T.A.lowStat, bad = [], sz = []; let n = 0; const s = G.weapons.stats(T.w);
      for (const k in L.sets) for (const b of L.sets[k]) { n++; let pk = 0, e = 0; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { if (!Number.isFinite(d[i])) e = NaN; const v = Math.abs(d[i]); if (v > pk) pk = v; } e += Math.abs(d[d.length - 1]); } if (!(pk > 0.9 && pk <= 1.001 && e < 0.01)) bad.push(k + ' ' + pk + ' ' + e); }
      // (the call of a shot with and without it, the same rounds; the shots' own takes written: none by it)
      const mk = T.A.shotStats.made, tk = S.made, W = G.weapons; T.w.mag = s.mag; let t = 0, m = 0; for (let i = 0; i < 60; i++) { const w = T.w; w.mag = 3; await T.wait(60); const a = performance.now(); T.A.lowShot(w, s, false, false); const d = performance.now() - a; t += d; m = Math.max(m, d); }
      return { n, bad, avg: t / 60, most: m, made: T.A.shotStats.made - mk, takes: S.made - tk, tms: S.ms / S.made, tmax: S.max, refused: T.A.vstat.by.lowPlay || 0 };`);
    check(!c.bad.length && c.n > 60, `${c.n} takes, all whole, at their level, silent at their end ${c.bad.slice(0, 3)}`);
    check(c.made === 0 && c.takes === 0 && c.avg < 0.5, `nothing written as it is fired; ${c.avg.toFixed(3)} ms a shot on average (most ${c.most.toFixed(2)}); a take ${c.tms.toFixed(1)} ms in spare time (most ${c.tmax.toFixed(1)}); refused ${c.refused}`);
    const v = await J(p, `const L = T.A.lowLab, o = []; for (const f in L.LOW) o.push([f, Math.max(L.LOW[f].r0, L.LOW[f].r1), L.LOW[f].rl]); return o;`);
    check(v.every((x) => x[0] === 'gas' || (x[1] <= -3 && x[2] <= -3)), `every one of them under the shot it is laid on (${v.map((x) => x.join(' ')).join(', ')})`);

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOWAMMO TEST FAILED (${fails.length})` : '\nLOWAMMO TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
