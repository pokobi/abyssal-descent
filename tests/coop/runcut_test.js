'use strict';
// A shared run whose players are cut off, down, late or elsewhere, played on to its end (tests/coop/fullrun.js): it has to go on every time.
//   guest / host   that one's page loaded again: choosing a boon, waiting in a gate, before the last door, in the guardian's fight, as the
//                  last guardian has fallen, at the result
//   gates          the page loaded again where three gates stand open, each to something else: the guest's, the host's, then the guest's while the fight is on
//                  (fullrun.js compares the gates of the two pages)
//   gone           the guest gone for good at each of these
//   down           one down, the other down, both down with a lantern each, a screen left open, one down on the way to the last hall
//                  (the guest, the host), the host down as the last guardian has fallen
//   trio           three: one at another gate, one behind at the last door, one down through the fight and one gone in it
//   solo           alone: the page loaded again at each of these, the run taken up from its record
//   COOP_PORT=n node tests/coop/runcut_test.js [suite,suite ...]   (all of them: about an hour)
const { run } = require('./fullrun');
const X = { diff: 'extra', lv: 1, from: 19, seq: true, max: 30 };
const boss = (q) => (q.boss || []).reduce((x, b) => x + b[1], 0);
// the scenes: when they are there (who: the page it happens to), what holds the others meanwhile
const scenes = (who, act) => {
  const other = who ? 0 : 1; let top = 0;
  const all = async (c, o) => { for (let i = 0; i < c.pages.length; i++) if (c.pages[i]) await c.opt(i, o); };
  return [
    { name: 'choosing a boon', when: (a, s) => s[who] && s[who].area === 19 && s[who].st === 'buff', do: async (c) => { await c.sleep(1200); await c.opt(who, { freeze: '' }); await act(c); await c.opt(other, { hold: true }); } },
    { name: 'waiting in the gate', when: (a, s) => a.area === 19 && a.cl && s[who] && s[who].here && s[who].here !== 'hall', do: async (c) => { await c.sleep(1500); await act(c); await c.opt(other, { hold: false }); } },
    { name: 'on to the last hall', when: (a) => a.area === 21, do: async (c) => { await c.opt(other, { hold: true }); } },
    { name: 'before the last door', when: (a, s) => a.area === 21 && s[who] && s[who].here === 'hall', do: async (c) => { await c.sleep(1500); await act(c); await c.opt(other, { hold: false }); } },
    { name: 'in the last fight', when: (a, s) => { const b = boss(a); if (!a.eng) top = 0; else top = Math.max(top, b); return a.area === 21 && a.eng && !a.cl && top > 0 && b > 0 && b < top * 0.7; }, do: async (c) => { await all(c, { noRift: true }); await act(c); } },
    { name: 'the last guardian fallen', when: (a, s) => a.area === 21 && a.cl && a.rift, do: async (c) => { await c.sleep(1000); await act(c); await all(c, { noRift: false, stayEnd: true }); } },
    { name: 'at the result', when: (a, s) => s.every((q) => q.won), do: async (c) => { await c.sleep(1500); await act(c); await all(c, { stayEnd: false }); } },
  ];
};
const start = (who) => ({ name: 'set', when: (a) => a.area === 19, do: async (c) => { await c.opt(who, { freeze: 'buff' }); } });
const stays = async (c, s, what) => { const n = c.pages[0]; const a0 = (await c.snap(n)); for (let i = 0; i < 9; i++) { await c.sleep(1000); const a = await c.snap(n); if (a.area !== a0.area || a.eng !== a0.eng) { c.fail(`${what}: went on without it`); return; } } c.log('     ' + what + ': waited for'); };
const fall = async (c, i) => { if (!(await c.pages[i].eval('__rb.fall()'))) c.fail(`player ${i} would not fall`); await c.sleep(500); };
const up = async (c, i) => c.pages[i].eval('!G.player.dead');
// alone: the page again, and from its hall back into the run by its record (none left: the run is over, and it stays in the hall)
const again = async (c) => {
  // (as anyone would: the title comes up, 続きから is pressed there; with no run left to go on with, in to the hall)
  await c.reload(0); const p = c.pages[0]; await p.until("!window.__old && !!window.G && !!G.game && (G.game.state === 'title' || (G.Lobby && G.Lobby.active)) && document.getElementById('loading').classList.contains('done')", 150000); await c.sleep(1500);
  const k = await p.eval("(() => { const a = document.getElementById('t-cont'), b = document.getElementById('t-enter'); if (a && !a.disabled) { a.click(); return a.textContent.trim(); } if (b) { b.click(); return b.textContent.trim(); } return 'neither'; })()"); c.log('     the title, pressed: ' + k);
  // (a boon still owed is offered again as the run is taken up: its screen may be up before the first look)
  await p.until("G.game.run && /^(playing|buff)$/.test(G.game.state) && !G.game._warming && !G.game.transitioning", 90000);
};
const S = {
  solo: { n: 1, legs: [Object.assign({ name: 'alone, the page loaded again', on: [start(0), ...scenes(0, again).filter((e) => !/gate|door|hall/.test(e.name))] }, X)] },
  guest: { n: 2, legs: [Object.assign({ name: 'the guest loads its page again', on: [start(1), ...scenes(1, (c) => c.reload(1))] }, X)] },
  host: { n: 2, legs: [Object.assign({ name: 'the host loads its page again', on: [start(0), ...scenes(0, (c) => c.reload(0))] }, X)] },
  gates: { n: 2, legs: [Object.assign({}, X, { name: 'three gates open, one page loaded again', from: 15, kind: 'combat', jumps: [[16, 16, 'combat'], [17, 17, 'combat']], until: (a, s) => s.length === 2 && s.every((q) => q.area === 18 && q.st === 'playing'), on: [
    { name: 'set', when: (a) => a.area === 15, do: async (c) => { await c.opt(0, { hold: true }); await c.opt(1, { hold: true }); } },
    ...[[15, 1], [16, 0]].map(([n, who]) => ({ name: (who ? 'the guest' : 'the host') + ' again, the gates of area ' + n + ' open', when: (a, s) => a.area === n && s.every((q) => q.area === n && q.cl && !q.rp && q.st === 'playing' && q.gx && !q.tomes), do: async (c) => {
      const g = c.s.map((q) => q.gx); await c.reload(who); c.held = [n, g[0]]; } })).flatMap((e, i) => [e, { name: 'both there again', when: (a, s) => s.length === 2 && s.every((q) => q.area === [15, 16][i] && q.cl && q.gx && q.st === 'playing' && !q.tr), do: async (c) => {
      await c.sleep(2500); const s = await c.all(c.snap); c.log('     before ' + c.held[1] + ' | now ' + s.map((q) => q.gx).join(' / ')); if (s.some((q) => q.gx !== c.held[1])) c.fail('the gates are others than before the page was loaded again: ' + JSON.stringify([c.held[1], s.map((q) => q.gx)]));
      await c.opt(0, { hold: false }); await c.opt(1, { hold: false }); } }, { name: 'set', when: (a) => a.area === [16, 17][i], do: async (c) => { await c.opt(0, { hold: i === 0 }); await c.opt(1, { hold: i === 0 }); } }]),
    { name: 'the guest again in the fight', when: (a, s) => a.area === 17 && !a.cl && a.foes > 0, do: async (c) => { await c.reload(1); } },
  ] })] },
  gone: { n: 2, legs: [0, 1, 3, 4, 5, 6].map((k) => {
    const L = scenes(1, (c) => c.leave(1)), e = Object.assign({}, L[k], { do: async (c) => { await L[k].do(c); await c.opt(0, { hold: false, noRift: false, stayEnd: false }); } }), on = k === 0 ? [start(1), e] : k === 1 ? [{ name: 'set', when: (a) => a.area === 19, do: (c) => c.opt(0, { hold: true }) }, e] : k === 3 ? [L[2], e] : k === 4 ? [e] : k === 5 ? [{ name: 'set', when: (a) => a.area === 21, do: async (c) => { await c.opt(0, { noRift: true }); await c.opt(1, { noRift: true }); } }, e] : [{ name: 'set', when: (a) => a.area === 21, do: async (c) => { await c.opt(0, { stayEnd: true }); await c.opt(1, { stayEnd: true }); } }, e];
    return Object.assign({}, X, { name: 'the guest gone: ' + e.name, on, from: k < 2 ? 19 : 21 });
  }) },
  down: { n: 2, legs: [
    // (js/coop/sync.js toHall: the host lying outside, the rest before the door - nobody told the host's page the fight was on, and no guardian came)
    Object.assign({}, X, { name: 'the host down on the way to the last hall', from: 21, pre: 'if (__rb.opt.id === 0) __rb.opt.holdHall = true', on: [
      { name: 'it falls', when: (a, s) => a.area === 21 && s[1].here === 'hall' && !a.eng, do: async (c) => { await stays(c, null, 'the host behind on the road'); await fall(c, 0); await c.opt(0, { holdHall: false }); } },
      { name: 'the fight begins', when: (a, s) => a.eng && s[1].eng && (a.boss || []).length > 0 && (s[1].boss || []).length > 0, do: async (c) => {
        const q = await Promise.all(c.pages.map((p) => p.eval('JSON.stringify([+G.player.pos.z.toFixed(1), G.world.arenaD, G.player.dead ? 1 : 0, G.enemies.list.filter((e) => e.boss || e.def.boss).map((e) => e.def.id)])'))); c.log('     where each is (z, the hall\'s door, down, guardians): ' + q.join(' ')); if (!q.every((x) => JSON.parse(x)[0] < JSON.parse(x)[1])) c.fail('one of them is left outside');
      } },
      // (pushed out of the great heap's round it came out behind the wall of light, 0.6 m through: out of the fight, and the rift out of its reach
      // - the host down, nobody could end the run. js/player.js carry, tests/carry_check.js; the host's word here is the very one it sends then)
      { name: 'the guest by the wall of light, pushed at it by the guardian', when: (a, s) => a.eng && s[1].eng, do: async (c) => {
        const g = c.pages[1]; let far = 0, l = 0;
        for (const d of [1.2, 2.5, 3.7]) {
          await g.eval("(() => { const P = G.player; P.pos.set(38, 0.05, 63); P.vel.set(0, 0, 0); return 1; })()");
          await c.pages[0].eval(`(() => { const K = G.Coop; K.send({ t: 'pfx', o: { dp: [0, 0, ${d}] } }, [...K.players.keys()].find((i) => i)); return 1; })()`); await c.sleep(250);
          const q = JSON.parse(await g.eval('JSON.stringify([+G.player.pos.z.toFixed(2), G.world.ledgeZ])')); far = Math.max(far, q[0]); l = q[1];
        }
        c.log(`     the farthest it came: z ${far} (the wall of light: ${l})`); if (!(far < l)) c.fail('pushed out through the wall of light');
        await g.eval("(() => { const w = G.world, P = G.player; if (P.pos.z > w.ledgeZ) { P.pos.set(38, 0.05, 60); P.vel.set(0, 0, 0); } return 1; })()");
      } },
      // (and with no tile to stand on it would be put back on the ledge, behind that wall: bosses6.js TR.fallSpot)
      { name: 'the guest over the edge, not one tile whole on its screen', when: (a, s) => a.eng && s[1].eng, do: async (c) => {
        const g = c.pages[1]; await g.eval("for (const t of G.world.tiles) { t.state = 'down'; t.mesh.visible = false; t.col.alive = false; } 1"); await c.sleep(4000);
        const [z, l, y] = JSON.parse(await g.eval('JSON.stringify([+G.player.pos.z.toFixed(1), G.world.ledgeZ, +G.player.pos.y.toFixed(1)])')); c.log(`     it stands at z ${z}, y ${y} (the wall of light: ${l})`); if (!(z < l)) c.fail('put back outside the wall of light');
      } },
    ] }),
    Object.assign({}, X, { name: 'down', from: 17, jumps: [[19, 19, 'combat']], on: [
      { name: 'the guest down as the gate opens', when: (a, s) => a.area === 17 && s.every((q) => q.cl && !q.rp && q.st === 'playing' && !q.tomes), do: async (c) => { await fall(c, 1); } },
      { name: 'the host down as the gate opens', when: (a, s) => a.area === 18 && s.every((q) => q.cl && !q.rp && q.st === 'playing'), do: async (c) => { if (!(await up(c, 1))) c.fail('the guest is still down in the next area'); await fall(c, 0); } },
      { name: 'both down, a lantern each', when: (a, s) => a.area === 19 && !a.cl && a.foes > 0, do: async (c) => {
        if (!(await up(c, 0))) c.fail('the host is still down in the next area');
        for (const p of c.pages) await p.eval('G.player.revives = 1; 1'); await c.sleep(1500); await Promise.all([fall(c, 0), fall(c, 1)]);
        await c.pages[0].until('!G.player.dead', 20000).catch(() => c.pages[1].until('!G.player.dead', 1000)).catch(() => c.fail('nobody got up by a lantern')); c.log('     up again: ' + [await up(c, 0), await up(c, 1)].join()); await c.opt(1, { holdHall: true });
      } },
      { name: 'the guest down on the way to the last hall', when: (a, s) => a.area === 21 && a.here === 'hall' && !a.eng, do: async (c) => { await fall(c, 1); await c.opt(1, { holdHall: false }); } },
      { name: 'it is in the hall with the rest', when: (a) => a.area === 21 && a.eng, do: async (c) => { await c.sleep(1500); const z = await c.pages[1].eval('[G.player.pos.z, G.world.arenaD, G.game.bossEngaged ? 1 : 0].join()'); const [pz, ad, en] = z.split(',').map(Number); if (!(pz < ad) || !en) c.fail('the fallen guest was left outside: ' + z); } },
    ] }),
    Object.assign({}, X, { name: 'one behind, a screen or the bag open', from: 19, kind: 'combat', on: [
      { name: 'set', when: (a) => a.area === 19, do: async (c) => { await c.opt(1, { freeze: 'buff', hold: true }); } },
      { name: 'a screen left open', when: (a, s) => a.area === 19 && s[1].st === 'buff', do: async (c) => { await c.opt(1, { freeze: 'buff' }); await c.sleep(6000); await stays(c, null, 'one choosing a boon'); await c.opt(1, { freeze: '' }); } },
      { name: 'the other goes on', when: (a, s) => a.area === 19 && a.here, do: async (c) => { await stays(c, null, 'one behind at the gate'); await c.opt(1, { hold: false }); } },
      { name: 'set', when: (a) => a.area === 20, do: async (c) => { await c.opt(1, { hold: true }); } },
      { name: 'the bag left open', when: (a, s) => a.area === 20 && a.here, do: async (c) => { await c.opt(1, { idle: true }); await c.pages[1].eval('G.game.state === "playing" && G.InvUI.open(); 1'); await stays(c, null, 'one with the bag open'); await c.opt(1, { idle: false, hold: false }); } },
    ] }),
    Object.assign({}, X, { name: 'both down in the last fight, then the host as it is over', from: 21, on: [
      { name: 'both down, a lantern each', when: (a) => a.area === 21 && a.eng && boss(a) > 0, do: async (c) => { for (const p of c.pages) await p.eval('G.player.revives = 1; 1'); await c.sleep(1500); await Promise.all([fall(c, 0), fall(c, 1)]); for (let i = 0; i < 25 && !(await up(c, 0)) && !(await up(c, 1)); i++) await c.sleep(1000); if (!(await up(c, 0)) && !(await up(c, 1))) c.fail('nobody got up by a lantern'); await c.opt(1, { noRift: true }); await c.opt(0, { noRift: true }); } },
      { name: 'the host down before the rift', when: (a, s) => a.cl && a.rift, do: async (c) => { if (!(await up(c, 1))) { c.log('     (the guest is down: the host is left up)'); } else await fall(c, 0); await c.opt(1, { noRift: false }); await c.opt(0, { noRift: false }); } },
    ] }),
  ] },
  trio: { n: 3, legs: [
    Object.assign({}, X, { name: 'three, apart', from: 18, kind: 'combat', pre: 'if (__rb.opt.id === 2) __rb.opt.holdHall = true', on: [
      { name: 'set', when: (a) => a.area === 18, do: async (c) => { await c.opt(2, { ownGate: true, gate: 0 }); await c.opt(1, { ownGate: true, gate: 1 }); await c.opt(0, { ownGate: true, gate: 1 }); } },
      { name: 'one at another gate', when: (a, s) => a.area === 18 && s.every((q) => q.here), do: async (c) => { c.log('     each at: ' + c.s.map((q) => q.here).join()); if (new Set(c.s.map((q) => q.here)).size < 2) c.fail('all at the same gate'); await stays(c, null, 'one at another gate'); await c.opt(2, { gate: 1 }); } },
      { name: 'the two before it', when: (a, s) => a.area === 21 && s[0].here === 'hall' && s[1].here === 'hall', do: async (c) => { await stays(c, null, 'one behind at the last door'); await c.opt(2, { holdHall: false }); } },
      { name: 'one down, one gone in the fight', when: (a) => a.area === 21 && a.eng && boss(a) > 0, do: async (c) => { await c.sleep(1500); await fall(c, 1); await c.leave(2); } },
    ] }),
  ] },
};
(async () => {
  const want = (process.argv[2] || Object.keys(S).join(',')).split(','); let bad = 0;
  for (const k of want) { const [g, i] = k.split(':'), o = S[g]; if (!o) throw new Error('what group is ' + k); const r = await run(Object.assign({ tag: 'cut_' + k.replace(':', '_') }, o, i ? { legs: [o.legs[i - 1]] } : null)); bad += r.bad; console.log(`${r.bad ? 'FAIL' : 'ok  '} ${k}`); }
  console.log(bad ? `\nRUNCUT TEST: ${bad} problems` : '\nRUNCUT TEST PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
