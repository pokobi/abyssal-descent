'use strict';
// 秘伝 in co-op: when a guardian falls each player's own 秘伝の書 falls (the other's seen, not taken); each picks theirs up and chooses on
// their own screen (their own class's pair; nobody waits for anyone), a player with a perk still owed (joined later) gets a scroll once the area is clear, and 飛燕's crescent / 一閃's beam show on the other screen.
// A guest 兵士 with 追加砲撃: its kill (the host's word) brings its shell down on the next foe, a chain of them, seen on the host's screen, the damage the guest's.
//   node tests/coop/perk_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9711;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();   // (the page's boot first: a busy machine can take long over it, and the room is joined meanwhile)
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.game.debug = true; 1'; // (debug: no pause when the page gets no pointer lock - a test cannot click)
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(3000);
    const as = (cls) => `(() => { const P = G.player; P.cls = '${cls}'; G.game.run.cls = '${cls}'; P._cs = null; P.perks = []; P.recalc(); return 1; })()`;
    await h.eval(as('heavy')); await g.eval(as('blade'));
    // ---- a guardian falls (the host's clear goes to the guest): the boon on each screen, then each player's own 秘伝の書 falls; picked up, it
    // gives that player's own class's 一の巻. The other's scroll is seen (faint, their name over it) and cannot be picked up
    const boss = `(() => { const GM = G.game; for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; GM.objective = null; G.ui.clearScreen(); GM.state = 'playing'; GM.rewardPending = null; G.Classes._offering = false; GM.area = 7; GM.stage = 'boss'; GM.areaCleared = false; GM._bossAt = G.player.pos.clone().add(new THREE.Vector3(0, 0, -4)); return 1; })()`;
    await h.eval(boss); await g.eval(boss);
    await h.eval('G.game.clearArea({ boss: true }); 1');
    const waitFor = async (pg, sel, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 10000)) { if (await pg.eval(`!!document.querySelector('${sel}')`)) return true; await sleep(200); } return false; };
    const waitJs = async (pg, js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 10000)) { if (await pg.eval(js)) return true; await sleep(200); } return false; };
    // (a card taken, the game asks for the pointer back (GM.resume: 'resuming' until the player's click locks it); a test has no click: given back here)
    // (first the card screen gone and its own hand-back done: the boon's and the perk's take effect a moment after the click)
    const back = async (pg) => {
      for (let i = 0; i < 40; i++) { if (await pg.eval("!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon]), #screens :is(.pk-card, .nu-pk)') && G.game.state !== 'buff'")) break; await sleep(100); }
      await sleep(500);
      return pg.eval("(() => { const GM = G.game; if (GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } return 1; })()");
    };
    const hb = await waitFor(h, ':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)'), gb = await waitFor(g, ':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)');
    check(hb && gb && !(await h.eval("!!document.querySelector(':is(.pk-card, .nu-pk)')")) && !(await g.eval("!!document.querySelector(':is(.pk-card, .nu-pk)')")), 'a guardian falls: the boon on each screen first, no 秘伝 screen with it');
    for (const pg of [h, g]) await pg.eval("(() => { if (document.querySelector(':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)') && G.ui._buffApi) G.ui._buffApi.pick(0); return 1; })()");
    await sleep(700); await back(h); await back(g);
    const tomes = 'G.Tome.list.filter((t) => t.landed && !t.gone).length';
    const hl = await waitJs(h, `${tomes} === 1 && G.Tome.ghosts.length === 1`), gl = await waitJs(g, `${tomes} === 1 && G.Tome.ghosts.length === 1`);
    const sp = await h.eval('(() => { const a = G.Tome.list[0], b = G.Tome.ghosts[0]; return a && b ? Math.round(a.pos.distanceTo(b.pos) * 10) / 10 : -1; })()');
    check(hl && gl && sp >= 1, `each player's own scroll falls, and the other's is seen on each screen, apart (${sp} m)`);
    check(await h.eval('G.Tome.pick(G.Tome.ghosts[0]) === false && G.game.state === "playing" && G.Tome.mustPick()'), "the guest's scroll cannot be picked up by the host; the host's own still holds the gates");
    const pick = async (pg) => { await back(pg); return pg.eval('(() => { const t = G.Tome.list.find((q) => q.landed && !q.gone); return !!t && G.Tome.pick(t); })()'); };
    await pick(h); await pick(g);
    const hs = await waitFor(h, ':is(.pk-card, .nu-pk)'), gs = await waitFor(g, ':is(.pk-card, .nu-pk)');
    const ht = hs ? await h.eval("document.querySelector(':is(.pk-wrap, .np-perk)').textContent") : '', gt = gs ? await g.eval("document.querySelector(':is(.pk-wrap, .np-perk)').textContent") : '';
    check(hs && gs && /不動の城/.test(ht) && /完全防御/.test(ht) && /乱れ斬り/.test(gt) && /間合い/.test(gt), 'each picks up their own: their own class\'s 一の巻 (host: 重装兵, guest: 剣士)');
    await h.eval("G.ui._buffApi.pick(0); 1"); await sleep(800);
    const gStill = await g.eval("!!document.querySelector(':is(.pk-card, .nu-pk)')");
    check(gStill && (await h.eval("G.player.perks.join()")) === 'heavy_1a' && (await h.eval("G.game.state")) !== 'buff', 'the host chose (不動の城) and plays on while the guest is still choosing: nobody waits');
    await g.eval("G.ui._buffApi.pick(1); 1"); await sleep(800);
    check((await g.eval("G.player.perks.join()")) === 'blade_1b' && (await h.eval("G.player.perks.join()")) === 'heavy_1a', 'each keeps their own choice (guest: 間合い)');
    const gone = (await waitJs(h, 'G.Tome.ghosts.length === 0 && G.Tome.list.length === 0', 4000)) && (await waitJs(g, 'G.Tome.ghosts.length === 0 && G.Tome.list.length === 0', 4000));
    check(gone && !(await h.eval('G.Tome.mustPick()')), "a scroll read is gone from the other's screen too; the gates let the host on");
    // ---- joined later: a perk still owed: its scroll appears once the area is clear
    await g.eval("(() => { const GM = G.game, P = G.player; G.ui.clearScreen(); GM.state = 'playing'; P.perks = []; GM.area = 10; GM.stage = 'combat'; GM.areaCleared = true; GM.rewardPending = null; G.Classes._offering = false; G.Classes._dueT = 0; GM.run.tomeAt = null; return 1; })()");
    const lt = await waitJs(g, `${tomes} === 1`, 6000);
    await pick(g);
    const late = await waitFor(g, ':is(.pk-card, .nu-pk)', 6000);
    check(lt && late && /一の巻/.test(await g.eval("document.querySelector(':is(.pk-title, .np-perk .nu-ttl)').textContent")), 'a player with nothing chosen at area 10 (joined later): a scroll appears once the area is clear, and gives 一の巻');
    await g.eval("G.ui._buffApi.pick(0); 1"); await sleep(600);
    // (back in the host's area: the area 10 above was this page's alone, and words from another area are let go - fxsync.js)
    { const ha = await h.eval('JSON.stringify([G.game.area, G.game.stage])'); await g.eval(`(() => { const [a, st] = ${ha}; G.game.area = a; G.game.stage = st; return 1; })()`); }
    // ---- the pictures of the perks show on the other screen
    const n0 = await h.eval('G.vfx.liveCount()');
    await g.eval("(() => { const P = G.player, f = P.forward(); f.y = 0; f.normalize(); const a = P.pos.clone(); a.y += 1.15; G.vfx.skySlash(a, f, 12, 32, 0xbfe4ff, 0, 0.3); G.vfx.focusBeam(a, a.clone().addScaledVector(f, 30), 0x6ab8ff); return 1; })()");
    let n1 = n0; for (let i = 0; i < 12 && n1 < n0 + 2; i++) { await sleep(150); n1 = await h.eval('G.vfx.liveCount()'); }
    check(n1 >= n0 + 2, `飛燕's crescent and 一閃's beam made on the guest show on the host's screen (${n0} -> ${n1})`);
    // ---- 追加砲撃 on a guest 兵士: the guest kills a foe (the host says so), its shell falls on the next and kills it, the next one's falls on the
    // last; the host's foes take it and the host sees the shells; the damage is the guest's (its 与ダメージ, not the host's)
    await g.eval("(() => { const P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; P.cls = 'soldier'; G.game.run.cls = 'soldier'; P._cs = null; P.perks = ['soldier_2a']; P.recalc(); G.game.areaCleared = false; G.game.stage = 'combat'; P.stats.critChance = 0; P.stats.elemChance = 0; return 1; })()");
    await h.eval(`(() => {
      const GM = G.game; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1, freeze: true };
      GM.areaCleared = false; GM.stage = 'combat'; // (a fight again: foes in an area already cleared are swept away at once - game.js sweepCleared)
      for (const e of G.enemies.list) if (e.alive && !e.custom) { e.alive = false; e.remove(); e.removed = true; }
      const P = G.player, f = P.forward(); f.y = 0; f.normalize(); const sx = -f.z, sz = f.x;
      window.__M = [0, 1, 2].map((i) => { const e = GM.spawnEnemy({ def: G.ENEMY_BY_ID.skeleton_normal, at: { x: P.pos.x + f.x * 6 + sx * i * 6, y: P.pos.y, z: P.pos.z + f.z * 6 + sz * i * 6 } });
        e.maxHp = e.hp = i < 2 ? 5 : 1e5; e.shield = e.maxShield = 0; e.elite = false; e.mut = null; e.dmgMul = null; e.defDown = null; e.def = Object.assign({}, e.def, { frontArmor: 0 }); return e; });
      return 1; })()`);
    await h.until('window.__M.every((e) => e._nid > 0)', 5000);
    const mids = await h.eval('JSON.stringify(window.__M.map((e) => e._nid))').then(JSON.parse);
    await g.until(`[${mids}].every((id) => G.enemies.list.some((x) => x._nid === id && x.alive))`, 8000);
    const hd0 = await h.eval('G.game.run.dmgDealt || 0'), gd0 = await g.eval('G.game.run.dmgDealt || 0');
    // (the shells drawn on the host's screen, counted as they come: a count of all its effects would take in the crescent's above ending meanwhile)
    await h.eval("(() => { window.__hs = [0, 0]; for (const [i, fn] of [[0, 'shellIn'], [1, 'shellBlast']]) { const f = G.vfx[fn]; G.vfx[fn] = function () { window.__hs[i]++; return f.apply(this, arguments); }; } return 1; })()");
    let ins = 0;
    await g.eval(`(() => { const C = G.Classes; window.__mi = 0; const f0 = C.mortarIn; C.mortarIn = function () { window.__mi++; return f0.apply(this, arguments); }; G.combat.damageEnemy(G.enemies.list.find((x) => x._nid === ${mids[0]}), 50, { src: 'bullet' }); return 1; })()`);
    for (let i = 0; i < 40; i++) { await sleep(150); if (await h.eval('window.__M[2].hp < window.__M[2].maxHp')) break; }
    await sleep(600);
    const mr = await h.eval('JSON.stringify({ d: window.__M.map((e) => e.alive), lost: Math.round(window.__M[2].maxHp - window.__M[2].hp) })').then(JSON.parse);
    ins = await g.eval('window.__mi');
    const hd1 = await h.eval('G.game.run.dmgDealt || 0'), gd1 = await g.eval('G.game.run.dmgDealt || 0'), hsh = await h.eval('JSON.stringify(window.__hs)').then(JSON.parse);
    check(mr.d.join() === 'false,false,true' && mr.lost > 0 && ins === 2, `a guest 兵士's 追加砲撃: its kill brings a shell on the next foe, that kill the next (${ins} shells; alive: ${mr.d}; the last lost ${mr.lost})`);
    check(hsh[0] === ins && hsh[1] === ins && hd1 - hd0 === 0 && gd1 - gd0 >= mr.lost, `...its shells seen on the host's screen (${hsh[0]} coming in, ${hsh[1]} landing), the damage the guest's (guest +${Math.round(gd1 - gd0)}, host +${Math.round(hd1 - hd0)})`);
    await h.eval('G.game.dev = { god: true, speed: 1 }; for (const e of window.__M) if (e.alive) { e.alive = false; e.remove(); e.removed = true; } 1');
    const errs = h.errs.concat(g.errs);
    check(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOOP PERK TEST FAILED (${fails.length})` : '\nCOOP PERK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
