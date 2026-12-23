'use strict';
// A phone down in a shared run: the soul lantern is burnt by a button of its own (the PC's interact key: core.js K.lantern, team.js
// G.mLantern, mobile.js #m-lantern). Host on a PC page, the guest on a phone page (touch, held sideways) at three sizes.
//  - down with lanterns left: after the first moment of the fall the button shows, the fighting buttons are gone (what the one watched has
//    in hand is read off some of their signs: no finger is heard on those), the system buttons stay, and nothing of the HUD lies over the button; the line at the top names no control a phone has no use for
//  - a real finger's tap on the button gets the guest up where it fell, one lantern spent
//  - down with none left: no button
//   COOP_PORT=9644 node tests/coop/mobile_down_test.js     (MD_SHOTS=<dir>: a picture of each size)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9644;
const SHOTS = process.env.MD_SHOTS || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  let h = null, g = null;
  try {
    const q = '&local=1&lat=30&jit=10', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : '&mobile=1'}&name=${n}${q}`;
    h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    g = await ch.page(url('Guest'));
    await g.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await g.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1 && window.__mobile', 90000);
    await h.eval('G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1');
    await g.eval('G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    for (const pg of [h, g]) await pg.eval("G.game.dev = { god: true, speed: 1 }; G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.input.locked = true; 1"); // (no fight left to win: its boon came up over the button)
    await sleep(1200);
    const down = (rev) => g.eval(`if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } G.game.dev = { god: false, speed: 1 }; G.player.revives = ${rev}; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1`);
    const up = async () => { await g.eval("G.game.dev = { god: true, speed: 1 }; if (G.player.dead) G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); G.ui.clearScreen(); G.game.state = 'playing'; G.input.locked = true; 1"); await g.until('!G.player.dead', 5000).catch(() => {}); await sleep(400); };
    // what lies over the button, and what is shown while down
    const READ = String.raw`(() => {
      const seen = (el) => { if (!el || !el.isConnected) return false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
      const b = document.getElementById('m-lantern'), on = seen(b), r = on ? b.getBoundingClientRect() : null, W = innerWidth, H = innerHeight, over = [];
      if (r) for (const s of ['#hud-tl', '#hud-tr', '#hud-bl', '#hud-br', '#coop-spec', '#coop-chat', '#coop-hud', '#toasts', '#gain-host', '#coop-msg', '#m-btns .mb', '#m-gun', '#m-top', '#coop-qbtn']) for (const e of document.querySelectorAll(s)) {
        if (!seen(e)) continue; const q = e.getBoundingClientRect(), x = Math.min(r.right, q.right) - Math.max(r.left, q.left), y = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
        if (x > 1 && y > 1) over.push(s + ' ' + Math.round(x) + 'x' + Math.round(y)); }
      const fight = [...document.querySelectorAll('#m-btns .mb:not(.sys)')].filter((e) => seen(e) && getComputedStyle(e).pointerEvents !== 'none').map((e) => e.dataset.id || e.className.split(' ')[1] || 'ab');
      const sys = [...document.querySelectorAll('#m-btns .mb.sys')].filter(seen).length;
      const at = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return JSON.stringify({ on, box: r ? [r.left, r.top, r.width, r.height].map(Math.round) : null, inside: !!r && r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H, top: !!at && (at === b || b.contains(at)), over, fight, sys,
        st: G.game.state, cls: document.documentElement.className, scr: ((document.querySelector('#screen.on, .screen.on') || {}).className || ''),
        txt: b.textContent, spec: (document.getElementById('coop-spec') || {}).textContent || '', dead: G.player.dead, rev: G.player.revives });
    })()`;
    let first = true;
    for (const [W, H] of [[844, 390], [667, 375], [932, 430]]) {
      await g.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true }); await sleep(300); await g.eval('window.__mobile.layout(); 1');
      await down(2);
      await g.until('G.player.dead === true', 5000);
      if (first) { const r0 = JSON.parse(await g.eval(READ)); check(!r0.on, `${W}x${H}: in the first moment of the fall no button yet (a finger still on the screen from the fight)`); }
      await g.until("document.getElementById('m-lantern').classList.contains('on')", 4000).catch(() => {});
      await sleep(300);
      const r = JSON.parse(await g.eval(READ));
      if (SHOTS) await g.shot(path.join(SHOTS, `down_${W}x${H}.png`));
      check(r.on && r.inside && r.top && /灯火で復活/.test(r.txt) && /残り 2灯/.test(r.txt), `${W}x${H}: down with two lanterns: the button shows, on the screen and on top ${JSON.stringify([r.box, r.txt, r.st, r.cls, r.scr])}`);
      check(!r.over.length, `${W}x${H}: nothing of the HUD lies over it ${r.over.join(' | ')}`);
      check(!r.fight.length && r.sys >= 2, `${W}x${H}: the fighting buttons are put away, the system buttons stay (${r.fight.join(',')} / ${r.sys})`);
      check(!/対象をタップ/.test(r.spec), `${W}x${H}: the line at the top names no tap on a target "${r.spec}"`);
      if (first) {
        // a real finger on the button: up where it fell, a lantern spent
        const pos0 = await g.eval('JSON.stringify([G.player.pos.x, G.player.pos.z])');
        const c = await g.eval("(() => { const r = document.getElementById('m-lantern').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()");
        await g.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 5, x: c[0], y: c[1] }] });
        await sleep(250);
        await g.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await g.until('G.player.dead === false', 4000).catch(() => {});
        const st = JSON.parse(await g.eval('JSON.stringify({ dead: G.player.dead, rev: G.player.revives, pos: [G.player.pos.x, G.player.pos.z], btn: document.getElementById("m-lantern").classList.contains("on"), down: document.documentElement.classList.contains("m-down") })'));
        const p0 = JSON.parse(pos0);
        check(!st.dead && st.rev === 1 && Math.hypot(st.pos[0] - p0[0], st.pos[1] - p0[1]) < 1.5, `a tap on it gets the guest up where it fell, one lantern spent ${JSON.stringify(st)}`);
        await g.until("!document.getElementById('m-lantern').classList.contains('on') && !document.documentElement.classList.contains('m-down')", 3000).catch(() => {});
        check(await g.eval("!document.getElementById('m-lantern').classList.contains('on') && !document.documentElement.classList.contains('m-down') && [...document.querySelectorAll('#m-btns .mb[data-id=fire]')].every((e) => getComputedStyle(e).display !== 'none')"), 'standing again: the button gone, the fighting buttons back');
        await up();
        // down with none left: no button
        await down(0);
        await g.until('G.player.dead === true', 5000);
        await sleep(1700);
        check(await g.eval("!document.getElementById('m-lantern').classList.contains('on')"), 'down with no lantern left: no button');
        first = false;
      }
      await up();
    }
    const errs = h.errs.concat(g.errs);
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { if (h) await h.close(); if (g) await g.close(); ch.close(); srv.close(); }
  console.log(fails.length ? `\nMOBILE DOWN TEST FAILED (${fails.length})` : '\nMOBILE DOWN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
