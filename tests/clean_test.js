'use strict';
// What is left after the forging of weapons was taken out: no way in to it anywhere (the forge hammer cannot be had, held or used;
// no forge bar on a weapon; the prices and caps of forging are gone), a forge hammer in an old saved run comes back as coins, an old
// saved run with forge levels on its weapons loads; the stele of the training hall (修練の碑): the money shown once, the ultimate's row
// marked without brackets, left by its one cancel button (a one-off meeting still offers leaving as a choice); a skill level bought
// says so with the icon of the place it was bought at (areas.js AR.skillUp).
//   node tests/clean_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9863;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); 1");

    // ---- 1. no way in to forging a weapon
    const gone = await J(p, `const AR = G.Areas, UI = G.ui, IV = G.Inv;
      const names = { AR: ['forgeCost', 'forgeCap', 'capText', 'FORGE_CAP', 'FORGE_MAX', 'FORGE_REFUND', 'skillBoon', 'skillBoonCost'], UI: ['forgeBar', 'forgeCap'], IV: ['isForgeKit', 'forgeGain', 'forgeLv', 'useForgeKit'] };
      const left = []; for (const [k, list] of Object.entries(names)) for (const n of list) if ({ AR, UI, IV }[k][n] !== undefined) left.push(k + '.' + n);
      const kits = G.ITEMS.filter((it) => it.kit);
      return { left, hammer: !!G.ITEM_BY_ID.u_hammer, forgeData: G.ITEMS.filter((it) => it.data && it.data.forge).map((it) => it.id), kits: kits.map((it) => it.id), kitsRepair: kits.every((it) => it.data && (it.data.repair || it.data.arm || it.data.chisel)),
        retired: G.RETIRED_ITEMS.u_hammer, keep: !!(AR.useForge && G.Forge && G.game.SVC_FORGE && G.game.forgeTargets && AR.skillUpCost && AR.skillUp) };`);
    check(!gone.left.length, `the forging of weapons has no functions left (${gone.left.join(', ') || 'none'})`);
    check(!gone.hammer && !gone.forgeData.length && gone.kits.length > 0 && gone.kitsRepair, `the forge hammer is no item; the only bag tools are what mends armour or a weapon and the chisel (${gone.kits.join(', ')})`);
    check(gone.retired > 0 && gone.keep, 'the hammer stays among the retired items (an old save is paid for it); the armour workshop and the skill levels are still there');
    // the hammer cannot come in: not offered on a shelf, not made into a thing to hold
    const offer = await J(p, `const GM = G.game; let n = 0; for (let i = 0; i < 300; i++) { const o = GM.pickOffer('util', new Set()); if (o && o.id === 'u_hammer') n++; }
      const it = G.Inv.def({ type: 'item', id: 'u_hammer' }); return { n, def: !!it };`);
    check(offer.n === 0 && !offer.def, 'the shelves never offer it, and there is nothing to make of its id');

    // ---- 2. the inventory: weapons and a repair kit, no forge bar, no forge words
    const inv = await J(p, `const P = G.player, W = G.weapons, IV = G.Inv;
      P.weapons = [W.make(G.WEAPONS.find((x) => x.rarity === 'rare' && !x.mythic).id)]; P.wIdx = 0; P.wOrder = null; W.order(); W.equip(false);
      P.melee = W.makeMelee(G.MELEE.find((x) => x.rarity === 'epic' && !x.mythic).id);
      IV.put(P.bag, IV.make('gun', G.WEAPONS.find((x) => x.rarity === 'legendary' && !x.mythic).id, 1));
      IV.put(P.bag, IV.make('item', 'u_repair', 1));
      G.InvUI.open(null);
      const root = document.querySelector('#screens') || document.body, txt = root.innerText || '';
      const out = { open: G.InvUI.isOpen(), fgb: document.querySelectorAll('.fgb, .iv-kitnote.forge').length, words: /強化値|強化上限|鍛冶/.test(txt), wbox: document.querySelectorAll('.iv-wbox').length };
      return out;`);
    check(inv.open && inv.wbox > 0, `the inventory opens with the weapons shown (${JSON.stringify(inv)})`);
    check(inv.fgb === 0 && !inv.words, 'no forge bar on a weapon and no forging words on the screen');
    // the repair kit in the bag: its tip and its menu speak of armour only
    const kit = await J(p, `const P = G.player, it = P.bag.items.find((o) => o.type === 'item' && o.id === 'u_repair'), el = it && document.querySelector('.iv-it[data-where="bag"][data-uid="' + it.uid + '"]');
      if (!el) return { el: false };
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2, clientX: 200, clientY: 200 }));
      const menu = [...document.querySelectorAll('.iv-menu [data-i]')].map((b) => b.textContent).join(' / ');
      return { el: true, menu, hammer: /強化/.test(menu) };`);
    check(kit.el && !kit.hammer, `the repair kit's menu has no forging in it (${kit.menu || '-'})`);
    await p.eval("G.InvUI.isOpen() && G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- 3. an old saved run: a forge hammer in the bag becomes coins; forge levels on the weapons are dropped, and it loads
    const old = await J(p, `const P = G.player, GM = G.game;
      const snap = GM.playerSnap(); snap.invGrid.bag = (snap.invGrid.bag || []).concat([{ t: 'item', id: 'u_hammer', n: 2, x: 0, y: 0, r: 0 }]);
      const c0 = GM.run.coins; GM.applyPlayerSnap(snap);
      return { got: GM.run.coins - c0, want: Math.round(G.RETIRED_ITEMS.u_hammer * 0.5) * 2, held: P.bag.items.some((o) => o.id === 'u_hammer') };`);
    check(old.got === old.want && !old.held, `a forge hammer in an old save is paid back in coins, not held (${old.got} / ${old.want})`);
    const mid = await J(p, `const P = G.player, GM = G.game, W = G.weapons, MS = G.MidSave;
      const S = JSON.parse(JSON.stringify(MS.snapshot())), gid = G.WEAPONS.find((x) => x.rarity === 'epic' && !x.mythic).id;
      S.player.weapons[0].lv = 8; S.player.weapons[0].forge = 4000; S.player.melee.lv = 3; S.player.melee.forge = 1500;
      S.player.invGrid.bag = (S.player.invGrid.bag || []).concat([{ t: 'gun', id: gid, n: 1, x: 0, y: 0, r: 0, g: { lv: 5, forge: 700, kills: 1, atts: {} } }]);
      let err = null; try { MS.apply(S); } catch (e) { err = String(e && e.message || e); }
      const w = P.weapons[0], bg = P.bag.items.find((o) => o.type === 'gun' && o.id === gid);
      return { err, w: !!w, wl: w ? (w.lv || 0) + (w.forge || 0) : -1, ml: (P.melee.lv || 0) + (P.melee.forge || 0), bag: !!bg, bl: bg && bg.gun ? (bg.gun.lv || 0) + (bg.gun.forge || 0) : -1, dmg: w ? W.stats(w).dmg > 0 : false };`);
    check(!mid.err && mid.w && mid.wl === 0 && mid.ml === 0 && mid.bag && mid.bl === 0 && mid.dmg, `an old saved run with forge levels on its weapons loads, the levels dropped (${JSON.stringify(mid)})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); 1");

    // ---- 4. the stele of the training hall
    await p.eval(`G.Run.field = () => 'battlefield'; G.game.area = 3; G.game.transitioning = false; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(4, 'dojo'); 1`);
    await p.until(`G.world && G.world.isRoom === 'dojo' && !G.game.transitioning`, 60000);
    await sleep(600);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); 1");
    const st = await J(p, `const P = G.player, GM = G.game; GM.run.coins = 50000; P.skills.forEach((s) => { if (s) s.lv = 0; }); P.pileTome = 0;
      G.Areas.runEvent(G.world.interactables.find((i) => i.ev && i.ev.id === 'dojo'));
      const scr = document.querySelector('#screens'), rows = [...scr.querySelectorAll('.ns-lift')], isU = (r) => /アルティメット/.test(r.querySelector('.ns-lw > span').textContent), ui = rows.findIndex(isU);
      const desc = (scr.querySelector('.nu-ttl') || {}).innerText || '';
      return { boxes: scr.querySelectorAll('[data-coins]').length, coinsInText: /所持/.test(desc), desc, rows: rows.map((r) => r.innerText.replace(/\\n/g, ' / ')), cancel: scr.querySelectorAll('#pw-close').length,
        ult: ui, ultIsUlt: ui >= 0 && !!(P.skills[0] && P.skills[0].def.ult), ultTag: ui >= 0 ? rows[ui].querySelector('.ns-lw > span').lastChild.textContent : '', brackets: /（ULT）|\\(ULT\\)/.test(scr.innerText), nUlt: rows.filter(isU).length };`);
    console.log('      ' + JSON.stringify(st).slice(0, 600));
    check(st.boxes === 1 && !st.coinsInText, `the money is shown once, in its box (boxes ${st.boxes}; text "${st.desc}")`);
    check(st.ult >= 0 && st.ultIsUlt && st.nUlt === 1 && st.ultTag === 'アルティメット' && !st.brackets, `the ultimate's row carries its plate, no "（ULT）" anywhere (${st.rows[st.ult] || '-'})`);
    check(st.cancel === 1 && !st.rows.some((r) => /立ち去る/.test(r)) && /パイルドライバー/.test(st.rows[st.rows.length - 1] || ''), 'one way to leave it: the cancel button (no 立ち去る row)');
    const esc = await J(p, `document.querySelector('#screens #pw-close').click(); return { st: G.game.state, open: !!document.querySelector('#screens .ns-lift') };`);
    check(esc.st !== 'modal' && !esc.open, `the cancel button closes it (${esc.st})`);
    // a one-off meeting keeps leaving as one of its choices
    const one = await J(p, `const ev = G.Areas.EVENTS.find((e) => !e.repeat && e.id === 'ghost_smith') || G.Areas.EVENTS.find((e) => !e.repeat);
      G.Areas.runEvent({ type: 'npc', ev, pos: G.player.pos.clone(), used: false });
      const r = { id: ev.id, last: (document.querySelector('#screens #c-cancel') || {}).innerText || '' };
      G.ui.clearScreen(); G.game.state = 'playing'; return r;`);
    check(/立ち去る/.test(one.last), `a one-off meeting (${one.id}) can be left without a deal`);

    // ---- 5. a level bought: the toast carries the place's icon (🤺 at the stele, ⚒️ when none is given)
    const ic = await J(p, `const P = G.player, AR = G.Areas, i = P.skills.findIndex(Boolean), got = []; const t0 = G.ui.toast; G.ui.toast = (m) => { got.push(String(m)); };
      try { G.game.run.coins = 1e7; P.skills[i].lv = 0; P.pileTome = 0; AR.skillUp(i, '🤺'); AR.skillUp(i); AR.skillUp('pile', '🤺');
        G.Areas.runEvent(G.world.interactables.find((x) => x.ev && x.ev.id === 'dojo')); { const e = document.querySelectorAll('#screens .ns-lift')[0]; if (!e.classList.contains('on')) e.click(); } document.querySelector('#screens [data-act="go"]').click(); } finally { G.ui.toast = t0; }
      G.ui.clearScreen(); G.game.state = 'playing'; return got;`);
    check(ic.length >= 4 && ic[0].startsWith('🤺') && ic[1].startsWith('⚒️') && /^🤺 パイルドライバー/.test(ic[2]) && ic[3].startsWith('🤺'), `the toast's icon follows the caller (${ic.join(' | ')})`);

    check(p.errs.length === 0, 'no errors on the page' + (p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nCLEAN TEST FAILED (${fails.length})` : '\nCLEAN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
