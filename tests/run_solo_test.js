'use strict';
// Whole runs alone, from the lift of the hall of descent to the clear screen, back into the hall and into the next run (tests/coop/fullrun.js).
//   node tests/run_solo_test.js [runs, default normal] [the most minutes one may take, default 25] [real: drawn, shaders and all]
//     runs: easy, normal, hard, extra1 .. extra11, several with commas; @20 begins in area 20, #5 with that seed (extra1@20#5)
const { run, runs } = require('./coop/fullrun');
const list = process.argv[2] || 'normal';
run({ n: 1, legs: runs(list, +process.argv[3] || 25), real: process.argv[4] === 'real', tag: 'solo_' + list.replace(/\W+/g, '_') }).then((r) => { console.log(r.bad ? `\nRUN SOLO TEST: ${r.bad} problems` : '\nRUN SOLO TEST PASSED'); process.exit(r.bad ? 1 : 0); }).catch((e) => { console.error(e); process.exit(2); });
