'use strict';
// A foe's blow stops at a wall (js/enemies.js E.open, E.reaches, E.openAt; asked by the attacks there, in js/fieldfoes*.js, js/foemoves*.js and
// js/foeskill.js). Each of them, begun in the open at you standing still, the game's clock stepped by hand and nothing drawn:
//   open   nothing between: it catches you
//   wall   once it has begun, a thin wall higher than you comes up right before you: it does not
//   low    a step no higher than your knee there instead: it does
//   edge   you up on a ledge, a little in from its edge: it does
// Between the foe and you; for what bursts on the floor away from it, between that place and you. Then the table the pictures are cut by.
//   node tests/foewall_test.js [foe id | 'foe id move' ...] [--off]   (--off: as if no wall were asked about: every 'wall' should then fail)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9887;
const OFF = process.argv.includes('--off'), only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
// [foe, move, how far from it you stand, o]. o: at 'spot' (it bursts where you stood: you a step on from there, off m: clear of the turnkey's chains; full: with all its keys
// that far from the middle, m - nearer in where there is a wall, their chains come to you there, on your side of the thin wall), h (the ledge, m), back (a wall behind
// the foe, to leap from), turned (its back to you), over (it comes over any wall: a roof on it as well)
const LIST = [
  ['spider_normal', 'pounce', 2.4], ['hound_normal', 'lunge', 2.4], ['hound_normal', 'runbite', 6.5], ['skeleton_normal', 'slash', 1.7], ['skeleton_normal', 'stepthrust', 3.4],
  ['slime_normal', 'bounce', 3], ['slime_normal', 'burst', 1.8], ['bat_normal', 'swoop', 6], ['core_volt', 'wave', 2.6], ['wraith_normal', 'pass', 6], ['mushroom_normal', 'shed', 1.8],
  ['beetle_normal', 'charge', 6], ['beetle_normal', 'bite', 1.6], ['golem_normal', 'stomp', 2.6], ['brute_normal', 'slam', 2.4], ['brute_normal', 'sweep', 2], ['mantis_normal', 'dashslash', 5],
  ['mantis_normal', 'crescent', 10], ['mimic_trap', 'bounce', 3], ['mimic_trap', 'tongue', 7],
  ['ff_smith', 'flame', 5, { h: 1.1 }], ['ff_smith', 'cask', 11, { at: 'spot' }], ['ff_cloudguard', 'gust', 8, { h: 1.1 }], ['ff_cloudguard', 'stonefall', 6, { at: 'spot' }],
  ['ff_rover', 'surge', 6], ['ff_lineman', 'shockgrab', 2, { h: 1 }], ['ff_miner', 'pickstrike', 4, { h: 1 }], ['ff_miner', 'blast', 9, { at: 'spot' }],
  ['ff_voidray', 'sting', 4], ['ff_voidray', 'shadowpass', 8, { over: true }], ['ff_hookwraith', 'whirl', 3], ['ff_slag', 'slagslam', 2.6], ['ff_slag', 'spatter', 8, { at: 'spot' }],
  ['ff_bonecrawler', 'leap', 6, { back: 1.4 }], ['ff_bonecrawler', 'crawl', 7], ['ff_crow', 'peck', 3], ['ff_dog', 'bite', 1.8], ['ff_ghoul', 'rake', 2.1], ['ff_robber', 'dirt', 3],
  ['ff_robber', 'lantern', 8, { at: 'spot' }], ['ff_leech', 'slime', 7, { at: 'spot' }], ['ff_stoker', 'ladle', 8, { at: 'spot' }], ['ff_stoker', 'cinders', 2.4], ['ff_turnkey', 'keythrust', 1.9],
  ['ff_turnkey', 'lock', 7, { at: 'spot', off: 0.8, full: 2.95 }], ['ff_vulture', 'divebomb', 7, { at: 'spot' }], ['ff_scarecrow', 'reap', 2.4], ['ff_drowned', 'grab', 2.2], ['ff_rimewraith', 'frostrun', 6],
  ['ff_pikeman', 'lancecharge', 6, { h: 1 }], ['ff_pikeman', 'thrusts', 2.6], ['ff_prisoner', 'sweep', 2], ['ff_prisoner', 'ball', 6, { at: 'spot' }], ['ff_orebeetle', 'oreroll', 7],
  ['ff_orebeetle', 'oreshed', 2.8, { at: 'spot' }], ['ff_icewarden', 'fists', 2.2, { h: 0.2 }], ['ff_knight', 'shieldpush', 2.6], ['ff_knight', 'wheel', 2.6, { turned: true }], ['ff_rockwarden', 'rollrock', 9], ['ff_jailer', 'shove', 1.35],
  ['ff_yeti', 'snowball', 8, { at: 'spot' }], ['ff_yeti', 'swipe', 1.8], ['ff_yeti', 'shove', 5, { h: 0.2 }], ['ff_icehawk', 'stoop', 7, { at: 'spot' }], ['ff_icehawk', 'quills', 8, { at: 'spot' }],
  ['ff_lost', 'clutch', 1.6], ['ff_lost', 'topple', 4], ['ff_wiring', 'floorarc', 6], ['ff_wiring', 'lash', 2],
  ['ff_netman', 'net', 7], ['ff_netman', 'thrust', 2.6], ['ff_netman', 'sweep', 2.1], ['ff_lion', 'pounce', 6, { at: 'spot' }], ['ff_lion', 'claw', 1.9],
  ['ff_treant', 'bough', 1.6], ['ff_treant', 'fell', 1.8], ['ff_treant', 'limb', 7], ['ff_orbspider', 'fang', 1.3], ['ff_orbspider', 'venom', 6],
  ['ff_drone', 'burst', 6], ['ff_drone', 'strafe', 6], ['ff_bouncer', 'hammer', 1.8], ['ff_bouncer', 'pound', 1.8], ['ff_bouncer', 'rush', 5],
  ['ff_bookswarm', 'ram', 6], ['ff_bookswarm', 'pages', 6], ['ff_bookswarm', 'rain', 5, { over: true }], ['ff_scribe', 'inkthrow', 6], ['ff_scribe', 'penlash', 1.8], ['ff_scribe', 'inkline', 6],
  ['ff_spacesuit', 'tool', 7], ['ff_spacesuit', 'ring', 8], ['ff_spacesuit', 'gas', 2.5], ['ff_parasite', 'leap', 5], ['ff_parasite', 'slam', 1.4], ['ff_parasite', 'spines', 6],
  ['ff_mannequin', 'chop', 1.7], ['ff_mannequin', 'hug', 3.6], ['ff_guard', 'taser', 7], ['ff_guard', 'baton', 1.8],
  ['ff_sporeman', 'rake', 1.6], ['ff_sporeman', 'puff', 6], ['ff_sporeman', 'run', 6], ['ff_toad', 'tongue', 6], ['ff_toad', 'pounce', 5, { at: 'spot' }], ['ff_toad', 'bite', 1.6],
  ['ff_halfman', 'reach', 5], ['ff_halfman', 'sweep', 2.2], ['ff_halfman', 'slam', 4], ['ff_block', 'roll', 4.5], ['ff_block', 'drop', 5, { at: 'spot' }], ['ff_block', 'blocks', 7],
  ['ff_windrider', 'glide', 9], ['ff_windrider', 'throw', 8, { at: 'spot' }], ['ff_windrider', 'flap', 2.6], ['ff_scrapdoll', 'tiles', 7], ['ff_scrapdoll', 'slam', 2.1], ['ff_scrapdoll', 'whirl', 2.4],
  ['ff_rigger', 'rivets', 7], ['ff_rigger', 'hook', 2.2], ['ff_welder', 'shower', 3], ['ff_welder', 'cut', 6],
];

