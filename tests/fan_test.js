'use strict';
// 弾幕 (overdrive, abilities.js A.FAN, weapons.js W.fanOf / W.fanRounds): while it lasts every round of a shot has rounds out to its
// sides, each a part of its damage, none of them taken from the magazine.
//   1  the table: 弾幕 6 s, its words; its upgrades 厚い弾幕 (x_rate) / 強装弾 (x_dmg) / 全弾リロード / 突撃 at their rarities
//   2  bare (not cast): no rounds to the sides
//   3  cast: no fire rate, no endless ammo; one round each side at 6 degrees (left and right of the view), each 40% of the shot;
//      the magazine one less a shot; the status screen's row 40%
//   4  強装弾: 60% (the row too); 厚い弾幕: two each side, 6 and 12 degrees; both
//   5  a shotgun: every pellet has its two; a crossbow: two more bolts, 40% each
//   6  after 6 s: none again
//   7  measured, for the report: rounds to the sides that hit one foe straight ahead at 5, 15 and 30 m (aimed down the sights), for
//      a rifle, a shotgun and a sniper rifle, bare / 厚い弾幕 / 強装弾 / both
//   node tests/fan_test.js            (COOP_PORT: the port)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9840;

function prep() {
  const GM = G.game, P = G.player, W = G.weapons, I = G.input, A = G.abilities, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  G.enemies.clear(); GM.objective = null; GM.waves = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 };
  G.renderer.render = () => {}; G.renderer.compile = () => {};
  const w = G.world, dt = 1 / 60;
  const flat = (c, fx, fz, d0, d1) => {
    for (let d = d0; d <= d1; d += 0.5) {
      const x = c.x + fx * d, z = c.z + fz * d, g = w.groundAt(V(x, c.y + 0.3, z), 0.35, 0.8);
      if (!(Math.abs(g - c.y) < 0.03) || !w.boxFree(x - 0.45, c.y + 0.05, z - 0.45, x + 0.45, c.y + 2.2, z + 0.45)) return false;
    }
    return true;
  };
  // open: 32 m of level floor ahead, nothing in the way for 40 m
  let open = null;
  for (let tries = 0; tries < 3000 && !open; tries++) {
    const c = w.randomOpenCell({ next: Math.random }, () => true); if (!c) continue;
    for (let a = 0; a < 8 && !open; a++) {
      const yaw = a * Math.PI / 4, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      if (!w.raycast(V(c.x, c.y + 1.0, c.z), V(fx, 0, fz), 40) && !w.raycast(V(c.x, c.y + 1.6, c.z), V(fx, 0, fz), 40) && flat(c, fx, fz, -1, 32)) open = { x: c.x, y: c.y, z: c.z, yaw };
    }
  }
  if (!open) return JSON.stringify({ err: 'no open place for the tries' });
  let holds = { keys: {}, mouse: [false, false, false, false, false] };
  const u = window.__uf = { open, dt, inFan: 0, traces: [], hits: [], projs: [] };
  // every round traced: was it one of 弾幕's, its damage, its way
  const tr0 = W.traceShot; W.traceShot = function (wp, s, o, dir, muzzle, pellets, depth) { if (!depth) u.traces.push({ fan: !!s.fan, dmg: s.dmg, d: dir.clone() }); return tr0.apply(this, arguments); };
  const fr0 = W.fanRounds; W.fanRounds = function () { u.inFan++; try { return fr0.apply(this, arguments); } finally { u.inFan--; } };
  const de0 = C.damageEnemy; C.damageEnemy = function (e, amt, info) { if (info && info.src === 'bullet' && !info.proc) u.hits.push({ fan: u.inFan > 0, e }); return de0.apply(this, arguments); };
  const sp0 = C.spawnProjectile; C.spawnProjectile = function (o) { if (o && o.owner === 'player') u.projs.push({ fan: u.inFan > 0, dmg: o.dmg }); return sp0.apply(this, arguments); };
  u.frame = () => { I.keys = Object.assign({}, holds.keys); I.mouse = holds.mouse.slice(); GM.step(dt, 1); };
  u.frames = (n) => { for (let i = 0; i < n; i++) u.frame(); };
  u.secs = (s) => u.frames(Math.round(s / dt));
  u.aug = (keys) => {
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    for (const key of keys || []) { const id = `sk_overdrive_${key}`; if (!G.BUFF_BY_ID[id]) throw new Error('no upgrade ' + id); P.buffs.set(id, 1); }
    P.recalc(); P._skm = null;
  };
  // stood at the open place with gun id in hand (down the sights when ads), nothing about
  u.put = (gun, ads) => {
    holds = { keys: {}, mouse: [false, false, ads ? true : false, false, false] }; I.keys = {}; I.mouse = [false, false, false, false, false];
    GM.state = 'playing'; C.clear();
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    if (P.temps && P.temps.clear) P.temps.clear(); P.recalc(); P._skm = null;
    P.pos.set(open.x, open.y + 0.01, open.z); P.vel.set(0, 0, 0); P.yaw = open.yaw; P.pitch = 0; P.grounded = true; P.crouching = false; P.sprinting = false;
    P.weapons[0] = W.make(gun); P.wIdx = 0; P.meleeMode = false; W.equip(true); W.switchT = 0; W.anim.throwT = 0;
    const g = P.weapon; g.reloading = false; g.reloadT = 0; g.mag = W.stats(g).mag; g.magAcc = 0;
    u.frames(ads ? 40 : 8);
  };
  u.cast = () => { const s = A.makeSlot('overdrive'); s.cd = 0; P.skills[1] = s; const ok = A.castNow(s); u.frames(2); return { ok, sk: s }; };
  // a foe (it does not move or die) d m straight ahead; the view on its middle
  u.foe = (d) => {
    const f = V(-Math.sin(open.yaw), 0, -Math.cos(open.yaw));
    const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 5, P.pos.clone(), { noSplit: true });
    e.maxHp = e.hp = 1e9; e.shield = e.maxShield = 0; e.update = () => {}; e.state = 'chase';
    e.pos.set(open.x, open.y, open.z).addScaledVector(f, d);
    const g = w.floorBelow(e.pos.x, e.pos.y + 1, e.pos.z); if (g > -50) e.pos.y = g;
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true;
    const c = e.centerPos(), o = G.camera.position;
    P.pitch = Math.atan2(c.y - o.y, Math.hypot(c.x - o.x, c.z - o.z));
    u.frames(2);
    return e;
  };
  // n shots, each with the spread of a string of fire let go; the magazine kept from running out
  u.fire = (n) => {
    const g = P.weapon, out = { mag: [] };
    for (let i = 0; i < n; i++) {
      g.bloom = 0; if (g.mag < 2) g.mag = W.stats(g).mag;
      const m0 = g.mag; W.shoot(g, W.stats(g)); out.mag.push(m0 - g.mag);
      u.frames(3);
    }
    return out;
  };
  u.clearLog = () => { u.traces.length = 0; u.hits.length = 0; u.projs.length = 0; };
  return JSON.stringify({ open: !!open });
}

