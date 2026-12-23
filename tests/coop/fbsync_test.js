'use strict';
// The field guardians' own shapes on a guest's page, two pages: the shaft guardian's scream rings as high and as wide on both, the second
// scream like the first (a part put away and brought out again); an older guardian's ground wave seen running out there; the flooded
// guardian's grab on a guest: carried where the host holds it, set down on its feet inside the field, and never handed on to the host.
//   COOP_PORT=n node tests/coop/fbsync_test.js        Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8915;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const pages = [];
  try {
    const room = 'F' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=30&jit=10';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); pages.push(g);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]);
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    await both("G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!G.player.dead) G.player.hp = G.player.stats.maxHp; }, 100); 1");
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    // to a guardian's area, both inside, the fight on
    const fight = async (n, field, boss) => {
      await both(`G.Run.field = () => '${field}'; G.bosses.forArea = () => ${boss ? `'${boss}'` : `G.Run.fixedBoss('${field}')`}; 1`);
      await g.eval('G.Coop.fpOk = undefined; 1');
      await h.eval(`G.game.area = ${n} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${n}, 'boss'); 1`);
      await g.until(`G.game.area === ${n} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 90000);
      await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
      await both('(() => { const w = G.world, P = G.player, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; P.pos.set(x, w.floorBelow(x, 6, z) + 0.05, z); P.vel.set(0, 0, 0); return 1; })()');
      await h.until('G.world._hallOpen === true', 15000).catch(() => {});
      await both('(() => { const w = G.world, P = G.player, c = w.arenaCenter, z = w.arenaD - 7; P.pos.set(c.x, Math.max(0, w.floorBelow(c.x, 6, z)) + 0.05, z); P.vel.set(0, 0, 0); return 1; })()');
      await h.until('G.bosses.active && G.bosses.active.state !== "intro" && G.game.bossEngaged', 40000);
    };
    // ---- the scream rings ----
    await fight(5, 'shaft');
    await g.until('!!(G.bosses.active && G.bosses.active.J && G.bosses.active.J.rings)', 10000); // (yes or no: the shapes themselves cannot be sent out of the page)
    // (it may be called away from a scream - shot down, up to the ceiling: then once more)
    for (let tr = 1, tries = 0; tr <= 2; tr++) {
      await h.until('G.bosses.active.state === "fight"', 12000).catch(() => {});
      await both("(() => { const b = G.bosses.active; window.__rg = []; clearInterval(window.__ri); window.__ri = setInterval(() => { (b._ringL || []).forEach((q, i) => { if (q.o && !q.o.dead && q.r > 1) __rg.push([i, q.at, q.o.m.material.uniforms.uHW.value, q.o.m.position.y]); }); }, 60); return 1; })()");
      await h.eval("(() => { const b = G.bosses.active; if (b.act) b.end(0); b.act = { id: 'rings', t: 0, step: 0, wind: 0.9 }; return 1; })()");
      await sleep(7000);
      const sum = (l) => ({ rings: new Set(l.map((r) => r[0])).size, wide: +Math.max(0, ...l.map((r) => r[1])).toFixed(1), band: +Math.max(0, ...l.map((r) => r[2])).toFixed(2), back: l.filter((r, k) => { const p = l.slice(0, k).reverse().find((s) => s[0] === r[0]); return p && r[1] < p[1] - 0.01; }).length, y: +Math.max(-99, ...l.map((r) => r[3])).toFixed(2) });
      const a = sum(await J(h, 'return __rg;')), b = sum(await J(g, 'return __rg;'));
      if (a.rings < 3 && tries++ < 4) { tr--; continue; }
      check(a.rings > 0 && b.rings === a.rings && b.band === a.band && !b.back && b.wide > a.wide * 0.8 && Math.abs(b.y - a.y) < 0.02, `scream ${tr}: its rings drawn as wide, on the floor, on both pages, never a step back (host ${JSON.stringify(a)}, guest ${JSON.stringify(b)})`);
    }
    // ---- an older guardian's wave ----
    // (that ring alone: the screamer's own, drawn the same way by each page, may still be running out)
    const n0 = await g.eval('window.__mx = []; window.__own = (s) => (G.bosses.active._ringL || []).some((q) => q.o === s); clearInterval(__ri); window.__ri = setInterval(() => { for (const s of G.fx.shocks) if (!s.dead && !__own(s)) __mx.push(s.m.material.uniforms.uR.value); }, 60); G.fx.shocks.filter((s) => !s.dead && !__own(s)).length');
    await h.eval("(() => { const sr = G.fx.shockRing(G.world.arenaCenter.clone().setY(0), 0xb040ff, 0.75, 26), b = G.bosses.active, bu = b.update; let r = 1.5; b.update = function (dt) { if (r < 26) { r += dt * 15; sr.set(r, 1); } return bu.apply(this, arguments); }; return 1; })()");
    await sleep(2600);
    const w = await J(g, 'clearInterval(__ri); const l = __mx; let back = 0; for (let i = 1; i < l.length; i++) if (l[i] < l[i - 1] - 0.01) back++; return { n: l.length, to: Math.round(Math.max(0, ...l)), back, left: G.fx.shocks.filter((s) => !s.dead && !__own(s)).length };');
    check(w.n > 10 && w.to >= 22 && !w.back && w.left <= n0, "an older guardian's ground wave runs out on the guest's screen, and goes: " + JSON.stringify(w));
    // ---- the grab ----
    await fight(6, 'flooded'); await sleep(1500);
    let held = 0;
    for (let tr = 0; tr < 4 && !held; tr++) {
      const at = await J(h, `const b = G.bosses.active, w = G.world, l = []; for (let a = 0; a < 24; a++) for (const r of [8, 10, 12]) { const x = b.pos.x + Math.cos(a / 24 * 6.283) * r, z = b.pos.z + Math.sin(a / 24 * 6.283) * r, f = w.floorBelow(x, 3, z); if (x > 3 && z > 3 && x < w.W - 3 && z < w.arenaD - 5 && f > -0.6 && f < 1.2 && w.boxFree(x - 0.5, f + 0.1, z - 0.5, x + 0.5, f + 1.8, z + 0.5)) l.push([x, f, z]); }
        l.sort((p, q) => Math.hypot(q[0] - b.pos.x, q[2] - b.pos.z) - Math.hypot(p[0] - b.pos.x, p[2] - b.pos.z)); return [l[l.length - 1 - ${tr} % l.length], l[0]];`);
      await g.eval(`(() => { const P = G.player; P.pos.set(${at[0][0]}, ${at[0][1]} + 0.05, ${at[0][2]}); P.vel.set(0, 0, 0); window.__tr = []; clearInterval(window.__iv2); window.__iv2 = setInterval(() => __tr.push([P.pos.x, P.pos.y, P.pos.z]), 50); return 1; })()`);
      await sleep(250);
      await h.eval(`(() => { const b = G.bosses.active, P = G.player; P.pos.set(${at[1][0]}, ${at[1][1]} + 0.05, ${at[1][2]}); window.__held = []; b.act = null; b.cd = 9; b._cpT = 1; b._cpHad = true; b.act = { k: 'grab', t: 0 }; if (!b.__w) { b.__w = 1; const s = b.holdGrab; b.holdGrab = function () { const r = s.apply(this, arguments); __held.push([P.pos.x, P.pos.y, P.pos.z, G.Coop.swap ? G.Coop.swap.id : 0]); return r; }; } return 1; })()`);
      await sleep(5200);
      const H = await J(h, 'return __held;'), T = await J(g, 'clearInterval(__iv2); const P = G.player; return { tr: __tr, W: G.world.W, D: G.world.D, y: P.pos.y, f: G.world.floorBelow(P.pos.x, P.pos.y + 0.5, P.pos.z) };');
      held = H.filter((x) => x[3] === 1).length; if (!held) continue;
      const out = T.tr.filter((p) => p[0] < -2 || p[2] < -2 || p[0] > T.W + 2 || p[2] > T.D + 2 || p[1] > 40 || p[1] < -8).length;
      const last = H.filter((x) => x[3] === 1).slice(-1)[0], near = Math.min(...T.tr.map((p) => Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2])));
      check(held === H.length, `the hold stays on the guest it caught (${held} frames of ${H.length})`);
      check(!out && near < 1.5, `the guest's page carries it where the host holds it (${near.toFixed(2)} m off at the nearest), never out of the field (${out})`);
      check(T.y - T.f < 2 && T.y - T.f > -1.5, `set down again (${T.y.toFixed(1)} m, the floor there ${T.f.toFixed(1)})`);
    }
    check(held > 0, `the grab caught the guest (${held} frames)`);
    // ---- an older guardian: a guest's blow that sets off another on it, on another of its parts too ----
    await fight(7, 'grave', 'boneking'); await sleep(2500);
    { const hpOf = 'G.bosses.active.hp + (G.bosses.active.shield || 0)', a = await h.eval(hpOf);
      const seen = await g.eval(`(() => { const C = G.combat, E = G.enemies, b = G.bosses.active, P = b.parts.filter((p) => p.alive && !p.untargetable), p0 = P[0], p1 = P[P.length - 1], o = E.onDamaged; let n = 0; const s = ${hpOf}; E.onDamaged = function (e, i) { const r = o.apply(E, arguments); if (n++ < 1) C.damageEnemy(p1, b.maxHp * 0.02, { src: 'skill', proc: true, noMarker: true }); return r; }; try { C.damageEnemy(p0, b.maxHp * 0.04, { src: 'bullet', pos: p0.centerPos(), noMarker: true }); } finally { E.onDamaged = o; } return s - (${hpOf}); })()`);
      await sleep(900); const lost = a - await h.eval(hpOf);
      check(seen > 0 && Math.abs(lost / seen - 1) < 0.03, `an older guardian: a guest's blow and the one it sets off, each counted once (${Math.round(lost)} taken, ${Math.round(seen)} on the guest's page)`); }
    const errs = pages.flatMap((p) => p.errs || []); check(!errs.length, 'no errors ' + JSON.stringify(errs.slice(0, 4)).slice(0, 500));
  } catch (e) { console.error(e); fails.push('threw: ' + e.message);
    // (stopped half way: what each page was at)
    for (const p of pages) console.log('      ' + await p.eval(`JSON.stringify((() => { const K = G.Coop, b = G.bosses.active; return { role: K.role, id: K.id, live: K.live, state: G.game.state, area: G.game.area, stage: G.game.stage, engaged: !!G.game.bossEngaged, hall: G.world && G.world._hallOpen, players: [...K.players.keys()], pend: K.pend.size, boss: b ? [b.def.id, b.state, !!(b.J && b.J.rings)] : null, foes: G.enemies.list.filter((e) => e.alive).map((e) => [e._nid, e.def.id, Math.round(e.maxHp)]).slice(0, 6), at: G.player.pos.toArray().map((v) => +v.toFixed(1)) }; })())`).catch((x) => String(x)), JSON.stringify((p.errs || []).slice(0, 3)).slice(0, 700));
  }
  console.log(fails.length ? `FB SYNC TEST FAILED (${fails.length})` : 'FB SYNC TEST PASSED');
  try { await ch.close(); } catch (e) { /* gone */ } srv.close();
  setTimeout(() => process.exit(fails.length ? 1 : 0), 300);
})();
