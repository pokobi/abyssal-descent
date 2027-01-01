'use strict';
// What is set at the hall's range (js/lobby.js) is there again the next time the game is opened; what can't be read leaves it as it ships.
//   node tests/rangekeep_check.js
const { execFileSync } = require('child_process');
if (process.argv[2] === 'run') {
  const mem = { abyss_range: process.argv[3] || '' };
  const ls = { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  globalThis.__keep = ls; // (tests/headless/game.js)
  const { G } = require('./headless/game.js'); G.Lobby.enter({ quiet: true });
  const was = G.Lobby.range(); if (process.argv[4]) G.Lobby.setRange(JSON.parse(process.argv[4]));
  console.log('@' + JSON.stringify({ was, n: G.Lobby.dummies().every((d) => (d.maxShield > 0) === (G.Lobby.range().kind === 'armored')), kept: mem.abyss_range })); process.exit(0);
}
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const run = (kept, set) => JSON.parse(execFileSync(process.execPath, [__filename, 'run', kept || '', set || ''], { encoding: 'utf8' }).split('\n').find((l) => l[0] === '@').slice(1));
const SHIP = '{"kind":"plain","power":1,"inf":false,"nocd":false}', j = JSON.stringify;
const a = run('', '{"nocd":true,"kind":"armored","power":14}'); check(j(a.was) === SHIP, 'the first time: as it ships');
const b = run(a.kept); check(b.was.nocd && b.was.kind === 'armored' && b.was.power === 14 && !b.was.inf && b.n, `opened again: ${j(b.was)}`);
const c = run(a.kept, '{"nocd":false}'); check(run(c.kept).was.nocd === false, 'turned off again: off the next time');
check(j(run('{"kind":"constructor","power":99').was) === SHIP && j(run('{"kind":"constructor","power":99}').was) === SHIP, 'nonsense kept: as it ships');
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
