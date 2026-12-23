'use strict';
// Small things of the hall, the codex, the records, the save and the start that say or do what they should (found by reading, 2026-12-24):
//   1  a record's line names the extra's own level; the class's deepest area is the one reached, as the whole game's
//   2  a reset of the settings alone keeps the run to go on with, the difficulty and the class chosen; one of the progress takes the hall's kits too
//   3  a save that cannot be read is put aside, not written over; a write the browser refuses is said once
//   4  a key still held from the fall burns no lantern
//   5  the codex: where a field comes names the extra once it is open, without a reload; Esc leaves it from the search box
//   6  Esc on the merit table takes the pointer back (escCloseT); the rack and the status sheet show the keys as they are bound
//   7  a phone turned upright with the bag open: the bag closed, the game stopped; 初期配置 leaves the menus' size
//   8  a start without WebGL says so
// Run alone, muted, on its own port: COOP_PORT=9915 node tests/hallfix_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9915, URL0 = `http://127.0.0.1:${PORT}/index.html`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what, v) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (v === undefined ? '' : ' | ' + JSON.stringify(v))); if (!ok) fails.push(what); };
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const MUTE = "G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1";
  try {
    const p = await ch.page(URL0 + '?pc=1');
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval(MUTE); await p.eval('G.game.debug = true; 1');

    // 1
    const sl = await J(p, `const K = 'abyss_run_v1', w = localStorage.getItem(K); localStorage.setItem(K, JSON.stringify({ v: 1, t: Date.now(), area: 5, cls: 'soldier', seed: 1, run: { diff: { id: 'extra', lv: 2 } } }));
      const t = G.ui.slotText(1).label, want = G.Run.label({ id: 'extra', lv: 2 }); if (w === null) localStorage.removeItem(K); else localStorage.setItem(K, w); return { t, want, plain: G.Run.DIFFS.extra.name };`);
    check(sl.t.includes(sl.want), '1 a record of the extra is named by its level', sl);
    const rc = await J(p, `const g = G.game, R = G.save.data.records, was = [g.run, g.area, G.player.cls]; delete R.byClass; R.bestArea = 0; g.run = { kills: 0, coinsTotal: 0, startT: 0, lobby: false }; g.area = 6; G.player.cls = 'blade'; const nr = g.recordRun();
      [g.run, g.area, G.player.cls] = was; return { nr, all: R.bestArea, cls: R.byClass && R.byClass.blade && R.byClass.blade.bestArea, others: Object.keys(R.byClass || {}).length };`);
    check(rc.nr && rc.all === 6 && rc.cls === 6 && rc.others === 1, '1 the class\'s deepest area is the one reached', rc);

    // 2
    const rs = await J(p, `const S = G.save, s = S.data.settings; const keep = JSON.stringify(S.data);
      Object.assign(s, { hallSlot: 2, hallDiff: { id: 'hard', lv: 0 }, lastClass: 'heavy', sens: 2.2, keys: { jump: ['KeyP', null] } }); localStorage.setItem('abyss_hallkit_v1', '{"soldier":{"rev":1}}');
      S.reset('settings'); const a = Object.assign({}, S.data.settings), k1 = localStorage.getItem('abyss_hallkit_v1');
      S.reset('progress'); const k2 = localStorage.getItem('abyss_hallkit_v1');
      Object.assign(S.data.settings, { hallSlot: 2, lastClass: 'heavy' }); S.reset('all'); const b = S.data.settings;
      const r = { slot: a.hallSlot, diff: a.hallDiff, cls: a.lastClass, sens: a.sens, keys: a.keys || null, k1: !!k1, k2, all: [b.hallSlot || 0, b.lastClass || null] };
      S.data = JSON.parse(keep); S._wipe = true; S.write(); S._wipe = false; return r;`);
    check(rs.slot === 2 && rs.diff && rs.diff.id === 'hard' && rs.cls === 'heavy' && rs.sens === 1 && !rs.keys, '2 the settings alone: what one goes on with stays, the rest is new', rs);
    check(rs.k1 && rs.k2 === null && !rs.all[0] && !rs.all[1], '2 the progress takes the hall\'s kits; all of it takes everything');

    // 3
    const bd = await J(p, `const K = 'abyssal_descent_save_v1', w = localStorage.getItem(K), S = G.save, d0 = S.data; localStorage.setItem(K, '{"records":{"runs":7'); S.load(); const bad = localStorage.getItem(K + '_bad'), n = S.data.records.runs; S.write(); const now = JSON.parse(localStorage.getItem(K)).records.runs;
      localStorage.setItem(K, '5'); S.load(); const num = localStorage.getItem(K + '_bad'); localStorage.removeItem(K + '_bad'); localStorage.setItem(K, w); S.data = d0; return { bad, n, now, num };`);
    check(bd.bad === '{"records":{"runs":7' && bd.n === 0 && bd.now === 0 && bd.num === '5', '3 a save that cannot be read is put aside', bd);
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(600); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await p.frames(4);
    const fl = await J(p, `const o = Storage.prototype.setItem, T = G.ui.toast, seen = []; G.ui.toast = (t) => { seen.push(t); }; Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
      try { G.game.state = 'playing'; G.save.write(); G.save.write(); } finally { Storage.prototype.setItem = o; G.ui.toast = T; } return seen;`);
    check(fl.length === 1 && /保存に失敗/.test(fl[0]), '3 a refused write is said once', fl);

    // 4
    const rv = await J(p, `window.__rv = 0; G.game.state = 'dead'; G.ui.revivePrompt(1, '', () => { window.__rv++; }, () => {}); const k = (r) => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', repeat: r, bubbles: true, cancelable: true }));
      k(true); k(true); const held = window.__rv; k(false); const fresh = window.__rv; G.ui.clearScreen(); G.game.state = 'playing'; return { held, fresh };`);
    check(rv.held === 0 && rv.fresh === 1, '4 a key still held burns no lantern, a new press does', rv);

    // 5
    const where = `G.codex.open(() => { window.__left = 1; }); const g = [...document.querySelectorAll('.cx-tab')].find((e) => e.dataset.t === 'stage'); if (g) g.click(); else { for (const gr of [...document.querySelectorAll('.cx-grp')].map((e) => e.dataset.g)) { document.querySelector('.cx-grp[data-g="' + gr + '"]').click(); const t = document.querySelector('.cx-tab[data-t=stage]'); if (t) { t.click(); break; } } }
      const it = document.querySelector('#cx-grid .cx-item:not(.unk):not(.locked)'); const L = [...document.querySelectorAll('#cx-grid .cx-item')]; let txt = ''; for (const e of L) { e.click(); txt += document.getElementById('cx-detail').textContent; } return { n: L.length, extra: /エクストラ/.test(txt), hard: /ハード/.test(txt) };`;
    await p.eval("(() => { const d = G.save.data; d.records.clears = {}; for (const k in G.Tex.BIOMES) d.codex.items['stage_' + k] = 1; G.game.state = 'modal'; return 1; })()");
    const w0 = await J(p, where); await p.eval("G.save.data.records.clears = { hard: 1 }; 1"); const w1 = await J(p, where);
    check(w0.n > 5 && w0.hard && !w0.extra && w1.extra, '5 where a field comes: the extra named once it is open', [w0, w1]);
    const es = await J(p, `window.__left = 0; const q = document.getElementById('cx-q'); q.focus(); const k = (o) => q.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }, o)));
      k({ isComposing: true }); const c = window.__left; k({}); return { composing: c, left: window.__left };`);
    check(es.composing === 0 && es.left === 1, '5 Esc leaves the codex from the search box, not while a word is composed', es);

    // 6
    const mt = await J(p, `G.game.state = 'modal'; G.game.escCloseT = 0; window.__mb = 0; G.Meta.openTable(() => { window.__mb = 1; }); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true })); return { back: window.__mb, t: performance.now() - (G.game.escCloseT || 0) };`);
    check(mt.back === 1 && mt.t < 1000, '6 Esc on the merit table: back, and the pointer to be taken again', mt);
    const ar = await J(p, `const S = G.save.data.settings, k0 = S.keys; S.keys = Object.assign({}, k0, { w1: ['KeyP', null], w3: ['KeyO', null] }); G.input.applyBinds(); G.Armory.open(() => {}); const r = [...document.querySelectorAll('.ar-now .ar-grp')][0], t = [...r.querySelectorAll('kbd')].map((e) => e.textContent); if (k0) S.keys = k0; else delete S.keys; G.input.applyBinds(); G.ui.clearScreen(); return t;`);
    check(ar.join() === 'P,2,O', '6 the rack: the weapons\' keys as bound', ar);
    const it = await J(p, `const S = G.save.data.settings, k0 = S.keys, P = G.player, n0 = Object.assign({}, P.grenades); const g = Object.keys(P.grenades)[0] || 'g_frag'; P.grenades[g] = 2; S.keys = Object.assign({}, k0, { grenade: ['KeyP', null] }); G.input.applyBinds(); const d = document.createElement('div'); d.innerHTML = G.ui.statusHTML(false); const t = [...d.querySelectorAll('.igrid .sub')].map((e) => e.textContent.trim()); P.grenades = n0; if (k0) S.keys = k0; else delete S.keys; G.input.applyBinds(); return t;`);
    check(it.some((t) => /P$/.test(t)) && !it.some((t) => /G$/.test(t)), '6 the status sheet: the throwables\' key as bound', it);
    await p.close();

    // 7
    const m = await ch.page(URL0 + '?mobile=1');
    await m.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const size = (w, h) => m.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
    await size(844, 390);
    await m.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000); await m.booted(); await m.eval(MUTE);
    await m.eval("document.getElementById('t-enter').click(); 1"); await sleep(1500);
    await m.until("G.game.state === 'playing'", 20000);
    await m.eval('G.InvUI.open(null); 1'); await sleep(500);
    const b0 = await J(m, 'return { st: G.game.state, open: G.InvUI.isOpen() };');
    await size(390, 844); await sleep(1500);
    const b1 = await J(m, "return { st: G.game.state, open: G.InvUI.isOpen(), rot: document.getElementById('m-rotate').classList.contains('on') };");
    check(b0.st === 'inv' && b0.open && b1.rot && !b1.open && b1.st === 'paused', '7 upright with the bag open: closed, and the game stopped', [b0, b1]);
    await size(844, 390); await sleep(800);
    const ed = await J(m, `const S = G.save.data.settings; S.mMenu = 1.3; S.mBtnK = 1.2; G.ui.settings(() => {}); document.getElementById('m-layout').click(); document.getElementById('me-reset').click(); const r = { menu: S.mMenu, k: S.mBtnK === undefined }; document.getElementById('me-done').click(); S.mMenu = undefined; G.save.write(); return r;`);
    check(ed.menu === 1.3 && ed.k, '7 初期配置 puts the buttons back and leaves the menus\' size', ed);
    await m.close();

    // 8
    const x = await ch.page('about:blank');
    await x.send('Page.addScriptToEvaluateOnNewDocument', { source: "HTMLCanvasElement.prototype.getContext = (function (g) { return function (t) { return /webgl/.test(t) ? null : g.apply(this, arguments); }; })(HTMLCanvasElement.prototype.getContext);" });
    await x.send('Page.navigate', { url: URL0 + '?pc=1' });
    await x.until("/WebGL/.test((document.getElementById('ld-text') || {}).textContent || '')", 40000).catch(() => {});
    const gl = await x.eval("(document.getElementById('ld-text') || {}).textContent || ''");
    check(/WebGLを使えません/.test(gl), '8 a start without WebGL says so', gl);
    await x.close();
  } catch (e) { console.error(e); fails.push(String((e && e.message) || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} FAILED:\n- ` + fails.join('\n- ') : '\nall ok');
  process.exit(fails.length ? 1 : 0);
})();
