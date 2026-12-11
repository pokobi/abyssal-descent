'use strict';
// 時間逆行 (2026-12-11): "3秒前の位置とHPに巻き戻る" - the HP it gives back, case by case. Each case is played out in game time inside one
// step of the page (GM.step at a fixed dt), with the HP the player had at every moment logged by the test; the rewind is cast at the end
// and the HP it leaves is held up against that log:
//   expected = min(max HP now, max(HP now, HP 3 s ago)), then the level's heal (0.6% of max HP a level) and 巻き戻しの癒し (6%) on top
//   (through C.heal, so 回復量 counts and max HP caps)
// The cases: nothing happened / a blow inside the 3 s / a blow before them / healed above what it was / the flask drunk in between (its
// draughts are not given back) / max HP lowered in between (never past the max HP of now) / max HP raised / an overshield (not given
// back: HP only) / a burn ticking (the burn goes on) / the level's heal and 巻き戻しの癒し / a blow just past the 3 s (no sample gap) /
// 長き逆行 (5 s) at 165 fps and at 20 fps / down and back up within the 3 s (the life before the fall is not reached into) / a new area
// (nothing yet: the skill does not go off and costs nothing) / the clock set back (a new run) / not while down / a menu open stops the
// clock (paused: game time does not run).
//   node tests/rewind_test.js [case,case]      (COOP_PORT: the page's port, the browser's is +1000; default 9520)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9520;

