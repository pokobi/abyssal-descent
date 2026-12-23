'use strict';
// Events chosen by the guest (areas.js AR.EVENTS, client.js eventRun / host.js evw, chq, chn): two players on one machine (local channel,
// a little delay). The guest springs the old beggar's ambush: the foes come round the guest and are seen on both sides, and once they are
// down the chest they leave is on both sides, at the same place in the world's list, and the guest can search it and finds things in it.
// The guest buys the cartographer's map: the chest is on both sides and has things in it. The host buys one: the guest sees it too. A chest
// a deal brought is its maker's: the other one cannot open it. (Who talks with whom, and all else of an encounter shared out: event_share_test.js.)
// Sound off.
//   COOP_PORT=n node tests/coop/event_test.js [--lat=60] [--jit=30]
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const lat = +arg('lat', 60), jit = +arg('jit', 30);
const PORT = +process.env.COOP_PORT || 8796;
const MUTE = "try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {} 1";
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const room = 'E' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const q = `&local=1&lat=${lat}&jit=${jit}`;
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await h.eval(MUTE);
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.eval(MUTE);
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1';
    if (!process.argv.some((x) => x.startsWith('--shots='))) { await h.eval(off); await g.eval(off); } // (drawn only when pictures are wanted)
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.world && G.game.area >= 1 && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    check(await g.eval('G.Coop.fpOk === true'), 'both sides built the same world');
    // keep both pages playing and well; a card screen is answered with its first card
    const KEEP = "window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'buff') { const c = document.querySelector('#screens .card'); if (c) c.click(); } else if (GM.state === 'paused' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } G.player.hp = G.player.stats.maxHp; }, 150); 1";
    await h.eval(KEEP); await g.eval(KEEP);
    // into an event area (game.js enterArea, kind 'event'): no fight of its own
    await h.eval("G.game.transitioning = false; G.Coop.go(2, 'event'); 1");
    await g.until('G.game.area === 2 && G.game.stage === "event" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(1500);
    check(await g.eval('G.Coop.fpOk === true'), 'both sides built the event area alike');
    const alive = (pg) => pg.eval('G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally).length');
    const chests = (pg) => pg.eval('JSON.stringify(G.world.interactables.map((x, i) => [x, i]).filter(([x]) => x.type === "chest").map(([x, i]) => [i, Math.round(x.pos.x * 10) / 10, Math.round(x.pos.z * 10) / 10]))');
    // the people of the area: one of them made the one the test wants, on both pages, and a page's player stood before them
    const swap = async (i, id) => { for (const pg of [h, g]) await pg.eval(`G.world.folk[${i}].ev = G.Areas.EVENTS.find((e) => e.id === '${id}'); 1`); };
    const talk = async (pg, i) => {
      await pg.eval(`(() => { const P = G.player, q = G.world.folk[${i}].pos, y = P.pos.y; clearInterval(window.__pin); window.__pin = setInterval(() => { P.pos.x = q.x; P.pos.z = q.z + 1.3; P.vel.set(0, 0, 0); }, 50); P.pos.set(q.x, y, q.z + 1.3); P.yaw = 0; P.pitch = 0; })(); 1`);
      await sleep(500);
      // (a page with no hold of the pointer stands paused for a moment now and then: asked again)
      for (let k = 0; k < 5; k++) { await pg.eval(`G.game.state === 'playing' && G.Areas.runEvent(G.world.folk[${i}]); 1`); if (await pg.until("G.game.state === 'modal'", 1200).catch(() => 0)) return true; }
      return false;
    };
    check(await h.eval('G.world.folk.length') === 4 && await g.eval('G.world.folk.length') === 4, 'four people for two players, on both sides');
    await swap(0, 'ambush'); await swap(1, 'cartographer'); await swap(2, 'cartographer');
    // the guest stands by the old beggar, the host where it came in
    const gPos = await g.eval("(() => { const q = G.world.folk[0].pos; return [q.x, q.z + 1.3]; })()");
    // ---- the guest springs the ambush ----
    const pick = (label) => `(() => { const c = [...document.querySelectorAll('#screens .choice')].find((x) => x.textContent.includes('${label}')); if (!c) return false; c.click(); return true; })()`;
    const c0h = JSON.parse(await chests(h)), c0g = JSON.parse(await chests(g));
    check(await talk(g, 0), 'the guest speaks to the old beggar');
    await h.eval("window.__evw = []; const hw = G.Coop.handlers.evw; G.Coop.handlers.evw = function (m, f) { window.__evw.push(JSON.stringify(m)); return hw.apply(this, arguments); }; 1");
    // (every foe that comes up on the host from here, and what called it up: an ambush that brings more than it should is told apart)
    await h.eval("window.__born = []; const sp = G.enemies.spawn; G.enemies.spawn = function (def) { const e = sp.apply(this, arguments); window.__born.push([def && def.id, Math.round(G.game.time * 10) / 10, (new Error().stack.split('\\n').slice(2, 5).map((s) => s.trim().replace(/^at /, '').replace(/\\(?https?:\\/\\/[^/]+\\//, '').replace(/\\)$/, '')).join(' < '))]); return e; }; 1");
    check(await g.eval(pick('近づく')), 'the guest is offered the ambush and picks 近づく');
    await h.until('G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally).length >= 2', 15000).catch(() => {});
    await sleep(1500);
    console.log('the host was asked:', await h.eval('JSON.stringify(window.__evw)'), 'foes up before:', await h.eval("JSON.stringify(G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally).map((e) => [e._nid, e.def.id, !!e.elite]))"));
    const want = await h.eval('2 + Math.floor(G.game.area / G.Run.CYCLE)'); // (areas.js ambush: as many as the area it is sprung in calls for)
    const ah = await alive(h), ag = await alive(g);
    const near = await g.eval(`(() => { const P = G.player; return G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally).map((e) => Math.round(Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z))); })()`);
    console.log('foes born on the host since:', await h.eval('JSON.stringify(window.__born)'), 'now:', await h.eval("JSON.stringify(G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally).map((e) => [e._nid, e.def.id, !!e.elite, !!e.graveSpawn, !!e.raisedBy, !!e.stalker]))"));
    console.log('after the ambush: foes host', ah, 'guest', ag, 'their distance from the guest', JSON.stringify(near), 'chests host', JSON.stringify(JSON.parse(await chests(h)).length), 'guest', JSON.parse(await chests(g)).length);
    check(ah >= want && ah <= want * 2 && ag === ah, `the ambush's foes are up on both sides (${ah} / ${ag}, ${want} wanted, one that comes in a pack may bring another)`);
    check(near.length && near.every((d) => d < 25), 'they came round the guest');
    check(JSON.parse(await chests(g)).length === c0g.length, 'no chest before the foes are down');
    // the host brings them down
    await h.eval("for (const e of G.enemies.list) if (e.alive && !e.custom && !e.ally) G.combat.damageEnemy(e, 1e7, { src: 'bullet', pos: e.centerPos() }); 1");
    await sleep(3000);
    const c1h = JSON.parse(await chests(h)), c1g = JSON.parse(await chests(g));
    console.log('chests before', JSON.stringify(c0h.length), JSON.stringify(c0g.length), 'after: host', JSON.stringify(c1h.slice(-2)), 'guest', JSON.stringify(c1g.slice(-2)));
    check(c1h.length === c0h.length + 1 && c1g.length === c0g.length + 1, 'once the foes are down the chest is on both sides (one)');
    const nh = c1h[c1h.length - 1], ng = c1g[c1g.length - 1];
    check(nh && ng && nh[0] === ng[0] && Math.abs(nh[1] - ng[1]) < 0.2 && Math.abs(nh[2] - ng[2]) < 0.2, 'the same chest, at the same place in the list and in the world');
    check(nh && Math.hypot(nh[1] - gPos[0], nh[2] - gPos[1]) < 8, 'it was set down before the guest');
    check(await h.eval(`G.game.chestOf(G.world.interactables[${nh[0]}])`) === 'Guest' && await g.eval(`G.game.chestOf(G.world.interactables[${ng[0]}])`) === '', 'the chest is the guest\'s, who sprang the ambush');
    // the guest opens it: no screen; the host hands the guest all of it (game.js GM.spillChest, sync.js ctake / cgive)
    const open = (pg, i) => pg.eval(`(() => { const it = G.world.interactables[${i}]; it.opened = true; it.openAnim = 0; if (G.Coop.role === 'host') it.cont = G.Inv.chestLoot(it.tier); G.game.spillChest(it); })(); 1`);
    const items = (pg, i) => pg.eval(`(() => { const it = G.world.interactables[${i}]; return it.cont ? it.cont.items.length : -1; })()`);
    // opens chest i on page pg and counts what flies out of it to that player (to the bag or, if it is full, to the box: haul.js H.beads)
    const spilled = async (pg, i) => {
      const got = "(G.Haul.beads.me + G.Haul.beads.box)", m0 = +(await pg.eval(got));
      await open(pg, i);
      await pg.until(`${got} > ${m0}`, 5000).catch(() => {});
      return +(await pg.eval(got)) - m0;
    };
    if (ng) {
      const m0 = +(await g.eval('G.Haul.beads.me'));
      await open(g, ng[0]);
      await g.until(`G.Haul.beads.me > ${m0}`, 5000).catch(() => {});
      const n = +(await g.eval('G.Haul.beads.me')) - m0;
      check(!(await g.eval('G.InvUI.isOpen()')) && n > 0, `the guest opens the chest: no screen, its things fly to the guest (${n})`);
      await sleep(600);
      check(await items(h, ng[0]) === 0 && await h.eval(`!!G.world.interactables[${ng[0]}].opened`), 'the host has it open and empty');
    }
    // ---- the cartographer's map, bought by the guest, then by the host ----
    for (const [pg, who, at] of [[g, 'guest', 1], [h, 'host', 2]]) {
      const a0 = JSON.parse(await chests(h)).length, b0 = JSON.parse(await chests(g)).length;
      await pg.eval('G.game.run.coins += 5000; 1');
      check(await talk(pg, at), `the ${who} speaks to a cartographer`);
      await sleep(300);
      check(await pg.eval(pick('地図を買う')), `the ${who} buys the map`);
      await sleep(1500);
      const ch1 = JSON.parse(await chests(h)), cg1 = JSON.parse(await chests(g));
      check(ch1.length === a0 + 1 && cg1.length === b0 + 1 && ch1[ch1.length - 1][0] === cg1[cg1.length - 1][0], `the map bought by the ${who}: the chest is on both sides, at the same place in the list`);
      const i = cg1[cg1.length - 1] && cg1[cg1.length - 1][0];
      const other = pg === g ? h : g, own = pg === g ? 'Guest' : 'Host';
      check(await other.eval(`G.game.chestOf(G.world.interactables[${i}])`) === own && !(await other.eval(`G.game.mayOpen(G.world.interactables[${i}])`)), `the ${who}'s chest is not the other's to open`);
      // (opened the new way, as above: no screen, what is in it flies to the one who opened it - counted by the beads that fly, haul.js)
      const n = await spilled(pg, i);
      check(n > 0 && !(await pg.eval('G.InvUI.isOpen()')), `the ${who} opens it: no screen, its things fly to them (${n})`);
      await sleep(500);
    }
    // ---- the casino's chest lottery (rooms2.js), drawn by the guest: a chest, then a mimic ----
    for (const pg of [h, g]) await pg.eval('clearInterval(window.__pin); 1');
    await h.eval("G.game.transitioning = false; G.Coop.go(3, 'casino'); 1");
    await g.until('G.game.area === 3 && G.game.stage === "casino" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(1500);
    check(await g.eval('G.Coop.fpOk === true'), 'both sides built the casino alike');
    check(await g.eval('!!(G.world.casino && G.world.casino.reels && G.world.casino.list.length === 19)'), 'the guest finds the machines');
    // the draw is fixed for the test: the wheel turned as far as r of its rim (casino.js CZ.use) - 0.05 a plain chest, 0.98 the mimic
    const draw = (r) => g.eval(`(() => { G.game.run.coins += 20000; const m = G.world.casino.list.find((x) => x.kind === 'lot'); return G.Casino.use(m, ${r}); })()`);
    const turns = (pg) => pg.eval("!!G.world.casino.list.find((x) => x.kind === 'lot').play");
    {
      const a0 = JSON.parse(await chests(h)).length, b0 = JSON.parse(await chests(g)).length;
      check(await draw(0.05), 'the guest turns the chest wheel');
      await h.until("!!G.world.casino.list.find((x) => x.kind === 'lot').play", 3000).catch(() => {}); check(await turns(h), 'the host sees it turn');
      await g.until(`G.world.interactables.filter((x) => x.type === 'chest').length > ${b0}`, 15000).catch(() => {});
      await sleep(500);
      const ch1 = JSON.parse(await chests(h)), cg1 = JSON.parse(await chests(g));
      check(ch1.length === a0 + 1 && cg1.length === b0 + 1 && ch1[ch1.length - 1][0] === cg1[cg1.length - 1][0], 'the lottery\'s chest is on both sides, at the same place in the list');
      const i = cg1[cg1.length - 1] && cg1[cg1.length - 1][0];
      const n = await spilled(g, i);
      check(n > 0 && !(await g.eval('G.InvUI.isOpen()')), `the guest opens it: no screen, its things fly to the guest (${n})`);
      await sleep(500);
    }
    {
      const f0 = await alive(h);
      await h.eval('window.__born = []; 1');
      await g.until("!G.world.casino.list.find((x) => x.kind === 'lot').play", 9000).catch(() => {});
      check(await draw(0.98), 'the guest turns it again: the mimic');
      await h.until(`G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally).length >= ${f0 + 2}`, 8000).catch(() => {}); await sleep(1200); // (they come once the draw has been shown)
      const fh = await alive(h), fg = await alive(g);
      console.log('foes born on the host since the draw:', await h.eval('JSON.stringify(window.__born)'), 'now:', await h.eval("JSON.stringify(G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally).map((e) => [e._nid, e.def.id, !!e.elite, !!e.graveSpawn, !!e.raisedBy, !!e.stalker, Math.round(e.pos.x), Math.round(e.pos.z)]))"));
      console.log('after the mimic: foes host', fh, 'guest', fg, 'before', f0);
      check(fh >= f0 + 2 && fh <= f0 + 4 && fg === fh, `the mimic's foes are up on both sides (${fh} / ${fg})`);
    }
    // ---- a mercenary hired by the guest (rooms2.js setup_merc): seen on the host's screen where it is, and with the guest into the next area ----
    await h.eval("G.game.transitioning = false; G.Coop.go(4, 'merc'); 1");
    await g.until('G.game.area === 4 && G.game.stage === "merc" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(1500);
    const hire = await g.eval("(() => { G.game.run.coins += 50000; const it = G.world.interactables.find((x) => x.type === 'npc' && x.ev && x.ev.id === 'merc'); if (!it) return 'no captain'; G.Areas.runEvent(it); const c = [...document.querySelectorAll('#screens .choice:not(.disabled)')].find((x) => x.textContent.includes('雇う')); if (!c) return 'no offer'; c.click(); setTimeout(() => { G.ui.clearScreen(); G.game.state = 'playing'; }, 100); return 'ok'; })()");
    check(hire === 'ok', 'the guest hires a mercenary (' + hire + ')');
    const mercAt = async () => {
      const a = JSON.parse(await g.eval('JSON.stringify(G.Rooms2.mercAlly && !G.Rooms2.mercAlly.dead ? [G.Rooms2.mercAlly.ent.pos.x, G.Rooms2.mercAlly.ent.pos.z] : null)'));
      const b = JSON.parse(await h.eval('JSON.stringify((() => { const s = G.Coop.mercs && G.Coop.mercs.get(1); return s ? [s.mdl.group.position.x, s.mdl.group.position.z, !!s.mdl.group.parent] : null; })())'));
      return { a, b, d: a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : null };
    };
    await sleep(2000);
    { const r = await mercAt(); console.log('the mercenary: guest', JSON.stringify(r.a), 'host', JSON.stringify(r.b));
      check(r.a && r.b && r.b[2] && r.d < 1.5, `the host sees the guest's mercenary where it stands (${r.d && r.d.toFixed(2)} m apart)`); }
    // it wears the ally outline and a tag naming the guest, in the guest's colour; it is nothing a shot or a blast can hit
    { const t = JSON.parse(await h.eval("JSON.stringify((() => { const s = G.Coop.mercs.get(1), rp = G.Coop.players.get(1); let ol = 0; s.mdl.group.traverse((o) => { if (o.userData.allyFx) ol++; }); return { ol, txt: s.o && s.o.txt, col: s.o && s.o.col, name: rp && rp.name, inFoes: G.enemies.list.some((e) => e.model === s.mdl || e.model && e.model.group === s.mdl.group), inAllies: G.combat.allies.some((a) => a.ent && a.ent.pos === s.mdl.group.position), tagUp: G.scene.children.some((o) => o.isSprite && o.material.map && o.material.map.image && o.material.map.image.width === 320) }; })())"));
      console.log('the copy:', JSON.stringify(t));
      check(t.ol > 0 && t.tagUp && t.txt && t.name && t.txt.includes(t.name + 'の') && /^#/.test(t.col || ''), 'the copy has the ally outline and a tag with the guest\'s name in the guest\'s colour');
      check(!t.inFoes && !t.inAllies, 'the copy is no foe and no ally body (shots and blasts pass it by)');
      const hp0 = await h.eval('G.enemies.list.filter((e) => e.alive).length');
      // the host fires straight at it: nothing is struck (no foe hurt, the copy has no hit points to lose)
      const hit = await h.eval("(() => { const s = G.Coop.mercs.get(1), P = G.player, p = s.mdl.group.position; P.pos.set(p.x, p.y + 0.1, p.z + 4); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.05; let n = 0; const d0 = G.combat.damageEnemy; G.combat.damageEnemy = function () { n++; return d0.apply(this, arguments); }; window.__dmgN = () => { G.combat.damageEnemy = d0; return n; }; return 1; })()");
      const mag0 = await h.eval('G.player.weapon.mag = 30; 30');
      // (the trigger held down for 0.6 s, set again every frame or so: a lost focus or a cleared frame lets it go otherwise)
      await h.eval("G.game.state = 'playing'; window.__trg = setInterval(() => { G.input.mouse[0] = true; G.input.mpressed[0] = true; }, 30); 1"); await sleep(600); await h.eval("clearInterval(window.__trg); G.input.mouse[0] = false; 1");
      const n = await h.eval('window.__dmgN()'), mag1 = await h.eval('G.player.weapon.mag');
      console.log('fired at the copy:', mag0 - mag1, 'rounds,', n, 'foe hits');
      check(hit === 1 && mag1 < mag0 && n === 0 && (await h.eval('G.enemies.list.filter((e) => e.alive).length')) === hp0, `firing at the copy strikes nothing (${mag0 - mag1} rounds, ${n} hits)`); }
    { const dir = (process.argv.find((x) => x.startsWith('--shots=')) || '').split('=')[1]; if (dir) { require('fs').mkdirSync(dir, { recursive: true }); await h.eval("(() => { const s = G.Coop.mercs.get(1), P = G.player, p = s.mdl.group.position; G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = 'none'; P.pos.set(p.x, p.y + 0.1, p.z + 5); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.1; })(); 1"); await sleep(800); await h.shot(path.join(dir, 'host_merc.png')); } }
    // the guest walks a few metres: the host's copy follows
    await g.eval('(() => { const P = G.player; P.pos.x += 6; P.vel.set(0, 0, 0); })(); 1');
    await sleep(3000);
    { const r = await mercAt(); check(r.a && r.b && r.d < 1.5, `it moves the same on the host (${r.d && r.d.toFixed(2)} m apart)`); }
    // into the next area: it comes along (as in solo), and is seen there; nothing is left behind
    await h.eval("G.game.transitioning = false; G.Coop.go(5, 'combat'); 1");
    await g.until('G.game.area === 5 && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(2500);
    { const r = await mercAt(), n = await h.eval('G.Coop.mercs.size'); console.log('next area: guest', JSON.stringify(r.a), 'host', JSON.stringify(r.b), 'copies', n);
      // (a fighting area: it may be on the move, and the copy follows a tenth of a second and a little easing behind - up to ~2 m at a run)
      check(r.a && r.b && r.d < 3 && n === 1, `in the next area the mercenary is with the guest, and the host sees just the one (${r.d && r.d.toFixed(2)} m apart)`); }
    // the guest leaves: the copy goes with it
    await g.close();
    await h.until('G.Coop.players.size === 1', 20000).catch(() => {});
    await sleep(500);
    check(await h.eval('G.Coop.mercs.size === 0'), 'the guest gone, no copy of its mercenary is left on the host');
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 4).join(' | '));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 4).join(' | '));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nEVENT TEST FAILED (${fails.length})` : '\nEVENT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
