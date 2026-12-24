'use strict';
// 試練の祠 in co-op (js/shrine.js, js/coop/sync.js): the stones left on the stand after a trial won, as players come and go.
//   1. won with two in: a third comes in while the host still has its stone on the stand - quietly (no bell, no banner, no veil), the
//      trial seen as won, the stones left free to choose
//      (and one who has a stone's skill at its highest level cannot choose that stone; the others still can: 2)
//   2. the two guests choose the same stone at once: one of them has it, the same on every screen
//   3. the one who has it goes without taking it: the stone stands up on the stand again, the other can choose it; the one gone's faint
//      stone is gone from the others' screens
//   4. the host takes its own stone (done on the host); one comes in after that (the one gone, back under the same name): it is told the
//      trial is won, not left with stones that would begin it again; the host's stone, taken, is not shown to it
//   5. it chooses one; the other guest, with none, goes: those left all have one, and the stone still free goes to dust on every screen
//   COOP_PORT=9910 node tests/coop/shrine_coop_test.js     (the page on 9910, the browser's port 9911)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9910;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const pages = [];
  try {
    const q = '&local=1&lat=30&jit=10', room = 'S' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    // (every page builds the shrine in the first area, none a skilled foe: the same world on every screen; the banners it puts up counted)
    const prep = "G.Shrine.planned = () => true; G.FoeSkill.planned = () => false; G.FoeSkill._resetPlan(); G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); window.__bn = []; { const b0 = G.ui.banner; G.ui.banner = function (t, s) { window.__bn.push(t); return b0.apply(this, arguments); }; } 1";
    const open = async (n, host) => { const pg = await ch.page(url(n, host)); pages.push(pg); await pg.until('window.G && G.Shrine && G.FoeSkill && G.ui && G.ui.banner', 90000); await pg.eval(prep); return pg; };
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    // how the shrine stands on a page: its phase, who has which, the stones standing free to choose, those gone to dust, the faint ones
    const look = (pg) => J(pg, `const st = G.Shrine.st; if (!st) return null; return { ph: st.phase, as: st.as || {}, o: st.offers, free: st.stones.filter((s) => !s.gone && s.back && !s.hide && !s.crumble).map((s) => s.i),
      dust: st.stones.filter((s) => s.crumble || (s.gone && st.dust && st.dust[s.i])).map((s) => s.i), gh: G.SkillStone.ghosts.filter((t) => t.shrine).map((t) => t.owner), mine: G.SkillStone.list.filter((t) => t.shrine && !t.gone).map((t) => t.id),
      walls: !!(st.fence && st.fence.cols.some((c) => c.alive)), bn: window.__bn.filter((t) => /試練/.test(t)), me: G.Coop.id };`);
    // (what each page heard of the shrine from the host, and the host's word of one gone: told when a check fails)
    const spy = "if (!window.__osoLog) { window.__osoLog = []; const K = G.Coop, h0 = K.handlers.oso; K.handlers.oso = function (m) { window.__osoLog.push(JSON.stringify(m.as) + '/' + m.s); return h0.apply(this, arguments); }; const l0 = G.Shrine.left; G.Shrine.left = function (id) { window.__osoLog.push('left ' + id + ' ' + JSON.stringify(G.Shrine.st && G.Shrine.st.as)); return l0.apply(this, arguments); }; } 1";
    const enter = async (pg, id) => { await pg.until(`window.G && G.Coop && G.Coop.id ${id ? '=== ' + id : '>= 1'} && G.game.run && G.Coop.fpOk !== undefined`, 120000); await pg.eval(off); await pg.eval('G.game.dev = { god: true, speed: 1 }; 1'); await pg.eval(spy); await pg.running(); };

    const h = await open('Host', true);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    let a = await open('GuestA');
    await a.booted();
    await a.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    await h.eval(off); await a.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await a.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    await a.eval('G.game.dev = { god: true, speed: 1 }; 1');
    for (const pg of [h, a]) { await pg.eval(spy); await pg.running(); }
    check(await a.eval('G.Coop.fpOk') === true, 'the guest builds the same world, shrine and all');
    const s0 = await look(h);
    if (!s0) throw new Error('no shrine in the first area (the test asks for one: SH.planned)');
    await a.until('G.Shrine.st && G.Shrine.st.offers', 20000);
    check(s0.o.length === 3 && JSON.stringify((await look(a)).o) === JSON.stringify(s0.o), `the stand's stones, the same on both (${s0.o.join(', ')})`);

    // the trial: begun by the host on its first stone, its foes put down wave on wave
    await h.eval('G.Shrine.begin(0, 0); 1');
    const killAll = "(() => { let n = 0; for (const e of G.Shrine.st.foes.slice()) if (e.alive && !e.dying) { e.hp = 0; G.combat.killEnemy(e, { src: 'bullet', pos: e.centerPos() }, 0); n++; } return n; })()";
    for (let i = 0; i < 80 && await h.eval("G.Shrine.st.phase !== 'won'"); i++) { await h.eval(killAll); await sleep(250); }
    check(await h.eval("G.Shrine.st.phase") === 'won', 'won on the host');
    await a.until("G.Shrine.st.phase === 'won'", 15000).catch(() => {});
    const w1 = await look(a);
    check(w1.ph === 'won' && w1.bn.includes('試練を越えた') && JSON.stringify(w1.free) === '[1,2]', `won on the guest who was there, with its banner; the stones 1 and 2 stand free (${JSON.stringify(w1)})`);
    const mx = await J(a, "const SH = G.Shrine, st = SH.st, P = G.player, A = G.abilities, was = P.skills[1]; P.skills[1] = A.makeSlot(st.offers[1]); P.skills[1].lv = A.MAXLV; G.ui.showInteract(null); SH.prompt({ s: st.stones[1], claim: true }, { hit: () => true }); const el = G.ui.el.interact, r = { key: !!el.querySelector('.ip-key'), says: el.textContent.includes('最大レベル'), asked: G.game.state === 'modal' }; SH.claim(1); P.skills[1] = was || null; G.ui.showInteract(null); return r;");
    await sleep(500);
    check(!mx.key && mx.says && !mx.asked && Object.keys((await look(h)).as).length === 1, `a guest who has the skill of stone 1 at its highest level cannot choose it (${JSON.stringify(mx)})`);

    // 1. a third comes in while the host's stone still stands on the stand
    let b = await open('GuestB');
    await enter(b, 2);
    await b.until("G.Shrine.st && G.Shrine.st.phase === 'won'", 20000).catch(() => {});
    await b.gameFor(0.6);
    const b1 = await look(b);
    check(!!b1 && b1.ph === 'won' && !b1.bn.length && !b1.walls, `come in after it was won: won, quietly - no banner (${b1 && JSON.stringify(b1.bn)}), no veil (${b1 && b1.walls}), phase ${b1 && b1.ph}`);
    check(!!b1 && JSON.stringify(b1.free) === '[1,2]' && b1.gh.includes(0), `and the stones 1 and 2 free to choose, the host's seen faint on the stand (${b1 && JSON.stringify({ free: b1.free, gh: b1.gh })})`);

    // 2. both guests choose stone 1 at once
    await Promise.all([a.eval('G.Shrine.claim(1); 1'), b.eval('G.Shrine.claim(1); 1')]);
    await sleep(1500);
    const h2 = await look(h), a2 = await look(a), b2 = await look(b);
    const who = Object.keys(h2.as).filter((k) => h2.as[k] === s0.o[1]).map(Number);
    check(who.length === 1 && (who[0] === 1 || who[0] === 2) && Object.keys(h2.as).length === 2, `the same stone chosen by both at once: one has it (${JSON.stringify(h2.as)})`);
    check(JSON.stringify(a2.as) === JSON.stringify(h2.as) && JSON.stringify(b2.as) === JSON.stringify(h2.as) && JSON.stringify(a2.free) === '[2]' && JSON.stringify(b2.free) === '[2]', `and every screen says so; only stone 2 stands free (${JSON.stringify([a2.free, b2.free])})`);
    const W = who[0], winner = W === 1 ? a : b, loser = W === 1 ? b : a, Lid = W === 1 ? 2 : 1;

    // 3. the one who has it goes without taking it
    await winner.close(); pages.splice(pages.indexOf(winner), 1);
    await h.until(`!G.Coop.players.has(${W})`, 40000);
    await sleep(1200);
    const h3 = await look(h), l3 = await look(loser);
    check(h3.as[W] === undefined && JSON.stringify(h3.free) === '[1,2]', `gone without taking it: the host gives the stone back to the stand (${JSON.stringify({ as: h3.as, free: h3.free })})`);
    if (l3.as[W] !== undefined) console.log('     host heard', await h.eval('JSON.stringify(window.__osoLog)'), '\n     the other heard', await loser.eval('JSON.stringify(window.__osoLog)'));
    check(l3.as[W] === undefined && JSON.stringify(l3.free) === '[1,2]' && !l3.gh.includes(W), `and the other sees it stand free again, the faint stone of the one gone gone too (${JSON.stringify({ as: l3.as, free: l3.free, gh: l3.gh })})`);

    // 4. the host takes its own; one comes in after that
    await h.eval("(() => { const P = G.player; P.skills[2] = null; P.skills[3] = null; G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()");
    const took = await h.eval('G.SkillStone.take(G.SkillStone.list.find((q) => q.shrine && !q.gone && !q.ghost))');
    await h.gameFor(1.5);
    await h.eval("if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
    check(took && await h.eval('G.Shrine.st.phase') === 'done', `the host takes its stone: done on the host (${await h.eval('G.Shrine.st.phase')})`);
    await sleep(800);
    check(!(await look(loser)).gh.includes(0), "the host's faint stone gone from the guest's screen");
    const back = W === 1 ? 'GuestA' : 'GuestB';
    const c = await open(back);
    await enter(c);
    const Cid = await c.eval('G.Coop.id');
    await c.until("G.Shrine.st && G.Shrine.st.phase === 'won'", 20000).catch(() => {});
    await c.gameFor(0.6);
    const c4 = await look(c);
    check(!!c4 && c4.ph === 'won' && !c4.bn.length && !c4.walls, `come in after the host took its stone: won, quietly (phase ${c4 && c4.ph}, banners ${c4 && JSON.stringify(c4.bn)}) - it used to stay idle, its stones offering a new trial`);
    check(!!c4 && JSON.stringify(c4.free) === '[1,2]' && !c4.gh.includes(0), `the stones 1 and 2 free to choose, the host's (taken) not shown (${c4 && JSON.stringify({ free: c4.free, gh: c4.gh })})`);

    // 5. it chooses stone 2; the other guest, with none, goes - the one left free goes to dust
    await c.eval('G.Shrine.claim(2); 1');
    await sleep(1500);
    const h5 = await look(h);
    check(h5.as[Cid] === s0.o[2] && JSON.stringify(h5.free) === '[1]', `the one come in chooses stone 2 (${JSON.stringify(h5.as)}); stone 1 still free for the other`);
    const cm = await look(c);
    check(cm.mine.includes(s0.o[2]), `its own stone stands out of the stand for it (${cm.mine})`);
    await loser.close(); pages.splice(pages.indexOf(loser), 1);
    await h.until(`!G.Coop.players.has(${Lid})`, 40000);
    await sleep(1500);
    const h6 = await look(h), c6 = await look(c);
    check(!h6.free.length && h6.dust.includes(1), `one with none gone, everyone left has one: stone 1 goes to dust on the host (${JSON.stringify({ free: h6.free, dust: h6.dust })})`);
    check(!c6.free.length && c6.dust.includes(1), `and on the guest's screen (${JSON.stringify({ free: c6.free, dust: c6.dust })})`);
    const errs = pages.flatMap((pg) => pg.errs);
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 600));
  } finally { for (const pg of pages) await pg.close(); ch.close(); srv.close(); }
  console.log(fails.length ? `\nSHRINE COOP TEST FAILED (${fails.length})` : '\nSHRINE COOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
