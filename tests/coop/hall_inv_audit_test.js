'use strict';
// An audit, not a gate: the hall of descent shared (js/coop/hall.js) and what each one carries. Two friends in one browser (?fid=), on the
// local test line (cdp.js), sound off. What is looked at:
//   8  the guest's gun and armour changed in the hall: what the host draws of it (rp.w / rp.ar, the body's held model and armour code),
//      in the hall and after going down
//   9  what the guest did in the hall: not sent to the host as its things (K.mine / 'sv' -> host.js K.saved), and not brought into the run;
//      what K.saved keeps from one run to the next (a guest that left and comes into the host's next run alone, at its next area)
//   10 the guest with its bag open when everyone is aboard
// Lines: "ok   [n] what | values", "FAIL [n] what | values" (not as expected: a fault, it seems), "info [n] what | values".
//   COOP_PORT=9963 node tests/coop/hall_inv_audit_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9963, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const out = (tag, n, what, v) => console.log(`${tag} [${n}] ${what}${v === undefined ? '' : ' | ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
const check = (ok, n, what, v) => { out(ok ? 'ok  ' : 'FAIL', n, what, v); if (!ok) fails.push(n + ' ' + what); };
const info = (n, what, v) => out('info', n, what, v);
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.goTo = (x, z, yaw) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = -0.08; return 1; };
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.mineOf = () => { const P = G.player, ser = (o) => o.type + ':' + o.id + 'x' + o.n; return { cls: P.cls, guns: P.weapons.map((w) => w.id).join(), melee: P.melee && P.melee.id, skills: P.skills.map((s) => (s ? s.id : '-')).join(),
    bag: P.bag.items.map(ser).sort().join(), inv: JSON.stringify(P.inv), equip: G.ArmorLook ? G.ArmorLook.code(P.equip) : '', coins: G.game.run ? G.game.run.coins : null, lobby: !!(G.game.run && G.game.run.lobby), area: G.game.area }; }; 1`;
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
      const k = 'abyssal_descent_save_v1'; const d = JSON.parse(localStorage.getItem(k) || '{}'); d.settings = Object.assign(d.settings || {}, { volume: 0, lobbyAsked: true, lastClass: 'soldier' }); localStorage.setItem(k, JSON.stringify(d)); return 1; })()`);
    await seed.close();
    const h = await open(`fid=${HC}`);
    await h.until(`CoopNet.station.state === 'up' && CoopNet.station.id === '${HC}'`, 30000);
    const lift = await J(h, 'return G.Lobby.LAYOUT.lift;');
    const g = await open(`fid=${GC}`);
    const goToHost = async () => {
      await g.eval("play(); G.Lobby.open('bell'); 1");
      await g.until(`(() => { const c = document.querySelector('.fr-card[data-c="${HC}"]'); return !!c && !!c.querySelector('[data-go]'); })()`, 40000);
      await g.eval(`document.querySelector('.fr-card[data-c="${HC}"] [data-go]').click(); 1`);
    };
    await goToHost();
    await g.until("window.G && G.Coop && G.Coop.role === 'guest' && G.Coop._inRoom && G.Coop.hall && G.Lobby.active", 90000);
    await g.eval(PREP);
    await h.until('G.Coop.players.size === 2', 15000);
    check(true, '8.0', 'two in the host\'s hall (the guest came by the bell)');
    // (the host must see the guest: stand apart)
    await h.eval('play(); goTo(-2, 2, Math.PI / 2)'); await g.eval('play(); goTo(2, 2, -Math.PI / 2)');
    await h.until("(() => { const rp = G.Coop.players.get(1); return rp && rp.body && rp.body.root.visible; })()", 15000).catch(() => {});

    // ---- 8: the guest's gun and armour changed in the hall, as the host draws them ----
    const seen = async () => J(h, "const rp = G.Coop.players.get(1), B = rp && rp.body; return { w: rp && rp.w, mm: rp && rp.mm, ar: rp && rp.ar, hold: B && B.holdKey, alCode: B && B.J && (B.J.alCode || '-----'), vis: !!(B && B.root.visible) };");
    const g0 = await J(g, 'return mineOf();');
    await h.until(`G.Coop.players.get(1).w === '${g0.guns.split(',')[0]}'`, 8000).catch(() => {});
    const s0 = await seen();
    check(s0.w === g0.guns.split(',')[0] && s0.hold === 'g:' + s0.w, '8.1', 'the host draws the guest\'s kit gun in its hand in the hall', { guest: g0.guns, host: s0 });
    // the guest throws its gun down: empty hands (its melee weapon, or fists)
    await g.eval('G.game.dropGun(G.player.weapon); 1');
    await sleep(900);
    const s1 = await seen(); const g1 = await J(g, 'return { w: G.player.weapon ? G.player.weapon.id : "", mm: G.player.meleeMode, melee: G.player.melee.id };');
    check(s1.w === (g1.mm ? g1.melee : '') && s1.hold === (g1.mm ? 'm:' : 'g:') + s1.w, '8.2', 'the guest threw its gun down in the hall: the host draws what is in its hand now', { guest: g1, host: s1 });
    // the guest puts on a piece of armour (the hall has none to give: made here, as one would come out of a bag)
    const arm = await J(g, `const P = G.player, IV = G.Inv, d = G.ARMOR.find((a) => a.slot === 'chest' && a.rarity === 'rare') || G.ARMOR.find((a) => a.slot === 'chest'); const it = IV.makeArmor(d.id); IV.put(P.bag, it); IV.equip(P, it, P.bag); return { id: d.id, code: G.ArmorLook.code(P.equip) };`);
    await sleep(900);
    const s2 = await seen();
    check(s2.ar === arm.code && s2.alCode === arm.code, '8.3', 'the guest put on a chest piece in the hall: the host draws it on its body', { guest: arm, host: s2 });
    // and swaps its skills, throws its melee weapon down too
    const gm = await J(g, `const P = G.player, t = P.skills[1]; P.skills[1] = P.skills[3]; P.skills[3] = t; G.game.dropMelee(); return mineOf();`);
    info('9.0', 'the guest in the hall after its changes (gun and melee weapon thrown down, a chest piece on, the skills moved)', gm);
    await sleep(2500);
    // ---- 9: nothing of the hall is sent to the host as the guest's things ----
    const sv0 = await J(h, "return { keys: Object.keys(G.Coop.saved || {}), n: Object.keys(G.Coop.saved || {}).length };");
    check(sv0.n === 0, '9.1', 'standing in the hall, the guest sends the host no keepsake of its things (client.js saveMe skips the hall\'s run)', sv0);

    // ---- 10: the guest's bag open when everyone is aboard ----
    await g.eval('play(); G.InvUI.open(null); 1');
    const gi = await J(g, "return { open: G.InvUI.isOpen(), st: G.game.state };");
    await g.eval(`goTo(${lift.x + 1}, ${lift.z}, 0)`);
    await h.eval(`play(); goTo(${lift.x - 1}, ${lift.z}, 0)`);
    let wentDown = true;
    await h.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 60000).catch(() => { wentDown = false; });
    await g.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 60000).catch(() => { wentDown = false; });
    const gAfter = await J(g, "return { live: G.Coop.live, open: G.InvUI.isOpen(), st: G.game.state, invOpen: document.body.classList.contains('inv-open'), area: G.game.area, stage: G.game.stage };");
    info('10.0', 'the guest: its bag open in the hall (state inv), walked onto the lift beside the host', gi);
    check(wentDown && !gAfter.open && gAfter.st !== 'inv' && !gAfter.invOpen, '10.1', 'everyone aboard with the guest\'s bag open: both go down, and in the run the guest\'s bag is shut, not stuck in state inv', gAfter);
    await h.running(null, 90000).catch(() => {}); await g.running(null, 90000).catch(() => {});
    for (const p of [h, g]) await p.eval('G.game.dev = { god: true, speed: 1 }; play()');
    await sleep(1500);
    const gr = await J(g, 'return mineOf();');
    const kit = await J(g, `const c = G.Classes.of(G.player.cls); return { gun: c.gun, melee: c.melee, skills: [c.ult, c.skill, '-', '-', '-'].join() };`);
    check(gr.guns === kit.gun && gr.melee === kit.melee && gr.skills === kit.skills && gr.equip === '-----' && !gr.lobby, '9.2', 'the guest\'s run starts with its class\'s kit only: nothing of the hall (gun and melee back, skills in the kit\'s order, the chest piece gone)', { run: gr, kit });
    // ---- 8 after going down: what the host draws ----
    await g.eval('G.player.pos.x += 2; G.player.pos.z += 2; 1');
    await h.until(`(() => { const rp = G.Coop.players.get(1); return rp && !rp.inHall && rp.w === '${kit.gun}'; })()`, 10000).catch(() => {});
    const s3 = await seen();
    check(s3.w === gr.guns.split(',')[0] && s3.ar === gr.equip, '8.4', 'in the run the host draws the guest\'s gun and armour as the guest has them', { guest: { guns: gr.guns, equip: gr.equip }, host: s3 });
    // the guest's keepsake now goes to the host (its run's things)
    await h.until("Object.keys(G.Coop.saved || {}).length > 0", 10000).catch(() => {});
    const sv1 = await J(h, "const s = G.Coop.saved || {}, k = Object.keys(s)[0]; return k ? { k, guns: (s[k].d.weapons || []).map((w) => w.id).join(), coins: s[k].d.coins } : null;");
    check(!!sv1 && sv1.guns === gr.guns, '9.3', 'in the run, the guest\'s keepsake with the host is the run\'s own things', sv1);

    // ---- 9: what the host keeps from this run, and the guest's next run with it ----
    // the guest's run changed: a rare gun more, 900 coins (sent to the host as its keepsake)
    const rare = await J(g, `const P = G.player, GM = G.game; const gun = G.WEAPONS.find((w) => w.rarity === 'rare' && !P.weapons.some((x) => x.id === w.id)); GM.takeGun({ type: 'gun', id: gun.id, n: 1, gun: {} }, true); GM.run.coins = 900; return { gun: gun.id, guns: P.weapons.map((w) => w.id).join() };`);
    await h.until(`(() => { const s = G.Coop.saved || {}, k = Object.keys(s)[0]; return k && (s[k].d.weapons || []).some((w) => w.id === '${rare.gun}') && s[k].d.coins === 900; })()`, 10000).catch(() => {});
    const sv2 = await J(h, "const s = G.Coop.saved || {}, k = Object.keys(s)[0]; return k ? { guns: (s[k].d.weapons || []).map((w) => w.id).join(), coins: s[k].d.coins } : null;");
    info('9.4', 'the guest\'s run changed (a rare gun, 900 coins): the host\'s keepsake of it', sv2);
    // the run won: both back in the hall
    await h.eval('G.game.run.dev = true; G.game.victory(); 1');
    for (const p of [h, g]) { await p.until("!!document.getElementById('v-title')", 20000).catch(() => {}); await p.eval("const b = document.getElementById('v-title'); if (b) b.click(); 1"); }
    for (const p of [h, g]) { await p.until('G.Coop.hall && G.Lobby.active', 20000).catch(() => {}); await p.eval(PREP); await p.eval('play()'); }
    const gb = await J(g, 'return mineOf();');
    check(gb.guns === kit.gun && gb.coins === 0 && gb.lobby, '6.3', 'co-op: back in the hall after the run, the guest carries its class\'s kit only, no coins', gb);
    const sv3 = await J(h, "const s = G.Coop.saved || {}; return { n: Object.keys(s).length, guns: Object.values(s).map((x) => (x.d.weapons || []).map((w) => w.id).join()).join('|'), coins: Object.values(s).map((x) => x.d.coins).join('|') };");
    info('9.5', 'back in the hall: what the host still keeps for the guest (host.js K.saved)', sv3);
    // the guest leaves the room (its page comes up again in its own hall, the same tab: the same page id)
    await g.eval("G.Coop.quit(); 1").catch(() => {});
    await sleep(1500);
    await g.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000); await g.booted(); await g.eval(PREP);
    await h.until('G.Coop.players.size === 1', 20000).catch(() => {});
    const gl = await J(g, 'return Object.assign(mineOf(), { room: !!G.Coop._inRoom });');
    info('9.6', 'the guest left the room: alone in its own hall', gl);
    // the host goes down alone (its own run, solo), then the guest asks to come into it by the bell
    await h.eval(`play(); goTo(${lift.x}, ${lift.z}, 0)`);
    await h.until("!!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 60000);
    await h.running(null, 90000); await h.eval('G.game.dev = { god: true, speed: 1 }; play()');
    const hs = await J(h, "return { live: G.Coop.live, solo: G.Coop.soloRun(), area: G.game.area, saved: Object.keys(G.Coop.saved || {}).length };");
    info('9.7', 'the host alone in its own run (its keepsakes of the last run still there?)', hs);
    let lateOk = true;
    try {
      await goToHost();
      await g.until("window.G && G.Coop && G.Coop.role === 'guest' && G.Coop.lateInfo && G.Lobby.active", 90000);
      await g.eval(PREP);
      // aboard its lift: it waits for the host's next area
      await g.eval(`play(); goTo(${lift.x}, ${lift.z}, 0)`);
      await h.until("G.Coop.pend.size > 0 && [...G.Coop.pend.values()].some((rp) => rp.lj)", 30000);
      // the host goes on to its next area: the guest comes in
      await h.eval("G.game.enterArea(2, 'combat'); 1");
      await g.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 90000);
      await g.running(null, 90000); await g.eval('G.game.dev = { god: true, speed: 1 }; play()'); await sleep(1000);
    } catch (e) { lateOk = false; info('9.8', 'the guest could not be brought into the host\'s run alone (test path): ' + String(e.message || e).slice(0, 300)); }
    if (lateOk) {
      const gj = await J(g, "return Object.assign(mineOf(), { msg: (document.getElementById('coop-msg') || {}).textContent || '' });");
      const brought = gj.guns.includes(rare.gun) || gj.coins === 900;
      check(!brought, '9.8', 'a guest that left the room and came into the host\'s next run (alone so far) at its next area: it starts with a fresh kit, not with what it carried in the host\'s last run', { guest: gj, lastRun: { gun: rare.gun, coins: 900 } });
    }
    const errs = [...h.errs, ...g.errs].filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs.length, '9.9', 'no errors on either page', errs.slice(0, 4).join(' | ').slice(0, 800));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nHALL INV AUDIT (co-op): ${fails.length} FAIL\n - ${fails.join('\n - ')}` : '\nHALL INV AUDIT (co-op): no FAIL');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
