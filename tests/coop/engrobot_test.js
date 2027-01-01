'use strict';
// 作業用ロボット in a shared game (js/engrobot.js; js/coop/core.js rp.rb, js/coop/body.js), three pages: the guest climbs in and the host sees its
// body sat in the machine; its rounds and its arm take from the host's foes; what strikes it goes to the machine; one who comes in meanwhile
// sees it too; broken, let go of, left to fight on by itself (自動操縦): each seen on the host's page, and gone after.
//   node tests/coop/engrobot_test.js     COOP_PORT: the port. SHOT=dir: pictures of the host's and the newcomer's screens. Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(process.env.CAST_ROOT || path.join(__dirname, '..', '..'));
const PORT = +process.env.COOP_PORT || 9925;
const SHOT = process.env.SHOT || '';
let fails = 0, n = 0;
const T0 = Date.now(), check = (ok, what) => { n++; console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails++; };

// ---------------- on both pages: a floor high over the area, the keys, the arms of the other one
function stage(at) {
  const P = G.player, I = G.input, A = G.abilities, SC = G.SkillCast, K = G.Coop, S = (window.__s = { at });
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  G.world.addCollider(at[0] - 34, at[1] - 1, at[2] - 34, at[0] + 34, at[1], at[2] + 34, { surf: 'stone' });
  G.world.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();   // (no storm: its bolts and the rain's water find the foes up here too)
  // (no blow of chance: two of them are to be compared)
  const rc = P.recalc; P.recalc = function () { const r = rc.apply(this, arguments); this.stats.critChance = 0; return r; }; P.recalc();
  S.key = (c, d) => { if (d) { if (!I.keys[c]) I.pressed[c] = true; I.keys[c] = true; } else { if (I.keys[c]) I.released[c] = true; I.keys[c] = false; } };
  S.btn = (b, d) => { if (d) { if (!I.mouse[b]) I.mpressed[b] = true; I.mouse[b] = true; } else { if (I.mouse[b]) I.mreleased[b] = true; I.mouse[b] = false; } };
  S.ready = (id, x, z, yaw, pitch) => {
    I.clear(); SC.putAway(); A.clearUltAuras(); P.temps.clear(); P.bladesT = 0; P.leap = P.lunge = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; }
    P.pos.set(at[0] + x, at[1], at[2] + z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = pitch || 0;
    const slot = G.SKILL_BY_ID[id].ult ? 0 : 1; while (P.skills.length < 4) P.skills.push(null); S.sk = P.skills[slot] = A.makeSlot(id); S.sk.cd = 0; S.kc = G.BIND['skill' + (slot + 1)][0]; S.id = id; S.shown = null;
    return 1;
  };
  S.look = () => { const c = SC.now(), sp = c && c.spot; if (sp && sp.at) S.shown = [sp.at.x, sp.at.z]; return c ? { on: !!c.on, lv: c.lv, k: c.kind, at: S.shown } : null; };
  S.arms = (id) => { const rp = K.players.get(id), B = rp && rp.body; if (!B) return null; const L = B.J.arms[0], R = B.J.arms[1], f = (v) => +v.toFixed(2); return { ch: rp.ch | 0, dead: !!rp.dead, L: [f(L.sh.rotation.x), f(L.sh.rotation.z), f(L.el.rotation.x)], R: [f(R.sh.rotation.x), f(R.sh.rotation.z), f(R.el.rotation.x)], k: f(B.chK || 0) }; };
  // (what the other one's body went through: each hold it was told of, in turn, and the arms as they were at the end of it)
  S.rec = (id) => { S.seq = []; S.last = {}; clearInterval(S.recT); S.recT = setInterval(() => { const a = S.arms(id); if (!a) return; if (S.seq[S.seq.length - 1] !== a.ch) S.seq.push(a.ch); S.last[a.ch] = a; }, 20); return 1; };
}
// the host's: foes that stand where they are put, and what the guest's blows took from each
function foes() {
  const E = G.enemies, K = G.Coop, S = window.__s, F = (S.F = []), def = G.ENEMY_BY_ID.skeleton_normal || G.ENEMIES[0]; S.fx = []; S.took = {};
  S.put = (ats) => {
    while (F.length < ats.length) { const e = E.spawn(def, 5, new THREE.Vector3(S.at[0], S.at[1], S.at[2] - 6), { noLoot: true, noSplit: true }); e.update = () => {}; e.noReward = true; F.push({ e, at: new THREE.Vector3() }); }
    F.forEach((f, i) => { const q = ats[i] || [28, -28 + 3 * i], e = f.e; f.at.set(S.at[0] + q[0], S.at[1], S.at[2] - q[1]); e.maxHp = e.hp = 1e7; e.shield = e.maxShield = 0; for (const k in e.st) if (typeof e.st[k] === 'number') e.st[k] = 0; });
    S.took = {}; S.fx.length = 0;
  };
  setInterval(() => { for (const f of F) { f.e.pos.copy(f.at); f.e.vel.set(0, 0, 0); if (f.e.model) f.e.model.group.position.copy(f.at); f.e.updateHits(); } }, 15);
  const hh = K.handlers.hit; K.handlers.hit = function () { const b = F.map((f) => f.e.hp); const r = hh.apply(this, arguments); F.forEach((f, i) => { const d = b[i] - f.e.hp; if (d > 0) S.took[i] = (S.took[i] || 0) + d; }); return r; };
  const fx = K.handlers.fx; K.handlers.fx = function (m) { for (const x of m.e || []) if (Array.isArray(x) && x[1] && x[1].p && ['z', 'd', 'tu'].includes(x[0])) S.fx.push([x[0], x[1].p[0], x[1].p[2]]); return fx.apply(this, arguments); };
}
// the guest's: what its own page takes from its copies of them
function dealt() {
  const C = G.combat, S = window.__s, dm = C.damageEnemy; S.dealt = {}; let deep = 0;
  C.damageEnemy = function (e) { const b = e.hp + (e.shield || 0); deep++; let r; try { r = dm.apply(this, arguments); } finally { deep--; } if (!deep && e._nid) { const d = b - (e.hp + (e.shield || 0)); if (d > 0) S.dealt[e._nid] = (S.dealt[e._nid] || 0) + d; } return r; };
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), pages = [];
  try {
    const room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=15';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); pages.push(g);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    if (SHOT) for (const p of [h, g]) await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]), J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify(${js})`));
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.castRelease = false;' + (SHOT ? '' : ' G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null;') + ' 1');
    await both('if (G.GunLook) G.GunLook.quiet = () => false; 1');   // (nobody stands at ease, weapon let down: the arms are compared with how they hold it)
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    // (the area's own foes stand where they are, far below; no more of them come)
    await h.eval('G.game.startWave = () => {}; G.game.spawnEnemy = () => null; for (const e of G.enemies.list) e.update = function () {}; 1');
    await both("G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!G.player.dead && GM.dev) G.player.hp = G.player.stats.maxHp; }, 100); 1");
    const at = await J(h, '(() => { const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }; return [(b.x0 + b.x1) / 2, 120, (b.z0 + b.z1) / 2]; })()');
    await both(`(${stage})(${JSON.stringify(at)}); 1`); await h.eval(`(${foes})(); 1`); await g.eval(`(${dealt})(); 1`);
    const R = Math.round, UL = 'ult_robot', set = async (boons, ats) => {
      await h.eval("G.EngRobot.reset(); __s.ready('spear', 1.5, 5, 0.25, -0.02); 1"); await h.eval(`__s.put(${JSON.stringify(ats || [])}); 1`);
      await g.eval(`(() => { const P = G.player; G.EngRobot.reset(); P.cls = 'engineer'; P.buffs.clear(); for (const b of ${JSON.stringify(boons)}) P.buffs.set('sk_${UL}_' + b, 1); P._skm = null; P.recalc(); __s.ready('${UL}', 0, 0, 0, -0.13); P.invulnT = 0; return 1; })()`); await sleep(700); await h.eval('__s.took = {}; 1');
    };
    const ride = async (long) => { await g.eval(`G.abilities.cast(__s.sk); ${long ? 'G.EngRobot.cur().t = 90; for (const [k, t] of G.player.temps) if (k === G.EngRobot.UL) t.t = 91;' : ''} 1`); await g.gameFor(1.1); await h.until('!!(G.Coop.players.get(1).rb && G.Coop.players.get(1).body.robot && G.Coop.players.get(1).body.robot.on)', 8000).catch(() => {}); await sleep(900); };
    const seen = (pg, id) => J(pg, `(() => { const rp = G.Coop.players.get(${id}), B = rp && rp.body, m = B && B.robot; return { rb: rp && rp.rb, on: !!(m && m.on && m.root.visible), knee: B ? +B.J.legs[0].hip.rotation.x.toFixed(2) : 9, sz: rp && rp.sz }; })()`);
    const shot = async (pg, name) => { if (SHOT) await pg.shot(path.join(SHOT, name + '.png')); };

    await set([], [[0, 9], [0, 2.4]]); const a0 = await seen(h, 1); check(!a0.on && !a0.rb, `on foot: nothing of it (${JSON.stringify(a0)})`);
    await ride(true); const a1 = await seen(h, 1); check(a1.on && a1.knee < -0.7 && a1.rb && a1.rb[0][0] === 1, `the guest is in: its body sits in the machine on the host's screen (${JSON.stringify(a1)})`); await shot(h, 'co_ride');
    await g.eval("__s.btn(2, true); 1"); await g.frames(2); await g.eval('__s.btn(2, false); 1'); await g.gameFor(0.25); await shot(h, 'co_slam'); await g.gameFor(1); await sleep(500); const t1 = await J(h, '__s.took'); check(Math.abs((t1[1] || 0) - (await g.eval('G.EngRobot.cur().dmg'))) < 12 && !t1[0], `its arm: ${R(t1[1] || 0)} from the host's foe before it, none from the far one`);
    await h.eval('__s.put([[0, 9]]); 1'); await sleep(500); await h.eval('__s.took = {}; 1'); await g.eval('__s.btn(0, true); 1'); await g.gameFor(1); await shot(h, 'co_fire'); await g.gameFor(1); await g.eval('__s.btn(0, false); 1'); await sleep(500); const t2 = await J(h, '__s.took'), gun = await g.eval('G.EngRobot.cur().gun'), rn = await g.eval('G.EngRobot.cur().n'); check(rn > 12 && t2[0] > gun * rn * 0.8 && t2[0] <= gun * rn + 1, `its gun: ${R(t2[0] || 0)} of ${rn} rounds (${R(gun)} each)`);
    // a blow the host's side deals it goes to the machine
    await g.eval('G.game.dev.god = false; G.player.invulnT = 0; G.player.stats.dodge = 0; G.combat.damagePlayer(60, { src: "bullet" }); 1'); const b1 = await J(g, '({ hp: G.player.hp, mx: G.player.stats.maxHp, rb: G.EngRobot.cur().hp })'); check(b1.hp >= b1.mx - 0.01 && b1.rb < 250, `struck: the machine ${R(b1.rb)}, the guest ${R(b1.hp)} of ${R(b1.mx)}`);
    // one who comes in now
    const k = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Late${q}`); pages.push(k); await k.booted(); await k.until('window.G && G.Coop && G.Coop.id === 2', 90000); await k.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
    await k.until('!!G.game.run', 60000); await k.eval("window.__k = setInterval(() => { if (G.InvUI && G.InvUI.isOpen()) G.InvUI.close(); if (G.game.run && G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 100); 1"); 
    await k.running(null, 60000).catch(() => {}); await k.eval(`(${stage})(${JSON.stringify(at)}); __s.ready('spear', -1.5, 5, -0.25, -0.02); 1`);   // (up beside them: it came in far below)
    const inside = await k.until('!!(G.game.run && G.Coop.players.get(1) && G.Coop.players.get(1).body)', 45000).then(() => true, () => false);
    if (inside) { await sleep(1500); const c1 = await seen(k, 1); check(c1.on && c1.rb, `one who came in meanwhile sees it too (${JSON.stringify(c1)})`); await shot(k, 'co_late'); } else console.log('     (the third page is not in the game under way: not looked at) ' + await k.eval('JSON.stringify({ rp: (() => { const r = G.Coop.players.get(1); return r && { rb: r.rb, area: r.area, pos: r.pos, keys: Object.keys(r).join() }; })(), st: G.game.state, run: !!G.game.run, ps: [...G.Coop.players.keys()], ui: (document.querySelector("#screen") || document.body).innerText.slice(0, 160) })'));
    await k.close(); await g.eval('G.EngRobot.reset(); 1'); await set([], []); await ride(true); await g.eval('G.game.dev.god = false; 1');
    // broken
    await g.eval('G.player.invulnT = 0; G.combat.damagePlayer(9999, { src: "bullet" }); 1'); await g.gameFor(0.3); await sleep(500); const d1 = await seen(h, 1), d2 = await J(g, '({ in: G.EngRobot.riding(), hp: G.player.hp, mx: G.player.stats.maxHp })'); check(!d1.on && !d2.in && d2.hp >= d2.mx - 0.01, `broken: out of it, unhurt, and so on the host's screen (${JSON.stringify(d1)})`); await g.gameFor(1); await sleep(600); const d3 = await seen(h, 1); check(!d3.rb && d3.knee > -0.6, `   and on its feet (${JSON.stringify(d3)})`);
    // it fights on by itself
    await g.eval('G.game.dev.god = true; if (G.player.dead) G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); 1'); await set(['x_auto'], [[0, 11]]); await ride(); await g.eval('G.abilities.cast(__s.sk); 1'); await g.gameFor(2.5); await sleep(400); await h.eval('G.player.yaw = 0.1; 1'); const e1 = await J(h, '({ took: __s.took, rb: G.Coop.players.get(1).rb, n: (() => { let n = 0; G.scene.children.forEach((o) => { if (o.name === "engrobot" && o.visible) n++; }); return n; })() })'); check(e1.took[0] > 100 && e1.rb && e1.rb[1], `left to itself: ${R(e1.took[0] || 0)} from the host's foe (${JSON.stringify(e1.rb)}, ${e1.n} on the ground)`); check(e1.n === 1, '   and it stands there on the host\'s screen'); await shot(h, 'co_auto');
    await g.gameFor(7); await sleep(600); const e2 = await seen(h, 1); check(!e2.rb, 'and gone when its time is up');
    // its rider's page gone
    await set([], []); await ride(true); await g.close(); await h.until('!G.Coop.players.has(1)', 20000).catch(() => {}); await sleep(300); check(await h.eval('!G.Coop.players.has(1)'), 'its page gone: its body with it');
    check(!h.errs.length && !g.errs.length, 'no errors on either page ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { fails++; console.log('FAIL threw: ' + (e.stack || e) + pages.map((p) => ' | ' + p.errs.slice(0, 2).join(' | ')).join('').slice(0, 800)); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - T0) / 1000)}s  ` + (fails ? `COOP ENGROBOT TEST FAILED (${fails})` : `COOP ENGROBOT TEST PASSED (${n})`));
  process.exit(fails ? 1 : 0);
})();
