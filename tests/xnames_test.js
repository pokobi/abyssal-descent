'use strict';
// The extra's three difficulties (extra / nightmare / abyss) are named and coloured in one place: js/runplan.js R.XT, read through
// R.look(d) / R.label(d). This looks for a screen that spells them out by itself (the old 'エクストラ' + level, DIFFS.extra.name glued to
// a number, a count of ten levels) so a forgotten one shows up here.   node tests/xnames_test.js
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.js$/.test(e.name)) files.push(p); } };
walk(path.join(ROOT, 'js'));
const BAD = [
  [/DIFFS\.extra\.(name|col|desc)\b/, 'DIFFS.extra.name / col / desc (use R.look)'],
  [/['"`]エクストラ\s*['"`]?\s*\+|エクストラ\s*\$\{/, "'エクストラ' + a level (use R.label)"],
  [/エクストラ\s*\d/, 'エクストラ written with a level (use R.label)'],
  [/['"`]extra['"`]\s*\+\s*['"`]\s/, "'extra' + ' ' + a level shown (use R.label)"],
  [/(<=|<)\s*10\b[^;]*['"`]extra['"`]\s*\+|['"`]extra['"`]\s*\+[^;]*(<=|<)\s*10\b/, 'a count of ten extra levels (use R.XMAX)'],
  [/length:\s*10\b[^;]*extra/, 'ten extra levels (use R.XMAX)'],
];
const fails = [];
for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  if (rel === 'js/runplan.js') continue;
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
    const code = line.replace(/^\s*\/\/.*$/, '');
    for (const [re, what] of BAD) if (re.test(code)) fails.push(`${rel}:${i + 1}  ${what}  | ${code.trim().slice(0, 140)}`);
  });
}
for (const s of fails) console.log('FAIL ' + s);
console.log(fails.length ? `\nXNAMES TEST FAILED (${fails.length})` : `ok   ${files.length} files: the extra's names go through R.look / R.label\n\nXNAMES TEST PASSED`);
process.exit(fails.length ? 1 : 0);
