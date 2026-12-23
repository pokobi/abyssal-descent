'use strict';
// The things on the ground in a shared game (js/itemphys.js, js/coop/sync.js 'gd' / 'gw'): each screen reckons their way itself from the
// same start; whoever let one go, or stirred it last, tells where it came to rest. Two pages, one machine:
//  - twenty things let go by the two: at rest on both within 10 cm of each other, lying the same way;
//  - one taken up in the air by the other is gone from both, and is that one's;
//  - one stirred by the other (a shot), and a blast, move it on both, to the same place; the drops of healing too.
//   COOP_PORT=9927 node tests/coop/itemphys_coop_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9927;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=40&jit=20', room = 'P' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]);
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    await both("G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } }, 30); 1");
    await h.eval('for (const e of G.enemies.list) e.update = function () {}; 1');
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const still = (pg) => pg.until('G.Inv.ground.every((x) => !x.b.awake && !x.goal && !x.ease && !x.b.lost)', 20000).catch(() => {});
    const where = (pg) => J(pg, 'const o = {}; for (const x of G.Inv.ground) o[x.gid] = [x.b.x, x.b.y, x.b.z, x.b.qx, x.b.qy, x.b.qz, x.b.qw, x.n]; return o;');
    // (how far apart the two screens have them, and how differently they lie)
    const apart = async () => { await Promise.all([still(h), still(g)]); await sleep(600); const a = await where(h), b = await where(g), ks = Object.keys(a); let d = 0, t = 0, miss = Math.abs(ks.length - Object.keys(b).length); for (const k of ks) { const x = a[k], y = b[k]; if (!y) { miss++; continue; } d = Math.max(d, Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])); t = Math.max(t, 1 - Math.abs(x[3] * y[3] + x[4] * y[4] + x[5] * y[5] + x[6] * y[6])); } return { n: ks.length, d, t, miss }; };
    // ---- twenty things, by the two of them
    const some = (k) => `(() => { const P = G.player, IV = G.Inv, L = [IV.make('gun', G.WEAPONS[${k} + 2].id, 1), IV.make('melee', G.MELEE[${k} + 3].id, 1), IV.makeArmor(G.ARMOR[${k} * 3].id), IV.make('item', G.ITEMS[${k}].id, 1), IV.make('valuable', G.VALUABLES[${k}].id, 1)]; L.forEach((it, i) => { P.yaw = i * 1.25 + ${k}; if (i % 2) IV.dropToGround(it, P.pos.clone().add(new THREE.Vector3(0, 0.4, 0))); else IV.toss(it); }); return L.length; })()`;
    for (const k of [0, 1]) { await h.eval(some(k)); await g.eval(some(k + 2)); await sleep(500); }
    const mid = [await h.eval('G.Inv.ground.length'), await g.eval('G.Inv.ground.length')];
    const a1 = await apart();
    check(mid[0] === 20 && mid[1] === 20 && a1.n === 20 && !a1.miss && a1.d < 0.1 && a1.t < 0.01, `twenty things lie at the same places on both screens (at most ${(a1.d * 100).toFixed(2)} cm apart, ${a1.t.toFixed(5)} of a turn)`);
    // ---- in the air, the other takes it
    await both('G.player.bag.items = []; G.Inv.changed(G.player.bag); 1');
    const vid = await h.eval('G.VALUABLES.slice().sort((x, y) => x.size[0] * x.size[1] - y.size[0] * y.size[1])[0].id');
    const gid = await h.eval(`(() => { const P = G.player; P.pitch = 1.2; const x = G.Inv.toss(G.Inv.make('valuable', '${vid}', 1)); P.pitch = 0; return x.gid; })()`);
    await g.until(`G.Inv.ground.some((x) => x.gid === ${gid})`, 3000).catch(() => {});
    const air = await g.eval(`(() => { const x = G.Inv.ground.find((o) => o.gid === ${gid}); if (!x) return 'none'; const w = x.b.awake; G.Inv.pickUp(x); return w; })()`);
    await sleep(700);
    const left = [await h.eval(`G.Inv.ground.some((x) => x.gid === ${gid})`), await g.eval(`G.Inv.ground.some((x) => x.gid === ${gid})`)], got = await g.eval(`G.player.bag.items.filter((x) => x.id === '${vid}').length`), hg = await h.eval(`G.player.bag.items.filter((x) => x.id === '${vid}').length`);
    check(air === true && !left[0] && !left[1] && got === 1 && hg === 0, `one let go by the host, taken in the air by the guest: gone from both, the guest's (${air}, ${left}, ${got}, ${hg})`);
    // ---- stirred by the other
    const before = await where(h);
    const n = await g.eval(`(() => { let n = 0; for (const x of G.Inv.ground.slice(0, 8)) { const o = new THREE.Vector3(x.b.x + 2, x.b.y + 2, x.b.z + 1), d = new THREE.Vector3(x.b.x, x.b.y, x.b.z).sub(o), l = d.length(); G.ItemPhys.shot(o, d.normalize(), l + 0.02); n += x.b.awake ? 1 : 0; } return n; })()`);
    await sleep(500); const a2 = await apart(), after = await where(h); let moved = 0; for (const k in before) if (after[k] && Math.hypot(after[k][0] - before[k][0], after[k][2] - before[k][2]) > 0.02) moved++;
    check(n >= 8 && moved >= 6 && !a2.miss && a2.d < 0.1 && a2.t < 0.01, `shots of the guest stir ${n}: ${moved} moved on the host's screen too, at the same places (${(a2.d * 100).toFixed(2)} cm)`);
    await h.eval(`(() => { const x = G.Inv.ground[0].b; G.combat.explode(new THREE.Vector3(x.x + 0.6, x.y + 0.2, x.z), 5, 1, { src: 'grenade', noFx: true }); return 1; })()`);
    const up = await h.eval('G.Inv.ground.filter((x) => x.b.awake).length'); await sleep(500); const a3 = await apart();
    check(up > 3 && !a3.miss && a3.d < 0.1 && a3.t < 0.01, `a blast of the host throws ${up}: at the same places on both (${(a3.d * 100).toFixed(2)} cm)`);
    // (both at once: the one reckoning goes, the same on both)
    await both(`(() => { for (const x of G.Inv.ground.slice(0, 6)) G.ItemPhys.stir(x, G.Coop.id ? 1.5 : -1.5, 2.5, 0, 1, 1, 1); return 1; })()`); await sleep(500);
    const a4 = await apart(); check(!a4.miss && a4.d < 0.1, `stirred by both at the same moment: still at the same places (${(a4.d * 100).toFixed(2)} cm)`);
    // ---- drops of healing
    await both('G.player.hp = G.player.stats.maxHp; 1');
    await h.eval('(() => { const P = G.player; const f = P.forward(); for (let i = 0; i < 3; i++) G.game.healDrops(3, P.pos.clone().add(new THREE.Vector3(f.x * 2, 1, f.z * 2))); return 1; })()'); await sleep(1500);
    // (each page at its own pace: until all of them lie, on both)
    await Promise.all([h, g].map((pg) => pg.until("(() => { const l = G.combat.pickups.filter((p) => p.kind === 'orb'); return l.length === 6 && l.every((p) => p.rest); })()", 30000).catch(() => {})));
    const orbs = (pg) => J(pg, "return G.combat.pickups.filter((p) => p.kind === 'orb').map((p) => [p.nid, p.m.position.x, p.m.position.z, !!p.rest]).sort((a, b) => (a[0] < b[0] ? -1 : 1));");
    const oa = await orbs(h), ob = await orbs(g); let od = 0; oa.forEach((x, i) => { if (ob[i]) od = Math.max(od, Math.hypot(x[1] - ob[i][1], x[2] - ob[i][2])); });
    check(oa.length === 6 && oa.length === ob.length && od < 0.1 && oa.every((x) => x[3]) && ob.every((x) => x[3]), `drops of healing: ${oa.length} at the same places (${(od * 100).toFixed(2)} cm, ${JSON.stringify([oa, ob].map((l) => l.map((x) => (x[3] ? 1 : 0)).join('')))})`);
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).join(' | '));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
