'use strict';
// The bars of a group of guardians in the new look (js/nuihud.js UI.bossBars), without a browser: node tests/bossbars_check.js
//   the great foes of an elite hunt have none across the top (js/hunt.js draws nothing for them), so the rows made for a group before them
//   are not theirs: fewer of them than there are foes stopped the game on every frame
const fs = require('fs'), path = require('path');
const ROOT = process.env.ROOT || path.join(__dirname, '..'), src = fs.readFileSync(path.join(ROOT, 'js/nuihud.js'), 'utf8').replace(/\r/g, '');
let fails = 0; const check = (ok, what) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const m = src.match(/ {2}const bars0 = UI\.bossBars;\n {2}UI\.bossBars = function \(list\) \{\n[\s\S]*?\n {2}\};/);
check(!!m, 'the piece is found in js/nuihud.js');
if (m) {
  const row = () => ({ fill: { parentNode: {} }, ph: { textContent: '🔥 第2形態' } }), cuts = [];
  const UI = { _bm: null, bossBars(list) { if (!list || !list.length || list.some((b) => b && b.hu)) return; if (!UI._bm || UI._bm._els.length !== list.length) UI._bm = { _els: list.map(row) }; } };
  new Function('UI', 'cut', 'words', m[0])(UI, (bar, b, k) => cuts.push([b.n, k]), (s) => s.replace('🔥 ', ''));
  const G = (n, hu) => Array.from({ length: n }, (_, i) => ({ n: i, hp: 50, maxHp: 100, hu: hu ? {} : undefined }));
  const go = (list) => { cuts.length = 0; try { UI.bossBars(list); return ''; } catch (e) { return e.message; } };
  check(go(G(3, true)) === '' && !cuts.length, 'a hunt before any group: nothing drawn');
  check(go(G(2)) === '' && cuts.length === 2 && cuts[0][1] === 0.5 && UI._bm._els[1].ph.textContent === '第2形態', 'two guardians: a bar each');
  let e = go(G(3, true)); check(e === '' && !cuts.length, 'then three great foes of a hunt: nothing drawn' + (e ? ` (${e})` : ''));
  e = go(G(1, true)); check(e === '' && !cuts.length, 'then one of them left: nothing drawn');
  check(go(G(3)) === '' && cuts.length === 3, 'three guardians: a bar each');
  check(go([]) === '' && go(null) === '', 'none: nothing');
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exitCode = fails ? 1 : 0;
