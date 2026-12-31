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
  // (a sign made of a private-use character stands for a drawing: one that has none shows as an empty box)
  const none = []; let k = 0; for (const l of [G.BUFFS, G.SKILLS, G.ITEMS, G.VALUABLES, G.ATTACHMENTS, G.WEAPONS, G.MELEE]) for (const x of l || []) for (const ch of String(x.icon || '')) if (ch >= '\ue000' && ch <= '\uf8ff') { k++; const q = G.Icons.keyOf(ch); if (!q || !G.Icons.has(q)) none.push(x.name); }
  check(k > 100 && !none.length, `${k} drawn signs, ${none.length} without a drawing ${none.slice(0, 6).join(' ')}`);
  // (a word of a name is no word of a figure: ブレ, a gun's, is in アーマーブレイク)
  const h = G.U.descHTML('アーマーブレイク中の敵への会心率+15%。'), g = G.U.descHTML('敵への会心率+15%。'), cl = (t) => (/<(?:b|span|i)[^>]*class="([^"]*)"[^>]*>\+15%/.exec(t) || [])[1];
  check(!!cl(g) && cl(h) === cl(g) && cl(G.U.descHTML('ブレ+15%。')) !== cl(g), `a good number is told as good: ${cl(h)}`);
  // (a phone has no tag beside the sight: a weapon's tip is read without it)
  if (G.NuTag) { const T = G.NuTag; G.SP = G.SP || {}; const T0 = G.SP.NT; G.SP.NT = T; G.NuTag = null; let e1 = ''; try { for (const w of [...G.WEAPONS, ...G.MELEE]) G.ui.tipFor(w); } catch (e) { e1 = e.message; } G.NuTag = T; G.SP.NT = T0; check(!e1, `a weapon's tip on a phone ${e1}`); } else check(false, 'no tag to try with');
} catch (e) { bad++; console.log('FAIL', e.stack); } finally { console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0); }
