'use strict';
// Co-op, the lift chamber of the first area (js/arrival.js, js/coop/arrival.js). No god mode: the shelter is what keeps the players whole.
//  - both pages build the room (the same world: fpOk), both players begin inside it;
//  - the host holds a guest sheltered only while it has seen it inside (K.arrSafe); foes at the door take nothing off either;
//  - the host steps out: the area's clock starts on both ('ar' g), the grate stays up while the guest is inside;
//  - the guest steps out: the host has it out (arrOutK), the grate drops on both pages;
//  - a guest saying nothing more cannot get its shelter back: in the room again, the host does not hold it sheltered;
//  - one joining once the grate is down comes in at the doorway, outside, not sheltered; one coming back keeps that it had stepped out.
//   COOP_PORT=9935 node tests/coop/arrival_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9935;
// (the room on every page from its first line: a page that joins a run going on builds its world as soon as it is in, before the test
// could take window.ABYSS_NOARR away from it - the late one came in to a first area with no room in it)
process.env.ARRIVAL = '1';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const pages = [];
  try {
    const q = '&local=1&lat=30&jit=10', room = 'A' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    // (every test page leaves the room out, cdp.js: this one wants it, on every page, before its run is built)
    const want = 'window.ABYSS_NOARR = 0; G.save.data.settings.volume = 0; G.sfx.setVolume(0); 1';
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    const h = await ch.page(url('Host', true)); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await h.eval(want);
    await sleep(300);
    let g = await ch.page(url('Guest')); pages.push(g);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    await g.eval(want);
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(2500);
    const ev = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const put = (pg, where, d) => pg.eval(`(() => { const R = G.world.arrival, P = G.player; if (!R) return 0;
      if (${JSON.stringify(where)} === 'in') P.pos.set(R.cx + ${d || 0}, R.fy + 0.05, (R.zF + R.zB) / 2); else P.pos.set(R.out.x + ${d || 0}, R.out.y + 0.05, R.out.z - 1.5);
      P.vel.set(0, 0, 0); return 1; })()`);
    const st = (pg) => ev(pg, `const r = G.game.run, R = G.world.arrival; return { room: !!R, mine: G.Arrival.mine(), out: !!r.arrOut, go: !!r.arrGo, shut: !!r.arrShut, gate: !!(R && R.gate.alive), outK: r.arrOutK || null, hp: G.player.hp };`);

    check(await g.eval('G.Coop.fpOk') === true, 'the guest builds the same world, the room in it');
    await put(h, 'in', -1); await put(g, 'in', 1);
    await sleep(1200);
    const S0 = await st(h), G0 = await st(g);
    check(S0.room && G0.room, 'the room on both pages');
    check(S0.mine && G0.mine, `both begin sheltered (${JSON.stringify([S0, G0])})`);
    const safe = await h.eval('(() => { const rp = [...G.Coop.players.values()].find((x) => x.id); return !!(rp && G.Coop.arrSafe(rp)); })()');
    check(safe, 'the host holds the guest sheltered (seen inside)');
    // foes brought to the door: neither loses HP
    await h.eval(`(() => { const R = G.world.arrival; let i = 0; for (const e of G.enemies.list) if (e.alive && !e.boss && !e.ally && i < 4) { e.pos.set(R.cx + (i - 1.5) * 1.2, R.fy + 0.05, R.zo - 1.6); i++; } return i; })()`);
    await sleep(5000);
    const S1 = await st(h), G1 = await st(g);
    check(S1.hp >= S0.hp && G1.hp >= G0.hp, `five seconds with foes at the door: no HP lost (${S0.hp}->${S1.hp}, ${G0.hp}->${G1.hp})`);
    check(!S1.go && !G1.go, 'nobody out: the clock held on both');

    // ---- the host steps out
    await put(h, 'out');
    await sleep(1200);
    const S2 = await st(h), G2 = await st(g);
    check(S2.out && S2.go && !S2.mine, `the host is out (${JSON.stringify(S2)})`);
    check(G2.go && !G2.out && G2.mine, `the clock starts on the guest's page, the guest still sheltered (${JSON.stringify(G2)})`);
    check(!S2.shut && !G2.shut, 'the grate stays up while the guest is inside');

    // ---- the guest steps out
    await put(g, 'out', 1);
    await sleep(1500);
    const S3 = await st(h), G3 = await st(g);
    check(G3.out && !G3.mine, 'the guest is out');
    check(Array.isArray(S3.outK) && S3.outK.length >= 1, `the host has it out (${JSON.stringify(S3.outK)})`);
    check(S3.shut && S3.gate && G3.shut && G3.gate, `everyone out: the grate is down on both (${JSON.stringify([S3.shut, S3.gate, G3.shut, G3.gate])})`);

    // ---- a guest cannot take its shelter back
    await g.eval('G.game.run.arrOut = 0; 1'); await put(g, 'in');
    await sleep(1000);
    const back = await h.eval('(() => { const rp = [...G.Coop.players.values()].find((x) => x.id); return !!(rp && G.Coop.arrSafe(rp)); })()');
    check(!back, 'a guest out once is not held sheltered by the host, whatever its page says');
    await g.eval('G.game.run.arrOut = 1; 1'); await put(g, 'out');

    // ---- one coming in after the grate is down: at the doorway, outside
    const l = await ch.page(url('Late')); pages.push(l);
    await l.booted();
    await l.eval(want);
    await l.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined && !!G.world', 90000);
    await l.eval(off); await l.running();
    await sleep(2000);
    const L = await ev(l, `const R = G.world.arrival; return { room: !!R, inside: !!(R && G.Arrival.inside(G.player.pos)), mine: G.Arrival.mine(), out: !!G.game.run.arrOut, shut: !!G.game.run.arrShut, gate: !!(R && R.gate.alive) };`);
    check(L.room && L.shut && L.gate, `the late one sees the grate down (${JSON.stringify(L)})`);
    check(!L.inside && !L.mine, 'and stands outside it, not sheltered');

    // ---- the guest drops out and comes back: still out
    await g.close(); pages.splice(pages.indexOf(g), 1);
    await sleep(9500);
    g = await ch.page(url('Guest')); pages.push(g);
    await g.booted();
    await g.eval(want);
    await g.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined && !!G.world', 90000);
    await g.eval(off); await g.running();
    await sleep(2000);
    const G4 = await st(g);
    check(G4.out && !G4.mine && G4.shut, `the returning guest is still out (${JSON.stringify(G4)})`);
    const errs = pages.flatMap((pg) => pg.errs || []);
    check(!errs.length, 'no errors on the pages ' + errs.slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\nFAILED ${fails.length}` : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})();
