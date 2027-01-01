'use strict';
// The small words that tell what a thing counts as where a boon or a stat asks for it: 爆発 (爆発ダメージ counts), 会心なし, ヘッドショットなし,
// 召喚 (スキルダメージ does not count: what it calls fights on its own), and of a foe アンデッド, 飛行, 大型, 正面装甲. One place for all of
// them: every card, the codex and the name over a foe ask G.Labels. A new kind: a line in KIND, and where it holds in of().
//   of(d): the kinds of a weapon, a throwable, a skill or a foe by its def; foe(e): of one that stands there; html(d | kinds): the chips
// What is said here is held against the damage itself by tests/labels_check.js.
(function () {
  const LB = (G.Labels = {});
  const KIND = (LB.KIND = { blast: '爆発', nocrit: '会心なし', nohead: 'ヘッドショットなし', summon: '召喚', undead: 'アンデッド', flyer: '飛行', big: '大型', armor: '正面装甲' });
  // what of it tells in the fight (shown by labelnote.js); a word that says all itself has none
  LB.SAY = {
    blast: ['シールドへのダメージは90%。銃と近接は60%。', '爆発ダメージの能力値が乗る。'],
    summon: ['シールドへのダメージは60%。ほかのスキルは100%。', 'スキルダメージの能力値は乗らない。'],
    undead: ['聖なる光で受けるダメージ+200%。ホーリークロスでは+100%。銀のメイスでは+50%。'],
    flyer: ['投網に当たると落下する。'],
    big: ['ノックバックが半分になる。'],
    armor: ['正面から受けるダメージ-35〜70%。', '背後からの攻撃・スタン中・炎上と毒には無効。'],
  };
  // the skills whose whole damage is a blast's (src 'explosion' in combat.js), and those who fight in your place (src 'ally')
  LB.BLAST = ['mines', 'ult_bandolier'];
  LB.SUMMON = ['summon', 'turret', 'ult_legion'];
  const list = (o) => Object.keys(KIND).filter((k) => o[k]);
  LB.of = function (d) {
    if (!d) return [];
    if (G.WEAPON_BY_ID[d.id] === d || d.kind === 'weapon') { const b = !!(d.proj && d.proj.explode); return list({ blast: b, nohead: b || !!d.flame || d.arch === 'flame' }); }
    if (G.SKILL_BY_ID[d.id]) { const b = LB.BLAST.includes(d.id); return list({ blast: b, nocrit: b, summon: LB.SUMMON.includes(d.id) }); }
    if (d.kind === 'item') return list({ nocrit: d.cat === 'grenade' && !!d.data && d.data.dmg > 0 && !/ダメージなし/.test(d.desc) });
    if (G.ENEMY_BY_ID[d.id]) return LB.foeDef(d);
    return [];
  };
  LB.foeDef = (d) => list({ undead: d.undead, flyer: d.flyer, big: d.big, armor: d.frontArmor > 0 });
  // (a guardian's parts all say big and flying, which none of the boons that ask for it goes by: of them only the undead are told)
  LB.foe = (e) => (e.boss ? list({ undead: e.def.undead }) : LB.foeDef(e.def));
  LB.html = (d) => { const L = Array.isArray(d) ? d : LB.of(d); return L.map((k) => `<span class="lb" data-lb="${k}">${KIND[k]}</span>`).join('') + (L.some((k) => LB.SAY[k]) ? '<u class="lb-alt2">Alt</u>' : ''); };
})();
