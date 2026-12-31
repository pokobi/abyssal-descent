'use strict';
// A team-mate's grenade with 近接信管 on this screen (js/coop/fxsync.js PJ: what goes along with a shot) with no page: the picture of it ends
// by the foe it passes, where the real one goes off, and strikes nothing.
//   node tests/prox_check.js
const fs = require('fs'), path = require('path'), H = require('./headless/game.js'), G = H.G, P = H.P, C = G.combat, V = (x, y, z) => new H.THREE.Vector3(x, y, z);
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const PJ = JSON.parse(fs.readFileSync(path.join(__dirname, '../js/coop/fxsync.js'), 'utf8').match(/const PJ = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  P.cls = 'soldier'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  G.enemies.list.length = 0; const def = (Array.isArray(G.ENEMIES) ? G.ENEMIES : Object.values(G.ENEMIES)).find((d) => d.id === 'hound_normal');
  const at = P.pos.clone(), e = G.enemies.spawn(def, 1, at.clone(), {}); e.maxHp = e.hp = 1e6; e.pos.copy(at); G.world.los = () => true; G.world.raycast = () => null;
  const c = e.centerPos().clone(); G.enemies.inRadius = (p, r) => (e.centerPos().distanceTo(p) < r + e.radius ? [e] : []); // (none are told of without a page: headless/game.js)
  const real = { kind: 'grenade', grav: 0, life: 3, radius: 0.12, explode: 4, prox: 2 };
  const fly = (owner, info, keys) => {
    const o = { owner, dmg: 10, info, pos: c.clone().add(V(1.6, 0, 8)), vel: V(0, 0, -16) }; for (const k of keys) if (real[k] !== undefined) o[k] = real[k];
    let blast = null; const ex = C.explode; C.explode = (p, r, d, i) => { blast = i; };
    C.projectiles.length = 0; const p = C.spawnProjectile(o); let t = 0; while (C.projectiles.includes(p) && t < 2.5) { t += 1 / 60; G.game.time += 1 / 60; C.update(1 / 60); }
    C.explode = ex; return { t, z: p.pos.z - c.z, blast };
  };
  const a = fly('player', { src: 'explosion' }, Object.keys(real)), b = fly('remote', { src: 'explosion', remoteViz: true }, PJ);
  check(a.t < 0.8 && Math.abs(a.z) < 1, `the real one goes off beside the foe: ${a.t.toFixed(2)} s, ${a.z.toFixed(2)} m past it`);
  check(Math.abs(a.t - b.t) < 0.04 && Math.abs(a.z - b.z) < 0.5, `the picture ends there too: ${b.t.toFixed(2)} s, ${b.z.toFixed(2)} m`);
  check(!!b.blast && b.blast.remoteViz === true, 'its blast is marked a picture\'s: nothing is struck by it');
} catch (e) { console.log('FAIL', e.stack); bad++; }
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
