'use strict';
// What a weapon does is told of it, with no page: every number of a weapon that works on a hit has its line (data_weapons.js G.armPoints,
// a trait's own text), and what a text says of a count is what the gun has.
//   node tests/armtext_check.js
const H = require('./headless/game.js'), G = H.G;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const miss = [], need = (d, on, re, what) => { if (on && !G.armSays(d).some((t) => re.test(t))) miss.push(`${d.id}: ${what}`); };
  for (const d of G.WEAPONS) {
    need(d, d.pierce, d.pierce >= 90 ? /全て貫通/ : new RegExp(`${d.pierce + 1}体まで貫通`), 'how many it passes through');
    need(d, d.chain, new RegExp(`敵${d.chain}体へ連鎖`), 'its lightning'); need(d, d.charge, /秒ためて/, 'its charge'); need(d, d.spinup, /撃ち始めるまで/, 'its spin');
    need(d, d.shieldMul > 1, /シールドへのダメージ\+/, 'against shields'); need(d, d.pull, /引き寄せ/, 'its pull'); need(d, d.arch === 'nail', /釘1本/, 'its nails'); need(d, d.arch === 'rocket', /爆発半径/, 'its blast');
    need(d, d.trait, /：/, 'its trait');
  }
  for (const d of G.MELEE) {
    need(d, d.mcat === 'mace', /近接防御中も攻撃できる（ダメージ60%）/, 'the guard'); need(d, d.mcat === 'mace', /3段目は周囲2m/, 'the third blow'); need(d, d.mcat === 'mace', /最大\+100%/, 'the store');
    need(d, d.shieldMul > 1, /シールドへのダメージ\+/, 'against shields'); need(d, d.critChance, /会心率\+/, 'its crits'); need(d, d.headMul > 1.55, /ヘッドショット倍率/, 'the head'); need(d, d.trait, /：/, 'its trait');
  }
  check(!miss.length, 'every number that works is told of' + (miss.length ? ': ' + miss.join(' / ') : ''));
  const all = G.WEAPONS.concat(G.MELEE), odd = all.filter((d) => G.armSays(d).some((t) => /undefined|NaN|\+0%|ダメージ0%/.test(t))).map((d) => d.id);
  check(!odd.length, 'and no line is broken ' + odd.join(' '));
  const twice = all.filter((d) => { const L = G.armPoints(d).map((p) => p.t); return new Set(L).size !== L.length || L.some((t) => (d.desc || '').includes(t.replace(/。$/, ''))); }).map((d) => d.id);
  check(!twice.length, 'nor told twice ' + twice.join(' '));
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
