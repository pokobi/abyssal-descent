// The colour of a number in a text (js/util.js U.numTone): a wait that gets shorter is a gain (green), one that gets longer a loss (red).
const { G } = require('./headless/game.js'), U = G.U;
let bad = 0;
const tone = (text, num) => { const h = String(U.descHTML(text)), i = h.indexOf(num); if (i < 0) return 'none'; const m = /class="([^"]*)"[^>]*>$/.exec(h.slice(0, i)); return !m ? 'none' : /\bdn\b/.test(m[1]) ? 'dn' : /\bup\b/.test(m[1]) ? 'up' : 'none'; };
const is = (text, num, want) => { const t = tone(text, num); if (t !== want) { bad++; console.log('FAIL', text, num, t, 'not', want); } };
for (const w of ['狙う時間', '持ち替えの時間', '蘇生の時間', 'リロード時間', 'クールタイム', '被ダメージ', '攻撃の間隔', '反動']) { is(w + '-50%。', '-50%', 'up'); is(w + '+50%。', '+50%', 'dn'); }
is('光の中の敵の与ダメージ-25%。', '-25%', 'up'); is('敵の与ダメージ+10%。', '+10%', 'dn'); is('敵の状態異常ごとに与ダメージ+10%。', '+10%', 'up');
for (const w of ['与ダメージ', '移動速度', '最大HP', '装弾数', 'リロード速度', '効果時間']) { is(w + '-50%。', '-50%', 'dn'); is(w + '+50%。', '+50%', 'up'); }
is('撃ち続けるほど反動が弱くなる（1発につき-10%・最大-65%）。', '-10%', 'up'); is('撃ち続けるほど反動が弱くなる（1発につき-10%・最大-65%）。', '-65%', 'up');
const wide = G.Classes.PERK.priest_1b; if (wide) is(wide.desc, '+35%', 'up');
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);
