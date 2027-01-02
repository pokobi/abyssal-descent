'use strict';
// The last field of a run on every screen (js/coop/host.js lastField, scan; js/coop/client.js bfl; js/bosses6.js TR.sky), a host and a guest
// whose page is loaded afresh in the middle of the fight. Sound off.
//  deep: extra's last area, two deep guardians on the falling tiles (js/bossabyss.js)
//    1. a tile about to go counts down on the guest's screen at the game's own pace; one back at once on the host comes back there too;
//    2. come back, the guest has every tile as the host has it (gone, about to go, on its way back) and stands on a whole one;
//    3. one of the two felled: the guest's floor is still the host's, tile for tile;
//    4. come back while the last one falls: the area is cleared there too, and its rift stands where the host's does.
//  crown: the last guardian of its own (the dev menu's), the first form
//    5. come back, the guest has the constructs under the host's numbers, the tile that is gone, and the reversal under way; its blow on
//       a construct breaks that one on the host.
//  sky: the second form
//    6. come back after the crown broke, the guest stands on the sky floor, with its segments, constructs and vortex as the host has them, and
//       its page lets no segment fall by itself.
//  fallen: 7. come back while the Avatar falls: on the sky floor all the same, with the rift.
//  turn: 8. come back in the middle of the change of form: carried up with it, onto the sky floor.
//  graves: 9. told how an area stands, a guest is rid of the graves woken already.
//  10. no errors on either page.
//   COOP_PORT=10049 node tests/coop/joinlast_test.js [deep,crown,sky,fallen,turn,graves: some of them]      (ROOT=<another copy of the game>)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 10049;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [], only = (process.argv[2] || process.env.ONLY || 'graves,deep,crown,sky,fallen').split(',').filter(Boolean), want = (f) => only.includes(f);
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, code) => JSON.parse(await p.eval('JSON.stringify(' + code + ')'));
  const say = (s) => console.log(`--- ${s} (${Math.round((Date.now() - t0) / 1000)} s)`);
  try {
    const q = '&local=1&lat=40&jit=20', room = 'J' + Math.random().toString(36).slice(2, 6).toUpperCase();
    // (on every load of the guest's page: the hall of the sovereign when the test is there, and what is seen of it the moment it is there)
    const init = `(() => {
      const iv = setInterval(() => {
        if (!(window.G && G.bosses && G.bosses.forArea && G.Coop && G.Coop.handlers)) return;
        clearInterval(iv);
        if (sessionStorage.getItem('jl') === 'king') G.bosses.forArea = () => 'sovereign';
      }, 5);
      setInterval(() => {
        const b = window.G && G.bosses && G.bosses.active; if (!b) return;
        if (b.act && b.act.k === 'gravity' && window.__gv === undefined) window.__gv = b.act.t;
        // (seen, and out of the way: its pull would carry the guest off the floor, and how long it is there is not what is asked)
        if (b.holes && b.holes[0] && window.__hv === undefined) { const o = b.holes[0]; window.__hv = o.t; window.__hc = [Math.round(o.c.x), Math.round(o.c.z)]; b.dropHole(o); }
      }, 5);
    })()`;
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`, init);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 180000);
    // (nothing drawn, no harm to anyone, and a page with no hold of the pointer put back in play)
    const quiet = `(() => { G.save.data.settings.volume = 0; if (G.sfx.setVolume) G.sfx.setVolume(0);
      G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.game.dev = { god: true, speed: 1 }; G.combat.damagePlayer = () => 0;
      if (!window.__pl) window.__pl = setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 100);
      return 1; })()`;
    await h.eval(quiet); await g.eval(quiet);
    await h.eval(`(() => {
      window.__hook = (fn) => { const H = G.Coop.handlers, r = H.ready; H.ready = function (m, from) { H.ready = r; fn(() => r.call(H, m, from)); }; return 1; };
      window.__fell = () => { for (const b of G.bosses.all()) { for (const p of b.parts) p.hp = 0; b.hp = 0; b.kill(); } };
      window.__hold = (b) => { if (b.act) b.end(99); Object.assign(b, { cd: 1e6, segT: 1e6, bhT: 1e6, conCd: 1e6, conT: 1e6, tearT: 1e6 }); };
      return 1; })()`);
    await h.eval("G.Coop.diff = { id: 'extra', lv: 6 }; G.Coop.begin(); 1");
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await h.eval(quiet); await g.eval(quiet);
    const LAST = await h.eval('G.Run.areas()');
    // the guest's page loaded afresh: gone without a word and back in the run a little later
    const back = async () => {
      await g.send('Page.reload', { ignoreCache: false });
      await sleep(1000);
      await g.booted();
      await g.until('G.Coop && G.Coop.live && G.game.run && G.Coop.fpOk !== undefined', 90000);
      await g.eval(quiet);
    };
    const go = async () => {
      await h.eval(`G.game.area = ${LAST - 1}; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await g.eval("G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = 'playing'; window.__w0 = G.world; 1");
      await h.eval(`G.Coop.go(${LAST}, 'boss'); 1`);
      await g.until('G.world !== window.__w0 && G.game.stage === "boss" && G.Coop.fpOk !== undefined', 90000);
      check(await g.eval('G.Coop.fpOk === true && !!G.world.final && !!G.world.tiles'), 'the last field, the same on both sides');
      await sleep(600);
      // (the host to the side: the ways in, by the middle, are to fall below)
      await h.eval('(() => { const w = G.world; G.player.pos.set(w.arenaCenter.x + 14, 0.2, (w.ledgeZ || w.arenaD) - 5); G.player.grounded = true; })(); 1');
      await h.until('G.game.bossEngaged && G.bosses.all().length > 0', 30000);
      const n = await h.eval('G.bosses.all().length');
      await g.until(`G.bosses.all().length === ${n}`, 60000);
      await sleep(2500);
      return n;
    };
    // the tiles, or the sky floor's segments, that are not whole: [which, state, time left]. (Falling and gone are one here: the two pages are a moment apart)
    const ROWS = (l) => `(${l}).map((t, i) => [i, t.state === 'fall' ? 'down' : t.state, +(t.timer || 0).toFixed(1)]).filter((r) => r[1] !== 'up')`;
    const TILES = ROWS('G.bosses.terrain.tiles()'), SEGS = ROWS('(G.bosses.active && G.bosses.active.stg || { segs: [] }).segs');
    // (the clocks of the floor stand still on the guest's page while it is made ready: on a busy machine it is some seconds behind, of the 200 given here)
    const same = (a, b) => a.length === b.length && a.every((r, i) => r[0] === b[i][0] && r[1] === b[i][1] && (r[1] === 'down' || b[i][2] - r[2] > -1 && b[i][2] - r[2] < 12));
    const CONS = '((G.bosses.active || {}).constructs || []).map((c) => [G.bosses.active.parts.indexOf(c.p), +c.pos.x.toFixed(2), +c.pos.z.toFixed(2)])';
    // (the same ones in the same places: not to the last digit, a place at the half of a metre rounds to either side)
    const alike = (a, b) => a.length === b.length && a.every((c, i) => c[0] === b[i][0] && Math.hypot(c[1] - b[i][1], c[2] - b[i][2]) < 0.6);

    if (want('graves')) {
      say('graves');
      const put = "(() => { const w = G.world, P = G.player.pos; w.graves = [0, 1, 2].map((i) => ({ x: P.x + 30 + i * 4, y: 0, z: P.z, ry: 0 })); G.Graves.build(w); return G.Graves.list.length; })()";
      check(await h.eval(put) === 3 && await g.eval(put) === 3, 'three graves on both');
      // (woken with nobody told, as it was before this guest came)
      await h.eval('(() => { const K = G.Coop; K._net = true; try { G.Graves.trigger(G.Graves.list.find((o) => o.i === 1)); } finally { K._net = false; } G.Graves.list = G.Graves.list.filter((o) => !o.used); K.catchUp(1); return 1; })()');
      await sleep(700);
      check((await J(g, 'G.Graves.list.map((o) => o.i)')).join() === '0,2', 'told how the area stands, the guest is rid of the one woken already');
    }

    if (want('deep')) {
      say('deep');
      const n = await go();
      check(n === 2, 'two deep guardians ' + JSON.stringify(await J(g, 'G.bosses.all().map((b) => b.def.id)')));
      // (they stand still, and tear nothing: what falls is the test's)
      await h.eval(`(() => {
        for (const b of G.bosses.all()) { const u = b.update; b.update = function (dt) { if (this.dead) return u.call(this, dt); this.aby.ran = true; }; }
        Object.assign(G.world.abyssFl, { ft: 1e9, st: 3 }); G.world.abyssFl.tr._restoreQ = [];
        const T = G.bosses.terrain; T.restoreAll(true);
        const far = T.tiles().filter((t) => t.state === 'up').sort((a, b) => a.cz - b.cz), w = G.world;
        window.__T = { m: far[0], a: far[2], b: far[4], c: far[6], in: T.at(w.arenaCenter.x, (w.ledgeZ || w.arenaD) - 4) };
        return 1; })()`);
      await sleep(1500);
      const mi = await h.eval('(() => { const T = G.bosses.terrain; T.collapse([__T.m], 5); return T.tiles().indexOf(__T.m); })()');
      const M = `G.bosses.terrain.tiles()[${mi}]`;
      await g.until(`${M}.state === 'warn'`, 5000);
      const c0 = await J(g, `[${M}.timer, G.game.time]`); await g.gameFor(1.2); const c1 = await J(g, `[${M}.timer, G.game.time, ${M}.state]`);
      const pace = (c0[0] - c1[0]) / (c1[1] - c0[1]);
      check(Math.abs(pace - 1) < 0.15, `a tile about to go counts down at the game's own pace on the guest (${pace.toFixed(2)})`);
      await h.until(`${M}.state === 'down'`, 15000); await g.until(`${M}.state === 'down'`, 15000);
      await sleep(300);
      await h.eval(`(() => { const T = G.bosses.terrain, r = Math.random; Math.random = () => 0; try { T.restore([__T.m], 0); T.update(0.001); } finally { Math.random = r; } return ${M}.state; })()`);
      await h.until(`${M}.state === 'up'`, 8000);
      await g.until(`${M}.state === 'up' && ${M}.col.alive !== false`, 4000).catch(() => {});
      check(await g.eval(`${M}.state === 'up' && ${M}.col.alive !== false`), 'a tile back at once on the host comes back on the guest: ' + await g.eval(`${M}.state`));
      // how the floor stands as the guest goes
      await h.eval(`(() => { const T = G.bosses.terrain; T.collapse([__T.a, __T.c, __T.in], 0.2); return 1; })()`);
      await h.until("[__T.a, __T.c, __T.in].every((t) => t.state === 'down')", 10000);
      await h.eval("(() => { Object.assign(__T.b, { state: 'warn', warn: 200, timer: 200, rot: 1 }); Object.assign(__T.c, { state: 'wait', timer: 200 }); return 1; })()");
      await sleep(700);
      await back();
      await g.until('G.bosses.all().length === 2', 20000);
      await sleep(1500);
      { const a = await J(h, TILES), b = await J(g, TILES); check(a.length === 4 && same(a, b), `come back, the guest has the floor as it stands: host ${JSON.stringify(a)} guest ${JSON.stringify(b)}`); }
      const on = await J(g, "(() => { const P = G.player, t = G.bosses.terrain.at(P.pos.x, P.pos.z), i = t ? G.bosses.terrain.tiles().indexOf(t) : -1; return { i, st: t && t.state, y: +P.pos.y.toFixed(2) }; })()");
      const hs = await h.eval(`(G.bosses.terrain.tiles()[${on.i}] || {}).state`);
      check(on.st === 'up' && hs === 'up' && on.y > -0.5, `and stands on a tile whole on the host too ${JSON.stringify(on)} (host: ${hs})`);
      // one of the two falls
      await h.eval('(() => { const b = G.bosses.all()[0]; for (const p of b.parts) p.hp = 0; b.hp = 0; b.kill(); return 1; })()');
      let off = null;
      // (each side by the clock of its own game: on a busy machine one page runs behind the other, and the count down with it)
      const CLK = `[+G.game.time.toFixed(2), ${TILES}]`, a0 = await J(h, CLK), b0 = await J(g, CLK), t0 = Date.now();
      const went = (p, q) => q[1].every((r, i) => { const o = p[1][i]; return o && r[0] === o[0] && r[1] === o[1] && (r[1] === 'down' || Math.abs((o[2] - r[2]) - (q[0] - p[0])) < 0.6); });
      let a1, b1;
      for (let i = 0; i < 10; i++) { await sleep(500); a1 = await J(h, CLK); b1 = await J(g, CLK); if (!went(a0, a1) || !went(b0, b1) || a1[1].map((r) => r[0] + r[1]).join() !== b1[1].map((r) => r[0] + r[1]).join()) off = { a0, a1, b0, b1 }; }
      say(`${((Date.now() - t0) / 1000).toFixed(1)} s: the host's game ${(a1[0] - a0[0]).toFixed(1)} s and its floor ${(a0[1][1][2] - a1[1][1][2]).toFixed(1)}, the guest's game ${(b1[0] - b0[0]).toFixed(1)} s and its floor ${(b0[1][1][2] - b1[1][1][2]).toFixed(1)}`);
      check(!off, 'one felled, the guest\'s floor is still the host\'s ' + (off ? JSON.stringify(off).slice(0, 300) : ''));
      // the last one falls as the guest comes in
      await h.eval('__hook((go) => { __fell(); go(); }); 1');
      await back();
      await h.until('G.game.areaCleared && !!G.Rift.at()', 30000).catch(() => {});
      await g.until('G.game.areaCleared && !!G.Rift.at()', 8000).catch(() => {});
      { const R = '(G.Rift.at() ? [G.Rift.at().p.x, G.Rift.at().p.y, G.Rift.at().p.z].map(Math.round) : null)', a = await J(h, R), b = await J(g, R);
        check(!!a && !!b && a.join() === b.join() && await g.eval('!!G.game.areaCleared'), `come back as the last one falls: the rift is there too, host ${a} guest ${b}`); }
    }

    if (want('crown') || want('sky') || want('fallen') || want('turn')) {
      say('crown');
      await h.eval("G.bosses.forArea = () => 'sovereign'; 1");
      await g.eval("sessionStorage.setItem('jl', 'king'); G.bosses.forArea = () => 'sovereign'; 1");
      await go();
      check(await g.eval("G.bosses.active.def.id === 'sovereign'"), 'the last guardian of its own');
      await h.eval("(() => { const b = G.bosses.active; b.state = 'fight'; __hold(b); G.bosses.terrain.restoreAll(true); return 1; })()");
    }
    if (want('crown')) {
      await h.eval(`__hook((go) => {
        const b = G.bosses.active, T = G.bosses.terrain, w = G.world;
        for (let i = 0; i < 3; i++) b.spawnConstruct();
        b.constructs[0].p.die(); b.conCd = b.conT = 1e6;
        const free = T.tiles().filter((t) => t.state === 'up' && !b.constructs.some((c) => c.tile === t)).sort((x, y) => x.cz - y.cz);
        T.collapse([free[0]], 0.05);
        b.act = { k: 'gravity', t: 0 };
        setTimeout(go, 700);
      }); 1`);
      await back();
      await g.until('!!G.bosses.active && G.bosses.active.constructs.length === 2', 8000).catch(() => {});
      await sleep(300);
      const a = await J(h, CONS), b = await J(g, CONS), gv = await J(g, '[window.__gv === undefined ? null : +window.__gv.toFixed(2)]');
      check(a.length === 2 && alike(a, b), `come back, the constructs stand under the host's numbers: host ${JSON.stringify(a)} guest ${JSON.stringify(b)}`);
      { const x = await J(h, TILES), y = await J(g, TILES); check(x.length === 1 && same(x, y), `and the tile gone is gone: host ${JSON.stringify(x)} guest ${JSON.stringify(y)}`); }
      check(gv[0] !== null && gv[0] >= 0.4, `and the reversal is under way, as far on as the host's (${gv[0]} s)`);
      if (b.length === 2) {
        await g.eval("(() => { const c = G.bosses.active.constructs[1]; G.combat.damageEnemy(c.p, 1e7, { src: 'bullet', pos: c.pos.clone() }); return 1; })()");
        await h.until('G.bosses.active.constructs.length === 1', 5000).catch(() => {}); await sleep(400);
        const c = await J(h, CONS), d = await J(g, CONS);
        check(c.length === 1 && c[0][0] === a[0][0] && alike(c, d), `the guest's blow breaks that one: left on the host ${JSON.stringify(c)}, on the guest ${JSON.stringify(d)}`);
      }
      await h.until('!G.bosses.active.act && !G.bosses.active.lift', 15000).catch(() => {});
    }
    const FEET = "(() => { const P = G.player, T = G.bosses.terrain, b = G.bosses.active; return { y: +P.pos.y.toFixed(1), stage: !!(T.stage && T.stage.w === G.world), two: !!(b && b.stage2), st: b && b.state, form: b && b.form }; })()";
    const turn = "(() => { const b = G.bosses.active; if (!b.stage2 && b.state !== 'transform') { if (b.act) b.end(99); b.state = 'fight'; b.beginTransform(); } return 1; })()";
    const once = 'const once = () => { const b = G.bosses.active; if (!(b.stage2 && b.state === "fight")) return setTimeout(once, 50); __hold(b);';
    // (held from the first moment of the second form: a guest slow to load left it time to tear at the floor and to bring things out by itself)
    const still = `(() => { ${once} }; once(); return 1; })()`;
    if (want('turn')) {
      say('turn');
      await h.eval(`__hook((go) => { ${turn}; setTimeout(go, 4500); }); 1`);
      await back();
      await g.until('!!G.bosses.active && G.bosses.active.stage2 && G.bosses.active.state === "fight"', 25000).catch(() => {});
      await g.gameFor(1.5);
      const f = await J(g, FEET);
      check(f.two && f.stage && f.y > 149 && f.form === 2, 'come back in the middle of the change, the guest is carried up with it ' + JSON.stringify(f));
      await h.until('G.bosses.active.stage2 && G.bosses.active.state === "fight"', 15000); await h.eval('__hold(G.bosses.active); 1');
    }
    if (want('sky')) {
      say('sky');
      await h.eval(`__hook((go) => { ${once}
          const S = b.stg.segs, w = G.world, gone = (s) => { for (const c of s.cols) w.removeCollider(c); s.mesh.visible = false; s.dy = 0; };
          Object.assign(S[9], { state: 'warn', warn: 0.05, timer: 0.05, rot: 1 });
          Object.assign(S[11], { state: 'warn', warn: 200, timer: 200, rot: 1 });
          gone(S[13]); Object.assign(S[13], { state: 'wait', timer: 200 });
          b.spawnConstruct(); b.spawnConstruct(); b.conCd = b.conT = 1e6; b.spawnHole(); b.holes[0].dur = 1e6;
          const told = () => b.holes[0]._sent && b.holes[0].t >= 0.6 ? go() : setTimeout(told, 50); told();
        }; once(); }); 1`);
      await h.eval(turn); await h.eval(still);
      await back();
      await g.until('!!G.bosses.active && G.bosses.active.constructs.length === 2 && G.bosses.active.stage2', 25000).catch(() => {});
      await sleep(300);
      const HO = '((G.bosses.active || {}).holes || []).map((o) => [Math.round(o.c.x), Math.round(o.c.z)])';
      const o0 = await J(h, HO), o1 = await J(g, '[window.__hc].filter(Boolean)'), hv = await J(g, '[window.__hv === undefined ? null : +window.__hv.toFixed(2)]');
      check(o0.length === 1 && JSON.stringify(o0) === JSON.stringify(o1) && hv[0] >= 0.4, `come back, the vortex is where the host has it: host ${JSON.stringify(o0)} guest ${JSON.stringify(o1)}, ${hv[0]} s old at first sight`);
      const a = await J(h, CONS), b = await J(g, CONS);
      check(a.length === 2 && alike(a, b), `the constructs under the host's numbers: host ${JSON.stringify(a)} guest ${JSON.stringify(b)}`);
      const x = await J(h, SEGS), y = await J(g, SEGS);
      check(x.length === 3 && same(x, y), `the sky floor as it stands: host ${JSON.stringify(x)} guest ${JSON.stringify(y)}`);
      // (its own clock for the floor run out)
      await g.eval('G.bosses.active.segT = 0.05; 1'); await g.gameFor(1.5);
      { const p = await J(h, SEGS), q = await J(g, SEGS); check(p.length === 3 && p.map((r) => r[0] + r[1]).join() === q.map((r) => r[0] + r[1]).join(), `no segment falls there that stands on the host: host ${JSON.stringify(p)} guest ${JSON.stringify(q)}`); }
      const f = await J(g, FEET);
      check(f.two && f.stage && f.y > 149 && f.st === 'fight' && f.form === 2, 'and the guest stands up there ' + JSON.stringify(f));
      await h.eval('(() => { const b = G.bosses.active; for (const o of b.holes.slice()) b.dropHole(o); return 1; })()');
    }
    if (want('fallen')) {
      say('fallen');
      await h.eval(`__hook((go) => { ${once} __fell(); go(); }; once(); }); 1`);
      await h.eval(turn); await h.eval(still);
      await back();
      await h.until('G.game.areaCleared && !!G.Rift.at()', 40000).catch(() => {});
      await g.until('G.game.areaCleared && !!G.Rift.at()', 8000).catch(() => {});
      const R = '(G.Rift.at() ? [G.Rift.at().p.x, G.Rift.at().p.y, G.Rift.at().p.z].map(Math.round) : null)', a = await J(h, R), b = await J(g, R), f = await J(g, FEET);
      check(f.stage && f.y > 149, 'come back as the Avatar falls, the guest stands on the sky floor ' + JSON.stringify(f));
      check(!!a && !!b && a.join() === b.join(), `with the rift: host ${a} guest ${b}`);
    }
    const errs = h.errs.concat(g.errs).filter((e) => !/favicon|404/.test(e));
    check(!errs.length, 'no errors on either page ' + errs.slice(0, 4).join(' | ').slice(0, 500));
  } catch (e) { fails.push('broke off'); console.log('FAIL ' + (e && e.stack || e)); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL OK', `(${Math.round((Date.now() - t0) / 1000)} s)`);
  process.exit(fails.length ? 1 : 0);
})();
