'use strict';
// The weapon in hand looked over (Y: js/gunlook.js, gunlook_guns.js, gunlook_arms.js), what idle hands do, and a body that stands about
// seen from outside (js/bodyidle.js).
//  - the keys: Y for it, the fourth skill's on the thumb button and U; named in the key list, not on a phone (nor does the key do anything there)
//  - every kind of gun and every hand weapon starts it, comes to its end by itself, and is held after as it was before
//  - the rounds, the reload, the spare grenades: nothing of them changed by it
//  - on the move the key pressed again and again: a hand weapon goes round and round without a break, quicker each time
//  - a shot, the sights, a reload, a change of weapon, a run, a blow, a guard: each does what it does without it, in the same frame, and ends it
//  - not begun during a reload, a change of weapon, with the sights up, with the bag open
//  - idle hands: nothing while a foe is near, one of the weapon's own once it is quiet, never the same twice running
//  - the body: put back joint for joint by BI.undo; its feet on the ground, not slid
//   node tests/inspect_test.js        (COOP_PORT: the page's port, the browser's is +1; default 9736)
const { serve, launch, sleep } = require('./coop/cdp');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9736;

const HELP = `
  window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; return 1; };
  window.key = (code, down) => { const I = G.input; if (down) { I.keys[code] = true; I.pressed[code] = true; } else { I.keys[code] = false; I.released[code] = true; } };
  window.raf = () => new Promise((r) => requestAnimationFrame(r));
  // s seconds of the game's own time (a pause that comes meanwhile - no hold of the pointer headless - put back to play)
  window.wait = async (s) => { const t = G.game.time; for (let n = 0; G.game.time - t < s && n < 6000; n++) { if (G.game.state !== 'playing') play(); await raf(); } };
  window.free = async () => { const I = G.input; I.keys = {}; I.mouse[0] = I.mouse[2] = false; G.GunLook.stop(); for (let n = 0; n < 900 && G.GunLook.why(!!G.player.meleeMode); n++) { if (G.game.state !== 'playing') play(); await raf(); } return G.GunLook.why(!!G.player.meleeMode); };
  window.gun = async (id, two) => { const P = G.player, W = G.weapons, mk = (i) => W.make((G.WEAPON_BY_ID[i] || G.WEAPONS.find((w) => (w.sxs ? 'sxs' : w.arch) === i)).id); P.weapons = two ? [mk(id), mk(two)] : [mk(id)]; P.wIdx = 0; P.meleeMode = false; W.equip(true); return free(); };
  window.arm = async (id) => { const P = G.player, W = G.weapons; P.melee = W.makeMelee(id); P.meleeMode = true; W.melee.equip(true); W.melee.show(true); await wait(0.6); return free(); };
  // Y pressed, and t seconds of it gone by
  window.look = async (t) => { key('KeyY', true); await raf(); await raf(); key('KeyY', false); await wait(t || 0.8); const n = G.GunLook.now(); return n && n.kind === 'look' && !n.cut; };
  // where the gun is held: its turn and its place
  window.held = () => { const g = G.player.meleeMode ? G.weapons.meleeVM().wg : G.weapons.dbgModel().group; g.updateMatrixWorld(true); return Array.from(g.matrixWorld.elements); };
  window.far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const boot = async (q) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${q}`);
    await p.eval("window.__errs = []; window.addEventListener('error', (e) => __errs.push(String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno)); 1");
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running(null, 90000);
    await sleep(800);
    await p.eval(HELP);
    await p.eval("G.game.dev = { god: true, speed: 1 }; G.enemies.clear(); G.game.objective = null; G.game.waves = null; play(); 1");
    return p;
  };
  try {
    const p = await boot('pc=1');
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));

    // ---- the keys
    let r = await J("return { i: G.input.DEFAULT_BIND.inspect, s: G.input.DEFAULT_BIND.skill5, n: (G.input.BIND_LIST.find((b) => b[0] === 'inspect') || [])[1] || '' };");
    check(JSON.stringify(r.i) === '["KeyY"]' && JSON.stringify(r.s) === '["Mouse4","KeyU"]', `Y looks it over, the fourth skill has the thumb button and U (${r.i} / ${r.s})`);
    check(r.n.includes('武器を眺める'), `named in the key list (${r.n})`);

    // ---- every kind, to its end
    const archs = await J("return Object.keys(G.GunLook.guns);");
    check(archs.length >= 19, `a motion of its own for every kind of gun (${archs.length})`);
    const seen = {};
    for (const a of archs) {
      r = await J(`const why = await gun('${a}'), w = G.player.weapon, was = { mag: w.mag, res: JSON.stringify(G.player.ammo || 0), rl: w.reloading }; await wait(0.3); const h0 = held(), on = await look(0.5), n = G.GunLook.now(), dur = n && n.dur, name = n && n.name, mid = far(h0, held());
        await wait((dur || 0) + 0.3); return { why, on, dur, name, mid, end: !G.GunLook.on(), off: far(h0, held()), mag: w.mag === was.mag && !w.reloading, res: JSON.stringify(G.player.ammo || 0) === was.res };`);
      seen[a] = r.dur;
      check(r.on && r.dur >= 2.4 && r.dur <= 4.6 && r.end && r.mag && r.res && r.mid > 0.01 && r.off < 0.03, `${a}: looked over ${r.dur && r.dur.toFixed(1)} s, ends by itself, held as before (${r.off.toFixed(3)}), its rounds untouched${r.why ? ' why ' + r.why : ''}`);
    }
    for (const a of ['fists', 'm_basic', 'm_kukri', 'm_machete', 'm_venom', 'm_katana', 'm_holy', 'm_rapier', 'm_axe', 'm_hammer', 'm_spear', 'm_scythe', 'm_buckler', 'm_tower']) {
      r = await J(`const why = await arm('${a}'); const on = await look(0.5), n = G.GunLook.now(), dur = n && n.dur; await wait((dur || 0) + 0.3); return { why, on, dur, end: !G.GunLook.on(), ph: G.weapons.meleePhase() };`);
      check(r.on && r.dur >= 2.4 && r.dur <= 4.6 && r.end && r.ph === 'idle', `${a}: looked over ${r.dur && r.dur.toFixed(1)} s, ends by itself${r.why ? ' why ' + r.why : ''}`);
    }

    // ---- on the move: one turn of the hand weapon instead, its own for each, at a run too; cut short by a blow
    await J("const P = G.player; window.moving = (v) => { if (v) Object.defineProperty(P, 'speedH', { get: () => v, set() {}, configurable: true }); else { delete P.speedH; P.speedH = 0; } }; return 1;");
    for (const a of await J("return G.MELEE.map((d) => d.id).concat('fists').filter((v, i, L) => L.indexOf(v) === i);")) {
      r = await J(`const why = await arm('${a}'); moving(6); await look(0.2); const n = G.GunLook.now(), lk = +G.GunLook.looking(); await wait(((n && n.dur) || 0) + 0.2); moving(0); return { why, kind: n && n.kind, lk, dur: n && n.dur, end: !G.GunLook.on(), wg: G.weapons.meleeVM().wg.position.length() };`);
      check(r.kind === 'turn' && r.lk === 2 && r.dur >= 0.45 && r.dur <= 1.05 && r.end && r.wg < 1e-6, `${a}: turned once in the hand on the move, ${r.dur && r.dur.toFixed(2)} s, back in its place${r.why ? ' why ' + r.why : ''}`);
    }
    r = await J("await arm('m_katana'); moving(6); await look(0.2); const k = (G.GunLook.now() || {}).kind, I = G.input; I.mouse[0] = true; I.mpressed[0] = true; let n = 0; while (G.weapons.meleePhase() === 'idle' && n < 30) { await raf(); n++; } I.mouse[0] = false; await wait(0.15); const on = G.GunLook.on(); moving(0); await wait(0.8); return { k, n, on };");
    check(r.k === 'turn' && r.n <= 3 && !r.on, `a blow in the middle of a turn: struck within ${r.n} frames, the turn over`);

    // (left: how far off its place it ends. Not nothing: the hand may come to rest a little further round the hilt than before, and the blade
    // with it - itemanim.js rollTo has more than one way to hold a sword, some 0.33 rad apart; a round left unfinished would be far more)
    // (a run holds the weapon lower, and one from the check before may end meanwhile: none here)
    // ---- the key pressed again and again on the move: round after round without a break, each a little quicker, set back once at the end
    await J(`window.mash = async (id, n) => { const why = await arm(id), P = G.player, was = [P.sprinting, G.weapons._spr]; Object.defineProperty(P, 'sprinting', { get: () => false, set() {}, configurable: true }); moving(6); await wait(0.3); const wg = G.weapons.meleeVM().wg; let q0 = wg.quaternion.clone(); for (let j = 0; j < 15; j++) { await wait(0.2); const c = wg.quaternion.clone(), still = Math.abs(c.dot(q0)) > 0.99999; q0 = c; if (still) break; } const S = { why, was, gaps: 0, kinds: [], at: [], jump: 0, step: 0 }; let k = 0, last = null, q = null, down = 0, i = 0, tq = 0; const t0 = G.game.time;
      while (i < 4000) { i++; if (G.game.state !== 'playing') play(); if (S.at.length < n) { down = !down; key('KeyY', !!down); } else if (down) { down = 0; key('KeyY', false); } await raf(); const g = G.GunLook.now(); if (!g) { if (k) break; if (i > 30) { S.gaps++; break; } continue; } k++; if (!S.kinds.includes(g.kind)) S.kinds.push(g.kind);
        const r = G.GunLook.looking(), c = wg.quaternion.clone(), dt = Math.max(0.004, G.game.time - tq), d = q ? 2 * Math.acos(Math.min(1, Math.abs(c.dot(q)))) / dt : 0; q = c; tq = G.game.time; if (last !== null && r !== last) { S.at.push(+(G.game.time - t0).toFixed(3)); S.jump = Math.max(S.jump, d); } else S.step = Math.max(S.step, d); last = r; }
      S.all = +(G.game.time - t0).toFixed(3); key('KeyY', false); await wait(0.15); S.on = G.GunLook.on(); S.left = wg.position.length() + 2 * Math.acos(Math.min(1, Math.abs(wg.quaternion.dot(q0)))); moving(0); delete P.sprinting; P.sprinting = false; return S; }; return 1;`);
    for (const a of ['m_katana', 'm_basic', 'm_hammer', 'm_spear', 'm_mace', 'fists']) {
      r = await J(`return await mash('${a}', 5);`);
      const len = r.at.slice(1).map((v, i) => v - r.at[i]);
      check(!r.why && !r.gaps && r.kinds.join() === 'turn' && r.at.length >= 5 && !r.on, `${a}: the key pressed on and on, it goes round ${r.at.length + 1} times without a break, then ends by itself${r.why ? ' why ' + r.why : ''}`);
      check(len.length >= 4 && len[len.length - 1] < len[0] && r.jump <= r.step * 1.3 && r.left < 0.4, `${a}: each round quicker (${len.map((v) => v.toFixed(2)).join(' ')} s), no start between two (${r.jump.toFixed(0)} rad/s, ${r.step.toFixed(0)} within one), back as it was held (${r.left.toFixed(3)}; ran before: ${r.was})`);
    }
    r = await J("await arm('m_katana'); moving(6); await look(0.05); key('KeyY', true); await raf(); await raf(); key('KeyY', false); let n = 0, last = G.GunLook.looking(); for (let i = 0; i < 900 && G.GunLook.on(); i++) { await raf(); const v = G.GunLook.looking(); if (v && v !== last) { n++; last = v; } } moving(0); return { n, on: G.GunLook.on() };");
    check(r.n === 1 && !r.on, `pressed twice: round twice, no more (${r.n + 1})`);

    // ---- cut short: what is pressed is done as ever, at once
    r = await J("await gun('rifle', 'pistol'); await look(1.2); const w = G.player.weapon, m0 = w.mag, I = G.input; I.mouse[0] = true; I.mpressed[0] = true; let n = 0; while (w.mag === m0 && n < 30) { await raf(); n++; } I.mouse[0] = false; const c = G.GunLook.now(); await wait(0.3); return { n, shot: m0 - w.mag, cut: c && c.cut, end: !G.GunLook.on() };");
    check(r.shot >= 1 && r.n <= 3 && r.end, `a shot: fired within ${r.n} frames, the look over (${r.cut})`);
    r = await J("await gun('rifle'); await look(1.2); const I = G.input; I.mouse[2] = true; I.mpressed[2] = true; await raf(); await raf(); await raf(); const a = G.weapons.adsT, c = G.GunLook.now(); await wait(0.4); const b = G.weapons.adsT, on = G.GunLook.on(); I.mouse[2] = false; return { a, b, cut: c && c.cut, on };");
    check(r.a > 0 && r.b > 0.9 && !r.on, `the sights: up at once (${r.a.toFixed(2)} after three frames), the look over (${r.cut})`);
    r = await J("await gun('rifle'); const w = G.player.weapon; w.mag = 3; await look(1.2); key('KeyR', true); await raf(); await raf(); key('KeyR', false); const rl = w.reloading, c = G.GunLook.now(); const again = G.GunLook.start(); await wait(0.3); const on = G.GunLook.on(); await wait(5); return { rl, cut: c && c.cut, again, on, mag: w.mag };");
    check(r.rl && !r.again && !r.on && r.mag > 3, `a reload: begun, the look over (${r.cut}), none begun during it, the magazine filled (${r.mag})`);
    r = await J("await gun('rifle', 'pistol'); await look(1.2); G.weapons.switchTo(1); await raf(); await raf(); const again = G.GunLook.start(); await wait(0.8); return { i: G.player.wIdx, on: G.GunLook.on(), again };");
    check(r.i === 1 && !r.on && !r.again, 'a change of weapon: the next one in hand, nothing of the look on it');
    r = await J("await gun('rifle'); await look(1.0); const w = G.BIND.forward[0], s = G.BIND.sprint[0]; key(w, true); key(s, true); let n = 0; while (!G.player.sprinting && n < 60) { await raf(); n++; } await raf(); const c = G.GunLook.now(); await wait(0.3); const on = G.GunLook.on(); key(w, false); key(s, false); return { sp: n < 60, cut: c && c.cut, on };");
    check(r.sp && !r.on, `a run ends it (${r.cut})`);
    // (which way there is room to walk: the wall the run before may have come to is not it)
    r = await J("await gun('rifle'); { const P = G.player, p = P.pos; let b = -1, y = P.yaw; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; let d = 0; while (d < 8 && G.world.boxFree(p.x - Math.sin(a) * d - 0.4, p.y + 0.4, p.z - Math.cos(a) * d - 0.4, p.x - Math.sin(a) * d + 0.4, p.y + 1.7, p.z - Math.cos(a) * d + 0.4)) d += 0.5; if (d > b) { b = d; y = a; } } window.__room = [b, P.yaw]; P.yaw = y; } await look(0.6); const w = G.BIND.forward[0]; key(w, true); await wait(0.6); const on = !!G.GunLook.now() && !G.GunLook.now().cut, v = G.player.speedH; key(w, false); return { on, v };");
    check(r.on && r.v > 0.5, `walked with, it goes on (${r.v.toFixed(1)} m/s)`);
    r = await J("await arm('m_machete'); await look(1.0); const I = G.input; I.mouse[0] = true; I.mpressed[0] = true; let n = 0; while (G.weapons.meleePhase() === 'idle' && n < 30) { await raf(); n++; } I.mouse[0] = false; await wait(0.15); const on = G.GunLook.on(); return { n, on };");
    check(r.n <= 3 && !r.on, `a blow: begun within ${r.n} frames, the look over`);
    r = await J("await arm('m_buckler'); await look(1.0); const k = G.BIND.reload[0]; key(k, true); let n = 0; while (!G.weapons.guarding() && n < 30) { await raf(); n++; } await wait(0.3); const g = G.weapons.guarding(), on = G.GunLook.on(), again = G.GunLook.start(); key(k, false); await wait(0.4); return { n, g, on, again };");
    check(r.g && r.n <= 3 && !r.on && !r.again, `the guard: up within ${r.n} frames, the look over, none begun behind it`);
    r = await J("await arm('m_axe'); await look(1.0); const I = G.input; I.mouse[2] = true; I.mpressed[2] = true; let n = 0; while (G.weapons.meleePhase() === 'idle' && n < 30) { await raf(); n++; } I.mouse[2] = false; await wait(0.15); return { n, on: G.GunLook.on() };");
    check(r.n <= 3 && !r.on, `the heavy blow: begun within ${r.n} frames, the look over`);
    r = await J("await gun('rifle'); G.InvUI.open(); await raf(); const a = G.GunLook.start(); play(); return { a };");
    check(!r.a, 'not begun with the bag open');

    // ---- idle hands
    r = await J("await gun('rifle'); const P = G.player, e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 3, P.pos.clone().add(new THREE.Vector3(8, 0, 0)), { noSplit: true }); G.game.dev.freeze = true; await wait(0.2); G.GunLook.idleIn(0.1); await wait(1.5); const near = G.GunLook.on(); G.enemies.clear(); G.game.dev.freeze = false; await wait(0.4); G.GunLook.idleIn(0.1); await wait(0.6); const n = G.GunLook.now(); return { near, kind: n && n.kind };");
    check(!r.near && r.kind === 'rest', `a foe near: the hands do nothing; quiet: one of their own (${r.kind})`);
    r = await J("await gun('rifle'); const L = []; for (let i = 0; i < 8; i++) { G.GunLook.rest(); L.push(G.GunLook.now().name); G.GunLook.stop(); } return L;");
    check(r.length === 8 && r.every((n, i) => !i || n !== r[i - 1]) && new Set(r).size >= 3, `never the same twice running, three or more of them (${[...new Set(r)].join(' ')})`);

    // ---- a body standing about
    r = await J(`const BI = G.BodyIdle, out = {}; for (const c of G.Classes.LIST) { const F = G.Classes.figure(c), J = F.J, L = [J.body, J.chest, J.head, ...J.arms.flatMap((a) => [a.sh, a.el, a.hand]), ...J.legs.flatMap((l) => [l.hip, l.kn])], q = () => JSON.stringify(L.map((o) => [o.position.toArray(), o.quaternion.toArray()]));
        const a = q(); BI.settle(J, c.id); let slip = 0, last = null, moved = 0, h0 = null; for (let i = 0; i < 900; i++) { BI.undo(J); BI.apply(J, F.st, 1 / 60); F.root.updateMatrixWorld(true); const f = J.legs.map((l) => new THREE.Vector3(0, -0.43, 0).applyMatrix4(l.kn.matrixWorld)); if (last) for (let k = 0; k < 2; k++) slip = Math.max(slip, f[k].distanceTo(last[k])); last = f; const h = J.head.getWorldPosition(new THREE.Vector3()); if (!h0) h0 = h; moved = Math.max(moved, h.distanceTo(h0)); }
        BI.undo(J); out[c.id] = { same: a === q(), slip, moved, low: Math.min(last[0].y, last[1].y) }; } return out;`);
    for (const id in r) check(r[id].same && r[id].slip < 0.002 && r[id].moved > 0.004 && r[id].low > 0.02, `${id}: moves as it stands (${(r[id].moved * 100).toFixed(1)} cm at the head), its feet stay put (${(r[id].slip * 1000).toFixed(2)} mm a frame), put back joint for joint`);

    const e1 = await J('return window.__errs;');
    check(!e1.length && !p.errs.length, 'no errors' + (e1.length ? ': ' + e1.slice(-3).join(' | ') : p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
    await p.close();

    // ---- a phone: not there; idle hands and the breath are
    const m = await boot('mobile=1');
    const M = async (js) => JSON.parse(await m.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    r = await M("await gun('rifle'); key('KeyY', true); await raf(); await raf(); key('KeyY', false); await wait(0.3); const n = G.GunLook.now(), text = document.body.innerText.includes('武器を眺める'); G.GunLook.stop(); G.enemies.clear(); await wait(0.3); G.GunLook.idleIn(0.1); await wait(0.6); const k = G.GunLook.now(); return { n: n && n.kind, list: G.input.BIND_LIST.some((b) => b[0] === 'inspect'), text, rest: k && k.kind };");
    check(r.n !== 'look' && !r.list && !r.text, 'a phone: no key, no name, no button for it');
    check(r.rest === 'rest', 'a phone: idle hands do their small things there too');
    check(!m.errs.length, 'a phone: no errors' + (m.errs.length ? ': ' + m.errs.slice(-2).join(' | ').slice(0, 300) : ''));
    await m.close();
  } catch (e) { fails.push(String(e && e.stack || e)); console.log('FAIL', String(e && e.stack || e).slice(0, 800)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} failed` : '\nall passed');
  process.exit(fails.length ? 1 : 0);
})();
