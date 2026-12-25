'use strict';
// Whole shared runs by two (or three) bots, from the hall of descent to the clear screen, back into the hall together and into the next run
// (tests/coop/fullrun.js, tests/coop/runbot.js): every gate waited at, every guardian's door, the rift. A run that stops moving, is not
// at its end in time, has worlds that differ or an error fails, its state and pictures kept (FULLRUN_OUT=<folder>).
//   node tests/coop/run_test.js [runs, default normal] [the most minutes one may take, default 25] [players, default 2]
//     runs: easy, normal, hard, extra1 .. extra11, several with commas; @20 begins in area 20, #5 with that seed (extra1@20#5)
const { run, runs } = require('./fullrun');
const list = process.argv[2] || 'normal', max = +process.argv[3] || 25, n = +process.argv[4] || 2;
run({ n, legs: runs(list, max), tag: `run${n}_` + list.replace(/\W+/g, '_') }).then((r) => { console.log(r.bad ? `\nRUN TEST: ${r.bad} problems` : '\nRUN TEST PASSED'); process.exit(r.bad ? 1 : 0); }).catch((e) => { console.error(e); process.exit(2); });
