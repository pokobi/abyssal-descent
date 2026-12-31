'use strict';
// What the cards say of the 神官's skill (js/priest.js), with no page: what it takes instead of a wait, its reach and its numbers as they are
// with its boons in; no poster asks for kills by it; its wheel goes with a fall.
//   node tests/priesttext_check.js
const { G, P, ...H } = require('./headless/game.js'), PR = G.Priest, I = G.input;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); P.resetRun(); G.game.state = 'playing'; I.mouse = [false, false, false]; I.mpressed = [false, false, false];
const sk = P.skills[1], card = () => { const F = G.StatusUI.skillFacts(sk); return { cost: F.cd.lab + F.cd.txt + F.cd.unit, left: F.left, rows: F.rows, r: F.list.find((x) => x.k === 'r').v }; };
let c = card(); check(c.cost === '消費信仰25〜60' && !/クールタイム/.test(c.rows) && c.r === 15 && c.left === '', `the card: ${c.cost}, ${c.r} m`);
G.Classes.state().faith = 0; c = card(); check(c.left === '信仰不足', `with none left: ${c.left}`);
for (const k of ['x_bell', 'x_devote']) P.buffs.set('sk_sk_sacrament_' + k, 1); P._skm = null; P.recalc();
c = card(); check(c.cost === '消費信仰20〜48' && Math.abs(c.r - 21) < 0.01, `with 大聖堂 and 献身: ${c.cost}, ${c.r} m`);
check(PR.RITES.every((r) => { const v = PR.cost(r.id); return v >= 20 && v <= 48; }), 'and that is what each takes');
check(!G.Bounty.ahead().skill, 'no poster for kills by a skill that kills nobody');
let shut = 0, open = 0; G.ui.itemWheel = () => { open++; }; G.ui.itemWheelClose = () => { shut++; return null; }; G.ui.itemWheelMove = () => {};
G.Classes.state().faith = 100; I.down = (k) => k === 'skill2'; G.abilities.key(sk, 1); for (let i = 0; i < 20; i++) { try { G.abilities.update(1 / 60); } catch (e) { void e; } }
check(open === 1 && G.abilities.wheelOpen(), 'held: the wheel'); PR.letGo(); I.down = () => false; try { G.abilities.update(1 / 60); } catch (e) { void e; }
check(shut === 1 && !G.abilities.wheelOpen() && PR.faith() === 100, 'fallen: the wheel is gone and nothing is performed');
console.log(bad ? `PRIESTTEXT CHECK FAILED (${bad})` : 'PRIESTTEXT CHECK PASSED'); process.exit(bad ? 1 : 0);
