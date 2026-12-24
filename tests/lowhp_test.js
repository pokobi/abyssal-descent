'use strict';
// Low on health, the places that would heal you now stand out (js/healmark.js): the merchant hall's fountain, a guardian road's basin,
// a rest room's shrine.
//  - at half health or more: nothing; under it: the column and the lamp, as strong as the screen's red edge (ui.js UI.lowK), stronger lower
//  - not with the fountain drunk (by the key), the basin drawn (R2.useBasin), the shrine prayed at, the coins short, the HP back up or full,
//    nor while down
//  - another area: nothing of the last one left (its column out of the new area, its mark gone); the basin's own water and light raised
//    while shown and back after
//  - out of view: a mark at the screen's edge, inside the screen; in view: none. One mark a kind, never made again
//  - on a phone (844x390): the mark never on a button, a tile or a HUD panel, all the way round
//   node tests/lowhp_test.js        (COOP_PORT: the page's port, the browser's is +1; default 9722)
const { serve, launch, sleep } = require('./coop/cdp');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9722;

// the helpers put in the page (a run begun, the volume off first)
const HELP = `
  window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; G.enemies.clear && G.enemies.clear(); return 1; };
  window.goto = async (n, kind, field) => { const GM = G.game; if (field) G.Run.field = () => field; GM.area = n - 1; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 };
    GM.enterArea(n, kind); for (let i = 0; i < 600 && (GM.transitioning || GM._warming || !G.world || GM.state !== 'playing'); i++) await new Promise((r) => setTimeout(r, 50)); play(); return GM.stage; };
  window.key = (code, down) => { const I = G.input; if (down) { I.keys[code] = true; I.pressed[code] = true; } else { I.keys[code] = false; I.released[code] = true; } };
  window.hm = (kind) => G.HealMark.state().find((s) => s.kind === kind);
  window.hpTo = (f) => { const P = G.player; P.hp = P.stats.maxHp * f; return P.hp; };
  // stand d m from p, on the side of the area's way in, facing it (away: turned round)
  window.stand = (p, d, away) => { const P = G.player, sp = G.world.spawn, a = Math.atan2(sp.z - p.z, sp.x - p.x);
    P.pos.set(p.x + Math.cos(a) * d, (p.y || 0) + 0.02, p.z + Math.sin(a) * d); P.vel && P.vel.set(0, 0, 0); G.world.depenetrate(P.pos, P.hw, P.height);
    P.yaw = Math.atan2(P.pos.x - p.x, P.pos.z - p.z) + (away ? Math.PI : 0); P.pitch = 0; return 1; };
  window.markBox = (kind) => { const m = document.querySelector('.tgt-edge.heal[data-kind=' + kind + ']'); if (!m || m.style.display === 'none') return null; const r = m.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 }; };
  1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const boot = async (q) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${q}`);
    await p.eval("window.__errs = []; window.addEventListener('error', (e) => __errs.push(String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno)); 1");
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running(null, 90000);
    await sleep(800);
    await p.eval(HELP);
    return p;
  };
  // the game run on for s seconds of its own time: how it comes and goes is told in that, and a busy machine's page may draw nothing for a second or
  // two. (A pause that comes meanwhile - no hold of the pointer headless - is put back to play)
  const run = async (q, s) => { const t0 = await q.eval('G.game.time'); await q.until(`(G.game.state === 'playing' || play()) && G.game.time >= ${t0 + s}`, 120000); };
  try {
    const p = await boot('pc=1');
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    const tap = async (code) => { await p.eval(`key('${code}', true); 1`); await p.frames(2); await p.eval(`key('${code}', false); 1`); await p.frames(2); };
    const hm = (kind) => J(`return hm('${kind}');`);

    // ---- the merchant hall's fountain
    check(await p.eval("goto(6, 'shop')") === 'shop', 'the merchant hall entered');
    await p.eval("G.game.run.coins = 99999; G.game.shop.fountUsed = false; hpTo(0.6); stand(G.world.fountainPos, 6); 1");
    await run(p, 1.2);
    let r = await hm('fount');
    check(r.k === 0 && !r.shown && !r.mark && r.lamp === 0, `HP 60%: nothing (k ${r.k})`);
    await p.eval('hpTo(0.3); 1'); await run(p, 1.5);
    r = await hm('fount');
    const k30 = await p.eval('G.ui.lowK(0.3)');
    let w = await J(`const s = G.HealMark.state().find((x) => x.kind === 'fount'), w = G.world; let col = null; w.group.traverse((o) => { if (o.userData.healMark === 'fount') col = o; });
      const lamp = w.lightSources.find((l) => l.healMark); return { col: !!col && col.visible, inScene: !!col && col.parent === w.group && w.group.parent === G.scene, lampIn: !!lamp, lampI: lamp ? lamp.intensity : 0 };`);
    check(r.shown && Math.abs(r.k - k30) < 0.03 && r.lamp > 0, `HP 30%: shown, as strong as the red edge (k ${r.k}, UI.lowK ${k30.toFixed(3)}), lamp ${r.lamp}`);
    check(w.col && w.inScene && w.lampIn && w.lampI > 0, 'its column in the area\'s group, its lamp among the area\'s lights');
    await p.eval('hpTo(0.1); 1'); await run(p, 1.2);
    const r10 = await hm('fount');
    check(r10.k > r.k + 0.2, `lower, stronger: HP 10% k ${r10.k} > HP 30% k ${r.k}`);
    // (the beat: the lamp's strength moves with the heartbeat)
    const beats = JSON.parse(await p.eval(`new Promise((ok) => { const L = [], t0 = G.game.time, f = () => { if (G.game.state !== 'playing') play(); L.push(hm('fount').lamp); if (G.game.time - t0 < 1.5) requestAnimationFrame(f); else ok(JSON.stringify(L)); }; f(); })`));
    check(Math.max(...beats) - Math.min(...beats) > 0.3, `it beats with the heart (lamp ${Math.min(...beats).toFixed(2)}..${Math.max(...beats).toFixed(2)})`);

    // ---- out of view: the mark at the edge; in view: none
    await p.eval('stand(G.world.fountainPos, 6, true); 1'); await p.frames(4);
    r = await hm('fount');
    let box = await J(`return markBox('fount');`);
    const W = await p.eval('innerWidth'), H = await p.eval('innerHeight');
    check(r.mark && box && box.l >= 0 && box.t >= 0 && box.r <= W && box.b <= H, `turned away: the mark at the edge, inside the screen (${box ? Math.round(box.cx) + ',' + Math.round(box.cy) : 'none'} of ${W}x${H})`);
    check(!!box && box.cy > H * 0.6, `the fountain behind: the mark at the bottom (${box ? Math.round(box.cy) : '-'})`);
    await p.eval('stand(G.world.fountainPos, 6); 1'); await p.frames(4);
    r = await hm('fount');
    check(!r.mark && !(await J(`return markBox('fount');`)), 'facing it: no mark');

    // ---- the coins short, then back
    await p.eval('G.game.run.coins = G.game.fountainCost() - 1; 1'); await run(p, 1);
    r = await hm('fount');
    check(!r.shown && r.k === 0 && r.lamp === 0, 'the coins short: nothing');
    await p.eval('G.game.run.coins = 99999; 1'); await run(p, 1);
    check((await hm('fount')).shown, 'the coins back: shown again');

    // ---- drunk by the key: gone (the HP still low)
    await p.eval('hpTo(0.1); stand(G.world.fountainPos, 2.6); 1');
    await p.until("!G.ui.el.interact.classList.contains('hidden') && /泉/.test(G.ui.el.interact.textContent)", 10000).catch(() => {});
    await tap('KeyE');
    await run(p, 1.2);
    r = await J(`const P = G.player; return { used: !!G.game.shop.fountUsed, hpk: P.hp / P.stats.maxHp, s: hm('fount') };`);
    check(r.used && r.hpk < 0.5 && !r.s.shown && r.s.k === 0 && !r.s.mark, `drunk (HP now ${(r.hpk * 100).toFixed(0)}%, still low): gone`);

    // ---- the HP back up, full; down
    await p.eval('G.game.shop.fountUsed = false; hpTo(0.3); 1'); await run(p, 1.2);
    check((await hm('fount')).shown, 'a fresh draught (test): shown');
    await p.eval('hpTo(0.6); 1'); await run(p, 1);
    check(!(await hm('fount')).shown, 'the HP back over half: gone');
    await p.eval('hpTo(0.3); 1'); await run(p, 1.2);
    await p.eval('hpTo(1); 1'); await run(p, 1);
    check(!(await hm('fount')).shown, 'the HP full: gone');

    // ---- a guardian's road: nothing of the hall left; the basin
    await p.eval('hpTo(0.3); stand(G.world.fountainPos, 6, true); 1'); await run(p, 1.2);
    check((await hm('fount')).mark, '(the hall: shown with its mark before leaving)');
    check(await p.eval("goto(8, 'boss', 'grave')") === 'boss', 'a guardian\'s road entered (墓地)');
    await p.eval("G.game.run.coins = 99999; G.game.run.treated = null; hpTo(0.3); 1"); await p.frames(3);
    r = await J(`const w = G.world; let left = 0; w.group.traverse((o) => { if (o.userData.healMark === 'fount' && o.visible) left++; }); return { f: hm('fount'), left, marks: [...document.querySelectorAll('.tgt-edge.heal')].filter((m) => m.style.display !== 'none').map((m) => m.dataset.kind) };`);
    check(!r.f.shown && !r.f.mark && r.left === 0 && !r.marks.includes('fount'), `the hall's fountain: nothing of it here (marks shown: ${r.marks.join(',') || 'none'})`);
    await run(p, 1.5);
    r = await J(`const B = G.world.basin; return { s: hm('basin'), hlW: B.hlW, hlL: B.hlL, em: B.water.material.emissiveIntensity, li: B.light.intensity, I0: B.I0 };`);
    check(r.s.shown && r.s.lamp > 0 && r.hlW > 0 && r.em > 1.01 && r.li > r.I0 * 1.01, `the basin shown, its own water (${r.em.toFixed(2)}) and light (${r.li.toFixed(2)} of ${r.I0}) raised`);
    // (the fight with the guardian on, the flag set by hand for a moment: nothing shown until it is over)
    await p.eval('G.game.bossEngaged = true; 1'); await run(p, 1.2);
    r = await J(`const s = hm('basin'); G.game.bossEngaged = false; return s;`);
    check(!r.shown && r.k === 0 && !r.mark, 'the guardian fought: the basin not shown');
    await run(p, 1.5); check((await hm('basin')).shown, '(the flag back: shown again)');
    await p.eval('G.Rooms2.useBasin(); 1'); await run(p, 1.5);
    r = await J(`const B = G.world.basin; return { s: hm('basin'), used: G.Rooms2.basinUsed(), hlW: B.hlW, hlL: B.hlL };`);
    check(r.used && !r.s.shown && r.s.k === 0 && !r.hlW && !r.hlL, 'drawn: gone, its water and light back as they were');

    // ---- a rest room's shrine
    check(await p.eval("goto(9, 'shrine')") === 'shrine', 'a rest room entered');
    await p.eval('hpTo(0.3); 1'); await run(p, 1.5);
    r = await J(`return { s: hm('shrine'), b: hm('basin'), it: !!G.world.interactables.find((i) => i.type === 'shrine') };`);
    check(r.it && r.s.shown && !r.b.shown, 'the shrine shown (and no basin of the road before)');
    await p.eval("G.world.interactables.find((i) => i.type === 'shrine').used = true; 1"); await run(p, 1.2);
    check(!(await hm('shrine')).shown, 'prayed at: gone');

    // ---- down: nothing (last here: the flag set by hand for a few frames)
    await p.eval("G.world.interactables.find((i) => i.type === 'shrine').used = false; hpTo(0.3); 1"); await run(p, 1.5);
    check((await hm('shrine')).shown, '(a fresh prayer (test): shown)');
    await p.eval('G.player.dead = true; 1'); await p.frames(3);
    r = await J(`const s = hm('shrine'); G.player.dead = false; return s;`);
    check(!r.shown && r.k === 0 && !r.mark, 'down: nothing');

    // ---- one mark a kind, never made again
    r = await J(`return document.querySelectorAll('.tgt-edge.heal').length;`);
    check(r <= 3, `${r} edge marks made in all (one a kind)`);
    const errs = JSON.parse(await p.eval('JSON.stringify(window.__errs)'));
    check(!errs.length, `no page errors (${errs.join(' | ')})`);
    await p.close();

    // ---- a phone: the mark kept off the buttons, the tiles and the panels, all the way round
    const m = await boot('mobile=1');
    await m.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false }); await sleep(400);
    await m.eval('window.__mobile && window.__mobile.layout && window.__mobile.layout(); 1'); await sleep(500);
    check(await m.eval("goto(6, 'shop')") === 'shop', 'phone: the merchant hall entered');
    await m.eval("G.game.run.coins = 99999; G.game.shop.fountUsed = false; hpTo(0.3); stand(G.world.fountainPos, 6); 1"); await run(m, 1.5);
    const JM = async (js) => JSON.parse(await m.eval(`JSON.stringify((() => { ${js} })())`));
    let seen = 0; const bad = [];
    for (let i = 0; i < 24; i++) {
      await m.eval(`stand(G.world.fountainPos, 6); G.player.yaw += ${(i / 24) * Math.PI * 2}; 1`); await m.frames(4);
      const q = await JM(`const b = markBox('fount'); if (!b) return null;
        const rs = (G.mBtnBoxes ? G.mBtnBoxes() : []).concat([...document.querySelectorAll('#hud-tl, #hud-tr, #hud-br, #hud-bl, .m-avoid')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 2 && r.height > 2));
        const hit = rs.filter((r) => b.l + 4 < r.right && b.r - 4 > r.left && b.t + 4 < r.bottom && b.b - 4 > r.top).length;
        return { b, hit, W: innerWidth, H: innerHeight };`);
      if (!q) continue;
      seen++;
      if (q.hit || q.b.l < 0 || q.b.t < 0 || q.b.r > q.W || q.b.b > q.H) bad.push(`${i}: ${Math.round(q.b.cx)},${Math.round(q.b.cy)} (${q.hit})`);
    }
    check(seen >= 10 && !bad.length, `phone: the mark shown in ${seen} of 24 turns, on nothing (${bad.join(' / ') || 'clear'})`);
    const errsM = JSON.parse(await m.eval('JSON.stringify(window.__errs)'));
    check(!errsM.length, `phone: no page errors (${errsM.join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOWHP TEST FAILED (${fails.length})` : '\nLOWHP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
