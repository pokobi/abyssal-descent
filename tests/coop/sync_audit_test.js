'use strict';
// Co-op sync audit: does what the host and a guest hold agree where it should (the world, the numbers, the run's state), and stay each
// one's own where it should (inventory, armour rerolls, skills, the armoury, the meta save)? Every item prints ok / FAIL with the host's and
// the guest's values. A FAIL is a finding: tests/check.js runs it, among the long ones, whenever js/coop/ changes.
//
// The two players run in two separate browser contexts of one Chrome (each its own localStorage: its own save, its own meta points, as on
// two machines). The test line of co-op (CoopNet.local) is a BroadcastChannel, which does not cross contexts, so each page gets a small
// BroadcastChannel of the test's own (added before the page's scripts) that hands every message to the test, which passes it to the other
// pages (CDP Runtime.addBinding / Runtime.evaluate). The game's code is untouched.
//
//   COOP_PORT=n node tests/coop/sync_audit_test.js
//   SYNC_OUT=<folder>: the rows also written there as sync_audit_result.json
//   SYNC_SKIP=a,b: phases left out (hall,start,damage,coins,gates,forge,dojo,arsenal,rejoin-clear,enrage,clock,thorns,rejoin,boss,victory,wipe,gone)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9983, ORIGIN = `http://127.0.0.1:${PORT}`, BP = PORT + 1000;
const OUT = process.env.SYNC_OUT || '';
const SKIP = new Set((process.env.SYNC_SKIP || '').split(',').filter(Boolean));
const rows = [];
const str = (v) => { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s.length > 1800 ? s.slice(0, 1800) + '…' : s; };
// kind: 'same' (both sides must hold the same), 'own' (each its own: the expectation is in the words)
function rec(id, kind, ok, what, host, guest, note) {
  rows.push({ id, kind, ok: !!ok, what, host, guest, note: note || '' });
  console.log(`${ok ? 'ok   ' : 'FAIL '}[${id}] (${kind}) ${what} | host=${str(host)} | guest=${str(guest)}${note ? ' | ' + note : ''}`);
}
const eqJ = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------- the BroadcastChannel of the test (in every page, before its scripts) ----------------
const SHIM = `(() => {
  const subs = new Set();
  function BC(name) { this.name = String(name); this.onmessage = null; subs.add(this); }
  BC.prototype.postMessage = function (d) { try { window.__bcOut(JSON.stringify({ n: this.name, d })); } catch (e) { /* binding gone */ } };
  BC.prototype.close = function () { subs.delete(this); };
  BC.prototype.addEventListener = function (t, f) { if (t === 'message') this.onmessage = f; };
  BC.prototype.removeEventListener = function () {};
  window.BroadcastChannel = BC;
  window.__bcIn = (s) => { const o = JSON.parse(s); setTimeout(() => { for (const b of [...subs]) if (b.name === o.n && b.onmessage) { try { b.onmessage({ data: o.d }); } catch (e) { console.error(e); } } }, 0); };
})();`;
const VOL = "try{const k='abyssal_descent_save_v1';const d=JSON.parse(localStorage.getItem(k)||'{}');d.settings=Object.assign(d.settings||{},{volume:0});localStorage.setItem(k,JSON.stringify(d));}catch(e){}";
// helpers put into each page once it has booted
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.SA = {
    play() { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; },
    off() { G.renderer.render = () => {}; G.renderer.compile = () => {}; const go = () => { if (G.game._warming) setTimeout(go, 20); else G.Warm = null; }; go(); return 1; }, // (the warm-up taken away, but never in the middle of an area's black, which still needs it)
    arm(o) { return o ? { id: o.id, rr: o.rr | 0, e: (o.ench || []).map((x) => x.id + '=' + x.v + (x.el ? ':' + x.el : '')), b: !!o.broken, d: Math.round(G.Inv.durOf(o)) } : null; },
    me() {
      const P = G.player, GM = G.game, r = GM.run || {};
      return { cls: P.cls, coins: r.coins, w: P.weapons.map((w) => w.id), m: P.melee && P.melee.id, sk: P.skills.map((s) => (s ? s.id + ':' + (s.lv | 0) : null)),
        eq: Object.fromEntries(G.ARMOR_SLOTS.map((s) => [s.id, SA.arm(P.equip && P.equip[s.id])])), bag: (P.bag ? P.bag.items : []).concat(...Object.values(P.spec || {}).map((c) => c.items || [])).map((o) => o.id + 'x' + (o.n || 1)).sort(),
        code: G.ArmorLook.code(P.equip), area: GM.area, stage: GM.stage, metaFree: r.metaFree || null, gateSeen: r.gateSeen || null, lanterns: r.lanterns || 0,
        revives: P.revives, en: { lv: GM.enrage.lv, dmg: GM.enrage.dmg, tm: GM.enrage.tm }, maxSkills: P.maxSkills(), nSkills: P.skills.length, hp: Math.round(P.hp), maxHp: Math.round(P.stats.maxHp) };
    },
    foes() { const o = {}; for (const e of G.enemies.list) if (e.alive && !e.dying && e._nid > 0 && !e.ally && !e.custom) o[e._nid] = [e.def.id, e.level, Math.round(e.maxHp), e.elite ? 1 : 0]; return o; },
    exits() { return ((G.world && G.world.exits) || []).filter((x) => x.open).map((x) => x.type); },
    save() { const d = G.save.data, r = d.records || {}; return { got: G.Meta.got(), pts: G.Meta.pts(), runs: r.runs | 0, clears: r.clears || {}, bestArea: r.bestArea || null, kills: r.totalKills | 0 }; },
    world() { const GM = G.game; return { area: GM.area, stage: GM.stage, seed: GM.seed, fields: GM.run && GM.run.fields, diff: [G.Run.cur.id, G.Run.cur.lv | 0], legacy: !!G.Run.legacy, fp: G.Coop.fingerprint(), fi: G.Coop.fpInfo() }; },
  };
  // (test instruments, not the game's: the coins each kill pays on this page, before the page's own coin bonus)
  if (!window.__riseW) { window.__riseW = 1; window.__lan = []; const r0 = G.Coop.rise, v0 = G.game.revive;
    G.Coop.rise = function (pos, hp, lan) { if (lan) window.__lan.push(['rise', G.game.area, G.game.stage, G.game.lastCause, !!(G.game.dev && G.game.dev.god)]); return r0.apply(this, arguments); };
    G.game.revive = function () { window.__lan.push(['revive', G.game.area, G.game.stage, G.game.lastCause, !!(G.game.dev && G.game.dev.god)]); return v0.apply(this, arguments); }; }
  if (!window.__coinW) { window.__coinW = 1; window.__coin = []; const c0 = G.combat.coins; G.combat.coins = function (a) { if (G.game.run && !G.combat._noCoins) window.__coin.push(+a || 0); return c0.apply(this, arguments); }; }
  1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(BP);
  const WATCH = setTimeout(() => { console.log('WATCHDOG: the audit took over 40 minutes'); try { ch.close(); } catch (e) { /* gone */ } process.exit(3); }, 40 * 60e3);
  // ---------------- the browser itself, for its contexts ----------------
  const ver = await (await fetch(`http://127.0.0.1:${BP}/json/version`)).json();
  const bws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((r, x) => { bws.onopen = r; bws.onerror = x; });
  let bid = 0; const bwait = new Map();
  bws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && bwait.has(m.id)) { bwait.get(m.id)(m); bwait.delete(m.id); } };
  const bsend = (method, params) => new Promise((r) => { const i = ++bid; bwait.set(i, r); bws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ctx = {};
  for (const n of ['host', 'guest']) ctx[n] = (await bsend('Target.createBrowserContext', {})).result.browserContextId;
  const pages = new Set();
  async function openPage(who, url, early) {
    const t = (await bsend('Target.createTarget', { url: 'about:blank', browserContextId: ctx[who] })).result.targetId;
    const ws = new WebSocket(`ws://127.0.0.1:${BP}/devtools/page/${t}`);
    await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
    let id = 0; const wait = new Map(), errs = [];
    const send = (method, params) => new Promise((r) => { if (ws.readyState !== 1) return r({ result: {} }); const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
    const pg = { who, errs, send, alive: true };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
      if (m.method === 'Runtime.bindingCalled' && m.params.name === '__bcOut') {
        const expr = `window.__bcIn && window.__bcIn(${JSON.stringify(m.params.payload)})`;
        for (const o of pages) if (o !== pg && o.alive) o.send('Runtime.evaluate', { expression: expr });
      }
      if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errs.push((d.exception && d.exception.description || d.text).slice(0, 400)); }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map((a) => a.value || a.description || '').join(' ').slice(0, 400));
    };
    await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Page.setWebLifecycleState', { state: 'active' });
    await send('Runtime.addBinding', { name: '__bcOut' });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: SHIM });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: VOL });
    if (early) await send('Page.addScriptToEvaluateOnNewDocument', { source: early });
    pages.add(pg);
    await send('Page.navigate', { url });
    Object.assign(pg, {
      async eval(expr, ms) {
        // (a page that never answers - stuck in a loop, or a promise that never settles - fails the step instead of holding the audit)
        let tm = null;
        const r = await Promise.race([send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, allowUnsafeEvalBlockedByCSP: true }),
          new Promise((_, x) => { tm = setTimeout(() => x(new Error(`no answer in ${(ms || 45000) / 1000} s (${who}): ${expr.slice(0, 120)}`)), ms || 45000); })]).finally(() => clearTimeout(tm));
        if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text);
        return r.result.result ? r.result.result.value : undefined;
      },
      async until(expr, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 60000)) { let v = null; try { v = await this.eval(expr); } catch (e) { /* loading */ } if (v) return v; await sleep(200); } throw new Error(`timeout (${who}): ${expr}`); },
      async booted(ms) {
        try { await this.until("!!window.G && !!G.game && !!document.getElementById('loading') && document.getElementById('loading').classList.contains('done')", ms || 300000); } catch (e) {
          let s = '?'; try { s = await this.eval("JSON.stringify({ G: !!window.G, game: !!(window.G && G.game), state: window.G && G.game && G.game.state, loading: (document.getElementById('loading') || {}).textContent || null, cls: (document.getElementById('loading') || {}).className || null })", 10000); } catch (e2) { s = 'no answer: ' + e2.message; }
          throw new Error(e.message + ' | page: ' + String(s).slice(0, 300) + ' | errors: ' + errs.slice(0, 3).join(' / ').slice(0, 400));
        }
      },
      async running(ms) {
        await this.until('!!window.G && !!G.game && !!G.game.run && !!G.world && !G.game._warming && !G.game.transitioning', ms || 90000);
        await this.eval('new Promise((r) => { let n = 0; const f = () => (++n >= 3 ? r(1) : requestAnimationFrame(f)); requestAnimationFrame(f); })');
      },
      async gameFor(t, ms) { const t0 = await this.eval('G.game.time'); const T = Date.now(); while (!(await this.eval(`G.game.time >= ${t0} + ${t}`))) { if (Date.now() - T > (ms || 60000)) throw new Error(`game time stood still (${who})`); await this.eval('SA.play()'); await sleep(50); } },
      async J(body) { return JSON.parse(await this.eval(`JSON.stringify((() => { ${body} })())`)); },
      async close() { pg.alive = false; pages.delete(pg); try { ws.close(); } catch (e) { /* gone */ } await bsend('Target.closeTarget', { targetId: t }); },
    });
    return pg;
  }
  const room = 'S' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const q = '&local=1&lat=30&jit=' + (process.env.COOP_JIT || 10);
  // (one page for solo and co-op: a test room by its address)
  const hostUrl = `${ORIGIN}/index.html?room=${room}&host=1&name=Host${q}`, guestUrl = `${ORIGIN}/index.html?room=${room}&name=Guest${q}`;
  let h = null, g = null;
  const phase = async (name, fn) => {
    if (SKIP.has(name)) { console.log(`---- ${name}: skipped`); return; }
    console.log(`---- ${name}`);
    try { await fn(); } catch (e) { rec(name + '.error', 'test', false, 'the phase could not finish: ' + String(e && e.message || e).slice(0, 1200), null, null); }
  };
  const both = async (expr) => [await h.J(expr), await g.J(expr)];
  const playBoth = async () => { await h.eval('SA.play()'); await g.eval('SA.play()'); };
  const godBoth = async (on) => { for (const p of [h, g]) await p.eval(`G.game.dev = ${on ? '{ god: true, speed: 1 }' : 'null'}; G.player.invulnT = 0; 1`); };
  // the next area for everyone (the host walks the gate: K.go; the guest follows the 'area' message)
  const go = async (n, kind) => {
    await h.eval(`G.game.area = ${n} - 1; G.game.rewardPending = null; G.game.transitioning = false; SA.play()`);
    await g.eval('G.Coop.fpOk = undefined; SA.play()');
    await h.eval(`G.Coop.go(${n}, '${kind}'); 1`);
    await h.until(`G.game.area === ${n} && !G.game.transitioning && !G.game._warming`, 60000);
    await g.until(`G.game.area === ${n} && G.game.stage === '${kind}' && G.Coop.fpOk !== undefined && !G.game._warming`, 60000);
    await sleep(600);
    await playBoth();
  };
  const guestId = () => h.eval('[...G.Coop.players.keys()].find((k) => k) || 0');
  // the guest's page again (the same context: its own save) after it was closed; straight back into the run (core.js K.lateEnter)
  // (unhurt from the first moment: the page goes back into the run as it starts up - before the test can get a word in - and the host's
  // foes are at full enrage by then: a lantern spent while coming back would set the awards apart. So god mode is put on by the page's own
  // start, as soon as the game has its cheats (devmode.js D.init) - the same moment the run could first hurt it)
  const GOD_EARLY = `(() => { const t = setInterval(() => { try { if (window.G && G.game && G.game.dev) { G.game.dev.god = true; clearInterval(t); } } catch (e) { /* not up yet */ } }, 0); })();`;
  const reopenGuest = async () => {
    g = await openPage('guest', guestUrl, GOD_EARLY);
    await g.booted();
    await g.eval(`G.game.dev = { god: true, speed: 1 }; window.__dn = [['booted', G.game.state, !!G.game.run, G.game.area, !!G.Coop.live, Math.round(performance.now())]];
      { window.__cl = []; const c0 = G.combat.coins; G.combat.coins = function (a, at, why) { const r = c0.apply(this, arguments); if (G.game.run) window.__cl.push([Math.round(+a || 0), why || '', G.game.run.coins, !!G.game.areaCleared, G.game.stage]); return r; }; } // (each coin this page is paid as it comes back, and why)
      { const d0 = G.game.playerDied; G.game.playerDied = function () { window.__dn.push(['died', G.game.area, G.game.lastCause, !!(G.game.dev && G.game.dev.god), G.player.invulnT, Math.round(performance.now())]); return d0.apply(this, arguments); }; } 1`);
    try { await g.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 120000); } catch (e) {
      // (what the page was doing instead: in the room or not, waiting to come in, in the hall)
      let st = '?'; try { st = await g.eval("JSON.stringify({ role: G.Coop.role, id: G.Coop.id, live: G.Coop.live, late: G.Coop.lateInfo, hall: !!G.Coop.hall, lobby: !!(G.Lobby && G.Lobby.active), state: G.game.state, run: !!G.game.run, runLobby: !!(G.game.run && G.game.run.lobby), area: G.game.area, fp: G.Coop.fpOk, warming: !!G.game._warming })", 10000); } catch (e2) { st = 'no answer'; }
      let hs = '?'; try { hs = await h.eval("JSON.stringify({ players: [...G.Coop.players.keys()], pend: [...G.Coop.pend.keys()], live: G.Coop.live, area: G.game.area, stage: G.game.stage })", 10000); } catch (e2) { hs = 'no answer'; }
      throw new Error(e.message + ' | guest page: ' + st + ' | host: ' + hs + ' | errors: ' + g.errs.slice(0, 3).join(' / ').slice(0, 300));
    }
    await g.eval(PREP); await g.eval('SA.off()');
    await g.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; SA.play()');
    await sleep(1500);
  };

  try {
    // ================= the room =================
    h = await openPage('host', hostUrl);
    await h.until('window.G && G.Coop && G.Coop.role === "host"', 120000);
    await h.booted();
    await h.eval(PREP);
    await sleep(300);
    g = await openPage('guest', guestUrl);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    await g.eval(PREP);
    await h.until('G.Coop.players.size === 2', 20000);
    for (const p of [h, g]) await p.until('G.Lobby && G.Lobby.active', 30000).catch(() => {});

    // ================= 7. the hall: class, difficulty, the meta save =================
    let kitG = null, metaBuy = null;
    await phase('hall', async () => {
      // each its own save: the host has no points spent, the guest a branch bought (two contexts: two saves)
      await h.eval("G.save.data.meta = { pts: 0, got: 0, buy: {}, cls: {}, seeded: true, rev: 100 }; G.save.write(); 1");
      metaBuy = await g.J(`G.save.data.meta = { pts: 0, got: 200000, buy: {}, cls: {}, seeded: true, rev: 100 }; G.save.write();
        const M = G.Meta, o = {};
        for (const [k, w] of [['coins1', { common: 'coins' }], ['coins2', { common: 'coins' }], ['freeForge', { common: 'freeForge' }], ['a1', { cls: 'grenadier', grade: 'a' }], ['a2', { cls: 'grenadier', grade: 'a' }], ['g1', { cls: 'grenadier', grade: 'g' }], ['lv1', { cls: 'grenadier', grade: 'lv' }]]) o[k] = M.buy(w);
        return o;`);
      console.log('     guest meta bought', str(metaBuy));
      const saveH = await h.J('return SA.save();'), saveG = await g.J('return SA.save();');
      rec('7.meta-separate', 'own', saveH.got === 0 && saveG.got === 200000, 'two contexts: each page reads its own meta save', saveH.got, saveG.got);
      const setCls = (cls) => `if (G.Lobby && G.Lobby.active) G.Lobby.setClass('${cls}'); else G.Coop.setClass('${cls}'); 1`;
      await h.eval(setCls('mage')); await g.eval(setCls('grenadier'));
      await h.until("G.Coop.players.get(1) && G.Coop.players.get(1).cls === 'grenadier'", 10000).catch(() => {});
      await g.until("G.Coop.players.get(0) && G.Coop.players.get(0).cls === 'mage'", 10000).catch(() => {});
      const c = [await h.eval('G.Coop.players.get(1).cls'), await g.eval('G.Coop.players.get(0).cls')];
      rec('7.class-seen', 'same', c[0] === 'grenadier' && c[1] === 'mage', "each sees the other's class from the hall (host sees guest / guest sees host)", c[0], c[1]);
      await h.eval("if (G.Lobby && G.Lobby.active) G.Lobby.setDiff({ id: 'hard', lv: 0 }); else G.Coop.setDiff({ id: 'hard', lv: 0 }); 1");
      await g.until("G.Coop.diff.id === 'hard'", 10000).catch(() => {});
      const d = [await h.J('return [G.Coop.diff, G.Run.cur.id];'), await g.J('return [G.Coop.diff, G.Run.cur.id];')];
      rec('7.diff', 'same', d[0][0].id === 'hard' && d[1][0].id === 'hard' && d[1][1] === 'hard', "the host's difficulty reaches the guest (K.diff, G.Run.cur)", d[0], d[1]);
      kitG = await g.J("return G.Meta.kitOf('grenadier');");
      console.log('     guest kit by its meta', str(kitG));
    });

    // ================= 1. the run starts: the same world =================
    let me0 = null;
    await phase('start', async () => {
      const runs0 = [await h.eval('SA.save().runs'), await g.eval('SA.save().runs')];
      await h.eval('G.Coop.begin(); 1');
      await g.until('G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
      await h.eval('SA.off()'); await g.eval('SA.off()');
      for (const p of [h, g]) await p.running();
      await godBoth(true); await playBoth();
      await sleep(1500);
      const [wh, wg] = await both('return SA.world();');
      for (const k of ['area', 'stage', 'seed', 'fields', 'diff', 'legacy', 'fp', 'fi']) rec('1.world.' + k, 'same', eqJ(wh[k], wg[k]), 'the world: ' + k, wh[k], wg[k]);
      rec('1.fpOk', 'same', await g.eval('G.Coop.fpOk === true'), "the guest's own check of the world against the host's print (K.fpOk)", wh.fp, wg.fp);
      const runs1 = [await h.eval('SA.save().runs'), await g.eval('SA.save().runs')];
      rec('6.records.runs', 'own', runs1[0] === runs0[0] + 1 && runs1[1] === runs0[1] + 1, 'each save counts the run started once (records.runs +1)', [runs0[0], runs1[0]], [runs0[1], runs1[1]]);
      const sl = await both('return !!(G.MythicStage && G.MythicStage.hooks && G.MythicStage.hooks.slow === false);');
      rec('9.mythic-slow-off', 'same', sl[0] && sl[1], 'the mythic pickup does not slow time in co-op (G.MythicStage.hooks.slow === false)', sl[0], sl[1]);
      // ---- the guest brought its meta kit; the host has none ----
      const mh = await h.J('return SA.me();'), mg = await g.J('return SA.me();');
      me0 = { h: mh, g: mg };
      rec('6.kit.class', 'own', mh.cls === 'mage' && mg.cls === 'grenadier', 'each in the class chosen in the hall', mh.cls, mg.cls);
      if (kitG) {
        rec('6.kit.gun', 'own', mg.w[0] === kitG.gun, "the guest's gun is its meta kit's (kitOf.gun)", mh.w, mg.w, 'kit gun ' + kitG.gun);
        const ids = Object.values(mg.eq).filter(Boolean).map((o) => o.id).sort();
        rec('6.kit.armor', 'own', eqJ(ids, kitG.armor.slice().sort()), "the guest wears its meta armour (kitOf.armor)", null, ids, 'kit ' + kitG.armor.join(','));
        rec('6.kit.skilllv', 'own', +String(mg.sk[1]).split(':')[1] === kitG.lv, "the guest's skill starts at the meta level", null, mg.sk[1], 'kit lv ' + kitG.lv);
      }
      const extra = await g.eval('G.Meta.COMMON_BY.coins.amount[Math.min(2, G.Meta.has("coins"))]');
      rec('6.kit.coins', 'own', mg.coins - mh.coins === extra, "the guest's meta starting coins are its own (guest - host = the bought amount)", mh.coins, mg.coins, 'bought +' + extra);
      rec('6.kit.flask', 'own', true, 'the flask each carries (js/flask.js: full at the start)', mh.flask, mg.flask, 'info');
      // ---- what each sees of the other's armour ----
      await sleep(1200);
      const lookH = await h.J("const rp = G.Coop.players.get(1); return { ar: rp.ar, body: rp.body && rp.body.J ? rp.body.J.alCode : null };");
      const lookG = await g.J("const rp = G.Coop.players.get(0); return { ar: rp.ar, body: rp.body && rp.body.J ? rp.body.J.alCode : null };");
      rec('3.look.guest-on-host', 'same', lookH.ar === mg.code && lookH.body === mg.code, "the guest's armour as the host draws it ('p' ar and the body)", lookH, mg.code);
      rec('3.look.host-on-guest', 'same', lookG.ar === mh.code && (lookG.body === mh.code || (mh.code === '-----' && !lookG.body)), "the host's armour as the guest draws it", mh.code, lookG);
      const gw = await h.eval('G.Coop.players.get(1).w');
      rec('6.kit.gun-seen', 'same', gw === mg.w[0], "the gun in the guest's hand as the host sees it", gw, mg.w[0]);
    });

    // ================= 1/2. foes: the same ones, the same numbers =================
    await phase('damage', async () => {
      await h.gameFor(4, 60000).catch(() => {});
      await g.until('Object.keys(SA.foes()).length > 0', 15000).catch(() => {});
      const fh = await h.J('return SA.foes();'), fg = await g.J('return SA.foes();');
      const common = Object.keys(fh).filter((k) => fg[k]);
      const bad = common.filter((k) => !eqJ(fh[k], fg[k]));
      rec('1.foes.count', 'same', Object.keys(fh).length > 0 && common.length >= Object.keys(fh).length - 2, 'the foes standing (host) are on the guest too', Object.keys(fh).length, Object.keys(fg).length, 'common ' + common.length);
      rec('2.foes.stats', 'same', common.length > 0 && !bad.length, 'each foe: kind, level, max health, elite - the same on both', bad.slice(0, 3).map((k) => fh[k]), bad.slice(0, 3).map((k) => fg[k]), common.length + ' compared');
      const sc = await both('return { foeExtra: G.Coop.foeExtra(), hpScale: G.Coop.hpScale(), chestMul: G.Coop.chestMul(), players: G.Coop.players.size, areaHp: G.game.areaMods && G.game.areaMods.hp, depth: G.Nums.depth(G.game.area) };');
      rec('2.scale', 'same', sc[0].hpScale === sc[1].hpScale && sc[0].chestMul === sc[1].chestMul && sc[0].areaHp === sc[1].areaHp, 'the player-count multipliers and area modifiers (foeExtra is the host\'s alone)', sc[0], sc[1]);
      // ---- a blow by the guest: what the guest worked out is what the host takes off ----
      // (the first area's foes may all be small ones: one of them is given the health for it, on both pages)
      let nid = common.find((k) => fh[k][2] > 120);
      if (!nid && common.length) { nid = common[0]; for (const pg of [h, g]) await pg.eval(`(() => { const e = G.enemies.list.find((x) => x._nid === ${nid}); e.hp = e.maxHp = 400; })(); 1`); }
      if (nid) {
        await h.eval(`(() => { const e = G.enemies.list.find((x) => x._nid === ${nid}); window.__h0 = e.hp; e.st.mark = 0; })(); 1`);
        const dh = await g.J(`const e = G.enemies.list.find((x) => x._nid === ${nid}); const h0 = e.hp; G.combat.damageEnemy(e, 60, { src: 'bullet', pos: e.centerPos(), weapon: G.player.weapon }); return Math.round((h0 - e.hp) * 100) / 100;`);
        await sleep(900);
        const hd = await h.J(`const e = G.enemies.list.find((x) => x._nid === ${nid}); return e ? Math.round((window.__h0 - e.hp) * 100) / 100 : null;`);
        rec('2.guest-hit', 'same', hd !== null && Math.abs(hd - dh) <= 0.06, "a guest's blow: the health the host takes off = what the guest worked out", hd, dh);
      } else rec('2.guest-hit', 'same', false, "a guest's blow (no foe with enough health in both lists)", null, null);
      // ---- a blow on the guest: through the host's 'dmg' message vs the same blow with its attacker (as solo has it) ----
      await g.eval('G.game.dev = null; 1');
      const tk = await g.J(`const P = G.player, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
        const A = { pos: P.pos.clone().add(V(2, 0, 0)), radius: 0.5, def: { name: 'test' }, isEnemy: true, alive: true };
        const one = (fn) => { const o = []; for (let i = 0; i < 6; i++) { P.hp = P.stats.maxHp; P.invulnT = 0; P.dead = false; const h0 = P.hp; fn(); o.push(Math.round((h0 - P.hp) * 100) / 100); } P.hp = P.stats.maxHp; P.invulnT = 0; return o; };
        const msg = one(() => G.Coop.handlers.dmg({ a: 20, s: 'melee', p: [A.pos.x, A.pos.y, A.pos.z], n: 'test', ai: [-1, A.pos.x, A.pos.z, A.radius] }));
        const solo = one(() => C.damagePlayer(20, { src: 'melee', attacker: A, pos: A.pos }));
        return { msg, solo };`);
      await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
      const md = (a) => { const b = a.filter((x) => x > 0).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
      rec('2.guest-taken', 'same', Math.abs(md(tk.msg) - md(tk.solo)) < 0.05, "a foe's blow on the guest (a grenadier, foe 2 m away): taken through 'dmg' = taken as solo takes it", md(tk.msg), md(tk.solo), `samples ${tk.msg.join('/')} vs ${tk.solo.join('/')}`);
    });

    // ================= 9. coins of a kill =================
    await phase('coins', async () => {
      const fh = await h.J('return SA.foes();'), fg = await g.J('return SA.foes();');
      const nid = Object.keys(fh).find((k) => fg[k]);
      if (!nid) { rec('9.kill-coins', 'own', false, 'the coins of a kill (no foe on both)', null, null); return; }
      await h.eval('window.__coin = []; 1'); await g.eval('window.__coin = []; 1');
      const cm = await both('return G.player.stats.coinMul || 0;');
      await h.eval(`(() => { const e = G.enemies.list.find((x) => x._nid === ${nid}); G.combat.killEnemy(e, { src: 'bullet', pos: e.centerPos() }, 0); })(); 1`);
      await g.until(`!G.enemies.list.some((x) => x._nid === ${nid} && x.alive && !x.dying)`, 8000).catch(() => {});
      await sleep(600);
      const ch = await both('return window.__coin.slice();');
      const sum = (a) => a.reduce((s, x) => s + x, 0);
      rec('9.kill-coins', 'own', Math.abs(sum(ch[0]) - sum(ch[1])) < 0.01, 'a kill by the host pays each page its own coins, the same base amount', ch[0], ch[1], `coinMul host ${cm[0]} guest ${cm[1]}`);
      const k = await both('return [G.game.run.kills | 0, (G.save.data.records || {}).totalKills | 0];');
      rec('6.kill-count', 'own', true, "a kill by the host: run.kills / records.totalKills on each page (the guest's kill count is its own; totalKills counts team kills on every page)", k[0], k[1], 'info');
    });

    // ================= 1. the gates =================
    await phase('gates', async () => {
      await h.eval('for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: "clear" }, 0); } G.game.clearArea(); SA.play()');
      await g.until('G.game.areaCleared && SA.exits().length > 0', 15000).catch(() => {});
      await sleep(400);
      const ex = await both('return SA.exits();');
      rec('1.gates', 'same', ex[0].length > 0 && eqJ(ex[0], ex[1]), 'the gates opened at the clear: the same kinds in the same order', ex[0], ex[1]);
      const gs = await both('return G.game.run.gateSeen || null;');
      rec('1.gateSeen', 'same', eqJ(gs[0], gs[1]), 'what each run notes of the gates offered (GM.run.gateSeen: weights the next draws)', gs[0], gs[1]);
      const gw = await both("return ['forge', 'dojo', 'arsenal', 'bank', 'shop', 'event'].map((k) => G.Areas.TYPES[k] ? +G.Areas.gateWeight(k, G.game.area + 2).toFixed(3) : null);");
      rec('1.gateWeight', 'same', eqJ(gw[0], gw[1]), 'the weights of the next draw (AR.gateWeight; the guest uses the host\'s list while it has it)', gw[0], gw[1]);
    });

    // ================= 3. the armour workshop =================
    let afterForge = null;
    await phase('forge', async () => {
      await go(2, 'forge');
      await h.eval('G.game.run.coins += 5000; 1'); await g.eval('G.game.run.coins += 5000; 1');
      const fr = await both("return { left: G.Meta.freeLeft('forge'), has: G.Meta.has('freeForge'), n: G.Forge.rerollTargets().length };");
      rec('3.free-reroll', 'own', fr[0].left === 1 && fr[1].left === 2, "the room's own first reroll free for each, a second with the guest's own meta, not the host's", fr[0], fr[1]);
      const roll = (p) => p.J(`const FG = G.Forge, it = FG.rerollTargets().find((x) => (x.ench || []).length); if (!it) return null; const r = G.game.run, o = { id: it.id, rr0: it.rr | 0, c0: r.coins, cost1: FG.rerollCost(it) };
        const c1 = FG.roll(it, 0); o.got1 = !!c1; if (c1) FG.apply(it, 0, c1[0]); o.rr1 = it.rr | 0; o.c1 = r.coins; o.cost2 = FG.rerollCost(it);
        const c2 = FG.roll(it, 0); o.got2 = !!c2; if (c2) FG.apply(it, 0, c2[c2.length - 1]); o.rr2 = it.rr | 0; o.c2 = r.coins; o.cost3 = FG.rerollCost(it); o.ench = (it.ench || []).map((x) => x.id + '=' + x.v); o.slot = G.ARMOR_BY_ID[it.id].slot; return o;`);
      const rg = await roll(g), rh = await roll(h);
      console.log('     host reroll', str(rh)); console.log('     guest reroll', str(rg));
      if (rg) {
        rec('3.reroll.guest-free', 'own', rg.cost1 === 0 && rg.c1 === rg.c0 && rg.rr1 === rg.rr0 + 1 && rg.cost2 === 0 && rg.c2 === rg.c1 && rg.rr2 === rg.rr0 + 2, "the guest's first two rerolls (the room's and its meta's): free, the piece's count up", null, rg);
        rec('3.reroll.guest-paid', 'own', rg.cost3 > 0, 'the third has a price', null, rg.cost3);
      } else rec('3.reroll.guest', 'own', false, 'the guest has a piece with an enchantment to reroll', null, rg);
      if (rh) rec('3.reroll.host-paid', 'own', rh.cost1 === 0 && rh.c1 === rh.c0 && rh.cost2 > 0 && rh.c2 === rh.c1 - rh.cost2, "the host's first reroll is the room's free one, its second paid (no meta of its own)", rh, null);
      else rec('3.reroll.host', 'own', true, 'the host wears nothing to reroll (a mage with no meta armour)', null, null, 'info');
      const mf = await both('return G.game.run.metaFree || null;');
      // (spent, it notes the area it was spent in and how many: free again in the next area - meta.js M.useFree)
      const fa = await g.eval('G.game.area');
      rec('3.metaFree', 'own', (!rh || (mf[0] && mf[0].forge === fa && mf[0].forgeN === 1)) && mf[1] && mf[1].forge === fa && mf[1].forgeN === 2, 'the free rerolls are counted on each player in this area (GM.run.metaFree: the area, how many)', mf[0], mf[1], 'the guest in area ' + fa);
      // ---- what the host draws of the guest's armour, broken, mended, taken off ----
      if (rg) {
        const sl = rg.slot;
        const look = async () => { await sleep(900); const a = await h.J("const rp = G.Coop.players.get(1); return [rp.ar, rp.body && rp.body.J ? rp.body.J.alCode : null];"); return a; };
        const code = () => g.eval('G.ArmorLook.code(G.player.equip)');
        await g.eval(`(() => { const o = G.player.equip['${sl}']; o.dur = 0; o.broken = true; G.player.recalc(); })(); 1`);
        const cb = await code(), lb = await look();
        rec('3.look.broken', 'same', lb[0] === cb && lb[1] === cb, "a piece broken: the host draws it broken", lb, cb);
        await g.eval(`(() => { G.Forge.repair([G.player.equip['${sl}']]); })(); 1`);
        const cr = await code(), lr = await look();
        rec('3.look.repaired', 'same', lr[0] === cr && lr[1] === cr && !(await g.eval(`!!G.player.equip['${sl}'].broken`)), 'mended at the workshop: drawn whole again', lr, cr);
        await g.eval(`window.__off = G.player.equip['${sl}']; G.player.equip['${sl}'] = null; G.player.recalc(); 1`);
        const co = await code(), lo = await look();
        rec('3.look.removed', 'same', lo[0] === co && lo[1] === co, 'taken off: gone from the host\'s picture', lo, co);
        await g.eval(`G.player.equip['${sl}'] = window.__off; G.player.recalc(); 1`);
      }
      afterForge = await g.J('return SA.me();');
    });

    // ================= 4. the dojo =================
    await phase('dojo', async () => {
      await go(3, 'dojo');
      const ok = await both('return G.game.stage;');
      const up = async (p) => p.J('const s = G.player.skills[1], c0 = G.game.run.coins, lv0 = s.lv | 0, cost = G.Areas.skillUpCost(s), r = G.Areas.skillUp(1, "🤺"); return { r, lv0, lv1: s.lv | 0, paid: c0 - G.game.run.coins, cost, maxCd: s.maxCd };');
      const ug = await up(g), uh = await up(h);
      rec('4.skillup.guest', 'own', ug.r && ug.lv1 === ug.lv0 + 1 && ug.paid === ug.cost, "the guest's skill one level up, paid at its price", uh, ug, 'stage ' + ok.join('/'));
      const ms = await both('return { slots: G.player.skills.length, max: G.player.maxSkills() };');
      rec('4.slots', 'same', ms[0].max === 4 && ms[1].max === 4 && ms[0].slots === ms[1].slots, 'four skill slots on both', ms[0], ms[1]);
      // after a change of area, does the guest's level stay (nothing of the host's writes over it)?
      afterForge = afterForge || null;
    });

    // ================= 5. the armoury: each its own =================
    await phase('arsenal', async () => {
      await go(4, 'arsenal');
      await h.until('G.Arsenal.state() && G.Arsenal.state().offers.length > 0', 15000).catch(() => {});
      await g.until('G.Arsenal.state() && G.Arsenal.state().offers.length > 0', 15000).catch(() => {});
      const st = (p) => p.J('const S = G.Arsenal.state(); return S ? { ids: (G.game.run.ars || {}).ids, took: (G.game.run.ars || {}).took, offers: S.offers.map((o) => o.i) } : null;');
      const s0 = [await st(h), await st(g)];
      console.log('     armoury', str(s0));
      const wg0 = await g.eval('G.player.weapons.length + (G.player.melee ? 1 : 0)');
      const tg = s0[1] && s0[1].offers.length ? await g.eval(`G.Arsenal.take(${s0[1].offers[0]})`) : false;
      await sleep(900);
      const s1 = [await st(h), await st(g)];
      rec('5.guest-takes', 'own', !!tg && s1[1].took >= 0 && s1[0].took === s0[0].took, "the guest takes a weapon: its own armoury marks it, the host's plinths stay as they were", s1[0], s1[1]);
      const th = s1[0] && s1[0].offers.length ? await h.eval(`G.Arsenal.take(${s1[0].offers[0]})`) : false;
      await sleep(900);
      const s2 = [await st(h), await st(g)];
      rec('5.host-takes', 'own', !!th && s2[0].took >= 0 && s2[1].took === s1[1].took, "the host takes one: the guest's stays as it was", s2[0], s2[1]);
      rec('5.offers', 'own', true, 'what lay on the plinths (each drawn from its own weapons and luck)', s0[0] && s0[0].ids, s0[1] && s0[1].ids, 'info');
      const wg1 = await g.eval('G.player.weapons.length + (G.player.melee ? 1 : 0)');
      rec('5.guest-weapon', 'own', !tg || wg1 >= wg0, "the guest carries what it took", wg0, wg1);
    });
    // ================= 8. back in after the clear (the armoury: its gates are a real draw of three) =================
    await phase('rejoin-clear', async () => {
      if ((await h.eval('G.game.stage')) !== 'arsenal') { rec('8.rejoin-clear', 'test', false, 'not in the armoury', null, null); return; }
      const took0 = await g.eval('(G.game.run.ars || {}).took');
      // (the host's copy of the guest - every 20 s - taken after the weapon was)
      await h.eval('window.__svN = 0; if (!window.__svW) { window.__svW = 1; const f = G.Coop.handlers.sv; G.Coop.handlers.sv = function () { window.__svN++; return f.apply(this, arguments); }; } 1');
      await h.until('window.__svN > 0', 30000);
      const pre = await g.J('return { me: SA.me(), save: SA.save(), exits: SA.exits(), cleared: G.game.areaCleared };');
      await g.close();
      await sleep(1500);
      await h.eval('for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: "clear" }, 0); } if (!G.game.areaCleared) G.game.clearArea(); SA.play()');
      await sleep(3000);
      // (asked again once they are open, as keepfigs.js does 5 s into an area: the same answer, not a new draw)
      const again = await h.J('return { a: G.Areas.rollGates(G.game.area + 1), b: G.Areas.rollGates(G.game.area + 1), open: SA.exits() };');
      rec('1.gates.again', 'own', again.open.length > 0 && again.open.every((t, i) => t === again.a[i % again.a.length] && t === again.b[i % again.b.length]), 'the gates open: a draw asked for again is what they show', again.open, again.a);
      await reopenGuest();
      await g.until('G.game.areaCleared && SA.exits().length > 0', 15000).catch(() => {});
      const ex = await both('return SA.exits();');
      rec('1.gates.rejoin', 'same', ex[0].length > 0 && eqJ(ex[0], ex[1]), 'back in after the clear: the same gates as the host\'s', ex[0], ex[1], 'before the line was lost the guest saw ' + str(pre.exits) + (pre.cleared ? ' (already open)' : ''));
      const gs = await both('return G.game.run.gateSeen || null;');
      rec('8.rejoin.gateSeen', 'same', eqJ(gs[0], gs[1]), "back in: the run's note of the gates offered (gateSeen: the weights of later draws)", gs[0], gs[1]);
      const took1 = await g.J('const S = G.Arsenal.state(); return { took: (G.game.run.ars || {}).took, offers: S ? S.offers.map((o) => o.i) : null };');
      rec('8.rejoin.arsenal', 'own', took1.took === took0, 'back in, in the armoury: the weapon already taken stays taken (GM.run.ars)', took0, took1);
      const post = await g.J('return { me: SA.me(), save: SA.save() };');
      rec('8.rejoin.weapons-arsenal', 'own', eqJ(pre.me.w, post.me.w) && pre.me.m === post.me.m, 'back in: the weapon taken in the armoury is still carried', [pre.me.w, pre.me.m], [post.me.w, post.me.m]);
    });

    // ================= 2. enrage, 8. rejoin =================
    let pre = null;
    await phase('enrage', async () => {
      await go(5, 'combat');
      // (the persistence of the guest's own changes over several areas)
      const now = await g.J('return SA.me();');
      console.log('     the guest\'s lanterns spent: after the workshop', afterForge && afterForge.lanterns, '/ now', now.lanterns, str(await g.J('return window.__lan || null;')));
      if (afterForge) rec('3.persist', 'own', eqJ(now.eq, afterForge.eq), "the guest's rerolled armour is still as it left the workshop, two areas on (nothing of the host's wrote over it)", null, [afterForge.eq, now.eq].map((e) => Object.values(e).filter(Boolean).map((o) => o.id + ':' + o.rr + ':' + o.e.join('|'))));
      await h.gameFor(3, 60000).catch(() => {});
      await h.until('G.game.objective && G.game.objective.waves && G.game.objective.wave > 0', 30000).catch(() => {});
      await h.eval('G.game.enrage.t = 1e4; SA.play()');
      await h.until('G.game.enrage.lv > 0', 15000).catch(() => {});
      await g.until(`G.game.enrage.lv === ${await h.eval('G.game.enrage.lv')}`, 8000).catch(() => {});
      const en = await both('return G.game.enrage.lv + "/" + G.game.enrage.dmg;');
      rec('2.enrage', 'same', en[0] === en[1] && !/^0\//.test(en[0]), 'enrage (hard): the host\'s level and damage reach the guest', en[0], en[1]);
    });
    // ================= C3. the frenzy's clock while the host has a menu up =================
    await phase('clock', async () => {
      const st0 = await h.J('const E = G.game.enrage; return { on: E.on, lv: E.lv, stage: G.game.stage, cleared: G.game.areaCleared };');
      await h.eval("G.game.state = 'paused'; 1");
      const t0 = await h.eval('G.game.enrage.t'), T0 = Date.now();
      await h.eval('window.__fr = 0; { const f = () => { window.__fr++; if (window.__fr > 0) requestAnimationFrame(f); }; requestAnimationFrame(f); } 1');
      await sleep(2500);
      const t1 = await h.eval('G.game.enrage.t'), T1 = Date.now(), s1 = await h.eval('G.game.state'), fr = await h.eval('const n = window.__fr; window.__fr = -1e9; n');
      await h.eval('SA.play()');
      const real = (T1 - T0) / 1000;
      // (a frame moves the game 0.05 s at most: on a machine with much else to do its clock falls behind the wall's)
      rec('C3.enrage-clock', 'own', st0.on && t1 - t0 > Math.max(0.2, Math.min(real * 0.5, fr * 0.05 * 0.6)), "the frenzy's clock runs on while the host has a menu up (in co-op time stops for nobody's menu)", [Math.round(t0 * 10) / 10, Math.round(t1 * 10) / 10], null, `${real.toFixed(1)} s real, ${fr} frames, the host's state ${s1}, ${str(st0)}`);
    });
    // ================= B4/B5. a foe's blow on the guest: whose thorns answer it, and what a foe that drinks blood takes =================
    await phase('thorns', async () => {
      const gid = await guestId();
      // (the guest on the area's own way in, as the host's foes walk to it: not on a pillar's top or a ledge it was left on, where a foe below
      // stands under it for the whole phase - seen once, three skeletons under it for 20 s, no blow)
      await g.eval('(() => { const w = G.world, P = G.player; if (w && w.spawn) { P.pos.set(w.spawn.x, (w.spawn.y || 0) + 0.5, w.spawn.z); P.vel.set(0, 0, 0); w.depenetrate(P.pos, P.hw, P.height); } })(); 1'); await sleep(800);
      // the guest takes real blows here (not unhurt: its armour and thorns at work), but is never brought down - full before and after each
      await g.eval(`(() => { window.__dp = []; window.__gth = 0; if (!window.__dpW) { window.__dpW = 1; const C = G.combat, P = G.player, d0 = C.damagePlayer, e0 = C.damageEnemy;
        C.damagePlayer = function (a, i) { const k = window.__keep; if (k) P.hp = 1e7; const r = d0.apply(this, arguments); if (k) { window.__dp.push([i && i.src, Math.round(a * 100) / 100, Math.round(r * 100) / 100, window.__inDmg ? 1 : 0]); P.hp = P.stats.maxHp; P.dead = false; } return r; };
        C.damageEnemy = function (e, a, i) { if (i && i.sk === 'thornarmor') window.__gth++; return e0.apply(this, arguments); };
        // (which blows came down the wire from the host's foes - client.js K.handlers.dmg, the one place the share K._tk is worked out - and which were
        // this page's own: a foe's shot flying on this page)
        const H = G.Coop.handlers, h0 = H.dmg; H.dmg = function () { window.__inDmg = 1; try { return h0.apply(this, arguments); } finally { window.__inDmg = 0; } }; } })(); G.game.dev = null; G.player.invulnT = 0; window.__keep = 1; 1`);
      // (on the host: each blow a foe lands on the guest - through the swap, host.js withTarget - and any thorns it takes back in that moment)
      await h.eval(`(() => { window.__th = []; if (!window.__thW) { window.__thW = 1; const C = G.combat, K = G.Coop, d0 = C.damagePlayer, e0 = C.damageEnemy; let att = null;
        C.damagePlayer = function (a, i) { const r = d0.apply(this, arguments); if (K.swap && i && i.attacker) { att = i.attacker; window.__th.push(['hit', i.attacker._nid, i.src, Math.round(a * 100) / 100, Math.round(r * 1000) / 1000, K.swap.tk]); } return r; };
        C.damageEnemy = function (e, a, i) { if (K.swap && e === att && i && i.src === 'skill' && i.proc) window.__th.push(['thorn', e._nid, Math.round(a * 100) / 100]); return e0.apply(this, arguments); }; } })(); 1`);
      // foes that strike in close, put on the far side of the guest from the host (so the guest is the one they go for)
      const place = () => h.J(`const K = G.Coop, rp = K.players.get(${gid}), P = G.player; if (!rp || !rp.to) return null;
        // (the attacks whose blow is a close one - 'melee', what thorns answer; a slime's bounce and a slam land as 'aoe')
        const MELEE = ['lunge', 'pounce', 'slash', 'dashslash', 'charge'];
        const ok = (e) => e.alive && !e.dying && !e.ally && !e.custom && !e.isBoss && e._nid > 0 && MELEE.includes(e.def.attack);
        let dx = rp.to.x - P.pos.x, dz = rp.to.z - P.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (l < 0.01) { dx = 1; dz = 0; }
        // (whatever the area holds: two skeletons brought in by the guest, once - the area's own may all be slimes and fliers)
        const sk = G.ENEMY_BY_ID.skeleton_normal || Object.values(G.ENEMY_BY_ID).find((d) => d.attack === 'slash' && !d.special && !d.boss);
        if (!window.__skel && sk) { window.__skel = []; for (let i = 0; i < 2; i++) { const e = G.game.spawnEnemy({ def: sk, at: { x: rp.to.x + dx * 1.2 + dz * (i - 0.5), y: rp.to.y, z: rp.to.z + dz * 1.2 - dx * (i - 0.5) } }); if (e) e._audit = 1; window.__skel.push(e ? [e.def.id, e.state, !!e.alive] : null); } }
        const near = (e) => Math.hypot(e.pos.x - rp.to.x, e.pos.z - rp.to.z) - (e._audit ? 100 : 0);
        const fs = G.enemies.list.filter(ok).sort((a, b) => near(a) - near(b)).slice(0, 3);
        // (moved only when it has drifted off, or onto the very spot: one in the middle of its blow is left to land it. One standing in the guest
        // has no way it faces it, and its swing never meets it - seen once, three skeletons on the spot for the whole 20 s)
        // (each told the guest is the one to go for - as a guest's shot gives it away, host.js pick: the two may stand on one spot)
        fs.forEach((e) => { e.spotT = 5; e._spotBy = ${gid}; });
        fs.forEach((e, i) => { const d = Math.hypot(e.pos.x - rp.to.x, e.pos.z - rp.to.z); if (e.attackState || (d < 2.6 && d > 0.5)) return; const a = (i - 1) * 0.6, cx = dx * Math.cos(a) - dz * Math.sin(a), cz = dx * Math.sin(a) + dz * Math.cos(a); e.pos.set(rp.to.x + cx * 1.4, rp.to.y + 0.05, rp.to.z + cz * 1.4); if (e.vel) e.vel.set(0, 0, 0); if (!(e.atkCd < 0.3)) e.atkCd = 0.2; });
        const al = G.enemies.list.filter((e) => e.alive && !e.dying);
        return { fs: fs.map((e) => [e._nid, e.def.id, e.def.attack, e.state, Math.round(Math.hypot(e.pos.x - rp.to.x, e.pos.z - rp.to.z) * 10) / 10, Math.round((e.pos.y - rp.to.y) * 10) / 10, e.hasLOS ? 1 : 0]), gy: Math.round(rp.to.y * 10) / 10, alive: al.length, kinds: [...new Set(al.map((e) => e.def.attack))], sk: sk && sk.id, spawned: window.__skel || null, ours: G.enemies.list.filter((e) => e._audit).map((e) => [e._nid, !!e.alive, e.state]) };`);
      const blows = async (n, ms) => { const T = Date.now(); let fs = null; while (Date.now() - T < ms) { fs = await place(); await h.eval('SA.play()'); await g.eval('SA.play()'); await sleep(400); const k = await h.eval("window.__th.filter((r) => r[0] === 'hit' && r[2] === 'melee').length"); if (k >= n) break; } console.log('     foes put by the guest', str(fs)); return fs && fs.fs; };
      // ---- B4 (a): the host in its thorns, the guest not: a blow on the guest is not answered by the host's thorns ----
      await h.eval("G.combat.temp('thornarmor', 120, { armor: 0.35 }, '🌵'); 1"); await g.eval("G.combat.untemp('thornarmor'); 1");
      await sleep(600);
      const fsA = await blows(2, 20000);
      const thA = await h.J('return window.__th.slice();');
      const hitsA = thA.filter((r) => r[0] === 'hit' && r[2] === 'melee').length, thornA = thA.filter((r) => r[0] === 'thorn').length;
      rec('B4.host-thorns', 'own', hitsA > 0 && thornA === 0, "the host in 茨の鎧, the guest not: a foe's close blow on the guest takes no thorns back on the host", { hits: hitsA, thorns: thornA }, null, 'foes ' + str(fsA));
      // ---- B4 (b): the guest in its thorns: each close blow on it is answered once, on its own page (combat.js damagePlayer) ----
      await h.eval("G.combat.untemp('thornarmor'); window.__th = []; 1"); await g.eval("G.combat.temp('thornarmor', 120, { armor: 0.35 }, '🌵'); window.__gth = 0; 1");
      await h.until(`(G.Coop.players.get(${gid}).ps & 128) > 0`, 8000).catch(() => {});
      await h.eval('window.__th = []; 1');
      const fsB = await blows(2, 20000);
      const thB = await h.J('return window.__th.slice();');
      const hitsB = thB.filter((r) => r[0] === 'hit' && r[2] === 'melee').length, thornB = thB.filter((r) => r[0] === 'thorn').length;
      const backB = await g.eval('window.__gth');
      rec('B4.guest-thorns', 'own', hitsB > 0 && thornB === 0 && Math.abs(backB - hitsB) <= 1, "the guest in 茨の鎧: each foe's close blow on it is answered once, by the guest's own page", { hits: hitsB, thorns: thornB, ps128: await h.eval(`(G.Coop.players.get(${gid}).ps & 128) > 0`) }, { reflectedOnGuest: backB }, 'foes ' + str(fsB));
      // ---- B5: what the host counts the guest to have lost (a foe that drinks blood heals by it): the blow times the share the guest said ----
      await sleep(800);
      const tkH = await h.eval(`G.Coop.players.get(${gid}).tk`), tkG = await g.eval('G.Coop._tk'), dpG = await g.J('return window.__dp.slice(-20);');
      const all = thA.concat(thB).filter((r) => r[0] === 'hit'), bad = all.filter((r) => typeof r[5] === 'number' && Math.abs(r[4] - r[3] * r[5]) > 0.02);
      // (the share said is what the guest really lost of the last blow sent to it - the frenzy and its weakness to one close by in it)
      const lastG = dpG.filter((r) => r[3] && r[0] !== 'dot' && r[1] > 0).pop(), want = lastG ? Math.round(Math.min(5, lastG[2] / lastG[1]) * 20) / 20 : null;
      rec('B5.tk', 'same', typeof tkG === 'number' && tkH === tkG && want !== null && Math.abs(tkG - want) <= 0.051 && all.length > 0 && !bad.length, "a blow on the guest as the host counts it = the blow times the share the guest's armour lets through (rp.tk = the guest's K._tk)", { tk: tkH, hits: all.slice(-4) }, { tk: tkG, taken: dpG }, bad.length ? 'off: ' + str(bad.slice(0, 3)) : '');
      // (back as the other phases want it: both unhurt, nobody in thorns)
      await h.eval("G.combat.untemp('thornarmor'); 1");
      await g.eval("G.combat.untemp('thornarmor'); window.__keep = 0; G.game.dev = { god: true, speed: 1 }; G.player.hp = G.player.stats.maxHp; 1");
    });
    await phase('rejoin', async () => {
      // (the host's foes held still meanwhile: one that falls while the guest is away or coming back pays the guest its coins and may drop
      // something - its coins and the host's list of things would no longer be the ones the line was lost with. devmode.js freeze)
      await h.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1');
      // the host's copy of the guest (K.saved, every 20 s): wait for a fresh one, then change something on the guest at once, then lose the line
      await h.eval('window.__svN = 0; if (!window.__svW) { window.__svW = 1; const f = G.Coop.handlers.sv; G.Coop.handlers.sv = function () { window.__svN++; return f.apply(this, arguments); }; } 1');
      await h.until('window.__svN > 0', 30000);
      // (what the host is sent of the guest from here on, and when the area's clear comes: [coins, ms, cleared])
      await h.eval("window.__svL = []; window.__clT = null; if (!window.__svLW) { window.__svLW = 1; const f = G.Coop.handlers.sv; G.Coop.handlers.sv = function (m) { window.__svL.push([m && m.d && m.d.coins, Math.round(performance.now()), !!G.game.areaCleared]); return f.apply(this, arguments); }; const s0 = G.Coop.send; G.Coop.send = function (m) { if (m && m.t === 'clear' && window.__clT === null) window.__clT = Math.round(performance.now()); return s0.apply(this, arguments); }; } 1");
      // (a coin got a moment before - a kill pays one - and its copy sent: the reroll is paid well within the 0.1 s the gains are held to, and
      // the page closed at once. What is paid still goes before the page is gone: client.js saveMe)
      pre = JSON.parse(await g.eval(`(async () => { G.game.run.coins += 3; await new Promise((r) => setTimeout(r, 15));
        const FG = G.Forge, it = FG.rerollTargets().find((x) => (x.ench || []).length); let o = null; if (it) { const c = FG.roll(it, 0); o = { id: it.id, rr: it.rr | 0 }; } return JSON.stringify({ me: SA.me(), roll: o, save: SA.save(), ac: !!G.game.areaCleared }); })()`));
      const lvBefore = await h.eval('G.game.enrage.lv');
      const gid0 = await guestId();
      const closeT = await h.eval('Math.round(performance.now())');
      await g.close();
      await sleep(4000);
      await reopenGuest();
      await h.until('G.Coop.players.size === 2', 20000).catch(() => {});
      await sleep(1500);
      const post = await g.J('return { me: SA.me(), save: SA.save(), w: SA.world(), fp: G.Coop.fpOk, cl: window.__cl, ac: !!G.game.areaCleared };');
      const hac = await h.eval('!!G.game.areaCleared');
      const svl = await h.eval("JSON.stringify({ sv: window.__svL, clT: window.__clT, why: G.game.objective && G.game.objective.kind })");
      const wh = await h.J('return SA.world();');
      rec('8.rejoin.world', 'same', post.fp === true && post.w.area === wh.area && post.w.stage === wh.stage && post.w.seed === wh.seed, 'back in: the same area and world', [wh.area, wh.stage, wh.fp], [post.w.area, post.w.stage, post.w.fp], 'its own check as it came in (K.fpOk): ' + post.fp + ', now ' + wh.fi + ' / ' + post.w.fi);
      rec('8.rejoin.class', 'own', post.me.cls === pre.me.cls, 'back in: the same class', pre.me.cls, post.me.cls);
      rec('8.rejoin.coins', 'own', post.me.coins === pre.me.coins, 'back in: the coins it had when the line was lost (a reroll paid just before: within the 20 s between copies)', pre.me.coins, post.me.coins, 'cleared before ' + pre.ac + ', now host ' + hac + ' guest ' + post.ac + '; paid since it came back [amount, why, coins after, cleared, stage] ' + JSON.stringify(post.cl) + '; the host was sent [coins, ms, cleared] / its clear at ms / the objective ' + svl + ', the line lost at ' + closeT);
      if (pre.roll) {
        const it = Object.values(post.me.eq).find((o) => o && o.id === pre.roll.id);
        rec('8.rejoin.reroll-count', 'own', it && it.rr === pre.roll.rr, "back in: the piece's reroll count as it was (it.rr: the price of the next reroll)", pre.roll.rr, it ? it.rr : null);
      }
      const eqIds = (m) => Object.values(m.eq).filter(Boolean).map((o) => o.id + ':' + o.e.join('|')).sort();
      rec('8.rejoin.armor', 'own', eqJ(eqIds(pre.me), eqIds(post.me)), 'back in: the armour worn and its enchantments', eqIds(pre.me), eqIds(post.me));
      rec('8.rejoin.skills', 'own', eqJ(pre.me.sk, post.me.sk), 'back in: the skills and their levels', pre.me.sk, post.me.sk);
      rec('8.rejoin.weapons', 'own', eqJ(pre.me.w, post.me.w), 'back in: the guns carried', pre.me.w, post.me.w);
      rec('8.rejoin.metaFree', 'own', eqJ(pre.me.metaFree, post.me.metaFree), 'back in: the free reroll already spent stays spent (GM.run.metaFree)', pre.me.metaFree, post.me.metaFree);
      rec('8.rejoin.gateSeen-uncleared', 'own', eqJ(await h.eval('JSON.stringify(G.game.run.gateSeen || null)'), JSON.stringify(post.me.gateSeen)), "back in: the run's note of the gates offered (gateSeen) matches the host's", await h.J('return G.game.run.gateSeen || null;'), post.me.gateSeen);
      rec('8.rejoin.records', 'own', post.save.runs === pre.save.runs, 'back in: the save does not count a second run (records.runs)', pre.save.runs, post.save.runs);
      const lvNow = await h.eval('G.game.enrage.lv');
      rec('2.enrage.rejoin', 'same', post.me.en.lv === lvNow, "back in: the enrage the host's foes are at (the guest takes the host's blows times its own GM.enrage.dmg)", lvNow + ' (was ' + lvBefore + ')', post.me.en.lv);
      console.log('     guest ids', gid0, '->', await guestId(), '/ the guest\'s lanterns spent before and after', pre.me.lanterns, post.me.lanterns, '/ revives', pre.me.revives, post.me.revives, '/ downs since the page was up', str(await g.J('return window.__dn || null;')));
      await h.eval('G.game.dev = { god: true, speed: 1 }; G.game.enemyTimeScale = 1; 1');
      await h.eval('for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: "clear" }, 0); } G.game.clearArea(); SA.play()');
      await sleep(1500);
    });

    // ================= 1/2. the guardian =================
    await phase('boss', async () => {
      await go(7, 'boss');
      console.log('     in the guardian\'s area', str(await h.J('return [G.game.area, G.game.stage, !!G.world.arenaCenter, G.world.ledgeZ, G.world.arenaD];')));
      await h.eval('(() => { const w = G.world; G.player.pos.set(w.arenaCenter.x, 0.2, (w.ledgeZ || w.arenaD) - 6); G.player.grounded = true; SA.play(); })(); 1');
      await h.until('!!G.bosses.active', 30000);
      console.log('     the guardian is up on the host');
      await g.until('!!G.bosses.active', 30000);
      await sleep(1500);
      const bq = 'const b = G.bosses.active; return { id: b.def && b.def.id, lv: b.level, maxHp: Math.round(b.maxHp), hp: Math.round(b.hp), dmgScale: b.dmgScale, parts: b.parts.length, pmax: b.parts.map((p) => Math.round(p.maxHp || 0)) };';
      const [bh, bg] = await both(bq);
      for (const k of ['id', 'maxHp', 'parts', 'pmax']) rec('2.boss.' + k, 'same', eqJ(bh[k], bg[k]), 'the guardian: ' + k, bh[k], bg[k]);
      rec('2.boss.hp', 'same', Math.abs(bh.hp - bg.hp) <= Math.max(2, bh.maxHp * 0.01), 'the guardian: health now', bh.hp, bg.hp);
      rec('2.boss.dmgScale', 'same', bh.dmgScale === bg.dmgScale || bg.dmgScale === undefined, "the guardian's damage scale (the guest's copy does not hit: the host's does)", bh.dmgScale, bg.dmgScale, 'info');
      await h.eval('(() => { const b = G.bosses.active; b.hp = 0; b.kill(); })(); 1');
      const chests = "return G.world.interactables.map((it, i) => it.type === 'chest' && it.tier === 3 ? [i, it.owner, Math.round(it.pos.x * 10), Math.round(it.pos.z * 10)] : null).filter(Boolean);";
      for (const p of [h, g]) await p.until(`(() => { ${chests} })().length >= 2`, 60000).catch(() => {});
      const [ch0, ch1] = await both(chests);
      rec('9.boss-chests', 'same', ch0.length === 2 && eqJ(ch0, ch1), "the guardian's chests: one for each, the same on both", ch0, ch1);
    });

    // ================= 6. the end of the run: each save its own =================
    await phase('victory', async () => {
      await playBoth();
      const s0 = await both('return SA.save();');
      const lan = await both('return [G.game.run.lanterns || 0, window.__lan || null];');
      rec('6.award.lanterns', 'own', true, 'lanterns spent in the run by each, and where (each its own: the award is x1.2 without one)', lan[0], lan[1], 'info');
      await h.eval('G.game.victory(); 1');
      await g.until('G.game.won', 20000).catch(() => {});
      await sleep(800);
      const s1 = await both('return SA.save();');
      const last = await both('const L = G.Meta.last; return L ? { end: L.end, total: L.total, paid: !!(G.game.run && G.game.run.metaPaid) } : null;');
      rec('6.award.end', 'same', last[0] && last[1] && last[0].end === 'clear' && last[1].end === 'clear', 'the clear: each page pays its own player (M.last.end)', last[0], last[1]);
      rec('6.award.points', 'own', last[0] && last[1] && s1[0].got - s0[0].got === last[0].total && s1[1].got - s0[1].got === last[1].total, 'the points go into each one\'s own save, once (got +total)', [s0[0].got, s1[0].got], [s0[1].got, s1[1].got]);
      rec('6.award.same-run', 'same', last[0] && last[1] && last[0].total === last[1].total, 'the same run, the same award (difficulty, guardians, lanterns alike)', last[0] && last[0].total, last[1] && last[1].total);
      const cl = (s) => (s.clears || {}).hard | 0;
      rec('6.records.clears', 'own', cl(s1[0]) === cl(s0[0]) + 1 && cl(s1[1]) === cl(s0[1]) + 1, 'each save marks the clear of hard once', [cl(s0[0]), cl(s1[0])], [cl(s0[1]), cl(s1[1])]);
      rec('6.records.bestArea', 'own', true, 'the deepest area each save holds', s1[0].bestArea, s1[1].bestArea, 'info');
      rec('6.records.runs', 'own', s1[1].runs === s1[0].runs, 'runs counted by the end (the host started one; the guest started the same one and came back into it - one run each)', s1[0].runs, s1[1].runs, 'compare 8.rejoin.records');
    });

    // ================= C3. everyone down: each page pays its run once =================
    await phase('wipe', async () => {
      for (const p of [h, g]) await p.eval("(() => { const b = document.getElementById('v-title'); if (b) b.click(); })(); 1");
      await h.until('G.Coop.hall && G.Lobby.active', 30000).catch(() => {});
      await g.until('G.Coop.hall && G.Lobby.active', 30000).catch(() => {});
      await sleep(1500);
      await h.eval('G.Coop.begin(); 1');
      await g.until('G.Coop.live && G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
      for (const p of [h, g]) await p.running();
      await godBoth(true); await playBoth();
      // (deep enough that a death pays something: a guardian behind it)
      await go(8, 'combat');
      // (the payments and the bests written, counted on each page)
      for (const p of [h, g]) await p.eval("window.__aw = []; window.__rr = 0; if (!window.__awW) { window.__awW = 1; const a0 = G.Meta.award; G.Meta.award = function (r) { window.__aw.push(r && r.end); return a0.apply(this, arguments); }; const r0 = G.game.recordRun; G.game.recordRun = function () { window.__rr++; return r0.apply(this, arguments); }; } 1");
      const s0 = await both('return SA.save();');
      const gid = await guestId();
      for (const p of [h, g]) await p.eval('G.game.dev = null; G.player.invulnT = 0; G.player.revives = 0; 1');
      const down = "(() => { const P = G.player; P.invulnT = 0; P.hp = 1; G.combat.damagePlayer(1e5, { src: 'melee', fixed: true }); })(); 1";
      await g.eval(down);
      await g.until('G.player.dead', 8000).catch(() => {});
      await h.until(`!!(G.Coop.players.get(${gid}) || {}).dead`, 8000).catch(() => {});
      await h.eval(down);
      const endT = "/全滅/.test((document.querySelector('#coop-back .ne-jp b') || {}).textContent || '')";
      await h.until(endT, 15000).catch(() => {});
      await g.until(endT, 15000).catch(() => {});
      await sleep(800);
      const s1 = await both('return SA.save();');
      const st = await both(`const L = G.Meta.last; return { shown: ${endT}, end: L && L.end, total: L && L.total, aw: window.__aw.slice(), rr: window.__rr, paid: !!(G.game.run && G.game.run.metaPaid) };`);
      for (const [i, who] of [[0, 'host'], [1, 'guest']]) {
        const o = st[i];
        rec('C3.wipe.' + who, 'own', o.shown && o.end === 'death' && eqJ(o.aw, ['death']) && o.total > 0 && s1[i].got - s0[i].got === o.total && o.rr === 1 && s1[i].runs === s0[i].runs,
          `everyone down: the ${who}'s page shows 全滅, pays its run once as a death (M.award) and writes its bests once (recordRun); no run counted again`, i ? null : { o, got: [s0[i].got, s1[i].got], runs: [s0[i].runs, s1[i].runs] }, i ? { o, got: [s0[i].got, s1[i].got], runs: [s0[i].runs, s1[i].runs] } : null);
      }
      rec('C3.wipe.same-run', 'same', st[0].total === st[1].total, 'the same run, the same payment (neither spent a lantern)', st[0].total, st[1].total);
      // (back to the hall from the result: not paid a second time on the way out)
      for (const p of [h, g]) await p.eval("(() => { const b = document.getElementById('coop-tohall'); if (b) b.click(); })(); 1");
      await h.until('G.Coop.hall && G.Lobby.active', 30000).catch(() => {});
      await g.until('G.Coop.hall && G.Lobby.active', 30000).catch(() => {});
      await sleep(800);
      const s2 = await both('return SA.save();'), aw2 = await both('return window.__aw.slice();');
      rec('C3.wipe.back-to-hall', 'own', eqJ(aw2[0], ['death']) && eqJ(aw2[1], ['death']) && s2[0].got === s1[0].got && s2[1].got === s1[1].got, 'back to the hall after the wipe: nothing paid again', { aw: aw2[0], got: s2[0].got }, { aw: aw2[1], got: s2[1].got });
    });

    // ================= 6. a guest let go by the host: its run's points =================
    await phase('gone', async () => {
      for (const p of [h, g]) await p.eval("(() => { const b = document.getElementById('v-title'); if (b) b.click(); })(); 1");
      await h.until('G.Coop.hall && G.Lobby.active', 30000).catch(() => {});
      await g.until('G.Coop.hall && G.Lobby.active', 30000).catch(() => {});
      await sleep(1500);
      await h.eval('G.Coop.begin(); 1');
      await g.until('G.Coop.live && G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
      for (const p of [h, g]) await p.running();
      await godBoth(true); await playBoth();
      await go(8, 'combat');
      const before = await g.J('return { got: G.Meta.got(), paid: !!G.game.run.metaPaid, area: G.game.area, would: (() => { const r = G.Meta.calc({ diff: G.game.run.diff || G.Run.cur, bosses: Math.floor((Math.max(1, G.game.area) - 1) / G.Run.CYCLE), clear: false, lanterns: G.game.run.lanterns || 0, lanternsOn: G.Run.revivesAllowed() }); if (G.Meta.timeBonus) G.Meta.timeBonus(r, G.game.run, Math.max(1, G.game.area | 0), false); return r.total; })() };');
      const gid = await guestId();
      await h.eval(`G.Coop.send({ t: 'gone' }, ${gid}); 1`);
      // (let go: it waits to come back in - and gives it up for its hall: coop/back.js. The run's numbers first, then the way there)
      await g.until("!!document.querySelector('#coop-back [data-bk=hall]')", 10000);
      await g.eval("document.querySelector('#coop-back [data-bk=hall]').click(); 1");
      await g.until("!!document.querySelector('#coop-back .ne-room.out .btn')", 10000);
      const shown = await g.J('return { title: (document.querySelector("#coop-back .ne-jp b") || {}).textContent || "", paid: !!G.game.run.metaPaid, got: G.Meta.got() };');
      await g.eval("window.__was = 1; document.querySelector('#coop-back .ne-room.out .btn').click(); 1");
      await g.until('!window.__was && window.G && G.Lobby && G.Lobby.active', 60000).catch(() => {});
      await sleep(800);
      // (the run's time multiplies what is due - meta.js M.timeBonus: counted in what was due before the cut, the few seconds between far
      // from where the bonus starts to fall)
      const after = await g.J('return { got: G.Meta.got() };');
      rec('6.award.cut-off', 'own', after.got - before.got === before.would && before.would > 0, "a guest cut off (the host let it go) who goes back to the hall: its run's points (as a quit would pay, the run's time counted)", null, { before: before.got, after: after.got, due: before.would, screen: shown });
    });

    // ================= errors =================
    rec('errors.host', 'test', !h.errs.length, 'no errors on the host page', h.errs.slice(0, 3), null);
    rec('errors.guest', 'test', !g.errs.length, 'no errors on the guest page', null, g.errs.slice(0, 3));
  } catch (e) {
    rec('fatal', 'test', false, 'the audit stopped: ' + String(e && e.stack || e).slice(0, 500), null, null);
  } finally {
    clearTimeout(WATCH);
    try { bws.close(); } catch (e) { /* gone */ }
    ch.close(); srv.close();
  }
  const fails = rows.filter((r) => !r.ok);
  if (OUT) { try { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'sync_audit_result.json'), JSON.stringify({ at: new Date().toISOString(), rows }, null, 1)); } catch (e) { console.log('could not write', e.message); } }
  console.log(`\n${rows.length} items, ${fails.length} FAIL`);
  for (const r of fails) console.log('  FAIL [' + r.id + '] ' + r.what);
  console.log(fails.length ? '\nSYNC AUDIT: FINDINGS' : '\nSYNC AUDIT: ALL SAME');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
