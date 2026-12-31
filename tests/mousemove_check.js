// The mouse's moves (input.js I.takeMove), no browser: a fast swing counts, a spike never does - alone, in a swing, or two in a row.
//   node tests/mousemove_check.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/input.js'), 'utf8').replace(/\r/g, '');
const a = src.indexOf('  const BIG = 350'), b = src.indexOf('\n  };', src.indexOf('I.takeMove = function')) + 5;
if (a < 0 || b < 5) { console.log('FAIL I.takeMove is not where it was'); process.exit(1); }
const I = { mx: 0, my: 0 }; new Function('I', src.slice(a, b))(I);
let bad = 0;
// frames: each the reports of the mouse in it (a number: a move whose reports are not known)
const run = (what, frames, want, o) => {
  I.mx = I.my = 0; I.moveReset(0); let t = (o && o.at) || 1000; const hz = (o && o.hz) || 1000; let most = 0;
  for (const f of frames) {
    const p = I.mx;
    if (typeof f === 'number') { I.takeMove(f, 0, t); t += 16; } else { const q = f.map((x) => ({ x, y: 0, t: (t += 1000 / hz) })); I.takeMove(f.reduce((s, v) => s + v, 0), 0, t, q); }
    most = Math.max(most, Math.abs(I.mx - p));
  }
  const ok = I.mx === want && (!o || !o.most || most <= o.most); if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${I.mx} of ${want}`);
};
const rep = (n, v) => Array(n).fill(v), sum = (l) => l.flat().reduce((s, v) => s + v, 0);
const swing = [rep(16, 10), rep(16, 40), rep(16, 60), rep(16, 40), rep(16, 5)], slow = [rep(16, 1), rep(16, 8), rep(16, 1)];
run('a slow swing', slow, sum(slow)); run('a fast swing', swing, sum(swing)); run('  the other way', swing.map((f) => f.map((v) => -v)), -sum(swing));
run('  gathering speed in the frame', [[2, 5, 10, 20, 30, 45, 60, 75, 85, 90, 95, 95]], 612);
run('  a mouse of 250 reports', [rep(4, 130), rep(4, 160), rep(4, 90)], 1520, { hz: 250 });
run('  at 30 frames a second', [rep(33, 30), rep(33, 40)], 2310);
run('a spike alone', [[3], [800], [4]], 7); run('  its reports not known', [3, 800, 4], 7);
run('a spike in a swing', [rep(16, 10), rep(8, 10).concat(600, rep(8, 10)), rep(16, 10)], 480);
run('  against it', [rep(16, 10), rep(8, 10).concat(-960, rep(8, 10)), rep(16, 10)], 480);
run('  the swing itself big', [rep(16, 40), rep(8, 40).concat(960, rep(8, 40)), rep(16, 40)], 1920);
run('two spikes in a row', [30, 30, 900, 900, 30], 90); run('  there and back', [[3], [800], [-800], [4]], 7); run('  in one frame', [[30, 600, 900]], 30);
run('after a stall of 300 ms', [rep(300, 5)], 255, { most: 260 });
run('a big move as the lock comes', [rep(16, 60)], 0, { at: 50 });
console.log(bad ? `FAILED ${bad}` : 'all passed'); process.exit(bad ? 1 : 0);
