'use strict';
// Foes that cannot see you (you are unseen) do not face where you really are (enemies.js update: the facing while blind).
// A walker, a ranged foe and a flyer stand round you: seen, they face you; unseen, they look the way they wander and about them where
// they stop, and strike nobody; seen again, they face you again.
//   node tests/seek_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;

const PAGE = `
window.T = {
  foes: [],
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); T.foes = []; },
  // the longest clear way from where you stand, and foes of three kinds a little down it and to its sides
  setup() {
    const P = G.player, GM = G.game; GM.areaCleared = false; GM.state = 'playing'; GM.dev = { speed: 1 };
    T.clean(); P.invulnT = 1e9; P.hp = P.stats.maxHp;
    const o = P.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); let best = -1, by = 0;
    for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8, h = G.world.raycast(o, new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)), 40), t = h ? h.t : 40; if (t > best) { best = t; by = y; } }
    P.yaw = by; P.pitch = 0;
    const f = new THREE.Vector3(-Math.sin(by), 0, -Math.cos(by)), side = new THREE.Vector3(-f.z, 0, f.x);
    const ranged = G.ENEMIES.find((d) => d.ai === 'ranged' && !d.special && !d.fly && !d.boss), fly = G.ENEMIES.find((d) => d.fly && !d.special && !d.boss);
    const want = [[G.ENEMY_BY_ID.brute_normal, 6, -2], [G.ENEMY_BY_ID.skeleton_normal || G.ENEMY_BY_ID.brute_normal, 7, 2], [ranged, 8, 0], [fly, 6, 3]];
    for (const [d, dz, dx] of want) {
      if (!d) continue;
      const e = G.enemies.spawn(d, 3, P.pos.clone().addScaledVector(f, Math.min(dz, Math.max(3, best - 1.5))).addScaledVector(side, dx), { noSplit: true });
      e.maxHp = e.hp = 1e7; e.aware = true; T.foes.push(e);
    }
    return { room: best, kinds: T.foes.map((e) => e.def.id) };
  },
  unseen(on) { const P = G.player; P.devMods = on ? { invis: 1 } : {}; P.recalc(); return P.stats.invis; },
  // how far each foe's facing is from the line to you (deg)
  off() { const P = G.player; return T.foes.map((e) => Math.abs(G.U.wrapAngle(Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z) - e.yaw)) * 180 / Math.PI); },
  // sec of play, sampled every 0.1 s: for each foe the share of samples it faced you within deg, and how much you were hurt
  watch(sec, deg) {
    const P = G.player, n = Math.round(sec / 0.1), hit = T.foes.map(() => 0), far = T.foes.map(() => 0);
    let hurt = 0; const dp = G.combat.damagePlayer; G.combat.damagePlayer = function () { hurt++; };
    try {
      for (let i = 0; i < n; i++) {
        G.game.step(0.02, 5);
        // (kept round you: a foe that wandered off behind a wall would say nothing)
        T.off().forEach((a, k) => { if (a < deg) hit[k]++; });
        T.foes.forEach((e, k) => { if (e.pos.distanceTo(P.pos) > 30) far[k]++; });
      }
    } finally { G.combat.damagePlayer = dp; }
    return { share: hit.map((h) => Math.round(100 * h / n)), hurt, far, state: T.foes.map((e) => (e.attackState ? 'atk' : e.state)) };
  },
};
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval(PAGE);

    const s = await J(p, 'return T.setup();');
    check(s.kinds.length >= 3, `foes of three kinds stand round you (${s.kinds.join(', ')}; ${Math.round(s.room)} m of room)`);

    // ---- seen: they face you
    await J(p, 'T.unseen(false); return T.watch(2, 25);');
    const a = await J(p, 'return T.watch(2, 25);');
    check(a.share.every((v) => v >= 60), `seen: every foe faces you most of the time (${a.share.join('% / ')}%)`);

    // ---- unseen: none of them keeps facing you, none strikes
    const inv = await J(p, 'return T.unseen(true);');
    check(inv > 0, `you are unseen (stats.invis ${inv})`);
    await J(p, 'return T.watch(2, 25);'); // (a blow already begun is let finish)
    const b = await J(p, 'return T.watch(8, 25);');
    check(b.share.every((v) => v <= 45), `unseen: no foe keeps facing where you are (${b.share.join('% / ')}% of the time within 25°; ${b.state.join(', ')})`);
    check(b.share.reduce((x, y) => x + y, 0) / b.share.length <= 30, `unseen: on the whole they look elsewhere (${Math.round(b.share.reduce((x, y) => x + y, 0) / b.share.length)}% on average)`);
    check(b.hurt === 0, `unseen: nobody strikes you (${b.hurt})`);
    // (they look about: the facing of a foe changes over the stretch)
    const y0 = await J(p, 'return T.foes.map((e) => e.yaw);');
    await J(p, 'return T.watch(3, 25);');
    const y1 = await J(p, 'return T.foes.map((e) => e.yaw);');
    check(y0.some((v, i) => Math.abs(v - y1[i]) > 0.3), 'unseen: they turn to look about');

    // ---- seen again: they face you again
    await J(p, 'T.unseen(false); return T.watch(2.5, 25);');
    const c = await J(p, 'return T.watch(2, 25);');
    check(c.share.filter((v) => v >= 60).length >= c.share.length - 1, `seen again: they face you again (${c.share.join('% / ')}%)`);

    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nSEEK TEST FAILED (${fails.length})` : '\nSEEK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
