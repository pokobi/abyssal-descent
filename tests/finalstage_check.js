'use strict';
// The last guardian's field (fieldgen.js F.finalArena, finalfloor.js, bosses6.js BS.terrain) with no page: its size and its way in, every pattern the
// floor falls in and how each slab shows it, one who falls, the four pillars (with their slab, broken by a body, up again, nobody on their
// tops), the colours of each difficulty, and the same told to another's page.
//   node tests/finalstage_check.js                       all of that
//   node tests/finalstage_check.js boss [id,id+id ...]   guardians fought on it SEC seconds each (60), id+id together; with no ids every
//                                                        one it can draw (FROM=k COUNT=n: n of them from the k-th)
const H = require('./headless/game.js'), G = H.G, P = H.P, GM = G.game, R = G.Run, BS = G.bosses, V3 = H.THREE.Vector3, A = G.BossAbyss, FF = G.FinalFloor, TR = BS.terrain;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
{ const v = V3.prototype; v.clampLength = v.clampLength || function (a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); };
  v.fromBufferAttribute = v.fromBufferAttribute || function (a, i) { return this.set(a.getX(i), a.getY(i), a.getZ(i)); }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; return ok; };
G.renderer = H.dummy(); G.LightPool.update = () => {}; G.fx.update = (dt) => { if (BS.active && BS.active.aby || BS.list && BS.list.length) A.frame(dt); }; // (the picture left out, what rides on it kept)
if (G.Arrival) G.Arrival.safe = G.Arrival.mine = () => false;
let seed = 7;
const hall = (ids, lv) => { BS.clear(); BS.setFor = () => ids.slice(); BS.forArea = () => ids[0]; R.set('extra', lv); return H.area(R.areas(), 'boss', 'halls', seed++, { diff: { id: 'extra', lv } }); };
const fight = () => { GM.bossEngaged = true; GM.areaCleared = false; }, run = (s, f) => { const dt = 1 / 60; for (let t = 0; t < s; t += dt) { GM.time += dt; if (f && f(t, dt) === false) return t; } return s; };

const step = (dt) => { try { GM.step(dt, 1); } catch (e) { if (!/at render /.test(e.stack)) throw e; } }; // (there is nothing to draw with)

