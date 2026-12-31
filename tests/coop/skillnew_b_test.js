'use strict';
// 投網 (sk_net) and レールガン (sk_rail) thrown by the guest: the host's foes take the blow at its full strength and are held for as long, a
// flyer comes down, a guardian's part is slowed; the host sees the net and the slug's way; nothing is left of either afterwards, nor when
// the guest leaves with a net in the air
//   node tests/coop/skillnew_b_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9929;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    const q = '&local=1&lat=40&jit=10', room = 'N' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1'); await sleep(2000);
    await h.eval('G.game.objective = null; G.game.waves = null; 1');   // (the foes put away below would be the last of the area's waves, and it would end)
    // (what the host is shown of them, and one foe of its own put before the guest: a walker, a flyer)
    await h.eval(`window.__vx = { netCast: 0, railShot: 0, netThrow: 0, railSnd: 0 }; for (const f of ['netCast', 'railShot']) { const o = G.vfx[f]; G.vfx[f] = function () { __vx[f]++; __vx.args = arguments.length; return o.apply(G.vfx, arguments); }; }
      for (const [f, k] of [['netThrow', 'netThrow'], ['railShot', 'railSnd']]) { const o = G.sfx[f]; G.sfx[f] = function () { __vx[k]++; return o.apply(G.sfx, arguments); }; } 1`);
    const put = async (id, up) => {
      const at = JSON.parse(await g.eval('JSON.stringify((() => { const P = G.player, w = G.world, o = P.eyePos(); let b = null; for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), t = w.raycast(o, d, 14), l = t ? t.t : 14; const f = w.floorBelow(o.x + d.x * 5.5, o.y + 0.5, o.z + d.z * 5.5); if (Math.abs(f - P.pos.y) > 0.4) continue; if (!b || l > b.l) b = { l, x: o.x + d.x * 5.5, z: o.z + d.z * 5.5, y: f }; } return b; })())'));
      const nid = await h.eval(`(() => { const E = G.enemies; for (const e of E.list.slice()) if (!e.custom) { e.noReward = true; e.alive = false; e.remove(); e.removed = true; } const e = E.spawn(G.ENEMY_BY_ID.${id}, 5, new THREE.Vector3(${at.x}, ${at.y + up}, ${at.z}), { noSplit: true, noLoot: true }); e.maxHp = e.hp = 1e6; e.mut = null; e.shield = e.maxShield = 0; e.state = 'chase'; e.stateT = 0; e.model.group.scale.setScalar(1); e.atkCd = 1e9; e.speed = 0; window.__e = e; return e._nid || 0; })()`);
      await g.until(`G.enemies.list.filter((e) => e.alive && !e.custom).length === 1`, 20000); await sleep(700); void nid;
    };
    const cast = (id, hold) => g.eval(`(async () => { const P = G.player, I = G.input, A = G.abilities, e = G.enemies.list.find((x) => x.alive && !x.custom), sk = A.makeSlot('${id}'); sk.cd = 0; P.skills[1] = sk; P.stats.critChance = 0;
      const aim = () => { const c = e.centerPos().sub(P.eyePos()); P.yaw = Math.atan2(-c.x, -c.z); P.pitch = Math.atan2(c.y, Math.hypot(c.x, c.z)); }; aim(); await new Promise((r) => setTimeout(r, 120)); aim();
      A.cast(sk, ${hold} ? { chg: G.SkillCast.worth(sk, 3) } : undefined); await new Promise((r) => setTimeout(r, 400)); return sk.cd > 0; })()`);
    const S = async (js) => JSON.parse(await h.eval(`JSON.stringify((() => { const e = window.__e; return ${js}; })())`));

    // ---- 投網 over a walker
    await put('skeleton_normal', 0);
    ok(await cast('sk_net', false), 'the guest throws 投網');
    await h.until('__e.st.root > 0', 8000); const t0 = Date.now(), a = await S('({ hp: 1e6 - e.hp, root: e.st.root, live: G.vfx.liveCount() })');
    ok(Math.abs(a.hp - 35) < 3, `the host's foe takes ${a.hp.toFixed(1)} (35)`); ok(a.root > 1.4 && a.root <= 2.01, `and is held there (${a.root.toFixed(2)} s to go)`);
    await h.until('!(__e.st.root > 0)', 8000); const held = (Date.now() - t0) / 1000; ok(held > 1.2 && held < 2.9, `for about 2 s (${held.toFixed(1)} by the wall clock)`);
    let v = JSON.parse(await h.eval('JSON.stringify(__vx)')); ok(v.netCast === 1 && v.netThrow === 1, `the host sees one net and hears it thrown (${JSON.stringify(v)})`);
    // ---- レールガン
    const hp0 = await S('e.hp'); ok(await cast('sk_rail', true), 'the guest lets レールガン go at the third step');
    await h.until(`__e.hp < ${hp0}`, 8000); await sleep(300); const d = hp0 - await S('e.hp'); ok(Math.abs(d - 450) < 5 || Math.abs(d - 900) < 10, `the host's foe takes ${d.toFixed(0)} (450, twice that on the head)`);
    v = JSON.parse(await h.eval('JSON.stringify(__vx)')); ok(v.railShot === 1 && v.railSnd === 1, `the host sees the slug's way and hears it (${JSON.stringify(v)})`);
    await sleep(2500); ok(await h.eval('G.vfx.liveCount()') === 0 && await g.eval('G.vfx.liveCount()') === 0, 'nothing left of either on both screens');
    // ---- a flyer, and a guardian's part
    await put('gargoyle_normal', 3); const y0 = await S('e.pos.y - G.world.floorBelow(e.pos.x, e.pos.y, e.pos.z)');
    await cast('sk_net', false); await h.until('__e.st.net > 0', 8000); await sleep(900); const y1 = await S('e.pos.y - G.world.floorBelow(e.pos.x, e.pos.y + 0.3, e.pos.z)');
    ok(y0 > 1 && y1 < 0.5, `a flyer ${y0.toFixed(1)} m up is on the ground on the host (${y1.toFixed(2)} m)`); await sleep(2200);
    await put('skeleton_normal', 0); await h.eval('__e.boss = true; 1'); await g.eval('G.enemies.list.find((x) => x.alive && !x.custom).boss = true; 1');
    await cast('sk_net', false); await h.until('__e.st.bslow > 0', 8000); const b = await S('({ s: e.st.bslow, r: e.st.root || 0 })'); ok(b.s > 1.2 && b.s <= 2.01 && !(b.r > 0), `one marked a guardian is slowed on the host, not held (${b.s.toFixed(2)} s, ${b.r})`);
    // ---- gone with a net in the air
    await sleep(2500); await cast('sk_net', false); await sleep(150); await g.eval('setTimeout(() => location.replace("about:blank"), 0); 1').catch(() => 0);
    await sleep(5500); ok(await h.eval('G.vfx.liveCount()') === 0, `the guest gone with a net in the air, the host has nothing left of it (${await h.eval('G.vfx.liveCount()')})`);
    const errs = (h.errs || []).concat((g.errs || [])).filter((x) => !/about:blank/.test(x)); ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nCOOP SKILLNEW_B TEST FAILED (' + fails + ')' : '\nCOOP SKILLNEW_B TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
