'use strict';
// 絨毯爆撃 (ult_bandolier: ultimates.js, its own block at the end; its arms: castanim_ults.js u_bandolier; co-op: coop/core.js ub,
// coop/body.js bandolierArms). The ultimate's key: n grenades (8) drawn from the bandolier and thrown out in a fan of 70 degrees ahead.
//   - their kinds: the ones carried, in turn from the one picked (重力子・ダイナマイト at most 2 each); none carried: 手榴弾 only
//   - what is carried is not spent
//   - they leave the hands as the arms are flung apart (0.79 .. 0.91 s into the motion), not at once
//   - each as strong as the same one thrown by hand (combat.js C.scale of its damage), by the ultimate's power (A.ultPower)
//   - their fuses: a little longer from left to right, so they go off one after another
//   - 満載の弾帯 (x_more): 4 more; 短い導火線 (x_short): sooner, half the time between them
//   - the cooldown (120 s) starts on the cast; the table: an epic ultimate; its two branches are there
//   node tests/bandolier_test.js            (COOP_PORT: the port)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9863;

// ---- in the page: a level open place, the hooks (kept on window.__ub) ----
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
  let open = null;
  for (let tries = 0; tries < 1500 && !open; tries++) {
    const c = w.randomOpenCell({ next: Math.random }, () => true); if (!c) continue;
    if (w.raycast(V(c.x, c.y + 1.2, c.z), V(0, 1, 0), 40)) continue;
    for (let a = 0; a < 8 && !open; a++) {
      const yaw = a * Math.PI / 4, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      if (!w.raycast(V(c.x, c.y + 1.0, c.z), V(fx, 0, fz), 34) && !w.raycast(V(c.x, c.y + 0.4, c.z), V(fx, 0, fz), 34) && flat(c, fx, fz, -1, 22)) open = { x: c.x, y: c.y, z: c.z, yaw };
    }
  }
  if (!open) return JSON.stringify({ err: 'no open place for the tries' });
  const u = window.__ub = { open, dt, thrown: [], blasts: [] };
  const sp0 = C.spawnProjectile; C.spawnProjectile = function (o) { const r = sp0.apply(this, arguments); if (o && o.owner === 'player' && o.info && o.info.grenade && !o.info.isCluster) u.thrown.push({ t: GM.time, kind: (o.look || '').replace('gl_', ''), vel: o.vel.clone(), fuse: o.fuse, dmg: o.dmg, pos: o.pos.clone(), vis: !!(r && r.vis) }); return r; };
  const ex0 = C.explode; C.explode = function (pos, r, dmg, info) { if (info && info.grenade && !info.isCluster) u.blasts.push({ t: GM.time }); return ex0.apply(this, arguments); };
  u.frame = (press) => { I.keys = {}; I.mouse = [false, false, false, false, false]; for (const c of press || []) { I.keys[c] = true; I.pressed[c] = true; } GM.step(dt, 1); };
  u.frames = (n) => { for (let i = 0; i < n; i++) u.frame(); };
  u.secs = (s) => u.frames(Math.round(s / dt));
  u.put = () => {
    GM.state = 'playing'; if (A.clearUltAuras) A.clearUltAuras(); C.clear();
    if (P.temps && P.temps.clear) P.temps.clear(); P.recalc();
    P.pos.set(open.x, open.y + 0.01, open.z); P.vel.set(0, 0, 0); P.yaw = open.yaw; P.pitch = 0; P.grounded = true; P.crouching = false; P.sprinting = false;
    P.meleeMode = false; W.equip(true); W.switchT = 0; W.adsT = 0;
    u.thrown.length = 0; u.blasts.length = 0; u.frames(8);
  };
  // carry exactly these grenades (id: n), the first one picked
  u.carry = (o) => {
    for (const id of Object.keys(P.grenades)) while (P.itemCount(id) > 0 && P.takeItem(id));
    for (const [id, n] of Object.entries(o)) for (let i = 0; i < n; i++) P.addItem ? P.addItem(id) : G.Inv.add(P, 'item', id);
    const ks = Object.keys(o); if (ks.length) P.grenadeSel = ks[0];
    return JSON.stringify(P.grenades);
  };
  u.slot = (id) => { const s = A.makeSlot(id); s.cd = 0; P.skills[0] = s; return s; };
  u.mods = (o) => { for (const k of ['x_more', 'x_short']) { const b = 'sk_ult_bandolier_' + k; if (o[k]) P.buffs.set(b, 1); else P.buffs.delete(b); } P._skm = null; P.recalc(); };
  // the angle of a throw off the way faced (deg, + to the right)
  u.ang = (v) => { const f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), r = V(-f.z, 0, f.x), h = V(v.x, 0, v.z).normalize(); return +(Math.atan2(h.dot(r), h.dot(f)) * 180 / Math.PI).toFixed(1); };
  return JSON.stringify({ open: !!open });
}

