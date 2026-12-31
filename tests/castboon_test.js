'use strict';
// The eight boons for the skills held to gather (js/data_buffs.js sc_*, asked for in js/skillcast.js), alone, on a floor of the test's own:
//   - offered only with a skill or an ultimate in the slots that they do something for; none of the eight with neither
//   - 手早い仕込み: the steps 20% sooner, 40% with two of it; an ultimate's and レールガン's as well
//   - 身構え: half less taken while one is held or its place looked for, as much as ever before and after
//   - 長い息: it goes off by itself 3.5 s after its last step, not 1.5
//   - 抜き打ち: let go before the second step the cooldown starts a quarter shorter; not at the second, not an ultimate's
//   - 早上がり: every ultimate its key ends: 2 s off its cooldown for each second there was left; nothing without the boon
//   - すり足: 90% of the walk while it is held, not 60%, and a slide out of the run held; neither without it
//   - 引き絞り: x1.25 at the third step alone; not an ultimate's
//   - もう一息: a fourth step 1 s after the third (A.full still true, x2.2 dealt, 1.4 times as far, a freeze no more than twice as long, the
//     numbers of the ways of its own), off 1.5 s later; let go at the third it is the third; none for レールガン and the ultimates; every
//     skill that has one is held to it and set off once
//   - the skill's card: how long it takes in full and its largest numbers with the boons, the codex's without them
//   node tests/castboon_test.js        COOP_PORT: the port     Sound off, the game's clock stepped by hand.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(process.env.CAST_ROOT || path.join(__dirname, '..'));
const PORT = +process.env.COOP_PORT || 9927;
const ALL = ['sc_quick', 'sc_brace', 'sc_long', 'sc_snap', 'sc_early', 'sc_light', 'sc_draw', 'sc_fourth'];

