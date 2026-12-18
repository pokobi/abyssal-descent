'use strict';
// The hall's kit in a shared game (js/hallkit.js, js/coop/host.js lateJoin). Two friends in one browser (?fid=), the local test line, sound off.
//   1  both go down from the host's hall: the guest's run starts with what it carried in its hall (its armour's enchantments, marked here)
//   2  the guest leaves the run (things given to it in the run, a stack left on the floor there): in its own hall the kit is dealt anew
//   3  it comes back into the same run: what it had in the run (not its hall's kit, nothing twice), the stack it left still on the floor
//   4  it comes back again from a new tab under another name (a new page id, the same station): still the run's things, not a fresh kit
// (Host and guest share one save here, as two tabs of one browser do: each takes a class of its own, so each has its own record)
// Lines: "ok   [n] what | values", "FAIL [n] what | values", "info [n] what | values".
//   COOP_PORT=9881 node tests/coop/hall_kit_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9881, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const out = (tag, n, what, v) => console.log(`${tag} [${n}] ${what}${v === undefined ? '' : ' | ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
const check = (ok, n, what, v) => { out(ok ? 'ok  ' : 'FAIL', n, what, v); if (!ok) fails.push(n + ' ' + what); };
const info = (n, what, v) => out('info', n, what, v);
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.goTo = (x, z, yaw) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = -0.08; return 1; };
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.ench = () => { const P = G.player; return Object.keys(P.equip).sort().map((k) => { const it = P.equip[k]; return k + '=' + (it ? it.id + JSON.stringify(it.ench || []) + '#' + (it.rr || 0) : ''); }).join('|'); };
  window.mark = (n) => { const P = G.player; let i = 0; for (const k in P.equip) if (P.equip[k]) P.equip[k].rr = n + i++; G.HallKit.keep(); return ench(); };
  window.cnt = () => { const P = G.player; const a = G.Inv.counts(P, false), b = G.Inv.counts(P, true); for (const k in b) a[k] = (a[k] || 0) + b[k]; return a; };
  1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const open = async (q) => {
    const p = await ch.page(`${ORIGIN}/index.html?hall=1&pc=1${q ? '&' + q : ''}`);
    await p.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  try {
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rc = () => Array.from({ length: 8 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
    const HC = rc(), GC = rc();
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { const f = (me, o, n) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify({ code: me, list: [{ c: o, n, st: 'ok', at: 1 }], pol: 'open', recent: [], block: [] }));
      f('${HC}', '${GC}', 'ゲスト'); f('${GC}', '${HC}', 'ホスト'); localStorage.setItem('abyss_coop_name@${HC}', 'ホスト'); localStorage.setItem('abyss_coop_name@${GC}', 'ゲスト');
      localStorage.removeItem('abyss_hallkit_v1');
      const k = 'abyssal_descent_save_v1'; const d = JSON.parse(localStorage.getItem(k) || '{}'); d.settings = Object.assign(d.settings || {}, { volume: 0, lobbyAsked: true, lastClass: 'soldier' }); localStorage.setItem(k, JSON.stringify(d)); return 1; })()`);
    await seed.close();
    const h = await open(`fid=${HC}`);
    await h.until(`CoopNet.station.state === 'up' && CoopNet.station.id === '${HC}'`, 30000);
    await h.eval("G.Lobby.setClass('heavy'); 1");
    const lift = await J(h, 'return G.Lobby.LAYOUT.lift;');
    let g = await open(`fid=${GC}`);
    // the guest's soldier with a set of uncommon armour (the merit table is the save's: bought once)
    await g.eval(`const d = G.save.data; d.meta = d.meta || {}; d.meta.got = (d.meta.got || 0) + 9000; d.meta.rev = (d.meta.rev || 0) + 1; G.save.write();
      G.Meta.refundAll('soldier'); G.Meta.buy({ cls: 'soldier', grade: 'a' }); G.Meta.buy({ cls: 'soldier', grade: 'a' }); G.Lobby.setClass('soldier');
      for (const id of ['hp', 'cd']) while (G.Meta.buy({ common: id })); 1`); // (頑健 / 練達 to the top: +15 max hp, -10% cooldowns)
    const goToHost = async (pg) => {
      await pg.eval("play(); G.Lobby.open('bell'); 1");
      await pg.until(`(() => { const c = document.querySelector('.fr-card[data-c="${HC}"]'); return !!c && !!c.querySelector('[data-go]'); })()`, 40000);
      await pg.eval(`document.querySelector('.fr-card[data-c="${HC}"] [data-go]').click(); 1`);
      await pg.until("window.G && G.Coop && G.Coop.role === 'guest' && G.Coop._inRoom && G.Lobby.active", 90000);
      await pg.eval(PREP);
    };
    await goToHost(g);
    await h.until('G.Coop.players.size === 2', 15000);
    const hall0 = await J(g, "return { e: mark(500), cls: G.player.cls, c: cnt() };");
    check(hall0.cls === 'soldier' && /#504/.test(hall0.e), '1.0', 'the guest stands in the host\'s hall as the soldier in its armour, marked', hall0);

    // ---- 1: down together ----
    await g.eval(`play(); goTo(${lift.x + 1}, ${lift.z}, 0)`);
    await h.eval(`play(); goTo(${lift.x - 1}, ${lift.z}, 0)`);
    await h.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 60000);
    await g.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 60000);
    await h.running(null, 90000).catch(() => {}); await g.running(null, 90000).catch(() => {});
    for (const p of [h, g]) await p.eval('G.game.dev = { god: true, speed: 1 }; play()');
    await sleep(1200);
    const run0 = await J(g, "return { e: ench(), c: cnt(), rec: (G.HallKit.read().soldier || {}).gone || 0 };");
    check(run0.e === hall0.e && JSON.stringify(run0.c) === JSON.stringify(hall0.c), '1.1', 'the guest\'s run starts with the hall\'s armour (each piece, its mark) and the kit\'s counts', { hall: hall0, run: run0 });
    check(run0.rec === 1, '1.2', 'and the guest\'s soldier record is spent', run0);
    // the guest's 頑健 / 練達 in the shared run: its own numbers, and the host shows the same max hp for it
    const gm = await J(g, `const P = G.player, M = G.Meta, A = G.abilities, mm = M.mods, on = { mx: P.stats.maxHp, sc: P.stats.skillCd, uc: P.stats.ultCd, s: A.cdOf(P.skills[1]) };
      M.mods = () => null; P.recalc(); const off = { mx: P.stats.maxHp, s: A.cdOf(P.skills[1]) }; M.mods = mm; P.recalc(); const add = (mm() || {}).maxHp, hb = G.Classes.baseHp(P), pct = P.stats.maxHpPct || 0;
      return { on, off, slot: G.game.slot, steps: [M.has('hp'), M.has('cd')], add, hb, pct, d: add * hb / 100 * Math.max(0.2, 1 + pct) };`);
    await sleep(600);
    const hv = await J(h, "return [...G.Coop.players.values()].filter((r) => r && r.maxHp !== undefined).map((r) => [r.name, Math.round(r.maxHp)]);");
    // (max hp as Player.recalc makes it: a flat +N counts N x 基礎HP/100, then x (1 + the % of max hp), rounded - so the two rounded numbers lie under 1 off the step's exact share)
    check(gm.add === 15 && Math.abs(gm.on.mx - gm.off.mx - gm.d) < 1 && gm.on.sc === 0.1 && gm.on.uc === 0.1 && Math.abs(gm.on.s / gm.off.s - 0.9) < 1e-6, '1.3', 'the guest\'s run: its 頑健 / 練達 on its own numbers (max hp +15 x 基礎HP/100 x (1 + % of max hp), cooldowns x0.9)', gm);
    check(hv.some((r) => r[1] === gm.on.mx), '1.4', 'the host shows the guest\'s max hp as the guest has it', { host: hv, guest: gm.on.mx });

    // ---- 2: things in the run, a stack on its floor, then out ----
    const r1 = await J(g, `const P = G.player, IV = G.Inv; IV.give(P, 'item', 'u_plate', 2); IV.give(P, 'item', 'u_invis', 1);
      const it = P.bag.items.concat(...Object.values(P.spec).map((c) => c.items)).find((i) => i.type === 'item' && i.id === 'u_invis');
      if (it) { for (const c of IV.pcs(P)) if (c.items.includes(it)) IV.remove(c, it); IV.dropToGround(it, P.pos.clone()); }
      return { c: cnt(), e: ench(), gid: IV.ground.length ? IV.ground[IV.ground.length - 1].gid || 0 : 0 };`);
    await h.until(`Object.values(G.Coop.saved || {}).some((s) => { const g = s.d && s.d.invGrid; if (!g) return false; const all = g.bag.concat(...Object.values(g.spec || {})); return all.filter((o) => o.id === 'u_plate').reduce((n, o) => n + o.n, 0) === ${r1.c.u_plate | 0} && !all.some((o) => o.id === 'u_invis'); })`, 10000).catch(() => {});
    const hg0 = await J(h, `return { ground: G.Inv.ground.filter((x) => x.gid === ${r1.gid}).length };`);
    info('2.0', 'the guest in the run: two アーマープレート more, its 透明薬 left on the floor (the host sees it there)', { guest: r1, host: hg0 });
    // (leaving a shared run under way shows its result first (core.js outScreen); its button takes the page to the hall)
    await g.eval("G.Coop.quit(); const b = document.querySelector('#coop-out'); if (b) b.click(); 1").catch(() => {});
    await sleep(1500);
    await g.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000); await g.booted(); await g.eval(PREP);
    await g.eval("G.Lobby.setClass('soldier'); 1");
    await h.until('G.Coop.players.size === 1', 20000).catch(() => {});
    const out1 = await J(g, "return { e: ench(), c: cnt() };");
    check(out1.e !== run0.e && !/#50\d/.test(out1.e), '2.1', 'out of the run, in its own hall: the guest\'s kit dealt anew', { run: run0.e, hall: out1.e });

    // ---- 3: back into the same run ----
    const rejoin = async (pg) => {
      await goToHost(pg);
      await pg.until('G.Coop.lateInfo', 20000);
      await pg.eval(`play(); goTo(${lift.x}, ${lift.z}, 0)`);
      await pg.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 90000);
      await pg.running(null, 90000).catch(() => {}); await pg.eval('G.game.dev = { god: true, speed: 1 }; play()'); await sleep(1500);
    };
    await rejoin(g);
    const back = await J(g, "return { e: ench(), c: cnt() };");
    const hg1 = await J(h, `return { ground: G.Inv.ground.filter((x) => x.gid === ${r1.gid}).length };`);
    check(back.e === r1.e && JSON.stringify(back.c) === JSON.stringify(r1.c), '3.1', 'back into the same run: the run\'s things (its アーマープレート, no 透明薬, its marked armour), not the hall\'s kit', { run: r1, back, hall: out1 });
    check(hg1.ground === hg0.ground, '3.2', 'the stack it left is still on the run\'s floor (once)', { before: hg0, after: hg1 });

    // ---- 4: again, from a new tab under another name (the same station) ----
    await g.eval("G.Coop.quit(); 1").catch(() => {});
    await sleep(1500);
    await g.close();
    await h.until('G.Coop.players.size === 1', 20000).catch(() => {});
    const s2 = await ch.page(ORIGIN + '/css/style.css');
    await s2.until("document.readyState === 'complete'", 20000);
    await s2.eval(`localStorage.setItem('abyss_coop_name@${GC}', 'べつの名'); 1`);
    await s2.close();
    g = await open(`fid=${GC}`);
    await g.eval("G.Lobby.setClass('soldier'); 1");
    const pid2 = await g.eval('G.Coop.pid()');
    await rejoin(g);
    const back2 = await J(g, "return { e: ench(), c: cnt(), name: G.Coop.name };");
    check(back2.e === r1.e && JSON.stringify(back2.c) === JSON.stringify(r1.c), '4.1', 'from a new tab (a new page id) under another name: still the run\'s things, not a fresh kit', { run: r1, back2, pid2 });

    const errs = [...h.errs, ...g.errs].filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs.length, '9.9', 'no errors on either page', errs.slice(0, 4).join(' | ').slice(0, 800));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nHALL KIT (co-op): ${fails.length} FAIL\n - ${fails.join('\n - ')}` : '\nHALL KIT (co-op): no FAIL');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
