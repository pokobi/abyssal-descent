// Every weapon a class screen can show - of any kind, raised to any rarity - asks for its own picture (a drawing in its place is for a page
// that can draw none), and that drawing has a size of its own.
const { G, ...H } = require('./headless/game.js'), fs = require('fs'), path = require('path');
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const NC = G.NuClass, BV = G.BodyView || (G.BodyView = {}), keep = BV.gunHTML, miss = []; let n = 0;
  BV.gunHTML = (o) => ((o.kind === 'melee' ? G.MELEE_BY_ID : G.WEAPON_BY_ID)[o.id] ? '<canvas></canvas>' : '');
  for (const l of [G.WEAPONS, G.MELEE]) for (const w of l) for (const r of [undefined, ...Object.keys(G.RARITY)]) { const d = G.armAt(w, r); if (!d) continue; n++; if (!/^<canvas/.test(NC.arm(d, 100, 60, {}, 0.5))) miss.push(`${w.id}/${r}`); }
  check(n > 100 && !miss.length, `${n} weapons and rarities, ${miss.length} without a picture ${miss.slice(0, 4).join(' ')}`);
  BV.gunHTML = keep;
  const css = fs.readFileSync(path.join(__dirname, '../css/nui_class.css'), 'utf8'), m = /(^|\n)\.nu \.nc-armi \{([^}]*)\}/.exec(css);
  check(m && /width:/.test(m[2]) && /height:/.test(m[2]), 'the drawing in its place has a size wherever it stands');
} catch (e) { bad++; console.log('FAIL', e.stack); } finally { console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0); }
