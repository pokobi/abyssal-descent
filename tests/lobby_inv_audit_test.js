'use strict';
// An audit, not a gate: what the hall of descent (js/lobby.js) does with what you carry, and what the run you go down into starts with.
// In the hall the bag, the status sheet, the guns, the skills and the items work as in a run (stage 'lobby', area 0); the lift calls
// GM.startRun, whose P.resetRun deals the class's kit again. Each case here changes something in the hall (the skills' order, a gun put
// away or thrown down, the melee weapon thrown down, the items, a skill and the ultimate used, a class put on, things bought at the merit
// table), goes down, and sets the run's first state beside that of a run gone down into with nothing changed.
// Lines: "ok   [n] what | values", "FAIL [n] what | values" (not as expected: a fault, it seems), "info [n] what | values" (a fact to judge).
// Run alone, muted, on its own port: COOP_PORT=9963 node tests/lobby_inv_audit_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9963;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const out = (tag, n, what, v) => console.log(`${tag} [${n}] ${what}${v === undefined ? '' : ' | ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
  const check = (ok, n, what, v) => { out(ok ? 'ok  ' : 'FAIL', n, what, v); if (!ok) fails.push(n + ' ' + what); };
  const info = (n, what, v) => out('info', n, what, v);
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    const setup = `G.save.data.settings.volume = 0; G.save.data.settings.lobbyAsked = true; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true;
      window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
      window.hall = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.toTitle(); G.Lobby.enter({ noAsk: true, quiet: true }); play(); return 1; };
      window.goLift = () => { const P = G.player, L = G.Lobby, O = L.LAYOUT.origin, lf = L.LAYOUT.lift; P.pos.set(lf.x + O.x, 0.001, lf.z + O.z); P.vel.set(0, 0, 0); P.yaw = Math.PI; return 1; };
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
          coins: g.run ? g.run.coins : null, ground: G.Inv.ground.length, slot: g.slot, runLobby: !!(g.run && g.run.lobby), runDev: !!(g.run && g.run.dev),
        };
      }; 1`;
    await p.eval(setup);
    await p.eval("G.Classes.remember('soldier'); 1");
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
    const base = await down();
    check(base.area === 1 && base.slot === 1 && !base.runLobby, '4.0', 'nothing done in the hall: down into area 1, the first record', { area: base.area, slot: base.slot });
    info('4.0', 'the run\'s first state after nothing was done in the hall (the base the cases below are set beside)', base);
    const base2 = await (async () => { await p.eval('hall()'); await p.frames(4); return down(); })();
    const noise = diff(base, base2);
    info('4.0b', 'the base taken twice: what differs between two plain departures (left out of the comparisons below)', noise);
    const noisy = new Set(Object.keys(noise));
    const cmp = (r) => { const d = diff(base, r); for (const k of noisy) delete d[k]; return d; };

    // ---- case: the skills' order changed in the bag (invui.js swapSkills: slot 1 <-> slot 3) ----
    await p.eval('hall()'); await p.frames(4);
    const sw = await J(`const P = G.player, i = 1, j = 3; const before = P.skills.map((s) => (s ? s.id : '-')).join();
      const t = P.skills[i]; P.skills[i] = P.skills[j]; P.skills[j] = t; G.ui.buildAbilityRow && G.ui.buildAbilityRow(); G.ui.refreshItems && G.ui.refreshItems();
      return { before, after: P.skills.map((s) => (s ? s.id : '-')).join() };`);
    await p.frames(4);
    const swR = await down();
    const swD = cmp(swR);
    info('2.1', 'skills swapped in the hall (slot 1 <-> 3)', sw);
    check(!Object.keys(swD).length, '4.1', 'skills swapped in the hall, then down: the run starts with the kit\'s order (as with nothing done)', { run: swR.skills, base: base.skills, diff: swD });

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
    check(use.mag1 === use.mag0 && use.g1 === use.g0, '2.2', 'in the hall nothing is used up: magazine and grenades as they were', use);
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
    check(!blR.temps && !blR2.temps && !blR2.auras && blR.cd === '0,0,-,-,-', '4.2b', 'in the run: none of those timed effects, cooldowns 0', { first: { temps: blR.temps, cd: blR.cd }, after1s: blR2 });
    await p.eval("G.Classes.remember('soldier'); 1");
    // an item's motion under way when the lift leaves (in the hall health is held full, so a heal is refused there: set low by hand here)
    await p.eval('hall()'); await p.frames(4);
    const im = await J(`const P = G.player; P.hp = P.stats.maxHp - 40; G.abilities.useItemId('h_bandage'); const o = { busy: G.ItemAnim.busy(), inv: JSON.stringify(P.inv) };
      for (let i = 1; i <= 3; i++) G.game.clearRun(i); G.Lobby.descend(); return o;`);
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()'); await p.gameFor(1.5).catch(() => {});
    const imR = await J('return { temps: snapP().temps, inv: snapP().inv, busy: G.ItemAnim.busy() };');
    check(!/regen_h_bandage/.test(imR.temps), '4.3b', 'a bandage being used as the lift leaves: its healing does not come into the run', { hall: im, run: imR });

    // ---- case: items: the bandage / medkit used at full health, and a stack thrown down ----
    await p.eval('hall()'); await p.frames(4);
    const it0 = await J(`const P = G.player, A = G.abilities; const o = { inv0: JSON.stringify(P.inv), full: P.hp >= P.stats.maxHp };
      A.useItemId('h_bandage'); o.inv1 = JSON.stringify(P.inv);
      P.hp = Math.max(1, P.stats.maxHp - 40); o.hpLow = P.hp; A.useItemId('h_bandage'); o.inv2 = JSON.stringify(P.inv); o.hpAfterUse = P.hp; return o;`);
    await p.gameFor(0.4);
    await p.until('!G.ItemAnim.busy()', 10000).catch(() => {}); // (the bandage's motion over, so that it does not reach into the next case: see 4.3b)
    const it1 =await J(`const P = G.player; return { hp: P.hp, max: P.stats.maxHp, inv: JSON.stringify(P.inv) };`);
    info('2.3', 'in the hall the rules hold health full each frame: a heal is refused at full health; set low by hand, it is filled again by the rules before the item\'s motion ends', Object.assign(it0, it1));
    // throw every medkit / bandage stack down (invui.js discard: out of the bag / pocket, onto the floor)
    const thr = await J(`const P = G.player, IV = G.Inv, o = { ground0: IV.ground.length };
      const all = IV.pcs(P).reduce((a, c) => a.concat(c.items.map((it) => [c, it])), []).filter(([c, it]) => it.type === 'item' && (it.id === 'h_bandage' || it.id === 'h_medkit'));
      for (const [c, it] of all) { IV.remove(c, it); it.rot = false; IV.dropToGround(it, P.pos.clone().add(new THREE.Vector3(0, 0.4, 0))); }
      o.n = all.length; o.inv = JSON.stringify(P.inv); o.ground = IV.ground.length; o.onFloor = IV.ground.map((g) => g.it.id + 'x' + g.it.n).join(); return o;`);
    check(thr.ground > thr.ground0 && thr.inv === '{}', '2.4', 'items thrown away in the hall lie on its floor (not gone)', thr);
    const pk = await J(`const P = G.player, IV = G.Inv; const g = IV.ground.find((x) => x.it.id === 'h_medkit'); if (!g) return null; IV.pickUp(g); return { inv: JSON.stringify(P.inv), ground: IV.ground.length };`);
    check(!!pk && /h_medkit/.test(pk.inv), '2.4b', 'and can be picked up again there', pk);
    await p.eval(`const P = G.player, IV = G.Inv; const g = IV.ground.find((x) => x.it.id === 'h_medkit'); if (g) IV.pickUp(g); 1`); // (left: the bandages on the floor)
    const itR = await down();
    const itD = cmp(itR);
    check(!Object.keys(itD).length, '4.3', 'items thrown down in the hall (the bandages left on the floor), then down: the run has the kit\'s items again', { run: itR.inv, base: base.inv, diff: itD });

    // ---- case: the gun put into the bag, then the gun and the melee weapon thrown down; the order of the keys swapped ----
    await p.eval('hall()'); await p.frames(4);
    const gw = await J(`const P = G.player, GM = G.game, o = {};
      const o0 = G.weapons.order(); P.wOrder = [o0[1] || null, o0[0] || null]; G.ui.refreshWeapon(); o.order = G.weapons.order().map((t) => (t === 'm' ? 'm' : t ? t.id : null)).join();
      o.stow = GM.stowGun(P.weapon); o.guns1 = P.weapons.length; o.bag = P.bag.items.filter((i) => i.type === 'gun').map((i) => i.id).join();
      return o;`);
    info('2.5', 'in the hall: the keys of the guns swapped, then the gun put into the bag (empty hands)', gw);
    const gwR = await down();
    const gwD = cmp(gwR);
    check(!Object.keys(gwD).length, '4.4', 'gun put away in the bag and the keys swapped in the hall, then down: the run starts with the kit\'s gun in hand', { run: { guns: gwR.guns, order: gwR.order, bag: gwR.bag }, diff: gwD });
    await p.eval('hall()'); await p.frames(4);
    const gd = await J(`const P = G.player, GM = G.game, IV = G.Inv, o = { gun: P.weapon.id, melee: P.melee.id, g0: IV.ground.length };
      o.dropGun = GM.dropGun(P.weapon); o.dropMelee = GM.dropMelee(); o.guns = P.weapons.length; o.meleeNow = P.melee.id; o.ground = IV.ground.map((g) => g.it.type + ':' + g.it.id).join();
      return o;`);
    check(gd.dropGun && gd.dropMelee && gd.guns === 0 && /gun:/.test(gd.ground), '2.6', 'the kit\'s gun and melee weapon can be thrown down in the hall: they lie on the floor, hands empty', gd);
    const pg = await J(`const P = G.player, IV = G.Inv; const g = IV.ground.find((x) => x.it.type === 'gun'); IV.pickUp(g); return { guns: P.weapons.map((w) => w.id + (w.kit ? '*' : '')).join(), ground: IV.ground.length };`);
    check(/\*/.test(pg.guns), '2.6b', 'the kit\'s gun picked up again in the hall keeps its kit mark', pg);
    await p.eval('G.game.dropGun(G.player.weapon); 1');
    const gdR = await down();
    const gdD = cmp(gdR);
    check(!Object.keys(gdD).length, '4.5', 'the kit\'s gun and melee weapon thrown down in the hall, then down: both are back in hand in the run', { run: { guns: gdR.guns, melee: gdR.melee }, diff: gdD });

    // ---- case: a class put on at the bench after things were done (A3) ----
    await p.eval('hall()'); await p.frames(4);
    const cl = await J(`const P = G.player, GM = G.game, IV = G.Inv, o = {};
      GM.stowGun(P.weapon); o.bagBefore = P.bag.items.filter((i) => i.type === 'gun').map((i) => i.id).join();
      GM.dropMelee(); o.groundBefore = IV.ground.map((g) => g.it.type + ':' + g.it.id).join();
      const t = P.skills[1]; P.skills[1] = P.skills[3]; P.skills[3] = t;
      G.Lobby.setClass('mage');
      const c = G.Classes.BY.mage, s = snapP();
      o.cls = s.cls; o.guns = s.guns; o.melee = s.melee; o.skills = s.skills; o.bag = s.bag; o.ground = IV.ground.map((g) => g.it.type + ':' + g.it.id).join();
      o.kitOk = P.weapons.length === 1 && P.weapons[0].id === c.gun && P.melee.id === c.melee && P.skills[0].id === c.ult && P.skills[1] && P.skills[1].id === c.skill;
      o.bagGuns = P.bag.items.filter((i) => i.type === 'gun').length; return o;`);
    check(cl.kitOk && cl.bagGuns === 0, '3.1', 'a class put on at the bench after the gun was stowed and the skills moved: hands, bag and skills are the new class\'s kit, nothing of the last one in the bag', cl);
    info('3.1b', 'what was thrown down before the change, on the hall\'s floor after it', { ground: cl.ground });
    const pm = await J(`const P = G.player, IV = G.Inv; const g = IV.ground.find((x) => x.it.type === 'melee'); if (!g) return null; IV.pickUp(g); return { melee: P.melee.id, cls: P.cls, bag: P.bag.items.map((i) => i.type + ':' + i.id).join() };`);
    info('3.1c', 'the last class\'s melee weapon picked up after the change', pm);
    const clR = await down();
    check(clR.cls === 'mage' && clR.melee === (await p.eval('G.Classes.BY.mage.melee')) && clR.skills === (await J("const c = G.Classes.BY.mage; return [c.ult, c.skill, '-', '-', '-'].join();")), '4.6', 'down after the class change (with the last class\'s weapon picked up): the run is the new class\'s kit only', { cls: clR.cls, guns: clR.guns, melee: clR.melee, skills: clR.skills, bag: clR.bag });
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
    const rr = await down();
    const mut = await J(`const P = G.player, GM = G.game, IV = G.Inv; GM.run.coins = 777; P.addBuff(Object.keys(G.BUFF_BY_ID).find((k) => G.BUFF_BY_ID[k].mods && G.BUFF_BY_ID[k].cat !== 'curse'));
      IV.give(P, 'item', 'h_medkit', 2); const t = P.skills[1]; P.skills[1] = P.skills[2]; P.skills[2] = t; P.hp = 30;
      const gun = G.WEAPONS.find((w) => w.rarity === 'rare' && w.id !== P.weapon.id); GM.takeGun({ type: 'gun', id: gun.id, n: 1, gun: {} }, true);
      GM.saveRun(GM.area, GM.stage); return snapP();`);
    info('6.0', 'the run changed by hand before going back (coins, a boon, two medkits, a rare gun, the skills moved, health 30)', { coins: mut.coins, buffs: mut.buffs, inv: mut.inv, guns: mut.guns, skills: mut.skills, hp: mut.hp });
    await p.eval('G.game.toLobby(); 1'); await sleep(500); await p.eval('play()'); await p.frames(4);
    const back = await J('return snapP();');
    const backD = diff(hall0, back); for (const k of ['ground']) delete backD[k];
    check(!Object.keys(backD).length && back.runLobby && back.coins === 0 && back.full, '6.1', 'back in the hall from a run (G.game.toLobby): the class\'s kit again, nothing of the run\'s things, no coins, no boons, full health', { diff: backD, coins: back.coins });
    const again = await down();
    const againD = cmp(again);
    check(!Object.keys(againD).length, '6.2', 'and down again from there: the run starts as with nothing done', againD);
    // the record kept in slot 1 is the run's, not the hall's: 続きから gives the run back as it was saved
    await p.eval('G.game.saveRun(G.game.area, G.game.stage); 1');
    const rec1 = await J("const d = G.game.loadRun(1); return d ? { skills: d.skills.join(), inv: d.invGrid.bag.map((o) => o.id + 'x' + o.n).sort().join(), area: d.area, t: d.t } : null;");
    await p.eval('G.game.toLobby(); 1'); await sleep(400); await p.eval('play()'); await p.frames(3);

    // ---- saving while in the hall (C7) ----
    const sv0 = await J("const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^abyss_run_v1/.test(k)) o[k] = localStorage.getItem(k).length + ':' + JSON.parse(localStorage.getItem(k)).t; } return o;");
    await J(`const P = G.player, t = P.skills[1]; P.skills[1] = P.skills[3]; P.skills[3] = t; G.game.dropGun(P.weapon); return 1;`);
    await p.gameFor(0.5).catch(() => {}); await sleep(3600);
    await p.eval("G.MidSave.tick(true); window.dispatchEvent(new Event('pagehide')); document.dispatchEvent(new Event('visibilitychange')); 1");
    const sv1 = await J("const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^abyss_run_v1/.test(k)) o[k] = localStorage.getItem(k).length + ':' + JSON.parse(localStorage.getItem(k)).t; } return { o, can: G.MidSave.canSave(), slot: G.game.slot, area: G.game.area };");
    check(JSON.stringify(sv0) === JSON.stringify(sv1.o) && !sv1.can, '7.1', 'standing in the hall, changes made: no record is written or touched (the mid-area save does not run: area 0, no slot)', { before: sv0, after: sv1 });
    const rec1b = await J("const d = G.game.loadRun(1); return d ? { skills: d.skills.join(), area: d.area, t: d.t, mid: !!d.mid } : null;");
    check(!!rec1 && !!rec1b && rec1.t === rec1b.t && rec1.skills === rec1b.skills, '7.2', 'the run kept in slot 1 is as it was saved in the run', { saved: rec1, now: rec1b });
    // 続きから from the stele: the saved run, not the hall's state
    await p.eval("G.Lobby.open('stele'); 1"); await sleep(300);
    await p.eval("document.querySelectorAll('#screens .choice')[1].click(); 1"); await sleep(300);
    await p.eval("[...document.querySelectorAll('#screens .choice')].find((c) => !c.classList.contains('disabled')).click(); 1");
    await p.until("!G.Lobby.active && !!G.game.run && !G.game.run.lobby && !G.world.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()'); await p.frames(3);
    const cont = await J('return snapP();');
    check(cont.skills === rec1.skills.split(',').map((s) => s || '-').join() && cont.slot === 1 && cont.guns.length === 1, '7.3', '続きから at the stele: the run as saved (its skills\' order, its gun), nothing of the hall\'s changes', { skills: cont.skills, saved: rec1.skills, guns: cont.guns });
    // a reload while in the hall: where the page comes up, and what you carry
    await p.eval('G.game.toLobby(); 1'); await sleep(400); await p.eval('play()'); await p.frames(3);
    await J(`const P = G.player, t = P.skills[1]; P.skills[1] = P.skills[3]; P.skills[3] = t; G.game.stowGun(P.weapon); return 1;`);
    await p.eval('G.game.debug = true; setTimeout(() => location.reload(), 50); 1');
    await sleep(1500);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval(setup);
    const rl = await J("return { st: G.game.state, act: G.Lobby.active, slots: G.game.slotsUsed(), cls: G.Classes.last() };");
    info('7.4', 'the page reloaded while standing in the hall (changes made): where it comes up', rl);
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(500); await p.eval('play()'); await p.frames(4);
    const rl2 = await J('return snapP();');
    const rlD = diff(hall0, rl2); delete rlD.ground;
    check(rl.st === 'title' && !Object.keys(rlD).length, '7.4', 'after the reload, into the hall again: the title first, then the class\'s kit (nothing of the hall\'s changes kept)', { diff: rlD });

    // ---- the merit table: things bought, and what the hall shows (A3) ----
    const buy = await J(`const M = G.Meta; if (!M) return null; const d = G.save.data; d.meta = d.meta || {}; d.meta.got = (d.meta.got || 0) + 5000; G.save.write();
      const o = { potion: M.buy({ common: 'potion' }), coins: M.buy({ common: 'coins' }), armor: M.buy({ cls: 'soldier', grade: 'a' }), gun: M.buy({ cls: 'soldier', grade: 'g' }), lv: M.buy({ cls: 'soldier', grade: 'lv' }) };
      o.kit = M.kitOf('soldier'); return o;`);
    if (!buy) info('3.2', 'no merit table (G.Meta) in this build: skipped');
    else {
      info('3.2', 'bought at the merit table: a medkit more, starting coins, a set of armour, a better gun, the skill one level up; the kit that results', buy);
      await p.eval('hall()'); await p.frames(4);
      const mh = await J(`const P = G.player, k = G.Meta.kitOf('soldier'), s = snapP(); return { guns: s.guns, equip: s.equip, inv: s.inv, lv: s.lv, kit: { gun: k.gun, armor: k.armor, lv: k.lv }, metaOn: G.Meta.on(), slot: G.game.slot };`);
      const hallHas = mh.guns[0].startsWith(buy.kit.gun) && buy.kit.armor.every((id) => mh.equip.includes(id)) && /"h_medkit":2/.test(mh.inv);
      check(hallHas, '3.2', 'in the hall after buying (entered again): hands, armour and items are the kit as the merit table makes it (spec 13.6: the kit chosen is put on there and then)', mh);
      // also right after a purchase made while standing there, without going out
      const mh2 = await J(`const M = G.Meta; M.buy({ cls: 'soldier', grade: 'm' }); const k = M.kitOf('soldier'); return { melee: G.player.melee.id, kitMelee: k.melee };`);
      check(mh2.melee === mh2.kitMelee, '3.3', 'a purchase made while standing in the hall (the melee weapon\'s grade): put in hand there and then', mh2);
      await p.eval("G.Lobby.setClass('soldier'); 1"); await p.frames(2);
      const mh3 = await J(`const s = snapP(), k = G.Meta.kitOf('soldier'); return { guns: s.guns, melee: s.melee, equip: s.equip, inv: s.inv, kit: { gun: k.gun, melee: k.melee, armor: k.armor } };`);
      info('3.3b', 'the class put on again at the bench after buying', mh3);
      const mR = await down();
      const mk = await J(`const k = G.Meta.kitOf('soldier'); return { gun: k.gun, melee: k.melee, armor: k.armor, lv: k.lv };`);
      check(mR.guns[0].startsWith(mk.gun) && mk.armor.every((id) => mR.equip.includes(id)) && mR.melee === mk.melee, '4.7', 'down after buying: the run starts with the kit the merit table makes', { run: { guns: mR.guns, melee: mR.melee, equip: mR.equip, inv: mR.inv, lv: mR.lv, coins: mR.coins }, kit: mk });
      // armour of the kit taken off / thrown down in the hall (only possible where the hall shows it)
      await p.eval('hall()'); await p.frames(4);
      const ar = await J(`const P = G.player, IV = G.Inv, o = { equip0: snapP().equip }; const k = Object.keys(P.equip).find((x) => P.equip[x]);
        if (!k) { o.none = true; return o; } o.slot = k; o.un = IV.unequip(P, k); o.bag = P.bag.items.filter((i) => i.type === 'armor').map((i) => i.id).join();
        const it = P.bag.items.find((i) => i.type === 'armor'); if (it) { IV.remove(P.bag, it); IV.dropToGround(it, P.pos.clone()); } o.ground = IV.ground.map((g) => g.it.id).join(); return o;`);
      info('2.7', 'the kit\'s armour taken off and thrown down in the hall', ar);
      if (!ar.none) { const aR = await down(); check(aR.equip === mR.equip, '4.8', 'kit armour thrown down in the hall, then down: worn again in the run', { run: aR.equip, base: mR.equip }); }
      else info('4.8', 'no armour worn in the hall to throw down (the merit kit is not put on there: see 3.2) - not checked');
      await p.eval("G.Meta.refundAll(); 1");
    }

    // ---- what P.resetRun / GM.startRun make again, read from the player before and after (B5) ----
    await p.eval('hall()'); await p.frames(4);
    const leak = await J(`const P = G.player, GM = G.game, o = {};
      // set by hand in the hall: things the hall's screens or keys can reach, and some no screen reaches, to see which survive a departure
      P.perks = ['x_test']; P.permMaxHp = 25; P.os = 30; P.pileCd = 7; P.grappleCd = 6; P.miserArea = 3; P.meleeMode = false; P.st = { burn: 2 };
      P.revives = 1; P.pileTome = 2; P._cs = { test: 1 }; P.kitAtts = ['att_test']; P.phoenixUsed = true; P.tShields = [{ left: 5, t: 3 }];
      o.set = ['perks', 'permMaxHp', 'os', 'pileCd', 'grappleCd', 'miserArea', 'st', 'revives', 'pileTome', '_cs', 'kitAtts', 'phoenixUsed', 'tShields']; return o;`);
    await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); G.Lobby.descend(); 1');
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
    const lk = await J(`const P = G.player; return { perks: P.perks, permMaxHp: P.permMaxHp, os: P.os, pileCd: P.pileCd, grappleCd: P.grappleCd, miserArea: P.miserArea, st: P.st, revives: P.revives, pileTome: P.pileTome, _cs: P._cs, kitAtts: P.kitAtts, phoenixUsed: P.phoenixUsed, tShields: P.tShields };`);
    await p.running(null, 90000); await p.eval('play()');
    const kept = Object.keys(lk).filter((k) => JSON.stringify(lk[k]) !== JSON.stringify({ perks: [], permMaxHp: 0, os: 0, pileCd: 0, grappleCd: 0, miserArea: undefined, st: {}, revives: lk.revives, pileTome: 0, _cs: null, kitAtts: lk.kitAtts, phoenixUsed: false, tShields: [] }[k]));
    info('5.1', 'set by hand in the hall, read right after the run began (before its first frames): what P.resetRun did not make again', { kept, values: lk });
    // (after the first frames of the run: what is still as set)
    const lk2 = await J(`const P = G.player; return { grappleCd: P.grappleCd, pileCd: P.pileCd, miserArea: P.miserArea, st: P.st };`);
    info('5.2', 'the same, after the run\'s first frames', lk2);

    const errs = p.errs.filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs.length, '9.9', 'no errors on the page', errs.slice(0, 4).join(' | ').slice(0, 800));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY INV AUDIT: ${fails.length} FAIL\n - ${fails.join('\n - ')}` : '\nLOBBY INV AUDIT: no FAIL');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
