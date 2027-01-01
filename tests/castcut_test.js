'use strict';
// What cuts a skill or an ultimate short: every one of them, those that are held or set down (js/skillcast.js SC.T) and those that only
// take a press, cut
//   next    by the area left, the hand still on its way and again a moment after it went off, with every upgrade of its own and held in full:
//           nothing it had still to do is done in the next area (no blow, blast, zone, shot, no picture of it), nothing of it stands there,
//           no leap or lunge goes on; what goes about with you may go on (ABOUT)
//   fall    by death at the same two moments and the lantern's restart: the same, and nothing at all goes on
//   hands   by another gun, the magazine, the blade, the flask, another skill, its slot given to another skill, being frozen solid, a pause, at the
//           same two moments: it goes off once at the most, its cooldown is begun if it did and untouched if not, the hand comes back and the
//           gun fires
//   slow    by nothing, at 20 frames a second: what is struck and what is made is as many as at 60
//   named   the flare of 支援砲撃 in the hand (its slot changed, death, a pause: its hiss), メテオ over a pause and over a real gate, a leap over a
//           gate, a lunge over a death
// and in all of them no blow, blast, zone or shot of a skill comes by the wall's clock (setTimeout), which runs on in a pause.
//   node tests/castcut_test.js [-v] [next] [fall] [hands] [slow] [named] [id ...]     parts of it (none named: all), or some skills alone
//   COOP_PORT: the port; CAST_ROOT: another copy of the game to try; CAST_MAX: no new try is begun after this many seconds
// The game's clock is stepped by hand and nothing is drawn. An area is left as GM.enterArea leaves it, but the next one is the same floor
// again (a world made for each of them would take a quarter of an hour); 'named' goes through real ones.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(process.env.CAST_ROOT || path.join(__dirname, '..'));
const PORT = +process.env.COOP_PORT || 9937, MAX = +process.env.CAST_MAX || 780;
const VERB = process.argv.includes('-v'), WORDS = process.argv.slice(2).filter((a) => a[0] !== '-');
const ALL = ['next', 'fall', 'hands', 'slow', 'named'], ONLY = WORDS.filter((a) => !ALL.includes(a)), NAMED = WORDS.filter((a) => ALL.includes(a));
const PARTS = NAMED.length ? NAMED : ONLY.length ? ALL.slice(0, 4) : ALL;
// they are about you, not on the ground: they go on in the next area for the time they have left (巻き戻し: cut short by it, it gives there what
// it was to give, js/rewind.js)
const ABOUT = 'ult_inferno ult_bloodstorm ult_phoenix ult_bladestorm ult_godfall ult_berserk ult_titan ult_shadow ult_overcharge ult_armory ult_bastion sk_shadow sk_scale thornarmor flight berserk haste ricostorm overload rewind'.split(' ');

