'use strict';
// A room's first one free (meta.js M.free / M.freeLeft / M.useFree):
//  - the armour workshop (防具工房): its first enchantment re-roll free for anyone, a second too with 防具工房のリロール bought, the next
//    paid; counted per area (the next area gives them again); the run read back from its save does not give a used one again; an older
//    save's mark (the area alone) counts as one used
//  - the merchant's hall's workshop: paid with nothing bought, its first free with 防具工房のリロール (the second paid); its skill tome is
//    paid whatever is bought
//  - the training hall (修練場): its first level free, the next paid (tests/dojo_test.js walks it through the stele too)
//  - 練成所: no "3" said of the candidates; two ミシック pieces that could give back only themselves (妖精の小瓶 with 金剛砥石, the only two
//    consumables of the rarity) cannot be paired, two that can (two 妖精の小瓶, two ミシック armour pieces) can
// Shots (ROOMFREE_OUT, else E:/dev-work/abyssal-descent/out/roomfree): the workshop's 無料, the training hall's 無料, the meta row.
//   COOP_PORT=n COOP_W=1600 COOP_H=900 node tests/roomfree_test.js   (the browser on n+1; the size for the shots)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9881;
const OUT = process.env.ROOMFREE_OUT || 'E:/dev-work/abyssal-descent/out/roomfree';

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) { /* the shots are skipped below */ }
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    const shot = async (name) => { try { await sleep(1500); await p.frames(4); await p.shot(path.join(OUT, name)); console.log('     shot ' + name); } catch (e) { console.log('     (no shot ' + name + ': ' + e.message + ')'); } };
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.eval("G.Classes.remember('soldier'); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await sleep(800);
    await p.running(null, 90000);
    await p.eval("setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') G.game.state = 'playing'; }, 100); window.__toasts = []; { const t0 = G.ui.toast; G.ui.toast = function (t) { window.__toasts.push(String(t)); return t0.apply(this, arguments); }; } 1");
    // (the bought one switched on and off by the save's own mark, as M.buy leaves it)
    const meta = (on) => p.eval(`(() => { const m = G.save.data.meta; m.buy = m.buy || {}; if (${on}) m.buy.freeForge = 1; else delete m.buy.freeForge; return G.Meta.has('freeForge'); })()`);
    const enter = async (n, kind) => {
      await p.eval(`(() => { G.ui.clearScreen(); G.game.state = 'playing'; G.game.rewardPending = null; G.game.transitioning = false; G.game.area = ${n - 1}; G.game.enterArea(${n}, '${kind}'); return 1; })()`);
      await p.until(`G.game.stage === '${kind}' && !!G.world && !G.game.transitioning`, 60000);
      await sleep(600);
      await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); 1");
    };
    const giveArmour = "{ const P = G.player, a = G.Inv.makeArmor('ar_chest_plate_legendary'); P.equip.chest = a; P.recalc(); G.game.run.coins = 999999; window.__it = a; }";

    // ---- 1. the armour workshop, nothing bought: the first re-roll free, the second paid
    check(!(await meta(false)), 'nothing bought to start with');
    await enter(4, 'forge');
    await sleep(3500); // (the room's banner gone before the shots)
    const a = await J(`${giveArmour} const FG = G.Forge, GM = G.game, M = G.Meta, it = window.__it, c0 = GM.run.coins;
      const left0 = M.freeLeft('forge'), cost0 = FG.rerollCost(it); FG.roll(it, 0); const paid1 = c0 - GM.run.coins, cost1 = FG.rerollCost(it);
      const run = JSON.parse(JSON.stringify(GM.run)), r0 = GM.run; GM.run = run; const read = M.freeLeft('forge'); GM.run = r0;
      const c1 = GM.run.coins; FG.roll(it, 1); const paid2 = c1 - GM.run.coins;
      return { left0, cost0, paid1, cost1, paid2, read, mf: GM.run.metaFree, hint: G.Areas.TYPES.forge.hint };`);
    check(a.left0 === 1 && a.cost0 === 0 && a.paid1 === 0, `the workshop's first re-roll costs nothing, nothing bought (${a.left0} free, paid ${a.paid1})`);
    check(a.cost1 > 0 && a.paid2 === a.cost1, `...the second is paid (${a.paid2})`);
    check(a.read === 0, 'the run read back from its save does not give it again');
    check(/無料/.test(a.hint), `the gate's sign says so (${a.hint})`);
    // the screen: the button and the note, the first one still there
    await p.eval("G.game.run.metaFree = {}; G.Forge.open('ench'); document.querySelector('#screens [data-slot=\"0\"]').click(); 1");
    const s1 = await J("const b = document.getElementById('fg-roll'); return { btn: b && b.textContent, note: (document.querySelector('#screens .ns-card') || {}).textContent || '' };");
    check(/無料/.test(s1.btn) && /あと1回/.test(s1.note), `the screen: the button 無料, the note the free ones left (${s1.btn.trim()} / ${s1.note})`);
    await shot('forge_free_1.png');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- 2. with 防具工房のリロール bought: two free, the third paid; the next area gives them again; an older save's mark is one used
    check(await meta(true), '防具工房のリロール bought');
    const b = await J(`const FG = G.Forge, GM = G.game, M = G.Meta, it = window.__it; GM.run.metaFree = {};
      const left0 = M.freeLeft('forge'), paid = [];
      for (let k = 0; k < 3; k++) { const c = GM.run.coins, want = FG.rerollCost(it); FG.roll(it, 0); paid.push([c - GM.run.coins, want]); }
      const a0 = GM.area; GM.area = a0 + 1; const next = M.freeLeft('forge'); GM.area = a0;
      GM.run.metaFree = { forge: a0 }; const old = M.freeLeft('forge');
      GM.run.metaFree = { forge: a0 - 1 }; const oldOther = M.freeLeft('forge');
      GM.run.metaFree = {};
      return { left0, paid, next, old, oldOther };`);
    check(b.left0 === 2 && b.paid[0][0] === 0 && b.paid[1][0] === 0 && b.paid[2][0] > 0 && b.paid[2][0] === b.paid[2][1], `bought: the first two free, the third paid (${JSON.stringify(b.paid)})`);
    check(b.next === 2, `the next area gives them again (${b.next})`);
    check(b.old === 1 && b.oldOther === 2, `an older save's mark, this area alone: one used, one left (${b.old}); another area's: both left (${b.oldOther})`);
    await p.eval("G.Forge.open('ench'); document.querySelector('#screens [data-slot=\"1\"]').click(); 1");
    const s2 = await J("return { btn: document.getElementById('fg-roll').textContent, note: (document.querySelector('#screens .ns-card') || {}).textContent };");
    check(/無料/.test(s2.btn) && /あと2回/.test(s2.note), `the screen: two left (${s2.note})`);
    await shot('forge_free_2.png');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- 3. the merchant's hall: its workshop paid with nothing bought, its first free with it; the tome always paid
    await meta(false);
    await enter(6, 'shop');
    const c = await J(`${giveArmour} const FG = G.Forge, GM = G.game, M = G.Meta, it = window.__it; GM.run.metaFree = {};
      const lab = GM.wsLabel('forge'), free = M.free('forge'), c0 = GM.run.coins, want = FG.rerollCost(it, GM.WS_MUL); FG.roll(it, 0, GM.WS_MUL);
      return { lab, free, paid: c0 - GM.run.coins, want };`);
    check(c.lab !== '無料！' && !c.free && c.want > 0 && c.paid === c.want, `the merchant's hall's workshop, nothing bought: paid (${c.lab}, ${c.paid})`);
    await meta(true);
    const d = await J(`const FG = G.Forge, GM = G.game, M = G.Meta, it = window.__it; GM.run.metaFree = {};
      const lab0 = GM.wsLabel('forge'), left0 = M.freeLeft('forge'), paid = [];
      for (let k = 0; k < 2; k++) { const c = GM.run.coins, want = FG.rerollCost(it, GM.WS_MUL); FG.roll(it, 0, GM.WS_MUL); paid.push([c - GM.run.coins, want]); }
      return { lab0, left0, lab1: GM.wsLabel('forge'), paid, dojo: M.free('dojo') };`);
    check(d.lab0 === '無料！' && d.left0 === 1 && d.paid[0][0] === 0 && d.paid[1][0] > 0 && d.paid[1][0] === d.paid[1][1] && d.lab1 !== '無料！', `bought: its first free, its second paid (${d.lab0} -> ${d.lab1}, ${JSON.stringify(d.paid)})`);
    // the tome: paid, the bought one or not, the training hall's free one nowhere here
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.player.skills[1] = G.player.skills[1] || G.abilities.makeSlot('dash'); G.player.skills[1].lv = 0; G.game.useWorkshop('tome'); 1");
    const t = await J(`const rows = [...document.querySelectorAll('#screens .ns-lift')].map((e) => e.innerText.replace(/\\n/g, ' / ')), GM = G.game, c0 = GM.run.coins;
      const el = [...document.querySelectorAll('#screens .ns-lift')].find((e) => /Lv\\d+\\s*Lv\\d+/.test(e.innerText) && !e.classList.contains('no')); if (!el.classList.contains('on')) el.click(); document.querySelector('#screens [data-act="go"]').click();
      return { rows, free: rows.some((r) => /無料/.test(r)), paid: c0 - GM.run.coins, dojo: G.Meta.free('dojo') };`);
    check(!t.free && t.paid > 0 && !t.dojo && !d.dojo, `the merchant's hall's skill tome: paid with 防具工房のリロール bought (${t.paid}), never 無料`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await meta(false);

    // ---- 4. the training hall: the first level free, the next paid (and a shot of its menu)
    await enter(8, 'dojo');
    await sleep(3500);
    await p.eval("(() => { const P = G.player; G.game.run.coins = 999999; P.skills.forEach((s) => { if (s) s.lv = 0; }); P.pileTome = 0; G.Areas.runEvent(G.world.interactables.find((i) => i.ev && i.ev.id === 'dojo')); return 1; })()");
    await sleep(300);
    const e0 = await J("return { rows: [...document.querySelectorAll('#screens .ns-lift')].map((e) => e.innerText.replace(/\\n/g, ' / ')), text: document.querySelector('#screens').textContent };");
    check(e0.rows.length > 1 && e0.rows.every((r) => /無料/.test(r)), `the training hall: every row 無料 at first (${e0.rows[0]})`);
    check(/初回は無料/.test(e0.text), 'the stele says the first one is free');
    await shot('dojo_free.png');
    const UP = "const GM = G.game, P = G.player, s = P.skills.find(Boolean), up = () => { const e = document.querySelectorAll('#screens .ns-lift')[0]; if (!e.classList.contains('on')) e.click(); document.querySelector('#screens [data-act=\"go\"]').click(); };";
    const e1 = await J(`${UP} const c0 = GM.run.coins, lv0 = s.lv | 0; up(); return { free: c0 - GM.run.coins, lv0, lv1: s.lv | 0, want: G.Areas.skillUpCost(s) };`);
    await sleep(450); // (a second press within 350 ms of the first is not a second level: ui.js UI.quickGuard, once)
    Object.assign(e1, await J(`${UP} const c1 = GM.run.coins; up(); return { paid: c1 - GM.run.coins, lv2: s.lv | 0 };`));
    check(e1.free === 0 && e1.lv1 === e1.lv0 + 1 && e1.paid === e1.want && e1.paid > 0 && e1.lv2 === e1.lv1 + 1, `the first level free, the second paid (${JSON.stringify(e1)})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- 5. the meta table's row
    await p.eval("G.ui.clearScreen(); G.Meta.openTable(); 1"); await sleep(400);
    await p.eval("{ const b = document.querySelector('#screens [data-at=\"freeForge\"]'); if (b && !b.classList.contains('on')) b.click(); } 1"); await sleep(400); // (the new table tells of the one chosen: nuitable.js)
    const mt = await J("const el = document.querySelector('#screens .nb-one[data-id=\"freeForge\"]'); return { found: !!el, text: el ? el.textContent.replace(/\\s+/g, ' ').trim() : '' };");
    check(mt.found && /防具工房のリロール/.test(mt.text) && /無料/.test(mt.text) && /1回.*2回.*3回/.test(mt.text), `the meta table's row: 1 / 2 / 3 free an area (${mt.text})`);
    await shot('meta_row.png');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- 6. 練成所: the words, a pair that could give back only itself
    await J("const P = G.player; P.addItem('h_fairy', 2); P.addItem('u_chisel', 1); const ar = G.ARMOR.filter((x) => x.rarity === 'mythic').slice(0, 2); for (const x of ar) G.Inv.give(P, 'armor', x.id, 1); G.ui.refreshItems(); return 1;");
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; window.__toasts = []; G.Areas.useAlchemy(); 1"); await sleep(200);
    const f0 = await J("return { wait: (document.querySelector('#screens .ns-card') || {}).textContent || '', go: (document.getElementById('alch-go') || {}).textContent || '' };");
    check(!/3/.test(f0.wait) && /候補/.test(f0.wait) && !/3/.test(f0.go), `no "3" said of the candidates (${f0.wait.trim()} / ${f0.go.trim()})`);
    const tile = (name) => `[...document.querySelectorAll('#screens .ns-tile')].filter((b) => b.querySelector('.ns-tw > b').textContent === ${JSON.stringify(name)})`;
    const f1 = await J(`const t = [...${tile('妖精の小瓶')}.slice(0, 1), ...${tile('金剛砥石')}]; t[0] && t[0].click(); t[1] && t[1].click();
      return { n: t.length, sel: document.querySelectorAll('#screens .ns-tile.on').length, dis: !!(document.getElementById('alch-go') || {}).disabled, toast: window.__toasts.slice(-1)[0] || '' };`);
    check(f1.n >= 2 && f1.sel === 1 && f1.dis && /同じアイテムしか出ない/.test(f1.toast), `妖精の小瓶 and 金剛砥石 cannot be paired (${f1.n} there, ${f1.sel} chosen; ${f1.toast})`);
    const f3 = await J(`const n = () => document.querySelectorAll('#screens .ns-tile.on').length, un = () => { for (const k of [1, 0]) { const b = document.querySelector('#screens [data-off="' + k + '"]'); if (b) b.click(); } };
      un(); const t = ${tile('妖精の小瓶')}; t[0] && t[0].click(); t[1] && t[1].click(); const o = { n: t.length, sel: n(), dis: !!document.getElementById('alch-go').disabled }; un(); o.after = n(); return o;`);
    check(f3.n >= 2 && f3.sel === 2 && !f3.dis && f3.after === 0, `two 妖精の小瓶 can be paired: there is another of the rarity (${JSON.stringify(f3)})`);
    const ar = await J("return G.ARMOR.filter((x) => x.rarity === 'mythic').slice(0, 2).map((x) => x.name);");
    const f2 = await J(`const t = [...${tile(ar[0])}, ...${tile(ar[1])}]; t[0] && t[0].click(); t[1] && t[1].click();
      return { sel: document.querySelectorAll('#screens .ns-tile.on').length, dis: !!document.getElementById('alch-go').disabled, sub: (document.querySelector('#screens .ns-res') || {}).textContent || '' };`);
    check(f2.sel === 2 && !f2.dis && !/3/.test(f2.sub), `two ミシック armour pieces can be paired, remade into another (${f2.sub})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    check(p.errs.length === 0, 'no errors on the page' + (p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nROOMFREE TEST FAILED (${fails.length})` : '\nROOMFREE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
