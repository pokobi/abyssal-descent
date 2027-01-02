// the class stands of the hall: a stand, a banner and the class's own gear for every class there is, none in another, none off the dais.
// Nothing here counts the classes by a number of its own: a class added without its stand fails.   usage: node tests/hallstand_check.js   (no page)
'use strict';
const { G } = require('./headless/game.js'), fs = require('fs'), path = require('path');
const fails = [], check = (ok, m) => { if (!ok) fails.push(m); console.log((ok ? 'ok   ' : 'FAIL ') + m); };
const L = G.Classes.LIST, root = G.LobbyLook && G.LobbyLook.station && G.LobbyLook.station('armory'), A = root && root.userData.stands;
check(!!A, 'the stands are made');
if (A) {
  for (const c of L) check(!!A.at[c.id], `${c.name}: its stand and its banner`), check(A.gear.includes(c.id), `${c.name}: its own gear on the stand`);
  const xs = L.map((c) => (A.at[c.id] ? A.at[c.id].x : NaN)).sort((a, b) => a - b), gap = Math.min(...xs.slice(1).map((x, i) => x - xs[i]));
  check(gap >= A.min - 1e-6, `none stands in another (${gap.toFixed(2)} m apart, at least ${A.min})`);
  check(Math.max(...xs.map(Math.abs)) + 0.42 <= A.half, `all within the alcove (${(Math.max(...xs.map(Math.abs)) + 0.42).toFixed(2)} of ${A.half.toFixed(2)})`);
  for (const c of L) { root.userData.setCur(c.id); check(root.userData.cur === c.id, `${c.name}: marked as the one worn`); }
}
// a list of the classes cut at a number somewhere else
const js = path.join(__dirname, '..', 'js'), all = fs.readdirSync(js).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f).concat(fs.readdirSync(path.join(js, 'coop')).filter((f) => f.endsWith('.js')).map((f) => 'js/coop/' + f));
for (const f of all) fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n').forEach((l, i) => { if (/(Classes|CL)\.LIST[^;]{0,40}\.slice\(0, ?[\w.]+\)/.test(l) || /\bLIST\.slice\(0, ?[\w.]+\)/.test(l)) check(false, `${f}:${i + 1} cuts the list of the classes short`); });
console.log(fails.length ? `${fails.length} FAILED` : `all good (${L.length} classes)`); process.exit(fails.length ? 1 : 0);
