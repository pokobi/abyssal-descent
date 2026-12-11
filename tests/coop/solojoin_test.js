'use strict';
// A solo run of the host's own, kept in a slot, that a friend comes into (from its next area on): while they share it, no save midway
// through an area made for two is written - only each area's entrance; no put-aside button in the pause menu, its leave button saying the
// run stays; the host leaving keeps the run and pays no 功績 then; gone on with alone from the title it starts at that area's entrance, an
// area for one, and its 功績 is paid once at its end.
// Players of their own in one browser (?fid=), on the local test line (cdp.js). Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8867, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rc = () => Array.from({ length: 8 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.card = (c) => { const e = document.querySelector('.fr-card[data-c="' + c + '"]'); return e ? e.textContent.replace(/\\s+/g, ' ') : ''; }; 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const pages = [];
  const open = async (fid) => {
    const p = await ch.page(`${ORIGIN}/index.html?hall=1&pc=1&fid=${fid}`); pages.push(p);
    await p.until(`window.G && G.Coop && G.Lobby && G.Lobby.active && CoopNet.station.state === 'up' && CoopNet.station.id === '${fid}'`, 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  const D = rc(), E = rc();
  try {
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { const nm = { '${D}': 'ダイ', '${E}': 'エン' };
      for (const k in nm) localStorage.setItem('abyss_coop_name@' + k, nm[k]);
      const f = (me, o, n) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify({ code: me, list: [{ c: o, n, st: 'ok', at: 1 }], pol: 'open', recent: [], block: [] }));
      f('${D}', '${E}', 'エン'); f('${E}', '${D}', 'ダイ');
      for (const k of Object.keys(localStorage)) if (/^abyss_run_v1/.test(k)) localStorage.removeItem(k); return 1; })()`);
    await seed.close();
    const d = await open(D), e = await open(E);
    // D's run alone, kept in slot 1
    await d.eval("G.Lobby.closeUI && G.Lobby.closeUI(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await d.running(null, 90000); await d.eval('G.game.dev = { god: true, speed: 1 }; play()');
    // (dev: a developer's run is not kept; god is a key of it the save looks at only through run.dev, set from the menu - checked below)
    check(await d.eval('!G.Coop.live && G.game.slot === 1 && !!G.game.loadRun(1) && !G.game.run.dev'), 'D on a run alone, kept in slot 1');
    await d.eval('G.MidSave.tick(); 1');
    check(await d.eval('!!(G.game.loadRun(1) || {}).mid'), 'alone, the save midway through an area is written');
    // E comes in at the next area
    await e.eval("G.Lobby.open('bell'); 1");
    await e.until(`/ラン中/.test(card('${D}'))`, 30000).catch(() => {});
    await e.eval(`document.querySelector('.fr-card[data-c="${D}"] [data-go]').click(); 1`);
    await e.until('!!G.Coop.lateInfo && G.Coop._inRoom', 40000).catch(() => {});
    await e.eval('play(); G.Coop.lateEnter(); 1');
    await e.until('G.Coop.lateInfo && G.Coop.lateInfo.w', 20000).catch(() => {});
    await d.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.game.enterArea(2, 'combat'); 1");
    await e.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
    await e.running(null, 90000); await d.running(null, 60000);
    const sh = await J(d, 'const s = G.game.loadRun(1) || {}; return { live: G.Coop.live, n: G.Coop.players.size, area: s.area, mid: !!s.mid, tot: G.game.objective && G.game.objective.total, pc: G.Coop._pcUsed };');
    check(sh.live && sh.n === 2 && sh.area === 2 && !sh.mid, 'shared from area 2: its entrance is saved, nothing midway ' + JSON.stringify(sh));
    await d.eval('play(); G.MidSave.tick(); 1');
    await sleep(3500);
    check(await d.eval('!(G.game.loadRun(1) || {}).mid && G.MidSave.canSave() === false'), 'no save midway through the shared area (nor by the clock)');
    // the pause menu: no put-aside, its leave button saying the run stays
    await d.eval('G.ui.pause(); 1');
    await sleep(300);
    const pz = await J(d, "const q = document.querySelector('#p-quit'); return { susp: !!document.querySelector('#p-susp'), quit: q ? q.textContent : '' };");
    check(!pz.susp && /抜ける/.test(pz.quit), 'the pause menu: no 中断して降下口へ, a leave button ' + JSON.stringify(pz));
    await d.eval("document.querySelector('#p-quit').click(); 1");
    await sleep(300);
    const ask = await d.eval("document.querySelector('#screens').textContent");
    check(/自分のランは続きから/.test(ask), 'leaving asks, and says the run stays: ' + ask.replace(/\s+/g, ' ').slice(0, 80));
    const got0 = await d.eval('G.Meta.data().got');
    await d.eval("window.__old = 1; G.Coop.quit(); 1");
    await d.until('!window.__old && window.G && G.game && G.Lobby', 120000);
    await d.booted(); await d.eval(PREP);
    await sleep(1500);
    const after = await J(d, 'const s = G.game.loadRun(1) || {}; return { got: G.Meta.data().got, area: s.area, mid: !!s.mid };');
    check(after.got === got0 && after.area === 2 && !after.mid, `left: the run kept at area 2's entrance, no 功績 paid yet (${got0} -> ${after.got}) ` + JSON.stringify(after));
    // gone on with alone (from the title's 続きから, as the hall's lift does: continueRun)
    await d.eval("G.Lobby.active && G.Lobby.closeUI && G.Lobby.closeUI(); G.game.continueRun(1); 1");
    await d.running(null, 90000); await d.eval('play()');
    await sleep(1200);
    const so = await J(d, "return { live: G.Coop.live, area: G.game.area, x: G.Coop.foeExtra ? G.Coop.foeExtra() : 0, tot: G.game.objective && G.game.objective.total, hold: !!(G.MidSave.hold && G.MidSave.hold()), toast: document.getElementById('toasts').textContent, st: CoopNet.station.state };");
    check(!so.live && so.area === 2 && /入口から再開/.test(so.toast), 'gone on with alone: from area 2\'s entrance ' + JSON.stringify(so).slice(0, 300));
    check(!so.x && !so.hold && (!(sh.tot > 0) || !(so.tot > 0) || so.tot <= sh.tot), `an area for one (foes ${sh.tot} shared -> ${so.tot} alone), its saves written again`);
    await d.until("CoopNet.station.state === 'up'", 30000).catch(() => {});
    check(await d.eval("CoopNet.station.state === 'up'"), 'and its station up (friends can see it and come in)');
    // its end: 功績 once
    await d.eval("G.game.dev = { god: false, speed: 1 }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await d.until('G.game.run && G.game.run.metaPaid', 20000).catch(() => {});
    await sleep(1500);
    const end = await J(d, 'return { got: G.Meta.data().got, last: G.Meta.last ? G.Meta.last.total : null, paid: G.game.run && G.game.run.metaPaid };');
    check(end.paid && end.got - got0 === end.last, `its end pays 功績 once (${got0} -> ${end.got}, the award ${end.last})`);
    const errs = [];
    for (const p of pages) { const es = p.errs.filter((t) => !/peerjs|cdn\.jsdelivr|favicon/i.test(t)); if (es.length) errs.push(es.slice(0, 3).join(' | ')); }
    check(!errs.length, 'no errors on the pages ' + errs.join(' / ').slice(0, 600));
  } catch (err) { console.error(err); fails.push(String(err.message || err)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSOLOJOIN TEST FAILED (${fails.length})` : '\nSOLOJOIN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
