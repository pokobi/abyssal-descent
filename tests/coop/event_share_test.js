'use strict';
// An encounter's people shared out between two players (js/coop/event.js, areas.js w.folk): two players on one machine (local channel, a little
// delay). Four people stand there, the same at the same places on both sides. Asked by both at once, one of them has the talk and the other
// reads who is talking; left, they are free. A deal made and they go from both screens, and both read what was chosen; the third talk is not
// to be had. An open talk is broken off by the ambush. The bard's song stands still in the area and runs in the next. The guest's line cut in
// a talk: whom it talked with is free, its chest is kept for it; back again, its count, who has gone and its chest are as they were.
// Sound off.
//   COOP_PORT=n [SHOTS=<folder>] node tests/coop/event_share_test.js [--lat=60] [--jit=30]   (SHOTS: drawn, with a few pictures of what is read)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const lat = +arg('lat', 60), jit = +arg('jit', 30);
const PORT = +process.env.COOP_PORT || 8798, SHOTS = process.env.SHOTS;
const MUTE = "try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {} 1";
const OFF = SHOTS ? '1' : 'G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1';
// keep a page playing and well (a card screen is answered with its first card; a talk is left alone), and write down what its log says
const KEEP = "clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'buff') { const c = document.querySelector('#screens :is(.card, .nu-card)'); if (c) { c.click(); c.click(); }; } else if (GM.state === 'paused' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } G.player.hp = G.player.stats.maxHp; }, 150);"
  + " if (!window.__said) { window.__said = []; const f = G.Coop.feed; G.Coop.feed = function (h) { window.__said.push(String(h).replace(/<[^>]+>/g, '')); return f.apply(this, arguments); }; window.__toast = []; const t = G.ui.toast; G.ui.toast = function (x) { window.__toast.push(String(x)); return t.apply(this, arguments); }; } G.game.dev = { god: true, speed: 1 }; 1";
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const shot = async (pg, name) => { if (!SHOTS) return; require('fs').mkdirSync(SHOTS, { recursive: true }); await pg.shot(path.join(SHOTS, name + '.png')); };
  try {
    const room = 'S' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = `&local=1&lat=${lat}&jit=${jit}`;
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await h.eval(MUTE); await sleep(300);
    const gUrl = `http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`;
    let g = await ch.page(gUrl);
    await g.booted(); await g.eval(MUTE);
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval(OFF);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.world && G.game.area >= 1 && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) { await pg.running(); await pg.eval(KEEP); }

    const into = async (n, kind) => {
      for (const pg of [h, g]) await pg.eval('clearInterval(window.__pin); 1');
      await h.eval(`G.game.transitioning = false; G.Coop.go(${n}, '${kind}'); 1`);
      await g.until(`G.game.area === ${n} && G.game.stage === "${kind}" && G.Coop.fpOk !== undefined`, 60000);
      for (const pg of [h, g]) await pg.running();
      await sleep(1500);
    };
    const swap = async (i, id) => { for (const pg of [h, g]) await pg.eval(`G.world.folk[${i}].ev = G.Areas.EVENTS.find((e) => e.id === '${id}'); 1`); };
    // a page's player before person i, held there, looking at them
    const stand = async (pg, i) => { await pg.eval(`(() => { const P = G.player, q = G.world.folk[${i}].pos, y = P.pos.y; clearInterval(window.__pin); window.__pin = setInterval(() => { P.pos.x = q.x; P.pos.z = q.z + 1.3; P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; }, 50); P.pos.set(q.x, y, q.z + 1.3); })(); 1`); await sleep(400); };
    const press = (pg, i) => pg.eval(`G.Areas.runEvent(G.world.folk[${i}]); 1`);
    const talking = (pg) => pg.eval("G.game.state === 'modal'");
    // (a page with no hold of the pointer stands paused for a moment now and then: asked again)
    const talk = async (pg, i) => { await stand(pg, i); for (let k = 0; k < 5; k++) { if (await pg.eval("G.game.state === 'playing'")) await press(pg, i); if (await pg.until("G.game.state === 'modal'", 1200).catch(() => 0)) return true; } return false; };
    const pick = (pg, label) => pg.eval(`(() => { const c = [...document.querySelectorAll('#screens :is(.choice, #c-cancel)')].find((x) => x.textContent.includes('${label}')); if (!c) return false; c.click(); if (c.classList.contains('on')) c.click(); return true; })()`);
    const leave = (pg) => pick(pg, '立ち去る');
    const note = (pg, i) => pg.eval(`G.Areas.folkNote(G.world.folk[${i}])`);
    const gone = async (i) => (await h.eval(`!!G.world.folk[${i}].used`)) && (await g.eval(`!!G.world.folk[${i}].used`));
    const said = (pg) => pg.eval('window.__said.slice(-1)[0] || ""');
    const coins = async () => { for (const pg of [h, g]) await pg.eval('G.game.run.coins += 5000; 1'); };
    const chest = (pg) => pg.eval("G.world.interactables.findIndex((x) => x.type === 'chest')");
    const deals = (pg) => pg.eval('JSON.stringify(G.game.run.deals || null)');

    // ---------------- who stands there ----------------
    await into(2, 'event'); await coins();
    check(await g.eval('G.Coop.fpOk === true'), 'both sides built the encounter alike');
    const who = "JSON.stringify(G.world.folk.map((f) => [f.ev.id, Math.round(f.pos.x * 100), Math.round(f.pos.z * 100)]))", fh = await h.eval(who);
    check(JSON.parse(fh).length === 4 && fh === await g.eval(who), 'four people, the same at the same places on both sides ' + fh);
    check(new Set(JSON.parse(fh).map((x) => x[0])).size === 4, 'no two of them the same');
    await swap(0, 'veteran'); await swap(1, 'bard'); await swap(2, 'gambler'); await swap(3, 'ambush');

    // ---------------- one at a time ----------------
    await stand(h, 0); await stand(g, 0);
    await Promise.all([press(g, 0), press(h, 0)]); await sleep(900);
    const a = await talking(h), b = await talking(g);
    check(a !== b, `asked by both at once: one talk (${a ? 'the host' : ''}${b ? 'the guest' : ''})`);
    const T = a ? h : g, N = a ? g : h, nm = a ? 'Host' : 'Guest';
    check(await note(N, 0) === `${nm} が話し中` && await note(T, 0) === '', 'the other is told who is talking: ' + await note(N, 0));
    check(await N.until(`(G.ui.el.interact.textContent || '').includes('${nm} が話し中') && !G.ui.el.interact.classList.contains('hidden')`, 3000).catch(() => false), 'and reads it before them'); await shot(N, 'busy');
    await press(N, 0); await sleep(600);
    check(!(await talking(N)), 'and cannot speak to them');
    await leave(T); await sleep(600);
    check(await note(N, 0) === '' && !(await gone(0)) && await deals(T) === 'null', 'left without a deal: free again, nothing counted');

    // ---------------- two deals each ----------------
    check(await talk(g, 0) && await pick(g, '稽古'), 'the guest takes the lesson'); await sleep(900);
    check(await gone(0), 'the soldier goes from both screens');
    check(/Guest：老兵 — 稽古を受ける$/.test(await said(h)) && /Guest：老兵 — 稽古を受ける$/.test(await said(g)), 'both read it: ' + await said(h)); await shot(h, 'log');
    // the song, and how long it lasts
    check(await talk(h, 1) && await pick(h, '歌を聴く'), 'the host hears the song'); await sleep(600);
    const song = () => h.eval("(() => { const t = G.player.temps.get('bard'); return t ? t.t : -1; })()");
    const s0 = await song(); await h.gameFor(2); const s1 = await song();
    check(s0 > 0 && s1 === s0, `the song stands still in here (${s0} / ${s1})`);
    // the gambler: what the dice said is told
    check(await talk(g, 2), 'the guest speaks to the gambler'); await g.eval('window.__r = Math.random; Math.random = () => 0.05; 1');
    await pick(g, '賭ける'); await g.eval('Math.random = window.__r; 1'); await sleep(900);
    check(/Guest：.+ — 賭けに(勝った|負けた)$/.test(await said(h)), 'how the wager went is told: ' + await said(h));
    check(await deals(g) === '[2,2]', 'two deals of the guest counted ' + await deals(g));
    await stand(g, 3); await press(g, 3); await sleep(600);
    check(!(await talking(g)) && await note(g, 3) === '取引は1人2回まで' && await note(h, 3) === '', 'no third: ' + await note(g, 3)); await shot(g, 'twice');

    // ---------------- the ambush breaks a talk off; the guest's chest; its line cut ----------------
    await into(3, 'event'); await coins();
    check(await deals(g) === 'null', 'the next encounter is counted afresh');
    await swap(0, 'ambush'); await swap(1, 'veteran'); await swap(2, 'cartographer'); await swap(3, 'gambler');
    check(await talk(g, 1), 'the guest is in a talk'); const tg = await g.eval('window.__toast.length');
    check(await talk(h, 0) && await pick(h, '近づく'), 'the host springs the ambush');
    await g.until("G.game.state !== 'modal'", 4000).catch(() => {});
    // (that it let go has to reach the host too)
    { let r; for (let i = 0; i < 20; i++) { r = [await talking(g), await note(h, 1), await g.eval(`window.__toast.slice(${tg}).some((x) => x.includes('罠だ'))`)]; if (!r[0] && r[1] === '' && r[2]) break; await sleep(150); }
      check(!r[0] && r[1] === '' && r[2], 'the guest\'s talk is broken off, it is told why, and the soldier is free ' + JSON.stringify(r)); }
    await sleep(1500);
    await h.eval("for (const e of G.enemies.list) if (e.alive && !e.custom && !e.ally) G.combat.damageEnemy(e, 1e7, { src: 'bullet', pos: e.centerPos() }); 1");
    await g.until("G.world.interactables.some((x) => x.type === 'chest')", 8000).catch(() => {}); await sleep(500);
    check(await g.eval(`G.game.chestOf(G.world.interactables[${await chest(g)}])`) === 'Host', 'the ambush\'s chest is the host\'s');
    check(await talk(g, 2) && await pick(g, '地図を買う'), 'the guest buys the map'); await sleep(1500);
    const mapAt = await g.eval("G.world.interactables.map((x, i) => (x.type === 'chest' ? i : -1)).filter((i) => i >= 0).pop()");
    check(await h.eval(`G.game.chestOf(G.world.interactables[${mapAt}])`) === 'Guest' && !(await h.eval(`G.game.mayOpen(G.world.interactables[${mapAt}])`)), 'its chest is the guest\'s alone');
    check(await talk(g, 3) && await note(h, 3) === 'Guest が話し中', 'the guest in a talk again');
    await sleep(800);
    await g.close();
    await h.until('G.Coop.players.size === 1', 30000).catch(() => {}); await sleep(500);
    check(await note(h, 3) === '', 'its line cut: the one it talked with is free');
    check(await h.eval(`G.game.chestOf(G.world.interactables[${mapAt}])`) === 'Guest', 'its chest is kept for it');
    g = await ch.page(gUrl);
    await g.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.game.area === 3 && G.Coop.fpOk !== undefined', 90000);
    await g.eval(MUTE); await g.eval(OFF); await g.running(); await g.eval(KEEP); await sleep(1500);
    await swap(1, 'veteran'); await swap(3, 'gambler');
    check(await g.eval('G.world.folk.length') === 4 && await gone(0) && await gone(2) && !(await gone(1)), 'back: as many people, the same ones gone');
    check(await deals(g) === '[3,1]', 'and its one deal counted still ' + await deals(g));
    check(await h.eval(`G.game.chestOf(G.world.interactables[${mapAt}])`) === 'Guest' && await g.eval(`G.world.interactables[${mapAt}].type === 'chest' && G.game.chestOf(G.world.interactables[${mapAt}]) === ''`), 'its chest is its own again');
    await g.standAt(mapAt);
    await g.eval(`(() => { const it = G.world.interactables[${mapAt}]; it.opened = true; it.openAnim = 0; G.game.spillChest(it); })(); 1`);
    await g.until('!!G.Chest.open()', 5000).catch(() => {});
    const out = +(await g.eval("(() => { const c = G.Chest.open() && G.Inv.openCont; if (!c) return -1; const n = c.items.length; G.Chest.takeAll(); return n - c.items.length; })()")); check(out > 0, `and it opens it and takes what is in it (${out})`);
    check(await talk(g, 1) && await pick(g, '稽古'), 'one more deal'); await sleep(900);
    check(await deals(g) === '[3,2]' && await note(g, 3) === '取引は1人2回まで', 'and that was its second');

    // ---------------- the song in the next area ----------------
    await into(4, 'combat'); const s2 = await song(); await h.gameFor(2); const s3 = await song();
    check(s2 > 0 && s3 < s2 && s3 > s2 - 6, `out of there the song runs (${s2} / ${s3})`);
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 4).join(' | '));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 4).join(' | '));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nEVENT SHARE TEST FAILED (${fails.length})` : '\nEVENT SHARE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
