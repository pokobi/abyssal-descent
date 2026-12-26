'use strict';
// One of a few, for good (js/nuipick.js, nuishop.js, nuisp.js). On a phone what is pressed lights up, another pressed takes the light over,
// and the button under them (dull until something is lit) takes it: a boon, a perk, a trade's result, the skill given up, the prayer's room,
// the posters, the workshop's candidates. The screen is not built again in between. On a PC a second click on what is lit takes it too.
//   COOP_PORT=9911 node tests/mpick_test.js      SHOTS=<dir>: a picture of each
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9947, SHOTS = process.env.SHOTS;
const PLAY = "window.play = () => { G.game._keepModal = false; G.game._swapOpen = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game._boonUp = false; G.game.rewardPending = false; window.__got = null; }; window.__ids = () => G.SKILLS.filter((s) => !s.ult && !s.mythic).map((s) => s.id); 1";
// [name, how it comes up, what is pressed, what was taken (null: nothing yet) after the second then the first of them was lit]
const CARD = '#screens .nu-card:not(.np-new)';
const LIST = [
  ['boon', "G.game.state = 'buff'; G.ui.buffSelect([G.BUFFS[1], G.BUFFS[6], G.BUFFS[9]], { reroll: { free: 1, cost: 1, afford: true }, onPick: (b) => { window.__got = b.id; }, onReroll() {} })", CARD, 'window.__got', 'G.BUFFS[1].id'],
  ['long boons', "{ const L = G.BUFFS.filter((b) => b.skill && G.RARITY[b.rarity]).sort((a, b) => b.desc.length - a.desc.length); G.game.state = 'buff'; G.ui.buffSelect(L.slice(0, 6), { reroll: { free: 0, cost: 200, afford: true }, onPick: (b) => { window.__got = b.id; }, onReroll() {} }); window.__b0 = L[0].id; }", CARD, 'window.__got', 'window.__b0'],
  ['trade result', "G.game.state = 'modal'; G.ui.cardSelect([0, 1, 2].map((i) => ({ icon: G.WEAPONS[i].icon, label: G.WEAPONS[i].name, sub: '', rar: 'rare', onPick() { window.__got = i + 1; } })), { title: 'TRANSMUTATION', sub: '練成結果を選択' })", CARD, 'window.__got', '1'],
  ['perk', "{ const C = G.Classes; C.perkDue = () => (G.player.perks.length ? 0 : 1); G.player.perks = []; C._offering = false; C.offerPerks(null); }", '#screens .nu-pk', 'G.player.perks[0]', 'G.Classes.PERKS[G.player.cls][0][0].id'],
  ['skill given up', "{ const P = G.player, ids = __ids(); for (let i = 1; i < 5; i++) P.skills[i] = G.abilities.makeSlot(ids[i]); G.game.skillSwap(ids[6], { trade: true, onPick: (i) => { window.__got = i; } }); }", CARD, 'window.__got', '1'],
  ['prayer', "window.__it = {}; G.player.hp = 1; G.Areas.useShrine(window.__it)", '#screens .choice', 'window.__it.used ? 1 : null', '1'],
  ['workshop', "G.game.run.coins = 99999; { const it = G.Inv.make('armor', G.ARMOR.find((a) => a.rarity === 'rare' && !a.mythic).id, 1); G.Inv.give(G.player, 'armor', it.id, 1); } G.Forge.open('ench'); document.querySelector('#screens [data-slot=\"0\"]').click(); document.querySelector('#fg-roll').click()", '#screens .ns-cand', "document.querySelector('#screens .ns-cand') ? null : 1", '1'],
];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const open = async (phone) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${phone ? 'mobile=1' : 'pc=1'}`);
    if (phone) await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await p.send('Emulation.setDeviceMetricsOverride', { width: phone ? 844 : 1600, height: phone ? 390 : 900, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.renderer.compile = () => {}; G.Warm = null; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.running(undefined, 120000); await sleep(800);
    await p.eval(PLAY + "; G.enemies.clear(); if (G.game.objective) G.game.objective = null; G.game.waves = null; G.game.spawnT = 1e9; play(); 1");
    return p;
  };
  try {
    const m = await open(true);
    const tap = async (js) => {
      const at = await m.eval(`(() => { const e = ${js}; if (!e) return ''; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 60), t = document.elementFromPoint(x, y); return JSON.stringify([x, y, !!t && (e === t || e.contains(t))]); })()`);
      if (!at) return false; const [x, y, hit] = JSON.parse(at);
      await m.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x, y }] }); await sleep(60);
      await m.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(180); return hit;
    };
    const GO = "document.querySelector('#screens :is(.nu-pickgo, [data-act=\"take\"])')";
    const look = async (sel, got) => JSON.parse(await m.eval(`(() => { const L = [...document.querySelectorAll(${JSON.stringify(sel)})], g = ${GO}, r = g && g.getBoundingClientRect(); return JSON.stringify({ n: L.length, lit: L.map((e, i) => (e.classList.contains('on') ? i : -1)).filter((i) => i >= 0), go: !!g, off: !!g && (g.disabled || g.classList.contains('none')), h: r && Math.round(r.height), inside: !!r && r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= innerWidth + 0.5, got: (${got}) ?? null, same: L[0] === window.__e0 }); })()`));
    // (a screen still coming in is a little smaller than it is: on a busy machine that goes on past the wait)
    const still = () => m.until("!document.getElementById('screens').getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect && isFinite(a.effect.getComputedTiming().endTime))", 8000).catch(() => {});
    for (const [w, h] of [[844, 390], [667, 375]]) {
      await m.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(300); await m.eval('window.__mobile.layout(); 1'); await sleep(400);
      for (const [name, up, sel, got, want] of LIST) {
        await m.eval(`play(); ${up}; 1`); await sleep(1100); await still();
        const el = (i) => `document.querySelectorAll(${JSON.stringify(sel)})[${i}]`;
        await m.eval(`window.__e0 = ${el(0)}; 1`);
        const a = await look(sel, got); await tap(GO); const b = await look(sel, got);
        check(a.n >= 2 && a.go && a.off && !a.lit.length && b.got === null, `${w} ${name}: nothing lit, the button there and dull, a tap on it takes nothing (${JSON.stringify(a)})`);
        check(a.h >= 43 && a.inside, `${w} ${name}: the button is a finger high and on the screen (${a.h} px)`);
        const h1 = await tap(el(1)), c = await look(sel, got);
        check(h1 && c.lit.join() === '1' && !c.off && c.got === null && c.same, `${w} ${name}: a tap lights the second and takes nothing (${JSON.stringify(c)})`);
        const h0 = await tap(el(0)), d = await look(sel, got);
        check(h0 && d.lit.join() === '0' && !d.off && d.got === null && d.same && d.inside, `${w} ${name}: another tapped, the light goes over, the cards the same ones (${JSON.stringify(d)})`);
        if (SHOTS) await m.shot(path.join(SHOTS, `pick_${name.replace(/ /g, '_')}_${w}.png`));
        const hg = await tap(GO); await sleep(700);
        const e = JSON.parse(await m.eval(`JSON.stringify({ got: (${got}) ?? null, want: ${want} })`));
        check(hg && e.got === e.want, `${w} ${name}: the button takes the one lit (${JSON.stringify(e)})`);
      }
      // the posters: as many as are wanted, one more takes the oldest one's place
      await m.eval("play(); { const run = G.game.run; run.bounty = { k: 7, w: 2, s: 'due', p: null, t: [], o: [] }; G.Bounty.ask(run); window.__p = run.bounty.p.slice(); } 1"); await sleep(1100);
      const B = '#screens .np-bty', bg = "G.game.run.bounty.t.length ? G.game.run.bounty.t.map((t) => window.__p.indexOf(t.id)).join() : null", be = (i) => `document.querySelectorAll('${B}')[${i}]`;
      await m.eval(`window.__e0 = ${be(0)}; 1`);
      await tap(be(0)); const p1 = await look(B, bg); await tap(be(1)); const p2 = await look(B, bg); await tap(be(2)); const p3 = await look(B, bg);
      check(p1.n === 3 && p1.lit.join() === '0' && p1.off && p2.lit.join() === '0,1' && !p2.off && p3.lit.join() === '1,2' && !p3.off && p3.got === null && p3.inside && p3.h >= 43, `${w} posters: one sealed, the button waits; two, it does not; a third takes the first one's place (${JSON.stringify([p1, p2, p3])})`);
      if (SHOTS) await m.shot(path.join(SHOTS, `pick_posters_${w}.png`));
      await tap(GO); await sleep(900);
      const pt = await m.eval(bg); check(pt === '1,2', `${w} posters: the button takes the two (${pt})`);
    }
    // a reroll: new cards, nothing lit
    await m.eval("play(); G.game.run.coins = 99999; G.game.offerBuffs(false); 1"); await sleep(1100);
    await tap("document.querySelectorAll('#screens .nu-card')[1]"); const r1 = await look(CARD, 'null'); await tap("document.querySelector('#bs-reroll')"); await sleep(700); const r2 = await look(CARD, 'null');
    check(!r1.off && r2.off && !r2.lit.length, `a reroll puts the light out (${JSON.stringify([r1, r2])})`);
    // the way out is the foot's button, no row of its own; a counter's lines are lit first too: no slip of a thumb pays or sells
    await m.eval("play(); window.__it = {}; G.Areas.useShrine(window.__it); 1"); await sleep(500);
    const s1 = await m.eval("JSON.stringify([document.querySelector('#screens #c-cancel').textContent, [...document.querySelectorAll('#screens .choice b')].map((e) => e.textContent)])");
    const sc = await tap("document.querySelector('#screens #c-cancel')"); await sleep(300);
    check(JSON.parse(s1)[0] === '立ち去る' && !JSON.parse(s1)[1].includes('立ち去る') && sc && await m.eval("G.game.state !== 'modal' && !window.__it.used"), `the prayer's room is left by the button at the foot ${s1}`);
    await m.eval("play(); G.game.modal('🏦 銀行', '', [{ icon: '📥', label: '預ける', onPick: () => { window.__got = 1; } }, { icon: '📤', label: '引き出す', onPick: () => { window.__got = 2; } }]); 1"); await sleep(400);
    check(await tap("document.querySelectorAll('#screens .choice')[1]") && await m.eval('window.__got == null') && await tap(GO) && (await sleep(500), await m.eval('window.__got === 2')), 'a counter: a tap lights the line, the button answers');
    check(!m.errs.length, 'a phone: no errors ' + m.errs.slice(0, 3).join(' | ').slice(0, 400));
    await m.close();
    const p = await open(false);
    for (const [name, up, sel, got, want] of LIST) {
      await p.eval(`play(); ${up}; 1`); await sleep(700);
      const one = await p.eval(`(() => { const c = document.querySelectorAll(${JSON.stringify(sel)})[0]; c.click(); const l = c.classList.contains('on') && ((${got}) ?? null) === null; c.click(); return l; })()`); await sleep(900);
      const e = JSON.parse(await p.eval(`JSON.stringify({ got: (${got}) ?? null, want: ${want} })`));
      check(one && e.got === e.want, `PC ${name}: a click lights it, a second one takes it (${JSON.stringify(e)})`);
    }
    check(!p.errs.length, 'a PC: no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { check(false, 'the test stopped: ' + ((e && e.stack) || e)); }
  finally { try { await ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\nMPICK TEST FAILED (${fails.length})` : '\nMPICK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