const PAGE = `
window.__r = {
  init() {
    G.renderer.render = () => {}; G.renderer.compile = () => {};
    const P = G.player; this.home = P.pos.clone(); this.yaw = P.yaw;
    return 1;
  },
  reset(augs) {
    const GM = G.game, P = G.player, A = G.abilities, C = G.combat;
    G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: false, speed: 1 }; GM.objective = null; GM.waves = null;
    C.clear(); if (A.clearUltAuras) A.clearUltAuras(); A.tasks.length = 0; A.flows.length = 0;
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    for (const a of augs || []) { if (!G.BUFF_BY_ID[a]) throw new Error('no upgrade ' + a); P.buffs.set(a, 1); }
    if (P.temps && P.temps.clear) P.temps.clear();
    P.devMods = null; P.dead = false; P.st = {}; P.os = 0; P.tShields = [];
    P.recalc(); P._skm = null;
    P.pos.copy(this.home); P.vel.set(0, 0, 0); P.yaw = this.yaw; P.pitch = 0; P.grapple.state = 'none'; P.pileState = null;
    P.invulnT = 0; P.hp = P.stats.maxHp; P.flask = G.Flask.max();
    P.history = []; if (P.hpLog) P.hpLog = [];
    if (A.augD) { A.augD.again = null; A.augD.dd.length = 0; }
    for (let i = 1; i < P.skills.length; i++) P.skills[i] = null;
    this.log = [];
    return 1;
  },
  hit(n) { const P = G.player; P.invulnT = 0; return G.combat.damagePlayer(n, { src: 'ranged', fixed: true }); },
  // plays sec seconds of game time at dt a frame; ev: [[at s from now, fn]] done between frames, the HP logged after them
  play(sec, ev, dt) {
    const GM = G.game, P = G.player; dt = dt || 0.05;
    const t0 = GM.time, todo = (ev || []).slice().sort((a, b) => a[0] - b[0]);
    const n = Math.round(sec / dt);
    for (let i = 0; i <= n; i++) {
      while (todo.length && GM.time - t0 >= todo[0][0] - 1e-9) todo.shift()[1]();
      this.log.push({ t: GM.time, hp: P.hp, os: P.os, dead: P.dead });
      if (i < n) GM.step(dt, 1);
    }
  },
  // the HP at game time t, by the test's own log
  hpAt(t) { let h = this.log[0]; for (const e of this.log) if (e.t <= t + 1e-9) h = e; return h; },
  slot(lv) { const A = G.abilities, s = A.makeSlot('rewind'); s.lv = lv || 0; G.player.skills[1] = s; return s; },
  cast(s, back) {
    const GM = G.game, P = G.player, A = G.abilities, m = A.skm('rewind');
    s = s || this.slot(); s.cd = 0;
    back = back || (3 + (m.x_time ? 2 : 0));
    const before = P.hp, mx = P.stats.maxHp, now = GM.time, past = this.hpAt(now - back), L = A.totalLv(s), hk = Math.max(0, 1 + P.stats.healMul);
    const os0 = past.os, flask0 = P.flask;
    A.cast(s);
    const went = s.cd > 0;
    let exp = Math.min(mx, Math.max(before, past.hp));
    if (L > 0) exp = Math.min(mx, exp + mx * 0.006 * L * hk);
    if (m.x_heal) exp = Math.min(mx, exp + mx * 0.06 * hk);
    return { went, before: +before.toFixed(1), past: +past.hp.toFixed(1), exp: +exp.toFixed(1), got: +P.hp.toFixed(1), max: mx, lv: L, os0: +os0.toFixed(1), os: +P.os.toFixed(1), flask0, flask: P.flask };
  },
  // ---- the cases ----
  none() { this.reset(); this.play(3.6); return this.cast(); },
  hit_in() { this.reset(); this.play(3.6, [[2.0, () => this.hit(40)]]); return this.cast(); },
  hit_before() { this.reset(); this.play(4.6, [[0.6, () => this.hit(40)]]); return this.cast(); },
  hit_twice() { this.reset(); this.play(4.6, [[0.4, () => this.hit(30)], [2.4, () => this.hit(40)]]); return this.cast(); },
  healed_above() { this.reset(); this.play(4.6, [[0.4, () => this.hit(60)], [2.4, () => G.combat.heal(40, true)]]); return this.cast(); },
  flask() {
    this.reset(); this.play(4.6, [[0.4, () => this.hit(30)], [1.4, () => this.hit(50)], [2.0, () => G.Flask.apply()]]);
    const r = this.cast(); r.regenLeft = !!G.player.temps.get('regen_flask'); return r;
  },
  flask_mid() {
    this.reset(); this.play(4.0, [[0.4, () => this.hit(80)], [3.3, () => G.Flask.apply()]]);
    const r = this.cast(); r.regenLeft = !!G.player.temps.get('regen_flask'); this.play(2.2); r.after2s = +G.player.hp.toFixed(1); return r;
  },
  maxhp_down() { this.reset(); this.play(3.6, [[2.0, () => { G.player.devMods = { maxHpPct: -0.35 }; G.player.recalc(); }], [2.5, () => this.hit(20)]]); return this.cast(); },
  maxhp_down_lv() { this.reset(); const s = this.slot(4); this.play(3.6, [[2.0, () => { G.player.devMods = { maxHpPct: -0.35 }; G.player.recalc(); }], [2.5, () => this.hit(20)]]); return this.cast(s); },
  maxhp_up() { this.reset(); this.play(3.6, [[1.6, () => { G.player.devMods = { maxHpPct: 0.5 }; G.player.recalc(); }], [2.5, () => this.hit(30)]]); return this.cast(); },
  shield() { this.reset(); this.play(3.6, [[0.2, () => G.combat.overshield(30)], [2.0, () => this.hit(50)]]); return this.cast(); },
  burn() {
    this.reset(); this.play(3.6, [[1.0, () => { const st = G.player.st; st.burn = 3; st.burnLv = 2; }]]);
    const r = this.cast(); r.burnLeft = +(G.player.st.burn || 0).toFixed(2); this.play(0.5); r.after = +G.player.hp.toFixed(1); return r;
  },
  lv_heal() { this.reset(); const s = this.slot(6); this.play(3.6, [[0.3, () => this.hit(50)], [2.0, () => this.hit(20)]]); return this.cast(s); },
  x_heal() { this.reset(['sk_rewind_x_heal']); this.play(3.6, [[0.3, () => this.hit(50)], [2.0, () => this.hit(20)]]); return this.cast(); },
  // a blow 0.05 s before "3 s ago" (50 frames a second), at every phase of the 0.1 s samples: it was taken by then, so it is not undone
  edge() {
    const out = [];
    for (let k = 0; k < 6; k++) {
      this.reset(); this.play(0.02 * k, null, 0.02);
      const T = 3.6, at = T - 3 - 0.05; this.play(T, [[at, () => this.hit(40)]], 0.02);
      out.push(this.cast());
    }
    const bad = out.filter((r) => Math.abs(r.got - r.exp) > 0.6);
    return { n: out.length, bad: bad.length, got: out.map((r) => r.got), exp: out.map((r) => r.exp) };
  },
  long_fast() { this.reset(['sk_rewind_x_time']); this.play(6.5, [[1.2, () => this.hit(30)], [1.8, () => this.hit(40)]], 1 / 165); return this.cast(); },
  long_slow() { this.reset(['sk_rewind_x_time']); this.play(6.5, [[1.2, () => this.hit(30)], [1.8, () => this.hit(40)]], 0.05); return this.cast(); },
  // down (as one who is down lies: no history is kept), up again 2 s later with half the HP, the rewind 0.6 s after: 3 s ago was
  // the life before the fall
  revive() {
    this.reset(); const P = G.player;
    this.play(3.0, [[1.4, () => { P.hp = 0; P.dead = true; }], [2.4, () => { P.dead = false; P.hp = P.stats.maxHp * 0.5; P.invulnT = 0; }]]);
    const r = this.cast(); r.up = +(P.stats.maxHp * 0.5).toFixed(1); return r;
  },
  // an area just come into (spawnAt clears what was kept): at once, and 1 s on with a blow in it
  area() {
    this.reset(); this.play(3.6, [[1.0, () => this.hit(40)]]);
    const P = G.player; P.spawnAt(G.world); this.home = P.pos.clone(); this.log = [{ t: G.game.time, hp: P.hp, os: P.os }];
    const s = this.slot(); const r0 = this.cast(s);
    this.play(1.2, [[0.5, () => this.hit(30)]]); const r1 = this.cast();
    return { now: r0, later: r1 };
  },
  // the clock set back with the history left (as a new run's clock starts at 0): nothing from "the future" is used
  clock_back() {
    this.reset(); this.play(3.6, [[1.0, () => this.hit(60)]]);
    const P = G.player; G.combat.heal(1000, true); G.game.time -= 50; this.log = []; this.play(1.0, [[0.4, () => this.hit(20)]]);
    return this.cast();
  },
  down() {
    this.reset(); this.play(3.6, [[2.0, () => this.hit(40)]]);
    const P = G.player; P.dead = true; const s = this.slot(); s.cd = 0; const h0 = P.hp; G.abilities.cast(s); const r = { went: s.cd > 0, hp0: h0, hp: P.hp }; P.dead = false; return r;
  },
};
1;`;

