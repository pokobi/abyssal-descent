'use strict';
// node tests/stylemark_check.js [folder] : no browser. A style rule that hangs on a mark of the page (html.scr-up, body.inv-open ..: put on
// when a screen or the bag opens) and whose last part names nothing - no class, id, tag, attribute: '#coop-hall *' - has the browser style
// every element of the page again each time that mark comes or goes, 5000 of them, 60 to 120 ms. Looked for in css/ and in the sheets the
// scripts carry. (The last part of a rule is to name something: '#coop-hall .hl-p')
const fs = require('fs'), path = require('path'), R = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const split = (s, ch) => { const o = []; let d = 0, q = '', a = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; continue; } if (c === '"' || c === "'") q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (!d && c === ch) { o.push(s.slice(a, i)); a = i + 1; } } o.push(s.slice(a)); return o.map((x) => x.trim()).filter(Boolean); };
const last = (s) => { let d = 0, a = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if ('(['.includes(c)) d++; else if (')]'.includes(c)) d--; else if (!d && /[\s>+~]/.test(c)) a = i + 1; } return s.slice(a); };
const feat = (c) => { // does this compound name something in every reading of it
  let out = '', ps = []; for (let i = 0; i < c.length; i++) { if (c[i] === '(') { let d = 1, j = i + 1; while (d && j < c.length) { if (c[j] === '(') d++; if (c[j] === ')') d--; j++; } const nm = /:([\w-]+)$/.exec(out); ps.push([nm ? nm[1] : '', c.slice(i + 1, j - 1)]); out = nm ? out.slice(0, nm.index) : out; i = j - 1; } else out += c[i]; }
  if (/[.#\[]/.test(out) || /^[a-zA-Z][\w-]*/.test(out.replace(/::?[\w-]+/g, ''))) return true;
  return ps.some(([n, l]) => (n === 'is' || n === 'where' || n === 'any') && split(l, ',').every((x) => feat(last(x)))); };
const found = [];
function walk(css, par, file, line0) { let i = 0, a = 0; const n = css.length; let q = '';
  while (i < n) { const c = css[i]; if (q) { if (c === q) q = ''; i++; continue; } if (c === '"' || c === "'") { q = c; i++; continue; } if (c === '(') { let d = 1; i++; while (d && i < n) { if (css[i] === '(') d++; if (css[i] === ')') d--; i++; } continue; }
    if (c === ';') { a = ++i; continue; }
    if (c === '{') { const pre = css.slice(a, i).trim(); let d = 1, j = i + 1, qq = ''; while (d && j < n) { const e = css[j]; if (qq) { if (e === qq) qq = ''; } else if (e === '"' || e === "'") qq = e; else if (e === '{') d++; else if (e === '}') d--; j++; }
      const body = css.slice(i + 1, j - 1), ln = line0 + css.slice(0, a).split('\n').length - 1 + (css.slice(a, i).match(/^\s*/)[0].match(/\n/g) || []).length;
      if (/^@(media|supports|layer|container|scope)/.test(pre)) walk(body, par, file, line0 + css.slice(0, i).split('\n').length - 1);
      else if (!/^@/.test(pre)) { const L = split(pre, ',').flatMap((s) => (par ? par.map((p) => (s.includes('&') ? s.replace(/&/g, p) : p + ' ' + s)) : [s])); for (const s of L) found.push([file, ln, s]); walk(body, L, file, line0 + css.slice(0, i).split('\n').length - 1); }
      i = a = j; continue; }
    i++; } }
for (const f of fs.readdirSync(path.join(R, 'css')).filter((x) => x.endsWith('.css'))) walk(fs.readFileSync(path.join(R, 'css', f), 'utf8').replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')), null, f, 1);
const js = (d) => fs.readdirSync(d).filter((x) => x.endsWith('.js')).map((x) => path.join(d, x));
for (const f of js(path.join(R, 'js')).concat(js(path.join(R, 'js/coop')))) { const s = fs.readFileSync(f, 'utf8').replace(/\r/g, ''), P = s.split('`'); let at = 0;
  P.forEach((t, k) => { const ln = s.slice(0, at).split('\n').length; at += t.length + 1; if (!/[#.][\w-]+[^{}\n]*\{[^{}\n]*:/.test(t) || /=>|\bconst |\bfunction\b|\breturn /.test(t)) return; walk(t.replace(/\$\{[^{}]*\}/g, '1').replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, ' ')), null, path.basename(f), ln); }); }
const M = /\.(inv-open|inv-up|inv-loot|inv-ghost|scr-up|scr-dim|scr-tome|scr-sheet|nu-up|nm-with|nr-up|altp|parked|coop-down|insp-on|boss-on|in-lobby|inv-[\w-]+|ads|playing|paused|in-[\w-]+)\b/;
const seen = {}; let k = 0;
for (const [f, l, s] of found) { const c = last(s); if (feat(c) || !M.test(s.slice(0, s.length - c.length))) continue; k++; const key = f + ':' + l; if (!seen[key]) { seen[key] = 1; console.log(key, s.slice(0, 230)); } }
// And no stripes, on any bar or field of the interface: a plain colour, a line or a lighter shade tells two things apart
const all = fs.readdirSync(path.join(R, 'css')).filter((x) => x.endsWith('.css')).map((x) => path.join(R, 'css', x)).concat(js(path.join(R, 'js')), js(path.join(R, 'js/coop')));
for (const f of all) fs.readFileSync(f, 'utf8').replace(/\r/g, '').split('\n').forEach((t, i) => { const m = /repeating-(linear|conic)-gradient|linear-gradient\([^;]{0,80}?(\d+)%, ?transparent \2%[^;]{0,80}?(\d+)%, ?transparent \3%/.exec(t); if (m) { k++; console.log(`${path.basename(f)}:${i + 1} stripes: ${t.slice(m.index, m.index + 120)}`); } });
if (found.length < 5000) { console.log(`only ${found.length} rules read`); k++; }
console.log(k ? `STYLEMARK CHECK FAILED (${k} of ${found.length})` : `STYLEMARK CHECK OK (${found.length} rules)`); process.exit(k ? 1 : 0);
