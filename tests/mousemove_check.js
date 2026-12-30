// The mouse's moves (input.js I.takeMove), no browser: a fast swing counts whole, a spike alone does not.   node tests/mousemove_check.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/input.js'), 'utf8').replace(/\r/g, '');
const a = src.indexOf('  const BIG = 350'), b = src.indexOf('\n  };', src.indexOf('I.takeMove = function')) + 5;
if (a < 0 || b < 5) { console.log('FAIL I.takeMove is not where it was'); process.exit(1); }
const I = { mx: 0, my: 0 }; new Function('I', src.slice(a, b))(I);
let bad = 0;
const run = (what, xs, want, o) => {
  I.mx = I.my = 0; I.moveReset(0); let t = (o && o.at) || 1000; const dt = (o && o.dt) || 16.7;
  for (const x of xs) { I.takeMove(x, 0, t); t += dt; }
  const ok = I.mx === want; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${I.mx} of ${want}`);
};
const sum = (q) => q.reduce((s, v) => s + v, 0);
const swing = [60, 500, 900, 1100, 700, 300, 60], slow = [5, 40, 120, 200, 120, 40, 5], late = [80, 600, 900, 500, 80];
run('a slow swing', slow, sum(slow)); run('a fast swing', swing, sum(swing)); run('  the other way', swing.map((v) => -v), -sum(swing));
run('  at 30 frames a second', late, sum(late), { dt: 33.4 });
run('a spike alone', [3, 4, 800, 3, 4], 14); run('a spike there and back', [3, 800, -800, 3, 4], 10); run('a spike against a swing', [-60, -90, 900, -90, -60], -300);
run('a spike as the lock comes', [900, 800, 3], 3, { at: 50 }); run('a swing begun later', swing, sum(swing), { at: 260 });
console.log(bad ? `FAILED ${bad}` : 'all passed'); process.exit(bad ? 1 : 0);
