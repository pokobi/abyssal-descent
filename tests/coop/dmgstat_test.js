'use strict';
// Each player's 与ダメージ in co-op (run.dmgDealt: the Esc table, team.js K.statsHTML, and the result screen) - js/combat.js, js/coop/host.js, client.js:
//  (a) a guest's blows on the host's foe count for the guest only (the host takes them in, info.remote, without counting them);
//  (b) the host's blows count for the host only;
//  (c) a burn and poison the guest put on, ticking on the host after the guest has gone off, count for the guest (told by the host: 'dcr'),
//      and one the host puts on counts for the host;
//  (d) the two counts together come to what the foe lost (health and shield), within 1% (a blow's numbers are rounded to 0.01 on the wire);
//  (e) the Esc table's rows show those counts.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9682;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'S' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(1500);
    const play = 'G.ui.clearScreen(); G.game.state = "playing"; 1';
    await h.eval(play); await g.eval(play);
    // the host's other foes out of the way, one foe of the test's own beside the host, held still (its statuses still tick: game.js)
    await h.eval(`(() => {
      const GM = G.game; GM.dev = { god: true, speed: 1, freeze: true };
      for (const e of G.enemies.list) if (e.alive && !e.custom) { e.alive = false; e.remove(); e.removed = true; }
      const P = G.player, e = GM.spawnEnemy({ def: G.ENEMY_BY_ID.skeleton_normal, at: { x: P.pos.x + 3, y: P.pos.y, z: P.pos.z } });
      e.maxHp = e.hp = 1e5; e.shield = 0; e.maxShield = 600; e.elite = false; e.mut = null; e.dmgMul = null; e.inv = null; e.defDown = null; e.def = Object.assign({}, e.def, { frontArmor: 0 });
      P.stats.critChance = 0; P.stats.elemChance = 0;
      window.__F = e; return 1;
    })()`);
    await h.until('window.__F._nid > 0', 5000);
    const id = await h.eval('window.__F._nid');
    await g.until(`G.enemies.list.some((x) => x._nid === ${id} && x.alive)`, 8000);
    const rep = `G.enemies.list.find((x) => x._nid === ${id})`;
    await g.eval(`(() => { const P = G.player, f = ${rep}; P.pos.set(f.pos.x + 6, f.pos.y, f.pos.z); P.vel.set(0, 0, 0); P.stats.critChance = 0; P.stats.elemChance = 0; })(); ${play}`);
    await sleep(600);
    const lost = () => h.eval('window.__F.maxHp - window.__F.hp');
    const hostD = () => h.eval('G.game.run.dmgDealt || 0');
    const guestD = () => g.eval('G.game.run.dmgDealt || 0');
    const base = { f: await lost(), h: await hostD(), g: await guestD(), sh: 0 };
    const near = (a, b, tol) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * tol);

    // ---------------- (a) the guest's blows, a shield on the foe first ----------------
    await h.eval('window.__F.shield = 300; 1');
    await g.until(`${rep}.shield > 299`, 4000).catch(() => {});
    let f0 = await lost(), h0 = await hostD(), g0 = await guestD();
    for (let i = 0; i < 8; i++) { await g.eval(`G.combat.damageEnemy(${rep}, 90, { src: 'bullet' }); 1`); await sleep(150); }
    await sleep(800);
    let shGone = await h.eval('300 - window.__F.shield');
    let fa = (await lost()) - f0 + shGone, ha = (await hostD()) - h0, ga = (await guestD()) - g0;
    base.sh += shGone;
    check(fa > 300 && ha === 0, `(a) the guest's blows: the host's 与ダメージ stays (${ha.toFixed(1)}), the foe lost ${fa.toFixed(1)} (shield ${shGone.toFixed(1)} of it)`);
    check(near(ga, fa, 0.01), `(a) the guest's 与ダメージ is what its blows took (${ga.toFixed(1)} / ${fa.toFixed(1)})`);

    // ---------------- (b) the host's blows ----------------
    f0 = await lost(); h0 = await hostD(); g0 = await guestD();
    await h.eval(`(() => { for (let i = 0; i < 6; i++) G.combat.damageEnemy(window.__F, 80, { src: 'bullet' }); })(); 1`);
    await sleep(1200);
    const fb = (await lost()) - f0, hb = (await hostD()) - h0, gb = (await guestD()) - g0;
    check(fb > 0 && gb === 0, `(b) the host's blows: the guest's 与ダメージ stays (${gb.toFixed(1)}), the foe lost ${fb.toFixed(1)}`);
    check(near(hb, fb, 0.001), `(b) the host's 与ダメージ is what its blows took (${hb.toFixed(1)} / ${fb.toFixed(1)})`);

    // ---------------- (c) the guest's burn and poison, ticking on the host after the guest has gone off ----------------
    f0 = await lost(); h0 = await hostD(); g0 = await guestD();
    await g.eval(`(() => { const f = ${rep}; f.au = null; G.combat.ignite(f, 3); G.combat.status(f, 'poison', 4); const P = G.player; P.pos.x += 40; })(); 1`);
    await h.until('window.__F.st.burn > 0 && window.__F.st.poison > 0', 4000).catch(() => {});
    check(await h.eval('window.__F._dotBy === 1'), `(c) the host has the guest's burn and poison on the foe, the guest's (by ${await h.eval('window.__F._dotBy')})`);
    await h.until('!(window.__F.st.burn > 0) && !(window.__F.st.poison > 0)', 20000).catch(() => {});
    await sleep(1200);
    const fc = (await lost()) - f0, hc = (await hostD()) - h0, gc = (await guestD()) - g0;
    check(fc > 20 && hc === 0, `(c) the guest's burn and poison: the host's 与ダメージ stays (${hc.toFixed(1)}), the foe lost ${fc.toFixed(1)}`);
    check(near(gc, fc, 0.01), `(c) the guest's 与ダメージ takes in its burn and poison ticking on the host (${gc.toFixed(1)} / ${fc.toFixed(1)})`);
    // the host's own burn: the host's
    f0 = await lost(); h0 = await hostD(); g0 = await guestD();
    // (bare first: a foe wet with the rain boils instead of catching - element.js EL.give)
    const was = await h.eval(`(() => { const f = window.__F, was = G.Elem.auraOf(f); f.au = null; G.combat.ignite(f, 3); return was || 'bare'; })()`);
    check(await h.eval('!window.__F._dotBy && window.__F.st.burn > 0'), `(c) a burn the host puts on is the host's (it was ${was}, by ${await h.eval('window.__F._dotBy || 0')}, burning ${await h.eval('+(window.__F.st.burn || 0).toFixed(1)')})`);
    await h.until('!(window.__F.st.burn > 0)', 20000).catch(() => {});
    await sleep(1200);
    const fd = (await lost()) - f0, hd = (await hostD()) - h0, gd = (await guestD()) - g0;
    check(fd > 10 && gd === 0 && near(hd, fd, 0.001), `(c) the host's burn counts for the host (${hd.toFixed(1)} / ${fd.toFixed(1)}), not the guest (${gd.toFixed(1)})`);

    // ---------------- (d) together ----------------
    const fAll = (await lost()) - base.f + base.sh, hAll = (await hostD()) - base.h, gAll = (await guestD()) - base.g;
    check(near(hAll + gAll, fAll, 0.01), `(d) host ${hAll.toFixed(1)} + guest ${gAll.toFixed(1)} = ${(hAll + gAll).toFixed(1)}, the foe lost ${fAll.toFixed(1)} (health and shield; 1% allowed)`);

    // ---------------- (e) the Esc table ----------------
    await sleep(2600); // (the numbers go round every 2 s: team.js)
    const rows = async (pg) => JSON.parse(await pg.eval(`JSON.stringify((() => { const d = document.createElement('div'); d.innerHTML = G.Coop.statsHTML(); return [...d.querySelectorAll('tr')].slice(1).map((r) => [r.cells[0].textContent.trim(), +r.cells[2].textContent.replace(/[^0-9]/g, '')]); })())`));
    const rh = await rows(h), rg = await rows(g);
    const hR = Math.round(await hostD()), gR = Math.round(await guestD());
    const cell = (rs, n) => (rs.find((r) => r[0].startsWith(n)) || [n, NaN])[1];
    check(cell(rh, 'Host') === hR && cell(rh, 'Guest') === gR, `(e) the host's table: Host ${cell(rh, 'Host')} (${hR}), Guest ${cell(rh, 'Guest')} (${gR})`);
    check(cell(rg, 'Host') === hR && cell(rg, 'Guest') === gR, `(e) the guest's table: Host ${cell(rg, 'Host')} (${hR}), Guest ${cell(rg, 'Guest')} (${gR})`);
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nDMGSTAT TEST FAILED (${fails.length})` : '\nDMGSTAT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