function cast() {
  const u = window.__ub, GM = G.game, P = G.player, A = G.abilities, C = G.combat, CA = G.CastAnim, R = {};
  const s = u.slot('ult_bandolier');
  // carried: 2 frag, 1 cryo, 3 gravity (the gravity one picked: at most 2 of it)
  u.put(); u.mods({});
  R.carry0 = u.carry({ g_hole: 3, g_frag: 2, g_cryo: 1 });
  const t0 = GM.time;
  u.frame(['KeyQ']); u.frame(); // (it goes off as the key comes up)
  R.cd = s.cd; R.motion = CA && CA.current() ? CA.current().id : null;
  u.secs(0.6); R.early = u.thrown.length;
  u.secs(0.6);
  R.n = u.thrown.length;
  R.relT = u.thrown.map((x) => +(x.t - t0).toFixed(2));
  R.kinds = u.thrown.map((x) => x.kind);
  R.angs = u.thrown.map((x) => u.ang(x.vel)).sort((a, b) => a - b);
  R.byAng = u.thrown.slice().sort((a, b) => u.ang(a.vel) - u.ang(b.vel)).map((x) => +x.fuse.toFixed(2));
  R.dmgOk = u.thrown.every((x) => Math.abs(x.dmg - C.scale(G.ITEM_BY_ID[x.kind].data.dmg) * A.ultPower(s)) < 0.01);
  R.vis = u.thrown.filter((x) => x.vis).length;
  R.carry1 = JSON.stringify(P.grenades);
  u.secs(3.5);
  R.blasts = u.blasts.length; R.blastSpan = u.blasts.length > 1 ? +(u.blasts[u.blasts.length - 1].t - u.blasts[0].t).toFixed(2) : 0;
  // none carried: 8 frag
  s.cd = 0; u.put(); u.carry({});
  u.frame(['KeyQ']); u.secs(1.2);
  R.none = u.thrown.map((x) => x.kind);
  // 満載の弾帯 + 短い導火線
  s.cd = 0; u.put(); u.mods({ x_more: 1, x_short: 1 }); u.carry({ g_frag: 1 });
  u.frame(['KeyQ']); u.secs(1.2);
  R.more = u.thrown.length; R.moreFuse = u.thrown.slice().sort((a, b) => u.ang(a.vel) - u.ang(b.vel)).map((x) => +x.fuse.toFixed(2));
  R.moreAngs = u.thrown.map((x) => u.ang(x.vel)).sort((a, b) => a - b);
  u.mods({}); u.secs(4);
  return JSON.stringify(R);
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    // co-op: the throw is sent (core.js) and drawn on the others' bodies (body.js); the grenades go across as any thrown by hand
    const core = fs.readFileSync(path.join(ROOT, 'js/coop/core.js'), 'utf8'), body = fs.readFileSync(path.join(ROOT, 'js/coop/body.js'), 'utf8');
    ok(/ub: [^\n]{0,200}P\.ubT/.test(core) && /rp\.ub = m\.ub/.test(core) && /bandolierArms\(/.test(body), 'co-op: the throw is sent and drawn on the others\' bodies');

    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(400);
    await p.running();
    const T = JSON.parse(await p.eval(`JSON.stringify((() => {
      const s = G.SKILL_BY_ID.ult_bandolier, B = G.Classes.BY.grenadier, br = (G.BUFFS || []).filter((b) => b.skill === 'ult_bandolier').map((b) => b.id);
      return { row: s ? { r: s.rarity, cd: s.cd, ult: !!s.ult, n: s.p.n, icon: s.icon !== '💣' } : null, cls: B ? B.ult : null, br };
    })())`));
    ok(T.row && T.row.ult && T.row.r === 'epic' && T.row.cd === 120 && T.row.n === 8, '絨毯爆撃: an epic ultimate of 120 s, 8 grenades: ' + JSON.stringify(T.row));
    ok(T.row && T.row.icon, 'its own drawn icon');
    ok(T.br.includes('sk_ult_bandolier_x_more') && T.br.includes('sk_ult_bandolier_x_short'), 'its branches: ' + T.br.join(', '));
    if (T.cls) ok(T.cls === 'ult_satchel' && await p.eval("G.Meta.kindList('grenadier').some((k) => k.id === 'ult_bandolier' && !k.base)"), `擲弾兵's first ultimate is another (${T.cls}), this one had at 功績`);
    else console.log('     (no 擲弾兵 in the classes\' table yet: its ultimate not checked)');
    await p.eval("(() => { G.Run.field = () => 'dusk'; G.game.seed = 4242; G.game.area = 1; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(2, 'combat'); })(); 1");
    await p.until("G.world && G.world.field === 'dusk' && G.game.state === 'playing' && !G.game.transitioning", 40000).catch(() => {});
    await sleep(1500);
    const S = JSON.parse(await p.eval('(' + prep.toString() + ')()'));
    if (S.err) { ok(false, S.err); throw new Error(S.err); }
    const R = JSON.parse(await p.eval('(' + cast.toString() + ')()'));
    console.log('     ' + JSON.stringify(R));
    ok(R.cd > 100, `the cooldown starts on the cast (${R.cd && R.cd.toFixed(1)} s)`);
    ok(R.motion === 'ult_bandolier', `the arms' motion plays (${R.motion})`);
    ok(R.early === 0, 'nothing thrown before the arms are flung apart');
    ok(R.n === 8, `8 thrown (${R.n})`);
    ok(R.relT.length && Math.min(...R.relT) >= 0.75 && Math.max(...R.relT) <= 1.0 && Math.max(...R.relT) - Math.min(...R.relT) >= 0.08, `they leave the hands one after another as the arms are flung (${R.relT.join(', ')} s)`);
    const span = R.angs.length ? R.angs[R.angs.length - 1] - R.angs[0] : 0;
    ok(span > 60 && span < 80 && Math.abs(R.angs[0] + R.angs[R.angs.length - 1]) < 8, `in a fan of about 70 degrees ahead (${R.angs.join(', ')})`);
    const cnt = (a, k) => a.filter((x) => x === k).length;
    ok(cnt(R.kinds, 'g_hole') === 2 && cnt(R.kinds, 'g_frag') >= 2 && cnt(R.kinds, 'g_cryo') >= 1 && R.kinds.every((k) => ['g_hole', 'g_frag', 'g_cryo'].includes(k)), `the kinds carried in turn, the gravity one at most twice (${R.kinds.join(', ')})`);
    ok(R.carry1 === R.carry0, `nothing carried is spent (${R.carry0} -> ${R.carry1})`);
    ok(R.dmgOk, 'each as strong as one thrown by hand, by the ultimate\'s power');
    ok(R.byAng.every((f, i) => i === 0 || f > R.byAng[i - 1]), `the fuses longer from left to right (${R.byAng.join(', ')})`);
    ok(R.blasts >= 6 && R.blastSpan >= 0.6, `they go off one after another (${R.blasts} blasts over ${R.blastSpan} s)`);
    ok(R.none.length === 8 && R.none.every((k) => k === 'g_frag'), `none carried: 手榴弾 (${R.none.join(', ')})`);
    ok(R.more === 12, `満載の弾帯: 12 (${R.more})`);
    const span2 = R.moreAngs.length ? R.moreAngs[R.moreAngs.length - 1] - R.moreAngs[0] : 0;
    ok(span2 > 60 && span2 < 80, `still a fan of about 70 degrees (${span2.toFixed(1)})`);
    ok(R.moreFuse.length && R.moreFuse[0] < R.byAng[0] - 0.2 && (R.moreFuse[R.moreFuse.length - 1] - R.moreFuse[0]) < (R.byAng[R.byAng.length - 1] - R.byAng[0]) * 0.6, `短い導火線: sooner and closer together (${R.moreFuse.join(', ')})`);
    console.log(`     drawn from the hand: ${R.vis} of ${R.n} (none when the arms' view is not drawn, as here)`);
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? `\nBANDOLIER TEST FAILED (${fails})` : '\nBANDOLIER TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
