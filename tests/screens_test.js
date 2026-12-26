'use strict';
// The screens first shown in the middle of play are drawn once, unseen, by the warm-ups, so that their first real showing does not
// wait while the browser makes what draws them (Chrome makes the GPU's ways of drawing a kind of 2D drawing - a gradient, a mask,
// a blend, text in a face - the first time a page uses them: 0.2 - 1 s on the first boon screen, 秘伝 or Tab screen without this).
// What is looked at, in a browser of its own (nothing kept from an earlier run):
//  1. the boot (ui.js warmChoice): the choice screens - the boon cards, the 秘伝 scroll in its three forms, the clear and guardian
//     banners - put on the page inside the screens' box, laid out, at an opacity that is drawn (above 0) and no more than 0.002, for
//     at least five frames, then taken away again: nothing of it left on the page
//  2. the first area's fade (invui.js ghost): the Tab screen with its status column drawn the same way, and not opened - the game's
//     state never 'inv', the pointer lock not let go, no UI sound, the interact card and the hold ring not touched, isOpen() and
//     statusOpen() false, the body never marked inv-open, the focus, the selection and the scroll as they were, and all put away after
//     it; and on the screen, drawn again in the area with the game standing still under an area's black (behind the first area's black
//     its frames come seconds apart):
//     what was shown with it and without it is the same, to the pixel's level (and the same picture taken at an opacity of 0.3 does
//     show it: the comparison can see the screen)
//  3. then, in the area: the first real Tab screen, boon screen and 秘伝 screen - no frame held longer than the same screen's second
//     showing by more than SLACK ms (the second showing finds everything made: what it holds is the page's own load, not the warm-up's
//     gap) and none over LONG ms
//  4. the area of a guardian that duels (duel.js warm): behind its black, the duel's screen drawn the same way - the banner, the guide
//     with the rules, the band of the fight, with their keycaps - above the black, and all put back after it; then its first duel
//     called and a second one: neither the first 1.2 s from the call nor the start of its fight held longer than the second's (+ SLACK)
//   COOP_PORT=9962 node tests/screens_test.js
const path = require('path'), fs = require('fs'), zlib = require('zlib'), os = require('os');
process.env.COOP_W = process.env.COOP_W || '1600'; process.env.COOP_H = process.env.COOP_H || '900';
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9895;
const LONG = 250, SLACK = 120, CLS = 'mage', DUEL = 'madman';