function setup(OPT) {
  const GM = G.game, P = G.player, C = G.combat, A = G.abilities, SC = G.SkillCast, CA = G.CastAnim, I = G.input, W = G.weapons, E = G.enemies, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const K = (window.__k = { t: 0 }), HZ = 1 / 60;
  window.requestAnimationFrame = () => 0;
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; if (G.Post) G.Post.active = false;
  const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------------- a floor of its own, high over the area
  let home = null, foes = []; const HX = 44, POOL = [];
  const floor = () => {
    const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    w.addCollider(cx - HX, 119, cz - HX, cx + HX, 120, cz + HX, { surf: 'stone' }); home = V(cx, 120, cz + 6);
    GM.objective = null; GM.waves = null; E.clear(); POOL.length = 0; foes = [];
    if (G.Weather) { G.Weather.reset(); G.Weather.update = () => {}; }
  };
  floor();
  const plain = (d) => { try { const x = W.make(d.id), t = W.stats(x); return !W.isHeat(x) && !t.flame && !t.noReload && t.mag > 10 && t.reloadSeq !== 'shells'; } catch (e) { return false; } };
  const guns = G.WEAPONS.filter((d) => d.auto && !d.trait && /アサルト|サブマシンガン/.test(d.cat || '')).concat(G.WEAPONS).filter(plain).slice(0, 2);
  const arm = () => { P.weapons = guns.map((d) => W.make(d.id)); P.wIdx = 0; P.meleeMode = false; if (!P.melee) P.melee = W.makeMelee('m_machete'); W.equip(true); };
  arm();
  const buffs0 = new Map(P.buffs);

  // ---------------- the foes: they stand still and do not die
  const fd = G.ENEMY_BY_ID.skeleton_normal || G.ENEMIES[0];
  const STD = [[0, 6], [2.4, 6.5], [-2.4, 6.5], [3.2, 0.5], [-3.2, 0.5], [0, -3]];
  // (made once, put back as they were made for every try)
  const mkFoe = () => {
    const e = E.spawn(fd, 5, home.clone(), { noLoot: true, noSplit: true }); e.update = () => {}; e.state = 'chase'; e.atkCd = 1e9; e.noReward = true; e.maxHp = e.hp = 1e9; e.shield = e.maxShield = 0; e.hasLOS = true;
    const o = {}; for (const k of Object.keys(e)) if (e[k] === null || (typeof e[k] !== 'object' && typeof e[k] !== 'function')) o[k] = e[k];
    return { e, o, keys: new Set(Object.keys(e)), st: Object.assign({}, e.st), at: V() };
  };
  const fresh = (f) => { const e = f.e; for (const k of Object.keys(e)) if (!f.keys.has(k)) delete e[k]; Object.assign(e, f.o); for (const k of Object.keys(e.st)) if (!(k in f.st)) delete e.st[k]; Object.assign(e.st, f.st); e.alive = true; e.dying = e.removed = false; };
  const put = (o) => {
    while (POOL.length < STD.length) POOL.push(mkFoe());
    foes = STD.map((q, i) => { const f = POOL[i]; fresh(f); f.at.set(home.x + q[0], 120, home.z - q[1]); f.e.pos.copy(f.at); f.e.vel.set(0, 0, 0); f.e.model.group.position.copy(f.at); f.e.updateHits(); if (o && o.weak) f.e.hp = f.e.maxHp * 0.2; return f; });
    E.list.length = 0; for (const f of foes) E.list.push(f.e);
  };
  // (out of the list before the game clears it: their bodies are kept for the next try)
  const away = () => { for (const f of foes) { f.e.alive = false; f.e.removed = true; } foes = []; E.list.length = 0; };
  const kill0 = C.killEnemy; C.killEnemy = function (e) { if (foes.some((f) => f.e === e)) { e.hp = e.maxHp; return; } return kill0.apply(this, arguments); };

  // ---------------- what is done, written down while R is there (a blow that would have felled him counts as one, however often it falls: he does
  // not die here). late: what is done after the cut
  let R = null, cur = '', cut = false, wall = false;
  const newR = () => ({ went: 0, free: 0, n: { blow: 0, blast: 0, zone: 0, shot: 0, set: 0, mark: 0 }, took: {}, late: [], wall: [], errs: [], shots: 0 });
  const note = (k, what) => { if (!R) return; if (wall) R.wall.push(what); if (cut) R.late.push(what); else R.n[k]++; };
  const mine = (i) => ((i && i.sk) || C.curSk) === cur;
  const wrap = (o, k, f) => { const g = o && o[k]; if (typeof g !== 'function') return; o[k] = Object.assign(function () { return f.call(this, g, arguments); }, g); };
  wrap(C, 'damageEnemy', function (g, a) { const i = a[2], j = foes.findIndex((f) => f.e === a[0]); if (R && mine(i) && !(i && (i.src === 'react' || i.dot))) { note('blow', 'a blow'); if (!cut && j >= 0) R.took[j] = +a[1] >= a[0].hp ? R.took[j] || 1 : (R.took[j] || 0) + (+a[1] || 0); } return g.apply(this, a); });
  wrap(C, 'explode', function (g, a) { if (!(a[3] && a[3].enemy) && mine(a[3])) note('blast', 'a blast'); return g.apply(this, a); });
  wrap(C, 'zone', function (g, a) { if (mine(a[5])) note('zone', 'a zone ' + a[3]); return g.apply(this, a); });
  wrap(C, 'spawnProjectile', function (g, a) { if (a[0].owner === 'player' && mine(a[0].info)) note('shot', 'a shot ' + a[0].kind); return g.apply(this, a); });
  for (const k of ['addDecoy', 'spawnTurret', 'dropMine', 'addAlly']) wrap(C, k, function (g, a) { if (mine()) note('set', k); return g.apply(this, a); });
  // (pictures: only what is begun after the cut is of interest)
  const IDLE = /^(update|clear|init|warm|liveCount|auraTick|auraEnd|motesEnd|zoneEnd|zoneTick|ownersHere|novaTime|waveFront|ringPts|foeRef|foeOf|dbg|debug|heldNet|after$)/;
  for (const k of Object.keys(G.vfx)) if (typeof G.vfx[k] === 'function' && !IDLE.test(k) && !/Time$|Way$|Pts$|At$/.test(k)) wrap(G.vfx, k, function (g, a) { if (R && cut && cur && C.curSk === cur) R.late.push('vfx.' + k); return g.apply(this, a); });
  wrap(G.fx, 'telegraph', function (g, a) { if (R && cut && cur && C.curSk === cur) R.late.push('a warning on the floor'); return g.apply(this, a); });
  wrap(C, 'skOnCast', function (g, a) { const r = g.apply(this, a); if (r && R && a[0] === cur) R.free++; return r; }); // (now and then an upgrade of a skill gives it for no cooldown: 連撃の雷 and its like)
  wrap(G.buffs, 'emit', function (g, a) { if (a[0] === 'onSkill' && R && a[1] && a[1].skill && a[1].skill.id === cur) R.went++; return g.apply(this, a); });
  wrap(W, 'shoot', function (g, a) { if (R) R.shots++; return g.apply(this, a); });
  wrap(W, 'rapidShot', function (g, a) { if (R) R.shots++; return g.apply(this, a); }); // (its trigger's rounds are no shots of the gun, but the hand is free)
  if (G.ParaFx) wrap(G.ParaFx, 'kick', function (g, a) { if (R) R.shots++; return g.apply(this, a); }); // (爆撃's rockets: the same)
  const cerr = console.error; console.error = function (...a) { if (R) R.errs.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 260)); else cerr.apply(console, a); };
  // (while a try is on, the wall's clock goes with the game's: what is set by it comes in its time, and is known by it)
  const st0 = window.setTimeout; let timers = [], fake = false;
  window.setTimeout = function (f, ms, ...a) { if (!fake || typeof f !== 'function') return st0(f, ms, ...a); timers.push({ f: () => f(...a), at: K.t + (ms || 0) / 1000 }); return 0; };
  const due = () => { for (const q of timers.filter((x) => x.at <= K.t)) { timers.splice(timers.indexOf(q), 1); wall = true; try { q.f(); } catch (e) { if (R) R.errs.push('a timer: ' + String((e && e.stack) || e).slice(0, 240)); } finally { wall = false; } } };

  // ---------------- the keys and the clock
  const key = (c, d) => { if (d) { if (!I.keys[c]) I.pressed[c] = true; I.keys[c] = true; } else { if (I.keys[c]) I.released[c] = true; I.keys[c] = false; } };
  const btn = (q, d) => { if (d) { if (!I.mouse[q]) I.mpressed[q] = true; I.mouse[q] = true; } else { if (I.mouse[q]) I.mreleased[q] = true; I.mouse[q] = false; } };
  const hold = () => { for (const f of foes) { f.e.pos.copy(f.at); f.e.vel.set(0, 0, 0); } };
  const run = (sec, dt, f) => { dt = dt || HZ; for (let i = 0, n = Math.max(1, Math.round(sec / dt)); i < n; i++) { hold(); GM.step(dt, 1); K.t += dt; K.steps = (K.steps || 0) + 1; if (fake) due(); if (f && f() === false) return true; } return false; };
  const press = (c, sec, dt) => { key(c, true); run(sec || HZ * 2, dt); key(c, false); run(dt || HZ, dt); };

  let sk = null, slot = 1, kc = '', T = null, other = 'haste';
  let cls0;
  const paid = () => sk.cd > 0 || (cur === 'sk_sacrament' && G.Priest.faith() < G.Priest.max()) || (cur === 'sk_build' && G.Engineer.scrap() < G.Engineer.max()); // (神聖魔法 has no cooldown: faith is what it takes)
  const clean = (id, o) => {
    o = o || {}; R = null; cur = ''; cut = false; Math.random = seeded(4711);
    I.clear(); SC.putAway(); CA.stop(); if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } if (G.InvUI.isOpen()) G.InvUI.close();
    A.clearUltAuras(); for (const z of C.zones.slice()) { try { G.vfx.zoneEnd(z); } catch (e) { /* none */ } } C.clear(); G.fx.clear(); if (G.GrenHold) G.GrenHold.putAway(true); if (G.ItemAnim && G.ItemAnim.abort) G.ItemAnim.abort(); if (G.Elem) { if (P.elFrozen > 0) G.Elem.thawPlayer(true); }
    GM.slows.length = 0; GM.chronoT = 0; GM.objective = null; GM.waves = null; if (GM.run) GM.run.arrOut = true; GM.transitioning = false; GM.rewardPending = null; GM.areaCleared = false; GM.deathFrozen = false; GM.dev = { god: true, speed: 1 };
    P.dead = false; P.flask = G.Flask.max(); P.bladesT = 0; P.bladesUlt = false; P.leap = P.lunge = null; P.glideT = 0; P.invulnT = 0; P.os = 0; if (P.tShields) P.tShields.length = 0; P.pileState = null; P.elFrozen = 0; P.frzGrace = 0; P.dragT = 0; P.liftLock = P.duelLock = false; P.grapple.state = 'none'; P.st = {};
    if (cls0 === undefined) cls0 = P.cls; P.cls = id === 'sk_sacrament' ? 'priest' : id === 'sk_build' || id === 'ult_robot' ? 'engineer' : cls0; if (G.Engineer) { G.Engineer.reset(); G.Engineer.add(999); } if (G.Para) G.Para.reset(); if (P.cls === 'priest') G.Priest.add(999); // (神聖魔法 is a priest's alone, and wants faith)
    P.temps.clear(); P.buffs.clear(); for (const [k, n] of buffs0) P.buffs.set(k, n);
    if (o.augs) for (const b of G.SKILL_AUGS || []) if (b.skill === id && !/_(cd|dmg|charges|elCd)$/.test(b.id)) P.buffs.set(b.id, 1);
    P._skm = null; P.recalc(); P._skm = null; P.hp = P.stats.maxHp * 0.6;
    G.save.data.settings.castRelease = true; G.save.data.settings.autoSprint = false;
    if (P.weapons.length < 2 || P.weapons[0].id !== guns[0].id) arm(); if (P.meleeMode || P.wIdx !== 0) { P.meleeMode = false; P.wIdx = 0; W.equip(true); } W.switchT = 0; W.cool = 0; W.anim.throwT = 0; W.anim.melee = 0;
    for (const x of P.weapons) { x.reloading = false; x.mag = W.stats(x).mag; }
    P.pos.copy(home); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.12; P.grounded = true; P.crouching = P.sliding = P.sprinting = false;
    put({ weak: id === 'harvest' });
    while (P.skills.length < 5) P.skills.push(null);
    slot = G.SKILL_BY_ID[id].ult ? 0 : 1; kc = G.BIND['skill' + (slot + 1)][0]; T = SC.T[id];
    sk = P.skills[slot] = A.makeSlot(id); sk.cd = 0; P.skills[slot ? 0 : 1] = null; other = id === 'haste' ? 'berserk' : 'haste'; P.skills[2] = A.makeSlot(other); P.skills[2].cd = 0; P.skills[3] = P.skills[4] = null;
    run(0.1); P.pos.copy(home); P.vel.set(0, 0, 0); sk.cd = 0; R = newR(); cur = id;
  };
  // set off: pressed, held (full: as long as it has steps for), let go; one that takes several spots is given them. At its end the hand is on
  // its way (or it has gone off already)
  const off = (full, dt) => {
    const k = T && T.k, Q = T && T.pts; dt = dt || HZ;
    if (sk.id === 'ult_barrage') { press(kc, 0.05, dt); run(0.9, dt); btn(0, true); run(0.05, dt); btn(0, false); run(0.15, dt); return; }
    if (!T || k === 'finish') { key(kc, true); run(0.05, dt); key(kc, false); if (sk.id === 'sk_sacrament') run(dt, dt); if (sk.id === 'sk_build') { run(0.3, dt); btn(0, true); run(0.05, dt); btn(0, false); } if (G.WallAim.active()) { run(0.4, dt); btn(0, true); run(0.05, dt); btn(0, false); } return; }
    const s = k === 'charge' && full ? SC.steps(sk.id, true) : null, t = s ? s[s.length - 1] + 0.15 : k === 'charge' ? 0.05 : 0.3;
    for (let j = 0, n = Q ? Q.min : 1; j < n; j++) { if (j) { P.yaw += 0.35; run(0.1, dt); } key(kc, true); run(t, dt); key(kc, false); run(dt, dt); }
    if (Q && Q.max > Q.min) run((Q.idle || 0) + 0.1, dt, () => !!SC.now());
  };
  // until it has gone off, and s more
  const gone = (s, dt) => { run(0.7, dt, () => !R.went); if (s) run(s, dt); };

  // ---------------- the area left, as game.js setWorld and enterArea do it, for the same floor under another name
  const leave = () => {
    A.leaveAuras(); C.clear(); away(); G.fx.clear();
    const w = G.world.__own || G.world; G.world = Object.create(w, { __own: { value: w }, spawn: { value: { x: home.x, y: 120, z: home.z, yaw: 0 } } }); GM.area = GM.area % 9 + 1; if (G.Elem) G.Elem.clear();
    P.spawnAt(G.world); P.pos.copy(home);
  };
  const mk = () => { const q = G.scene.children.find((x) => x.name === 'castShown'); return !!(q && q.visible); };
  const stands = () => {
    const o = [], own = (l) => l.filter((x) => x.owner === 'player' || x.sk === cur).length;
    if (own(C.projectiles)) o.push('a shot'); if (own(C.zones)) o.push('a zone'); for (const k of ['mines', 'allies', 'decoys', 'walls', 'turrets']) if (C[k] && C[k].length) o.push(k);
    if (A.wires && A.wires().length) o.push('a wire'); if (A.rifts && A.rifts.length) o.push('a rift'); if (P.leap) o.push('a leap'); if (P.lunge) o.push('a lunge');
    if (A.auras.some((a) => !a.follow)) o.push('an aura on the ground'); if (A.tasks.some((q) => !q.stay)) o.push('steps still to come (' + A.tasks.filter((q) => !q.stay).length + ')');
    return o;
  };
  // the hand: down, nothing shown, and the gun fires
  // (a motion of both hands runs out by itself, in the time it has left; one of the left hand alone leaves the gun up, and it fires at once;
  // 突破 has the arms as long as it runs)
  const hand = (say, what) => {
    if (A.breaching && A.breaching()) run(9, 1 / 30, () => A.breaching());
    let c = CA.current(); const t0 = K.t, l0 = c ? c.dur - c.t : 0; if (c && !c.oneHand) run(Math.min(4, l0) + 0.3, 1 / 30, () => !!CA.current()); c = CA.current();
    if (c && !c.oneHand && !(T && T.k === 'finish')) say.push(`${what}: the arms are still at ${c.id} (${c.t.toFixed(2)} of ${c.dur.toFixed(2)} s, ${l0.toFixed(2)} s left ${(K.t - t0).toFixed(2)} s ago, time x${GM.timeScale})`);
    if (SC.now()) say.push(`${what}: still in hand`); if (P.castAim) say.push(`${what}: P.castAim`); if (mk()) say.push(`${what}: the lines on the floor`);
    if (A.rush || A.charge) say.push(`${what}: a rush still on`);
    if (P.meleeMode) W.switchTo(0); const w0 = P.weapon, n0 = R.shots, m0 = w0.mag; for (const x of P.weapons) if (x.reloading) x.reloadT = 0.001;
    let n = 0; while (n++ < 100 && R.shots === n0 && w0.mag === m0) { btn(0, n % 14 < 7); run(HZ); } btn(0, false);
    if (n >= 100 && !(G.EngRobot && G.EngRobot.riding())) say.push(`${what}: the gun does not fire (switch ${W.switchT.toFixed(2)}, throw ${W.anim.throwT.toFixed(2)}, ${CA.current() ? CA.current().id : 'no motion'}, state ${GM.state})`);
  };
  const uniq = (l) => { const m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return [...m].map(([k, n]) => (n > 1 ? `${k} x${n}` : k)).slice(0, 6).join(', '); };
  const WHEN = [['on its way', (full) => { off(full); }], ['a moment after', (full) => { off(full); gone(0.12); }]];

  K.ids = () => G.SKILLS.concat(G.ULTS).map((s) => s.id); K.name = (id) => (G.SKILL_BY_ID[id] || {}).name;
  const about = (id) => OPT.about.includes(id);
  const tail = (id, say, notes, what) => {
    if (R.wall.length) say.push(`${what}: by the wall's clock ${uniq(R.wall)}`); if (R.errs.length) say.push(`${what}: ${R.errs[0]}`);
    if (R.went > 1) say.push(`${what}: went off ${R.went} times`);
  };
  K.next = (id, say, notes) => {
    for (const [when, go] of WHEN) {
      clean(id, { augs: true }); go(true); const w = R.went; cut = true; leave();
      const s = stands(); if (s.length) say.push(`${when}: there in the next area: ${s.join(', ')}`);
      const cd = sk.cd; run(0.05); run(2.6, 1 / 30);
      if (R.late.length) (about(id) ? notes : say).push(`${when}: done in the next area: ${uniq(R.late)}`);
      if (!w && (R.went || paid())) say.push(`${when}: it had not gone off, and its cooldown is begun in the next area`); if (cur === 'sk_sacrament' || cur === 'sk_build') { if (!w) say.push(`${when}: it was not begun`); if (when === 'on its way' && paid()) say.push(`${when}: cut short, and what it took is not given back`); } else if (w && !R.free && !(paid() || sk.maxCharges)) say.push(`${when}: no cooldown (${cd})`);
      if (Math.hypot(P.pos.x - home.x, P.pos.z - home.z) > 1.2 && !about(id)) say.push(`${when}: moved ${Math.hypot(P.pos.x - home.x, P.pos.z - home.z).toFixed(1)} m in the next area`);
      tail(id, say, notes, when); hand(say, when);
    }
  };
  K.fall = (id, say, notes) => {
    for (const [when, go] of WHEN) {
      clean(id, { augs: true }); P.revives = 1; GM.saveRun(GM.area, 'combat'); go(true); cut = true;
      P.invulnT = 0; P.hp = 0; P.dead = true; P.deathT = 0; GM.lastCause = 'test';
      const t = window.setTimeout; window.setTimeout = () => 0; try { GM.playerDied(); } finally { window.setTimeout = t; }
      if (SC.now()) say.push(`${when}: still in hand as you fall`); if (A.flareHeld()) say.push(`${when}: the flare still in hand as you fall`);
      run(0.6, 1 / 30);
      const ea = GM.enterArea; GM.enterArea = (n) => { GM.area = n - 1; leave(); }; R.late.length = 0; away();
      try { GM.revive(); } finally { GM.enterArea = ea; } GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; P.pos.copy(home);
      const s = stands(); if (s.length) say.push(`${when}: there in the next life: ${s.join(', ')}`); if (A.flows.length) say.push(`${when}: ${A.flows.length} flows go on`); if (P.temps.size) say.push(`${when}: ${[...P.temps.keys()]} goes on`); if (A.auras.length) say.push(`${when}: an aura goes on`);
      run(0.05); run(2.2, 1 / 30);
      if (R.late.length) say.push(`${when}: done in the next life: ${uniq(R.late)}`); if (Math.hypot(P.pos.x - home.x, P.pos.z - home.z) > 1.2) say.push(`${when}: moved ${Math.hypot(P.pos.x - home.x, P.pos.z - home.z).toFixed(1)} m in the next life`);
      tail(id, say, notes, when); hand(say, when);
    }
  };
  const B = (a) => G.BIND[a][0];
  const CUTS = {
    'another gun': () => press(B('w2')), 'the magazine': () => { P.weapon.mag = Math.floor(P.weapon.mag / 2); press(B('reload')); }, 'the blade': () => press(B('w3')),
    'the flask': () => { P.hp = P.stats.maxHp * 0.3; press(B('flask')); }, 'another skill': () => press(B('skill3')), 'its slot given away': () => { P.skills[slot] = A.makeSlot(slot ? other : 'ult_meteor'); P.skills[slot].cd = 5; run(HZ * 2); },
    'frozen solid': () => { P.invulnT = 0; P.frzGrace = 0; G.Elem.freezePlayer(); run(0.4); G.Elem.thawPlayer(true); P.elFrozen = 0; },
    'a pause': () => { GM.state = 'paused'; G.emit('lockchange', false); for (let i = 0; i < 6; i++) G.game.frameN = (G.game.frameN | 0) + 1; GM.resume(); GM.state = 'playing'; run(HZ * 2); },
  };
  K.hands = (id, say, notes) => {
    for (const c in CUTS) for (const [when, go] of WHEN) {
      const what = `${c}, ${when}`; clean(id); const n0 = sk.charges; go(false); const w = R.went; CUTS[c](); run(1.4, 1 / 30);
      const spent = paid() || (sk.maxCharges && sk.charges < n0);
      if (R.went && !R.free && !spent) say.push(`${what}: went off and no cooldown`); if (!R.went && spent) say.push(`${what}: spent and did not go off`); if (w && R.went > w) say.push(`${what}: twice`);
      tail(id, say, notes, what); hand(say, what);
    }
  };
  K.slow = (id, say, notes) => {
    const L = [HZ, 0.05].map((dt) => { clean(id); off(false, dt); gone(3.6, dt); return { went: R.went, n: R.n, hit: Object.keys(R.took).length, sum: Object.values(R.took).reduce((a, x) => a + x, 0), errs: R.errs }; }), [a, b] = L;
    if (a.went !== b.went) say.push(`at 20 frames it goes off ${b.went} times, at 60 ${a.went}`);
    if (b.hit < a.hit) say.push(`at 20 frames ${b.hit} foes struck, at 60 ${a.hit}`);
    for (const k of ['blast', 'zone', 'shot', 'set']) if (b.n[k] < a.n[k]) say.push(`at 20 frames ${k} ${b.n[k]}, at 60 ${a.n[k]}`);
    if (a.sum > 0 && b.sum < a.sum * 0.85) say.push(`at 20 frames ${Math.round(b.sum)} dealt, at 60 ${Math.round(a.sum)}`);
    if (!a.went) say.push('it does not go off here');
  };
  K.run = (part, id) => { const say = [], notes = [], t0 = performance.now(); fake = true; timers = []; try { K[part](id, say, notes); } catch (e) { say.push('threw: ' + String((e && e.stack) || e).slice(0, 400)); } R = null; cur = ''; cut = false; fake = false; for (const q of timers.splice(0)) st0(q.f, 0); return { say, notes, ms: Math.round(performance.now() - t0) }; };

  // ---------------- named: real gates and a real pause
  K.h = { clean, off, gone, run, key, btn, press, leave, floor, hand, stands, R: () => R, cut: (b) => { cut = b; }, sk: () => sk, home: () => home, kc: () => kc };
  K.hiss = 0; wrap(G.sfx, 'flareHiss', function () { let on = true; K.hiss++; return { stop() { if (on) { on = false; K.hiss--; } } }; });
  return 1;
}

