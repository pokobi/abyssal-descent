'use strict';
// The rocket carbine (js/carbine.js, ARCH.carbine) with no page: five of it, their numbers beside the other guns' of their rarity; all of a
// round's damage to the foe it strikes and the same share to all within its blast, however near; a tall foe struck far from its middle; none to
// oneself; 八艘's leaps; that every table by a gun's kind has a row for it.
//   node tests/carbine_check.js
const fs = require('fs'), path = require('path'), H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, C = G.combat, V3 = H.THREE.Vector3;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.02), IDS = ['para_carbine', 'para_condor', 'para_napalm', 'para_raven', 'y_hasso'];
try {
  P.cls = 'soldier'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  const L = G.WEAPONS.filter((w) => w.arch === 'carbine'); check(L.length === 5 && IDS.every((id) => G.WEAPON_BY_ID[id]), `five of them: ${L.map((w) => w.name + ' ' + w.rarity)}`);
  const c = G.WEAPON_BY_ID.para_carbine; check(near(c.dmg, 65) && near(c.dmg * c.proj.rim, 40, 0.01) && c.rpm === 150 && c.mag === 8 && c.reload === 2 && c.proj.explode === 2, `the common one: ${c.dmg}, ${(c.dmg * c.proj.rim).toFixed(1)} within ${c.proj.explode} m, ${c.rpm / 60} a second, ${c.mag}, ${c.reload} s`);
  // (what one does in the long run, reloads and all, beside the launchers' and the median of all of its rarity)
  const dps = (w) => w.dmg * (w.pellets || 1) * w.mag / (w.mag / (w.rpm / 60) + w.reload), med = (l) => l.sort((a, b) => a - b)[l.length >> 1];
  for (const w of L) { const all = med(G.WEAPONS.filter((x) => x.rarity === w.rarity && x.mag && x.rpm).map(dps)), gl = G.WEAPONS.filter((x) => x.rarity === w.rarity && /^(gl|rocket)$/.test(x.arch)).map((x) => Math.round(dps(x))); console.log(`     ${w.name} ${Math.round(dps(w))} a second; median ${Math.round(all)}, launchers ${gl}`); check(dps(w) > all * 0.55 && dps(w) < all * 1.45, `${w.id} stands by the others of its rarity`); }

  G.enemies.list.length = 0; G.enemies.inRadius = (p, r) => G.enemies.list.filter((e) => e.alive && e.centerPos().distanceTo(p) < r + e.radius); C.blastReaches = C.openTo = () => true; G.world.los = () => true; G.world.raycast = () => null; if (G.world.rayBlocks) G.world.rayBlocks = () => null;
  P.stats.critChance = 0; P.stats.explosionRadius = 0; const hits = []; C.damageEnemy = (e, d, i) => { hits.push({ e, d, i: i || {} }); return d; }; const self = []; C.damagePlayer = (d) => { self.push(d); };
  const eye = P.eye ? P.eye() : P.pos.clone().add(new V3(0, 1.6, 0)), def = G.ENEMIES.find((d) => !d.boss && !d.fly && !d.undead), foes = [];
  const put = (x, z) => { const e = { alive: true, hp: 1e6, maxHp: 1e6, radius: 0.4, def, pos: new V3(eye.x + x, eye.y - 1, eye.z - z), affixes: [], status: {}, vel: new V3(), knock() {}, applyKnock() {}, id: foes.length }; e.centerPos = () => e.pos.clone().add(new V3(0, 1, 0)); e.hitList = []; G.enemies.list.push(e); foes.push(e); return e; };
  let made = null; const sp0 = C.spawnProjectile; C.spawnProjectile = (o) => { const p = sp0.call(C, o); made = p || o; shots.push(made); return p; }; const shots = [];
  const gun = (id) => { const w = W.make(id); P.weapons = [w]; P.wIdx = 0; P.meleeMode = false; P.recalc && P.recalc(); return w; }, fire = (w) => { shots.length = 0; hits.length = 0; W.fireProjectile(w, W.stats(w), eye.clone(), eye.clone(), new V3(0, 0, -1)); return shots[0]; };
  // (a round stopped by a foe, as stepProjectile stops it)
  const strike = (p, e, at) => { p.pos.copy(at || e.centerPos()); p.struck = e; C.explode(p.pos, p.explode, p.dmg, Object.assign({}, p.info, { struck: e })); if (p.onBlown) p.onBlown(p); };
  const src = fs.readFileSync(path.join(__dirname, '../js/combat.js'), 'utf8'); check(/p\.struck = e; detonate\(p\)/.test(src) && /info\.rim && p\.struck\) info\.struck = p\.struck/.test(src), 'a round tells its blast whom it struck');

  let w = gun('para_carbine'), p = fire(w); const a = put(0, 10), b = put(0.7, 10), d = put(1.9, 10), far = put(4, 10); check(p && p.kind === 'minirocket' && p.info.rim && !p.info.launcher, 'a small rocket is let go'); strike(p, a);
  const of = (e) => hits.filter((h) => h.e === e).reduce((s, h) => s + h.d, 0), full = of(a); check(full > 0 && hits.length === 3 && near(of(b) / full, 40 / 65) && near(of(d) / full, 40 / 65) && !of(far), `struck ${full.toFixed(1)}, near ${of(b).toFixed(1)}, at the edge ${of(d).toFixed(1)}, beyond ${of(far)}`);
  check(near(full, W.stats(w).dmg, 0.6), `all of it once, not twice (${full.toFixed(1)} of ${W.stats(w).dmg.toFixed(1)})`); check(!self.length, 'none of it to oneself');
  hits.length = 0; p = fire(w); C.explode(b.centerPos(), p.explode, p.dmg, Object.assign({}, p.info)); check(near(of(b) / full, 40 / 65), 'gone off on a wall: its share to all');
  hits.length = 0; p = fire(w); strike(p, a, a.centerPos().add(new V3(0, 5, 0))); check(near(of(a), full, 0.6), 'struck on the head of a tall one, it still takes all');

  // ---- the launchers as they were: full at the middle, half at the edge, whomever they struck; thrown by one's own
  { const rl = G.WEAPONS.find((x) => x.arch === 'rocket' && !x.trait) || G.WEAPONS.find((x) => x.arch === 'rocket'); G.enemies.list.length = 0; w = gun(rl.id); p = fire(w); const m = put(0, 10), n = put(p.explode / 2, 10); hits.length = 0; C.explode(m.centerPos(), p.explode, p.dmg, Object.assign({}, p.info)); check(p.kind === 'rocket' && !p.info.rim && p.info.launcher && !p.onBlown && of(m) > of(n) && of(n) > of(m) * 0.5, `a rocket launcher still wears off with distance (${of(m).toFixed(1)}, ${of(n).toFixed(1)} half way) and throws its own`); }
  check(G.Carbine.seen({ mag: 1 }) === 2 && G.Carbine.seen({ mag: 0 }) === 0 && [0.1, 0.6, 0.9].map((k) => G.Carbine.seen({ mag: 0, reloading: true, reloadT: 1 - k, reloadDur: 1 })).join() === '0,1,2', 'its rockets seen: none when dry, the new magazine, then the mouth');

  // ---- 八艘
  G.enemies.list.length = 0; const q = [put(0, 10), put(3, 12), put(-4, 14), put(2, 17), put(-1, 19)], ally = put(1, 10); ally.ally = true;
  w = gun('y_hasso'); p = fire(w); const D0 = p.dmg, way = []; let cur = q[0]; for (let i = 0; i < 8 && p; i++) { const n = shots.length; way.push([foes.indexOf(cur), +(p.dmg / D0).toFixed(2)]); strike(p, cur); const nx = shots[n]; if (!nx) break; check(nx.target && nx.target !== cur && !nx.target.ally && nx.hit.has(cur), `leaps on to another (${foes.indexOf(nx.target)})`); cur = nx.target; p = nx; }
  check(way.length === 4 && new Set(way.map((x) => x[0])).size === 4 && way.slice(1).every((x) => near(x[1], 0.6)), `three leaps, no foe twice, 60% each: ${JSON.stringify(way)}`);
  G.enemies.list.length = 0; const lone = put(0, 10); put(0, 30); p = fire(w); strike(p, lone); check(shots.length === 1, 'nobody within 12 m: no leap'); p = fire(w); p.struck = null; p.onBlown(p); check(shots.length === 1, 'on a wall: no leap');

  // ---- the tables a gun's kind stands in
  const T = { 'js/gfx.js': [/BT = \{[\s\S]*?\n    carbine:/, /\n    carbine: \{ y: [\d.]+, z0/, /STK\.carbine = /, /rkt: \{/], 'js/weapons.js': [/case 'carbine': putParts/, /carbine: \{ rear/, /carbine: RP\(/, /TRG = \{ carbine/], 'js/carbine.js': [/GN\.carbine/, /SHOT\.minirocket/], 'js/audio.js': [/\n    carbine: \{ fc/, /r4B\('carbine'/, /r4C\('carbine'/, /'carbine:in'/, /carbine: 'd'/, /'gl', 'carbine'/], 'js/icons.js': [/\n    carbine: \(f\)/, /carbine: \[\d/], 'js/enemies.js': [/carbine: 50/], 'js/groundlook.js': [/carbine: 4/], 'js/gunlook.js': [/carbine: 1/], 'js/gunlook_guns.js': [/L\.carbine/, /R\.carbine/], 'js/bounty.js': [/'carbine'/], 'js/nui.js': [/ロケットカービン: 'carbine'/], 'js/coop/vsbot.js': [/carbine: \[/, /minirocket/, /pj\.rim/], 'js/mythic_stage.js': [/y_hasso: \{/, /'hop'/] };
  for (const f in T) { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), no = T[f].filter((r) => !r.test(s)); check(!no.length, `${f}${no.length ? ' lacks ' + no : ''}`); }
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
