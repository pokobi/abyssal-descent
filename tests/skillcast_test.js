'use strict';
// How every skill and ultimate is set off by its key (js/skillcast.js, its table SC.T: skillcast_t.js, skillcast_a.js - _d.js). Every entry
// of the table is tried, whatever it is, so one added to it is tried from then on; its kind is held against the plan (PLAN below).
//   every one   a short press does what the skill did before it had an entry (the same blows, blasts, zones, shots, their strength and
//               reach); it goes off once, its cooldown begun once; put away half way (the sights, another gun, a reload, another skill,
//               death, a screen opened, frozen solid; a placed one's own key too) nothing is spent, the gun fires again, nothing is left
//               on the floor, round the crosshair or in the hand, and the key held on does not take it up again till it is pressed anew
//   charge      the steps come at their times and there is no fourth; the strength of each is SC.K's (none where the entry has dmg: false);
//               what is to grow (up, time, the ways of the two rushes) grows as far in what lands; no shot while it is held, a walk
//               and a jump are
//   place       what it does is where it was shown (0.5 m), the view turned at once after; where it cannot go nothing goes off or is spent;
//               held and let go with the setting castRelease and on a phone; fire held on after it is not the gun's. One set at several spots
//               (T.pts: 迫撃砲, ワイヤートラップ, 列車砲) is given as many as it needs at the least
//   peek        a press goes off at once; held and let go you end where it was shown
//   finish      deaf to its key for 0.6 s; then the key ends it with one last blow, once; left alone it lasts its time. One with several
//               (T.left: 弔いの鐘) gives one a press, as many as it has. 爆撃 and 連続射撃 (OPTS.over) have no last blow: their key, once they have
//               gone on for a moment, only puts an end to them
//   two of: no cooldown (残響詠唱, 連撃の雷), charges, one of its own upgrades - picked at random (SEED), it still goes off, and again
//   200 of them taken in hand, and set off, leave no geometry, texture or object behind
//   a phone's page: the skills' one button flicked a skill's own way, held there under the finger that slides to aim, then lifted; put away
//               over the mark 解除 and by the sights' button
//   node tests/skillcast_test.js [-v] [skills] [ults] [leak] [phone] [id ...]     parts of it (none named: all), or some skills alone
//   COOP_PORT: the port; SEED: the picks; CAST_ROOT: another copy of the game to try
// The game's clock is stepped by hand and nothing is drawn (but for the count of what is left behind).
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(process.env.CAST_ROOT || path.join(__dirname, '..'));
const PORT = +process.env.COOP_PORT || 9923;
const VERB = process.argv.includes('-v'), WORDS = process.argv.slice(2).filter((a) => a[0] !== '-');
const SEED = +process.env.SEED || (Date.now() % 100000);
const ALL = ['skills', 'ults', 'leak', 'phone'], ONLY = WORDS.filter((a) => !ALL.includes(a)), NAMED = WORDS.filter((a) => ALL.includes(a));
const PARTS = NAMED.length ? NAMED : ONLY.length ? ['skills', 'ults', 'leak'] : ALL;

// The plan (docs/skill_cast_spec.md, 2026-12-23). n: what its number is at each step; run: how far it goes (m); flat: its strength stays
const PLAN = {
  charge: 'spear icespear fireball waterbolt magnet sk_pile chain chain2 shockwave emp frostnova holynova drain harvest quake groundpound anchorstorm sk_shieldrush sk_net sk_rail ult_judgement ult_cryo ult_execution ult_mark ult_bandolier sk_missile',
  place: 'firestorm toxic sk_acid arrowrain whirlpool grasp gravity meteor healaura turret decoy summon mines spikes sk_rift sk_mortar sk_wire ult_meteor ult_blackhole ult_sanctuary ult_legion ult_tsunami ult_orbital ult_train ult_satchel',
  peek: 'blink leap',
  finish: 'ult_inferno ult_bladestorm ult_bloodstorm ult_phoenix ult_bastion ult_bell ult_bombrun sk_rapid',
};
const KIND = {}; for (const k in PLAN) for (const id of PLAN[k].split(' ')) KIND[id] = k;
const OPTS = {
  n: { chain: [5, 6, 8], chain2: [10, 12, 15], anchorstorm: [6, 7, 9] },
  run: { sk_shieldrush: [8, 9.5, 12] },
  over: { ult_bombrun: 0.6, sk_rapid: 0.4 },   // (ended by their key with no last blow; s they are deaf to it)
  flat: ['harvest', 'sk_net', 'ult_execution', 'ult_mark', 'ult_bandolier', 'sk_missile'],
};

