'use strict';
// A guest's line cut at the worst moment, three in the run (a host, two guests): nothing paid for is lost, nothing is had twice.
// Paid and not chosen yet (a box's skill with every slot full, a re-roll's three candidates): the host keeps it so, and one back is asked
// again - the box handed back then is the same box when bought again. A thing dropped, taken up or got out of a chest is in the host's copy with the word of it, not a quarter second later. Down, what
// still comes is kept. An item in use is not used up by a fall, nor lost with the line. A lantern burned and the getting up go together.
// And Esc on the friends' screens and a team-mate's gear leaves no pause menu behind (js/coop/friends.js, inspect.js).
// Sound off, nothing drawn.   COOP_PORT=n node tests/coop/coopread2_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9957;
const MUTE = "try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {} 1";
const OFF = 'G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1';
// a page kept in play (a choice of boons answered; a talk, a shop and a swap left alone), nothing about it hurt but by the test
const KEEP = "clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'buff') { const c = document.querySelector('#screens :is(.card, .nu-card)'); if (c) { c.click(); c.click(); }; } else if (GM.state === 'paused' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!window.__hurt) G.player.invulnT = 1; }, 150);"
  // the line cut from here on, whatever the page still says (the goodbye of a closing page too), once the turn now under way is over
  + " window.__cut = async () => { for (let i = 0; i < 12; i++) await null; const n = G.Coop.net; if (!n.__s) n.__s = n.send; n.send = () => {}; }; window.__uncut = () => { const n = G.Coop.net; if (n.__s) { n.send = n.__s; n.__s = null; } }; 1";
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=30&jit=10';
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000);
    await h.booted(); await h.eval(MUTE); await sleep(300);
    let a = await ch.page(url('GuestA'));
    await a.booted(); await a.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    const b = await ch.page(url('GuestB'));
    await b.booted(); await b.until('window.G && G.Coop && G.Coop.id === 2', 120000);
    for (const pg of [h, a, b]) { await pg.eval(MUTE); await pg.eval(OFF); }
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    for (const pg of [a, b]) await pg.until('G.game.run && G.world && G.Coop.fpOk !== undefined', 90000);
    for (const pg of [h, a, b]) { await pg.running(); await pg.eval(KEEP); }
    const all = () => [h, a, b];
    const into = async (n, kind) => {
      for (const pg of all()) await pg.eval('clearInterval(window.__pin); G.game.rewardPending = null; 1');
      await h.eval(`G.game.area = ${n - 1}; G.game.transitioning = false; G.Coop.go(${n}, '${kind}'); 1`); // (go: to the next area only)
      try { for (const pg of [a, b]) await pg.until(`G.game.area === ${n} && G.game.stage === "${kind}" && G.Coop.fpOk !== undefined`, 90000); }
      catch (e) {
        for (const pg of all()) console.log('      stuck: ' + await pg.eval("(() => { const GM = G.game, K = G.Coop; return JSON.stringify({ me: K.id, area: GM.area, stage: GM.stage, state: GM.state, tr: !!GM.transitioning, warm: !!GM._warming, fp: K.fpOk === undefined ? null : K.fpOk, dead: !!G.player.dead, live: !!K.live, run: !!GM.run, ids: [...K.players.keys()], pend: [...(K.pend || new Map()).keys()], rew: !!GM.rewardPending, scr: (document.querySelector('#screens') || {}).className + ' ' + ((document.querySelector('#screens') || {}).textContent || '').slice(0, 160) }); })()").catch((x) => 'no answer ' + String(x).slice(0, 80)));
        throw e;
      }
      for (const pg of all()) await pg.running();
      await sleep(1200);
    };
    // what the host would hand back to GuestA now
    const kept = async () => JSON.parse(await h.eval(`JSON.stringify((() => { const s = Object.values(G.Coop.saved).find((x) => x.name === 'GuestA'); if (!s) return {}; const d = s.d, n = (id) => { let k = 0; JSON.stringify(d.invGrid, (_, v) => { if (v && v.t === 'item' && v.id === id) k += v.n || 1; return v; }); return k; }; return { coins: d.coins, skills: d.skills, plates: n('u_plate'), hand: d.hand || '', down: d.down | 0, hp: d.hp, revives: d.revives, haul: (d.haul || []).length, rr: d.run && d.run.rrl ? d.run.rrl.c.length : 0 }; })())`));
    const errsA = [];
    // GuestA's page gone with its line, then opened again
    const back = async (before) => {
      await a.eval('window.__cut(); 1'); await sleep(200); errsA.push(...a.errs); await a.close();
      await h.until('G.Coop.players.size === 2', 40000); if (before) await before();
      a = await ch.page(url('GuestA'));
      await a.until('window.G && G.Coop && G.Coop.id >= 3 && G.game.run && G.Coop.fpOk !== undefined && !G.game._warming && !G.game.transitioning', 120000);
      await a.eval(MUTE); await a.eval(OFF); await a.eval(KEEP); await a.running(); await sleep(900);
    };
    const coins = (pg) => pg.eval('G.game.run.coins');
    const plates = (pg) => pg.eval("G.player.itemCount('u_plate')");

    // ---------------- a box's skill, every slot full ----------------
    await into(2, 'event');
    const peddler = async () => { for (const pg of all()) await pg.eval("G.world.folk[0].ev = G.Areas.EVENTS.find((e) => e.id === 'peddler'); 1"); };
    const stand = (pg) => pg.eval("(() => { const P = G.player, q = G.world.folk[0].pos, y = P.pos.y; clearInterval(window.__pin); window.__pin = setInterval(() => { P.pos.x = q.x; P.pos.z = q.z + 1.3; P.vel.set(0, 0, 0); }, 50); P.pos.set(q.x, y, q.z + 1.3); })(); 1");
    const talk = async (pg) => { await stand(pg); await sleep(400); for (let k = 0; k < 6; k++) { if (await pg.eval("G.game.state === 'playing'")) await pg.eval('G.Areas.runEvent(G.world.folk[0]); 1'); if (await pg.until("G.game.state === 'modal'", 1500).catch(() => 0)) return true; } return false; };
    // (the draw of the box held to a skill: 0.3)
    const box = (pg) => pg.eval("(() => { const c = [...document.querySelectorAll('#screens .choice')].find((x) => x.textContent.includes('謎の箱')); if (!c) return false; const r = G.Areas.boxRnd; G.Areas.boxRnd = () => () => 0.3; try { c.click(); if (c.classList.contains('on')) c.click(); } finally { G.Areas.boxRnd = r; } return true; })()");
    await peddler();
    await a.eval("(() => { const P = G.player; for (const s of G.SKILLS) { const i = P.freeSkill(); if (!i) break; if (!s.ult && !P.skills.some((x) => x && x.id === s.id)) P.skills[i] = G.abilities.makeSlot(s.id); } G.game.run.coins = 5000; })(); 1");
    await sleep(900);
    const sk0 = await a.eval('JSON.stringify(G.player.skills.map((s) => s && s.id))');
    check((await kept()).coins === 5000, 'before the box the host has the 5000 coins');
    check(await talk(a) && await box(a), 'the box is bought');
    check(!!(await a.until("document.querySelector('#screens :is(.skp, [data-sig=pick-swap])')", 4000).catch(() => 0)), 'every slot full: which skill to give up is asked');
    await sleep(1500);
    const NM = "(document.querySelector('#screens :is(.skp-new .nm, [data-sig=pick-swap] .np-new .nu-name)') || {}).textContent || ''", nm1 = await a.eval(NM);
    const k1 = await kept(), c1 = await coins(a);
    check(c1 < 5000 && k1.coins === c1, `paid and not chosen: ${c1} carried, the host keeps ${k1.coins}`);
    await back(); await peddler();
    const up = !!(await a.until("document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')", 15000).catch(() => 0));
    check(up && nm1 && await a.eval(NM) === nm1 && await coins(a) === c1 && await a.eval('JSON.stringify(G.player.skills.map((s) => s && s.id))') === sk0, `cut on that screen and back: asked again for the same (${nm1} / ${await a.eval(NM)}), ${await coins(a)} coins, the same skills`);
    await a.eval("document.querySelector('#screens #c-cancel').click(); 1"); await sleep(900);
    check(await coins(a) === 5000 && (await kept()).coins === 5000 && !(await a.eval('!!G.game.run.bx')) && !(await h.eval('!!G.world.folk[0].used')), `handed back: ${await coins(a)} coins, its seller there still`);
    // (what is asked is gone from the screen with the talk - down, the others gone on -, and comes up again by itself)
    check(await talk(a) && await box(a) && !!(await a.until("document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')", 4000).catch(() => 0)) && await a.eval(NM) === nm1, 'the box again: the same skill');
    await a.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    check(!!(await a.until("document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')", 6000).catch(() => 0)) && await a.eval(NM) === nm1 && await coins(a) === c1, 'its screen taken away unanswered: up again, the price paid once');
    await sleep(700);
    await a.eval("(() => { const c = document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))'); if (!c) return; c.click(); if (c.classList.contains('nu-card')) c.click(); })(); 1"); await sleep(1000);
    const k2 = await kept(), s2 = await a.eval('JSON.stringify(G.player.skills.map((s) => s && s.id))');
    check(s2 !== sk0 && JSON.stringify(k2.skills) === s2 && k2.coins === await coins(a), `chosen: the price and the skill are kept together (${k2.coins})`);
    check(await h.eval('!!G.world.folk[0].used') && await b.eval('!!G.world.folk[0].used'), 'and its seller goes from the other two screens');

    // ---------------- a re-roll's candidates ----------------
    await a.eval("clearInterval(window.__pin); G.game.run.coins = 9000; const d = G.ARMOR.find((x) => x.rarity === 'epic' || x.rarity === 'legendary'); G.Inv.give(G.player, 'armor', d.id); 1"); await sleep(700);
    await a.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Forge.open('ench'); 1");
    await a.eval("(() => { const l = [...document.querySelectorAll('#screens .ns-tile')]; for (const x of l) { if (x.querySelector('.ns-dots u')) { if (!x.classList.contains('on')) x.click(); break; } } document.querySelector('#screens [data-slot=\"0\"]').click(); document.querySelector('#fg-roll').click(); })(); 1");
    check(await a.eval("document.querySelectorAll('#screens .ns-cand').length") === 4, 'a re-roll paid, its candidates up');
    await sleep(900);
    const k3 = await kept(), c3 = await coins(a);
    check(c3 < 9000 && k3.coins === c3 && k3.rr === 3, `not chosen from yet: ${c3} carried, the host keeps ${k3.coins} and the ${k3.rr} candidates`);
    await a.eval("{ const k = document.querySelector('#screens [data-cand=\"0\"]'); k.click(); k.click(); } 1"); await sleep(900);
    { const k4 = await kept(); check(k4.coins === c3 && !k4.rr, `chosen: the price is kept, the candidates are not (${k4.coins}, ${k4.rr})`); }
    await a.eval("document.querySelector('#screens #c-cancel').click(); 1");

    // ---------------- dropped, taken up: the line cut at the end of that very moment ----------------
    await a.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Inv.give(G.player, 'item', 'u_plate', 2); 1"); await sleep(800);
    const n0 = await plates(a);
    check(n0 >= 2 && (await kept()).plates === n0, `${n0} plates in the bag, and in the host's copy`);
    const ground = async () => [await h.eval("G.Inv.ground.filter((g) => g.it.id === 'u_plate').length"), await b.eval("G.Inv.ground.filter((g) => g.it.id === 'u_plate').length")].join();
    await a.eval("(async () => { const P = G.player; P.takeItem('u_plate'); G.Inv.dropToGround(G.Inv.make('item', 'u_plate', 1), P.pos.clone()); await window.__cut(); })()");
    await sleep(500);
    check((await kept()).plates === n0 - 1 && await ground() === '1,1', `one set down and the line cut: ${(await kept()).plates} kept, on the ground ${await ground()}`);
    await a.eval("window.__uncut(); 1"); await sleep(500);
    await a.eval("(() => { const K = G.Coop, s = K.send; K.send = function (m) { const r = s.apply(this, arguments); if (m.t === 'gp') { K.send = s; window.__cut(); } return r; }; G.Inv.pickUp(G.Inv.ground.find((g) => g.it.id === 'u_plate')); })(); 1");
    await sleep(900);
    check((await kept()).plates === n0 && await ground() === '0,0', `taken up and the line cut: ${(await kept()).plates} kept, on the ground ${await ground()}`);
    await a.eval('window.__uncut(); 1');

    // ---------------- a chest ----------------
    await into(3, 'combat');
    const clear = "for (const e of G.enemies.list) if (e.alive && !e.custom) { e.alive = false; e.remove && e.remove(); e.removed = true; } 1";
    await h.eval(clear);
    const ci = await a.eval("G.world.interactables.findIndex((x) => x.type === 'chest' && !x.opened)");
    if (ci >= 0) {
      check(await a.standAt(ci), 'it stands before a chest');
      await a.eval(`(() => { const K = G.Coop, f = K.handlers.cgive; K.handlers.cgive = function () { G.ui.clearScreen(); G.game.state = 'playing'; const r = f.apply(this, arguments); K.handlers.cgive = f; window.__in = G.Chest.open() ? G.Inv.openCont.items.length : -1; window.__cut(); return r; }; const it = G.world.interactables[${ci}]; it.opened = true; it.openAnim = 0; G.game.spillChest(it); })(); 1`);
      await sleep(900);
      const inn = await a.eval('window.__in'), left = () => h.eval(`G.world.interactables[${ci}].cont ? G.world.interactables[${ci}].cont.items.length : -1`), n4 = await left();
      check(inn > 0 && n4 === inn, `a chest opened, its screen up and the line cut: the host still has all of it in the chest (${n4} of ${inn})`);
      const up1 = await a.eval('!!G.Chest.open()');
      await a.eval("(() => { const K = G.Coop, f = K.handlers.cdata, t = G.ui.toast, u = G.ui.toastSmall; window.__said = []; K.handlers.cdata = function (m) { __said.push('cdata ok ' + m.ok); return f.apply(this, arguments); }; G.ui.toast = function (x) { __said.push(x); return t.apply(this, arguments); }; G.ui.toastSmall = function (x) { __said.push(x); return u.apply(this, arguments); }; })(); window.__uncut(); 1"); await sleep(2500);
      const up2 = await a.eval('!!G.Chest.open()');
      // (pressed until it is up: the area's boon comes up about now, and a chest does not open under it)
      for (let i = 0; i < 6; i++) {
        await a.eval(`(() => { if (G.Chest.open()) G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; G.game.spillChest(G.world.interactables[${ci}]); })(); 1`);
        if (await a.until('!!G.Chest.open()', 1500).catch(() => 0)) break;
      }
      await a.eval('window.__up = !!G.Chest.open(); G.Chest.takeAll(); 1'); await sleep(900);
      const n5 = await left();
      check(n5 < inn, `back: it opens it again and takes it (${n5} left)` + (n5 < inn ? '' : ' ' + await a.eval(`(() => { const q = G.world.interactables[${ci}].pos, P = G.player; return JSON.stringify({ up: G.InvUI.isOpen(), was: __up, cut: ${up1}, after: ${up2}, state: G.game.state, off: +Math.hypot(P.pos.x - q.x, P.pos.z - q.z).toFixed(1), dy: +(P.pos.y - q.y).toFixed(1), bag: P.bag.items.length, said: __said.join(' | ').slice(-240) }); })()`)));
    } else check(false, 'a chest to open in the area');

    // ---------------- an item in use: a fall, a cut ----------------
    await h.eval(clear);
    await a.eval("G.game.dev = null; window.__hurt = true; G.player.invulnT = 0; G.player.os = 0; G.player.revives = 0; 1"); await sleep(600);
    const HIT = "G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1";
    const n1 = await plates(a);
    await a.eval("G.abilities.useItemId('u_plate'); 1");
    check(await plates(a) === n1 - 1 && await a.eval('G.ItemAnim.busy()'), 'a plate being put on: out of the bag');
    await a.eval("G.player.leap = { t: 0, r: 3, dmg: 1, sk: 'flight', maxT: 4 }; G.player.glideT = 2; " + HIT);
    check(await a.eval('G.player.dead') === true, 'and down');
    check(await plates(a) === n1 && !(await a.eval('G.ItemAnim.busy()')) && !(await a.eval('G.abilities.usingId')), `it is back in the bag, nothing in the hands (${await plates(a)} of ${n1})`);
    check(await a.eval('!G.player.leap && !G.player.lunge && !(G.player.glideT > 0)'), 'and no leap goes on without its body');
    // what comes to one who is down
    const cb = (await kept()).coins; await a.eval('G.game.run.coins += 321; 1'); await sleep(900);
    const k5 = await kept(), cd = await coins(a);
    check(k5.coins === cd && cd >= cb + 321 && k5.down === 1 && k5.hp === 0, `coins that come to one lying there are kept, down as it is (${JSON.stringify(k5)})`);
    const idA = await a.eval('G.Coop.id');
    check(await b.eval(`G.Coop.players.get(${idA}).dead`) === true, 'the other guest sees it down');
    await back();
    check(await a.eval('G.player.dead') === true && await coins(a) >= cd, `back: down still, with them (${await coins(a)})`);
    // the lantern, and the line cut as it burns
    await a.eval('window.__hurt = true; G.player.revives = 1; 1'); await sleep(1600);
    check((await kept()).revives === 1, 'one lantern left');
    const lit = await a.eval("(async () => { const r = G.Coop.lantern(); await window.__cut(); return r; })()"); await sleep(500);
    const k6 = await kept(), idA2 = await a.eval('G.Coop.id');
    check(lit === true && k6.revives === 0 && k6.down === 0 && k6.hp > 0, `burned and the line cut: up by it in the host's copy (${JSON.stringify(k6)})`);
    check(await b.eval(`G.Coop.players.get(${idA2}).dead`) === false, 'the other guest sees it up');
    await a.eval('window.__uncut(); window.__hurt = false; 1'); await sleep(600);
    const n2 = await plates(a);
    // (the line cut as the copy with it in the hands has gone: a moment later it could be on already)
    await h.eval(clear); await a.eval("(() => { const K = G.Coop, s = K.send; K.send = function (m) { const r = s.apply(this, arguments); if (m.t === 'sv' && m.d && m.d.hand) { K.send = s; window.__cut(); } return r; }; })(); 1");
    for (let i = 0; i < 3 && !(await a.eval('G.ItemAnim.busy()')); i++) { await a.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.abilities.useItemId('u_plate'); 1"); await sleep(120); }
    let hand = ''; for (let i = 0; i < 12 && !hand; i++) { hand = (await kept()).hand; if (!hand) await sleep(150); }
    check(hand === 'u_plate', `a plate in use is told to the host (${hand})`);
    check((await kept()).plates === n2 - 1, 'and out of the bag it keeps');
    await back();
    check(await plates(a) === n2, `cut with it in the hands, and back: it is in the bag (${await plates(a)} of ${n2})`);

    // ---------------- down with the box's choice up, the others gone on ----------------
    // (as the talk ends by itself with a fall, and with the screen gone before anything could answer it: never the price and nothing for it)
    for (const [n, how] of [[4, 'the fall'], [5, 'the screen gone first']]) {
      await into(n, 'event'); await peddler();
      await a.eval("G.game.run.coins = 5000; G.game.dev = null; 1");
      check(await talk(a) && await box(a) && !!(await a.until("document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')", 4000).catch(() => 0)), `area ${n}: a box, its choice up`);
      const nm = await a.eval(NM), paid = await coins(a), sk = await a.eval('JSON.stringify(G.player.skills.map((s) => s && s.id))');
      await a.eval(`window.__hurt = true; G.player.revives = 0; ${n === 5 ? "G.ui.clearScreen(); G.game.state = 'playing';" : ''} G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1`);
      await sleep(900);
      const f = JSON.parse(await a.eval('JSON.stringify({ dead: G.player.dead, coins: G.game.run.coins, bx: !!G.game.run.bx })'));
      check(f.dead && paid < 5000 && (f.bx ? f.coins === paid : f.coins === 5000), `down by ${how}: ${f.bx ? 'owed still' : 'the price back'} ${JSON.stringify(f)}`);
      await a.eval('window.__hurt = false; 1');
      await into(n + 10, 'event');
      const again = !!(await a.until("document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))')", f.bx ? 8000 : 2500).catch(() => 0));
      check(again === f.bx && (!again || await a.eval(NM) === nm) && !(await a.eval('G.player.dead')), `the others gone on: ${again ? 'asked for the same' : 'nothing asked'}`);
      if (again) { await a.eval("document.querySelector('#screens #c-cancel').click(); 1"); await sleep(600); }
      check(await coins(a) === 5000 && await a.eval('JSON.stringify(G.player.skills.map((s) => s && s.id))') === sk && !(await a.eval('!!G.game.run.bx')), `handed back: ${await coins(a)} coins, the same skills`);
    }

    // ---------------- Esc on the friends' screens: no pause menu ----------------
    // (the pointer let go by the browser at that same Esc, a moment after: G 'lockchange')
    const esc = (open) => b.eval(`(() => { const GM = G.game; clearInterval(window.__keep); G.ui.clearScreen(); GM.state = 'playing'; GM.escCloseT = 0; try { const F = G.Coop.Friends, R = G.Coop.FriendRec, has = R.has; let up = false; try { R.has = () => true; ${open}; up = GM.state === 'modal'; document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); } finally { R.has = has; } const shut = GM.state !== 'modal', list = !!document.querySelector('#screens [data-sig="fr"]'); GM.state = 'playing'; G.emit('lockchange', false); const st = GM.state; GM.escCloseT = 0; GM.state = 'playing'; G.emit('lockchange', false); const bare = GM.state; G.ui.clearScreen(); GM.state = 'playing'; return JSON.stringify({ up, shut, list, st, bare }); } catch (e) { G.ui.clearScreen(); GM.state = 'playing'; return JSON.stringify({ err: String(e && e.stack || e).slice(0, 300) }); } })()`);
    const e1 = JSON.parse(await esc('F.open()')), e2 = JSON.parse(await esc("F.plate('TESTCODE')")), e3 = JSON.parse(await esc('G.Coop.Inspect.open(0)'));
    check(e1.up && e1.shut && e1.st === 'playing' && e1.bare === 'paused', 'Esc on the friends\' list: closed, no pause ' + JSON.stringify(e1));
    check(e2.up && (e2.list || e2.shut) && e2.st === 'playing', 'Esc on a friend\'s record: closed with the list it stands beside, no pause ' + JSON.stringify(e2));
    check(e3.up && e3.shut && e3.st === 'playing', 'Esc on a team-mate\'s gear: closed, no pause ' + JSON.stringify(e3));
    await b.eval(KEEP);

    check(await h.eval('G.Coop.players.size') === 3 && await b.eval('G.Coop.players.size') === 3, 'all three are in');
    const er = h.errs.concat(b.errs, errsA, a.errs);
    check(!er.length, 'no errors ' + er.slice(0, 4).join(' | ').slice(0, 700));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOOPREAD2 TEST FAILED (${fails.length})` : '\nCOOPREAD2 TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