function checks() {
  const u = window.__uf, P = G.player, A = G.abilities, W = G.weapons, R = {};
  const deg = (a, b) => { const up = new THREE.Vector3(Math.sin(P.yaw) * Math.sin(P.pitch), Math.cos(P.pitch), Math.cos(P.yaw) * Math.sin(P.pitch)); const c = new THREE.Vector3().crossVectors(a, b).dot(up); return +(Math.sign(c) * a.angleTo(b) * 180 / Math.PI).toFixed(2); };
  // one shot: the rounds traced, main first and its rounds to the sides after it
  const one = () => {
    u.clearLog(); const f = u.fire(1); const t = u.traces.slice(), main = t.filter((x) => !x.fan), fan = t.filter((x) => x.fan);
    const per = main.length ? fan.length / main.length : 0;
    // the angles of the first main round's own
    const m0 = t.findIndex((x) => !x.fan), mine = []; for (let i = m0 + 1; i < t.length && t[i].fan; i++) mine.push(deg(t[m0].d, t[i].d));
    return { main: main.length, fan: fan.length, per, k: fan.length && main.length ? +(fan[0].dmg / main[0].dmg).toFixed(3) : null, ang: mine.sort((a, b) => a - b), mag: f.mag[0] };
  };
  // 1: the table
  const sk = G.SKILLS.find((s) => s.id === 'overdrive');
  R.def = { dur: sk.p.dur, desc: sk.desc, rar: sk.rarity, cd: sk.cd, price: sk.price };
  R.augs = G.SKILL_AUGS.filter((b) => b.skill === 'overdrive').map((b) => b.id.slice('sk_overdrive_'.length) + ':' + b.name + ':' + b.rarity + ':' + b.desc);
  // 2: bare
  u.aug([]); u.put('a_ranger'); u.foe(10);
  const rate0 = P.stats.fireRate || 0;
  R.bare = one();
  // 3: cast
  const c = u.cast();
  R.cast = { ok: c.ok, temp: !!P.temps.get('overdrive'), dur: P.temps.get('overdrive') && +P.temps.get('overdrive').max.toFixed(2), rate: +((P.stats.fireRate || 0) - rate0).toFixed(3), inf: P.stats.infAmmo || 0, fanN: P.stats.fanN, fanK: P.stats.fanK, motion: G.CastAnim && G.CastAnim.current() ? G.CastAnim.current().id : null };
  R.std = one();
  const row = (s) => { const r = A.effInfo(s); return r && r[0] ? [r[0][0], +r[0][1].toFixed(1), +r[0][2].toFixed(1)] : null; };
  R.row = row(c.sk);
  R.rowLv = (() => { const s = A.makeSlot('overdrive'); s.lv = 5; return row(s); })();
  // 4: the upgrades
  const withAug = (keys) => { u.aug(keys); u.put('a_ranger'); u.foe(10); const cc = u.cast(); const r = one(); r.row = row(cc.sk); return r; };
  R.up = withAug(['x_dmg']); R.thick = withAug(['x_rate']); R.both = withAug(['x_rate', 'x_dmg']);
  // 5: a shotgun, a crossbow
  u.aug([]); u.put('g_breacher'); u.foe(8); u.cast(); R.sg = one(); R.sgPellets = W.stats(P.weapon).pellets;
  u.aug([]); u.put('c_hunter'); u.foe(8); u.cast(); u.clearLog(); u.fire(1);
  R.xb = { main: u.projs.filter((x) => !x.fan).length, fan: u.projs.filter((x) => x.fan).length, k: u.projs.length > 1 ? +(u.projs.find((x) => x.fan).dmg / u.projs.find((x) => !x.fan).dmg).toFixed(3) : null };
  // 6: after its time
  u.aug([]); u.put('a_ranger'); u.foe(10); u.cast(); u.secs(6.2);
  R.after = Object.assign(one(), { temp: !!P.temps.get('overdrive') });
  // 7: measured hits on one foe straight ahead (down the sights)
  const SH = { a_ranger: 30, g_breacher: 12, n_scout: 12 }, SETS = { bare: [], thick: ['x_rate'], up: ['x_dmg'], both: ['x_rate', 'x_dmg'] };
  R.meas = {};
  for (const gun in SH) for (const set in SETS) for (const d of [5, 15, 30]) {
    u.aug(SETS[set]); u.put(gun, true); const e = u.foe(d); u.cast(); u.clearLog();
    const f = u.fire(SH[gun]);
    const mainHit = u.hits.filter((h) => !h.fan && h.e === e).length, fanHit = u.hits.filter((h) => h.fan && h.e === e).length, fanAll = u.traces.filter((t) => t.fan).length;
    R.meas[`${gun}/${set}/${d}`] = { shots: SH[gun], fanRounds: fanAll, fanHit, perShot: +(fanHit / SH[gun]).toFixed(2), mainHit, mag: f.mag.every((x) => x === 1), ads: +W.adsT.toFixed(2) };
  }
  u.aug([]); u.put('a_ranger');
  return JSON.stringify(R);
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  const near = (a, b, k) => a !== null && b !== null && a !== undefined && Math.abs(a - b) <= k;
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(400);
    await p.running();
    await p.eval("(() => { G.Run.field = () => 'dusk'; G.game.seed = 4242; G.game.area = 1; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(2, 'combat'); })(); 1");
    await p.until("G.world && G.world.field === 'dusk' && G.game.state === 'playing' && !G.game.transitioning", 40000).catch(() => {});
    await sleep(1500);
    const S = JSON.parse(await p.eval('(' + prep.toString() + ')()'));
    if (S.err) { ok(false, S.err); throw new Error(S.err); }
    const R = JSON.parse(await p.eval('(' + checks.toString() + ')()'));
    const meas = R.meas; delete R.meas;
    console.log('     ' + JSON.stringify(R));
    // 1
    ok(R.def.dur === 6 && R.def.rar === 'epic' && R.def.cd === 25 && R.def.price === 4300 && /6秒間/.test(R.def.desc) && /40%/.test(R.def.desc) && !/連射|無限/.test(R.def.desc), `弾幕: 6 s, epic, 25 s, 4300, its words (${R.def.desc})`);
    const has = (s) => R.augs.some((a) => a.startsWith(s));
    ok(has('x_rate:厚い弾幕（') && has('x_dmg:強装弾（') && has('x_reload:全弾リロード（') && has('oc_haste:突撃（') && ['x_rate', 'x_dmg', 'x_reload'].every((k) => R.augs.some((a) => a.startsWith(k + ':') && a.includes(':rare:'))) && R.augs.some((a) => a.startsWith('oc_haste:') && a.includes(':uncommon:')) && !R.augs.some((a) => /連射|過熱/.test(a)), `its upgrades: ${R.augs.filter((a) => /^(x_|oc_)/.test(a)).join(' / ')}`);
    // 2
    ok(R.bare.main === 1 && R.bare.fan === 0, `bare: no rounds to the sides (${JSON.stringify(R.bare)})`);
    // 3
    ok(R.cast.ok && R.cast.temp && R.cast.dur === 6 && R.cast.rate === 0 && R.cast.inf === 0, `cast: 6 s, no fire rate (+${R.cast.rate}), no endless ammo (${R.cast.inf})`);
    ok(R.cast.motion === 'overdrive', `its motion goes (${R.cast.motion})`);
    ok(R.std.fan === 2 && near(R.std.ang[0], -6, 0.05) && near(R.std.ang[1], 6, 0.05), `one each side, at ${R.std.ang.join(' / ')} degrees`);
    ok(near(R.std.k, 0.4, 0.001), `each ${R.std.k} of the shot`);
    ok(R.std.mag === 1, `the magazine one less a shot (${R.std.mag})`);
    ok(R.row && R.row[0] === '追加の弾のダメージ' && near(R.row[1], 40, 0.01) && near(R.row[2], 40, 0.01) && R.rowLv && near(R.rowLv[2], 60, 0.01), `the status row: ${JSON.stringify(R.row)}, Lv5 ${JSON.stringify(R.rowLv)}`);
    // 4
    ok(R.up.fan === 2 && near(R.up.k, 0.6, 0.001) && near(R.up.row[2], 60, 0.01), `強装弾: ${R.up.k} of the shot (row ${R.up.row[2]}%)`);
    ok(R.thick.fan === 4 && near(R.thick.k, 0.4, 0.001) && near(R.thick.ang[0], -12, 0.05) && near(R.thick.ang[1], -6, 0.05) && near(R.thick.ang[2], 6, 0.05) && near(R.thick.ang[3], 12, 0.05) && R.thick.mag === 1, `厚い弾幕: two each side at ${R.thick.ang.join(' / ')}, the magazine ${R.thick.mag} less`);
    ok(R.both.fan === 4 && near(R.both.k, 0.6, 0.001), `both: four at ${R.both.k}`);
    // 5
    ok(R.sg.main === R.sgPellets && R.sg.fan === 2 * R.sgPellets && near(R.sg.k, 0.4, 0.001) && R.sg.mag === 1, `a shotgun: ${R.sg.main} pellets, ${R.sg.fan} to the sides, ${R.sg.k} each, the magazine ${R.sg.mag} less`);
    ok(R.xb.main === 1 && R.xb.fan === 2 && near(R.xb.k, 0.4, 0.001), `a crossbow: ${R.xb.fan} more bolts, ${R.xb.k} each`);
    // 6
    ok(!R.after.temp && R.after.fan === 0, `after 6 s: none (${R.after.fan})`);
    // 7
    const tbl = {};
    for (const k in meas) { const [g, s, d] = k.split('/'); ((tbl[g] = tbl[g] || {})[s] = tbl[g][s] || {})[d] = meas[k].perShot; }
    console.log('     measured (rounds to the sides on the foe a shot; down the sights): ' + JSON.stringify(tbl));
    console.log('     raw: ' + JSON.stringify(meas));
    ok(Object.values(meas).every((m) => m.mag), 'measured: the magazine one less every shot');
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? `\nFAN TEST FAILED (${fails})` : '\nFAN TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