function setup(OPT) {
  const GM = G.game, P = G.player, C = G.combat, A = G.abilities, SC = G.SkillCast, CA = G.CastAnim, I = G.input, W = G.weapons, E = G.enemies, V = (x, y, z) => new THREE.Vector3(x, y, z), DT = 1 / 60;
  const K = (window.__c = { t: 0 });
  window.requestAnimationFrame = () => 0;
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  const draw = G.renderer.render, blank = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); };
  const post = G.Post ? G.Post.active : false;
  K.drawing = (on) => { G.renderer.render = on ? draw : blank; if (G.Post) G.Post.active = on ? post : false; };
  K.drawing(false);
  // (the same run of numbers for every try, so two tries differ by what is tried alone)
  const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = seeded(OPT.seed);
  // (a blow set for later by the wall's clock comes by the game's here)
  A.later = (id, fn, ms) => A.task(fn, ms / 1000, id);

  // ---------------- a floor of its own, high over the area: nothing in the way, the same for every try
  const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, Y = 120, HX = Math.min(48, (b.x1 - b.x0) / 2), HZ = Math.min(48, (b.z1 - b.z0) / 2);
  // (some fields bar the air over their trees, roofs and rocks, up to 500 m: taken out where the floor is to be)
  for (const c of w.query(cx - HX, Y - 1, cz - HZ, cx + HX, Y + 60, cz + HZ)) w.removeCollider(c);
  w.addCollider(cx - HX, Y - 1, cz - HZ, cx + HX, Y, cz + HZ, { surf: 'stone' });
  const home = V(cx, Y, cz + Math.min(8, HZ * 0.3));
  K.floor = [HX, HZ];
  GM.objective = null; GM.waves = null; E.clear();
  if (G.Weather) { G.Weather.reset(); G.Weather.update = () => {}; }   // (a storm's bolts and the rain's water find the foes up here too)
  const plain = (d) => { try { const x = W.make(d.id), t = W.stats(x); return !W.isHeat(x) && !t.flame && !t.noReload && t.mag > 10 && t.reloadSeq !== 'shells'; } catch (e) { return false; } };
  const guns = G.WEAPONS.filter((d) => d.auto && !d.trait && /アサルト|サブマシンガン/.test(d.cat || '')).concat(G.WEAPONS).filter(plain).slice(0, 2);
  P.weapons = guns.map((d) => W.make(d.id)); while (P.weapons.length < 2) P.weapons.push(W.make(guns[0].id)); P.wIdx = 0; P.meleeMode = false; W.equip(true);
  if (!P.melee) P.melee = W.makeMelee('m_machete');
  const buffs0 = new Map(P.buffs);

  // ---------------- the foes: made once, put back as they were made for every try. They stand still and do not die
  const POOL = [], fd = G.ENEMY_BY_ID.skeleton_normal || G.ENEMIES[0];
  let on = [];
  const mkFoe = () => {
    const e = E.spawn(fd, 5, home.clone().add(V(0, 0, -5)), { noLoot: true, noSplit: true }); e.update = () => {}; e.state = 'chase'; e.atkCd = 1e9; e.noReward = true; e.maxHp = e.hp = 1e9; e.shield = e.maxShield = 0; e.hasLOS = true;
    const o = {}; for (const k of Object.keys(e)) if (e[k] === null || (typeof e[k] !== 'object' && typeof e[k] !== 'function')) o[k] = e[k];
    return { e, o, keys: new Set(Object.keys(e)), st: Object.assign({}, e.st), at: V() };
  };
  const fresh = (f) => { const e = f.e; for (const k of Object.keys(e)) if (!f.keys.has(k)) delete e[k]; Object.assign(e, f.o); for (const k of Object.keys(e.st)) if (!(k in f.st)) delete e.st[k]; Object.assign(e.st, f.st); e.alive = true; e.dying = false; };
  // ats: where from home, [right, ahead]
  // (o.shield: with a shield up; o.weak: near their end)
  const foes = (ats, o) => {
    while (POOL.length < ats.length) POOL.push(mkFoe());
    on = ats.map((q, i) => { const f = POOL[i]; fresh(f); f.at.set(home.x + q[0], Y, home.z - q[1]); f.e.pos.copy(f.at); f.e.vel.set(0, 0, 0); f.e.model.group.position.copy(f.at); f.e.updateHits(); if (o && o.shield) f.e.shield = f.e.maxShield = 1e8; if (o && o.weak) f.e.hp = f.e.maxHp * 0.2; return f; });
    E.list.length = 0; for (const f of on) E.list.push(f.e);
  };
  const STD = [[0, 6], [2.4, 6.5], [-2.4, 6.5], [3.2, 0.5], [-3.2, 0.5], [0, -3]], MANY = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) MANY.push([(i - 2.5) * 1.3 + 0.17 * r + 0.03 * i * i, 3 + r * 1.4 + 0.07 * i]);   // (askew: no two as near as each other)
  const kill0 = C.killEnemy;
  C.killEnemy = function (e) { if (POOL.some((f) => f.e === e)) { if (R) { R.kills++; R.fell[on.findIndex((f) => f.e === e)] = 1; } e.hp = e.maxHp; return; } return kill0.apply(this, arguments); };

  // ---------------- what a cast does, written down (for OBS s from the moment it goes off)
  let R = null, cur = '', inX = 0, OBS = 2.4, ends = 0;
  const newR = () => ({ went: 0, at: -1, d: [], x: [], z: [], p: [], q: [], m: [], mk: [], heal: 0, took: {}, fell: {}, kills: 0, num: null, stun: 0, frz: 0, lvT: {}, top: 0, errs: [], shots: 0 });
  const open = () => R && R.at >= 0 && K.t <= R.at + OBS;
  const mine = (i) => ((i && i.sk) || C.curSk) === cur;
  const wrap = (o, k, f) => { const g = o && o[k]; if (typeof g !== 'function') return; o[k] = function () { return f.call(this, g, arguments); }; };
  const idx = (e) => on.findIndex((f) => f.e === e);
  const P2 = (v) => (v ? [+v.x.toFixed(3), +v.z.toFixed(3)] : null);
  // (a cast that has not said yet that it went off is counted from its first blow: what it does and the word of it come in one frame)
  const late = (k, v) => { if (!R || (R.at >= 0 && !open())) return; if (R.at < 0 && C.curSk !== cur) return; R[k].push(v); };
  wrap(C, 'damageEnemy', function (g, a) {
    const e = a[0], i = a[2], h0 = e.hp, m = mine(i) && !(i && (i.src === 'react' || i.dot));
    if (m && !inX) late('d', { a: +a[1] || 0, e: idx(e), t: K.t });
    const r = g.apply(this, a), j = idx(e); if (open() && j >= 0) R.took[j] = (R.took[j] || 0) + Math.max(0, h0 - e.hp);
    return r;
  });
  wrap(C, 'explode', function (g, a) { if (!(a[3] && a[3].enemy) && mine(a[3])) late('x', { r: a[1], a: a[2], p: P2(a[0]), t: K.t }); inX++; try { return g.apply(this, a); } finally { inX--; } });
  wrap(C, 'zone', function (g, a) { if (mine(a[5])) late('z', { r: a[1], dur: a[2], k: a[3], a: a[4] || 0, p: P2(a[0]), t: K.t }); return g.apply(this, a); });
  wrap(C, 'spawnProjectile', function (g, a) { const o = a[0]; if (o.owner === 'player' && mine(o.info)) late('p', { k: o.kind, a: o.dmg || 0, r: o.explode || 0, sp: o.vel ? o.vel.length() : 0, w: o.vel ? Math.atan2(o.vel.x, -o.vel.z) * 57.3 : 0, t: K.t }); return g.apply(this, a); });
  wrap(G.vfx, 'foeMark', function (g, a) { late('mk', idx(typeof a[0] === 'object' ? a[0] : E.list.find((e) => e._nid === a[0]))); return g.apply(this, a); });
  wrap(C, 'heal', function (g, a) { if (open() || (R && R.at < 0 && C.curSk === cur)) R.heal += a[0]; return g.apply(this, a); });
  for (const k of ['addDecoy', 'spawnTurret', 'dropMine']) wrap(C, k, function (g, a) { late('m', { k, p: P2(a[0]), t: K.t }); return g.apply(this, a); });
  wrap(C, 'addAlly', function (g, a) { const r = g.apply(this, a), o = r || a[0]; late('m', { k: 'ally', p: P2(o && (o.pos || (o.mesh && o.mesh.position))), t: K.t }); return r; });
  wrap(E, 'spawn', function (g, a) { late('m', { k: 'spawn', p: P2(a[2]), t: K.t }); return g.apply(this, a); });
  wrap(E, 'inRadius', function (g, a) { if (R && C.curSk === cur && cur) late('q', a[1]); return g.apply(this, a); });
  wrap(A, 'radial', function (g, a) { late('q', a[1]); return g.apply(this, a); });
  wrap(A, 'scaleP', function (g, a) { const r = g.apply(this, a); if (R && !R.num && !a[1] && C.curSk === cur && a[0] && a[0].id === cur) R.num = Object.assign({}, r); return r; });
  wrap(G.buffs, 'emit', function (g, a) { if (a[0] === 'onSkill' && R && a[1] && a[1].skill && a[1].skill.id === cur) { R.went++; if (R.at < 0) R.at = K.t; } return g.apply(this, a); });
  // 残響詠唱: its one time in four, come up when asked for
  let echo = false;
  wrap(A, 'consume', function (g, a) { if (!echo) return g.apply(this, a); const r0 = Math.random; Math.random = () => 0.1; try { return g.apply(this, a); } finally { Math.random = r0; } });
  wrap(W, 'shoot', function (g, a) { if (R) R.shots++; return g.apply(this, a); });
  const cerr = console.error; console.error = function (...a) { if (R) R.errs.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 260)); else cerr.apply(console, a); };
  // (a gun whose shot goes round W.shoot is seen by its magazine)
  const rounds = () => P.weapon.mag;

  // ---------------- the keys and the clock
  const key = (c, d) => { if (d) { if (!I.keys[c]) I.pressed[c] = true; I.keys[c] = true; } else { if (I.keys[c]) I.released[c] = true; I.keys[c] = false; } };
  const btn = (q, d) => { if (d) { if (!I.mouse[q]) I.mpressed[q] = true; I.mouse[q] = true; } else { if (I.mouse[q]) I.mreleased[q] = true; I.mouse[q] = false; } };
  const step = (n) => {
    for (let i = 0; i < (n || 1); i++) {
      for (const f of on) { f.e.pos.copy(f.at); f.e.vel.set(0, 0, 0); }
      GM.step(DT, 1); K.t += DT; K.steps = (K.steps || 0) + 1;
      if (R) { const S = SC.now(); if (S) { R.top = Math.max(R.top, S.lv); if (S.lv > 1 && !R.lvT[S.lv]) R.lvT[S.lv] = S.t; } if (open() || R.at < 0) for (const f of on) { const s = f.e.st; if (s.stun > R.stun) R.stun = s.stun; if (s.frozen > R.frz) R.frz = s.frozen; } }
    }
  };
  const sec = (t) => step(Math.max(1, Math.round(t / DT)));
  let slot = 1, sk = null, kc = '';
  const clean = (id, o) => {
    o = o || {}; R = null; cur = ''; echo = false;
    I.clear(); SC.putAway(); CA.stop(); A.clearUltAuras(); for (const z of C.zones.slice()) { try { G.vfx.zoneEnd(z); } catch (e) { /* none */ } } C.clear(); G.fx.clearTelegraphs();
    if (G.InvUI.isOpen()) G.InvUI.close();
    GM.slows.length = 0; GM.chronoT = 0; GM.objective = null; GM.waves = null; GM.transitioning = false; GM.rewardPending = null; GM.areaCleared = false; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.dev = { god: true, speed: 1 };
    P.dead = false; P.bladesT = 0; P.bladesUlt = false; P.leap = P.lunge = null; P.invulnT = 0; P.os = 0; if (P.tShields) P.tShields.length = 0; P.pileState = null; P.elFrozen = 0; P.frzGrace = 0; P.glideT = 0; P.dragT = 0; P.grapple.state = 'none'; for (const k in P.st) if (typeof P.st[k] === 'number') P.st[k] = 0;
    P.temps.clear(); P.buffs.clear(); for (const [k, n] of buffs0) P.buffs.set(k, n); for (const k of o.buffs || []) P.buffs.set(k, 1); P._skm = null; P.recalc(); P._skm = null;
    P.hp = P.stats.maxHp * 0.3; P._lsB = undefined;
    G.save.data.settings.castRelease = !!o.rel; document.documentElement.classList.toggle('m', !!o.m);
    // (a PC's page with a phone's name on it: its columns stand as a PC has them, and are not to be put in a phone's order - a real phone's page is below)
    { const HL = G.HudLay; window.__ad = window.__ad || HL.adopt; HL.adopt = o.m ? () => {} : window.__ad; }
    if (P.meleeMode || P.wIdx !== 0) { P.meleeMode = false; P.wIdx = 0; W.equip(true); } W.switchT = 0; W.cool = 0; W.anim.throwT = 0; W.anim.melee = 0;
    for (const x of P.weapons) { x.reloading = false; x.mag = W.stats(x).mag; }
    P.pos.copy(home); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = o.pitch || 0; P.grounded = true; P.crouching = P.sliding = false;
    foes(o.foes === undefined ? STD : o.foes, { shield: o.shield, weak: id === 'harvest' });
    Math.random = seeded(4711);
    slot = G.SKILL_BY_ID[id].ult ? 0 : 1; kc = G.BIND['skill' + (slot + 1)][0];
    while (P.skills.length < 4) P.skills.push(null);
    sk = P.skills[slot] = A.makeSlot(id); sk.cd = 0; P.skills[slot ? 0 : 1] = null; P.skills[2] = A.makeSlot('haste'); P.skills[2].cd = 0; P.skills[3] = null;
    step(3); P.pos.copy(home); P.vel.set(0, 0, 0);
    sk.cd = 0; R = newR(); cur = id;
  };
  K.clean = clean;

  // ---------------- what is left over
  const props = () => { const r = CA.rig && CA.rig(); let n = 0; if (r) for (const a of [r.L, r.R]) if (a && a.hand) n += a.hand.children.length; return n; };
  const left = (T) => {
    const o = [], q = G.scene.children.find((x) => x.name === 'castShown');
    if (SC.now()) o.push('still in hand');
    if (q && q.visible) o.push('the lines on the floor');
    if (T._gh && T._gh.parent) o.push('its ghost');
    const a = document.getElementById('cast-arc'); if (a && a.classList.contains('on')) o.push('the arc');
    const h = document.getElementById('gren-hint'); if (h && h.classList.contains('on')) o.push('the keys shown');
    if (P.castAim) o.push('P.castAim');
    return o;
  };

  // ---------------- taken in hand by its press, set off by fire: one shot, or one for each spot it needs (T.pts), then its key where it takes more
  // SPOTS: where, [right, ahead] from home; one that is not here is set where the view is
  const SPOTS = { sk_wire: [[-3, 6], [3, 6]] };
  const lookTo = (q) => { const e = P.eyePos(), dx = home.x + q[0] - e.x, dz = home.z - q[1] - e.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(Y - e.y, Math.hypot(dx, dz)); };
  const turnTo = (id, j) => { const q = (SPOTS[id] || [])[j]; if (q) { lookTo(q); step(2); } };
  const setOff = (id, o) => {
    const Q = SC.T[id].pts, n = Q ? Q.min : 1; o = o || {};
    for (let j = 0; j < n; j++) { const l = j === n - 1; turnTo(id, j); if (l && o.last) o.last(); btn(0, true); step(1); if (l && o.next) o.next(); if (!l || !o.keep) btn(0, false); step(1); }
    if (Q && Q.max > n) { key(kc, true); step(1); key(kc, false); step(1); }
  };

  // ---------------- one try. how: { hold: s } let go after s, { fire: s } fired s after the press, { base: true } with no entry at all
  const T0 = {};
  const go = (id, how, o) => {
    clean(id, o); OBS = (o && o.obs) || 2.4;
    const Q = SC.T[id].pts;
    if (how.base) { T0[id] = SC.T[id]; delete SC.T[id]; }
    try {
      key(kc, true); step(1);
      if (how.base) { step(1); key(kc, false); step(1); }
      else if (how.hold !== undefined) {
        const n = Math.round(how.hold / DT), m = Q ? Q.min : 1, each = !SPOTS[id] && how.each;
        for (let j = 0; j < m; j++) { if (j) { step(3); key(kc, true); step(1); } const q = (SPOTS[id] || [])[j]; if (q) lookTo(q); for (let i = 1; i < n; i++) { if (each) each(i * DT); step(1); } if (j === m - 1 && how.last) how.last(); key(kc, false); step(1); }
        if (how.next) how.next();
      } else { step(1); key(kc, false); const n = Math.round((how.fire || 0.2) / DT); for (let i = 2; i < n; i++) { if (how.each) how.each(i * DT); step(1); } setOff(id, how); }
      // (a throw goes off as the hand comes through: 0.12 s at the most; one that takes more spots waits its while for them)
      for (let i = 0; i < 14 + (Q && Q.idle ? Q.idle / DT : 0) && R.at < 0; i++) step(1);
      if (R.at >= 0) while (K.t < R.at + OBS) step(1);
    } finally { if (how.base) { SC.T[id] = T0[id]; } btn(0, false); }
    // (what was thrown and is there still: mines, on their way and lying; the stakes of a wire)
    R.rest = C.projectiles.filter((q) => q.owner === 'player').concat(C.mines).map((q) => ({ p: P2(q.pos) })).concat((A.wires ? A.wires() : []).flatMap((q) => [{ p: P2(q.a) }, { p: P2(q.b) }]));
    R.cd = sk.cd; R.ch = sk.maxCharges ? sk.charges : null; R.pos = P.pos.clone();
    return R;
  };

  // ---------------- compared
  const near = (a, b2, k) => Math.abs(a - b2) <= (k || 0.01) * Math.max(1e-6, Math.abs(a), Math.abs(b2));
  const max = (l, k) => l.reduce((m, x) => Math.max(m, k ? x[k] : x), 0);
  const F = (v) => (Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(2));
  // the two did the same: each list as long, each figure the same
  // (whom an ally goes for is its own choice: only how hard it strikes)
  // (what falls at the very end of the watch may be in the one and not in the other, by a frame: not counted then. sp: a throw's own hand
  // puts a few hundredths into its speed)
  function differ(a, b2) {
    const o = [], one = (k, f, tol, cut) => {
      const g = (r) => r[k].filter((x) => !cut || x.t === undefined || x.t - r.at < OBS - cut).map(f).sort((x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; }), p = g(a), q = g(b2);
      if (p.length !== q.length) return `${k}: ${p.length} / ${q.length}`;
      for (let i = 0; i < p.length; i++) if (p[i].some((v, j) => (typeof v === 'number' ? !near(v, q[i][j], tol[j] || 0.01) : v !== q[i][j]))) return `${k}: ${JSON.stringify(p[i])} / ${JSON.stringify(q[i])}`;
      return null;
    }, L = (k, f, tol) => { const q = one(k, f, tol || []); if (q && one(k, f, tol || [], 0.2) && one(k, f, tol || [], 0.45)) o.push(q); };
    L('d', a.m.some((x) => x.k === 'ally') ? (x) => [F(x.a)] : (x) => [x.e, F(x.a)]); L('x', (x) => [F(x.r), F(x.a)]); L('z', (x) => [x.k, F(x.r), F(x.dur), F(x.a)]); L('p', (x) => [x.k, F(x.a), F(x.r), x.k === 'mine' && x.sp > 7.5 && x.sp < 11.5 ? 9 : F(x.sp)], [0, 0, 0, 0.08]); /* (a mine is thrown at 7 to 10 m/s, whichever comes) */ L('m', (x) => [x.k]);
    if (a.mk.join() !== b2.mk.join()) o.push(`marked: ${a.mk} / ${b2.mk}`);
    if (Math.abs(a.heal - b2.heal) > 0.6 + 0.02 * Math.max(a.heal, b2.heal)) o.push(`healed: ${F(a.heal)} / ${F(b2.heal)}`);
    if (!near(a.stun, b2.stun, 0.05)) o.push(`stun: ${F(a.stun)} / ${F(b2.stun)}`);
    if (!near(a.frz, b2.frz, 0.05)) o.push(`frozen: ${F(a.frz)} / ${F(b2.frz)}`);
    return o;
  }
  const did = (r) => r.d.length + r.x.length + r.z.length + r.p.length + r.m.length + r.mk.length + (r.heal > 1 ? 1 : 0) + (r.stun > 0 || r.frz > 0 ? 1 : 0);
  // its strength, in each thing it does, against the first step's
  const force = (r) => ({ blow: max(r.d, 'a'), blast: max(r.x, 'a'), zone: max(r.z, 'a'), shot: max(r.p, 'a') });

  // ---------------- the checks
  K.ways = (id) => (SC.T[id] || {}).k;
  K.name = (id) => (G.SKILL_BY_ID[id] || {}).name;
  K.table = () => Object.keys(SC.T);
  K.all = () => G.SKILLS.concat(G.ULTS).map((s) => s.id);
  K.info = () => ({ floor: K.floor, guns: guns.map((g) => g.id), steps: K.steps });
  K.run = (id) => {
    const out = [], notes = [], ok = (c, m) => out.push([!!c, m]), T = SC.T[id], def = G.SKILL_BY_ID[id], t0 = performance.now();
    try {
      if (!def) { ok(false, 'no such skill'); return { out, notes }; }
      ({ charge, place, peek, finish })[T.k](id, T, def, ok, (m) => notes.push(m));
      if (T.k !== 'finish') putAways(id, T, def, ok);
      variants(id, T, def, ok);
    } catch (e) { ok(false, 'threw: ' + String((e && e.stack) || e).slice(0, 500)); }
    try { clean(id); R = null; } catch (e) { ok(false, 'threw on the way out: ' + String(e.stack || e).slice(0, 300)); }
    return { out, notes, ms: Math.round(performance.now() - t0) };
  };
  const once = (r, id, ok, what) => { ok(r.went === 1, `${what}: goes off once (${r.went})`); ok(r.cd > 0 || (r.ch !== null && r.ch >= 0), `${what}: its cooldown begun (${F(r.cd)} s)`); ok(!r.errs.length, `${what}: no errors ${r.errs.slice(0, 2).join(' | ')}`); };

  function charge(id, T, def, ok, note) {
    const st = SC.steps(id, true), KS = T.ks || (def.ult ? SC.K.u : SC.K.s), up = T.up || {}, o = { foes: up.n ? MANY : STD, pitch: -0.02 };
    const r0 = go(id, { base: true }, o), r1 = go(id, { hold: 0.05 }, o);
    once(r0, id, ok, 'with no entry'); once(r1, id, ok, 'a short press');
    ok(did(r0) > 0 || r0.went, 'it does something here');
    const df = differ(r0, r1); ok(!df.length, `a short press is what it was before (${df.join(', ') || 'the same'})`);
    ok(r1.top <= 1, 'a short press stays at the first step');
    const r2 = go(id, { hold: st[0] + 0.15 }, o); once(r2, id, ok, 'held to the second step');
    const r3 = go(id, { hold: st[1] + 1.2 }, o); once(r3, id, ok, 'held long at the third');
    if (!T.track) ok(r2.top === 2 && r3.top === 3, `the steps: ${r2.top}, ${r3.top} (no fourth)`);
    if (!T.track) ok(Math.abs((r3.lvT[2] || 9) - st[0]) < 0.04 && Math.abs((r3.lvT[3] || 9) - st[1]) < 0.04, `the steps come at ${F(r3.lvT[2] || -1)} s and ${F(r3.lvT[3] || -1)} s (${st})`);
    // how strong
    const f1 = force(r1), f2 = force(r2), f3 = force(r3), w2 = T.dmg === false ? 1 : KS[1], w3 = T.dmg === false ? 1 : KS[2], L = [];
    let bad = 0; for (const k in f1) if (f1[k] > 0) { const a = f2[k] / f1[k], c = f3[k] / f1[k]; L.push(`${k} x${F(a)} x${F(c)}`); if (!near(a, w2, 0.03) || !near(c, w3, 0.03)) bad++; }
    if (L.length) ok(!bad, `its strength goes up by 1 / ${w2} / ${w3} (${L.join(', ')})`);
    // (what is drawn from the foes has its own bound, C.LEECH_CAP of the HP at once)
    const cap = P.stats.maxHp * C.LEECH_CAP;
    if (r1.heal > 1 && [r1, r2, r3].every((r) => near(r.heal, cap, 0.03))) note(`its healing is at its bound at every step (${F(cap)}): it does not grow`);
    else if (r1.heal > 1) { const a = r2.heal / r1.heal, c = r3.heal / r1.heal; ok(T.dmg === false || (near(a, w2, 0.06) && near(c, w3, 0.06)), `what it heals goes up with it (x${F(a)} x${F(c)})`); }
    if (OPT.flat.includes(id)) ok(T.dmg === false, 'its strength is to stay as it is (the plan)');
    // what grows
    for (const k in up) {
      const u = up[k], w1 = (i) => (u[0] === '+' ? r1.num[k] + u[i + 1] : r1.num[k] * u[i]);
      if (!r1.num || r1.num[k] === undefined) { ok(false, `up.${k}: the skill has no such number`); continue; }
      ok(near(r2.num[k], w1(1)) && near(r3.num[k], w1(2)), `${k}: ${F(r1.num[k])} / ${F(r2.num[k])} / ${F(r3.num[k])}`);
      if (k === 'heal') continue;   // (looked at above)
      if (k !== 'n') {
        // (and in what it did: a reach of the first step's found again as much longer in the third's)
        const R1 = r1.x.concat(r1.z, r1.p).map((x) => x.r).concat(r1.q).filter((x) => x > 0.3), R3 = r3.x.concat(r3.z, r3.p).map((x) => x.r).concat(r3.q);
        const g = w1(2) / r1.num[k]; ok(!R1.length || R1.some((x) => R3.some((y) => near(y, x * g, 0.03))), `${k}: what lands reaches x${F(g)} (${[...new Set(R1.map(F))].slice(0, 5)} / ${[...new Set(R3.map(F))].slice(0, 5)})`);
      } else {
        const n = [r1, r2, r3].map((r) => r.d.length), who = [r1, r2, r3].map((r) => Object.keys(r.took).length), good = (a) => a[1] - a[0] === u[2] - u[1] && a[2] - a[0] === u[3] - u[1];
        ok(good(n) || good(who), `n: as many more struck (${who} foes, ${n} blows)`);
      }
    }
    if (OPT.n[id]) { const q = OPT.n[id], a = [r1, r2, r3].map((r) => (r.num ? r.num.n : 0)); ok(a.every((v, i) => v === q[i]), `the plan's number: ${a} (${q})`); }
    if (T.time) {
      // (EMPバースト stuns those whose shield it breaks)
      const L3 = r1.frz > 0 || r1.stun > 0 ? [r1, r2, r3] : [0.05, st[0] + 0.15, st[1] + 0.2].map((t) => go(id, { hold: t }, { foes: STD, pitch: -0.02, shield: true })), k = L3[0].frz > 0.2 ? 'frz' : 'stun', a = L3.map((r) => r[k]); ok(a[0] > 0 && near(a[1] / a[0], KS[1], 0.06) && near(a[2] / a[0], KS[2], 0.06), `${k === 'frz' ? 'frozen' : 'stunned'} longer: ${a.map(F)} s`);
    }
    if (OPT.run[id]) {
      const q = OPT.run[id], way = [0.05, st[0] + 0.15, st[1] + 0.2].map((h) => { const r = go(id, { hold: h }, { foes: [], obs: 1.4 }); return Math.hypot(r.pos.x - home.x, r.pos.z - home.z); });
      ok(way.every((v, i) => Math.abs(v - q[i]) < 1.3) && way[1] > way[0] + 0.8 && way[2] > way[1] + 1.2, `how far it goes: ${way.map(F)} m (${q})`);
    }
    if (id === 'ult_mark') {
      // looked at one after another while it is held: these are marked first, in that order, then the others in sight
      const a = [1, 0], yaw = (i) => { const q = STD[i]; return Math.atan2(-q[0], q[1]); }, r = go(id, { hold: 0.8, each: (t) => { P.yaw = yaw(a[t < 0.4 ? 0 : 1]); P.pitch = -0.08; } }, { foes: STD.slice(0, 5) });
      once(r, id, ok, 'held over two foes'); ok(r.mk.slice(0, 2).join() === a.join() && r.mk.length > 2 && new Set(r.mk).size === r.mk.length, `the foes looked at are marked first, in that order, then the others in sight (${r.mk}; ${a})`);
      ok(r1.mk.length >= 3, `a short press marks all in sight (${r1.mk.length})`);
    }
    if (id === 'ult_bandolier') { const w1 = [r1, r2, r3].map((r) => Math.max(...r.p.map((x) => x.w)) - Math.min(...r.p.map((x) => x.w))); ok(r1.p.length === 8 && r3.p.length === 8 && w1[1] < w1[0] * 0.75 && w1[2] < 10 && w1[2] < w1[1], `eight thrown at each step, closer together (${w1.map(F)} degrees)`); }
    // while it is held: no shot, a walk, a jump
    clean(id, { foes: [] }); const m0 = rounds(); key(kc, true); step(14); btn(0, true); key(G.BIND.forward[0], true); step(20); const z = home.z - P.pos.z, y0 = P.pos.y; key(G.BIND.jump[0], true); step(6); key(G.BIND.jump[0], false); const y1 = P.pos.y; step(20);
    ok(rounds() === m0 && !R.shots, `no shot while it is held (${m0 - rounds()})`); if (T.still) ok(Math.abs(z) < 0.05 && y1 < y0 + 0.02, `you stand while it is held: no walk, no jump (${F(z)}, ${F(y1 - y0)} m)`); else { ok(z > 0.5, `you walk while it is held (${F(z)} m)`); ok(y1 > y0 + 0.2, `you jump while it is held (${F(y1 - y0)} m)`); } ok(!!SC.now() && SC.now().sk === sk, 'still in hand after a walk and a jump');
  }

  // (the middles of the rounds among the lines, each once)
  const ringsOf = (L) => { const o = []; for (const l of L) { if (!l.closed) continue; const n = l.pts.length, c = [0, 1].map((k) => l.pts.reduce((s, q) => s + q[k], 0) / n), d = l.pts.map((q) => D2(q, c)); if (Math.max(...d) - Math.min(...d) < 0.02 && !o.some((q) => D2(q, c) < 0.2)) o.push(c); } return o; };
  // where it was shown just before it went off, as plain numbers
  const shownAt = () => { const S = SC.now(), sp = S && S.spot; if (!sp) return null; const L = (sp.loops || [])[0]; return { ok: sp.ok !== false, at: sp.at ? [sp.at.x, sp.at.z] : null, r: sp.r || 0, marks: (sp.marks || []).map((m) => [m[0], m[1]]), ghost: sp.ghost ? [sp.ghost.x, sp.ghost.z] : null, put: (S.pts || []).map((q) => q.at || q).map((q) => [q.x, q.z]), rings: ringsOf(sp.loops || []), poly: L && L.closed ? L.pts.map((q) => [q[0], q[1]]) : null }; };
  const D2 = (a, b2) => Math.hypot(a[0] - b2[0], a[1] - b2[1]);
  // how far a point is inside a closed line (below 0: outside)
  const inside = (pt, pl) => { let c = false, d = 1e9; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], q = pl[j], ex = q[0] - a[0], ez = q[1] - a[1], t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * ex + (pt[1] - a[1]) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, D2(pt, [a[0] + ex * t, a[1] + ez * t])); if ((a[1] > pt[1]) !== (q[1] > pt[1]) && pt[0] < ((q[0] - a[0]) * (pt[1] - a[1])) / (q[1] - a[1]) + a[0]) c = !c; } return c ? d : -d; };
  // set off with the view turned away at once after: what it did is where it was shown
  function shownThere(id, how, o, ok, what) {
    let sp = null; const h = Object.assign({ last: () => { sp = shownAt(); }, next: () => { P.yaw += 0.9; }, each: (t) => { if (t > 0.1) { P.yaw = 0.5; P.pitch = -0.3; } } }, how);
    const r = go(id, h, Object.assign({ foes: [], pitch: -0.2, obs: SC.T[id].pts ? 4.5 : 3 }, o)); once(r, id, ok, what);
    if (!sp) return ok(false, `${what}: nothing was shown`);
    const at = r.m.concat(r.z, r.x, r.rest).map((x) => x.p).filter(Boolean), want = [], seen = at.map((p) => p.map(F).join(',')).slice(0, 4).join(' ');
    // (a ghost at the world's own middle is one whose parts are set one by one: its marks tell)
    if (sp.ghost && Math.abs(sp.ghost[0]) + Math.abs(sp.ghost[1]) > 0) want.push(sp.ghost); if (sp.marks.length) want.push(...sp.marks); if (!sp.marks.length && sp.r && sp.at) want.push(sp.at);
    // (one set at several spots: each of them; one that lays a row of them out from the first - 列車砲 -: the row)
    if (SC.T[id].pts) { if (sp.rings.length > 2) want.splice(0, want.length, ...sp.rings); else want.push(...sp.put); }
    if (at.length && want.length) { const d = want.map((q) => Math.min(...at.map((p) => D2(p, q)))); ok(Math.max(...d) <= 0.5, `${what}: where it was shown (off by ${F(Math.max(...d))} m; shown ${want.map((q) => q.map(F)).slice(0, 5).join(' ')}, came ${seen})`); }
    else if (at.length && sp.poly) { const d = at.map((p) => inside(p, sp.poly)); ok(Math.min(...d) >= -0.5, `${what}: inside what was shown (${F(Math.min(...d))} m; came ${seen})`); }
    return { r, sp, n: at.length };
  }
  // foes set along the edge of what is shown, some inside it and some outside: who is struck
  function edge(id, ok, note) {
    if (SC.T[id].pts && SC.T[id].pts.min > 1) { note('set at several spots: looked at by where they are'); return; }
    clean(id, { foes: [], pitch: -0.24 }); OBS = 5; key(kc, true); step(2); key(kc, false); step(12);
    const sp = shownAt(); if (!sp || !sp.poly) { note('no closed line shown'); return; }
    const f = P.forward(), IN = [], OUT = [], rad = 0.5;
    // (off the line of the aim, or the aim would fall on a foe; a band as narrow as that is not aimed at a spot)
    for (const lim of [1.2, 0]) if (!IN.length || !OUT.length) for (let x = -24; x <= 24; x += 0.5) for (let z = -14; z <= 38; z += 0.5) { const q = [home.x + x, home.z - z], d = inside(q, sp.poly), side = Math.abs((q[0] - home.x) * f.z - (q[1] - home.z) * f.x); if (side < lim || D2(q, [home.x, home.z]) < 1.2 || Math.abs(q[0] - cx) > HX - 1 || Math.abs(q[1] - cz) > HZ - 1) continue; if (d > (lim ? 0.5 : 0.2) && d < 1.1) IN.push([x, z]); else if (d < -(rad + 0.9) && d > -(rad + 1.5)) OUT.push([x, z]); }
    const some = (L) => { const o = [], n = Math.min(4, L.length); for (let i = 0; i < n; i++) o.push(L[Math.floor(((i + 0.5) / n) * L.length)]); return o; };
    const a = some(IN), c = some(OUT); if (!a.length || !c.length) { note('no room for foes along the edge'); return; }
    // (a mine goes off under a foe that comes near: one on each)
    const lure = id === 'mines' ? sp.marks.map((m) => [m[0] - home.x, home.z - m[1]]) : [];
    foes(a.concat(c, lure)); step(2); const s2 = shownAt(); if (!s2 || !s2.at || D2(s2.at, sp.at) > 0.1) { note('a foe came under the aim'); return; }
    const ST = ['stun', 'frozen', 'slow', 'shellSlow', 'root', 'fear', 'poison', 'burn', 'mark'], hit = on.map(() => ''), look = () => on.forEach((q, i) => { if (!hit[i]) hit[i] = (R.took[i] || 0) > 0 || R.fell[i] ? 'blow' : ST.find((k) => q.e.st[k] > 0) || ''; });
    setOff(id); step(14); look(); if (R.at >= 0) while (K.t < R.at + OBS) { step(1); look(); }
    const hi = hit.slice(0, a.length).filter(Boolean).length, ho = hit.slice(a.length, a.length + c.length).filter(Boolean).length;
    return { hi, ni: a.length, ho, no: c.length, by: [...new Set(hit.filter(Boolean))].join(), far: hit.slice(0, a.length + c.length).map((h, i) => (h && i >= a.length ? `${c[i - a.length]} (${F(-inside([home.x + c[i - a.length][0], home.z - c[i - a.length][1]], sp.poly))} m out, ${h})` : '')).filter(Boolean).slice(0, 4).join(' ') };
  }

  function place(id, T, def, ok, note) {
    const o = { pitch: -0.2, obs: 5 };
    const r0 = go(id, { base: true }, o); let r1 = go(id, { fire: 0.25 }, o);
    // (what heals where you stand: set at your own feet, as it was)
    if (r0.heal > 1 && !r1.heal) r1 = go(id, { fire: 0.25 }, { pitch: -1.45, obs: 5 });
    once(r0, id, ok, 'with no entry'); once(r1, id, ok, 'taken in hand and fired');
    const df = differ(r0, r1); ok(!df.length, `it does what it did before (${df.join(', ') || 'the same'})`);
    // its key alone: in hand, nothing gone off
    clean(id, { foes: [], pitch: -0.2 }); key(kc, true); step(2); key(kc, false); step(20); ok(SC.now() && SC.now().on && !R.went && sk.cd === 0, 'its key takes it in hand, nothing goes off');
    key(kc, true); step(2); key(kc, false); step(10); ok(!SC.now() && !R.went && sk.cd === 0 && !left(T).length, `its key again puts it away ${left(T)}`);
    const sh = shownThere(id, { fire: 0.3 }, {}, ok, 'fired');
    shownThere(id, { hold: 0.4 }, { rel: true }, ok, 'held and let go (castRelease)');
    shownThere(id, { hold: 0.4 }, { m: true }, ok, 'held and let go on a phone');
    { const r = go(id, { hold: 0.05 }, { rel: true, foes: [], pitch: -0.2, obs: 0.3 }); ok(r.went === 1, 'a short press with castRelease: goes off'); }
    // (a line with nothing written down where it went: a foe stood in it, one beside it)
    const e = edge(id, ok, note); if (e) { if ((sh && !sh.n) || id === 'mines') ok(e.hi > 0 && !e.ho, `what it strikes is inside what was shown (${e.hi} of ${e.ni} inside, ${e.ho} of ${e.no} outside ${e.far})`); else if (e.hi + e.ho) note(`along the edge (${e.by}): ${e.hi} of ${e.ni} just inside, ${e.ho} of ${e.no} outside ${e.far}`); }
    // where it cannot go: no floor there
    const fb = G.world.floorBelow, los = G.world.los, spot0 = T.spot; let tried = 0, can = 0;
    const none = function () { G.world.floorBelow = () => -100; G.world.los = () => false; try { const s = spot0.apply(this, arguments); tried++; if (!s || s.ok !== false) can++; return s; } finally { G.world.floorBelow = fb; G.world.los = los; } };
    T.spot = none;
    try {
      clean(id, { foes: [], pitch: -0.2 }); key(kc, true); step(2); key(kc, false); step(6);
      if (can) note('nowhere it cannot go');
      else {
        btn(0, true); step(3); btn(0, false); step(12); ok(!R.went && sk.cd === 0 && SC.now() && SC.now().sk === sk, 'where it cannot go, fire sets nothing off, nothing is spent, it stays in hand');
        clean(id, { foes: [], pitch: -0.2, rel: true }); key(kc, true); step(20); key(kc, false); step(15); ok(!R.went && sk.cd === 0 && !left(T).length, `let go where it cannot go: nothing goes off or is spent, it is put away ${left(T)}`);
      }
    } finally { T.spot = spot0; }
    // the button that set it off is not the gun's until it is let go
    clean(id, { foes: [], pitch: -0.2 }); key(kc, true); step(2); key(kc, false); step(10); { const n = T.pts ? T.pts.max : 1; for (let j = 0; j < n - 1; j++) { turnTo(id, j); btn(0, true); step(1); btn(0, false); step(2); } turnTo(id, n - 1); } const m0 = rounds(); btn(0, true); step(40); const m1 = rounds(); btn(0, false); step(4);
    ok(R.went === 1 && m1 === m0, `fire held on after it: no shot (${m0 - m1})`);
    let n = 0; while (n++ < 90 && rounds() === m0) { btn(0, n % 12 < 6); step(1); } btn(0, false); ok(rounds() < m0, `pressed again the gun fires (${F(n * DT)} s)`);
    if (T.turn) { clean(id, { foes: [], pitch: -0.2 }); key(kc, true); step(2); key(kc, false); step(6); const a = SC.now() && SC.now().rot; btn(2, true); step(2); btn(2, false); step(4); ok(SC.now() && SC.now().rot !== a && !R.went, 'the sights\' button turns it, it stays in hand'); }
  }

  function peek(id, T, def, ok, note) {
    const o = { pitch: -0.05, foes: [], obs: 3 }, r0 = go(id, { base: true }, o), r1 = go(id, { hold: 0.05 }, o);
    once(r0, id, ok, 'with no entry'); once(r1, id, ok, 'a short press');
    ok(r0.pos.distanceTo(r1.pos) < 0.5 && r0.pos.distanceTo(home) > 0.5, `a short press ends where it did before (${F(r0.pos.distanceTo(r1.pos))} m off, ${F(r1.pos.distanceTo(home))} m on)`);
    const r2 = go(id, { base: true }, { foes: STD, obs: 3 }), r3 = go(id, { hold: 0.05 }, { foes: STD, obs: 3 }), df = differ(r2, r3); ok(!df.length, `a short press does what it did before (${df.join(', ') || 'the same'})`);
    for (const pitch of [-0.35, -0.05, 0.3]) {
      let sp = null; const r = go(id, { hold: 0.6, each: (t) => { P.yaw = 0.6 * Math.min(1, t / 0.3); }, last: () => { sp = shownAt(); }, next: () => { P.yaw += 0.8; } }, { foes: [], pitch, obs: 3 }); once(r, id, ok, `held, the view ${pitch}`);
      const at = sp && (sp.ghost || sp.at); ok(at && D2(at, [r.pos.x, r.pos.z]) <= 0.5, `held and let go, the view ${pitch}: ends where it was shown (${at ? F(D2(at, [r.pos.x, r.pos.z])) : '-'} m off, ${F(Math.hypot(r.pos.x - home.x, r.pos.z - home.z))} m on)`);
    }
  }

  // several of them, one a press
  function several(id, T, def, ok) {
    const lone = [[0, 3], [1.5, 2.5], [-1.5, 2.5]], tap = () => { key(kc, true); step(2); key(kc, false); step(1); }, L = () => { const q = T.left(sk); return q ? q.n : 0; }, o = { foes: lone, obs: 3 };
    const r0 = go(id, { base: true }, o), r1 = go(id, { hold: 0.05 }, o); once(r1, id, ok, 'its key'); const df = differ(r0, r1); ok(!df.length, `its key sets it off as before (${df.join(', ') || 'the same'})`);
    const start = () => { clean(id, { foes: lone }); OBS = 99; tap(); step(6); }, till = (t) => { while (K.t < R.at + t) step(1); };
    start(); const of = T.left(sk).of; ok(of === def.p.n && L() === of - 1, `one of ${of} as it goes off (${L()} left)`); till(0.25); tap(); step(6); ok(L() === of - 1, `pressed 0.25 s after: nothing (${L()} left)`);
    const cd = sk.cd, n = []; for (let i = 1; i < of; i++) { sec(1.4); const b0 = R.d.length; tap(); sec(1.1); n.push([L(), R.d.length - b0]); }
    ok(n.every((q, i) => q[0] === of - 2 - i && q[1] === lone.length), `one more each press, on every foe (left, blows: ${n.map((q) => q.join('/')).join(' ')})`);
    const b1 = R.d.length; tap(); sec(1.1); ok(!T.on(sk) && R.d.length === b1 && R.went === 1 && sk.cd < cd, `and no more after the last (${R.d.length - b1}), its cooldown going on`); ok(!R.errs.length, `no errors ${R.errs.slice(0, 2).join(' | ')}`);
    start(); let t2 = 0; while (K.t < R.at + 14) { step(1); if (T.on(sk)) t2 = K.t - R.at; } const t = T.time || A.BELL_T; ok(Math.abs(t2 - t) < 0.2, `left alone they wait their time (${F(t2)} of ${F(t)} s)`);
    start(); sec(1.4); const b2 = R.d.length; P.dead = true; tap(); sec(1); ok(R.d.length === b2, 'dead: its key does nothing'); P.dead = false;
  }

  // ended by its key, nothing struck by it. deaf: s from its start that its key does nothing
  function overByKey(id, deaf, dur, ok, start, tap, isOn) {
    const on = () => P.temps.has(id), till = (t) => { while (K.t < R.at + t) step(1); };
    start(); till(deaf - 0.12); tap(); step(20); ok(on() && isOn() && R.went === 1, `pressed ${F(deaf - 0.12)} s after: it goes on`);
    for (const t of [deaf + 0.1, dur - 1.5]) {
      start(); till(t); const cd = sk.cd, n = did(R); tap(); const off = !on() && !isOn(), cd1 = sk.cd; step(30); ok(off && !on(), `pressed ${F(t)} s after: over at once`);
      ok(cd1 > cd - 0.6 && cd1 <= cd && sk.cd < cd1, `its cooldown runs from there (${F(cd)}, ${F(cd1)}, ${F(sk.cd)})`);
      for (let i = 0; i < 4; i++) { tap(); step(6); } sec(1.5); ok(R.went === 1 && !on() && did(R) === n && !R.errs.length, `pressed again after: nothing (${R.went}, ${did(R) - n} blows) ${R.errs.slice(0, 2).join(' | ')}`);
      const m0 = rounds(); let i = 0; while (i++ < 90 && rounds() === m0) { btn(0, i % 12 < 6); step(1); } btn(0, false); ok(rounds() < m0, `the gun fires again (${F(i * DT)} s)`);
    }
    start(); till(deaf + 0.4); P.dead = true; tap(); ok(R.went === 1 && !R.errs.length, 'dead: its key does nothing'); P.dead = false;
  }

  function finish(id, T, def, ok, note) {
    if (T.left) return several(id, T, def, ok);
    // (its last blow, counted)
    const end0 = T.end; let ended = 0; T.end = function () { ended++; return end0.apply(this, arguments); };
    const lone = [[0, 3], [1.5, 2.5], [-1.5, 2.5]], tap = () => { key(kc, true); step(2); key(kc, false); step(1); };
    const start = (o) => { ended = 0; clean(id, Object.assign({ foes: lone }, o)); OBS = 99; tap(); step(12); };
    const isOn = () => !!T.on(sk);
    try {
      const o = { foes: lone, obs: 3 }, r0 = go(id, { base: true }, o), r1 = go(id, { hold: 0.05 }, o); once(r1, id, ok, 'its key'); const df = differ(r0, r1); ok(!df.length, `its key sets it off as before (${df.join(', ') || 'the same'})`);
      // left alone
      start(); const at = R.at, dur = (R.num && R.num.dur) || def.p.dur; let t1 = -1, t2 = -1;
      while (K.t < at + dur + 1.5) { step(1); if (isOn()) { if (t1 < 0) t1 = K.t - at; t2 = K.t - at; } }
      const OV = OPT.over[id];
      if (!OV) ok(Math.abs(t1 - 0.6) < 0.05, `deaf to its key for 0.6 s (${F(t1)})`); ok(Math.abs(t2 - dur) < 0.25 && !ended && R.went === 1, `left alone it lasts its time (${F(t2)} of ${F(dur)} s), no last blow (${ended})`);
      if (OV) return overByKey(id, OV, dur, ok, start, tap, isOn);
      // pressed too soon
      start(); while (K.t < R.at + 0.4) step(1); tap(); step(20); while (K.t < R.at + 1.2) step(1); ok(!ended && isOn() && R.went === 1, `pressed 0.4 s after: nothing (${ended}), it goes on`);
      // ended, early and late
      const blow = (at1, hurt) => {
        start(); if (hurt) hurt(); while (K.t < R.at + at1) step(1);
        const cd = sk.cd, e0 = ended, lft = R.at + dur - K.t; R.d.length = R.x.length = R.p.length = R.z.length = 0; R.heal = 0; const tk = Object.assign({}, R.took); tap(); const off = !isOn(); step(6); const cd1 = sk.cd;
        for (let i = 0; i < 6; i++) { tap(); step(6); } sec(2.2);
        return { n: ended - e0, off, still: isOn(), went: R.went, cdOk: cd1 > cd - 0.6 && cd1 <= cd, sum: Object.keys(R.took).reduce((s, k) => s + R.took[k] - (tk[k] || 0), 0), top: Math.max(max(R.d, 'a'), max(R.x, 'a')), heal: R.heal, lft, errs: R.errs.slice() };
      };
      const hurt = id === 'ult_bastion' ? () => { A.bastTook = 1000; } : null, b1 = blow(1.5, hurt), b2 = blow(dur - 1.5, hurt);
      ok(b1.n === 1 && b2.n === 1, `pressed again it is ended with its last blow, once whatever is pressed after (${b1.n}, ${b2.n})`); ok(b1.off && !b1.still && b2.off, 'what was left of it is gone at once');
      ok(b1.went === 1 && b1.cdOk, `its cooldown goes on as it was (${b1.went})`); ok(b1.sum > 0 && b2.sum > 0, `the last blow lands (${F(b1.sum)}, ${F(b2.sum)})`); ok(!b1.errs.length && !b2.errs.length, `no errors ${b1.errs.concat(b2.errs).slice(0, 2).join(' | ')}`);
      if (id === 'ult_bastion') {
        const want = 1000 * 0.3 * A.ultPower(sk), got = max(R.d, 'a'); ok(near(got, want, 0.02), `30% of what it stood up to (${F(got)} of 1000)`);
        clean(id, { foes: [] }); tap(); step(20); GM.dev = null; P.hp = P.stats.maxHp; const k0 = A.bastTook || 0; C.damagePlayer(20, { src: 'melee' }); ok((A.bastTook || 0) > k0, `what strikes you is counted (${F((A.bastTook || 0) - k0)})`); GM.dev = { god: true, speed: 1 };
      } else ok(Math.abs(b1.top / b2.top / (b1.lft / b2.lft) - 1) < 0.08, `as hard as there is time left (${F(b1.lft)} s: ${F(b1.top)}, ${F(b2.lft)} s: ${F(b2.top)} a blow)`);
      // (death with it going: nothing thrown afterwards)
      start(); sec(1); P.dead = true; tap(); step(3); ok(!ended, 'dead: its key does nothing'); P.dead = false;
    } finally { T.end = end0; }
  }

  // ---------------- put away half way
  const AWAY = {
    'the sights': { go: () => { btn(2, true); step(2); btn(2, false); } },
    'another gun': { go: () => { key(G.BIND.w2[0], true); step(2); key(G.BIND.w2[0], false); } },
    'a reload': { before: () => { P.weapon.mag = Math.floor(P.weapon.mag / 2); }, go: () => { key(G.BIND.reload[0], true); step(2); key(G.BIND.reload[0], false); }, after: () => { for (const x of P.weapons) if (x.reloading) x.reloadT = 0.001; } },
    'another skill': { go: () => { key(G.BIND.skill3[0], true); step(2); key(G.BIND.skill3[0], false); }, ok: () => P.skills[2].cd > 0 || 'the other skill did not go off' },
    'death': { go: () => { P.dead = true; step(1); }, after: () => { P.dead = false; P.hp = P.stats.maxHp; } },
    // (the pointer let go as the screen opens: the page says so as the browser does)
    'a screen opened': { go: () => { G.InvUI.open(); G.emit('lockchange', false); }, still: true, after: () => { G.InvUI.close(); G.ui.clearScreen(); GM.state = 'playing'; } },
    'frozen solid': { go: () => { P.invulnT = 0; P.frzGrace = 0; G.Elem.freezePlayer(); step(2); }, ok: () => P.elFrozen > 0 || 'not frozen', after: () => { G.Elem.thawPlayer(true); P.elFrozen = 0; } },
  };
  function putAways(id, T, def, ok) {
    const bad = [], good = [];
    for (const w1 in AWAY) {
      if (w1 === 'the sights' && T.turn) continue;
      const Q = AWAY[w1], say = [];
      for (const rel of T.k === 'place' ? [false, true] : [true]) {
        clean(id, { foes: STD, pitch: -0.2, rel: T.k === 'place' && rel }); const p0 = props(), cd0 = sk.cd, ch0 = sk.charges;
        if (Q.before) Q.before();
        key(kc, true); step(3); if (!rel) key(kc, false); step(24);
        if (!SC.now() || !SC.now().on) { say.push('it was not in hand'); continue; }
        const pose = SC.now().pose;
        Q.go(); if (Q.ok && Q.ok() !== true) say.push(Q.ok());
        const l1 = left(T); if (l1.length) say.push('at once: ' + l1.join(', '));
        if (Q.after) Q.after();
        // (the key still down: it is not taken up again)
        step(24); if (SC.now()) say.push('taken up again with the key held on');
        key(kc, false); step(12);
        const l2 = left(T); if (l2.length) say.push('after: ' + l2.join(', '));
        const c = CA.current(); if (c && c.id === pose) say.push('the arms are still at it'); if (props() > p0) say.push(`something left in the hand (${props() - p0})`);
        if (R.went) say.push('it went off'); if (sk.cd !== cd0 || sk.charges !== ch0) say.push(`spent (cooldown ${F(sk.cd)}, charges ${ch0} - ${sk.charges})`);
        if (R.errs.length) say.push(R.errs[0]);
        // the gun fires
        const m0 = rounds(), w0 = P.weapon; let n = 0; while (n++ < 90 && P.weapon.mag >= (P.weapon === w0 ? m0 : 0)) { btn(0, n % 14 < 7); step(1); } btn(0, false); if (n >= 90) say.push(`no shot in 1.5 s after (switch ${F(W.switchT)}, throw ${F(W.anim.throwT)}, state ${GM.state})`);
        // pressed anew it is taken up
        if (!rel || T.k !== 'place') { step(30); key(kc, true); step(12); if (!SC.now() || SC.now().sk !== sk) say.push('its key pressed anew does not take it up'); SC.putAway(); key(kc, false); step(1); }
      }
      if (say.length) bad.push(`${w1}: ${[...new Set(say)].join('; ')}`); else good.push(w1);
    }
    ok(!bad.length, bad.length ? 'put away half way - ' + bad.join(' / ') : `put away by ${good.join(', ')}: nothing spent, nothing left, the gun fires`);
  }

  // ---------------- with boons
  const own = (id, sm) => { const k = `t_${id}_${Object.keys(sm)[0]}`; if (!G.BUFF_BY_ID[k]) G.BUFF_BY_ID[k] = { id: k, name: k, icon: '', desc: '', skill: id, sm, max: 1, cat: 'skill' }; return k; };
  function variants(id, T, def, ok) {
    const augs = (G.SKILL_AUGS || []).filter((b2) => b2.skill === id && !b2.mastery && !/_(cd|dmg|charges)$/.test(b2.id)), L = [];
    if (!def.ult && G.BUFF_BY_ID.s_echo) L.push({ n: '残響詠唱', b: ['s_echo'], free: true, echo: true });
    L.push({ n: '連撃の雷', b: [own(id, { oc_echo: 9 })], free: true }); if (!def.ult) L.push({ n: 'one charge more', b: [own(id, { charges: 1 })], ch: true });   // (no ultimate has them)
    for (const a of augs) L.push({ n: a.name, b: [a.id] });
    // (two: one that touches the cooldown and one of its own upgrades, or any two)
    const two = []; while (two.length < 2 && L.length) two.push(L.splice(Math.floor(pick() * L.length), 1)[0]);
    const st = SC.steps(id, true), how = T.k === 'charge' ? { hold: st[0] + 0.15 } : T.k === 'place' ? { fire: 0.3 } : T.k === 'peek' ? { hold: 0.4 } : { hold: 0.05 };
    const fuse = def.p.fuse || 0;   // (what lies there a while first is watched till it has gone off)
    for (const v of two) {
      const say = []; clean(id, { buffs: v.b }); if (v.ch && !(sk.maxCharges > (def.p.charges || 1) - 1 && sk.charges >= 2)) { step(2); if (!(sk.charges >= 2)) say.push(`charges ${sk.charges} of ${sk.maxCharges}`); }
      const o = { buffs: v.b, pitch: T.k === 'place' ? -0.2 : -0.02 }, fire = () => { key(kc, true); step(1); if (how.hold) { sec(how.hold - DT); key(kc, false); step(1); } else { step(1); key(kc, false); sec(how.fire); setOff(id); } step(14); };
      clean(id, o); echo = !!v.echo; OBS = 2.4 + fuse; const c0 = sk.charges;
      fire(); if (R.went !== 1) say.push(`went off ${R.went} times`);
      if (v.free && sk.cd > 0 && !sk.maxCharges) say.push(`a cooldown all the same (${F(sk.cd)})`); if (v.free && sk.maxCharges && sk.charges !== c0) say.push('a charge spent all the same');
      if (v.ch && sk.charges !== c0 - 1) say.push(`charges ${c0} - ${sk.charges}`); if (!v.free && !v.ch && !(sk.cd > 0) && !(sk.maxCharges && sk.charges < c0)) say.push('no cooldown');
      sec(0.8); if (T.k === 'finish') { let g = 0; while (T.on(sk) && g++ < 1200) step(1); step(3); } else sec(1 + fuse);
      if (!did(R) && !['blink', 'leap'].includes(id) && !P.temps.size && T.k !== 'finish' && id !== 'ult_mark') say.push('it did nothing');
      // and once more, straight on
      if (v.free || v.ch) { if (T.k === 'finish') { A.clearUltAuras(); P.temps.clear(); P.bladesT = 0; } P.pos.copy(home); P.vel.set(0, 0, 0); if (id === 'harvest') foes(STD, { weak: true }); step(20); const w0 = R.went; fire(); if (R.went !== w0 + 1) say.push(`the second time: ${R.went - w0} (ready ${!!A.ready(sk)})`); sec(0.6); }
      const l = T.k === 'finish' ? [] : left(T); if (l.length) say.push('left: ' + l.join(', ')); if (R.errs.length) say.push(R.errs[0]);
      ok(!say.length, `with ${v.n}: ${say.join('; ') || 'goes off as it should'}`);
    }
  }

  // ---------------- what is left behind by many of them
  K.leak = (ids, n) => {
    const out = [], count = () => { let a = 0, h = 0; G.scene.traverse(() => a++); W.vmScene.traverse(() => h++); const m = G.renderer.info.memory; return { kids: G.scene.children.length, all: a, hands: h, geo: m.geometries, tex: m.textures }; };
    const less = (a, b2) => Object.keys(a).filter((k) => b2[k] > a[k]).map((k) => `${k} ${a[k]} - ${b2[k]}`);
    // (a frame drawn now and then: only what is drawn is counted. The first of each always is)
    let all1 = true, k = 0; const shot = () => { if (all1 || k++ % 4 === 0) { K.drawing(true); GM.step(DT, 1); K.drawing(false); } else step(1); };
    const hand = (id) => { const T = SC.T[id]; clean(id, { foes: [], pitch: -0.2 }); R = null; key(kc, true); step(3); if (T.k === 'place') key(kc, false); step(12); shot(); key(kc, false); SC.putAway(); step(2); };
    const cast = (id) => { const T = SC.T[id]; clean(id, { foes: STD.slice(0, 3), pitch: -0.2 }); R = null; key(kc, true); step(3); if (T.k === 'place') { key(kc, false); step(10); setOff(id); } else { step(6); key(kc, false); } step(12); shot(); step(16); if (T.k === 'finish') { step(12); key(kc, true); step(1); key(kc, false); } step(10); };
    const settle = () => { clean(ids[0], { foes: [] }); R = null; step(400); K.drawing(true); GM.step(DT, 1); K.drawing(false); };
    const held = ids.filter((id) => SC.T[id].k !== 'finish');
    if (held.length) { for (const id of held) hand(id); settle(); all1 = false; const a = count(); for (let i = 0; i < n; i++) hand(held[i % held.length]); settle(); const c = count(), l = less(a, c); out.push([!l.length, `${n} taken in hand and put away: nothing is left behind (${l.join(', ') || JSON.stringify(c)})`]); }
    // (set off: the pools of the sparks and the smoke fill up over the first ones; from then on nothing is added)
    all1 = true; for (let j = 0; j < Math.max(1, Math.ceil(40 / ids.length)); j++) for (const id of ids) cast(id); all1 = false; settle(); const a = count(); for (let i = 0; i < n; i++) cast(ids[i % ids.length]); settle(); const c = count(), l = less(a, c).filter((s) => { const [, x, y] = s.match(/(\d+) - (\d+)/); return +y - +x > n * 0.05; });
    out.push([!l.length, `${n} set off: nothing goes on growing (${JSON.stringify(a)} - ${JSON.stringify(c)})`]);
    return { out, notes: [] };
  };
}

