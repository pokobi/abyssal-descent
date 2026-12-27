'use strict';
// Watching a teammate while you are down (js/coop/watch.js, team.js): the screen is your own HUD with what the one you watch has in it, a frame
// round it and their name at the top. Three pages, the guest goes down:
//  - the frame and the name are up; health, shield, ailments, skills and their waits, gun, rounds, boons, purse read as on the watched one's
//    own page, and go on doing so as they change; your own player underneath is as it was
//  - a click goes to the next one: at no moment is the one's figure shown under the other's name; the one watched falls: on to the other
//  - got up: the frame is gone and your own HUD is back at once; nobody watching, nothing is sent
//   COOP_PORT=9947 node tests/coop/watch_test.js [m]     (m: all on phones; WT_OUT=folder: pictures)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9947, OUT = process.env.WT_OUT || '', PHONE = process.argv[2] === 'm';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (pg, e) => JSON.parse(await pg.eval(`JSON.stringify(${e})`));
  let P = [];
  try {
    if (OUT) fs.mkdirSync(OUT, { recursive: true });
    const room = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=20';
    const open = async (name, o) => {
      const pg = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}${o || ''}&name=${name}${q}`); P.push(pg);
      if (/mobile/.test(o)) { await pg.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await pg.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true }); }
      else if (OUT) await pg.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
      await pg.until(/host/.test(o) ? 'window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"' : `window.G && G.Coop && G.Coop.id === ${P.length - 1}`, 180000); await pg.booted(); return pg;
    };
    // (all three on phones then: the HUD of a phone and that of a PC say the same in other words, the waits in tenths on one of them)
    const m = PHONE ? '&mobile=1' : '', a = await open('Ann', '&host=1' + m), b = await open('Ben', m), c = await open('Cid', m);
    const all = (e) => Promise.all(P.map((pg) => pg.eval(e)));
    await a.eval('G.Coop.begin(); 1'); for (const pg of [b, c]) await pg.until('G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 120000);
    for (const pg of P) await pg.running();
    await all(`G.save.data.settings.volume = 0; G.sfx.setVolume(0); ${OUT ? '' : 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null;'} 1`);
    // (kept in play: no pointer is to be had here)
    await all("{ const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); } setInterval(() => { const GM = G.game; if (GM.state !== 'playing' && GM.state !== 'inv') { G.ui.clearScreen(); GM.state = 'playing'; } G.input.locked = true; GM.rewardPending = null; }, 60); G.game.dev = { god: true, speed: 1 }; G.enemies.clear(); G.game.objective = null; G.game.waves = null; 1");
    await sleep(900);
    // two very different ones: their health, purse, skills on the wait, boons, gun
    await a.eval("{ const p = G.player; p.buffs.set('d_lifeline', 1); p.buffs.set('d_adren', 2); p.buffState.d_lifeline = { last: G.game.time - 5 }; p.recalc(); p.hp = 61; p.os = 30; p.revives = 2; G.game.run.coins = 1234; for (const s of p.skills) if (s && !s.maxCharges) s.cd = 24; p.pileCd = 6; p.weapon.mag = Math.max(1, p.weapon.mag - 5); p.flask = 1; p.kits = 1; p.st.slow = 20; p.st.slowLv = 1; } 1");
    await c.eval("{ const p = G.player; p.hp = 33; p.os = 0; p.revives = 1; G.game.run.coins = 77; p.meleeMode = true; G.ui.refreshWeapon(); p.flask = 3; } 1");
    const pick = "['hp-text', 'coins', 'weapon-info', 'weapon-slots', 'item-row', 'hud-buffs', 'pguard', 'pstatus', 'ability-row']";
    const READ = `(() => { const t = {}, n = (e) => (e ? e.textContent.replace(/\\s+/g, ' ').trim() : ''); for (const id of ${pick}) t[id] = n(document.getElementById(id)); t.hp = document.getElementById('hp-fill').style.width; t.os = document.getElementById('os-fill').style.width; return t; })()`;
    const own = `(() => { const p = G.player; return { hp: p.hp, os: p.os, rev: p.revives, mm: p.meleeMode, gun: p.weapon && p.weapon.def.id, mag: p.weapon && p.weapon.mag, sk: p.skills.map((s) => (s ? s.id : '')).join(), b: [...p.buffs.keys()].join(), n: p.stats.maxHp, coins: G.game.run.coins, fl: p.flask, x: Math.round(p.pos.x), z: Math.round(p.pos.z) }; })()`;
    // (the words the same, their figures no further apart than what passes between two looks at two pages. The icons are drawings: no words)
    const like = async (w, o, what, ids) => {
      const [x, y] = await Promise.all([J(w, READ), J(o, READ)]), off = [], nums = (s) => (s.match(/[\d.]+/g) || []).map(Number);
      for (const k in x) { if (ids && !ids.includes(k)) continue; const p = nums(x[k]), r = nums(y[k]); if (x[k].replace(/[\d.]+/g, '#') !== y[k].replace(/[\d.]+/g, '#') || p.some((v, i) => Math.abs(v - r[i]) > 1.6)) off.push(`${k}: "${x[k]}" / "${y[k]}"`); }
      check(!off.length, what + (off.length ? '\n       ' + off.join('\n       ') : ''));
    };
    const LAPS = PHONE ? ['hp-text', 'hp', 'os', 'pguard', 'pstatus', 'weapon-info'] : null; // (a phone has no keys on its tiles and other places for the rest)
    const frame = () => J(b, "(() => { const r = document.getElementById('watch-rim'), h = document.documentElement.classList, s = document.getElementById('coop-spec'); return { on: h.contains('watching'), rim: !!r && getComputedStyle(r).display === 'block', hush: h.contains('wt-hush'), spec: getComputedStyle(s).display === 'block' ? s.textContent : '', name: getComputedStyle(s).display === 'block' && s.querySelector('b') ? s.querySelector('b').textContent : '' }; })()");
    const shot = async (pg, n) => { if (!OUT) return; await pg.send('Page.bringToFront'); await pg.frames(4); await sleep(500); await pg.shot(path.join(OUT, `${PHONE ? 'm_' : ''}${n}.png`)); };
    await sleep(400); await shot(a, '1_own'); const mine0 = await J(b, READ);
    // ---------------- down: the first of the others
    await b.eval("G.game.dev = { god: false, speed: 1 }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await b.until('G.player.dead === true', 6000); await b.until('G.Coop.Watch.ready()', 6000).catch(() => {}); await sleep(500);
    let f = await frame(); check(f.on && f.rim && !f.hush && /観戦中/.test(f.spec) && f.name === 'Ann', 'down: the frame is up, and the name at the top ' + JSON.stringify(f));
    const o0 = await J(b, own); await like(b, a, "the HUD reads as on the watched one's own page", LAPS); await shot(b, '2_watch');
    await sleep(1500); await like(b, a, 'and a while later: the waits run alike', LAPS);
    await a.eval("{ const p = G.player; p.hp = 48; for (const s of p.skills) if (s && !s.maxCharges) s.cd = 12; p.weapon.mag = Math.max(1, p.weapon.mag - 3); p.buffs.set('d_grit', 1); G.game.run.coins += 200; } 1"); await sleep(700); await like(b, a, 'what changes there changes here', LAPS);
    if (PHONE) {
      const m = await J(b, `(() => { const v = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && r.width > 1; }; return { n: document.querySelector('.mb[data-id=fire] .n').textContent, cd: [...document.querySelectorAll('.mb[data-id=tech] .sat b')].map((e) => e.textContent), shown: [...document.querySelectorAll('#m-btns .mb:not(.sys)')].filter(v).map((e) => e.dataset.id), deaf: [...document.querySelectorAll('#m-btns .mb:not(.sys)')].filter(v).every((e) => getComputedStyle(e).pointerEvents === 'none') }; })()`);
      const h = await J(a, '{ mag: G.player.weapon.mag, cd: G.player.skills.slice(0, 4).map((s) => (s && !(s.maxCharges && s.charges > 0) ? Math.ceil(s.cd) : 0)) }');
      check(+m.n === h.mag && h.cd.every((t, i) => Math.abs((+m.cd[i] || 0) - t) < 2.1), 'the trigger has their rounds, the skills their waits ' + JSON.stringify([m, h]));
      check(m.deaf && m.shown.every((k) => ['fire', 'tech', 'hook', 'nade', 'crouch'].includes(k)), 'and none of them hears a finger ' + m.shown.join());
    }
    check(JSON.stringify(await J(b, own)) === JSON.stringify(o0), 'your own player underneath is as it was');
    // ---------------- on to the next: no frame has the one's figures under the other's name
    await b.eval("window.__see = []; { const f = () => { const h = document.documentElement.classList, s = document.querySelector('#coop-spec b'); if (!h.contains('wt-hush') && h.contains('watching')) window.__see.push((s ? s.textContent : '') + ' ' + document.querySelector('#hp-text .hp-cur').textContent); if (window.__see) requestAnimationFrame(f); }; requestAnimationFrame(f); } 1");
    if (PHONE) { await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 3, x: 420, y: 150 }] }); await sleep(60); await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else await b.eval("G.ui.clearScreen(); window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); 1");
    // (what the next one has is asked for and comes over the wire: waited for, and how long it took told)
    const t1 = Date.now(); do { await sleep(50); f = await frame(); } while (!(f.on && !f.hush && f.name === 'Cid') && Date.now() - t1 < 5000); const took = Date.now() - t1; await sleep(400); f = await frame();
    check(f.on && !f.hush && f.name === 'Cid', `on to the next one, up after ${took} ms ` + JSON.stringify(f)); await like(b, c, 'with what that one has', LAPS); await shot(b, '3_next');
    // (Ann has 48 or, mended by a boon, more; Cid 33)
    const his = (s) => { const [n, v] = s.split(' '); return n === 'Ann' ? +v > 40 : n === 'Cid' && +v > 0 && +v <= 36; };
    { const L = [...new Set(await J(b, 'window.__see'))]; check(L.length && L.every(his), 'and nothing of the one before under the new name ' + L.join(' | ')); }
    // ---------------- the one watched falls: on to the other
    await c.eval("G.game.dev = { god: false, speed: 1 }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1"); await c.until('G.player.dead === true', 6000);
    await sleep(1500); f = await frame(); check(f.on && !f.hush && f.name === 'Ann', 'the one watched falls: on to the other ' + JSON.stringify(f)); await like(b, a, 'with what they have', LAPS);
    { const L = [...new Set(await J(b, 'window.__see'))]; check(L.every(his), 'nothing mixed on that way either ' + L.join(' | ')); }
    // ---------------- up again: your own, at once
    await b.eval("window.__see = null; window.__up = []; { const f = () => { const h = document.documentElement.classList; if (!G.player.dead && !h.contains('wt-hush')) window.__up.push(+document.querySelector('#hp-text .hp-cur').textContent - G.ui.hpN(G.player.hp)); if (window.__up.length < 20) requestAnimationFrame(f); }; requestAnimationFrame(f); } G.game.dev = { god: true, speed: 1 }; G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); 1");
    await b.until('!G.player.dead && window.__up.length >= 20', 6000).catch(() => {}); f = await frame(); check(!f.on && !f.rim && !f.hush && !f.spec, 'up again: the frame and the name are gone ' + JSON.stringify(f));
    { const L = await J(b, 'window.__up'); check(L.length >= 20 && L.every((d) => Math.abs(d) < 1.01), 'and the health is your own from the first moment ' + [...new Set(L)].join()); }
    { const m = await J(b, READ); check(['weapon-info', 'weapon-slots', 'hud-buffs'].every((k) => m[k] === mine0[k]), 'your own gun and boons ' + JSON.stringify([m['weapon-info'], mine0['weapon-info']])); } await shot(b, '4_back');
    // (Cid is down and watches too: only that is said from here on, and nothing once they are up)
    await c.eval('G.game.dev = { god: true, speed: 1 }; G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); 1'); await sleep(3400);
    await all('G.Coop.stat = true; G.Coop.netStat = {}; 1'); await sleep(2000); { const L = await Promise.all(P.map((pg) => J(pg, 'G.Coop.netStat'))); check(L.every((s) => !s.spv && !s.spq), 'nobody watches: nothing of it on the wire'); }
    const errs = P.flatMap((pg) => pg.errs); check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 600));
  } finally { for (const pg of P) await pg.close(); ch.close(); srv.close(); }
  console.log(fails.length ? `\nWATCH TEST FAILED (${fails.length})` : '\nWATCH TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
