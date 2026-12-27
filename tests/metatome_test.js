'use strict';
// 一の巻を持って出発 (js/meta.js, js/tome.js TM.lay): no card screen at the start; a 秘伝の書 falls in the lift chamber before you (after
// the first boon when that is bought too), picked up with the interact key, opened in the hands and chosen on; held in the room until then:
//  - with and without the first boon: the scroll laid inside the room, no :is(.pk-card, .nu-pk) screen of its own, the veil shut (walking at it: still
//    inside, the line about the scroll); looked at and the key pressed: the choice on the open scroll; a card taken: the veil opens, out;
//  - kept: taken up again before picking it up, the scroll lies there again (one); after choosing, none and nothing holds;
//  - a phone: the page marked for a tap (m-use), the prompt's action 拾う; the tap's key: the choice.
//   COOP_PORT=9950 [SHOTS=<folder>] node tests/metatome_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9950;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const SHOTS = process.env.SHOTS || '';
  const run = async (mobile) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${mobile ? 'mobile=1' : 'pc=1'}`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    await p.eval('G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume(0); 1');
    await p.eval(`window.AT = {
      inRoom: () => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx, R.fy + 0.05, (R.zF + R.zB) / 2); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; return 1; },
      key: (c, on) => { G.input.keys[c] = on; if (on) G.input.pressed[c] = true; return 1; },
      st: () => { const P = G.player, g = G.game, T = G.Tome, t = T.list[0]; return { held: !!G.Arrival.held(), say: (G.Arrival.held() || {}).say || '', out: !!g.run.arrOut, inside: G.Arrival.inside(P.pos), state: g.state,
        pk: !!document.querySelector('#screens :is(.pk-card, .nu-pk)'), tomeScr: !!document.querySelector('#screens :is(.pk-wrap.tome .pk-card, .nu-page.tome .nu-pk)'), n: T.pending(), landed: !!(t && t.landed), tIn: t ? G.Arrival.inside(t.pos) : null,
        d: t ? +Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z).toFixed(2) : null, mt: g.run.metaTome, perks: G.Classes.perksOf(P).length, reading: !!T.reading }; },
      // stand a step from the scroll, looking at it (kept each frame)
      look: () => { const t = G.Tome.list[0], P = G.player; clearInterval(window._lk); window._lk = setInterval(() => { if (!t || t.gone) return clearInterval(window._lk);
        const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, cam = G.camera.position; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(t.pos.y + 0.12 - cam.y, Math.hypot(dx, dz)); }, 10);
        P.pos.set(t.pos.x, P.pos.y, t.pos.z + 1.3); P.vel.set(0, 0, 0); return 1; },
    };
    if (!G.ui._mtLog) { G.ui._mtLog = 1; const t0 = G.ui.toastSmall, s0 = G.ui.showInteract; G.ui.toastSmall = function (t) { (AT.log = AT.log || []).push(String(t)); return t0.apply(this, arguments); };
      G.ui.showInteract = function (o) { if (o) AT.last = { name: o.name, action: o.action }; return s0.apply(this, arguments); }; }
    1`);
    const st = () => ev('return AT.st();');
    const start = async (boon) => {
      await p.eval(`(() => { const b = G.Meta.data().buy; b.boon = ${boon ? 1 : 0}; b.perk1 = 1; G.Classes.remember('soldier'); return 1; })()`);
      await p.eval("(() => { const R = G.Run, ff = R.fieldsFor; R.fieldsFor = function () { const r = ff.apply(this, arguments); R.fieldsFor = ff; if (Array.isArray(r) && r.length) r[0] = 'halls'; return r; }; return 1; })()");
      await p.eval("window.ABYSS_NOARR = 0; G.save.data.settings.askTutorial = false; G.game.slot = 3; G.game.startRun({ id: 'hard', lv: 0 }, 0); 1");
      await p.until('!!G.game.run && !!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
      await p.running();
      await p.eval("clearInterval(window._keep); window._keep = setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); 1");
      await sleep(400);
      if (boon) {
        const up = await p.until("G.game.state === 'buff' && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')", 15000).then(() => true).catch(() => false);
        const pre = await st();
        check(up && pre.n === 0 && /加護/.test(pre.say), `the first boon first, no scroll yet (${JSON.stringify(pre)})`);
        await p.eval("document.querySelector('#screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card)').click(); document.querySelector('#screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card)').click(); { const b = document.querySelector('#screens :is(.pick-go, .nu-pickgo)'); if (b) b.click(); } 1");
        await p.until('G.game.run.metaBoon === 2', 5000).catch(() => {});
        await p.eval("if (G.game.state === 'buff') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
      }
    };
    const laidOk = async (tag) => {
      const ok = await p.until('G.Tome.pending() === 1 && G.Tome.list[0].landed', 15000).then(() => true).catch(() => false);
      await p.gameFor(0.6);
      const A = await st();
      check(ok && A.tIn && !A.pk && A.state === 'playing' && A.held && /秘伝を選ぶ/.test(A.say) && A.mt === 1 && A.d < 5, `${tag}: a 秘伝の書 laid in the room ${A.d} m before you, no card screen, held (${JSON.stringify(A)})`);
      return A;
    };
    const pickAndChoose = async (tag, viaButton) => {
      await p.eval('AT.look()'); await p.gameFor(0.4);
      const pr = await ev('return AT.last || null;');
      if (viaButton) {
        // (a phone picks up what is tapped: the scroll looked at, the page marked m-use and the prompt's action 拾う - mobile.js tapTarget)
        const mu = await p.eval("document.documentElement.classList.contains('m-use')");
        check(mu && pr && pr.action === '拾う', `${tag}: the phone's prompt to tap it, 拾う (${JSON.stringify({ mu, pr })})`);
      } else check(pr && /秘伝の書/.test(pr.name) && pr.action === '拾う', `${tag}: looked at, the prompt (${JSON.stringify(pr)})`);
      if (SHOTS && !viaButton) await p.shot(path.join(SHOTS, `${tag}_look.png`));
      await p.eval("AT.key('KeyE', true)"); await p.gameFor(0.15); await p.eval("AT.key('KeyE', false)");
      const up = await p.until("!!document.querySelector('#screens :is(.pk-wrap.tome .pk-card, .nu-page.tome .nu-pk)')", 8000).then(() => true).catch(() => false);
      await p.gameFor(0.8);
      if (SHOTS) await p.shot(path.join(SHOTS, `${tag}_open${viaButton ? '_m' : ''}.png`));
      const B = await st();
      check(up && B.reading && B.held, `${tag}: picked up, the 一の巻 on the open scroll (${JSON.stringify(B)})`);
      await p.eval("clearInterval(window._lk); document.querySelector('#screens :is(.pk-card, .nu-pk)').click(); document.querySelector('#screens :is(.pk-card, .nu-pk)').click(); { const b = document.querySelector('#screens :is(.pick-go, .nu-pickgo)'); if (b) b.click(); } 1");
      const took = await p.until('G.Classes.perksOf(G.player).length === 1 && G.game.run.metaTome === 2 && !G.Tome.reading', 6000).then(() => true).catch(() => false);
      await p.eval("if (G.game.state === 'buff') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
      await p.gameFor(1.5);
      const C = await st();
      check(took && !C.held && C.n === 0, `${tag}: chosen, nothing holds, no scroll left (${JSON.stringify(C)})`);
    };
    const walkOut = async (tag) => {
      await p.eval('AT.inRoom(); window._hold = setInterval(() => { G.input.keys.KeyW = true; G.player.yaw = 0; }, 10); 1');
      await p.gameFor(3.5);
      await p.eval('clearInterval(window._hold); G.input.keys.KeyW = false; 1');
      return st();
    };
    try {
      if (!mobile) {
        for (const boon of [true, false]) {
          const tag = boon ? 'boon' : 'noboon';
          await start(boon);
          await laidOk(tag);
          if (SHOTS && boon) { await p.eval('AT.inRoom()'); await p.frames(8); await p.shot(path.join(SHOTS, 'laid.png')); }
          const W = await walkOut(tag);
          check(W.inside && !W.out && /秘伝を選ぶ/.test((await p.eval('(AT.log || []).join("|")'))), `${tag}: walking at the veil before choosing: still inside, told (${JSON.stringify(W)})`);
          await pickAndChoose(tag);
          const O = await walkOut(tag);
          check(O.out && !O.inside, `${tag}: then out (${JSON.stringify(O)})`);
          await p.eval('clearInterval(window._keep); G.game.clearRun(3); 1');
        }
        // ---- kept: taken up again before picking it up; and after choosing
        await start(false);
        await laidOk('kept');
        await p.eval('G.MidSave.tick(); G.game.state = "title"; G.game.continueRun(3); 1');
        await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning && !G.game._warming', 30000);
        await p.running();
        await p.eval("if (G.game.state === 'title') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
        await sleep(800);
        await laidOk('taken up again');
        await p.gameFor(2);
        check((await st()).n === 1, 'taken up again: one scroll, not two');
        await pickAndChoose('kept');
        await p.eval('G.MidSave.tick(); G.game.state = "title"; G.game.continueRun(3); 1');
        await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning && !G.game._warming', 30000);
        await p.running();
        await p.eval("if (G.game.state === 'title') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
        await sleep(800); await p.gameFor(3);
        const K = await st();
        check(K.n === 0 && !K.held && !K.pk && K.perks === 1 && K.mt === 2, `taken up again after choosing: no scroll, nothing holds, one 秘伝 (${JSON.stringify(K)})`);
        await p.eval('clearInterval(window._keep); G.game.clearRun(3); 1');
      } else {
        await start(false);
        await laidOk('mobile');
        await pickAndChoose('mobile', true);
        await p.eval('clearInterval(window._keep); G.game.clearRun(3); 1');
      }
      const errs = p.errs || [];
      check(!errs.length, `${mobile ? 'phone' : 'pc'}: no errors on the page ` + errs.slice(0, 2).join(' | ').slice(0, 300));
    } finally { try { await p.close(); } catch (e) { /* */ } }
  };
  try {
    if (process.env.ONLY !== 'mobile') await run(false);
    if (process.env.ONLY !== 'pc') await run(true);
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\n${fails.length} failed` : '\nall ok');
  process.exit(fails.length ? 1 : 0);
})();
