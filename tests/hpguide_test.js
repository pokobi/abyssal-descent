'use strict';
// The HP bar guides (hpguide.js): what comes back to the bar, when, and the thresholds above it, declared by boons, perks and timed heals.
// 時計仕掛けの心臓: the band is 40% of the damage taken since the last turn, the line along its foot follows its 10 s, the turn heals and the band goes;
// with nothing held nothing is seen. Then each of the others that declare a guide, one at a time: the value and the look agree.
//   node tests/hpguide_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;

const PAGE = `
window.T = {
  reset() {
    const P = G.player; G.game.dev = null; G.enemies.clear(); G.game.objective = null; G.game.waves = null;
    P.buffs.clear(); P.buffState = {}; P.temps.clear(); P.perks = []; P.os = 0; P.invulnT = 0; P.recalc(); P.hp = P.stats.maxHp; P.lastHurtT = -10; P.lastGuardT = -99;
    return P.stats.maxHp;
  },
  give(ids) { const P = G.player; for (const id of ids) P.addBuff(id); P.recalc(); return [...P.buffs.keys()]; },
  // what is on the bar (only what is drawn: a band or line of no width, a hidden mark does not count)
  read() {
    const pc = (el, k) => parseFloat(el.style[k]) || 0, vis = (el) => el.style.display !== 'none' && el.offsetParent !== null;
    const bands = [...document.querySelectorAll('.hpg-band')].filter((b) => pc(b, 'width') > 0.01).map((b) => ({ left: pc(b, 'left'), w: pc(b, 'width'), hot: b.classList.contains('hot') }));
    const rows = [...document.querySelectorAll('.hpg-tl')].filter((b) => pc(b, 'width') > 0.01).map((b) => ({ left: pc(b, 'left'), w: pc(b, 'width') }));
    const marks = [...document.querySelectorAll('.hpg-mk')].filter(vis).map((m) => ({ at: pc(m, 'left'), cls: m.className }));
    const P = G.player;
    return { bands, rows, marks, hp: P.hp, max: P.stats.maxHp, hm: Math.max(0, 1 + (P.stats.healMul || 0)), s: P.buffState.r_myth1 || {}, fired: G.HpGuide.fired };
  },
};
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await p.eval(PAGE);

    // ---- nothing held: nothing on the bar
    await J(p, 'return T.reset();'); await p.frames(4);
    let r = await J(p, 'return T.read();');
    check(!r.bands.length && !r.rows.length && !r.marks.length, `no guide held: no band, line or mark (${JSON.stringify([r.bands, r.rows, r.marks])})`);

    // ---- 時計仕掛けの心臓
    await J(p, "T.give(['r_myth1']); const s = G.player.buffState.r_myth1 = {}; s.t = 1; s.acc = 0; return 1;"); await p.frames(4);
    r = await J(p, 'return T.read();');
    check(!r.bands.length && !r.rows.length, `clockwork, nothing taken: no band and no line (${JSON.stringify([r.bands, r.rows])})`);
    const hit = await J(p, "const P = G.player, h0 = P.hp; G.combat.damagePlayer(30, { src: 'melee' }); return h0 - P.hp;");
    await p.frames(3);
    r = await J(p, 'return T.read();');
    const want = r.s.acc * 0.12 * r.hm / r.max * 100;
    check(hit > 0 && near(r.s.acc, hit, 0.01), `the damage taken is gathered (${hit.toFixed(1)} taken, acc ${(r.s.acc || 0).toFixed(1)})`);
    check(r.bands.length === 1 && near(r.bands[0].w, want, 0.3) && near(r.bands[0].left, r.hp / r.max * 100, 0.3), `the band is 12% of it, from the end of the fill (${JSON.stringify(r.bands)}; want width ${want.toFixed(2)}%)`);
    check(r.rows.length === 1 && r.bands.length === 1 && near(r.rows[0].left, r.bands[0].left, 0.05) && near(r.rows[0].w, r.bands[0].w * (r.s.t || 0) / 10, 0.4), `the line along the band's foot follows the 10 s (${JSON.stringify(r.rows)}, band ${r.bands[0] && r.bands[0].w}%, t ${(r.s.t || 0).toFixed(2)} s)`);
    { await J(p, "G.player.buffState.r_myth1.t = 8; return 1;"); await p.frames(2); const r2 = await J(p, 'return T.read();'); check(r2.rows.length === 1 && r2.bands.length === 1 && near(r2.rows[0].w, r2.bands[0].w * r2.s.t / 10, 0.4), `nearer the turn, the line is longer (${r2.rows[0] && r2.rows[0].w.toFixed(2)}% of a ${r2.bands[0] && r2.bands[0].w.toFixed(2)}% band, t ${r2.s.t.toFixed(2)})`); }
    const before = await J(p, "const s = G.player.buffState.r_myth1; s.t = 9.9; return { hp: G.player.hp, acc: s.acc, fired: G.HpGuide.fired };");
    await p.gameFor(0.4);
    r = await J(p, 'return T.read();');
    check(near(r.hp - before.hp, before.acc * 0.12 * r.hm, 0.6), `the turn heals what the band showed (+${(r.hp - before.hp).toFixed(1)}, band promised ${(before.acc * 0.12 * r.hm).toFixed(1)})`);
    check(!r.bands.length && r.fired > before.fired, `the band goes into the bar (bands ${r.bands.length}, fired ${before.fired} -> ${r.fired})`);
    check(await p.eval("!!document.querySelector('.hpg-melt.go')"), 'the melting flash was started over the healed part');

    // ---- thresholds: 命綱 (30%, ready then cooling), 踏みとどまり (80%) and 不死身 (50%, in its place when both are held)
    await J(p, "T.reset(); T.give(['d_lifeline']); return 1;"); await p.frames(3);
    r = await J(p, 'return T.read();');
    check(r.marks.length === 1 && near(r.marks[0].at, 30, 0.01) && !/wait/.test(r.marks[0].cls), `命綱: a notch at 30%, ready (${JSON.stringify(r.marks)})`);
    // (the marks stand just above the bar, on a strip as wide as it: the mark at 30% is over 30% of the bar)
    { const g = JSON.parse(await p.eval("(() => { const a = document.querySelector('.hpg-marks').getBoundingClientRect(), b = document.getElementById('hp-bar').getBoundingClientRect(), m = document.querySelector('.hpg-mk').getBoundingClientRect(); return JSON.stringify({ sw: a.width, bw: b.width, sb: a.bottom, bt: b.top, mx: m.left + m.width / 2, x30: b.left + b.width * 0.3, mb: m.bottom, mt: m.top, bb: b.bottom, nh: document.documentElement.classList.contains('nh') }); })()"));
      // (the PC's new look, html.nh: the mark is a line through the bar, standing out at both its edges - css/nui_hud.css .hpg-mk)
      check(Math.abs(g.sw - g.bw) < 1 && Math.abs(g.mx - g.x30) < 1.5 && (g.nh ? g.mt < g.bt && g.mb > g.bb : Math.abs(g.sb - g.bt) < 1.5 && g.mb <= g.bt + 0.5), `the mark ${g.nh ? 'goes through' : 'sits just above'} the bar, over its 30% (${JSON.stringify(g)})`); }
    await J(p, "G.player.buffState.d_lifeline = { last: G.game.time }; return 1;"); await p.frames(3);
    r = await J(p, 'return T.read();');
    check(r.marks.length === 1 && /wait/.test(r.marks[0].cls), `命綱 used: the notch dims (${JSON.stringify(r.marks)})`);
    await J(p, "T.reset(); T.give(['d_grit']); return 1;"); await p.frames(3);
    r = await J(p, 'return T.read();');
    check(r.marks.length === 1 && near(r.marks[0].at, 80, 0.01) && /\bon\b/.test(r.marks[0].cls), `踏みとどまり: a notch at 80%, lit at full HP (${JSON.stringify(r.marks)})`);
    await J(p, "T.give(['d_undying']); G.player.hp = G.player.stats.maxHp * 0.4; return 1;"); await p.frames(3);
    r = await J(p, 'return T.read();');
    check(r.marks.length === 1 && near(r.marks[0].at, 50, 0.01) && !/\bon\b/.test(r.marks[0].cls), `不死身 with 踏みとどまり: only its notch at 50%, not lit below it (${JSON.stringify(r.marks)})`);
    // 最後の抵抗 (25%) lights below it; 出血 is a curse's notch at 40%; 畳みかけ (突撃兵: it took the place of 背水) has none
    await J(p, "T.reset(); T.give(['d_laststand', 'c_debt']); G.player.hp = G.player.stats.maxHp * 0.2; return 1;"); await p.frames(3);
    r = await J(p, 'return T.read();');
    const ls = r.marks.find((m) => near(m.at, 25, 0.01)), debt = r.marks.find((m) => near(m.at, 40, 0.01));
    check(!!ls && /\bon\b/.test(ls.cls) && !!debt && /curse/.test(debt.cls) && !/\bon\b/.test(debt.cls), `最後の抵抗 lit below 25%, 出血 a curse's notch at 40%, not draining below it (${JSON.stringify(r.marks)})`);
    await J(p, "T.reset(); G.player.cls = 'assault'; G.player.perks = ['assault_2b']; G.player.recalc(); G.player.hp = G.player.stats.maxHp * 0.3; return 1;"); await p.frames(3);
    r = await J(p, 'return T.read();');
    check(r.marks.length === 0, `畳みかけ: no notch on the HP bar (${JSON.stringify(r.marks)})`);

    // ---- 魔力障壁 waits for a time with nothing promised: it draws nothing
    await J(p, "T.reset(); G.player.perks = []; T.give(['d_shieldregen']); G.player.hp = G.player.stats.maxHp * 0.5; G.player.lastHurtT = G.game.time - 1.5; return 1;"); await p.frames(2);
    r = await J(p, 'return T.read();');
    check(!r.bands.length && !r.rows.length && !r.marks.length, `魔力障壁: nothing on the bar (${JSON.stringify([r.bands, r.rows, r.marks])})`);

    // ---- healing over time (a potion's regen): the band is what is left of it
    await J(p, "T.reset(); G.player.hp = G.player.stats.maxHp * 0.3; G.combat.temp('regen_h_regen', 10, { hpRegen: 3 }, '💉'); return 1;"); await p.frames(3);
    r = await J(p, "const x = T.read(); x.left = G.player.temps.get('regen_h_regen').t; return x;");
    const hot = Math.min(3 * r.left * r.hm / r.max * 100, 100 - (r.bands[0] ? r.bands[0].left : 0)); // (cut at max HP)
    check(r.bands.length === 1 && r.bands[0].hot && near(r.bands[0].w, hot, 1.2), `a regen potion: a band of what is still to come (${JSON.stringify(r.bands)}; want ${hot.toFixed(1)}%)`);

    // ---- dead (spectating in co-op): nothing
    await J(p, "T.reset(); T.give(['r_myth1', 'd_lifeline']); return 1;"); await p.frames(2);
    await J(p, 'G.player.dead = true; return 1;'); await p.frames(2);
    r = await J(p, 'return T.read();');
    check(!r.bands.length && !r.rows.length && !r.marks.length, 'dead: the guides are gone');
    await J(p, 'G.player.dead = false; return 1;');
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nHPGUIDE TEST FAILED (${fails.length})` : '\nHPGUIDE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