// ---- a PNG read back to its pixels (the screenshots: 8 bits, RGB or RGBA, not interlaced) ----
function png(buf) {
  let o = 8, w = 0, h = 0, ct = 0;
  const idat = [];
  while (o < buf.length) {
    const n = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + n);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12] !== 0) throw new Error('png: not 8-bit / interlaced'); }
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    o += 12 + n;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 0;
  if (!bpp) throw new Error('png: colour type ' + ct);
  const raw = zlib.inflateSync(Buffer.concat(idat)), row = w * bpp, px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], src = y * (row + 1) + 1, dst = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? px[dst + x - bpp] : 0, b = y ? px[dst - row + x] : 0, c = x >= bpp && y ? px[dst - row + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + x] = v & 255;
    }
  }
  return { w, h, bpp, px };
}
// the pixels that stay the same between two pictures without the screen (what moves on its own is left out), and of those, how many
// differ in a third by more than tol in any channel
function differ(a, b1, b2, tol) {
  let still = 0, n = 0, most = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < a.w * a.h; i++) {
    let moved = false, d = 0;
    for (let k = 0; k < 3; k++) {
      const j = i * a.bpp + k;
      if (Math.abs(b1.px[j] - b2.px[j]) > 1) moved = true;
      d = Math.max(d, Math.abs(a.px[j] - b1.px[j]));
    }
    if (moved) continue;
    still++; most = Math.max(most, d);
    if (d > tol) { n++; const x = i % a.w, y = (i / a.w) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return { still, n, most, box: n ? `${x0},${y0} - ${x1},${y1}` : '' };
}

// ---- what the page notes on every frame from its first script on (before the game's own) ----
const WATCH = `(() => {
  const W = (window.SCW = { warm: [], ghost: [], duel: [], hold: false });
  const vis = (el) => !!el && (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : true);
  const tick = () => {
    try {
      const ov = document.querySelector('.ui-warm');
      if (ov) {
        const r = ov.getBoundingClientRect();
        W.warm.push({ op: +getComputedStyle(ov).opacity, vis: vis(ov), w: Math.round(r.width), h: Math.round(r.height), inScr: !!ov.closest('#screens'),
          cards: ov.querySelectorAll('.card, .nu-card').length, sheets: ov.querySelectorAll('.pk-sheet, .nu-pk').length, banners: ov.querySelectorAll('.bn-big').length,
          sheetVis: [...ov.querySelectorAll('.pk-sheet, .card, .nu-card')].filter((e) => vis(e) && e.getBoundingClientRect().width > 50).length });
      }
      const G = window.G;
      if (G && G.ui && G.ui._ghost) {
        const root = document.getElementById('inv-ui'), so = document.getElementById('status-overlay'), b = document.body;
        const rr = root ? root.getBoundingClientRect() : { width: 0, height: 0 }, sr = so ? so.getBoundingClientRect() : { width: 0, height: 0 };
        W.ghost.push({ rootOp: root ? +getComputedStyle(root).opacity : -1, soOp: so ? +getComputedStyle(so).opacity : -1,
          rootVis: vis(root), soVis: vis(so) && !so.classList.contains('hidden'), rootW: Math.round(rr.width), soW: Math.round(sr.width),
          parts: root ? root.querySelectorAll('*').length : 0, soParts: so ? so.querySelectorAll('*').length : 0,
          rootPE: root ? (root.inert ? 'none' : getComputedStyle(root).pointerEvents) : '', cut: root ? getComputedStyle(root).clipPath : '', soPE: so ? getComputedStyle(so).pointerEvents : '',
          st: G.game.state, open: G.InvUI.isOpen(), sOpen: G.ui.statusOpen(), invOpen: b.classList.contains('inv-open') });
        if (W.hold) { const t0 = performance.now(); while (performance.now() - t0 < 40); }
      }
      const dv = document.getElementById('duel-ov');
      if (dv && dv.style.opacity) {
        const cs = getComputedStyle(dv), q = (s) => dv.querySelector(s);
        W.duel.push({ op: +cs.opacity, z: +cs.zIndex, on: dv.className, vis: vis(dv), ban: !!q('.dv-banner.show') && vis(q('.dv-banner')), guide: !!q('.dv-guide.on.more') && vis(q('.dv-guide')), hud: !!q('#boss-duel.on') && !!q('.ab.locked') && !!q('#hud-br'),
          band: !!q('.dv-low.me') && vis(q('.dv-low')), key: !!q('.dv-low.me .dv-key') && !!q('.dv-guide .dg-k .dv-key'), fade: !!document.getElementById('fade') && document.getElementById('fade').classList.contains('on') });
      }
    } catch (e) { W.err = String(e && e.stack || e); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();`;
// frames held longer than 25 ms, from a start to a stop; the game kept playing (a pause from the screens' own code is undone)
const PAGE = `(() => {
  if (window.FG) return 1;
  const FG = (window.FG = { on: false, t: 0, gaps: [] });
  const loop = (t) => { if (FG.on) { if (FG.t) { const d = t - FG.t; if (d > 25) FG.gaps.push(Math.round(d)); } FG.t = t; } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  FG.start = () => { FG.gaps = []; FG.t = 0; FG.on = true; return 1; };
  FG.stop = () => { FG.on = false; return JSON.stringify(FG.gaps); };
  FG.play = () => { G.ui.clearScreen(); const GM = G.game; GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; return 1; };
  FG.fwd = () => { const p = G.player; return new THREE.Vector3(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); };
  return 1;
})()`;
const SCREENS = [
  ['Tab screen', 'G.InvUI.open(null); return G.InvUI.isOpen()', 'G.InvUI.close(); FG.play(); return 1'],
  ['boon screen', "const b = G.BUFFS.filter((x) => G.RARITY[x.rarity] && x.cat !== 'curse' && x.cat !== 'relic'); G.game.state = 'buff'; G.ui.buffSelect([b[3], b[40], b[77]], { reroll: { free: 1, cost: 200, afford: true } }); return !!document.querySelector('#screens :is(.card, .nu-card)')",
    'G.ui.clearScreen(); G.ui._buffApi = null; G.ui._buffKeys = null; FG.play(); return 1'],
  ['秘伝 screen', "const C = G.Classes; C._pd = C._pd || C.perkDue; C.perkDue = () => 2; const P = G.player; P.perks = []; G.Tome.drop(P.pos.clone().addScaledVector(FG.fwd(), 1.5)); for (let i = 0; i < 60 && !(G.Tome.list || []).some((x) => x.landed && !x.gone); i++) await new Promise((r) => setTimeout(r, 100)); FG.start(); const t = (G.Tome.list || []).find((x) => x.landed && !x.gone); return !!t && !!G.Tome.pick(t)",
    'const a = G.ui._buffApi; if (a) a.pick(0); await new Promise((r) => setTimeout(r, 1600)); if (G.Classes._pd) G.Classes.perkDue = G.Classes._pd; FG.play(); return 1', 3200],
];

(async () => {
  const T0 = Date.now();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'abyss-screens-'));
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let p;
  try {
    p = await ch.page('about:blank');
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
    await p.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?pc=1` });
    await p.until("window.G && G.game && G.game.state === 'title'", 240000);
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; 1");
    await p.until("document.getElementById('loading').classList.contains('done')", 240000);

    // ---- 1. the boot's warm-up of the choice screens ----
    const wm = JSON.parse(await p.eval('JSON.stringify({ ms: G.ui.warmMs || 0, done: !!G.ui._warmed, left: document.querySelectorAll(".ui-warm").length, sty: [...document.querySelectorAll("style")].filter((s) => s.textContent.includes(".ui-warm")).length, f: SCW.warm, err: SCW.err || "" })'));
    const drawn = wm.f.filter((f) => f.op > 0 && f.op <= 0.0021 && f.vis && f.inScr && f.w >= 800 && f.h >= 500);
    // (six boon cards, the 秘伝 screen's cards in its three looks - two of them on a scroll sheet - and the two banners)
    const full = drawn.filter((f) => f.cards >= 7 && f.sheets >= 2 && f.banners >= 2 && f.sheetVis >= 8);
    check(wm.done && wm.ms > 0, `boot: the choice screens' warm-up ran (${wm.ms} ms)`);
    check(full.length >= 5, `boot: drawn on ${full.length} frames (of ${wm.f.length} with it on the page; 5 at least): inside #screens, laid out, at opacity ${[...new Set(wm.f.map((f) => f.op))].join('/')} (above 0, at most 0.002), with ${wm.f[0] ? `${wm.f[0].cards} cards, ${wm.f[0].sheets} scroll sheets, ${wm.f[0].banners} banners` : 'nothing'}`);
    check(wm.left === 0 && wm.sty === 0, `boot: nothing of it left (${wm.left} warm-up layers, ${wm.sty} of its styles)`);

    // ---- 2. the first area's fade: the Tab screen drawn, not opened ----
    await p.eval(PAGE);
    await p.eval(`(() => {
      const S = (window.SC = { sfx: [], lock: 0, interact: 0, ring: 0 });
      const f0 = G.sfx.ui; G.sfx.ui = function (k) { if (G.ui._ghost) S.sfx.push(k); return f0.apply(this, arguments); }; S.sfxFn = G.sfx.ui;
      const x0 = G.input.exitLock; G.input.exitLock = function () { if (G.ui._ghost) S.lock++; return x0.apply(this, arguments); };
      const i0 = G.ui.showInteract; G.ui.showInteract = function () { if (G.ui._ghost) S.interact++; return i0.apply(this, arguments); };
      const h0 = G.ui.holdRing; G.ui.holdRing = function () { if (G.ui._ghost) S.ring++; return h0.apply(this, arguments); };
      S.focus = document.activeElement && (document.activeElement.id || document.activeElement.tagName);
      G.Classes.remember && G.Classes.remember('${CLS}'); G.ui.clearScreen(); G.Run.field = () => 'grave';
      G.game.startRun({ id: 'normal', lv: 0 }, 0);
      return 1;
    })()`);
    await p.until('!!(window.G && G.ui && G.ui._ghost && SCW.ghost.length >= 2)', 180000).catch(() => {});
    await p.until('!!G.game.run && !!G.world && !G.game._warming && !G.game.transitioning', 180000);
    const gh = JSON.parse(await p.eval(`JSON.stringify({ ms: G.InvUI.ghostMs || 0, f: SCW.ghost, sc: { sfx: SC.sfx, lock: SC.lock, interact: SC.interact, ring: SC.ring, sfxBack: G.sfx.ui === SC.sfxFn },
      focus: document.activeElement && (document.activeElement.id || document.activeElement.tagName), focus0: SC.focus, sel: String(getSelection()), scroll: [scrollX, scrollY, document.getElementById('inv-ui').scrollTop],
      after: { open: G.InvUI.isOpen(), sOpen: G.ui.statusOpen(), st: G.game.state, invOpen: document.body.classList.contains('inv-open'), ghostCls: document.body.classList.contains('inv-ghost'),
        rootOp: document.getElementById('inv-ui').style.opacity, rootPE: document.getElementById('inv-ui').classList.contains('parked') && !document.getElementById('inv-ui').inert ? 'none' : '', so: document.getElementById('status-overlay').getAttribute('style') || '',
        soHidden: document.getElementById('status-overlay').classList.contains('hidden'), soParked: !!document.getElementById('status-overlay')._parked, flags: [!!G.ui._ghost, !!G.InvUI._ghost] }, err: SCW.err || '' })`));
    // (the inventory has the status in a tab of its own since the three-column screen: the old status column is not drawn with it)
    const gd = gh.f.filter((f) => f.cut === 'none' && f.rootOp > 0 && f.rootOp <= 0.0021 && f.rootVis && f.rootW >= 800 && f.parts >= 50);
    check(gh.ms > 0 && gh.f.length > 0, `fade: the Tab screen's warm-up ran (${gh.ms} ms, ${gh.f.length} frames)`);
    check(gd.length >= 5, `fade: drawn on ${gd.length} frames (5 at least): the inventory on the page, laid out (${gh.f[0] ? gh.f[0].parts + ' parts' : '-'}), at opacity ${[...new Set(gh.f.map((f) => f.rootOp))].join(' ')}`);
    const st = [...new Set(gh.f.map((f) => f.st))];
    check(gh.f.every((f) => !f.open && !f.sOpen && !f.invOpen && f.st !== 'inv' && f.rootPE === 'none'), `fade: not open while it was drawn (isOpen, statusOpen, inv-open never; the game's state ${st.join('/')}; the clicks pass through it) ${JSON.stringify([...new Set(gh.f.map((f) => [f.open, f.sOpen, f.invOpen, f.st, f.rootPE].join('/')))])}`);
    check(!gh.sc.sfx.length && gh.sc.sfxBack && !gh.sc.lock && !gh.sc.interact && !gh.sc.ring, `fade: no UI sound (${JSON.stringify(gh.sc.sfx)}), the pointer lock, the interact card and the hold ring not touched (${gh.sc.lock}/${gh.sc.interact}/${gh.sc.ring})`);
    const a = gh.after;
    // (as after the Tab screen opened and closed again: the status column put away - parked, or hidden - and not open. The game's state
    // is its own: here, with no pointer lock to be had, the game pauses itself as the run begins)
    const soAway = a.soHidden || (a.soParked && /visibility: hidden/.test(a.so) && /content-visibility: hidden/.test(a.so));
    check(!a.open && !a.sOpen && (a.st === 'playing' || a.st === 'paused') && !a.invOpen && !a.ghostCls && a.rootOp === '0' && a.rootPE === 'none' && !/opacity|pointer-events/.test(a.so) && soAway && !a.flags[0] && a.flags[1],
      `fade: after it, all as it was - closed (${a.st}), parked (opacity ${a.rootOp}), the status column put away (${a.soHidden ? 'hidden' : a.soParked ? 'parked' : 'shown'}) and its own style back ("${a.so}") ${JSON.stringify(a)}`);
    check(gh.focus === gh.focus0 && gh.sel === '' && gh.scroll.every((v) => v === 0), `fade: the focus (${gh.focus}), the selection and the scroll (${gh.scroll.join(',')}) as they were`);
    // ---- the same drawing on the screen: in the area, the game standing still and the black of an area's fade over it (as behind the
    // first area's), drawn again (its frames held at 40 ms, so that it stays up its full 3 s) and pictured - with it, at an opacity of
    // 0.3 (the comparison can see the screen), and twice without it ----
    await p.eval('G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.spawnT = 1e9; G.ui.clearScreen(); G.game.state = "paused"; G.ui.el.fade.classList.add("on"); 1');
    await sleep(2000);
    const shots = {}, shotsOk = [];
    const settle = 'SCW.hold = false; for (let i = 0; i < 200 && G.ui._ghost; i++) await new Promise((r) => setTimeout(r, 50))';
    const shoot = async (name, ghost, js) => {
      if (ghost) await p.eval(`(async () => { SCW.hold = true; G.InvUI._ghost = false; G.InvUI.ghost(); for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); ${js || ''}; for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); return 1; })()`);
      else await p.eval(`(async () => { ${settle}; for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); return 1; })()`);
      const up = await p.eval('!!G.ui._ghost');
      const f = path.join(process.env.SCREENS_KEEP || tmp, name + '.png'); await p.shot(f); shots[name] = png(fs.readFileSync(f));
      shotsOk.push(up === ghost && (await p.eval('!!G.ui._ghost')) === ghost);
    };
    await shoot('without1', false);
    await shoot('with', true);
    await shoot('without2', false);
    await shoot('seen', true, "document.getElementById('inv-ui').style.opacity = '0.3'");
    await p.eval(`(async () => { ${settle}; G.ui.el.fade.classList.remove('on'); return 1; })()`);
    const back = JSON.parse(await p.eval("JSON.stringify({ open: G.InvUI.isOpen(), rootOp: document.getElementById('inv-ui').style.opacity, so: document.getElementById('status-overlay').getAttribute('style') || '' })"));
    if (shots.with && shots.without1 && shots.without2 && shots.seen) {
      const d = differ(shots.with, shots.without1, shots.without2, 2), s = differ(shots.seen, shots.without1, shots.without2, 2), N = shots.with.w * shots.with.h;
      check(shotsOk.every(Boolean) && !back.open && back.rootOp === '0' && !/opacity|pointer-events/.test(back.so), `area: the four pictures taken with it up / put away as meant (${shotsOk.join(',')}), and all put away after them`);
      check(d.still > N * 0.5 && d.n === 0, `area: on the screen, with it and without it the same - ${d.n} of ${d.still} still pixels differ by more than 2 (at most ${d.most}${d.box ? ', within ' + d.box : ''})`);
      check(s.n > N * 0.05, `area: the same comparison does see it at an opacity of 0.3 (${s.n} pixels differ)`);
    } else check(false, 'fade: the pictures were not taken (the Tab screen\'s warm-up was not up)');
    check(!gh.err && !wm.err, 'the page\'s watcher ran without an error ' + (gh.err || wm.err || '').slice(0, 200));

    // ---- 3. the first real showings ----
    await p.eval('FG.play(); 1');
    await sleep(3000);
    const got = {};
    for (const n of [1, 2]) for (const [k, open, close, hold] of SCREENS) {
      await p.eval('FG.start()');
      const r = await p.eval(`(async () => { try { return String(await (async () => { ${open} })()); } catch (e) { return 'ERR ' + e.message; } })()`);
      await sleep(hold || 1500);
      const gaps = JSON.parse(await p.eval('FG.stop()'));
      const c = await p.eval(`(async () => { try { return String(await (async () => { ${close} })()); } catch (e) { return 'ERR ' + e.message; } })()`);
      (got[k] = got[k] || []).push({ r, c, gaps, most: Math.max(0, ...gaps) });
      await sleep(1200);
    }
    for (const [k] of SCREENS) {
      const [f, s] = got[k];
      check(f.r === 'true' && s.r === 'true' && !/^ERR/.test(f.c + s.c), `${k}: shown twice (${f.r}/${s.r}${/^ERR/.test(f.c + s.c) ? ' ' + f.c + ' ' + s.c : ''})`);
      check(f.most <= LONG && f.most <= s.most + SLACK, `${k}: the first showing held no frame long - at most ${f.most} ms (the second: ${s.most} ms; frames over 25 ms: [${f.gaps.join(',')}] / [${s.gaps.join(',')}])`);
    }
    // ---- 4. the first duel of the page: its screen drawn behind the black of the first area whose guardian duels (duel.js warm) ----
    await p.eval(`(() => { const GM = G.game; G.bosses._fa = G.bosses._fa || G.bosses.forArea; G.bosses.forArea = () => '${DUEL}'; G.bosses.clear(); GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.area = 4; GM.enterArea(5, 'boss'); return 1; })()`);
    await p.until("G.game.stage === 'boss' && !!G.world.arenaCenter && !G.game._warming && !G.game.transitioning", 180000);
    const dw = JSON.parse(await p.eval(`JSON.stringify({ ms: G.Duel.warmMs || 0, f: SCW.duel, ov: (() => { const o = document.getElementById('duel-ov'), q = (s) => o.querySelector(s); return { cls: o.className, st: o.getAttribute('style') || '',
      parts: [q('.dv-banner').className, q('.dv-banner').innerHTML, q('.dv-guide').className, q('.dv-guide').getAttribute('style') || '', q('.dv-guide .dg-k').innerHTML, q('.dv-low').className, q('.dv-lt').innerHTML, q('.dv-flash').className, q('.dv-pop').className + q('.dv-pop').textContent] }; })(),
      lock: !!G.player.duelLock, cur: !!G.Duel.cur, html: document.documentElement.classList.contains('duel-me'),
      copies: document.querySelectorAll('#duel-ov .ab, #duel-ov #hud-br, #duel-ov #boss-duel').length, gauge: !!document.querySelector('#bossbar #boss-duel:not(.on)'), hudBr: document.querySelectorAll('#hud-br').length })`));
    // (its class 'on warm' while it is drawn so: the warm one takes no press)
    const base = dw.f.filter((f) => f.op > 0 && f.op <= 0.0021 && f.vis && /(^| )on( |$)/.test(f.on) && f.z > 1e9 && f.hud && f.fade);
    const dd = base.filter((f) => f.ban && f.guide), db = base.filter((f) => f.band && f.key);
    check(dw.ms > 0 && dd.length >= 3 && db.length >= 2, `duel: its screen drawn behind the guardian's area's black - the banner and the guide with the rules on ${dd.length} frames (3 at least), the band of the fight come up with its keycap on ${db.length} (2 at least; ${dw.ms} ms) - with the white gauge, a locked ability and the greyed bottom right, at opacity ${[...new Set(dw.f.map((f) => f.op))].join('/')}, above the black ${JSON.stringify([...new Set(dw.f.map((f) => [f.op, f.vis, f.on, f.z > 1e9, f.hud, f.fade, f.ban, f.guide, f.band, f.key].join('/')))])}`);
    const po = dw.ov.parts;
    check(dw.ov.cls === '' && !dw.ov.st && po[0] === 'dv-banner' && !po[1] && po[2] === 'dv-guide' && !po[3] && !po[4] && po[5] === 'dv-low' && !po[6] && po[7] === 'dv-flash' && po[8] === 'dv-pop' && !dw.lock && !dw.cur && !dw.html
      && dw.copies === 0 && dw.gauge && dw.hudBr === 1,
      `duel: all of it put back after (${JSON.stringify(dw.ov).slice(0, 300)}; no duel, not locked; ${dw.copies} copies of the HUD left, the white gauge back under the guardian's bar: ${dw.gauge})`);
    // the first duel and a second one (the gauge emptied, at 35%): from the call, the first 1.2 s, and the start of its fight
    await p.eval("(() => { const w = G.world, P = G.player; FG.play(); P.pos.set(w.arenaCenter.x, (w.roadFloorY ? 0 : P.pos.y) + 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); return 1; })()");
    await p.until(`!!G.bosses.active && G.bosses.active.def.id === '${DUEL}'`, 30000).catch(() => {});
    await sleep(3000);
    const duels = [];
    for (const share of [0.69, 0.34]) {
      duels.push(JSON.parse(await p.eval(`(async () => {
        const b = G.bosses.active, D = G.Duel; if (!b || !b.duelSt) return JSON.stringify({ ok: false, gaps: [] });
        FG.play(); b.duelSt.wg = 0; b.duelSt.stunT = 0;
        const gaps = []; let fight = -1, last = performance.now(); const t0 = last;
        b.hp = b.maxHp * ${share};
        while (performance.now() - t0 < 15000 && !(fight >= 0 && performance.now() - t0 > fight + 700)) { await new Promise((r) => requestAnimationFrame(r)); const n = performance.now(); if (n - last > 25) gaps.push([Math.round(last - t0), Math.round(n - last)]); last = n; if (fight < 0 && D.cur && D.cur.st === 'fight') fight = Math.round(n - t0); }
        const ok = !!D.cur; D.abort(); G.player.duelLock = false; FG.play();
        const mx = (a, z) => Math.max(0, ...gaps.filter((g) => g[0] + g[1] > a && g[0] < z).map((g) => g[1]));
        return JSON.stringify({ ok, fight, start: mx(0, 1200), atFight: fight < 0 ? -1 : mx(fight - 300, fight + 600), gaps: gaps.map((g) => g[1]) });
      })()`)));
      await sleep(1500);
    }
    const [d1, d2] = duels;
    check(d1.ok && d2.ok && d1.fight > 0 && d2.fight > 0, `duel: called twice, and fought (${d1.fight} / ${d2.fight} ms after the call)`);
    check(d1.start <= LONG && d1.start <= d2.start + SLACK, `duel: the first call held no frame long - at most ${d1.start} ms in its first 1.2 s (the second: ${d2.start} ms)`);
    check(d1.atFight <= LONG && d1.atFight <= d2.atFight + SLACK, `duel: nor did the start of its fight - at most ${d1.atFight} ms (the second: ${d2.atFight} ms; all frames over 25 ms: [${d1.gaps.join(',')}] / [${d2.gaps.join(',')}])`);
    await p.eval('if (G.bosses._fa) G.bosses.forArea = G.bosses._fa; 1');
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { check(false, 'crashed: ' + (e && e.stack || e)); }
  finally {
    try { await ch.close(); } catch (e) { /* ignore */ }
    srv.close();
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
  console.log(`time: ${Math.round((Date.now() - T0) / 1000)} s`);
  console.log(fails.length ? `FAILED ${fails.length}` : 'PASSED');
  process.exit(fails.length ? 1 : 0);
})();
