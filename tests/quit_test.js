'use strict';
// Esc and ゲーム終了 (game.js GM.quitGame, ui.js UI.quitScreen, lobby.js / hallui.js the hall's pause menu, input.js the keyboard lock):
//  - the title screen has ゲーム終了; in a plain tab (a page cannot close it) it leaves the closing screen standing, the sound stopped;
//    戻る and Esc go back to the title
//  - the hall's pause menu has ゲーム終了 under タイトルへ, in the same line drawing as the rest; its 戻る comes back to the pause menu
//  - Esc in play (the pointer held) opens the pause menu; with the bag open Esc closes the bag and the game goes on
// Headless Chrome has no fullscreen nor keyboard lock: the browser's own side (a tap of Esc kept in fullscreen) is not seen here.
// Shot (QUIT_OUT, else E:/dev-work/abyssal-descent/out/quit): the closing screen.
//   COOP_PORT=n node tests/quit_test.js   (the browser on n+1)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9871;
const OUT = process.env.QUIT_OUT || 'E:/dev-work/abyssal-descent/out/quit';

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) { /* the shot is skipped below */ }
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    const esc = () => p.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true })); 1");
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1");

    // ---- the title screen ----
    check(await J("return !!document.querySelector('#screens #t-quit') && /ゲーム終了/.test(document.querySelector('#t-quit').textContent);"), 'the title screen has ゲーム終了');
    await p.eval("document.querySelector('#t-quit').click(); 1");
    await sleep(700);
    const q1 = await J("const s = document.querySelector('#screens .nm-quit'); return { on: !!s, text: s ? s.textContent : '', back: !!document.querySelector('#q-back') };");
    check(q1.on && /ゲーム終了/.test(q1.text) && /タブを閉じれば終了/.test(q1.text) && q1.back, 'in a plain tab the closing screen stands (' + q1.text.replace(/\s+/g, ' ').trim() + ')');
    try { await sleep(600); await p.frames(4); await p.shot(path.join(OUT, 'quit_screen.png')); console.log('     shot quit_screen.png'); } catch (e) { console.log('     (no shot: ' + e.message + ')'); }
    await p.eval("document.querySelector('#q-back').click(); 1");
    await sleep(500);
    check(await J("return !!document.querySelector('#screens #t-enter') && !document.querySelector('#screens .nm-quit');"), '戻る goes back to the title');
    await p.eval("document.querySelector('#t-quit').click(); 1");
    await sleep(700);
    await esc(); await sleep(500);
    check(await J("return !!document.querySelector('#screens #t-enter');"), 'Esc on the closing screen goes back to the title');

    // ---- the hall's pause menu ----
    await p.eval("G.Classes.remember('soldier'); G.ui.clearScreen(); G.Lobby.enter(); 1");
    await p.until('!!(G.Lobby && G.Lobby.active) && !!G.world', 60000); await sleep(1500);
    await p.eval("G.game.state = 'paused'; G.ui.pause(); 1");
    await sleep(400);
    const pz = await J("const b = document.querySelector('#p-exit'), q = document.querySelector('#p-quit'); return { on: !!b, after: !!(b && q && q.nextElementSibling === b), ic: !!(b && b.querySelector('.nu-lamp') && !b.querySelector('.gx')), text: b ? b.textContent.trim() : '', quit: q ? q.textContent.trim() : '' };");
    check(pz.on && pz.after && /ゲーム終了/.test(pz.text), 'the hall\'s pause menu has ゲーム終了 under ' + pz.quit);
    check(pz.ic && !/🚪/.test(pz.text), 'its button is words alone, as the rest');
    await p.eval("document.querySelector('#p-exit').click(); 1");
    await sleep(700);
    check(await J("return !!document.querySelector('#screens .nm-quit');"), 'from the hall the closing screen stands');
    await p.eval("document.querySelector('#q-back').click(); 1");
    await sleep(500);
    check(await J("return !!document.querySelector('#screens #p-resume') && !!document.querySelector('#p-exit');"), '戻る comes back to the pause menu');
    await p.eval("G.game.resume(); 1"); await sleep(300);

    // ---- Esc in a run ----
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !G.game.run.lobby && !!G.world', 60000); await sleep(800);
    await p.running(null, 90000);
    await sleep(500);
    // (no pointer lock headless: held as if it were)
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.input.locked = true; 1");
    await esc(); await sleep(400);
    check(await J("return G.game.state === 'paused' && !!document.querySelector('#screens #p-resume');"), 'Esc in play opens the pause menu (' + (await J('return G.game.state;')) + ')');
    check(!(await J("return !!document.querySelector('#p-exit');")), 'a run\'s pause menu has no ゲーム終了');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.input.locked = true; G.InvUI.open(null); 1");
    await sleep(500);
    await esc(); await sleep(500);
    check(await J("return !G.InvUI.isOpen() && G.game.state === 'playing';"), 'with the bag open Esc closes the bag, the game goes on (' + (await J('return G.game.state;')) + ')');
  } catch (e) { check(false, 'threw: ' + (e && e.stack || e)); }
  console.log(fails.length ? `QUIT TEST FAILED (${fails.length})` : 'QUIT TEST PASSED');
  try { ch.close(); } catch (e) { /* ignore */ }
  try { srv.close(); } catch (e) { /* ignore */ }
  process.exit(fails.length ? 1 : 0);
})();
