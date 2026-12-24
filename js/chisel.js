'use strict';
// The whetstone (金剛砥石, data_items.js u_chisel): a mythic tool of the bag, dropped on a weapon you hold (a gun in hand, the melee weapon,
// or one in the bag) it raises that weapon one rarity, up to レジェンダリー: the same weapon - its name, form, firing, trait, attachments and
// element - with the numbers of the higher rarity (data_weapons.js G.armAt). The screen's side of it: invui.js chiselOn.
(function () {
  const IV = G.Inv;
  const CH = (G.Chisel = {});
  const P = () => G.player;
  const ORD = G.RARITY_ORDER, TOP = ORD.indexOf('legendary');
  // the rarity a weapon (its definition) goes up to: the next one, up to レジェンダリー; none for a ミシック or bare hands
  CH.toOf = function (d) {
    const i = d && !d.mythic && d.id !== G.BARE_MELEE ? ORD.indexOf(d.rarity) : -1;
    return i >= 0 && i < TOP ? ORD[i + 1] : null;
  };
  // the weapons it can be used on: the guns in hand, the melee weapon, and the weapons in the bag. Each one:
  // { key, kind: 'gun' | 'melee', where, def, w (the weapon, or a stand-in made from the bag's item for its numbers), it + c (a bag's item) }
  CH.arms = function () {
    const p = P(), Wp = G.weapons, out = [];
    p.weapons.forEach((w, i) => { const k = Wp.keyLabel(w).replace(/[[\]\s]/g, ''); out.push({ key: 'g' + i, kind: 'gun', where: /^\d$/.test(k) ? `銃 ${k}` : '銃', w, def: w.def }); });
    if (p.melee && p.melee.id !== (G.BARE_MELEE || 'fists')) out.push({ key: 'm', kind: 'melee', where: '近接', w: p.melee, def: p.melee.def });
    for (const it of (p.bag ? p.bag.items : [])) {
      if (it.type !== 'gun' && it.type !== 'melee') continue;
      const x = it.gun || {}, gun = it.type === 'gun';
      const w = gun ? Wp.make(it.id, x.rar) : Wp.makeMelee(it.id, x.rar);
      if (gun) w.atts = Object.fromEntries(Object.entries(x.atts || {}).filter(([, a]) => G.ATT_BY_ID[a]));
      if (x.kit) w.kit = true; if (x.el) w.el = x.el; if (x.dur !== undefined) w.dur = x.dur;
      out.push({ key: 'b' + it.uid, kind: gun ? 'gun' : 'melee', where: 'インベントリ', w, def: w.def, it, c: p.bag });
    }
    return out;
  };
  // why it cannot raise a weapon ('' when it can)
  CH.why = (t) => (!t ? '武器がない' : CH.toOf(t.def) ? '' : t.def.mythic ? 'ミシックは上げられない' : t.def.id === G.BARE_MELEE ? '素手は上げられない' : 'もう一番上のレアリティ');
  // the whetstone `kit` (an item in `from`) on one of CH.arms: that weapon one rarity up and one whetstone spent; nothing is taken when
  // the weapon cannot go up. Returns '' when it went up, or why it did not
  CH.use = function (t, kit, from) {
    const why = CH.why(t); if (why) return why;
    CH.raise(t);
    IV.spendKit(kit, from);
    G.sfx.mech('magIn', 0, 0.9); setTimeout(() => G.sfx.mech('click', 0, 0.8), 120);
    return '';
  };
  // one of CH.arms one rarity up, whole again (the whetstone's work, and the merchant's workbench's: durability.js)
  CH.raise = function (t) {
    const to = CH.toOf(t.def), nd = G.armAt(t.def, to);
    if (t.it) { t.it.gun = Object.assign({}, t.it.gun, { rar: to }); IV.changed(t.c); }
    t.w.def = nd; t.w.ver = (t.w.ver || 0) + 1; t.w._sc = null; t.def = nd;
    if (t.it) G.Dur.set(t.it, 1); G.Dur.mend(t.w, 1);
    G.weapons.dirty = true;
    G.ui.refreshWeapon(); G.ui.refreshItems(); P().recalc();
    G.ui.toast(`⚒️ ${nd.icon} ${nd.name} が${G.RARITY[to].name}に上がった`, 'good');
  };
})();
