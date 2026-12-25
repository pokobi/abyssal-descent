'use strict';
// Set effects of the armour (2026-12-24): what two and what four worn pieces of one material give. Rarity does not matter; a broken piece
// does not count. Five parts: two pairs, or four of one and one of your own choice.
//  - two: a little more of one stat, added with the armour's own (inventory.js IV.applyArmor -> AS.apply), four have it too;
//  - four: something that grows while you do what the material is for. It is read where it counts (combat.js, player.js, weapons.js,
//    melee.js, element.js), never put into the stats: those say only which set is on (setFour: 0 none, else its place in AS.LIST + 1).
//    布 the longer you sprint, the faster you are; 革 every blow that lands makes crits likelier and harder; 鱗 mastery by how many
//    elements you have landed of late; 鎖 the longer a fight lasts, the faster you fire; 板金 the more foes stand about you, the less you take
//    and the harder you strike in melee.
// Nothing here is saved: a run taken up again starts from nothing.
(function () {
  const G = window.G;
  const AS = (G.ArmorSet = {});
  // the numbers, all in one place
  const N = (AS.N = {
    cloth: { step: 0.1, max: 4, keep: 2 },                       // +10% a second of sprint, four times; held for 2 s after it
    leather: { cc: 0.02, cm: 0.04, max: 15, keep: 4 },           // a blow: crit chance, crit damage
    scale: { m: 50, max: 4, keep: 10 },                          // an element landed: mastery
    chain: { step: 0.05, every: 2, max: 10, keep: 5 },           // every 2 s of a fight: rate of fire
    plate: { red: 0.08, mel: 0.2, r: 6, max: 5 },                // a foe within 6 m: damage taken, melee damage
  });
  // icon: the one shown while it is at work (ui.js #tempfx)
  AS.LIST = [
    { id: 'cloth', icon: '👟', two: { moveSpeed: 0.04 }, twoText: '移動速度+4%', fourText: 'スプリント1秒ごとに移動速度+10%（最大+40%）。スプリントをやめて2秒でリセット。' },
    { id: 'leather', icon: '💢', two: { critChance: 0.04 }, twoText: '会心率+4%', fourText: '攻撃を当てるたびに会心率+2%・会心ダメージ+4%（最大15回）。4秒当てないとリセット。' },
    { id: 'scale', icon: '🔮', two: { elMastery: 30 }, twoText: '属性熟練+30', fourText: '10秒以内に当てた属性1種類につき属性熟練+50（最大+200）。' },
    { id: 'chain', icon: '🔁', two: { reloadSpeed: 0.1 }, twoText: 'リロード速度+10%', fourText: '戦闘中2秒ごとに連射速度+5%（最大+50%）。5秒間攻撃も被弾もないとリセット。' },
    { id: 'plate', icon: '🛡️', two: { maxHpPct: 0.06 }, twoText: '最大HP+6%', fourText: '6m以内の敵1体につき被ダメージ-8%・近接ダメージ+20%（最大5体）。' },
  ];
  AS.BY = Object.fromEntries(AS.LIST.map((s, i) => [s.id, Object.assign(s, { ix: i + 1 })]));

  // ---- what is worn ----
  AS.counts = function (equip) {
    const n = {};
    for (const k in equip || {}) { const it = equip[k], d = it && !it.broken && G.ARMOR_BY_ID[it.id]; if (d && AS.BY[d.mat]) n[d.mat] = (n[d.mat] || 0) + 1; }
    return n;
  };
  AS.fourOf = (equip) => { const n = AS.counts(equip); for (const k in n) if (n[k] >= 4) return k; return null; };
  // into the stats with the armour's own (s.setFour: which set of four is on)
  AS.apply = function (s, equip) {
    const n = AS.counts(equip); s.setFour = 0;
    for (const k in n) { if (n[k] < 2) continue; const S = AS.BY[k]; for (const m in S.two) s[m] = (s[m] || 0) + S.two[m]; if (n[k] >= 4) s.setFour = S.ix; }
  };

  // ---- the four at work ----
  // (moments of the game's clock; it starts again at 0 with a run, which tick() sees)
  const now = () => (G.game ? G.game.time : 0);
  let S;
  AS.reset = () => { S = { on: 0, last: 0, run: 0, keep: 0, hits: 0, hitT: -99, el: {}, from: 0, fightT: -99, near: 0, nearT: 0 }; };
  AS.reset();
  const is = (k) => { const P = G.player, st = P && P.stats; return !!st && st.setFour === AS.BY[k].ix; };
  const steps = {
    cloth: () => Math.min(N.cloth.max, Math.floor(S.run + 1e-6)),
    leather: () => (now() - S.hitT <= N.leather.keep ? S.hits : 0),
    scale: () => { let n = 0; for (const k in S.el) if (now() - S.el[k] <= N.scale.keep) n++; return Math.min(N.scale.max, n); },
    chain: () => (now() - S.fightT <= N.chain.keep ? Math.min(N.chain.max, Math.floor((now() - S.from) / N.chain.every + 1e-6)) : 0),
    plate: () => S.near,
  };
  // how many times over the set's effect counts just now (0: not worn, or nothing gathered)
  AS.n = (k) => (is(k) ? steps[k]() : 0);
  AS.moveAdd = () => AS.n('cloth') * N.cloth.step;
  AS.critAdd = () => AS.n('leather') * N.leather.cc;
  AS.critMulAdd = () => AS.n('leather') * N.leather.cm;
  AS.mastery = () => AS.n('scale') * N.scale.m;
  AS.fireAdd = () => AS.n('chain') * N.chain.step;
  AS.red = () => AS.n('plate') * N.plate.red;
  AS.meleeAdd = () => AS.n('plate') * N.plate.mel;

  // a blow of your own that landed (combat.js): not a burn's tick, a reaction, a boon's own strike, a friend's or a machine's. What lands at
  // one moment - a shotgun's pellets, all a blast reaches - counts once
  const own = (info, src) => !info.proc && !info.enemy && info.remote === undefined && src !== 'dot' && src !== 'react' && src !== 'ally' && src !== 'env';
  AS.onHit = function (info, src) {
    if (!own(info, src)) return;
    const t = now();
    if (is('leather') && S.hitT !== t) { S.hits = Math.min(N.leather.max, (t - S.hitT <= N.leather.keep ? S.hits : 0) + 1); S.hitT = t; }
    fight(t);
  };
  // (told before the blow's own reaction is worked out, which it counts for already)
  AS.onElem = function (el, info, src) { if (is('scale') && own(info, src)) S.el[el] = now(); };
  AS.onHurt = function (src) { if (src !== 'dot' && src !== 'fall') fight(now()); };
  function fight(t) { if (!is('chain')) return; if (t - S.fightT > N.chain.keep) S.from = t; S.fightT = t; }

  let told = 0;
  AS.tick = function (dt) {
    const P = G.player, t = now(); if (!P || !P.stats) return;
    const on = P.stats.setFour || 0;
    if (on !== S.on || t < S.last - 0.5) { AS.reset(); S.on = on; }
    if (on !== told) { told = on; if (on && G.ui && G.ui.toastSmall) { const D = AS.LIST[on - 1]; G.ui.toastSmall(`${D.icon} ${G.ARMOR_MAT_BY_ID[D.id].name}4部位のセット効果が発動`); } }
    S.last = t;
    if (is('cloth')) {
      if (P.sprinting && P.speedH > 3) { S.run = Math.min(N.cloth.max, S.run + dt); S.keep = N.cloth.keep; }
      else if (S.run > 0 && !P.sliding && P.grounded) { S.keep -= dt; if (S.keep <= 0) S.run = 0; } // (a slide or a jump out of the run neither adds nor takes)
    } else if (is('plate') && (S.nearT -= dt) <= 0) {
      S.nearT = 0.2;
      // (a foe that is no part of an area's count is a foe all the same - a guardian, a shrine's, one risen from a grave, the one you fight in a
      // bout (coop/versus.js: on the list only while it stands, and only for the two who fight); a guardian counts once, however many parts of
      // it are near. Not: a practice target)
      let n = 0; const at = P.pos.clone(), seen = new Set(); at.y += 1;
      for (const e of G.enemies.inRadius(at, N.plate.r)) {
        if (e.ally || e.isTarget) continue;
        const who = (e.multiPart && G.bosses.ownerOf(e)) || e;
        if (!seen.has(who)) { seen.add(who); n++; }
      }
      S.near = Math.min(N.plate.max, n);
    }
  };

  // ---- said on the screen ----
  const pc = (v) => Math.round(v * 100) + '%';
  const SAY = {
    cloth: (n) => '+' + pc(n * N.cloth.step), leather: (n) => '+' + pc(n * N.leather.cc), scale: (n) => '+' + n * N.scale.m,
    chain: (n) => '+' + pc(n * N.chain.step), plate: (n) => '-' + pc(n * N.plate.red),
  };
  // beside the health, with what else lasts a while: only while there is something to it
  AS.hud = function () {
    const P = G.player, D = P && P.stats && AS.LIST[(P.stats.setFour || 0) - 1]; if (!D) return '';
    const n = AS.n(D.id); if (!n) return '';
    return `<div class="tfx aset${n >= N[D.id].max ? ' full' : ''}" style="--mc:${G.ARMOR_MAT_BY_ID[D.id].col}">${D.icon}<span>${SAY[D.id](n)}</span></div>`;
  };
  // the two lines of a material, lit when that many are worn
  AS.lines = function (mat, equip) {
    const D = AS.BY[mat]; if (!D) return '';
    const n = equip ? AS.counts(equip)[mat] || 0 : 0;
    return `<div class="ivt-set${n >= 2 ? ' on' : ''}"><b>2部位</b><span>${D.twoText}</span></div><div class="ivt-set${n >= 4 ? ' on' : ''}"><b>4部位</b><span>${D.fourText}</span></div>`;
  };
  // what putting a piece on would do to the sets: how many of its material are worn, before and after, and which effects come on and go off
  AS.change = function (equip, it) {
    const d = G.ARMOR_BY_ID[it.id], a = AS.counts(equip), b = AS.counts(Object.assign({}, equip, { [d.slot]: it })), gain = [], lose = [];
    for (const D of AS.LIST) for (const n of [2, 4]) { const x = (a[D.id] || 0) >= n, y = (b[D.id] || 0) >= n; if (x !== y) (y ? gain : lose).push({ mat: D.id, n }); }
    return { mat: d.mat, was: a[d.mat] || 0, now: b[d.mat] || 0, gain, lose };
  };
  // [{ mat, n }] of the materials with at least min worn, the most worn first, max of them at most
  AS.held = function (equip, min, max) { const n = AS.counts(equip); return AS.LIST.filter((D) => (n[D.id] || 0) >= min).map((D) => ({ mat: D.id, n: n[D.id] })).sort((a, b) => b.n - a.n).slice(0, max || 9); };
  // [{ mat, n, text }] of what is on
  AS.worn = function (equip) {
    const n = AS.counts(equip), out = [];
    for (const D of AS.LIST) { const c = n[D.id] || 0, M = G.ARMOR_MAT_BY_ID[D.id].name; if (c >= 2) out.push({ mat: D.id, n: 2, text: `${M}2部位：${D.twoText}` }); if (c >= 4) out.push({ mat: D.id, n: 4, text: `${M}4部位：${D.fourText}` }); }
    return out;
  };
})();
