'use strict';
// The 神官's short practice (js/priestdrill.js) with no page: when it comes and when it does not, its four things done by doing them, what it
// moved put back however it ends, once only, asked for again.
//   node tests/priestdrill_check.js
const { G, P, ...H } = require('./headless/game.js'), PR = G.Priest, PD = G.PriestDrill, I = G.input, A = G.abilities, GM = G.game;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); P.resetRun(); GM.state = 'playing'; I.mouse = [false, false, false]; I.mpressed = [false, false, false];
  PR.hud = () => {}; G.PriestFx = null; G.save.write = () => {}; G.save.data.settings = Object.assign({}, G.save.data.settings, { askTutorial: true }); G.save.data.guide = null;
  let wheel = 0; G.ui.itemWheel = (a, l) => { wheel = l; G.ui._iw = { ent: PR.entry }; }; G.ui.itemWheelClose = () => { const w = wheel; wheel = 0; G.ui._iw = null; return w ? 'cheer' : null; }; G.ui.itemWheelMove = () => {}; G.ui._iw = null;
  let banner = false, toasts = 0; G.ui.bannerOn = () => banner; G.ui.toast = () => { toasts++; }; G.Guide.together = () => false; G.Prologue.active = () => false; G.Prompt.waits = () => false;
  const S = () => G.Classes.state(), id = () => PD.state().id, held = new Set(); I.down = (k) => held.has(k); I.keys = {};
  const run = (s, f) => { for (let i = 0; i < s * 60; i++) { GM.time += 1 / 60; GM.frameN = (GM.frameN | 0) + 1; try { A.update(1 / 60); } catch (e) { void e; } PR.tick(1 / 60); PD.tick(1 / 60); if (f && f()) return true; } return false; };
  const still = (on) => { P.crouching = on; P.grounded = true; P.vel.set(0, 0, 0); P.lastHurtT = -99; G.weapons.adsT = 0; G.weapons.switchT = 0; P.meleeMode = false; P.weapon.reloading = false; P.castAim = null; };
  still(false); G.save.data.guide = { hall: { done: [], end: true }, seen: {} };
  run(3); check(!PD.on(), 'in a run: nothing');
  G.world.lobby = true; GM.stage = 'lobby'; GM.objective = { icon: 'x', text: () => 'hall' };
  G.Guide.together = () => true; run(3); check(!PD.on(), 'with others: nothing'); G.Guide.together = () => false;
  P.cls = 'soldier'; run(3); check(!PD.on(), 'another class: nothing'); P.cls = 'priest';
  G.save.data.settings.askTutorial = false; run(3); check(!PD.on(), 'the guide switched off: nothing'); G.save.data.settings.askTutorial = true;
  banner = true; run(3); check(!PD.on(), 'the name of the place is up: it waits'); banner = false;
  S().faith = undefined; delete S().faith; PR.choose('bless'); const f0 = PR.faith();
  run(2); check(PD.on() && id() === 'pd_pray' && PD.state().n === 4 && PR.faith() < 50 && /1\/4/.test(GM.objective.text()), `it begins: ${id()}, 信仰 ${PR.faith()}`);
  run(4); check(id() === 'pd_pray', 'standing: not done'); still(true); const t0 = GM.time; check(run(8, () => id() !== 'pd_pray') && GM.time - t0 < 6, `the prayer: done in ${(GM.time - t0).toFixed(1)} s`); still(false);
  check(id() === 'pd_pick', 'then the wheel'); const sk = P.skills[1];
  A.key(sk, 1); run(0.6); check(id() === 'pd_pick' && PR.faith() >= 30, 'a tap only performs: not done, and enough 信仰 is left for more');
  held.add('skill2'); A.key(sk, 1); run(0.6); check(!!wheel && id() === 'pd_pick', 'held: the wheel, still that step'); held.clear(); run(0.1); check(id() === 'pd_cast' && PR.cur().id === 'cheer', 'let go on one: chosen, the next');
  A.key(sk, 1); run(0.2); check(id() === 'pd_mace', 'performed: the last'); check(run(1.5, () => P.temps.has('pr_cheer')), 'and it works');
  run(13); const g = G.save.data.guide; check(!PD.on() && g.priest === 1 && g.seen.faith && g.seen.rites, 'the last goes by itself: over, kept, its notes not said again');
  check(PR.faith() === f0 && PR.cur().id === 'bless' && !P.temps.has('pr_cheer') && !P.temps.has('pr_bless') && S().lastRite === undefined && GM.objective.text() === 'hall' && GM.objective.icon === 'x', 'all as it was before');
  run(5); check(!PD.on() && toasts === 1, 'not again by itself');
  check(PD.again() && !!run(3, () => PD.on()), 'asked for: again'); I.keys[PD.skipKey()] = true; run(1); I.keys = {}; check(!PD.on() && PR.faith() === f0, 'the key held: passed over, all put back');
  g.priest = 0; run(3); S().faith = 80; check(PD.on(), 'not kept: it comes'); G.Guide.together = () => true; run(0.1); check(!PD.on() && !g.priest, 'someone joins: gone, not kept'); G.Guide.together = () => false; delete S().faith;
  run(3); P._cs = null; run(0.05); check(!PD.on() && !g.priest && PR.faith() === PR.max(), 'the kit dealt anew: gone with the old one'); run(3); check(PD.on(), 'and it comes again');
  G.Guide.clear(); check(!PD.on() && PR.faith() === PR.max() && G.Prompt.now() === null, 'the title: all of it gone');
  P.melee = G.weapons.makeMelee('m_katana'); run(3); check(PD.state().n === 3, 'no mace in hand: three things'); PD.stop();
  const k0 = PD.skipKey(); G.BIND.item1 = [k0]; run(3); I.keys[k0] = true; run(1.2); check(PD.on() && PD.skipKey() !== k0, 'that key set on something: not the one to skip by'); I.keys = { [PD.skipKey()]: true }; run(1.2); check(!PD.on() && g.priest === 1, 'the next free one is');
} catch (e) { console.log('FAIL', e.stack); bad++; }
console.log(bad ? `PRIESTDRILL CHECK FAILED (${bad})` : 'PRIESTDRILL CHECK PASSED'); process.exit(bad ? 1 : 0);