function setup(ALL) {
  const GM = G.game, P = G.player, C = G.combat, I = G.input, A = G.abilities, SC = G.SkillCast, E = G.enemies, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T = (window.__cb = { hits: [], casts: [], cd: 0, thrown: [], full: null });
  window.requestAnimationFrame = () => 0;
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  { const blank = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.render = blank; if (G.Post) G.Post.active = false; }
  const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }, home = V((b.x0 + b.x1) / 2, 90, (b.z0 + b.z1) / 2);
  w.addCollider(home.x - 60, 89, home.z - 60, home.x + 60, 90, home.z + 60, { surf: 'stone' });
  w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();   // (no storm: its bolts and the rain's water find the foes up here too)
  const rc = P.recalc; P.recalc = function () { const r = rc.apply(this, arguments); this.stats.critChance = 0; return r; };
  const de = C.damageEnemy; C.damageEnemy = function (e, a, i) { const h = e.hp + (e.shield || 0), r = de.apply(this, arguments), d = h - e.hp - (e.shield || 0); if (d > 0.5 && i && i.sk) T.hits.push({ e, d, sk: i.sk }); return r; };
  // (what a skill was set off with, whether it counts as gathered in full, and its cooldown as it starts)
  const ca = A.cast; A.cast = function (sk, o) { T.casts.push({ id: sk.id, chg: (o && o.chg) || null }); return ca.apply(this, arguments); };
  const sp = A.scaleP; A.scaleP = function (sk) { const r = sp.apply(this, arguments); if (A.chg && C.curSk === sk.id && T.casts.length) { T.full = A.full(sk.id); T.p = Object.assign({}, r); } return r; };
  const cn = A.consume; A.consume = function (sk) { const r = cn.apply(this, arguments); T.cd = sk.cd; return r; };
  const pj = C.spawnProjectile; C.spawnProjectile = function (o) { const r = pj.apply(this, arguments); if (o && o.owner === 'player') T.thrown.push({ d: o.dmg || 0, r: o.explode || 0, s: o.swell || 1 }); return r; };
  T.run = (sec, f) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { GM.step(1 / 60, 1); if (f && f((i + 1) / 60) === false) break; } return 1; };
  T.key = (c, on) => { if (on) { if (!I.keys[c]) I.pressed[c] = true; I.keys[c] = true; } else { if (I.keys[c]) I.released[c] = true; I.keys[c] = false; } };
  T.clean = (boons) => {
    G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.objective = null; GM.waves = null; if (SC.active()) SC.putAway(); I.clear(); A.clearUltAuras(); C.clear(); G.vfx.clear();
    for (const e of E.list.slice()) { e.alive = false; e.remove && e.remove(); } E.list.length = 0;
    G.save.data.settings.autoSprint = false; if (GM.run) GM.run.arrOut = true; P.buffs.clear(); for (const k in boons || {}) P.buffs.set(k, boons[k]); P.temps.clear(); P.bladesT = 0; P.leap = P.lunge = null; if (P.meleeMode) G.weapons.switchTo(0); P.recalc();
    P.dead = false; P.hp = P.stats.maxHp; P.os = 0; P.invulnT = 0; P.pos.copy(home); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.sprintToggle = false; P.grapple.state = 'none'; T.run(0.7); P.pos.copy(home); P.vel.set(0, 0, 0); T.hits.length = T.casts.length = T.thrown.length = 0; T.cd = 0; T.full = null; T.p = null; return 1;
  };
  T.slot = (id) => { const ult = !!G.SKILL_BY_ID[id].ult, i = ult ? 0 : 1, sk = A.makeSlot(id); sk.cd = 0; P.skills[i] = sk; T.kc = G.BIND['skill' + (i + 1)][0]; return (T.sk = sk); };
  T.foe = (d, s) => {
    const p = V(home.x + (s || 0), 90, home.z - d), e = E.spawn(G.ENEMY_BY_ID.brute_normal, 5, p, { noSplit: true, noLoot: true }); e.maxHp = e.hp = 1e8; e.shield = e.maxShield = 0; e.state = 'chase'; e.mut = null; e.noReward = true;
    e.model.group.scale.setScalar(1); e.model.inner.position.y = 0; e.update = function (dt) { C.updateStatus(this, dt); }; e.pos.copy(p); e.model.group.position.copy(p); e.updateHits(); e.hitW = [{ w: V(p.x, 91.62, p.z), r: 0.6, part: 'body' }]; e.updateHits = () => {}; return e;
  };
  // the key held for hold s and let go: when each step came, when it went off, what it was set off with
  T.hold = (id, hold, after) => {
    const sk = T.slot(id), at = {}; let off = null; T.key(T.kc, true);
    T.run(hold, (t) => { const s = SC.now(); if (s && s.lv > 1 && !at[s.lv]) at[s.lv] = +t.toFixed(3); if (off === null && T.casts.length) off = +t.toFixed(3); return off === null; });
    T.key(T.kc, false); T.run(after === undefined ? 0.4 : after); const c = T.casts[0];
    return { at, off, n: T.casts.filter((x) => x.id === id).length, k: c && c.chg ? c.chg.k : 0, lv: c && c.chg ? c.chg.lv : 0, full: T.full, cd: T.cd || (T.casts.length ? sk.cd : 0), p: T.p, th: T.thrown[0] || null, left: sk.cd, on: SC.active() };
  };
  T.offered = (ids) => { const was = P.skills.slice(); P.buffs.clear(); for (let i = 0; i < P.skills.length; i++) P.skills[i] = null; ids.forEach((id, i) => { P.skills[G.SKILL_BY_ID[id].ult ? 0 : i + 1] = A.makeSlot(id); }); const L = GM.buffPool().map((x) => x.id).filter((x) => ALL.includes(x)); P.skills = was; return L; };
  T.hurt = () => { GM.dev.god = false; P.hp = P.stats.maxHp; P.os = 0; P.invulnT = 0; const h = P.hp; C.damagePlayer(4, { src: 'melee' }); const d = h - P.hp; P.hp = P.stats.maxHp; P.invulnT = 0; GM.dev.god = true; return d; };
  T.card = (id) => { const e = document.createElement('div'); e.innerHTML = G.StatusUI.skillTip(T.slot(id), 'E'); return e.textContent.replace(/\s+/g, ' '); };
  T.done = () => { T.clean(); return 1; };
  return 1;
}