(async () => {
  const T0 = Date.now(), srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0, tried = 0;
  const sec = () => ((Date.now() - T0) / 1000).toFixed(0) + ' s';
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`), J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { const K = __k, H = K.h, P = G.player, A = G.abilities, C = G.combat, GM = G.game; ${js} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await sleep(500); await p.running(undefined, 120000);
    await p.eval('window.requestAnimationFrame = () => 0; 1'); await sleep(100); await p.eval(`(${setup})(${JSON.stringify({ about: ABOUT })}); 1`);
    console.log(`     ${sec()} ready`);
    const all = await J('return K.ids();'), ids = ONLY.length ? ONLY.filter((i) => all.includes(i)) : all;
    ok(!ONLY.length || ids.length === ONLY.length, `${ids.length} skills and ultimates`);
    const every = async (part) => {
      if (!PARTS.includes(part)) return;
      let bad = 0, n = 0;
      for (const id of ids) {
        if (Date.now() - T0 > MAX * 1000) { fails++; console.log(`FAIL ${part}: out of time (CAST_MAX ${MAX} s), not tried from ${id} on`); break; }
        const r = await J(`const r = K.run('${part}', '${id}'); r.name = K.name('${id}'); return r;`); tried++; n++;
        if (r.say.length) { bad++; fails++; console.log(`FAIL ${part} ${id} ${r.name} (${(r.ms / 1000).toFixed(1)} s)`); for (const s of r.say) console.log('       ' + s); } else if (VERB) console.log(`ok   ${part} ${id} ${r.name} (${(r.ms / 1000).toFixed(1)} s)`);
        if (VERB) for (const q of r.notes) console.log('       note ' + q);
      }
      console.log(`${bad ? 'FAIL' : 'ok  '} ${part}: ${n - bad} of ${n}   ${sec()}`);
    };
    await every('next'); await every('fall');
    if (PARTS.includes('named')) {
      let r; const one = async (what, f) => { try { await f(); } catch (e) { ok(false, `${what} threw: ${String((e && e.message) || e).slice(0, 400)}`); } };
      // ---- the flare in the hand
      const flare = "H.clean('ult_barrage'); K.hiss = 0; H.press(H.kc()); H.run(1.1); const a = [A.flareHeld(), K.hiss];";
      await one('the flare, its slot', async () => { r = await J(`${flare} P.skills[0] = A.makeSlot('ult_meteor'); P.skills[0].cd = 0; H.run(0.1); const b = [A.flareHeld(), K.hiss, P.skills[0].cd]; H.btn(0, true); H.run(0.1); H.btn(0, false); H.run(1); return [a, b, H.R().went, C.projectiles.length];`);
      ok(r[0][0] && r[0][1] === 1 && !r[1][0] && r[1][1] === 0 && r[1][2] === 0 && !r[2], `支援砲撃: its slot changed with the flare in the hand: put away, nothing spent (${JSON.stringify(r)})`); });
      await one('the flare, a pause', async () => { r = await J(`${flare} G.emit('lockchange', false); const b = K.hiss; H.run(0.1); return [a, b, A.flareHeld(), K.hiss];`);
      ok(r[0][1] === 1 && r[1] === 0 && r[2] && r[3] === 1, `the game stopped: its hiss too, and heard again after (${JSON.stringify(r)})`); });
      await one('the flare, a fall', async () => { r = await J(`${flare} P.revives = 1; P.hp = 0; P.dead = true; const t = window.setTimeout; window.setTimeout = () => 0; try { GM.playerDied(); } finally { window.setTimeout = t; } const b = [A.flareHeld(), K.hiss]; P.dead = false; GM.state = 'playing'; return [a, b];`);
      ok(r[0][1] === 1 && !r[1][0] && r[1][1] === 0, `fallen: it goes from the hand (${JSON.stringify(r)})`); });
      // ---- メテオ: a pause does not bring them down, a real gate leaves them behind
      await one('meteor', async () => { await J("H.clean('meteor', { augs: true }); H.off(false); H.gone(0.06); return 1;"); const m0 = await J('return H.R().n.blast;'); await sleep(2200); const m1 = await J('return H.R().n.blast;'); await J('H.run(2.6); return 1;'); const m2 = await J('return H.R().n.blast;');
      ok(m0 === 0 && m1 === 0 && m2 === 4, `メテオ with 流星群: none comes down while the game stands still (${m0}, ${m1}; then ${m2} of 4)`); });
      const GATES = [['meteor', 2], ['spikes', 3], ['ult_tsunami', 4], ['sk_mortar', 2], ['ult_train', 3]];
      for (const [id, to] of GATES) await one(id + ' and a gate', async () => {
        await J(`H.clean('${id}', { augs: true }); H.off(true); H.gone(0.12); H.cut(true); GM.enterArea(${to}, 'combat'); G.enemies.clear(); return 1;`); await p.until('!G.game._warming', 60000); await sleep(1200);
        r = await J("GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; const s = H.stands(); for (let i = 0; i < 40; i++) { G.enemies.clear(); GM.waves = null; H.run(0.1); } const o = { s, late: H.R().late, went: H.R().went, wall: H.R().wall }; H.floor(); return o;");
        ok(r.went === 1 && !r.s.length && !r.late.length && !r.wall.length, `${id} and a real gate: nothing of it in the next area (${JSON.stringify(r).slice(0, 240)})`);
      });
      // ---- a leap in the air over a gate; a lunge under way over a death
      await one('a leap', async () => { r = await J("H.clean('leap'); P.leap = { t: 0, r: 4, dmg: 100, sk: 'leap' }; P.pos.y += 6; P.grounded = false; H.run(0.1); H.cut(true); H.leave(); P.pos.y += 3; P.grounded = false; H.run(2); return [!!P.leap, H.R().late];");
      ok(!r[0] && !r[1].length, `a leap over a gate does not land in the next area (${JSON.stringify(r)})`); });
      await one('a lunge', async () => { r = await J("H.clean('blink'); const h = H.home(); P.lunge = { t: 0, from: P.pos.clone(), via: null, to: h.clone().setX(h.x + 9), e: { alive: false, pos: h.clone() }, dmg: 1, sk: 'blink' }; H.run(1 / 60); const x0 = P.pos.x - h.x; A.clearUltAuras(); P.pos.copy(h); H.run(0.4); return [x0, P.pos.x - h.x, !!P.lunge];");
      ok(r[0] > 0.05 && Math.abs(r[1]) < 0.1 && !r[2], `a lunge does not go on in the next life (${JSON.stringify(r)})`); });
    }
    await every('slow'); await every('hands');
    ok(!p.errs.length, 'no errors on the page ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));
    console.log(`     ${sec()} ${JSON.stringify(await J('return { steps: K.steps };'))}`);
  } catch (e) { fails++; console.log('FAIL threw: ' + (e.stack || e)); } finally { ch.close(); srv.close(); }
  console.log(`${sec()}  ` + (fails ? `CASTCUT TEST FAILED (${fails})` : `CASTCUT TEST PASSED (${tried})`));
  process.exit(fails ? 1 : 0);
})();
