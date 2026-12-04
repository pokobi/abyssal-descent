'use strict';
// What the hall of descent (js/lobby.js) does with what you carry, and what the run you go down into starts with.
// In the hall the bag, the status sheet, the guns, the skills and the items work as in a run (stage 'lobby', area 0); the lift calls
// GM.startRun, whose P.resetRun deals the class's kit again, and what was carried in the hall is put on over it as it lay there (js/hallkit.js:
// its armour's pieces, the bag's layout; the counts, rounds and wear those of the kit - tests/hall_kit_test.js). Each case here changes something in the hall (the skills' slots and the guns'
// keys, a gun put away, the items, a skill and the ultimate used, a class put on, things bought at the merit table), goes down, and sets
// the run's first state beside that of a run gone down into with nothing changed.
// What the hall keeps: the skills' slots and the guns' keys set out there, for each class (save lobbyOrder; lobby.js L.applyOrder) - the
// contents are the kit. Nothing can be thrown away there (invui.js noDrop): no menu entry, no hold, no drag out of the frame, on a phone too.
// Lines: "ok   [n] what | values", "FAIL [n] what | values", "info [n] what | values" (a fact to judge).
// Run alone, muted, on its own port: COOP_PORT=9963 node tests/lobby_inv_audit_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9963;
// helpers put into the page (the PC's and the phone's)
const SETUP = `G.save.data.settings.volume = 0; G.save.data.settings.lobbyAsked = true; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true;
  window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
  window.hall = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.toTitle(); G.Lobby.enter({ noAsk: true, quiet: true }); play(); return 1; };
  window.goLift = () => { const P = G.player, L = G.Lobby, O = L.LAYOUT.origin, lf = L.LAYOUT.lift; P.pos.set(lf.x + O.x, 0.001, lf.z + O.z); P.vel.set(0, 0, 0); P.yaw = Math.PI; return 1; };
  window.forget = () => { delete G.save.data.lobbyOrder; G.save.write(); return 1; };
  // the two swaps the bag makes (invui.js swapSkills, swapGuns)
  window.swapSk = (i, j) => { const P = G.player, t = P.skills[i]; P.skills[i] = P.skills[j]; P.skills[j] = t; G.ui.buildAbilityRow && G.ui.buildAbilityRow(); G.ui.refreshItems && G.ui.refreshItems(); return 1; };
  window.swapG = () => { const o = G.weapons.order(); G.player.wOrder = [o[1] || null, o[0] || null, 'm']; G.ui.refreshWeapon(); return 1; };
  // what you carry and the state of the body, in one line each
  window.snapP = () => {
    const P = G.player, g = G.game, ser = (o) => o.type + ':' + o.id + 'x' + o.n;
    return {
      stage: g.stage, area: g.area, cls: P.cls,
      guns: P.weapons.map((w) => w.id + (w.kit ? '*' : '') + '/' + w.mag + '/' + JSON.stringify(w.atts)), wIdx: P.wIdx,
      order: G.weapons.order().map((t) => (t === 'm' ? 'm' : t ? t.id : null)).join(), melee: P.melee && P.melee.id, meleeMode: !!P.meleeMode,
      skills: P.skills.map((s) => (s ? s.id : '-')).join(), lv: P.skills.map((s) => (s ? s.lv || 0 : 0)).join(),
      cd: P.skills.map((s) => (s ? Math.round((s.cd || 0) * 10) / 10 : '-')).join(), ch: P.skills.map((s) => (s && s.maxCharges ? s.charges : '-')).join(),
      inv: JSON.stringify(P.inv), gren: JSON.stringify(P.grenades), isel: JSON.stringify(P.isel), gsel: P.grenadeSel,
      bag: P.bag.items.map(ser).sort().join(), spec: Object.entries(P.spec || {}).map(([k, c]) => k + '=' + c.items.map(ser).sort().join('+')).join(';'),
      equip: Object.entries(P.equip || {}).map(([k, v]) => k + '=' + (v ? v.id : '')).join(';'), stash: [...P.attStash].join(),
      hp: Math.round(P.hp), maxHp: P.stats.maxHp, full: P.hp >= P.stats.maxHp, revives: P.revives, dev: JSON.stringify(P.devMods || {}), inf: P.stats.infAmmo || 0,
      perks: (P.perks || []).join(), buffs: [...P.buffs.keys()].join(), temps: [...P.temps.keys()].join(), st: Object.keys(P.st || {}).filter((k) => P.st[k]).join(),
      permMaxHp: P.permMaxHp || 0, os: P.os || 0, pileCd: Math.round((P.pileCd || 0) * 10) / 10, grappleCd: Math.round((P.grappleCd || 0) * 10) / 10,
      coins: g.run ? g.run.coins : null, metaBoon: g.run ? g.run.metaBoon || null : null, ground: G.Inv.ground.length, slot: g.slot, runLobby: !!(g.run && g.run.lobby), runDev: !!(g.run && g.run.dev),
    };
  };
  // the bag's ways of throwing away, tried by hand (a mouse): the footer's help, the right-click menus of everything in the bag, the
  // guns, the melee weapon and the armour worn (held 0.9 s: a held right click throws a weapon away in a run), and every item, gun and
  // melee weapon dragged out of the frame. o.drag false: menus only (a run, as the control)
  window.ui6 = async (o) => {
    o = o || {};
    const raf = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const P = G.player, IV = G.Inv, res = { bad: [], menus: 0, dropMenus: 0, ring: 0, drags: 0 };
    if (!G.InvUI.isOpen()) G.InvUI.open(null);
    await raf(3);
    const root = document.getElementById('inv-ui');
    const ctr = (e) => { const r = e.getBoundingClientRect(); return [r.left + Math.min(12, r.width / 2), r.top + Math.min(12, r.height / 2)]; };
    const pe = (el, type, b, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, button: b, buttons: type === 'pointerup' ? 0 : (b === 2 ? 2 : 1), clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'mouse' }));
    const snap = () => JSON.stringify({ guns: P.weapons.map((w) => w.id).join(), melee: P.melee.id, ground: IV.ground.length, bag: P.bag.items.map((i) => i.id + 'x' + i.n).sort().join(), inv: P.inv, equip: Object.values(P.equip || {}).map((v) => (v ? v.id : '')).join(), parts: JSON.stringify(P.parts || null) });
    const s0 = snap();
    const foot = root.querySelector('.iv-footbar'); res.foot = foot ? foot.textContent : '';
    if (/捨て/.test(res.foot)) res.bad.push('foot');
    const SEL = '.iv-it, .iv-wbox[data-wslot]:not(.empty), [data-melee], .iv-eq, .iv-pt.have';
    const n = root.querySelectorAll(SEL).length; res.targets = n;
    for (let i = 0; i < n; i++) {
      const el = root.querySelectorAll(SEL)[i]; if (!el) continue;
      const [x, y] = ctr(el), what = (el.dataset.where || '') + (el.dataset.wslot !== undefined ? 'w' + el.dataset.wslot : '') + (el.hasAttribute('data-melee') ? 'melee' : '') + (el.dataset.eq || '') + (el.dataset.pr || '');
      document.querySelectorAll('.iv-menu').forEach((m) => m.remove());
      if (el.classList.contains('iv-pt')) { el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })); await raf(1); }
      else { pe(el, 'pointerdown', 2, x, y); await wait(o.drag === false ? 60 : 900); if (document.getElementById('iv-dropring')) { res.ring++; res.bad.push('ring ' + what); } pe(window, 'pointerup', 2, x, y); await raf(1); }
      const m = document.querySelector('.iv-menu');
      if (m) { res.menus++; if (/捨て/.test(m.textContent)) { res.dropMenus++; if (o.drag !== false) res.bad.push('menu ' + what); } }
      await wait(30);
    }
    document.querySelectorAll('.iv-menu').forEach((m) => m.remove());
    if (o.drag !== false) {
      const D = '.iv-it, .iv-wbox[data-wslot]:not(.empty), [data-melee]', nd = root.querySelectorAll(D).length;
      for (let i = 0; i < nd; i++) {
        const el = root.querySelectorAll(D)[i]; if (!el) continue;
        const [x, y] = ctr(el), ox = 3, oy = innerHeight - 3;
        pe(el, 'pointerdown', 0, x, y); await raf(1);
        pe(window, 'pointermove', 0, (x + ox) / 2, (y + oy) / 2); await raf(1);
        pe(window, 'pointermove', 0, ox, oy); await raf(1);
        pe(window, 'pointerup', 0, ox, oy); await raf(2); res.drags++;
        await wait(450);
      }
    }
    const s1 = snap(); res.same = s0 === s1; if (!res.same) res.diff = [s0, s1];
    G.InvUI.close(); play();
    return res;
  };
  1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const out = (tag, n, what, v) => console.log(`${tag} [${n}] ${what}${v === undefined ? '' : ' | ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
  const check = (ok, n, what, v) => { out(ok ? 'ok  ' : 'FAIL', n, what, v); if (!ok) fails.push(n + ' ' + what); };
  const info = (n, what, v) => out('info', n, what, v);
  try {
    pc: { if (process.env.PHONE_ONLY) break pc; // (PHONE_ONLY=1: the phone's part alone)
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval(SETUP);
    await p.eval("G.Classes.remember('soldier'); forget(); 1");
    // into the hall (from the title, as 入る does)
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(500); await p.eval('play()'); await p.frames(4);
    const hall0 = await J('return snapP();');
    check(hall0.stage === 'lobby' && hall0.slot === null && hall0.runLobby, '1.0', 'standing in the hall: stage lobby, no record slot', { stage: hall0.stage, slot: hall0.slot });
    info('1.0', 'what you carry in the hall, nothing done', hall0);

    // go down (the lift's own departure: L.descend, the same as two seconds on the lift) and give the run's first state
    const KEYS = ['cls', 'guns', 'wIdx', 'order', 'melee', 'meleeMode', 'skills', 'lv', 'cd', 'ch', 'inv', 'gren', 'isel', 'gsel', 'bag', 'spec', 'equip', 'stash', 'full', 'maxHp', 'revives', 'dev', 'inf', 'perks', 'buffs', 'temps', 'st', 'permMaxHp', 'os', 'pileCd', 'grappleCd', 'coins', 'ground'];
    const diff = (a, b) => { const d = {}; for (const k of KEYS) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) d[k] = [a[k], b[k]]; return d; };
    const down = async (how) => {
      await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); 1');
      if (how) await p.eval(how); else await p.eval('G.Lobby.descend(); 1');
      await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
      await p.running(null, 90000); await p.eval('play()'); await p.frames(3);
      return J('return snapP();');
    };
    const toHall = async () => { await p.eval('G.game.toLobby(); 1'); await sleep(500); await p.eval('play()'); await p.frames(4); return J('return snapP();'); };
    const base = await down();
    check(base.area === 1 && base.slot === 1 && !base.runLobby, '4.0', 'nothing done in the hall: down into area 1, the first record', { area: base.area, slot: base.slot });
    info('4.0', 'the run\'s first state after nothing was done in the hall (the base the cases below are set beside)', base);
    const base2 = await (async () => { await p.eval('hall()'); await p.frames(4); return down(); })();
    const noise = diff(base, base2);
    info('4.0b', 'the base taken twice: what differs between two plain departures (left out of the comparisons below)', noise);
    const noisy = new Set(Object.keys(noise));
    const cmp = (r) => { const d = diff(base, r); for (const k of noisy) delete d[k]; return d; };

    // ---- the order set out in the hall goes with you (the skills' slots, the guns' keys; for each class) ----
    await p.eval('hall()'); await p.frames(4);
    const sw = await J(`const before = snapP(); swapSk(1, 3); swapG(); const s = snapP(); return { before: { skills: before.skills, order: before.order }, skills: s.skills, order: s.order };`);
    await p.frames(4);
    const rem = await J('return G.save.data.lobbyOrder || null;');
    check(!!rem && !!rem.soldier && sw.skills !== sw.before.skills && sw.order !== sw.before.order, '8.0', 'the skills (slot 1 <-> 3) and the gun\'s key (1 -> 2) set out anew in the hall: kept for the soldier in the save', { sw, saved: rem });
    const swR = await down();
    check(swR.skills === sw.skills && swR.order === sw.order, '8.1', 'down: the run starts with the slots and keys as set out in the hall', { run: { skills: swR.skills, order: swR.order }, hall: sw });
    const swD = cmp(swR); delete swD.skills; delete swD.order; delete swD.wIdx; delete swD.cd; // (the cooldowns' line follows the slots)
    check(!Object.keys(swD).length, '8.1b', 'and with nothing else changed from a plain departure (the contents are the kit)', swD);
    // a swap made in the run is not kept: back in the hall, the hall's order
    await p.eval('swapSk(1, 2); swapG(); 1'); await p.frames(4);
    const inRun = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    const back1 = await toHall();
    check(back1.skills === sw.skills && back1.order === sw.order && JSON.stringify((await J('return G.save.data.lobbyOrder;')).soldier) === JSON.stringify(rem.soldier), '8.2', 'swapped again in the run, then back in the hall: the order set out in the hall, not the run\'s', { inRun, hall: { skills: back1.skills, order: back1.order } });
    // for each class its own
    await p.eval("G.Lobby.setClass('mage'); 1"); await p.frames(3);
    const mage0 = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    await p.eval('swapSk(1, 2); 1'); await p.frames(4);
    const mage1 = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    await p.eval("G.Lobby.setClass('soldier'); 1"); await p.frames(3);
    const sol2 = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    await p.eval("G.Lobby.setClass('mage'); 1"); await p.frames(3);
    const mage2 = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    check(mage0.skills !== mage1.skills && sol2.skills === sw.skills && sol2.order === sw.order && mage2.skills === mage1.skills, '8.3', 'each class keeps its own: the mage\'s set out, the soldier put on again (its order), the mage again (its order)', { mage0, mage1, sol2, mage2 });
    const mR = await down();
    const mBack = await toHall();
    check(mR.cls === 'mage' && mR.skills === mage1.skills && mBack.skills === mage1.skills, '8.3b', 'down as the mage: the mage\'s order in the run, and in the hall again after it', { run: mR.skills, back: mBack.skills, set: mage1.skills });
    await p.eval("G.Lobby.setClass('soldier'); 1"); await p.frames(3);
    // what the order names but you do not hold: what you hold goes where it was, the rest where the kit puts it (nothing lost, nothing twice)
    const kitSk = await J("const c = G.Classes.BY.soldier; return { ult: c.ult, skill: c.skill, gun: c.gun };");
    await p.eval(`G.save.data.lobbyOrder.soldier = { s: ['x_none', null, '${kitSk.skill}'], w: ['g_none', null] }; G.save.write(); hall()`); await p.frames(4);
    const mix1 = await J('const s = snapP(); return { skills: s.skills, order: s.order, guns: s.guns.length };');
    await p.eval("G.save.data.lobbyOrder.soldier = { s: ['x_none'], w: [null, 'g_none'] }; G.save.write(); hall()"); await p.frames(4);
    const mix2 = await J('const s = snapP(); return { skills: s.skills, order: s.order, guns: s.guns.length };');
    const cnt = (s, id) => s.split(',').filter((x) => x === id).length;
    check(mix1.skills.split(',')[3] === kitSk.skill && cnt(mix1.skills, kitSk.skill) === 1 && mix1.order === hall0.order && mix1.guns === 1, '8.4', 'an order naming a skill and a gun not held: the kit\'s skill in its remembered slot, the gun on the kit\'s key', mix1);
    check(mix2.skills === hall0.skills && mix2.order === hall0.order && mix2.guns === 1, '8.4b', 'an order without the kit\'s skill: it is in the kit\'s own slot', mix2);
    // a save without it, or with something broken in its place
    await p.eval("G.save.data.lobbyOrder = 'junk'; G.save.write(); hall()"); await p.frames(4);
    const bad1 = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    await p.eval("G.save.data.lobbyOrder = { soldier: { s: 5, w: 'x' } }; G.save.write(); hall()"); await p.frames(4);
    const bad2 = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    await p.eval("forget(); hall()"); await p.frames(4);
    const none = await J('const s = snapP(); return { skills: s.skills, order: s.order };');
    check([bad1, bad2, none].every((x) => x.skills === hall0.skills && x.order === hall0.order), '8.5', 'a save with no order kept (an old one), or a broken one: the kit\'s own order', { bad1, bad2, none });

    // ---- case: a skill and the ultimate used, a grenade thrown, the gun fired ----
    await p.eval('hall()'); await p.frames(4);
    const use = await J(`const P = G.player, A = G.abilities, W = G.weapons, o = {};
      const s = P.skills.find((x, i) => i > 0 && x), u = P.skills[0];
      o.mag0 = P.weapon.mag; for (let k = 0; k < 5; k++) W.shoot(P.weapon, W.stats(P.weapon)); o.mag1 = P.weapon.mag;
      const g = 'g_frag'; o.g0 = P.grenades[g] || 0; A.grenSpend(g); o.g1 = P.grenades[g] || 0;
      A.cast(s); A.cast(u); o.cdS = s.cd; o.cdU = u.cd; o.sk = s.id; o.ult = u.id; return o;`);
    await p.gameFor(0.3);
    const use2 = await J('const P = G.player; return { cd: snapP().cd, temps: snapP().temps };');
    info('2.2', 'in the hall: shots fired (magazine before / after), a grenade spent, a skill and the ultimate cast (cooldowns as set, then after the hall\'s rules)', Object.assign(use, use2));
    // (the magazine runs dry in the hall as in a run unless the range's 弾を減らさない is on: lobby.js range.inf)
    check(use.g1 === use.g0, '2.2', 'in the hall the grenades are not used up', use);
    const useR = await down();
    const useD = cmp(useR);
    check(!Object.keys(useD).length, '4.2', 'after using a skill, the ultimate, shots and a grenade in the hall: the run starts as with nothing done (cooldowns 0, magazine full)', { run: { cd: useR.cd, guns: useR.guns, gren: useR.gren, temps: useR.temps }, diff: useD });

    // ---- case: a class whose skill and ultimate leave timed effects on you; both cast, and the lift leaves at once ----
    await p.eval('hall()'); await p.frames(4);
    await p.eval("G.Lobby.setClass('blade'); 1"); await p.frames(3);
    const bl = await J(`const P = G.player, A = G.abilities; A.cast(P.skills[1]); A.cast(P.skills[0]); return { sk: P.skills.map((s) => (s ? s.id : '-')).join(), temps: [...P.temps.keys()].join(), auras: A.auras.length, cd: snapP().cd };`);
    await p.gameFor(0.25).catch(() => {});
    const blR = await down();
    await p.gameFor(1.0).catch(() => {});
    const blR2 = await J('const A = G.abilities; return { temps: snapP().temps, st: snapP().st, auras: A.auras.length, cd: snapP().cd };');
    info('2.2b', 'the blade: its skill and ultimate cast in the hall (timed effects on you), the lift leaving 0.25 s later', bl);
    check(!blR.temps && !blR2.temps && !blR2.auras && /^0,0(,-)*$/.test(blR.cd), '4.2b', 'in the run: none of those timed effects, cooldowns 0', { first: { temps: blR.temps, cd: blR.cd }, after1s: blR2 });
    await p.eval("G.Classes.remember('soldier'); 1");
    // an item's motion under way when the lift leaves (in the hall health is held full, so a heal is refused there: set low by hand here)
    await p.eval('hall()'); await p.frames(4);
    const im = await J(`const P = G.player; P.hp = P.stats.maxHp - 40; G.abilities.useItemId('h_bandage'); const o = { busy: G.ItemAnim.busy(), inv: JSON.stringify(P.inv) };
      for (let i = 1; i <= 3; i++) G.game.clearRun(i); G.Lobby.descend(); return o;`);
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()'); await p.gameFor(1.5).catch(() => {});
    const imR = await J('return { temps: snapP().temps, inv: snapP().inv, busy: G.ItemAnim.busy() };');
    check(!/regen_h_bandage/.test(imR.temps), '4.3b', 'a bandage being used as the lift leaves: its healing does not come into the run', { hall: im, run: imR });

    // ---- case: items used at full health in the hall ----
    await p.eval('hall()'); await p.frames(4);
    const it0 = await J(`const P = G.player, A = G.abilities; const o = { inv0: JSON.stringify(P.inv), full: P.hp >= P.stats.maxHp };
      A.useItemId('h_bandage'); o.inv1 = JSON.stringify(P.inv);
      P.hp = Math.max(1, P.stats.maxHp - 40); o.hpLow = P.hp; A.useItemId('h_bandage'); o.inv2 = JSON.stringify(P.inv); o.hpAfterUse = P.hp; return o;`);
    await p.gameFor(0.4);
    await p.until('!G.ItemAnim.busy()', 10000).catch(() => {}); // (the bandage's motion over, so that it does not reach into the next case: see 4.3b)
    const it1 = await J(`const P = G.player; return { hp: P.hp, max: P.stats.maxHp, inv: JSON.stringify(P.inv) };`);
    info('2.3', 'in the hall the rules hold health full each frame: a heal is refused at full health; set low by hand, it is filled again by the rules before the item\'s motion ends', Object.assign(it0, it1));

    // ---- nothing can be thrown away in the hall (by the bag's own ways: menus, a held right click, a drag out of the frame) ----
    await p.eval('hall()'); await p.frames(4);
    await p.eval("G.Inv.addParts(G.player, G.Parts.R[0], 2, true); 1"); // (two weapon parts, to have their menu as well)
    const u6 = JSON.parse(await p.eval('ui6({}).then(JSON.stringify)'));
    check(!u6.bad.length && u6.same && u6.menus > 0 && u6.drags > 0, '10.1', 'in the hall: no 捨てる in the help line or any menu, no hold-to-throw ring, nothing leaves the bag when dragged out of the frame; what you carry and the floor are as they were', u6);
    const u6r = await (async () => { const r = await down(); return JSON.parse(await p.eval('ui6({ drag: false }).then(JSON.stringify)')); })();
    check(u6r.dropMenus > 0, '10.2', 'the same menus in a run still offer 捨てる (the check above sees it where it is)', { menus: u6r.menus, dropMenus: u6r.dropMenus });
    // stowing, the keys and the gun range still work there
    await p.eval('hall()'); await p.frames(4);
    const keep = await J(`const P = G.player, GM = G.game, o = {}; o.stow = GM.stowGun(P.weapon); o.guns0 = P.weapons.length; const g = P.bag.items.find((i) => i.type === 'gun'); o.back = !!g && GM.equipArm(g, P.bag); o.guns1 = P.weapons.length; return o;`);
    check(keep.stow && keep.guns0 === 0 && keep.back && keep.guns1 === 1, '10.3', 'in the hall the gun can still be put into the bag and taken out again', keep);

    // ---- case: the gun put into the bag with the keys swapped (not kept: the kit is not as dealt then) ----
    await p.eval('hall()'); await p.frames(4);
    const gw = await J(`const P = G.player, GM = G.game, o = {};
      swapG(); o.order = snapP().order;
      o.stow = GM.stowGun(P.weapon); o.guns1 = P.weapons.length; o.bag = P.bag.items.filter((i) => i.type === 'gun').map((i) => i.id).join();
      return o;`);
    await p.frames(4);
    info('2.5', 'in the hall: the keys of the guns swapped, then the gun put into the bag (empty hands)', gw);
    const gwR = await down();
    const gwD = cmp(gwR);
    // (what is carried in the hall goes down as it lies: hallkit.js)
    check(!gwR.guns.length && /gun:/.test(gwR.bag) && Object.keys(gwD).every((k) => ['guns', 'order', 'meleeMode', 'bag'].includes(k)), '4.4', 'gun put away in the bag in the hall, then down: the run starts with it in the bag, as it lay in the hall', { run: { guns: gwR.guns, order: gwR.order, bag: gwR.bag }, diff: gwD });
    await p.eval('forget(); 1');

    // ---- case: a class put on at the bench after things were done (A3) ----
    await p.eval('hall()'); await p.frames(4);
    const cl = await J(`const P = G.player, GM = G.game, IV = G.Inv, o = { ground0: IV.ground.length };
      GM.stowGun(P.weapon); o.bagBefore = P.bag.items.filter((i) => i.type === 'gun').map((i) => i.id).join();
      GM.stowMelee();
      G.Lobby.setClass('mage');
      const c = G.Classes.BY.mage, s = snapP();
      o.cls = s.cls; o.guns = s.guns; o.melee = s.melee; o.skills = s.skills; o.bag = s.bag; o.ground = IV.ground.length;
      o.kitOk = P.weapons.length === 1 && P.weapons[0].id === c.gun && P.melee.id === c.melee && P.skills[0].id === c.ult && P.skills[1] && P.skills[1].id === c.skill;
      o.bagGuns = P.bag.items.filter((i) => i.type === 'gun' || i.type === 'melee').length; return o;`);
    check(cl.kitOk && cl.bagGuns === 0, '3.1', 'a class put on at the bench after the gun and the melee weapon were stowed: hands, bag and skills are the new class\'s kit, nothing of the last one in the bag', cl);
    check(cl.ground === cl.ground0, '3.1b', 'and nothing of the last class left on the hall\'s floor', { before: cl.ground0, after: cl.ground });
    const clR = await down();
    check(clR.cls === 'mage' && clR.melee === (await p.eval('G.Classes.BY.mage.melee')) && clR.skills.split(',').slice(0, 2).join() === (await J("const c = G.Classes.BY.mage; return [c.ult, c.skill].join();")), '4.6', 'down after the class change: the run is the new class\'s kit only', { cls: clR.cls, guns: clR.guns, melee: clR.melee, skills: clR.skills, bag: clR.bag });
    await p.eval("G.Classes.remember('soldier'); 1");

    // ---- the lift taken with the bag open; Tab / Esc in the hall ----
    await p.eval('hall()'); await p.frames(4);
    const tab = await J(`const ev = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c, bubbles: true })); const o = {};
      ev(G.BIND.status[0] || 'Tab'); o.open1 = G.InvUI.isOpen(); o.st1 = G.game.state; return o;`);
    await p.frames(3);
    const esc = await J(`const o = {}; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); o.open2 = G.InvUI.isOpen(); o.st2 = G.game.state; return o;`);
    await p.frames(3);
    const esc2 = await J("return { open: G.InvUI.isOpen(), st: G.game.state };");
    check(tab.open1 && tab.st1 === 'inv', '1.1', 'the status key opens the bag in the hall (state inv)', tab);
    check(!esc2.open, '1.1b', 'Esc closes it again', Object.assign(esc, esc2));
    await p.eval("if (G.InvUI.isOpen()) G.InvUI.close(); play()");
    await p.eval("G.InvUI.open(null); goLift(); 1");
    const lift0 = await J("return { open: G.InvUI.isOpen(), st: G.game.state };");
    await p.gameFor(1.2).catch(() => {});
    const lift1 = await J("return { on: G.Lobby.liftState().on, t: G.Lobby.liftState().t, open: G.InvUI.isOpen(), st: G.game.state };");
    info('1.2', 'the bag open while standing on the lift (the world goes on in state inv): the lift counts', { before: lift0, after: lift1 });
    await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); 1');
    let liftOk = true;
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000).catch(() => { liftOk = false; });
    if (liftOk) await p.running(null, 90000).catch(() => {});
    await sleep(800);
    const lift2 = await J("return { stage: G.game.stage, area: G.game.area, open: G.InvUI.isOpen(), st: G.game.state, invOpenClass: document.body.classList.contains('inv-open'), fade: document.getElementById('fade').classList.contains('on'), shown: !!document.querySelector('#screens .screen, #screens .panel') };");
    check(liftOk && !lift2.open && !lift2.invOpenClass && lift2.st !== 'inv' && !lift2.fade, '1.2', 'gone down with the bag open: in area 1 the bag is shut and the game is not left in state inv (headless: paused for want of the pointer is fine)', lift2);
    // and a state that can be played: the status key opens the bag again in the run
    await p.eval('play()'); await p.frames(3);
    const lift3 = await J("window.dispatchEvent(new KeyboardEvent('keydown', { code: G.BIND.status[0] || 'Tab', key: 'Tab', bubbles: true })); const o = { open: G.InvUI.isOpen(), st: G.game.state }; G.InvUI.close(); return o;");
    check(lift3.open, '1.2b', 'and in the run the bag opens again (nothing left stuck)', lift3);
    // the bag opened in the 0.7 s between the lift's departure and the run (the fade): shut by the new area
    await p.eval('hall()'); await p.frames(4);
    await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); G.Lobby.descend(); setTimeout(() => { if (G.game.state !== "playing") G.game.state = "playing"; G.InvUI.open(null); }, 300); 1');
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
    await p.running(null, 90000); await sleep(500);
    const fadeInv = await J("return { open: G.InvUI.isOpen(), st: G.game.state, area: G.game.area };");
    check(!fadeInv.open && fadeInv.st !== 'inv', '1.3', 'the bag opened during the departure\'s fade: shut when the run\'s area is entered', fadeInv);
    // a station's screen open when the lift's count ends cannot happen: a screen stops the world (state modal) - the count is held
    await p.eval('hall()'); await p.frames(4);
    await p.eval("goLift(); G.Lobby.open('codex'); 1");
    await p.gameFor(0).catch(() => {}); await sleep(2800);
    const mod = await J("const o = { st: G.game.state, stage: G.game.stage, t: G.Lobby.liftState().t }; document.querySelector('#cx-back') && document.querySelector('#cx-back').click(); return o;");
    check(mod.stage === 'lobby' && mod.st === 'modal', '1.4', 'a station\'s screen opened on the lift holds the count (the world is stopped behind it)', mod);
    await p.eval('play(); G.player.pos.z += 6; 1');

    // ---- back from a run: what comes into the hall (B6) ----
    await p.eval('hall()'); await p.frames(4);
    await down();
    const mut = await J(`const P = G.player, GM = G.game, IV = G.Inv; GM.run.coins = 777; P.addBuff(Object.keys(G.BUFF_BY_ID).find((k) => G.BUFF_BY_ID[k].mods && G.BUFF_BY_ID[k].cat !== 'curse'));
      IV.give(P, 'item', 'h_medkit', 2); const t = P.skills[1]; P.skills[1] = P.skills[2]; P.skills[2] = t; P.hp = 30;
      const gun = G.WEAPONS.find((w) => w.rarity === 'rare' && w.id !== P.weapon.id); GM.takeGun({ type: 'gun', id: gun.id, n: 1, gun: {} }, true);
      GM.saveRun(GM.area, GM.stage); return snapP();`);
    info('6.0', 'the run changed by hand before going back (coins, a boon, two medkits, a rare gun, the skills moved, health 30)', { coins: mut.coins, buffs: mut.buffs, inv: mut.inv, guns: mut.guns, skills: mut.skills, hp: mut.hp });
    const back = await toHall();
    const backD = diff(hall0, back); for (const k of ['ground']) delete backD[k];
    check(!Object.keys(backD).length && back.runLobby && back.coins === 0 && back.full, '6.1', 'back in the hall from a run (G.game.toLobby): the class\'s kit again, nothing of the run\'s things (its skill swap included), no coins, no boons, full health', { diff: backD, coins: back.coins });
    const again = await down();
    const againD = cmp(again);
    check(!Object.keys(againD).length, '6.2', 'and down again from there: the run starts as with nothing done', againD);
    // the record kept in slot 1 is the run's, not the hall's: 続きから gives the run back as it was saved
    await p.eval('G.game.saveRun(G.game.area, G.game.stage); 1');
    const rec1 = await J("const d = G.game.loadRun(1); return d ? { skills: d.skills.join(), inv: d.invGrid.bag.map((o) => o.id + 'x' + o.n).sort().join(), area: d.area, t: d.t } : null;");
    await p.eval('G.game.toLobby(); 1'); await sleep(400); await p.eval('play()'); await p.frames(3);

    // ---- saving while in the hall (C7) ----
    const sv0 = await J("const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^abyss_run_v1/.test(k)) o[k] = localStorage.getItem(k).length + ':' + JSON.parse(localStorage.getItem(k)).t; } return o;");
    await J(`const P = G.player; swapSk(1, 3); G.game.stowGun(P.weapon); return 1;`);
    await p.gameFor(0.5).catch(() => {}); await sleep(3600);
    await p.eval("G.MidSave.tick(true); window.dispatchEvent(new Event('pagehide')); document.dispatchEvent(new Event('visibilitychange')); 1");
    const sv1 = await J("const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^abyss_run_v1/.test(k)) o[k] = localStorage.getItem(k).length + ':' + JSON.parse(localStorage.getItem(k)).t; } return { o, can: G.MidSave.canSave(), slot: G.game.slot, area: G.game.area };");
    check(JSON.stringify(sv0) === JSON.stringify(sv1.o) && !sv1.can, '7.1', 'standing in the hall, changes made: no record is written or touched (the mid-area save does not run: area 0, no slot)', { before: sv0, after: sv1 });
    const rec1b = await J("const d = G.game.loadRun(1); return d ? { skills: d.skills.join(), area: d.area, t: d.t, mid: !!d.mid } : null;");
    check(!!rec1 && !!rec1b && rec1.t === rec1b.t && rec1.skills === rec1b.skills, '7.2', 'the run kept in slot 1 is as it was saved in the run', { saved: rec1, now: rec1b });
    // 続きから from the stele: the saved run, not the hall's state
    await p.eval("G.Lobby.open('stele'); 1"); await sleep(300);
    await p.eval("document.querySelector('#screens [data-go=\"1\"]').click(); 1");
    await p.until("!G.Lobby.active && !!G.game.run && !G.game.run.lobby && !G.world.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()'); await p.frames(3);
    const cont = await J('return snapP();');
    check(cont.skills === rec1.skills.split(',').map((s) => s || '-').join() && cont.slot === 1 && cont.guns.length === 1, '7.3', '続きから at the stele: the run as saved (its skills\' order, its gun), nothing of the hall\'s changes', { skills: cont.skills, saved: rec1.skills, guns: cont.guns });
    // a reload while in the hall: where the page comes up, and what you carry
    await p.eval('G.game.toLobby(); 1'); await sleep(400); await p.eval('play()'); await p.frames(3);
    await J(`const P = G.player; swapSk(1, 3); G.game.stowGun(P.weapon); return 1;`);
    await p.eval('G.game.debug = true; setTimeout(() => location.reload(), 50); 1');
    await sleep(1500);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval(SETUP);
    const rl = await J("return { st: G.game.state, act: G.Lobby.active, slots: G.game.slotsUsed(), cls: G.Classes.last() };");
    info('7.4', 'the page reloaded while standing in the hall (changes made): where it comes up', rl);
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(500); await p.eval('play()'); await p.frames(4);
    const rl2 = await J('return snapP();');
    const rlD = diff(hall0, rl2); delete rlD.ground;
    check(rl.st === 'title' && /gun:/.test(rl2.bag) && Object.keys(rlD).every((k) => ['guns', 'order', 'meleeMode', 'bag'].includes(k)), '7.4', 'after the reload, into the hall again: the title first, then what was carried there as it lay (the gun put away still in the bag: hallkit.js; the skills\' swap made with it put away is not kept)', { diff: rlD });

    // ---- the merit table: things bought, and what the hall shows (A3) ----
    const buy = await J(`const M = G.Meta; if (!M) return null; const d = G.save.data; d.meta = d.meta || {}; d.meta.got = (d.meta.got || 0) + 5000; G.save.write();
      const o = { potion: M.buy({ common: 'potion' }), coins: M.buy({ common: 'coins' }), boon: M.buy({ common: 'boon' }), armor: M.buy({ cls: 'soldier', grade: 'a' }), gun: M.buy({ cls: 'soldier', grade: 'g' }), lv: M.buy({ cls: 'soldier', grade: 'lv' }) };
      o.kit = M.kitOf('soldier'); o.coinsAmt = M.COMMON_BY.coins.amount[1]; return o;`);
    if (!buy) info('3.2', 'no merit table (G.Meta) in this build: skipped');
    else {
      info('3.2', 'bought at the merit table: a medkit more, starting coins, the first boon, a set of armour, a better gun, the skill one level up; the kit that results', buy);
      // (closing the merit table's screen deals the kit again: lobby.js closeUI)
      await p.eval('G.Lobby.closeUI(); play()'); await p.frames(4);
      const mh0 = await J(`const s = snapP(), k = G.Meta.kitOf('soldier'); return { guns: s.guns, equip: s.equip, inv: s.inv, coins: s.coins, metaBoon: s.metaBoon, metaKit: !!G.game.run.metaKit, ground: s.ground };`);
      check(mh0.guns[0].startsWith(buy.kit.gun) && buy.kit.armor.every((id) => mh0.equip.includes(id)) && /"h_medkit":2/.test(mh0.inv), '3.2', 'standing in the hall, the merit table closed after buying: hands, armour and items are the kit it makes (spec 13.6: put on there and then)', mh0);
      check(mh0.coins === 0 && !mh0.metaBoon && !mh0.metaKit, '3.2b', 'the once-a-run gifts are not given in the hall: no coins, no first boon', mh0);
      await p.eval('hall()'); await p.frames(4);
      const mh = await J(`const s = snapP(); return { guns: s.guns, equip: s.equip, inv: s.inv, lv: s.lv, coins: s.coins, metaBoon: s.metaBoon };`);
      check(mh.guns[0].startsWith(buy.kit.gun) && buy.kit.armor.every((id) => mh.equip.includes(id)) && /"h_medkit":2/.test(mh.inv) && mh.coins === 0 && !mh.metaBoon, '3.2c', 'entered again: the same kit, still no coins or boon', mh);
      // a purchase made while standing there: put in hand as the table's screen closes, nothing of the old weapon left on the floor
      const g0 = await J('return { ground: G.Inv.ground.length, melee: G.player.melee.id };');
      await p.eval("G.Meta.buy({ cls: 'soldier', grade: 'm' }); G.Lobby.closeUI(); play()"); await p.frames(3);
      const mh2 = await J(`const k = G.Meta.kitOf('soldier'); return { melee: G.player.melee.id, kitMelee: k.melee, ground: G.Inv.ground.length };`);
      check(mh2.melee === mh2.kitMelee && mh2.melee !== g0.melee && mh2.ground === g0.ground, '3.3', 'a purchase made while standing in the hall (the melee weapon\'s grade): put in hand as the screen closes, the old one not on the floor', { before: g0, after: mh2 });
      await p.eval("G.Lobby.setClass('soldier'); 1"); await p.frames(2);
      const mh3 = await J(`const s = snapP(), k = G.Meta.kitOf('soldier'); return { guns: s.guns, melee: s.melee, equip: s.equip, inv: s.inv, kit: { gun: k.gun, melee: k.melee, armor: k.armor } };`);
      info('3.3b', 'the class put on again at the bench after buying', mh3);
      const mR = await down();
      const mk = await J(`const k = G.Meta.kitOf('soldier'); return { gun: k.gun, melee: k.melee, armor: k.armor, lv: k.lv, metaKit: G.game.run.metaKit, metaBoon: G.game.run.metaBoon || null };`);
      check(mR.guns[0].startsWith(mk.gun) && mk.armor.every((id) => mR.equip.includes(id)) && mR.melee === mk.melee, '4.7', 'down after buying: the run starts with the kit the merit table makes', { run: { guns: mR.guns, melee: mR.melee, equip: mR.equip, inv: mR.inv, lv: mR.lv }, kit: mk });
      check(mR.coins === buy.coinsAmt && mk.metaKit === 1 && !!mk.metaBoon, '4.7b', 'and the once-a-run gifts given once, in the run: the coins bought exactly, the first boon due', { coins: mR.coins, want: buy.coinsAmt, metaKit: mk.metaKit, metaBoon: mk.metaBoon });
      // the kit's armour taken off into the bag in the hall
      await p.eval('hall()'); await p.frames(4);
      const ar = await J(`const P = G.player, IV = G.Inv, o = { equip0: snapP().equip }; const k = Object.keys(P.equip).find((x) => P.equip[x]);
        if (!k) { o.none = true; return o; } o.slot = k; o.un = IV.unequip(P, k, P.bag); o.bag = P.bag.items.filter((i) => i.type === 'armor').map((i) => i.id).join(); return o;`);
      info('2.7', 'the kit\'s armour taken off into the bag in the hall', ar);
      if (!ar.none) { const aR = await down(); check(aR.equip.split(';').includes(ar.slot + '=') && aR.bag.includes('armor:' + ar.bag), '4.8', 'kit armour taken off into the bag in the hall, then down: in the bag in the run too, as it lay (hallkit.js)', { run: aR.equip, bag: aR.bag, piece: ar.bag, base: mR.equip }); }
      else check(false, '4.8', 'no armour worn in the hall after buying a set (see 3.2)');
      await p.eval("G.Meta.refundAll(); 1");
    }

    // ---- what P.resetRun / GM.startRun make again, read from the player before and after (B5) ----
    await p.eval('hall()'); await p.frames(4);
    await J(`const P = G.player;
      P.perks = ['x_test']; P.permMaxHp = 25; P.os = 30; P.pileCd = 7; P.grappleCd = 6; P.miserArea = 3; P.meleeMode = false; P.st = { burn: 2 };
      P.revives = 1; P.pileTome = 2; P._cs = { test: 1 }; P.kitAtts = ['att_test']; P.phoenixUsed = true; P.tShields = [{ left: 5, t: 3 }]; return 1;`);
    await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); G.Lobby.descend(); 1');
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
    const lk = await J(`const P = G.player; return { perks: P.perks, permMaxHp: P.permMaxHp, os: P.os, pileCd: P.pileCd, grappleCd: P.grappleCd, miserArea: P.miserArea === undefined ? 'undef' : P.miserArea, st: P.st, revives: P.revives, pileTome: P.pileTome, _cs: P._cs, kitAtts: P.kitAtts, phoenixUsed: P.phoenixUsed, tShields: P.tShields };`);
    await p.running(null, 90000); await p.eval('play()');
    const kept = Object.keys(lk).filter((k) => JSON.stringify(lk[k]) !== JSON.stringify({ perks: [], permMaxHp: 0, os: 0, pileCd: 0, grappleCd: 0, miserArea: 'undef', st: {}, revives: lk.revives, pileTome: 0, _cs: null, kitAtts: lk.kitAtts, phoenixUsed: false, tShields: [] }[k]));
    info('5.1', 'set by hand in the hall, read right after the run began (before its first frames): what P.resetRun did not make again', { kept, values: lk });
    check(lk.miserArea === 'undef', '5.1b', '守銭奴の執念\'s area (P.miserArea) set in the hall: cleared as the run begins', { miserArea: lk.miserArea });
    const lk2 = await J(`const P = G.player; return { grappleCd: P.grappleCd, pileCd: P.pileCd, miserArea: P.miserArea, st: P.st };`);
    info('5.2', 'the same, after the run\'s first frames', lk2);

    const errs = p.errs.filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs.length, '9.9', 'no errors on the page', errs.slice(0, 4).join(' | ').slice(0, 800));
    await p.close();
    }

    // ---- a phone's width: the bag's ways of throwing away (a long press's menu, a finger dragging out of the frame) ----
    const t = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await t.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await t.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
    await t.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000);
    await t.booted();
    await t.eval(SETUP);
    await t.eval("G.Classes.remember('soldier'); hall(); G.Inv.addParts(G.player, G.Parts.R[0], 2, true); 1"); await t.frames(4);
    await t.eval('G.InvUI.open(null); 1'); await t.frames(4); await sleep(600);
    const TJ = async (expr) => JSON.parse(await t.eval(`JSON.stringify((() => { ${expr} })())`));
    // (what you hold, wherever it is - a gun dragged onto the bag is put away there, which is not losing it - and what lies on the floor)
    const tsnap = "const P = G.player, IV = G.Inv, held = P.weapons.map((w) => w.id).concat(P.melee.id === (G.BARE_MELEE || 'fists') ? [] : [P.melee.id], P.bag.items.map((i) => i.id + (i.n > 1 ? 'x' + i.n : '')), Object.values(P.equip || {}).filter(Boolean).map((v) => v.id)); return JSON.stringify({ held: held.sort().join(), ground: IV.ground.length, inv: P.inv, parts: JSON.stringify(P.parts || null) });";
    const ms0 = await TJ(tsnap);
    const SELM = '#inv-ui .iv-it, #inv-ui .iv-wbox[data-wslot]:not(.empty), #inv-ui [data-melee], #inv-ui .iv-pt.have';
    const pts = await TJ(`return [...document.querySelectorAll(${JSON.stringify(SELM)})].map((e) => { const r = e.getBoundingClientRect(); return [r.left + Math.min(12, r.width / 2), r.top + Math.min(12, r.height / 2), e.className.split(' ')[0]]; }).filter(([x, y]) => x > 0 && y > 0 && x < innerWidth && y < innerHeight);`);
    const mres = { targets: pts.length, kinds: pts.map((x) => x[2]).join(), menus: 0, bad: [] };
    const touch = (type, x, y) => t.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 31, x, y }] });
    for (const [x, y, cls] of pts) {
      await t.eval("document.querySelectorAll('.iv-menu').forEach((m) => m.remove()); 1");
      let m = null;
      if (cls === 'iv-pt') { await touch('touchStart', x, y); await touch('touchEnd'); await sleep(150); }
      else { await touch('touchStart', x, y); await sleep(900); m = await TJ("const m = document.querySelector('.iv-menu'); return m ? m.textContent : null;"); await touch('touchEnd'); await sleep(150); }
      if (m === null) m = await TJ("const m = document.querySelector('.iv-menu'); return m ? m.textContent : null;");
      if (m !== null) { mres.menus++; if (/捨て/.test(m)) mres.bad.push('menu ' + cls); }
      if (await t.eval("!!document.getElementById('iv-dropring')")) mres.bad.push('ring ' + cls);
    }
    await t.eval("document.querySelectorAll('.iv-menu').forEach((m) => m.remove()); 1");
    const pts2 = await TJ(`return [...document.querySelectorAll('#inv-ui .iv-it, #inv-ui .iv-wbox[data-wslot]:not(.empty), #inv-ui [data-melee]')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + Math.min(12, r.width / 2), r.top + Math.min(12, r.height / 2)]; }).filter(([x, y]) => x > 0 && y > 0 && x < innerWidth && y < innerHeight);`);
    // (where to let go: a spot of the screen outside the bag's boxes, if the phone's layout leaves one)
    const OUTSEL = '.iv-panel, .iv-spec, [data-grid], [data-wslot], [data-sk], [data-melee], [data-eq], [data-as], .iv-parts';
    const W = 844, H = 390;
    const outPt = await TJ(`const c = [[3, 3], [${W} - 3, 3], [3, ${H} - 3], [${W} - 3, ${H} - 3], [${W} / 2, 3], [${W} / 2, ${H} - 3], [3, ${H} / 2], [${W} - 3, ${H} / 2]];
      for (const [x, y] of c) { const e = document.elementFromPoint(x, y); if (e && !e.closest(${JSON.stringify(OUTSEL)})) return [x, y, e.id || e.className || e.tagName]; } return [3, ${H} - 3, 'none'];`);
    mres.out = outPt;
    for (const [x, y] of pts2) {
      await touch('touchStart', x, y); await sleep(40);
      for (let k = 1; k <= 5; k++) { await touch('touchMove', x + (outPt[0] - x) * k / 5, y + (outPt[1] - y) * k / 5); await sleep(16); }
      await touch('touchEnd'); await sleep(450);
    }
    const ms1 = await TJ(tsnap);
    const foot = await TJ("const f = document.querySelector('#inv-ui .iv-footbar'); return f ? f.textContent : '';");
    check(!mres.bad.length && ms0 === ms1 && !/捨て/.test(foot) && mres.menus > 0 && pts2.length > 0, '10.4', 'a phone (844x390): no 捨てる in a long press\'s menu or the help line, nothing leaves the bag when a finger drags it out of the frame', { mres, drags: pts2.length, same: ms0 === ms1, diff: ms0 === ms1 ? undefined : [ms0, ms1], W });
    const terrs = t.errs.filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!terrs.length, '9.9b', 'no errors on the phone\'s page', terrs.slice(0, 4).join(' | ').slice(0, 800));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY INV AUDIT: ${fails.length} FAIL\n - ${fails.join('\n - ')}` : '\nLOBBY INV AUDIT: no FAIL');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
