'use strict';
// The ritual area on the guest's side (js/coop/client.js, host.js): two players on one machine (local channel, a little delay). The guest
// standing in a circle sees its gauge fill smoothly and the centre ring with the time left, the host standing in another fills the guest's
// circle too, and when every altar is done the guest has every altar done and the area cleared as well (gates open).
// Also: the foes' health bars on the guest (a foe in sight shows its bar as in solo, not only for a moment after a hit, with the host's
// health on it), and the bodies: a foe that leaves no body on the host (worth nothing, swept away by the clear) leaves none on the guest.
// Sound off.
//   COOP_PORT=n node tests/coop/ritual_test.js [--lat=60] [--jit=30] [--shots=dir]
const fs = require('fs'), path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const lat = +arg('lat', 60), jit = +arg('jit', 30), shots = arg('shots', '');
const PORT = +process.env.COOP_PORT || 8795;
const MUTE = "try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {} 1";
// The next area's objective is the ritual: the same weighted roll is made (the seeded stream is not disturbed), only its answer is replaced
const FORCE = `(() => { const GM = G.game, so = GM.setupObjective; GM.setupObjective = function (n, v) { const r = GM.arng, w0 = r.weighted; r.weighted = function (a, f) { const x = w0.call(r, a, f); return Array.isArray(a) && a.includes('ritual') ? 'ritual' : x; }; try { return so.call(this, n, v); } finally { r.weighted = w0; } }; })(); 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const room = 'R' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const q = `&local=1&lat=${lat}&jit=${jit}`;
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await h.eval(MUTE);
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.eval(MUTE);
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    check(await h.eval('G.Coop.players.size') === 2, 'guest joined the room');
    // (no drawing unless pictures are wanted, but the camera's matrices are still brought up to date: the bars are placed with them)
    if (!shots) { const off = 'G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1'; await h.eval(off); await g.eval(off); }
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.world && G.game.area >= 1 && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    // keep both pages playing (no pointer lock headless) and well
    const KEEP = "window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } G.player.hp = G.player.stats.maxHp; }, 100); 1";
    await h.eval(KEEP); await g.eval(KEEP);
    // (no "click to go back" box over the middle of the screen: no pointer lock can be had headless)
    if (shots) for (const pg of [h, g]) await pg.eval("G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = 'none'; 1");
    await h.eval(FORCE); await g.eval(FORCE);
    await h.eval("G.game.transitioning = false; G.Coop.go(2, 'combat'); 1");
    await g.until('G.game.area === 2 && G.game.objective && G.game.objective.kind === "ritual" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(500);
    check(await g.eval('G.Coop.fpOk === true'), 'both sides built the same world');
    const nAl = await h.eval('G.game.objective.altars.length');
    check(nAl >= 2 && await g.eval('G.game.objective.altars.length') === nAl, `both have the same altars (${nAl})`);
    // the foes stand still on the host: the rite is what is looked at
    await h.eval("window.__frz = setInterval(() => { for (const e of G.enemies.list) if (e.alive) { e.st.stun = 1; e.st.root = 1; } }, 200); 1");
    const away = "(() => { const w = G.world, P = G.player; P.pos.set(w.spawn.x, w.spawn.y + 0.1, w.spawn.z); P.vel.set(0, 0, 0); })(); 1";
    const view = (pg) => pg.eval(`JSON.stringify((() => { const O = G.game.objective, hr = document.getElementById('hold-ring'); return { al: O.altars.map((a) => [+a.p.toFixed(3), a.done ? 1 : 0, +a.fill.scale.x.toFixed(3)]), ring: hr ? hr.className : '', ringC: hr ? hr.querySelector('.hr-key').textContent : '', text: O.text && O.text(), cleared: !!G.game.areaCleared, exits: G.world.exits.map((x) => !!x.open), state: G.game.state }; })())`);
    // pin a player in a circle (its own movement would carry it off)
    const pin = (pg, i) => pg.eval(`(() => { clearInterval(window.__pin); const a = G.game.objective.altars[${i}]; window.__pin = setInterval(() => { const P = G.player; P.pos.set(a.x, a.y + 0.1, a.z); P.vel.set(0, 0, 0); }, 30); })(); 1`);
    const unpin = (pg) => pg.eval('clearInterval(window.__pin); 1');
    // ---- the guest alone in circle 0: sampled every 0.1 s ----
    await h.eval(away);
    await pin(g, 0);
    await sleep(400);
    const smp = [];
    for (let i = 0; i < 30; i++) { await sleep(100); smp.push(JSON.parse(await view(g))); }
    const hv = JSON.parse(await view(h));
    const ps = smp.map((v) => v.al[0][0]);
    console.log('guest in circle 0, p every 0.1 s:', JSON.stringify(ps), 'ring', smp[smp.length - 1].ring, smp[smp.length - 1].ringC, '| host', JSON.stringify(hv.al[0]));
    check(ps[ps.length - 1] > 0.3, 'the guest standing in a circle: its gauge fills on the guest');
    check(Math.abs(ps[ps.length - 1] - hv.al[0][0]) < 0.12, `the guest's gauge is close to the host's (${ps[ps.length - 1]} / ${hv.al[0][0]})`);
    check(smp.slice(5).every((v) => /\bon\b/.test(v.ring) && /ritual/.test(v.ring) && /s$/.test(v.ringC)), 'the guest standing in a circle: the centre ring with the time left');
    { let flat = 0, back = 0; for (let i = 1; i < ps.length; i++) { if (ps[i] <= ps[i - 1]) flat++; if (ps[i] < ps[i - 1] - 0.005) back++; } check(flat <= 3 && back === 0, `the guest's gauge rises smoothly (stood still ${flat}, went back ${back} of ${ps.length - 1})`); }
    check(Math.abs(smp[smp.length - 1].al[0][2] - ps[ps.length - 1]) < 0.01, 'the circle on the ground fills with it');
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await g.shot(path.join(shots, 'guest_ritual.png')); await h.shot(path.join(shots, 'host_ritual.png')); }
    // ---- the host in circle 1, the guest away: the guest sees circle 1 fill ----
    await unpin(g); await g.eval(away);
    await pin(h, 1);
    await sleep(2500);
    { const v = JSON.parse(await view(g)), w = JSON.parse(await view(h)); console.log('host in circle 1: guest', JSON.stringify(v.al), 'host', JSON.stringify(w.al), 'guest ring', v.ring);
      check(v.al[1][0] > 0.15 && Math.abs(v.al[1][0] - w.al[1][0]) < 0.12, 'the host standing in a circle: the guest sees it fill');
      check(!/ritual/.test(v.ring), 'the guest away from the circles: no centre ring');
      check(Math.abs(v.al[0][0] - w.al[0][0]) < 0.08, `the circle the guest left follows the host's (${v.al[0][0]} / ${w.al[0][0]})`); }
    await unpin(h);
    // ---- the foes' health bars on the guest ----
    // a foe in the open in front of the guest, nobody has hit it: its bar shows while it is in sight
    const foeId = await h.eval("(() => { const P = G.player, d = G.ENEMIES.find((x) => !x.boss && !x.flyer && x.id !== 'mimic_gold' && x.id !== 'mimic_trap' && (x.hp || 0) > 30 && !x.burrow); const e = G.game.spawnEnemy({ def: G.ENEMY_BY_ID[d.id], at: { x: P.pos.x, y: P.pos.y, z: P.pos.z } }); e.st.stun = 99; e.st.root = 99; window.__foe = e; return 0; })()").then(async () => { await sleep(1500); return h.eval('window.__foe._nid'); });
    await g.until(`G.enemies.list.some((e) => e._nid === ${foeId} && e.alive)`, 10000).catch(() => {});
    const stand = `(() => { const e = G.enemies.list.find((x) => x._nid === ${foeId}), P = G.player, V = G.U.V; window.__gf = e;
      // (6 m off on a side with nothing between, facing it)
      let at = [e.pos.x, e.pos.z + 6]; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = e.pos.x + Math.sin(a) * 6, z = e.pos.z + Math.cos(a) * 6; if (G.world.los(V(e.pos.x, e.pos.y + e.height * 0.7, e.pos.z), V(x, e.pos.y + 1.2, z))) { at = [x, z]; break; } }
      clearInterval(window.__pin); window.__pin = setInterval(() => { P.pos.set(at[0], e.pos.y + 0.1, at[1]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(e.pos.x - at[0]), -(e.pos.z - at[1])); P.pitch = -0.05; }, 30); })(); 1`;
    await g.eval(stand);
    await sleep(2500);
    const bar = (pg, id) => pg.eval(`JSON.stringify((() => { const e = G.enemies.list.find((x) => x._nid === ${id}); if (!e) return null; const b = e.bar; return { show: !!b && b.el.style.display !== 'none', w: b ? b.fl.style.width : '', hp: Math.round(e.hp), mx: Math.round(e.maxHp), los: e.hasLOS, bl: e.barLOS, sinceHit: +(G.game.time - e.lastHitT).toFixed(1) }; })())`);
    { const b = JSON.parse(await bar(g, foeId)), hb = JSON.parse(await bar(h, foeId)); console.log('a foe in sight, never hit: guest', JSON.stringify(b), 'host', JSON.stringify(hb));
      check(b && b.show, 'the guest sees the bar of a foe in sight that nobody has hit'); }
    // the guest hits it: some seconds on the bar is still there, with the host's health
    await g.eval(`(() => { const e = window.__gf; G.combat.damageEnemy(e, e.maxHp * 0.3, { src: 'bullet', pos: e.centerPos(), dir: e.pos.clone().sub(G.player.pos).normalize() }); })(); 1`);
    await sleep(5000);
    { const b = JSON.parse(await bar(g, foeId)), hb = JSON.parse(await h.eval(`JSON.stringify((() => { const e = G.enemies.list.find((x) => x._nid === ${foeId}); return e ? { hp: Math.round(e.hp), mx: Math.round(e.maxHp) } : null; })())`));
      console.log('5 s after the guest\'s hit: guest', JSON.stringify(b), 'host', JSON.stringify(hb));
      check(b && b.show, 'the bar is still shown 5 s after the guest\'s hit (the foe still in sight)');
      check(b && hb && b.mx === hb.mx && Math.abs(b.hp - hb.hp) <= 1 && hb.hp < hb.mx, `the guest's bar has the host's health (${b && b.hp}/${b && b.mx} vs ${hb && hb.hp}/${hb && hb.mx})`);
      check(b && Math.abs(parseFloat(b.w) - b.hp / b.mx * 100) < 1.5, 'the bar\'s fill matches the health'); }
    if (shots) await g.shot(path.join(shots, 'guest_bar.png'));
    // the host looks at the same foe from the other side, farther off than the guest: the foe goes for the guest, and the host still sees its bar
    // (a place 9 m off with nothing between it and the foe, on the side away from the guest; the host faces the foe)
    await h.eval(`(() => { const e = window.__foe, P = G.player, V = G.U.V; let at = null;
      for (const a of [Math.PI, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 0.5, Math.PI * 1.5]) { const x = e.pos.x + Math.sin(a) * 9, z = e.pos.z + Math.cos(a) * 9; if (G.world.los(V(e.pos.x, e.pos.y + e.height * 0.7, e.pos.z), V(x, e.pos.y + 1.2, z))) { at = [x, z]; break; } }
      at = at || [e.pos.x, e.pos.z - 9];
      clearInterval(window.__pin); window.__pin = setInterval(() => { P.pos.set(at[0], e.pos.y + 0.1, at[1]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(e.pos.x - at[0]), -(e.pos.z - at[1])); P.pitch = -0.05; }, 30); })(); 1`);
    if (shots) await h.eval("G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = 'none'; 1");
    await sleep(4000);
    { const b = JSON.parse(await bar(h, foeId)), cp = await h.eval('window.__foe._cp');
      console.log('the host, the foe going for the guest:', JSON.stringify(b), 'its target', cp);
      check(cp === 1, 'the foe goes for the guest (the nearer)');
      check(b && b.show && Math.abs(parseFloat(b.w) - b.hp / b.mx * 100) < 1.5, 'the host sees the bar of a foe in its sight that goes for the guest'); }
    if (shots) await h.shot(path.join(shots, 'host_bar.png'));
    await h.eval('clearInterval(window.__pin); 1');
    // ---- bodies: one killed for a reward leaves a body on both; one worth nothing leaves none on either ----
    const bodies = (pg) => pg.eval('JSON.stringify(G.Inv.corpses.filter((c) => c.e && !c.e.removed && c.e._nid).map((c) => c.e._nid).sort((a, b) => a - b))');
    await h.eval('G.combat.damageEnemy(window.__foe, 1e6, { src: \'bullet\', pos: window.__foe.centerPos() }); 1');
    const nr = await h.eval("(() => { const P = G.player, d = G.ENEMIES.find((x) => !x.boss && !x.flyer && x.id !== 'mimic_gold' && x.id !== 'mimic_trap' && (x.hp || 0) > 30 && !x.burrow); const e = G.game.spawnEnemy({ def: G.ENEMY_BY_ID[d.id], at: { x: P.pos.x + 2, y: P.pos.y, z: P.pos.z } }); e.noReward = true; window.__nr = e; return 1; })()");
    await sleep(1500);
    const nrId = await h.eval('window.__nr._nid');
    await g.until(`G.enemies.list.some((e) => e._nid === ${nrId} && e.alive)`, 10000).catch(() => {});
    await h.eval('G.combat.damageEnemy(window.__nr, 1e6, { src: \'bullet\', pos: window.__nr.centerPos() }); 1');
    await sleep(2000);
    { const hb = JSON.parse(await bodies(h)), gb = JSON.parse(await bodies(g)); console.log('bodies: host', JSON.stringify(hb), 'guest', JSON.stringify(gb), 'killed', foeId, nrId, nr);
      check(hb.includes(foeId) && gb.includes(foeId), 'a foe killed for its reward leaves a body on both sides');
      check(!hb.includes(nrId) && !gb.includes(nrId), 'a foe worth nothing leaves no body on the guest either'); }
    // ---- finish: the guest finishes circle 0, the host the rest; the foes still up are swept away by the clear ----
    await h.eval('clearInterval(window.__frz); 1');
    const upBefore = await h.eval('JSON.stringify(G.enemies.list.filter((e) => e.alive && !e.custom && e._nid).map((e) => e._nid))');
    await pin(g, 0);
    await g.until('G.game.objective.altars[0].done', 20000).catch(() => {});
    check(await g.eval('G.game.objective.altars[0].done') && await h.eval('G.game.objective.altars[0].done'), 'the guest finishes a circle: done on both sides');
    await unpin(g);
    for (let i = 1; i < nAl; i++) { await pin(h, i); await h.until(`G.game.objective.altars[${i}].done`, 20000).catch(() => {}); }
    await unpin(h);
    await h.until('G.game.areaCleared', 10000).catch(() => {});
    check(await h.eval('G.game.areaCleared'), 'every altar done: the host clears the area');
    await g.until('G.game.areaCleared', 10000).catch(() => {});
    { const v = JSON.parse(await view(g)); console.log('guest at the clear:', JSON.stringify(v));
      check(v.cleared && v.al.every((a) => a[1]) && /3\/3|(\d)\/\1/.test(v.text || ''), 'at the clear the guest has every altar done and the count full');
      check(v.exits.some((x) => x), 'the guest\'s gates are open'); }
    await sleep(1500);
    { const hb = JSON.parse(await bodies(h)), gb = JSON.parse(await bodies(g)), up = JSON.parse(upBefore);
      const extra = gb.filter((id) => !hb.includes(id));
      console.log('after the clear: up before', JSON.stringify(up), 'bodies host', JSON.stringify(hb), 'guest', JSON.stringify(gb));
      check(!extra.length, `no body on the guest that the host does not have (${JSON.stringify(extra)})`); }
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 4).join(' | '));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 4).join(' | '));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nRITUAL TEST FAILED (${fails.length})` : '\nRITUAL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
