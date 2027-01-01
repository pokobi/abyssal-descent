'use strict';
// 作業用ロボット about the real areas, with no page (js/engrobot.js; js/player.js updateSize): climbed into and out of again and again while you walk, run,
// jump, crouch, dash, fall, swim and hang on the grapple, the keys drawn by lot. After every frame: never in a wall (but for the quarter of a second of a climb over a ledge, which any body takes as it is), never outside the area's bounds,
// never under its ground; out of it, as tall as before. Then four places by themselves: a flight of steps, deep water, the grapple, a low roof.
//   node tests/engrobot_walk_check.js [fields]
const H = require('./headless/game.js'), G = H.G, P = H.P, A = G.abilities, I = G.input, V = G.U.V, F = 1 / 60;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const ER = G.EngRobot, UL = ER.UL; ER.hud = () => {}; ER.view = () => {}; if (G.Arrival) G.Arrival.safe = () => false; I.mouse = [false, false, false]; I.mpressed = [false, false, false];
  const want = process.argv.slice(2), keys = (want.length ? want : H.keys).slice(); P.cls = 'engineer';
  const rng = new G.RNG(77), rnd = () => rng.next ? rng.next() : Math.random();
  const step = () => { H.frame(F); A.tickTasks(F); ER.tick(F); I.mpressed = [false, false, false]; };
  const sk = () => P.skills.find((s) => s && s.id === UL), toggle = () => { const s = sk(); if (!ER.riding()) s.cd = 0; A.cast(s); };
  const MOVES = ['forward', 'back', 'left', 'right', 'jump', 'crouch', 'sprint'];
  for (const k of keys) {
    H.enter(H.area(k === 'flooded' || k === 'frozen' ? 8 : 4, 'combat', k, 21)); G.game.state = 'playing'; P.resetRun(); H.K.down.clear();
    const w = G.world, o = { stuck: 0, out: 0, rides: 0, swam: 0, hung: 0, first: '' }, spots = []; let was = false, run = 0;
    for (let n = 0; n < 400 && spots.length < 24; n++) { const x = rnd() * w.W, z = rnd() * w.D, y = w.floorBelow(x, 30 * rnd() + 1, z); if (y > -50 && w.boxFree(x - 0.36, y + 0.06, z - 0.36, x + 0.36, y + 1.85, z + 0.36)) spots.push([x, y, z]); }
    for (const s of spots) {
      ER.reset(); A.tasks.length = 0; H.put(...s); P.grappleCd = 0; P.setSize(1); for (let i = 0; i < 5; i++) step(); if (H.embed()) continue;   // (a place bad to begin with)
      for (let t = 0; t < 330; t++) {
        if (t % 18 === 0) { H.K.down.clear(); for (const m of MOVES) if (rnd() < (m === 'forward' ? 0.75 : m === 'crouch' ? 0.12 : 0.25)) H.K.down.add(m); P.yaw += (rnd() - 0.5) * 1.6; P.pitch = (rnd() - 0.35) * 1.1; if (rnd() < 0.3) H.K.hit.add('jump'); if (rnd() < 0.2) H.K.hit.add('dash'); if (rnd() < 0.35) { P.grappleCd = 0; H.K.hit.add('grapple'); H.K.down.add('grapple'); } }
        if (t === 20 || (t > 90 && rnd() < 0.012)) toggle();
        P.hp = P.stats.maxHp; P.dead = false; step(); if (ER.riding() && !was) o.rides++; was = ER.riding(); if (was && P.swimming) o.swam++; if (was && P.grapple.state === 'attached') o.hung++;
        const e = !P.mantle && H.embed(0.05); run = e ? run + 1 : 0; if (run === 12) { o.stuck++; o.first = o.first || `in a wall at ${P.pos.toArray().map((v) => v.toFixed(1))} size ${P.size.toFixed(2)} ${was}`; }
        const c = P.clampBounds(P.pos.clone()); if (Math.hypot(c.x - P.pos.x, c.z - P.pos.z) > 0.3 || !isFinite(P.pos.y) || P.pos.y < (w.killY || -40) - 30) { o.out++; o.first = o.first || `out at ${P.pos.toArray().map((v) => v.toFixed(1))}`; break; }
      }
    }
    check(!o.stuck && !o.out && o.rides > spots.length * 0.8, `${k}: ${spots.length} places, ${o.rides} rides (${o.hung} frames on the grapple, ${o.swam} swimming), in a wall ${o.stuck}, outside ${o.out} ${o.first}`);
  }
  // ---- four places by themselves, on a bare floor high over a graveyard
  ER.reset(); H.enter(H.area(4, 'combat', 'grave', 21)); P.resetRun(); const w = G.world, Y = 300; w.addCollider(-80, Y - 2, -80, 80, Y, 80, { surf: 'stone' }); P.clampBounds = (p) => p; if (w.killY > -40) w.killY = -40;
  const run = (s, d) => { for (let i = 0; i < Math.round(s / F); i++) { H.K.down = new Set(d || []); step(); } H.K.down = new Set(); };
  const zero = (x, z) => { ER.reset(); H.put(x, Y, z); P.setSize(1); P.yaw = 0; P.pitch = 0; for (let i = 0; i < 10; i++) step(); };
  zero(0, 0); for (let i = 0; i < 12; i++) w.addCollider(-3, Y, -4 - i * 0.5, 3, Y + 0.3 * (i + 1), -3.5 - i * 0.5, { surf: 'stone' }); w.addCollider(-3, Y, -60, 3, Y + 3.6, -9.5, { surf: 'stone' }); toggle(); run(1); run(3.6, ['forward']);
  check(P.pos.y > Y + 3.4 && !H.embed(), `up twelve steps (${(P.pos.y - Y).toFixed(1)} m)`); toggle(); run(1.5); check(!ER.riding() && !H.embed() && P.pos.y > Y + 3.4 && Math.abs(P.size - 1) < 0.01, 'out of it on the top step'); P.yaw = Math.PI; toggle(); run(1); run(6, ['forward']); check(P.pos.y < Y + 0.1 && !H.embed(), 'and down them again');
  w.deepWater = [{ x0: 20, z0: -10, x1: 40, z1: 10, y: Y + 4 }]; zero(30, 0); run(0.5, ['jump']); toggle(); let swam = 0, top = 0; for (let i = 0; i < 180; i++) { H.K.down = new Set(['jump']); step(); if (P.swimming) { swam++; top = Math.max(top, P.pos.y); } } check(ER.riding() && swam > 20 && !H.embed(), `in deep water: climbed in there, afloat at ${(top - Y).toFixed(1)} of 4 m (${swam} frames)`); toggle(); run(2); check(!ER.riding() && !H.embed() && P.pos.y >= Y - 0.05, 'out of it under water: on no side of the bed but the upper'); w.deepWater = null;
  w.addCollider(-30, Y + 12, -12, -10, Y + 14, 12, { surf: 'stone' }); zero(-20, 6); toggle(); run(1); P.pitch = 0.9; P.grappleCd = 0; H.K.hit.add('grapple'); H.K.down.add('grapple'); let up = 0, held = false; for (let i = 0; i < 70; i++) { H.K.down = new Set(['grapple']); step(); held = held || P.grapple.state === 'attached'; up = Math.max(up, P.pos.y - Y); if (i === 40) toggle(); } H.K.down = new Set(); run(2); check(held && up > 1.5 && !ER.riding() && !H.embed() && P.pos.y >= Y - 0.05, `on the grapple (${up.toFixed(1)} m up), out of it in the air, down on the floor`);
  zero(-20, 6); P.pitch = 0.9; P.grappleCd = 0; H.K.hit.add('grapple'); for (let i = 0; i < 25; i++) { H.K.down = new Set(['grapple']); step(); } const on = P.grapple.state; toggle(); run(0.5, ['grapple']); check(ER.riding() && !H.embed(), `climbed in on the grapple (${on})`); run(1.5);
  w.addCollider(4, Y + 1.9, -40, 14, Y + 3, -20, { surf: 'stone' }); zero(9, -30); toggle(); run(1.5); check(ER.riding() && P.size < 1.07 && !H.embed(), `under a roof of 1.9 m: in, at ${P.size.toFixed(2)}`); P.yaw = 0; run(2.5, ['forward']); check(P.size > 1.25 && !H.embed(), `from under it: ${P.size.toFixed(2)}`); P.yaw = Math.PI; run(1.5, ['forward']); toggle(); run(1.5); check(!H.embed() && Math.abs(P.size - 1) < 0.01, 'back under it and out');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
