'use strict';
// What the great foes of an elite area do with where you stand (js/hunt.js, js/huntup.js, js/bosses4.js choose), solo. Each foe of H.OK alone in an elite
// area, you standing still and unhurt, the game stepped by hand; every move it begins is noted with how far off you were, whether it saw
// you, and whether anything of that move came to you:
//  far    from where you come in: how long until its first move, and from how near it is begun (none from beyond where it still comes)
//  flat   10 m off on its own floor, in its sight: its moves reach you (none struck at the air), and it does not stand about
//  wall   close by but behind something: it comes round, and begins no move it cannot see you for
//  high   on a floor 2.5 m and more over its own: it comes up, or strikes there; no blow from below that cannot go up, over and over
// Between its moves it goes on its legs: never further in a step than it runs.
// The numbers of every foe are printed, the ones past the limits below fail.
//   node tests/hunt_logic_test.js [ids, comma between] [fields, default grave,castle,foundry]
const path = require('path');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9575;
const LIMIT = { hit: 0.6, blind: 0.1, air: 0.1, idle: 4, comeK: 1 / 7, come0: 7 };
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { if (!ok) { fails.push(what); console.log('FAIL ' + what); } };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running(undefined, 120000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    await J(`
      const H = G.Hunt, BS = G.bosses, C = G.combat, P = G.player, GM = G.game;
      window.__one = null; H.pick = () => [window.__one]; H.count = () => 1;
      window.__log = null; const last = () => (__log && __log.moves.length ? __log.moves[__log.moves.length - 1] : null);
      const dp = C.damagePlayer; C.damagePlayer = function (a, i) { const m = last(); if (m && a > 0) m.hit++; return dp.apply(this, arguments); };
      const NO = new Set(['summon', 'shield', 'blink', 'mblink', 'clones', 'dodge', 'wind']); // ('wind': the doll winds itself up)
      window.__sees = (b) => { const h = (b.J && b.J.height) || 2; const a = new THREE.Vector3(b.pos.x, H.feet(b) + (b.y || 0) + Math.max(1, h * 0.8), b.pos.z), dx = P.pos.x - b.pos.x, dz = P.pos.z - b.pos.z, l = Math.hypot(dx, dz) || 1;
        return [0, 0.35, -0.35].some((s) => G.world.los(a, new THREE.Vector3(P.pos.x - dz / l * s, P.pos.y + 1.2, P.pos.z + dx / l * s))); }; // (past a post as thin as an arm it sees you still)
      // you at (x, y, z) for secs, it from where it is (or from at): what it did
      window.__watch = (b, you, at, secs, low) => {
        if (at) { b.pos.x = at.x; b.pos.z = at.z; b.hu.lx = at.x; b.hu.lz = at.z; b.hu.run = b.hu.way2 = null; b.hu.giveT = 0; b.hu.blind = 0; b.hu.eyeT = 0;
          Object.assign(b.hu, { fy: 0, airY: null, arc: null, as: null, nav: false, perch: null, none: false, gap: false, vw: null, goT: 0, penT: 0, byWay: 0, holdT: 0, navT: 0 }); b.pos.y = 0; b.hY = 0; if (b.J.anim) b.hYbase = 0; }
        if (b.act) H.stop(b, 0.5); b.hp = b.maxHp * (low ? 0.4 : 0.95);
        const L = (window.__log = { moves: [], tr: [], first: null, idle: 0, way0: Math.hypot(you.x - b.pos.x, you.z - b.pos.z), way: 0, jump: 0 });
        let act = null, idle = 0, blind = 0, x0 = b.pos.x, z0 = b.pos.z;
        for (let t = 0; t < secs && !b.dead; t += 0.05) {
          if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; }
          P.pos.set(you.x, you.y, you.z); P.vel.set(0, 0, 0); P.hp = P.stats.maxHp; P.dead = false; P.st = {}; for (const e of G.enemies.list) if (e.alive && !e.boss) e.alive = false;
          GM.step(0.05, 1);
          if (b.hp < b.maxHp * 0.3) b.hp = b.maxHp * 0.4;
          const dh = Math.hypot(P.pos.x - b.pos.x, P.pos.z - b.pos.z), sees = __sees(b); blind = sees ? 0 : blind + 0.05;
          const v = Math.hypot(b.pos.x - x0, b.pos.z - z0) / 0.05; L.way += v * 0.05; x0 = b.pos.x; z0 = b.pos.z;
          if (t > 0.1 && !b.act && !act && H.feet(b) === b.pos.y && b.hu.airY == null) L.jump = Math.max(L.jump, v * 0.05);
          if (b.act && b.act !== act && b.act.t < 0.3 && !b.act.edge) { /* (edge: a leap up onto the floor you are on, no blow) */ const k = b.act.k || b.act.id || 'move'; if (L.first === null) L.first = t; L.moves.push({ k, id: b.act.id || '', d: dh, dy: P.pos.y - H.feet(b) - (b.y || 0), blind: blind > 1 && k !== 'huup', hit: 0, go: !NO.has(k) && b.act.cd === undefined || (!NO.has(k) && !!b.act.id) }); }
          act = b.act;
          // (what it was at, every two seconds: said when it struck too seldom)
          if (Math.round(t * 20) % 40 === 0) L.tr.push([Math.round(t), dh.toFixed(1), b.act ? (b.act.k || b.act.id) + '@' + b.act.t.toFixed(1) : '-', 'cd' + (+b.cd || 0).toFixed(1), b.stun > 0 || b.stunT > 0 ? 'stun' : '', b.hu.run ? 'run' : '', sees ? '' : 'blind'].filter(Boolean).join(' '));
          idle = !b.act && v < 0.3 && dh > ((b.S && b.S.range) || 4) + 1 ? idle + 0.05 : 0; L.idle = Math.max(L.idle, idle);
        }
        const M = L.moves.filter((m) => m.go), by = {};
        for (const m of M) { const r = (by[m.k + (m.id && m.id !== m.k ? ':' + m.id : '')] = by[m.k + (m.id && m.id !== m.k ? ':' + m.id : '')] || [0, 0]); r[0]++; if (m.hit) r[1]++; }
        window.__log = null;
        return { tr: L.tr, way0: +L.way0.toFixed(0), first: L.first === null ? null : +L.first.toFixed(1), d1: L.moves.length ? +L.moves[0].d.toFixed(0) : null, n: M.length, all: L.moves.length, hit: M.filter((m) => m.hit).length, blind: M.filter((m) => m.blind).length, idle: +L.idle.toFixed(1), jump: +L.jump.toFixed(2), end: +Math.hypot(you.x - b.pos.x, you.z - b.pos.z).toFixed(0), by };
      };
      // places to stand: 'flat' about 10 m off in its sight, 'wall' 5 - 16 m off and out of it, 'high' over its floor near its edge
      window.__places = (b) => {
        const w = G.world, Wn = w.Wn, xo = w.xo || 0, zo = w.zo || 0, N = w.N, hu = b.hu, id = hu.cp[(Math.floor(b.pos.z) + zo) * Wn + Math.floor(b.pos.x) + xo], out = { flat: null, wall: null, high: null };
        const eye = new THREE.Vector3(b.pos.x, Math.max(1, ((b.J && b.J.height) || 2) * 0.8), b.pos.z), to = new THREE.Vector3(); let bf = 1e9, bw = 1e9, bh = 1e9;
        for (let c = 0; c < Wn * w.Dn; c++) {
          const x = c % Wn - xo + 0.5, z = ((c / Wn) | 0) - zo + 0.5, d = Math.hypot(x - b.pos.x, z - b.pos.z); if (d > 60) continue;
          if (hu.cp[c] === id && hu.d[c] > 1.5) {
            if (d > 7 && d < 14 && Math.abs(d - 10) < bf && w.los(eye, to.set(x, 1.2, z))) { bf = Math.abs(d - 10); out.flat = { x, y: 0.05, z }; }
            if (d > 5 && d < 16 && Math.abs(d - 8) < bw && !w.los(eye, to.set(x, 1.2, z))) { bw = Math.abs(d - 8); out.wall = { x, y: 0.05, z }; }
          }
          for (let l = 0; l < (w.L || 1); l++) {
            const i = l * N + c; if (w.nb[i] || !(w.nf[i] > 2.5 && w.nf[i] < 8) || (w.reachMask && !w.reachMask[i])) continue;
            // (its own floor within 4 m, straight beside or under)
            let near = 9; for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const q = c + dz * Wn + dx; if (hu.cp[q] === id && hu.d[q] > 1.5) near = Math.min(near, Math.hypot(dx, dz)); }
            if (near < 5 && d + near * 3 < bh) { bh = d + near * 3; out.high = { x, y: w.nf[i] + 0.05, z }; }
          }
        }
        return out;
      };
      return 1;`);
    const OK = await J('return G.Hunt.OK;'), ids = (process.argv[2] || '').split(',').filter(Boolean), fields = (process.argv[3] || 'grave,castle,foundry').split(',');
    const list = ids.length ? ids : OK;
    const say = (name, r) => console.log('  ' + name.padEnd(8) + (r ? `way ${String(r.way0).padStart(3)} m  first ${String(r.first).padStart(5)} s from ${String(r.d1).padStart(3)} m  moves ${String(r.n).padStart(3)}  came to you ${String(r.hit).padStart(3)}  unseen ${String(r.blind).padStart(2)}  stood ${String(r.idle).padStart(4)} s  ends ${String(r.end).padStart(3)} m  ` + Object.entries(r.by).map(([k, v]) => `${k} ${v[1]}/${v[0]}`).join(', ') : 'no such place here'));
    for (let i = 0; i < list.length; i++) {
      const id = list[i], f = fields[i % fields.length], seed = 7100 + i;
      await J(`window.__one = '${id}'; const GM = G.game, R = G.Run; R.field = () => '${f}'; GM.seed = ${seed}; GM.area = 8; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(9, 'elite'); return 1;`);
      await p.until("G.world && G.game.stage === 'elite' && G.game.area === 9 && !G.game.transitioning && !G.game._warming", 90000);
      const st = await J(`const GM = G.game; for (let k = 0; k < 40 && !(G.Hunt.plan && G.Hunt.plan.done); k++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); }
        const b = (window.__b = G.bosses.list.find((x) => x && x.hu) || G.bosses.active); if (!b) return null; window.__home = { x: b.pos.x, z: b.pos.z }; window.__pl = __places(b); return { id: b.def.id, you: [G.player.pos.x, G.player.pos.y, G.player.pos.z] };`);
      console.log(`${id} (${f})`); check(st && st.id === id, `${id}: stands in the area`); if (!st) continue;
      const far = await J(`return __watch(__b, { x: ${st.you[0]}, y: ${st.you[1]}, z: ${st.you[2]} }, null, 40, false);`); say('far', far);
      check(far.first !== null && far.first <= LIMIT.come0 + far.way0 * LIMIT.comeK, `${id} far: comes and strikes in time (${far.first} s for ${far.way0} m)`);
      check(far.jump <= 1, `${id} far: comes on its legs (${far.jump} m in a step)`);
      check(far.d1 === null || far.d1 <= 31, `${id} far: its first move is begun near you (${far.d1} m)`);
      for (const [what, low] of [['flat', false], ['flat', true], ['wall', false], ['high', true]]) {
        const r = await J(`return __pl.${what} ? __watch(__b, __pl.${what}, __home, ${what === 'flat' ? 40 : 30}, ${low}) : null;`); say(what + (what === 'flat' ? (low ? ' 2' : ' 1') : ''), r); if (!r) continue;
        if (what === 'flat' && r.n < 4) console.log('    ' + r.tr.join(' | ')); if (what === 'flat') check(r.n > 3 && r.hit >= r.n * LIMIT.hit, `${id} ${what}${low ? ' 2' : ' 1'}: its moves come to one standing still (${r.hit}/${r.n})`);
        if (what === 'high') check(r.n - r.hit <= Math.max(2, r.n * (1 - LIMIT.hit)), `${id} high: no blows from below that cannot reach (${r.n - r.hit}/${r.n} missed)`);
        if (what === 'wall' || what === 'high') check(r.first !== null && (30 - r.first) / r.all <= 8, `${id} ${what}: strikes again and again, does not only run about (${r.all} moves in 30 s, the first after ${r.first} s)`);
        check(r.blind <= Math.max(1, r.n * LIMIT.blind), `${id} ${what}: begins no move out of sight (${r.blind}/${r.n})`);
        check(r.jump <= 1, `${id} ${what}: goes on its legs (${r.jump} m in a step)`);
        check(r.idle <= LIMIT.idle, `${id} ${what}: does not stand about (${r.idle} s)`);
      }
    }
    check(!p.errs.length, 'no error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `HUNT LOGIC TEST FAILED (${fails.length})` : 'HUNT LOGIC TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