// a phone's page: the frames run by themselves here, the fingers are the browser's own touches
function phone() {
  const P = G.player, C = G.combat, w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, Y = 120, H = (window.__h = { p: [], z: [] });
  G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; if (G.Post) G.Post.active = false;
  for (const c of w.query(x - 30, Y - 1, z - 30, x + 30, Y + 60, z + 30)) w.removeCollider(c);
  w.addCollider(x - 30, Y - 1, z - 30, x + 30, Y, z + 30, { surf: 'stone' });
  G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.dev = { god: true, speed: 1 };
  const sp0 = C.spawnProjectile, z0 = C.zone;
  C.spawnProjectile = function (o) { if (o.owner === 'player' && C.curSk) H.p.push(o.dmg); return sp0.apply(this, arguments); };
  C.zone = function (q) { if (C.curSk) H.z.push([q.x, q.z]); return z0.apply(this, arguments); };
  H.reset = () => { const A = G.abilities; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } G.enemies.clear(); C.zones.length = 0; H.p.length = H.z.length = 0; P.pos.set(x, Y, z); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.25; P.skills[1] = A.makeSlot('spear'); P.skills[2] = A.makeSlot('gravity'); P.skills[1].cd = P.skills[2].cd = 0; return 1; };
  H.at = (q) => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  H.now = () => { const S = G.SkillCast.now(); return { on: !!(S && S.on), lv: S ? S.lv : 0, kind: S ? S.kind : '', at: S && S.spot && S.spot.at ? [S.spot.at.x, S.spot.at.z] : null, yaw: P.yaw, cd: [P.skills[1].cd, P.skills[2].cd], p: H.p.slice(), z: H.z.slice(), ads: !!G.input.mouse[2], state: G.game.state }; };
}