function setup(off) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), GM = G.game, P = G.player, MV = G.FoeMoves, H = MV.H, E = G.enemies, C = G.combat;
  window.requestAnimationFrame = () => 0; G.renderer.render = () => {}; G.renderer.compile = () => {};
  GM.dev = { god: true, speed: 1 };
  if (G.FieldFoes && G.FieldFoes.MALL) G.FieldFoes.MALL.SEE.self = () => false;   // (a マネキン moves only while it is not looked at: nffoes_mall.js)
  if (off) E.open = E.openAt = E.reaches = () => true;
  const FT = (window.FT = {}), step = (n) => { for (let i = 0; i < n; i++) { GM.step(1 / 60, 1); if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } } };
  // an open flat place, L long the way of an axis (the walls are boxes), and some room about it
  // (level all the way, to 5 cm: from a dip in the ground a foe finds the low step a higher one)
  const level = (p, d, l) => { for (let t = 0; t <= l; t += 0.5) if (Math.abs(G.world.floorBelow(p.x + d.x * t, p.y + 0.6, p.z + d.z * t) - p.y) > 0.05 || !E.airOk(p.x + d.x * t, p.z + d.z * t)) return Math.max(0, t - 0.5); return l; };   // (and where one on the wing may be)
  const wide = (p, d, L) => { let l = L; for (const s of [-1.6, 0, 1.6]) l = Math.min(l, H.run(V(p.x - d.z * s, p.y, p.z + d.x * s), d, L)); return level(p, d, l); };
  let Q = null;
  const place = (L) => {
    if (Q && Q.l >= L) return Q; const w = G.world; let best = null;
    for (let i = 0; i < 900; i++) {
      const p = w.randomOpenCell(GM.arng, (x, z, k) => !w.reachMask || w.reachMask[k]); if (!p) continue;
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const d = V(x, 0, z), l = wide(V(p.x, p.y, p.z), d, 17); if (!best || l > best.l) best = { p: V(p.x, p.y, p.z), d, l }; }
      if (best.l >= 16.9) break;
    }
    return (Q = best);
  };
  let built = [], hits = 0, foe = null;
  const box = (c, d, half, wide2, y0, y1) => built.push(G.world.addCollider(c.x - (d.x ? half : wide2), y0, c.z - (d.z ? half : wide2), c.x + (d.x ? half : wide2), y1, c.z + (d.z ? half : wide2)));
  const dp = C.damagePlayer; C.damagePlayer = function (n, i) { if (i && i.attacker === foe && foe && !i.tick) hits++; return dp.apply(this, arguments); };
  const clean = () => { for (const c of built) G.world.removeCollider(c); built = []; E.clear(); G.fx.clearTelegraphs(); C.projectiles.length = 0; for (const z of C.zones || []) z.t = 0; GM.objective = null; GM.waves = null; P.dead = false; P.hp = P.stats.maxHp; P.vel.set(0, 0, 0); P.pullT = P.dragT = 0; };
  // what stands between a (on the floor) and you, you at p the way d of it
  const between = (kind, p, d, o) => {
    const y = Q.p.y;
    if (kind === 'wall' && o.over) box(p.clone().addScaledVector(d, 0.92), d, 1.5, 1.5, y + 1.95, y + 2.1); // (close over you: what glides over it is never within it)
    if (kind === 'wall') box(p.clone().addScaledVector(d, -0.5), d, 0.08, 1.5, y - 0.5, y + 2.7);
    else if (kind === 'low') box(p.clone().addScaledVector(d, -0.5), d, 0.08, 1.5, y - 0.5, y + 0.45);
    else if (kind === 'edge') { const h = o.h || 0.4; box(p.clone().addScaledVector(d, 0.6), d, 0.95, 1.5, y - 0.5, y + h); p.y = y + h; }
  };
  FT.go = (id, move, D, kind, o, n) => {
    const r = { begun: false, hit: 0, errs: [], d: 0 }; clean(); const q = place(D + 3), d = q.d; r.l = q.l;
    const def = G.ENEMY_BY_ID[id]; if (!def) return Object.assign(r, { errs: ['no such foe'] });
    try {
      const at = q.p.clone().addScaledVector(d, 1.8), e = E.spawn(def, 9, at.clone(), { noLoot: true, packChild: true }); foe = e; hits = 0;
      e.state = 'chase'; e.stateT = 0; e.aware = true; e.atkCd = 9; if (e.flyer) e.pos.y += 2; if (o.back) box(at.clone().addScaledVector(d, -o.back), d, 0.1, 1.5, q.p.y - 0.5, q.p.y + 3);
      const stand = V(), face = (s) => { e.yaw = Math.atan2(d.x * s, d.z * s); }, put = () => { stand.copy(at).addScaledVector(d, D); stand.y = q.p.y; P.pos.copy(stand); P.vel.set(0, 0, 0); };
      for (let i = 0; i < 20; i++) { put(); e.pos.x = at.x; e.pos.z = at.z; e.vel.set(0, e.vel.y, 0); face(1); step(1); }
      const s = e._mv; if (!s) return Object.assign(r, { errs: ['no moves on it'] });
      e.atkCd = 0; s.seen = 99; s.near = 0; s.force = move;
      for (let i = 0; i < 900 && s.force; i++) { put(); e.pos.x = at.x; e.pos.z = at.z; e.atkCd = 0; face(o.turned ? -1 : 1); step(1); }
      if (s.force) return r; r.begun = true;
      step(4); let p = stand.clone();
      // (a wall about the place we know of, not one of ours, had them nearer in: the same again somewhere else)
      if (o.full) { const A = e.attackState || {}; if (!A.p || A.p.some((q) => Math.hypot(q.x - A.c.x, q.z - A.c.z) < o.full)) { if ((n = n || 0) > 11) return Object.assign(r, { errs: ['no place with room for its keys'] }); Q = null; return FT.go(id, move, D, kind, o, n + 1); } }
      if (o.at === 'spot') { const A = e.attackState || {}, c = A.c || (A.L && A.L[0]) || (A.spots && A.spots[0]) || stand; p = V(c.x, q.p.y, c.z).addScaledVector(d, o.off || 1.05); }
      between(kind, p, d, o); hits = 0;
      for (let i = 0; i < 60 * 7; i++) { P.pos.copy(p); P.vel.set(0, 0, 0); P.pullT = P.dragT = 0; if (!e.alive) break; e.atkCd = Math.max(e.atkCd, 1); step(1); if (!e.attackState && !s.i) break; }
      r.hit = hits; r.d = +Math.hypot(e.pos.x - p.x, e.pos.z - p.z).toFixed(2);
    } catch (er) { r.errs.push(String(er.stack || er).slice(0, 260)); }
    foe = null; clean(); return r;
  };
  // the dead lineman's discharge, and the skills foes borrow
  FT.zap = (kind) => {
    clean(); const q = place(8), d = q.d, at = q.p.clone().addScaledVector(d, 3), p = at.clone().addScaledVector(d, 1.7); const r = { begun: true, errs: [] };
    try {
      const e = E.spawn(G.ENEMY_BY_ID.ff_lineman, 9, at.clone(), { noLoot: true, packChild: true }); foe = e; e.state = 'chase'; e.atkCd = 1e9; P.pos.copy(p); step(3); e.pos.x = at.x; e.pos.z = at.z; between(kind, p, d, { h: 1 });
      hits = 0; for (let i = 0; i < 6 && e.alive; i++) { C.damageEnemy(e, e.maxHp * 4 + (e.shield || 0), { src: 'bullet', proc: true, noBuffs: true, silent: true, pos: e.centerPos(), armorPierce: true }); P.pos.copy(p); step(1); }
      for (let i = 0; i < 240; i++) { P.pos.copy(p); P.vel.set(0, 0, 0); step(1); } r.hit = hits;
    } catch (er) { r.errs.push(String(er.stack || er).slice(0, 260)); }
    foe = null; clean(); return r;
  };
  FT.sweep = (id, kind) => {
    clean(); const q = place(10), d = q.d, S = G.FoeSkill.SK[id], a = q.p.clone().addScaledVector(d, 1), rush = S.a === 'rush', r = { begun: true, errs: [] };
    // (a rush goes by you, you a little to its side with the wall along its way; what breaks along the floor comes at you)
    const n = V(-d.z, 0, d.x), p = rush ? a.clone().addScaledVector(d, 4).addScaledVector(n, S.hw + 0.1) : a.clone().addScaledVector(d, 5);
    try {
      const e = E.spawn(G.ENEMY_BY_ID.skeleton_normal, 9, a.clone(), { noLoot: true, packChild: true }); foe = e; e.state = 'chase'; e.atkCd = 1e9; P.pos.copy(p); between(kind, p, rush ? n : d, {}); hits = 0;
      G.FoeSkill.pend.push({ e, id, spec: { s: 'sweep', a: [a.x, a.y, a.z], d: [d.x, d.z], len: 8, hw: S.hw, sp: S.sp, dmg: 5, knock: 0, src: 'aoe', lane: rush ? 0 : 1 } });
      for (let i = 0; i < 60; i++) { P.pos.copy(p); P.vel.set(0, 0, 0); e.atkCd = 1e9; step(1); } r.hit = hits;
    } catch (er) { r.errs.push(String(er.stack || er).slice(0, 260)); }
    foe = null; clean(); return r;
  };
  // the pictures' table: a wall 2 m off one way, nothing the others
  FT.table = () => {
    clean(); const q = place(10), c = q.p.clone().addScaledVector(q.d, 4); box(c.clone().addScaledVector(q.d, 2.08), q.d, 0.08, 1.5, q.p.y - 0.5, q.p.y + 2.7);
    const a = Math.atan2(q.d.z, q.d.x), r = 3.4, all = G.fx.wallsAt(c, 1.1, r), fan = G.fx.wallsAt(c, 1.1, r, a, 0.42), o = { to: all.at(a), back: all.at(a + Math.PI), mid: fan.at(a), side: fan.at(a + 0.4) };
    let err = ''; try { G.vfx.nova(c, r, 0.2, { style: 'emp', dome: false, walls: 1.1 }); G.vfx.fan(c, q.d, r, 0.42, 0.2, { walls: 1.1 }); step(60); } catch (er) { err = String(er.stack || er).slice(0, 260); }
    clean(); return Object.assign(o, { r, err });
  };
  return JSON.stringify([place(17).l]);
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = []; let n = 0;
  const check = (ok, what) => { if (!ok) { console.log('FAIL ' + what); fails.push(what); } else console.log('ok   ' + what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await p.running(undefined, 120000);
    await p.eval("(async () => { G.Run._f0 = G.Run._f0 || G.Run.field; G.Run.field = () => 'battlefield'; G.enemies.clear(); G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(3, 'combat'); return 1; })()");
    await sleep(500); await p.running(undefined, 120000); console.log('flat way ' + await p.eval(`(${setup})(${OFF})`));
    const KINDS = [['open', true], ['wall', false], ['low', true], ['edge', true]];
    const one = async (name, call) => {
      const got = [], bad = [];
      for (const [k, want] of KINDS) { const r = JSON.parse(await p.eval(`JSON.stringify(${call(k)})`)); got.push(`${k} ${r.begun ? r.hit : 'not begun'}${r.d ? '@' + r.d : ''}`); if (r.errs.length) bad.push(r.errs[0]); if (!r.begun || (r.hit > 0) !== want) bad.push(k); }
      n++; check(!bad.length, `${name}: ${got.join(', ')}${bad.length ? '  << ' + bad.join(' / ') : ''}`);
    };
    const mine = (t) => !only.length || only.some((a) => t === a || t.startsWith(a + ' '));
    for (const [id, move, D, o] of LIST) if (mine(id + ' ' + move)) await one(id + ' ' + move, (k) => `FT.go('${id}', '${move}', ${D}, '${k}', ${JSON.stringify(o || {})})`);
    if (mine('ff_lineman zap')) await one('ff_lineman, dead: its discharge', (k) => `FT.zap('${k}')`);
    for (const id of ['dash', 'spikes', 'shockwave']) if (mine('skill ' + id)) await one('a foe with the skill ' + id, (k) => `FT.sweep('${id}', '${k}')`);
    if (!only.length) { const t = JSON.parse(await p.eval('JSON.stringify(FT.table())')); check(Math.abs(t.to - 2.1) < 0.12 && Math.abs(t.mid - 2.1) < 0.12 && t.back > t.r && t.side < 2.6 && !t.err, 'the pictures are cut at the wall and nowhere else ' + JSON.stringify(t)); }
    check(n > 0, `${n} blows tried`); check(!p.errs.length, 'no page error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `FOEWALL TEST FAILED (${fails.length})` : 'FOEWALL TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