if (process.argv[2] === 'boss') {
  const SEC = +process.env.SEC || 60, all = [...new Set(Object.keys(R.FIELD_BOSS).map(R.fixedBoss).filter(Boolean))].filter(A.can).sort();
  let L = process.argv[3] ? process.argv[3].split(',') : all.slice(+process.env.FROM || 0, (+process.env.FROM || 0) + (+process.env.COUNT || 99));
  for (const one of L) {
    const ids = one.split('+'), w = hall(ids, ids.length === 1 ? 1 : ids.length === 2 ? 6 : 11); H.errs.clear();
    P.dead = false; H.put(w.arenaCenter.x, 0, w.ledgeZ - 4); G.combat.damagePlayer = function () { r.hits++; return 0; };
    const r = { hits: 0, off: 0, low: 0, acts: new Set(), still: 0, far: 0, crush: 0, falls: 0, stuck: 0, threw: '' }, c0 = FF.crush; FF.crush = function (q, p, s) { const o = c0.apply(this, arguments); if (o && !s) r.crush++; return o; };
    const run0 = TR.run; TR.run = function () { const n = run0.apply(this, arguments); if (n) r.falls++; return n; };
    let last = [], n = 0, act = null, actT = 0, idle = 0;
    try {
      for (let t = 0; t < SEC + 8; t += 0.05) {
        P.hp = P.stats.maxHp; P.invulnT = 0; P.dead = false; GM.state = 'playing';
        if (t > 1 && Math.floor(t / 0.05) % 30 === 0) { const q = TR.nearestSafe(new V3(w.arenaCenter.x + Math.cos(t * 0.35) * 19, 0, w.arenaCenter.z + Math.sin(t * 0.35) * 19)); if (q && (Math.hypot(P.pos.x - q.cx, P.pos.z - q.cz) > 9 || P.pos.y < -0.5)) { P.pos.set(q.cx, 0.05, q.cz); P.vel.set(0, 0, 0); } }
        step(0.05); const B = BS.all().filter((b) => !b.dead); if (!B.length || t < 8) continue;
        if (t > 30 && B[0].hp / B[0].maxHp > 0.5) for (const b of B) b.hp = b.maxHp * 0.45;
        n++; B.forEach((b, i) => {
          if (b.act) r.acts.add(b.act.k); const k = b.act ? b.act.k : '-'; if (i === 0) { if (b.act && b.act === act) actT += 0.05; else { act = b.act; actT = 0; } r.stuck = Math.max(r.stuck, actT); idle = b.act ? 0 : idle + 0.05; r.still = Math.max(r.still, idle); }
          const q = TR.at(b.pos.x, b.pos.z); if (!q || !(q.state === 'up' || q.state === 'wait' || q.state === 'rise')) { r.off++; r.at = r.at || k; } if (b.pos.y < -0.5) r.low++;
          for (const p of w.posts) if (p.live && p.k >= 1 && b.root.position.y < 5 && Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < p.r + b.aby.rr * 0.5) r.far++;
          if (last[i]) { const d = Math.hypot(b.pos.x - last[i].x, b.pos.z - last[i].z); r.moved = (r.moved || 0) + d; } last[i] = b.pos.clone();
        });
      }
    } catch (e) { r.threw = e.stack.split('\n').slice(0, 4).join(' | '); }
    FF.crush = c0; TR.run = run0;
    const er = [...H.errs.keys()].filter((e) => !/visible|picture|domElement|'offset'|getComponent/.test(e));
    check(!r.threw && n > SEC * 15 && !r.off && !r.low && r.acts.size >= 2 && r.stuck < 25 && r.still < 15 && !r.far && r.falls >= 2, `${one}: ${n} looks, attacks ${r.acts.size}, longest ${r.stuck.toFixed(1)} s, longest wait ${r.still.toFixed(1)} s, walked ${(r.moved || 0).toFixed(0)} m, floor fell ${r.falls}x, pillars broken ${r.crush}, stood in one ${r.far}, over the void ${r.off}${r.at ? ' (' + r.at + ')' : ''}${r.threw ? ' THREW ' + r.threw.slice(0, 400) : ''}`);
    if (er.length) console.log('     said: ' + er.slice(0, 3).join(' || ').slice(0, 700));
  }
  console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
}

