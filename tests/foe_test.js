'use strict';
// The new fields' own foes (fieldfoes.js): each builds its body, appears only in its own field's draw, and in a real area it attacks
// (its own attack runs to its end without errors) and its blows reach a player standing in front of it.
//   node tests/foe_test.js [foe id ...]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9995;
const only = process.argv.slice(2);
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'hard', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    const foes = await p.eval("JSON.stringify(G.ENEMIES.filter((e) => e.fields && !e.base).map((e) => [e.id, e.fields[0], e.attack, e.name]))").then(JSON.parse);
    // (their variants, js/fieldvars.js, fight as they do: tests/ffvar_check.js)
    // (a retired field, R.RETIRED, is no longer drawn for a new run and has no foes of its own; of the first three, those given foes of their own count)
    const nf = await p.eval("[...new Set(G.Run.TIERS.flat())].filter((f) => G.Run.ready(f) && f !== 'ruin' && !(G.Run.RETIRED && G.Run.RETIRED.has(f)) && (!['grave', 'gate', 'halls'].includes(f) || G.ENEMIES.some((e) => e.fields && e.fields.includes(f)))).length");
    check(foes.length === nf * 2, `two foes for each of the ${nf} new fields (${foes.length})`);
    const per = {}; for (const [, f] of foes) per[f] = (per[f] || 0) + 1;
    check(Object.values(per).every((n) => n === 2), `each field has two of its own (${JSON.stringify(per)})`);
    // the draw: each only in its field
    const pool = await p.eval(`JSON.stringify((() => { const out = {}; for (const f of [...new Set(G.Run.TIERS.flat())]) out[f] = G.game.enemyPool(40, f).filter(([e]) => e.fields).map(([e]) => e.id); return out; })())`).then(JSON.parse);
    for (const [id, f] of foes) {
      const where = Object.keys(pool).filter((k) => pool[k].includes(id));
      check(where.length === 1 && where[0] === f, `${id} is drawn only in ${f} (${where.join(',') || 'nowhere'})`);
    }
    for (const [id, field, attack, name] of foes.filter(([id]) => !only.length || only.includes(id))) {
      const r = await p.eval(`(async () => {
        const R = G.Run, GM = G.game, P = G.player, sl = (ms) => new Promise((res) => setTimeout(res, ms));
        R._f0 = R._f0 || R.field; R.field = () => '${field}';
        G.enemies.clear(); GM.transitioning = false; G.ui.clearScreen(); GM.state = 'playing';
        GM.enterArea(9, 'combat'); G.enemies.clear(); GM.objective = null; GM.waves = null;
        // (a new area's shaders are made behind a black screen, and nothing runs until they are (game.js GM._warming). The foe was put
        // down at once and its 10 s counted from there: with the warm-up running long - a busy machine, more kinds of foe to make ready -
        // it stood frozen for seconds of them and did not attack, or a lunge started before a stall overshot. Wait for the area first)
        for (let k = 0; k < 600 && GM._warming; k++) await sl(50);
        G.enemies.clear(); await sl(300);
        GM.dev = { speed: 1 };
        if (G.FieldFoes && G.FieldFoes.MALL) G.FieldFoes.MALL.SEE.self = () => false;   // (a マネキン moves only while it is not looked at: nffoes_mall.js)
        const e0 = window.__errs = (window.__errs || 0);
        const def = G.ENEMY_BY_ID['${id}'];
        const w = G.world;
        // stand the player on open floor, the foe 7 m in front of it. The foe's spot has to be floor a foe can walk too: it falls on the line
        // between two cells, and with one of them outside the walkable floor (the lip of a channel, the edge of the map) the foe had no route
        // and stood there, or was held 3 m from you - a run failed about one time in ten on where it was put, not on what the foe did
        const walk = (x, z, y) => { const n = w.navIdx(x, z, y + 0.1); return n >= 0 && !w.nb[n] && (!w.reachMask || !!w.reachMask[n]); };
        // (and not by deep water: the drowned town's walks run along its channel. A lunge that fell short there, or the foe going round you
        // after it, put it in the channel two metres under you; from the water it does not strike up at you, and climbing out by the stairs
        // took it longer than its 10 s - about one run in six. Water under ice, that it cannot fall into, is left as it is)
        const byDeep = (x, z) => (w.deepWater || []).some((q) => !q.lid && x > q.x0 - 3 && x < q.x1 + 3 && z > q.z0 - 3 && z < q.z1 + 3);
        // (and a way straight through between the two: walkable floor at its height and room for a body all along it. A railing or a low
        // wall between them that the foe could see over but not get past held it 3 m off - it pressed at it, its blow never reached you)
        const clear = (c) => { for (let t = 0.1; t < 0.95; t += 0.1) { const z = c.z - 6.5 * t; if (!walk(c.x, z, c.y) || !w.boxFree(c.x - 0.45, c.y + 0.3, z - 0.45, c.x + 0.45, c.y + 1.8, z + 0.45)) return false; } return true; };
        // (and for the turnkey's locks, room about the player: it throws a key to each of three sides and does not begin with a wall nearer than
        // some 2 m to one of them (fieldfoes_b.js K.lock) - by a wall it thrusts instead, but here the locks are asked for by name)
        const room = (c) => '${attack}' !== 'lock' || [0, 1, 2, 3, 4, 5, 6, 7].every((i) => [1.2, 2.5].every((r) => { const x = c.x + Math.sin(i * Math.PI / 4) * r, z = c.z + Math.cos(i * Math.PI / 4) * r; return walk(x, z, c.y) && w.boxFree(x - 0.3, c.y + 0.3, z - 0.3, x + 0.3, c.y + 1.8, z + 0.3); }));
        let at = null;
        for (let k = 0; k < 1500 && !at; k++) { const c = w.randomOpenCell(GM.arng, (x, z, i) => !w.reachMask || w.reachMask[i]); if (!c) continue; const ahead = { x: c.x, y: c.y, z: c.z - 6.5 }; if (byDeep(c.x, c.z) || byDeep(ahead.x, ahead.z) || byDeep(c.x, c.z - 3.25) || !clear(c) || !room(c)) continue; const fy = w.floorBelow(ahead.x, c.y + 1.5, ahead.z); if (isFinite(fy) && Math.abs(fy - c.y) < 0.3 && w.boxFree(ahead.x - 0.8, fy + 0.1, ahead.z - 0.8, ahead.x + 0.8, fy + 2.5, ahead.z + 0.8) && walk(ahead.x, ahead.z - 0.4, fy) && walk(ahead.x, ahead.z + 0.4, fy) && w.groundAt(new THREE.Vector3(c.x, c.y + 0.5, c.z - 3), 0.3, 1) > -Infinity) at = [c, Object.assign(ahead, { y: fy })]; }
        if (!at) return JSON.stringify({ err: 'no spot' });
        P.pos.set(at[0].x, at[0].y + 0.05, at[0].z); P.vel.set(0, 0, 0); P.yaw = 0; P.hp = P.stats.maxHp;
        // (the one foe alone: a pack foe (野犬) brings a second of its kind about one time in two (fieldfoes.js spawn, def.pack) - that one,
        // never made to chase, bit you on its own and stood in the measured one's way: no attack of the one watched, yet damage taken)
        // (one that lies in wait under water does so only in it: shallow water over the two of them)
        w.waterZones = (w.waterZones || []).filter((z) => !z.test); if ('${attack}' === 'ambush') w.waterZones = w.waterZones.concat({ test: true, x0: at[0].x - 20, x1: at[0].x + 20, z0: at[0].z - 20, z1: at[0].z + 20, y: at[0].y + 0.3 });
        const e = G.enemies.spawn(def, 10, new THREE.Vector3(at[1].x, at[1].y + (def.flyer ? 3 : 0), at[1].z), { noLoot: true, packChild: true });
        if (!e) return JSON.stringify({ err: 'no spawn' });
        e.state = 'chase'; e.atkCd = 0.2; e.aware = true;
        // (with others beside it, js/foemoves.js, which one it takes is drawn: this one asked for by name, till it has been done)
        const T = G.FoeMoves && G.FoeMoves.of && G.FoeMoves.of(e), own = !!T && T.some((m) => m.id === '${attack}');
        const hp0 = G.game.run.dmgTaken || 0;
        let attacked = false, ended = false, maxT = 0;
        // (one come too near for the move asked for, and that is thrown from a few metres off - 鍵番's keys -, is put back where it began)
        // (a few tries: a lunge can fall short from where it happened to start; it should land within some 10 s. An attack still under way
        // when the 10 s are up is waited on to its end - up to 5 s more - not cut off: one begun late was counted as never finished.
        // The seconds are the game's own (GM.time), not the clock on the wall: early in a session the page can hang for seconds at a time
        // (what the start of a run still makes ready - a busy machine makes it longer), and the foe stands frozen through them; counted on
        // the wall, the first foe tried lost most of its 10 s to that and did not attack, or its lunge started on the far side of a hang)
        const gt0 = GM.time, w0 = performance.now(), gt = () => GM.time - gt0;
        for (let i = 0; performance.now() - w0 < 60000; i++) { await sl(50); if (e.attackState && ((def.skills || ['${attack}']).includes(e.attackState.kind) || (e.attackState.m && e.attackState.m.id === '${attack}'))) attacked = true; if (own && !attacked && e._mv && !e.attackState) e._mv.force = '${attack}'; if (own && !attacked && !e.attackState && i % 20 === 19 && !def.flyer && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 4) e.pos.set(at[1].x, at[1].y + 0.05, at[1].z); if (attacked && !e.attackState) ended = true; if (attacked && ended && gt() > 3 && ((G.game.run.dmgTaken || 0) > hp0 || '${attack}' === 'raise')) break; if (gt() >= 10 && !(attacked && !ended)) break; if (gt() >= 15) break; P.hp = P.stats.maxHp; P.invulnT = 0; }
        const others = G.enemies.list.filter((o) => o.alive && o !== e && o.raisedBy !== e).map((o) => o.def.id), took = (G.game.run.dmgTaken || 0) - hp0, raised = G.enemies.list.filter((o) => o.alive && o.raisedBy === e).length;
        const model = !!(e.model && e.model.group && e.model.hits && e.model.hits.length);
        // (what it was doing, should it not have attacked)
        const why = attacked ? undefined : { game: +gt().toFixed(1), wall: +((performance.now() - w0) / 1000).toFixed(1), warming: !!GM._warming, state: GM.state, foe: e.state, alive: e.alive, los: e.hasLOS, cd: +e.atkCd.toFixed(1), d: +Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z).toFixed(1), dy: +(e.pos.y - P.pos.y).toFixed(1), force: e._mv && e._mv.force, dead: P.dead };
        e.alive = false; e.remove && e.remove(); G.enemies.clear();
        return JSON.stringify({ attacked, ended, took: Math.round(took), raised, others, model, h: e.height, r: e.radius, why });
      })()`).then(JSON.parse);
      console.log(id, JSON.stringify(r));
      check(!r.err, `${id}: set up (${r.err || 'ok'})`);
      if (r.err) continue;
      check(r.model, `${id} (${name}): its body builds with hit spots`);
      check(r.attacked && r.ended, `${id}: uses its attack «${attack}» and finishes it`);
      if (attack === 'raise') check(r.raised >= 2, `${id}: raises skeletons out of the floor (${r.raised})`);
      else check(r.took > 0, `${id}: its attack reaches a player in front of it (${r.took} damage)`);
    }
    // two skeletons put right on the player's spot (the same point, both): each steps off - off the player and off the other - and
    // strikes. (On the very spot there was no way to push it out, and its blows never met: it stood there swinging for good)
    const on = await p.eval(`(async () => {
      const GM = G.game, P = G.player, C = G.combat, sl = (ms) => new Promise((res) => setTimeout(res, ms));
      G.enemies.clear(); GM.objective = null; GM.waves = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { speed: 1 };
      await sl(300);
      const def = G.ENEMY_BY_ID.skeleton_normal, at = P.pos.clone();
      const es = [0, 1].map(() => G.enemies.spawn(def, 5, at.clone(), { noLoot: true })).filter(Boolean);
      for (const e of es) { e.state = 'chase'; e.aware = true; }
      const hp0 = GM.run.dmgTaken || 0, gt0 = GM.time, w0 = performance.now();
      while (GM.time - gt0 < 6 && performance.now() - w0 < 60000) { await sl(50); P.vel.set(0, P.vel.y, 0); P.hp = P.stats.maxHp; P.invulnT = 0; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } }
      const d = es.map((e) => +Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z).toFixed(2));
      const apart = es.length === 2 ? +Math.hypot(es[0].pos.x - es[1].pos.x, es[0].pos.z - es[1].pos.z).toFixed(2) : -1;
      const took = Math.round((GM.run.dmgTaken || 0) - hp0);
      G.enemies.clear();
      return JSON.stringify({ n: es.length, d, apart, took });
    })()`).then(JSON.parse);
    check(on.n === 2 && on.d.every((x) => x > 0.3) && on.apart > 0.3 && on.took > 0, 'two foes put right on the player spot step off it and each other, and strike ' + JSON.stringify(on));
    check(p.errs.length === 0, `no page errors${p.errs.length ? ' — ' + p.errs.slice(0, 3).join(' | ').slice(0, 400) : ''}`);
  } catch (e) { console.log('crashed', e && e.message || e); fails.push('crashed'); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nFOE TEST FAILED (${fails.length})` : '\nFOE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