const T = [
  ['none', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'nothing happened: HP as it is'],
  ['hit_in', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got > r.before, 'a blow inside the 3 s: undone'],
  ['hit_before', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got === r.before, 'a blow before the 3 s: kept'],
  ['hit_twice', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'two blows, one before and one inside: only the one inside undone'],
  ['healed_above', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got === r.before, 'healed above what it was: HP not lowered'],
  ['flask', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.flask === r.flask0, 'the flask drunk inside the 3 s: HP back, the draught not given back'],
  ['flask_mid', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'the flask still mending: what is left of it goes on'],
  ['maxhp_down', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got <= r.max + 1e-6, 'max HP lowered inside the 3 s (level 0): never past the max HP of now'],
  ['maxhp_down_lv', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got <= r.max + 1e-6, 'max HP lowered inside the 3 s (level 4): never past the max HP of now'],
  ['maxhp_up', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'max HP raised inside the 3 s'],
  ['shield', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'an overshield spent inside the 3 s: HP back (the overshield as it was 3 s ago: os0, now: os - told)'],
  ['burn', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'a burn ticking inside the 3 s: HP back (the burn is told)'],
  ['lv_heal', (r) => r.went && r.lv === 6 && Math.abs(r.got - r.exp) < 0.6, "the level's heal on top (0.6% a level)"],
  ['x_heal', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, '巻き戻しの癒し: 6% on top'],
  ['edge', (r) => r.bad === 0, 'a blow just past "3 s ago", at every phase of the samples: kept'],
  ['long_fast', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, '長き逆行 (5 s) at 165 frames a second'],
  ['long_slow', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, '長き逆行 (5 s) at 20 frames a second'],
  ['revive', (r) => r.went && Math.abs(r.got - r.up) < 0.6, 'down and up again inside the 3 s: the HP from before the fall is not reached'],
  ['area', (r) => !r.now.went && r.now.got === r.now.before && r.later.went && Math.abs(r.later.got - r.later.exp) < 0.6, 'a new area: nothing kept yet (no cast, no cooldown); 1 s on, back to its start'],
  ['clock_back', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'the clock set back: only what came after it is used'],
  ['down', (r) => !r.went && r.hp === r.hp0, 'not while down'],
];

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("G.game.dev = { god: true, speed: 1 }; G.game.objective = null; G.game.waves = null; 1");
    await p.eval(PAGE);
    await p.eval('__r.init()');
    const want = process.argv[2] ? process.argv[2].split(',') : null;
    for (const [k, test, what] of T) {
      if (want && !want.includes(k)) continue;
      const r = JSON.parse(await p.eval(`JSON.stringify(__r.${k}())`));
      ok(test(r), `${what}  ${JSON.stringify(r)}`);
      await sleep(30);
    }
    // a menu open: the game's clock stands (the 3 s are game time), and the history with it
    if (!want || want.includes('paused')) {
      const r = JSON.parse(await p.eval("__r.reset(); G.game.dev = { god: true, speed: 1 }; G.game.state = 'paused'; window.__pt = [G.game.time, G.player.history.length]; JSON.stringify(1)"));
      await sleep(1500);
      const q = JSON.parse(await p.eval("const o = { dt: +(G.game.time - __pt[0]).toFixed(3), dh: G.player.history.length - __pt[1] }; G.game.state = 'playing'; JSON.stringify(o)"));
      ok(r === 1 && q.dt === 0 && q.dh === 0, `a menu open: the game's clock and the history stand still ${JSON.stringify(q)}`);
    }
    await p.eval("__r.reset(); G.game.dev = { god: true, speed: 1 }; 1");
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nREWIND TEST FAILED (' + fails + ')' : '\nREWIND TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