const ID = 'fb_halls'; let w = hall([ID], 1); const S = w.tiles[0].x1 - w.tiles[0].x0;
// ---- its size, its way in
{
  const a = w.tiles[0], z = w.tiles[48], side = z.x1 - a.x0; check(w.tiles.length === 49 && side >= 56 * 1.15 - 0.1 && side <= 56 * 1.2 + 0.1 && Math.abs(side - (z.z1 - a.z0)) < 0.01, `7 x 7 slabs, ${side.toFixed(1)} m a side`);
  check(a.x0 > 1 && z.x1 < w.W - 1 && a.z0 > 1 && Math.abs(z.z1 - w.ledgeZ) < 0.1 && w.ledgeZ < w.arenaD, 'inside its walls, against the ledge'); const mid = w.tiles[24]; check(Math.hypot(mid.cx - w.arenaCenter.x, mid.cz - w.arenaCenter.z) < 0.1, 'its middle the middle slab\'s');
  const no = []; for (const t of w.tiles) { const i = w.navIdx(t.cx, t.cz, 0); if (i < 0 || w.nb[i] || (w.reachMask && !w.reachMask[i])) no.push([t.i, t.j].join()); } check(!no.length, 'every slab walked to from the way in ' + no.join(' '));
  const split = []; for (let z2 = Math.ceil(a.z0); z2 < z.z1 - 1; z2++) for (let x = Math.ceil(a.x0); x < z.x1 - 1; x++) if (w.nf[z2 * w.Wn + x] === -Infinity) split.push(x + ',' + z2); check(!split.length, 'no cell of the walkers\' grid without a floor ' + split.slice(0, 6).join(' '));
  const held = w.tiles.filter((t) => !w.boxFree(t.cx - 0.5, 0.05, t.cz - 0.5, t.cx + 0.5, 2, t.cz + 0.5)); check(!held.length && w.boxFree(w.fallSpot.x - 0.5, 0.1, w.fallSpot.z - 0.5, w.fallSpot.x + 0.5, 2, w.fallSpot.z + 0.5), 'the middle of every slab clear'); check(G.Duel.ringR(w) < side / 2 - 2, `a duel's ring on it (${G.Duel.ringR(w).toFixed(1)} m)`);
  check(w.bossHome.z < a.z0 - 15, 'the far guardian across the void');
}
// ---- a slab gone is leapt over at a run
{
  const t = w.tiles[3 * 7 + 3], g = w.tiles[2 * 7 + 3], K = H.K, off = (q) => { q.state = 'down'; q.col.alive = false; }, on = (q) => { q.state = 'up'; q.col.alive = true; }; off(g);
  const go = (slide) => { let best = 0; for (let e = 0.1; e < 1.2; e += 0.1) { H.put(t.cx, 0, w.tiles[5 * 7 + 3].cz); P.yaw = 0; let over = false, sl = false; for (let i = 0; i < 300; i++) { K.down.clear(); K.down.add('forward'); P.sprintToggle = true;
    if (slide && !sl && P.pos.z < t.z0 + e + 2.2) { K.hit.add('crouch'); sl = true; } if (slide && sl && !over) K.down.add('crouch'); if (!over && P.pos.z < t.z0 + e) { K.hit.add('jump'); K.down.add('jump'); over = true; } H.frame(1 / 60); if (over && (P.grounded && P.pos.z < t.z0 - 1 || P.pos.y < -1)) break; }
    K.down.clear(); if (P.pos.y > -0.5 && P.pos.z < g.z0) best = Math.max(best, t.z0 - P.pos.z); } return best; };
  const a = go(false), b = go(true); check(b > S, `one slab gone is leapt at a slide (a slab ${S.toFixed(1)} m, lands ${b.toFixed(1)} m on; at a run ${a ? a.toFixed(1) + ' m' : 'it is not'})`); on(g);
}
// ---- the floor: every pattern, what it shows, and back again
{
  fight(); const WAS = [2.1, 1.9, 1.6, 1.4]; let least = 9, over = 0, back = 0, stays = 0, show = 0, n = 0;
  for (let ph = 1; ph <= 4; ph++) for (let k = 0; k < 12; k++) {
    TR.restoreAll(true); H.put(w.tiles[24].cx, 0, w.tiles[24].cz); const b = { phase: ph, _restoreQ: [] }, got = TR.runPhase(b); if (!got) continue; n++; const L = w.tiles.filter((t) => t.state === 'warn'), at = new Map(), f0 = new Map();
    run(20, (t, dt) => { for (const q of L) { const u = q.mesh.ffU.uFF.value; if (q.state === 'warn') { if (!(u.x >= (f0.get(q) || 0) - 1e-6)) show++; f0.set(q, u.x); } } TR.tick(b, dt); for (const q of L) if (q.state === 'fall' && !at.has(q)) { at.set(q, t); if (q.col.alive || (f0.get(q) || 0) < 0.95) stays++; } if (at.size === L.length && w.tiles.every((q) => q.state === 'up')) { back++; return false; } return true; });
    for (const t of at.values()) least = Math.min(least, t - WAS[ph - 1]); if (at.size !== L.length) over++;
  }
  check(n > 40 && !over && !stays && !show, `${n} falls of every kind: each slab filled to its middle as it went, none left to stand on (${over} ${stays} ${show})`); check(back === n, `all back each time (${back} of ${n})`); check(least >= -0.02, `warned no later than before (${least >= 0 ? '+' : ''}${least.toFixed(2)} s at least)`);
  TR.restoreAll(true); check(w.tiles.every((t) => { const u = t.mesh.ffU.uFF.value; return !u.x && !u.y && !u.z && t.mesh.position.y === -0.5; }), 'whole slabs show nothing');
  // (every slab at once: one who fell is given one; each comes back)
  const b = { phase: 1, _restoreQ: [] }; TR.collapse(w.tiles, 0.5); run(4, (t, dt) => TR.tick(b, dt)); const gone = w.tiles.every((t) => t.state === 'down'), p = TR.fallSpot(w, new V3(w.tiles[10].cx + 1, -24, w.tiles[10].cz)); check(gone && w.floorBelow(p.x, 0.5, p.z) === 0 && w.boxFree(p.x - 0.4, 0.05, p.z - 0.4, p.x + 0.4, 1.9, p.z + 0.4), 'all gone: one who falls is given a whole slab, and room on it');
  TR.restoreAll(false); run(6, (t, dt) => TR.tick(b, dt)); check(w.tiles.every((t) => t.state === 'up' && t.col.alive), 'all back after that'); let m = 0; for (const t of w.tiles) { const s = TR.fallSpot(w, new V3(t.cx + 2, -20, t.cz - 2)); if (w.floorBelow(s.x, 0.5, s.z) !== 0) m++; } check(!m, 'a fall anywhere comes back on a floor');
}
// ---- the pillars
{
  const L = w.posts, b = { phase: 1, _restoreQ: [] }; check(L.length === 4 && new Set(L.map((p) => p.tile)).size === 4 && L.every((p) => w.tiles.includes(p.tile) && p.x - p.r > p.tile.x0 && p.x + p.r < p.tile.x1 && p.z - p.r > p.tile.z0 && p.z + p.r < p.tile.z1), 'four, each within a slab of its own');
  const p = L[0], ray = (y) => w.raycast(new V3(p.x - 4, y, p.z), new V3(1, 0, 0), 8); check(!!ray(1.5) && !!ray(6) && !w.los(new V3(p.x - 3, 1.6, p.z), new V3(p.x + 3, 1.6, p.z)), 'shots and sight stop at it'); check(!ray(8) && w.lightSources.includes(p.light) && p.light.flame > 0, 'over it nothing stops a shot; it burns');
  // (nobody on its top: dropped on it from every side, left alone and pressing on)
  let up = 0; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, d = i % 3 * 0.55; H.put(p.x + Math.cos(a) * d, 9 + i % 4, p.z + Math.sin(a) * d); P.grounded = false; P.yaw = a; H.K.down.clear(); let on = 0; for (let k = 0; k < 360; k++) { if (i % 2) H.K.down.add('forward'); if (k % 20 === 0) { H.K.hit.add('jump'); H.K.down.add('jump'); }; H.frame(1 / 60); if (P.pos.y > 5.5 && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 2.2) on += 1 / 60; } up = Math.max(up, on); } H.K.down.clear(); check(up < 4, `nobody stays on its top (${up.toFixed(1)} s at most)`);
  TR.collapse([p.tile], 0.5); run(0.3, (t, dt) => TR.tick(b, dt)); const warned = p.live && p.cols[0].alive; run(1, (t, dt) => TR.tick(b, dt)); check(warned && !p.cols[0].alive && !p.cap.alive && !p.light.flame && !ray(1.5), 'it goes with its slab, its fire out'); TR.restore([p.tile], 0); run(0.95, (t, dt) => TR.tick(b, dt)); run(3, (t, dt) => TR.tick(b, dt)); check(p.tile.state === 'up' && p.cols[0].alive && p.cols[0].y1 === p.h && p.light.flame > 0 && !!ray(1.5), 'and back with it');
  const cell = w.navIdx(p.x, p.z, 0), nb = () => w.nb[Math.floor(p.z) * w.Wn + Math.floor(p.x)]; void cell; check(nb() === 1, 'what walks goes round it');
  H.put(w.tiles[24].cx, 0, w.tiles[24].cz); FF.touch(w, new V3(p.x + 2, 0, p.z), 1.5, 0); check(p.st === 'broken' && !ray(1.5) && nb() === 0 && w.posts.filter((q) => q.st === 'broken').length === 1, 'a guardian\'s body against it: broken, and the way open');
  H.put(p.x, 0, p.z); run(FF.BACK + 3, (t, dt) => TR.tick(b, dt)); const waits = p.st === 'broken'; H.put(w.tiles[24].cx, 0, w.tiles[24].cz); const gun = { pos: new V3(p.x + 1, 0, p.z) }; G.Engineer.list.push(gun); run(1, (t, dt) => TR.tick(b, dt)); const waits2 = p.st === 'broken'; G.Engineer.list.length = 0; let grew = 0, was = 0; const took = run(4, (t, dt) => { TR.tick(b, dt); if (p.st === 'rise') { if (p.cols[0].y1 < was) grew++; was = p.cols[0].y1; } return !(p.st === 'up'); }); check(waits && waits2 && !grew && took > 1.2 && took < 2 && p.cols[0].y1 === p.h && nb() === 1, `up again after ${FF.BACK} s and under nobody, no machine (${took.toFixed(1)} s to rise)`);
  FF.touch(w, new V3(p.x, 9, p.z), 3, 8.5); check(p.st === 'up', 'one that flies over it leaves it standing'); G.Duel.authority = false; FF.touch(w, p, 3, 0); check(p.st === 'up', 'a guest\'s page breaks none by itself'); G.Duel.authority = true;
}
// ---- the same on another's page: what the host tells, done there
{
  const mk = () => { const q = hall([ID], 6); fight(); return q; }, a = mk(), c = mk(), on = (q, f) => { G.world = q; return f(); }, b = { phase: 1, _restoreQ: [] }; on(a, () => FF.scan(a)); H.put(0, 40, 0);
  const tell = () => { const m = on(a, () => FF.scan(a)); G.Duel.authority = false; on(c, () => { if (m) FF.apply(c, JSON.parse(JSON.stringify(m))); }); G.Duel.authority = true; return m; }, alike = () => a.posts.every((p, i) => (p.st === 'broken') === (c.posts[i].st === 'broken') && p.live === c.posts[i].live), go = (s) => run(s, (t, dt) => { on(a, () => TR.update(dt)); tell(); G.Duel.authority = false; on(c, () => TR.update(dt)); G.Duel.authority = true; });
  on(a, () => FF.crush(a, a.posts[2])); const m = tell(); check(!!m && m.length === 1 && alike() && c.posts[2].st === 'broken', 'broken at the host\'s, broken here'); go(FF.BACK - 1); check(alike() && c.posts[2].st === 'broken', 'down as long there as here'); go(4); check(alike() && c.posts[2].st === 'up' && c.posts[2].k === 1, 'and up again as it is told'); on(a, () => { FF.crush(a, a.posts[0]); FF.crush(a, a.posts[3]); });
  const d = mk(); G.Duel.authority = false; on(d, () => FF.apply(d, FF.down(a).map((i) => [i, 0]), true)); G.Duel.authority = true; check(d.posts.every((p, i) => (p.st === 'broken') === (a.posts[i].st === 'broken')), 'one who comes in finds them as they stand'); on(d, () => TR.restoreAll(true)); check(d.posts.every((p) => p.st === 'up' && p.live), 'all whole for a bout between players');
}
// ---- the colours
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'finalfloor.js'), 'utf8'); check(!R.XT.some((x) => [x.col, x.col2, x.bg].some((c) => src.toLowerCase().includes(c.slice(1).toLowerCase()))), 'no colour of a difficulty written down twice');
  for (const lv of [1, 6, 11]) { w = hall([ID], lv); const L = R.look(), B = w.mats.biome, lit = w.posts.every((p) => p.light.color === w.posts[0].light.color); check(w.tier.col === L.col && w.tier.bg === L.bg && B.col === L.col && B.mood.c === L.bg && lit && w.biome === 'crimson', `${L.name}: stone, air, fires and the guardian's light from ${L.col}`); }
}
console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);
