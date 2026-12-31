'use strict';
// The list of one's numbers on the sheet (js/statusui.js statsBody, css/bag.css), with no page: every number that is worse than it began is
// marked so and the sheet has a red for the mark, 回復力 is told and does what it says to each kind of healing, 再生 is told only while there is any.
//   node tests/statrow_check.js
const fs = require('fs'), path = require('path'), { G, P, ...H } = require('./headless/game.js'), C = G.combat;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }, near = (a, b) => Math.abs(a - b) < 0.01;
try {
  P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); P.resetRun(); G.game.state = 'playing'; G.game.time = 100; G.PriestFx = null; G.Priest.hud = () => {}; G.CastAnim.play = () => null;
  const row = (k) => { const nm = G.STAT_NAMES[k][1], m = new RegExp(`<span>[^<]* ${nm.replace(/[/()]/g, '\\$&')}</span><b class="sv ([a-z]*)">([^<]*)</b>`).exec(G.StatusUI.numbersHTML()); return m && { c: m[1], t: m[2] }; };
  P.recalc(); check(row('healMul').t === '+0%' && row('healMul').c === '' && !row('hpRegen'), '回復力 is there, 再生 is not');
  const heals = () => { P.hp = 1; C.heal(10, true); const a = P.hp - 1; P.hp = 1; G.Classes.state().faith = 100; G.Priest.choose('heal'); G.Priest.perform(P.skills[1]); for (let i = 0; i < 60; i++) { G.game.time += 1 / 60; G.Priest.tick(1 / 60); } return [a, P.hp - 1, G.Flask.amount(P)]; };
  const h0 = heals(), by = (k) => heals().every((h, i) => h0[i] > 0 && near(h, h0[i] * k));
  P.buffs.set('d_healboost', 3); P.recalc(); check(row('healMul').t === '+30%' && row('healMul').c === 'up' && by(1.3), '治癒の才 x3: +30%, and each heals 1.3 times as much');
  P.buffs.clear(); P.buffs.set('c_thirst', 1); P.recalc(); check(row('healMul').t === '-35%' && row('healMul').c === 'dn' && by(0.65), '渇き: -35%, marked as worse, and each heals 0.65 of it');
  P.buffs.clear(); P.recalc(); C.temp('regen_x', 5, { hpRegen: 4 }, '💉', ''); P.recalc(); check(row('hpRegen') && row('hpRegen').t === '4', '再生 while something mends'); P.temps.clear(); P.recalc();
  P.stats.meleeDmg = 0.2; P.stats.grappleCd = 0.22; check(row('meleeDmg').t === '+20%' && row('meleeDmg').c === 'up' && row('grappleCd').t === '+22%' && row('grappleCd').c === 'up', '近接ダメージ and グラップルクールタイム短縮, better when more'); P.recalc();
  { const cl = G.Classes.BY.priest, t = () => /信仰の最大<\/td><td class="on">(\d+)/.exec(G.Classes.pasHTML(cl, true))[1], a = t(), h = G.Classes.has; G.Classes.has = (k) => k === 'priest_2a' || h(k); const b = t(); G.Classes.has = h; check(a === '100' && b === '150' && /信仰の最大<\/td><td class="on">100/.test(G.Classes.pasHTML(cl)), `信仰の最大 as it stands: ${a} -> ${b}`); }
  const keys = Object.keys(G.STAT_NAMES).filter((k) => k !== 'weight' && k !== 'hpRegen' && row(k)), st = P.stats, wrong = [];
  for (const k of keys) { const v = st[k]; st[k] = (v || 0) + (k === 'flaskTime' ? 0.2 : -0.2); if (row(k).c !== 'dn') wrong.push(k); st[k] = v; }
  check(keys.length > 30 && !wrong.length, `less of any of ${keys.length}: marked as worse ${wrong.join(' ')}`);
  st.weight = 12; check(row('weight').c === '', 'the weight of what is worn: neither');
  const css = fs.readFileSync(path.join(__dirname, '../css/bag.css'), 'utf8'), tone = (c) => new RegExp(`#inv-ui \\.iv-stp \\.sg b\\.${c}\\b[^{}]*\\{ color: var\\(--(\\w[\\w-]*)\\)`).exec(css);
  check(tone('up') && tone('up')[1] === 'good' && tone('dn') && tone('dn')[1] === 'blood-t', 'the sheet has its green and its red');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
