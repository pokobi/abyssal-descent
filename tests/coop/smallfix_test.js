'use strict';
// Small things mended together, in co-op, two pages:
//  (a) a guest's flamethrower is heard by the host's foes, and its fire is seen on the host's page (js/coop/core.js), with no tracer drawn
//  (b) a wire (ワイヤートラップ) put away by its owner drops on the other's page too (js/skillnew_a.js clearUltAuras)
//  (c) the host's foes' marks on the floor fill on the foes' clock on a guest's page too (js/coop/host.js 'tg' f, client.js)
//  (d) 氷槍 of a guest: 永久凍結 (+1 s) and holding it to the full (x longer) last on the host's foe as they do for the host's own
//  (e) what a fallen guardian left in its hall is there for one who comes back in (js/coop/sync.js bleft)
//   COOP_PORT=n node tests/coop/smallfix_test.js        Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9931;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  try {
    const room = 'F' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=15';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]), J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const QUIET = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1';
    await both(QUIET);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    const KEEP = `G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } G.player.hp = G.player.stats.maxHp; }, 100); 1`;
    await both(KEEP);
    // (the area's own foes out of the way; one with health to spare before the guest, standing still)
    const put = async () => {
      const at = await J(g, 'const P = G.player, w = G.world, o = P.eyePos(); let b = null; for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), t = w.raycast(o, d, 14), l = t ? t.t : 14; const f = w.floorBelow(o.x + d.x * 5.5, o.y + 0.5, o.z + d.z * 5.5); if (Math.abs(f - P.pos.y) > 0.4) continue; if (!b || l > b.l) b = { l, x: o.x + d.x * 5.5, z: o.z + d.z * 5.5, y: f }; } return b;');
      await h.eval(`(() => { const E = G.enemies; for (const e of E.list.slice()) if (!e.custom) { e.noReward = true; e.alive = false; e.remove(); e.removed = true; } const e = E.spawn(G.ENEMY_BY_ID.skeleton_normal, 5, new THREE.Vector3(${at.x}, ${at.y}, ${at.z}), { noSplit: true, noLoot: true }); e.maxHp = e.hp = 1e7; e.mut = null; e.elite = false; e.shield = e.maxShield = 0; e.state = 'chase'; e.stateT = 0; e.model.group.scale.setScalar(1); e.atkCd = 1e9; e.speed = 0; window.__e = e; return 1; })()`);
      await g.until('G.enemies.list.filter((e) => e.alive && !e.custom).length === 1', 20000); await sleep(700);
    };

    // ---- (a)
    await put();
    await h.eval(`window.__n = { fire: 0, line: 0 }; { const f = G.fx.flame.spawn, t = G.fx.tracer; G.fx.flame.spawn = function (x, y, z) { const q = [...G.Coop.players.values()].find((p) => p.id); if (q && Math.hypot(x - q.pos.x, z - q.pos.z) < 1.2 && y > q.pos.y + 0.6) __n.fire++; return f.apply(this, arguments); }; G.fx.tracer = function () { __n.line++; return t.apply(this, arguments); }; } __e.inv = null; 1`);
    await sleep(500); const n0 = await J(h, 'const r = { inv: !!__e.inv, fire: __n.fire, line: __n.line }; return r;');
    await g.eval(`(() => { const P = G.player, W = G.weapons; P.weapons[0] = W.make('f_scorch'); P.wIdx = 0; P.meleeMode = false; W.equip(true); let n = 0; const t = setInterval(() => { W.fireFlame(P.weapon, W.stats(P.weapon)); if (++n > 12) clearInterval(t); }, 62); return 1; })()`);
    await sleep(1500);
    const n1 = await J(h, 'const rp = [...G.Coop.players.values()].find((p) => p.id), iv = __e.inv; return { inv: !!iv && iv.end > G.game.time, d: iv ? +Math.hypot(iv.p.x - rp.pos.x, iv.p.z - rp.pos.z).toFixed(1) : -1, fire: __n.fire, line: __n.line };');
    check(!n0.inv && n1.inv && n1.d >= 0 && n1.d < 2, `a guest's flamethrower: the host's foe hears it and looks to where the guest stands (${JSON.stringify(n1)})`);
    check(n0.fire === 0 && n1.fire >= 20 && n1.line === n0.line, `its fire is seen on the host's page, from the guest's hands, no tracer (${n0.fire} -> ${n1.fire})`);

    // ---- (b)
    const wire = `(() => { const A = G.abilities, P = G.player, e = G.enemies.list.find((x) => x.alive && !x.custom), at = P.pos.clone().lerp(e.pos, 0.35), V = (x) => new THREE.Vector3(at.x + x, at.y, at.z); const s = A.makeSlot('sk_wire'); s.cd = 0; P.skills[1] = s; A.cast(s, { place: [V(-1), V(1)] }); return G.vfx.liveCount(); })()`;
    const wb = [await h.eval('G.vfx.liveCount()'), await g.eval('G.vfx.liveCount()')]; await g.eval(wire); await sleep(900); const w0 = await h.eval('G.vfx.liveCount()'); await g.eval('G.abilities.clearUltAuras(); 1'); await sleep(2200); const w1 = [await h.eval('G.vfx.liveCount()'), await g.eval('G.vfx.liveCount()')];
    check(w0 > wb[0] && w1[0] <= wb[0] && w1[1] <= wb[1], `a wire put away is gone on both pages in a moment (${wb}: ${w0} -> ${w1})`);

    // ---- (c)
    await g.eval('window.__t = []; { const f = G.fx.telegraph; G.fx.telegraph = function () { const o = f.apply(this, arguments); if (o) __t.push(o); return o; }; } 1');
    const mark = async (foe, slow) => { await g.eval('__t.length = 0; 1'); await h.eval(`G.game.slows.length = 0; ${slow ? 'G.game.slowTime(0.7, 4);' : ''} 1`); await sleep(300); await h.eval(`G.fx.foeClk = ${foe}; window.__o = G.fx.telegraph(G.player.pos.clone(), 2, 2); G.fx.foeClk = false; 1`); await sleep(1100); const a = await J(g, 'const o = __t[__t.length - 1]; return o ? [o.t, o.ml] : null;'), b = await J(h, 'return [__o.t, __o.ml];'); await both('G.game.slows.length = 0; G.game.chronoT = 0; 1'); await sleep(1500); return [a ? +(a[0] / a[1]).toFixed(2) : -1, +(b[0] / b[1]).toFixed(2)]; };
    const m1 = await mark(true, false), m2 = await mark(true, true), m3 = await mark(false, true);
    check(m1[0] > 0.35 && m2[0] > 0.05 && m2[0] < 0.3 && m2[1] < 0.3 && m3[0] > 0.35, `a foe's mark, time slowed to 0.3: it fills as slowly on the guest's page (guest, host: at full speed ${m1}, slowed ${m2}, one on the plain clock ${m3})`);

    // ---- (d)
    const spear = async (me, deep, hold) => {
      await put(); await h.eval('window.__z = 0; window.__zi && clearInterval(__zi); window.__zi = setInterval(() => { __z = Math.max(__z, __e.st.frozen || 0); }, 15); 1');
      const went = await me.eval(`(async () => { const P = G.player, A = G.abilities, e = G.enemies.list.find((x) => x.alive && !x.custom), sk = A.makeSlot('icespear'); P.buffs.delete('sk_icespear_x_deep'); ${deep ? "P.addBuff('sk_icespear_x_deep');" : 'P.recalc();'} sk.cd = 0; P.skills[1] = sk; P.stats.critChance = 0;
        if (${me === h}) P.pos.set(...${JSON.stringify(await J(g, 'const p = G.player.pos; return [p.x, p.y, p.z];'))});
        const aim = () => { const c = e.centerPos().sub(P.eyePos()); P.yaw = Math.atan2(-c.x, -c.z); P.pitch = Math.atan2(c.y, Math.hypot(c.x, c.z)); }; aim(); await new Promise((r) => setTimeout(r, 150)); aim(); await new Promise((r) => setTimeout(r, 60));
        A.cast(sk, ${hold} ? { chg: G.SkillCast.worth(sk, 3) } : undefined); await new Promise((r) => setTimeout(r, 1200)); return sk.cd > 0; })()`);
      return [went, +(await h.eval('__z')).toFixed(1)];
    };
    const Z = {}; for (const [who, pg] of [['host', h], ['guest', g]]) Z[who] = { tap: await spear(pg, false, false), deep: await spear(pg, true, false), held: await spear(pg, false, true), both: await spear(pg, true, true) };
    const near = (k, d) => Math.abs(Z.guest[k][1] - Z.host[k][1]) < d;
    check(Z.host.tap[1] > 1 && Z.host.deep[1] - Z.host.tap[1] > 0.7 && Z.host.held[1] > Z.host.tap[1] + 0.3, 'the host\'s own: a second more with 永久凍結, longer when held ' + JSON.stringify(Z.host));
    check(near('tap', 0.35) && near('deep', 0.35) && near('held', 0.35) && near('both', 0.35), 'a guest\'s holds the host\'s foe as long ' + JSON.stringify(Z.guest));

    // ---- (e)
    await h.eval(`G.bosses.leaves(G.world, { k: 'fb_foundry', x: G.player.pos.x + 9, z: G.player.pos.z + 9, yaw: 1, v: 0 }, true); 1`);
    const names = "let n = 0; G.world.group.traverse((o) => { if (o.name === 'fbFoundryHeap') n++; }); return n;";
    const before = await J(g, names); await sleep(800); const errs = g.errs.slice();
    await g.eval('G.game.debug = true; location.reload(); 1'); await sleep(3000);
    await g.until('window.G && G.Coop && G.Coop.id >= 1 && G.game.run && G.Coop.fpOk !== undefined', 120000); await g.eval(QUIET); await sleep(2500);
    check(await J(h, names) === 1 && before === 0 && await J(g, names) === 1, 'the heap a guardian left is there for one who comes back in');
    check(!h.errs.length && !g.errs.length && !errs.length, 'no errors ' + h.errs.concat(g.errs, errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSMALLFIX CO-OP TEST FAILED (${fails.length})` : '\nSMALLFIX CO-OP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