(async () => {
  const T0 = Date.now(), srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0, p;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  const J = async (js) => JSON.parse(await p.eval(`(() => { const T = __cb, P = G.player, C = G.combat, A = G.abilities, SC = G.SkillCast; ${js} })()`));
  const near = (a, b, k) => Math.abs(a - b) <= (k === undefined ? 0.04 : k), S = JSON.stringify;
  const hold = (boons, id, sec, after) => J(`T.clean(${S(boons)}); T.foe(8); return JSON.stringify(T.hold('${id}', ${sec}, ${after === undefined ? 0.4 : after}));`);
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await sleep(500); await p.running();
    await p.eval('window.requestAnimationFrame = () => 0; 1'); await sleep(100); await p.eval(`(${setup})(${S(ALL)}); 1`);

    // ---------------- when they are offered
    const no = (...x) => ALL.filter((i) => !x.includes(i));
    for (const [have, want, what] of [
      [[], [], 'no skill at all'], [['firestorm', 'ult_meteor'], [], 'two that are set down on a spot (火炎嵐, an ultimate)'], [['blink'], [], 'ブリンク alone'],
      [['spear'], no('sc_early'), '投槍'], [['spear', 'ult_inferno'], ALL, '投槍 and an ultimate its key ends'], [['firestorm', 'ult_inferno'], ['sc_early'], 'only an ultimate its key ends'],
      [['ult_judgement'], ['sc_quick', 'sc_brace', 'sc_long', 'sc_light'], 'only an ultimate that is gathered'], [['ult_mark'], ['sc_quick', 'sc_brace', 'sc_light'], '標的指定 (no last step to wait at)'],
      [['sk_rail'], no('sc_early', 'sc_light', 'sc_fourth'), 'レールガン (held standing, steps of its own)'], [['harvest'], no('sc_early', 'sc_draw'), '魂の収穫 (no damage to raise)'],
    ]) { const r = await J(`return JSON.stringify(T.offered(${S(have)}));`); ok(S(r.slice().sort()) === S(want.slice().sort()), `with ${what}: ${want.length === ALL.length ? 'all eight' : want.length || 'none'} offered${S(r.slice().sort()) === S(want.slice().sort()) ? '' : ' (' + r.join(' ') + ')'}`); }

    // ---------------- 手早い仕込み, 長い息
    let r = await hold({}, 'spear', 6); ok(near(r.at[2], 0.5) && near(r.at[3], 1) && !r.at[4] && near(r.off, 2.5, 0.06) && near(r.k, 1.6) && r.n === 1, `nothing of them: 0.5 / 1 s, off at 2.5 s, x1.6 (${S(r.at)}, ${r.off}, ${r.k})`);
    const base = r;
    r = await hold({ sc_quick: 1 }, 'spear', 6); ok(near(r.at[2], 0.4) && near(r.at[3], 0.8) && near(r.off, 2.3, 0.06) && near(r.k, 1.6), `手早い仕込み: 0.4 / 0.8 s, as strong (${S(r.at)}, ${r.off})`);
    r = await hold({ sc_quick: 2 }, 'spear', 6); ok(near(r.at[2], 0.3) && near(r.at[3], 0.6), `  two of it: 0.3 / 0.6 s (${S(r.at)})`);
    r = await hold({ sc_quick: 1 }, 'ult_judgement', 1.4); ok(near(r.at[2], 0.56) && near(r.at[3], 1.12), `  an ultimate: 0.56 / 1.12 s (${S(r.at)})`);
    r = await hold({ sc_quick: 1 }, 'sk_rail', 1.8); ok(near(r.at[2], 0.8) && near(r.at[3], 1.6), `  レールガン: 0.8 / 1.6 s (${S(r.at)})`);
    r = await hold({ sc_long: 1 }, 'spear', 6); ok(near(r.at[3], 1) && near(r.off, 4.5, 0.06), `長い息: off by itself at 4.5 s (${r.off})`);
    r = await hold({ sc_long: 1 }, 'ult_judgement', 7); ok(near(r.off, 4.9, 0.06), `  an ultimate at 4.9 s (${r.off})`);

    // ---------------- 身構え
    for (const id of ['spear', 'firestorm']) {
      r = await J(`const f = (b) => { T.clean(b); T.slot('${id}'); const a = T.hurt(); T.key(T.kc, true); T.run(0.05); ${id === 'spear' ? '' : 'T.key(T.kc, false);'} T.run(0.4); const on = SC.active(), h = T.hurt(); SC.putAway(); T.key(T.kc, false); T.run(0.1); return { a, on, h, z: T.hurt() }; };
        return JSON.stringify([f({}), f({ sc_brace: 1 })]);`);
      const [n, y] = r; ok(n.on && y.on && n.a > 0 && near(n.h / n.a, 1, 0.01) && near(y.h / n.h, 0.5, 0.01) && near(y.a / n.a, 1, 0.01) && near(y.z / n.z, 1, 0.01), `身構え, ${id === 'spear' ? 'held' : 'its place looked for'}: half less taken, only then (${y.a.toFixed(2)} ${y.h.toFixed(2)} ${y.z.toFixed(2)})`);
    }

    // ---------------- 抜き打ち
    const full = (await hold({}, 'spear', 0.04)).cd;
    for (const [sec, k, what] of [[0.04, 0.75, 'a tap'], [0.4, 0.75, 'let go before the second step'], [0.7, 1, 'at the second']]) { r = await hold({ sc_snap: 1 }, 'spear', sec); ok(r.n === 1 && near(r.cd / full, k, 0.01), `抜き打ち, ${what}: a cooldown of ${r.cd.toFixed(2)} s (${full.toFixed(2)} without)`); }
    { const a = (await hold({}, 'ult_judgement', 0.04)).cd, b = (await hold({ sc_snap: 1 }, 'ult_judgement', 0.04)).cd; ok(a > 0 && near(b / a, 1, 0.001), `  an ultimate's as ever (${b.toFixed(1)})`); }

    // ---------------- 早上がり
    for (const id of ['ult_inferno', 'ult_bladestorm', 'ult_bloodstorm', 'ult_phoenix', 'ult_bastion', 'ult_bell']) {
      // (弔いの鐘: a toll a press, the last of them ends it)
      const f = (b) => J(`T.clean(${S(b)}); T.foe(5); const sk = T.slot('${id}'), W = SC.T['${id}'], rest = () => (W.rest ? W.rest(sk) : W.left(sk).t * A.BELL_T);
        T.key(T.kc, true); T.run(0.05); T.key(T.kc, false); T.run(1.2); const on = W.on(sk); let left = 0, off = 0, n = 0, gone = false;
        while (n++ < 12 && W.on(sk) && !gone) { const cd = sk.cd; left = rest(); T.key(T.kc, true); T.run(0.05); T.key(T.kc, false); gone = !W.on(sk); off = cd - sk.cd; if (!gone) T.run(1.1); }
        return JSON.stringify({ on, left, off, gone, n });`);
      const a = await f({ sc_early: 1 }), z = await f({});
      ok(a.on && a.gone && a.left > 0.5 && near(a.off, 5 * a.left, 0.3) && z.gone && z.off < 0.12, `早上がり, ${id}: ended with ${a.left.toFixed(1)} s left, ${a.off.toFixed(1)} s off its cooldown (without the boon ${z.off.toFixed(2)})`);
    }

    // ---------------- すり足
    {
      r = await J(`const f = (b, hold) => { T.clean(b); T.slot('spear'); const w = G.BIND.forward[0]; T.key(w, true); if (hold) T.key(T.kc, true); T.run(0.7); const z = P.pos.z; T.run(0.3); const v = (z - P.pos.z) / 0.3, on = SC.active(); T.key(w, false); SC.putAway(); T.key(T.kc, false); return { v, on }; };
        const g = (b) => { T.clean(b); T.slot('spear'); const w = G.BIND.forward[0], s = G.BIND.sprint[0], c = G.BIND.crouch[0]; T.key(w, true); T.key(s, true); T.run(0.6); const ran = P.sprinting; T.key(T.kc, true); T.run(0.3); const run = P.sprinting; T.key(c, true); let slid = 0; T.run(0.25, () => { if (P.sliding) slid = Math.max(slid, P.speedH); }); const on = SC.active(); T.key(c, false); T.key(T.kc, false); T.run(0.1); const n = T.casts.length; G.input.clear(); return { ran, run, slid, on, n }; };
        return JSON.stringify({ w: f({}), a: f({}, true), b: f({ sc_light: 1 }, true), s0: g({}), s1: g({ sc_light: 1 }) });`);
      ok(!r.w.on && r.a.on && r.b.on && near(r.a.v / r.w.v, 0.6, 0.02) && near(r.b.v / r.w.v, 0.9, 0.02), `すり足: ${(r.b.v / r.w.v * 100).toFixed(0)}% of the walk while it is held (${(r.a.v / r.w.v * 100).toFixed(0)}% without)`);
      ok(r.s0.ran && !r.s0.run && !r.s0.slid && r.s1.ran && !r.s1.run && r.s1.slid > 4 && r.s1.on && r.s1.n === 1, `  no run, but a slide out of it, the skill still in hand and set off after (${S(r.s1)}; without the boon ${S(r.s0)})`);
    }

    // ---------------- 引き絞り
    for (const [id, sec, k, what] of [['spear', 1.2, 2, 'the third step'], ['spear', 0.7, 1.25, 'the second'], ['ult_judgement', 1.5, 1.4, 'an ultimate']]) { r = await hold({ sc_draw: 1 }, id, sec); ok(near(r.k, k, 0.001), `引き絞り, ${what}: x${r.k.toFixed(2)}`); }

    // ---------------- もう一息
    r = await hold({ sc_fourth: 1 }, 'spear', 6); ok(near(r.at[2], 0.5) && near(r.at[3], 1) && near(r.at[4], 2) && near(r.off, 3.5, 0.06) && r.n === 1 && near(r.k, 2.2, 0.001) && r.full === true, `もう一息: a fourth step at 2 s, off at 3.5 s, x2.2, gathered in full to its own upgrades (${S(r.at)}, ${r.off}, ${r.k}, ${r.full})`);
    ok(base.th && r.th && near(r.th.d / base.th.d, 2.2 / 1.6, 0.01) && r.th.s > base.th.s, `  what is thrown is as much stronger, and larger (${S([base.th, r.th])})`);
    r = await hold({ sc_fourth: 1 }, 'spear', 1.4); ok(r.lv === 3 && near(r.k, 1.6, 0.001), `  let go at 1.4 s it is the third step's (${r.lv}, x${r.k})`);
    r = await hold({ sc_fourth: 1, sc_quick: 1, sc_long: 1 }, 'spear', 6); ok(near(r.at[4], 1.6) && near(r.off, 5.1, 0.07), `  with 手早い仕込み and 長い息: at 1.6 s, off at 5.1 s (${r.at[4]}, ${r.off})`);
    r = await hold({ sc_fourth: 1, sc_draw: 1 }, 'spear', 2.2); ok(near(r.k, 2.75, 0.001), `  with 引き絞り: x${r.k}`);
    for (const id of ['ult_judgement', 'sk_rail']) { r = await hold({ sc_fourth: 1 }, id, 9); ok(!r.at[4] && r.lv === 3, `  none for ${id} (${S(r.at)})`); }
    {
      const f = async (id, sec) => J(`T.clean({ sc_fourth: 1 }); const e = T.foe(7); let fr = 0; const q = T.hold('${id}', ${sec}, 0.034); T.run(1.2, () => { fr = Math.max(fr, e.st.frozen || 0); }); return JSON.stringify({ d: T.hits.filter((h) => h.e === e).map((h) => h.d), fr, p: T.p, lv: q.lv });`);
      const a = await f('icespear', 0.04), z = await f('icespear', 2.2);
      ok(a.d.length >= 1 && z.d.length === a.d.length && near(z.d[0] / a.d[0], 2.2, 0.03), `  氷槍: ${z.d[0] && z.d[0].toFixed(0)} to the foe it strikes, ${a.d[0] && a.d[0].toFixed(0)} by a tap`);
      ok(a.fr > 0 && near(z.fr / a.fr, 2, 0.03), `  frozen twice as long, no more (${z.fr.toFixed(2)} s, ${a.fr.toFixed(2)} by a tap)`);
      const c = await f('fireball', 0.04), d = await f('fireball', 2.2), e = await f('chain', 0.04), g = await f('chain', 2.2);
      ok(near(d.p.r / (c.p ? c.p.r : 4.5), 1.4, 0.01) && g.p.n - (e.p ? e.p.n : 5) === 5, `  火球 1.4 times as wide (${d.p.r}), 連鎖雷 to five more (${g.p.n})`);
    }
    {
      const ids = await J('return JSON.stringify(Object.keys(SC.T).filter((i) => SC.canFour(i) && G.SKILL_BY_ID[i]));'); const bad = [];
      for (const id of ids) { let q; try { q = await J(`T.clean({ sc_fourth: 1 }); P.pitch = -0.1; for (const e of [T.foe(6), T.foe(7, 2)]) if ('${id}' === 'harvest') e.hp = e.maxHp * 0.05; const q = T.hold('${id}', 2.15, 1.2); return JSON.stringify(q);`); } catch (x) { bad.push(id + ' ' + String(x && x.message).slice(0, 120)); continue; } if (q.n !== 1 || q.lv !== 4 || q.full !== true || q.on || !(q.left > 0)) bad.push(id + ' ' + S(q)); }
      ok(ids.length >= 18 && !bad.length, `  every skill that has one (${ids.length}) held to it and set off once${bad.length ? ': ' + bad.join(' | ') : ''}`);
    }

    // ---------------- the card
    {
      r = await J("const f = (b, id) => { T.clean(b); return T.card(id); }; return JSON.stringify({ a: f({}, 'spear'), b: f({ sc_quick: 1 }, 'spear'), c: f({ sc_fourth: 1 }, 'spear'), d: f({ sc_fourth: 1, sc_quick: 1 }, 'fireball'), bare: SC.way('spear', true), now: SC.way('spear') });");
      ok(/1秒で最大/.test(r.a) && /0\.8秒で最大/.test(r.b) && /2秒で最大/.test(r.c) && /1\.6秒で最大/.test(r.d), 'the card: how long it takes in full, with the boons');
      const top = (t) => Math.max(...(t.match(/\d+(?=～|~|〜)|(?:～|~|〜)\s*\d+/g) || ['0']).map((x) => +x.replace(/\D/g, ''))), a = top(r.a), c = top(r.c);
      ok(a > 0 && near(c / a, 2.2 / 1.6, 0.03), `  its damage least to most: the most is the fourth step's (${a} → ${c})`);
      r = await J("T.clean({ sc_fourth: 1, sc_quick: 1 }); return JSON.stringify([SC.way('spear', true), SC.way('spear')]);"); ok(/^1秒で最大/.test(r[0][1]) && /^1\.6秒で最大/.test(r[1][1]), `  the codex's as it is without a boon (${r[0][1]} / ${r[1][1]})`);
    }
    await p.eval('__cb.done()');
    const errs = p.errs || []; ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(`${((Date.now() - T0) / 1000).toFixed(0)} s`); console.log(fails ? '\nCASTBOON TEST FAILED (' + fails + ')' : '\nCASTBOON TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
