'use strict';
// The guardian's field is entered by its gate and no other way (fieldgen.js F.gateSeal), solo.
//  1. every field, a few seeds: a body (the player's own mover, world.moveBox) sent at the wall between the road and the arena from every
//     metre of its length, from the ground there and from high over it, walking, running, leaping and thrown, never comes out behind it;
//     nor does a blink's sight line or a swept body; the gate itself lets it through over its whole width, and once it has fallen shut it
//     lets nobody through either way, over it neither
//  2. the game itself, by the keys: from the bank beside the gate of the battlefield nobody gets in, running and jumping; along the road
//     and through the gate one does, and the guardian wakes
//   node tests/bossgate_test.js [fields, comma between] [seeds, default 7001,41,90210]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9893;
const FIELDS = 'backroom,battlefield,castle,catacombs,dusk,flooded,foundry,frozen,gate,grave,halls,hamlet,mall,mine,pillars,plant,sanctum,shaft,twister,jukai,neon,station,glitch,highrise'.split(',');
FIELDS.push('fightpit', 'snowpeak', 'shroom');
FIELDS.push('library');
(async () => {
  const fields = process.argv[2] ? process.argv[2].split(',') : FIELDS, seeds = (process.argv[3] || '7001,41,90210').split(',').map(Number);
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.eval(`window.__gate = (f, seed) => {
      const R = G.Run, keep = R.field, HW = 0.36, HT = 1.8; let w; R.field = () => f; try { w = G.LevelGen.boss(R.CYCLE, seed, G.bosses.setFor(R.CYCLE)); } finally { R.field = keep; }
      const g = w.bossGate, out = { in: [], inN: 0, wide: 0, pass: [], shut: [], blink: 0, top: 0, wall: 0 }, V = (x, y, z) => new THREE.Vector3(x, y, z);
      w.pp = true;
      const run = (at, v, secs, dt, end) => { const q = at.clone(), u = v.clone(); for (let t = 0; t < secs; t += dt) { u.x = v.x; u.z = v.z; u.y = Math.max(-40, u.y - 22 * dt); const r = w.moveBox(q, u, dt, HW, HT, { canStep: true }); if (r.landed) u.y = Math.max(0, u.y); if (end(q)) return true; if (q.y < -30) return false; } return false; };
      // (a body that has fallen under w.killY is dead by then, not past the wall: over the clouds there is no floor beside the bridge)
      const up_ = (q) => q.y > (w.killY || -12), north = (q) => q.z < g.z0 - 0.4 && up_(q), south = (q) => q.z > g.z1 + 0.4 && up_(q);
      if (w.slideDoor) w.slideDoor.col.alive = false;
      // 1. over the wall, from the road
      for (let x = 0.6; x < w.W - 0.5; x += 1) {
        const gate = Math.abs(x - g.x) < g.w / 2 + HW, gy = w.floorBelow(x, 60, g.z1 + 1.6); out.top = Math.max(out.top, gy);
        for (const up of gate ? [9, 20] : [0, 1.2, 3, 6, 12, 40]) for (const [vz, vy] of [[-7, 0], [-10.9, 8.5], [-24, 4], [-60, 2]]) for (const dt of [1 / 60, 1 / 20]) {
          const y = Math.max(gate ? 0 : gy, -1) + up + 0.02, at = V(x, y, g.z1 + 1.6); out.inN++;
          if (!w.bodyFree(at, HW, HT)) continue;
          // (over the gate a body falls to its opening and may walk in there: only what is still over it counts)
          if (run(at, V(0, vy, vz), 1.6, dt, gate ? (q) => north(q) && q.y > 7 : north) && out.in.length < 6) out.in.push([x, +y.toFixed(1), vz, vy]);
        }
        if (!gate) for (const up of [1.6, 4, 8, 15]) { const o = V(x, Math.max(gy, 0) + up, g.z1 + 1.2), h = w.raycast(o, V(0, 0, -1), 14, { ghost: true, bars: true }); if (!h || h.t > g.z1 + 1.2 - g.z0) out.blink++; const s = w.sweepBody(V(x, Math.max(gy, 0) + up, g.z1 + 1.2), V(0, 0, -1), 14, HW, HT, {}); if (s.pos.z < g.z0) out.blink++; }
      }
      // 2. through the gate, at its middle and near its posts
      // (what is drawn at its sides may stand into it - the graveyard's piers do by 0.7 m: near its posts is near what is left between them)
      const room = (s) => { let d = 0; while (d < g.w / 2 - HW) { for (let z = g.z0 - 0.6; z <= g.z1 + 0.6; z += 0.3) if (!w.bodyFree(V(g.x + s * (d + 0.1), 0.05, z), HW, HT)) return d; d += 0.1; } return d; };
      const rl = room(-1), rr = room(1); out.clear = +(rl + rr + 2 * HW).toFixed(1);
      for (const dx of [-rl + 0.2, -1.5, 0, 1.5, rr - 0.2]) for (const v of [3.7, 7, 10.9, 24]) for (const dt of [1 / 60, 1 / 20]) {
        if (!run(V(g.x + dx, 0.02, g.z1 + 5), V(0, 0, -v), 5, dt, (q) => q.z < g.z0 - 1.5)) out.pass.push(['in', +dx.toFixed(1), v]);
        if (!run(V(g.x + dx, 0.02, g.z0 - 4), V(0, 0, v), 5, dt, (q) => q.z > g.z1 + 1.5)) out.pass.push(['out', +dx.toFixed(1), v]);
      }
      // 3. shut (the box game.js lays in it as the guardian wakes)
      w.addCollider(g.x - g.w / 2, 0, g.z0, g.x + g.w / 2, 7, g.z1 + 0.2, { surf: 'metal' });
      for (let x = 1; x < w.W; x += 1.5) for (const up of [0.02, 3, 7.2, 12, 30]) for (const [vz, vy] of [[10.9, 8.5], [30, 3]]) for (const s of [-1, 1]) {
        const at = V(x, up, s < 0 ? g.z0 - 1.6 : g.z1 + 1.8); if (!w.bodyFree(at, HW, HT)) continue;
        if (run(at, V(0, vy, -s * vz), 1.6, 1 / 60, s < 0 ? south : north) && out.shut.length < 6) out.shut.push([x, up, s]);
      }
      w.pp = false; if (w.dispose) try { w.dispose(); } catch (e) { /* never shown */ }
      return JSON.stringify(out);
    }; 1`);
    for (const f of fields) for (const s of seeds) {
      const r = JSON.parse(await p.eval(`__gate('${f}', ${s})`));
      check(!r.in.length, `${f} ${s}: nobody over the wall (${r.inN} tries, ground up to ${r.top.toFixed(1)} m) ${JSON.stringify(r.in)}`);
      check(!r.blink, `${f} ${s}: nor by a blink or a dash (${r.blink})`);
      check(!r.pass.length && r.clear >= 4.5, `${f} ${s}: the gate lets you through both ways, ${r.clear} m of it clear ${JSON.stringify(r.pass)}`);
      check(!r.shut.length, `${f} ${s}: shut, it holds from both sides ${JSON.stringify(r.shut)}`);
    }
    // the game itself
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    for (const f of ['battlefield', 'gate'].filter((q) => fields.includes(q))) {
      const r = JSON.parse(await p.eval(`(async () => {
        const GM = G.game, P = G.player, I = G.input, R = G.Run, keep = R.field; R.field = () => '${f}';
        try { await GM.enterArea(R.CYCLE, 'boss'); } finally { R.field = keep; }
        const nap = (ms) => new Promise((ok) => setTimeout(ok, ms)); for (let i = 0; i < 400 && (GM.state !== 'playing' || GM._warming || !G.world.bossGate); i++) await nap(100);
        const w = G.world, g = w.bossGate, out = { stage: GM.stage, field: w.field, low: 1e9, over: [], through: false, woke: false }, step = (n) => { for (let i = 0; i < n; i++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.hp = P.stats.maxHp; P.dead = false; GM.step(1 / 30, 1); } };
        const key = (c, on) => window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true }));
        for (const x of [4, 10, 16, 22, 28, 32, 44, 48, 54, 60, 66, 72]) {
          const y = w.floorBelow(x, 60, g.z1 + 4); P.pos.set(x, Math.max(0, y) + 0.05, g.z1 + 4); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; key('KeyW', true); key('ShiftLeft', true);
          for (let k = 0; k < 4; k++) { key('Space', true); step(4); key('Space', false); step(14); }
          key('KeyW', false); key('ShiftLeft', false); out.low = Math.min(out.low, P.pos.z); if (P.pos.z < g.z0 || GM.bossEngaged) out.over.push([x, +P.pos.y.toFixed(1), +P.pos.z.toFixed(1)]); if (GM.bossEngaged) break;
        }
        if (!GM.bossEngaged) { P.pos.set(g.x, 0.05, g.z1 + 12); P.vel.set(0, 0, 0); P.yaw = 0; step(40); key('KeyW', true); for (let i = 0; i < 200 && !GM.bossEngaged; i++) step(2); key('KeyW', false); out.through = P.pos.z < g.z0; out.woke = !!GM.bossEngaged; step(60); out.after = +P.pos.z.toFixed(1); }
        return JSON.stringify(out);
      })()`));
      console.log(f, JSON.stringify(r));
      check(r.stage === 'boss' && r.field === f, `${f}: at the guardian's field`);
      check(!r.over.length, `${f}: by the keys nobody gets in beside the gate ${JSON.stringify(r.over)}`);
      check(r.through && r.woke, `${f}: through the gate one does, and the guardian wakes`);
    }
    check(!p.errs.length, 'no error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `BOSSGATE TEST FAILED (${fails.length})` : 'BOSSGATE TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
