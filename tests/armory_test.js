'use strict';
// The rack (武器棚) in the firing range of the hall of descent (js/armory.js, lobby.js LAYOUT.range.rack, lobby_look.js buildRack):
//   1  it stands in the south wall beside the way in: nothing in the walk from the range's mouth to the line, its way in and its floor
//      clear; near it the prompt to open it
//   2  its screen: four tabs, what the codex does not hold shown as ？？？ and not to be chosen, what does not fit a weapon dimmed with why
//   3  worn: a gun of the codex at a raised rarity on key 2 with a part on it, another melee weapon, a skill in a slot, the class's 秘伝 (one of
//      each volume, another class's not taken); the gun fires; the codex is not written by any of it
//   4  クールタイムなし: a second at most while on (the skills, the grapple); off again, the wait of a run
//   5  kept: the set comes back with one press after a reload (the hall itself deals the class's kit); 初期装備に戻す gives the kit back
//   6  nothing leaves the hall: down the lift, 続きから, 同じ条件でもう一度 - each run starts with the class's kit, no 秘伝, waits as in a run;
//      back in the hall the kit is the class's
//   7  a shared game: the guest wears a gun of the rack and the host sees it; both go down with their classes' kits, no 秘伝
// Lines: "ok   [n] what | values", "FAIL [n] what | values", "info [n] what | values".
// Run alone, muted, on its own port: COOP_PORT=9616 node tests/armory_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9616, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const out = (tag, n, what, v) => console.log(`${tag} [${n}] ${what}${v === undefined ? '' : ' | ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
const check = (ok, n, what, v) => { out(ok ? 'ok  ' : 'FAIL', n, what, v); if (!ok) fails.push(n + ' ' + what); };
const info = (n, what, v) => out('info', n, what, v);
const SETUP = `G.save.data.settings.volume = 0; G.save.data.settings.lobbyAsked = true; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true;
  window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
  window.goTo = (x, z, yaw) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = -0.08; return 1; };
  // what is in hand: the guns (id, rarity, parts), the melee weapon, the skills, the 秘伝
  window.kitNow = () => { const P = G.player; return { g: G.weapons.gunSlots().map((w) => (w ? w.id + ':' + w.def.rarity + ':' + Object.values(w.atts).filter(Boolean).sort().join('+') : null)), m: P.melee && P.melee.id + ':' + (P.melee.atts.core || ''),
    s: P.skills.map((s) => s && s.id), p: (P.perks || []).slice(), dev: Object.keys(P.devMods || {}).filter((k) => P.devMods[k]), lent: !!G.Lobby.loaned }; };
  // (what may go in the chosen place is listed a page at a time, a square each: wput: / aput: / sput: press the square)
  window.cell = (id) => { const F = (d) => { const n = document.querySelector('#nk-page .nx-pg[data-pg="' + d + '"]'); if (!n || n.disabled) return false; n.click(); return true; }; while (F(-1)); do { const e = document.querySelector('#nk-grid .nx-it[data-id="' + id + '"]'); if (e) return e; } while (F(1)); return null; };
  window.btn = (a) => { const m = /^[was]put:(.+)$/.exec(a); if (m) { const e = cell(m[1]); if (!e) return 'none'; if (e.classList.contains('nk-cant')) return 'disabled'; e.click(); return 'ok'; } const b = document.querySelector('[data-a="' + a + '"]'); if (!b) return 'none'; if (b.disabled) return 'disabled'; b.click(); return 'ok'; };
  1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  try {
    let p = await ch.page(`${ORIGIN}/index.html?pc=1`);
    const J = async (expr, pg) => JSON.parse(await (pg || p).eval(`JSON.stringify((() => { ${expr} })())`));
    const boot = async () => { await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted(); await p.eval(SETUP); };
    const enter = async () => { await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(600); await p.eval('play()'); await p.frames(4); };
    await boot();
    // a soldier; the codex: a few guns, parts, a melee weapon, skills met; one legendary gun not met; nothing kept of the rack
    const pick = await J(`const it = G.save.data.codex.items, d = G.save.data; delete d.armory; G.Classes.remember('soldier'); delete d.lobbyOrder;
      const gun = G.WEAPON_BY_ID.p_viper, alt = G.WEAPONS.find((w) => w.arch === 'rifle' && w.rarity === 'uncommon'), unk = G.WEAPONS.filter((w) => w.rarity === 'legendary').pop();
      const att = G.ATTACHMENTS.find((a) => a.slot === 'optic' && a.compat(gun) && G.attOk(a, { def: gun })), bad = G.ATTACHMENTS.find((a) => a.slot === 'optic' && !a.compat(gun));
      const mel = G.MELEE.find((m) => !m.legacy && m.id !== G.Classes.of('soldier').melee && m.rarity === 'rare') || G.MELEE.find((m) => !m.legacy && m.id !== G.Classes.of('soldier').melee);
      const sk = G.SKILLS.find((s) => s.id !== G.Classes.of('soldier').skill && !s.ult), ult = G.ULTS.find((u) => u.id !== G.Classes.of('soldier').ult);
      for (const o of [gun, alt, att, bad, mel, sk, ult]) if (o) it[o.id] = 1;
      delete it[unk.id]; G.save.write();
      const pk = G.Classes.PERKS.soldier, other = G.Classes.PERKS.heavy[0][0].id;
      return { gun: gun.id, alt: alt && alt.id, unk: unk.id, att: att && att.id, bad: bad && bad.id, mel: mel.id, sk: sk.id, ult: ult.id, p1: pk[0][1].id, p2: pk[1][0].id, other };`);
    info('0', 'what the codex holds for the test', pick);
    await enter();
    const kit0 = await J('return kitNow();');
    info('0', 'the soldier\'s kit in the hall', kit0);

    // (ONLY=7: the shared game alone)
    if (process.env.ONLY !== '7') {
    // ---- 1: where it stands ----
    const lay = await J(`const L = G.Lobby, R = L.LAYOUT.range, ra = R.rack, O = L.LAYOUT.origin, w = G.world, hit = (x0, z0, x1, z1) => w.colliders.filter((c) => c.alive !== false && !c.ghost && c.y1 > 0.05 && c.y0 < 1.8 && c.x1 > x0 + O.x && c.x0 < x1 + O.x && c.z1 > z0 + O.z && c.z0 < z1 + O.z).map((c) => [c.x0 - O.x, c.z0 - O.z, c.x1 - O.x, c.z1 - O.z].map((v) => +v.toFixed(2)));
      return { walk: hit(L.LAYOUT.hall.x1 + 0.7, R.gap.z0, R.line - 0.2, R.gap.z1), door: hit(ra.ox0 + 0.05, R.z1 - 1.2, ra.ox1 - 0.05, R.z1 + 0.7), floor: hit(ra.x0 + 0.5, R.z1 + 0.7, ra.x1 - 0.8, ra.z1 - 1.0),
        inside: ra.z1 > R.z1 + 2 && ra.x0 > L.LAYOUT.hall.x1 && ra.x1 < R.line, rack: ra };`);
    check(!lay.walk.length && !lay.door.length && !lay.floor.length && lay.inside, '1.1', 'the walk from the mouth to the line, the rack\'s way in and its floor are clear; it is let into the south wall', lay);
    const near = await J(`return G.Lobby.LAYOUT.range.rack;`);
    await p.eval(`goTo(${(near.ox0 + near.ox1) / 2}, ${near.z1 - 2.6}, Math.PI); play()`); await p.frames(8);
    const pr = await J(`const e = G.ui.el.interact; return { shown: !e.classList.contains('hidden'), text: e.textContent.slice(0, 40) };`);
    check(pr.shown && /武器棚/.test(pr.text), '1.2', 'near it, the prompt to open the rack', pr);

    // ---- 2: the screen ----
    await p.eval("G.Lobby.open('rack'); 1"); await sleep(400);
    const scr = await J(`const s = document.querySelector('#screens .nk'); if (!s) return null; const k0 = JSON.stringify(kitNow()), known = !!cell('${pick.gun}'), unkGun = !!cell('${pick.unk}'), F = document.querySelector('#nk-page .nx-pg[data-pg="1"]'); if (F && !F.disabled) F.click(); const unk = [...s.querySelectorAll('.nx-it.unmet')]; if (unk[0]) unk[0].click();
      return { tabs: ['weapon:0', 'att:0:optic', 'skill:1', 'perk:0'].map((k) => !!s.querySelector('[data-s="' + k + '"]')), unk: unk.length, unkOff: JSON.stringify(kitNow()) === k0, names: unk.every((b) => /？？？/.test(b.textContent)), unkGun, known };`);
    check(scr && scr.tabs.every(Boolean) && scr.unk > 0 && scr.unkOff && scr.names && !scr.unkGun && scr.known, '2.1', 'the set worn: the guns, their sockets, the skills, the 秘伝; what the codex does not hold is ？？？ and cannot be chosen', scr);
    // (a gun not met cannot be worn by any way round the screen either)
    const sneak = await J(`G.Armory.wear({ g: [{ id: '${pick.unk}', rar: 'legendary', atts: {} }, null] }); return kitNow();`);
    check(!sneak.g.some((x) => x && x.startsWith('${pick.unk}')), '2.2', 'a set naming a gun not met: that gun is left out', sneak);

    // ---- 3: worn ----
    const cx0 = await J('return Object.keys(G.save.data.codex.items).length;');
    const worn = await J(`G.Armory.ui.tab = 'weapon'; G.Armory.open(); G.Armory.ui.ws = 1; G.Armory.open();
      const r = []; r.push(btn('wput:${pick.gun}')); r.push(btn('wr:epic'));
      G.Armory.ui.tab = 'att'; G.Armory.ui.as = 1; G.Armory.ui.sock = 'optic'; G.Armory.open();
      const badBtn = cell('${pick.bad}'); if (badBtn) badBtn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); const why = badBtn ? badBtn.classList.contains('nk-cant') + ':' + ((document.querySelector('#nk-one .nk-why') || {}).textContent || '') : 'none';
      r.push(btn('aput:${pick.att}'));
      G.Armory.ui.tab = 'weapon'; G.Armory.ui.ws = 'm'; G.Armory.open(); r.push(btn('wput:${pick.mel}'));
      G.Armory.ui.tab = 'skill'; G.Armory.ui.ss = 2; G.Armory.open(); r.push(btn('sput:${pick.sk}'));
      G.Armory.ui.ss = 0; G.Armory.open(); r.push(btn('sput:${pick.ult}'));
      G.Armory.ui.tab = 'perk'; G.Armory.open(); r.push(btn('perk:${pick.p1}')); r.push(btn('perk:${pick.p2}'));
      return { r, why, k: kitNow() };`);
    const k1 = worn.k;
    check(worn.r.every((x) => x === 'ok') && k1.g[1] === `${pick.gun}:epic:${pick.att}` && k1.m.startsWith(pick.mel) && k1.s[2] === pick.sk && k1.s[0] === pick.ult && k1.p.join() === [pick.p1, pick.p2].join() && k1.lent,
      '3.1', 'worn: the gun at epic on key 2 with its sight, the melee weapon, a skill, the ultimate, one 秘伝 of each volume', worn);
    check(/true/.test(worn.why) && /装着不可/.test(worn.why), '3.2', 'a sight that does not go on the gun: dimmed, with why', worn.why);
    const swap = await J(`G.Armory.wear(Object.assign(G.Armory.cur(), { p: ['${pick.other}', null] })); const a = kitNow().p;
      const c = G.Armory.cur(); c.p = ['${pick.p1}', '${pick.p2}']; G.Armory.wear(c); return { other: a, back: kitNow().p, has: G.Classes.has('${pick.p1}') };`);
    check(!swap.other.length && swap.back.length === 2 && swap.has, '3.3', 'another class\'s 秘伝 is not taken; the class\'s work as in a run (CL.has)', swap);
    const fire = await J(`play(); G.weapons.switchTo(G.player.weapons.indexOf(G.weapons.gunSlots()[1])); G.weapons.equip(true); const P = G.player, w = P.weapon, m0 = w.mag; G.weapons.shoot(w, G.weapons.stats(w)); return { id: w.id, m0, m1: w.mag };`);
    check(fire.id === pick.gun && fire.m1 < fire.m0, '3.4', 'the rack\'s gun in hand fires', fire);
    const cx1 = await J('return Object.keys(G.save.data.codex.items).length;');
    check(cx1 === cx0, '3.5', 'the codex is not written by what the rack gives', { before: cx0, after: cx1 });
    await p.eval("btn('back'); play(); 1"); await p.frames(6);
    const shut = await J('return kitNow();');
    check(shut.lent && shut.g[1] === k1.g[1] && shut.p.length === 2, '3.6', 'the screen closed: still the rack\'s set', shut);

    // ---- 4: クールタイムなし ----
    const ncd = await J(`G.Lobby.setRange({ nocd: true }); const P = G.player; for (const s of P.skills) if (s) s.cd = 9; P.skills[0].cd = 30; P.grappleCd = 7; return 1;`);
    await p.frames(4);
    const n1 = await J('const P = G.player; return { cd: P.skills.map((s) => s && +s.cd.toFixed(2)), gr: P.grappleCd };');
    await p.eval('G.Lobby.setRange({ nocd: false }); const P = G.player; P.skills[2].cd = 9; P.skills[0].cd = 30; 1'); await p.frames(4);
    const n2 = await J('const P = G.player; return { cd: P.skills.map((s) => s && +s.cd.toFixed(2)), cap: G.Lobby.HALL_CD };');
    check(ncd === 1 && n1.cd.every((c) => c === null || c <= n2.cap) && n1.gr <= n2.cap && n2.cd[2] > 8 && n2.cd[0] > 29, '4.1', 'クールタイムなし on: a second at most; off: the wait of a run', { on: n1, off: n2 });
    // (the range's screen has the row and the way to the rack)
    const rs = await J(`G.Lobby.open('range'); const s = document.querySelector('#screens .nl'); const r = { row: !!s.querySelector('[data-sw="nocd"]'), rack: !!s.querySelector('#hs-rack') }; G.Lobby.setRange({ nocd: false }); document.querySelector('[data-sw="nocd"]').click(); r.on = G.Lobby.range().nocd; document.querySelector('[data-sw="nocd"]').click(); r.off = G.Lobby.range().nocd; document.querySelector('#hs-rack').click(); r.to = !!document.querySelector('#screens .nk'); return r;`);
    check(rs.row && rs.rack && rs.on === true && rs.off === false && rs.to, '4.2', 'the range\'s screen: クールタイムなし 入／切, and 武器棚を開く', rs);
    await p.eval('play()');

    // ---- 5: kept ----
    const kept = await J(`const a = G.save.data.armory; return a && a.by && a.by.soldier;`);
    check(!!kept && kept.g[1] && kept.g[1].id === pick.gun && kept.p.length === 2, '5.1', 'the set is kept with the save, for the class', kept);
    await p.eval('G.save.write(); setTimeout(() => location.reload(), 50); 1'); await sleep(1500); await boot(); await enter();
    const r0 = await J('return kitNow();');
    check(!r0.lent && JSON.stringify(r0.g) === JSON.stringify(kit0.g) && !r0.p.length, '5.2', 'the page reloaded: the hall deals the class\'s kit', r0);
    const rc = await J(`G.Lobby.open('rack'); const r = btn('recall'); return { r, k: kitNow() };`);
    check(rc.r === 'ok' && rc.k.g[1] === k1.g[1] && rc.k.s[2] === pick.sk && rc.k.p.length === 2 && rc.k.lent, '5.3', 'one press: the kept set worn again', rc);
    const rs0 = await J(`const r = btn('reset'); return { r, k: kitNow(), again: !document.querySelector('[data-a="recall"]').disabled };`);
    check(rs0.r === 'ok' && !rs0.k.lent && JSON.stringify(rs0.k.g) === JSON.stringify(kit0.g) && !rs0.k.p.length && rs0.again, '5.4', '初期装備に戻す: the class\'s kit; the kept set still to be called back', rs0);
    await p.eval("btn('recall'); btn('back'); play(); 1");
    // (another class: its own sets; back, the soldier's kit as dealt)
    const cls = await J(`G.Lobby.setClass('heavy'); const a = kitNow(); G.Lobby.setClass('soldier'); return { heavy: a, back: kitNow() };`);
    check(!cls.heavy.lent && !cls.heavy.p.length && !cls.back.lent && JSON.stringify(cls.back.g) === JSON.stringify(kit0.g), '5.5', 'the class changed and back: the class\'s kit, nothing lent', cls);

    // ---- 6: nothing leaves the hall ----
    const runKit = async (n, how) => {
      await p.frames(3);
      const k = await J(`const P = G.player; for (const s of P.skills) if (s) s.cd = 5; P.grappleCd = 5; return 1;`);
      await p.frames(6);
      const r = await J(`const P = G.player; return Object.assign(kitNow(), { cd: P.skills.map((s) => s && +s.cd.toFixed(2)), gr: +P.grappleCd.toFixed(2), lobby: !!G.world.lobby, nocd: G.Lobby.range().nocd });`);
      const ok = k === 1 && !r.lobby && JSON.stringify(r.g) === JSON.stringify(kit0.g) && r.m === kit0.m && JSON.stringify(r.s.slice(0, 2)) === JSON.stringify(kit0.s.slice(0, 2)) && !r.p.length && !r.dev.length && r.cd.every((c) => c === null || c > 4) && r.gr > 4;
      check(ok, n, how + ': the class\'s kit, no 秘伝, waits as in a run', r);
    };
    const wearAll = async () => { await p.eval(`G.Lobby.open('rack'); btn('recall'); btn('back'); G.Lobby.setRange({ nocd: true }); play(); 1`); return J('return kitNow();'); };
    const w1 = await wearAll();
    check(w1.lent && w1.p.length === 2, '6.0', 'in the hall: the rack\'s set worn, クールタイムなし on', w1);
    await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); G.Lobby.descend(); 1');
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()');
    await runKit('6.1', 'down the lift');
    // (a run under way, saved, the hall again with the rack's set: 続きから takes the run's own things)
    const slot = await J('G.MidSave && G.MidSave.tick(); return G.game.slot;');
    await p.eval('G.game.toLobby(); 1'); await sleep(600); await p.eval('play()'); await p.frames(4);
    const back = await J('return kitNow();');
    check(!back.lent && JSON.stringify(back.g) === JSON.stringify(kit0.g) && !back.p.length, '6.2', 'back in the hall from the run: the class\'s kit', back);
    await wearAll();
    await p.eval(`G.game.continueRun(${slot}); 1`); await sleep(3500);
    // (taking a run up may load the page again: the helpers put back)
    await p.until('window.G && G.game && !!G.game.run', 90000).catch(() => {}); if (!(await p.eval('window.play ? 1 : 0'))) { await p.booted(); await p.eval(SETUP); }
    await p.running(null, 90000).catch(() => {}); await p.eval('play()');
    await runKit('6.3', '続きから');
    await p.eval('G.game.startRun(); 1'); await p.running(null, 90000).catch(() => {}); await sleep(1500); await p.eval('play()');
    await runKit('6.4', '同じ条件でもう一度');
    await p.eval('G.game.toLobby(); 1'); await sleep(600); await p.eval('play()'); await p.frames(4);
    const hk = await J(`const k = JSON.parse(localStorage.getItem(G.HallKit.KEY) || '{}'), s = JSON.stringify(k); return { pick: s.indexOf('${pick.gun}') >= 0 || s.indexOf('${pick.p1}') >= 0, lent: G.Lobby.loaned };`);
    check(!hk.pick && !hk.lent, '6.5', 'the class\'s kit kept for the run (hallkit) holds nothing of the rack', hk);
    check(!p.errs.length, '6.6', 'no errors on the page', p.errs.slice(0, 5));

    }
    // ---- 7: a shared game ----
    // (no run left under way: the hall opens as it is)
    await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); G.save.write(); 1');
    await p.close();
    const PREP = SETUP.replace("G.save.data.settings.askTutorial = false; ", '');
    const open = async (q) => {
      const pg = await ch.page(`${ORIGIN}/index.html?hall=1&pc=1${q ? '&' + q : ''}`);
      await pg.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
      await pg.booted(); await pg.eval(PREP); return pg;
    };
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rc8 = () => Array.from({ length: 8 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
    const HC = rc8(), GC = rc8();
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { const f = (me, o, n) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify({ code: me, list: [{ c: o, n, st: 'ok', at: 1 }], pol: 'open', recent: [], block: [] }));
      f('${HC}', '${GC}', 'ゲスト'); f('${GC}', '${HC}', 'ホスト'); localStorage.setItem('abyss_coop_name@${HC}', 'ホスト'); localStorage.setItem('abyss_coop_name@${GC}', 'ゲスト'); return 1; })()`);
    await seed.close();
    const h = await open(`fid=${HC}`);
    await h.until(`CoopNet.station.state === 'up' && CoopNet.station.id === '${HC}'`, 30000);
    await h.eval("G.Lobby.setClass('heavy'); play(); 1");
    const g = await open(`fid=${GC}`);
    await g.eval("G.Lobby.setClass('soldier'); play(); G.Lobby.open('bell'); 1");
    await g.until(`(() => { const c = document.querySelector('.nf-row[data-c="${HC}"]'); return !!c && !!c.querySelector('[data-go]'); })()`, 40000);
    await g.eval(`document.querySelector('.nf-row[data-c="${HC}"] [data-go]').click(); 1`);
    await g.until("window.G && G.Coop && G.Coop.role === 'guest' && G.Coop._inRoom && G.Lobby.active", 90000);
    await g.eval(PREP); await h.until('G.Coop.players.size === 2', 15000);
    await h.eval(PREP); await g.eval(PREP);
    const gk0 = await J('return kitNow();', g), hk0 = await J('return kitNow();', h);
    // the guest wears the rack's set (the gun on key 2 in hand), the host a 秘伝 of its own; both クールタイムなし
    await g.eval(`G.Armory.wear({ g: [null, { id: '${pick.gun}', rar: 'epic', atts: {} }], p: ['${pick.p1}', null] }); G.Lobby.setRange({ nocd: true }); play(); G.weapons.switchTo(G.player.weapons.indexOf(G.weapons.gunSlots()[1])); G.weapons.equip(true); 1`);
    await h.eval(`G.Armory.wear(Object.assign(G.Armory.cur(), { p: [G.Classes.PERKS.heavy[0][0].id, null] })); G.Lobby.setRange({ nocd: true }); play(); 1`);
    const gid = await J('return G.Coop.id;', g);
    await h.until(`(() => { const r = G.Coop.players.get(${JSON.stringify(gid)}); return !!r && r.w === '${pick.gun}'; })()`, 15000).catch(() => {});
    const seen = await J(`const r = G.Coop.players.get(${JSON.stringify(gid)}); return { w: r && r.w, guest: ${JSON.stringify(pick.gun)} };`, h);
    check(seen.w === pick.gun, '7.1', 'the host sees the gun the guest took from the rack in its hands', seen);
    const lift = await J('return G.Lobby.LAYOUT.lift;', h);
    await g.eval(`play(); goTo(${lift.x + 1}, ${lift.z}, 0)`); await h.eval(`play(); goTo(${lift.x - 1}, ${lift.z}, 0)`);
    const STATE = `JSON.stringify({ st: G.game.state, stage: G.game.stage, live: G.Coop.live, pos: [G.player.pos.x - G.Lobby.LAYOUT.origin.x, G.player.pos.z - G.Lobby.LAYOUT.origin.z].map((v) => +v.toFixed(1)), scr: (document.querySelector('#screens .screen') || {}).textContent || '', lift: G.Lobby.lift && G.Lobby.lift() })`;
    try { await h.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby', 60000); }
    catch (e) { info('7', 'not down: host / guest', [String(await h.eval(STATE)).slice(0, 300), String(await g.eval(STATE)).slice(0, 300)]); throw e; }
    await g.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby', 60000);
    await h.running(null, 90000).catch(() => {}); await g.running(null, 90000).catch(() => {});
    for (const [pg, k0, who] of [[g, gk0, 'the guest'], [h, hk0, 'the host']]) {
      // (by the game's own clock: of two pages the one behind gets few frames, and its world runs on seconds at a time between them)
      await pg.eval('play(); const P = G.player; for (const s of P.skills) if (s) s.cd = 30; P.grappleCd = 30; window.__t0 = G.game.time; 1'); await pg.frames(6);
      const r = await J('const P = G.player; return Object.assign(kitNow(), { cd: P.skills.map((s) => s && +s.cd.toFixed(2)), gr: +P.grappleCd.toFixed(2), t: +(G.game.time - window.__t0).toFixed(2) });', pg), asRun = (c) => c > 1 && Math.abs(30 - r.t - c) < 0.3;
      check(JSON.stringify(r.g) === JSON.stringify(k0.g) && r.m === k0.m && !r.p.length && r.cd.every((c) => c === null || asRun(c)) && asRun(r.gr), '7.2', who + ' goes down with its class\'s kit, no 秘伝, waits as in a run', r);
    }
    check(!g.errs.length && !h.errs.length, '7.3', 'no errors on either page', { g: g.errs.slice(0, 3), h: h.errs.slice(0, 3) });
  } catch (e) { console.error(e); fails.push('crash ' + (e && e.message)); }
  finally {
    console.log(fails.length ? `ARMORY FAILED (${fails.length}): ${fails.join(' / ')}` : 'ARMORY PASSED');
    ch.close(); srv.close(); process.exit(fails.length ? 1 : 0);
  }
})();