(async () => {
  const T0 = Date.now(), srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0, tried = 0;
  const sec = () => ((Date.now() - T0) / 1000).toFixed(0) + 's';
  const say = (what, r) => {
    const bad = r.out.filter((x) => !x[0]); fails += bad.length; tried++;
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${what} (${r.out.length} checks${r.ms ? ', ' + (r.ms / 1000).toFixed(1) + ' s' : ''})`);
    for (const x of VERB ? r.out : bad) console.log(`       ${x[0] ? 'ok  ' : 'FAIL'} ${x[1]}`);
    for (const n of r.notes || []) console.log(`       note ${n}`);
  };
  try {
    if (PARTS.some((x) => x !== 'phone')) {
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`), J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`));
      await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
      await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
      await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
      await p.eval(`(${setup})(${JSON.stringify(Object.assign({ seed: SEED }, OPTS))}); 1`);
      console.log(`     ${sec()} ready, seed ${SEED}, ${JSON.stringify(await J('__c.info()'))}`);
      const table = await J('__c.table()'), all = await J('__c.all()'), ids = ONLY.length ? ONLY : table;
      for (const id of ids) {
        const k = await J(`__c.ways(${JSON.stringify(id)}) || ''`), nm = await J(`__c.name(${JSON.stringify(id)}) || ''`);
        if (!k) { say(`${id} ${nm}`, { out: [[false, 'not in the table (skillcast.js SC.T)']] }); continue; }
        if (!PARTS.includes(id.startsWith('ult_') ? 'ults' : 'skills')) continue;
        const r = await J(`__c.run(${JSON.stringify(id)})`); if (KIND[id] !== k) r.out.unshift([false, `its way is ${k}, the plan says ${KIND[id] || 'a press alone'}`]);
        say(`${id} ${nm} (${k})`, r);
      }
      if (PARTS.includes('leak')) say('what is left behind', await J(`__c.leak(${JSON.stringify(ids.filter((i) => table.includes(i)))}, 200)`));
      if (!ONLY.length) { const rest = Object.keys(KIND).filter((i) => !table.includes(i)); if (rest.length) console.log(`     note not in the table yet (${rest.length}): ${rest.join(' ')}`); const odd = Object.keys(KIND).filter((i) => !all.includes(i)); if (odd.length) say('the plan', { out: [[false, 'no such skill: ' + odd]] }); }
      say('the page', { out: [[!p.errs.length, 'no errors on the page ' + p.errs.slice(0, 3).join(' | ').slice(0, 600)]] });
      console.log(`     ${sec()} ${JSON.stringify(await J('__c.info()'))}`);
      await p.close();
    }
    if (PARTS.includes('phone')) {
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`), J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`)), out = [], ok = (c, m) => out.push([!!c, m]), t1 = Date.now();
      await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await p.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
      await p.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000); await p.booted();
      await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
      await p.until("document.documentElement.classList.contains('m-play')", 60000); await p.running('playing', 120000); await p.eval(`(${phone})(); __h.reset()`); await p.gameFor(0.6);
      const touch = (type, pts) => p.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
      const again = async () => { await p.eval('__h.reset()'); await p.gameFor(0.3); };
      // the skills' one button: the first skill to its left, the second below. A flick, then one held out there under a finger that slides on
      const b0 = await J("__h.at('#m-btns [data-id=tech]')"), a = [b0[0] - 30, b0[1]], g = [b0[0], b0[1] + 30];
      const flick = async (id, to) => { await touch('touchStart', [[id, b0[0], b0[1]]]); await p.frames(1); for (let i = 1; i <= 3; i++) { await touch('touchMove', [[id, b0[0] + (to[0] - b0[0]) * i / 3, b0[1] + (to[1] - b0[1]) * i / 3]]); await p.frames(1); } };
      await flick(1, a); await touch('touchEnd', []); await p.gameFor(0.5); const t = await J('__h.now()');
      ok(t.p.length === 1 && t.cd[0] > 0, `投槍, flicked its way: thrown (${t.p.map(Math.round)})`);
      await again(); const y0 = (await J('__h.now()')).yaw; await flick(1, a); await p.gameFor(0.3); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[1, a[0] + 8 * i, a[1] - i]]); await p.frames(1); }
      await p.gameFor(1.0); const h = await J('__h.now()'); await touch('touchEnd', []); await p.gameFor(0.5); const h2 = await J('__h.now()');
      ok(h.on && h.lv === 3 && !h.p.length && Math.abs(h.yaw - y0) > 0.03, `held and slid: gathered to the third step, the view turned with the finger (step ${h.lv}, ${(h.yaw - y0).toFixed(3)})`);
      ok(h2.p.length === 1 && !h2.on && Math.abs(h2.p[0] / t.p[0] - 1.6) < 0.02 && h2.cd[0] > 0, `lifted: thrown, x1.6 (${h2.p.map(Math.round)})`);
      // one that is placed
      await again(); await flick(2, g); await p.gameFor(0.3); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[2, g[0] - 8 * i, g[1] + 2 * i]]); await p.frames(1); } await p.gameFor(0.2);
      const q = await J('__h.now()'); await touch('touchEnd', []); await p.gameFor(0.5); const q2 = await J('__h.now()'), off = q.at && q2.z.length ? Math.hypot(q.at[0] - q2.z[0][0], q.at[1] - q2.z[0][1]) : 99;
      ok(q.on && q.kind === 'place' && q.at && !q.z.length, '重力場, held out its way: shown where it will be'); ok(q2.z.length >= 1 && off <= 0.5 && q2.cd[1] > 0 && !q2.on, `lifted: set off where it was shown (${off.toFixed(2)} m off)`);
      // put away with the sights' button under another finger - with the sights down before, and with them up (that button is a switch there)
      const s = await J("__h.at('#m-btns [data-id=ads]')");
      for (const up of [false, true]) {
        await again(); if ((await J('__h.now()')).ads !== up) { await touch('touchStart', [[5, s[0], s[1]]]); await touch('touchEnd', []); await p.gameFor(0.3); }
        const b = await J('__h.now()'); await flick(2, g); await p.gameFor(0.4); const c = await J('__h.now()'); await touch('touchStart', [[2, g[0], g[1]], [3, s[0], s[1]]]); await p.gameFor(0.3); const d = await J('__h.now()'); await touch('touchEnd', []); await p.gameFor(0.4); const e = await J('__h.now()');
        ok(b.ads === up && c.on && !d.on && !e.on && !e.z.length && e.cd[1] === 0, `the sights' button with the sights ${up ? 'up' : 'down'} puts it away, nothing spent (${[b.ads, c.on, d.on, e.z.length, e.cd[1]]})`);
      }
      // and carried to the mark 解除 and let go there; one gathered (its key let go would throw it) the same - also with one
      // frame of 0.6 s as its key goes down, a phone that stutters: still in the hand, not let go by itself and thrown
      await p.eval("(() => { const A = G.abilities, u = A.update; A.update = function () { for (const t = performance.now(); performance.now() - t < (window.__one || window.__slow || 0);); window.__one = 0; return u.apply(this, arguments); }; window.addEventListener('keydown', () => { if (window.__hitch) { window.__one = window.__hitch; window.__hitch = 0; } }, true); })(); 1");
      for (const [id, to, nm, i, hitch] of [[2, g, '重力場', 1, 0], [1, a, '投槍', 0, 0], [1, a, '投槍, a frame of 0.6 s as it is taken up', 0, 600]]) {
        await again(); await p.eval(`window.__hitch = ${hitch}`); await flick(id, to); await p.gameFor(0.4); const c = await J('__h.now()'), x = await J("__h.at('#m-btns [data-id=off]')");
        for (let k = 1; k <= 6; k++) { await touch('touchMove', [[id, to[0] + (x[0] - to[0]) * k / 6, to[1] + (x[1] - to[1]) * k / 6]]); await p.frames(1); } await touch('touchEnd', []); await p.gameFor(0.4); const e = await J('__h.now()');
        ok(c.on && x[0] > 0 && !e.on && !e.z.length && !e.p.length && e.cd[i] === 0, `${nm}, let go over 解除: put away, nothing spent (${[c.on, e.on, e.z.length, e.p.length, e.cd[i]]})`);
      }
      // (a throwable held the same way in such frames: wound up, let go: one thrown)
      await p.eval('window.__slow = 400'); await again(); const n = await J("__h.at('#m-btns [data-id=nade]')");
      if (n[0] > 0 && await p.eval('G.abilities.grenOwned().length > 0')) {
        await touch('touchStart', [[1, n[0], n[1]]]); await p.gameFor(1.2); const w = await J('({ wind: G.GrenHold.winding(), n: G.abilities.grenOwned().length })'); await touch('touchEnd', []);
        ok(w.wind, `a throwable held in frames of 0.4 s: wound up (${JSON.stringify(w)})`); await p.gameFor(0.6);
      } else ok(false, 'a throwable to hold (' + n + ')');
      await p.eval('window.__slow = 0');
      ok(!p.errs.length, 'no errors on the page ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));
      say('on a phone', { out, ms: Date.now() - t1 }); await p.close();
    }
  } catch (e) { fails++; console.log('FAIL threw: ' + (e.stack || e)); } finally { ch.close(); srv.close(); }
  console.log(`${sec()}  ` + (fails ? `SKILLCAST TEST FAILED (${fails})` : `SKILLCAST TEST PASSED (${tried})`));
  process.exit(fails ? 1 : 0);
})();
