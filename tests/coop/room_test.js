'use strict';
// The guest walks up to everything in every room and uses it (shop, shrine, anvil, cauldron, casino, bank, auction, barracks, altar, the training hall's stele, events): menus open over a running world.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9961;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();   // (the page's boot first: a busy machine can take long over it, and the room is joined meanwhile)
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; G.game.run.coins = 99999; 1');
    await sleep(1000);
    const kinds = ['shop', 'event', 'shrine', 'forge', 'alchemy', 'casino', 'bank', 'auction', 'merc', 'offering', 'dojo', 'arsenal'];
    let n = 2, used = 0;
    const errs = () => h.errs.length + g.errs.length;
    for (const kind of kinds) {
      await g.eval('G.Coop.fpOk = undefined; 1');
      await h.eval(`G.game.area = ${n - 1}; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${n}, '${kind}'); 1`);
      await g.until(`G.game.area === ${n} && G.game.stage === '${kind}' && G.Coop.fpOk !== undefined`, 25000);
      await sleep(400);
      const b = errs();
      const count = await g.eval('G.world.interactables.length');
      for (let i = 0; i < Math.min(count, 12); i++) {
        await g.eval(`(() => { const P = G.player, it = G.world.interactables[${i}]; if (!it || !it.pos) return; G.ui.clearScreen(); G.game.state = 'playing'; const a = i2 => 0; P.pos.set(it.pos.x + 1.6, Math.max(P.pos.y, it.pos.y - 1), it.pos.z); P.vel.set(0, 0, 0); P.yaw = Math.PI / 2; P.pitch = 0; })(); 1`.replace('const a = i2 => 0; ', ''));
        await sleep(120);
        await g.eval(`(() => { const P = G.player, it = G.world.interactables[${i}]; if (!it || !it.pos) return; const o = G.camera.position, dx = it.pos.x - o.x, dy = it.pos.y - o.y, dz = it.pos.z - o.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); })(); 1`);
        await sleep(120);
        await g.eval(`G.input.pressed[G.BIND.interact[0]] = true; 1`);
        await sleep(350);
        const r = await g.eval(`(() => { const c = [...document.querySelectorAll('#screens .choice, #screens :is(.card, .nu-card)')].filter((e) => !e.classList.contains('disabled')); if (c.length) { c[0].click(); if (c[0].classList.contains('on')) c[0].click(); return 1; } return 0; })()`);
        used += r;
        await sleep(200);
        await g.eval(`(() => { const b = document.querySelector('#screens #c-cancel, #screens #pw-close, #screens #alch-close'); if (b) b.click(); if (G.InvUI.isOpen()) G.InvUI.close(); })(); 1`);
        await sleep(100);
      }
      if (kind === 'casino') { // its machines (casino.js): walked up to from the front, looked at, pressed; the other side sees them turn
        for (const k of ['slot', 'table', 'lot']) {
          const near = "G.world.casino.list.find((m) => m.kind === '" + k + "')";
          await g.eval(`(() => { const P = G.player, m = ${near}, d = m.kind === 'slot' ? 1.5 : 2.2; G.ui.clearScreen(); G.game.state = 'playing'; P.pos.set(m.x + Math.sin(m.ry) * d, 0.05, m.z + Math.cos(m.ry) * d); P.vel.set(0, 0, 0); })(); 1`);
          await sleep(250);
          await g.eval(`(() => { const P = G.player, m = ${near}, o = G.camera.position, dx = m.at.x - o.x, dy = m.at.y - o.y, dz = m.at.z - o.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); })(); 1`);
          await sleep(250);
          await g.eval(`G.input.pressed[G.BIND.interact[0]] = true; 1`);
          const on = await g.until(`!!${near}.play`, 3000).then(() => true, () => false), seen = on && await h.until(`!!${near}.play`, 3000).then(() => true, () => false);
          await g.until(`!${near}.play`, 9000).catch(() => {}); await sleep(200);
          check(on && seen, `casino: the ${k} turns for the guest (${on}) and is seen by the host (${seen})`);
        }
        await g.eval('G.enemies.clear(); 1'); await h.eval('G.enemies.clear(); 1');
      }
      check(errs() === b, `${kind}: ${count} things used, no errors` + (errs() > b ? ' ' + h.errs.concat(g.errs).slice(-2).join(' | ').slice(0, 420) : ''));
      await g.eval(`G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      n = n + 1 >= 6 ? n + 3 : n + 1;
      if (n > 19) n = 2;
    }
    console.log('menus answered', used);
    check(await g.eval('!document.getElementById("fatal") || document.getElementById("fatal").classList.contains("hidden")'), 'no error box on the guest');
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nROOM TEST FAILED (${fails.length})` : '\nROOM TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
