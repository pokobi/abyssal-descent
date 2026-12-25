'use strict';
// The transmutation hall (areas.js useAlchemy / alchOpenResult): two of a rarity make one of the next, legendary included.
// Two legendary pieces of armour, guns or attachments: every one of the three results is ミシック, with no "nothing higher" warning first;
// two epics still make a legendary; two ミシック are remade within ミシック (the warning comes first, the results are others than the two).
//   node tests/alch_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9899;

const PAGE = `
window.T = {
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  // nothing carried but what the case gives
  bare() {
    const P = G.player; P.resetRun(); P.recalc(); G.game.run.alch = null; // (a brew looked at and not picked from is owed: forgotten here)
    G.Inv.clearItems(P, true); G.Inv.clearItems(P, false);
    for (const c of G.Inv.pcs(P)) c.items.length = 0;
    for (const k in (P.equip || {})) P.equip[k] = null;
    P.weapons = []; P.wIdx = 0; G.Inv.changed(P.bag); P.recalc();
  },
  of(arr, rar, n, ok) { return arr.filter((x) => x.rarity === rar && (!ok || ok(x))).slice(0, n); },
  give(cat, rar) {
    const P = G.player; T.bare();
    if (cat === 'armor') for (const d of T.of(G.ARMOR, rar, 2)) G.Inv.give(P, 'armor', d.id, 1);
    if (cat === 'att') for (const d of T.of(G.ATTACHMENTS, rar, 2)) G.Inv.give(P, 'att', d.id, 1);
    if (cat === 'weapon') { P.weapons = T.of(G.WEAPONS, rar, 2, (x) => x.id !== 'starter').map((d) => G.weapons.make(d.id)); P.wIdx = 0; G.weapons.equip(true); }
    G.Inv.changed(P.bag); P.recalc();
    // (a piece of armour given with its place free is put on: what is worn counts too)
    return cat === 'weapon' ? P.weapons.map((w) => w.def.name) : G.Inv.pcs(P).reduce((a, c) => a.concat(c.items.map((o) => o.id)), []).concat(Object.values(P.equip || {}).filter(Boolean).map((o) => o.id));
  },
  // the hall's screen: the tab, the two materials, what the panel promises, then the brewing (a warning first when there is one)
  async brew(tab, pre) {
    G.ui.clearScreen && G.ui.clearScreen(); G.game.state = 'playing';
    const cz = G.world.interactables.find((i) => i.type === 'cauldron'); cz.used = 0; cz.dead = false;
    G.Areas.useAlchemy(); await T.wait(250);
    const tb = document.querySelector('.ns-kinds [data-tab="' + tab + '"]'); if (tb) { tb.click(); await T.wait(200); }
    let its = [...document.querySelectorAll('.ns-tile')].filter((b) => b.dataset.i.indexOf(pre) === 0);
    const n = its.length;
    for (let k = 0; k < 2; k++) { its = [...document.querySelectorAll('.ns-tile')].filter((b) => b.dataset.i.indexOf(pre) === 0 && !b.classList.contains('on') && !b.classList.contains('off')); if (its[0]) { its[0].click(); await T.wait(150); } }
    const tag = (document.querySelector('.ns-res b') || {}).textContent || '', main = (document.querySelector('.ns-res') || {}).textContent || '';
    const go = document.getElementById('alch-go'); if (!go || go.disabled) return { n, tag, main, cards: [], warned: false, stuck: true };
    go.click(); await T.wait(400);
    const read = () => [...document.querySelectorAll(':is(.card, .nu-card)')].map((c) => ({ name: (c.querySelector('.c-name, .nu-name') || {}).textContent || '', rar: (c.querySelector('.c-rar, .nu-kind > b') || {}).textContent || '', mn: (c.querySelector('.cd-main, .np-say.main') || {}).textContent || '' }));
    let cards = read(), warned = false;
    // (the warning before a remaking within the rarity: asked in the screen itself, the same button goes on)
    if (!cards.length && document.querySelector('.ns-q')) { warned = true; go.click(); await T.wait(450); cards = read(); }
    return { n, tag, main, cards, warned };
  },
  // the first result taken: what is carried afterwards
  async take() {
    const P = G.player, c = document.querySelector(':is(.card, .nu-card)'); if (!c) return null; c.click(); if (c.classList.contains('nu-card')) c.click(); await T.wait(900);
    const rar = (id) => { const d = G.ARMOR.find((x) => x.id === id); return id + ':' + (d ? d.rarity : '?'); };
    return { arm: G.Inv.pcs(P).reduce((a, x) => a.concat(x.items.filter((o) => o.type === 'armor').map((o) => rar(o.id))), []).concat(Object.values(P.equip || {}).filter(Boolean).map((o) => rar(o.id))), guns: P.weapons.map((w) => w.def.id + ':' + w.def.rarity), state: G.game.state };
  },
};
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  const MY = 'ミシック', LE = 'レジェンダリー';
  const all = (r, name) => r.cards.length > 0 && r.cards.every((c) => c.rar === name);
  const show = (r) => `${r.tag} / ${r.main} → ${r.cards.map((c) => c.name + '(' + c.rar + ')').join(', ')}`;
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.game.enterArea(4, 'alchemy'); 1");
    await p.until("G.game.stage === 'alchemy' && !!G.world.interactables.find((i) => i.type === 'cauldron')", 30000);
    await sleep(500);
    await p.eval(PAGE);

    // ---- legendary + legendary: ミシック, all three, and no warning
    for (const [cat, pre, what] of [['armor', '', 'armour'], ['weapon', 'wep:', 'guns'], ['att', 'att:b:', 'attachments']]) {
      const had = await J(p, `return T.give('${cat}', 'legendary');`);
      const r = await J(p, `return await T.brew('${cat}', '${pre}');`);
      check(had.length === 2 && r.n >= 2 && !r.stuck, `two legendary ${what} are laid in (${had.join(', ')}; ${r.n} offered)`);
      check(r.tag === MY && r.main.indexOf(MY) >= 0, `${what}: the panel promises a rarity up, ミシック (${r.tag} / ${r.main})`);
      check(!r.warned, `${what}: no "nothing higher" warning before it`);
      check(r.cards.length === 3 && all(r, MY), `${what}: all three results are ミシック (${show(r)})`);
      if (cat === 'armor') check(r.cards.every((c) => /\+[\d.]+/.test(c.mn) && !/\+0%?$/.test(c.mn)), `armour: each card says what its main gives (${r.cards.map((c) => c.mn).join(', ')})`);
      if (cat !== 'att') {
        const t = await J(p, 'return await T.take();');
        check(!!t && (cat === 'armor' ? t.arm.length === 1 && /:mythic$/.test(t.arm[0]) : t.guns.length === 1 && /:mythic$/.test(t.guns[0])), `${what}: the one taken is yours and the two materials are gone (${JSON.stringify(t)})`);
      }
    }

    // ---- epic + epic: legendary, as before
    {
      await J(p, "return T.give('armor', 'epic');");
      const r = await J(p, "return await T.brew('armor', '');");
      check(!r.warned && r.cards.length === 3 && all(r, LE), `two epic pieces of armour still make a legendary (${show(r)})`);
    }
    // ---- ミシック + ミシック: remade within ミシック, after the warning, never one of the two
    {
      const had = await J(p, "return T.give('armor', 'mythic');");
      const r = await J(p, "return await T.brew('armor', '');");
      const names = await J(p, `return ${JSON.stringify(had)}.map((id) => G.ARMOR.find((x) => x.id === id).name);`);
      check(r.warned, 'two ミシック: the warning comes first');
      check(r.cards.length === 3 && all(r, MY) && r.cards.every((c) => names.indexOf(c.name) < 0), `two ミシック are remade into other ミシック (${show(r)}; not ${names.join(', ')})`);
    }
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nALCH TEST FAILED (${fails.length})` : '\nALCH TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
