'use strict';
// 神官 (js/priest.js) with no page: the kit, 信仰 (what a rite takes, a kill gives, the save keeps), the prayer, the four rites, 奇跡, the
// 秘伝 and the skill's own boons.
//   node tests/priest_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, A = G.abilities, C = G.combat, I = G.input;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.01);
try {
  const PR = G.Priest, CL = G.Classes;
  P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  I.mouse = [false, false, false]; I.mpressed = [false, false, false];
  PR.hud = () => {}; G.PriestFx = null;
  const sk = P.skills[1], S = CL.state;
  check(sk.id === 'sk_sacrament' && P.skills[0].id === 'ult_miracle' && P.melee.id === 'm_mace' && P.weapon.id === 'c_hunter' && P.stats.maxHp === 100, 'the kit');
  check(G.Flask.max() === 1 && P.flask === 1, 'one draught in the flask'); P.cls = 'soldier'; check(G.Flask.max() === 3, 'three for the others'); P.cls = 'priest';
  const tick = (s) => { for (let i = 0; i < s * 60; i++) { G.game.time += 1 / 60; PR.tick(1 / 60); } };
  const set = (f, r) => { S().faith = f; if (r) PR.choose(r); P.temps.clear(); P.recalc(); };
  check(PR.faith() === 100, 'full as a run begins');
  set(100, 'heal'); P.hp = 50; P.st = { burn: 3 }; A.key(sk, 1); A.update(0); tick(0.5);
  check(near(P.hp, 60) && !P.st.burn && PR.faith() === 75 && sk.cd === 0, `治癒: ${P.hp} HP, 信仰 ${PR.faith()}, no cooldown`);
  set(100, 'bless'); PR.perform(sk); tick(0.5); check(near(P.stats.dmg, 0.15) && near(P.stats.moveSpeed, 0.1) && near(P.stats.fireRate, 0.1) && near(P.stats.reloadSpeed, 0.1) && PR.faith() === 65, `祝福: +${P.stats.dmg}, 10% faster each`);
  S().rite = 'cheer'; check(PR.cur().id === 'heal' && PR.RITES.map((r) => r.id).join() === 'heal,bless,ban,cross', 'four rites; one kept from before that is no more: the first'); S().rite = 'sun'; check(PR.cur().id === 'cross', 'サンバースト kept from before: ホーリークロス in its place');
  set(20, 'heal'); check(!A.ready(sk) && PR.perform(sk) === false && PR.faith() === 20, 'not enough 信仰: nothing spent');
  set(50); CL.onKill({}, {}); check(PR.faith() === 55, 'a kill gives 5'); set(98); CL.onKill({}, {}); check(PR.faith() === 100, 'never past the most');
  // ---- its three boons ----
  { const ids = ['pr_candle', 'pr_beads', 'pr_oil'], pool = () => G.game.buffPool().filter((b) => ids.includes(b.id)).length, n0 = pool(); P.cls = 'soldier'; const n1 = pool(); P.cls = 'priest';
    check(n0 === 3 && n1 === 0, `キャンドル, ロザリオ, 聖油: offered to a 神官 alone (${n0}, ${n1})`); const with1 = (id, f) => { P.buffs.set(id, 1); P.recalc(); f(); P.buffs.delete(id); P.recalc(); };
    with1('pr_candle', () => check(near(PR.rate(), 4.5), 'キャンドル: 4.5 a second')); with1('pr_beads', () => { set(50); CL.onKill({}, {}); check(PR.faith() === 58, 'ロザリオ: a kill gives 8'); }); check(near(PR.rate(), 3), 'and 3 without it'); }
  // ---- アーマーブレイク ----
  const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, P.pos.clone().add(new H.THREE.Vector3(0, 0, 5)), {}); e.centerRef = e.pos; e.radius = 0.5; e.burrowed = e.untargetable = false; e.def = Object.assign({}, e.def, { frontArmor: 0.7 }); e.pos.set(P.pos.x, P.pos.y, P.pos.z + 5); e.shield = 50; e.hp = e.maxHp = 5000; e.yaw = Math.PI;
  G.enemies.inRadius = (p, r) => G.enemies.list.filter((x) => x.alive && x.pos.distanceTo(p) < r); // (the page-less game's finds nobody)
  const hit = (o) => { const h = e.hp; C.damageEnemy(e, 100, Object.assign({ src: 'skill' }, o)); return h - e.hp; };
  e.shield = 0; const d0 = hit({ armorPierce: true }), da = hit(); e.shield = 50;
  const aim0 = A.aim; A.aim = () => ({ floorPt: e.pos.clone() });
  set(100, 'ban'); PR.perform(sk); tick(0.5); const d1 = hit();
  check(e.shield === 0 && da < d0 * 0.5 && near(d1 / d0, 1.2, 0.02), `アーマーブレイク: the shield gone, the front armour passed, x${(d1 / d0).toFixed(2)}`);
  tick(8); check(!PR.banned(e) && near(hit() / d0, da / d0, 0.02), 'over after 8 s');
  { const SC = G.SkillCast, r0 = PR.cur().id; e.shield = 50; e._ban = null; set(100, 'ban'); sk.cd = 0; const aim1 = SC.aimAt; SC.aimAt = () => ({ p: e.pos.clone(), ok: true });
    const page = PR.perform.constructor('return globalThis')(), doc = page.document; page.document = new Proxy(doc, { get: (t, k) => (k === 'documentElement' ? { classList: { contains: () => false } } : t[k]) }); // (a PC's)
    const tap = () => { A.key(sk, 1); A.update(0); PR.tick(1 / 60); }; tap();
    check(SC.active() && PR.faith() === 100 && !PR.banned(e), 'アーマーブレイク, its key: in hand, nothing spent yet'); tap(); check(!SC.active() && PR.faith() === 100, 'the key again: put away');
    tap(); SC.loose(); tick(0.5); check(!SC.active() && PR.faith() === 75 && PR.banned(e) && e.shield === 0, 'fire: it falls where the ring was'); tick(9);
    page.document = doc; set(100, 'ban'); sk.cd = 0; tap(); tap(); tick(0.5); check(PR.faith() === 75 && PR.banned(e), 'on a phone its button again sets it off'); SC.aimAt = aim1; tick(9); PR.choose(r0); }
  P.perks = ['priest_1b']; set(100, 'ban'); PR.perform(sk); tick(0.5); check(near(hit() / d0, 1.35, 0.02) && PR.nums(sk).banR === 9, '広域ブレイク: +35%, 9 m'); tick(9);
  P.perks = ['priest_1a']; set(100, 'heal'); P.hp = 50; PR.perform(sk); tick(0.5); check(near(P.hp, 65), '慈悲: 15%');
  P.perks = ['priest_2a']; set(140); check(PR.max() === 150 && PR.faith() === 140, '深い信仰: up to 150');
  P.perks = ['priest_2b']; P.os = 0; P.tShields = []; set(100, 'heal'); PR.perform(sk); tick(0.5); check(near(P.os, 15) && P.tShields.length === 1 && P.tShields[0].t === 8, `守護: an overshield of ${P.os} for 8 s`);
  P.os -= 5; P.tShields[0].left -= 5; P.tShields[0].t = 2; PR.perform(sk); tick(0.5); check(near(P.os, 15) && P.tShields.length === 1 && P.tShields[0].t === 8, 'again: whole again, not twice as much'); P.os = 40; P.tShields = []; PR.perform(sk); tick(0.5); check(near(P.os, 55), 'over what there is'); P.os = 0; P.tShields = [];
  P.perks = [];
  const mod = (o) => { P._skm = { sk_sacrament: new Proxy(o, { get: (t, k) => t[k] || 0 }) }; };
  mod({ x_devote: 1 }); check(PR.cost('heal') === 20 && PR.cost('bless') === 28 && PR.cost('cross') === 48, '献身: 20% less'); mod({ x_bell: 1 }); check(near(PR.nums(sk).r, 21), '大聖堂: 21 m'); mod({ x_sermon: 1 }); check(PR.nums(sk).t === 14, '長い祝福: 14 s'); P._skm = null;
  for (const k of ['x_bell', 'x_devote', 'x_baptism', 'x_sermon', 'x_charge']) check(!!G.BUFF_BY_ID['sk_sk_sacrament_' + k], 'boon ' + k);
  for (const k of ['x_pull', 'x_wide', 'x_long', 'x_ember', 'x_dusk']) check(!G.BUFF_BY_ID['sk_sk_sacrament_' + k] && !!G.BUFF_BY_ID['sk_sk_sunburst_' + k], 'boon ' + k + ': サンバースト\'s now');
  check(!G.BUFF_BY_ID.sk_sk_sacrament_cd && !G.BUFF_BY_ID.sk_sk_sacrament_area, 'none for a cooldown it has not');
  { const hm = () => { const h = e.hp; C.damageEnemy(e, 100, { src: 'melee', armorPierce: true, noCrit: true }); return h - e.hp; }, m0 = P.melee, fill = () => { e.hp = e.maxHp = 1e6; };
    P.melee = W.makeMelee('m_mace'); P.recalc(); fill(); set(100); hm(); const a = hm(); P.buffs.set('pr_oil', 1); P.recalc(); const b = hm(); set(45); const c = hm(); set(5); const d = hm(); P.melee = W.makeMelee('m_basic'); set(0); const k0 = hm(); set(100); const k1 = hm();
    check(near(b / a, 1.3, 0.02) && near(c / a, 1.12, 0.02) && near(d / a, 1, 0.02) && near(k1 / k0, 1, 0.02), `聖油: x${(b / a).toFixed(2)} full, x${(c / a).toFixed(2)} at 45, x${(d / a).toFixed(2)} at 5, x${(k1 / k0).toFixed(2)} with a knife`); P.buffs.delete('pr_oil'); P.melee = m0; P.recalc(); }
  // ---- 祈り ----
  set(40); P.crouching = true; P.grounded = true; P.vel.set(0, 0, 0); P.lastHurtT = -99; W.adsT = 0; W.switchT = 0; P.meleeMode = false; P.weapon.reloading = false; P.castAim = null;
  tick(0.9); const early = P.praying; tick(0.2); check(!early && P.praying, 'crouched and still for 1 s: the prayer begins'); const f0 = PR.faith(); tick(10); check(near(PR.faith() - f0, 30, 0.15), '3 a second');
  I.mouse[2] = true; tick(0.02); check(!P.praying, 'the sights end it'); I.mouse[2] = false; tick(1); P.lastHurtT = G.game.time; tick(0.4); check(PR.waitK() < 0.1, 'a hit starts the wait again'); tick(1.7); check(P.praying, 'and it begins again');
  P.vel.set(3, 0, 0); tick(0.02); check(!P.praying, 'a step ends it'); P.vel.set(0, 0, 0); set(100); tick(3); check(!P.praying, 'full: no prayer'); P.crouching = false;
  // ---- 奇跡, the save ----
  set(60); P.hp = 30; P.skills[0].cd = 0; C.curSk = null; PR.miracle(P.skills[0], A.scaleP(P.skills[0]), 1); check(near(P.hp, 70) && near(P.stats.dmg, 0.35) && near(P.stats.moveSpeed, 0.2) && PR.faith() === 100, '奇跡: 40%, +35%, +20%, no 信仰');
  set(60); PR.choose('ban'); const o = JSON.parse(JSON.stringify(CL.keep())); P._cs = null; CL.back(o); check(PR.faith() === 60 && PR.cur().id === 'ban', 'the save keeps 信仰 and the rite chosen');
  // ---- what ends a prayer or keeps it from beginning; the key let be; a new run ----
  { const ready = () => { set(40); P.crouching = true; P.grounded = true; P.vel.set(0, 0, 0); P.lastHurtT = -99; tick(2); return P.praying; }, stops = (on, off) => { const a = ready(); on(); tick(0.05); const b = P.praying; off(); return a && !b; };
    check(stops(() => { P.liftLock = true; }, () => { P.liftLock = false; }) && stops(() => { P.elFrozen = 1; }, () => { P.elFrozen = 0; }) && stops(() => { G.game.search = {}; }, () => { G.game.search = null; }) && stops(() => { P.pileState = 'charge'; }, () => { P.pileState = null; }), 'held up, frozen, searching, the pile driver: no prayer');
    P.lastHurtT = -99; ready(); P.st = { burn: 3 }; P.lastHurtT = G.game.time; tick(0.05); check(!P.praying, "a burn's tick ends it"); P.st = {}; P.crouching = false; tick(0.1); }
  { const down0 = I.down; let held = true, shut = 0; I.down = (k) => k === 'skill2' && held; const w0 = G.ui.itemWheelClose, wo = G.ui.itemWheel, wm = G.ui.itemWheelMove; G.ui.itemWheel = G.ui.itemWheelMove = () => {}; G.ui.itemWheelClose = () => { shut++; return 'ban'; };
    set(100, 'heal'); A.key(sk, 1); A.update(0.3); const open = A.wheelOpen(); P.stopActions('freeze'); held = false; A.update(0.02); check(open && !A.wheelOpen() && shut === 1 && PR.cur().id === 'heal' && PR.faith() === 100, 'the wheel put away by a stagger: nothing chosen, nothing cast');
    held = true; A.key(sk, 1); A.update(0.05); G.game.frameN = (G.game.frameN | 0) + 9; held = false; A.update(0.02); tick(0.3); check(PR.faith() === 100, 'a pause between the press and its letting go: nothing cast');
    held = true; A.key(sk, 1); A.update(0.05); held = false; A.update(0.02); check(PR.faith() === 75, 'a tap casts'); tick(0.3);
    P.weapon.reloading = true; set(100, 'heal'); PR.perform(sk); check(!P.weapon.reloading, 'a rite puts down a reload'); tick(0.3); I.down = down0; G.ui.itemWheelClose = w0; G.ui.itemWheel = wo; G.ui.itemWheelMove = wm; }
  { set(60, 'bless'); CL.fresh(); check(PR.faith() === 100 && PR.cur().id === 'bless', 'a restart: 信仰 full, the rite chosen stays');
    PR.choose('heal'); mod({ x_baptism: 1 }); PR.perform(sk); tick(0.3); const im = P._immT > G.game.time; P._skm = null;
    e.alive = true; e.pos.set(P.pos.x, P.pos.y, P.pos.z + 5); set(100, 'ban'); PR.perform(sk); tick(0.3); const bn = PR.banned(e); G.game.time = 0; P.resetRun(); P.st = { burn: 3 }; tick(0.05); check(im && bn && P.st.burn === 3 && !PR.banned(e) && PR.allyK() === 1, 'a new run, its clock begun again: no 洗礼 and no アーマーブレイク left of the last'); P.st = {}; }
  {
    P.cls = 'priest'; P.resetRun(); P.invulnT = 0; P.frzGrace = 0; P.dead = false; const El = G.Elem;
    P.elFrozen = 2; P.frzT0 = 2; PR.land({ k: 'heal', p: P.pos.toArray(), r: 15, v: 0.1, t: 0, im: 1 }); check(!(P.elFrozen > 0), 'a heal thaws');
    P.frzGrace = 0; check(!El.canFreeze(), 'no ice under 洗礼'); P._immT = 0; check(El.canFreeze(), 'and ice again without it');
  }
  // ---- told of too little only when a rite is asked for and can't be paid, never by one that was done ----
  { const c = PR.cur().id, F0 = G.PriestFx, F = (G.PriestFx = { cast() {}, ban() {}, pray() {}, miracle() {} }); let told = 0; F.snd = function (n) { if (n === 'low') told++; };
    G.game.state = 'playing'; PR.reset(); PR.choose('heal'); const sk = P.skills.find((s) => s && s.id === 'sk_sacrament'), need = PR.cost('heal');
    S().faith = need + 1; G.game.time += 5; PR.perform(sk); for (let i = 0; i < 90; i++) { G.game.time += 1 / 60; PR.tick(1 / 60); } check(PR.faith() < need && !told, `one done that leaves too little is no refusal (${PR.faith().toFixed(1)} of ${need})`);
    PR.perform(sk); PR.tick(1 / 60); check(told === 1, `asked for again, it is told (${told})`); G.PriestFx = F0; PR.reset(); PR.choose(c); }
  // ---- the hall: クールタイムなし spends nothing, every target felled gives 信仰 ----
  { const t0 = G.game.time, last = G.Classes.last; G.game.time = Math.max(100, t0); G.Classes.last = () => 'priest'; P.temps.clear(); G.Lobby.enter({ quiet: true }); check(!G.Lobby.range().nocd, 'クールタイムなし is off by default'); G.game.state = 'playing'; const s2 = P.skills[1], T = G.Lobby.dummies()[0];
    const fell = (o) => { S().faith = 50; T.update(1 / 60); T.hp = 1; C.damageEnemy(T, 1e4, o); return PR.faith(); };
    check([{ src: 'bullet', weapon: P.weapon }, { src: 'melee', weapon: P.melee }, { src: 'explosion' }, { src: 'melee', proc: true }].every((o) => fell(o) === 55), 'a target felled gives 5'); G.game.time += 20; check(fell({ src: 'dot' }) === 55, 'and one that a fire fells long after');
    tick(0.5); S().faith = 10; PR.choose('heal'); check(!A.ready(s2), 'too little 信仰 in the hall as in a run'); G.Lobby.setRange({ nocd: true }); const r = PR.perform(s2); tick(0.5); check(r && PR.faith() === 10 && PR.cost('bless') === 0, 'クールタイムなし: performed, nothing spent'); G.Lobby.setRange({ nocd: false }); check(PR.cost('bless') === 35, 'and spent again without it'); G.Classes.last = last; }
  P.cls = 'soldier'; P._cs = null; check(!A.ready(sk), "nobody else's"); check(!G.SKILLS.filter((s) => !s.own).some((s) => s.id === 'sk_sacrament'), 'not on any stand');
  A.aim = aim0;
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
