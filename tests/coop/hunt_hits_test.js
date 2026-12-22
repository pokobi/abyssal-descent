'use strict';
// A strong foe of the elite hunt (js/hunt.js) struck by a guest, and a weak pull on one, two pages: the host and a guest. Sound off.
//  1. each that takes more or less by what it is at (stunned, its second form, its spring run down, down from its dive, its shield before
//     it): one blow of the host's (solo's own sums) and the same blow of the guest's take the same off it, and the guest is shown as much;
//  2. from behind: by where the one who struck stands, not the host;
//  3. a pull too weak to be sent by itself each frame reaches the guest: as much speed and as much way as it gave, and the draw of the
//     broken knight carries the guest as it does the host;
//  4. no errors on either page.
//   COOP_PORT=9986 node tests/coop/hunt_hits_test.js      (ROOT=<another copy of the game>)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9986, N = 16;
// what a strong foe is put to (b the guardian), and where the two stand: before it, behind it, or the guest behind and the host before it
const STATES = [['at ease', '0'], ['stunned', "b.state = 'stunned'"], ['its second form', 'b.phase = 2'], ['winding itself', 'b.winding = true'], ['down from its dive', "b.act = { id: 'dive', down: true, t: 0 }"]];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'Y' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { const b = G.bosses.active; ${js} })())`));
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    for (const pg of [h, g]) await pg.eval(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__at = null; setInterval(() => { const GM = G.game, P = G.player; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead) P.hp = P.stats.maxHp; if (window.__at) { P.pos.set(...__at); P.vel.set(0, 0, 0); } }, 15);
      window.__hit = (amount) => { const b = G.bosses.active, p = b.main, H = p.hitW.filter((x) => (x.part || 'body') === 'body'), at = (H[0] || p.hitW[0]).w.clone(), dn = G.fx.dmgNum; let num = 0; G.player.stats.critChance = 0;
        G.fx.dmgNum = function (w, v) { const n = parseFloat(v); if (n > 0) num += n; return dn.apply(G.fx, arguments); };
        try { G.combat.damageEnemy(p, amount, { src: 'bullet', part: 'body', pos: at, dir: new THREE.Vector3(0, 0, -1) }); } finally { G.fx.dmgNum = dn; } return num; }; 1`);
    await h.eval(`G.game.area = ${N} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
    await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval(`G.Coop.go(${N}, 'elite'); 1`);
    await g.until(`G.game.area === ${N} && G.game.stage === 'elite' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    await h.until('G.bosses.list.filter((b) => b && b.hu).length >= 3', 30000); await g.until('G.bosses.list.filter((b) => b && b.hu).length >= 3', 30000);
    // the widest of its grounds, and the way from its middle where the floor runs level and open the farthest
    const S = await J(h, `const w = G.world, l = G.Hunt.plan.list.map((e) => e.s).sort((p, q) => q.r - p.r)[0], y = w.floorBelow(l.x, 3, l.z), V = (x, z) => new THREE.Vector3(x, y + 1, z); let best = null;
      for (let a = 0; a < 6.28; a += 0.13) { let r = 1; while (r < 14 && Math.abs(w.floorBelow(l.x + Math.sin(a) * r, y + 1, l.z + Math.cos(a) * r) - y) < 0.05 && w.los(V(l.x, l.z), V(l.x + Math.sin(a) * r, l.z + Math.cos(a) * r))) r += 0.5; if (!best || r > best[1]) best = [a, r]; }
      return { x: l.x, z: l.z, y, a: best[0], r: best[1] };`);
    console.log(`(on the ground at ${S.x.toFixed(1)}, ${S.z.toFixed(1)}, open ${S.r} m one way)`);
    // one brought in, held still, looking that way: its own update left out
    const put = async (id) => {
      await g.eval('G.bosses.clear(); 1');
      await h.eval(`(() => { const BS = G.bosses; BS.clear(); const b = BS.start('${id}', ${N}, G.world); window.__up = b.update; b.update = () => {}; b.state = 'fight'; b.pos.set(${S.x}, ${S.y}, ${S.z}); b.yaw = ${S.a}; b.root.position.copy(b.pos); b.root.rotation.y = b.yaw; b.hu.awake = true; b.updateHits(); return 1; })()`);
      await g.until(`!!G.bosses.active && G.bosses.active.def.id === '${id}' && G.bosses.active._kPose.some((x) => x)`, 20000);
    };
    const stand = async (where) => {
      const at = (s, d) => `__at = [${S.x + Math.sin(S.a) * s * 5 + Math.cos(S.a) * d}, ${S.y + 0.05}, ${S.z + Math.cos(S.a) * s * 5 - Math.sin(S.a) * d}]; 1`;
      await h.eval(at(where === 'back' ? -1 : 1, 0.6)); await g.eval(at(where === 'front' ? 1 : -1, -0.6)); await sleep(400);
    };
    const K1 = 0.0008, f2 = (x) => (Number.isFinite(x) ? x.toFixed(3) : String(x));
    const fill = () => h.eval('(() => { const b = G.bosses.active; b.hp = b.maxHp; b.shield = 0; return 1; })()');
    const off = () => J(h, 'return b.maxHp - b.hp;');
    const blowH = async () => { await fill(); const n = await h.eval(`__hit(G.bosses.active.maxHp * ${K1})`); return { b: await off(), n }; };
    const blowG = async () => { await fill(); await sleep(220); const n = await g.eval(`__hit(G.bosses.active.maxHp * ${K1})`); await h.until('G.bosses.active.hp < G.bosses.active.maxHp - 0.5', 2500).catch(() => {}); await sleep(200); return { b: await off(), n }; };
    // ================= 1, 2 =================
    const ids = await J(h, 'return G.Hunt.OK.filter((id) => G.BOSS_BY_ID[id] && G.bosses.has(id));');
    let rules = 0;
    for (const id of ids) {
      await put(id);
      const has = await J(h, 'return !!(b.S && b.S.dmgMul);'); if (!has) continue;
      rules++; await stand('front');
      const seen = new Set();
      const set = (js) => h.eval(`(() => { const b = G.bosses.active; b.state = 'fight'; b.act = null; b.phase = 1; b.winding = false; ${js}; return b.main.dmgMul({ src: 'ask', part: 'body' }); })()`);
      for (const [name, js] of STATES) {
        const m = await set(js); if (seen.has(m)) continue; seen.add(m);
        await sleep(300);
        const a = await blowH(), c = await blowG();
        check(Math.abs(c.b / a.b - 1) < 0.02 && Math.abs(c.n / a.n - 1) < 0.03, `${id}, ${name} (x${m}): a guest's blow takes ${f2(c.b / a.b)} of the host's, and shows ${f2(c.n / a.n)} of its number`);
      }
      if (id === 'hollowknight') {
        await set('0'); await stand('back'); const back = await blowH(); await stand('split'); const front = await blowH(), c = await blowG();
        check(back.b > front.b * 2 && Math.abs(c.b / back.b - 1) < 0.02, `${id}: the guest alone behind it: its blow lands as one from behind (${f2(c.b / back.b)} of it; the host's, before the shield, ${f2(front.b / back.b)})`);
      }
    }
    check(rules >= 5, `those that take more or less by what they are at: ${rules} of ${ids.length}`);
    // ================= 3 =================
    // (the host out of the way and unseen: it goes for the guest)
    const near = `[${S.x + Math.sin(S.a) * Math.min(6.5, S.r - 1)}, ${S.y + 0.05}, ${S.z + Math.cos(S.a) * Math.min(6.5, S.r - 1)}]`;
    const place = async (pg, at) => { await pg.eval(`__at = ${at}; 1`); await sleep(350); };
    const far = '[G.world.spawn.x, G.world.spawn.y + 0.05, G.world.spawn.z]';
    await put('hollowknight');
    await h.eval('window.__hid = setInterval(() => { G.player.smokeT = window.__hide ? 1 : 0; }, 50); window.__hide = true; 1');
    await place(h, far); await place(g, near);
    await g.eval('(() => { window.__got = 0; const k = G.Coop.handlers.kick; G.Coop.handlers.kick = function (m) { __got += m.v[0]; return k.apply(this, arguments); }; return 1; })()');
    const steady = async (js, ms) => { await h.eval(`window.__gave = 0; window.__fr = 0; G.bosses.active.update = (dt) => { if (!G.Coop.swap) return; const P = G.player; __fr++; ${js} }; 1`); await sleep(ms); await h.eval('G.bosses.active.update = () => {}; 1'); await sleep(400); };
    await steady('P.vel.x += 6 * dt; __gave += 6 * dt;', 2500);
    { const gave = await h.eval('__gave'), fr = await h.eval('__fr'), got = await g.eval('__got');
      check(fr > 20 && gave / fr < 1 && Math.abs(got - gave) < 1.1, `a draw of ${f2(gave / fr)} m/s a frame: the guest is given ${f2(got)} m/s of ${f2(gave)}`); }
    await g.eval('__at = null; 1'); await sleep(200);
    const p0 = JSON.parse(await g.eval('JSON.stringify([G.player.pos.x, G.player.pos.z])'));
    await steady(`P.pos.x -= Math.sin(${S.a}) * 1.2 * dt; P.pos.z -= Math.cos(${S.a}) * 1.2 * dt; __gave += 1.2 * dt;`, 2000);
    { const gave = await h.eval('__gave'), fr = await h.eval('__fr'), p1 = JSON.parse(await g.eval('JSON.stringify([G.player.pos.x, G.player.pos.z])')), went = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      check(fr > 20 && gave / fr < 0.05 && Math.abs(went - gave) < 0.35, `a drift of ${f2(gave / fr)} m a frame: the guest is carried ${f2(went)} m of ${f2(gave)}`); }
    // the knight's own draw, on the host and on the guest
    const drawn = async (who) => {
      const me = who === 'host' ? h : g, other = who === 'host' ? g : h;
      await h.eval(`window.__hide = ${who !== 'host'}; 1`); await place(other, far); await place(me, near); await me.eval('__at = null; 1');
      await h.eval(`(() => { const b = G.bosses.active, a = b.S.attacks.find((q) => q.k === 'gravity'), rp = [...G.Coop.players.values()].find((r) => r.id === 1); window.__d = []; b.cd = 9; b.graceT = 0; b.act = Object.assign({ t: 0, step: 0 }, a, { dmg: 0 });
        b.update = function (dt) { b.cd = 9; const c = b.act; __up.call(b, dt); if (c && c.c && !c.done && b.act === c) { const p = ${who === 'host'} ? (G.Coop.swap ? null : G.player.pos) : rp.to; if (p) __d.push([+c.t.toFixed(3), +Math.hypot(p.x - c.c.x, p.z - c.c.z).toFixed(2)]); } }; return 1; })()`);
      await h.until('G.bosses.active.act === null || G.bosses.active.act.done', 9000).catch(() => {});
      await h.eval('G.bosses.active.act = null; G.bosses.active.update = () => {}; 1');
      const d = await J(h, 'return __d;'); return { n: d.length, from: d.length ? d[0][1] : 0, to: d.length ? Math.min(...d.map((x) => x[1])) : 0 };
    };
    const a = await drawn('host'), c = await drawn('guest');
    check(a.n > 10 && c.n > 10 && a.from - a.to > 0.3 && Math.abs((c.from - c.to) / (a.from - a.to) - 1) < 0.35, `the broken knight's draw: the guest is drawn in from ${c.from} m to ${c.to} m, the host from ${a.from} m to ${a.to} m`);
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nHUNT HIT TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nHUNT HIT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
